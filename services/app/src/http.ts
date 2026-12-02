import type { FastifyReply, FastifyRequest } from "fastify";
import {
  type AuthService,
  type Role,
  type SessionUser,
  meldung,
  sendInternalError,
  sprache,
} from "../../auth";
import { bindeProduktwissenSicht } from "../../knowledge-object/src/produktwissen-anfrage";
import { PRODUKTWISSEN_SPACE } from "../../knowledge-object/src/produktwissen-space";
import { type Permission, can } from "../../rbac";
import { sichereBetriebsantwort } from "./betriebsantworten";
import { dienstSitzungsnutzer } from "./dienst-schluessel";
import { stapelRahmen } from "./log-positivliste";
import { RECHTEKONTEXT_KOPF, rechtekontextStempel } from "./rechtekontext";

// Gemeinsamer HTTP-Baustein der App: Auth-Guard, RBAC-Guard und einheitliches
// Fehler-Mapping für alle modulübergreifenden Routen (FR-RBAC-04: serverseitig).

const SESSION_COOKIE = "kw_session";

export type { SessionUser };

/** Erhebt je Anfrage die lesbaren Spaces eines angemeldeten Kontos (s. `SessionUser.spaceLesbar`). */
export type SpaceLesbarQuelle = (user: { id: string; role: Role }) => Promise<ReadonlySet<string>>;

export interface Guards {
  requireUser(request: FastifyRequest, reply: FastifyReply): Promise<SessionUser | undefined>;
  requirePermission(
    permission: Permission,
    request: FastifyRequest,
    reply: FastifyReply,
  ): Promise<SessionUser | undefined>;
}

export function tokenFromRequest(request: FastifyRequest): string | undefined {
  const header = request.headers.authorization;
  if (header?.startsWith("Bearer ")) {
    return header.slice("Bearer ".length);
  }
  const cookie = request.headers.cookie;
  if (!cookie) {
    return undefined;
  }
  for (const part of cookie.split(";")) {
    const [name, ...rest] = part.trim().split("=");
    if (name === SESSION_COOKIE) {
      return rest.join("=");
    }
  }
  return undefined;
}

// Domänenfehler (KoError, ValidationError, …) tragen einen string `code`.
const STATUS_BY_CODE: Record<string, number> = {
  NOT_FOUND: 404,
  // D5: der Administrator hat den KI-Frageweg abgeschaltet — ein Betriebszustand, kein Fehler des
  // Aufrufers (400) und kein Rechteentzug (403). Die Leserechte sind davon unberührt.
  KI_ABGESCHALTET: 503,
  FORBIDDEN: 403,
  NOT_APPROVED: 403,
  // SCRUM-509 R2: Herabstufung der Vertraulichkeit ohne Prüfer-/Admin-Rolle → 403.
  DOWNGRADE_FORBIDDEN: 403,
  // R-0507: Verantwortung zurückgeben kann nur der benannte Eigentümer selbst.
  NOT_OWNER: 403,
  INVALID_CREDENTIALS: 401,
  EMAIL_TAKEN: 409,
  // WP-SHIP8-FIX (bens F2): Aufräum-Bestätigung passt nicht mehr zur Vorschau-Zielmenge → Konflikt.
  CLEANUP_DRIFT: 409,
  // WP-SHIP8-CLOSE-2 (bens F1): Persistenz-Write traf 0 Zeilen (Objekt zwischenzeitlich weg).
  CONFLICT: 409,
  // AUFTRAG-mega20 Block A: die Erzeugungs-Kennung gehört zu einem fremden Vorgang — Konflikt,
  // nicht „ungültige Eingabe": die Anfrage ist wohlgeformt, der Schlüssel ist nur belegt.
  CREATE_ANCHOR_TAKEN: 409,
  // AUFTRAG-mega20 Block A: Anlage UND Rücknahme sind gescheitert — ein serverseitiger Restzustand,
  // der eine Reparatur braucht. Ein 400 würde dem Aufrufer suggerieren, er habe etwas falsch
  // gemacht und könne es besser machen; genau das kann er hier nicht.
  CREATE_ROLLBACK_FAILED: 500,
  // AUFTRAG-mega21 Block A: derselbe Vorgangsschlüssel, ABWEICHENDER Inhalt. 409 und nicht 400:
  // die Anfrage ist wohlgeformt und der Aufrufer hat nichts falsch gemacht — es ist ein Konflikt
  // mit einem bereits abgeschlossenen Vorgang, und der Weg zurück ist ein NEUER Vorgang.
  IDEMPOTENCY_PAYLOAD_MISMATCH: 409,
  // R-0169 (Dokumentakte): zwei gleichzeitige Schreiber wollten dieselbe Fassungsnummer — ein
  // Konflikt mit einem parallelen Vorgang, kein Fehler des Aufrufers. `DOKUMENT_UNBEKANNT` bleibt
  // beim Standard 400: die mitgebrachte Kennung ist hier nicht vergeben.
  DOKUMENT_KONFLIKT: 409,
  // AUFTRAG-mega21 Block A: der Vorgang steht auf `repair_required`. Auch das ist ein Konflikt mit
  // einem Zustand, nicht ein Serverfehler dieser Anfrage — der Aufrufer bekommt eine wahre
  // Auskunft samt Objektkennung und keinen nichtssagenden 500.
  CREATE_REPAIR_REQUIRED: 409,
  // JOB 4137: DIESELBE ABLEHNUNG HEISST NICHT ZWEIMAL VERSCHIEDEN — die Lehre von JOB 3618.
  //
  // Die Quellensperre der Stufe „externes Wissen" (`decideExternalAttach`,
  // services/external-search/src/attach-policy.ts) spricht an ZWEI Türen dasselbe Nein:
  // `PUT /api/kos/:id` mit `action: "add-source"` setzt seinen 403 selbst (ko-routes.ts), der
  // Entwurfs-Promote (`POST /api/drafts/:id/promote`) läuft über `sendError` — und weil dieser
  // Name hier fehlte, fiel er in den Auffangwert `?? 400`. Gemessen in
  // `tests/demo-erster-nutzerweg/promote-traegt-die-herkunft.test.ts` (H5/H8, je im selben Lauf
  // gegen `add-source` verglichen): gleicher Fehlername, verschiedener Status.
  //
  // 403 UND NICHT 400, weil der Aufrufer nichts falsch gemacht hat: seine Anfrage ist wohlgeformt,
  // sie ist auf der eingestellten Stufe nur nicht erlaubt. Genau EIN Eintrag, kein Präfix- und kein
  // Sammelmuster — aus demselben Grund, aus dem `INTERNAL_ONLY_CODES` unten eine MENGE ist und kein
  // Regex: eine Musterfreigabe entscheidet über Namen, die noch niemand geprüft hat.
  EXTERNAL_ATTACH_BLOCKED: 403,
  // ================================================================================================
  // JOB 4155 (WG-LUECKEN) — `STAND_VERALTET` IST EIN KONFLIKT UND KEINE FEHLEINGABE.
  // ================================================================================================
  //
  // Der Fachfehler der kuratierten Beziehungen (`KantenError`, JOB 4151) fehlte in dieser Tabelle
  // und fiel deshalb in den Auffangwert `?? 400`: „du hast etwas falsch gemacht". Das stimmt hier
  // nicht — die Anfrage ist wohlgeformt, der Mensch hat richtig gehandelt, nur der Text unter ihm
  // hat sich bewegt. Genau derselbe Sachverhalt wie `CONFLICT` und `DRAFT_STALE`: 409.
  //
  // WAS DIESER EINTRAG NICHT ERSETZT: `kanten-routes.ts` sendet `STAND_VERALTET` weiterhin selbst,
  // weil die Antwort dort die AKTUELLEN Fassungsnummern beider Endpunkte mitträgt (`aktuell`) —
  // eine Auskunft, die `sendError` nicht kennt und nicht erfinden darf. Dieser Eintrag deckt jeden
  // ANDEREN Weg, auf dem der Fehler nach aussen geht; er ist die Absicherung gegen die stille 400,
  // nicht die Ablösung des Sonderzweigs.
  STAND_VERALTET: 409,
  // Auftrag gesamt-dubletten-rueckzug (Lauf 5, Runde 3, BEN-R5-3): der Datenträger des Dev-Journals
  // ist weder lesbar noch beschreibbar, der Ausgang eines Rückzugs/einer Wiederherstellung ungewiss
  // (dev-persist.ts, `JournalAusgangUngewiss`). Kein Eingabefehler des Aufrufers → 503, nicht der
  // Auffangwert 400. Der Code bleibt sichtbar, damit der Aufrufer „ungewiss" von „gescheitert"
  // unterscheiden kann; die Meldung ist ein fester Satz ohne Ursache, Pfad oder Kennung.
  JOURNAL_AUSGANG_UNGEWISS: 503,
  // PETER-20261011-P08 (AC07): ein Schreibvorgang traf auf den laufenden Firmenreset im
  // Desktop-Journal (dev-persist.ts, `FirmenresetSchreibsperre`). Nicht gespeichert, kein
  // Eingabefehler → 503 mit festem Satz.
  FIRMENRESET_LAEUFT: 503,
};

// G27 R1 (KW-ARCH-G27-HTTP-MASKIERUNG-07 §1): Fehlercodes, die REIN INTERN sind — technische
// Betriebslogik der Suchinfrastruktur, kein Fachvertrag nach außen. Ihre Meldung trägt den
// Control-State im Klartext (`UNINITIALIZED`, `V2_BUILDING`, `V2_READY`, `FAILED`); genau das
// benennt §4 der Entscheidung als No-Go. Sie werden deshalb auf die bestehende generische interne
// Antwort abgebildet, statt über `/^[A-Z_]+$/` samt Zustandsmeldung hinauszugehen.
//
// Als String-LITERAL und nicht als Import aus `knowledge-object`: `http.ts` hat heute nur Kanten zu
// `auth` und `rbac`; eine Fehlerabbildung ist kein Grund, eine neue Modulkante zu ziehen, die
// `npm run arch` bewerten müsste. Als MENGE und nicht als `code === …`, damit eine spätere zweite
// Maskierung eine Zeile ist und keine Umstrukturierung. Ausdrücklich KEIN Regex-, Präfix- oder
// Großbuchstabenmuster — eine Musterfreigabe wäre die Rückseite genau des Lecks, das hier
// geschlossen wird.
const INTERNAL_ONLY_CODES: ReadonlySet<string> = new Set(["SEARCH_PROJECTION_NOT_READY"]);

// Öffentliche Eingabefehler der bestehenden Dienstverträge. Eine Code-Schreibweise allein
// erteilt keine Freigabe: z. B. ECONNREFUSED ist Infrastruktur, obwohl es nur Buchstaben trägt.
const PUBLIC_INPUT_CODES: ReadonlySet<string> = new Set([
  "ALREADY_CLOSED",
  "ALREADY_RESOLVED",
  "ALREADY_REVIEWED",
  "ANWEISUNG_ABLAGE_FLUECHTIG",
  "BAD_REQUEST",
  "COMMENT_NOT_FOUND",
  "CONFIDENTIAL",
  "CONFIDENTIALITY_DOWNGRADE",
  "CONFIRM_REQUIRED",
  "CONSENT_MISSING",
  "DOKUMENT_UNBEKANNT",
  "DRAFT_STALE",
  "DRAFT_WRITE_CONTENDED",
  "EMPTY_DRAFT",
  "FREIGABEREGEL_UNGUELTIG",
  "IMPORT_ANCHOR_TAKEN",
  "INCOMPLETE",
  "INVALID",
  "INVALID_CONFIDENTIALITY",
  "INVALID_DEFAULT",
  "INVALID_MANAGEMENT_PROFILE",
  "INVALID_NEEDED",
  "INVALID_OPERATION_ID",
  "INVALID_OWNERSHIP",
  "INVALID_SETTINGS",
  "INVALID_SOURCE",
  "INVALID_STATUS",
  "INVALID_TYPE",
  "INVALID_UPLOAD_LIMITS",
  "KO_STALE",
  "MISSING_CONFIDENTIALITY",
  "MISSING_DOCUMENT_ANCHOR",
  "MISSING_DRAFT_ANCHOR",
  "NOT_ESCALATABLE",
  "NOT_VALIDATED",
  "NO_BASIS",
  "NO_FORMULIERER",
  "NO_INPUT",
  "NO_SOURCES",
  "PROPOSAL_DECIDED",
  "PROPOSAL_NOT_FOUND",
  "PROPOSAL_OWN",
  "SPACE_STAND_VERALTET",
  "STALE_WRITE",
  "UNKNOWN_KIND",
  "UNKNOWN_KO",
  "VALIDATION",
  "WEAK_PASSWORD",
]);

/**
 * G27 R1 (KW-ARCH-G27-HTTP-MASKIERUNG-07): wahr genau dann, wenn `error` einen rein internen
 * Betriebsfehlercode trägt, der nach außen generisch maskiert werden muss.
 *
 * Exportiert als der gemeinsame Prädikatbaustein: der globale Fastify-Fehlerbehandler in
 * `build-app.ts` erreicht `sendError` nicht (die Suchrouten fangen nicht ab und laufen über
 * Fastifys Standardweg), muss aber denselben Vertrag erfüllen. Er prüft deshalb dieses Prädikat,
 * statt die Codekenntnis zu duplizieren — es gibt genau eine Wahrheit darüber, was intern bleibt.
 */
export function isInternalOnlyError(error: unknown): boolean {
  if (!error || typeof error !== "object" || !("code" in error)) {
    return false;
  }
  return INTERNAL_ONLY_CODES.has(String((error as { code: unknown }).code));
}

// arbeit:kos-anlage-500-pg — DER TECHNISCHE CODE DES AUFFANGZWEIGS, AUS EINER GESCHLOSSENEN FORM.
//
// Was hier ankommt, trägt keinen Domänencode: ein PostgreSQL-Fehler (SQLSTATE, fünf Zeichen aus
// Ziffern und Großbuchstaben, z. B. `40P01`, `55P03`, `23505`), ein formloser `Error` oder etwas
// ganz anderes. Ins Protokoll geht der Code nur in der SQLSTATE-Form — fünf Zeichen tragen keinen
// Kundeninhalt; jeder andere Code wird `UNBEKANNT`, ein fehlender `OHNE_CODE`. Dieselben zwei
// Ersatzwerte wie `ERR_UNBEKANNT`/`ERR_OHNE_CODE` des Fehler-Serializers (build-app.ts); als
// Literal, weil build-app.ts dieses Modul einbindet und nicht umgekehrt.
const SQLSTATE = /^[0-9A-Z]{5}$/;
function technischerCode(error: unknown): string {
  const roh =
    error && typeof error === "object" && "code" in error
      ? (error as { code: unknown }).code
      : undefined;
  if (roh === undefined || roh === null || roh === "") {
    return "OHNE_CODE";
  }
  const code = String(roh);
  return SQLSTATE.test(code) ? code : "UNBEKANNT";
}

/**
 * JOB 3568: `sendError` braucht die Anfrage, um den Sprachkopf zu lesen — und holt sie sich über
 * `reply.request` statt über einen zweiten Parameter. Der Grund ist gemessen und nicht gewählt:
 * `git grep -n "sendError" -- services` zählt rund 50 Aufrufstellen, ALLE in `services/app/src/routes/**`
 * und `build-app.ts`, also ALLE ausserhalb der Zielpfade dieses Auftrags. Eine Signaturänderung
 * hätte jede einzelne mitziehen müssen und damit ungeprüften Code in den Diff gebracht
 * (Auftrag §5.3). `reply.request` ist seit Fastify 4 Teil des öffentlichen Vertrags
 * (`node_modules/fastify/types/reply.d.ts:47`) und immer an dieselbe Anfrage gebunden wie `reply`.
 */
export function sendError(reply: FastifyReply, error: unknown): void {
  if (error && typeof error === "object" && "code" in error) {
    const code = String((error as { code: unknown }).code);
    // Diese Prüfung MUSS vor dem Regex-Test stehen: `SEARCH_PROJECTION_NOT_READY` erfüllt
    // `/^[A-Z_]+$/` und ginge dort über `?? 400` mit Code UND Zustandsmeldung nach außen. Hinter
    // der Regex wäre der Zweig tot — das ist die einzige Stelle, an der die Maskierung lautlos
    // wirkungslos werden kann.
    //
    // Intern bleibt der Vorfall vollständig: `reply.log` ist der request-gebundene Logger, die
    // Zeile trägt damit dieselbe Request-ID wie die 500er-Antwort und ist in Traces demselben
    // Vorgang zuordenbar. Der technische Code steht als EIGENES Feld (nicht in einen Satz
    // einformuliert), damit Monitoring darauf filtern kann; `err` reicht Originalmeldung und Stack
    // an den Serializer. Nach der Maskierung ist diese Zeile die einzige Diagnosequelle — sie darf
    // nicht wegoptimiert werden.
    if (isInternalOnlyError(error)) {
      reply.log.error(
        { err: error, code },
        "Interner Betriebsfehler maskiert (HTTP 500 INTERNAL).",
      );
      sendInternalError(reply);
      return;
    }
    const betriebsantwort = sichereBetriebsantwort(code, sprache(reply.request));
    if (betriebsantwort) {
      reply.code(503).send(betriebsantwort);
      return;
    }
    const status = STATUS_BY_CODE[code] ?? (PUBLIC_INPUT_CODES.has(code) ? 400 : undefined);
    const explicitStatus =
      "statusCode" in error ? error.statusCode : "status" in error ? error.status : undefined;
    if (
      status !== undefined &&
      status < 500 &&
      !(typeof explicitStatus === "number" && explicitStatus >= 500)
    ) {
      const message = "message" in error ? String((error as { message: unknown }).message) : code;
      reply.code(status).send({ error: code, message });
      return;
    }
  }

  // arbeit:kos-anlage-500-pg — DER AUFFANGZWEIG WAR SPURLOS. Ein 500 aus `POST /api/kos` unter
  // PostgreSQL (Prüfauftrag pa-1790659426-c146cfc5) liess sich im Betrieb nicht nachlesen: nur der
  // Maskierungszweig oben schrieb eine Zeile. Jetzt genau EINE Zeile je Vorfall, request-gebunden
  // (`reply.log` → `reqId`), mit dem technischen Code als eigenem Feld und den Stapelrahmen
  // (`datei:zeile:spalte`). Die rohe Meldung bleibt draussen — auch aus dem Protokoll: der
  // Fehler-Serializer ersetzt `message`/`stack` (build-app.ts). Trägt der Wert keinen Stapel (ein
  // geworfenes Objekt), steht der Stapel dieser Stelle da: dann nennt er wenigstens die Route.
  // `err` nur für Objekte: der Fehler-Serializer liest Felder daraus, und ein geworfenes `null`
  // darf die Antwort nicht im Logger scheitern lassen.
  const stapel =
    error instanceof Error && typeof error.stack === "string"
      ? stapelRahmen(error.stack)
      : stapelRahmen(new Error().stack);
  reply.log.error(
    {
      ...(error !== null && typeof error === "object" ? { err: error } : {}),
      code: technischerCode(error),
      stapel,
    },
    "Unerwarteter Fehler ohne Domänencode (HTTP 500 INTERNAL).",
  );
  // Derselbe Aufruf mit derselben Anfrage wie im Maskierungszweig oben — nicht ein zweiter Text,
  // der auseinanderlaufen könnte. Genau das prüft R4 je Sprache bytegleich nach.
  sendInternalError(reply);
}

// Grant the reserved space only on local library surfaces. Unlisted routes, including
// newly installed integrations, cannot take an article into a model or connector.
// Match Fastify's registered route rather than any client-supplied URL.
const lokaleProduktwissenWege = new Set([
  "GET /api/produktwissen/artikel",
  "GET /api/kos",
  "GET /api/kos/:id",
  "GET /api/kos/:id/versions",
  "GET /api/kos/:id/evidence",
  "GET /api/kos/:id/provenance",
  "GET /api/kos/:id/beziehungen",
  "GET /api/kos/:id/neighbors",
  "GET /api/library/search",
  "GET /api/library/export",
  "GET /api/library/images",
  "GET /api/graph",
  "GET /api/spaces",
  "GET /api/spaces/:id",
  "GET /api/spaces/:id/artikel",
  "GET /api/spaces/kontext/artikel/:koId",
  "GET /api/spaces/artikel",
  "GET /api/audit",
  "GET /api/audit/export",
  "GET /api/audit/seite",
  "GET /api/audit/verify",
  "POST /api/kos/:id/leseuebersetzung",
  "POST /api/admin/produktwissen/laden",
]);
async function produktwissenSpacesDerRoute(
  request: FastifyRequest,
  user: SessionUser,
  istEigentuemer?: (id: string) => Promise<boolean>,
): Promise<SessionUser> {
  if (!user.spaceLesbar?.has(PRODUKTWISSEN_SPACE)) return user;
  const weg = `${request.method} ${request.routeOptions?.url}`;
  if (lokaleProduktwissenWege.has(weg)) return user;
  const body = request.body as Record<string, unknown> | null;
  if (
    weg === "PUT /api/kos/:id" &&
    (body?.action === "revise" || body?.action === "revise-release") &&
    (await istEigentuemer?.(user.id))
  )
    return user;
  if (
    weg === "POST /api/ask" &&
    body?.mode === "retrieval-only" &&
    body.scope === "product-handbook"
  )
    return user;
  return {
    ...user,
    spaceLesbar: new Set([...user.spaceLesbar].filter((s) => s !== PRODUKTWISSEN_SPACE)),
  };
}

export function makeGuards(
  auth: AuthService,
  opts: {
    spaceLesbar?: SpaceLesbarQuelle;
    istProduktwissenEigentuemer?: (id: string) => Promise<boolean>;
  } = {},
): Guards {
  const requireUser = async (
    request: FastifyRequest,
    reply: FastifyReply,
  ): Promise<SessionUser | undefined> => {
    // Aufnahme gesamt-integrations-api: ein im Anmeldehook bestätigter Dienst-Schlüssel gilt NUR auf
    // seinen Routen und nur mit der dort genannten schmalen Rolle (`dienst-schluessel.ts`).
    const dienst = dienstSitzungsnutzer(request);
    if (dienst) {
      return dienst;
    }
    const token = tokenFromRequest(request);
    const user = token ? await auth.authenticate(token) : undefined;
    if (!user) {
      // JOB 3568 (Q9): der Text aus dem Katalog, der Draht unverändert — Code `UNAUTHENTICATED`
      // und Status 401 bleiben buchstäblich stehen (gepinnt in
      // `tests/app/i-834-ab-r1-r5-guardvertrag.test.ts:162`).
      reply
        .code(401)
        .send({ error: "UNAUTHENTICATED", message: meldung("NOT_SIGNED_IN", sprache(request)) });
      return undefined;
    }
    // aufnahme:20260922:gesamt-leserechte (Nacharbeit 19): das persönliche Freigabeniveau reist mit,
    // je Anfrage frisch aus dem Konto — ein Entzug wirkt damit beim nächsten Abruf.
    const freigabe = user.freigabe ? { freigabe: user.freigabe } : {};
    const sitzung: SessionUser = opts.spaceLesbar
      ? {
          id: user.id,
          role: user.role,
          ...freigabe,
          spaceLesbar: await opts.spaceLesbar({ id: user.id, role: user.role }),
        }
      : { id: user.id, role: user.role, ...freigabe };
    // produkt:20261011:peter-p14 (K6/K7): der Rechtekontext DIESER Antwort — der Client verwirft
    // seine Inhaltsabfragen, sobald er sich ändert (Rolle, Mitgliedschaft, Freigabeniveau, Konto).
    reply.header(RECHTEKONTEXT_KOPF, rechtekontextStempel(sitzung));
    const lesesitzung = await produktwissenSpacesDerRoute(
      request,
      sitzung,
      opts.istProduktwissenEigentuemer,
    );
    bindeProduktwissenSicht(request, lesesitzung.spaceLesbar);
    return lesesitzung;
  };

  const requirePermission = async (
    permission: Permission,
    request: FastifyRequest,
    reply: FastifyReply,
  ): Promise<SessionUser | undefined> => {
    const user = await requireUser(request, reply);
    if (!user) {
      return undefined;
    }
    if (!can(user.role, permission)) {
      // JOB 3792 (Q9): der Text aus dem Katalog, der Draht unverändert — Code `FORBIDDEN` und
      // Status 403 bleiben buchstäblich stehen. Der Rechtename geht als Einsetzwert mit und wird
      // NICHT übersetzt: er ist eine Kennung und zugleich die einzige Auskunft darüber, was dem
      // Konto fehlt. Der deutsche Wortlaut ist zeichengleich mit dem früheren Literal — fünf
      // Bestandstests pinnen ihn wörtlich (u. a. `tests/app/i-834-ab-r1-r5-guardvertrag.test.ts:170`),
      // `tests/q9-rechtefehler/rechtetor-sprachfaelle.test.ts` misst ihn in allen drei Sprachen am
      // Draht. Diese Stelle brauchte bis hierher eine Ausnahme in
      // `tests/q9-fremde-flaechen/keine-deutschen-literale.test.ts`; sie ist damit abgeräumt.
      reply.code(403).send({
        error: "FORBIDDEN",
        message: meldung("PERMISSION_MISSING", sprache(request), [permission]),
      });
      return undefined;
    }
    return user;
  };

  return { requireUser, requirePermission };
}

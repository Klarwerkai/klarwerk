import type { FastifyPluginAsync, FastifyReply } from "fastify";
import { isValidConfidentiality } from "../../../knowledge-object";
import {
  type ObjectKind,
  type ObjectPurpose,
  type ObjectRef,
  type ObjectStore,
  decodeDataUrl,
} from "../../../object-store";
import { type Guards, type SessionUser, sendError } from "../http";
import type { DatenUmgebung } from "../praesentation-daten";
import { snapshotLesbar } from "../praesentation-snapshot-recht";
import {
  type AnhangQuellen,
  type AnhangUrteil,
  KANDIDATEN_FRIST_MS,
  KandidatenSpeicher,
  type SichtbarkeitsFakten,
  beurteileAnhang,
  privatesFolgeprodukt,
  sichtbareFuer,
} from "../sichtbarkeit";

/** R-0095: ein Wissensobjekt, das diesen Anhang trägt — so viel, wie ein Rückverweis braucht. */
export interface AnhangTraegerVerweis {
  id: string;
  title: string;
}

// AUFTRAG-mega20 Block C: die erlaubten Zwecke als LAUFZEIT-Prüfung. Der Typ allein hilft an einer
// HTTP-Grenze nichts — dort kommt eine beliebige Zeichenkette an, und sie in den Vertrag zu casten
// hieße, dem Client den Lebenszyklus schreiben zu lassen.
const OBJECT_PURPOSES: ReadonlySet<string> = new Set<ObjectPurpose>([
  "klara_audio",
  "anchor",
  "attachment",
  "media",
  "example",
  "unknown",
]);

function isObjectPurpose(value: string): value is ObjectPurpose {
  return OBJECT_PURPOSES.has(value);
}

// SCRUM-503 (ben-Nacht-1): Stored XSS über nutzerbestimmtes MIME. Der Object-Store speichert das
// beim Upload gelieferte `mime` verbatim; die /raw-Auslieferung setzte es 1:1 als Content-Type OHNE
// Content-Disposition → `text/html`/SVG wurde INLINE auf dem App-Origin gerendert → Script-Ausführung
// in der Admin-Session. Fix: nur eine Allowlist gefahrloser Bild-Typen darf inline mit ihrem echten
// Typ ausgeliefert werden (der `<img src>`-Editor-Fall); ALLES andere → application/octet-stream +
// Content-Disposition: attachment. Zusätzlich X-Content-Type-Options: nosniff (kein MIME-Sniffing).
// SVG bewusst NICHT in der Inline-Allowlist (kann Skripte tragen) → attachment.
const SAFE_INLINE_IMAGE_MIMES: ReadonlySet<string> = new Set([
  "image/png",
  "image/jpeg",
  "image/gif",
  "image/webp",
]);

// Dateiname für den Content-Disposition-Header entschärfen (Header-Injection/Steuerzeichen raus).
function safeAttachmentName(name: unknown): string {
  const base = typeof name === "string" ? name : "download";
  const cleaned = base.replace(/[^\w.\-]+/g, "_").replace(/^_+|_+$/g, "");
  return cleaned.length > 0 ? cleaned.slice(0, 120) : "download";
}

// WP-D2 („Original ist heilig"): expliziter Route-bodyLimit statt des globalen 1-MiB-Fastify-Defaults
// (Muster CHECK_TEXT_BODY_LIMIT). Der Upload reist als JSON-Data-URL (Base64 ≈ Datei × 1,37) — der
// globale Default deckelte reale Dateien auf ~700 KB und ließ jedes normale Nutzer-PDF/DOCX mit 413
// scheitern, BEVOR MAX_OBJECT_BYTES überhaupt greifen konnte. 30 MiB umhüllt die 30-MB-Data-URL-
// Obergrenze des Object-Store plus JSON-Envelope; darüber → kontrolliertes 413.
//
// JOB 2657 D1 (Review-Befund 12, HOCH): Diese 30 MiB standen ANONYM offen. Der Auth-Guard lief erst
// im Handler — Fastify hatte den Body da längst gelesen und geparst. Die Parser-Fläche dieser Route
// ist SECHSMAL so groß wie die 5 MiB der Nachbarroute `POST /api/drafts`, die den Guard seit
// WP-D1d VOR dem Parsing führt. Zwei Türen desselben Servers, zwei Reihenfolgen — jetzt eine.
export const OBJECTS_BODY_LIMIT = 30 * 1024 * 1024; // 30 MiB

// ================================================================================================
// AUFTRAG-mega74 BLOCK C — G4: DIE KOPFZEILE, DIE EINE SPERRE EIN JAHR ÜBERLEBTE.
// ================================================================================================
//
// Hier stand `Cache-Control: private, max-age=31536000, immutable` — ein Jahr, unveränderlich. Wer
// einen Anhang einmal geholt hatte, behielt ihn ein Jahr im Browser, auch nachdem das tragende
// Objekt gesperrt wurde. Bei einem ausgeschiedenen Mitarbeiter ist das genau der Fall, den ein
// Zugriffsschutz verhindern soll: der Serverentzug wirkt, die Kopie im Browser nicht.
//
// ================================================================================================
// JOB 579 · D5 — DIE FRIST WAR DAS LOCH. SIE IST WEG.
// ================================================================================================
//
// mega74 ersetzte das Jahr durch fünf Minuten. Das war besser und immer noch falsch: `max-age=300`
// ist die Erlaubnis, die Bytes **300 Sekunden lang ohne jede Rückfrage** weiterzuverwenden. In
// diesem Fenster wirkt kein Serverentzug — nicht die Höherstufung des tragenden Objekts, nicht
// seine Löschung, nicht der Rollenentzug. Genau dieses Fenster ist am Draht gemessen worden
// (JOB 579 D3, Sequenz S-B) und ist der gesamte Gegenstand dieses Durchgangs.
//
// DER SCHNITT, begründet:
//   · VERTRAULICH → `no-store`. Kein Zwischenspeicher, nirgends, auch nicht auf der Platte. Für
//     ein vertrauliches Original ist das die einzige Zusage, die trägt. UNVERÄNDERT.
//   · SONST → `private, no-cache, must-revalidate`. KEINE Frist mehr.
//       `no-cache`        erlaubt das Ablegen und verbietet die Wiederverwendung OHNE Rückfrage.
//                         Damit greift jeder Entzug beim nächsten Abruf — sofort, nicht nach 300 s.
//       `private`         bleibt nötig: `no-cache` erlaubt einem GETEILTEN Zwischenspeicher das
//                         Ablegen weiterhin; `private` verbietet es.
//       `must-revalidate` ist daneben redundant (es regelt den veralteten Zustand, den es ohne
//                         Frischefrist gar nicht gibt) und steht bewusst da: bei einer Kopfzeile,
//                         die ein Jahr lang unbemerkt falsch stand, ist die eindeutige Absicht für
//                         den nächsten Leser den Preis wert.
//   · JEDE NICHTAUSLIEFERUNG (404, 415) → `no-store`. Ein Fehlerzweig darf keine frühere positive
//     Zusage erben, und eine Ablehnung ist nichts, was irgendwo liegenbleiben dürfte.
//
// WAS DER SERVER NICHT KANN — und was hier deshalb NICHT versprochen wird: **Eine bereits
// abgelegte lokale Kopie kann er nicht löschen.** Keine Kopfzeile kann das. Die Zusage lautet
// ausschliesslich: Revalidierung vor Wiederverwendung, und beim nächsten Abruf sofortiger
// serverseitiger Entzug (404, keine Bytes).
//
// WAS ES KOSTET, ehrlich: `no-cache` OHNE Validator bedeutet **vollständige Neuübertragung** bei
// jeder Wiederverwendung. Es gibt hier bewusst keinen `ETag` und kein `Last-Modified`, also auch
// kein `304` — die Validator-Scheibe ist eine eigene, spätere Tranche. Bei einem Wissensobjekt mit
// vielen Bildern ist dieser Preis spürbar; er ist der bewusst gewählte Tausch von Ladezeit gegen
// Entziehbarkeit. (Der frühere Satz an dieser Stelle versprach „bedingte Anfragen, die mit 304
// beantwortet werden" — es gab nie einen Validator, der das hätte einlösen können.)
const CACHE_UNVERTRAULICH = "private, no-cache, must-revalidate";
const CACHE_VERTRAULICH = "no-store";
// Jede Nichtauslieferung — 404 wie 415, Metadaten- wie Rohbyteroute.
const CACHE_KEINE_ANTWORT = "no-store";

// Beide im Produkt LEBENDEN Authwege: `http.ts` liest den `authorization`-Kopf und fällt auf das
// Sitzungs-Cookie zurück. Nur die Nennung BEIDER trägt. Ehrlich eingeordnet: neben `private,
// no-cache` ist die praktische Wirkung klein — `Vary` ist die zweite Linie für den Fall, dass ein
// Zwischenspeicher `private` nicht respektiert. Es ist nicht die tragende Zusage.
const VARY_AUTH = "Cookie, Authorization";

/**
 * `Vary` setzen, ohne vorhandene Werte zu verlieren.
 *
 * Ein blindes `.header("Vary", …)` würde einen Wert überschreiben, den ein Plugin oder ein Hook
 * bereits gesetzt hat — und ein verlorener `Vary`-Anteil ist ein Zwischenspeicher, der zwei
 * verschiedene Antworten für dieselbe Adresse verwechselt. Gemessen (JOB 579 D3) trägt heute
 * nichts etwas nach; die Zusammenführung steht trotzdem hier, weil sie genau dann gebraucht wird,
 * wenn sich das ändert, und niemand daran denken würde.
 *
 * Der Vergleich ist ohne Rücksicht auf Gross-/Kleinschreibung: `Vary`-Feldnamen sind
 * Kopfzeilennamen, und die unterscheiden sie nicht.
 */
function mitVary(reply: FastifyReply): FastifyReply {
  const vorhanden = String(reply.getHeader("vary") ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
  const bekannt = new Set(vorhanden.map((s) => s.toLowerCase()));
  const ergaenzt = [...vorhanden];
  for (const feld of VARY_AUTH.split(",").map((s) => s.trim())) {
    if (!bekannt.has(feld.toLowerCase())) {
      bekannt.add(feld.toLowerCase());
      ergaenzt.push(feld);
    }
  }
  reply.header("Vary", ergaenzt.join(", "));
  return reply;
}

/**
 * BPA-17 (G05): ein privates Folgeprodukt, dessen Quelle gewöhnlich gelöscht (im Papierkorb) ist,
 * bleibt für seinen Eigentümer lesbar — aber GEKENNZEICHNET. Die Kopfzeile nennt die Herkunft; nur
 * bei einer sichtbaren Antwort gesetzt, also kein Existenzorakel für Unberechtigte.
 */
function kennzeichneGeloeschteQuelle(reply: FastifyReply, urteil: AnhangUrteil): FastifyReply {
  if (urteil.quelleGeloescht) {
    reply.header("X-Klarwerk-Quelle", `geloescht; ko=${urteil.quelleGeloescht}`);
  }
  return reply;
}

// SCRUM-121: Objekt-/Attachment-Speicher. Upload liefert eine ObjectRef (nur Metadaten);
// das KO speichert die Referenz + kleine Vorschau statt des großen Originals.
//
// AUFTRAG-mega76 BLOCK A: `traeger` war OPTIONAL und ist jetzt PFLICHT. Der alte Kommentar nannte
// das „KEIN stiller Rückfall, sondern der Weg für Aufrufer ohne Wissensobjekt-Bestand" — genau das
// war der Fehler: fehlte der Zugang, antwortete `urteile` mit `{ sichtbar: true }`, also mit einem
// bedingungslosen Ja für JEDEN Anhang. Ein Schutz, den der Aufrufer weglassen kann, ist keiner.
// Pflichtparameter ohne Umbau möglich: einziger Aufrufer ist die Kompositionswurzel
// (build-app.ts:1045).
// ================================================================================================
// JOB 2706 D1 (Review R2-30) — ZEHN BILDER, EINE TRAEGERSUCHE JE SEITE, UND DER ENTZUG GREIFT SOFORT.
// ================================================================================================
//
// Der Kandidaten-Speicher (sichtbarkeit.ts) merkt sich NICHT das Urteil (JOB 579 D5 und JOB 605 D5
// pinnen, dass Hochstufung und Loeschung BEIM NAECHSTEN ABRUF greifen), sondern nur die KENNUNGEN
// der Traeger, die die Suche geliefert hat — und liest jeden Kandidaten beim Urteil frisch. Was die
// Frist verzoegert, ist allein das HINZUKOMMEN eines neuen Traegers, und auch das nur, solange der
// Schreibstand der Ablage unveraendert ist (Begruendung am Kopf des Speichers). Die Frist ist EIN
// Wert (`KANDIDATEN_FRIST_MS`), ueber die Optionen der Routen ersetzbar; `0` schaltet den Speicher
// aus. Die Reihenfolge Auth-vor-Parsen (JOB 2657) bleibt unangetastet — der Speicher sitzt hinter
// `guards.requirePermission`, im Urteil.
export interface ObjectRoutesOptionen {
  /** PP05: dieselbe PP02-Umgebung der angemeldeten Person, frisch je Dateiabfrage. */
  datenUmgebung?: (user: SessionUser) => DatenUmgebung;
  /** Uhr (Millisekunden) — injizierbar fuer Tests. */
  jetzt?: () => number;
  /** Frist des Kandidaten-Speichers in Millisekunden; `0` schaltet ihn aus. */
  kandidatenFristMs?: number;
}

export function objectRoutes(
  store: ObjectStore,
  guards: Guards,
  quellen: AnhangQuellen,
  optionen: ObjectRoutesOptionen = {},
): FastifyPluginAsync {
  const speicher = new KandidatenSpeicher({
    fristMs: optionen.kandidatenFristMs ?? KANDIDATEN_FRIST_MS,
    ...(optionen.jetzt ? { jetzt: optionen.jetzt } : {}),
  });

  // Die EINE Torwache dieser Datei. Sie beantwortet „darf dieser Mensch diesen Anhang sehen"
  // ausschliesslich über das Prädikat aus Block A — keine zweite Auslegung hier.
  async function urteile(
    user: SessionUser,
    objectId: string,
    ref: ObjectRef,
    data: string,
  ): Promise<AnhangUrteil> {
    // `ObjectRef.confidentiality` ist bewusst ein roher String (object-store bleibt von
    // knowledge-object entkoppelt, types.ts:94). Hier, an der Modulgrenze, wird er EINMAL geprüft;
    // ein unbekannter Wert wird nicht geraten, sondern fällt weg.
    const eigen: SichtbarkeitsFakten = {
      confidentiality: isValidConfidentiality(ref.confidentiality) ? ref.confidentiality : null,
      // Der Hochladende ist für das ungebundene Objekt das, was der Autor für ein Wissensobjekt
      // ist: die Person, die es erzeugt hat. `lifecycle.owner` kommt serverseitig aus der
      // Anmeldung (object-routes POST), nie aus dem Body — er ist damit belastbar.
      author: ref.lifecycle?.owner ?? null,
      wordEntwurfId: ref.lifecycle?.wordSelection ? ref.lifecycle.draftId : undefined,
    };
    // mega76 A, zweite Linie unter dem Pflichtparameter: ein Aufrufer, den der Compiler nicht
    // sieht (JavaScript, `as never`, ein aus JSON gebautes Deps-Objekt), bekommt ein NEIN — nicht
    // das alte bedingungslose Ja.
    if (typeof quellen?.kos !== "function") {
      return { sichtbar: false, vertraulich: true };
    }
    // BPA-17: ein privates Folgeprodukt liest nur sein Eigentümer, solange die Quelle sichtbar ist.
    const privat = await privatesFolgeprodukt(user, objectId, ref.lifecycle, quellen);
    const normal = privat ?? (await beurteileAnhang(user, objectId, eigen, quellen, speicher));
    if (!normal.sichtbar) return normal;
    const bytes = decodeDataUrl(data)?.bytes;
    const snapshot = bytes
      ? await snapshotLesbar(
          bytes,
          objectId,
          optionen.datenUmgebung?.(user),
          ref.lifecycle?.praesentationAbleitung,
          async (id) => {
            const quelle = await store.read(id);
            return quelle ? decodeDataUrl(quelle.data)?.bytes : undefined;
          },
        )
      : ref.lifecycle?.praesentationAbleitung
        ? { sichtbar: false, vertraulich: true }
        : undefined;
    return snapshot
      ? {
          ...normal,
          sichtbar: normal.sichtbar && snapshot.sichtbar,
          vertraulich: normal.vertraulich || snapshot.vertraulich,
        }
      : normal;
  }

  // JOB 2657 D1: AUTH VOR BODY-PARSING — dasselbe Muster, das `capture-routes.ts:211-218` seit
  // WP-D1d fährt. Kein zweiter Weg: `guards.requireUser` sendet bei fehlender/ungültiger Session
  // 401, Fastify stoppt den Lifecycle daraufhin anhand `reply.sent` VOR dem Body-Parsing. Der
  // Handler prüft danach zusätzlich die konkrete Berechtigung (`ko.create`) — Defense-in-Depth.
  const requireAuthedBeforeParse = async (
    request: Parameters<Guards["requireUser"]>[0],
    reply: Parameters<Guards["requireUser"]>[1],
  ): Promise<void> => {
    await guards.requireUser(request, reply);
  };

  return async (app) => {
    app.post<{
      Body: {
        name: string;
        mime: string;
        data: string;
        kind?: ObjectKind;
        confidentiality?: string;
        // AUFTRAG-mega20 Block C: WOZU wird hochgeladen (s. object-store/src/types.ts).
        purpose?: string;
        draftId?: string;
      };
    }>(
      "/api/objects",
      { bodyLimit: OBJECTS_BODY_LIMIT, onRequest: requireAuthedBeforeParse },
      async (request, reply) => {
        const user = await guards.requirePermission("ko.create", request, reply);
        if (!user) {
          return;
        }
        try {
          const { name, mime, data, kind, confidentiality, purpose, draftId } = request.body;
          // AUFTRAG-mega20 Block C: der Zweck wird gegen die bekannte Liste geprüft und NIE geraten.
          // Ein unbekannter Wert wird zu „unknown" — also zur KONSERVATIVSTEN Einstufung, nicht zu
          // der, die der Client vielleicht gemeint hat. `owner` kommt aus der ANMELDUNG, nie aus dem
          // Body: er ist eine Herkunftsangabe, und eine erfundene Herkunft wäre schlechter als keine.
          const purposeField =
            typeof purpose === "string" && isObjectPurpose(purpose) ? { purpose } : {};
          // SCRUM-521 (WP1): Vertraulichkeit beim Upload persistieren — nur wenn es ein bekannter Level
          // ist. Ungültig/fehlend → nicht setzen; der Medien-Egress behandelt das Objekt dann fail-safe
          // als vertraulich (kein externer Transkriptions-Egress). Der Client kann so nur beim Upload
          // eine Einstufung setzen, nie nachträglich beim Analyse-Request herabstufen.
          const confidentialityField =
            typeof confidentiality === "string" && isValidConfidentiality(confidentiality)
              ? { confidentiality }
              : {};
          reply.code(201).send(
            await store.put({
              name,
              mime,
              data,
              ...(kind ? { kind } : {}),
              ...confidentialityField,
              ...purposeField,
              owner: user.id,
              ...(typeof draftId === "string" && draftId.trim() ? { draftId: draftId.trim() } : {}),
            }),
          );
        } catch (error) {
          sendError(reply, error);
        }
      },
    );

    app.get<{ Params: { id: string } }>("/api/objects/:id", async (request, reply) => {
      const user = await guards.requirePermission("ko.read", request, reply);
      if (!user) {
        return;
      }
      const obj = await store.read(request.params.id);
      const urteil: AnhangUrteil = obj
        ? await urteile(user, request.params.id, obj.ref, obj.data)
        : { sichtbar: false, vertraulich: true };
      // mega74 C: dieselbe Form wie am Wissensobjekt — nicht sichtbar sieht aus wie nicht
      // vorhanden. Ein 403 würde die Existenz des Anhangs bestätigen.
      //
      // JOB 579 D5: und derselbe Cachevertrag für BEIDE Fälle. Ob die Kennung gar nicht existiert
      // oder nur unsichtbar ist, darf sich weder am Status noch am Rumpf noch an einer Kopfzeile
      // unterscheiden — sonst wird die Kopfzeile zum Existenzorakel, das der 404 gerade verhindern
      // soll.
      if (!obj || !urteil.sichtbar) {
        mitVary(reply)
          .header("Cache-Control", CACHE_KEINE_ANTWORT)
          .code(404)
          .send({ error: "NOT_FOUND", message: "Objekt nicht gefunden." });
        return;
      }
      // Die erfolgreiche Antwort hängt am Betrachter — dieselbe Adresse liefert je nach Anmeldung
      // Metadaten oder 404.
      //
      // R-0550/R-1967: und sie trägt `data`, also DIESELBEN Bytes wie `/raw`, nur als Daten-URL.
      // Ohne eigene Kopfzeile entschied hier der Browser per Heuristik über die Wiederverwendung —
      // der Entzug wirkte am Rohbyteweg sofort und an dieser Tür nur, wenn die Heuristik mitspielte.
      // Deshalb derselbe Vertrag wie `/raw`, nach demselben Urteil: vertraulich nie speicherbar,
      // sonst Rückfrage vor jeder Wiederverwendung.
      kennzeichneGeloeschteQuelle(mitVary(reply), urteil)
        .header("Cache-Control", urteil.vertraulich ? CACHE_VERTRAULICH : CACHE_UNVERTRAULICH)
        .code(200)
        .send(
          urteil.quelleGeloescht
            ? { ...obj, quelle: { koId: urteil.quelleGeloescht, status: "geloescht" } }
            : obj,
        );
    });

    // R-0095 — DER RÜCKVERWEIS VOM ANHANG AUF SEIN WISSENSOBJEKT. Bisher kannte nur das Objekt seine
    // Anhänge (`attachments[].objectId`); vom Anhang führte kein Weg zurück. Diese Route antwortet
    // aus Sicht des ANHANGS: welche Wissensobjekte tragen ihn als Anhang? Dasselbe Tor wie die
    // beiden Nachbarrouten (unsichtbar = 404, bytegleich), dazu der Lesefilter `sichtbareFuer` —
    // ein Rückverweis darf weder Titel noch Kennung eines Objekts verraten, das der Betrachter nicht
    // lesen darf. Fließtext-Fundstellen zählen bewusst nicht: R-0095 meint die Anhangskopplung.
    app.get<{ Params: { id: string } }>("/api/objects/:id/traeger", async (request, reply) => {
      const user = await guards.requirePermission("ko.read", request, reply);
      if (!user) {
        return;
      }
      const objectId = request.params.id;
      const obj = await store.read(objectId);
      if (!obj || !(await urteile(user, objectId, obj.ref, obj.data)).sichtbar) {
        mitVary(reply)
          .header("Cache-Control", CACHE_KEINE_ANTWORT)
          .code(404)
          .send({ error: "NOT_FOUND", message: "Objekt nicht gefunden." });
        return;
      }
      // `quellen.kos` ist eine OBERMENGE (Vertrag in sichtbarkeit.ts) — erst auf die echten Träger
      // eingrenzen, dann EIN unbedingter Lesefilter über alle.
      const kandidaten = (await quellen.kos(objectId)).filter((ko) =>
        (ko.attachments ?? []).some((a) => a.objectId === objectId),
      );
      const traeger: AnhangTraegerVerweis[] = [];
      const gesehen = new Set<string>();
      for (const ko of sichtbareFuer(user, kandidaten)) {
        if (!gesehen.has(ko.id)) {
          gesehen.add(ko.id);
          traeger.push({ id: ko.id, title: ko.title ?? "" });
        }
      }
      // Die Antwort hängt am Betrachter und an jedem späteren Entzug — nichts davon darf liegen.
      mitVary(reply).header("Cache-Control", CACHE_KEINE_ANTWORT).code(200).send({ traeger });
    });

    // SCRUM-45/46/48 (KW-STR): rohe Bytes für <img src="/api/objects/:id/raw"> im Editor-Body.
    app.get<{ Params: { id: string } }>("/api/objects/:id/raw", async (request, reply) => {
      const user = await guards.requirePermission("ko.read", request, reply);
      if (!user) {
        return;
      }
      const obj = await store.read(request.params.id);
      const urteil: AnhangUrteil = obj
        ? await urteile(user, request.params.id, obj.ref, obj.data)
        : { sichtbar: false, vertraulich: true };
      if (!obj || !urteil.sichtbar) {
        // JOB 579 D5: bytegleich zur Metadatenroute — Status, Rumpf und Cachevertrag.
        mitVary(reply)
          .header("Cache-Control", CACHE_KEINE_ANTWORT)
          .code(404)
          .send({ error: "NOT_FOUND", message: "Objekt nicht gefunden." });
        return;
      }
      const decoded = decodeDataUrl(obj.data);
      if (!decoded) {
        // JOB 579 D5: auch dieser Zweig ist eine Nichtauslieferung. Ohne die Zeile erbte er die
        // Vorgabe der Route — also eine positive Cachezusage für eine Antwort, die gar keine
        // Bytes trägt.
        mitVary(reply)
          .header("Cache-Control", CACHE_KEINE_ANTWORT)
          .code(415)
          .send({ error: "UNSUPPORTED", message: "Kein dekodierbares Objekt." });
        return;
      }
      // SCRUM-503: Content-Type NICHT aus dem nutzerkontrollierten `mime` durchreichen. Nur eine
      // Allowlist gefahrloser Bild-Typen wird inline mit echtem Typ ausgeliefert; alles andere wird
      // neutralisiert (octet-stream + attachment), sodass kein `text/html`/SVG inline auf dem
      // App-Origin rendert. nosniff verhindert MIME-Sniffing auf octet-stream.
      const claimedMime = obj.ref.mime || decoded.mime;
      const isSafeInlineImage = SAFE_INLINE_IMAGE_MIMES.has(claimedMime);
      kennzeichneGeloeschteQuelle(mitVary(reply), urteil)
        .header("Content-Type", isSafeInlineImage ? claimedMime : "application/octet-stream")
        .header("X-Content-Type-Options", "nosniff")
        .header(
          "Content-Disposition",
          isSafeInlineImage
            ? "inline"
            : `attachment; filename="${safeAttachmentName(obj.ref.name)}"`,
        )
        // AUFTRAG-mega74 BLOCK C (G4): siehe die Begründung am Kopf der Datei. Die Stufe kommt aus
        // dem GESPEICHERTEN Objekt, nie aus der Anfrage.
        .header("Cache-Control", urteil.vertraulich ? CACHE_VERTRAULICH : CACHE_UNVERTRAULICH)
        .code(200)
        .send(decoded.bytes);
    });
  };
}

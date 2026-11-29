import { randomUUID } from "node:crypto";
import {
  type CreateKoInput,
  type DokumentHerkunft,
  type KoAussageart,
  type KoSource,
  TRASH_RETENTION_DAYS,
  createOperationFingerprint,
  isConfidentialityDowngrade,
  isValidConfidentiality,
  normalizeNegativwissen,
} from "../../knowledge-object";
import { mitKanonischerAussage } from "../../structure";
import { normalizeAblauf } from "./ablauf";
import { DRAFT_LIMITS } from "./draft-limits";
import {
  ENTWURFS_INDEX_FASSUNG,
  type EntwurfsIndexStatus,
  entwurfsIndexVon,
} from "./entwurfs-index";
import type { DraftRepo } from "./repo";
import {
  CaptureError,
  type Draft,
  type DraftPayload,
  type EntwurfImPapierkorb,
  type NaechsterSchritt,
} from "./types";

export interface CaptureServiceDeps {
  repo: DraftRepo;
  now?: () => number;
  genId?: () => string;
  /** Vor einer fachlichen Übernahme oder endgültigen Entfernung: offene Eingangsannahme prüfen.
   * Die Composition-Root bindet hier nur den Mailadapter; andere Entwürfe bleiben unverändert. */
  pruefeVerbrauch?: (draft: Draft) => Promise<void>;
  /**
   * AUFTRAG-mega20 Block D: existiert dieses Objekt im Objektspeicher?
   *
   * INJIZIERT und nicht importiert — capture darf den Object-Store nicht kennen (Modulgrenze,
   * dependency-cruiser). Die Composition-Root reicht die Auflösung herein; damit bleibt die Prüfung
   * hier ohne Persistenzkenntnis und in jedem Test ohne Objektspeicher ausführbar.
   *
   * FEHLT die Verdrahtung, findet KEINE Prüfung statt und die Referenzen reisen unverändert mit —
   * bewusst kein künstlicher Fehler, aber auch keine erfundene Zusage: `verifyDraftAnchors` sagt
   * dann ehrlich, dass es nichts geprüft hat.
   */
  objectExists?: (objectId: string, draftId: string) => Promise<boolean>;
  /**
   * JOB 3934 RUNDE 3 — DIE STUFENREGEL FÜR BELEGSTELLEN, injiziert wie `objectExists`.
   *
   * DER BEFUND (BEN, Urteil zu Runde 2): der Promote übernahm die Belegstellen des Entwurfs, ohne
   * die Admin-Stufe „externes Wissen" zu befragen. Gemessen wurde, was daraus folgt: auf `blocked`
   * UND auf der WERKSVORGABE `search_on_click` weist `PUT /api/kos/:id` (`action: "add-source"`)
   * dieselbe Quelle mit 403 `EXTERNAL_ATTACH_BLOCKED` ab, während der Promote sie mit 201
   * speicherte. Mein Gegenargument aus Runde 2 — „die Adresse reist nicht mit, also ist es
   * fail-closed" — WAR FALSCH: die Regel verbietet auf restriktiven Stufen auch die ADRESSLOSE
   * Quelle, wenn sie nicht nachweislich auf ein Dokument des Hauses zeigt
   * (`decideExternalAttach`, external-search/src/attach-policy.ts:197-211, Zweig
   * `unanchored-source`). Eine Adresse weglassen war also keine Absicherung, sondern genau der
   * Weg, den bens Auflage an `add-source` schon einmal geschlossen hat.
   *
   * INJIZIERT und nicht importiert, aus demselben Grund wie `objectExists`: `capture` darf
   * `external-search` nicht kennen (Modulgrenze, dependency-cruiser). Die Composition-Root kennt
   * beide und beschafft die TATSACHEN — Stufe aus dem Admin-Bestand, Reichweite aus der Adresse
   * gegen die konfigurierte Origin-Allowlist. Keine dieser Angaben stammt aus dem Client-Body.
   *
   * SIE WIRFT, statt eine Entscheidung zurückzugeben: der Fehlername dieser Abweisung
   * (`EXTERNAL_ATTACH_BLOCKED`) gehört `knowledge-object`/der Route und steht nicht in
   * `CaptureErrorCode` — ihn hier zu erfinden hiesse, demselben Versäumnis einen zweiten Namen zu
   * geben (der Fehler, den JOB 3618 abgeschafft hat). Deshalb entsteht der Fehler dort, wo sein
   * Name zu Hause ist, und diese Funktion reicht ihn nur durch.
   *
   * FEHLT die Verdrahtung, findet KEINE Prüfung statt — dieselbe ehrliche Lücke wie bei
   * `objectExists` und aus demselben Grund: ein Dienst, der ohne Composition-Root gebaut wird
   * (Modultests), soll nicht an einer Stufe scheitern, die es in seinem Aufbau gar nicht gibt.
   * Produktiv gibt es genau eine Composition-Root (`assembleServices`), und die verdrahtet sie.
   */
  /**
   * JOB 3934 RUNDE 4 — DIESE TATSACHEN SIND ROH, WEIL DIE ABGELEITETE EIN LOCH WAR.
   *
   * DER BEFUND (BEN, Urteil zu Runde 3, Abschnitt EIGENE MESSUNG, Cloud-Lauf
   * `5fe381495c62762c947b56b7`): Runde 3 reichte hier einen FERTIG GERECHNETEN Wahrheitswert
   * `ankerGeprueft` herein — `anker.checked && quelle.objectId !== undefined`. Der sagte nur, dass
   * IRGENDEIN Objekt unter dieser Kennung existiert, nie WEM es gehört. Gemessen wurde, was daraus
   * folgt: die Kennung eines FREMDEN Originals, dessen `GET /api/objects/:id` dem Einreichenden
   * 404 liefert und das `add-source` mit 403 abweist, machte aus einer auf `blocked` und
   * `search_on_click` verbotenen Belegstelle eine erlaubte — der Promote antwortete 201, und es
   * entstanden zwei Wissensobjekte statt eines. Eine fremde Kennung war damit ein
   * Berechtigungsnachweis, und genau das darf sie nicht sein (bens Maßstab, wörtlich in
   * app/src/sichtbarkeit.ts:578: „Exakte UUIDs sind kein Berechtigungsnachweis; ihre
   * Unerratbarkeit darf eine fehlende Autorisierung nicht ersetzen.").
   *
   * DESHALB RECHNET `capture` DIESE FRAGE NICHT MEHR AUS. Sie ist nicht beantwortbar, ohne das
   * Original zu LADEN und seinen Hochladenden anzusehen — und der Objektspeicher liegt hinter der
   * Modulgrenze (`objectExists` liefert bewusst nur ja/nein). Was hier hinausgeht, sind deshalb nur
   * noch Tatsachen, die `capture` wirklich hat: die Adresse, die Kennung, das Ergebnis der
   * Existenzprüfung und die Menschen, denen der Entwurf gehört. Die ENTSCHEIDUNG fällt in der
   * Composition-Root, die das Original lädt (`assembleServices`, app/src/build-app.ts).
   */
  pruefeBelegstelle?: (fakten: {
    /** Die Adresse der Belegstelle, wie der Entwurf sie trägt (`undefined` = adresslos). */
    url: string | undefined;
    /**
     * Die Objektkennung, auf die sich diese Belegstelle beruft (`undefined` = beruft sich auf
     * keins). SIE IST EINE BEHAUPTUNG DES ENTWURFS und für sich genommen kein Nachweis — wer sie
     * liest, muss das Original laden und seinen Hochladenden prüfen.
     */
    objectId: string | undefined;
    /**
     * Hat die Existenzprüfung wirklich stattgefunden und das Original vorhanden gefunden?
     * Nur `true`, wenn `DraftAnchorCheck.checked` gilt — ein „konnte nicht geprüft werden" ist hier
     * NICHT in Ordnung, sondern ein Nein. Sagt NICHTS darüber, wem das Original gehört.
     */
    ankerVorhanden: boolean;
    /**
     * Die Menschen, denen der Entwurf gehört. Beide Angaben stehen serverseitig am Entwurf und sind
     * vom Client nicht setzbar; dieselbe Paarung, die das Haus schon als „die Menschen, denen der
     * Entwurf gehört" führt (app/src/sichtbarkeit.ts:609).
     */
    entwurf: { id: string; originalAuthor: string; lastEditor: string };
  }) => Promise<void>;
}

/**
 * AUFTRAG-mega20 Block D — DAS ERGEBNIS DER ANKERPRÜFUNG EINES ENTWURFS.
 *
 * `checked: false` heißt „konnte nicht geprüft werden" (keine Auflösung verdrahtet) und ist
 * ausdrücklich NICHT dasselbe wie „alles in Ordnung". Der Unterschied steht hier im Typ, damit ihn
 * niemand versehentlich einebnet.
 */
export interface DraftAnchorCheck {
  checked: boolean;
  /** Die Objektkennungen, auf die sich der Entwurf beruft, die es aber nicht (mehr) gibt. */
  missing: string[];
}

/**
 * Die Objektkennungen, auf die sich dieser Entwurf beruft — einmal im Code.
 *
 * JOB 1171 D1: bis hierher stand diese Sammlung inline in `verifyDraftAnchors`. Die Ableitung des
 * naechsten Schritts braucht dieselbe Menge (um „nicht pruefbar" von „nichts zu pruefen" zu
 * unterscheiden), und zwei Auffassungen davon, was ein Anker dieses Entwurfs ist, waeren eine zu
 * viel. Reine Extraktion: dieselben Felder, dieselbe Reihenfolge, dieselbe Filterung — es aendert
 * sich kein Verhalten.
 */
function ankerKennungen(draft: Draft): string[] {
  return [
    ...new Set(
      [
        ...(draft.payload.pendingSources ?? []).map((src) => src.objectId),
        // Auch die gesicherten Originale selbst: ein Ankerdokument ohne zugehörige Belegstelle
        // wäre zwar nutzlos, aber es steht im Entwurf — und was im Entwurf steht, wird geprüft.
        ...(draft.payload.anchorDocuments ?? []).map((doc) => doc.objectId),
      ].filter((id): id is string => typeof id === "string" && id.length > 0),
    ),
  ];
}

// ================================================================================================
// JOB 1171 D1 (KA8 Stufe 1a) — DIE ABLEITUNG DES NAECHSTEN SINNVOLLEN SCHRITTS.
// ================================================================================================
//
// KEIN SICHTBARER NUTZEN. Diese Funktion ist der Datenlieferant, nicht die Karte. Sie aendert
// nichts und speichert nichts; sie liest den Entwurf und das Ergebnis der Ankerpruefung, die der
// Aufrufer ohnehin schon in der Hand hat.
//
// DIE KO-PFLICHTFELDER sind genau die, an denen `toKoInput` weiter unten mit INCOMPLETE
// abbricht. Sagte die Auskunft „einreichen" und das Einreichen scheiterte, waere sie eine Zusage
// ohne Deckung — also muss sie DASSELBE beurteilen.
//
// JOB 3082 (Q3 a): `confidentiality` IST SEIT DIESEM AUFTRAG EINES DAVON. Ein Wissensobjekt, bei
// dem niemand die Vertraulichkeit gewaehlt hat, entsteht nicht mehr — Station 3 des Nordsterns
// („Vertraulichkeit klar") ist keine Bitte an die Oberflaeche, sondern eine Bedingung des
// Einreichens. Der Promote-Weg ist auch ohne Oberflaeche erreichbar; eine Pflicht, die nur der
// Client kennt, ist keine.
//
// Und zwar mit derselben SCHAERFE: `toKoInput` prueft `!p.title` (falsy), nicht auf Leerraum.
// Ein Titel aus lauter Leerzeichen kommt dort durch — hier deshalb ebenso. Strenger zu pruefen
// waere eine stille Verschaerfung an einer Stelle, an der niemand sie erwartet: die Auskunft
// verlangte Nacharbeit, wo das Einreichen laengst ginge.
//
// `toKoInput` ruft diese Funktion NICHT auf, und das ist Absicht: seine vier Einzelpruefungen
// verengen dort die Typen fuer die nachfolgende Zuweisung; ein Funktionsaufruf verloere das und
// braeuchte Behauptungen (`as`) statt Beweise. Die Uebereinstimmung ist deshalb NICHT behauptet,
// sondern gepinnt — der Vertragstest fuehrt beide Wege ueber dieselben Entwuerfe und vergleicht.
const KO_PFLICHTFELDER = ["title", "statement", "type", "category", "confidentiality"] as const;

/**
 * Fehlt dieses Pflichtfeld?
 *
 * JOB 3082: Fuer `confidentiality` ist „vorhanden" nicht genug — ein beliebiger String ist keine
 * Einstufung, und die Pflicht waere sonst mit einem Tippfehler zu umgehen. Geprueft wird deshalb
 * mit `isValidConfidentiality` (knowledge-object), zeichengleich zu `toKoInput` weiter unten. Fuer
 * die uebrigen vier bleibt es bei der bisherigen SCHAERFE: falsy, nicht auf Leerraum — ein Titel
 * aus Leerzeichen kommt beim Einreichen durch, also darf die Auskunft nicht strenger sein.
 */
function pflichtfeldFehlt(payload: DraftPayload, feld: (typeof KO_PFLICHTFELDER)[number]): boolean {
  return feld === "confidentiality"
    ? !isValidConfidentiality(payload.confidentiality)
    : !payload[feld];
}

function fehlendePflichtfelder(payload: DraftPayload): string[] {
  return KO_PFLICHTFELDER.filter((feld) => pflichtfeldFehlt(payload, feld)).map(
    (feld) => `payload.${feld}`,
  );
}

/**
 * Der naechste sinnvolle Schritt — oder NICHTS.
 *
 * DIE REIHENFOLGE IST DIE AUSSAGE, und sie ist begruendet:
 *
 *  1. FEHLENDE ANKER zuerst. Sie sind der einzige Zustand, der bereits entschieden ist: der
 *     Entwurf beruft sich auf ein Original, das der Objektspeicher nicht kennt. `toKoInput` bricht
 *     hier hart mit MISSING_DRAFT_ANCHOR ab — alles andere zu raten waere sinnlos.
 *
 *  2. FEHLENDE PFLICHTFELDER als Naechstes, und ausdruecklich VOR der Pruefbarkeitsfrage: dass
 *     ein Entwurf ohne Kernaussage nicht eingereicht werden kann, steht unabhaengig davon fest,
 *     ob sein Ankerbestand pruefbar war.
 *
 *  3. DER EHRLICHE LEERFALL. Beruft sich der Entwurf auf Originale, konnte die Existenz aber
 *     nicht geprueft werden (`checked: false`), dann ist UNBEKANNT, ob das Einreichen gelaenge.
 *     Hier kommt NICHTS zurueck — kein Satz, kein leeres Feld. Der Bestand hat diesen Unterschied
 *     eigens im Typ vorgesehen (`DraftAnchorCheck`, oben: „`checked: false` heisst ‚konnte nicht
 *     geprueft werden' und ist ausdruecklich NICHT dasselbe wie ‚alles in Ordnung'"). Ihn hier
 *     einzuebnen hiesse, eine Zusage ohne Deckung zu geben.
 *
 *     Traegt der Entwurf gar keinen Ankerbezug, greift der Fall NICHT: dann gibt es nichts zu
 *     pruefen, und eine nicht verdrahtete Pruefung nimmt der Auskunft nichts.
 *
 *  4. SONST: einreichen. Herkunft sind die vier Pflichtfelder, die den Weg tatsaechlich freigeben.
 */
export function leiteNaechstenSchrittAb(
  draft: Draft,
  anker: DraftAnchorCheck,
): NaechsterSchritt | undefined {
  if (anker.missing.length > 0) {
    return { art: "anker_fehlt", herkunft: ["anchorsMissing"] };
  }
  const fehlend = fehlendePflichtfelder(draft.payload);
  if (fehlend.length > 0) {
    return { art: "vervollstaendigen", herkunft: fehlend };
  }
  if (!anker.checked && ankerKennungen(draft).length > 0) {
    return undefined;
  }
  return {
    art: "einreichen",
    herkunft: KO_PFLICHTFELDER.map((feld) => `payload.${feld}`),
  };
}

// SCRUM-524 P.1 (WP5): Entwürfe sind ein GETEILTER Pool (FR-CAP-06) und ihr bodyHtml wird beim Fortsetzen
// im Editor gerendert. Der bodyHtml wurde bisher ROH persistiert und erst beim Promote zum KO sanitisiert
// → ein gespeicherter <script>/onerror/javascript:-Payload konnte bei einem fremden Resume ausgeführt
// werden (Stored XSS). Fix: an der PERSISTENZ-Grenze (jedes Speichern) serverseitig mit dem etablierten
// Allowlist-Sanitizer säubern — dieselbe harte Grenze wie beim KO (NFR-SEC-04). Gültige Formatierung
// (fett/kursiv/Listen/Links) übersteht das; aktives Markup nicht. Leerer/kein Body bleibt unverändert.
function sanitizeDraftPayload(payload: DraftPayload): DraftPayload {
  return mitKanonischerAussage(payload);
}

// AUFTRAG-mega5 Block B (bens Zusatzpunkt 1): Runtime-Normalisierung + harte Obergrenzen für die neu
// persistierten Strukturen an DERSELBEN Persistenz-Grenze wie der bodyHtml-Sanitizer. Ein
// authentifizierter ko.create-Nutzer konnte bisher malformte oder sehr große Strukturen speichern
// (reviewerIds: "x", tausende pendingSources, javascript:-URLs), an denen der Resume später mit
// .map()/.includes() scheitert. Regeln: falscher Container-Typ → Feld wird verworfen; Einträge über
// dem Cap → abgeschnitten; überlange Felder → gekürzt; URLs nur http/https (Allowlist), alles andere
// wird verworfen, nicht gespeichert. Ergebnis ist IMMER vertragskonform — nie ein Absturz beim
// Fortsetzen. extResults (voller Treffer-Cache) verlässt den Vertrag komplett (mega5 Block C,
// Datenminimierung): auch Alt-/Fremd-Payloads werden beim nächsten Schreiben davon befreit.
// AUFTRAG-mega6 Block D: die Zahlen stehen nicht mehr hier, sondern in der GEMEINSAMEN Quelle
// draft-limits.ts — aus derselben Datei leitet auch die Oberfläche ihre sichtbaren Grenzen ab
// (apps/web/src/lib/draftLimits.ts). So können Server und UI nicht auseinanderlaufen.
const MAX_REVIEWERS = DRAFT_LIMITS.reviewers;
const MAX_REVIEWER_ID_LEN = DRAFT_LIMITS.reviewerId;
const MAX_SOURCES = DRAFT_LIMITS.sources;
const MAX_SOURCE_LABEL_LEN = DRAFT_LIMITS.sourceLabel;
const MAX_URL_LEN = DRAFT_LIMITS.sourceUrl;
const MAX_SOURCE_EXCERPT_LEN = DRAFT_LIMITS.sourceExcerpt;
const MAX_SOURCE_PROVIDER_LEN = DRAFT_LIMITS.sourceProvider;
// AUFTRAG-mega20 Block D: Längendeckel der persistierten Original-Referenz (anchorKey/objectId).
const MAX_SOURCE_REF_LEN = DRAFT_LIMITS.sourceRef;
const MAX_EXT_QUERY_LEN = DRAFT_LIMITS.extQuery;
const MAX_INTERVIEW_ANSWERS = DRAFT_LIMITS.interviewAnswers;
const MAX_INTERVIEW_TEXT_LEN = DRAFT_LIMITS.interviewText;
const MAX_INTERVIEW_QUESTION_LEN = DRAFT_LIMITS.interviewQuestion;
// R-1624: dieselbe Obergrenze wie der Bildbefund im Reasoner (`MAX_INTERVIEW_IMAGE_CONTEXT_LENGTH`,
// services/reasoner/src/provider.ts) — hier eigenständig, damit capture nicht vom reasoner abhängt.
const MAX_INTERVIEW_IMAGE_CONTEXT_LEN = 300;

function cappedString(value: unknown, max: number): string | undefined {
  return typeof value === "string" ? value.slice(0, max) : undefined;
}

// http/https-Allowlist: nur vollständige, parsebare Web-URLs überleben; javascript:, data:,
// file: usw. werden verworfen (nicht gespeichert) — sie haben im Entwurf nichts verloren.
function safeHttpUrl(value: unknown): string | undefined {
  if (typeof value !== "string") {
    return undefined;
  }
  const candidate = value.trim().slice(0, MAX_URL_LEN);
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return candidate;
    }
  } catch {
    // keine parsebare URL → verwerfen
  }
  return undefined;
}

function normalizeReviewerIds(value: unknown): string[] | undefined {
  if (!Array.isArray(value)) {
    return undefined;
  }
  const ids = value
    .filter((id): id is string => typeof id === "string" && id.trim().length > 0)
    .map((id) => id.slice(0, MAX_REVIEWER_ID_LEN));
  return [...new Set(ids)].slice(0, MAX_REVIEWERS);
}

function normalizePendingSources(value: unknown): DraftPayload["pendingSources"] {
  if (!Array.isArray(value)) {
    return undefined;
  }
  const sources: NonNullable<DraftPayload["pendingSources"]> = [];
  for (const entry of value.slice(0, MAX_SOURCES)) {
    if (typeof entry !== "object" || entry === null) {
      continue;
    }
    const raw = entry as Record<string, unknown>;
    const label = cappedString(raw.label, MAX_SOURCE_LABEL_LEN)?.trim();
    if (!label) {
      continue; // Label ist Pflicht (gleiche Regel wie beim KO-add-source)
    }
    const url = safeHttpUrl(raw.url);
    const excerpt = cappedString(raw.excerpt, MAX_SOURCE_EXCERPT_LEN);
    const sourceProvider = cappedString(raw.sourceProvider, MAX_SOURCE_PROVIDER_LEN);
    // AUFTRAG-mega20 Block D: die neuen Referenzfelder durchlaufen DIESELBE Härtung wie alles
    // andere an dieser Grenze — Typ, Länge, Trim. Sie sind keine Ausnahme, nur weil sie technisch
    // aussehen: sie kommen aus demselben Client-Body wie Label und Auszug.
    //
    // Und sie werden hier NICHT gegen den Bestand geprüft. Das ist Absicht: capture kennt den
    // Objektspeicher nicht (Modulgrenze), und die Prüfung gehört an die Stelle, an der etwas davon
    // ABHÄNGT — also ans Fortsetzen und ans Einreichen (verifyDraftAnchors). Eine Prüfung beim
    // Speichern wäre außerdem zu früh: sie würde einen Entwurf ablehnen, dessen Original in genau
    // diesem Moment noch hochgeladen wird.
    const anchorKey = cappedString(raw.anchorKey, MAX_SOURCE_REF_LEN)?.trim();
    const objectId = cappedString(raw.objectId, MAX_SOURCE_REF_LEN)?.trim();
    sources.push({
      label,
      ...(url !== undefined ? { url } : {}),
      ...(excerpt !== undefined ? { excerpt } : {}),
      ...(sourceProvider !== undefined ? { sourceProvider } : {}),
      ...(anchorKey ? { anchorKey } : {}),
      ...(objectId ? { objectId } : {}),
    });
  }
  return sources;
}

/**
 * AUFTRAG-mega20 Block D: die gesicherten Originale des Entwurfs, mit derselben Härte wie alles
 * andere an dieser Grenze — Typ, Menge, Länge, Trim.
 *
 * VOLLSTÄNDIG ODER GAR NICHT: fehlt eine der vier Angaben, fällt der Eintrag weg. Ein halber
 * Anker (Kennung ohne Name, Name ohne Kennung) wäre die Behauptung ohne Deckung, die dieser Block
 * gerade beseitigt — und sie fiele erst beim Einreichen auf, wo sie am teuersten ist.
 *
 * Die Mengengrenze ist DRAFT_LIMITS.sources: mehr Ankerdokumente als Belegstellen kann es nicht
 * geben, und ein fremder Payload soll den Entwurf nicht über diesen Weg aufblähen.
 */
function normalizeAnchorDocuments(value: unknown): DraftPayload["anchorDocuments"] {
  if (!Array.isArray(value)) {
    return undefined;
  }
  const docs: NonNullable<DraftPayload["anchorDocuments"]> = [];
  const gesehen = new Set<string>();
  for (const entry of value.slice(0, MAX_SOURCES)) {
    if (typeof entry !== "object" || entry === null) {
      continue;
    }
    const raw = entry as Record<string, unknown>;
    const key = cappedString(raw.key, MAX_SOURCE_REF_LEN)?.trim();
    const objectId = cappedString(raw.objectId, MAX_SOURCE_REF_LEN)?.trim();
    const name = cappedString(raw.name, MAX_SOURCE_LABEL_LEN)?.trim();
    const mime = cappedString(raw.mime, MAX_SOURCE_PROVIDER_LEN)?.trim();
    if (!key || !objectId || !name || !mime || gesehen.has(key)) {
      continue;
    }
    gesehen.add(key);
    docs.push({ key, objectId, name, mime });
  }
  return docs;
}

function normalizeSourceForm(value: unknown): DraftPayload["sourceForm"] {
  if (typeof value !== "object" || value === null) {
    return undefined;
  }
  const raw = value as Record<string, unknown>;
  const form = {
    label: cappedString(raw.label, MAX_SOURCE_LABEL_LEN) ?? "",
    url: safeHttpUrl(raw.url) ?? "",
    excerpt: cappedString(raw.excerpt, MAX_SOURCE_EXCERPT_LEN) ?? "",
  };
  return form.label || form.url || form.excerpt ? form : undefined;
}

function normalizeInterview(value: unknown): DraftPayload["interview"] {
  if (typeof value !== "object" || value === null) {
    return undefined;
  }
  const raw = value as Record<string, unknown>;
  const answers = (Array.isArray(raw.answers) ? raw.answers : [])
    .filter((a): a is string => typeof a === "string")
    .map((a) => a.slice(0, MAX_INTERVIEW_TEXT_LEN))
    .slice(0, MAX_INTERVIEW_ANSWERS);
  const answer = cappedString(raw.answer, MAX_INTERVIEW_TEXT_LEN);
  const question = cappedString(raw.question, MAX_INTERVIEW_QUESTION_LEN);
  // R-1624: Bildbefund nur als nichtleerer, gekappter Text; alles andere fällt weg.
  const imageContext =
    typeof raw.imageContext === "string"
      ? raw.imageContext.trim().slice(0, MAX_INTERVIEW_IMAGE_CONTEXT_LEN).trim()
      : "";
  const topic = cappedString(raw.topic, MAX_INTERVIEW_QUESTION_LEN)?.trim();
  const started = raw.started === true;
  // Substanzlose Hülle ({} o. ä.) gar nicht erst speichern — der Resume hätte nichts wiederherzustellen.
  if (!started && answers.length === 0 && answer === undefined && question === undefined) {
    return undefined;
  }
  return {
    started,
    answers,
    ...(answer !== undefined ? { answer } : {}),
    ...(question !== undefined ? { question } : {}),
    ...(typeof raw.done === "boolean" ? { done: raw.done } : {}),
    ...(typeof raw.demo === "boolean" ? { demo: raw.demo } : {}),
    ...(imageContext.length > 0 ? { imageContext } : {}),
    // AUFNAHME 20260922 · WISSEN-INTERVIEW: nur echte Wahrheitswerte und ein begrenztes Thema.
    ...(raw.tree === true ? { tree: true } : {}),
    ...(topic ? { topic } : {}),
    ...(raw.confirmed === true ? { confirmed: true } : {}),
  };
}

// Aufnahme `gesamt-ocr` (FR-CAP-05): Deckel für die gesicherten Bildtext-Abschnitte. Bewusst
// großzügig (ein Entwurf trägt höchstens wenige Bilder), aber endlich — wie jede andere Struktur
// des Entwurfs. Nur Bildname und Text, beide als Zeichenkette; Leeres wird nicht gespeichert.
const MAX_OCR_ABSCHNITTE = 20;
const MAX_OCR_NAME_LEN = 300;
const MAX_OCR_TEXT_LEN = 20_000;

function normalizeOcrAbschnitte(value: unknown): DraftPayload["ocrAbschnitte"] {
  if (!Array.isArray(value)) {
    return undefined;
  }
  return value
    .filter((e): e is Record<string, unknown> => typeof e === "object" && e !== null)
    .map((e) => ({
      name: cappedString(e.name, MAX_OCR_NAME_LEN) ?? "",
      text: (cappedString(e.text, MAX_OCR_TEXT_LEN) ?? "").trim(),
    }))
    .filter((e) => e.text.length > 0)
    .slice(0, MAX_OCR_ABSCHNITTE);
}

function normalizeDraftPayload(payload: DraftPayload): DraftPayload {
  const raw = payload as Record<string, unknown>;
  // Die neuen Strukturen werden per Destrukturierung AUS dem Payload gelöst und nur normalisiert
  // (und nur wenn vorhanden) wieder eingesetzt — so überlebt kein malformter Container den
  // Schreibvorgang. Block C (Datenminimierung): der volle Treffer-Cache (extResults) wird dabei
  // nie persistiert — auch nicht aus Alt-Payloads, die das Feld noch tragen (continueDraft merged
  // über den Bestand).
  const {
    reviewerIds: _reviewerIds,
    pendingSources: _pendingSources,
    // AUFTRAG-mega20 Block D: die gesicherten Originale laufen durch dieselbe Schleuse.
    anchorDocuments: _anchorDocuments,
    sourceForm: _sourceForm,
    extQuery: _extQuery,
    interview: _interview,
    // Aufnahme `gesamt-ocr`: die gesicherten Bildtext-Abschnitte laufen durch dieselbe Schleuse.
    ocrAbschnitte: _ocrAbschnitte,
    extResults: _extResults,
    // BILDSCHIRMABLÄUFE: der Ablauf läuft durch dieselbe Schleuse (`./ablauf.ts`).
    ablauf: _ablauf,
    // R-1664/R-2179: die geführten Negativwissen-Angaben ebenfalls (Normalform aus knowledge-object).
    negativwissen: _negativwissen,
    ...rest
  } = payload as DraftPayload & { extResults?: unknown };
  const next: DraftPayload = normalizeOriginIn(rest);

  const reviewerIds = normalizeReviewerIds(raw.reviewerIds);
  if (reviewerIds !== undefined && reviewerIds.length > 0) {
    next.reviewerIds = reviewerIds;
  }
  const pendingSources = normalizePendingSources(raw.pendingSources);
  if (pendingSources !== undefined && pendingSources.length > 0) {
    next.pendingSources = pendingSources;
  }
  const anchorDocuments = normalizeAnchorDocuments(raw.anchorDocuments);
  if (anchorDocuments !== undefined && anchorDocuments.length > 0) {
    next.anchorDocuments = anchorDocuments;
  }
  const sourceForm = normalizeSourceForm(raw.sourceForm);
  if (sourceForm !== undefined) {
    next.sourceForm = sourceForm;
  }
  const extQuery = cappedString(raw.extQuery, MAX_EXT_QUERY_LEN);
  if (extQuery !== undefined && extQuery.trim().length > 0) {
    next.extQuery = extQuery;
  }
  const interview = normalizeInterview(raw.interview);
  if (interview !== undefined) {
    next.interview = interview;
  }
  const ocrAbschnitte = normalizeOcrAbschnitte(raw.ocrAbschnitte);
  if (ocrAbschnitte !== undefined && ocrAbschnitte.length > 0) {
    next.ocrAbschnitte = ocrAbschnitte;
  }
  const ablauf = normalizeAblauf(raw.ablauf);
  if (ablauf !== undefined) {
    next.ablauf = ablauf;
  }
  const negativwissen = normalizeNegativwissen(raw.negativwissen);
  if (negativwissen !== undefined) {
    next.negativwissen = negativwissen;
  }
  return next;
}

// AUFTRAG-mega6 Block B (bens ROT 2, Weg zwei): PUT bleibt ein partieller Merge — fünf von sieben
// Frontend-Aufrufern (Mobile ×2, Vordertür ×2, Offline-Queue) senden bewusst nur {title?, statement?}
// bzw. einen Vordertür-Ausschnitt und HÄNGEN daran, dass die übrigen Felder überleben. Echte
// Replace-Semantik würde bei jedem Mobil-Speichern bodyHtml/Metadaten löschen. Statt der Semantik
// ändert sich daher die GENAUIGKEIT des Merges:
//
//   Schlüssel NICHT mitgeschickt (oder Wert `undefined`) ⇒ Altwert bleibt.
//   Schlüssel mitgeschickt mit LEERWERT ([], "", leeres Formular, leeres Interview) ⇒ Altwert geht.
//
// Der zweite Fall funktioniert, weil normalizeDraftPayload NACH dem Merge läuft und leere optionale
// Strukturen nicht wieder einsetzt. Der explizite `undefined`-Ausschluss hier ist der Unterschied,
// der beide Fälle eindeutig macht: ein Aufrufer, der ein Feld gar nicht meint, kann es nicht mehr
// versehentlich löschen (`{ ...base, ...{ x: undefined } }` hätte x auf undefined gesetzt und die
// Normalisierung hätte den Altwert verworfen).
function mergeDraftPayload(base: DraftPayload, changes: DraftPayload): DraftPayload {
  const merged: Record<string, unknown> = { ...base };
  for (const [key, value] of Object.entries(changes)) {
    if (value === undefined) {
      continue; // „nicht mitgeschickt" ist kein „ausdrücklich geleert"
    }
    merged[key] = value;
  }
  return merged as DraftPayload;
}

// ================================================================================================
// R-0632 · EINE GESPEICHERTE STUFE EINES WORD-ENTWURFS WIRD NUR ANGEHOBEN, NIE GESENKT.
// ================================================================================================
//
// Der Originalpunkt (R-0632) spricht vom „aus Word eingereichten Entwurf": im Panel wählt der
// Mensch die Stufe mit einem Klick, und eine einmal gespeicherte Stufe kann später nur angehoben
// werden. Geprüft wird deshalb genau dort, wo ein gespeicherter Entwurf fortgeschrieben wird —
// `continueDraft`, über den auch der Promote seinen mitgeschickten Rumpf schreibt.
//
// ABGEGRENZT, ausdrücklich: (1) NUR Entwürfe mit `origin: "word_addin"` — für Entwürfe des Blatts
// nennt keine Quelle diese Regel, und dort korrigiert der Mensch seine Wahl vor dem Einreichen.
// (2) NUR eine GÜLTIGE gespeicherte Stufe zählt; ein Entwurf ohne Stufe hat nichts zu senken.
// (3) Am WISSENSOBJEKT gilt weiterhin SCRUM-509 (Senken mit Prüfer-/Admin-Rolle). Dass R-0632
// dort „nie gesenkt" verlangt und Q3d/Validierungsbestand berechtigte Herabstufungen kennen, ist
// ein offener Quellenwiderspruch — er wird hier nicht durch eine stille Rollenänderung entschieden.
/**
 * R-0632 (BEN-Befund, Nacharbeit 5): unterliegt dieser Entwurf der Word-Herabstufungssperre?
 *
 * DER BEFUND: bis hierher fragte die Sperre nach der Herkunft IN DER NUTZLAST. Die ist änderbar —
 * ein erstes `PUT {origin: "frontdoor"}` ließ die Stufe stehen und bestand die Prüfung, das zweite
 * `PUT {confidentiality: "intern"}` traf dann einen Entwurf, der nicht mehr als Word-Entwurf galt.
 *
 * DIE REGEL: maßgeblich ist die Marke `stufeNurAnheben` am DRAFT (nicht im Payload). Sie entsteht
 * beim Anlegen eines Word-Entwurfs und bei jedem Schreiben eines Altbestands, der noch
 * `origin: "word_addin"` trägt; kein Rumpf kann sie setzen oder entfernen, weil `continueDraft`
 * ausschließlich die Nutzlast mischt. Die Herkunft selbst bleibt änderbar wie bisher (gepinnt in
 * `service.test.ts`, „leer"/„unbekannt" verwerfen eine gültige Herkunft) — sie entscheidet nur
 * nicht mehr über die Sperre.
 */
function unterliegtWordSperre(draft: Draft): boolean {
  return draft.stufeNurAnheben === true || draft.payload.origin === "word_addin";
}

function pruefeKeineHerabstufung(
  bisher: DraftPayload,
  neu: DraftPayload,
  stufeNurAnheben: boolean,
): void {
  if (!stufeNurAnheben || !isValidConfidentiality(bisher.confidentiality)) {
    return;
  }
  if (!isValidConfidentiality(neu.confidentiality)) {
    // Die Route weist einen ungültigen Wert schon vorher ab; ein Löschen der Stufe ist hier
    // ebenfalls ein Senken („nie eingestuft" liegt unter jeder gespeicherten Stufe).
    throw new CaptureError(
      "CONFIDENTIALITY_DOWNGRADE",
      "Die gespeicherte Vertraulichkeitsstufe dieses Word-Entwurfs kann nur angehoben werden.",
    );
  }
  if (isConfidentialityDowngrade(bisher.confidentiality, neu.confidentiality)) {
    throw new CaptureError(
      "CONFIDENTIALITY_DOWNGRADE",
      "Die gespeicherte Vertraulichkeitsstufe dieses Word-Entwurfs kann nur angehoben werden.",
    );
  }
}

function validateMetadata(payload: DraftPayload): void {
  // FR-CAP-08: nötige Validierungen 1–5 (Standard 3 wird erst beim KO gesetzt).
  if (payload.neededValidations !== undefined) {
    const n = payload.neededValidations;
    if (n < 1 || n > 5) {
      throw new CaptureError(
        "INVALID_NEEDED",
        "Nötige Validierungen müssen zwischen 1 und 5 liegen.",
      );
    }
  }
}

/**
 * JOB 2684 D1: der Konflikt trägt den GESPEICHERTEN Stand mit — die Route gibt ihn als
 * `currentUpdatedAt` zurück, damit ein Client nach dem Neuladen weiß, wogegen er jetzt schreibt.
 */
export class DraftStaleError extends CaptureError {
  readonly currentUpdatedAt: string;

  constructor(currentUpdatedAt: string) {
    super(
      "DRAFT_STALE",
      "Der Entwurf wurde inzwischen an anderer Stelle geändert. Dein Stand wurde nicht gespeichert — bitte neu laden.",
    );
    this.name = "DraftStaleError";
    this.currentUpdatedAt = currentUpdatedAt;
  }
}

/** JOB 2684 D3: wie oft ein Schreiben OHNE mitgeschickten Stand nach einem verlorenen Compare-and-Swap
 * neu liest und neu mischt, bevor es aufgibt. Mit Sperre im Prozess kollidiert nur ein ANDERER
 * Prozess — mehr als ein, zwei Anläufe sind dann nicht zu erwarten. */
const CAS_VERSUCHE = 5;

/** R-1133: wie viele Kennungen der Abgleich je Durchgang aus der Arbeitsliste holt. */
const INDEX_ABGLEICH_BLOCK = 200;

/** R-1133: die Antwort der Duplikatsfrage — nur Kennung und Titel sichtbarer Entwürfe. */
export interface GleicherEntwurfsInhalt {
  indexStatus: EntwurfsIndexStatus;
  entwuerfe: { id: string; titel: string }[];
}

export class CaptureService {
  private readonly repo: DraftRepo;
  private readonly now: () => number;
  private readonly genId: () => string;
  private readonly pruefeVerbrauch: CaptureServiceDeps["pruefeVerbrauch"];

  // AUFTRAG-mega20 Block D: injizierte Existenzprüfung des Objektspeichers (s. Deps).
  private readonly objectExists:
    | ((objectId: string, draftId: string) => Promise<boolean>)
    | undefined;

  // JOB 3934 R3: die injizierte Stufenregel für Belegstellen (s. Deps) — sie wirft bei Sperre.
  private readonly pruefeBelegstelle: CaptureServiceDeps["pruefeBelegstelle"];

  // JOB 2684 D2 (R2-17, BENs Korrekturpflicht 2): EIN Schreibweg je Entwurf IM PROZESS. D1 prüfte
  // den Stand und schrieb danach — zwei Aufrufer, die sich zwischen Prüfung und Schreiben
  // überlappen, kamen BEIDE durch, und der zweite überschrieb den ersten trotz richtigem Stand.
  // Dieselbe Bauform wie `withKoLock` in knowledge-object/src/service.ts: eine Promise-Kette je
  // Kennung; der zweite Aufrufer beginnt erst, wenn der erste GESCHRIEBEN hat, liest dann den
  // neuen Stand und fällt an `pruefeStand`. Was das NICHT deckt, ausdrücklich: zwei PROZESSE
  // (mehrere Instanzen gegen dieselbe Datenbank). Dafür braucht es ein Compare-and-Set im Repo
  // (`update … WHERE updated_at = erwartet`), und `DraftRepo` liegt nicht in dieser Lease.
  private readonly draftWriteLocks = new Map<string, Promise<unknown>>();

  constructor(deps: CaptureServiceDeps) {
    this.repo = deps.repo;
    this.now = deps.now ?? (() => Date.now());
    this.genId = deps.genId ?? (() => randomUUID());
    this.pruefeVerbrauch = deps.pruefeVerbrauch;
    this.objectExists = deps.objectExists;
    this.pruefeBelegstelle = deps.pruefeBelegstelle;
  }

  // `protected`, nicht `private`: die Kalibrierung des Überlappungstests schaltet die Sperre in einer
  // Test-Unterklasse aus und zeigt, dass ohne sie beide Schreiber durchkommen — sonst wäre nicht
  // belegt, dass der Test die Überlappung überhaupt erreicht.
  private readonly promotionen = new WeakMap<object, string>();
  async withPromotionLock<T>(id: string, fn: (kontext: object) => Promise<T>): Promise<T> {
    return this.withDraftLock(id, async () => {
      const kontext = {};
      this.promotionen.set(kontext, id);
      try {
        return await fn(kontext);
      } finally {
        this.promotionen.delete(kontext);
      }
    });
  }

  protected async withDraftLock<T>(id: string, fn: () => Promise<T>): Promise<T> {
    const prev = this.draftWriteLocks.get(id) ?? Promise.resolve();
    const run = prev.catch(() => undefined).then(fn);
    this.draftWriteLocks.set(id, run);
    try {
      return await run;
    } finally {
      if (this.draftWriteLocks.get(id) === run) {
        this.draftWriteLocks.delete(id);
      }
    }
  }

  // ==============================================================================================
  // R-1133 — DER TECHNISCHE INDEX DES ENTWURFS (Regel: `./entwurfs-index.ts`).
  // ==============================================================================================
  //
  // ER DARF DEN EINGABEFLUSS NICHT BLOCKIEREN. `indexiere` wird NACH dem gelungenen Schreiben nur
  // EINGEPLANT und nie abgewartet — weder vom Speicherweg noch unter der Entwurfssperre
  // (`withDraftLock`). Ein langsamer oder hängender Indexschreibvorgang verzögert deshalb weder die
  // Speicherantwort noch die nächste Änderung (BEN, Nacharbeit 4). Auch die Ableitung selbst (Hash
  // über bis zu 200.000 Zeichen) läuft erst im eingeplanten Schritt. Scheitert sie oder die Ablage,
  // ist der Entwurf trotzdem gespeichert, und der Index bleibt als „offen" in der Arbeitsliste, bis
  // der Abgleich (`gleicheEntwurfsIndexAb`) oder das nächste Speichern ihn nachzieht. Der Index ist
  // keine Wahrheit; sein Fehlen kostet eine Beschleunigung, keinen Inhalt.
  //
  // ER FOLGT DEM GESPEICHERTEN STAND. Abgeleitet wird aus dem Datensatz, der gerade geschrieben
  // wurde, und die Ablage nimmt ihn nur, wenn ihr gespeicherter Stand noch dieser ist. Laufen
  // mehrere eingeplante Indexschreibvorgänge in beliebiger Reihenfolge ein, gewinnt deshalb nur der
  // des zuletzt gespeicherten Stands; ein verspäteter älterer kann ihn nicht überschreiben.
  private readonly indexArbeit = new Set<Promise<void>>();

  private indexiere(draft: Draft): void {
    if (!this.repo.setzeEntwurfsIndex) {
      return;
    }
    const lauf: Promise<void> = Promise.resolve()
      .then(() => this.repo.setzeEntwurfsIndex?.(draft.id, entwurfsIndexVon(draft)))
      .then(
        () => undefined,
        // Bewusst geschluckt (s. Kopf): der Entwurf ist gespeichert, der Index bleibt offen und
        // wird nachgezogen. Ein Fehler hier darf das Speichern des Menschen nicht berühren.
        () => undefined,
      )
      .finally(() => {
        this.indexArbeit.delete(lauf);
      });
    this.indexArbeit.add(lauf);
  }

  /**
   * R-1133: wartet, bis alle eingeplanten Indexschreibvorgänge dieses Dienstes abgeschlossen sind —
   * für das Herunterfahren (`onClose` in build-app.ts: der Pool schliesst erst danach) und für
   * Gegenproben, die den Index lesen. Kein Speicherweg ruft sie.
   */
  async indexArbeitAbgeschlossen(): Promise<void> {
    while (this.indexArbeit.size > 0) {
      await Promise.all([...this.indexArbeit]);
    }
  }

  /**
   * R-1133 — DER ABGLEICH: zieht jeden lebenden Entwurf ohne gültigen Index nach (Altbestand,
   * gescheiterte Indexläufe, neue Regelfassung). Wiederholbar: ein zweiter Lauf findet nichts mehr
   * und schreibt nichts. Er lädt nur die Entwürfe der Arbeitsliste, nie den ganzen Bestand.
   *
   * `offenDanach` ist der ehrliche Rest: Entwürfe, die zwischen Lesen und Schreiben gespeichert
   * wurden (ihr Speichern indiziert sie selbst) oder deren Ablage den Index verweigert hat.
   */
  async gleicheEntwurfsIndexAb(): Promise<{ nachgezogen: number; offenDanach: number }> {
    if (!this.repo.offeneEntwurfsIndizes || !this.repo.setzeEntwurfsIndex) {
      return { nachgezogen: 0, offenDanach: 0 };
    }
    let nachgezogen = 0;
    for (;;) {
      const offen = await this.repo.offeneEntwurfsIndizes(INDEX_ABGLEICH_BLOCK);
      let fortschritt = 0;
      for (const id of offen) {
        const draft = await this.repo.findById(id);
        if (draft && (await this.repo.setzeEntwurfsIndex(id, entwurfsIndexVon(draft)))) {
          fortschritt += 1;
        }
      }
      nachgezogen += fortschritt;
      // Kein Fortschritt heisst: der Rest lässt sich in diesem Lauf nicht schliessen — kein
      // Endlosdurchlauf über dieselben Kennungen.
      if (offen.length < INDEX_ABGLEICH_BLOCK || fortschritt === 0) {
        break;
      }
    }
    const offenDanach = (await this.repo.offeneEntwurfsIndizes(INDEX_ABGLEICH_BLOCK)).length;
    return { nachgezogen, offenDanach };
  }

  /**
   * R-1133 — DIE DUPLIKATSFRAGE ÜBER DEN INDEX: welche anderen Entwürfe tragen genau denselben
   * Inhalt? Beantwortet über den Inhaltshash der Ablage (`drafts_index_hash_idx`), ohne einen
   * einzigen fremden Rumpf zu laden, um ihn zu vergleichen.
   *
   * RECHTE UNVERÄNDERT: `sichtbar` ist die Sichtbarkeitsregel der Route (`canSeeDraft`). Ein
   * Entwurf, den der Fragende nicht sehen darf, erscheint nicht — auch nicht als Zahl. Die Antwort
   * entscheidet nichts: kein Zusammenführen, kein Löschen, keine Freigabe.
   */
  async entwuerfeMitGleichemInhalt(
    id: string,
    sichtbar: (draft: Draft) => boolean,
    ausgabe?: (drafts: Draft[]) => Promise<Draft[]>,
  ): Promise<GleicherEntwurfsInhalt> {
    const draft = await this.require(id);
    let index = await this.repo.entwurfsIndexVon?.(id);
    if (!index || index.stand !== draft.updatedAt || index.fassung !== ENTWURFS_INDEX_FASSUNG) {
      // Der eigene Index ist offen: aus dem gespeicherten Stand ableiten und dabei nachziehen.
      index = entwurfsIndexVon(draft);
      this.indexiere(draft);
    }
    const kennungen = this.repo.entwuerfeMitInhalt
      ? await this.repo.entwuerfeMitInhalt(index.inhaltsHash, id)
      : [];
    const treffer: Draft[] = [];
    for (const kennung of kennungen) {
      const anderer = await this.repo.findById(kennung);
      if (anderer && sichtbar(anderer)) {
        treffer.push(anderer);
      }
    }
    // Der vorhandene HTTP-Caller liefert seine heutige Quellenprojektion gesammelt herein.
    // Hashsuche und Eigentümerfilter bleiben am Rohbestand; nur die Ausgabe wird projiziert.
    const geprueft = ausgabe ? await ausgabe(treffer) : treffer;
    const entwuerfe: GleicherEntwurfsInhalt["entwuerfe"] = geprueft.map((draft) => ({
      id: draft.id,
      titel: draft.payload.title ?? "",
    }));
    return { indexStatus: index.status, entwuerfe };
  }

  /**
   * Der unveränderte Bestandsweg: legt an und liefert den Entwurf. Alle bisherigen Aufrufer
   * (`POST /api/drafts/from-docx`, Mobil, Offline-Queue) benutzen ihn weiter, ohne etwas zu
   * merken. Er DELEGIERT an `createDraftVorgang` — es gibt keinen zweiten Anlageweg daneben.
   */
  async createDraft(rawPayload: DraftPayload, author: string): Promise<Draft> {
    const { draft } = await this.createDraftVorgang(rawPayload, author);
    return draft;
  }

  /**
   * JOB 2697 — `vorgangsId` ist OPTIONAL und der EINZIGE Weg zur Wiederholungssicherheit.
   *
   * `angelegt` sagt der Route, ob dieser Aufruf den Entwurf erzeugt hat (`201`) oder ob es
   * derselbe Vorgang noch einmal war (`200`). **Die Route rät das nicht** — sie kann es auch
   * nicht: an einem zurückgegebenen Entwurf ist nicht zu sehen, wer ihn angelegt hat. Ohne dieses
   * Feld wäre ein `201` für eine Wiederholung eine kleine Unwahrheit („created" für etwas, das
   * nicht erschaffen wurde).
   *
   * Die Route trifft selbst KEINE Entscheidung über Wiederholung oder Konflikt; sie übersetzt nur.
   * Damit ist die Kette Route → Service → `insertIfOperationAbsent` verbindlich, und es gibt
   * keinen zweiten Idempotenzort daneben.
   */
  async createDraftVorgang(
    rawPayload: DraftPayload,
    author: string,
    vorgangsId?: string,
    optionen: {
      fortschreiben?: boolean;
      /** Serverinterne Bindung: die Originaldatei wurde bereits für genau diesen Entwurf gespeichert. */
      originalAnlage?: { entwurfId: string; fingerprint: string; objectId: string };
    } = {},
  ): Promise<{ draft: Draft; angelegt: boolean; fortgeschrieben?: boolean }> {
    validateMetadata(rawPayload);
    // E2E-004: leere/Whitespace-only Entwürfe ablehnen — ein Entwurf braucht mindestens Titel ODER
    // Aussage. Client sperrt den Knopf zusätzlich; das hier ist die harte Serverkante (auch für API).
    const hasTitle = typeof rawPayload.title === "string" && rawPayload.title.trim().length > 0;
    const hasStatement =
      typeof rawPayload.statement === "string" && rawPayload.statement.trim().length > 0;
    if (!hasTitle && !hasStatement) {
      throw new CaptureError(
        "EMPTY_DRAFT",
        "Ein Entwurf braucht mindestens einen Titel oder eine Aussage.",
      );
    }
    // SCRUM-524 P.1 (WP5) + mega5 Block B: bodyHtml säubern UND die neuen Strukturen normalisieren,
    // BEVOR irgendetwas in den geteilten Pool geht.
    const payload = normalizeDraftPayload(sanitizeDraftPayload(rawPayload));
    const at = new Date(this.now()).toISOString();
    const draft: Draft = {
      id: optionen.originalAnlage?.entwurfId ?? this.genId(),
      ...(optionen.originalAnlage ? { wordOriginalId: optionen.originalAnlage.objectId } : {}),
      payload,
      originalAuthor: author,
      lastEditor: author,
      createdAt: at,
      updatedAt: at,
      // R-0632 (BEN, Nacharbeit 5): ein Word-Entwurf trägt ab der Anlage die unveränderliche
      // Marke der Herabstufungssperre — unabhängig davon, was später in `origin` steht.
      ...(payload.origin === "word_addin" ? { stufeNurAnheben: true as const } : {}),
    };
    // ============================================================================================
    // JOB 2697 — HIER ENTSCHEIDET SICH: NEUER ENTWURF ODER DERSELBE VORGANG NOCH EINMAL.
    // ============================================================================================
    //
    // OHNE Vorgangskennung bleibt alles, wie es war: ein gewöhnliches `insert`. Die anderen
    // Aufrufer der Route (Mobil, Offline-Queue, `from-docx` über `:405`) hängen daran, und ein
    // stiller Wechsel ihres Verhaltens wäre der teurere Fehler.
    //
    // MIT Kennung geht es über den bedingten Weg der ABLAGE. Die Unteilbarkeit liegt dort und
    // nicht hier — ein Suchen im Dienst mit anschliessendem Einfügen verlöre jedes Rennen zweier
    // gleichzeitiger Klicks. Dieselbe Lehre wie bei `GapRepo.insertOrIncrement`.
    //
    // DER EIGENTÜMER IST `author`, also die authentifizierte Person aus der Route — nie ein Wert
    // aus dem Rumpf. Der ABDRUCK entsteht aus dem NORMALISIERTEN Payload: zwei Klicks auf
    // denselben Text ergeben denselben Abdruck, auch wenn der Rohtext sich in Whitespace
    // unterscheidet.
    // Ohne Kennung — oder gegen eine Ablage, die den bedingten Weg nicht führt — bleibt es beim
    // gewöhnlichen `insert`. Der zweite Fall betrifft ausschliesslich speicherlose Testattrappen
    // (Begründung am Vertrag in `repo.ts`); beide Betriebsablagen führen ihn. Ehrlich benannt:
    // eine Attrappe ohne Bestand könnte ohnehin nie eine Wiederholung finden.
    if (!vorgangsId || !this.repo.insertIfOperationAbsent) {
      await this.repo.insert(draft);
      this.indexiere(draft);
      return { draft, angelegt: true };
    }
    const fingerprint =
      optionen.originalAnlage?.fingerprint ??
      createOperationFingerprint({ weg: "draft-create", inhalt: payload });
    const mitVorgang: Draft = {
      ...draft,
      createOperation: { id: vorgangsId, actor: author, fingerprint },
    };
    const ergebnis = await this.repo.insertIfOperationAbsent(mitVorgang);
    if (ergebnis.angelegt) {
      this.indexiere(ergebnis.draft);
      return { draft: ergebnis.draft, angelegt: true };
    }
    // DER ABDRUCKVERGLEICH LÄUFT HIER, nicht in der Ablage und nicht in der Route — eine Stelle
    // für eine Frage. Und er läuft NUR auf dem gefundenen EIGENEN Datensatz: ein fremder wird nie
    // geladen (der Schlüssel ist eigentümergebunden), also auch nie verglichen.
    if (ergebnis.bestehend.createOperation?.fingerprint !== fingerprint) {
      if (optionen.fortschreiben) {
        const fortgeschrieben = await this.anlageFortschreiben(
          ergebnis.bestehend.id,
          payload,
          author,
          vorgangsId,
          fingerprint,
        );
        return { draft: fortgeschrieben, angelegt: false, fortgeschrieben: true };
      }
      throw new CaptureError(
        "IDEMPOTENCY_PAYLOAD_MISMATCH",
        "Unter diesem Vorgang wurde bereits ein anderer Entwurf gespeichert.",
      );
    }
    return { draft: ergebnis.bestehend, angelegt: false };
  }

  // ==============================================================================================
  // entscheidung:14ce8681 (Option A) — DER UNKLARE ERSTE VORGANG WIRD FORTGESCHRIEBEN.
  // ==============================================================================================
  //
  // Ging die Antwort auf eine Anlage verloren und hat der Mensch DANACH den Inhalt geändert, kommt
  // derselbe Vorgangsschlüssel mit einer anderen Nutzlast an. Bis hierher war das ein Abdruck-
  // konflikt (409), und die Oberfläche begann daraufhin einen neuen Vorgang — zweiter Entwurf.
  // Pedis Entscheidung: es gibt immer nur EINEN Eintrag, und er trägt den neuen Inhalt.
  //
  // NUR AUF AUSDRÜCKLICHEN WUNSCH (`fortschreiben`). Ohne ihn bleibt der Konflikt, wie er war: die
  // Offline-Warteschlange und die übrigen Aufrufer schicken unter einem Schlüssel nie einen anderen
  // Inhalt, und für sie ist der 409 weiterhin die ehrliche Antwort.
  //
  // NUR, SOLANGE DER ENTWURF NOCH DER STAND DIESES VORGANGS IST. Trägt er nicht mehr den Inhalt, den
  // der Vorgang geschrieben hat (Abdruck der gespeicherten Nutzlast ≠ Abdruck des Vorgangs), hat ihn
  // inzwischen jemand bearbeitet — zweiter Tab, Studio. Den überschreibt dieser Weg NICHT; es bleibt
  // beim Abdruckkonflikt. Dasselbe gilt für einen Entwurf, der nicht mehr da ist (Papierkorb,
  // eingereicht). Geschrieben wird über denselben Vergleich-und-Tausch wie beim Fortsetzen.
  private async anlageFortschreiben(
    id: string,
    payload: DraftPayload,
    author: string,
    vorgangsId: string,
    fingerprint: string,
  ): Promise<Draft> {
    const konflikt = (): CaptureError =>
      new CaptureError(
        "IDEMPOTENCY_PAYLOAD_MISMATCH",
        "Unter diesem Vorgang wurde bereits ein anderer Entwurf gespeichert.",
      );
    return this.withDraftLock(id, async () => {
      const aktuell = await this.repo.findById(id);
      if (
        !aktuell ||
        aktuell.createOperation?.id !== vorgangsId ||
        aktuell.createOperation.actor !== author ||
        createOperationFingerprint({ weg: "draft-create", inhalt: aktuell.payload }) !==
          aktuell.createOperation.fingerprint
      ) {
        throw konflikt();
      }
      const bisher = Date.parse(aktuell.updatedAt);
      const jetzt = this.now();
      const fortgeschrieben: Draft = {
        ...aktuell,
        payload,
        lastEditor: author,
        createOperation: { id: vorgangsId, actor: author, fingerprint },
        updatedAt: new Date(
          Number.isFinite(bisher) ? Math.max(jetzt, bisher + 1) : jetzt,
        ).toISOString(),
      };
      if (!(await this.repo.updateWennStand(fortgeschrieben, aktuell.updatedAt))) {
        throw new CaptureError(
          "DRAFT_WRITE_CONTENDED",
          "Der Entwurf wird gerade an anderer Stelle geschrieben — bitte noch einmal versuchen.",
        );
      }
      // R-1133: neuer Inhalt, neuer Stand — der Index folgt dem GESCHRIEBENEN Stand, wie bei der
      // Erstanlage und beim Fortsetzen (erst nach gewonnenem Compare-and-Swap, nur eingeplant).
      this.indexiere(fortgeschrieben);
      return fortgeschrieben;
    });
  }

  /**
   * R-0169 (Nacharbeit 5) — BINDET DEN ENTWURF AN DIE FASSUNG SEINES WORD-DOKUMENTS.
   *
   * Nur die Kompositionswurzel ruft das (Word-Weg in capture-routes.ts), und nur für einen Entwurf,
   * den DIESER Aufruf gerade angelegt hat. Dasselbe CAS wie `continueDraft` (`updateWennStand`);
   * der Payload bleibt unberührt, `updatedAt` wandert nicht — das Binden ist keine Bearbeitung.
   * Ein bereits gebundener Entwurf wird nicht umgebunden.
   */
  async dokumentHerkunftBinden(id: string, herkunft: DokumentHerkunft): Promise<Draft> {
    return this.withDraftLock(id, async () => {
      const draft = await this.require(id);
      if (draft.dokumentHerkunft) {
        return draft;
      }
      const gebunden: Draft = { ...draft, dokumentHerkunft: herkunft };
      if (!(await this.repo.updateWennStand(gebunden, draft.updatedAt))) {
        throw new CaptureError(
          "DRAFT_WRITE_CONTENDED",
          "Der Entwurf wird gerade an anderer Stelle geschrieben — bitte noch einmal versuchen.",
        );
      }
      return gebunden;
    });
  }

  async recentOwnDrafts(authorId: string): Promise<Draft[]> {
    const limit = 3;
    if (this.repo.recentActiveByAuthor) return this.repo.recentActiveByAuthor(authorId, limit);
    const drafts = await this.repo.listByAuthor(authorId);
    return drafts
      .filter((draft) => !("deletedAt" in draft))
      .sort(
        (a, b) =>
          (b.updatedAt || b.createdAt).localeCompare(a.updatedAt || a.createdAt) ||
          a.id.localeCompare(b.id),
      )
      .slice(0, limit);
  }

  // FR-CAP-06: jeder Schreibberechtigte sieht und nutzt den gemeinsamen Pool.
  listDrafts(): Promise<Draft[]> {
    return this.repo.list();
  }

  getDraft(id: string): Promise<Draft | undefined> {
    return this.repo.findById(id);
  }

  /**
   * AUFTRAG-mega20 Block D — HÄNGEN DIE ANKER DIESES ENTWURFS NOCH?
   *
   * Fragt für JEDE Belegstelle mit `objectId` beim Objektspeicher nach. Der lokale `anchorKey`
   * wird bewusst NICHT geprüft: er ist eine Behauptung der Oberfläche über ihren eigenen
   * Formularzustand und sagt über den Bestand nichts aus.
   */
  async verifyDraftAnchors(draft: Draft): Promise<DraftAnchorCheck> {
    const ids = ankerKennungen(draft);
    if (!this.objectExists || ids.length === 0) {
      // Nichts zu prüfen ODER nicht prüfbar — der Unterschied steht im Rückgabewert, nicht in
      // einer stillen Annahme.
      return { checked: this.objectExists !== undefined, missing: [] };
    }
    const missing: string[] = [];
    for (const id of ids) {
      if (!(await this.objectExists(id, draft.id))) {
        missing.push(id);
      }
    }
    return { checked: true, missing };
  }

  /**
   * AUFTRAG-mega20 Block D — DAS FORTSETZEN. KEIN BODY-RESUME OHNE ANKER.
   *
   * DIE ENTSCHEIDUNG, ausgeschrieben, weil sie unbequem ist: beruft sich ein Entwurf auf ein
   * gesichertes Original, das es nicht mehr gibt, kommt sein BODY NICHT zurück.
   *
   * Warum nicht einfach alles ausliefern und warnen? Weil der Body in genau diesem Fall
   * DOKUMENTINHALT OHNE HERKUNFT ist — der Zustand, den mega17 bis mega19 an jeder anderen Stelle
   * geschlossen haben. Käme er zurück, stünde er im Editor, ließe sich speichern, und das
   * entstehende Wissensobjekt trüge übernommenen Text, dessen Original niemand mehr benennen kann.
   * Ein Warnhinweis daneben ändert daran nichts; er verlagert die Regel nur auf den Nutzer.
   *
   * Warum nicht den ganzen Entwurf verweigern? Weil das mehr zerstört als nötig. Titel, Aussage,
   * Bedingungen, Maßnahmen, Prüferauswahl und Interviewfortschritt sind eigene Arbeit ohne
   * Herkunftsproblem — sie kommen zurück. Nur der übernommene Text bleibt aus, und der Aufrufer
   * erfährt in `anchorsMissing` ausdrücklich, WELCHE Originale fehlen.
   *
   * Die verwaisten Belegstellen kommen ebenfalls nicht zurück: eine Belegstelle, die auf ein
   * nicht mehr existierendes Original zeigt, ist kein Beleg, sondern eine Behauptung.
   */
  async resumeDraft(id: string): Promise<{ draft: Draft; anchorsMissing: string[] } | undefined> {
    const draft = await this.repo.findById(id);
    if (!draft) {
      return undefined;
    }
    return this.withAnchorCheck(draft);
  }

  /**
   * AUFTRAG-mega20 Block D — DIE LISTE LÄUFT ÜBER DIESELBE PRÜFUNG.
   *
   * WARUM DAS NICHT OPTIONAL IST. Die Oberfläche setzt einen Entwurf NICHT über
   * `GET /api/drafts/:id` fort, sondern aus der LISTE heraus (CaptureDraftList → `onResume`, mit
   * dem Objekt aus `GET /api/drafts`). Prüfte nur die Einzelroute, wäre „kein Body-Resume ohne
   * Anker" genau auf dem Weg umgehbar, den jeder Nutzer tatsächlich geht — die Regel stünde im
   * Code und griffe in der Anwendung nie.
   */
  // ============================================================================================
  // JOB 2696 (Review-Befund R2-33) — ZUERST EINGRENZEN, DANN PRUEFEN.
  // ============================================================================================
  //
  // Vorher lud diese Methode IMMER den ganzen Bestand — alle Nutzer, volles `bodyHtml` bis 5 MiB je
  // Entwurf — pruefte je Entwurf die Anker, und erst die Route filterte danach auf den, der fragt.
  // EXT1s Satz dazu: *„wird fuer alle langsam, sobald irgendjemand grosse Entwuerfe haelt."*
  //
  // `fuerAutor` kehrt die Reihenfolge um. Zwei Dinge werden dadurch billiger, und das zweite ist
  // das teurere: die geladenen Bytes UND die Ankerpruefung, die je Entwurf Objekte nachschlaegt.
  // Anna bezahlte bisher die Ankerpruefung von Bodos Bildern mit.
  //
  // OHNE `fuerAutor` bleibt alles wie bisher — das ist der Admin-Weg, und er MUSS alles sehen.
  // Die Entscheidung, wer wen sieht, faellt weiterhin in `visibleDraftsFor` (capture-routes.ts);
  // diese Vorfilterung nimmt ihr nichts ab, sie erspart ihr nur die Arbeit an Zeilen, die sie
  // ohnehin verworfen haette. Deshalb ist das Praedikat hier dasselbe und kein zweites.
  //
  // AUFNAHME entwurf-in-gemeinsamen-pool-geben (R-2099): `mitPool` nimmt zur eigenen Menge die
  // bewusst geteilten Entwürfe dazu — wieder aus der Ablage gefiltert (`listPool`), nicht aus dem
  // ganzen Bestand. Auch das ist nur eine Vorfilterung: wer welchen Entwurf sieht, entscheidet
  // weiterhin `visibleDraftsFor` mit der einen Regel `entwurfSichtbarFuer`.
  async listDraftsForResume(
    fuerAutor?: string,
    opts: { mitPool?: boolean } = {},
  ): Promise<{ draft: Draft; anchorsMissing: string[] }[]> {
    const eigene =
      fuerAutor === undefined ? await this.repo.list() : await this.repo.listByAuthor(fuerAutor);
    const drafts =
      fuerAutor === undefined || !opts.mitPool
        ? eigene
        : [
            ...eigene,
            ...(await this.poolEntwuerfe()).filter((d) => !eigene.some((e) => e.id === d.id)),
          ];
    const result: { draft: Draft; anchorsMissing: string[] }[] = [];
    for (const draft of drafts) {
      result.push(await this.withAnchorCheck(draft));
    }
    return result;
  }

  /** Die Pool-Entwürfe aus der Ablage; eine Ablage ohne `listPool` mit demselben Prädikat. */
  private async poolEntwuerfe(): Promise<Draft[]> {
    if (this.repo.listPool) {
      return this.repo.listPool();
    }
    return (await this.repo.list()).filter((draft) => draft.imPool === true);
  }

  /**
   * AUFNAHME entwurf-in-gemeinsamen-pool-geben (R-2099, FR-CAP-06) — DER AUTOR GIBT EINEN ENTWURF
   * BEWUSST IN DEN GEMEINSAMEN POOL (`imPool = true`) ODER NIMMT IHN ZURÜCK (`false`).
   *
   * Wer das darf, entscheidet die Route (nur der Autor, `canManageDraft`). Hier steht nur das
   * Schreiben: derselbe Compare-and-Swap wie `continueDraft` und derselbe streng steigende
   * `updatedAt` (JOB 2684) — ein paralleles Speichern, das den Stand vor dem Teilen gelesen hat,
   * überschreibt das Feld damit nicht still, sondern bekommt einen veralteten Stand gemeldet.
   * Die Nutzlast wird nicht angefasst.
   */
  async entwurfInPool(id: string, imPool: boolean): Promise<Draft> {
    return this.withDraftLock(id, async () => {
      const draft = await this.require(id);
      const { imPool: _bisher, ...ohneFeld } = draft;
      const bisher = Date.parse(draft.updatedAt);
      const jetzt = this.now();
      const updated: Draft = {
        ...ohneFeld,
        ...(imPool ? { imPool: true as const } : {}),
        updatedAt: new Date(
          Number.isFinite(bisher) ? Math.max(jetzt, bisher + 1) : jetzt,
        ).toISOString(),
      };
      if (!(await this.repo.updateWennStand(updated, draft.updatedAt))) {
        throw new CaptureError(
          "DRAFT_WRITE_CONTENDED",
          "Der Entwurf wird gerade an anderer Stelle geschrieben — bitte noch einmal versuchen.",
        );
      }
      // R-1133: der Inhalt ist derselbe, der Stand nicht — der Index wird an den neuen gebunden.
      this.indexiere(updated);
      return updated;
    });
  }

  /** Der gemeinsame Kern von Einzel-Fortsetzung und Liste (s. `resumeDraft` für die Abwägung). */
  private async withAnchorCheck(draft: Draft): Promise<{ draft: Draft; anchorsMissing: string[] }> {
    const check = await this.verifyDraftAnchors(draft);
    if (check.missing.length === 0) {
      return { draft, anchorsMissing: [] };
    }
    const fehlend = new Set(check.missing);
    return {
      draft: {
        ...draft,
        payload: {
          ...draft.payload,
          bodyHtml: null,
          pendingSources: (draft.payload.pendingSources ?? []).filter(
            (src) => !(src.objectId && fehlend.has(src.objectId)),
          ),
          anchorDocuments: (draft.payload.anchorDocuments ?? []).filter(
            (doc) => !fehlend.has(doc.objectId),
          ),
        },
      },
      anchorsMissing: [...fehlend],
    };
  }

  /**
   * JOB 1171 D1 (KA8 Stufe 1a) — DIE AUSKUNFT. REINE LESUNG.
   *
   * Sie liest den Entwurf, laesst die vorhandene Ankerpruefung laufen und leitet daraus ab. Sie
   * schreibt nichts: kein `update`, kein `insert`, kein neuer Zustand, keine Spalte. Zweimal
   * gerufen liefert sie dasselbe, solange sich der Entwurf nicht aendert.
   *
   * `undefined` heisst zweierlei, und beides ist ehrlich: den Entwurf gibt es nicht — oder es ist
   * kein Schritt ableitbar (s. `leiteNaechstenSchrittAb`). Ein erfundener Satz oder ein leerer
   * String waeren an dieser Stelle schlimmer als gar keine Auskunft.
   */
  async naechsterSchrittFuerEntwurf(id: string): Promise<NaechsterSchritt | undefined> {
    const draft = await this.repo.findById(id);
    if (!draft) {
      return undefined;
    }
    return leiteNaechstenSchrittAb(draft, await this.verifyDraftAnchors(draft));
  }

  // ==============================================================================================
  // JOB 2684 D1 (Review R2-17) — ZWEI TABS, UND EIN ENTWURF IST WEG.
  // ==============================================================================================
  //
  // DER BEFUND: `continueDraft` mergte auf den frisch gelesenen Stand, ohne zu fragen, welchen Stand
  // der Aufrufer gesehen hatte. Zwei Tabs (oder Studio und Vordertür) auf demselben Entwurf: der
  // spätere Schreiber gewann still, und ein Promote aus dem alten Tab legte das Wissensobjekt aus
  // dem alten Text an.
  //
  // DER VERTRAG: `expectedUpdatedAt` ist der `updatedAt`-Wert, den der Aufrufer beim Laden gesehen
  // hat. Weicht er vom gespeicherten ab, wird NICHT gemischt und NICHT überschrieben — es gibt
  // `DRAFT_STALE`, und der Aufrufer entscheidet mit dem Menschen, was mit seinem Stand geschieht.
  // OHNE `expectedUpdatedAt` bleibt alles wie bisher (letzter Schreiber gewinnt): fünf von sieben
  // Aufrufern (Mobil, Offline-Warteschlange) senden nur Teilfelder und kennen den Stand nicht —
  // sie bekommen den Schutz, sobald sie den Wert mitschicken, nicht vorher und nicht als Bruch.
  //
  // `updatedAt` STEIGT STRENG: zwei Schreibvorgänge in derselben Millisekunde trügen sonst denselben
  // Wert, und der zweite Tab käme mit dem alten Wert durch — genau die Lücke, die hier zugeht.
  private pruefeStand(draft: Draft, expectedUpdatedAt: string | undefined): void {
    if (expectedUpdatedAt === undefined) {
      return;
    }
    if (expectedUpdatedAt !== draft.updatedAt) {
      throw new DraftStaleError(draft.updatedAt);
    }
  }

  /**
   * Ist der Entwurf noch der, den der Aufrufer gesehen hat? Für Wege, die NICHT über
   * `continueDraft` schreiben (Promote ohne mitgeschickten Stand), aber denselben Schutz brauchen.
   */
  async requireFresh(id: string, expectedUpdatedAt: string): Promise<void> {
    this.pruefeStand(await this.require(id), expectedUpdatedAt);
  }

  // FR-CAP-07: beim Fortsetzen bleibt der Originalautor erhalten.
  async continueDraft(
    id: string,
    changes: DraftPayload,
    editor: string,
    opts: { expectedUpdatedAt?: string | undefined; promotion?: object } = {},
  ): Promise<Draft> {
    // JOB 2684 D2: Lesen, Prüfen und Schreiben stehen unter EINER Sperre je Entwurf (s. Kopf) —
    // sie hält die Überlappung IM PROZESS ab und spart der Ablage die Wiederholung.
    // JOB 2684 D3 (R2-17, BEN: „die Sperre trägt nur im eigenen Prozess"): das Schreiben selbst ist
    // ein Compare-and-Swap in der ABLAGE (`updateWennStand`, Bedingung in der Abfrage). Zwei
    // Serverprozesse, die denselben Stand gelesen haben, treffen beide auf dieselbe Bedingung —
    // genau einer schreibt. Der andere:
    //   · MIT `expectedUpdatedAt` (Studio, Vordertür): DRAFT_STALE mit dem jetzt gespeicherten
    //     Stand — nichts gemischt, nichts überschrieben, der Mensch entscheidet.
    //   · OHNE `expectedUpdatedAt` (Mobil, Offline-Warteschlange — Teilfelder, kein Stand): der
    //     Altweg „letzter Schreiber gewinnt" bleibt, aber ohne verlorene Felder: neu lesen, neu
    //     mischen, neu versuchen (Deckel `CAS_VERSUCHE`). Bis D2 hätte ein zweiter Prozess hier den
    //     fremden Stand still überschrieben — das war der Befund.
    const schreiben = async () => {
      for (let versuch = 1; ; versuch += 1) {
        const draft = await this.require(id);
        // JOB 2684 D1: erst der Stand, dann der Merge — ein veralteter Stand schreibt nichts.
        this.pruefeStand(draft, opts.expectedUpdatedAt);
        // AUFTRAG-mega6 Block B: Merge mit eindeutiger Löschsemantik (s. mergeDraftPayload).
        const merged: DraftPayload = mergeDraftPayload(draft.payload, changes);
        if (draft.wordOriginalId) {
          const original = (entry: { objectId?: string }) =>
            entry.objectId === draft.wordOriginalId;
          merged.anchorDocuments = [
            ...(draft.payload.anchorDocuments ?? []).filter(original),
            ...(merged.anchorDocuments ?? []).filter((entry) => !original(entry)),
          ];
          merged.pendingSources = [
            ...(draft.payload.pendingSources ?? []).filter(original),
            ...(merged.pendingSources ?? []).filter((entry) => !original(entry)),
          ];
        }
        validateMetadata(merged);
        // R-0632: eine gespeicherte Stufe eines Word-Entwurfs wird nie gesenkt (s. Funktion).
        // BEN, Nacharbeit 5: die Sperre hängt an der UNVERÄNDERLICHEN Marke am Entwurf, nicht an
        // der änderbaren Herkunft in der Nutzlast — ein vorgeschaltetes `origin: "frontdoor"`
        // hebelte sie sonst im nächsten Aufruf aus. Altbestand ohne Marke wird über seine noch
        // gespeicherte Herkunft erkannt und bekommt die Marke mit diesem Schreibvorgang.
        const stufeNurAnheben = unterliegtWordSperre(draft);
        pruefeKeineHerabstufung(draft.payload, merged, stufeNurAnheben);
        // SCRUM-524 P.1 (WP5) + mega5 Block B: auch beim Fortsetzen an der Persistenz-Grenze säubern
        // und normalisieren — der Merge über den Bestand streift dabei auch Alt-Felder ab.
        const bisher = Date.parse(draft.updatedAt);
        const jetzt = this.now();
        const updated: Draft = {
          ...draft,
          payload: normalizeDraftPayload(sanitizeDraftPayload(merged)),
          lastEditor: editor,
          // R-0632: die Marke reist weiter (über `...draft`) und wird für Altbestand hier gesetzt.
          ...(stufeNurAnheben ? { stufeNurAnheben: true as const } : {}),
          // JOB 2684 D1: streng steigend (s. Kopf) — nie derselbe Wert wie der Vorgänger.
          updatedAt: new Date(
            Number.isFinite(bisher) ? Math.max(jetzt, bisher + 1) : jetzt,
          ).toISOString(),
        };
        // D3: schreiben NUR, wenn der gespeicherte Stand noch der gelesene ist.
        if (await this.repo.updateWennStand(updated, draft.updatedAt)) {
          // R-1133: der Index folgt dem GESCHRIEBENEN Stand — erst nach gewonnenem Compare-and-Swap.
          // Ein abgewiesener Schreibversuch erzeugt keinen Index.
          this.indexiere(updated);
          return updated;
        }
        const inzwischen = await this.repo.findById(id);
        if (!inzwischen) {
          throw new CaptureError("NOT_FOUND", "Entwurf nicht gefunden.");
        }
        if (opts.expectedUpdatedAt !== undefined) {
          throw new DraftStaleError(inzwischen.updatedAt);
        }
        if (versuch >= CAS_VERSUCHE) {
          throw new CaptureError(
            "DRAFT_WRITE_CONTENDED",
            "Der Entwurf wird gerade an anderer Stelle geschrieben — bitte noch einmal versuchen.",
          );
        }
      }
    };
    if (opts.promotion) {
      if (this.promotionen.get(opts.promotion) !== id)
        throw new Error("Ungültiger Entwurfsschreibkontext");
      return schreiben();
    }
    return this.withDraftLock(id, schreiben);
  }

  // ==============================================================================================
  // JOB 3668 — DREI GRÜNDE, AUS DENEN EIN ENTWURF VERSCHWINDET. SIE SIND NICHT DASSELBE.
  // ==============================================================================================
  //
  // Bis zu diesem Auftrag hatten alle drei denselben Weg — `deleteDraft` → `repo.delete` → die
  // Zeile war fort. Pedi am 11.09.2026: *„Ich habe eben alle Entwürfe gelöscht. Nicht einer
  // befindet sich im Papierkorb."* Er hatte recht, und für EINEN der drei Gründe war es falsch:
  //
  //   1. DER MENSCH LÖSCHT IHN            → `deleteDraft`, weich. Umkehrbar.
  //   2. EIN PROMOTE HAT IHN VERBRAUCHT   → `entwurfVerbraucht`, hart. Er ist zum Wissensobjekt
  //                                         geworden; im Papierkorb wäre er wiederherstellbar und
  //                                         stünde als Dublette neben dem Objekt aus ihm.
  //   3. ENDGÜLTIG AUS DEM PAPIERKORB     → `purgeTrashedDraft`, hart. Genau hier ist die harte
  //                                         Löschung das Gewollte.
  //
  // Alle drei enden in DERSELBEN Mechanik der Ablage (`delete` weich, `purge` hart) — es gibt
  // keinen vierten Weg und keinen Bypass.

  /**
   * FALL 1 — LÖSCHEN HEISST: IN DEN PAPIERKORB.
   *
   * `actor` ist der Mensch, der gelöscht hat. Er ist OPTIONAL und wird nicht geraten: die Route
   * kennt ihn und gibt ihn mit, der Bestandsaufrufer ohne Angabe erzeugt einen Eintrag, der „wann"
   * sagt und nicht „von wem". Eine erfundene Person wäre eine Behauptung.
   *
   * `require` bleibt davor stehen: ein Entwurf, der schon im Papierkorb liegt, ist für diesen Weg
   * nicht vorhanden (`findById` gibt ihn nicht heraus) — der zweite Klick auf „löschen" ergibt 404
   * und nicht still einen neuen Löschzeitpunkt.
   */
  async deleteDraft(id: string, actor?: string, erwarteterStand?: string): Promise<void> {
    const draft = await this.require(id);
    const zeitpunkt = new Date(this.now()).toISOString();
    if (erwarteterStand === undefined) {
      await this.repo.delete(id, actor, zeitpunkt);
      return;
    }
    // Klara 05 (Nacharbeit 4): mit erwartetem Stand löscht die Ablage UNTEILBAR — Vergleich und
    // Papierkorbvermerk in einem Schritt. Wer verliert, bekommt den gespeicherten Stand zurück.
    if (!this.repo.deleteWennStand) {
      throw new DraftStaleError(draft.updatedAt);
    }
    const geloescht = await this.repo.deleteWennStand(id, erwarteterStand, actor, zeitpunkt);
    if (!geloescht) {
      const jetzt = await this.repo.findById(id);
      if (!jetzt) {
        throw new CaptureError("NOT_FOUND", "Entwurf nicht gefunden.");
      }
      throw new DraftStaleError(jetzt.updatedAt);
    }
  }

  /**
   * FALL 2 — DER ENTWURF IST VERBRAUCHT: aus ihm ist ein Wissensobjekt geworden.
   *
   * HART, und der eigene Name ist die halbe Begründung: Wer diesen Weg liest, sieht, dass hier
   * nicht gelöscht, sondern abgeschlossen wird. Ein verbrauchter Entwurf im Papierkorb wäre
   * wiederherstellbar — und der Mensch hielte danach zwei Fassungen desselben Wissens, eine davon
   * ohne Prüfung und ohne Historie.
   *
   * KEIN `require` DAVOR: Der Aufrufer (`POST /api/drafts/:id/promote`) hat den Entwurf gerade
   * gelesen, geprüft und übernommen. Eine zweite Existenzprüfung an dieser Stelle könnte einen
   * gelungenen Promote nachträglich mit 404 beantworten, obwohl das Wissensobjekt schon steht —
   * genau der Mangel, den mega22 Block H für diesen Weg geschlossen hat.
   */
  async entwurfVerbraucht(id: string): Promise<void> {
    // Die Fachcaller haben toKoInput VOR ko.create geprüft oder übernehmen dessen KO-Replay.
    // Den dauerhaften Annahmebeleg hier nicht erneut fehlerfähig lesen: das KO steht bereits.
    // Separate Endlöschung und Sweep prüfen weiterhin vor ihrer eigenen Wirkung.
    // `auchLebende` — DAS IST DIE EINZIGE STELLE IM PRODUKT, DIE DIESES WORT SETZT, und sie sagt
    // damit genau das, was hier gilt: Dieser Entwurf lebt, er lag nie im Papierkorb, und er fällt
    // trotzdem. Den Verbrauch an den Papierkorbstatus zu binden hiesse, einen übernommenen Entwurf
    // erst „löschen" zu müssen, damit er verschwinden darf — und dazwischen wäre er
    // wiederherstellbar, also genau die Dublette, die dieser Weg verhindert.
    await this.repo.purge(id, true);
  }

  private async pruefeEndgueltigeEntfernung(id: string): Promise<void> {
    if (!this.pruefeVerbrauch) return;
    const draft = (await this.repo.findById(id)) ?? (await this.repo.findTrashed(id));
    // Kein neuer NOT_FOUND: Wiederholung eines bereits erfolgten Verbrauchs bleibt zulässig.
    if (draft) await this.pruefeVerbrauch(draft);
  }

  /** FALL 3 — DIE PAPIERKORB-SICHT. Ohne Autor die Admin-Sicht; die Route entscheidet, welche. */
  listTrashedDrafts(fuerAutor?: string): Promise<EntwurfImPapierkorb[]> {
    return this.repo.listTrashed(fuerAutor);
  }

  /** JOB 3668: der EINE Eintrag im Papierkorb — für die Rechteprüfung der Route vor jedem Griff. */
  findTrashedDraft(id: string): Promise<EntwurfImPapierkorb | undefined> {
    return this.repo.findTrashed(id);
  }

  /**
   * JOB 3668 — ZURÜCK AUS DEM PAPIERKORB, vollständig.
   *
   * Es wird nichts neu zusammengesetzt: die zwei Papierkorb-Felder fallen weg, der Rest des
   * Dokuments steht unverändert. Deshalb kommen Titel, Rumpf, Quellen, Zeiten und Vertraulichkeit
   * zurück und nicht eine Hülle. `NOT_FOUND`, wenn er nicht im Papierkorb lag — dieselbe Antwort
   * und derselbe Satzbau wie `KoService.restore` (`knowledge-object/src/service.ts:3519`).
   */
  async restoreDraft(id: string): Promise<Draft> {
    const zurueck = await this.repo.restore(id);
    if (!zurueck) {
      throw new CaptureError("NOT_FOUND", "Entwurf nicht im Papierkorb.");
    }
    // R-1133: im Papierkorb war der Index ausgeblendet, nicht verloren. Ein Altentwurf, der nie
    // einen trug, bekommt ihn hier; ein vorhandener gültiger wird nur bestätigt.
    this.indexiere(zurueck);
    return zurueck;
  }

  /**
   * FALL 3 — ENDGÜLTIG LÖSCHEN, und der zweite Griff kann den ersten NICHT überspringen.
   *
   * RUNDE 2 — HIER STAND EIN DATENVERLUST, und er stand genau zwischen zwei Zeilen. Der Weg war
   * `findTrashed`, dann `purge`. Codex hat gemessen, was zwischen die beiden `await` passt:
   *
   *     Promise.allSettled([svc.purgeTrashedDraft(id), svc.restoreDraft(id)])
   *     → fulfilled, fulfilled · Bestand: 0
   *
   * Beide Zusagen erfüllt, der Entwurf fort. Der Mensch hatte ihn zurückgeholt, bekam „gelungen"
   * gesagt und hielt danach nichts — die eine Zusage dieses Auftrags, gebrochen im Nebenlauf.
   *
   * DIE BEDINGUNG IST DESHALB IN DIE LÖSCHENDE ANWEISUNG GEWANDERT: `purge(id)` entfernt nur, was
   * im Papierkorb liegt — Bedingung und Löschung sind unteilbar, es gibt kein Fenster mehr. Was
   * hier bleibt, ist die ÜBERSETZUNG des Ergebnisses: `false` heisst „lag nicht (mehr) im
   * Papierkorb" und wird zu `NOT_FOUND`, mit demselben Wortlaut wie `KoService.purgeTrashed`. Der
   * Vollzug wird nicht mehr behauptet, sondern von der Ablage berichtet.
   *
   * DIE ABWEICHUNG VOM VORBILD, ausdrücklich: `KoService.purgeTrashed`
   * (`knowledge-object/src/service.ts:3531`) prüft weiterhin VOR dem Löschen und trägt dasselbe
   * Fenster. Hier wird es geschlossen — gleiche Worte nach aussen, ein schärferes Innen. Das
   * Wissensobjekt nachzuziehen ist nicht Teil dieses Auftrags und steht in der Rückgabe als REST.
   */
  async purgeTrashedDraft(id: string): Promise<void> {
    await this.pruefeEndgueltigeEntfernung(id);
    if (!(await this.repo.purge(id))) {
      throw new CaptureError("NOT_FOUND", "Entwurf nicht im Papierkorb.");
    }
  }

  /**
   * AUFNAHME 20260922 · gesamt-papierkorb — DIE FRIST GILT AUCH FÜR ENTWÜRFE.
   *
   * Pedi 17.09.2026 (B5, `EINGANG-20260917-PEDI-LOESCHUMFANG-B5.md`): „Papierkorb mit Frist von
   * 30 Tagen, danach endgültig" — festgelegt für gelöschte Wissensobjekte UND Entwürfe. Bis hierher
   * hielt nur das Wissensobjekt die Frist (`KoService.runTrashSweep`); der Entwurfs-Papierkorb
   * leerte sich nie (JOB 3668, Rückgabe R1). Dieselbe Handlung war damit wieder an zwei Stellen
   * verschieden behandelt — genau der Befund aus P-ENTWURFS-PAPIERKORB.
   *
   * EINE FRIST, EINE QUELLE: `TRASH_RETENTION_DAYS`, keine zweite Konstante für Entwürfe.
   *
   * KEIN NEUES FENSTER: gelöscht wird über `repo.purge(id, false, deletedAt)` — Papierkorbstatus
   * UND der gelesene Löschzeitpunkt stehen in derselben Anweisung wie das Löschen. Holt jemand den
   * Entwurf zwischen Liste und Löschung zurück, liefert `purge` `false`, der Entwurf lebt. Löscht
   * er ihn danach erneut, trägt er einen neuen Zeitpunkt mit neuer Frist — auch er bleibt stehen
   * (Bens Befund, Nacharbeit 2).
   *
   * Ein Fehler an EINEM Entwurf bricht den Lauf nicht ab (dieselbe Regel wie beim Wissensobjekt);
   * er geht an `onSweepError`. Rückgabe: Zahl der wirklich endgültig gelöschten Entwürfe.
   */
  async runDraftTrashSweep(onSweepError?: (id: string, error: unknown) => void): Promise<number> {
    const nowMs = this.now();
    const fristMs = TRASH_RETENTION_DAYS * 24 * 60 * 60 * 1000;
    let purged = 0;
    for (const entwurf of await this.repo.listTrashed()) {
      // Ein unlesbarer Zeitpunkt ergibt `NaN` und damit `false` — der Entwurf bleibt liegen.
      if (!(Date.parse(entwurf.deletedAt) + fristMs <= nowMs)) {
        continue;
      }
      try {
        await this.pruefeVerbrauch?.(entwurf);
        // Nacharbeit 2 (Bens Befund): gelöscht wird nur der Stand mit GENAU diesem Löschzeitpunkt.
        // Zurückgeholt und erneut gelöscht → neuer Zeitpunkt, neue Frist, kein Treffer.
        if (await this.repo.purge(entwurf.id, false, entwurf.deletedAt)) {
          purged++;
        }
      } catch (err) {
        onSweepError?.(entwurf.id, err);
      }
    }
    return purged;
  }

  /**
   * Brücke zu knowledge-object: Autor = Originalautor des Entwurfs (FR-CAP-07).
   *
   * JOB 3934 RUNDE 3 — `belegstellen` TRENNT DIE ZWEI TÜREN, die diese Brücke benutzen.
   *
   * Es gibt zwei Aufrufer, und sie brauchen Verschiedenes:
   *   · DER PROMOTE (`POST /api/drafts/:id/promote`, app/src/routes/capture-routes.ts) ist die
   *     Tür, für die JOB 3934 gebaut ist: die Belegstellen des Entwurfs sollen mitreisen. Er ruft
   *     ohne Angabe auf und bekommt sie — samt Stufenprüfung.
   *   · DER DOKUMENTWEG (`POST /api/kos/from-document`, über `applyAndLoad` in
   *     app/src/build-app.ts) bringt seine Belegstellen SELBST aus `documents[].points` mit und
   *     hat sie dort schon durch dieselbe Stufenregel geschickt. Er ruft mit
   *     `{ belegstellen: false }` auf.
   *
   * WARUM EIN SCHALTER UND NICHT DAS WEGWERFEN BEIM AUFRUFER (so war es in Runde 2): weil sonst
   * auch die PRÜFUNG am falschen Weg liefe. Der Dokumentweg schickt Entwürfe, deren
   * `pendingSources` er gar nicht verwendet; eine Stufenprüfung darüber würde Anfragen abweisen,
   * die nichts Verbotenes tun. Der Schalter macht aus „nimm sie nicht mit" und „prüfe sie nicht"
   * EINE Entscheidung an EINER Stelle, statt zwei, die auseinanderlaufen können.
   */
  async toKoInput(
    id: string,
    opts?: { belegstellen?: boolean | "ohne-anker" },
  ): Promise<CreateKoInput> {
    const belegmodus = opts?.belegstellen ?? true;
    const draft = await this.require(id);
    // Vor ko.create an BEIDEN Bestandsaufrufern; eine offene Mailannahme erzeugt kein KO.
    await this.pruefeVerbrauch?.(draft);
    // AUFTRAG-mega20 Block D: DIE ZWEITE PRÜFSTELLE — beim EINREICHEN, nicht nur beim Fortsetzen.
    //
    // Warum beides nötig ist: zwischen Fortsetzen und Einreichen liegt eine beliebig lange
    // Bearbeitungszeit, in der das Original verschwinden kann. Und der Einreich-Weg ist auch ohne
    // vorheriges Fortsetzen erreichbar (Promote direkt auf eine Entwurfs-Id). Hier wird deshalb
    // NICHT ausgedünnt, sondern ABGEBROCHEN: an dieser Stelle entsteht ein Wissensobjekt, und ein
    // Wissensobjekt mit Dokumentinhalt ohne Herkunft ist der eine Zustand, den es nicht geben darf.
    const anker = await this.verifyDraftAnchors(draft);
    if (anker.missing.length > 0) {
      throw new CaptureError(
        "MISSING_DRAFT_ANCHOR",
        "Der Entwurf beruft sich auf ein gesichertes Originaldokument, das es nicht mehr gibt — übernommener Inhalt wird ohne seinen Beleg nicht eingereicht.",
      );
    }
    const p = draft.payload;
    // ============================================================================================
    // JOB 3618 (Q3 c) — DASSELBE VERSÄUMNIS TRÄGT HIER DENSELBEN NAMEN WIE AN DER ROUTE.
    // ============================================================================================
    //
    // (a) DER BEFUND. `POST /api/kos` und der FRISCHE Zweig von `POST /api/kos/from-document`
    //     antworten auf eine fehlende Stufe mit 400 `MISSING_CONFIDENTIALITY` und dem Satz aus
    //     `sendMissingConfidentiality` (`services/app/src/routes/ko-routes.ts`, gesetzt von JOB 3429
    //     und JOB 3569). Der ENTWURFS-Zweig derselben Route landet hier — und hier trug das
    //     Versäumnis bis zu diesem Auftrag den Sammelnamen `INCOMPLETE` der Prüfung darunter. Ein
    //     Client, der „bitte Stufe wählen" statt „Entwurf unvollständig" sagen will, musste zwei
    //     Namen kennen und raten, welcher kommt. Gemessen vor der Änderung: derselbe Entwurf über
    //     `/api/kos/from-document` → 400 `INCOMPLETE`, derselbe Rumpf frisch → 400
    //     `MISSING_CONFIDENTIALITY`.
    //
    // (b) WARUM HIER UND NICHT IN DER ROUTE. Die Route erreicht den Entwurfs-Zweig nicht: sie ruft
    //     zuerst `applyAndLoad` (`services/app/src/build-app.ts`), das genau diese Funktion
    //     aufruft — der Abbruch geschieht ÜBER dem dortigen Wächter, der für diesen Zweig deshalb
    //     nie feuert. Ein zweiter Wächter weiter oben in der Route ginge nicht: `input` ist für den
    //     Entwurfs-Zweig erst NACH `applyAndLoad` zusammengesetzt.
    //
    // (c) WARUM `=== undefined` UND NICHT `!isValidConfidentiality`. Ein vorhandener, aber
    //     ungültiger Wert ist kein fehlender. Trüge er denselben Namen, gäbe es zwei Auslegungen
    //     desselben Wertes — dieselbe Begründung, mit der die Route „NUR DAS FEHLEN" prüft und
    //     `null` ausdrücklich beim Dienst lässt. Was hier vorhanden und ungültig ist, fällt
    //     unverändert in die Sammelprüfung darunter und heisst weiter `INCOMPLETE`.
    //
    //     DIE STELLUNG IST GEMESSEN, nicht geraten: am frischen Zweig steht der Stufen-Wächter VOR
    //     `ko.create`, ein Rumpf ohne Stufe UND ohne Titel antwortet dort `MISSING_CONFIDENTIALITY`.
    //     Damit beide Wege dieselbe Rangfolge haben, steht diese Prüfung VOR der allgemeinen — und
    //     zwar UNBEDINGT, nicht nur für sonst vollständige Entwürfe: eine Einschränkung auf „sonst
    //     vollständig" gäbe dem Versäumnis wieder zwei Namen, je nachdem, was SONST noch fehlt.
    //     Genau das ist die Mutation, mit der die Rangfolge gegengeprüft wird (RUECKGABE, GP2).
    //
    // (d) DER REST, ehrlich benannt: die zweite Ungleichheit bleibt offen. Ein vorhandener, aber
    //     ungültiger Wert heisst am frischen Zweig `INVALID_CONFIDENTIALITY` (aus `ko.create`) und
    //     hier `INCOMPLETE`. Sie zu vereinheitlichen berührt `services/knowledge-object` und ist
    //     nicht Teil dieses Auftrags. Über die Fläche ist dieser Fall am Entwurfs-Zweig derzeit
    //     ohnehin unerreichbar — `POST /api/drafts` weist einen ungültigen Wert schon vorher mit
    //     400 `BAD_REQUEST` ab (gemessen, gepinnt in `tests/q3c-stufe-gleicher-name/`).
    //
    // KEIN VORGABEWERT, keine Normalisierung: „nie eingestuft" bleibt ausdrückbar, und ein stilles
    // „intern" wäre genau die erfundene Einstufung, die JOB 3076/3082 abgeschafft haben.
    if (p.confidentiality === undefined) {
      throw new CaptureError(
        "MISSING_CONFIDENTIALITY",
        "Vertraulichkeitsstufe fehlt — ein Wissensobjekt entsteht nur mit ausdrücklicher Einstufung.",
      );
    }
    // JOB 3082 (Q3 a) — DIE STUFE STEHT JETZT IN DIESER PRÜFUNG.
    //
    // Codex hat den Weg daran vorbei gemessen (Befund R-1560, 05.09.): Entwurf ohne
    // `confidentiality` → Promote → Wissensobjekt mit `confidentiality: null`. Niemand sah der
    // Sache an, dass die Frage schlicht übersprungen worden war. Ein fehlendes ODER ungültiges Feld
    // ist deshalb dasselbe wie ein fehlender Titel: kein Wissensobjekt.
    //
    // JOB 3618: DAS FEHLEN kommt hier nicht mehr an — es hat oben seinen eigenen, benannten Ausgang
    // (`MISSING_CONFIDENTIALITY`) und ist dort ABGELÖST, nicht daneben gestellt. Was diese Prüfung
    // an der Stufe noch abfängt, ist ausschliesslich der VORHANDENE, aber ungültige Wert; deshalb
    // steht `isValidConfidentiality` hier unverändert und wird nicht zu einer blossen
    // Vorhandenheitsprüfung verdünnt.
    //
    // `isValidConfidentiality` und NICHT `normalizeConfidentiality`: eine Normalisierung machte aus
    // dem Übersprungenen ein „intern" und damit genau die erfundene Einstufung, die dieser Auftrag
    // abschafft (dieselbe Wahl trifft `discloseConfidentiality`,
    // services/knowledge-object/src/confidentiality.ts:99-102).
    //
    // ANGENOMMENE FOLGE: Entwürfe aus der Zeit vor diesem Auftrag tragen keine Stufe und sind erst
    // nach einer ausdrücklichen Wahl promotebar. Der Weg dorthin ist begehbar — das Blatt fragt
    // beim Fortsetzen wieder danach.
    if (
      !p.title ||
      !p.statement ||
      !p.type ||
      !p.category ||
      !isValidConfidentiality(p.confidentiality)
    ) {
      throw new CaptureError(
        "INCOMPLETE",
        "Entwurf hat noch keine vollständigen KO-Pflichtfelder.",
      );
    }
    // ============================================================================================
    // JOB 3934 R3 — DIE STUFENREGEL STEHT VOR DER ÜBERNAHME, NICHT DANEBEN.
    // ============================================================================================
    //
    // bens Befund zu Runde 2, gemessen: auf `blocked` und auf der Werksvorgabe `search_on_click`
    // weist `add-source` eine Quelle mit öffentlicher Adresse UND eine adresslose Quelle ohne
    // Hausbezug mit 403 `EXTERNAL_ATTACH_BLOCKED` ab — der Promote nahm beide mit 201 an. Damit war
    // „speichern und einreichen" ein Weg um eine geltende Regel herum, und mein Runde-2-Argument
    // („die Adresse reist nicht mit") war keine Absicherung: die Regel verbietet die adresslose
    // Quelle ebenso, solange sie nicht nachweislich auf ein Dokument des Hauses zeigt.
    //
    // HIER, und nicht beim Aufrufer: an dieser Stelle entscheidet sich, ob die Belegstelle ans
    // Wissensobjekt geht. Die Prüfung läuft je Belegstelle und VOR dem ersten Schreibvorgang —
    // wirft sie, entsteht kein Wissensobjekt, und der Entwurf bleibt unangetastet (der Promote
    // verbraucht ihn erst NACH `ko.create`, app/src/routes/capture-routes.ts).
    //
    // FAIL-CLOSED AN DER EINEN STELLE, an der geraten werden könnte: `ankerGeprueft` ist nur dann
    // `true`, wenn die Ankerprüfung wirklich gelaufen ist (`anker.checked`) UND die Belegstelle
    // eine Objektkennung trägt. Ist die Auflösung nicht verdrahtet, gilt die Belegstelle als NICHT
    // verankert — „konnte nicht geprüft werden" ist nicht „in Ordnung" (derselbe Unterschied, den
    // `DraftAnchorCheck` im Typ festhält).
    const pending = p.pendingSources ?? [];
    const quellen =
      belegmodus === "ohne-anker" ? pending.filter((s) => !s.objectId && !s.anchorKey) : pending;
    const belegstellen =
      belegmodus && quellen.length ? await this.belegstellen(draft, anker, quellen) : [];
    return {
      title: p.title,
      statement: p.statement,
      type: p.type,
      category: p.category,
      // R-0034 / FR-CAP-08: das beim Erfassen gesetzte Fachgebiet reist ins KO. Fehlt es, bleibt
      // das Feld weg — `KoService.create` normalisiert und leitet nichts ab.
      ...(p.domain !== undefined ? { domain: p.domain } : {}),
      // R-0086: die Aussageart reist mit; ein Leerwert ist keine Angabe. Geprüft wird in
      // `KoService.create` — ein unbekannter Wert bricht dort ab, statt still zu verschwinden.
      ...(p.aussageart ? { aussageart: p.aussageart as KoAussageart } : {}),
      author: draft.originalAuthor,
      // R-0554: ein übergebener Entwurf trägt seine ursprüngliche Urheberin mit (`Draft.urheber`).
      ...(draft.urheber ? { originalAuthor: draft.urheber } : {}),
      conditions: p.conditions ?? [],
      measures: p.measures ?? [],
      tags: p.tags ?? [],
      // SCRUM-395: KEIN hartes 3 mehr — ohne Angabe entscheidet knowledge-object
      // (Admin-Standard-Prüferanzahl, sonst Modul-Default). Explizite Werte bleiben.
      ...(p.neededValidations !== undefined ? { neededValidations: p.neededValidations } : {}),
      asset: p.asset ?? null,
      // R-0082: die Anlagenliste des Entwurfs reist mit und hat Vorrang vor `asset`.
      ...(p.assets !== undefined ? { assets: p.assets } : {}),
      // R-1690: der Re-Validierungstermin reist mit; leer = keiner (geprüft in `KoService.create`).
      ...(p.revalidierungAm ? { revalidierungAm: p.revalidierungAm } : {}),
      bodyHtml: p.bodyHtml ?? null, // KW-STR: Body in den KO übernehmen (wird dort sanitisiert)
      // SCRUM-509 R2: die Vertraulichkeitsstufe des Entwurfs ans KO durchreichen (kein Verlust beim
      // Promote). ko.create prüft/lehnt ungültige Werte ab — keine stille Intern-Normalisierung.
      ...(p.confidentiality !== undefined ? { confidentiality: p.confidentiality } : {}),
      // R-1664/R-2179/R-2180: die geführten Negativwissen-Angaben reisen mit; ob sie zur Wissensart
      // passen und welche Mindeststufe daraus folgt, entscheidet `ko.create`.
      ...(p.negativwissen ? { negativwissen: p.negativwissen } : {}),
      // JOB 679 / D2 (K1.2, Weg A): DIE HERKUNFT REIST MIT. Genau hier ging sie bis heute verloren:
      // diese Rückgabe zählt die Felder einzeln auf, und `origin` war nicht darunter — ein über das
      // Word-Add-in erfasster Entwurf verlor seinen Erfassungsweg in dem Moment, in dem aus ihm ein
      // Wissensobjekt wurde. Der Herkunfts-Chip in Bibliothek und KO-Detail konnte deshalb nie
      // auslösen (belegt in JOB 679 D1, Glied 3 der dortigen Belegkette).
      //
      // Dieselbe Bauform wie `confidentiality` eine Zeile darüber, und aus demselben Grund: gesetzt
      // wird NUR, wenn der Entwurf wirklich eine Herkunft trägt. Kein stiller Default — `origin`
      // ist zu diesem Zeitpunkt bereits durch `normalizeOriginIn` gegangen, das unbekannte Werte
      // VERWIRFT statt sie zu `frontdoor` oder `word_addin` zu normalisieren. Was hier ankommt, ist
      // entschieden; hier wird nichts nachgeprüft und nichts erfunden.
      ...(p.origin !== undefined ? { origin: p.origin } : {}),
      // R-0169 (Nacharbeit 5): der Fassungsbezug des Word-Dokuments reist mit. Er liegt am Draft
      // (nicht im Payload) und ist serverseitig gesetzt — hier wird nichts gelesen, was ein Client
      // geschrieben haben könnte.
      ...(draft.dokumentHerkunft ? { dokumentHerkunft: draft.dokumentHerkunft } : {}),
      // R-0632 (BEN, Nacharbeit 10): die Herabstufungssperre endet NICHT am Entwurf. Sie reist —
      // wie der Fassungsbezug darüber, vom Server gesetzt — ins Wissensobjekt; dort sperrt
      // `setConfidentiality` jedes Senken, auch mit Prüfer-/Administratorrecht.
      ...(unterliegtWordSperre(draft) ? { stufeNurAnheben: true as const } : {}),
      // ==========================================================================================
      // JOB 3934 — DIE BELEGSTELLEN REISEN MIT. Genau hier ging die Herkunft bis heute verloren.
      // ==========================================================================================
      //
      // DER BEFUND, gemessen und in einer Testdatei festgenagelt (JOB 3801,
      // `tests/demo-erster-nutzerweg/befund-promote-verliert-die-herkunft.test.ts`): ein Entwurf,
      // der einen Satz aus einem hochgeladenen Originaldokument übernommen hat, wurde über
      // `POST /api/drafts/:id/promote` zu einem Wissensobjekt mit dem Dokumenttext und
      // `sources: []`. Die Feldliste dieser Rückgabe zählt einzeln auf, was mitreist —
      // `pendingSources` war nicht darunter und wurde nirgends gelesen. Die Ankerprüfung ein paar
      // Zeilen darüber (`:954-960`) greift nur, wenn das Original FEHLT; war es vorhanden, lief der
      // Weg durch und der Beleg fiel eine Zeile später still weg. Der fail-closed-Fall war gebaut,
      // der fail-quiet-Fall nicht.
      //
      // DIESELBE BAUFORM wie `confidentiality` und `origin` darüber, und aus demselben Grund:
      // gesetzt wird NUR, wenn der Entwurf wirklich Belegstellen trägt. KEIN Vorgabewert und keine
      // leere Liste als Ersatz für „keine Belegstelle" — sonst trüge jedes promotete Objekt eine
      // leere Quellenliste, und „nie eine Quelle gehabt" wäre von „Quelle verloren" nicht mehr zu
      // unterscheiden. Gepinnt am Vertrag selbst (H6 in `promote-traegt-die-herkunft.test.ts`), weil
      // `buildCreatedKo` (knowledge-object/src/service.ts:1823) in beiden Fällen `sources: []`
      // schreibt und der Unterschied an der Antwort deshalb nicht sichtbar ist.
      //
      // NICHTS WIRD GEFILTERT. Alle Einträge, die die Stufenregel oben durchgelassen hat, reisen in
      // unveränderter Reihenfolge — auch die ohne `objectId`, denn eine Belegstelle ohne gesichertes
      // Original ist eine gültige TEXTQUELLE (ein Buch, eine Norm, ein Gespräch), und sie fallen zu
      // lassen wäre derselbe Herkunftsverlust, nur kleiner (H3). Und es wird auch nichts STILL
      // weggelassen: eine gesperrte Belegstelle bricht den Weg ab (`pruefeBelegstelle` oben), statt
      // unauffällig aus der Liste zu verschwinden.
      ...(belegstellen.length ? { sources: belegstellen } : {}),
    };
  }

  /**
   * JOB 3934 — DIE BELEGSTELLEN DES ENTWURFS ALS `KoSource`.
   *
   * DIE FORM IST ÜBERNOMMEN, NICHT ERFUNDEN: zeichengleich zu der Stelle, an der die ANDERE Tür
   * ihre Belegstellen baut (`createWithDocumentsLocked`, knowledge-object/src/service.ts:2105-2119)
   * — `kind: "external"`, `peerValidated: false`, eigene Kennung, ein Zeitpunkt, Autor = Autor des
   * Objekts. Zwei Auffassungen davon, wie eine Belegstelle aussieht, wären eine zu viel.
   *
   * DREI FELDER DES ENTWURFS REISEN NICHT MIT, jedes aus einem eigenen Grund:
   *
   * 1. `objectId` und `anchorKey` — WEIL `KoSource` sie nicht hat (knowledge-object/src/types.ts:
   *    151-169). Die Belegstelle am Wissensobjekt zeigt also NICHT auf das gesicherte Original.
   *    Die stärkste Aussage, die dieser Weg wirklich trägt, ist deshalb: das Original war im
   *    Augenblick des Einreichens nachweislich vorhanden (`verifyDraftAnchors` darüber), und die
   *    Belegstelle trägt seinen Namen und den übernommenen Satz. Ein Feld dafür zu ERFINDEN hiesse,
   *    `services/knowledge-object` anzufassen; das ist ein eigener Vorgang und nicht dieser.
   *
   * 2. `sourceProvider` — WEIL der Anbieter im ganzen Haus serverseitig ABGELEITET und nie vom
   *    Client übernommen wird (`attributeExternalSource`, app/src/routes/ko-routes.ts:1470;
   *    Vertrag in knowledge-object/src/service.ts:447). Ein aus dem Entwurfs-Body durchgereichter
   *    Anbietername wäre genau die Client-Behauptung, die mega15 Block B abgeschafft hat. Ableiten
   *    kann `capture` ihn nicht (die Ableitung liegt in `external-search`, Modulgrenze); das Feld
   *    bleibt deshalb LEER statt geraten. Folge, ehrlich: eine über den Promote übernommene Quelle
   *    trägt keinen Anbieternamen, eine über `add-source` angehängte schon. Steht als REST.
   *
   * JOB 3934 RUNDE 3 — `url` REIST JETZT MIT, UND DAS IST DIE KORREKTUR.
   *
   * In Runde 2 habe ich die Adresse verworfen und das „fail-closed" genannt. BEN hat gemessen, dass
   * das keine Absicherung war: `decideExternalAttach`
   * (external-search/src/attach-policy.ts:197-211) verbietet auf `blocked`/`search_on_click` NICHT
   * NUR die öffentliche Adresse (`public-source`), sondern ebenso die ADRESSLOSE Quelle ohne
   * Hausbezug (`unanchored-source`) — „Adresse weglassen" darf ausdrücklich keine Umgehung sein
   * (bens Auflage, dort im Kommentar). Wer die Adresse entfernt, macht die Quelle also nicht
   * erlaubt, sondern nur unkenntlich.
   *
   * DIE ABSICHERUNG IST JETZT DIE ECHTE PRÜFUNG, eine Ebene höher: `pruefeBelegstelle` befragt
   * dieselbe Stufe und dieselbe Entscheidungsfunktion wie `add-source` und der Dokumentweg. Was
   * hier ankommt, ist bereits freigegeben — und dann gibt es keinen Grund mehr, dem Nutzer die
   * Adresse zu nehmen, die er selbst eingetragen hat. Sie wegzulassen wäre ab jetzt genau der
   * Herkunftsverlust, gegen den dieser ganze Job gebaut ist: dieselbe Quelle trüge über den Promote
   * weniger als über `add-source`.
   *
   * WAS DAS FÜR DEN NUTZER HEISST, ehrlich: Label, Auszug und Adresse sind da — man sieht, WORAUS
   * der Satz stammt, und kann der Adresse folgen, falls es eine gibt. Die Bindung an das gesicherte
   * Original ist weiterhin keine maschinelle, sondern der Dateiname (Punkt 1). Steht als REST.
   */
  private async belegstellen(
    draft: Draft,
    anker: DraftAnchorCheck,
    quellen: NonNullable<DraftPayload["pendingSources"]>,
  ): Promise<KoSource[]> {
    const at = new Date(this.now()).toISOString();
    const gebaut: KoSource[] = [];
    for (const quelle of quellen) {
      // DIE PRÜFUNG JE BELEGSTELLE, vor dem Bauen. Sie wirft bei Sperre; nichts wird still
      // übersprungen. Fehlt die Verdrahtung, prüft niemand — s. `pruefeBelegstelle` in den Deps.
      //
      // JOB 3934 RUNDE 4: HIER WIRD NICHTS MEHR ABGELEITET. Bis Runde 3 stand an dieser Stelle
      // `ankerGeprueft: anker.checked && quelle.objectId !== undefined` — eine Rechnung über die
      // blosse EXISTENZ eines Objekts, die BEN als Rechteumgehung gemessen hat (Begründung am
      // Vertrag `pruefeBelegstelle` oben). Die Kennung reist jetzt ROH mit, zusammen mit den
      // Menschen, denen der Entwurf gehört; wer sie beurteilt, lädt das Original und sieht seinen
      // Hochladenden an. `capture` kann das nicht und behauptet es deshalb auch nicht mehr.
      await this.pruefeBelegstelle?.({
        url: quelle.url,
        objectId: quelle.objectId,
        ankerVorhanden: anker.checked && quelle.objectId !== undefined,
        entwurf: {
          id: draft.id,
          originalAuthor: draft.originalAuthor,
          lastEditor: draft.lastEditor,
        },
      });
      gebaut.push({
        id: this.genId(),
        // `label` ist an der Entwurfsgrenze schon Pflicht und getrimmt (`normalizePendingSources`)
        // — hier wird kein Ersatzwert erfunden und kein Name aus `anchorDocuments` zusammengesetzt.
        label: quelle.label,
        // `url` ist an derselben Grenze schon durch `safeHttpUrl` gegangen (nur absolute
        // http/https) und wird in `knowledge-object` von `sanitizeSources` erneut gesäubert —
        // hier wird nichts nachgeprüft und nichts erfunden. `undefined` wird `null`: „keine
        // Adresse" ist ein Wert, kein fehlendes Feld (dieselbe Form wie `add-source`,
        // ko-routes.ts:2073 `url: body.source.url ?? null`).
        url: quelle.url ?? null,
        excerpt: quelle.excerpt?.trim() ? quelle.excerpt.trim() : null,
        kind: "external" as const,
        peerValidated: false,
        // Derselbe Autor wie das Objekt selbst (`author: draft.originalAuthor` oben) — eine zweite
        // Auffassung davon, wem diese Angabe gehört, wäre eine zu viel.
        author: draft.originalAuthor,
        at,
      });
    }
    return gebaut;
  }

  private async require(id: string): Promise<Draft> {
    const draft = await this.repo.findById(id);
    if (!draft) {
      throw new CaptureError("NOT_FOUND", "Entwurf nicht gefunden.");
    }
    return draft;
  }
}

// ================================================================================================
// JOB 510 / R10 — DIE HERKUNFT IST EIN GEPRUEFTES FELD, KEIN DURCHREICHER.
// ================================================================================================
//
// Bis hierher lief `origin` an der Persistenz-Grenze ungeprueft durch `...rest`: ein aus Word
// stammender Entwurf konnte seine Herkunft zwar behalten, aber ebenso konnte JEDER beliebige
// String aus einem Client-Body dauerhaft im geteilten Pool landen. Beides ist jetzt entschieden:
// bekannte Werte bleiben ZEICHENGLEICH erhalten (auch `word_addin`), fehlende bleiben fehlend
// (kein stiller Default), und unbekannte oder leere Werte werden VERWORFEN statt zu `frontdoor`
// oder `word_addin` normalisiert — eine erfundene Herkunft waere schlimmer als gar keine.
const ERLAUBTE_HERKUNFT: readonly NonNullable<DraftPayload["origin"]>[] = [
  "tell",
  "studio",
  "expert",
  "frontdoor",
  "word_addin",
];

function normalizeOriginIn(payload: DraftPayload): DraftPayload {
  const roh = (payload as Record<string, unknown>).origin;
  if (roh === undefined) {
    return payload;
  }
  const bekannt = ERLAUBTE_HERKUNFT.find((wert) => wert === roh);
  if (bekannt !== undefined) {
    return { ...payload, origin: bekannt };
  }
  const { origin: _verworfen, ...ohneHerkunft } = payload;
  return ohneHerkunft;
}

// JOB 3072 (N4): der Wertetyp des Anzeigestatus wird NICHT hier ein zweites Mal aufgezählt. Er
// steht seit jeher in `components/trust/types.ts` — dieselben sieben Wörter, die `StatusPill`
// zeichnet. Eine zweite vollständige Client-Aufzählung desselben Enums ist ein roter Befund
// (Codex an JOB 3069 R3). Der Import ist ein reiner TYP-Import: `trust/types.ts` ist DOM-frei,
// und zur Laufzeit bleibt von dieser Zeile nichts übrig.
import type { DisplayStatus } from "../components/trust/types";
// ADMIN-02: die Form eines Verbindungsnachweises steht EINMAL im gemeinsamen Statusmodell.
import type { Verbindungsnachweis } from "../lib/integrationStatus";

export type Role = "viewer" | "experte" | "controller" | "admin";

export type KnowledgeType =
  | "bauchgefuehl"
  | "best_practice"
  | "lernkurve"
  | "technik"
  | "negativwissen";

// R-0086: Tatsache oder Handlungsanweisung (Spiegel von services/knowledge-object/src/types.ts).
export type KoAussageart = "tatsache" | "handlungsanweisung";

export const KO_AUSSAGEARTEN: readonly KoAussageart[] = ["tatsache", "handlungsanweisung"];

export type KoStatus = "offen" | "validiert";

// SCRUM-415: Vertraulichkeitsstufe je Wissensobjekt. „intern" = Standard (keine Einschränkung);
// „vertraulich"/„streng_vertraulich" gehen nie in externe Kontexte (Output Factory/Export).
export type Confidentiality = "intern" | "vertraulich" | "streng_vertraulich";

// JOB 3034: WOHER die Stufe stammt — zeichengleicher Spiegel von `ConfidentialityProvenance` in
// `services/knowledge-object/src/confidentiality.ts:87`. Dort steht die Begründung ausgeschrieben:
// „`unknown` — der Bestand trägt keine (oder keine gültige) Stufe. Ausdrücklich KEINE Aussage
// ‚intern': niemand hat hier je eingestuft." Das Vokabular wird HIER nicht neu erfunden, sondern
// übernommen; ein zweites Wort für denselben Gedanken wäre eine zweite Wahrheit.
export type ConfidentialityProvenance = "ko" | "unknown";

export interface HistoryEntry {
  version: number;
  at: string;
  author: string;
  note: string;
}

export interface KoComment {
  id: string;
  author: string;
  text: string;
  at: string;
}

// ================================================================================================
// JOB 3667 (WORD-RÜCKWEG, Runde 3) — DER GEBUNDENE ÄNDERUNGSVORSCHLAG, JETZT AUCH FÜR DEN BROWSER.
// ================================================================================================
//
// Spiegel von `services/knowledge-object/src/types.ts` (`KoProposal`, Runde 2). Er steht HIER und
// nicht in `endpoints.ts`, weil er am `KnowledgeObject` HÄNGT: `GET /api/kos/:id` sendet das volle
// Objekt (`ko-routes.ts:1011`, `...item`), und die Lesefläche liest die offenen Vorschläge von dort.
// Ein lokaler Typ in `endpoints.ts` liesse sich an `KnowledgeObject.proposals` gar nicht anhängen.
//
// EIN VORSCHLAG IST KEIN WISSEN. Er ersetzt nichts; solange er offen ist, liest das Objekt weiter
// den freigegebenen Stand. Erst die Entscheidung durch jemand ANDEREN als den Einreicher macht
// seinen Inhalt zur neuen Fassung (Server: `PROPOSAL_OWN`).
//
// WARUM `status` AUCH HIER STEHT und die Fläche nicht einfach jeden Eintrag zeigt: ein entschiedener
// Vorschlag ist nicht mehr offen. Ohne dieses Feld wäre jeder Vorschlag für immer „offen" — genau
// der Befund, an dem Runde 1 gescheitert ist.
export interface KoProposal {
  id: string;
  author: string;
  at: string;
  /** Die Inhaltsversion des Objekts, auf der dieser Vorschlag beruht. */
  baseVersion: number;
  statement: string;
  /**
   * JOB 3667 R5: fehlt das Feld, hat der Vorschlag KEINEN Fließtext mitgebracht — die Übernahme
   * lässt den bestehenden dann stehen (`service.ts`, `rumpfAusVorschlag`). Es ist also kein „leer",
   * sondern ein „nicht eingereicht", und die Vorschlagsanzeige sagt genau das.
   */
  bodyHtml?: string | null;
  /** JOB 3667 R5: die ausdrücklich gewollte Löschung des Fließtextes — nur sie leert das Feld. */
  clearBody?: boolean;
  status: "offen" | "uebernommen" | "abgelehnt";
  /** Woher er kam — `word_addin` aus Word, `klarwerk_web` aus dieser Oberfläche. */
  origin?: string;
  /** Bewusst freigegebener Auszug einer persönlichen Notiz, an deren Fassung gebunden. */
  notizbeleg?: { notizId: string; fassung: number; auszug: string };
  decidedBy?: string;
  decidedAt?: string;
  /** Die Version, die aus der Übernahme entstanden ist (nur bei „uebernommen"). */
  resultVersion?: number;
  /** Begründung der Entscheidung — bei einer Ablehnung die Auskunft, warum. */
  note?: string;
  /** package:pruefablauf: die benannte Prüfperson (Kennung). */
  pruefer?: string;
  /** package:pruefablauf: Rückfragen an den Einreicher; der Vorschlag bleibt dabei offen. */
  rueckfragen?: { von: string; at: string; text: string }[];
}

// SCRUM-129 / FR-KO-07: echte externe Quelle am Objekt (Stufe 2, nie peer-validiert).
export interface KoSource {
  id: string;
  externalId?: string;
  workflowQuellart?: "wissensfassung" | "ergebnis";
  workflowBezug?: { workflowId: string; laufId: string; ergebnisId: string };
  label: string;
  url: string | null;
  excerpt: string | null;
  kind: "external";
  peerValidated: boolean;
  provider?: string | null; // SCRUM-118: optionaler Anbieter externer Quellen
  // JOB 4360: DER QUELLSTAND, MIT DEM DIESE QUELLE IMPORTIERT WURDE.
  //
  // Spiegel von `services/knowledge-object/src/types.ts:292` — dasselbe Feld, dieselbe Zahl, vom
  // Import geschrieben (`library-analytics/src/service.ts`, `buildSource`) und von
  // `GET /api/kos/:id` unbeschnitten mitgeliefert. NEU ist hier NICHTS am Draht: der Wert lag die
  // ganze Zeit an, der Client-Typ kannte ihn nur nicht, und deshalb konnte die Lesefläche ihn nicht
  // zeigen (4295 R3/R4, „OFFENE BESTELLUNG (Produkt)").
  //
  // OPTIONAL und additiv: jede von Hand angelegte Quelle und jede Quelle von vor dem Import-Strang
  // trägt ihn nicht. „Fehlt" heisst ausdrücklich „diese Quelle trägt keinen Stand" — nicht „Stand 0"
  // und nicht „Stand 1". Wer daraus eine Zahl machte, behauptete eine Fassung, die nie importiert
  // wurde; die Anzeige leitet er deshalb über `quellennachweis` ab (`lib/koSource.ts`), und die
  // lässt ihn weg.
  //
  // WAS DIE ZAHL BEDEUTET, ENTSCHEIDET DIE QUELLE: Confluence zählt Seitenfassungen (1, 2, 3 …),
  // SharePoint/OneDrive rechnet den Änderungszeitpunkt in Sekunden um
  // (`services/sharepoint/src/mapper.ts`, `sharepointQuellstand`). Beide sind monoton wachsend —
  // mehr wird hier nicht vorausgesetzt und nicht behauptet.
  sourceVersion?: number;
  // JOB 4077: der ANKER dieser Belegstelle — die `objectId` eines Anhangs DIESES Objekts, vom
  // Server gegen dessen eigene Anhangsliste bestätigt (`services/knowledge-object/src/types.ts`).
  // OPTIONAL und additiv: jede Quelle von vor diesem Auftrag trägt ihn nicht, und „fehlt" heisst
  // hier ausdrücklich „keine Datei" — nicht „unbekannt". Aufgelöst wird er beim ANZEIGEN
  // (`lib/koSource.ts`, `quellennachweis`); der Dateiname steht NICHT an der Quelle.
  objectId?: string;
  // R-0549 / R-0163 / R-0162 (Confluence-Gesamtimport): Spiegel der drei Herkunftsangaben aus
  // `services/knowledge-object/src/types.ts` (KoSource). Alle optional, alle vom Import
  // geschrieben; keine davon ist ein Recht. Angezeigt über `quellHinweise` (`lib/koSource.ts`).
  readRestriction?: { groups: string[]; users: string[] };
  attachmentOf?: string;
  attachment?: { externalId: string; mime?: string; size?: number };
  sourceRemovedAt?: string;
  neubewertungOffen?: true;
  neubewertungQuellwegfallAm?: string;
  author: string;
  at: string;
}

// SCRUM-118 / FR-EXT-02: Treffer aus dem externen Such-Proxy (z. B. Wikipedia).
export interface ExternalResult {
  title: string;
  url: string;
  snippet: string;
  provider: string;
  /** REF-01: wann der Server diesen Treffer abgerufen hat. */
  abgerufenAm?: string;
  /** REF-01: der signierte Abrufbeleg des Servers — beim Anhängen unverändert zurückgeben. */
  abrufbeleg?: string;
}

// SCRUM-414: Admin-Regler „externe Wissensabfrage" (4 Stufen).
export type ExternalKnowledgeStage = "blocked" | "search_on_click" | "search_attach" | "open";

// SCRUM-121: Anhang rückwärtskompatibel — Alt: dataUrl (Inline); Neu: objectId + thumbnail.
export interface KoAttachment {
  id: string;
  name: string;
  mime: string;
  dataUrl?: string;
  objectId?: string;
  thumbnail?: string;
  size?: number;
  author: string;
  at: string;
}

// SCRUM-121: Objekt-Referenz (nur Metadaten) aus dem Object-Store.
// SCRUM-382: Ergebnis der Video-/Audio-Analyse (Transkript) — ehrlicher Engine-Status.
// SCRUM-527: Ergebnis des Live-Checks (POST /api/knowledge/check). status ist ehrlich: „pending" =
// die Widerspruchsprüfung konnte (mangels Modell) nicht laufen; similar bleibt dennoch gefüllt.
//
// JOB 3045 — DER FUNDORT KOMMT AM DRAHT AN UND WIRD HIER NICHT MEHR WEGGEWORFEN.
// `koStatus`/`koCategory` bilden 1:1 den Serververtrag ab (services/app/src/knowledge-check.ts:31-44,
// selbst die Spiegelung von check-text-detection.ts:80-83): derselbe Name, dieselbe Bedeutung,
// dieselbe null-Regel. Ausdrücklich `| null` und NICHT optional (`?`): der Server sendet beide Felder
// immer, ihr WERT ist die Aussage. `null` heißt „der Bestand sagt dazu nichts" — es heißt weder
// „offen" noch „keine Kategorie vorhanden"; kein Platzhalter, kein Standardwert.
export interface KnowledgeCheckResult {
  status: "done" | "pending" | "failed";
  // AUFNAHME 20260922 · NEGATIVWISSEN-HINWEIS (R-1629): ähnliche Einträge der Wissensart
  // „negativwissen" (Vertrag bei `negativwissenAuskunft` in services/app/src/knowledge-check.ts).
  // Der Server lässt das Feld ohne Treffer weg — fehlt es, gibt es nichts anzuzeigen.
  negativwissen?: {
    id: string;
    title: string;
    statement: string;
    score: number;
    koStatus: KoStatus | null;
    koCategory: string | null;
  }[];
  similar: {
    id: string;
    title: string;
    score: number;
    koStatus: KoStatus | null;
    koCategory: string | null;
  }[];
  conflicts: {
    id: string;
    title: string;
    reason: string;
    koStatus: KoStatus | null;
    koCategory: string | null;
  }[];
  // AUFNAHME 20260922 · VORSCHAU-REICHWEITE: der belegte Prüfumfang (Vertrag bei
  // `KnowledgeCheckCoverage` in services/app/src/knowledge-check.ts). Hier OPTIONAL, weil eine
  // Antwort ohne das Feld (älterer Server) vorkommen kann — sie gilt dann als „Umfang unbekannt",
  // nie als vollständige Prüfung.
  coverage?: KnowledgeCheckCoverage;
}

export type KnowledgeCheckCoverage =
  | { kind: "candidates"; checked: number; limit: number; limitReached: boolean }
  | { kind: "unknown" };

export interface MediaAnalysis {
  objectId: string;
  transcript: string | null;
  engineActive: boolean;
  engine: string | null;
  note: string;
}

export interface ObjectRef {
  id: string;
  name: string;
  mime: string;
  size: number;
  kind: "image" | "document" | "video" | "binary";
  createdAt: string;
}

export interface ObjectContent {
  ref: ObjectRef;
  data: string;
}

export interface KoVersionSnapshot {
  koId: string;
  version: number;
  snapshot: KnowledgeObject;
  at: string;
  author: string;
  note: string;
}

/**
 * AW03-K02 · der Quellinhalt einer vom Objekt verwendeten Quellrevision
 * (`GET /api/kos/:id/quellrevisionen/:sourceRecordId`, `services/app/src/routes/quellrevision-routes.ts`).
 * `abgleich` sagt, ob der Inhalt WÖRTLICH dem Abdruck der Revision gleicht.
 */
export interface QuellrevisionInhalt {
  sourceRecordId: string;
  quelle: {
    sourceSystem: string;
    externalId: string;
    sourceVersion: number;
    title: string;
    url: string | null;
    importedAt: string;
  } | null;
  uebernommenInFassung: number;
  uebernommenAm: string;
  inhalt: { title: string; statement: string; bodyHtml: string | null };
  abgleich: "bestaetigt" | "abweichend" | "revision_unbekannt";
}

// SCRUM-164/165: technisches ModelRun-Protokoll (nur Metadaten, keine Prompt-/Antworttexte).
//
// JOB 3069: URSPRUNG DER AUFGABENBENENNUNG IST `services/model-runs/src/types.ts:7-15` — dort
// stehen die acht Arten `structure | assist | interview | answer | select | extract | describe |
// group`, und die Datei sagt selbst (`:27-28`): „Eine zweite Aufgabenliste anzulegen wäre die
// zweite Wahrheit über dieselben acht Aufgaben."
//
// GENAU DAS STAND BIS HIERHER an dieser Zeile: eine handgeschriebene Union mit FÜNF Werten. Sie
// wanderte nicht mit, als der Server auf acht wuchs. Zwei Schäden folgten daraus: `byTask.extract`
// wurde `NaN` (`undefined + 1`, `lib/modelRuns.ts`), und in der Reasoner-Karte stand der rohe
// Programmschlüssel `mrun.task.extract` (`pages/Stufe2.tsx`).
//
// DIE UNION IST DESHALB WEG. Abgeleitet wird jetzt aus `REASONER_TASKS` weiter unten in DIESER
// Datei (:1368) — der einen Aufzählung, die die Oberfläche über diese acht Aufgaben führt. Sie
// steht dort seit JOB 615 D7, in der Reihenfolge des Servers, und ein Wächtertest hält sie am
// Original fest. Sie hier ein zweites Mal abzuschreiben wäre genau der Fehler, der repariert wird.
//
// KEIN IMPORT AUS `services/`: der webbuild-Stage im Dockerfile kopiert NUR `apps/web` (s. die
// Begründung bei `REASONER_TASKS`, :1360-1366). Der Typ bleibt ein Spiegel; die Bindung an das
// Original leistet `tests/ki-aufgabenarten/aufgabenarten-eine-wahrheit.test.ts` (R3), der rot
// wird, sobald eine Seite wandert — in beide Richtungen.
//
// Aufnahme gesamt-ki-laufprotokoll (Ben R1 B2): das Protokoll kennt seither vier Arten MEHR als die
// KI-Zuordnung (`enrich`, `conflict`, `duplicate`, `probe`). Die Liste der Laufarten ist deshalb
// `MODEL_RUN_TASKS` (bei `REASONER_TASKS` unten) — die acht Zuordnungsaufgaben plus diese vier.
export type ModelRunTask = (typeof MODEL_RUN_TASKS)[number];
export type ModelRunStatus = "success" | "error";

// JOB 3074: der Tokenverbrauch eines Laufs, so wie die Modell-API ihn selbst gemeldet hat.
//
// URSPRUNG IST `services/model-runs/src/types.ts` (`ModelRunVerbrauch`) — dort steht die
// vollständige Begründung, insbesondere die Ehrlichkeitsregel. Diese Deklaration ist ein SPIEGEL,
// kein zweiter Vertrag: der webbuild-Stage im Dockerfile kopiert nur `apps/web`, ein Import aus
// `services/` ist deshalb ausgeschlossen (s. die Begründung bei `REASONER_TASKS`). Dass beide Seiten
// deckungsgleich BLEIBEN, prüft der Compiler in `tests/ki-lauf-verbrauch/eine-wahrheit.test.ts` —
// dieselbe Bauform, mit der JOB 3069 die Aufgabenarten gebunden hat.
//
// KEIN PREIS HIER: hier stehen Token. Die Kosten sind ein eigener Nachweis (`ModelRunKosten` unten,
// Aufnahme gesamt-ki-laufprotokoll) und entstehen nur aus der Preisliste des Betreibers; ohne sie
// zeigt die Oberfläche keine Kostenzahl — sie erfindet keine.
export interface ModelRunVerbrauch {
  eingabeToken: number;
  ausgabeToken: number;
  /** Zahl der Modellaufrufe dieses Laufs, die einen Verbrauch gemeldet haben — die Grundmenge. */
  gemeldeteAufrufe: number;
}

// Aufnahme gesamt-ki-laufprotokoll (V9, Ben R1 B3): Kosten eines Laufs aus Verbrauch × Preisliste
// des Betreibers, mit Preisstand. Spiegel von `ModelRunKosten` in `services/model-runs/src/types.ts`.
// FEHLT, wenn keine Preisliste oder kein Preis für das Modell hinterlegt ist — dann steht nichts da.
export interface ModelRunKosten {
  betrag: number;
  waehrung: string;
  preisstand: string;
}

// Aufnahme gesamt-ki-laufprotokoll (Ben R1 B4): Art und Anzahl des Erzeugten, nie der Inhalt.
export type ModelRunErzeugnisArt =
  | "vorschlag"
  | "text"
  | "frage"
  | "antwort"
  | "punkt"
  | "beschreibung"
  | "gruppe"
  | "kriterien"
  | "urteil";

export interface ModelRunErzeugnis {
  art: ModelRunErzeugnisArt;
  anzahl: number;
}

// Ben R2 B3/B5: Versuche (je Modell eigener Verbrauch, eigener Span) und Trace eines Laufs.
// Spiegel von `ModelRunVersuch`/`ModelRunTrace` in `services/model-runs/src/types.ts`.
export interface ModelRunVersuch {
  provider: string;
  model?: string;
  startedAt: string;
  dauerMs: number;
  ausgang: "erfolg" | "fehler";
  verbrauch?: ModelRunVerbrauch;
  aufrufe?: number;
  spanId: string;
}

export interface ModelRunTrace {
  traceId: string;
  spanId: string;
  parentSpanId?: string;
  requestId?: string;
}

// Aufnahme gesamt-ki-laufprotokoll (V9, R-2071): Antwort von `GET /api/model-runs/auswertung`.
export interface ModelRunAufgabenWerte {
  laeufe: number;
  fehler: number;
  eingabeToken: number;
  ausgabeToken: number;
}

export interface ModelRunKostensumme {
  waehrung: string;
  betrag: number;
  laeufe: number;
}

export interface ModelRunAuswertung {
  von: string;
  bis: string;
  laeufe: number;
  erfolg: number;
  fehler: number;
  rueckfall: number;
  demo: number;
  jeAufgabe: Record<string, ModelRunAufgabenWerte>;
  dauerSummeMs: number;
  dauerGezaehlt: number;
  eingabeToken: number;
  ausgabeToken: number;
  verbrauchGezaehlt: number;
  kosten: ModelRunKostensumme[];
  verbrauchOhneKosten: number;
  gekappt: boolean;
}

export interface ModelRunPreisgrundlage {
  hinterlegt: boolean;
  waehrung?: string;
  preisstand?: string;
  modelle?: number;
  fehler?: string;
}

export interface ModelRunAuswertungAntwort {
  auswertung: ModelRunAuswertung;
  preisgrundlage: ModelRunPreisgrundlage;
}

export interface ModelRunRecord {
  id: string;
  task: ModelRunTask;
  provider: string;
  demo: boolean;
  fallback: boolean;
  locale?: string;
  startedAt: string;
  finishedAt: string;
  status: ModelRunStatus;
  error?: string;
  model?: string;
  // JOB 3074: FEHLT, wenn keine Modell-API in diesem Lauf einen Verbrauch genannt hat. Das Fehlen
  // ist eine Aussage und wird nie zu `0` geglättet — die Fläche schreibt dann nichts hin.
  verbrauch?: ModelRunVerbrauch;
  kosten?: ModelRunKosten;
  erzeugt?: ModelRunErzeugnis;
  versuche?: ModelRunVersuch[];
  trace?: ModelRunTrace;
}

export type EvidenceKind = "source" | "attachment";

export interface EvidenceRecord {
  id: string;
  koId: string;
  koVersion: number;
  kind: EvidenceKind;
  sourceId?: string;
  attachmentId?: string;
  objectId?: string;
  label: string;
  mime?: string;
  url?: string | null;
  provider?: string | null;
  // mega26 Block B: der Grund der Verknüpfung (Belegstelle). Nur bei kind:"source" und nur,
  // wenn die Quelle eine Belegstelle trug — sonst weggelassen.
  excerpt?: string;
  createdBy: string;
  createdAt: string;
}

// AUFTRAG-mega28 A2 (Pedi 26.07.): Abdeckung EINES Prüf-Laufs — Spiegel von
// services/knowledge-object AiCheckCoverage (die Oberfläche importiert keine Services).
// AUFTRAG-mega29 B1 (bens M28-2): getrennte Begriffe statt EINER Zahl, die vier Fragen zugleich
// beantworten musste. Nicht alle erscheinen in der Oberfläche — aber ohne sie kann kein Text der
// Wahrheit entsprechen.
export interface AiCheckCoverage {
  // Wie viele Kandidaten standen im Bestand zur Wahl?
  available: number;
  // Wie viele Ränge hat der Lauf angesehen (Vorauswahl + Deckel)?
  selected: number;
  // Davon übersprungen, weil zu dem Paar bereits ein offener Befund steht.
  alreadyOpen: number;
  // Davon dem Vergleich tatsächlich vorgelegt (nur DIESE Zahl deckelt der Betriebswert).
  attempted: number;
  // Davon fehlerfrei zu Ende verglichen — die Zahl, die ein Mensch als „geprüft" lesen darf.
  completed: number;
  // Versuchte Vergleiche, die wegen eines Urteilsfehlers ausgelassen wurden.
  skipped: number;
  // selected < available ⇒ KEIN vollständiger Abgleich.
  capped: boolean;
  // Der Lauf brach vorzeitig ab (Modell-Rückstau).
  aborted: boolean;
}

// AUFTRAG-mega29 C2 (bens M28-3): die Zahlen, die ein LEERES Konflikt-/Duplikat-Board braucht,
// um nicht als „geprüft und frei" gelesen zu werden. Spiegel von services/knowledge-object.
// AUFTRAG-mega31 A4: `noCoverage` ist von `unchecked` getrennt — ein Objekt mit Laufstatus, aber
// ohne Abdeckungsprotokoll, ist NICHT „gar kein Lauf". Bedeutung/Rangfolge s. knowledge-object.
export interface AiCheckCoverageSummary {
  total: number;
  incomplete: number;
  unchecked: number;
  noCoverage: number;
}

// A28 (OFFEN.md:165) — DAS DAUERHAFTE SIGNAL AM EIGENEN WISSENSOBJEKT.
// Spiegel von services/app/src/duplicate-signal.ts (die Oberfläche importiert keine Services).
//
// DIE GRENZE IST „NICHTS ÜBER DIE GEGENSEITE" — und nicht eine Zahl von Feldern.
// Bis JOB 3032 stand hier „DREI FELDER, UND DAS IST DIE GRENZE". Das war eine Hilfsformel, und sie
// ist seitdem falsch: der Kern trägt ein viertes Feld (`deckung`) und erklärt es ausdrücklich für
// zulässig, weil es den EIGENEN Prüflauf beschreibt und nie ein fremdes Objekt nennt
// (`A28_SIGNAL_GRENZE.nenntDeckung: true`, duplicate-signal.ts:158-163). Die Grenze, die wirklich
// trägt, ist die inhaltliche: kein Feld für die Gegenseite — weder Kennung noch Titel noch Inhalt
// (`nenntGegenseite: false`, `nenntInhalt: false`). Wer eines ergänzen wollte, müsste erst den Kern
// ändern und käme an dessen Tests nicht vorbei (services/app/src/duplicate-signal.test.ts G-1/G-2,
// tests/ko/a28-signal-*.test.ts).

/**
 * JOB 3032 (N5) — WIE WEIT DER PRÜFLAUF REICHTE, DER DIESES EIGENE OBJEKT ANGESEHEN HAT.
 * Spiegel von duplicate-signal.ts:73; Bedeutung und Rangfolge stehen dort.
 */
export type DeckungsLage = "vollstaendig" | "unvollstaendig" | "ohne_protokoll" | "kein_lauf";

/**
 * Die Deckungslage EINES eigenen Objekts. Spiegel von duplicate-signal.ts:83-89.
 *
 * `null` IST NICHT `0`: `0` hieße „gegen null geprüft" (eine Auskunft), `null` heißt „darüber liegt
 * keine Auskunft vor" (keine). Die Oberfläche normalisiert deshalb NIRGENDS `null` auf `0` — sonst
 * entstünde aus einem fehlenden Protokoll die Zahl „0 von 0", die niemand gemessen hat.
 */
export interface Deckung {
  /** `coverage.completed`, roh. `null`, wenn kein Abdeckungsprotokoll vorliegt. */
  geprueft: number | null;
  /** `coverage.available`, roh. `null`, wenn kein Abdeckungsprotokoll vorliegt. */
  bestand: number | null;
  lage: DeckungsLage;
}

export interface EigenerBefund {
  /** Das EIGENE Objekt, an dem das Signal hängt. */
  koId: string;
  /** Es gibt mindestens eine offene Dublette an diesem Objekt. */
  dublette: boolean;
  /** Es gibt mindestens einen offenen Konflikt an diesem Objekt. */
  konflikt: boolean;
  /**
   * JOB 3032 (N5): die Reichweite des Laufs, der DIESES Objekt angesehen hat. Pflichtfeld wie im
   * Kern (duplicate-signal.ts:140) — die Route liefert es seit `1.0.0-beta.1.44` an jedem Eintrag.
   */
  deckung: Deckung;
}

// ================================================================================================
// JOB 3072 · N4 — DER ANZEIGESTATUS, WIE DER SERVER IHN ERHEBT, UND WAS ER DAFÜR NICHT NACHSAH.
// ================================================================================================
//
// Zeichengleicher Spiegel von `services/knowledge-object/src/display-status.ts:72-107`. Wie bei
// `ConfidentialityProvenance` und `EigenerBefund` gilt auch hier: die Oberfläche importiert keine
// Services, sie schreibt den Vertrag ab und benennt seine Grenze.
//
// DIE FÜNF EINGÄNGE sind die Fakten, aus denen die Stufe entsteht. `status` trägt das Objekt
// selbst; die anderen vier muss ein Lesepfad beschaffen — und wenn er es nicht tut, sagt er WARUM
// (`ko-routes.ts:473-503`). Genau deshalb gibt es hier kein `konflikte: 0` und kein „nicht fällig":
// ein nicht erhobener Eingang steht als GRUND in `ungeprueft`, nie als `false`.
export type AnzeigestatusEingang =
  | "status"
  | "zuweisungen"
  | "bewertungen"
  | "konflikt"
  | "revalidierung";

/** Wurde ein Eingang an dem Lesepfad, der diese Antwort erzeugt hat, tatsächlich erhoben? */
export type Eingangsbefund = "geprueft" | "ungeprueft";

export interface AnzeigestatusHerkunft extends Record<AnzeigestatusEingang, Eingangsbefund> {
  /** Zu JEDEM ungeprüften Eingang der ausgeschriebene Grund — und nur zu diesen. */
  ungeprueft: Partial<Record<AnzeigestatusEingang, string>>;
}

/** aufnahme:20260922:gesamt-wissen-frische — Spiegel von `FrischeAuskunft` (frische.ts). */
export type FrischeStufe = "frisch" | "altert" | "faellig" | "veraltet";
export type Betriebsmodell = "oeffentliche_ki" | "freigegebene_ki" | "lokales_modell" | "ohne_ki";
/** R-0652: Schutzbedarf — „oeffentlich" verfeinert „intern" (Spiegel von `Schutzstufe`). */
export type Schutzstufe = "oeffentlich" | Confidentiality;
export type FrischeSchritt =
  | "konflikt_klaeren"
  | "validierung_abschliessen"
  | "erneut_bestaetigen"
  | "bald_bestaetigen"
  | "keiner";

export interface KoFrische {
  stufe: FrischeStufe;
  halbwertszeitTage: number;
  halbwertszeitHerkunft: "gelernt" | "vorgabe";
  halbwertszeitBeobachtungen: number;
  bezugAm: string | null;
  letztesSignal: { at: string; by: string } | null;
  haltbarBis: string | null;
  erinnerungAb: string | null;
  erinnern: boolean;
  verantwortlich: string;
  verantwortlichArt: "owner" | "author-fallback";
  gesichert: boolean;
  aktuellerStand: boolean;
  schutz: Schutzstufe | null;
  betriebsmodell: Betriebsmodell;
  inDokumente: boolean;
  naechsterSchritt: FrischeSchritt;
  ungeprueft: { revalidierung?: string; konflikt?: string };
}

/** R-0658: welche Art Schutzdaten der Server erkannt hat — Spiegel von `SchutzdatenArt`. */
export type SchutzdatenArt = "personalnummer" | "kontodaten";

/**
 * Aufnahme gesamt-wissen-herkunft · Entscheidungen 18/19 — Spiegel von `KoWeisung`
 * (services/knowledge-object/src/types.ts): wer das Objekt als Weisung gültig gesetzt hat, für
 * welchen Bereich und welche Fassung, welche betroffenen Punkte ausdrücklich bestehen blieben, und
 * die nachfolgende Sichtung (Verantwortliche, Frist, ggf. erledigt).
 */
export interface KoWeisung {
  von: string;
  am: string;
  bereich: string;
  fassung: number;
  bestehenGelassen: string[];
  /** R-0573 · Nacharbeit 11: ausdrücklich überstimmte Punkte (Konfliktkennungen). */
  ueberstimmt?: string[];
  /** Nacharbeit 14: der Beleg dieser Weisung — bindet die Sichtung an genau sie. */
  beleg?: { auditSeq: number; auditHash: string };
  sichtung: {
    verantwortlich: string;
    frist: string;
    gesichtetVon?: string;
    gesichtetAm?: string;
    vermerk?: string;
  };
}

/** Entscheidung 27 — Spiegel von `KoExterneFreigabe` (services/knowledge-object/src/types.ts). */
export interface KoExterneFreigabe {
  art: "wissen" | "referenz";
  herausgeber: string;
  freigabeKennung?: string;
  freigegebenAm: string;
  freigegebenVon?: string;
  nachweis?: string;
  geltung: string;
  zustaendig: string;
  bestaetigtVon: string;
  bestaetigtAm: string;
  fassung: number;
}

/**
 * Entscheidung 18 / Antwort 18 — die Weisungsbefugnis am Konto (Spiegel von
 * services/auth/src/types.ts). `bereiche` sind Kategorien; `*` steht für das ganze Unternehmen.
 */
export interface Weisungsbefugnis {
  bereiche: string[];
  erteiltVon: string;
  erteiltAm: string;
}

/** R-0228: Spiegel von `Verifizierung` in services/app/src/verifizierungsmarke.ts. */
export interface KoVerifizierung {
  mensch:
    | { stand: "nicht_belegt" }
    | { stand: "nicht_auffindbar" }
    | { stand: "nicht_abrufbar" }
    | {
        stand: "belegt";
        art:
          | "bewertung"
          | "verwalter"
          | "rueckgabe"
          | "weisung"
          | "eigentuemer"
          | "externe_freigabe"
          | "weisung_sichtung";
        pruefer: string;
        zeitpunkt: string;
        fassung: number | null;
        aktuell: boolean;
      };
  validiertVon: string[];
}

/** R-1631: Bauteile, Materialien und Geltungskontext — Spiegel von `AnlagenKontext` im Dienst. */
export interface AnlagenKontext {
  bauteile?: string[];
  materialien?: string[];
  versionen?: string[];
  standorte?: string[];
  schichten?: string[];
}

/**
 * R-1664/R-2179/R-2180: die geführt erfassten Angaben eines Negativwissen-Falls — Spiegel von
 * `NegativwissenAngaben` (services/knowledge-object/src/negativwissen.ts, dort die Begründung).
 */
export type NegativwissenBezug = "personen" | "kunden" | "produktion" | "qualitaet";

export interface NegativwissenAngaben {
  incidentTrigger?: string;
  mistakePattern?: string;
  impact?: string;
  recoveryAction?: string;
  avoidanceRule?: string;
  earlyWarningSigns: string[];
  bezug: NegativwissenBezug[];
}

/** R-0507 / JOB 557: Spiegel von `KnowledgeOwnership` (services/knowledge-object/src/types.ts). */
export interface KnowledgeOwnership {
  owner?: string;
  reviewers: string[];
  validators: string[];
}

/** R-0554: die Vorschau der Wissensübergabe (`services/app/src/wissensuebergabe.ts`). */
export interface UebergabeVorschau {
  von: string;
  an: string;
  wissensobjekte: { id: string; title: string }[];
  eigentum: { id: string; title: string }[];
  /** Beiträge im Papierkorb, für die die Person hauptverantwortlich ist. */
  papierkorb: { id: string; title: string }[];
  entwuerfe: { id: string }[];
  luecken: { id: string }[];
  pruefaufgaben: { koId: string }[];
}

export type UebergabeArt =
  | "wissensobjekt"
  | "eigentum"
  | "papierkorb"
  | "entwurf"
  | "luecke"
  | "pruefaufgabe";

/** R-0554: das Ergebnis der ausgeführten Wissensübergabe. */
export interface UebergabeErgebnis {
  von: string;
  an: string;
  uebergeben: Record<UebergabeArt, number>;
  fehlgeschlagen: { art: UebergabeArt; id: string; grund: string }[];
}

export interface KnowledgeObject {
  id: string;
  title: string;
  statement: string;
  // R-1664/R-2179: nur bei Negativwissen, das geführt erfasst wurde; fehlt sonst.
  negativwissen?: NegativwissenAngaben;
  // KW-STR / SCRUM-45/46/48: optionaler WYSIWYG-Body als sanitisiertes HTML.
  bodyHtml?: string | null;
  bildInhalte?: { imageId: string | null; inhaltskennung: string | null }[];
  // WP-BILD-1f (bens P4): die Suchroute liefert die Bild-Fußnoten als KLEINES additives Feld und
  // lässt das bodyHtml (mit eingebetteten Bilddaten) weg — die Trefferliste transportiert nie
  // megabyte-große base64-Blöcke. Fehlt das Feld (andere Endpunkte/Altbestand), fällt die
  // Client-Suche auf den sparenden bodyHtml-Scan zurück.
  captionTexts?: string[];
  conditions: string[];
  measures: string[];
  type: KnowledgeType;
  category: string;
  // R-0431 / R-1728 / FR-LIB-01 (K2): das Fachgebiet, unabhängig von der Kategorie (Spiegel von
  // services/knowledge-object/src/types.ts). Fehlt = kein Fachgebiet angegeben, nichts abgeleitet.
  domain?: string;
  // R-0086: Tatsache oder Handlungsanweisung (Spiegel von services/knowledge-object/src/types.ts).
  // Fehlt = nicht angegeben, nichts abgeleitet.
  aussageart?: KoAussageart;
  // R-1632 / R-1633: wo dieser Punkt gilt (Spiegel von services/knowledge-object/src/geltung.ts).
  // Fehlt = keine Geltung angegeben, nichts abgeleitet.
  geltung?: KoGeltung;
  tags: string[];
  confidence: number;
  trust: number;
  status: KoStatus;
  // JOB 3072 (N4): die vom Server ERHOBENE Anzeigestufe samt ihrer Herkunft. Sie tritt NEBEN den
  // Kern-Enum `status` darüber und ersetzt ihn nicht — sie wird nirgends gespeichert.
  //
  // WARUM OPTIONAL UND NICHT PFLICHT: die zwei Felder stehen an `GET /api/kos`
  // (`ko-routes.ts:843-847`) und `GET /api/kos/:id` (`:902`). Die Suche
  // (`GET /api/library/search`, `library-routes.ts:331-338`) und der Prüfbrett-Weg liefern sie
  // NICHT. Ein `KnowledgeObject`, das sie überall verspräche, wäre die Unwahrheit, die der Kommentar
  // zu `ValidationBoardKo` weiter unten schon einmal benennt — und der Compiler bestätigte sie auch
  // noch. Wer sie liest, muss den Fall „fehlt" also mitbedenken; genau dafür gibt es die EINE
  // Ableitung in `lib/displayStatus.ts` (`anzeigestatusAus`).
  anzeigestatus?: DisplayStatus;
  anzeigestatusHerkunft?: AnzeigestatusHerkunft;
  // aufnahme:20260922:gesamt-wissen-frische: Frische, Haltbarkeit, Schutz und nächster Schritt —
  // vom Server abgeleitet (Spiegel von services/knowledge-object/src/frische.ts). Dieselben zwei
  // Lesewege wie `anzeigestatus`; fehlt das Feld, hat der Lesepfad es nicht geliefert.
  frische?: KoFrische;
  // R-0652: Schutzbedarf „öffentlich" (Verfeinerung von „intern"; Spiegel des Serverfelds).
  oeffentlich?: true;
  // ================================================================================================
  // JOB 4251 (WIKI-ZUSAMMENARBEIT) — DER STEMPEL DER EINORDNUNG.
  // ================================================================================================
  //
  // Der Stand von Kategorie UND Schlagwörtern, gegen den `PUT {action:"tags"|"category"}` bedingt
  // schreibt (`expectedMetadataRevision`). Er ist NICHT `version`: eine Metadatenänderung erhöht die
  // Inhaltsfassung ausdrücklich nicht (`knowledge-object/src/metadata-projection.ts`), wer also nur
  // fremde Schlagwörter überschreibt, tut das bei unveränderter `version`.
  //
  // WARUM OPTIONAL: das Feld steht an `GET /api/kos/:id` (`ko-routes.ts`) und an der Antwort der
  // beiden Einordnungsaktionen — sonst nirgends, und für Altbestand ohne Projektionszeile fehlt es
  // auch dort. „Fehlt" heisst UNBEKANNT, nie „0" und nie „unverändert": wer es liest, lässt die
  // Bedingung dann weg, statt eine Zahl zu raten.
  metadataRevision?: number;
  version: number;
  quellautor?: string | null;
  originalAuthor: string;
  author: string;
  // R-0507 / JOB 557: wem das Objekt gehört, wer es geprüft und wer es freigegeben hat
  // (`services/knowledge-object/src/ownership.ts`). Fehlt das Feld, ist nichts benannt — dann gilt
  // der Autor als verantwortlich, und die Oberfläche sagt das ausdrücklich, statt einen Eigentümer
  // zu behaupten.
  ownership?: KnowledgeOwnership;
  neededValidations: number;
  assignments: string[];
  // SCRUM-415: Vertraulichkeitsstufe. Für den ZUGRIFF gilt „fehlt = intern" (sichtbarkeit.ts:39-43);
  // für die ANZEIGE gilt das ausdrücklich NICHT — dort entscheidet `confidentialityProvenance`
  // darunter. Vertrauliche KOs gehen nie in externe Kontexte.
  //
  // JOB 3027 R2 · WARUM AUCH `null`: seit JOB 3009 geben mehrere Leserouten die Stufe als
  // ausdrückliche Auskunft aus (`discloseConfidentiality`, services/knowledge-object/src/
  // confidentiality.ts:99-102) — dort steht bei fehlender Einstufung ein `null` IM JSON, nicht ein
  // weggelassener Schlüssel. Der Typ bildet damit ab, was wirklich ankommt; er BEHAUPTET nichts
  // Neues: „fehlt" und `null` heissen beide „am Objekt steht keine Stufe". WELCHE Route die
  // Beleglage mitliefert, sagt allein der Routenvertrag (`ValidationBoardKo` weiter unten) — nur
  // dort ist `null` von „diese Antwort trägt die Auskunft nicht" unterscheidbar.
  confidentiality?: Confidentiality | null;
  // R-0658: die Schutzdaten-Quarantäne des Servers (`services/knowledge-object/src/schutzdaten.ts`).
  // Nur die ARTEN, nie die Werte. Fehlt das Feld, liegt das Objekt nicht in Quarantäne.
  schutzdatenQuarantaene?: { arten: SchutzdatenArt[]; seit: string };
  // JOB 3034: WOHER die Stufe stammt — der Detailabruf schickt sie mit
  // (`services/app/src/routes/ko-routes.ts:598` → `discloseConfidentiality`), die Listenroute
  // (noch) nicht. Deshalb OPTIONAL: fehlt das Feld, wendet die Oberfläche dieselbe Regel selbst an
  // (`lib/confidentiality.ts`). Vokabular: `services/knowledge-object/src/confidentiality.ts:87`.
  confidentialityProvenance?: ConfidentialityProvenance;
  // JOB 679 / D2 (K1.2, Weg A): der Erfassungsweg, aus dem dieses Objekt entstanden ist — Spiegel
  // von `services/knowledge-object/src/types.ts`. Bis JOB 679 endete die Herkunft am Entwurf; seit
  // Weg A reicht `toKoInput` sie durch, und die Oberfläche kann sie ehrlich anzeigen.
  // FEHLT das Feld, ist die Herkunft UNBEKANNT (Altbestand) — das heißt ausdrücklich nicht
  // „über die Vordertür erfasst". Der Herkunfts-Chip erscheint deshalb nur beim gesetzten Wert.
  //
  // JOB 3027 R2: `null` aus demselben Grund wie bei der Stufe darüber — die Board-Route sendet
  // `origin: ko.origin ?? null` (services/validation/src/board-herkunft.ts:128). Fehlend und `null`
  // heissen hier beide „unbekannt"; nur der Board-Vertrag trennt sie von „nicht in dieser Antwort".
  // R-0180/R-2108: `import` = aus der Import-Prüfwarteschlange von einem Menschen übernommen
  // (nur am Wissensobjekt, nie am Entwurf — services/knowledge-object/src/types.ts).
  origin?: "tell" | "studio" | "expert" | "frontdoor" | "word_addin" | "import" | null;
  // Pedi 05.07.: read-only Board-Anreicherung — Peer-Stimmen-Zähler (grün/gelb/rot) für „X von Y grün".
  reviewVotes?: { up: number; warn: number; down: number };
  // SCRUM-507 R2: Anzahl Bewertungen aus einer FRÜHEREN Revision — veraltet, zählen nicht mehr.
  staleVotes?: number;
  // produkt:20261007:spaces: der führende Space (fehlt = kein Space). ADMIN-09: liegt ein Beitrag in
  // einem Space, nennt seine Zustimmung die geprüfte Fassung — der Space kann eine Regel tragen.
  spaceId?: string;
  // ADMIN-09 (produkt:20261009:admin-freigaberegeln): Brett-Anreicherung — der führende Space trägt
  // eine Freigaberegel. Dann nennt jede Zustimmung die geprüfte Fassung (`expectedVersion`).
  freigaberegel?: {
    spaceId: string;
    spaceName: string;
    regelVersion: number;
    zustimmungen: number;
    gruppe: boolean;
  };
  // PRÜFSTATUS-ANZEIGE (N-0054): Spiegel von `services/knowledge-object/src/types.ts` — der Verweis
  // auf die Validierungsentscheidung. Steht er da, hat ein Mensch fachlich entschieden.
  validationDecisionRef?: { auditSeq: number; auditHash: string };
  // Aufnahme gesamt-wissen-herkunft (R-0228): die Verifizierungsmarke — Spiegel von
  // `services/app/src/verifizierungsmarke.ts`. Nur `GET /api/kos/:id` liefert sie; fehlt das Feld,
  // ist sie in dieser Antwort NICHT ERHOBEN (Liste, Suche, Prüfbrett) — nicht „ungeprüft".
  verifizierung?: KoVerifizierung;
  // Aufnahme gesamt-wissen-herkunft · Entscheidungen 18/19 und 27 — fehlen sie, ist das Objekt
  // weder als Weisung gesetzt noch aus einer externen Freigabe übernommen.
  weisung?: KoWeisung;
  externeFreigabe?: KoExterneFreigabe;
  // Nacharbeit 11 (Ben B1): nur an `GET /api/kos/:id` und nur für weisungsbefugte Lesende — die
  // Konten, die diesen Eintrag mit ihrem eigenen Zugang lesen und deshalb sichten können.
  sichtungsKandidaten?: string[];
  // Nacharbeit 14 (Ben B2): nur an `GET /api/kos/:id` — überstimmte Punkte (Konfliktkennungen),
  // deren Abschluss noch nicht vollständig ist. Fehlt das Feld, ist nichts offen.
  weisungAbschlussOffen?: string[];
  // Nacharbeit 11 (Ben B2): durch eine Weisung überstimmt und geschlossen (nicht gelöscht).
  geschlossen?: { durchKoId: string; conflictId: string; von: string; am: string; fassung: number };
  /**
   * AW06-K02: die Annahme DIESER Fassung, vom Server aus genau dem referenzierten Beleg gelesen —
   * Fassung, Person, Zeitpunkt und die Kontoregel, die im Beleg steht (`null`: dort nicht
   * festgehalten). Fehlt das Feld, gibt es für diese Fassung keine belegte Annahme.
   */
  annahme?: {
    fassung: number;
    person: string;
    zeitpunkt: string;
    kontoregel: string | null;
    benoetigt?: number;
  };
  /**
   * Antwort 19 (gesamt-peer-validierung): die Sichtung der unmittelbar gültig gesetzten Weisung —
   * verantwortliche Person, Frist (JJJJ-MM-TT), gebunden an `koVersion`; `ergebnis` fehlt, solange
   * nicht gesichtet ist.
   */
  weisungsSichtung?: {
    auditSeq: number;
    auditHash: string;
    koVersion: number;
    erteiltVon: string;
    bereich: string;
    verantwortlich: string;
    frist: string;
    ergebnis?: { art: "bestaetigt" | "widerrufen"; von: string; am: string; auditSeq: number };
  };
  // R-0082: ab zwei Anlagen trägt `assets` die Liste und `asset` spiegelt die erste; eine einzelne
  // Anlage (und Altbestand) steht nur in `asset`. Gelesen wird beides über `anlagenVon`.
  asset: string | null;
  assets?: string[];
  // R-1690: Re-Validierungstermin `JJJJ-MM-TT`, beim Erfassen gesetzt; fehlt = keiner.
  revalidierungAm?: string;
  // R-1631 (gesamt-anlagenzugang): Spiegel von `services/knowledge-object/src/types.ts` —
  // Bauteile, Materialien und Geltungskontext (Version, Standort, Schicht). Fehlt = nichts angegeben.
  anlagenkontext?: AnlagenKontext;
  createdAt: string;
  history: HistoryEntry[];
  comments?: KoComment[];
  // JOB 3667 R3: OPTIONAL, weil nur die beiden VOLLEN Lesewege sie mitschicken — `GET /api/kos/:id`
  // (`ko-routes.ts:1011`) und `GET /api/kos` (`:949`), beide über `...item`. Suche und Prüfbrett
  // liefern sie NICHT, und ein Pflichtfeld wäre dort die Unwahrheit, die der Kommentar zu
  // `anzeigestatus` weiter unten schon einmal benennt. „Fehlt" heisst deshalb ausdrücklich NICHT
  // „keine Vorschläge" — wer daraus „nichts offen" ableitet, liest eine Auskunft, die nicht da ist.
  proposals?: KoProposal[];
  attachments?: KoAttachment[];
  sources?: KoSource[];
  // Demodaten-Merker (Seed) — für DEMO-Badge und Komplett-Entfernung.
  demoSeed?: boolean;
  // WP-SUBMIT-ASYNC (Pedis R3): Status der Hintergrund-KI-Prüfung nach dem Einreichen (additiv;
  // Altbestand ohne Feld = kein Prüf-Job, nichts anzuzeigen).
  aiCheck?: {
    status: "pending" | "done" | "failed";
    requestedAt: string;
    finishedAt?: string;
    fallbackReason?: string;
    // AUFTRAG-mega28 A2 (Pedi 26.07.): wie weit der Prüf-Lauf REICHTE. Seit mega28 deckeln beide
    // Erkennungswege ihre Kandidatenmenge — ohne diese Zahlen wäre „geprüft" eine Behauptung, die
    // der Lauf nicht deckt, und ein leeres Ergebnis läse sich als „konfliktfrei". Additiv:
    // Altbestand ohne Feld sagt nichts über die Abdeckung, und die Anzeige behauptet dann nichts.
    coverage?: AiCheckCoverage;
    // AUFNAHME 20260922 · Prüfbasis-Aktualität: vom Server aus der GESPEICHERTEN Basisbindung
    // abgeleitet (services/knowledge-object/src/pruefbasis.ts). true = der abgeschlossene Nachweis
    // gilt für einen früheren Stand von Inhalt, Quellen, Einordnung oder Vertraulichkeit — er ist
    // nicht aktuell, gleich was Status und Abdeckung sagen.
    ueberholt?: boolean;
    // PRÜFSTATUS-ANZEIGE (R-0208) · NUR LESEFASSUNG DES PRÜFBRETTS, nie gespeichert. `laeuft`
    // (nur bei pending): der Worker bearbeitet den Job gerade — sonst ist er bloß ausstehend.
    // `konfliktGefunden` (nur bei done): zu DIESEM Objekt als Subjekt steht ein offener, automatisch
    // erkannter Konflikt, dessen Gegenseite der Leser sehen darf. Fehlt das Feld, ist es nicht
    // erhoben — es heißt dann weder „kein Konflikt" noch „läuft nicht".
    laeuft?: boolean;
    konfliktGefunden?: boolean;
  };
  // R-1107 (Aufnahme gesamt-dublettenvergleich): Spiegel von `services/knowledge-object/src/
  // types.ts` — gesetzt, wenn dieser Artikel über den Zusammenführen-Assistenten in einem
  // Führungsartikel aufgegangen ist. Er bleibt lesbar; das Feld nennt den verbleibenden Artikel.
  mergedInto?: { koId: string; version: number; overlapId: string; at: string; by: string };
}

// ================================================================================================
// JOB 3027 · STATION 4 — DER LESEVERTRAG DER PRÜFBRETT-ZEILE.
// ================================================================================================
//
// Spiegel von `services/validation/src/board-herkunft.ts:96-99` (`BoardHerkunft`) und
// `services/knowledge-object/src/confidentiality.ts:87-93` (`ConfidentialityDisclosure`) — dieselbe
// Denkweise wie bei `EigenerBefund` oben: die Oberfläche importiert keine Services, sie schreibt den
// Vertrag ab und benennt seine Grenze.
//
// WARUM EIN EIGENER TYP UND NICHT VIER FELDER AM `KnowledgeObject`: die vier Felder stehen NUR an
// dieser einen Route. `GET /kos`, die Suche und der Detailabruf liefern sie so nicht; ein
// `KnowledgeObject`, das sie überall verspräche, wäre eine Unwahrheit, die der Compiler dann auch
// noch bestätigt.
//
// WARUM `confidentiality: Confidentiality | null` UND NICHT `?: Confidentiality`: `null` ist hier
// eine AUSSAGE („niemand hat hier je eingestuft") und kein fehlender Wert. Der Unterschied ist der
// ganze Punkt dieser Route — die Begründung steht am Server ausgeschrieben (board-herkunft.ts:5-18).
// `ConfidentialityProvenance` selbst steht oben bei `Confidentiality` (JOB 3034) — ein Wort, eine
// Definition, hier nur verwendet.

/** Der Erfassungsweg — dieselbe Wertemenge wie am Wissensobjekt, nur ohne das „fehlt". */
export type KoOrigin = NonNullable<KnowledgeObject["origin"]>;

/** Eine Quelle in der Übersichtsform: Kennung, Bezeichnung, Art — mehr nicht (board-herkunft.ts:82-86). */
export interface BoardQuellenhinweis {
  id: string;
  label: string;
  kind: KoSource["kind"];
}

/**
 * DER DRAHTVERTRAG: die vier Felder genau so, wie `GET /api/validation/board` sie sendet — mit
 * `null` als AUSSAGE und nicht als fehlendem Wert. Wer Stufe oder Herkunft dieser Route liest, liest
 * sie über diese Form (`lib/boardAuskunft.ts`), und die trennt `null` und „Feld fehlt" ausdrücklich.
 */
export interface ValidationBoardAuskunft {
  confidentiality: Confidentiality | null;
  confidentialityProvenance: ConfidentialityProvenance;
  origin: KoOrigin | null;
  originSources: BoardQuellenhinweis[];
}

/**
 * Eine Zeile des Prüfbretts: das volle Wissensobjekt, aber mit den VIER Feldern in genau der Form,
 * in der die Route sie sendet. `Omit` und nicht `extends`, weil `confidentiality` und `origin` hier
 * PFLICHT sind und `null` tragen dürfen — am Wissensobjekt sind sie optional.
 *
 * JOB 3027 R2 (BEN-Korrekturpflicht 2): In Runde 1 stand hier nur `Pick<…, "…Provenance" |
 * "originSources">`, damit `Start.tsx:199` und `MyTasks.tsx:130` — beide lesen dieselbe Abfrage und
 * reichen ihre Zeilen an `KnowledgeObject`-Parameter weiter — nicht rot werden. Damit log der Typ,
 * der unmittelbar in `api.get<…>` steht, über die Wirklichkeit. Der Zielkonflikt ist jetzt an der
 * RICHTIGEN Stelle aufgelöst: `KnowledgeObject.confidentiality`/`origin` erlauben `null` (Begründung
 * dort), und diese Zeile ist damit weiterhin ein gültiges `KnowledgeObject` — ohne dass eine Datei
 * ausserhalb der Zielpfade angefasst werden musste. Die Compile-Zeit-Gleichheit gegen den
 * Serververtrag hält `tests/pruefseite/board-vertrag.test.tsx` fest.
 */
export type ValidationBoardKo = Omit<KnowledgeObject, "confidentiality" | "origin"> &
  ValidationBoardAuskunft;

// FUNKE F1 (nacht24 Paket 6): „Meine Wirkung" — persönliche Zähler (Spiegel von
// services/app/src/impact.ts, nur Zahlen über EIGENE Beiträge; cited zählt ehrlich nur die
// FÜHRENDE Antwort-Quelle, weil das ask.query-Audit nur sie trägt).
export interface MyImpact {
  contributions: number;
  validated: number;
  cited: number;
  helpfulReceived: number;
}

export type Verdict = "up" | "warn" | "down";

export interface AssignmentSummary {
  userId: string;
  open: number;
  done: number;
}

// R-0265: ein Prüfer-Vorschlag (services/validation/src/pruefer-vorschlag.ts). Nur die tragenden
// Gründe, in fester Reihenfolge; die Punktzahl ordnet, sie wird nicht angezeigt.
export type ReviewerSuggestionReason = "autorschaft" | "pruefungen" | "netznaehe" | "schnell";
export interface ReviewerSuggestion {
  userId: string;
  punkte: number;
  gruende: ReviewerSuggestionReason[];
  /** R-1655: Median der Prüfdauer zum Thema in Stunden, nur wenn die Person dazu geprüft hat. */
  medianStunden?: number;
}

// R-1655: Messgrundlage je Zuweisungsweg (`GET /api/validation/pruefdauer`).
export interface PruefdauerJeWeg {
  erledigt: number;
  offen: number;
  medianStunden: number | null;
}
export type ZuweisungsWeg = "automatisch" | "manuell" | "einreichen";
export type PruefdauerAuswertung = Record<ZuweisungsWeg, PruefdauerJeWeg>;

// SCRUM-395: Validierungs-Einstellungen (Standard-Prüferanzahl für neue Einreichungen).
export interface ValidationSettings {
  defaultNeededValidations: number;
}

// SCRUM-421: einstellbare Upload-Grenzen (Admin) — Anzahl + Größe je Anhang.
export interface UploadLimits {
  maxAttachments: number;
  maxAttachmentBytes: number;
}

// AUFTRAG-mega14 Block A: Bericht der Integritätsprüfung (GET /api/audit/verify). Spiegelt
// `ChainInspection` aus services/audit/src/chain.ts — die Oberfläche muss die URSACHE einer
// Abweichung kennen, sonst kann sie nur raten. Siehe lib/auditVerifyState.ts.
export type ChainDeviationKind = "linkage" | "serialisation" | "unresolved" | "unchecked";

export interface AuditVerifyReport {
  ok: boolean;
  count: number;
  linkageBreaks: number;
  payloadDeviations: number;
  serialisationDeviations: number;
  unresolvedDeviations: number;
  uncheckedDeviations: number;
  firstDeviation?: { seq: number; at: string; action: string; kind: ChainDeviationKind };
  /**
   * produkt:20261009:admin-audit-verstaendlich: Zeitpunkt der Prüfung (ISO, vom Server). Ohne ihn
   * gilt ein Ergebnis an der Oberfläche nicht als Nachweis (`lib/auditVerifyState.ts`).
   */
  checkedAt?: string;
}

// Aufnahme gesamt-auditprotokoll (R-0613): Export der Kette (GET /api/audit/export). Spiegelt
// `AuditChainExport` aus services/audit/src/service.ts. `head` ist der Wert zum Ablegen außerhalb.
export interface AuditChainExport {
  format: "klarwerk-audit-export";
  formatVersion: 1;
  exportedAt: string;
  count: number;
  head: { seq: number; hash: string } | null;
  inspection: AuditVerifyReport;
  entries: AuditEntry[];
  /** produkt:20261009:admin-audit-verstaendlich: Anzahl der für den Exportierenden geschwärzten Einträge. */
  geschwaerzt?: number;
}

// SCRUM-422: Papierkorb-Zeile (Admin) — nur Metadaten.
export interface TrashedKo {
  id: string;
  title: string;
  category: string;
  deletedAt: string;
  deletedBy: string;
  expiresAt: string;
}

export type ConflictType = "truth" | "experience" | "context" | "temporal" | "role";
export type ConflictStatus = "offen" | "eskaliert" | "zweitmeinung" | "geloest";
// R-0252: die Art der nötigen Arbeit (Regel/Sache/Version) — Spiegel von services/conflicts/src/types.ts.
export type ConflictWorkKind = "regel" | "sache" | "version";
// R-0263: Vorrang zwischen den zwei Punkten einer Entscheidung — Spiegel von services/conflicts.
export type VorrangArt = "ueberstimmt" | "schraenkt_ein";
export interface VorrangWahl {
  art: VorrangArt;
  /** Kennung der Seite, die gilt (bei `schraenkt_ein`: die speziellere). */
  gilt: string;
  geltungsbereich?: string;
}
export interface KonfliktVorrang {
  art: VorrangArt;
  vorrangKo: string;
  nachrangKo: string;
  geltungsbereich: string | null;
}
/** Eine Zeile von `GET /api/conflicts/vorrang/:id` — der Vorrang am einzelnen Punkt. */
export interface VorrangAmPunkt extends KonfliktVorrang {
  konfliktId: string;
  entschiedenVon: string | null;
  /** Gesetzt, wenn der Geltungsbereich für diesen Betrachter zurückgehalten ist. */
  redacted?: boolean;
}

// Berater-Konzept 04.07. (Stufe 4): Herkunft + Erkennungs-Metadaten eines automatisch erkannten
// Konflikts — macht den Fund am Board erklärbar (Sicherheit, Begründung, wörtliche Zitate).
export type ConflictOrigin = "manual" | "auto";
// SCRUM-492: strukturierte Kollisionsfelder (Board-Kacheln). streitwertWoertlich = der Streitwert
// kommt wörtlich aus dem zugehörigen Belegzitat → die UI darf ihn als belegt kennzeichnen.
export interface KollisionSeite {
  kernaussage: string;
  streitwert: string;
  streitwertWoertlich: boolean;
}
export interface Kollision {
  streitpunkt: string;
  seiteA: KollisionSeite;
  seiteB: KollisionSeite;
}

export interface ConflictDetector {
  trigger: "validation" | "ask" | "background";
  method: "model" | "deterministic";
  modelLabel?: string;
  promptVersion?: string;
  confidence?: number;
  rationale?: string;
  quotes?: { a: string; b: string };
  // SCRUM-492: optionale strukturierte Gegenüberstellung für die Kollisions-Kacheln.
  kollision?: Kollision;
  // R-0263: Klaras Vorschlag Widerspruch/Präzisierung — Spiegel von services/conflicts (`spezieller`
  // ist die Kennung des engeren Punkts). Ein Vorschlag, keine Entscheidung.
  vorschlag?: {
    art: "widerspruch" | "praezisierung";
    spezieller?: string;
    geltungsbereich?: string;
  };
}

export interface ConflictReviewRequired {
  seite: "a" | "b";
  koId: string;
  art: "quelle_hinzugefuegt" | "quelle_entfernt";
  sourceIds: string[];
  koVersion: number | null;
  by: string;
  at: string;
}

export interface Conflict {
  id: string;
  koA: string;
  koB: string;
  type: ConflictType;
  // R-0252: gewählt (manuell) oder von der Prüfung eingeordnet (auto). Fehlt = nicht bestimmt.
  arbeitsart?: ConflictWorkKind;
  // R-0263: an entschiedenen Konflikten der festgelegte Vorrang.
  vorrang?: KonfliktVorrang;
  description: string;
  status: ConflictStatus;
  secondOpinion: string | null;
  decidedBy: string | null;
  decision: string | null;
  origin?: ConflictOrigin;
  detector?: ConflictDetector;
  // mega26 Block B: wer den Konflikt behauptet hat. Nur im manuellen Zweig gesetzt — der
  // automatische weist sich über origin/detector aus. Altbestand ohne das Feld bleibt gültig.
  createdBy?: string;
  createdAt: string;
  // R-1662: Spiegel von `services/conflicts/src/types.ts` — warum ein gelöster Konflikt endete. Für
  // den Lösungsweg zählen nur „decided" und „dismissed"; fehlt das Feld, ist der Grund unbekannt.
  resolutionReason?:
    | "decided"
    | "dismissed"
    | "participant_deleted"
    | "edited_no_conflict"
    | "withdrawn"
    | "superseded";
  neupruefung?: ConflictReviewRequired[];
  // Die Feldredaktion des Servers (`redigiereKonflikt`): Inhalt zurückgehalten, Struktur bleibt.
  redacted?: true;
}

/** R-1662: eine Zeile von `GET /api/lifecycle/revalidiert` — eine frühere Bestätigung „stimmt
 *  noch" (Beleg `ko.revalidated`). Spiegel von `services/app/src/routes/lifecycle-routes.ts`. */
export interface RevalidierungBestaetigt {
  koId: string;
  am: string;
  version: number | null;
}

/** produkt:20261010:aenderungsfolgen-sichtbar: ein Anlass eines offenen Falls (ohne meldende Person). */
export interface FolgepruefungsAnlass {
  // ADMIN-10: „rueckmeldung" — aus einer belegten Rückmeldung übernommene Prüfung.
  grund: "anlage" | "nachbar" | "bibliothek" | "rueckmeldung" | "konflikt";
  am: string;
  assetRef: string | null;
  kopplungBesteht: boolean | null;
  aenderung: string | null;
  /** Nur, wenn der Betrachter den auslösenden Eintrag sehen darf. */
  ausloeser: { koId: string; title: string; version: number | null } | null;
  koVersion: number | null;
}

/** Eine Zeile von `GET /api/lifecycle/folgepruefung`. Spiegel von `lifecycle-routes.ts`. */
export interface FolgepruefungsFall {
  koId: string;
  title: string;
  status: string;
  version: number;
  /** An diesen Stand bindet sich „Noch gültig" (`revalidate` mit `stand`). */
  stand: number;
  seit: string | null;
  zustaendig: {
    id: string;
    name: string | null;
    vorhanden: boolean;
    art: "owner" | "author-fallback";
  };
  anlaesse: FolgepruefungsAnlass[];
}

// Berater-Konzept Duplikate 04.07. (Stufe D4): Überschneidungs-/Duplikat-Eintrag fürs Board.
// Spiegelt die öffentliche Form des conflicts-Moduls (OverlapEntry) — schlanker Lebenszyklus als
// Konflikte: es geht um Redaktion (Zusammenführen), nicht um Wahrheit.
export type OverlapRelation =
  | "identisch"
  | "a_enthaelt_b"
  | "b_enthaelt_a"
  | "teilweise"
  | "verwandt";
export type OverlapRecommendation =
  | "zusammenfuehren"
  | "zusammenfuehren_pruefen"
  | "getrennt_lassen"
  | "verwandt_verlinken";
export type OverlapStatus = "offen" | "in_bearbeitung" | "geschlossen";
export type OverlapOrigin = "auto" | "manual";
export type OverlapResolutionReason =
  | "merged"
  | "kept_separate"
  | "linked_related"
  | "dismissed"
  | "participant_deleted"
  | "superseded";

export interface OverlapAspect {
  beschreibung: string;
  zitatA: string;
  zitatB: string;
}

export interface OverlapDetector {
  trigger: "validation" | "background" | "capture_hint" | "manual";
  method: "model" | "deterministic";
  modelLabel?: string;
  promptVersion?: string;
  lexicalScore: number; // 0..1 deterministische Textdeckung (immer gesetzt)
  // Modell-Sicherheit (nur method="model"). SCRUM-486 E: optional — fehlt sie, ist es KEIN „KI-Fund";
  // die Anzeige führt dann konsistent über die Textdeckung (siehe overlapDetectorInfo.isModelFinding).
  confidence?: number;
  rationale?: string;
  // R-0194: Herkunft des Kandidaten (Spiegel von services/conflicts OverlapDetector).
  candidateSources?: CandidateSource[];
  checksumSimilarity?: number;
}

export type CandidateSource = "metadaten" | "text" | "pruefsumme" | "abschnitt";

export interface OverlapResolution {
  reason: OverlapResolutionReason;
  by: string | null;
  note: string | null;
  at: string;
  // R-1107: nur bei `merged` — der verbleibende Führungsartikel und seine neue Fassung.
  mergedIntoKoId?: string;
  mergedVersion?: number;
}

// R-1107 / R-0201 (Aufnahme gesamt-dublettenvergleich): der Drahtvertrag von
// `POST /api/duplicates/:id/merge` — Spiegel von `services/app/src/dubletten-zusammenfuehrung.ts`.
export type ZusammenfuehrungsSeite = "fuehrend" | "aufgehend";

export interface ZusammenfuehrungsAuftrag {
  fuehrend: { id: string; version: number };
  aufgehend: { id: string; version: number };
  titel: ZusammenfuehrungsSeite;
  kernaussage: ZusammenfuehrungsSeite;
  bedingungen: string[];
  massnahmen: string[];
  quellen: string[];
  bestaetigt: true;
  vermerk?: string;
  operationId?: string;
}

export interface ZusammenfuehrungsErgebnis {
  befund: OverlapEntry;
  fuehrend: { id: string; version: number; status: KoStatus };
  aufgehend: { id: string; mergedInto?: KnowledgeObject["mergedInto"] };
}

export interface OverlapEntry {
  id: string;
  koA: string;
  koB: string;
  relation: OverlapRelation;
  aspects: OverlapAspect[];
  eigenanteilA: string;
  eigenanteilB: string;
  recommendation: OverlapRecommendation;
  status: OverlapStatus;
  pairKey: string;
  origin: OverlapOrigin;
  detector?: OverlapDetector;
  resolution?: OverlapResolution;
  createdAt: string;
  closedAt?: string;
}

// Pedi 04.07.: einstellbare Anzeige-Schwelle der Duplikat-Erkennung (Admin). minConfidence 0..1 —
// ab welcher KI-Wahrscheinlichkeit ein vermutliches Duplikat angezeigt wird.
export interface OverlapSettings {
  minConfidence: number;
}

export type GapPriority = "hoch" | "mittel" | "niedrig";

export interface Gap {
  id: string;
  question: string;
  status: "offen" | "geschlossen";
  assignee: string | null;
  priority: GapPriority;
  createdAt: string;
  // FUNKE-FIX2 P0 (bens Blocker Gap-Freitext): true → der Server hat den Fragetext für DIESEN
  // Betrachter zurückgehalten (question ist dann ""); die UI zeigt eine Neutralbezeichnung statt
  // Freitext. Volltext bekommen nur Ersteller/Assignee/Detail-Rolle.
  redacted?: boolean;
  // JOB 1111 / D-032: wie oft dieselbe Frage zu DIESER offenen Lücke geführt hat. Der
  // Ehrlichkeitszusatz gegen den Verlust beim Zusammenführen — fünf Dubletten sagen „diese Frage
  // kam fünfmal", und ohne diese Zahl wäre das Signal beim Aufräumen weg. Bewusst AUCH in der
  // redigierten Sicht sinnvoll: eine Häufigkeit ist kein Fragetext und verrät nichts über den
  // Inhalt. Fehlt bei Altbeständen und bei einmal gefragten Lücken; die Liste zeigt dann NICHTS,
  // statt eine nie gezählte Häufigkeit zu behaupten.
  askCount?: number;
  // GAP-SPRACHHERKUNFT: Sprache, in der die Lücke entstand — der Titel behält die Sprache seiner
  // Quelle (Word-Add-in, markierter Dokumenttext). Die Liste hängt daraus ein Etikett an, statt
  // einen fremdsprachigen Eintrag wie einen Fehler aussehen zu lassen (siehe lib/gapLocaleTag).
  // Fehlt bei Altbeständen; dann wird kein Etikett gezeigt.
  locale?: "de" | "en" | "nl";
  // R-0291: welcher Beleg für eine tragfähige Antwort fehlen würde (Server:
  // services/ask/src/gap-belegbedarf.ts). Nur in der berechtigten Sicht; fehlt bei redigierten
  // Lücken und beim Altbestand — dann zeigt die Liste „unbestimmt" statt eines erfundenen Bedarfs.
  belegbedarf?: GapBelegbedarf[];
  // produkt:20261010:wissenskreislauf-schliessen (Spiegel von `GapView`): wie eine geschlossene
  // Lücke geschlossen wurde — fachlich gelöst oder administrativ zurückgenommen. Fehlt bei offenen
  // Lücken und beim Altbestand.
  abschlussArt?: "fachlich" | "administrativ" | "zurueckgewiesen";
  // produkt:20261010:antwort-beanstandung-korrektur: die Lücke ist eine beanstandete Antwortaussage
  // (der Fragetext ist dann eine Neutralbezeichnung; die Aussage steht nur im Vorgang).
  beanstandung?: true;
  // Nur in der berechtigten Sicht: eine Rückfrage an die Fragenden ist offen.
  rueckfrageOffen?: true;
  // Nur in der berechtigten Sicht: der Betrachter hat diese Frage selbst gestellt.
  eigeneFrage?: true;
}

export type GapBelegbedarf = "wissensobjekt" | "freigabe" | "stufe" | "volltext" | "unbestimmt";

// ================================================================================================
// produkt:20261010:wissenskreislauf-schliessen — DER GEMEINSAME VORGANG EINER WISSENSLÜCKE.
// ================================================================================================
// Spiegel von `GapVorgangSicht` (services/ask/src/gap-vorgang.ts) — eigenständig getippt wie der
// Rest dieser Datei; apps/web importiert nicht über die Modulgrenze nach services.
export type GapVorgangsphase =
  | "ohne_zustaendigkeit"
  | "zustaendigkeit_nicht_verfuegbar"
  | "rueckfrage_offen"
  | "in_bearbeitung"
  | "in_fachpruefung"
  | "bereit_zum_abschluss"
  | "geloest"
  | "zurueckgenommen"
  | "zurueckgewiesen"
  | "geschlossen_ohne_nachweis";

export type GapVorgangsrolle = "fragend" | "zustaendig" | "verwaltend";

export type GapNaechsterSchritt =
  | "zustaendigkeit_uebergeben"
  | "zustaendigkeit_zuordnen"
  | "neu_zuordnen"
  | "rueckfrage_beantworten"
  | "antwort_auf_rueckfrage_abwarten"
  | "antwortentwurf_erfassen"
  | "fachpruefung_abwarten"
  | "fachlich_abschliessen"
  | "bearbeitung_abwarten"
  | "ergebnis_lesen"
  | "erneut_fragen"
  | "begruendung_lesen"
  | "keiner";

export type NutzbarkeitsGrund =
  | "nicht_vorhanden"
  | "kein_zugriff"
  | "nicht_freigegeben"
  | "bewertungen_fehlen"
  | "negative_bewertung"
  | "abgelaufen"
  | "quarantaene"
  | "pruefstand_unbekannt";

export type GapRuecknahmeGrund =
  | "dublette"
  | "nicht_beantwortbar"
  | "ausser_zustaendigkeit"
  | "zurueckgezogen";

export interface GapVorgangEintrag {
  koId: string;
  titel: string;
  koVersion: number;
  status: "offen" | "validiert";
  eigentuemer: string;
  sichtbarkeit: string;
  spaceGebunden: boolean;
  quellen: number;
  nutzbarkeit: {
    nutzbar: boolean;
    gruende: NutzbarkeitsGrund[];
    koVersion: number | null;
    benoetigt: number | null;
    gruen: number | null;
    rot: number | null;
  };
}

export interface GapVorgang {
  id: string;
  question: string;
  status: "offen" | "geschlossen";
  phase: GapVorgangsphase;
  rollen: GapVorgangsrolle[];
  naechsterSchritt: GapNaechsterSchritt;
  zustaendig: { id: string; verfuegbar: boolean | null } | null;
  fragende: number;
  askCount: number | null;
  zuordnungen: { an: string; art: "zuordnung" | "uebergabe" | "neuzuordnung"; at: string }[];
  rueckfragen: {
    id: string;
    frage: string;
    at: string;
    antwort?: string;
    beantwortetAm?: string;
    vonMirBeantwortet?: boolean;
    // Nur für die zuständige Person bei einer Beanstandung: die angefragte Meldung.
    meldungId?: string;
  }[];
  entwurf: GapVorgangEintrag | { zugaenglich: false } | null;
  ergebnis: GapVorgangEintrag | { zugaenglich: false } | null;
  abschluss:
    | { art: "fachlich"; at: string; koVersion: number }
    | { art: "administrativ"; at: string; grund: GapRuecknahmeGrund }
    | {
        art: "zurueckgewiesen";
        at: string;
        begruendung: string;
        koId: string | null;
        koVersion: number | null;
      }
    | null;
  // produkt:20261010:antwort-beanstandung-korrektur (Spiegel von `BeanstandungSicht`).
  beanstandung?: GapBeanstandungSicht;
}

export interface GapBeanstandungSicht {
  koId: string | null;
  quelleZugaenglich: boolean;
  quelleFehlt: boolean;
  fassungenDamals: number[];
  aussage: string;
  aussageZurueckgehalten: boolean;
  meldungen: number;
  eigeneMeldungen: {
    meldungId: string;
    at: string;
    answerId: string | null;
    aussageId: string;
    koVersion: number | null;
    fundstelleId: string | null;
    quelleFehlt: boolean;
    begruendung: string;
  }[];
  begruendungen: { meldungId: string; at: string; text: string }[];
}

// R-0773: eine eigene Suche ohne Treffer (`GET /api/library/nulltreffer`, nur die eigene Liste).
export interface NulltrefferSuche {
  begriff: string;
  anzahl: number;
  zuletzt: string;
  // Die Filter der Suche (type/status/category/tag → Wert); leer = ohne Eingrenzung gesucht.
  eingrenzung?: Record<string, string>;
}

// FUNKE-FIX2 P0 (bens Erforderlich 1): rein aggregierte Zähler der offenen Wissenslücken — KEIN
// Fragetext. Die Startseite nutzt AUSSCHLIESSLICH diese Zahlen (GET /api/gaps/summary).
export interface GapSummary {
  open: number;
  byPriority: Record<GapPriority, number>;
}

// BILDSCHIRMABLÄUFE — zeichengleicher Spiegel von `DraftAblauf` (`services/capture/src/ablauf.ts`).
// `art: "import"`: die Aufzeichnung entstand AUSSERHALB Klarwerks und wurde als Datei übernommen.
export interface AblaufQuelle {
  art: "import";
  format: string;
  werkzeug: string;
  datei?: string;
  aufgezeichnetAm?: string;
  anwendung?: string;
  /** Übernahmeschlüssel (`lib/ablaufImport.ts`, `uebernahmeSchluessel`). */
  schluessel?: string;
}

export interface AblaufSchritt {
  id: string;
  text: string;
  bild?: string;
}

export interface Ablauf {
  quelle: AblaufQuelle;
  schritte: AblaufSchritt[];
}

export interface DraftPayload {
  title?: string;
  statement?: string;
  type?: KnowledgeType;
  category?: string;
  // R-0034 / FR-CAP-08: das Fachgebiet beim Erfassen (Spiegel von services/capture/src/types.ts).
  domain?: string;
  // R-0086: Tatsache oder Handlungsanweisung beim Erfassen; leer = nicht angegeben. Am Entwurf
  // bewusst `string` wie im Server-Vertrag (services/capture/src/types.ts): geprüft wird erst beim
  // Einreichen (`KoService.create`); `Capture.tsx` übernimmt beim Laden nur eine bekannte Art.
  aussageart?: string;
  // R-0082: Anlagenliste des Entwurfs (Spiegel von services/capture/src/types.ts).
  assets?: string[];
  // R-1690: Re-Validierungstermin `JJJJ-MM-TT`; leer = keiner.
  revalidierungAm?: string;
  tags?: string[];
  conditions?: string[];
  measures?: string[];
  neededValidations?: number;
  asset?: string | null;
  bodyHtml?: string | null; // KW-STR: WYSIWYG-Body
  // SCRUM-415: Vertraulichkeitsstufe ab Erfassen (Standard „intern").
  confidentiality?: Confidentiality;
  // R-1664/R-2179: die geführten Negativwissen-Angaben überstehen Speichern/Fortsetzen/Einreichen.
  // `null` leert sie ausdrücklich (Merge-Vertrag des Entwurfs, wie `bodyHtml`).
  negativwissen?: NegativwissenAngaben | null;
  // JOB 3034: dieselbe Herkunftsangabe wie am Wissensobjekt, damit ein Entwurf mit DERSELBEN
  // Auskunftsfunktion gelesen werden kann statt mit einer zweiten Regel. EHRLICH GESAGT: heute
  // schickt KEIN Lesepfad sie für Entwürfe mit — solange sie fehlt, wendet
  // `vertraulichkeitsAuskunft` die gespiegelte Serverregel an, und genau das ist der Normalfall.
  confidentialityProvenance?: ConfidentialityProvenance;
  // SCRUM-457 (Pedi 06.07.): wo der Entwurf gespeichert wurde, damit „Fortsetzen" GENAU dort
  // wieder öffnet — statt den Ort aus dem Inhalt zu raten. Alt-Entwürfe ohne Marker: Heuristik.
  // JOB 679 / D2 (K1.2, Weg A): `word_addin` ergänzt — der Wert existiert serverseitig seit
  // JOB 510 R10 (`services/capture/src/types.ts`), fehlte hier aber. Damit war die Herkunft aus
  // Word für den Client nicht einmal benennbar. Jetzt sind beide Seiten zeichengleich.
  origin?: "tell" | "studio" | "expert" | "frontdoor" | "word_addin";
  // ==========================================================================================
  // JOB 512 (R5) — DIE QUELLBILDZAHL MUSS DEN ENTWURF ÜBERLEBEN.
  // ==========================================================================================
  //
  // Die Zahl der Bilder in der QUELLDATEI, erhoben beim Import VOR jedem Budget-/Formatabzug
  // (PPTX: `a:blip`, pptx.ts:565/1103; DOCX: `totalImages`). Ohne sie kann die Entwurfsgalerie
  // einen Bildverlust prinzipiell nicht erkennen: „0 von 0" sieht aus wie ein Dokument, das nie
  // Bilder hatte.
  //
  // WARUM SIE IN DER NUTZLAST STEHT UND NICHT IM ZUSTAND: Der Ganzdokument-Import setzt kein
  // `bodyHtml` im Editor. Er legt den Entwurf an, räumt danach den gesamten Dateizustand
  // (Capture.tsx:1041-1049) und verlinkt auf die Vordertür (`?draft=<id>`). Die Galerie rendert
  // also IMMER an einem geladenen Entwurf — ein Wert im flüchtigen Importzustand käme dort nie an.
  //
  // Fehlt das Feld (getippter Entwurf, Klara, Altbestand), bleibt die Aussage `unbekannt`; es wird
  // dann KEIN Verlust behauptet (lib/bildverlust.ts).
  sourceImageCount?: number;
  // BILDSCHIRMABLÄUFE: die übernommenen Schritte samt Herkunft — Spiegel von
  // `services/capture/src/ablauf.ts`. `null` leert ausdrücklich (Merge-Vertrag des Servers).
  ablauf?: Ablauf | null;
  // AUFTRAG-mega4/mega5 Block A (bens Auflage A): „Entwurf speichern" sicherte bisher nur Text + drei
  // Skalar-Metadaten. Der Entwurf trägt jetzt ALLE inhaltlichen, textuell sicherbaren Dirty-Felder —
  // Prüferauswahl, offene/teilweise Quelle, externe Suchanfrage und den Interviewfortschritt — und der
  // Resume stellt sie wieder her. `sourceProvider` benennt die SUCHquelle des Treffers (bens Vorschlag;
  // kein KI-Anbieter). extResults (voller Treffer-Cache) werden nach Pedis Datenminimierungs-Entscheid
  // (mega5 Block C) bewusst NICHT persistiert: die Suchanfrage bleibt, die Treffer lädt der Nutzer nach
  // dem Fortsetzen mit einem Klick neu — kein Retention-Risiko, kleinere Angriffsfläche.
  reviewerIds?: string[];
  // AUFTRAG-mega20 Block D: die wartende Belegstelle trägt jetzt AUCH ihre Bindung an das
  // Originaldokument — den lokalen Schlüssel (`anchorKey`) und die serverseitig vergebene Kennung
  // des gesicherten Originals (`objectId`). Bis mega19 wurden beide beim Speichern abgestreift; der
  // übernommene Text überlebte das Fortsetzen, sein Beleg nicht. Die ausgeschriebene Begründung
  // steht in lib/captureSources.ts.
  pendingSources?: {
    label: string;
    url?: string;
    excerpt?: string;
    sourceProvider?: string;
    anchorKey?: string;
    objectId?: string;
  }[];
  // AUFTRAG-mega20 Block D: die GESICHERTEN ORIGINALE des Entwurfs. Getrennt von den Belegstellen,
  // weil mehrere Belegstellen dasselbe Dokument teilen — Name und Typ gehören genau einmal
  // gespeichert. `key` ist die Brücke zu `pendingSources[].anchorKey`; geprüft wird serverseitig
  // ausschliesslich `objectId`.
  anchorDocuments?: { key: string; objectId: string; name: string; mime: string }[];
  sourceForm?: { label: string; url: string; excerpt: string };
  extQuery?: string;
  // AUFTRAG-mega5 Block A: Interviewfortschritt als reine Textstruktur (keine Modell-Nutzlast) —
  // gegebene Antworten, gerade getippte Antwort, aktuelle Frage, Abschluss-/Quellen-Flag.
  interview?: {
    started: boolean;
    answers: string[];
    answer?: string;
    question?: string;
    done?: boolean;
    demo?: boolean;
    // R-1624: bestätigter Bildbefund eines Foto-Interviews (Klartext); fehlt = normales Interview.
    imageContext?: string;
    // AUFNAHME 20260922 · WISSEN-INTERVIEW: Fragebaum, Lücken-Thema, Abschlussbestätigung.
    tree?: boolean;
    topic?: string;
    confirmed?: boolean;
  };
  // Aufnahme `gesamt-ocr` (FR-CAP-05): die auf Klick erkannten Bildtext-Abschnitte als Kontext
  // des Interviews — auch für strukturierte Entwürfe, die den Rohtext nicht mehr tragen.
  ocrAbschnitte?: { name: string; text: string }[];
  // produkt:20261007:templates-default: Vorlage und Fassung, mit der der Entwurf geschrieben wird,
  // und der gewählte Space (Spiegel von services/capture/src/types.ts). `null` = freie Eingabe.
  vorlage?: { id: string; version: number; spaceId?: string | null } | null;
}

export interface Draft {
  id: string;
  payload: DraftPayload;
  originalAuthor: string;
  lastEditor: string;
  createdAt: string;
  updatedAt: string;
  // AUFTRAG-mega20 Block D: der Server nennt beim Fortsetzen (Einzelabruf UND Liste) ausdrücklich
  // die gesicherten Originale, die er nicht mehr findet. Steht dieses Feld, fehlt der übernommene
  // Body — bewusst und benannt, nicht versehentlich. Es gehört an den ENTWURFS-Umschlag und nicht
  // in die Nutzlast: es beschreibt einen Befund über den Entwurf, nichts, was jemand eingegeben hat.
  anchorsMissing?: string[];
  // Aufnahme entwurf-in-gemeinsamen-pool-geben (R-2099): der Autor hat diesen Entwurf bewusst in den
  // gemeinsamen Pool gegeben. Fehlt das Feld, ist der Entwurf privat (der Standardfall).
  imPool?: true;
  // entscheidung:8b909a1e: NUR in der Antwort auf `POST /api/drafts` mit Vorgangsschlüssel, und nur
  // wenn der Server dabei NICHTS neu angelegt hat — „bestehend" (derselbe Inhalt war schon da) oder
  // „fortgeschrieben" (derselbe Entwurf trägt jetzt den geänderten Inhalt, entscheidung:14ce8681).
  // Fehlt das Feld, war es eine echte Erstspeicherung.
  anlage?: "bestehend" | "fortgeschrieben";
}

export interface BusFactorEntry {
  category: string;
  authorCount: number;
  koCount: number;
  singleSource: boolean;
}

// Consultant-System (Experten-Matching): Thema → beitragende Personen. koCount ist reiner Kontext,
// KEINE Sortier-/Ranggröße (anti-Gamification) — die Reihenfolge kommt alphabetisch vom Backend.
export interface ExpertiseContributor {
  authorId: string;
  koCount: number;
}

export interface ExpertiseEntry {
  category: string;
  contributors: ExpertiseContributor[];
}

// R-1663 / R-2178: passende Ansprechpartner zu einer Wissenslücke, begründet aus Wissensspuren
// (`GET /api/gaps/:id/ansprechpartner`; Server: services/ask/src/ansprechpartner.ts). Jede Zahl ist
// eine gespeicherte Tatsache am Objekt oder an der Lücke — kein Punktwert, keine Rangfolge.
export interface AnsprechpartnerSpuren {
  originalautor: number;
  erfasst: number;
  validiert: number;
  pruefung: number;
  verantwortlich: number;
  aehnlicheLuecken: number;
}
export interface AnsprechpartnerVorschlag {
  personId: string;
  spuren: AnsprechpartnerSpuren;
  objekte: { id: string; title: string }[];
}
export interface AnsprechpartnerAuskunft {
  vorschlaege: AnsprechpartnerVorschlag[];
  grundlage: { objekte: number; aehnlicheLuecken: number };
}

export interface GraphNode {
  id: string;
  title: string;
}
export interface GraphEdge {
  a: string;
  b: string;
  via: string;
}
export interface Graph {
  nodes: GraphNode[];
  edges: GraphEdge[];
  /**
   * R-0711 (Wissensnetz-Export): die Grenzen der Schlagwortkanten, die der Server seit JOB 3022
   * mitsendet (`library-analytics/src/types.ts`, `Graph`). Bis hierhin las der Client sie nicht;
   * der Export schreibt sie in die Datei, damit eine gekürzte Ausgabe nicht wie der ganze Bestand
   * aussieht. OPTIONAL aus demselben Grund wie `kuratierteKanten`: fehlt ein Feld, steht in der
   * Datei keine Aussage dazu — keine erfundene `0` und kein erfundenes „vollständig".
   */
  totalEdges?: number;
  truncated?: boolean;
  edgeLimit?: number;
  excludedTags?: string[];
  /**
   * JOB 4153 (WG-ANZEIGE) — DIE KURATIERTEN KANTEN DERSELBEN ANTWORT, UND WARUM SIE OPTIONAL SIND.
   *
   * Die gesetzten Fachbeziehungen kommen aus DERSELBEN `/api/graph`-Antwort und nicht aus einer
   * Abfrage je Knoten (Vertrag WISSENSGRAPH-INTEGRATION, Nachtrag 2 §3: „mit EINER Mengenabfrage,
   * keine Einzelabfragen je Eintrag aus der UI"). Sie stehen in einer EIGENEN Menge und nicht in
   * `edges`: eine geteilte Schlagwortnähe ist keine verantwortete Fachaussage, und eine gemeinsame
   * Liste wäre genau die Verwechslung, die Vertrag Nr. 6 verbietet.
   *
   * OPTIONAL, weil ein Server ohne die Erweiterung aus JOB 4151 das Feld nicht sendet. Dann
   * zeichnet die Seite wie bisher — und behauptet ausdrücklich NICHT „keine Beziehungen vorhanden"
   * (`Stufe2.tsx`, GraphView). Ein Pflichtfeld hier wäre ein Laufzeitfehler an dieser Stelle.
   */
  kuratierteKanten?: GraphKuratierteKante[];
  /**
   * JOB 4155 RUNDE 3: die Grenze DIESER Menge, lesbar — die Entsprechung von `totalEdges` und
   * `truncated` für die kuratierten Kanten (serverseitig `library-analytics/src/types.ts`).
   *
   * `kuratierteKantenGesamt` zählt NACH dem Sichtbarkeitsschnitt und VOR dem Deckel. Wer die
   * Beziehungen zeichnet, darf ohne diese beiden Felder nicht behaupten, den ganzen Bestand zu
   * zeigen: bis 5.000 Beziehungen stimmt das, darüber nicht mehr.
   *
   * OPTIONAL wie `kuratierteKanten` selbst und aus demselben Grund: ein Server ohne die Erweiterung
   * sendet sie nicht, und ein Pflichtfeld machte daraus hier eine `0`, die niemand gemessen hat.
   */
  kuratierteKantenGesamt?: number;
  kuratierteKantenGekuerzt?: boolean;
}

// ================================================================================================
// JOB 4153 (WG-ANZEIGE) — DER CLIENT-VERTRAG DER KURATIERTEN WISSENSBEZIEHUNGEN.
// ================================================================================================
//
// Die Form ist die des Servers (`services/knowledge-object/src/kanten-types.ts`,
// `kanten-service.ts:149-175`) samt der additiven Felder des verbindlichen API-Vertrags
// (Steuerung, 15.09. 17:30; `jobs/4151/HINWEIS.md`, Abschnitt „Verbindlicher API-Vertrag").
// Sie ist hier NACHGEZEICHNET und nicht importiert — dieselbe Begründung wie bei der Themenkarte
// weiter unten: `apps/web` darf die Modulgrenze von `services/**` nicht überschreiten.
//
// WAS DIESE TYPEN NICHT BEHAUPTEN:
//   · `version` ist eine reine Konfliktnummer (CAS) für Widerruf und Änderung. Sie ist KEINE
//     Inhaltsaussage und wird dem Menschen nie als „geprüft" angeboten (Vertrag Nr. 2, G6).
//   · `beurteilt: null` heißt „der beurteilte Inhaltsstand ist unbekannt" und wird NIE rückwirkend
//     mit der heutigen Fassung aufgefüllt. Genau dafür ist das Feld nullbar und nicht optional.
//   · Ein unsichtbares oder widerrufenes Gegenstück erscheint gar nicht und wird auch nicht
//     gezählt (`total` nach dem Trimm) — die Abwesenheit einer Kante ist keine Existenzauskunft.

/** Die fachliche Beziehungsart. Geschlossen wie serverseitig — eine freie Zeichenkette wäre kein Vertrag. */
export type KantenArt = "gehoert_zu" | "ergaenzt" | "ersetzt" | "widerspricht" | "beispiel_fuer";

/**
 * `gerichtet` behält die Reihenfolge der Endpunkte (A ersetzt B ist nicht B ersetzt A).
 * `ungerichtet` und `symmetrisch` tragen KEINE Richtungsaussage — die Fläche darf für sie keine
 * erfinden (`kanten-types.ts:23-28`).
 */
export type KantenRichtung = "gerichtet" | "ungerichtet" | "symmetrisch";

/**
 * `widerrufen` ist eine Urheberaussage, keine Löschung (`kanten-types.ts:30-36`).
 *
 * JOB 4353 — DIESE ZWEI WERTE SIND SEITHER SICHTBAR, und zwar als Wort an der Beziehung selbst
 * (`WissensbeziehungenBereich.tsx`, `STATUS_WORT`). Daraus folgt eine Grenze, die hier steht,
 * damit sie beim Erweitern des Typs nicht übersehen wird: der Status sagt, ob die BEZIEHUNG gilt —
 * er sagt NICHTS über den Inhalt der beiden Endpunkte. Dafür steht `abweichung` daneben, und ein
 * drittes Wort wie „geprüft" gibt es an dieser Fläche ausdrücklich nicht. Ein neuer Wert hier
 * braucht deshalb dort ein eigenes Wort in allen drei Sprachen; ohne es bricht
 * `Record<Statussprache, Record<KantenStatus, string>>` schon beim Übersetzen — und zwar hier und
 * nicht im Browser eines Menschen, dem sonst ein Rohbezeichner entgegenstünde.
 */
export type KantenStatus = "aktiv" | "widerrufen";

/** Die Rolle des ANGEFRAGTEN Eintrags. Nur bei `gerichtet` gesetzt; sonst gibt es keine Aussage. */
export type KantenRolle = "quelle" | "ziel";

/** Der aufgelöste Gegenendpunkt — nur, was die Fläche zum Anzeigen und Verlinken braucht. */
export interface BeziehungGegenstueck {
  id: string;
  title: string;
  status: KoStatus;
}

/**
 * Die KO-Fassungen, die der Urheber beim Setzen gesehen hat. Fehlen sie, ist der Bezug unbekannt.
 *
 * DIE ZEITPUNKTE SIND NULLBAR, und das ist keine Vorsicht, sondern gemessen (JOB 4151 R6): der
 * Server liest sie aus dem Verlaufseintrag der jeweiligen Fassung (`fassungszeitVon`,
 * `services/knowledge-object/src/kanten-service.ts`) und antwortet `null`, wenn der Verlauf zu
 * dieser Fassungsnummer nichts ausweist — bei Altbestand ohne Verlauf ist das der Normalfall. Ein
 * hilfsweise eingesetztes Datum wäre eine erfundene Tatsache; ein `string` im Typ wäre die
 * Behauptung, es gäbe sie immer, und die Fläche dürfte dann ungeprüft formatieren.
 *
 * Die FassungsNUMMERN sind dagegen immer da — sie stehen am Objekt selbst, nicht im Verlauf.
 */
export interface BeziehungBeurteilt {
  quelleVersion: number;
  zielVersion: number;
  quelleFassungAm: string | null;
  zielFassungAm: string | null;
}

/** Die heutigen Fassungen beider Endpunkte — bei jedem Lesen frisch, nicht gespeichert. */
export interface BeziehungAktuell {
  quelleVersion: number;
  zielVersion: number;
}

/**
 * `geaendert`, sobald eine der heutigen Fassungen von der beurteilten abweicht; `unbekannt`, wenn
 * die beurteilte Fassung fehlt. Die Fläche macht daraus einen sichtbaren Vermerk — niemals ein
 * „aktuell geprüft".
 */
export type BeziehungAbweichung = "unveraendert" | "geaendert" | "unbekannt";

export interface KuratierteKanteAnsicht {
  id: string;
  art: KantenArt;
  richtung: KantenRichtung;
  rolle?: KantenRolle;
  gegenstueck: BeziehungGegenstueck;
  /** Der Mensch, der sie gesetzt hat. Nie ein Automat. */
  urheber: string;
  gesetztAm: string;
  /** Nur in der Antwort des Widerrufs belegt — deshalb optional und nicht geraten. */
  geaendertAm?: string;
  /**
   * WER ZURÜCKGENOMMEN HAT (JOB 4151 R6) — nur zusammen mit `status: "widerrufen"` belegt, sonst
   * `null`/fehlend. `urheber` oben bleibt daneben stehen und ist eine ANDERE Aussage: wer die
   * Beziehung erfunden hat. Eine Fläche, die nur einen der beiden Namen zeigt, nennt den Falschen.
   */
  widerrufenVon?: string | null;
  status: KantenStatus;
  /** Reine CAS-Nummer für Widerruf/Änderung. Keine Inhaltsaussage. */
  version: number;
  herkunft: "kuratiert";
  beurteilt: BeziehungBeurteilt | null;
  aktuell: BeziehungAktuell;
  abweichung: BeziehungAbweichung;
}

/**
 * DIE ANTWORT DES LESEWEGS — und die eine Zusage, die die Oberfläche NICHT erfinden darf.
 *
 * `{ kanten: [], total: 0 }` heisst „KEINE SICHTBARE BEZIEHUNG", nicht „keine Beziehung". Der
 * Server trimmt VOR der Ausgabe und zählt DANACH; es gibt bewusst keinen Schnittzähler und keine
 * Quote, weil beides selbst die Existenzauskunft wäre, die der Trimm verhindert. Eine Fläche, die
 * hier „Keine Beziehungen vorhanden" schreibt, behauptet etwas über den Bestand, das diese Antwort
 * nicht hergibt — richtig ist „keine, die hier angezeigt werden kann".
 *
 * ZUSTANDSMODELL, das die Anzeige zu führen hat (JOB 4151 §9):
 *   · laden       — es gibt noch KEINE Aussage über Beziehungen; kein Zwischenstand reist mit.
 *   · leer        — siehe oben: „keine sichtbare", nicht „keine".
 *   · Fehler      — eigener Zustand. Kein leeres Ergebnis, das wie „nichts da" aussieht.
 *   · alter Stand — `koId` sagt, WORÜBER diese Antwort spricht; ein Ergebnis zu einer anderen
 *                   Kennung ist ein alter Stand und keine Auskunft über den aktuellen Eintrag.
 *   · offline     — keine negative Aussage ohne erfolgreiche frische Datengrundlage.
 */
export interface KuratierteKanten {
  koId: string;
  kanten: KuratierteKanteAnsicht[];
  /** Zählt NACH dem Trimm — es gibt keine zweite Zahl, aus der sich der Trimm errechnen ließe. */
  total: number;
}

/**
 * Der Rumpf von `POST /api/kos/:id/beziehungen`.
 *
 * `beitragSchluessel` ist die im Formular EINMAL erzeugte Kennung dieses Vorgangs: die Wiederholung
 * einer unklar ausgegangenen Übertragung bleibt damit idempotent (G3). `gesehen` trägt die
 * Fassungen, die der Mensch tatsächlich vor sich hatte — weichen sie vom Bestand ab, antwortet der
 * Server `409 stand_veraltet` und setzt NICHTS still.
 */
export interface BeziehungSetzenBody {
  zielId: string;
  art: KantenArt;
  richtung: KantenRichtung;
  beitragSchluessel: string;
  gesehen: BeziehungAktuell;
}

/** Der Rumpf des Widerrufs. `version` ist der Compare-and-Set gegen die gelesene Kante. */
export interface BeziehungWiderrufBody {
  version: number;
}

/**
 * Eine kuratierte Kante, wie `/api/graph` sie MITLIEFERT: nur `aktiv`, unter demselben
 * Sichtbarkeitsfilter und derselben Antwortbegrenzung wie die Knoten. `herkunft` steht an der Kante
 * selbst, damit eine weitergegebene Kante ihre Herkunft nicht verliert.
 */
export interface GraphKuratierteKante {
  a: string;
  b: string;
  art: KantenArt;
  richtung: KantenRichtung;
  status: "aktiv";
  herkunft: "kuratiert";
}

// ================================================================================================
// JOB 2600 · D1 — DIE THEMENKARTE (GET /api/wissensnetz/luecken).
// ================================================================================================
//
// Die Form ist die des Servers (`services/wissensnetz/src/themenkarte.ts`) und wird hier NICHT neu
// erfunden — sie ist nachgezeichnet, damit `apps/web` sie ohne Cross-Modul-Import typisieren kann.
//
// WAS HIER BEWUSST FEHLT: jede globale Menge. Kein Gesamtbestand, keine vollstaendige
// Schlagwortliste, keine Traegerzahl ausserhalb der gezeichneten Knoten. `weitere` traegt NAMEN,
// keine Zaehler. Das ist Codex' Auflage, und sie ist an dieser Grenze pruefbar.
export type Themenfarbe = "belegt" | "freigegeben" | "offen";

export interface Themenknoten {
  thema: string;
  /** Sichtbare Traeger — die Knotengroesse haengt hieran. */
  objekte: number;
  farbe: Themenfarbe;
  /** Zu haeufiges Schlagwort: bleibt Knoten, bekommt aber keine Kanten. */
  ohneKanten: boolean;
}

export interface Themenkante {
  a: string;
  b: string;
  gewicht: number;
}

export interface Themenkarte {
  themen: Themenknoten[];
  kanten: Themenkante[];
  weitere: string[];
  weitereAbgeschnitten: boolean;
  mindesthaeufigkeit: number;
  /**
   * JOB 2600 D7 · Wieviele Paare GEZEICHNETER Themen ein freigegebenes Objekt gemeinsam traegt,
   * ohne dass daraus eine Kante wird, weil mindestens eines der beiden ubiquitaer ist.
   *
   * DAS IST KEINE GLOBALE MENGE, und der Kommentar oben bleibt gueltig: Der Wert zaehlt Paare
   * unter den hoechstens 40 GEZEICHNETEN Knoten. Er nennt keine Objektzahl, kein Thema ausserhalb
   * der Karte und keine Traegerzahl, und er waechst nicht mit unsichtbarem Bestand — die
   * Grundmenge ist beim Erreichen der Rechnung bereits getrimmt.
   *
   * Er wird gebraucht, damit die Legende bei einer leeren Kantenliste die richtige der beiden
   * Ursachen nennen kann. Ohne ihn muesste die Oberflaeche raten, und genau das war der Rotgrund
   * in D5: „kein freigegebenes Wissensobjekt teilt zwei dieser Themen" ist falsch, wenn die Kante
   * nur der Ubiquitaetsregel zum Opfer gefallen ist.
   */
  unterdruecktDurchUbiquitaet: number;
}

export interface ThemenMetrik {
  thema: string;
  objekte: number;
  sichtbareBeitragende: number;
  beitragendeAbgeschnitten: boolean;
  /**
   * JOB 4155 (WG-LUECKEN): sichtbare Objekte dieses Themas MIT mindestens einer sichtbaren
   * kuratierten Beziehung — und ohne.
   *
   * BEIDE OPTIONAL, und das ist der ganze Punkt: der Schlüssel FEHLT, wenn der Server die Zähler
   * nicht erhoben hat (`services/wissensnetz/src/luecken.ts`). Eine `0` an dieser Stelle wäre eine
   * Aussage — „nachgesehen, nichts verknüpft" —, und sie wäre falsch. Die Fläche unterscheidet
   * deshalb „unbekannt" von „0" (`Wissensnetz.tsx`).
   */
  verknuepft?: number;
  unverknuepft?: number;
}

/**
 * JOB 4155: warum die Kantenzähler ausgelassen wurden. Geschlossen wie serverseitig
 * (`services/wissensnetz/src/lesemodell-ports.ts`) — die beiden Gründe verlangen entgegengesetzte
 * Reaktionen und dürfen deshalb nicht in einem `true` verschmelzen:
 *   · `kein-kantenport`  — die Kantenauskunft war nicht verdrahtet (ein Fehler der Verdrahtung),
 *   · `zu-viele-objekte` — die sichtbare Grundmenge lag über dem Abfragedeckel (erwartet).
 */
export type VerknuepfungAusgelassenGrund = "kein-kantenport" | "zu-viele-objekte";

/** Die Antwort von `GET /api/wissensnetz/luecken`. Die Karte fehlt, wenn sie nicht erhoben wurde. */
// JOB 3095 · M5: ein Bild aus dem Bestand, gefunden über seine Unterschrift — mit Herkunft
// (Quelle = Titel des Wissensobjekts, Version, Prüfstand). `thumbnailUrl` ist die Bildquelle selbst
// (`/api/objects/<id>/raw` oder eingebettete data-URL); einen Vorschaudienst gibt es nicht, und
// genau diese Quelle braucht der Editor, um das Bild wieder einzusetzen (Sanitizer-Allowlist).
export interface LibraryImageHit {
  imageId: string;
  koId: string;
  koTitel: string;
  version: number;
  pruefstand: KoStatus;
  // Die Beschreibung (figcaption) — leer, wenn das Bild keine hat; die Karte sagt dann
  // „ohne Beschreibung“, der Rumpf bekommt eine leere Unterschrift, keinen erfundenen Text.
  caption: string;
  // Runde 2: die Benennung (alt-Text bzw. Anhangsname) — `null`, wenn der Bestand keine hat.
  name: string | null;
  // Worüber das Bild gefunden wurde; nie leer.
  gefundenUeber: ("beschreibung" | "name")[];
  thumbnailUrl: string;
}
export interface LibraryImageSearchResponse {
  treffer: LibraryImageHit[];
  // Wann der Server den Bestand gelesen hat — die Datengrundlage jeder Aussage an der Fläche
  // („geprüft <Zeit>“, „Stand von <Zeit>“).
  geprueft: string;
  // true, wenn mehr Treffer da waren als ausgeliefert (Deckel) — die Fläche sagt es.
  gedeckelt: boolean;
}

export interface Sichtmetrik {
  objekteGesamt: number;
  ohneThema: number;
  sichtbareBeitragendeGesamt: number;
  themen: ThemenMetrik[];
  themenkarte?: Themenkarte;
  /**
   * JOB 4155 (WG-LUECKEN): `true`, wenn der Server die Kantenzähler ausgelassen hat.
   *
   * OPTIONAL IM CLIENT-TYP, obwohl serverseitig Pflichtfeld — und das ist keine Abweichung vom
   * Vertrag, sondern die Drahtwirklichkeit: eine Antwort eines Servers OHNE diese Erweiterung
   * trägt das Feld gar nicht. Ein Pflichtfeld hier behauptete `false` („erhoben") für eine Antwort,
   * die nichts dergleichen sagt. Die Fläche liest deshalb drei Fälle, nicht zwei: erhoben ·
   * ausdrücklich ausgelassen · der Server sagt nichts dazu.
   */
  verknuepfungAusgelassen?: boolean;
  /** Der Grund — fehlt ohne Auslassung. Die Fläche zeigt ihn als Satz, nie als Zahl. */
  verknuepfungAusgelassenGrund?: VerknuepfungAusgelassenGrund;
}

// AUFTRAG-mega68: Nachbarschaft EINES Wissensobjekts (GET /api/kos/:id/neighbors) — begrenzt,
// mit dem WARUM je Kante (`via` = geteilte, nicht-ubiquitäre Schlagwörter). `total`/`truncated`
// zählen serverseitig NACH dem Vertraulichkeits-Filter; `excludedTags` weist ehrlich aus, welche
// Schlagwörter des Zentrums wegen Ubiquität (z. B. pilot-demo) keine Kante erzeugen.
export interface NeighborKo {
  id: string;
  title: string;
  status: KoStatus;
  via: string[];
}

export interface Neighborhood {
  center: { id: string; title: string; status: KoStatus };
  neighbors: NeighborKo[];
  total: number;
  truncated: boolean;
  excludedTags: string[];
}

// R-1656 „Du solltest auch wissen…" — Spiegel von `services/app/src/wissensempfehlung.ts`.
export type EmpfehlungsGrund =
  | { art: "mitgelesen"; anzahl: number }
  | { art: "thema"; schlagwoerter: string[] }
  | { art: "konflikt"; stand: "offen" | "entschieden" };

export interface Wissensempfehlung {
  id: string;
  title: string;
  status: KoStatus;
  gruende: EmpfehlungsGrund[];
}

export interface Wissensempfehlungen {
  koId: string;
  empfehlungen: Wissensempfehlung[];
  total: number;
  truncated: boolean;
}

// ==================================================================================================
// JOB 4151 (WG-PERSISTENZ) — DER CLIENT-VERTRAG STEHT WEITER OBEN, UND ZWAR NUR EINMAL.
// ==================================================================================================
//
// HIER STANDEN BIS JOB 4151 R6 DIESELBEN TYPEN EIN ZWEITES MAL. Das ist keine Kleinigkeit gewesen,
// sondern hat das Produkt nicht mehr übersetzen lassen: `KantenArt`, `KantenRichtung` und
// `KantenStatus` waren doppelt deklariert (TS2300), und die beiden `KuratierteKanteAnsicht`
// verschmolzen zu einer Deklaration mit widersprüchlichem `beurteilt` (TS2717).
//
// WIE ES DAZU KAM, ohne dass eine Runde es sah: WG-PERSISTENZ (dieser Job) und WG-ANZEIGE
// (JOB 4153) wurden aus DEMSELBEN verbindlichen API-Vertrag geschnitten und dann nebeneinander
// gebaut. Beide haben ihn pflichtgemäss in dieser Gemeinschaftsdatei nachgezeichnet — jeder für
// sich additiv, jeder für sich grün. Erst der Einbau brachte beide in eine Datei.
//
// WARUM DIE OBEREN GEWINNEN und nicht diese: sie sind in Gebrauch. `hooks.ts` und
// `WissensbeziehungenBereich.tsx` lesen sie, und beide sind ausgeliefert. Die Typen hier hatte
// niemand aufgerufen — sie waren der Vertrag FÜR die Anzeige, und die Anzeige hat sich inzwischen
// ihren eigenen geschrieben. Was an ihnen mehr wusste als die oberen, ist nicht verloren, sondern
// dorthin gewandert: die Nullbarkeit der Fassungszeitpunkte (`BeziehungBeurteilt`), das
// Zustandsmodell an `KuratierteKanten` und der Widerrufs-Urheber an `KuratierteKanteAnsicht`.

export interface Analytics {
  total: number;
  byStatus: Record<string, number>;
  byType: Record<string, number>;
  byCategory: Record<string, number>;
}

export interface AuditEntry {
  seq: number;
  at: string;
  actor: string;
  action: string;
  target: string;
  payload: Record<string, unknown>;
  prevHash: string;
  hash: string;
  /**
   * produkt:20261009:admin-audit-verstaendlich: die Inhaltsfelder, die der Server für diesen
   * Betrachter entfernt hat, weil er das betroffene Objekt nicht (mehr) öffnen darf.
   */
  geschwaerzt?: string[];
}

export interface AuditFilter {
  actor?: string;
  action?: string;
  target?: string;
}

// produkt:20261009:admin-audit-verstaendlich (ADMIN-03): der Seitenweg `GET /api/audit/seite`.
// Spiegelt die Antwort aus services/app/src/routes/audit-routes.ts.
export interface AuditSeitenAnfrage {
  actor?: string;
  action?: string;
  /** Mehrere Aktionen zugleich (ODER) — die Auth-Ansicht nutzt das für alle Kontoereignisse. */
  actions?: readonly string[];
  target?: string;
  /** ISO-Zeitpunkte: `from` einschließlich, `to` ausschließlich. */
  from?: string;
  to?: string;
  before?: number;
  limit?: number;
}

export interface AuditSeite {
  /** Jüngster Eintrag zuerst. */
  entries: AuditEntry[];
  nextBefore: number | null;
  limit: number;
  /** Titel betroffener Objekte — nur solche, die der Betrachter jetzt öffnen darf. */
  objekte: Record<string, { titel: string }>;
  /** Einträge, in denen die Kette Namen zu Kennungen dieser Seite gespeichert hat. */
  namensbelege: Pick<AuditEntry, "seq" | "actor" | "action" | "target" | "payload">[];
}

// FR-LIF-03: Rollenbasierte Lernpfade (Shape spiegelt services/lifecycle).
export interface LearningStep {
  id: string;
  title: string;
}

export interface LearningPath {
  id: string;
  role: string;
  steps: LearningStep[];
}

// FR-ANA-02: Wirkungs-/Impact-Report (Shape spiegelt services/app/src/impact.ts).
export interface ImpactReport {
  validatedTotal: number;
  validatedByWeek: Record<string, number>;
  askTotal: number;
  answeredWithoutGap: number;
  answerRate: number;
  // R-0723/R-0750: Fragen je Woche (Wochenstart Montag). Optional: ein älterer Server liefert sie
  // nicht — dann gibt es keinen Wochenverlauf der Quote, und die Fläche sagt das.
  askByWeek?: Record<string, { asked: number; answeredWithoutGap: number }>;
  // R-0750: validierte Objekte ohne belegten Prüfzeitpunkt — in keiner Woche gezählt. Optional wie
  // `askByWeek` (älterer Server).
  validatedUnknownWeek?: number;
}

export interface PublicUser {
  id: string;
  name: string;
  email: string;
  role: Role;
  approved: boolean;
  createdAt: string;
  // JOB 4021 (ERSTEINRICHTUNG-GAST T2): DER ABLAUF DES ZUGANGS — er kam schon immer mit.
  //
  // Der Server führt das Feld am Konto (`services/auth/src/types.ts:51`) und gibt es über
  // `PublicUser` (`services/auth/src/types.ts:60`) mit JEDER Nutzerantwort heraus, auch über
  // `GET /api/users` (`services/auth/src/routes.ts:623-629`). Dieser Typ kannte es nicht — der
  // Client warf es damit schon vor der Oberfläche weg, und die Kontenverwaltung konnte nicht
  // einmal ANZEIGEN, bis wann ein Zugang gilt.
  //
  // OPTIONAL, und das ist keine Bequemlichkeit: „kein Ablauf" ist der gültige NORMALZUSTAND jedes
  // regulären Kontos (`services/auth/src/types.ts:42-45`). Das fehlende Feld bedeutet
  // „unbefristet" — es ist keine fehlende Auskunft, sondern eine.
  accessExpiresAt?: string;
  // Aufnahme gesamt-peer-validierung (Antwort 18): die am Konto vergebene fachliche
  // Weisungsbefugnis mit Zuständigkeitsbereichen (`*` = ganzes Unternehmen). Fehlt das Feld, hat
  // das Konto keine — unabhängig von seiner Rolle. Seit der Integration (gesamt-wissen-herkunft,
  // Nacharbeit 12) die EINE Befugnis auch für die Weisung mit punktweiser Entscheidung.
  weisungsbefugnis?: Weisungsbefugnis;
}

// SCRUM-116/108: Import-/Source-Review-Kandidaten (JSON-Re-Import).
export interface ImportItemInput {
  title: string;
  statement: string;
  type: KnowledgeType;
  category: string;
  author?: string;
  // UX-20b-R: die ursprüngliche Urheberschaft eines schon einmal exportierten Wissensobjekts. Der
  // Server liest sie in `quellautorVon` (services/library-analytics/src/service.ts) und gibt ihm
  // beim Anlegen Vorrang vor `author`; ohne dieses Feld wurde der Reviewer der Quelle zum Wissensträger.
  originalAuthor?: string;
  tags?: string[];
  // JOB 4293: DER DOKUMENTTEXT, den der Server seit jeher kann und dieser Typ nicht kannte.
  //
  // `services/library-analytics/src/types.ts` führt `bodyHtml` am `ImportItem` des Servers, der
  // Kandidatenweg legt ihn ab und gibt ihn unverändert wieder heraus
  // (`tests/library/job2703-datenweg-review-queue-mounted.test.tsx`, G2/G3). Hier fehlte er — und
  // damit warf schon der Client weg, was in der gewählten Datei stand. `importTextVolltext.ts:12-20`
  // hat genau das als benannten Folgeauftrag stehen lassen; er ist dieser.
  //
  // OPTIONAL, und das ist kein Nachlassen: ein Eintrag OHNE Volltext ist der gültige Normalfall
  // (JSON-Mindestvorlage, Snapshot-Import ohne `fetchItem`). Fehlt das Feld, fehlt der Volltext —
  // er wird NIE aus `statement` nachgebildet (`statement` ist seit JOB 2703 der Anriss, nicht der
  // Text). Rein additiv; kein bestehender Aufrufer muss etwas mitgeben.
  bodyHtml?: string;
  // R-0139 / R-0169 (Nacharbeit 2, bens F1): DIE QUELLANGABEN EINER EINGEREICHTEN DATEI. Der Server
  // führt dieselben Felder am `ImportItem` (services/library-analytics/src/types.ts) und legt daraus
  // Herkunfts-Anker und Quellrevision an; fiel das hier weg, ging die Herkunft schon im Browser
  // verloren. Alle optional — fehlen sie, fehlt die Herkunft ehrlich.
  provider?: string;
  externalId?: string;
  sourceVersion?: number;
  url?: string;
  // R-0169 (Nacharbeit 5): die von Klarwerk vergebene INTERNE Dokumentkennung — die nächste
  // Fassung derselben Dokumentakte. Getrennt von `externalId` (Kennung im Quellsystem).
  dokumentId?: string;
  // Aufnahme 20260922 · import-gesamtvertrag (R-0179): die Vertraulichkeit, die der Server am
  // `ImportItem` führt (SCRUM-509/515: Erzeuger ist ein Quell-Governance-Signal, an der Ingest-Grenze
  // `sanitizeImportConfidentiality`). Der Kandidatenweg gibt sie unverändert heraus; hier fehlte sie,
  // und damit konnte die Befundübersicht schützenswertes Wissen nicht zählen. FEHLT das Feld, gilt
  // beim Anlegen der Übernahme-Standard „intern" (N11) — das Fehlen ist kein „vertraulich".
  confidentiality?: Confidentiality;
  // R-0179 (Nacharbeit 3): Stand der Quelle (ISO), wie `ImportItem.updatedAt` des Servers. Fehlt er,
  // kann „veraltet" für diesen Eintrag nicht bewertet werden.
  updatedAt?: string;
  // WP-IC-PAKET-1c (ROT-2): Decode-Marker des Server-Kandidaten — "decoded" heisst: Textfelder sind
  // kanonisch dekodiert, die Queue-Karte dekodiert NICHT erneut; fehlt er (Altbestand), defensiv nach.
  textCodec?: "decoded";
}

// R-0179 (Nacharbeit 3): die Befunde je Importkandidat — Spiegel von
// `services/app/src/import-befunde.ts` (abgeschrieben, weil der Webbau `services/` nicht einbindet).
// `bewertet: false` heißt „nicht bewertet", nie „ohne Befund".
export type ImportSchutzGrund = "einstufung" | "leseschutz" | "schutzdaten" | "kennzeichnung";

export interface ImportKandidatBefund {
  id: string;
  schutz:
    | { bewertet: false }
    | { bewertet: true; gruende: ImportSchutzGrund[]; schutzdaten: string[] };
  veraltet: { bewertet: false } | { bewertet: true; veraltet: boolean; stand: string };
}

// WP-SHIP8-CLOSE-2 (bens F1): "in_bearbeitung" = transienter Claim einer LAUFENDEN Review-Aktion
// (Server-CAS) — in Listen nur für Augenblicke (bzw. nach einem Absturz) sichtbar.
export type ReviewStatus = "neu" | "in_bearbeitung" | "angenommen" | "abgelehnt" | "info-angefragt";
export type ReviewAction = "accept" | "reject" | "info";

// JOB 3050/3081/3116: WORAUF ein Kandidat getroffen ist — ABGESCHRIEBENER SPIEGEL des
// Serververtrags (`services/library-analytics/src/types.ts`, dort steht das ausgeschriebene Warum
// je Ausgang). KEIN Import aus `services/`: der webbuild-Stage im Dockerfile kopiert nur
// `apps/web` (dieselbe Begründung wie bei `ModelRunTask`, :159-162).
//
// WARUM EIN EIGENER TREFFER-TYP UND NICHT EINE LOSE `koId`: eine Kennung gibt es nur, wenn wirklich
// getroffen wurde. Zwei flache Felder ließen die Kombination „getroffen, ohne Treffer" typgültig —
// genau die Behauptung ohne Voraussetzung, die das Produkt nicht ausgibt.
export type Dublettentreffer =
  | { readonly art: "wissensobjekt"; readonly koId: string }
  | { readonly art: "kandidat"; readonly kandidatId: string };

export type KandidatDublettenbefund =
  | { readonly ergebnis: "keine" }
  | { readonly ergebnis: "identisch"; readonly treffer: Dublettentreffer }
  | {
      readonly ergebnis: "aehnlich";
      readonly treffer: Dublettentreffer;
      readonly aehnlichkeit: number;
    }
  // „Es gab GAR KEINE Entscheidung" — weder Dublette noch keine Dublette. Daraus wird an der
  // Oberfläche nie eine Aussage über den Bestand.
  | { readonly ergebnis: "pruefung_nicht_moeglich" }
  // Anker-/Re-Sync-Strang, seit JOB 3116 mit genau EINER Bedeutung: kein Bestandsträger (Erstanlage).
  | { readonly ergebnis: "nicht_gestellt" }
  // Derselbe Herkunfts-Anker trägt ein Wissensobjekt im PAPIERKORB (JOB 3081).
  | { readonly ergebnis: "im_papierkorb"; readonly treffer: Dublettentreffer }
  // Derselbe Herkunfts-Anker trägt ein AKTIVES Wissensobjekt; der Inhalt fließt dorthin zurück,
  // es entsteht nichts Neues (JOB 3116).
  | { readonly ergebnis: "wiederverwendet"; readonly treffer: Dublettentreffer };

export interface ImportCandidate {
  id: string;
  item: ImportItemInput;
  status: ReviewStatus;
  duplicate: boolean;
  note: string | null;
  koId: string | null;
  createdAt: string;
  // JOB 3116: OPTIONAL, weil echter Altbestand (eingereiht vor JOB 3050) das Feld nicht trägt. Das
  // Fehlen ist eine Aussage — „darüber liegt keine Auskunft vor" — und wird nie zu einem
  // Vorgabewert geglättet.
  dublettenbefund?: KandidatDublettenbefund;
  // WP-SHIP8-CLOSE-6 (bens ROT-3a): Wer/Wann der Review-Entscheidung — im Statuswrite persistiert.
  reviewedBy?: string;
  reviewedAt?: string;
  // WP-SHIP8-CLOSE-7 (bens GELB): die Aktion wirklich persistiert (nicht aus dem Status abgeleitet).
  reviewedAction?: ReviewAction;
  // WP-SHIP8-CLOSE-6 (bens ROT-3c): PRÄSENZ = der Aktionsbeleg schwebt noch (wird beim nächsten
  // Queue-Load exactly-once nachgezogen) — Muster Cleanup auditFailed.
  // WP-SHIP8-CLOSE-8 (bens GELB-2): nur noch als BOOLEAN auf dem Draht — die Interna (eventId,
  // actor, Payload) bleiben serverseitig (Response-DTO der Kandidaten-Ausgabe).
  auditPending?: boolean;
}

// IC-1/IC-2 (Import-Cockpit): READ-ONLY Erkundungs-Zusammenfassung „was ist da" (spiegelt
// services/library-analytics ImportExploreSummary). Reine Anzeige — nichts wird importiert.
export interface ExploreCountEntry {
  name: string;
  count: number;
}
export interface ExploreThemeEntry {
  label: string;
  count: number;
  // WP-IC-PAKET-1 (Teil 2): "derived" = deterministisch aus Seitentiteln abgeleitet (Fallback ohne
  // Labels); fehlt das Feld, stammt das Thema aus echten Quell-Labels.
  origin?: "derived";
}
export interface ImportExploreSummary {
  totalCount: number;
  distinctSources: number;
  // WP-SAMMEL20-FIX (bens Fix 6b): Gesamtzahlen VOR dem serverseitigen Top-N-Deckel (optional —
  // ältere/gecachte Antworten tragen sie nicht; der Client fällt dann auf die Listenlänge zurück).
  authorsTotal?: number;
  topicsTotal?: number;
  authors: ExploreCountEntry[];
  themes: ExploreThemeEntry[];
  dateRange: { earliest: string; latest: string } | null;
  withImagesHint: number;
  // WP-IC-PAKET-1 (Teil 3): Quell-Container namentlich (Space-Filter, wenn mehrere).
  sourceNames?: ExploreCountEntry[];
  // WP-IC-PAKET-1c (ROT-2): "decoded" = ALLE aggregierten Items kanonisch dekodiert — Chips-Anzeige
  // dekodiert dann NICHT erneut.
  textCodec?: "decoded";
}
// Antwort der Explore-Route: Summary + truncated (Space am Seiten-Cap abgeschnitten).
export interface ImportExploreResponse {
  summary: ImportExploreSummary;
  truncated: boolean;
  // WP-IC-PAKET-1 (Teil 4, IC-6a): wie viele der gesehenen Seiten bereits importiert sind.
  // WP-SHIP9-S1b (bens GELB): NUR noch lebende KO-Herkunftsanker — offene Kandidaten zählen
  // getrennt als alreadyQueued („bereits zur Prüfung vorgemerkt").
  alreadyImported?: number;
  alreadyQueued?: number;
  // WP-SAMMEL20-FIX (bens Fix 6a): partielle Mappingfehler werden nicht mehr verschwiegen —
  // gelesene/nicht lesbare Seiten als ehrliche Zähler, dazu PII-freie Fehlerklassen.
  mappedPages?: number;
  failedPages?: number;
  failedClasses?: string[];
  // JOB 2683 D2: warum die Erkundung vor dem letzten Cursor endete (Frist, zu große Antwort,
  // Zeitbudget) — nur gesetzt, wenn `truncated` aus einem Abbruch stammt. `nachSeiten` = Seiten,
  // die bis dahin gelesen wurden und in der Landkarte stehen.
  abbruch?: {
    grund: "timeout" | "zu_gross" | "zeitbudget";
    nachSeiten: number;
    meldung: string;
  };
}

// IC-3 (Import-Cockpit): Auswahl-Kriterien (Klick/KI) + READ-ONLY Vorschau. Nichts wird importiert.
export interface ImportSelectCriteria {
  themes?: string[];
  authors?: string[];
  keywords?: string[];
  // JOB 3356 (IMPORT-FREITEXT-TITEL): Substring-Match NUR im Titel (Spiegel von
  // services/library-analytics/src/select.ts). Engeres Geschwister von `keywords`, das auch das
  // Statement durchsucht — beide bleiben nebeneinander, keines löst das andere ab.
  titleContains?: string[];
  yearFrom?: number;
  yearTo?: number;
  // WP-IC-PAKET-1 (Teil 3): Quell-Container-Filter (Space).
  spaces?: string[];
  limit?: number;
}
export interface ImportPreviewEntry {
  // WP-SHIP9-S2c (F3): stabile Kandidaten-Id der Auswahl (deckungsgleich mit der Gruppierungs-/
  // Übernahme-Id, candidateIdOf). Trägt die in der Vorschau getroffene Auswahl in die nächsten
  // Schritte. Optional für Altbestand/andere Aufrufer, die keine Id setzen.
  id?: string;
  title: string;
  author?: string;
  updatedAt?: string;
  hasImage: boolean;
  themes: string[];
  // AUFTRAG-mega27 A3: die QUELL-STRUKTUR. sourceScope = Quell-Container (Wurzel des Ordnerbaums),
  // sourcePath = Elternkette darin (Wurzel zuerst, ohne den Eintrag selbst). Fehlt die Elternkette
  // in der Quelle, fehlt das Feld — kein leeres Array, kein erfundener Ordner. Beide Werte sind
  // wie Titel/Autor an der Quelle kanonisch dekodiert (textCodec gilt mit).
  sourceScope?: string;
  sourcePath?: string[];
  // WP-IC-PAKET-1 (Teil 4, IC-6a): Import-Status aus dem Quell-Referenz-Abgleich (reine Anzeige).
  // WP-SHIP9-S1b: alreadyImported = lebender KO-Anker; alreadyQueued = offener Kandidat
  // („bereits zur Prüfung vorgemerkt") — zwei getrennte, ehrliche Kennzeichen.
  alreadyImported?: boolean;
  alreadyQueued?: boolean;
  sourceNewer?: boolean;
  // WP-IC-PAKET-1c (ROT-2): "decoded" = kanonisch dekodiert — Anzeige dekodiert NICHT erneut.
  textCodec?: "decoded";
  // AUFTRAG-mega59 BLOCK F2: dieser Kandidat nimmt die Cloud-KI aus der Gruppierung heraus (Spiegel
  // von services/library-analytics/src/select.ts). Damit kann die Vorwarnung die Vertraulichkeit des
  // GEWÄHLTEN Stapels einrechnen, statt nur den globalen Reasoner-Status zu kennen. Additiv; ein
  // älterer Server ohne das Feld führt in genau den bisherigen Zustand zurück (keine Vorwarnung aus
  // diesem Grund), nie in eine falsche Entwarnung.
  confidentialForAi?: boolean;
}
export interface ImportSelectResponse {
  matched: number;
  limited: boolean;
  truncated: boolean;
  criteria: ImportSelectCriteria; // die EFFEKTIV benutzten Kriterien (Transparenz)
  preview: ImportPreviewEntry[];
  // WP-IC-PAKET-1 (Teil 4): Anzahl bereits importierter Einträge INNERHALB der Vorschau-Liste.
  // WP-SHIP9-S1b: dazu getrennt die Anzahl der bereits zur Prüfung vorgemerkten Einträge.
  alreadyImported?: number;
  alreadyQueued?: number;
  // WP-SAMMEL20-FIX (bens Fix 2): ehrlicher KI-Status der Satz-Auswertung — nur gesetzt, wenn ein
  // Freitext-Satz gestellt war. "unavailable" = die KI-Auswahl fiel aus (fallbackReason nennt die
  // Ursache); es gelten dann sichtbar NUR die Klick-Filter.
  inferenceStatus?: "ok" | "unavailable";
  fallbackReason?: string;
  // JOB 3356 (IMPORT-FREITEXT-TITEL): der deterministische Titelbefund zum gestellten Satz — nur
  // gesetzt, wenn ein Satz gestellt war, dann aber IMMER (auch bei `matched: 0`, denn „auch im
  // Titel steht das nirgends" ist die Auskunft, die Bedienhürde von fehlender Quelle trennt).
  // `criteria` ist die fertige Kriterienmenge für den Umschaltknopf — die Fläche erfindet keine.
  // Fehlt das Feld (älterer Server), bleibt die Fläche stumm; sie behauptet nie eine Titelzahl.
  titleFallback?: {
    query: string;
    matched: number;
    criteria: ImportSelectCriteria;
  };
}

export type KnowledgeClass =
  | "gesichert"
  | "ungeprueft"
  | "meinung"
  | "extern"
  | "annahme"
  | "unbekannt";

export interface AnswerStep {
  description: string;
  sourceId: string | null;
  snippet: string | null;
}

// JOB 3366 (KI-FRAGMENT-SICHTBAR): der belegte Abbruchbefund des Anbieters — Spiegel von
// `services/reasoner/src/types.ts` (`AbbruchBefund`), wo Vertrag und Grenzen ausführlich stehen.
//
// ANWESENHEIT IST DIE AUSSAGE: gesetzt = „der Anbieter hat den Abbruch am Token-Limit gemeldet",
// fehlend = „nicht gemeldet". Ein älterer Server sendet das Feld nicht und führt damit in genau
// den bisherigen Zustand (kein Hinweis) — nie in eine Entwarnung, denn „vollständig" wird nirgends
// behauptet. Die Fläche errät den Zustand NIE aus dem Antworttext (Länge, abgebrochener Satz).
export interface AbbruchBefund {
  finishReason: string;
  budgetFeld: string;
  budget: number;
  zeichen: number;
}

// produkt:20261010:poc-ki-ausfall-weiterarbeiten: WORTGLEICH zu `KiErsatzGrund` in
// `services/reasoner/src/types.ts` (hier gehalten und nicht importiert, s. `REASONER_TASKS`).
export type KiErsatzGrund =
  | "zeitueberschreitung"
  | "nicht_erreichbar"
  | "verweigert"
  | "kontingent"
  | "fehler";

export interface AnswerResult {
  answered: boolean;
  answer: string | null;
  // Antwort in Fragesprache: die Lesefassung neben dem unveränderten Original (`answer`).
  // `absaetze` bindet sie Absatz für Absatz an dieselben Quellen; `text: null` heißt, dass für
  // eine anderssprachige Antwort gerade keine Lesefassung verfügbar ist.
  lesefassung?: { sprache: "de" | "en" | "nl"; text: string | null; absaetze?: AbsatzBeleg[] };
  // Nur an der Fragenseite, beim Eintreffen gesetzt: die Sprache, in der gefragt wurde. Sie
  // bleibt an der stehenden Antwort (auch nach Wiederaufnahme), unabhängig von der Oberfläche.
  fragesprache?: "de" | "en" | "nl";
  dokumentUrteil?: {
    art: "bestaetigt" | "widersprochen";
    texte: Record<"de" | "en" | "nl", string>;
  };
  knowledgeClass: KnowledgeClass;
  trust: number;
  // Die HERANGEZOGENEN Quellen — was das Ranking dem Antwortweg vorgelegt hat.
  sources: string[];
  steps: AnswerStep[];
  demo: boolean;
  // WP-RETEST7 R5: Quellen, deren Treffer NUR über die Bild-Fußnoten kam (Badge „Bildbeschreibung").
  captionSources?: string[];
  // AUFTRAG-mega52 A3: die Quellen, die die Antwort WIRKLICH getragen haben (Fußnotenmarken des
  // Modells, zurückgelesen und geprüft). Optional wie `captionSources` — ein älterer Server, der
  // das Feld nicht sendet, lässt die Oberfläche in denselben ehrlichen Zustand fallen wie eine
  // Antwort ohne verwertbare Marken (A5): „Zuordnung nicht möglich", nie ein stiller Rückfall auf
  // alle. `undefined` und `[]` bedeuten hier dasselbe — UNBEKANNT, nicht „keine".
  citedSources?: string[];
  // JOB 3366: gesetzt, wenn der ausgelieferte Antworttext am Token-Limit abgeschnitten wurde.
  abgeschnitten?: AbbruchBefund;
  // produkt:20261010:poc-ki-ausfall-weiterarbeiten (PV-03-01): gesetzt NUR, wenn ein Modellversuch
  // scheiterte und danach der regelbasierte Ersatz antwortete — Spiegel von `KiErsatzGrund` in
  // `services/reasoner/src/types.ts`. Fehlt es (alter Server, Modellantwort), sagt die Fläche nichts.
  ersatzGrund?: KiErsatzGrund;
  // R-1643: die Argumentationskette — je Aussage die Quelle, deren Wortlaut sie belegt (Vertrag
  // am Serverfeld `AnswerResult.argumentation`, services/reasoner/src/types.ts). Optional: ein
  // älterer Server sendet sie nicht, und das Protokoll sagt dann, dass keine Kette vorliegt.
  // Nicht zu verwechseln mit `belastbarkeit.argumentation` (R-1627, Stufen je tragender Quelle).
  argumentation?: ArgumentationsGlied[];
  // AUFNAHME 20260922 · Antwort-Erklärung: die Belastbarkeit VOM SERVER (Spiegel von
  // `services/ask/src/answer-belastbarkeit.ts`, wo Vertrag und Grenzen stehen). Optional — ein
  // älterer Server sendet sie nicht, dann zeigt die Fläche keine Belastbarkeitszeile und erfindet
  // keine.
  belastbarkeit?: AntwortBelastbarkeit;
  // R-0604 / R-0625: die serverseitige KI-Kennzeichnung (`AiGeneratedMark`, nur gesetzt, wenn ein
  // Modell geantwortet hat). Bewusst `unknown`: die Fläche castet sie nicht, sondern prüft sie mit
  // derselben Laufzeitprüfung wie das Word-Panel (`istKiKennzeichnung`, lib/wordAddin.ts).
  aiGenerated?: unknown;
  // R-0310/R-0325 (nur Fläche, gesetzt in `lib/askResponse.ts`): die Antwort wurde zurückgehalten,
  // weil kein Absatz belegt ist UND keine tragende Quelle feststeht — die Lücke nennt das.
  zuordnungUnbekannt?: true;
}

/** R-1643: ein Glied der Argumentationskette (Spiegel des Serverfelds). */
export interface ArgumentationsGlied {
  aussage: string;
  quellen: string[];
  belegtDurch: string;
}

// Spiegel von `services/ask/src/answer-belastbarkeit.ts` — die Oberfläche LIEST, sie leitet nichts ab.
export type AntwortLage =
  | "belegt"
  | "belegt_zustaendig_fehlt"
  | "belegt_mit_konflikt"
  | "wissensluecke"
  | "technischer_fehler"
  | "geschwaerzt";

export type BelastbarkeitsGrund =
  | "keine_tragfaehige_quelle"
  | "zuordnung_unbekannt"
  | "alle_tragenden_quellen_validiert"
  | "tragende_quelle_nicht_validiert"
  | "pruefnachweis_unvollstaendig"
  | "offener_konflikt"
  | "konfliktlage_unbekannt"
  | "zustaendig_nicht_erreichbar"
  | "erreichbarkeit_unbekannt"
  | "verantwortung_nur_autor";

export interface QuellenBelastbarkeit {
  koId: string;
  titel: string;
  version: number;
  vertrauenswert: number;
  stand: string;
  validiert: boolean;
  pruefstand: "unknown" | "unchecked" | "noCoverage" | "incomplete" | "proven";
  entscheidungFestgehalten: boolean;
  verantwortung: {
    art: "owner" | "author-fallback";
    person: { id: string; name: string | null } | null;
    erreichbar: boolean | null;
  };
}

export type KonfliktSeite =
  | {
      einsehbar: true;
      koId: string;
      titel: string;
      aussage: string;
      version: number;
      vertrauenswert: number;
      validiert: boolean;
      traegtAntwort: boolean;
    }
  | { einsehbar: false; traegtAntwort: boolean };

export interface AntwortKonflikt {
  konfliktId: string;
  beschreibung: string | null;
  seiten: [KonfliktSeite, KonfliktSeite];
}

export interface AntwortBelastbarkeit {
  lage: AntwortLage;
  gruende: BelastbarkeitsGrund[];
  vertrauenswert: {
    wert: number | null;
    herleitung: "minimum_tragender_quellen" | "keine_tragende_quelle";
    schwaechsteQuelle: string | null;
  };
  quellenAnzahl: { herangezogen: number; tragend: number };
  quellen: QuellenBelastbarkeit[];
  konflikte: AntwortKonflikt[];
  // R-1627: die quellengebundene Argumentationskette; optional — ein älterer Server sendet sie nicht.
  argumentation?: ArgumentStufe[];
  // R-0346: Rolle und Anlass, auf die die Erklärung zugeschnitten ist.
  zuschnitt?: AntwortZuschnitt;
  // Ben nacharbeit-11: Wörterbucherklärungen AUSSERHALB der Quellenbilanz — ohne Vertrauenswert,
  // ausdrücklich nicht bewertet. Fehlt das Feld, wurde nichts aus dem Wörterbuch ergänzt.
  woerterbuch?: {
    benennung: string;
    // Die Erklärung steht hier: der Absatz „Begriffe“ hat keine Wissensquelle und wird nach R-0310
    // nicht im Antworttext ausgegeben.
    definition: string;
    herkunft: BegriffHerkunft;
    vertrauenswert: null;
    belastbarkeit: "nicht_bewertet";
  }[];
  hinweis: "vertrauen_ist_kein_wahrheitsversprechen";
}

export type Wissensart =
  | "bauchgefuehl"
  | "best_practice"
  | "lernkurve"
  | "technik"
  | "negativwissen";

// R-1627 (Ben nacharbeit-9): Spiegel von `ArgumentStufe` (services/ask/src/answer-belastbarkeit.ts).
// Jede tragende Quelle ist eine eigene Aussage; eine Beziehung steht nur da, wo ein Mensch sie als
// kuratierte Kante gesetzt hat; der Schluss trägt die gegebene Antwortaussage.
export type BelegteBeziehungsArt =
  | "gehoert_zu"
  | "ergaenzt"
  | "ersetzt"
  | "widerspricht"
  | "beispiel_fuer";

export type ArgumentStufe =
  | {
      art: "aussage";
      koId: string;
      titel: string;
      aussage: string;
      wissensart: Wissensart;
      belegstelle: string | null;
      vertrauenswert: number;
      validiert: boolean;
      stand: string;
    }
  | {
      art: "beziehung";
      kanteId: string;
      beziehung: BelegteBeziehungsArt;
      gerichtet: boolean;
      vonKoId: string;
      vonTitel: string;
      zuKoId: string;
      zuTitel: string;
      gesetztVon: string | null;
    }
  | { art: "einwand"; konfliktId: string; seite: KonfliktSeite }
  | { art: "vorbehalt"; grund: BelastbarkeitsGrund }
  | {
      art: "schluss";
      lage: AntwortLage;
      einstufung: "verified" | "unverified" | "gap";
      aussage: string | null;
      gestuetztAuf: string[];
      unabhaengig: boolean;
      /** AW03-K01: tragende Quellen derselben Herkunft (Belegkopien) — zählen als eine Bestätigung. */
      gemeinsameHerkunft?: { herkunft: string; koIds: string[] }[];
    };

export interface AntwortZuschnitt {
  rolle: "viewer" | "experte" | "controller" | "admin" | "unbekannt";
  anlass: "dokument" | "frage";
  tiefe: "kurz" | "ausfuehrlich";
  fachsprache: "allgemein" | "fach";
  reihenfolge: Wissensart[];
}

// R-0284: wogegen geprüft wurde (Spiegel von `AskPruefrahmen`, services/ask/src/service.ts).
export interface AskPruefrahmen {
  themenquelle?: { id: string; titel: string; fassung: number; originalstelle?: string };
  umfang: "validiert" | "nicht_vertraulich";
  verglichen: number;
  hoechstens: number;
  nurWoertlich: boolean;
}

// JOB 2626 D1: ein Dokument, das die Frage traf, aber nicht antworten konnte — mit den Toren,
// die zu sind (Zustand des Objekts, keine Mechanismus-Behauptung; Vertrag und Grenzen am
// Serverfeld `AskResult.verschlossen`, services/ask/src/service.ts).
export interface VerschlossenHinweis {
  id: string;
  title: string;
  status: string;
  freigabeFehlt: boolean;
  stufeFehlt: boolean;
  volltextFehlt: boolean;
}

// Realer Backend-Shape von POST /api/ask: Antwort + ggf. erzeugte Wissenslücke + Answer-Receipt.
export interface ArtikelLink {
  id: string;
  title: string;
  author: string | null;
  version: number;
}

export interface AskResponse {
  result: AnswerResult;
  gap: Gap | null;
  // produkt:20261010:wissenskreislauf-schliessen: dieselbe Frage ist schon fachlich gelöst, und ihr
  // Wissenseintrag trägt HEUTE für diesen Fragenden — dann entsteht keine neue Lücke (Spiegel von
  // `AskResult.geloesteLuecke`). Fehlt sonst.
  geloesteLuecke?: { koId: string; koVersion: number; titel: string };
  // FUNKE-FIX P0 (bens ROT-1): opaker Beleg über die ausgelieferten Quell-KOs. Beim „Danke"
  // (/api/ask/helpful) zurückgereicht — der Server verifiziert die Quellen-Bindung serverseitig.
  receipt: string;
  // R-0338: die Fassung jeder herangezogenen Quelle, wie DIESE Antwort sie gelesen hat (Spiegel von
  // `AskResult.quellenStand`). Ein älterer Server sendet das Feld nicht — die Antwort hat dann
  // keinen belastbaren Quellenstand (Regeln an `antwortFrische`, lib/fragenArbeitsstand.ts).
  quellenStand?: Record<string, number>;
  // JOB 2626 D1: nur bei Nicht-Antwort UND nur auf Wegen mit Betrachterfilter vorhanden; ein
  // älterer Server sendet das Feld nicht — die Fläche fällt dann auf die generische Leermeldung.
  verschlossen?: VerschlossenHinweis[];
  // R-0293 (W3-C): die Kennung des dauerhaften Antwortbelegs. `null`, wenn kein Beleg entstand
  // (Ablage nicht verdrahtet oder ausgefallen); ein älterer Server sendet das Feld nicht.
  answerId?: string | null;
  // R-0284: der Rahmen der Suche; ein älterer Server sendet ihn nicht — dann steht kein Satz.
  pruefrahmen?: AskPruefrahmen;
  // R-1633: nur wenn ein Fragekontext mitgeschickt wurde — wofür gewichtet wurde und je Quelle
  // ihre Geltung und Passung (Spiegel von `AskGeltungsauskunft`, services/ask/src/service.ts).
  geltung?: AskGeltungsauskunft;
  // AUFNAHME 20260922 (R-0305, R-1099): nur, wenn die Frage mit `zweitmeinung: true` gestellt wurde.
  zweitmeinung?: ZweitmeinungErgebnis;
  // R-0346 (Ben nacharbeit-9): wie die Antwort selbst zugeschnitten wurde und was angehängt ist
  // (Spiegel von `AskAntwortZuschnitt`); fehlt das Feld, ist die Antwort unverändert.
  antwortZuschnitt?: AskAntwortZuschnitt;
  // R-0310: je Absatz die tragenden Quellen, die ihn belegen (services/app/src/absatz-belege.ts);
  // nur bei beantworteter Frage. Angewandt in `lib/askResponse.ts` (`selectAnswer`).
  absaetze?: AbsatzBeleg[];
  // REF-01: je Aussage Kennung, Wortlaut und Fundstellen; nur bei beantworteter Frage. Grundlage der
  // Beanstandung einer konkreten Aussage (produkt:20261010:antwort-beanstandung-korrektur) und der
  // Aussagetexte der Referenzprüfungsanzeige (REF-02; `AussagenBelegKurz` ist ein Teil davon).
  aussagen?: AntwortAussagenBeleg;
  // REF-02: das Ergebnis der Referenzprüfung (Spiegel von `ReferenzPruefSicht`,
  // services/ask/src/referenz-pruefung.ts). Fehlt ohne Prüfdienst oder ohne beantwortete Frage.
  referenzpruefung?: ReferenzPruefung;
  // REF-01 (Ben nacharbeit-7): die eigenen Bindungen der beiden Zweitmeinungsantworten.
  zweitmeinungAussagen?: { erste: AussagenBelegKurz | null; zweite: AussagenBelegKurz | null };
  // produkt:20261009:referenzki-antwortstatus (REF-04, K1): die Referenzprüfung JEDER der beiden
  // Zweitmeinungsantworten — nur bei einer Gegenüberstellung; `null`: diese Seite ohne Text.
  referenzpruefungZweitmeinung?: {
    erste: ReferenzPruefung | null;
    zweite: ReferenzPruefung | null;
  };
}

// ================================================================================================
// produkt:20261009:referenzki-pruefdienst (REF-02) — Spiegel der Prüfsicht des Fragenden.
// ================================================================================================
// Stufen statt Anbieter- und Modellnamen: die stehen nur im Prüfprotokoll der Adminsicht.
export interface AussagenBelegKurz {
  aussagen: {
    aussageId: string;
    text: string;
    // REF-04 (K5, Ben nacharbeit-3): die gebundenen Passagen, wie der Server sie mit den Rechten
    // dieser Anfrage mitliefert (Zweitmeinung, Stichtagsvergleich). Ein älterer Server sendet sie nicht.
    teile?: { fundstellen: { fundstelleId: string; auszug: string }[] }[];
  }[];
}

export type ReferenzZustand = "belegt" | "teilweise_belegt" | "widersprochen" | "nicht_pruefbar";

export interface ReferenzFundstelle {
  fundstelleId: string;
  koId: string;
  koVersion: number;
  start: number;
  ende: number;
}

export interface ReferenzTeilErgebnis {
  teilId: string;
  zustand: ReferenzZustand;
  grund?: string;
  fundstelle: ReferenzFundstelle | null;
  begruendung: string;
}

export interface ReferenzAussageErgebnis {
  aussageId: string;
  zustand: ReferenzZustand;
  grund?: string;
  teile: ReferenzTeilErgebnis[];
  fundstellen: ReferenzFundstelle[];
  begruendung: string;
}

export interface ReferenzHinweis {
  art:
    | "neuere_fassung"
    | "abruf_nicht_belegt"
    | "bekannter_konflikt"
    | "gegenpassage"
    | "fundstelle_verworfen"
    | "nicht_aufgeloeste_modellangabe"
    | "anweisungsaehnlicher_text";
  aussageId?: string;
  teilId?: string;
  koId?: string;
  fundstelleId?: string;
  fassung?: { gebunden: number; aktuell: number; passageUnveraendert: boolean };
  zustand?: string;
  konfliktId?: string;
  wert?: string;
  hinweis: string;
}

export interface ReferenzPruefung {
  richtlinie: string;
  pruefId: string;
  status: "geprueft" | "nicht_pruefbar";
  grund?: string;
  rollen: {
    antwort: "cloud" | "local" | "deterministic" | null;
    pruefer: "cloud" | "local" | "deterministic" | null;
  };
  aussagen: ReferenzAussageErgebnis[];
  hinweise: ReferenzHinweis[];
  globaleAktualitaet: "nicht_behauptet";
  ausCache: boolean;
  messung: { dauerMs: number; modellaufrufe: 0 | 1 };
  versuch: { nummer: number; hoechstens: number };
  // REF-04 (K7): die Bindung dieses Ergebnisses an GENAU eine Antwortfassung (ohne Prüfmodell —
  // das steht nur im Prüfprotokoll). Ein älterer Server sendet sie nicht.
  bindung?: {
    antwortFingerabdruck: string;
    belegFingerabdruck: string;
    paketFingerabdruck: string | null;
    richtlinie: string;
    ergebnisFingerabdruck: string;
  };
}

// R-1630 / R-2176: Spiegel von `services/ask/src/wissensstand-vergleich.ts` — dort stehen Regeln
// und Grenzen. Beide Antworten entstehen zum Zeitpunkt der Anfrage; die damalige aus den Fassungen,
// die zum Stichtag galten und deren Freigabe belegt ist.
export type Aenderungsgrund =
  | "neu_seit_stichtag"
  | "ueberarbeitet"
  | "fassung_unbelegt"
  | "freigabe_damals_unbelegt"
  | "heute_nicht_freigegeben"
  | "damals_gesperrt"
  | "unveraendert";

export interface VergleichsQuelle {
  id: string;
  title: string;
  titelDamals: string | null;
  versionHeute: number;
  versionDamals: number | null;
  inAntwortHeute: boolean;
  inAntwortDamals: boolean;
  gruende: Aenderungsgrund[];
  aenderungen: { version: number; at: string; note: string; restoredFrom?: number }[];
  aussageDamals: string | null;
  aussageHeute: string | null;
}

export interface WissensstandVergleich {
  stichtag: string;
  heute: AnswerResult;
  damals: AnswerResult;
  // REF-01/REF-02: die eigene Aussagebindung und Referenzprüfung je Seite (`null`: kein Text).
  heuteAussagen?: AussagenBelegKurz | null;
  damalsAussagen?: AussagenBelegKurz | null;
  referenzpruefung?: { heute: ReferenzPruefung | null; damals: ReferenzPruefung | null };
  antwortGeaendert: boolean;
  quellen: VergleichsQuelle[];
}

export interface AbsatzBeleg {
  text: string;
  quellen: string[];
}

export interface AskAntwortZuschnitt {
  tiefe: "kurz" | "ausfuehrlich";
  fachsprache: "allgemein" | "fach";
  reihenfolge: Wissensart[];
  ergaenzungen: (
    | { art: "voraussetzungen" | "massnahmen"; quelleId: string; eintraege: string[] }
    | {
        art: "begriffe";
        quelleId: null;
        eintraege: string[];
        benennungen: string[];
        herkunft: BegriffHerkunft[];
      }
  )[];
  // Ben nacharbeit-13: die Antwort ohne Wörterbucherklärungen — der Schluss der Kette.
  quellengebundenerText: string;
  // Ben nacharbeit-20: die angehängten Abschnitte am Ende der Antwort, je mit Text und Quelle.
  abschnitte: { quelleId: string | null; text: string }[];
}

// Ben nacharbeit-11: Herkunft einer Begriffserklärung aus dem Firmenwörterbuch (Spiegel von
// `BegriffHerkunft`, services/ask/src/antwort-zuschnitt.ts).
export interface BegriffHerkunft {
  eintragId: string;
  fassung: number;
  geltungsbereich: string | null;
  verantwortlich: string | null;
  geaendertAm: string | null;
}

// ================================================================================================
// R-1632 / R-1633 (gesamt-standortwissen) — Spiegel von services/knowledge-object/src/geltung.ts.
// ================================================================================================
export type GeltungsEbene = "konzern" | "werk" | "schicht";
export interface KoGeltung {
  ebene: GeltungsEbene;
  werk?: string;
  schicht?: string;
  rolle?: string;
}
export interface Fragekontext {
  werk?: string;
  schicht?: string;
  rolle?: string;
}
export type GeltungsPassung =
  | "eigene_schicht"
  | "eigenes_werk"
  | "konzern"
  | "unbestimmt"
  | "andere";
export interface AskGeltungsauskunft {
  fragekontext: Fragekontext;
  quellen: { id: string; passung: GeltungsPassung; geltung?: KoGeltung }[];
}

// R-0293 / R-0276 / R-0317 / R-0340: GET /api/klara/answers/:answerId/explanation — der Weg zur
// Antwort aus dem gespeicherten Beleg. Spiegel des Server-Lesemodells
// (services/ask/src/answer-explanation.ts); `apps/web` darf nicht aus `services/` importieren.
export type AnswerPrimaryResolutionFailure =
  | "UNKNOWN_REFERENCE"
  | "UNRESOLVABLE_REFERENCE"
  | "DAMAGED_REFERENCE"
  | "ACCESS_DENIED"
  | "REDACTION_REQUIRED";

export interface AnswerExplanationEvidence {
  knowledgeObjectId: string;
  knowledgeObjectVersion: number | null;
  evidenceRole: "carrying" | "consulted";
  validationDecisionRef: { auditSeq: number; auditHash: string } | null;
  validationReferenceAbsenceReason: string | null;
  sourceRecordId: string | null;
  sourceRecordIdReason: string | null;
  locator: string | null;
  locatorReason: string | null;
  confidentialityAtExecution: string | null;
  responsibleAtExecution: string | null;
  responsibleKindAtExecution: "owner" | "author-fallback" | null;
  // R-0293: der Prüf-Lauf zum Antwortzeitpunkt (getrennt von der Freigabe). Ein älterer Server
  // sendet das Feld nicht — dann gilt es als unbekannt.
  checkStateAtExecution?: "unknown" | "unchecked" | "noCoverage" | "incomplete" | "proven" | null;
  openConflictToday: boolean | null;
  redacted: boolean;
}

export type AnswerExplanationResponse =
  | {
      state: "OK";
      answerId: string;
      createdAt: string;
      snapshotStatus: "PENDING_EVIDENCE" | "INCOMPLETE" | "PARTIAL" | "COMPLETE";
      snapshotRevision: number;
      integrity: "VALID" | "DEGRADED" | "INVALIDATED" | "REDACTED";
      primaryResolutionFailure: AnswerPrimaryResolutionFailure | null;
      // Freigabe der tragenden Quellen — NUR Freigabe, keine Aussage über den Prüf-Lauf.
      carryingSourcesValidated: boolean | null;
      // R-0293: vollständiger Prüf-Lauf aller tragenden Quellen; fehlt bei älteren Servern.
      carryingSourcesChecked?: boolean | null;
      openConflictToday: boolean | null;
      generationMode: "model" | "deterministic" | null;
      // R-0317: Referenz auf den Laufprotokoll-Datensatz (Modellfassung); kein Anbietername.
      // Optional, weil ein älterer Server das Feld nicht sendet.
      modelRunId?: string | null;
      modelRunIdReason?: string | null;
      evidence: AnswerExplanationEvidence[];
      evidenceCount: number;
    }
  | { state: "NO_SNAPSHOT"; answerId: string; createdAt: string };

// R-0305/R-1099: Spiegel von `ZweitmeinungErgebnis` in `services/reasoner/src/types.ts` (der
// webbuild kopiert nur `apps/web`, ein Import von dort bräche den Produktionsbau). `stufe` statt
// Anbieter- oder Modellname — die Antwort geht an jeden Fragenden.
export type ZweitmeinungStufe = "cloud" | "local" | "deterministic";
export type ZweitmeinungGrund =
  | "nicht_eingerichtet"
  | "nicht_verfuegbar"
  | "nicht_freigegeben"
  | "nicht_unabhaengig"
  | "fehlgeschlagen";
export type ZweitmeinungAbweichung = "beantwortet" | "quellen" | "zahlen";
export interface ZweitmeinungAntwort {
  answered: boolean;
  answer: string | null;
  sources: string[];
  citedSources: string[];
  demo: boolean;
  // Ben (Nacharbeit 17): die Herkunftsmarke, nur bei Modellherkunft (Regel `kiHerkunftAus`).
  aiGenerated?: unknown;
}
export type ZweitmeinungErgebnis =
  | {
      status: "verglichen";
      ersteStufe: ZweitmeinungStufe;
      zweiteStufe: ZweitmeinungStufe;
      // Ben (Nacharbeit 17): Antwort A, wie sie verglichen wurde (vor jedem Zuschnitt).
      erste: ZweitmeinungAntwort;
      zweite: ZweitmeinungAntwort;
      abweichend: boolean;
      abweichungen: ZweitmeinungAbweichung[];
    }
  | { status: "nicht_moeglich"; grund: ZweitmeinungGrund };

// FR-EXT-03 / FE-OUT: Output Factory (SCRUM-117/109).
export type OutputKind =
  | "instruction"
  | "checklist"
  | "troubleshooting"
  | "training"
  | "management_summary";

export interface OutputSource {
  id: string;
  title: string;
  status: string;
  trust: number;
  version: number;
  category: string;
  type: string;
}

export interface OutputProvenance {
  koId: string;
  title: string;
  status: string;
  trust: number;
  version: number;
  author: string;
  originalAuthor: string;
  category: string;
  type: string;
  validity: string;
  uncertain: boolean;
}

export interface OutputDocument {
  kind: OutputKind;
  title: string;
  audienceRole: string | null;
  generatedAt: string;
  markdown: string;
  provenance: OutputProvenance[];
}

// RECHERCHE:pmo-fea-0004 — Spiegel von services/output/src/wochenupdate.ts.
export interface WochenupdateEintrag {
  koId: string;
  title: string;
  art: "neu" | "ueberarbeitet";
  am: string;
  version: number;
  uncertain: boolean;
}

export interface Wochenupdate {
  title: string;
  von: string;
  bis: string;
  generatedAt: string;
  eintraege: WochenupdateEintrag[];
  markdown: string;
  provenance: OutputProvenance[];
}

// produkt:wettbewerb:20261003:lernplattform — Spiegel von services/output/src/scorm.ts.
export type ScormSprache = "de" | "en";

export interface ScormExportBody {
  koIds: string[];
  sprache: ScormSprache;
  empfaenger: string;
  titel?: string;
}

export interface ScormBefund {
  code: string;
  schwere: "blockiert" | "hinweis";
  bereich: "inhalt" | "medien" | "quellen" | "empfaenger";
  koId?: string;
  detail: string;
}

export interface ScormFassung {
  kennung: string;
  manifestId: string;
  titel: string;
  sprache: ScormSprache;
  objekte: { koId: string; titel: string; version: number; stand: string }[];
  dateiname: string;
}

export interface ScormPruefung {
  exportierbar: boolean;
  format: {
    standard: string;
    schemaversion: string;
    paketart: string;
    referenzLms: string;
    netz: string;
    rueckkanal: string;
  };
  empfaenger: { id: string; label: string }[];
  befunde: ScormBefund[];
  fassung: ScormFassung | null;
}

// SCRUM-120 / FE-MGMT: Management-/Wissenskapital-Snapshot (Spiegel des Backend-Modells).
export type MgmtBand = "gut" | "mittel" | "kritisch";

export interface MgmtScorePart {
  key: string;
  value: number;
  weight: number;
}

// R-0751 / FR-EXT-04 (Nacharbeit 1): die neun Faktoren der Quelle, wie der Server sie liefert
// (services/management/src/types.ts). `value: null` = keine Eingangsdaten, nicht geschätzt.
export type MgmtPriorityFactorKey =
  | "busFactor"
  | "criticality"
  | "processProximity"
  | "age"
  | "sourceQuality"
  | "conflictDensity"
  | "repetition"
  | "damagePotential"
  | "protection";
export type MgmtPriorityFlag = "busFactorOne" | "stale" | "highProtection";
export interface MgmtPriority {
  category: string;
  score: number;
  knownFactors: number;
  factors: { key: MgmtPriorityFactorKey; value: number | null }[];
  flags: MgmtPriorityFlag[];
}

// R-1657 (ROADMAP 9.3): Wissens-Sprint-Vorschläge je Bereich, wie der Server sie liefert
// (services/management/src/metrics.ts → sprints).
export type MgmtSprintReasonKey = "conflicts" | "revalidation" | "lowTrust" | "thinKnowledge";
export interface MgmtSprint {
  category: string;
  reasons: { key: MgmtSprintReasonKey; count: number }[];
  workItems: number;
  days: number;
  // Nacharbeit 2: Reasoner-Urteil über genau diese Kennzahlen oder die benannte Regel.
  source?: "reasoner" | "rule";
}
// Nacharbeit 2: Stand der regelmäßigen Reasoner-Analyse für die eigene Sicht.
export interface MgmtSprintAnalysis {
  regular: boolean;
  intervalMs: number | null;
  analyzedAt: string | null;
  provider: string | null;
  failure: string | null;
}

// R-0751 / R-1639 / R-2183 (Nacharbeit 3): gepflegte Bereichsprofile und Ruhestandshorizonte
// (services/management/src/profiles.ts) und der daraus abgeleitete Bereichsblick (horizon.ts).
export type AssessmentLevel = "niedrig" | "mittel" | "hoch";
export type RetirementHorizon = 24 | 36;
export interface CategoryProfile {
  category: string;
  managerId: string | null;
  criticality: AssessmentLevel | null;
  processProximity: AssessmentLevel | null;
  repetition: AssessmentLevel | null;
  damagePotential: AssessmentLevel | null;
  updatedAt: string;
  updatedBy: string;
}
export type CategoryProfileInput = Omit<CategoryProfile, "updatedAt" | "updatedBy">;
export interface RetirementEntry {
  userId: string;
  horizonMonths: RetirementHorizon;
  dueAt: string;
  updatedAt: string;
  updatedBy: string;
}
export interface ManagementProfiles {
  categories: CategoryProfile[];
  retirement: RetirementEntry[];
}
export interface RiskHorizonBearer {
  userId: string;
  horizonMonths: RetirementHorizon;
  // Nacharbeit 5: heutige Zugehörigkeit aus Frist und Bezugszeit (horizon.ts `currentHorizonOf`).
  currentHorizon: RetirementHorizon | null;
  dueAt: string;
  koCount: number;
  openKoIds: string[];
  soleBearer: boolean;
  openGaps: number;
}
export interface RiskHorizonArea {
  category: string;
  managerId: string | null;
  criticality: AssessmentLevel | null;
  singleSource: boolean;
  koCount: number;
  bearers: RiskHorizonBearer[];
}
export interface RiskHorizonView {
  generatedAt: string;
  seesAll: boolean;
  areas: RiskHorizonArea[];
}

// produkt:20261013:lagebild-reale-werte-eingabe: die realen Eingangswerte der Wissensbewertung je
// Arbeitsbereich (Spiegel von services/management/src/lagebild-werte.ts und service.ts).
export type LagebildFeld = "hourlyRate" | "hoursSavedPerValidatedKo" | "reuseFactor";
export type LagebildHerkunft = "eigene_eingabe" | "gemessen";
export interface LagebildWert {
  wert: number;
  herkunft: LagebildHerkunft;
  beleg: string | null;
}
export interface LagebildWerte {
  bereich: string;
  zeitraumVon: string;
  zeitraumBis: string;
  werte: Record<LagebildFeld, LagebildWert | null>;
  version: number;
  anfrageId: string;
  geaendertAm: string;
  geaendertVon: string;
}
export interface LagebildBereich {
  bereich: string;
  name: string | null;
  darfSchreiben: boolean;
  werte: LagebildWerte | null;
  /** Ob der letzte Stand vom Betrachter selbst stammt (fremde Namen nennt die Fläche nicht). */
  vonMir: boolean;
  fakten: { validatedKos: number; totalKos: number; avgTrust: number; demoKos: number };
}
export interface LagebildWerteEingabe {
  zeitraumVon: string;
  zeitraumBis: string;
  werte: Record<LagebildFeld, LagebildWert | null>;
  basisVersion: number;
  anfrageId: string;
}

export interface ManagementSnapshot {
  generatedAt: string;
  overview: {
    totalKos: number;
    validated: number;
    open: number;
    openGaps: number;
    openConflicts: number;
    avgTrust: number;
    healthScore: number;
    healthBand: MgmtBand;
    // R-0736/R-0755: wie viele der gezählten Objekte Demodaten sind. Optional — ein älterer Server
    // liefert das Feld nicht, und dann behauptet die Fläche auch nichts darüber.
    demoKos?: number;
  };
  capital: { score: number; band: MgmtBand; parts: MgmtScorePart[] };
  valuationFacts: { validatedKos: number; totalKos: number; avgTrust: number };
  statement: {
    assets: number;
    riskItems: number;
    riskBreakdown: {
      singleSourceCategories: number;
      stale: number;
      openGaps: number;
      openConflicts: number;
    };
    net: number;
  };
  maturity: { stage: number; stageKey: string; progressPct: number };
  priorities: MgmtPriority[];
  recommendations: { key: string; severity: "hoch" | "mittel"; count: number }[];
  // Optional: ein Server ohne R-1657 liefert das Feld nicht; die Fläche zeigt dann keine Sprints.
  sprints?: MgmtSprint[];
  sprintAnalysis?: MgmtSprintAnalysis;
  house: MgmtHouseFloor[];
  houseFlow: MgmtHouseFlow;
  pilot: { days: number; created: number; validated: number }[];
}

// R-0768 / FR-EXT-05: ein Stockwerk je Fachgebiet; `domain: null` = ohne angegebenes Fachgebiet.
export interface MgmtHouseFloor {
  domain: string | null;
  koCount: number;
  validated: number;
  validatedRatio: number;
  authorCount: number;
  singleSource: boolean;
  fragile: boolean;
  imported: number;
}

// R-0768 / FR-EXT-05: Import → Haus → Ausgabe (Ausgabe = ausgabefähig, d. h. validiert).
export interface MgmtHouseFlow {
  imported: number;
  importedValidated: number;
  inHouse: number;
  secured: number;
  floors: number;
  fragileFloors: number;
  outputReady: number;
}

export interface StructureResult {
  title: string;
  statement: string;
  conditions: string[];
  measures: string[];
  tags: string[];
  confidence: number;
  // FR-STR-01: vom Modell vorgeschlagene Wissensart; fehlt beim Fallback oder ungültigem Modellwert.
  knowledgeType?: KnowledgeType;
  demo: boolean;
  // WP-D8: ehrliche Fallback-Ursache (nur bei demo:true) — "no-model" = kein Modell konfiguriert/aktiv,
  // "model-error" = Modell versucht, aber gescheitert (HTTP/Quota/Netz/Parse). WP-D10 (Fix 3):
  // "model-timeout" = Modell versucht, aber Zeitlimit überschritten. WP-SHIP9-S2: "confidential" =
  // Cloud-KI wegen vertraulichem Text ausgeschlossen (kein lokales Modell sprang ein). Die UI erklärt das Badge.
  fallbackReason?: "no-model" | "model-timeout" | "model-error" | "confidential";
}

// WP-D11: Ergebnis der Server-Konvertierung PPTX-Folien → PNG-data-URLs (Reihenfolge = Folien).
// WP-IC-4 (Schritt 4): KI-Gruppierung der eingegrenzten Import-Kandidaten. demo:true = ehrliche
// deterministische Themen-Gruppierung (Kennzeichnung „Ohne KI gruppiert" im UI).
export interface ImportGroupCandidate {
  id: string;
  title: string;
  textCodec?: "decoded";
  alreadyImported: boolean;
  // WP-SHIP9-S1b (bens GELB): offener Kandidat = „bereits zur Prüfung vorgemerkt" — eigener,
  // vom Import-Kennzeichen getrennter Zustand (Vorab-Abwahl wie bisher, ehrlich benannt).
  alreadyQueued: boolean;
  // WP-IC-6b: Quelle aktualisiert seit Import — wählbar als Aktualisierung (neue KO-Version im Review).
  sourceNewer: boolean;
  hints: string[]; // "already-imported" | "stale" | "short" (deterministische Qualitätshinweise)
}

export interface ImportGroupEntry {
  title: string;
  ids: string[];
  kind?: "catchall" | "no-theme";
}

export interface ImportGroupResponse {
  groups: ImportGroupEntry[];
  candidates: ImportGroupCandidate[];
  demo: boolean;
  // WP-SHIP7-FIX: Snapshot-Pin — jeder Apply-Batch desselben Laufs nutzt GENAU diese Datenbasis.
  snapshotToken: number;
  // WP-SHIP9-S1 (bens W2-Auflage): "confidential" = Cloud-KI konfiguriert und Policy cloud-geeignet,
  // aber wegen vertraulicher Kandidaten ausgeschlossen (kein lokales Modell sprang ein) — die UI
  // zeigt dafür einen spezifischen Grund am „Ohne KI gruppiert"-Badge. Additive Union.
  fallbackReason?: "no-model" | "model-timeout" | "model-error" | "confidential";
}

// WP-IC-4 (Schritt 5): Teil-Bilanz eines Übernahme-Batches (der Client aggregiert ehrlich).
// WP-SHIP7-FIX (Fix 3): alreadyQueued = idempotenter No-op (Kandidat war schon eingereiht) —
// zählt EHRLICH getrennt vom Import.
// F-0140 / K-20 (JOB 2970 D1): der ASYNCHRONE Importlauf auf der Leitung.
//
// Nicht zu verwechseln mit `ImportApplyResponse` darunter: das ist die SYNCHRONE Übernahme in die
// Prüfliste und liefert Zähler. Ein Lauf dagegen wird gestartet (202) und danach unter seiner
// Kennung gelesen — `services/app/src/routes/import-run-routes.ts:54-69` legt Feld für Feld fest,
// was nach aussen geht. Diese Typen bilden genau das ab, nichts darüber hinaus.
export interface ImportRunStartResponse {
  importId: string;
  status: string;
  /**
   * JOB 2970 D2: `true`, wenn der Server mit `409 IMPORT_ALREADY_RUNNING` geantwortet hat — dann
   * ist `importId` die Kennung des BEREITS laufenden Imports, nicht die eines neu gestarteten.
   * „Es läuft schon" ist keine Störung, sondern eine Auskunft; die Fläche zeigt daraufhin den
   * bestehenden Lauf, statt einen zweiten Start anzubieten.
   */
  alreadyRunning: boolean;
}

export interface ImportRunCounters {
  itemsTotal: number;
  itemsCreated: number;
  itemsBound: number;
  itemsSkipped: number;
  itemsFailed: number;
}

/**
 * R-0142 (Lauf 5): das Importergebnis EINES Wissensobjekts (`GET /admin/import/knowledge/:koId`).
 * Alles serverseitig gelesen; `null` heisst jeweils „liegt nicht vor", nie „leer".
 */
export interface ImportKnowledgeResult {
  knowledgeObjectId: string;
  source: {
    sourceRecordId: string;
    sourceSystem: string;
    externalId: string;
    sourceVersion: number;
    url: string | null;
    title: string;
    contentReferenceState: string;
    importedAt: string;
  } | null;
  run: ImportRunRecord | null;
  item: {
    ordinal: number;
    candidateItemId: string;
    knowledgeObjectId: string | null;
    /** `CREATED` · `BOUND` · `SKIPPED` · `FAILED` — gelesen, nie hergeleitet. */
    itemOutcome: string;
  } | null;
  /** `RELATION_NOT_AVAILABLE` (mit `null`) oder `AVAILABLE` (mit Kennungen). */
  knowledgeGapRelationState: string;
  knowledgeGapIds: string[] | null;
  /**
   * Lauf 5 R3: die offenen Lücken, für deren Frage die Antwortsuche dieses Wissen heranzieht —
   * redigiert wie `/api/gaps` (ohne Freigabe kein Fragetext). Fehlt ohne Lückenbezug.
   */
  knowledgeGaps?: { id: string; question: string; redacted?: boolean }[];
  /** Wie viele offene Lücken geprüft wurden; weniger als alle ⇒ die Liste ist eine Untergrenze. */
  knowledgeGapScope?: { checkedOpenGaps: number; openGaps: number } | null;
  /**
   * Lauf 5 R4: warum der Lückenbezug nicht erhoben werden konnte (`KI_ABGESCHALTET`,
   * `LUECKENBEZUG_FEHLER`). Fehlt, wenn er erhoben wurde oder kein Lückenport verdrahtet ist.
   */
  knowledgeGapUnavailableReason?: string;
}

export interface ImportRunRecord {
  importId: string;
  sourceSystem: string;
  externalId: string | null;
  sourceScope: string | null;
  requestedSourceVersion: string | null;
  /**
   * BEWUSST `string`, nicht die Neunerliste. Der Zustand wird GELESEN, nie hergeleitet; ein Wert,
   * den diese Fassung nicht kennt, muss durchkommen können, damit `importRunStateView` ihn
   * sichtbar als unbekannt benennen kann statt ihn wegzutypisieren.
   */
  status: string;
  sourceRecordId: string | null;
  startedAt: string;
  completedAt: string | null;
  failureCode: string | null;
  failureReason: string | null;
  counters: ImportRunCounters;
  /**
   * R-0162 (Runde 3): der Löschabgleich dieses Laufs, vom Server geliefert — nur Quell-Kennungen.
   * `null`/fehlend heisst: dieser Lauf trägt keinen (anderer Importweg oder Altlauf).
   */
  sourceSync?: {
    checked: boolean;
    reason: string | null;
    removed: string[];
    restored: string[];
    outsideScope: string[];
    unchecked: string[];
    /** R-0163 (Lauf 2): unveränderte Seiten mit angeglichenen Anhängen (fehlt bei Altläufen). */
    attachmentsUpdated?: string[];
    /** R-0162/R-0549 (Lauf 3 R2): unveränderte Seiten mit nachgezogener Quellrestriktion. */
    restrictionsUpdated?: string[];
    /** Lauf 3 R2: Seiten, deren Nachzug beim Schreiben scheiterte. */
    syncFailed?: string[];
    /** Lauf 3 R3: gelesene Seiten, deren Anhangsliste nicht vollständig übernommen wurde. */
    attachmentsIncomplete?: string[];
    /**
     * Lauf 3 R2 (Bens B6): die Gesamtzahl je Liste — die Listen sind gedeckelt, diese Zahlen nicht.
     * Die Anzeige zählt hiernach; fehlt das Feld (Altlauf), gilt die Listenlänge.
     */
    counts?: {
      removed: number;
      restored: number;
      outsideScope: number;
      unchecked: number;
      attachmentsUpdated: number;
      restrictionsUpdated: number;
      syncFailed: number;
      attachmentsIncomplete?: number;
    };
    listsTruncated?: boolean;
    neubewertungOffen?: string[];
    neubewertungOffenAnzahl?: number;
  } | null;
}

export interface ImportApplyResponse {
  imported: number;
  // WP-IC-6b: davon Aktualisierungen (Quelle war neuer als der Import — wird im Review als neue
  // Version des bestehenden KOs angenommen). Teilmenge von imported.
  updates: number;
  alreadyQueued: number;
  failed: { id: string; reason: string }[];
  notFound: string[];
  /**
   * JOB 3357 · L1 — DIE KENNUNG DES ÜBERNAHMELAUFS. ADDITIV, OPTIONAL, OHNE ERSATZWERT.
   *
   * Der Server sendet sie GENAU DANN, wenn er zu dieser Übernahme wirklich einen Lauf geführt hat
   * (`services/app/src/routes/confluence-import-routes.ts`, Apply-Route:
   * `...(uebernahmelauf !== null ? { importId: uebernahmelauf } : {})`); lesbar ist der Lauf danach
   * über `GET /api/admin/import/runs/:importId`. FEHLT das Feld, heißt das „kein Lauf" — diese
   * Aussage wird sichtbar benannt und darf nie zu einem Platzhalter, einem Strich oder einer
   * erfundenen Kennung werden (`tests/import-lauf-kennung/ohne-lauf-keine-kennung.test.tsx`).
   */
  importId?: string;
}

// WP-D-CLEAN: zweistufiges Testdaten-Aufräumen — Vorschau (Zähler, nichts passiert) bzw. Bilanz.
export interface ImportCleanupPreview {
  preview: true;
  candidates: number;
  importedKos: number;
  // WP-SHIP8-FIX (bens F2): bindet die Bestätigung an GENAU diese Zielmenge (stateless, SHA-256).
  digest: string;
  // WP-SHIP8-CLOSE-4 (bens ROT-1C): KOs einer LAUFENDEN Review-Aktion — nie Teil der Zielmenge.
  claimedKos: number;
  // WP-SHIP8-CLOSE-8 (bens ROT-1): Kandidaten mit schwebendem Aktionsbeleg — das Löschen lässt
  // sie fail-closed stehen (einziger Träger des Belegs).
  auditPendingCandidates: number;
  // Aufnahme gesamt-bestandsbereinigung (R-0124): davon erkannte Doppel-Kandidaten.
  duplicateCandidates: number;
}

export interface ImportCleanupResult {
  preview: false;
  removedCandidates: number;
  trashedKos: number;
  skipped: { id: string; reason: string }[];
  // WP-SHIP8-FIX (bens F1): die Mutationen sind passiert, nur der Abschluss-Audit schlug fehl.
  auditFailed: boolean;
  // WP-NIGHT-FIX (bens F2-TOCTOU): seit der Vorschau neu eingereihte Kandidaten — nicht angefasst.
  newCandidates: number;
  // WP-SHIP8-CLOSE-4 (bens ROT-1C): KOs einer LAUFENDEN Review-Aktion — nie getrasht, ehrlich beziffert.
  claimedKos: number;
  // WP-SHIP8-CLOSE-8 (bens ROT-1): Kandidaten mit schwebendem Aktionsbeleg — nicht entfernt,
  // ehrlich beziffert; ein späterer Lauf räumt sie nach gelungenem Beleg-Nachzug ab.
  auditPendingCandidates: number;
  // Aufnahme gesamt-bestandsbereinigung (R-0124): davon tatsächlich entfernte Doppel-Kandidaten.
  removedDuplicateCandidates: number;
}

// WP-B6: Bilanz eines geladenen Beispielpakets (idempotent — übersprungen = schon vorhanden).
export interface ExampleLoadResponse {
  package: "konflikte" | "bilder" | "qualitaet";
  created: number;
  skipped: number;
  // WP-SAMMEL21-FIX (bens Fix 1): ehrliche Teilbilanz der Konflikt-Anlage (konflikte-Paket).
  conflicts?: { created: number; skipped: number; failed: number };
}

// JOB 3277: Demopakete — auswählbar, mit Beschreibung und Umfang VOR dem Laden, paketbezogen
// zurücksetzbar und entfernbar. Der Drahtvertrag entspricht `DemoPackageUebersicht` bzw.
// `DemoPackageResult` in services/app/src/example-packages/demo-pakete.ts.
export interface DemoPackageTextDto {
  de: string;
  en: string;
  nl: string;
}

export interface DemoPackageInfo {
  id: string;
  /** Sprache der Paketinhalte (nicht die der Oberfläche). */
  language: string;
  /** Der Vertrag sagt es, die Fläche sagt es weiter: erfundene Demodaten. */
  fictional: boolean;
  title: DemoPackageTextDto;
  description: DemoPackageTextDto;
  /** Umfang: so viele Objekte legt das Paket an. */
  items: number;
  areas: string[];
  /** GEZÄHLTER Stand: so viele Objekte des Pakets liegen gerade im Bestand — Dubletten mitgezählt. */
  loaded: number;
  /** Davon überzählig (zwei Objekte auf denselben Baustein). */
  duplicates: number;
  /** Davon vom Ausgangszustand abweichend — was ein „Zurücksetzen" wiederherstellen würde. */
  edited: number;
  /** Davon mit Paketlauf-Registereintrag, und wie viele Läufe im Bestand vertreten sind. */
  registered: number;
  runs: number;
}

export interface DemoPackageListResponse {
  packages: DemoPackageInfo[];
}

export interface DemoPackageResult {
  package: string;
  /** `run_id` dieses Handgriffs; beim Entfernen `null`. */
  run: string | null;
  created: number;
  updated: number;
  skipped: number;
  removed: number;
  /** JOB 3277 R3: davon zugeordnete Nicht-Bausteine (Import-/Entwurfsobjekte der Vorführung). */
  removedAssigned: number;
  registered: number;
  duplicates: number;
  skippedInTrash: number;
  closedConflicts: number;
  closedDuplicates: number;
  failures: { key: string; grund: string }[];
}

/**
 * JOB 3277 R2/R3: die Vorschau vor dem Zurücksetzen/Entfernen — ALLE zugeordneten Objekte, jedes
 * mit seiner Behandlung und dem Grund. `art: null` heisst „nicht registriert" (Altbestand); solche
 * Objekte werden trotzdem behandelt, deshalb stehen sie mit ihrer Kennung in derselben Liste.
 */
export interface DemoPackagePreviewEntry {
  id: string;
  art: string | null;
  run: string | null;
  key: string | null;
  title: string;
  behandlung: "wiederherstellen" | "entfernen";
  grund: "baustein" | "dublette" | "zugeordnet";
  abweichungen: string[];
}

export interface DemoPackagePreview {
  package: string;
  /** JOB 3277 R4: die Aktion, deren Plan hier steht — Zurücksetzen und Entfernen unterscheiden sich. */
  aktion: "zuruecksetzen" | "entfernen";
  runs: string[];
  counts: Record<string, number>;
  entries: DemoPackagePreviewEntry[];
  /** Wie viele Bausteine neu angelegt würden. Beim Entfernen immer 0. */
  missing: number;
}

// ================================================================================================
// JOB 3326 · LESEVARIANTE — DIE GEKENNZEICHNETE LESEÜBERSETZUNG.
// ================================================================================================
//
// Sie steht NEBEN dem Wissensobjekt und nie an seiner Stelle: `Ko.title`/`Ko.statement` bleiben das
// Original, auch wenn eine Variante vorliegt. Wer die Variante zeigt, sagt es sichtbar dazu
// („Übersetzung · Original: EN") und bietet den Weg zurück zum Original an.

/** Die schmale Fassung für Listen und Vorschauen — ohne Fließtext. */
export interface LesevarianteKurz {
  koId: string;
  /** Sprache der Übersetzung. */
  lang: string;
  /** Sprache des ORIGINALS. Ist sie gleich der Oberflächensprache, wird die Variante nicht gezeigt. */
  originalLanguage: string;
  title: string;
  statement: string;
  /** z. B. `lokale Lieferung advisor-ict-en-v1` — keine Cloudübersetzung, kein Modellaufruf. */
  herkunft: string;
  /** Der Übersetzungsstand. Eine Variante ist NIE Freigabegegenstand. */
  status: string;
  /**
   * Das Original hat sich seit dem Ablegen dieser Übersetzung geändert (serverseitig gemessen,
   * nicht geraten). Ein erneutes Laden derselben Übersetzung nimmt dieses Kennzeichen NICHT weg.
   */
  originalGeaendert: boolean;
  /**
   * Ob die Zuordnung „diese Übersetzung gehört zu diesem Original" gegen den gelieferten
   * Quellabdruck BELEGT werden konnte. `unbestaetigt` heisst: der Beleg fehlt — nicht, dass die
   * Übersetzung falsch wäre. Die Fläche sagt es, statt es zu verschweigen.
   */
  quellabgleich: "bestaetigt" | "unbestaetigt";
  updatedAt: string;
  /** Peter Nr. 20 — s. `LesevarianteKennzeichnung`. Optional: ältere Antworten tragen es nicht. */
  originalquelle?: LesevarianteOriginalquelle | null;
  fassung?: LesevarianteFassung | null;
}

// ================================================================================================
// JOB 3363 · DIE KENNZEICHNUNG — DAS, WAS JEDE VARIANTE ÜBER SICH SAGEN MUSS.
// ================================================================================================
//
// Der Hinweis-Baustein (`components/LesevarianteHinweis.tsx`) verlangte bis hierher eine vollständige
// `LesevarianteKurz` — mitsamt `koId`. Für einen noch nicht angenommenen Import-Kandidaten gibt es
// die nicht, und eine erfundene wäre genau die Sorte Zahl, die sich später als Verweis ausgibt.
// Der Baustein braucht sie auch nie: er zeigt Originalsprache, Herkunft, den Freigabe-Satz und die
// zwei Vorbehalte. GENAU DIESE Felder stehen hier — damit dieselbe Kennzeichnung über einer
// gespeicherten KO-Variante UND über einer live aufgelösten Kandidatenvariante stehen kann, ohne
// zweite UI-Logik und ohne `as`-Umgehung.
export type LesevarianteKennzeichnung = Pick<
  LesevarianteKurz,
  "originalLanguage" | "herkunft" | "quellabgleich"
> & {
  /**
   * OPTIONAL, und das ist die Aussage: „Das Original hat sich seit der Übersetzung geändert" hängt
   * an einem Zeitpunkt — dem, an dem die Übersetzung abgelegt wurde. Eine Kandidatenvariante wird
   * bei jedem Blick neu aus der Lieferung aufgelöst; für sie gibt es diesen Zeitpunkt nicht, also
   * gibt es die Aussage nicht. Fehlt das Feld, steht der Vorbehalt nicht da — behauptet wird damit
   * nichts, weder das eine noch das andere.
   */
  originalGeaendert?: boolean;
  /**
   * Peter Nr. 20 (12.10.2026): das Original, zu dem die Übersetzung gehört. `null` ODER fehlend
   * heisst „nicht zugeordnet" — die Fläche sagt das ausdrücklich, statt eine Quelle zu erfinden.
   */
  originalquelle?: LesevarianteOriginalquelle | null;
  /** Peter Nr. 20: die belegte Fassung des Originals. `null`/fehlend = „Fassung nicht zugeordnet". */
  fassung?: LesevarianteFassung | null;
};

/** Spiegel von `Originalquelle` (services/app/src/lesevarianten.ts). */
export interface LesevarianteOriginalquelle {
  titel: string;
  provider: string | null;
  kennung: string | null;
  url: string | null;
  quellfassung: number | null;
}

/** Spiegel von `BelegteFassung` (services/app/src/lesevarianten.ts). */
export type LesevarianteFassung =
  | { art: "wissensobjekt"; version: number; abdruck: string }
  | { art: "quelle"; quellfassung: number };

/** Antwort der Widerspruchsmeldung — ein Protokolleintrag, keine Freigabe. */
export interface LesevariantenWiderspruchQuittung {
  gemeldet: true;
  gegenstand: "wissensobjekt" | "kandidat";
  ziel: string;
  lang: string;
  seq: number;
}

/**
 * JOB 3363 · Die LIVE aufgelöste Leseübersetzung eines Import-Kandidaten der Prüfkarte (Stufe 2).
 *
 * Sie trägt bewusst KEINE `koId`: der Kandidat ist noch kein Wissensobjekt (`koId` ist dort `null`,
 * bis jemand „Annehmen" drückt). Sie wird auch nicht gespeichert — der Server löst sie bei jedem
 * Abruf aus der lokalen Lieferung auf, über den echten Kandidaten und dessen Herkunftsanker.
 */
export interface KandidatenLesevariante {
  lang: string;
  /** Sprache des ORIGINALS. Ist sie gleich der Oberflächensprache, wird die Variante nicht gezeigt. */
  originalLanguage: string;
  title: string;
  statement: string;
  /**
   * Der übersetzte Fließtext. Die Prüfkarte ZEIGT ihn nicht: dort bleibt der ganze importierte
   * Seitentext das Original, weil er der Prüfgegenstand ist. Er dient als Tragfähigkeitsprüfung —
   * eine abgeschnittene Antwort ohne Fließtext gilt als keine Variante (`lib/lesevariante.ts`).
   */
  bodyHtml: string;
  /** z. B. `lokale Lieferung advisor-ict-en-v1` — keine Cloudübersetzung, kein Modellaufruf. */
  herkunft: string;
  /** Der Übersetzungsstand aus der Lieferung. Eine Variante ist NIE Freigabegegenstand. */
  status: string;
  /** Wie bei der gespeicherten Variante: ist die Zuordnung gegen den Quellabdruck BELEGT? */
  quellabgleich: "bestaetigt" | "unbestaetigt";
  // KEIN `originalGeaendert`: die Aussage ist für eine live aufgelöste Variante nicht beantwortbar
  // (s. `LesevarianteKennzeichnung`). Sie fehlt deshalb, statt mit `false` gefüllt zu werden.
  /** Peter Nr. 20 — s. `LesevarianteKennzeichnung`. */
  originalquelle?: LesevarianteOriginalquelle | null;
  fassung?: LesevarianteFassung | null;
}

/** Die volle Fassung für die Leseansicht. */
export interface Lesevariante extends LesevarianteKurz {
  bodyHtml: string;
  sourceBodySha256: string | null;
  originalSha256: string;
  uebersetzungSha256: string;
}

export interface LesevariantenUebersicht {
  lang: string;
  eintraege: LesevarianteKurz[];
}

/** Bilanz der Admin-Aktion „Übersetzungen für Paket laden" — idempotent, ehrlich gezählt. */
export interface LesevariantenLadeBilanz {
  paket: string;
  records: number;
  sprachen: string[];
  /** DATENSÄTZE mit mindestens einem gefundenen Wissensobjekt. */
  zugeordnet: number;
  /** OBJEKTE mit einer Variante — ein Datensatz kann zwei bedienen (Confluence-Kopie + Baustein). */
  objekte: number;
  ueberConfluence: number;
  ueberPaketschluessel: number;
  neu: number;
  aktualisiert: number;
  /** Objekte, deren Übersetzungstext sich in diesem Lauf wirklich geändert hat. */
  textGeaendert: string[];
  /** Datensätze ohne Wissensobjekt im Bestand — BENANNT, nicht nur gezählt. */
  nichtZugeordnet: string[];
  /** Objekte, deren Original nach diesem Lauf nicht mehr zur Übersetzung passt (Warnung steht). */
  originalGeaendert: string[];
  quellabgleichBestaetigt: number;
  quellabgleichUnbestaetigt: number;
  ohneText: string[];
}

export interface SlideConvertResponse {
  slides: string[];
  slideCount: number;
  // WP-D11b (Blocker 2): ehrliche Zähler der serverseitigen Ausgabe-Deckelung.
  converted: number; // = slideCount (übernommene Folien)
  droppedOversize: number; // Einzel-PNG über dem Deckel — serverseitig verworfen, nie geladen
  droppedByBudget: number; // Gesamtgrenze aller PNGs erreicht — restliche Folien verworfen
  truncated: boolean; // Präsentation hatte mehr als maxSlides Folien (harte Kappung, ehrlich)
  truncatedByBudget: boolean; // = droppedByBudget > 0
  maxSlides: number;
}

// WP-BILD-1c: KI-Bildbeschreibung als VORSCHLAG für die Bild-Fußnote. Ohne funktionierendes
// Vision-Modell ehrlich text null + fallbackReason (gleiche Ursachen wie StructureResult) —
// es gibt NIE eine Pseudo-Beschreibung, nichts wird automatisch gespeichert.
export interface DescribeImageResult {
  text: string | null;
  demo: boolean;
  // WP-SHIP9-S2: "confidential" additiv — Cloud-Vision wegen vertraulichem Bild ausgeschlossen.
  fallbackReason?: "no-model" | "model-timeout" | "model-error" | "confidential";
  // WP-BILD-1f (Pedi 22.07.): true, wenn der Vorschlag mit umgebendem Dokument-Kontext erzeugt wurde
  // (die UI kennzeichnet ihn dann als „mit Dokument-Kontext erzeugt").
  withContext?: boolean;
  // ============================================================================================
  // JOB 1164 · D1 (TV1 Stufe 1): der Titelvorschlag auf dem Draht — ADDITIV und OPTIONAL.
  // ============================================================================================
  //
  // WAS DIE OBERFLÄCHE HEUTE DAMIT MACHT: nichts. Es gibt keinen Leser. Das Feld reist, damit
  // Stufe 2 den Renderer bauen kann, ohne den Draht erneut anzufassen — es ist ausdrücklich
  // Vorarbeit und KEIN sichtbarer Nutzen. Fehlt es (älterer Server, kein ableitbarer Titel),
  // bleibt alles wie bisher; die Oberfläche behauptet dann nichts.
  //
  // ABWESEND HEISST „KEIN VORSCHLAG". Der Server setzt das Feld ausschließlich im Erfolgsfall
  // (services/reasoner/src/service.ts, `mitTitelVorschlag`). Ein Leser muss also nie zwischen
  // „fehlt" und „leer" unterscheiden — es gibt nur das eine.
  //
  // WARUM DIE FORM HIER WIEDERHOLT STEHT: `apps/web/src` darf nicht aus `services/` importieren —
  // der webbuild-Stage im Dockerfile kopiert NUR `apps/web`, ein solcher Import bricht den
  // Produktions-Build (dieselbe Grenze wie bei `REASONER_TASKS` oben und bei `DRAFT_LIMITS`).
  // Gegen die stille Drift tritt `tests/reasoner/job1164-wiretyp-dienstgrenze.test.ts` an: er
  // vergleicht beide Formen im Quelltext und wird rot, sobald eine Seite wandert.
  titelVorschlag?:
    | { titel: string; grund: "abgeleitet" }
    | { titel: null; grund: "kein_text" | "demo" | "vertraulich" | "leer" };
}

// WP-VIP2-GATE (bens P1): /api/reasoner/status ist abstrahiert — nur Verfügbarkeit + STUFE
// (cloud/local/deterministic), kein Provider-/Modellname mehr (der lebt in der ECHTEN Admin-Sicht
// ReasonerConfigStatus hinter users.manage — WP-VIP2-GATE-2 Fix 3). Die KI-Pille braucht genau diese zwei Felder.
export interface ReasonerStatus {
  active: boolean;
  mode: "cloud" | "local" | "deterministic";
  // PAKET 2 (D-AISTATE, Pedi 23.07.): ehrlicher Erreichbarkeits-Zustand — „active" nur, wenn ein
  // Modell zuletzt WIRKLICH geantwortet hat (nicht nur konfiguriert). Optional für Rückwärtskompat
  // mit älteren Fixtures/Antworten; fehlt es, behandeln die Badges es wie „unverified".
  reachable?: "none" | "unverified" | "active" | "unreachable";
  // PAKET 3 (D-AISTATE, bens V4): abstrakte per-Task-Nutzbarkeit (nur true/false je Aufgabe, KEIN
  // Provider-/Modellname). Fehlt sie (alte Antwort), fällt der Hook auf den globalen Status zurück.
  // JOB 615 D7: geschlossen auf die acht bekannten Aufgaben, aber PARTIELL — ein älterer Server
  // darf die Karte weglassen oder nur einen Teil senden (Rückwärtskompatibilität), ein unbekannter
  // Schlüssel ist dagegen ein Typfehler statt eines stillen `undefined`.
  tasks?: Partial<Record<ReasonerTask, boolean>>;
  // AUFTRAG-mega67 BLOCK G (Pedi 30.07.), Wortlaut geschärft in mega71 Block D (bens B2-Ehrlichkeit):
  // die Cloud KANN für DIESE Aufgabe kostenpflichtig verwendet werden — ein Cloud-Modell liegt in
  // ihrer Kette. Eine MÖGLICHKEIT, keine Abrechnungstatsache: bei `reachable: "unverified"`, für
  // vertrauliche Eingaben (Egress-Wächter) und bei Laufzeit-Rückfällen entstehen trotz true ggf.
  // keine Kosten (Serverseite: build-app.ts an den Status-Routen). Bewusst getrennt von `tasks`:
  // das ist NUTZBARKEIT und wird auch vom kostenlosen lokalen Modell erfüllt. Weiterhin nur ein
  // Boolean, kein Provider-/Modellname (vip2-gate). Fehlt es (alte Antwort), behauptet die
  // Oberfläche nichts.
  // JOB 615 D7: dieselbe geschlossene, partielle Form wie `tasks` — aus demselben Grund.
  billable?: Partial<Record<ReasonerTask, boolean>>;
  // D5: der Administrator hat den KI-Frageweg abgeschaltet (gespeicherte Adminwahl). Getrennt von
  // `tasks`/`reachable`, die auch bei einer Störung `false` werden — die Fläche sagt die beiden
  // Lagen verschieden. Fehlt es (alter Server), behauptet die Oberfläche keine Abschaltung.
  kiAbgeschaltet?: boolean;
  // R-0305/R-1099 (Ben, Nacharbeit 2): das separat gewählte Zweitmodell KANN die Gegenüberstellung
  // kostenpflichtig machen — auch bei lokaler Erstantwort. Dieselbe Lesart wie `billable`; fehlt es
  // (alter Server), behauptet die Oberfläche dafür nichts.
  zweitmeinungBillable?: boolean;
  // Auftrag gesamt-ki-freigaberegeln (R-0606): der wirksame Stand der zentralen Adminfreigabe für
  // öffentliche KI — `blockiert` (Vorgabe), `frei` (Grundfreigabe) oder `frei_vertraulich` (beide
  // Freigaben). Gelesen von der Kopfzeile. Fehlt es (alter Server), zeigt sie nichts an.
  extern?: "blockiert" | "frei" | "frei_vertraulich";
}

// SCRUM-166: read-only Provider-/Model-Konfiguration (nur Metadaten, keine Secrets).
export type ReasonerConfigMode = "model" | "fallback" | "demo";
// WP-BILD-1c: describe (KI-Bildbeschreibungs-Vorschlag) als weitere KI-Aufgabe.
//
// JOB 615 D7: DIESELBEN acht Aufgaben wie der Server — und `group` war hier zuvor NICHT dabei.
// Die Union führte sieben Werte, während `REASONER_TASKS` serverseitig acht kennt; eine gültige
// Serverantwort war der Oberfläche damit unbekannt.
//
// WARUM DIE LISTE HIER STEHT UND NICHT IMPORTIERT WIRD: Der Produktcode unter `apps/web/src` darf
// nicht aus `services/` importieren — der webbuild-Stage im Dockerfile kopiert NUR `apps/web`, ein
// solcher Import bricht den Produktions-Build. Diese Grenze ist im Bestand festgehalten
// (`tests/capture/draft-limits-shared.test.ts`, „AUFTRAG-mega8 Block A“) und in `tools/build`
// begründet. Derselbe Fall wurde dort für `DRAFT_LIMITS` bereits so gelöst: beide Seiten halten die
// Werte selbst, und ein Wächtertest vergleicht sie Wert für Wert. Für die Aufgabenliste tut das
// `tests/reasoner/job615-public-status-task-contract.test.ts` — er wird rot, sobald eine Seite
// wandert, ohne dass die andere nachgezogen wird.
export const REASONER_TASKS = [
  "structure",
  "assist",
  "interview",
  "answer",
  "select",
  "extract",
  "describe",
  "group",
] as const;

// Abgeleitet, nicht abgeschrieben — die Union kann nicht mehr hinter der Liste zurückbleiben.
export type ReasonerTask = (typeof REASONER_TASKS)[number];

// Aufnahme gesamt-ki-laufprotokoll (Ben R1 B2): die Laufarten des Protokolls — die acht Aufgaben der
// KI-Zuordnung plus die vier Modellwege, die über die globale Wahl laufen. Spiegel der Union
// `ModelRunTask` in `services/model-runs/src/types.ts`; gebunden durch
// `tests/ki-aufgabenarten/aufgabenarten-eine-wahrheit.test.ts`. R-1657: `gaps` (Lückenerkennung).
export const MODEL_RUN_TASKS = [
  ...REASONER_TASKS,
  "enrich",
  "conflict",
  "duplicate",
  "probe",
  "gaps",
  // produkt:20261009:referenzki-pruefdienst (REF-02): die Referenzprüfung der Quellenbelege.
  "referenz",
] as const;

// JOB 3134 (KI-WAHL): die beiden externen Anbieter sind eigene Auswahlwerte. Dieselbe Liste wie
// `services/reasoner/src/types.ts` (`REASONER_CLOUD_ANBIETER`) — hier gehalten und nicht importiert,
// aus demselben Grund wie `REASONER_TASKS` oben; `tests/ki-anbieterwahl` vergleicht beide Seiten.
export const REASONER_CLOUD_ANBIETER = ["openai", "anthropic"] as const;
export type ReasonerCloudAnbieter = (typeof REASONER_CLOUD_ANBIETER)[number];

// Die Auswahlwerte der KI-Karte — genau die, die der Server als AKTIV kennt (`ReasonerAktiveWahl`).
// `cloud`/`model` sind abgelöst; kommen sie aus einem Altbestand, meldet der Server sie als migriert.
export type ReasonerAktiveWahl = "auto" | ReasonerCloudAnbieter | "local" | "deterministic";

// Was die Karte über EINEN externen Anbieter erfährt — Metadaten, nie ein Schlüssel. `grund` steht
// nur, wenn der Anbieter nicht eingerichtet ist (Env-Namen, z. B. „OPENAI_API_KEY fehlt.").
export interface ReasonerCloudAnbieterStatus {
  configured: boolean;
  name?: string;
  model?: string;
  grund?: string;
}

// R-0702: die Herkunft je KI-Zugang — WORTGLEICH zu `ReasonerZugangHerkunft` in
// `services/reasoner/src/types.ts`. Geliefert von der zentralen Zugangsverwaltung des Servers
// (`anbieter-herkunft.ts`); die Fläche rät sie nicht mehr aus der Modellkennung.
// `behauptet` = Angabe des Anbieters, nicht geprüft · `geprueft` = belegter Nachweis ·
// `unbekannt` = keine Angabe (dann `land: null`).
export type ReasonerHerkunftNachweis = "geprueft" | "behauptet" | "unbekannt";

export interface ReasonerZugangHerkunft {
  land: string | null;
  nachweis: ReasonerHerkunftNachweis;
}

// R-0299: WORTGLEICH zu `ReasonerModellWissensstand` / `ReasonerBetreiberKarte` in
// `services/reasoner/src/types.ts`. Der Wissensstand kommt NUR aus belegten Herstellerangaben;
// fehlt der Beleg, ist er `unbekannt`, und `quellenbedarf` nennt die fehlende Quelle.
export interface ReasonerModellWissensstand {
  stand: string | null;
  nachweis: "belegt" | "unbekannt";
  quelle: string | null;
  abgerufen: string | null;
  quellenbedarf: string | null;
}

export interface ReasonerBetreiberKarte {
  zugang: ReasonerCloudAnbieter | "local" | null;
  betreiber: string | null;
  modell: string | null;
  herkunft: ReasonerZugangHerkunft | null;
  wissensstand: ReasonerModellWissensstand | null;
  verfuegbarkeit: ReasonerKiVerfuegbarkeit | null;
}

// Ben nacharbeit-7/-9: WORTGLEICH zum Server — was über die Erreichbarkeit des zuerst gerufenen
// Glieds BEKANNT ist. „unerreichbar" heißt: zuletzt gescheitert, der nächste Lauf versucht es erneut.
export type ReasonerKiVerfuegbarkeit = "erreichbar" | "ungeprueft" | "unerreichbar";

// R-0599: WORTGLEICH zu `ReasonerKiLage` (Server) — die KI-Lage der Kopfzeile, für jeden
// angemeldeten Nutzer (GET /api/ki-lage). Ohne Modellnamen, ohne Schlüssel.
export interface ReasonerKiLage {
  modus: "extern" | "intern" | "keine";
  anbieter: ReasonerCloudAnbieter | "local" | null;
  anbieterName: string | null;
  herkunft: ReasonerZugangHerkunft | null;
  verfuegbarkeit: ReasonerKiVerfuegbarkeit | null;
  zuletztBestaetigtAm?: string;
}

// Welcher abgelöste Wert wohin überführt wurde — nachvollziehbar, nicht still.
export interface ReasonerWahlMigration {
  von: "model" | "cloud";
  nach: ReasonerAktiveWahl;
}

export interface ReasonerConfigStatus {
  provider: string;
  model?: string;
  configured: boolean;
  mode: ReasonerConfigMode;
  fallbackAvailable: boolean;
  // mega52 D1: Niederländisch ist eine eigene Reasoner-Sprache.
  supportsLocales: ("de" | "en" | "nl")[];
  tasks: ReasonerTask[];
  // KI-Verwaltung v1 (02.07.2026): Zuordnung + effektiver Modus je Aufgabe.
  taskConfig: {
    global: string;
    perTask: Record<string, string>;
    // KI-WAHL-BETRIEBSABNAHME · Antwort 29: die Wahl je Schutzstufe („deterministic" = Keine KI).
    // Fehlt sie, gilt für jede Stufe die Aufgabenwahl.
    proSchutzstufe?: Partial<Record<ReasonerSchutzstufe, string>>;
  };
  effective: Record<string, "model" | "deterministic">;
  // SCRUM-424: eigener lokaler LLM + welche KI je Aufgabe zuerst arbeitet.
  cloudConfigured: boolean;
  localConfigured: boolean;
  localProvider?: string;
  effectiveProvider: Record<string, "cloud" | "local" | "deterministic">;
  // JOB 3134: dieselbe Auflösung mit dem NAMEN des externen Anbieters (openai/anthropic) statt der
  // Stufe „cloud". Optional, weil ein älterer Server sie nicht sendet — dann bleibt es bei der Stufe.
  effectiveAnbieter?: Record<string, ReasonerCloudAnbieter | "local" | "deterministic">;
  // JOB 3134: die beiden externen Anbieter einzeln — eingerichtet oder nicht, und warum nicht.
  cloudProviders?: Record<ReasonerCloudAnbieter, ReasonerCloudAnbieterStatus>;
  // R-0702: Herkunft je Zugang mit Nachweisstufe. Optional — ein älterer Server sendet sie nicht,
  // dann zeigt die Fläche „Herkunft unbekannt" statt zu raten.
  herkunft?: Record<ReasonerCloudAnbieter | "local", ReasonerZugangHerkunft>;
  // R-0299: Betreiber und Wissensstand des gerade antwortenden Modells (Karte in der KI-Verwaltung).
  betreiber?: ReasonerBetreiberKarte;
  // JOB 3134: der Anbieter hinter „Auto" (der erste eingerichtete); null, wenn keiner eingerichtet.
  autoAnbieter?: ReasonerCloudAnbieter | null;
  // JOB 3134: nachvollziehbare Migration abgelöster Werte (`cloud`/`model`) — nur solange die
  // wirksame Zuordnung daraus besteht.
  migration?: {
    global?: ReasonerWahlMigration;
    perTask: Partial<Record<ReasonerTask, ReasonerWahlMigration>>;
  };
  persisted: boolean;
  // SCRUM-525 P.5 (WP-C): Herkunft der wirksamen Zuordnung. Bei "env" ist sie per Deploy-ENV
  // (KLARWERK_REASONER_POLICY) festgelegt — die Karte sperrt dann die Auswahl und sagt es, statt ein
  // PUT zu erlauben, das der Server ohnehin mit 409 beantwortet. Optional für ältere Antworten.
  policySource?: "env" | "db" | "default";
}

// KI-WAHL-BETRIEBSABNAHME · Antwort 13: wer je Aufgabe tatsächlich arbeitet — die Antwort von
// `GET /api/reasoner/ausfuehrung` (jeder Angemeldete mit Leserecht). Wortgleich zu
// `ReasonerAusfuehrung` in `services/reasoner/src/types.ts`; geheimnisfrei.
export type ReasonerSchutzstufe = "intern" | "vertraulich" | "streng_vertraulich";
export type ReasonerAusfuehrer = ReasonerCloudAnbieter | "local" | "deterministic";
export type ReasonerAusfuehrungsEinschraenkung =
  | "freigabe_fehlt"
  | "vertraulich_ohne_cloud"
  | "ki_abgeschaltet"
  | "nicht_erreichbar";
export interface ReasonerAusfuehrung {
  ausfuehrer: ReasonerAusfuehrer;
  gewaehlt: ReasonerAusfuehrer;
  verfuegbar: boolean;
  einschraenkungen: ReasonerAusfuehrungsEinschraenkung[];
  keineKiFuer: ReasonerSchutzstufe[];
  // BEN, Nacharbeit 10: der tatsächliche Ausführer je Stufe (dieselbe Auflösung wie der Lauf).
  // Optional nur für Antworten älterer Server; fehlt es, bleibt die Anzeige bei `ausfuehrer`.
  jeStufe?: Record<ReasonerSchutzstufe, ReasonerAusfuehrer>;
  // BEN, Nacharbeit 11: Verfügbarkeit je Stufe aus derselben Stufenkette.
  verfuegbarJeStufe?: Record<ReasonerSchutzstufe, boolean>;
  stufenAbweichend?: boolean;
}
export interface ReasonerAusfuehrungAntwort {
  aufgaben: Partial<Record<ReasonerTask, ReasonerAusfuehrung>>;
}

// JOB 3420 (UX-10b): die Fehlerklassen, die der Server misst — WORTGLEICH zu `ModelFailureClass` in
// `services/reasoner/src/model-errors.ts`. Hier ausgeschrieben und nicht importiert, aus demselben
// Grund wie `REASONER_TASKS` oben: `apps/web/src` darf nicht aus `services/` importieren.
// "unknown" ist der EHRLICHE Rückfall für einen uneingeordneten Fehler und darf von der Fläche nicht
// als Ursache ausgegeben werden (s. `apps/web/src/lib/kiTestBefund.ts`).
export type ModelFailureClass = "timeout" | "http" | "network" | "parse" | "unknown";

// produkt:20261009:referenzki-adminauswahl (REF-03): der Einstieg „Referenzprüfung" — wortgleich
// zu `GET /api/reasoner/referenzpruefung` (`services/app/src/routes/reasoner-routes.ts`).
export type ReferenzWahl = "openai" | "anthropic" | "local";
export type ReferenzOptionZustand =
  | "nicht_eingerichtet"
  | "ausgeschaltet"
  | "nicht_verfuegbar"
  | "konfiguriert"
  | "letzte_pruefung_erfolgreich"
  | "letzte_pruefung_fehlgeschlagen";
export type ReferenzOptionSperre =
  | "ki_abgeschaltet"
  | "keine_freigabe_externe_verarbeitung"
  | "nicht_erreichbar"
  | "kein_pruefmodell";

export interface ReferenzFunktionscheck {
  wahl: ReferenzWahl;
  zeit: string;
  anbieter: string;
  modell: string | null;
  ergebnis: "erfolgreich" | "fehlgeschlagen";
  grund: string | null;
  modellaufruf: boolean;
  dauerMs: number;
  verbrauch: { eingabe: number; ausgabe: number } | null;
  kosten: { betrag: number; waehrung: string; preisstand: string } | null;
  richtlinie: string;
  fiktiv: true;
  /** Nur in der Antwort des Checks: ob er im Audit gespeichert wurde. */
  gespeichert?: boolean;
}

export interface ReferenzOption {
  wahl: ReferenzWahl;
  art: "intern" | "oeffentlich";
  anbieter: string | null;
  modell: string | null;
  eingerichtet: boolean;
  erlaubt: boolean;
  rang: number | null;
  sperre: ReferenzOptionSperre | null;
  gleichWieAntwortmodell: boolean;
  zustand: ReferenzOptionZustand;
  letzteFunktionspruefung: ReferenzFunktionscheck | null;
}

export interface ReferenzVerwaltung {
  liste: ReferenzWahl[];
  optionen: ReferenzOption[];
  antwortmodell: { anbieter: string; modell: string | null } | null;
  freigabe: { oeffentlicheKi: boolean; vertraulicheInhalte: boolean };
  unabhaengigVerfuegbar: boolean;
  policySource: ReasonerConfigStatus["policySource"];
  kiAbgeschaltet: boolean;
  grenzen: {
    richtlinie: string;
    zeitlimitMs: number;
    antwortMaxToken: number;
    postenMax: number;
    eingabeMaxZeichen: number;
    erneutMax: number;
    automatischeWiederholung: false;
  };
  preise: { hinterlegt: boolean; waehrung?: string; preisstand?: string; fehler?: string };
}

// Key-Test (Pedi 02.07.): Ergebnis des echten Mini-Modellaufrufs (ehrlich, kein Secret).
export interface ReasonerProbeResult {
  ok: boolean;
  provider: string;
  mode: "model" | "deterministic";
  detail: string;
  at: string;
  // JOB 3134: welcher externe Anbieter geprüft wurde (der aus der gespeicherten globalen Wahl);
  // fehlt es, wurde keiner geprüft und `detail` sagt, warum.
  anbieter?: ReasonerCloudAnbieter;
  // JOB 3420 (UX-10b): die vom Server GEMESSENE Ursache eines Scheiterns — gesetzt nur im `catch`
  // von `probe()`/`probeLocal()` (`services/reasoner/src/service.ts`). Fehlt `fehlerklasse`, wurde
  // die Ursache nicht gemessen (frühe Rückgabe, älterer Server); das ist ausdrücklich etwas anderes
  // als `"unknown"`. Keines der drei Felder trägt je ein Geheimnis: `anbieterGrund` ist die vom
  // Anbieter selbst gelieferte, gekappte Begründung, unverändert durchgereicht.
  fehlerklasse?: ModelFailureClass;
  status?: number;
  anbieterGrund?: string;
}

// SCRUM-493: End-to-End-Selbsttest der Konflikterkennung (Modell antwortet + liefert kollision).
export interface ConflictSelfTestResult {
  ok: boolean;
  code: "ok" | "no_model" | "no_conflict" | "conflict_without_kollision";
  provider: string;
  mode: "model" | "deterministic";
  conflictCreated: boolean;
  hasKollision: boolean;
  streitwertAWoertlich: boolean | null;
  streitwertBWoertlich: boolean | null;
  streitpunkt: string | null;
  messageKey: string;
}

// SCRUM-494: Ergebnis des Duplikat-Selbsttests (analog Konflikt-Selbsttest).
export interface DuplicateSelfTestResult {
  ok: boolean;
  code: "ok" | "no_model" | "no_duplicate";
  provider: string;
  mode: "model" | "deterministic";
  duplicateCreated: boolean;
  relation: string | null;
  messageKey: string;
}

export interface AssistResult {
  text: string;
  demo: boolean;
}

// SCRUM-386: kundeneigene KI-Assist-Funktion (Preset) — Name in der Palette, Anweisung
// an den vorhandenen assist-Task. Vom Admin gepflegt; die Anweisung ist am ?-HelpTip
// transparent sichtbar (G-3: keine versteckten Prompts).
export interface AssistPreset {
  id: string;
  name: string;
  instruction: string;
}

// PMO-FEA-0006: Wissenspunkt aus einem Dokument — mit wörtlicher Belegstelle (G-2).
export interface ExtractedPoint {
  title: string;
  summary: string;
  sourceExcerpt: string;
}

// PMO-FEA-0006: Extraktions-Ergebnis. Ohne Modell: points leer + ehrliche note (keine Fake-Punkte).
export interface ExtractResult {
  points: ExtractedPoint[];
  note: string | null;
  demo: boolean;
  // JOB 3366: der belegte Abbruchbefund des Anbieters. Er ist NICHT `note`: `note` leitet die
  // Unvollständigkeit aus einem gescheiterten JSON-Parser ab, dieses Feld ist die Meldung des
  // Anbieters selbst. Ist es gesetzt, zeigt die Fläche den belegten Hinweis statt der Ableitung.
  abgeschnitten?: AbbruchBefund;
  // R-0157/R-1070: nie ausgewertete Dokumentteile. Steht auch in `note`, bleibt aber sichtbar,
  // wenn die Fläche die abgeleitete `note` wegen `abgeschnitten` ausblendet.
  ungelesenerRest?: string;
}

// SCRUM-426: Public-KI-Anreicherung (Modellwissen) — extern/ungeprüft; leer + demo=true ohne Modell.
export interface EnrichResult {
  text: string;
  provider: string;
  demo: boolean;
}

// SCRUM-132: reasoner-getriebenes Interview (stateless: Antworten rein, nächste Frage raus).
export interface InterviewResult {
  question: string | null;
  done: boolean;
  draft: StructureResult;
  demo: boolean;
  // KI-WAHL-BETRIEBSABNAHME · N-0087: nur bei `demo: true` — warum feste Ersatzfragen kamen.
  fallbackReason?: "no-model" | "model-timeout" | "model-error" | "confidential";
  // AUFNAHME 20260922 · WISSEN-INTERVIEW: nur im Fragebaum gesetzt — Spiegel von
  // `services/reasoner/src/types.ts` (InterviewResult).
  node?: InterviewNodeId | null;
  sufficient?: boolean;
  gaps?: { value: number; open: InterviewNodeId[] };
  mirror?: { node: InterviewNodeId; text: string } | null;
  depth?: { node: InterviewNodeId; text: string }[];
  // R-0088: ungeprüfte Recherche-Prüfpunkte des Modells zum Fachthema (nur mit KI-Schlüssel).
  research?: InterviewResearchPoint[];
}

// R-0088: ein Recherche-Prüfpunkt (Spiegel von services/reasoner/src/types.ts).
export interface InterviewResearchPoint {
  node: InterviewNodeId;
  hint: string;
  // Bens Befund nacharbeit-6: jeder Prüfpunkt stammt aus einer abgerufenen Quelle.
  source: { title: string; url: string; snippet?: string };
}

// AUFNAHME 20260922 · WISSEN-INTERVIEW: die Knoten des Fragebaums (Spiegel des Servers).
export type InterviewNodeId =
  | "kern"
  | "bedingung"
  | "massnahme"
  | "schwelle"
  | "ausnahme"
  | "warum"
  | "alternativen"
  | "geltung"
  | "risiko"
  | "herkunft"
  | "stichworte";

// SCRUM-181: Rückgabe des admin-getriebenen Demo-Seeds (ehrlich: seeded vs. skipped).
export interface DemoSeedResult {
  skipped: boolean;
  users: number;
  kos: number;
  validated: number;
  gaps: number;
  conflicts: number;
  // SCRUM-487: erkannte Duplikate (reifen-Paar) — >0 nur mit online-Reasoner, offline ehrlich 0.
  duplicates: number;
  pendingRevalidation: number;
  attachments: number;
  // AUFTRAG-mega64 Block A: die Einmalkennwörter der in DIESEM Ladevorgang neu angelegten
  // Demo-Konten. Sie kommen genau einmal, in dieser Antwort — der Server hat sie danach nur noch
  // als Prüfwert. Die Oberfläche zeigt sie deshalb SOFORT und sagt, dass es das einzige Mal ist.
  // Optional, weil ein übersprungener Ladevorgang keine anlegt und weil Bestandsserver das Feld
  // nicht kennen.
  einmalkennwoerter?: Array<{ email: string; kennwort: string }>;
}

// Audit-P4 (SCRUM-398): Live-Wall — „frisch gesichert / hat heute geholfen" (read-only).
export interface LiveWall {
  // PMO-FEA-0003: ohne Autorenkennung — eine Person nennt die Wand nur mit Zustimmung (`validated`).
  saved: Array<{
    koId: string;
    title: string;
    at: string;
    status: "offen" | "validiert";
  }>;
  helped: Array<{ koId: string; title: string; at: string }>;
  helpedToday: number;
  // PMO-FEA-0003: neues validiertes Wissen; `name` und `foto` (Daten-URL) nur bei wirksamer
  // Zustimmung der Person. Optional, weil Bestandsserver das Feld nicht kennen.
  validated?: Array<{ koId: string; title: string; at: string; name?: string; foto?: string }>;
}

export interface LiveWallConsent {
  nameConsent: boolean;
  // PMO-FEA-0003: hat dieses Konto ein Foto hinterlegt? `photo` nur zur eigenen Vorschau.
  photoConsent?: boolean;
  photo?: string;
}

// R-0894: `escalation` = eskalierter Wahrheitskonflikt, `return` = Rückgabe zur Nacharbeit an die
// verantwortliche Person (Spiegel von services/app/src/notification-feed.ts).
export type NotificationKind =
  | "conflict"
  | "escalation"
  | "duplicate"
  | "gap"
  | "assignment"
  | "return"
  | "impact"
  | "kenntnisnahme"
  | "loeschantrag"
  // aufnahme:20260922:gesamt-wissen-frische: Fristerinnerung, Wochenvorlage, Prüfanforderung.
  | "frische"
  | "reklamation"
  | "veroeffentlichung"
  // produkt:20261010:wissenskreislauf-schliessen: Vorgang einer Wissenslücke (Unterart `lueckenArt`).
  | "luecke"
  // produkt:20261007:klara-erinnerungen-kalender: zugestellte persönliche Erinnerung (`erinnerungArt`).
  | "erinnerung";

// R-1089: der Meldeweg „Antwort falsch / Quelle passt nicht". Eigenständig getippt wie der Rest
// dieser Datei — apps/web importiert nicht über die Modulgrenze nach services.
export type AntwortMeldeGrund = "antwort-falsch" | "quelle-passt-nicht";

export interface AntwortMeldungQuittung {
  meldungId: string;
  koId: string;
  koTitle: string;
  grund: AntwortMeldeGrund;
  at: string;
  // Wohin die Meldung ging — benannte verantwortliche Person oder ersatzweise der Autor. Wer das
  // ist, sagt die Quittung bewusst nicht. `niemand`: „Quelle fehlt" ohne Quelle — offen ohne
  // Zuständigkeit.
  zugestelltAn: "owner" | "author-fallback" | "niemand";
  bereitsGemeldet: boolean;
  // produkt:20261010:antwort-beanstandung-korrektur: nur bei der Beanstandung einer Aussage.
  beanstandung?: {
    vorgangId: string;
    answerId: string | null;
    aussageId: string;
    aussageFingerabdruck: string;
    koVersion: number | null;
    fundstelleId: string | null;
    quelleFehlt: boolean;
    zusammengefuehrt: boolean;
    zustaendigkeit: "zugeordnet" | "offen";
  };
}

/** Die Beanstandung einer konkreten Aussage (`POST /api/ask/report`, Felder `aussage`/`begruendung`). */
export interface AntwortBeanstandung {
  aussage: { aussageId: string; text: string; fundstelleId?: string; quelleFehlt?: true };
  begruendung: string;
}

// produkt:20261009:referenzki-quellenbelege (REF-01): Spiegel des Teils von `AussagenBeleg`
// (services/ask/src/aussage-fundstellen.ts), den die Fragenseite für die Beanstandung braucht.
export interface AntwortAussagenBeleg {
  // REF-04 (K7): der Fingerabdruck des ausgelieferten Antworttexts; ein älterer Server sendet ihn nicht.
  antwortFingerabdruck?: string;
  aussagen: {
    aussageId: string;
    text: string;
    deckung: "belegt" | "teilweise" | "unbelegt";
    teile: {
      fundstellen: {
        art?: "intern" | "extern";
        fundstelleId: string;
        koId: string;
        koVersion: number;
        auszug: string;
      }[];
    }[];
  }[];
}

export interface Notification {
  id: string;
  kind: NotificationKind;
  title: string;
  at: string;
  // SCRUM-363: bei „assignment" das Quell-KO (sonst nicht gesetzt).
  koId?: string;
  // Audit-P3 (SCRUM-397): serverseitiger Gelesen-Status (pro Nutzer, überlebt Neustart).
  seen?: boolean;
  // FUNKE-FIX3 P0 (bens Blocker B): true → Gap-Fragetext serverseitig zurückgehalten; die Glocke
  // zeigt dann NUR die neutrale Bezeichnung (topbar.notifGapRedacted), nie den Fragetext.
  redacted?: boolean;
  // Kenntnisnahme: angeforderte Fassung, Erinnerung und abgelaufene Frist (nur bei diesem `kind`).
  fassung?: number;
  erinnerung?: boolean;
  ueberfaellig?: boolean;
  // Löschantrag (R-0661): die Frist der Verwalteraufgabe; `ueberfaellig` gilt dort ebenso.
  fristBis?: string;
  // R-1089: Meldegrund und Meldungsnummer (nur bei `kind: "reklamation"`).
  grund?: AntwortMeldeGrund;
  meldungId?: string;
  // aufnahme:20260922:gesamt-wissen-frische: Unterart einer `frische`-Meldung (R-0248/R-0266/R-1635).
  frischeArt?: "frist" | "vorlage" | "anlage";
  // Veröffentlichung: neu oder Aktualisierung, und ob hervorgehoben gemeldet (nur bei diesem `kind`).
  art?: "neu" | "aktualisierung";
  hervorgehoben?: boolean;
  // produkt:20261010:wissenskreislauf-schliessen: Unterart und Lücke einer `luecke`-Meldung.
  lueckenArt?: "geloest" | "rueckfrage" | "rueckfrage_beantwortet" | "zurueckgewiesen";
  gapId?: string;
  // produkt:20261007:klara-erinnerungen-kalender: Unterart, Erinnerung, erfasste Termine, nachgeholt
  // und das Ergebnis einer Aufgabenprüfung (nur bei `kind: "erinnerung"`).
  erinnerungArt?: "erinnerung" | "verpasst" | "zusammenfassung" | "uebersprungen" | "handlung";
  // EQF-07-K09: bei `handlung` der Grund (Schlüssel `klaraerinnerung.grund.*`).
  erinnerungGrund?: string;
  erinnerungId?: string;
  termine?: string[];
  nachgeholt?: boolean;
  pruefung?: { art: "aufgabe"; status: string } | null;
  // AW-18: die bestellte Zusammenfassung der eigenen Quelle (nur `inhalt_zusammenfassen`).
  erinnerungZusammenfassung?:
    | { status: "erstellt"; text: string; ki: boolean }
    | { status: "nicht_verfuegbar" };
  // EQF-07: das tatsächliche Ergebnis einer Routine (Bericht in „Meine Notizen“).
  erinnerungRoutine?: { status: "erstellt" | "teilweise"; notizId: string; offen: number };
  // ADMIN-12: die tägliche Zusammenfassung gewöhnlicher Veröffentlichungen eines Tages (ohne `koId`).
  zusammenfassung?: {
    tag: string;
    anzahl: number;
    eintraege: Array<{
      vermerkId: string;
      koId: string;
      title: string;
      fassung: number;
      art: "neu" | "aktualisierung";
    }>;
  };
}

// AUFTRAG-mega46 Block F: die Betriebsschalter, die die Oberfläche erfahren darf — AUSSCHLIESSLICH
// Ja/Nein. Die Namen sind Fachnamen, keine Umgebungsvariablen (der Server übersetzt; siehe
// services/app/src/feature-flags.ts). BEWUSST hier eigenständig getippt und nicht aus services
// importiert: apps/web darf die Modulgrenze nach services nicht überschreiten.
// AUFTRAG-mega69 Block H: `confluenceImport` steht hier NICHT mehr. Erhoben (mega69, kalibriert an
// den echten Lesern `FeatureGate feature="demodaten"` und `useFeatures().data?.features?.…`): kein
// einziger Frontend-Leser — die Zugangs-Fläche (ImportAccessPanel) liest den aussagekräftigeren
// `enabled` der Zugangsroute, der auch bei NICHT registrierten Import-Routen antwortet. Ein
// typisierter Schlüssel ohne Leser ist eine Vertragsbehauptung ohne Fläche. Serverseitig bleibt der
// Schalter die notwendige Wahrheit (feature-flags.ts, Routen-Registrierung) und wird in
// /api/features weiter gemeldet — ein zusätzlicher, hier untypisierter Payload-Schlüssel ist im
// Partial-Vertrag zulässig und wird von niemandem gelesen.
// R-1975 / R-0791 (I27): `herkunft` und `expertMatching` stehen aus demselben Grund NICHT mehr hier.
// Beide waren typisiert, aber kein Frontend-Code las sie — dieselbe stille Zusage ohne Wirkung wie
// `confluenceImport` vor mega69. Wo die Oberfläche ihre Wirkung tatsächlich erfährt (oder dass es
// keine Fläche gibt), steht je Schalter im Leserregister
// `tests/funktionsschalter/schalter-leser.test.ts`. Es wird rot, sobald hier ein Name ohne echten
// Leser steht oder der Server einen Schalter meldet, den das Register nicht einordnet.
export type FeatureName =
  // AUFTRAG-mega61: die zwei Notausschalter. Ihre Vorgabe ist AN (Server: feature-flags.ts) — sie
  // sperren nichts, sie erlauben nur das Abschalten einer Pflichtfläche, wenn sie im Betrieb stört.
  // AUFTRAG-mega62 Block A: `hinweisbanner` deckt BEIDE Flächen des Hinweises — den Banner in der
  // Anwendungshülle UND denselben Text auf der Anmeldemaske. Vorher nur die erste; ein
  // Notausschalter für die Hälfte ist eine unwahre Auskunft.
  | "rechtsseiten"
  | "hinweisbanner"
  // AUFTRAG-mega64 Block A: das Demodaten-Laden. Vorgabe AUS, fail-closed — ein Werkzeug, das
  // Konten anlegt, ist keine Grundausstattung. Ohne diesen Schalter existiert die Route nicht
  // (services/app/src/routes/admin-routes.ts), und der Knopf erscheint deshalb auch nicht.
  | "demodaten"
  // R-0570 / Entscheidung zu Frage 14: die anonyme Vorführung mit erfundenen Inhalten. Vorgabe AUS;
  // steht auch in der Teilmenge VOR der Anmeldung, weil sie sich nur an Unangemeldete richtet.
  | "vorfuehrung";

// AUFTRAG-mega61: `Partial`, weil ein UNANGEMELDETER Aufrufer nur die Teilmenge bekommt, deren
// Fläche vor der Anmeldung erreichbar ist (rechtsseiten, hinweisbanner). Ein fehlender Schlüssel
// wird vom einzigen Leser (`FeatureGate`) wie „aus“ gewertet — dieselbe fail-closed Regel wie
// „noch nicht geladen“ und „Server hat nicht geantwortet“.
export type FeatureFlags = Partial<Record<FeatureName, boolean>>;

// ================================================================================================
// AUFTRAG-mega67 BLOCK C/D — der Zugangs-Zustand EINES Import-Systems.
// ================================================================================================
// Was hier NICHT steht, ist der eigentliche Punkt: kein Wert, kein Maskenfeld, keine Länge. Der Typ
// trägt gar keinen Platz, in den ein Geheimnis passen würde (s. services/confluence/src/
// credential-state.ts).
//
// JOB-924 D6: `lastConnectedAt` ist NICHT mehr immer null. Der frühere Satz an dieser Stelle („es
// gibt im Bestand keinen Ort, der einen erfolgreichen Kontakt festhält") war überholt — den Ort
// gibt es seit AUFTRAG-144: `ImportRun.completedAt` bei Status `COMPLETED`. Der Server liefert
// jetzt den jüngsten gültigen dieser Zeitpunkte, unverändert als ISO-Zeichenkette. `null` bleibt
// eine AUSSAGE und kein Platzhalter: „es ist kein erfolgreicher Lauf belegt."
export interface ImportAccessStatus {
  system: string;
  /**
   * Ist der Import eingeschaltet? Freigegeben (Umgebung) UND vom Betreiber eingeschaltet — genau
   * das, was die Import-Routen am Server durchsetzen.
   */
  enabled: boolean;
  /**
   * R-0134 / R-1005: die zwei Teile von `enabled` (nur Confluence). `freigegeben` = Umgebung der
   * Installation, `an` = Betreiberschalter (über `PUT /api/import/confluence/schalter` umlegbar).
   * Fehlt, wenn der Server keinen Betreiberschalter kennt.
   */
  betreiber?: { freigegeben: boolean; an: boolean };
  /** Je Variable: benannt, und ob sie steht. Niemals ihr Wert. */
  credentials: { name: string; present: boolean }[];
  /** Kämen damit Zugangsdaten zustande? (Nicht: sind sie gültig — das wüsste nur ein Aufruf.) */
  credentialsUsable: boolean;
  // R-0166: `invalid-auth-mode` = KLARWERK_CONFLUENCE_AUTH trägt einen unbekannten Anmeldeweg.
  blocker: "missing" | "insecure-base-url" | "invalid-auth-mode" | null;
  lastConnectedAt: string | null;
  /**
   * ADMIN-02: der zuletzt festgehaltene Verbindungstest — getrennt vom letzten Importerfolg.
   * Fehlt er (ältere Server), gilt dasselbe wie `null`: keiner belegt.
   */
  letzterVerbindungstest?: Verbindungsnachweis | null;
}

/** ADMIN-02: die Importliste (`GET /api/admin/import/runs`). */
export interface ImportRunListe {
  /** `false`: diese Ablage kann nicht auflisten — eine leere Liste hiesse dann nichts. */
  verfuegbar: boolean;
  limit: number;
  /** Hält der Lauf fest, wer ihn ausgelöst hat? Heute nein — die Fläche sagt das ausdrücklich. */
  ausloeserFestgehalten: boolean;
  runs: ImportRunRecord[];
}

// ================================================================================================
// JOB 4025 · KUNDENBETRIEB-BACKUP — DIE SICHERUNGSAUSKUNFT ALS CLIENT-TYP.
// ================================================================================================
//
// Zeichengleicher Spiegel dessen, was `GET /api/admin/sicherungen` sendet
// (`services/app/src/routes/admin-routes.ts`). Die drei Zustände stehen bewusst als VEREINIGUNG und
// nicht als ein Objekt mit optionalen Feldern: nur so kann `sicherungen` im Fehlerfall gar nicht
// erst gelesen werden. „Unbekannt" darf nie wie „keine" aussehen — und was der Typ im Fehlerfall
// nicht trägt, kann die Fläche auch nicht versehentlich als leere Liste zeichnen.
export interface SicherungsEintrag {
  /** Der Basisname, wie `backup.sh:40` ihn schreibt (`klarwerk-<STAMP>.dump`). */
  datei: string;
  /** Aus dem Namen geparst (`backup.sh:39`, UTC). `null` = der Name trägt keinen gültigen Stempel. */
  zeitpunktUtc: string | null;
  /** `null` = die Größe war nicht messbar (etwa ein Verweis ins Leere) — ausdrücklich nicht 0. */
  groesseBytes: number | null;
  /**
   * Sidecar vorhanden UND formgerecht UND auf genau diesen Endnamen lautend (`backup.sh:82`).
   *
   * DAS IST DIE GANZE AUSSAGE — und sie ist schwächer, als der Name vermuten lässt: der Dump wird
   * nicht gelesen, sein Hash nicht gebildet, nichts verglichen. Eine formgerechte Sidecar mit
   * FALSCHEM Hash ergibt hier `true` (Prüferbefund Runde 5, festgehalten in
   * `tests/kundenbetrieb-sicherung/sicherungen-auskunft.test.ts`, S9). Die Fläche sagt deshalb
   * „Prüfsummendatei vorhanden" und nirgends „geprüft"/„verified".
   */
  beglaubigt: boolean;
  /** Nur bei `beglaubigt`; sonst `null`. Der Wert AUS der Sidecar, kein nachgerechneter. */
  pruefsumme: string | null;
  /**
   * JOB 4109 — die wievielte Sicherung DIESER SEKUNDE der Name bezeichnet.
   *
   * `1` beim Grundnamen, `NN` beim Suffixnamen `klarwerk-<STAMP>_NN.dump`, den `backup.sh:413` bei
   * mehreren Läufen in derselben Sekunde vergibt. `null` = der Name trägt keinen gültigen Stempel
   * (`zeitpunktUtc` ist dann ebenfalls `null`): über die Reihenfolge innerhalb der Sekunde ist
   * nichts bekannt, und Unbekanntes wird nie zu „1".
   *
   * DIE FLÄCHE RECHNET NICHTS AUS DEM DATEINAMEN NACH, sie liest dieses Feld — eine zweite
   * Auslegung derselben Namensregel würde von der ersten wegdriften.
   */
  folgeNummer: number | null;
}

/**
 * PETER-20261011-P08 — die Vorschau des Firmenresets, wie `GET /api/admin/factory-reset` sie im
 * Desktopbetrieb mitliefert (services/app/src/routes/admin-routes.ts, `FirmenresetVorschau`).
 */
export interface FirmenresetVorschau {
  /** Die Ausführung verlangt genau diese Kennung zurück; hat sich der Bestand bewegt, löscht sie nichts. */
  kennung: string;
  entfernt: {
    wissensobjekte: number;
    offeneFragen: number;
    weitereEintraege: number;
    ablagen: string[];
  };
  erhalten: { benutzerkonten: number; woerterbuch: number; protokolleintraege: number };
}

/**
 * P08-AC05: wie sich das angemeldete Konto bestätigt. `erforderlich` = Konto ohne lokales Passwort
 * (reines SSO): statt zweier Passwörter zwei passende SSO-Wiederanmeldungen; `bestaetigt` zählt die
 * in dieser Sitzung gültig bestätigten Schritte (0–2). Optional, damit ältere Prüfstände gelten.
 */
export interface FirmenresetSsoStand {
  erforderlich: boolean;
  eingerichtet: boolean;
  bestaetigt: number;
}

export type FirmenresetStatus =
  | { available: false }
  | { available: true; vorschau: FirmenresetVorschau; sso?: FirmenresetSsoStand };

export interface FirmenresetAuftrag {
  kennung: string;
  bestaetigt: true;
  /** Leer bei einem SSO-Konto — dort zählen die zwei Wiederanmeldungen dieser Sitzung. */
  passwort1: string;
  passwort2: string;
}

export type SicherungenAuskunft = (
  | {
      zustand: "gelesen";
      verzeichnis: string;
      gelesenUtc: string;
      sicherungen: SicherungsEintrag[];
    }
  | { zustand: "kein_verzeichnis"; verzeichnis: string; gelesenUtc: string }
  | { zustand: "unlesbar"; verzeichnis: string; gelesenUtc: string; grund: string }
) & {
  /**
   * ADMIN-13 — die vier Schutzwege derselben Lesung. Optional nur, damit ältere Prüfstände ohne das
   * Feld weiter gelten; der Server sendet es in jedem der drei Zustände.
   */
  schutzwege?: Schutzwege;
  /**
   * produkt:20261010:poc-wiederherstellung-export — was die Sicherung je Bereich enthält, gebunden an
   * die laufende Fassung. Optional für Teilaufbauten ohne Fassungsangabe.
   */
  umfang?: SicherungsUmfang;
};

// ================================================================================================
// produkt:20261010:poc-wiederherstellung-export — DER SICHERUNGSUMFANG JE BEREICH.
// Spiegel von `services/app/src/sicherungsumfang.ts`; Titel, Grund und Folge übersetzt die Fläche.
// ================================================================================================
export type UmfangZustand = "im_dump" | "ausgeschlossen" | "nicht_vorhanden";
export type UmfangBeleg =
  | "belegt"
  | "zeilen_gleich"
  | "abweichend"
  | "nicht_gemessen"
  | "kein_beleg";
export interface SicherungsUmfangBereich {
  id: string;
  art: "kern" | "assistenz";
  zustand: UmfangZustand;
  tabellen: string[];
  beleg: UmfangBeleg;
}
export interface SicherungsUmfang {
  produkt: { version: string; commit: string };
  tabellenImDump: number;
  bereiche: SicherungsUmfangBereich[];
}

// ================================================================================================
// ADMIN-13 · DIE VIER SCHUTZWEGE — Spiegel von `services/app/src/routes/admin-routes.ts`.
// ================================================================================================
//
// Exportdatei, Backup-Lauf, Papierkorb und Restore-Nachweis sind verschiedene Schutzwege mit
// verschiedenen Belegen. Jeder hat hier seinen eigenen Befund; `unbekannt` trägt immer einen Grund.
// Grün für einen Restore heißt `restore.zustand === "erfolg"` und entsteht am Server allein aus einem
// vollständigen Drillprotokoll — nie aus einem Archiv oder einer Prüfsummendatei.
export type SchutzwegUnbekanntGrund =
  | "kein_verzeichnis"
  | "unlesbar"
  | "fehlt"
  | "ungueltig"
  | "kein_protokoll"
  | "protokoll_unlesbar";
export interface SchutzwegUnbekannt {
  zustand: "unbekannt";
  grund: SchutzwegUnbekanntGrund;
}

export interface SicherungsLaufBefund {
  zustand: "erfolg" | "fehler";
  zeitUtc: string | null;
  exitcode: number | null;
  /** Der Satz aus `letzter-lauf.json` (Skriptsprache Deutsch), am Server von Zugangsdaten befreit. */
  grund: string;
  datei: string | null;
}

export type VergleichZustand = "gleich" | "abweichend" | "nicht_gemessen";
export interface VergleichKategorie {
  zustand: VergleichZustand;
  tabellen: { tabelle: string; dump: number | null; datenbank: number | null }[];
}
export type PruefsummenZustand = "passt" | "abweichend" | "fehlt" | "ungueltig" | "nicht_geprueft";

export interface RestoreDrillBefund {
  zustand: "erfolg" | "teilweise" | "fehler";
  /** Fehlende Nachweise einer bestandenen Probe (Kennungen) — Grund für `teilweise`. */
  luecken: string[];
  /** Widersprüche im Protokoll (Kennungen) — Grund für `fehler` trotz behauptetem Erfolg. */
  widersprueche: string[];
  beginnUtc: string | null;
  zeitUtc: string | null;
  exitcode: number;
  grund: string;
  sicherung: string | null;
  sicherungZeitpunktUtc: string | null;
  pruefsumme: { zustand: PruefsummenZustand; sha256: string | null };
  ziel: string | null;
  vergleich: {
    beitraege: VergleichKategorie;
    anhaenge: VergleichKategorie & { belegeOhneAnhang: number | null };
    beziehungen: VergleichKategorie;
    rechte: VergleichKategorie & { rollenDump: string | null; rollenDatenbank: string | null };
    /**
     * produkt:20261010:poc-wiederherstellung-export — private Assistenzspeicher. Optional: ältere
     * Server senden das Feld nicht; ein älteres Protokoll ergibt am Server `nicht_gemessen`.
     */
    assistenz?: VergleichKategorie;
  };
  wissensnachweis: string | null;
}

export interface ExportSpur {
  zeitUtc: string;
  format: string | null;
  anzahl: number | null;
  gesamt: number;
}
export interface ExportBefund {
  zustand: "vorhanden" | "keiner";
  bibliothek: ExportSpur | null;
  auditkette: ExportSpur | null;
}

export interface PapierkorbBefund {
  zustand: "gelesen";
  anzahl: number;
  aufbewahrungTage: number;
  naechsteEndloeschungUtc: string | null;
  ereignisseProtokolliert: boolean;
  letzteWiederherstellungUtc: string | null;
  letzteEndloeschungUtc: string | null;
}

export interface Schutzwege {
  verzeichnisQuelle: "BACKUP_DIR" | "vorgabe";
  letzterLauf: SicherungsLaufBefund | SchutzwegUnbekannt;
  restore: RestoreDrillBefund | SchutzwegUnbekannt;
  export: ExportBefund | SchutzwegUnbekannt;
  papierkorb: PapierkorbBefund | SchutzwegUnbekannt;
}

// ==================================================================================================
// AUFNAHME 20260922 · GESAMT-BESTANDSRESET — der Drahtvertrag des administrativen Aufrufs.
// ==================================================================================================
//
// Gegenstück: `services/app/src/bestandsreset-dienst.ts` (Vorschau, Befund) und
// `services/app/src/routes/admin-routes.ts` (`GET|POST /api/admin/bestandsreset`).

export type BestandsresetZustand =
  | "RUNNING"
  | "OK"
  | "ROLLED_BACK"
  | "ROLLED_BACK_BY_CRASH"
  | "COMMITTED_AUDIT_MISSING"
  | "INCONSISTENT";

export interface BestandsresetBefund {
  zustand: BestandsresetZustand;
  /** Steht der Bestand noch auf seinem Stand vor dem Reset? `undefined` = nicht aussagbar. */
  bestandIstP0?: boolean;
  erfolgMeldbar: boolean;
  begruendung: string;
}

export interface BestandsresetVorschau {
  geloescht: { tabelle: string; zeilen: number }[];
  wissensobjekte: number;
  papierkorb: number;
  erhalten: { konten: number; begriffe: number };
  /** Muss beim Ausführen unverändert zurückgegeben werden — sonst läuft nichts. */
  kennung: string;
}

export type BestandsresetAuskunft =
  | { verfuegbar: false }
  | { verfuegbar: true; vorschau: BestandsresetVorschau; letzterLauf: BestandsresetBefund | null };

export interface BestandsresetAuftrag {
  passwort: string;
  passwortWiederholung: string;
  folgenBestaetigt: boolean;
  vorschauKennung: string;
}

export interface BestandsresetErgebnis {
  ok: true;
  laufId: string;
  befund: BestandsresetBefund;
  protokolliert: boolean;
}

// ==================================================================================================
// JOB 4154 · WIKI-GESAMTANWEISUNG — DER DRAHTVERTRAG DER ANWEISUNG.
// ==================================================================================================
//
// Additiv. Die Gegenstücke stehen in `services/knowledge-object/src/gesamtanweisung-types.ts`; die
// Begründungen wohnen dort, damit sie nicht zweimal gepflegt werden. HIER stehen nur die Zusagen,
// die die Oberfläche beim Lesen braucht — insbesondere: WELCHE Felder `null` sein dürfen und was
// das dann heisst.
//
// DIE NULLBAREN FELDER SIND VERTRAG UND KEIN VERSEHEN (Lehre 03.09., JOB 3027/3025/3037): die
// Fläche muss „unbekannt" von „0"/„leer" unterscheiden können. Wer hier ein `| null` wegnimmt,
// nimmt der Oberfläche die Möglichkeit, ehrlich zu sein.

/** Der Lebenslauf. `entschieden` entsteht NUR aus einer menschlichen Entscheidung. */
export type AnweisungStand = "entwurf" | "vorgelegt" | "entschieden" | "abgelehnt";

/**
 * Das Ergebnis eines Vergleichs.
 *
 * `unveraendert` heisst unverändert — nicht richtig, nicht geprüft, nicht freigegeben.
 * `unbekannt` ist ein eigener Wert und darf in der Anzeige nie mit `unveraendert` zusammenfallen.
 */
export type Auswirkung = "unveraendert" | "geaendert" | "unbekannt";

export type VergleichsFeld =
  | "kopf"
  | "geltung"
  | "voraussetzungen"
  | "bausteinbestand"
  | "reihenfolge"
  | "fassung"
  | "tabellenueberschriften"
  | "abbildungen";

/** `null` heisst UNBEKANNT. `[]` heisst „keine" — das sind zwei verschiedene Auskünfte. */
export interface BausteinInhalt {
  tabellenUeberschriften: string[] | null;
  abbildungen: string[] | null;
  geltung: string | null;
}

export interface BausteinHerkunft {
  titel: string;
  autor: string;
  /** `null` = zu dieser Fassung gibt es kein Datum. Nicht ersatzweise das Anlagedatum. */
  fassungAm: string | null;
  status: string;
}

export interface BausteinLesestand {
  id: string;
  position: number;
  koId: string;
  /** Die GEBUNDENE Fassung — nicht die heutige. */
  koVersion: number;
  nachweisHash: string | null;
  voraussetzung: string | null;
  /** `null` = die gebundene Fassung ist nicht auffindbar; es wird nicht ausgewichen. */
  herkunft: BausteinHerkunft | null;
  /**
   * JOB 4233 · Der Text GENAU der gebundenen Fassung (Server: `BausteinLesestand.rumpfHtml`).
   *
   * `null` = UNBEKANNT: die Fassung ist nicht auffindbar oder trägt keinen Rumpf. Die Fläche zeigt
   * dafür einen eigenen Satz, nie einen leeren Kasten und nie die heutige Fassung.
   *
   * OPTIONAL, und das ist eine Aussage über den Draht und keine Bequemlichkeit: eine Antwort ohne
   * dieses Feld ist genauso „unbekannt" wie `null` — sie ist nur älter. Die Fläche liest deshalb
   * `rumpfHtml ?? null` und behandelt beides gleich; „fehlt" wird nie zu „leer".
   */
  rumpfHtml?: string | null;
  aktuelleKoVersion: number | null;
  /** Steht DANEBEN, ersetzt nie. `null` = es gibt keine neuere Fassung. */
  aktualisierungsvorschlag: { aufVersion: number } | null;
  inhalt: BausteinInhalt;
  /**
   * QUELLENÄNDERUNGEN · hochgeladene Dateien der gebundenen Fassung — Momentaufnahmen.
   * `null` und ein fehlendes Feld heissen UNBEKANNT, `[]` heisst „keine".
   */
  momentaufnahmen?: Momentaufnahme[] | null;
  /**
   * AW03-K02 · die Quellabschnitte der gebundenen Fassung (Server: `BausteinLesestand.quellabschnitte`).
   * `null` = unbekannt; ein fehlendes Feld kommt von einem älteren Server und wird nicht gedeutet.
   */
  quellabschnitte?: Quellabschnitt[] | null;
}

/** AW03-K02 · ein öffnbarer Quellabschnitt (Server: `knowledge-object/src/quellabschnitt.ts`). */
export interface Quellabschnitt {
  ankerId: string | null;
  bezeichnung: string;
  anbieter: string | null;
  quellId: string | null;
  quellfassung: number | null;
  quellrevision: string | null;
  url: string | null;
  fundstelle: string | null;
  stand: "geprueft" | "ungeprueft";
}

/** Eine hochgeladene Datei: Stand des Hochladens, ohne Verbindung zum Original. */
export interface Momentaufnahme {
  bezeichnung: string;
  erfasstAm: string | null;
}

/**
 * QUELLENÄNDERUNGEN · das Ergebnis der letzten Änderungsprüfung (Server: `PruefErgebnis`).
 * Nur `aktuell` darf als „aktuell" gezeigt werden — `fehlgeschlagen` und `unvollstaendig` nie.
 */
export type PruefErgebnis =
  | "aktuell"
  | "aenderungen_gefunden"
  | "fehlgeschlagen"
  | "unvollstaendig"
  | "keine_quellen";

export interface Aenderungspruefung {
  /** Wann nach neueren Fassungen gesehen wurde. `null` = unbekannt. */
  pruefzeitpunkt: string | null;
  ergebnis: PruefErgebnis;
  gefundeneAenderungen: number;
  fehlgeschlageneQuellen: number;
  /** Eine automatische Überwachung ist nicht eingerichtet — der Server sagt es selbst. */
  ueberwachung: "nicht_eingerichtet";
}

/** Ein bewusst übernommener Fassungswechsel (aus der Historie der Anleitung). */
export interface UebernommeneAenderung {
  bausteinId: string;
  vonFassung: number;
  aufFassung: number;
  anweisungVersion: number;
  uebernommenAm: string;
}

/** Drahtform von `AnweisungEntscheidung` (`gesamtanweisung-types.ts`). `von` ist eine Kontokennung. */
export interface AnweisungEntscheidung {
  ergebnis: "angenommen" | "abgelehnt";
  von: string;
  am: string;
  version: number;
}

export interface AnweisungLesestand {
  id: string;
  titel: string;
  zweck: string;
  geltungsbereich: string;
  voraussetzungen: string;
  stand: AnweisungStand;
  version: number;
  urheber: string;
  erstelltAm: string;
  geaendertAm: string;
  /**
   * STATUS-FREIGABE · die festgehaltene letzte Entscheidung (wer, wann, welche Fassung). Fehlt sie,
   * ist nichts festgehalten — die Fläche nennt dann keine Person und keine geratene.
   */
  entscheidung?: AnweisungEntscheidung;
  /** NUR die zugänglichen Bausteine. Ein verborgener steht hier gar nicht, auch nicht leer. */
  bausteine: BausteinLesestand[];
  unvollstaendig: boolean;
  verborgeneBausteine: number;
  /** Der Lückenvermerk vom Server — die Fläche erfindet keinen grünen Haken. */
  pruefanbindung: "nicht_angebunden";
  /**
   * QUELLENÄNDERUNGEN · optional, weil ältere Antworten sie nicht tragen. Fehlt sie, zeigt die Fläche
   * GAR KEINE Prüfaussage — schon gar nicht „aktuell".
   */
  aenderungspruefung?: Aenderungspruefung;
  /** `null` = Historie nicht lesbar (unbekannt), `[]` = keine Übernahme. */
  uebernommeneAenderungen?: UebernommeneAenderung[] | null;
}

export interface VergleichsBefund {
  feld: VergleichsFeld;
  /** `null` = die Anweisung selbst. */
  bausteinId: string | null;
  auswirkung: Auswirkung;
  hinweis: string;
}

export interface AnweisungVergleich {
  anweisungId: string;
  vonVersion: number;
  bisVersion: number;
  gesamt: Auswirkung;
  befunde: VergleichsBefund[];
  /** Wie viele Befunde unbestimmbar blieben. Sie werden nie weggerundet. */
  unbekannte: number;
}

export interface AnweisungBaustein {
  id: string;
  position: number;
  koId: string;
  koVersion: number;
  nachweisHash: string | null;
  voraussetzung?: string;
}

/** Die Antwort jedes SCHREIBENDEN Wegs: der Bestand, wie er jetzt ist — samt neuer `version`. */
export interface Anweisung {
  id: string;
  titel: string;
  zweck: string;
  geltungsbereich: string;
  voraussetzungen: string;
  bausteine: AnweisungBaustein[];
  stand: AnweisungStand;
  version: number;
  urheber: string;
  erstelltAm: string;
  geaendertAm: string;
  entscheidung?: AnweisungEntscheidung;
}

export interface AnweisungKopfEingabe {
  titel?: string;
  zweck?: string;
  geltungsbereich?: string;
  voraussetzungen?: string;
}

export interface AnweisungStaende {
  staende: number[];
}

// ================================================================================================
// WIKI-BEARBEITUNGSRESERVIERUNG · DER BEARBEITUNGSHINWEIS (`/api/kos/:id/bearbeitungen`).
// ================================================================================================
//
// Ein HINWEIS, keine Sperre: er sagt, dass jemand den Eintrag gerade bearbeitet, und bis wann der
// Hinweis ohne Erneuerung gilt. Über das Speichern entscheidet er nichts — das bleibt beim
// bedingten Schreibzugriff (`expectedVersion`). Alle Zeitpunkte sind SERVERZEIT; `jetzt` ist die
// Uhr, an der der Server die Antwort entschieden hat.

/** Eine laufende Bearbeitung. `sitzung` steht nur bei der eigenen da. */
export interface LaufendeBearbeitung {
  /** Die vorhandene sichtbare Nutzerbezeichnung — keine E-Mail, kein Kontakt. */
  name: string;
  eigen: boolean;
  sitzung?: string;
  seit: string;
  bis: string;
}

/** Der Takt, den der Server vorgibt — die Oberfläche richtet ihre Erneuerung danach. */
interface BearbeitungsTakt {
  jetzt: string;
  ablaufSekunden: number;
  erneuernSekunden: number;
}

export interface BearbeitungsLage extends BearbeitungsTakt {
  bearbeitungen: LaufendeBearbeitung[];
}

export interface BearbeitungsMeldung extends BearbeitungsTakt {
  bearbeitung: LaufendeBearbeitung;
}

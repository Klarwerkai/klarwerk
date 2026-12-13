import { createHash } from "node:crypto";
import type { ReasonerLocale } from "../../reasoner";
import type { AnswerCheckState } from "./answer-evidence";

// FR-ASK-05 / SCRUM-115: Priorität einer Wissenslücke. Default "mittel".
export type GapPriority = "hoch" | "mittel" | "niedrig";

export const GAP_PRIORITIES: readonly GapPriority[] = ["hoch", "mittel", "niedrig"];

// R-1349 (Aufnahme gesamt-aufruferwaechter): die Prüfung liest die EINE Liste oben, statt die drei
// Werte ein zweites Mal auszuschreiben — bis hierher hatte `GAP_PRIORITIES` keinen Leser.
export function isGapPriority(value: unknown): value is GapPriority {
  return (GAP_PRIORITIES as readonly unknown[]).includes(value);
}

/**
 * R-0291 — WELCHER BELEG FÜR EINE TRAGFÄHIGE ANTWORT FEHLEN WÜRDE.
 *
 * Erhoben beim Entstehen der Lücke, aus DERSELBEN Vorauswahl, die die Antwort gespeist hat
 * (`dropConfidential` + Betrachterfilter des Fragenden) — keine zweite Suche, keine Aussage über
 * den Bestand jenseits dieser Vorauswahl. Die drei Torbegriffe sind dieselben wie die der
 * Torlage (`VerschlossenHinweis`), damit Lücke, Antwortfläche und Validierung gleich sprechen.
 *   · `wissensobjekt` — in der Vorauswahl lag kein verwendbares Objekt; es fehlt eines, das die
 *     Frage beantwortet.
 *   · `freigabe` / `stufe` / `volltext` — Objekte lagen vor, aber an mindestens einem war dieses
 *     Tor zu (nicht freigegeben, keine Vertraulichkeitsstufe, kein durchsuchbarer Text).
 *   · `unbestimmt` — Objekte lagen vor, alle Tore offen, und sie trugen trotzdem nicht: welcher
 *     Beleg fehlt, lässt sich daraus NICHT herleiten. Es wird nichts geraten.
 * Es sind nur Kategorien — keine Objektkennung, kein Titel.
 */
export type GapBelegbedarf = "wissensobjekt" | "freigabe" | "stufe" | "volltext" | "unbestimmt";

export interface Gap {
  id: string;
  question: string;
  status: "offen" | "geschlossen";
  assignee: string | null;
  priority: GapPriority;
  createdAt: string;
  // FUNKE-FIX2 P0 (bens Blocker Gap-Freitext): Ersteller/Owner der Lücke (der fragende Actor). Grundlage
  // der adressatengerechten Freitext-Sichtbarkeit — der Ersteller darf „seinen" Fragetext wiedersehen
  // (z. B. beim Erfassen), ein Unberechtigter bekommt eine redigierte Sicht. Nur INTERN (Persistenz +
  // Redaktions-Entscheid); der GapView an den Client trägt das Feld NIE (kein Leak, wer eine
  // vertrauliche Lücke anlegte). Fehlt bei Altbeständen/System-Lücken → dann greift nur assignee/Rolle.
  createdBy?: string;
  // Herkunfts-Markierung: vom Demo-Seed erzeugte Lücke (stabil, überlebt Bearbeitung/Persistenz).
  // Der Demo-Purge entfernt gezielt genau diese — kein fragiler Titel-/Text-Abgleich mehr.
  demoSeed?: boolean;
  // GAP-SPRACHHERKUNFT: Sprache, in der diese Lücke entstanden ist. Der Fragetext behält die
  // Sprache seiner Quelle — kommt die Frage über das Word-Add-in aus einem englischen Dokument,
  // steht ein englischer Titel in der deutschen Aufgabenliste. Übersetzen verböte sich (der Titel
  // ist der Beleg der Originalfrage), Unterdrücken auch (der Offene-Frage-Weg des Panels baut auf
  // der Lücke auf). Also wird die Herkunft mitgeführt und angezeigt.
  // Anders als `createdBy` ist dies KEIN Freitext und verrät nichts über den Inhalt — deshalb
  // trägt auch die redigierte Sicht das Feld. Fehlt bei Altbeständen; die Oberfläche zeigt dann
  // kein Etikett, statt eine Sprache zu behaupten.
  locale?: ReasonerLocale;
  // ============================================================================================
  // JOB 1111 / D-032 — DIESELBE FRAGE IST EINE LÜCKE MIT HÄUFIGKEIT, NICHT FÜNF DUBLETTEN.
  // ============================================================================================
  // `compareKey`: die formnormalisierte Fassung des Fragetextes (`gapCompareKey`). Sie wird
  // GESPEICHERT und nicht beim Lesen nachgerechnet — aus zwei Gründen. Erstens braucht die
  // Datenbank eine Spalte, über die ein Unique-Index laufen kann; ein nachgerechneter Wert kann
  // das nicht. Zweitens wäre eine zweite Auslegung derselben Regel (Speicher rechnet nach,
  // Datenbank vergleicht gespeichert) genau der Fehler, den die Parität verhindern soll.
  // Fehlt bei Altbeständen — und genau deshalb bleiben bestehende Dubletten unangetastet:
  // ohne Schlüssel gibt es keinen Treffer, also auch keine stille Zusammenführung.
  compareKey?: string;
  // `askCount`: wie oft dieselbe Frage zu DIESER offenen Lücke geführt hat. Das ist der
  // Ehrlichkeitszusatz aus D-032: fünf Dubletten sind Unordnung, aber sie sagen etwas — diese
  // Frage kam fünfmal. Wer zusammenführt, ohne die Zahl zu retten, macht die Liste ordentlicher
  // und die Auskunft ärmer. Fehlt bei Altbeständen; die Oberfläche zeigt dann NICHTS, statt eine
  // Häufigkeit zu behaupten, die nie gezählt wurde.
  askCount?: number;
  // R-0846 / L6 — DER OBJEKTBEZUG. Das Wissensobjekt, das diese Lücke geschlossen hat. Pflicht beim
  // Schliessen (`closeGap(id, koId)`, PUT /api/gaps/:id mit `koId`): der Dienst prüft, dass das
  // Objekt existiert und nicht im Papierkorb liegt, sonst bleibt die Lücke offen. Seit
  // produkt:20261010:wissenskreislauf-schliessen prüft er außerdem die Fachfreigabe der AKTUELLEN
  // Fassung, Gültigkeit und Zugriff (`gap-vorgang.ts`). Bei einer OFFENEN Lücke ist der Bezug der
  // verknüpfte Antwortentwurf in der Fachprüfung — kein Abschluss. Fehlen kann er nur
  // noch bei Altbeständen — der Integritätsbericht (services/app/src/datenintegritaet.ts) zählt sie
  // als Befund und meldet einen Bezug, dessen Objekt inzwischen endgelöscht ist.
  koId?: string;
  // R-0291: der Belegbedarf (Typ oben). Gesetzt beim Anlegen; beim Zusammenführen derselben Frage
  // bleibt der erste Befund stehen (`insertOrIncrement` zählt nur hoch), beim Bearbeiten
  // (zuweisen, priorisieren, schliessen) reist er unverändert mit. Fehlt bei Altbeständen — die
  // Oberfläche zeigt dann „unbestimmt" statt eines erfundenen Bedarfs.
  belegbedarf?: GapBelegbedarf[];
  // ============================================================================================
  // produkt:20261010:wissenskreislauf-schliessen — DER GEMEINSAME VORGANG AN DIESER EINEN LÜCKE.
  // ============================================================================================
  //
  // Kein zweites Lückenmodell und keine Aufgabenkopie: Fragende, Zuständigkeit, Rückfrage und
  // Abschluss stehen an derselben Lücke, die Dublettenzählung (`insertOrIncrement`) und Zuordnung
  // schon führen. Regeln und Ableitungen in `gap-vorgang.ts`. Alle Felder optional, keine Migration
  // (Voll-JSONB); Altbestand hat sie schlicht nicht.
  //
  // `weitereFragende`: wer DIESELBE offene Frage später ebenfalls gestellt hat (nicht `createdBy`,
  // ohne Doppelte). Sie sehen den Vorgang wie der Ersteller — dieselbe Sichtbarkeitsregel.
  weitereFragende?: string[];
  // Jede Zuordnung mit Zeitpunkt und Handelndem — die nachvollziehbare Neuzuordnung.
  zuordnungen?: GapZuordnung[];
  // Rückfragen der zuständigen Person an die Fragenden, samt Antwort.
  rueckfragen?: GapRueckfrage[];
  // Wie die Lücke geschlossen wurde. FACHLICH nur mit nutzbarem, freigegebenem Wissenseintrag in
  // der geprüften Fassung; ADMINISTRATIV ist eine Rücknahme mit geschlossenem Grund — nie „gelöst".
  // Fehlt bei einer geschlossenen Lücke: Altbestand von vor dieser Regel.
  abschluss?: GapAbschluss;
  // produkt:20261010:antwort-beanstandung-korrektur — DIESE LÜCKE IST EINE BEANSTANDETE AUSSAGE.
  // Kein zweites Feedbackmodell: die Beanstandung läuft über genau diesen Vorgang (Zuständigkeit,
  // Rückfrage, fachlicher Abschluss, Rückmeldung). Der Melder ist Fragender (`createdBy` bzw.
  // `weitereFragende`), dieselbe Aussage aus weiteren Meldungen zählt hoch (`compareKey`). Regeln in
  // `antwort-beanstandung.ts`. Fehlt bei jeder gewöhnlichen Lücke.
  beanstandung?: GapBeanstandung;
}

/**
 * Die beanstandete Aussage und jede Meldung dazu — mit dem Versionsbezug, den der Antwortbeleg
 * damals signiert hat. Wird nie auf einen späteren Stand umgeschrieben.
 */
export interface GapBeanstandung {
  /** Die Quelle, an der die Aussage beanstandet ist; fehlt, wenn eine Quelle gänzlich fehlt. */
  koId: string | null;
  /** Der Wortlaut der Aussage, wie die Antwort ihn auslieferte (Fingerabdruck im Beleg geprüft). */
  aussageText: string;
  aussageFingerabdruck: string;
  /**
   * Alle Objekte, aus denen die Aussage in IRGENDEINER zugeführten Meldung Fundstellen hatte — die
   * Vereinigung über alle Meldungen, Grundlage der Kontextfreigabe (Ben, Nacharbeit 2).
   */
  aussageKoIds: string[];
  meldungen: GapBeanstandungMeldung[];
}

export interface GapBeanstandungMeldung {
  /** Die bestehende Meldekennung (`answer.reported`, `antwortMeldungId`). */
  meldungId: string;
  von: string;
  at: string;
  answerId: string | null;
  aussageId: string;
  /** Die Fassung der Quelle in DIESER Antwort; `null` ohne Quelle oder ohne gebundene Fassung. */
  koVersion: number | null;
  fundstelleId: string | null;
  quelleFehlt: boolean;
  /** Die kurze Begründung des Melders. Steht nur hier, nie im Prüfprotokoll. */
  begruendung: string;
  /**
   * Die Objekte, aus denen die Aussage in DIESER Antwort Fundstellen hatte. Fehlt nur bei Meldungen
   * von vor dieser Angabe — dann gilt die Menge am Vorgang (`GapBeanstandung.aussageKoIds`).
   */
  aussageKoIds?: string[];
}

/** Eine Zuordnung der Lücke: wer zuständig wurde, durch wen, wann und auf welchem Weg. */
export interface GapZuordnung {
  an: string;
  von: string;
  at: string;
  /** `uebergabe`: ein Fragender hat übergeben; `neuzuordnung`: es war schon jemand zuständig. */
  art: "zuordnung" | "uebergabe" | "neuzuordnung";
}

/** Eine Rückfrage der zuständigen Person an die Fragenden — und ihre Antwort. */
export interface GapRueckfrage {
  id: string;
  frage: string;
  von: string;
  at: string;
  /**
   * produkt:20261010:antwort-beanstandung-korrektur: bei einer Beanstandung ist eine Rückfrage an
   * GENAU EINEN Melder gerichtet (den der gewählten Meldung). Nur er und die zuständige Person sehen
   * und beantworten sie. Fehlt bei gewöhnlichen Lücken (Rückfrage an alle Fragenden).
   */
  an?: string;
  /** Die Meldung, zu der die Rückfrage gestellt wurde (nur bei Beanstandungen). */
  meldungId?: string;
  antwort?: string;
  beantwortetVon?: string;
  beantwortetAm?: string;
}

/**
 * Warum eine Lücke OHNE fachliche Antwort geschlossen wurde — ein geschlossener Wertebereich, kein
 * Freitext (dieselbe Begründung wie bei `ANTWORT_MELDE_GRUENDE`: keine personenbezogenen Angaben in
 * einem Feld, das jeder Berechtigte der Lücke liest).
 */
export const GAP_RUECKNAHME_GRUENDE = [
  "dublette",
  "nicht_beantwortbar",
  "ausser_zustaendigkeit",
  "zurueckgezogen",
] as const;
export type GapRuecknahmeGrund = (typeof GAP_RUECKNAHME_GRUENDE)[number];

export function isGapRuecknahmeGrund(value: unknown): value is GapRuecknahmeGrund {
  return typeof value === "string" && (GAP_RUECKNAHME_GRUENDE as readonly string[]).includes(value);
}

export type GapAbschluss =
  | {
      art: "fachlich";
      koId: string;
      /** Die Fassung, deren Fachprüfung beim Abschluss bestanden war. */
      koVersion: number;
      von: string;
      at: string;
    }
  | { art: "administrativ"; grund: GapRuecknahmeGrund; von: string; at: string }
  // produkt:20261010:antwort-beanstandung-korrektur: die fachlich BEGRÜNDETE Zurückweisung einer
  // Beanstandung — die Aussage bleibt, wie sie ist. Keine Erfolgsmeldung „gelöst", aber eine
  // Rückmeldung mit der Begründung. `koVersion` ist die Fassung, auf die sich die Zurückweisung stützt.
  | {
      art: "zurueckgewiesen";
      begruendung: string;
      koId: string | null;
      koVersion: number | null;
      von: string;
      at: string;
    };

// FUNKE-FIX P0 (bens ROT-1): FORBIDDEN — ein „Danke" ohne gültigen, dieses KO belegenden
// Antwort-Receipt (unbelegte/fremd gewählte KO-ID) → 403 (sendError-Mapping).
// D5: `KI_ABGESCHALTET` — der Administrator hat den KI-Frageweg abgeschaltet (Begründung an
// `AskServiceDeps.kiSperre`). Kein Rechtefehler und keine Störung, sondern ein Betriebszustand.
export type AskErrorCode =
  | "NOT_FOUND"
  | "CONFIRM_REQUIRED"
  | "BAD_REQUEST"
  | "FORBIDDEN"
  | "KI_ABGESCHALTET"
  // produkt:20261010:wissenskreislauf-schliessen: eine Lücke wurde während eines Schritts so oft
  // gleichzeitig geändert, dass er am frischen Stand nicht gelang — nichts geschrieben (409).
  | "CONFLICT";

export class AskError extends Error {
  readonly code: AskErrorCode;

  constructor(code: AskErrorCode, message: string) {
    super(message);
    this.code = code;
    this.name = "AskError";
  }
}

// ================================================================================================
// W3-A (KW-W3-18) — DIE ANTWORT ALS BELEGBARER GEGENSTAND
// ================================================================================================
//
// WOZU DAS HIER STEHT. Eine Antwort war bisher ein Vorgang ohne Nachleben: `AskResult` traegt keine
// Kennung, und was die Antwort getragen hat, verfiel mit dem Receipt nach dreissig Minuten. Wer
// spaeter fragte „worauf stuetzte sich das", konnte nur neu suchen — und eine neue Suche ist eine
// neue Antwort, nicht der Beleg der alten. `KW-W3-18` fuehrt deshalb zwei Vertraege ein: eine
// stabile Identitaet und einen UNVERAENDERLICHEN Beleg-Schnappschuss.
//
// WAS HIER AUSDRUECKLICH NICHT ENTSTEHT: kein Egress, keine Neusuche, keine Client-Evidence, keine
// zweite Rating-/Conflict-/Provenienz-/Validation-Domaene. Der Kern speichert, was die Antwort
// getragen hat — er erzeugt es nicht.

/** Die Fassung des Snapshot-Vertrags. Sie geht in den Hash ein, damit ein Formatwechsel sichtbar ist. */
export const ANSWER_SNAPSHOT_SCHEMA_VERSION = 1;

/**
 * Die vier Abschlusszustaende (KW-W3-18). Sie sind eine LEITER, keine Auswahl: `COMPLETE` verlangt
 * strikt mehr als `PARTIAL`, und `PARTIAL` verlangt strukturell gebundene Evidence.
 */
export type AnswerSnapshotStatus = "PENDING_EVIDENCE" | "INCOMPLETE" | "PARTIAL" | "COMPLETE";

/** Der Integritaetszustand BEIM LESEN — er gehoert nicht in die Zeile, er wird ermittelt. */
export type AnswerIntegrityState = "VALID" | "DEGRADED" | "INVALIDATED" | "REDACTED";

/**
 * Warum ein Pflichtfeld leer ist — MASCHINENLESBAR, nicht als Freitext.
 *
 * `KW-W3-18` erlaubt `null` nur „mit maschinenlesbarem Grund". Ein `null` ohne Grund waere die
 * gefaehrlichste Form der Luecke: sie sieht aus wie eine Aussage („es gibt keine") und ist in
 * Wahrheit ein Schweigen. Deshalb ist der Grund ein geschlossener Wertebereich.
 */
export type AnswerNullReason =
  /** W1 beruehrt den Antwortweg nicht — es gibt keine Resolution, die man binden koennte. */
  | "w1_not_on_answer_path"
  /**
   * Die W2-A-Quellrevision ist nicht verdrahtet; niemand schreibt ExternalSourceRecords.
   *
   * SEIT R-0169 UEBERHOLT: die Importwege schreiben `sourceRecordId` an den Quellenanker. Der Wert
   * bleibt im Wertebereich, weil Altbestand ihn traegt; NEUE Snapshots schreiben ihn nicht mehr
   * (Antwortbeleg, Nacharbeit 3) — sie binden den Anker oder nennen einen der Gruende darunter.
   */
  | "w2a_not_wired"
  /** Altbestand wie `w2a_not_wired`: neue Snapshots binden die Fundstelle aus dem Quellenanker. */
  | "no_locator_from_import"
  /**
   * ANTWORTBELEG (R-0293/R-0317) — DIE GRUENDE DER QUELLBINDUNG AUS DEM QUELLENANKER.
   *
   * Der Schreibweg bindet Quelle und Fundstelle aus dem Quellenanker (`KoSource`) der Wissenseinheit,
   * wie der Antwortlauf sie in der Hand hielt. Leer bleibt ein Feld nur, wenn die Angabe wirklich
   * fehlt — und dann mit genau einem dieser Gruende:
   *   · `ko_not_in_execution`          die Antwort nennt ein Objekt, das der Lauf nicht hielt
   *   · `no_source_anchor`             das Objekt traegt keinen Quellenanker (etwa manuell erfasst)
   *   · `multiple_source_anchors`      mehrere Anker — welcher die Antwort trug, ist nicht belegt,
   *                                    und geraten wird nicht
   *   · `anchor_without_source_record` der Anker traegt keine festgeschriebene Quellfassung
   *                                    (Anker von vor R-0169 oder nicht ueber einen Import entstanden)
   *   · `anchor_without_excerpt`       der Anker traegt keine woertliche Belegstelle
   */
  | "ko_not_in_execution"
  | "no_source_anchor"
  | "multiple_source_anchors"
  | "anchor_without_source_record"
  | "anchor_without_excerpt"
  /**
   * R-0317: zu dieser Antwort gibt es keinen Laufprotokoll-Datensatz — der Retrieval-Weg ruft kein
   * Modell und protokolliert keinen Lauf, oder es ist kein Laufprotokoll verdrahtet.
   */
  | "no_model_run_recorded"
  /**
   * Der Validation-Leseweg (findBySeq) existiert noch nicht — das war W3-B.
   *
   * SEIT FREEZE 67 IST DIESER GRUND ERLEDIGT: `findBySeq` existiert. Der Wert bleibt im
   * Wertebereich, weil Altbestand ihn tragen kann; NEUE Snapshots duerfen ihn nicht mehr
   * behaupten (Auftrag 76, Akzeptanz 3).
   */
  | "w3b_findbyseq_missing"
  /**
   * ES GIBT KEINEN TRAEGER VON DER ENTSCHEIDUNG ZUR ANTWORT.
   *
   * Der sachlich richtige Grund seit Freeze 67 und Prewrite 72 §2: die Validierungsentscheidung
   * faellt beim BEWERTEN, der Snapshot entsteht beim ANTWORTEN — spaeter, anderer Request,
   * anderer Actor. Das Knowledge Object fuehrt heute nur `trust` und `status`, keine
   * Validierungsreferenz; sie verfaellt am Ende des Validierungsrequests.
   *
   * Die drei denkbaren Auswege sind entweder verboten (spaeteres Suchen, Client-Evidence) oder
   * verlangen eine noch offene Produktentscheidung (das KO traegt die Referenz). Bis dahin ist
   * `null` MIT DIESEM GRUND die einzige ehrliche Antwort — nicht ein erfundener Beleg und nicht
   * ein Grund, der laengst behoben ist.
   */
  | "w3c_no_decision_carrier"
  /**
   * KW-W3-23 §3 — DER OBERE ORT WIRD NICHT MEHR BESCHRIEBEN.
   *
   * Seit W3-23 traegt jede Evidence ihre eigene Referenz. Das top-level Feld bleibt bestehen, weil
   * Altbestand es fuehrt — ein NEUER Snapshot laesst es aber leer, und dieser Grund sagt warum.
   *
   * Er ist ausdruecklich NICHT `w3c_no_decision_carrier`: dieser Grund behauptete, es gebe keinen
   * Traeger von der Entscheidung zur Antwort. Den gibt es seit `KnowledgeObject.validationDecisionRef`
   * sehr wohl — er steht nur an der richtigen Stelle, naemlich unten je Evidence. Den alten Grund
   * weiterzuschreiben waere eine Unwahrheit ueber den heutigen Bestand.
   */
  | "w3_23_ref_liegt_je_evidence";

/** Die Validation-Referenz aus `KW-W3-19` — Sequenz UND Hash, nie nur eine der beiden. */
export interface AnswerValidationDecisionRef {
  readonly auditSeq: number;
  readonly auditHash: string;
}

/**
 * ================================================================================================
 * KW-W3-23 §2 — WARUM EINE REFERENZ FEHLT. MASCHINENLESBAR, JE EVIDENCE.
 * ================================================================================================
 *
 * Der Unterschied zu `AnswerNullReason` darueber ist keine Doppelung, sondern eine andere Frage.
 * `AnswerNullReason` beantwortet: warum ist ein Feld des SNAPSHOTS leer (W1 nicht verdrahtet, kein
 * Locator aus dem Import). Diese Aufzaehlung beantwortet: warum traegt DIESE EINE Evidence keine
 * Validierungsentscheidung. Die zweite Frage gab es vor W3-23 nicht, weil es die per-Evidence-
 * Referenz nicht gab.
 *
 * · `NOT_AVAILABLE_AT_EXECUTION` — zum Ausfuehrungszeitpunkt trug das Knowledge Object keine
 *   Entscheidung. Der Regelfall fuer nie validierte oder nach `revise()` ueberholte Objekte. Er ist
 *   eine EHRLICHE Luecke und kein Defekt — aber an einer Pflicht-Evidence verhindert er `COMPLETE`.
 * · `NOT_REQUIRED` — die Evidence ist nachweislich nicht verpflichtend (`consulted`). Nur hier ist
 *   das Fehlen folgenlos.
 * · `LEGACY_UNBOUND` — Lesebestand. NEUE Snapshots schreiben diesen Grund nicht; er beschreibt
 *   Altbestand, dessen Zuordnung nie erfasst wurde.
 */
export type ValidationReferenceAbsenceReason =
  | "NOT_AVAILABLE_AT_EXECUTION"
  | "NOT_REQUIRED"
  | "LEGACY_UNBOUND";

/**
 * EINE herangezogene Wissenseinheit. `knowledgeObjectId` und `knowledgeObjectVersion` sind die
 * PRIMAERE Evidence; alles Weitere ist Ergaenzung. Genau an dieser Trennung haengt der Status:
 * ohne primaere KO-Version gibt es kein `COMPLETE` (KW-W3-18).
 */
export interface AnswerEvidenceRef {
  readonly knowledgeObjectId: string;
  /** `null` heisst ehrlich „die Fassung ist nicht gebunden" — nicht „Fassung 0". */
  readonly knowledgeObjectVersion: number | null;
  /** Die Rolle im Bestand: tragend oder herangezogen (reasoner/src/types.ts:49-65). */
  readonly evidenceRole: "carrying" | "consulted";
  readonly sourceRecordId: string | null;
  readonly sourceRecordIdReason: AnswerNullReason | null;
  readonly locator: string | null;
  readonly locatorReason: AnswerNullReason | null;
  /**
   * KW-W3-23 §2 — DIE VALIDIERUNGSENTSCHEIDUNG DIESER EINEN WISSENSEINHEIT.
   *
   * Hier steht sie, und nur hier. Der top-level Ort am Snapshot ist Lesebestand (KW-W3-23 §3):
   * er konnte bei zwei Quellen nicht sagen, welcher der beiden er gehoert, und die naheliegenden
   * Auswege — die erste, die letzte oder die „tragende" Referenz gelten zu lassen — sind
   * ausdruecklich verboten. Eine Referenz belegt eine Entscheidung ueber EIN Subject.
   */
  readonly validationDecisionRef?: AnswerValidationDecisionRef;
  /**
   * KW-W3-23 §2, Invariante 2: je Evidence ist beim Snapshotabschluss GENAU EINES von beiden
   * vorhanden. Beides zugleich ist ein Widerspruch und endet fail-closed auf `INVALIDATED`;
   * keines von beiden verhindert `COMPLETE`.
   */
  readonly validationReferenceAbsenceReason?: ValidationReferenceAbsenceReason;
  /**
   * R-0317 — DIE RECHTELAGE DIESER WISSENSEINHEIT ZUM AUSFUEHRUNGSZEITPUNKT.
   *
   * Die Vertraulichkeitsstufe, die das Objekt trug, als die Antwort entstand. `null` heisst: das
   * Objekt trug keine Stufe (Altbestand, gilt im Bestand als „intern"). Das ist eine HISTORISCHE
   * Angabe — gelesen wird trotzdem mit den heutigen Rechten (`answer-explanation.ts`).
   *
   * OPTIONAL, weil Belege vor R-0317 sie nicht kennen; fehlt sie, steht sie auch nicht im Hash.
   */
  readonly confidentialityAtExecution?: string | null;
  /**
   * R-0340 — WER ZUM AUSFUEHRUNGSZEITPUNKT FUER DIESES WISSEN ZUSTAENDIG WAR.
   *
   * Abgeschrieben aus `responsibleOf`/`responsibleKindOf` (knowledge-object/src/ownership.ts):
   * ein benannter Eigentuemer, sonst der Autor als ausgewiesener Rueckfall. Wechselt die
   * Zustaendigkeit spaeter, bleibt hier der damalige Stand — genau dafuer steht es im Beleg.
   */
  readonly responsibleAtExecution?: string;
  readonly responsibleKindAtExecution?: "owner" | "author-fallback";
  /**
   * R-0293 (Ben, Nacharbeit 7) — DER PRUEF-LAUF DIESER WISSENSEINHEIT ZUM AUSFUEHRUNGSZEITPUNKT.
   *
   * Abgeschrieben mit DERSELBEN Ableitung, aus der die Antwort ihren Pruefvorbehalt bildet
   * (`answerCheckState`, answer-evidence.ts). Sie ist etwas ANDERES als die Freigabe
   * (`validationDecisionRef`): eine freigegebene Quelle kann ohne vollstaendigen Konflikt-Pruef-Lauf
   * sein, und genau diese Lage darf die Erklaerung nicht als „vollstaendig geprueft" ausgeben.
   * Optional, weil Belege vor dieser Regel sie nicht kennen; fehlt sie, steht sie nicht im Hash.
   */
  readonly checkStateAtExecution?: AnswerCheckState;
}

/**
 * R-0317 — WIE DER ANTWORTTEXT ENTSTAND: MIT MODELL ODER DETERMINISTISCH.
 *
 * Bewusst die grobe Stufe aus der KI-Kennzeichnung (`AiGeneratedMark.mode`) und KEIN Anbieter- oder
 * Modellname: der ist Infrastrukturdetail und gehoert allein in die Admin-Sicht
 * (`/api/reasoner/config`); der Beleg soll laut R-0317 ausdruecklich keine Anbieter-Spuren tragen.
 */
export type AnswerGenerationMode = "model" | "deterministic";

/**
 * ================================================================================================
 * JOB 541 D3 — WEM DIE ANTWORT GEHOERT. EIN VERBUND, KEINE ZEICHENKETTE.
 * ================================================================================================
 *
 * WARUM NICHT `owner: string` MIT DEM WERT `"system"`: Weil dann ein Nutzerkonto namens `system`
 * die Systemantworten der ganzen Instanz lesen koennte. Das ist kein erfundener Angriff — es ist
 * die naheliegendste Form dieses Fehlers, und sie ist mit einer Zeichenkette unvermeidbar.
 *
 * Der Verbund macht die Verwechslung UNMOEGLICH statt unwahrscheinlich: Eine Systemantwort hat
 * kein Feld, in dem eine Nutzerkennung stehen koennte, und ein Vergleich gegen eine Nutzerkennung
 * kann bei ihr nie zutreffen.
 */
export type AnswerOwner =
  /** Vom System erzeugt (kein angemeldeter Fragender). Gehoert KEINEM Konto. */
  | { readonly kind: "system" }
  /** Von einem Menschen erzeugt — mit seiner tatsaechlichen Kennung. */
  | { readonly kind: "user"; readonly userId: string };

/**
 * ================================================================================================
 * JOB 541 D4 — WER FRAGT. DER AUFRUFERVERTRAG, DER DAS EIGENTUM ERZEUGT.
 * ================================================================================================
 *
 * WARUM ES DIESEN TYP BRAUCHT, obwohl `AnswerOwner` schon existiert: `AnswerOwner` schuetzt das
 * ERGEBNIS, aber D3 entschied die Frage davor — anhand einer Zeichenkette. `ask()` trug die Vorgabe
 * `actor = "system"`, und der Schreibweg las diese Zeichenkette als Systemkontext. Damit verlor ein
 * echtes Konto mit der Kennung `system` seine eigenen Antworten (BEN-Urteil D3, Punkt 5).
 *
 * DER FEHLER LAG NICHT IM VERBUND, SONDERN IM VERGLEICH DAVOR. Der Verbund macht die Verwechslung
 * bereits unmoeglich — eine Systemantwort hat kein Feld fuer eine Nutzerkennung. Der Stringvergleich
 * warf die Kennung aber weg, ehe der Verbund sie schuetzen konnte.
 *
 * DESHALB TRAEGT DIE ABSICHT JETZT DER AUFRUFER, nicht der Wert: Wer als System ausfuehrt, sagt es
 * (`{ kind: "system" }`); wer als Mensch fragt, gibt seine Kennung (`{ kind: "user", userId }`).
 * `{ kind: "system" }` wird **niemals** aus `actor === "system"` oder `userId === "system"`
 * abgeleitet. Eine Kennung ist eine Kennung — auch wenn sie zufaellig `system` lautet.
 */
export type AskCaller =
  /** Ausfuehrung ohne angemeldeten Fragenden — Seed, Hintergrundlauf, interner Aufruf. */
  | { readonly kind: "system" }
  /** Ein angemeldeter Mensch mit seiner tatsaechlichen Kennung. */
  | { readonly kind: "user"; readonly userId: string };

/** Die stabile Identitaet einer Antwort. Sie entsteht einmal und aendert sich nie. */
export interface AnswerRecord {
  readonly answerId: string;
  readonly askExecutionId: string;
  readonly createdAt: string;
  readonly schemaVersion: number;
  /**
   * JOB 541 D3: Eigentum. OPTIONAL, weil Altbestand es nicht traegt — ein Record ohne `owner` ist
   * ein Altbestandsrecord und wird fail-closed wie eine Systemantwort behandelt (niemand
   * „besitzt" ihn).
   */
  readonly owner?: AnswerOwner;
  /** `klaraLesefassungHash` der mit dieser Antwort herausgegebenen Lesefassung; nie ihr Text. */
  readonly lesefassungHash?: string;
  /** Word may save the checked sentence later, with conversation consent. This receipt contains no document or source text. */
  readonly wordPruefung?: {
    readonly satzHash: string;
    readonly sprache: "de" | "en" | "nl";
    readonly art: "bestaetigt" | "widersprochen" | "offen";
    readonly stellen: readonly {
      id: string;
      fassung: number;
      feld: "statement" | "body";
      start: number;
      laenge: number;
      hash: string;
      eindeutig: boolean;
    }[];
  };
  /** Private navigation for a genuine gap. Only identifiers, offsets and digests, no question or quotation. */
  readonly offeneFrage?: {
    frageHash: string;
    quelle?: {
      id: string;
      fassung: number;
      auszug?: { feld: "statement" | "body"; start: number; laenge: number; hash: string };
    };
  };
}

/**
 * Gehoert dieser Record dem fragenden Konto?
 *
 * Fail-closed an drei Stellen: fehlendes Eigentum ist kein Eigentum, eine Systemantwort gehoert
 * keinem Konto, und eine leere Kennung passt auf nichts.
 */
export function gehoertNutzer(record: AnswerRecord, userId: string): boolean {
  const owner = record.owner;
  if (owner === undefined || owner.kind !== "user") {
    return false;
  }
  return userId.trim().length > 0 && owner.userId === userId;
}

/**
 * EINE Revision des Belegs. Unveraenderlich: eine Ergaenzung ist Revision `n+1` mit
 * `supersedesSnapshotRevision = n`, niemals eine Aenderung an `n`.
 */
export interface AnswerEvidenceSnapshot {
  readonly answerId: string;
  readonly snapshotRevision: number;
  readonly supersedesSnapshotRevision: number | null;
  readonly schemaVersion: number;
  readonly capturedAt: string;
  /**
   * NUR die Quellen, deren Fussnotenmarke im gelieferten Text wirklich vorkam — nie alle
   * herangezogenen Kandidaten. Die Unterscheidung ist im Bestand seit langem scharf gezogen
   * (reasoner/src/types.ts:49-65); hier wird sie eingefroren, nicht erfunden.
   */
  readonly citedSources: readonly string[];
  readonly evidence: readonly AnswerEvidenceRef[];
  readonly resolutionId: string | null;
  readonly resolutionIdReason: AnswerNullReason | null;
  readonly validationDecisionRef: AnswerValidationDecisionRef | null;
  readonly validationDecisionRefReason: AnswerNullReason | null;
  readonly status: AnswerSnapshotStatus;
  readonly integrityHash: string;
  /** R-0317: Erzeugungsart des Antworttextes. Optional wie die Felder an `AnswerEvidenceRef`. */
  readonly generationMode?: AnswerGenerationMode;
  /**
   * R-0317 — DIE MODELLFASSUNG ALS UNVERAENDERLICHE INTERNE REFERENZ.
   *
   * Die Kennung des Laufprotokoll-Datensatzes (`ModelRunRecord.id`, append-only), der diese Antwort
   * protokolliert hat: Anbieter, tatsaechlich gerufenes Modell, Rueckfall, Zeitpunkt. Der Beleg
   * fuehrt bewusst nur die Referenz und keinen Anbieter- oder Modellnamen (keine Anbieter-Spuren im
   * Beleg); wer den Datensatz liest, liest ihn mit den Rechten des Laufprotokolls.
   * `null` nur mit Grund (`modelRunIdReason`). Optional, weil Belege vor dieser Regel sie nicht
   * kennen — dann steht sie auch nicht im Hash.
   */
  readonly modelRunId?: string | null;
  readonly modelRunIdReason?: AnswerNullReason | null;
  /** Bindet den ausgelieferten Wortlaut und die tatsächlich verwendete Stufe an den Modelllauf. */
  readonly modelAnswer?: { readonly textHash: string; readonly tier: "cloud" | "local" };
}

/** Der Gesprächsspeicher entfernt äußeren Leerraum, lässt den Antwortinhalt aber unverändert. */
export function modelAnswerTextHash(text: string): string {
  return createHash("sha256").update(text.trim()).digest("hex");
}

/**
 * DIE KANONISCHE FORM EINES WERTES FUER DEN HASH.
 *
 * `KW-W3-18` verlangt woertlich: „`null` wird kanonisch mitgehasht." Das ist mehr als „nicht
 * weglassen": `null`, die leere Zeichenkette und die Zeichenkette "null" muessen DREI verschiedene
 * Materialien ergeben. Waeren sie gleich, koennte ein fehlendes Feld nachtraeglich als leeres Feld
 * ausgegeben werden, ohne dass der Hash es merkt — und genau das soll er merken.
 *
 * Der Nullmarker traegt ein Steuerzeichen, das in keinem der gebundenen Nutzwerte vorkommen kann.
 */
const NULL_MARKER = "\u0000null";

function hashWert(value: string | number | null): string {
  return value === null ? NULL_MARKER : String(value);
}

/**
 * DAS HASHMATERIAL — geordnet, vollstaendig, mit Feldnamen.
 *
 * Die Feldnamen stehen bewusst mit im Material: ohne sie waeren zwei Snapshots, die dieselben
 * Werte in anderen Feldern tragen, hashgleich. Die Reihenfolge der Evidence gehoert dazu, weil
 * sie Inhalt ist (die gelieferte Reihenfolge der Belege) und nicht Zufall.
 */
export function answerSnapshotHashMaterial(snapshot: AnswerEvidenceSnapshot): readonly string[] {
  const material: string[] = [
    `answerId=${snapshot.answerId}`,
    `snapshotRevision=${snapshot.snapshotRevision}`,
    `supersedes=${hashWert(snapshot.supersedesSnapshotRevision)}`,
    `schemaVersion=${snapshot.schemaVersion}`,
    `capturedAt=${snapshot.capturedAt}`,
    `citedSources=${snapshot.citedSources.join("\u001f")}`,
    `resolutionId=${hashWert(snapshot.resolutionId)}`,
    `resolutionIdReason=${hashWert(snapshot.resolutionIdReason)}`,
    `validationDecisionRef=${
      snapshot.validationDecisionRef === null
        ? NULL_MARKER
        : `${snapshot.validationDecisionRef.auditSeq}#${snapshot.validationDecisionRef.auditHash}`
    }`,
    `validationDecisionRefReason=${hashWert(snapshot.validationDecisionRefReason)}`,
    `status=${snapshot.status}`,
    `evidenceCount=${snapshot.evidence.length}`,
  ];
  // R-0317: die Erzeugungsart ist Inhalt des Belegs. Sie geht NUR ein, wenn sie gesetzt ist — so
  // bleibt das Material eines Belegs von vor R-0317 Zeichen fuer Zeichen gleich, und sein
  // gespeicherter Hash stimmt weiter. Ein nachtraeglich entferntes Feld aendert dagegen das
  // Material und faellt damit auf.
  if (snapshot.generationMode !== undefined) {
    material.push(`generationMode=${snapshot.generationMode}`);
  }
  // R-0317: die Modelllauf-Referenz — dieselbe Regel: nur gesetzte Felder gehen ein.
  if (snapshot.modelRunId !== undefined) {
    material.push(`modelRunId=${hashWert(snapshot.modelRunId)}`);
  }
  if (snapshot.modelRunIdReason !== undefined) {
    material.push(`modelRunIdReason=${hashWert(snapshot.modelRunIdReason)}`);
  }
  if (snapshot.modelAnswer !== undefined) {
    material.push(
      `modelAnswer.textHash=${snapshot.modelAnswer.textHash}`,
      `modelAnswer.tier=${snapshot.modelAnswer.tier}`,
    );
  }
  snapshot.evidence.forEach((ref, index) => {
    const teile = [
      `evidence[${index}].koId=${ref.knowledgeObjectId}`,
      `koVersion=${hashWert(ref.knowledgeObjectVersion)}`,
      `role=${ref.evidenceRole}`,
      `sourceRecordId=${hashWert(ref.sourceRecordId)}`,
      `sourceRecordIdReason=${hashWert(ref.sourceRecordIdReason)}`,
      `locator=${hashWert(ref.locator)}`,
      `locatorReason=${hashWert(ref.locatorReason)}`,
      // KW-W3-23: die per-Evidence-Referenz IST Inhalt des Belegs und gehoert deshalb ins
      // Material. Ohne sie liesse sich eine Entscheidung nachtraeglich an eine Evidence haengen
      // oder von ihr loesen, ohne dass der Hash es merkt — und genau das soll er merken.
      `evidenceValidationRef=${
        ref.validationDecisionRef === undefined
          ? NULL_MARKER
          : `${ref.validationDecisionRef.auditSeq}#${ref.validationDecisionRef.auditHash}`
      }`,
      `evidenceAbsenceReason=${hashWert(ref.validationReferenceAbsenceReason ?? null)}`,
    ];
    // R-0317 / R-0340: dieselbe Regel wie bei `generationMode` — nur gesetzte Felder gehen ein.
    if (ref.confidentialityAtExecution !== undefined) {
      teile.push(`confidentiality=${hashWert(ref.confidentialityAtExecution)}`);
    }
    if (ref.responsibleAtExecution !== undefined) {
      teile.push(`responsible=${ref.responsibleAtExecution}`);
    }
    if (ref.responsibleKindAtExecution !== undefined) {
      teile.push(`responsibleKind=${ref.responsibleKindAtExecution}`);
    }
    if (ref.checkStateAtExecution !== undefined) {
      teile.push(`checkState=${ref.checkStateAtExecution}`);
    }
    material.push(teile.join("\u001e"));
  });
  return material;
}

/**
 * Der Integritaetshash. Dasselbe Verfahren wie die Auditkette (`audit/src/chain.ts:7-18`):
 * SHA-256 ueber eine geordnete, mit `|` gefuegte Materialliste. Kein eigenes Verfahren, wo eines
 * existiert und sich bewaehrt hat.
 *
 * Das Feld `integrityHash` selbst geht NICHT ein — es ist das Ergebnis, nicht die Eingabe.
 */
export function hashAnswerSnapshot(snapshot: AnswerEvidenceSnapshot): string {
  return createHash("sha256").update(answerSnapshotHashMaterial(snapshot).join("|")).digest("hex");
}

/** Traegt diese Referenz eine vollstaendige PRIMAERE Bindung? */
function primaerGebunden(ref: AnswerEvidenceRef): boolean {
  return ref.knowledgeObjectId.trim().length > 0 && ref.knowledgeObjectVersion !== null;
}

/** Ist jede Ergaenzung dieser Referenz aufgeloest? */
function ergaenzungVollstaendig(ref: AnswerEvidenceRef): boolean {
  return ref.sourceRecordId !== null && ref.locator !== null;
}

/**
 * KW-W3-23 §3 — DAS LEGACY-LESEMODELL. EINE ZUORDNUNG, DIE ES GIBT, ODER GAR KEINE.
 *
 * Alte Snapshots tragen ihre Validierungsreferenz oben. Bei GENAU EINER Evidence ist die Zuordnung
 * eindeutig: es gibt nur eine Wissenseinheit, der die Entscheidung gehoeren kann. Sie darf deshalb
 * im Lesemodell dieser Evidence zugeordnet ANGEZEIGT werden.
 *
 * Bei mehreren Evidenzen ist sie unbestimmt — und bleibt es. Die Karte ist dann LEER, nicht
 * geraten. Das ist der ganze Grund, warum es diese Funktion gibt statt einer stillen Ersetzung im
 * Leseweg: „ich weiss es nicht" muss darstellbar sein.
 *
 * Traegt eine Evidence bereits ihre eigene Referenz, ist der Snapshot kein Legacy-Fall; dann
 * entsteht hier nichts.
 */
export function legacyValidationZuordnung(
  snapshot: AnswerEvidenceSnapshot,
): ReadonlyMap<string, AnswerValidationDecisionRef> {
  const zuordnung = new Map<string, AnswerValidationDecisionRef>();
  const oben = snapshot.validationDecisionRef;
  if (oben === null) {
    return zuordnung;
  }
  if (snapshot.evidence.some((ref) => ref.validationDecisionRef !== undefined)) {
    return zuordnung;
  }
  const einzige = snapshot.evidence.length === 1 ? snapshot.evidence.at(0) : undefined;
  if (einzige !== undefined) {
    zuordnung.set(einzige.knowledgeObjectId, oben);
  }
  return zuordnung;
}

/**
 * Die WIRKSAME Referenz einer Evidence: ihre eigene, sonst die zugeordnete Legacy-Referenz.
 *
 * Genau hier — und nur hier — treffen neuer und alter Wahrheitsort aufeinander. Die Reihenfolge
 * ist Absicht: die eigene Referenz gewinnt immer, die Legacy-Referenz greift nur, wo es keine
 * eigene gibt UND die Zuordnung eindeutig ist.
 */
function wirksameReferenz(
  ref: AnswerEvidenceRef,
  legacy: ReadonlyMap<string, AnswerValidationDecisionRef>,
): AnswerValidationDecisionRef | undefined {
  return ref.validationDecisionRef ?? legacy.get(ref.knowledgeObjectId);
}

/** KW-W3-23 §2, Invariante 1: Referenz und Abwesenheitsgrund schliessen sich aus. */
function ausschlussVerletzt(ref: AnswerEvidenceRef): boolean {
  return (
    ref.validationDecisionRef !== undefined && ref.validationReferenceAbsenceReason !== undefined
  );
}

/**
 * KW-W3-23 §3, letzter Absatz: Widersprechen top-level und per-Evidence einander, gilt fail-closed
 * `INVALIDATED`.
 *
 * Ein Widerspruch liegt vor, sobald der Snapshot BEIDE Orte benutzt und ein per-Evidence-Wert vom
 * top-level-Wert abweicht. Ein neuer Snapshot schreibt oben gar nichts; wer beides schreibt,
 * behauptet zwei Wahrheiten ueber dieselbe Entscheidung.
 */
function widersprichtLegacy(snapshot: AnswerEvidenceSnapshot): boolean {
  const oben = snapshot.validationDecisionRef;
  if (oben === null) {
    return false;
  }
  return snapshot.evidence.some((ref) => {
    const eigen = ref.validationDecisionRef;
    return (
      eigen !== undefined &&
      (eigen.auditSeq !== oben.auditSeq || eigen.auditHash !== oben.auditHash)
    );
  });
}

/**
 * KW-W3-23 §3, erster Absatz: „Alte Snapshots ... bleiben lesbar."
 *
 * DER FALL, den diese Funktion beantwortet: ein Snapshot AUS DER ZEIT VOR W3-23. Er traegt oben
 * keine Referenz, sondern einen maschinenlesbaren GRUND (`validationDecisionRefReason`), und unten
 * kennt seine Evidence die neuen Felder gar nicht — sie gab es beim Schreiben noch nicht.
 *
 * Ihn deshalb als „Invariante verletzt" zu fuehren waere falsch und waere ausgerechnet die
 * Bestrafung der Ehrlichkeit, die W3-A hergestellt hat: dieser Snapshot hat seine Luecke sauber
 * benannt, nur eben an der damals einzigen Stelle. Er wird gelesen wie ein `LEGACY_UNBOUND`:
 * NIE `COMPLETE`, aber auch kein `INCOMPLETE` und kein Defekt.
 *
 * Ein NEUER Snapshot faellt hier nicht hinein — der Schreibweg setzt seit W3-23 je Evidence
 * entweder eine Referenz oder einen Grund. Und ein Snapshot ohne Referenz UND ohne Grund an
 * BEIDEN Orten ist weiterhin `INCOMPLETE`: der schweigt, statt zu benennen.
 */
function legacyOhneEvidenzfelder(snapshot: AnswerEvidenceSnapshot): boolean {
  return (
    snapshot.validationDecisionRefReason !== null &&
    !snapshot.evidence.some(
      (ref) =>
        ref.validationDecisionRef !== undefined ||
        ref.validationReferenceAbsenceReason !== undefined,
    )
  );
}

/** Legacy-Mehrquellenfall: oben eine Referenz, unten keine, und mehr als eine Evidence. */
function legacyMehrquellen(snapshot: AnswerEvidenceSnapshot): boolean {
  return (
    snapshot.validationDecisionRef !== null &&
    snapshot.evidence.length > 1 &&
    !snapshot.evidence.some((ref) => ref.validationDecisionRef !== undefined)
  );
}

/**
 * DER ABSCHLUSSSTATUS, ABGELEITET STATT BEHAUPTET.
 *
 * Die Reihenfolge der Pruefungen IST die Regel:
 *   · keine Evidence            -> PENDING_EVIDENCE  (nicht PARTIAL — es gibt nichts, was traegt)
 *   · Evidence ohne KO-Version  -> INCOMPLETE        (KW-W3-18: kein COMPLETE ohne primaere Version;
 *                                                     und ausdruecklich KEIN PARTIAL fuer
 *                                                     strukturell ungebundene Evidence)
 *   · gebunden, Ergaenzung offen-> PARTIAL
 *   · alles aufgeloest          -> COMPLETE
 */
export function answerSnapshotStatus(snapshot: AnswerEvidenceSnapshot): AnswerSnapshotStatus {
  if (snapshot.evidence.length === 0) {
    return "PENDING_EVIDENCE";
  }
  if (!snapshot.evidence.every(primaerGebunden)) {
    return "INCOMPLETE";
  }
  // ============================================================================================
  // KW-W3-23 §4 — DER VOLLSTAENDIGKEITSSTATUS HAENGT AN DEN PER-EVIDENCE-REFERENZEN.
  // ============================================================================================
  //
  // Bis W3-23 stand hier `snapshot.validationDecisionRef !== null` — EIN Feld fuer die ganze
  // Antwort. Bei zwei Quellen machte das aus einer offenen Zuordnung ein `COMPLETE`. Genau diese
  // Falschgruenklasse ersetzt der Abschnitt hier.
  //
  // `INCOMPLETE` bedeutet: eine historisch NOTWENDIGE Bindung wurde nicht erfasst. Das gilt in
  // drei Lagen — der unbestimmte Legacy-Mehrquellenfall, eine Evidence ohne Referenz UND ohne
  // Grund (die Invariante aus §2 ist verletzt), und eine Pflicht-Evidence, die nur einen
  // Abwesenheitsgrund traegt.
  if (legacyMehrquellen(snapshot)) {
    return "INCOMPLETE";
  }
  const legacy = legacyValidationZuordnung(snapshot);
  const altbestand = legacyOhneEvidenzfelder(snapshot);
  for (const ref of snapshot.evidence) {
    const wirksam = wirksameReferenz(ref, legacy);
    const grund = ref.validationReferenceAbsenceReason;
    if (wirksam !== undefined) {
      continue;
    }
    // Altbestand hat seinen Grund oben benannt — er zaehlt wie `LEGACY_UNBOUND`.
    if (altbestand) {
      continue;
    }
    if (grund === undefined) {
      return "INCOMPLETE";
    }
    if (ref.evidenceRole === "carrying") {
      return "INCOMPLETE";
    }
  }
  // `COMPLETE` verlangt JEDE Evidence mit wirksamer Referenz — auch die ergaenzenden. Eine
  // `consulted`-Evidence mit zulaessigem `NOT_REQUIRED` ist deshalb `PARTIAL`, nicht `COMPLETE`:
  // primaere Evidence vollstaendig, nur die Ergaenzung fehlt (KW-W3-23 §4).
  const alleReferenzen = snapshot.evidence.every(
    (ref) => wirksameReferenz(ref, legacy) !== undefined,
  );
  const alleErgaenzungen =
    snapshot.evidence.every(ergaenzungVollstaendig) && snapshot.resolutionId !== null;
  return alleErgaenzungen && alleReferenzen ? "COMPLETE" : "PARTIAL";
}

/**
 * W3-B (KW-W3-19) — DER BEFUND DER VALIDIERUNGSREFERENZ, ALS BENANNTER WERT.
 *
 * Kopfentscheidung zu Auftrag 67, Option (a). Die Alternative waere gewesen, die vier verschiedenen
 * Ursachen auf die zwei vorhandenen Kontextfelder abzubilden — dann saehen `MISSING`,
 * `HASH_MISMATCH`, `WRONG_EVENT_TYPE` und `WRONG_SUBJECT` am Leseweg IDENTISCH aus. Ein Leser
 * erfuehre, DASS etwas nicht stimmt, aber nie WAS, und genau diese Auskunft ist der Zweck von
 * KW-W3-19.
 *
 * DIE WERTE SIND HIER EIGENS DEKLARIERT und nicht aus dem Audit-Modul importiert: die
 * Pruefung liegt dort (`pruefeValidationDecisionRef`), ist aber noch nicht aus dessen Fassade
 * ausgeleitet — `services/audit/index.ts` lag ausserhalb des Scopes von Auftrag 67. Die beiden
 * Aufzaehlungen sind strukturell deckungsgleich; die Zusammenfuehrung gehoert in die Welle, die
 * die Fassade oeffnet. Bis dahin ist die Doppelung eine benannte Restgrenze, kein Versehen.
 *
 * `REDACTED` steht nur hier und nicht in der Audit-Pruefung: es ist eine Aussage ueber DIESEN
 * Leser, keine Eigenschaft des Belegs.
 */
export type AnswerValidationRefState =
  | "OK"
  | "MISSING"
  | "HASH_MISMATCH"
  | "WRONG_EVENT_TYPE"
  | "WRONG_SUBJECT"
  | "REDACTED";

/** Was der Leser ueber die Aufloesbarkeit der Referenzen weiss — er, nicht der Kern. */
/**
 * WARUM `primaryResolvable=false` NICHT MEHR OHNE GRUND AUSKOMMT (KW-W3-21 B, KW-W3-22 A).
 *
 * Ein einzelnes Ja/Nein konnte zwei voellig verschiedene Lagen nicht auseinanderhalten: „der Beleg
 * traegt nicht mehr" und „Sie duerfen ihn nicht sehen". Beide endeten auf `INVALIDATED` — ein
 * fehlendes Recht sah damit aus wie ein Angriff auf den Beleg. Diese Aufzaehlung ist GESCHLOSSEN
 * und trennt die zwei Familien:
 *
 *   technisch/referenziell  -> INVALIDATED   (der Beleg ist wirklich nicht mehr belastbar)
 *   Recht/Redaktion         -> REDACTED      (der Beleg ist heil, dieser Leser sieht ihn nicht)
 */
export type AnswerPrimaryResolutionFailure =
  | "UNKNOWN_REFERENCE"
  | "UNRESOLVABLE_REFERENCE"
  | "DAMAGED_REFERENCE"
  | "ACCESS_DENIED"
  | "REDACTION_REQUIRED";

/**
 * Die bekannten Ursachen als LAUFZEITliste — bewusst zusaetzlich zum Typ.
 *
 * KW-W3-22 Entscheidung 2 verlangt die explizite Laufzeitpruefung: ein rein typseitig
 * diskriminierter Verbund ist NICHT kanonisch, weil die ungueltigen Faelle darstellbar und
 * pruefbar bleiben muessen. Ein fremder Wert kann aus einem aelteren Aufrufer, aus JSON oder aus
 * einem `as`-Cast stammen; der Compiler sieht ihn dann nicht.
 */
export const BEKANNTE_PRIMAERURSACHEN: readonly string[] = [
  "UNKNOWN_REFERENCE",
  "UNRESOLVABLE_REFERENCE",
  "DAMAGED_REFERENCE",
  "ACCESS_DENIED",
  "REDACTION_REQUIRED",
];

export interface AnswerIntegrityContext {
  /** Sind die PRIMAEREN Referenzen (KO-Id/-Version) auffindbar und verwertbar? */
  readonly primaryResolvable: boolean;
  /**
   * WARUM die primaere Referenz nicht aufloest — additiv und optional (KW-W3-22 Entscheidung 2).
   *
   * Bei `primaryResolvable === false` ist GENAU EINE bekannte Ursache erforderlich; bei `true` muss
   * sie fehlen. Fehlende, unbekannte oder widerspruechliche Angaben sind ein ungueltiger Kontext
   * und enden fail-closed auf `INVALIDATED` — nicht auf „Ursache ignorieren".
   *
   * ZUSTAENDIGKEIT, ausschliesslich (KW-W3-22 Entscheidung 3): dieses Feld traegt das Ergebnis des
   * AKTUELLEN serverseitigen Aufloesungsversuchs der primaeren KO-Referenz. Es wird NICHT aus
   * `gesperrt` und NICHT aus `validationRefState` abgeleitet — und umgekehrt genauso wenig.
   */
  readonly primaryResolutionFailure?: AnswerPrimaryResolutionFailure;
  /** Ist mindestens eine Referenz fuer DIESEN Leser gesperrt? */
  readonly gesperrt: boolean;
  /** Das Ergebnis des Leseablaufs aus KW-W3-19 — vom Aufrufer ermittelt, hier nur ausgewertet. */
  readonly validationRefState?: AnswerValidationRefState;
  /**
   * Traegt die Validierung diesen Snapshot PRIMAER, oder ist sie ein ergaenzendes Detail?
   *
   * KW-W3-19 macht die Unterscheidung ausdruecklich: ein fehlender Eintrag invalidiert die primaere
   * Validierung, ist aber bei einem ergaenzenden Detail hoechstens `DEGRADED`. Ohne dieses Feld
   * waere die Regel nicht ausdrueckbar — nur behauptbar.
   */
  readonly validationIstPrimaer?: boolean;
  /**
   * KW-W3-23 §4 — DER REFERENZBEFUND JE EVIDENCE, statt einmal fuer die ganze Antwort.
   *
   * Geschluesselt ueber `knowledgeObjectId` und NICHT ueber den Listenindex: KW-W3-23 §2 sagt
   * woertlich, dass die Reihenfolge der Evidence-Liste die Zuordnung nicht veraendert. Ein
   * indexbasierter Kontext haette genau das getan.
   *
   * Ein Befund gilt nur fuer eine Evidence, die auch WIRKLICH eine Referenz traegt. Ein ehrlich
   * benannter Abwesenheitsgrund ist kein gebrochener Beleg — dieselbe Regel wie beim top-level
   * Feld, eine Ebene tiefer.
   */
  readonly evidenceValidationRefStates?: ReadonlyMap<string, AnswerValidationRefState>;
}

/**
 * DIE PRIMAERE AUFLOESUNG ALS EIGENER BEFUND (KW-W3-21 B, KW-W3-22 A/A/A).
 *
 * Getrennt von der Hauptfunktion, weil hier DREI Fragen zusammenfallen, die man einzeln beantworten
 * muss: ist der Kontext ueberhaupt gueltig, loest die Referenz auf, und wenn nicht — WARUM nicht.
 *
 * `undefined` heisst: kein Befund, die Kette laeuft weiter. Alles andere ist ein Ergebnis.
 */
function primaerBefund(kontext: AnswerIntegrityContext): AnswerIntegrityState | undefined {
  const ursache = kontext.primaryResolutionFailure;
  if (kontext.primaryResolvable) {
    // WIDERSPRUCH: aufloesbar UND mit Ursache. Beide Angaben behaupten Gegenteiliges. Die Ursache
    // stillschweigend zu ignorieren waere die bequeme Auslegung — und sie machte einen kaputten
    // Aufrufer unsichtbar. KW-W3-22: fail-closed.
    return ursache === undefined ? undefined : "INVALIDATED";
  }
  // Nicht aufloesbar: GENAU EINE bekannte Ursache ist Pflicht. Fehlt sie oder ist sie fremd, ist der
  // Kontext unvollstaendig — und ein unvollstaendiger Kontext darf nie zu einer milderen Auskunft
  // fuehren als ein vollstaendiger.
  if (ursache === undefined || !BEKANNTE_PRIMAERURSACHEN.includes(ursache)) {
    return "INVALIDATED";
  }
  return ursache === "ACCESS_DENIED" || ursache === "REDACTION_REQUIRED"
    ? "REDACTED"
    : "INVALIDATED";
}

/**
 * DER INTEGRITAETSZUSTAND BEIM LESEN (KW-W3-18, KW-W3-20 B, KW-W3-21 B, KW-W3-22 A).
 *
 * DIE REIHENFOLGE IST DIE AUSSAGE, und sie ist seit KW-W3-22 vollstaendig kanonisch:
 *
 *   1 Snapshot-/Hashintegritaet
 *   2 Validierungsreferenzbefund (`validationRefState`)
 *   3 allgemeine Sperre/Redaktion (`gesperrt`)
 *   4 primaere Aufloesbarkeit samt geschlossener Ursache
 *   5 Ergaenzungsluecke -> `INCOMPLETE`/`PARTIAL`/`COMPLETE`-Bewertung
 *
 * Manipulation steht ZUERST und schlaegt alles andere: eine gefaelschte Zeile darf nie als
 * `REDACTED` beschoenigt werden („da war was, Sie duerfen es nur nicht sehen"), denn das waere die
 * freundlichste denkbare Luege ueber einen Angriff.
 *
 * Der Validierungsreferenzbefund steht VOR der allgemeinen Sperre, und zwar aus demselben Grund
 * eine Ebene tiefer (KW-W3-22 Entscheidung 1): ein gebrochener oder nicht verifizierbarer
 * Validierungsbeleg ist ein INTEGRITAETSDEFEKT des historischen Snapshots und darf nicht hinter
 * einer Sichtbeschraenkung verschwinden.
 *
 * Die primaere Aufloesbarkeit steht NACH der Sperre: wer ohnehin nichts sehen darf, bekommt keine
 * feinere Auskunft darueber, warum eine Referenz nicht auflaest.
 */
export function answerSnapshotIntegrity(
  snapshot: AnswerEvidenceSnapshot,
  kontext: AnswerIntegrityContext,
): AnswerIntegrityState {
  if (snapshot.integrityHash !== hashAnswerSnapshot(snapshot)) {
    return "INVALIDATED";
  }
  // ============================================================================================
  // W3-B (KW-W3-19) — DER REFERENZBEFUND, NACH DER MANIPULATIONSPRUEFUNG UND VOR DER SPERRE.
  // ============================================================================================
  //
  // NACH der Manipulationspruefung, weil ein gefaelschter Snapshot keine Grundlage fuer eine
  // Aussage ueber seine Referenz ist. VOR der Sperre, weil ein gebrochener Beleg nie als
  // „Sie duerfen nur nicht hinsehen" beschoenigt werden darf — dieselbe Regel wie oben, eine
  // Ebene tiefer.
  //
  // ENTSCHEIDEND: der Befund gilt NUR, wenn der Snapshot ueberhaupt eine Referenz traegt. Ein
  // ehrlich leeres Feld mit maschinenlesbarem Grund (KW-W3-18) ist KEIN gebrochener Beleg, sondern
  // eine benannte Luecke — sie faellt unten in die gewoehnliche Ergaenzungsluecke (`DEGRADED`).
  // Ohne diese Zeile wuerde W3-B jeden ehrlichen W3-A-Snapshot invalidieren, der die Referenz
  // (noch) nicht hat, und damit genau die Ehrlichkeit bestrafen, die W3-A hergestellt hat.
  const refBefund =
    snapshot.validationDecisionRef === null ? undefined : kontext.validationRefState;
  if (refBefund === "HASH_MISMATCH" || refBefund === "WRONG_EVENT_TYPE") {
    return "INVALIDATED";
  }
  if (refBefund === "WRONG_SUBJECT") {
    return "INVALIDATED";
  }
  if (refBefund === "MISSING") {
    // Die eine Stelle, an der die Rolle den Ausschlag gibt (KW-W3-19).
    return kontext.validationIstPrimaer === false ? "DEGRADED" : "INVALIDATED";
  }
  if (refBefund === "REDACTED") {
    return "REDACTED";
  }
  // ============================================================================================
  // KW-W3-23 §4 — DIE PRIORITAETSLEITER JE EVIDENCE.
  // ============================================================================================
  //
  //   1 Snapshot-/Hashintegritaet          (oben, unveraendert)
  //   2 Widerspruch der beiden Wahrheitsorte / verletzter Ausschluss
  //   3 Pflicht-Evidence mit HASH_MISMATCH, WRONG_EVENT_TYPE oder WRONG_SUBJECT
  //   4 Pflicht-Evidence mit MISSING
  //   5 REDACTED
  //   6 Vollstaendigkeitsstatus
  //
  // Der Widerspruch steht GANZ OBEN in dieser Leiter, weil er kein Referenzbefund ist, sondern
  // eine Aussage ueber den Snapshot selbst: er behauptet zwei verschiedene Entscheidungen ueber
  // dieselbe Sache. Das ist naeher an einer Manipulation als an einer fehlenden Auskunft.
  if (widersprichtLegacy(snapshot) || snapshot.evidence.some(ausschlussVerletzt)) {
    return "INVALIDATED";
  }
  const legacyKarte = legacyValidationZuordnung(snapshot);
  const befunde = kontext.evidenceValidationRefStates;
  if (befunde !== undefined) {
    let redigiert = false;
    for (const ref of snapshot.evidence) {
      // Nur eine Evidence, die eine Referenz TRAEGT, kann einen gebrochenen Beleg haben.
      if (wirksameReferenz(ref, legacyKarte) === undefined) {
        continue;
      }
      const befund = befunde.get(ref.knowledgeObjectId);
      if (befund === undefined || befund === "OK") {
        continue;
      }
      const pflicht = ref.evidenceRole === "carrying";
      if (
        befund === "HASH_MISMATCH" ||
        befund === "WRONG_EVENT_TYPE" ||
        befund === "WRONG_SUBJECT"
      ) {
        // Ein defekter Beleg an einer Pflicht-Evidence ist ein Integritaetsdefekt. An einer
        // ergaenzenden Evidence bleibt die Antwort belastbar — sie wird unten `DEGRADED`.
        if (pflicht) {
          return "INVALIDATED";
        }
        continue;
      }
      if (befund === "MISSING") {
        if (pflicht) {
          return "INVALIDATED";
        }
        continue;
      }
      if (befund === "REDACTED") {
        redigiert = true;
      }
    }
    // NACH der Defektschleife: Manipulation schlaegt Redaktion. Ein gebrochener Beleg darf nie
    // als „da war was, Sie duerfen es nur nicht sehen" beschoenigt werden.
    if (redigiert) {
      return "REDACTED";
    }
  }
  // ============================================================================================
  // PRIORITAET 3 — DIE ALLGEMEINE SPERRE (KW-W3-22 Entscheidung 1).
  // ============================================================================================
  //
  // Eigenstaendige Sicht-/Sperrentscheidung fuer diesen Snapshot beziehungsweise diesen Leser. Sie
  // wird NICHT aus der Aufloesungsursache und NICHT aus dem Referenzbefund abgeleitet — die drei
  // Wege zu `REDACTED` haben getrennte, einzige Zustaendigkeiten (KW-W3-22 Entscheidung 3).
  if (kontext.gesperrt) {
    return "REDACTED";
  }
  // ============================================================================================
  // PRIORITAET 4 — PRIMAERE AUFLOESBARKEIT SAMT GESCHLOSSENER URSACHE.
  // ============================================================================================
  //
  // Hier stand bis Auftrag 129 eine ursachenlose Zeile an PRIORITAET 2: `!primaryResolvable` ergab
  // unbedingt `INVALIDATED`. Damit sah ein fehlendes Leserecht genauso aus wie ein gebrochener
  // Beleg — und die Sperre kam zu spaet, um das zu verhindern. Beides ist jetzt getrennt.
  const primaer = primaerBefund(kontext);
  if (primaer !== undefined) {
    return primaer;
  }
  // KW-W3-23 §3: der Legacy-Mehrquellenfall ist hinsichtlich der Validierungszuordnung unbestimmt
  // — `DEGRADED`, nicht `VALID` und nicht `INVALIDATED`. Er ist kein Defekt, aber auch keine
  // vollstaendige Auskunft.
  if (legacyMehrquellen(snapshot)) {
    return "DEGRADED";
  }
  // Die top-level Referenz steht hier NICHT mehr in der Bedingung: seit KW-W3-23 traegt die
  // Evidence ihre Referenz selbst, und ein neuer Snapshot schreibt oben gar nichts mehr. Wer sie
  // hier noch verlangte, machte jeden korrekten neuen Snapshot dauerhaft `DEGRADED`.
  const ergaenzungOffen =
    !snapshot.evidence.every(ergaenzungVollstaendig) ||
    snapshot.resolutionId === null ||
    snapshot.evidence.some((ref) => wirksameReferenz(ref, legacyKarte) === undefined);
  return ergaenzungOffen ? "DEGRADED" : "VALID";
}

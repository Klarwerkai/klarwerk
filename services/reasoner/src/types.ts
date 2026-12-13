// RT-001 (bens Sammel-Review 3): anbieterneutrale, strukturierte Fehlerklasse eines Judge-Versuchs
// (nur Klasse + optionaler HTTP-Status — nie Rohmeldung/Secret/Provider-Detail) reist bis zum Runner.
import type { AiGeneratedMark } from "../../model-runs";
import type { QUELLWORTLAUTE, Quellabsatz, THEMENSTELLE } from "./quellwortlaute";

// AUFTRAG-mega4 Block D (bens Sammel-Review 4): „unknown" ist der ehrliche Rückfall für einen
// uneingeordneten geworfenen Fehler. Er darf NICHT als „network" verkleidet werden — sonst meldet die
// nutzerseitige Ableitung (reasonFromModelFailure: network → unreachable) „Anbieter nicht erreichbar",
// obwohl dafür kein Netzbeleg existiert. „unknown" bleibt beim generischen „model-error".
export type ModelFailureClass = "timeout" | "http" | "network" | "parse" | "unknown";

export interface ModelFailureInfo {
  failureClass: ModelFailureClass;
  status?: number;
}

// SCRUM-88 / FR-I18N-01: sprachbewusste Reasoner-Steuerung. Steuert Prompting, Interview-Fragen
// und Step-Labels — NICHT den Quelleninhalt.
//
// AUFTRAG-mega52 D1: „nl" ist jetzt eine EIGENE Reasoner-Sprache. Vorher endete Niederländisch am
// Rand der Anwendung: `toReasonerLocale` bildete alles Nicht-Englische auf "de" ab, obwohl NL eine
// vollwertige Oberflächensprache ist. Folge (Pedis P0 vom 28.07.): Englisch UND Niederländisch
// übersetzten nur die Metadaten, nie den Antwortkörper — das Modell hat die gewählte Sprache
// schlicht nie erfahren. Default bleibt "de".
export type ReasonerLocale = "de" | "en" | "nl";

// Minimaler Wissens-Bezug (entkoppelt: reasoner kennt knowledge-object nicht direkt).
export interface KnowledgeRef {
  /** Additional applicability conditions supplied to the approved-source comparison. */
  suchAuflagen?: readonly string[];
  /** The subset of those that restricts where the rule applies (conditions, not measures). */
  suchBedingungen?: readonly string[];
  /** Source grouping and field role for the explicitly bounded team comparison. */
  teamBeleg?: { quelle: number; feld: "claim" | "document" | "condition" | "measure" };
  id: string;
  title: string;
  statement: string;
  status: "offen" | "validiert";
  trust: number;
  // WP-RETEST7 R5 (Pedis Befund: Fragen findet Fußnotentext nicht): die persistierten Bild-
  // Fußnoten (captionTexts-Suchfeld, WP-BILD-1g) fließen ADDITIV in Matching/Ranking ein —
  // KEIN bodyHtml, kein neuer Scanner; Altbestand ohne Feld matcht wie bisher.
  captionTexts?: readonly string[];
  // ==============================================================================================
  // G27 (JOB 1565 D1) — DER DOKUMENTKÖRPER, ALS BEREITS GESCHNITTENER KLARTEXT
  // ==============================================================================================
  //
  // DER BEFUND: Der Körper ist gespeichert, angezeigt, exportierbar — und für das Relevanzmaß nicht
  // vorhanden. `refMatchText` baute bis heute nur Titel + Aussage + Bild-Fußnoten. Ein Treffer, der
  // AUSSCHLIESSLICH im Dokumenttext steht, wird über die Suchprojektion zwar Kandidat, fällt aber am
  // Relevanztor — die Antwort bleibt eine Wissenslücke, obwohl das Wissen im Haus liegt.
  //
  // WARUM KEIN `bodyHtml` UND KEIN SCANNER: Der sichtbare Klartext existiert bereits als
  // persistiertes Feld der Suchprojektion (`search-projection.ts:637`, `bodyText`), gewonnen über
  // den EINEN kanonischen Scanner und dort schon geschnitten (`MAX_SEARCH_TEXT_LENGTH`). Der
  // Reasoner scannt deshalb nichts, parst nichts und kennt `knowledge-object` weiterhin nicht — er
  // nimmt entgegen, was die Projektion ohnehin gerechnet hat.
  //
  // WER WIE VIEL DAVON MITGIBT, IST NICHT HIER ENTSCHIEDEN — und das ist Absicht. Der Aufrufer
  // baut bis zu `ASK_CANDIDATE_PREFILTER_LIMIT` (200) Refs je Frage, ab 20.000 Objekten mit dem
  // Bestand bis 500 (Aufnahme 20260922); voll ausgeschöpft also bis 500 × 200.000 Zeichen je Frage.
  // Dieses Feld erfindet deshalb KEINE eigene Grenze: eine neu erfundene Zahl wäre exakt derselbe
  // Fehler wie die 500 aus `wordAddin.ts:925`, nur mit einer größeren Ziffer. Die Menge gehört zum
  // Aufrufer, wo sie messbar ist; fehlt das Feld, matcht der Altbestand wie bisher.
  bodyText?: string;
  // R-1633 (Schicht- und Rollen-Filter beim Fragen): wie gut die Geltung dieser Quelle zum
  // Fragekontext passt (3 eigene Schicht · 2 eigenes Werk · 1 Konzern/unbestimmt · 0 anderswo).
  // Gesetzt NUR vom Fragedienst, und nur wenn der Fragende einen Kontext angegeben hat; fehlt das
  // Feld überall, rechnet `rankCandidates` Zeichen für Zeichen wie bisher. Der Reasoner kennt die
  // Geltung selbst nicht — er bekommt nur diese Zahl (Regel: knowledge-object `geltungFuerFrage`).
  geltungsrang?: number;
  // aufnahme:20260922:gesamt-wissen-frische (R-0248): die Haltbarkeit dieser Quelle ist abgelaufen —
  // sie gilt in Antworten nicht mehr als gesichert, bis der Verantwortliche sie bestätigt. Gesetzt
  // NUR vom Fragedienst (Regel: knowledge-object `haltbarkeitAbgelaufen`); fehlt das Feld, gilt
  // allein der Status wie bisher.
  haltbarkeitAbgelaufen?: true;
}

// ================================================================================================
// JOB 3049 (N2, Scheibe 3) — DER RELEVANZTEXT: DIE DEKLARIERTE ENTSPRECHUNG, NEBEN DER FRAGE.
// ================================================================================================
//
// WOZU. Die deklarierte Wortzuordnung (`SUCH_ZUORDNUNGEN`, `expandSearchTerms` im Modul
// knowledge-object) wirkte bis JOB 3039 nur bis zur KANDIDATENVORAUSWAHL. Dahinter wählen der
// Fragedienst und danach BEIDE Provider noch einmal aus — auf der rohen Frage —, und ein Objekt,
// das allein über die Entsprechung hereinkam, fiel dort wieder heraus. Der Relevanztext ist der
// Weg, auf dem die Entsprechung diese zweite Auswahl erreicht, OHNE die Frage anzufassen.
//
// WARUM ES KEIN TEXT IST, obwohl der Name das nahelegt: Die naheliegende Bauform — die Frage um die
// ergänzten Wörter VERLÄNGERN und diesen Text auswählen lassen — ist gemessen gescheitert und in
// JOB 3039 zurückgebaut worden (`tests/suche-zuordnung/…`, Fälle W1 und W2):
//   · W1 — ergänzte Wörter zählen dann wie getippte, füllen den Deckel `DEFAULT_TOP_K` und
//     verdrängen den tragenden Treffer: aus einer belegten Antwort wird eine Wissenslücke.
//   · W2 — trägt EINE Quelle beide Wörter eines Paares, sammelt sie aus EINEM getippten Wort zwei
//     Substanzpunkte; `MIN_ANSWER_SUBSTANCE` wäre für jedes deklarierte Wort faktisch eins.
// Beides ist nur zu verhindern, wenn die Auswahl weiß, WELCHE Wörter zusammengehören und welches
// davon wirklich getippt wurde. Deshalb reist die PAARUNG mit und nicht eine flache Wortliste.
//
// WAS ER NICHT IST: keine zweite Zerlegung, keine zweite Zuordnungstabelle, keine Ableitung. Der
// Inhalt entsteht an genau einer Stelle (`services/ask/src/service.ts`, `zugeordneteSuchterme`) aus
// der vorhandenen deklarierten Tabelle. Er geht in KEINEN Modellprompt, erzeugt keinen Netzaufruf
// und erscheint in keinem Antwortfeld — er entscheidet ausschließlich mit, welche Quellen die
// Auswahl passieren.
export interface ZuordnungsPaar {
  /**
   * Die Terme DIESES Paares, die der Fragende wirklich getippt hat — in der Form des Fragepfads
   * (Grundform, dieselbe Zerlegung wie die Frage). Sie sind die Sperre gegen W2: hat einer von
   * ihnen bereits Substanz getragen, darf das Paar keinen zweiten Punkt mehr liefern.
   */
  readonly getippt: readonly string[];
  /**
   * Die Terme desselben Paares, die der Fragende NICHT getippt hat — die Entsprechung. Aus ihnen
   * entsteht höchstens EIN Substanzpunkt je Paar, und nur, wenn `getippt` leer ausgegangen ist.
   */
  readonly ergaenzt: readonly string[];
}

/** Der Relevanztext: die getroffenen deklarierten Paare, je Frage höchstens eines je Zuordnung. */
export type Relevanztext = readonly ZuordnungsPaar[];

// FR-RSN-03: Trennung gesichert / ungeprüft / Meinung / extern / Annahme / unbekannt.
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
  snippet: string | null; // FR-ASK-06: konkrete Belegstelle/Textstelle der Quelle.
}

// ================================================================================================
// JOB 3366 · KI-FRAGMENT-SICHTBAR — DER ABBRUCH IST EINE TATSACHE DES ANBIETERS, KEIN VERDACHT.
// ================================================================================================
//
// JOB 3239 hat `finish_reason: "length"` MIT Inhalt am HTTP-Chokepoint erkannt und serverintern
// gemeldet; JOB 3276 R3 hat denselben Befund zusätzlich als Lauf-Spur hinterlegt
// (`vermerkeAbbruch` / `mitAbbruchBefund`, provider-model.ts) — für den Aufrufer, der ihn
// AUSWERTEN will. Bis JOB 3366 hat ihn nur `assistText` ausgewertet; auf dem Antwort- und dem
// Extraktionsweg ging das Fragment als scheinbar vollständige Auskunft an den Menschen.
//
// DIESES FELD IST DER TRANSPORT AN DIE FLÄCHE. Drei Zusagen, jede ist ein Testfall
// (tests/ki-fragment-sichtbar):
//  1. ANWESENHEIT IST DIE AUSSAGE. Gesetzt heißt „der Anbieter hat den Abbruch gemeldet"; fehlend
//     heißt „nicht gemeldet". Es gibt kein `false` und keine positive Gegenaussage — „vollständig"
//     wird nirgends behauptet, weil niemand es festgestellt hat.
//  2. NIE GERATEN. Der Wert entsteht AUSSCHLIESSLICH aus `finish_reason` des Anbieters, nie aus
//     der Länge, dem letzten Zeichen oder der Form des Antworttexts.
//  3. NUR METADATEN. Budgetfeld, Budget, finish_reason und Zeichenzahl — nie Antwort-, Denk- oder
//     Prompttext, nie ein Schlüssel. Dieselbe Grenze, die der Serverlog-Weg seit JOB 3239 hält.
//
// Der Antworttext selbst bleibt davon UNBERÜHRT und zeichengleich (JOB 3239, Fall A2).
export interface AbbruchBefund {
  /** Der Wortlaut des Anbieterfelds, das den Abbruch belegt — heute immer `"length"`. */
  finishReason: string;
  /** Der NAME der gesendeten Budgetzahl (`max_tokens` / `max_completion_tokens`), JOB 3222. */
  budgetFeld: string;
  /** Die Budgetzahl, die WIRKLICH im Request stand. */
  budget: number;
  /** Die Länge des gelieferten Fragments in Zeichen — nie sein Inhalt. */
  zeichen: number;
}

export type TeamPruefauftrag = "teamfundstellen" | "teamfrageform" | "teamsuche";
// `quellenfrage_lesefassung`: dieselbe Auswahl; das Modell darf die gewählten Sätze zusätzlich
// in der Fragesprache wiedergeben (nur auf ausdrücklichen Wunsch des Aufrufers).
// At an unambiguous exact article title the caller already has an approved literal answer.
// The model can render that source once; a second attempt to discover a rule is unnecessary.
export type BelegPruefauftrag =
  | TeamPruefauftrag
  | "dokumentfundstellen"
  | "quellenfrage"
  | "quellenfrage_lesefassung"
  | "titelfrage_lesefassung";

export interface AnswerResult {
  answered: boolean;
  answer: string | null;
  /**
   * Lesehilfe zu einer Antwort aus wörtlich gewählten Originalstellen: dieselben Sätze in
   * derselben Reihenfolge mit denselben Quellenmarken, in der Fragesprache. `answer`,
   * Fundstellen und Nachweise bleiben das Original.
   */
  lesefassung?: { sprache: ReasonerLocale; text: string };
  [QUELLWORTLAUTE]?: Quellabsatz[];
  [THEMENSTELLE]?: { id: string; satz: string };
  /** Internal team-source comparison: a valid abstention or a completed passage search. */
  teamPruefstatus?: "offen" | "fundstellen" | "sachfrage";
  /** Lokalisierbarer erster Absatz einer belegten Dokumentprüfung. Quellzitate bleiben im Original. */
  dokumentUrteil?: {
    art: "bestaetigt" | "widersprochen";
    texte: Record<ReasonerLocale, string>;
  };
  knowledgeClass: KnowledgeClass;
  trust: number;
  // Die HERANGEZOGENEN Quellen — alles, was das Ranking dem Antwortweg vorgelegt hat. Unverändert
  // in Bedeutung und Befüllung; `ask.sourcesHint` beschreibt genau das seit jeher ehrlich.
  sources: string[];
  // AUFTRAG-mega52 A2/A3 — DIE TRAGENDEN QUELLEN.
  //
  // DER BEFUND: die Antwort wusste nicht, worauf sie steht. Der Modellmodus füllte `sources`
  // pauschal aus ALLEN bis zu acht Kandidaten; der Prompt nummerierte die Quellen und erlaubte
  // Verweise, aber die Marken wurden nie zurückgelesen. Der deterministische Rückfall machte es
  // längst richtig (`sources: [best.id]`, s. provider.ts) — im Modellmodus fehlte diese Ehrlichkeit.
  //
  // `citedSources` ist ADDITIV: `sources` bleibt, was es ist. Enthalten sind ausschließlich die
  // Quellen, deren Fußnotenmarke `[n]` im gelieferten Antworttext WIRKLICH vorkommt.
  //
  // A5 — DIE REISSLEINE: liefert das Modell keine oder unbrauchbare Marken, ist die Liste LEER.
  // Nie geraten, nie stillschweigend auf alle zurückgefallen; die Oberfläche sagt dann, dass die
  // Zuordnung nicht möglich war. Leer heißt „unbekannt", nicht „keine".
  citedSources: string[];
  steps: AnswerStep[];
  demo: boolean; // FR-RSN-04: ohne Modell als Demo erkennbar.
  // AUFTRAG-mega61 Block F: die maschinenlesbare Kennzeichnung nach Artikel 50 Absatz 2 der
  // KI-Verordnung. Sie wird ZENTRAL an der Dienstgrenze gesetzt (ReasonerService), damit sie
  // nicht an jedem Provider einzeln vergessen werden kann; die Provider bauen ihr Ergebnis
  // unverändert ohne sie. Deshalb hier optional — die Zusage „immer gesetzt" gilt ab dem
  // Dienst und ist genau dort getestet.
  aiGenerated?: AiGeneratedMark;
  // JOB 3366: der belegte Abbruchbefund DIESER Antwort (Vertrag und Grenzen bei `AbbruchBefund`).
  // Gesetzt NUR, wenn der ausgelieferte `answer`-Text der abgeschnittene MODELLTEXT ist. Gibt der
  // Deckungsrückfall stattdessen den Wortlaut einer Quelle aus (JOB 2659/3353/3365), fehlt das Feld:
  // dieser Text ist vollständig, und ein Unvollständigkeits-Hinweis daran wäre eine Falschaussage.
  abgeschnitten?: AbbruchBefund;
  // ANTWORTBELEG (R-0317): die Kennung des Laufprotokoll-Datensatzes (`ModelRunRecord.id`), der
  // GENAU DIESE Antwort protokolliert hat — mit Anbieter und tatsächlich gerufener Modellfassung.
  // Gesetzt nur, wenn ein Laufprotokoll verdrahtet ist und der Datensatz vor der Rückgabe
  // geschrieben wurde (`Reasoner.answer`). Eine interne Referenz, kein Anbietername: der Fragedienst
  // bindet sie in den Antwortbeleg und gibt sie NICHT an die Antwortfläche weiter.
  modelRunId?: string;
  // R-1643 (Entscheidungs-Protokoll): die ARGUMENTATIONSKETTE dieser Antwort — Aussage für Aussage,
  // mit der Quelle, deren Wortlaut sie belegt. Sie ist kein neu erzeugter Text: es ist genau das,
  // was `pruefeDeckung` (provider-model.ts) ohnehin prüft, bevor ein Modelltext hinausgeht, bzw.
  // auf den Rückfallwegen die Zuordnung „dieser Wortlaut stammt aus dieser Quelle". `steps` bleibt
  // daneben die Liste der herangezogenen Fundstellen und ist KEINE Begründung. Fehlt das Feld, gibt
  // es keine belegte Kette (keine Antwort, älterer Weg) — weggelassen, nie leer erfunden.
  argumentation?: ArgumentationsGlied[];
  // produkt:20261010:poc-ki-ausfall-weiterarbeiten (PV-03-01): WARUM der regelbasierte Ersatz diese
  // Antwort geliefert hat. Gesetzt NUR, wenn in diesem Lauf ein Modell versucht wurde, scheiterte
  // und danach der deterministische Ersatz antwortete (`Reasoner.answer`). Ohne Modellversuch (keins
  // eingerichtet) oder bei einer Modellantwort fehlt das Feld. Nur die Klasse — kein Anbietername,
  // kein Status, keine Meldung, kein Schlüssel.
  ersatzGrund?: KiErsatzGrund;
}

/**
 * PV-03-01: die nutzerverständliche Ursache eines gescheiterten Modellversuchs, aus dem Fehler
 * ABGELEITET (`ersatzGrundAus`, model-errors.ts) — nie aus Meldungstext an die Fläche gereicht.
 */
export type KiErsatzGrund =
  | "zeitueberschreitung"
  | "nicht_erreichbar"
  | "verweigert"
  | "kontingent"
  | "fehler";

/** R-1643: ein Glied der Argumentationskette. */
export interface ArgumentationsGlied {
  /** Die Aussage der Antwort, ohne Fußnotenmarken. */
  aussage: string;
  /** Die Quellen, auf die die Aussage verweist (Marken des Modells bzw. die zitierte Quelle). */
  quellen: string[];
  /** Die Quelle, deren Wortlaut die Aussage enthält — gemessen, nicht behauptet. */
  belegtDurch: string;
}

// FR-STR-01 (R-0315): die Wissensart des Strukturierungsvorschlags. Dieselben fünf Werte wie
// `KnowledgeType` im Modul knowledge-object — hier gespiegelt, weil der Reasoner knowledge-object
// nicht direkt kennt (siehe KnowledgeRef). Gleichlauf ist in provider-model.test.ts gepinnt.
export type StructureKnowledgeType =
  | "bauchgefuehl"
  | "best_practice"
  | "lernkurve"
  | "technik"
  | "negativwissen";

export const STRUCTURE_KNOWLEDGE_TYPES: readonly StructureKnowledgeType[] = [
  "bauchgefuehl",
  "best_practice",
  "lernkurve",
  "technik",
  "negativwissen",
];

export interface StructureResult {
  title: string;
  statement: string;
  conditions: string[];
  measures: string[];
  tags: string[];
  confidence: number;
  // FR-STR-01: die vom Modell vorgeschlagene Wissensart. Fehlt, wenn das Modell keinen der fünf
  // gültigen Werte liefert oder der deterministische Fallback lief — dort wird nie geraten (G-2).
  knowledgeType?: StructureKnowledgeType;
  demo: boolean;
  // WP-D8 (Pedis Live-ROT B): WARUM lief der deterministische Fallback? demo:true allein verschluckte
  // drei verschiedene Ursachen — die UI konnte nur ein erklärungsloses FALLBACK-Badge zeigen.
  //  - "no-model": kein Modell in der Kette (kein Cloud-Key konfiguriert ODER Policy deterministisch).
  //  - "model-timeout": ein Modell wurde versucht, überschritt aber das Zeitlimit (WP-D10 Fix 3 —
  //    vorher im Sammelbegriff "model-error" verschluckt).
  //  - "model-error": ein Modell wurde versucht, scheiterte aber (HTTP/Quota/Netz/Parse) → Kette fiel durch.
  //  - "confidential": WP-SHIP9-S2 — Cloud-KI konfiguriert und Policy cloud-geeignet, aber die Cloud-Kante
  //    wurde wegen vertraulichem Text ausgeschlossen (kein lokales Modell sprang ein); vorher „no-model".
  // Nur bei demo:true gesetzt; PII-frei (nie Eingabetext).
  fallbackReason?: "no-model" | "model-timeout" | "model-error" | "confidential";
}

// FR-RSN-03: sprachliche Präzisierung/Glättung eines Textes (ohne Inhalt zu erfinden).
export interface AssistResult {
  text: string;
  demo: boolean;
}

// SCRUM-132: reasoner-getriebenes Interview. Stateless: Antworten rein, nächste Frage +
// aus den Antworten verdichteter Entwurf raus. Eine Frage pro Turn. demo=true → Fallback.
export interface InterviewResult {
  question: string | null; // nächste Frage; null, wenn ausreichend Inhalt
  done: boolean; // Abschluss erreicht
  draft: StructureResult; // nachvollziehbar aus den Antworten verdichtet
  demo: boolean; // deterministischer Fallback klar markiert
  // KI-WAHL-BETRIEBSABNAHME · N-0087: NUR bei `demo: true` — warum feste Ersatzfragen kamen
  // (dieselben Ursachen wie `StructureResult.fallbackReason`). PII-frei.
  fallbackReason?: "no-model" | "model-timeout" | "model-error" | "confidential";
  // AUFTRAG-mega61 Block F: die maschinenlesbare Kennzeichnung nach Artikel 50 Absatz 2 der
  // KI-Verordnung. Sie wird ZENTRAL an der Dienstgrenze gesetzt (ReasonerService), damit sie
  // nicht an jedem Provider einzeln vergessen werden kann; die Provider bauen ihr Ergebnis
  // unverändert ohne sie. Deshalb hier optional — die Zusage „immer gesetzt" gilt ab dem
  // Dienst und ist genau dort getestet.
  aiGenerated?: AiGeneratedMark;
  // AUFNAHME 20260922 · WISSEN-INTERVIEW (R-0043/R-0113): nur im Fragebaum gesetzt
  // (`InterviewOptions.tree`). Ohne Fragebaum bleibt das Ergebnis genau wie bisher.
  node?: InterviewNodeId | null; // Knoten der aktuellen Frage; null, wenn der Baum durch ist
  sufficient?: boolean; // Pflichtknoten beantwortet — der Mensch DARF den Abschluss bestätigen
  gaps?: InterviewGaps; // Maß der verbleibenden Lücken
  mirror?: InterviewAnswerRef | null; // zuletzt Verstandenes — wörtlich die letzte Antwort
  depth?: InterviewAnswerRef[]; // vertiefende Antworten (Schwelle, Ausnahme, Warum …), wörtlich
  // R-0088: die themenbezogene Recherche des Modells — UNGEPRÜFTE Prüfpunkte, an denen die
  // Rückfragen gezielt nachhaken. Sie gehen NIE in den Entwurf; übernommen wird nur, was der
  // Mensch darauf antwortet. Ohne Modell (kein gültiger KI-Schlüssel) fehlt das Feld.
  research?: InterviewResearchPoint[];
}

// R-0088: ein Recherche-Prüfpunkt — der Knoten, zu dem er nachhakt, der kurze Hinweis und die
// Quelle, aus der er stammt (Bens Befund nacharbeit-6: ohne Quellenabruf keine Recherche).
export interface InterviewResearchPoint {
  node: InterviewNodeId;
  hint: string;
  source: InterviewResearchSource;
}

// R-0088: eine abgerufene Quelle der Recherche (Titel, Adresse, Auszug) — so, wie die
// Quellensuche (`services/external-search`) sie liefert.
export interface InterviewResearchSource {
  title: string;
  url: string;
  snippet?: string;
}

// AUFNAHME 20260922 · WISSEN-INTERVIEW: die Knoten des Fragebaums. Pflicht sind Kernaussage,
// Bedingung und Maßnahme; die übrigen holen das, was Erfahrungswissen ausmacht (R-0043: Schwellen
// und Ausnahmen; Argus-Recherche: Warum, verworfene Alternativen, Geltungsbereich, Risiken und die
// Herkunft — Erfahrung, Zeitpunkt, Rolle — getrennt von allgemeiner Wahrheit).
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

// R-0113: ein Wert für die verbleibenden Lücken. `value` ist der Anteil (0–100) des gewichteten
// Fragebaums, der noch nicht mit einer Antwort belegt ist; `open` nennt genau diese Knoten.
export interface InterviewGaps {
  value: number;
  open: InterviewNodeId[];
}

export interface InterviewAnswerRef {
  node: InterviewNodeId;
  text: string;
}

// Steuerung des Interviews. Ohne Angabe: die bisherige feste Fragenfolge (Abwärtskompatibilität).
export interface InterviewOptions {
  // R-0113: Fragebaum mit Restlückenwert; der Abschluss wird vom Menschen bestätigt.
  tree?: boolean;
  // R-0091 / R-0088: das Thema steht fest (Lücken-Interview). Kurzer Baum mit drei Fragen; ein
  // Modell richtet die Fragen auf dieses Fachthema aus.
  topic?: string;
  // R-0088: die Recherche eines früheren Turns, vom Client zurückgereicht — so wird je Interview
  // nur einmal recherchiert. Der Reasoner prüft und kappt sie (`normalizeInterviewResearch`).
  research?: unknown;
  // R-0088 (Bens Befund nacharbeit-6): die zum Thema ABGERUFENEN Quellen. Gesetzt nur von der
  // Route, nach Stufen- und Vertraulichkeitsprüfung. Ohne Quellen gibt es keine Recherche — das
  // Modell leitet Prüfpunkte nur aus ihnen ab, nie aus eigenem Wissen.
  sources?: unknown;
  // Aufnahme `gesamt-ocr` (FR-CAP-05): der auf Klick im Bild erkannte Text als Kontext. Er reist
  // über dieselbe Kette und Vertraulichkeit wie die Antworten; nur das Modell nutzt ihn für die
  // Formulierung der Frage, der Entwurf entsteht weiter allein aus den Antworten.
  context?: string;
}

// PMO-FEA-0006: ein aus einem Dokument extrahierter Wissenspunkt. sourceExcerpt ist die
// wörtliche Belegstelle aus dem Dokument (G-2: nur was im Text steht, nichts erfinden).
export interface ExtractedPoint {
  title: string; // die Aussage in einem Satz
  summary: string; // Kurzfassung des Wissenspunkts
  sourceExcerpt: string; // wörtlicher Auszug aus dem Dokument als Beleg
}

// PMO-FEA-0006: Ergebnis der Wissens-Extraktion aus Dokumenttext. Ohne Modell gibt es
// KEINE Fake-Punkte — points bleibt leer und note erklärt ehrlich warum (FR-RSN-04/G-2).
// SCRUM-426: Public-KI-Anreicherung — bewusst NICHT quellengebundener Modell-Beitrag
// (Weltwissen), klar als extern/ungeprüft zu behandeln. Ohne Modell: leer + demo=true.
export interface EnrichResult {
  text: string;
  provider: string;
  demo: boolean;
  // Entscheidung Pedi 8398db9e (KI-VO Art. 50): ein angereicherter Text ist KI-erzeugt und trägt
  // die Kennzeichnung — nur, wenn wirklich Text entstand (der leere Rückfall trägt sie nicht).
  aiGenerated?: AiGeneratedMark;
}

export interface ExtractResult {
  points: ExtractedPoint[];
  note: string | null; // ehrliche Erklärung, wenn keine Punkte geliefert werden können
  demo: boolean; // true = deterministischer Fallback (kein Modell)
  // JOB 3366: derselbe belegte Abbruchbefund wie am Antwortvertrag. Er ist hier NICHT dasselbe wie
  // `note`: `note` sagt „ein Abschnitt liess sich nicht auswerten" und leitet das aus einem
  // gescheiterten JSON-Parser AB; dieses Feld ist die Meldung des ANBIETERS, dass sein Budget
  // aufgebraucht war. Bei mehreren Abschnitten steht der Befund des ZULETZT abgeschnittenen —
  // die Aussage „mindestens ein Abschnitt riss am Limit ab" ist damit vollständig gedeckt.
  abgeschnitten?: AbbruchBefund;
  // R-0157/R-1070: gesetzt, wenn Teile des Dokuments nie ausgewertet wurden (Dokument- oder
  // Punktedeckel). Derselbe Satz steht auch in `note`; das eigene Feld trägt ihn dorthin, wo die
  // Fläche die abgeleitete `note` zugunsten von `abgeschnitten` ausblendet.
  ungelesenerRest?: string;
}

export interface ReasonerStatus {
  active: boolean; // FR-RSN-05: spiegelt tatsächliche Modell-Verfügbarkeit.
  provider: string;
  mode: "model" | "deterministic";
}

// SCRUM-166: read-only Provider-/Model-Konfigurationssicht. Nur technische Metadaten —
// KEINE Secrets/API-Keys, keine Prompt-/Antwortinhalte. provider/model sind Anzeige-Labels.
export type ReasonerConfigMode = "model" | "fallback" | "demo";
// WP-BILD-1c: describe (KI-Bildbeschreibungs-Vorschlag) als eigene, in der KI-Verwaltung sichtbare
// Aufgabe. NUR der Cloud-Client hat einen Bild-Eingang — lokale/deterministische Glieder liefern
// ehrlich keinen Text (nie erfinden).
// WP-IC-4: group (KI-Gruppierung der Import-Kandidaten) als weitere, in der KI-Verwaltung
// sichtbare Aufgabe — mit ehrlichem deterministischem Themen-Fallback (der Flow bleibt benutzbar).
//
// JOB 615 D7: DIE EINE AUFGABENQUELLE — und warum sie ausgerechnet hier steht.
//
// Bis D6 gab es drei Beschreibungen derselben Sache: die Liste `REASONER_TASKS` in `service.ts`,
// diese Union hier und eine dritte in `apps/web/src/api/types.ts` mit nur sieben Werten. Der Typ
// wanderte nicht mit, wenn die Liste wuchs — `group` fehlte in der Oberfläche.
//
// Die Liste gehört in DIESE Datei, nicht in `service.ts`: `types.ts` ist die abhängigkeitsfreie
// Basisschicht, und `service.ts` importiert daraus (service.ts:57). Läge sie dort, müsste `types.ts`
// aus `service.ts` importieren — ein Zirkelbezug, den `.dependency-cruiser.cjs` (`no-circular`)
// zu Recht verbietet. `service.ts` reicht sie unverändert weiter, damit alle Bestandsimporteure
// (services/reasoner/index.ts:10) unberührt bleiben.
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

// Abgeleitet, nicht abgeschrieben: kommt eine Aufgabe hinzu, wandert der Typ ohne Zutun mit.
export type ReasonerTask = (typeof REASONER_TASKS)[number];

// Die geschlossene Karte je Aufgabe. Sie ersetzt `Record<string, boolean>` überall dort, wo der
// Server VOLLSTÄNDIG antwortet — ein Tippfehler ist damit ein Typfehler und nicht mehr `undefined`.
export type ReasonerTaskMap = Record<ReasonerTask, boolean>;

// ================================================================================================
// JOB 3134 (KI-WAHL, Pedis Entscheidung 42, 06.09.) — DIE BEIDEN EXTERNEN ANBIETER SIND WÄHLBAR.
// ================================================================================================
//
// DER BEFUND: im Dropdown stand „Claude", als aktive KI „ChatGPT". Die Auswahl kannte nur EINEN
// Cloud-Wert (`cloud`), und WELCHER Anbieter dahinter arbeitete, entschied die Fabrik nach einer
// Vorzugsregel (OpenAI vor Anthropic), von der die Fläche nichts wusste. Seit diesem Auftrag sind
// ChatGPT (OpenAI) und Claude (Anthropic) ZWEI Auswahlwerte, und was gewählt ist, bestimmt den
// Empfänger — ohne Vorzugsregel, ohne heimlichen Wechsel.
export const REASONER_CLOUD_ANBIETER = ["openai", "anthropic"] as const;
export type ReasonerCloudAnbieter = (typeof REASONER_CLOUD_ANBIETER)[number];
// Der lesbare Name je Anbieter für SERVERSEITIGE Sätze (Prüfergebnis, Fehlerzeilen). Die Fläche
// leitet denselben Namen aus dem Clientnamen ab (`apps/web/src/lib/aiOverview.ts`); dass beide
// gleich lauten, prüft `tests/ki-anbieterwahl`.
export const REASONER_CLOUD_ANBIETER_NAME: Readonly<Record<ReasonerCloudAnbieter, string>> = {
  openai: "ChatGPT (OpenAI)",
  anthropic: "Claude (Anthropic)",
};

// KI-Verwaltung (Pedi 02./03.07.): je Aufgabe bewusst wählen.
//  - "auto"          Vorgabe-Cloud-Anbieter → lokal → deterministisch (was verfügbar ist, in dieser
//                    Reihenfolge). Der Vorgabe-Anbieter ist der erste eingerichtete in der Reihenfolge
//                    von REASONER_CLOUD_ANBIETER — GENAU EIN externer Anbieter je Kette, nie beide.
//  - "openai"        ChatGPT (OpenAI) verlangen (JOB 3134; ehrlicher deterministischer Ersatz, wenn
//                    nicht eingerichtet oder gescheitert — nie der andere externe Anbieter)
//  - "anthropic"     Claude (Anthropic) verlangen (JOB 3134; dieselbe Zusage)
//  - "local"         den EIGENEN lokalen LLM verlangen (SCRUM-424; ehrlicher Fallback)
//  - "deterministic" bewusst ohne Modell
//
// ABGELÖST, NUR NOCH ALS EINGABE GEDULDET (JOB 3134): "cloud" und "model" waren „das Cloud-Modell
// verlangen" ohne Anbieter. Sie werden an jeder Eingangsstelle (Datenbank, Deploy-ENV, Schreibweg)
// auf den Anbieter migriert, der unter der alten Vorzugsregel geantwortet hätte, und das wird
// gemeldet (`ReasonerConfigStatus.migration`). Sie stehen NUR deshalb weiter im Typ, weil Leser
// ausserhalb dieses Moduls (`klara-policy.ts`) sie als Eingabewert kennen; eine gespeicherte oder
// wirksame Zuordnung trägt sie nach der Normalisierung nie mehr (`ReasonerTaskConfig`).
export type ReasonerLegacyChoice = "model" | "cloud";
export type ReasonerAktiveWahl = "auto" | ReasonerCloudAnbieter | "local" | "deterministic";
export type ReasonerTaskChoice = ReasonerAktiveWahl | ReasonerLegacyChoice;

// Die NACHVOLLZIEHBARE Migration: welcher alte Wert wurde wohin überführt. Sie steht in der
// Konfigurationsantwort, solange die Laufzeit-Zuordnung aus migrierten Werten besteht, und
// verschwindet mit der nächsten ausdrücklichen Speicherung (die dann nur noch neue Werte trägt).
export interface ReasonerWahlMigration {
  von: ReasonerLegacyChoice;
  nach: ReasonerAktiveWahl;
}
export interface ReasonerPolicyMigration {
  global?: ReasonerWahlMigration;
  perTask: Partial<Record<ReasonerTask, ReasonerWahlMigration>>;
}

// Was die Fläche über EINEN externen Anbieter wissen darf — Metadaten, nie ein Schlüssel.
// `grund` steht NUR, wenn der Anbieter nicht eingerichtet ist, und nennt die fehlende Voraussetzung
// mit Env-NAMEN (z. B. „OPENAI_API_KEY fehlt"); ein eingerichteter Anbieter trägt Clientname und
// Modell, so wie das Laufprotokoll sie später nennt.
export interface ReasonerCloudAnbieterStatus {
  configured: boolean;
  name?: string;
  model?: string;
  grund?: string;
}

// R-0702: die HERKUNFT eines KI-Zugangs kommt aus der zentralen Zugangsverwaltung dieses Servers
// (`anbieter-herkunft.ts`), nicht aus einer Deutung der Modellkennung im Browser. `nachweis` sagt,
// wie belastbar die Angabe ist: `behauptet` = Angabe des Anbieters zu seinem Sitz, von KLARWERK
// nicht geprüft; `geprueft` = ein belegter Nachweis liegt vor (heute für keinen Zugang);
// `unbekannt` = es gibt keine Angabe (dann ist auch `land` null).
export type ReasonerHerkunftNachweis = "geprueft" | "behauptet" | "unbekannt";

export interface ReasonerZugangHerkunft {
  land: string | null; // ISO-3166-Alpha-2, klein geschrieben (z. B. "us"), oder null
  nachweis: ReasonerHerkunftNachweis;
}

// R-0299: der Wissensstand eines Modells — der vom Hersteller VERÖFFENTLICHTE „knowledge cutoff",
// NUR aus belegten Herstellerangaben (`anbieter-herkunft.ts`). Er ist nicht dasselbe wie das Ende der
// Trainingsdaten (Anthropic nennt beides getrennt). Fehlt der Beleg, ist `stand` null, `nachweis`
// „unbekannt", und `quellenbedarf` nennt die fehlende Quelle.
export interface ReasonerModellWissensstand {
  stand: string | null;
  nachweis: "belegt" | "unbekannt";
  quelle: string | null;
  /** Wann die Herstellerquelle gelesen wurde (ISO-Datum); `null` ohne Beleg. */
  abgerufen: string | null;
  quellenbedarf: string | null;
}

// R-0299: die Karte „Betreiber und Wissensstand" — wer das gerade antwortende Modell betreibt,
// woher er kommt und bis wann das Wissen des Modells reicht. Nur Metadaten, nie ein Schlüssel.
export interface ReasonerBetreiberKarte {
  /** Der Zugang, über den gerade geantwortet würde; `null`, wenn kein Modell arbeitet. */
  zugang: ReasonerCloudAnbieter | "local" | null;
  /** Lesbarer Betreibername (z. B. „ChatGPT (OpenAI)"); beim Server des Betreibers `null`. */
  betreiber: string | null;
  /** Die Modellkennung, wie der Client sie meldet; `null`, wenn keine bekannt ist. */
  modell: string | null;
  herkunft: ReasonerZugangHerkunft | null;
  wissensstand: ReasonerModellWissensstand | null;
  /** Wie es um die Erreichbarkeit des Zugangs steht — siehe `ReasonerKiVerfuegbarkeit`. */
  verfuegbarkeit: ReasonerKiVerfuegbarkeit | null;
}

// Ben nacharbeit-7/-9 (R-0940/R-2142): was der Server über die Erreichbarkeit des Glieds WEISS, das
// die Ausführung als ERSTES ruft — aus den vorhandenen Kantensignalen (`providerReachability`):
//   · "erreichbar"   — es hat zuletzt (innerhalb der Frist) wirklich geantwortet;
//   · "ungeprueft"   — eingerichtet und freigegeben, aber noch ohne frischen Befund;
//   · "unerreichbar" — es ist zuletzt gescheitert. Der nächste Lauf versucht es TROTZDEM zuerst
//                      (`runTask`); `modus` und `anbieter` nennen es deshalb weiter. Ein Ersatzweg
//                      wird nicht behauptet — er steht erst fest, wenn dieser Versuch scheitert.
// `null`: es ist gar kein Modell in der freigegebenen Kette (keins eingerichtet, keine Freigabe,
// abgeschaltet) — dann gibt es auch nichts zu erreichen.
export type ReasonerKiVerfuegbarkeit = "erreichbar" | "ungeprueft" | "unerreichbar";

// R-0599: die KI-Lage für JEDEN angemeldeten Nutzer (GET /api/ki-lage, ko.read) — ob gerade eine
// externe, eine hausinterne oder keine KI arbeitet, welcher Anbieter dahintersteht und woher er
// kommt. BEWUSST OHNE Modellnamen und ohne Schlüssel: der Modellname bleibt Admin-Sicht
// (WP-VIP2-GATE); der Anbieter ist für den Datenschutz die Auskunft, die der Mensch braucht.
export interface ReasonerKiLage {
  modus: "extern" | "intern" | "keine";
  anbieter: ReasonerCloudAnbieter | "local" | null;
  anbieterName: string | null;
  herkunft: ReasonerZugangHerkunft | null;
  verfuegbarkeit: ReasonerKiVerfuegbarkeit | null;
  zuletztBestaetigtAm?: string;
}

// SCRUM-525 P.5 (WP-C): Herkunft der AKTIVEN Policy — "env" (Deploy-ENV KLARWERK_REASONER_POLICY,
// deklarativ pro Deploy, per Admin-Schreibpfad NICHT änderbar), "db" (persistierte Admin-Wahl) oder
// "default" (nichts konfiguriert/geladen, inkl. eines fail-closed Ladefehlers — s. Reasoner.setTaskConfig).
export type ReasonerPolicySource = "env" | "db" | "default";

// ================================================================================================
// D5 · DIE ADMINISTRATIVE KI-ABSCHALTUNG DES FRAGEWEGS — EIN BENANNTER ZUSTAND, KEIN NEUER SCHALTER.
// ================================================================================================
//
// Der Zustand ist der schon bestehende Adminweg: `PUT /api/reasoner/config` mit der Wahl
// `deterministic` für die Aufgabe `answer` (global oder je Aufgabe), gespeichert in der Tabelle
// `reasoner_policy` und beim Start wieder geladen (`loadPersistedPolicy`). Neu ist allein, dass er
// hier einen Namen bekommt und der Frageweg ihn als Sperre liest.
//
// DREI LAGEN SIND AUSDRÜCKLICH KEINE ABSCHALTUNG, obwohl auch in ihnen kein Modell rechnet:
//   · die fehlende Freigabe für öffentliche KI (`kiFreigabe`) — sie sperrt nur den Cloudweg;
//   · eine Modellstörung oder ein nicht eingerichtetes Modell — die Kette fällt dann auf den
//     deterministischen Ersatz, ohne dass jemand etwas abgeschaltet hat;
//   · der Ladefehler beim Start (`LOAD_FAILURE_FALLBACK_POLICY`) und die Deploy-Vorgabe über
//     `KLARWERK_REASONER_POLICY` — beide stehen nicht in der gespeicherten Adminwahl.
// Nur die GESPEICHERTE Adminwahl (`policySource === "db"`) schaltet ab.
export interface ReasonerKiAbschaltung {
  /** `true` genau dann, wenn die gespeicherte Adminwahl für `answer` `deterministic` ist. */
  readonly abgeschaltet: boolean;
  /** Die wirksame Wahl für die Aufgabe `answer`. */
  readonly wahl: ReasonerAktiveWahl;
  /** Woher die wirksame Policy stammt. */
  readonly quelle: ReasonerPolicySource;
}

// ================================================================================================
// JOB 3549 · DIE ADMINFREIGABE FÜR ÖFFENTLICHE KI — ZWEI SCHALTER, GETRENNT, NIE VORGEGEBEN.
// ================================================================================================
//
// PEDIS ENTSCHEIDUNG (10.09. 21:25, über Codex 07cc6d07), auf die dieser Typ gebaut ist:
//   „Öffentliche KI nur nach AUSDRÜCKLICHER Adminfreigabe. Keine Freigabe, kein Egress — auch nicht
//    bei einer Instanz, die heute läuft. Vertrauliche Inhalte zusätzlich mit Warnhinweis.
//    Bloße frühere NUTZUNG ist KEINE Zustimmung. Im Zweifel gilt: gesperrt."
//
// WARUM ZWEI SCHALTER UND NICHT EINER. „Darf überhaupt etwas an eine öffentliche KI" und „darf auch
// VERTRAULICHES dorthin" sind zwei Fragen, und die zweite ist die teurere. Wer die erste beantwortet,
// bekommt die zweite nicht stillschweigend dazu (das ist genau die Vermengung, die SCRUM-502 als
// harte Coderegel gelöst hatte und die jetzt der Administrator entscheidet).
//
// WARUM `?: boolean` UND NICHT `?: true`. Der Typ beschreibt auch, was aus der DATENBANK
// zurückkommt — dort kann ein Altbestand oder eine Rücknahme `false` tragen. Für die WIRKUNG gilt
// trotzdem nur eine Regel, und die steht in `Reasoner.oeffentlicheKiErlaubt`: **nur `true` erlaubt;
// `false` und „fehlt" sperren gleich.** Der Testhelfer (`testhelfer-ki-freigabe.ts`, JOB 3550)
// verengt seine eigene Eingabe deshalb auf `?: true` — ihm ist `false` nicht einmal schreibbar.
export interface ReasonerKiFreigabe {
  // Grundfreigabe: es darf überhaupt etwas an eine öffentliche KI gehen.
  oeffentlicheKi?: boolean;
  // Zweite, GETRENNTE Freigabe: auch als vertraulich eingestufter Text darf dorthin. Ohne die
  // Grundfreigabe wirkungslos (sie ist eine Erweiterung, keine Umgehung).
  vertraulicheInhalte?: boolean;
}

// KI-WAHL-BETRIEBSABNAHME · Antwort 29 (BEN, Nacharbeit 7): die Vertraulichkeitsstufen, für die der
// Administrator eine EIGENE Anbieterwahl treffen kann — dieselben drei Werte wie
// `knowledge-object`s `Confidentiality` (hier gespiegelt, weil der Reasoner über seine Modulgrenze
// nicht in `knowledge-object` greift).
export const REASONER_SCHUTZSTUFEN = ["intern", "vertraulich", "streng_vertraulich"] as const;
export type ReasonerSchutzstufe = (typeof REASONER_SCHUTZSTUFEN)[number];

// Die Wahl JE SCHUTZSTUFE. Sie geht der Aufgabenwahl vor, sobald ein Lauf eine Stufe trägt.
// „Keine KI" ist der Wert `deterministic`: in der Kette steht dann kein Modell — auch nicht für
// Hintergrundwege dieser Stufe (Konflikt-/Dublettenurteil, Anreicherung).
export type ReasonerSchutzstufenWahl = Partial<Record<ReasonerSchutzstufe, ReasonerAktiveWahl>>;

// KI-WAHL-BETRIEBSABNAHME · Antwort 13 (BEN, Nacharbeit 7): was ein ANGEMELDETER Nutzer über den
// Ausführer EINER Aufgabe erfährt — den tatsächlich arbeitenden Dienst, seine Verfügbarkeit und seine
// Einschränkungen. Geheimnisfrei: Anbieterkennung, nie Schlüssel, Adresse oder Modellkennung.
export type ReasonerAusfuehrer = ReasonerCloudAnbieter | "local" | "deterministic";
export type ReasonerAusfuehrungsEinschraenkung =
  // Ein Cloud-Anbieter ist gewählt, die Grundfreigabe für öffentliche KI fehlt — es arbeitet keine KI.
  | "freigabe_fehlt"
  // Es arbeitet ein Cloud-Anbieter; vertraulich eingestufte Texte gehen ohne zweite Freigabe NICHT dorthin.
  | "vertraulich_ohne_cloud"
  // Der Administrator hat die KI abgeschaltet.
  | "ki_abgeschaltet"
  // Der Ausführer war zuletzt nicht erreichbar.
  | "nicht_erreichbar";
export interface ReasonerAusfuehrung {
  // Wer bei einem nicht vertraulichen Text TATSÄCHLICH arbeitet (die gegatete Kette DIESER Aufgabe).
  ausfuehrer: ReasonerAusfuehrer;
  // Was für DIESE Aufgabe gewählt ist (ohne Freigaberiegel) — weicht ab, wenn die Freigabe fehlt.
  gewaehlt: ReasonerAusfuehrer;
  verfuegbar: boolean;
  einschraenkungen: ReasonerAusfuehrungsEinschraenkung[];
  // Antwort 29: Schutzstufen, für die der Administrator „Keine KI" gewählt hat.
  keineKiFuer: ReasonerSchutzstufe[];
  // BEN, Nacharbeit 10: wer bei einem Text JEDER Stufe tatsächlich arbeitet — dieselbe Auflösung
  // wie der Lauf (Stufenregel, Freigabe, Vertraulichkeit). `ausfuehrer` ist `jeStufe.intern`.
  jeStufe: Record<ReasonerSchutzstufe, ReasonerAusfuehrer>;
  // BEN, Nacharbeit 11: die Verfügbarkeit JE STUFE aus derselben Stufenkette; `verfuegbar` ist
  // `verfuegbarJeStufe.intern`.
  verfuegbarJeStufe: Record<ReasonerSchutzstufe, boolean>;
  // `true`, wenn mindestens eine Stufe einen anderen Ausführer hat als „intern".
  stufenAbweichend: boolean;
}

// ================================================================================================
// AUFNAHME 20260922 (R-0305, R-1099) · DAS MODELL DER ZWEITMEINUNG — AUSDRÜCKLICH GEWÄHLT.
// ================================================================================================
//
// Eine Zweitmeinung schickt dieselbe Frage samt derselben Grundlage an ein ZWEITES Modell. Wer das
// ist, entscheidet der Administrator — nicht eine Vorzugsregel und nicht „der andere Anbieter, der
// zufällig eingerichtet ist". Das ist Pedis Regel aus JOB 3134 („was gewählt ist, bestimmt den
// Empfänger") auf den zweiten Empfänger angewandt. Ohne Wahl gibt es keine Zweitmeinung und damit
// keinen zusätzlichen Empfänger. Ein externer Anbieter braucht zusätzlich dieselbe Adminfreigabe wie
// jeder Cloudweg (`kiFreigabe`); der deterministische Ersatz ist bewusst KEINE Wahl — er ist kein
// zweites Modell, und eine Gegenüberstellung mit ihm wäre keine zweite Einschätzung.
export const REASONER_ZWEITMEINUNG_WAHLEN = [...REASONER_CLOUD_ANBIETER, "local"] as const;
export type ReasonerZweitmeinungWahl = (typeof REASONER_ZWEITMEINUNG_WAHLEN)[number];

// ================================================================================================
// produkt:20261009:referenzki-pruefdienst (REF-02) · DIE ADMINISTRATIV ERLAUBTEN REFERENZ-PRÜFER.
// ================================================================================================
//
// Die Referenz-KI prüft AUSSCHLIESSLICH, ob genannte Fundstellen die Aussagen einer Antwort tragen.
// Wer das sein darf, legt der Administrator fest — als GEORDNETE Liste erlaubter Optionen, nicht als
// Vorzugsregel. Gewählt wird je Anfrage die erste Option, die eingerichtet, freigegeben und mit einem
// ANDEREN tatsächlichen Modell als die Antwort besetzt ist (K7). Ohne Liste gibt es keine
// Referenzprüfung und damit keinen zusätzlichen Empfänger. Eigene Liste, keine Kopplung an die
// Zweitmeinung (eigener Auftrag): dieselben Werte, aber eine unabhängige Entscheidung.
export const REASONER_REFERENZ_WAHLEN = [...REASONER_CLOUD_ANBIETER, "local"] as const;
export type ReasonerReferenzWahl = (typeof REASONER_REFERENZ_WAHLEN)[number];

// Die WIRKSAME Zuordnung: nach der Normalisierung stehen hier nur noch aktive Werte — kein
// `cloud`, kein `model` (JOB 3134, s. ReasonerLegacyChoice).
export interface ReasonerTaskConfig {
  global: ReasonerAktiveWahl;
  perTask: Partial<Record<ReasonerTask, ReasonerAktiveWahl>>;
  // JOB 3549: die Adminfreigabe. FEHLT sie, ist nichts freigegeben — deshalb steht das Feld nach der
  // Normalisierung nur da, wenn wenigstens ein Schalter `true` ist (kein `{}`, kein `false`-Rest).
  // Ein fehlendes Feld ist damit dasselbe wie „gesperrt" und kein „noch nicht gefragt".
  kiFreigabe?: ReasonerKiFreigabe;
  // Antwort 29: die Wahl je Schutzstufe. Steht nur da, wenn wenigstens eine Stufe belegt ist.
  proSchutzstufe?: ReasonerSchutzstufenWahl;
  // R-0305/R-1099: das Modell der Zweitmeinung. Fehlt es, ist die Zweitmeinung aus.
  zweitmeinung?: ReasonerZweitmeinungWahl;
  // REF-02: die erlaubten Referenz-Prüfer in Vorzugsreihenfolge, ohne Doppelungen. Fehlt das Feld,
  // ist die Referenzprüfung aus (nach der Normalisierung nie eine leere Liste).
  referenzpruefung?: readonly ReasonerReferenzWahl[];
}

// ================================================================================================
// REF-02 · DIE ROLLEN EINER REFERENZPRÜFUNG — TATSÄCHLICHER ANBIETER UND TATSÄCHLICHES MODELL.
// ================================================================================================
//
// `anbieter` ist der Clientname (`cloud:openai:…`, `anthropic:…`, `local:…`, `deterministic`),
// `modell` der reine Modellbezeichner — `null`, wenn kein Modell gearbeitet hat (deterministischer
// Weg) oder der Client keinen nennt. Beides sind Infrastrukturangaben (WP-VIP2-GATE-2): sie gehen ins
// Prüfprotokoll, an den Fragenden nur die Stufe.
export interface ReferenzRolle {
  readonly anbieter: string;
  readonly modell: string | null;
  readonly stufe: ZweitmeinungStufe;
}

// Warum für DIESE Anfrage kein Referenz-Prüfer bereitsteht — jeder Grund benannt:
//   · nicht_eingerichtet  — keine Referenz-Option administrativ erlaubt;
//   · nicht_verfuegbar    — keine erlaubte Option ist eingerichtet bzw. nennt ein Modell;
//   · nicht_freigegeben   — für die erlaubten externen Optionen fehlt die Adminfreigabe bzw. eine
//                           Anbieterbindung lässt sie nicht zu;
//   · nicht_unabhaengig   — jede verbleibende Option ist mit dem Antwortmodell identisch;
//   · antwortmodell_unbekannt — das tatsächliche Antwortmodell dieser Anfrage ist nicht festgehalten,
//                           die Unabhängigkeit ist deshalb nicht nachweisbar.
export type ReferenzPrueferGrund =
  | "nicht_eingerichtet"
  | "nicht_verfuegbar"
  | "nicht_freigegeben"
  | "nicht_unabhaengig"
  | "antwortmodell_unbekannt";

/** Das Ergebnis EINES Referenz-Prüfaufrufs — Rohtext, Dauer und gemeldeter Verbrauch. */
export interface ReferenzAufrufErgebnis {
  /** Vom Transport für genau diesen erfolgreichen Modellaufruf gemeldete Identität. */
  readonly gemeldetesModell?: string;
  readonly text: string;
  readonly dauerMs: number;
  /** Tokenverbrauch, wie der Anbieter ihn meldet — fehlt, wenn keiner gemeldet wurde. */
  readonly verbrauch?: { readonly eingabe: number; readonly ausgabe: number };
}

/** Ein für eine konkrete Anfrage gewählter Referenz-Prüfer. Er kann nur prüfen, sonst nichts. */
export interface ReferenzPruefer {
  readonly rolle: ReferenzRolle;
  /** `true`: die Inhalte verlassen das Haus (Cloud oder nicht bestätigter lokaler Endpunkt). */
  readonly extern: boolean;
  /** Genau EIN Modellaufruf — kein Wiederholen, kein Ausweichen auf ein anderes Glied. */
  pruefe(
    system: string,
    user: string,
    vertraulich: boolean,
    maxTokens: number,
    // Ben nacharbeit-3: Anfrageabbruch UND Prüfzeitlimit — beendet die laufende Übertragung.
    signal?: AbortSignal,
  ): Promise<ReferenzAufrufErgebnis>;
}

export type ReferenzPrueferWahl =
  | { readonly pruefer: ReferenzPruefer }
  | { readonly grund: ReferenzPrueferGrund };

// ================================================================================================
// produkt:20261009:referenzki-adminauswahl (REF-03) · DIE LAGE JE REFERENZ-OPTION FÜR DIE ADMINSICHT.
// ================================================================================================
//
// Was die Verwaltung je Option zeigen muss: Anbieter, Modell, intern/öffentlich, ob eingerichtet,
// ob erlaubt (mit Vorrang) und — nur für erlaubte, eingerichtete Optionen — was ihren Einsatz
// gerade sperrt. Abgeleitet aus DENSELBEN Prüfungen wie `referenzPruefer`; nichts davon wird
// gespeichert. Ob die letzte Funktionsprüfung gelang, steht nicht hier, sondern im Audit.
//   · ki_abgeschaltet                       — die KI ist administrativ abgeschaltet (D5);
//   · keine_freigabe_externe_verarbeitung   — öffentliche Option ohne Grundfreigabe;
//   · nicht_erreichbar                      — verdrahtet, aber gerade nicht verfügbar;
//   · kein_pruefmodell                      — der Zugang nennt kein Modell oder prüft nicht.
export type ReferenzOptionSperre =
  | "ki_abgeschaltet"
  | "keine_freigabe_externe_verarbeitung"
  | "nicht_erreichbar"
  | "kein_pruefmodell";

export interface ReferenzOptionLage {
  readonly wahl: ReasonerReferenzWahl;
  /** `intern`: eigener lokaler Zugang · `oeffentlich`: externer Anbieter. */
  readonly art: "intern" | "oeffentlich";
  /** Clientname des Zugangs (kein Schlüssel) — `null`, wenn nicht eingerichtet. */
  readonly anbieter: string | null;
  /** Reiner Modellbezeichner — `null`, wenn nicht eingerichtet oder nicht genannt. */
  readonly modell: string | null;
  readonly eingerichtet: boolean;
  readonly erlaubt: boolean;
  /** Vorrang in der erlaubten Liste (1 = zuerst) — `null`, wenn nicht erlaubt. */
  readonly rang: number | null;
  readonly sperre: ReferenzOptionSperre | null;
  /** Dasselbe tatsächliche Modell wie die heute gewählte Antwort-KI — dann nie ihr Prüfer. */
  readonly gleichWieAntwortmodell: boolean;
}

export interface ReferenzLage {
  readonly optionen: readonly ReferenzOptionLage[];
  /** Das Modell, das Antworten heute zuerst schreibt — `null` ohne Modell (Ersatzmodus). */
  readonly antwortmodell: { readonly anbieter: string; readonly modell: string | null } | null;
  readonly freigabe: { readonly oeffentlicheKi: boolean; readonly vertraulicheInhalte: boolean };
}

// ================================================================================================
// AUFNAHME 20260922 (R-0305, R-1099) · DAS ERGEBNIS EINER ZWEITMEINUNG.
// ================================================================================================
//
// `stufe` statt Anbieter- oder Modellname: die Antwort geht an jeden fragenden Nutzer, und Anbieter
// und Modell sind Infrastrukturangaben der Adminsicht (WP-VIP2-GATE-2). Die Stufe sagt, was der
// Fragende zum Einordnen braucht — extern, im Haus oder Ersatzmodus ohne Modell.
export type ZweitmeinungStufe = "cloud" | "local" | "deterministic";

// Warum KEINE Gegenüberstellung entstand — jeder Grund benannt, keiner geraten:
//   · nicht_eingerichtet — der Administrator hat kein Modell für die Zweitmeinung gewählt;
//   · nicht_verfuegbar   — das gewählte Modell ist nicht eingerichtet oder nicht erreichbar verdrahtet;
//   · nicht_freigegeben  — für einen externen Anbieter fehlt die Adminfreigabe (bei vertraulichem
//                          Kontext die zweite Freigabe), oder eine Anbieterbindung lässt ihn nicht zu;
//   · nicht_unabhaengig  — die erste Antwort kam bereits von genau diesem Modell; ein zweiter Lauf
//                          desselben Modells wäre keine unabhängige Einschätzung;
//   · fehlgeschlagen     — das zweite Modell wurde gefragt und hat keine Antwort geliefert.
export type ZweitmeinungGrund =
  | "nicht_eingerichtet"
  | "nicht_verfuegbar"
  | "nicht_freigegeben"
  | "nicht_unabhaengig"
  | "fehlgeschlagen";

// Woran der Abgleich eine Abweichung festmacht. Bewusst nur Merkmale, die sich OHNE ein drittes
// Urteil prüfen lassen — der Abgleich bewertet keine Inhalte, er zeigt Warnzeichen:
//   · beantwortet — das eine Modell antwortet, das andere findet keine belastbare Grundlage;
//   · quellen     — beide nennen tragende Quellen, aber keine gemeinsame;
//   · zahlen      — beide nennen Zahlen, aber nicht dieselben.
export type ZweitmeinungAbweichung = "beantwortet" | "quellen" | "zahlen";

// Die zweite Antwort — dieselben Felder wie die erste, soweit sie für die Gegenüberstellung zählen.
// Ihre Quellen stammen aus DERSELBEN, bereits gefilterten Kandidatenmenge wie die der ersten.
export interface ZweitmeinungAntwort {
  answered: boolean;
  answer: string | null;
  sources: string[];
  citedSources: string[];
  demo: boolean;
  aiGenerated?: AiGeneratedMark;
}

export type ZweitmeinungErgebnis =
  | {
      status: "verglichen";
      ersteStufe: ZweitmeinungStufe;
      zweiteStufe: ZweitmeinungStufe;
      // Ben (Nacharbeit 17): die ERSTE Modellantwort, genau so, wie sie verglichen wurde — vor
      // jedem späteren Zuschnitt durch den Fragedienst (R-0346). Spalte A zeigt diesen Text, damit
      // Gegenüberstellung und Abgleich sich auf dasselbe Paar beziehen.
      erste: ZweitmeinungAntwort;
      zweite: ZweitmeinungAntwort;
      // `true` genau dann, wenn `abweichungen` nicht leer ist — ein Warnzeichen, dem jemand
      // nachgehen muss. `false` heißt NICHT „beide stimmen inhaltlich überein", sondern „der Abgleich
      // hat an seinen drei Merkmalen keinen Unterschied gefunden".
      abweichend: boolean;
      abweichungen: ZweitmeinungAbweichung[];
    }
  | { status: "nicht_moeglich"; grund: ZweitmeinungGrund };

// Die EINGABE einer Zuordnung (Schreibweg, Datenbankbestand, Deploy-ENV): darf noch die abgelösten
// Werte tragen; der Reasoner migriert sie und meldet die Migration.
export interface ReasonerTaskConfigEingabe {
  global: ReasonerTaskChoice;
  perTask: Partial<Record<ReasonerTask, ReasonerTaskChoice>>;
  // JOB 3549: WEGLASSEN LÄSST DIE FREIGABE UNVERÄNDERT (Vertrag §3). Das ist Absicht und nicht
  // Bequemlichkeit: der Admin-Schreibweg trägt bis heute nur `global`/`perTask`, und ein Speichern
  // der ZUORDNUNG darf eine erteilte Freigabe nicht beiläufig löschen — und eine fehlende nicht
  // beiläufig erteilen. Wer die Freigabe ändern will, nennt sie.
  kiFreigabe?: ReasonerKiFreigabe;
  // Antwort 29: wie `kiFreigabe` — WEGLASSEN lässt die Wahl je Schutzstufe unverändert, `null` oder
  // `{}` löscht sie. Unbekannte Stufen oder Werte werfen (nichts wird still verworfen).
  proSchutzstufe?: Partial<Record<string, unknown>> | null;
  // R-0305/R-1099: dieselbe Regel wie bei `kiFreigabe` — WEGLASSEN lässt die Wahl unverändert,
  // `null` schaltet die Zweitmeinung aus. So kann ein Speichern der Zuordnung, das von diesem Feld
  // nichts weiß, keinen zweiten Empfänger beiläufig löschen oder hinzufügen.
  zweitmeinung?: ReasonerZweitmeinungWahl | null;
  // REF-02: dieselbe Regel — WEGLASSEN lässt die Liste unverändert, `null` oder `[]` schaltet aus.
  referenzpruefung?: readonly ReasonerReferenzWahl[] | null;
}

export interface ReasonerConfigStatus {
  provider: string; // Label des aktiven Providers (kein Schlüssel)
  model?: string; // Modell-Label, falls ein echtes Modell konfiguriert ist
  configured: boolean; // ist ein echtes Modell verdrahtet & verfügbar?
  mode: ReasonerConfigMode; // "model" konfiguriert · sonst "demo" (deterministisch)
  fallbackAvailable: boolean; // deterministischer Fallback immer verfügbar (FR-RSN-04)
  supportsLocales: ReasonerLocale[];
  tasks: ReasonerTask[];
  // KI-Verwaltung v1: gewünschte Zuordnung + was je Aufgabe EFFEKTIV läuft (ehrlich).
  taskConfig: ReasonerTaskConfig;
  effective: Record<string, "model" | "deterministic">;
  // SCRUM-424: der eigene lokale LLM (verdrahtet & auswählbar?) + sein Anzeige-Label.
  cloudConfigured: boolean;
  localConfigured: boolean;
  localProvider?: string;
  // SCRUM-424: welche KI je Aufgabe EFFEKTIV zuerst arbeitet (cloud/lokal/deterministisch).
  effectiveProvider: Record<string, "cloud" | "local" | "deterministic">;
  // JOB 3134: dieselbe Auflösung, aber mit dem NAMEN des externen Anbieters statt der Stufe —
  // „extern" sagt nicht, WEM die Texte gezeigt werden. Bei Stufe cloud steht hier openai/anthropic,
  // sonst derselbe Wert wie in `effectiveProvider`.
  effectiveAnbieter: Record<string, ReasonerCloudAnbieter | "local" | "deterministic">;
  // Auftrag gesamt-ki-einwilligung (Bens B3): derselbe Wert für die GLOBALE Wahl, der die Urteile
  // (Dublette, Konflikt) folgen. Optional, damit vorhandene Statusattrappen gültig bleiben; wer ihn
  // auswertet, behandelt „fehlt" als „kein belegter Anbieter".
  effectiveAnbieterGlobal?: ReasonerCloudAnbieter | "local" | "deterministic";
  // JOB 3134: die beiden externen Anbieter EINZELN — eingerichtet oder nicht, und warum nicht.
  // `cloudConfigured` oben bleibt „irgendein externer Anbieter ist eingerichtet".
  cloudProviders: Record<ReasonerCloudAnbieter, ReasonerCloudAnbieterStatus>;
  // R-0702: die Herkunft je Zugang aus der zentralen Zugangsverwaltung, mit Nachweisstufe.
  // Optional, damit vorhandene Statusattrappen gültig bleiben; „fehlt" heißt „keine Angabe".
  herkunft?: Record<ReasonerCloudAnbieter | "local", ReasonerZugangHerkunft>;
  // R-0299: Betreiber und Wissensstand des gerade antwortenden Modells. Optional wie `herkunft`.
  betreiber?: ReasonerBetreiberKarte;
  // JOB 3134: der Anbieter, auf den „auto" (und die abgelösten Werte) heute aufgelöst werden — der
  // erste eingerichtete in der Reihenfolge von REASONER_CLOUD_ANBIETER; null, wenn keiner
  // eingerichtet ist. Die Fläche zeigt ihn neben „Auto", statt ihn raten zu lassen.
  autoAnbieter: ReasonerCloudAnbieter | null;
  // JOB 3134: die nachvollziehbare Migration abgelöster Werte (s. ReasonerPolicyMigration) — nur
  // gesetzt, solange die wirksame Zuordnung aus migrierten Werten besteht.
  migration?: ReasonerPolicyMigration;
  // SCRUM-525 P.5 (WP6): die Zuordnung IST persistent (Datenbank, eine Zeile). `true`, sobald die
  // wirksame Zuordnung aus der Persistenz stammt bzw. gerade dorthin geschrieben wurde; `false` für
  // den Default vor der ersten Speicherung und für die transiente Deploy-ENV. JOB 3134: der Wert
  // stand seit SCRUM-525 fest auf `false` (v1-Rest) und die Karte behauptete „gilt bis Neustart".
  persisted: boolean;
  // SCRUM-525 P.5 (WP-C): Herkunft der aktiven Policy — die Admin-UI zeigt bei "env" einen Sperrhinweis
  // (Änderung nur per Deploy/ENV), statt ein PUT zu erlauben, das serverseitig ohnehin 409 liefert.
  policySource: ReasonerPolicySource;
  // D5: der benannte Abschaltzustand des Fragewegs — abgeleitet, nicht zusätzlich gespeichert.
  kiAbschaltung: ReasonerKiAbschaltung;
}

// SCRUM-492: strukturierte Kollisionsfelder eines Widerspruchs — je Seite eine knappe Kernaussage
// (1 Satz) + der konkret kollidierende „streitwert" (z. B. „blau" vs. „rot"). streitwertWoertlich
// setzt der Parser: true, wenn der Streitwert wörtlich im zugehörigen Zitat vorkommt → belegter Fall,
// den die UI stärker hervorheben darf. Rein additiv/optional; gatet die Konflikt-Anlage NICHT.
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

// Berater-Konzept 04.07. (Stufe 2, kon-v1): striktes Modellurteil der Aufgabe „Konfliktprüfung".
// Rein inhaltlich (keine Autoren/Trust): vergleicht zwei Kerntexte A/B. Die Belegzitate werden
// nachgelagert wörtlich gegen die Texte geprüft (G-2), bevor daraus ein Konflikt entsteht.
export interface ConflictJudgeResult {
  relation: "widerspruch" | "doppelung" | "ueberholt" | "kein_konflikt" | "unsicher";
  older: "a" | "b" | null;
  confidence: number;
  begruendung: string;
  zitat_a: string;
  zitat_b: string;
  // SCRUM-492: optionale Kollisions-Anreicherung (Kacheln im Board). Fehlt sie, bleibt alles wie bisher.
  kollision?: Kollision;
  // R-0252 (Aufnahme gesamt-konfliktklassifikation): nur bei „widerspruch" — welche Arbeit vorliegt:
  // „regel" (zwei interne Festlegungen) oder „sache" (durch Belege entscheidbar). Fehlt = offen.
  arbeit?: "regel" | "sache";
  // R-0263: nur bei „widerspruch" — Klaras VORSCHLAG, ob B die Aussage A wirklich bestreitet
  // („widerspruch") oder sie nur für einen engeren Geltungsbereich genauer festlegt
  // („praezisierung", dann mit der spezielleren Seite und dem Geltungsbereich). Ein Vorschlag, keine
  // Entscheidung: entschieden wird auf der Konfliktseite von einer befugten Person.
  vorschlag?: KlaraVorschlagUrteil;
}

/** R-0263: Klaras Vorschlag im Urteil — Seiten als „a"/„b" (der Erkennungskern bildet sie auf Kennungen ab). */
export interface KlaraVorschlagUrteil {
  art: "widerspruch" | "praezisierung";
  spezieller?: "a" | "b";
  geltungsbereich?: string;
}

// WP-SHIP8-CLOSE (bens F1): schmaler Ergebnis-Vertrag der Judge-Flächen — der AUSGANG wird
// unterscheidbar. Vorher verschluckten die Judge-Methoden normale Provider-/HTTP-/Netz-/Parse-
// fehler intern und lieferten null — für Aufrufer ununterscheidbar von „kein Modell" oder einem
// echten Nicht-Treffer. failure benennt die Ursache; verdict null OHNE failure gibt es nicht
// (ein echtes „kein_konflikt"/„verschieden" ist ein NICHT-null-verdict).
// D-AISTATE PAKET 1 (bens V1, 23.07.): "confidential" = das Paar ist vertraulich, die Cloud-Kante
// wurde deshalb aus der Judge-Kette entfernt UND kein lokales Modell konnte einspringen. Ein
// unterscheidbarer, EHRLICHER Ausgang — NICHT "no-model" (ein Cloud-Modell IST konfiguriert, es
// darf nur vertraulichen Text nicht sehen) und NICHT "done".
export type JudgeFailure = "model-error" | "model-timeout" | "no-model" | "confidential";

// RT-001 (bens Sammel-Review 3): NEBEN der groben `failure` reist bei einem GEFANGENEN Providerfehler
// zusätzlich die ANBIETERNEUTRALE, strukturierte Fehlerklasse mit (HTTP-Status-/Fehlertyp-Kategorie).
// Der Runner leitet daraus die feine, ehrliche Ursache (auth/rate-limit/unreachable/bad-response) ab,
// OHNE die grobe Klasse vorher zu verdichten. Es wird NIE Rohmeldung/Secret/Provider-Detail geführt —
// providerFailure trägt ausschließlich {failureClass, status?}. Fehlt es (z. B. Antwort kam, war aber
// unverwertbar → null), bleibt der ehrliche grobe Rückfall.
export interface ConflictJudgeOutcome {
  verdict: ConflictJudgeResult | null;
  failure?: JudgeFailure;
  providerFailure?: ModelFailureInfo;
}

export interface DuplicateJudgeOutcome {
  verdict: DuplicateJudgeResult | null;
  failure?: JudgeFailure;
  providerFailure?: ModelFailureInfo;
}

// ================================================================================================
// R-1657 (ROADMAP 9.3) — LÜCKENERKENNUNG ÜBER DEN REASONER.
// ================================================================================================
//
// „KLARWERK analysiert regelmäßig, in welchen Themenbereichen wenig Wissen, geringer Trust oder hohe
// Konflikt-Dichte herrscht — und schlägt der Organisation Wissens-Sprints vor." Der Reasoner urteilt
// über KENNZAHLEN je Bereich (Name und Zähler), nie über Inhalte von Wissensobjekten. Ein Urteil wie
// beim Konflikt- und Dublettenurteil: nur ein Modell urteilt; ohne Modell bleibt es beim Ausgang
// `failure`, und der Aufrufer zeigt seine benannte Regel.
export const LUECKEN_GRUENDE = ["conflicts", "revalidation", "lowTrust", "thinKnowledge"] as const;
export type LueckenGrund = (typeof LUECKEN_GRUENDE)[number];

/** Die Kennzahlen EINES Bereichs, so wie der Betrachter ihn sieht. */
export interface LueckenBereich {
  bereich: string;
  objekte: number;
  validiert: number;
  mittleresVertrauen: number; // 0–100
  imKonflikt: number | null; // null = kein Konflikt-Eingang
  revalidierung: number;
  geringesVertrauen: number;
}

/** Das Urteil des Modells zu EINEM Bereich — nur Gründe, die die Kennzahlen tragen. */
export interface LueckenBereichsUrteil {
  bereich: string;
  sprint: boolean;
  tage: number; // 1–5; bei sprint=false bedeutungslos
  schwerpunkte: LueckenGrund[];
}

export interface LueckenUrteilOutcome {
  urteile: LueckenBereichsUrteil[] | null;
  failure?: JudgeFailure;
  providerFailure?: ModelFailureInfo;
  /** Der Anbieter, der geurteilt hat (nur bei `urteile`). */
  provider?: string;
}

// Berater-Konzept Duplikate 04.07. (Stufe D2, dup-v1): Überschneidungs-Profil zweier Kerntexte A/B.
// Struktur passt (namensgleich) zum OverlapVerdict der Duplikat-Kernlogik — der App-Root reicht das
// Modellurteil direkt an die (modul-reine) Erkennung weiter, ohne Umbau. Zitate werden nachgelagert
// wörtlich geprüft (G-2). „verschieden"/„unsicher" sind gültige Nicht-Treffer.
export interface DuplicateAspect {
  beschreibung: string;
  zitatA: string;
  zitatB: string;
}
export interface DuplicateJudgeResult {
  beziehung:
    | "identisch"
    | "a_enthaelt_b"
    | "b_enthaelt_a"
    | "teilweise"
    | "verwandt"
    | "verschieden"
    | "unsicher";
  aspects: DuplicateAspect[];
  nurInA: string;
  nurInB: string;
  empfehlung:
    | "zusammenfuehren"
    | "zusammenfuehren_pruefen"
    | "getrennt_lassen"
    | "verwandt_verlinken";
  confidence: number;
  begruendung: string;
}

// WP-IC-4 (Schritt 4 des abgenommenen Cockpit-Flows): KI-Gruppierung der eingegrenzten
// Import-Kandidaten. Eingabe ist SPARSAM (id, kanonisierter Titel, kurzer kanonisierter Text,
// optional IC-1-Thema — NIE volle Bodies zur Cloud); Ergebnis sind 3–8 thematische Gruppen mit
// Zuordnung jeder Id zu GENAU einer Gruppe. `kind` markiert die deterministisch beschrifteten
// Gruppen (Auffanggruppe/Ohne Thema) — die UI lokalisiert sie DE/EN/NL selbst.
export interface GroupCandidateInput {
  id: string;
  title: string;
  text?: string;
  theme?: string | null; // IC-1-Thema (kanonisch) — Basis der ehrlichen deterministischen Gruppierung
}

export interface CandidateGroup {
  title: string;
  ids: string[];
  kind?: "catchall" | "no-theme";
}

// Ohne funktionierendes Modell (no-model/model-timeout/model-error) kommt die EHRLICHE
// deterministische Themen-Gruppierung (demo:true) — der Flow bleibt IMMER benutzbar; die UI
// kennzeichnet „Ohne KI gruppiert".
// WP-SHIP9-S1 (bens W2-Auflage): "confidential" = ein Cloud-Modell IST konfiguriert und die
// Task-Policy wäre cloud-geeignet (auto/cloud/model), aber die Cloud-Kante wurde wegen
// vertraulicher Kandidaten aus der Kette entfernt und kein lokales Modell konnte einspringen —
// vorher lief das irreführend unter "no-model". Additive Union, nur der group-Task.
export interface GroupCandidatesResult {
  groups: CandidateGroup[];
  demo: boolean;
  fallbackReason?: "no-model" | "model-timeout" | "model-error" | "confidential";
}

// WP-SAMMEL20-FIX (bens Fix 2, IC-3): EHRLICHES Ergebnis der Prompt→Kriterien-Ableitung. criteria
// ist das rohe Modell-JSON (Sanitisieren macht library-analytics) — oder null. fallbackReason
// unterscheidet die Ausfall-Ursache (Muster wie groupCandidates); null = das Modell hat geliefert
// ODER es war (leerer Prompt) gar nichts gefragt. Ein Ausfall wird vom Aufrufer SICHTBAR gemeldet,
// statt still als „alles passt" durchzurutschen.
export interface ImportCriteriaResult {
  criteria: unknown | null;
  // WP-SHIP9-S2 (bens Folgeschnitt B4): "confidential" additiv — Cloud-KI konfiguriert und select-Policy
  // cloud-geeignet, aber die Cloud-Kante wegen vertraulicher Kandidaten ausgeschlossen (kein lokales
  // Modell sprang ein); vorher irreführend „no-model".
  fallbackReason: "no-model" | "model-timeout" | "model-error" | "confidential" | null;
}

// WP-BILD-1c (Pedis Präzisierung 20.07.): KI-Bildbeschreibung als VORSCHLAG beim Bearbeiten der
// Fußnote — nie automatisch gespeichert. Ehrlichkeit vor Vollständigkeit: ohne funktionierendes
// Vision-Modell ist text null und fallbackReason erklärt warum (dieselben Ursachen wie beim
// structure-Task, WP-D8/D10) — es gibt KEINE Pseudo-Beschreibung.
export interface DescribeImageResult {
  text: string | null; // kurzer, nüchterner Beschreibungs-Vorschlag — oder ehrlich null
  demo: boolean; // true = kein echtes Modell hat geantwortet
  // WP-SHIP9-S2 (bens Folgeschnitt B4): "confidential" additiv — Cloud-Vision konfiguriert, aber wegen
  // vertraulichem Bild ausgeschlossen (kein lokales Modell sprang ein); vorher irreführend „no-model".
  fallbackReason?: "no-model" | "model-timeout" | "model-error" | "confidential";
  // WP-BILD-1f (Pedi 22.07.): true, wenn der Vorschlag WIRKLICH mit dem umgebenden Dokument-Kontext
  // erzeugt wurde (Kontext lag vor UND ging über denselben Cloud-Weg wie das Bild mit). Die UI
  // kennzeichnet den Vorschlag dann als „mit Dokument-Kontext erzeugt". Bei vertraulichem Bild
  // (Cloud ausgeschlossen) gibt es KEINEN Vorschlag und damit auch kein withContext.
  withContext?: boolean;
  // AUFTRAG-mega61 Block F: die maschinenlesbare Kennzeichnung nach Artikel 50 Absatz 2 der
  // KI-Verordnung. Sie wird ZENTRAL an der Dienstgrenze gesetzt (ReasonerService), damit sie
  // nicht an jedem Provider einzeln vergessen werden kann; die Provider bauen ihr Ergebnis
  // unverändert ohne sie. Deshalb hier optional — die Zusage „immer gesetzt" gilt ab dem
  // Dienst und ist genau dort getestet.
  aiGenerated?: AiGeneratedMark;
  // ============================================================================================
  // JOB 1164 · D1 (TV1 Stufe 1): DER TITELVORSCHLAG — ADDITIV, OPTIONAL, SERVERINTERN.
  // ============================================================================================
  //
  // WAS ES IST: die Ableitung aus `titel-vorschlag.ts`, an derselben Dienstgrenze gesetzt wie
  // `aiGenerated` (service.ts, `describeImage`). Es entsteht KEIN zweiter Modellaufruf — die
  // Ableitung ist eine reine Funktion über das bereits vorliegende Ergebnis.
  //
  // WAS ES NICHT IST: ein sichtbarer Nutzen. Kein Anwender sieht heute einen Titelvorschlag; der
  // Renderer ist Stufe 2 und existiert nicht. Diese Zeile darf nichts anderes behaupten.
  //
  // GESETZT NUR IM ERFOLGSFALL. Konnte kein Titel abgeleitet werden, FEHLT das Feld — es steht
  // dann nicht mit `titel: null` da. „Kein Feld" ist eindeutig; ein Feld ohne Titel wäre etwas,
  // das man für einen Vorschlag halten kann. Der Werteraum ist damit enger als der Typ; der Typ
  // trägt die vollständige Form, weil Stufe 2 den Grund anzeigen können soll, ohne den Draht
  // erneut zu ändern.
  //
  // WARUM DIE FORM HIER AUSGESCHRIEBEN STEHT UND NICHT IMPORTIERT WIRD — gemessen, nicht
  // vermutet: `titel-vorschlag.ts` importiert `DescribeImageResult` aus DIESER Datei. Ein
  // `import type { TitelVorschlagErgebnis } from "./titel-vorschlag"` schließt den Ring, und
  // `.dependency-cruiser.cjs` (`no-circular`, severity error, `tsPreCompilationDeps: true`)
  // meldet ihn als Verstoß — nachgemessen in diesem Durchgang:
  //   `titel-vorschlag.ts → types.ts → titel-vorschlag.ts`.
  // Dieselbe Begründung, aus der `REASONER_TASKS` in dieser Datei liegt (s. dort), verbietet also
  // den umgekehrten Import.
  //
  // DASS DIE BEIDEN FORMEN NICHT AUSEINANDERLAUFEN, SICHERT DER COMPILER: `describeImage` weist
  // hier das Ergebnis von `titelVorschlag()` zu. Divergiert eine Seite, ist die Zuweisung ein
  // Typfehler — die Kopplung ist geprüft, nicht behauptet. Zusätzlich vergleicht
  // `tests/reasoner/job1164-wiretyp-dienstgrenze.test.ts` beide Formen im Quelltext.
  titelVorschlag?:
    | { readonly titel: string; readonly grund: "abgeleitet" }
    | { readonly titel: null; readonly grund: "kein_text" | "demo" | "vertraulich" | "leer" };
}

// Key-Test (Pedi 02.07.): Ergebnis eines echten Mini-Aufrufs — ehrlich, keine Vermutung.
export interface ReasonerProbeResult {
  ok: boolean;
  provider: string; // Label (kein Schlüssel)
  mode: "model" | "deterministic";
  detail: string; // ehrliche Begründung (z. B. "Modell-API antwortete mit 401")
  at: string; // Zeitstempel des Tests (ISO)
  // JOB 3134: WELCHER externe Anbieter geprüft wurde — der, den die gespeicherte globale Wahl
  // bestimmt. Fehlt das Feld, wurde kein externer Anbieter geprüft (Wahl lokal/deterministisch oder
  // nichts eingerichtet); `detail` sagt dann, warum.
  anbieter?: ReasonerCloudAnbieter;
  // ==============================================================================================
  // JOB 3420 (UX-10b) — DIE GEMESSENE URSACHE, DAMIT DIE KARTE NICHT RATEN MUSS.
  // ==============================================================================================
  //
  // GESETZT WERDEN SIE AUSSCHLIESSLICH IM `catch` von `probe()`/`probeLocal()` (service.ts), aus
  // `classifyModelFailure(error)` bzw. — für `anbieterGrund` — aus einem echten `ModelHttpError`.
  // Die frühen Rückgaben („kein externer Anbieter gewählt", „nicht eingerichtet", „kein lokaler LLM
  // verdrahtet") setzen sie NICHT: dort ist nichts gescheitert. Ein FEHLENDES Feld heisst deshalb
  // „nicht gemessen" und gerade nicht „unbekannter Fehler" — den trägt `fehlerklasse: "unknown"`.
  //
  // SIE TRAGEN NIE EIN GEHEIMNIS. `fehlerklasse` und `status` sind Metadaten; `anbieterGrund` ist
  // die vom Anbieter selbst gelieferte, bereits gekappte und geheimnisfreie Begründung (JOB 3122,
  // Aufbereitung in `model-client.ts`) — hier wird sie unverändert durchgereicht, nicht gedeutet.
  //
  // Der Client spiegelt dieselben drei Felder in `apps/web/src/api/types.ts` (er darf nicht aus
  // `services/` importieren); die Ableitung darüber ist `apps/web/src/lib/kiTestBefund.ts`.
  fehlerklasse?: ModelFailureClass;
  status?: number;
  anbieterGrund?: string;
}

// PAKET 2 (D-AISTATE, Pedi 23.07.): ehrlicher Erreichbarkeits-Zustand für die Top-Badges — „aktiv"
// heißt zuletzt WIRKLICH erreichbar, nicht nur konfiguriert (isAvailable = client !== undefined).
//  - "none":        kein Modell konfiguriert.
//  - "unverified":  konfiguriert, aber (noch) keine frische Erreichbarkeits-Antwort (Cache leer/abgelaufen).
//  - "active":      zuletzt erreichbar (echte probe/Task-Antwort innerhalb der Cache-Frist).
//  - "unreachable": konfiguriert, aber zuletzt NICHT erreichbar (Key abgelaufen, Tunnel aus, Ausfall).
export type ReasonerReachability = "none" | "unverified" | "active" | "unreachable";

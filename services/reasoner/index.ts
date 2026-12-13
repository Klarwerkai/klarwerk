// Öffentliche API des Moduls reasoner.
export {
  lesungBewahrtOrte,
  quellenAmStandort,
  standortWoerter,
  suchStandorte,
} from "./src/suchstandort";
export { hatEigenenGeltungszusatz } from "./src/suchbedingungen";
export {
  QUELLWORTLAUTE,
  THEMENSTELLE,
  formatiereQuellwortlaute,
  type Quellabsatz,
} from "./src/quellwortlaute";
export {
  Reasoner,
  DEFAULT_REASONER_POLICY,
  LOAD_FAILURE_FALLBACK_POLICY,
  isValidReasonerChoice,
  // SCRUM-525 P.5 (WP-C): eigener Fehlertyp für den Admin-Schreibpfad, wenn ein ENV-Override aktiv ist.
  ReasonerPolicyLockedError,
  // JOB 3353 B: der GEMESSENE Ausgang „vertraulich, Cloud ausgeschlossen, kein zulässiger Anbieter".
  // Die Route bildet AUSSCHLIESSLICH diesen Typ auf 409/CONFIDENTIAL_CLOUD_BLOCKED ab — jeder andere
  // Fehler bleibt, was er ist (Begründung am Typ selbst).
  ConfidentialCloudBlockedError,
  // WP-BILD-1c: die eine Task-Liste + der Bild-Daten-Deckel des describe-Aufrufs (Route/Tests).
  REASONER_TASKS,
  MAX_DESCRIBE_IMAGE_DATAURL_CHARS,
  // WP-IC-4: harte Kappung der KI-Gruppierung (Route lehnt darueber ehrlich ab).
  MAX_GROUP_CANDIDATES,
  // produkt:20261009:referenzki-pruefdienst (REF-02): das tatsächliche Antwortmodell einer Antwort.
  antwortRolleVon,
} from "./src/service";
// WP-BILD-1f (bens P3): strikte, frühe Bild-Validierung der describe-Route (Format, strikte
// Base64, dekodierte Bytegrenze, Magic-Bytes-Abgleich) — komplett VOR jedem Provider-Aufruf.
export {
  MAX_DESCRIBE_IMAGE_BYTES,
  validateDescribeImageDataUrl,
  type DescribeImageRejection,
  type DescribeImageVerdict,
} from "./src/image-validation";
export {
  DeterministicProvider,
  type ReasonerProvider,
  // SCRUM-360 / AG-03: begrenzte, status-/trust-bewusste Top-K-Kandidatenauswahl.
  DEFAULT_TOP_K,
  selectCandidates,
  answerStanding,
  sourceLabel,
  rankCandidates,
  statusTrustBoost,
  type RankedCandidate,
  // AUFTRAG-mega53 A1: die absolute Mindestsubstanz — darunter trägt auch der beste Treffer nichts.
  MIN_ANSWER_SUBSTANCE,
  // AUFTRAG-mega59 BLOCK I — `meetsRelevanceThreshold` UND `meetsAnswerSubstance` STANDEN HIER, OHNE
  // EINEN EINZIGEN AUFRUFER AUSSERHALB VON `provider.ts`.
  //
  // Beide hatten genau einen Nutzer: eine Testzusicherung. Ein Re-Export in dieser Datei ist aber die
  // ÖFFENTLICHE FLÄCHE des Moduls — er sagt jedem Aufrufer „das darfst du benutzen, und es bleibt".
  // Für einen Testhelfer ist das eine Zusage, die niemand geben wollte: sie bindet die Entkopplung
  // zweier innerer Regeln an eine Modulgrenze.
  //
  // Der Zielzustand stand längst daneben (s. der Hinweis zu den rohen Clients unten): white-box
  // relativ auf `./src/provider` zugreifen. Sechs Testdateien fahren dieses Muster bereits; die
  // Zusicherungen zu diesen beiden Funktionen sind darauf umgezogen und haben dabei keine
  // Aussagekraft verloren — dieselbe Funktion, derselbe Fall, nur ohne Versprechen nach außen.
  // SCRUM-361 / AG-03: Tokenisierung der Frage für den Repo-Prefilter (konsistent zum Ranking).
  queryTokens,
  // R-0473 (K8): die UND-Bindung der Fragebegriffe — angewandt im Fragedienst vor Tor 1.
  undVerknuepfteFragebegriffe,
  decktAlleFragebegriffe,
  // PMO-FEA-0006: ehrlicher Extract-Fallback (keine Fake-Punkte ohne Modell).
  honestExtractUnavailable,
  // WP-IC-4: ehrliche deterministische Themen-Gruppierung (Fallback + Tests).
  deterministicCandidateGroups,
} from "./src/provider";
export {
  ModelProvider,
  type ModelClient,
  // Berater-Konzept 04.07. (Stufe 2, kon-v1): DOM-freies, testbares Parsen des Konflikturteils.
  parseConflictResponse,
  // Berater-Konzept Duplikate 04.07. (Stufe D2, dup-v1): testbares Parsen des Überschneidungs-Urteils.
  parseDuplicateResponse,
  // PMO-FEA-0006: DOM-freies Extract-Parsing inkl. G-2-Belegstellen-Gate (testbar).
  parseExtractResponse,
  excerptFoundInDocument,
  findExcerptInDocument,
  excerptRangesInDocument,
  MAX_EXTRACT_POINTS,
  MAX_EXCERPT_LENGTH,
  MAX_EXTRACT_DOCUMENT_LENGTH,
  // WP-BILD-1c: harte Server-Obergrenze der Bildbeschreibungs-Vorschlagslänge.
  MAX_IMAGE_DESCRIPTION_LENGTH,
  // WP-BILD-1f: hartes Server-Budget für den mitgereichten Dokument-Kontext.
  MAX_IMAGE_CONTEXT_LENGTH,
  // WP-IC-4: strikte Validierung der Gruppierungs-Antwort (testbar, DOM-frei).
  normalizeCandidateGroups,
  catchAllGroupTitle,
  MAX_GROUP_TITLE_LENGTH,
  // JOB 3353 R2: die EINE Kandidatenwahl mit Zwillingsregel. Sie wird von BEIDEN Toren gerufen —
  // vom Fragedienst (Tor 1, `ask/src/service.ts`) und von `ModelProvider.answer` (Tor 2). Vor
  // Runde 2 stand die Titelnormalisierung dafür zweimal im Haus; hier ist sie einmal.
  waehleKandidaten,
  aussageSaetze,
  // Antwort in Fragesprache: dieselbe Spracherkennung, die die Lesefassung des Modells bindet.
  textsprache,
} from "./src/provider-model";
// SCRUM-502 R8 (Encapsulation + Credential-Gating): nach außen NUR die GECAPPTEN Client-Factories.
// Die rohen Clients (anthropicClient/openAiCompatibleClient), ihre Config-Typen und die
// Credential-Resolver (resolveCloudApiKey/Keychain) werden BEWUSST NICHT re-exportiert — ein externer
// Aufrufer kann keinen ungecappten Client bauen und den Schlüssel nicht erreichen. Rohe Clients bleiben
// modul-intern (Tests greifen white-box relativ auf ./src/model-client zu).
export {
  createCappedCloudClientFromEnv,
  // SCRUM-424: eigener lokaler LLM (OpenAI-kompatibel, z. B. vLLM/Qwen) — gecappt, on-prem.
  createCappedLocalClientFromEnv,
  // D-AISTATE PAKET 1 (bens V1, aistate-fix3): technische On-Prem-Begrenzung der „lokalen" URL —
  // nur Loopback bzw. explizit freigegebene private Origins gelten als vertraulichkeits-tauglich.
  isConfirmedLocalOrigin,
  // AW-12: interner Embedding-Weg — entsteht NUR für eine bestätigte On-Prem-Adresse (kein Egress).
  createLocalEmbeddingClientFromEnv,
} from "./src/model-client";
export type { LokalerEmbeddingClient } from "./src/model-client";
// WP-D10 (Fix 3): typisierte Modellfehler + Klassifizierung (timeout|http|network|parse) — nur
// Metadaten (Status/Dauer), keine Credentials, kein Prompt-/Antwortinhalt.
export {
  ModelHttpError,
  ModelTimeoutError,
  classifyModelFailure,
  type ModelFailureClass,
  type ModelFailureInfo,
} from "./src/model-errors";
// SCRUM-498 B2: prozess-globaler In-Flight-Cap für Modellaufrufe.
export {
  KiAbgeschaltetFehler,
  ModelCapacityError,
  ModelSemaphore,
  type ModelCapConfig,
  modelCapConfigFromEnv,
  cappedModelClient,
  withModelSlot,
  resetModelSemaphoreForTests,
} from "./src/model-concurrency";
// R-1646: die Ausgangsprüfung — der anonymisierte ausgehende Text wartet am Chokepoint auf die
// Freigabe eines Controllers. Die App schaltet sie ein und stellt die Prüfroute bereit.
export {
  Ausgangspruefung,
  AusgangAbgelehntFehler,
  ausgangspruefungAusEnv,
  setzeAusgangspruefung,
  type AnonymisierungsArt,
  type AusgangsAbschnitt,
  type AusgangsEntscheidung,
  type OffeneAusgangspruefung,
} from "./src/ausgangspruefung";
// SCRUM-386: kundeneigene KI-Assist-Presets (Admin verwaltet; Palette zeigt sie allen Rollen).
export {
  ASSIST_PRESETS_SCHEMA,
  ASSIST_PRESET_INSTRUCTION_MAX,
  ASSIST_PRESET_NAME_MAX,
  type AssistPreset,
  type AssistPresetInput,
  type AssistPresetRepo,
  InMemoryAssistPresetRepo,
  MAX_ASSIST_PRESETS,
  normalizeAssistPresets,
  PgAssistPresetRepo,
} from "./src/presets";
// R-0468: das KI-Verhalten als versionierte Daten neben dem Modell (Verhaltensartefakte).
export {
  InMemoryVerhaltensartefaktRepo,
  PgVerhaltensartefaktRepo,
  VERHALTENSARTEFAKTE_SCHEMA,
  VERHALTENS_ARTEN,
  VERHALTENS_AUFGABEN,
  VERHALTENS_STATUS,
  type Verhaltensartefakt,
  type VerhaltensartefaktEingabe,
  type VerhaltensartefaktRepo,
  type VerhaltensAufgabe,
  VerhaltensDienst,
  VerhaltensFehler,
  type VerhaltensQuelle,
  mitVerhalten,
  verhaltensblock,
} from "./src/verhaltensartefakte";
// SCRUM-525 P.5 (WP6): persistente KI-Zuordnung (Policy) — überlebt Neustart/Deploy.
export {
  InMemoryReasonerPolicyRepo,
  PgReasonerPolicyRepo,
  REASONER_POLICY_SCHEMA,
  type ReasonerPolicyRepo,
} from "./src/reasoner-policy";
export type {
  KnowledgeRef,
  KnowledgeClass,
  // JOB 3049 (N2, Scheibe 3): der Relevanztext — die deklarierte Entsprechung, die NEBEN der Frage
  // bis in beide Provider reist. Öffentlich, weil `services/ask` ihn bildet und `.dependency-
  // cruiser.cjs` Cross-Modul-Importe ausschliesslich über diese Datei zulässt.
  Relevanztext,
  ZuordnungsPaar,
  ReasonerTaskChoice,
  ReasonerTaskConfig,
  ReasonerLocale,
  TeamPruefauftrag,
  AnswerResult,
  AnswerStep,
  ArgumentationsGlied,
  StructureResult,
  AssistResult,
  ConflictJudgeResult,
  ConflictJudgeOutcome,
  DuplicateJudgeResult,
  DuplicateJudgeOutcome,
  JudgeFailure,
  DuplicateAspect,
  ExtractResult,
  ExtractedPoint,
  EnrichResult,
  // WP-BILD-1c: KI-Bildbeschreibung als Vorschlag (text null + fallbackReason ohne Modell).
  DescribeImageResult,
  // WP-IC-4: KI-Gruppierung der Import-Kandidaten (mit ehrlichem Themen-Fallback).
  GroupCandidateInput,
  CandidateGroup,
  GroupCandidatesResult,
  ImportCriteriaResult,
  InterviewResult,
  InterviewOptions,
  InterviewNodeId,
  ReasonerStatus,
  ReasonerConfigStatus,
  ReasonerConfigMode,
  ReasonerProbeResult,
  ReasonerTask,
  // SCRUM-525 P.5 (WP-C): Herkunft der aktiven Policy (env|db|default) — Teil von ReasonerConfigStatus.
  ReasonerPolicySource,
  // KI-WAHL-BETRIEBSABNAHME · Antwort 29/13: Schutzstufen und die Ausführungsauskunft je Aufgabe.
  ReasonerSchutzstufe,
  ReasonerAusfuehrung,
  // R-0305/R-1099: die Zweitmeinung — `services/ask` reicht ihr Ergebnis an die Route weiter.
  ReasonerZweitmeinungWahl,
  ZweitmeinungAbweichung,
  ZweitmeinungAntwort,
  ZweitmeinungErgebnis,
  ZweitmeinungGrund,
  ZweitmeinungStufe,
} from "./src/types";
// KI-WAHL-BETRIEBSABNAHME · Antwort 29: die Route setzt die serverseitig bestimmte Schutzstufe eines
// Laufs; der Reasoner liest sie direkt vor der Kettenbildung (`schutzstufe-kontext.ts`).
export { imSchutzstufenRahmen, setzeSchutzstufe } from "./src/schutzstufe-kontext";
// R-0305/R-1099: die benannten Wahlen (Schreibweg) und der reine Abgleich.
export { REASONER_ZWEITMEINUNG_WAHLEN } from "./src/types";
// produkt:20261009:referenzki-pruefdienst (REF-02): die erlaubten Referenz-Prüfer und die Rollen.
export { REASONER_REFERENZ_WAHLEN } from "./src/types";
export type {
  ReasonerReferenzWahl,
  ReferenzAufrufErgebnis,
  ReferenzPruefer,
  ReferenzPrueferGrund,
  ReferenzPrueferWahl,
  ReferenzRolle,
  // produkt:20261009:referenzki-adminauswahl (REF-03): die Lage je Option für die Adminsicht.
  ReferenzLage,
  ReferenzOptionLage,
  ReferenzOptionSperre,
} from "./src/types";
export { genannteZahlen, vergleicheAntworten } from "./src/zweitmeinung";
// mega26 Block A: der Laufkontext ist Teil der ÖFFENTLICHEN Reasoner-Fläche — ein gebundener
// Aufrufer (heute die extract-Route) muss ihn bilden können, ohne model-runs direkt zu kennen.
export type { ModelRunContext, ModelRunSubject } from "../model-runs";
// JOB 508 D9: der Titelvorschlag an der Dienstgrenze — eine reine Ableitung aus einem bereits
// vorliegenden `DescribeImageResult`, ohne Modellaufruf und ohne Laufzeit-Import.
//
// WARUM DIESER EXPORT HIER STEHT, OBWOHL HEUTE NIEMAND IHN RUFT: `.dependency-cruiser.cjs` lässt
// Cross-Modul-Importe ausschliesslich über diese Datei zu (s. Kommentar zu den Klara-Exporten
// oben). Ohne die Zeile wäre die Ableitung aus `services/app/src/**` strukturell unerreichbar —
// sie ist die Voraussetzung jeder späteren Anbindung, nicht die Anbindung selbst.
//
// WAS DIESER EXPORT AUSDRÜCKLICH NICHT BEDEUTET: dass ein Anwender irgendwo einen Titelvorschlag
// sieht. Die Kette Persistenz → Service → Wiretyp → Clientabruf → Renderer ist NICHT geschlossen;
// `describeImage` in `./src/service` ruft diese Ableitung nicht, und kein Renderer zeigt ihr
// Ergebnis an. Das ist serverinterne Vorarbeit — siehe den Kopf von `./src/titel-vorschlag`.
export { titelVorschlag, TITEL_MAX_ZEICHEN } from "./src/titel-vorschlag";
export type { TitelVorschlagErgebnis, TitelVorschlagGrund } from "./src/titel-vorschlag";

// ================================================================================================
// W1 S4 — KLARA POLICY RESOLVER, SITZUNG UND ZUSTIMMUNG (KW-S4-02/03/04)
// ================================================================================================
//
// ÖFFENTLICH, WEIL DER APP-LAYER SIE BRAUCHT. `.dependency-cruiser.cjs` erlaubt Cross-Modul-Importe
// ausschliesslich über diese index.ts; ohne die Exporte wäre jeder Zugriff aus
// `services/app/src/**` ein Grenzverstoss. Die Entscheidungslogik selbst bleibt im Modul — die App
// ruft den Resolver, sie rechnet ihn nicht nach (KW-S4-04 §129: keine Klara-eigene Kopie).
export {
  resolveKlaraPolicy,
  klaraPolicyVersion,
  klaraConfigurationVersion,
  KLARA_RESOLUTION_TTL_MS,
  KLARA_EXTERNAL_EXECUTION_MIGRATED,
  // R-0639: der Dokumenttext als eigene Klasse mit eigenem Riegel — gelesen im App-Layer
  // (`klara-session-service.ts`), deshalb hier ausgeleitet.
  KLARA_DOCUMENT_TEXT_EGRESS_ENABLED,
  KLARA_PAYLOAD_CLASS_DOCUMENT_TEXT,
  KLARA_DETERMINISTIC_PROVIDER,
  KLARA_DETERMINISTIC_MODEL,
  type KlaraMode,
  type KlaraDeviationReason,
  type KlaraResolution,
  type KlaraPolicyInput,
} from "./src/klara-policy";
// Die DDL-Konstanten sind migrationspflichtig: `services/app/src/db.migrate.test.ts` erzwingt für
// JEDE exportierte `*_SCHEMA`-Konstante mit CREATE TABLE die Nennung in `migrate()`.
export {
  KLARA_SESSION_SCHEMA,
  KLARA_CONSENT_SCHEMA,
  InMemoryKlaraSessionRepo,
  PgKlaraSessionRepo,
  type KlaraSession,
  type KlaraConsent,
  type KlaraConsentStatus,
  type KlaraSessionRepo,
} from "./src/klara-policy-store";
// Auftrag gesamt-ki-einwilligung (Bens B3, Runde 2): die Klara-Anbieterbindung eines Laufs — die App
// startet Läufe nach bestätigter Dokumentzustimmung darin, der Reasoner wertet sie beim Kettenbau aus.
export {
  imBindungsrahmen,
  bindeAnbieter,
  bindeZustimmung,
  anbieterZugelassen,
  // gesamt-ki-freigaberegeln (Ben Nacharbeit 3): die Herkunftssperre einer Anfrage.
  sperreAusleitung,
  // R-0590 · Ben nacharbeit-1: der gesperrte Ausweichweg — die App bildet ihn auf 409 mit Grund ab.
  KlaraAusweichwegGesperrtFehler,
  type KlaraAusweichwegGrund,
} from "./src/anbieterbindung";

export {
  mitModellKontext,
  pruefeModellAbbruch,
  ModelBudgetError,
  ModelCallBudget,
  resetModelBudgetForTests,
} from "./src/model-concurrency";

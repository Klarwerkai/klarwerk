// Öffentliche API des Moduls knowledge-object.
export {
  KoService,
  normalizeEvidenceLimit,
  DEFAULT_EVIDENCE_LIMIT,
  MAX_EVIDENCE_LIMIT,
  TRUTH_CONFLICT_TRUST_PENALTY,
  // G27 R1: das Ergebnis der fünf Gate-Prüfungen vor der atomaren Freigabe.
  type SearchProjectionReadiness,
  // SCRUM-422: Papierkorb-Aufbewahrungsfrist (Tage bis zur automatischen Endlöschung).
  TRASH_RETENTION_DAYS,
} from "./src/service";
export type {
  KoServiceDeps,
  CreateKoInput,
  ReviseKoInput,
  WithTx,
  // AUFTRAG-mega18 Block A-1: der Vertrag der Verbund-Operation „Dokumentinhalt übernehmen".
  DocumentAppendInput,
  DocumentAppendAnchorInput,
  DocumentAppendSourceInput,
  DocumentAppendCommit,
  // AUFTRAG-mega19 Block B: der Vertrag der Erstanlage AUS Dokumenten (createWithDocuments).
  DocumentBundleInput,
  // AUFTRAG-mega21 Block A: wer den Vorgang fährt und mit welchem Inhalt (Eigentümer + Abdruck).
  CreateOperationRequester,
} from "./src/service";
// AUFTRAG-mega18 Block A-2: die INTERNE BELEGPFLICHT als eigene, stufenunabhängige Regel — und der
// Vorgangsschlüssel der Idempotenz. Getrennt von der externen Stufenregel
// (services/external-search/src/attach-policy.ts); die Begründung der Trennung steht in der Datei.
export {
  DOCUMENT_APPEND_OP_MEMORY,
  normalizeAppendOperationId,
  rememberAppendOp,
  requireDocumentEvidence,
} from "./src/document-append";
export type { DocumentEvidenceFacts } from "./src/document-append";
// JOB 4077: die EINE Antwort auf „hängt dieser Anker an diesem Objekt?" — geteilt zwischen der
// Stufenentscheidung (die sie als TATSACHE braucht) und dem Speicherweg (der sie festhält).
export { confirmedSourceAnchor } from "./src/source-anchor";
export type { AnchorCandidateAttachment } from "./src/source-anchor";
// AW-03 (K02/K04): der Quellabschnitt eines Herkunftsankers — eine Regel für Antwort und Anweisung.
export { fundstelleDesAnkers, quellabschnitteAus } from "./src/quellabschnitt";
export type { Quellabschnitt, QuellankerFakten } from "./src/quellabschnitt";
// P-WIKI-STELLENBEZUG: die Form einer Stelle im Text (Route) und ihre Prüfung (Dienst).
export {
  STELLE_SEITE_MAX,
  STELLE_TEXT_MAX,
  leseStelle,
  stelleAmAnhang,
  stelleImInhalt,
  stellenbloeckeAusHtml,
} from "./src/stellen-anker";
// AUFTRAG-mega20 Block A: der Vorgangsschlüssel der ERSTANLAGE (DB-weit eindeutig, Adopt-Semantik).
// AUFTRAG-mega21 Block A: dazu der kanonische Inhaltsabdruck des Vorgangs (Regeln K1–K7 in der Datei).
// AUFTRAG-mega22 Block A: dazu K8 — die SCHREIBLADUNG als eigener, semantiktreuer Baustein.
export {
  normalizeCreateOperationId,
  createOperationFingerprint,
  alsMenge,
  alsSchreibpatch,
  CREATE_OPERATION_FINGERPRINT_VERSION,
  CREATE_OPERATION_WRITE_PATCH_VERSION,
} from "./src/document-create";
export {
  InMemoryEvidenceRepo,
  InMemoryKoRepo,
  InMemoryKoVersionRepo,
  // JOB 2706 D1: der Schreibstand eines Bestands — im Speicher geteilt zwischen seinen Ablagen.
  Schreibstand,
  type EvidenceRepo,
  type KoRepo,
  type KoVersionRepo,
  type KoFilter,
  // AUFTRAG-BASIC-380: der injizierte Sicherheitstrim (Papierkorb + Sichtbarkeit) fuer den Suchweg.
  type KoSichtbarkeitstrim,
  type KoCandidateQuery,
  koCandidateText,
  koCandidateScore,
} from "./src/repo";
export {
  PgEvidenceRepo,
  PgKoRepo,
  PgKoVersionRepo,
  KO_EVIDENCE_SCHEMA,
  KO_SCHEMA,
  // WP-SHIP8-CLOSE-4 (bens ROT-1B): additive Anker-Migration (nach KO_SCHEMA ausfuehren).
  KO_IMPORT_ANCHOR_SCHEMA,
  // AUFTRAG-mega20 Block A: additive Anker-Migration der ERSTANLAGE (nach KO_SCHEMA ausfuehren).
  KO_CREATE_OPERATION_SCHEMA,
  // AUFTRAG-BASIC-380: additive ALTER-only-Stufe der drei Sichtbarkeits-Schluesselspalten
  // (nach KO_SCHEMA ausfuehren). Der generische Migrationswaechter faengt sie NICHT — sie haengt
  // an einem eigens benannten Pin (T-M-3, services/app/src/db.migrate.test.ts).
  KO_SICHTBARKEIT_SCHEMA,
  KO_VERSIONS_SCHEMA,
  // R-0846 / L6: Fremdschlüssel von Fassungen und Belegen auf `kos` (nach KO_EVIDENCE_SCHEMA).
  KO_FREMDSCHLUESSEL_SCHEMA,
  KO_FREMDSCHLUESSEL,
  // AUFNAHME 20260922 (B2): der Papierkorb-Ausdruck für den SQL-Trim in services/app.
  sqlDeletedAtLeer,
} from "./src/repo-pg";
// ================================================================================================
// G27 — DER GEMEINSAME SUCHVERTRAG (revisionsgebundene Search Projection)
// ================================================================================================
//
// Bibliothek (library-analytics) und produktives Klara (ask) lesen GENAU diese Bausteine — es gibt
// keinen zweiten Feldsatz und keinen zweiten Weg an den durchsuchbaren Text. Die Begründung jeder
// Einzelentscheidung steht in src/search-projection.ts.
export {
  SEARCH_PROJECTION_VERSION,
  SEARCH_PROJECTION_LANGUAGE,
  MAX_SEARCH_TEXT_LENGTH,
  CLASSIFICATION_SOURCE,
  buildSearchProjection,
  searchProjectionContentHash,
  normalizeSearchFragment,
  normalizeSearchTerms,
  // JOB 1531 / JOB 3021 (N2): die DEKLARIERTE Wortzuordnung. Sie stand bis hierher nur den beiden
  // Suchadaptern desselben Moduls zur Verfuegung; der Fragepfad (services/ask) konnte sie hinter
  // der per dependency-cruiser erzwungenen Modulgrenze nicht erreichen und suchte deshalb nur nach
  // dem woertlich Getippten — dieselbe Frage, zwei Ergebnisse. Die Tabelle und die Grenzzusage
  // gehoeren mit heraus: wer erweitert, muss die belegten Paare LESEN koennen (der Fragepfad
  // rechnet sie in seine Termform um). R-1349: die Grenzkonstante ist entfernt (s. search-projection).
  SUCH_ZUORDNUNGEN,
  expandSearchTerms,
  type SuchZuordnung,
  visibleTextFromBodyHtml,
  classificationValueOf,
  classificationAtVersion,
  classificationFromVersionSnapshot,
  reconstructedClassification,
  resolveCapturedAt,
  serializeClassificationSnapshot,
  parseClassificationSnapshot,
  type KoSearchProjection,
  type KoSearchHit,
  type KoSearchQuery,
  type SearchProjectionStatus,
  type ClassificationSnapshot,
  type ClassificationValue,
  type ClassificationProvenance,
  type ClassificationConfidence,
  type CapturedAtSource,
} from "./src/search-projection";
export {
  InMemoryKoSearchProjectionRepo,
  type KoSearchProjectionRepo,
  // G27 R1 — der persistente Projection Control State (KW-ARCH-G27-PROJECTION-CONTROL-STATE-04).
  // DIE autoritative Quelle für aktive Projektionsfassung und Readiness; ohne Export wäre weder
  // die Kompositionswurzel noch eine Gegenprobe an den Zustand zu verdrahten.
  PROJECTION_STATES,
  UNINITIALIZED_CONTROL_STATE,
  controlStateLifecycleGueltig,
  neuerProjektionsSpeicher,
  type InMemoryProjektionsSpeicher,
  type ProjectionAudit,
  type ProjectionControlState,
  type ProjectionState,
  // G27 R1 — Generation, atomare Freigabe und Integrität (KW-ARCH-G27-GENERATION-UND-INTEGRITAET-09).
  // Die vier konstanten Suchprüfungen und der generationsgebundene Marker sind exportiert, weil die
  // Startorchestrierung in `services/app/src/build-app.ts` einen vorgefundenen `V2_ACTIVE`-Zustand
  // validieren muss, OHNE ihn nachzubauen — und weil eine Gegenprobe sonst nur behaupten könnte,
  // was sie prüfen soll.
  freigegebeneProjektion,
  integritaetsMarkerFuer,
  integritaetsMarkerGueltig,
  type ProjectionControlSitzung,
} from "./src/search-projection-repo";
export {
  PgKoSearchProjectionRepo,
  // Additive DDL der Projektionstabelle — MUSS in services/app/src/db.ts migriert werden
  // (db.migrate.test.ts erzwingt genau das für jede exportierte DDL-Konstante).
  KO_SEARCH_PROJECTION_SCHEMA,
  // G27 R1: additive DDL der instanzweiten Steuertabelle — ebenfalls migrationspflichtig.
  KO_PROJECTION_CONTROL_SCHEMA,
} from "./src/search-projection-repo-pg";
// G27 Welle 1 / S2 — die VERÄNDERLICHE Metadatenprojektion (Schlüssel `ko_id`, eigene
// `metadata_revision`). Sie ist die zweite Hälfte des Suchvertrags, nicht sein Ersatz.
export {
  METADATA_REVISION_NONE,
  metadataTextsOf,
  metadataTextsEqual,
  type KoMetadataProjection,
} from "./src/metadata-projection";
export {
  InMemoryKoMetadataProjectionRepo,
  type KoMetadataProjectionRepo,
  type KoMetadataProjectionResult,
  type KoMetadataProjectionUpsert,
} from "./src/metadata-projection-repo";
export {
  PgKoMetadataProjectionRepo,
  KO_METADATA_PROJECTION_SCHEMA,
} from "./src/metadata-projection-repo-pg";
// G27 Welle 1 — die Zusammensetzung beider Projektionsarten zu DER Sicht des Suchkonsumenten.
export {
  composeEffectiveSearchDocument,
  matchEffectiveSearchDocument,
  type EffectiveSearchDocument,
} from "./src/effective-search-document";
// ================================================================================================
// JOB 4151 · WG-PERSISTENZ — DIE KURATIERTEN BEZIEHUNGEN. OHNE DIESEN BLOCK GIBT ES SIE NICHT.
// ================================================================================================
//
// DER GEMESSENE ZUSTAND BIS ZU DIESEM AUFTRAG: Aggregat, Kanonisierung, Deduplizierung und der
// vollständige Lesedienst samt Sichtbarkeitstrimm lagen seit JOB 1140/1495/1543 fertig in
// `src/kanten-*.ts` — und diese Datei nannte sie mit keinem Wort. Hinter der von
// `dependency-cruiser` erzwungenen Modulgrenze (Regel `module-boundaries`: „Cross-Modul-Imports
// nur über die öffentliche index.ts des Zielmoduls") war das für die Anwendung dasselbe wie nicht
// vorhanden: `services/app` konnte den Dienst nicht erreichen, ohne die Grenze zu brechen. Genau
// dieser Zustand — gebaut, richtig, unerreichbar — ist der Fehler, den `tests/capture/aufrufer-waechter.test.ts`
// im Haus benennt („Ein Test ist kein Aufrufer").
//
// WAS HERAUSGEHT UND WARUM GERADE DAS:
//   · die TYPEN, weil Route und Client-Vertrag dieselbe Form beschreiben müssen wie der Dienst;
//   · BEIDE Bestände plus `KANTEN_SCHEMA`, weil die Kompositionswurzel die Ablage wählt (Speicher
//     ohne Datenbank, Postgres mit) und `services/app/src/db.ts` die DDL migrieren MUSS
//     (`db.migrate.test.ts` erzwingt genau das für jede exportierte DDL-Konstante);
//   · Lese- UND Schreibdienst getrennt, weil die Einmethodigkeit des Lesedienstes eine Zusage ist;
//   · die KANONISIERUNGSHELFER, damit niemand ausserhalb „dieselbe Beziehung" ein zweites Mal
//     formuliert — sie sind der Grund, warum „A ergänzt B" und „B ergänzt A" EINE Beziehung sind.
export { DeduplizierenderKantenBestand } from "./src/kanten-repo";
export {
  PgKantenRepo,
  // Additive DDL der Beziehungstabelle — MUSS in services/app/src/db.ts migriert werden
  // (db.migrate.test.ts erzwingt genau das für jede exportierte DDL-Konstante).
  KANTEN_SCHEMA,
} from "./src/kanten-repo-pg";
// `SELBSTBEZIEHUNG_MELDUNG` und `pruefeErwarteteVersion` gehen BEWUSST NICHT mit heraus: sie sind
// die geteilte Innenseite der beiden Bestände, kein Vertrag nach aussen. Wer sie draussen brauchte,
// baute eine dritte Ablage — und die gehört dann hierher, nicht an die Fassade vorbei.
export {
  InMemoryKantenRepo,
  KantenLeseService,
  KantenSchreibService,
  // JOB 4151: WANN diese Fassung entstand — gelesen aus dem Verlauf, nicht geraten. Der
  // Wissensnetz-Anschluss (`services/library-analytics`) braucht sie, um denselben beurteilten
  // Stand auszuweisen wie die Detailauskunft; eine zweite Ableitung dort wäre die zweite Wahrheit.
  fassungszeitVon,
  // JOB 4151 (R6): die Antwortform der SCHREIBWEGE. Sie geht mit heraus, weil die Route sie
  // braucht — ohne sie gäbe der Schreibweg das Aggregat zurück, und die Anzeige (JOB 4153) liest
  // von dieser Antwort `gegenstueck.id`. Zwei Formen für dieselbe Kante am Draht wären die zweite
  // Wahrheit; die Begründung, warum es nicht `alsAnsicht` sein kann, steht an der Funktion.
  ansichtNachSchreiben,
} from "./src/kanten-service";
export type {
  GesehenerStand,
  KanteGesetzt,
  Setzergebnis,
  KantenAbweichung,
  KantenAktuell,
  KantenGegenstueck,
  KantenKoLeser,
  KantenLeseServiceDeps,
  KantenRepo,
  KantenSchreibServiceDeps,
  KantenSichtbar,
  KantenSichtbarkeitsFakten,
  KanteSetzenEingabe,
  KuratierteKanteAnsicht,
  KuratierteKanten,
} from "./src/kanten-service";
export {
  KANTEN_ARTEN,
  KANTEN_RICHTUNGEN,
  KantenError,
} from "./src/kanten-types";
export type {
  BeurteilterStand,
  KantenArt,
  KantenErrorCode,
  KantenRichtung,
  KantenStatus,
  KuratierteKante,
} from "./src/kanten-types";
export {
  beziehungsSchluessel,
  istSelbstbeziehung,
  kanonischesPaar,
  traegtRichtungsaussage,
} from "./src/kanten-paar";
// ================================================================================================
// JOB 4156 · WIKI-GESAMTANWEISUNG-ANSCHLUSS — DIE NAMEN, DIE DIE KOMPOSITIONSWURZEL BRAUCHT.
// ================================================================================================
//
// JOB 4154 hat Dienst, Ablage, DDL, Routen-Plugin und Fläche der Gesamtanweisung fertig gebaut —
// und diese Datei nannte davon nichts. Hinter der von `dependency-cruiser` erzwungenen Modulgrenze
// (Regel `module-boundaries`: Cross-Modul-Import nur über die öffentliche `index.ts`) war das für
// `services/app` dasselbe wie nicht vorhanden: die Kompositionswurzel konnte weder die Ablage
// bauen noch den Dienst binden noch die Tabellen migrieren, ohne die Grenze zu brechen. Genau das
// ist der Zustand, den `tests/capture/aufrufer-waechter.test.ts` benennt — gebaut, richtig,
// unerreichbar.
//
// ES STEHT HIER NUR, WAS `services/app/src/build-app.ts` UND `services/app/src/db.ts` WIRKLICH
// ANFASSEN — die Enge dieses Index ist eine Zusage:
//   · `GesamtanweisungDienst`  — den bindet die Wurzel an das Routen-Plugin.
//   · `PgAnweisungRepo`        — die haltbare Ablage, gebaut in `buildPgServices` gegen den Pool.
//   · `AnweisungRepo`          — der Typ des Einhängefelds in `AppServices`.
//   · `Anweisung`, `AnweisungStandAufnahme`, `anweisungFehler` — die drei Namen, die der FLÜCHTIGE
//     Rückfall der Kompositionswurzel braucht (`FluechtigeAnweisungsablage`, build-app.ts). Ohne
//     Datenbank muss die Wurzel den Port selbst erfüllen, und ein Rückfall, der bei Standkonflikt
//     einen nackten `Error` wirft, ergäbe am Draht eine 500 statt der 409 mit dem tatsächlichen
//     Stand — die Fabrik geht deshalb mit heraus, nicht die Fehlerklasse (es gibt keine: der
//     Gegenstand wirft bewusst `Error`, s. `gesamtanweisung-types.ts`).
//
// DIE LESE- UND VERGLEICHSFORMEN (`AnweisungLesestand`, `AnweisungVergleich`, `Baustein` …) GEHEN
// BEWUSST NICHT MIT HERAUS, und das ist gemessen, nicht Geschmack: das Routen-Plugin nimmt den
// Dienst über einen eigenen PORT mit `unknown`-Antworten entgegen
// (`services/app/src/routes/gesamtanweisung-routes.ts`, Kopf), und die Fläche liest ihre Gestalten
// aus dem Drahtspiegel `apps/web/src/api/types.ts`. Es gibt in `services/app` keinen Aufrufer, der
// eine dieser Formen benennt — ein Export ohne Aufrufer ist genau das, was
// `tests/capture/aufrufer-waechter.test.ts` verbietet. Wer sie braucht, holt sie dann, mit Aufrufer.
//
// JOB 4309 · DIE DDL-KONSTANTE GEHT JETZT MIT HERAUS — UND ZWAR GENAU DESWEGEN.
//
// Bis hierher stand hier, sie könne nicht mit heraus: sie war modulintern (`GESAMTANWEISUNG_
// TABELLEN_DDL`), weil `services/app/src/db.ts` in den Durchgängen 4154/4156 anderen Bahnen
// gehörte. Der Preis war ausgeschrieben und gemessen: auf einer frisch migrierten Datenbank
// fehlten die drei Tabellen, bis jemand `PgAnweisungRepo.migriere()` von Hand rief.
//
// `GESAMTANWEISUNG_SCHEMA` ist deshalb kein Export ohne Aufrufer (`tests/capture/
// aufrufer-waechter.test.ts`), sondern hat genau EINEN: die `schemas`-Liste in
// `services/app/src/db.ts`. Damit legt `migrate()` die drei Tabellen an, und der
// Migrationswächter (`db.migrate.test.ts`) hält diese Stufe wie jede andere.
export { GesamtanweisungDienst } from "./src/gesamtanweisung-service";
export { GESAMTANWEISUNG_SCHEMA, PgAnweisungRepo } from "./src/gesamtanweisung-repo-pg";
export { anweisungFehler } from "./src/gesamtanweisung-types";
export type {
  Anweisung,
  AnweisungRepo,
  AnweisungStandAufnahme,
} from "./src/gesamtanweisung-types";
export {
  KoError,
  KNOWLEDGE_TYPES,
  KO_AUSSAGEARTEN,
  MAX_ATTACHMENT_BYTES,
  MAX_ATTACHMENTS,
} from "./src/types";
export type { KoAussageart } from "./src/types";
// R-0169 (herkunft-identitaet): die interne Dokumentakte — eigene Identität und unveränderliche
// Fassungen für Importe ohne externe Quellenkennung (Word-Zusatz, JSON ohne externalId).
export {
  DOKUMENTAKTE_SCHEMA,
  DokumentError,
  DokumentaktenService,
  InMemoryDokumentaktenRepo,
  PgDokumentaktenRepo,
  dokumentInhaltsAbdruck,
  gelieferteDokumentId,
} from "./src/dokumentakte";
export type {
  DokumentFassung,
  DokumentHerkunft,
  DokumentInhalt,
  DokumentWeg,
  DokumentaktenRepo,
} from "./src/dokumentakte";
// AUFNAHME 20260922 · Prüfbasis-Aktualität: die EINE Regel, wann ein Prüfnachweis überholt ist.
export {
  gleichePruefbasis,
  nurBestandAbweichend,
  ohneBestandsstempel,
  pruefbasisVon,
} from "./src/pruefbasis";
// R-1632 / R-1633 (gesamt-standortwissen): die EINE Geltungsregel für Speichern, Fragen und Erkennung.
export {
  GELTUNG_TEXT_MAX,
  GELTUNGS_EBENEN,
  geltungFuerFrage,
  geltungsKollision,
  geltungsText,
  normalizeFragekontext,
  normalizeGeltung,
  type Fragekontext,
  type GeltungsEbene,
  type GeltungsPassung,
  type KoGeltung,
} from "./src/geltung";
// SCRUM-421: einstellbare Upload-Grenzen (persistiert).
export {
  type UploadLimits,
  type UploadLimitsRepo,
  DEFAULT_UPLOAD_LIMITS,
  UPLOAD_LIMITS_BOUNDS,
  normalizeUploadLimits,
  InMemoryUploadLimitsRepo,
  PgUploadLimitsRepo,
  UPLOAD_LIMITS_SCHEMA,
} from "./src/upload-limits";
// JOB 3024: die Auskunftsform wohnt bei der Ableitung, nicht an der Route — sonst schreibt sie
// jeder Lesepfad neu. Die Route beschafft nur noch Eingaenge; die Begruendung steht ausgeschrieben
// in `src/display-status.ts`.
export {
  displayStatus,
  discloseDisplayStatus,
  type DisplayStatus,
  type AnzeigestatusAuskunft,
  type AnzeigestatusEingaenge,
  type AnzeigestatusHerkunft,
  type Anzeigestatuseingang,
  type Eingangsbefund,
  type Erhoben,
} from "./src/display-status";
// aufnahme:20260922:gesamt-wissen-frische: die EINE Frische-/Schutzableitung. `discloseFrische` liest
// die Kompositionswurzel an beiden Lesewegen, `haltbarkeitAbgelaufen` der Fragepfad (R-0248).
// `fristHinweiseFuer` und `aeltesteVorlageFuer` liest die persönliche Zustellung in der Glocke
// (R-0248 / R-0266, services/app/src/frische-meldungen.ts).
// Nacharbeit 5 (R-1636/R-0248): die Postgres-Ablage des festgehaltenen Lernverlaufs — die
// Kompositionswurzel reicht sie dem KoService herein (Tabelle in `KO_VERSIONS_SCHEMA`).
export {
  InMemoryHalbwertszeitVerlauf,
  PgHalbwertszeitVerlauf,
  type HalbwertszeitVerlaufRepo,
} from "./src/halbwertszeit-verlauf";
export {
  aeltesteVorlageFuer,
  discloseFrische,
  fristHinweiseFuer,
  haltbarkeitAbgelaufen,
  halbwertszeitenAusVerlauf,
  type GelernteHalbwertszeiten,
} from "./src/frische";
// JOB 557 (Pedi 13.08.2026): das kanonische Eigentümer-Aggregat. OHNE diesen Export bliebe es
// unerreichbar — und damit genau die unverdrahtete Empfangsstelle, die D5 gerügt hat. Der
// Validierungsdienst liest `responsibleOf`/`responsibleKindOf` über DIESE Fassade; eine Kante in
// die Modulinnereien gäbe es nicht.
export {
  normalizeOwnership,
  ownershipOf,
  responsibleKindOf,
  responsibleOf,
  sameOwnership,
  withRole,
} from "./src/ownership";
// SCRUM-527 (WP2): zentrale Quell-URL-Allowlist (nur absolute http/https) an der Persistenzgrenze.
export { safeSourceUrl, sanitizeSources } from "./src/source-url";
// SCRUM-415: Vertraulichkeitsstufen (Helfer + Konstante) — auch von anderen Modulen (Output) nutzbar.
export {
  CONFIDENTIALITY_LEVELS,
  // SCRUM-502: geteilter Egress-Filter für alle externen Kontexte (Modell/Embedder/Add-in).
  dropConfidential,
  isConfidential,
  normalizeConfidentiality,
  // SCRUM-509: strikte Validierung + Downgrade-Erkennung der Vertraulichkeitsstufe.
  isValidConfidentiality,
  confidentialityRank,
  isConfidentialityDowngrade,
  // JOB 3009: die Stufe als ausdrückliche AUSKUNFT (gültiger Wert oder `null` + Beleglage). Die
  // EINE Stelle für die Regel, die vorher an drei Lesewegen einzeln hingeschrieben stand; sie ist
  // ein Lesevertrag und kein Tor (die Begründung steht ausgeschrieben in src/confidentiality.ts).
  discloseConfidentiality,
} from "./src/confidentiality";
export type {
  ConfidentialityDisclosure,
  ConfidentialityProvenance,
} from "./src/confidentiality";
// R-1631 (gesamt-anlagenzugang): Stücklistenbezug und Geltungskontext — die Eingangsprüfung der Route.
export { anlagenkontextFehler } from "./src/anlagenkontext";
// JOB 593 / R-0082: die EINE Normalform der Anlagenkennung — auch für die Lebenszyklus-Kopplung.
export { anlagenFelder, anlagenVon, normalizeAsset, normalizeAssets } from "./src/asset";
// R-1664/R-2179/R-2180: die Normalform der geführten Negativwissen-Angaben. Aufrufer ist die
// Persistenzgrenze des Entwurfs (services/capture) — dieselbe Form, keine zweite Auslegung.
// BEN, Nacharbeit 2: dazu die Grenzprüfung — der Entwurfsrand weist Überschreitungen ab, statt zu kürzen.
export { negativwissenGrenzfehler, normalizeNegativwissen } from "./src/negativwissen";
export type { NegativwissenAngaben } from "./src/negativwissen";
// R-0658: Schutzdaten vor der Suche — Erkennung und die eine Lesestelle der Quarantäne.
export { erkenneSchutzdaten, inSchutzdatenQuarantaene } from "./src/schutzdaten";
export type { SchutzdatenArt, SchutzdatenQuarantaene } from "./src/types";
export type {
  AnlagenKontext,
  EvidenceKind,
  EvidenceRecord,
  KnowledgeObject,
  // JOB 557: die Form des Eigentümer-Aggregats.
  KnowledgeOwnership,
  KnowledgeType,
  Confidentiality,
  KoStatus,
  HistoryEntry,
  KoComment,
  // P-WIKI-STELLENBEZUG: der Anker einer Rückfrage im Text.
  KoCommentStelle,
  // PLAN-SPRACHANMERKUNG: die Position einer Notiz in einer Zeichnung.
  KoStellenPunkt,
  KoAttachment,
  // R-0163: die Quellidentität eines übernommenen Anhangs.
  KoAnhangsquelle,
  // AUFTRAG-mega18 Block A-1: das Vorgangsgedächtnis der Verbund-Operation (am Objekt persistiert).
  KoAppendOp,
  // AUFTRAG-mega20 Block A: der Reparaturvermerk einer gescheiterten Rücknahme.
  KoRepairNote,
  // AUFTRAG-mega21 Block A: der Vorgangs-Datensatz (Eigentümer, Inhaltsabdruck, Zustand).
  KoCreateOperation,
  KoCreateOperationState,
  // R-1107: der Verweis eines aufgegangenen Artikels auf den verbleibenden.
  KoMergedInto,
  // Aufnahme gesamt-wissen-herkunft · Entscheidungen 18/19 und 27.
  KoWeisung,
  KoExterneFreigabe,
  // AW06-K02: die Kontoregel einer Annahme (Entscheidungsbeleg und Leseweg).
  Kontoregel,
  KoSource,
  KoSourceKind,
  KoSourceRestrictions,
  KoVersionSnapshot,
  KoErrorCode,
  // SCRUM-422: Papierkorb-Zeile (Admin-Ansicht).
  TrashedKo,
  // WP-SUBMIT-ASYNC: Status der Hintergrund-KI-Prüfung (Job-Vermerk am KO).
  AiCheck,
  AiCheckStatus,
  // AUFTRAG-mega28 A2: Abdeckung des Prüf-Laufs (gedeckelt/übersprungen/abgebrochen).
  AiCheckCoverage,
  // AUFTRAG-mega29 C2: schmale Bestands-Zusammenfassung für die LEEREN Konflikt-/Duplikat-Boards.
  AiCheckCoverageSummary,
  // AUFNAHME 20260922: die gespeicherte Basisbindung eines Prüfnachweises.
  AiCheckBasis,
  // AUFNAHME 20260922 · confluence-import-rechte: die aus der Quelle übernommenen Leserechte.
  KoQuellrechte,
  // produkt:20261007:veroeffentlichungsoptionen: der Vermerk einer Veröffentlichung samt Meldungswahl.
  KoVeroeffentlichung,
  VeroeffentlichungsMeldung,
  // Antwort 19 (gesamt-peer-validierung): die Sichtung einer unmittelbar gültigen Weisung.
  WeisungsSichtung,
} from "./src/types";

export { darfInFreieAusgabe } from "./src/ausgabe-schutz";

export { bindeProduktwissenSicht, mitProduktwissenAnfrage } from "./src/produktwissen-anfrage";

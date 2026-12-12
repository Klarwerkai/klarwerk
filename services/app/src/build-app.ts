import { randomBytes } from "node:crypto";
import { randomUUID } from "node:crypto";
import { mkdirSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import cors, { type FastifyCorsOptions } from "@fastify/cors";
import rateLimit from "@fastify/rate-limit";
import Fastify, {
  type FastifyError,
  type FastifyInstance,
  type FastifyReply,
  type FastifyRequest,
  type FastifyServerOptions,
} from "fastify";
import type { Pool } from "pg";
import {
  type AnswerSnapshotRepo,
  AskService,
  type GapRepo,
  InMemoryAnswerSnapshotRepo,
  InMemoryGapRepo,
  InMemoryNulltrefferRepo,
  type NulltrefferRepo,
  PgAnswerSnapshotRepo,
  PgGapRepo,
  PgNulltrefferRepo,
  REFERENZ_BEGRUENDUNG_AKTION,
  ReferenzPruefdienst,
  parseConfiguredReceiptSecret,
} from "../../ask";
import { type AuditRepo, AuditService, InMemoryAuditRepo, PgAuditRepo } from "../../audit";
import { hashTokenAtRest } from "../../auth";
import {
  AuthService,
  InMemoryPasswordResetRepo,
  InMemorySecondFactorRepo,
  InMemorySessionRepo,
  InMemoryUserRepo,
  type OidcProvider,
  type PasswordResetRepo,
  PgPasswordResetRepo,
  PgSecondFactorRepo,
  PgSessionRepo,
  PgUserRepo,
  type SecondFactorRepo,
  type SessionRepo,
  type UserRepo,
  authRoutes,
  createOidcProviderFromEnv,
  createSamlProviderFromEnv,
  sprache,
} from "../../auth";
import {
  CaptureError,
  CaptureService,
  type DraftRepo,
  InMemoryDraftRepo,
  PgDraftRepo,
  validateDraftPayloadShape,
} from "../../capture";
import {
  type ConflictMemoryRepo,
  type ConflictRepo,
  ConflictService,
  InMemoryConflictMemoryRepo,
  InMemoryConflictRepo,
  InMemoryOverlapRepo,
  InMemoryOverlapSettingsRepo,
  InMemoryPaarpflichtRepo,
  type OverlapRepo,
  OverlapService,
  type OverlapSettingsRepo,
  type PaarpflichtRepo,
  PaarpflichtService,
  PgConflictMemoryRepo,
  PgConflictRepo,
  PgOverlapRepo,
  PgOverlapSettingsRepo,
  PgPaarpflichtRepo,
} from "../../conflicts";
import { createConfluenceAdapterFromEnv } from "../../confluence";
// SCRUM-523 P.3 (WP-A2): gemeinsamer Transaktions-Kernel — nur die Kompositionswurzel bindet withPgTx
// an den echten, mit PgKoRepo/PgAuditRepo geteilten Pool (s. buildPgServices unten).
import { gatedPool, withPgTx } from "../../db-tx";
import {
  type EmbeddingStore,
  InMemoryEmbeddingStore,
  PgEmbeddingStore,
  createEmbeddingProviderFromEnv,
} from "../../embedding";
import {
  DEFAULT_EXTERNAL_KNOWLEDGE_STAGE,
  type ExternalKnowledgePolicyRepo,
  type ExternalSearchService,
  InMemoryExternalKnowledgePolicyRepo,
  PgExternalKnowledgePolicyRepo,
  classifySourceReach,
  createExternalSearchFromEnv,
  decideExternalAttach,
  parseInternalSourceOrigins,
} from "../../external-search";
import { I18nService } from "../../i18n";
import {
  type Anweisung,
  type AnweisungRepo,
  type AnweisungStandAufnahme,
  DeduplizierenderKantenBestand,
  // R-0169 (Nacharbeit 5): die interne Dokumentakte (Word-Zusatz, JSON ohne externalId).
  type DokumentaktenRepo,
  DokumentaktenService,
  type EvidenceRepo,
  // JOB 4156 (WIKI-GESAMTANWEISUNG-ANSCHLUSS): der Anweisungsdienst und seine haltbare Ablage.
  // Beide sind seit diesem Auftrag über `services/knowledge-object/index.ts` erreichbar — genau
  // dieser fehlende Modulexport war der Grund, warum das seit JOB 4154 fertige Routen-Plugin an
  // keiner App angemeldet werden konnte (`routes/gesamtanweisung-routes.ts`, Kopf).
  GesamtanweisungDienst,
  type HalbwertszeitVerlaufRepo,
  InMemoryDokumentaktenRepo,
  InMemoryEvidenceRepo,
  InMemoryHalbwertszeitVerlauf,
  InMemoryKoRepo,
  InMemoryKoVersionRepo,
  InMemoryUploadLimitsRepo,
  // JOB 4155 (WG-LUECKEN): der Lesedienst der kuratierten Kanten — hier, in der
  // Kompositionswurzel, bekommt die Netzroute ihre Kantenauskunft. Er ist seit JOB 4151 über
  // `services/knowledge-object/index.ts` erreichbar; genau dieser fehlende Modulexport war der in
  // `lesemodell-ports.ts:15-20` festgehaltene Grund, warum das Lesemodell bis heute ohne
  // Kantenport lief.
  KantenLeseService,
  type KantenRepo,
  type KnowledgeObject,
  type KoRepo,
  type KoSearchProjectionRepo,
  KoService,
  type KoVersionRepo,
  PgAnweisungRepo,
  PgDokumentaktenRepo,
  PgEvidenceRepo,
  PgHalbwertszeitVerlauf,
  PgKantenRepo,
  PgKoRepo,
  PgKoSearchProjectionRepo,
  PgKoVersionRepo,
  PgUploadLimitsRepo,
  Schreibstand,
  type UploadLimitsRepo,
  type WithTx,
  anweisungFehler,
  isConfidential,
  ohneBestandsstempel,
  responsibleOf,
} from "../../knowledge-object";
import { mitProduktwissenAnfrage } from "../../knowledge-object";
import {
  type CandidateRepo,
  type ExternalSourceRepo,
  type ImportRunRepo,
  InMemoryCandidateRepo,
  InMemoryExternalSourceRepo,
  LibraryService,
  PgCandidateRepo,
  PgExternalSourceRepo,
} from "../../library-analytics";
import {
  InMemoryLifecycleRepo,
  type LifecycleRepo,
  LifecycleService,
  PgLifecycleRepo,
} from "../../lifecycle";
import {
  InMemoryManagementProfileRepo,
  type ManagementProfileRepo,
  ManagementService,
  PgManagementProfileRepo,
} from "../../management";
import { MediaAnalysisService, createCappedTranscriberFromEnv } from "../../media";
import {
  InMemoryModelRunRepo,
  type ModelRunRepo,
  ModelRunService,
  PgModelRunRepo,
  ProtokollModelRunRepo,
  lesePreisliste,
  mitKiTrace,
  traceKontextAus,
} from "../../model-runs";
import {
  ConsoleMailer,
  InMemoryNotificationSeenRepo,
  InMemoryPushAboRepo,
  type Mailer,
  type NotificationSeenRepo,
  PgNotificationSeenRepo,
  PgPushAboRepo,
  type PushAboRepo,
  type PushSender,
  createMailerFromEnv,
  createPushFromEnv,
} from "../../notifications";
import {
  InMemoryObjectRepo,
  type ObjectRepo,
  ObjectStore,
  PgObjectRepo,
  decodeDataUrl,
} from "../../object-store";
import { type AuditLeser, LmsExportService, OutputService, leseLmsEmpfaenger } from "../../output";
// SCRUM-443: echte Rollenwechsel-Regel (FR-RBAC-03) in den AuthService injizieren.
import { can, canChangeRole, canManageUsers } from "../../rbac";
import { mitModellKontext } from "../../reasoner";
import {
  type AssistPresetRepo,
  Ausgangspruefung,
  InMemoryAssistPresetRepo,
  // W1 S4: Ablage der Klara-Sitzungen/Zustimmungen — dieselbe Modulgrenze wie die übrige
  // Reasoner-Persistenz (Cross-Modul-Import nur über die öffentliche index.ts).
  InMemoryKlaraSessionRepo,
  InMemoryReasonerPolicyRepo,
  InMemoryVerhaltensartefaktRepo,
  KlaraAusweichwegGesperrtFehler,
  type KlaraSessionRepo,
  ModelCapacityError,
  ModelProvider,
  PgAssistPresetRepo,
  PgKlaraSessionRepo,
  PgReasonerPolicyRepo,
  PgVerhaltensartefaktRepo,
  Reasoner,
  type ReasonerPolicyRepo,
  VerhaltensDienst,
  type VerhaltensartefaktRepo,
  anbieterZugelassen,
  ausgangspruefungAusEnv,
  bindeAnbieter,
  createCappedCloudClientFromEnv,
  createCappedLocalClientFromEnv,
  createLocalEmbeddingClientFromEnv,
  imBindungsrahmen,
  setzeAusgangspruefung,
} from "../../reasoner";
import {
  type AssignmentRepo,
  InMemoryAssignmentRepo,
  InMemoryRatingRepo,
  InMemoryValidationSettingsRepo,
  PgAssignmentRepo,
  PgRatingRepo,
  PgValidationSettingsRepo,
  type RatingRepo,
  ValidationService,
  type ValidationSettingsRepo,
} from "../../validation";
// JOB 2009 D2 (H3, Weg D): die Wurzel reicht die zentrale Policy ins Wissensnetz herein.
import { policyNahtSchliessen } from "../../wissensnetz";
import {
  ADDON_ASK_PATH,
  ADDON_CHECK_TEXT_PATH,
  ADDON_KEY_HEADER,
  addonApiEnabled,
  resolveAddonOrigin,
} from "./addon-api";
import {
  AddonAuthAttemptThrottle,
  addonAuthThrottleConfigFromEnv,
  isAddonEndpointPath,
  isHopCountTrustProxy,
  resolveTrustProxy,
} from "./addon-auth-throttle";
import { matchAddonRoute, principalHasCapability, resolveAddonAuth } from "./addon-principal";
import { type AiCheckWorker, createAiCheckRunner, createAiCheckWorker } from "./ai-check-worker";
import { Anfragebremse, bremsSatz } from "./anfragebremse";
// produkt:20261012:klara-ocr-fundstellen-korrekturen: berichtigter Bildtext im Assistenzprofil.
import { BildKorrekturDienst } from "./assistenz-bildkorrekturen";
// produkt:20261008:klara-eigeninitiative: der persönliche Unterstützungsmodus im Assistenzprofil.
import { EigeninitiativeDienst } from "./assistenz-eigeninitiative";
// produkt:20261011:assistenz-skills-werkzeuge: Fähigkeiten der Assistenz über die vorhandenen Dienste.
import type { FaehigkeitsAusfuehrung } from "./assistenz-faehigkeiten";
import {
  FAEHIGKEITEN_MANDANT,
  baueFaehigkeiten,
  ladeKontext,
} from "./assistenz-faehigkeiten-anbindung";
import { routineSperre } from "./assistenz-lernen-p06";
import {
  type RoutinenAusfuehren,
  type RoutinenAusfuehrung,
  RoutinenZeitsteuerung,
  type ZeitplanLaufErgebnis,
} from "./assistenz-lernen-zeitsteuerung";
// produkt:20261010:assistenz-name-avatar: das persönliche Assistenzprofil je Konto — haltbar im
// Postgres-Betrieb, im Speicher ohne Datenbank.
import {
  AssistenzProfilDienst,
  type AssistenzProfilRepo,
  InMemoryAssistenzProfilRepo,
  PgAssistenzProfilRepo,
} from "./assistenz-profil";
// produkt:20261012:klara-setup-shortcuts-umsetzung: die Klara-Tastenkürzel im Assistenzprofil.
import { TastenkuerzelDienst } from "./assistenz-tastenkuerzel";
import { aufbewahrungsangabenAusEnv } from "./aufbewahrungsangaben";
import { autorenNamenAus } from "./autorennamen";
import {
  type BearbeitungsRepo,
  InMemoryBearbeitungsRepo,
  PgBearbeitungsRepo,
} from "./bearbeitungshinweis";
import { beschaffungsTermin } from "./beschaffung-lernzeit";
import { type BestandsresetDienst, pgBestandsresetDienst } from "./bestandsreset-dienst";
// JOB 3510/3578: die EINE instanzweite Markenwahl (Demo-Firmen-CI) — im Postgres-Betrieb haltbar
// (`PgBrandingSettingsRepo`, s. `buildPgServices`), im Speicher nur ohne Datenbank.
import {
  type BrandingSettingsRepo,
  InMemoryBrandingSettingsRepo,
  PgBrandingSettingsRepo,
} from "./branding-settings";
// produkt:20261007:interner-chat — Gespräche und Nachrichten; im Postgres-Betrieb haltbar.
import { type ChatRepo, InMemoryChatRepo, PgChatRepo } from "./chat";
import { ChatEntwurfAusgabe } from "./chat-entwurf-ausgabe";
import { confluenceAnhangsUebernahme } from "./confluence-anhaenge";
// R-0134 / R-1005: der Betreiberschalter des Confluence-Imports — dieselbe Bauform wie die
// Markenwahl (haltbar im Postgres-Betrieb, im Speicher ohne Datenbank).
import {
  type ConfluenceImportSchalterRepo,
  InMemoryConfluenceImportSchalterRepo,
  PgConfluenceImportSchalterRepo,
} from "./confluence-import-schalter";
import { registerHerkunftspruefung } from "./csrf";
import { schemas } from "./db";
import { ladeDienstSchluessel, matchDienstRoute } from "./dienst-schluessel";
import {
  type SemanticPrefilter,
  entzugNachStart,
  gesicherterVektorspeicher,
  nachfuehrungNachStart,
  reindexKoForDuplicatePrefilter,
  removeKoFromDuplicatePrefilter,
  vektorBleibtFuer,
} from "./duplicate-detection";
// produkt:20261010:klara-eigener-kalender (AW-16): der eigene Kalender ohne externen Dienst —
// haltbar im Postgres-Betrieb, im Speicher ohne Datenbank.
import {
  type AufgabenNachweis,
  type AusfuehrungsNachweis,
  EigenerKalenderDienst,
  type EigenerKalenderRepo,
  InMemoryEigenerKalenderRepo,
  PgEigenerKalenderRepo,
  type VorhandenerKalender,
  aufgabenNachweisAus,
} from "./eigener-kalender";
import { pruefeEmailVerbrauch } from "./email-eingang";
import { cappedEmbeddingProvider } from "./embed-concurrency";
import type { FactoryReset } from "./factory-reset";
import { schalterAn } from "./feature-flags";
import type { Bereichsmarken } from "./firmenbereich";
import { FirmenresetSso } from "./firmenreset-sso";
// Firmenwörterbuch: der versionierte Begriffskatalog der Instanz — im Postgres-Betrieb haltbar
// (`PgBegriffeRepo`, s. `buildPgServices`), im Speicher nur ohne Datenbank.
import { type BegriffeRepo, InMemoryBegriffeRepo, PgBegriffeRepo } from "./firmenwoerterbuch";
import { FreigabeRegelDienst } from "./freigaberegel-dienst";
import { frischeMeldungen } from "./frische-meldungen";
import { GedaechtnisLoeschjournal } from "./gedaechtnis-loeschjournal";
import {
  GemeinsamerEntwurfDienst,
  type GemeinsamerEntwurfRepo,
  InMemoryGemeinsamerEntwurfRepo,
  PgGemeinsamerEntwurfRepo,
} from "./gemeinsamer-entwurf";
import { kiLaeufeAuskunft } from "./health-ki-laeufe";
import { type HintergrundlaufBericht, createHintergrundpruefung } from "./hintergrundpruefung";
import { type SessionUser, makeGuards, sendError, tokenFromRequest } from "./http";
import { impactReport } from "./impact";
// ADMIN-02: die auflistbaren Laufablagen für die Importliste (neben dem eingefrorenen Vertrag).
import { InMemoryAuflistbareImportRunRepo, PgAuflistbareImportRunRepo } from "./import-lauf-liste";
// R-0466: das Interaktionsgedächtnis — haltbar im Postgres-Betrieb, im Speicher ohne Datenbank.
import {
  GedaechtnisDienst,
  type GedaechtnisRepo,
  InMemoryGedaechtnisRepo,
  PgGedaechtnisRepo,
} from "./interaktionsgedaechtnis";
// Kenntnisnahme einer gültigen Fassung — haltbar im Postgres-Betrieb, im Speicher ohne Datenbank.
import {
  InMemoryKenntnisnahmeRepo,
  KenntnisnahmeDienst,
  type KenntnisnahmeRepo,
  PgKenntnisnahmeRepo,
} from "./kenntnisnahme";
import { kiGrenzeAusEnv, registriereKiAnfragebremse } from "./ki-anfragebremse";
// produkt:20261011:assistenz-ki-arbeitsbegleitung (BPA-13): der Arbeitsweg mit einer ausgewählten
// KI — am eigenen Klara-Gespräch, mit frischen Rechten, gebundenem Anbieter und echtem Laufbeleg.
import {
  type KiApiErgebnis,
  KiArbeitsbegleitungDienst,
  type KiCodexEinrichtung,
} from "./ki-arbeitsbegleitung-dienst";
import type { KioskProfilQuelle } from "./kiosk-profil";
// produkt:20261008:klara-aufgaben (Klara 07): die persönlichen Aufgaben — haltbar im Postgres-
// Betrieb, im Speicher ohne Datenbank.
import {
  InMemoryKlaraAufgabeRepo,
  KlaraAufgabeDienst,
  type KlaraAufgabeRepo,
  type KlaraAufgabeSchreibfreigabe,
  PgKlaraAufgabeRepo,
} from "./klara-aufgabe";
import { KlaraAusfuehrung, type KlaraRufe, type KlaraVorWirkung } from "./klara-ausfuehrung";
// produkt:20261010:klara-office-mac-maskottchen: der Kontextkanal der Begleitapp (nur Arbeitsspeicher).
import { BegleiterKanal } from "./klara-begleiter";
import { KlaraBesprechungsDienst } from "./klara-besprechung";
// produkt:20261011:assistenz-browser-aktionen (BPA-03): der Vertrag des Browseradapters und sein
// Produktweg (Auftrag aus dem Wortlaut, Rechte je Schritt, Verlauf im eigenen Gespräch).
import { BrowserFaehigkeitsregister, type BrowserSeitenprofil } from "./klara-browser-aktion";
import { BrowserAktionDienst } from "./klara-browser-aktion-dienst";
import { type KlaraLaufsitzung, dNormAuftragsPort } from "./klara-d-normauftrag";
import type { KlaraDNormAuftragsPort } from "./klara-d-normauftrag-vertrag";
// produkt:20261007:klara-erinnerungen-kalender (Klara 10): persönliche Erinnerungen samt Läufen und
// zugestellten Meldungen — haltbar im Postgres-Betrieb, im Speicher ohne Datenbank — und die EINE
// Steuerung dieser Instanz.
import {
  type KlaraErinnerungAblage,
  KlaraErinnerungDienst,
  type KlaraErinnerungLaufbericht,
  KlaraErinnerungSteuerung,
  inMemoryErinnerungAblage,
  pgErinnerungAblage,
} from "./klara-erinnerung";
import { KlaraErinnerungQuellen } from "./klara-erinnerung-quellen";
import {
  InMemoryKlaraFristenRepo,
  type KlaraFristenRepo,
  PgKlaraFristenRepo,
} from "./klara-fristen-ablage";
import { KlaraFristenDienst } from "./klara-fristen-dienst";
import { FristenKalenderRepo } from "./klara-fristen-kalender";
import { KlaraFristenQuellen } from "./klara-fristen-quellen";
// produkt:20261008:klara-basis: die persönlichen Klara-Gespräche — haltbar im Postgres-Betrieb, im
// Speicher ohne Datenbank.
import {
  InMemoryKlaraGespraechRepo,
  KlaraGespraechDienst,
  KlaraGespraechFehler,
  type KlaraGespraechRepo,
  PgKlaraGespraechRepo,
} from "./klara-gespraech";
import { KlaraGespraechAusgabe } from "./klara-gespraech-ausgabe";
// produkt:20261008:klara-kalender (Klara 11, AW-17): Anbindungen und Zuordnungen des vorhandenen
// Kalenders — haltbar im Postgres-Betrieb, im Speicher ohne Datenbank. Der Zugang kommt nur aus der
// Betreiber-Einspeisung (`kalenderAnbieterAusEnv`).
import {
  InMemoryKalenderZuordnungRepo,
  type KalenderAnbieter,
  KalenderAnbindungDienst,
  type KalenderLaufSteuerung,
  type KalenderZuordnungRepo,
  PgKalenderZuordnungRepo,
} from "./klara-kalender-anbindung";
// produkt:20261008:klara-kalender (Klara 11): der Anschluss an DIESELBE Erinnerungssteuerung und an
// den eigenen Kalender — eine gemeinsame Auftrags-/Vorkommensidentität, keine zweite Steuerung.
import {
  eigenerTerminAus,
  erinnerungsAusfuehrung,
  erinnerungsLaufAnschluss,
  vorhandenerKalenderAus,
} from "./klara-kalender-lauf";
import { kalenderAnbieterAusEnv } from "./klara-kalender-m365";
import { KlaraNormereignisDienst } from "./klara-normereignisse-dienst";
// produkt:20261007:klara-notizen-aufgaben (Klara 06): die privaten Notizen — haltbar im Postgres-
// Betrieb, im Speicher ohne Datenbank.
import {
  InMemoryKlaraNotizRepo,
  KlaraNotizDienst,
  type KlaraNotizRepo,
  PgKlaraNotizRepo,
} from "./klara-notiz";
import { QuellgeschuetzteKlaraNotizen } from "./klara-wissen-quellschutz";
import { KlaraWissenspflegeQuellen } from "./klara-wissenspflege-quellen";
import { KlaraWissensDienst } from "./klara-wissensuebernahme";
// ADMIN-12: Kommunikationsregeln, persönliche Abwahl und Zustellstatus — haltbar im Postgres-
// Betrieb, im Speicher ohne Datenbank.
import {
  InMemoryKommunikationRepo,
  KommunikationDienst,
  type KommunikationRepo,
  PgKommunikationRepo,
  mailsVersenden,
} from "./kommunikationsregeln";
// WP-D11: PPTX-Folien → PNG (Route + injizierbarer Konverter).
import {
  InMemoryLesevariantenRepo,
  type LesevariantenRepo,
  PgLesevariantenRepo,
} from "./lesevarianten";
// PMO-FEA-0003: die freiwilligen Fotos der Live-Wand — im Postgres-Betrieb haltbar
// (`PgLiveWallFotoRepo`, s. `buildPgServices`), im Speicher nur ohne Datenbank.
import {
  InMemoryLiveWallFotoRepo,
  type LiveWallFotoRepo,
  PgLiveWallFotoRepo,
} from "./livewall-fotos";
// Betroffenenrechte (R-0661): die Löschanträge — Postgres im Datenbankbetrieb, sonst im Speicher.
import {
  InMemoryLoeschantragRepo,
  type LoeschantragRepo,
  PgLoeschantragRepo,
  offeneLoeschantragMeldungen,
} from "./loeschantraege";
import type { LoeschmarkierungsAblage } from "./loeschmarkierungen";
import {
  gelisteteMeldung,
  istStapelRahmenListe,
  nurGelisteteLogfelder,
  stapelRahmen,
} from "./log-positivliste";
import { entferneGeheimeEnvWerte, istPersonenFeld, sanitizeLogText } from "./log-sanitize";
// BPA-16: Meeting-/Folienbezüge — im Postgres-Betrieb haltbar (`PgMeetingBezugAblage`).
import {
  type MeetingBezugAblage,
  PgMeetingBezugAblage,
  SpeicherMeetingBezugAblage,
} from "./meeting-dokumentbezug-ablage";
import { makeAssignmentNotifier } from "./notify";
import { type OfficeAblage, PgOfficeAblage, SpeicherOfficeAblage } from "./office-ablage";
import { leseOfficeEditorUmgebung } from "./office-artikel";
import { eingetrageneHerkuenfte } from "./office-kontext";
import {
  type PaarpflichtAusfuehrung,
  createPaarpflichtAusfuehrung,
  paarpflichtPrueferFuer,
} from "./paarpflicht-ausfuehrung";
import { FunktionenDienst, RoutinenFunktionenRepo } from "./persoenliche-funktionen";
import {
  type DatenpunktAblage,
  PgDatenpunktAblage,
  SpeicherDatenpunktAblage,
} from "./praesentation-daten-ablage";
// produkt:20261013:produktbudget-anwender-admin: die Produktbudgets — das persistente Kostenbuch.
import {
  InMemoryProduktbudgetRepo,
  PgProduktbudgetRepo,
  Produktbudget,
  type ProduktbudgetRepo,
} from "./produktbudget";
import {
  MemoryProduktwissen,
  PgProduktwissen,
  type ProduktwissenRepo,
  ProduktwissenSpaces,
} from "./produktwissen";
// produkt:20261011:assistenz-programmadapter (BPA-04): das Siegel der Hostbindungen.
import { BindungsSiegel } from "./programmadapter";
import {
  InMemoryQuellabgleichRepo,
  PgQuellabgleichRepo,
  type QuellabgleichRepo,
} from "./quellabgleich-ablage";
import { quellenNeubewertung } from "./quellen-neubewertung";
import { datenbankBereitschaft } from "./readiness";
import { createReindexQueue } from "./reindex-queue";
import { addinStaticRoutes } from "./routes/addin-static-routes";
import { adminRoutes } from "./routes/admin-routes";
import { aiCheckCoverageRoutes } from "./routes/ai-check-coverage-routes";
import { askRoutes, klaraAusfuehrungRoutes } from "./routes/ask-routes";
// produkt:20261011:assistenz-skills-werkzeuge: Übersicht, Vormerkungen und Aufträge der Fähigkeiten.
import { assistenzFaehigkeitenRoutes } from "./routes/assistenz-faehigkeiten-routes";
import { assistenzLernenRoutes } from "./routes/assistenz-lernen-routes";
// produkt:20261010:assistenz-name-avatar: das eigene Assistenzprofil (Name, Avatar, Ersteinrichtung).
import { assistenzProfilRoutes } from "./routes/assistenz-profil-routes";
import { auditRoutes, ketteneinsichtKonten } from "./routes/audit-routes";
import { aufgabenZaehlerRoutes } from "./routes/aufgaben-zaehler-routes";
import { ausgangspruefungRoutes } from "./routes/ausgangspruefung-routes";
import { ausscheidenRoutes } from "./routes/ausscheiden-routes";
import { bearbeitungRoutes } from "./routes/bearbeitung-routes";
import { begriffeRoutes } from "./routes/begriffe-routes";
import { brandingRoutes } from "./routes/branding-routes";
import { canManageDraft, captureRoutes } from "./routes/capture-routes";
import { categoryRoutes } from "./routes/category-routes";
import { chatRoutes } from "./routes/chat-routes";
import { checkTextRoutes } from "./routes/check-text-routes";
import { conflictRoutes } from "./routes/conflicts-routes";
import { confluenceImportRoutes } from "./routes/confluence-import-routes";
import { datenschutzRoutes } from "./routes/datenschutz-routes";
import { eigenerKalenderRoutes } from "./routes/eigener-kalender-routes";
import { emailEingangRoutes } from "./routes/email-eingang-routes";
import { externalRoutes } from "./routes/external-routes";
import { featuresRoutes } from "./routes/features-routes";
import { freigaberegelnRoutes } from "./routes/freigaberegeln-routes";
import { gedaechtnisRoutes } from "./routes/gedaechtnis-routes";
import { gemeinsamRoutes } from "./routes/gemeinsam-routes";
// JOB 4156 (WIKI-GESAMTANWEISUNG-ANSCHLUSS): das seit JOB 4154 fertige, aber an keiner App
// angemeldete Routen-Plugin der Gesamtanweisung. Hier — und nur hier — bekommt es seinen Aufrufer.
import { gesamtanweisungRoutes } from "./routes/gesamtanweisung-routes";
import { helpRoutes } from "./routes/help-routes";
import { i18nRoutes } from "./routes/i18n-routes";
import { impactRoutes } from "./routes/impact-routes";
import { importAccessRoutes } from "./routes/import-access-routes";
import { importLaufListeRoutes, importRunRoutes } from "./routes/import-run-routes";
// R-0170: der Jira-Import — Vorgänge und Epics eines Projekts, Projektrollen als Leserechte.
import { jiraImportRoutes } from "./routes/jira-import-routes";
import { kantenRoutes } from "./routes/kanten-routes";
import { kenntnisnahmeRoutes } from "./routes/kenntnisnahme-routes";
import { kiArbeitsbegleitungRoutes } from "./routes/ki-arbeitsbegleitung-routes";
import { kioskRoutes } from "./routes/kiosk-routes";
import { klaraAiRoutes } from "./routes/klara-ai-routes";
// W3-C (JOB 541 D3): die kanonische Antwort-Erklaerroute und ihr Lesedienst.
import { klaraAnswerExplanationRoutes } from "./routes/klara-answer-explanation-routes";
// produkt:20261008:klara-aufgaben (Klara 07): die eigenen, serverseitig gespeicherten Aufgaben.
import { klaraAufgabeRoutes } from "./routes/klara-aufgabe-routes";
// produkt:20261010:klara-office-mac-maskottchen: der Kontextkanal zwischen Word und Begleitapp.
import { klaraBegleiterRoutes } from "./routes/klara-begleiter-routes";
import { klaraBesprechungRoutes } from "./routes/klara-besprechung-routes";
import { klaraBrowserAktionRoutes } from "./routes/klara-browser-aktion-routes";
// produkt:20261007:klara-erinnerungen-kalender (Klara 10): die eigenen Erinnerungen.
import { klaraErinnerungRoutes } from "./routes/klara-erinnerung-routes";
import { klaraFristenRoutes } from "./routes/klara-fristen-routes";
// produkt:20261008:klara-basis: die eigenen, serverseitig gespeicherten Klara-Gespräche.
import { klaraGespraechRoutes } from "./routes/klara-gespraech-routes";
// produkt:20261008:klara-kalender (Klara 11): die eigene Kalenderanbindung.
import { klaraKalenderRoutes } from "./routes/klara-kalender-routes";
import { klaraNormereignisRoutes } from "./routes/klara-normereignis-routes";
// produkt:20261007:klara-notizen-aufgaben (Klara 06): die eigenen, serverseitig gespeicherten Notizen.
import { klaraNotizRoutes } from "./routes/klara-notiz-routes";
// JOB 3110 (M2b): der Memo-Weg des Word-Panels. Die Route ist seit JOB 3091 gebaut und gemessen;
// hier — und nur hier — bekommt sie ihren Aufrufer.
import { type ZurufModell, klaraZurufRoutes } from "./routes/klara-session-routes";
import { klaraWissenRoutes } from "./routes/klara-wissen-routes";
import { knowledgeCheckRoutes } from "./routes/knowledge-check-routes";
import { koRoutes } from "./routes/ko-routes";
import { kommunikationRoutes } from "./routes/kommunikation-routes";
import { lesevariantenRoutes } from "./routes/lesevarianten-routes";
import { libraryRoutes } from "./routes/library-routes";
import { lifecycleRoutes } from "./routes/lifecycle-routes";
import { livewallRoutes } from "./routes/livewall-routes";
import { lmsExportRoutes } from "./routes/lms-export-routes";
import { lagebildBereicheFuer, managementRoutes } from "./routes/management-routes";
import { mcpRoutes } from "./routes/mcp-routes";
import { mediaRoutes } from "./routes/media-routes";
import { meetingDokumentbezugRoutes } from "./routes/meeting-dokumentbezug-routes";
import { modelRunRoutes } from "./routes/model-runs-routes";
import { notificationsRoutes } from "./routes/notifications-routes";
import { objectRoutes } from "./routes/object-routes";
import { officeKontextRoutes } from "./routes/office-kontext-routes";
import { officeRoutes } from "./routes/office-routes";
import { outputRoutes } from "./routes/output-routes";
import { overlapRoutes } from "./routes/overlap-routes";
import { paarpflichtenRoutes } from "./routes/paarpflichten-routes";
import {
  persoenlicheFunktionenRoutes,
  quellenLeser,
} from "./routes/persoenliche-funktionen-routes";
import { datenUmgebung, praesentationDatenRoutes } from "./routes/praesentation-daten-routes";
import { produktbudgetRoutes } from "./routes/produktbudget-routes";
import { produktwissenRoutes } from "./routes/produktwissen-routes";
import { programmadapterRoutes } from "./routes/programmadapter-routes";
import { provenanceEnabled, provenanceRoutes } from "./routes/provenance-routes";
import { pushRoutes } from "./routes/push-routes";
// ADMIN-10: gemeinsame Ansicht auf Prüfung, Revalidierung, Konflikt, Duplikat, Lücke, Rückmeldung.
import { qualitaetsaufgabenRoutes } from "./routes/qualitaetsaufgaben-routes";
import { quellrevisionRoutes } from "./routes/quellrevision-routes";
import { reasonerRoutes } from "./routes/reasoner-routes";
// JOB 4086: Adapter #2 des quellneutralen Import-Vertrags — SharePoint/OneDrive.
import { sharepointImportRoutes } from "./routes/sharepoint-import-routes";
import { slidesRoutes } from "./routes/slides-routes";
import { spacesRoutes } from "./routes/spaces-routes";
import { supportKontaktAusUmgebung, supportRoutes } from "./routes/support-routes";
import { teamassistentenRoutes } from "./routes/teamassistenten-routes";
import { teamsRoutes } from "./routes/teams-routes";
import { workflowLaufRoutes } from "./routes/teamworkflow-lauf-routes";
import { teamworkflowRoutes } from "./routes/teamworkflow-routes";
import { technischeDatenRoutes } from "./routes/technische-daten-routes";
// ADMIN-15: Unternehmensprofil und interne Richtlinien.
import { unternehmenRoutes } from "./routes/unternehmen-routes";
import { validationRoutes } from "./routes/validation-routes";
import { kontoendeSperre, verantwortungRoutes } from "./routes/verantwortung-routes";
import { veroeffentlichungRoutes } from "./routes/veroeffentlichung-routes";
import { verstaendnisfragenRoutes } from "./routes/verstaendnisfragen-routes";
import {
  lesePruefzustaendigkeit,
  scimSchluessel,
  verzeichnisRoutes,
} from "./routes/verzeichnis-routes";
import { vorfuehrungRoutes } from "./routes/vorfuehrung-routes";
// produkt:20261007:templates-default — Vorlagen, Standards, Space-Vorgaben, Nutzung, Begriffe.
import { vorlagenRoutes } from "./routes/vorlagen-routes";
import { vormachenRoutes } from "./routes/vormachen-routes";
import { wissensauskunftRoutes } from "./routes/wissensauskunft-routes";
import { wissensempfehlungRoutes } from "./routes/wissensempfehlung-routes";
// ADMIN-11: Wissenskennzahlen mit Grundmenge, Datenstand und Weg in die Arbeitsliste.
import { wissenskennzahlenRoutes } from "./routes/wissenskennzahlen-routes";
import { wordQuellenbindungRoutes } from "./routes/word-quellenbindung-routes";
// G27 R2 (Entscheidung 15 §A): der EINE kanonische Startupvertrag der Suchprojektion — von
// App-Ready hier und von `runSeed()` in `seed.ts` gemeinsam benutzt.
import {
  SUCHPROJEKTION_STARTFRIST_MS,
  stelleSuchprojektionBereit,
} from "./search-projection-startup";
import { AnswerExplanationService } from "./services/answer-explanation";
// W1 S4 (KW-S4-04 §59-100): Klara-Sitzung und Zustimmung. NUR Verdrahtung — die
// Policyentscheidung liegt im Reasoner-Modul, die Orchestrierung im Sitzungsdienst.
import { ImportAccessService } from "./services/import-access-service";
import { KlaraSessionService } from "./services/klara-session-service";
import { tabellenDerStufen } from "./sicherungsumfang";
import {
  type AnhangQuellen,
  darfSehen,
  entwurfSichtbarFuer,
  sichtbarkeitsfilterFuer,
} from "./sichtbarkeit";
import { type SlideConverter, createSofficeSlideConverter } from "./slide-converter";
// produkt:20261007:spaces — die versionierten Arbeitsräume; im Postgres-Betrieb haltbar.
import {
  InMemorySpacesRepo,
  PgSpacesRepo,
  type SpacesRepo,
  bereichsmarken,
  existenzbereiche,
  lesbareSpaces,
} from "./spaces";
import { speicherVorgang } from "./speicher-vorgang";
// JOB 3655: der Startvertrag — die EINE Stelle, die alle Umgebungswerte namentlich führt, den
// Start bei fehlenden Pflichtwerten verweigert und beim Hochfahren ohne Geheimniswerte berichtet,
// was diese Instanz hat und was ihr fehlt.
import { ermittleBestand, pruefeStartvertrag, startbericht } from "./start-vertrag";
// produkt:20261009:admin-teams — Teams als Mitgliedschaftsweg; im Postgres-Betrieb haltbar.
import {
  InMemoryTeamassistentRepo,
  PgTeamassistentRepo,
  TeamassistentDienst,
  type TeamassistentRepo,
} from "./teamassistenten";
import { baueTeamassistentWissen } from "./teamassistenten-wissen";
import { InMemoryTeamsRepo, PgTeamsRepo, TeamAufloesendeSpaces, type TeamsRepo } from "./teams";
import {
  InMemoryWorkflowLaeufe,
  PgWorkflowLaeufe,
  type WorkflowLaeufeRepo,
} from "./teamworkflow-laeufe-repo";
import { TeamworkflowLaufDienst } from "./teamworkflow-lauf";
import { TeamworkflowWissen, speicherWissensbindung } from "./teamworkflow-wissen";
import {
  InMemoryTeamworkflowRepo,
  PgTeamworkflowRepo,
  TeamworkflowDienst,
  type TeamworkflowRepo,
} from "./teamworkflows";
import { quellenlageAus, quellsperreAus } from "./technische-daten-quellen";
import { type TransportTls, tlsServerFabrik } from "./transport-tls";
// R-1034 / FR-I18N-02: im Betrieb gepflegte Oberflächentexte — im Postgres-Betrieb haltbar.
import {
  InMemoryUebersetzungRepo,
  PgUebersetzungRepo,
  type UebersetzungRepo,
} from "./uebersetzungen";
// ADMIN-15: Unternehmensprofil und interne Richtlinien — haltbar im Postgres-Betrieb, im Speicher
// ohne Datenbank.
import {
  InMemoryUnternehmenRepo,
  PgUnternehmenRepo,
  UnternehmenDienst,
  type UnternehmenRepo,
} from "./unternehmensprofil";
import { sitzungVon, verantwortungBeiAnlage, zugangsstand } from "./verantwortung";
import {
  InMemoryNachfolgeRepo,
  type NachfolgeRepo,
  PgNachfolgeRepo,
} from "./verantwortung-nachfolge";
// produkt:20261007:veroeffentlichungsoptionen — Veröffentlichung mit Meldungswahl still/normal/hervorgehoben.
import {
  InMemoryVeroeffentlichungsZustellungRepo,
  PgVeroeffentlichungsZustellungRepo,
  VeroeffentlichungDienst,
  type VeroeffentlichungsZustellungRepo,
} from "./veroeffentlichung";
// aufnahme:20260922:gesamt-lernwege — Verständnisfragen zu einer gültigen Wissensfassung: haltbar
// im Postgres-Betrieb, im Speicher ohne Datenbank.
import {
  InMemoryVerstaendnisfragenRepo,
  PgVerstaendnisfragenRepo,
  VerstaendnisfragenDienst,
  type VerstaendnisfragenRepo,
} from "./verstaendnisfragen";
import {
  InMemoryVorlagenAblage,
  PgVorlagenAblage,
  type VorlagenAblage,
  type VorlagenEinreichungPort,
  vorlagenEinreichung,
} from "./vorlagen";
import {
  InMemoryRoutinenRepo,
  PgRoutinenRepo,
  type RoutinenRepo,
  VormachenDienst,
  clientSchluessel,
} from "./vormachen";
import { arbeitswegBeobachtung } from "./vormachen-arbeitswege";
// R-1656: „Du solltest auch wissen…" — der Co-Reading-Zähler ist im Postgres-Betrieb haltbar.
import {
  InMemoryMitgelesenRepo,
  type MitgelesenRepo,
  PgMitgelesenRepo,
  WissensempfehlungDienst,
} from "./wissensempfehlung";
import type { WissenspaketQuellen } from "./wissenspaket";
// R-0554 / R-2128: die Wissensübergabe beim Ausscheiden (Kompositionswurzel, vier Module).
import { Wissensuebergabe } from "./wissensuebergabe";
import {
  MemoryWordSourceRepo,
  PgWordSourceRepo,
  type WordSourceRepo,
} from "./word-quellenbindungen";

// ================================================================================================
// JOB 3776 — WO DER STARTVERTRAG GERUFEN WIRD: AM EINSTIEGSPUNKT. HIER NICHT MEHR.
// ================================================================================================
//
// AN DIESER STELLE STAND BIS JOB 3776 EIN `pruefeStartvertrag(process.env)` AUF MODULEBENE. Es ist
// ersatzlos entfernt, und der Begründungsblock dazu ebenfalls: er begründete eine Notlösung, die es
// nicht mehr gibt. JOB 3655 Runde 2 hatte den Aufruf in den Modulrumpf gelegt, weil `server.ts`
// damals nicht in den Zielpfaden stand, und hat den Preis dafür selbst ausgeschrieben.
//
// DER PREIS WAR DIE FORM DER MELDUNG. Modulrumpf heisst: der Code läuft beim `import`, also bevor
// die erste Anweisung des Importeurs ausgeführt wird. Der Fänger `start().catch(...)` in
// `server.ts` sitzt um `start()` und wurde deshalb NIE erreicht. Wer eine Instanz mit
// unvollständiger Umgebung hochfuhr, bekam eine Stapelspur aus dem Modulladen — die Meldung kam
// darin vor, sah aber wie ein Programmabsturz aus statt wie eine Auskunft.
//
// DER VERTRAG WIRD JETZT DORT GERUFEN, WO ER HINGEHÖRT — an den Einstiegspunkten, jeweils als
// erste Anweisung des Laufs, sodass der Abbruch durch den Fänger des jeweiligen Prozesses geht:
//   · `services/app/src/server.ts` — erste Anweisung von `start()`, vor `assertPersistentStore`.
//   · `services/app/src/seed.ts`   — erste Anweisung von `runSeed()` nach der Produktionssperre.
// Gemessen und festgehalten wird das von `tests/demo-zugang-start/vertrag-am-einstiegspunkt.test.ts`
// (der Ort) und `tests/demo-zugang-start/echter-serverstart.test.ts` F5 (die Wirkung am Prozess).
//
// WAS DAS FÜR DIESE DATEI BEDEUTET: Der Aufruf im RUMPF von `buildApp` (weiter unten) bleibt und
// ist kein zweiter Weg zum selben Zweck. Er deckt einen anderen Fall ab — eine App, die erst NACH
// einer Umgebungsänderung gebaut wird; genau so misst es `tests/security/vip2-gate.test.ts`, das
// `NODE_ENV` zur Laufzeit umstellt. Der Modulrumpf-Aufruf hingegen lief einmal je Prozess beim
// Laden und konnte das nicht leisten.

// Composition-Root des modularen Monolithen: verdrahtet ALLE Module zu EINER App.
// Jeder Import läuft über die öffentliche index.ts des jeweiligen Moduls.
export interface AppServices {
  /** Bestehender Pg-Pool, eine Readiness-Abfrage im Flug; im Speicherbetrieb ohne DB-Abhaengigkeit. */
  readiness?: () => Promise<boolean>;
  auth: AuthService;
  ko: KoService;
  reasoner: Reasoner;
  // W1 S4: Ablage der Klara-Sitzungen und ihrer Zustimmungen. Als eigenes Feld und nicht in
  // `AppRepos`, weil es wie `searchProjections` ein abgeleiteter Betriebsdatenraum ist — die
  // Dev-Persistenz journaliert ihn bewusst nicht; nach einem Replay ist er schlicht leer.
  klaraSessions: KlaraSessionRepo;
  // JOB 3326: die Ablage der Lesevarianten (gekennzeichnete Leseübersetzungen). Als eigenes Feld
  // neben `klaraSessions` und ausdrücklich NICHT in `AppRepos`: sie ist ein danebenliegender
  // Lese-Datenraum über dem Bestand, kein eigener Bestand. Die Dev-Persistenz journaliert sie
  // deshalb nicht — nach einem Replay ist sie leer, und die Admin-Aktion „Übersetzungen laden"
  // stellt sie idempotent wieder her (die Lieferung liegt als Datei im Auslieferungsstand).
  lesevarianten: LesevariantenRepo;
  /**
   * JOB 4151: der Bestand der KURATIERTEN BEZIEHUNGEN — die Aussage eines Menschen darüber, dass
   * zwei Wissenseinträge fachlich zusammengehören.
   *
   * Der Bestand liegt seit KO15 in `AppRepos`: Setzen, Beitragbindung und endgültige
   * Bereinigung laufen auch im Dev-Journal durch dieselben öffentlichen Mutationsmethoden.
   * PostgreSQL benutzt denselben Port mit dem Tx-Client des zentralen Purge.
   */
  kanten: KantenRepo;
  /**
   * JOB 4156: die Ablage der GESAMTANWEISUNGEN — zusammengesetzte Anweisungen aus gebundenen
   * Fassungen vorhandener Wissenseinträge.
   *
   * Sie steht aus demselben Grund neben `kanten` und NICHT in `AppRepos`, den die Nachbarn hier
   * ausschreiben: `AppRepos` ist der Satz, den die Dev-Persistenz journalierend umhüllt, und
   * `MUTATING_METHODS` (`dev-persist.ts:35`) ist ein VOLLSTÄNDIGER Record über `keyof AppRepos`.
   * Ein Feld dort machte `dev-persist.ts` rot — und die Datei liegt ausserhalb der Zielpfade
   * dieses Auftrags.
   *
   * EHRLICH GESAGT, WAS DAS HEISST: im Dev-Journal-Betrieb überlebt eine Gesamtanweisung den
   * Neustart NICHT. Im Postgres-Betrieb tut sie es — dort hängt hier `PgAnweisungRepo`
   * (s. `buildPgServices`), und das ist der Betrieb, um den es geht.
   */
  anweisungen: AnweisungRepo;
  /**
   * JOB 3510: die EINE instanzweite Markenwahl (Demo-Firmen-CI) — Web, Word/Klara und das
   * Chrome-Panel lesen sie über `GET /api/branding`.
   *
   * Sie steht als eigenes Feld neben `lesevarianten` und ausdrücklich NICHT in `AppRepos`:
   * `AppRepos` ist der Satz, den die Dev-Persistenz journalierend umhüllt (`dev-persist.ts`,
   * `MUTATING_METHODS` ist ein vollständiger Record über `keyof AppRepos`), und `dev-persist.ts`
   * liegt ausserhalb der Zielpfade dieses Auftrags.
   *
   * JOB 3578: Hinter diesem Feld steht im POSTGRES-BETRIEB die haltbare Ablage
   * (`PgBrandingSettingsRepo`, eingehängt in `buildPgServices`) — die Markenwahl überlebt damit
   * Neustart und Deploy. Ohne Datenbank (Tests, Dev-Betrieb) bleibt der Rückfall auf die
   * In-Memory-Ablage, genau wie bei `lesevarianten` und `klaraSessions`.
   */
  produktwissen: ProduktwissenRepo;
  brandingSettings: BrandingSettingsRepo;
  /**
   * Firmenwörterbuch: die Fassungen des Begriffskatalogs (`firmenwoerterbuch.ts`). Aus demselben
   * Grund wie `brandingSettings` NICHT in `AppRepos`; im Postgres-Betrieb haltbar
   * (`PgBegriffeRepo`, eingehängt in `buildPgServices`), sonst die In-Memory-Ablage.
   */
  begriffe: BegriffeRepo;
  /**
   * produkt:20261007:spaces — die Fassungen der Spaces (`spaces.ts`). Wie `begriffe` NICHT in
   * `AppRepos`; im Postgres-Betrieb haltbar (`PgSpacesRepo`), sonst die In-Memory-Ablage.
   */
  spaces: SpacesRepo;
  /**
   * produkt:20261007:interner-chat — Gespräche und Nachrichten (`chat.ts`). Wie `spaces` NICHT in
   * `AppRepos`; im Postgres-Betrieb haltbar (`PgChatRepo`), sonst die In-Memory-Ablage.
   */
  chat: ChatRepo;
  /**
   * produkt:20261007:artikel-gemeinsam — die gemeinsamen Entwürfe der Artikel
   * (`gemeinsamer-entwurf.ts`). Wie `chat` NICHT in `AppRepos`; im Postgres-Betrieb haltbar
   * (`PgGemeinsamerEntwurfRepo`), sonst die In-Memory-Ablage.
   */
  gemeinsameEntwuerfe: GemeinsamerEntwurfRepo;
  /**
   * produkt:20261009:admin-teams — die Fassungen der Teams (`teams.ts`). `spaces` liest sie mit
   * (`TeamAufloesendeSpaces`): Teammitglieder gebundener Spaces sind dort abgeleitete Mitglieder.
   */
  teams: TeamsRepo;
  teamassistenten: TeamassistentDienst;
  teamworkflows: TeamworkflowDienst;
  workflowLaeufe: TeamworkflowLaufDienst;
  workflowWissen: TeamworkflowWissen;
  /**
   * produkt:20261007:templates-default — die Fassungen der Vorlagen, Standards, Space-Vorgaben,
   * Nutzung und Begriffe (`vorlagen.ts`). Im Postgres-Betrieb haltbar (`PgVorlagenAblage`).
   */
  vorlagen: VorlagenAblage;
  /**
   * produkt:20261007:ownership-uebergabe (Nacharbeit 4) — die Nachfolge für neue Beiträge eines
   * befristeten Kontos (`verantwortung-nachfolge.ts`). Im Postgres-Betrieb haltbar.
   */
  verantwortungNachfolge: NachfolgeRepo;
  /**
   * PMO-FEA-0003: die freiwilligen Fotos der Live-Wand (`livewall-fotos.ts`). Aus demselben Grund
   * wie `brandingSettings` NICHT in `AppRepos`; im Postgres-Betrieb haltbar (`PgLiveWallFotoRepo`,
   * eingehängt in `buildPgServices`), sonst die In-Memory-Ablage. Geht sie beim Neustart des
   * Dev-Betriebs verloren, verschwindet ein Foto — die sichere Richtung, kein ungefragtes Zeigen.
   */
  livewallFotos: LiveWallFotoRepo;
  /**
   * R-1034 / FR-I18N-02: die im Betrieb gepflegten Oberflächentexte und zusätzlich angelegten
   * Sprachen (`uebersetzungen.ts`). Aus demselben Grund wie `brandingSettings` NICHT in `AppRepos`;
   * im Postgres-Betrieb haltbar (`PgUebersetzungRepo`), sonst die In-Memory-Ablage.
   */
  uebersetzungen: UebersetzungRepo;
  /**
   * R-0466: das Interaktionsgedächtnis (`interaktionsgedaechtnis.ts`) — frühere Fragen, Antworten
   * und Vorlieben je Konto. Aus demselben Grund wie `livewallFotos` NICHT in `AppRepos`; im
   * Postgres-Betrieb haltbar (`PgGedaechtnisRepo`), sonst die In-Memory-Ablage. Geht sie beim
   * Neustart des Dev-Betriebs verloren, ist das die Richtung des Löschens, nicht des Offenlegens.
   */
  gedaechtnis: GedaechtnisRepo;
  /** R-0468: dieselbe Verhaltensquelle für jeden Modell-Provider und die Admin-Wege. */
  verhalten: VerhaltensDienst;
  /**
   * R-1656: der Co-Reading-Zähler (`wissensempfehlung.ts`) — je Paar nur eine Zahl, ohne
   * Kontokennung. Aus demselben Grund wie `gedaechtnis` NICHT in `AppRepos`; im Postgres-Betrieb
   * haltbar (`PgMitgelesenRepo`), sonst die In-Memory-Ablage.
   */
  mitgelesen: MitgelesenRepo;
  /**
   * produkt:20261008:klara-basis: die persönlichen Klara-Gespräche (`klara-gespraech.ts`) je Konto.
   * Aus demselben Grund wie `gedaechtnis` NICHT in `AppRepos`; im Postgres-Betrieb haltbar
   * (`PgKlaraGespraechRepo`), sonst die In-Memory-Ablage.
   */
  klaraGespraeche: KlaraGespraechRepo;
  vormachenRoutinen: RoutinenRepo;
  sitzungsablage?: SessionRepo;
  /**
   * produkt:20261010:klara-eigener-kalender (AW-16): die internen Kalendereinträge und die Sichtwahl
   * je Konto (`eigener-kalender.ts`). Wie `klaraGespraeche` NICHT in `AppRepos`; im Postgres-Betrieb
   * haltbar (`PgEigenerKalenderRepo`), sonst die In-Memory-Ablage.
   */
  eigenerKalender: EigenerKalenderRepo;
  klaraFristen: KlaraFristenRepo;
  /**
   * AW-16 (Ben nacharbeit-2): der maßgebliche Ausführungsnachweis für Auftrag, Lauf, Ergebnis und
   * Serie und der Zugang zum vorhandenen Kalender. Ohne Angabe schließt `buildApp` seit Klara 11
   * beide an: den Ausführungsnachweis an DIESELBE Erinnerungssteuerung (`erinnerungsAusfuehrung`)
   * und den vorhandenen Kalender an die Kalenderanbindung (`vorhandenerKalenderAus`). Gesetzte
   * Felder ersetzen diese Anschlüsse (Tests); explizites `null` trennt den Ausführungsanschluss.
   */
  kalenderAusfuehrung?: AusfuehrungsNachweis | null;
  vorhandenerKalender?: VorhandenerKalender;
  /**
   * AW-16 (Ben nacharbeit-7): die Aufgabenablage für die reine Auftragsverknüpfung `task_id`. Ohne
   * Angabe nimmt `buildApp` die gelieferten persönlichen Aufgaben (`produkt:20261008:klara-aufgaben`)
   * über ihren berechtigten Leseweg: `aufgabenNachweisAus(KlaraAufgabeDienst)` auf `klaraAufgaben`.
   * Sie ersetzt `kalenderAusfuehrung` nicht: Lauf und Serie bleiben ohne ihn gesperrt.
   */
  kalenderAufgaben?: AufgabenNachweis;
  /**
   * produkt:20261007:klara-notizen-aufgaben (Klara 06): die privaten Notizen (`klara-notiz.ts`) je
   * Konto. Aus demselben Grund wie `klaraGespraeche` NICHT in `AppRepos` und nicht im
   * Wissensbestand; im Postgres-Betrieb haltbar (`PgKlaraNotizRepo`), sonst im Speicher.
   */
  klaraNotizen: KlaraNotizRepo;
  klaraNotizenRoh?: KlaraNotizRepo;
  /**
   * produkt:20261008:klara-aufgaben (Klara 07): die persönlichen Aufgaben (`klara-aufgabe.ts`) je
   * Konto. Aus demselben Grund wie `klaraNotizen` NICHT in `AppRepos` und in keiner gemeinsamen
   * Aufgabenquelle; im Postgres-Betrieb haltbar (`PgKlaraAufgabeRepo`), sonst im Speicher.
   */
  klaraAufgaben: KlaraAufgabeRepo;
  /**
   * produkt:20261007:klara-erinnerungen-kalender (Klara 10): Erinnerungen, Läufe und zugestellte
   * Meldungen (`klara-erinnerung.ts`) je Konto. Aus demselben Grund wie `klaraAufgaben` NICHT in
   * `AppRepos`; im Postgres-Betrieb haltbar (`pgErinnerungAblage`), sonst im Speicher.
   */
  klaraErinnerungen: KlaraErinnerungAblage;
  /**
   * produkt:20261008:klara-kalender (Klara 11): Kalenderanbindungen und Zuordnungen samt
   * Anbieterfassung, Sperrmarke und offener Entscheidung je Konto; im Postgres-Betrieb haltbar
   * (`PgKalenderZuordnungRepo`), sonst im Speicher.
   */
  klaraKalender: KalenderZuordnungRepo;
  /**
   * produkt:20261010:assistenz-name-avatar: das persönliche Assistenzprofil (`assistenz-profil.ts`)
   * je Konto. Aus demselben Grund wie `gedaechtnis` NICHT in `AppRepos`; im Postgres-Betrieb haltbar
   * (`PgAssistenzProfilRepo`), sonst die In-Memory-Ablage.
   */
  assistenzProfile: AssistenzProfilRepo;
  /**
   * produkt:20261013:produktbudget-anwender-admin: Einstellungen, Buchungen und Provenienz der
   * Produktbudgets (`produktbudget.ts`) — im Postgres-Betrieb haltbar (`PgProduktbudgetRepo`).
   */
  produktbudget: ProduktbudgetRepo;
  /**
   * R-0470: der dauerhafte Vektorspeicher des Textprüfungs-Vorfilters (`PgEmbeddingStore`), gesetzt
   * von `buildPgServices`. Fehlt er (Speicherbetrieb), legt `buildApp` den In-Memory-Speicher an —
   * dann ohne Neustartzusage, und genau so benannt.
   */
  vektorSpeicher?: EmbeddingStore;
  /**
   * R-0134 / R-1005: der Betreiberschalter des Confluence-Imports — über die Oberfläche umlegbar,
   * von jeder Confluence-Importroute je Anfrage durchgesetzt. Aus demselben Grund wie
   * `brandingSettings` NICHT in `AppRepos`; im Postgres-Betrieb haltbar (`buildPgServices`).
   */
  confluenceImportSchalter: ConfluenceImportSchalterRepo;
  /**
   * WIKI-BEARBEITUNGSRESERVIERUNG: die laufenden Bearbeitungshinweise („hier bearbeitet gerade
   * jemand"). Neben `kanten` und ausdrücklich NICHT in `AppRepos`, aus demselben Grund wie dort
   * (`MUTATING_METHODS` in `dev-persist.ts` ist ein vollständiger Record über `keyof AppRepos`) —
   * und hier ohne Preis: der Hinweis ist flüchtig, ein Verlust beim Neustart des Dev-Betriebs ist
   * erlaubt. Im Postgres-Betrieb hängt `PgBearbeitungsRepo` daran, damit mehrere App-Prozesse
   * denselben Hinweis an derselben Datenbankuhr sehen.
   */
  bearbeitungen: BearbeitungsRepo;
  /**
   * produkt:20261007:office-artikel-editor: Editor-Sitzungen und gesicherte Konfliktstände von
   * Office im Artikel. Aus demselben Grund wie `bearbeitungen` NICHT in `AppRepos`. Im Postgres-
   * Betrieb `PgOfficeAblage`, damit ein als „gesichert" angezeigter Stand einen Neustart überlebt.
   */
  officeAblage: OfficeAblage;
  /**
   * BPA-16 (produkt:20261011:assistenz-meeting-dokumentbezug): Meetingbezüge — verbundene
   * Präsentationsfassungen, Mitschriften, Rückmeldungen und Änderungsobjekte. Aus demselben Grund
   * wie `bearbeitungen` NICHT in `AppRepos`. Im Postgres-Betrieb `PgMeetingBezugAblage`; ohne
   * Datenbank die Speicherfassung, die einen Neustart nicht überlebt.
   */
  meetingBezuege: MeetingBezugAblage;
  /**
   * PP-02 (produkt:20261015:klara-powerpoint-datenherkunft): Datenpunkte mit Herkunft, Prüfungen und
   * Bindung an Folien. Aus demselben Grund wie `bearbeitungen` NICHT in `AppRepos`. Im Postgres-
   * Betrieb `PgDatenpunktAblage`; ohne Datenbank die Speicherfassung, die keinen Neustart übersteht.
   */
  datenpunkte: DatenpunktAblage;
  /**
   * Kenntnisnahme einer gültigen Fassung: Anforderungen und Bestätigungen. Aus demselben Grund wie
   * `bearbeitungen` NICHT in `AppRepos`. Im Postgres-Betrieb `PgKenntnisnahmeRepo`; ohne Datenbank
   * die Speicherfassung, die im Desktop-Journal-Betrieb Schreibvorgänge ablehnt, statt sie beim
   * Neustart zu verlieren.
   */
  kenntnisnahmen: KenntnisnahmeRepo;
  /** Die Uhr des Kenntnisnahmedienstes (Millisekunden) — in Tests stellbar für Frist und Erinnerung. */
  kenntnisnahmeUhr: () => number;
  /**
   * produkt:20261007:veroeffentlichungsoptionen — die Zustellungen je Empfänger (der angekündigte
   * Kreis einer Veröffentlichung). Bauform wie `kenntnisnahmen`: Postgres im Betrieb, sonst die
   * Speicherfassung, die im Desktop-Journal-Betrieb das Anlegen ablehnt.
   */
  veroeffentlichungsZustellungen: VeroeffentlichungsZustellungRepo;
  /**
   * ADMIN-12 — Fassungen der Kommunikationsregeln, persönliche Abwahlen und der Zustellstatus je
   * Veröffentlichung, Empfänger und Kanal. Bauform wie `veroeffentlichungsZustellungen`.
   */
  kommunikation: KommunikationRepo;
  /**
   * Betroffenenrechte (R-0661): die Löschanträge der Mitarbeiter. Aus demselben Grund wie
   * `kenntnisnahmen` NICHT in `AppRepos`. Im Postgres-Betrieb `PgLoeschantragRepo`; ohne Datenbank
   * die Speicherfassung, die im Desktop-Journal-Betrieb Schreibvorgänge ablehnt.
   */
  loeschantraege: LoeschantragRepo;
  /** Die Uhr der Betroffenenrechte (Millisekunden) — in Tests stellbar für Frist und Überfälligkeit. */
  datenschutzUhr: () => number;
  /**
   * ADMIN-15: Fassungen des Unternehmensprofils, Fassungen der internen Richtlinien und das
   * Handlungsprotokoll. Aus demselben Grund wie `kenntnisnahmen` NICHT in `AppRepos`. Im
   * Postgres-Betrieb `PgUnternehmenRepo`; ohne Datenbank die Speicherfassung, die im
   * Desktop-Journal-Betrieb Schreibvorgänge ablehnt, statt sie beim Neustart zu verlieren.
   */
  unternehmen: UnternehmenRepo;
  /**
   * aufnahme:20260922:gesamt-lernwege — Fragensatzversionen und Versuche der Verständnisfragen.
   * Bauform wie `kenntnisnahmen`: Postgres im Betrieb, sonst die Speicherfassung, die im
   * Desktop-Journal-Betrieb Schreibvorgänge ablehnt, statt Ergebnisse beim Neustart zu verlieren.
   */
  verstaendnisfragen: VerstaendnisfragenRepo;
  /**
   * Aufnahme gesamt-bestandsreset (Nacharbeit 2): der administrative Bestandsreset (Folgenvorschau
   * und Ausführung über `fuehreBestandsresetAus`). NUR im Postgres-Betrieb gesetzt. Ohne Datenbank
   * fehlt er absichtlich: ein Reset, der nur den Speicher leerte, wäre im Desktop-Journal beim
   * nächsten Neustart wieder da — die Route sagt dann ehrlich „nicht verfügbar".
   */
  bestandsreset?: BestandsresetDienst;
  /**
   * JOB 3363: die Ablage der Import-Kandidaten — DIESELBE Instanz, die `LibraryService` bekommt.
   * Sie steht hier, weil die Lesevarianten-Routen einen einzelnen Kandidaten nachschlagen müssen
   * (die Prüfkarte fragt über die Kandidaten-Kennung), `LibraryService` seine Ablage aber privat
   * hält und nur die ganze Warteschlange herausgibt. Eine zweite Instanz wäre ein zweiter
   * Wahrheitsort über denselben Kandidaten; ein Umweg über `listImportCandidates()` wäre ein
   * Vollscan je Karte.
   */
  candidates: CandidateRepo;
  /**
   * JOB 3110 (M2b): DER FORMULIERER DES ZURUFS — dasselbe gecappte Cloud-Modell wie der Reasoner.
   *
   * Es steht hier und nicht als zweiter Fabrikaufruf in der Registrierung, weil es genau EINEN Ort
   * geben muss, an dem für die Cloud `rejectsConfidential: true` gesetzt wird (s. den Kommentar an
   * `createCappedCloudClientFromEnv` unten): zwei Fabriken wären zwei Egress-Regeln, und die zweite
   * ist die, die eines Tages vergessen wird. `undefined`, wenn kein Cloud-Schlüssel verdrahtet ist
   * — dann antwortet der Memo-Weg ehrlich 503 `NO_FORMULIERER` statt mit erfundenem Text.
   */
  zurufModell: ZurufModell | undefined;
  audit: AuditService;
  capture: CaptureService;
  ask: AskService;
  // W3-C (JOB 541 D3): der Belegspeicher der Antworten. Er steht hier und nicht nur als Dep des
  // AskService, weil der Erklaer-Lesepfad ihn ebenfalls braucht — und beide MUESSEN denselben
  // benutzen: zwei Zugaenge waeren zwei Bestaende ueber denselben Beleg.
  answerSnapshots: AnswerSnapshotRepo;
  validation: ValidationService;
  conflicts: ConflictService;
  // Aufnahme 20260922 · Paarpflichten-dauerhaft (G2): der Pflichtendienst und seine
  // Hintergrundausführung (fassungsgebundener Prüfer über den Reasoner). Die Ausführung erstellt
  // buildApp — wie `aiCheckWorker`; ein vorab gesetzter Wert hat Vorrang.
  paarpflichten: PaarpflichtService;
  paarpflichtAusfuehrung?: PaarpflichtAusfuehrung;
  // produkt:20261011:assistenz-skills-werkzeuge: die Fähigkeitsausführung. Erstellt von buildApp;
  // `server.ts` nimmt wartende und unterbrochene Aufträge nach dem Start wieder auf.
  faehigkeiten?: FaehigkeitsAusfuehrung;
  // Berater-Konzept Duplikate 04.07. (Stufe D3): Überschneidungs-/Duplikat-Erkennung (eigene Entität).
  overlaps: OverlapService;
  // Pedi 04.07.: einstellbare Anzeige-Schwelle der Duplikat-Erkennung (Admin) — schmale Repo-Schnittstelle.
  overlapSettings: OverlapSettingsRepo;
  library: LibraryService;
  output: OutputService;
  // gesamt-dokumenterzeugung (R-0337, Nacharbeit 7): der Leseweg zum Validierungsnachweis für den
  // Zuruf (KI-Entwurf) — dieselbe Auditablage wie beim `OutputService`. Optional: fehlt er, nennt
  // der Entwurf das Prüfdatum „nicht belegt".
  auditLeser?: AuditLeser;
  // produkt:wettbewerb:20261003:lernplattform: SCORM-1.2-Übergabe an eine Lernplattform.
  lmsExport: LmsExportService;
  management: ManagementService;
  // SCRUM-118: optionaler externer Such-Proxy (undefined, wenn EXTERNAL_SEARCH=off).
  externalSearch: ExternalSearchService | undefined;
  lifecycle: LifecycleService;
  // R-0554 / R-2128: Wissensübergabe beim Ausscheiden (Vorschau + Ausführung + Protokoll).
  wissensuebergabe: Wissensuebergabe;
  i18n: I18nService;
  objects: ObjectStore;
  // R-1349: Hier stand `objectReferences`, die Quellen der Referenzprüfung aus mega20 Block C. Kein
  // Produktweg fragte sie ab; den Waisenlauf trägt `datenintegritaet.ts::ermittleWaisen` (Betreiber-
  // werkzeug `tools/datenintegritaet.ts`) als Obermenge derselben Fundorte. Feld und Verdrahtung
  // sind entfernt.
  media: MediaAnalysisService;
  // SCRUM-165: read-only Einsicht in das ModelRun-Protokoll.
  modelRuns: ModelRunService;
  // W2-A/148: die Laufablage des Imports. Sie steht hier als Ablage — wie `klaraSessions` — weil
  // die Import-Routen sie direkt lesen.
  // JOB-924 D6: Fuer die ZUGANGS-Auskunft gilt das nicht mehr. Der Satz „einen Dienst darum gibt es
  // (noch) nicht, und einen zu erfinden, nur damit die Form stimmt, waere eine Schicht ohne
  // Aufgabe" stand hier zu Recht, solange jene Route drei lokale Tatsachen zusammensetzte. Mit dem
  // letzten erfolgreichen Lauf als vierter hat die Schicht eine Aufgabe: die Auswahlregel von der
  // Route fernhalten. `ImportAccessService` bekommt diese Ablage; die Route bekommt nur ihn.
  importRuns: ImportRunRepo;
  externalSources: ExternalSourceRepo;
  // R-0162 (Runde 3): das dauerhafte Quellabgleichsergebnis je Lauf (`quellabgleich-ablage.ts`).
  // Eine eigene Ablage neben der eingefrorenen Laufablage (FREEZE-144).
  quellabgleich: QuellabgleichRepo;
  wordSources: WordSourceRepo;
  // R-0169 (Nacharbeit 5): die interne Dokumentakte — Word-Weg und JSON ohne externalId.
  dokumente: DokumentaktenService;
  mailer: Mailer;
  // R-0679 / FR-VAL-07: Geräte-Push. `push` fehlt ohne VAPID-Konfiguration (dann nur E-Mail);
  // die Abos werden trotzdem geführt, damit ein später konfigurierter Betrieb sie vorfindet.
  push?: PushSender;
  pushAbos: PushAboRepo;
  // Audit-P3 (SCRUM-397): Gelesen-Status der Glocke (öffentliche Modul-Schnittstelle).
  notificationSeen: NotificationSeenRepo;
  // SCRUM-414: Admin-Regler „externe Wissensabfrage" (persistiert) — direkt als schmale
  // Modul-Schnittstelle, wie notificationSeen.
  externalKnowledge: ExternalKnowledgePolicyRepo;
  // SCRUM-421: einstellbare Upload-Grenzen (persistiert), direkt für die KO-Routen.
  uploadLimits: UploadLimitsRepo;
  // R-0773: erfolglose Suchen je Person (nur die eigene Liste ist lesbar).
  nulltreffer: NulltrefferRepo;
  // WP-D11: PPTX-Folien-Konverter (injizierbar — Tests nutzen einen Fake, keine soffice-Pflicht).
  slideConverter: SlideConverter;
  // WP-SUBMIT-ASYNC (Pedis R3): In-Process-Worker der Hintergrund-KI-Prüfung. Von buildApp
  // erstellt (braucht den dort gebauten semanticPrefilter); Tests können VOR buildApp einen
  // eigenen (Spy-)Worker setzen — wie beim slideConverter.
  aiCheckWorker?: AiCheckWorker;
  // JOB 2706 D1 (Review R2-30): die Traegersuche eines Anhangs AN DER DATENQUELLE. Gesetzt, wenn
  // das KO-Repo sie kann (Postgres: `PgKoRepo.listAnhangTraeger`); fehlt sie, liest der Anhang-
  // Lesepfad wie bisher den ganzen Bestand ueber `ko.list()`. Liefert den ROHEN Bestand inklusive
  // Papierkorb — der Aufrufer trimmt wie `KoService.list`.
  anhangTraeger?: (objectId: string) => Promise<KnowledgeObject[]>;
  // Dieselbe Suche fuer mehrere Kennungen in EINER Abfrage (Kandidaten-Speicher).
  anhangTraegerFuer?: (objectIds: readonly string[]) => Promise<KnowledgeObject[]>;
  // Der Schreibstand des Bestands aus der ABLAGE (Pg: Zeile `ko_schreibstand`; Speicher: geteiltes
  // Objekt) — damit zwei App-Prozesse ueber einer Datenbank denselben Stand sehen.
  anhangStand?: () => Promise<string>;
}

// Alle Repositories der App. Sie sind der einzige Unterschied zwischen In-Memory und
// Postgres — die Service-Verdrahtung darüber ist identisch.
// SCRUM-387: exportiert, damit die Dev-Persistenz (dev-persist.ts) dieselben Repos
// über ihre öffentlichen Interfaces journalieren kann — kein Griff in Modul-Interna.
export interface AppRepos {
  auditRepo: AuditRepo;
  koRepo: KoRepo;
  kantenRepo: KantenRepo;
  koVersions: KoVersionRepo;
  // aufnahme:20260922:gesamt-wissen-frische (R-1636/R-0248): der festgehaltene Lernverlauf der
  // Halbwertszeiten. Optional: fehlt er, hält der KoService ihn im Speicher.
  halbwertszeitVerlauf?: HalbwertszeitVerlaufRepo;
  evidence: EvidenceRepo;
  users: UserRepo;
  sessions: SessionRepo;
  resetTokens: PasswordResetRepo;
  // R-0562: der eigene zweite Faktor (TOTP) je Konto.
  secondFactors: SecondFactorRepo;
  drafts: DraftRepo;
  gaps: GapRepo;
  ratings: RatingRepo;
  assignments: AssignmentRepo;
  conflictsRepo: ConflictRepo;
  // Aufnahme 20260922 · Prüfung-Gedächtnis (R-1103/R-1105): gemerkte Textstände je Paar.
  conflictMemory: ConflictMemoryRepo;
  // Aufnahme 20260922 · Paarpflichten-dauerhaft (G2): Laufköpfe und Aussage-Paarpflichten.
  paarpflichten: PaarpflichtRepo;
  // Berater-Konzept Duplikate 04.07. (Stufe D3b): Persistenz der Überschneidungs-Einträge.
  overlapRepo: OverlapRepo;
  // Pedi 04.07.: persistierte Anzeige-Schwelle der Duplikat-Erkennung (Admin-Einstellung).
  overlapSettings: OverlapSettingsRepo;
  // R-0751 / R-1639 / R-2183 (Nacharbeit 3): Bereichsprofile und Ruhestandshorizonte.
  managementProfiles: ManagementProfileRepo;
  lifecycleRepo: LifecycleRepo;
  objects: ObjectRepo;
  candidates: CandidateRepo;
  // W2-A/148 (KW-S4-26 §133): die Laufdomaene des Imports. Ohne sie in der Wurzel konnte kein
  // Lauf angelegt werden — die Tabelle wurde migriert und blieb leer.
  importRuns: ImportRunRepo;
  externalSources: ExternalSourceRepo;
  quellabgleich: QuellabgleichRepo;
  wordSources: WordSourceRepo;
  // R-0169 (Nacharbeit 5): die Fassungen der internen Dokumentakte (eigene Tabelle).
  dokumente: DokumentaktenRepo;
  modelRuns: ModelRunRepo;
  // Audit-P3 (SCRUM-397): pro Nutzer bewusst als gesehen markierte Benachrichtigungs-IDs.
  notificationSeen: NotificationSeenRepo;
  // R-0679: die Geräteabos für Push (je Endpunkt ein Eintrag, der angemeldeten Person zugeordnet).
  pushAbos: PushAboRepo;
  // SCRUM-386: kundeneigene KI-Assist-Presets (Admin pflegt; Palette zeigt sie allen Rollen).
  assistPresets: AssistPresetRepo;
  // SCRUM-525 P.5 (WP6): persistente KI-Zuordnung (Policy) — überlebt Neustart/Deploy.
  reasonerPolicy: ReasonerPolicyRepo;
  // SCRUM-395: Standard-Prüferanzahl (Admin-Einstellung, gilt für neue Einreichungen).
  validationSettings: ValidationSettingsRepo;
  // SCRUM-414: Admin-Regler „externe Wissensabfrage" (4 Stufen, persistiert).
  externalKnowledge: ExternalKnowledgePolicyRepo;
  // SCRUM-421: einstellbare Upload-Grenzen (persistiert).
  uploadLimits: UploadLimitsRepo;
  // R-0773: erfolglose Suchen je Person (Tabelle `ask_nulltreffer` in ASK_SCHEMA).
  nulltreffer: NulltrefferRepo;
  /**
   * W1 Weg A: der Answer-Beleg-Schreibweg — und zwar HIER, nicht mehr als Option.
   *
   * Bis Auftrag 143 stand er als optionaler Parameter an `assembleServices`, mit dem ehrlich
   * benannten Preis, dass der Beleg NICHT durch das Dev-Journal lief: nach einem Replay fehlten
   * die Snapshots des Journallaufs. Pedis Entscheidung ist Weg A — die Zusage wird journalisiert
   * und muss Neustarts überleben. Genau dafür gehört das Repo in `AppRepos`: dieser Satz Repos
   * ist es, den `dev-persist.ts` journalierend umhüllt und beim Start aus dem Journal
   * wiederherstellt. Der zugehörige Eintrag steht in `MUTATING_METHODS`
   * (`createRecord`, `appendSnapshot`) — der Wächter in `tests/app/dev-persist.test.ts` erzwingt,
   * dass beide Mengen deckungsgleich bleiben.
   */
  answerSnapshots: AnswerSnapshotRepo;
}

// Verdrahtet aus den Repos die vollständige Service-Landschaft. Ein gemeinsames
// Audit-Log und ein KO-Repository für alle Module, die auf denselben Bestand wirken.
// SCRUM-387: exportiert für die Dev-Persistenz (identische Verdrahtung über journalierte Repos).
// ================================================================================================
// JOB 3934 RUNDE 3 — DIE ABWEISUNG EINER GESPERRTEN BELEGSTELLE, an EINER Stelle gebaut.
// ================================================================================================
//
// SIE ENTSTEHT HIER UND NICHT IN `capture`, und das ist kein Stilentscheid: der Name dieser
// Abweisung ist `EXTERNAL_ATTACH_BLOCKED` und gehört der Quellensperre — `add-source` antwortet
// wörtlich damit (routes/ko-routes.ts:2056-2064). In `CaptureErrorCode`
// (capture/src/types.ts:214-239) steht er nicht. Ihn dort zu ERFINDEN hiesse, demselben Versäumnis
// einen zweiten Namen zu geben, je nachdem, durch welche Tür man kommt — genau der Fehler, den
// JOB 3618 (Q3 c) für die Vertraulichkeitsstufe abgeschafft hat. Also trägt die Abweisung DENSELBEN
// Namen wie an der Route, und sie entsteht dort, wo dieser Name schon zu Hause ist.
//
// `sendError` (app/src/http.ts:129-159) reicht jeden Code aus `/^[A-Z_]+$/` samt Meldung nach
// aussen und wählt den Status aus `STATUS_BY_CODE[code] ?? 400`.
//
// DAMIT IST HIER EIN REST OFFEN, und er wird nicht verschwiegen: `EXTERNAL_ATTACH_BLOCKED` steht
// NICHT in `STATUS_BY_CODE`, weil `add-source` seinen 403 selbst setzt (`reply.code(403)`). Der
// Promote antwortet deshalb mit demselben Namen und derselben Meldung, aber mit **400** statt 403.
// Die Sperre GREIFT (kein Wissensobjekt, der Entwurf bleibt) — nur der Status ist noch nicht
// derselbe. Der fehlende Eintrag ist eine Zeile in `services/app/src/http.ts`
// (`EXTERNAL_ATTACH_BLOCKED: 403,`), und diese Datei steht nicht in den Zielpfaden dieses Auftrags;
// sie ist in der Rückgabe unter ABWEICHUNGEN benannt.
//
// DIE ZWEI MELDUNGEN sind WÖRTLICH die der Route (ko-routes.ts:2058-2063). Dass sie hier ein
// zweites Mal im Quelltext stehen, ist ein benannter Mangel und keine Absicht: sie gehörten in eine
// gemeinsame Quelle neben `decideExternalAttach`. Das Herausziehen berührt `ko-routes.ts` und
// `external-search`, beide ausserhalb der Zielpfade — steht als REST in der Rückgabe.
function quellensperre(
  stufe: string,
  grund: "public-source" | "unanchored-source" | undefined,
): Error {
  return Object.assign(
    new Error(
      grund === "public-source"
        ? "Auf der eingestellten Stufe darf keine Quelle mit öffentlicher Web-Adresse an ein Wissensobjekt angehängt werden — Suchen bleibt erlaubt, Anhängen nicht. Ein Administrator kann die Stufe unter Verwaltung → Externes Wissen ändern."
        : "Auf der eingestellten Stufe darf nur eine Quelle angehängt werden, die nachweislich aus dem eigenen Haus stammt: eine Belegstelle aus einem an diesem Wissensobjekt hinterlegten Dokument oder eine Adresse aus dem konfigurierten internen Netz. Eine Quelle ohne Adresse lässt sich nicht von einem externen Treffer unterscheiden, dem die Adresse fehlt. Ein Administrator kann die Stufe unter Verwaltung → Externes Wissen ändern.",
    ),
    { code: "EXTERNAL_ATTACH_BLOCKED", stage: stufe, reason: grund },
  );
}

// ================================================================================================
// JOB 3934 RUNDE 4 — EINE FREMDE OBJEKTKENNUNG IST KEIN BERECHTIGUNGSNACHWEIS.
// ================================================================================================
//
// DER BEFUND, GEMESSEN (BEN, Urteil zu Runde 3, Cloud-Lauf `5fe381495c62762c947b56b7`). Runde 3
// setzte `anchoredToOwnAttachment` auf die blosse EXISTENZ des Objekts: `capture` rechnete
// `anker.checked && quelle.objectId !== undefined`, und die Existenzprüfung dahinter war
// `objects.metadata(id) !== undefined` — eine Frage, die NICHT nach dem Eigentümer fragt. Ein
// Angreifer, der die Kennung eines fremden Originals kennt, schrieb sie in die `pendingSources`
// SEINES Entwurfs und hob damit die Quellensperre auf: dasselbe Original lieferte ihm auf
// `GET /api/objects/:id` ein 404 und auf `add-source` ein 403, der Promote aber antwortete 201.
// Die Verlustprüfung aus mega20 („hängt der Anker noch?") wurde so zum Berechtigungsbeleg
// umgedeutet, der sie nie war.
//
// DIE REGEL IST NICHT NEU ERFUNDEN, sondern die des Hauses, wörtlich aus `sichtbarkeit.ts:600`:
// WER EIN OBJEKT HOCHLÄDT, BESTIMMT, WO ES HÄNGT — eine Zuordnung zählt nur, wenn ihr URHEBER der
// Hochladende ist. Der Nachweis ist `ObjectRef.lifecycle.owner`; er kommt serverseitig aus der
// Anmeldung (`object-routes.ts` POST, `owner: user.id`) und NIE aus einem Body. Und die
// Gegenseite — „die Menschen, denen der Entwurf gehört" — ist dieselbe Paarung, die
// `sichtbarkeit.ts:609` dafür führt: `Draft.originalAuthor` / `lastEditor`. Zwei Auffassungen
// davon, wem ein Entwurf gehört, wären eine zu viel.
//
// IM ZWEIFEL KEIN ANKER, und der Zweifel hat drei Gestalten, die hier alle dasselbe Nein ergeben:
//   · die Belegstelle beruft sich auf kein Original            → nichts zu binden,
//   · das Original ist nicht (mehr) da oder wurde nicht geprüft → nichts Belegtes zu binden,
//   · das Original trägt KEINEN Hochladenden (Altbestand ohne `lifecycle`, object-store/src/
//     types.ts:86-88 ordnet ausdrücklich an, das Fehlen maximal konservativ zu behandeln)
//                                                              → niemand, der es binden dürfte.
// Diese Richtung ist Absicht: ein falsch positiver Anker ÖFFNET (er hebt die Sperre auf), ein
// falsch negativer kostet nur eine Abweisung auf einer restriktiven Stufe.
//
// WAS DAMIT BELEGT IST, ehrlich und nicht mehr: dass das gebundene Original von einem Menschen
// hochgeladen wurde, dem dieser Entwurf gehört. NICHT belegt ist, dass der Auszug wirklich aus
// diesem Dokument stammt — dieselbe benannte Grenze, die `decideExternalAttach`
// (external-search/src/attach-policy.ts:188-195) für den `add-source`-Weg schon offen ausweist.
function ankerGehoertDemEntwurf(
  hochladender: string | undefined,
  entwurf: { originalAuthor: string; lastEditor: string },
): boolean {
  if (!hochladender) {
    return false;
  }
  return hochladender === entwurf.originalAuthor || hochladender === entwurf.lastEditor;
}

// ==================================================================================================
// JOB 4156 · DIE FLÜCHTIGE ANWEISUNGSABLAGE — UND WARUM SIE AUSGERECHNET HIER STEHT.
// ==================================================================================================
//
// JEDE ROUTENGRUPPE DIESER APP WIRD UNBEDINGT REGISTRIERT, und das ist keine Stilfrage: die
// Rollenabnahme misst JEDE registrierte Tür gegen die Tabelle
// (`tests/beta-rollenabnahme/jede-registrierte-route-ist-abgenommen.test.ts`), und ihre Bühne baut
// die App über `assembleServices(inMemoryRepos())` — ohne Datenbank. Eine Gruppe, die nur mit
// Postgres entstünde, wäre dort „nicht-registriert" und damit gar nicht abnehmbar; sie müsste als
// Prüfschuld geführt werden, und „in der App erreichbar" bliebe unbelegt. Genau das ist der
// Zustand, den dieser Auftrag beendet.
//
// `services/knowledge-object/src/gesamtanweisung-types.ts:350` SAGT AUSDRÜCKLICH DAS GEGENTEIL:
// „Das In-Memory-Gegenstück lebt AUSSCHLIESSLICH im Testordner. Ein Testdouble im Produktmodul wäre
// eine zweite Ablage, die im Betrieb versehentlich gebunden werden kann." Der Satz ist richtig, und
// die Sorge dahinter wird hier nicht weggeredet, sondern beantwortet:
//   · Diese Klasse ist NICHT exportiert und steht NICHT im Modul. Sie ist ausschliesslich der
//     Rückfall der Kompositionswurzel — dieselbe Stellung, die `DeduplizierenderKantenBestand`
//     (JOB 4151), `InMemoryLesevariantenRepo` und `InMemoryBrandingSettingsRepo` hier haben.
//   · Im PRODUKTIVBETRIEB wird sie nie gebunden: `buildPgServices` reicht `PgAnweisungRepo` herein,
//     und das `??` unten wählt dann die haltbare Ablage.
//   · WAS DAS EHRLICH KOSTET, und es wird nicht verschwiegen: ohne Datenbank (Tests, Dev, Dev-
//     Journal) überlebt eine Gesamtanweisung den Neustart NICHT. Der Neustart-Nachweis läuft
//     deshalb gegen echtes Postgres (`tests/wiki-gesamtanweisung-abnahme/a5-neustart.integration.test.ts`),
//     nicht gegen diese Klasse.
//
// SIE IST DER KLEINSTE VERTRAGSERFÜLLER UND KEIN ZWEITES FACHMODELL: sie kennt keine Regel über
// Anweisungen, nur Ablage. Compare-and-Set und die Klammer um Bestand + Prüfstand sind beides
// ZUSAGEN DES PORTS (`AnweisungRepo`), nicht Fachlogik — ohne sie wäre das hier keine Erfüllung,
// sondern eine Umgehung.
// ==================================================================================================
// JOB 4156 RUNDE 3 · DER GEMESSENE DATENVERLUST — UND WARUM DIESE ABLAGE JETZT NEIN SAGEN KANN.
// ==================================================================================================
//
// BEN HAT IN RUNDE 2 GEMESSEN, was der Rückfall oben im DESKTOP-JOURNALBETRIEB anrichtet
// (`buildDevPersistServices`, dev-persist.ts:309 — derselbe Betrieb, den Pedis Desktop-App fährt):
//   „BEN WIEDERANLAUF: Anlage 201, Lesen vorher 200, erneute Anmeldung 200, Lesen nachher 404."
// Der Server hat einen Schreibvorgang BESTÄTIGT, den er nicht halten kann. Das ist genau die
// Scheinfunktion, die das Regelwerk verbietet („Ehrlichkeit vor Optik … keine Texte, die mehr
// behaupten als der Zustand hergibt"): der Mensch sieht 201, legt eine Anweisung an, und beim
// nächsten Start ist sie spurlos weg — ohne Meldung, ohne Spur, ohne Erklärung.
//
// WARUM NICHT EINFACH JOURNALIEREN, was die bessere Antwort wäre: das Journal kennt ausschliesslich
// die Schlüssel von `AppRepos` (`MUTATING_METHODS`, dev-persist.ts:35, ein VOLLSTÄNDIGER Record) —
// Schreiber (`journaledRepos`) und Wiedereinspieler (`replayJournal`) wohnen BEIDE in
// `dev-persist.ts`, und die Datei liegt ausserhalb der Zielpfade dieses Auftrags. Ein zweiter
// Schreiber in dieselbe Datei aus dieser Datei heraus wäre ein zweiter Eigentümer desselben
// Dateiformats und ein zweiter, aus `server.ts` abgeschriebener Pfad — zwei Wahrheiten über eine
// Datei. Das ist als Bestellung an den Eigentümer von `dev-persist.ts` in der RUECKGABE benannt.
//
// ALSO DIE ZWEITE, EHRLICHE ANTWORT: wo Haltbarkeit ZUGESAGT ist, aber keine haltbare Ablage
// hereingereicht wurde, wird der Schreibvorgang ABGELEHNT statt falsch bestätigt. Gelesen wird
// weiter (die Ablage ist dann schlicht leer) — eine Ablehnung des Lesewegs erzeugte eine Fehlerwand
// über einem Bestand, den es wahrheitsgemäss nicht gibt.
//
// DIE ZUSAGE WIRD NICHT GERATEN, SONDERN AM BETRIEBSSCHALTER ABGELESEN: `KLARWERK_DEV_PERSIST=1`
// ist der EINE Schalter, mit dem der Desktopbetrieb sein Journal einschaltet (`server.ts:73`,
// `storage-guard.ts:24`, `start-vertrag.ts:1128` — alle drei lesen genau diesen Wert und genau
// diesen Vergleich). Im reinen Speicherbetrieb (Tests, `buildServices()`) ist er NICHT gesetzt, und
// dort ist eine flüchtige Anweisung auch keine Lüge: dort überlebt nichts den Neustart, auch kein
// Konto und kein Wissenseintrag. Im Postgres-Betrieb wird diese Klasse gar nicht gebaut.
//
// DER CODE GEHT ALS 400 NACH AUSSEN, und das ist eine BENANNTE SCHWÄCHE, keine Absicht: die
// Statustabelle `STATUS_BY_CODE` wohnt in `services/app/src/http.ts` (ausserhalb der Zielpfade),
// unbekannte Codes fallen dort auf `?? 400`. Die Ablehnung ist trotzdem nachvollziehbar — sie
// trägt einen eigenen, maschinenlesbaren Code UND einen Satz, und die Fläche macht daraus einen
// eigenen Satz in Anwendersprache (`components/gesamtanweisung/api.ts`, Schlüssel
// `ga.ablageFluechtig`). Der passende Status wäre 503; der Eintrag ist als Bestellung benannt.
const ANWEISUNG_ABLAGE_FLUECHTIG = "ANWEISUNG_ABLAGE_FLUECHTIG";

function fluechtigeAblageLehntAb(): Error {
  const fehler = new Error(
    "Diese Instanz kann Gesamtanweisungen nicht dauerhaft ablegen — sie wird deshalb nicht angelegt.",
  ) as Error & { code: string };
  fehler.code = ANWEISUNG_ABLAGE_FLUECHTIG;
  return fehler;
}

class FluechtigeAnweisungsablage implements AnweisungRepo {
  private readonly bestand = new Map<string, Anweisung>();
  private readonly staendeBestand = new Map<string, AnweisungStandAufnahme>();

  /**
   * Wahr, wenn der Betrieb Haltbarkeit ZUSAGT (Desktop-Journal) — dann lehnt diese Ablage jeden
   * Schreibvorgang ab, statt ihn zu bestätigen und zu verlieren. Der Wert wird EINMAL beim Bau
   * gelesen und nicht bei jedem Aufruf: eine Ablage, die ihre Zusage mitten im Betrieb ändert,
   * wäre schlimmer als jede der beiden festen Lagen.
   */
  constructor(private readonly haltbarkeitZugesagt: boolean) {}

  private static schluessel(id: string, version: number): string {
    return `${id}@${version}`;
  }

  // Kopien in BEIDE Richtungen: sonst hielte der Aufrufer eine Referenz auf den Bestand und könnte
  // ihn an der Ablage vorbei ändern. Postgres kann das nicht, also darf es diese Ablage auch nicht.
  async get(id: string): Promise<Anweisung | undefined> {
    const treffer = this.bestand.get(id);
    return treffer ? structuredClone(treffer) : undefined;
  }

  async anlegen(anweisung: Anweisung, aufnahme: AnweisungStandAufnahme): Promise<void> {
    // VOR der Konfliktprüfung: gäbe es die Anweisung schon, wäre „gibt es bereits" ein Satz über
    // einen Bestand, den diese Instanz gar nicht führen darf.
    if (this.haltbarkeitZugesagt) {
      throw fluechtigeAblageLehntAb();
    }
    if (this.bestand.has(anweisung.id)) {
      throw anweisungFehler("CONFLICT", "Diese Anweisung gibt es bereits.");
    }
    this.ablegen(anweisung, aufnahme);
  }

  async schreiben(
    anweisung: Anweisung,
    erwartet: number,
    aufnahme: AnweisungStandAufnahme,
  ): Promise<void> {
    if (this.haltbarkeitZugesagt) {
      throw fluechtigeAblageLehntAb();
    }
    const vorhanden = this.bestand.get(anweisung.id);
    if (!vorhanden) {
      throw anweisungFehler("NOT_FOUND", "Diese Anweisung gibt es nicht.");
    }
    // Compare-and-Set wie in Postgres: greift NUR auf der erwarteten Version, sonst mit dem
    // TATSÄCHLICHEN Stand ablehnen — der Aufrufer muss erfahren, worauf er neu aufsetzt (F4).
    if (vorhanden.version !== erwartet) {
      throw anweisungFehler(
        "CONFLICT",
        "Die Anweisung wurde zwischenzeitlich geändert — bitte erneut lesen.",
        { stand: vorhanden.stand, version: vorhanden.version },
      );
    }
    this.ablegen(anweisung, aufnahme);
  }

  /** Bestand und Prüfstand zusammen — synchron, also unteilbar wie die Postgres-Transaktion. */
  private ablegen(anweisung: Anweisung, aufnahme: AnweisungStandAufnahme): void {
    this.bestand.set(anweisung.id, structuredClone(anweisung));
    this.staendeBestand.set(
      FluechtigeAnweisungsablage.schluessel(anweisung.id, anweisung.version),
      structuredClone(aufnahme),
    );
  }

  async standLesen(
    anweisungId: string,
    version: number,
  ): Promise<AnweisungStandAufnahme | undefined> {
    const treffer = this.staendeBestand.get(
      FluechtigeAnweisungsablage.schluessel(anweisungId, version),
    );
    return treffer ? structuredClone(treffer) : undefined;
  }

  async staende(anweisungId: string): Promise<readonly number[]> {
    const vorsatz = `${anweisungId}@`;
    return [...this.staendeBestand.keys()]
      .filter((k) => k.startsWith(vorsatz))
      .map((k) => Number(k.slice(vorsatz.length)))
      .sort((a, b) => a - b);
  }

  /**
   * JOB 4357 · der ganze Bestand — Kopien wie in `get`, kein Trimm, keine Sortierung.
   *
   * SIE STEHT HIER, WEIL DIE ROLLENABNAHME OHNE DATENBANK MISST: ihre Bühne baut die App über
   * `assembleServices(inMemoryRepos())` (`tests/beta-rollenabnahme/buehne.ts`), also gegen genau
   * diese Ablage. Ohne `liste` wäre `GET /api/gesamtanweisungen` dort nicht abnehmbar — die Tür wäre
   * registriert und ihre Rollenmatrix unmessbar, und „in der App erreichbar" bliebe unbelegt. Das
   * ist derselbe Grund, aus dem diese Klasse überhaupt existiert (Kopf oben).
   *
   * `structuredClone` je Eintrag aus demselben Grund wie in `get`: sonst hielte der Aufrufer
   * Referenzen auf den Bestand und könnte ihn an der Ablage vorbei ändern. Postgres kann das nicht,
   * also darf es diese Ablage auch nicht.
   *
   * KEINE HALTBARKEITSPRÜFUNG: `haltbarkeitZugesagt` sperrt ausdrücklich nur SCHREIBWEGE (`anlegen`,
   * `schreiben`). Gelesen wird weiter — die Ablage ist dann schlicht leer, und eine Fehlerwand über
   * einem Bestand, den es wahrheitsgemäss nicht gibt, wäre die schlechtere Antwort (Begründung im
   * Kopf dieser Klasse, wörtlich).
   */
  async liste(): Promise<readonly Anweisung[]> {
    return [...this.bestand.values()].map((eintrag) => structuredClone(eintrag));
  }
}

// SCRUM-523 P.3 (WP-A2): `opts.withTx` ist NUR gesetzt, wenn der Aufrufer wirklich einen echten
// Pg-Pool hat (buildPgServices unten) — Dev-Persistenz/InMemory rufen ohne opts, KoService fällt dann
// auf den sequentiellen purgeKo-Pfad zurück (s. Kommentar dort).
// G27: `opts.searchProjections` liefert den PERSISTENTEN Adapter der Suchprojektion — gesetzt nur
// von buildPgServices (echter Pool). Bewusst NICHT in `AppRepos`: die Projektion ist ein
// ABGELEITETER Datenraum, kein eigenständiger Bestand. Sie gehört deshalb nicht in das
// Mutations-Journal der Dev-Persistenz (SCRUM-387) — nach einem Replay ist sie schlicht leer und
// wird vom idempotenten Backfill wiederhergestellt. Ohne Injektion baut sich der KoService seinen
// In-Memory-Adapter über dasselbe KO-Repo (s. KoServiceDeps.searchProjections).
export function assembleServices(
  eingang: AppRepos,
  opts: {
    withTx?: WithTx;
    searchProjections?: KoSearchProjectionRepo;
    // W1 S4: gesetzt nur von `buildPgServices` (echter Pool). Ohne Injektion die
    // In-Memory-Ablage — derselbe Vertrag, andere Haltbarkeit; beide werden getrennt geprüft.
    klaraSessions?: KlaraSessionRepo;
    // JOB 3326: gesetzt nur von `buildPgServices` (echter Pool) — ohne Injektion die In-Memory-
    // Ablage. Derselbe Vertrag, andere Haltbarkeit; beide werden getrennt geprüft.
    lesevarianten?: LesevariantenRepo;
    // JOB 4151: die Einhängestelle des haltbaren Kantenbestands. Gesetzt von `buildPgServices`
    // (echter Pool); ohne Injektion der deduplizierende Speicherbestand — derselbe Vertrag, andere
    // Haltbarkeit, beide gegen denselben Fallsatz geprüft.
    kanten?: KantenRepo;
    // JOB 4156: die Einhängestelle der haltbaren Anweisungsablage. Gesetzt von `buildPgServices`
    // (echter Pool); ohne Injektion der flüchtige Rückfall oben — derselbe Port, andere
    // Haltbarkeit. Der Neustart-Nachweis läuft deshalb gegen echtes Postgres.
    anweisungen?: AnweisungRepo;
    // JOB 3510/3578: die Einhängestelle der haltbaren Markenablage. Gesetzt von
    // `buildPgServices` (echter Pool); ohne Injektion die In-Memory-Ablage — derselbe Vertrag,
    // andere Haltbarkeit, beide werden getrennt geprüft.
    produktwissen?: ProduktwissenRepo;
    brandingSettings?: BrandingSettingsRepo;
    // Firmenwörterbuch: gesetzt von `buildPgServices` (echter Pool); ohne Injektion im Speicher.
    begriffe?: BegriffeRepo;
    // produkt:20261007:spaces: gesetzt von `buildPgServices` (echter Pool); ohne Injektion im Speicher.
    spaces?: SpacesRepo;
    // produkt:20261007:interner-chat: gesetzt von `buildPgServices` (echter Pool); sonst im Speicher.
    chat?: ChatRepo;
    // produkt:20261007:artikel-gemeinsam: gesetzt von `buildPgServices` (echter Pool); sonst im Speicher.
    gemeinsameEntwuerfe?: GemeinsamerEntwurfRepo;
    // produkt:20261009:admin-teams: gesetzt von `buildPgServices` (echter Pool); sonst im Speicher.
    teams?: TeamsRepo;
    teamassistentRepo?: TeamassistentRepo;
    teamworkflowRepo?: TeamworkflowRepo;
    workflowLaufRepo?: WorkflowLaeufeRepo;
    // produkt:20261007:templates-default: gesetzt von `buildPgServices`; sonst im Speicher.
    vorlagen?: VorlagenAblage;
    // produkt:20261007:ownership-uebergabe: gesetzt von `buildPgServices`; sonst im Speicher.
    verantwortungNachfolge?: NachfolgeRepo;
    // PMO-FEA-0003: gesetzt von `buildPgServices` (echter Pool); ohne Injektion im Speicher.
    livewallFotos?: LiveWallFotoRepo;
    // R-1034 / FR-I18N-02: gesetzt von `buildPgServices` (echter Pool); ohne Injektion im Speicher.
    uebersetzungen?: UebersetzungRepo;
    // R-0466: gesetzt von `buildPgServices` (echter Pool); ohne Injektion im Speicher.
    gedaechtnis?: GedaechtnisRepo;
    /** R-0468: im PG-Betrieb haltbar, sonst nur Test-/Dev-Speicher. */
    verhaltensartefakte?: VerhaltensartefaktRepo;
    // R-1656: gesetzt von `buildPgServices` (echter Pool); ohne Injektion im Speicher.
    mitgelesen?: MitgelesenRepo;
    // produkt:20261008:klara-basis: gesetzt von `buildPgServices` (echter Pool); ohne Injektion im Speicher.
    klaraGespraeche?: KlaraGespraechRepo;
    vormachenRoutinen?: RoutinenRepo;
    // produkt:20261010:klara-eigener-kalender: gesetzt von `buildPgServices`; sonst im Speicher.
    eigenerKalender?: EigenerKalenderRepo;
    klaraFristen?: KlaraFristenRepo;
    // produkt:20261007:klara-notizen-aufgaben: gesetzt von `buildPgServices`; sonst im Speicher.
    klaraNotizen?: KlaraNotizRepo;
    // produkt:20261008:klara-aufgaben: gesetzt von `buildPgServices`; sonst im Speicher.
    klaraAufgaben?: KlaraAufgabeRepo;
    // produkt:20261007:klara-erinnerungen-kalender: gesetzt von `buildPgServices`; sonst im Speicher.
    klaraErinnerungen?: KlaraErinnerungAblage;
    // produkt:20261008:klara-kalender: gesetzt von `buildPgServices`; sonst im Speicher.
    klaraKalender?: KalenderZuordnungRepo;
    // produkt:20261010:assistenz-name-avatar: gesetzt von `buildPgServices`; sonst im Speicher.
    assistenzProfile?: AssistenzProfilRepo;
    // produkt:20261013:produktbudget-anwender-admin: gesetzt von `buildPgServices`; sonst im Speicher.
    produktbudget?: ProduktbudgetRepo;
    // R-0470: gesetzt von `buildPgServices` (echter Pool); ohne Injektion legt `buildApp` den
    // In-Memory-Speicher an.
    vektorSpeicher?: EmbeddingStore;
    // R-0134 / R-1005: gesetzt von `buildPgServices` (echter Pool); ohne Injektion im Speicher.
    confluenceImportSchalter?: ConfluenceImportSchalterRepo;
    // WIKI-BEARBEITUNGSRESERVIERUNG: gesetzt von `buildPgServices` (echter Pool); ohne Injektion
    // die Speicherfassung — dieselbe Regel, die Uhr des Prozesses statt der Datenbank.
    bearbeitungen?: BearbeitungsRepo;
    // Office im Artikel: gesetzt von `buildPgServices` (echter Pool); ohne Injektion die
    // Speicherfassung, die einen Neustart nicht überlebt.
    officeAblage?: OfficeAblage;
    // BPA-16: gesetzt von `buildPgServices` (echter Pool); ohne Injektion die Speicherfassung.
    meetingBezuege?: MeetingBezugAblage;
    // PP-02: gesetzt von `buildPgServices` (echter Pool); ohne Injektion die Speicherfassung.
    datenpunkte?: DatenpunktAblage;
    // Kenntnisnahme: gesetzt von `buildPgServices` (echter Pool); ohne Injektion die Speicherfassung.
    kenntnisnahmen?: KenntnisnahmeRepo;
    // Kenntnisnahme: die Uhr für Frist, Überfälligkeit und Erinnerung — ohne Injektion `Date.now`.
    kenntnisnahmeUhr?: () => number;
    // Veröffentlichung: gesetzt von `buildPgServices` (echter Pool); ohne Injektion die Speicherfassung.
    veroeffentlichungsZustellungen?: VeroeffentlichungsZustellungRepo;
    // ADMIN-12: gesetzt von `buildPgServices` (echter Pool); ohne Injektion die Speicherfassung.
    kommunikation?: KommunikationRepo;
    // Betroffenenrechte: gesetzt von `buildPgServices` (echter Pool); ohne Injektion im Speicher.
    loeschantraege?: LoeschantragRepo;
    // Betroffenenrechte: die Uhr für Antragsfrist und Überfälligkeit — ohne Injektion `Date.now`.
    datenschutzUhr?: () => number;
    // ADMIN-15: gesetzt von `buildPgServices` (echter Pool); ohne Injektion die Speicherfassung.
    unternehmen?: UnternehmenRepo;
    // Verständnisfragen: gesetzt von `buildPgServices` (echter Pool); ohne Injektion im Speicher.
    verstaendnisfragen?: VerstaendnisfragenRepo;
    // Aufnahme gesamt-bestandsreset (Nacharbeit 2): gesetzt nur von `buildPgServices` (roher Pool).
    // Eine Speicherfassung gibt es bewusst nicht — s. `bestandsreset` in `AppServices`.
    bestandsreset?: BestandsresetDienst;
    // W1 Weg A (Auftrag 143): `answerSnapshots` stand hier als Option, mit dem benannten Preis,
    // dass der Beleg nicht durch das Dev-Journal lief. Die Restgrenze ist geschlossen — das Repo
    // liegt jetzt in `AppRepos` und kommt wie jedes andere aus `repos.`.
  } = {},
): AppServices {
  // Auftrag gesamt-dubletten-rueckzug (Runde 2, Bens BEN-R3-1): ohne Datenbank bekommt der
  // Rücknahme-Weg (Rückzug/Wiederherstellen) seine eigene Klammer — Vorher-Abbilder der vier
  // beteiligten Ablagen und zurückgehaltene Journalzeilen (speicher-vorgang.ts). Die erfassenden
  // Ablagen sind für jeden Aufruf ohne Vorgangskontext durchlässig.
  const speicher = opts.withTx ? undefined : speicherVorgang(eingang);
  const repos = speicher?.repos ?? eingang;
  const audit = new AuditService({
    repo: repos.auditRepo,
    // Runde 3 (BEN-R3-3): ohne Datenbank laufen Kettenglieder ausserhalb eines Rücknahme-Vorgangs
    // unter derselben Sperre wie der Vorgang selbst (speicher-vorgang.ts).
    ...(speicher ? { kettenSperre: speicher.kettenSperre } : {}),
  });
  const verantwortungNachfolge = opts.verantwortungNachfolge ?? new InMemoryNachfolgeRepo();
  // produkt:20261007:spaces — hier schon gebaut, weil die Nachfolge bei Anlage (Nacharbeit 6) das
  // Leserecht der Nachfolge am führenden Space des neuen Beitrags prüft. Dieselbe Instanz geht
  // unten in die Dienste.
  // produkt:20261009:admin-teams: jede Leserin der Spaces — Rechteerhebung je Anfrage, Nachfolge,
  // Übergabe, Spaceseiten — sieht die über Teams vermittelten Mitglieder aus dem aktuellen Teamstand.
  const teams = opts.teams ?? new InMemoryTeamsRepo();
  const produktwissen = opts.produktwissen ?? new MemoryProduktwissen();
  const spaces = new ProduktwissenSpaces(
    new TeamAufloesendeSpaces(opts.spaces ?? new InMemorySpacesRepo(), teams),
    produktwissen,
  );
  const ko = new KoService({
    repo: repos.koRepo,
    audit,
    // produkt:20261007:ownership-uebergabe (Nacharbeit 4): neue Beiträge eines befristeten Kontos
    // verantwortet ab der Anlage dessen Nachfolge — über das Kontoende hinaus.
    verantwortungBeiAnlage: verantwortungBeiAnlage(
      (id) => repos.users.findById(id),
      verantwortungNachfolge,
      () => spaces.aktuelle(),
      () => Date.now(),
    ),
    versions: repos.koVersions,
    ...(repos.halbwertszeitVerlauf ? { halbwertszeitVerlauf: repos.halbwertszeitVerlauf } : {}),
    evidence: repos.evidence,
    // SCRUM-395: Standard-Prüferanzahl aus der Admin-Einstellung — als injizierte
    // Funktion (keine Modulgrenzen-Verletzung); null → Modul-Default 3.
    defaultNeededValidations: () => repos.validationSettings.getDefaultNeeded(),
    // exactOptionalPropertyTypes: den Key nur setzen, wenn wirklich ein withTx da ist (sonst würde
    // `withTx: undefined` explizit gegen den optionalen KoServiceDeps.withTx?: WithTx verstoßen).
    ...(opts.withTx ? { withTx: opts.withTx } : {}),
    ...(speicher ? { ruecknahmeKlammer: speicher.klammer } : {}),
    ...(opts.searchProjections ? { searchProjections: opts.searchProjections } : {}),
    // R-0098: die Bytes eines Objekt-Store-Bildes für seine Inhaltskennung (`bildInhalte`).
    bildObjektDaten: async (objectId) => (await repos.objects.findById(objectId))?.data,
  });
  // FR-RSN-02/06 + SCRUM-502 R8: echtes Cloud-Modell, wenn der Cloud-Key per Env/Keychain verfügbar ist
  // — GECAPPT aus der Factory (Egress-Wächter rejectsConfidential=true + globaler In-Flight-Cap sind
  // dort zwingend verdrahtet; der rohe Client + der Schlüssel bleiben modul-intern, hier nicht
  // erreichbar). Ohne Schlüssel → undefined (deterministischer Betrieb).
  //
  // JOB 3134 (KI-WAHL, Pedis Entscheidung 42) — BEIDE CLOUD-ANBIETER, GETRENNT VERDRAHTET. Bis
  // hierher entschied die Fabrik nach einer Vorzugsregel (OpenAI vor Anthropic), WER „die Cloud" ist,
  // und die Fläche konnte nur „Cloud" wählen. Jetzt liefert dieselbe Fabrik ChatGPT (OpenAI) und
  // Claude (Anthropic) unter ihrem Namen — je Anbieter ein eigener gecappter Client oder der Grund,
  // warum keiner entstand —, und WELCHER arbeitet, entscheidet die gespeicherte Wahl im Reasoner.
  // Die Fabrik bleibt der EINE Ort, an dem für die Cloud `rejectsConfidential: true` gesetzt wird:
  // zwei Fabriken hier nebeneinander wären zwei Egress-Regeln, und die zweite ist die, die eines
  // Tages vergessen wird. Der lokale Weg darunter ist von der Wahl unberührt.
  const cappedCloud = createCappedCloudClientFromEnv(
    process.env,
    process.env.KLARWERK_SKIP_KEYCHAIN ? () => undefined : undefined,
  );
  // SCRUM-424 + R8: eigener lokaler LLM (OpenAI-kompatibel), wenn KLARWERK_LOCAL_LLM_URL + _MODEL
  // gesetzt sind — ebenfalls gecappt (globaler Cap), aber ohne Egress-Wächter (on-prem, kein externer
  // Egress → bedient vertrauliche Inhalte weiter). Werte aus Launcher/Schlüsselbund, nie aus dem Code.
  const cappedLocal = createCappedLocalClientFromEnv();
  // Aufnahme gesamt-ki-laufprotokoll (V9, R-2071): EIN Schreibweg für alle Läufe — er berechnet die
  // Kosten aus der Preisliste des Betreibers (`KLARWERK_KI_PREISLISTE`, ohne Vorgabepreise) und
  // schreibt je Lauf die strukturierte Logzeile `ki_lauf` (verbunden in `buildApp`).
  const preislisteLesung = lesePreisliste(process.env.KLARWERK_KI_PREISLISTE);
  const modelRunProtokoll = new ProtokollModelRunRepo(repos.modelRuns, preislisteLesung.preisliste);
  // R-0468: der Client wechselt, die freigegebene Verhaltensquelle bleibt dieselbe.
  const verhalten = new VerhaltensDienst({
    repo: opts.verhaltensartefakte ?? new InMemoryVerhaltensartefaktRepo(),
  });
  // SCRUM-164: ModelRun-Protokoll mitgeben (No-op-fähig); API-Shape des Reasoners unverändert.
  const reasoner = new Reasoner(
    // JOB 3134: kein `primary` mehr — die externen Anbieter kommen benannt über `cloud` (unten).
    undefined,
    undefined,
    modelRunProtokoll,
    // SCRUM-386: Presets über das Repo — persistent in Pg bzw. im Dev-Journal der Desktop-App.
    repos.assistPresets,
    // SCRUM-424: zweites Backend (lokaler LLM) als optionaler Provider.
    cappedLocal ? new ModelProvider(cappedLocal, verhalten) : undefined,
    // SCRUM-525 P.5 (WP6): persistente KI-Zuordnung (Policy) über das Repo — die Admin-Entscheidung
    // überlebt Neustart/Deploy (kein stiller Auto-Fallback). Geladen wird sie beim Serverstart.
    repos.reasonerPolicy,
    // JOB 3134: beide externen Anbieter unter ihrem Namen, plus der Grund je nicht eingerichtetem.
    {
      anbieter: {
        ...(cappedCloud.openai ? { openai: new ModelProvider(cappedCloud.openai, verhalten) } : {}),
        ...(cappedCloud.anthropic
          ? { anthropic: new ModelProvider(cappedCloud.anthropic, verhalten) }
          : {}),
      },
      gruende: cappedCloud.gruende,
    },
  );
  // JOB 3134: DER FORMULIERER DES ZURUFS FOLGT DER WAHL. Bis hierher war er „der" gecappte
  // Cloud-Client — jetzt gibt es zwei, und der Memo-Weg darf nicht an einen Anbieter gehen, den
  // Pedi gerade abgewählt hat. Diese Hülle löst bei JEDEM Aufruf frisch auf, welcher externe
  // Anbieter die Aufgabe `answer` bedient (dieselbe Auflösung, die Klara-Status und Zustimmung
  // tragen: `configStatus().effectiveAnbieter.answer`), und reicht den Aufruf an GENAU diesen
  // gecappten Client weiter — Egress-Wächter und Cap reisen mit, weil es derselbe Client ist. Ist
  // gerade kein externer Anbieter wirksam, wirft sie einen benannten Fehler statt zu raten; ohne
  // jeden Cloud-Client bleibt der Formulierer `undefined` (Route: 503 `NO_FORMULIERER`).
  const zurufModell: ZurufModell | undefined =
    cappedCloud.openai || cappedCloud.anthropic
      ? {
          complete(system, user, confidential, maxTokens) {
            // KI-WAHL-BETRIEBSABNAHME · Antwort 29: die Wahl DES LAUFS, mit der Regel je
            // Schutzstufe. Ohne Stufenregel ist das dieselbe Auflösung wie bisher: ein benannter
            // Anbieter bleibt er selbst, „auto" folgt der wirksamen Aufgabenauflösung, und „lokal"
            // bzw. „Keine KI" (deterministic) haben hier keinen Client — dann geht nichts hinaus.
            const laufWahl = reasoner.laufWahlFuer("answer", confidential);
            const anbieter =
              laufWahl === "auto" ? reasoner.configStatus().effectiveAnbieter.answer : laufWahl;
            const client =
              anbieter === "openai"
                ? cappedCloud.openai
                : anbieter === "anthropic"
                  ? cappedCloud.anthropic
                  : undefined;
            if (!client) {
              return Promise.reject(
                new Error(
                  `Kein externer Anbieter für die Aufgabe „answer" wirksam (${anbieter}) — der Zuruf wird nicht formuliert.`,
                ),
              );
            }
            // Bens B3 (Runde 2): dieser Weg baut keine Reasoner-Kette — er prüft die Klara-
            // Anbieterbindung deshalb selbst. Wurde nach dem Tor auf einen anderen Anbieter
            // umgestellt, geht nichts hinaus.
            if (!anbieterZugelassen(anbieter)) {
              return Promise.reject(
                new Error(
                  `Die Zustimmung für dieses Dokument gilt einem anderen Anbieter als ${anbieter} — der Zuruf wird nicht formuliert.`,
                ),
              );
            }
            // Lauf 2 · Bens B7: ein Widerruf oder Sitzungsablauf WÄHREND des Wartens auf einen
            // Modellplatz fängt der gecappte Client selbst ab (`cappedModelClient`, Chokepoint).
            return client.complete(system, user, confidential, maxTokens);
          },
        }
      : undefined;

  // produkt:20261010:wissenskreislauf-schliessen: die EINE Validierungsinstanz entsteht jetzt vor dem
  // Ask-Dienst, weil der fachliche Abschluss einer Wissenslücke ihren Prüfstand liest. Dieselben
  // Abhängigkeiten wie bisher an `services.validation` (unten), keine zweite Instanz.
  const validation = new ValidationService({
    koService: ko,
    ratings: repos.ratings,
    assignments: repos.assignments,
    audit,
    // SCRUM-395: persistierte Standard-Prüferanzahl (Admin pflegt sie über die Route).
    settings: repos.validationSettings,
    // R-0256 (gesamt-peer-validierung): dieselbe Lesart von „offen" wie Board und Badge
    // (`unresolved`, versionsgebunden). `conflicts` entsteht weiter unten; gelesen wird erst beim
    // Bewerten, nach dem Aufbau.
    offeneKonfliktArten: async (koId) =>
      (await conflicts.unresolved())
        .filter((c) => c.koA === koId || c.koB === koId)
        .map((c) => c.type),
  });
  // Vorab erstellt, da das Management-Modul (SCRUM-120) deren Live-Daten aggregiert.
  // FUNKE-FIX P0 (bens ROT-1): optionales Answer-Receipt-Secret aus ENV — gesetzt für
  // Mehr-Instanz-/reproduzierbare Deployments, sonst prozess-lokal zufällig (Belege sind kurzlebig).
  const ask = new AskService({
    // produkt:20261010:wissenskreislauf-schliessen: der Fachprüfstand der AKTUELLEN Fassung —
    // dieselbe Zählung wie Prüfboard und Detailabruf.
    pruefstand: (koId, koVersion) => validation.pruefstandFuer(koId, koVersion),
    reasoner,
    koService: ko,
    gaps: repos.gaps,
    // aufnahme:20260922:gesamt-wissen-frische (R-1636): die gelernte Halbwertszeit je Kategorie
    // bestimmt die Haltbarkeit auch im Fragepfad — dieselbe Tabelle wie an den Leserouten.
    halbwertszeiten: () => ko.gelernteHalbwertszeiten(),
    // W3-C1 (Auftrag 76): ab hier schreibt der Antwortweg wirklich einen Beleg.
    // W1 Weg A (Auftrag 143): das Repo kommt aus `repos.` — derselbe Satz, den die Dev-Persistenz
    // journaliert. Kein bedingter Key mehr: es ist immer da, und damit läuft der Beleg in JEDER
    // Komposition durch denselben Weg.
    answerSnapshots: repos.answerSnapshots,
    audit,
    ...(process.env.KLARWERK_ASK_RECEIPT_SECRET
      ? { receiptSecret: parseConfiguredReceiptSecret(process.env.KLARWERK_ASK_RECEIPT_SECRET) }
      : {}),
    // FUNKE-FIX2 P0 (bens ROT-1, Blocker 1): dieselbe echte DB-Transaktion wie KoService — Audit-CAS
    // und Trust-Inkrement des „Danke" committen/rollbacken gemeinsam. Nur mit echtem Pg-Pool gesetzt.
    ...(opts.withTx ? { withTx: opts.withTx } : {}),
    // D5: die administrative KI-Abschaltung — bei jedem Schritt frisch aus dem Reasoner gelesen,
    // also genau die gespeicherte Adminwahl, die auch `GET /api/reasoner/config` meldet.
    kiSperre: {
      abgeschaltet: () => reasoner.kiAbschaltung().abgeschaltet,
      // D5 Runde 3: die Abschalt-Epoche — eine während der Frage erfolgte Abschaltung entwertet sie
      // auch dann, wenn inzwischen wieder eingeschaltet wurde.
      stand: () => reasoner.kiAbschaltStand(),
    },
  });
  // D-AISTATE PAKET 4 (bens V5, aistate-fix5): Versions-Autorität für die fail-closed Lesepfade
  // beider Befund-Dienste (unresolved() UND get()/Detail-Routen, gemeinsamer version-guard) — die
  // aktuelle KO-Version kommt IMMER frisch aus dem KO-Store; ein offener Befund mit abweichender
  // (oder nicht ermittelbarer) gebundener Version wird nie ausgeliefert.
  // D5 (KI aus): `aktuelleFassungVon` statt `get(koId)?.version` — dieselbe Fassung ohne das Lesen
  // der Lesefassung (Schreibstand/Bestand), das der gesperrte Frageweg nicht mehr haben darf.
  const koVersion = (koId: string): Promise<number | undefined> => ko.aktuelleFassungVon(koId);
  const conflicts = new ConflictService({
    repo: repos.conflictsRepo,
    audit,
    currentVersion: koVersion,
    memory: repos.conflictMemory,
  });
  // Aufnahme 20260922 · Paarpflichten-dauerhaft (G2): der Pflichtendienst über der Ablage. Seine
  // Hintergrundausführung entsteht in `buildApp` (wie der KI-Prüf-Worker), damit sie den dort
  // gültigen Reasoner benutzt.
  const paarpflichten = new PaarpflichtService({ repo: repos.paarpflichten });
  // JOB 3071: die papierkorbfähige Auskunft „hat der Autor seinen eigenen Beitrag zurückgezogen?".
  // Genau wie `koVersion` ein Funktions-Port und keine Modulkante: `services/conflicts` darf
  // `services/knowledge-object` nicht kennen (dependency-cruiser). Die Regel selbst wohnt im
  // Bestand (`KoService.eigeneRuecknahmeVon`) — hier steht nur die Verdrahtung.
  const eigeneRuecknahme = (koId: string): Promise<string | null> => ko.eigeneRuecknahmeVon(koId);
  // Berater-Konzept Duplikate 04.07. (Stufe D3): eigener Dienst für Überschneidungen (teilt Audit).
  const overlaps = new OverlapService({
    repo: repos.overlapRepo,
    audit,
    currentVersion: koVersion,
    // JOB 3071: nur der Überschneidungs-Dienst bekommt ihn. Die Konfliktseite bleibt bewusst bei
    // `participant_deleted` — ihr `ConflictResolutionReason` führt bereits ein `withdrawn` mit
    // ANDERER Bedeutung (conflicts/src/types.ts:17), und beides zu vermischen wäre eine fachliche
    // Entscheidung, die dieser Auftrag nicht trägt.
    eigeneRuecknahme,
  });
  // SCRUM-510 R2b: GENERISCHES Import-Enable (quellneutral). Der externalId-Upsert-/Re-Sync-Strang ist an,
  // sobald IRGENDEINE Quelle aktiv ist; der Confluence-Flag KLARWERK_CONFLUENCE_IMPORT schaltet nur die
  // EINE Quelle Confluence. Ein Adapter #2 OR-t sein eigenes Flag ein — ohne dass der
  // Import-Kern Confluence-Begriffe kennt. Aus (Default) = heutiges Bestandsverhalten.
  // AUFTRAG-mega46 Block F: Prüfung aus dem EINEN Schalter-Registry, nicht mehr abgeschrieben.
  //
  // JOB 4086 — DER ADAPTER #2 IST DA, UND DIESE ZEILE SAGT ES.
  //
  // Hier stand „künftig: || jiraEnabled || …". Der Satz beschrieb einen Plan und ist mit
  // SharePoint/OneDrive eingelöst; als Kommentar STEHEN ZU BLEIBEN hiesse, dass die Zeile weiter
  // eine Zukunft ankündigt, die schon Gegenwart ist.
  //
  // R-0170: Jira ist die dritte Quelle und OR-t seinen eigenen Schalter genauso hinzu.
  //
  // WARUM DAS ODER HIER NOTWENDIG IST UND NICHT NUR ORDENTLICH: Ohne es schriebe der Import-Kern
  // für einen Betrieb, der NUR SharePoint (oder nur Jira) angebunden hat, gar keinen Herkunfts-Anker
  // (`acceptToKo`: `const externalId = this.externalUpsert ? item.externalId : undefined`). Das
  // Wissensobjekt entstünde, verlöre aber lautlos seine Quelle — und mit ihr die Leserechte.
  const externalImportEnabled =
    schalterAn("confluenceImport") || schalterAn("sharepointImport") || schalterAn("jiraImport");
  // JOB 4155 (WG-LUECKEN): DER KANTENBESTAND ENTSTEHT JETZT HIER, EINE STUFE FRÜHER — und zwar
  // GENAU EINMAL. Er stand bis hierher erst im `return`-Objekt weiter unten (`kanten:` dort), und
  // damit konnte ihn der `LibraryService` nicht bekommen, der davor gebaut wird. Ihn dort ein
  // zweites Mal zu erzeugen wären ZWEI Bestände: der Graph zeigte Beziehungen, die die
  // Beziehungsroute nicht kennt. Die Wahlregel selbst ist UNVERÄNDERT (Postgres, wenn injiziert,
  // sonst der DEDUPLIZIERENDE Speicherbestand — die Begründung steht unten an der Verwendung).
  const kantenBestand = opts.kanten ?? repos.kantenRepo;
  // AUFTRAG-mega20 Block C/D: EINE ObjectStore-Instanz für die Composition-Root. Bis mega19 wurde
  // sie zweimal gebaut (einmal für die Routen, einmal für die Medien-Analyse); solange der Store
  // nur las und schrieb, war das folgenlos. Mit `list`/`delete` und der Lebenszyklus-Zuordnung ist
  // es das nicht mehr — zwei Instanzen wären zwei Orte, an denen jemand künftig einen Cache oder
  // eine Sperre einbaut, ohne die andere zu kennen. Ein Repo, ein Store.
  // R-0163: eine Stufe früher gebaut, weil der Anhangsweg des `LibraryService` ihn braucht —
  // dieselbe Instanz, kein zweiter Store.
  const objects = new ObjectStore({ repo: repos.objects });
  // R-0169 (Nacharbeit 5): EINE Dokumentakte für Word-Weg und Bibliotheksimport.
  const dokumente = new DokumentaktenService({ repo: repos.dokumente });
  // Aufnahme gesamt-wissen-herkunft (R-0298): der Kontodienst entsteht eine Stufe früher, weil
  // Bibliotheksexport und Output Factory die Autorennamen über ihn auflösen — DIESELBE Instanz, die
  // unten als `auth` zurückgegeben wird, kein zweiter Kontobestand.
  const auth = new AuthService({
    users: repos.users,
    sessions: repos.sessions,
    resetTokens: repos.resetTokens,
    secondFactors: repos.secondFactors,
    audit,
    // SCRUM-443: FR-RBAC-03 serverseitig durchsetzen (kein Selbst-Entzug der Admin-Rolle).
    canChangeRole,
    // AUFTRAG-mega62 Block B: dieselbe echte DB-Transaktion wie KoService/AskService — der
    // Konto-Vermerk der Hinweis-Kenntnisnahme und sein Prüfprotokoll-Eintrag committen bzw.
    // rollbacken gemeinsam. Nur mit echtem Pg-Pool gesetzt; ohne ihn trägt die Schreibreihenfolge
    // (Protokoll zuerst) die verbleibende Zusage, s. AuthService.acknowledgeNotice.
    ...(opts.withTx ? { withTx: opts.withTx } : {}),
  });
  const autorenNamen = autorenNamenAus(auth);
  const klaraNotizenBasis = opts.klaraNotizen ?? new InMemoryKlaraNotizRepo();
  const klaraGespraeche = opts.klaraGespraeche ?? new InMemoryKlaraGespraechRepo();
  const klaraAntwortAusgabe = new KlaraGespraechAusgabe({
    eigeneOffeneFrage: (id, konto, hash) => ask.eigeneOffeneFrage(id, konto, hash),
    antworten: repos.answerSnapshots,
    rechte: new KlaraFristenQuellen({
      auth,
      ko,
      notizen: klaraNotizenBasis,
      gespraeche: klaraGespraeche,
      spaces,
    }),
    ko,
  });
  const library = new LibraryService({
    koService: ko,
    dokumente,
    autorenNamen,
    audit,
    candidates: repos.candidates,
    externalUpsert: externalImportEnabled,
    // R-0169 (herkunft-identitaet): DERSELBE Quellrevisionsbestand, den die Importlauf-Routen lesen
    // (`importRunRoutes`, unten). Bis hierher las ihn das Produkt nur — geschrieben hat ihn kein
    // Importweg. Jetzt legt jede übernommene Quellfassung ihre unveränderliche Revision an.
    externalSources: repos.externalSources,
    // JOB 4155: die kuratierten Kanten für `/api/graph` — EINE Mengenabfrage über `alleAktiven`,
    // keine Abfrage je Knoten. Derselbe Bestand, den `kantenRoutes` und die Netzroute lesen.
    kanten: kantenBestand,
    // AUFNAHME 20260922 · confluence-import-rechte (R-0549): Quellleser → Klara-Konten über die
    // Mailadresse, dasselbe Verzeichnis wie die Anmeldung. Nicht gefunden = kein Leserecht.
    quellLeserAufloesen: async (emails) => {
      const ids: string[] = [];
      for (const email of emails) {
        const konto = await repos.users.findByEmail(email);
        if (konto) {
          ids.push(konto.id);
        }
      }
      return ids;
    },
    // R-0142 (Lauf 5): eine Entscheidung über einen laufgebundenen Kandidaten schreibt ihre
    // Elementreferenz in DIESELBE Laufdomäne, die `importRunRoutes` liest. Die Quellrevisionen
    // (`externalSources`) reichen R-0169 und R-0142 gemeinsam — EIN Eintrag oben.
    importRuns: repos.importRuns,
    // R-0163: Anhänge und Bilder einer angenommenen Confluence-Seite — nur hinter demselben
    // Schalter wie der Import selbst; der Adapter entsteht je Annahme aus derselben Factory wie in
    // den Importrouten (Token bleibt in der Client-Closure).
    ...(schalterAn("confluenceImport")
      ? {
          anhaenge: confluenceAnhangsUebernahme({
            ko,
            objects,
            uploadLimits: repos.uploadLimits,
            makeAdapter: () => createConfluenceAdapterFromEnv(),
          }),
        }
      : {}),
  });
  // aufnahme:20260922:gesamt-wissen-frische (R-1635): jede Markierung hinterlässt einen Beleg im
  // Prüfprotokoll — die Grundlage der Benachrichtigung an Autor bzw. Nachfolger in der Glocke.
  const lifecycle = new LifecycleService({ koService: ko, repo: repos.lifecycleRepo, audit });

  // ==============================================================================================
  // JOB 2009 · D2 — HIER WIRD DIE SICHTBARKEITSNAHT DES WISSENSNETZES GESCHLOSSEN (H3, Weg D).
  // ==============================================================================================
  //
  // `services/wissensnetz` kennt die zentrale Policy nicht und darf sie nicht kennen: importierte
  // es `darfSehen` aus `services/app`, entstuende ein Modulzyklus, sobald H3 einen Aufrufer
  // bekommt — in D1 gemessen, `depcruise` EXIT 2 mit zwei `no-circular`-Fehlern. Deshalb reicht
  // die Kompositionswurzel die Entscheidung HEREIN. Die Richtung bleibt einbahnig:
  // app → wissensnetz.
  //
  // WARUM GENAU HIER: Das ist die Stelle, an der alle Dienste zusammenkommen — dieselbe Rolle,
  // die `gatedPool` in `buildPgServices` spielt (JOB 596 D9). Wird sie vergessen, wirft das Modul
  // `NAHT_OFFEN` statt still `true` oder `false` zu liefern; ein vergessener Aufruf faellt damit
  // sofort auf und erzeugt keine leere Sicht, die sich fuer vollstaendig erklaert.
  //
  // `sichtbarkeitsfilterFuer` ist genau das Praedikat, das `/api/graph` und `/api/kos/:id/neighbors`
  // schon benutzen (`library-routes.ts:412`, `:440`) — es gibt hier keine zweite Auslegung von
  // SCRUM-506.
  policyNahtSchliessen((betrachter) => sichtbarkeitsfilterFuer(betrachter as never) as never);

  // R-0554 / R-2128: die Wissensübergabe beim Ausscheiden. Sie bekommt dieselben Dienste und
  // Ablagen wie die übrigen Wege — die Einzelübergabe `setAuthor`, den Eigentumsgeber, die
  // Entwurfs-, Lücken- und Zuweisungsablagen — und keinen eigenen Bestand.
  const wissensuebergabe = new Wissensuebergabe({
    kos: () => ko.list(),
    // BEN (Nacharbeit 7): Papierkorb in Vorschau UND Ausführung — derselbe Weg wie
    // produkt:20261007:ownership-uebergabe.
    kosEinschliesslichPapierkorb: () => ko.listEinschliesslichPapierkorb(),
    uebertrageVerantwortung: (koId, erwartet, nachfolger, actor) =>
      ko.uebertrageVerantwortung(koId, erwartet, nachfolger, actor),
    setAuthor: (koId, to, actor) => lifecycle.transferAuthor(koId, to, actor),
    setOwnership: (koId, value, actor) => ko.setOwnership(koId, value, actor),
    drafts: repos.drafts,
    gaps: () => ask.listGaps(),
    assignGap: (gapId, to) => ask.assignGap(gapId, to),
    assignments: {
      all: () => repos.assignments.all(),
      find: (koId, userId) => repos.assignments.find(koId, userId),
      create: (zuweisung) => repos.assignments.create(zuweisung),
      remove: async (koId, userId) => {
        if (!repos.assignments.remove) {
          throw new Error("Diese Zuweisungsablage kann keine Prüfaufgabe entfernen.");
        }
        await repos.assignments.remove(koId, userId);
      },
    },
    audit,
    nachfolgerBekannt: async (id) => (await repos.users.findById(id))?.approved === true,
  });

  const assistentenRepo = opts.teamassistentRepo ?? new InMemoryTeamassistentRepo();
  const definitionenRepo = opts.teamworkflowRepo ?? new InMemoryTeamworkflowRepo();
  const teamassistenten = new TeamassistentDienst(
    assistentenRepo,
    teams,
    baueTeamassistentWissen({ ko, conflicts, ask }),
  );
  const teamworkflows = new TeamworkflowDienst(definitionenRepo, teams, teamassistenten);
  const workflowRepo =
    opts.workflowLaufRepo ??
    new InMemoryWorkflowLaeufe(
      speicherWissensbindung({
        teams,
        konto: (id) => repos.users.findById(id),
        quelle: (id) => eingang.koRepo.findById(id),
        konflikte: eingang.conflictsRepo,
        workflows: definitionenRepo,
        assistenten: assistentenRepo,
      }),
    );
  const workflowLaeufe = new TeamworkflowLaufDienst(
    workflowRepo,
    teamworkflows,
    teamassistenten,
    async (id) => (await repos.users.findById(id))?.name,
  );
  const workflowWissen = new TeamworkflowWissen({
    repo: workflowRepo,
    laeufe: workflowLaeufe,
    teams,
    ko,
    konto: (id) => repos.users.findById(id),
  });
  return {
    audit,
    wissensuebergabe,
    reasoner,
    paarpflichten,
    klaraSessions: opts.klaraSessions ?? new InMemoryKlaraSessionRepo(),
    // JOB 3326: die Lesevarianten-Ablage — Postgres, wenn injiziert, sonst im Speicher.
    lesevarianten: opts.lesevarianten ?? new InMemoryLesevariantenRepo(),
    // JOB 4151: der Kantenbestand — Postgres, wenn injiziert, sonst der DEDUPLIZIERENDE
    // Speicherbestand. Bewusst nicht `InMemoryKantenRepo`: der legt je Kennung ab und liesse
    // dieselbe fachliche Beziehung zweimal entstehen. Er ist der Prüfstand des Lesewegs
    // (`kanten-service.ts:86-90`) und war nie als Ablage der Anwendung gemeint.
    // JOB 4155: DIESELBE Instanz, die oben schon in den `LibraryService` gereicht wurde — die Wahl
    // fällt dort (`kantenBestand`), hier wird sie nur weitergegeben. Zwei `??`-Ausdrücke wären zwei
    // Bestände gewesen.
    kanten: kantenBestand,
    // JOB 4156: die Anweisungsablage — Postgres, wenn injiziert, sonst der flüchtige Rückfall
    // (`FluechtigeAnweisungsablage` oben, samt der dort ausgeschriebenen Begründung).
    //
    // RUNDE 3: Der Rückfall erfährt beim Bau, ob der Betrieb Haltbarkeit ZUSAGT. Sagt er sie zu
    // (Desktop-Journal, `KLARWERK_DEV_PERSIST=1`), lehnt er Schreibvorgänge ab, statt sie zu
    // bestätigen und beim Wiederanlauf zu verlieren — BENs gemessener Befund aus Runde 2. Der
    // Schalter wird HIER gelesen und nicht in der Klasse: die Kompositionswurzel ist die Stelle,
    // die über Betriebslagen entscheidet, und ein Klassenrumpf, der selbst in `process.env` greift,
    // wäre in Tests nicht mehr stellbar.
    anweisungen:
      opts.anweisungen ?? new FluechtigeAnweisungsablage(process.env.KLARWERK_DEV_PERSIST === "1"),
    // JOB 3510/3578: die Markenwahl — Postgres, wenn injiziert, sonst im Speicher.
    produktwissen,
    brandingSettings: opts.brandingSettings ?? new InMemoryBrandingSettingsRepo(),
    // Firmenwörterbuch — Postgres, wenn injiziert, sonst im Speicher.
    begriffe: opts.begriffe ?? new InMemoryBegriffeRepo(),
    // produkt:20261007:spaces — Postgres, wenn injiziert, sonst im Speicher.
    spaces,
    // produkt:20261007:interner-chat — Postgres, wenn injiziert, sonst im Speicher.
    chat: opts.chat ?? new InMemoryChatRepo(),
    // produkt:20261007:artikel-gemeinsam — Postgres, wenn injiziert, sonst im Speicher.
    gemeinsameEntwuerfe: opts.gemeinsameEntwuerfe ?? new InMemoryGemeinsamerEntwurfRepo(),
    teams,
    teamassistenten,
    teamworkflows,
    workflowLaeufe,
    workflowWissen,
    // produkt:20261007:templates-default — Postgres, wenn injiziert, sonst im Speicher.
    vorlagen: opts.vorlagen ?? new InMemoryVorlagenAblage(),
    verantwortungNachfolge,
    // PMO-FEA-0003: die Fotos der Live-Wand — Postgres, wenn injiziert, sonst im Speicher.
    livewallFotos: opts.livewallFotos ?? new InMemoryLiveWallFotoRepo(),
    // R-1034 / FR-I18N-02: die Übersetzungspflege — Postgres, wenn injiziert, sonst im Speicher.
    uebersetzungen: opts.uebersetzungen ?? new InMemoryUebersetzungRepo(),
    // R-0466: das Interaktionsgedächtnis — Postgres, wenn injiziert, sonst im Speicher.
    gedaechtnis: opts.gedaechtnis ?? new InMemoryGedaechtnisRepo(),
    verhalten,
    // R-1656: der Co-Reading-Zähler — Postgres, wenn injiziert, sonst im Speicher.
    mitgelesen: opts.mitgelesen ?? new InMemoryMitgelesenRepo(),
    // produkt:20261008:klara-basis: die Klara-Gespräche — Postgres, wenn injiziert, sonst im Speicher.
    klaraGespraeche,
    vormachenRoutinen: opts.vormachenRoutinen ?? new InMemoryRoutinenRepo(),
    sitzungsablage: repos.sessions,
    // produkt:20261010:klara-eigener-kalender — Postgres, wenn injiziert, sonst im Speicher.
    eigenerKalender: opts.eigenerKalender ?? new InMemoryEigenerKalenderRepo(),
    klaraFristen: opts.klaraFristen ?? new InMemoryKlaraFristenRepo(),
    // produkt:20261007:klara-notizen-aufgaben: die Notizen — Postgres, wenn injiziert, sonst im Speicher.
    klaraNotizenRoh: klaraNotizenBasis,
    klaraNotizen: new QuellgeschuetzteKlaraNotizen(klaraNotizenBasis, async (n) => {
      const hatAntwortbezug = !!n.quelle || (n.antwortId !== undefined && n.antwortId !== null);
      const antwortQuellen = hatAntwortbezug
        ? await klaraAntwortAusgabe.notizQuellen(n, klaraGespraeche)
        : [];
      if (!antwortQuellen) return false;
      const konto = await repos.users.findById(n.kontoId);
      if (!konto?.approved) return false;
      const b = n.wissensHerkunft?.besprechung;
      if (b?.quelleNotizId && !(await klaraNotizenBasis.hole(n.kontoId, b.quelleNotizId)))
        return false;
      if (b?.audioId) {
        const audio = await objects.metadata(b.audioId);
        if (
          !audio ||
          audio.lifecycle?.owner !== n.kontoId ||
          audio.lifecycle.purpose !== "klara_audio"
        )
          return false;
      }

      const user = {
        id: konto.id,
        role: konto.role,
        ...(konto.freigabe ? { freigabe: konto.freigabe } : {}),
        spaceLesbar: lesbareSpaces(await spaces.aktuelle(), konto.id),
      };
      for (const q of n.wissensHerkunft?.aussagen.flatMap((a) => a.quellen) ?? []) {
        const quelle = await ko.get(q.id);
        if (!quelle || !darfSehen(user, quelle)) return false;
      }
      return !hatAntwortbezug || klaraAntwortAusgabe.quellenLesbar(n.kontoId, antwortQuellen);
    }),
    // produkt:20261008:klara-aufgaben: die Aufgaben — Postgres, wenn injiziert, sonst im Speicher.
    klaraAufgaben: opts.klaraAufgaben ?? new InMemoryKlaraAufgabeRepo(),
    // produkt:20261007:klara-erinnerungen-kalender: die Erinnerungen — Postgres, wenn injiziert.
    klaraErinnerungen: opts.klaraErinnerungen ?? inMemoryErinnerungAblage(),
    // produkt:20261008:klara-kalender: Anbindungen und Zuordnungen — Postgres, wenn injiziert.
    klaraKalender: opts.klaraKalender ?? new InMemoryKalenderZuordnungRepo(),
    // produkt:20261010:assistenz-name-avatar: die Assistenzprofile — Postgres, wenn injiziert.
    assistenzProfile: opts.assistenzProfile ?? new InMemoryAssistenzProfilRepo(),
    // produkt:20261013:produktbudget-anwender-admin: die Produktbudgets — Postgres, wenn injiziert.
    produktbudget: opts.produktbudget ?? new InMemoryProduktbudgetRepo(),
    // R-0470: der Vektorspeicher — nur, wenn injiziert (Postgres); sonst entscheidet `buildApp`.
    ...(opts.vektorSpeicher ? { vektorSpeicher: opts.vektorSpeicher } : {}),
    // R-0134 / R-1005: der Betreiberschalter — Postgres, wenn injiziert, sonst im Speicher.
    confluenceImportSchalter:
      opts.confluenceImportSchalter ?? new InMemoryConfluenceImportSchalterRepo(),
    // WIKI-BEARBEITUNGSRESERVIERUNG: die Bearbeitungshinweise — Postgres, wenn injiziert, sonst im
    // Speicher.
    bearbeitungen: opts.bearbeitungen ?? new InMemoryBearbeitungsRepo(),
    // Office im Artikel: Postgres, wenn injiziert, sonst im Speicher.
    officeAblage: opts.officeAblage ?? new SpeicherOfficeAblage(),
    // BPA-16: Meetingbezüge — Postgres, wenn injiziert, sonst im Speicher.
    meetingBezuege: opts.meetingBezuege ?? new SpeicherMeetingBezugAblage(),
    // PP-02: Datenpunkte — Postgres, wenn injiziert, sonst im Speicher.
    datenpunkte: opts.datenpunkte ?? new SpeicherDatenpunktAblage(),
    // Kenntnisnahme: Postgres, wenn injiziert, sonst im Speicher. Sagt der Betrieb Haltbarkeit zu
    // (Desktop-Journal), lehnt die Speicherfassung Schreibvorgänge ab — eine angenommene und beim
    // Neustart verlorene Bestätigung wäre schlimmer als eine abgelehnte.
    kenntnisnahmen:
      opts.kenntnisnahmen ??
      new InMemoryKenntnisnahmeRepo(process.env.KLARWERK_DEV_PERSIST === "1"),
    kenntnisnahmeUhr: opts.kenntnisnahmeUhr ?? Date.now,
    // Veröffentlichung: dieselbe Haltbarkeitsregel wie die Kenntnisnahme.
    veroeffentlichungsZustellungen:
      opts.veroeffentlichungsZustellungen ??
      new InMemoryVeroeffentlichungsZustellungRepo(process.env.KLARWERK_DEV_PERSIST === "1"),
    // ADMIN-12: dieselbe Haltbarkeitsregel wie die Zustellungen der Veröffentlichung.
    kommunikation:
      opts.kommunikation ?? new InMemoryKommunikationRepo(process.env.KLARWERK_DEV_PERSIST === "1"),
    // Betroffenenrechte: Postgres, wenn injiziert, sonst im Speicher. Sagt der Betrieb Haltbarkeit
    // zu (Desktop-Journal), lehnt die Speicherfassung Anträge ab — ein angenommener und beim
    // Neustart verlorener Löschantrag wäre schlimmer als ein abgelehnter.
    loeschantraege:
      opts.loeschantraege ?? new InMemoryLoeschantragRepo(process.env.KLARWERK_DEV_PERSIST === "1"),
    datenschutzUhr: opts.datenschutzUhr ?? Date.now,
    // ADMIN-15: Postgres, wenn injiziert, sonst im Speicher — mit derselben Haltbarkeitsregel wie
    // die Kenntnisnahme.
    unternehmen:
      opts.unternehmen ?? new InMemoryUnternehmenRepo(process.env.KLARWERK_DEV_PERSIST === "1"),
    // Verständnisfragen: dieselbe Haltbarkeitsregel wie die Kenntnisnahme.
    verstaendnisfragen:
      opts.verstaendnisfragen ??
      new InMemoryVerstaendnisfragenRepo(process.env.KLARWERK_DEV_PERSIST === "1"),
    // Aufnahme gesamt-bestandsreset (Nacharbeit 2): nur mit Datenbank — ohne Injektion fehlt er.
    ...(opts.bestandsreset ? { bestandsreset: opts.bestandsreset } : {}),
    // JOB 3110 (M2b): DIE VORHANDENEN gecappten Cloud-Clients, weitergereicht — kein zweiter Aufruf
    // der Fabrik. JOB 3134: hinter der Hülle (oben), die je Aufruf den GEWÄHLTEN Anbieter nimmt.
    zurufModell,
    importRuns: repos.importRuns,
    externalSources: repos.externalSources,
    quellabgleich: repos.quellabgleich,
    wordSources: repos.wordSources,
    // R-0169 (Nacharbeit 5): DIESELBE Instanz, die oben in den `LibraryService` gereicht wurde.
    dokumente,
    ko,
    // Aufnahme gesamt-wissen-herkunft: oben gebaut (s. `autorenNamen`), hier unverändert gereicht —
    // mit dem zweiten Faktor (R-0562).
    auth,
    // AUFTRAG-mega20 Block D: die Ankerprüfung des Entwurfs bekommt ihre Auflösung HIER — capture
    // kennt den Objektspeicher nicht (Modulgrenze), die Composition-Root kennt beide. Dieselbe
    // Bewegung wie bei `koConfidentiality` für die Medien-Analyse.
    capture: new CaptureService({
      repo: repos.drafts,
      pruefeVerbrauch: (draft) => pruefeEmailVerbrauch(draft, audit),
      objectExists: async (objectId, draftId) => {
        const ref = await objects.metadata(objectId);
        return !!ref && (!ref.lifecycle?.wordSelection || ref.lifecycle.draftId === draftId);
      },
      // ==========================================================================================
      // JOB 3934 RUNDE 3 — DIE QUELLENSPERRE GILT AUCH FÜR DEN PROMOTE.
      // ==========================================================================================
      //
      // BEFUND (BEN zu Runde 2, selbst gemessen): auf `blocked` und auf der Werksvorgabe
      // `search_on_click` weist `PUT /api/kos/:id` (`action: "add-source"`) eine Quelle mit
      // öffentlicher Adresse UND eine adresslose Quelle ohne Hausbezug mit 403
      // `EXTERNAL_ATTACH_BLOCKED` ab — `POST /api/drafts/:id/promote` speicherte dieselbe Quelle
      // mit 201. „Speichern und einreichen" war damit ein Weg um eine geltende Admin-Entscheidung
      // herum: derselbe semantische Bypass, den mega16 Block A an `add-source` geschlossen hat.
      //
      // HIER VERDRAHTET und nicht in `capture` importiert — dieselbe Bewegung wie `objectExists`
      // eine Zeile darüber: `capture` darf `external-search` nicht kennen (Modulgrenze,
      // dependency-cruiser), die Composition-Root kennt beide.
      //
      // DIE TATSACHEN KOMMEN AUS DENSELBEN QUELLEN WIE AN DER ROUTE (ko-routes.ts:2043-2055), und
      // keine davon kann ein Client beeinflussen:
      //   · die Stufe aus dem Admin-Bestand (`repos.externalKnowledge` — DASSELBE Repo, das
      //     external-routes und ko-routes lesen; ein zweiter Speicher wäre eine zweite Wahrheit),
      //   · die Reichweite aus der Adresse gegen die KONFIGURIERTE Origin-Allowlist (ohne
      //     Konfiguration ist sie leer, und dann ist jede Adresse öffentlich — der fail-closed
      //     Auslieferungszustand),
      //   · der Anker aus der GEPRÜFTEN Ankerlage des Entwurfs, nicht aus dem Feld selbst.
      //
      // WO DIESER WEG VON `add-source` ABWEICHT, ausdrücklich: dort ist „verankert" = „das Dokument
      // hängt an DIESEM Wissensobjekt" (`ko.get(id).attachments`). Hier gibt es das Wissensobjekt
      // noch nicht, und `ko.create` legt keine Anhänge an — die entsprechende serverseitige
      // Tatsache ist deshalb das Original DES ENTWURFS, aus dem dieses Objekt gerade wird. Was
      // dadurch NICHT belegt ist und auch nicht behauptet wird: dass das entstandene Wissensobjekt
      // hinterher auf das Dokument zeigt — es trägt keinen Anhang. Das steht als REST in der
      // Rückgabe.
      //
      // ==========================================================================================
      // JOB 3934 RUNDE 4 — HIER WIRD DAS ORIGINAL GELADEN, UND HIER SITZT DIE SPERRE.
      // ==========================================================================================
      //
      // In Runde 3 stand an dieser Stelle `anchoredToOwnAttachment: ankerGeprueft` — ein von
      // `capture` durchgereichter Wahrheitswert über die blosse EXISTENZ des Objekts. BEN hat
      // gemessen, dass damit die Kennung eines FREMDEN, für den Einreichenden nicht lesbaren
      // Originals die Quellensperre aufhob (Begründung an `ankerGehoertDemEntwurf` oben).
      //
      // JETZT WIRD DAS ORIGINAL WIRKLICH GELADEN, bevor irgendetwas gespeichert wird, und sein
      // HOCHLADENDER entscheidet. Die Stelle ist genau richtig: sie liegt vor `ko.create` und vor
      // `entwurfVerbraucht`, also ist eine Abweisung folgenlos — kein Wissensobjekt, der Entwurf
      // bleibt. Und sie liegt DORT, WO DER OBJEKTSPEICHER IST: `capture` kennt ihn nicht
      // (Modulgrenze), kann die Frage also gar nicht stellen; die Composition-Root kennt beide.
      //
      // DER ZWEITE `objects.metadata`-AUFRUF neben `objectExists` ist bewusst in Kauf genommen. Die
      // zwei Fragen sind VERSCHIEDEN — „gibt es das Original noch?" entscheidet über
      // `MISSING_DRAFT_ANCHOR` und über das Fortsetzen eines Entwurfs, „wem gehört es?" über die
      // Quellensperre. Sie in eine Antwort zu ziehen hiesse, aus der Verlustprüfung wieder einen
      // Berechtigungsbeleg zu machen — genau der Fehler, der hier behoben wird. Er kostet einen
      // Metadatenabruf je Belegstelle MIT Kennung, und nur auf dem Einreich-Weg.
      pruefeBelegstelle: async ({ url, objectId, ankerVorhanden, entwurf }) => {
        const stufe =
          (await repos.externalKnowledge.getStage()) ?? DEFAULT_EXTERNAL_KNOWLEDGE_STAGE;
        const reichweite = classifySourceReach(
          url,
          parseInternalSourceOrigins(process.env.KLARWERK_INTERNAL_SOURCE_ORIGINS),
        );
        // Geladen wird NUR, wenn die Existenzprüfung gelaufen ist und die Belegstelle sich
        // überhaupt auf ein Original beruft — sonst gibt es nichts zu binden, und das Nein steht
        // ohne Abruf fest.
        const original =
          ankerVorhanden && objectId !== undefined ? await objects.metadata(objectId) : undefined;
        const urteil = decideExternalAttach({
          stage: stufe,
          reach: reichweite,
          anchoredToOwnAttachment: ankerGehoertDemEntwurf(original?.lifecycle?.owner, entwurf),
        });
        if (!urteil.allowed) {
          throw quellensperre(stufe, urteil.denial);
        }
      },
    }),
    ask,
    // W3-C (JOB 541 D3): der Belegspeicher wird durchgereicht, weil der Erklaer-Lesepfad ihn
    // braucht. Er ist DASSELBE Repo, das der Schreibweg oben benutzt — ein zweites waere ein
    // zweiter Bestand und damit ein zweiter Wahrheitsort ueber denselben Beleg.
    answerSnapshots: repos.answerSnapshots,
    // produkt:20261010:wissenskreislauf-schliessen: dieselbe Instanz, die der Ask-Dienst liest (oben).
    // Sie trägt seit der Integration auch die Konfliktlesart von R-0256 (`offeneKonfliktArten`).
    validation,
    conflicts,
    overlaps,
    // Pedi 04.07.: Schwellen-Repo direkt durchreichen (Routen + Duplikat-Erkennung nutzen es).
    overlapSettings: repos.overlapSettings,
    library,
    // JOB 3363: dieselbe Kandidaten-Ablage, die `library` oben bekommen hat — kein zweiter Bestand.
    candidates: repos.candidates,
    // SCRUM-117: Output Factory — stateless, nur validierte KOs als Quelle.
    // gesamt-dokumenterzeugung (R-0337): dieselbe Auditablage, damit das Prüfdatum je Quelle aus
    // dem Validierungsnachweis belegt werden kann. Aufnahme gesamt-wissen-herkunft (R-0298):
    // sichtbare Autorennamen im Ausgabedokument.
    output: new OutputService({ koService: ko, audit: repos.auditRepo, autorenNamen }),
    auditLeser: repos.auditRepo,
    // produkt:wettbewerb:20261003:lernplattform: dieselbe Inhaltsquelle wie die Output Factory; die
    // Bilder liest er aus DEMSELBEN Objektspeicher. Die zugelassenen Lernplattformen legt allein
    // der Betreiber fest (`KLARWERK_LMS_EMPFAENGER`); ohne Eintrag ist kein Export möglich.
    lmsExport: new LmsExportService({
      koService: ko,
      medien: async (objectId) => {
        const gespeichert = await objects.read(objectId);
        // Ein Objekt, dessen Inhalt sich nicht als Daten-URL lesen lässt, ist für das Paket so
        // unbrauchbar wie ein fehlendes — derselbe Befund (MEDIA_MISSING), kein halbes Bild.
        const roh = gespeichert ? decodeDataUrl(gespeichert.data) : null;
        if (!gespeichert || !roh) {
          return undefined;
        }
        return {
          mime: gespeichert.ref.mime,
          data: roh.bytes,
          ...(gespeichert.ref.confidentiality
            ? { confidentiality: gespeichert.ref.confidentiality }
            : {}),
        };
      },
      empfaenger: leseLmsEmpfaenger(process.env.KLARWERK_LMS_EMPFAENGER),
    }),
    // SCRUM-120: Management/Kapital — stateless, aggregiert echte Live-Daten.
    management: new ManagementService({
      koService: ko,
      listGaps: () => ask.listGaps(),
      // AUFTRAG-mega76 BLOCK D: ein Konflikt zitiert BEIDE beteiligten Objekte; er zählt nur,
      // wenn beide sichtbar sind — dieselbe Paar-Regel wie /api/conflicts. Die Auflösung der
      // beiden Kennungen kann nur hier passieren: `services/management` kennt den KO-Bestand
      // nicht und soll ihn nicht kennen.
      countOpenConflicts: async (opts) => {
        const offen = await conflicts.unresolved();
        let zaehler = 0;
        for (const fund of offen) {
          const [a, b] = await Promise.all([ko.get(fund.koA), ko.get(fund.koB)]);
          if (a && b && opts.sichtbar(a) && opts.sichtbar(b)) {
            zaehler += 1;
          }
        }
        return zaehler;
      },
      // R-0751 (Nacharbeit 1): dieselbe Paar-Regel, aber mit den beteiligten Kennungen — der
      // Eingang des Prioritätsfaktors „Konfliktdichte" je Kategorie.
      openConflictKoIds: async (opts) => {
        const offen = await conflicts.unresolved();
        const ids: string[] = [];
        for (const fund of offen) {
          const [a, b] = await Promise.all([ko.get(fund.koA), ko.get(fund.koB)]);
          if (a && b && opts.sichtbar(a) && opts.sichtbar(b)) {
            ids.push(a.id, b.id);
          }
        }
        return ids;
      },
      pendingRevalidation: () => lifecycle.pendingRevalidation(),
      busFactor: (opts) => library.busFactor(opts),
      // R-0751 / R-1639 / R-2183 (Nacharbeit 3): gepflegte Bereichsprofile und Ruhestandshorizonte.
      profiles: repos.managementProfiles,
      // R-1657 (Nacharbeit 2): „Lückenerkennung über Reasoner" — das Urteil über die Kennzahlen je
      // Bereich. Die Vertraulichkeit reist als Egress-Bit mit (vertraulich ⇒ keine Cloud). Ein
      // Fehler des Urteilswegs (auch Überlast) wird zur benannten Ursache, nie zum Absturz des Laufs.
      judgeGaps: async (bereiche, confidential) => {
        try {
          const ausgang = await reasoner.judgeKnowledgeGapsOutcome(bereiche, "de", confidential);
          return {
            urteile: ausgang.urteile,
            failure: ausgang.failure ?? null,
            provider: ausgang.provider ?? null,
          };
        } catch {
          return { urteile: null, failure: "model-error", provider: null };
        }
      },
    }),
    // SCRUM-118: externer Such-Proxy (Wikipedia) — optional via Env abschaltbar.
    externalSearch: createExternalSearchFromEnv(),
    lifecycle,
    i18n: new I18nService(),
    // SCRUM-121: interner Objekt-/Attachment-Speicher (In-Memory; Pg/Disk = Folge-Ticket).
    objects,
    // JOB 2706 D1 (R2-30): nur, wenn das Repo die Traegersuche an der Datenquelle kann. Die
    // Methoden sind am `KoRepo` optional (Begruendung dort); hier werden sie durchgereicht, nicht
    // geraten. Ebenso der Schreibstand aus der Ablage.
    ...(repos.koRepo.listAnhangTraeger
      ? { anhangTraeger: repos.koRepo.listAnhangTraeger.bind(repos.koRepo) }
      : {}),
    ...(repos.koRepo.listAnhangTraegerFuer
      ? { anhangTraegerFuer: repos.koRepo.listAnhangTraegerFuer.bind(repos.koRepo) }
      : {}),
    ...(repos.koRepo.anhangSchreibstand
      ? { anhangStand: repos.koRepo.anhangSchreibstand.bind(repos.koRepo) }
      : {}),
    media: new MediaAnalysisService({
      objects,
      // SCRUM-502 R7: der (Cloud-)Whisper-Transkriber durch den Egress-Chokepoint — verweigert
      // vertrauliche Medien per Konstruktion (rejectsConfidential), analog cappedCloud beim Reasoner.
      // SCRUM-502 R8: gecappter Cloud-Transkriber aus der Factory (Egress-Wächter zwingend; roher
      // Client + Credential modul-intern, hier nicht erreichbar). Ohne Schlüssel → undefined (inaktiv).
      // gesamt-ki-freigaberegeln (Ben Nacharbeit 2): der Chokepoint fragt dieselbe zentrale Freigabe
      // für Vertrauliches wie der Dienst — entschieden allein im Reasoner.
      // Aufnahme gesamt-ocr · R-0181: dieselbe Factory liefert bei KLARWERK_LOCAL_TRANSCRIBE_URL den
      // LOKALEN Transkriber (eigener Rechner, kein Ton nach draussen) — er gewinnt vor einem
      // Cloudschlüssel. Ist seine Adresse als lokal bestätigt, trägt er `lokal: true`; dann fragt der
      // Dienst weder die Freigabe für öffentliche KI noch sperrt er Vertrauliches.
      transcriber: createCappedTranscriberFromEnv(process.env, {
        vertraulichFreigegeben: () => reasoner.vertraulicheAusleitungFreigegeben(),
      }),
      // SCRUM-521 (WP2, nacht24): KO-Kontext für die Egress-Entscheidung — die Stufen ALLER KOs,
      // die das Objekt als Anhang tragen (restriktivste gewinnt im Service; ein „intern"
      // hochgeladenes Medium an einem vertraulichen KO bleibt vertraulich). Injizierte Auflösung,
      // damit media von knowledge-object entkoppelt bleibt; Fehler behandelt der Service fail-safe.
      // FUNKE-FIX P2 (bens Sammel-Nacht): Ein genuin FEHLENDES Feld ist der dokumentierte
      // „intern"-Default (SCRUM-415). Ein PRÄSENTER, aber korrupter/unerwarteter Wert wird bewusst
      // UNVERÄNDERT durchgereicht — mediaIsConfidential hebt ihn dann fail-closed auf den höchsten
      // Rang an (kein externer Egress), statt ihn hier still zu „intern" zu glätten.
      koConfidentiality: async (objectId) =>
        (await ko.list({}))
          .filter((k) => (k.attachments ?? []).some((a) => a.objectId === objectId))
          .map((k) => k.confidentiality ?? "intern"),
      // Auftrag gesamt-ki-freigaberegeln: die zentrale Adminfreigabe gilt auch für die
      // Transkription. Durchgereicht wird die Lesart des Kerns, Zeichen für Zeichen wie für Klara
      // (Policyquelle des `KlaraSessionService` unten) — frisch je Analyse, eine Rücknahme wirkt
      // ohne Neustart. Entschieden wird weiter allein in `Reasoner.oeffentlicheKiErlaubt`.
      zentralFreigegeben: () =>
        reasoner.configStatus().taskConfig.kiFreigabe?.oeffentlicheKi === true,
      vertraulichFreigegeben: () => reasoner.vertraulicheAusleitungFreigegeben(),
    }),
    // SCRUM-165: read-only ModelRun-Sicht über dasselbe Protokoll-Repo wie der Reasoner.
    modelRuns: new ModelRunService({
      repo: modelRunProtokoll,
      preisliste: preislisteLesung.preisliste,
      ...(preislisteLesung.fehler ? { preislisteFehler: preislisteLesung.fehler } : {}),
      protokoll: modelRunProtokoll,
    }),
    // FR-AUTH-08/FR-VAL-07: SMTP, wenn konfiguriert; sonst sammelnder Fallback ohne Versand.
    mailer: createMailerFromEnv() ?? new ConsoleMailer(),
    // R-0679 / FR-VAL-07: Geräte-Push nur mit VAPID-Konfiguration; die Abos immer.
    ...pushAusUmgebung(),
    pushAbos: repos.pushAbos,
    // Audit-P3 (SCRUM-397): Gelesen-Status der Glocke — Repo direkt (schmale Modul-API).
    notificationSeen: repos.notificationSeen,
    // SCRUM-414: Regler-Repo direkt durchreichen (Routen nutzen es + Audit).
    externalKnowledge: repos.externalKnowledge,
    // SCRUM-421: Upload-Grenzen-Repo direkt durchreichen (KO-Routen nutzen es + Audit).
    uploadLimits: repos.uploadLimits,
    // R-0773: erfolglose Suchen je Person — Repo direkt für die Bibliotheksroute.
    nulltreffer: repos.nulltreffer,
    // WP-D11: PPTX-Folien → PNG (LibreOffice headless). In Tests/Dev ohne soffice meldet
    // available() ehrlich false (Route → 503); Tests injizieren einen Fake VOR buildApp.
    slideConverter: createSofficeSlideConverter(),
  };
}

// R-0679: der Push-Versand aus der Umgebung — als Teilobjekt, damit `push` ohne Konfiguration
// FEHLT statt `undefined` zu tragen.
function pushAusUmgebung(): { push?: PushSender } {
  const push = createPushFromEnv();
  return push ? { push } : {};
}

// In-Memory-Repos als benannter Satz — von buildServices (Tests/Dev) und der Dev-Persistenz
// (SCRUM-387: Journal-Replay + Journalierung über dieselben Interfaces) gemeinsam genutzt.
export function inMemoryRepos(): AppRepos {
  // JOB 2706 D1: EIN Schreibstand je Bestand — die drei Ablagen teilen ihn, wie sie in Postgres
  // dieselbe Zeile `ko_schreibstand` teilen. Zwei Dienst-Instanzen ueber DIESEM Satz sind zwei
  // Prozesse ueber einer Datenbank; zwei Saetze sind zwei Datenbanken.
  const schreibstand = new Schreibstand();
  return {
    auditRepo: new InMemoryAuditRepo(),
    koRepo: new InMemoryKoRepo(schreibstand),
    kantenRepo: new DeduplizierenderKantenBestand(),
    koVersions: new InMemoryKoVersionRepo(schreibstand),
    // R-1636/R-0248: der Lernverlauf im Speicherbetrieb — hier, damit die Dev-Persistenz ihn journaliert.
    halbwertszeitVerlauf: new InMemoryHalbwertszeitVerlauf(),
    evidence: new InMemoryEvidenceRepo(schreibstand),
    users: new InMemoryUserRepo(),
    sessions: new InMemorySessionRepo(),
    resetTokens: new InMemoryPasswordResetRepo(),
    secondFactors: new InMemorySecondFactorRepo(),
    drafts: new InMemoryDraftRepo(),
    gaps: new InMemoryGapRepo(),
    ratings: new InMemoryRatingRepo(),
    assignments: new InMemoryAssignmentRepo(),
    conflictsRepo: new InMemoryConflictRepo(),
    conflictMemory: new InMemoryConflictMemoryRepo(),
    paarpflichten: new InMemoryPaarpflichtRepo(),
    overlapRepo: new InMemoryOverlapRepo(),
    overlapSettings: new InMemoryOverlapSettingsRepo(),
    managementProfiles: new InMemoryManagementProfileRepo(),
    lifecycleRepo: new InMemoryLifecycleRepo(),
    objects: new InMemoryObjectRepo(),
    candidates: new InMemoryCandidateRepo(),
    // ADMIN-02: dieselbe Laufablage, zusätzlich auflistbar (Importliste, `import-lauf-liste.ts`).
    importRuns: new InMemoryAuflistbareImportRunRepo(),
    externalSources: new InMemoryExternalSourceRepo(),
    quellabgleich: new InMemoryQuellabgleichRepo(),
    wordSources: new MemoryWordSourceRepo(),
    dokumente: new InMemoryDokumentaktenRepo(),
    modelRuns: new InMemoryModelRunRepo(),
    notificationSeen: new InMemoryNotificationSeenRepo(),
    pushAbos: new InMemoryPushAboRepo(),
    assistPresets: new InMemoryAssistPresetRepo(),
    reasonerPolicy: new InMemoryReasonerPolicyRepo(),
    validationSettings: new InMemoryValidationSettingsRepo(),
    externalKnowledge: new InMemoryExternalKnowledgePolicyRepo(),
    uploadLimits: new InMemoryUploadLimitsRepo(),
    nulltreffer: new InMemoryNulltrefferRepo(),
    // W1 Weg A (Auftrag 143): der Answer-Beleg gehört in denselben Repo-Satz wie alles andere —
    // nur so umhüllt ihn die Dev-Persistenz und spielt ihn beim Start aus dem Journal zurück.
    answerSnapshots: new InMemoryAnswerSnapshotRepo(),
  };
}

// In-Memory-Komposition (Tests, Dev ohne Datenbank).
export function buildServices(): AppServices {
  // W3-C1: auch die In-Memory-Komposition schreibt Belege — derselbe Vertrag, andere Haltbarkeit.
  // W1 Weg A: das Repo kommt jetzt aus `inMemoryRepos()`; hier bleibt nichts nachzureichen.
  return assembleServices(inMemoryRepos());
}

// Postgres-Komposition: dieselbe App, alle Repos gegen eine echte Datenbank.
//
// ================================================================================================
// JOB 596 · D9 — HIER, UND NUR HIER, WIRD DIE RESETSPERRE VERDRAHTET.
// ================================================================================================
//
// Die Ownerentscheidung (`00_CONTROL/ENTSCHEIDUNGEN/JOB-596.md`) lautet „zentrale Sperrrichtung"
// statt elf einzeln geänderter Adapter. DIES IST DIESE EINE STELLE: Der rohe Pool wird EINMAL
// umhüllt, und alle 28 Weitergaben unten bekommen die Hülle. Kein Adapter wurde angefasst, keiner
// muss von der Sperre wissen — genau das war der Sinn der Entscheidung.
//
// BEN hat an D8 gerügt, dass der `gatedPool` nur exportiert und nicht verdrahtet war: „damit wirkt
// die zentrale Resetsperre dort nicht, wo die 24 Adapter zugreifen." Das traf. Der Beleg, dass es
// jetzt anders ist, steht in `tests/db-tx/job596-adapter-sperre.test.ts` — er greift über
// `services.objects` auf einen BESTEHENDEN Adapter zu und misst, dass während eines Resets keine
// einzige Nutzanweisung die Datenbank erreicht.
//
// WER DEN ROHEN POOL WEITER BRAUCHT — und warum das kein zweiter Weg ist:
//
//   · `migrate(pool)` und `migrateAuthTokensAtRest(pool)` in `server.ts:23/:27` laufen VOR diesem
//     Aufruf, beim Start, bevor irgendein Reset laufen kann. Sie nehmen den rohen Pool und dürfen
//     das: Ein Schemalauf, der sich an einer Resetsperre abwiese, käme nie durch den Start.
//   · `fuehreBestandsresetAus()` nimmt den ROHEN Pool (s. `services/db-tx/src/bestandsreset.ts`) —
//     sonst nähme der Reset die GETEILTE Sperre seiner eigenen Kapselung und stünde sich mit der
//     EXKLUSIVEN selbst im Weg. Der Fall `R1` in `gated-pool.test.ts` hält das fest.
//
// Beide sind benannte Ausnahmen mit Grund, kein belassener Parallelweg: Nach dem Start hat kein
// Adapter mehr einen Weg an der Hülle vorbei.
export function buildPgServices(rohPool: Pool): AppServices {
  const pool = gatedPool(rohPool);
  const services = assembleServices(
    {
      auditRepo: new PgAuditRepo(pool),
      koRepo: new PgKoRepo(pool),
      kantenRepo: new PgKantenRepo(pool),
      koVersions: new PgKoVersionRepo(pool),
      // R-1636/R-0248: der Lernverlauf überlebt Neustarts — sonst begänne er nach jedem Start neu.
      halbwertszeitVerlauf: new PgHalbwertszeitVerlauf(pool),
      evidence: new PgEvidenceRepo(pool),
      users: new PgUserRepo(pool),
      sessions: new PgSessionRepo(pool),
      resetTokens: new PgPasswordResetRepo(pool),
      secondFactors: new PgSecondFactorRepo(pool),
      drafts: new PgDraftRepo(pool),
      gaps: new PgGapRepo(pool),
      ratings: new PgRatingRepo(pool),
      assignments: new PgAssignmentRepo(pool),
      conflictsRepo: new PgConflictRepo(pool),
      conflictMemory: new PgConflictMemoryRepo(pool),
      // G2: Paarpflichten überleben den Neustart und werden danach wiederaufgenommen.
      paarpflichten: new PgPaarpflichtRepo(pool),
      // Berater-Konzept Duplikate 04.07. (Stufe D3b): Überschneidungs-Einträge persistent.
      overlapRepo: new PgOverlapRepo(pool),
      // Pedi 04.07.: Anzeige-Schwelle persistent.
      overlapSettings: new PgOverlapSettingsRepo(pool),
      managementProfiles: new PgManagementProfileRepo(pool),
      lifecycleRepo: new PgLifecycleRepo(pool),
      // SCRUM-155: Object-Store jetzt persistent (Attachment-/Evidence-Originale überleben Neustart).
      objects: new PgObjectRepo(pool),
      // SCRUM-157: Import-/Source-Review-Queue persistent (Review-Stand überlebt Neustart).
      candidates: new PgCandidateRepo(pool),
      // W2-A/148: Laufdomaene persistent — ein Lauf muss einen Neustart ueberleben, sonst waere
      // „haengend in QUEUED" nach jedem Neustart ununterscheidbar von „nie gestartet".
      // ADMIN-02: dieselbe Tabelle, zusätzlich auflistbar (Importliste, `import-lauf-liste.ts`).
      importRuns: new PgAuflistbareImportRunRepo(pool),
      externalSources: new PgExternalSourceRepo(pool),
      quellabgleich: new PgQuellabgleichRepo(pool),
      wordSources: new PgWordSourceRepo(pool),
      // R-0169 (Nacharbeit 5): die Fassungen der internen Dokumentakte (DOKUMENTAKTE_SCHEMA).
      dokumente: new PgDokumentaktenRepo(pool),
      // SCRUM-164: ModelRun-Protokoll persistent (KI-Aufrufe nachvollziehbar).
      modelRuns: new PgModelRunRepo(pool),
      // Audit-P3 (SCRUM-397): Gelesen-Status der Glocke persistent.
      notificationSeen: new PgNotificationSeenRepo(pool),
      // R-0679: Geräteabos für Push persistent.
      pushAbos: new PgPushAboRepo(pool),
      // SCRUM-386: kundeneigene KI-Assist-Presets persistent.
      assistPresets: new PgAssistPresetRepo(pool),
      // SCRUM-525 P.5 (WP6): KI-Zuordnung (Policy) persistent — überlebt Neustart/Deploy.
      reasonerPolicy: new PgReasonerPolicyRepo(pool),
      // SCRUM-395: Standard-Prüferanzahl persistent.
      validationSettings: new PgValidationSettingsRepo(pool),
      // SCRUM-414: externe-Wissensabfrage-Regler persistent.
      externalKnowledge: new PgExternalKnowledgePolicyRepo(pool),
      // SCRUM-421: Upload-Grenzen persistent.
      uploadLimits: new PgUploadLimitsRepo(pool),
      // R-0773: erfolglose Suchen je Person, Tabelle `ask_nulltreffer` (ASK_SCHEMA).
      nulltreffer: new PgNulltrefferRepo(pool),
      // W3-C1 (Auftrag 76): der Answer-Beleg gegen die echte Datenbank. Die Tabellen
      // `answer_records` und `answer_snapshots` stehen seit Freeze 61 im Migrationsweg.
      // W1 Weg A (Auftrag 143): er steht jetzt bei den übrigen Repos statt in den Optionen —
      // dieselbe Stelle, dieselbe Regel, in allen drei Kompositionen.
      answerSnapshots: new PgAnswerSnapshotRepo(pool),
    },
    {
      // SCRUM-523 P.3 (WP-A2): EIN echter Pg-Pool (derselbe, mit dem PgKoRepo/PgAuditRepo oben
      // verdrahtet sind) → purgeKo kann repo.delete + audit.record in EINER echten Transaktion
      // ausführen (services/db-tx). Ohne diesen Zweig (InMemory/Dev-Journal) bleibt der sequentielle
      // Fallback aktiv (s. KoService.purgeKo).
      withTx: (fn) => withPgTx(pool, fn),
      // G27: die revisionsgebundene Suchprojektion liegt in DERSELBEN Datenbank wie der Bestand
      // (dedizierte Kundeninstanz = ein Datenraum). Kein zweiter Dienst, kein geteilter Cache,
      // keine kundenübergreifende Ablage.
      searchProjections: new PgKoSearchProjectionRepo(pool),
      // W1 S4: Klara-Sitzungen und Zustimmungen liegen in DERSELBEN Datenbank wie der
      // Bestand — kein zweiter Dienst, keine kundenübergreifende Ablage.
      klaraSessions: new PgKlaraSessionRepo(pool),
      // JOB 3326: die Lesevarianten liegen in DERSELBEN Datenbank wie der Bestand (dedizierte
      // Kundeninstanz = ein Datenraum) — kein zweiter Dienst, keine kundenübergreifende Ablage.
      lesevarianten: new PgLesevariantenRepo(pool),
      // JOB 4156: die Gesamtanweisungen liegen in DERSELBEN Datenbank wie die Wissenseinträge, auf
      // deren Fassungen ihre Bausteine zeigen. Mit dieser Zeile überlebt eine zusammengestellte
      // Anweisung samt Reihenfolge, Prüfständen und Entscheidung den Serverneustart; ohne sie
      // fiele `assembleServices` auch im Postgres-Betrieb auf den flüchtigen Rückfall zurück —
      // und niemand sähe es, weil beide denselben Port füllen. Die drei Tabellen legt `migrate()`
      // an (`db.ts`, `GESAMTANWEISUNG_SCHEMA`).
      anweisungen: new PgAnweisungRepo(pool),
      // JOB 3578: die Markenwahl liegt in DERSELBEN Datenbank wie der Bestand — kein zweiter
      // Dienst, keine Datei auf der Platte, keine kundenübergreifende Ablage. Mit dieser Zeile
      // überlebt die vom Administrator gesetzte Firmen-CI Neustart und Deploy; ohne sie fiele
      // `assembleServices` auch im Postgres-Betrieb auf die flüchtige In-Memory-Ablage zurück.
      brandingSettings: new PgBrandingSettingsRepo(pool),
      produktwissen: new PgProduktwissen(pool),
      // Firmenwörterbuch: jede Fassung eines Begriffs liegt in DERSELBEN Datenbank wie der Bestand
      // (eine Kundeninstanz = ein Datenraum) und überlebt Neuladen, Neustart und Deploy.
      begriffe: new PgBegriffeRepo(pool),
      // produkt:20261007:spaces: Spaces und ihre Fassungen liegen in derselben Datenbank wie der
      // Bestand und überleben Neuladen, Neustart und Deploy.
      spaces: new PgSpacesRepo(pool),
      // produkt:20261007:interner-chat: Gespräche und Nachrichten überleben Neuladen, Neustart und
      // Deploy (`CHAT_SCHEMA`, angelegt von `migrate()`).
      chat: new PgChatRepo(pool),
      // produkt:20261007:artikel-gemeinsam: gemeinsame Entwürfe überleben Neuladen, Neustart und
      // Deploy, und mehrere App-Prozesse sehen denselben (`GEMEINSAMER_ENTWURF_SCHEMA`).
      gemeinsameEntwuerfe: new PgGemeinsamerEntwurfRepo(pool),
      // produkt:20261009:admin-teams: Teamfassungen überleben Neuladen, Neustart und Deploy
      // (`TEAMS_SCHEMA`, angelegt von `migrate()`).
      teams: new PgTeamsRepo(pool),
      teamassistentRepo: new PgTeamassistentRepo(pool),
      teamworkflowRepo: new PgTeamworkflowRepo(pool),
      workflowLaufRepo: new PgWorkflowLaeufe(pool),
      // produkt:20261007:templates-default: Vorlagen, Standards, Space-Vorgaben, Nutzung und
      // Begriffe überleben Neuladen, Neustart und Deploy (`VORLAGEN_SCHEMA`, angelegt von `migrate()`).
      vorlagen: new PgVorlagenAblage(pool),
      // produkt:20261007:ownership-uebergabe: die Nachfolge bei Befristung überlebt Neustart und
      // Deploy (`VERANTWORTUNG_NACHFOLGE_SCHEMA`, angelegt von `migrate()`).
      verantwortungNachfolge: new PgNachfolgeRepo(pool),
      // PMO-FEA-0003: ein hinterlegtes Foto überlebt Neustart und Deploy; der Widerruf löscht die
      // Zeile in derselben Datenbank (`LIVEWALL_FOTO_SCHEMA`, angelegt von `migrate()`).
      livewallFotos: new PgLiveWallFotoRepo(pool),
      // R-1034 / FR-I18N-02: gepflegte Oberflächentexte und angelegte Sprachen überleben Neustart
      // und Deploy (`UEBERSETZUNGEN_SCHEMA`, angelegt von `migrate()`).
      uebersetzungen: new PgUebersetzungRepo(pool),
      // R-0466: Gedächtniseinträge überleben Neustart und Deploy bis zu ihrer Frist; Löschen und
      // Fristablauf entfernen die Zeile in derselben Datenbank (`GEDAECHTNIS_SCHEMA`).
      gedaechtnis: new PgGedaechtnisRepo(
        pool,
        process.env.KLARWERK_GEDAECHTNIS_LOESCHJOURNAL
          ? new GedaechtnisLoeschjournal(process.env.KLARWERK_GEDAECHTNIS_LOESCHJOURNAL)
          : undefined,
      ),
      // R-0468: dieselbe Datenbank, unveränderliche Fassungen der Instanzregeln.
      verhaltensartefakte: new PgVerhaltensartefaktRepo(pool),
      // R-1656: die Paarzahlen überleben Neustart und Deploy (`MITGELESEN_SCHEMA`).
      mitgelesen: new PgMitgelesenRepo(pool),
      // produkt:20261008:klara-basis: ein Klara-Gespräch überlebt Neuladen, erneute Anmeldung,
      // Neustart und Deploy (`KLARA_GESPRAECH_SCHEMA`, angelegt von `migrate()`).
      klaraGespraeche: new PgKlaraGespraechRepo(pool),
      vormachenRoutinen: new PgRoutinenRepo(pool),
      // produkt:20261010:klara-eigener-kalender: ein interner Termin und die Sichtwahl überleben
      // Neuladen, Neustart und Deploy (`EIGENER_KALENDER_SCHEMA`, angelegt von `migrate()`).
      eigenerKalender: new PgEigenerKalenderRepo(pool),
      klaraFristen: new PgKlaraFristenRepo(pool),
      // produkt:20261007:klara-notizen-aufgaben: eine Notiz überlebt erneute Anmeldung, Neustart und
      // Deploy (`KLARA_NOTIZ_SCHEMA`, angelegt von `migrate()`).
      klaraNotizen: new PgKlaraNotizRepo(pool),
      // produkt:20261008:klara-aufgaben: eine Aufgabe überlebt Neuladen, erneute Anmeldung,
      // Neustart und Deploy (`KLARA_AUFGABE_SCHEMA`, angelegt von `migrate()`).
      klaraAufgaben: new PgKlaraAufgabeRepo(pool),
      // produkt:20261007:klara-erinnerungen-kalender: Erinnerung, Fälligkeit, Läufe und zugestellte
      // Meldungen überleben geschlossenes Gespräch, Neustart und Deploy (`KLARA_ERINNERUNG_SCHEMA`).
      klaraErinnerungen: pgErinnerungAblage(pool),
      // produkt:20261008:klara-kalender: Anbindungen, Zuordnungen, Anbieterfassungen, Sperrmarken und
      // offene Entscheidungen überleben Neustart und Deploy (`KLARA_KALENDER_SCHEMA`, von `migrate()`).
      klaraKalender: new PgKalenderZuordnungRepo(pool),
      // produkt:20261010:assistenz-name-avatar: Name, Avatar und Ersteinrichtung überleben Neuladen,
      // erneute Anmeldung, zweites Gerät und Deploy (`ASSISTENZ_PROFIL_SCHEMA`, von `migrate()`).
      assistenzProfile: new PgAssistenzProfilRepo(pool),
      // produkt:20261013:produktbudget-anwender-admin: Einstellung, Buchungen und Provenienz der
      // Produktbudgets überleben Neustart und Deploy (`PRODUKTBUDGET_SCHEMA`, von `migrate()`).
      produktbudget: new PgProduktbudgetRepo(pool),
      // R-0470: die Vektoren des Textprüfungs-Vorfilters überleben Neustart und Deploy
      // (`EMBEDDING_SCHEMA`, angelegt von `migrate()`); die Endlöschung entfernt die Zeile.
      vektorSpeicher: new PgEmbeddingStore(pool),
      // R-0134 / R-1005: der Betreiberschalter überlebt Neustart und Deploy — sonst stünde ein
      // ausgeschalteter Import nach dem nächsten Neustart still wieder auf „an".
      confluenceImportSchalter: new PgConfluenceImportSchalterRepo(pool),
      // WIKI-BEARBEITUNGSRESERVIERUNG: die Bearbeitungshinweise liegen in DERSELBEN Datenbank. Nur
      // so sehen mehrere App-Prozesse derselben Instanz denselben Hinweis — und die Uhr, die über
      // Ablauf und Erneuerung entscheidet, ist die der Datenbank, nicht die eines Prozesses.
      bearbeitungen: new PgBearbeitungsRepo(pool),
      // Office im Artikel: Editor-Sitzungen und gesicherte Konfliktstände überleben Neustart und
      // Deploy (`OFFICE_ABLAGE_SCHEMA`).
      officeAblage: new PgOfficeAblage(pool),
      // BPA-16: Meetingbezüge überleben Neustart und Deploy (`MEETING_DOKUMENTBEZUG_SCHEMA`).
      meetingBezuege: new PgMeetingBezugAblage(pool),
      // PP-02: Datenpunkte überleben Neustart und Deploy (`PRAESENTATION_DATEN_SCHEMA`).
      datenpunkte: new PgDatenpunktAblage(pool),
      // Kenntnisnahme: Anforderungen und Bestätigungen überleben Neuladen, Neuanmeldung und Neustart.
      kenntnisnahmen: new PgKenntnisnahmeRepo(pool),
      // Veröffentlichung: die Zustellungen überleben Neuladen, Neuanmeldung und Neustart.
      veroeffentlichungsZustellungen: new PgVeroeffentlichungsZustellungRepo(pool),
      // ADMIN-12: Regelfassungen, persönliche Abwahlen und Zustellstatus überleben Neuladen,
      // Neustart und Deploy (`KOMMUNIKATION_SCHEMA`, angelegt von `migrate()`).
      kommunikation: new PgKommunikationRepo(pool),
      // Betroffenenrechte: Löschanträge überleben Neuladen, Neustart und die Löschung des Kontos,
      // das sie betreffen — sie sind der Nachweis über die Bearbeitung.
      loeschantraege: new PgLoeschantragRepo(pool),
      // ADMIN-15: Profil- und Richtlinienfassungen samt Handlungsprotokoll überleben Neuladen,
      // Neustart und Deploy (`UNTERNEHMEN_SCHEMA`, angelegt von `migrate()`).
      unternehmen: new PgUnternehmenRepo(pool),
      // Verständnisfragen: Fragensatzversionen und Ergebnisse überleben Neuladen, Neustart und
      // Deploy (`VERSTAENDNISFRAGEN_SCHEMA`, angelegt von `migrate()`).
      verstaendnisfragen: new PgVerstaendnisfragenRepo(pool),
      // Aufnahme gesamt-bestandsreset (Nacharbeit 2): der administrative Aufruf des Resets. Er
      // bekommt den ROHEN Pool — die zweite benannte Ausnahme aus dem Kopf dieser Funktion.
      bestandsreset: pgBestandsresetDienst(rohPool),
    },
  );
  services.readiness = datenbankBereitschaft(pool);
  return services;
}

// Weg 3: baut den semantischen Vorfilter NUR, wenn KLARWERK_DUP_PREFILTER=1|true gesetzt ist —
// Standard AUS (heutiges „jeder gegen jeden" bleibt Default). Ohne einsatzbereiten Provider (z. B.
// Modus cloud/local noch nicht verdrahtet) → ehrlich undefined statt Fake. topK aus
// KLARWERK_DUP_PREFILTER_TOPK (Default 25).
//
// R-0470: der Speicher kommt herein — im Postgres-Betrieb der dauerhafte (`PgEmbeddingStore`),
// sonst der In-Memory-Speicher. Er wird in `gesicherterVektorspeicher` gehüllt: jede Ablage, auch
// die des Einreichewegs, prüft danach das lebende Objekt und entfernt einen Vektor, den es nicht
// mehr tragen darf.
function createSemanticPrefilterFromEnv(
  speicher: EmbeddingStore,
  ko: Pick<KoService, "get">,
  // Ben, Nacharbeit 5: reiht ein Objekt ein, dessen eben abgelegter Text schon überholt ist.
  nachfuehren: (koId: string) => void,
): SemanticPrefilter | undefined {
  const flag = process.env.KLARWERK_DUP_PREFILTER;
  if (flag !== "1" && flag !== "true") {
    return undefined;
  }
  // AW-12: `KLARWERK_EMBEDDING_PROVIDER=local` nimmt den internen Weg — er entsteht nur für eine
  // bestätigte On-Prem-Adresse (`createLocalEmbeddingClientFromEnv`), sonst gibt es keinen Embedder.
  const embedder = createEmbeddingProviderFromEnv(process.env, {
    lokal: createLocalEmbeddingClientFromEnv(process.env),
  });
  if (!embedder) {
    return undefined;
  }
  const rawTopK = Number(process.env.KLARWERK_DUP_PREFILTER_TOPK);
  const topK = Number.isInteger(rawTopK) && rawTopK > 0 ? rawTopK : 25;
  // SCRUM-498 B2 (Fix): embed() durch den prozess-globalen Embed-Cap führen, damit der Prefilter den
  // Cap nicht umgeht. Bei Normallast (und mit dem Stub) ein No-Op → Prefilter-Verhalten bit-gleich.
  return {
    embedder: cappedEmbeddingProvider(embedder),
    store: gesicherterVektorspeicher(speicher, ko, nachfuehren),
    topK,
  };
}

// Gemeinsamer globaler Fehlerweg: bekannte Modellkapazität und Klara-Zustimmung behalten
// ihren festen Vertrag; unerwartete Fehler gehen durch dieselbe Maskierung wie sendError.
// Fastifys eigene Validierungs-4xx bleiben erhalten.
export function modelBusyErrorHandler(
  error: FastifyError,
  _request: FastifyRequest,
  reply: FastifyReply,
): void {
  if (error instanceof ModelCapacityError) {
    reply
      .code(503)
      .header("Retry-After", String("retryAfterSeconds" in error ? error.retryAfterSeconds : 1))
      .send({
        error: "MODEL_BUSY",
        message: "KI-Modell derzeit ausgelastet. Bitte in Kürze erneut versuchen.",
      });
    return;
  }
  // R-0590 · Ben nacharbeit-1: eine Klara-Antwort unter Zustimmung, deren zugestimmter Anbieter nicht
  // geantwortet hat, wird nicht ersatzweise anders beantwortet — und die Fläche erfährt den Grund.
  // 409 wie die übrigen Sperren des Zustimmungswegs; `error` trägt die Kennung (das Feld, das der
  // Client auf `ApiError.code` abbildet), `reason` den benannten Grund. Kein Nutzertext.
  if (error instanceof KlaraAusweichwegGesperrtFehler) {
    reply.code(409).send({
      error: "KLARA_AUSWEICHWEG_GESPERRT",
      reason: error.grund,
      message: error.message,
    });
    return;
  }
  // Fastifys eigene Eingabevalidierung behält ihren 4xx-Vertrag. Alle unerwarteten Fehler
  // laufen durch dieselbe Maskierung wie abgefangene Routenfehler, auch technische Großcodes.
  if (
    error.statusCode !== undefined &&
    error.statusCode >= 400 &&
    error.statusCode < 500 &&
    error.code?.startsWith("FST_ERR_")
  ) {
    reply.send(error);
    return;
  }
  sendError(reply, error);
}

// ================================================================================================
// JOB 1113 / JOB-947-B3 — DIE BEIDEN BENANNTEN QUELLEN FÜR /health
// ================================================================================================

/**
 * Was ausgegeben wird, wenn der Deploy-Commit nicht bekannt ist.
 *
 * Ehrlich und ausdrücklich: **nie ein erfundener Hash, nie ein Platzhalter, der wie einer aussieht.**
 * Ein unbekannter Stand ist eine Information; ein falscher wäre eine Falschaussage.
 */
export const BUILD_UNBEKANNT = "unbekannt";

/** Die EINE Umgebungsvariable, aus der der Deploy-Commit kommt. Der Name ist Teil des Vertrags. */
export const BUILD_COMMIT_ENV = "KLARWERK_BUILD_COMMIT";

// Ein Git-Objektname: 7 bis 40 hexadezimale Zeichen. Alles andere ist KEIN Commit.
const COMMIT_RE = /^[0-9a-f]{7,40}$/i;

/**
 * Der Deploy-Commit aus der benannten Quelle — oder ehrlich `unbekannt`.
 *
 * Die Formprüfung ist kein Zierat: eine halb verdrahtete Auslieferungskette reicht gern einen
 * Branchnamen, ein `latest` oder einen uneingesetzten `$SOURCE_COMMIT` durch. Das als Deploy-Commit
 * auszugeben wäre derselbe Fehler wie ein erfundener Hash — nur unauffälliger. Wer den Wert setzt,
 * setzt ihn richtig oder gar nicht.
 *
 * ABSICHTLICH KEINE PLATTFORM-AUTOMATIK: der Baum kennt (gemessen) keine Commit-Variable, und JOB
 * 947 warnt ausdrücklich davor, Plattformverhalten zu behaupten, das nie gemessen wurde. Deshalb
 * genau EIN Name, den die Auslieferung selbst setzen muss.
 */
export function buildCommit(env: NodeJS.ProcessEnv = process.env): string {
  const roh = (env[BUILD_COMMIT_ENV] ?? "").trim();
  return COMMIT_RE.test(roh) ? roh : BUILD_UNBEKANNT;
}

/**
 * R-0851 (aufnahme:20260922:gesamt-kundenbetrieb): die Identität dieser Instanz — die öffentliche
 * Adresse, unter der sie sich selbst kennt (`APP_BASE_URL`, nur Schema, Host und Port).
 *
 * Jede Kundeninstanz MUSS diese Adresse setzen (`docker-compose.prod.yml`), und sie ist je Instanz
 * eine andere. Der Instanzabgleich (`scripts/betrieb/instanzabgleich.mjs`) vergleicht sie mit der
 * Adresse, unter der er die Instanz erreicht hat: antwortet dort eine Instanz, die sich anders kennt,
 * ist das eine Abweichung und kein „gleich". Fehlt der Wert oder ist er keine http(s)-Adresse, steht
 * hier ehrlich `unbekannt` — Pfad, Abfrage und Zugangsdaten der Adresse werden nie ausgegeben.
 */
export function instanzAdresse(env: NodeJS.ProcessEnv = process.env): string {
  const roh = (env.APP_BASE_URL ?? "").trim();
  if (!roh) return BUILD_UNBEKANNT;
  try {
    const adresse = new URL(roh);
    return adresse.protocol === "http:" || adresse.protocol === "https:"
      ? adresse.origin
      : BUILD_UNBEKANNT;
  } catch {
    return BUILD_UNBEKANNT;
  }
}

// Einmal gelesen, dann gemerkt: die Datei ändert sich zur Laufzeit nicht, und /health soll keine
// Plattenzugriffe pro Anfrage machen.
let versionGemerkt: string | null = null;

/**
 * Die Version aus `package.json` — der einzigen Versionsquelle, die im Produktionsimage existiert.
 *
 * WARUM NICHT `apps/web/src/version.ts`, wo `APP_VERSION` steht: `Dockerfile:37-38` kopiert in die
 * Laufzeitstufe ausschliesslich `services` und `apps/web/dist`. **`apps/web/src` ist im Image nicht
 * vorhanden** — ein Import von dort bräche den Container beim Start. `package.json` liegt dort
 * (`Dockerfile:33`). Die Quelle ist damit gemessen, nicht gewählt.
 *
 * Dass beide Stellen dieselbe Nummer tragen, erzwingt `tests/app/health-version-commit.test.ts`;
 * ohne diesen Wächter wäre `package.json` eine zweite Wahrheit statt einer Kopie.
 */
export function buildVersion(): string {
  if (versionGemerkt !== null) {
    return versionGemerkt;
  }
  try {
    const roh = readFileSync(new URL("../../../package.json", import.meta.url), "utf8");
    const wert = (JSON.parse(roh) as { version?: unknown }).version;
    versionGemerkt = typeof wert === "string" && wert.trim() !== "" ? wert.trim() : BUILD_UNBEKANNT;
  } catch {
    // Eine unlesbare oder kaputte package.json macht den Server nicht krank — sie macht die
    // Versionsangabe ehrlich unbekannt.
    versionGemerkt = BUILD_UNBEKANNT;
  }
  return versionGemerkt;
}

// ================================================================================================
// JOB 2661 — WAS ENTSCHIEDEN WURDE, MUSS MAN NACHLESEN KÖNNEN. OHNE EINEN NAMEN IM PROTOKOLL.
// ================================================================================================
//
// DER BEFUND (Code-Review 28.08., Befund 16): `Fastify({ trustProxy })` wurde ohne `logger` gebaut.
// `request.log`/`app.log` waren wirkungslose Attrappen; achtzehn Logaufrufe im Produktcode fielen
// ins Nichts — darunter die KA4-Einwilligungsentscheidung, der maskierte interne Betriebsfehler
// (`http.ts:125`) und der Reset-Mail-Fehler (`../../auth/src/routes.ts:382`).
//
// ------------------------------------------------------------------------------------------------
// ZWEI ROTE DURCHGÄNGE STECKEN IN DIESEM BLOCK. BEIDE BEFUNDE WAREN RICHTIG.
// ------------------------------------------------------------------------------------------------
//
// D1 gab `message` und `stack` als freien Text aus, nur durch `sanitizeLogText` gereicht. Der
// Sanitizer erkennt Secret-FORMEN, keine Namen — ein Mailer-Fehler trug die Adresse ins Protokoll.
//
// D2 schloss diese beiden Kanäle und öffnete einen dritten, subtileren. BEN wörtlich:
//
//   > „Der verlangte zwoelfstellige `abdruck` ist der deterministische SHA-256-Praefix GENAU
//   > DERSELBEN Meldung. Die Rueckgabe beschreibt selbst, dass ein vermuteter Text lokal gehasht
//   > und im Log bestaetigt werden kann. Die Behauptung, der Abdruck sei deshalb unschaedlich, ist
//   > eine UNBEWIESENE HYPOTHESE."
//
// Das trifft zu, und es trifft mich doppelt: Ich hatte diese Bestätigungsmöglichkeit in D2 als
// NUTZEN beschrieben („Bestätigung ohne Preisgabe"). Ein ungesalzener Hash über personenbezogenen
// Text ist kein Datenschutz, sondern eine Prüfsumme dafür. Wer den Namen rät, bekommt ihn bestätigt
// — und bei einer Meldung mit eingesetzter E-Mail-Adresse ist der Raum der Vermutungen klein.
//
// BENs zweiter Halbsatz wiegt genauso schwer: „Bei Meldungen mit eingesetzten Personenwerten
// gruppiert er ausserdem NICHT die Fehlerursache, sondern verschiedene Meldungstexte." Der Abdruck
// erfüllte also nicht einmal seinen eigenen Zweck.
//
// DESHALB IST ER GANZ WEG, und nicht gesalzen. Ein Salt hätte das Raten beendet, aber die falsche
// Gruppierung geblieben: Zwei Ausfälle derselben Ursache mit verschiedenen Adressen im Text hätten
// weiterhin verschiedene Abdrücke ergeben. Was gruppiert, ist die STELLE IM CODE, nicht der Text —
// und die steht ohnehin schon da. Der Gruppierungsschlüssel ist `herkunft` + `code` + `type`;
// er ist bei gleicher Ursache gleich, unabhängig davon, welcher Wert eingesetzt war. Das ist
// besser als der Abdruck es je war.

/** Die EINE Umgebungsvariable, aus der die Logstufe kommt. Der Name ist Teil des Vertrags. */
export const LOG_LEVEL_ENV = "KLARWERK_LOG_LEVEL";

/** Ohne gesetzte Variable wird geloggt — ein stiller Default wäre der Befund von neuem. */
export const LOG_STANDARDSTUFE = "info";

/** Die Stufen, die pino kennt. Alles andere ist ein Tippfehler und darf den Start nicht kosten. */
const LOG_STUFEN = ["fatal", "error", "warn", "info", "debug", "trace", "silent"] as const;

/** Wohin eine Logzeile geht. Genau die Teilmenge von `NodeJS.WritableStream`, die pino braucht. */
export type LogSenke = { write(zeile: string): void };

/**
 * Was anstelle von Fehlertext und Stack im Protokoll steht.
 *
 * Ein sprechender Platzhalter statt eines leeren Feldes: Wer die Zeile liest, soll sehen, dass hier
 * NICHTS FEHLT, sondern dass etwas ABSICHTLICH nicht dasteht — und wo die Ersatzauskunft liegt.
 */
export const ERR_TEXT_UNTERDRUECKT = "[unterdrueckt: code/herkunft/type tragen die Auskunft]";

/** Der Ersatz für einen Wert, der nicht auf der Erlaubnisliste steht. */
export const ERR_UNBEKANNT = "UNBEKANNT";

/** Der Ersatz für einen Fehler, der gar keinen Code trägt — auch er bekommt einen stabilen. */
export const ERR_OHNE_CODE = "OHNE_CODE";

// ================================================================================================
// JOB 2661 D3 — DIE ERLAUBNISLISTE IST JETZT WIRKLICH EINE.
// ================================================================================================
//
// BEN wörtlich: „Der vorgelegte Serializer uebernimmt `fehler.name` DIREKT, uebernimmt jedes
// stringfoermige `fehler.code` DIREKT … Damit haengt Log-Inhalt weiterhin von freien Fehlerwerten
// ab." Auch das trifft zu: Wer einen Fehler mit `name = "Anna Meier"` oder
// `code = "ANNA_MEIER_KRANK"` erzeugt, schrieb ihn ungeprüft ins Protokoll.
//
// Beide Felder werden deshalb gegen benannte Mengen geprüft. Was nicht daraufsteht, wird zu
// `UNBEKANNT` — fail-closed, und die `herkunft` sagt trotzdem, WO es passiert ist.
//
// DIE LISTEN WACHSEN NICHT STILL: `build-app.test.ts` erhebt beide aus dem Quelltext und meldet,
// was fehlt. Kommt eine neue Fehlerklasse in den Baum, wird der Test rot und jemand entscheidet,
// ob sie ins Protokoll darf — dasselbe Muster wie das Klara-Regressionsinventar.

/** Die Fehlerklassen des Hauses plus die JavaScript-Standardklassen. */
export const ERLAUBTE_FEHLERTYPEN: ReadonlySet<string> = new Set([
  // JavaScript
  "Error",
  "TypeError",
  "RangeError",
  "SyntaxError",
  "ReferenceError",
  "AggregateError",
  "EvalError",
  "URIError",
  // Haus (erhoben aus `class …Error extends` unter `services/`)
  "AskError",
  "AuthError",
  "BestandsresetGesperrtError",
  "BestandsresetLaeuftError",
  "CaptureError",
  // JOB 3353 B: aus `services/reasoner/src/service.ts` — der Lauf, den die Vertraulichkeit ohne
  // zulässigen Anbieter gelassen hat. ENTSCHEIDUNG: der Name darf ins Protokoll. Er ist die
  // Betriebsauskunft, die den Unterschied zwischen „Schutzregel hat gegriffen" und „etwas ist
  // kaputt" überhaupt erst nachlesbar macht — und er trägt, wie die Nachbarn hier, ausschliesslich
  // seinen Klassennamen, keinen Nutzertext.
  "ConfidentialCloudBlockedError",
  "ConfidentialEgressError",
  "ConflictError",
  // JOB 2702 D1: aus JOB 2683 (Confluence-Zeitgrenzen, services/confluence/src/rest-client.ts:75) —
  // eingebaut nach 2661, vom Waechter unten als fehlend gemeldet, Entscheidung des Kopfs: Eintrag.
  "ConfluenceRequestError",
  // R-0163: der Nicht-2xx-Status des Confluence-Clients (services/confluence/src/rest-client.ts),
  // seit dem Anhangsabruf eine eigene Klasse, damit der Fristweg ihn unverändert durchreicht. Er
  // setzt `name` nicht und trägt zur Laufzeit „Error"; steht er dennoch hier, ist das die
  // Entscheidung: sein Name sagt nur „Confluence antwortete mit einem Fehlerstatus" — keine
  // Kennung, kein Host; die Meldung enthält allein die Statuszahl.
  "ConfluenceStatusError",
  // R-0162 (Confluence-Gesamtimport, Runde 3): 2xx-Antwort ohne brauchbare Seiten-Id — Zustand
  // unbekannt. Fester Satz ohne Host und ohne Quellinhalt. Seit der Zusammenführung wirft ihn die
  // strenge Anhangsliste dieser Lieferung (`listAttachmentsStreng`).
  "ConfluenceUnusableResponseError",
  "DevPersistJournalReplayError",
  // R-0163 / K3 (Ben, Nacharbeit 15): der Fachfehler der Dokumentakte
  // (`services/knowledge-object/src/dokumentakte.ts`, R-0169). ENTSCHEIDUNG: der Name darf ins
  // Protokoll — er trägt nur seinen Klassennamen; Meldung und Stack bleiben wie bei allen
  // unterdrückt.
  "DokumentError",
  // JOB 2684 D7: der Standkonflikt aus 2684 (capture/src/service.ts). Der Name sagt nur „veralteter
  // Stand" — kein Nutzertext, keine Kennung; der Meldungstext bleibt wie bei allen unterdrückt.
  "DraftStaleError",
  "ExternalSearchError",
  "FencingVeraltetError",
  // Instanztrennung (R-0597/R-0860): die beiden Startabbrüche der Instanzbindung
  // (`services/app/src/instanzbindung.ts`). ENTSCHEIDUNG: die Namen dürfen ins Protokoll — sie sind
  // die Betriebsauskunft „diese Datenbank gehört einer anderen Anlage“ bzw. „APP_BASE_URL fehlt
  // oder ist unlesbar“. Ohne sie stünde der Abbruch als `UNBEKANNT` in der Startfehlerzeile und wäre
  // von einem Absturz nicht zu unterscheiden. Die Meldung (mit den Hostnamen) bleibt unterdrückt.
  "InstanzadresseError",
  "InstanzbindungError",
  // R-0170: der EINE Fehlertyp des Jira-Moduls (`services/jira/src/rest-client.ts`). ENTSCHEIDUNG:
  // der Name darf ins Protokoll — dieselbe Klasse Betriebsauskunft wie `SharePointRequestError`
  // weiter unten: die Lage steckt im Feld `lage`, die Meldung ist ein fester Satz ohne Host,
  // Adresse oder Zugangsmerkmal.
  "JiraRequestError",
  "KlaraError",
  // JOB 4151: aus `services/knowledge-object/src/kanten-types.ts` — der Fachfehler der kuratierten
  // Beziehungen. ENTSCHEIDUNG: der Name darf ins Protokoll. Er trägt, wie jeder Nachbar hier,
  // ausschliesslich seinen Klassennamen; Meldung und Stack bleiben unterdrückt. Ohne ihn erschiene
  // jede fachliche Abweisung des Kuratierungswegs im Log als `UNBEKANNT` und wäre von einem
  // Infrastrukturfehler nicht zu unterscheiden — genau der Unterschied, für den diese Liste da ist.
  "KantenError",
  "KoError",
  "LibraryError",
  // R-1349: `LifecycleError` ist gestrichen — die Klasse warf niemand und ist entfernt.
  // R-0163 / K3 (Ben, Nacharbeit 15): der Fehler eines ungültigen Management-Profils
  // (`services/management/src/profiles.ts`). ENTSCHEIDUNG: der Name darf ins Protokoll — nur der
  // Klassenname, keine Profilwerte.
  "ManagementProfileError",
  "MediaAnalysisError",
  "ModelCapacityError",
  "ModelEmptyResponseError",
  "ModelHttpError",
  "ModelTimeoutError",
  "ObjectError",
  // JOB 2931 D1: aus JOB 2693 (der Anmeldedienst, der nicht antwortet,
  // services/auth/src/oidc.ts:26) — eingebaut nach 2661, vom Waechter unten als fehlend gemeldet.
  // Der Name sagt nur „der Anmeldedienst war stumm": kein Nutzertext, keine Kennung, kein Host;
  // der Meldungstext bleibt wie bei allen unterdrueckt.
  "OidcUnreachableError",
  "OutputError",
  "OverlapError",
  // R-0679: aus `services/notifications/src/push.ts` — ein unbrauchbarer VAPID-Wert beim Start.
  // ENTSCHEIDUNG: der Name darf ins Protokoll; die Meldung nennt nur den Variablennamen, nie den
  // Wert (und bleibt wie alle Meldungen ohnehin unterdrückt).
  "PushKonfigurationError",
  "ReasonerPolicyLockedError",
  "ReceiptSecretError",
  // JOB 4086: der EINE Fehlertyp des SharePoint-Moduls (`services/sharepoint/src/graph-client.ts`).
  // ENTSCHEIDUNG: der Name darf ins Protokoll. Er trägt ausschliesslich seinen Klassennamen — die
  // WELCHE-Lage steckt im Feld `lage`, und seine Meldung ist einer von vier festen Sätzen ohne
  // Host, ohne Adresse, ohne Zugangsmerkmal (fremder Text wird dort nirgends übernommen). Damit ist
  // er dieselbe Klasse Betriebsauskunft wie `ConfluenceRequestError` drei Zeilen weiter oben.
  "SharePointRequestError",
  "SlideConvertError",
  // JOB 3655: der Startvertrag. Der Name darf ins Protokoll — er trägt keine Nutzerdaten und keinen
  // Wert, sondern nur die Auskunft „ein Pflichtwert der Umgebung fehlt" (die Namen selbst stehen in
  // der Meldung, nicht im Typ).
  //
  // JOB 3776 RUNDE 2: Hier stand daneben `StoragePersistenceError`, der Wächter derselben Art aus
  // `storage-guard.ts`. Diese Klasse gibt es nicht mehr — der Startvertrag verweigert den Start
  // jetzt allein, und der zweite Weg ist entfernt (Prüfpunkt 7). Der Eintrag ist deshalb mit ihr
  // gegangen: ein Name in dieser Liste, zu dem keine Klasse mehr gehört, ist eine Leiche.
  "StartvertragError",
  // R-1372 (Aufnahme gesamt-fehlerprotokoll): der LMS-Export (`services/output/src/scorm.ts`) kam
  // mit main ohne Eintrag hierher — der Wächter in build-app.test.ts wurde rot, wie vorgesehen.
  // ENTSCHEIDUNG: der Name darf ins Protokoll. Er ist ein fester Klassenname ohne Nutzerdaten; die
  // Lage steht im Code (`LmsExportCode`, ein geschlossener Literaltyp), die Meldung unterdrückt
  // der Serializer ohnehin.
  "LmsExportError",
  // R-1372 (Nacharbeit 9): mit main ohne Eintrag gekommen, vom Wächter gemeldet. ENTSCHEIDUNG: die
  // Namen dürfen ins Protokoll — feste Klassennamen ohne Nutzerdaten; die Meldung unterdrückt der
  // Serializer. Herkunft: app/src/bestandsreset-dienst.ts, lifecycle/src/service.ts,
  // db-tx/src/begrenzte-pruefung.ts, app/src/transport-tls.ts.
  "BestandsresetVorschauVeraltetError",
  "FolgepruefungStandError",
  "HaengendeSitzungError",
  "TransportTlsError",
  "TranscriberConfidentialError",
  "ValidationError",
  "ZurufError",
]);

/**
 * Die Fehlercodes, die im Protokoll erscheinen dürfen.
 *
 * ZWEI GRUPPEN, und die Trennung ist die Aussage:
 *   · HAUSCODES sind die Domänencodes aus `services/**`. Sie sind ohnehin öffentlich — `http.ts`
 *     sendet sie an Clients. Ein Test erhebt sie aus dem Quelltext und meldet, was hier fehlt.
 *   · FREMDCODES kommen aus Bibliotheken (PostgreSQL, Fastify, Node) und sind nicht erhebbar.
 *     Sie stehen deshalb NAMENTLICH hier — nur die, die im Betrieb wirklich Auskunft geben. Eine
 *     Formregel („alles was aussieht wie ein pg-Code") wäre wieder ein offener Kanal.
 */
export const ERLAUBTE_FEHLERCODES: ReadonlySet<string> = new Set([
  // --- Hauscodes, erhoben aus `services/**` (der Wächter unten hält sie aktuell) ---
  "ALREADY_CLOSED",
  "ALREADY_RESOLVED",
  "ALREADY_REVIEWED",
  // JOB 4156 R3: diese Instanz hat keine haltbare Anweisungsablage und lehnt den Schreibvorgang
  // deshalb ab (`FluechtigeAnweisungsablage` oben). Er gehört auf die Liste, weil er nach aussen
  // geht (`http.ts` sendet ihn mit Grund) UND weil er im Betriebsprotokoll die eine Zeile ist, an
  // der ein Betreiber diese Lage erkennt — als `UNBEKANNT` sagte sie über den Vorfall nichts.
  "ANWEISUNG_ABLAGE_FLUECHTIG",
  "BAD_REQUEST",
  "BESTANDSRESET_GESPERRT",
  "BESTANDSRESET_LAEUFT",
  "CLEANUP_DRIFT",
  // JOB 4146 (WIKI-DISKUSSION): der Bezug einer Antwort bzw. der Gegenstand eines Klärungsstands
  // gehört nicht zu diesem Wissensobjekt (`KoError`, types.ts). Eingetragen, weil er nach aussen
  // geht (`http.ts` sendet ihn als 400 mit Grund) — ohne diesen Eintrag stünde im Protokoll
  // `UNBEKANNT` statt des Codes, und die Zeile gäbe über den Vorfall keine Auskunft mehr.
  "COMMENT_NOT_FOUND",
  "CONFIDENTIAL",
  "CONFIRM_REQUIRED",
  "CONFLICT",
  // JOB 2702 D1: der Code von ConfluenceRequestError bei Zeitgrenze (rest-client.ts:85; JOB 2683).
  // Dieselbe Klasse traegt zwei weitere Codes (CONFLUENCE_RESPONSE_TOO_LARGE, CONFLUENCE_BUDGET,
  // rest-client.ts:87–88), die der Waechter unten nicht erhebt (ternaer zugewiesen) — gemeldet in
  // der Rueckgabe 2702, nicht eingetragen: Entscheidung beim Eigentuemer von 2661.
  "CONFLUENCE_TIMEOUT",
  // R-0162 (Runde 3): der Code von ConfluenceUnusableResponseError (rest-client.ts).
  "CONFLUENCE_UNUSABLE_RESPONSE",
  "CONSENT_MISSING",
  "CREATE_ANCHOR_TAKEN",
  "CREATE_REPAIR_REQUIRED",
  "CREATE_ROLLBACK_FAILED",
  "DEV_PERSIST_JOURNAL_REPLAY_FAILED",
  // R-0163 / K3 (Ben, Nacharbeit 15): die zwei festen Codes von `DokumentError`
  // (`services/knowledge-object/src/dokumentakte.ts`). Sie nennen den Zweig („Akte unbekannt",
  // „Akte im Konflikt"), keine Dokumentkennung und keinen Nutzertext.
  "DOKUMENT_KONFLIKT",
  "DOKUMENT_UNBEKANNT",
  "DOWNGRADE_FORBIDDEN",
  "DRAFT_STALE", // JOB 2684 D7: 409 an PUT/Promote/Dokumentweg — geht ohnehin als Antwortcode an Clients.
  // JOB 2684 D7: der zweite Code desselben Stands (2684 D3) — Compare-and-Swap nach CAS_VERSUCHE
  // aufgegeben (capture/src/service.ts). Ihn hatte der Wächter unten gemeldet, nicht DRAFT_STALE:
  // `super("DRAFT_STALE", …)` ist keine seiner drei Setzformen.
  "DRAFT_WRITE_CONTENDED",
  "EMAIL_TAKEN",
  "EMPTY_DRAFT",
  "ENGINE_FAILED",
  // JOB 3934 R3 — ENTSCHEIDUNG: darf ins Protokoll. Der Wächter unten
  // (`build-app.test.ts:696-736`) hat diesen Code eingesammelt, weil die Quellensperre des Promote
  // ihn jetzt als `code:` setzt (`quellensperre`, oben in dieser Datei). Er trägt KEINE Nutzerdaten
  // und keine Kennung — er sagt, welcher Zweig entschieden hat, und genau dafür ist die Liste da.
  // Nach aussen geht er ohnehin als Antwortcode (`sendError`, app/src/http.ts) und an
  // `add-source` seit mega16 Block A (routes/ko-routes.ts).
  "EXTERNAL_ATTACH_BLOCKED",
  "EXTERNAL_SEARCH_FAILED",
  "FORBIDDEN",
  // ADMIN-09 (produkt:20261009:admin-freigaberegeln): eine Freigaberegel mit unzulässiger Einstellung
  // (`pruefeFreigabeRegel`, freigaberegeln.ts). Darf ins Protokoll: er nennt den Zweig, keine Kennung
  // und keinen Nutzertext, und er geht als 400 ohnehin an den Client.
  "FREIGABEREGEL_UNGUELTIG",
  "IDEMPOTENCY_PAYLOAD_MISMATCH",
  "IMPORT_ANCHOR_TAKEN",
  "INCOMPLETE",
  "INVALID",
  "INVALID_CONFIDENTIALITY",
  "INVALID_CREDENTIALS",
  "INVALID_DEFAULT",
  // R-0163 / K3 (Ben, Nacharbeit 15): der feste Code von `ManagementProfileError`
  // (`services/management/src/profiles.ts`) — ohne Profilwerte.
  "INVALID_MANAGEMENT_PROFILE",
  "INVALID_NEEDED",
  "INVALID_OPERATION_ID",
  "INVALID_OWNERSHIP",
  "INVALID_SETTINGS",
  "INVALID_SOURCE",
  // JOB 3061: der 400er der Duplikat-Statusaktion (`routes/overlap-routes.ts:223`, `:232`) —
  // fehlender/nicht wählbarer Zielzustand, fehlender oder systemischer Abschlussgrund. Ein
  // gewollter Domänenfehler, der ohnehin als Antwortcode an den Client geht; er darf ins Protokoll.
  "INVALID_STATUS",
  "INVALID_TYPE",
  "INVALID_UPLOAD_LIMITS",
  // Dubletten-Rückzug (BEN-R5-4): der Ausgang eines Rückzugs/einer Wiederherstellung ist am
  // Dev-Journal ungewiss (`JournalAusgangUngewiss`, dev-persist.ts). Darf ins Protokoll: ein
  // Speicherzustand ohne Nutzertext und ohne Kennung; geht über `http.ts` ohnehin als 503 hinaus.
  "JOURNAL_AUSGANG_UNGEWISS",
  // D5 (KI aus): der Frageweg ist vom Administrator abgeschaltet (`AskError`, services/ask). Darf ins
  // Protokoll: ein Betriebszustand ohne Nutzertext und ohne Kennung; geht als 503 ohnehin an den Client.
  "KI_ABGESCHALTET",
  // JOB 3667 (WORD-RÜCKWEG): der Code des BEDINGTEN Schreibzugriffs auf ein Wissensobjekt
  // (`KoService.pruefeErwarteteVersion`, services/knowledge-object/src/service.ts:3616). Er darf ins
  // Protokoll: er trägt keine Nutzertexte und keine Kennung, nur zwei Versionszahlen, und er geht
  // über `http.ts` als 409 ohnehin an den Client.
  // WAS DER NUTZER SIEHT, und der nächste Schritt steht darin: „Das Wissensobjekt wurde inzwischen
  // geändert (jetzt Version <n>, erwartet <m>). Es wurde nichts überschrieben." — der Mensch liest
  // neu und entscheidet, ob er anpasst oder trotzdem einreicht; sein geschriebener Text bleibt dabei
  // stehen (Lieferung 7).
  "KO_STALE",
  // JOB 3618: ENTSCHEIDUNG — darf ins Protokoll (keine Nutzertexte, keine Kennung, geht über
  // `http.ts` ohnehin als Antwortcode hinaus). Vom Wächter unten (`build-app.test.ts`) verlangt;
  // Befund und Begründung stehen im Kommentarblock in `services/capture/src/service.ts`.
  "MISSING_CONFIDENTIALITY",
  "MISSING_DOCUMENT_ANCHOR",
  "MISSING_DRAFT_ANCHOR",
  "NOT_APPROVED",
  "NOT_ESCALATABLE",
  "NOT_FOUND",
  "NOT_VALIDATED",
  "NO_BASIS",
  "NO_FORMULIERER",
  "NO_INPUT",
  "NO_SOURCES",
  // JOB 3667 (WORD-RÜCKWEG) · die drei Codes des Entscheidungswegs über einen an ein Wissensobjekt
  // GEBUNDENEN Änderungsvorschlag (`KoService.decideProposal`, service.ts:3908, :3914, :3920). Alle
  // drei dürfen ins Protokoll: sie nennen den Zweig, nicht den Inhalt — kein Vorschlagstext, keine
  // Kennung des Einreichers —, und sie gehen über `http.ts` ohnehin als Antwortcode hinaus.
  //
  // JEDER TRÄGT DEN NÄCHSTEN SCHRITT, weil der Nutzer genau diesen Satz zu sehen bekommt:
  //   · PROPOSAL_DECIDED   „Über diesen Änderungsvorschlag ist bereits entschieden (<Stand>)."
  //                        → die Liste neu laden; ein zweites Mal wirkt derselbe Griff nicht.
  //   · PROPOSAL_NOT_FOUND „Dieser Änderungsvorschlag gehört nicht zu diesem Wissensobjekt."
  //                        → das richtige Objekt öffnen; entschieden wird nur am gebundenen Objekt.
  //   · PROPOSAL_OWN       „Den eigenen Änderungsvorschlag gibt niemand selbst frei — er muss von
  //                        jemand anders geprüft werden." → jemand anderen bitten. Das ist Pedis
  //                        Regel, nicht eine Einstellung: die Zweitprüfung ist eine FREMDE Prüfung.
  "PROPOSAL_DECIDED",
  "PROPOSAL_NOT_FOUND",
  "PROPOSAL_OWN",
  // JOB 3655 R2: der Code, mit dem der Schreibweg der KI-Zuordnung antwortet, solange
  // KLARWERK_REASONER_POLICY gesetzt ist (reasoner-routes.ts:699). Er stand bisher nur als
  // Antwortfeld im Quelltext und wurde vom Sammler nicht erhoben; der Startbericht führt ihn jetzt
  // als eigenes Feld (`Startmangel.code`) und damit kann er im Protokoll erscheinen. Sein Name
  // trägt keine Nutzerdaten — er sagt, welcher Zweig lief, und genau dafür ist die Liste da.
  "REASONER_POLICY_ENV_LOCKED",
  "SEARCH_PROJECTION_NOT_READY",
  // R-0162 (Confluence-Gesamtimport, Runde 3): der Code eines Importlaufs, der nur deshalb
  // `PARTIAL` ist, weil sein Löschabgleich unvollständig blieb (confluence-import-routes.ts,
  // `abgleichGrund`). ENTSCHEIDUNG: darf ins Protokoll — fester Name ohne Kennung und ohne
  // Quellinhalt; er sagt, welcher Zweig lief.
  // R-0163 (Bens Befund 3, beleg:2def0ac2): der Laufcode eines unvollständigen Anhangsabgleichs
  // (`routes/confluence-import-routes.ts`, `SOURCE_SYNC_INCOMPLETE`) — am gespeicherten Lauf als
  // `failureCode` und in der Warnzeile des Laufs. ENTSCHEIDUNG: darf ins Protokoll. Er trägt keine
  // Seitenkennung und keinen Dateinamen, nur die Auskunft „Anhänge nicht vollständig abgeglichen".
  "SOURCE_SYNC_INCOMPLETE",
  "STALE_WRITE",
  "UNKNOWN_ART",
  "UNKNOWN_KIND",
  "UNKNOWN_KO",
  // JOB 4151: der Konflikt des Kuratierungswegs — der Mensch hat einen älteren Inhaltsstand
  // beurteilt, als heute gilt. ENTSCHEIDUNG: darf ins Protokoll. Er trägt keinen Nutzertext und
  // keine Kennung, geht über die Route ohnehin als Antwortcode (409) hinaus und sagt, WELCHER
  // Zweig lief — genau dafür ist diese Liste da.
  "STAND_VERALTET",
  "UNSUPPORTED_KIND",
  // JOB 4151: der Code, mit dem `KantenError` eine wohlgeformte, aber fachlich unmögliche Eingabe
  // des Kuratierungswegs abweist (unbekannte Art oder Richtung, fehlender Urheber, Beziehung auf
  // sich selbst, fehlende erwartete Version). ENTSCHEIDUNG: er darf ins Protokoll — er sagt, WELCHER
  // Zweig lief, und trägt weder Nutzertext noch Kennung. Er geht über `http.ts` ohnehin als
  // Antwortcode hinaus (dort ohne eigenen Eintrag in `STATUS_BY_CODE` und damit als 400, was die
  // richtige Auskunft ist: der Aufrufer hat etwas falsch gemacht und kann es besser machen).
  "VALIDATION",
  "WEAK_PASSWORD",
  // R-1372 (Aufnahme gesamt-fehlerprotokoll): Codes, die mit main ohne Eintrag kamen — der Wächter
  // in build-app.test.ts meldete sie. ENTSCHEIDUNG: alle dürfen ins Protokoll. Jeder ist ein Wert
  // eines geschlossenen Literaltyps und trägt weder Nutzertext noch Kennung; er sagt nur, WELCHER
  // Zweig lief.
  // LMS-Export (`LmsExportCode`, services/output/src/scorm.ts):
  "ATTACHMENTS_NOT_INCLUDED",
  "EXTERNAL_LINK",
  "LINK_INTERNAL_REMOVED",
  "MEDIA_FOREIGN",
  "MEDIA_UNSUPPORTED",
  "RECIPIENTS_NOT_CONFIGURED",
  "RECIPIENT_NOT_ALLOWED",
  "SCHUTZDATEN",
  "SOURCE_RESTRICTED",
  "TOO_MANY_SOURCES",
  // Erfassung (services/capture/src/types.ts): Herabstufung der Vertraulichkeit abgewiesen.
  "CONFIDENTIALITY_DOWNGRADE",
  // Spaces (services/knowledge-object/src/types.ts): veralteter Space-Stand beim Schreiben.
  "SPACE_STAND_VERALTET",
  // R-1372 (Nacharbeit 9): mit main ohne Eintrag gekommen, vom Wächter gemeldet. ENTSCHEIDUNG: alle
  // dürfen ins Protokoll — feste Literale ohne Nutzertext und Kennung.
  // Chat (app/src/routes/chat-routes.ts):
  "ANHANG_UNBEKANNT",
  "ERWAEHNUNG_OHNE_ZUGANG",
  "VERWEIS_UNBEKANNT",
  // Paarpflichten (conflicts/src/paarpflichten.ts):
  "AUSSAGE_DOPPELT",
  // Firmenbereich und Firmenreset (app/src/firmenbereich.ts, dev-persist.ts, bestandsreset-dienst.ts):
  "FIRMENFILTER_UNGUELTIG",
  "FIRMENRESET_LAEUFT",
  "VORSCHAU_VERALTET",
  // Verantwortung (app/src/verantwortung.ts):
  "NACHFOLGE_FEHLT",
  "NACHFOLGE_SIEHT_BEITRAG_NICHT",
  // Validierung und Wissensobjekte (validation/src/types.ts, knowledge-object/src/types.ts):
  "NOT_OWNER",
  // Vorlagen (app/src/vorlagen.ts):
  "VORLAGE_SPACE_KONFLIKT",
  // --- Fremdcodes, namentlich ---
  // PostgreSQL: die beiden, an denen im Betrieb wirklich etwas hängt.
  "23505", // unique_violation — die Sequenz-Kollision aus JOB 2677
  "23503", // foreign_key_violation
  // Fastify: die Fehler seiner Inhaltsverarbeitung.
  "FST_ERR_CTP_INVALID_JSON",
  "FST_ERR_CTP_BODY_TOO_LARGE",
  "FST_ERR_CTP_EMPTY_JSON_BODY",
  "FST_ERR_VALIDATION",
  // Node: Netz und Dateisystem.
  "ECONNREFUSED",
  "ETIMEDOUT",
  "ENOTFOUND",
  "ENOENT",
  "EPERM",
  "EACCES",
]);

/**
 * ÜBERNOMMEN AUS EXTS PARALLELBAU (`_worktrees/EXT-B16/services/app/src/app-logger.ts:55-61`).
 *
 * Meine erste Fassung reichte `process.env.KLARWERK_LOG_LEVEL` ungeprüft an pino durch. Ein
 * Tippfehler in der Betriebsumgebung lässt pino beim Start werfen — eine falsch gesetzte Variable
 * hätte den Server nicht laut, sondern tot gemacht. Fail-open ist hier richtig: Die sichere Antwort
 * auf „diese Stufe kenne ich nicht" ist MEHR protokollieren, nicht weniger.
 */
export function loeseStufeAuf(roh: string | undefined): string {
  const geputzt = roh?.trim().toLowerCase();
  if (!geputzt) {
    return LOG_STANDARDSTUFE;
  }
  return (LOG_STUFEN as readonly string[]).includes(geputzt) ? geputzt : LOG_STANDARDSTUFE;
}

/** Nur ein Wert von der Liste — sonst der stabile Ersatz. */
export function erlaubterTyp(name: unknown): string {
  return typeof name === "string" && ERLAUBTE_FEHLERTYPEN.has(name) ? name : ERR_UNBEKANNT;
}

/**
 * Nur ein Wert von der Liste — sonst der stabile Ersatz.
 *
 * BEN: „Fuer einen Fehler ohne stringfoermigen Code wird gerade KEIN stabiler Fehlercode erzeugt."
 * Jetzt schon: Ein Fehler ohne Code bekommt `OHNE_CODE`, einer mit unbekanntem Code `UNBEKANNT`.
 * Das Feld ist damit IMMER vorhanden und immer aus einer geschlossenen Menge — eine Überwachung
 * kann darauf filtern, ohne raten zu müssen, ob es da ist.
 */
export function erlaubterCode(code: unknown): string {
  if (typeof code !== "string" || code.length === 0) {
    return ERR_OHNE_CODE;
  }
  return ERLAUBTE_FEHLERCODES.has(code) ? code : ERR_UNBEKANNT;
}

/**
 * Der Abfrageteil fällt weg — er ist der Ort, an dem Inhalte in einer Adresse reisen.
 *
 * `GET /api/library/search?q=…` führt die Frage eines Menschen im Klartext in der Adresse. Der Pfad
 * allein sagt, WELCHE Route lief; mehr braucht eine Betriebsauswertung nicht.
 */
export function pfadOhneAbfrage(url: string): string {
  const schnitt = url.indexOf("?");
  return schnitt === -1 ? url : url.slice(0, schnitt);
}

/**
 * R-0664 (Ben, Nacharbeit 6): der Pfad, wie er ins Protokoll darf — ohne Abfrageteil und JE
 * SEGMENT durch `sanitizeLogText`.
 *
 * WARUM JE SEGMENT: Regel 4 von `sanitizeLogText` zählt `/` zum Token-Alphabet. Über den ganzen
 * Pfad angewandt, würde schon `/api/knowledge-objects/<kennung>` als EIN langes Wort komplett zu
 * `[redacted]` — die Route wäre nicht mehr lesbar. Je Segment fällt nur das Segment, das selbst
 * verdächtig ist (Adresse, Token, lange Kennung); die Route bleibt erkennbar.
 *
 * Kodierte Segmente (`anna.meier%40example.org`) werden vorher dekodiert, sonst sähe die
 * Adressregel das `@` nie. Ein nicht dekodierbares Segment wird roh bereinigt.
 */
export function pfadFuerProtokoll(url: string): string {
  return pfadOhneAbfrage(String(url))
    .split("/")
    .map((segment) => sanitizeLogText(dekodiertOderRoh(segment)).split("/").join("%2F"))
    .join("/");
}

function dekodiertOderRoh(segment: string): string {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}

/**
 * JOB 2661 D2 — DER ORT IM CODE, AN DEM DER FEHLER ENTSTAND. OHNE SEINEN TEXT.
 *
 * Das ist die Antwort auf „ein Fehlercode ohne Text macht die Fehlersuche schwerer". Aus dem Stack
 * wird ausschliesslich der OBERSTE Rahmen gelesen und daraus ausschliesslich `datei:zeile:spalte`.
 * Ein Dateipfad mit Zeilennummer ist eine Aussage über den QUELLTEXT, nicht über den Menschen, der
 * die Anfrage gestellt hat. Wer die Zeile hat, schlägt dort nach und liest die Meldung im Code —
 * dort steht sie ohne eingesetzte Werte.
 *
 * SEIT D3 TRÄGT SIE MEHR: Sie ist zusammen mit `code` und `type` der GRUPPIERUNGSSCHLÜSSEL, der
 * den gestrichenen `abdruck` ersetzt — und sie gruppiert richtig, wo er es nicht tat.
 *
 * FAIL-CLOSED: Nur ein Rahmen, der dem strengen Muster entspricht, wird übernommen; alles andere
 * ergibt `unbekannt`. Ein Stack aus dynamisch erzeugtem Code kann beliebigen Text als „Dateinamen"
 * tragen. Die erste Stackzeile ist die MELDUNG selbst und wird nie betrachtet.
 *
 * Das Muster steht seit arbeit:kos-anlage-500-pg in `stapelRahmen` (log-positivliste.ts), weil der
 * Auffangzweig von `sendError` dieselben Rahmen als ganze Folge protokolliert — ein Muster, zwei Leser.
 */
export function herkunftAusStack(stack: unknown): string {
  return stapelRahmen(stack)[0] ?? "unbekannt";
}

/** Tiefer wird nicht abgestiegen — ein zyklisches Objekt darf den Logger nicht festfahren. */
const SENKE_MAX_TIEFE = 6;

/**
 * Was an der Tiefengrenze anstelle eines Objekts oder Arrays steht.
 *
 * R-0664 (Ben, Nacharbeit 3): Bis hierher gab die Senke den Teilbaum an der Grenze UNGEFILTERT
 * zurück — ein `name` in sechster Verschachtelung kam unverändert ins Protokoll. Fail-closed: was
 * nicht mehr geprüft wird, wird auch nicht geschrieben.
 */
export const SENKE_ZU_TIEF = "[unterdrueckt: zu tief verschachtelt]";

/**
 * Was anstelle eines nicht einfachen Objekts (Klasseninstanz, Map, Set, Buffer …) steht.
 *
 * R-0664 (Ben, Nacharbeit 4): Solche Objekte gab die Senke ungeprüft weiter. Ihre Felder lassen
 * sich nicht zuverlässig durchsuchen — ein `toJSON` kann beliebigen Text liefern. Fail-closed.
 */
export const SENKE_NICHT_EINFACH = "[unterdrueckt: kein einfaches Objekt]";

/** Die Felder, für die pino einen eigenen Serializer (die Erlaubnisliste) anwendet. */
const SERIALISIERTE_FELDER: ReadonlySet<string> = new Set(["req", "res", "err"]);

/**
 * Der `err`-Serializer: vier Felder aus geschlossenen Mengen, kein freier Wert.
 *
 * Herausgelöst aus `baueLoggerOptionen`, damit die Senke einen Fehler, der NICHT unter `err` steht,
 * in dieselbe Form bringt (R-0664, Ben Nacharbeit 4) — statt ihn zu verwerfen oder roh zu lassen.
 */
export function serialisiereFehler(fehler: Error & { code?: unknown }): {
  type: string;
  code: string;
  herkunft: string;
  message: string;
  stack: string;
} {
  return {
    type: erlaubterTyp(fehler.name),
    code: erlaubterCode(fehler.code),
    herkunft: herkunftAusStack(fehler.stack),
    message: ERR_TEXT_UNTERDRUECKT,
    stack: ERR_TEXT_UNTERDRUECKT,
  };
}

/**
 * Domänen-Fehlercodes sind GROSSBUCHSTABEN_MIT_UNTERSTRICH — dieselbe Form, über die `http.ts:136`
 * sie als öffentliche Codes erkennt und an Clients sendet.
 *
 * ÜBERNOMMEN AUS EXTS PARALLELBAU (`app-logger.ts:73`) samt dem Befund dahinter: Regel 4 von
 * `sanitizeLogText` liest jedes Wort ab 24 Zeichen aus dem Base64-Alphabet als Token.
 * `SEARCH_PROJECTION_NOT_READY` hat 27 — die Senke hätte ausgerechnet das Feld unkenntlich gemacht,
 * auf das eine Überwachung filtern soll.
 */
const DOMAENEN_CODE = /^[A-Z_]+$/;

function istEinfachesObjekt(wert: object): boolean {
  const prototyp = Object.getPrototypeOf(wert);
  return prototyp === Object.prototype || prototyp === null;
}

/**
 * DIE ZWEITE LINIE — für die Kanäle, die die Erlaubnisliste nicht abdeckt.
 *
 * ÜBERNOMMEN AUS EXTS PARALLELBAU (`app-logger.ts:89-111`). Die Serializer decken `req`, `res` und
 * `err` ab; der Meldungstext einer Logzeile und ein selbst mitgegebenes Feldobjekt laufen an ihnen
 * vorbei. `server.ts` baut vier solche Zeilen per Textbaustein.
 *
 * WAS SIE AUSDRÜCKLICH NICHT IST: ein Schutz für Inhalte. Sie ist eine SPERRLISTE und erkennt
 * Secret-Formen, E-Mail-Adressen, ausgewiesene Namen (`Name: …`) und Personenfelder (R-0664) —
 * einen Namen OHNE Kennzeichnung erkennt sie nicht. Der Inhaltsschutz ruht auf der Erlaubnisliste
 * der Serializer; diese Senke ergänzt sie und ersetzt sie nicht. Genau diese Verwechslung war der
 * Fehler von D1.
 */
export function senkeUeberWert(
  wert: unknown,
  env: Record<string, string | undefined> = process.env,
  tiefe = 0,
): unknown {
  if (typeof wert === "string") {
    return DOMAENEN_CODE.test(wert) ? wert : sanitizeLogText(wert, env);
  }
  if (wert === null || typeof wert !== "object") {
    return wert;
  }
  if (tiefe >= SENKE_MAX_TIEFE) {
    return SENKE_ZU_TIEF;
  }
  if (Array.isArray(wert)) {
    return wert.map((eintrag) => senkeUeberWert(eintrag, env, tiefe + 1));
  }
  // R-0664 (Ben, Nacharbeit 4): Bis hierher gab die Senke JEDES nicht einfache Objekt unverändert
  // zurück — eine Klasseninstanz mit eigenen Feldern `name`/`email` lief an der Personenfeldprüfung
  // vorbei, und pino schrieb ihre aufzählbaren Felder ins Protokoll. Jetzt gilt:
  //   · ein Fehler als ganzes Logargument (`log.error(fehler)`) bleibt — pino reicht ihn an den
  //     `err`-Serializer, und der gibt nur Felder aus geschlossenen Mengen aus;
  //   · ein Fehler an jeder anderen Stelle bekommt hier dieselbe strukturierte Form;
  //   · ein Datum wird zu seiner ISO-Angabe;
  //   · alles andere (Klasseninstanzen, Map, Set, Buffer …) wird durch einen festen Wert ersetzt.
  // Die Werte unter `req`/`res`/`err` reicht die Schleife unten unberührt an ihre Serializer.
  if (wert instanceof Error) {
    return tiefe === 0 ? wert : serialisiereFehler(wert);
  }
  if (wert instanceof Date) {
    return Number.isNaN(wert.getTime()) ? SENKE_NICHT_EINFACH : wert.toISOString();
  }
  if (!istEinfachesObjekt(wert)) {
    return SENKE_NICHT_EINFACH;
  }
  const ergebnis: Record<string, unknown> = {};
  for (const [schluessel, inhalt] of Object.entries(wert)) {
    // R-0664 (DS20): ein Feld, das eine Person benennt (`name`, `email`, `autor` …), fällt ganz weg.
    if (istPersonenFeld(schluessel)) {
      continue;
    }
    // Die drei Felder mit eigenem Serializer: dort ist die Erlaubnisliste. Nur auf der obersten
    // Ebene — nur dort wendet pino sie an. `FastifyRequest`/`FastifyReply` sind Klasseninstanzen
    // und würden sonst oben durch den festen Wert ersetzt, bevor ihr Serializer sie sieht.
    if (tiefe === 0 && SERIALISIERTE_FELDER.has(schluessel)) {
      ergebnis[schluessel] = inhalt;
      continue;
    }
    // Ben R3 B8: die Trace-Ausnahme setzt NUR die Token-Regel aus — der Wert einer
    // secret-benannten Env-Variablen wird auch unter einem Trace-Feldnamen entfernt.
    // arbeit:kos-anlage-500-pg: dieselbe Bauform für die Stapelrahmen des Auffangzweigs (`sendError`,
    // http.ts) — NUR unter `stapel` und NUR in der strengen Rahmenform (`istStapelRahmenListe`).
    if (istTraceKennung(schluessel, inhalt)) {
      ergebnis[schluessel] = entferneGeheimeEnvWerte(inhalt, env);
    } else if (schluessel === STAPEL_FELD && istStapelRahmenListe(inhalt)) {
      ergebnis[schluessel] = inhalt.map((rahmen) => entferneGeheimeEnvWerte(rahmen, env));
    } else {
      ergebnis[schluessel] = senkeUeberWert(inhalt, env, tiefe + 1);
    }
  }
  return ergebnis;
}

// Regel 4 von `sanitizeLogText` liest jeden Pfad ab 24 Zeichen aus dem Base64-Alphabet als Token —
// `services/knowledge-object/src/search-projection-repo-pg.ts:…` wurde damit zu `[redacted].ts:…`,
// und die Stapelzeile des Auffangzweigs nannte keinen Ort mehr (Prüfung nacharbeit-1, K1). Die
// Ausnahme ist so eng wie die Trace-Ausnahme darunter: nur dieser eine Feldname, nur Listen in der
// Form, die `stapelRahmen` erzeugt; Werte secret-benannter Env-Variablen werden auch hier entfernt.
const STAPEL_FELD = "stapel";

// Aufnahme gesamt-ki-laufprotokoll (Ben R2 B5, Tracing): Regel 4 von `sanitizeLogText` liest jedes
// Wort ab 24 Zeichen als Token — eine W3C-Trace-Kennung (32 Hexzeichen) wurde damit zu `[redacted]`,
// und die Logzeile ließ sich ihrem Trace nicht mehr zuordnen. Die Ausnahme ist so eng wie möglich:
// NUR unter genau diesen drei Feldnamen und NUR in der W3C-Form (16 oder 32 Kleinbuchstaben-Hex).
// Derselbe Wert unter jedem anderen Namen und jeder andere Wert unter diesen Namen bleibt der
// Bereinigung unterworfen (tests/ki-lauf-protokoll/kosten-und-auswertung.test.ts, L1); die Werte
// secret-benannter Env-Variablen werden auch unter diesen Namen entfernt (Ben R3 B8, L2).
const TRACE_FELDER: ReadonlySet<string> = new Set(["traceId", "spanId", "parentSpanId"]);
const TRACE_KENNUNG = /^(?:[0-9a-f]{16}|[0-9a-f]{32})$/;

function istTraceKennung(schluessel: string, inhalt: unknown): inhalt is string {
  return TRACE_FELDER.has(schluessel) && typeof inhalt === "string" && TRACE_KENNUNG.test(inhalt);
}

/**
 * R-0623 — DIE ARGUMENTE EINES LOGAUFRUFS NACH DER POSITIVLISTE.
 *
 * Das erste Argument ist bei pino das Feldobjekt: es wird auf die gelisteten Felder reduziert
 * (`nurGelisteteLogfelder`); ein nackter Fehler wird zu `{ err }`, damit er nur über den
 * Erlaubnislisten-Serializer erscheint. Wiederholt der Meldungstext den Text des mitgegebenen
 * Fehlers — oder fehlt er, sodass pino ihn aus dem Fehler nähme —, steht dort die Konstante
 * `ERR_TEXT_UNTERDRUECKT`. Jeder andere Meldungstext steht nur, wenn er einer Vorlage der
 * Meldungsliste entspricht (`gelisteteMeldung`), sonst `MELDUNG_NICHT_GELISTET`.
 */
export function ohneFreienFehlertext(argumente: readonly unknown[]): unknown[] {
  const [erstes, meldung] = argumente;
  // R-0623 (Ben, Nacharbeit 3/4): auch ein reiner Textaufruf läuft nicht unverändert durch.
  // Weitere Argumente (Formatwerte für `%s` — im Bestand ungenutzt) fallen weg; ein Meldungstext
  // steht nur nach der Positivliste der Meldungen (`log-positivliste.ts`, `MELDUNGEN`).
  if (typeof erstes === "string") {
    return [gelisteteMeldung(erstes)];
  }
  if (erstes === null || typeof erstes !== "object") {
    return [];
  }
  const felder: Record<string, unknown> =
    erstes instanceof Error ? { err: erstes } : nurGelisteteLogfelder(erstes, erlaubterTyp);
  const fehler = felder.err;
  const text = fehler instanceof Error ? fehler.message : "";
  // Ein sehr kurzer Fehlertext zählt nur als wiederholt, wenn die Meldung GENAU er ist — sonst
  // träfe ein Allerweltswort jede Meldung, die es zufällig enthält.
  const wiederholt =
    text !== "" &&
    (meldung === undefined ||
      meldung === text ||
      (typeof meldung === "string" && text.length >= 8 && meldung.includes(text)));
  if (wiederholt) {
    return [felder, ERR_TEXT_UNTERDRUECKT];
  }
  return typeof meldung === "string" ? [felder, gelisteteMeldung(meldung)] : [felder];
}

/**
 * Die Logkonfiguration — eine geschlossene Erlaubnisliste in drei Serializern.
 *
 * ERLAUBNISLISTE, KEINE SPERRLISTE: Eine Sperrliste müsste bei jeder neuen Route neu bewiesen
 * werden. Eine Erlaubnisliste nimmt neue Felder schlicht nicht mit — Vergessen führt zu weniger im
 * Log, nicht zu mehr.
 */
export function baueLoggerOptionen(vorgabe?: {
  senke?: LogSenke;
  stufe?: string;
}): NonNullable<FastifyServerOptions["logger"]> {
  const stufe = loeseStufeAuf(vorgabe?.stufe ?? process.env[LOG_LEVEL_ENV]);
  return {
    level: stufe,
    ...(vorgabe?.senke ? { stream: vorgabe.senke } : {}),
    serializers: {
      // NICHT dabei und jeweils mit Grund: `url` mit Abfrageteil (trägt die Frage des Nutzers),
      // `headers` (`authorization`, `cookie`), `remoteAddress`/`remotePort` (personenbezogen;
      // entbehrlich, solange `reqId` die Zeilen verbindet), `body` und `params` (Inhalte).
      //
      // Die Parametertypen sind bewusst die schmalstmöglichen: der Serializer darf nur sehen, was
      // er verarbeitet. Bei `FastifyRequest` läge der ganze Request offen.
      // R-0664 (Ben, Nacharbeit 6): `req` läuft unberührt an der Senke vorbei (sonst würde die
      // `FastifyRequest`-Instanz ersetzt) — die beiden ausgewählten Textwerte werden deshalb HIER
      // bereinigt. Eine Adresse im Pfad (`/nutzer/anna.meier@…`) stand sonst im Protokoll.
      req: (request: { method: string; url: string }) => ({
        methode: sanitizeLogText(String(request.method)),
        pfad: pfadFuerProtokoll(request.url),
      }),
      res: (reply: { statusCode: number }) => ({ status: reply.statusCode }),
      // ==========================================================================================
      // VIER FELDER, ALLE AUS GESCHLOSSENEN MENGEN. KEIN FREIER WERT.
      // ==========================================================================================
      //
      //   `type`      der Fehlerklassenname — NUR wenn er auf `ERLAUBTE_FEHLERTYPEN` steht.
      //   `code`      der Fehlercode — NUR wenn er auf `ERLAUBTE_FEHLERCODES` steht; fehlt er,
      //               `OHNE_CODE`; ist er unbekannt, `UNBEKANNT`. Das Feld ist IMMER da.
      //   `herkunft`  `datei:zeile:spalte` des obersten Stackrahmens — der Ort im Quelltext.
      //   `message`/`stack`  Fastify-Pflichtfelder, sie tragen die Konstante.
      //
      // WIE MAN DAMIT ZUR URSACHE KOMMT: `herkunft` nennt die Zeile — dort steht die Meldung im
      // Quelltext, ohne Nutzerdaten. `code` und `type` sagen, welcher Zweig lief. `reqId` bindet
      // alle Zeilen eines Vorgangs zusammen. Und `herkunft`+`code`+`type` gruppieren gleiche
      // Ursachen zuverlässig — auch dann, wenn in der Meldung verschiedene Werte standen.
      err: serialisiereFehler,
    },
    // Dritte Linie. Mit den Serializern oben erreichen diese Felder den Logger gar nicht erst; die
    // Liste steht für den Fall, dass eine künftige Logzeile sie selbst mitgibt. `remove` löscht das
    // Feld, statt es durch einen Platzhalter zu ersetzen — ein `[redacted]` an einer Stelle, an der
    // ein Passwort erwartet wird, ist immer noch die Auskunft, dass dort eines war.
    redact: {
      paths: [
        "req.headers.authorization",
        "req.headers.cookie",
        "*.password",
        "*.passwort",
        "*.token",
        "*.secret",
        "*.email",
      ],
      remove: true,
    },
    // ÜBERNOMMEN AUS EXTS PARALLELBAU (`app-logger.ts:184-192`): jeder Logaufruf läuft hier durch,
    // Meldungstext und Feldobjekt gleichermassen. Die einzige Stelle, an der ein selbstgebauter
    // Freitext noch abgefangen werden kann — die Serializer sehen ihn nie.
    //
    // R-0623 (Ben, Nacharbeit 1): das Feldobjekt läuft ZUERST durch die Positivliste
    // (`log-positivliste.ts`) — nur gelistete Felder mit passendem Wert erreichen die Zeile; danach
    // die Geheimnissenke wie bisher. Ein Meldungstext, der den Text des mitgegebenen Fehlers
    // wiederholt (Fastifys Fehlerweg übergibt `error.message`), wird durch die Konstante ersetzt.
    hooks: {
      logMethod(this: unknown, argumente: unknown[], methode: (...a: unknown[]) => void): void {
        methode.apply(
          this,
          ohneFreienFehlertext(argumente).map((argument) => senkeUeberWert(argument)),
        );
      },
    },
  };
}

export function buildApp(
  services: AppServices = buildServices(),
  // Pedi 05.07. (Beta): optionale Werksreset-Fähigkeit. Standard = nicht verfügbar (Tests/Produktion);
  // nur der Desktop/Dev-Journal-Betrieb (server.ts) reicht eine echte Fähigkeit durch.
  //
  // JOB 2661: `log` ist der Prüfeinstieg für die Logsenke — ohne ihn ist der Logger derselbe,
  // er schreibt nur auf die Standardausgabe statt in einen lesbaren Puffer.
  //
  // R-0609 · Bens B13: `klaraAufraeumen` bekommt den Aufräumlauf DER Klara-Dienstinstanz dieser App
  // (Nachtrag fehlender Prüfprotokoll-Enden, dann Löschen abgelaufener Sitzungen). `server.ts`
  // startet ihn (`klara-aufraeumen.ts`); ohne Option läuft nichts (Tests).
  opts: {
    /** R-1648: ausdrücklich gebundene Installation, standardmäßig geschlossen. */
    kioskProfil?: KioskProfilQuelle;
    loeschmarkierungen?: LoeschmarkierungsAblage | undefined;
    routinenZeitsteuerung?: (lauf: (jetzt?: number) => Promise<ZeitplanLaufErgebnis[]>) => void;
    factoryReset?: FactoryReset;
    // P08-AC05: der SSO-Anbieter für die zweimalige Wiederanmeldung des Firmenresets. Ohne Angabe
    // derselbe Anbieter wie für die Anmeldung (`createOidcProviderFromEnv`); Tests setzen eine
    // Attrappe, weil kein Anbieter erreichbar ist.
    firmenresetOidc?: OidcProvider;
    log?: { senke?: LogSenke; stufe?: string };
    klaraAufraeumen?: (lauf: () => Promise<number>) => void;
    // R-2057: TLS am App-Port (`transport-tls.ts`). Nur `server.ts` reicht es durch; ohne Option
    // bleibt der Aufbau wie bisher (Tests mit `inject`, Klartextbetrieb).
    tls?: TransportTls | undefined;
    // AUFNAHME 20260922 · gesamt-pruefung-hintergrund: der Nachhol- und Abgleichlauf über DEN
    // Prüf-Worker dieser App (hintergrundpruefung.ts); `server.ts` startet ihn, Tests nicht.
    hintergrundpruefung?: (lauf: () => Promise<HintergrundlaufBericht | null>) => void;
    // produkt:20261007:klara-erinnerungen-kalender (Klara 10): der Takt der EINEN
    // Erinnerungssteuerung dieser App; `server.ts` startet ihn und meldet den Takt in ms zurück.
    // Ohne Option läuft nichts von selbst (Tests rufen den Lauf gezielt).
    klaraErinnerungen?: (lauf: () => Promise<KlaraErinnerungLaufbericht>) => number;
    /** Nur Dep-Einspeisung für beauftragte Adapterprüfungen, kein automatischer Lauf. */
    dNormAuftragsPort?: (port: KlaraDNormAuftragsPort) => void;
    /** R-0571: Wartezeit bis zur Wiederholung eines unvollständigen Verzeichnisabgleichs. */
    verzeichnisAbgleichWiederholungMs?: number;
    /**
     * BPA-13 · AC06: der Basisordner der SYNTHETISCHEN Codex-Arbeitsbereiche (je Auftrag ein
     * Unterordner). Ohne Angabe ein eigener Ordner im System-Temp-Verzeichnis — bewusst kein
     * Projektordner. Tests setzen einen eigenen Ordner.
     */
    kiCodexBasis?: string;
    /**
     * BPA-03 (produkt:20261011:assistenz-browser-aktionen): die Seitenprofile, auf denen Klara im
     * Browser handeln darf, und die Fristen des Befehlswegs. Ohne Angabe gibt es KEIN Profil — jede
     * Seite ist „nicht unterstützt" und endet in der Übergabe. Profile für echte Websites sind eine
     * eigene Entscheidung (O01); Tests und Prüfinstanzen setzen das synthetische Profil.
     */
    browserAktion?: {
      seitenprofile?: readonly BrowserSeitenprofil[];
      fristen?: { abholMs?: number; antwortMs?: number; taktMs?: number; ablaufMs?: number };
    };
    /**
     * produkt:20261008:klara-kalender: der Kalenderanbieter je Konto. Ohne Angabe die
     * Betreiber-Einspeisung (`kalenderAnbieterAusEnv`); Tests setzen ein Vertragsdouble.
     */
    klaraKalenderAnbieter?: (kontoId: string) => Promise<KalenderAnbieter | null>;
    /** produkt:20261008:klara-kalender: der Anschluss an den internen Scheduler, falls vorhanden. */
    klaraKalenderLauf?: KalenderLaufSteuerung;
  } = {},
): FastifyInstance {
  // SCRUM-490 R3 (B2, Fix 4): trustProxy gezielt aus env (KLARWERK_TRUST_PROXY) — request.ip = echte
  // Client-IP hinter dem bekannten Proxy-Hop; Default (unset) = false = Socket-Peer (heutiges Verhalten).
  // NIE blanket (spoofbar). Siehe resolveTrustProxy.
  // JOB 3655 — DER STARTVERTRAG, VOR ALLEM ANDEREN UND SYNCHRON.
  //
  // WARUM GENAU HIER, vor der ersten Zeile Aufbau: Es gibt in dieser Funktion bereits einen
  // start-abbrechenden Konfigurationswächter derselben Art — `authRoutes()` ruft weiter unten
  // `assertCookieSecurityConfig()` und lässt `buildApp` werfen, wenn in Produktion jemand das
  // Secure-Flag abschalten will. Der Startvertrag ist dieselbe Bauart, nur breiter, und steht
  // deshalb an derselben Stelle im Ablauf, nur früher: Eine Instanz, der ein Pflichtwert fehlt,
  // soll gar nicht erst entstehen — nicht entstehen und dann nie bereit werden.
  //
  // FEHLT ETWAS, NENNT DIE MELDUNG ALLE FEHLENDEN NAMEN AUF EINMAL (StartvertragError), damit
  // niemand dreimal neu startet, um drei Namen zu erfahren.
  pruefeStartvertrag(process.env);
  const app = Fastify({
    trustProxy: resolveTrustProxy(),
    logger: baueLoggerOptionen(opts.log),
    // DAT-1 (Review 21.10.2026): der `onReady`-Haken unten wartet den Neuaufbau der Suchprojektion
    // ab; Fastifys Vorgabe von 10 s riss ihn ab rund 2.300 Objekten bei jedem Start. Begründung und
    // Nachfolge (Hintergrundlauf) an der Konstante.
    pluginTimeout: SUCHPROJEKTION_STARTFRIST_MS,
    ...(opts.tls ? { serverFactory: tlsServerFabrik(opts.tls) } : {}),
  });
  // GHSA-3m5p-2c4r-xxw2: eine Hop-Anzahl wird verworfen (resolveTrustProxy). Ohne diese Zeile sähe ein
  // Betreiber nur, dass alle Drosseln plötzlich gegen die Proxy-IP zählen.
  if (isHopCountTrustProxy()) {
    app.log.warn(
      "KLARWERK_TRUST_PROXY ist eine Hop-Anzahl und wird nicht mehr beachtet (GHSA-3m5p-2c4r-xxw2) — die IP-Adresse(n) des Proxys eintragen.",
    );
  }
  // SCRUM-498 B2: einheitliche Backpressure-Antwort. Ein Modell-Cap-Überlauf (ModelCapacityError) wird
  // von der Reasoner-Kette bis hierher durchgereicht → 503 + Retry-After (kein 500/Crash). Jeder andere
  // Fehler wird formtreu an Fastifys Standard-Fehlerbehandlung weitergereicht (Validierungs-400 etc.
  // unverändert).
  app.setErrorHandler(modelBusyErrorHandler);
  // Aufnahme gesamt-ki-laufprotokoll (R-2071): je KI-Lauf eine strukturierte Logzeile `ki_lauf`
  // (nur Metadaten, s. `kiLaufLogzeile`) über den App-Logger mit seinen Redaktionsregeln.
  // Ben R2 B5 (R-2071, Tracing): je Anfrage ein Trace-Kontext nach W3C Trace Context — ein
  // eingehender `traceparent` wird fortgesetzt, sonst entsteht ein neuer Trace. Jeder KI-Lauf der
  // Anfrage trägt `traceId`, seinen Span, den Span der Anfrage und die Anfragekennung (`request.id`,
  // dieselbe wie in den Anfrage-Logzeilen). Geöffnet im `preHandler`, also NACH dem Lesen des
  // Körpers: die Stream-Ereignisse des Körpers laufen sonst außerhalb des Kontexts, und der Handler
  // samt aller asynchronen Fortsetzungen läuft hier sicher darin.
  app.addHook("preHandler", (request, _reply, done) => {
    mitProduktwissenAnfrage(request, () =>
      mitKiTrace(traceKontextAus(request.headers.traceparent, request.id), done),
    );
  });
  // Optional aufgerufen: Prüfaufbauten ersetzen `modelRuns` teils durch eine schmale Attrappe nur
  // mit `recent` (tests/deploy-health-commit) — die App muss auch dann entstehen.
  services.modelRuns.logAn?.((zeile) => app.log.info(zeile, "ki_lauf"));
  // R-0679: ohne Mailserver landet jede Nachricht ersatzweise im Protokoll — Ereignis und Betreff,
  // nie Empfänger oder Text (Begründung in `notifications/src/mailer.ts`).
  if (services.mailer instanceof ConsoleMailer) {
    services.mailer.logAn((zeile) => app.log.warn(zeile, "mail_ersatzzustellung"));
  }
  const preisgrundlage = services.modelRuns.preisgrundlage?.();
  if (preisgrundlage?.fehler) {
    app.log.warn({ event: "ki_preisliste" }, preisgrundlage.fehler);
  }
  // G27 R1 / Entscheidung 06 §3 — DIE READINESS-BINDUNG.
  //
  // `onReady` ist der von Fastify vorgesehene asynchrone Start-/Ready-Pfad: `app.ready()`,
  // `app.listen()` und `app.inject()` warten ihn ab, und ein Fehler darin lässt die App gar nicht
  // erst bereit werden. Genau das verlangt 06 §3 — „der notwendige Lauf wird synchron abgewartet,
  // bevor die Anwendung als vollständig bereit gilt", und bei Fehlschlag bleibt sie fail-closed
  // (06 §2, `FAILED`). Ein Hintergrundlauf mit gleichzeitig positiver Readiness ist ausdrücklich
  // verboten; ein `void`-Aufruf hier wäre genau der.
  //
  // GENAU EINMAL JE APP-INITIALISIERUNG (06 §5): `onReady` läuft je Instanz einmal, nicht je
  // Request und nicht je Route.
  //
  // G27 R2 (Entscheidung 15 §A): die Betriebsfolge selbst steht seit dieser Welle in
  // `search-projection-startup.ts`. Sie ist unverändert dieselbe — sie ist nur nicht mehr privat,
  // weil der CLI-Seed sie ebenfalls braucht und sie bis dahin nicht erreichen konnte. Kein
  // zweiter Weg, keine zweite Zustandsmaschine: `stelleSuchprojektionBereit` ist der EINE Einstieg
  // für App-Ready und `runSeed()`. Er wirft, wenn die Instanz nicht `V2_ACTIVE` erreicht — die App
  // wird dann nie ready und die Suche bleibt fail-closed.
  // R-1133: eingeplante Indexschreibvorgänge der Entwürfe laufen ausserhalb des Speicherwegs
  // (`CaptureService.indexiere`). Beim Schliessen werden sie abgewartet, damit der Aufrufer den Pool
  // nicht mitten in einem Schreibvorgang beendet. Optional gerufen: Prüfattrappen ersetzen
  // `capture` teils durch Doppel ohne diese Methode.
  app.addHook("onClose", async () => {
    await services.capture.indexArbeitAbgeschlossen?.();
  });
  app.addHook("onReady", async () => {
    await stelleSuchprojektionBereit(services.ko);
    // R-1133 — DER ABGLEICH DES ENTWURFSINDEX, BEWUSST NICHT ABGEWARTET. Anders als die
    // Suchprojektion oben ist dieser Index kein Bereitschaftsmerkmal: er ist ausdrücklich nicht die
    // Wahrheit und darf den Eingabefluss nicht blockieren (R-1133). Ein Altbestand ohne Index macht
    // die App also nicht unbereit; der Lauf zieht ihn im Hintergrund nach, jedes Speichern
    // indiziert ohnehin selbst. Ein Fehler geht über den `err`-Serializer ins Protokoll — auch der
    // einer Prüfattrappe ohne diese Methode: der Aufruf steht deshalb IN der Zusage, nicht davor.
    void Promise.resolve()
      .then(() => services.capture.gleicheEntwurfsIndexAb())
      .catch((fehler: unknown) => {
        app.log.warn({ err: fehler, event: "entwurfsindex_abgleich" }, "Entwurfsindex-Abgleich");
      });
    // JOB 3655 — DER STARTBERICHT. Er ist BEWUSST erst hier angesiedelt und BEWUSST nicht
    // start-entscheidend: ein Bericht ist kein Betriebsmittel. Scheitert der Bestandsbefund, sagt
    // er „unbekannt" (nie „leer") und der Start geht weiter. Die start-entscheidende Prüfung ist
    // schon gelaufen — synchron, ganz oben in dieser Funktion.
    //
    // Der Bestand wird über `listForSearch` gezählt, nicht über `list`: derselbe Bestand, aber ohne
    // die Rumpf-Inhalte — die Frage lautet „wie viele", nicht „welche".
    const bestand = await ermittleBestand(
      {
        wissensobjekte: () => services.ko.listForSearch({}),
        konten: () => services.auth.listUsers(),
      },
      // RUNDE 2, KORREKTURPFLICHT 2: Der Fehler selbst geht NICHT in den Bericht, sondern hier
      // durch den `err`-Serializer dieser Datei — den einen Kanal, der dafür gebaut ist. Er lässt
      // Typ, Code und Herkunft stehen und ersetzt Meldung und Stack durch eine Konstante. Ein
      // Treiberfehler, der die Verbindungszeichenkette in seiner Meldung trägt, kommt damit nicht
      // mehr ins Protokoll — und die Diagnose („welche Abfrage, welcher Fehlertyp, welche Zeile")
      // bleibt trotzdem vollständig.
      (quelle, fehler) => {
        app.log.warn(
          { err: fehler instanceof Error ? fehler : new Error("Bestandsabfrage gescheitert") },
          `Bestandsabfrage gescheitert: ${quelle}`,
        );
      },
    );
    // Der Bericht geht als FELDOBJEKT in die Logzeile, nicht als fertiger Satz — nur so übersteht
    // jeder Vertragsname die Senke unverändert (s. `Startmangel` in start-vertrag.ts: `senkeUeberWert`
    // lässt reine GROSSBUCHSTABEN_MIT_UNTERSTRICH durch, ein Satz mit einem 24-Zeichen-Namen darin
    // wird dagegen zu `[redacted]`).
    app.log.info({ startvertrag: startbericht(process.env, bestand) }, "KLARWERK Startbericht");
  });
  // produkt:20261007:spaces: jede angemeldete Anfrage trägt die Spaces, deren Inhalte das Konto
  // lesen darf — ausgewertet allein in `sichtbarkeit.ts` (Detail, Liste, Suche, Anhänge, Klara).
  const guards = makeGuards(services.auth, {
    istProduktwissenEigentuemer: async (id) => (await services.produktwissen.stand())?.owner === id,
    spaceLesbar: async (user) => lesbareSpaces(await services.spaces.aktuelle(), user.id),
  });

  // produkt:20261011:peter-p14 · B-07 (Nacharbeit 5): der gespeicherte Bestandsstempel ist ein
  // Fingerabdruck über ALLE aktiven Einträge — auch über unsichtbare. Er verlässt den Server in KEINER
  // JSON-Antwort (Regel und Grenzen: knowledge-object/src/pruefbasis.ts, `ohneBestandsstempel`).
  // Als Hook der Wurzel, VOR den Routenregistrierungen: er gilt damit für jede Route dieser App.
  app.addHook("preSerialization", async (_request, _reply, payload) =>
    ohneBestandsstempel(payload),
  );

  // D5 (KI aus, Lauf 5 Runde 3 — Bens B2): die Abschalt-Epoche einer Klara-Frage wird beim EINGANG
  // festgehalten, als ERSTER onRequest-Hook dieser App — vor dem asynchronen Anmelde-Hook der Add-on-API
  // darunter, der bei `KLARWERK_ADDON_API=1` auch Sitzungsanfragen an `/api/ask` authentifiziert. Wer
  // dort (oder später vor dem Dienst) während einer Aus-/Wiedereinschaltung wartet, trägt die ALTE
  // Epoche und bleibt entwertet. Nur die beiden D5-Eingänge; synchron, ohne Warten, ohne Inhalt.
  // R-0700: Klaras eigener Ausführungszugang ist der dritte Frage-Eingang und gehört dazu.
  app.decorateRequest("askKiBeginn", null);
  app.addHook("onRequest", async (request) => {
    const pfad = request.routeOptions.url;
    if (
      request.method === "POST" &&
      (pfad === "/api/ask" ||
        pfad === "/api/kiosk/fragen" ||
        pfad === "/api/reasoner" ||
        pfad === "/api/klara/sessions/:sessionId/execute")
    ) {
      request.askKiBeginn = services.ask.kiStand() ?? null;
    }
  });

  // R-0544 / R-0797 (Aufnahme gesamt-csrf-schutz): schreibende Aufrufe mit Session-Cookie nur aus
  // der eigenen Herkunft — vor dem Add-on-Anmeldehook, s. `registerHerkunftspruefung` in csrf.ts.
  registerHerkunftspruefung(app);

  // Add-on-API (Klara-Panel), hinter KLARWERK_ADDON_API: CORS NUR bei aktivem Flag, NUR für die eine
  // validierte Add-in-Origin und NUR für POST /api/ask UND POST /api/check-text (SCRUM-491 Slice 5).
  // Flag AUS → gar nicht registriert → keine CORS-Header (exakt heutiges Verhalten). Kein
  // credentials-Modus: der Add-in-Pfad nutzt einen Key-Header, keine Cookies — so werden Session-Cookies
  // nie cross-origin exponiert.
  // ben-Review SCRUM-490 (P2): (1) Origin fail-closed validieren — "*"/leer/malformed → gar kein CORS
  // (resolveAddonOrigin === null). (2) Scope über einen Delegator strikt auf die Add-on-Pfade begrenzen;
  // alle anderen Routen bekommen { origin: false } → keinerlei CORS-Header (nicht mehr app-weit).
  //
  // Aufnahme gesamt-integrations-api (R-0677/R-0688/R-0698/R-0704): derselbe Anmeldehook nimmt
  // zusätzlich DIENST-SCHLÜSSEL an (`dienst-schluessel.ts`) — unabhängig vom Klara-Flag, sobald
  // `KLARWERK_SERVICE_KEYS` mindestens einen gültigen Eintrag hat. Ein Dienst-Schlüssel erreicht
  // nur die Routen seiner Rechte (`DIENST_ROUTEN`, sonst 403) und zählt gegen seine eigene Grenze
  // (429 + Retry-After). CORS und das Add-in-Bündel bleiben allein am Klara-Flag.
  const dienstLage = ladeDienstSchluessel();
  for (const grund of dienstLage.fehler) {
    console.warn(`[dienst-schluessel] Eintrag verworfen: ${grund}`);
  }
  const dienstBremse = new Anfragebremse();
  if (addonApiEnabled() || dienstLage.schluessel.length > 0) {
    // SCRUM-490 D2: request-lokaler Auth-Kontext. Der Add-on-Key wird hier GENAU EINMAL pro Request
    // validiert und der Principal (Capabilities ask.validated + checktext.validated) am Request
    // getragen; Rate-Limiter, allowList und
    // Handler LESEN ihn danach nur noch (keine erneute Key-Prüfung → die von ben gemeldete
    // Dreifach-Validierung entfällt). Der Hook ist vor rate-limit registriert, damit die Drossel den
    // fertigen Principal sieht.
    //  - Key vorhanden + gültig  → Principal; erlaubt AUSSCHLIESSLICH die in ADDON_ROUTES gelisteten
    //    Endpunkte (POST /api/ask mit ask.validated, POST /api/check-text mit checktext.validated),
    //    jede andere Route/fehlende Capability → 403 (Deny-by-default, kein Teilzugriff).
    //  - Key vorhanden + ungültig → 401 (kein Fallback auf Session mit falschem Key).
    //  - kein Key                → Session-Kontext (Live-App unverändert).
    app.decorateRequest("authContext", null);
    // SCRUM-490 R2 (B2): IP-Drossel für fehlgeschlagene Add-on-Auth-Versuche (falscher/fehlender Key)
    // gegen die Add-on-Endpunkte. Ein gültiger Key läuft über addonRateLimit; eine gültige Session ist
    // ausgenommen (Session-Pfad ungedrosselt).
    const authAttemptThrottle = new AddonAuthAttemptThrottle(addonAuthThrottleConfigFromEnv());
    app.addHook("onRequest", async (request, reply) => {
      const auth = resolveAddonAuth(request, dienstLage);
      // SCRUM-490 R3/R4 (B2): Throttle für fehlgeschlagene Add-on-Auth-Versuche — VOR dem 401/Principal.
      //  Fix 3: ein UNGÜLTIGER Key zählt auf JEDER Route (kein 401/403-Gültigkeitsorakel, keine
      //         ungedrosselte Fremdroute); fehlende Auth zählt gegen die NORMALISIERTEN Add-on-Endpunkte
      //         (Trailing-Slash/%-Enkodierung/Case/Dot-Segmente, isAddonEndpointPath).
      //  Fix 2: eine „gültige Session" wird ECHT authentifiziert (auth.authenticate) — ein gefälschter
      //         Bearer/erfundenes kw_session-Cookie umgeht die Zählung NICHT (nicht nur Token-Präsenz).
      //  R4/Fix 1: NUR ein ECHTER Preflight (OPTIONS OHNE Key-Header) ist ausgenommen. OPTIONS MIT
      //         gesetztem x-klarwerk-addon-key ist KEIN legitimer Preflight (Browser senden auf dem
      //         Preflight nie den Key), sondern ein Auth-Versuch → wird gezählt (schließt das 401/403-
      //         Orakel via OPTIONS). Key-Präsenz = auth.kind ist „valid"/„invalid" (nicht „none").
      const hasKey = auth.kind === "valid" || auth.kind === "invalid";
      const isRealPreflight = request.method === "OPTIONS" && !hasKey;
      if (!isRealPreflight) {
        let failed: boolean;
        if (request.method === "OPTIONS") {
          // OPTIONS MIT Key → immer Versuch (unabhängig von der Key-Gültigkeit, damit weder 401 noch 403
          // via Preflight ein ungedrosseltes Gültigkeitsorakel bleibt).
          failed = true;
        } else if (auth.kind === "invalid") {
          failed = true;
        } else if (auth.kind === "valid") {
          failed = false;
        } else if (isAddonEndpointPath(request.raw.url)) {
          const token = tokenFromRequest(request);
          const validSession = token ? Boolean(await services.auth.authenticate(token)) : false;
          failed = !validSession;
        } else {
          failed = false;
        }
        if (failed && !authAttemptThrottle.registerFailure(request.ip, Date.now())) {
          reply
            .code(429)
            .header("retry-after", String(authAttemptThrottle.retryAfterSeconds()))
            .send({
              error: "RATE_LIMITED",
              message: "Zu viele Zugangsversuche — bitte später erneut.",
            });
          return reply;
        }
      }
      if (auth.kind === "invalid") {
        reply.code(401).send({
          error: "UNAUTHENTICATED",
          message: auth.dienst ? "Ungültiger Dienst-Schlüssel." : "Ungültiger Add-in-Zugang.",
        });
        return reply;
      }
      if (auth.kind === "valid" && auth.principal.dienst) {
        request.authContext = { authKind: "addon", principal: auth.principal };
        const route = matchDienstRoute(request.method, request.routeOptions?.url, request.raw.url);
        if (!route || !principalHasCapability(auth.principal, route.recht)) {
          reply.code(403).send({
            error: "FORBIDDEN",
            message: "Dieser Dienst-Schlüssel hat kein Recht für diese Anfrage.",
          });
          return reply;
        }
        const urteil = dienstBremse.zaehle(
          auth.principal.id,
          auth.principal.dienst.grenze,
          Date.now(),
        );
        if (!urteil.erlaubt) {
          reply
            .code(429)
            .header("retry-after", String(urteil.wartenSek))
            .send({
              error: "RATE_LIMITED",
              message: bremsSatz("dienst", sprache(request), urteil.wartenSek),
              wartenSek: urteil.wartenSek,
            });
          return reply;
        }
        return;
      }
      if (auth.kind === "valid") {
        request.authContext = { authKind: "addon", principal: auth.principal };
        // ben-Review: der kanonische routeOptions.url-Check allein reicht nicht — Fastify normalisiert
        // Prozent-Enkodierung (z. B. /api/%61sk, /%2e%2e/api/ask) und würde solche Requests auf die
        // Ziel-Route matchen. matchAddonRoute verlangt daher zusätzlich, dass der ROHE, un-normalisierte
        // Pfad (request.raw.url) byte-genau dem erlaubten Pfad entspricht. Klara sendet ausschließlich
        // die literalen Pfade → kein legitimer enkodierter Aufruf → risikolos. Und der Principal muss
        // GENAU das schmale Recht der Route tragen (Least-Privilege). Beides Defense-in-Depth.
        const route = matchAddonRoute(request.method, request.routeOptions?.url, request.raw.url);
        if (!route || !principalHasCapability(auth.principal, route.capability)) {
          reply.code(403).send({
            error: "FORBIDDEN",
            message: "Add-in-Zugang für diese Route/Capability nicht erlaubt.",
          });
          return reply;
        }
        return;
      }
      request.authContext = { authKind: "session", principal: null };
    });
    // SCRUM-490 D3: Drossel für den Add-on-Pfad. global:false → greift NUR auf Routen mit
    // `config.rateLimit` (POST /api/ask; Slice 5: /api/check-text), nicht app-weit. Die eigentliche
    // Enge (nur addon-Principal, gekeyt auf den Actor; Session-Requests exempt) steckt in
    // addonRateLimit(). Flag AUS → hier gar nicht registriert → /api/ask exakt wie heute.
    app.register(rateLimit, { global: false });
    const addonOrigin = addonApiEnabled() ? resolveAddonOrigin() : null;
    if (addonOrigin !== null) {
      app.register(
        cors,
        () =>
          (req: FastifyRequest, cb: (err: Error | null, options: FastifyCorsOptions) => void) => {
            const path = (req.url ?? "").split("?")[0];
            if (path === ADDON_ASK_PATH || path === ADDON_CHECK_TEXT_PATH) {
              cb(null, {
                origin: addonOrigin,
                methods: ["POST", "OPTIONS"],
                allowedHeaders: ["Content-Type", ADDON_KEY_HEADER],
                credentials: false,
              });
            } else {
              cb(null, { origin: false });
            }
          },
      );
    }
    // SCRUM-490 H: das statische Klara-Add-in-Bundle unter /addin/* — NUR bei aktivem Flag. Traversal-
    // sicher (explizite Datei-Map), kein Directory-Listing, öffentlich lesbar (kein Key), berührt den
    // Add-on-Auth/Throttle-Pfad nicht und öffnet keinen neuen API-Weg. Flag AUS → nicht registriert → 404.
    if (addonApiEnabled()) {
      app.register(addinStaticRoutes());
    }
  } else {
    // Nacharbeit 2 (Bens Befund): auch OHNE Klara-Flag und ohne einen einzigen konfigurierten
    // Dienst-Schlüssel bleibt der Anmeldehook für den Dienst-Schlüssel-Kopf wirksam. Wird der letzte
    // Schlüssel entfernt, sendet ein angebundenes System ihn womöglich weiter — er ist dann ein
    // ungültiger Anmeldeversuch (401, gedrosselt wie oben) und fällt NICHT auf eine mitgesendete
    // Sitzung zurück. Ohne den Kopf bleibt jede Anfrage exakt wie vorher (kein authContext, kein
    // CORS, keine Drossel).
    const dienstFehlversuche = new AddonAuthAttemptThrottle(addonAuthThrottleConfigFromEnv());
    app.addHook("onRequest", async (request, reply) => {
      if (resolveAddonAuth(request, dienstLage).kind !== "invalid") {
        return;
      }
      if (!dienstFehlversuche.registerFailure(request.ip, Date.now())) {
        reply.code(429).header("retry-after", String(dienstFehlversuche.retryAfterSeconds())).send({
          error: "RATE_LIMITED",
          message: "Zu viele Zugangsversuche — bitte später erneut.",
        });
        return reply;
      }
      reply.code(401).send({ error: "UNAUTHENTICATED", message: "Ungültiger Dienst-Schlüssel." });
      return reply;
    });
  }

  // Aufnahme gesamt-integrations-api (R-0842): die Bremse für modellgestützte Anfragen ANGEMELDETER
  // Nutzer — nach dem Anmeldehook oben, damit Schlüsselzugänge schon erkannt sind und nicht doppelt
  // zählen. `KLARWERK_KI_ANFRAGEN_MAX=aus` schaltet sie ab (s. ki-anfragebremse.ts).
  registriereKiAnfragebremse(app, {
    authenticate: (token) => services.auth.authenticate(token),
    grenze: kiGrenzeAusEnv(),
  });

  // JOB 1113 (JOB-947-B3): /health nennt jetzt zusätzlich VERSION und DEPLOY-COMMIT.
  //
  // JOB 947 nannte den Zustand davor K-VAKUUM: ein `/health`, das nur `{"status":"ok"}` liefert,
  // kann nicht unterscheiden, WELCHER Stand antwortet — „Coolify Success" belegte damit den
  // Deploy-Lauf, nie den Deploy-Stand. Genau eine Auslieferung (Ship 9) hat den Commit einmal von
  // Hand gegengelesen; ab hier ist das eine Abfrage statt einer Erinnerung.
  //
  // `status` bleibt unverändert `"ok"` — der Container-Healthcheck (`Dockerfile:42-43`) prüft
  // genau dieses Feld, und die bestehenden Bestandstests binden es. Die beiden neuen Felder sind
  // rein additiv.
  //
  // R-0794 (deploy-health-commit, Ben B8): dieselbe Adresse nennt zusätzlich den KI-Zustand
  // (`ai` — wortgleich zu /api/ai-status, dieselbe `publicStatus()`, keine zweite Wahrheit) und die
  // letzten KI-Läufe (`aiRuns`, abstrahiert, s. `health-ki-laeufe.ts`). Anders als die Statusroute
  // stößt /health KEINEN Erreichbarkeits-Probe an: der Container-Healthcheck fragt alle 30 s, und
  // das soll kein Modell-Ping werden — `ai.reachable` ist hier der zuletzt gemessene Stand.
  //
  // Ben B9: EINE Auskunft je App-Instanz — sie hält höchstens eine Laufprotokoll-Abfrage im Flug,
  // damit wiederholte Healthchecks bei hängender Datenbank nicht den gemeinsamen Pool belegen.
  const kiLaeufe = kiLaeufeAuskunft(services.modelRuns);
  app.get("/ready", async (_request, reply) => {
    let bereit = false;
    try {
      bereit = services.readiness ? await services.readiness() : true;
    } catch {
      // Oeffentlich nur die Verfuegbarkeit, niemals Datenbank- oder Verbindungsdetails.
    }
    return reply.code(bereit ? 200 : 503).send({ status: bereit ? "ok" : "unavailable" });
  });
  app.get("/health", async () => ({
    status: "ok",
    version: buildVersion(),
    commit: buildCommit(),
    instanz: instanzAdresse(),
    ai: services.reasoner.publicStatus(),
    aiRuns: await kiLaeufe(),
  }));
  // FR-RSN-05 + WP-VIP2-GATE (bens P1): die beiden OEFFENTLICHEN Status-Routen sind ABSTRAHIERT —
  // KEIN Provider-/Modellname (der stand hier frueher anonym lesbar). Provider-Details liefert
  // ausschliesslich die ECHTE Admin-Sicht GET /api/reasoner/config (users.manage — WP-VIP2-GATE-2
  // Fix 3/4).
  // AUFTRAG-mega69 B2 (bens sammel65, Punkt 4 — der Vertrag ehrlich benannt): der oeffentliche
  // Status ist seit D-AISTATE/mega67 BEWUSST breiter als {active, mode}: er traegt zusaetzlich
  // `reachable` sowie die abstrakten per-Aufgabe-Karten `tasks` (nutzbar?) und `billable`
  // (Cloud KANN fuer diese Aufgabe kostenpflichtig genutzt werden — eine Moeglichkeit, keine
  // Abrechnungstatsache). Damit ist je Aufgabe ableitbar, ob die Kette Cloud oder Nicht-Cloud
  // enthaelt — weniger als Anbieter-/Modelloffenlegung, aber mehr als frueher; das ist eine
  // BEWUSSTE Vertragsentscheidung (Kostenhinweis fuer alle Rollen), keine stille Erweiterung.
  // Beide öffentlichen Auskünfte lesen ausschließlich den Cache; ein bewusster Admin-Probelauf bleibt separat.
  app.get("/api/reasoner/status", async () => {
    return services.reasoner.publicStatus();
  });
  app.get("/api/ai-status", async () => {
    return { ai: services.reasoner.publicStatus() }; // §2.1: ist die KI verfügbar?
  });
  // R-0599 (Ben nacharbeit-2): die KI-Lage der Kopfzeile — ob gerade eine externe, eine hausinterne
  // oder keine KI arbeitet, WELCHER Anbieter dahintersteht und woher er kommt. Für JEDEN
  // angemeldeten Nutzer (`ko.read`), nicht anonym: die beiden Statusrouten oben bleiben abstrahiert
  // (WP-VIP2-GATE). Bewusst OHNE Modellnamen (Admin-Sicht) und ohne Schlüssel — der Anbieter ist
  // die Datenschutzauskunft, die ein Mensch braucht, bevor seine Inhalte hinausgehen.
  app.get("/api/ki-lage", async (request, reply) => {
    const user = await guards.requirePermission("ko.read", request, reply);
    if (!user) {
      return;
    }
    reply.code(200).send(services.reasoner.kiLage());
  });

  // ============================================================================================
  // W1 S4 — KLARA-STATUS, SITZUNG UND ZUSTIMMUNG (KW-S4-04 §13-100)
  // ============================================================================================
  //
  // NUR VERDRAHTUNG. Die Auflösung entsteht im Reasoner-Modul (`resolveKlaraPolicy`), die
  // Sitzungsführung im Dienst; hier wird beides zusammengesteckt und registriert.
  //
  // Die Policyquelle liest die VORHANDENE Reasoner-Konfiguration bei jedem Zugriff frisch — eine
  // Kopie oder ein Zwischenspeicher wäre eine zweite Wahrheit, und eine Admin-Änderung würde
  // erst beim nächsten Neustart wirken. `configStatus()` liefert genau die Felder, die der
  // Resolver braucht; Klara bekommt dadurch KEINE eigene Konfiguration (KW-S4-04 §129).
  //
  // Die beiden bestehenden Statusrouten darüber bleiben unverändert: Klara-spezifische Policy dort
  // hineinzuziehen ist das ausdrückliche No-Go aus KW-S4-04 §54.
  // KW-KA4: DERSELBE Dienst, zwei Aufrufer. Er stand bis hierher inline in der Registrierung; für
  // die Einwilligung je Dokument braucht ihn auch `askRoutes` (Ausführungstor vor dem Ask). Eine
  // zweite Instanz wäre eine zweite Wahrheit über denselben Sitzungsbestand — deshalb wird die
  // vorhandene gehoben und weitergereicht, nicht kopiert. Keine neue Ablage, keine neue Route.
  const klaraSessions = new KlaraSessionService({
    repo: services.klaraSessions,
    // Peter, 24.11.2026: für den aktuellen Betrieb und Demos an, aktiv ausschaltbar.
    externeKiStandardAn: true,
    // R-0609: jede Erteilung und jedes Ende einer Zustimmung geht in die Hash-Kette des
    // Prüfprotokolls — der Nachweis überdauert das Fortschreiben und Aufräumen der Zustimmungszeile.
    ...(services.audit ? { protokoll: services.audit } : {}),
    policy: () => {
      const config = services.reasoner.configStatus();
      const antwortWahl = config.taskConfig.perTask.answer ?? config.taskConfig.global;
      // W1 S4 R2 (BEN ROT-1): DIE EFFEKTIVE ANSWER-BINDUNG entscheidet, nicht die globale
      // Bevorzugung. `config.provider`/`config.model` beschreiben den bevorzugten aktiven
      // Provider; bei gleichzeitig verdrahtetem Cloud UND Local und Admin-Wahl
      // `answer = local` meldete der Kopf dadurch `internal` MIT dem Cloud-Anbieter.
      // `config.effectiveProvider.answer` ist die taskbezogene Wahrheit, die der Reasoner
      // ohnehin schon führt — sie wird hier durchgereicht, nicht nachgerechnet.
      //
      // JOB 3134 (KI-WAHL): DER RESOLVER KENNT DREI MODI, KEINE ANBIETER (`klara-policy.ts`,
      // ausserhalb der Zielpfade dieses Auftrags). Eine ausdrückliche Anbieterwahl (openai/anthropic)
      // ist auf der WUNSCHseite „extern" — dort geht sie als `cloud` hinein, damit `adminModeOf`
      // sie nicht über den Auto-Zweig an `cloudConfigured` hängt und aus „Claude gewählt, nicht
      // eingerichtet" ein „intern" macht. Der ANBIETER selbst reist über `providerLabel`: nicht der
      // globale Bevorzugte, sondern der, der die Aufgabe `answer` WIRKLICH bedient — die Zustimmung
      // bindet damit an den tatsächlichen Empfänger, und ein Anbieterwechsel entwertet sie
      // (`klaraConfigurationVersion`). `cloudConfigured` ist entsprechend „DIESER Anbieter ist
      // eingerichtet", damit der Abweichungsgrund `external_not_configured` statt
      // `policy_incomplete` heisst, wenn Pedi einen Anbieter wählt, der keinen Schlüssel hat.
      const gewaehlterAnbieter =
        antwortWahl === "openai" || antwortWahl === "anthropic" ? antwortWahl : null;
      const antwortAnbieter = config.effectiveAnbieter.answer;
      const antwortCloud =
        antwortAnbieter === "openai" || antwortAnbieter === "anthropic"
          ? config.cloudProviders[antwortAnbieter]
          : null;
      return {
        choice: gewaehlterAnbieter ? "cloud" : antwortWahl,
        source: config.policySource,
        // ==========================================================================================
        // JOB 3666 — DIE ZENTRALE KI-FREIGABE, HIER UND NUR HIER DURCHGEREICHT.
        // ==========================================================================================
        //
        // JOB 3502 hat den Resolver auf dieses Feld eingerichtet und in `klara-policy.ts:162-166`
        // wörtlich aufgeschrieben, welche Zeile hier fehlt. Solange sie fehlte, war das Feld im
        // ganzen Produkt nirgends gesetzt — und `klara-policy.ts:430` liest
        // `input.zentralFreigegeben !== false`, was bei `undefined` WAHR ergibt. Klara und der
        // Word-Weg verhielten sich also, als wäre die öffentliche KI freigegeben, während der Kern
        // (`reasoner/src/service.ts`, `oeffentlicheKiErlaubt`) seit JOB 3549 genau umgekehrt
        // entscheidet. Zwei Wege, eine Regel, zwei Antworten — das ist der Fehler, den Pedi am
        // 11.09. benannt hat („gleiche Funktionen anders behandeln auf jeweiligen Seiten").
        //
        // `=== true` IST DIE LESART DES KERNS, ZEICHEN FÜR ZEICHEN: nur `true` zählt, `false` und
        // „fehlt" sperren gleich (Pedi 10.09. 21:25: „Im Zweifel gilt: gesperrt"). Hier wird sie
        // nicht ENTSCHIEDEN, sondern DURCHGEREICHT — die Entscheidungsstelle bleibt im Kern, und
        // eine zweite Sperre gibt es auch nach diesem Auftrag nicht. Der zweite Schalter der
        // Adminfreigabe (vertrauliche Inhalte) geht NICHT an den Resolver — er erfährt die Einstufung
        // eines Inhalts nirgends —, sondern als `vertraulichFreigegeben` an die Deckungsprüfung des
        // markierten Dokumenttexts (gesamt-ki-freigaberegeln, Ben Nacharbeit 2).
        //
        // ES IST DIESELBE FRISCHE LESUNG wie alles andere hier oben (`configStatus()` je Zugriff):
        // eine Rücknahme der Freigabe wirkt ohne Neustart, und sie entwertet laufende Zustimmungen,
        // weil das Feld in `klaraPolicyVersion` eingeht.
        zentralFreigegeben: config.taskConfig.kiFreigabe?.oeffentlicheKi === true,
        // gesamt-ki-freigaberegeln (Ben Nacharbeit 2): die zweite Adminfreigabe für den markierten
        // Dokumenttext — die Entscheidung des Kerns, frisch je Zugriff, nicht nachgerechnet.
        vertraulichFreigegeben: services.reasoner.vertraulicheAusleitungFreigegeben(),
        effectiveAnswerProvider: config.effectiveProvider.answer ?? "deterministic",
        cloudConfigured: gewaehlterAnbieter
          ? config.cloudProviders[gewaehlterAnbieter].configured
          : config.cloudConfigured,
        localConfigured: config.localConfigured,
        providerLabel: antwortCloud?.name ?? config.provider,
        modelLabel: antwortCloud ? antwortCloud.name : config.model,
        localProviderLabel: config.localProvider,
        // Bens B3: der wirksame Anbieter JE AUFGABE, dazu `global` für die Urteile. Ohne diese
        // Karte öffnete eine an `answer` gebildete Zustimmung jede andere Aufgabe — auch eine, die
        // der Reasoner an einen anderen Anbieter schickt. Sie geht in die Konfigurationsversion ein
        // (Wechsel entwertet) und entscheidet im Tor, welche Aufgabe die Zustimmung tragen darf.
        aufgabenAnbieter: {
          ...config.effectiveAnbieter,
          global: config.effectiveAnbieterGlobal ?? "unbekannt",
        },
      };
    },
  });
  // R-0609 · Bens B13: der Aufräumlauf GENAU DIESER Instanz geht an den Auslöser in `server.ts`.
  opts.klaraAufraeumen?.(() => klaraSessions.raeumeAbgelaufeneAuf());
  // produkt:20261007:klara-erinnerungen-kalender (Klara 10): Dienst und EINE Steuerung über
  // DIESELBE Ablage. Die Steuerung liest vor jeder Zustellung das Konto heute (`kontoLesen`) und die
  // eigene Quelle; ihr Takt läuft in `server.ts` (kein Chat-Wecker, keine zweite Instanz).
  // Die ausdrücklich bestellte Normbelegvorbereitung teilt den vorhandenen Quellenleser/CAS.
  const fristenQuellen = new KlaraFristenQuellen({
    auth: services.auth,
    ko: services.ko,
    notizen: services.klaraNotizen,
    gespraeche: services.klaraGespraeche,
    spaces: services.spaces,
  });
  const gespraechAusgabe = new KlaraGespraechAusgabe({
    eigeneOffeneFrage: (id, konto, hash) => services.ask.eigeneOffeneFrage(id, konto, hash),
    antworten: services.answerSnapshots,
    modellLauf: (id) => services.modelRuns.findById(id),
    rechte: fristenQuellen,
    ko: services.ko,
  });
  const dNormAnschluss: { port?: KlaraDNormAuftragsPort } = {};
  const dNormDeps = {
    normPruefauftrag: () => dNormAnschluss.port,
    pruefNotizen: new KlaraNotizDienst({ repo: services.klaraNotizen }),
  };
  const dNormSchreibfreigaben = new Map<string, KlaraAufgabeSchreibfreigabe>();
  const normereignisse = new KlaraNormereignisDienst({
    ...dNormDeps,
    aufgaben: services.klaraAufgaben,
    gespraeche: services.klaraGespraeche,
    repo: services.klaraFristen,
    quellen: fristenQuellen,
    ko: services.ko,
    belege: services.audit,
    auth: services.auth,
  });
  const wissenspflegeQuellen = new KlaraWissenspflegeQuellen({
    auth: services.auth,
    ko: services.ko,
    lifecycle: services.lifecycle,
    notizen: services.klaraNotizen,
    gespraeche: services.klaraGespraeche,
    spaces: services.spaces,
  });
  const erinnerungQuellen = new KlaraErinnerungQuellen({
    auth: services.auth,
    ko: services.ko,
    notizen: services.klaraNotizen,
    notizenRoh: services.klaraNotizenRoh ?? services.klaraNotizen,
    aufgaben: services.klaraAufgaben,
    gespraeche: services.klaraGespraeche,
    spaces: services.spaces,
    antwortAusgabe: gespraechAusgabe,
  });
  const erinnerungQuellschutz = erinnerungQuellen.pruefe.bind(erinnerungQuellen);
  const erinnerungDienst = new KlaraErinnerungDienst({
    ablage: services.klaraErinnerungen,
    quellschutz: erinnerungQuellschutz,
    notizen: services.klaraNotizen,
    aufgaben: services.klaraAufgaben,
    gespraeche: services.klaraGespraeche,
    // AW18-K08: die bewusste Übergabe liest die Empfängerin über die vorhandenen Konten — HEUTE.
    personen: services.auth,
    wissenspflege: wissenspflegeQuellen,
  });
  // produkt:20261008:klara-kalender (Klara 11, AW-17): die EINE Kalenderanbindung dieser App. Der
  // Zugang kommt ausschließlich aus der Betreiber-Einspeisung und gilt nur für dort genannte
  // Anmeldeadressen; ohne Einspeisung antwortet die Anbindung „nicht verbunden“ — persönliche
  // Erinnerungen bleiben unberührt. Sie ist an DIESELBE Erinnerungssteuerung angeschlossen
  // (`klara-kalender-lauf.ts`): eine ausdrückliche Entscheidung setzt genau den betroffenen Lauf fort
  // bzw. beendet ihn im gewählten Umfang; die Sperre selbst liest die Steuerung vor jeder Wirkung.
  const klaraKalenderEinspeisung = opts.klaraKalenderAnbieter
    ? undefined
    : kalenderAnbieterAusEnv();
  const klaraKalenderAnbieterFuer =
    opts.klaraKalenderAnbieter ??
    (async (kontoId: string): Promise<KalenderAnbieter | null> => {
      if (!klaraKalenderEinspeisung) {
        return null;
      }
      const konto = await services.auth.kontoLesen(kontoId);
      return klaraKalenderEinspeisung.fuer(konto?.id);
    });
  const kalenderAnbindungDienst = new KalenderAnbindungDienst({
    repo: services.klaraKalender,
    anbieterFuer: klaraKalenderAnbieterFuer,
    laufSteuerung:
      opts.klaraKalenderLauf ??
      erinnerungsLaufAnschluss(services.klaraErinnerungen, erinnerungDienst),
  });
  const erinnerungSteuerung = new KlaraErinnerungSteuerung({
    ...dNormDeps,
    ablage: services.klaraErinnerungen,
    quellschutz: erinnerungQuellschutz,
    konto: (id) => services.auth.kontoLesen(id),
    notizen: services.klaraNotizen,
    aufgaben: services.klaraAufgaben,
    gespraeche: services.klaraGespraeche,
    wissenspflege: wissenspflegeQuellen,
    normereignisse: (...args: Parameters<KlaraNormereignisDienst["beobachten"]>) =>
      normereignisse.beobachten(...args),
    // EQF-07 · Ergebnisablage einer Routine: „Meine Notizen“ über den VORHANDENEN Notizdienst
    // (Vorgangsschlüssel je Termin → höchstens ein Bericht, Readback über `zuVorgang`).
    // Nacharbeit 9: Anlegen und Fortschreiben NUR unter der Bedingung der Wirkung (Routine aktiv,
    // Konto berechtigt, gelesene Quellen unverändert) — beim tatsächlichen Speichern.
    ergebnisablage: {
      zuVorgang: (kontoId, vorgang) => services.klaraNotizen.zuVorgang(kontoId, vorgang),
      hole: (kontoId, id) => services.klaraNotizen.hole(kontoId, id),
      lege: (kontoId, eingabe, bedingung) =>
        new KlaraNotizDienst({ repo: services.klaraNotizen }).lege(kontoId, eingabe, bedingung),
      aendere: (kontoId, id, eingabe, bedingung) =>
        new KlaraNotizDienst({ repo: services.klaraNotizen }).aendere(
          kontoId,
          id,
          eingabe,
          bedingung,
        ),
    },
    // AW-18 · bestellte Zusammenfassung über den VORHANDENEN KI-Weg (FR-RSN-03 `assistText`),
    // vertraulich eingestuft: ob ein Cloudmodell persönliche Inhalte sehen darf, entscheidet die
    // zentrale KI-Freigabe (`kiFreigabe.vertraulicheInhalte`). `demo` = gekennzeichneter Ersatz.
    zusammenfassen: async (text, kontoId) =>
      mitModellKontext({ actor: kontoId }, async () => {
        const r = await services.reasoner.assistText(
          text,
          "de",
          "Fasse diesen persönlichen Text in höchstens fünf kurzen Sätzen sachlich zusammen. Erfinde nichts.",
          true,
        );
        return { text: r.text, ki: !r.demo };
      }),
    // Klara 11 (P07-AC05/AC06): die dauerhafte Kalendersperre GENAU EINES Vorkommens — gelesen
    // unmittelbar vor jeder Wirkung, also auch nach Neustart und verspätetem Abgleich.
    vorkommenSperre: (kontoId, erinnerungId, vorkommenId) =>
      kalenderAnbindungDienst.vorkommenSperre(kontoId, erinnerungId, vorkommenId),
  });
  const gelernteFunktionen: { lauf?: (jetzt?: number) => Promise<ZeitplanLaufErgebnis[]> } = {};
  const erinnerungTaktMs =
    opts.klaraErinnerungen?.(async () => {
      const bericht = await erinnerungSteuerung.lauf();
      await gelernteFunktionen.lauf?.();
      return bericht;
    }) ?? null;
  app.register(klaraAiRoutes({ sessions: klaraSessions }, guards));
  // Erhaltener Office-Kontextanschluss aus 8fcd735fe (KLARA-OFFICE-01/02), derselbe Sitzungskern.
  app.register(
    officeKontextRoutes(
      {
        sessions: klaraSessions,
        erlaubteHerkuenfte: eingetrageneHerkuenfte(process.env.APP_BASE_URL),
      },
      guards,
    ),
  );
  // JOB 3326: die Lesevarianten — Übersicht, Einzelabruf und die Admin-Ladeaktion. Sie bekommen
  // DIESELBE Ablage-Instanz, die auch `koRoutes` oben durchgereicht wird; eine zweite wäre ein
  // zweiter Wahrheitsort über dieselbe Übersetzung.
  // JOB 3363: dazu der Kandidatenbestand der Prüfkarte — ebenfalls DIESELBE Instanz, die
  // `LibraryService` bedient (`services.candidates` ist `repos.candidates`). Ohne sie hätte die
  // Prüfkarten-Route keinen echten Kandidaten und müsste einen erfinden.
  app.register(
    lesevariantenRoutes(
      {
        ko: services.ko,
        lesevarianten: services.lesevarianten,
        kandidaten: services.candidates,
        // confluence-import-rechte (Nacharbeit 6, F1): dieselbe Grenze wie die Warteschlange.
        kandidatenRechte: services.library,
        ...(services.audit ? { audit: services.audit } : {}),
      },
      guards,
    ),
  );
  // JOB 3110 (M2b) — DER MEMO-WEG AUS DEM WORD-PANEL, an DERSELBEN Sitzungsinstanz.
  //
  // Bis hierher war die Route (`klara-session-routes.ts:198`) gebaut, gemessen und ausgeliefert,
  // aber nirgends registriert: der Server antwortete 404, und das Panel sagte genau das. Sie
  // bekommt DIESELBE `klaraSessions`-Instanz wie `klaraAiRoutes` — eine zweite wäre eine zweite
  // Wahrheit über denselben Sitzungsbestand, und eine über `POST …/consent` erteilte Zustimmung
  // wäre auf dem Memo-Weg unsichtbar — und DASSELBE `guards`-Bündel (`ko.read`, wie alle
  // Klara-Endpunkte): keine neue Sichtbarkeit. Das Modell kommt aus der Komposition
  // (`services.zurufModell`); fehlt es, antwortet die Route ehrlich 503 `NO_FORMULIERER`.
  app.register(
    klaraZurufRoutes(
      {
        sessions: klaraSessions,
        ko: services.ko,
        modell: services.zurufModell,
        ...(services.auditLeser ? { audit: services.auditLeser } : {}),
      },
      guards,
    ),
  );

  // HTTP-Oberfläche der Module. Auth bringt seine eigenen Routen mit; die übrigen
  // Module werden über App-Routen verdrahtet, die den gemeinsamen Guard nutzen.
  const resetBaseUrl = process.env.APP_BASE_URL ? `${process.env.APP_BASE_URL}/reset` : undefined;
  // produkt:20261007:ownership-uebergabe: kein Konto wird gelöscht, das noch Hauptverantwortung
  // trägt (beide Löschwege der Auth-Routen) — sonst blieben Beiträge ohne Verantwortung zurück.
  kontoendeSperre(app, {
    ko: services.ko,
    auth: services.auth,
    nachfolge: services.verantwortungNachfolge,
  });
  app.register(
    authRoutes(services.auth, {
      mailer: services.mailer,
      resetBaseUrl,
      oidc: createOidcProviderFromEnv(),
      // R-0560: SAML als zweiter Firmen-Login; nur bei vollständiger Konfiguration gesetzt.
      saml: createSamlProviderFromEnv(),
      // R-0554: der Auslöser aus der Verzeichnispflege — Konto entfernen mit Nachfolger fährt
      // zuerst die Wissensübergabe (dieselbe Instanz wie `/api/lifecycle/handover`).
      //
      // Integration mit produkt:20261007:ownership-uebergabe (`kontoendeSperre`): kein Konto wird
      // entfernt, das noch Hauptverantwortung trägt — einschliesslich des Papierkorbs.
      // BEN (Nacharbeit 7): den Papierkorb überträgt jetzt die Wissensübergabe SELBST (Art
      // `papierkorb`), damit die Vorschau denselben Umfang zeigt wie die Ausführung. Hier bleibt
      // nur die PRÜFUNG danach, ohne eigenen Schreibweg: hängt am Konto noch Verantwortung (etwa
      // durch einen gleichzeitig angelegten Beitrag), wird das als fehlgeschlagen gemeldet und die
      // Auth-Route entfernt nichts (409). Ein zweiter Lauf mit Vorschau zeigt und übernimmt den Rest.
      vorDemEntfernen: async (von, nachfolger, adminId) => {
        const ergebnis = await services.wissensuebergabe.uebergeben(von, nachfolger, adminId);
        const rest = (await services.ko.listEinschliesslichPapierkorb()).filter(
          (ko) => responsibleOf(ko) === von,
        );
        const bekannt = new Set(ergebnis.fehlgeschlagen.map((f) => f.id));
        return {
          ...ergebnis,
          fehlgeschlagen: [
            ...ergebnis.fehlgeschlagen,
            ...rest
              .filter((ko) => !bekannt.has(ko.id))
              .map((ko) => ({
                art: "eigentum" as const,
                id: ko.id,
                grund: "Nach der Übergabe noch hauptverantwortlich (nicht in der Vorschau).",
              })),
          ],
        };
      },
    }),
  );
  // FR-VAL-07: EIN Notifier für alle Zuweisungswege (Board-Zuweisung + Einreichen, SCRUM-395).
  // aufnahme:20260922:gesamt-leserechte (R-0610): die Mail nennt das Objekt — sie geht nur an
  // Empfänger, die es nach der EINEN Regel (`darfSehen`) sehen dürfen, mit denselben lesbaren
  // Spaces wie die Anmeldung (`makeGuards` oben). Das gilt auch für den Verzeichnisabgleich
  // (R-0571) darunter, der denselben Notifier benutzt.
  // R-0679: mit VAPID-Konfiguration zusätzlich Push auf die angemeldeten Geräte — an dieselben,
  // sichtbarkeitsgeprüften Empfänger; ein gescheiterter Anstoß erscheint im Protokoll ohne
  // Endpunkt und ohne Person.
  const notifyAssignment = makeAssignmentNotifier(
    services.auth,
    services.mailer,
    {
      ko: (koId) => services.ko.get(koId),
      spaceLesbar: async (user) => lesbareSpaces(await services.spaces.aktuelle(), user.id),
    },
    services.push
      ? {
          abos: services.pushAbos,
          sender: services.push,
          fehler: (art) => app.log.warn({ event: "push_fehlgeschlagen", art }, "push"),
        }
      : undefined,
  );
  // R-1655: neue Objekte ohne benannte Prüfer an die schnellsten Prüfer ihres Themas routen.
  // Kandidaten sind freigegebene Konten mit dem Recht zu bewerten (`ko.validate`) — nur sie
  // können eine Zuweisung durch ihre Bewertung erledigen. Ein Fehler beim Routing kostet die
  // Einreichung nicht: das Objekt ist angelegt, es bleibt dann offen für alle Prüfer.
  const routeNeuesObjekt = async (koId: string, user: SessionUser): Promise<void> => {
    try {
      const kandidaten = (await services.auth.listUsers())
        .filter((u) => u.approved && can(u.role, "ko.validate"))
        .map((u) => u.id);
      const geroutet = await services.validation.automatischZuweisen({
        koId,
        actor: user.id,
        kandidaten,
        sichtbar: sichtbarkeitsfilterFuer(user),
      });
      await notifyAssignment(koId, geroutet);
    } catch (err) {
      app.log.warn({ event: "pruefrouting_fehlgeschlagen", err }, "pruefrouting");
    }
  };
  // ADMIN-09 (produkt:20261009:admin-freigaberegeln): die Freigaberegel je Space — Prüfpunkt an den
  // Entscheidungswegen, Prüfbrett-Auskunft, Spacewechsel und die Verwaltungsrouten teilen EINEN Dienst.
  const freigaberegeln = new FreigabeRegelDienst({
    demoEigeneAdminfreigabe: true,
    spaces: services.spaces,
    teams: services.teams,
    auth: services.auth,
    ko: services.ko,
    validation: services.validation,
    audit: services.audit,
    notifyAssignment,
  });
  // R-0571: wer laut Verzeichnis für die Prüfung in einem Space zuständig ist. Ohne Zuordnung bleibt
  // das Einreichen, wie es war (nur die genannten Prüfenden).
  const pruefzustaendigkeit = lesePruefzustaendigkeit(process.env.KLARWERK_PRUEFZUSTAENDIGKEIT);
  // Gleicht die aus dem Verzeichnis abgeleiteten Zuweisungen EINES Objekts mit dem heutigen Stand
  // ab (Space des Objekts × Gruppen der Konten) und benachrichtigt neu Zuständige. Ein validiertes
  // oder gelöschtes Objekt ist kein Prüfanlass mehr und bleibt unberührt.
  //
  // Eine gescheiterte Benachrichtigung (Mailserver weg) bricht den Abgleich NICHT ab: die Zuweisung
  // steht schon, ihr Benachrichtigungsstand bleibt dauerhaft „ausstehend" (`Assignment`), und jeder
  // spätere Lauf holt genau sie nach. `unvollstaendig` sagt dem Aufrufer, dass es noch etwas gibt.
  const zustaendigkeitAbgleichen = async (
    koId: string,
    akteur: string,
    jeSpace = new Map<string, Promise<string[]>>(),
  ): Promise<{ soll: string[]; unvollstaendig: boolean } | undefined> => {
    const ko = await services.ko.get(koId);
    if (!ko || ko.deletedAt || ko.status === "validiert") {
      return undefined;
    }
    const space = typeof ko.spaceId === "string" ? ko.spaceId : undefined;
    if (space && !jeSpace.has(space)) {
      jeSpace.set(space, services.auth.pruefzustaendigeFuer(space, pruefzustaendigkeit));
    }
    const soll = space ? ((await jeSpace.get(space))?.filter((id) => id !== ko.author) ?? []) : [];
    await services.validation.verzeichnisAbgleichen(koId, soll, akteur);
    const offen = await services.validation.nochZuBenachrichtigen(koId, soll, {
      altbestandBenachrichtigt: true,
    });
    let unvollstaendig = false;
    for (const prueferin of offen) {
      try {
        await notifyAssignment(koId, [prueferin]);
        await services.validation.benachrichtigungErledigt(koId, prueferin);
      } catch (fehler) {
        unvollstaendig = true;
        app.log.warn(
          { err: fehler, event: "pruefzustaendigkeit-benachrichtigung", koId },
          "Benachrichtigung über eine Prüfzuweisung gescheitert — wird nachgeholt",
        );
      }
    }
    return { soll, unvollstaendig };
  };
  // Nach jeder Verzeichnisänderung (Eintritt, Austritt, Gruppenwechsel): ALLE betroffenen Objekte —
  // die in zugeordneten Spaces und die, an denen noch eine offene Verzeichnis-Zuweisung hängt.
  // Jedes Objekt für sich: scheitert eines, laufen die übrigen weiter. `true` = vollständig.
  const alleZustaendigkeitenAbgleichen = async (): Promise<boolean> => {
    const spaces = new Set([...pruefzustaendigkeit.values()].flat());
    const ids = new Set(await services.validation.koMitVerzeichnisZuweisung());
    for (const ko of await services.ko.list()) {
      if (typeof ko.spaceId === "string" && spaces.has(ko.spaceId)) {
        ids.add(ko.id);
      }
    }
    // Die Zuständigen je Space einmal je Lauf lesen, nicht einmal je Objekt.
    const jeSpace = new Map<string, Promise<string[]>>();
    let vollstaendig = true;
    for (const koId of ids) {
      try {
        const ergebnis = await zustaendigkeitAbgleichen(koId, "system", jeSpace);
        if (ergebnis?.unvollstaendig) {
          vollstaendig = false;
        }
      } catch (fehler) {
        vollstaendig = false;
        app.log.warn(
          { err: fehler, event: "pruefzustaendigkeit-abgleich", koId },
          "Verzeichnisabgleich eines Wissensobjekts gescheitert — wird wiederholt",
        );
      }
    }
    return vollstaendig;
  };
  // ==============================================================================================
  // R-0571 · DER ABGLEICH IST WIEDERAUFNEHMBAR (Ben, nacharbeit-8).
  // ==============================================================================================
  //
  // Die Kontoanlage aus dem Verzeichnis ist gespeichert, BEVOR der Abgleich läuft. Hinge der Abgleich
  // an der Antwort, endete ein Mailfehler in einem SCIM-Fehler, das Verzeichnis wiederholte die
  // Anlage, bekäme 409 — und der Abgleich liefe nie wieder. Deshalb:
  //   · Der Abgleich wirft nie in die SCIM-Antwort; die Antwort sagt, was gespeichert ist.
  //   · Sein Arbeitsauftrag ist kein eigener Merker, sondern der dauerhafte Stand selbst: Gruppen der
  //     Konten, Spaces der Objekte, Zuweisungen samt „Benachrichtigung ausstehend". Jeder Lauf leitet
  //     daraus neu ab, was fehlt — idempotent, auch nach einem Absturz mitten im Lauf.
  //   · Angestoßen wird er nach jeder Verzeichnisänderung, beim Start der Instanz (holt nach, was ein
  //     Absturz zwischen Kontoanlage und Abgleich liegen liess) und — war ein Lauf unvollständig —
  //     erneut nach `verzeichnisAbgleichWiederholungMs`, bis einer vollständig ist.
  //   · Läufe reihen sich hintereinander ein; zwei gleichzeitige Verzeichnisaufrufe benachrichtigen
  //     dieselbe Person nicht doppelt.
  // Die 409 auf eine wiederholte Anlage bleibt: ein bestehendes Konto wird nie stillschweigend als
  // „dieselbe Anlage noch einmal" übernommen.
  const abgleichWartezeitMs = opts.verzeichnisAbgleichWiederholungMs ?? 60_000;
  let abgleichKette: Promise<void> = Promise.resolve();
  let abgleichWiederholung: ReturnType<typeof setTimeout> | undefined;
  let abgleichBeendet = false;
  const abgleichWiederholen = (): void => {
    if (abgleichWiederholung || abgleichBeendet) {
      return;
    }
    abgleichWiederholung = setTimeout(() => {
      abgleichWiederholung = undefined;
      void abgleichAnstossen();
    }, abgleichWartezeitMs);
    abgleichWiederholung.unref?.();
  };
  const abgleichAnstossen = (): Promise<void> => {
    const lauf = abgleichKette.then(async () => {
      if (abgleichBeendet) {
        return;
      }
      let vollstaendig = false;
      try {
        vollstaendig = await alleZustaendigkeitenAbgleichen();
      } catch (fehler) {
        app.log.warn(
          { err: fehler, event: "pruefzustaendigkeit-abgleich" },
          "Verzeichnisabgleich gescheitert — wird wiederholt",
        );
      }
      if (vollstaendig) {
        clearTimeout(abgleichWiederholung);
        abgleichWiederholung = undefined;
      } else {
        abgleichWiederholen();
      }
    });
    abgleichKette = lauf;
    return lauf;
  };
  if (pruefzustaendigkeit.size > 0) {
    app.addHook("onReady", async () => {
      // Nicht abwarten: der Start hängt nicht am Mailserver.
      void abgleichAnstossen();
    });
    app.addHook("onClose", async () => {
      abgleichBeendet = true;
      clearTimeout(abgleichWiederholung);
      await abgleichKette;
    });
  }
  // R-0556 / R-0571: die Pflege aus dem Unternehmensverzeichnis (SCIM). Ohne gültigen
  // Verzeichnisschlüssel gibt es die Routen nicht — der Startbericht sagt, warum.
  const verzeichnisSchluessel = scimSchluessel();
  if (verzeichnisSchluessel) {
    app.register(
      verzeichnisRoutes({
        auth: services.auth,
        schluessel: verzeichnisSchluessel,
        rollen: {
          adminGroup: process.env.OIDC_GROUP_ADMIN,
          controllerGroup: process.env.OIDC_GROUP_CONTROLLER,
          expertGroup: process.env.OIDC_GROUP_EXPERTE,
        },
        ...(pruefzustaendigkeit.size > 0 ? { nachAenderung: abgleichAnstossen } : {}),
      }),
    );
  }
  // Weg 3: semantischer Vorfilter der Duplikat-Erkennung. Standard AUS → beide Routen bekommen
  // undefined → heutiges „jeder gegen jeden". Erst KLARWERK_DUP_PREFILTER=1 schaltet ihn scharf.
  // R-0470: im Postgres-Betrieb der dauerhafte Vektorspeicher, sonst der In-Memory-Speicher.
  const vektorSpeicher = services.vektorSpeicher ?? new InMemoryEmbeddingStore();
  // Ben, Nacharbeit 5: die Schlange entsteht erst weiter unten; der Speicher reiht über diese späte
  // Bindung ein, sobald sie steht (vorher ist sie ein No-op — dann gibt es auch keine Schlange).
  let vektorNachfuehren: (koId: string) => void = () => undefined;
  const semanticPrefilter = createSemanticPrefilterFromEnv(vektorSpeicher, services.ko, (koId) =>
    vektorNachfuehren(koId),
  );
  // ==============================================================================================
  // JOB 3066 — DAS AUFRÄUMEN DER BEFUNDE FÄHRT IN DER LÖSCHTRANSAKTION MIT.
  // ==============================================================================================
  //
  // Bis hierher standen `conflicts.onKoRemoved` und `overlaps.onKoRemoved` im NICHT
  // transaktionsgebundenen `setPurgeCleanup`, der VOR `withTx` läuft (knowledge-object/src/
  // service.ts:3131-3132). Scheiterte danach die Löschung oder ihr Beleg, rollte withPgTx beides
  // zurück — das Schliessen der Befunde aber nicht. Übrig blieb eine geschlossene Dublettenwarnung
  // über zwei Beiträgen, die beide noch stehen: eine Warnung, die verschwindet, ohne dass ein
  // Mensch sie entschieden hat.
  //
  // Beide Aufräumwege führen jetzt den `TxContext` durch bis auf ihren Pg-Client
  // (PgConflictRepo/PgOverlapRepo `closeOpenForKo`, AuditService.record). Damit gilt: entweder
  // Beitrag weg, Befunde zu und EIN Beleg — oder nichts von alledem.
  //
  // GENAU EIN AUFRÄUMWEG JE AUSGANG (bens Korrekturpflicht 1 zu R3, erledigt): `DELETE
  // /api/kos/:id` rief nach `ko.delete` beide Dienste ein zweites Mal. Für ein Demo-Seed-Objekt,
  // bei dem `ko.delete` intern hart löscht, lief damit JEDER Aufräumdienst zweimal — wirkungslos
  // beim zweiten Mal, aber ein zweiter Schliessweg neben dem transaktionsgebundenen. Der Nachlauf
  // dort läuft jetzt ausschliesslich nach einem tatsächlich WEICHEN Löschen
  // (routes/ko-routes.ts, `if (!endgeloescht)`). Endlöschung ⇒ nur dieser Haken; Papierkorb ⇒ nur
  // der Nachlauf. Gemessen in
  // tests/aufraeumen-atomar/demo-endloeschung-laeuft-genau-einmal.test.ts (je Dienst genau EIN
  // Ruf, auf beiden Wegen) und nachlauf-nur-nach-weichem-loeschen.test.ts (die Bedingung ist
  // dieselbe wie im Chokepoint).
  //
  // DER HAKEN GIBT ZAHLEN ZURÜCK, weil purgeKo sie in die Nutzlast des `ko.purged`-Belegs mischt
  // (service.ts:3158-3166). Der Beleg bezeugt damit nicht nur, DASS gelöscht wurde, sondern wie
  // viel dabei geschlossen wurde. `0` ist eine gemessene Aussage — die Zahlen stehen immer da; `kuratierteKantenEntfernt` zählt die endgültig entfernten Beziehungen.
  //
  // EHRLICHE GRENZE (Lehre JOB 3039 R2): ohne echten Pg-Pool (InMemory, Dev-Journal) ruft purgeKo
  // denselben Haken mit `tx === undefined` (service.ts:3179) und lässt ihn VOR der Löschung laufen.
  // Dort gibt es keine Transaktionsgrenze und deshalb auch keine Atomaritätszusage; die Zahlen im
  // Beleg stimmen trotzdem, weil sie aus genau diesem Haken kommen.
  //
  // ==============================================================================================
  // WIE VIEL DIESER HAKEN IM TRANSAKTIONSKÖRPER HÄLT — DIE ENTSCHEIDUNG, AUSGESCHRIEBEN.
  // ==============================================================================================
  //
  // `PurgeTxCleanup` (knowledge-object/src/service.ts:248-255) schliesst hier Schleifen über
  // Einzelobjekte aus, weil der Körper eine Verbindung aus dem Pool hält. Was davon erreichbar
  // war, ist gebaut; was nicht erreichbar ist, steht als gemessene Zahl da statt als Behauptung
  // (bens Korrekturpflicht 3 zu R1, 1 zu R3):
  //
  //   ERLEDIGT — DAS SUCHEN UND SCHLIESSEN IST EINE MENGENBASIERTE ANWEISUNG JE SPEICHER.
  //   `repo.closeOpenForKo(koId, patch, tx)` wählt und schreibt in einem Statement
  //   (UPDATE … WHERE koA/koB … RETURNING data) und liefert die geschlossenen Befunde zurück. R1
  //   zog den GESAMTEN Bestand der Instanz durch die gehaltene Verbindung und schrieb je Treffer;
  //   R3 las gezielt und schrieb je Treffer; jetzt ist beides EIN Statement, dessen Aufwand an den
  //   Befunden GENAU DIESES Beitrags hängt. Weil das eine NEUE Mutationsfläche ist, steht sie im
  //   Dev-Mutationsjournal der Desktop-App (dev-persist.ts, `conflictsRepo`/`overlapRepo`) —
  //   sonst stünde die Warnung nach einem Dev-Neustart wieder offen über einem Beitrag, den es
  //   nicht mehr gibt. Beweis:
  //   tests/aufraeumen-atomar/geschlossen-bleibt-geschlossen-im-dev-journal.test.ts.
  //
  //   NICHT ERREICHBAR — SAMMELBELEGE. Die Audit-Ablage ist anhängend und führt je Ereignis eine
  //   Zeile; ein `appendMany` läge in `services/audit` (kein Zielpfad, und §10 des Auftrags
  //   verbietet den Umbau der Audit-Kette). Ein Sammelbeleg wäre ausserdem der Verlust der
  //   Rückverfolgbarkeit am einzelnen Befund. Das ist der Rest, der mit der Befundzahl DIESES
  //   Beitrags wächst — benannt, nicht überspielt.
  //
  // OBERGRENZE des Hakens seit KO15: 3 + n + 2m — n/m = offene Überschneidungen/Konflikte GENAU
  // DIESES Beitrags, NICHT der Instanz; davon sind 3 Schreib-Aufrufe und der Rest Belege. An
  // 200+200 Befunden wurde der bisherige Befundteil nachgezählt: tests/aufraeumen-atomar/aufraeumumfang-bleibt-begrenzt.test.ts.
  //
  // JOB 3071 R2 (bens Korrekturpflicht 2): `ruecknahme` reist DURCH, statt dass der Dienst hier
  // drin nachschlägt. `purgeKo` hat die Auskunft vor dem Öffnen der Transaktion gelesen
  // (knowledge-object/src/service.ts, direkt vor `withTx`); reichte man sie nicht weiter, führe der
  // Rücknahme-Port als Pool-Lesung IM Transaktionskörper mit — bei Poolgröße 1 wartete er auf die
  // Verbindung, die diese Transaktion selbst hält. Der Aufwand des Hakens ändert sich dadurch nicht:
  // es ist dieselbe eine Auskunft, nur früher gelesen.
  services.ko.setPurgeTxCleanup(async (koId, actor, tx, ruecknahme) => ({
    kuratierteKantenEntfernt: await services.kanten.entferneFuerKo(koId, tx),
    konflikteGeschlossen: await services.conflicts.onKoRemoved(koId, actor, tx),
    ueberschneidungenGeschlossen: await services.overlaps.onKoRemoved(koId, actor, tx, ruecknahme),
  }));
  // ==============================================================================================
  // Auftrag gesamt-dubletten-rueckzug (R-1540/R-1547) — DER WEICHE WEG BEKOMMT DENSELBEN VERTRAG.
  // ==============================================================================================
  //
  // Der Rückzug in den Papierkorb räumt jetzt IN seiner Transaktion auf (KoService.delete →
  // `imRuecknahmeVorgang`), nicht mehr im Nachlauf der Löschroute — der ist entfernt. Dieselben zwei
  // Dienste wie oben, dieselbe Obergrenze (mengenbasiertes Schliessen + ein Beleg je Befund).
  // `ruecknahme` stammt hier nicht aus einer Vorablesung, sondern aus dem Dienst selbst: beim
  // weichen Löschen kennt er Löscher und Autor schon.
  //
  // Das Wiederherstellen (KoService.restore) fährt über denselben Weg, ruft diesen Haken aber NICHT:
  // nach Pedis Entscheidung (entscheidung:43017d60) stellt es nur den eigenen Beitrag wieder her.
  // Weder Überschneidungsbefunde noch Konflikte werden dabei wieder geöffnet; die Gegenseite bleibt
  // unangetastet.
  services.ko.setRuecknahmeTxCleanup(async (koId, actor, tx, ruecknahme) => ({
    konflikteGeschlossen: await services.conflicts.onKoRemoved(koId, actor, tx),
    ueberschneidungenGeschlossen: await services.overlaps.onKoRemoved(koId, actor, tx, ruecknahme),
  }));
  // SCRUM-523 P.3 (WP2): der vorgeschaltete, NICHT transaktionsgebundene Haken behält genau EIN
  // Mitglied — den Embedding-Vorfilter. Er gehört nicht in die Datenbank-Transaktion: sein Speicher
  // ist ein eigener (Vektor-Store, kein Pg-Client), ein Rollback nähme ihn nicht zurück, und sein
  // Vertrag ist ausdrücklich best-effort — „ein Store-Fehler darf sie nicht nachträglich kippen"
  // (duplicate-detection.ts:182-183). Was hier steht, ist idempotent und selbstheilend.
  services.ko.setPurgeCleanup(async (koId) => {
    await removeKoFromDuplicatePrefilter(koId, semanticPrefilter);
    // R-0470: der dauerhafte Speicher kann Vektoren aus einer Zeit tragen, in der der Schalter an
    // war. Die Endlöschung räumt ihn deshalb auch bei abgeschaltetem Vorfilter (idempotent).
    if (!semanticPrefilter && services.vektorSpeicher) {
      await services.vektorSpeicher.delete(koId).catch((err: unknown) => {
        console.warn(
          `[dup-prefilter] Embedding-Kaskadenlöschung für KO ${koId} fehlgeschlagen`,
          err instanceof Error ? err.name : typeof err,
        );
      });
    }
  });
  // ==============================================================================================
  // R-0195 / R-0470 / R-0483 (Aufnahme gesamt-suchindex-aktualitaet) — DIE REINDEX-WARTESCHLANGE.
  // ==============================================================================================
  //
  // Jede gespeicherte Objektänderung reiht EINEN Eintrag ein (`setAenderungsNachlauf`); die
  // serielle Schlange aus JOB 1163 arbeitet ihn ausserhalb des Aufrufs ab — die Antwortzeit leidet
  // nicht. Der Eintrag liest das Objekt frisch und bettet neu ein oder entfernt den Vektor
  // (heraufgestuft, Papierkorb, aufgegangen). Ohne Vorfilter (Flag aus) wird nichts eingebettet
  // und damit auch nichts nachgeführt: dann wird die Schlange nicht verdrahtet.
  //
  // BEN, NACHARBEIT 3 — ENTFERNEN, SOBALD DIE STUFE STEIGT, NICHT ERST WENN DIE SCHLANGE DRAN IST.
  // Darf das gespeicherte Objekt keinen Vektor mehr tragen, löscht der Nachlauf ihn SOFORT, vorbei
  // an jedem Rückstau; der Eintrag in der Schlange folgt trotzdem (er prüft und räumt nach). Eine
  // laufende Einbettung schreibt danach keinen alten Stand mehr — das sichert
  // `reindexKoForDuplicatePrefilter` mit seinen Prüfungen vor und nach dem Schreiben.
  //
  // R-0470 — NACH EINEM NEUSTART: `nachfuehrungNachStart` hält beim Start den Bestand gegen den
  // dauerhaften Speicher und reiht alles ein, was vor dem Neustart nicht mehr nachgeführt wurde.
  // Das läuft im Hintergrund und hält den Start nicht auf.
  //
  // Die Suchprojektion von Bibliothek und Klara steht NICHT in dieser Schlange: sie entsteht im
  // selben Schreibvorgang wie die neue Fassung und ist damit sofort auffindbar.
  //
  // BEN, NACHARBEIT 5 — DER ENTZUG HÄNGT NICHT AM SCHALTER. Ist der Vorfilter aus, trägt der
  // dauerhafte Speicher womöglich noch Vektoren aus einer Zeit, in der er an war. Für sie gilt das
  // Entfernen weiter: derselbe sofortige Entzug am Nachlauf und ein Abgleich beim Start, der NUR
  // entfernt (`entzugNachStart`). Eingebettet wird dabei nichts, kein Modell wird gerufen.
  // Nur die Fehlerklasse, nie der Fehlertext — er könnte Inhalt tragen (wie reindex-queue.ts).
  const meldeVektorFehler = (was: string, koId: string, fehler: unknown): void => {
    const klasse = fehler instanceof Error ? fehler.name : typeof fehler;
    console.warn(`[dup-prefilter] ${was} für KO ${koId} fehlgeschlagen (${klasse})`);
  };
  const entziehe = (speicher: EmbeddingStore, koId: string, stand?: KnowledgeObject): void => {
    if (stand && !vektorBleibtFuer(stand)) {
      const entzug = speicher.delete(koId);
      void entzug.catch((e: unknown) => meldeVektorFehler("Sofortiger Entzug", koId, e));
    }
  };
  if (semanticPrefilter) {
    const reindexQueue = createReindexQueue({
      reindex: (koId) =>
        reindexKoForDuplicatePrefilter(koId, { ko: services.ko, semanticPrefilter }),
      onError: (koId, fehler) => meldeVektorFehler("Neuindizierung", koId, fehler),
    });
    vektorNachfuehren = (koId) => reindexQueue.enqueue(koId);
    services.ko.setAenderungsNachlauf((koId, stand) => {
      entziehe(semanticPrefilter.store, koId, stand);
      reindexQueue.enqueue(koId);
    });
    app.addHook("onReady", async () => {
      const abgleich = nachfuehrungNachStart({
        ko: services.ko,
        store: semanticPrefilter.store,
        enqueue: (koId) => reindexQueue.enqueue(koId),
      });
      void abgleich.catch((fehler: unknown) => meldeVektorFehler("Nachführung", "-", fehler));
    });
  } else if (services.vektorSpeicher) {
    const speicher = services.vektorSpeicher;
    services.ko.setAenderungsNachlauf((koId, stand) => entziehe(speicher, koId, stand));
    app.addHook("onReady", async () => {
      const abgleich = entzugNachStart({ ko: services.ko, store: speicher });
      void abgleich.catch((fehler: unknown) => meldeVektorFehler("Entzug", "-", fehler));
    });
  }
  // WP-SUBMIT-ASYNC (Pedis R3): der Prüf-Worker kapselt die früher synchron im Submit-Pfad
  // laufende Erkennung (detectConflicts/detectDuplicates) — Concurrency 1, In-Process, PII-freies
  // Log. Ein von Tests vorab gesetzter services.aiCheckWorker (Spy) hat Vorrang.
  const aiCheckWorker =
    services.aiCheckWorker ??
    createAiCheckWorker({
      ko: services.ko,
      run: createAiCheckRunner({
        ko: services.ko,
        conflicts: services.conflicts,
        overlaps: services.overlaps,
        overlapSettings: services.overlapSettings,
        reasoner: services.reasoner,
        semanticPrefilter,
      }),
    });
  services.aiCheckWorker = aiCheckWorker;
  // AUFNAHME 20260922 · gesamt-pruefung-hintergrund: eigener Worker mit DEMSELBEN Runner plus
  // Zählhaken — so zählt nur der Hintergrundlauf gegen sein Budget (hintergrundpruefung.ts).
  opts.hintergrundpruefung?.(
    createHintergrundpruefung({
      ko: services.ko,
      hauptWorker: aiCheckWorker,
      baueWorker: (vorVergleich) =>
        createAiCheckWorker({
          ko: services.ko,
          run: createAiCheckRunner({
            ko: services.ko,
            conflicts: services.conflicts,
            overlaps: services.overlaps,
            overlapSettings: services.overlapSettings,
            reasoner: services.reasoner,
            semanticPrefilter,
            vorVergleich,
          }),
        }),
      // produkt:20261011:peter-p14 · B-07: derselbe Runner für den stillen Bestandsabgleich.
      baueLauf: (vorVergleich) =>
        createAiCheckRunner({
          ko: services.ko,
          conflicts: services.conflicts,
          overlaps: services.overlaps,
          overlapSettings: services.overlapSettings,
          reasoner: services.reasoner,
          semanticPrefilter,
          vorVergleich,
        }),
      modellAktiv: () => services.reasoner.status().active,
      audit: services.audit,
    }),
  );
  // produkt:20261007:templates-default — EINE Einreichprüfung für alle drei Anlagewege
  // (`POST /api/kos`, `/api/kos/from-document`, Promote): Pflichtfelder der Vorlage, Space-Vorgaben,
  // gepflegte Begriffe. Nach der Anlage vermerkt sie Vorlage und Fassung und legt den Beitrag in den
  // gewählten Space — über denselben Wechselweg wie die Spaceseite (`setLeadingSpace`).
  const vorlagenPort: VorlagenEinreichungPort = vorlagenEinreichung({
    ablage: services.vorlagen,
    spaces: services.spaces,
    audit: services.audit,
    // aufnahme:20260922:gesamt-wissensprojekte (Nacharbeit 8, Bens Befund): Prüfung, Anlage und
    // Zuordnung laufen gemeinsam unter `sperre` → `exklusiv` (dieselbe Sperre wie Spacewechsel und
    // Spacelöschung). `inSpaceLegen` nimmt deshalb selbst keine Sperre mehr (sie wäre verschachtelt)
    // und WIRFT, statt einen Beitrag still ohne Space stehen zu lassen; der Port nimmt die Anlage
    // dann über `anlageZuruecknehmen` zurück.
    exklusiv: <T>(arbeit: () => Promise<T>) => services.spaces.exklusiv(arbeit),
    inSpaceLegen: async (koId, spaceId, akteur) => {
      const ko = await services.ko.get(koId);
      if (!ko) {
        throw new Error("Der Beitrag ist nicht (mehr) vorhanden.");
      }
      if (ko.spaceId === spaceId) {
        return;
      }
      if (!(await services.spaces.aktuelle()).some((s) => s.id === spaceId)) {
        throw new Error("Der gewählte Space ist nicht (mehr) vorhanden.");
      }
      await services.ko.setLeadingSpace(koId, spaceId, akteur, null);
    },
    anlageZuruecknehmen: async (koId, akteur) => {
      await services.ko.delete(koId, akteur, { hard: true });
    },
  });
  // produkt:20261011:peter-p14 — die Partner- und öffentlichen Spaces (eine Bereichsableitung mit
  // dem Space-Artikelfilter), je Anfrage frisch aus derselben Ablage wie `spaceLesbar` (kein
  // Zwischenspeicher: eine Marke wirkt sofort).
  const bereichsmarkenJetzt = async (): Promise<Bereichsmarken> =>
    bereichsmarken(await services.spaces.aktuelle());
  app.register(
    koRoutes(
      {
        bereichsmarken: bereichsmarkenJetzt,
        ko: services.ko,
        validation: services.validation,
        conflicts: services.conflicts,
        // Berater-Konzept Duplikate 04.07. (Stufe D3b): Überschneidungs-Erkennung beim Einreichen.
        overlaps: services.overlaps,
        // Pedi 04.07.: einstellbare Anzeige-Schwelle für die Duplikat-Erkennung.
        overlapSettings: services.overlapSettings,
        lifecycle: services.lifecycle,
        // Berater-Konzept 04.07. (Stufe 3): Reasoner für die automatische Widerspruchs-Erkennung.
        reasoner: services.reasoner,
        notifyAssignment,
        // R-1655: Routing neuer Objekte an die schnellsten Prüfer ihres Themas.
        routeNeuesObjekt,
        // SCRUM-421: einstellbare Upload-Grenzen + Audit für Änderungen.
        uploadLimits: services.uploadLimits,
        // AUFTRAG-mega14 Block E (SCRUM-421): DERSELBE Object-Store, in den der Upload schreibt —
        // die Größenprüfung liest die gespeicherte Größe, nicht die Client-Angabe.
        objects: services.objects,
        // AUFTRAG-mega14 Block D (SCRUM-414): DIESELBE Stufen-Quelle, die auch external-routes und
        // reasoner-routes lesen — eine Autorität, kein zweiter Speicher.
        externalPolicy: services.externalKnowledge,
        // AUFTRAG-mega16 Block A (bens SB-4): die Allowlist interner Origins — die EINZIGE Stelle,
        // an der sie herkommt. Kein Host steht im Code; ohne Konfiguration ist sie leer, und dann
        // ist jede Adresse öffentlich. Genau das ist der fail-closed Auslieferungszustand.
        internalSourceOrigins: parseInternalSourceOrigins(
          process.env.KLARWERK_INTERNAL_SOURCE_ORIGINS,
        ),
        audit: services.audit,
        // JOB 3326: der Detailabruf reicht die vorhandene Lesevariante MIT — dieselbe Ablage, die
        // die Lesevarianten-Routen benutzen, keine zweite. Das Original selbst bleibt unberührt:
        // die Variante tritt als eigenes Feld daneben, nie an die Stelle eines KO-Feldes.
        lesevarianten: services.lesevarianten,
        // BPA-02: die beobachtete Lage der Webquellen aus demselben Prüfprotokoll (Nacharbeit 5).
        quellenlage: quellenlageAus(services.audit),
        // Aufnahme gesamt-wissen-herkunft · Entscheidungen 18/19 und 27: Befugnis und Konto kommen
        // aus DEMSELBEN Kontodienst wie die Anmeldung — kein zweiter Kontobestand. Die Befugnis ist
        // seit der Integration (Nacharbeit 12) DIESELBE wie an `weisungskonto` unten
        // (`User.weisungsbefugnis`, Aufnahme gesamt-peer-validierung).
        konten: {
          befugnisVon: (userId) => services.auth.weisungsbefugnisVon(userId),
          kontoBesteht: (userId) => services.auth.kontoBesteht(userId),
          // Nacharbeit 11 (Ben B1): der Lesekontext jedes Kontos aus DENSELBEN Quellen wie
          // `makeGuards` (Kontenliste, aktuelle Spaces) — die Sicht des Kontos selbst.
          lesekontexte: async () => {
            const spaces = await services.spaces.aktuelle();
            const jetzt = Date.now();
            return (await services.auth.listUsers()).map((konto) => ({
              id: konto.id,
              zugang: zugangsstand(konto, jetzt),
              ...(konto.accessExpiresAt ? { zugangEndet: konto.accessExpiresAt } : {}),
              sitzung: sitzungVon(konto, spaces),
            }));
          },
        },
        // Weg 3 (Feature-Flag): semantischer Vorfilter (undefined = Default „jeder gegen jeden").
        semanticPrefilter,
        // WP-SUBMIT-ASYNC: Prüf-Job-Vermerk + Hintergrund-Worker statt synchroner Erkennung.
        aiCheckWorker,
        // AUFTRAG-mega19 Block B: der Entwurfs-Zugang der Dokumentübernahme. HIER, in der
        // Composition-Root, treffen sich Capture und Knowledge-Object — ko-routes importiert das
        // Capture-Modul nicht. Die Sichtbarkeitsregel ist DIESELBE Funktion wie auf den
        // Entwurfs-Routen (canSeeDraft), nicht eine zweite Auffassung davon.
        // ==========================================================================================
        // JOB 4155 (WG-LUECKEN) — DIE KANTENAUSKUNFT DER NETZROUTE, ADDITIV VERDRAHTET.
        // ==========================================================================================
        //
        // DERSELBE Bestand und DERSELBE schmale KO-Port, die `kantenRoutes` unten schon benutzt
        // (`services.kanten`, `services.ko`) — kein zweiter Speicher und keine zweite Auffassung
        // davon, was eine Kante ist. Der Lesedienst selbst ist zustandslos; eine zweite Instanz auf
        // demselben Bestand ist deshalb keine zweite Wahrheit, und ihn aus `kantenRoutes`
        // herauszureichen hiesse, eine Route zur Fabrik einer anderen zu machen.
        //
        // DIE SICHTBARKEIT ENTSCHEIDET NICHT DIESE ZEILE: `kantenFuer` bekommt sein Prädikat vom
        // Lesemodell hereingereicht, das es aus der Policy-Naht holt (`lesemodell.ts:254`,
        // `policyNahtSchliessen` weiter unten). Hier reist nur der Bestand.
        kanten: new KantenLeseService({ repo: services.kanten, kos: services.ko }),
        // R-0235 / R-0749: „Hat geholfen" direkt am angewendeten Wissensobjekt (`action: "helpful"`).
        // Derselbe gekoppelte Kern wie das Antwortfeedback (Trust-Schritt + Audit, genau einmal je
        // Person und Objekt) — ko-routes bekommt nur diese eine Funktion, nicht den Ask-Dienst.
        hilfreich: (koId, actor) => services.ask.markKoHelpful(koId, actor),
        // Aufnahme gesamt-peer-validierung (package:pruefablauf): die benannte Prüfperson eines
        // Vorschlags muss ihn auch entscheiden können — freigegebenes Konto mit `users.manage`,
        // dieselbe Rechtefrage wie an `decide-proposal`.
        freigabeberechtigt: async (userId) => {
          const person = (await services.auth.listUsers()).find((u) => u.id === userId);
          return Boolean(person?.approved) && canManageUsers(person?.role ?? "viewer");
        },
        // Aufnahme gesamt-peer-validierung (Antworten 18/19): die am Konto vergebene
        // Weisungsbefugnis — ausdrücklich NICHT aus der Rolle abgeleitet. `freigabeberechtigt`
        // ist hier das Prüfrecht `ko.validate` (Antwort 21: Entscheidungen brauchen eigene Rechte);
        // es entscheidet nur, wer die SICHTUNG übernehmen darf, nicht wer Weisungen erteilt.
        weisungskonto: async (userId) => {
          const person = (await services.auth.listUsers()).find((u) => u.id === userId);
          if (!person) {
            return undefined;
          }
          return {
            aktiv: Boolean(person.approved),
            weisungsbefugnis: person.weisungsbefugnis,
            freigabeberechtigt: can(person.role, "ko.validate"),
          };
        },
        // produkt:20261007:templates-default: Pflichtangaben beim Einreichen, Vorlagennutzung danach.
        vorlagen: vorlagenPort,
        // ADMIN-09: der Prüfpunkt der Freigaberegel eines Space vor jeder Entscheidung.
        freigabeTor: (user, koId, weg, eingabe) => freigaberegeln.tor(user, koId, weg, eingabe),
        draftPromotion: {
          load: async (draftId, user) => {
            const draft = await services.capture.getDraft(draftId);
            // aufnahme:20260922:gesamt-leserechte (R-0239, J24 „404"): ein Entwurf, den dieser
            // Mensch nicht SEHEN darf, gibt es für ihn nicht — dieselbe Antwort wie die
            // Entwurfsrouten (`requireVisibleDraft`). 403 bleibt dem sichtbaren Pool-Entwurf, an dem
            // nur das Recht zum Einreichen fehlt.
            const betrachter = { id: user.id, role: user.role as SessionUser["role"] };
            if (!draft || !entwurfSichtbarFuer(betrachter, draft)) {
              return { ok: false, reason: "not-found" as const };
            }
            // Pool-Auftrag (Pedi, entscheidung:297afc57): die Dokumentübernahme REICHT EIN — und
            // Einreichen bleibt beim Autor, auch für einen Entwurf im gemeinsamen Pool. Deshalb hier
            // `canManageDraft` (dieselbe Funktion wie `POST /api/drafts/:id/promote`), nicht nur
            // die Sichtbarkeit.
            if (!canManageDraft({ id: user.id, role: user.role as SessionUser["role"] }, draft)) {
              return { ok: false, reason: "forbidden" as const };
            }
            const input = await services.capture.toKoInput(draftId);
            // WP-RETEST7 R6: author IMMER aus einem echten Nutzer — normal der Originalautor des
            // Entwurfs (FR-CAP-07); trägt ein Altbestands-Entwurf keinen, wird ehrlich der
            // einreichende Session-Nutzer gesetzt. Gleiche Regel wie im Promote-Pfad.
            return {
              ok: true as const,
              input: { ...input, author: input.author.trim() ? input.author : user.id },
            };
          },
          // JOB 3668 RUNDE 2 — DER ZWEITE ÜBERNAHMEWEG, und er wurde in Runde 1 übersehen.
          //
          // `discard` heisst hier VERBRAUCHT, nicht gelöscht: die Zeile läuft erst, wenn das
          // Wissensobjekt vollständig steht (`ko-routes.ts:1534`, der Vertrag darüber bei `:114`).
          // Solange sie `deleteDraft` rief, landete ein übernommener Entwurf seit Runde 1 im
          // PAPIERKORB — von dort wiederherstellbar und danach eine Dublette neben dem Objekt, das
          // aus ihm geworden ist. Gemessen von Codex: Übernahme 201, danach „Papierkorb: 1,
          // Wiederherstellen: 200". `POST /api/drafts/:id/promote` (`capture-routes.ts:1541`) war
          // bereits umgestellt; dies ist der zweite Weg zum selben Ziel.
          discard: (draftId) => services.capture.entwurfVerbraucht(draftId),
          // AUFTRAG-mega21 Block B: Entwurfsaktualisierung UND Erstanlage in EINEM Vorgang. Die
          // Sichtbarkeitsregel ist DIESELBE Funktion wie oben (canSeeDraft) und dieselbe wie auf
          // `PUT /api/drafts/:id` — es entsteht keine zweite Auffassung davon, wer einen Entwurf
          // schreiben darf. `continueDraft` ist derselbe Aufruf, den auch die Entwurfsroute
          // benutzt, samt seiner Merge- und Löschsemantik (mergeDraftPayload) und seiner
          // Formprüfung; deren Fehler wird als `invalid` durchgereicht statt als 500 verschluckt.
          applyAndLoad: async (
            draftId,
            payload,
            user,
            expectedUpdatedAt,
            documentIds,
            includeUnanchoredDraftSources,
          ) => {
            const draft = await services.capture.getDraft(draftId);
            // aufnahme:20260922:gesamt-leserechte: dieselbe 404-Regel wie in `load` oben.
            const betrachter = { id: user.id, role: user.role as SessionUser["role"] };
            if (!draft || !entwurfSichtbarFuer(betrachter, draft)) {
              return { ok: false, reason: "not-found" as const };
            }
            // Pool-Auftrag (297afc57): derselbe Einreichweg wie `load` — nur der Autor.
            if (!canManageDraft({ id: user.id, role: user.role as SessionUser["role"] }, draft)) {
              return { ok: false, reason: "forbidden" as const };
            }
            // JOB 2684 D4 (R2-17, BEN: „der Fall ohne Stand bleibt absichtlich gruen"): DER WEG
            // OHNE STAND IST ZU. Wer einen sichtbaren Entwurf aus dem Dokumentweg befoerdert, hat
            // ihn geladen und kennt seinen Stand — Capture.tsx setzt ihn beim „Fortsetzen" und
            // sendet ihn seit D3. Einen legitimen Aufrufer ohne Stand gibt es nicht: die drei
            // Stellen, an denen das Studio selbst Entwuerfe anlegt (Dateipunkte, Ganzdatei),
            // halten den Entwurf nicht, sondern leeren das Formular; ein `draftId` im Dokumentweg
            // entsteht nur ueber das Laden. Fehlender Stand ist „weggelassen", nicht „neu" — und
            // hier, HINTER der Sichtbarkeitsregel, damit ein fremder Entwurf 403/404 bleibt.
            // Nichts wird geschrieben.
            if (draft.wordOriginalId && !documentIds?.includes(draft.wordOriginalId)) {
              return {
                ok: false as const,
                reason: "word-original-fehlt" as const,
              };
            }
            if (expectedUpdatedAt === undefined) {
              return { ok: false as const, reason: "stand-fehlt" as const };
            }
            // ==================================================================================
            // AUFTRAG-mega22 Block D — FORMFEHLER AM RAND, STÖRUNGEN DURCH DEN ZENTRALEN PFAD.
            // ==================================================================================
            //
            // (1) DIE GESTALT ZUERST. Was hier abgewiesen wird, kann `continueDraft` danach nicht
            //     mehr werfen — insbesondere nicht mehr der TypeError aus `Object.entries(null)`,
            //     dessen Rohtext bis mega21 als 400-Meldung nach aussen ging.
            const gestalt = validateDraftPayloadShape(payload);
            if (!gestalt.ok) {
              return { ok: false as const, reason: "invalid" as const, message: gestalt.message };
            }
            try {
              // JOB 2684 D3 (R2-17): der gesehene Stand reist bis in `continueDraft` — dort ist er
              // dieselbe Prüfung wie auf `PUT /api/drafts/:id` und beim Promote, und das Schreiben
              // ist ein Compare-and-Swap in der Ablage (capture/src/repo-pg.ts).
              await services.capture.continueDraft(draftId, gestalt.payload, user.id, {
                expectedUpdatedAt,
              });
            } catch (error) {
              // JOB 2684 D3: der Standkonflikt ist kein Formfehler — er wird 409 (Route), nicht 400.
              if (error instanceof CaptureError && error.code === "DRAFT_STALE") {
                const current = (error as { currentUpdatedAt?: unknown }).currentUpdatedAt;
                return {
                  ok: false as const,
                  reason: "stale" as const,
                  message: error.message,
                  currentUpdatedAt: typeof current === "string" ? current : "",
                };
              }
              // (2) NUR BEKANNTE FORMFEHLER WERDEN 400. `CaptureError` ist die benannte Klasse der
              //     Fachprüfungen dieses Moduls; ihre Meldungen sind für Menschen geschrieben und
              //     dürfen nach aussen. `NOT_FOUND` ist ausgenommen — der Entwurf war oben noch da,
              //     ein Verschwinden dazwischen ist keine Form-, sondern eine Bestandsfrage.
              if (error instanceof CaptureError && error.code !== "NOT_FOUND") {
                return {
                  ok: false as const,
                  reason: "invalid" as const,
                  message: error.message,
                };
              }
              // (3) ALLES ANDERE IST EINE STÖRUNG und wird ERNEUT GEWORFEN. Sie läuft dann durch
              //     den zentralen, redigierten Fehlerpfad der Route (sendError) und wird zu 500
              //     OHNE Rohmeldung — statt als 400 den Vorgangsschlüssel des Clients zu töten
              //     (lib/createOperation.ts: 4xx gilt als eindeutige Ablehnung).
              throw error;
            }
            // ==================================================================================
            // JOB 3934 — DIE BELEGSTELLEN DES ENTWURFS KOMMEN AUF DIESEM WEG NICHT MIT.
            // ==================================================================================
            //
            // Seit JOB 3934 trägt `toKoInput` die `pendingSources` des Entwurfs als `sources` an
            // den `CreateKoInput` — damit der PROMOTE (`POST /api/drafts/:id/promote`,
            // routes/capture-routes.ts:1519) die Herkunft nicht mehr verliert. Diese Funktion hier
            // ist der ZWEITE Aufrufer derselben Brücke und gehört dem DOKUMENTWEG
            // (`POST /api/kos/from-document`, ihr einziger Aufrufer ist ko-routes.ts:1278).
            //
            // DER DOKUMENTWEG BRINGT SEINE BELEGSTELLEN SELBST MIT: er baut sie aus
            // `documents[].points` des Requests (ko-routes.ts:1465-1471) und übergibt sie als
            // `extras.sources` an `createWithDocuments`. Dort werden beide Listen ADDIERT
            // (`sources: sanitizeSources([...(input.sources ?? []), ...(extras?.sources ?? [])])`,
            // knowledge-object/src/service.ts:1823). Ohne diese Zeile stünde deshalb jede
            // Belegstelle eines gespeicherten Entwurfs ZWEIMAL am Wissensobjekt und ZWEIMAL in der
            // append-only Belegkette — gemessen in Runde 1 dieses Jobs: vier Bestandstests rot,
            // u. a. `tests/capture/mega20-entwurf-referenz.test.ts:321` („expected […] to have a
            // length of 1 but got 2") und `tests/capture/mega21-capture-mounted.test.tsx:536`
            // („… to have a length of 2 but got 3").
            //
            // WARUM HIER UND NICHT IN `createWithDocuments` ENTDOPPELT: eine Entdopplung dort
            // müsste raten, welche zwei Belegstellen „dieselbe" sind, und sie träfe auch den
            // Import-Pfad, für den `CreateKoInput.sources` ausdrücklich gebaut ist („Nur der
            // Import-Pfad setzt es", knowledge-object/src/service.ts:328-330). Hier dagegen ist die
            // Entscheidung eindeutig und ohne Ratespiel: DIESER Aufrufer hat seine eigene,
            // vollständige Quelle für Belegstellen. Der Dokumentweg verhält sich dadurch exakt wie
            // vor JOB 3934 — kein Feld mehr, kein Feld weniger.
            //
            // UND ES IST FAIL-CLOSED: die Belegstellen des Requests laufen auf diesem Weg durch die
            // Stufenregel (`decideExternalAttach`, ko-routes.ts:1395-1415), die des Entwurfs nicht.
            // Sie hier durchzureichen hiesse, an dieser Prüfung vorbeizuschreiben.
            //
            // JOB 3934 RUNDE 3 — ES IST EIN SCHALTER GEWORDEN, kein Wegwerfen der Rückgabe mehr.
            // Runde 2 hat das Feld hier abgestreift (`const { sources: _…, ...input }`). Das war für
            // die Dopplung richtig und für die neue STUFENPRÜFUNG falsch: die Prüfung sitzt jetzt
            // IN `toKoInput`, und sie wäre auf diesem Weg über Belegstellen gelaufen, die er gar
            // nicht verwendet — der Dokumentweg hätte Anfragen abgewiesen, die nichts Verbotenes
            // tun (und seine eigenen `points` sind oben schon geprüft). Mit `belegstellen: false`
            // sind „nimm sie nicht mit" und „prüfe sie nicht" EINE Entscheidung an EINER Stelle.
            const input = await services.capture.toKoInput(draftId, {
              belegstellen:
                draft.wordOriginalId && includeUnanchoredDraftSources ? "ohne-anker" : false,
            });
            // Dieselbe Autorregel wie in `load` (WP-RETEST7 R6) — der Entwurfsautor bleibt der
            // Autor des Wissensobjekts, auch wenn ein Admin einreicht. Der EIGENTÜMER des
            // Vorgangs ist davon getrennt und ist der einreichende Nutzer (mega21 Block A).
            return {
              ok: true as const,
              input: { ...input, author: input.author.trim() ? input.author : user.id },
            };
          },
        },
      },
      guards,
    ),
  );
  app.register(
    validationRoutes(
      services.validation,
      guards,
      {
        ko: services.ko,
        worker: aiCheckWorker,
        conflicts: services.conflicts,
      },
      // ADMIN-09: die Freigaberegel des führenden Space je Brettzeile.
      (kos) => freigaberegeln.auskunftFuer(kos),
      // R-0265: Prüfer-Vorschlag — dieselbe Personenliste wie `GET /api/directory`.
      { ko: services.ko, kanten: services.kanten, personen: () => services.auth.listUsers() },
    ),
  );
  // AUFTRAG-mega74 BLOCK D (G5): der EINE Zugang, über den die Nebenwege die Sichtbarkeit ihrer
  // beteiligten Wissensobjekte erfragen. Hier gebaut, damit alle drei dieselbe Quelle benutzen.
  const koSichtbarkeit = { get: (id: string) => services.ko.get(id) };
  // JOB 1546 D2 (A28, OFFEN.md:165): zwei Argumente MEHR am bestehenden Aufruf, kein zweiter
  // Aufrufweg. `services.overlaps` liefert die offenen Ueberschneidungen, `services.ko` den
  // Bestand, aus dem die EIGENEN Objekte des Betrachters bestimmt werden. Damit bekommt die Regel
  // aus `7fb6ace` ihren ersten Aufrufer — bis hierher hatte sie keinen (gemessen in JOB 1546 D1).
  app.register(
    conflictRoutes(services.conflicts, guards, koSichtbarkeit, services.overlaps, services.ko),
  );
  // AUFTRAG-mega29 C2: die schmale Abdeckungs-Zusammenfassung, die die LEEREN Konflikt-/Duplikat-
  // Boards brauchen, um nicht als „geprüft und frei" gelesen zu werden.
  app.register(aiCheckCoverageRoutes(services.ko, guards));
  // Aufnahme 20260922 · Paarpflichten-dauerhaft (G2): ausdrücklich gewählte Läufe anlegen, lesen und
  // fortsetzen. Die Ausführung prüft fassungsgebunden über DENSELBEN Reasoner und DENSELBEN
  // KO-Dienst wie die Konflikterkennung. Gespeicherte Läufe mit offener Arbeit (z. B. nach einem
  // Neustart) werden beim Bau der App wieder eingereiht — die Ausführung meldet ihre Fehler selbst.
  const paarpflichtAusfuehrung =
    services.paarpflichtAusfuehrung ??
    createPaarpflichtAusfuehrung({
      service: services.paarpflichten,
      pruefer: paarpflichtPrueferFuer({ ko: services.ko, reasoner: services.reasoner }),
    });
  services.paarpflichtAusfuehrung = paarpflichtAusfuehrung;
  app.register(
    paarpflichtenRoutes(
      {
        ko: services.ko,
        paarpflichten: services.paarpflichten,
        ausfuehrung: paarpflichtAusfuehrung,
      },
      guards,
    ),
  );
  void paarpflichtAusfuehrung.wiederaufnehmen();
  // JOB 4151 (WG-PERSISTENZ): die kuratierten Beziehungen. Der Bestand kommt aus `services`
  // (Postgres oder Speicher, s. dort); `services.ko` erfüllt den SCHMALEN Port `KantenKoLeser`
  // (`kanten-service.ts:178-180`) — die Route kennt den KO-Dienst deshalb nicht als Ganzes. Die
  // Sichtbarkeitsentscheidung holt sie sich aus derselben EINEN Stelle wie jede andere
  // (`sichtbarkeit.ts`), nicht aus einem eigenen Prädikat.
  app.register(kantenRoutes({ kanten: services.kanten, kos: services.ko }, guards));
  // WIKI-BEARBEITUNGSRESERVIERUNG: der Bearbeitungshinweis eines Wissenseintrags. Der Name kommt aus
  // der vorhandenen Kontenliste — die sichtbare Bezeichnung, nie die E-Mail.
  app.register(
    bearbeitungRoutes(
      {
        bearbeitungen: services.bearbeitungen,
        kos: services.ko,
        nutzerName: async (nutzerId) =>
          (await services.auth.listUsers()).find((u) => u.id === nutzerId)?.name,
      },
      guards,
    ),
  );
  // produkt:20261007:office-artikel-editor: Word, Excel und PowerPoint im Artikel über den WOPI-
  // Hostweg (Plan U2). Ohne Einrichtung in der Umgebung antworten die Routen 503 bzw. 404; die
  // Fläche zeigt dann „nicht eingerichtet". Spaces und Konten kommen aus derselben Quelle wie an
  // `makeGuards`, damit der Editor nie mehr sieht als die Klarwerk-Sitzung.
  app.register(
    officeRoutes(
      {
        ko: services.ko,
        objekte: services.objects,
        einrichtung: leseOfficeEditorUmgebung(process.env),
        konten: () => services.auth.listUsers(),
        spaceLesbar: async (user) => lesbareSpaces(await services.spaces.aktuelle(), user.id),
        ablage: services.officeAblage,
        datenpunkte: services.datenpunkte,
      },
      guards,
    ),
  );
  // PP-02 (produkt:20261015:klara-powerpoint-datenherkunft): Datenherkunft und Bindung an Folien
  // am PowerPoint-Anhang des Artikels. Dieselben Rechte wie dort (`ko.read` + `darfSehen`), Namen aus
  // der vorhandenen Kontenliste.
  app.register(
    praesentationDatenRoutes(
      {
        ko: services.ko,
        objekte: services.objects,
        ablage: services.datenpunkte,
        bildKorrekturen: new BildKorrekturDienst({ repo: services.assistenzProfile }),
        konten: () => services.auth.listUsers(),
      },
      guards,
    ),
  );
  // Kenntnisnahme einer gültigen Fassung. Der Dienst liest Einträge über `services.ko` und Konten
  // über die vorhandene Kontenliste (Rolle, Freigabe, Befristung); dieselbe Instanz speist die
  // Glocke (`notificationsRoutes` unten), damit Anforderung und Erinnerung den vorhandenen
  // Benachrichtigungsweg nehmen.
  const kenntnisnahmeDienst = new KenntnisnahmeDienst({
    repo: services.kenntnisnahmen,
    ko: services.ko,
    konten: () => services.auth.listUsers(),
    jetzt: services.kenntnisnahmeUhr,
    kennung: () => randomUUID(),
  });
  app.register(kenntnisnahmeRoutes({ dienst: kenntnisnahmeDienst, kos: services.ko }, guards));
  // aufnahme:20260922:gesamt-lernwege — Verständnisfragen zu einer gültigen Wissensfassung. Liest
  // Einträge und Fassungen über `services.ko`, Namen über die vorhandene Kontenliste; Entscheidungen
  // stehen im Prüfprotokoll, Versuche bewusst NICHT (keine Leistungs- oder Verhaltenskontrolle).
  // Nicht geschaltet: ohne angelegten Fragensatz erscheint nichts.
  const verstaendnisDienst = new VerstaendnisfragenDienst({
    repo: services.verstaendnisfragen,
    ko: services.ko,
    konten: () => services.auth.listUsers(),
    jetzt: services.kenntnisnahmeUhr,
    kennung: () => randomUUID(),
    audit: services.audit,
    // Nacharbeit 3 (Ben): die Annahme folgt der Freigaberegel des führenden Space (ADMIN-09) —
    // derselbe Dienst wie am Prüfpunkt der Wissenseinträge, keine zweite Regel.
    freigabe: freigaberegeln,
  });
  app.register(verstaendnisfragenRoutes({ dienst: verstaendnisDienst, kos: services.ko }, guards));
  // produkt:20261007:veroeffentlichungsoptionen — Veröffentlichung mit Meldungswahl. Der Leserkreis
  // ist derselbe wie der Empfängerkreis einer Kenntnisnahme (eine Regel, eine Stelle); der Vermerk
  // liegt am Eintrag, der Beleg im Prüfprotokoll. Dieselbe Instanz speist die Glocke unten.
  // ADMIN-12: die Kommunikationsregeln. Mail gilt als eingerichtet, wenn ein echter Versandweg
  // verdrahtet ist — dieselbe Auskunft wie `mailVersand` im Verarbeitungsverzeichnis, je Aufruf
  // frisch gelesen. Push hat dieses Produkt nicht.
  const kommunikationDienst = new KommunikationDienst({
    repo: services.kommunikation,
    mailEingerichtet: () => !(services.mailer instanceof ConsoleMailer),
    kontoNamen: () => kenntnisnahmeDienst.kontoNamen(),
    jetzt: services.kenntnisnahmeUhr,
  });
  app.register(kommunikationRoutes({ dienst: kommunikationDienst, audit: services.audit }, guards));
  const veroeffentlichungDienst = new VeroeffentlichungDienst({
    ko: services.ko,
    leser: (ko) => kenntnisnahmeDienst.moeglicheEmpfaenger(ko),
    kontoNamen: () => kenntnisnahmeDienst.kontoNamen(),
    kenntnisnahmen: (ko) => kenntnisnahmeDienst.uebersicht(ko),
    zustellungen: services.veroeffentlichungsZustellungen,
    jetzt: services.kenntnisnahmeUhr,
    kennung: () => randomUUID(),
    kommunikation: {
      dienst: kommunikationDienst,
      repo: services.kommunikation,
      // Die Rechte gelten zum Versandzeitpunkt: derselbe Leserkreis wie beim Veröffentlichen,
      // aber JETZT gelesen.
      versenden: (vermerk) =>
        mailsVersenden(
          {
            repo: services.kommunikation,
            mailer: services.mailer,
            // Dieselbe Auskunft wie `mailEingerichtet` oben — je Versand frisch gelesen.
            eingerichtet: () => !(services.mailer instanceof ConsoleMailer),
            adressen: async () =>
              new Map((await services.auth.listUsers()).map((u) => [u.id, u.email])),
            darfLesen: async (kontoId, koId) => {
              const ko = await services.ko.get(koId);
              return (
                ko !== undefined &&
                (await kenntnisnahmeDienst.moeglicheEmpfaenger(ko)).some((k) => k.id === kontoId)
              );
            },
            abgewaehlt: (kontoId) =>
              kommunikationDienst.hatAbgewaehlt("veroeffentlichung", kontoId),
            jetzt: services.kenntnisnahmeUhr,
          },
          vermerk,
        ),
      gelesen: async (kontoId) => new Set(await services.notificationSeen.seenFor(kontoId)),
    },
  });
  app.register(
    veroeffentlichungRoutes({ dienst: veroeffentlichungDienst, kos: services.ko }, guards),
  );
  // R-1644: die Wissensauskunft zum Zeitpunkt — liest Fassungen, Audit-Protokoll und Kenntnisnahmen,
  // schreibt nichts. Dieselbe Uhr wie die Kenntnisnahme, damit „nicht in der Zukunft" zu deren
  // Zeitpunkten passt.
  app.register(
    wissensauskunftRoutes(
      {
        kos: services.ko,
        ko: services.ko,
        audit: services.audit,
        kenntnisnahmen: services.kenntnisnahmen,
        konten: () => services.auth.listUsers(),
        jetzt: services.kenntnisnahmeUhr,
      },
      guards,
    ),
  );
  // R-1656: „Du solltest auch wissen…". Themennähe ist die vorhandene Schlagwort-Nachbarschaft
  // (`library.neighbors`, mega68), Konflikte kommen aus dem Konfliktdienst, Co-Reading aus dem
  // kontolosen Paarzähler. Die Sichtbarkeit entscheidet die Route je Aufrufer.
  app.register(
    wissensempfehlungRoutes(
      {
        dienst: new WissensempfehlungDienst({
          repo: services.mitgelesen,
          ko: services.ko,
          thema: async (koId, sichtbar) =>
            (await services.library.neighbors(koId, { sichtbar })).neighbors,
          konflikte: services.conflicts,
        }),
        kos: services.ko,
      },
      guards,
    ),
  );
  // ==============================================================================================
  // JOB 4156 (WIKI-GESAMTANWEISUNG-ANSCHLUSS) — HIER BEKOMMT DIE GESAMTANWEISUNG IHRE TÜR.
  // ==============================================================================================
  //
  // JOB 4154 hat das Plugin fertig gebaut und selbst festgehalten, dass es „LAUFFÄHIG, aber noch an
  // keiner App angemeldet" ist (`routes/gesamtanweisung-routes.ts`, Kopf). Ein Plugin ohne
  // Registrierung hat keine einzige erreichbare Tür — das ist die Lücke, die diese Zeile schliesst.
  //
  // DER DIENST ENTSTEHT HIER UND NICHT IM PLUGIN, weil er drei Dinge braucht, die nur die
  // Kompositionswurzel kennt: die gewählte Ablage (`services.anweisungen` — Postgres oder Rückfall),
  // den Eintragsbestand und die beiden Umweltfunktionen.
  //
  // `services.ko` ERFÜLLT DEN SCHMALEN PORT `AnweisungKoLeser` (`gesamtanweisung-service.ts`:
  // `get` + `versionsOf`, strukturell) — die Anweisung kennt den KO-Dienst deshalb nicht als
  // Ganzes und liest ausschliesslich Fassungen, die es wirklich gibt.
  //
  // UHR UND KENNUNG WERDEN INJIZIERT und nicht im Gegenstand gebildet: die festgehaltenen
  // Prüfstände tragen Zeiten, und ein Test, der sie nicht stellen kann, prüft die Uhr statt den
  // Vertrag. Hier steht die echte Umwelt.
  // AW03-K02: derselbe Bestand und heutige Leserechte wie an der KO-Fassungsroute.
  app.register(
    quellrevisionRoutes({ ko: services.ko, externalSources: services.externalSources, guards }),
  );
  app.register(
    wordQuellenbindungRoutes(services.ko, services.wordSources, guards, (user, source) =>
      freigaberegeln.darfPruefbezugSehen(user, source),
    ),
  );
  app.register(gesamtanweisungRoutes, {
    dienst: new GesamtanweisungDienst({
      repo: services.anweisungen,
      ko: services.ko,
      jetzt: () => new Date().toISOString(),
      kennung: () => randomUUID(),
    }),
    guards,
  });
  // Berater-Konzept Duplikate 04.07. (Stufe D3b): Überschneidungs-API (/api/duplicates) +
  // (Pedi 04.07.) einstellbare Anzeige-Schwelle.
  app.register(
    overlapRoutes(
      {
        overlaps: services.overlaps,
        settings: services.overlapSettings,
        audit: services.audit,
        kos: koSichtbarkeit,
        papierkorb: { get: (id: string) => services.ko.papierkorbFakten(id) },
        // R-1107 (Aufnahme gesamt-dublettenvergleich): der Zusammenführen-Assistent — dieselben
        // Dienste und derselbe Nachlauf einer neuen Fassung wie am Überarbeitungsweg (ko-routes.ts).
        zusammenfuehrung: {
          ko: services.ko,
          conflicts: services.conflicts,
          ...(aiCheckWorker ? { aiCheckWorker } : {}),
        },
      },
      guards,
    ),
  );
  app.register(emailEingangRoutes(services));
  app.register(
    captureRoutes(
      {
        ...services,
        chatEntwurfAusgabe: new ChatEntwurfAusgabe({
          audit: services.audit,
          chat: services.chat,
          ko: services.ko,
          rechte: fristenQuellen,
        }),
        notifyAssignment,
        routeNeuesObjekt,
        semanticPrefilter,
        aiCheckWorker,
        // produkt:20261007:templates-default: dieselbe Einreichprüfung am Promote.
        vorlagenEinreichung: vorlagenPort,
        // BPA-02 (Nacharbeit 5): die Quellsperre gilt auch für Papierkorb, Wiederherstellen und
        // Einreichen — dieselbe Regel wie an den Übernahmerouten.
        quellsperre: quellsperreAus(services.audit),
      },
      guards,
    ),
  );
  // BPA-02 (produkt:20261011:assistenz-browser-wissenserfassung): technische Daten aus einem
  // erfassten Seiten-/Datenblattabschnitt — regelbasiert, über denselben Entwurfsdienst.
  // Pflege und Rechte über die vorhandenen Wege: Revalidierungsmerker, Quellrechte, Prüfprotokoll.
  app.register(
    technischeDatenRoutes(
      {
        capture: services.capture,
        ko: services.ko,
        lifecycle: services.lifecycle,
        audit: services.audit,
      },
      guards,
    ),
  );
  // WP-D11: PPTX-Folien-Konvertierung (eigene Route mit großem bodyLimit + Auth vor dem Parse).
  app.register(slidesRoutes(services.slideConverter, guards));
  // AUFTRAG-mega34 B1: die Ask-Route liefert zusätzlich den kanonischen Evidenzzustand und braucht
  // dafür Bestand und Konflikte. Beide liegen hier ohnehin — dasselbe Muster wie livewallRoutes und
  // impactRoutes darunter.
  // produkt:20261007:spaces: ohne Sitzungsnutzer (Add-on) nur Inhalt aus offenen Spaces.
  const offeneSpaces = async (): Promise<ReadonlySet<string>> =>
    new Set((await services.spaces.aktuelle()).filter((s) => s.zugang === "alle").map((s) => s.id));
  // Was der gemeinsame Antwortlauf beider Zugänge liest (R-0700: allgemeiner Weg UND Klaras
  // Zugang) — einmal gebaut, damit beide dieselbe Belastbarkeit und denselben Zuschnitt liefern.
  const antwortDeps = {
    ask: services.ask,
    ko: services.ko,
    conflicts: services.conflicts,
    offeneSpaces,
    bereichsmarken: bereichsmarkenJetzt,
    // AUFNAHME 20260922 · R-1627: die kuratierten Kanten für die belegten Beziehungen der Kette.
    kanten: services.kanten,
    // R-0346: das Firmenwörterbuch für die Begriffserklärungen einer allgemeinsprachlichen Antwort.
    begriffe: async () => services.begriffe.aktuelle(),
    // AUFNAHME 20260922 · R-0322: die Erreichbarkeit der Verantwortlichen aus dem bestehenden
    // Nutzerverzeichnis — erreichbar heisst „freigegebenes Konto vorhanden", nichts darüber hinaus.
    personen: {
      erreichbarkeit: async (ids: readonly string[]) => {
        const konten = await services.auth.listUsers();
        const erreichbar = new Map<string, boolean>();
        const namen = new Map<string, string>();
        for (const id of ids) {
          const konto = konten.find((u) => u.id === id);
          erreichbar.set(id, konto?.approved === true);
          if (konto) {
            namen.set(id, konto.name);
          }
        }
        return { erreichbar, namen };
      },
    },
    // produkt:20261009:referenzki-pruefdienst (REF-02): EIN gemeinsamer Prüfdienst für beide
    // Zugänge (Fragekonsole und Klara) — derselbe Reasoner, dieselben Freigaben, dasselbe Audit.
    referenz: new ReferenzPruefdienst({
      waehlePruefer: (antwort, vertraulich) =>
        services.reasoner.referenzPruefer(antwort, vertraulich),
      externErlaubt: (vertraulich) => services.reasoner.externeVerarbeitungErlaubt(vertraulich),
      istVertraulich: (ko) =>
        isConfidential(ko.confidentiality as KnowledgeObject["confidentiality"]),
      // Das Prüfprotokoll: Kennungen, Zustandszahlen, Rollen mit tatsächlichem Anbieter und Modell,
      // Fingerabdrücke und Messung — kein Antwort-, Aussage- oder Quellentext.
      // REF-04 (K6): versioniert (`protokoll`), mit Zeitpunkt, Antwortkennung und -weg, gebundenen
      // Quellenfassungen und je Aussage Zustand, Grund, Belegverweisen und Begründungsfingerabdruck.
      protokolliere: async (e) => {
        await services.audit.record({
          actor: e.akteur,
          action: "ask.referenzpruefung",
          target: e.pruefId,
          payload: {
            protokoll: e.protokoll,
            zeitpunkt: e.zeitpunkt,
            richtlinie: e.richtlinie,
            status: e.status,
            grund: e.grund ?? null,
            antwortId: e.antwortId,
            antwortweg: e.antwortweg,
            antwortAnbieter: e.antwort?.anbieter ?? null,
            antwortModell: e.antwort?.modell ?? null,
            prueferAnbieter: e.pruefer?.anbieter ?? null,
            prueferModell: e.pruefer?.modell ?? null,
            antwortFingerabdruck: e.antwortFingerabdruck,
            belegFingerabdruck: e.belegFingerabdruck,
            paketFingerabdruck: e.paketFingerabdruck,
            ergebnisFingerabdruck: e.ergebnisFingerabdruck,
            quellen: e.quellen,
            aussagen: e.aussagen,
            aussagenGekuerzt: e.aussagenGekuerzt,
            zustaende: e.zustaende,
            ausCache: e.ausCache,
            versuch: e.versuch,
            dauerMs: e.dauerMs,
            eingabeToken: e.verbrauch?.eingabe ?? null,
            ausgabeToken: e.verbrauch?.ausgabe ?? null,
            // REF-04 (K6, Ben nacharbeit-3): Verweis auf die Begründungen dieses Laufs.
            begruendungEintrag: REFERENZ_BEGRUENDUNG_AKTION,
          },
        });
        // REF-04 (K6, Ben nacharbeit-3): die kurzen Prüfbegründungen dauerhaft an DENSELBEN Lauf
        // (Ziel = Prüfkennung) gebunden. `begruendungen` ist ein Inhaltsfeld der Audit-Sicht
        // (`audit-sicht.ts`): geschwärzt für jeden Leser, der nicht jede zitierte Quelle (`koIds`)
        // jetzt öffnen darf, und nach Papierkorb/Endlöschung einer Quelle für alle. Abruf über die
        // bestehende Protokollansicht (`GET /api/audit?action=…&target=<pruefId>`).
        await services.audit.record({
          actor: e.akteur,
          action: REFERENZ_BEGRUENDUNG_AKTION,
          target: e.pruefId,
          payload: {
            protokoll: e.protokoll,
            zeitpunkt: e.zeitpunkt,
            // Ohne Zahl (auch ohne `versuch`): die Leseransicht verbirgt Nutzlasten mit Zahlen ohne
            // bekanntes Bezugsziel als Bestandsbilanz (`audit-routes.ts`). Den Lauf samt Versuch
            // bindet `ergebnisFingerabdruck` an den Haupteintrag.
            ergebnisFingerabdruck: e.ergebnisFingerabdruck,
            koIds: e.koIds,
            begruendungen: e.begruendungen,
          },
        });
      },
    }),
  };
  // R-0700: der allgemeine Frageweg bekommt das Sitzungstor NICHT mehr — er nimmt keine
  // Klara-Bindung an.
  app.register(
    askRoutes(
      {
        ...antwortDeps,
        // R-1649: der abweichende Weg aus „nicht hilfreich" wird ein gewöhnlicher Entwurf —
        // derselbe Anlageweg wie POST /api/drafts, kein zweiter.
        alternativeAlsEntwurf: (entwurf, author) => services.capture.createDraft(entwurf, author),
        // produkt:20261010:wissenskreislauf-schliessen: berechtigte Fachzuständigkeit heisst HEUTE
        // ein freigegebenes, nicht abgelaufenes Konto mit Erfassungsrecht (`ko.create`) — aus
        // demselben Nutzerverzeichnis wie die Erreichbarkeit oben. Unbekannte Kennung: nein.
        fachzustaendigkeit: async (personId: string) => {
          const konto = (await services.auth.listUsers()).find((u) => u.id === personId);
          if (!konto) {
            return false;
          }
          const abgelaufen =
            typeof konto.accessExpiresAt === "string" &&
            Date.parse(konto.accessExpiresAt) <= Date.now();
          return konto.approved === true && !abgelaufen && can(konto.role, "ko.create");
        },
      },
      guards,
    ),
  );
  // R-0700 (KW-S4-24): Klaras eigener, sitzungsgebundener Ausführungszugang
  // `POST /api/klara/sessions/{sessionId}/execute`. KW-KA4: `klaraSessions` ist das bestehende
  // Ausführungstor von oben — DIESELBE Instanz wie am Status-, Zuruf- und Reasoner-Weg.
  app.register(klaraAusfuehrungRoutes({ ...antwortDeps, klaraSessions }, guards));
  app.register(kioskRoutes(services, guards, opts.kioskProfil));
  // W3-C (KW-W3-18, JOB 541 D3): die EINE Erklaerroute. Sie bekommt denselben Belegspeicher wie
  // der Schreibweg und denselben Wissensbestand wie der Antwortweg — kein eigener Zugang, keine
  // zweite Aufloesung.
  app.register(
    klaraAnswerExplanationRoutes(
      {
        explanations: new AnswerExplanationService({
          answerSnapshots: services.answerSnapshots,
          ko: services.ko,
          // R-0293: die heutige Konfliktlage je Beleg — derselbe Dienst wie an der Ask-Route.
          conflicts: services.conflicts,
        }),
      },
      guards,
    ),
  );
  // SCRUM-527: Live-Check (Ähnlichkeit/Widerspruch eines Entwurfstextes gegen den Bestand).
  app.register(
    knowledgeCheckRoutes({
      ko: services.ko,
      conflicts: services.conflicts,
      reasoner: services.reasoner,
      guards,
      // JOB 3556: HIER FEHLTE DIE VERDRAHTUNG. Der Entwurfs-Backstop (JOB 2692 D1) lädt die
      // GESPEICHERTE Stufe des Entwurfs, aus dem der geprüfte Text stammt — ohne ihn entschiede
      // allein die Client-Deklaration, ob der Widerspruchs-Judge den Freitext sehen darf.
      // Dieselbe Dienstinstanz wie bei `reasonerRoutes` (`:2197`), nur lesend genutzt.
      capture: services.capture,
      // JOB 3556 R3: derselbe KA4-Riegel (Einwilligung je Dokument) wie bei `reasonerRoutes` und
      // `klaraAiRoutes` — DIESELBE Instanz (`:1718`), keine zweite Auslegung. Der Browser-Editor
      // trägt keine Klara-Bindung; für ihn ändert die Verdrahtung nichts.
      ka4: klaraSessions,
    }),
  );
  // SCRUM-491 Slice 5: /api/check-text existiert NUR bei aktivem Add-on-Flag — sonst gar nicht
  // registriert → Endpunkt existiert nicht → bit-identisch zum heutigen Verhalten. Deterministische
  // Stufe-1-Dry-Run-Prüfung (kein Modell, keine Persistenz; nur Validiertes gilt allein für den
  // Add-in-Pfad, der Session-Pfad prüft seit JOB 3020 auch Ungeprüftes — check-text-routes.ts).
  // Aufnahme gesamt-integrations-api: ebenso, sobald Dienst-Schlüssel konfiguriert sind (Recht
  // `checktext.validated`).
  if (addonApiEnabled() || dienstLage.schluessel.length > 0) {
    app.register(
      checkTextRoutes(
        {
          ka4: klaraSessions,
          ko: services.ko,
          overlaps: services.overlaps,
          conflicts: services.conflicts,
          // Stufe 2 (want:"deep"): Modell-Judge + (env-gegated) Semantic-Prefilter. Stufe 1 nutzt beide nicht.
          reasoner: services.reasoner,
          semanticPrefilter,
        },
        guards,
      ),
    );
  }
  // Aufnahme gesamt-mcp (R-0713): der MCP-Zugang für fremde KI-Programme — nur, wenn Dienst-
  // Schlüssel konfiguriert sind, und nur für einen Schlüssel mit `mcp.werkzeug` (Anmeldehook oben).
  // Werkzeugaufrufe gehen intern mit demselben Schlüssel an die bestehende Route ihres Rechts.
  if (dienstLage.schluessel.length > 0) {
    app.register(
      mcpRoutes({ weiterleiten: (anfrage) => app.inject(anfrage), version: buildVersion() }),
    );
  }
  // produkt:20261010:poc-wiederherstellung-export: das Wissenspaket (Format `paket`) — dieselben
  // Bestände wie die Einzelwege: Fassungen und Objektablage des KO-Dienstes, der Leseweg der
  // Beziehungen mit der Sichtregel des Betrachters, Namen der Konten (ohne Adresse) und Spaces.
  const kantenLesen = new KantenLeseService({ repo: services.kanten, kos: services.ko });
  const wissenspaketQuellen: WissenspaketQuellen = {
    beitrag: (id) => services.ko.get(id),
    fassungen: (id) => services.ko.versionsOf(id),
    objekt: (objectId) => services.objects.read(objectId),
    beziehungen: (id, sichtbar) => kantenLesen.kantenFuer(id, { sichtbar }),
    personen: async () => {
      const konten = await services.auth.listUsers();
      return new Map(konten.map((u): [string, string] => [u.id, u.name]));
    },
    spaces: async () => {
      const spaces = await services.spaces.aktuelle();
      return new Map(spaces.map((s): [string, string] => [s.id, s.name]));
    },
    produkt: { version: buildVersion(), commit: buildCommit() },
  };
  // SCRUM-470 (S6): Erkennung nach Import-Accept — dasselbe Deps-Bündel wie der Promote-Pfad.
  // Greift nur bei KLARWERK_CONFLUENCE_IMPORT=1 (Default AUS → heutiges Verhalten).
  app.register(
    libraryRoutes(
      services.library,
      guards,
      {
        ko: services.ko,
        conflicts: services.conflicts,
        overlaps: services.overlaps,
        overlapSettings: services.overlapSettings,
        reasoner: services.reasoner,
        semanticPrefilter,
      },
      // R-0773: erfolglose Suchen je Person.
      services.nulltreffer,
      wissenspaketQuellen,
      bereichsmarkenJetzt,
      // P14 · Existenzrecht: je Anfrage frisch aus derselben Ablage — ein Widerruf wirkt sofort.
      async (nutzerId) => existenzbereiche(await services.spaces.aktuelle(), nutzerId),
    ),
  );
  app.register(categoryRoutes(services.ko, guards));
  app.register(outputRoutes(services.output, guards));
  // R-2183 (Nacharbeit 3): Ruhestandshorizonte nur an echten internen Konten.
  const kontoGibtEs = async (id: string) =>
    (await services.auth.listUsers()).some((u) => u.id === id);
  // produkt:20261013:lagebild-reale-werte-eingabe: die Bereiche der Lagebild-Werte je Anfrage frisch
  // aus der Space-Ablage — ein entzogenes Lese- oder Schreibrecht wirkt beim nächsten Abruf.
  app.register(
    managementRoutes(services.management, guards, kontoGibtEs, async (user) =>
      lagebildBereicheFuer(await services.spaces.aktuelle(), user),
    ),
  );
  app.register(modelRunRoutes(services.modelRuns, guards));
  app.register(
    externalRoutes(
      {
        search: services.externalSearch,
        policy: services.externalKnowledge,
        audit: services.audit,
      },
      guards,
    ),
  );
  // AUFTRAG-JOB2017 (G7): derselbe Zugang wie bei conflictRoutes/overlapRoutes/notificationsRoutes
  // — eine Instanz, keine zweite Aufloesung. Pflichtparameter, s. lifecycle-routes.ts.
  // R-1662: frühere Revalidierungen (`ko.revalidated`) lesen dieselben Belege aus dem Prüfprotokoll.
  // produkt:20261010:aenderungsfolgen-sichtbar: die Folgeprüfungsübersicht liest Objekt und
  // Personennamen über dieselben Dienste — kein zweiter Bestand.
  app.register(
    lifecycleRoutes(
      services.lifecycle,
      guards,
      koSichtbarkeit,
      services.wissensuebergabe,
      services.audit,
      { ko: services.ko, personen: services.auth },
    ),
  );
  app.register(
    notificationsRoutes(
      {
        conflicts: services.conflicts,
        // Pedi 04.07.: offene Überschneidungen (Duplikate) in der Glocke.
        overlaps: services.overlaps,
        ask: services.ask,
        validation: services.validation,
        audit: services.audit,
        // Audit-P3 (SCRUM-397): Gelesen-Status je Nutzer.
        seen: services.notificationSeen,
        // AUFTRAG-mega74 BLOCK D (G5): dieselbe Quelle wie Konflikte und Überschneidungen.
        kos: koSichtbarkeit,
        // Kenntnisnahme: offene Anforderungen und Erinnerungen des Betrachters.
        kenntnisnahmen: kenntnisnahmeDienst,
        // Betroffenenrechte (R-0661): offene Löschanträge als Verwalteraufgabe mit Frist.
        loeschantraege: {
          offene: () =>
            offeneLoeschantragMeldungen(
              services.loeschantraege,
              () => services.auth.listUsers(),
              services.datenschutzUhr(),
            ),
        },
        // aufnahme:20260922:gesamt-wissen-frische: Fristerinnerung, Wochenvorlage und
        // Prüfanforderung an Autor bzw. Nachfolger (R-0248 / R-0266 / R-1635).
        frische: frischeMeldungen({
          ko: services.ko,
          lifecycle: services.lifecycle,
          audit: services.audit,
        }),
        // Veröffentlichung: Meldungen bei „normal" und „hervorgehoben" — nie bei „still".
        veroeffentlichungen: veroeffentlichungDienst,
        // ADMIN-12: persönliche Abwahl und tägliche Zusammenfassung; hält die Zustellung fest.
        kommunikation: kommunikationDienst,
        // Klara 10: die dauerhaft zugestellten persönlichen Erinnerungen dieses Kontos.
        erinnerungen: erinnerungDienst,
      },
      guards,
    ),
  );
  // ADMIN-10 (produkt:20261009:admin-qualitaetsaufgaben): eine Leseansicht auf die vorhandenen
  // Vorgänge, keine zweite Aufgabenablage. Übernehmen einer Rückmeldung nutzt die vorhandene
  // Prüfanforderung des Lebenszyklus.
  app.register(
    qualitaetsaufgabenRoutes(
      {
        ko: services.ko,
        validation: services.validation,
        lifecycle: services.lifecycle,
        conflicts: services.conflicts,
        overlaps: services.overlaps,
        ask: services.ask,
        audit: services.audit,
        konten: () => services.auth.listUsers(),
        spaces: services.spaces,
      },
      guards,
    ),
  );
  // ADMIN-11 (produkt:20261009:admin-wissenskennzahlen): Kennzahlen auf denselben Quellen wie
  // ADMIN-10 plus Frageprotokoll und Lücken — keine neue Erhebung, keine zweite Ablage.
  app.register(
    wissenskennzahlenRoutes(
      {
        ko: services.ko,
        validation: services.validation,
        lifecycle: services.lifecycle,
        conflicts: services.conflicts,
        overlaps: services.overlaps,
        ask: services.ask,
        audit: services.audit,
        konten: () => services.auth.listUsers(),
        spaces: services.spaces,
        teams: services.teams,
        // Nacharbeit 3: der vorhandene Leseweg der EIGENEN erfolglosen Suchen.
        nulltreffer: services.nulltreffer,
      },
      guards,
    ),
  );
  // R-0679 / FR-VAL-07: Geräte-Push — Konfiguration lesen, eigenes Gerät an- und abmelden.
  app.register(pushRoutes({ push: services.push, abos: services.pushAbos }, guards));
  // Audit-P4 (SCRUM-398): Live-Wall — read-only „frisch gesichert / hat heute geholfen".
  // PMO-FEA-0003: `konten` liefert Anzeigenamen — die Route nennt davon nur zustimmende Konten.
  app.register(
    livewallRoutes(
      {
        ko: services.ko,
        audit: services.audit,
        konten: () => services.auth.listUsers(),
        fotos: services.livewallFotos,
      },
      guards,
    ),
  );
  // FUNKE F1 (nacht24 Paket 6): „Meine Wirkung" — persönliche Zähler aus eigenen KOs + Audits.
  app.register(impactRoutes({ ko: services.ko, audit: services.audit }, guards));
  // Autorenübergabe-Auftrag K3: textfreier Zähler der an mich zurückgegebenen Entwürfe (Kopfband).
  // Autorenübergabe-Auftrag (R-0961): die wartenden Übergaben brauchen die Konten (gelöscht,
  // ausgeschieden) und die gepflegten Bereichsprofile (Kritikalität → Priorität „Kritisch").
  app.register(
    aufgabenZaehlerRoutes(
      {
        ko: services.ko,
        audit: services.audit,
        konten: () => services.auth.listUsers(),
        bereiche: () => services.management.listCategoryProfiles(),
      },
      guards,
    ),
  );
  // R-0961, Peters Entscheidung 1 (12.10.2026): der Status „Ausgeschieden“. Offene Aufgaben gehen
  // über dieselbe Wissensübergabe an die Vertretung wie in der Verantwortungsübergabe.
  app.register(
    ausscheidenRoutes({ auth: services.auth, vorgaenge: services.wissensuebergabe }, guards),
  );
  if (services.gedaechtnis instanceof PgGedaechtnisRepo) {
    const repo = services.gedaechtnis;
    app.addHook("onReady", async () => {
      await repo.wendeLoeschmarkenAn();
    });
  }
  // R-0466: das eigene Interaktionsgedächtnis. Die Herkunft „antwort" wird gegen DIESELBE
  // Antwortablage geprüft, die auch die Erklärroute liest.
  app.register(
    gedaechtnisRoutes(
      {
        dienst: new GedaechtnisDienst({
          repo: services.gedaechtnis,
          antworten: services.answerSnapshots,
        }),
        antwortLesbar: async (kontoId, antwortId) => {
          const quellen = await gespraechAusgabe.antwortQuellen(kontoId, antwortId);
          return quellen !== null && gespraechAusgabe.quellenLesbar(kontoId, quellen);
        },
        audit: services.audit,
      },
      guards,
    ),
  );
  // produkt:20261008:klara-basis: die eigenen Klara-Gespräche. Eine Antwort aus dem Frageweg wird
  // gegen DIESELBE Antwortablage geprüft wie die Herkunft im Gedächtnis.
  // BPA-13: DIESELBE Dienstinstanz trägt auch die KI-Aufträge des Gesprächs (kein zweiter Verlauf).
  const programmSiegel = new BindungsSiegel();
  const klaraGespraechDienst = new KlaraGespraechDienst({
    repo: services.klaraGespraeche,
    antworten: services.answerSnapshots,
  });
  // BPA-06: ein Auftrag aus einem Routinenlauf wirkt nur, solange die Routine es zulässt. Die
  // Prüfung kennt den Vormachdienst erst weiter unten; bis dahin wird nichts ausgeführt.
  let routinenPruefung: KlaraVorWirkung | null = null;
  const vorWirkung: KlaraVorWirkung = (kontoId, herkunft) =>
    routinenPruefung
      ? routinenPruefung(kontoId, herkunft)
      : Promise.resolve("Die Routine lässt sich gerade nicht prüfen. Nichts geändert.");
  app.register(
    klaraGespraechRoutes(
      {
        dienst: klaraGespraechDienst,
        ausgabe: gespraechAusgabe,
        audit: services.audit,
        vorWirkung,
      },
      guards,
    ),
  );

  // produkt:20261011:assistenz-browser-aktionen (BPA-03): berechtigte Funktionen auf einer
  // Browserseite. DIESELBE Gesprächsinstanz trägt den Verlauf (kein zweiter), dieselbe
  // Anmeldeprüfung die Rechte je Schritt; die Seite erreicht nur die Erweiterung.
  app.register(
    klaraBrowserAktionRoutes(
      {
        dienst: new BrowserAktionDienst({
          gespraeche: klaraGespraechDienst,
          auth: services.auth,
          register: new BrowserFaehigkeitsregister(opts.browserAktion?.seitenprofile ?? []),
          fristen: opts.browserAktion?.fristen,
        }),
      },
      guards,
    ),
  );
  // ================================================================================================
  // produkt:20261011:assistenz-ki-arbeitsbegleitung (BPA-13) — DER ARBEITSWEG MIT EINER GEWÄHLTEN KI.
  // ================================================================================================
  //
  // Nichts davon ist eine neue Entscheidung; alles wird frisch je Aufruf aus dem Bestand gelesen:
  //   · „Keine KI" = die administrative KI-Abschaltung (`kiAbschaltung`), öffentliche KI = die
  //     zentrale Adminfreigabe (`kiFreigabe.oeffentlicheKi === true`), Vertrauliches = die zweite
  //     Freigabe (`vertraulicheAusleitungFreigegeben`).
  //   · ERLAUBTE ANBIETER = die beiden externen Anbieter des Reasoners, die P04 als erste nennt
  //     (Claude = `anthropic`, ChatGPT = `openai`). Keine automatische Erweiterung.
  //   · API-WEG = `assistText` des Reasoners IM BINDUNGSRAHMEN: `bindeAnbieter` lässt in der Kette nur
  //     den gewählten Anbieter zu; scheitert er, endet der Lauf ohne Ausweichweg
  //     (`KlaraAusweichwegGesperrtFehler`). Die zentrale Freigabe und die Vertraulichkeitssperre
  //     des Reasoners wirken unverändert dahinter.
  //   · BELEG = der Eintrag im Modelllauf-Protokoll, der in genau diesem Zeitfenster für `assist`
  //     entstand — nur wenn es GENAU EINER ist. Sonst kein Beleg statt eines geratenen.
  //   · CODEX = ein synthetischer Arbeitsbereich je Auftrag; geschrieben wird nur, was
  //     `wendeCodexAenderungenAn` annimmt.
  const KI_P04_ANBIETER = ["anthropic", "openai"] as const;
  type KiP04Anbieter = (typeof KI_P04_ANBIETER)[number];
  const istP04Anbieter = (a: unknown): a is KiP04Anbieter =>
    typeof a === "string" && (KI_P04_ANBIETER as readonly string[]).includes(a);
  const kiProben = new Map<string, string>();
  const kiLage = () => {
    const config = services.reasoner.configStatus();
    return {
      keineKi: services.reasoner.kiAbschaltung().abgeschaltet,
      oeffentlicheKiFreigegeben: config.taskConfig.kiFreigabe?.oeffentlicheKi === true,
      vertraulichFreigegeben: services.reasoner.vertraulicheAusleitungFreigegeben(),
      erlaubteAnbieter: [...KI_P04_ANBIETER],
    };
  };
  const kiCodexEinrichtung = ((): KiCodexEinrichtung | undefined => {
    const basis = opts.kiCodexBasis ?? join(tmpdir(), "klarwerk-ki-codex");
    try {
      mkdirSync(basis, { recursive: true });
    } catch {
      // Nicht beschreibbar: dann ist der Codex-Weg ehrlich „nicht eingerichtet".
      return undefined;
    }
    return {
      basis,
      erlaubtePfade: ["src", "tests", "docs"],
      anbieter: "openai",
      version: "codex-uebergabe+arbeitsbereich-1",
      geprueftAm: new Date().toISOString(),
    };
  })();
  app.register(
    kiArbeitsbegleitungRoutes(
      {
        dienst: new KiArbeitsbegleitungDienst({
          gespraeche: klaraGespraechDienst,
          ko: services.ko,
          lage: kiLage,
          mcpAktiv: () => dienstLage.schluessel.length > 0,
          codex: kiCodexEinrichtung,
          api: {
            bindung: () => {
              const config = services.reasoner.configStatus();
              const wirksam = config.effectiveAnbieter.assist;
              const lage = kiLage();
              if (!istP04Anbieter(wirksam)) {
                return {
                  ausfuehrbar: false,
                  anbieter: null,
                  modell: null,
                  sperrgrund: `assist=${wirksam ?? "unbekannt"}`,
                };
              }
              const sperrgrund = lage.keineKi
                ? "keine_ki"
                : !lage.oeffentlicheKiFreigegeben
                  ? "oeffentliche_ki_nicht_freigegeben"
                  : null;
              return {
                ausfuehrbar: sperrgrund === null,
                anbieter: wirksam,
                modell: config.cloudProviders[wirksam].model ?? null,
                sperrgrund,
              };
            },
            adapter: () => {
              const config = services.reasoner.configStatus();
              return KI_P04_ANBIETER.filter((a) => config.cloudProviders[a].configured).map((a) => {
                const geprueftAm = kiProben.get(a);
                return {
                  faehigkeit: "api" as const,
                  anbieter: a,
                  version: config.cloudProviders[a].model ?? config.cloudProviders[a].name ?? a,
                  ...(geprueftAm ? { geprueftAm } : {}),
                };
              });
            },
            pruefe: async (anbieter) => {
              if (!istP04Anbieter(anbieter)) {
                return { ok: false, detail: "Kein freigegebener Anbieter." };
              }
              const probe = await services.reasoner.probe(anbieter);
              const ok = probe.ok && probe.mode === "model" && probe.anbieter === anbieter;
              if (ok) {
                kiProben.set(anbieter, probe.at);
              }
              return { ok, detail: probe.detail };
            },
            fuehreAus: (prompt, anbieter, vertraulich) =>
              imBindungsrahmen(async (): Promise<KiApiErgebnis> => {
                if (!bindeAnbieter(anbieter)) {
                  throw new Error("Die Anbieterbindung ließ sich nicht herstellen.");
                }
                const von = new Date().toISOString();
                const ergebnis = await services.reasoner.assistText(
                  prompt,
                  "de",
                  "Bearbeite die im Text beschriebene Aufgabe ausschließlich mit den dort " +
                    "genannten Quellen und gib nur das verlangte Ergebnis zurück.",
                  vertraulich,
                );
                if (ergebnis.demo) {
                  throw new Error(
                    "Kein Modellergebnis — der gewählte Anbieter hat nicht geantwortet.",
                  );
                }
                const bis = new Date(Date.now() + 1).toISOString();
                const laeufe = (await services.modelRuns.recent(200)).filter(
                  (l) =>
                    l.task === "assist" &&
                    l.status === "success" &&
                    !l.demo &&
                    l.startedAt >= von &&
                    l.startedAt < bis,
                );
                const lauf = laeufe.length === 1 ? laeufe[0] : undefined;
                if (lauf) {
                  kiProben.set(anbieter, lauf.finishedAt);
                }
                return {
                  inhalt: ergebnis.text,
                  laufId: lauf?.id ?? null,
                  modell: lauf?.model ?? null,
                  verbrauch: lauf?.verbrauch
                    ? {
                        einheit: "token",
                        menge: lauf.verbrauch.eingabeToken + lauf.verbrauch.ausgabeToken,
                      }
                    : null,
                };
              }),
          },
        }),
      },
      guards,
    ),
  );
  const klaraWissen = new KlaraWissensDienst({
    notizen: services.klaraNotizen,
    ko: services.ko,
    spaces: services.spaces,
    vorlagen: vorlagenPort,
    referenz: antwortDeps.referenz,
    audit: services.audit,
    // KVS-1: Gesprächsnotizen prüfen ihre Antwortquellen wie Import-Notizen.
    antwortQuellen: (n) => gespraechAusgabe.notizQuellen(n, services.klaraGespraeche),
    notizModellBeleg: (n) => gespraechAusgabe.notizModellBeleg(n),
  });
  app.register(klaraWissenRoutes(klaraWissen, services.spaces, guards));
  const klaraBesprechung = new KlaraBesprechungsDienst(
    services.klaraNotizen,
    services.klaraNotizenRoh ?? services.klaraNotizen,
    services.klaraAufgaben,
    services.objects,
    services.media,
    () => services.reasoner.kiAbschaltung().abgeschaltet,
  );
  app.register(klaraBesprechungRoutes(klaraBesprechung, services.objects, guards));
  // produkt:20261007:klara-notizen-aufgaben (Klara 06): die eigenen Notizen. Eine Notiz aus dem
  // Gespräch liest Wortlaut und Bezug aus DEMSELBEN eigenen Gespräch.
  app.register(
    klaraNotizRoutes(
      {
        dienst: new KlaraNotizDienst({
          repo: services.klaraNotizen,
          gespraeche: services.klaraGespraeche,
        }),
        audit: services.audit,
        loesche: (kontoId, id) => klaraBesprechung.loesche(kontoId, id),
        lesbar: async (user, n) => {
          if (!(await services.klaraNotizen.hole(user.id, n.id))) return false;
          if (!n.wissensHerkunft) return true;
          try {
            await klaraWissen.original(user, n.id);
            return true;
          } catch {
            return false;
          }
        },
      },
      guards,
    ),
  );
  // produkt:20261008:klara-aufgaben (Klara 07): die eigenen Aufgaben. Der Bezug kommt aus der
  // EIGENEN Notiz bzw. aus einem Auftrag im EIGENEN Gespräch — der Server liest beides selbst.
  // Derselbe Dienst ist der berechtigte Leseweg des eigenen Kalenders (AW-16, unten).
  const klaraAufgabeDienst = new KlaraAufgabeDienst({
    repo: services.klaraAufgaben,
    notizen: services.klaraNotizen,
    notizenRoh: services.klaraNotizenRoh ?? services.klaraNotizen,
    antwortAusgabe: gespraechAusgabe,
    gespraeche: services.klaraGespraeche,
  });
  app.register(
    klaraAufgabeRoutes(
      {
        dienst: klaraAufgabeDienst,
        schreibfreigabe: (request) => {
          const token = tokenFromRequest(request);
          return token ? dNormSchreibfreigaben.get(hashTokenAtRest(token)) : undefined;
        },
        audit: services.audit,
      },
      guards,
    ),
  );
  // produkt:20261010:klara-eigener-kalender (AW-16): der eigene Kalender ohne externen Dienst.
  // Teamrechte aus dem HEUTIGEN Teamstand, der Text einer Wissensquelle nur unter der heutigen
  // Sichtbarkeit (`darfSehen`). Die Auftragsverknüpfung `task_id` liest die persönlichen Aufgaben
  // über `klaraAufgabeDienst.hole` (nur das eigene Konto; fremd und unbekannt = nicht sichtbar).
  // Klara 11 (S09): Ausführungsnachweis und vorhandener Kalender sind DIESELBE Erinnerungssteuerung
  // (`erinnerungsAusfuehrung`) und DIESELBE Kalenderanbindung (`vorhandenerKalenderAus`, ohne
  // Klaras eigene Projektionen) — gesetzte `services.kalenderAusfuehrung`/`vorhandenerKalender`
  // ersetzen sie.

  const fristenDienst = new KlaraFristenDienst({
    repo: services.klaraFristen,
    lies: (user, art, id) => fristenQuellen.lies(user, art, id),
  });
  app.register(klaraFristenRoutes({ dienst: fristenDienst, audit: services.audit }, guards));

  app.register(klaraNormereignisRoutes({ dienst: normereignisse, audit: services.audit }, guards));
  const fristenKalender = new FristenKalenderRepo(services.eigenerKalender, services.klaraFristen);
  const eigenerKalenderDienst = new EigenerKalenderDienst({
    repo: fristenKalender,
    persoenlicherLesestand: async (user) => {
      const stand = await fristenKalender.persoenlicherLesestand(user.id);
      return {
        eintraege: stand.eintraege,
        informationLesbar: async (anfragender, id) => {
          const f = stand.fristen.get(id);
          return (
            anfragender.id === user.id &&
            f !== undefined &&
            (await fristenDienst.lesbar(anfragender, f))
          );
        },
      };
    },
    informationLesbar: async (user, id) => {
      const f = (await services.klaraFristen.hole(user.id))?.fristen.find((f) => f.id === id);
      return f !== undefined && (await fristenDienst.lesbar(user, f));
    },
    teams: services.teams,
    quelleLesbar: async (user, koId) => {
      const ko = await services.ko.get(koId);
      return ko !== undefined && darfSehen(user, ko);
    },
    aufgaben: services.kalenderAufgaben ?? aufgabenNachweisAus(klaraAufgabeDienst),
    ...(services.kalenderAusfuehrung === null
      ? {}
      : {
          ausfuehrung:
            services.kalenderAusfuehrung ??
            erinnerungsAusfuehrung(services.klaraErinnerungen, erinnerungDienst),
        }),
    vorhandenerKalender:
      services.vorhandenerKalender ?? vorhandenerKalenderAus(kalenderAnbindungDienst),
  });
  app.register(
    eigenerKalenderRoutes(
      {
        dienst: eigenerKalenderDienst,
        audit: services.audit,
      },
      guards,
    ),
  );
  // produkt:20261008:klara-kalender (Klara 11, AW-17): die eigene Kalenderanbindung — DIESELBE
  // Instanz, an die die Erinnerungssteuerung angeschlossen ist (oben). S09: ein Eintrag des eigenen
  // Kalenders wird mit SEINER Auftrags- und Ereigniskennung eingetragen (`eigenerTerminAus`).
  app.register(
    klaraKalenderRoutes(
      {
        dienst: kalenderAnbindungDienst,
        audit: services.audit,
        eigenerTermin: eigenerTerminAus(eigenerKalenderDienst),
      },
      guards,
    ),
  );
  // produkt:20261007:klara-erinnerungen-kalender (Klara 10): die eigenen Erinnerungen. Der Bezug
  // (Notiz, Aufgabe, Gesprächsnachricht) kommt aus der EIGENEN Ablage — der Server liest ihn selbst.
  app.register(
    klaraErinnerungRoutes(
      {
        dienst: erinnerungDienst,
        audit: services.audit,
        letzterLauf: () => erinnerungSteuerung.letzterBericht(),
        taktSekunden: () =>
          erinnerungTaktMs === null ? null : Math.round(erinnerungTaktMs / 1000),
        personen: services.auth,
      },
      guards,
    ),
  );
  // produkt:20261010:assistenz-name-avatar: das eigene Assistenzprofil — nur das Konto der Sitzung.
  app.register(
    assistenzProfilRoutes(
      {
        dienst: new AssistenzProfilDienst({
          repo: services.assistenzProfile,
          istEigenerWordRueckruf: async (kontoId, id) =>
            (await services.klaraAufgaben.hole(kontoId, id))?.weg === "word_rueckruf",
        }),
        // produkt:20261008:klara-eigeninitiative: der Unterstützungsmodus liegt im selben Profil.
        eigeninitiative: new EigeninitiativeDienst({ repo: services.assistenzProfile }),
        // produkt:20261012:klara-setup-shortcuts-umsetzung: die Klara-Kürzel im selben Profil.
        tastenkuerzel: new TastenkuerzelDienst({ repo: services.assistenzProfile }),
        // produkt:20261012:klara-ocr-fundstellen-korrekturen: berichtigter Bildtext im selben Profil.
        bildKorrekturen: new BildKorrekturDienst({ repo: services.assistenzProfile }),
        audit: services.audit,
      },
      guards,
    ),
  );
  // produkt:20261011:assistenz-skills-werkzeuge (BPA-11): Fähigkeiten der eigenen Assistenz. Jede
  // Entscheidung kommt frisch aus dem Dienst, der sie schon trifft — KI-Abschaltung und Freigaben
  // aus dem Reasoner, die Stufe der externen Wissensabfrage, Konto- und Kontextrechte über
  // `darfSehen`; die Aufträge liegen im Assistenzprofil. Nichts davon hat hier eine zweite Regel.
  const faehigkeitenWissen = {
    get: (id: string) => services.ko.get(id),
  };
  const faehigkeitenLesbareSpaces = async (nutzerId: string) =>
    lesbareSpaces(await services.spaces.aktuelle(), nutzerId);
  // produkt:20261013:produktbudget-anwender-admin: die Produktbudgets sind das Kostenbuch der
  // Fähigkeiten (G18) — ein Stand, ein Deckel, gelesen und geschrieben über dieselbe Ablage.
  const produktbudget = new Produktbudget({
    repo: services.produktbudget,
    mandant: FAEHIGKEITEN_MANDANT,
  });
  const faehigkeiten = baueFaehigkeiten({
    reasoner: services.reasoner,
    externeWissensabfrage: services.externalKnowledge,
    externeSuche: services.externalSearch,
    profile: services.assistenzProfile,
    konten: () => services.auth.listUsers(),
    wissen: faehigkeitenWissen,
    lesbareSpaces: faehigkeitenLesbareSpaces,
    kostenbuch: produktbudget.kostenbuch(),
  });
  app.register(
    produktbudgetRoutes(
      {
        dienst: produktbudget,
        audit: services.audit,
        kontoBekannt: async (konto) =>
          (await services.auth.listUsers()).some((u) => u.id === konto),
      },
      guards,
    ),
  );
  services.faehigkeiten = faehigkeiten.ausfuehrung;
  app.register(
    assistenzFaehigkeitenRoutes(
      {
        ausfuehrung: faehigkeiten.ausfuehrung,
        vormerkungen: faehigkeiten.vormerkungen,
        kontext: (user, kennungen) => ladeKontext({ wissen: faehigkeitenWissen }, user, kennungen),
        audit: services.audit,
        mandant: FAEHIGKEITEN_MANDANT,
        hintergrund: () => {
          void faehigkeiten.ausfuehrung.arbeiteWarteschlangeAb().catch(() => undefined);
        },
      },
      guards,
    ),
  );
  // produkt:20261010:klara-office-mac-maskottchen: der Kontextkanal zwischen dem Word-Fenster und
  // der Begleitapp — je Konto, nur im Arbeitsspeicher dieses Prozesses (`klara-begleiter.ts`).
  // BPA-01 AC10 (nacharbeit-19): gezielt aus dem Host-Kandidaten ff96149e übernommen.
  app.register(klaraBegleiterRoutes({ kanal: new BegleiterKanal() }, guards));
  // produkt:20261011:assistenz-programmadapter: was Klara in welchem Programm kann — Name und Avatar
  // aus DEMSELBEN Assistenzprofil, Dateiaufnahme in DIESELBE Objektablage, keine zweite Anmeldung
  // oder Ablage je Programm. Das Siegel der Hostbindungen lebt je Instanz im Arbeitsspeicher.
  // BPA-01 AC10 (nacharbeit-19): gezielt aus dem BPA-04-Kandidaten 345b4467 übernommen.
  app.register(
    programmadapterRoutes(
      {
        assistenzProfil: new AssistenzProfilDienst({ repo: services.assistenzProfile }),
        objekte: services.objects,
        audit: services.audit,
        siegel: programmSiegel,
      },
      guards,
    ),
  );
  const funktionenDienst = new FunktionenDienst({
    repo: new RoutinenFunktionenRepo(services.vormachenRoutinen),
    gespraeche: services.klaraGespraeche,
  });
  app.register(
    persoenlicheFunktionenRoutes(
      { dienst: funktionenDienst, kos: services.ko, audit: services.audit },
      guards,
    ),
  );
  // produkt:20261011:peter-p06: Vormachen und persönliche Routine — nur das Konto der Sitzung.
  // Lernsitzungen mit Rohdaten flüchtig im Dienst, bestätigte Routinen dauerhaft
  // (`services.vormachenRoutinen`); eine Firmenübergabe nutzt den vorhandenen Entwurfsweg.
  const vormachen = new VormachenDienst({
    routinen: services.vormachenRoutinen,
    loeschmarkierungen: opts.loeschmarkierungen,
  });
  // Mitschreiben an den VORHANDENEN Arbeitswegen (`vormachen-arbeitswege.ts`): nur bei einer
  // erfolgreichen Antwort und nur, wenn irgendwo eine Lernsitzung offen ist — ohne sie wird nicht
  // einmal die Anmeldung aufgelöst. Ob DIESE Person lernt, Host/Vorgang gewählt hat und der
  // Lernzustand in genau diesem Client sichtbar ist (`clientSchluessel` aus dem Anmeldetoken),
  // entscheidet der Dienst. Ein Fehler hier ändert die Antwort des Arbeitswegs nicht.
  //
  // JE ANFRAGE GENAU EINE BEOBACHTUNG (Prüflauf zu a14c7163: als in `onSend` mitgeschrieben wurde,
  // stand jeder Arbeitsweg doppelt in der Lernnotiz — `onSend` kann für dieselbe Antwort mehr als
  // einmal laufen). Deshalb zwei Stufen: `onSend` MERKT sich nur den gesendeten Rumpf (für die
  // Kennung eines NEUEN Entwurfs, Zielbezug „Entwurf aus Schritt n") und gibt ihn unverändert
  // weiter; mitgeschrieben wird in `onResponse`, das je Anfrage einmal läuft — zusätzlich gegen
  // Wiederholung gesperrt. Beide Merker hängen an der rohen Anfrage und verschwinden mit ihr.
  const gesendeterRumpf = new WeakMap<object, unknown>();
  const schonBeobachtet = new WeakSet<object>();
  // Synchron mit `done` wie jeder onSend-Hook der App (`sync-onsend-hooks.test.ts`,
  // `tests/app/mega71-onsend-synchron.test.ts`): kein Warten, nur der Merker, Rumpf unverändert.
  app.addHook("onSend", (request, reply, payload, done) => {
    if (vormachen.hatOffeneSitzungen() && reply.statusCode >= 200 && reply.statusCode < 300) {
      gesendeterRumpf.set(request.raw, payload);
    }
    done(null, payload);
  });
  app.addHook("onResponse", async (request, reply) => {
    if (!vormachen.hatOffeneSitzungen() || reply.statusCode < 200 || reply.statusCode >= 300) {
      return;
    }
    if (schonBeobachtet.has(request.raw)) {
      return;
    }
    schonBeobachtet.add(request.raw);
    try {
      const beobachtung = arbeitswegBeobachtung({
        methode: request.method,
        route: request.routeOptions.url,
        kopf: request.headers,
        rumpf: request.body,
        parameter: request.params,
        antwort: gesendeterRumpf.get(request.raw),
      });
      if (beobachtung) {
        const token = tokenFromRequest(request);
        const person = token ? await services.auth.authenticate(token) : undefined;
        if (person) {
          vormachen.beobachteArbeitsweg(person.id, beobachtung, clientSchluessel(token));
        }
      }
    } catch {
      // Nicht mitgeschrieben — der Arbeitsweg selbst ist davon unberührt.
    }
  });
  app.register(
    vormachenRoutes(
      {
        dienst: vormachen,
        audit: services.audit,
        entwuerfe: services.capture,
      },
      guards,
    ),
  );
  // produkt:20261011:assistenz-lernen-hostfortsetzung (BPA-06): der LAUF einer in P06 bestätigten
  // Routine — geprüft mit `planeLauf`, ausgeführt als gebundener Auftrag des Aktionskerns (Klara 05)
  // im eigenen Gespräch. Dieselben Dienste wie oben; kein zweiter Speicher oder Ausführungsweg.
  routinenPruefung = (kontoId, herkunft) =>
    herkunft.art === "routine"
      ? routineSperre(vormachen, kontoId, herkunft)
      : Promise.resolve("D-Aufträge brauchen ihren tatsächlichen aktuellen D-Laufnachweis.");
  // BPA-06 AC04/AC05 (Nacharbeit 33): ein fälliger Auftrag wird über DENSELBEN Aktionskern
  // ausgeführt wie von Hand — `KlaraAusfuehrung` mit der Prüfung vor der Wirkung (`vorWirkung`:
  // Pause, Löschung, Fassung) und den vorhandenen Türen der Anwendung. Weil hinter einem Takt kein
  // Browser steht, trägt der Lauf eine KURZLEBIGE LAUFSITZUNG der Person: in derselben Ablage wie
  // jede Anmeldung, nur als Hash gespeichert, nie ausgegeben, auf zwei Minuten befristet und nach
  // dem Lauf sofort gelöscht. Jede Tür prüft sie wie jede Sitzung (`authenticate`: Freigabe,
  // Befristung, Rolle JETZT) — kein Umweg an den Wächtern vorbei, kein zusätzliches Recht.
  const routinenAusfuehrung = new KlaraAusfuehrung(klaraGespraechDienst, vorWirkung);
  const mitLaufsitzung: KlaraLaufsitzung = async (kontoId, arbeit) => {
    const ablage = services.sitzungsablage;
    if (!ablage)
      throw new KlaraGespraechFehler(409, "herkunft_gesperrt", "Die normale Laufsitzung fehlt.");
    const token = randomBytes(32).toString("hex");
    const schluessel = hashTokenAtRest(token);
    try {
      await ablage.create({ token: schluessel, userId: kontoId, expiresAt: Date.now() + 120_000 });
      const rufe: KlaraRufe = async (methode, url, rumpf) => {
        const r = await app.inject({
          method: methode,
          url,
          headers: { authorization: `Bearer ${token}` },
          ...(rumpf === undefined ? {} : { payload: rumpf as Record<string, unknown> }),
        });
        let daten: unknown = null;
        try {
          daten = r.body ? JSON.parse(r.body) : null;
        } catch {
          daten = null;
        }
        return { status: r.statusCode, daten };
      };
      return await arbeit(rufe, (freigabe) => dNormSchreibfreigaben.set(schluessel, freigabe));
    } finally {
      dNormSchreibfreigaben.delete(schluessel);
      await ablage.delete(schluessel);
    }
  };
  dNormAnschluss.port = dNormAuftragsPort({
    gespraeche: klaraGespraechDienst,
    mitSitzung: mitLaufsitzung,
  });
  opts.dNormAuftragsPort?.(dNormAnschluss.port);
  const fuehreRoutinenauftragAus: RoutinenAusfuehren = async (a) => {
    if (!services.sitzungsablage)
      return { stand: "nicht_ausgefuehrt", fehlerCode: "ohne_laufsitzung", entwurf: null };
    return mitLaufsitzung(a.kontoId, async (rufe) => {
      const auftrag = await klaraGespraechDienst.auftrag(a.kontoId, a.gespraech, a.auftragId);
      const r = await routinenAusfuehrung.fuehreAus(
        a.kontoId,
        a.gespraech,
        a.auftragId,
        a.schluessel,
        { nr: 1, auftragFassung: auftrag.fassung },
        rufe,
        { wiederholeVoruebergehend: true },
      );
      const id = r.schritt.ergebnis?.id;
      const gelesen = id ? await rufe("GET", `/api/drafts/${encodeURIComponent(id)}`) : null;
      const entwurf =
        gelesen?.status === 200 ? (gelesen.daten as RoutinenAusfuehrung["entwurf"]) : null;
      return { stand: r.schritt.stand, fehlerCode: r.schritt.fehlerCode ?? null, entwurf };
    });
  };
  // BPA-06 AC05: fällige Zeitplanläufe — dieselben Dienste, derselbe Laufweg; die Rolle wird bei
  // jedem Termin JETZT gelesen (gesperrt, abgelaufen oder gelöscht: kein Lauf).
  const routinenZeitsteuerung = new RoutinenZeitsteuerung({
    beschaffung: (r, jetzt) =>
      beschaffungsTermin(r, jetzt, funktionenDienst, async () => {
        const u = await services.auth.kontoLesen(r.kontoId);
        if (!u?.approved || (u.accessExpiresAt && Date.parse(u.accessExpiresAt) <= jetzt))
          return null;
        return {
          rolle: u.role,
          quelleLesen: quellenLeser(services.ko, sichtbarkeitsfilterFuer(u)),
        };
      }),
    fuehreAus: fuehreRoutinenauftragAus,
    vormachen,
    klara: klaraGespraechDienst,
    audit: services.audit,
    konto: async (id) => {
      const u = await services.auth.kontoLesen(id);
      const ablauf = u?.accessExpiresAt ? Date.parse(u.accessExpiresAt) : Number.NaN;
      return u?.approved && !(ablauf <= Date.now()) ? { role: u.role } : undefined;
    },
  });
  gelernteFunktionen.lauf = (jetzt) => routinenZeitsteuerung.lauf(jetzt);
  opts.routinenZeitsteuerung?.(gelernteFunktionen.lauf);
  // Die Routen des Laufs — nach der Zeitsteuerung, weil Word-Läufe (Nacharbeit 41) deren Laufweg
  // nehmen, und mit DEMSELBEN Siegel wie der Programmadapter (BPA-04): eine unter
  // `/api/klara/programme/verbinden` ausgestellte Bindung gilt auch hier.
  app.register(
    assistenzLernenRoutes(
      {
        vormachen,
        klara: klaraGespraechDienst,
        audit: services.audit,
        siegel: programmSiegel,
        zeitsteuerung: routinenZeitsteuerung,
      },
      guards,
    ),
  );
  // produkt:20261009:admin-audit-verstaendlich: derselbe Sichtbarkeitszugang wie die Nebenwege —
  // Titel, Rücklinks und Inhaltsfelder im Protokoll nur für Objekte, die der Betrachter öffnen darf.
  // aufnahme:20260922:gesamt-leserechte (Nacharbeit 14/15, 20): dazu das Protokoll nach dem
  // Leserecht des Lesers — gegen die Sichtbarkeitsfakten des Bestands samt Papierkorb, die Spaces
  // und die Objektzuordnung der Befunde (Gelöschtes rekonstruiert die Route aus der Kette selbst).
  app.register(
    auditRoutes(services.audit, guards, [services.conflicts, services.overlaps], koSichtbarkeit, {
      sichtbarkeitsfaktenAller: () => services.ko.sichtbarkeitsfaktenAller(),
      spaceKennungen: async () => (await services.spaces.aktuelle()).map((s) => s.id),
      befundZuordnungen: async () => [
        ...(await services.conflicts.koZuordnungen()),
        ...(await services.overlaps.koZuordnungen()),
      ],
      weitereZiele: async () => (await services.teams.aktuelle()).map((t) => t.id),
      // Nacharbeit 28 (Ben): die vollständige Kette nur mit ausdrücklich erteilter Ketteneinsicht —
      // vom Betrieb je Konto vergeben, bei jedem Abruf frisch gelesen (Entzug wirkt sofort).
      ketteneinsicht: async (kontoId) => {
        if (!ketteneinsichtKonten(process.env.KLARWERK_AUDIT_KETTENEINSICHT).has(kontoId))
          return false;
        // A raw chain also carries the proof for confidential articles. Its separate
        // operational grant never overrides the owner's product-access decision.
        const installation = await services.produktwissen.stand();
        return (
          !installation || installation.owner === kontoId || installation.leser.includes(kontoId)
        );
      },
    }),
  );
  // JOB 2692 D1: der KA4-Riegel gilt auch auf /api/reasoner und /describe — DIESELBE Instanz des
  // Ausführungstors wie bei askRoutes oben, kein zweiter Dienst. `capture` kommt aus `services`
  // (Entwurfs-Backstop: die gespeicherte Stufe eines Entwurfs hebt, senkt nie).
  // REF-04 (K1): auch `task: "ask"` ist ein wissensbezogener Antwortweg — DERSELBE Prüfdienst wie
  // an Fragekonsole und Klara, keine zweite Instanz.
  app.register(
    reasonerRoutes({ ...services, ka4: klaraSessions, referenz: antwortDeps.referenz }, guards),
  );
  // Klara Stufe 2 (Pedi 05.07.): KI-gestuetzte Hilfe-Antwort aus Hilfe-Schnipseln (help-routes).
  app.register(helpRoutes({ reasoner: services.reasoner }, guards));
  // R-1064: der vom Betreiber festgelegte Supportweg dieser Installation (optional, kein
  // Pflichtwert für den Start). Gelesen EINMAL hier beim Aufbau; Zustände und Prüfung in
  // support-routes.ts.
  app.register(supportRoutes({ kontakt: supportKontaktAusUmgebung(process.env) }, guards));
  // AUFTRAG-mega74 BLOCK C (G2): der Anhang-Lesepfad erfährt hier — und nur hier —, welche
  // Wissensobjekte einen Anhang tragen. `services/object-store` darf das nicht selbst wissen
  // (Modulgrenze des Objektspeichers); die Kompositionswurzel reicht den Zugang.
  //
  // AUFTRAG-mega76 BLOCK B: dazu kommen die drei Herkünfte, die bis mega76 durchfielen —
  // Versions-Schnappschüsse, Belegketten und Entwürfe. Dieselbe Aufzählung wie im Waisenlauf
  // (`datenintegritaet.ts`), dort gegen Datenverlust, hier gegen Auskunft.
  //
  // JOB 2021 (G8): EINE Aufzählung für BEIDE Wege in den Objektspeicher. `POST /api/media/analyze`
  // liest über media/src/service.ts:92 denselben Bestand wie `GET /api/objects/:id` — es bekommt
  // deshalb dieselben Herkünfte, nicht eine zweite, die auseinanderlaufen kann.
  const anhangQuellen: AnhangQuellen = {
    // JOB 2706 D1 (Review R2-30): mit Traegersuche an der Datenquelle liest der Bildabruf nur noch
    // die Objekte, die den Anhang nennen koennten — getrimmt um den Papierkorb, ZEICHENGLEICH wie
    // `KoService.list` es tut (`!k.deletedAt`). Ohne sie (Anwendungsspeicher) der bisherige Weg.
    kos: async (objectId) =>
      services.anhangTraeger
        ? (await services.anhangTraeger(objectId)).filter((k) => !k.deletedAt)
        : services.ko.list(),
    // Mehrere Kennungen auf einmal (Kandidaten-Speicher der Abrufstelle). Ohne Datenquellen-Suche
    // liefert der Anwendungsspeicher den ganzen Bestand — der Vertrag „Obermenge fuer jede
    // Kennung" ist damit trivial erfuellt, und nichts laeuft anders als bisher.
    kosFuer: async (objectIds) =>
      services.anhangTraegerFuer
        ? (await services.anhangTraegerFuer(objectIds)).filter((k) => !k.deletedAt)
        : services.ko.list(),
    // Ein Traeger FRISCH — `KoService.get` liefert fuer den Papierkorb `undefined`, zeichengleich
    // mit dem Trim in `list`.
    ko: (koId) => services.ko.get(koId),
    // BPA-17 (G05): die Quelle IM PAPIERKORB, nur für private Folgeprodukte — eine gewöhnliche
    // Löschung hebt die berechtigt erzeugte Kopie nicht auf; Rechte gelten an ihren Fakten weiter.
    papierkorb: (koId) => services.ko.papierkorbFassungVon(koId),
    // Der Schreibstand aus der ABLAGE (Pg: Zeile `ko_schreibstand`; Speicher: geteiltes Objekt des
    // Bestands) — der Kandidaten-Speicher verwirft damit jeden Eintrag, sobald irgendwo, auch in
    // einem anderen Prozess, ein Traeger entstanden oder verschwunden sein kann. Ohne diese Quelle
    // arbeitet der Speicher nicht.
    ...(services.anhangStand ? { stand: services.anhangStand } : {}),
    // AUFTRAG-mega78 BLOCK A: die Fassung reist MIT IHREM URHEBER. `v.author` ist die Person,
    // die diese Fassung geschrieben hat (serverseitig aus der Anmeldung) — `v.snapshot.author`
    // wäre der über Revisionen unveränderte Autor des Wissensobjekts und damit kein Nachweis.
    versionen: async (koId) =>
      (await services.ko.versionsOf(koId)).map((v) => ({ author: v.author, stand: v.snapshot })),
    // `EvidenceRecord.createdBy` reist mit — der Urheber-Nachweis der Belegkette.
    belege: (koId) => services.ko.evidenceOf(koId),
    entwuerfe: async () =>
      (await services.capture.listDrafts()).map((draft) => ({
        id: draft.id,
        originalAuthor: draft.originalAuthor,
        lastEditor: draft.lastEditor,
        // Pool-Auftrag (R-2099): ein bewusst geteilter Entwurf öffnet seine Anhänge für die
        // Schreibberechtigten — über dieselbe Regel wie die Entwurfsrouten (`entwurfSichtbarFuer`).
        // Ein Entwurf im Papierkorb ist für den Pool nicht vorhanden (die Entwurfsrouten zeigen
        // ihn dort auch nicht); er bleibt dann nur für seinen Autor sichtbar.
        imPool: draft.imPool === true && !("deletedAt" in draft),
        bodyHtml: draft.payload.bodyHtml,
        objectIds: [
          ...(draft.payload.pendingSources ?? []).map((src) => src.objectId),
          ...(draft.payload.anchorDocuments ?? []).map((doc) => doc.objectId),
        ],
      })),
  };
  app.register(
    objectRoutes(services.objects, guards, anhangQuellen, {
      datenUmgebung: (user) =>
        datenUmgebung(
          {
            ko: services.ko,
            objekte: services.objects,
            ablage: services.datenpunkte,
            konten: () => services.auth.listUsers(),
          },
          user,
        ),
    }),
  );
  app.register(mediaRoutes(services.media, guards, services.objects, anhangQuellen));
  // BPA-16: Gesprächsaussagen mit Folien verbinden. Präsentationen und Mitschriften kommen aus
  // DEMSELBEN Objektspeicher und werden mit DENSELBEN Herkünften beurteilt wie `/api/objects/:id`.
  app.register(
    meetingDokumentbezugRoutes(
      { ablage: services.meetingBezuege, objects: services.objects, quellen: anhangQuellen },
      guards,
    ),
  );
  // aufnahme:20260922:gesamt-leserechte: der SCORM-Export liest Bilder aus DEMSELBEN Speicher und
  // bekommt deshalb dieselben Herkünfte für die Anhangsregel — keine zweite Aufzählung.
  app.register(
    lmsExportRoutes(services.lmsExport, services.audit, guards, services.objects, anhangQuellen),
  );
  // R-1034 / FR-I18N-02: die Oberflächentexte — öffentlich lesbar (die Anmeldemaske braucht sie vor
  // jeder Sitzung), gepflegt ausschließlich mit `users.manage`.
  app.register(
    i18nRoutes(
      { i18n: services.i18n, uebersetzungen: services.uebersetzungen, audit: services.audit },
      guards,
    ),
  );
  // AUFTRAG-mega46 Block F: die EINE Auskunft „welche Schalter stehen" — Ja/Nein je Schalter, sonst
  // nichts. Sie ist selbst NICHT geschaltet: Eine Auskunft, die man erst freischalten muss, könnte
  // die Oberfläche nie fragen. Angemeldete Nutzung genügt (Begründung in features-routes.ts).
  app.register(featuresRoutes(guards));
  app.register(produktwissenRoutes(services, guards));
  // R-0570 / Entscheidung zu Frage 14: die anonyme Vorführung — erfundene Inhalte, ohne Anmeldung,
  // ohne jeden Zugriff auf den Wissensspeicher. Immer registriert; der Schalter entscheidet über den
  // Inhalt (Vorgabe aus → 404), Begründung im Kopf von vorfuehrung-routes.ts.
  app.register(vorfuehrungRoutes());
  // JOB 3510: die EINE Auskunft über das Erscheinungsbild dieser Instanz — und der Adminweg, der es
  // umschaltet. Sie ist wie die Schalterauskunft darüber SELBST nicht geschaltet: Eine Marke, die
  // man erst freischalten müsste, ließe die Vorführinstanz beim ersten Laden ungefärbt. Die
  // Begründung, warum das nicht in `/api/features` gehört, steht im Kopf von branding-routes.ts.
  app.register(
    brandingRoutes({ branding: services.brandingSettings, audit: services.audit }, guards),
  );
  // ADMIN-15: Unternehmensprofil und interne Richtlinien. Getrennt von der festen Markenwahl oben
  // (die bleibt, wie sie ist) und von den Rechtsseiten der Web-App. Die betroffenen Konten kommen
  // aus der vorhandenen Kontenliste.
  app.register(
    unternehmenRoutes(
      {
        dienst: new UnternehmenDienst({
          repo: services.unternehmen,
          konten: () => services.auth.listUsers(),
        }),
        audit: services.audit,
      },
      guards,
    ),
  );
  // Firmenwörterbuch: Pflege (`ko.validate`), Nachschlagen und der deterministische Abgleich
  // (`ko.read`). Nicht geschaltet: ohne Einträge liefert der Abgleich schlicht keine Hinweise.
  app.register(begriffeRoutes({ begriffe: services.begriffe, audit: services.audit }, guards));
  // Betroffenenrechte (R-0583, R-0661, R-0663, R-0667, R-1645): Selbstauskunft und Datenmitnahme,
  // Löschantrag mit Frist, Auskunft durch die Verwaltung und das Verarbeitungsverzeichnis aus dem
  // Dateninventar. Nicht geschaltet: ein Betroffenenrecht darf kein abschaltbares Modul sein.
  app.register(
    datenschutzRoutes(
      {
        quellen: {
          auth: services.auth,
          ko: services.ko,
          capture: services.capture,
          ask: services.ask,
          answerSnapshots: services.answerSnapshots,
          validation: services.validation,
          audit: services.audit,
          objects: services.objects,
          kenntnisnahmen: services.kenntnisnahmen,
          lifecycle: services.lifecycle,
          management: services.management,
          loeschantraege: services.loeschantraege,
          modelRuns: services.modelRuns,
          klara: services.klaraSessions,
          // R-0663/R-1645: die Nachfolge bei Befristung, in der die Person vorkommt.
          nachfolge: services.verantwortungNachfolge,
          // Verständnisfragen: die eigenen Versuche samt Ergebnis.
          verstaendnisfragen: services.verstaendnisfragen,
        },
        loeschantraege: services.loeschantraege,
        auth: services.auth,
        audit: services.audit,
        // Die Empfängerangaben des Verzeichnisses kommen aus dem, was JETZT wirklich verdrahtet und
        // zugeordnet ist — nicht aus einer Konfigurationsbehauptung.
        betriebslage: () => {
          const ki = services.reasoner.configStatus();
          const zuordnung = [
            ...Object.values(ki.effectiveAnbieter),
            ...(ki.effectiveAnbieterGlobal ? [ki.effectiveAnbieterGlobal] : []),
          ];
          return {
            modellAnbieter: [
              ...new Set(zuordnung.filter((a) => a !== "local" && a !== "deterministic")),
            ].sort(),
            lokalesModell: zuordnung.includes("local"),
            externeSuche: services.externalSearch !== undefined,
            mailVersand: !(services.mailer instanceof ConsoleMailer),
            aufbewahrung: aufbewahrungsangabenAusEnv(process.env),
          };
        },
        jetzt: services.datenschutzUhr,
      },
      guards,
    ),
  );
  // R-1646 · Ausgangsprüfung: nur mit `KLARWERK_AUSGANGSPRUEFUNG=an`. Dann hält der Chokepoint
  // jeden Aufruf, der das Haus verlassen kann, bis ein Controller den anonymisierten Text freigibt.
  // Als Person ersetzt werden die Namen der Konten dieser Installation — bei jedem Aufruf frisch
  // gelesen, damit ein neues Konto sofort mitzählt. Ohne Schalter bleibt der globale Prüfer
  // unberührt; die Route meldet dann `aktiv: false`.
  const ausgangsEinstellung = ausgangspruefungAusEnv(process.env);
  const ausgangspruefung = ausgangsEinstellung
    ? new Ausgangspruefung({
        ...ausgangsEinstellung,
        namenQuelle: async () => (await services.auth.listUsers()).map((u) => u.name),
      })
    : null;
  if (ausgangspruefung) {
    setzeAusgangspruefung(ausgangspruefung);
  }
  app.register(
    ausgangspruefungRoutes({ pruefung: ausgangspruefung, audit: services.audit }, guards),
  );
  // produkt:20261007:templates-default: Vorlagen, persönlicher Standard, Space-Vorgaben, Nutzung,
  // Begriffspflege (ADMIN-08).
  app.register(
    vorlagenRoutes(
      {
        ablage: services.vorlagen,
        spaces: services.spaces,
        ko: services.ko,
        auth: services.auth,
        audit: services.audit,
        einreichung: vorlagenPort,
      },
      guards,
    ),
  );
  // produkt:20261007:spaces: Arbeitsräume, Inhalte je Space und Ansicht, Rechtevorschau, Wechsel.
  app.register(
    spacesRoutes(
      {
        spaces: services.spaces,
        ko: services.ko,
        auth: services.auth,
        audit: services.audit,
        // produkt:20261009:admin-teams: Teams als bindbarer Mitgliedschaftsweg eines Space.
        teams: services.teams,
        // ADMIN-09: kommt ein Objekt in einen Space mit Freigaberegel, gilt deren Mindestzahl sofort.
        freigaberegelAnwenden: (koId, akteur) => freigaberegeln.anwenden(koId, akteur),
        // gesamt-leserechte (Nacharbeit 32, Entscheidung 25): das ausdrückliche Existenzrecht — vom
        // Betrieb je Konto (Kennung oder E-Mail) vergeben, bei jedem Abruf frisch gelesen (Entzug
        // wirkt sofort).
        existenzrecht: ({ id, email }) =>
          [...ketteneinsichtKonten(process.env.KLARWERK_EXISTENZRECHT)].some(
            (k) => k === id || k.toLowerCase() === email.toLowerCase(),
          ),
        // R-0571: wechselt ein Objekt den Space, folgen ihm die laut Verzeichnis Zuständigen —
        // neue werden zugewiesen und benachrichtigt, die des alten Space verlieren die offene
        // Verzeichnis-Zuweisung.
        ...(pruefzustaendigkeit.size > 0
          ? {
              pruefzustaendigkeit: {
                // Unvollständig (Benachrichtigung nicht verschickt): die Zuweisung steht, die
                // Benachrichtigung holt der wiederholte Gesamtabgleich nach.
                abgleichen: async (koId: string, akteur: string) => {
                  const ergebnis = await zustaendigkeitAbgleichen(koId, akteur);
                  if (ergebnis?.unvollstaendig) {
                    abgleichWiederholen();
                  }
                  return ergebnis?.soll;
                },
              },
            }
          : {}),
      },
      guards,
    ),
  );
  // ADMIN-09 (produkt:20261009:admin-freigaberegeln): Freigaberegel je Space lesen, mit
  // Wirkungsvorschau ändern, Fristlauf mit Vertretung.
  app.register(
    freigaberegelnRoutes(
      { dienst: freigaberegeln, auth: services.auth, teams: services.teams },
      guards,
    ),
  );
  app.register(teamassistentenRoutes(services.teamassistenten, guards, klaraSessions));
  app.register(teamworkflowRoutes(services.teamworkflows, guards));
  app.register(workflowLaufRoutes(services.workflowLaeufe, services.workflowWissen, guards));
  // produkt:20261009:admin-teams: Teams anlegen, bearbeiten, Mitglieder mit Wirkungsvorschau,
  // archivieren — für die Kontoverwaltung (`users.manage`).
  app.register(
    teamsRoutes(
      {
        teams: services.teams,
        spaces: services.spaces,
        auth: services.auth,
        audit: services.audit,
      },
      guards,
    ),
  );
  // produkt:20261007:ownership-uebergabe: Hauptverantwortung einzeln und gesammelt übergeben,
  // Vorschau, Teilfehler mit Wiederaufnahme, Deaktivierung ohne Restbestand.
  app.register(
    verantwortungRoutes(
      {
        ko: services.ko,
        auth: services.auth,
        spaces: services.spaces,
        nachfolge: services.verantwortungNachfolge,
        audit: services.audit,
        // ADMIN-04: die Zahlen der Kontenliste aus derselben Erhebung wie die Wissensübergabe.
        offeneVorgaenge: (personen) => services.wissensuebergabe.offeneVorgaenge(personen),
        // ADMIN-05: der gemeinsame Übergabeablauf überträgt offene Vorgänge über dieselbe Instanz.
        vorgaengeWeg: services.wissensuebergabe,
      },
      guards,
    ),
  );
  // produkt:20261007:interner-chat: Direkt-, Gruppen-, Space- und Artikelgespräche. Rechte aus Space
  // und Artikel (`darfSehen`); die Wissensübernahme legt über den bestehenden Entwurfsweg an.
  app.register(
    chatRoutes(
      {
        chat: services.chat,
        ko: services.ko,
        auth: services.auth,
        spaces: services.spaces,
        entwuerfe: services.capture,
        audit: services.audit,
      },
      guards,
    ),
  );
  // produkt:20261007:artikel-gemeinsam: der gemeinsame Entwurf eines Artikels, erreichbar aus dem
  // Artikelgespräch. Rechte wie `revise` (`ko.create` + `darfSehen`); die Übernahme läuft über den
  // bestehenden Schreibweg `PUT /api/kos/:id`, nicht über diese Routen.
  app.register(
    gemeinsamRoutes(
      {
        entwuerfe: new GemeinsamerEntwurfDienst(services.gemeinsameEntwuerfe),
        kos: services.ko,
        nutzerName: async (nutzerId) =>
          (await services.auth.listUsers()).find((u) => u.id === nutzerId)?.name,
        audit: services.audit,
      },
      guards,
    ),
  );
  // AUFTRAG-mega67 Block C/D: der ZUGANGS-ZUSTAND des Confluence-Imports, rein lesend. BEWUSST
  // ausserhalb des `confluenceImport`-Schalters registriert (anders als die Import-Routen unten):
  // eine Auskunft, die selbst hinter dem Schalter laege, koennte den Zustand „ausgeschaltet" nicht
  // melden — und genau der ist einer der vier Zustaende aus Block D.
  // JOB-924 D6: Die Route bekommt den Dienst, nicht die Ablage. Die Ablage geht AUSSCHLIESSLICH
  // hier hinein — das ist die einzige Stelle, an der beide zusammenkommen.
  // R-0134 / R-1005: derselbe Dienst trägt jetzt auch den Betreiberschalter (Auskunft UND Umlegen,
  // mit Prüfprotokoll) — die Route kennt weiterhin nur ihn.
  app.register(
    importAccessRoutes(
      guards,
      new ImportAccessService({
        importRuns: services.importRuns,
        betreiberSchalter: services.confluenceImportSchalter,
        audit: services.audit,
      }),
    ),
  );
  // SCRUM-181: Demo-Seed; Pedi 05.07.: Werksreset. produkt:20261010:poc-wiederherstellung-export: der
  // Sicherungsumfang unter „System → Sicherung" ist an diese Fassung und ihre Migration gebunden.
  app.register(
    adminRoutes(
      services,
      guards,
      opts.factoryReset,
      {
        produkt: { version: buildVersion(), commit: buildCommit() },
        tabellenImDump: tabellenDerStufen(schemas).length,
      },
      new FirmenresetSso(opts.firmenresetOidc ?? createOidcProviderFromEnv()),
    ),
  );
  // SCRUM-510 WP2: Admin-Trigger für den Confluence-Space-Import — NUR bei aktivem Import-Flag registriert
  // (Flag OFF → Route existiert nicht). Echte Admin-Auth; alles landet nur als Review-Kandidat.
  // AUFTRAG-mega46 Block F: Die Prüfung stand hier als dritte Kopie derselben Regel und kommt jetzt
  // aus dem Schalter-Registry — dieselbe Quelle, aus der GET /api/features antwortet.
  if (schalterAn("confluenceImport")) {
    app.register(
      confluenceImportRoutes({
        library: services.library,
        koService: services.ko,
        guards,
        // IC-3: Reasoner für die optionale Prompt→Kriterien-Ableitung der Auswahl-Vorschau.
        reasoner: services.reasoner,
        // W2-A/148: der echte Lauf bekommt seine Identität VOR dem ersten Effekt.
        importRuns: services.importRuns,
        // R-0162: dieselbe Ablage, aus der der Leseweg unten den Abgleich liest.
        quellabgleich: services.quellabgleich,
        nachQuellwegfall: async (koId, sourceIds, actor) => {
          await quellenNeubewertung(services, koId, actor, "quelle_entfernt", sourceIds);
        },
        // R-0134 / R-1005: der Betreiberschalter, je Anfrage durchgesetzt.
        betreiberSchalter: services.confluenceImportSchalter,
      }),
    );
  }

  // W2-A/148: der Leseweg der Laufdomäne. Er ist QUELLNEUTRAL und steht deshalb hinter JEDEM
  // Importweg, der Läufe schreibt — nicht nur hinter Confluence. Bis R-0145 hing er allein am
  // Confluence-Schalter: eine Instanz nur mit SharePoint gab eine `importId` heraus, hinter der eine
  // 404 stand. Sind alle Importwege aus, gibt es keine Läufe und damit auch keinen Leseweg.
  // R-0170: der Jira-Import schreibt Läufe genauso und gehört deshalb in dieselbe Bedingung.
  // ADMIN-02 (Nacharbeit 3): die Importliste steht UNBEDINGT da — auch wenn alle Importwege aus
  // sind, ist „noch kein Lauf festgehalten" eine Auskunft und keine fehlende Route.
  app.register(
    importLaufListeRoutes({
      importRuns: services.importRuns,
      quellabgleich: services.quellabgleich,
      guards,
    }),
  );
  const importLaeufeLesbar =
    schalterAn("confluenceImport") || schalterAn("sharepointImport") || schalterAn("jiraImport");
  if (importLaeufeLesbar) {
    app.register(
      importRunRoutes({
        importRuns: services.importRuns,
        externalSources: services.externalSources,
        quellabgleich: services.quellabgleich,
        // R-0142 (Lauf 5): das Importergebnis je Wissensobjekt.
        koService: services.ko,
        // R-0142 (Lauf 5 R3, Bens B7): die offenen Lücken je Objekt.
        luecken: services.ask,
        // confluence-import-rechte (Nacharbeit 16): Quellrevisionen nur für Quellberechtigte —
        // dieselbe Grenze wie die Warteschlange.
        kandidaten: services.candidates,
        kandidatenRechte: services.library,
        guards,
      }),
    );
  }

  // JOB 4086: der SharePoint-/OneDrive-Import — Adapter #2 derselben Kompositionsstelle. Hinter
  // SEINEM eigenen Schalter, nicht hinter dem von Confluence: ein Betrieb kann die eine Quelle
  // haben und die andere nicht. Dieselbe Disziplin wie oben — Schalter aus, Route existiert nicht.
  if (schalterAn("sharepointImport")) {
    app.register(
      sharepointImportRoutes({
        library: services.library,
        guards,
        // Der Übernahmelauf bekommt seine Identität VOR dem ersten Effekt (KW-S4-26 §133) — und
        // erst dadurch kann die Zugangs-Auskunft „zuletzt erfolgreich importiert" belegen.
        importRuns: services.importRuns,
      }),
    );
  }

  // R-0170: der Jira-Import — Vorgänge und Epics eines Projekts als Kandidaten, die Projektrollen
  // als Leserechte am Herkunftsanker. Hinter SEINEM eigenen Schalter; Schalter aus, Route existiert
  // nicht. Dieselben Abhängigkeiten wie der SharePoint-Weg darüber.
  if (schalterAn("jiraImport")) {
    app.register(
      jiraImportRoutes({
        library: services.library,
        guards,
        importRuns: services.importRuns,
      }),
    );
  }

  // AUFTRAG-mega45 Block D (Epic SCRUM-545, Stufe 1): „Warum weiss Klarwerk das?" — die
  // Herkunftskette EINES Objekts, rein lesend. VORGABE AUS: ohne KLARWERK_PROVENANCE_ENABLED wird
  // die Route gar nicht erst registriert (dasselbe Muster wie der Confluence-Import darüber), und
  // die Oberfläche rendert den Knopf ebenfalls nicht. „Wieder verstecken" ist damit ein Schalter,
  // kein Rückbau.
  if (provenanceEnabled()) {
    app.register(
      provenanceRoutes(
        { ko: services.ko, conflicts: services.conflicts, modelRuns: services.modelRuns },
        guards,
      ),
    );
  }

  // FR-ANA-02: Wirkungs-Dashboard (orchestriert KO-Bestand + Ask-Telemetrie aus dem Audit).
  app.get("/api/analytics/impact", async (request, reply) => {
    const user = await guards.requirePermission("ko.read", request, reply);
    if (!user) {
      return;
    }
    reply.code(200).send(
      await impactReport(services.ko, services.audit, {
        sichtbar: sichtbarkeitsfilterFuer(user),
      }),
    );
  });

  return app;
}

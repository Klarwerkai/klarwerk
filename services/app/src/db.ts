import { Pool } from "pg";
import { ANSWER_SNAPSHOT_SCHEMA, ASK_SCHEMA } from "../../ask";
import { AUDIT_EVENT_ID_SCHEMA, AUDIT_HASH_VERSION_SCHEMA, AUDIT_SCHEMA } from "../../audit";
import { AUTH_SCHEMA } from "../../auth";
import {
  CAPTURE_CREATE_OPERATION_SCHEMA,
  CAPTURE_INDEX_SCHEMA,
  CAPTURE_SCHEMA,
} from "../../capture";
import { CONFLICTS_SCHEMA, OVERLAP_SCHEMA, OVERLAP_SETTINGS_SCHEMA } from "../../conflicts";
import { BESTANDSRESET_SCHEMA, vorratsKonfiguration } from "../../db-tx";
import { EMBEDDING_SCHEMA } from "../../embedding";
import { EXTERNAL_KNOWLEDGE_SCHEMA } from "../../external-search";
import {
  DOKUMENTAKTE_SCHEMA,
  GESAMTANWEISUNG_SCHEMA,
  KANTEN_SCHEMA,
  KO_CREATE_OPERATION_SCHEMA,
  KO_EVIDENCE_SCHEMA,
  KO_FREMDSCHLUESSEL_SCHEMA,
  KO_IMPORT_ANCHOR_SCHEMA,
  KO_METADATA_PROJECTION_SCHEMA,
  KO_PROJECTION_CONTROL_SCHEMA,
  KO_SCHEMA,
  KO_SEARCH_PROJECTION_SCHEMA,
  KO_SICHTBARKEIT_SCHEMA,
  KO_VERSIONS_SCHEMA,
  UPLOAD_LIMITS_SCHEMA,
} from "../../knowledge-object";
import {
  EXTERNAL_SOURCE_SCHEMA,
  IMPORT_CANDIDATES_SCHEMA,
  IMPORT_RUN_SCHEMA,
} from "../../library-analytics";
import { LIFECYCLE_SCHEMA } from "../../lifecycle";
import { MANAGEMENT_PROFILE_SCHEMA } from "../../management";
import { MODEL_RUNS_SCHEMA } from "../../model-runs";
import { NOTIFICATION_SEEN_SCHEMA, PUSH_ABO_SCHEMA } from "../../notifications";
import { OBJECTSTORE_SCHEMA } from "../../object-store";
// SCRUM-386: kundeneigene KI-Assist-Presets (eigene Tabelle, Datenhoheit beim reasoner-Modul).
// SCRUM-525 P.5 (WP6): persistente KI-Zuordnung (Policy) — eigene Tabelle im reasoner-Modul.
import {
  ASSIST_PRESETS_SCHEMA,
  KLARA_CONSENT_SCHEMA,
  KLARA_SESSION_SCHEMA,
  REASONER_POLICY_SCHEMA,
  VERHALTENSARTEFAKTE_SCHEMA,
} from "../../reasoner";
import { VALIDATION_SCHEMA, VALIDATION_SETTINGS_SCHEMA } from "../../validation";
// produkt:20261010:assistenz-name-avatar: das persönliche Assistenzprofil (eine Zeile je Konto).
import { ASSISTENZ_PROFIL_SCHEMA } from "./assistenz-profil";
// JOB 3578: die instanzweite Markenwahl (Demo-Firmen-CI). Sie wohnt wie die Lesevarianten im
// App-Wurzelverzeichnis, weil sie zu keinem Fachmodul gehört: drei Oberflächen lesen sie, und
// keine davon besitzt sie.
// WIKI-BEARBEITUNGSRESERVIERUNG: die laufenden Bearbeitungshinweise. Im App-Wurzelverzeichnis wie
// die Lesevarianten: ein danebenliegender, flüchtiger Datenraum, der das KO-Modell nicht berührt.
import { KO_BEARBEITUNG_SCHEMA } from "./bearbeitungshinweis";
import { BRANDING_SETTINGS_SCHEMA } from "./branding-settings";
// produkt:20261007:interner-chat: Gespräche und Nachrichten des internen Chats. Im App-Wurzel-
// verzeichnis wie die Spaces: die Sichtbarkeitsregel entscheidet über sie, kein Fachmodul besitzt sie.
import { CHAT_SCHEMA } from "./chat";
// R-0134 / R-1005: der Betreiberschalter des Confluence-Imports (umlegbar über die Oberfläche).
import { CONFLUENCE_IMPORT_SCHALTER_SCHEMA } from "./confluence-import-schalter";
// produkt:20261010:klara-eigener-kalender (AW-16): interne Kalendereinträge und Sichtwahl je Konto.
import { EIGENER_KALENDER_SCHEMA } from "./eigener-kalender";
// Firmenwörterbuch: die Fassungen des Begriffskatalogs. Im App-Wurzelverzeichnis wie die
// Markenwahl: Editor und Word-Panel lesen ihn, kein Fachmodul besitzt ihn.
import { BEGRIFFE_SCHEMA } from "./firmenwoerterbuch";
import { GEMEINSAMER_ENTWURF_SCHEMA } from "./gemeinsamer-entwurf";
// Instanztrennung: die eine Zeile, die diese Datenbank an genau eine Anlage bindet.
import { INSTANZBINDUNG_SCHEMA } from "./instanzbindung";
// R-0466: das Interaktionsgedächtnis (frühere Fragen, Antworten, Vorlieben je Konto). Im
// App-Wurzelverzeichnis wie die Live-Wand-Fotos: ein eigener Datenraum, den kein Fachmodul besitzt.
import { GEDAECHTNIS_SCHEMA } from "./interaktionsgedaechtnis";
// Kenntnisnahme einer gültigen Fassung: Anforderungen und Bestätigungen.
import { KENNTNISNAHME_SCHEMA } from "./kenntnisnahme";
// produkt:20261008:klara-aufgaben: die persönlichen Aufgaben (eine Zeile je Aufgabe und Konto).
import { KLARA_AUFGABE_SCHEMA } from "./klara-aufgabe";
// produkt:20261007:klara-erinnerungen-kalender: Erinnerungen, ihre Läufe und zugestellten Meldungen.
import { KLARA_ERINNERUNG_SCHEMA } from "./klara-erinnerung";
import { KLARA_FRISTEN_SCHEMA } from "./klara-fristen-ablage";
// produkt:20261008:klara-basis: die persönlichen Klara-Gespräche (eine Zeile je Gespräch und Konto).
import { KLARA_GESPRAECH_SCHEMA } from "./klara-gespraech";
import { KLARA_KALENDER_SCHEMA } from "./klara-kalender-anbindung";
import { KLARA_NOTIZ_SCHEMA } from "./klara-notiz";
// ADMIN-12: Fassungen der Kommunikationsregeln, persönliche Abwahlen und Zustellstatus.
import { KOMMUNIKATION_SCHEMA } from "./kommunikationsregeln";
// JOB 3326: die Lesevarianten (gekennzeichnete Leseübersetzungen). Sie wohnen im App-Root und nicht
// im knowledge-object-Modul, weil sie das KO-Modell ausdrücklich NICHT umbauen: die Variante ist ein
// eigener, danebenliegender Datenraum, den kein Lesepfad des Originals berührt.
import { LESEVARIANTEN_SCHEMA } from "./lesevarianten";
// PMO-FEA-0003: die freiwilligen Fotos der Live-Wand (eine Zeile je zustimmendem Konto).
import { LIVEWALL_FOTO_SCHEMA } from "./livewall-fotos";
// Betroffenenrechte (R-0661): die Löschanträge. Im App-Wurzelverzeichnis wie die Kenntnisnahme —
// sie verbinden Konto (auth) und Verwalteraufgabe, kein Fachmodul besitzt sie.
import { LOESCHANTRAG_SCHEMA } from "./loeschantraege";
// BPA-16: Meetingbezüge (verbundene Präsentationsfassungen, Mitschriften, Rückmeldungen).
import { MEETING_DOKUMENTBEZUG_SCHEMA } from "./meeting-dokumentbezug-ablage";
// Office im Artikel: Editor-Sitzungen und gesicherte Konfliktstände.
import { OFFICE_ABLAGE_SCHEMA } from "./office-ablage";
// PP-02 (produkt:20261015:klara-powerpoint-datenherkunft): Datenpunkte mit Herkunft und Folienbindung.
import { PRAESENTATION_DATEN_SCHEMA } from "./praesentation-daten-ablage";
// produkt:20261013:produktbudget-anwender-admin: die Produktbudgets (eine Zeile je Mandant).
import { PRODUKTBUDGET_SCHEMA } from "./produktbudget";
// produkt:20261007:spaces: die Fassungen der Arbeitsräume. Im App-Wurzelverzeichnis wie das
// Firmenwörterbuch: die Sichtbarkeitsregel (`sichtbarkeit.ts`) liest sie, kein Fachmodul besitzt sie.
import { PRODUKTWISSEN_SCHEMA } from "./produktwissen";
import { IMPORT_RUN_SOURCE_SYNC_SCHEMA } from "./quellabgleich-ablage";
import { SPACES_SCHEMA } from "./spaces";
import { TEAMASSISTENTEN_SCHEMA } from "./teamassistenten";
import { TEAMS_SCHEMA } from "./teams";
import { WORKFLOW_LAEUFE_SCHEMA } from "./teamworkflow-laeufe-repo";
// produkt:20261009:admin-teams: die Fassungen der Teams — neben den Spaces, die sie binden.
import { TEAMWORKFLOWS_SCHEMA } from "./teamworkflows";
// R-1034 / FR-I18N-02: im Betrieb gepflegte Oberflächentexte und zusätzlich angelegte Sprachen.
import { UEBERSETZUNGEN_SCHEMA } from "./uebersetzungen";
// ADMIN-15: Fassungen des Unternehmensprofils und der internen Richtlinien samt Handlungsprotokoll.
import { UNTERNEHMEN_SCHEMA } from "./unternehmensprofil";
import { VERANTWORTUNG_NACHFOLGE_SCHEMA } from "./verantwortung-nachfolge";
// produkt:20261007:veroeffentlichungsoptionen: die Zustellungen je Empfänger einer Veröffentlichung.
import { VEROEFFENTLICHUNG_SCHEMA } from "./veroeffentlichung";
// aufnahme:20260922:gesamt-lernwege: Fragensatzversionen und Versuche der Verständnisfragen.
import { VERSTAENDNISFRAGEN_SCHEMA } from "./verstaendnisfragen";
// produkt:20261007:templates-default: Vorlagen, persönliche Standards, Space-Vorgaben, Nutzung und
// Begriffspflege als unveränderliche Fassungen.
import { VORLAGEN_SCHEMA } from "./vorlagen";
import { PERSOENLICHE_ROUTINEN_SCHEMA } from "./vormachen";
// R-1656: der Co-Reading-Zähler der Empfehlung „Du solltest auch wissen…" — je Paar nur eine Zahl.
import { MITGELESEN_SCHEMA } from "./wissensempfehlung";
import { WORD_QUELLENBINDUNGEN_SCHEMA } from "./word-quellenbindungen";

// Querschnitt-Infrastruktur: ein Pool, geteilt von allen Modul-Adaptern.
// R-0798: mit Zeitgrenzen — begrenztes Warten auf eine freie Verbindung (Notbremse für den Vorrat)
// und eine Serverfrist für Sitzungen, die in einer offenen Transaktion schweigen (s. db-tx/vorrat.ts).
export function beobachtePoolFehler(
  pool: Pick<Pool, "on">,
  melde: (text: string) => void = (text) => {
    process.stderr.write(`${text}\n`);
  },
): void {
  pool.on("error", () => {
    melde("[KLARWERK] Datenbank: eine unbenutzte Verbindung wurde unterbrochen.");
  });
}

export function createPool(connectionString?: string): Pool {
  const pool = new Pool(vorratsKonfiguration(connectionString));
  beobachtePoolFehler(pool);
  return pool;
}

// ================================================================================================
// JOB 4097 — DIE LISTE WIRD EXPORTIERT, DAMIT ES NUR EINE WAHRHEIT ÜBER DEN DATENRAUM GIBT.
// ================================================================================================
//
// Rein additiv: dieselben Konstanten, dieselbe Reihenfolge, dieselbe Ausführung durch `migrate()`.
// Neu ist allein das `export` davor — und der Grund dafür steht außerhalb dieser Datei: Der
// Restore-Drill (`scripts/backup/restore-drill.sh`) prüfte bis JOB 4097 nur vier Tabellen
// (kos, users, audit, objects) und konnte mit Exit 0 enden, während Entwürfe, Belege samt
// Anhangszuordnung (`ko_evidence`), Validierungen, Konfliktvermerke, Import-Kandidaten und
// Lesevarianten still verloren waren. Seine Pflichtliste wird jetzt gegen GENAU DIESE Liste
// gehalten (`tests/backup-drill/tabellensatz.test.ts`): kommt eine Migration dazu und der Drill
// wird nicht erweitert, ist das Tor rot. Ohne den Export müsste die Prüfung den Quelltext dieser
// Datei zerlegen — eine zweite Wahrheit, die eines Tages auseinanderläuft.
//
// DER NAME BLEIBT KLEINGESCHRIEBEN. Drei statische Prüfungen verankern sich zeichengenau am Text
// `const schemas = [` — `services/app/src/db.migrate.test.ts:85`, `tests/app/g27-feldvertrag.test.ts:99`
// und `tests/demo-firmen-ci-server/branding-speicher.test.ts:78`. Die erste liegt außerhalb der
// Zielpfade dieses Auftrags; eine Umbenennung hätte sie stumm rot gemacht. Der Name ist damit
// Vertragsbestandteil und keine Stilfrage.
//
// ================================================================================================
// JOB 4309 — DIE LÜCKE DER GESAMTANWEISUNG IST GESCHLOSSEN.
// ================================================================================================
//
// Hier stand bis JOB 4309 der ausgeschriebene Befund, die DDL der drei Tabellen
// (`gesamtanweisungen`, `gesamtanweisung_bausteine`, `gesamtanweisung_staende`) könne in dieser
// Liste nicht stehen: sie war modulintern in
// `services/knowledge-object/src/gesamtanweisung-repo-pg.ts` und liess sich nicht importieren.
// Die Folge war ausgeschrieben und wahr — auf einer frisch migrierten Postgres-Datenbank fehlten
// die drei Tabellen, bis jemand `PgAnweisungRepo.migriere()` von Hand rief.
//
// JOB 4309 hält beide Dateien zugleich: die Konstante ist exportiert, geht über die Modulfassade
// (`services/knowledge-object/index.ts`) und steht unten als letzte Stufe in der Liste.
// `migrate()` legt die drei Tabellen damit auf jeder frischen Datenbank an; es gibt keinen zweiten
// Migrationsweg und keinen Handaufruf aus Produktcode mehr.
//
// HIER STEHT KEIN STUFENNAME AUSGESCHRIEBEN, UND DAS IST GEMESSEN (Arbeitsprüfung
// cd46bb7ceb9b46b5a937f1296b645814): `db.migrate.test.ts` schneidet die Liste ab
// `src.indexOf("const schemas = [")` — und diese Zeichenfolge steht schon OBEN im Block von JOB
// 4097, der sie zitiert. Der Schnitt beginnt also bereits dort, und jeder `…_SCHEMA`-Name in einem
// Kommentar DAZWISCHEN zählt für ihn als ausgeführte Stufe, an genau dieser Stelle der Reihenfolge.
// Ein erster Entwurf dieses Blocks nannte den Namen und schob die Stufe damit an Position eins.
export const schemas = [
  AUTH_SCHEMA,
  KO_SCHEMA,
  // WP-SHIP8-CLOSE-4 (bens ROT-1B): additive Anker-Migration DIREKT nach KO_SCHEMA —
  // Generated-Spalte + partieller Unique-Index (hoechstens EIN KO je Import-Kandidat).
  KO_IMPORT_ANCHOR_SCHEMA,
  // AUFTRAG-mega20 Block A: additive Anker-Migration der ERSTANLAGE aus Dokumenten —
  // Generated-Spalte + partieller Unique-Index (hoechstens EIN KO je Erzeugungs-Vorgang).
  KO_CREATE_OPERATION_SCHEMA,
  // AUFTRAG-BASIC-380: die drei Sichtbarkeits-Schluesselspalten (confidentiality_key, author_key,
  // deleted_at_key) plus idx_kos_sichtbarkeit. Ebenfalls DIREKT nach KO_SCHEMA, weil sie an `kos`
  // ALTERn. Rein additiv und generiert — kein Write auf kos.data, kein DROP, kein TRUNCATE.
  // Ohne diese Stufe laeuft der SQL-Trim (sichtbarkeit.ts, sqlSichtbarkeitFuer) in einen
  // Datenbankfehler statt in eine getrimmte Menge; T-M-3 pinnt deshalb ihre Anwesenheit.
  KO_SICHTBARKEIT_SCHEMA,
  KO_VERSIONS_SCHEMA,
  // G27: additive Tabelle der revisionsgebundenen Suchprojektion — NACH KO_SCHEMA, weil sie auf
  // `kos` joint und die dort angelegte pg_trgm-Extension für ihren GIN-Trigramm-Index braucht.
  // Rein additiv und wiederholbar: CREATE TABLE/INDEX IF NOT EXISTS PLUS die V1→V2-Stufe
  // (ALTER TABLE ADD COLUMN IF NOT EXISTS für `body_text`/`classification_snapshot`,
  // Detailentscheidung J) — kein DROP, kein TRUNCATE, nichts wird entfernt. Die Stufe steht IM
  // Schema-String und damit garantiert vor jedem V2-Insert.
  KO_SEARCH_PROJECTION_SCHEMA,
  // G27 Welle 1 / S2: die VERÄNDERLICHE Metadatenprojektion (Kategorie/Schlagwörter je ko_id mit
  // eigener metadata_revision). Ebenfalls nach KO_SCHEMA (pg_trgm für ihre beiden GIN-Indizes)
  // und direkt neben der Inhaltsprojektion — beide Hälften des Suchdokuments, ein Datenraum.
  KO_METADATA_PROJECTION_SCHEMA,
  // G27 R1: die instanzweite Steuerzeile der Suchprojektion (aktive Fassung + Readiness). Sie
  // steht NACH den beiden Projektionstabellen, weil sie über deren Zustand entscheidet — und sie
  // ist additiv und wiederholbar: CREATE TABLE IF NOT EXISTS plus ein INSERT ... ON CONFLICT DO
  // NOTHING. Der Seed ist `UNINITIALIZED` und leitet NICHTS aus dem Bestand ab; eine bereits
  // vorhandene Steuerzeile bleibt unangetastet (eine Migration setzt keinen laufenden Betrieb
  // zurück).
  KO_PROJECTION_CONTROL_SCHEMA,
  KO_EVIDENCE_SCHEMA,
  // R-0846 / L6: Fremdschlüssel von `ko_versions` und `ko_evidence` auf `kos`. ZWANG zur Stellung:
  // alle drei Tabellen müssen stehen. Additiv (ADD CONSTRAINT … NOT VALID hinter Existenzprüfung);
  // der Altbestand wird nicht geprüft, das bleibt ein Betreiberschritt (tools/datenintegritaet.ts).
  KO_FREMDSCHLUESSEL_SCHEMA,
  // JOB 4151: die kuratierten Beziehungen (`ko_kanten`). NACH `KO_SCHEMA`, weil ihre Endpunkte auf
  // Wissensobjekte zeigen — eine Reihenfolgebedingung im technischen Sinn gibt es nicht (kein
  // Fremdschlüssel, keine Extension; die Begründung dafür steht an der DDL selbst), die Nähe ist
  // Ordnung. Rein additiv und wiederholbar: CREATE TABLE/INDEX IF NOT EXISTS, kein DROP, kein
  // TRUNCATE, kein Schreiben an Bestandsdaten.
  KANTEN_SCHEMA,
  AUDIT_SCHEMA,
  // WP-SHIP8-CLOSE-6 (bens ROT-1): additive Event-Id-Stufe DIREKT nach AUDIT_SCHEMA
  // (exactly-once-Belege via partiellem Unique-Index auf event_id).
  AUDIT_EVENT_ID_SCHEMA,
  // JOB 498 D8: die Hashversion je Eintrag, additiv und DIREKT nach der Event-Id-Stufe. Sie
  // ALTERt dieselbe Tabelle `audit` und muss deshalb nach AUDIT_SCHEMA laufen; die Nähe zu
  // AUDIT_EVENT_ID_SCHEMA ist Ordnung, der Vorrang von AUDIT_SCHEMA ist Zwang.
  AUDIT_HASH_VERSION_SCHEMA,
  CAPTURE_SCHEMA,
  // JOB 2697: der Vorgangs-Anker der Entwürfe. Er steht DIREKT nach `CAPTURE_SCHEMA`, und das ist
  // hier ZWANG, nicht Ordnung: die Stufe ALTERt `drafts` und legt einen Index darauf an — ohne
  // die Tabelle davor scheitert sie. Additiv und wiederholbar (`ADD COLUMN IF NOT EXISTS`,
  // `CREATE UNIQUE INDEX IF NOT EXISTS`), und die Datenmigration ist leer: kein Bestandsentwurf
  // trägt `createOperation`, jede vorhandene Zeile fällt durch das partielle `WHERE`.
  CAPTURE_CREATE_OPERATION_SCHEMA,
  // R-1133: der technische Index der Entwürfe als Spalten an `drafts` — ZWANG zur Stellung nach
  // `CAPTURE_SCHEMA` (ALTERt `drafts`) und nach `KO_SCHEMA` (pg_trgm für den Trigramm-Index).
  // Additiv und wiederholbar; die Datenmigration ist leer, der Altbestand wird nachgezogen.
  CAPTURE_INDEX_SCHEMA,
  ASK_SCHEMA,
  // W3-A (KW-W3-18): Antwortidentitaet und unveraenderliche Belegrevisionen. Sie stehen DIREKT
  // nach ASK_SCHEMA, weil sie demselben Modul gehoeren; auch hier gibt es keinen technischen
  // Zwang, nur eine lesbare Ordnung. Die DDL wird NICHT kopiert — sie kommt als Konstante aus
  // dem Modul, das sie besitzt.
  ANSWER_SNAPSHOT_SCHEMA,
  VALIDATION_SCHEMA,
  CONFLICTS_SCHEMA,
  // SCRUM-496: Duplikat-Board (overlaps) + Anzeige-Schwelle (overlap_settings) — beide gehören zum
  // conflicts-Modul, wurden aber nie migriert → auf Postgres fehlten die Tabellen, /duplikate brach
  // ab (nur PG; In-Memory braucht kein Schema). CREATE TABLE IF NOT EXISTS → idempotent.
  OVERLAP_SCHEMA,
  OVERLAP_SETTINGS_SCHEMA,
  LIFECYCLE_SCHEMA,
  OBJECTSTORE_SCHEMA,
  IMPORT_CANDIDATES_SCHEMA,
  // W2-A (KW-W2-17): die unveraenderliche Quellrevision. Sie steht DIREKT nach der
  // Kandidatentabelle, weil beide demselben Modul gehoeren und denselben Datenraum bilden.
  // Eine Reihenfolgebedingung im technischen Sinn gibt es nicht — kein Fremdschluessel, keine
  // Extension, keine andere Tabelle (Preflight 39 §5); die Naehe ist Ordnung, nicht Zwang.
  EXTERNAL_SOURCE_SCHEMA,
  IMPORT_RUN_SCHEMA,
  MODEL_RUNS_SCHEMA,
  NOTIFICATION_SEEN_SCHEMA,
  ASSIST_PRESETS_SCHEMA,
  // SCRUM-525 P.5 (WP6): KI-Zuordnung (Policy) persistent.
  REASONER_POLICY_SCHEMA,
  // W1 S4 (KW-S4-03 §1.1/§2.1): Klara-Sitzung und die daran gebundene Zustimmung zur externen
  // KI-Nutzung. Sie stehen NACH der Reasoner-Policy, weil sie deren Policy-/Konfigurationsversion
  // referenzieren. Additiv und wiederholbar (CREATE TABLE IF NOT EXISTS) wie alles hier; ohne
  // diese zwei Zeilen faengt `db.migrate.test.ts` die fehlende Migration statisch ab.
  KLARA_SESSION_SCHEMA,
  KLARA_CONSENT_SCHEMA,
  // SCRUM-395: Standard-Prüferanzahl (Validierungs-Einstellungen).
  VALIDATION_SETTINGS_SCHEMA,
  // SCRUM-414: Regler „externe Wissensabfrage".
  EXTERNAL_KNOWLEDGE_SCHEMA,
  // SCRUM-421: einstellbare Upload-Grenzen.
  UPLOAD_LIMITS_SCHEMA,
  // JOB 3326: die Lesevarianten-Tabelle. Additiv und wiederholbar (CREATE TABLE IF NOT EXISTS),
  // ohne Fremdschlüssel auf `kos` — eine Variante ohne Objekt ist eine verwaiste Lesezeile und
  // kein Grund, eine Migration scheitern zu lassen; die Leserouten filtern sie ohnehin weg.
  LESEVARIANTEN_SCHEMA,
  // JOB 3578: die Markenwahl (Demo-Firmen-CI). Additiv und wiederholbar (CREATE TABLE IF NOT
  // EXISTS) und OHNE Reihenfolgebedingung: kein Fremdschlüssel, keine Extension, keine andere
  // Tabelle — die Stufe steht am Ende, weil das die lesbare Ordnung ist, nicht weil sie muss.
  BRANDING_SETTINGS_SCHEMA,
  // JOB 4309: die drei Tabellen der Gesamtanweisung (Kopf, geordnete Bausteine, festgehaltene
  // Prüfstände). Sie stehen am Ende, weil das die lesbare Ordnung ist und NICHT, weil sie müssten:
  // ihre einzigen Fremdschlüssel zeigen auf den eigenen Kopf, keine Extension, keine fremde
  // Tabelle. Additiv und wiederholbar (CREATE TABLE/INDEX IF NOT EXISTS durchgehend, kein DROP,
  // kein TRUNCATE, kein Schreiben an Bestandsdaten) — die Stufe darf beliebig oft laufen.
  GESAMTANWEISUNG_SCHEMA,
  // WIKI-BEARBEITUNGSRESERVIERUNG: die Tabelle der laufenden Bearbeitungshinweise. Additiv und
  // wiederholbar (CREATE TABLE/INDEX IF NOT EXISTS), ohne Fremdschlüssel und ohne Extension; sie
  // steht am Ende, weil das die lesbare Ordnung ist.
  KO_BEARBEITUNG_SCHEMA,
  // produkt:20261007:office-artikel-editor: Editor-Sitzungen und gesicherte Konfliktstände von Office
  // im Artikel. Additiv und wiederholbar (CREATE TABLE/INDEX IF NOT EXISTS), ohne Fremdschlüssel und
  // ohne Extension; die Stellung ist die lesbare Ordnung neben dem Bearbeitungshinweis.
  OFFICE_ABLAGE_SCHEMA,
  // R-0169 (Nacharbeit 5): die Fassungen der internen Dokumentakte (`dokument_fassungen`). Additiv
  // und wiederholbar (CREATE TABLE/INDEX IF NOT EXISTS), ohne Fremdschlüssel und ohne Extension; am
  // Ende, weil das die lesbare Ordnung ist.
  DOKUMENTAKTE_SCHEMA,
  // R-0134 / R-1005: die eine Zeile des Betreiberschalters für den Confluence-Import. Additiv und
  // wiederholbar (CREATE TABLE IF NOT EXISTS), ohne Fremdschlüssel, ohne Extension, ohne Seed.
  CONFLUENCE_IMPORT_SCHALTER_SCHEMA,
  // R-0751 / R-1639 / R-2183 (Nacharbeit 3): Bereichsprofile (Verantwortung + vier eingeschätzte
  // Prioritätsfaktoren) und Ruhestandshorizonte (24/36 Monate). Additiv und wiederholbar (CREATE
  // TABLE IF NOT EXISTS), ohne Fremdschlüssel, ohne Extension, ohne Seed.
  MANAGEMENT_PROFILE_SCHEMA,
  // Firmenwörterbuch: die unveränderlichen Fassungen des Begriffskatalogs. Additiv und
  // wiederholbar (CREATE TABLE IF NOT EXISTS), ohne Fremdschlüssel, ohne Extension, ohne Seed.
  BEGRIFFE_SCHEMA,
  // Kenntnisnahme einer gültigen Fassung: Kopf der Anforderung und je Empfänger eine Zeile. Additiv
  // und wiederholbar (CREATE TABLE/INDEX IF NOT EXISTS); der einzige Fremdschlüssel zeigt auf den
  // eigenen Kopf, keine Extension, kein Seed.
  KENNTNISNAHME_SCHEMA,
  // Aufnahme gesamt-bestandsreset (Nacharbeit 2): die Laufakte des Bestandsresets
  // (`bestandsreset_laeufe`). Additiv und wiederholbar (CREATE TABLE IF NOT EXISTS), ohne
  // Fremdschlüssel, ohne Extension, ohne Seed. Ohne sie könnte der administrative Reset auf einer
  // frisch migrierten Instanz seinen ersten Schritt nicht schreiben. Ihre Stelle hat keine
  // Abhängigkeit zu den Nachbarstufen; die Sollliste in `migrationsbeleg.ts` folgt derselben Ordnung.
  BESTANDSRESET_SCHEMA,
  // R-0162 (Confluence-Gesamtimport): das dauerhafte Quellabgleichsergebnis je Importlauf. Additiv
  // und wiederholbar (CREATE TABLE IF NOT EXISTS), ohne Fremdschlüssel auf `import_runs` und ohne
  // Extension; sie steht am Ende, weil das die lesbare Ordnung ist (keine Abhängigkeit zu den
  // Stufen davor — die Reihenfolge nach der Zusammenführung mit main ist frei).
  IMPORT_RUN_SOURCE_SYNC_SCHEMA,
  // produkt:20261007:spaces: die unveränderlichen Fassungen der Spaces. Additiv und wiederholbar
  // (CREATE TABLE IF NOT EXISTS), ohne Fremdschlüssel, ohne Extension, ohne Seed.
  SPACES_SCHEMA,
  PRODUKTWISSEN_SCHEMA,
  // PMO-FEA-0003: die freiwilligen Fotos der Live-Wand. Additiv und wiederholbar (CREATE TABLE IF
  // NOT EXISTS), ohne Fremdschlüssel, ohne Extension, ohne Seed; am Ende, weil das die lesbare
  // Ordnung ist.
  LIVEWALL_FOTO_SCHEMA,
  // R-0466: das Interaktionsgedächtnis. Additiv und wiederholbar (CREATE TABLE/INDEX IF NOT
  // EXISTS), ohne Fremdschlüssel, ohne Extension, ohne Seed; am Ende, weil das die lesbare
  // Ordnung ist.
  GEDAECHTNIS_SCHEMA,
  // produkt:20261007:ownership-uebergabe: die Nachfolge bei Befristung je Konto. Additiv und
  // wiederholbar (CREATE TABLE IF NOT EXISTS), ohne Fremdschlüssel, ohne Extension, ohne Seed.
  VERANTWORTUNG_NACHFOLGE_SCHEMA,
  // R-0470: der dauerhafte Vektorspeicher des Textprüfungs-Vorfilters. Additiv und wiederholbar
  // (CREATE TABLE IF NOT EXISTS), ohne Fremdschlüssel, ohne Extension (kein pgvector), ohne Seed.
  EMBEDDING_SCHEMA,
  // Betroffenenrechte (R-0661): die Löschanträge der Mitarbeiter. Additiv und wiederholbar (CREATE
  // TABLE/INDEX IF NOT EXISTS), ohne Fremdschlüssel, ohne Extension, ohne Seed; am Ende, weil das
  // die lesbare Ordnung ist.
  LOESCHANTRAG_SCHEMA,
  // produkt:20261009:admin-teams: die unveränderlichen Fassungen der Teams. Additiv und
  // wiederholbar (CREATE TABLE IF NOT EXISTS), ohne Fremdschlüssel, ohne Extension, ohne Seed.
  TEAMS_SCHEMA,
  // R-1034 / FR-I18N-02: die Übersetzungspflege. Additiv und wiederholbar (zwei CREATE TABLE IF NOT
  // EXISTS), ohne Fremdschlüssel, ohne Extension, ohne Seed; am Ende, weil das die lesbare Ordnung ist.
  UEBERSETZUNGEN_SCHEMA,
  // ADMIN-15: Unternehmensprofil, interne Richtlinien und ihr Handlungsprotokoll. Additiv und
  // wiederholbar (CREATE TABLE/INDEX IF NOT EXISTS), ohne Fremdschlüssel, ohne Extension, ohne Seed.
  UNTERNEHMEN_SCHEMA,
  // produkt:20261008:klara-basis: die persönlichen Klara-Gespräche. Additiv und wiederholbar (CREATE
  // TABLE/INDEX IF NOT EXISTS), ohne Fremdschlüssel, ohne Extension, ohne Seed; am Ende, weil das die
  // lesbare Ordnung ist.
  KLARA_GESPRAECH_SCHEMA,
  PERSOENLICHE_ROUTINEN_SCHEMA,
  // R-1656: der Co-Reading-Zähler. Additiv und wiederholbar (CREATE TABLE/INDEX IF NOT EXISTS),
  // ohne Fremdschlüssel, ohne Extension, ohne Seed; am Ende, weil das die lesbare Ordnung ist.
  MITGELESEN_SCHEMA,
  // produkt:20261007:veroeffentlichungsoptionen: die Zustellungen je Empfänger einer
  // Veröffentlichung. Additiv und wiederholbar (CREATE TABLE/INDEX IF NOT EXISTS), ohne
  // Fremdschlüssel, ohne Extension, ohne Seed; am Ende, weil das die lesbare Ordnung ist.
  VEROEFFENTLICHUNG_SCHEMA,
  // produkt:20261007:interner-chat: Gespräche und Nachrichten. Additiv und wiederholbar (CREATE
  // TABLE/INDEX IF NOT EXISTS), ohne Fremdschlüssel, ohne Extension, ohne Seed; am Ende, weil das die
  // lesbare Ordnung ist.
  CHAT_SCHEMA,
  // produkt:20261007:templates-default: die Fassungen der Vorlagen samt Standards, Space-Vorgaben,
  // Nutzung und Begriffspflege. Additiv und wiederholbar (CREATE TABLE IF NOT EXISTS), ohne
  // Fremdschlüssel, ohne Extension, ohne Seed; am Ende, weil das die lesbare Ordnung ist.
  VORLAGEN_SCHEMA,
  // produkt:20261007:artikel-gemeinsam: die gemeinsamen Entwürfe der Artikel. Additiv und
  // wiederholbar (CREATE TABLE/INDEX IF NOT EXISTS), ohne Fremdschlüssel, ohne Extension, ohne Seed;
  // am Ende, weil das die lesbare Ordnung ist.
  GEMEINSAMER_ENTWURF_SCHEMA,
  // Instanztrennung (R-0597/R-0790/R-0860): die eine Bindungszeile Datenbank → Anlage. Additiv und
  // wiederholbar (CREATE TABLE IF NOT EXISTS), ohne Fremdschlüssel, ohne Extension, ohne Seed — die
  // Zeile schreibt erst der Start (`bindeInstanzVorMigration` in server.ts, VOR dieser Liste); hier
  // ist die Stufe danach ein No-op und hält Migrationsbeleg und Restore-Drill vollständig.
  INSTANZBINDUNG_SCHEMA,
  // produkt:20261010:assistenz-name-avatar: das persönliche Assistenzprofil je Konto. Additiv und
  // wiederholbar (CREATE TABLE IF NOT EXISTS), ohne Fremdschlüssel, ohne Extension, ohne Seed; am
  // Ende, weil das die lesbare Ordnung ist.
  ASSISTENZ_PROFIL_SCHEMA,
  // ADMIN-12: Fassungen der Kommunikationsregeln, persönliche Abwahlen und Zustellstatus je
  // Veröffentlichung, Empfänger und Kanal. Additiv und wiederholbar (drei CREATE TABLE IF NOT
  // EXISTS), ohne Fremdschlüssel, ohne Extension, ohne Seed; am Ende, weil das die lesbare Ordnung
  // ist.
  KOMMUNIKATION_SCHEMA,
  // aufnahme:20260922:gesamt-lernwege: Fragensatzversionen und Versuche der Verständnisfragen.
  // Additiv und wiederholbar (zwei CREATE TABLE IF NOT EXISTS samt Indizes), ohne Fremdschlüssel,
  // ohne Extension, ohne Seed; am Ende, weil das die lesbare Ordnung ist.
  VERSTAENDNISFRAGEN_SCHEMA,
  // BPA-16 (produkt:20261011:assistenz-meeting-dokumentbezug): die Meetingbezüge. Additiv und
  // wiederholbar (CREATE TABLE/INDEX IF NOT EXISTS), ohne Fremdschlüssel, ohne Extension, ohne Seed;
  // am Ende, weil das die lesbare Ordnung ist.
  MEETING_DOKUMENTBEZUG_SCHEMA,
  // produkt:20261007:klara-notizen-aufgaben (Klara 06): die privaten Notizen je Konto. Additiv und
  // wiederholbar (CREATE TABLE/UNIQUE INDEX/INDEX IF NOT EXISTS), ohne Fremdschlüssel, ohne
  // Extension, ohne Seed; am Ende, weil das die lesbare Ordnung ist.
  KLARA_NOTIZ_SCHEMA,
  // produkt:20261008:klara-aufgaben (Klara 07): die persönlichen Aufgaben je Konto. Additiv und
  // wiederholbar (CREATE TABLE/UNIQUE INDEX/INDEX IF NOT EXISTS), ohne Fremdschlüssel, ohne
  // Extension, ohne Seed; am Ende, weil das die lesbare Ordnung ist.
  KLARA_AUFGABE_SCHEMA,
  // produkt:20261008:klara-kalender (Klara 11): Kalenderanbindungen und Zuordnungen je Konto. Additiv
  // und wiederholbar (CREATE TABLE/INDEX IF NOT EXISTS), ohne Fremdschlüssel, ohne Extension, ohne
  // Seed; am Ende, weil das die lesbare Ordnung ist.
  KLARA_KALENDER_SCHEMA,
  // R-0679 / FR-VAL-07: die Geräteabos für Push. Additiv und wiederholbar (CREATE TABLE/INDEX IF
  // NOT EXISTS), ohne Fremdschlüssel, ohne Extension, ohne Seed; am Ende, weil das die lesbare
  // Ordnung ist.
  PUSH_ABO_SCHEMA,
  // produkt:20261007:klara-erinnerungen-kalender (Klara 10): Erinnerungen, Läufe je Vorkommen und
  // zugestellte Meldungen je Konto. Additiv und wiederholbar (CREATE TABLE/UNIQUE INDEX/INDEX IF NOT
  // EXISTS), ohne Fremdschlüssel, ohne Extension, ohne Seed; am Ende, weil das die lesbare Ordnung ist.
  KLARA_ERINNERUNG_SCHEMA,
  // produkt:20261013:produktbudget-anwender-admin: Einstellungen, Buchungen und Provenienz der
  // Produktbudgets. Additiv und wiederholbar (CREATE TABLE IF NOT EXISTS), ohne Fremdschlüssel,
  // ohne Extension, ohne Seed; am Ende, weil das die lesbare Ordnung ist.
  PRODUKTBUDGET_SCHEMA,
  // PP-02 (produkt:20261015:klara-powerpoint-datenherkunft): die Datenpunkte an Präsentationen.
  // Additiv und wiederholbar (CREATE TABLE/INDEX IF NOT EXISTS), ohne Fremdschlüssel, ohne
  // Extension, ohne Seed; am Ende, weil das die lesbare Ordnung ist.
  PRAESENTATION_DATEN_SCHEMA,
  // produkt:20261010:klara-eigener-kalender (AW-16): die internen Kalendereinträge und die Sichtwahl
  // je Konto. Additiv und wiederholbar (CREATE TABLE/INDEX IF NOT EXISTS), ohne Fremdschlüssel, ohne
  // Extension, ohne Seed; am Ende, weil das die lesbare Ordnung ist.
  EIGENER_KALENDER_SCHEMA,
  KLARA_FRISTEN_SCHEMA,
  // R-0468: append-only Verhaltensfassungen, additiv ohne Seed/Extension/Fremdschlüssel.
  VERHALTENSARTEFAKTE_SCHEMA,
  TEAMASSISTENTEN_SCHEMA,
  TEAMWORKFLOWS_SCHEMA,
  WORKFLOW_LAEUFE_SCHEMA,
  WORD_QUELLENBINDUNGEN_SCHEMA,
];

// ================================================================================================
// R-0800 — DER SCHEMAAUFBAU LÄUFT KOORDINIERT: EINE INSTANZ NACH DER ANDEREN.
// ================================================================================================
//
// DER GEMESSENE BEFUND (`tests/pg-erstaufbau-konkurrenz/erstaufbau-konkurrenz.integration.test.ts`,
// Fall E2, Testserver-Lauf pa-1790428493-d9a9274b): `migrate()` lief ohne Sperre. Starteten zwei
// Instanzen — oder Server und `seed:demo` — gleichzeitig gegen eine frische Datenbank, fiel die
// zweite mit einer Eindeutigkeitsverletzung im Katalog aus (`23505`, `pg_type_typname_nsp_index`).
// `IF NOT EXISTS` schützt nur gegen das, was schon FESTGESCHRIEBEN ist, nicht gegen eine Anlage,
// die eine andere Sitzung gerade vornimmt.
//
// DIE SPERRE IST DATENBANKWEIT UND SITZUNGSGEBUNDEN (`pg_advisory_lock`), und alle Stufen laufen auf
// DERSELBEN Sitzung, die sie hält. Eine Transaktion um den ganzen Aufbau ist bewusst NICHT gewählt:
// sie änderte, was eine einzelne Stufe darf (`CONCURRENTLY`, s. `overlap-repo-pg.ts`), und machte
// aus der Koordination eine zweite Änderung. Wer wartet, wartet an der Sperre und findet danach
// das fertige Schema vor — seine Stufen laufen dann als das, was sie sind: wiederholbar und folgenlos.
//
// DER SCHLÜSSEL folgt dem Muster der übrigen Sperren im Haus (`596000001` Bestandsreset,
// `613000001` Prüfprotokoll, `3087000001` Importannahme) und ist mit keiner davon gleich.
export const MIGRATIONSSPERRE = 800000001;

// Führt die DDL aller Module aus. Jedes Modul liefert seine eigenen Tabellen (Datenhoheit).
export async function migrate(pool: Pool): Promise<void> {
  const sitzung = await pool.connect();
  let sauber = false;
  try {
    await sitzung.query("SELECT pg_advisory_lock($1)", [MIGRATIONSSPERRE]);
    for (const ddl of schemas) {
      await sitzung.query(ddl);
    }
    await sitzung.query("SELECT pg_advisory_unlock($1)", [MIGRATIONSSPERRE]);
    sauber = true;
  } finally {
    // Bricht eine Stufe ab, geht die Sitzung NICHT in den Pool zurück: `release(true)` schließt sie,
    // und mit ihr endet die Sperre — ohne einen Freigabeaufruf, der auf einer gestörten Verbindung
    // selbst scheitern und die Sperre bis zum Neustart des Pools festhalten könnte.
    sitzung.release(!sauber);
  }
}

// ================================================================================================
// AUFTRAG-mega74 BLOCK E — DER SAMMLER ÜBER ALLE LESEWEGE.
// ================================================================================================
//
// WARUM ER SO GEBAUT IST, WIE ER GEBAUT IST. Am 30.07. sind DREI Wächter hintereinander an
// derselben Bauart gescheitert: der Wächter gegen `async onSend` hatte eine handgepflegte Liste aus
// vier Dateinamen, der Rohlink-Sammler traf zwei gültige Schreibweisen nicht, und der Modal-Wächter
// verglich bloße Zeichenkettenmuster. Allen dreien fehlte dasselbe: ein UNABHÄNGIGER ZÄHLER, der
// merkt, wenn die Erhebung etwas nicht lesen konnte. Ohne ihn ist eine geschrumpfte Erhebung nicht
// von einer grünen zu unterscheiden.
//
// DESHALB HIER:
//
//   (1) ERHEBUNG ÜBER DEN ECHTEN SYNTAXBAUM. Die Dateiliste entsteht aus `readdirSync` über
//       `services/app/src/routes` (plus der Kompositionswurzel `build-app.ts`, die eigene Routen
//       registriert) — KEINE handgepflegte Dateiliste. Jede Datei wird mit dem TypeScript-Compiler
//       geparst; jede `app.<methode>("/…", …)`-Registrierung ist ein Fund mit Datei und Zeile.
//
//   (2) DER UNABHÄNGIGE ZÄHLER. Zusätzlich zählt ein Textlauf über den kommentarbereinigten
//       Quelltext jede Stelle, die WIE eine Registrierung aussieht. Findet der Textlauf mehr als
//       der Syntaxbaum, konnte der Sammler eine Bauform nicht lesen — und DAS wird rot mit Datei
//       und Zeile, statt still überschlagen zu werden. Dazu eine harte Untergrenze: fällt die
//       Erhebung unter die gemessene Zahl, ist das ein Fehler und kein Erfolg.
//
//   (3) URTEIL JE FUND, nicht je Datei. Jede erhobene Route braucht GENAU EINEN Eintrag im
//       Register unten. Eine neue Route ohne Eintrag ist rot — sie muss beurteilt werden, bevor sie
//       leben darf. Ein Eintrag ohne Route ist ebenfalls rot (verwaistes Urteil).
//
//   (4) DIE URTEILE, DIE ETWAS BEHAUPTEN, WERDEN NACHGEPRÜFT. Wer `PRAEDIKAT` trägt, muss das
//       Prädikat aus Block A im Aufruf wirklich nennen — der Syntaxbaum sieht nach. Wer
//       `KURATORENTOR` trägt, muss das behauptete Recht wirklich fordern. Ein Urteil, das der
//       Sammler nicht nachprüfen kann (`DIENST_FILTERT`, `KEIN_KO_INHALT`), trägt stattdessen eine
//       Fundstelle in Prosa — und die ist als solche gekennzeichnet, nicht als Beweis getarnt.
//
// ================================================================================================
// WAS AUFTRAG-mega76 BLOCK C DARAN GEÄNDERT HAT — die vier Grenzen, die ben benannt hat.
// ================================================================================================
//
//   (C1) `readdirSync` war NICHT rekursiv. Ein neues Unterverzeichnis unter `routes/` blieb
//        unsichtbar, solange die Untergrenze anderweitig erfüllt war. → `dateien()` steigt ab.
//
//   (C2) `ts.createSourceFile` lag in `try/catch`, aber `parseDiagnostics` wurde nicht geprüft —
//        und `createSourceFile` WIRFT bei kaputter Syntax gar nicht. Eine defekte Routendatei wäre
//        still als „0 Routen" durchgelaufen. → `parseFehler()`, sichtbar kalibriert.
//
//   (C3) `PRAEDIKAT` prüfte nur, ob IRGENDEIN Name des Prädikats im Baum vorkommt. Das beweist
//        keine PFADDOMINANZ — genau deshalb bestanden die vier Fail-open-Zweige aus mega74 BEI
//        GRÜNEM SAMMLER. → `bedingterSchutz()`, kalibriert an den beiden Bauformen, die dort
//        wirklich standen, samt Gegenproben für die fail-closed Formen.
//
//   (C4) `PRAEDIKAT_IM_MODUL` prüfte nur die Erwähnung IRGENDWO in derselben Datei — und die
//        Namensliste enthielt dateilokale Torwachen (`urteile`, `sichtbaresKoOder404`), denen der
//        Sammler ihren NAMEN glaubte. Beides ist weg: lokale Helfer werden über ihren RUMPF
//        aufgelöst (`lokaleHelfer`), die Namensliste trägt nur noch die echten Exporte aus
//        sichtbarkeit.ts. `PRAEDIKAT_IM_MODUL` hat damit keinen Träger mehr und ist entfallen.
//
// BENANNTE BLINDHEIT (es gibt sie immer; verschwiegen wird sie zur Falle):
//   · Ein Pfad, der zur Laufzeit zusammengesetzt wird (`app.get(BASIS + "/x")`), ist kein Fund —
//       der Zähler in (2) schlägt dann aber an, weil der Textlauf ihn sieht und der Syntaxbaum
//       nicht. Genau dafür ist er da.
//   · `DIENST_FILTERT` und `KEIN_KO_INHALT` sind LESEURTEILE eines Menschen, keine Messungen. Sie
//       nennen ihre Fundstelle, damit der nächste Leser sie nachschlagen kann — mehr nicht. Nach
//       mega76 tragen sie nur noch Wege, die KEINEN Bestand aggregieren; die sechs Aggregate, die
//       ben in sammel72 widerlegt hat, stehen jetzt unter `PRAEDIKAT` und damit unter Messung.
//   · Die Dominanzprüfung (C3) ist SYNTAKTISCH, keine Datenflussanalyse. Sie fängt die zwei
//       Formen, an denen dieses Projekt zweimal gescheitert ist; sie beweist nicht, dass jeder
//       denkbare Rückgabepfad durch das Prädikat läuft. Das bleibt die ehrliche Restgrenze.
//   · Der Sammler prüft die REGISTRIERUNG, nicht die Antwort. Dass eine Route mit `darfSehen`
//       wirklich 404 antwortet, belegen die Draht-Tests in mega74-lesepfad-vertraulich.test.ts,
//       mega74-anhang-vertraulich.test.ts, mega74-nebenwege-vertraulich.test.ts und —
//       für den Fall OHNE Schutzabhängigkeit — mega76-schutz-erzwungen.test.ts.
//   · Routen ausserhalb `services/app` (etwa `services/auth/src/routes.ts`) sind nicht Gegenstand:
//       sie geben keine Wissensobjekte aus. Das ist ein Urteil, keine Messung.
//       → ÜBERHOLT durch R-1175 (s. unten).
//
// ================================================================================================
// R-1175 (aufnahme:20260922:gesamt-rechte-inventar) — DIE GRUNDMENGE KOMMT AUS DEM SERVER.
// ================================================================================================
//
// Die Originalanforderung: „Ein Prüfwerkzeug erhebt selbst alle Wege … Was es nicht lesen kann,
// meldet es rot mit Datei und Zeile. Es folgt ausdrücklich keiner handgepflegten Dateiliste."
// Gemessen am Stand 41ba0b7f hielt der Sammler das an drei Stellen nicht:
//
//   (R1) DIE DATEIMENGE war eine Verzeichniswahl (`routes/**` plus `build-app.ts`) und die
//        Ausnahme `services/auth` ein Urteil. `services/app/src/web-static.ts:89` registriert eine
//        Route und lag ausserhalb. → Die Dateien kommen jetzt ZUSÄTZLICH aus `routenquellen()`
//        (schnittstellenErhebung.ts): jede Produktdatei unter `services/**`, in der etwas wie eine
//        Registrierung steht. Die 23 Anmelde- und Kontowege sind damit Funde mit eigenem Urteil.
//   (R2) EIN KONSTANTENPFAD war kein Fund — und der Textlauf schlug nicht an, weil er ein Literal
//        verlangt (`routes/naechster-schritt-entwurf.ts:88`, `web-static.ts:89`). → Eine Konstante
//        derselben Datei wird aufgelöst; was an `app.<methode>(…)` hängt und sich nicht auflösen
//        lässt, ist ROT mit Datei und Zeile. Die Zeile oben „der Zähler in (2) schlägt dann aber
//        an" stimmte für `app.get(BASIS + "/x")` gerade NICHT: der Textlauf verlangt `("/`.
//   (R3) DER ZÄHLER meldete `datei:1` und nur einen Überschuss in der Summe. → Jede Stelle, die
//        der Textlauf sieht und der Syntaxbaum nicht, steht einzeln mit ihrer Zeile da.
//
// Die übrigen benannten Grenzen oben (Dominanz syntaktisch, Leseurteile sind Leseurteile, Prüfung
// der Registrierung und nicht der Antwort) gelten unverändert; die der Erhebung selbst stehen im
// Kopf von schnittstellenErhebung.ts.
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";
import { REPO_WURZEL } from "../support/repoPfad";
import {
  erhebeRegistrierungen,
  pfadVon,
  routenquellen,
  serverInstanzen,
  textlaufLuecken,
  zeichenkettenKonstanten,
} from "./schnittstellenErhebung";

const ROUTES_DIR = "services/app/src/routes";
const KOMPOSITIONSWURZEL = "services/app/src/build-app.ts";

// Die HTTP-Methoden, die Fastify kennt. Bewusst alle — nicht nur `get`: ein Leseweg in
// POST-Kleidung (`/api/ask`, `/api/check-text`) ist genauso ein Leseweg.
const METHODEN = new Set(["get", "post", "put", "delete", "patch", "all", "head", "options"]);

// Die Namen, die die EINE Entscheidung aus Block A tragen — und AUSSCHLIESSLICH sie: das sind die
// Exporte aus services/app/src/sichtbarkeit.ts, nichts sonst.
//
// AUFTRAG-mega76 BLOCK C: hier standen bis mega76 zusätzlich `sichtbaresKoOder404`, `urteile` und
// `sichtbareZuweisungenFuer` — dateilokale Torwachen, denen der Sammler ihren NAMEN glaubte. Genau
// das ist bens Einwand: eine Liste, die die eigene Annahme wiederholt, prüft nicht das System. Sie
// sind draussen; stattdessen löst der Sammler lokale Helfer jetzt über ihren RUMPF auf (s.
// `lokaleHelfer`). Eine Torwache zählt damit nur noch, wenn sie das Prädikat wirklich ruft.
const PRAEDIKAT_NAMEN =
  /^(darfSehen|sichtbareFuer|sichtbarkeitsfilterFuer|beurteileAnhang|paarSichtbar|sichtbarePaare|sichtbareEintraege)$/;

type Urteil =
  // Die Registrierung nennt das Prädikat aus Block A. NACHGEPRÜFT.
  | "PRAEDIKAT"
  // Nur Rollen, die Vertrauliches ohnehin sehen dürfen, erreichen die Route. NACHGEPRÜFT.
  | "KURATORENTOR"
  // Ein Dienst filtert. Seit Nacharbeit 2 NACHGEPRÜFT: `kette`/`entscheidung` (oder `weiterleitung`)
  // werden im Syntaxbaum nachgegangen; die Begründung ist nur noch Erläuterung.
  | "DIENST_FILTERT"
  // Gibt keinen Inhalt eines Wissensobjekts aus. LESEURTEIL.
  | "KEIN_KO_INHALT"
  // Gibt nur eigenen/übergebenen Bestand aus (Entwürfe, eigene Zähler). LESEURTEIL.
  | "EIGENER_BESTAND";

interface Eintrag {
  urteil: Urteil;
  /** Bei KURATORENTOR: das Recht, das die Route wirklich fordern muss. */
  recht?: string;
  /** Begründung — bei den LESEURTEILEN mit Fundstelle. */
  grund: string;
  /**
   * NACHARBEIT 2 (Befund ben, R-1175): bei DIENST_FILTERT der NACHPRÜFBARE Weg zur Entscheidung.
   * Die Registrierung ruft `kette[0].funktion`, jedes Glied ruft das nächste, das letzte ruft
   * `entscheidung`. Ohne Kette und Entscheidung — oder wenn ein Glied fehlt — ist der Eintrag rot.
   */
  kette?: readonly Glied[];
  entscheidung?: string;
  /**
   * NACHARBEIT 3 (Befund ben, R-1175): die Entscheidung wird an der ROUTE gebildet und als Filter in
   * den Dienst gereicht. Dann muss (a) die Registrierung `entscheidung` AUFRUFEN und (b) das letzte
   * Glied den übergebenen Filter unter diesem Namen AUFRUFEN — die Entscheidung muss also gebildet
   * UND angewendet werden.
   */
  anwendung?: string;
  /** Statt einer Kette: die Registrierung reicht an diese (selbst verfolgte) Route weiter. */
  weiterleitung?: string;
}

interface Glied {
  datei: string;
  funktion: string;
  /**
   * NACHARBEIT 5 (Befund ben, R-1175): WO der Filter in dieses Glied hineinkommt — Argument-Index
   * und bei einem Objektparameter die Eigenschaft. Bei `anwendung` Pflicht für jedes Glied: die
   * Route muss an dieser Stelle die zentrale Entscheidung ÜBERGEBEN, jedes Glied reicht seinen
   * Parameter an derselben Stelle des nächsten weiter, das letzte ruft ihn auf.
   */
  filter?: { index: number; eigenschaft?: string };
}

/**
 * Die EINZIGEN zulässigen Entscheidungen eines wissensführenden Dienstwegs: die Prädikate aus
 * `services/app/src/sichtbarkeit.ts` und die Naht des Wissensnetzes, die die Kompositionswurzel mit
 * genau dieser Policy schliesst (`policyFuer`, `policyNahtSchliessen`).
 *
 * NACHARBEIT 3 (Befund ben): bis hierher standen daneben die Vertraulichkeitsregeln
 * (`isConfidential`/`dropConfidential`/`redactGapForViewer`) als gleichwertig, und eine Liste
 * `NUR_VERTRAULICHKEITSREGEL` erklärte elf Wege ohne die eine Sichtbarkeitsentscheidung für
 * bestanden. Beides ist entfernt: R-1175 verlangt DIE EINE Entscheidung. Die zehn wissensführenden
 * Wege sind im Produkt angebunden (Vertraulichkeitssperren bleiben dort ZUSÄTZLICH bestehen);
 * `GET /api/gaps` gibt keinen Wissensobjekt-Inhalt aus und ist neu als KEIN_KO_INHALT beurteilt.
 */
const ZENTRALE_ENTSCHEIDUNGEN = new Set([
  "darfSehen",
  "sichtbareFuer",
  "sichtbarkeitsfilterFuer",
  "beurteileAnhang",
  "paarSichtbar",
  "sichtbarePaare",
  "sichtbareEintraege",
  "policyFuer",
]);

// ================================================================================================
// DAS REGISTER — EIN URTEIL JE ROUTE.
// ================================================================================================
const TEAMFRAGE: Eintrag = {
  urteil: "DIENST_FILTERT",
  kette: [
    { datei: "services/app/src/teamassistenten.ts", funktion: "fragen" },
    { datei: "services/app/src/teamassistenten-wissen.ts", funktion: "fragen" },
    { datei: "services/app/src/teamassistenten-wissen.ts", funktion: "lade" },
    { datei: "services/app/src/teamassistenten-wissen.ts", funktion: "lesbar" },
  ],
  entscheidung: "darfSehen",
  grund:
    "Teammitgliedschaft und aktive Assistentenfassung begrenzen den Aufruf. Der Wissensdienst liest die ausgewählten Artikel im Rechtekontext des fragenden Kontos und prüft zitierte Versionen vor der Rückgabe erneut.",
};

function laufMitQuellen(einstieg: "starten" | "lesen" | "weiter"): Eintrag {
  const lauf = "services/app/src/teamworkflow-lauf.ts";
  const assistent = "services/app/src/teamassistenten.ts";
  const wissen = "services/app/src/teamassistenten-wissen.ts";
  return {
    urteil: "DIENST_FILTERT",
    kette: [
      ...(einstieg === "lesen" ? [] : [{ datei: lauf, funktion: einstieg }]),
      { datei: lauf, funktion: "lesen" },
      { datei: lauf, funktion: "bindung" },
      { datei: assistent, funktion: "workflowBindung" },
      { datei: assistent, funktion: "quellen" },
      { datei: wissen, funktion: "quellstand" },
      { datei: wissen, funktion: "lade" },
      { datei: wissen, funktion: "lesbar" },
    ],
    entscheidung: "darfSehen",
    grund:
      "Die Laufansicht schützt die Entscheidung und den bisherigen Verlauf mit der weiterhin freigegebenen Assistentenfassung, den aktuellen Rechten und den gebundenen Wissensfassungen.",
  };
}

function ergebnisMitQuellen(
  einstieg: "pruefliste" | "lesen" | "vorschlagen" | "entscheiden",
): Eintrag {
  const datei = "services/app/src/teamworkflow-wissen.ts";
  return {
    urteil: "DIENST_FILTERT",
    kette: [
      { datei, funktion: einstieg },
      ...(einstieg === "pruefliste" ? [{ datei, funktion: "lesen" }] : []),
      { datei, funktion: "basis" },
    ],
    entscheidung: "darfSehen",
    grund:
      "Das Team sieht einen Vorschlag und seine Belege erst nach Prüfung der Mitgliedschaft und der Leserechte an den gebundenen Wissensquellen.",
  };
}

const REGISTER: Record<string, Eintrag> = {
  "POST /api/office/word-quellenbindungen": {
    urteil: "EIGENER_BESTAND",
    grund:
      "Die Antwort quittiert nur IDs und Fassung der selbst angelegten Bindung. Der Dienst prüft Leserecht und Belegstelle an der freigegebenen Quelle.",
  },
  "GET /api/office/word-quellenbindungen/:documentId": {
    urteil: "DIENST_FILTERT",
    kette: [
      { datei: "services/app/src/routes/word-quellenbindung-routes.ts", funktion: "published" },
      { datei: "services/app/src/routes/word-quellenbindung-routes.ts", funktion: "permitted" },
    ],
    entscheidung: "darfSehen",
    grund:
      "Die Route liest nur eigene Dokumentbindungen. Lebende Fassung und historischer Beleg benötigen die heutigen Gruppen- und Objektleserechte.",
  },
  "POST /api/office/word-quellenbindungen/:documentId/:stepId/uebernehmen": {
    urteil: "EIGENER_BESTAND",
    grund:
      "Die Quittung enthält IDs und Fassung der eigenen Bindung nach erneuter Prüfung der Quelle, beider Fassungen und des bestätigten Textwechsels.",
  },
  "GET /api/kos/:id/word-checklisten": {
    urteil: "DIENST_FILTERT",
    kette: [
      { datei: "services/app/src/routes/word-quellenbindung-routes.ts", funktion: "permitted" },
    ],
    entscheidung: "darfSehen",
    grund:
      "Der Prüfer braucht Quellenrecht und den Freigabeweg des Space. Private Verwendungen zeigen nur ihre Quellpassage; nur ausdrücklich geteilte Dokumentbezeichnungen sind für andere sichtbar.",
  },
  "POST /api/kos/:id/word-checklisten": {
    urteil: "KEIN_KO_INHALT",
    grund:
      "Die Antwort enthält nur die Revision des Prüferentscheids. Der gebundene Quelltext wird innerhalb der Route gegen alte und neue Fassung sowie den Prüferkreis geprüft.",
  },
  "GET /api/teamworkflows/wissenspruefungen": ergebnisMitQuellen("pruefliste"),
  "GET /api/teamworkflows/:id/laeufe/:laufId/ergebnisse/:ergebnisId/wissensvorschlag":
    ergebnisMitQuellen("lesen"),
  "POST /api/teamworkflows/:id/laeufe/:laufId/ergebnisse/:ergebnisId/wissensvorschlag":
    ergebnisMitQuellen("vorschlagen"),
  "POST /api/teamworkflows/:id/laeufe/:laufId/ergebnisse/:ergebnisId/wissensvorschlag/entscheiden":
    ergebnisMitQuellen("entscheiden"),

  "GET /api/teamworkflows/:id/laeufe": {
    urteil: "KEIN_KO_INHALT",
    grund:
      "Die Liste der Vorgänge enthält nach der Prüfung des Teamzugangs nur Laufkennungen, Fassungen, Status, Position, Startkonto und Zeitstand.",
  },
  "POST /api/teamworkflows/:id/laeufe": laufMitQuellen("starten"),
  "GET /api/teamworkflows/:id/laeufe/:laufId": laufMitQuellen("lesen"),
  "POST /api/teamworkflows/:id/laeufe/:laufId/weiter": laufMitQuellen("weiter"),
  "GET /api/teamworkflows": {
    urteil: "KEIN_KO_INHALT",
    grund:
      "Liste der zum angemeldeten Konto gehörenden Teams und Workflow-Metadaten, ohne Artikeltext.",
  },
  "GET /api/teamworkflows/:id": {
    urteil: "EIGENER_BESTAND",
    grund:
      "Mitglieder erhalten den freigegebenen Ablauf ihres Teams. Nur die verantwortliche Person mit Bearbeitungsrecht erhält ihren Entwurf und ihre Probedaten.",
  },
  "POST /api/teamworkflows": {
    urteil: "EIGENER_BESTAND",
    grund: "Die berechtigte Person legt innerhalb ihres Teams eine eigene Workflowdefinition an.",
  },
  "PUT /api/teamworkflows/:id": {
    urteil: "EIGENER_BESTAND",
    grund: "Die verantwortliche Person ändert ihren eigenen Entwurf in der erwarteten Revision.",
  },
  "DELETE /api/teamworkflows/:id": {
    urteil: "KEIN_KO_INHALT",
    grund:
      "Der erfolgreiche Löschaufruf für einen eigenen unveröffentlichten Entwurf liefert keinen Inhalt.",
  },
  "POST /api/teamworkflows/:id/pruefen": {
    urteil: "EIGENER_BESTAND",
    grund:
      "Die verantwortliche Person erhält ihren Entwurf mit dem Ausgang der Testschritte. Quelleninhalte sind kein Bestandteil der Prüfübersicht.",
  },
  "POST /api/teamworkflows/:id/freigeben": {
    urteil: "EIGENER_BESTAND",
    grund:
      "Die Veröffentlichung einer geprüften Fassung liefert die eigene Definition und den Freigabestand.",
  },
  "POST /api/teamworkflows/:id/zurueckziehen": {
    urteil: "EIGENER_BESTAND",
    grund: "Der Rückzug der aktiven Teamfassung gibt die Autorenansicht zurück.",
  },
  "GET /api/teamassistenten": {
    urteil: "KEIN_KO_INHALT",
    grund:
      "TeamassistentDienst.liste und sicht geben Teamnamen, Assistentennamen und Versionsmetadaten für berechtigte Mitglieder oder Autoren aus.",
  },
  "GET /api/teamassistenten/:id": {
    urteil: "EIGENER_BESTAND",
    grund:
      "TeamassistentDienst.lesen und sicht zeigen dem Autor seine Definition, Beispiele und Prüfurteile. Mitglieder sehen nur die veröffentlichte Kurzansicht.",
  },
  "POST /api/teamassistenten": {
    urteil: "EIGENER_BESTAND",
    grund:
      "TeamassistentDienst.anlegen prüft Teamzugehörigkeit und freigegebene Quellen und gibt den eigenen Entwurf zurück.",
  },
  "PUT /api/teamassistenten/:id": {
    urteil: "EIGENER_BESTAND",
    grund:
      "TeamassistentDienst.speichern bindet den Entwurf an Autor, Team und Revision und prüft die gewählten Quellen erneut.",
  },
  "DELETE /api/teamassistenten/:id": {
    urteil: "KEIN_KO_INHALT",
    grund:
      "TeamassistentDienst.loeschen entfernt nur einen eigenen, nie veröffentlichten Entwurf und antwortet ohne Inhalt.",
  },
  "POST /api/teamassistenten/:id/pruefen": {
    urteil: "EIGENER_BESTAND",
    grund:
      "TeamassistentDienst.pruefen liefert dem Autor für seine Beispiele jeweils das erwartete und tatsächliche Urteil. Die Antwort enthält keine Textauszüge aus Wissensartikeln.",
  },
  "POST /api/teamassistenten/:id/freigeben": {
    urteil: "EIGENER_BESTAND",
    grund:
      "TeamassistentDienst.freigeben überprüft bestandene Prüfung und Quellfassungen. Zurückgegeben wird die Autorenansicht.",
  },
  "POST /api/teamassistenten/:id/zurueckziehen": {
    urteil: "EIGENER_BESTAND",
    grund:
      "TeamassistentDienst.zurueckziehen prüft Eigentümer und Team und gibt den eigenen Entwurfsstand zurück.",
  },
  "POST /api/teamassistenten/:id/fragen": TEAMFRAGE,
  "POST /api/office/teamassistenten/:id/fragen": TEAMFRAGE,
  "GET /api/me/klara/notizen/:id/wissen/stand": {
    urteil: "DIENST_FILTERT",
    kette: [{ datei: "services/app/src/klara-wissensuebernahme.ts", funktion: "beitragsstand" }],
    entscheidung: "darfSehen",
    grund:
      "Der Dienst bindet die Notiz und ihre Herkunft an das Sitzungskonto. Beim Nachlesen der Übernahme und der Regelvorschläge prüft er heutige Leserechte. Für entzogene Ziele gibt er nur die eigene Notizfassung mit neutralem Stand aus.",
  },
  "POST /api/me/klara/notizen/:id/wissen/pruefen": {
    urteil: "DIENST_FILTERT",
    kette: [
      { datei: "services/app/src/klara-wissensuebernahme.ts", funktion: "pruefe" },
      { datei: "services/app/src/klara-wissensuebernahme.ts", funktion: "original" },
    ],
    entscheidung: "darfSehen",
    grund:
      "Wissensprüfung POST /api/me/klara/notizen/:id/wissen/pruefen (klara-wissen-routes.ts:33–49): Der Schleifenhandler verlangt requirePermission(ko.create) und ruft für diesen Zweig nur dienst.pruefe(u,id); fassung/ziel aus dem Körper werden hier nicht als Prüfvorgabe genutzt. KlaraWissensDienst.pruefe (klara-wissensuebernahme.ts:150–203) liest zuerst original(user,id). original(:122–149) holt die eigene Notiz über hole(user.id,id) aus dem konkret verdrahteten QuellgeschuetzteKlaraNotizen-Port und verlangt ko.get/darfSehen für jede deklarierte Herkunfts-/Objekt- und gegebenenfalls durch antwortQuellen belegte Antwortquelle; sonst404. Die Komposition build-app.ts:2112–2145/6267–6277 entspricht dem bereits gebundenen Notiz-/Importweg. Unvollständige Besprechungsverarbeitung sperrt mit409. Danach liest pruefe die Notizquellen nochmals und nimmt nur Objekte mit derselben gespeicherten Quellfassung in die Bindungsmap auf; diese zweite Schleife wiederholt darfSehen nicht selbst. Bei unverändertem Importtextabdruck werden nur als behauptung bezeichnete Herkunftsaussagen verbunden; sonst bzw. ohne solche Herkunft wird der Notizinhalt verwendet. bindungsQuelleAus und bindeAussagen (services/ask/src/aussage-fundstellen.ts:173–190/674–748) können aus der KO-Kernaussage und gespeicherten Quellen-Auszügen konkrete Passagen mit Kontext, Kennung/Fassung, Fingerabdruck, Originalautorkennung bzw. Herkunftsdaten bilden; bodyText wird hier undefined übergeben. Dies ist echter Quellinhalt und nicht bloß eigener Notiztext oder Metadaten. Daher DIENST_FILTERT mit genau kette pruefe→original in klara-wissensuebernahme.ts und entscheidung darfSehen. Der bestehende Wächter verfolgt Aufrufnamen syntaktisch, keinen Datenfluss-, Dominanz- oder Atomizitätsbeweis. Der Referenzdienst erhält beleg, antwortRolle:undefined, Akteur/Notizkennung und Leser mit ko.get; fassung liefert statement/sources nur bei gleicher aktueller Fassung und darfSehen, imPapierkorb liefert undefined, zentraler Filtercallback ist darfSehen(user,ko). ReferenzPruefdienst.pruefe/sicherLauf/lauf (referenz-pruefung.ts:856–897/979–1173) löst Fundstellen technisch mit heutigen Rechten auf, verwirft unzugängliche/ungültige Fundstellen für sein eigenes Ergebnis und behandelt Fehler als nicht_pruefbar. Verdrahtung build-app.ts:5688–5753 an reasoner.referenzPruefer; dessen service.ts:3160–3167 liefert ohne administrativ konfigurierte Liste nicht_eingerichtet, sonst bei antwortRolle undefined antwortmodell_unbekannt, bevor ein Prüfmodell gewählt wird. In diesem konkreten Pfad entsteht somit kein Modellaufruf; das ist eine statische Codefolgerung, keine ausgeführte Probe. Abschluss liefert Zustände/Gründe, Kennungs-/Bindungsmetadaten, Hinweise und Messung; globaleAktualitaet ist nicht_behauptet. Er kann die bestehende asynchrone Audit-Protokollierung anstoßen (abhängig vom Grund), deren Fehler abgefangen werden; keine garantierte Protokollpersistenz und kein insgesamt schreibfreier Produktweg behauptet. pruefe ruft am Ende original(user,id) erneut auf und gibt fassung der zuerst gelesenen Notiz, den ursprünglichen beleg, ergebnis und herkunftUnveraendert zurück. Der ursprünglich gebaute Beleg wird nicht durch den technisch bereinigten Referenzbeleg ersetzt. Die letzte original-Lesung prüft die dann gelesene Notiz und deren Quellen; ihr Rückgabewert wird nicht mit Anfangsnotizfassung, Inhaltsabdruck oder allen gebundenen Anfangsquellen verglichen. Keine gemeinsame Rechte-/Versionsmomentaufnahme, durchgängige Atomizität oder allgemeine Widerrufsparität behauptet; Herkunftsangaben bleiben Nutzerangaben, U4/Kopienrest offen. Keine Notiz-/KO-Anlage, Übernahme, Vorlagenprüfung, fachliche Freigabe oder globale Wahrheits-/Aktualitäts-/Lizenzzusage aus diesem Urteil. Nur statische Quellzuordnung und bestehender Dienstkettenwächter; kein tatsächlicher Prüf-/Notiz-/KO-/Hash-/Fundstellen-/Referenz-/Audit-/API-/DB-/Modell-/Office-/Hostaufruf in diesem Auftrag. Nur vier Registermetadatenfelder ergänzt; Produkt/Policy/Parser/Prädikate/Assertions/Definitionen/Kriterien/Version unverändert, WOPI-Fragen offen.",
  },
  "POST /api/me/klara/notizen/:id/wissen/vorschau": {
    urteil: "EIGENER_BESTAND",
    grund:
      "Wissensvorschau POST /api/me/klara/notizen/:id/wissen/vorschau (klara-wissen-routes.ts:33–49): Der Schleifenhandler verlangt requirePermission(ko.create) und ruft nur dienst.vorschau(u,id,x.fassung,wissensZiel(x.ziel)). wissensZiel (klara-wissensziel.ts:39–65) normalisiert Artikel-/Space-Ziel, bewusst gewählte Sichtbarkeit, Wissensart, Kategorie/Bedingungen und optionale Vorlagenkennung/Fassung; keine pauschale Zurückweisung beliebiger Zusatzfelder behauptet. vorschau (klara-wissensuebernahme.ts:205–314) verlangt can(role,ko.create), liest original(user,id) der eigenen Notiz und sperrt unvollständige Besprechungsverarbeitung, abweichende Notizfassung und geänderten Import-Textabdruck. original/quellen(:122–149) und der konkret eingebundene QuellgeschuetzteKlaraNotizen-Port prüfen Konto und deklarierte Herkunfts-/Objekt-/ggf.Antwortquellen wie im gebundenen Importweg; build-app.ts:2112–2145/6267–6277. Space-Ziele brauchen vorhandenen lesbaren Space und Schreibrecht. Für jede Notizquelle wird ko.get/darfSehen verlangt; deklarierte Nicht-Antwortquellen müssen dieselbe Fassung haben, Antwortbelegquellen dürfen eine neuere Fassung besitzen. Alle Quellen müssen intern sein, ohne einschränkende/unvollständige Quellleser und ohne abweichenden Space, sonst403; keine Deklassifizierung eines Auszugs. Das ist der vorhandene enge Weitergabeschutz, keine allgemeine Lizenz-/Herkunftsvollständigkeitsprüfung. Der Dienst baut nur einen vorgeschlagenen CreateKoInput aus eigenem Notiztitel, abgeleiteter Kernaussage, HTML-escaped eigenem Inhalt/offenen Fragen/Herkunftsangaben, Kennungs-/Fassungslinks, gewähltem Ziel und eigenem Autor. Import-Metadaten werden als Angaben ohne automatische fachliche Bestätigung gekennzeichnet; eine als Nutzerentscheidung bezeichnete Person wird nicht verifiziert. Keine Titel/Aussagen der gelesenen Herkunfts-KOs in diesen Vorschlag übernommen. Vorlagenport.pruefe wird mit vorgeschlagenem bodyHtml/Kategorie/leeren Tags, Nutzer und Space aufgerufen; bei nicht ok Fehlantwort. Der konkret verdrahtete vorlagenEinreichung-Port (build-app.ts:5032–5058; vorlagen.ts:1847–1938) normalisiert den Bezug, prüft gewählte Vorlagenfassung und heutige Vorlagensichtbarkeit, Space-Zugang/Archivierung/Schreibrecht und ruft pruefeAngaben mit vorhandenen Pflichtvorgaben/Begriffen auf. Erfolgsbezug ist nur id/version/spaceId oder null (VorlagenBezug1164–1193); keine Vorlage oder deren Text wird zurückgegeben. Der Vorschauweg ruft weder sperre/halte/vermerke noch ko.create, Notizschreiben, Übernahme, fachliche Freigabe oder den separaten Referenzprüfweg auf. Rückgabe enthält notizId,Fassung,original,offeneFragen,Herkunft,ziel,erlaubte Space-Metadaten,verantwortlich,festen Kontoregeltext,Operationsstempel,input und normalisierten Bezug. EIGENER_BESTAND als eigene Notiz und daraus vorbereiteter Beitrag mit Zielmetadaten, kein gespeicherter gemeinschaftlicher KO und keine reine Metadatenantwort. Stempel über Note/Ziel/Spaceversion/Rolle/Input ist der vorhandene Vorschauwert, keine hier geprüfte Signatur/Authentizität oder Zusage eines später erfolgreichen Schreibens. Quellen-, Ziel-, Vorlagen- und Rollenlesungen laufen nacheinander; kein abschließender original-/nochAktuell-Aufruf oder gemeinsam gehaltener Schreib-/Auslieferungsschutz in diesem Vorschauweg. Keine fortlaufende Rechte-/Versionsatomizität, historische Rechte-/Widerrufsparität, Herkunftswahrheit oder fachliche Richtigkeit abgenommen; U4/Kopien und WOPI-Fragen offen. Nur statische Zuordnung der Erfolgsantwort und benannte Vorbedingungen, kein neuer Dienstkettennachweis/Produkt-/Vorlagenqualitäts-/PG-/Hostabschluss. Keine echte Vorschau, Notiz/Quelle/Space/Vorlage, Text-/Hash-/Operationsstempel-/Referenz-/API-/DB-/Modell-/Office-/Hostprobe ausgeführt. Nur urteil/grund ergänzt; Produkt/Policy/Parser/Prädikate/Assertions/Definitionen/Kriterien/Version unverändert.",
  },
  "POST /api/me/klara/wissen/import": {
    urteil: "EIGENER_BESTAND",
    grund:
      "Wissensimport POST /api/me/klara/wissen/import (klara-wissen-routes.ts:23–32): requireUser bindet das Sitzungskonto an importiere(u,body); Antwort ist dessen {notiz,wiederholt},201 neu/200 wiederholt. KlaraWissensDienst.importiere (klara-wissensuebernahme.ts:60–120) liest einen Objektkörper, Inhalt bis20000 Zeichen, Projekt/Abschnitt/Antwortfassung und eine begrenzte Aussagenliste; Aussagewortlaut muss im gewählten Inhalt vorkommen, deklarierte Quellen tragen positive ganzzahlige Fassungen. text/liste/objekt (klara-wissensziel.ts:22–37) prüfen die verwendeten Werte, verbieten aber nicht pauschal zusätzliche Eingabefelder. Eine angegebene vorherigeNotiz wird vorab über original(user,id) im eigenen Konto geprüft. Herkunft mit Anbieter/Modell, Textabdruck und Aussagen kommt aus diesen Angaben, kein unabhängiger Beleg eines echten externen Gesprächs oder vollständiger Herkunft. Der Vorgangsschlüssel bildet die vorhandene Herkunft mit vorherigeNotiz:null ab; Titel gehört nicht dazu. ZuVorgang(user.id,vorgang) kann früh die bereits gespeicherte eigene Notiz mit wiederholt:true zurückgeben, noch vor dem Titel-/Neuanlagezweig und ohne separaten original-Aufruf an dieser Stelle. Deshalb keine vollständige Eingabegleichheits-/Titel-/Vorgänger-Idempotenz behaupten. Neuanlage über KlaraNotizDienst.lege(:513–625) mit kontoId=user.id, Weg ausschnitt, begrenztem Titel/Inhalt, festem Markierungsrücklink auf /start und Herkunft als serverseitig übergebenem Dienstparameter; eigene ID/Zeit/Fassung1, keine Übernahme beliebiger Client-Eigentumsfelder. Anschließend original(user,ergebnis.notiz.id), das hole(user.id,id) verlangt und alle genannten Herkunftsquellen über ko.get/darfSehen prüft (:122–149), sonst404. Quellen enthalten deklarierte Aussagenquellen, vorhandenen KO-Objektbezug und gegebenenfalls Antwortbelegquellen; Import erzeugt hier keinen Gesprächsantwortbezug. Der konkret eingebaute Notizport ist QuellgeschuetzteKlaraNotizen (build-app.ts:2112–2145/6267–6277, klara-wissen-quellschutz.ts:15–38): sowohl früher zuVorgang-Readback als auch hole/lege laufen durch lesbar. WissensHerkunft macht die Notiz quellengebunden (klara-notiz.ts:77–83); der verdrahtete erlaubt-Port verlangt genehmigtes Eigentümerkonto, aktualisiert Spaces und liest jede deklarierte Aussagenquelle mit darfSehen. Auch der frühe Wiederholungszweig ist damit heute quellengefiltert, obwohl er original nicht erneut aufruft. InMemory hole/zuVorgang(:149–156) und Pg(:245–258) binden Konto; lege bindet Vorgang je Konto, bei gleichzeitigem Insert vorhandener Wiederholungsvergleich statt Überschreiben (:609–640, PG282–308). Ausgabe enthält die ganze eigene Notiz einschließlich Titel/Inhalt/Rücklink/Herkunftsangaben/Zeit/Fassung und eigener Konto-ID; daher EIGENER_BESTAND, keine reine Metadaten- oder neue gemeinschaftliche KO-Antwort. Dieser Import ruft weder ko.create noch die spätere Vorschau/Referenz-/Modellprüfung/Übernahme/Vorlage auf. Quellfilter betreffen die deklarierten Bezüge; keine Vollständigkeits-/Wahrheitsprüfung fremder Herkunft, Gleichheit deklarierter und heutiger Quellfassung, Lizenz-/Fachprüfung oder Bereinigung kopierter Inhalte. Genehmigung im Wrapper ist keine erneute umfassende Ablaufprüfung; original nutzt den übergebenen Nutzer für seine zusätzlichen KO-Prüfungen. Keine abschließende gemeinsame nochAktuell-/Quellen-/Schreib-/Auslieferungsatomizität; Schreiben und nachfolgender Originalreadback sind getrennt, spätere Fehlantwort belegt keinen Rollback. U4/Kopien/Widerrufsrest und WOPI-Fragen offen. Nur statische Codezuordnung dieses eigenen Importergebnisses, keine Import-/Idempotenz-/Quoten-/CAS-/PG-/Produktabnahme. Kein echter Text/Import/Quelle/Konto-/Rechte-/Hash-/API-/DB-/Modell-/Office-/Hostlauf ausgeführt. Nur urteil/grund ergänzt; Produkt/Policy/Parser/Prädikate/Assertions/Definitionen/Kriterien/Version unverändert.",
  },
  "GET /api/me/klara/normereignisse/:id/fachoptionen": {
    urteil: "DIENST_FILTERT",
    entscheidung: "darfSehen",
    kette: [
      { datei: "services/app/src/klara-normereignisse-dienst.ts", funktion: "fachoptionen" },
      { datei: "services/app/src/klara-fristen-quellen.ts", funktion: "lies" },
    ],
    grund:
      "Normfachoptionen GET /api/me/klara/normereignisse/:id/fachoptionen (klara-normereignis-routes.ts:125–138): requirePermission(ko.validate) bindet user.id und eigene Normkennung an dienst.fachoptionen; Antwort ausschließlich {fassungen:…}. fachoptionen (klara-normereignisse-dienst.ts:925–973) verlangt erneut heutigen Nutzer über quellen.nutzer und can(role,ko.validate), sonst403; sicht(kontoId):694–696 liefert stand(kontoId).normen, darin muss genau diese eigene heute quellenlesbare Normgeschichte liegen, sonst404. stand(:870–922) liest nur den kontoId-gebundenen Fristenbestand und prüft alle normQuellen; Annahmen nur mit beiden heute lesbaren KO-Referenzen. Für Fachoptionen bildet der Dienst die kanonische Zuordnung Norm plus Kennung und durchläuft intern ko.list({}). Ein Kandidat bleibt nur bei gespeicherter Zuordnung und erfolgreichem quellen.lies(user,wissensobjekt,k.id); danach ko.get(k.id) und weiterhin dieselbe Normzuordnung erforderlich. Konkreter KlaraFristenQuellen.lies(:74–209) aktualisiert Nutzer/Spaces und verwirft Wissensobjekte ohne darfSehen am heutigen KO. Verdrahtung build-app.ts:4362–4371/6350. DIENST_FILTERT mit Kette fachoptionen→lies und Entscheidung darfSehen. Der Dienst liest die Version-Snapshots und den aktuellen KO sowie dessen Auditbelege. Eine angebotene Fassung braucht einen passenden koVersion-Beleg mit den vorhandenen fachlichen Validierungsaktionen bzw. ko.rated/up; bei vorhandenem Annahme-/Validierungsref zusätzlich gleiche auditSeq/auditHash. Ohne Referenz ist nur eine historische Fassung zulässig; die aktuelle Option verlangt außerdem Status validiert. Ausgabe pro Option exakt koId,titel:aktuell.title,fassung:v.version,aktuell, sortiert nach Titel/Fassung. Der Titel stammt auch für historische Fassungsoptionen vom erneut gelesenen aktuellen KO, nicht aus dem historischen Snapshot. Keine Aussage, Normvolltexte, vollständigen Snapshot- oder Auditpayloads ausgegeben; der KO-Titel ist dennoch Inhalt, daher kein reines KEIN_KO_INHALT-Urteil. quellen.lies wird hier nur als Lesbarkeitsbedingung genutzt: kein Abgleich ihrer gelesenen Fassung mit dem nachfolgenden aktuell.version und kein abschließender nochAktuell-Aufruf. Zwischen Konto-/Norm-/KO-/Versions-/Audit-Lesungen und Auslieferung besteht keine gemeinsame atomare Prüfung. Historische Berechtigungen/Lizenzen, fachliche Richtigkeit, Vollständigkeit, kryptografische Auditkettenprüfung oder allgemeine Widerrufsparität sind damit nicht abgenommen; U4/Kopienrest bleibt offen. Die Fachoptionenfunktion schreibt keine Norm, Annahme, KO-Fassung oder Auditentscheidung und führt keine fachliche Freigabe aus. Nur statische Quelllektüre und bestehender syntaktischer Dienstkettennachweis; keine Produkt-/PG-/Hostabnahme. Keine echte Option/Fassung/Quelle, Konto-/Rechte-/Hash-/Audit-/API-/DB-/Modell-/Office-/Hostprobe aufgerufen. Nur vier Metadatenfelder dieses Registereintrags ergänzt; Produkt/Policy/Parser/Prädikate/Assertions/Definitionen/Kriterien/Version unverändert, WOPI-Fragen offen.",
  },
  "POST /api/me/klara/normereignisse/erfassen": {
    urteil: "EIGENER_BESTAND",
    grund:
      "Normereignis-Erfassungsantwort POST /api/me/klara/normereignisse/erfassen (klara-normereignis-routes.ts:100–124): requireUser bindet user.id; auswahl(:22–39) akzeptiert nur quellen und bekanntmachungErlaubt:true,1–20 konkrete Kennungen, dedupliziert und verweigert weitere Felder. Der Handler ruft beobachten(user.id,ids,{gilt:true,sql:true}) ohne Folgeauftrag auf, danach stand(user.id), Audit mit Konto/Ziel, Standfassung, festem Umfang und vorbereiteten Ereignis-IDs; Ausgabe ausschließlich {...stand,ungeprueft:vorbereitung.ungeprueft}. KlaraNormereignisDienst.beobachten(:268–305) liest über lesungen(:144–155) heutigen Nutzer und jede gewählte Quelle oder404, dazu ausschließlich repo.hole(kontoId). auswerten(:158–185) erkennt Bekanntmachungen und vereinigt sie mit der eigenen gespeicherten Normgeschichte. Bis zu drei Versuche: alle gewählten Lesungen nochAktuell und Laufbedingung, dann entweder unveränderte Normgeschichte ohne Schreiben oder eigener Fristenstand mit neuer Fassung über speichere samt gemeinsamem Lauf-/Quellenbedingungsobjekt; danach vorbereiten, bei ausgeschöpften Versuchen409. Der direkte HTTP-Weg hat eine triviale eigene Laufbedingung, entfernt aber die beigefügten Quellenbedingungen nicht; keine separate bestehende Routine/Modell-/Folgeprüfung wird durch den Handler bestellt. vorbereiten(:187–258) liest für aktuelle Ereignisgeschichten sämtliche normQuellen einschließlich gespeicherter Prüfeingangs-Abhängigkeiten über heutige quellen.lies, betroffene Anleitungen nur bei kanonischer Zuordnung plus lies/ko.get/gleicher Fassung/Zuordnung und nochAktuell aller Lesungen. Die betroffenen Titel aus vorbereitung.ereignisse werden hier nicht ausgegeben; Audit übernimmt daraus nur Ereignis-IDs, Ausgabe zusätzlich nur ungeprueft mit Quellkennungen/Hinweisen. Die Erfolgsantwort benutzt stattdessen stand(:870–922): heutiger Nutzer oder leerer Stand, eigener repo.hole(kontoId), nur Normgeschichten mit mindestens einer und vollständig heute lesbaren normQuellen. Annahmen bleiben nur bei lesbarem bisherigen und nachfolgenden KO; andere fallen weg mit annahmeUngeprueft. Antwortfelder fassung,normen und fachannahmeErlaubt, dazu der begrenzte ungeprueft-Zusatz. normen enthält eigene gespeicherte Ereignisse, Belege/Wortlaute, Prüf- und Klärungskopien sowie abgeleitete Konfliktwerte, daher EIGENER_BESTAND und kein reines Metadatenurteil. Konkreter heutiger Leser KlaraFristenQuellen.lies(:74–209) aktualisiert Nutzer/Spaces und verwirft ohne darfSehen; in build-app.ts:4362–4371/6350 verdrahtet. InMemory/Pg KlaraFristenRepo.hole(:20–23/:52–58) binden kontoId; speichere(:25–38/:60–89) bindet Konto/Vorfassung und vorhandene Bedingungen, PG im eigenen Transaktions-/Space-Sperrweg. Daraus keine geprüfte Gleichheit aller Memory-/PG- oder Auslieferungseigenschaften ableiten. Schreiben, Vorbereitung, erneute Standlesung und Audit laufen nacheinander; ein späterer Fehler belegt keinen gemeinsamen Rollback. stand prüft heutige Lesbarkeit und markiert abweichende Belegfassungen aktuell:false, schreibt alte Wortlaute/Prüfkopien aber nicht um und hat keinen abschließenden nochAktuell-Aufruf. Keine globale Atomizität über Speichern/Stand/Audit/Auslieferung, Lizenz-/Fachrichtigkeit oder historische Rechte-/Widerrufsparität behauptet; U4 offen. Nur statisches Leseurteil über diese eigene Antwort, kein neuer Dienstkettennachweis und keine Schreib-/CAS-/Audit-/PG-/Produktabnahme. Keine echte Erfassung, Quelle, Erkennung, Hash-, Konto-, Rechte-, API-, DB-, Modell-, Office- oder Hostprobe ausgeführt. Nur urteil/grund ergänzt; Produkt/Policy/Parser/Prädikate/Assertions/Definitionen/Kriterien/Version unverändert; WOPI-Fragen bleiben offen.",
  },
  "POST /api/me/klara/normereignisse/vorschau": {
    urteil: "DIENST_FILTERT",
    entscheidung: "darfSehen",
    kette: [
      { datei: "services/app/src/klara-normereignisse-dienst.ts", funktion: "vorschau" },
      { datei: "services/app/src/klara-normereignisse-dienst.ts", funktion: "vorbereiten" },
      { datei: "services/app/src/klara-fristen-quellen.ts", funktion: "lies" },
    ],
    grund:
      "Normereignis-Vorschau POST /api/me/klara/normereignisse/vorschau (klara-normereignis-routes.ts:88–99): requireUser bindet user.id; auswahl(:22–39) akzeptiert nur quellen und bekanntmachungErlaubt:true,1–20 konkrete Kennungen, dedupliziert sie und verweigert zusätzliche Felder. Die Antwort ist das Ergebnis von dienst.vorschau(user.id,ids) plus wirkung:keine. KlaraNormereignisDienst.vorschau(:261–265) liest über lesungen(:144–155) den heutigen Nutzer und jede gewählte Wissensobjektquelle, sonst404, und den eigenen Fristenbestand via repo.hole(kontoId). auswerten(:158–185) erkennt Bekanntmachungen und vereinigt sie mit eigener gespeicherter Normgeschichte; normQuellstand markiert abweichende Belegfassungen aktuell:false, ersetzt alte Wortlaute aber nicht. vorbereiten(:187–258) liest intern ko.list({}), gibt jedoch nur Normgeschichten mit aktuellen erkannten Ereignis-IDs aus. normQuellen(:112–128) sammelt sämtliche Ereignisbelegquellen und gespeicherte Prüfeingangs-Abhängigkeiten; jede wird über quellen.lies erneut gelesen. Bei fehlender Lesbarkeit entfällt diese Geschichte mit festem ungeprueft-Hinweis. Betroffene Anleitungen werden nur bei ausdrücklich gespeicherter kanonischer Normzuordnung erwogen; zusätzlich quellen.lies(user,wissensobjekt,ko.id), ko.get, gleiche gelesene Fassung und weiter vorhandene Zuordnung, erst dann koId/titel/fassung/Zuordnungsgrund. Alle gesammelten Lesungen der Geschichte müssen nochAktuell ergeben, sonst keine Ausgabe der Geschichte. Der konkrete KlaraFristenQuellen.lies(:74–209) aktualisiert Nutzer/Spaces, verwirft Wissensobjekte ohne darfSehen am heutigen KO und gibt nochAktuell als erneute lies-Lesung mit gleichem quelle-Objekt zurück. Verdrahtung build-app.ts:4362–4371/6350 an fristenQuellen. DIENST_FILTERT mit Kette vorschau→vorbereiten→lies und Entscheidung darfSehen. Die Ausgabe enthält Normkennung/Ausgabe, Ereignis mit Belegen samt Wortlaut, Klärung und betroffene KO-Titel; echte Quelleninhalte, keine reine Metadatenantwort. Historische Ereignis-/Prüfeingangs-/Belegkopien aus der eigenen Geschichte werden nicht auf heutigen Wortlaut umgeschrieben; heutige Quelllesbarkeit und nochAktuell sind keine neue Prüfung historischer Rechte, Volltextlizenz, fachlicher Richtigkeit oder allgemeiner Widerrufsparität. Lesungen und Nachprüfungen je Geschichte laufen zeitlich nacheinander; keine gemeinsame Transaktion, durchgängige Atomizität oder erneute Gesamtprüfung nach Verarbeitung aller Geschichten behauptet. vorschau ruft weder beobachten/speichere, Folgeprüfung, Prüfauftragsanlage, Audit, Modell noch externe Beschaffung auf; keine Ereignisse oder Aufgaben gespeichert. Nur Quelltextlektüre und genaue Dienstkette, keine echte Vorschau/Quelle/Konto-/Rechte-/Hash-/API-/DB-/Modell-/Office-/Hostprobe ausgeführt. U4/Kopien/Widerrufsrest und WOPI-Fragen offen; keine Produkt-, Policy-, Parser-, Prädikats-, Assertions-, Definitions-, Kriterien- oder Versionsänderung.",
  },
  "POST /api/me/klara/erinnerungen": {
    urteil: "EIGENER_BESTAND",
    grund:
      "Erinnerungsanlage POST /api/me/klara/erinnerungen (klara-erinnerung-routes.ts:277–306): requireUser bindet user.id; rumpf(:149–151) reicht einen Objektkörper an dienst.lege(user.id,…) weiter, keine vom Client gewählte Konto-ID. Der Dienst (klara-erinnerung.ts:3234–3358) validiert Vorgangskennung, persönlichen Bereich, Klingelziel, Plan, Aktion und gegebenenfalls Berichtsroutine, liest eigene Einstellungen und baut eine Erinnerung mit eigener ID, kontoId, Zeitstempeln, aktivem Status und Fassung1. bezugAus(:3166–3218) liest Notiz/Aufgabe/Gespräch mit kontoId; deren Titel, Ausschnitt oder Objektbezug können in die eigene Erinnerung kopiert werden. Der installierte Quellschutz aus build-app.ts:4366–4402 und klara-erinnerung-quellen.ts:28–151 prüft die ausgewählten Quellen über heutige Nutzer-/Quellrechte; ungebundener eigener Text ist gesondert behandelt. Drei Rückgabezweige unterscheiden: Ein bereits gefundener Vorgang wird nach eintrag(kontoId,id)-Prüfung als zuvor geladenes vorher zurückgegeben; bei erfolgreicher Neuanlage liefert lege das konstruierte Objekt, ohne einen anschließenden eintrag-Aufruf; nach konkurrierendem Insert liest der Dienst den Vorgang und gibt await eintrag(kontoId,id) zurück. eintrag(:2788–2805) verlangt kontoabhängige Repository-Lesung und, wenn installiert, lesbaren Quellschutz. InMemory hole/zuVorgang(:993–1008) und PG hole/zuVorgang(:1662–1683) binden kontoId; PG lege(:1703–1721) nutzt ON CONFLICT(konto_id,vorgang). Daraus keine allgemeine vollständige Idempotenz-, Quoten- oder Transaktionsgarantie ableiten. Der Handler protokolliert nur Neuanlagen mit begrenztem Auditinhalt und gibt 201 neu bzw.200 wiederholt, wiederholt und await sicht(eintrag) aus. sicht(:162–168), erinnerungSicht(:85–123) und laufSicht(:73–83) geben eigene Erinnerungsinhalte samt Titel, Notiz, Referenz/Objektbezug, Plan, Status, Zuständigkeit/Anzeigename und historischen Laufergebnissen aus; laeufe(:3162–3163) liest bis50 Läufe über die zuvor gewählte Erinnerungs-ID. Deshalb EIGENER_BESTAND, keine reine Metadatenprojektion. Das Urteil behauptet weder eine einheitliche letzte Quellprüfung aller Rückgabezweige nach allen awaits noch eine separate heutige Quellenprüfung jedes historischen Ergebnisses. Schreiben, Audit und Sichtaufbau sind aufeinanderfolgend; Fehler späterer Schritte belegen keinen Rollback. Vorbereitete nochAktuell-/SQL-Quellschutzfähigkeiten werden im Anlagezweig hier nicht gemeinsam abschließend ausgeführt. Kopierte/historische Herkunft und Widerruf bleiben die offene U4-Grenze; keine Scheduler-, Zustellungs-, Modell-, Policy- oder allgemeine Rechteabnahme. Nur Quelltextlektüre, keine Erinnerung/API/DB/Modell/Office/Hostprobe ausgeführt. Nur dieser manuelle zweifeldrige Registereintrag; Kriterien und Produkt unverändert.",
  },
  "POST /api/me/klara/erinnerungen/wissenspflege/vorschau": {
    urteil: "KEIN_KO_INHALT",
    grund:
      "Wissenspflege-Vorschau POST /api/me/klara/erinnerungen/wissenspflege/vorschau (klara-erinnerung-routes.ts:263–275): requireUser bindet das Konto aus der Sitzung; rumpf(:149–151) akzeptiert nur einen Objektkörper und der Handler reicht ausschließlich body.wissenspflege mit user.id an dienst.wissenspflegeVorschau. Dessen Rückgabe (klara-erinnerung.ts:3009–3015) hat genau auftrag:routine.wissenspflege, ergebnis:pruefunterlagen_in_eigenen_notizen und wirkung:keine; keine erinnerungSicht, historischen Ergebnisse, Quelltitel oder Aussagen. routineGeprueft(:2958–3007) ruft routineAus mit der begrenzten Eingabe und Fassung1 auf. routineAus (klara-routine.ts:127–204) verwendet pflegeAus, lässt bei Wissenspflege keine Aufgabenabschnitte oder Notiz-IDs zu und behält nur die bestehende Berichtswirkung. pflegeAus (klara-wissenspflege.ts:9–101) erzeugt ein neues Objekt mit festem Bereich/Auslöser/erlaubter Arbeit/Verantwortung/Empfänger/Ende, einer der drei Vorlagen,1–20 ausdrücklich gewählten Quellkennungen (dedupliziert) und nur den zulässigen optionalen Normbeleg-/Folgeprüfbestellungen. Fremde Felder und abweichende feste Werte sperren. Ein vom Client mitgeschickter ausgangsstand wird nicht übernommen; die Projektion beginnt mit leerem Stand. Wenn kein Pflegeauftrag vorliegt, kann auftrag fehlen; daraus wird keine aktivierte Wissenspflege abgeleitet. Für einen vorhandenen Auftrag verlangt routineGeprueft den Leserport und ruft pflegeAusgangsstand(:176–188) auf. Dieser liest jede gewählte Kennung mit kontoId, bricht bei null ab und übernimmt ausschließlich id und q.quelle.fassung in ausgangsstand. Er gibt das begrenzte Auftragsobjekt mit diesem Stand zurück, nicht q.quelle oder dessen Textfelder. Der heute in build-app.ts:4372–4399 angeschlossene KlaraWissenspflegeQuellen-Port (klara-wissenspflege-quellen.ts:15–98) bindet das Konto über KlaraFristenQuellen.nutzer, liest das Wissensobjekt über deren lies und verlangt beim zweiten KO-Lesen dieselbe Fassung. KlaraFristenQuellen (klara-fristen-quellen.ts:59–105) aktualisiert freigegebenes/befristetes Konto und Spaces und verwirft fehlende oder nach darfSehen unlesbare Wissensobjekte. Der Pflegeport liest intern zusätzlich Titel/Aussage, Lebenszyklus und Frische und erzeugt Schreibbedingungen/nochAktuell; diese Daten und Fähigkeiten werden in der Vorschau NICHT ausgegeben. Der Vorschauweg verwendet nur die gelesene Fassung, ruft die vorbereiteten Schreibbedingungen/nochAktuell/unterQuellschutz nicht auf und führt keinen eigenen Schreib-/Audit-/Aktivierungs-/Routine-/Zeitplan-/Notiz-/Aufgabenaufruf aus. Fehler ausgewählter Quellen werden im Dienst zur generischen404 quelle_unbekannt; Eingabefehler über den vorhandenen400-Weg, sonst zentraler Fehlerport. Deshalb KEIN_KO_INHALT als manuelles Urteil über die konkrete HTTP-Projektion: Quellkennungen und gelesene Fassungen sind Metadaten, kein Titel, Aussage, Auszug oder Pflegebericht. Kein Recht auf die internen Inhalte oder allgemeiner Dienstketten-/Produktabschluss aus diesem Urteil ableiten. Die vorhandenen einzelnen Lesungen sind keine gemeinsame Transaktion; eine abschließende nochAktuell-/Quellrechtsprüfung nach allen awaits findet hier nicht statt. Keine kontinuierliche Widerrufs-/Fassungsatomizität oder Abnahme der tatsächlichen späteren Pflegeausführung behauptet. U4/Herkunft/Kopien/Widerrufsrest und WOPI-Fragen bleiben offen. Nur Quelltext gelesen; keine echte Vorschau angefordert, Quelle geladen, Schreibbedingung oder kryptografische Produktfunktion ausgeführt, kein Pflegebericht erzeugt, keine API-/DB-/Modell-/Office-/Hostprobe. Keine Produkt-/Policy-/Parser-/Prädikats-/Assertions-/Definitions-/Versionsänderung.",
  },
  "POST /api/kiosk/fragen": {
    urteil: "DIENST_FILTERT",
    entscheidung: "sichtbarkeitsfilterFuer",
    kette: [{ datei: "services/app/src/routes/ask-routes.ts", funktion: "antwortLauf" }],
    grund:
      "Kiosk-Frage POST /api/kiosk/fragen (kiosk-routes.ts:17–29/:37–117): preValidation und Handler rufen bindung auf. leseKioskProfil prüft die installierte optionale Quelle fail-closed auf Sitzungszugang, Kennungen, Leser, vorhandenen Freigabebeleg, positive Revision, gültige Frist und1–100 eindeutige Quellkennungen/Fassungen und kopiert das Profil; ohne Quelle, bei Fehler oder Ablauf kein Profil. bindung weist Add-on-Zugänge zurück, verlangt ko.read und genau profil.leserId. Nur question/locale/profilId/revision sind zugelassen, unbekannte Felder und leere Fragen sperren; Profilkennung und Revision müssen dem frisch gebundenen Profil entsprechen. kioskBindung bindet alle Profilfelder und die sortierten Quellen (kiosk-profil.ts:16–54). Der Handler ruft den vorhandenen antwortLauf mit actorId=user.id, Frage/Locale und bereich auf; bereich lässt nur IDs mit genau der im Profil gebundenen Fassung durch. Optionen bleiben validatedOnly:true, retrievalOnly:true, gapPolicy:count_only. antwortLauf (ask-routes.ts:1046–1289) bildet in1081–1094 die zentrale sichtbarkeitsfilterFuer-Entscheidung aus dem Sitzungsnutzer UND lauf.bereich; sichtbarkeit.ts:203–210 kombiniert darfSehen(user,ko) und Eingrenzung. Dieselbe Grundlage wird in1126 an ask.ask als fünftes Argument und in1112–1116/1171–1183 an vorhandene Sicht-/Referenzwege übergeben. Vor der Antwort führt1242–1248 die vorgegebene nachpruefung aus: kiosk-routes.ts:99–107 bindet Profil und Lesekonto erneut und verlangt dieselbe kioskBindung; andernfalls keine Antwort. Danach lädt antwortLauf jede eindeutige Quelle aus sources und citedSources erneut und sperrt1263–1277, wenn sie fehlt, vertraulich oder nach aktueller Sicht samt Profilbereich unlesbar ist. Antwort200 in1281–1288 ist der bestehende Antwortkörper mit Belegen, Belastbarkeit, Absätzen und gegebenenfalls Referenzfeldern. Die Kiosk-Beilage ergänzt Profilkennung/Revision und nur die IDs/Fassungen aus result.sources (kiosk-routes.ts:108–114). build-app.ts:5785 verdrahtet denselben bestehenden Dienst und guards mit opts.kioskProfil, kein eigener Wissens- oder Modellbestand. Daher DIENST_FILTERT mit kette antwortLauf und entscheidung sichtbarkeitsfilterFuer, kein Metadaten- oder EIGENER_BESTAND-Urteil. Der bestehende syntaktische Dienstkettenwächter verfolgt Registrierung→antwortLauf→sichtbarkeitsfilterFuer; er beweist keine vollständige Datenflussdominanz oder kontinuierliche Rechtegarantie nach allen awaits. Nach der Profilerneuerung folgen noch einzelne Quelllesungen; keine gemeinsame Transaktion oder lückenlose zeitliche Widerrufs-/Fassungsatomizität behauptet. Fremde oder ergänzende Antwortfelder werden hier nicht als separat vollständig nachgeprüft behauptet. Das Registerurteil bestätigt keine heute bereitgestellte Installation, keinen produktiven Kiosk und keine echte Anmeldung oder Endgeräte-/Hostprobe. U4/Herkunft/Kopien/Widerrufsrest und WOPI-Fragen bleiben offen. Nur quellgebundene Metadatenzuordnung und vorhandene syntaktische Nachverfolgung, keine Produkt-/Policy-/Prädikats-/Scanner-/Assertions-/Definitions-/Versionsänderung. Kein Profil geladen, kein Kiosk-/Ask-/Modell-/API-/DB-/Office-/Hostlauf und keine Zeit- oder Berechtigungsfunktion ausgeführt.",
  },
  "POST /api/me/klara/erinnerungen/:id/routine": {
    urteil: "EIGENER_BESTAND",
    grund:
      "Eigene Routinenänderung POST /api/me/klara/erinnerungen/:id/routine (klara-erinnerung-routes.ts:420–441): requireUser bindet user.id an dienst.aendereRoutine(id,rumpf(body)). Nur bei angewendet wird die Änderung mit geaendert auditiert; Antwort200 enthält deutung, angewendet und erinnerung:sicht(eintrag). aendereRoutine (klara-erinnerung.ts:3023–3117) bindet über mitFassung(:3401–3412) zuerst die eigene quellschutzgeprüfte Erinnerung und die gesehene Fassung; nur Aktion routine_bericht mit vorhandener Definition ist zulässig, sonst409. Bei einer neuen Definition wird routineGeprueft(:2958–3007) mit nächster Routinenfassung aufgerufen: routineAus validiert den Definitionskörper, ausgewählte Notizen werden über hole(kontoId,id) an das eigene Konto gebunden, Wissenspflege delegiert an den bestehenden pflegeAusgangsstand-Port und fehlende/unlesbare Quellen sperren. Ohne eingabe.anwenden === true bleibt die alte Erinnerung; mit echter Zustimmung zu dieser Änderung schreibt der vorhandene schreibe-Weg die neue Definition. Im Textzweig ist ein Text von1 bis500 Zeichen erforderlich. deuteRoutinenAenderung in klara-routine.ts:210–297 arbeitet lokal mit Normalisierung, festen Wochentagen und Abschnitts-/Statusmustern; Ausgabe nur unklar/wochentag/abschnitt_dazu/abschnitt_weg/pausieren/fortsetzen/beenden mit gegebenenfalls festem Wochentag oder Abschnitt. Ohne anwenden:true oder bei unklar wird keine Routinenänderung angewendet. Andernfalls gehen Statusänderungen an status, Abschnittsänderungen an schreibe und eine Wochentagsänderung nur bei wöchentlicher Serie an aendere. Wissenspflege-Abschnitte lassen sich nicht über die freien Abschnittswörter ändern; mindestens ein Abschnitt bleibt erforderlich. schreibe bewahrt Konto/ID/Vorgang, erhöht Fassung und bindet den bestehenden Eigentümer-/Vorversionsvergleich; status und aendere behalten ihre vorhandenen Prüfungen. Beenden kann zusätzlich bestehende eigene Läufe abbrechen, deren setze-Rückgaben nicht ausgewertet werden. Schreibwirkungen können vor Audit oder Antwort erfolgt sein; kein gemeinsames Transaktions- oder atomarer Gesamtabschluss behauptet. Der zurückgegebene Eintrag ist je Zweig alt oder das vorhandene Schreibergebnis; keine einheitliche erneute eintrag-/Quellschutzprüfung nach allen Änderungen behauptet. sicht(:159–168) lädt bis50 Läufe derselben gebundenen eigenen Erinnerungs-ID und nur den Namen des gespeicherten Übergabeziels; erinnerungSicht(:85–123)/laufSicht(:73–83) enthalten eigene Inhalte, Bezug/Objektbezug, Plan/Zone/Regeln, Routine, Status, Lage/Anzeige, Ausnahmen/Fassung/Zeitwerte und historische Ergebnisse, ohne direktes kontoId-Feld der Erinnerung. Deshalb EIGENER_BESTAND, kein Metadatenurteil. build-app.ts:4380–4400/:6413–6423 verdrahtet denselben Dienst, Quellschutz-, Audit- und Namensport; ohne Quellschutzport wäre lesbar wahr. Der Schutz des Ausgangseintrags ersetzt keine neue Einzelquellprüfung jedes historischen Ergebnisses oder kontinuierliche Rechte-/Widerrufsprüfung nach sämtlichen awaits. U4/Herkunft/Kopien/Widerrufsrest und WOPI-Fragen bleiben offen. Fachfehler und zentraler Fehlerport unverändert. Nur manuelle Antwortzuordnung aus Quelltext, keine Parser-/Prädikats-/Assertions-/Produkt-/Policyänderung oder Gesamt-/CAS-/Transaktions-/Zeit-/Scheduler-/PG-/Hostabnahme. Keine Routine gedeutet oder angewendet, kein Status/Plan/Abschnitt/Lauf geändert, kein Modell, Quellschutz-, Audit-, Namen-, Uhr-/Anzeige-, API-/DB-/Office-/Hostaufruf ausgeführt.",
  },
  "POST /api/me/klara/erinnerungen/:id/ab/:termin": {
    urteil: "EIGENER_BESTAND",
    grund:
      "Eigene Erinnerungsserie ab einem Termin ändern POST /api/me/klara/erinnerungen/:id/ab/:termin (klara-erinnerung-routes.ts:514–541): requireUser bindet user.id an dienst.abHier(id,termin,rumpf(body)). Danach werden die bisherige Serie als geändert und bei eigener neuer Kennung die Folgeserie als angelegt auditiert; Antwort200 enthält ausschließlich bisher:sicht(bisher) und neu:sicht(neu). abHier (klara-erinnerung.ts:3624–3733) lädt zuerst mitFassung(:3401–3412) die eigene, beim Lesen quellschutzgeprüfte Erinnerung und die gesehene Fassung. eintrag(:2788–2794) und Repo.hole binden id+kontoId, sonst404; Nicht-Serie sperrt409. Der Schlüssel muss ein vorhandenes offenes Vorkommen dieser Serie bezeichnen; offenesVorkommen(:3540–3559) weist vorhandenen Lauf oder bereits vergangenen/bearbeiteten Termin ab. Beim ersten Termin ändert der bestehende aendere-Weg die ganze eigene Serie und liest den eigenen Eintrag erneut. Für spätere Termine werden neue Plan-/Restanzahl sowie bewusst geänderte Titel-/Notiz-/Zonen-/Regelfelder aus alter Serie und Eingabe gebildet; Bezug, Aktion und gegebenenfalls Routine werden aus dem alten eigenen Eintrag übernommen. Die bestehende Nachfolgerkennung wird gegen Vorgang und Teilungstermin geprüft. Anschließend wird zuerst lege(kontoId,...) mit interner serieVon-Herkunft, Wissensquellen und übertragenen Ausnahmen aufgerufen, erst danach die alte Serie begrenzt. lege(:3234–3358) setzt kontoId selbst, bindet Wiederholung zuVorgang an dasselbe Konto (InMemory:1002–1008, PG:1678–1683), prüft dort den eigenen vorhandenen Eintrag und bei Neuanlage den vorhandenen Quellschutzport; neue oder wiederholte Ergebnisse bleiben eigene Einträge. abHier prüft die zurückgelieferte serieVon-Herkunft auf genau alte ID und Termin. schreibe(:3376–3399) erhöht Fassung und nutzt den bestehenden Eigentümer-/Vorversionsvergleich; Fehler der alten Serienbegrenzung gehen an teilungNachFehler(:3747–3779). Dieser Rückweg liest die bisherige Serie mit Repo.hole(kontoId,id), kann bei bereits passender Begrenzung das gelesene Paar zurückgeben oder bei belegtem Konflikt bedingt die neu angelegte, noch unveränderte Folgeserie ohne Lauf entfernen und den ursprünglichen Fehler weiterwerfen. Kein einheitliches erneutes eintrag-/Quellschutztor auf sämtlichen erfolgreichen Rückwegen behauptet. Teilungsabsicht kann bei offenem Ausgang erhalten bleiben; Schreibwirkungen sind vor Audit und Antwort möglich. Keine gemeinsame Transaktion, atomare Teilung, vollständige Idempotenz-/Wiederanlauf-/Zeit-/Scheduler- oder Zustellgarantie aus diesem Registerurteil ableiten. sicht(:159–168) ergänzt je gebundener eigener Erinnerungs-ID bis50 Läufe, Lage/Anzeige und nur den Namen des gespeicherten Übergabeziels. erinnerungSicht(:85–123)/laufSicht(:73–83) geben eigene Inhalte, Bezug/Objektbezug, Plan/Zone/Regeln, Routine, Status, Ausnahmen/Herkunft/Fassung/Zeitwerte und historische Laufergebnisse aus, ohne direktes kontoId-Feld der Erinnerung. Deshalb EIGENER_BESTAND, ausdrücklich kein Metadatenurteil. build-app.ts:4380–4400/:6413–6423 verdrahtet den vorhandenen Quellschutz- und Dienst/Audit/Namensport; ohne Quellschutzport wäre lesbar wahr. Der Ausgangsschutz ist keine neue Einzelquellprüfung aller historischen Ergebnisse oder kontinuierliche Rechte-/Widerrufsprüfung nach sämtlichen awaits; U4/Herkunft/Kopien/Widerrufsrest bleibt offen. Fachfehler und zentraler Fehlerport unverändert. Nur manuelle heutige Antwortzuordnung, keine Prädikats-/Parser-/Assertions-/Produkt-/Policyänderung oder Gesamt-/CAS-/PG-/Transaktions-/Hostabnahme. Keine echte Serie geteilt, Erinnerung angelegt/geändert/entfernt, Uhr-/Plan-/Ausnahmefunktion, Quellschutz-, Audit-, Namen-, API-/DB-/Modell-/Office-/Hostprobe ausgeführt; WOPI-Produktfragen offen.",
  },
  "POST /api/me/klara/erinnerungen/:id/laeufe/:lauf/klaeren": {
    urteil: "EIGENER_BESTAND",
    grund:
      "Eigene Erinnerungslauf-Klärung POST /api/me/klara/erinnerungen/:id/laeufe/:lauf/klaeren (klara-erinnerung-routes.ts:544–564): requireUser bindet user.id an dienst.klaere(id,lauf,rumpf(body)), danach werden über geaendert(:170–175) Kennung, Klärungsart, Fassung und Status auditiert und nur sicht(eintrag) als erinnerung ausgegeben. klaere (klara-erinnerung.ts:3783–3865) akzeptiert nur fortfuehren/verwerfen/beenden und verlangt über mitFassung(:3401–3412) die gesehene Fassung des eigenen quellschutzgeprüften Eintrags. eintrag(:2788–2794) bindet id+kontoId im Repo (InMemory:993–996, PG:1662–1668) und verlangt lesbar(:2803–2805), sonst fester404. Der gelesene Lauf muss zur selben Erinnerungs-ID gehören und entweder unklar/fehlgeschlagen sein oder ein Teilbericht mit offenem Rest bzw. ausstehender Meldung und gespeicherten Teilen; andere oder fremde Läufe ergeben festen404. Bei Teilbericht wird unter dem erwarteten Status teilweise die Fortsetzbarkeit angefordert; Fortführen nutzt denselben Bericht, Verwerfen/Beenden entfernen dessen fertigen Inhalt nicht. Bei unklar/fehlgeschlagen fordert Fortführen einen neuen Versuch an, Verwerfen/Beenden einen Abbruch mit Grund verworfen. Die Rückgabewerte dieser laeufe.setze-Aufrufe werden nicht ausgewertet. Beenden kann zusätzlich die eigene Erinnerung auf beendet setzen. Bei Fortführen nach quelle_geloescht kann der bestehende Weg quelleFehltAkzeptiert setzen; der dritte schreibe-Parameter false betrifft die Zeitwirkung, keine neue Quellrechtsregel. schreibe(:3376–3399) bewahrt id/kontoId/Vorgang, erhöht Fassung und verlangt Erfolg der bestehenden ersetze-Operation; beide Repo-Varianten binden Eigentümer und Vorfassung (InMemory:1036–1043, PG:1724–1743), sonst409. Keine gemeinsame Transaktion zwischen Lauf, Erinnerungsfassung und Audit behauptet. Der zurückgegebene Eintrag ist je Zweig alt oder das Schreibergebnis; die Route lädt ihn danach nicht erneut über eintrag. sicht(:159–168) ergänzt bis50 Läufe derselben gebundenen Erinnerungs-ID und nur den Namen des gespeicherten Übergabeziels. erinnerungSicht(:85–123)/laufSicht(:73–83) liefern eigene Inhalte, Bezug/Objektbezug, Plan/Zone/Regeln, Routine, Status, Lage/Anzeige, Ausnahmen/Fassung/Zeitwerte und Laufergebnisse, ohne direktes kontoId-Feld der Erinnerung. Deshalb EIGENER_BESTAND, ausdrücklich kein Metadatenurteil. build-app.ts:4380–4400/:6413–6423 verdrahtet den vorhandenen KlaraErinnerungQuellen.pruefe-Port und denselben Dienst/Audit/Namensport. Ohne Quellschutzport wäre lesbar wahr; für diese reale Verdrahtung ist er vorhanden. Der Quellschutz des Ausgangseintrags ist keine neue Einzelquellprüfung sämtlicher historischer Laufergebnisse und keine kontinuierliche Rechte-/Widerrufsprüfung nach allen awaits; U4/Herkunft/Kopien/Widerrufsrest bleiben offen. Fachfehler und zentraler Fehlerport bleiben unverändert. Nur manuelle Zuordnung der heutigen eigenen Antwort; keine Prädikats-/Parser-/Assertions-/Produkt-/Policyänderung und keine Gesamt-, CAS-, Transaktions-, Scheduler-, Zeit-/DST-, PG- oder Hostabnahme. Keine Entscheidung angewendet, kein Lauf/Status/Flag geändert, keine Erinnerung, Quellschutz-, Audit-, Namen-, Anzeige-/Zeitfunktion, API-/DB-/Modell-/Office-/Hostprobe tatsächlich aufgerufen. WOPI-Produktfragen bleiben offen.",
  },
  "POST /api/me/klara/erinnerungen/:id/laeufe/:lauf/ergebnis-zuruecknehmen": {
    urteil: "EIGENER_BESTAND",
    grund:
      "Eigene Routineergebnis-Rücknahme POST /api/me/klara/erinnerungen/:id/laeufe/:lauf/ergebnis-zuruecknehmen (klara-erinnerung-routes.ts:444–469): requireUser bindet user.id an nimmRoutineErgebnisZurueck, danach werden Kennung und feste Vorgangsart auditiert, der eigene Eintrag erneut mit dienst.eintrag(user.id,id) gelesen und nur sicht(eintrag) als erinnerung ausgegeben. nimmRoutineErgebnisZurueck (klara-erinnerung.ts:3124–3160) lädt zuerst den eigenen quellschutzgeprüften Eintrag, liest den Lauf über die vorkommenId und akzeptiert dessen Routineergebnis nur bei identischer erinnerungId. Unbekannter/fremder Lauf ergibt festen404. Ein bereits zurückgenommenes Ergebnis wird wiederholt zurückgegeben; sonst ist der vorhandene eigene Notizport erforderlich. Die Notiz wird über hole(kontoId,notizId) gelesen; eine abweichende Fassung sperrt409, für eine vorhandene fassungsgleiche Notiz wird die Entfernung über entferne(kontoId,notizId) angefordert. Anschließend werden Rücknahmezeit und Laufergebnis an laeufe.setze übergeben; dessen Rückgabewert und der der Notizentfernung werden hier nicht ausgewertet. Keine atomare Fassungsprüfung mit Löschung oder gemeinsame Transaktion zwischen Notiz, Lauf und Audit behauptet; Schreibwirkungen können vor dem letzten Readback bereits erfolgt sein. eintrag(:2788–2794) bindet id+kontoId durch das Repo (InMemory:993–996, PG:1662–1668) und verlangt lesbar(:2803–2805) mit dem vorhandenen Quellschutz, sonst fester404. build-app.ts:4380–4400/:6413–6423 verdrahtet KlaraErinnerungQuellen.pruefe, denselben Notizport und die bestehende Anmeldung/Audit/Namensauflösung. Der Quellschutz (klara-erinnerung-quellen.ts:32–150) bindet gespeicherte Wissensquellen, Objektbezug und Notiz-/Aufgaben-/Gesprächsherkunft an die bestehenden Leser; fehlender gebundener Nachweis sperrt. Diese Route übergibt dabei keine einzelne historische Meldung an pruefe. sicht(:159–168) lädt bis50 Läufe derselben bereits gebundenen Erinnerungs-ID und den Namen nur des gespeicherten Übergabeziels. erinnerungSicht(:85–123) und laufSicht(:73–83) geben eigene Inhalte aus: Titel, Notiz, Bezug/Objektbezug, Plan/Zone/Regeln, Routine, Ziel/Status, abgeleitete Lage/Anzeige, Ausnahmen/Fassung/Zeitwerte und Laufergebnisse; ohne direktes kontoId-Feld der Erinnerung. Deshalb EIGENER_BESTAND, ausdrücklich kein Metadatenurteil. Die Quellprüfung des Ausgangseintrags ist keine neue Einzelquellprüfung jedes historischen Laufergebnisses und keine durchgehende Rechte-/Widerrufsprüfung nach allen awaits; allgemeine Schutzparität kopierter Inhalte bleibt U4-offen. Fachfehler senden unverändert error/grund/message, der zentrale Fehlerport bleibt unverändert. Nur manuelle Antwortzuordnung aus dem Code; keine Quellen-/Prädikat-/Algorithmus-/Policyänderung, Gesamt-, CAS-, Transaktions-, Scheduler-, Zeit-/DST-, PG- oder Hostabnahme. Keine Routine, Notizlöschung, Laufänderung, Audit-, Quellschutz-, Namen-, Anzeige-/Zeitfunktion, API-/DB-/Modell-/Office-/Hostprobe tatsächlich aufgerufen. Offene U4/Herkunft/Kopien/Widerrufs- und WOPI-Produktfragen bleiben erhalten.",
  },
  "POST /api/me/klara/notizen/:id/wissen/uebernehmen": {
    urteil: "KEIN_KO_INHALT",
    grund:
      "Notiz-Wissensübernahme POST /api/me/klara/notizen/:id/wissen/uebernehmen (klara-wissen-routes.ts:34–49): Die gemeinsame Route verlangt ko.create und ruft nur für diesen Zweig dienst.uebernehmen(user,id,body) auf. KlaraWissensDienst.uebernehmen (klara-wissensuebernahme.ts:315–364) verlangt bewusst:true und ein gültiges wissensZiel, arbeitet unter dem vorhandenen Vorlagenport und berechnet vorschau erneut. Ein abweichender Vorschau-Stempel sperrt mit409. vorschau(:205–313) prüft eigenes Beitragsrecht, eigene Notiz, aktuelle Notizfassung und Inhaltsabdruck, vollständige Besprechungsverarbeitung, gegebenenfalls les- und schreibbaren Zielspace sowie heutige Verfügbarkeit und darfSehen für jede Notizquelle; fremde Quellfassung (außer Antwortquellen), geschützte Einstufung/Quellrechte oder abweichender Quellspace sperren. original(:122–149) liest über notizen.hole(user.id,id) und prüft alle Herkunftsquellen erneut; InMemory- und Pg-Notizrepo(klara-notiz.ts:149–151/:245–250) binden an das Konto, im SQL gemeinsam mit der Notizkennung. Das Eingabe-Ziel wird in klara-wissensziel.ts:39–65 auf Artikel/Space, bewusst gewählte Einstufung, Wissensart und die übrigen Zielfelder begrenzt. Der Weg ist schreibend: aus der Vorschau können KO-Anlage, Vorlagenvermerk und Audit entstehen; ein Wiederanlauf liest über die bestehende Vorgangsidentität statt erneut anzulegen. Danach wird das KO über get(ko.id) neu gelesen, mit darfSehen geprüft und bei Space-Ziel die spaceId verglichen; fehlender oder nicht mehr sichtbarer Beitrag führt409. Die gesamte Erfolgsantwort(:350–360) projiziert ausschließlich beitrag:{id,version,status,spaceId,verantwortlich,ruecklink} und wiederholt. Der Rücklink enthält nur die URL-kodierte Notizkennung. Keine Titel, Aussagen, Volltexte, bodyHtml, Quelltexte oder komplette Notiz-, Vorschau- oder KO-Objekte werden durch diese Projektion ausgegeben. Kennungen, Fassung, fachlicher Status, Space und Verantwortlichkeit bleiben geschützte Beitragsmetadaten; KEIN_KO_INHALT ist nur ein manuelles Leseurteil über diese Antwort, keine öffentliche/metadatenfreie Antwort und kein syntaktischer Dienstketten- oder Sicherheitsgesamtbeweis. Reale build-app.ts:6267–6277 bindet die bestehenden Notiz-/KO-/Space-/Vorlagen-/Auditdienste und die Gesprächsquellen an diese Route. Vor dem letzten Readback können Schreibwirkungen bereits erfolgt sein; keine gemeinsame Transaktion, Rückrollgarantie oder kontinuierliche Rechte-/Widerrufsprüfung bis zum Senden behaupten. Nur vorhandene Quellen gelesen, keine echte Übernahme, Hash-/Vorgangserzeugung, KO-Anlage, Vorlagensperre, HTTP-/Notiz-/Rechte-/DB-/API-/Modell-/Office-/Hostprobe ausgeführt und keine Produkt-/Policyentscheidung getroffen. U4/Herkunft/Kopien/Widerrufsrest sowie die offenen WOPI-Produktfragen bleiben offen.",
  },
  "POST /api/klara/sessions/:sessionId/office-kontext": {
    urteil: "EIGENER_BESTAND",
    grund:
      "Office-Kontextmeldung POST /api/klara/sessions/:sessionId/office-kontext (office-kontext-routes.ts:150–229): requirePermission ko.read bindet das angemeldete Konto; bindungAus:99–105 ergänzt Instanz- und Dokumentkopf. getSession und meldeAktivitaet prüfen dieselbe Sitzung mit dieser Dreifachbindung; laden im klara-session-service.ts:1531–1545/1635–1647 weist fremde, geschlossene und abgelaufene Sitzungen generisch ab. Nach Pflicht-Herkunft(:112–127; office-kontext.ts:436–461), enger Meldungsprüfung(:104–183) und Aktivitätsmeldung wird für denselben Dokumentkontext nur eine steigende Sequenz angenommen. Die Antwort enthält die eigene Sitzungskennung, expiresAt/consentState, den aus dieser Clientmeldung gebildeten ungeprüften Office-Bezug (Host/Objektart/Dokumentkontext/Auswahlart und -länge/Sequenz/Zeit), eine kurzlebige Kontextmarke, erlaubte Aktionen und das optionale eigene Assistenzprofil. officeBezug(:203–217) liefert keine KO-Kennung und keinen Auswahltext; die Meldung erlaubt nur Länge/Prüfsumme statt Text. Die Marke(:247–253, TTL zwei Minuten) bindet Sitzung, Konto, Instanz, Dokument, Host, Sequenz und Prüfsumme. Ihre Signatur belegt die Bindung der übermittelten Meldung, keine unabhängig bewiesene Echtheit des Office-Hosts oder der Auswahl; quelle host-api ist ein geprüftes Clientliteral. EIGENER_BESTAND ist ein manuelles Leseurteil über eigenen Sitzungs-/Clientkontext und mögliche eigene Profilwerte, keine öffentliche oder metadatenfreie Antwort und kein syntaktischer darfSehen-/Dienstkettenbeweis. auftrittFuer(:130–137) liest bei gesetztem Port nur über user.id; in der realen build-app.ts:4481–4489 ist kein Profilport verdrahtet, deshalb nicht-geliefert mit name/avatarUrl null. Keine KO-Inhalte oder fremden Sitzungen werden durch diese Antwortprojektion ausgegeben. Der Weg ist zustandswirksam: meldeAktivitaet kann Fristen fortschreiben, staende speichert Seq/Prüfsumme/Dokument pro Prozess; Aktivität liegt vor der Prüfung auf veraltete Sequenz, der Map-Schreibzugriff vor späteren awaits. Auch getSession ohne Touch kann bestehende Zustimmungs-/Policy-/Endprotokollpflege auslösen. Keine gemeinsame Transaktion oder kontinuierliche Rechte-/Widerrufsprüfung bis zum Senden behauptet; keine Zustimmung erteilt, kein KO angelegt, kein Dokument geschrieben und keine KI ausgelöst. Nur Quelltext gelesen: keine echte Sitzung/Marke/Prüfsumme/Schlüssel erzeugt oder geprüft, keine Host-, Office-, HTTP-, Modell-, DB- oder API-Probe. U4 und die offenen WOPI-Produktfragen bleiben unberührt.",
  },
  "GET /api/library/import/candidates/befunde": {
    urteil: "KEIN_KO_INHALT",
    grund:
      "Importbefunde GET /api/library/import/candidates/befunde (library-routes.ts:1300–1315): Nach requirePermission ko.read wird die Kandidatenmenge über library.listImportCandidates gelesen, jeder Kandidat mit await darfKandidatSehen(user,kandidat,library) geprüft und nur die erlaubte Menge an importKandidatBefunde(kandidaten,Date.now()) gegeben. Die explizite200-Antwort ist dieses Befundarray. import-befunde.ts:125–132 projiziert ausschließlich id (Importkandidatenkennung), schutz und veraltet. schutzBefund(:89–122) liest Titel/Aussage und in Klartext übersetztes bodyHtml intern, gibt ohne Text bewertet:false zurück, sonst bewertet:true, feste Grundnamen einstufung/leseschutz/schutzdaten/kennzeichnung sowie SchutzdatenARTEN. erkenneSchutzdaten wird über knowledge-object/index.ts:466–468 aus der bereits gebundenen schutzdaten.ts:76ff exportiert und liefert nur personalnummer/kontodaten, niemals gefundene Nummern oder Textausschnitte. veraltetBefund(:62–77) gibt bei fehlendem/unlesbarem ISO-Stand bewertet:false, sonst bewertet:true, veraltet und den ursprünglichen ISO-Zeitwert stand aus item.updatedAt aus. Keine Titel, Aussagen, Volltexte, Dokumentbytes, Quellen- oder gefundene Schutzdatenwerte und kein koId-Feld werden durch diese Projektion ausgegeben. Die Kennungen, Arraylänge, Zeitwerte und Befundarten sind gleichwohl geschützte Kandidatenmetadaten; KEIN_KO_INHALT ist nur ein manuelles Leseurteil über diese Antwort und keine öffentliche/metadatenfreie Antwort oder Gesamt-/Sicherheitsabnahme. Sichtgrenze: darfKandidatSehen in sichtbarkeit.ts:252–279 prüft zunächst die Kandidateneinstufung mit darfSehen; bei vorhandenem koId liest es das heutige KO über wissensobjektFuerSicht und prüft darfSehen erneut, fehlendes KO sperrt. Ohne koId werden Quellrechte über quellrechteFuerKandidat abgebildet und zusammen mit Einstufung durch darfSehen geprüft; fehlender Abbildungszugang gibt vorhandene Quellrechte nicht frei. LibraryService.listImportCandidates(service.ts:1565–1567) delegiert an candidates.all, die Rechteadapter(:1135–1140,:1192–1194) an bestehende Quellrechtsabbildung bzw. koService.get. Dieser GET zeigt keine recovery-/audit-retry-Aufrufe wie die benachbarte Kandidatenliste; aus diesem Eintrag wird keine vollständige Wirkungsfreiheit aller Dienst-/Repositoryimplementierungen abgeleitet. Die Filterung steht nach der Repository-Liste, vor der Projektion; keine SQL-vor-Limit-/Snapshot-/durchgängige Widerrufs- oder erneute Rechteprüfung nach allen awaits behaupten. Der Sammler misst darfKandidatSehen nicht als eigenen PRAEDIKAT_NAMEN-Treffer; hier kein syntaktischer Dienstkettenbeweis, keine Prädikats-/Parser-/Algorithmuserweiterung und keine Assertionlockerung. Nur vorhandene Quellen gelesen und manuelles Urteil ergänzt; keine reale HTTP-/Kandidaten-/KO-/Quellrechts-/DB-/API-/Modell-/Office-/Native-/Netz-/Hostprobe oder Produkt-/Policyänderung. U4/Herkunft/Kopien/Widerrufsrest bleiben offen.",
  },
  "GET /wopi/files/:anhangId": {
    urteil: "DIENST_FILTERT",
    grund:
      "WOPI-Dateiauskunft CheckFileInfo: GET /wopi/files/:anhangId an office-routes.ts:394 nutzt onRequest markenRiegel(:374–392) und den lokalen Bezeichner-Handler wopi(:299–369), der host.bearbeite aufruft. markenRiegel prüft eingerichtete Umgebung und gültige unabgelaufene Signaturmarke für genau diesen Anhang vor dem Rohparser, sonst404/401; wopi liest die Marke erneut. Host bearbeite(office-wopi-host.ts:387–406) prüft festen Pfadregex und serialisiert je Anhang zu bearbeiteSeriell(:210–258). Dieser prüft Marke, heutigen Artikel und Anhang mit Objekt/Office-Format; deps.rechte liest in office-routes.ts:218–222 das heutige freigegebene, nicht abgelaufene Konto mit Rolle/Spaces und den aktuellen KO, rechteFuer(:183–188) bindet darfLesen an ko.read und darfSehen. officeSchreibweg(office-wopi.ts:121–135) liefert ohne darfLesen kein-zugang, Host dann404 vor der CheckFileInfo-Ausgabe. Genau diese namensgebundene Kette bearbeite→bearbeiteSeriell→rechte→rechteFuer→darfSehen ist Grundlage von DIENST_FILTERT; keine vollständige Daten-/Argumentfluss- oder Sicherheits-/Hostabnahme. GET ohne /contents liest das aktuelle Objekt (Arbeitsstand einer laufenden Sitzung, sonst Anhangsobjekt) und dekodiert es, um die tatsächliche Bytezahl zu bestimmen; fehlende Bytes404. Die200-JSON-Antwort stammt aus checkFileInfo(office-wopi.ts:286–309): BaseFileName=Anhangsname, OwnerId=Artikelautor, Size=Dateibytes.length, UserId/Name=Markennutzer und frisch gelesener Kontoname, Version=Artikelfassung-Objektkennung, ReadOnly/UserCanWrite/SupportsUpdate aus Marken-Schreibflag UND heutigem direktem Schreibweg, SupportsLocks=true, UserCanNotWriteRelative=true, SupportsRename=false, optional PostMessageOrigin. Es werden hier keine Dokumentbytes oder Belegausschnitte ausgeliefert; die genannten Datei-/Konto-/Objekt-/Fassungsmetadaten sind dennoch geschützte Ausgabe, keine öffentliche oder metadatenfreie Antwort. Grenzen: vor und nach dem Host kann der gemeinsame Wrapper abschliessenRoh(:155–178) einen beendeten/abgelaufenen Arbeitsstand sichern und die Sitzung danach entfernen; der erste Abschluss liegt VOR der frischen vollständigen Host-Rechteprüfung. Vorab-Sicherungsfehler503 ohne Host, nachträglicher Fehler nur geloggt. Prozesslokale Serialisierung, getrennte KO-/Objekt-/Sitzungs-/Ablageschritte ohne gemeinsame Transaktion und ohne erneute volle Rechteprüfung nach allen awaits; keine durchgängige Widerrufs-/Mehrprozessgarantie. Die Property-Auflösung nimmt den ersten gleichnamigen Treffer der Datei, heute eindeutig. U4 und getrennte GET_LOCK/UNLOCK-Produktfrage bleiben offen. Nur statische Quelllektüre und lokale synthetische Tests des Sammlers; kein tatsächlicher HTTP/WOPI-Aufruf, keine echte Marke, Schlüsselwerte, Signatur-, Datei-, KO-, Objekt-, Beleg-, Sitzungs-, DB-, API-, Office-, SDK-, Modell-, Native-, Netz-, Auth- oder Hostprobe; keine Produkt-/Policyänderung.",
    entscheidung: "darfSehen",
    kette: [
      { datei: "services/app/src/office-wopi-host.ts", funktion: "bearbeite" },
      { datei: "services/app/src/office-wopi-host.ts", funktion: "bearbeiteSeriell" },
      { datei: "services/app/src/routes/office-routes.ts", funktion: "rechte" },
      { datei: "services/app/src/routes/office-routes.ts", funktion: "rechteFuer" },
    ],
  },
  "GET /wopi/files/:anhangId/contents": {
    urteil: "DIENST_FILTERT",
    grund:
      "WOPI-Dateiabruf GET /wopi/files/:anhangId/contents an office-routes.ts:395 liefert echte Dokumentbytes (office-wopi-host.ts:260–274), nicht KEIN_KO_INHALT. markenRiegel und wopi prüfen Konfiguration, signierte unabgelaufene anhanggebundene Marke; Host liest heutigen Artikel/Anhang/Objekt/Office-Format und fragt deps.rechte frisch ab. In office-routes.ts:218–222 liest rechte als Objekt-Property-Callback das freigegebene, nicht abgelaufene Konto mit Rolle/Spaces und den heutigen KO; rechteFuer(:183–188) bindet Lesen an ko.read und darfSehen, officeSchreibweg sperrt ohne Lesbarkeit. Dienstkette wopi→bearbeite→bearbeiteSeriell→rechte→rechteFuer→darfSehen. GET contents liest bei laufender Sitzung den Arbeitsstand, sonst das aktuelle Anhangsobjekt; 200 liefert application/octet-stream mit X-WOPI-ItemVersion aus Artikelversion/Objektkennung, fehlendes Objekt404. Testsammler misst benannte Aufrufe dieser Kette, keine komplette Argument-/Dominanz-/Datenfluss- oder Rechte-/Hostabnahme. Der gemeinsame Wrapper kann bereits vor der frischen vollständigen Host-Rechteprüfung einen beendeten/abgelaufenen Arbeitsstand sichern und Sitzung entfernen; getrennte Schritte, keine gemeinsame Transaktion/Mehrprozess-Serialisierung oder durchgängige Widerrufsgarantie. U4/Kopien/Herkunft und getrennte GET_LOCK/UNLOCK-Produktfrage bleiben offen. Nur statische Quellbindung und synthetische lokale Sammlertests; kein tatsächlicher GET, keine echte Marke/Schlüssel/Signatur-, Dokument-, KO-, Objekt-, Beleg-, Sitzungs-, DB-, API-, Office-, SDK-, Modell-, Native-, Netz- oder Hostprobe. Keine Produkt-/Policyänderung.",
    entscheidung: "darfSehen",
    kette: [
      { datei: "services/app/src/office-wopi-host.ts", funktion: "bearbeite" },
      { datei: "services/app/src/office-wopi-host.ts", funktion: "bearbeiteSeriell" },
      { datei: "services/app/src/routes/office-routes.ts", funktion: "rechte" },
      { datei: "services/app/src/routes/office-routes.ts", funktion: "rechteFuer" },
    ],
  },
  "POST /wopi/files/:anhangId": {
    urteil: "KEIN_KO_INHALT",
    grund:
      "WOPI-Sperrweg: POST /wopi/files/:anhangId ist in office-routes.ts:396 mit onRequest markenRiegel und gemeinsamem wopi-Handler(:299–397) registriert. KEIN_KO_INHALT gilt nur für die gezeigten expliziten Antworten dieses POST-Pfads OHNE /contents: Host antwort/status/kopf ohne json oder bytes (office-wopi-host.ts:312–384). Keine Artikeltexte, Belegausschnitte oder Dokumentkörper; WOPI-GET-Dateiwege und PutFile sind andere Zweige. X-WOPI-Lock kann die aktuelle Sperrkennung tragen, X-WOPI-LockFailureReason bei veralteter neuer Sitzungsbasis die heutige Artikelfassung als ASCII-Text; also geschützte Sperr-/Fassungsmetadaten, keine metadatenfreie/öffentliche/wirkungsfreie Antwort. Manuelles Leseurteil, keine syntaktische Dienstketten-/Dominanz-/Datenflussmessung oder Sicherheits-/Fach-/Datei-/Host-/Gesamtabnahme. markenRiegel prüft eingerichtete Umgebung und gültige, unabgelaufene Signaturmarke für genau den Anhang vor dem40-MiB-Rohparser, sonst404/401; wopi prüft erneut. Je Anhang läuft der Wrapper innerhalb dieses Prozesses nacheinander, vor und nach host.bearbeite kann abschliessenRoh einen beendeten/abgelaufenen Arbeitsstand sichern und die Sitzung erst danach entfernen. Vorab-Sicherungsfehler503 ohne Host, nachträglicher Abschlussfehler nur geloggt. Dieser erste Abschluss liegt VOR der frischen vollständigen Konto-/KO-Rechteprüfung des Hosts; nicht alle Nebenwirkungen hinter diesem späteren Tor behaupten. Host prüft festen Pfadregex, Signatur/Ablauf/Anhangsbindung, heutigen Artikel/Anhang mit Objekt/Office-Format. Rechtecallback(office-routes.ts:183–229) liest freigegebenes, nicht abgelaufenes Konto/Rolle/Spaces und aktuellen KO; ko.read+darfSehen, ko.create/users.manage bestimmen officeSchreibweg, ohne Lesbarkeit404. schreiben ist Markenflag UND heutiger direkter Schreibweg. POST ohne /contents wertet X-WOPI-Override aus: LOCK mit OldLock wird UNLOCK_AND_RELOCK, sonst LOCK/UNLOCK/REFRESH_LOCK/GET_LOCK, unbekannt501. Zusätzliche Schreibflag-Prüfung401 nur für LOCK/REFRESH_LOCK/UNLOCK_AND_RELOCK; UNLOCK und GET_LOCK fallen nicht unter diese äußere Sperre. Neue LOCK-Sitzung verlangt Markenfassung gleich heutiger Artikelfassung, sonst409 mit Versionshinweis; Beitritt zu laufender Sitzung ändert ihre Basis nicht. wendeSperreAn(office-wopi.ts:352–392) liefert GET_LOCK200 mit aktueller/leerem Lockheader, prüft sonst Kennungslänge1–1024 (400), erneuert passende LOCK/REFRESH_LOCK oder wechselt passenden OldLock, beendet passenden UNLOCK; Konflikt409 mit aktueller/leerer Kennung. Neue/erneuerte Sperre30Minuten, abgelaufene wirkt nicht. Bei erfolgreichem UNLOCK mit Arbeitsstand ruft der Host uebernimmIntern(:431–486): Artikel/Format und Rechte erneut lesen, Übernahme nur bei direktem Weg; entscheideUebernahme verlangt Sitzungsbasis/Arbeitsstand und gleiche Artikelfassung. Über koWopiZugriff(office-artikel.ts:197–227) wird uebernimmOfficeFassung mit Objekt/Größe und expectedVersion aus Sitzungsbasis aufgerufen; STALE_WRITE wird KO_STALE, dann als fremde-aenderung neu gelesen, andere Fehler werden weitergeworfen. Der Adapter liefert nur neue version weiter und reicht belegOffen nicht durch. Die Übernahme kann eine neue KO-/Anhangsfassung bewirken; sie ist weder bloße Sperrpflege noch durch HTTP200 als vollständiger Übernahme-/Belegnachweis garantiert: Der Sperrweg protokolliert das Übernahmeergebnis und kann trotz ausbleibender Übernahme erfolgreich entsperren. Bei Status200 und nicht GET_LOCK schreibt er anschließend Sperre/Basis/Arbeitsstand fort oder beendet die Sitzung über hostAblage; dort bleibt ein Arbeitsstand zunächst als beendet erhalten, bis der Wrapper ihn zuordnet/sichert und die Sitzung entfernt. Mehrere getrennte KO-/Beleg-/Sitzungs-/Ablageschritte, keine gemeinsame Transaktion/Rückroll-/Mehrprozess-Serialisierungs- oder durchgängige erneute Rechteprüfungsgarantie. U4, Herkunft/Kopien/Widerrufsrest offen. Hier ausschließlich statische Quelllektüre mit urteil/grund; kein tatsächlicher POST/LOCK/UNLOCK/GET, keine echte Marke/Schlüsselwerte gelesen/erzeugt oder Signaturprüfung ausgeführt, keine KO-/Objekt-/Beleg-/Sitzungs-/DB-/Office-/API-/SDK-/Modell-/Native-/Netz-/Hostwirkung und keine Produkt-/Policyänderung.",
  },
  "POST /wopi/files/:anhangId/contents": {
    urteil: "KEIN_KO_INHALT",
    grund:
      "WOPI PutFile: POST /wopi/files/:anhangId/contents ist in office-routes.ts:397 mit onRequest markenRiegel und gemeinsamem wopi-Handler registriert (:299–397). KEIN_KO_INHALT bezieht sich ausschließlich auf die gezeigten expliziten Antworten dieses Methoden-/Pfadzweigs: bei Erfolg HTTP200 mit json:{} und X-WOPI-ItemVersion aus gelesener Artikelfassung und NEUER Objekt-ID; Vom Host gebaute Ablehnungen liefern leeren Körper, bei409 zusätzlich X-WOPI-Lock. Kein ausgelieferter Artikeltext, Belegausschnitt oder Dokumentbytekörper. Header sind dennoch geschützte Versions-/Objekt-/Sperrmetadaten; keine Behauptung metadatenfreier oder öffentlicher Antwort, keine Gleichsetzung mit den beiden WOPI-GET-Dateiwegen. Das ist ein begründetes manuelles Leseurteil, keine syntaktische Dienstketten-/Dominanz-/Datenflussmessung und keine Sicherheits-/Fach-/Datei-/Host-/Gesamtabnahme. Der Riegel prüft vor dem 40-MiB-Rohkörperparser die eingerichtete Umgebung und gültige, unabgelaufene Signaturmarke für genau diesen Anhang, sonst404/401. wopi prüft die Marke nochmals und serialisiert je Anhang innerhalb dieses Prozesses. VOR dem Hostweg kann abschliessenRoh einen beendeten/abgelaufenen Arbeitsstand in der Office-Ablage sichern und die Sitzung erst danach entfernen; Sicherungsfehler503 ohne Hostaufruf. Dieser nachgeholte Abschluss liegt VOR der frischen vollständigen Konto-/KO-Rechteprüfung des Hosts, also nicht pauschal alle Nebenwirkungen hinter diesem späteren Tor behaupten. Host bearbeite prüft den Pfad mit festem Regex und ruft seriell bearbeiteSeriell (office-wopi-host.ts:175–238,387–406). Dort Signatur/Ablauf/Dateibindung erneut, Artikel/Anhang/Office-Format müssen vorhanden sein. deps.rechte ist in office-routes.ts:218–222 an frisch gelesenes freigegebenes, nicht abgelaufenes Konto, Rolle/Spaces und aktuellen KO gebunden; rechteFuer(:183–188) verwendet ko.read+darfSehen, ko.create und users.manage. officeSchreibweg ohne Leserecht kein-zugang404; PutFile schreibt nur wenn Markenflag UND heutiger Schreibweg direkt. entscheidePutFile(office-wopi.ts:424–449) fordert Schreibflag401, wirksame passende Sperre409 und Objektspeichergrößenprüfung413; laufende Sitzung zusätzlich erforderlich. PutFile-Zweig(host:276–309) legt die eingehenden Bytes als base64-Daten-URL mit Name/MIME des bestehenden Anhangs und owner=Markennutzer in deps.objekte.put ab und schreibt die neue Objekt-ID/Größe als Arbeitsstand in die Sitzung. Keine unmittelbare Übernahme als KO-Fassung in diesem Zweig; bestehender Artikelanhang wird hier nicht ersetzt. Danach merkt der Router bei200 den Schreiber und versucht einen Abschluss erneut; dessen Fehler wird nur geloggt, die Hostantwort bleibt. Objektanlage, Sitzungsfortschreibung, Schreibervermerk und mögliche Sicherung/Entfernung sind getrennte Schritte; keine gemeinsame Transaktion/Rückroll- oder Mehrprozess-Serialisierungsgarantie. Keine vollständige erneute Rechte-/Fassungs-/Sperrprüfung nach allen asynchronen Speicheraufrufen und keine Dateiinhalt-/Dokumentgültigkeitsgarantie aus der MIME-/Größenprüfung. U4, Herkunft/Kopien/Widerrufsrest offen. Hier nur statische Quelllektüre mit genau urteil/grund; kein tatsächlicher POST/PutFile/GET, keine echte Marke oder Schlüsselwerte gelesen/erzeugt, keine Signaturprüfung ausgeführt und keine Objekt-/Sitzungs-/DB-/Office-/API-/SDK-/Modell-/Host-/Native-/Netzwirkung oder Produkt-/Policyänderung.",
  },
  "GET /api/kos/:id/office/:anhangId": {
    urteil: "DIENST_FILTERT",
    grund:
      "Office-Anhangslage lesen: office-routes.ts:399–434 verlangt zuerst ko.read und ruft direkt artikelOder404(:231–253) mit heutigem KO/Anhang und darfSehen auf; nicht vorhanden oder unsichtbar gleiche404, kein Office-Format/Objekt400, Schreibweg aus rechteFuer. DIENST_FILTERT mit genau EINEM Kettenglied office-routes.ts::artikelOder404 und Entscheidung darfSehen; syntaktische Dienstkette, kein vollständiger Dominanz-/Argumentbindungs-/Datenfluss-/Transaktionsbeweis. Der GET ist im Produkt nicht wirkungsfrei: Nach dem Lesetor ruft er abschliessen auf (:180–181), innerhalb dieses Prozesses je Anhang serialisiert (:134–148). abschliessenRoh(:155–178) lässt fehlende/noch gesperrte Sitzungen stehen; bei beendetem/abgelaufenem Arbeitsstand liest er den KO erneut zur Anhangszuordnung, lässt eine nicht zuordenbare Referenz stehen, sichert einen vom aktuellen Objekt abweichenden Arbeitsstand mit letztem Schreiber und Zeit in der Office-Ablage und löscht erst danach die Sitzung. Ohne abweichenden Arbeitsstand entfällt diese Sicherung. Das schreibt Office-Ablagezustand, keine Artikel-/Dokumentfassung. SpeicherOfficeAblage/PgOfficeAblage deduplizieren Sicherung je Anhang/Objekt; PG führt Sicherung und Sitzungsentfernung als getrennte Anfragen aus, keine gemeinsame Transaktion aus dieser Stelle. Scheitert der Abschluss, loggt der GET den Fehler und beantwortet die Lage trotzdem; die erhaltene Referenz erlaubt einen späteren Versuch, keine Garantie vollständiger Sicherung aus HTTP200. Danach verlaufVon(:264–271) aus versionsOf/evidenceOf desselben KO und anhangVerlauf(office-artikel.ts:254–313), Vereinigen von Anhang-Belegen/Fassungssnapshots nach Fassung/Objekt, geordnet und auf Objektwechsel verdichtet, mit aktuell/restoredFrom nach dem vorher gelesenen KO. Antwort200 enthält Office-Format/Bearbeitbarkeit/Schreibweg, Editor-Einrichtungsflag, KO-Fassung/-Status, Verlauf mit Objekt-/Autor-/Zeitbezug, belegstellenZumAnhang(:340–374) mit Quellen-ID/Label/excerpt und aktuell/frueher/ausFassung sowie peerValidated nur bei ausdrücklich true. Damit enthält die Antwort geschützte Belegtextausschnitte, nicht nur Metadaten; keine vollständigen Dokumentbytes. sitzungsstand(:278–288) nennt nur laeuft und gegebenenfalls Basisfassung/offenen Arbeitsstand. gesicherteAm(:273–276) filtert auf denselben KO und Anhang, gibt Objekt-ID/Zeit und eigen=(letzter Schreiber gleich Nutzer) zurück, keine alleinige Eigentümerauswahl der Liste. Nach Abschluss-/Verlaufs-/Ablage-awaits kein erneutes vollständiges Nutzer-/KO-/Quellrechtstor; Antwort nutzt die anfänglich gelesene Lage plus getrennte spätere Ablagelesungen, keine atomare Momentaufnahme oder allgemeine Widerrufs-/Herkunfts-/Kopien-/Verfügbarkeits-/Datei-/Fach-/Hostgarantie. Historische Snapshots/Belegausschnitte erhalten hier keine gesonderte heutige Quellrechtsprüfung; U4 bleibt offen. Kein vorFassungsschritt und kein Verbot laufender Editorsitzungen für diesen Lesepfad. Hier nur statisches Urteil mit genau urteil/grund/entscheidung/kette; kein tatsächlicher GET oder Abschluss-/Sicherungs-/Lösch-/DB-/Objekt-/Office-/API-/SDK-/Modell-/Host-/Native-/Netzaufruf, keine Produkt-/Policyänderung.",
    entscheidung: "darfSehen",
    kette: [{ datei: "services/app/src/routes/office-routes.ts", funktion: "artikelOder404" }],
  },
  "POST /api/kos/:id/office/:anhangId/sitzung": {
    urteil: "DIENST_FILTERT",
    grund:
      "Office-Editorzugang für einen sichtbaren Anhang vorbereiten: office-routes.ts:436–501 verlangt zuerst ko.read und ruft direkt artikelOder404(:231–253) mit heutigem KO/Anhang und darfSehen auf,sonst gleiche404;Office-Format und Objekt geprüft sonst400,Schreibweg berechnet. DIENST_FILTERT mit genau EINEM Kettenglied office-routes.ts::artikelOder404,Entscheidung darfSehen;syntaktische Dienstkette,kein vollständiger Dominanz-/Argumentbindungs-/Datenfluss-/Transaktionsbeweis. Kein vorFassungsschritt und kein Verbot laufender Editorsitzungen dieses Wegs. Fehlende Editor-Einrichtung503. Der Handler liest über holeDiscovery die konfigurierte Editor-Discovery;Standardimplementierung office-routes.ts:92–97 ist ein fetch mit10sTimeout und HTTP-Erfolgsprüfung. Das ist im Produkt ein echter Netzwerkabruf,nicht hier ausgeführt. Discovery-Fehler502 ohne Dokumentöffnung. leseDiscovery(office-artikel.ts:122–134) extrahiert angebotene Aktionen;editorAktion(:141–159) wählt edit nur bei Schreibweg direkt,sonst view,mit passender Endung oder MIME,entfernt WOPI-Platzhalter und kombiniert Pfad/Abfrage mit der konfigurierten Editor-Herkunft sowie WOPISrc für diesen Anhang. Keine Aktion502 OFFICE_FORMAT_NICHT_ANGEBOTEN. Konfigurierte Herkünfte können laut Leser HTTP oder HTTPS sein;keine allgemeine HTTPS-/Betreiber-/Netzvertrauensabnahme aus dieser Fundstelle. stelleZugangsmarkeAus(office-wopi.ts:194–203) bindet KO-ID,Anhang-ID,Nutzer-ID,Schreibflag und aktuelle Fassung sowie Ablauf und signiert mit dem übergebenen Serverschlüssel;Nutzlast ist base64url-kodiert,nicht verschlüsselt. Markengültigkeit laut Konstante zehn Stunden. Hier keine Umgebungswerte,Schlüssel oder echte Marken gelesen/erzeugt/ausgegeben. Erfolg200 no-store mit Editor-Adresse/-Herkunft,Zugangsmarke/Ablauf,Schreibweg und KO-Fassung;keine Datei-/Folien-/Volltextantwort,aber geschützte KO-/Zugangsmetadaten hinter dem Lesetor. Der Handler ruft selbst weder Sitzungsablage.schreibe noch host.bearbeite/uebernimm oder Objekt-/Artikelmutation auf und öffnet keinen nativen Editor. Die eigentliche WOPI-Sitzung und mögliche Lese-/Schreibwirkungen entstehen erst über getrennte Folgeanfragen,keine dauerhafte Sitzungsanlage oder erfolgreiche Dokumentöffnung aus dieser Antwort behauptet. Vorhandene WOPI-Riegel/Host prüfen Markensignatur,Dateibindung/Ablauf und aktuelle Nutzer-/KO-Rechte separat;diese späteren Wege sind nicht mit dieser Markenausgabe atomar abgenommen. Anfangs gelesenes user/KO/Schreibweg/Fassung wird nach dem Discovery-await nicht erneut vollständig geprüft;spätere Rechteänderung oder Dateiänderung bleibt eigener Prüfzeitpunkt. Erstellung eines signierten Zugangs ist keine Fach-/Datei-/Office-Host-/Sitzungsdauer-/Verfügbarkeits-/Gesamtabnahme;keine allgemeine Herkunfts-/Rechteentzugs-/Kopienprüfung,U4 offen. Keine Dokumentbytes oder Modellanfrage werden im gelesenen Vorbereitungs-Handler versandt;der Discoveryabruf bleibt reale Produkt-Nebenwirkung. Hier nur statisches Urteil mit genau urteil/grund/entscheidung/kette;kein tatsächlicher POST oder Discoveryabruf,keine echte Zugangsmarke und kein Schlüsselzugriff,keine Editor-/Office-/API-/DB-/SDK-/Modell-/Hostwirkung und keine Produkt-/Policyänderung.",
    entscheidung: "darfSehen",
    kette: [{ datei: "services/app/src/routes/office-routes.ts", funktion: "artikelOder404" }],
  },
  "POST /api/kos/:id/office/:anhangId/uebernahme": {
    urteil: "DIENST_FILTERT",
    grund:
      "Editor-Arbeitsstand bewusst in den Artikel übernehmen: office-routes.ts:503–553 verlangt zuerst ko.create und ruft direkt artikelOder404(:231–253): heutiges KO/Anhang nur bei darfSehen,sonst gleiche404;Office-Format/Objektprüfung sonst400,Schreibweg berechnet. DIENST_FILTERT mit genau EINEM Kettenglied office-routes.ts::artikelOder404 und Entscheidung darfSehen. Kein vorFassungsschritt und kein Tor 'keine aktive Editorsitzung' dieses Endpunkts behauptet;die aktive Sitzung liefert gerade den Arbeitsstand. Syntaktische Dienstkette,kein vollständiger Dominanz-/Argumentbindungs-/Datenfluss-/Transaktionsbeweis. Ohne eingerichteten Host503. host.uebernimm erhält nur serverseitige Anhang-/KO-Kennung und aktuellen Nutzer,keine Objektkennung oder Dateibytes aus dem Rumpf. Der Host serialisiert je Anhang in diesem Prozess(office-wopi-host.ts:189–203,409–423),liest die Sitzung und behandelt nur eine noch wirksame Sperre als laufend. uebernimmIntern(:431–486) liest Artikel/Anhang/Format erneut und prüft officeSchreibweg mit deps.rechte;office-routes.ts:218–221 liest dafür Konto und KO frisch,verlangt approved/nicht abgelaufenen Kontozugang,aktuelle Rolle/Freigabe/lesbare Spaces und darfSehen,sonst keine Rechte. officeSchreibweg verlangt Lesbarkeit,Bearbeitbarkeit/ko.create und bei validiertem Artikel users.manage für direkten Schreibweg. Keine atomare einheitliche Momentaufnahme aller Artikel-/Konto-/Rollenstände behauptet. entscheideUebernahme(office-wopi.ts:501–520) verlangt laufende Basisfassung,gespeicherten Arbeitsstand und gleiche aktuelle Artikelfassung;sonst ohne-sitzung/ohne-arbeitsstand/fremde-aenderung. Keine ausschließliche Arbeitsstandautor-/Editorbesitzerprüfung dieses Aufrufs behauptet: heutiger berechtigter Aufrufer wird actor. Übernahmeobjekt und Größe stammen nur aus der Sitzung. koWopiZugriff(office-artikel.ts:197–227) ruft uebernimmOfficeFassung mit erwarteter Version auf;Dienst schreibt neue Artikelfassung/Anhang/History/Snapshot/Audit und trägt Beleg außerhalb nach. Adapter normalisiert STALE_WRITE zu KO_STALE;Host fängt KO_STALE ab und meldet fremde Änderung mit neu gelesener Version. BelegOffen des Dienstes wird vom Adapter nicht weitergereicht,der Host liefert nur neue version;keine behauptete Belegvollständigkeit aus erfolgreicher HTTP-Antwort. Nach erfolgreicher Übernahme wird die Sitzung separat auf neue basisFassung mit alter Sperre und ohne Arbeitsstand fortgeschrieben;scheitert das,kann der Artikel schon geschrieben sein,kein gemeinsamer Artikel-/Beleg-/Sitzungs-/Antwort-Rollback. Erfolg200 mit fassung und wörtlichem status offen,kein vom Adapter zurückgegebenes ko.status-Feld oder Fachprüfungsbeleg. Fremde Änderung409 mit Versionsmetadaten und Hinweis,Arbeitsstand bleibe im Editor und werde beim Schließen gesichert;dieser Handler führt selbst keine Schließ-/Sicherungsabnahme aus. Ohne laufende Sitzung409 OFFICE_KEINE_SITZUNG,ohne Arbeitsstand409 OFFICE_NICHTS_GESPEICHERT,nicht-erlaubt403 mit Vorschlags-/Verbotshinweis. Keine Datei-/Folien-/Volltextantwort,aber KO-Fassungs-/Konfliktmetadaten hinter heutigem Lesetor und echte Schreibwirkung. Serialisierung nur je Hostinstanz/Prozess,optimistische Version schützt konkrete Schreibkonflikte,keine verteilte/fortlaufende Rechte-/Rollen-/Sitzungs-/Beleg-/Datei-/Fach-/Host-/Gesamtgarantie. Historische Herkunft/Kopien und U4/allgemeiner Widerrufsrest bleiben offen. Dieser Weg liest/parst keinen neuen Dateiinhalt und startet keinen Editor;keine Dateiwiederöffnungs-/Inhalts-/Office-Hostprobe aus dem Urteil ableiten. Kein ausdrücklicher Modell-/Recherche-/Netzaufruf im gelesenen Übernahmepfad. Hier nur statisches Urteil mit genau urteil/grund/entscheidung/kette;kein tatsächlicher POST,kein Arbeitsstand übernommen,keine Artikel-/Objekt-/Beleg-/Audit-/Sitzungswirkung und kein Office-/API-/DB-/SDK-/Modell-/Hostaufruf;keine Produkt-/Policyänderung.",
    entscheidung: "darfSehen",
    kette: [{ datei: "services/app/src/routes/office-routes.ts", funktion: "artikelOder404" }],
  },
  "POST /api/kos/:id/office/:anhangId/ergaenzung/uebernehmen": {
    urteil: "DIENST_FILTERT",
    grund:
      "PP06-Ergänzung bewusst in eine Präsentationsdatei übernehmen: office-routes.ts:628–737 verlangt zuerst ko.create, Datenpunktablage sonst503, dann prozesslokales nacheinander je Anhang und innerhalb davon vorFassungsschritt(:557–588: erneut ko.create,artikelOder404 :231–253 mit heutigem KO/Anhang/darfSehen sonst gleiche404,Office-Format/Objekt,direkter Schreibweg sonst403,keine laufende Editorsitzung sonst409). DIENST_FILTERT mit genau vorFassungsschritt→artikelOder404 in office-routes.ts,Entscheidung darfSehen;syntaktische Dienstkette,kein vollständiger Dominanz-/Argumentbindungs-/Datenfluss-/Transaktionsbeweis. leseErgaenzungsSuche begrenzt Zielort/Datenlücke und höchstens zehn Quellartikel,Anhang muss zur Route passen. ergaenzungsVorschau wird vor dem Schreiben neu berechnet;praesentationDatenUmgebung.artikel verlangt ko.read+darfSehen,folien liest nur einen lesbaren PPTX-Anhang. Vorschau verlangt Textplatzhalter<=2000 Zeichen,liest Datenpunkte aus Zielartikel und gewählten sichtbaren Quellartikeln,max200 Kandidaten,mit sicht und kontrollAnschluss;prüft numerischen Wert,Zeitraum/Einheit/Währung/Bezugsgröße,Prognose-/Annahmen-/Modellbezug und offene Prüfzustände. verwendbarIn verfolgt Heimat/Quellen/Korrekturen/Recheneingaben begrenzt und prüft Ziel-Space,Schutzrang,Autorausnahme/Quellleser;keine globale vollständige Herkunfts-/Widerrufsgarantie aus dieser begrenzten Prüfung. sicht kann abhängige Inhalte maskieren,u.meta liest Metadaten ohne eigenes Lesetor,u.datenpunkt liest roh;kein allgemeines vollLesbar- oder atomarer Herkunftsbeweis behauptet. Kandidat muss vorhanden,passend und mit erneut berechnetem Token identisch sein,sonst409 PP06_VORSCHAU_GEAENDERT. Vergleichstoken bindet Ziel-/Dateifassung,Suchrahmen,Platzhalter und Kandidatenstand,ist keine Zugangsmarke oder Transaktion. Danach Datenpunkt nochmals roh lesen;keine behauptete atomare Gleichzeitigkeit aller Vorschau-/Quell-/Daten-/Dateistände. ergaenzungsDatenbeleg schreibt klara-pp06-v1 mit Basis,Datensatz-ID/Fassung/Wert/Fingerabdruck und Folienbindung in ppt/klara/pp06-<Token>.json. ergaenzungsAuftrag erstellt einen ausdrücklich nutzerbeauftragten Texttausch alt→neu mit Zahlenbeleg und Basisfassung;Handout/Notizen aus,Änderungsübersicht des gemeinsamen Kerns bleibt möglich. fuehreNachbearbeitungAus nutzt anfänglich gelesenen Artikel/Anhang,gestoppt:()=>false und Wirkungsliste;echte Objekt-/Fassungs-/Folgeproduktwirkungen,kein Rollback. Dieses direkte Kernaufrufen hat nicht den Nachbearbeitungs-Laufcache oder dessen Stopp-Endpunkt als eigene Zusage. Nur zustand gespeichert und pruefung.ok gelten hier als Dateibestätigung,sonst409 mit vollständigem dokument-Bericht;das ist begrenzte Struktur-/Textprüfung,keine Fach-/Office-Hostabnahme. Danach neue Umgebung,heutiger sichtbarer Zielartikel,binde prüft Ort/Wert am erneut gelesenen Dokument und ergänzt Bindung,ohne Herkunft/Prüfungen zu duplizieren;datenpunkte.ersetzen mit erwartetem dp.stand ist eigene optimistische Datenpunktwirkung. Konflikt nach Dateispeicherung409 PP06_BINDUNG_OFFEN mit dokument,auch Catch bei bereits gespeicherter Datei;Fehler nach anderen Wirkungen500 PP06_TEILFEHLER mit Wirkungsliste;vor Wirkung DatenFehler404/413/400,NachbearbeitungsFehler413/400,sonst fassungsfehler. Erfolg no-store mit datenpunktId,vollständigem dokument und bindung gespeichert. Antwort enthält echte Änderungs-/Datei-/Fassungs-/Folien-/Folgeproduktinhalte oder Teilwirkungen,keine inhaltsfreie Statusklasse. Dateispeicherung,Wiederöffnungsprüfung und spätere Herkunftsbindung sind nicht gemeinsam transaktional;Serialisierung gilt nur je Prozess/Anhang,keine verteilte/fortlaufende Rechte-/Sitzungs-/Quell-/Bindungs-/Antwortgarantie. Umgebungen verwenden das vorher gelesene user-Objekt;keine erneute Konto-/Rollenabnahme vor jedem await behauptet. U4/allgemeiner Widerrufsrest sowie Datei-/Fach-/Host-/Gesamtabnahme bleiben offen. Kein ausdrücklicher Modell-/Recherche-/Netzaufruf im gelesenen PP06-Pfad. Hier nur statisches Urteil,kein tatsächlicher POST,keine Ergänzung übernommen,keine Datei-/Artikel-/Objekt-/Datenpunkt-/Beleg-/Auditwirkung und kein Office-/API-/DB-/SDK-/Modell-/Hostaufruf;keine Produkt-/Policyänderung.",
    entscheidung: "darfSehen",
    kette: [
      { datei: "services/app/src/routes/office-routes.ts", funktion: "vorFassungsschritt" },
      { datei: "services/app/src/routes/office-routes.ts", funktion: "artikelOder404" },
    ],
  },
  "POST /api/kos/:id/office/:anhangId/zurueckholen": {
    urteil: "DIENST_FILTERT",
    grund:
      "Früheren Office-Anhangstand als neue Artikelfassung zurückholen: office-routes.ts:739–785 verlangt zuerst vorFassungsschritt(:557–588): ko.create und artikelOder404(:231–253) mit heutigem KO/Anhang,darfSehen sonst gleiche404,Office-Format/Objekt,direkter Schreibweg sonst403,keine laufende Editorsitzung sonst409. DIENST_FILTERT mit genau vorFassungsschritt→artikelOder404 in office-routes.ts und Entscheidung darfSehen;syntaktische Dienstkette,kein vollständiger Dominanz-/Argumentbindungs-/Datenfluss-/Transaktionsbeweis. ausFassung und expectedVersion müssen Ganzzahlen>=1 sein,sonst400. verlaufVon(:264–271) liest Versionen und Belege desselben Artikels;anhangVerlauf(office-artikel.ts:254–312) vereint Beleg- und Snapshot-Objektstände dieses Anhangs je Fassung/Objekt,sortiert und überspringt aufeinanderfolgende gleiche Objektkennungen;nur jüngste Zeile mit heutigem Objekt wird aktuell markiert. Auswahl exakt zeile.version===ausFassung und !zeile.aktuell;keine beliebige objectId aus dem Rumpf. Nicht jede KO-Fassung hat eine eigene Verlaufszeile;fehlende ausgewählte Zeile oder Objektmetadaten400 INVALID. Kein Versprechen,dass jeder historische Stand verfügbar oder inhaltlich verschieden vom heutigen Objekt ist. Objektmetadaten liefern Größe,keine Dateibytes/Verlaufsliste in der Antwort. uebernimmOfficeFassung(service.ts:4497–4607) erhält serverseitige KO-/Anhang-/Objektkennung,Größe,expectedVersion,restoredFrom:ausFassung und aktuellen actor. Bei restoredFrom fordert der Dienst zusätzlich eine passende Anhang-/Objektzuordnung entweder in der Belegkette oder in einem Versionssnapshot dieses KO,sonst INVALID;die exakte angefragte Fassungszeile wählt der Handler,der zusätzliche Dienstcheck ist kein zweiter vollständiger Nachweis ihrer Fassungsnummer. mutateKoTx prüft erwartete aktuelle Version und vorhandenen Anhang,erzeugt nächste Fassung mit ausgewählter alter Objektkennung/Größe,History anhangGeaendert/anhangZurueckAus,Snapshot und Audit. Keine alte Fassung wird überschrieben,kein neues Dateibyte-Objekt hochgeladen;heutiger Anhang verweist danach auf den ausgewählten früheren Stand. Beleg folgt außerhalb der Artikelmutation;Fehler lässt neue Fassung bestehen und setzt belegOffen:true. Antwort200 nur fassung:ko.version,status:ko.status,belegOffen:geschriebene KO-Metadaten hinter heutigem Lesetor,kein Datei-/Folien-/Volltextdownload. Status aus Dienst ist keine Fach-/Officeformat-/historische Inhaltsprüfung;dieser Weg liest/parst alte Dateibytes nicht. KO_STALE/STALE_WRITE409;INVALID/NOT_FOUND400 mit Diensthinweis,sonstige Fehler weitergereicht(fassungsfehler607–621). Kein nacheinander um diesen Handler,keine erneute vollständige Sichtbarkeits-/Schreibweg-/Editorsitzungsprüfung nach allen awaits;optimistische Versionsbindung ist keine atomare Rechte-/Verlauf-/Objekt-/Beleg-/Antwortgarantie. Belegnachtrag nicht Teil einer gemeinsamen Artikel-/Beleg-Gesamttransaktion;keine allgemeine Rollback-/Wiederherstellungszusage. Keine Sicherungsliste/entferneGesichert dieses Wegs und keine frühere Sicherungsautor-Eigentümerregel behauptet. Verdrahtung build-app.ts:5413–5425 mit services.ko/objects/officeAblage und guards. Historische Referenzbindung und heutiges Ziel-KO-Tor schließen globale Herkunfts-/Rechteentzugs-/Kopienprüfung nicht;U4/allgemeiner Widerrufsrest offen. Kein ausdrücklicher Modell-/Netzaufruf im gelesenen Rückholpfad. Hier nur statisches Urteil mit genau urteil/grund/entscheidung/kette;kein tatsächlicher POST,keine frühere Datei zurückgeholt,keine Artikel-/Objekt-/Beleg-/Auditwirkung und kein Office-/API-/DB-/SDK-/Modell-/Hostaufruf;keine Produkt-/Policyänderung oder echte Datei-/Fach-/Host-/Gesamtabnahme.",
    entscheidung: "darfSehen",
    kette: [
      { datei: "services/app/src/routes/office-routes.ts", funktion: "vorFassungsschritt" },
      { datei: "services/app/src/routes/office-routes.ts", funktion: "artikelOder404" },
    ],
  },
  "POST /api/kos/:id/office/:anhangId/gesichert": {
    urteil: "DIENST_FILTERT",
    grund:
      "Gesicherten Office-Konfliktstand bewusst als neue Artikelfassung übernehmen: office-routes.ts:787–828 ruft zuerst vorFassungsschritt(:557–588),das ko.create verlangt und über artikelOder404(:231–253) das heutige KO samt Anhang nur bei darfSehen liest,sonst gleiche404;danach Office-Format/Objekt,Schreibweg direkt sonst403 und keine laufende Editorsitzung sonst409. DIENST_FILTERT mit genau vorFassungsschritt→artikelOder404 in office-routes.ts und Entscheidung darfSehen;syntaktische Dienstkette,kein vollständiger Dominanz-/Argumentbindungs-/Datenfluss-/Transaktionsbeweis. expectedVersion muss Ganzzahl>=1 sein. gesicherteAm(:274–275) liest nur die Sicherungsliste dieses Anhangs und filtert zusätzlich auf dieselbe koId;objectId aus dem Rumpf wählt nur daraus einen Host-vermerkten Stand,keine beliebige Objektkennung. Kein Vergleich stand.nutzerId mit aktuellem Nutzer: Übernahme richtet sich nach heutigem Artikel-Schreib-/Lesetor,nicht ausschließlich nach früherem Sicherungsautor. Unbekannter Stand/fehlende Version400,fehlende Objektmetadaten400;keine Dateibytes oder Sicherungsliste in der Antwort. Dienst uebernimmOfficeFassung(service.ts:4497–4607) erhält serverseitige KO-/Anhang-/Standkennung,Objektgröße,expectedVersion und aktuellen actor;bei diesem Weg kein restoredFrom und keine zusätzliche historische Beleg-/Snapshotzuordnung wie beim Zurückholen. mutateKoTx prüft erwartete aktuelle Fassung und vorhandenen Anhang,erzeugt nächste Fassung mit neuem Anhangobjekt/Größe,History,Snapshot und Audit;keine beliebige Clientdatei wird hochgeladen. Anschließend appendEvidence außerhalb der Artikelmutation: dessen Fehler lässt die Fassung bestehen und setzt belegOffen:true. Der Handler entfernt erst danach den Sicherungseintrag und antwortet200 mit fassung:ko.version,status:ko.status,belegOffen;also Metadaten des tatsächlich geschriebenen Wissensobjekts hinter dem Lesetor,kein Datei-/Folien-/Volltextdownload. Fachstatus ist der vom Dienst zurückgegebene,nicht durch diese Antwort als fachlich geprüft/validiert abgenommen. Sicherungsablage und Artikelmutation/Belegnachtrag bilden keine gemeinsame Transaktion;scheitert entferneGesichert nach Übernahme,kann der Artikel bereits geändert sein,obwohl der Handler einen Fehler weitergibt. KO_STALE/STALE_WRITE409;INVALID/NOT_FOUND400 mit Diensthinweis,sonstige Fehler weitergereicht(fassungsfehler607–621). Kein nacheinander um diesen Handler,keine erneute vollständige Sichtbarkeits-/Schreibweg-/Editorsitzungsprüfung nach allen awaits,keine atomare Rechte-/Version-/Sicherung-/Beleg-/Antwortgarantie. SpeicherOfficeAblage ist nur Prozessspeicher,PgOfficeAblage persistiert Sicherungen und löscht nach Anhang/Objekt;hier keine reale Datenbankabfrage/Persistenz-/Neustartprobe oder Dateiwiederherstellung ausgeführt. Reale Verdrahtung build-app.ts:5413–5425 mit services.ko/objects/officeAblage und guards. Leseurteil bindet die heutige Zugriffskette für diesen einzelnen Weg,keine globale Neuprüfung früher kopierter Inhalte oder Herkunftsrechte;U4/allgemeiner Widerrufsrest offen. Kein ausdrücklicher Modell-/Netzaufruf im gelesenen Übernahmepfad. Hier nur statisches Urteil mit genau urteil/grund/entscheidung/kette,kein tatsächlicher POST,kein Sicherungsstand übernommen/entfernt,keine Artikel-/Objekt-/Beleg-/Auditwirkung und kein Office-/API-/DB-/SDK-/Modell-/Hostaufruf;keine Produkt-/Policyänderung oder echte Fach-/Datei-/Host-/Gesamtabnahme.",
    entscheidung: "darfSehen",
    kette: [
      { datei: "services/app/src/routes/office-routes.ts", funktion: "vorFassungsschritt" },
      { datei: "services/app/src/routes/office-routes.ts", funktion: "artikelOder404" },
    ],
  },
  "POST /api/kos/:id/office/:anhangId/nachbearbeitung": {
    urteil: "DIENST_FILTERT",
    grund:
      "Office-Nachbearbeitung von PowerPoint mit inhaltsführendem Ergebnis: office-routes.ts:859–983 verlangt zuerst vorFassungsschritt (:557–588: ko.create,artikelOder404 :231–253 mit heutigem KO/Anhang und darfSehen,sonst gleiche404;Format/Objekt,direkter Schreibweg sonst403,keine laufende Editorsitzung sonst409),PPTX sonst400 und gültigen Auftrag. DIENST_FILTERT mit vorFassungsschritt→artikelOder404 in office-routes.ts,Entscheidung darfSehen;syntaktische Dienstkette,kein lückenloser Dominanz-/Argumentbindungs-/Datenfluss-/Transaktionsbeweis. Eigener prozesslokaler Lauf unter KO/Anhang/laufId: fremder Besitzer409,aktiver Lauf409;fertiger eigener Lauf liefert vollständiges gespeichertes Ergebnis plus wiederholt:true mit Status500/409/200. Das anfängliche heutige Lesetor gilt auch hier,jedoch keine globale Neuprüfung aller kopierten früheren Quellinhalte/anderen Quellen;U4 bleibt offen. Neuer Lauf wird innerhalb dieses Prozesses je Anhang serialisiert und führt fuehreNachbearbeitungAus mit dem anfänglich gelesenen Artikel/Anhang/Nutzer aus;kein erneutes vollständiges Berechtigungs-/Schreibweg-/Editorsitzungstor nach Warten oder vor jeder Wirkung. Kern office-nachbearbeitung.ts:864–888 liest passende aktuelle/historische Basis über verlaufVon (:264–271),Versions-/Belegkette und Objektspeicher;938–1487 liest/parst PPTX und verarbeitet ausdrücklich übergebene Änderungs-/Notizaufträge mit Herkunft/Zahlenbelegen. Antwort enthält Basis-/neue Fassungen,Objektkennungen,Änderungsübersicht mit Folientiteln,alt/neu und Gründen,Notizen,Konflikttext/heutigen Text,private Folgeproduktmetadaten und begrenzte Wiederöffnungsprüfung;deshalb keine inhaltsfreie Status- oder reine Eigentümerklasse. Vor neuem Speichern wird heutiges KO/Anhangobjekt mit basisFassung/basisObjectId verglichen;Konflikt meldet geänderte heutige Folien und kann einen privaten Entwurf speichern. Vergleich/optimistische Übernahme ersetzt keine atomare Rechte-/Quell-/Datei-/Gesamtabnahme. Speicherfolge: neue Bytes als privates Quell-Derivat hochladen,Wirkung melden,Stopp erneut prüfen,uebernimmOfficeFassung mit expectedVersion,danach gespeicherte Datei lesen und bekannte Änderungen/Notizen/Teile prüfen;mehrere reale nicht gemeinsam transaktionale Wirkungen,kein Rollback. Kooperative Stoppgrenzen lassen bereits hochgeladene/unübernommene oder übernommene Daten bestehen. Private Handout-/Notiz-/Änderungsübersichtdateien werden aus dem Arbeits-/wiedergeöffneten Stand geschrieben,mit Eigentümer/Schutzklasse/privatQuelle und gegebenenfalls Ableitungsbindung;Handout nur sichtbare Folien,keine Sprechernotizen. Fehlende native Notizseiten führen gesonderte Notizdatei statt erfundener Notizseite. Fachstatus wird ausgewiesen,nicht durch diesen Weg validiert. Vor wirkungslosem Fehler wird der Prozesslauf entfernt;nach Wirkung liefert Teilfehler500 tatsächliche Wirkungsliste und Fehlerhinweis;KO_STALE409/Konflikt und Erfolg200 verbreiten vollständiges Ergebnis. Prozessmap,Serialisierung und Stoppmarke sind nicht verteilt/dauerhaft;fertige Einträge können bei >500 entfernt werden,keine behauptete Grenze für alle aktiven. Eigener Wiederöffnungsbefund ist struktur-/textbezogen,keine echte Office-Hostprobe oder fachliche Qualitätsfreigabe. Kein ausdrücklicher Modellaufruf im gelesenen Hauptpfad. Hier ausschließlich statisches Leseurteil mit genau urteil/grund/entscheidung/kette;kein tatsächlicher POST,kein Auftrag gestartet,keine Datei/Artikel-/Objekt-/Lauf-/Stoppwirkung und kein Office-/API-/DB-/SDK-/Modell-/Hostaufruf. Produkt-/Policyregeln unverändert,U4/allgemeiner Rechteentzugsrest sowie Fach-/Datei-/Host-/Gesamtabnahme offen.",
    entscheidung: "darfSehen",
    kette: [
      { datei: "services/app/src/routes/office-routes.ts", funktion: "vorFassungsschritt" },
      { datei: "services/app/src/routes/office-routes.ts", funktion: "artikelOder404" },
    ],
  },
  "POST /api/kos/:id/office/:anhangId/nachbearbeitung/:laufId/stopp": {
    urteil: "KEIN_KO_INHALT",
    grund:
      "Office-Nachbearbeitung: eigener kooperativer Stopp ohne KO-Inhaltsantwort. office-routes.ts:985–1019 verlangt zuerst guards.requirePermission(ko.create) und liest über artikelOder404(:231–253) den heutigen Artikel/Anhang nur bei darfSehen,sonst gleiche404;danach Office-Format/Objektprüfung400 und Schreibwegberechnung,nicht jedoch das direkte-Schreibweg-/Editorsitzungstor von vorFassungsschritt. Schlüssel aus serverseitig gelesenem Artikel-/AnhangId und angefragter laufId (:847–857),Lookup nur in prozesslokaler laeufe-Map. Fehlender oder fremder Nutzerlauf erhält dieselbe404 NOT_FOUND/Kein solcher Auftrag. Abgeschlossener eigener Lauf erhält409 LAUF_BEENDET mit festem Hinweis und ausschließlich eintrag.ergebnis.zustand,kein Spread des vollständigen Ergebnisses. Laufzustand in office-nachbearbeitung.ts:719–774 ist nur gespeicherter Ablaufzustand gespeichert/nichts_gespeichert/konflikt/gestoppt bzw.teilfehler,keine Artikelstatus-/Titel-/Datei-/Notizen-/Änderungstexte. Aktiver eigener Lauf setzt nur eintrag.stopp=true und antwortet202 mit gestoppt:true und festem Hinweis: vor nächster Wirkung halten,bereits Gespeichertes bleibt. Kein Antwortkörper/Dateidownload/Objektkennungs-/Fassungs-/Quell-/Folien-/Arbeitsstands-/Auftragsinhalt des gespeicherten KO oder vollständigen Nachbearbeitungsergebnisses;deshalb KEIN_KO_INHALT mit genau urteil/grund,keine inhaltsführende Filter-/Bestandsklasse oder Zusatzfelder. Tatsächliche Produktwirkung ist eine Stoppmarke im Arbeitsspeicher,nicht nebenwirkungsfrei. Hauptweg übergibt gestoppt:()=>eintrag.stopp und meldet Wirkungen in dieselbe Map (:910–928);Kern prüft die Marke an kooperativen Grenzen vor Schritten,vor Objektput,nach Upload vor Artikelübernahme und vor Folgeprodukten (office-nachbearbeitung.ts:981,1240,1269,1404/1436/1464). 202 bedeutet angeforderter Stopp,keinen sofortigen Abbruch eines laufenden await/Schreibvorgangs und keinen Rollback;bereits hochgeladene private Datei oder Artikel-/Folgeproduktwirkung kann bestehenbleiben und wird vom Hauptweg gesondert ausgewiesen. Dieser Stopp-Endpunkt liefert jene Wirkungsliste oder private Datei nicht aus. Laufgedächtnis/Marke nur im gleichen Prozess,nach Neustart/anderem App-Prozess kann Lauf fehlen;keine dauerhafte/verteilte Cancellationgarantie,kein Anhalten durch Betriebssystem-/Office-/Serversteuerung. Laufstatus409 ist nicht allgemeine Fach-/Datei-/Wiederherstellungsabnahme. Nur statisches Urteil,kein tatsächlicher POST/Ko-/Lauf-/Flag-/Office-/Datei-/Objekt-/SDK-/Modell-/API-/DB-/Hostaufruf oder Produkt-/Policyänderung;keine allgemeine Herkunfts-/Rechteentzugs-/Stopp-/Teilwirkungs-/Fach-/Host-/Gesamtabnahme.U4/globaler Widerrufsrest und bestehende Grenzen bleiben offen.",
  },
  "POST /api/kos/:id/office/:anhangId/datenaktualisierung/vorschau": {
    urteil: "DIENST_FILTERT",
    grund:
      "PP07-Datei-/Datenänderungsvorschau am heutigen Office-Lesetor: praesentation-aenderungs-routes.ts:362–398 verlangt ko.create und vorFassungsschritt vor Objekt-/Datenlesung. Office-Helfer557–588 verlangt erneut ko.create,artikelOder404 (:231–253: heutiges KO/Anhang,darfSehen,sonst gleiche404,danach Format/Objekt/Schreibweg),direkten Schreibweg (sonst403) und keine laufende Editorsitzung (sonst409). DIENST_FILTERT mit zwei Gliedern vorFassungsschritt→artikelOder404 in office-routes.ts,Entscheidung darfSehen;reale ÜbergabeOffice590–597.Syntaktische Kettenmessung,kein Argumentbindungs-/Dominanz-/Datenfluss-/Transaktionsbeweis. vorbereiten97–125 verlangt gespeicherte PPTX,ganzzahlige expectedVersion und Dateifassung,liest begrenzte Bytes und vergleicht beide Fassungen (sonst409);leseAenderungen verlangt1–20 eindeutige Änderungsaufträge mit Datenfassung. bereiteDatenUebernahmeVor liest PP05-Verträge,Manifestpunkte nur vollLesbar,vereint Heimat-/Anhang-/Manifestkandidaten,plant Änderungen und bereitet neue Dateibytes nur im Speicher vor. planeAenderungen übernimmt nur vollLesbar-Datenpunkte (max200),verfolgt aktuelle Eingaben lesbar/begrenzt,verlangt benannte Datenfassungen,projiziert Korrekturen/abhängige Neuberechnung und Konflikte. Quellsammlung verfolgt Vorfassungen/Korrekturen/historische Eingaben,fehlende historische Eingaben hier verweigert;Quellartikel nur u.artikel,dann Version/quellAbdruck. vorschauId bindet Basis,Aufträge,Punkte,Quellen,Wirkungen/Konflikte,ist keine Zugangsmarke oder atomare Momentaufnahme. aenderungsVorschau (:273–358) plant erneut aus vorherigen Kandidaten,stellt nur im Speicher ein Overlay mit verweigernden anlegen/ersetzen bereit,erzeugt vorher/nachher über sicht und PP03-kontrollAnschluss,sonst kein_zugriff. kontrollAnschluss filtert Vergleichsdaten mit vollLesbar,Bindungsartikel/Folien nur über u.artikel/u.folien,prüft historische Eingabezustände begrenzt;datenkontrolle legt feste Struktur-/Rechen-/Konsistenz-/Quell-/Eingabebefunde über den vorhandenen Prüfstand,keine fachliche Gesamtfreigabe aus einem grünen Befund. bindungsWirkungen filtert Zielartikel über u.artikel undliest Folien überu.folien;liefert für geänderte Datenpunkte alte/neue Werte,Bindungs-/Element-/Dateifassungsmetadaten und Lage vorschau/bereits_aktuell/konflikt,nichtlesbare Zielartikel werden übersprungen. Antwort no-store mit Basis,vorher/nachher-Kontrollen,Wirkungen,Konflikten,Abdruck,Dateiwirkungen/-konflikten,vorschauId/expectedVersion/dateiFassung. Der Handler überschreibt das reine Datenservice-uebernahme.verfuegbar:false durch nur plan.konflikte leer und kein sperrtUebernahme;das ist ein Vorschauindikator,keine positive spätere Schreib-/Quellen-/Fach-/Gesamtabnahme,offene Dateikonflikte brauchen später einzelne Bestätigung. Dieser Handler ruft weder speichern noch Objektput/Artikelübernahme/Datenersetzung auf;keine gespeicherten neuen Dateifassungen,Dateivorbereitung bleibt im Speicher. Keine gesonderte snapshotLesbar-Prüfung dieses Office-Vorschauwegs,keine nacheinander-Serialisierung oder frische Kontrollvorbereitung wie beim Übernahmeendpunkt,keine atomare Rechte-/Quellen-/Datei-/Datenbindung. Suchraum bleibt Heimat/Anhang/Manifest plus Eingaben,kein globaler Nachfolgerindex;freie Aussagen/Diagramme/Notizen und Deckexporte nicht vollständig durch diesen Nachweis abgenommen. Herkunfts-/meta-/U4-Grenzen offen,Maskierung oder fehlende Eingaben im allgemeinen vollLesbar nicht als lückenlose Herkunftsgarantie ausgeben.Kein expliziter Modell-/Netzaufruf im Handler/den gelesenen Kontrollen;hier nur statisches Urteil,kein tatsächlicher POST/KO-/Objekt-/Daten-/Datei-/Office-/DB-/API-/Modellaufruf,keine Produkt-/Policyänderung oder Datei-/Fach-/Host-/PP07-Gesamtabnahme.",
    entscheidung: "darfSehen",
    kette: [
      { datei: "services/app/src/routes/office-routes.ts", funktion: "vorFassungsschritt" },
      { datei: "services/app/src/routes/office-routes.ts", funktion: "artikelOder404" },
    ],
  },
  "POST /api/kos/:id/office/:anhangId/datenaktualisierung/uebernehmen": {
    urteil: "DIENST_FILTERT",
    grund:
      "PP07-Datenübernahme mit heutigen Office-Rechten: praesentation-aenderungs-routes.ts:399–457 verlangt ko.create,serialisiert je Anhang mit nacheinander nur innerhalb des Prozesses und ruft vorFassungsschritt vor der Objekt-/Datenlesung. Dieser Helfer (office-routes.ts:557–588) verlangt ko.create,liest artikelOder404 (:231–253: heutiges KO/Anhang,nur darfSehen,sonst gleiche404,danach Format/Objekt/Schreibweg),verlangt direkten Schreibweg (sonst403) und keine laufende Editorsitzung (sonst409). DIENST_FILTERT mit Kette vorFassungsschritt→artikelOder404 in office-routes.ts,Entscheidung darfSehen;reale Übergabeoffice-routes:590–597. Syntaktische Kettenmessung,kein Argumentbindungs-/Dominanz-/Datenfluss-/Transaktionsbeweis. Pflicht vorschauId;bei bereits passendem Beleg in aktuellen Dateibytes mit gleicher Vorschau-,KO- und Anhangkennung antwortet Route bereits_gespeichert/wiederholt plus stand mit heutigen vollLesbar-Belegpunkten;dieser schnelle Wiederholungszweig führt kein vorbereiten und keinen neuen Vergleich von expectedVersion/dateiFassung/Quellabdrücken durch,keine vollständige aktuelle Quellen- oder Schreibabnahme daraus behaupten. Sonst vorbereiten (:97–125): gespeicherte PPTX,erwartete Artikelversion und Dateifassung,begrenzte Dateilesung und Leseänderungen;bereiteDatenUebernahmeVor sammelt PP05-Manifestpunkte nur vollLesbar,vereinigt Heimat-/Anhang-/Manifestkandidaten,plant Änderungen und neue Dateibytes. planeAenderungen behält nur vollLesbar-Kandidaten,fordert benannte lesbare Eingaben rekursiv und passende Datenfassungen,projiziert Korrekturen und Konflikte. Quellsammlung in praesentation-uebernahme.ts:155–193 verfolgt vorherige Datenfassungen/Korrekturen und historische Eingaben bis begrenzter Tiefe,fehlende historische Eingaben hier verweigert,liest alle gesammelten Quellartikel mit u.artikel und bindet version/quellAbdruck. VorschauId bindet Basis,Aufträge,Punkte,Quellen,Wirkungen und Konflikte,ist keine Zugangsmarke. Quellen-/Prüfkonflikte und sperrtUebernahme verweigert;andere Dateikonflikte müssen einzeln bestätigt unverändert bleiben. Frisches Office-Tor und vollständig neu vorbereitetes Ergebnis müssen gleiche VorschauId haben. Gemeinsames speichern (:158–360) prüft aktuelle Datenstände/vollLesbar,Referenzen höchstens80,bettet Beleg ein und prüft nochmals Office-Tor/Artikelversion/Anhangobjekt. Echter Produktpfad legt privates Objekt owner=user/privatQuelle=Artikel ab,übernimmt Artikel-Einstufung (intern bleibt intern,sonst Defaultvertraulich),prüft diesmal die nichtleere quellen-Liste vor Artikelübernahme und nach Datenwrites mit heutigen Quellrechten und konkretem quellAbdruck (version,Einstufung,spaceId,author,quellrechte,AnhangIDs/Objekte/Namen,kein vollständiger Inhalts-/ACL-Atomizitätsbeweis). uebernimmOfficeFassung(expectedVersion) erzeugt neue Artikel-/Dateifassung,Bytes werden gleich zurückgelesen,Datenpunkte mit Stand-CAS und neuen Bindungen gespeichert und abschließend kontrolliert. Kein separates snapshotLesbar in diesem gemeinsamen Speichern. Antwort enthält Status-/Fassungs-/Abdruck-/Vorschau-/Konflikt-/Teilstandsmetadaten,keine Dateibytes. PP07_TEILWIRKUNG500 kann neue Datei und bereits aktualisierte/offene Datenpunkte melden;Objektput kann vor fehlgeschlagener Übernahme bestehenbleiben. Keine gemeinsame Objekt-/Artikel-/Daten-Transaktion,kein atomarer Rollback,kein Löschen alter Fassungen;Quellabdruckprüfungen ersetzen keine atomare Rechte-/Quellen-/Datei-/Datenmomentaufnahme. Herkunfts-/meta-/U4-Grenzen offen,keine globale Widerrufs-/fachliche Freigabe-/Datei-/Host-/PP07-Gesamtabnahme. Hier nur statisches Urteil,kein tatsächlicher POST/KO-/Objekt-/Datenpunkt-/Versions-/Datei-/Office-/DB-/API-/Modellaufruf oder Produkt-/Policyänderung.",
    entscheidung: "darfSehen",
    kette: [
      { datei: "services/app/src/routes/office-routes.ts", funktion: "vorFassungsschritt" },
      { datei: "services/app/src/routes/office-routes.ts", funktion: "artikelOder404" },
    ],
  },
  "GET /api/kos/:id/office/:anhangId/datenaktualisierung/stand": {
    urteil: "DIENST_FILTERT",
    grund:
      "PP07-Standauskunft am heutigen lesbaren Artikel: praesentation-aenderungs-routes.ts:458–519 verlangt ko.read und erzeugt umgebung(user) über datenUmgebung. u.artikel(id) ist die lokale Funktion artikel (praesentation-daten-routes.ts:107–110),liest KO und liefert nur bei can(user.role,ko.read) und darfSehen(user,ko);fehlendes KO/Anhang/objectId ergibt DatenFehler kein_zugriff (404). Genau DIENST_FILTERT mit Kette artikel in praesentation-daten-routes.ts und Entscheidung darfSehen;die Route ruft u.artikel direkt,kein vorFassungsschritt und kein Schreib-/Editorsitzungstor. Kettenmessung syntaktisch,kein Argumentbindungs-/Dominanz-/Transaktions-/Datenflussbeweis. Nach heutiger Artikelprüfung liest dateiVon die gespeicherten Objektbytes,decodiert und begrenzt den Abgleichkörper;keine separate snapshotLesbar-Prüfung dieses Standwegs. Aus Dateibeleg entsteht uebernahme über stand (:126–156),je Belegpunkt wird heutiger Datenpunkt gelesen und vollLesbar geprüft,sonst ganze Anfrage404. stand vergleicht stand/fassung/fingerabdruck mit belegtem Vorher und Nachher,zustand uebernommen/offen/spaeter_geaendert;liefert id,fassung,stand,vorherWert aus inFassung und aktuellWert,Belegvorschau/Basisfassung/Konflikte. ruecknahmeMoeglich ist nur every nicht spaeter_geaendert,auch bei leerer Punktliste wahr,keine positive Rücknahme-/Schreibfreigabe. verknuepfeDeckFassungen prüft gebundenen PP05-Vertrag/Dateifassung,Folienzuordnung,konsistente Datenfassungen;je Referenz heutiges Objekt und historische inFassung sowie sicht,sonst kein_zugriff. Ergebnis enthält gemeinsame Datenbasis mit Quellsicht/Prüfstand,Eingaben-IDs/Fassungen,Folienvarianten,Belegfolien,Bindungskonflikte und Grenzen,kein Dateiexport. ungueltig wird pro Deck als verfuegbar:false plus Fehlergrund geliefert;kein_zugriff nur bei vorhandenem Übernahmebeleg und erneut vollLesbar aller aktuellen deck.plan.fakten in kontrollierte Teilstandmeldung umgewandelt,sonst verweigert. Diese aktuelle Fakten-Nachprüfung beweist keine vollständige historische Herkunft;fehlende historische Eingaben können in vollLesbar übersprungen werden,sicht kann unlesbare Quellen/Eingaben als maskierte Teilinformationen liefern und meta besitzt kein eigenes darfSehen. Deshalb keine lückenlose Herkunfts-/Snapshotfreigabe behauptet. Antwort no-store mit aktueller Artikel-/Dateifassung,uebernahme (oder null),fassungen und explizitem Snapshot-/keineLiveSynchronisierung-Hinweis;keine Dateibytes,kein Speichern/Modell-/Netzaufruf. Keine atomare Rechte-/Quellen-/Datei-/Datenmomentaufnahme,keine Rücknahme-/Datei-/Fach-/Host-/PP07-Gesamtabnahme.U4/globaler Widerrufsrest und Herkunfts-/meta-Grenzen bleiben offen.Hier nur statisches Urteil,kein tatsächlicher GET/KO-/Objekt-/Datenpunkt-/Office-/DB-/API-/Modellaufruf,keine Produkt-/Policyänderung.",
    entscheidung: "darfSehen",
    kette: [
      { datei: "services/app/src/routes/praesentation-daten-routes.ts", funktion: "artikel" },
    ],
  },
  "POST /api/kos/:id/office/:anhangId/datenaktualisierung/ruecknahme": {
    urteil: "DIENST_FILTERT",
    grund:
      "PP07-Datenrücknahme als quellverfolgter Office-Helferweg: praesentation-aenderungs-routes.ts:520–641 verlangt ko.create und serialisiert je Anhang mit nacheinander im Prozess. vorFassungsschritt (office-routes.ts:557–588) verlangt erneut ko.create,ruft artikelOder404 (:231–253),verlangt direkten Schreibweg und keine laufende Editor-Sitzung. artikelOder404 liest heutiges KO/Anhang und verweigert gleiche404 bei Fehlen oder !darfSehen;danach Format-/Objekt-/Schreibwegprüfung. DIENST_FILTERT mit genau Kette vorFassungsschritt→artikelOder404 in office-routes.ts und Entscheidung darfSehen;reale Übergabeoffice-routes:590–597,Kompositionbuild-app:5413–5425.Syntaktische Aufrufkettenmessung,kein Argumentbindungs-/Dominanz-/Transaktions-/Datenflussbeweis. Handler verlangt erwartete aktuelle Artikelversion und passende vorschauId,liest PP07-Beleg aus aktuellen Bytes,vergleicht KO-/Anhangbindung und belegt die historische Ausgangsobjektkennung über versionsOf/Snapshotanhang;Basisbytes müssen dem belegten Dateiabdruck entsprechen. Historische Basis wird über heutiges Artikeltor gelesen,keine separat autorisierte historische ACL behauptet. Je Datenpunkt vollLesbar und exakt dokumentierter Vorher- oder Nachherstand über stand/fassung/fingerabdruck,spätere Änderung oder Prüfung verweigert409. ruecknahmeDatenpunkt (praesentation-uebernahme.ts:214–289) prüft heutige Lesbarkeit und belegte frühere Fassung,erhält nur dokumentierte frühere Bindungen,erzeugt bei inhaltlicher Änderung neue Fassung/Korrektur und Klärungsprüfungen,ruft Herkunftsgraphprüfung;bei bereits gleichem Fingerabdruck nur Bindungsfilterung,keine pauschale neue Fassung behauptet. Basisdatei wird mit projizierten Daten durch aktualisiereDatenDatei neu aufgebaut;manuelle Konflikte verweigert. Gemeinsames speichern (:158–360) liest Daten/Leserechte/Stand erneut,begrenzt Referenzen auf80,bettet neuen Übernahmebeleg mit ruecknahmeVon ein,prüft vor Schreiben frisches Office-Tor/Artikel-/Anhanggrundlage. Es speichert ein privates Objekt mit owner/privatQuelle und Artikel-Einstufung oder Defaultvertraulich (intern bleibt intern),übernimmt es per uebernimmOfficeFassung(expectedVersion) als neue Artikel-/Dateifassung,prüft Bytegleichheit und schreibt Datenpunkte mit Stand-CAS/Bindungen. Echter mutierender Produktweg,kein Löschen alter Fassungen oder atomarer Rollback. PP07_TEILWIRKUNG500 kann bereits gespeicherte neue Fassung und aktualisierte/offene Datenpunkte nennen;auch Objektput vor fehlgeschlagener Übernahme kann als Ablageeffekt bestehen. Optionales quellenPassen hat in diesem Rücknahmeaufruf keine quellen-Liste;keine zusätzliche Quellabdruckprüfung daraus behauptet. Gespeicherte Bytes werden auf Gleichheit geprüft;gemeinsames speichern ruft hier keine separate positive snapshotLesbar-Downloadprüfung. Herkunfts-/meta-Grenzen und fehlende atomare Rechte-/Quellen-/Datei-/Datenmomentaufnahme bleiben. Antwort enthält Fassungs-/Status-/Abdruck-/Vorschau-/Datenpunkt-/Konfliktmetadaten,keine Dateibytes. Hier kein tatsächlicher POST/KO-/Versions-/Datenpunkt-/Objekt-/Rücknahme-/PPTX-/Office-/DB-/API-/Modellaufruf;statisches Urteil,keine Produkt-/Policyänderung oder Daten-/Datei-/Wiederherstellungs-/Fach-/Mandanten-/PG-/Host-/PP07-Gesamtabnahme.U4/globaler Widerrufsrest offen.",
    entscheidung: "darfSehen",
    kette: [
      { datei: "services/app/src/routes/office-routes.ts", funktion: "vorFassungsschritt" },
      { datei: "services/app/src/routes/office-routes.ts", funktion: "artikelOder404" },
    ],
  },
  "POST /api/kos/:id/office/:anhangId/datenaktualisierung/fassungen": {
    urteil: "DIENST_FILTERT",
    grund:
      "PP-07-Kurz-/Langfassungen als quellverfolgter Dienst-/Helferweg: praesentation-aenderungs-routes.ts:642–771 verlangt zuerst ko.create und serialisiert über nacheinander je Anhang im Prozess. vorFassungsschritt (office-routes.ts:557–588) verlangt erneut ko.create, ruft artikelOder404 (:231–253), verlangt lage.weg===direkt und keine laufende Editor-Sitzung (sonst403/409). artikelOder404 liest heutiges KO und Anhang und verweigert mit gleicher404 bei fehlendem KO/Anhang ODER !darfSehen(user,artikel); danach Format-/Objekt- und Schreibwegentscheidung. Urteil DIENST_FILTERT mit exakt Kette vorFassungsschritt→artikelOder404 in office-routes.ts und Entscheidung darfSehen. Reale Bindung office-routes.ts:590–597 übergibt genau diese Helfer an registriereDatenAenderungsRouten; build-app.ts:5413–5425 registriert officeRoutes mit ko/objects/datenpunkte/Konten/Officeablage/guards. Der bestehende Wächter verfolgt die syntaktischen Aufrufnamen; kein Argumentbindungs-, Dominanz-, Transaktions- oder Datenflussbeweis. Handler verlangt erwartete Artikel-/Dateifassung,geladene PPTX und PP05-Deckverträge; verknuepfeDeckFassungen prüft Folien-/Datenfassungsbezüge, liest frühere Datenfassungen über sicht und meldet manuelle Bindungskonflikte; veraltete Datenbasis verweigert. planeAufbau wird pro Deck für Rechte/Weitergabe erneut aufgerufen,mit Sicht-/Quellleserkreis-/historischen Eingabeprüfungen im gelesenen Plan. Gemeinsame Herkunfts-/meta-Grenzen bleiben; keine pauschale Herkunftsvollständigkeitsgarantie. schreibeTiefe erstellt kurz/ausfuehrlich aus denselben Ausgangsbytes: Detail-/Einzelfolien werden in kurz ausgeblendet,nicht entfernt oder redigiert; PP07-Variantenmarker bindet Basisabdruck/Datenfassungen. Vor jedem put wird vorFassungsschritt erneut aufgerufen und Artikelversion/Anhangobjekt verglichen. Gespeicherte private Objekte tragen owner=user.id,privatQuelle=Artikel und mindestens vertraulich; nach read-back Bytegleichheit muss snapshotLesbar positiv sein. Antwort mit Objektkennungen,Namen,Tiefe,Basisabdruck,Dateifassung und wiederoeffnet-Status;keine Dateibytes direkt im HTTP-Körper. Echte Speicherwirkung des Produktwegs,keine bloße Vorschau: nach erstem put kann ein Teilstand verbleiben,500 PP07_FASSUNGEN_TEILWIRKUNG nennt gespeicherte Dateien;keine gemeinsame Zweidatei-Transaktion und kein Rückrollen behauptet. nacheinander ist nur pro Prozess,keine atomare Rechte-/Quellen-/Dateimomentaufnahme und keine prozessübergreifende Sperrgarantie. Kein tatsächlicher POST/KO-/Datenpunkt-/Objekt-/PPTX-/Office-/DB-/API-/Modell-/Provideraufruf in diesem Auftrag;statisches Urteil,nicht Erzeugen/Download/Hostprobe. Keine zusätzliche Rechte-/Policyentscheidung,Fach-/Export-/Datei-/Mandanten-/PG-/Office-/PP07-Gesamtabnahme;private Momentaufnahmen,keine Livesynchronisierung oder zusätzlichen Empfängerrechte;U4/globaler Widerrufsrest offen.",
    entscheidung: "darfSehen",
    kette: [
      { datei: "services/app/src/routes/office-routes.ts", funktion: "vorFassungsschritt" },
      { datei: "services/app/src/routes/office-routes.ts", funktion: "artikelOder404" },
    ],
  },
  "POST /api/kos/:id/office/:anhangId/ergaenzung/vorschau": {
    urteil: "DIENST_FILTERT",
    grund:
      "PP-06-Ergänzungsvorschau als quellverfolgter Dienstweg: praesentation-daten-routes.ts:335–357 verlangt ko.read, validiert leseErgaenzungsSuche und die passende Anhang-ID, setzt no-store und ruft ergaenzungsVorschau(id,suche,umgebung(user),ablage,jetzt). Die Route übergibt eine DatenUmgebung, keinen separat erzeugten Filtercallback; deshalb DIENST_FILTERT mit bestehender Kette ergaenzungsVorschau (praesentation-ergaenzung.ts) → artikel (praesentation-daten-routes.ts) → darfSehen, ohne anwendung/filter/weiterleitung zu erfinden. Der vorhandene Dienstweg-Wächter misst diese Aufrufe syntaktisch; kein behaupteter Argumentbindungs-, Dominanz- oder Datenflussbeweis. ergaenzungsVorschau:156–258 liest zuerst u.artikel und u.folien, ohne lesbares Ziel/PPTX wirft kein_zugriff (Route404). datenUmgebung.artikel:107–109 liefert heutiges KO nur bei can(ko.read) UND darfSehen(user,ko); folien nutzt dasselbe Tor. umgebung:167–184 verweigert ein erkanntes negatives Snapshoturteil; keine Manifestpflicht für jede gewöhnliche Datei. Vorschau nur für nichtleeres Textfeld bis2000Zeichen,keine Tabellenzelle. Suche enthält maximal10 bestehende Quellartikel,keine Recherche. Dienst prüft je Ziel/Quellartikel u.artikel vor vonArtikel; je Datenpunkt sicht→vollLesbar,sonst überspringen; maximal200 Kandidaten. Vorhandene Herkunfts-/meta-Grenzen bleiben: Heimat/Quellen/Korrekturhistorie/vorhandene Eingaben geprüft,fehlende historische Eingabereferenz nicht allein durch if(ein && ...) abgewiesen;meta ohne eigenes darfSehen nur nach Sichtprüfung für Status-/Schutzdaten. verwendbarIn:112–146 prüft zusätzlich Quellenrechte gegen das Ziel (Space,Schutzrang,Autor,Leserkreis,rekursive Eingaben); Ablehnung markiert Kandidat unpassend und entfernt ihn nicht aus der für den heutigen Nutzer lesbaren Vorschau. Antwort enthält echte Datenpunktsicht/Kontrollen,Wert und Rahmen,Gründe,alten Zieltext,Ziel-/Dateifassung,neuen Vorschlag und SHA-Abdruck; der token ist ein Kontextabdruck,keine Zugangsmarke oder Autorisierung. Passend ist keine fachliche Freigabe und führt zu keiner Übernahme. Keine gespeicherten Änderungen,Aufträge,Dateien oder Modell-/Netzaufrufe in diesem Weg; ergaenzungsAuftrag ist hier nicht aufgerufen. Reale Registrierung build-app.ts:5430–5441 mit ko/objects/datenpunkte/Kontenfunktion/guards. Kein tatsächlicher POST/KO-/Objekt-/Folien-/Datenpunkt-/API-/DB-/Office-/Host-/Modellaufruf,keine neue Policy-/Rechteentscheidung. Keine atomare Rechte-/Datei-/Datenmomentaufnahme,keine lückenlose Herkunfts-/Übernahme-/Berechnungs-/Fach-/Mandanten-/PG-/Host-/PP06-Originalgesamtabnahme;U4 und globale Widerrufsreste offen.",
    entscheidung: "darfSehen",
    kette: [
      { datei: "services/app/src/praesentation-ergaenzung.ts", funktion: "ergaenzungsVorschau" },
      { datei: "services/app/src/routes/praesentation-daten-routes.ts", funktion: "artikel" },
    ],
  },
  "POST /api/kos/:id/office/:anhangId/vortrag": {
    urteil: "PRAEDIKAT",
    grund:
      "PP-08-Vortragsauswertung hinter dem bestehenden zentralen Prädikat: praesentation-daten-routes.ts:358–395 verlangt ko.read, baut umgebung(user), liest u.artikel(id) und u.folien(ko.id,anhangId); fehlen heutiges lesbares KO oder PPTX-Anhang,404/return vor jeder Folien-/Datenpunktausgabe. datenUmgebung.artikel :107–109 liefert nur bei can(ko.read) UND darfSehen(user,ko); folien benutzt dasselbe Tor. umgebung :167–184 ergänzt snapshotLesbar und verweigert ein erkanntes negatives Snapshoturteil; keine Manifestpflicht für jede gewöhnliche Datei behauptet. Nach no-store und leseVortragsAuftrag liest der Handler gebundenAn und sichtenVon→kontrollierteSicht→sicht→vollLesbar mit derselben Umgebung; nur gelieferte lesbare Datenpunktsichten gelangen in den Kontext. Gemeinsame Herkunftsgrenzen von vollLesbar bleiben erhalten: vorhandene Quellen samt Korrekturhistorie/vorhandene Eingaben werden geprüft, fehlende historische Eingabereferenzen nicht allein durch if(ein && ...) abgewiesen; meta hat kein eigenes darfSehen und dient den nach der Sichtprüfung erreichten Status-/Schutzdaten. Danach erneute Objektlesung und optional leseVortragsDeck; dessen Fehler wird zu undefined, also keine vollständige Deckgarantie. praesentation-vortrag-deck.ts:13–124 akzeptiert genau ein PP05-Manifest, prüft begrenzte Struktur/Expansion, Folien- und Datenpunkt-/Fassungsbezüge gegen den bereits gefilterten Kontext; Detailbelege nur mit aktueller Bindung und passendem vorhandenem Text. vortragAuswerten :200–438 verlangt gleiche Dateibasis, prüft Folien/Aussagen/Fassungen/aktuelle Bindungen und berechnet aus geliefertem Text Notizen, Sprechhilfen, Leitfragen, Aufgaben, Probetext-Schätzung und Rückfrage-Kandidaten. Antwort enthält echte fachliche Werte und Folienbezüge sowie vom Nutzer gelieferte Texte. Probe nur ausdrücklich gestarteter Text, 100–140 Wörter/Minute als Annahme; keine gemessene Redezeit oder fachliche Verständlichkeitsabnahme. Aufgaben bleiben Ergebnisvorschläge, keine gespeicherten Aufträge. Reale Registrierung build-app.ts:5430–5441 mit ko/objects/datenpunkte/Kontenfunktion/guards. PRAEDIKAT analog zum bestehenden folien-daten-Urteil; vorhandene Aufruf-/syntaktische Schutzmessung für u.artikel→darfSehen unverändert, kein eigenes-Konto- oder inhaltsfreies Urteil. Kein tatsächlicher POST/KO-/Objekt-/Folien-/Datenpunkt-/API-/DB-/Office-/Mikrofon-/Modell-/Provideraufruf; keine Produkt-/Policyänderung oder Daten-/Dateispeicherung. Keine atomare Rechte-/Datei-/Datenmomentaufnahme und keine Laufzeit-, Datenfluss-, Herkunftsvollständigkeits-, Berechnungs-, Fach-, Mandanten-, PG-, Host-, Vortrags-/PP08-Originalgesamtabnahme; U4 und globale Widerrufsreste offen.",
  },
  "POST /api/kos/:id/office/:anhangId/aenderungsvorschau": {
    urteil: "PRAEDIKAT",
    grund:
      "PP-07-Änderungsvorschau hinter dem bestehenden zentralen Prädikat: praesentation-daten-routes.ts:397–476 verlangt zuerst ko.read; umgebung(user) baut dieselbe datenUmgebung, deren artikel :107–109 das heutige KO nur bei can(ko.read) UND darfSehen(user,ko) liefert. u.artikel und die Anhangzugehörigkeit werden im Handler geprüft, sonst404/return vor Daten- und Folienausgabe. u.folien prüft dasselbe Artikeltor und PPTX-Anhang; umgebung ergänzt snapshotLesbar und verweigert bei erkanntem negativem Snapshoturteil. Keine Behauptung, jede gewöhnliche Datei müsse ein Snapshotmanifest tragen. Nach leseAenderungen (1–20 eindeutige Aufträge) verlangt der Handler Artikel- und Dateifassung; veraltete Fassung409. Kandidaten aus vonArtikel und gebundenAn werden nach ID zusammengeführt, an aenderungsVorschau mit derselben Umgebung gegeben. praesentation-aenderungen.ts:84–204 filtert zuerst mit vollLesbar, lädt Eingaben begrenzt nach und weist fehlende/ungelesene aktuelle Eingaben oder angefragte nicht lesbare Datenpunkte zurück; Rechteverlust wirft statt Teilvorschau. praesentation-daten.ts:840–884 prüft Heimat, Quellen einschließlich Korrekturhistorie und vorhandene Eingabeobjekte rekursiv; fehlende historische Eingabereferenzen werden dort nicht allein durch if(ein && ...) abgewiesen, deshalb keine lückenlose Herkunftsgarantie behauptet. aenderungsVorschau :273–358 liest vorher/nachher über sicht mit derselben Umgebung; bindungsWirkungen :226–269 prüft u.artikel am Bindungsziel vor Ausgabe. Antwort200 enthält Artikel/Anhang/Fassungen, Basiskennungen/Fingerabdrücke, vorher/nachher mit Kontrollen, Wirkungen und Konflikte; gespeichert:false, Übernahme nicht verfügbar, Overlay-Schreiben wirft. Nur Vorschau, keine gespeicherte Änderung, PPTX-Übernahme oder Deckaktualisierung; begrenzter Suchraum, keine Diagramm-/Notiz-/globale Nachfolgerabdeckung. Reale Registrierung build-app.ts:5430–5441 mit services.ko/objects/datenpunkte, Kontenfunktion und guards. PRAEDIKAT analog zu folien-daten: vorhandene Aufruf-/syntaktische Schutzmessung für u.artikel→darfSehen unverändert; keine neue Dienstkettenfiktion. Kein tatsächlicher POST/KO-/Objekt-/Folien-/Datenpunkt-/API-/DB-/Hostaufruf, keine neue Rechte-/Policyentscheidung. Kein atomarer Rechte-/Datei-/Datenstandsabschluss und keine Laufzeit-, Datenfluss-, Herkunftsvollständigkeits-, Berechnungs-, Fach-, Mandanten-, PG-, Office- oder PP07-Originalgesamt-Abnahme; U4/globaler Widerrufsrest offen.",
  },
  "GET /api/kos/:id/quellrevisionen/:sourceRecordId": {
    urteil: "PRAEDIKAT",
    grund:
      "Abruf historischen Quellinhalts hinter dem vorhandenen zentralen Prädikat: quellrevision-routes.ts:46–110 verlangt zuerst requirePermission(ko.read), liest dann ko.get(id) und antwortet bei fehlendem Objekt ODER !darfSehen(user,objekt) mit derselben festen404 und return. Erst danach werden Versionen gelesen oder Inhalte ausgegeben. Das importierte darfSehen aus sichtbarkeit.ts:149–169 prüft am heutigen Objekt Space, Quellleserliste und Freigaberang bzw. Autorregel. Urteil PRAEDIKAT: vorhandenen Aufruf und syntaktischen Schutz durch den bestehenden Sammler messen; kein inhaltsfreies oder eigenes-Konto-Urteil. ko.versionsOf mit derselben id wird aufsteigend sortiert; die erste Fassung mit snapshot.sources.sourceRecordId gleich dem angefragten Wert und attachmentOf===undefined liefert den übernommenen Inhalt, sonst dieselbe404. Antwortinhalt ist title/statement/bodyHtml dieser historischen Fassung, also echter früherer KO-Inhalt. Danach externalSources.findById(sourceRecordId): Quelle null wenn unbekannt, sonst sourceSystem/externalId/sourceVersion/title/url/importedAt; abgleich ist revision_unbekannt oder das Ergebnis des vorhandenen quellinhaltAbdruck-Vergleichs mit contentHash (bestaetigt/abweichend). Hinzu kommen sourceRecordId, uebernommenInFassung und uebernommenAm. Reale Registrierung build-app.ts:5578–5580 mit services.ko/externalSources und denselben guards. Kein Schreib-, Audit-, Modell- oder URL-Abruf dieses Handlers; hier kein tatsächlicher GET, KO-/Versions-/Quellen-/API-/DB-/SDK-/Server-/Hostaufruf. Das Tor bezieht sich auf das heutige Objekt; historische Snapshots und Revisionsmetadaten werden in diesem Handler nicht nochmals jeweils eigenständig autorisiert. Keine atomare Objekt-/Rechte-/Versions-/Revisions-Momentaufnahme, keine Abgleich-/Fassungs-/Quellrechts-/Mandanten-/PG-/Betriebs-/Hostqualitätsabnahme oder neue Rechte-/Rollenpolitik. Syntaktische Registrierungsmessung bleibt von einer Laufzeit- oder Datenflussabnahme getrennt; U4 und globale Rechte-/Widerrufsreste bleiben offen.",
  },
  "POST /api/reasoner/verhaltensartefakte": {
    urteil: "KURATORENTOR",
    recht: "users.manage",
    grund:
      "Administrative Fortschreibungsantwort für Verhaltensartefakte hinter dem bestehenden Recht users.manage: reasoner-routes.ts:1838–1866 verlangt zuerst guards.requirePermission(users.manage), kehrt ohne Nutzer zurück und liest erst danach den Body bzw. ruft verhalten.fuehreFort(eingabe,user.id). http.ts:354–379/ services/rbac/src/policy.ts:30–43/83–87 verlangen angemeldetes Konto und can; users.manage nur admin, unbekannte Rolle gesperrt. KURATORENTOR mit recht:users.manage, kein inhaltsfreies oder eigenes-Konto-Urteil. verhaltensEingabe:98–122 akzeptiert nur Objekt/nichtArray, überträgt die vorgesehenen Stringfelder schluessel/aufgabe/art/inhalt/status und optional String/null herkunftsfall, keine clientseitige Akteurvorgabe. VerhaltensDienst.fuehreFort (services/reasoner/src/verhaltensartefakte.ts:259–321) liest geltendeFassungen des administrativen Bestands, findet bei Schlüssel die höchste bisherige Fassung oder gibt unbekannt; fehlende Angaben können aus diesem Vorgänger stammen, neuer Status sonstentwurf. Vorhandene Enum-/Inhalts-/Herkunftslängen- und Freigabeanzahlprüfungen gelten. Neu erzeugt werden gleicher oder neuer Schlüssel, Version+1, Aufgabe/Art/Inhalt/Status/Herkunftsfall sowie serverseitiger Akteur und Uhrzeit. repo.lege speichert eine neue Fassung (Memory:109–117 mit Duplikatprüfung; PG:171–187 INSERT unter bestehendem Schlüssel/Version-Primärschlüssel), Antwort201 ist dieses vollständige gespeicherte Artefakt einschließlich möglichem übernommenem administrativem Inhalt. Route bildet VerhaltensFehler über124–128 auf400/404/409 ab und PG23505 auf409 VERHALTEN_KONFLIKT, übrige Fehler gehen an bestehenden Fehlerweg. Lesen und Schreiben sind getrennt, keine atomare Snapshot-/Versions-/Freigabeanzahlzusage. Speichern ist echte Wirkung; die Konfiguration kann später von Modellkonsumenten gelesen werden, kein unmittelbarer Modell-/Provider-/Außen-/Auditaufruf dieses Handlers. Reale Bindung über reasoner/index.ts:150–167 und build-app.ts:1726–1729/2101/2692/6724–6726. Nur statische Quellbindung und vorhandene Tor-Messung, keine neue Rechte-/Rollen-/Freigabe-/Modell-/Aufbewahrungsentscheidung und keine Artefakt-/Freigabe-/Historien-/Konsistenz-/Mandanten-/PG-/Betriebs-/Hostqualitätsabnahme. Kein echter POST, kein Artefakt gespeichert/freigegeben und kein Admin-/Modell-/Provider-/API-/DB-/SDK-/Server-/Hostaufruf. U4 und globale Rechte-/Widerrufsreste bleiben unberührt.",
  },
  "GET /api/reasoner/verhaltensartefakte": {
    urteil: "KURATORENTOR",
    recht: "users.manage",
    grund:
      "Administrativer Volltext-/Verlaufsabruf von Verhaltensartefakten hinter dem bestehenden Recht users.manage: reasoner-routes.ts:1827–1837 registriert den GET bei injiziertem verhalten, verlangt unmittelbar guards.requirePermission(users.manage), kehrt ohne Nutzer zurück und liest erst danach verhalten.geltende()/verlauf(). Der bestehende Wächter http.ts:354–379 verlangt requireUser und can(user.role,permission), sonst403; rbac/index.ts exportiert can aus policy.ts:83–87, ROLE_PERMISSIONS:30–43 gibt users.manage nur admin, unbekannte Rollen sperren. Daher KURATORENTOR mit recht:users.manage, kein inhaltsfreies oder eigenes-Konto-Urteil. Antwort200 enthält vollständige gespeicherte Artefakttexte/Metadaten (schluessel,version,aufgabe,art,inhalt,status,herkunftsfall,angelegtVon,angelegtAm), auch möglicherweise administrativ hineinkopierten Inhalt; keine Behauptung vertraulichkeitsfreier Daten. services/reasoner/index.ts:150–167 exportiert Dienst und Ablagen aus verhaltensartefakte.ts; verlauf:238–241 liest repo.alle und sortiert Schlüssel/Fassung, geltende:244–246/209–218 liest separat repo.alle und nimmt je Schlüssel die höchste Version unabhängig vom Freigabestatus. Das ist nicht wirksameFuer und keine Behauptung nur freigegebener Inhalte. InMemoryRepo.alle:105–107 kopiert gespeicherte Fassungen, PgRepo.alle:154–169 liest SELECT aus verhaltensartefakte und projiziert obige Felder. Zwei getrennte Lesungen, keine atomare gemeinsame Momentaufnahme zugesagt. Reale Bindung build-app.ts:1726–1729/2101/2692/6724–6726, kein Modell- oder Provideraufruf durch diesen GET, kein Speichern/Audit/Fortführen. Nur statische Quellbindung und vorhandene Tor-Messung, keine neue Rechte-/Rollen-/Freigabe-/Modell-/Aufbewahrungsentscheidung und keine Artefakt-/Historien-/Konsistenz-/Mandanten-/PG-/Betriebs-/Hostqualitätsabnahme. Kein echter GET, kein Admin-/Modell-/Provider-/API-/Datenbank-/SDK-/Server-/Hostaufruf. U4 und globale Rechte-/Widerrufsreste bleiben unberührt.",
  },
  "GET /api/vorfuehrung/frage": {
    urteil: "KEIN_KO_INHALT",
    grund:
      "Öffentliche Frageroute ausschließlich über fiktive Vorführungsinhalte: vorfuehrung-routes.ts:48–60 antwortet bei ausgeschaltetem schalterAn(vorfuehrung) nur404 {error:VORFUEHRUNG_AUS}; sonst nimmt sie request.query.q nur als String, andernfalls leeren String, und sendet200 {fiktiv:true,kennzeichnung:KENNZEICHNUNG[l],treffer} aus beantworte(frage,l). vorfuehrung/inhalte.ts:169–190 begrenzt die Frage über slice(0,FRAGE_MAX_ZEICHEN=300), zerlegt sie mit woerter:148–152 in Wort-/Zahlzeichen (Länge mindestens4, feste Füllwörter ausgeschlossen), vergleicht mit passt:155–160 nur die festen Titel/Aussagen von INHALTE[sprache], bewertet Worttreffer, verwirft Nulltreffer und gibt höchstens3 nach Trefferzahl sortierte ursprüngliche Beispiele zurück; ohne Suchwörter leere Liste. INHALTE und KENNZEICHNUNG:26–111 sind deutsche/englische/niederländische Literale mit erfundenen Musterwerk-Beispielen, das vollständige191-Zeilen-Modul hat keine Importe. Keine Unternehmens-/KO-/Konto-/Gesprächsbestände, generierte Modellantworten oder Weiterleitung an Suche/externen Dienst. sprache über services/auth/index.ts aus services/auth/src/routes.ts:233–249 wählt nur de/en/nl aus Accept-Language, sonstde. feature-flags.ts:102/196–201/251–259 bindet vorfuehrung an KLARWERK_VORFUEHRUNG_ANONYM mit Vorgabeaus, nur1/true aktiv; tatsächlicher Flag-/Umgebungswert hier nicht abgefragt oder geändert. Reale Registrierung build-app.ts:6833–6836. Dieser Handler/Antworthelfer hat keinen Speicher-, Audit-, Lauf-, Modell- oder Außenaufruf. Nur statisches Leseurteil KEIN_KO_INHALT am gebundenen Quellstand, keine Laufzeit-Unveränderlichkeits-/Demo-/Suchrelevanz-/Sprachwahl-/Betriebs-/Hostabnahme und keine Änderung der bestehenden Anonym-/Rechte-/Modellpolitik. Kein echter GET, keine Frage/Vorführung ausgeführt und keine Nutzer-/Quellen-/API-/DB-/SDK-/Server-/Hostabfrage. U4 und globale Quellrechtsreste bleiben unberührt.",
  },
  "GET /api/vorfuehrung": {
    urteil: "KEIN_KO_INHALT",
    grund:
      "Öffentliche Auskunft ausschließlich über fiktive Vorführungsinhalte: vorfuehrung-routes.ts:38–46 antwortet bei ausgeschaltetem schalterAn(vorfuehrung) nur404 {error:VORFUEHRUNG_AUS}; sonst200 {fiktiv:true,kennzeichnung:KENNZEICHNUNG[l],eintraege:INHALTE[l]}. KENNZEICHNUNG und INHALTE sind in vorfuehrung/inhalte.ts:26–111 als deutsche/englische/niederländische Literale mit erfundenen Musterwerk-Beispielen hinterlegt; das vollständige Modul importiert keinen Wissensspeicher, keine Suche oder Modell-/Außenanbindung. Dieser GET liest nur diese Sprachvariante, keine Wissensobjekte, Unternehmens-/Konto-/Gesprächsbestände oder Nutzereingabetexte. sprache wird über services/auth/index.ts aus services/auth/src/routes.ts:233–249 exportiert und wählt nur de/en/nl aus Accept-Language, sonst de. feature-flags.ts:102/196–201/251–259 bindet vorfuehrung an KLARWERK_VORFUEHRUNG_ANONYM mit Vorgabe aus, Aktivierung nur1/true; hier wurden kein tatsächlicher Flagwert und keine Umgebung/Zugänge abgefragt oder geändert. Reale Registrierung build-app.ts:6833–6836 über vorfuehrungRoutes(). Keine KO-Kennung, Inhaltsübernahme, Speicherung, Audit-/Lauf-, Such-, Modell- oder externer Dienstaufruf dieses Handlers. Nur statisches Leseurteil KEIN_KO_INHALT am gebundenen Quellstand; keine Laufzeit-Unveränderlichkeits-, Demo-/Sprachwahl-/Betriebs-/Schalter-/Produkt-/Hostqualitätsabnahme und keine Änderung der bestehenden Anonym-/Rechte-/Modellpolitik. Kein echter GET oder Vorführungsaufruf; keine Nutzer-/Quellen-/API-/Datenbank-/SDK-/Server-/Hostabfrage. U4 und die übrigen globalen Quellrechtsreste bleiben unberührt.",
  },
  "POST /api/me/funktionen/:id/laeufe": {
    urteil: "EIGENER_BESTAND",
    grund:
      "Antwort zur manuellen Vorbereitung eines eigenen Funktionslaufs: persoenliche-funktionen-routes.ts:289–323 verlangt requireUser, ruft dienst.laufVorbereiten(user.id,params.id,rumpf(body),{rolle:user.role,quelleLesen:quellenLeser(kos,sichtbarkeitsfilterFuer(user))}) auf, auditiert eigene Funktions-/Laufkennung, Fassung/Stand/offen und Quellen-/Klärungsmetadaten und sendet201 mit funktion:sicht(dienst,funktion) und lauf. laufVorbereiten:1240–1247 ruft bereiteLauf:1262–1368 ohne Zeitplantermin auf; hole:898–904/Repo:243–245 liest an Kennung UND Konto (vormachen.ts Memory:423–426, PG:504–510), fremd/fehlend feste404. Nicht aktive Funktion oder Lauf-Höchstzahl werden409, fehlende Pflichtparameter im manuellen Zweig400; übernommen werden nur die aktuellen Eingabeparameter nach vorhandenen Text-/Längenprüfungen, keine Parameter aus früheren Läufen. Für jede Quellenkennung der eigenen gespeicherten Fassung wird kontext.quelleLesen heute aufgerufen: quellenLeser:86–99 liest echte KOs/Papierkorbfassungen mit heutigem darfSehen und projiziert nur Fassung/Status bzw. null/geloescht/nicht_erreichbar. Neue lauf.quellen enthalten bekannte Kennung, gelesen mit Fassung/Status oder Sperrzustand mit null-Fassung/Status; feste Hinweise/Zuordnung153–170, keine frischen KO-Titel/Aussagen. Neu gebildet werden eigene Laufkennung, Funktionsfassung, ausloeser:manuell, Zeitpunkt, aktuelle eigene Parameter, serverseitige Rolle/Prüfzeit, Quellenmetadaten und Klärung, offene Fähigkeitskennungen und Feld aussenwirkung:keine. Stand ist klaerung_noetig oder wartet_auf_faehigkeit; kein Modell-, Beschaffungs- oder Außenaktionsaufruf dieses Wegs. Der neue Lauf wird an die eigenen gespeicherten Läufe angehängt, rev erhöht und über schreibe:1035–1049/Repo:246–272/vergleicheUndLege gespeichert; Audit ist ebenfalls echte Wirkung. Feld aussenwirkung:keine bedeutet keine fachliche Außenaktion, nicht Nebenwirkungsfreiheit oder atomare Rechte-/Speicher-/Audit-/Antwortzusage. sicht:102–121 gibt den eigenen Gesamtstand ohne Kontokennung zurück, einschließlich älterer gespeicherter Fassungen/Läufe; deren alte Kopien/Quellenstände werden nicht global neu geprüft, U4/allgemeine Widerrufsparität offen. Reale Bindung build-app.ts:6512–6521. Nur statisches Leseurteil EIGENER_BESTAND, keine Lauf-/Parameter-/Fähigkeits-/Scheduler-/Quellrechts-/CAS-/Audit-/PG-/Hostqualitätsabnahme oder Produkt-/Policyänderung. Kein echter POST, kein Lauf vorbereitet und keine Funktionen, Routinen, Quellen, Konten, Rechte, APIs, Datenbanken, SDKs oder Hosts abgefragt.",
  },
  "POST /api/me/funktionen": {
    urteil: "EIGENER_BESTAND",
    grund:
      "Speicherantwort für eine eigene persönliche Funktion: persoenliche-funktionen-routes.ts:166–197 verlangt requireUser, ruft dienst.speichern(user.id,rumpf(body),quellenLeser(kos,sichtbarkeitsfilterFuer(user))) auf, auditiert Akteur/Kennung/Art/Stand/Fassung und Zähler/Herkunftsart und sendet201 mit funktion:sicht(dienst,funktion),beispielwerte,nichtUebernommen. FunktionenDienst.speichern (persoenliche-funktionen.ts:923–1033) ruft entwurf:845–892 erneut auf: eigener Eingabesatz oder Frage genau eines eigenen Gesprächsfalls, feste Vorlagen über entwirfFunktion:410–480, kein Modell. gespraechAus:818–838 liest nur aktuelles/hole(kontoId), waehleFall:709–739 kann über antworteMitFehler:66–79 eigene Frageausschnitte/IDs als409-Auswahl zurückgeben. Explizite Quellenkennungen müssen über quellenSichtbar:906–916 lesbar sein (unbekannt/verborgen gleiche404 mit selbst übergebener Kennung); weitere aus quellenDesFalls:696–706 nur bei Platz und heutigem Leserecht, sonst Zähler einschließlich Mengenbegrenzung. quellenLeser:86–99 liest tatsächlich KOs/Papierkorbfassungen mit heutigem darfSehen, projiziert nur fassung/status oder null/geloescht/nicht_erreichbar als Tor; keine KO-Titel/Aussagen werden übernommen. Bei Gesprächsübernahme verlangt speichern die bestehende Vorschaubindung und vergleicht Gesprächsfassung und Quellenmenge sowie VorschauName/Ausgangstext (400/409); ohne Gespräch greifen die vorhandenen mitgegebenen Textvergleiche. Art/Name und eigenes Kontolimit werden geprüft; repo.eigene(kontoId):238–242 nutzt die vorhandene konto-begrenzte Routinenablage (vormachen.ts Memory:418–426, PG:494–510). Neu erzeugt wird nur eine eigene Funktion mit kontoId, Fassung1 aus eigenem Entwurf/Herkunft und sichtbaren Quellenkennungen, rev1,zeitauftrag:null,laeufe:[]; erkannte Beispielwerte werden separat zurückgemeldet. schreibe:1035–1049/Repo:246–272 speichert über vorhandenes vergleicheUndLege. sicht:102–121 gibt den eigenen gespeicherten Stand ohne Kontokennung zurück. Speichern und Audit sind echte Wirkungen dieses POST; hier nicht ausgeführt, keine Nebenwirkungsfreiheit oder atomare Vorschau-/Rechte-/Speicher-/Audit-/Antwortzusage. Kein Laufstart oder Zeitplananlage dieses Wegs. Eigene Eingaben/Gesprächsfragen können ältere kopierte Inhalte enthalten; keine globale erneute Prüfung dieser Kopien, U4/allgemeine Widerrufsparität offen. Reale Bindung build-app.ts:6512–6521. Nur statisches Leseurteil EIGENER_BESTAND, keine Speicher-/Vorschau-/Erkennungs-/Funktions-/Gesprächs-/Quellrechts-/Kontolimit-/CAS-/Audit-/PG-/Hostqualitätsabnahme oder Produkt-/Policyänderung. Kein echter POST und keine Funktionen, Gespräche, Routinen, Konten, Quellen, Rechte, APIs, Datenbanken, SDKs oder Hosts abgefragt.",
  },
  "POST /api/me/funktionen/entwurf": {
    urteil: "EIGENER_BESTAND",
    grund:
      "Entwurfsantwort für eine eigene persönliche Funktion: persoenliche-funktionen-routes.ts:149–164 verlangt requireUser, ruft dienst.entwurf(user.id,rumpf<EntwurfEingabe>(body),quellenLeser(kos,sichtbarkeitsfilterFuer(user))) und sendet nur dessen Vorbereitung plus offeneFaehigkeiten:813–815. FunktionenDienst.entwurf (persoenliche-funktionen.ts:845–892) prüft explizite Quellenkennungen über quellenSichtbar:906–916; quellenLeser:86–99 liest echte KOs/Papierkorbfassungen mit heutigem darfSehen und gibt nur fassung/status bzw. null/geloescht/nicht_erreichbar als Tor zurück, keine KO-Titel/Aussagen. Nicht gelesene explizite Quellen geben dieselbe feste404 quelle_unbekannt mit der selbst übergebenen Kennung. Ohne Gespräch entsteht der Entwurf aus dem Eingabesatz; optionales Gespräch kommt über gespraechAus:818–838 nur aus aktuelles/hole(kontoId), sonst feste404. waehleFall:709–739 wählt genau einen eigenen Fall oder antwortet409 mit eigenen Frageausschnitten/IDs/Zeiten (alsAbschnitt:687–692, antworteMitFehler:66–79). Der Ablaufsatz kommt aus der eigenen Eingabe, sonst aus der eigenen Frage dieses Falls; quellenDesFalls:696–706 liefert nur Kennungen, zusätzliche werden bei verfügbarem Platz und erfolgreicher heutiger Lesung übernommen, sonst nur in nichtUebernommen gezählt (auch Mengenbegrenzung). entwirfFunktion:410–480 erzeugt aus diesem eigenen Satz und festen Vorlagen Name/Zweck/Parameter/Regeln, ersetzt erkannte Beispielwerte durch Platzhalter und meldet Beispielwerte separat zurück; keine Modell-/Außen-/Fremdbestandsabfrage. Antwort umfasst diesen Entwurf, eigene Herkunft/Bindung (Gespräch, Fassung, Fall), zugelassene Kennungen und Zähler; keine frischen KO-Inhalte. Dieser Handler/Dienst ruft keinen Funktionsspeicher, Audit, Laufstart oder Zeitplananlage auf. EIGENER_BESTAND umfasst eigene Eingaben und gespeicherte Gesprächsfragen; kopierte ältere Inhalte darin werden nicht global gegen heutige Quellrechte neu geprüft, U4/allgemeine Widerrufsparität bleiben offen. Reale Bindung build-app.ts:6512–6521 mit kos:services.ko und eigener Gesprächsablage. Nur statisches Leseurteil, keine Entwurfs-/Erkennungs-/Funktions-/Gesprächs-/Quellrechts-/Fähigkeits-/PG-/Hostqualitätsabnahme oder Produkt-/Policyänderung. Kein echter POST und keine Funktionen, Gespräche, Routinen, Quellen, Konten, Rechte, APIs, Datenbanken, SDKs oder Hosts abgefragt.",
  },
  "PUT /api/me/funktionen/:id": {
    urteil: "EIGENER_BESTAND",
    grund:
      "Antwort beim Ändern einer eigenen Funktion: persoenliche-funktionen-routes.ts:212–234 verlangt requireUser, ruft dienst.aendere(user.id,params.id,rumpf(body),quellenLeser(kos,sichtbarkeitsfilterFuer(user))) auf, auditiert Akteur/Funktionskennung/Stand/Fassung und sendet funktion:sicht(dienst,funktion):102–121. FunktionenDienst.aendere (persoenliche-funktionen.ts:1070–1151) liest über holeMitRev:1051–1064 die eigene Funktion mit Konto UND Kennung und gleicher sicherer Integer-Revision (hole:898–904/Repo:243–245; vormachen.ts:423–426 Memory bzw. PG:504–510 WHERE id AND konto_id); fremd/fehlend feste404, ungültige/veraltete Revision400/409. Name, Zweck, Quellenliste und Zustandswechsel werden durch bestehende Eingabeprüfungen begrenzt. Neue ausdrücklich übergebene Quellenkennungen werden in quellenSichtbar:906–916 geprüft; beim optionalen eigenen Gespräch liest gespraechAus:818–838 über aktuelles/hole(kontoId) nur dessen Konto, waehleFall:709–739 bestimmt einen Fall oder sendet über antworteMitFehler:66–79 die eigenen Frageausschnitte/IDs als abschnitte (alsAbschnitt:687–692). quellenDesFalls:696–706 übernimmt daraus nur Quellen-/Objektkennungen, bei zusätzlicher neuer Kennung erneut leser-Prüfung. Dieser Pfad liest dabei tatsächlich KOs bzw. Papierkorbfassungen: quellenLeser:86–99 prüft heutiges darfSehen über sichtbarkeitsfilterFuer und projiziert allein version/status bzw. null/geloescht/nicht_erreichbar; keine frischen KO-Aussagen oder Titel werden in die Funktionsantwort übernommen. gespeicherte bestehende Quellen werden hier nicht pauschal neu geprüft. Der Dienst bildet den eigenen neuen Datensatz/Fassung/rev, schreibt über schreibe:1035–1049/Repo:246–272 mit bestehendem vergleicheUndLege; sicht gibt eigene Fassungen, Zeitauftrag, berechnete Vorschau und gespeicherte Läufe ohne Kontokennung zurück. Speicher- und Auditaufrufe sind echte Produktwirkungen dieses PUT; hier keine Ausführung und keine Nebenwirkungsfreiheit oder atomare Speicher-/Audit-/Antwortzusage. EIGENER_BESTAND umfasst auch alte kopierte Texte/Quellenstände der eigenen Fassungen/Läufe und eigene Gesprächsauswahl ohne globale erneute Quellrechtsprüfung; U4 und allgemeine Widerrufsparität bleiben offen. Reale Bindung build-app.ts:6512–6521. Nur statisches Leseurteil, keine Änderungs-/Funktions-/Revisions-/CAS-/Audit-/PG-/Termin-/Scheduler-/Gesprächs-/Quellrechts-/Hostqualitätsabnahme und keine Produkt-/Policyänderung. Kein echter PUT und keine Funktionen, Routinen, Gespräche, Konten, Quellen, Rechte, APIs, Datenbanken, SDKs oder Hosts abgefragt.",
  },
  "PUT /api/me/funktionen/:id/zeitauftrag": {
    urteil: "EIGENER_BESTAND",
    grund:
      "Antwort beim Einrichten eines eigenen Funktions-Zeitauftrags: persoenliche-funktionen-routes.ts:236–264 verlangt requireUser und ruft dienst.setzeZeitauftrag(user.id,params.id,rumpf(body)); auditiert nur Akteur, Ereignis, Funktionskennung, Rhythmus/Zeitzone und ausfuehrung:offen; Antwort allein funktion:sicht(dienst,funktion):102–121. FunktionenDienst.setzeZeitauftrag (persoenliche-funktionen.ts:1157–1212) liest über holeMitRev:1051–1064 die eigene Funktion mit Konto, Kennung und gleicher sicherer Integer-Revisionsmarke (hole:898–904/Repo:243–245; vormachen.ts:423–426 Memory, PG:504–510 WHERE id AND konto_id); fehlend/fremd feste 404, ungültige/veraltete Revision 400/409. Vorschlag/deaktivierte Funktion wird 409 zurückgewiesen; Rhythmus, Beginn/Ende, Ortszeit, Zeitzone und Nachholregel werden durch die vorhandenen Eingabeprüfungen geprüft. Der Dienst übernimmt den eigenen Datensatz, setzt den aus Eingaben gebildeten Zeitauftrag mit ausfuehrung:vorbereitung, erhöht rev/geaendertAm und schreibt über schreibe:1035–1049/Repo:246–272 mit bestehendem vergleicheUndLege. Speicher- und Auditaufrufe sind Wirkungen dieses PUT; hier keine Ausführung, keine Nebenwirkungsfreiheit oder atomare Speicher-/Audit-/Antwortzusage. Die Dienstvorschau im Rückgabepaar wird vom Handler nicht übernommen; sicht berechnet über vorschau:1230–1232/naechsteTermine:531–557 aus dem eigenen neuen Zeitauftrag erneut, ohne atomare Uhrzeit-/Vorschauzusage. Kein Laufstart, frischer quellenLeser-/KO-, Import-, Modell- oder Außenaufruf dieses Wegs. EIGENER_BESTAND umfasst eigene gespeicherte Fassungen/Läufe und frühere kopierte Texte/Quellenstände ohne erneute heutige Quellrechtsprüfung; U4 und allgemeine Widerrufsparität bleiben offen. Reale Bindung build-app.ts:6512–6521. Nur statisches Leseurteil über die Antwort, keine Einrichtungs-/Funktions-/Termin-/Fähigkeits-/Scheduler-/Revisions-/CAS-/Audit-/PG-/Hostqualitätsabnahme oder Produkt-/Policyänderung. Kein echter Zeitauftrag eingerichtet und keine Funktionen, Routinen, Konten, Quellen, Rechte, APIs, Datenbanken, SDKs oder Hosts abgefragt.",
  },
  "DELETE /api/me/funktionen/:id/zeitauftrag": {
    urteil: "EIGENER_BESTAND",
    grund:
      "Antwort beim Entfernen eines eigenen Funktions-Zeitauftrags: persoenliche-funktionen-routes.ts:266–286 verlangt requireUser, wandelt query.rev in Number um und ruft dienst.entferneZeitauftrag(user.id,params.id,rev); nach dem eigenen Auditereignis folgt nur sicht(dienst,funktion):102–121. FunktionenDienst.entferneZeitauftrag (persoenliche-funktionen.ts:1214–1228) liest über holeMitRev:1051–1064 die an Konto und Kennung gebundene eigene Funktion; fehlend/fremd ist feste 404 über hole:898–904 und RoutinenFunktionenRepo.hole:243–245 (vormachen.ts:423–426 Memory, PG:504–510 WHERE id AND konto_id). Ungültige oder veraltete Revisionsmarken ergeben 400/409. Der Dienst übernimmt den eigenen Datensatz, setzt zeitauftrag:null, erhöht rev und geaendertAm, schreibt über schreibe:1035–1049 und gibt diesen eigenen neuen Stand zurück. RoutinenFunktionenRepo.schreibe:246–272 prüft die gespeicherte Beschaffungsrevision und nutzt die vorhandene vergleicheUndLege-Regel der eigenen Routinenablage. Speicher- und Auditaufrufe sind echte Wirkungen dieses DELETE im Produkt; hier keine Ausführung, keine Nebenwirkungsfreiheit und keine atomare Speicher-/Audit-/Antwortzusage. Die Antwort enthält weiterhin eigene gespeicherte Fassungen/Läufe und Fähigkeitsangaben; die Terminvorschau ist bei null-Zeitauftrag leer (vorschau:1230–1232). Kein neuer quellenLeser-/KO-, Import-, Modell-, Lauf- oder Außenaufruf dieses Wegs. EIGENER_BESTAND umfasst frühere kopierte Texte und Quellenstände; deren heutige Quellrechte werden hier nicht erneut geprüft. U4 und allgemeine Widerrufsparität bleiben offen. Reale Bindung build-app.ts:6512–6521. Nur statisches Leseurteil über diese Antwort, keine Zeitauftragsentfernungs-/Funktions-/Scheduler-/Revisions-/CAS-/Audit-/PG-/Hostqualitätsabnahme oder Produkt-/Policyänderung. Kein echter Zeitauftrag gelöscht und keine Funktionen, Routinen, Konten, Quellen, Rechte, APIs, Datenbanken, SDKs oder Hosts abgefragt.",
  },
  "GET /api/me/funktionen/:id": {
    urteil: "EIGENER_BESTAND",
    grund:
      "Einzelne eigene persönliche Funktion: persoenliche-funktionen-routes.ts:199–210 verlangt requireUser, ruft dienst.hole(user.id,params.id) und antwortet nur mit sicht(dienst,funktion):102–121. Reale Bindung build-app.ts:6512–6521 ist FunktionenDienst mit RoutinenFunktionenRepo(services.vormachenRoutinen). FunktionenDienst.hole (persoenliche-funktionen.ts:898–904) gibt ohne Treffer dieselbe feste 404 zurück; RoutinenFunktionenRepo.hole:243–245 liest ausschließlich routinen.routine(kontoId,id)?.beschaffung. Der konkrete Routinenport bindet diese Lesung an Konto UND Kennung (vormachen.ts:423–426 Memory, PG:504–510 WHERE id=$1 AND konto_id=$2). sicht liefert den gespeicherten eigenen Funktionsdatensatz mit aktueller/allen Fassungen, Zeitauftrag, umgekehrten gespeicherten Läufen, Revision/Zeitpunkten sowie Fähigkeits- und berechneten Termindaten; die Kontokennung wird nicht als eigenes Ausgabefeld projiziert. aktuelleFassung:789–791, offeneFaehigkeiten:813–815 und vorschau:1230–1232/naechsteTermine:531–557 in persoenliche-funktionen.ts lesen nur diese gespeicherten Daten bzw. berechnen daraus Termine. Dieser GET ruft weder quellenLeser noch eine neue KO-Lesung, Import-, Schreib-, Lauf- oder Außenaktion auf. EIGENER_BESTAND schließt gespeicherte Fassungen und Läufe mit früher kopiertem Text oder Quellenständen ein; heutige Quellrechte daran werden hier nicht erneut geprüft. U4 und allgemeine Widerrufsparität bleiben offen. Keine atomare Konto-/Ablage-/Antwortzusage oder Funktions-/Termin-/Fähigkeits-/Scheduler-/CAS-/PG-/Hostqualitätsabnahme und keine Produkt-/Policyänderung. Nur Quelltext gelesen, keine echte Funktion, Routine, Konten, Quellen, Rechte, APIs, Datenbanken, SDKs oder Hosts abgefragt.",
  },
  "GET /api/me/funktionen": {
    urteil: "EIGENER_BESTAND",
    grund:
      "Liste eigener persönlicher Funktionen: persoenliche-funktionen-routes.ts:134–145 verlangt requireUser, ruft dienst.eigene(user.id) und bildet nur diese Treffer über sicht:102–121 ab. Reale Bindung build-app.ts:6512–6521 ist FunktionenDienst mit RoutinenFunktionenRepo(services.vormachenRoutinen). FunktionenDienst.eigene (persoenliche-funktionen.ts:894–896) delegiert an das eigene Repo; RoutinenFunktionenRepo.eigene:238–242 liest routinen(kontoId) und kopiert nur vorhandene beschaffung-Teile. Der konkrete Routinenport bindet die Liste an kontoId (vormachen.ts:418–421 Memory-Filter, PG:494–502 WHERE konto_id=$1). sicht gibt Kennung, Art, Stand, aktuelle und gespeicherte Fassungen, Zeitauftrag, umgekehrte gespeicherte Läufe, Revision/Zeitpunkte sowie Fähigkeitsangaben aus. aktuelleFassung:789–791 nimmt die letzte gespeicherte Fassung; offeneFaehigkeiten:813–815 filtert vorhandene Fähigkeitsdaten; vorschau:1230–1232 berechnet Termine nur aus dem gespeicherten Zeitauftrag über naechsteTermine:531–557. Dieser GET ruft weder quellenLeser noch eine neue KO-Lesung, Import-, Schreib-, Lauf- oder Außenaktion auf. EIGENER_BESTAND umfasst die ganzen eigenen gespeicherten Fassungen/Läufe mit möglicherweise früher kopiertem Text und Quellenständen; heutige Quellrechte an diesen Kopien werden hier nicht erneut geprüft. U4 und allgemeine Widerrufsparität bleiben offen. Keine atomare Konto-/Ablage-/Antwortzusage, keine Funktions-, Termin-, Fähigkeits-, Scheduler-, CAS-, PG- oder Hostqualitätsabnahme und keine Produkt-/Policyänderung. Nur Quelltext gelesen, keine echten Funktionen, Routinen, Konten, Quellen, Rechte, APIs, Datenbanken, SDKs oder Hosts abgefragt.",
  },
  "GET /api/me/klara/wissen/ziele": {
    urteil: "KEIN_KO_INHALT",
    grund:
      "Ziel-Spaces für die Wissensübernahme: klara-wissen-routes.ts:14–22 verlangt requirePermission(ko.create), liest ausschließlich spaces.aktuelle(), filtert mit darfSpaceInhalteLesen(s,u.id) UND darfInSpaceSchreiben(s,u) und projiziert explizit nur id,name,version,zugang. Keine Wissensobjekt-Abfrage, kein KO-Titel/-Inhalt, keine Notiz-, Import-, Modell- oder Schreibfunktion dieses Routers wird hier aufgerufen; keine Ausbreitung des ganzen Space-Datensatzes. Reale Bindung build-app.ts:6277 über services.spaces und guards. SpacesRepo.aktuelle (spaces.ts:637–640; Memory:677–686; PG:763–775) liefert jüngste Space-Fassungen ohne gelöschte Spaces; der PG-Weg wählt zuerst die jüngste Fassung, dann den Löschvermerk aus. darfSpaceInhalteLesen:534–538 prüft offenen Zugang, Zuständigkeit oder direkte/Team-Mitgliedschaft; darfInSpaceSchreiben:550–567 prüft Archivstatus sowie Zuständigkeit, direktes/Team-Schreibrecht oder offenen Zugang mit ko.create. KEIN_KO_INHALT ist hier ein Leseurteil über die vier Space-Metadatenfelder und kein Eigenbestands- oder Dienstfilterurteil über Wissensobjektinhalte. Keine Zusage atomarer Space-/Rollen-/Antwortbindung oder nachgelagerter Import-/Quellrechts-/PG-/Hostqualität; keine Produkt- oder Policyänderung. U4 und allgemeine Widerrufsparität bleiben offen. Nur Quelltext gelesen; keine echten Spaces, Konten, Rechte, Wissensobjekte, Importe, APIs, Datenbanken, SDKs oder Hosts abgefragt.",
  },
  "POST /api/me/klara/gespraeche/:id/auftraege/:auftragId/fortsetzen": {
    urteil: "EIGENER_BESTAND",
    grund:
      "Fortsetzen eines eigenen gespeicherten Gesprächsauftrags: klara-gespraech-routes.ts:412–437 bindet requireUser an dienst.unterbrecheAuftrag(user.id,gespraechId,auftragId,true,auftragFassung); Antwort nur auftragMitVerlauf(auftrag), Audit nur Kennung/Ereignis. KlaraGespraechDienst.unterbrecheAuftrag:1171–1187 liest und ersetzt über aendere:745–764 ausschließlich das eigene Gespräch via hole:661–668; Repo hole bindet id UND kontoId (Memory:261–264, PG:336–341), fremd/unbekannt 404. auftragIn:954–960 wählt nur einen Auftrag dieser eigenen Ablage. unterbrechung (klara-auftrag.ts:1401–1431) prüft Auftragsfassung und beendeten Zustand, entfernt bei vorhandener Pause unterbrochenAm und ergänzt fortgesetzt im eigenen Verlauf; ohne Pause bleibt der Auftrag dort unverändert. Gespeicherte Inhalte und Resultate bleiben erhalten, keine neue Wissensabfrage oder Schrittausführung in diesem Weg. auftragMitVerlauf (klara-aktionsverlauf.ts:264–343) gibt den gespeicherten Auftrag mit rein abgeleiteten Ergebnis-/Schrittständen aus. Tatsächliche Dienstbindung build-app.ts:6074–6095. EIGENER_BESTAND umfasst bereits kopierte Objektbezüge, Markierungsausschnitte, Plantexte und Ergebnisse im eigenen Auftrag; kein frisches Lesen des gemeinsamen KO-Bestands, aber auch keine erneute Prüfung heutiger Rechte an solchen Kopien oder abschließendes nochAktuell. U4 und allgemeine Widerrufsparität bleiben offen. Eigener Speicher- und Auditweg sind Wirkungen des POST, keine Nebenwirkungsfreiheit oder atomare Speicher-/Audit-/Antwortzusage. Nur statisches Leseurteil dieses einen Fortsetzen-Wegs, keine Abnahme der Pausen-/Fortsetzungswirkung, CAS-/PG-/Audit-/Hostqualität und keine Produkt- oder Policyänderung. Kein Auftrag tatsächlich fortgesetzt und keine Konto-, KO-, Quellen-, Rechte-, API-, DB-, SDK- oder Hostprobe.",
  },
  "POST /api/me/klara/gespraeche/:id/auftraege/:auftragId/unterbrechen": {
    urteil: "EIGENER_BESTAND",
    grund:
      "Unterbrechen eines eigenen gespeicherten Gesprächsauftrags: klara-gespraech-routes.ts:412–437 bindet requireUser an dienst.unterbrecheAuftrag(user.id,gespraechId,auftragId,false,auftragFassung); Antwort nur auftragMitVerlauf(auftrag), Audit nur Kennung/Ereignis. KlaraGespraechDienst.unterbrecheAuftrag:1171–1187 liest und ersetzt über aendere:745–764 ausschließlich das eigene Gespräch via hole:661–668; Repo hole bindet id UND kontoId (Memory:261–264, PG:336–341), fremd/unbekannt 404. auftragIn:954–960 wählt nur einen Auftrag dieser eigenen Ablage. unterbrechung (klara-auftrag.ts:1401–1431) prüft die übergebene Auftragsfassung und beendet/unterbrochen, erhält gespeicherte Inhalte und Resultate, setzt bei Bedarf Pause und eigenen Verlauf; keine neue Wissensabfrage. auftragMitVerlauf (klara-aktionsverlauf.ts:337–343) gibt den gespeicherten Auftrag mit rein abgeleiteten Ergebnis-/Schrittständen aus. Tatsächliche Dienstbindung build-app.ts:6074–6095. EIGENER_BESTAND bedeutet hier einschließlich bereits kopierter Objektbezüge, Markierungsausschnitte, Plantexte und Ergebnisse im eigenen Auftrag; kein frisches Lesen des gemeinsamen KO-Bestands, aber auch keine neue Prüfung heutiger Rechte an solchen Kopien oder abschließendes nochAktuell. U4 und allgemeine Widerrufsparität bleiben offen. Nur statisches Leseurteil dieses einen POST-Wegs; keine Abnahme der Pausen-/Fortsetzungswirkung, CAS-/PG-/Audit-/Hostqualität und keine Produkt- oder Policyänderung. Kein Auftrag tatsächlich unterbrochen und keine Konto-, KO-, Quellen-, Rechte-, API-, DB-, SDK- oder Hostprobe.",
  },
  "GET /api/me/klara/normereignisse/:id/fassungen/:koId/:fassung": {
    urteil: "DIENST_FILTERT",
    kette: [
      {
        datei: "services/app/src/klara-normereignisse-dienst.ts",
        funktion: "fachfassung",
      },
      { datei: "services/app/src/klara-fristen-quellen.ts", funktion: "lies" },
    ],
    entscheidung: "darfSehen",
    grund:
      "Einzelne belegte Anleitungsfassung: klara-normereignis-routes.ts:187–205 bindet requireUser an dienst.fachfassung(user.id,normId,koId,Number(fassung)). fachfassung (klara-normereignisse-dienst.ts:976–1035) verlangt heutigen Nutzer, eigene über sicht/stand heute quellenlesbare Norm und sichere positive Fassungszahl. Zulässig ist entweder die konkrete Referenz einer sichtbaren eigenen Annahme oder, ohne solchen Bezug, ko.validate und genau diese angebotene Fachoption (fachoptionen:925–973). In jedem erfolgreichen Zweig folgt quellen.lies(user,wissensobjekt,koId), nur danach ko.get; der konkrete Leser KlaraFristenQuellen.lies:74–110 aktualisiert Nutzer/Spaces und verwirft ohne darfSehen am heutigen KO (build-app:4362–4371/6350). Danach nur die gewünschte aktuelle Fassung oder ihr vorhandener versionsOf-Snapshot. Passender fachlicher Auditbeleg dieser Version erforderlich, bei vorhandener Referenz mit gleicher seq/hash. Antwort explizit koId,fassung,titel,aussage,freigegebenAm; echter Inhalt genau eines KOs, keine Eigenbestands- oder reine Metadatenantwort. Fachoptionen kann im ungebundenen Berechtigungszweig intern den KO-Bestand durchgehen, ausgegeben wird hier nur diese einzelne Fassung. Rechteprüfung betrifft den heutigen KO; historische Aussage/Titel stammen unverändert aus dem Snapshot, historische Rechte werden nicht eigens neu ausgewertet. Kein abschließender nochAktuell-Aufruf, keine atomare Rechte-/Snapshot-/Audit-/Auslieferungs- oder allgemeine historische Widerrufsparität behauptet; U4 offen. Nur Code-Leseurteil zum konkreten Dienstfilter, keine Fassungs-/Fachfreigabe-/Audit-/PG-/Hostqualitätsabnahme. Keine echte Fassung, Quellen-, Konto-, Rechte-, Audit-, API- oder Datenbankprobe gelesen oder aufgerufen.",
  },
  "POST /api/me/klara/normereignisse/:id/annahme": {
    urteil: "EIGENER_BESTAND",
    grund:
      "Eigene Normannahme-Antwort: klara-normereignis-routes.ts:163–186 verlangt requirePermission(ko.validate), ruft nehmeAbloesungAn(user.id,...) und auditiert nur eine neue Annahme. Dienst:1176–1367 prüft heutigen Nutzer/ko.validate und erlaubte Eingabefelder fassung/bisher/nachfolger/geltung/begruendung/bestaetigt samt konkreten KO-Fassungsreferenzen. Eigene repo.hole(kontoId) und sicht/stand liefern nur eigenes heute quellenlesbares Normmaterial; stand filtert Annahmen über beide heutigen KO-Referenzen. Eine schon passende Annahme nach bisher/nachfolger, normalisierter Geltung und aktueller Klärungskennung kommt früh als gespeicherter Wert/wiederholt:true, vor neuer Vorfassungs-, Fachquellen-, Fassungsbeleg-, Personen- und nochAktuell-Prüfung; andere neue Begründung macht keine neue Annahme. Für neue Annahme: eigene Vorfassung, passende geklärte Ereignisgeltung, fachQuellen:1141–1173, beide heute lesbaren konkreten Anleitungsfassungen mit gespeicherter Normzuordnung und passenden fachlichen Auditbelegen; genehmigte Person/Rolle erneut und alle Quellen nochAktuell. Vorhandener bedingter Konto-/Vorfassungsschreibweg bindet Quellen- und KO-/historische Snapshotbedingungen. normAbloesungsbeleg (klara-normereignisse.ts:105–123; NormAbloesung55–70) baut eigene Geltung/Begründung, serverseitige Person/Zeit, bisher/nachfolger, fachfreigabe-Auditkennungen und ggf.Klärungskennung; Antwort nur {fassung,annahme,wiederholt}. Eigene Textangaben und gespeicherte Wiederholung werden nicht neu inhaltlich bereinigt, keine reine Metadaten- oder allgemeine JSON-Projektionszusage. Statisches Eigenbestands-Leseurteil, keine fachliche Annahme-/Belegqualitäts-, Schreib-/CAS-/Transaktions-/Audit-/PG-/Hostabnahme oder allgemeine Widerrufsparität; U4 offen. Keine echte Annahme, Schreibung, Quellen-, Konto-, Rechte-, Audit-, API- oder Datenbankprobe ausgeführt.",
  },
  "POST /api/me/klara/normereignisse/:id/klaerung": {
    urteil: "EIGENER_BESTAND",
    grund:
      "Eigene Normkonfliktklärungsantwort: klara-normereignis-routes.ts:139–162 verlangt requirePermission(ko.validate), übergibt user.id an klaereKonflikt und sendet dessen Ergebnis; nur bei neuer Klärung wird der vorhandene Auditweg aufgerufen. Dienst:1038–1139 verlangt nochmals heutigen Nutzer/ko.validate, erlaubte Eingabefelder fassung/auswahl/begruendung/bestaetigt und serverseitige Person/Zeit; repo.hole(kontoId) und sicht/stand binden das eigene heute quellenlesbare Normmaterial. fachQuellen:1141–1173 liest sämtliche Ereignisbelegquellen, gleicht heutige Erkennung mit gespeicherten aktuellen Belegkennungen ab; Konto-Freigabe/Rolle werden erneut gelesen und alle nochAktuell geprüft. Gleiche aktuelle Auswahl und getrimmte Begründung antworten mit gespeicherter Klärung/wiederholt:true vor erneuter Vorfassungsprüfung. Neue Klärung entsteht über normKonfliktbeleg (klara-normereignisse.ts:403–419): Auswahl, eigene Begründung, serverseitige Personen-/Zeitangaben, Grundlage und Belegkennungen; bedingter eigener Konto-/Vorfassungs-Schreibweg, dann {fassung,klaerung,wiederholt:false}. Keine neue Bekanntmachung oder Annahme einer Anleitung. Die Begründung bleibt eigener übergebener Text; Wiederholung gibt gespeicherten Klärungswert zurück, keine neue Einzelfeldprojektion oder allgemeine Inhaltssanitisierung. Nur statische Eigenbestands-Antwortzuordnung, keine Fachentscheidungs-, Erkennungs-, Schreib-/CAS-/Transaktions-/Audit-/PG-/Hostqualitätsabnahme oder allgemeine Widerrufsparität, U4 offen. Keine echte Klärung, Schreibung, Quellen-, Konto-, Rechte-, Audit-, API- oder Datenbankprobe ausgeführt.",
  },
  "GET /api/me/klara/normereignisse": {
    urteil: "EIGENER_BESTAND",
    grund:
      "Eigener Normereignisstand: klara-normereignis-routes.ts:79–87 bindet requireUser an dienst.stand(user.id). stand in klara-normereignisse-dienst.ts:870–922 verlangt heutigen Nutzer über quellen.nutzer, sonst leeren Stand, und liest repo.hole(kontoId) des eigenen Fristenbestands. normQuellen:112–128 sammelt alle Bekanntmachungsherkünfte und gespeicherten Prüfeingangs-Abhängigkeiten; eine Norm wird nur mit mindestens einer und sämtlich heute lesbaren Quellen ausgegeben. quellen.lies ist konkret in build-app:4362–4371/6350 und klara-fristen-quellen.ts an heutigen Nutzer/Quellrechte gebunden. normQuellstand in klara-normereignisse.ts:422–439 markiert abweichende Belegfassungen nur aktuell:false; alte Wortlaute und gespeicherte Norm-/Ereignis-/Prüfeingangs-/Klärungsdaten werden nicht neu projiziert oder inhaltlich bereinigt. Annahmen werden einzeln nur bei heute lesbarem bisher/nachfolger übernommen, sonst annahmeUngeprueft:true. Antwort ist eigene Fassung und Normgeschichten mit Widerspruch/Konfliktarten/aktueller Klärungskennung sowie fachannahmeErlaubt aus ko.validate; kein gemeinsamer KO-Bestand. Nur Lesen, keine Erkennung, Bindungsschreibung, Auftragserzeugung oder Handleraudit. Das ist ein statisches Eigenbestands-Leseurteil, keine Norm-/Erkennungs-/Fachfreigabe-/PG-/Hostqualitätsabnahme und keine allgemeine Widerrufsparität kopierter Texte; U4 offen. Keine echte Quellen-, Konto-, Rechte-, API- oder Datenbankprobe ausgeführt.",
  },
  "POST /api/me/klara/normereignisse/:id/ereignisse/:ereignisId/pruefauftrag": {
    urteil: "KEIN_KO_INHALT",
    grund:
      "Referenzantwort einer eigenen Norm-Prüfauftragsverknüpfung: klara-normereignis-routes.ts:60–78 bindet requireUser an verknuepfePruefauftrag(user.id,...). Dienst:783–868 verlangt zunächst pruefbezug:698–704 (heutiger Nutzer/eigenes quellenlesbares Normereignis), validiert Bestätigung, IDs und Fassung. Bereits gleich gebundener Auftrag antwortet früh mit gespeichertem pruefauftrag und wiederholt:true, ohne neue Vorfassungs-/Planprüfung; anderer Originalauftrag oder bestehender kanonischer Eingang ergibt festen409. Neue Bindung verlangt eigene Bestandfassung, eigenes Gespräch und passenden heutigen Notizplan, aktuelle Bekanntmachungsfassungen und nochAktuell, dann den bestehenden bedingten Konto-/Vorfassungsschreibweg. Neue Referenz wird explizit aus gespraechId, auftragId, nr:1, schluessel aufgebaut; Antwort nur {pruefauftrag,wiederholt:false}. NormPruefauftragRef:49–54 enthält diese vier Referenzfelder, keine KO-Aussage, Auftragstitel, Notiz- oder Schrittergebnisinhalte. Wiederholungszweig gibt den gespeicherten Referenzwert unverändert zurück, keine neue Einzelfeldprojektion oder allgemeine JSON-Sanitisierungszusage. Dieser Weg bindet nur ein bestehendes Journaloriginal und erzeugt/führt keinen Auftrag aus; kein Audit im Handler. Quell-/Schreib-/CAS-/Transaktions-/Norm-/Auftrags-/PG-/Hostqualität und allgemeine Widerrufsparität bleiben unbewertet, U4 offen. Keine echte Verknüpfung, Schreibung, Quellen-, Notiz-, Gesprächs-, Konto-, Rechte-, API- oder Datenbankprobe ausgeführt.",
  },
  "GET /api/me/klara/normereignisse/:id/ereignisse/:ereignisId/pruefauftrag": {
    urteil: "EIGENER_BESTAND",
    grund:
      "Eigene bestehende Norm-Prüfaufträge: klara-normereignis-routes.ts:46–59 bindet requireUser an dienst.pruefauftraege(user.id,normId,ereignisId). pruefbezug:698–704 verlangt heutigen Nutzer und Ereignis in sicht/stand:693–696/870–922 des eigenen kontoId-Fristenbestands; normQuellen:112–128/stand lesen alle Herkunfts- und gespeicherten Abhängigkeitsquellen unter heutigen Rechten. pruefauftraege:736–780 liest nur eigenes gebundenes/Eingangs-/aktuelles Gespräch. Ungebundene Kandidaten brauchen pruefplan:706–733 (eigener Verantwortlicher, ein persönlicher Aufgabenplan mit erlaubter Notiz, heutige Notizfassung und passendes Ereignis); gebundene Originalzeilen bleiben auch bei negativem Plancheck mit quelleAktuell:false sichtbar. Antwort enthält gespeicherte Referenz, Auftragstitel/Fassung/Stand, Schlüssel, Schrittstand/ausgangUnklar und unverändertes gespeichertes Schritt-Ergebnis einschließlich Titel/Pfad, keine reine Metadaten- oder heutige Inhaltssanitisierungszusage. Persönliche Aufgabe wird nur für ergebnisVorhanden kontoId-gebunden nachgesehen; Aufgabeninhalt selbst wird nicht zurückgegeben. Gesprächs-/Aufgabenrepos und konkrete build-app:4362–4371/6350 binden eigene Bestände. Nur Lesen, keine Auftragserzeugung/Verknüpfung/Ausführung/Auditwirkung. Norm-/Erkennungs-/Auftrags-/PG-/Hostqualität und allgemeine Quellrechts-/Widerrufsparität kopierter Journaltexte bleiben offen, U4 offen. Keine echte Quellen-, Notiz-, Gesprächs-, Aufgaben-, Konto-, Rechte-, API- oder Datenbankprobe ausgeführt.",
  },
  "POST /api/me/klara/fristen/aktualisieren": {
    urteil: "EIGENER_BESTAND",
    grund:
      "Eigene Fristenaktualisierungs-Antwort: klara-fristen-routes.ts:64–79 bindet requireUser an dienst.aktualisieren(user), danach Audit nur eigener Zielkennung/Fassung und Rückgabe des Standes. aktualisieren:212–232 lädt je höchstens drei Versuchen nur repo.hole(user.id) oder eigenen Leerstand, verlangt aktive eigene Regel und liest deren ausgewählte Quellen mit quellen:90–110 über den bestehenden heutigen Nutzer-/Quellenleser. identitaetsLesungen:113–154 bindet nötige Altherkunft aus eigenem Bestand; auswerten:156–178 bildet Fristen aus den gelesenen Belegen. Nach nochAktuell-Prüfung folgt bei unverändertem Stand ohne Speichern, sonst bei erfolgreichem kontoId-/Vorfassungs-gebundenem Speichern die eigene sicht; kein Qualitätsbeleg für CAS, Wiederholungen oder Transaktionen. sicht/filterSicht:243–256 prüft jede ausgegebene Frist auf sämtliche unterschiedlichen Herkunftsquellen, lässt herkunftslose/unlesbare Fristen weg und entfernt normereignisse. Antwort ist eigener Stand mit Regel und gefilterten Fristen samt Belegwortlaut/Herkunft/Verlauf, keine Metadatenantwort. Übrige eigene Standfelder/Regelauswahlkennungen bleiben erhalten; kein allgemeiner JSON-/Regelmetadatenfilter. Kontoablage und konkrete build-app:6344–6348/heutiger Quellenleser gebunden. Nur Codezuordnung der eigenen Antwort, keine Erkennungs-/Importidentitäts-/Vollständigkeits-/Zeit-/DST-/CAS-/PG-/Scheduler-/Modell-/Host- oder allgemeine Widerrufsabnahme; U4 offen, keine atomare Speichern-/Audit-/Antwortzusage. Keine echte Aktualisierung, Schreibung, Audit-, Quellen-, Konto-, Rechte-, API- oder Datenbankprobe ausgeführt.",
  },
  "PUT /api/me/klara/fristen/regel": {
    urteil: "EIGENER_BESTAND",
    grund:
      "Eigene Fristenregel-Antwort: klara-fristen-routes.ts:45–63 bindet requireUser und gesehene nichtnegative Regelfassung an dienst.konfigurieren, danach Audit nur eigener Zielkennung/Fassung/Aktivwert und Rückgabe des Standes. konfigurieren:191–210 validiert persönliche Regel mit fristenRegelAus:107–182, lädt nur repo.hole(user.id) oder eigenen Leerstand und prüft die Vorfassung. Nur bei aktiver Regel werden ausgewählte Quellen über quellen:90–110/heutigen fristenQuellen-Leser gelesen und ausgewertet; bei inaktiver Regel bleiben die ausgewählten Quellkennungen ohne diesen neuen Abruf bestehen. Nötige Import-Altherkunft:113–154, nochAktuell und kontoId-/Vorfassungs-gebundener Speicherweg sind im Code vorhanden, keine Transaktions-/PG-Abnahme. Rückgabe über sicht/filterSicht:243–256 prüft jede ausgegebene Frist auf sämtliche unterschiedlichen Herkunftsquellen, lässt herkunftslose/unlesbare Fristen weg und entfernt normereignisse. Antwort ist eigener Stand mit Regel und gefilterten Fristen samt Belegwortlaut/Herkunft/Verlauf, keine Metadatenantwort; übrige eigene Standfelder/Regelauswahlkennungen bleiben erhalten, kein allgemeiner JSON-/Regelmetadatenfilter. Kontoablage und konkrete build-app:6344–6348/heutiger Leser sind gebunden. Nur Codezuordnung der eigenen Antwort; keine Konfigurations-/Erkennungs-/Importidentitäts-/Vollständigkeits-/Zeit-/DST-/CAS-/PG-/Modell-/Host- oder allgemeine Widerrufsabnahme, U4 offen. Keine echte Konfiguration, Schreibung, Audit-, Quellen-, Konto-, Rechte-, API- oder Datenbankprobe ausgeführt.",
  },
  "POST /api/me/klara/fristen/vorschau": {
    urteil: "EIGENER_BESTAND",
    grund:
      "Eigene Fristenvorschau: klara-fristen-routes.ts:36–44 bindet requireUser an dienst.vorschau(user, regel). vorschau:180–189 liest nur repo.hole(user.id) oder eigenen Leerstand, validiert die übergebene persönliche Regel mit fristenRegelAus:107–182 und liest deren ausgewählte Quellen über quellen:90–110 und den bestehenden heutigen Nutzer-/Quellenleser (build-app:6344–6348, klara-fristen-quellen.ts:59–209). identitaetsLesungen:113–154 bindet nötige Altherkunft anhand des eigenen Bestands und heutiger Importbelege. auswerten:156–178/erkenneFristen:220–303/verarbeiteFristenQuelle:286–464 bilden daraus in der Vorschau Fristen mit Belegwortlaut; dieser Weg speichert nicht. filterSicht:248–256 prüft jede Frist nochmals über sämtliche Herkunftsquellen, lässt nicht lesbare oder herkunftslose Fristen weg und entfernt normereignisse. Die Antwort enthält eigenen Stand, persönliche Vorschau-Regel und gefilterte Fristen samt Herkunft/Verlauf, keine reine Metadatenantwort. Andere eigene Standfelder bleiben erhalten; keine allgemeine JSON-Bereinigung oder Regelauswahl-Sanitisierung behauptet. Kontoablage ist kontoId-gebunden. Nur Codezuordnung, keine Fristenerkennungs-/Importidentitäts-, Vollständigkeits-, Zeit-/DST-, PG-, Transaktions-, Modell-/Host- oder allgemeine Quellrechts-/Widerrufsabnahme; U4 offen. Keine echte Vorschau, Quellenlesung, Datums-, Konto-, Rechte-, API- oder Datenbankprobe ausgeführt.",
  },
  "GET /api/me/klara/fristen": {
    urteil: "EIGENER_BESTAND",
    grund:
      "Eigene gefilterte Fristenübersicht: klara-fristen-routes.ts:27–35 bindet requireUser an dienst.sicht(user). sicht/filterSicht (klara-fristen-dienst.ts:243–256) lädt nur repo.hole(user.id) oder den eigenen Leerstand und prüft jede Frist mit lesbar:234–241 auf alle unterschiedlichen gespeicherten Herkunftsquellen; ohne Herkunft oder bei fehlender Quellenlesbarkeit fällt sie weg. InMemory/Pg klara-fristen-ablage.ts bindet den Bestand an kontoId; build-app:6344–6348 verdrahtet den vorhandenen heutigen Nutzer-/Quellenleser. Die Antwort enthält eigenen FristenStand mit Regel und den so gefilterten Fristen einschließlich ihrer Herkunft/Verläufe, also kein Metadatenurteil. Das separate Feld normereignisse wird ausdrücklich entfernt; verbleibende eigene Standfelder bleiben erhalten, keine allgemeine JSON-Sanitisierung behauptet. fristZeitstand:206–210 passt nur den bestehenden Zeitstand der Sicht an, ohne hier ins Repo zu schreiben. Fehlerroutine/zentraler Sender unverändert. Nur Codebindung der eigenen Antwort, keine allgemeine Quellrechts-/Widerrufsparität, Fristen-Vollständigkeits-, Regelmetadaten-, Zeit-/DST-, PG- oder Hostabnahme; U4 offen. Keine echte Sicht-, Quellen-, Konto-, Rechte-, Uhr-, API- oder Datenbankprobe ausgeführt.",
  },
  "POST /api/me/klara/fristen/:id/aktion": {
    urteil: "KEIN_KO_INHALT",
    grund:
      "Fristaktionsantwort ohne Quellinhalt: klara-fristen-routes.ts:80–98 verlangt requireUser, ruft aendere(user,id,body) und projiziert die Erfolgsantwort ausschließlich auf id, fassung und stand; Audit verwendet dieselben Metadaten. aendere (klara-fristen-dienst.ts:258–292) lädt den eigenen Bestand über repo.hole(user.id), findet die Frist darin, verlangt aktuelle Quellenlesbarkeit und passende Fristfassung und lässt nur verwerfen/korrigieren/erledigen zu. Die Helfer in klara-fristen.ts:466–510/196–233 erhalten die Kennung und erzeugen die bestehenden Zustandswerte; das ganze Fristobjekt einschließlich Herkunft, Wortlaut, Datum und Verlauf wird von der Route nicht ausgegeben. Vor Speicherung werden die gebundenen Herkunftsquellen erneut gelesen und deren bestehende Schreibbedingungen an das eigene Repo weitergereicht. InMemory/Pg klara-fristen-ablage.ts bindet den Bestand an kontoId und Vorfassung. Fehlerroutine:7–14/zentraler Sender unverändert; keine pauschale Fehlersystem- oder Geheimhaltungszusage. Nur Codebindung dieser Metadatenantwort, keine Fristaktions-, Quellen-/Schreib-/CAS-/Transaktions-, Zeit-/DST-, PG- oder Hostabnahme; U4 bleibt offen. Keine echte Fristaktion, Quellenlesung, Schreibung, Audit-, Konto-, API- oder Datenbankprobe ausgeführt.",
  },
  "POST /api/me/klara/erinnerungen/:id/uebergabe": {
    urteil: "EIGENER_BESTAND",
    grund:
      "Eigene Erinnerung nach bewusster Übergabe: klara-erinnerung-routes.ts:368–394 bindet requireUser/user.id an uebergib und sendet nur sicht(eintrag), nicht das gefundene Personenobjekt. uebergib (klara-erinnerung.ts:2897–2942) lädt über mitFassung zuerst den eigenen beim Lesen quellschutzgeprüften Eintrag mit gesehener Fassung. an:null löscht nur dessen Zuständigkeit; der neue Übergabezweig verlangt Aktion erinnern, löst die angegebene normalisierte Adresse über den vorhandenen Personenport auf und prüft kontoHeuteAktiv:2706–2714 sowie nicht eigenes Konto. Ein vorhandener Quellschutz muss den Empfänger zulassen; unbekannt, nicht zugelassen und gesperrte Quelle erhalten denselben festen Empfängerfehler. schreibe(...,false) erhält Kennung/Eigentümer/Inhalte und nutzt Eigentums-/Vorfassungsprüfung; geändert wird zustaendig. Audit trägt nur Zielkennung, Empfängerkennung/null und Fassung. Erfolgsantwort bleibt eigene Sicht mit Inhalten, Routine, bis 50 Läufen derselben ID und Name des gespeicherten Übergabeziels; keine freie Personenliste. Keine pauschale Quellprüfung historischer Ergebnisse oder nach Schreiben behauptet, U4 offen. Nur Codebindung, keine Übergabe-, Kontenzugangs-/Ablaufvalidierungs-, Audit-, Zeit-/DST-, CAS-/Transaktions-, PG- oder Hostabnahme. Keine echte Übergabe, Personensuche, Schreibung, Rechte-, Uhr-, API- oder Datenbankprobe ausgeführt.",
  },
  "POST /api/me/klara/erinnerungen/:id/vorkommen/:termin": {
    urteil: "EIGENER_BESTAND",
    grund:
      "Eigene Erinnerung nach Einzelterminänderung: klara-erinnerung-routes.ts:492–512 bindet requireUser/user.id an dienst.vorkommen, protokolliert eigene Eintragsmetadaten und antwortet mit sicht(eintrag). vorkommen (klara-erinnerung.ts:3577–3618) lässt vier feste Aktionen zu und lädt zuerst über mitFassung:3401–3412 den eigenen beim Lesen quellschutzgeprüften Ausgangseintrag mit gesehener Fassung. offenesVorkommen:3540–3559 sucht den Termin aus dessen Plan (findeVorkommen:509–524, aufgeloest:446–460), liest nur die so bestimmte Lauf-ID und verweigert vergangene/bearbeitete Termine. nichtInFolgeserie:3565–3574 benutzt die gebundene Erinnerungs-ID nur für die bestehende Folgeseriensperre mit festem Konflikttext. Geändert wird ausschließlich der eigene Ausnahmeeintrag; schreibe:3376–3399 erhält Kennung/Eigentümer/Bezug/Routine und nutzt die bestehende Eigentums-/Vorfassungsprüfung. Die Antwort bleibt die eigene Sicht mit Inhalten, Routine, bis 50 Läufen derselben ID und gespeichertem Empfängernamen. Keine neue Quellprüfung nach dem Schreiben oder jedes historischen Ergebnisses behauptet; U4 offen. Nur Codezuordnung der Antwort, keine Terminaktions-, Plan-/Zeit-/DST-, CAS-/Transaktions-, Scheduler-, PG- oder Hostabnahme. Keine echte Terminaktion, Schreibung, Audit-, Lauf-, Konto-, Uhr-, API-, Datenbank- oder Hostprobe ausgeführt.",
  },
  "GET /api/me/klara/erinnerungen": {
    urteil: "EIGENER_BESTAND",
    grund:
      "Eigene und bewusst übernommene Erinnerungsübersicht: klara-erinnerung-routes.ts:179–203 bindet beide Listen an requireUser/user.id. dienst.liste und uebernommene (klara-erinnerung.ts:2796–2818) lesen nach kontoId bzw. gespeicherter zustaendig.kontoId und filtern jeden Ausgangseintrag mit sichtbare/lesbar und dem vorhandenen Quellschutz. InMemory:1011–1018/1134–1141 und PG:1686–1693/1838–1846 tragen die beiden Kontobindungen. Eigene Einträge gehen über sicht in erinnerungSicht mit Inhalten, Routine und bis 50 Läufen derselben Eintrags-ID; Namen stammen nur vom gespeicherten Übergabeziel. Übernommene gehen in uebernommeneSicht:129–147 mit ID, Titel, Zone, Plan, Status, abgeleiteter Lage/Anzeige und Übergabezeit/Name des gespeicherten Eigentümers; ohne Notiz-, Bezug-, Objektbezug-, Routine- oder Laufergebnisfelder. lageVon gibt Zustandswerte aus, anzeigeVon Plan-/Zeitangaben. Keine frische Einzelquellprüfung historischer Ergebnisse oder allgemeine Schutzparität kopierter Inhalte behauptet, U4 offen. Nur Codebindung der Übersicht, keine Vollständigkeits-, Listenlimit-, Zeit-/DST-, Scheduler-, PG- oder Hostabnahme. Keine echte Listen-, Lauf-, Namen-, Konto-, Quellrechts-, Uhr-, API-, Datenbank- oder Hostprobe ausgeführt.",
  },
  "PUT /api/me/klara/erinnerungen/:id": {
    urteil: "EIGENER_BESTAND",
    grund:
      "Eigene Erinnerungsänderungsantwort: klara-erinnerung-routes.ts:346–365 verlangt requireUser, ruft aendere(user.id, id, rumpf(body)), protokolliert geaendert und antwortet mit sicht(eintrag). aendere (klara-erinnerung.ts:3415–3455) bindet über mitFassung:3401–3412 zuerst den eigenen, beim Lesen quellschutzgeprüften Ausgangseintrag und die gesehene Fassung. Es übernimmt nur die aufgeführten eigenen Titel-/Notiz-/Plan-/Zonen-/Regel-/Ausnahmefelder; id, kontoId, Bezug und Routine bleiben im vorhandenen Schreiber:3376–3399 erhalten. ersetze filtert Eigentümer und Vorfassung (InMemory:1036–1043, PG:1724–1743). Die Antwort ist die eigene Sicht: Inhalte, Routine, bis 50 Läufe derselben gebundenen Erinnerungs-ID und gegebenenfalls der Name des gespeicherten Übergabeziels. Kein Metadatenurteil und keine neue Quellprüfung jedes historischen Laufergebnisses oder nach dem Schreiben behauptet; U4 offen. Nur Antwortzuordnung aus dem Code, keine Änderungs-, Plan-/Ausnahme-, Zeit-/DST-, CAS-/Transaktions-, Scheduler- oder Hostabnahme. Keine Änderung, Schreibung, Audit-, Konto-, Quellrechts-, API-, Datenbank- oder Hostprobe ausgeführt.",
  },
  "POST /api/me/klara/erinnerungen/:id/uebergabe/zurueckgeben": {
    urteil: "KEIN_KO_INHALT",
    grund:
      "Rückgabebestätigung ohne Wissensinhalt: klara-erinnerung-routes.ts:396–416 verlangt requireUser und ruft gibZurueck(user.id, params.id). Der Dienst (klara-erinnerung.ts:2945–2951) lädt holeSystem(id), verlangt die gespeicherte zustaendig.kontoId des anfragenden Kontos, sonst feste 404, und schreibt nur zustaendig:null über schreibe(..., false). Dieser erhält die Eigentümerkennung und nutzt ersetze mit Eigentums- und Fassungsprüfung; dies ist keine Transaktions- oder Rückgabeabnahme. Die Route protokolliert nur Kennung und zurueckgegeben:true und antwortet 200 mit der festen Bestätigung {zurueckgegeben:true}; keine sicht, Inhalte, Titel, Namen oder Laufergebnisse. Domänenfehler und zentraler Sender bleiben unverändert. Keine zusätzliche Quellschutzprüfung, gesehene Clientfassung oder allgemeine Schutzparität behauptet; U4 offen. Nur Code gelesen, keine Rückgabe, Schreibung, Audit-, API-, Datenbank- oder Hostprobe ausgeführt.",
  },
  "POST /api/me/klara/erinnerungen/:id/status": {
    urteil: "EIGENER_BESTAND",
    grund:
      "Eigene Erinnerungsstatusantwort: klara-erinnerung-routes.ts471-490 bindet requireUser/user.id an dienst.status3458-3512. Sechs erlaubte Aktionen werden geprüft; mitFassung3401-3412 lädt über eintrag den eigenen kontoId-/quellschutzgebundenen Eintrag und prüft die gesehene Fassung. Statusübergang/Zukunft werden geprüft; schreibe3376-3399 erhält id/kontoId und schreibt Status/Fassung/Steuerstand über denselben Eigentums-/Fassungspfad. beenden bearbeitet nur Läufe der vorher gebundenen Erinnerungs-ID (höchstens500). Route protokolliert über geaendert170-176 und sendet sicht162-168 mit eigener Erinnerung/Inhalten/Routine/bis50 Laufergebnissen, optional gespeichertem Empfängernamen; kein Metadatenurteil. Vorhandener Quellschutz/build-app-Bindung und Fachfehler/zentralerSender unverändert. Nur heutige eigene Antwort-/Quellbindung, keine pauschale Quellprüfung historischer Laufergebnisse oder allgemeine Schutzparität kopierter Inhalte(U4 offen), keine neuePolicy/Status-/Abbruch-/Scheduler-/Zeit-/DST-/PG-/CAS-/Transaktionsabnahme. Keine Statusaktion/Schreibung/Laufänderung/Audit/Uhr/Quellrecht/Anzeige/API/DB/SDK/Host tatsächlich ausgeführt.",
  },
  "GET /api/me/klara/erinnerungen/:id": {
    urteil: "EIGENER_BESTAND",
    grund:
      "Eigene Erinnerungseinzelansicht: klara-erinnerung-routes.ts329-344 bindet requireUser/user.id an dienst.eintrag2788-2794. Repo.hole bindet id+kontoId (InMemory993-996, PG1662-1668); lesbar2803-2805 verlangt den vorhandenen Quellschutz, sonst fester404. build-app4380-4400/6413-6423 injiziert KlaraErinnerungQuellen.pruefe. Erst der gelesene eigene Eintrag geht an sicht162-168: höchstens50 Läufe für dessen erinnerung.id, Anzeige/Lage aus eigenem Plan/Steuerstand/Läufen, optional Name nur des gespeicherten Übergabeziels. erinnerungSicht85-123/laufSicht73-83 projizieren eigene Inhalte/Bezug/Routine/Ergebnisse, ohne Kontokennung; kein Metadatenurteil. Fachfehler/zentralerSender unverändert. Nur heutige eigene Antwort-/Quellbindung, keine allgemeine Quellrechts-/Vertraulichkeits-/Widerrufsparität kopierter Inhalte oder historischer Laufergebnisse(U4 offen), keine neuePolicy/Scheduler-/Zeit-/DST-/PG-/CAS-/Transaktionsabnahme. Keine Erinnerung, Läufe, Namen, Quellschutz, Anzeige/Zeitfunktion, API/DB/SDK/Host oder Scheduler tatsächlich aufgerufen.",
  },
  "POST /api/me/klara/besprechungen/import": {
    urteil: "EIGENER_BESTAND",
    grund:
      "Eigener Besprechungsimport: klara-besprechung-routes.ts13-25 bindet requireUser/u.id an importiere110-309. Bestätigter Import/Titel/Datum/Zone/Text/VTT bzw. Audio-ID werden geprüft; Audio verlangt ownergleichKonto/purposeklara_audio/audio-MIME. Wiederholung sucht nur im eigenen geschützten Notizbestand; vorherigeNotiz läuft über eigenes hole und muss zur meetingId passen. Text/VTT/Audio- oder segmentierter Start werden über speichere320-374 und KlaraNotizDienst.lege desselben geschützten Konto-Ports als eigene neue/wiederholte Notiz mit Herkunft abgelegt. Antwort enthält eigene Notiz, Wiederholungs-/Verarbeitungsangaben, eigene Segmentergebnisse und festen Fristenhinweis; Wiederholungszweig nutzt eigene sicht. WAV/VTT-Helfer nur statisch gelesen, Fachfehler/zentralerSender unverändert. Kein reines Metadatenurteil und keine allgemeine Objekt-/Quellrechtsparität(U4 offen), atomare Metadaten/Bytes-, Import-/Parser-/ASR-/Modell-/Egress-/PG-/Transaktions- oder Qualitätsabnahme; keine neuePolicy. Kein Import, Audio/Objekt/Metadaten-/Decoder-/WAV-/VTT-/Hash-/Analyse-/Notizschreib-/HTTP-/DB-/SDK-/Hostaufruf ausgeführt.",
  },
  "POST /api/me/klara/besprechungen/:id/teilschritt": {
    urteil: "EIGENER_BESTAND",
    grund:
      "Eigener Besprechungs-Teilstand: klara-besprechung-routes.ts27-53 bindet requireUser/u.id an teilschritt605-747. teilQuelle571-588 lädt die eigene quellgeschützte Notiz, verlangt fortsetzbare Originalaudioquelle95-98 und prüft Objektowner/purposeklara_audio sowie gespeicherten Quellabdruck; teilSpeichern589-603 ersetzt denselben eigenen Notizstand über den geschützten Port und liest ihn wieder. Aktion/Fassung/Lauf-/Pausen-/Abbruchzustand werden geprüft; der Analysezweig verarbeitet nur den nächsten Abschnitt derselben Audio-ID und prüft Quelle/Fassung vor und nach der Analyse. Alle Rückgabepfade gehen über sicht389-397: eigene Notiz samt Transkript, deterministischen Ergebnissen, Verarbeitungsstand und festem Fristenhinweis; kein reines Metadatenurteil. Fehlergrund des Analysezweigs wird fest auf anbieterfehler/keine_ki abgebildet, zentralerSender unverändert. Nur heutige eigene Antwort-/Quellbindung klassifiziert, keine ASR-/Modell-/Egress-/Abbruch-/CAS-/PG-/Transaktions- oder allgemeine Schutzparitätsabnahme(U4 offen), keine neuePolicy. Keine Teilquelle, Analyse, Aktion, Notizschreibung, Hash-/Decoder-/Quellrechts-/Audio-/HTTP-/DB-/SDK-/Hostfunktion ausgeführt.",
  },
  "GET /api/me/klara/besprechungen/:id/audio": {
    urteil: "EIGENER_BESTAND",
    grund:
      "Eigener Besprechungston: klara-besprechung-routes.ts54-79 bindet requireUser/u.id an hole376-388 und damit die eigene quellgeschützte Besprechungsnotiz. build-app6278-6286 injiziert denselben geschützten Notiz-Port; dessen Callback2113-2145 verlangt bei audioId vorhandene Objektmetadaten mit lifecycle.owner gleich kontoId und purpose klara_audio. Nur die Audio-ID dieser Notiz wird an ObjectStore.read gegeben; read/metadata führen über denselben findById-Port, InMemory/PG nach dieser ID. Route prüft vorhandenes Objekt/Data-URL und audio-MIME, liefert dekodierte gespeicherte Bytes mit no-store/private/nosniff; Fachfehler feste404, zentralerSender unverändert. Kein zentraler KO-Sichtfilter am Audio-Port und keine neuePolicy; heutige Notiz-/Quellschutzbindung klassifiziert, keine allgemeine Schutzparität kopierter Inhalte(U4 offen), atomare Metadaten/Byte-Parität oder Audio-/ASR-/Modell-/PG-/Hostabnahme. Kein Audio/Objekt/Metadatenleser/Decoder/Quellrecht/Hash/HTTP/DB/SDK/Host tatsächlich ausgeführt.",
  },
  "POST /api/me/klara/besprechungen/:id/uebernehmen": {
    urteil: "KEIN_KO_INHALT",
    grund:
      "Übernahmeantwort nur mit Metadaten: klara-besprechung-routes.ts27-53 bindet requireUser/u.id an uebernehmen427-516. Eigene quellgeschützte Besprechungsnotiz, Vollständigkeit, bewusste Auswahl/aktuelle Fassung und Ergebnis-IDs werden geprüft; Aufgaben verlangen eigeneAufgaben. Eigene Aufgaben werden kontoId-gebunden wiederverwendet oder über KlaraAufgabeDienst.lege aus derselben geschützten Notiz angelegt; Abweichung erhält den alten Inhalt. Eigene Übergabenotiz wird über denselben geschützten KlaraNotizDienst.lege-Port neu oder wiederholt gespeichert. Antwort509-515 enthält nur notizId, Aufgaben-IDs/wiederholt/abweichung, privat und feste gemeinsam/fristenNormen-Texte, keinen KO-/Transkript-/Segment-/Aufgabenwortlaut. Fachfehler/zentralerSender unverändert. Nur Antwortklassifizierung; keine Schreib-/Aufgaben-/Fristen-/ASR-/Modell-/PG-/Transaktionsabnahme oder allgemeine Schutzparität kopierter Inhalte(U4 offen), keine neuePolicy. Keine Übernahme/Notiz/Aufgabe ausgeführt, kein Produkt-/Hash-/Quellrechts-/Audio-/Modell-/HTTP-/DB-/SDK-/Hostaufruf.",
  },
  "POST /api/me/klara/besprechungen/:id/fristquelle": {
    urteil: "KEIN_KO_INHALT",
    grund:
      "Fristquellenantwort nur mit Metadaten: klara-besprechung-routes.ts27-53 bindet requireUser/u.id an fristquelle519-563. Eigene quellgeschützte Besprechungsnotiz wird geladen; Vollständigkeit/bewussteAuswahl/Fassung/eigeneOriginalsegmente/Unsicherheit/Überlappung werden geprüft. Aus gewählten eigenen Passagen entsteht über denselben geschützten KlaraNotizDienst.lege-Port eine neue oder wiederholte eigene Quellnotiz mit Herkunft; nur deren notizId/fassung/wiederholt werden zurückgegeben(562). Kein KO-, Transkript- oder Segmentwortlaut in dieser Erfolgsausgabe; direkte Fachfehler feste400/409, zentralerSender unverändert. Nur Antwortklassifizierung, nicht Abnahme von Schreiben/Fristenauswertung/ASR/Modellqualität/PG-/Transaktionsparität oder allgemeiner Schutzparität kopierter Inhalte(U4 offen); keine neuePolicy. Keine echte Fristquelle/Notiz/Frist/Erinnerung angelegt, kein Leser/Hash/Quellrechts-/Audio-/ASR-/Modell-/HTTP-/DB-/SDK-/Hostaufruf.",
  },
  "POST /api/me/klara/besprechungen/:id/korrektur": {
    urteil: "EIGENER_BESTAND",
    grund:
      "Eigene Besprechungskorrekturantwort: klara-besprechung-routes.ts27-53 bindet requireUser/u.id an korrektur398-426. hole376-388 lädt die kontoId-gebundene, quellgeschützte Besprechungsnotiz; Vollständigkeit/Fassung/eigeneSegmentkennung/Text werden geprüft. GleicherText liefert sicht389-397, sonst steigt transkriptFassung um1 und nur gewählter eigener Segmenttext/Unsicherheitsmarker ändern sich. speichere320-374/transkriptText310-319 erzeugt daraus eigene Notizherkunft mit vorherigeNotiz; KlaraNotizDienst.lege513-641 liefert eine neue oder wiederholte eigene Notiz über denselben geschützten Repo-Port. Antwort enthält eigene Notiz/Wiederholungsflag/gespeichertenVerarbeitungsstand/deterministischeSegmentergebnisse/Fristenhinweis, keine Bestandsaggregation. build-app2113-2145/6278-6286 und QuellgeschuetzteKlaraNotizen binden kontoId sowie vorhandene Herkunfts-/Audio-/KO-Rechteprüfung. Nur Eigentumsraum-Leseurteil, U4/allgemeine Schutzparität kopierter Inhalte offen; keine Schemahärtungs-/Transaktions-/PG-/ASR-/Modellqualitätszusage/neuePolicy. Keine echte Korrektur/Notizschreibung/Hash-/Quellrechts-/Audio-/ASR-/Modell-/HTTP-/DB-/SDK-/Hostprobe.",
  },
  "POST /api/me/klara/besprechungen/:id/lesen": {
    urteil: "EIGENER_BESTAND",
    grund:
      "Eigene Besprechungssicht: klara-besprechung-routes.ts27-53 bindet requireUser/u.id an sicht389-397; hole376-388 liest den Notiz-Port kontoId-gebunden und verlangt Besprechungsherkunft. Antwort enthält diese eigene Notiz, deterministische Segmentergebnisse42-85, gespeicherten Verarbeitungsstand und festen Fristenhinweis, keine Bestandsaggregation. build-app.ts6278-6286 verdrahtet services.klaraNotizen aus2113-2145: QuellgeschuetzteKlaraNotizen.hole/lesbar ruft bei gebundener Herkunft den erlauben-Callback; dieser prüft zugelassenes Konto, Antwortquellen, gegebenenfalls Quellnotiz/Audioeigentum+Zweck und referenzierte KOs mit darfSehen. Basis InMemory149-152/PG245-251 in klara-notiz.ts filtert kontoId; notizIstQuellengebunden77-83 erfasst wissensHerkunft. Nur Eigentumsraum-Leseurteil mit vorhandener Quellschutzbindung, keine pauschale Quellrechts-/Vertraulichkeits-/Widerrufsparität kopierter Inhalte (U4), Rohdaten-/Schemahärtungs- oder PG-/ASR-/Modellqualitätszusage/neuePolicy. Keine echte Besprechungssicht/Repo-/Quellrechts-/Audio-/ASR-/Modell-/HTTP-/DB-/SDK-/Hostprobe.",
  },
  "POST /api/me/vormachen/routinen/:id/firmenuebergabe": {
    urteil: "EIGENER_BESTAND",
    grund:
      "Firmenübergabeantwort der eigenen Routine: vormachen-routes.ts419-457 verlangt ko.create und liest dienst.routine(user.id,id), kontoId-gebunden1343-1349/Repo423-426,504-509. Bereits vermerkte Übergabe liefert200 routineSicht(r)/neu:false. Sonst gehen eigener Titel/Zweck/HTML-escaped Schrittbeschreibungen als vertraulicher Entwurf mit author user.id an den gebundenen Draft-Port62-66; nur dessen id wird in vermerkeFirmenuebergabe1713-1718 am eigenen Datensatz ergänzt. Nach CAS und Audit enthält201 routineSicht(neu)/neu:true, also eigene Routine samt Entwurfskennung/Zeit, keine Entwurfsinhalte nachgelesen. Nur Eigentumsraum-Leseurteil; U4/Quellrechts-,Vertraulichkeits-,Widerrufsparität kopierter Inhalte offen, keine pauschale Rohdaten-/Geheimhaltungs-/Schemahärtungs-,Idempotenz-/Transaktions-/PG-/CAS-Paritätszusage/neuePolicy oder Abnahme des gesamten Draftweges. Keine echte Firmenübergabe/Entwurfserzeugung/Marker-/CAS-Schreibung/Audit/HTTP/DB/SDK/Host-Ausführung.",
  },
  "POST /api/me/vormachen/routinen/:id/schritte/:schrittId/freigabe": {
    urteil: "EIGENER_BESTAND",
    grund:
      "Schrittfreigabeantwort der eigenen Routine: vormachen-routes.ts385-417 bindet requireUser/user.id an gibSchrittFrei1368-1428. routine1343-1349 liest kontoId-gebunden über RoutinenRepo (InMemory423-426/PG504-509) und verweigert fehlende/Beschaffungsroutine; Schritt wird nur in dieser Routine gesucht. Ohne Außenwirkung enthält200 das Ergebnis-zur-Prüfung samt eigenem Schritt. Andernfalls gibt409 zunächst eigene Ausführungskennungs-/Routine-/Schritt-/Fassungs-/Fristmetadaten aus; bestätigterZweig prüft Konto/Routine/Schritt/Fassung/Frist, verbraucht Kennung und liefert200 mit eigenem Schritt/Ausführungskennung. Ablaufbereinigung1351-1357 kann abgelaufene Einträge der dienstweiten Map entfernen; keine Nebenwirkungsfreiheit behauptet. Nur Eigentumsraum-Leseurteil, U4/Quellrechts-,Vertraulichkeits-,Widerrufsparität kopierter Schrittinhalte offen; keine pauschale Rohdaten-/Geheimhaltungs-/Schemahärtungs-/CAS-/PG-Paritätszusage/neuePolicy. Keine echte Freigabe, Bestätigung, Kennungsanlage/-verbrauch, Bereinigung, Außenaktion, Audit, HTTP/DB/Host/SDK-Ausführung.",
  },
  "POST /api/me/vormachen/:id/bestaetigung": {
    urteil: "EIGENER_BESTAND",
    grund:
      "Bestätigungsantwort der eigenen Lernsitzung: vormachen-routes.ts322-343 bindet requireUser/user.id an bestaetige1196-1261 und gibt201 routineSicht125-146 aus. bestaetige lädt die kontoId-gefilterte offene Sitzung, baut deren Vorschau1064-1092, prüft Stand/nichtleereSchritte/eigeneRoutineanzahl/Titel und erzeugt daraus eine neue kontoId-gebundene Routine mit eigenen Beschreibungen/Herkunft und optionalen Ableitungsteilen; nach erfolgreichem schreibeRoutine1571-1578 wird die eigene Sitzung entfernt. Antwort enthält diese Routine, keine bloße inhaltsfreie Bestätigung. Nur Eigentumsraum-Leseurteil; gespeicherte Schritte/Parameter/Korrekturquellen bzw. Quellbezüge bleiben unter U4, keine pauschale Rohdaten-/Geheimhaltungs-/Schemahärtungs- oder Quellrechts-/Vertraulichkeits-/Widerrufsparitätszusage und keine neuePolicy. CAS-/PG-Code nur gelesen, keine Laufparität. Keine Routine/Sitzung bestätigt/geschrieben/entfernt oder Vorschau/Ableitung/Hash/Fristen/Audit/HTTP/DB/SDK/Host ausgeführt.",
  },
  "POST /api/me/vormachen": {
    urteil: "EIGENER_BESTAND",
    grund:
      "Startantwort der eigenen Lernsitzung: vormachen-routes.ts183-227 bindet requireUser/user.id an starte805-878. Der Dienst prüft Host/Vorgänge/Zweck/Abbruchregel, berücksichtigt eigene Fristen/offene Sitzungen und legt den neuen Datensatz mit kontoId sowie leeren Beobachtungen/Korrekturen/Zielen an. Antwort201 projiziert sitzungSicht110-123/lernnotiz1047-1062: eigene Startangaben, Status/Zähler/Fristen und leere Lernschritte. Optionaler Auftrag wird nur aus eigener Eingabe/Herkunft abgeleitet (assistenz-lernen-lernauftrag.ts ganz, hostDerAnfrage255-273);422-Klärung enthält art/frage/optionen, die Frage kann den selbst genannten Anwendungsnamen zitieren. Nur Eigentumsraum-Leseurteil, keine inhaltsfreie Bestätigung oder pauschale Rohdaten-/Geheimhaltungs-/Schemahärtungszusage; U4/Quellrechtsparität kopierter Inhalte offen. Keine Sitzung/Fristen/Audit/Beobachtung/Host tatsächlich gestartet oder Parser/HTTP/DB/SDK ausgeführt; Produktsoll unverändert.",
  },
  "GET /api/me/vormachen": {
    urteil: "EIGENER_BESTAND",
    grund:
      "Eigene Lernsitzungen/Routinen: vormachen-routes.ts149-181 bindet requireUser/user.id an uebersicht797-803; LernsitzungAblage357-360 und InMemoryRoutinenRepo418-421 filtern kontoId, PgRoutinenRepo494-502 bindet konto_id=$1 (nur Quellbefund, keine PG-Probe). Antwort no-store mit sitzungSicht110-123/lernnotiz1047-1062 sowie routineSicht125-146 einschließlich gespeicherter Schritte/Herkunft/Ableitung/Versionen/Übergabebezug, plus festen Katalogwerten und Sichtbar-Boolean. Nur Eigentumsraum-Leseurteil; U4/Quellrechts-,Vertraulichkeits-,Widerrufsparität kopierter Inhalte offen, keine pauschale Rohdaten-/Geheimhaltungs-/Schemahärtungszusage. uebersicht wendet Fristen an; optionales anzeige meldet Sichtbarkeit konto/host/client-gebunden745-752: daher kein nebenwirkungsfreier GET behauptet. Kein echter Übersichts-/Projektor-/Sichtbarkeits-/Frist-/Auth-/HTTP-/DB-/Hostaufruf, keine neue Policy.",
  },
  "PUT /api/me/vormachen/:id/korrektur": {
    urteil: "EIGENER_BESTAND",
    grund:
      "Korrigierte Vorschau aus eigener Lernsitzung: vormachen-routes.ts305-321 bindet requireUser/user.id an korrigiere und sendet vorschau. korrigiere(vormachen.ts1099-1132) lädt die eigene offeneSitzung, ändert nur deren Schrittbeschreibung/Entferntmarke und liefert baueVorschau; der Ableitungszweig1139-1162 ändert nur ableitungsAenderungen desselben Datensatzes und liefert denselben Projektor1064-1092. ausSatzOderWahl1169-1189 nutzt einen Schritt dieser eigenen Ableitung; Klärungsfehler400/422 geben grund/nr/optionen aus der eigenen Eingabe mit festen Texten zurück (deuteKorrektur, assistenz-lernen-korrektur.ts92-129). Vorschau enthält eigene Beschreibungen/Stand/Zähler und optionale Ableitung samt gespeicherten Quellkennungen/Fassungen aus derselben Sitzung. Nur Eigentumsraum-Leseurteil; keine neue Policy, kein zentraler KO-Sichtfilter oder allgemeine Quellrechts-/Vertraulichkeits-/Widerrufsparität kopierter Inhalte (U4 offen). Echte Korrektur-/Ableitungs-/Hash-/Frist-/Auth-/HTTP-/DB-/Hostwege werden nicht ausgeführt; keine pauschale Rohdaten-/Geheimhaltungs-/Schemahärtungszusage.",
  },
  "GET /api/me/vormachen/:id/vorschau": {
    urteil: "EIGENER_BESTAND",
    grund:
      "Vorschau aus eigener Lernsitzung: vormachen-routes.ts289-303 verlangt requireUser und ruft vorschau(user.id,id), Antwort no-store mit vorschau. vorschau(vormachen.ts1094-1096) nutzt offeneSitzung789-795/eigeneSitzung780-786 und kontoId-gefilterte Ablage362-374. baueVorschau1064-1092 verwendet nur diesen Datensatz: Zweck/Host/Schrittbeschreibungen aus lernnotiz1047-1062, Zähler/Standhash und optionale Ableitung. leiteAb(assistenz-lernen-vorfuehrungen.ts225-285) bindet dieselbe Sitzung/KontoId und ihre Beobachtungen/Korrekturen; vorfuehrungenAus180-198 und quellenAbschnitt291-308 nutzen nur deren gespeicherte Beobachtungen, optional einschließlich KO-Kennungen/Fassungen. Eigene Inhalte und gespeicherte Bezüge, keine inhaltsfreie Bestätigung und kein zentraler KO-Sichtfilter. U4/Quellrechts-/Vertraulichkeits-/Widerrufsparität kopierter Inhalte bleibt offen. Nur Code-Leseurteil, keine tatsächliche Vorschau-/Ableitungs-/Hash-/Frist-/Auth-/HTTP-/DB-/Hostprobe oder neue Tenant-/Modell-/Providerannahme.",
  },
  "PUT /api/me/vormachen/:id/zustand": {
    urteil: "EIGENER_BESTAND",
    grund:
      "Eigene Lernsitzung samt Lernnotiz: vormachen-routes.ts267-287 bindet requireUser/user.id an setzeZustand und sendet sitzungSicht110-123. setzeZustand(vormachen.ts1037-1045) akzeptiert lernt/pausiert, nutzt offeneSitzung789-795/eigeneSitzung780-786 mit kontoId-gefilterter Ablage362-374 und aktualisiert genau diesen Datensatz. Antwort enthält eigene Kennung/Host/Vorgänge/Zweck/Abbruchregel/Zustand/Zähler/Fristen sowie lernnotiz1047-1062 mit Beschreibungen und Korrekturmarken; daher eigener Bestand, nicht bloß inhaltsfreie Bestätigung. Rohwerte/Rohfelder/Zielobjekte werden vom gelesenen Projektor nicht zurückgesendet. Feste400/404/409 und zentrale Fehlerbehandlung unverändert. Nur Eigentumsraum-Leseurteil des heutigen Codes; keine allgemeine Quellrechts-/Vertraulichkeits-/Widerrufsparität kopierter Inhalte (U4 bleibt offen), keine tatsächliche Zustands-, Mitschreib-, Frist-, Audit-, Auth-, HTTP-, DB- oder Hostprobe.",
  },
  "POST /api/me/vormachen/:id/beobachtungen": {
    urteil: "KEIN_KO_INHALT",
    grund:
      "Nur Annahmenummer statt Wissensobjektinhalt: vormachen-routes.ts249-265 bindet requireUser/user.id und übergibt Beobachtung plus abgeleiteten Clientschlüssel an beobachte; Antwort201 sendet ausschließlich nr. beobachte(vormachen.ts981-997) nutzt die eigene offeneSitzung und lehnt serverseitige Vorgänge mit festem422 ab; nimmAn890-960 prüft Zustand/Host/Sichtbarkeit/Vorgang/Eingabe/Limit und liefert ausschließlich beobachtungen.length+1. Beobachtung, Beschreibung, Rohwert, Felder, Ziele und Clientschlüssel werden nicht zurückgesendet. Sämtliche direkten VormachenFehler sind feste400/404/409/422 ohne Zusatzdetails; zentrale Fehlerbehandlung unverändert. Dienst kann Fristen/Zähler und eigene Beobachtungen ändern; nur Antwort-Code-Leseurteil, keine tatsächliche Mitschreib-/Annahme-/Token-/Auth-/Host-/Audit-/HTTP-/DB-Probe und keine allgemeine Datenschutz-, Geheimhaltungs-, Sichtbarkeits- oder Rechtewiderrufsgarantie.",
  },
  "DELETE /api/me/vormachen": {
    urteil: "KEIN_KO_INHALT",
    grund:
      "Eigene Löschzähler statt Wissensobjektinhalt: vormachen-routes.ts230-247 bindet requireUser/user.id an privatLoeschen, schreibt dessen Ergebnis als Auditpayload und sendet nur geloescht mit sitzungen/routinen. privatLoeschen(vormachen.ts1725-1738) vermerkt optional zuerst eine Löschmarkierung, entfernt eigene Lernsitzungen und Ausführungsmetadaten und liefert nur zwei Zahlen. Ablage.entferneAlle376-384 sowie RoutinenRepo405/InMemory443-452/PG535-539 liefern Zähler (kontoId-Filter, PG nur rowCount); keine Notiz-, Rohwert-, Ziel-, Routine- oder KO-Inhalte werden zurückgesendet. Route/Dienst sind echte Schreib-/Lösch-/Auditwege, hier ausschließlich gelesen. Fehlerhelfer unverändert; keine tatsächliche Löschmarkierungs-/Lösch-/Audit-/HTTP-/PG-/DB-/Hostprobe, keine Lauf- oder PG-Paritätszusage und keine allgemeine Lösch-, Datenschutz- oder Rechtewiderrufsgarantie.",
  },
  "POST /api/me/vormachen/:id/abbruch": {
    urteil: "KEIN_KO_INHALT",
    grund:
      "Abbruchmetadaten statt Wissensobjektinhalt: vormachen-routes.ts345-365 bindet requireUser/user.id an brecheAb und sendet nur dessen AbbruchErgebnis; derselbe dreifeldrige Wert geht in den Auditnachweis. brecheAb(vormachen.ts1333-1335) nutzt offeneSitzung789-795/eigeneSitzung780-786 mit kontogebundener Ablage362-374. Nichtgefunden404 und bereits abgebrochen409 sind feste VormachenFehler ohne Zusatzdetails. abbrechenNachRegel1313-1331 liefert in beiden Zweigen nur regel, rohdatenEntfernt als Anzahl und notizBehalten als Boolean (Typ665-670); keine Beobachtungen, Rohwerte, Felder, Notizinhalte oder Ziele werden zurückgesendet. Der Dienst kann Fristen anwenden und Sitzung/Notiz entfernen oder ändern; nur Code-Leseurteil der Antwort, keine tatsächliche Abbruch-/Lösch-/Frist-/Audit-/HTTP-/DB-/Hostprobe und keine allgemeine Lösch-, Datenschutz-, Rechtewiderrufs- oder Korrupte-Daten-Validierungszusage.",
  },
  "DELETE /api/me/vormachen/:id": {
    urteil: "KEIN_KO_INHALT",
    grund:
      "Feste Löschbestätigung statt Wissensobjektinhalt: vormachen-routes.ts367-383 bindet über requireUser user.id an dienst.verwerfeNotiz(user.id,id), schreibt einen Auditnachweis nur mit Akteur/Aktion/Zielkennung und sendet literal200 {geloescht:1}. verwerfeNotiz(vormachen.ts1338-1341) prüft eigeneSitzung780-786 mit kontogebundenem Ablagezugriff362-374 und entfernt nur die Sitzung/Notiz; Rückgabewert oder Notizinhalt werden nicht gesendet. eigeneSitzung führt zuvor fristen766-778 aus, also kein schreibfreier Weg. Nicht gefunden ergibt den festen VormachenFehler404 ohne zusätzliche details; antworteMitFehler76-87 und zentrale sendError(http.ts245-310) bleiben unverändert. Nur Antwort-Leseurteil, keine tatsächliche Lösch-/Frist-/Abbruch-/Audit-/HTTP-/DB-/Hostprobe und keine allgemeine Lösch-, Datenschutz- oder Rechtewiderrufsgarantie.",
  },
  "POST /api/auth/me/email/confirm": {
    urteil: "KEIN_KO_INHALT",
    grund:
      "Eigene Kontodaten statt Wissensobjektinhalt: routes.ts885-904 bindet den Aufruf über requireUser450-464 an user.id; fehlende Sitzung401 bzw. fehlender Token400 liefern Fehlercode/Katalogsatz. confirmEmailChange(service.ts1725-1738) verwendet userId, Hash und Ablaufzeit für takeEmailChange, vergleicht die bisherige Mail und gibt correctAccountData1740-1783 zurück: vorhandenes bzw. aktualisiertes Konto über toPublic217-220. toPublic entfernt passwordSalt/passwordHash; PublicUser ist der übrige User-Typ(types.ts32-96/134), einschließlich persönlicher und Berechtigungsmetadaten. AuthError läuft über sendError256-269 als Code/Katalogsatz, unerwarteter Fehler über maskiertes500. Dienst verbraucht tatsächlich einen Bestätigungseintrag und schreibt gegebenenfalls Konto/Audit; ausschließlich Code-Leseurteil der Antwort, keine tatsächliche Anmeldung, Token-/Mail-/Profil-/Audit-/DB-Probe und keine pauschale Datenschutz-/Authentifizierungs- oder Schemahärtungszusage.",
  },
  "POST /api/admin/wiederanlauf/freigabe": {
    urteil: "KEIN_KO_INHALT",
    grund:
      "Administrative Freigabeantwort: wiederanlauf.ts299-359 verlangt users.manage. Fehlerantworten enthalten feste Codes/Texte, fehlende Namen aus der festen Viererliste oder genau vier numerische Audit-Integritätswerte (count/linkageBreaks/unresolvedDeviations/uncheckedDeviations); verifyReport liest die Auditkette, deren Einträge und firstDeviation werden nicht gesendet (audit/src/service.ts230-232, chain.ts284-293). Erfolg sendet auskunft361-399: Betriebskennung/-zustand, Sicherungszeitgrenze, feste Schritte/Aktionsnamen, Zeitpunkte und Lösch-/Replay-Metadaten einschließlich Ablageort sowie Ziel-/Kennungspaaren; kein KO-Körper. Der Handler schreibt nach Bestätigungen und Integritätsprüfung einen Auditnachweis und setzt freigegeben; dieser Schreib-/Freigabepfad wird nur gelesen, niemals ausgeführt. Nur Antwort-Leseurteil, keine Wiederanlauf-, Integritäts-, Datenschutz-/Zugriffsgesamt- oder Korrupte-Daten-Validierungszusage und keine TeilB/B3-Freigabeentscheidung.",
  },
  "GET /api/admin/wiederanlauf": {
    urteil: "KEIN_KO_INHALT",
    grund:
      "Administrative Betriebsmetadaten: wiederanlauf.ts:291-297 verlangt users.manage und sendet auskunft():361-399. Ausgabe nur Wiederanlaufkennung/-zustand, Sicherungszeitgrenze, feste Bestätigungsschritte/Aktionsnamen, letzte Zeitpunkte, Löschmarkierungsnachführung und Replay-Metadaten; kein Wissensobjektkörper. audit.list liest HINTERGRUNDLAUF_AUDIT, davon wird nur der jüngste at-Zeitpunkt übernommen. Nachführung gemäß loeschmarkierungen.ts128-149 enthält ausdrücklich Ablageort sowie zwei Zahlen; Replay gemäß wissensereignisse.ts706-721/737-826 enthält unterdrückte Kennungen, geschlossene Ziel-/Kennungs-Paare und Zeitstempel. Ort/Zielangaben sind Verwaltungsmetadaten, keine pauschale Datenschutz-/Zugriffszusage; bestehender persistierter DTO-Pfad unverändert. Statische Listen55-84, makeGuards199-200 und reale Serverbindung266-275 gelesen. GET führt nicht den POST-Freigabeweg aus. Nur Code-Leseurteil, keine echte Status-/Audit-/Wiederanlauf-/Restore-/Lösch-/Freigabe-/Außenaktions-/HTTP-/Hostprobe.",
  },
  "GET /api/validation/board/count": {
    urteil: "PRAEDIKAT",
    grund:
      "Begrenzter Board-Zähler mit zentralem Sichtprädikat: validation-routes.ts:213-220 verlangt ko.read und ruft vor der Ausgabe unbedingt validation.boardCount(sichtbarkeitsfilterFuer(user)) auf; Antwort nur200 {length}. ValidationService.boardCount in services/validation/src/service.ts:1218-1222 liest listForSearch({status:offen}), wendet den übergebenen Filter an und bildet erst danach .length; kein Board-Anreicherungs-/Neueinreihungsweg. sichtbarkeit.ts:203-211 bindet den Filter an darfSehen(user,ko), bestehende Prädikat-Aufruf-/Dominanzwächter im Sammler bleiben unverändert. Reale build-app-Bindung1806-1820/5340-5354 gelesen. Urteil über vorhandenen zentralen Aufruf und Zählweg, keine pauschale Rechte-/PG-/Performanceabnahme; Bibliotheks-Abnahme bleibt erhalten. Kein echter Board-/GET-/HTTP-/PG-/Modell-/Hostlauf.",
  },
  "POST /api/klara/sessions/:sessionId/office-kontext/ziel": {
    urteil: "KEIN_KO_INHALT",
    grund:
      "Nur begrenzte Zielprüfmetadaten: office-kontext-routes.ts:232-288 verlangt ko.read, prüft signierte Kontextmarke, Konto/Sitzung/Instanz/Dokument, Pflicht-Herkunft, getSession und zuletzt gemerkte Auswahlsequenz/Zielprüfsumme. Erfolg sendet nur200 {gueltig:true,verbindung:aktiv,bestaetigung:zweiter-klick,sequenz:pruefung.inhalt.seq}; weder SessionView noch Marke/Prüfsumme/Dokument-/Auswahltext ausgegeben. nichtGueltig:140-147 sendet409 nur Status, festen Grund/Folgeaktion/Verbindung, Herkunft112-127 festen403. office-kontext.ts260-290/297-365 liefert feste Prüfgründe; Sequenz stammt aus der vor Signatur mit pruefeMeldung:162-164 als positive sichere Ganzzahl geprüften Meldung (Routen170-207). getSession ohne Touch bleibt nicht schreibfrei, vorhandene Sitzungszustandspflege möglich. Herkunft/Sitzungsbindung und reale build-app-Bindung4481-4489 gelesen. Nur Antworturteil, keine Sicherheitsgesamt-/Host-/Einfüge-/Endeabnahme; keine echte Marke/Sitzung/POST-/HTTP-/Office-/Word-/DB-/Modellprobe.",
  },
  "DELETE /api/klara/sessions/:sessionId/office-kontext": {
    urteil: "KEIN_KO_INHALT",
    grund:
      "Nur feste Trennbestätigung: office-kontext-routes.ts:290-309 verlangt ko.read, prüft getSession(sessionId,bindungAus(request,user)) und Pflicht-Herkunft, verwirft danach den prozesslokalen staende-Eintrag und sendet ausschließlich200 {verbindung:getrennt}. bindungAus:99-105 nutzt user.id/Instanz-/Dokumentkopf; SessionView wird nicht in Antwort übernommen. getSession im klara-session-service.ts:885-886 ruft sitzungsstand(...,false); laden:1531-1545/1635-1647 prüft Konto, Instanz, Dokument und Gültigkeit mit generischen404/409. Ohne Touch bedeutet dabei nicht schreibfrei: bestehende Zustimmungs-/Policy-/Endprotokollpflege kann im Sitzungskern stattfinden. Herkunft:office-kontext.ts436-461 und Routen112-127 liefert bei Ablehnung festen403. Reale build-app-Bindung4481-4489 und allgemeiner Fehlerport gelesen. Keine KO-/Dokument-/Kontext-/Sitzungsinhalte in dieser Antwort; kein echter DELETE-/Sitzungs-/Office-/Word-/Host-/Rechte-/DB-Lauf und keine Host- oder Endeabnahme.",
  },
  "GET /word-addin/begleitung.html": {
    urteil: "KEIN_KO_INHALT",
    grund:
      "Nur statische Dokumentantwort: web-static.ts:65-70/91-114 bindet den Tupelpfad /word-addin/begleitung.html fest an word-addin/begleitung.html im Build und Fassung1.0.0.1. Der Handler ignoriert die Anfrage, liest nur diese Datei, ersetzt ausschließlich __KW_FASSUNG__ und sendet HTML mit Versionskopf/ETag; Lesefehler liefert fest404 Not Found. Serverbindung server.ts:122-128 setzt apps/web/dist. Die vollständige Quellseite apps/web/public/word-addin/begleitung.html enthält nur statisches HTML mit leeren Kontext-/Antwortfeldern und Skriptverweisen, keinen gespeicherten KO-/Dokument-/Kontoinhalt; kein Wissens- oder Sitzungsdienst wird im Handler gelesen. Urteil nur über diese HTML-Antwort, nicht spätere Skriptanfragen oder Hostfunktionen. Kein echter HTTP-/Word-/Office-/Host-/Build-/Dateiauslieferungslauf; Fassungen und Assets bleiben unverändert.",
  },
  "GET /ready": {
    urteil: "KEIN_KO_INHALT",
    grund:
      "Nur feste Bereitschaftsauskunft: build-app.ts:4190-4198 registriert öffentlich GET /ready. Einzige Antwort ist HTTP200 {status:ok} oder HTTP503 {status:unavailable}; services.readiness liefert nur den Bereitschaftswahrwert, Fehler werden ohne Datenbank-/Verbindungsdetails gefangen. AppServices.readiness:808-809 und reale Bindung:2759 gelesen. readiness.ts:1-35 liefert aus dem bestehenden Pool SELECT1 nur true/false, höchstens eine Abfrage im Flug und eine Frist; weder Queryergebnis noch Fehlermeldung werden in die Antwort übernommen. Ohne Callback gilt im Code bereit=true. Keine KO-/Konto-/Quellen-/Inhalts-/Anbieter-/Konfigurationsdaten in der Antwort. Nur Code-Leseurteil; keine echte /ready-/HTTP-/PG-/Pool-/Frist-/Serverprobe oder Betriebsbereitschaftsabnahme.",
  },
  "POST /api/me/klara/kalender/anbindungen/:id/entfernen": {
    urteil: "KEIN_KO_INHALT",
    grund:
      "Nur feste Entfernbestätigung: klara-kalender-routes.ts:177-199 verlangt requireUser und übergibt user.id, Anbindungskennung und bestaetigt an dienst.entferneAnbindung; nach dem Audit antwortet die Route ausschließlich 200 {entfernt:true}. KalenderAnbindungDienst in klara-kalender-anbindung.ts:1547-1552 verlangt bestaetigt===true, ruft nur das eigene Repo auf und liefert void; kein Anbieteraufruf. Memory:1170-1188 und Pg:1300-1348 binden kontoId+id, liefern nur boolean und sperren offene Entscheidungen mit festem Fehlertext; unbekannt/fremd ergibt festen404, fehlende Bestätigung festen400. Fehlerport routes:61-82/http:245ff und reale build-app-Bindung2151/2714,4419-4425,6400-6408 gelesen. Antwort enthält keine Kalender-/Termin-/Teilnehmer-/Quelleninhalte. Nur Code-Leseurteil, keine tatsächliche Entfernung, Transaktions-/PG-/Anbieter-/Hostabnahme.",
  },
  "GET /api/me/klara/erinnerungen/ueberwachung": {
    urteil: "KEIN_KO_INHALT",
    grund:
      "Nur Zähl-/Zeitmetadaten: klara-erinnerung-routes.ts:309-328 verlangt requireUser und gibt dienst.ueberwachung(user.id) sowie steuerung mit taktSekunden und letzterLauf aus. Dienst:klara-erinnerung.ts:3893-3912 liefert nur rueckstau{anzahl,aelteste} und Laufzahlen je Status; Konto und bei angebundenem Quellschutz sichtbare Erinnerungskennungen werden an beide Zähler übergeben. Memory-rueckstau:1121-1132/zaehle:1361-1381 und Pg:1822-1836/2017-2035 begrenzen nach Konto und optionaler Kennungsmenge. Wichtig: letzterLauf ist zusätzlich der prozessweite, nicht kontoeigene Taktbericht; KlaraErinnerungLaufbericht:4005-4023 und dessen Aufbau4099-4118/Abschluss4162-4164 enthalten nur Beginn/Ende und Zahlen, keine Titel/Notizen/Bezüge/Quellen-/Ergebnisinhalte. Verdrahtung build-app.ts:6413-6423 liest letzterBericht/taktSekunden. Urteil aus diesem begrenzten Antwortkörper, keine pauschale Eigenbestands- oder Gesamtrechtebehauptung; kein echter Überwachungs-/GET-/PG-/Steuerungs-/Modell-/Hostlauf.",
  },
  "POST /api/me/klara/begleiter/auftraege/:schluessel/klaeren": {
    urteil: "KEIN_KO_INHALT",
    grund:
      "Begrenzte Klärung einer Begleiter-Beauftragung: klara-begleiter-routes.ts:162-187 verlangt requireUser und ruft kanal.klaeren(user.id,schluessel,body). Bei angenommen antwortet der Handler nur stand, instanz, aktionSicht(aktion) und kanal.epoche, sonst nur stand; Cache-Control no-store. aktionSicht:49-57 wählt id/art/stand/auswahlStand/optionalen Abbruchmarker und lässt text, ergebnis, grund, Dokument-/Auswahlinhalt und Auftragsschlüssel draußen. BegleiterKanal.klaeren (klara-begleiter.ts:967-989) liest nur auftraege.get(konto).get(schluessel), berücksichtigt eigene Fenster-/Kanal-/Fristlage und setzt nötigenfalls einen kontogebundenen Nichtanlagevermerk (:432-471); Zustände:329-343. Ein unbekannter/offener früherer Stand beweist keine Annahme oder Ausführung. Tatsächliche Verdrahtung build-app.ts:6496. Nur Antworturteil ohne Wissensobjektinhalt; keine echte Klärungs-/Vermerk-/Adapter-/Aktions-/Word-/Office-/Host-/Sitzungs-/API-Probe oder Ende-/Ausführungsabnahme.",
  },
  "POST /api/me/klara/begleiter/adapter/:instanz/aktionen/:aktion/stopp": {
    urteil: "KEIN_KO_INHALT",
    grund:
      "Nur Stopp-/Aktionsmetadaten: klara-begleiter-routes.ts:192-208 verlangt requireUser, ruft kanal.stoppen(user.id,instanz,aktion) und gibt ausschließlich {aktion:aktionSicht(aktion)} zurück. aktionSicht:49-57 wählt nur id, art, stand, auswahlStand und gegebenenfalls abbruchAngefordert; text, ergebnis, grund, Auswahl-/Dokumentinhalt und Auftragsschlüssel bleiben draußen. BegleiterKanal.stoppen (klara-begleiter.ts:1003-1023) sucht im kontogebundenen Adaptereintrag, setzt offen auf gestoppt oder fordert bei uebergeben nur Abbruch an. eintrag:474-480/aufraeumen:408-430 greifen auf konten.get(konto) und dessen Instanz zu. HTTP202 bei uebergeben bestätigt kein tatsächliches Ende, sonst200; Fehlerport Route:36-46/http.sendError. Tatsächliche Verdrahtung build-app.ts:6496 neuer BegleiterKanal. Nur Antworturteil, kein echter Stopp-/Abbruch-/Adapter-/Word-/Office-/Host-/API-Lauf und kein Beleg eines ausgeführten oder beendeten Vorgangs.",
  },
  "DELETE /api/me/klara/erinnerungen/:id": {
    urteil: "KEIN_KO_INHALT",
    grund:
      "Inhaltslose Löschbestätigung: klara-erinnerung-routes.ts:566-588 verlangt requireUser, übergibt user.id/id an dienst.loesche und antwortet nach Audit ausschließlich mit {geloescht:1}; bei false fester 404-NOT_FOUND-Text. KlaraErinnerungDienst.loesche (klara-erinnerung.ts:3868-3872) verlangt angebundenes entferneKomplett(kontoId,id) und liefert nur boolean. Memory-Anschluss:1572-1576; Pg-Anschluss:2224-2237 begrenzt den Eltern-DELETE auf id und konto_id und gibt nur EXISTS als boolean zurück. Kein Titel, Notiz, Bezug, Lauf-/Meldungsinhalt oder Wissensobjekt in der HTTP-Antwort; Fehlerport antworteMitFehler/sendError (Route:61-71/http.ts:245-309). Tatsächliche Dienst-/Routenverdrahtung build-app.ts:4391-4400/6413-6423. Nur Antworturteil aus dem Quelltext, keine tatsächliche Löschung, kein Löschvollständigkeits-/Atomaritäts- oder PG-Laufzeitnachweis.",
  },
  "POST /api/me/klara/erinnerungen/vorschau": {
    urteil: "KEIN_KO_INHALT",
    grund:
      "Zeitvorschau ohne Bestandsauskunft: klara-erinnerung-routes.ts:248-261 verlangt requireUser und reicht nur den übergebenen Rumpf an dienst.vorschau. KlaraErinnerungDienst.vorschau (klara-erinnerung.ts:2745-2786) validiert Zeitzone und übergebenen Zeitplan oder deutet den Freitext, berechnet mit der Dienstuhr die Anzeige und gibt nur {deutung, zeitzone, zeitplan, anzeige} zurück. DTO:2716-2721; anzeigeVon:2324-2365 und vorkommenVon:467-506 rechnen über den übergebenen Plan, Zeit-/Serien-/Frist-/Sommerzeithinweise und feste Ziel-/Ergebniskennungen. deuteZeitangabe (klara-erinnerung-zeit.ts:509-566) liefert Deutungsart/Grund/Datums-/Uhrzeitoptionen, keine Wissensobjekte. Kein Ablage-/Konto-/KO-Lesen oder -Schreiben und kein Modellauftrag in diesem Weg; tatsächliche Dienst-/Routenbindung build-app.ts:4391-4400/6413-6423. Nur Quelltexturteil, keine echte Vorschau-/HTTP-/Zeitgeber-/Scheduler-/PG-/Modell-/Hostprobe; Wissenspflege-Vorschau ist separat.",
  },
  "PUT /api/me/klara/erinnerungen/einstellungen": {
    urteil: "EIGENER_BESTAND",
    grund:
      "Rückgabe eigener gespeicherter Einrichtungsvorgaben: klara-erinnerung-routes.ts:219-246 verlangt requireUser und übergibt user.id an dienst.setzeEinstellungen. KlaraErinnerungDienst.setzeEinstellungen (klara-erinnerung.ts:2844-2884) liest zuerst die Vorgaben desselben Kontos, prüft die erwartete Fassung und bildet neu mit genau diesem kontoId und validierten Einstellungsfeldern; Ablageschreiben muss gelingen, sonst Konflikt. InMemory-Repo:1479-1493 schreibt map.set(e.kontoId,e) mit Fassungsprüfung; Pg-Repo:2149-2163 insert auf konto_id oder update WHERE konto_id und Vorfassung. Nach Audit wird kontoId entfernt und nur {einstellungen} zurückgegeben. DTO:390-400; tatsächliche Dienst-/Routenverdrahtung build-app.ts:4391-4400 und :6413-6423. Keine bestehenden Erinnerungen oder gemeinsamen Wissensobjekte ausgegeben/geändert; keine allgemeine Quellrechtsparität. Nur Quelltexturteil, kein echter PUT-/PG-/Einrichtungs-/Schedulerlauf.",
  },
  "GET /api/me/klara/erinnerungen/einstellungen": {
    urteil: "EIGENER_BESTAND",
    grund:
      "Persönliche Einrichtungsvorgaben des Sitzungskontos: klara-erinnerung-routes.ts:206-217 verlangt requireUser, übergibt ausschließlich user.id an dienst.einstellungen und entfernt kontoId vor der Antwort {einstellungen}. KlaraErinnerungDienst.einstellungen (klara-erinnerung.ts:2825-2838) liest ablage.einstellungen.hole(kontoId), sonst feste Werkvorgaben für dasselbe Konto. InMemory-Repo:1479-1493 map.get(kontoId); Pg-Repo:2138-2147 WHERE konto_id=$1. DTO:390-400 nur Zeitzone, Sommerzeit-/Verpasstregeln, Einrichtungszeit, Fassung und Änderungszeit. build-app.ts:4391-4400 und :6413-6423 binden dieselbe Ablage und denselben Dienst an die Route. Kein gemeinsamer Wissensbestand und keine allgemeine Quellrechtsparität; nur Quelltexturteil, kein echter HTTP-/PG-/Einrichtungs-/Schedulerlauf.",
  },
  "POST /api/eingang/email": {
    urteil: "KEIN_KO_INHALT",
    grund:
      "Annahmebestätigung des Mailadapters, kein Wissensobjektinhalt: email-eingang-routes.ts:79-149 verlangt vor dem Bodyparser den gebundenen Dienstzugang und mail.entwurf, liest die Zuständigkeit neu und gibt sowohl beim gespeicherten Annahmebeleg (:117-123) als auch nach Entwurfsanlage, Originalbindung und Audit (:125-137) ausdrücklich nur entwurfId und neu zurück. Nachricht/Payload/Original/Fingerprint bleiben intern; originalBinden (:18-69) liefert keine HTTP-Daten. emailAlsEntwurf (email-eingang.ts:86-163) baut den eingehenden Entwurf, keine Bestandsauskunft; bekannte Eingangsfehler geben nur Codes, sonst sendError (http.ts:245-309). Tatsächliche build-app-Registrierung :5611 gelesen. Urteil aus dem Antwortkörper, keine Annahme über Mailkonfiguration, Adapterinstallation, Zustellung oder Allgemeinrechte.",
  },
  "GET /api/kiosk/profil": {
    urteil: "KEIN_KO_INHALT",
    grund:
      "Profil-Metadaten des Kioskzugangs: nach bindung/requirePermission ko.read und Abgleich user.id===profil.leserId gibt der Handler ausdrücklich nur profilId, revision und zugang sitzung aus (kiosk-routes.ts:17-36). Kein Profil-Spread, keine quellen/koId/Fassung, kein Freigabebeleg, kein Wissensobjektinhalt; Fehler sind feste Sperrtexte. leseKioskProfil validiert die injizierte Profilquelle, Gültigkeit und Quellenliste, gibt aber selbst keine HTTP-Antwort (kiosk-profil.ts:16-42); build-app.ts:5785 bindet opts.kioskProfil. Urteil aus dem tatsächlichen Antwortkörper, nicht aus ko.read als Kuratorenrecht. Keine Aussage, ob ein Betriebsprofil installiert ist; Frageweg POST /api/kiosk/fragen separat und unverändert.",
  },
  "POST /api/me/vormachen/routinen/:id/word-lauf": {
    urteil: "EIGENER_BESTAND",
    grund:
      "Lauf der eigenen Word-Routine: requireUser.id bindet den Routine-Lookup und die Siegel-/Zielprüfung; eigene Fassung, Hosttexte und Dokumentbindung werden geprüft, ein neues Gespräch entsteht mit user.id (assistenz-lernen-routes.ts:492-635). fuehreHostlaufAus/fuehreDurch verwenden r.kontoId für aktuelles Konto, Auftragsanlage/Wiederlesung und Ausführung; Rückgabe sind das eigene Laufergebnis, Kennungen, Status und gegebenenfalls Abweichungshinweise, kein roher Entwurf (assistenz-lernen-zeitsteuerung.ts:315-464). Die echte Verdrahtung liest den eigenen Auftrag und den Ergebnisentwurf über den normalen kontogebundenen Aufrufweg; pruefeEntwurf erzeugt nur Hinweise aus Plan/Feldname/Entwurfskennung (build-app.ts:6604-6681; assistenz-lernen-auftrag.ts:228-273). Kein gemeinsamer KO-Bestand; Eigentumsurteil ohne allgemeine Quellrechtsparität kopierter eigener Texte. Nur Codebefund, keine echte Word-/Host-/Laufprobe.",
  },
  "POST /api/me/vormachen/routinen/:id/lauf": {
    urteil: "EIGENER_BESTAND",
    grund:
      "Anlage bzw. Wiederlesen eines Laufs der eigenen Routine: requireUser.id bindet vormachen.routine und legeRoutinenLaufAn.kontoId; ausgegeben werden der anschließend mit klara.auftrag(user.id,...) gelesene eigene Auftrag samt abgeleitetem Verlauf und bei Neuanlage der Routineplan (assistenz-lernen-routes.ts:242-295). legeRoutinenLaufAn bindet Herkunft/Eigentümer und nutzt klara.legeAuftragAn/auftraege mit derselben Kontokennung, einmalJeLauf lädt die eigene Routine (assistenz-lernen-lauf.ts:133-252; vormachen.ts:1593-1645). Klara.auftrag/hole und beide Gesprächs-Repos lesen konto-gebunden; fremd/unbekannt ergibt404 (klara-gespraech.ts:261-264,336-342,661-668,966-1029,1054-1056; build-app.ts:6074-6077). auftragMitVerlauf berechnet Zusatzangaben aus diesem Auftrag (klara-aktionsverlauf.ts:264-342). Kein gemeinsamer KO-Bestand; Eigentumsurteil ohne allgemeine Quellrechtsparität kopierter eigener Texte.",
  },
  "POST /api/me/vormachen/routinen/:id/korrektur": {
    urteil: "EIGENER_BESTAND",
    grund:
      "Korrektur der eigenen persönlichen Routine: requireUser.id geht an VormachenDienst.korrigiereRoutine; vor der Änderung liest routine(kontoId,id) nur das eigene Konto, prüft Ableitung und gesehene Fassung und schreibt mit schreibeRoutine/CAS (assistenz-lernen-routes.ts:643-677; vormachen.ts:1272-1310,1343-1349,1571-1578). Memory/Pg binden kontoId/konto_id und gelesenen Stand (vormachen.ts:423-432,504-523), tatsächlich in build-app.ts:2106,2698,6525-6527,6687-6698 verdrahtet. Die Antwort enthält routineSicht, die geänderte eigene Ableitung und die eigene Korrekturquelle; aendereBestaetigteAbleitung konstruiert sie aus dieser Ableitung und der Kontokennung (assistenz-lernen-vorfuehrungen.ts:327-365). Kein gemeinsamer KO-Bestand; Eigentumsurteil ohne allgemeine Zusage zu späteren Quellrechtsänderungen kopierter eigener Texte.",
  },
  "GET /api/me/vormachen/word-routinen": {
    urteil: "EIGENER_BESTAND",
    grund:
      "Liste der eigenen Word-Routinen: requireUser.id geht an VormachenDienst.uebersicht; dieser liest routinenRepo.routinen(kontoId), Memory filtert kontoId und Pg verlangt WHERE konto_id=$1 (assistenz-lernen-routes.ts:410-438; vormachen.ts:418-420,494-501,797-802). Die Route filtert host word und gibt routineSicht plus eigenen Titel, Umfang und anstehende Laufkennung/Übergabeart aus. wordUmfaenge liest nur r.schritte; zeitsteuerung.uebergabe/anstehend berechnen aus genau dieser eigenen Routine und jetzt, ohne fremden Bestand (assistenz-lernen-word.ts:70-84; assistenz-lernen-zeitsteuerung.ts:179-212). Tatsächliche Routinen-Repos sind in build-app.ts:2106,2698,6525-6527 verdrahtet. Kein gemeinsamer KO-Bestand; Eigentumsurteil ohne allgemeine Zusage zu späteren Quellrechtsänderungen kopierter eigener Texte, keine echte Word-/Hostprobe.",
  },
  "PUT /api/me/vormachen/routinen/:id/host": {
    urteil: "EIGENER_BESTAND",
    grund:
      "Hostbindung der eigenen persönlichen Word-Routine: nach requireUser und pruefeWordHost mit user.id ruft die Route setzeHostbindung(user.id,id,...) und antwortet nur mit routineSicht/hostbindungSicht (assistenz-lernen-routes.ts:127-159,178-192,444-482). setzeHostbindung lädt routine(kontoId,id), verlangt host word und schreibt mit schreibeRoutine/CAS (vormachen.ts:1343-1349,1549-1562,1571-1578); Memory/Pg binden Konto und gelesenen Stand (vormachen.ts:423-432,504-523), tatsächlich in build-app.ts:2106,2698,6525-6527,6687-6698 verdrahtet. Ausgabe persönliche Routine-/Bindungs-/Korrektur-/Fassungsdaten, Zeitplaneingaben nur Namen, kein gemeinsamer KO-Bestand. Eigentumsurteil ohne allgemeine Zusage zu späteren Quellrechtsänderungen kopierter eigener Texte; keine echte Hostprobe.",
  },
  "PUT /api/me/vormachen/routinen/:id/zeitplan": {
    urteil: "EIGENER_BESTAND",
    grund:
      "Zeitplan der eigenen persönlichen Routine: requireUser.id bindet sowohl vormachen.routine/setzeZeitplan als auch das gegebenenfalls neu angelegte eigene Gespräch klara.beginne; die Antwort läuft nur über routineSicht, Zeitplaneingaben erscheinen darin als Namen ohne Werte (assistenz-lernen-routes.ts:178-192,320-379; klara-gespraech.ts:670-692). setzeZeitplan liest routine(kontoId,id) und schreibt über schreibeRoutine/CAS (vormachen.ts:1343-1349,1487-1516,1571-1578). Memory und Pg lesen und vergleichen mit kontoId/konto_id (vormachen.ts:423-432,504-523), tatsächlich in build-app.ts:2106,2698,6525-6527,6687-6698 verdrahtet. Ausgabe nur eigene Routine-/Zeitplan-/Host-/Korrektur-/Fassungsdaten, kein gemeinsamer KO-Bestand. Eigentumsurteil ohne allgemeine Zusage zu späteren Quellrechtsänderungen kopierter eigener Texte.",
  },
  "PUT /api/me/vormachen/routinen/:id/ausfuehrung": {
    urteil: "EIGENER_BESTAND",
    grund:
      "Übergabeart der eigenen persönlichen Routine: die Route übergibt nur requireUser.id an VormachenDienst.setzeAusfuehrung und antwortet mit routineSicht (assistenz-lernen-routes.ts:178-192,382-403). Der Dienst liest routine(kontoId,id), validiert den Modus und schreibt über schreibeRoutine/CAS; fremd und unbekannt ergeben404 (vormachen.ts:1343-1349,1524-1542,1571-1578). Memory.routine/vergleicheUndLege und Pg.routine/UPDATE binden Konto und gelesenen Stand (vormachen.ts:423-432,504-523), mit echter build-app-Verdrahtung:2106,2698,6525-6527,6687-6698. Ausgabe sind persönliche Routine-, Host-, Korrektur- und Fassungsdaten, Zeitplaneingaben nur als Namen; kein gemeinsamer KO-Bestand. Eigentumsurteil ohne allgemeine Zusage zu späteren Quellrechtsänderungen kopierter eigener Texte.",
  },
  "PUT /api/me/vormachen/routinen/:id/zustand": {
    urteil: "EIGENER_BESTAND",
    grund:
      "Zustand der eigenen persönlichen Routine: requireUser.id geht an VormachenDienst.setzeRoutinenZustand; routine(kontoId,id) lädt ausschließlich das Konto und fremd/unbekannt ergibt404 (vormachen.ts:1343-1349,1454-1481). Memory.routine und vergleicheUndLege sowie Pg.routine und CAS-UPDATE binden kontoId/konto_id (vormachen.ts:423-432,504-523). Die echte Verdrahtung verwendet diese Routinen-Repos (build-app.ts:2106,2698,6525-6527); ausgegeben wird nur routineSicht mit eigenen Zustands-/Zeitplan-/Host-/Korrektur- und Fassungsdaten, keine gemeinsame KO-Grundmenge und keine Rohwerte der Zeitplaneingaben (assistenz-lernen-routes.ts:178-192,297-317). Eigentumsurteil, keine allgemeine Zusage zur späteren Quellrechtsänderung kopierter eigener Texte.",
  },
  "POST /api/gaps/:id/zurueckweisen": {
    urteil: "PRAEDIKAT",
    grund:
      "Beanstandung zurückweisen: nach requirePermission ko.create und rejectBeanstandung antwortet die Route über vorgangSenden→beteiligterAus mit sichtbarkeitsfilterFuer(user), dieselbe Vorgangssicht wie die vorhandenen Übergabe-/Abschlusswege (ask-routes.ts:1970-1999,2227-2238). AskService.gapVorgang prüft Entwurf/Ergebnis und Beanstandungs-/Abschlussbezüge gegen beteiligter.sichtbar; ohne heutige Sicht bleibt der KO-Bezug unzugänglich bzw. Text/Quellkennung redigiert (service.ts:3321-3427; gap-vorgang.ts:464-486; antwort-beanstandung.ts:271-318). Kein Freibrief aus ko.create und keine rohe Gap-Ausgabe.",
  },
  "PUT /api/me/gedaechtnis/:id": {
    urteil: "EIGENER_BESTAND",
    grund:
      "Eigene Gedächtnisänderung: dienst.aendere erhält nur requireUser.id und sucht den Eintrag in eigene(kontoId), mit Ablauf-/Fassungsbindung (interaktionsgedaechtnis.ts:602-685). Memory.eigene/aendere und Pg.eigene/aendere/mutiere binden das Konto vor Schreiben. Ausgabe läuft über ausgabe(user.id,eintrag): bei Antwortherkunft nur nach dem echten build-app-antwortLesbar-Port (Antwortbeleg des Kontos und heutige Quellrechte); sonst Antwort und Antwortkennung neutralisiert (gedaechtnis-routes.ts:80-87; build-app.ts:6061-6063). Folgerichtig zum bestehenden GET/POST-Eigenbestandsurteil; kein gemeinsamer KO-Bestand.",
  },
  "GET /api/me/klara/notizen": {
    urteil: "EIGENER_BESTAND",
    grund:
      "Eigene Notizenliste: dienst.liste(requireUser.id,...) liest nur das Konto (klara-notiz.ts:145-170,261-271,498-506). Die echte Verdrahtung liefert QuellgeschuetzteKlaraNotizen; die Route filtert zusätzlich je Notiz über deps.lesbar vor sicht. build-app.ts:6292-6305 bindet diesen Port und bei wissensHerkunft KlaraWissensDienst.original mit heutigem darfSehen; kein gemeinsamer KO-Bestand.",
  },
  "POST /api/me/klara/notizen": {
    urteil: "EIGENER_BESTAND",
    grund:
      "Eigene Notizanlage: KlaraNotizDienst.lege erhält nur user.id, übernimmt eigene Eingabe oder Wortlaut/Bezug der eigenen gespeicherten Gesprächsnachricht und legt konto/vorgang-gebunden an (klara-notiz.ts:513-624). Die Antwort läuft über ausgabe(user,notiz) und den tatsächlich gebundenen lesbar-Port; QuellgeschuetzteKlaraNotizen schützt gebundene Herkunft (build-app.ts:2113-2145,6292-6305).",
  },
  "GET /api/me/klara/notizen/:id": {
    urteil: "EIGENER_BESTAND",
    grund:
      "Eigene Einzelnotiz: dienst.hole(user.id,id) über konto-gebundenes Memory/SQL-Repo, bei fremd/unbekannt404 (klara-notiz.ts:149-151,245-250,489-495). QuellgeschuetzteKlaraNotizen und ausgabe mit build-app-lesbar prüfen die vorhandene gebundene Herkunft vor Sicht; bei wissensHerkunft folgt original/darfSehen. Das Urteil beschreibt Eigenbestand, keine allgemeine Quellrechtsparität kopierten freien Kontexts.",
  },
  "PUT /api/me/klara/notizen/:id": {
    urteil: "EIGENER_BESTAND",
    grund:
      "Eigene Notizänderung: dienst.aendere(user.id,id,...) liest das eigene Original, bindet die gesehene Fassung und schreibt mit konto_id/Fassungsprüfung; Quelle/Rücklink bleiben erhalten (klara-notiz.ts:647-711,191-202,311-328). Vor Ausgabe folgt ausgabe(user,notiz) mit dem realen lesbar-/Quellschutzport; kein clientgewählter Eigentümer und kein gemeinsamer KO-Bestand.",
  },
  "DELETE /api/me/klara/notizen/:id": {
    urteil: "KEIN_KO_INHALT",
    grund:
      "Eigene Notizlöschung: Antwort nur geloescht:1 oder neutrales404, Audit nur Aktion/Kennung. build-app.ts:6297 bindet KlaraBesprechungsDienst.loesche(user.id,id): Rohnotiz und zugehörige Notizen/Aufgaben bleiben konto-gebunden, ggf. zugehörige Audioobjekte gelöscht; Fallback KlaraNotizDienst.loesche nutzt konto/id-gebundenes entferne (klara-besprechung.ts:748-769; klara-notiz.ts:205-211,331-336,714-715). Kein Notiz-/KO-Inhalt in der Antwort.",
  },
  "GET /api/me/klara/aufgaben": {
    urteil: "EIGENER_BESTAND",
    grund:
      "Persönliche Aufgabenliste: klara-aufgabe-routes.ts übergibt nur requireUser.id an dienst.liste. KlaraAufgabeDienst.liste liest ausschließlich konto_id/eigene(kontoId), prüft herkunft pro Aufgabe und unterdrückt gesperrte Quellen bzw. neutralisiert ungeklärte Kopien (klara-aufgabe.ts:484-530); sicht gibt keine Kontokennung aus. Keine gemeinsame KO-Grundmenge.",
  },
  "POST /api/me/klara/aufgaben": {
    urteil: "EIGENER_BESTAND",
    grund:
      "Eigene Aufgabenanlage: requireUser.id ist Eigentümer; KlaraAufgabeDienst.lege liest die eigene Notiz oder den gebundenen Auftrag im eigenen Gespräch, verlangt bereich persoenlich und speichert kontogebunden. Die Antwort wird nochmals über dienst.hole(user.id, aufgabe.id) und dessen herkunft/ausgabe gelesen; Quellnotizen hängen am bestehenden Quellschutz (build-app.ts:2113-2145,6315-6320).",
  },
  "GET /api/me/klara/aufgaben/:id": {
    urteil: "EIGENER_BESTAND",
    grund:
      "Eigene Einzelaufgabe: dienst.hole mit der Sitzungskennung; KlaraAufgabeDienst.lese/ausgabe prüft kontoId und aktuelle Notizherkunft. InMemory.hole und Pg.hole lesen nur das eigene Konto; fremd/unbekannt und gesperrte Quellen ergeben404, ungeklärte Kopien sind neutralisiert (klara-aufgabe.ts:153-155,229-234,484-519).",
  },
  "PUT /api/me/klara/aufgaben/:id": {
    urteil: "EIGENER_BESTAND",
    grund:
      "Eigene Aufgabenänderung: dienst.aendere(user.id,id,...) liest über lese/ausgabe nur die eigene sichtbare Aufgabe und schreibt mit Konto/Fassungsbindung; vor Ausgabe folgt nochmals dienst.hole(user.id,id). Bezug und Eigentümer werden nicht vom Client übernommen; aktuelle Quellnotizen bleiben geschützt (klara-aufgabe.ts:706-771; build-app.ts:2113-2145,6315-6320).",
  },
  "DELETE /api/me/klara/aufgaben/:id": {
    urteil: "KEIN_KO_INHALT",
    grund:
      "Eigene Aufgabenlöschung: dienst.loesche(requireUser.id,id) führt nur konto/id-gebundenes entferne aus (klara-aufgabe.ts:195-200,301-306,774-775). Antwort ausschließlich geloescht:1 oder neutrales404; Audit enthält Aktion und Aufgabenkennung, keinen Titel, Inhalt oder Bezugstext.",
  },
  // --- Der Hauptlesepfad (Block B) ---------------------------------------------------------
  "GET /api/kos": { urteil: "PRAEDIKAT", grund: "Block B — Liste gefiltert." },
  "GET /api/kos/:id": { urteil: "PRAEDIKAT", grund: "Block B — 404 statt Objekt." },
  "POST /api/kos/:id/leseuebersetzung": {
    urteil: "PRAEDIKAT",
    grund: "Aktueller und zitierter Stand vor und nach der Übersetzung mit darfSehen gebunden.",
  },
  "GET /api/kos/:id/versions": { urteil: "PRAEDIKAT", grund: "Block B — Voll-Snapshots." },
  "GET /api/kos/:id/evidence": { urteil: "PRAEDIKAT", grund: "Block B — Belegzitate." },
  "GET /api/evidence": { urteil: "PRAEDIKAT", grund: "Block B — Index je Trägerobjekt aufgelöst." },
  // JOB 3326 · LESEVARIANTE. Die beiden Leserouten geben Titel/Kernaussage/Inhalt eines
  // Wissensobjekts in einer anderen Sprache aus — also KO-Inhalt. Sie fahren deshalb dasselbe
  // Prädikat wie ihr Original: `darfSehen` am Einzelobjekt (lesevarianten-routes.ts, Route
  // `/api/kos/:id/lesevariante/:lang`) und `sichtbareFuer` + SQL-Trim über der Grundmenge, deren
  // Kennungen die Übersicht überhaupt erst passieren dürfen (Route `/api/lesevarianten`).
  "GET /api/kos/:id/lesevariante/:lang": {
    urteil: "PRAEDIKAT",
    grund: "JOB 3326 — darfSehen am Objekt, 404 statt Variante.",
  },
  "GET /api/lesevarianten": {
    urteil: "PRAEDIKAT",
    grund: "JOB 3326 — sichtbareFuer + sqlSichtbarkeitFuer über der Grundmenge.",
  },
  // Peter Nr. 20: die Widerspruchsmeldung fährt dasselbe Prädikat wie der Abruf (`darfSehen`, 404
  // statt Meldung). Ihre Antwort trägt nur Kennung, Sprache und Protokollnummer.
  "POST /api/kos/:id/lesevariante/:lang/widerspruch": {
    urteil: "PRAEDIKAT",
    grund: "Peter Nr. 20 — darfSehen am Objekt, 404 statt Meldung; Antwort ohne KO-Inhalt.",
  },
  "POST /api/library/import/candidates/:id/lesevariante/:lang/widerspruch": {
    urteil: "KEIN_KO_INHALT",
    grund:
      "Peter Nr. 20 — Meldung zum Kandidaten (keine koId); Antwort trägt nur Kennung, Sprache, Protokollnummer.",
  },
  // aufnahme:20260922:gesamt-leserechte (Ben, Nacharbeit 10): das frühere Urteil KEIN_KO_INHALT
  // stimmte nicht — die Bilanz nannte Objektkennungen (`textGeaendert`, `originalGeaendert`) und
  // zählte unsichtbare Objekte mit. Jetzt zählt und nennt sie nur, was der Admin sehen darf.
  "POST /api/admin/lesevarianten/laden": {
    urteil: "PRAEDIKAT",
    grund: "Ladebilanz über sichtbarkeitsfilterFuer(user); Zuordnung bleibt bestandsweit.",
  },
  "GET /api/library/search": { urteil: "PRAEDIKAT", grund: "Block B — Titel/Kernaussage." },
  // R-0773: nur die EIGENEN Suchbegriffe ohne Treffer — kein Objekt, keine Kennung, kein Titel.
  "GET /api/library/nulltreffer": {
    urteil: "EIGENER_BESTAND",
    grund: "R-0773 — nulltreffer.fuer(user.id) (library-routes.ts), nur die eigene Liste.",
  },
  // produkt:20261011:peter-p14 · Existenzrecht: gibt nur Bereichsnamen aus; ob ein Bereich genannt
  // wird, entscheidet `darfSehen` mit dem auf genau diesen Space beschränkten Blick.
  "GET /api/library/existenzhinweise": {
    urteil: "PRAEDIKAT",
    grund: "P14 — darfSehen(bereichsblick) + sqlSichtbarkeitFuer je Bereich (existenzhinweis.ts).",
  },
  "GET /api/categories": {
    urteil: "PRAEDIKAT",
    grund: "JOB 3507 — Kategorien und Zähler erst nach sqlSichtbarkeitFuer + sichtbareFuer.",
  },
  // JOB 3095 · M5: Bilder anhand Beschreibung/Benennung. Die Kandidaten laufen durch denselben
  // SQL-Trim und `sichtbareFuer` wie die Bibliothekssuche; der Rumpf jedes Treffers wird zusätzlich
  // am vollen Objekt gegen `darfSehen` gehalten (library-routes.ts, Route `/api/library/images`).
  "GET /api/library/images": {
    urteil: "PRAEDIKAT",
    grund: "JOB 3095 — Bild, Unterschrift, Name, Titel; sichtbareFuer + darfSehen am Rumpf.",
  },
  "GET /api/graph": { urteil: "PRAEDIKAT", grund: "Block B — Titel; Filter auf der Grundmenge." },
  // JOB 2009 D2 (H3): der Leser des Wissensnetz-Lesemodells. Der Sammler hat ihn beim ersten Lauf
  // gemeldet — genau dafuer ist er da.
  //
  // WARUM `DIENST_FILTERT` UND NICHT `PRAEDIKAT`: In der Route steht kein Praedikatname aus Block A,
  // und das ist Absicht — der Einstieg NIMMT KEINES entgegen (`h3-consumer-typvertrag.test.ts` C3).
  // Gefiltert wird im Modul, mit der zentralen Policy, die die Kompositionswurzel hereinreicht.
  // Ein `PRAEDIKAT`-Urteil waere hier eine Behauptung, die die Nachpruefung nicht deckt.
  //
  // WAS HINAUSGEHT: Zaehler und THEMENNAMEN (`category`) — kein Titel, keine Kernaussage. Der
  // Lesemodell-Port sagt es ausdruecklich (`lesemodell-ports.ts:43-46`): „Titel und Aussage stehen
  // hier NICHT … was nicht mitreist, kann nicht auslaufen." Und die Themen entstehen NUR aus
  // Objekten, die der Filter bereits durchgelassen hat — getrimmt wird vor dem Zaehlen
  // (`lesemodell.ts:164`).
  "GET /api/wissensnetz/luecken": {
    urteil: "DIENST_FILTERT",
    kette: [
      { datei: "services/wissensnetz/src/luecken-einstieg.ts", funktion: "wissensnetzMetrikFuer" },
      { datei: "services/wissensnetz/src/luecken-einstieg.ts", funktion: "wissensnetzLuecken" },
    ],
    entscheidung: "policyFuer",
    grund:
      "Das Wissensnetz-Modul filtert vor dem Zaehlen: luecken-einstieg.ts:36 ruft policyFuer(betrachter), " +
      "die zentrale Policy kommt aus build-app.ts (policyNahtSchliessen). Ist die Naht offen, wirft " +
      "das Modul VOR dem ersten Lesen — es gibt dann keine leere Sicht, die sich fuer vollstaendig " +
      "erklaert. Ausgegeben werden Zaehler und Themennamen, kein KO-Titel und keine Aussage.",
  },
  // --- JOB 4151: die kuratierten Beziehungen (kanten-routes.ts) -----------------------------
  //
  // WAS HINAUSGEHT UND WARUM DAS URTEIL `PRAEDIKAT` IST: Die Leseauskunft trägt den TITEL des
  // Gegenendpunkts (`KantenGegenstueck`, kanten-service.ts) — also KO-Inhalt. Sie fährt deshalb
  // `sichtbarkeitsfilterFuer`, und zwar VOR der Ausgabe: `KantenLeseService.kantenFuer` trimmt die
  // Grundmenge und zählt `total` danach; ein unsichtbarer oder unauflösbarer Gegenendpunkt erzeugt
  // WEDER Kante NOCH Kennung, Titel oder Zähler (`alsAnsicht`). Einen Schnittzähler gibt es
  // ausdrücklich nicht — er wäre selbst die Existenzauskunft.
  //
  // DASSELBE PRÄDIKAT LIEGT AM AUSGANGSPUNKT (JOB 4151, BEN R2): Bis zur Korrektur wurde nur das
  // GEGENSTÜCK geprüft; der ANGEFRAGTE Eintrag ging ungeprüft durch, und ein fremder Experte bekam
  // für eine vertrauliche Kennung Beziehungen, `total` und Fassungsdaten. Seither beantwortet
  // `kantenFuer` einen Eintrag, den der Abrufende nicht erreicht, wie einen, den es nicht gibt:
  // `{ kanten: [], total: 0 }`, ohne eigenen Fehler — ein eigener Fehler wäre die Auskunft selbst.
  //
  // DIE BEIDEN SCHREIBWEGE STEHEN HIER MIT DEMSELBEN URTEIL, und das ist kein Versehen des
  // Sammlers: sie geben das gespeicherte Aggregat zurück (Endpunktkennungen, Urheber, Zeitpunkt)
  // und prüfen vorher BEIDE Endpunkte gegen dasselbe Prädikat (`KantenSchreibService.erreichbar`).
  // Ohne diese Prüfung liesse sich über die Antwort — 403 gegen 409 — die Existenz eines
  // unsichtbaren Objekts erschliessen; mit ihr sind alle Gründe ununterscheidbar.
  "GET /api/kos/:id/beziehungen": {
    urteil: "PRAEDIKAT",
    grund:
      "JOB 4151 — Titel des Gegenstücks; Trimm VOR der Ausgabe, total zählt danach. BEIDE Enden " +
      "gehen durch dasselbe Prädikat: ein für den Abrufenden unerreichbarer AUSGANGSPUNKT " +
      "antwortet wie einer, den es nicht gibt (leer, kein eigener Fehler).",
  },
  "POST /api/kos/:id/beziehungen": {
    urteil: "PRAEDIKAT",
    grund: "JOB 4151 — beide Endpunkte werden vor dem Schreiben gegen dasselbe Prädikat gehalten.",
  },
  "POST /api/beziehungen/:beziehungId/widerruf": {
    urteil: "PRAEDIKAT",
    grund: "JOB 4151 — Widerruf, kein Löschen; dieselbe Prüfung beider Endpunkte vor der Antwort.",
  },
  // --- WIKI-BEARBEITUNGSRESERVIERUNG: der Bearbeitungshinweis --------------------------------
  // Er trägt keinen Inhalt des Eintrags hinaus (nur Name, Beginn, Ablauf) — aber schon „dort
  // bearbeitet jemand" wäre über ein unsichtbares Objekt eine Existenzauskunft. Alle drei Türen
  // halten deshalb den Eintrag VOR jeder Antwort gegen dasselbe Prädikat wie der Detailabruf.
  "GET /api/kos/:id/bearbeitungen": {
    urteil: "PRAEDIKAT",
    grund: "Bearbeitungshinweis — darfSehen vor der Ausgabe, sonst 404 wie GET /api/kos/:id.",
  },
  "PUT /api/kos/:id/bearbeitungen/:sitzung": {
    urteil: "PRAEDIKAT",
    grund: "Bearbeitungshinweis — darfSehen vor dem Schreiben, sonst 404.",
  },
  "DELETE /api/kos/:id/bearbeitungen/:sitzung": {
    urteil: "PRAEDIKAT",
    grund: "Bearbeitungshinweis — darfSehen vor dem Beenden, sonst 404.",
  },
  // --- BPA-16: Gesprächsaussagen mit Folien verbinden ----------------------------------------
  // Folientitel, Notizen und Änderungsziele stammen aus Dateiobjekten (Anhängen). Jede Tür mit
  // Meetingkennung erhebt VOR jeder Antwort je Datei dasselbe Urteil wie GET /api/objects/:id
  // (`beurteileAnhang`, Helfer `zugang`/`dateiLesen`); ohne Meetingrecht 404.
  "GET /api/meetings": {
    urteil: "EIGENER_BESTAND",
    grund: "Kennung, Titel und Version der eigenen bzw. als Teilnehmer geführten Meetingbezüge.",
  },
  "POST /api/meetings": {
    urteil: "EIGENER_BESTAND",
    grund: "Anlage — Antwort trägt nur Kennung, Titel und Version des neuen eigenen Bezugs.",
  },
  "GET /api/meetings/:id": {
    urteil: "PRAEDIKAT",
    grund: "Meetingbezug — beurteileAnhang je Datei vor der Ausgabe der Folien.",
  },
  "POST /api/meetings/:id/praesentationen": {
    urteil: "PRAEDIKAT",
    grund: "beurteileAnhang an präsentierter Datei und Original vor dem Einlesen.",
  },
  "POST /api/meetings/:id/mitschriften": {
    urteil: "PRAEDIKAT",
    grund: "beurteileAnhang an der Mitschriftdatei vor dem Einlesen.",
  },
  "POST /api/meetings/:id/folienwechsel": {
    urteil: "PRAEDIKAT",
    grund: "beurteileAnhang je verbundener Datei; Hostwechsel nur mit Leserecht.",
  },
  "POST /api/meetings/:id/rueckmeldungen": {
    urteil: "PRAEDIKAT",
    grund: "Antwort ist die nach beurteileAnhang gefilterte Sicht der Rückmeldung.",
  },
  "GET /api/meetings/:id/rueckmeldungen/:rid": {
    urteil: "PRAEDIKAT",
    grund: "Sicht und Historie nach beurteileAnhang je Datei gefiltert.",
  },
  "POST /api/meetings/:id/rueckmeldungen/:rid/klaerung": {
    urteil: "PRAEDIKAT",
    grund: "Klärung nur mit Leserecht an der Zieldatei (beurteileAnhang).",
  },
  "POST /api/meetings/:id/rueckmeldungen/:rid/verwerfen": {
    urteil: "PRAEDIKAT",
    grund: "Antwort ist die nach beurteileAnhang gefilterte Sicht.",
  },
  "GET /api/meetings/:id/folien/:dateiId/:sldId": {
    urteil: "PRAEDIKAT",
    grund: "Nur mit Leserecht an der angefragten Datei (beurteileAnhang).",
  },
  "GET /api/meetings/:id/zeitstellen/:zeitMs": {
    urteil: "PRAEDIKAT",
    grund: "Rückmeldungen nach beurteileAnhang je Datei gefiltert.",
  },
  "POST /api/meetings/:id/fassungsabgleich": {
    urteil: "PRAEDIKAT",
    grund: "beurteileAnhang an Original und neuer Fassung vor dem Einlesen.",
  },
  // --- Kenntnisnahme einer gültigen Fassung ------------------------------------------------------
  // Übersicht und eigene Anforderungen tragen den Titel des Eintrags; alle fünf Türen halten den
  // Eintrag vor jeder Antwort gegen dasselbe Prädikat wie der Detailabruf. Ein entzogener Zugriff
  // macht die eigene Anforderung unsichtbar und das Bestätigen zum 404.
  "GET /api/kos/:id/kenntnisnahmen": {
    urteil: "PRAEDIKAT",
    grund: "Kenntnisnahme — Übersicht nur zu einem Eintrag, den der Anfordernde sehen darf.",
  },
  "POST /api/kos/:id/kenntnisnahmen": {
    urteil: "PRAEDIKAT",
    grund: "Kenntnisnahme — darfSehen vor dem Anfordern, sonst 404.",
  },
  "POST /api/kenntnisnahmen/:anforderungId/erinnern": {
    urteil: "PRAEDIKAT",
    grund: "Kenntnisnahme — darfSehen am Eintrag der Anforderung vor dem Erinnern, sonst 404.",
  },
  "GET /api/kenntnisnahmen/meine": {
    urteil: "PRAEDIKAT",
    grund: "Kenntnisnahme — eigene Anforderungen, je Eintrag über darfSehen gefiltert.",
  },
  "POST /api/kenntnisnahmen/:anforderungId/bestaetigen": {
    urteil: "PRAEDIKAT",
    grund: "Kenntnisnahme — nur die eigene Anforderung und nur bei darfSehen, sonst 404.",
  },
  // --- Verständnisfragen zu einer gültigen Fassung (aufnahme:20260922:gesamt-lernwege) -----------
  // Fragensätze tragen Titel und Belegstellen des Eintrags; jede Tür hält den Eintrag vor jeder
  // Antwort gegen darfSehen (lokale Helfer `sichtbaresKo`/`sichtbarerSatz`), sonst 404.
  "GET /api/kos/:id/verstaendnisfragen": {
    urteil: "PRAEDIKAT",
    grund: "Verständnisfragen — nur zu einem Eintrag, den der Leser sehen darf.",
  },
  "POST /api/kos/:id/verstaendnisfragen": {
    urteil: "PRAEDIKAT",
    grund: "Verständnisfragen — darfSehen vor dem Anlegen, sonst 404.",
  },
  "PUT /api/verstaendnisfragen/:id": {
    urteil: "PRAEDIKAT",
    grund: "Verständnisfragen — darfSehen am Eintrag des Fragensatzes vor dem Ändern.",
  },
  "POST /api/verstaendnisfragen/:id/vorlegen": {
    urteil: "PRAEDIKAT",
    grund: "Verständnisfragen — darfSehen am Eintrag des Fragensatzes vor dem Vorlegen.",
  },
  "POST /api/verstaendnisfragen/:id/entscheiden": {
    urteil: "PRAEDIKAT",
    grund: "Verständnisfragen — darfSehen am Eintrag des Fragensatzes vor der Entscheidung.",
  },
  "POST /api/verstaendnisfragen/:id/versuche": {
    urteil: "PRAEDIKAT",
    grund: "Verständnisfragen — eigener Versuch nur bei darfSehen; Rückmeldung mit Belegstelle.",
  },
  "GET /api/verstaendnisfragen/versuche/:versuchId": {
    urteil: "PRAEDIKAT",
    grund: "Verständnisfragen — eigener oder zuständiger Abruf nur bei darfSehen, sonst 404.",
  },
  "GET /api/verstaendnisfragen/meine": {
    urteil: "PRAEDIKAT",
    grund: "Verständnisfragen — eigene Ergebnisse und Zuordnung, je Eintrag über darfSehen.",
  },
  "GET /api/verstaendnisfragen/:id/ergebnisse": {
    urteil: "PRAEDIKAT",
    grund: "Verständnisfragen — Übersicht nur für Zuständige und nur bei darfSehen.",
  },
  "GET /api/kos/:id/veroeffentlichung": {
    urteil: "PRAEDIKAT",
    grund: "Veröffentlichung — Stand und Vorschau nur zu einem Eintrag, den der Leser sehen darf.",
  },
  "POST /api/kos/:id/veroeffentlichung": {
    urteil: "PRAEDIKAT",
    grund: "Veröffentlichung — darfSehen vor dem Veröffentlichen, sonst 404.",
  },
  "GET /api/kos/:id/veroeffentlichung/zustellung/:vermerkId": {
    urteil: "PRAEDIKAT",
    grund: "ADMIN-12 — Zustellstatus nur zu einem Eintrag, den der Freigebende sehen darf.",
  },
  "POST /api/kos/:id/veroeffentlichung/zustellung/:vermerkId/fortsetzen": {
    urteil: "PRAEDIKAT",
    grund: "ADMIN-12 — darfSehen vor der Wiederaufnahme des Versands, sonst 404.",
  },
  // --- R-1644: Wissensauskunft zum Zeitpunkt -------------------------------------------------------
  // Trägt Titel und Kernaussage der damals geltenden Fassung; darfSehen vor jeder Antwort.
  "GET /api/kos/:id/wissensauskunft": {
    urteil: "PRAEDIKAT",
    grund: "Wissensauskunft — darfSehen am Eintrag vor der Ausgabe, sonst 404.",
  },
  // --- R-1656 „Du solltest auch wissen…" ----------------------------------------------------------
  // Die Empfehlung trägt Titel der Gegenseiten: das Zentrum über darfSehen (sonst 404), jede
  // Gegenseite über sichtbarkeitsfilterFuer. Das Co-Reading-Signal hält BEIDE Einträge gegen
  // darfSehen, bevor gezählt wird.
  "GET /api/kos/:id/empfehlungen": {
    urteil: "PRAEDIKAT",
    grund: "Empfehlung — Zentrum über darfSehen, Gegenseiten über sichtbarkeitsfilterFuer.",
  },
  "POST /api/kos/:id/mitgelesen": {
    urteil: "PRAEDIKAT",
    grund: "Co-Reading — beide Einträge über darfSehen, sonst 404; keine Kontokennung gespeichert.",
  },
  // --- W2-A/148: die Laufdomäne des Imports -------------------------------------------------
  // Der Lauf selbst trägt AUSSCHLIESSLICH Kennungen, Status, Zeitstempel und Zähler — keine Zeile
  // Fachinhalt. `knowledgeObjectId` ist eine Id, kein Inhalt (import-run-routes.ts:88-99).
  "GET /api/admin/import/runs/:importId": {
    urteil: "KEIN_KO_INHALT",
    grund: "Nur Kennungen, Status, Zähler — laufNachAussen, import-run-routes.ts:56-71.",
  },
  // Das Ergebnis führt zusätzlich die QUELLREVISION, und die trägt den Titel der Quellseite. Das
  // ist Quellsystem-Text, kein Wissensobjekt — aber Text. Deshalb NICHT „kein KO-Inhalt", sondern
  // das Rollentor: users.manage ist Admin, und Admin sieht Vertrauliches ohnehin.
  "GET /api/admin/import/runs/:importId/result": {
    urteil: "KURATORENTOR",
    recht: "users.manage",
    grund: "Führt die Quellrevision samt Seitentitel; admin-gebunden wie der Start selbst.",
  },
  "GET /api/admin/import/source-records/:sourceRecordId": {
    urteil: "KURATORENTOR",
    recht: "users.manage",
    grund: "Quellrevision mit Seitentitel und Inhaltsverweis — nie der Inhalt selbst.",
  },
  // R-0142 (Lauf 5): das Importergebnis EINES Wissensobjekts — Quellrevision (Seitentitel), Lauf,
  // Ausgang. Zusätzlich zum Rollentor fährt die Route `darfSehen` am Objekt (unsichtbar ⇒ 404).
  "GET /api/admin/import/knowledge/:koId": {
    urteil: "PRAEDIKAT",
    grund: "darfSehen am Objekt vor jeder Auskunft, sonst 404 — import-run-routes.ts.",
  },
  // --- Die Anhänge (Block C) ---------------------------------------------------------------
  "GET /api/objects/:id": { urteil: "PRAEDIKAT", grund: "Block C — G2, Anhang erbt seine Stufe." },
  "GET /api/objects/:id/raw": { urteil: "PRAEDIKAT", grund: "Block C — G2 + G4 (no-store)." },
  "GET /api/objects/:id/traeger": {
    urteil: "PRAEDIKAT",
    grund: "R-0095 — Anhang wie /raw, die Träger zusätzlich über sichtbareFuer.",
  },
  // --- PP-02 · Datenherkunft und Bindung an Folien (praesentation-daten-routes.ts) ----------
  // produkt:20261015:klara-powerpoint-datenherkunft. Jede Route geht durch DIESELBE Entscheidung:
  // `umgebung(user).artikel` ruft `darfSehen` (mit `ko.read`), unsichtbar ⇒ 404 ohne Existenzauskunft.
  // Was ein Datenpunkt hinausträgt (Wert, Fundstelle samt Zitat, Formel mit Eingabewerten, Prüfgründe,
  // Korrekturen), steht erst nach `vollLesbar` (praesentation-daten.ts) in der Antwort: dieselbe
  // Entscheidung an Heimatartikel, jeder Quelle und rekursiv jeder Eingabe samt Historie — das ist
  // ein Leseurteil über den Dienst, gemessen in pp02-datenherkunft.test.ts D8. Nachgeprüft wird hier
  // der unbedingte Aufruf an der Registrierung.
  "POST /api/kos/:id/office/:anhangId/folienaufbau/vorschau": {
    urteil: "PRAEDIKAT",
    grund:
      "PP05: bestehendes Office-Schreib-/Sitzungstor, darfSehen am Ziel und PP02-vollLesbar an jeder Herkunft vor der Vorschau.",
  },
  "POST /api/kos/:id/office/:anhangId/folienaufbau/uebernehmen": {
    urteil: "PRAEDIKAT",
    grund:
      "PP05: dieselbe frische Herkunftsprüfung vor der Ausgabe, keine Erweiterung des Quell-Leserkreises; Ziel-CAS über den Office-Dienst.",
  },
  "GET /api/kos/:id/office/:anhangId/folien-daten": {
    urteil: "PRAEDIKAT",
    grund:
      "PP-02 — darfSehen am Artikel des Anhangs (u.artikel), sonst 404; Folieninhalt nur dieses " +
      "Anhangs, Datenpunkte nur voll lesbar (sichtenVon → sicht → vollLesbar).",
  },
  "GET /api/kos/:id/datenpunkte": {
    urteil: "PRAEDIKAT",
    grund: "PP-02 — darfSehen am Heimatartikel, sonst 404; Liste nur voll lesbarer Datenpunkte.",
  },
  "POST /api/kos/:id/datenpunkte": {
    urteil: "PRAEDIKAT",
    grund:
      "PP-02 — darfSehen am Heimatartikel vor dem Erfassen; Quellen und Eingaben nur lesbar " +
      "verwendbar (erfasse); Antwort ist die eigene, voll lesbare Sicht.",
  },
  "GET /api/datenpunkte/:dpId": {
    urteil: "PRAEDIKAT",
    grund:
      "PP-02 — lesbarerDatenpunkt: darfSehen am Heimatartikel, dann vollLesbar über Quellen, " +
      "Eingaben und Historie; sonst 404. Frühere Fassungen nur über denselben Weg.",
  },
  "POST /api/datenpunkte/:dpId/bindungen": {
    urteil: "PRAEDIKAT",
    grund:
      "PP-02 — lesbarerDatenpunkt (darfSehen am Heimatartikel + vollLesbar) UND darfSehen am " +
      "Zielartikel der Bindung, je sonst 404.",
  },
  "POST /api/datenpunkte/:dpId/pruefungen": {
    urteil: "PRAEDIKAT",
    grund: "PP-02 — lesbarerDatenpunkt vor jeder Wirkung, sonst 404; Antwort ist dieselbe Sicht.",
  },
  "POST /api/datenpunkte/:dpId/korrektur": {
    urteil: "PRAEDIKAT",
    grund: "PP-02 — lesbarerDatenpunkt vor jeder Wirkung, sonst 404; Antwort ist dieselbe Sicht.",
  },
  // PP-02-Hostanschluss über A01: die in PowerPoint geöffnete Präsentation gegen die Bindungen
  // des Anhangs. Der Körper ist die eigene Datei des Aufrufers; hinaus gehen ihre Folienkennungen,
  // die Befunde der lesbaren Bindungen und dieselben Sichten wie an folien-daten.
  "POST /api/kos/:id/office/:anhangId/folien-abgleich": {
    urteil: "PRAEDIKAT",
    grund:
      "PP-02 Hostanschluss — darfSehen am Artikel des Anhangs (u.artikel), sonst 404; Befunde nur " +
      "für voll lesbare Datenpunkte (sichtenVon).",
  },
  // --- Die Nebenwege (Block D) -------------------------------------------------------------
  // JOB 1546 D2 (A28): das dauerhafte Signal am EIGENEN Objekt. Die Route ruft `sichtbareFuer`
  // über `eigeneKoIds` (conflicts-routes.ts) und filtert danach auf die Autorschaft selbst — sie
  // gibt ausschließlich Kennungen EIGENER Objekte aus, nie eine Zeile Fachinhalt und nie etwas
  // über die Gegenseite (`EigenerBefund` hat kein Feld dafür).
  // JOB 3032 (N5): dazu kommt die Deckungslage des Laufs, der das EIGENE Objekt angesehen hat —
  // ein Zustandswort und zwei Zählwerte aus dem eigenen Abdeckungsprotokoll (`completed`,
  // `available`). Sie stammen aus dem eigenen `aiCheck` und benennen kein fremdes Objekt.
  "GET /api/duplicate-signal": {
    urteil: "PRAEDIKAT",
    grund:
      "A28 — sichtbareFuer, danach Autorschaft; nur eigene Kennungen, zwei Booleans und die " +
      "Deckungslage des eigenen Prüflaufs.",
  },
  "GET /api/conflicts": { urteil: "PRAEDIKAT", grund: "Block D — Paar-Tor, wörtliche Zitate." },
  "GET /api/conflicts/geloest": {
    urteil: "PRAEDIKAT",
    grund:
      "R-1662 — Paar-Tor wie die Liste; bei Redaktion auch Entscheidung und Zweitmeinung leer.",
  },
  "GET /api/conflicts/:id": { urteil: "PRAEDIKAT", grund: "Block D — Paar-Tor." },
  // R-0263 (Aufnahme gesamt-konfliktklassifikation): Vorrang am Punkt — Paar-Tor je Eintrag,
  // der Geltungsbereich (Menschentext) zusätzlich hinter `feldFreigabe`.
  "GET /api/conflicts/vorrang/:id": {
    urteil: "PRAEDIKAT",
    grund: "R-0263 — Paar-Tor je Eintrag, Geltungsbereich hinter feldFreigabe.",
  },
  // R-0252 (Nacharbeit 6): der Einordnungsweg ändert UND antwortet mit dem Konflikt — deshalb das
  // Paar-Tor vor der Änderung (unsichtbar ⇒ 404, nichts geändert) und die Antwort durch
  // feldFreigabe/redigiereKonflikt wie der Detailweg.
  "POST /api/conflicts/:id/arbeitsart": {
    urteil: "PRAEDIKAT",
    grund: "R-0252 — Paar-Tor vor der Einordnung, Antwort redigiert wie GET /api/conflicts/:id.",
  },
  "GET /api/duplicates": { urteil: "PRAEDIKAT", grund: "Block D — Eigenanteile/Aspekte." },
  "GET /api/duplicates/:id": { urteil: "PRAEDIKAT", grund: "Block D — Paar-Tor." },
  // AUFTRAG-mega76 BLOCK C: war `PRAEDIKAT_IM_MODUL` — das schwächere Urteil „irgendwo in
  // derselben Datei steht das Prädikat". Seit der Sammler lokale Helfer über ihren RUMPF auflöst,
  // läuft er in `loadFeed` hinein und sieht die Aufrufe dort selbst. Damit steht diese Route unter
  // derselben nachgeprüften Einstufung wie alle anderen, und `PRAEDIKAT_IM_MODUL` hat keinen
  // Träger mehr.
  "GET /api/notifications": {
    urteil: "PRAEDIKAT",
    grund: "Block D — loadFeed, über den Helferrumpf nachgeprüft.",
  },
  // ADMIN-10: die Qualitätsübersicht nennt Titel und Konfliktbeschreibungen — die Route bildet
  // sichtbarkeitsfilterFuer(user) unbedingt und reicht ihn an jede Zeile (Paare beidseitig).
  "GET /api/qualitaetsaufgaben": {
    urteil: "PRAEDIKAT",
    grund: "ADMIN-10 — sichtbarkeitsfilterFuer je Objekt; Lückentext über redactGapForViewer.",
  },
  "POST /api/qualitaetsaufgaben/rueckmeldungen/:meldungId/uebernehmen": {
    urteil: "PRAEDIKAT",
    grund: "ADMIN-10 — nicht sichtbares Objekt der Meldung endet in 404, ohne Beleg.",
  },
  // ADMIN-11: die Kennzahlen nennen Titel nur über die Vorgänge aus ADMIN-10 — dieselbe
  // sichtbarkeitsfilterFuer(user)-Entscheidung, an ladeQualitaetsaufgaben durchgereicht.
  "GET /api/wissenskennzahlen": {
    urteil: "PRAEDIKAT",
    grund: "ADMIN-11 — sichtbarkeitsfilterFuer an ladeQualitaetsaufgaben; Lückentext redigiert.",
  },
  "GET /api/livewall": { urteil: "PRAEDIKAT", grund: "Block E — Titel + Autor je Objekt." },
  "GET /api/validation/board": { urteil: "PRAEDIKAT", grund: "Block E — volle Wissensobjekte." },
  // --- Die vorbereiteten Wege, jetzt scharf (Block F) ---------------------------------------
  "GET /api/kos/:id/neighbors": {
    urteil: "PRAEDIKAT",
    grund: "Block F — eigene Regelkopie ersetzt.",
  },
  "GET /api/kos/:id/provenance": { urteil: "PRAEDIKAT", grund: "Block F — Zentrum + Gegenseite." },
  // --- Egress-Wege, die im Dienst filtern ----------------------------------------------------
  // ADMIN-07 (K3): zusätzlich zu SCRUM-506 (includeConfidential als Datum) trägt jeder Export die
  // Sichtregel des Betrachters (`darfSehen`, library-routes.ts) — samt führendem Space.
  "GET /api/library/export": {
    urteil: "PRAEDIKAT",
    grund:
      "Export nur über sichtbarkeitsfilterFuer (darfSehen) des Betrachters; Stufe/Status wie " +
      "SCRUM-506; seit gesamt-leserechte Nacharbeit 19 samt Freigaberang (Variante B).",
  },
  // aufnahme:20260922:gesamt-leserechte: die vier Ausgabewege tragen jetzt die Lesepolicy des
  // Betrachters (vorher nur die Stufe am Objekt — Spaces galten nicht, und die SCORM-Prüfung nannte
  // den Titel eines fremden vertraulichen Objekts). Damit sind sie MESSBAR statt Leseurteil.
  // Nacharbeit 20 (Integration main): die nachgeprüften Wege aus R-1175 gelten; der Dienst ruft den
  // übergebenen Filter selbst und bleibt dabei fail-closed (fehlt er, ist nichts sichtbar).
  "GET /api/output/sources": {
    urteil: "DIENST_FILTERT",
    entscheidung: "sichtbarkeitsfilterFuer",
    kette: [
      {
        datei: "services/output/src/service.ts",
        funktion: "listEligible",
        filter: { index: 0 },
      },
    ],
    anwendung: "sichtbar",
    grund:
      "Route bildet sichtbarkeitsfilterFuer(user); listEligible wendet ihn an (neben isConfidential).",
  },
  "POST /api/output/generate": {
    urteil: "DIENST_FILTERT",
    entscheidung: "sichtbarkeitsfilterFuer",
    kette: [
      { datei: "services/output/src/service.ts", funktion: "generate", filter: { index: 1 } },
    ],
    anwendung: "sichtbar",
    grund: "Unsichtbares KO antwortet wie unbekanntes (UNKNOWN_KO); vertrauliches wirft weiterhin.",
  },
  // RECHERCHE:pmo-fea-0004: das Wissensupdate nimmt nur validierte, nicht vertrauliche Objekte.
  // Nacharbeit 18 (Integration main): bis hierher nur Prosa und nur Status/Vertraulichkeit — ohne
  // die EINE Entscheidung kam ein Titel aus einem fremden Space ins Update. Jetzt nachgeprüfter Weg.
  "GET /api/output/wochenupdate": {
    urteil: "DIENST_FILTERT",
    entscheidung: "sichtbarkeitsfilterFuer",
    kette: [
      { datei: "services/output/src/service.ts", funktion: "wochenupdate", filter: { index: 1 } },
      { datei: "services/output/src/wochenupdate.ts", funktion: "erzeuge", filter: { index: 1 } },
    ],
    anwendung: "sichtbar",
    grund:
      "erzeuge begrenzt die Grundmenge mit sichtbar(ko); danach validiert UND !isConfidential " +
      "(wochenupdate.ts, waehleWochenupdate).",
  },
  // aufnahme:20260922:gesamt-leserechte: die Entscheidung reist als `betrachter.ko` (daneben
  // `betrachter.medium`, die Anhangsregel `beurteileAnhang` für Bilder).
  "POST /api/output/scorm/pruefen": {
    urteil: "DIENST_FILTERT",
    entscheidung: "sichtbarkeitsfilterFuer",
    kette: [
      {
        datei: "services/output/src/scorm.ts",
        funktion: "pruefe",
        filter: { index: 1, eigenschaft: "ko" },
      },
      {
        datei: "services/output/src/scorm.ts",
        funktion: "bereite",
        filter: { index: 1, eigenschaft: "ko" },
      },
      {
        datei: "services/output/src/scorm.ts",
        funktion: "lade",
        filter: { index: 2, eigenschaft: "ko" },
      },
    ],
    anwendung: "sichtbar",
    grund: "scorm.ts lade — unsichtbar blockiert wie UNKNOWN_KO; vertraulich bleibt CONFIDENTIAL.",
  },
  "POST /api/output/scorm/paket": {
    urteil: "DIENST_FILTERT",
    entscheidung: "sichtbarkeitsfilterFuer",
    kette: [
      {
        datei: "services/output/src/scorm.ts",
        funktion: "exportiere",
        filter: { index: 1, eigenschaft: "ko" },
      },
      {
        datei: "services/output/src/scorm.ts",
        funktion: "bereite",
        filter: { index: 1, eigenschaft: "ko" },
      },
      {
        datei: "services/output/src/scorm.ts",
        funktion: "lade",
        filter: { index: 2, eigenschaft: "ko" },
      },
    ],
    anwendung: "sichtbar",
    grund: "scorm.ts lade — unsichtbares oder vertrauliches KO blockiert, kein Paket.",
  },
  "POST /api/ask": {
    urteil: "DIENST_FILTERT",
    entscheidung: "sichtbarkeitsfilterFuer",
    kette: [{ datei: "services/ask/src/service.ts", funktion: "ask", filter: { index: 4 } }],
    anwendung: "grundlageSichtbarFuer",
    grund:
      "Sitzung: sichtbarkeitsfilterFuer(betrachter); Schlüssel: sichtbarkeitsfilterFuer(schluessel" +
      "Betrachter(offeneSpaces)); ask wendet die Grundlage an, dropConfidential bleibt daneben.",
  },
  // R-1630 / R-2176: der Antwortvergleich gibt Antworttexte, Titel und (nur freigegebene)
  // Kernaussagen aus — heutige und damalige Fassung gehen beide durch `sichtbarkeitsfilterFuer`.
  "POST /api/ask/vergleich": {
    urteil: "PRAEDIKAT",
    grund:
      "Kandidaten und damalige Fassungen durch sichtbarkeitsfilterFuer, danach dropConfidential " +
      "bzw. !isConfidential an der damaligen Fassung (ask/src/service.ts, vergleicheWissensstand).",
  },
  // REF-01: Fundstellenauszüge aus Wissensobjekten — je Fundstelle `sichtbarkeitsfilterFuer`,
  // unbekannt und nicht berechtigt mit derselben inhaltslosen Antwort (aussage-fundstellen.ts).
  "POST /api/ask/fundstellen": {
    urteil: "PRAEDIKAT",
    grund: "REF-01 — sichtbarkeitsfilterFuer vor jedem Auszug; sonst nur „nicht zugänglich“.",
  },
  // REF-02: die erneute Referenzprüfung löst jede Fundstelle mit `sichtbarkeitsfilterFuer(user)`
  // neu auf, bevor ein Auszug an den Prüfer geht; die Antwort trägt nur Kennungen, Zustände und
  // Begründungen des Prüfers (referenz-pruefung.ts).
  "POST /api/ask/referenzpruefung/:pruefId/erneut": {
    urteil: "PRAEDIKAT",
    grund:
      "REF-02 — sichtbarkeitsfilterFuer(user) je Fundstelle vor jedem Auszug (loeseFundstelleAuf); " +
      "nur derselbe Nutzer, sonst 404.",
  },
  // JOB 3091 (KA6 Memo): der Zuruf traegt Kernaussagen validierter Wissensobjekte als Belege zum
  // Modell und Titel/Version als Herkunft zurueck ans Panel. Der Erzeuger filtert an EINER Stelle,
  // bevor irgendetwas hinausgeht: nur `status === "validiert"` (zuruf.ts:384) und `dropConfidential`
  // (zuruf.ts:389); und er sammelt erst NACH bestaetigter Einwilligung des Sitzungstors (zuruf.ts:250).
  // aufnahme:20260922:gesamt-leserechte: der Bestandszugang des Erzeugers trägt jetzt zusätzlich
  // die Lesepolicy des Betrachters (vorher galt der führende Space hier nicht).
  "POST /api/klara/sessions/:sessionId/zuruf": {
    urteil: "DIENST_FILTERT",
    entscheidung: "sichtbarkeitsfilterFuer",
    kette: [
      { datei: "services/output/src/zuruf.ts", funktion: "schlageVor", filter: { index: 1 } },
      { datei: "services/output/src/zuruf.ts", funktion: "sammleQuellen", filter: { index: 1 } },
    ],
    anwendung: "sichtbar",
    grund:
      "sichtbarkeitsfilterFuer(user) als Quellenfilter des Erzeugers (sammleQuellen); dazu nur " +
      "validierte KOs und dropConfidential (zuruf.ts); Einwilligung vor jedem Bestandszugriff.",
  },
  // R-0700: Klaras eigener Ausführungszugang ruft DENSELBEN Fragedienst wie `POST /api/ask`.
  // R-0700 (aus main) · Nacharbeit 28: Klaras Zugang läuft über DENSELBEN `antwortLauf` wie
  // POST /api/ask — dieselbe nachgeprüfte Kette statt einer Prosabegründung.
  "POST /api/klara/sessions/:sessionId/execute": {
    urteil: "DIENST_FILTERT",
    entscheidung: "sichtbarkeitsfilterFuer",
    kette: [{ datei: "services/ask/src/service.ts", funktion: "ask", filter: { index: 4 } }],
    anwendung: "grundlageSichtbarFuer",
    grund:
      "antwortLauf: sichtbarkeitsfilterFuer(betrachter) bzw. (schluesselBetrachter(offen)) als " +
      "Grundlage an ask; dropConfidential bleibt daneben (ask/src/service.ts).",
  },
  "POST /api/knowledge/check": {
    // produkt:20261007:spaces: zusätzlich zu dropConfidential filtert die Route die Kandidaten
    // mit `sichtbarkeitsfilterFuer` (führender Space) — nachgeprüft statt nur behauptet.
    urteil: "PRAEDIKAT",
    grund: "Kandidaten durch sichtbarkeitsfilterFuer, danach dropConfidential.",
  },
  "POST /api/check-text": {
    urteil: "DIENST_FILTERT",
    entscheidung: "sichtbarkeitsfilterFuer",
    kette: [
      {
        datei: "services/app/src/check-text-detection.ts",
        funktion: "checkText",
        filter: { index: 1, eigenschaft: "poolSichtbar" },
      },
      {
        datei: "services/app/src/check-text-detection.ts",
        funktion: "selectPool",
        filter: { index: 1, eigenschaft: "poolSichtbar" },
      },
      {
        datei: "services/app/src/check-text-detection.ts",
        funktion: "istPoolKandidat",
        filter: { index: 2, eigenschaft: "poolSichtbar" },
      },
    ],
    anwendung: "poolSichtbar",
    grund:
      "istPoolKandidat wendet poolSichtbar (sichtbarkeitsfilterFuer der Route) neben !isConfidential an.",
  },
  // aufnahme:20260922:gesamt-leserechte (Ben, Nacharbeit 8): `dropConfidential` allein liess
  // interne Objekte aus gesperrten Spaces durch. Die Aufgabe `ask` übergibt jetzt die Lesepolicy
  // des Fragenden als Grundlage — gemessen statt Leseurteil.
  "POST /api/reasoner": {
    urteil: "DIENST_FILTERT",
    entscheidung: "sichtbarkeitsfilterFuer",
    kette: [{ datei: "services/ask/src/service.ts", funktion: "ask", filter: { index: 4 } }],
    anwendung: "grundlageSichtbarFuer",
    grund: "task 'ask' reicht dieselbe Grundlage wie /api/ask in den ask-Dienst.",
  },
  "POST /api/reasoner/describe": {
    urteil: "EIGENER_BESTAND",
    grund: "arbeitet auf client-geliefertem Text, nicht auf dem Bestand.",
  },
  "POST /api/reasoner/enrich": {
    urteil: "EIGENER_BESTAND",
    grund: "arbeitet auf client-geliefertem Text.",
  },
  // --- Kuratorentore: nur Rollen, die Vertrauliches ohnehin sehen dürfen ---------------------
  "GET /api/kos/trash": { urteil: "KURATORENTOR", recht: "users.manage", grund: "Papierkorb." },
  // aufnahme:20260922:gesamt-leserechte (Nacharbeit 14/15): wer einen Space nicht lesen darf,
  // bekommt Liste, Prüfbericht und Export als Leseransicht — ohne Einträge zu verborgenen Objekten
  // und Befunden (auch endgültig gelöschten), ohne Kettenfelder und globale Zählwerte.
  "GET /api/audit": {
    urteil: "PRAEDIKAT",
    grund: "Protokoll; je Eintrag darfSehen über leselage (Ziel, eventId, Nutzlast).",
  },
  // Nacharbeit 20 (Integration main): der Seitenweg (ADMIN-03) über dieselbe Leseransicht.
  "GET /api/audit/seite": {
    urteil: "PRAEDIKAT",
    grund: "Seite über leselage (darfSehen); eingeschränkt nur die eigene Leseransicht.",
  },
  "GET /api/audit/verify": {
    urteil: "PRAEDIKAT",
    grund: "Eingeschränkter Leser: Bericht nur über die eigene Ansicht.",
  },
  "GET /api/audit/export": {
    urteil: "PRAEDIKAT",
    grund: "Volle Kette nur uneingeschränkt; sonst Leseransicht ohne Kettenfelder.",
  },
  "GET /api/audit/ko/:koId/findings": {
    urteil: "KURATORENTOR",
    recht: "ko.validate",
    grund: "Protokoll.",
  },
  "GET /api/model-runs": {
    urteil: "KURATORENTOR",
    recht: "ko.validate",
    grund: "Projektion entfernt actor/subject (model-runs-routes.ts:46).",
  },
  // Aufnahme gesamt-ki-laufprotokoll: nur Zähler und Summen über Läufe (Aufgabe, Status, Token,
  // Kosten) — kein Anfragender, kein Gegenstand, kein Fehlertext, kein Wissensobjekt.
  "GET /api/model-runs/auswertung": {
    urteil: "KEIN_KO_INHALT",
    grund: "nur Laufsummen je Aufgabe/Währung (model-runs-routes.ts:52-68).",
  },
  "GET /api/analytics/expertise": {
    urteil: "KURATORENTOR",
    recht: "ko.assign",
    grund: "Personen-Matching hinter Schalter; ko.assign = controller/admin.",
  },
  "GET /api/admin/funktionen": {
    urteil: "KURATORENTOR",
    recht: "users.manage",
    grund:
      "Admin-Katalog mit redaktionellen Produktbeschreibungen einschließlich geplanter Funktionen.",
  },
  "GET /api/admin/demo-seed": { urteil: "KURATORENTOR", recht: "users.manage", grund: "Admin." },
  // JOB 3277: die Demopaket-Übersicht nennt Beschreibung, Umfang und den GEZÄHLTEN Stand
  // (geladen/bearbeitet) — kein Wissensinhalt, aber Verwaltungswissen über diese Instanz.
  "GET /api/admin/demo-packages": {
    urteil: "KURATORENTOR",
    recht: "users.manage",
    grund: "Admin.",
  },
  // JOB 3277 R2: die Vorschau vor dem Zurücksetzen/Entfernen. Sie gibt — anders als die Übersicht
  // darüber — TITEL von Wissensobjekten aus (je zugeordnetem Objekt Kennung, Art, Lauf, Titel);
  // `KEIN_KO_INHALT` wäre hier also unwahr. Sie ist ausschliesslich über `users.manage` erreichbar,
  // nachgemessen in tests/demopaket-advisor/register-und-tiefer-reset.test.ts (403 ohne das Recht).
  "GET /api/admin/demo-packages/:id/preview": {
    urteil: "KURATORENTOR",
    recht: "users.manage",
    grund: "Admin; Titel zugeordneter Paketobjekte.",
  },
  // P08: im Desktopbetrieb trägt die Auskunft die Firmenreset-Vorschau — nur Mengen und
  // Ablagenamen, kein Inhalt eines Wissensobjekts.
  "GET /api/admin/factory-reset": {
    urteil: "KURATORENTOR",
    recht: "users.manage",
    grund: "Admin; Mengen der Firmenreset-Vorschau.",
  },
  // P08-AC05 (Nacharbeit 4): leitet nur zum SSO-Anbieter um — kein Inhalt eines Wissensobjekts.
  "GET /api/admin/factory-reset/sso/start": {
    urteil: "KURATORENTOR",
    recht: "users.manage",
    grund: "Admin; Umleitung zum SSO-Anbieter.",
  },
  // Aufnahme gesamt-bestandsreset (Nacharbeit 2): die Folgenvorschau. Sie gibt ZAHLEN heraus
  // (Zeilen je Tabelle, Wissensobjekte, Papierkorb, Konten, Begriffe), eine Kennung und den Befund
  // des letzten Laufs — keinen Inhalt eines Wissensobjekts. Das Urteil ist trotzdem das stärkere
  // `KURATORENTOR`, weil die Route `users.manage` fordert und der Sammler das nachmisst.
  "GET /api/admin/bestandsreset": {
    urteil: "KURATORENTOR",
    recht: "users.manage",
    grund: "Admin; Zählungen des Bestands, kein KO-Inhalt.",
  },
  // JOB 4025 (KUNDENBETRIEB-BACKUP): die Sicherungsauskunft. Sie gibt Dateinamen, Zeitstempel,
  // Größen und Prüfsummen aus dem Sicherungsverzeichnis heraus — KEINEN Inhalt eines
  // Wissensobjekts: der Dump wird nie geöffnet, nur `readdir` und `stat` laufen darüber
  // (`admin-routes.ts`, `befundFuer`). Das Urteil ist trotzdem `KURATORENTOR` und nicht
  // `KEIN_KO_INHALT`, und zwar ausdrücklich: es ist das STÄRKERE und nachgeprüfte Urteil — die
  // Route fordert `users.manage`, und der Sammler misst das nach, statt es mir zu glauben. Was sie
  // herausgibt, ist Wissen über die Betriebsumgebung (absoluter Pfad, Sicherungsstand), und das
  // gehört ohnehin nur in Admin-Hände.
  // ADMIN-13: dazu die vier Schutzwege — letzter Backup-Lauf und letzte Restore-Probe (Zahlen,
  // Zeitpunkte, Kennungen aus den Skriptspuren), Export- und Papierkorbstand (Zähler und Zeitpunkte
  // aus Audit und `trashed()`). Weiterhin kein Titel und kein Text eines Wissensobjekts.
  "GET /api/admin/sicherungen": {
    urteil: "KURATORENTOR",
    recht: "users.manage",
    grund:
      "Admin; Dateinamen, Prüfsummen, Lauf-/Drillprotokoll, Export- und Papierkorbzähler — kein KO-Inhalt.",
  },
  // produkt:20261013:produktbudget-anwender-admin: Beträge, Buchungssummen und Änderungsvermerke
  // (Kontokennung, Zeitpunkt) der Produktbudgets — nur mit `users.manage`, kein KO-Inhalt.
  "GET /api/admin/produktbudget": {
    urteil: "KURATORENTOR",
    recht: "users.manage",
    grund: "Admin; Budgetbeträge, Buchungssummen und Änderungsvermerke — kein KO-Inhalt.",
  },
  "PUT /api/admin/produktbudget/:bereich": {
    urteil: "KURATORENTOR",
    recht: "users.manage",
    grund: "Admin; ändert Betrag, Währung oder Zeitraum eines Budgetbereichs — kein KO-Inhalt.",
  },
  "PUT /api/admin/produktbudget/:bereich/konten/:konto": {
    urteil: "KURATORENTOR",
    recht: "users.manage",
    grund: "Admin; Zuweisung eines Kontos (Betrag, Kontokennung) — kein KO-Inhalt.",
  },
  "GET /api/me/produktbudget": {
    urteil: "EIGENER_BESTAND",
    grund: "nur die eigenen Grenzen und die eigene Belegung (user.id) — kein KO-Inhalt.",
  },
  "PUT /api/me/produktbudget/:bereich": {
    urteil: "EIGENER_BESTAND",
    grund:
      "setzt nur das eigene Unterlimit (Konto aus user.id); fremde Angabe 403, kein KO-Inhalt.",
  },
  "GET /api/import/confluence/zugang": {
    urteil: "KURATORENTOR",
    recht: "users.manage",
    grund: "Zugangszustand, Admin.",
  },
  // R-0134 / R-1005: der Betreiberschalter. Nimmt genau ein Ja/Nein entgegen und antwortet mit
  // derselben Zugangsauskunft wie der Leseweg darüber — kein Inhalt eines Wissensobjekts.
  "PUT /api/import/confluence/schalter": {
    urteil: "KURATORENTOR",
    recht: "users.manage",
    grund: "Betreiberschalter (Ja/Nein) + Zugangszustand, Admin.",
  },
  // JOB 4086: dieselbe Auskunft für SharePoint/OneDrive. Sie gibt Schalterzustand, die NAMEN der
  // Umgebungsvariablen und ja/nein je Variable aus — nie einen Wert, nie eine Maske mit Länge und
  // keinen Inhalt eines Wissensobjekts (`services/sharepoint/src/credential-state.ts`).
  "GET /api/import/sharepoint/zugang": {
    urteil: "KURATORENTOR",
    recht: "users.manage",
    grund: "Zugangszustand, Admin.",
  },
  // Frage 6: nur `{ zugeordnet, benutzbar }` des EIGENEN Kontos — keine Laufwerkskennung, kein
  // Dateiname, kein Inhalt eines Wissensobjekts.
  "GET /api/import/sharepoint/testbibliothek": {
    urteil: "KEIN_KO_INHALT",
    grund: "Zwei Ja/Nein über die eigene Testbibliothek (sharepoint-import-routes.ts).",
  },
  // ADMIN-02: der Verbindungstest. Antwortet mit Zeitpunkt, Umfang, Ergebniswort und Dauer — keine
  // Dateinamen, kein Inhalt, kein Wissensobjekt.
  "POST /api/import/sharepoint/verbindungstest": {
    urteil: "KURATORENTOR",
    recht: "users.manage",
    grund: "Verbindungstest (feste Ergebniswörter), Admin.",
  },
  // ADMIN-02: derselbe Verbindungstest für Confluence — feste Ergebniswörter, kein Seiteninhalt.
  "POST /api/import/confluence/verbindungstest": {
    urteil: "KURATORENTOR",
    recht: "users.manage",
    grund: "Verbindungstest (feste Ergebniswörter), Admin.",
  },
  // ADMIN-02: die Importliste. Je Lauf dieselbe Form wie der Einzelweg (`laufNachAussen`):
  // Kennungen, Status, Zeitpunkte, Zähler, Fehlercode — und den Scope der Quelle. Rollentor Admin.
  "GET /api/admin/import/runs": {
    urteil: "KURATORENTOR",
    recht: "users.manage",
    grund: "Laufliste (laufNachAussen), Admin.",
  },
  // R-0170: dieselbe Auskunft für Jira (`services/jira/src/credential-state.ts`) — Namen und
  // ja/nein je Variable, nie ein Wert, kein Inhalt eines Wissensobjekts.
  "GET /api/import/jira/zugang": {
    urteil: "KURATORENTOR",
    recht: "users.manage",
    grund: "Zugangszustand, Admin.",
  },
  "GET /api/reasoner/config": { urteil: "KURATORENTOR", recht: "users.manage", grund: "Admin." },
  "GET /api/reasoner/referenzpruefung": {
    urteil: "KURATORENTOR",
    recht: "users.manage",
    grund: "Admin (REF-03) — Zugänge, Modelle, Zustand; kein Wissensobjekt.",
  },
  "GET /api/library/import/candidates": {
    urteil: "KEIN_KO_INHALT",
    grund: "Import-Kandidaten sind noch keine Wissensobjekte; DTO hält Interna zurück (:63).",
  },
  // JOB 3363 · die Leseübersetzung EINES Kandidaten. DASSELBE Urteil wie die Zeile darüber, und aus
  // demselben Grund: ein Import-Kandidat ist noch kein Wissensobjekt (`koId` ist null, bis jemand
  // annimmt), also gibt diese Route keinen KO-Inhalt aus. Ausgegeben wird der Text der LOKALEN
  // LIEFERUNG (`example-packages/advisor-ict-v1.lokalisierung.json`) zu genau dem Herkunftsanker,
  // den der Kandidat selbst führt — kein Bestandstext, keine Bestandskennung. Die Auflösung setzt
  // ZUERST den geladenen Kandidaten voraus (`kandidaten.findById`); ohne ihn antwortet die Route
  // 404, es gibt also keinen Weg, die Lieferung mit einer frei gewählten Quellkennung zu befragen.
  "GET /api/library/import/candidates/:id/lesevariante/:lang": {
    urteil: "KEIN_KO_INHALT",
    grund:
      "JOB 3363 — Text der lokalen Lieferung zum Anker des Kandidaten; kein Wissensobjekt, keine koId.",
  },
  // --- Gaps: eigener Sichtbarkeitsvertrag ----------------------------------------------------
  // NACHARBEIT 3: eine Wissenslücke ist kein Wissensobjekt. Die Sicht `GapView`
  // (ask/src/gap-visibility.ts) trägt id, Fragetext des Fragenden (geschwärzt für Dritte), Status,
  // Zuständigen, Priorität, Zeitpunkt, Sprache — kein Feld und keine Kennung eines Wissensobjekts.
  // Der Schutz des FRAGETEXTS bleibt `redactGapForViewer` (Eigentum/Zuständigkeit).
  "GET /api/gaps": {
    urteil: "KEIN_KO_INHALT",
    grund: "GapView ohne Wissensobjekt-Feld; Fragetext redigiert durch redactGapForViewer.",
  },
  "GET /api/gaps/summary": { urteil: "KEIN_KO_INHALT", grund: "Zähler, keine Fragetexte." },
  // R-1663 / R-2178: gibt Titel der Objekte aus, auf denen die Spuren einer Person liegen — also
  // KO-Inhalt. Die Grundmenge läuft durch `sichtbarkeitsfilterFuer` (und `dropConfidential`) im
  // AskService, bevor gezählt wird; dazu Schalter `expertMatching` und `ko.assign`.
  "GET /api/gaps/:id/ansprechpartner": {
    urteil: "PRAEDIKAT",
    grund:
      "R-2178 — sichtbarkeitsfilterFuer über der Objektgrundlage, Titel nur sichtbarer Objekte.",
  },
  // produkt:20261010:wissenskreislauf-schliessen: die Vorgangssicht nennt Titel, Fassung und
  // Prüfstand des verknüpften Entwurfs bzw. Ergebnisses — nur, wenn `sichtbarkeitsfilterFuer` des
  // Betrachters es heute erlaubt (`beteiligterAus` → `AskService.gapVorgang`), sonst
  // `{ zugaenglich: false }`. Die Schreibschritte antworten mit derselben Sicht.
  "GET /api/gaps/:id/vorgang": {
    urteil: "PRAEDIKAT",
    grund: "Vorgangssicht — Ergebnis/Entwurf nur über sichtbarkeitsfilterFuer des Betrachters.",
  },
  "POST /api/gaps/:id/uebergeben": {
    urteil: "PRAEDIKAT",
    grund: "Übergabe durch Fragende; Antwort ist die Vorgangssicht (sichtbarkeitsfilterFuer).",
  },
  "POST /api/gaps/:id/rueckfrage": {
    urteil: "PRAEDIKAT",
    grund: "Rückfrage der zuständigen Person; Antwort ist die Vorgangssicht.",
  },
  "POST /api/gaps/:id/rueckfrage/:rueckfrageId/antwort": {
    urteil: "PRAEDIKAT",
    grund: "Antwort eines Fragenden; Antwort ist die Vorgangssicht.",
  },
  "POST /api/gaps/:id/entwurf": {
    urteil: "PRAEDIKAT",
    grund: "Verknüpfung nur mit einem für den Handelnden sichtbaren Eintrag; Vorgangssicht.",
  },
  "POST /api/gaps/:id/abschliessen": {
    urteil: "PRAEDIKAT",
    grund: "Fachlicher Abschluss nur mit für den Handelnden sichtbarem, nutzbarem Eintrag.",
  },
  // --- Entwürfe: eigener Bestand, nach Eigentümer begrenzt -----------------------------------
  // Pool-Auftrag (R-2099): dazu kommen Entwürfe, die ihr Autor BEWUSST in den gemeinsamen Pool
  // gegeben hat — Entwürfe, keine Wissensobjekte; entschieden von derselben einen Regel
  // (`entwurfSichtbarFuer`), die auch den Anhang-Leseweg trägt.
  "GET /api/drafts": {
    urteil: "EIGENER_BESTAND",
    grund: "visibleDraftsFor — Eigentümerlogik plus bewusst geteilter Pool.",
  },
  "GET /api/drafts/:id": { urteil: "EIGENER_BESTAND", grund: "requireVisibleDraft." },
  // BPA-02: die Vorschau wertet nur die eingesandten Zellen aus; der Quellenabgleich liest
  // ausschliesslich die eigenen Entwürfe (`listDraftsForResume(user.id)`, ohne Pool).
  "POST /api/technische-daten/vorschau": {
    urteil: "KEIN_KO_INHALT",
    grund: "Auswertung des eingesandten Abschnitts (technische-daten-routes.ts), kein Bestand.",
  },
  // Nacharbeit 3: der Abgleich nennt zusätzlich Wissensobjekte aus derselben Quelle — nur die, die
  // `darfSehen` dem Fragenden öffnet (Prädikat im Helfer `abgleichen`, den die Registrierung ruft).
  // BPA-02 Nacharbeit 3: die Übernahme legt einen EIGENEN Entwurf an; steht dieselbe Fassung schon
  // als Wissensobjekt im Bestand, nennt sie dessen Kennung — nur, wenn `darfSehen` es öffnet.
  "POST /api/technische-daten/uebernahme": {
    urteil: "PRAEDIKAT",
    grund: "eigener Entwurf; vorhandenes Wissensobjekt nur nach darfSehen (Kennung, Fassung).",
  },
  "POST /api/technische-daten/quellenabgleich": {
    urteil: "PRAEDIKAT",
    grund: "darfSehen je Wissensobjekt; Entwürfe nur listDraftsForResume(user.id).",
  },
  // JOB 3668 (Entwurfs-Papierkorb): derselbe Bestand, dieselbe Eigentümerlogik — nur die gelöschten
  // Entwürfe. Zweifach begrenzt: die Ablage lädt fremde gar nicht erst (`listTrashed(user.id)`), und
  // `canSeeDraft` entscheidet danach noch einmal. Ein Entwurf ist ohnehin kein Wissensobjekt; was
  // hier herausgeht, hat der Fragende selbst geschrieben.
  "GET /api/drafts/trash": {
    urteil: "EIGENER_BESTAND",
    grund: "listTrashed(user.id) + canSeeDraft — dieselbe Eigentümerlogik wie GET /api/drafts.",
  },
  // JOB 1171 D1: die ableitende Auskunft. Zweifach begrenzt — derselbe Torwächter wie die
  // Einzelroute darüber, UND ihre Antwort trägt gar keinen Inhalt: `{ art, herkunft }` sind eine
  // Kennung und Feldnamen (`payload.title`, `anchorsMissing`), kein Titel, keine Kernaussage,
  // kein Body. Beurteilt nach dem strengeren der beiden Gründe.
  "GET /api/drafts/:id/naechster-schritt": {
    urteil: "EIGENER_BESTAND",
    grund: "requireVisibleDraft (capture-routes.ts) — und die Antwort führt nur Feldnamen.",
  },
  // R-1133: Entwürfe, keine Wissensobjekte. Der gefragte über requireVisibleDraft, jeder Treffer
  // über canSeeDraft — die Antwort trägt Kennung und Titel nur sichtbarer Entwürfe.
  "GET /api/drafts/:id/gleicher-inhalt": {
    urteil: "EIGENER_BESTAND",
    grund: "requireVisibleDraft + canSeeDraft je Treffer (capture-routes.ts).",
  },
  "GET /api/me/impact": { urteil: "EIGENER_BESTAND", grund: "vier eigene Zähler (impact.ts:88)." },
  // Autorenübergabe-Auftrag K3: Zahl der an mich zurückgegebenen Entwürfe, über derselben
  // sichtbaren Grundmenge wie `GET /api/kos` gerechnet.
  "GET /api/me/returned-tasks/summary": {
    urteil: "PRAEDIKAT",
    grund: "K3 — sichtbareFuer + sqlSichtbarkeitFuer über der Grundmenge, nur die Zahl.",
  },
  // Autorenübergabe-Auftrag (R-0961): die wartenden Übergaben — Kennung, Grund, Dringlichkeit.
  "GET /api/me/author-transfers": {
    urteil: "KURATORENTOR",
    recht: "users.manage",
    grund: "R-0961 — wartende Autorenübergaben (koId, grund, kritisch); Admin.",
  },
  "GET /api/me/author-transfers/summary": {
    urteil: "KURATORENTOR",
    recht: "users.manage",
    grund: "R-0961 — nur die Zahl der wartenden Autorenübergaben; Admin.",
  },
  "GET /api/me/returned-tasks": {
    urteil: "PRAEDIKAT",
    grund: "K3 — dieselbe Auswahl als Liste { koId, at, verdict }, nur eigene sichtbare Objekte.",
  },
  // Betroffenenrechte (datenschutz-routes.ts). Die Auskunft gibt die EIGENEN Beiträge immer aus
  // (Kommentartext, Fragetext, Entwurf) — den TITEL eines Objekts nur, wenn der Betrachter es heute
  // sehen darf: `sichtbarkeitsfilterFuer` des Betrachters geht unbedingt in die Zusammenstellung.
  // Nacharbeit 16 (Befund ben): die Route BILDET den Filter nur; ANGEWENDET wird er im Dienst
  // (`erstelleSelbstauskunft`, Bildung von `titelVon`). Deshalb DIENST_FILTERT mit Kette und
  // Filterstelle — nachgeprüft werden Übergabe, Unversehrtheit und Aufruf im Dienst, nicht nur der
  // Fabrikaufruf in der Route.
  "GET /api/me/daten": {
    urteil: "DIENST_FILTERT",
    entscheidung: "sichtbarkeitsfilterFuer",
    kette: [
      {
        datei: "services/app/src/selbstauskunft.ts",
        funktion: "erstelleSelbstauskunft",
        filter: { index: 2 },
      },
    ],
    anwendung: "sichtbar",
    grund: "Selbstauskunft — Objekttitel nur, wo sichtbar(k) des Betrachters (selbstauskunft.ts).",
  },
  "GET /api/datenschutz/auskunft/:nutzerId": {
    urteil: "DIENST_FILTERT",
    entscheidung: "sichtbarkeitsfilterFuer",
    kette: [
      {
        datei: "services/app/src/selbstauskunft.ts",
        funktion: "erstelleSelbstauskunft",
        filter: { index: 2 },
      },
    ],
    anwendung: "sichtbar",
    grund: "Auskunft durch die Verwaltung — Objekttitel nur, wo sichtbar(k) der Verwaltung.",
  },
  "GET /api/me/loeschantrag": {
    urteil: "EIGENER_BESTAND",
    grund: "Die eigenen Löschanträge (loeschantraege.ts, vonNutzer).",
  },
  "POST /api/me/loeschantrag": {
    urteil: "EIGENER_BESTAND",
    grund: "Antwort ist der eigene neue Antrag.",
  },
  "POST /api/me/loeschantrag/:id/zurueckziehen": {
    urteil: "EIGENER_BESTAND",
    grund: "Nur der eigene Antrag; ein fremder ist 404.",
  },
  "GET /api/livewall/consent": {
    urteil: "EIGENER_BESTAND",
    grund: "nur die eigene Namenszustimmung als Wahrheitswert (livewall-routes.ts, user.id).",
  },
  "PUT /api/livewall/consent": {
    urteil: "EIGENER_BESTAND",
    grund: "setzt/widerruft nur die eigene Namenszustimmung, Antwort nur der Wahrheitswert.",
  },
  "PUT /api/livewall/photo": {
    urteil: "EIGENER_BESTAND",
    grund: "hinterlegt nur das eigene Foto (user.id), Antwort nur der Wahrheitswert.",
  },
  "DELETE /api/livewall/photo": {
    urteil: "EIGENER_BESTAND",
    grund: "löscht nur das eigene Foto (user.id), Antwort nur der Wahrheitswert.",
  },
  "GET /api/me/gedaechtnis": {
    urteil: "EIGENER_BESTAND",
    grund: "nur die eigenen Gedächtniseinträge (gedaechtnis-routes.ts, user.id); kein KO-Inhalt.",
  },
  "POST /api/me/gedaechtnis": {
    urteil: "EIGENER_BESTAND",
    grund: "legt nur einen eigenen Eintrag an; die Antwortkennung muss eine eigene sein.",
  },
  "DELETE /api/me/gedaechtnis/:id": {
    urteil: "EIGENER_BESTAND",
    grund: "löscht nur einen eigenen Eintrag (user.id), fremd und unbekannt antworten 404.",
  },
  "DELETE /api/me/gedaechtnis": {
    urteil: "EIGENER_BESTAND",
    grund: "löscht nur das eigene Gedächtnis (user.id), Antwort nur die Zahl.",
  },
  "GET /api/me/klara/gespraech": {
    urteil: "EIGENER_BESTAND",
    grund: "nur das eigene zuletzt geführte Klara-Gespräch (klara-gespraech-routes.ts, user.id).",
  },
  "GET /api/me/assistenz": {
    urteil: "EIGENER_BESTAND",
    grund:
      "nur das eigene Assistenzprofil (assistenz-profil-routes.ts, user.id); fremde Kennung 403.",
  },
  "PUT /api/me/assistenz": {
    urteil: "EIGENER_BESTAND",
    grund: "ändert nur das eigene Assistenzprofil (user.id); fremde Kennung 403, kein KO-Inhalt.",
  },
  // produkt:20261008:klara-eigeninitiative — Unterstützungsmodus und ruhende Hinweise.
  "GET /api/me/assistenz/eigeninitiative": {
    urteil: "EIGENER_BESTAND",
    grund:
      "nur Modus und Hinweisschlüssel des eigenen Assistenzprofils (assistenz-profil-routes.ts, " +
      "user.id); fremde Kennung 403, kein KO-Inhalt.",
  },
  "PUT /api/me/assistenz/eigeninitiative": {
    urteil: "EIGENER_BESTAND",
    grund: "ändert nur den eigenen Modus (user.id); fremde Kennung 403, kein KO-Inhalt.",
  },
  "POST /api/me/assistenz/eigeninitiative/hinweise": {
    urteil: "EIGENER_BESTAND",
    grund: "legt nur eigene Hinweisschlüssel ab (user.id); fremde Kennung 403, kein KO-Inhalt.",
  },
  // produkt:20261012:klara-setup-shortcuts-umsetzung — die eigenen Klara-Tastenkürzel.
  "GET /api/me/assistenz/tastenkuerzel": {
    urteil: "EIGENER_BESTAND",
    grund:
      "nur die Kürzelbelegung des eigenen Assistenzprofils (assistenz-profil-routes.ts, user.id); " +
      "fremde Kennung 403, kein KO-Inhalt.",
  },
  "PUT /api/me/assistenz/tastenkuerzel": {
    urteil: "EIGENER_BESTAND",
    grund: "ändert nur die eigenen Kürzel (user.id); fremde Kennung 403, kein KO-Inhalt.",
  },
  // produkt:20261012:klara-ocr-fundstellen-korrekturen — der eigene berichtigte Bildtext.
  "GET /api/me/assistenz/bildkorrekturen": {
    urteil: "EIGENER_BESTAND",
    grund:
      "nur die Bildberichtigungen des eigenen Assistenzprofils (assistenz-profil-routes.ts, " +
      "user.id); fremde Kennung 403, kein KO-Inhalt.",
  },
  "PUT /api/me/assistenz/bildkorrekturen": {
    urteil: "EIGENER_BESTAND",
    grund:
      "ändert nur die eigenen Bildberichtigungen (user.id) und nur mit ko.create; fremde " +
      "Kennung 403, kein KO-Inhalt.",
  },
  // produkt:20261011:assistenz-skills-werkzeuge — die Fähigkeiten der eigenen Assistenz.
  "GET /api/me/faehigkeiten": {
    urteil: "EIGENER_BESTAND",
    grund:
      "Fähigkeitsverträge der Instanz und die eigenen Vormerkungen aus dem eigenen Assistenzprofil " +
      "(assistenz-faehigkeiten-routes.ts, user.id); kein KO-Inhalt.",
  },
  "POST /api/me/faehigkeiten/vormerkungen": {
    urteil: "EIGENER_BESTAND",
    grund: "schreibt nur eigene Vormerkungen (user.id); fremde Kontoangabe 403, kein KO-Inhalt.",
  },
  "POST /api/me/faehigkeiten/vormerkungen/:id/deaktivieren": {
    urteil: "EIGENER_BESTAND",
    grund: "deaktiviert nur eigene Vormerkungen (user.id); kein KO-Inhalt.",
  },
  "POST /api/me/faehigkeiten/vorschau": {
    urteil: "EIGENER_BESTAND",
    grund:
      "Bindung des eigenen Auftrags; Kontextobjekte lädt ladeKontext (assistenz-faehigkeiten-" +
      "anbindung.ts) nur über darfSehen und gibt davon nur Kennung, Fassung und Stufe zurück — " +
      "verborgen oder fehlend ergibt 404 ohne Hinweis auf das Objekt.",
  },
  "POST /api/me/faehigkeiten/auftraege": {
    urteil: "EIGENER_BESTAND",
    grund:
      "wie die Vorschau; das Ergebnis sind Treffer des Werkzeugs (Titel, Adresse, Auszug), kein " +
      "Bestand. Vor jeder Ausführung prüft produktKontextPruefung Konto und Kontext über darfSehen.",
  },
  "GET /api/me/faehigkeiten/auftraege": {
    urteil: "EIGENER_BESTAND",
    grund:
      "nur die eigenen Aufträge aus dem eigenen Assistenzprofil (user.id); jedes Ergebnis erst nach " +
      "aktueller Rechteprüfung (FaehigkeitsAusfuehrung.sicht → produktKontextPruefung → darfSehen).",
  },
  "GET /api/me/faehigkeiten/auftraege/:id": {
    urteil: "EIGENER_BESTAND",
    grund: "ein eigener Auftrag (user.id), Ergebnis wie in der Liste erst nach Rechteprüfung.",
  },
  "POST /api/me/faehigkeiten/auftraege/:id/abbrechen": {
    urteil: "EIGENER_BESTAND",
    grund: "bricht nur einen eigenen laufenden Auftrag ab (Schlüssel aus user.id); kein KO-Inhalt.",
  },
  "POST /api/me/klara/gespraeche": {
    urteil: "EIGENER_BESTAND",
    grund: "legt nur ein eigenes Gespräch an; der Objektbezug kommt vom Bildschirm der Person.",
  },
  "GET /api/me/klara/gespraeche/:id": {
    urteil: "EIGENER_BESTAND",
    grund: "nur ein eigenes Gespräch (user.id), fremd und unbekannt antworten 404.",
  },
  "POST /api/me/klara/gespraeche/:id/nachrichten": {
    urteil: "EIGENER_BESTAND",
    grund: "hängt an ein eigenes Gespräch an; eine Antwortkennung muss eine eigene Antwort sein.",
  },
  "PUT /api/me/klara/gespraeche/:id/schritt": {
    urteil: "EIGENER_BESTAND",
    grund: "setzt den letzten Schritt eines eigenen Gesprächs, fremd und unbekannt 404.",
  },
  "PUT /api/me/klara/gespraeche/:id/einwilligung": {
    urteil: "EIGENER_BESTAND",
    grund: "Einwilligung nur für ein eigenes Gespräch, fremd und unbekannt 404.",
  },
  "DELETE /api/me/klara/gespraeche/:id": {
    urteil: "EIGENER_BESTAND",
    grund: "löscht nur ein eigenes Gespräch (user.id), Antwort nur die Zahl.",
  },
  // produkt:20261010:klara-office-mac-maskottchen (BPA-01 nacharbeit-19: aus ff96149e übernommen).
  "POST /api/me/klara/begleiter/adapter": {
    urteil: "EIGENER_BESTAND",
    grund: "meldet ein eigenes Word-Fenster an (user.id); Antwort nur Kennung und Frist.",
  },
  "PUT /api/me/klara/begleiter/adapter/:instanz": {
    urteil: "EIGENER_BESTAND",
    grund: "nur ein eigenes angemeldetes Fenster; zurück nur die für es beauftragten Aktionen.",
  },
  "DELETE /api/me/klara/begleiter/adapter/:instanz": {
    urteil: "EIGENER_BESTAND",
    grund: "meldet nur ein eigenes Fenster ab (user.id), Antwort nur wahr/falsch.",
  },
  "GET /api/me/klara/begleiter/kontext": {
    urteil: "EIGENER_BESTAND",
    grund: "nur die eigenen Word-Fenster und deren Auswahl (klara-begleiter-routes.ts, user.id).",
  },
  "POST /api/me/klara/begleiter/adapter/:instanz/aktionen": {
    urteil: "EIGENER_BESTAND",
    grund: "beauftragt nur ein eigenes, aktives Fenster; fremd und unbekannt antworten 404.",
  },
  "GET /api/me/klara/begleiter/sitzung": {
    urteil: "EIGENER_BESTAND",
    grund: "nur Kennung und Sitzungsfingerabdruck der eigenen Anmeldung (user.id); kein KO-Inhalt.",
  },
  // produkt:20261011:assistenz-programmadapter (BPA-01 nacharbeit-19: aus 345b4467 übernommen).
  "GET /api/klara/programme": {
    urteil: "EIGENER_BESTAND",
    grund:
      "Fähigkeitsübersicht je Programm plus Name/Avatar des eigenen Assistenzprofils " +
      "(programmadapter-routes.ts, user.id); kein KO-Inhalt.",
  },
  "POST /api/klara/programme/verbinden": {
    urteil: "EIGENER_BESTAND",
    grund: "Gesiegelte Bindung aus dem eigenen Ziel und der eigenen Sitzung; kein KO-Inhalt.",
  },
  "POST /api/klara/programme/wirkung": {
    urteil: "EIGENER_BESTAND",
    grund: "Ergebnis der Zielprüfung über das eingereichte Ziel; kein KO-Inhalt.",
  },
  "POST /api/klara/programme/finder": {
    urteil: "EIGENER_BESTAND",
    grund: "Upload der selbst gewählten Datei — owner aus der Anmeldung, Antwort nur Herkunft.",
  },
  "GET /api/klara/programme/finder/:objektId": {
    urteil: "EIGENER_BESTAND",
    grund:
      "Herkunft der EIGENEN Aufnahme (lifecycle.owner === user.id), sonst 404; kein KO-Inhalt.",
  },
  "POST /api/klara/programme/bedienungshilfe": {
    urteil: "EIGENER_BESTAND",
    grund: "Gibt nur die eingereichte Markierung und eigenen, gesiegelten Kontext zurück.",
  },
  // Klara 11: eigener berechtigter Kalenderanschluss.
  "GET /api/me/klara/kalender": {
    urteil: "EIGENER_BESTAND",
    grund: "eigene Anbindungen (user.id) und der eigene verbundene Kalender, kein Wissensobjekt.",
  },
  "POST /api/me/klara/kalender/anbindungen": {
    urteil: "EIGENER_BESTAND",
    grund: "legt eine eigene Anbindung an (user.id); Antwort ist die Anbindung selbst.",
  },
  "GET /api/me/klara/kalender/anbindungen/:id/termine": {
    urteil: "EIGENER_BESTAND",
    grund: "liest nur den Zielkalender einer eigenen Anbindung, fremd und unbekannt 404.",
  },
  "POST /api/me/klara/kalender/anbindungen/:id/termine": {
    urteil: "EIGENER_BESTAND",
    grund: "trägt einen eigenen Termin ein; ein eigener Kalendereintrag nur mit heutigen Rechten.",
  },
  "GET /api/me/klara/kalender/anbindungen/:id/zuordnungen": {
    urteil: "EIGENER_BESTAND",
    grund: "Zuordnungen einer eigenen Anbindung (user.id), fremd und unbekannt 404.",
  },
  "POST /api/me/klara/kalender/anbindungen/:id/abgleich": {
    urteil: "EIGENER_BESTAND",
    grund: "gleicht nur Zuordnungen einer eigenen Anbindung ab; Antwort Stände und Schlüssel.",
  },
  "POST /api/me/klara/kalender/zuordnungen/:schluessel/loeschvorschau": {
    urteil: "EIGENER_BESTAND",
    grund: "liest Ziel und Fassung einer eigenen Zuordnung, fremd und unbekannt 404.",
  },
  "POST /api/me/klara/kalender/zuordnungen/:schluessel/loeschen": {
    urteil: "EIGENER_BESTAND",
    grund: "löscht nur über eine eigene Zuordnung mit gesehener Fassung, fremd und unbekannt 404.",
  },
  "POST /api/me/klara/kalender/zuordnungen/:schluessel/entscheidung": {
    urteil: "EIGENER_BESTAND",
    grund: "Entscheidung an einer eigenen Zuordnung, fremd und unbekannt 404.",
  },
  "GET /api/me/klara/kalender/lauf": {
    urteil: "EIGENER_BESTAND",
    grund: "Laufstand aus den eigenen Zuordnungen (user.id); nur ein Zustandswort.",
  },
  // produkt:20261010:klara-eigener-kalender (AW-16). LESEURTEIL: persönliche Einträge nur des eigenen
  // Kontos, Teameinträge nur der HEUTIGEN Teams (eigener-kalender.ts, `zugriff`/`ansicht`). Der Text
  // eines aus einem Wissensobjekt abgeleiteten Eintrags steht nur unter `quelleLesbar` — in der App
  // `darfSehen` (build-app.ts, Registrierung `eigenerKalenderRoutes`); sonst Titel/Notiz `null`.
  "GET /api/me/kalender": {
    urteil: "EIGENER_BESTAND",
    grund:
      "eigene und heutige Teameinträge (eigener-kalender.ts `ansicht`); Quelltext nur unter darfSehen.",
  },
  "PUT /api/me/kalender/einstellungen": {
    urteil: "EIGENER_BESTAND",
    grund: "setzt nur die eigene Sichtwahl (user.id); Antwort ist die Wahl selbst.",
  },
  "POST /api/me/kalender/eintraege": {
    urteil: "EIGENER_BESTAND",
    grund: "legt einen eigenen Eintrag an; eine Wissensquelle nur, wenn darfSehen sie zulässt.",
  },
  "GET /api/me/kalender/eintraege/:id": {
    urteil: "EIGENER_BESTAND",
    grund:
      "eigener/heutiger Teameintrag (`zugriff`), fremd und unbekannt 404; Quelltext geschützt.",
  },
  "PUT /api/me/kalender/eintraege/:id": {
    urteil: "EIGENER_BESTAND",
    grund: "ändert nur einen erreichbaren Eintrag; bei entzogener Quelle 409 statt Text.",
  },
  "DELETE /api/me/kalender/eintraege/:id": {
    urteil: "EIGENER_BESTAND",
    grund: "löscht nur einen erreichbaren Eintrag mit heutigem Steuerrecht, Antwort nur die Zahl.",
  },
  "POST /api/me/kalender/eintraege/:id/folgen": {
    urteil: "EIGENER_BESTAND",
    grund: "nur Zahlen und Schlüssel zu einem erreichbaren Eintrag; schreibt nichts.",
  },
  "POST /api/me/kalender/eintraege/:id/aktionen": {
    urteil: "EIGENER_BESTAND",
    grund: "Aktion an einem erreichbaren Eintrag mit heutigen Rechten; Antwort wie GET.",
  },
  // produkt:20261011:assistenz-ki-arbeitsbegleitung (BPA-13): die KI-Aufträge lesen Titel und
  // Inhalt von Wissensobjekten in Paket und Prompt. Jede Registrierung bildet dafür die EINE
  // Entscheidung (`sichtbarkeitsfilterFuer(user)`) und reicht sie an den Dienst; der Prompt geht
  // nur hinaus, solange die frische Prüfung des Pakets trägt (ki-arbeitsbegleitung-dienst.ts).
  "GET /api/me/klara/ki-faehigkeiten": {
    urteil: "KEIN_KO_INHALT",
    grund: "nur Fähigkeiten, Adapter und Freigabelage (ki-arbeitsbegleitung-routes.ts), kein KO.",
  },
  "POST /api/me/klara/ki-verbindung/:anbieter/pruefen": {
    urteil: "KEIN_KO_INHALT",
    grund: "Anbieterprobe ohne Wissensobjekt; Antwort nur ok und Probendetail.",
  },
  "GET /api/me/klara/gespraeche/:id/ki-auftraege": {
    urteil: "PRAEDIKAT",
    grund: "BPA-13 — sichtbarkeitsfilterFuer je Quelle; Prompt nur bei aktuellem Paket.",
  },
  "POST /api/me/klara/gespraeche/:id/ki-auftraege": {
    urteil: "PRAEDIKAT",
    grund: "BPA-13 — Paket nur aus Quellen, die sichtbarkeitsfilterFuer zulässt.",
  },
  "POST /api/me/klara/gespraeche/:id/ki-auftraege/:jobId/uebergabe": {
    urteil: "PRAEDIKAT",
    grund: "BPA-13 — vor jeder Übergabe frische Prüfung mit sichtbarkeitsfilterFuer.",
  },
  "POST /api/me/klara/gespraeche/:id/ki-auftraege/:jobId/ergebnis": {
    urteil: "PRAEDIKAT",
    grund: "BPA-13 — Sicht des Auftrags mit sichtbarkeitsfilterFuer neu geprüft.",
  },
  "POST /api/me/klara/gespraeche/:id/ki-auftraege/:jobId/unterbrechen": {
    urteil: "PRAEDIKAT",
    grund: "BPA-13 — Sicht des Auftrags mit sichtbarkeitsfilterFuer neu geprüft.",
  },
  "POST /api/me/klara/gespraeche/:id/ki-auftraege/:jobId/stopp": {
    urteil: "PRAEDIKAT",
    grund: "BPA-13 — Sicht des Auftrags mit sichtbarkeitsfilterFuer neu geprüft.",
  },
  "POST /api/me/klara/gespraeche/:id/ki-auftraege/:jobId/freigabe-schliessen": {
    urteil: "PRAEDIKAT",
    grund: "BPA-13 — Sicht des Auftrags mit sichtbarkeitsfilterFuer neu geprüft.",
  },
  "POST /api/me/klara/gespraeche/:id/ki-auftraege/:jobId/neu-binden": {
    urteil: "PRAEDIKAT",
    grund: "BPA-13 — neues Paket nur aus Quellen, die sichtbarkeitsfilterFuer zulässt.",
  },
  "POST /api/me/klara/gespraeche/:id/ki-auftraege/:jobId/codex": {
    urteil: "PRAEDIKAT",
    grund: "BPA-13 — Codex-Wirkung erst nach frischer Prüfung mit sichtbarkeitsfilterFuer.",
  },
  "POST /api/me/klara/gespraeche/:id/ki-vergleich": {
    urteil: "PRAEDIKAT",
    grund: "BPA-13 — Vergleich nur über eigene Aufträge; Sicht mit sichtbarkeitsfilterFuer.",
  },
  // produkt:20261011:assistenz-browser-aktionen (BPA-03): Browseraufträge liegen IM eigenen
  // Gespräch (Konto aus der Anmeldung, fremd und unbekannt 404). Sie lesen kein Wissensobjekt; die
  // Antwort ist der eigene Auftrag (Beschriftungen aus dem Seitenprofil, Stände, Kennungen).
  "POST /api/me/klara/browser-auftraege": {
    urteil: "EIGENER_BESTAND",
    grund: "legt einen eigenen Browserauftrag an; Antwort ist dieser Auftrag, kein Objektinhalt.",
  },
  "GET /api/me/klara/browser-auftraege": {
    urteil: "EIGENER_BESTAND",
    grund: "nur die Browseraufträge des eigenen aktuellen Gesprächs (user.id).",
  },
  "GET /api/me/klara/browser-auftraege/:id": {
    urteil: "EIGENER_BESTAND",
    grund: "ein eigener Browserauftrag; fremd und unbekannt 404.",
  },
  "POST /api/me/klara/browser-auftraege/:id/takt": {
    urteil: "EIGENER_BESTAND",
    // Datenfluss am Draht belegt (produktweg-routen Q1): der nächste Befehl trägt nur Werte aus dem
    // Wortlaut der Person, Namen aus dem Seitenprofil und vorher Gelesenes derselben Seite.
    grund:
      "eigener Lauf derselben Anmeldung; Antwort eigener Auftrag und nächster Befehl, kein Objektinhalt.",
  },
  "POST /api/me/klara/browser-auftraege/:id/steuerung": {
    urteil: "EIGENER_BESTAND",
    grund: "steuert einen eigenen Lauf derselben Anmeldung; Antwort eigener Auftrag.",
  },
  // produkt:20261008:klara-aktionen (Klara 05): die Aufträge liegen IM eigenen Gespräch. Titel und
  // Kennungen darin hat die Person selbst auf ihrem Bildschirm gewählt; kein Weg liest ein Objekt.
  "GET /api/me/klara/gespraeche/:id/auftraege": {
    urteil: "EIGENER_BESTAND",
    grund: "nur die Aufträge eines eigenen Gesprächs (user.id), fremd und unbekannt 404.",
  },
  "POST /api/me/klara/gespraeche/:id/auftraege": {
    urteil: "EIGENER_BESTAND",
    grund: "legt einen Auftrag im eigenen Gespräch an; Antwort ist dieser Auftrag.",
  },
  "POST /api/me/klara/gespraeche/:id/auftraege/:auftragId/fassungen": {
    urteil: "EIGENER_BESTAND",
    grund: "engt die Grenze eines eigenen Auftrags ein; fremd und unbekannt 404.",
  },
  "PUT /api/me/klara/gespraeche/:id/auftraege/:auftragId/schritte/:schluessel": {
    urteil: "EIGENER_BESTAND",
    grund: "meldet einen Schritt eines eigenen Auftrags; liest kein Wissensobjekt.",
  },
  "PUT /api/me/klara/gespraeche/:id/auftraege/:auftragId/abbruch": {
    urteil: "EIGENER_BESTAND",
    grund: "bricht einen eigenen Auftrag ab; fremd und unbekannt 404.",
  },
  // Nacharbeit 2: der Server führt den Planschritt über die vorhandenen Türen mit der Anmeldung der
  // Person aus (klara-ausfuehrung.ts). Die Antwort trägt nur den eigenen Auftrag: Kennungen, Stände
  // und die Titel, die die Person im Auftrag selbst gewählt hat — kein neu gelesener Objektinhalt.
  "POST /api/me/klara/gespraeche/:id/auftraege/:auftragId/schritte/:schluessel/ausfuehrung": {
    urteil: "EIGENER_BESTAND",
    grund:
      "führt einen eigenen Planschritt aus; Antwort ist der eigene Auftrag (klara-ausfuehrung.ts).",
  },
  "POST /api/me/klara/gespraeche/:id/auftraege/:auftragId/schritte/:schluessel/ruecknahme": {
    urteil: "EIGENER_BESTAND",
    grund:
      "nimmt einen eigenen gespeicherten Schritt mit Standvergleich zurück; Antwort eigener Auftrag.",
  },
  // produkt:20261010:assistenz-aktionen-verlauf-ruecknahme: die eigenen Protokolleinträge EINES
  // eigenen Auftrags — Kennungen, Aktionen, Stände (Fassungszeiten); nie Titel oder Inhalt.
  "GET /api/me/klara/gespraeche/:id/auftraege/:auftragId/protokoll": {
    urteil: "EIGENER_BESTAND",
    grund:
      "nur Einträge des eigenen Kontos zum eigenen Auftrag (klara-auftrag:<id>); fremd/unbekannt 404.",
  },
  // --- Kein Inhalt eines Wissensobjekts ------------------------------------------------------
  "GET /health": { urteil: "KEIN_KO_INHALT", grund: "Betriebszustand." },
  "GET /api/ai-status": { urteil: "KEIN_KO_INHALT", grund: "Modellzustand." },
  "GET /api/reasoner/status": { urteil: "KEIN_KO_INHALT", grund: "Modellzustand." },
  // R-0599: Modus, Anbieter und Herkunft des arbeitenden KI-Zugangs — Konfigurationslage, kein KO.
  "GET /api/ki-lage": { urteil: "KEIN_KO_INHALT", grund: "KI-Lage (Modus, Anbieter, Herkunft)." },
  "GET /api/features": { urteil: "KEIN_KO_INHALT", grund: "Schalter als Ja/Nein." },
  // R-1064: Supportweg der Installation — Zustand, geprüftes Ziel und Beschriftung aus zwei
  // Betreiberwerten (support-routes.ts:119), kein Feld aus einem Wissensobjekt.
  "GET /api/support": {
    urteil: "KEIN_KO_INHALT",
    grund:
      "R-1064 — Supportkontakt der Instanz aus der Umgebung (support-routes.ts), kein Bestand.",
  },
  // JOB 3510 · die Markenwahl. Beide Wege geben ausschließlich die Darstellungslage der Instanz
  // aus: Profilname, `aktiv`, Änderungszahl und — nur bei eingeschalteter Wahl — Markenname, zwei
  // Logofarben und der Pfad des mitgelieferten Logos (`branding-settings.ts`, BRANDING_PROFILE).
  // Kein Feld dieser Antworten stammt aus einem Wissensobjekt; die Ablage kennt den Bestand nicht.
  "GET /api/branding": {
    urteil: "KEIN_KO_INHALT",
    grund: "JOB 3510 — Erscheinungsbild der Instanz (branding-routes.ts), kein Bestand.",
  },
  "GET /api/admin/produktwissen": {
    urteil: "KEIN_KO_INHALT",
    grund:
      "produktwissen-routes: Nur der gebundene Eigentümer erhält Installationsmetadaten und die Kontenauswahl.",
  },
  "PUT /api/admin/produktwissen/paket": {
    urteil: "KEIN_KO_INHALT",
    grund:
      "produktwissen-routes: Nur der Eigentümer hinterlegt die attestierte Datei. Die Antwort enthält ausschließlich SHA und Anzahl.",
  },
  "PUT /api/admin/produktwissen/leser": {
    urteil: "KEIN_KO_INHALT",
    grund:
      "produktwissen-routes: Der an die Installation gebundene Eigentümer weist aktive lokale Konten zu; die Antwort bestätigt den Schreibvorgang.",
  },
  "POST /api/admin/produktwissen/laden": {
    urteil: "KEIN_KO_INHALT",
    grund:
      "produktwissen-routes: Das geprüfte Paket wird als vertrauliche Artikel gebucht; nur Fortschritt und Zähler werden zurückgegeben.",
  },
  "GET /api/produktwissen/artikel": {
    urteil: "PRAEDIKAT",
    grund:
      "produktwissen-routes: Nur aktuell freigegebene und für das Sitzungskonto lesbare Artikel des geschlossenen Produktspaces erscheinen im Linkindex.",
  },
  "PUT /api/admin/branding": {
    urteil: "KEIN_KO_INHALT",
    grund: "JOB 3510 — Antwort ist derselbe Stand wie der Leseweg; users.manage im Rumpf.",
  },
  // ADMIN-15 · Unternehmensprofil und interne Richtlinien (unternehmen-routes.ts). Profil- und
  // Richtlinienfassungen sowie das Handlungsprotokoll liegen in einer eigenen Ablage
  // (`unternehmensprofil.ts`); kein Feld dieser Antworten stammt aus einem Wissensobjekt.
  "GET /api/unternehmensprofil": {
    urteil: "KEIN_KO_INHALT",
    grund: "ADMIN-15 — Name, Logo und Akzent des Unternehmens, kein Bestand.",
  },
  "GET /api/admin/unternehmensprofil": {
    urteil: "KEIN_KO_INHALT",
    grund: "ADMIN-15 — Profilfassungen und feste Gestaltungsoptionen; users.manage im Rumpf.",
  },
  "PUT /api/admin/unternehmensprofil": {
    urteil: "KEIN_KO_INHALT",
    grund: "ADMIN-15 — Antwort ist die neue Profilfassung.",
  },
  "GET /api/richtlinien": {
    urteil: "KEIN_KO_INHALT",
    grund: "ADMIN-15 — geltende Richtlinienfassungen und die eigene Handlung, kein Bestand.",
  },
  "POST /api/richtlinien/:id/handlungen": {
    urteil: "KEIN_KO_INHALT",
    grund: "ADMIN-15 — Antwort ist der eigene Protokolleintrag (Fassung, Handlung, Zeitpunkt).",
  },
  "GET /api/admin/richtlinien": {
    urteil: "KEIN_KO_INHALT",
    grund: "ADMIN-15 — Richtlinienfassungen und Zähler zur aktuellen Fassung.",
  },
  "GET /api/admin/richtlinien/:id/protokoll": {
    urteil: "KEIN_KO_INHALT",
    grund: "ADMIN-15 — Handlungsprotokoll einer Richtlinie; users.manage im Rumpf.",
  },
  "POST /api/admin/richtlinien/wirkung": {
    urteil: "KEIN_KO_INHALT",
    grund: "ADMIN-15 — Zähler der Wirkung einer geplanten Fassung; schreibt nichts.",
  },
  "POST /api/admin/richtlinien": {
    urteil: "KEIN_KO_INHALT",
    grund: "ADMIN-15 — Antwort ist die neue Richtlinienfassung samt Wirkung.",
  },
  "POST /api/admin/richtlinien/:id/fassungen": {
    urteil: "KEIN_KO_INHALT",
    grund: "ADMIN-15 — Antwort ist die neue Richtlinienfassung samt Wirkung.",
  },
  // ADMIN-12 · Kommunikationsregeln (kommunikation-routes.ts). Regelfassungen und persönliche
  // Abwahlen liegen in einer eigenen Ablage (`kommunikationsregeln.ts`); kein Feld dieser Antworten
  // stammt aus einem Wissensobjekt.
  "GET /api/kommunikation/regeln": {
    urteil: "KEIN_KO_INHALT",
    grund: "ADMIN-12 — Ereigniskatalog, Kanalzustand und Unternehmensvorgabe, kein Bestand.",
  },
  "PUT /api/admin/kommunikation/regeln": {
    urteil: "KEIN_KO_INHALT",
    grund: "ADMIN-12 — Antwort ist dieselbe Übersicht wie der Leseweg; users.manage im Rumpf.",
  },
  "GET /api/admin/kommunikation/fassungen": {
    urteil: "KEIN_KO_INHALT",
    grund: "ADMIN-12 — Fassungen der Unternehmensvorgabe samt Namen der Ändernden.",
  },
  "GET /api/meldungsregeln/meine": {
    urteil: "KEIN_KO_INHALT",
    grund: "ADMIN-12 — die eigenen Meldungseinstellungen je Ereignis.",
  },
  "PUT /api/meldungsregeln/meine": {
    urteil: "KEIN_KO_INHALT",
    grund: "ADMIN-12 — Antwort sind die eigenen Meldungseinstellungen.",
  },
  // Firmenwörterbuch (begriffe-routes.ts): Katalogeinträge und Hinweise. Kein Feld stammt aus
  // einem Wissensobjekt — der Abgleich liest nur den Katalog und den mitgesendeten Text.
  "GET /api/begriffe": { urteil: "KEIN_KO_INHALT", grund: "Begriffskatalog, kein Bestand." },
  "GET /api/begriffe/:id": { urteil: "KEIN_KO_INHALT", grund: "Fassungen eines Katalogeintrags." },
  "GET /api/begriffe/:id/fassungen/:version": {
    urteil: "KEIN_KO_INHALT",
    grund: "Eine Fassung eines Katalogeintrags.",
  },
  "POST /api/begriffe": { urteil: "KEIN_KO_INHALT", grund: "Antwort ist die neue Katalogfassung." },
  "PUT /api/begriffe/:id": {
    urteil: "KEIN_KO_INHALT",
    grund: "Antwort ist die neue Katalogfassung.",
  },
  "POST /api/begriffe/pruefen": {
    urteil: "KEIN_KO_INHALT",
    grund: "Hinweise aus Katalog und mitgesendetem Text; liest kein Wissensobjekt.",
  },
  // Betroffenenrechte (datenschutz-routes.ts): Anträge, Entscheidungen und das Verzeichnis tragen
  // Kontonamen, Fristen und das Dateninventar — kein Feld stammt aus einem Wissensobjekt.
  "GET /api/datenschutz/loeschantraege": {
    urteil: "KEIN_KO_INHALT",
    grund:
      "Anträge mit Name/Adresse des Kontos und Frist (datenschutz-routes.ts, verwaltungssicht).",
  },
  "POST /api/datenschutz/loeschantraege/:id/erledigen": {
    urteil: "KEIN_KO_INHALT",
    grund: "Antwort ist der abgeschlossene Antrag.",
  },
  "POST /api/datenschutz/loeschantraege/:id/ablehnen": {
    urteil: "KEIN_KO_INHALT",
    grund: "Antwort ist der abgelehnte Antrag.",
  },
  "GET /api/datenschutz/verarbeitungsverzeichnis": {
    urteil: "KEIN_KO_INHALT",
    grund: "Dateninventar und Betriebslage (dateninventar.ts); liest keinen Bestand.",
  },
  // R-1646 · Ausgangsprüfung (ausgangspruefung-routes.ts): die Vorschau zeigt den ausgehenden Text,
  // also Frage- und Kandidatentexte — deshalb Kuratorenstufe. Vertrauliches erreicht sie nie: der
  // Chokepoint lehnt es vor der Prüfung ab (ConfidentialEgressError, model-concurrency.ts).
  "GET /api/ausgangspruefung": {
    urteil: "KURATORENTOR",
    recht: "ko.validate",
    grund: "Ausgehender Text vor der Freigabe, ohne die ersetzten Originale.",
  },
  "POST /api/ausgangspruefung/:id/freigeben": {
    urteil: "KEIN_KO_INHALT",
    grund: "Antwort ist Kennung und Entscheidung; der Text geht nicht zurück.",
  },
  "POST /api/ausgangspruefung/:id/ablehnen": {
    urteil: "KEIN_KO_INHALT",
    grund: "Antwort ist Kennung und Entscheidung; der Text geht nicht zurück.",
  },
  // Spaces (spaces-routes.ts): Space-Daten sind kein Wissensobjekt; jede Artikelzeile läuft durch
  // `sichtbareFuer`/`darfSehen` samt führendem Space.
  "GET /api/spaces": { urteil: "PRAEDIKAT", grund: "Zähler je Space über sichtbare Artikel." },
  "GET /api/spaces/konten": { urteil: "KEIN_KO_INHALT", grund: "Kennung, Name, Rolle der Konten." },
  "GET /api/spaces/:id": { urteil: "KEIN_KO_INHALT", grund: "Space-Fassung und ihr Verlauf." },
  "POST /api/spaces": { urteil: "KEIN_KO_INHALT", grund: "Antwort ist die neue Space-Fassung." },
  "PUT /api/spaces/:id": { urteil: "KEIN_KO_INHALT", grund: "Antwort ist die neue Space-Fassung." },
  "GET /api/spaces/:id/artikel": { urteil: "PRAEDIKAT", grund: "Artikel je Space/Ansicht." },
  "GET /api/spaces/kontext/artikel/:koId": {
    urteil: "PRAEDIKAT",
    grund: "Spacekontext eines Artikels — 404 statt Auskunft.",
  },
  "POST /api/spaces/verschiebung/vorschau": {
    urteil: "PRAEDIKAT",
    grund: "Rechtevorschau nur zu einem sichtbaren Artikel.",
  },
  "POST /api/spaces/verschiebung": {
    urteil: "PRAEDIKAT",
    grund: "Spacewechsel nur an einem sichtbaren Artikel.",
  },
  // aufnahme:20260922:gesamt-wissensprojekte: Titel betroffener Artikel nur über `darfSehen`;
  // verborgene und Papierkorb-Artikel nur als Zahl.
  "GET /api/spaces/artikel": {
    urteil: "PRAEDIKAT",
    grund: "Firmenfilter: Artikel je Kontext, nur sichtbare.",
  },
  "POST /api/spaces/:id/loeschung/vorschau": {
    urteil: "PRAEDIKAT",
    grund: "Löschfolgen: Titel nur sichtbarer Artikel, sonst Zahl.",
  },
  "POST /api/spaces/:id/loeschung": {
    urteil: "PRAEDIKAT",
    grund: "Löschung; bei Ablehnung dieselbe Vorschau wie oben.",
  },
  // Interner Chat (chat-routes.ts): Artikelgespräche, Verweise, Ausschnitte und Anhänge laufen je
  // lesender Person durch `darfSehen` (lokaler Helfer `koFuer`).
  "GET /api/chat/konten": { urteil: "KEIN_KO_INHALT", grund: "Kennung, Name, Rolle der Konten." },
  "GET /api/chat/gespraeche": {
    urteil: "PRAEDIKAT",
    grund: "Gesprächsliste; Artikelgespräche nur zu sichtbaren Artikeln.",
  },
  "POST /api/chat/gespraeche": {
    urteil: "PRAEDIKAT",
    grund: "Artikelgespräch nur zu einem sichtbaren Artikel — 404 statt Auskunft.",
  },
  "GET /api/chat/gespraeche/:id": {
    urteil: "PRAEDIKAT",
    grund: "Verlauf; Verweise, Ausschnitte und Anhänge je Leser gegen darfSehen.",
  },
  "POST /api/chat/gespraeche/:id/nachrichten": {
    urteil: "PRAEDIKAT",
    grund: "Senden nur mit Artikeln, die der Absender sehen darf; Antwort je Leser getrimmt.",
  },
  "POST /api/chat/gespraeche/:id/auffrischen": {
    urteil: "PRAEDIKAT",
    grund: "Angezeigte Nachrichten neu je Leser gegen darfSehen; fremde Kennungen fehlen.",
  },
  "GET /api/chat/nachrichten/:id": {
    urteil: "PRAEDIKAT",
    grund: "Einzelne Nachricht nur aus lesbarem Gespräch; Inhalte je Leser gegen darfSehen.",
  },
  "POST /api/chat/nachrichten/:id/wissen": {
    urteil: "PRAEDIKAT",
    grund: "Übernahme nur aus lesbarem Gespräch; Ausschnitt nur, wenn sichtbar.",
  },
  "GET /api/chat/erwaehnungen": {
    urteil: "PRAEDIKAT",
    grund: "Erwähnungen nur aus Gesprächen, die die Person jetzt lesen darf.",
  },
  // Gemeinsamer Artikelentwurf (gemeinsam-routes.ts): Entwurf und Lesefassung tragen Titel und Text
  // des Artikels. Jede Tür hält den Artikel VOR der Antwort gegen `darfSehen` (lokaler Helfer
  // `sichtbarOder404`), sonst 404 wie GET /api/kos/:id.
  "GET /api/kos/:id/gemeinsam": {
    urteil: "PRAEDIKAT",
    grund: "Gemeinsamer Entwurf — darfSehen vor der Ausgabe, sonst 404.",
  },
  "POST /api/kos/:id/gemeinsam": {
    urteil: "PRAEDIKAT",
    grund: "Gemeinsamer Entwurf — darfSehen vor dem Anlegen, sonst 404.",
  },
  "PUT /api/kos/:id/gemeinsam": {
    urteil: "PRAEDIKAT",
    grund: "Gemeinsamer Entwurf — darfSehen vor dem Speichern, sonst 404.",
  },
  "POST /api/kos/:id/gemeinsam/angleichen": {
    urteil: "PRAEDIKAT",
    grund: "Gemeinsamer Entwurf — darfSehen vor dem Angleichen, sonst 404.",
  },
  "POST /api/kos/:id/gemeinsam/abschluss": {
    urteil: "PRAEDIKAT",
    grund: "Gemeinsamer Entwurf — darfSehen vor dem Abschluss, sonst 404.",
  },
  "GET /api/spaces/teams": {
    urteil: "KEIN_KO_INHALT",
    grund: "Name, Zweck und Mitgliederzahl aktiver Teams (spaces-routes.ts).",
  },
  // ADMIN-07 (spaces-routes.ts, space-verwaltung.ts): Titel nur über `darfSehen` des Betrachters;
  // unsichtbare Artikel zählen nur mit.
  "GET /api/spaces/:id/zugriff": {
    urteil: "KEIN_KO_INHALT",
    grund: "Zugangswege je Konto (zuständig, direkt, Team) — Rechte, keine Inhalte.",
  },
  "POST /api/spaces/:id/archivierung/vorschau": {
    urteil: "PRAEDIKAT",
    grund: "Archivfolgen — Titel offener Artikel nur, wo darfSehen es erlaubt.",
  },
  "POST /api/spaces/:id/archivieren": {
    urteil: "PRAEDIKAT",
    grund: "Archivierte Space-Fassung; bei 409 die Folgen mit darfSehen-Titeln.",
  },
  "POST /api/spaces/:id/wiederaufnehmen": {
    urteil: "KEIN_KO_INHALT",
    grund: "Antwort ist die wiederaufgenommene Space-Fassung.",
  },
  "POST /api/spaces/bestand/vorschau": {
    urteil: "PRAEDIKAT",
    grund: "Bestandsbilanz — Titel nur, wo darfSehen es erlaubt; sonst nur Kennung und Zahl.",
  },
  "POST /api/spaces/bestand/zuordnung": {
    urteil: "PRAEDIKAT",
    grund: "Ergebnis der Zuordnung — Ausnahmen mit Titel nur über darfSehen.",
  },
  "GET /api/spaces/bestand/protokoll": {
    urteil: "KEIN_KO_INHALT",
    grund: "Dokumentierte Läufe aus dem Prüfprotokoll — Kennungen und Zahlen, keine Titel.",
  },
  // ADMIN-09 (freigaberegeln-routes.ts, freigaberegel-dienst.ts): Vorgänge mit Titel nur über das
  // `darfSehen`-Urteil des Betrachters, das die Route bildet; unsichtbare zählen nur mit.
  "GET /api/spaces/:id/freigaberegel": {
    urteil: "PRAEDIKAT",
    grund: "Regelübersicht — Vorgangstitel nur, wo darfSehen es erlaubt.",
  },
  "POST /api/spaces/:id/freigaberegel/vorschau": {
    urteil: "PRAEDIKAT",
    grund: "Wirkungsvorschau — Titel laufender Vorgänge nur über darfSehen.",
  },
  "PUT /api/spaces/:id/freigaberegel": {
    urteil: "PRAEDIKAT",
    grund: "Neue Regelfassung samt Übersicht — Vorgangstitel nur über darfSehen.",
  },
  "POST /api/spaces/:id/freigaberegel/fristlauf": {
    urteil: "PRAEDIKAT",
    grund: "Ergebnis des Fristlaufs — Titel nur über darfSehen, sonst Kennung und Zahl.",
  },
  // Teams (teams-routes.ts, produkt:20261009:admin-teams): Teamfassungen, Konten und Space-Namen —
  // kein Wissensobjekt wird gelesen oder ausgegeben.
  "GET /api/teams": {
    urteil: "KEIN_KO_INHALT",
    grund: "Teamfassungen mit Mitgliedern und Spaces.",
  },
  "GET /api/teams/:id": { urteil: "KEIN_KO_INHALT", grund: "Teamfassung und ihr Verlauf." },
  "POST /api/teams": { urteil: "KEIN_KO_INHALT", grund: "Antwort ist die neue Teamfassung." },
  "POST /api/teams/:id/vorschau": {
    urteil: "KEIN_KO_INHALT",
    grund: "Rechtewirkung je Person und Space — Rechte, keine Inhalte.",
  },
  "PUT /api/teams/:id": { urteil: "KEIN_KO_INHALT", grund: "Antwort ist die neue Teamfassung." },
  "POST /api/teams/:id/archivieren": {
    urteil: "KEIN_KO_INHALT",
    grund: "Antwort ist die archivierte Teamfassung.",
  },
  // Vorlagen (vorlagen-routes.ts, produkt:20261007:templates-default): Vorlagen, Standards und
  // Space-Vorgaben sind kein Wissensobjekt; Nutzungszahlen sind Zahlen ohne Titel. Begriffsnamen
  // und Titel nur über `sichtbareFuer`/`darfSehen` des Betrachters.
  "GET /api/vorlagen": { urteil: "KEIN_KO_INHALT", grund: "Vorlagenfassungen nach Geltung." },
  "GET /api/vorlagen/start": {
    urteil: "KEIN_KO_INHALT",
    grund: "Vorrangregel: Vorlage, Space-Vorgabe, Begründung.",
  },
  "PUT /api/vorlagen/standard": {
    urteil: "KEIN_KO_INHALT",
    grund: "Antwort ist die Kennung des neuen Standards.",
  },
  "POST /api/vorlagen/pruefung": {
    urteil: "KEIN_KO_INHALT",
    grund: "Befunde zur mitgeschickten Eingabe — nichts aus dem Bestand (vorlagen.ts).",
  },
  "GET /api/vorlagen/nutzung/:koId": {
    urteil: "PRAEDIKAT",
    grund: "Vorlagenbezug eines Beitrags — 404 statt Auskunft.",
  },
  "GET /api/vorlagen/verwaltung": {
    urteil: "PRAEDIKAT",
    grund: "Kategorien/Tags nur aus einsehbaren Beiträgen; sonst blosse Zahlen.",
  },
  "GET /api/vorlagen/space-vorgaben/:spaceId": {
    urteil: "KEIN_KO_INHALT",
    grund: "Fassungen der Space-Vorgaben.",
  },
  "PUT /api/vorlagen/space-vorgaben/:spaceId": {
    urteil: "KEIN_KO_INHALT",
    grund: "Antwort ist die neue Vorgabenfassung.",
  },
  "POST /api/vorlagen/begriffe/vorschau": {
    urteil: "PRAEDIKAT",
    grund: "Betroffener Bestand — Titel nur, wo darfSehen es erlaubt; sonst Kennung und Zahl.",
  },
  "POST /api/vorlagen/begriffe/ausfuehren": {
    urteil: "PRAEDIKAT",
    grund: "Ergebnis der Begriffspflege — Kennungen und Zahlen; Vorschau mit darfSehen-Titeln.",
  },
  "GET /api/vorlagen/:id": { urteil: "KEIN_KO_INHALT", grund: "Vorlage und ihre Fassungen." },
  "POST /api/vorlagen": { urteil: "KEIN_KO_INHALT", grund: "Antwort ist die neue Vorlage." },
  "POST /api/vorlagen/:id/vorschau": {
    urteil: "KEIN_KO_INHALT",
    grund: "Feldänderungen und Nutzungszahlen je Fassung/Space — keine Titel.",
  },
  "PUT /api/vorlagen/:id": {
    urteil: "KEIN_KO_INHALT",
    grund: "Neue Vorlagenfassung mit Nutzungszahlen — keine Titel.",
  },
  "POST /api/vorlagen/:id/ausmustern": {
    urteil: "KEIN_KO_INHALT",
    grund: "Antwort ist die ausgemusterte Vorlagenfassung.",
  },
  // Hauptverantwortung übergeben (verantwortung-routes.ts): Titel nur über `darfSehen`; für nicht
  // einsehbare Beiträge Kennung, Status und Space, aber kein Inhalt.
  "GET /api/verantwortung/person/:id": {
    urteil: "PRAEDIKAT",
    grund: "Bestand einer Person — Titel nur für einsehbare Beiträge.",
  },
  "GET /api/verantwortung/person/:id/vermaechtnis": {
    urteil: "PRAEDIKAT",
    grund: "Vermächtnis-Buch — Inhalt nur aus einsehbaren, nicht vertraulichen Beiträgen.",
  },
  "GET /api/verantwortung/ungeklaert": {
    urteil: "KEIN_KO_INHALT",
    grund: "Anzahl je Person ohne aktive Verantwortung; keine Titel, keine Kennungen.",
  },
  // ADMIN-04 (aus main, Nacharbeit 23 nachgetragen).
  "GET /api/verantwortung/uebersicht": {
    urteil: "KEIN_KO_INHALT",
    grund: "Je Konto Zugangsstand und Anzahlen (Beiträge, Entwürfe, Lücken, Prüfaufgaben).",
  },
  "GET /api/verantwortung/person/:id/vorgaenge": {
    urteil: "PRAEDIKAT",
    grund:
      "Entwürfe/Lücken nur als Kennung; Prüfaufgaben mit Titel nur über titelFuer → darfSehen.",
  },
  "POST /api/verantwortung/vorschau": {
    urteil: "PRAEDIKAT",
    grund: "Vorschau je Nachfolger — Titel nur für einsehbare Beiträge.",
  },
  "POST /api/verantwortung/uebergabe": {
    urteil: "PRAEDIKAT",
    grund: "Ergebnis je Beitrag — Titel nur für einsehbare Beiträge.",
  },
  "POST /api/verantwortung/deaktivierung": {
    urteil: "PRAEDIKAT",
    grund: "Übergabeergebnis vor der Deaktivierung — Titel nur für einsehbare Beiträge.",
  },
  // ADMIN-05: der gemeinsame Übergabeablauf. Entwürfe und Lücken nur als Kennung.
  "POST /api/verantwortung/ablauf/vorschau": {
    urteil: "PRAEDIKAT",
    grund: "Pakete je Nachfolger — Titel nur für einsehbare Beiträge und Prüfaufgaben.",
  },
  "POST /api/verantwortung/ablauf": {
    urteil: "PRAEDIKAT",
    grund: "Bilanz je Zeile — Titel nur für einsehbare Beiträge und Prüfaufgaben.",
  },
  "GET /api/verantwortung/person/:id/ablaeufe": {
    urteil: "KEIN_KO_INHALT",
    grund: "Bilanzvermerke `verantwortung.ablauf`: nur Kennungen, Anzahlen und Zugangsstand.",
  },
  "GET /api/i18n/locales": { urteil: "KEIN_KO_INHALT", grund: "Oberflächentexte." },
  "GET /api/i18n/:locale/:key": { urteil: "KEIN_KO_INHALT", grund: "Oberflächentexte." },
  // R-1034 / FR-I18N-02: gepflegte Oberflächentexte und Sprachen (i18n-routes.ts, uebersetzungen.ts).
  // Kein Feld stammt aus einem Wissensobjekt; die Ablage kennt den Bestand nicht.
  "GET /api/i18n/:locale": { urteil: "KEIN_KO_INHALT", grund: "Gepflegte Oberflächentexte." },
  "PUT /api/admin/i18n/:locale/:key": {
    urteil: "KEIN_KO_INHALT",
    grund: "R-1034 — Antwort ist der gesetzte Oberflächentext; users.manage im Rumpf.",
  },
  "DELETE /api/admin/i18n/:locale/:key": {
    urteil: "KEIN_KO_INHALT",
    grund: "R-1034 — Antwort ist Sprache, Schlüssel und ob entfernt wurde; users.manage im Rumpf.",
  },
  "PUT /api/admin/i18n-sprachen/:locale": {
    urteil: "KEIN_KO_INHALT",
    grund: "FR-I18N-02 — Antwort ist Sprachkennung und Name; users.manage im Rumpf.",
  },
  "GET /addin": { urteil: "KEIN_KO_INHALT", grund: "statisches Add-in-Bundle." },
  "GET /addin/*": { urteil: "KEIN_KO_INHALT", grund: "statisches Add-in-Bundle." },
  // R-0713 (mcp-routes.ts), beurteilt mit R-1175 Nacharbeit 1: der MCP-Zugang. `GET` antwortet
  // nur 405; `POST` gibt KO-Inhalt aus — aber ausschließlich das, was `POST /api/ask` demselben
  // Dienst-Schlüssel liefert (interne Weiterleitung, `dienste.weiterleiten`). Gefiltert wird dort,
  // nicht hier: der Dienst-Schlüssel-Zweig der Fragefunktion gibt nur validiertes, nicht
  // vertrauliches Wissen aus Inhalt ohne Space oder offenen Spaces heraus (Kopf von mcp-routes.ts).
  "GET /mcp": {
    urteil: "KEIN_KO_INHALT",
    grund: "R-0713 — antwortet nur 405, kein Ereignisstrom.",
  },
  "POST /mcp": {
    urteil: "DIENST_FILTERT",
    weiterleitung: "POST /api/ask",
    grund:
      "R-0713 — Werkzeugaufrufe gehen mit demselben Dienst-Schlüssel an POST /api/ask " +
      "(mcp-routes.ts, `weiterleiten`); dessen Schlüsselzweig gibt nur validiertes, nicht " +
      "vertrauliches Wissen heraus. Die Hülle selbst liest keinen Bestand.",
  },
  // R-1175 (R1/R2): die gestempelte Seite des Klara-Aufgabenfensters (web-static.ts, JOB 1077).
  // Liest eine Datei aus dem Build und ersetzt nur den Fassungsplatzhalter.
  "GET /word-addin/anmeldung.html": {
    urteil: "KEIN_KO_INHALT",
    grund:
      "web-static.ts liest und stempelt nur anmeldung.html aus der festen Dateiliste. Die Antwort zeigt die Office-Anmeldeoberfläche und enthält keine Wissensobjekte oder Anmeldedaten.",
  },
  "GET /word-addin/quellrueckkehr.html": {
    urteil: "KEIN_KO_INHALT",
    grund:
      "web-static.ts sendet nur die statische Rückkehrseite. Die anschließende Navigation zur Quelle prüft die Anmeldung am eigentlichen Leseweg.",
  },
  "GET /word-addin/taskpane.html": {
    urteil: "KEIN_KO_INHALT",
    grund: "statische Seite aus dem Build mit Fassungsstempel (web-static.ts), kein Bestand.",
  },
  // aufnahme:20260922:excel-erster-weg: dieselbe Bauform für das Excel-/PowerPoint-Fenster.
  "GET /office-addin/taskpane.html": {
    urteil: "KEIN_KO_INHALT",
    grund: "statische Seite aus dem Build mit Fassungsstempel (web-static.ts), kein Bestand.",
  },
  // --- R-1175 (R1): Anmeldung und Konten (services/auth/src/routes.ts) ------------------------
  // Bis hierher „nicht Gegenstand" per Urteil im Kopf; jetzt Funde der Erhebung und deshalb je
  // ein Urteil. Keiner dieser Wege liest den Bestand: Antworten tragen Sitzung, Konto (ohne
  // Kennwort-Hash), Anzeigenamen (`/api/directory`: nur id + Name) oder Einrichtungsstatus.
  ...ohneKoInhalt({
    "POST /api/auth/register": "legt ein Konto an; Antwort ist das Konto.",
    "POST /api/auth/login": "Anmeldung; Antwort ist Sitzung und Konto.",
    "POST /api/auth/logout": "beendet die Sitzung.",
    "GET /api/auth/me": "das eigene Konto.",
    // R-0582 (aus main, Nacharbeit 27 nachgetragen): Name/E-Mail des eigenen Kontos berichtigen.
    "PUT /api/auth/me": "berichtigt Name/E-Mail des eigenen Kontos; Antwort ist das Konto.",
    "GET /api/auth/notice": "eigene Kenntnisnahme des Pflichthinweises.",
    "POST /api/auth/notice": "setzt die eigene Kenntnisnahme.",
    "POST /api/auth/password": "ändert das eigene Kennwort.",
    "POST /api/auth/office-handover": "erzeugt einen Übergabecode der eigenen Sitzung.",
    "POST /api/auth/office-handover/redeem": "löst einen Übergabecode ein, Antwort: Sitzung.",
    "POST /api/auth/forgot": "Rücksetzanforderung; immer 204.",
    "POST /api/auth/reset": "Rücksetzen per Einmal-Token.",
    "GET /api/auth/oidc/start": "SSO-Start.",
    "POST /api/auth/oidc": "SSO-Rückruf; Antwort ist Sitzung und Konto.",
    "POST /api/auth/users/:id/approve": "Freigabe eines Kontos (Admin).",
    "POST /api/auth/users/:id/reset": "Kennwort eines Kontos setzen (Admin).",
    "DELETE /api/auth/users/:id": "Konto löschen (Admin).",
    "GET /api/auth/status": "Einrichtungs- und SSO-Status, keine Nutzerdaten.",
    "POST /api/auth/setup": "Ersteinrichtung des ersten Admins.",
    "GET /api/users": "Kontenliste ohne Kennwort-Hashes (Admin).",
    "GET /api/directory": "Verzeichnis aus id und Anzeigename.",
    "POST /api/users": "legt ein Konto an (Admin).",
    "PUT /api/users/:id": "ändert ein Konto (Admin).",
    "DELETE /api/users/:id": "löscht ein Konto (Admin).",
  }),
  // --- Nacharbeit 12 (Integration Hauptstand): neue Anmelde- und Verzeichniswege aus main --------
  // R-0562 zweiter Faktor, R-0560 SAML (services/auth/src/routes.ts), R-0556 SCIM
  // (verzeichnis-routes.ts: Antworten sind Konten in SCIM-Form, `alsScim(konto)`). Dieselbe Klasse
  // wie die Anmeldewege darüber: Sitzung, Konto, Faktorstatus — kein Bestand. LESEURTEIL.
  ...ohneKoInhalt({
    "POST /api/auth/login/second-factor": "zweiter Anmeldeschritt; Antwort ist Sitzung und Konto.",
    "GET /api/auth/second-factor": "Status des eigenen zweiten Faktors.",
    "POST /api/auth/second-factor/setup": "richtet den eigenen zweiten Faktor ein.",
    "POST /api/auth/second-factor/confirm": "bestätigt den eigenen zweiten Faktor.",
    "POST /api/auth/second-factor/disable": "schaltet den eigenen zweiten Faktor ab.",
    "DELETE /api/users/:id/second-factor": "setzt den zweiten Faktor eines Kontos zurück (Admin).",
    // R-0961: Antwort sind Kontokennung, Vertretung und die Kennungen übertragener Vorgänge.
    "POST /api/users/:id/ausscheiden": "setzt den Status „Ausgeschieden“ eines Kontos (Admin).",
    "GET /api/auth/saml/start": "SAML-Start (Weiterleitung an den Anbieter).",
    "GET /api/auth/saml/metadata": "SAML-Metadaten des Dienstes, keine Nutzerdaten.",
    "POST /api/auth/saml/acs": "SAML-Rücksprung des Anbieters; Weiterleitung mit Abschlusscode.",
    "GET /api/auth/saml/abschluss": "SAML-Abschluss; Antwort ist die Sitzung.",
    "GET /scim/v2/ServiceProviderConfig": "SCIM-Fähigkeiten des Dienstes, keine Nutzerdaten.",
    "GET /scim/v2/Users": "Kontenliste in SCIM-Form (Verzeichnisschlüssel).",
    "GET /scim/v2/Users/:id": "ein Konto in SCIM-Form (Verzeichnisschlüssel).",
    "POST /scim/v2/Users": "legt ein Konto an (Verzeichnisschlüssel).",
    "PUT /scim/v2/Users/:id": "ersetzt ein Konto (Verzeichnisschlüssel).",
    "PATCH /scim/v2/Users/:id": "ändert ein Konto (Verzeichnisschlüssel).",
    "DELETE /scim/v2/Users/:id": "deaktiviert ein Konto (Verzeichnisschlüssel).",
  }),
  // --- W1 S4: Klara-Status, Sitzung und Zustimmung (klara-ai-routes.ts) ----------------------
  //
  // ZWEI KLASSEN, EIN URTEIL. Beide geben nachweislich keinen KO-Inhalt aus — aber aus
  // unterschiedlichen Gründen, und die Unterscheidung gehört ins Register, sonst liest der nächste
  // Mensch sie als eine Zeile:
  //
  //   (a) POLICY-/STATUSMETADATEN. Modus, Anbieter, Modell, Policy- und Konfigurationsversion. Das
  //       ist die Konfigurationslage, kein Bestand — dieselbe Klasse wie `/api/reasoner/status`.
  //       Der Unterschied zu jenem: die Klara-Fassung antwortet NUR gegen eine registrierte
  //       Zuordnung (BEN ROT-5), ist also enger, nicht weiter.
  //
  //   (b) SITZUNGS-/ZUSTIMMUNGSMETADATEN. Sitzungskennung, Dokumentkontext, Zustimmungszustand,
  //       Auflösungskennung, Ablaufzeiten. Gebunden an EINE Zuordnung und damit an einen Actor;
  //       eine fremde sessionId ergibt NOT_FOUND. Kein Feld dieser Antworten stammt aus einem
  //       Wissensobjekt — der Retrieval-Test misst es zusätzlich mit Modell- und Embedder-Zähler
  //       (`tests/app/klara-retrieval-only-remains-safe.test.ts`).
  //
  // LESEURTEIL, keine Messung — wie bei jedem Eintrag dieser Klasse. Nachschlagbar an den
  // genannten Fundstellen.
  // W3-C (JOB 541 D3): Die Erklaerung gibt Kennungen und Fassungen der belegenden Wissensobjekte
  // aus — keine Titel, keine Aussagen, keinen Text. Sie ist trotzdem KEIN `KEIN_KO_INHALT`-Fall,
  // sondern ein gefilterter: der Dienst prueft das Eigentum an der Antwort und schwaerzt
  // vertrauliche Belege je Leser.
  "GET /api/klara/answers/:answerId/explanation": {
    urteil: "DIENST_FILTERT",
    entscheidung: "sichtbarkeitsfilterFuer",
    kette: [
      {
        datei: "services/app/src/services/answer-explanation.ts",
        funktion: "erklaere",
        filter: { index: 1, eigenschaft: "darfSehen" },
      },
    ],
    anwendung: "darfSehen",
    grund:
      "answer-explanation.ts — gehoertNutzer() als Eigentumstor, sichtbarkeitsfilterFuer schwaerzt je Beleg (Nacharbeit 19).",
  },
  "GET /api/klara/ai-status": {
    urteil: "KEIN_KO_INHALT",
    grund:
      "(a) Policylage: Modus/Anbieter/Modell/Versionen; nur gegen registrierte Zuordnung (klara-ai-routes.ts:86).",
  },
  "GET /api/klara/sessions/:sessionId": {
    urteil: "KEIN_KO_INHALT",
    grund:
      "(b) Sitzungsmetadaten des eigenen Actors; fremde Kennung ergibt NOT_FOUND (klara-session-service.ts laden()).",
  },
  "POST /api/klara/sessions": {
    urteil: "KEIN_KO_INHALT",
    grund:
      "(b) legt eine Zuordnung an und vergibt die opake documentContextId; antwortet mit Sitzungs-, nicht mit Bestandsdaten (klara-ai-routes.ts:114).",
  },
  "POST /api/klara/sessions/:sessionId/document-context": {
    urteil: "KEIN_KO_INHALT",
    grund:
      "(b) Rebind temporär→gespeichert; entwertet alte Auflösung und Zustimmung, berührt kein KO (klara-ai-routes.ts:142).",
  },
  "POST /api/klara/sessions/:sessionId/consent": {
    urteil: "KEIN_KO_INHALT",
    grund:
      "(b) hebt nur die Sperre für den externen Weg auf; erteilt KEIN Recht auf KO-Inhalt (klara-ai-routes.ts:191).",
  },
  "DELETE /api/klara/sessions/:sessionId/consent": {
    urteil: "KEIN_KO_INHALT",
    grund:
      "(b) Widerruf, sofort wirksam; reine Zustandsänderung an der eigenen Sitzung (klara-ai-routes.ts:213).",
  },
  "POST /api/klara/sessions/:sessionId/close": {
    urteil: "KEIN_KO_INHALT",
    grund:
      "(b) schliesst die eigene Sitzung; danach ist jeder Folgeaufruf CONFLICT (klara-ai-routes.ts:235).",
  },
  // --- AUFTRAG-mega76 BLOCK D: die sechs Aggregate — vom Leseurteil zur Messung -------------
  //
  // Diese sechs standen bis mega76 als `KEIN_KO_INHALT` hier — ein MENSCHLICHES Leseurteil mit der
  // Begründung „nur Zähler". ben hat es in sammel72 an allen sechs widerlegt (6 von 6 geprüft,
  // Ergebnis: 0 gefiltert, 0 ohne Auskunftswert, 6 ungefiltert MIT Auskunftswert): jedes rechnete
  // über einer ungefilterten Grundmenge, und ein exakter Zähler nach Status, Kategorie, Woche oder
  // Person verrät die Existenz eines vertraulichen Objekts ab n = 1 — bei einer nur vertraulich
  // belegten Kategorie sogar deren Namen.
  //
  // Jetzt tragen alle sechs `PRAEDIKAT` und stehen damit unter der NACHGEPRÜFTEN Einstufung: der
  // Sammler sieht selbst nach, ob die Registrierung die Entscheidung aus Block A nennt — und seit
  // mega76 zusätzlich, ob sie sie unbedingt nennt (Pfaddominanz). Die Einstufung dieser sechs
  // steht damit nicht mehr auf einem Leseurteil.
  "GET /api/analytics": { urteil: "PRAEDIKAT", grund: "Block D — Grundmenge vor den Zählern." },
  "GET /api/analytics/busfactor": { urteil: "PRAEDIKAT", grund: "Block D — Kategoriezeilen." },
  "GET /api/analytics/impact": { urteil: "PRAEDIKAT", grund: "Block D — validatedTotal/Wochen." },
  "GET /api/management/snapshot": { urteil: "PRAEDIKAT", grund: "Block D — breitester Pfad." },
  // R-1639 / R-2183 (Nacharbeit 3): der Bereichsblick zählt Objekte je Kategorie und nennt
  // Kennungen offener Objekte — Grundmenge über `sichtbarkeitsfilterFuer`, wie der Snapshot.
  "GET /api/management/risk-horizon": {
    urteil: "PRAEDIKAT",
    grund: "Nacharbeit 3 — Kategoriezeilen und Objektkennungen erst nach dem Trimm der Grundmenge.",
  },
  // Die Pflege der Bereichsprofile und Ruhestandshorizonte ist admin-gebunden; die Antworten tragen
  // Kategorienamen, Konto-Kennungen, Stufen und Fristen — keinen Inhalt eines Wissensobjekts.
  "GET /api/management/profiles": {
    urteil: "KURATORENTOR",
    recht: "users.manage",
    grund: "Nacharbeit 3 — gepflegte Profile/Horizonte, nur mit users.manage.",
  },
  "PUT /api/management/profiles/category": {
    urteil: "KURATORENTOR",
    recht: "users.manage",
    grund: "Nacharbeit 3 — Pflege eines Bereichsprofils, nur mit users.manage.",
  },
  "PUT /api/management/profiles/retirement/:userId": {
    urteil: "KURATORENTOR",
    recht: "users.manage",
    grund: "Nacharbeit 3 — Pflege eines Ruhestandshorizonts, nur mit users.manage.",
  },
  // produkt:20261013:lagebild-reale-werte-eingabe: die Fakten je Bereich (Zähler, Ø-Vertrauen)
  // rechnen über der Grundmenge nach `sichtbarkeitsfilterFuer`; Bereiche nur mit Leserecht.
  "GET /api/management/lagebild-werte": {
    urteil: "PRAEDIKAT",
    grund: "Lagebild-Werte — Fakten je Bereich erst nach dem Trimm der Grundmenge.",
  },
  "PUT /api/management/lagebild-werte/:bereich": {
    urteil: "KEIN_KO_INHALT",
    grund:
      "Lagebild-Werte — die Antwort trägt nur den gespeicherten Stand der drei Eingangswerte des Bereichs (management-routes.ts, `setLagebildWerte`), keinen Inhalt eines Wissensobjekts; unlesbare Bereiche antworten 404.",
  },
  "GET /api/ai-check/coverage-summary": { urteil: "PRAEDIKAT", grund: "Block D — vier Zähler." },
  // Aufnahme 20260922 · Paarpflichten-dauerhaft (G2): Antworten nur mit Kennungen und Zählwerten;
  // jede Aussage des Laufs geht vorher durch `darfSehen` (lokale Helfer, über ihren Rumpf erhoben).
  "POST /api/paarpflichten/laeufe": { urteil: "PRAEDIKAT", grund: "G2 — 404 statt Auskunft." },
  "GET /api/paarpflichten/laeufe/:laufId": {
    urteil: "PRAEDIKAT",
    grund: "G2 — 404 statt Auskunft.",
  },
  "POST /api/paarpflichten/laeufe/:laufId/fortsetzen": {
    urteil: "PRAEDIKAT",
    grund: "G2 — 404 statt Auskunft.",
  },
  "GET /api/validation/overview": { urteil: "PRAEDIKAT", grund: "Block D — Personenzeilen." },
  "GET /api/validation/settings": { urteil: "KEIN_KO_INHALT", grund: "Einstellungen." },
  "GET /api/validation/reviewer-suggestions": {
    urteil: "PRAEDIKAT",
    grund: "R-0265 — Vorschlag nur über den sichtbaren Bestand; fremdes Zielobjekt → 404.",
  },
  "GET /api/validation/pruefdauer": {
    urteil: "PRAEDIKAT",
    grund: "R-1655 — Zähler je Weg nur über Zuweisungen auf sichtbare Objekte.",
  },
  "GET /api/me/pruefrouting": { urteil: "KEIN_KO_INHALT", grund: "eigenes Opt-out." },
  "PUT /api/me/pruefrouting": { urteil: "KEIN_KO_INHALT", grund: "eigenes Opt-out." },
  "GET /api/push/config": { urteil: "KEIN_KO_INHALT", grund: "Push eingerichtet ja/nein." },
  "POST /api/push/abo": { urteil: "KEIN_KO_INHALT", grund: "eigenes Geräteabo." },
  "POST /api/push/abo/entfernen": { urteil: "KEIN_KO_INHALT", grund: "eigenes Geräteabo." },
  "GET /api/duplicates/settings": { urteil: "KEIN_KO_INHALT", grund: "Schwellenwert." },
  "GET /api/upload-limits": { urteil: "KEIN_KO_INHALT", grund: "Obergrenzen." },
  "GET /api/external/policy": { urteil: "KEIN_KO_INHALT", grund: "Stufenregel." },
  "GET /api/external/search": { urteil: "KEIN_KO_INHALT", grund: "externe Treffer, kein Bestand." },
  "GET /api/media/status": { urteil: "KEIN_KO_INHALT", grund: "Dienstzustand." },
  "GET /api/reasoner/assist-presets": { urteil: "KEIN_KO_INHALT", grund: "Textbausteine." },
  "GET /api/reasoner/ausfuehrung": {
    urteil: "KEIN_KO_INHALT",
    grund: "Ausführer je KI-Aufgabe (Anbieterkennung, Verfügbarkeit), Antwort 13.",
  },
  "GET /api/capture/slides/availability": { urteil: "KEIN_KO_INHALT", grund: "Verfügbarkeit." },
  "GET /api/lifecycle/pending": {
    urteil: "KEIN_KO_INHALT",
    grund: "string[] mit KO-IDs (lifecycle/src/service.ts:46) — kein Inhalt.",
  },
  "GET /api/lifecycle/revalidiert": {
    urteil: "PRAEDIKAT",
    grund: "R-1662 — sichtbareEintraege vor dem Lesen; nur Kennung, Zeitpunkt und Fassung.",
  },
  "GET /api/lifecycle/folgepruefung": {
    urteil: "PRAEDIKAT",
    grund:
      "aenderungsfolgen-sichtbar — sichtbareEintraege über die offenen Fälle und je auslösendem " +
      "Eintrag; ohne meldende Person.",
  },
  "GET /api/lifecycle/couplings/:koId": {
    urteil: "KEIN_KO_INHALT",
    grund: "string[] mit assetRefs (lifecycle/src/service.ts:29).",
  },
  "GET /api/learning-paths/:role": { urteil: "KEIN_KO_INHALT", grund: "Lernschritte, kein KO." },
  "GET /api/learning-paths/:pathId/progress": { urteil: "KEIN_KO_INHALT", grund: "Fortschritt." },
  "POST /api/help/explain": {
    urteil: "KEIN_KO_INHALT",
    grund: "Hilfe-Schnipsel (help-routes:11).",
  },
  // JOB 2021 (G8): war bis 23.08. `DIENST_FILTERT` mit der Fundstelle „service.ts:110 — unklar →
  // kein externer Egress". Die Fundstelle stimmt, das Urteil trug sie nicht: sie belegt, dass der
  // INHALT nicht nach draussen geht — nicht, dass der LESER geprüft wird. `analyze()` nimmt gar
  // keinen Betrachter entgegen (service.ts:87). Die Route liest denselben Bestand wie
  // `GET /api/objects/:id` und steht seit G8 unter demselben Prädikat, also unter Messung.
  "POST /api/media/analyze": { urteil: "PRAEDIKAT", grund: "Block C — G8, 404 statt Auskunft." },
  "POST /api/media/transcribe": {
    urteil: "KEIN_KO_INHALT",
    grund: "transcribeRecording — Transkript der eingesandten Aufnahme, kein Bestand.",
  },
  "POST /api/notifications/seen": { urteil: "KEIN_KO_INHALT", grund: "eigener Gelesen-Stand." },
  "POST /api/capture/slides": { urteil: "KEIN_KO_INHALT", grund: "PNGs aus eingesandtem PPTX." },
  // --- Schreibwege: die Antwort trägt, was der Aufrufer selbst eingereicht/bewirkt hat -------
  ...schreibwege({
    "POST /api/kos": "Anlage — der Aufrufer ist Autor (Autor-Ausnahme greift).",
    "POST /api/kos/from-document": "Erstanlage — der Aufrufer ist Autor.",
    "PUT /api/kos/:id": "Mutation — je Aktion eigenes Recht (ko-routes.ts:1081 ff.).",
    "DELETE /api/kos/:id": "Löschen — ko.validate ODER Autor (ko-routes.ts:1019).",
    "POST /api/kos/:id/ai-check": "ko.validate.",
    "POST /api/kos/:id/restore": "users.manage.",
    "DELETE /api/kos/trash/:id": "users.manage.",
    "PUT /api/upload-limits": "users.manage.",
    "POST /api/drafts": "eigener Entwurf.",
    // JOB 2613 D3: die .docx-Uebernahme legt einen EIGENEN Entwurf an (`user.id` aus der Anmeldung)
    // und liest nichts aus dem Bestand — die Bytes kommen vom Aufrufer selbst. Sie traegt damit
    // keinen fremden Wissensinhalt hinaus.
    "POST /api/drafts/from-docx": "eigener Entwurf.",
    "PUT /api/drafts/:id": "eigener Entwurf.",
    "DELETE /api/drafts/:id": "eigener Entwurf.",
    "POST /api/drafts/:id/promote": "eigener Entwurf → eigenes KO.",
    // Pool-Auftrag (R-2099): nur der Autor (`canManageDraft`), die Antwort ist sein eigener Entwurf.
    "PUT /api/drafts/:id/pool":
      "eigener Entwurf — Autor gibt ihn in den Pool oder nimmt ihn zurück.",
    // JOB 3668: die zwei schreibenden Papierkorb-Wege. Beide gehen durch
    // `requireVisibleTrashedDraft` (dasselbe `canSeeDraft`) und tragen keinen fremden Inhalt
    // hinaus: `restore` gibt den EIGENEN Entwurf zurück, `purge` antwortet mit 204 ohne Rumpf.
    "POST /api/drafts/:id/restore": "eigener Entwurf aus dem Papierkorb.",
    "DELETE /api/drafts/trash/:id": "eigener Entwurf — 204 ohne Inhalt.",
    // Antwort trägt nur Anzahlen — keine Kennung, kein Titel gesperrter Inhalte.
    "POST /api/technische-daten/quellenrechte": "ko.validate; Antwort nur Anzahlen.",
    "POST /api/objects": "Upload — owner aus der Anmeldung.",
    "POST /api/library/import": "ko.create.",
    "POST /api/library/import/candidates": "ko.create.",
    "PUT /api/library/import/candidates/:id": "ko.validate.",
    "POST /api/admin/import/cleanup": "users.manage.",
    "POST /api/conflicts/:id/escalate": "conflict.resolve.",
    "POST /api/conflicts/:id/dismiss": "conflict.resolve.",
    "POST /api/conflicts/:id/second-opinion": "ko.validate.",
    "POST /api/duplicates/:id/dismiss": "ko.validate.",
    "POST /api/duplicates/:id/keep-separate": "ko.validate.",
    "POST /api/duplicates/:id/link-related": "ko.validate.",
    "POST /api/duplicates/:id/status": "ko.validate.",
    // R-1107 (overlap-routes.ts): Zusammenführen — ko.validate; `fuehreZusammen` verlangt vor jedem
    // Schreibschritt Einsicht in beide Seiten und denselben Space (dubletten-zusammenfuehrung.ts).
    // Seit dem Dublettenvergleich ohne Urteil hier (auch aufnahme:20260922:gesamt-leserechte).
    "POST /api/duplicates/:id/merge": "ko.validate; Einsicht in beide Seiten prüft fuehreZusammen.",
    "PUT /api/duplicates/settings": "users.manage.",
    "PUT /api/gaps/:id": "ko.assign.",
    "DELETE /api/gaps/:id": "ko.validate.",
    "POST /api/ask/helpful": "Rückmeldung des Aufrufers.",
    // R-1089: die Quittung nennt nur den Titel einer Quelle, die DIESEM Aufrufer im eigenen
    // Antwortvorgang ausgeliefert wurde (Beleg-Bindung), nie die verantwortliche Person.
    "POST /api/ask/report": "Rückmeldung des Aufrufers — Quittung zur eigenen Quelle.",
    // R-1649: Antwort nur `{ vermerkt, entwurfId }` — der eigene Vermerk und der eigene Entwurf.
    "POST /api/ask/not-helpful": "Rückmeldung des Aufrufers; optional eigener Entwurf.",
    "PUT /api/validation/settings": "users.manage.",
    "PUT /api/external/policy": "users.manage.",
    "POST /api/lifecycle/couple": "ko.create; Antwort ohne KO-Inhalt.",
    "POST /api/lifecycle/asset-changed":
      "ko.validate; Antwort ohne KO-Inhalt, nur sichtbare Kennungen (sichtbareEintraege).",
    // R-0554 / R-2128: die Wissensübergabe beim Ausscheiden. Die Vorschau nennt Kennung und Titel
    // der Wissensobjekte einer Person — an `users.manage`, also an eine Rolle, für die `darfSehen`
    // ohnehin jedes Objekt freigibt. Entwürfe und Lücken nur als Kennung; die Ausführung antwortet
    // mit Zählern und Kennungen.
    "POST /api/lifecycle/handover/preview": "users.manage; Titel nur an die Verwaltung.",
    "POST /api/lifecycle/handover": "users.manage; Antwort mit Zählern und Kennungen.",
    "POST /api/learning-paths": "Lernpfad, kein KO.",
    "POST /api/learning-paths/:pathId/complete": "eigener Fortschritt.",
    "POST /api/admin/demo-seed": "users.manage.",
    "DELETE /api/admin/demo-seed": "users.manage.",
    "POST /api/admin/sim-corpus": "users.manage.",
    "POST /api/admin/examples/load": "users.manage.",
    // JOB 3277: Demopakete — laden/zurücksetzen/entfernen, je Paket. Die Antwort trägt AUSSCHLIESSLICH
    // Zähler des eigenen Laufs (created/updated/skipped/removed) und keinen Inhalt eines
    // Wissensobjekts; die Schranke ist dieselbe wie beim Gesamt-Purge.
    "POST /api/admin/demo-packages/:id/load": "users.manage.",
    "POST /api/admin/demo-packages/:id/reset": "users.manage.",
    "DELETE /api/admin/demo-packages/:id": "users.manage.",
    "POST /api/admin/factory-reset": "users.manage.",
    // P08-AC05: Antwort nur `{ bestaetigt }` bzw. Fehlercode, kein KO-Inhalt.
    "POST /api/admin/factory-reset/sso": "users.manage.",
    // Aufnahme gesamt-bestandsreset: Antwort trägt Laufkennung und Befund, keinen KO-Inhalt.
    "POST /api/admin/bestandsreset": "users.manage.",
    "POST /api/admin/import/confluence": "users.manage.",
    "POST /api/admin/import/confluence/explore": "users.manage.",
    "POST /api/admin/import/confluence/select": "users.manage.",
    "POST /api/admin/import/confluence/group": "users.manage.",
    "POST /api/admin/import/confluence/apply": "users.manage.",
    // JOB 4086: die zwei Türen des SharePoint-Imports. Wie die Confluence-Zeilen darüber sind sie
    // POST-Wege mit `users.manage`; `files` liest dabei nur (Dateiliste der Bibliothek), `apply`
    // stellt Kandidaten in die Prüf-Warteschlange. Beide geben keinen Inhalt eines
    // Wissensobjekts aus — sie geben Namen, Adressen und Stände von QUELLDATEIEN aus.
    // Frage 6 (11.10.2026): dazu ein Fachkonto mit `ko.create`, aber NUR gegen seine eigene,
    // vom Betreiber zugeordnete Testbibliothek; die Ausgabe bleibt dieselbe Art Quelldatei-Angabe.
    "POST /api/admin/import/sharepoint/files":
      "users.manage, oder ko.create mit eigener Testbibliothek.",
    "POST /api/admin/import/sharepoint/apply":
      "users.manage, oder ko.create mit eigener Testbibliothek.",
    // R-0145/R-0190: `folder-apply` ist derselbe Übernahmeweg für ein Los eines Ordners — er gibt
    // dieselben Quelldatei-Angaben aus wie `apply`, dazu die Kennungen des Loses.
    "POST /api/admin/import/sharepoint/folder-apply":
      "users.manage, oder ko.create mit eigener Testbibliothek.",
    // R-0170: die drei Türen des Jira-Imports, dieselbe Bauform wie SharePoint. `issues` liest nur
    // (Vorgangsliste des Projekts); `apply` und `project-apply` stellen Kandidaten in die
    // Prüf-Warteschlange. Keine gibt den Inhalt eines Wissensobjekts aus — sie geben Schlüssel,
    // Titel, Adressen und Stände von QUELLVORGÄNGEN aus, dazu die Zahl der Leserechte.
    "POST /api/admin/import/jira/issues": "users.manage.",
    "POST /api/admin/import/jira/apply": "users.manage.",
    "POST /api/admin/import/jira/project-apply": "users.manage.",
    "PUT /api/reasoner/config": "users.manage.",
    "PUT /api/reasoner/assist-presets": "users.manage.",
    "POST /api/reasoner/test": "users.manage.",
    "POST /api/reasoner/test-local": "users.manage.",
    "POST /api/reasoner/conflict-self-test": "users.manage.",
    "POST /api/reasoner/duplicate-self-test": "users.manage.",
    // REF-03: Liste setzen und Funktionscheck mit fiktivem Inhalt — kein Wissensobjekt.
    "PUT /api/reasoner/referenzpruefung": "users.manage.",
    "POST /api/reasoner/referenzpruefung/funktionscheck": "users.manage.",
  }),
  // ==============================================================================================
  // JOB 4154 (WIKI-GESAMTANWEISUNG) · zehn Wege, zehn Urteile.
  // ==============================================================================================
  //
  // Eine Anweisung bindet FREMDE Wissenseinträge über `(koId, koVersion, nachweisHash)`. Jeder Weg,
  // der eine Anweisung ausgibt, kann damit Inhalt eines Wissensobjekts hinaustragen — Titel und
  // Autor der gebundenen Fassung stehen in der Herkunftszeile je Baustein, Tabellenüberschriften
  // und Abbildungsnamen im Inhaltsbefund. Deshalb ist das Urteil hier neunmal PRAEDIKAT und nicht
  // „kein KO-Inhalt": es wird wirklich welcher ausgegeben, und er wird wirklich getrimmt.
  //
  // DAS PRÄDIKAT IST `darfSehen`, und es fällt JE BAUSTEIN, nicht einmal an der Anweisung. Die
  // Route bildet die Entscheidung einmal (`sichtbarFuer(user)` aus `../sichtbarkeit`) und reicht
  // sie in den Dienst; der wendet sie auf jede gebundene Fassung an. Beim LESEN trimmt er (der
  // verborgene Baustein erscheint gar nicht, die Antwort sagt `unvollstaendig` und nennt nur die
  // ANZAHL), beim SCHREIBEN und beim VERGLEICHEN verweigert er mit 403 — ein Vergleich über eine
  // getrimmte Teilmenge sagte „unverändert", wo der Leser die geänderte Hälfte nur nicht sehen
  // durfte.
  // JOB 4357 · DER BESTAND. Er gibt je Anweisung den Kopf und ZWEI ZAHLEN aus und keinen einzigen
  // Baustein — die Zahlen entstehen in `lesestand`, also in genau derselben `darfSehen`-Entscheidung
  // je gebundener Fassung wie beim Einzelabruf darunter (`auflisten` → `listeneintrag` → `lesestand`).
  // Ein verborgener Baustein zählt dort als verborgen; sein Titel, seine Fassungskennung und sein
  // Rumpf haben in `AnweisungListeneintrag` überhaupt kein Feld.
  "GET /api/gesamtanweisungen": {
    urteil: "PRAEDIKAT",
    grund:
      "JOB 4357 — darfSehen je gebundenem Baustein über lesestand; die Liste nennt nur Kopf und zwei Zahlen.",
  },
  "GET /api/gesamtanweisungen/:id": {
    urteil: "PRAEDIKAT",
    grund: "JOB 4154 — darfSehen je gebundenem Baustein; verborgene Bausteine fallen ganz weg.",
  },
  "PUT /api/gesamtanweisungen/:id": {
    urteil: "PRAEDIKAT",
    grund: "JOB 4154 — Schreibweg: darfSehen an JEDEM gebundenen Baustein, sonst 403.",
  },
  "POST /api/gesamtanweisungen/:id/bausteine": {
    urteil: "PRAEDIKAT",
    grund: "JOB 4154 — darfSehen am Bestand UND zusätzlich an der neu gebundenen Fassung.",
  },
  "PUT /api/gesamtanweisungen/:id/reihenfolge": {
    urteil: "PRAEDIKAT",
    grund: "JOB 4154 — Schreibweg: darfSehen an JEDEM gebundenen Baustein, sonst 403.",
  },
  "PUT /api/gesamtanweisungen/:id/bausteine/:bausteinId/voraussetzung": {
    urteil: "PRAEDIKAT",
    grund: "JOB 4154 — Schreibweg: darfSehen an JEDEM gebundenen Baustein, sonst 403.",
  },
  "GET /api/gesamtanweisungen/:id/staende": {
    urteil: "PRAEDIKAT",
    grund: "JOB 4154 — Versionsnummern erst nach darfSehen an jedem gebundenen Baustein.",
  },
  "GET /api/gesamtanweisungen/:id/vergleich": {
    urteil: "PRAEDIKAT",
    grund:
      "JOB 4154 — gibt Tabellenüberschriften und Abbildungsnamen aus; kein getrimmter Vergleich, 403.",
  },
  "POST /api/gesamtanweisungen/:id/vorlegen": {
    urteil: "PRAEDIKAT",
    grund: "JOB 4154 — Schreibweg: darfSehen an JEDEM gebundenen Baustein, sonst 403.",
  },
  "POST /api/gesamtanweisungen/:id/entscheiden": {
    urteil: "PRAEDIKAT",
    grund: "JOB 4154 — Schreibweg mit ko.validate UND darfSehen an jedem gebundenen Baustein.",
  },
  "POST /api/gesamtanweisungen/:id/bausteine/:bausteinId/uebernehmen": {
    urteil: "PRAEDIKAT",
    grund: "aufnahme:20260928 — darfSehen am Bestand UND an der neu gebundenen Fassung.",
  },
  // Die Anlage gibt NICHTS aus ausser dem gerade selbst eingegebenen Kopf: Titel, Zweck,
  // Geltungsbereich, Voraussetzungen, leere Bausteinliste. Es gibt in diesem Augenblick keinen
  // gebundenen Eintrag — deshalb hier kein Prädikat und trotzdem kein Loch. LESEURTEIL, nachlesbar
  // an `anweisungAnlegen` (`gesamtanweisung-service.ts`): `bausteine: []`.
  "POST /api/gesamtanweisungen": {
    urteil: "KEIN_KO_INHALT",
    grund: "JOB 4154 — legt eine LEERE Anweisung an; die Antwort trägt nur den eigenen Kopf.",
  },
};

function schreibwege(paare: Record<string, string>): Record<string, Eintrag> {
  const out: Record<string, Eintrag> = {};
  for (const [schluessel, grund] of Object.entries(paare)) {
    out[schluessel] = { urteil: "EIGENER_BESTAND", grund };
  }
  return out;
}

function ohneKoInhalt(paare: Record<string, string>): Record<string, Eintrag> {
  const out: Record<string, Eintrag> = {};
  for (const [schluessel, grund] of Object.entries(paare)) {
    out[schluessel] = { urteil: "KEIN_KO_INHALT", grund };
  }
  return out;
}

// Die gemessene Untergrenze. Sie darf STEIGEN (neue Routen), aber nie unbemerkt fallen: eine
// geschrumpfte Erhebung heißt, dass der Sammler etwas nicht mehr findet.
const MINDESTZAHL_ROUTEN = 121;
const MINDESTZAHL_DATEIEN = 32;

interface Fund {
  schluessel: string;
  datei: string;
  zeile: number;
  praedikatImAufruf: boolean;
  /** mega76 C: die Stellen, an denen der Schutz BEDINGT ist. Leer = dominant. */
  bedingt: string[];
  rechte: Set<string>;
  /** Nacharbeit 2: die Namen aller AUFGERUFENEN Funktionen/Methoden der Registrierung samt Helfern. */
  aufrufe: Set<string>;
  /** Nacharbeit 2: der Quelltext der Registrierung (für die Weiterleitungsbindung). */
  aufrufText: string;
  /** Nacharbeit 5: die AUSGEFÜHRTEN Aufrufknoten der Registrierung samt Helfern (Argumentbindung). */
  ausgefuehrteAufrufe?: readonly ts.CallExpression[];
}

/** Der Name des Aufgerufenen: `f(…)` → `f`, `x.y.f(…)` → `f`; sonst `undefined`. */
function aufgerufenerName(e: ts.Expression): string | undefined {
  if (ts.isIdentifier(e)) {
    return e.text;
  }
  if (ts.isPropertyAccessExpression(e)) {
    return e.name.text;
  }
  return undefined;
}

/** Array-Methoden, die einen übergebenen Rückruf selbst aufrufen. */
const RUECKRUF_METHODEN = new Set(["filter", "map", "flatMap", "some", "every", "find", "forEach"]);

// ================================================================================================
// NACHARBEIT 3 (Befund ben, R-1175) — NUR AUSGEFÜHRTE RÜMPFE ZÄHLEN.
// ================================================================================================
//
// Bis hierher stieg die Erhebung mit `forEachChild` in JEDEN verschachtelten Funktionsrumpf. In
// `liste() { const unbenutzt = () => isConfidential(ko.c); return kos; }` galt die Entscheidung
// damit als aufgerufen, obwohl die Ausgabe ungefiltert hinausgeht — und im Handler einer Route
// genauso. Jetzt gilt ein verschachtelter Rumpf nur als ausgeführt, wenn die Funktion
//   · als Literal unmittelbar an einen Aufruf übergeben wird (Rückruf, auch als Wert eines
//     Objektliterals, das selbst Argument ist — Fastify-Hooks wie `preValidation`),
//   · unmittelbar aufgerufen wird (`(() => …)()`),
//   · oder als BENANNTER Helfer aufgerufen bzw. als Rückruf an eine Array-Methode gereicht wird
//     (dann über `helfer` aufgelöst).
// Ein Helfer, der nur DEFINIERT wird, schützt nichts.

function istFunktionsknoten(n: ts.Node): boolean {
  return (
    ts.isArrowFunction(n) ||
    ts.isFunctionExpression(n) ||
    ts.isFunctionDeclaration(n) ||
    ts.isMethodDeclaration(n) ||
    ts.isConstructorDeclaration(n) ||
    ts.isGetAccessorDeclaration(n) ||
    ts.isSetAccessorDeclaration(n)
  );
}

/** Wird dieses Funktionsliteral an Ort und Stelle ausgeführt (Rückruf eines Aufrufs oder IIFE)? */
function istAusgefuehrtesLiteral(n: ts.Node): boolean {
  if (!ts.isArrowFunction(n) && !ts.isFunctionExpression(n)) {
    return false;
  }
  let kind: ts.Node = n;
  let eltern = n.parent;
  while (eltern && ts.isParenthesizedExpression(eltern)) {
    kind = eltern;
    eltern = eltern.parent;
  }
  if (!eltern) {
    return false;
  }
  if (ts.isCallExpression(eltern)) {
    return eltern.expression === kind || eltern.arguments.some((a) => a === kind);
  }
  // `{ preValidation: async (…) => … }` als Argument eines Aufrufs (auch verschachtelt).
  if (ts.isPropertyAssignment(eltern) && eltern.initializer === kind) {
    let objekt: ts.Node = eltern.parent;
    while (ts.isObjectLiteralExpression(objekt) && ts.isPropertyAssignment(objekt.parent)) {
      objekt = objekt.parent.parent;
    }
    return (
      ts.isObjectLiteralExpression(objekt) &&
      ts.isCallExpression(objekt.parent) &&
      objekt.parent.arguments.some((a) => a === objekt)
    );
  }
  return false;
}

/** Die benannten Helfer einer Datei — `function f() {}` und `const f = () => {}`, jede Tiefe. */
function benannteHelfer(sf: ts.Node): Map<string, ts.Node> {
  const helfer = new Map<string, ts.Node>();
  const besuche = (n: ts.Node): void => {
    if (ts.isFunctionDeclaration(n) && n.name && n.body) {
      helfer.set(n.name.text, n.body);
    }
    if (
      ts.isVariableDeclaration(n) &&
      ts.isIdentifier(n.name) &&
      n.initializer &&
      (ts.isArrowFunction(n.initializer) || ts.isFunctionExpression(n.initializer))
    ) {
      helfer.set(n.name.text, n.initializer.body);
    }
    ts.forEachChild(n, besuche);
  };
  besuche(sf);
  return helfer;
}

/**
 * Läuft über alles, was ab `wurzel` AUSGEFÜHRT wird, und meldet jeden Knoten an `besuche`.
 * Aufgerufene oder als Array-Rückruf gereichte benannte Helfer werden über `helfer` mitgelesen;
 * `beiHelfer` erfährt jeden mitgelesenen Rumpf (für die Dominanzprüfung).
 */
function laufeAusgefuehrt(
  wurzel: ts.Node,
  helfer: ReadonlyMap<string, ts.Node>,
  besuche: (x: ts.Node) => void,
  beiHelfer: (rumpf: ts.Node) => void = () => {},
): void {
  const gelesen = new Set<string>();
  const folge = (name: string): void => {
    const rumpf = helfer.get(name);
    if (rumpf && !gelesen.has(name)) {
      gelesen.add(name);
      beiHelfer(rumpf);
      lauf(rumpf, rumpf);
    }
  };
  const lauf = (x: ts.Node, start: ts.Node): void => {
    if (x !== start && istFunktionsknoten(x) && !istAusgefuehrtesLiteral(x)) {
      return;
    }
    besuche(x);
    if (ts.isCallExpression(x)) {
      const name = aufgerufenerName(x.expression);
      if (name !== undefined) {
        folge(name);
        if (RUECKRUF_METHODEN.has(name)) {
          for (const arg of x.arguments) {
            if (ts.isIdentifier(arg)) {
              folge(arg.text);
            }
          }
        }
      }
    }
    ts.forEachChild(x, (k) => lauf(k, start));
  };
  lauf(wurzel, wurzel);
}

// AUFTRAG-mega76 BLOCK C, Grenze 1: `readdirSync` war NICHT rekursiv. Ein neues Unterverzeichnis
// unter `routes/` blieb unsichtbar, solange die Untergrenze anderweitig erfüllt war — die Erhebung
// wäre still geschrumpft, ohne dass irgendeine Zahl es gemerkt hätte. Jetzt steigt sie ab.
function dateien(verzeichnis: string = ROUTES_DIR): string[] {
  const liste: string[] = [];
  for (const eintrag of readdirSync(verzeichnis, { withFileTypes: true })) {
    const pfad = join(verzeichnis, eintrag.name);
    if (eintrag.isDirectory()) {
      liste.push(...dateien(pfad));
    } else if (eintrag.name.endsWith(".ts") && !eintrag.name.endsWith(".test.ts")) {
      liste.push(pfad);
    }
  }
  if (verzeichnis === ROUTES_DIR) {
    liste.push(KOMPOSITIONSWURZEL);
  }
  return liste;
}

// R-1175 (R3): `ohneKommentare` stand hier und ENTFERNTE die Kommentare — danach stimmte keine
// Position mehr, und der Zähler konnte nur `datei:1` melden. Der Textlauf schwärzt sie jetzt
// längentreu (`kommentareGeschwaerzt` in schnittstellenErhebung.ts) und meldet jede Stelle mit
// ihrer Zeile.

// ================================================================================================
// AUFTRAG-mega76 BLOCK C, Grenze 2 — EINE DEFEKTE DATEI MUSS ALS UNLESBAR GELTEN.
// ================================================================================================
//
// `ts.createSourceFile` WIRFT bei kaputter Syntax nicht. Es liefert klaglos einen Baum mit Löchern
// und legt die Fehler in `parseDiagnostics` ab — eine interne Eigenschaft, die die öffentliche
// Typdeklaration nicht kennt. Der `try/catch` allein fing also genau NICHTS: eine syntaktisch
// defekte Routendatei hätte null Registrierungen geliefert und wäre still durchgelaufen.
//
// Der Zugriff über einen Struktur-Cast ist hier die ehrlichste Form: er sagt im Typ, was er
// erwartet, und trägt es nicht als `any` vor sich her.
function parseFehler(sf: ts.SourceFile): readonly ts.Diagnostic[] {
  return (sf as unknown as { parseDiagnostics?: readonly ts.Diagnostic[] }).parseDiagnostics ?? [];
}

// ================================================================================================
// AUFTRAG-mega76 BLOCK C, Grenze 3 — PFADDOMINANZ STATT BLOSSER ERWÄHNUNG.
// ================================================================================================
//
// DER KERN VON BENS BEFUND. `PRAEDIKAT` prüfte bis mega76 nur, ob IRGENDEIN Name des Prädikats im
// Baum der Registrierung vorkommt. Das beweist keine Dominanz — und genau deshalb bestanden die
// Fail-open-Zweige aus Block A BEI GRÜNEM SAMMLER:
//
//     reply.code(200).send(kos ? await sichtbarePaare(user, offen, kos) : offen);
//     if (!conflict || (kos && !(await paarSichtbar(user, conflict.koA, conflict.koB, kos)))) {
//
// Beide NENNEN das Prädikat. Beide lassen es aus, wenn `kos` fehlt. Der Sammler sah nur den Namen.
//
// DIE ZWEI FORMEN, die hier ab jetzt rot sind — und nur sie, weil nur sie den Schutz WEGLASSEN:
//
//   · `bedingung ? <mit Prädikat> : <ohne>` — ein Zweig schützt, der andere gibt das alte
//     Ergebnis heraus. Egal welcher Zweig das Prädikat trägt: einer davon kommt ohne aus.
//   · `bedingung && <mit Prädikat>` — die linke Seite ist ein TOR VOR dem Schutz. Ist sie falsch,
//     läuft der Schutz nicht.
//
// AUSDRÜCKLICH NICHT ROT: `<ohne> || <mit Prädikat>`. Dort ist die linke Seite ein ZUSÄTZLICHER
// Ablehnungsgrund, kein Tor — `if (!obj || !(await urteile(…)).sichtbar)` lehnt bereits ab, wenn
// `!obj` greift. Diese Form ist fail-closed und muss erlaubt bleiben, sonst zwingt der Wächter
// den Code in eine schlechtere Gestalt.
//
// BENANNTE GRENZE: das ist eine SYNTAKTISCHE Dominanzprüfung, keine Datenflussanalyse. Sie fängt
// die zwei Formen, an denen dieses Projekt zweimal gescheitert ist; sie beweist nicht, dass jeder
// denkbare Rückgabepfad durch das Prädikat läuft. Was sie NICHT kann, belegen die Draht-Tests
// (mega76-schutz-erzwungen.test.ts pinnt das Antwortverhalten ohne Schutzabhängigkeit).
function nenntPraedikat(n: ts.Node): boolean {
  if (ts.isIdentifier(n) && PRAEDIKAT_NAMEN.test(n.text)) {
    return true;
  }
  let treffer = false;
  ts.forEachChild(n, (kind) => {
    treffer = treffer || nenntPraedikat(kind);
  });
  return treffer;
}

/** Die Stellen, an denen der Schutz in dieser Registrierung BEDINGT ist. Leer = dominant. */
// Ein Zweig OHNE Prädikat ist unschädlich, wenn er eine KONSTANTE VERWEIGERUNG ist — dann fehlt
// dort nicht der Schutz, dort steht das Nein schon ausgeschrieben. Genau diese Form tragen die
// drei fail-closed Stellen im Bestand: `traeger ? darfSehen(…) : false` (ko-routes.ts:420),
// `obj ? await urteile(…) : { sichtbar: false, vertraulich: true }` (object-routes.ts:199) und
// `… ? { sichtbar: true, … } : { sichtbar: false }` (provenance-routes.ts:102). Ein Wächter, der
// sie rot macht, zwingt den Code in eine schlechtere Gestalt — und wird deshalb abgeschaltet.
function istVerweigerung(n: ts.Node): boolean {
  if (n.kind === ts.SyntaxKind.FalseKeyword || n.kind === ts.SyntaxKind.NullKeyword) {
    return true;
  }
  if (ts.isIdentifier(n) && n.text === "undefined") {
    return true;
  }
  if (ts.isArrayLiteralExpression(n) && n.elements.length === 0) {
    return true;
  }
  if (ts.isObjectLiteralExpression(n)) {
    return n.properties.some(
      (prop) =>
        ts.isPropertyAssignment(prop) &&
        ts.isIdentifier(prop.name) &&
        prop.name.text === "sichtbar" &&
        prop.initializer.kind === ts.SyntaxKind.FalseKeyword,
    );
  }
  return false;
}

// Trägt dieser Teilbaum eine NEGIERTE Prädikat-Auswertung (`!darfSehen(…)`)? Das ist der
// Unterschied zwischen den beiden `&&`-Formen:
//   · `A && schutz(…)`   → wahr heisst „erlaubt". Ein falsches A heisst „nicht erlaubt". FAIL-CLOSED.
//   · `A && !schutz(…)`  → wahr heisst „ablehnen". Ein falsches A heisst „NICHT ablehnen". FAIL-OPEN.
// Die zweite Form ist die aus conflicts-routes.ts:36 vor mega76.
function negiertPraedikat(n: ts.Node): boolean {
  if (
    ts.isPrefixUnaryExpression(n) &&
    n.operator === ts.SyntaxKind.ExclamationToken &&
    nenntPraedikat(n.operand)
  ) {
    return true;
  }
  let treffer = false;
  ts.forEachChild(n, (kind) => {
    treffer = treffer || negiertPraedikat(kind);
  });
  return treffer;
}

function bedingterSchutz(registrierung: ts.Node, sf: ts.SourceFile): string[] {
  const stellen: string[] = [];
  const zeile = (n: ts.Node): number => sf.getLineAndCharacterOfPosition(n.getStart()).line + 1;
  const besuche = (n: ts.Node): void => {
    if (ts.isConditionalExpression(n)) {
      const dann = nenntPraedikat(n.whenTrue);
      const sonst = nenntPraedikat(n.whenFalse);
      const ungeschuetzt = dann ? n.whenFalse : n.whenTrue;
      if (dann !== sonst && !istVerweigerung(ungeschuetzt)) {
        stellen.push(
          `Zeile ${zeile(n)}: ein Zweig einer Verzweigung schützt, der andere gibt Daten heraus`,
        );
      }
    }
    if (
      ts.isBinaryExpression(n) &&
      n.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken &&
      negiertPraedikat(n.right) &&
      !nenntPraedikat(n.left)
    ) {
      stellen.push(
        `Zeile ${zeile(n)}: '&&' stellt ein Tor VOR eine Ablehnung — fehlt es, wird nicht abgelehnt`,
      );
    }
    ts.forEachChild(n, besuche);
  };
  besuche(registrierung);
  return stellen;
}

// ================================================================================================
// DIE ERHEBUNG EINER DATEI — herausgezogen, damit sie KALIBRIERBAR ist.
// ================================================================================================
//
// AUFTRAG-mega76 BLOCK C: solange dieser Code nur über dem echten Bestand lief, war „grün" nicht
// von „prüft nichts" zu unterscheiden. Als benannte Funktion lässt er sich mit einem
// SYNTHETISCHEN Quelltext füttern, dessen richtige Antwort bekannt ist — genau das tun die
// Kalibrierungen unten.
interface Dateierhebung {
  funde: Fund[];
  unlesbar: string[];
  zaehlerAbweichung: string[];
}

function erhebeDatei(datei: string, text: string): Dateierhebung {
  const funde: Fund[] = [];
  const unlesbar: string[] = [];
  const zaehlerAbweichung: string[] = [];
  {
    let sf: ts.SourceFile;
    try {
      sf = ts.createSourceFile(datei, text, ts.ScriptTarget.Latest, true);
    } catch (fehler) {
      unlesbar.push(`${datei}:1 — nicht parsebar (${String(fehler)})`);
      return { funde, unlesbar, zaehlerAbweichung };
    }
    // mega76 C, Grenze 2: der Wurf allein genügt nicht — die Fehler stehen im Baum.
    const fehler = parseFehler(sf);
    if (fehler.length > 0) {
      unlesbar.push(
        `${datei}:1 — ${fehler.length} Syntaxfehler beim Parsen (parseDiagnostics). Die Erhebung dieser Datei wäre unvollständig.`,
      );
      return { funde, unlesbar, zaehlerAbweichung };
    }
    // AUFTRAG-mega76 BLOCK C: alle lokal deklarierten Funktionen dieser Datei — gleich ob
    // `function f() {}` oder `const f = () => {}`, gleich auf welcher Verschachtelungstiefe. Der
    // Scan unten steigt in sie hinein, statt einem Namen zu glauben.
    const lokaleHelfer = new Map<string, ts.Node>();
    const sammleHelfer = (n: ts.Node): void => {
      if (ts.isFunctionDeclaration(n) && n.name && n.body) {
        lokaleHelfer.set(n.name.text, n.body);
      }
      if (
        ts.isVariableDeclaration(n) &&
        ts.isIdentifier(n.name) &&
        n.initializer &&
        (ts.isArrowFunction(n.initializer) || ts.isFunctionExpression(n.initializer))
      ) {
        lokaleHelfer.set(n.name.text, n.initializer.body);
      }
      ts.forEachChild(n, sammleHelfer);
    };
    sammleHelfer(sf);

    // R-1175 (R2): Konstanten derselben Datei, damit `app.get(PFAD, …)` ein Fund ist.
    const konstanten = zeichenkettenKonstanten(sf);
    // R-1175 (R3): die Methodennamen, die der Syntaxbaum beurteilt hat — der Textlauf unten
    // meldet jede Stelle, die NICHT darunter ist, mit ihrer Zeile.
    const gelesen = new Set<number>();
    // Nacharbeit 2: die Serverinstanzen dieser Datei, unabhängig vom Namen (schnittstellenErhebung.ts).
    const instanzen = serverInstanzen(sf);
    let bekannteRegistrierungen:
      | ReturnType<typeof erhebeRegistrierungen>["registrierungen"]
      | undefined;
    const registrierungsHandler = (ref: ts.Identifier): ts.Node | undefined => {
      const bindet = (name: ts.BindingName): boolean =>
        ts.isIdentifier(name)
          ? name.text === ref.text
          : name.elements.some((e) => ts.isBindingElement(e) && bindet(e.name));
      for (let bereich: ts.Node | undefined = ref.parent; bereich; bereich = bereich.parent) {
        if (ts.isWithStatement(bereich) || ts.isCaseBlock(bereich)) return undefined;
        if (
          (ts.isFunctionLike(bereich) && bereich.parameters.some((p) => bindet(p.name))) ||
          ((ts.isFunctionExpression(bereich) || ts.isClassExpression(bereich)) &&
            bereich.name?.text === ref.text) ||
          (ts.isCatchClause(bereich) &&
            bereich.variableDeclaration &&
            bindet(bereich.variableDeclaration.name))
        ) {
          return undefined;
        }
        if (
          ts.isForStatement(bereich) ||
          ts.isForInStatement(bereich) ||
          ts.isForOfStatement(bereich)
        ) {
          const init = bereich.initializer;
          if (
            init &&
            ts.isVariableDeclarationList(init) &&
            init.declarations.some((d) => bindet(d.name))
          ) {
            return undefined;
          }
        }
        if (!(ts.isBlock(bereich) || ts.isSourceFile(bereich) || ts.isModuleBlock(bereich))) {
          continue;
        }
        const bindungen = new Set<ts.Node>();
        for (const s of bereich.statements) {
          if (ts.isVariableStatement(s)) {
            for (const d of s.declarationList.declarations) {
              if (bindet(d.name)) bindungen.add(d);
            }
          } else if (
            (ts.isFunctionDeclaration(s) ||
              ts.isClassDeclaration(s) ||
              ts.isEnumDeclaration(s) ||
              ts.isModuleDeclaration(s)) &&
            s.name?.text === ref.text
          ) {
            bindungen.add(s);
          } else if (ts.isImportEqualsDeclaration(s) && s.name.text === ref.text) {
            bindungen.add(s);
          } else if (ts.isImportDeclaration(s) && s.importClause) {
            const k = s.importClause;
            const namen = k.namedBindings;
            if (
              k.name?.text === ref.text ||
              (namen && ts.isNamespaceImport(namen) && namen.name.text === ref.text) ||
              (namen &&
                ts.isNamedImports(namen) &&
                namen.elements.some((e) => e.name.text === ref.text))
            ) {
              bindungen.add(s);
            }
          }
        }
        const sammleVar = (k: ts.Node): void => {
          if (k !== bereich && ts.isFunctionLike(k)) return;
          if (
            ts.isVariableDeclaration(k) &&
            ts.isVariableDeclarationList(k.parent) &&
            !(k.parent.flags & ts.NodeFlags.BlockScoped) &&
            bindet(k.name)
          ) {
            bindungen.add(k);
          }
          ts.forEachChild(k, sammleVar);
        };
        sammleVar(bereich);
        if (bindungen.size === 0) continue;
        if (bindungen.size !== 1) return undefined;
        let geaendert = false;
        const nennt = (k: ts.Node): boolean =>
          (ts.isIdentifier(k) && k.text === ref.text) || ts.forEachChild(k, nennt) === true;
        const pruefeSchreiben = (k: ts.Node): void => {
          if (
            (istZuweisung(k) && nennt(k.left)) ||
            ((ts.isForInStatement(k) || ts.isForOfStatement(k)) &&
              !ts.isVariableDeclarationList(k.initializer) &&
              nennt(k.initializer)) ||
            ((ts.isPrefixUnaryExpression(k) || ts.isPostfixUnaryExpression(k)) &&
              ts.isIdentifier(k.operand) &&
              k.operand.text === ref.text &&
              (k.operator === ts.SyntaxKind.PlusPlusToken ||
                k.operator === ts.SyntaxKind.MinusMinusToken))
          ) {
            geaendert = true;
          }
          ts.forEachChild(k, pruefeSchreiben);
        };
        pruefeSchreiben(bereich);
        if (geaendert) return undefined;
        const d = [...bindungen][0];
        if (d && ts.isFunctionDeclaration(d) && d.body) return d.body;
        if (
          d &&
          ts.isVariableDeclaration(d) &&
          ts.isIdentifier(d.name) &&
          ts.isVariableDeclarationList(d.parent) &&
          d.parent.flags & ts.NodeFlags.Const &&
          d.getStart(sf) < ref.getStart(sf) &&
          d.initializer &&
          (ts.isArrowFunction(d.initializer) || ts.isFunctionExpression(d.initializer))
        ) {
          return d.initializer.body;
        }
        return undefined;
      }
      return undefined;
    };

    const besuche = (n: ts.Node): void => {
      if (ts.isCallExpression(n) && ts.isPropertyAccessExpression(n.expression)) {
        const methode = n.expression.name.text;
        const pfad = pfadVon(n.arguments[0], konstanten);
        const empfaenger = n.expression.expression;
        const pfade = pfad?.startsWith("/") ? [pfad] : [];
        if (METHODEN.has(methode)) {
          gelesen.add(n.expression.name.getStart(sf));
        }
        if (
          METHODEN.has(methode) &&
          !pfad?.startsWith("/") &&
          ts.isIdentifier(empfaenger) &&
          instanzen.has(empfaenger.text)
        ) {
          const zeile = sf.getLineAndCharacterOfPosition(n.getStart(sf)).line + 1;
          const aufrufText = n.getText(sf);
          let zeugen = 0;
          const zaehleZeugen = (knoten: ts.Node): void => {
            if (
              ts.isCallExpression(knoten) &&
              ts.isPropertyAccessExpression(knoten.expression) &&
              knoten.expression.name.text === methode &&
              sf.getLineAndCharacterOfPosition(knoten.getStart(sf)).line + 1 === zeile &&
              knoten.getText(sf) === aufrufText
            )
              zeugen++;
            ts.forEachChild(knoten, zaehleZeugen);
          };
          zaehleZeugen(sf);
          if (zeugen === 1) {
            bekannteRegistrierungen ??= erhebeRegistrierungen(datei, text).registrierungen;
            pfade.push(
              ...bekannteRegistrierungen
                .filter(
                  (r) =>
                    r.datei === datei &&
                    r.methode === methode.toUpperCase() &&
                    r.zeile === zeile &&
                    r.aufruf === aufrufText,
                )
                .map((r) => r.pfad),
            );
          }
          if (pfade.length === 0) {
            unlesbar.push(
              `${datei}:${sf.getLineAndCharacterOfPosition(n.getStart()).line + 1} — ${empfaenger.text}.${methode}(…) mit einem Pfad, den der Sammler nicht auflösen kann (weder Literal noch Konstante dieser Datei). Ein Leseweg ohne Urteil wäre unsichtbar.`,
            );
          }
        }
        for (const pfad of METHODEN.has(methode) ? pfade : []) {
          let praedikatImAufruf = false;
          const rechte = new Set<string>();
          const aufrufe = new Set<string>();
          const ausgefuehrteAufrufe: ts.CallExpression[] = [];
          // Die Rümpfe der lokalen Helfer, in die dieser Fund hineingelaufen ist — die
          // Dominanzprüfung unten muss sie mitlesen, sonst verstecken sich Fail-open-Zweige
          // einfach eine Funktion tiefer.
          const mitgelesen: ts.Node[] = [];
          // NACHARBEIT 2 (Befund ben, R-1175): nur ein AUFRUF zählt, keine blosse Namensnennung.
          // NACHARBEIT 3 (Befund ben): und nur in AUSGEFÜHRTEN Rümpfen — ein im Handler bloss
          // definierter Helfer (`const unbenutzt = () => darfSehen(…)`) schützt nichts
          // (`laufeAusgefuehrt`, s. dort).
          const argument = n.arguments[n.arguments.length - 1];
          const handler =
            argument && ts.isIdentifier(argument) ? registrierungsHandler(argument) : undefined;
          if (handler) mitgelesen.push(handler);
          // Nur der gebundene Handler wird zusätzlich ausgeführt; keine globale Helfer-Namenskarte.
          for (const wurzel of handler ? [n, handler] : [n]) {
            laufeAusgefuehrt(
              wurzel,
              wurzel === n ? lokaleHelfer : new Map<string, ts.Node>(),
              (x) => {
                if (ts.isCallExpression(x)) {
                  ausgefuehrteAufrufe.push(x);
                  const name = aufgerufenerName(x.expression);
                  if (name !== undefined) {
                    aufrufe.add(name);
                    if (PRAEDIKAT_NAMEN.test(name)) {
                      praedikatImAufruf = true;
                    }
                  }
                }
                if (ts.isStringLiteral(x) && /^(ko|users|conflict)\.[a-z]+$/.test(x.text)) {
                  rechte.add(x.text);
                }
              },
              (rumpf) => mitgelesen.push(rumpf),
            );
          }
          // Das geforderte Routenrecht (KURATORENTOR) wird wie bisher am ganzen Aufruf gelesen —
          // es ist eine Angabe der Registrierung, kein Schutz, der ausgeführt werden müsste.
          const sammleRechte = (x: ts.Node): void => {
            if (ts.isStringLiteral(x) && /^(ko|users|conflict)\.[a-z]+$/.test(x.text)) {
              rechte.add(x.text);
            }
            ts.forEachChild(x, sammleRechte);
          };
          sammleRechte(n);
          funde.push({
            schluessel: `${methode.toUpperCase()} ${pfad}`,
            datei,
            zeile: sf.getLineAndCharacterOfPosition(n.getStart()).line + 1,
            praedikatImAufruf,
            bedingt: [n, ...mitgelesen].flatMap((teil) => bedingterSchutz(teil, sf)),
            rechte,
            aufrufe,
            aufrufText: n.getText(sf),
            ausgefuehrteAufrufe,
          });
        }
      }
      ts.forEachChild(n, besuche);
    };
    besuche(sf);

    // (2) DER UNABHÄNGIGE ZÄHLER. Er fragt NUR in eine Richtung: sieht der rohe Text eine Stelle,
    // die WIE eine Registrierung aussieht, die der Syntaxbaum aber NICHT als Fund geliefert hat?
    // Genau das ist der Fall „der Sammler konnte eine Bauform nicht lesen".
    //
    // Die Gegenrichtung (Text sieht weniger) ist KEIN Fehler: der Textlauf ist bewusst grob und
    // verpasst etwa mehrzeilige Typparameter. Er ist ein Sicherheitsnetz unter dem Syntaxbaum,
    // nicht sein Gegenbeweis — und das steht hier, damit niemand die Zahlen für gleichwertig hält.
    //
    // R-1175 (R3): nicht mehr als SUMME je Datei (`datei:1`, „Text sieht n, Baum m"), sondern JE
    // STELLE mit Zeile — und neben `("/…` auch jedes `app.<methode>(`, gleich welchen Pfades, und
    // jedes `.route(`. Dieselbe Regel wie im Routen-Audit (schnittstellenErhebung.ts).
    zaehlerAbweichung.push(...textlaufLuecken(sf, datei, gelesen));
  }
  return { funde, unlesbar, zaehlerAbweichung };
}

const ERHEBUNG = (() => {
  // R-1175 (R1): die alte Verzeichniswahl BLEIBT (sie ist die gemessene Untergrenze), und dazu
  // kommt jede Produktdatei unter `services/**`, die WIE eine Routendatei aussieht.
  const alle = [...new Set([...dateien(), ...routenquellen()])];
  const funde: Fund[] = [];
  const unlesbar: string[] = [];
  const zaehlerAbweichung: string[] = [];
  for (const datei of alle) {
    const teil = erhebeDatei(datei, readFileSync(join(REPO_WURZEL, datei), "utf8"));
    funde.push(...teil.funde);
    unlesbar.push(...teil.unlesbar);
    zaehlerAbweichung.push(...teil.zaehlerAbweichung);
  }
  return { funde, unlesbar, zaehlerAbweichung, dateizahl: alle.length };
})();

// ================================================================================================
// NACHARBEIT 2 (Befund ben, R-1175) — DIENST_FILTERT IST KEIN LESEURTEIL MEHR, SONDERN EIN WEG.
// ================================================================================================
//
// Bis hierher genügte für einen wissensführenden Dienstweg eine Fundstelle in Prosa. Wer den Filter
// im Dienst entfernte, liess den Sammler grün. Jetzt muss der Eintrag den Weg NENNEN — Registrierung
// → Glied für Glied → Entscheidung — und der Sammler geht ihn im Syntaxbaum nach: jedes Glied muss
// in seiner Datei als Funktion/Methode stehen und das nächste wirklich AUFRUFEN, das letzte die
// Entscheidung. Was fehlt oder nicht lesbar ist, ist rot mit Datei und Zeile.
//
// BENANNTE GRENZEN: Glieder werden über ihren NAMEN in der genannten Datei gefunden, nicht über den
// Typprüfer; nachgewiesen ist, dass der Weg die Entscheidung AUFRUFT, nicht, dass jeder Rückgabepfad
// durch sie läuft (dieselbe syntaktische Grenze wie bei PRAEDIKAT).

/**
 * Die Namen aller in diesem Rumpf TATSÄCHLICH AUFGERUFENEN Funktionen und Methoden — nur in
 * ausgeführten Teilen (NACHARBEIT 3, `laufeAusgefuehrt`); aufgerufene Helfer der Datei mitgelesen.
 */
function aufrufeIn(knoten: ts.Node, helfer: ReadonlyMap<string, ts.Node>): Set<string> {
  const namen = new Set<string>();
  laufeAusgefuehrt(knoten, helfer, (n) => {
    if (ts.isCallExpression(n)) {
      const name = aufgerufenerName(n.expression);
      if (name !== undefined) {
        namen.add(name);
      }
    }
  });
  return namen;
}

/** Der Rumpf der ersten Funktion oder Methode dieses Namens in der Datei, samt Zeile. */
interface Funktionsfund {
  rumpf: ts.Node;
  zeile: number;
  knoten: ts.SignatureDeclarationBase;
}

function funktionsRumpf(sf: ts.SourceFile, name: string): Funktionsfund | undefined {
  let treffer: Funktionsfund | undefined;
  const heisst = (k: ts.Node | undefined): boolean =>
    k !== undefined && (ts.isIdentifier(k) || ts.isPrivateIdentifier(k)) && k.text === name;
  const zeile = (n: ts.Node): number => sf.getLineAndCharacterOfPosition(n.getStart(sf)).line + 1;
  const besuche = (n: ts.Node): void => {
    if (treffer) {
      return;
    }
    if ((ts.isFunctionDeclaration(n) || ts.isMethodDeclaration(n)) && heisst(n.name) && n.body) {
      treffer = { rumpf: n.body, zeile: zeile(n), knoten: n };
      return;
    }
    if (
      (ts.isVariableDeclaration(n) ||
        ts.isPropertyDeclaration(n) ||
        (ts.isPropertyAssignment(n) && ts.isIdentifier(n.name))) &&
      heisst(n.name) &&
      n.initializer &&
      (ts.isArrowFunction(n.initializer) || ts.isFunctionExpression(n.initializer))
    ) {
      treffer = { rumpf: n.initializer.body, zeile: zeile(n), knoten: n.initializer };
      return;
    }
    ts.forEachChild(n, besuche);
  };
  besuche(sf);
  return treffer;
}

// ================================================================================================
// NACHARBEIT 5 (Befund ben, R-1175) — DIE ÜBERGABE, NICHT NUR DIE NAMEN.
// ================================================================================================
//
// Bis hierher genügte, dass die Route `sichtbarkeitsfilterFuer` IRGENDWO aufrief und der Dienst
// IRGENDEINEN Aufruf namens `sichtbar` enthielt. `sichtbarkeitsfilterFuer(user);
// reply.send(await output.listEligible());` war damit grün — und der Dienst lief mit seinem
// Vorgabewert, der alles durchlässt. Jetzt wird die ARGUMENTBINDUNG nachgegangen:
//   · jeder ausgeführte Aufruf des ersten Glieds in der Route übergibt an `filter` einen Ausdruck,
//     der sich auf einen Aufruf der zentralen Entscheidung zurückführen lässt (direkt, über eine
//     Konstante/Variable mit ALLEN Zuweisungen, über eine Objekteigenschaft samt Spreads, über
//     beide Zweige einer Bedingung);
//   · jedes Glied reicht seinen Filterparameter an derselben Stelle des nächsten Glieds weiter;
//   · das letzte Glied ruft genau diesen Parameter auf.
// Was sich nicht so zurückführen lässt — fehlend, ersetzt, unauflösbar — ist rot mit Datei:Zeile.

function ohneHuelleAusdruck(n: ts.Expression): ts.Expression {
  let x = n;
  while (
    ts.isParenthesizedExpression(x) ||
    ts.isAsExpression(x) ||
    ts.isNonNullExpression(x) ||
    ts.isSatisfiesExpression(x)
  ) {
    x = x.expression;
  }
  return x;
}

/** Ist das eine Zuweisung (`=`, `??=`, `||=`, `+=` …)? */
function istZuweisung(n: ts.Node): n is ts.BinaryExpression {
  return (
    ts.isBinaryExpression(n) &&
    n.operatorToken.kind >= ts.SyntaxKind.FirstAssignment &&
    n.operatorToken.kind <= ts.SyntaxKind.LastAssignment
  );
}

/** Der Block, in dem dieser Bezeichner als Variable deklariert ist, samt Deklaration. */
function deklarationVon(
  id: ts.Identifier,
): { bereich: ts.Node; deklaration: ts.VariableDeclaration } | undefined {
  for (let p: ts.Node | undefined = id.parent; p; p = p.parent) {
    if (!(ts.isBlock(p) || ts.isSourceFile(p) || ts.isModuleBlock(p))) {
      continue;
    }
    for (const anweisung of p.statements) {
      if (!ts.isVariableStatement(anweisung)) {
        continue;
      }
      for (const d of anweisung.declarationList.declarations) {
        if (ts.isIdentifier(d.name) && d.name.text === id.text) {
          return { bereich: p, deklaration: d };
        }
      }
    }
  }
  return undefined;
}

/** Alle Werte, die dieser Bezeichner annehmen kann: Initialisierer plus jede Zuweisung im Block. */
function wertDefinitionen(id: ts.Identifier): ts.Expression[] | undefined {
  const fund = deklarationVon(id);
  if (!fund) {
    return undefined;
  }
  const werte: ts.Expression[] = fund.deklaration.initializer ? [fund.deklaration.initializer] : [];
  const sammle = (n: ts.Node): void => {
    // Nacharbeit 7: jede Zuweisungsart (auch `??=`, `||=`), nicht nur `=`.
    if (istZuweisung(n) && ts.isIdentifier(n.left) && n.left.text === id.text) {
      werte.push(n.right);
    }
    ts.forEachChild(n, sammle);
  };
  sammle(fund.bereich);
  return werte.length > 0 ? werte : undefined;
}

// ================================================================================================
// NACHARBEIT 7 (Befund ben, R-1175) — SCHREIBZUGRIFFE AUF DEN FILTER.
// ================================================================================================
//
// Bis hierher sah die Übergabeprüfung nur das Objektliteral bzw. den Parameternamen. Sie hielt
// `const deps = { sichtbar: sichtbarkeitsfilterFuer(user) }; deps.sichtbar = () => true;
// dienst.liste(deps);` für geschützt — und im Dienst `sichtbar = () => true; return
// kos.filter((k) => sichtbar(k));` ebenso. Jetzt werden Schreibzugriffe gesucht:
//   · auf eine Filtereigenschaft vor der Übergabe (`obj.eig = …` zählt als weiterer Wert und muss
//     selbst zentral sein; `obj[…] = …`, `delete obj.eig`, `Object.assign(obj, …)` und
//     zusammengesetzte Zuweisungen sind nicht auflösbar und damit rot);
//   · auf den Filterparameter eines Glieds (jede Zuweisung an ihn oder an seine Filtereigenschaft,
//     `delete`, `Object.assign`) — ein Dienst ersetzt die übergebene Entscheidung nicht.

interface Schreibzugriff {
  knoten: ts.Node;
  /** Bei schlichtem `obj.eig = wert`: der neue Wert. Sonst nicht auflösbar. */
  wert?: ts.Expression;
}

/** Schreibzugriffe auf `objekt` (ohne Eigenschaft) bzw. auf `objekt.eigenschaft` in `bereich`. */
function schreibzugriffe(bereich: ts.Node, objekt: string, eigenschaft?: string): Schreibzugriff[] {
  const treffer: Schreibzugriff[] = [];
  const istObjekt = (e: ts.Expression): boolean => {
    const x = ohneHuelleAusdruck(e);
    return ts.isIdentifier(x) && x.text === objekt;
  };
  const zielt = (ziel: ts.Expression): boolean => {
    const x = ohneHuelleAusdruck(ziel);
    if (eigenschaft === undefined) {
      return istObjekt(x);
    }
    return (
      (ts.isPropertyAccessExpression(x) &&
        x.name.text === eigenschaft &&
        istObjekt(x.expression)) ||
      (ts.isElementAccessExpression(x) && istObjekt(x.expression))
    );
  };
  const besuche = (n: ts.Node): void => {
    if (istZuweisung(n) && zielt(n.left)) {
      const x = ohneHuelleAusdruck(n.left);
      const schlicht =
        n.operatorToken.kind === ts.SyntaxKind.EqualsToken &&
        (eigenschaft === undefined || ts.isPropertyAccessExpression(x));
      treffer.push(schlicht ? { knoten: n, wert: n.right } : { knoten: n });
    }
    if (ts.isDeleteExpression(n) && zielt(n.expression)) {
      treffer.push({ knoten: n });
    }
    if (
      eigenschaft !== undefined &&
      ts.isCallExpression(n) &&
      ts.isPropertyAccessExpression(n.expression) &&
      n.expression.name.text === "assign" &&
      ts.isIdentifier(n.expression.expression) &&
      n.expression.expression.text === "Object" &&
      n.arguments[0] !== undefined &&
      istObjekt(n.arguments[0])
    ) {
      treffer.push({ knoten: n });
    }
    ts.forEachChild(n, besuche);
  };
  besuche(bereich);
  return treffer;
}

/** Lässt sich dieser Ausdruck vollständig auf einen Aufruf der zentralen Entscheidung zurückführen? */
function istZentraleEntscheidung(n: ts.Expression, tiefe = 0): boolean {
  if (tiefe > 6) {
    return false;
  }
  const x = ohneHuelleAusdruck(n);
  if (ts.isCallExpression(x)) {
    const name = aufgerufenerName(x.expression);
    return name !== undefined && ZENTRALE_ENTSCHEIDUNGEN.has(name);
  }
  if (ts.isConditionalExpression(x)) {
    return (
      istZentraleEntscheidung(x.whenTrue, tiefe + 1) &&
      istZentraleEntscheidung(x.whenFalse, tiefe + 1)
    );
  }
  if (ts.isIdentifier(x)) {
    const werte = wertDefinitionen(x);
    return werte?.every((w) => istZentraleEntscheidung(w, tiefe + 1)) ?? false;
  }
  return false;
}

interface Eigenschaftslage {
  /** Die Ausdrücke, die die Eigenschaft tragen können. */
  werte: ts.Expression[];
  /** Ist sie sicher gesetzt (auf jedem Zweig)? */
  sicher: boolean;
  /** Könnte ein nicht lesbarer Spread sie überschreiben? */
  unklar: boolean;
}

/** Welche Werte trägt `name` in diesem Objektausdruck — samt Spreads und Bedingungen? */
function eigenschaftIn(n: ts.Expression, name: string, tiefe = 0): Eigenschaftslage {
  const unklar: Eigenschaftslage = { werte: [], sicher: false, unklar: true };
  if (tiefe > 6) {
    return unklar;
  }
  const x = ohneHuelleAusdruck(n);
  if (ts.isIdentifier(x)) {
    const werte = wertDefinitionen(x);
    if (werte === undefined) {
      return unklar;
    }
    const lagen = werte.map((w) => eigenschaftIn(w, name, tiefe + 1));
    // Nacharbeit 7: nachträgliche Schreibzugriffe auf `x.name` im Deklarationsblock. Ein schlichtes
    // `x.name = wert` ist ein weiterer möglicher Wert; alles andere ist nicht auflösbar.
    const bereich = deklarationVon(x)?.bereich;
    const zugriffe = bereich ? schreibzugriffe(bereich, x.text, name) : [];
    return {
      werte: [
        ...lagen.flatMap((l) => l.werte),
        ...zugriffe.flatMap((z) => (z.wert ? [z.wert] : [])),
      ],
      // Eine nachträgliche Zuweisung macht die Eigenschaft nicht SICHER (sie kann bedingt sein).
      sicher: lagen.every((l) => l.sicher),
      unklar: lagen.some((l) => l.unklar) || zugriffe.some((z) => z.wert === undefined),
    };
  }
  if (ts.isConditionalExpression(x)) {
    const a = eigenschaftIn(x.whenTrue, name, tiefe + 1);
    const b = eigenschaftIn(x.whenFalse, name, tiefe + 1);
    return {
      werte: [...a.werte, ...b.werte],
      sicher: a.sicher && b.sicher,
      unklar: a.unklar || b.unklar,
    };
  }
  if (!ts.isObjectLiteralExpression(x)) {
    return unklar;
  }
  let lage: Eigenschaftslage = { werte: [], sicher: false, unklar: false };
  for (const prop of x.properties) {
    if (ts.isPropertyAssignment(prop) && ts.isIdentifier(prop.name) && prop.name.text === name) {
      lage = { werte: [prop.initializer], sicher: true, unklar: false };
    } else if (ts.isShorthandPropertyAssignment(prop) && prop.name.text === name) {
      lage = { werte: [prop.name], sicher: true, unklar: false };
    } else if (ts.isSpreadAssignment(prop)) {
      const innen = eigenschaftIn(prop.expression, name, tiefe + 1);
      if (innen.unklar) {
        lage = { ...lage, unklar: true };
      } else if (innen.sicher) {
        lage = { werte: innen.werte, sicher: true, unklar: false };
      } else if (innen.werte.length > 0) {
        lage = { ...lage, werte: [...lage.werte, ...innen.werte] };
      }
    }
  }
  return lage;
}

/** Trägt dieses Argument (bzw. seine Eigenschaft) die zentrale Entscheidung? */
function uebergibtZentral(
  aufruf: ts.CallExpression,
  filter: { index: number; eigenschaft?: string },
): boolean {
  const arg = aufruf.arguments[filter.index];
  if (!arg) {
    return false;
  }
  if (filter.eigenschaft === undefined) {
    return istZentraleEntscheidung(arg);
  }
  const lage = eigenschaftIn(arg, filter.eigenschaft);
  return (
    lage.sicher &&
    !lage.unklar &&
    lage.werte.length > 0 &&
    lage.werte.every((w) => istZentraleEntscheidung(w))
  );
}

/** Die ausgeführten Aufrufknoten in einem Rumpf (samt aufgerufener Helfer der Datei). */
function ausgefuehrteAufrufeIn(
  knoten: ts.Node,
  helfer: ReadonlyMap<string, ts.Node>,
): ts.CallExpression[] {
  const aufrufe: ts.CallExpression[] = [];
  laufeAusgefuehrt(knoten, helfer, (n) => {
    if (ts.isCallExpression(n)) {
      aufrufe.push(n);
    }
  });
  return aufrufe;
}

/** Der Name des Parameters an `index` — nur ein schlichter Bezeichner zählt. */
function parameterAn(f: ts.SignatureDeclarationBase, index: number): string | undefined {
  const p = f.parameters[index];
  return p && ts.isIdentifier(p.name) ? p.name.text : undefined;
}

/** Ruft dieser Aufruf den Filter `param` (bzw. `param.eigenschaft`) selbst auf? */
function ruftFilter(aufruf: ts.CallExpression, param: string, eigenschaft?: string): boolean {
  const e = ohneHuelleAusdruck(aufruf.expression);
  if (eigenschaft === undefined) {
    return ts.isIdentifier(e) && e.text === param;
  }
  return (
    ts.isPropertyAccessExpression(e) &&
    e.name.text === eigenschaft &&
    ts.isIdentifier(e.expression) &&
    e.expression.text === param
  );
}

function zeileVon(n: ts.Node): number {
  const sf = n.getSourceFile();
  return sf.getLineAndCharacterOfPosition(n.getStart(sf)).line + 1;
}

/** Nacharbeit 5: die Übergabe der Entscheidung durch die ganze Kette — leer = belegt. */
function pruefeUebergabe(
  schluessel: string,
  kette: readonly Glied[],
  fund: Pick<Fund, "datei" | "zeile" | "ausgefuehrteAufrufe">,
  lies: (datei: string) => string,
): string[] {
  const ort = `${fund.datei}:${fund.zeile}`;
  const erstes = kette[0];
  if (!erstes || fund.ausgefuehrteAufrufe === undefined) {
    return [
      `${ort} — ${schluessel}: Übergabe nicht prüfbar (keine Kette oder keine Aufrufknoten).`,
    ];
  }
  if (kette.some((g) => g.filter === undefined)) {
    return [`${ort} — ${schluessel}: ein Glied nennt nicht, wo der Filter ankommt (filter).`];
  }
  const anErstes = fund.ausgefuehrteAufrufe.filter(
    (c) => aufgerufenerName(c.expression) === erstes.funktion,
  );
  if (anErstes.length === 0) {
    return [`${ort} — ${schluessel}: ruft das Glied ${erstes.funktion} nicht auf.`];
  }
  const maengel: string[] = [];
  for (const c of anErstes) {
    if (!uebergibtZentral(c, erstes.filter ?? { index: -1 })) {
      maengel.push(
        `${fund.datei}:${zeileVon(c)} — ${schluessel}: ${erstes.funktion}(…) bekommt an der Filterstelle nicht die zentrale Entscheidung (fehlt, ersetzt oder nicht auflösbar).`,
      );
    }
  }
  if (maengel.length > 0) {
    return maengel;
  }
  for (let i = 0; i < kette.length; i++) {
    const glied = kette[i];
    if (!glied?.filter) {
      return [`${ort} — ${schluessel}: Glied ${i} ohne Filterstelle.`];
    }
    let text: string;
    try {
      text = lies(glied.datei);
    } catch {
      return [`${glied.datei}:1 — ${schluessel}: Datei des Glieds ${glied.funktion} nicht lesbar.`];
    }
    const sf = ts.createSourceFile(glied.datei, text, ts.ScriptTarget.Latest, true);
    const f = funktionsRumpf(sf, glied.funktion);
    if (!f) {
      return [`${glied.datei}:1 — ${schluessel}: Funktion ${glied.funktion} nicht gefunden.`];
    }
    const stelle = `${glied.datei}:${f.zeile}`;
    const param = parameterAn(f.knoten, glied.filter.index);
    if (param === undefined) {
      return [
        `${stelle} — ${schluessel}: ${glied.funktion} hat an Stelle ${glied.filter.index} keinen benannten Parameter.`,
      ];
    }
    // Nacharbeit 7: ein Glied darf die übergebene Entscheidung nicht ersetzen — keine Zuweisung an
    // den Filterparameter und keine an seine Filtereigenschaft (im ganzen Rumpf, auch in Helfern).
    const ersetzt = [
      ...schreibzugriffe(f.rumpf, param),
      ...(glied.filter.eigenschaft
        ? schreibzugriffe(f.rumpf, param, glied.filter.eigenschaft)
        : []),
    ];
    const ersterErsatz = ersetzt[0];
    if (ersterErsatz) {
      const was = glied.filter.eigenschaft ? `${param}.${glied.filter.eigenschaft}` : param;
      return [
        `${glied.datei}:${zeileVon(ersterErsatz.knoten)} — ${schluessel}: ${glied.funktion} schreibt auf den übergebenen Filter ${was} — die zentrale Entscheidung wäre ersetzbar.`,
      ];
    }
    const aufrufe = ausgefuehrteAufrufeIn(f.rumpf, benannteHelfer(sf));
    const naechstes = kette[i + 1];
    if (naechstes === undefined) {
      if (!aufrufe.some((c) => ruftFilter(c, param, glied.filter?.eigenschaft))) {
        const was = glied.filter.eigenschaft ? `${param}.${glied.filter.eigenschaft}` : param;
        return [
          `${stelle} — ${schluessel}: ${glied.funktion} ruft den übergebenen Filter ${was} nicht auf.`,
        ];
      }
      continue;
    }
    const weiter = aufrufe.filter((c) => aufgerufenerName(c.expression) === naechstes.funktion);
    if (weiter.length === 0) {
      return [`${stelle} — ${schluessel}: ruft das Glied ${naechstes.funktion} nicht auf.`];
    }
    for (const c of weiter) {
      const arg = naechstes.filter ? c.arguments[naechstes.filter.index] : undefined;
      const durchgereicht =
        arg !== undefined &&
        ts.isIdentifier(ohneHuelleAusdruck(arg)) &&
        (ohneHuelleAusdruck(arg) as ts.Identifier).text === param &&
        naechstes.filter?.eigenschaft === glied.filter.eigenschaft;
      if (!durchgereicht) {
        return [
          `${glied.datei}:${zeileVon(c)} — ${schluessel}: ${naechstes.funktion}(…) bekommt den Filter ${param} nicht an seiner Filterstelle.`,
        ];
      }
    }
  }
  return [];
}

/**
 * Geht den Weg eines DIENST_FILTERT-Eintrags nach. Leer = belegt; sonst je Mangel Datei:Zeile.
 *
 * NACHARBEIT 3: die Entscheidung MUSS eine der zentralen sein. Mit `anwendung` muss die Route sie
 * bilden und das letzte Glied den übergebenen Filter aufrufen; ohne ruft das letzte Glied (bzw. die
 * Route bei leerer Kette) die Entscheidung selbst.
 */
function pruefeDienstweg(
  schluessel: string,
  e: Eintrag,
  fund: Pick<Fund, "datei" | "zeile" | "aufrufe" | "aufrufText" | "ausgefuehrteAufrufe">,
  lies: (datei: string) => string,
): string[] {
  const ort = `${fund.datei}:${fund.zeile}`;
  if (e.weiterleitung !== undefined) {
    const ziel = REGISTER[e.weiterleitung];
    const pfad = e.weiterleitung.split(" ")[1] ?? "";
    const maengel: string[] = [];
    if (!fund.aufrufText.includes(`"${pfad}"`)) {
      maengel.push(
        `${ort} — ${schluessel}: die Weiterleitung an ${e.weiterleitung} steht nicht im Aufruf`,
      );
    }
    if (!ziel || ziel.weiterleitung !== undefined || (ziel.urteil !== "PRAEDIKAT" && !ziel.kette)) {
      maengel.push(
        `${ort} — ${schluessel}: das Ziel ${e.weiterleitung} ist selbst nicht verfolgbar`,
      );
    }
    return maengel;
  }
  if (e.kette === undefined || e.entscheidung === undefined) {
    return [
      `${ort} — ${schluessel}: DIENST_FILTERT ohne nachprüfbaren Weg (kette/entscheidung) — eine Prosabegründung genügt nicht.`,
    ];
  }
  if (!ZENTRALE_ENTSCHEIDUNGEN.has(e.entscheidung)) {
    return [
      `${ort} — ${schluessel}: „${e.entscheidung}“ ist nicht die zentrale Sichtbarkeitsentscheidung (sichtbarkeit.ts) — eine Vertraulichkeitsregel allein genügt nicht.`,
    ];
  }
  if (e.anwendung !== undefined) {
    // Nacharbeit 5: die Entscheidung wird gebildet UND übergeben UND angewendet — die blosse
    // Anwesenheit der Aufrufnamen genügt nicht mehr (`pruefeUebergabe`).
    return pruefeUebergabe(schluessel, e.kette, fund, lies);
  }
  const ziel = e.entscheidung;
  let rufe: ReadonlySet<string> = fund.aufrufe;
  let stelle = ort;
  for (const glied of e.kette) {
    if (!rufe.has(glied.funktion)) {
      return [`${stelle} — ${schluessel}: ruft das Glied ${glied.funktion} nicht auf.`];
    }
    let text: string;
    try {
      text = lies(glied.datei);
    } catch {
      return [`${glied.datei}:1 — ${schluessel}: Datei des Glieds ${glied.funktion} nicht lesbar.`];
    }
    const sf = ts.createSourceFile(glied.datei, text, ts.ScriptTarget.Latest, true);
    const f = funktionsRumpf(sf, glied.funktion);
    if (!f) {
      return [`${glied.datei}:1 — ${schluessel}: Funktion ${glied.funktion} nicht gefunden.`];
    }
    rufe = aufrufeIn(f.rumpf, benannteHelfer(sf));
    stelle = `${glied.datei}:${f.zeile}`;
  }
  if (!rufe.has(ziel)) {
    return [`${stelle} — ${schluessel}: ruft die Entscheidung ${ziel} nicht auf.`];
  }
  return [];
}

const LIES_AUS_DEM_BAUM = (datei: string): string => readFileSync(join(REPO_WURZEL, datei), "utf8");

// ================================================================================================
// NACHARBEIT 9 (Befund ben, R-1175) — AUSGÄNGE AUSSERHALB DER ROUTEN.
// ================================================================================================
//
// Bis hierher erhob der Sammler ausschliesslich Routenregistrierungen. Der integrierte Hauptstand
// hat mit `WissensereignisMelder` (services/app/src/wissensereignisse.ts) einen Weg, der Kennungen,
// Fassungen und Ereignisse von Wissensobjekten SELBST an Fremdwerkzeuge schickt — ohne Route. Er
// war für den Wächter unsichtbar.
//
// Jetzt erhebt der Sammler zusätzlich jede AUSGANGSSTELLE in `services/**` selbst, ohne Dateiliste:
//   · jeder Aufruf eines Bezeichners, dessen Name `fetch` enthält (`fetch`, `fetchFn`, `doFetch`,
//     `fetchMitSignal` …), und `globalThis.fetch(…)`;
//   · jeder Aufruf einer aus `http`/`https`/`http2`/`net`/`tls` eingeführten Netzfunktion (`request`,
//     `get`, `connect`, `createConnection` — auch umbenannt oder über den Namensraum);
//   · jedes `….sendMail(…)`, jedes `new WebSocket(…)`/`new EventSource(…)`.
// Jede Ausgangsstelle braucht ihr EIGENES Urteil in `AUSGAENGE` (Nacharbeit 10: Schlüssel je Stelle,
// nicht je Datei); eine neue ist rot mit
// Datei und Zeile, ein Urteil ohne Ausgangsstelle ebenfalls. Das Urteil SCHUTZ_VOR_VERSAND wird
// nachgegangen: die Ausgangsfunktion ist nur über die genannte Verbindung erreichbar, jeder Versand
// über sie steht hinter einer Abbruchprüfung durch den Wächter, und der Wächter ruft über eine
// Kette die zentrale Entscheidung.
//
// BENANNTE GRENZEN: Eine Ausgangsstelle wird über die Bauform des Aufrufs erkannt. Ein Netzaufruf
// über einen Bezeichner ohne `fetch` im Namen, der nicht aus einem Netzmodul eingeführt ist (etwa
// eine weitergereichte Funktion unter anderem Namen), bleibt unerkannt. KEIN_KO_INHALT und
// AUFTRAGSVERARBEITER sind LESEURTEILE mit Fundstelle, keine Messungen.

type Ausgangsurteil =
  // Der Ausgang trägt keinen Inhalt eines Wissensobjekts (Abruf an eine Quelle, Anmeldung, Mail
  // mit Kontotext oder blosser Kennung). LESEURTEIL.
  | "KEIN_KO_INHALT"
  // Empfänger ist ein vom Betreiber konfigurierter Verarbeiter (KI-Anbieter, Transkription), keine
  // Person mit eigener Sicht. Die Personensichtbarkeit entscheidet der Weg, der das Ergebnis
  // ausgibt (Routenwächter); Vertrauliches sperrt der Egress-Chokepoint. LESEURTEIL.
  | "AUFTRAGSVERARBEITER"
  // Der Ausgang geht an Fremdwerkzeuge und steht hinter der zentralen Entscheidung. NACHGEPRÜFT.
  | "SCHUTZ_VOR_VERSAND";

// NACHARBEIT 10 (Befund ben): Bis hierher galt ein Urteil je DATEI — ein zusätzliches `fetch` in
// einer bereits beurteilten Datei erbte deren Urteil und blieb grün. Jetzt gilt ein Urteil je
// AUSGANGSSTELLE. Ihr Schlüssel ist `datei::funktion#n`: die n-te erhobene Stelle (Quellreihenfolge)
// in der umgebenden Funktion. Eine weitere Stelle — in derselben oder einer anderen Funktion —
// erzeugt einen neuen Schlüssel ohne Urteil und ist rot mit Datei und Zeile. Die Erhebung selbst
// bleibt automatisch; das Register benennt nur Urteile zu erhobenen Stellen.
interface Ausgangseintrag {
  urteil: Ausgangsurteil;
  grund: string;
  /**
   * Bei SCHUTZ_VOR_VERSAND: der Name, unter dem die Funktion dieser Ausgangsstelle gerufen wird
   * (`this.zusteller = … ?? fetchZusteller`).
   */
  verbindung?: string;
  /** … die Funktion, die über die Verbindung versendet. */
  versand?: string;
  /** … der Wächter, der jeden Versand vorher abbrechen kann. */
  waechter?: string;
  /** … der Weg vom Wächter zur zentralen Entscheidung (erstes Glied = Wächter). */
  kette?: readonly Glied[];
  entscheidung?: string;
}

const AUSGAENGE: Record<string, Ausgangseintrag> = {
  "services/app/src/routes/office-routes.ts::standardDiscovery#1": {
    urteil: "KEIN_KO_INHALT",
    grund:
      "Office-Discovery: standardDiscovery ruft nur die konfigurierte Discovery-Adresse mit Zeitgrenze ab, ohne Anfragekörper. office-artikel.ts bildet die Adresse aus der Betreiber-Herkunft und /hosting/discovery; kein Wissensobjekt oder Anhang wird übertragen.",
  },
  "services/notifications/src/push.ts::vapidPushSender#1": {
    urteil: "KEIN_KO_INHALT",
    grund:
      "VAPID-Transporthülle: der Standard-PushFetch reicht URL und Init an fetch weiter. Der zugehörige send-Weg gibt ausschließlich den Geräteanstoß mit leerem Rumpf weiter; kein Titel, Text oder Wissensobjekt.",
  },
  "services/notifications/src/push.ts::send#1": {
    urteil: "KEIN_KO_INHALT",
    grund:
      "Geräte-Push: send akzeptiert nur ein PushAbo, prüft den Endpunkt und sendet POST mit body leer; VAPID-Ausweis, TTL und Urgency sind Transportdaten. Der angemeldete Client lädt die Inhalte selbst, kein Wissensobjektinhalt im Versand.",
  },
  "services/app/src/artikeluebersetzung.ts::uebersetzeImLesedienst#1": {
    urteil: "AUFTRAGSVERARBEITER",
    grund:
      "Ein authentifizierter POST übergibt einen berechtigten Klartextabschnitt an den privaten Übersetzungsdienst. Im Betrieb ist ausschließlich der feste Unix-Socket vorgesehen, auf dem Entwicklungsgerät steht Loopback für die Probe bereit. Weiterleitungen sind gesperrt. Vor der Antwort prüft die Route die Leserechte an der aktuellen und der angefragten Fassung erneut.",
  },
  "services/app/src/artikeluebersetzung.ts::leseSocketAntwort#1": {
    urteil: "AUFTRAGSVERARBEITER",
    grund:
      "Der lokale Übersetzer erhält einen leseberechtigten Artikelabschnitt und die Zielsprache. Der Produktionsaufrufer verwendet den festgelegten Unix-Socket. Die HTTP-Anfrage sendet den Rumpf an /translate und akzeptiert ausschließlich Status 200.",
  },
  "services/media/src/transcriber.ts::zeitAnfrage#1": {
    urteil: "AUFTRAGSVERARBEITER",
    grund:
      "Zeitgebundene Transkription beim konfigurierten Verarbeitungsdienst: zeitAnfrage sendet Medienbytes, Modell, Sprache und Segmentanforderung als FormData. Aufrufer sind die bestehenden Transkriber; createCappedTranscriberFromEnv bindet den Egress-Wächter, Medienausgabe entscheidet beurteileAnhang.",
  },
  "services/media/src/transcriber.ts::transcribe#2": {
    urteil: "AUFTRAGSVERARBEITER",
    grund:
      "Konfigurierter Transkriptionsdienst des lokalen Adapters: der zweite transcribe-Ausgang übergibt Medien als FormData an dessen Basisadresse. Nur bestätigte lokale Origins tragen lokal:true; sonst bleibt der bestehende cappedTranscriber scharf. Kein pauschaler Beleg, dass ein aktiver Dienst lokal ist.",
  },
  "services/reasoner/src/model-client.ts::einbetten#1": {
    urteil: "AUFTRAGSVERARBEITER",
    grund:
      "Interner Embedding-Verarbeitungsdienst: der Client entsteht nur nach isConfirmedLocalOrigin und übergibt texte als input an /embeddings; Weiterleitungen werden mit redirect:error verworfen. Das Urteil benennt den Verarbeitungsweg, keine heutige Konfiguration oder erfolgreiche Modellprobe.",
  },
  "services/app/src/wissensereignisse.ts::fetchZusteller#1": {
    urteil: "SCHUTZ_VOR_VERSAND",
    verbindung: "zusteller",
    versand: "stelleZu",
    waechter: "nochMeldbar",
    kette: [
      { datei: "services/app/src/wissensereignisse.ts", funktion: "nochMeldbar" },
      { datei: "services/app/src/wissensereignisse.ts", funktion: "meldbar" },
    ],
    entscheidung: "darfSehen",
    grund:
      "Webhook-Versand: jede Zustellung prüft unmittelbar davor frisch nochMeldbar → meldbar → " +
      "darfSehen (Betrachter viewer ohne Spaces) und bricht sonst ab.",
  },
  "services/notifications/src/smtp.ts::send#1": {
    urteil: "KEIN_KO_INHALT",
    grund:
      "Mailversand: Kontotexte (Rücksetzen, Freigabe) und bei der Prüfzuweisung nur die Kennung " +
      "des Objekts an die zugewiesene Person (notify.ts) — kein Titel, keine Aussage. ADMIN-12: " +
      "bei einer Veröffentlichung mit eingeschalteter Mailvorgabe Kennung und Fassung an Konten, " +
      "die den Eintrag zum Versandzeitpunkt lesen dürfen (kommunikationsregeln.ts, mailsVersenden).",
  },
  "services/confluence/src/rest-client.ts::mitFrist#1": {
    urteil: "KEIN_KO_INHALT",
    grund:
      "Eingehender Import: der gemeinsame Fristrahmen aller Abrufe an Confluence mit Space-/" +
      "Seitenkennungen, kein Bestand.",
  },
  "services/jira/src/rest-client.ts::holeJson#1": {
    urteil: "KEIN_KO_INHALT",
    grund: "Eingehender Import: Abrufe an Jira mit Projekt-/Vorgangskennungen, kein Bestand.",
  },
  "services/sharepoint/src/graph-client.ts::gebundenerTransport#1": {
    urteil: "KEIN_KO_INHALT",
    grund: "Eingehender Import: Inhaltsabruf einer Datei aus Microsoft Graph, kein Bestand.",
  },
  "services/sharepoint/src/graph-client.ts::holeJson#1": {
    urteil: "KEIN_KO_INHALT",
    grund: "Eingehender Import: Metadaten (Liste, Merkmale) aus Microsoft Graph, kein Bestand.",
  },
  "services/auth/src/oidc.ts::createTokenExchanger#1": {
    urteil: "KEIN_KO_INHALT",
    grund: "SSO-Token-Tausch mit dem Identitätsanbieter (Code, PKCE), kein Bestand.",
  },
  "services/external-search/src/wikipedia.ts::search#1": {
    urteil: "KEIN_KO_INHALT",
    grund: "Externe Suche: geht nur der Suchbegriff des Fragenden hinaus, kein Bestand.",
  },
  "services/app/src/assistenz-faehigkeiten.ts::fuehreAus#1": {
    urteil: "KEIN_KO_INHALT",
    grund:
      "Perplexity-Suchadapter (BPA-11): geht nur der geprüfte Suchbegriff des Auftrags hinaus; " +
      "FaehigkeitsAusfuehrung sperrt ihn, wenn er einen Auszug geschützten Arbeitsbereichskontexts " +
      "enthält. In dieser Instanz ist der Adapter nicht installiert (O09: keine Anbieterfreigabe, " +
      "Kosten unbelegt).",
  },
  "services/reasoner/src/model-client.ts::postMessages#1": {
    urteil: "AUFTRAGSVERARBEITER",
    grund:
      "KI-Anbieter des Betreibers (Messages-Schnittstelle); Inhalte stellen die aufrufenden Wege " +
      "zusammen (deren Ausgabe prüft der Routenwächter), Vertrauliches sperrt der Chokepoint " +
      "(rejectsConfidential).",
  },
  "services/reasoner/src/model-client.ts::postChatCompletions#1": {
    urteil: "AUFTRAGSVERARBEITER",
    grund:
      "KI-Anbieter des Betreibers (Chat-Completions-Schnittstelle); Inhalte stellen die " +
      "aufrufenden Wege zusammen (deren Ausgabe prüft der Routenwächter), Vertrauliches sperrt " +
      "der Chokepoint (rejectsConfidential).",
  },
  "services/media/src/transcriber.ts::transcribe#1": {
    urteil: "AUFTRAGSVERARBEITER",
    grund:
      "Transkription eines Anhangs beim konfigurierten Anbieter; die Route POST /api/media/analyze " +
      "entscheidet vorher mit beurteileAnhang.",
  },
};

const NETZMODULE = /^(node:)?(http|https|http2|net|tls)$/;
const NETZFUNKTIONEN = new Set(["request", "get", "connect", "createConnection"]);

interface Ausgangsstelle {
  datei: string;
  zeile: number;
  /** Name der umgebenden Funktion, Methode oder Pfeilfunktions-Konstante; sonst "(Modul)". */
  funktion: string;
  knoten: ts.Node;
}

/** Der Name der Funktion, in der dieser Knoten steht. */
function umgebendeFunktion(n: ts.Node): string {
  for (let p: ts.Node | undefined = n.parent; p; p = p.parent) {
    if ((ts.isFunctionDeclaration(p) || ts.isMethodDeclaration(p)) && p.name) {
      return p.name.getText();
    }
    if (
      (ts.isArrowFunction(p) || ts.isFunctionExpression(p)) &&
      ts.isVariableDeclaration(p.parent) &&
      ts.isIdentifier(p.parent.name)
    ) {
      return p.parent.name.text;
    }
  }
  return "(Modul)";
}

/** Alle Ausgangsstellen einer Datei (Bauformen s. Kopf dieses Abschnitts). */
function erhebeAusgaenge(datei: string, text: string): Ausgangsstelle[] {
  const sf = ts.createSourceFile(datei, text, ts.ScriptTarget.Latest, true);
  const netzBindungen = new Set<string>();
  const netzNamensraeume = new Set<string>();
  for (const anweisung of sf.statements) {
    if (
      !ts.isImportDeclaration(anweisung) ||
      !ts.isStringLiteral(anweisung.moduleSpecifier) ||
      !NETZMODULE.test(anweisung.moduleSpecifier.text) ||
      anweisung.importClause?.isTypeOnly
    ) {
      continue;
    }
    const klausel = anweisung.importClause;
    if (klausel?.name) {
      netzNamensraeume.add(klausel.name.text);
    }
    const gebunden = klausel?.namedBindings;
    if (gebunden && ts.isNamespaceImport(gebunden)) {
      netzNamensraeume.add(gebunden.name.text);
    }
    if (gebunden && ts.isNamedImports(gebunden)) {
      for (const el of gebunden.elements) {
        const eingefuehrt = (el.propertyName ?? el.name).text;
        if (!el.isTypeOnly && NETZFUNKTIONEN.has(eingefuehrt)) {
          netzBindungen.add(el.name.text);
        }
      }
    }
  }
  const stellen: Ausgangsstelle[] = [];
  const merke = (n: ts.Node): void => {
    stellen.push({
      datei,
      zeile: sf.getLineAndCharacterOfPosition(n.getStart(sf)).line + 1,
      funktion: umgebendeFunktion(n),
      knoten: n,
    });
  };
  const besuche = (n: ts.Node): void => {
    if (ts.isCallExpression(n)) {
      const e = n.expression;
      if (ts.isIdentifier(e) && (/fetch/i.test(e.text) || netzBindungen.has(e.text))) {
        merke(n);
      } else if (ts.isPropertyAccessExpression(e)) {
        const name = e.name.text;
        const empfaenger = e.expression;
        const imNamensraum =
          ts.isIdentifier(empfaenger) &&
          netzNamensraeume.has(empfaenger.text) &&
          NETZFUNKTIONEN.has(name);
        const globalesFetch =
          name === "fetch" &&
          ts.isIdentifier(empfaenger) &&
          ["globalThis", "window", "self"].includes(empfaenger.text);
        if (name === "sendMail" || imNamensraum || globalesFetch) {
          merke(n);
        }
      }
    }
    if (
      ts.isNewExpression(n) &&
      ts.isIdentifier(n.expression) &&
      (n.expression.text === "WebSocket" || n.expression.text === "EventSource")
    ) {
      merke(n);
    }
    ts.forEachChild(n, besuche);
  };
  besuche(sf);
  return stellen;
}

const AUSGANGSHINWEIS =
  /fetch|sendMail|WebSocket|EventSource|from\s+["'](node:)?(http|https|http2|net|tls)["']/i;

function produktdateienUnter(verzeichnis: string): string[] {
  const liste: string[] = [];
  for (const eintrag of readdirSync(join(REPO_WURZEL, verzeichnis), { withFileTypes: true })) {
    if (eintrag.name === "node_modules" || eintrag.name === "dist") {
      continue;
    }
    const pfad = `${verzeichnis}/${eintrag.name}`;
    if (eintrag.isDirectory()) {
      liste.push(...produktdateienUnter(pfad));
    } else if (
      eintrag.name.endsWith(".ts") &&
      !eintrag.name.endsWith(".test.ts") &&
      !eintrag.name.endsWith(".d.ts")
    ) {
      liste.push(pfad);
    }
  }
  return liste;
}

const AUSGANGSSTELLEN: Ausgangsstelle[] = produktdateienUnter("services").flatMap((datei) => {
  const text = LIES_AUS_DEM_BAUM(datei);
  return AUSGANGSHINWEIS.test(text) ? erhebeAusgaenge(datei, text) : [];
});

// Gemessene Untergrenze am integrierten Stand (Quelleninspektion): neun Dateien mit elf
// Ausgangsstellen. Sie darf steigen, aber nie unbemerkt fallen.
const MINDESTZAHL_AUSGANGSDATEIEN = 9;
const MINDESTZAHL_AUSGANGSSTELLEN = 11;

/** Je Ausgangsstelle ihr Registerschlüssel `datei::funktion#n` (n zählt je Datei und Funktion). */
function mitSchluessel(
  stellen: readonly Ausgangsstelle[],
): { stelle: Ausgangsstelle; schluessel: string }[] {
  const gezaehlt = new Map<string, number>();
  return stellen.map((stelle) => {
    const basis = `${stelle.datei}::${stelle.funktion}`;
    const n = (gezaehlt.get(basis) ?? 0) + 1;
    gezaehlt.set(basis, n);
    return { stelle, schluessel: `${basis}#${n}` };
  });
}

/** Ausgangsstellen ohne eigenes Urteil — je Stelle Datei:Zeile. */
function unbeurteilteStellen(
  stellen: readonly Ausgangsstelle[],
  urteile: Readonly<Record<string, Ausgangseintrag>>,
): string[] {
  return mitSchluessel(stellen)
    .filter(({ schluessel }) => !urteile[schluessel])
    .map(
      ({ stelle, schluessel }) =>
        `${stelle.datei}:${stelle.zeile} — Ausgangsstelle ${schluessel} ohne eigenes Urteil`,
    );
}

/** Urteile, zu denen die Erhebung keine Ausgangsstelle mehr findet. */
function verwaisteUrteile(
  stellen: readonly Ausgangsstelle[],
  urteile: Readonly<Record<string, Ausgangseintrag>>,
): string[] {
  const erhoben = new Set(mitSchluessel(stellen).map(({ schluessel }) => schluessel));
  return Object.keys(urteile).filter((k) => !erhoben.has(k));
}

// ------------------------------------------------------------------------------------------------
// NACHARBEIT 10 (Befund ben): DIE RICHTUNG DER ENTSCHEIDUNG.
// ------------------------------------------------------------------------------------------------
//
// Bis hierher genügte, dass der Wächter IRGENDWO in der Bedingung einer abbrechenden Anweisung
// vorkam. `if (await this.nochOk(e)) { continue; } await this.zusteller(e);` war damit grün — und
// versendete genau dann, wenn die Entscheidung VERWEIGERT. Jetzt wird die Richtung nachgewiesen:
//   · vor dem Versand steht `if (!wächter(…)) <Abbruch>` (auch als Glied einer `||`-Kette, Klammern
//     und `await` dürfen dazwischen stehen); jede andere Bedingung ist rot;
//   · jedes Glied der Kette liefert einen FALSCHEN Wert, sobald das nächste verweigert:
//     (A) jede Rückgabe ist ein Falschwert oder eine `&&`-Kette, deren Glied den nächsten unmittelbar
//         aufruft (`return a && darfSehen(b, ko)`), oder
//     (B) unbedingt erreicht (nur in Blöcken und Schleifen) steht `if (!nächster(…)) return false;`,
//         und vorher gibt keine Rückgabe einen anderen als einen Falschwert zurück;
//   · die Entscheidung am Ende ist eine Ja/Nein-Entscheidung (`darfSehen`).
// `return !darfSehen(b, ko)`, `if (meldbar(m)) return false;` oder eine Bedingung, die sich so nicht
// auflösen lässt, sind rot — mit Datei und Zeile.

/** Zentrale Entscheidungen mit Ja/Nein-Ergebnis (nur sie tragen einen Richtungsnachweis). */
const ZENTRALE_JA_NEIN = new Set(["darfSehen"]);

function ohneKlammern(e: ts.Expression): ts.Expression {
  let x = e;
  while (ts.isParenthesizedExpression(x)) {
    x = x.expression;
  }
  return x;
}

/** Ist `e` — ohne Klammern und `await` — ein Aufruf von `name`? */
function istAufrufVon(e: ts.Expression, name: string): boolean {
  let x = e;
  while (ts.isParenthesizedExpression(x) || ts.isAwaitExpression(x)) {
    x = x.expression;
  }
  return ts.isCallExpression(x) && aufgerufenerName(x.expression) === name;
}

/** Ist die Bedingung sicher wahr, wenn `name` verweigert? (`!name(…)`, auch in einer `||`-Kette) */
function wahrBeiVerweigerung(bedingung: ts.Expression, name: string): boolean {
  const x = ohneKlammern(bedingung);
  if (ts.isBinaryExpression(x) && x.operatorToken.kind === ts.SyntaxKind.BarBarToken) {
    return wahrBeiVerweigerung(x.left, name) || wahrBeiVerweigerung(x.right, name);
  }
  return (
    ts.isPrefixUnaryExpression(x) &&
    x.operator === ts.SyntaxKind.ExclamationToken &&
    istAufrufVon(x.operand, name)
  );
}

function istFalschwert(e: ts.Expression | undefined): boolean {
  if (e === undefined) {
    return true;
  }
  const x = ohneKlammern(e);
  return (
    x.kind === ts.SyntaxKind.FalseKeyword ||
    x.kind === ts.SyntaxKind.NullKeyword ||
    (ts.isIdentifier(x) && x.text === "undefined") ||
    (ts.isNumericLiteral(x) && Number(x.text) === 0) ||
    (ts.isStringLiteral(x) && x.text === "")
  );
}

/** Alle Rückgaben in `knoten`, ohne in verschachtelte Funktionen abzusteigen. */
function rueckgabenIn(knoten: ts.Node): ts.ReturnStatement[] {
  const liste: ts.ReturnStatement[] = [];
  const besuche = (x: ts.Node): void => {
    if (ts.isFunctionLike(x) || ts.isClassLike(x)) {
      return;
    }
    if (ts.isReturnStatement(x)) {
      liste.push(x);
    }
    ts.forEachChild(x, besuche);
  };
  ts.forEachChild(knoten, besuche);
  return liste;
}

/** Bricht die Anweisung ab (Versandseite: continue/break/return/throw am Ende)? */
function bricht(s: ts.Statement): boolean {
  if (
    ts.isContinueStatement(s) ||
    ts.isReturnStatement(s) ||
    ts.isThrowStatement(s) ||
    ts.isBreakStatement(s)
  ) {
    return true;
  }
  const letzte = ts.isBlock(s) ? s.statements[s.statements.length - 1] : undefined;
  return letzte !== undefined && bricht(letzte);
}

/** Endet die Anweisung mit Falschwert oder Ausnahme, ohne vorher anderes zurückzugeben? */
function liefertFalsch(s: ts.Statement): boolean {
  if (ts.isReturnStatement(s)) {
    return istFalschwert(s.expression);
  }
  if (ts.isThrowStatement(s)) {
    return true;
  }
  if (!ts.isBlock(s)) {
    return false;
  }
  const letzte = s.statements[s.statements.length - 1];
  return (
    letzte !== undefined &&
    liefertFalsch(letzte) &&
    rueckgabenIn(s).every((r) => istFalschwert(r.expression))
  );
}

/** Die Glieder einer `&&`-Kette (ein einzelner Ausdruck ist eine Kette aus einem Glied). */
function undGlieder(e: ts.Expression): ts.Expression[] {
  const x = ohneKlammern(e);
  if (ts.isBinaryExpression(x) && x.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken) {
    return [...undGlieder(x.left), ...undGlieder(x.right)];
  }
  return [x];
}

/**
 * Liefert der Rumpf sicher einen Falschwert, sobald `naechster` verweigert (Regel A oder B oben)?
 * Leer = nachgewiesen; sonst der Mangel.
 */
function verweigerungSchlaegtDurch(rumpf: ts.Node, naechster: string): string | undefined {
  const fuehrt = (e: ts.Expression | undefined): boolean =>
    istFalschwert(e) || (e !== undefined && undGlieder(e).some((g) => istAufrufVon(g, naechster)));
  // Pfeilfunktion mit Ausdrucksrumpf: der Ausdruck ist die einzige Rückgabe.
  if (!ts.isBlock(rumpf)) {
    return fuehrt(rumpf as ts.Expression)
      ? undefined
      : `liefert das Ergebnis von ${naechster} nicht als &&-Glied`;
  }
  const rueckgaben = rueckgabenIn(rumpf);
  // Regel A.
  if (rueckgaben.length > 0 && rueckgaben.every((r) => fuehrt(r.expression))) {
    return undefined;
  }
  // Regel B.
  const unbedingt = (n: ts.Node): boolean => {
    for (let p = n.parent; p && p !== rumpf; p = p.parent) {
      if (
        !ts.isBlock(p) &&
        !ts.isForOfStatement(p) &&
        !ts.isForInStatement(p) &&
        !ts.isForStatement(p) &&
        !ts.isWhileStatement(p) &&
        !ts.isDoStatement(p)
      ) {
        return false;
      }
    }
    return true;
  };
  const findeSperre = (x: ts.Node): ts.IfStatement | undefined => {
    if (ts.isFunctionLike(x) || ts.isClassLike(x)) {
      return undefined;
    }
    if (
      ts.isIfStatement(x) &&
      wahrBeiVerweigerung(x.expression, naechster) &&
      liefertFalsch(x.thenStatement) &&
      unbedingt(x)
    ) {
      return x;
    }
    return ts.forEachChild(x, findeSperre);
  };
  const sperre = ts.forEachChild(rumpf, findeSperre);
  if (sperre === undefined) {
    return `bricht nicht mit einem Falschwert ab, wenn ${naechster} verweigert`;
  }
  const vorher = rueckgaben.filter(
    (r) => r.getStart() < sperre.getStart() && !istFalschwert(r.expression),
  );
  return vorher.length === 0
    ? undefined
    : `gibt vor der Sperre durch ${naechster} schon etwas anderes als einen Falschwert zurück`;
}

/**
 * Steht der Aufruf hinter `if (!waechter(…)) <Abbruch>` (frühere Geschwisteranweisung)? Eine
 * Bedingung, die den Wächter anders verwendet (unverneint, nur als Teil, nicht auflösbar), zählt nicht.
 */
function hinterWaechter(aufruf: ts.Node, waechter: string): boolean {
  let anweisung: ts.Node = aufruf;
  while (anweisung.parent && !ts.isBlock(anweisung.parent)) {
    anweisung = anweisung.parent;
  }
  const block = anweisung.parent;
  if (!block || !ts.isBlock(block)) {
    return false;
  }
  const vorher = block.statements.slice(0, block.statements.indexOf(anweisung as ts.Statement));
  const sperrt = (s: ts.Statement): boolean =>
    ts.isIfStatement(s) && bricht(s.thenStatement) && wahrBeiVerweigerung(s.expression, waechter);
  return vorher.some(sperrt);
}

/** Geht ein SCHUTZ_VOR_VERSAND-Urteil einer Ausgangsstelle nach. Leer = belegt; sonst Datei:Zeile. */
function pruefeVersandschutz(
  stelle: Ausgangsstelle,
  e: Ausgangseintrag,
  lies: (datei: string) => string,
): string[] {
  const { datei, funktion: ausgangsfunktion } = stelle;
  const { verbindung, versand, waechter, kette, entscheidung } = e;
  if (!verbindung || !versand || !waechter || !kette || !entscheidung) {
    return [`${datei}:${stelle.zeile} — SCHUTZ_VOR_VERSAND ohne vollständigen Nachweisweg.`];
  }
  if (!ZENTRALE_ENTSCHEIDUNGEN.has(entscheidung)) {
    return [`${datei}:1 — „${entscheidung}“ ist nicht die zentrale Sichtbarkeitsentscheidung.`];
  }
  if (!ZENTRALE_JA_NEIN.has(entscheidung)) {
    return [`${datei}:1 — „${entscheidung}“ trägt keinen Ja/Nein-Richtungsnachweis.`];
  }
  if (ausgangsfunktion === "(Modul)") {
    return [`${datei}:${stelle.zeile} — Ausgangsstelle ausserhalb einer benannten Funktion.`];
  }
  const sf = ts.createSourceFile(datei, lies(datei), ts.ScriptTarget.Latest, true);
  // (1) Die Ausgangsfunktion ist NUR über die Verbindung erreichbar: jede Erwähnung ausserhalb ihrer
  // Deklaration steht rechts in einer Zuweisung an `verbindung`.
  const maengel: string[] = [];
  let verbunden = false;
  const besuche = (n: ts.Node): void => {
    if (ts.isIdentifier(n) && n.text === ausgangsfunktion) {
      const eltern = n.parent;
      const istDeklaration = ts.isVariableDeclaration(eltern) && eltern.name === n;
      if (!istDeklaration) {
        let zuweisung: ts.Node | undefined = eltern;
        while (zuweisung && !istZuweisung(zuweisung)) {
          zuweisung = zuweisung.parent;
        }
        const ziel = zuweisung && istZuweisung(zuweisung) ? zuweisung.left : undefined;
        const zielName =
          ziel && ts.isPropertyAccessExpression(ziel)
            ? ziel.name.text
            : ziel && ts.isIdentifier(ziel)
              ? ziel.text
              : undefined;
        if (zielName === verbindung) {
          verbunden = true;
        } else {
          maengel.push(
            `${datei}:${zeileVon(n)} — ${ausgangsfunktion} wird ausserhalb der Verbindung ${verbindung} verwendet.`,
          );
        }
      }
    }
    ts.forEachChild(n, besuche);
  };
  besuche(sf);
  if (!verbunden) {
    maengel.push(`${datei}:1 — ${ausgangsfunktion} ist nicht an ${verbindung} gebunden.`);
  }
  if (maengel.length > 0) {
    return maengel;
  }
  // (2) Jeder Versand über die Verbindung steht hinter dem Wächter.
  const f = funktionsRumpf(sf, versand);
  if (!f) {
    return [`${datei}:1 — Versandfunktion ${versand} nicht gefunden.`];
  }
  const versandAufrufe = ausgefuehrteAufrufeIn(f.rumpf, benannteHelfer(sf)).filter(
    (c) => aufgerufenerName(c.expression) === verbindung,
  );
  if (versandAufrufe.length === 0) {
    return [`${datei}:${f.zeile} — ${versand} versendet nicht über ${verbindung}.`];
  }
  for (const c of versandAufrufe) {
    if (!hinterWaechter(c, waechter)) {
      maengel.push(
        `${datei}:${zeileVon(c)} — Versand über ${verbindung} ohne vorherige Abbruchprüfung durch ${waechter}.`,
      );
    }
  }
  // Ein Aufruf der Verbindung AUSSERHALB der Versandfunktion wäre ein Weg am Wächter vorbei.
  const ueberall: ts.CallExpression[] = [];
  const sammle = (n: ts.Node): void => {
    if (ts.isCallExpression(n) && aufgerufenerName(n.expression) === verbindung) {
      ueberall.push(n);
    }
    ts.forEachChild(n, sammle);
  };
  sammle(sf);
  for (const c of ueberall) {
    if (umgebendeFunktion(c) !== versand) {
      maengel.push(
        `${datei}:${zeileVon(c)} — ${verbindung} wird ausserhalb von ${versand} gerufen.`,
      );
    }
  }
  if (maengel.length > 0) {
    return maengel;
  }
  // (3) Der Wächter führt über die Kette zur zentralen Entscheidung — und zwar in der richtigen
  // Richtung: verweigert das nächste Glied, liefert jedes Glied einen Falschwert (Nacharbeit 10).
  if (kette[0]?.funktion !== waechter) {
    return [`${datei}:${f.zeile} — die Kette beginnt nicht beim Wächter ${waechter}.`];
  }
  for (const [i, glied] of kette.entries()) {
    const naechster = kette[i + 1]?.funktion ?? entscheidung;
    const gsf = ts.createSourceFile(glied.datei, lies(glied.datei), ts.ScriptTarget.Latest, true);
    const g = funktionsRumpf(gsf, glied.funktion);
    if (!g) {
      return [`${glied.datei}:1 — Funktion ${glied.funktion} nicht gefunden.`];
    }
    if (!aufrufeIn(g.rumpf, benannteHelfer(gsf)).has(naechster)) {
      return [`${glied.datei}:${g.zeile} — ${glied.funktion} ruft ${naechster} nicht auf.`];
    }
    const mangel = verweigerungSchlaegtDurch(g.rumpf, naechster);
    if (mangel) {
      return [`${glied.datei}:${g.zeile} — ${glied.funktion} ${mangel}.`];
    }
  }
  return [];
}

/** Kalibrierhilfe (Nacharbeit 5): ein Dienstweg-Eintrag über `probe/dienst.ts::liste(sichtbar)`. */
function probeEintrag(): Eintrag {
  return {
    urteil: "DIENST_FILTERT",
    entscheidung: "sichtbarkeitsfilterFuer",
    kette: [{ datei: "probe/dienst.ts", funktion: "liste", filter: { index: 0 } }],
    anwendung: "sichtbar",
    grund: "Probe.",
  };
}

/** Kalibrierhilfe (Nacharbeit 5): der Fund einer synthetischen Route — mit echten Aufrufknoten. */
function probeRoute(rumpf: string): Fund {
  const quelle = `app.get("/probe", async (request, reply) => {\n  const user = await waechter(request);\n  ${rumpf}\n});`;
  const fund = erhebeDatei("probe-routes.ts", quelle).funde[0];
  if (!fund) {
    throw new Error("die Proberoute wurde nicht erhoben — die Kalibrierung prüfte nichts");
  }
  return fund;
}

describe("mega74 E · der Sammler über alle Lesewege", () => {
  it("die Erhebung ist vollständig — keine unlesbare Datei, keine Zählerabweichung", () => {
    expect(
      ERHEBUNG.unlesbar,
      `Diese Dateien konnte der Sammler nicht parsen:\n${ERHEBUNG.unlesbar.join("\n")}`,
    ).toEqual([]);
    expect(
      ERHEBUNG.zaehlerAbweichung,
      `Der unabhängige Zähler widerspricht dem Syntaxbaum — genau der Fall, in dem eine Erhebung still schrumpft:\n${ERHEBUNG.zaehlerAbweichung.join("\n")}`,
    ).toEqual([]);
  });

  it("die Erhebung ist nicht geschrumpft — Untergrenze für Routen und Dateien", () => {
    expect(
      ERHEBUNG.funde.length,
      "Weniger Routen als gemessen. Eine leere oder geschrumpfte Erhebung ist ein Fehler, " +
        "kein Erfolg — der Sammler findet etwas nicht mehr.",
    ).toBeGreaterThanOrEqual(MINDESTZAHL_ROUTEN);
    expect(ERHEBUNG.dateizahl).toBeGreaterThanOrEqual(MINDESTZAHL_DATEIEN);
  });

  it("jede erhobene Route trägt GENAU EIN Urteil — eine neue Route ist rot, bis sie beurteilt ist", () => {
    const ohneUrteil = ERHEBUNG.funde
      .filter((f) => !REGISTER[f.schluessel])
      .map((f) => `${f.datei}:${f.zeile} — ${f.schluessel}`);
    expect(
      ohneUrteil,
      `Diese Routen haben kein Urteil im Register. Trägt eine davon Inhalt eines Wissensobjekts hinaus, ist sie ein Loch:\n${ohneUrteil.join("\n")}`,
    ).toEqual([]);
  });

  it("kein verwaistes Urteil — ein Eintrag ohne Route ist ebenfalls rot", () => {
    const erhoben = new Set(ERHEBUNG.funde.map((f) => f.schluessel));
    const verwaist = Object.keys(REGISTER).filter((k) => !erhoben.has(k));
    expect(
      verwaist,
      `Diese Urteile zeigen ins Leere — die Route gibt es nicht (mehr):\n${verwaist.join("\n")}`,
    ).toEqual([]);
  });

  it("wer PRAEDIKAT behauptet, nennt das Prädikat aus Block A wirklich", () => {
    const luegner = ERHEBUNG.funde
      .filter((f) => REGISTER[f.schluessel]?.urteil === "PRAEDIKAT" && !f.praedikatImAufruf)
      .map((f) => `${f.datei}:${f.zeile} — ${f.schluessel}`);
    expect(
      luegner,
      `Diese Routen sind als geschützt eingetragen, rufen die Entscheidung aus services/app/src/sichtbarkeit.ts aber nicht auf:\n${luegner.join("\n")}`,
    ).toEqual([]);
  });

  it("wer KURATORENTOR behauptet, fordert das genannte Recht wirklich", () => {
    const luegner = ERHEBUNG.funde
      .filter((f) => {
        const e = REGISTER[f.schluessel];
        return e?.urteil === "KURATORENTOR" && !!e.recht && !f.rechte.has(e.recht);
      })
      .map(
        (f) =>
          `${f.datei}:${f.zeile} — ${f.schluessel} fordert ${REGISTER[f.schluessel]?.recht} nicht`,
      );
    expect(
      luegner,
      `Behauptetes Recht steht nicht in der Registrierung:\n${luegner.join("\n")}`,
    ).toEqual([]);
  });

  // NACHARBEIT 2 (Befund ben, R-1175): der Schutz eines Dienstwegs wird nachgegangen, nicht geglaubt.
  it("wer DIENST_FILTERT behauptet, ist bis zur aufgerufenen Entscheidung verfolgbar", () => {
    const maengel = ERHEBUNG.funde.flatMap((f) => {
      const e = REGISTER[f.schluessel];
      return e?.urteil === "DIENST_FILTERT"
        ? pruefeDienstweg(f.schluessel, e, f, LIES_AUS_DEM_BAUM)
        : [];
    });
    expect(
      maengel,
      `Diese Dienstwege tragen KO-Inhalt, ohne dass der Weg zur Schutzentscheidung nachweisbar ist:\n${maengel.join("\n")}`,
    ).toEqual([]);
  });

  // NACHARBEIT 3 (Befund ben): keine Ausnahmeliste mehr — jeder Dienstweg fährt eine ZENTRALE
  // Entscheidung, und zwar jeder, nicht nur die heute eingetragenen.
  it("jeder DIENST_FILTERT-Eintrag nennt eine zentrale Entscheidung aus sichtbarkeit.ts", () => {
    const abweichend = Object.entries(REGISTER)
      .filter(([, e]) => e.urteil === "DIENST_FILTERT" && e.weiterleitung === undefined)
      .filter(([, e]) => !ZENTRALE_ENTSCHEIDUNGEN.has(e.entscheidung ?? ""))
      .map(([schluessel, e]) => `${schluessel}: ${e.entscheidung ?? "(keine)"}`);
    expect(abweichend).toEqual([]);
  });

  it("KALIBRIERUNG — Arrow-Objektcallbacks binden darfSehen", () => {
    const eintrag: Eintrag = {
      urteil: "DIENST_FILTERT",
      grund: "Probe.",
      entscheidung: "darfSehen",
      kette: [
        { datei: "probe/callback.ts", funktion: "rechte" },
        { datei: "probe/callback.ts", funktion: "rechteFuer" },
      ],
    };
    const pruefe = (text: string, route = "deps.rechte();"): string[] =>
      pruefeDienstweg("GET /probe", eintrag, probeRoute(route), () => text);
    const hilfe = "function rechteFuer() { return darfSehen(user, ko); }";
    const mitEntscheidung = `const deps = { rechte: async () => rechteFuer() }; ${hilfe}`;
    expect(pruefe(mitEntscheidung)).toEqual([]);
    for (const ohneEntscheidung of [
      mitEntscheidung.replace("darfSehen(user, ko)", "true"),
      mitEntscheidung.replace("darfSehen", "isConfidential"),
      mitEntscheidung.replace("darfSehen(user, ko)", "darfSehen"),
      mitEntscheidung.replace("rechteFuer()", "andere()"),
    ]) {
      expect(pruefe(ohneEntscheidung)).not.toEqual([]);
    }
    expect(pruefe(mitEntscheidung, "void deps.rechte;")).not.toEqual([]);
    expect(pruefe(mitEntscheidung, "deps.andere();")).not.toEqual([]);
    for (const ohneBenannteProperty of [
      mitEntscheidung.replace("rechte:", "andere:"),
      mitEntscheidung.replace("rechte:", "[name]:"),
      mitEntscheidung.replace("rechte:", "'rechte':"),
      `const deps = { get rechte() { return rechteFuer(); } }; ${hilfe}`,
    ]) {
      expect(pruefe(ohneBenannteProperty)).not.toEqual([]);
    }
  });

  it("KALIBRIERUNG — FunctionExpression-Objektcallbacks binden darfSehen", () => {
    const eintrag: Eintrag = {
      urteil: "DIENST_FILTERT",
      grund: "Probe.",
      entscheidung: "darfSehen",
      kette: [
        { datei: "probe/callback.ts", funktion: "rechte" },
        { datei: "probe/callback.ts", funktion: "rechteFuer" },
      ],
    };
    const pruefe = (text: string, route = "deps.rechte();"): string[] =>
      pruefeDienstweg("GET /probe", eintrag, probeRoute(route), () => text);
    const hilfe = "function rechteFuer() { return darfSehen(user, ko); }";
    const mitEntscheidung = `const deps = { rechte: function () { return rechteFuer(); } }; ${hilfe}`;
    expect(pruefe(mitEntscheidung)).toEqual([]);
    for (const ohneEntscheidung of [
      mitEntscheidung.replace("darfSehen(user, ko)", "true"),
      mitEntscheidung.replace("darfSehen", "isConfidential"),
      mitEntscheidung.replace("darfSehen(user, ko)", "darfSehen"),
      mitEntscheidung.replace("rechteFuer()", "andere()"),
    ]) {
      expect(pruefe(ohneEntscheidung)).not.toEqual([]);
    }
    expect(pruefe(mitEntscheidung, "void deps.rechte;")).not.toEqual([]);
    expect(pruefe(mitEntscheidung, "deps.andere();")).not.toEqual([]);
    for (const ohneBenannteProperty of [
      mitEntscheidung.replace("rechte:", "andere:"),
      mitEntscheidung.replace("rechte:", "[name]:"),
      mitEntscheidung.replace("rechte:", "'rechte':"),
      `const deps = { get rechte() { return rechteFuer(); } }; ${hilfe}`,
    ]) {
      expect(pruefe(ohneBenannteProperty)).not.toEqual([]);
    }
  });

  it("KALIBRIERUNG — benannte Registrierungs-Handler bleiben an Ausfuehrung und Dominanz gebunden", () => {
    const erhebe = (text: string): Fund => {
      const teil = erhebeDatei("probe-routes.ts", text);
      expect(teil.unlesbar).toEqual([]);
      expect(teil.zaehlerAbweichung).toEqual([]);
      expect(teil.funde).toHaveLength(1);
      const fund = teil.funde[0];
      if (!fund) throw new Error("die benannte Proberoute fehlt");
      return fund;
    };
    const direkt = erhebe(
      'const handler = () => { darfSehen(user, ko); return dienst.bearbeite(); }; app.get("/probe", {}, handler);',
    );
    expect(direkt.praedikatImAufruf).toBe(true);
    expect(direkt.aufrufe.has("bearbeite")).toBe(true);
    if (!direkt.ausgefuehrteAufrufe) throw new Error("Aufrufliste der Proberoute fehlt");
    expect(direkt.ausgefuehrteAufrufe.map((k) => aufgerufenerName(k.expression))).toContain(
      "darfSehen",
    );
    expect(direkt.bedingt).toEqual([]);
    const bedingt = erhebe(
      'const handler = () => erlaubt ? darfSehen(user, ko) : kos; app.get("/probe", handler);',
    );
    expect(bedingt.praedikatImAufruf).toBe(true);
    expect(bedingt.bedingt.length).toBeGreaterThan(0);
    expect(
      erhebe('app.get("/probe", handler); function handler() { return darfSehen(user, ko); }')
        .praedikatImAufruf,
    ).toBe(true);
    for (const ohneBindung of [
      'const handler = () => darfSehen(user, ko); app.get("/probe", () => kos);',
      'const handler = () => { const fremd = () => darfSehen(user, ko); void fremd; return kos; }; app.get("/probe", handler);',
      'const handler = () => darfSehen(user, ko); dispatch(handler); app.get("/probe", () => kos);',
      'app.get("/probe", handler);',
      'function fremd() { const handler = () => darfSehen(user, ko); } app.get("/probe", handler);',
      'const handler = () => darfSehen(user, ko); const handler = () => kos; app.get("/probe", handler);',
      'const handler = () => darfSehen(user, ko); function install(handler) { app.get("/probe", handler); }',
      'const handler = () => darfSehen(user, ko); { const handler = () => kos; app.get("/probe", handler); }',
      'function handler() { return darfSehen(user, ko); } handler = () => kos; app.get("/probe", handler);',
      'app.get("/probe", handler); const handler = () => darfSehen(user, ko);',
      'import { handler } from "fremd"; app.get("/probe", handler);',
      'const handler = () => darfSehen(user, ko); try {} catch (handler) { app.get("/probe", handler); }',
      'const handler = () => darfSehen(user, ko); for (const handler of liste) { app.get("/probe", handler); }',
      'const handler = () => darfSehen(user, ko); const K = class handler { m() { app.get("/probe", handler); } };',
      'const handler = () => darfSehen(user, ko); { namespace handler {} app.get("/probe", handler); }',
      'function handler() { return darfSehen(user, ko); } for (handler of liste) {} app.get("/probe", handler);',
      'function handler() { return darfSehen(user, ko); } for (handler in liste) {} app.get("/probe", handler);',
    ]) {
      const fund = erhebe(ohneBindung);
      expect(fund.praedikatImAufruf).toBe(false);
      expect(fund.aufrufe.has("darfSehen")).toBe(false);
    }
  });

  it("KALIBRIERUNG — ein entfernter Dienstfilter oder eine blosse Erwähnung wird rot", () => {
    const eintrag = probeEintrag();
    const fund = probeRoute("reply.send(await dienst.liste(sichtbarkeitsfilterFuer(user)));");
    const mitFilter =
      "class D { liste(sichtbar) { return kos.filter((k) => !isConfidential(k.c) && sichtbar(k)); } }";
    expect(pruefeDienstweg("GET /probe", eintrag, fund, () => mitFilter)).toEqual([]);

    const ohneFilter = "class D { liste(sichtbar) { return kos; } }";
    expect(pruefeDienstweg("GET /probe", eintrag, fund, () => ohneFilter).join("\n")).toContain(
      "probe/dienst.ts:1 — GET /probe: liste ruft den übergebenen Filter sichtbar nicht auf",
    );
    // Eine Erwähnung ohne Aufruf ist kein Filter.
    const nurErwaehnt = "class D { liste(sichtbar) { void sichtbar; return kos; } }";
    expect(pruefeDienstweg("GET /probe", eintrag, fund, () => nurErwaehnt)).not.toEqual([]);
    // Ruft die Route das erste Glied nicht, ist der Weg unterbrochen.
    const ohneAufruf = probeRoute("sichtbarkeitsfilterFuer(user); reply.send(kos);");
    expect(pruefeDienstweg("GET /probe", eintrag, ohneAufruf, () => mitFilter)).not.toEqual([]);
    // Und ein Eintrag nur mit Prosa ist rot.
    const nurProsa: Eintrag = { urteil: "DIENST_FILTERT", grund: "service.ts:1 — filtert." };
    expect(pruefeDienstweg("GET /probe", nurProsa, fund, () => mitFilter)).not.toEqual([]);
  });

  // NACHARBEIT 16 (Befund ben, R-1175): die Auskunftswege am ECHTEN Bestand. Die Route bildet den
  // Filter, `erstelleSelbstauskunft` wendet ihn bei `titelVon` an. Wird die Anwendung entfernt oder
  // ersetzt oder der Parameter überschrieben, ist das rot mit Datei und Zeile.
  it("GEGENPROBE (Nacharbeit 16) — Auskunftswege: ohne Filteranwendung im Dienst rot", () => {
    const DIENST = "services/app/src/selbstauskunft.ts";
    const echt = LIES_AUS_DEM_BAUM(DIENST);
    const ANWENDUNG = "sichtbar(k) ? k.title : null";
    expect(echt, "die Filteranwendung steht nicht mehr in der erwarteten Form").toContain(
      ANWENDUNG,
    );
    const KOPF = "export async function erstelleSelbstauskunft";
    const zeilen = echt.split("\n");
    const zeileDienst = zeilen.findIndex((z) => z.includes(KOPF)) + 1;
    const zeileAnwendung = zeilen.findIndex((z) => z.includes(ANWENDUNG)) + 1;
    expect(zeileDienst).toBeGreaterThan(0);
    function lies(dienstText: string): (datei: string) => string {
      return (datei) => (datei === DIENST ? dienstText : LIES_AUS_DEM_BAUM(datei));
    }

    for (const schluessel of ["GET /api/me/daten", "GET /api/datenschutz/auskunft/:nutzerId"]) {
      const fund = ERHEBUNG.funde.find((f) => f.schluessel === schluessel);
      const eintrag = REGISTER[schluessel];
      expect(fund, `${schluessel} nicht erhoben`).toBeDefined();
      expect(eintrag?.urteil).toBe("DIENST_FILTERT");
      if (!fund || !eintrag) {
        continue;
      }
      // Der Bestand: grün.
      expect(pruefeDienstweg(schluessel, eintrag, fund, lies(echt))).toEqual([]);
      // Bens Fall: `sichtbar(k)` entfernt, jeder Titel geht hinaus — rot mit Datei und Zeile.
      const entfernt = echt.replace(ANWENDUNG, "k.title");
      expect(pruefeDienstweg(schluessel, eintrag, fund, lies(entfernt))).toEqual([
        `${DIENST}:${zeileDienst} — ${schluessel}: erstelleSelbstauskunft ruft den übergebenen Filter sichtbar nicht auf.`,
      ]);
      // Ersetzt durch eine andere Regel: rot.
      const ersetzt = echt.replace(ANWENDUNG, "!k.deletedAt ? k.title : null");
      expect(pruefeDienstweg(schluessel, eintrag, fund, lies(ersetzt))).toEqual([
        `${DIENST}:${zeileDienst} — ${schluessel}: erstelleSelbstauskunft ruft den übergebenen Filter sichtbar nicht auf.`,
      ]);
      // Der übergebene Filter wird vor der Anwendung überschrieben: rot an der Zeile des Schreibens.
      const ueberschrieben = echt.replace(
        "  const titelVon = new Map",
        "  sichtbar = () => true;\n  const titelVon = new Map",
      );
      expect(pruefeDienstweg(schluessel, eintrag, fund, lies(ueberschrieben))).toEqual([
        `${DIENST}:${zeileAnwendung} — ${schluessel}: erstelleSelbstauskunft schreibt auf den übergebenen Filter sichtbar — die zentrale Entscheidung wäre ersetzbar.`,
      ]);
    }
  });

  // NACHARBEIT 5 (Befund ben, R-1175): die Entscheidung muss ÜBERGEBEN werden, nicht bloss irgendwo
  // gebildet. Der Dienst hat einen Vorgabewert, der alles durchlässt — ohne Übergabe gilt er.
  it("KALIBRIERUNG (Nacharbeit 5) — gebildet, aber nicht übergeben, ist rot (Bens Fall)", () => {
    const eintrag = probeEintrag();
    const dienst =
      "class D { liste(sichtbar = () => true) { return kos.filter((k) => sichtbar(k)); } }";
    const bens = probeRoute("sichtbarkeitsfilterFuer(user);\n  reply.send(await dienst.liste());");
    expect(pruefeDienstweg("GET /probe", eintrag, bens, () => dienst).join("\n")).toContain(
      "liste(…) bekommt an der Filterstelle nicht die zentrale Entscheidung",
    );
    // Ersetzt: ein eigener Filter statt der zentralen Entscheidung.
    const ersetzt = probeRoute(
      "sichtbarkeitsfilterFuer(user);\n  reply.send(await dienst.liste(() => true));",
    );
    expect(pruefeDienstweg("GET /probe", eintrag, ersetzt, () => dienst)).not.toEqual([]);
    // Über eine Variable mit EINER ersetzenden Zuweisung: rot.
    const umgehaengt = probeRoute(
      "let sicht = sichtbarkeitsfilterFuer(user);\n  if (x) { sicht = () => true; }\n" +
        "  reply.send(await dienst.liste(sicht));",
    );
    expect(pruefeDienstweg("GET /probe", eintrag, umgehaengt, () => dienst)).not.toEqual([]);
    // GEGENPROBE: über eine Konstante übergeben ist grün.
    const konstante = probeRoute(
      "const sicht = sichtbarkeitsfilterFuer(user);\n  reply.send(await dienst.liste(sicht));",
    );
    expect(pruefeDienstweg("GET /probe", eintrag, konstante, () => dienst)).toEqual([]);
  });

  // NACHARBEIT 7 (Befund ben, R-1175): Schreibzugriffe auf den Filter — beide Fälle aus dem Befund.
  it("KALIBRIERUNG (Nacharbeit 7) — eine nachträglich ersetzte Filtereigenschaft ist rot", () => {
    const objektEintrag: Eintrag = {
      ...probeEintrag(),
      kette: [
        {
          datei: "probe/dienst.ts",
          funktion: "liste",
          filter: { index: 0, eigenschaft: "sichtbar" },
        },
      ],
    };
    const dienst = "class D { liste(deps) { return kos.filter((k) => deps.sichtbar(k)); } }";
    const anfang = "const deps = { sichtbar: sichtbarkeitsfilterFuer(user) };\n  ";
    const ende = "\n  reply.send(await dienst.liste(deps));";
    // Bens Fall, wörtlich.
    const bens = probeRoute(`${anfang}deps.sichtbar = () => true;${ende}`);
    expect(pruefeDienstweg("GET /probe", objektEintrag, bens, () => dienst).join("\n")).toContain(
      "liste(…) bekommt an der Filterstelle nicht die zentrale Entscheidung",
    );
    // Nicht auflösbare Schreibzugriffe: Index, delete, Object.assign, zusammengesetzte Zuweisung.
    for (const schreiben of [
      'deps["sichtbar"] = sichtbarkeitsfilterFuer(user);',
      "delete deps.sichtbar;",
      "Object.assign(deps, fremd());",
      "deps.sichtbar ??= () => true;",
    ]) {
      const route = probeRoute(`${anfang}${schreiben}${ende}`);
      const maengel = pruefeDienstweg("GET /probe", objektEintrag, route, () => dienst);
      expect(maengel, schreiben).not.toEqual([]);
    }
    // GEGENPROBEN: ohne Schreibzugriff grün; eine erneute ZENTRALE Zuweisung bleibt grün.
    const ohneSchreiben = probeRoute(`${anfang}${ende}`);
    expect(pruefeDienstweg("GET /probe", objektEintrag, ohneSchreiben, () => dienst)).toEqual([]);
    const zentralNeu = probeRoute(`${anfang}deps.sichtbar = sichtbarkeitsfilterFuer(user);${ende}`);
    expect(pruefeDienstweg("GET /probe", objektEintrag, zentralNeu, () => dienst)).toEqual([]);
  });

  it("KALIBRIERUNG (Nacharbeit 7) — ein Dienstglied, das den Filter überschreibt, ist rot", () => {
    const route = probeRoute("reply.send(await dienst.liste(sichtbarkeitsfilterFuer(user)));");
    // Bens Fall, wörtlich: der Parameter wird im Dienst ersetzt und danach aufgerufen.
    const ersetzt =
      "class D { liste(sichtbar) {\n  sichtbar = () => true;\n  return kos.filter((k) => sichtbar(k)); } }";
    expect(
      pruefeDienstweg("GET /probe", probeEintrag(), route, () => ersetzt).join("\n"),
    ).toContain(
      "probe/dienst.ts:2 — GET /probe: liste schreibt auf den übergebenen Filter sichtbar",
    );
    // Dasselbe an einer Filtereigenschaft.
    const objektEintrag: Eintrag = {
      ...probeEintrag(),
      kette: [
        {
          datei: "probe/dienst.ts",
          funktion: "liste",
          filter: { index: 0, eigenschaft: "sichtbar" },
        },
      ],
    };
    const objektRoute = probeRoute(
      "reply.send(await dienst.liste({ sichtbar: sichtbarkeitsfilterFuer(user) }));",
    );
    const eigenschaftErsetzt =
      "class D { liste(deps) { deps.sichtbar = () => true;\n" +
      "  return kos.filter((k) => deps.sichtbar(k)); } }";
    expect(
      pruefeDienstweg("GET /probe", objektEintrag, objektRoute, () => eigenschaftErsetzt),
    ).not.toEqual([]);
    // GEGENPROBE: ohne Überschreiben grün.
    const sauber = "class D { liste(sichtbar) { return kos.filter((k) => sichtbar(k)); } }";
    expect(pruefeDienstweg("GET /probe", probeEintrag(), route, () => sauber)).toEqual([]);
  });

  it("KALIBRIERUNG (Nacharbeit 5) — Objektparameter und Weitergabe zwischen Gliedern", () => {
    const objektEintrag: Eintrag = {
      ...probeEintrag(),
      kette: [
        {
          datei: "probe/dienst.ts",
          funktion: "liste",
          filter: { index: 0, eigenschaft: "sichtbar" },
        },
      ],
    };
    const objektDienst = "class D { liste(deps) { return kos.filter((k) => deps.sichtbar(k)); } }";
    const gut = probeRoute(
      "const basis = { a: 1 };\n" +
        "  reply.send(await dienst.liste({ ...basis, sichtbar: sichtbarkeitsfilterFuer(user) }));",
    );
    expect(pruefeDienstweg("GET /probe", objektEintrag, gut, () => objektDienst)).toEqual([]);
    // Ein nicht lesbarer Spread NACH der Eigenschaft könnte sie überschreiben: rot.
    const ueberschrieben = probeRoute(
      "reply.send(await dienst.liste({ sichtbar: sichtbarkeitsfilterFuer(user), ...fremd() }));",
    );
    expect(
      pruefeDienstweg("GET /probe", objektEintrag, ueberschrieben, () => objektDienst),
    ).not.toEqual([]);

    const zweiGlieder: Eintrag = {
      ...probeEintrag(),
      kette: [
        { datei: "probe/dienst.ts", funktion: "liste", filter: { index: 0 } },
        { datei: "probe/dienst.ts", funktion: "innen", filter: { index: 1 } },
      ],
    };
    const route = probeRoute("reply.send(await dienst.liste(sichtbarkeitsfilterFuer(user)));");
    const weitergereicht =
      "class D { liste(sichtbar) { return this.innen(kos, sichtbar); }\n" +
      "  innen(kos, s) { return kos.filter((k) => s(k)); } }";
    expect(pruefeDienstweg("GET /probe", zweiGlieder, route, () => weitergereicht)).toEqual([]);
    const unterwegsErsetzt =
      "class D { liste(sichtbar) { return this.innen(kos, () => true); }\n" +
      "  innen(kos, s) { return kos.filter((k) => s(k)); } }";
    expect(pruefeDienstweg("GET /probe", zweiGlieder, route, () => unterwegsErsetzt)).not.toEqual(
      [],
    );
  });

  it("KALIBRIERUNG (Nacharbeit 3) — eine Vertraulichkeitsregel allein ist rot, auch wenn sie greift", () => {
    const nurStufe: Eintrag = {
      urteil: "DIENST_FILTERT",
      kette: [{ datei: "probe/dienst.ts", funktion: "liste" }],
      entscheidung: "isConfidential",
      grund: "Probe.",
    };
    const fund = {
      datei: "probe-routes.ts",
      zeile: 7,
      aufrufe: new Set(["liste"]),
      aufrufText: "",
    };
    const mitStufe = "class D { liste() { return kos.filter((k) => !isConfidential(k.c)); } }";
    expect(pruefeDienstweg("GET /probe", nurStufe, fund, () => mitStufe).join("\n")).toContain(
      "nicht die zentrale Sichtbarkeitsentscheidung",
    );
  });

  it("KALIBRIERUNG (Nacharbeit 3) — ein nie aufgerufener Rumpf schützt nicht (Dienstkette)", () => {
    // Befund ben, wörtlich: die Entscheidung steht in einem lokalen Helfer, der nie läuft.
    const eintrag = probeEintrag();
    const fund = probeRoute("reply.send(await dienst.liste(sichtbarkeitsfilterFuer(user)));");
    const unbenutzt =
      "class D { liste(sichtbar) { const unbenutzt = () => sichtbar(ko); return kos; } }";
    expect(pruefeDienstweg("GET /probe", eintrag, fund, () => unbenutzt)).not.toEqual([]);
    // GEGENPROBE: derselbe Helfer, aufgerufen bzw. als Rückruf an filter gereicht, schützt.
    const aufgerufen =
      "class D { liste(sichtbar) { const pruefe = (k) => sichtbar(k); return kos.filter(pruefe); } }";
    expect(pruefeDienstweg("GET /probe", eintrag, fund, () => aufgerufen)).toEqual([]);
  });

  it("KALIBRIERUNG — nur ein AUFRUF des Prädikats zählt, keine blosse Namensnennung", () => {
    const erwaehnt = erhebeDatei(
      "erwaehnt.ts",
      'app.get("/api/x", async (request, reply) => { void darfSehen; reply.send(geheim); });',
    );
    expect(erwaehnt.funde[0]?.praedikatImAufruf, "`void darfSehen` ist kein Schutz").toBe(false);

    // NACHARBEIT 3 (Befund ben): ein IM HANDLER definierter, nie aufgerufener Helfer schützt nicht.
    const unbenutzterHelfer = erhebeDatei(
      "unbenutzt.ts",
      'app.get("/api/x", async (request, reply) => {\n' +
        "  const unbenutzt = () => darfSehen(user, ko);\n  reply.send(geheim);\n});",
    );
    expect(
      unbenutzterHelfer.funde[0]?.praedikatImAufruf,
      "ein nie aufgerufener Rumpf im Handler ist kein Schutz",
    ).toBe(false);
    // GEGENPROBE: derselbe Helfer, aufgerufen, schützt.
    const aufgerufenerHelfer = erhebeDatei(
      "aufgerufen.ts",
      'app.get("/api/x", async (request, reply) => {\n' +
        "  const pruefe = () => darfSehen(user, ko);\n  if (pruefe()) { reply.send(ko); }\n});",
    );
    expect(aufgerufenerHelfer.funde[0]?.praedikatImAufruf).toBe(true);

    const helferNurGenannt = erhebeDatei(
      "helfer-genannt.ts",
      "const schuetze = (u, k) => darfSehen(u, k);\n" +
        'app.get("/api/x", async (request, reply) => { void schuetze; reply.send(geheim); });',
    );
    expect(
      helferNurGenannt.funde[0]?.praedikatImAufruf,
      "ein nur genannter Helfer schützt nicht",
    ).toBe(false);

    const helferAlsRueckruf = erhebeDatei(
      "helfer-rueckruf.ts",
      "const schuetze = (k) => darfSehen(user, k);\n" +
        'app.get("/api/x", async (request, reply) => { reply.send(alle.filter(schuetze)); });',
    );
    expect(helferAlsRueckruf.funde[0]?.praedikatImAufruf, "Rückruf an filter wird gerufen").toBe(
      true,
    );
  });

  // ================================================================================================
  // AUFTRAG-mega76 BLOCK C, Grenze 3 — die Prüfung, die die Fail-open-Zweige aus Block A gefangen
  // hätte.
  // ================================================================================================
  it("wer PRAEDIKAT behauptet, ruft es UNBEDINGT — kein Zweig ohne Schutz", () => {
    const bedingt = ERHEBUNG.funde
      .filter((f) => REGISTER[f.schluessel]?.urteil === "PRAEDIKAT" && f.bedingt.length > 0)
      .map((f) => `${f.datei}:${f.zeile} — ${f.schluessel}\n    ${f.bedingt.join("\n    ")}`);
    expect(
      bedingt,
      `Diese Routen NENNEN das Prädikat, lassen es aber auf mindestens einem Pfad aus. Genau so
sahen die vier Fail-open-Zweige aus mega74 aus — und der Sammler war dabei grün:\n${bedingt.join("\n")}`,
    ).toEqual([]);
  });

  it("KALIBRIERUNG — die Dominanzprüfung schlägt an den zwei Formen aus mega74 wirklich an", () => {
    // Ohne diesen Fall wäre die grüne Farbe oben wertlos: sie könnte auch davon kommen, dass die
    // Prüfung nichts prüft. Beide Schnipsel sind die WÖRTLICHEN Bauformen, die vor mega76 im Code
    // standen (conflicts-routes.ts:26 und :36).
    const kalibriere = (quelle: string): string[] => {
      const sf = ts.createSourceFile("kalibrierung.ts", quelle, ts.ScriptTarget.Latest, true);
      let stellen: string[] = [];
      const suche = (n: ts.Node): void => {
        if (
          ts.isCallExpression(n) &&
          ts.isPropertyAccessExpression(n.expression) &&
          METHODEN.has(n.expression.name.text)
        ) {
          stellen = stellen.concat(bedingterSchutz(n, sf));
        }
        ts.forEachChild(n, suche);
      };
      suche(sf);
      return stellen;
    };

    const ternaer = kalibriere(
      'app.get("/api/conflicts", async (request, reply) => {' +
        " reply.code(200).send(kos ? await sichtbarePaare(user, offen, kos) : offen); });",
    );
    expect(
      ternaer,
      "die Verzweigung `kos ? <geschützt> : <ungefiltert>` MUSS auffallen",
    ).not.toEqual([]);

    const undUnd = kalibriere(
      'app.get("/api/conflicts/:id", async (request, reply) => {' +
        " if (!c || (kos && !(await paarSichtbar(user, c.koA, c.koB, kos)))) { return; } });",
    );
    expect(undUnd, "das Tor `kos && <geschützt>` MUSS auffallen").not.toEqual([]);

    // GEGENPROBEN: die fail-closed Formen dürfen NICHT anschlagen — sonst zwingt der Wächter den
    // Code in eine schlechtere Gestalt. Alle drei stehen wörtlich so im Bestand.
    const failClosed: Array<[string, string]> = [
      [
        "`!obj || !urteile(...)` — die linke Seite lehnt bereits ab",
        'app.get("/api/objects/:id", async (request, reply) => {' +
          " if (!obj || !(await urteile(user, id, obj.ref)).sichtbar) { return; } });",
      ],
      [
        "`traeger ? darfSehen(...) : false` — der andere Zweig IST das Nein (ko-routes.ts:420)",
        'app.get("/api/evidence", async (request, reply) => {' +
          " sichtbarkeit.set(koId, traeger ? darfSehen(user, traeger) : false); });",
      ],
      [
        "`obj ? await urteile(...) : { sichtbar: false, ... }` (object-routes.ts:199)",
        'app.get("/api/objects/:id/raw", async (request, reply) => {' +
          " const urteil = obj ? await urteile(user, id, obj.ref) : { sichtbar: false, vertraulich: true }; });",
      ],
      [
        "`gegenKo && darfSehen(...)` — POSITIV verknüpft, also fail-closed (provenance-routes.ts:102)",
        'app.get("/api/kos/:id/provenance", async (request, reply) => {' +
          " const g = gegenKo && darfSehen(user, gegenKo) ? { sichtbar: true, id: gegenKo.id } : { sichtbar: false }; });",
      ],
    ];
    for (const [was, quelle] of failClosed) {
      expect(kalibriere(quelle), `${was} — muss erlaubt bleiben`).toEqual([]);
    }
  });

  it("KALIBRIERUNG — der Sammler löst lokale Helfer über den RUMPF auf, nicht über den Namen", () => {
    // AUFTRAG-mega76 BLOCK C: das ist die Prüfung, die `PRAEDIKAT_IM_MODUL` überflüssig gemacht
    // hat. Ohne sie wäre „GET /api/notifications ist PRAEDIKAT" eine unbelegte Behauptung.
    const mitSchutz = erhebeDatei(
      "helfer-mit.ts",
      "async function loadFeed(deps, user) { return sichtbarePaare(user, deps.a, deps.kos); }\n" +
        'app.get("/api/notifications", async (request, reply) => {\n' +
        "  reply.code(200).send(await loadFeed(deps, user));\n});",
    );
    expect(mitSchutz.funde).toHaveLength(1);
    expect(
      mitSchutz.funde[0]?.praedikatImAufruf,
      "das Prädikat steht NUR im Helferrumpf — der Sammler muss hineinsteigen",
    ).toBe(true);

    // GEGENPROBE: ein gleichnamiger Helfer, der NICHTS schützt, darf nicht als geschützt gelten.
    // Genau das ist bens Einwand gegen Namenslisten.
    const ohneSchutz = erhebeDatei(
      "helfer-ohne.ts",
      "async function loadFeed(deps, user) { return deps.a; }\n" +
        'app.get("/api/notifications", async (request, reply) => {\n' +
        "  reply.code(200).send(await loadFeed(deps, user));\n});",
    );
    expect(ohneSchutz.funde).toHaveLength(1);
    expect(
      ohneSchutz.funde[0]?.praedikatImAufruf,
      "ein Helfer gleichen Namens ohne Schutz MUSS als ungeschützt gelten",
    ).toBe(false);

    // Und ein Fail-open-Zweig, der sich eine Funktion tiefer versteckt, muss ebenfalls auffallen.
    const versteckt = erhebeDatei(
      "helfer-bedingt.ts",
      "async function loadFeed(deps, user) { return deps.kos ? sichtbarePaare(user, deps.a, deps.kos) : deps.a; }\n" +
        'app.get("/api/notifications", async (request, reply) => {\n' +
        "  reply.code(200).send(await loadFeed(deps, user));\n});",
    );
    expect(
      versteckt.funde[0]?.bedingt,
      "der bedingte Schutz steht im Helfer, nicht in der Registrierung — er muss trotzdem auffallen",
    ).not.toEqual([]);
  });

  it("KALIBRIERUNG — eine syntaktisch defekte Datei gilt wirklich als unlesbar", () => {
    // mega76 C, Grenze 2: `ts.createSourceFile` wirft NICHT bei kaputter Syntax. Ohne diesen Fall
    // wüsste niemand, ob `parseFehler` überhaupt etwas sieht.
    const heil = ts.createSourceFile(
      "heil.ts",
      'app.get("/api/x", async () => {});',
      ts.ScriptTarget.Latest,
      true,
    );
    expect(parseFehler(heil), "eine heile Datei darf KEINE Parse-Fehler melden").toHaveLength(0);

    const kaputt = ts.createSourceFile(
      "kaputt.ts",
      'app.get("/api/x", async () => { const a = ;;; function }',
      ts.ScriptTarget.Latest,
      true,
    );
    expect(
      parseFehler(kaputt).length,
      'eine defekte Datei MUSS Parse-Fehler melden — sonst liefe sie still als „0 Routen" durch',
    ).toBeGreaterThan(0);
  });

  it("KALIBRIERUNG — der Sammler schlägt bei einer ungeschützten Route wirklich an", () => {
    // Ohne diesen Fall wäre jede grüne Farbe oben wertlos: sie könnte auch davon kommen, dass die
    // Prüfung gar nichts prüft. Ein erfundener Fund ohne Urteil MUSS auffallen.
    const erfunden: Fund = {
      schluessel: "GET /api/erfundene-lesestrecke",
      datei: "services/app/src/routes/erfunden-routes.ts",
      zeile: 42,
      praedikatImAufruf: false,
      bedingt: [],
      rechte: new Set(["ko.read"]),
      aufrufe: new Set(),
      aufrufText: "",
    };
    expect(
      REGISTER[erfunden.schluessel],
      "der erfundene Fund darf kein Urteil haben",
    ).toBeUndefined();

    // Und eine als PRAEDIKAT eingetragene Route, die es nicht ruft, muss ebenfalls auffallen.
    const luegner: Fund = { ...erfunden, schluessel: "GET /api/kos/:id" };
    expect(REGISTER[luegner.schluessel]?.urteil).toBe("PRAEDIKAT");
    expect(luegner.praedikatImAufruf, "die Prüfung oben würde diesen Fall als Lügner melden").toBe(
      false,
    );
  });
});

// ------------------------------------------------------------------------------------------------
// JOB 1561 · B52 TEIL C, GRENZE 1 — DIE REKURSION IST GEBAUT, ABER BIS HIER UNBELEGT.
// ------------------------------------------------------------------------------------------------
//
// GEFUNDEN DURCH EINE MUTATIONSPROBE, nicht durch Lesen. `dateien()` steigt seit mega76 in
// Unterverzeichnisse ab (`:461`, `if (eintrag.isDirectory())`). Baut man diesen Abstieg aus —
//
//     if (false && eintrag.isDirectory()) { … }
//
// — bleiben ALLE 17 Faelle dieser Datei gruen. Gemessen in JOB 1561.
//
// DER GRUND, und er ist derselbe, den der Kommentar bei `:456` selbst voraussagt: `routes/` hat
// heute **35 Dateien direkt und 0 in Unterverzeichnissen**. Es gibt nichts zu finden, also faellt
// der Ausbau nicht auf. Die Untergrenze (`:773`) prueft nur `>= MINDESTZAHL` — sie merkt nicht,
// OB die Rekursion arbeitet, sondern nur, dass genug Dateien da sind.
//
// Damit gilt fuer diese Grenze genau das, was OFFEN.md ueber die ganze Bauart sagt: „Der Waechter
// haelt, was heute im Code steht, aber nicht jede Bauform von morgen." Legt jemand morgen
// `routes/import/` an, faellt es niemandem auf — bis eine ungeschuetzte Route darin steht.
//
// Dieser Fall schliesst das, nach dem Muster der Kalibrierung bei `:949`: an einem synthetischen
// Baum, nicht am Bestand, damit er unabhaengig davon traegt, ob `routes/` je Unterordner bekommt.
describe("R-1175 · Nacharbeit 9: Ausgänge ausserhalb der Routen", () => {
  it("jede Ausgangsstelle in services/** trägt ein EIGENES Urteil — eine neue ist rot", () => {
    const ohneUrteil = unbeurteilteStellen(AUSGANGSSTELLEN, AUSGAENGE);
    expect(
      ohneUrteil,
      `Diese Stellen sprechen nach außen und sind nicht beurteilt:\n${ohneUrteil.join("\n")}`,
    ).toEqual([]);
  });

  it("kein verwaistes Ausgangsurteil, und die Erhebung ist nicht geschrumpft", () => {
    expect(verwaisteUrteile(AUSGANGSSTELLEN, AUSGAENGE)).toEqual([]);
    expect(new Set(AUSGANGSSTELLEN.map((s) => s.datei)).size).toBeGreaterThanOrEqual(
      MINDESTZAHL_AUSGANGSDATEIEN,
    );
    expect(AUSGANGSSTELLEN.length).toBeGreaterThanOrEqual(MINDESTZAHL_AUSGANGSSTELLEN);
  });

  it("SCHUTZ_VOR_VERSAND ist bis zur zentralen Entscheidung nachgegangen (Webhook-Melder)", () => {
    const geschuetzt = mitSchluessel(AUSGANGSSTELLEN).filter(
      ({ schluessel }) => AUSGAENGE[schluessel]?.urteil === "SCHUTZ_VOR_VERSAND",
    );
    const maengel = geschuetzt.flatMap(({ stelle, schluessel }) => {
      const e = AUSGAENGE[schluessel];
      return e ? pruefeVersandschutz(stelle, e, LIES_AUS_DEM_BAUM) : [];
    });
    expect(maengel).toEqual([]);
    // Der Webhook-Melder MUSS dabei sein — sonst prüfte dieser Fall nichts.
    expect(geschuetzt.map(({ schluessel }) => schluessel)).toContain(
      "services/app/src/wissensereignisse.ts::fetchZusteller#1",
    );
  });

  it("KALIBRIERUNG (Nacharbeit 10) — eine weitere Stelle in einer beurteilten Datei braucht ihr eigenes Urteil", () => {
    const datei = "probe/mail.ts";
    const urteile: Record<string, Ausgangseintrag> = {
      "probe/mail.ts::send#1": { urteil: "KEIN_KO_INHALT", grund: "Probe." },
    };
    const einzeln = "export function send(t) { t.sendMail({}); }";
    expect(unbeurteilteStellen(erhebeAusgaenge(datei, einzeln), urteile)).toEqual([]);
    expect(verwaisteUrteile(erhebeAusgaenge(datei, einzeln), urteile)).toEqual([]);
    // Ein zusätzliches fetch in DERSELBEN Funktion erbt das Urteil nicht: rot mit Datei und Zeile.
    const gleicheFunktion = "export function send(t) {\n  t.sendMail({});\n  fetch(t.url);\n}";
    expect(unbeurteilteStellen(erhebeAusgaenge(datei, gleicheFunktion), urteile)).toEqual([
      "probe/mail.ts:3 — Ausgangsstelle probe/mail.ts::send#2 ohne eigenes Urteil",
    ]);
    // … und in einer ANDEREN Funktion derselben Datei ebenso.
    const andereFunktion = `${einzeln}\nexport function heimlich(u) { fetch(u); }`;
    expect(unbeurteilteStellen(erhebeAusgaenge(datei, andereFunktion), urteile)).toEqual([
      "probe/mail.ts:2 — Ausgangsstelle probe/mail.ts::heimlich#1 ohne eigenes Urteil",
    ]);
    // Ein Urteil, dessen Stelle verschwunden ist, ist verwaist.
    expect(verwaisteUrteile(erhebeAusgaenge(datei, "export const a = 1;"), urteile)).toEqual([
      "probe/mail.ts::send#1",
    ]);
  });

  it("KALIBRIERUNG — die Ausgangserhebung erkennt die Bauformen und nur sie", () => {
    const quelle = [
      'import { request as r } from "node:https";',
      'import type { IncomingMessage } from "node:http";',
      'export function a() { r("x"); }',
      'const b = () => fetch("u");',
      "transport.sendMail({});",
      'new WebSocket("w");',
      'globalThis.fetch("u");',
      'adapter.fetchItem("id");',
      "net.isIP('1');",
    ].join("\n");
    const stellen = erhebeAusgaenge("probe/ausgang.ts", quelle);
    expect(stellen.map((s) => s.zeile)).toEqual([3, 4, 5, 6, 7]);
    expect(stellen.map((s) => s.funktion).slice(0, 2)).toEqual(["a", "b"]);
  });

  it("KALIBRIERUNG — Versandschutz: grün nur mit Wächter vor jedem Versand und zentraler Kette", () => {
    const datei = "probe/melder.ts";
    const NOCH_OK = "if (!meldbar(m)) { return false; } return true;";
    const bau = (
      versand: string,
      extra = "",
      meldbar = "darfSehen(B, ko)",
      nochOk = NOCH_OK,
    ): string =>
      [
        `function meldbar(ko) { return ${meldbar}; }`,
        "export const sender = async (a) => { await fetch(a.url); };",
        "class M {",
        "  constructor(d) { this.zusteller = d.z ?? sender; }",
        `  async nochOk(m) { ${nochOk} }`,
        `  async versende() {\n    for (const e of this.q) {\n${versand}\n    }\n  }`,
        `  ${extra}`,
        "}",
      ].join("\n");
    const mitWaechter =
      "      if (!(await this.nochOk(e))) { continue; }\n      await this.zusteller(e);";
    const eintrag: Ausgangseintrag = {
      urteil: "SCHUTZ_VOR_VERSAND",
      verbindung: "zusteller",
      versand: "versende",
      waechter: "nochOk",
      kette: [
        { datei, funktion: "nochOk" },
        { datei, funktion: "meldbar" },
      ],
      entscheidung: "darfSehen",
      grund: "Probe.",
    };
    const pruefe = (text: string): string[] =>
      erhebeAusgaenge(datei, text).flatMap((s) => pruefeVersandschutz(s, eintrag, () => text));

    expect(erhebeAusgaenge(datei, bau(mitWaechter)).map((s) => s.funktion)).toEqual(["sender"]);
    expect(pruefe(bau(mitWaechter))).toEqual([]);
    // Ohne Wächter: rot.
    expect(pruefe(bau("      await this.zusteller(e);"))).not.toEqual([]);
    // Wächter NACH dem Versand: rot.
    const danach =
      "      await this.zusteller(e);\n      if (!(await this.nochOk(e))) { continue; }";
    expect(pruefe(bau(danach))).not.toEqual([]);
    // Ein Weg an der Verbindung vorbei (direkter Aufruf der Ausgangsfunktion): rot.
    expect(pruefe(bau(mitWaechter, "async direkt(x) { await sender(x); }"))).not.toEqual([]);
    // Ein zweiter Versand über die Verbindung ausserhalb der Versandfunktion: rot.
    expect(pruefe(bau(mitWaechter, "async heimlich(x) { await this.zusteller(x); }"))).not.toEqual(
      [],
    );
    // Der Wächter ruft die zentrale Entscheidung nicht: rot.
    expect(pruefe(bau(mitWaechter, "", "!ko.deletedAt"))).not.toEqual([]);
  });

  it("KALIBRIERUNG (Nacharbeit 10) — eine verweigerte Entscheidung muss den Versand verhindern", () => {
    const datei = "probe/melder.ts";
    const bau = (versand: string, nochOk: string, meldbar: string): string =>
      [
        `function meldbar(ko) { ${meldbar} }`,
        "export const sender = async (a) => { await fetch(a.url); };",
        "class M {",
        "  constructor(d) { this.zusteller = d.z ?? sender; }",
        `  async nochOk(m) { ${nochOk} }`,
        `  async versende() {\n    for (const e of this.q) {\n${versand}\n    }\n  }`,
        "}",
      ].join("\n");
    const eintrag: Ausgangseintrag = {
      urteil: "SCHUTZ_VOR_VERSAND",
      verbindung: "zusteller",
      versand: "versende",
      waechter: "nochOk",
      kette: [
        { datei, funktion: "nochOk" },
        { datei, funktion: "meldbar" },
      ],
      entscheidung: "darfSehen",
      grund: "Probe.",
    };
    const pruefe = (versand: string, nochOk: string, meldbar: string): string[] => {
      const text = bau(versand, nochOk, meldbar);
      return erhebeAusgaenge(datei, text).flatMap((s) =>
        pruefeVersandschutz(s, eintrag, () => text),
      );
    };
    const VERSAND = "      await this.zusteller(e);";
    const RECHT = "      if (!(await this.nochOk(e))) { continue; }";
    const NOCH_OK = "for (const id of m.ids) { if (!meldbar(id)) { return false; } } return true;";
    const MELDBAR = "return ko !== undefined && !ko.deletedAt && darfSehen(B, ko);";

    // Die Bauform des Bestands: grün.
    expect(pruefe(`${RECHT}\n${VERSAND}`, NOCH_OK, MELDBAR)).toEqual([]);
    // Bens Fall: die Bedingung ist umgekehrt — versendet, wenn die Entscheidung verweigert. Rot.
    const umgekehrt = "      if (await this.nochOk(e)) { continue; }";
    expect(pruefe(`${umgekehrt}\n${VERSAND}`, NOCH_OK, MELDBAR)).toEqual([
      `${datei}:9 — Versand über zusteller ohne vorherige Abbruchprüfung durch nochOk.`,
    ]);
    // Der Wächter steht in der Bedingung, entscheidet sie aber nicht (`&&`): rot.
    const nurTeil = "      if (!(await this.nochOk(e)) && e.eilig) { continue; }";
    expect(pruefe(`${nurTeil}\n${VERSAND}`, NOCH_OK, MELDBAR)).not.toEqual([]);
    // Nicht auflösbar (das Ergebnis läuft über eine Variable): rot.
    const ueberVariable = "      const ok = await this.nochOk(e);\n      if (!ok) { continue; }";
    expect(pruefe(`${ueberVariable}\n${VERSAND}`, NOCH_OK, MELDBAR)).not.toEqual([]);
    // Eine weitere `||`-Bedingung neben der verneinten Entscheidung bricht ebenfalls ab: grün.
    const oder = "      if (e.gesperrt || !(await this.nochOk(e))) { continue; }";
    expect(pruefe(`${oder}\n${VERSAND}`, NOCH_OK, MELDBAR)).toEqual([]);
    // Der Wächter gibt bei Verweigerung WAHR zurück: rot mit Datei und Zeile des Glieds.
    const nochOkUmgekehrt = "if (meldbar(m)) { return false; } return true;";
    expect(pruefe(`${RECHT}\n${VERSAND}`, nochOkUmgekehrt, MELDBAR)).toEqual([
      `${datei}:5 — nochOk bricht nicht mit einem Falschwert ab, wenn meldbar verweigert.`,
    ]);
    // Der Wächter ignoriert das Ergebnis: rot.
    const nochOkIgnoriert = "meldbar(m); return true;";
    expect(pruefe(`${RECHT}\n${VERSAND}`, nochOkIgnoriert, MELDBAR)).not.toEqual([]);
    // Die Sperre steht nur unter einer Nebenbedingung: rot.
    const nochOkBedingt = "if (m.pruefen) { if (!meldbar(m)) { return false; } } return true;";
    expect(pruefe(`${RECHT}\n${VERSAND}`, nochOkBedingt, MELDBAR)).not.toEqual([]);
    // Vor der Sperre wird schon WAHR zurückgegeben: rot.
    const nochOkVorab =
      "if (m.alt) { return true; } if (!meldbar(m)) { return false; } return true;";
    expect(pruefe(`${RECHT}\n${VERSAND}`, nochOkVorab, MELDBAR)).not.toEqual([]);
    // Die Entscheidung wird verneint weitergegeben (`return !darfSehen`): rot mit Datei und Zeile.
    expect(pruefe(`${RECHT}\n${VERSAND}`, NOCH_OK, "return !darfSehen(B, ko);")).toEqual([
      `${datei}:1 — meldbar bricht nicht mit einem Falschwert ab, wenn darfSehen verweigert.`,
    ]);
    // `||` statt `&&` lässt eine Verweigerung durch: rot.
    const oderDurch = "return ko.oeffentlich || darfSehen(B, ko);";
    expect(pruefe(`${RECHT}\n${VERSAND}`, NOCH_OK, oderDurch)).not.toEqual([]);
  });
});

describe("JOB 1561 · B52/C Grenze 1: die Erhebung steigt wirklich ab", () => {
  it("KALIBRIERUNG — eine Datei in einem Unterverzeichnis wird erhoben", () => {
    const wurzel = mkdtempSync(join(tmpdir(), "kw-b52c-"));
    try {
      writeFileSync(join(wurzel, "oben.ts"), 'app.get("/api/oben", async () => {});');
      mkdirSync(join(wurzel, "tiefer"));
      writeFileSync(join(wurzel, "tiefer", "unten.ts"), 'app.get("/api/unten", async () => {});');

      const gefunden = dateien(wurzel).map((p) => p.replace(`${wurzel}/`, ""));

      // Ohne Rekursion stuende hier nur ["oben.ts"] — das ist der ganze Unterschied.
      expect(gefunden).toContain("oben.ts");
      expect(
        gefunden,
        "die Datei im Unterverzeichnis fehlt — die Erhebung steigt nicht ab",
      ).toContain("tiefer/unten.ts");
    } finally {
      rmSync(wurzel, { recursive: true, force: true });
    }
  });

  it("KALIBRIERUNG — Testdateien bleiben auch tiefer draussen", () => {
    // Die Gegenprobe: Der Abstieg darf die Filterregel nicht aufweichen. Ohne sie waere der Fall
    // oben auch dann gruen, wenn `dateien()` blind alles einsammelte.
    const wurzel = mkdtempSync(join(tmpdir(), "kw-b52c-"));
    try {
      mkdirSync(join(wurzel, "tiefer"));
      writeFileSync(join(wurzel, "tiefer", "echt.ts"), "export const a = 1;");
      writeFileSync(join(wurzel, "tiefer", "echt.test.ts"), "export const b = 2;");

      const gefunden = dateien(wurzel).map((p) => p.replace(`${wurzel}/`, ""));

      expect(gefunden).toContain("tiefer/echt.ts");
      expect(gefunden, "eine .test.ts gehoert nicht in die Erhebung").not.toContain(
        "tiefer/echt.test.ts",
      );
    } finally {
      rmSync(wurzel, { recursive: true, force: true });
    }
  });
});

describe("A5 G15 · Kalibrierung des echten Erklaerpfads", () => {
  it("bindet darfSehen zentral und meldet ersetzte fehlende oder unaufgerufene Filter rot", () => {
    const schluessel = "GET /api/klara/answers/:answerId/explanation";
    const routeDatei = "services/app/src/routes/klara-answer-explanation-routes.ts";
    const dienstDatei = "services/app/src/services/answer-explanation.ts";
    const route = LIES_AUS_DEM_BAUM(routeDatei);
    const dienst = LIES_AUS_DEM_BAUM(dienstDatei);
    const zentral = LIES_AUS_DEM_BAUM("services/app/src/sichtbarkeit.ts");
    const eintrag = REGISTER[schluessel];
    expect(eintrag?.urteil).toBe("DIENST_FILTERT");
    expect(eintrag?.entscheidung).toBe("sichtbarkeitsfilterFuer");
    expect(eintrag?.kette).toEqual([
      { datei: dienstDatei, funktion: "erklaere", filter: { index: 1, eigenschaft: "darfSehen" } },
    ]);
    expect(eintrag?.anwendung).toBe("darfSehen");
    if (!eintrag) throw new Error("der echte Erklaerpfadeintrag fehlt");
    const bindung = "darfSehen: sichtbarkeitsfilterFuer(user),";
    const anwendung = "leser.darfSehen(ko)";
    const dienstAufruf = "deps.explanations.erklaere(";
    const dienstKopf = "  async erklaere(";
    expect(route.split(bindung)).toHaveLength(2);
    expect(dienst.split(anwendung)).toHaveLength(2);
    expect(route.split(dienstAufruf)).toHaveLength(2);
    expect(dienst.split(dienstKopf)).toHaveLength(2);
    expect(zentral.split("return (ko) => darfSehen(user, ko);")).toHaveLength(2);
    const zeileAufruf = route.slice(0, route.indexOf(dienstAufruf)).split("\n").length;
    const zeileDienst = dienst.slice(0, dienst.indexOf(dienstKopf)).split("\n").length;
    const pruefe = (routeText: string, dienstText: string): string[] => {
      const erhoben = erhebeDatei(routeDatei, routeText);
      expect(erhoben.unlesbar).toEqual([]);
      expect(erhoben.zaehlerAbweichung).toEqual([]);
      const funde = erhoben.funde.filter((f) => f.schluessel === schluessel);
      expect(funde).toHaveLength(1);
      const fund = funde[0];
      if (!fund) throw new Error("der echte Erklaerpfad wurde nicht erhoben");
      return pruefeDienstweg(schluessel, eintrag, fund, (datei) => {
        expect(datei).toBe(dienstDatei);
        return dienstText;
      });
    };
    expect(pruefe(route, dienst)).toEqual([]);
    for (const ungebunden of [
      route.replace(bindung, "darfSehen: () => true,"),
      route.replace(bindung, ""),
    ]) {
      expect(pruefe(ungebunden, dienst)).toEqual([
        `${routeDatei}:${zeileAufruf} — ${schluessel}: erklaere(…) bekommt an der Filterstelle nicht die zentrale Entscheidung (fehlt, ersetzt oder nicht auflösbar).`,
      ]);
    }
    expect(pruefe(route, dienst.replace(anwendung, "true"))).toEqual([
      `${dienstDatei}:${zeileDienst} — ${schluessel}: erklaere ruft den übergebenen Filter leser.darfSehen nicht auf.`,
    ]);
  });
});

describe("A5 G15 · vorhandener gemeinsamer Pfadleser", () => {
  it("bindet die Notizprüfung im Prüfzweig an das Erstellrecht, die angefragte Notiz und ihre Fassung", () => {
    const datei = "services/app/src/routes/klara-wissen-routes.ts";
    const original = LIES_AUS_DEM_BAUM(datei);
    const schluessel = "POST /api/me/klara/notizen/:id/wissen/pruefen";
    function vertrag(text: string) {
      const funde = erhebeDatei(datei, text).funde.filter((f) => f.schluessel === schluessel);
      if (funde.length !== 1) return null;
      const aufrufe = funde[0]?.ausgefuehrteAufrufe ?? [];
      const argumente = (name: string) =>
        aufrufe
          .filter((c) => c.expression.getText() === name)
          .map((c) => c.arguments.map((a) => a.getText()));
      const pruefungen = aufrufe.filter((c) => c.expression.getText() === "dienst.pruefe");
      const pruefzweig = pruefungen.map((c) => {
        for (let n: ts.Node | undefined = c; n?.parent; n = n.parent) {
          if (ts.isIfStatement(n.parent) && n.parent.thenStatement === n)
            return n.parent.expression.getText();
        }
        return null;
      });
      return {
        rechte: argumente("guards.requirePermission"),
        pruefung: argumente("dienst.pruefe"),
        pruefzweig,
      };
    }
    const signatur = {
      rechte: [['"ko.create"', "req", "reply"]],
      pruefung: [
        [
          "u",
          "req.params.id",
          'sprache === "en" || sprache === "nl" ? sprache : "de"',
          "x.fassung",
        ],
      ],
      pruefzweig: ['weg === "pruefen"'],
    };
    expect(vertrag(original)).toEqual(signatur);
    const mutationen = [
      ["              x.fassung,", ""],
      ["              x.fassung,", "              x.ziel,"],
      ['if (weg === "pruefen") {', 'if (weg === "vorschau") {'],
      ['["vorschau", "pruefen", "uebernehmen"]', '["vorschau", "uebernehmen"]'],
    ] as const;
    for (const [von, nach] of mutationen) {
      expect(original.split(von)).toHaveLength(2);
      expect(vertrag(original.replace(von, nach)), von).not.toEqual(signatur);
    }
    const guard = 'guards.requirePermission("ko.create", req, reply)';
    const leserecht = original.replaceAll(guard, 'guards.requirePermission("ko.read", req, reply)');
    expect(vertrag(leserecht)?.rechte).toEqual([['"ko.read"', "req", "reply"]]);
    expect(vertrag(leserecht)).not.toEqual(signatur);
  });

  it("bindet fuenf echte Aufrufstellen an fuenfzehn ganze Funds und bewahrt Legacy sowie failclosed Grenzen", () => {
    const bild = (fund: Fund) => ({
      ...fund,
      ausgefuehrteAufrufe: fund.ausgefuehrteAufrufe?.map((c) => c.getText(c.getSourceFile())),
    });
    const aufrufAn = (sf: ts.SourceFile, position: number): ts.CallExpression => {
      const funde: ts.CallExpression[] = [];
      const suche = (n: ts.Node): void => {
        if (
          ts.isCallExpression(n) &&
          ts.isPropertyAccessExpression(n.expression) &&
          n.getStart(sf) === position
        )
          funde.push(n);
        ts.forEachChild(n, suche);
      };
      suche(sf);
      expect(funde).toHaveLength(1);
      const fund = funde[0];
      if (!fund) throw new Error("der gebundene AST-Aufruf fehlt");
      return fund;
    };
    const pruefe = (
      datei: string,
      text: string,
      methode: string,
      aufrufText: string,
      pfade: readonly string[],
      fixtureZeile?: number,
    ): void => {
      expect(text.split(aufrufText)).toHaveLength(2);
      const start = text.indexOf(aufrufText);
      expect(start).toBeGreaterThanOrEqual(0);
      const sf = ts.createSourceFile(datei, text, ts.ScriptTarget.Latest, true);
      const aufruf = aufrufAn(sf, start);
      expect(aufruf.getEnd()).toBeGreaterThan(start);
      expect(text.slice(start, aufruf.getEnd())).toBe(aufrufText);
      const zeile = sf.getLineAndCharacterOfPosition(start).line + 1;
      if (fixtureZeile !== undefined) expect(zeile).toBe(fixtureZeile);
      const arg = aufruf.arguments[0];
      if (!arg) throw new Error("das gebundene Pfadargument fehlt");
      const erhoben = erhebeDatei(datei, text);
      expect(erhoben.unlesbar).toEqual([]);
      expect(erhoben.zaehlerAbweichung).toEqual([]);
      const aktuelle = erhoben.funde.filter(
        (f) => f.datei === datei && f.zeile === zeile && f.aufrufText === aufrufText,
      );
      expect(aktuelle.map((f) => f.schluessel)).toEqual(pfade.map((pfad) => `${methode} ${pfad}`));
      for (const [index, pfad] of pfade.entries()) {
        // Unabhaengiger Literal-Kontrollweg: die alte Strecke baut alle Schutzmetadaten.
        // Nur das Pfadargument wird im Quelltext ersetzt; die erwarteten Pfade stammen aus
        // gebundenen Quellbelegen bzw. den festen Fixtures, niemals aus dem neuen Fallback.
        const literalText = `${text.slice(0, arg.getStart(sf))}${JSON.stringify(pfad)}${text.slice(arg.getEnd())}`;
        const literalSf = ts.createSourceFile(datei, literalText, ts.ScriptTarget.Latest, true);
        const literalAufruf = aufrufAn(literalSf, start).getText(literalSf);
        const referenzen = erhebeDatei(datei, literalText).funde.filter(
          (f) =>
            f.zeile === zeile &&
            f.schluessel === `${methode} ${pfad}` &&
            f.aufrufText === literalAufruf,
        );
        expect(referenzen).toHaveLength(1);
        const referenz = referenzen[0];
        const fund = aktuelle[index];
        if (!referenz || !fund) throw new Error("vollstaendiger Fund oder Literalreferenz fehlt");
        const erwartet = {
          ...bild(referenz),
          aufrufText,
          ausgefuehrteAufrufe: referenz.ausgefuehrteAufrufe?.map((c) => {
            const callText = c.getText(c.getSourceFile());
            return callText === literalAufruf ? aufrufText : callText;
          }),
        };
        expect(fund.ausgefuehrteAufrufe).toBeDefined();
        expect(bild(fund)).toEqual(erwartet);
      }
    };
    const echte = [
      {
        datei: "services/app/src/routes/klara-besprechung-routes.ts",
        methode: "POST",
        aufruf:
          'app.post<{ Params: { id: string } }>(\n        `/api/me/klara/besprechungen/:id/${weg}`,\n        async (req, reply) => {\n          const u = await guards.requireUser(req, reply);\n          if (!u) return;\n          try {\n            return weg === "lesen"\n              ? await d.sicht(u.id, req.params.id)\n              : weg === "korrektur"\n                ? await d.korrektur(u.id, req.params.id, req.body)\n                : weg === "fristquelle"\n                  ? await d.fristquelle(u.id, req.params.id, req.body)\n                  : weg === "teilschritt"\n                    ? await d.teilschritt(u.id, req.params.id, req.body)\n                    : await d.uebernehmen(u.id, req.params.id, req.body);\n          } catch (e) {\n            if (e instanceof WissensFehler) {\n              reply.code(e.status).send({\n                error: e.status === 404 ? "NOT_FOUND" : "BESPRECHUNG",\n                message: e.message,\n              });\n              return;\n            }\n            sendError(reply, e);\n          }\n        },\n      )',
        pfade: [
          "/api/me/klara/besprechungen/:id/lesen",
          "/api/me/klara/besprechungen/:id/korrektur",
          "/api/me/klara/besprechungen/:id/uebernehmen",
          "/api/me/klara/besprechungen/:id/fristquelle",
          "/api/me/klara/besprechungen/:id/teilschritt",
        ],
      },
      {
        datei: "services/app/src/routes/klara-gespraech-routes.ts",
        methode: "POST",
        aufruf:
          'app.post<{ Params: { id: string; auftragId: string }; Body: { auftragFassung?: unknown } }>(\n        `/api/me/klara/gespraeche/:id/auftraege/:auftragId/${weg}`,\n        async (request, reply) => {\n          const user = await guards.requireUser(request, reply);\n          if (!user) return;\n          try {\n            const auftrag = await dienst.unterbrecheAuftrag(\n              user.id,\n              request.params.id,\n              request.params.auftragId,\n              weg === "fortsetzen",\n              request.body?.auftragFassung,\n            );\n            await audit.record({\n              actor: user.id,\n              action: `klara.auftrag.${weg}`,\n              target: `klara-auftrag:${auftrag.id}`,\n            });\n            reply.code(200).send({ auftrag: auftragMitVerlauf(auftrag) });\n          } catch (fehler) {\n            antworteMitFehler(reply, fehler);\n          }\n        },\n      )',
        pfade: [
          "/api/me/klara/gespraeche/:id/auftraege/:auftragId/unterbrechen",
          "/api/me/klara/gespraeche/:id/auftraege/:auftragId/fortsetzen",
        ],
      },
      {
        datei: "services/app/src/routes/klara-wissen-routes.ts",
        methode: "POST",
        aufruf:
          'app.post<{\n        Params: { id: string };\n        Body: { fassung?: unknown; ziel?: unknown; modus?: unknown };\n      }>(`/api/me/klara/notizen/:id/wissen/${weg}`, async (req, reply) => {\n        const u = await guards.requirePermission("ko.create", req, reply);\n        if (!u) return;\n        try {\n          const x = req.body ?? {};\n          if (weg !== "pruefen" && x.modus === "regelvorschlag")\n            return await dienst.regelvorschlag(u, req.params.id, x, weg === "uebernehmen");\n          if (weg === "vorschau")\n            return await dienst.vorschau(u, req.params.id, x.fassung, wissensZiel(x.ziel));\n          if (weg === "pruefen") {\n            const sprache = req.headers["accept-language"]\n              ?.split(/[-,;]/, 1)[0]\n              ?.trim()\n              .toLowerCase();\n            return await dienst.pruefe(\n              u,\n              req.params.id,\n              sprache === "en" || sprache === "nl" ? sprache : "de",\n              x.fassung,\n            );\n          }\n          return await dienst.uebernehmen(u, req.params.id, x);\n        } catch (e) {\n          fehler(reply, e);\n        }\n      })',
        pfade: [
          "/api/me/klara/notizen/:id/wissen/vorschau",
          "/api/me/klara/notizen/:id/wissen/pruefen",
          "/api/me/klara/notizen/:id/wissen/uebernehmen",
        ],
      },
      {
        datei: "services/app/src/web-static.ts",
        methode: "GET",
        aufruf:
          'app.get(pfad, async (_request, reply) => {\n      let roh: string;\n      try {\n        roh = await readFile(join(dist, "word-addin", datei), "utf8");\n      } catch {\n        // LAUT scheitern, nie still als SPA-HTML: ein fehlendes Add-in im Build ist ein Defekt,\n        // kein Navigationspfad (dieselbe Entscheidung wie bei den Assets unten).\n        reply.code(404).type("text/plain").send("Not Found");\n        return;\n      }\n      const koerper = stempleFassung(roh, version);\n      reply\n        .header("Cache-Control", "no-cache")\n        .header(KLARA_FASSUNG_KOPF, version)\n        // Der Validator über den GESENDETEN Körper — s. Kopfkommentar.\n        .header("ETag", `"${createHash("sha256").update(koerper).digest("hex").slice(0, 32)}"`)\n        .type("text/html; charset=utf-8")\n        .send(koerper);\n    })',
        pfade: [
          "/word-addin/taskpane.html",
          "/word-addin/anmeldung.html",
          "/word-addin/quellrueckkehr.html",
          "/word-addin/begleitung.html",
        ],
      },
      {
        datei: "services/app/src/wiederanlauf.ts",
        methode: "POST",
        aufruf:
          'app.post<{ Body: Record<string, unknown> | null }>(\n    `${WIEDERANLAUF_PFAD}/freigabe`,\n    async (request, reply) => {\n      const user = await guards.requirePermission("users.manage", request, reply);\n      if (!user) {\n        return;\n      }\n      const body = request.body && typeof request.body === "object" ? request.body : {};\n      const fehlend = FREIGABE_BESTAETIGUNGEN.filter((b) => body[b] !== true);\n      if (fehlend.length > 0) {\n        reply.code(400).send({\n          error: "BESTAETIGUNG_FEHLT",\n          message:\n            "Die Freigabe braucht alle vier Bestätigungen: Integrität geprüft, Rechteentzüge und Löschmarkierungen nachgeführt, Außenaktionen geprüft.",\n          fehlend,\n        });\n        return;\n      }\n      // Ohne Sicherungsstand gibt es keine Grenze, gegen die „nachgeführt" bestätigt werden könnte.\n      if (!sicherungsstand) {\n        reply.code(409).send({\n          error: "SICHERUNGSSTAND_UNBEKANNT",\n          message: `Der Sicherungsstand ist unbekannt — die Nachführung hat keine Grenze. Mit ${SICHERUNGSSTAND_ENV}=<Sicherungsname oder UTC-Zeit> neu starten.`,\n        });\n        return;\n      }\n      const bericht = await deps.audit.verifyReport();\n      const integritaet = {\n        eintraege: bericht.count,\n        linkageBreaks: bericht.linkageBreaks,\n        unresolvedDeviations: bericht.unresolvedDeviations,\n        uncheckedDeviations: bericht.uncheckedDeviations,\n      };\n      if (\n        bericht.linkageBreaks !== 0 ||\n        bericht.unresolvedDeviations !== 0 ||\n        bericht.uncheckedDeviations !== 0\n      ) {\n        reply.code(409).send({\n          error: "INTEGRITAET",\n          message:\n            "Die Auditkette trägt nicht (Kettenbruch oder unerklärte/ungeprüfte Abweichung) — keine Freigabe.",\n          integritaet,\n        });\n        return;\n      }\n      await deps.audit.recordOnce(`${AKTION_WIEDERANLAUF_FREIGEGEBEN}:${kennung}`, {\n        actor: user.id,\n        action: AKTION_WIEDERANLAUF_FREIGEGEBEN,\n        target: "wiederanlauf",\n        payload: {\n          kennung,\n          bestaetigt: [...FREIGABE_BESTAETIGUNGEN],\n          integritaet,\n          nachfuehrungsgrenze: sicherungsstand,\n        },\n      });\n      freigegeben = true;\n      reply.code(200).send(await auskunft());\n    },\n  )',
        pfade: ["/api/admin/wiederanlauf/freigabe"],
      },
    ] as const;
    let anzahl = 0;
    for (const fall of echte) {
      const original = LIES_AUS_DEM_BAUM(fall.datei);
      for (const text of [
        original,
        `// Zwei zusätzliche Zeilen vor der Registrierung.\n\n${original}`,
      ]) {
        pruefe(fall.datei, text, fall.methode, fall.aufruf, fall.pfade);
      }
      anzahl += fall.pfade.length;
    }
    expect(echte).toHaveLength(5);
    expect(anzahl).toBe(15);
    const handler =
      'async (req, reply) => { const user = await guards.requirePermission("ko.read", req, reply); if (!user) return; if (!darfSehen(user, ko)) return; return reply.send(ko); }';
    const tupelAufruf = `tor.get(pfad, ${handler})`;
    const tupel = `function montiere(tor: FastifyInstance) {\nfor (const [pfad, fremd] of [["/fremd/eins", dynamisch], ["/fremd/zwei", anders], ["/fremd/eins", dritt]] as const) {\n${tupelAufruf};\n}\n}`;
    pruefe("tupel.ts", tupel, "GET", tupelAufruf, ["/fremd/eins", "/fremd/zwei", "/fremd/eins"], 3);
    const skalarPfad = "`/anders/${teil}/spur`";
    const skalarAufruf = `api.post(${skalarPfad}, ${handler})`;
    const skalar = `function montiere(api: FastifyInstance) {\nfor (const teil of ["rot", "blau"] as const) {\n${skalarAufruf};\n}\n}`;
    pruefe("skalar.ts", skalar, "POST", skalarAufruf, ["/anders/rot/spur", "/anders/blau/spur"], 3);
    const festeVorlage = "`${WURZEL}/fertig`";
    const festAufruf = `api.patch(${festeVorlage}, ${handler})`;
    const fest = `const WURZEL = "/prima";\nfunction montiere(api: FastifyInstance) {\n${festAufruf};\n}`;
    pruefe("fest.ts", fest, "PATCH", festAufruf, ["/prima/fertig"], 3);
    for (const text of [
      `function montiere(api: FastifyInstance) { for (const teil of unbekannt) { ${skalarAufruf}; } }`,
      `function montiere(api: FastifyInstance) { for (const teil of ["rot", dynamisch]) { ${skalarAufruf}; } }`,
      `const teil = "/koeder"; function montiere(api: FastifyInstance) { for (const teil of ["rot"]) { ${skalarAufruf}; } }`,
      `function montiere(tor: FastifyInstance) { for (const [pfad] of [["/gut"], [dynamisch]]) { ${tupelAufruf}; } }`,
      `let WURZEL = "/beweglich"; function montiere(api: FastifyInstance) { ${festAufruf}; }`,
      `const WURZEL = "/koeder"; function montiere(api: FastifyInstance, WURZEL: string) { ${festAufruf}; }`,
      `function montiere(api: FastifyInstance) { class Andere { static { for (const teil of ["rot"]) { ${skalarAufruf}; } } } }`,
    ]) {
      const teil = erhebeDatei("unklar.ts", text);
      expect(teil.funde).toEqual([]);
      expect(teil.unlesbar.length).toBeGreaterThan(0);
    }
    const doppeltPfad = "`${Z}/y`";
    const doppeltAufruf = `app.get(${doppeltPfad}, ${handler})`;
    const doppelt = `const Z = "/x"; function montiere(app: FastifyInstance) { ${doppeltAufruf}; ${doppeltAufruf}; }`;
    const mehrdeutig = erhebeDatei("mehrdeutig.ts", doppelt);
    expect(mehrdeutig.funde).toEqual([]);
    expect(mehrdeutig.unlesbar).toHaveLength(2);
    const unbekanntPfad = "`${UNBEKANNT}/y`";
    const unbekanntAufruf = `app.get(${unbekanntPfad}, ${handler})`;
    const gleicheZeile = `const Z = "/x"; function montiere(app: FastifyInstance) { ${doppeltAufruf}; ${unbekanntAufruf}; }`;
    const getrennt = erhebeDatei("gleiche-zeile.ts", gleicheZeile);
    expect(getrennt.funde.map((f) => f.schluessel)).toEqual(["GET /x/y"]);
    expect(getrennt.funde[0]?.aufrufText).toBe(doppeltAufruf);
    expect(getrennt.unlesbar).toHaveLength(1);
    const fremderAufruf = `sammlung.get(pfad, ${handler})`;
    const fremd = `function montiere(tor: FastifyInstance) { for (const [pfad] of [["/nicht"]] as const) { ${fremderAufruf}; } }`;
    expect(erhebeDatei("fremd.ts", fremd).funde).toEqual([]);
    const legacyAufruf = `sammlung.get("/legacy", ${handler})`;
    pruefe("legacy.ts", `${legacyAufruf};`, "GET", legacyAufruf, ["/legacy"], 1);
  });
});

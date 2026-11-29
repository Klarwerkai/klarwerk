// ================================================================================================
// JOB 3014 · LIEFERUNG 5 — WER BRICHT MIT, WENN JEMAND SCHNEIDET.
// ================================================================================================
//
// Die bestehenden Tests lesen `taskpane.html` nicht als Datei ab, sondern greifen HINEIN: sie
// schneiden Code entlang der `KW-…`-Marken heraus und führen ihn aus, sie suchen Textstellen im
// Quelltext, sie bauen den Rumpf ins jsdom-DOM. Jede dieser Griffe hängt an der EINEN Datei. Wer
// P11 baut, bricht sie — und bis heute wusste niemand, wie viele es sind und woran genau sie hängen.
//
// Dieser Fall leitet die Menge AUS DEM BAUM ab und hält sie gegen ein gepinntes Verzeichnis:
// Datei → welcher Griff (Pfadliteral / Marken / Panel-Fixture / Zerlegungswerkzeug). Wer die
// Zerlegung ändert, bekommt hier die Mitfahrerliste; wer eine neue Testdatei mit einem solchen
// Griff anlegt, bekommt hier die Nachführpflicht — dieselbe Bauform wie das
// Klara-Regressionsinventar (`tests/app/klara-regressionsinventar.test.ts`, K2).
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { describe, expect, it } from "vitest";
import { REPO_WURZEL } from "../support/repoPfad";
import { TASKPANE_RELATIV, tabelle } from "./zerlegung";

/** Die Flächen, in denen Tests und ihre Helfer wohnen. */
const FLAECHEN = ["tests", "services", "apps"];

/** Diese Datei selbst: sie nennt alle Suchbegriffe als Daten und würde sich sonst einsammeln. */
const SELBST = join("tests", "klara-zerlegung", "schnitt-pins.test.ts");

type Griff =
  | "pfad"
  | "zusammengesetzt"
  | "rueckweg"
  | "marken"
  | "fixture"
  | "werkzeug"
  | "panelquelle";

/**
 * Die Griffe, mit denen eine Datei am ausgelieferten Fenster hängt — seit JOB 3667 R8 sind das
 * zwei Dateien (`taskpane.html` und `rueckweg.js`), und der Griff `rueckweg` ist der Beleg dafür.
 *
 * `positiv`/`gegenprobe` sind die Kalibrierung: ohne die Positivdatei kann der Griff nicht greifen,
 * und ohne die Gegenprobe wäre „greift" auch dann wahr, wenn er ALLES fände.
 */
const GRIFFE: Array<{
  kennung: Griff;
  muster: RegExp;
  zweck: string;
  positiv: string;
  gegenprobe: string;
}> = [
  {
    kennung: "pfad",
    muster: /word-addin\/taskpane\.html/,
    zweck:
      "Die Datei wird über ihr Pfadliteral genannt — der direkteste Griff. Bewusst textbreit: " +
      "ein Treffer, der die Datei nur im Kommentar nennt, ist ein billiger Fehlalarm; eine " +
      "übersehene Datei ist teuer.",
    positiv: join("tests", "app", "w1-klara-lifecycle-taskpane.test.tsx"),
    gegenprobe: join("tests", "app", "contrast-tokens-d5.test.ts"),
  },
  {
    // BEN, Korrekturpflicht 3: Runde 1 hat NUR nach dem Literal gesucht und damit jede Datei
    // übersehen, die den Pfad aus Segmenten zusammensetzt — `join(WURZEL, "apps", "web", "public",
    // "word-addin", "taskpane.html")`. Genau so lesen `k1-word-addin-origin-panel.test.ts` und
    // `legal/mega61-ki-satz.test.ts` die Datei; beide fehlten im Verzeichnis. Der Griff sucht
    // deshalb nach den zwei benachbarten Segmenten, nicht nach dem ganzen Ausdruck: `join`,
    // `resolve` und `new URL` schreiben die Klammern verschieden, die Segmentfolge bleibt gleich.
    kennung: "zusammengesetzt",
    muster: /"word-addin"\s*,\s*"taskpane\.html"/,
    zweck: 'Der Pfad wird aus Segmenten gebaut (…, "word-addin", "taskpane.html").',
    positiv: join("tests", "legal", "mega61-ki-satz.test.ts"),
    gegenprobe: join("tests", "app", "w1-klara-lifecycle-taskpane.test.tsx"),
  },
  {
    // JOB 3667 R8 (14.09.2026): DER ERSTE SCHNITT IST GEMACHT — der Abschnitt KW-RUECKWEG wohnt in
    // `apps/web/public/word-addin/rueckweg.js`, und `taskpane.html` lädt sie. Damit gibt es eine
    // ZWEITE Datei, an der Prüfstände hängen, und ohne diesen Griff wäre die Mitfahrerliste ab
    // sofort unvollständig: `accountregel-spiegel.test.ts` etwa liest ihre Liste dort und tauchte
    // sonst als „gepinnt, aber im Baum nicht mehr gefunden" auf — der Schnitt hätte die Bewachung
    // verkleinert statt mitgenommen. Textbreit wie `pfad`, aus demselben Grund.
    kennung: "rueckweg",
    muster: /word-addin\/rueckweg\.js|"word-addin"\s*,\s*"rueckweg\.js"|RUECKWEG_RELATIV/,
    zweck: "Die zweite ausgelieferte Datei des Fensters (Abschnitt KW-RUECKWEG) wird angefasst.",
    positiv: join("tests", "word-rueckweg", "accountregel-spiegel.test.ts"),
    // NICHT `w1-klara-lifecycle-taskpane.test.tsx` — die Gegenprobe der fuenf anderen Griffe. Sie
    // baut das Fenster aus der Quelle nach und musste in dieser Runde SELBST die zweite Datei
    // mitladen; sie greift also echt zu und waere hier eine Gegenprobe, die den Griff faelschlich
    // „zu weit" nennt. Genommen ist die Datei, die schon der Griff `pfad` als Gegenprobe fuehrt:
    // sie fasst das Fenster ueberhaupt nicht an, weder ueber die eine noch ueber die andere Datei.
    gegenprobe: join("tests", "app", "contrast-tokens-d5.test.ts"),
  },
  {
    kennung: "marken",
    muster: /KW-[A-Z0-9-]+-(?:START|END)/,
    zweck: "Code wird entlang der KW-Marken herausgeschnitten und ausgeführt.",
    positiv: join("tests", "app", "word-addin-taskpane-version-contract.test.ts"),
    gegenprobe: join("tests", "app", "w1-klara-lifecycle-taskpane.test.tsx"),
  },
  {
    kennung: "fixture",
    // Bewusst die IMPORT-Form: die blosse Erwähnung des Fixturenamens in einem Kommentar ist kein
    // Griff an die Datei, und ein Verzeichnis, das sie mitzählt, listet Mitfahrer, die keine sind.
    muster: /from "[^"]*klara-panel-fixture"/,
    zweck: "Der Zugriff läuft über `createKlaraPanel` — mittelbar, aber genauso abhängig.",
    positiv: join("tests", "design", "zielbild-wissen-erfassen-einmal.test.ts"),
    gegenprobe: join("tests", "app", "w1-klara-lifecycle-taskpane.test.tsx"),
  },
  {
    kennung: "werkzeug",
    muster: /from "\.\/zerlegung"/,
    zweck: "Die Messgeräte dieses Auftrags selbst.",
    positiv: join("tests", "klara-zerlegung", "probeschnitt.test.ts"),
    gegenprobe: join("tests", "app", "w1-klara-lifecycle-taskpane.test.tsx"),
  },
  {
    // AUFNAHME 20260922 · R-1611 (der echte Schnitt): das Fenster liegt in DREI Dateien, und wer es
    // als EIN Dokument liest, liest es über `tests/support/panelquelle.ts`. Ohne diesen Griff fiele
    // genau die Abhängigkeit aus dem Verzeichnis, an der seit dem Schnitt fast alle Mitfahrer hängen.
    kennung: "panelquelle",
    muster: /from "[^"]*support\/panelquelle"/,
    zweck: "Das Fenster wird über `panelQuelle*` als EIN Dokument aus den drei Dateien gelesen.",
    positiv: join("tests", "app", "klara-panel-fixture.ts"),
    gegenprobe: join("tests", "app", "contrast-tokens-d5.test.ts"),
  },
];

// ------------------------------------------------------------------------------------------------
// DAS GEPINNTE VERZEICHNIS — die Mitfahrer, gemessen am 03.09.2026 auf Basisstand 1d6a899.
// Wächst oder schrumpft die Menge, meldet A2 die Differenz im Klartext. Das ist die
// Nachführpflicht, kein Defekt: wer einen neuen Griff an `taskpane.html` anlegt, gehört hierher.
// ------------------------------------------------------------------------------------------------
const MITFAHRER: Readonly<Record<string, string>> = {
  // D5 (KI aus): der Prüfplatz baut die Fläche neu und hasht das Bündel; er nimmt den Bau-Stempel
  // in `word-addin/taskpane.html` aus dem Hash heraus und nennt dafür den Pfad — liest die Datei
  // aber nicht als Fenster. Griff `pfad`, der bewusst textbreite (s. dessen `zweck`).
  "tests/d5-gesamtweg/platz.ts": "pfad",
  // JOB 3438 (BILDVERKLEINERUNG-SICHTBAR): die Bildbilanz des Dokument-Wegs. Der gemountete Fall
  // hängt an `createKlaraPanel` und nennt den ausgelieferten Pfad im Kopf; die Wörterbuchprobe
  // liest die Datei direkt. A2 hat beide gemeldet, das Verzeichnis nimmt sie nicht still auf.
  "tests/addin-bildbilanz/bildbilanz-im-panel.test.ts": "pfad,fixture",
  "tests/addin-bildbilanz/bildbilanz-woerterbuch.test.ts": "pfad,panelquelle",
  // JOB 3281 (WORD-VERGLEICH): der Vertragsblock liest die ausgelieferte Datei und schneidet sie
  // entlang der Marke KW-WORDVERGLEICH; die drei ausführenden Prüfungen und ihre Bühne hängen an
  // `createKlaraPanel`. A2 hat alle fünf gemeldet, das Verzeichnis nimmt sie nicht still auf.
  "tests/app/word-addin-wortvergleich.test.ts": "pfad,zusammengesetzt,marken,panelquelle",
  "tests/word-vergleich/absatzvergleich-mounted.test.ts": "fixture",
  // R-1611: der Quelltext-Wächter (JOB 3892) liest das Fenster seit dem Schnitt über
  // `panelQuelleAus(TASKPANE_PATH)` — der Pfad kommt weiter aus der Fixture.
  "tests/word-vergleich/merkliste-und-ruecknahme.test.ts": "fixture,panelquelle",
  "tests/word-vergleich/vorkommen-und-fremdfarben.test.ts": "fixture",
  // Runde 3: zwei Laeufe, die sich ueberholen, und der verzoegerte Schreib-`sync`. Haengt wie die
  // drei darueber an `createKlaraPanel` (`fixture`) und nennt zusaetzlich den ausgelieferten Pfad
  // im Kopfkommentar, weil der Befund dort verortet ist (`pfad`) — GEMESSEN, nicht gesetzt: mit
  // „fixture" allein meldete A2 `der Griff hat sich geaendert`.
  "tests/word-vergleich/zwei-laeufe-und-spaete-antworten.test.ts": "pfad,fixture",
  "tests/word-vergleich/word-buehne.ts": "pfad,fixture",
  // R-0336/R-0708 („Markierung prüfen", Zustimmung zum noch nicht validierten Bestand): hängt wie
  // die Fälle darüber an `createKlaraPanel` (`fixture`) und nennt den ausgelieferten Pfad nicht.
  "tests/word-vergleich/behauptung-und-zustimmung.test.ts": "fixture",
  // N11b: Versandmessung liest das Word-Fenster und führt den W6-Block entlang seiner Marke aus.
  "tests/n11b-zustimmung-macht-intern/einstiege.test.ts": "pfad,marken,panelquelle",
  "tests/app/csp-upgrade-insecure-requests.test.ts": "pfad",
  "tests/app/g24-ki-kennzeichnung-laufzeitpruefung.test.ts": "pfad,marken,panelquelle",
  // JOB 3667 R8: laedt die GANZE Seite in ein jsdom mit `runScripts` und ersetzt den Verweis auf
  // `rueckweg.js` durch dessen Inhalt — ohne das bliebe das zweite Skript stumm.
  "tests/app/job2551-bildverlust-satz-mounted.test.ts": "pfad,rueckweg,panelquelle",
  "tests/app/job2613-word-bilder-budget.test.ts": "pfad,panelquelle",
  "tests/app/job2621-panel-wahrheiten.test.ts": "pfad,fixture,panelquelle",
  "tests/app/job2703-ask-trefferliste-und-panel.test.tsx": "fixture",
  "tests/app/job2703-d3-addin-paritaet.test.ts": "pfad,fixture,panelquelle",
  "tests/app/job2923-station1-beweislauf.test.tsx": "fixture",
  // BEN, Korrekturpflicht 3: In Runde 1 fehlte diese Datei. Sie liest `taskpane.html` direkt, baut
  // den Pfad aber aus Segmenten — der Griff `pfad` sah sie deshalb nicht.
  "tests/app/k1-word-addin-origin-panel.test.ts": "zusammengesetzt,panelquelle",
  "tests/app/ka2-vertrag-bestandsblick.test.ts": "pfad,fixture,panelquelle",
  "tests/app/ka3-fokusverhalten.test.tsx": "pfad,marken,fixture,panelquelle",
  // AUFNAHME 20260922 · GESAMT-BESTANDSBLICK: der Wirkungsnachweis, dass der Bestandsblick mit dem
  // aktuellen Dokument fragt. Er laedt das GANZE Fenster (rueckweg.js und das ueber `panelQuelleAus`
  // zusammengefuegte Dokument) und nennt Taskpane und Rueckweg ueber ihr Pfadliteral — Griffe
  // `pfad`, `rueckweg` und `panelquelle`, keine Marken, keine Fixture. A2b haelt den Eintrag fest.
  "tests/app/ka3-bestandsblick-aktueller-stand.test.tsx": "pfad,fixture,panelquelle",
  // Integration mit `main` (Nacharbeit 13): zwei Dateien aus `main` (Verwaltungsbereiche 8d9ff6b2 /
  // Suchraum 22d6b201), die das Pfadliteral von `taskpane.html` tragen. `aufrufer-waechter` nennt
  // es in einer Begründung, `bedarfsabgleich` liest die Datei. GEMESSEN, NICHT GESETZT: A2 meldete
  // genau diese zwei Pfade als `neu im Baum, aber nicht gepinnt`; Griff `pfad`, kein anderes Muster.
  "tests/k3-bedarfsabgleich/bedarfsabgleich.test.ts": "pfad",
  "tests/app/klara-ai-header.test.ts": "pfad,marken,panelquelle",
  "tests/app/klara-ai-session-consent.test.ts": "pfad,marken,panelquelle",
  // Der wichtigste Mitfahrer überhaupt: die Fixture selbst schneidet Rumpf und Skript aus der
  // Datei (`splitTaskpane`). Bricht sie, brechen alle acht Dateien mit dem Griff `fixture` mit.
  // R-1611: und seit dem Drei-Datei-Schnitt liest sie das Fenster über `panelQuelleAus`.
  "tests/app/klara-panel-fixture.ts": "pfad,rueckweg,panelquelle",
  // JOB 3062 · H3: nennt den Pfad in einem KOMMENTAR — beide Dateien grenzen ihre eigene Fläche
  // gegen das Aufgabenfenster ab, keine liest es. Genau der „billige Fehlalarm", den der Griff
  // `pfad` bewusst in Kauf nimmt (siehe seinen `zweck`): lieber hier gepinnt als übersehen.
  "tests/app/klara-regressionsinventar.test.ts": "pfad",
  "tests/app/klara-session-consent-ui.test.ts": "pfad,marken,panelquelle",
  "tests/app/mega34-word-einstufung.test.ts": "pfad,panelquelle",
  // JOB 3667 R8: die drei Word-Ausgabewege starten das Fenster aus der Quelle und fuehren seither
  // BEIDE Skripte aus — sonst fehlt `rwZeichnen` und der erste `renderCapture` bricht ab.
  "tests/app/mega35-word-ausgabe-entsteht-beim-ausgeben.test.tsx": "pfad,fixture,panelquelle",
  "tests/app/mega36-word-ausgaenge.test.tsx": "pfad,fixture,panelquelle",
  "tests/app/mega38-word-ziehweg.test.tsx": "pfad,fixture,panelquelle",
  "tests/app/mega43-klara-werkbank-palette.test.ts": "pfad,panelquelle",
  "tests/app/mega45-word-textrueckfall.test.ts": "pfad,panelquelle",
  "tests/app/mega52-vertrauenswert-sammler.test.ts": "pfad,zusammengesetzt,panelquelle",
  "tests/app/mega69-klara-auslieferung.test.ts": "pfad,zusammengesetzt",
  "tests/app/mega69-klara-merkmale.test.ts": "pfad,zusammengesetzt,rueckweg,marken,panelquelle",
  // Der Inhalts-Pin des Aufgabenfensters — er wird bei JEDER Änderung an der Datei rot und muss
  // vom Ändernden nachgeführt werden. Ein Schnitt trifft ihn als Ersten.
  // R-1611: seit dem Drei-Datei-Schnitt hasht er das zusammengefügte Fenster — der Pin blieb stehen.
  "tests/app/mega69-klara-waechter.test.ts": "pfad,zusammengesetzt,rueckweg,marken,panelquelle",
  // Legt ein Temp-`dist` mit `word-addin/taskpane.html` an. Nach einem Schnitt müsste es die
  // Geschwisterdateien mitschreiben, sonst prüft es eine Seite, die es so nicht mehr gibt.
  "tests/app/mega71-onsend-synchron.test.ts": "zusammengesetzt",
  "tests/app/mega74-klara-bilder.test.ts": "pfad,marken,panelquelle",
  "tests/app/mega75-klara-ki-status.test.ts": "pfad,marken,panelquelle",
  "tests/app/mega77-klara-wortlaut-und-frist.test.ts": "pfad,marken,panelquelle",
  "tests/app/mega79-klara-antwort-ohne-modell.test.ts": "pfad,marken,panelquelle",
  "tests/app/mega81-ki-kennzeichnung-am-verhalten.test.ts": "pfad,marken,panelquelle",
  "tests/app/pro375-terminologie-vertrag.test.ts": "pfad,panelquelle",
  // JOB 3667 R8: sie ist die Gegenprobe der fuenf uebrigen Griffe UND seit dieser Runde selbst ein
  // Mitfahrer des Schnitts — sie laedt das ganze Fenster aus der Quelle und braucht beide Skripte.
  // Deshalb hat der Griff `rueckweg` eine andere Gegenprobe (`contrast-tokens-d5.test.ts`).
  "tests/app/w1-klara-lifecycle-taskpane.test.tsx": "pfad,rueckweg,panelquelle",
  "tests/app/w1-klara-vertrauenskopf.test.ts": "pfad,marken,panelquelle",
  "tests/app/w6-dublettenweg-checktext.test.ts": "pfad,marken,panelquelle",
  "tests/app/word-addin-ask.test.ts": "pfad,marken,fixture,panelquelle",
  // Word-Host-Gesamtweg (Nacharbeit 6/7, Realhostbeleg 06.10.2026): die Gegenproben zum
  // Auswahlzugriff (W1–W9) fahren das ganze Fenster über `createKlaraPanel`. In Nacharbeit 6 standen
  // sie in `word-addin-ask.test.ts` (dort GEMESSEN grün, Kandidat 26e86268); umgezogen, weil jene
  // Datei einen fremden, unveränderten Quelltext-Pin rot trägt. Griff abgelesen, nicht gemessen.
  "tests/app/word-addin-auswahlzugriff.test.ts": "fixture",
  "tests/app/word-addin-csp.test.ts": "pfad,panelquelle",
  "tests/app/word-addin-taskpane-cache.test.ts": "pfad",
  "tests/app/word-addin-taskpane-version-contract.test.ts": "zusammengesetzt,marken,panelquelle",
  "tests/app/word-auswahl-originalbeleg.test.ts": "fixture",
  "tests/office-web-anmeldung/sitzungsablauf-im-seitenfenster.test.tsx": "fixture",
  "tests/klara-kontext/frage-zur-word-markierung.test.ts": "pfad,marken,panelquelle",
  "tests/klara-office/begleiter-adapter.test.tsx": "pfad",
  "tests/security/route-guard-tupelschleife.test.ts": "pfad",
  "tests/app/word-addin.test.ts": "pfad,marken,fixture,panelquelle",
  // JOB 3004 (Nachzug): der Chromium-Vergleich der Antwortkarte gegen das Zielbild „Main“ liest
  // die AUSGELIEFERTE Datei aus `apps/web/dist/word-addin/taskpane.html` (Pfadliteral) und laedt
  // sie in Chromium — nach einem Schnitt muesste dist die Geschwisterdateien mitfuehren, sonst
  // misst er eine Seite, die es so nicht mehr gibt. Griff `pfad`.
  // JOB 3010 (Nachzug, 03.09.2026): die Messung der Lückenfläche „KeinWissen" am LAUFENDEN Panel.
  // Sie fährt das ausgelieferte Inline-Skript über `createKlaraPanel` (Import der Fixture) an die
  // echte App und bringt es über `/api/ask` in den Lückenzustand — Griff `fixture`, kein
  // Pfadliteral, keine Marken. Nach einem Schnitt hängt sie an der Fixture: bricht `splitTaskpane`,
  // bricht ihre Basismessung mit. A2 hat die Datei gemeldet (`+ "tests/design/zielbild-keinwissen-
  // messung.test.ts"`), das Verzeichnis hat sie nicht still aufgenommen.
  // JOB 3030 R5 (04.09.2026): DIESE ZEILE STAND KURZZEITIG ZWEIMAL. JOB 3030 D4 wurde auf `5409a62`
  // gebaut und auf `9e1e573` eingebaut; dazwischen hatte JOB 3010 denselben Eintrag hier ergänzt.
  // Beide Fassungen überlebten den Einbau, und `An object literal cannot have multiple properties
  // with the same name` (TS1117) hielt `tools/build` rot. Es bleibt genau EIN Eintrag, dieser.
  "tests/design/zielbild-keinwissen-messung.test.ts": "fixture",
  // JOB 3093 M3 (06.09.2026): „Haben wir das schon?" am ausgelieferten Aufgabenfenster. Die Datei
  // faehrt das Inline-Skript ueber `createKlaraPanel` (Import der Fixture) mit gefaktem
  // `/api/check-text` und Word-Markierung — Griff `fixture`, kein Pfadliteral, keine Marken. Nach
  // einem Schnitt haengt sie an der Fixture. A2 hat die Datei gemeldet (`+ "tests/n1-bestand-im-
  // panel/bestand-im-panel-mounted.test.ts"`), das Verzeichnis hat sie nicht still aufgenommen.
  "tests/n1-bestand-im-panel/bestand-im-panel-mounted.test.ts": "fixture",
  // AUFNAHME 20260922 · P-M3b (Prüfstand-Wortlaut): misst das Wort am Treffer im Web UND im
  // ausgelieferten Aufgabenfenster gegen dieselbe Tabelle. Die Word-Hälfte fährt über
  // `createKlaraPanel` — Griff `fixture`, kein Pfadliteral, keine Marken. A2 hat die Datei im
  // Server-Gesamtcheck gemeldet (`neu im Baum, aber nicht gepinnt`), das Verzeichnis nimmt sie
  // nicht still auf.
  "tests/erfassungs-konfliktpruefung/pruefstand-wortlaut.test.tsx": "fixture",
  // JOB 3243 M3c-UI (08.09.2026): der Quellenfund am ausgelieferten Aufgabenfenster. Dieselbe
  // Technik wie die Zeile darueber (`createKlaraPanel` mit gefaktem `/api/check-text`) — Griff
  // `fixture`; dazu nennt ihr Kopfkommentar `apps/web/public/word-addin/taskpane.html` als das
  // Gemessene, was der Griff `pfad` bewusst textbreit mitnimmt. A2 hat die Datei gemeldet
  // (`+ "tests/m3-dokumentweg-panel/quellenfund-im-panel.test.tsx"`), das Verzeichnis hat sie
  // nicht still aufgenommen.
  "tests/m3-dokumentweg-panel/quellenfund-im-panel.test.tsx": "pfad,fixture",
  // JOB 3243 RUNDE 2: der W6-Anschluss am ECHTEN Router. Die Datei nennt `taskpane.html` ueber sein
  // Pfadliteral (Griff `pfad`) und schneidet `w6DublettenAusCheckText` an der Schnittmarke
  // KW-KLARA-W6-CHECKTEXT-END heraus (Griff `marken`) — beides echte Griffe, keine Fixture: sie
  // baut kein Panel, sondern reicht den abgesetzten Rumpf an `buildApp(buildServices())` weiter.
  // A2 hat sie gemeldet (erst als `neu`, dann mit `+ marken`), das Verzeichnis hat sie nicht still
  // aufgenommen.
  "tests/m3-dokumentweg-panel/w6-anschluss-echte-route.test.ts": "pfad,marken,panelquelle",
  // JOB 3062 · H3: die Chromium-Messung des WEB-Blattes `/erfassen`. Sie nennt das Aufgabenfenster
  // nur, um sich davon ABZUGRENZEN (die beiden `zielbild-wissen-erfassen*`-Prüfungen messen
  // taskpane.html, nicht die Web-Seite) — Kommentartreffer des Griffs `pfad`, kein echter Mitfahrer.
  "tests/design/zielbild-h3-erfassen.test.ts": "pfad",
  // JOB 3046 D2: der Chromium-Vergleich der Lueckenflaeche laedt die Datei ueber ihr Pfadliteral in
  // einen echten Browser (Playwright-Route, dieselbe Strecke wie JOB 3016) — Griff `pfad`; die
  // Fixture importiert er nicht. A2 hat die Datei gemeldet.
  "tests/design/zielbild-keinwissen.test.ts": "pfad,rueckweg",
  // JOB 3056 K1 (04.09.2026): die Messgeraete der vier Chromium-Vergleiche gegen Pedis Mockups
  // (Ruhe, Antwort, Einstellungen, kein Erklaertext) und des Funktionsinventars. Die Werkbank
  // `k1-messung.ts` laedt die AUSGELIEFERTE Datei aus `apps/web/dist/word-addin/taskpane.html`
  // (Pfadliteral) in Chromium; die fuenf Tests selbst importieren nur die Werkbank und greifen
  // die Datei nicht direkt. ERSETZT (geloescht, nicht daneben belassen): zielbild-klara-main,
  // zielbild-schlankes-panel, zielbild-schlankespanel-messung, zielbild-pruefunglaeuft und
  // zielbild-pruefunglaeuft-messung — ihre Zielbilder vom 27.08. hat Pedi am 04.09. durch die
  // Mockups ersetzt, und die Ladekarte, die sie massen, gibt es nicht mehr (§9: Laden zeigt der
  // Sendeknopf). A2 hat die Werkbank gemeldet, das Verzeichnis hat sie nicht still aufgenommen.
  // Zwei der fuenf Tests nennen die ausgelieferte Datei zusaetzlich selbst im Kopfkommentar
  // (Inventarachse `taskpane` des Regressionsinventars) — Griff `pfad`, von A2 gemeldet.
  "tests/design/k1-funktionsinventar.test.ts": "pfad",
  "tests/design/k1-messung.ts": "pfad",
  // JOB 3056 Runde 4 (Codex Pflichten 1-3): die Vorrichtung `k1-panel-lauf.tsx` liest die Datei
  // ueber ihr Pfadliteral und faehrt das VOLLSTAENDIGE Aufgabenfenster in jsdom (Bauform mega36);
  // die drei Laufzeittests (Sitzungslagen, Abmelden verwirft, Fussnoten-Zuordnung) importieren
  // die Vorrichtung und nennen die Datei im Kopfkommentar — Griff `pfad`. A2 hat alle vier
  // gemeldet, das Verzeichnis hat sie nicht still aufgenommen.
  "tests/app/k1-panel-lauf.tsx": "pfad,fixture,panelquelle",
  // JOB 3092 S6: die belegte Antwort (Herkunft/Ungeprueft, ueber k1-panel-lauf; nennt den Pfad im
  // Kopf) und die Dublettenpruefung vor dem Einreichen (ueber die Panel-Fixture).
  "tests/s6-belegte-antwort/herkunft-an-der-antwort.test.tsx": "pfad",
  "tests/s6-belegte-antwort/check-text-vor-einreichen.test.ts": "fixture",
  "tests/app/k1-sitzungslagen.test.tsx": "pfad",
  "tests/app/k1-abmelden-verwirft-sitzung.test.tsx": "pfad",
  "tests/app/k1-fussnoten-zuordnung.test.tsx": "pfad",
  // JOB 3056 Runde 6: das Quellen-Rennen zweier Fragen, dieselbe Vorrichtung — Griff `pfad`.
  "tests/app/k1-quellen-rennen.test.tsx": "pfad",
  // JOB 3056 Runde 8: die abgelaufene Aufloesung, dieselbe Vorrichtung — Griff `pfad`.
  "tests/app/k1-abgelaufene-aufloesung.test.tsx": "pfad",
  // JOB 3056 Nachzug-Runde 1: der abgesendete Ask-Koerper (KA5-Faelle A/C/D), dieselbe Vorrichtung;
  // liest zusaetzlich den Deckel WORD_ADDIN_ASK_MAX_CHARS aus der Datei — Griff `pfad`.
  "tests/app/k1-ask-koerper-markierung.test.tsx": "pfad,panelquelle",
  // JOB 3091 M2 (06.09.2026): das Memo aus der Quelle am vollstaendigen Aufgabenfenster (Bauform
  // word-addin-ask.test.ts): laedt die Datei ueber den Pfad und liest die Memo-Schluessel aus
  // KA6_MEMO_TEXTE — Griff `pfad`. A2 hat sie gemeldet, das Verzeichnis hat sie nicht still aufgenommen.
  "tests/ka6-memo-panel/memo-panel-mounted.test.ts": "pfad,fixture,panelquelle",
  // JOB 3056 Runde 3: zwei der alten Namen leben als ABLOESUNGS-WAECHTER weiter — sie lesen die
  // Datei ueber Segmente (Griff `zusammengesetzt`) und pinnen, dass Fusszeile, „Neue Frage",
  // Leitsatz und Ladekarte nicht zurueckkommen; zugleich halten sie die Verweise des Werkzeugs
  // tools/design-vergleich/werte.ts (nicht Zielpfad) aufloesbar. A2 hat beide gemeldet.
  "tests/design/zielbild-klara-main.test.ts": "zusammengesetzt,panelquelle",
  "tests/design/zielbild-pruefunglaeuft.test.ts": "zusammengesetzt,panelquelle",
  "tests/design/zielbild-k1-kein-erklaertext.test.ts": "pfad",
  "tests/design/zielbild-wissen-erfassen-einmal.test.ts": "pfad,fixture",
  // JOB 3057 K2 (05.09.2026): `zielbild-wissen-erfassen.test.ts` (Wertevergleich gegen das Zielbild
  // vom 27.08.) ist GELOESCHT — Pedi hat jenes Zielbild durch Erfassen.dc.html ersetzt. An seine
  // Stelle treten die Messgeraete darunter: die gemeinsame Chromium-Buehne (Pfadliteral,
  // Playwright-Route wie JOB 3016/3017), die Wertemessung (nennt den Pfad) und das
  // Funktionsinventar (Panel-Fixture). Der Textmesser `zielbild-k2-kein-erklaertext.test.ts` haengt
  // NUR ueber die Buehne an der Datei (kein eigener Griff) und steht deshalb bewusst nicht hier.
  // A2 hat die Dateien gemeldet, das Verzeichnis hat sie nicht still aufgenommen.
  // R-1611: die Bühne liefert das Fenster als EIN Dokument aus (`panelQuelleAus`), weil ihre
  // Kalibrierungen es im Speicher verfälschen.
  "tests/design/k2-buehne.ts": "pfad,rueckweg,panelquelle",
  "tests/design/k2-funktionsinventar.test.ts": "fixture",
  "tests/design/zielbild-k2-erfassen.test.ts": "pfad",
  "tests/i18n/mega35-word-wortliste.test.ts": "pfad,panelquelle",
  // JOB 3033 D2 (03.09.2026): der Vertrag der KA4-Freischaltung. Sein Fall S4 liest
  // `taskpane.html` als Pfadliteral und haelt fest, dass dessen Satz „immer ohne KI-Modell" und
  // ein freigeschalteter externer Antwortweg nicht gleichzeitig bestehen koennen. Ein Schnitt
  // trifft ihn: wandert der Satz in eine Geschwisterdatei, liest S4 ins Leere. Griff `pfad`.
  "tests/ka4-freischaltung/ka4-einwilligung-wirkt.test.ts": "pfad,panelquelle",
  // JOB 3079 RUNDE 2 (05.09.2026): die Ende-zu-Ende-Gegenprobe der Freischaltung. Sie ist ein
  // Mitfahrer mit ZWEI Griffen, und beide sind wesentlich: sie liest `taskpane.html` als
  // Pfadliteral (`pfad`) UND schneidet vier Bloecke daraus heraus, um sie auszufuehren (`marken`) —
  // das Woerterbuch samt `t`, `KW-KLARA-S4-*`, `KW-KLARA-WEG-*`, `KW-KLARA-AI-MARK-*`,
  // `KW-KLARA-AI-NOTICE-*` und `KW-KLARA-ASK-FETCH-*`. Wer eine dieser Marken verschiebt oder
  // umbenennt, macht diesen Test rot statt still blind: er ist fail-closed gebaut. Runde 1 stand
  // hier noch nicht — sie hat die Flaeche gar nicht gemessen, und genau das war BENs Befund.
  "tests/klara-freigabe/v2-einwilligung-ende-zu-ende.test.ts": "pfad,marken,panelquelle",
  // JOB 3019 D1 (KA5) hatte hier `ka5-markierung-reist-mit.test.tsx` (unter tests/klara-panel) als
  // Mitfahrer (Pfadliteral, `splitTaskpane`). JOB 3056 K1 (Rebase, 05.09.2026): DIE DATEI IST
  // GELOESCHT — sie mass die Vier-Lagen-Herkunftszeile, die mit dem Ruhe-Umbau selbst entfallen ist
  // (s. Kommentar in tests/app/klara-regressionsinventar.test.ts). Kein Mitfahrer mehr.
  // JOB 3506 (K2b): die zwei Oberflaechenreste der Erfassen-Flaeche — das „?"-Menue hinter dem
  // Zahnrad und der Dokumentlink am Fensterboden. Die Datei nennt den ausgelieferten Pfad im
  // Kopfkommentar (Griff `pfad`) und misst ihn ueber die vorhandene Buehne tests/design/
  // k2-buehne.ts; sie schneidet KEINE KW-Marken und nutzt die Panel-Fixture nicht.
  "tests/k2b-erfassen-reste/k2b-menue-und-link.test.ts": "pfad",
  // JOB 3555 (K2b): die Bereich-Zeile der Erfassen-Flaeche, in Chromium am ausgelieferten
  // Aufgabenfenster gemessen. Wie die Zeile darueber: sie nennt den ausgelieferten Pfad im
  // Kopfkommentar (Griff `pfad`) und misst ihn ueber die vorhandene Buehne tests/design/
  // k2-buehne.ts; sie schneidet KEINE KW-Marken und nutzt die Panel-Fixture nicht. A2 hat die
  // Datei gemeldet, das Verzeichnis nimmt sie nicht still auf.
  "tests/k2b-bereich-zeile/bereich-zeile.test.ts": "pfad",
  // JOB 3594 (K2b NEBENLAUF): die zwei Nebenlauf-Fragen der Erfassen-Flaeche — zwei Klicks auf
  // „Senden" und zwei ueberholende `/api/categories`-Abrufe. Anders als die zwei Zeilen darueber
  // faehrt sie NICHT ueber eine Chromium-Buehne, sondern ueber die Panel-Fixture (der Antwort-
  // zeitpunkt muss in der Hand des Tests liegen); sie haengt deshalb an ZWEI Griffen: `pfad` (der
  // ausgelieferte Pfad steht im Kopfkommentar) und `fixture`. A2 hat die Datei gemeldet, das
  // Verzeichnis nimmt sie nicht still auf.
  "tests/k2b-nebenlauf/zweiter-klick-und-spaeter-abruf.test.ts": "pfad,fixture",
  // JOB 3094 (KA7): die Konfliktkarte — Pfadliteral im Kopfkommentar, Klara-Panel-Fixture.
  "tests/ka7-konflikt-im-panel/konfliktkarte-mounted.test.ts": "pfad,fixture",
  "tests/klara-panel/p7-office-erkennung-am-fenster.test.tsx": "pfad,fixture,panelquelle",
  // Die Messgeräte dieses Auftrags. Sie hängen genauso an der Datei wie alle anderen — nur messen
  // sie ausdrücklich ihre Struktur und nicht ihr Fachverhalten.
  // R-1611 (der echte Schnitt): `probeschnitt` vergleicht vorher/nachher und nennt dafür den Pfad,
  // `schnitt-echt` belegt die Byte-Gleichheit; `schnittflaechen` misst die drei ausgelieferten
  // Dateien und nennt `rueckweg.js` nicht mehr selbst (es kommt über `rueckwegQuelle()`).
  "tests/klara-zerlegung/marken-skelett.test.ts": "zusammengesetzt,marken,werkzeug",
  "tests/klara-zerlegung/panel-lauf.ts": "pfad",
  "tests/klara-zerlegung/probeschnitt.test.ts": "pfad,werkzeug,panelquelle",
  "tests/klara-zerlegung/schnitt-echt.test.ts": "pfad,werkzeug,panelquelle",
  "tests/klara-zerlegung/schnittflaechen.test.ts": "pfad,werkzeug",
  "tests/klara-zerlegung/zerlegung.ts": "pfad,rueckweg,panelquelle",
  // BEN, Korrekturpflicht 3: In Runde 1 fehlte auch diese Datei. Sie liest `taskpane.html` an drei
  // Stellen über `ADDIN` — ebenfalls ein zusammengesetzter Pfad.
  "tests/legal/mega61-ki-satz.test.ts": "zusammengesetzt,panelquelle",
  // Kein Griff im engeren Sinn: die Testwurzel-Hilfe nennt den Pfad nur in ihrem Beispiel. Sie
  // steht hier, weil der Griff `pfad` bewusst textbreit ist — s. seine Beschreibung.
  "tests/support/repoPfad.ts": "pfad",
  // R-1611: die Hilfe selbst — sie liest die drei Dateien und fügt sie zum Fenster zusammen.
  "tests/support/panelquelle.ts": "pfad",
  // JOB 3096 M5 (07.09.2026): das Bild aus dem Bestand am vollstaendigen Aufgabenfenster (Bauform
  // memo-panel-mounted / word-addin-ask.test.ts): laedt die Datei ueber den Pfad und liest die
  // Schluessel aus M5_BILD_TEXTE — Griff `pfad`. A2 hat sie gemeldet, das Verzeichnis hat sie nicht
  // still aufgenommen.
  "tests/m5-bild-im-panel/bild-vorschlag-mounted.test.ts": "pfad,fixture,panelquelle",
  // JOB 3278 CHR-01 (08.09.2026): der Gestaltungsvertrag der Chrome-Seitenleiste. Auftrag §5.2
  // verlangt „Kopfzeile wie Klara in Word" — und zwar geprüft, nicht behauptet. Die Datei liest
  // `taskpane.html` deshalb über ihr Pfadliteral (Zeile 44) und hält dessen INHALT gegen
  // `panel.css`: D2 verlangt, dass jeder Ausnahmewert der Leiste wörtlich auch in Klara/Word steht
  // (Zeile 300), D4 vergleicht Wortmarke, Kopfpolsterung und Fokusring Wert für Wert (Zeilen 335,
  // 339, 341). Ein echter Mitfahrer, kein Kommentartreffer: wandern diese Regeln bei einem Schnitt
  // in eine Geschwisterdatei, liest der Vergleich ins Leere und die Leiste dürfte still von Klara
  // abdriften — genau der Befund, mit dem Pedi diesen Auftrag ausgelöst hat. Griff `pfad`; Marken
  // schneidet sie keine, die Panel-Fixture importiert sie nicht. A2 hat sie gemeldet, das
  // Verzeichnis nimmt sie nicht still auf.
  "tests/klara-browser/seitenleiste.test.ts": "pfad,panelquelle",
  // JOB 3366 KI-FRAGMENT-SICHTBAR (09.09.2026): der Fragment-Hinweis im Panel wird am GELADENEN
  // Fenster gemessen — die Datei liest `taskpane.html` über ihr Pfadliteral, schneidet daraus
  // Markup und Inline-Skript und führt beides aus. Ein echter Mitfahrer: wandert das Skript bei
  // einem Schnitt in eine eigene Datei, lädt dieser Prüfstand ein Fenster ohne Verhalten und wäre
  // still grün. Griff `pfad`; KW-Marken schneidet sie keine (sie nimmt das ganze Skript), die
  // Panel-Fixture importiert sie nicht. A2 hat sie gemeldet, das Verzeichnis nimmt sie nicht
  // still auf.
  "tests/ki-fragment-sichtbar/flaeche-klara-panel.test.ts": "pfad,fixture,panelquelle",
  // AUFNAHME 20260922 · GESAMT-VERTRAULICHKEIT-ERFASSUNG (R-0632/N11): die Stufenwahl im Panel bis
  // zum gespeicherten Entwurf. Sie baut das GANZE Fenster in jsdom (Pfadliteral `taskpane.html`,
  // gelesen über `panelQuelleAus`), lädt `rueckweg.js` davor und führt das Skript unverändert aus —
  // ein echter Mitfahrer mit drei Griffen. A2 hat sie nach der Integration mit main 38508a1e
  // gemeldet (Prüflauf zu 83c9a4b8).
  "tests/vertraulichkeit-pflicht/word-panel-stufenwahl.test.tsx": "pfad,fixture,panelquelle",
  // JOB 3512 DEMO-FIRMEN-CI VERBRAUCHER (10.09.2026): die Firmen-CI in Klara/Word. Zwei echte
  // Mitfahrer, mit zwei verschiedenen Griffen — und beide GEMESSEN, nicht gesetzt:
  //   · `marke-quelle.test.ts` nennt `apps/web/public/word-addin/taskpane.html` als Literal
  //     (Griff `pfad`) und schneidet daraus den Block KW-MARKE. Der Griff `marken` sieht das
  //     NICHT, weil der Markenname zusammengesetzt wird (`${marke}-START`) und sein Muster ein
  //     Literal `KW-…-START` verlangt — eine bekannte Textgrenze des Sammlers, keine zweite
  //     Wahrheit: `pfad` hält die Datei ohnehin fest.
  //   · `word-marke.test.ts` baut den Pfad aus Segmenten (`join(…, "word-addin", "taskpane.html")`)
  //     und lädt Markup und Inline-Skript vollständig — Griff `zusammengesetzt`. Wandert das
  //     Skript bei einem Schnitt in eine eigene Datei, lädt dieser Prüfstand ein Fenster ohne
  //     Verhalten und wäre still grün; genau dagegen steht dieser Eintrag.
  // Der dritte Fall des Auftrags (`panel-marke.test.ts`, die Chrome-Leiste) greift `taskpane.html`
  // gar nicht an und steht deshalb bewusst NICHT hier.
  // A2 hat beide gemeldet, das Verzeichnis nimmt sie nicht still auf.
  "tests/demo-firmen-ci-verbraucher/marke-quelle.test.ts": "pfad,panelquelle",
  "tests/demo-firmen-ci-verbraucher/word-marke.test.ts": "zusammengesetzt,fixture,panelquelle",
  // JOB 3818 (13.09.2026): der Wächter über den sicheren Kontext der Chromium-Bühnen unter
  // `tests/design/`. Er greift `taskpane.html` NICHT an — er nennt das Pfadliteral zweimal als
  // BEGRÜNDUNG in seinem Bühnenregister: `tests/design/k1-messung.ts` und
  // `tests/design/zielbild-keinwissen.test.ts` bedienen beide `/word-addin/taskpane.html` und
  // stehen deshalb mit genau diesem Satz im ALTBESTAND. Der Eintrag steht trotzdem hier, und zwar
  // aus dem Grund, den der Griff `pfad` selbst ausschreibt: er ist bewusst textbreit, „ein
  // Treffer, der die Datei nur im Kommentar nennt, ist ein billiger Fehlalarm; eine übersehene
  // Datei ist teuer". Den Griff zu verengen, damit die eigene Datei durchkommt, wäre das
  // Gegenteil. A2 hat sie gemeldet („neu im Baum, aber nicht gepinnt — Verzeichnis nachfuehren"),
  // das Verzeichnis nimmt sie nicht still auf.
  "tests/vorrichtung-sicherer-kontext/sicherer-kontext-der-buehnen.test.ts": "pfad",
  // JOB 4016 (14.09.2026, Office-Web Teil 1): die zwei neuen Dateien zu Word im Browser. Beide
  // greift der Griff `pfad`, und sie tun es aus verschiedenen Gründen:
  //   · `einbettung-am-draht.test.ts` fordert `/word-addin/taskpane.html` wirklich an (echte
  //     Fastify-Instanz, `inject`) und misst die ausgelieferte Einbettungs-Erlaubnis. Wandert der
  //     Taskpane-Pfad bei einem Schnitt, misst sie eine Antwort, die niemand mehr ausliefert —
  //     der Eintrag gehört also sachlich hierher.
  //   · `manifest-passt-zur-anleitung.test.ts` nennt das Pfadliteral NUR in ihrem
  //     Kalibrierungsfall C5 (eine erfundene Fremdadresse, an der die Domain-Erhebung geprüft
  //     wird); sie greift `taskpane.html` nicht an. Der Eintrag steht trotzdem hier — aus dem
  //     Grund, den der Griff `pfad` selbst ausschreibt: er ist bewusst textbreit. Die Prüfzeile
  //     umzuschreiben, damit die Datei am Sensor vorbeikommt, wäre das Gegenteil davon.
  // A2 hat beide gemeldet („neu im Baum, aber nicht gepinnt"), das Verzeichnis nimmt sie nicht
  // still auf.
  "tests/office-web-anmeldung/einbettung-am-draht.test.ts": "pfad",
  "tests/office-web-anmeldung/manifest-passt-zur-anleitung.test.ts": "pfad",
  // arbeit:word-web-sharepoint-einbettung-20260926: `sharepoint-mandanten.test.ts` fordert
  // `/word-addin/taskpane.html` am echten Server an (listen + fetch) und misst die SharePoint-
  // Herkünfte der eingetragenen Mandanten in `frame-ancestors` — derselbe sachliche Grund wie bei
  // `einbettung-am-draht.test.ts`. A2 hat sie gemeldet, das Verzeichnis nimmt sie nicht still auf.
  "tests/office-web-anmeldung/sharepoint-mandanten.test.ts": "pfad",
  // JOB 4076 (15.09.2026, Office-Web Teil 2 — die Sitzungsübergabe aus dem Anmeldedialog): acht
  // weitere Dateien, alle über den Griff `pfad`. Sie zerfallen in drei Sorten, und der Griff greift
  // bei jeder aus einem eigenen Grund:
  //   · die drei `uebergabe-*`-Fälle messen die zwei neuen Routen am echten Fastify-Draht und
  //     nennen das Pfadliteral in ihrer Begründung (WO das Fenster liegt, ist der ganze Grund für
  //     diesen Weg). Sie greifen `taskpane.html` nicht an — der Eintrag steht trotzdem hier, aus
  //     demselben Grund wie bei `manifest-passt-zur-anleitung.test.ts` oben: der Griff ist bewusst
  //     textbreit, und eine Zeile umzuschreiben, damit die Datei am Sensor vorbeikommt, wäre das
  //     Gegenteil seines Zwecks.
  //   · `dialogseite.test.ts` fährt die NEUE ausgelieferte Datei (`anmeldung.html`) und nennt
  //     `taskpane.html` als ihre Gegenstelle.
  //   · die drei `seitenfenster-*`/`schluessel-*`-Fälle fahren das ausgelieferte Fenster WIRKLICH —
  //     mittelbar über `seitenfenster.ts`, das die Fixture lädt. Deshalb trägt genau diese eine
  //     Datei den Griff `fixture`: sie ist der Fahrstand, die drei sind seine Nutzer. Ein `fixture`
  //     an den drei Fällen wäre ein erfundener Griff (sie importieren die Fixture nicht).
  // A2 hat alle acht gemeldet („neu im Baum, aber nicht gepinnt"); das Verzeichnis nimmt sie nicht
  // still auf.
  "tests/office-web-anmeldung/dialogseite.test.ts": "pfad",
  "tests/office-web-anmeldung/schluessel-faellt-bei-abmeldung.test.tsx": "pfad",
  "tests/office-web-anmeldung/seitenfenster-ehrlicher-ausgang.test.tsx": "pfad",
  "tests/office-web-anmeldung/seitenfenster-empfang.test.tsx": "pfad",
  "tests/office-web-anmeldung/seitenfenster.ts": "pfad,fixture",
  "tests/office-web-anmeldung/uebergabe-keine-auskunft.test.ts": "pfad",
  "tests/office-web-anmeldung/uebergabe-ohne-cookie.test.ts": "pfad",
  "tests/office-web-anmeldung/uebergabe-vertrag.test.ts": "pfad",
  // Aufnahme m365-anmeldung Runde 2 (25.09.2026, R-0355-Restfall SSO): liest die ausgelieferte
  // Dialogseite (`word-addin/anmeldung.html`) und prüft ihren SSO-Start — Griff `pfad`. A2 hat sie
  // gemeldet („neu im Baum, aber nicht gepinnt"), erst danach wurde diese Zeile angefasst.
  "tests/office-web-anmeldung/sso-rueckweg-zur-dialogseite.test.ts": "pfad",
  // JOB 3667 WORD-RÜCKWEG (14.09.2026): der Rückweg aus Word auf DASSELBE Wissensobjekt wohnt im
  // Inline-Skript von `taskpane.html` (Block KW-RUECKWEG). Drei seiner Prüfstände greifen die Datei
  // an, mit drei verschiedenen Griffen — GEMESSEN an denselben Mustern, die dieser Fall benutzt,
  // nicht gesetzt:
  //   · `accountregel-spiegel.test.ts` baut den Pfad aus Segmenten (`join(…, "word-addin",
  //     "taskpane.html")`) und liest daraus die Liste `KW_RW_FREIGABE_ROLLEN`, um sie gegen
  //     `ROLE_PERMISSIONS` zu halten — Griff `zusammengesetzt`. Das Pfadliteral nennt sie nirgends,
  //     also greift `pfad` bei ihr nicht.
  //   · `panel-rueckweg-mounted.test.ts` lädt das Fenster über `createKlaraPanel` (Griff `fixture`)
  //     und nennt zusätzlich das Pfadliteral in ihrem Kopfkommentar (Griff `pfad`) — dieselbe
  //     Doppelung wie bei den Word-Vergleich-Mitfahrern darüber.
  //   · `rumpf-erhalt.test.ts` nennt das Pfadliteral (Griff `pfad`); sie misst am Dienst, verortet
  //     ihren Befund aber ausdrücklich am ausgelieferten Fenster.
  // Die übrigen fünf Dateien unter `tests/word-rueckweg/` greifen `taskpane.html` NICHT an: die
  // beiden `route-*`-Fälle messen die Fastify-Route, `rumpf-faelle.ts` ist eine reine Fallsammlung,
  // und die beiden `web-einreichweg-*`-Fälle messen die BROWSER-Fläche (`BibliothekLesen.tsx`).
  // Sie stehen deshalb bewusst nicht hier — ein Eintrag ohne Griff wäre ein erfundener Mitfahrer.
  "tests/word-rueckweg/accountregel-spiegel.test.ts": "rueckweg",
  "tests/word-rueckweg/panel-rueckweg-mounted.test.ts": "pfad,fixture",
  "tests/word-rueckweg/rumpf-erhalt.test.ts": "pfad",
  // JOB 4085 OFFICE-PG-ABNAHME (15.09.2026): die Abnahme des Word-Rückwegs gegen eine echte
  // `.docx`. Sie lädt das Fenster über `createKlaraPanel` (Griff `fixture`) und nennt das
  // Pfadliteral, weil sie das Byte-Budget GEGEN die ausgelieferte Datei pinnt statt es
  // abzuschreiben (Griff `pfad`) — dieselbe Doppelung wie bei `panel-rueckweg-mounted.test.ts`.
  // Die zweite Datei desselben Jobs (`rueckweg-pg.integration.test.ts`) fasst weder `taskpane.html`
  // noch `rueckweg.js` an; sie misst Dienst und PG-Ablage und steht deshalb bewusst nicht hier —
  // ein Eintrag ohne Griff wäre ein erfundener Mitfahrer. A2 hat die Datei gemeldet („neu im Baum,
  // aber nicht gepinnt … + "tests/office-pg-abnahme/echte-worddatei-am-rueckweg.test.ts""), erst
  // danach wurde diese Zeile angefasst.
  //
  // RUNDE 2 (15.09.2026) — DER GRIFF `rueckweg` KOMMT HINZU, und zwar bewusst, nicht nachgezogen:
  // seit der Korrektur des Prüfers rechnet der Rückweg gegen die Annahmegrenze SEINER Route, und
  // diese Zahl steht in `rueckweg.js` (`RW_ROUTE_BODY_LIMIT_BYTES`). Die Abnahme liest sie dort und
  // misst sie danach an der echten Route nach (A0d) — sie hängt also ab sofort auch an der zweiten
  // ausgelieferten Datei. Ohne diesen Eintrag verschwiege das Verzeichnis eine echte Abhängigkeit.
  "tests/office-pg-abnahme/echte-worddatei-am-rueckweg.test.ts":
    "pfad,rueckweg,fixture,panelquelle",
  // JOB 4329 WORD-RUECKWEG (17.09.2026): die gemessene Web-Hälfte des Bildrückwegs. Alle vier
  // Dateien hängen an `rueckweg.js` und an NICHTS SONST — sie bilden die Nutzlast `rwLadung`
  // (`apps/web/public/word-addin/rueckweg.js:606-614`) nach und pinnen sie gegen die ausgelieferte
  // Datei, statt sie abzuschreiben. Kein `fixture`: es wird KEIN Aufgabenfenster geladen (weder
  // `createKlaraPanel` noch jsdom), und das ist die ausdrückliche Grenze des Auftrags. Kein `pfad`:
  // `taskpane.html` wird nur als das benannt, was hier NICHT läuft.
  //   · `pruefbilder.ts`                       — die Nachbildung selbst.
  //   · `pruefbilder.test.ts`                  — ihre Kalibrierung.
  //   · `tor-zeuge.test.ts`                    — der Pin gegen die Produktdatei; er wird rot, wenn
  //                                              das Add-in-Format sich ändert.
  //   · `…-pg-im-browser.integration.test.ts`  — die gefahrene Strecke.
  // `bildablesung.ts` (die Browserablesung derselben Runde) fasst weder `taskpane.html` noch
  // `rueckweg.js` an und steht deshalb bewusst NICHT hier — ein Eintrag ohne Griff wäre ein
  // erfundener Mitfahrer.
  // GEMESSEN, NICHT GESETZT: `./tools/check` (Arbeitsprüfung 764503b3302c4ce28a1f7cee1998625d)
  // meldete A2 `neu im Baum, aber nicht gepinnt — Verzeichnis nachfuehren` mit genau diesen vier
  // Pfaden; erst danach wurden diese Zeilen angefasst.
  "tests/rueckweg-bilder-nutzerweg/pruefbilder.test.ts": "rueckweg",
  "tests/rueckweg-bilder-nutzerweg/pruefbilder.ts": "rueckweg",
  "tests/rueckweg-bilder-nutzerweg/rueckweg-bilder-pg-im-browser.integration.test.ts": "rueckweg",
  "tests/rueckweg-bilder-nutzerweg/tor-zeuge.test.ts": "rueckweg",
  // AUFNAHME 20260922 · DEPLOY-HEALTH-COMMIT (R-1028, 29.09.2026): der Nachweis „eine
  // Programmversion" führt das echte Build-Plugin `klara-stand` über `word-addin/taskpane.html` aus
  // und prüft `APP_VERSION` im gestempelten Panel — Griff `zusammengesetzt`.
  // GEMESSEN, NICHT GESETZT: `tools/test tests/klara-zerlegung/schnitt-pins` meldete A2 `neu im
  // Baum, aber nicht gepinnt — Verzeichnis nachfuehren` mit genau diesem Pfad und diesem Griff.
  // R-1611: der Stempel steht seitdem in `taskpane.js`; der Fall baut die drei Dateien nach `dist`.
  "tests/deploy-health-commit/eine-programmversion.test.ts": "zusammengesetzt,panelquelle",
  // AUFNAHME 20260922 · GESAMT-KLARA-EXTERN (R-0639, Bens Befund B1, 01.10.2026): R5 schneidet
  // `askKlara`, `ka6Absenden`, `ka6Zurufgrundlage` und den Block KW-WORDADDIN-HELPERS aus dem
  // ausgelieferten Fenster und führt sie aus — eine Zerlegung muss diese Datei mitnehmen.
  // GEMESSEN, NICHT GESETZT: A2 meldete lokal `neu im Baum, aber nicht gepinnt` mit genau diesem
  // Pfad; der Griff `pfad,marken` steht so im gedruckten Verzeichnis (A4).
  "tests/klara-dokumenttext/riegel-haelt-den-dokumenttext.test.ts": "pfad,marken,panelquelle",
  // INTEGRATION MIT main a2ff8da8 (Nacharbeit 3 dieses Auftrags): zwei Prüfstände, die auf `main`
  // OHNE den Schnitt entstanden sind und das Fenster anfassen.
  //   · `word-addin-dokumentkennung.test.ts` (R-0169) fährt das Fenster über `createKlaraPanel`
  //     und nennt das Pfadliteral im Kopf — dieselbe Doppelung wie `panel-rueckweg-mounted.test.ts`.
  //   · `abgleich-belege.test.ts` (gesamt-klara-assistenz) prüft Marken und `ka2Treffer` am Skript;
  //     es las `taskpane.html` direkt und liest seit der Integration über `panelQuelleAus`.
  // Die Griffe sind aus den Mustern oben abgelesen, nicht gemessen — kein Lauf in dieser Runde.
  "tests/app/word-addin-dokumentkennung.test.ts": "pfad,fixture",
  "tests/klara-assistenz/abgleich-belege.test.ts": "pfad,marken,panelquelle",
  // Nacharbeit 7 (Integration mit main): `r1864-w9-zuordnung/w9-quelle-und-zuordnung.test.ts`
  // (R-1864, auf main ohne den Schnitt entstanden) schneidet KW-Marken aus dem Fenster und nennt
  // das Pfadliteral. GEMESSEN: der Prüflauf am Kandidaten cd1073c0 meldete A2 `neu im Baum, aber
  // nicht gepinnt` mit genau diesem Pfad. Sie las `taskpane.html` direkt und liest seither über
  // `panelQuelleAus` — daher der Griff `panelquelle` (abgelesen, nicht gemessen).
  "tests/r1864-w9-zuordnung/w9-quelle-und-zuordnung.test.ts": "pfad,marken,panelquelle",
  // Word-Host-Gesamtweg (Nacharbeit 3): die Gegenprobe am Draht zum COOP-Kopf der Dialogseite nennt
  // das Taskpane-Pfadliteral als Gegenpfad — Griff `pfad`. GEMESSEN, NICHT GESETZT: der Prüflauf
  // am Kandidaten 26e86268 meldete A2 `neu im Baum, aber nicht gepinnt` mit genau diesem Pfad.
  "tests/office-web-anmeldung/dialog-opener-kopf.test.ts": "pfad",
  // AUFNAHME 20260922 · GESAMT-DOKUMENTERZEUGUNG (Pedi 28.09., Anleitung in Word): der Prüfstand
  // des Blocks KW-ANLEITUNG (`anleitung.js`). Er schneidet `#begriffe-block` aus `taskpane.html`
  // (Pfadliteral, Griff `pfad`) und fährt im Teil R den Rückweg über `createKlaraPanel` (Griff
  // `fixture`). Die Griffe sind aus den Mustern oben abgelesen, nicht gemessen — kein Lauf hier.
  "tests/anleitung-word/anleitung-word.test.tsx": "pfad,fixture",
  // A5 · 01.11.2026: ausschließlich Treffer der unveränderten Erhebung auf9fb27fe2.
  "tests/antwort-erklaerung/word-lage-konfliktseiten.test.tsx": "marken",
  "tests/app/s4-sitzung-abgelaufen-409.test.tsx": "fixture",
  "tests/assistenz-lernen/lernauftrag-am-server.test.ts": "pfad",
  "tests/assistenz-lernen/word-routine-am-server.test.ts": "pfad",
  "tests/assistenz-lernen/word-routinen-fenster.test.tsx": "pfad",
  "tests/eigener-kalender/word-kalender.test.tsx": "pfad",
  "tests/firmenwoerterbuch/word-begriffe.test.tsx": "pfad",
  "tests/klara-setup-shortcuts/fundstellen.test.ts": "pfad",
  "tests/m5c-b-bildbudget/panel-rumpfgrenze.test.ts": "fixture",
  "tests/office-addin/auslieferung.test.ts": "pfad,zusammengesetzt",
  "tests/office-kontext/word-adapter.test.ts": "pfad",
  "tests/releaseweg/word-addin-fassung.test.ts": "pfad",
  "tests/security/mega74-lesewege-sammler.test.ts": "pfad",
  "tests/security/route-guard-audit.test.ts": "pfad",
  "tests/security/routeGuardAudit.ts": "pfad",
  "tests/vormachen-routine/vormachen-am-server.test.ts": "pfad",
  "tests/vormachen-routine/vormachen-mounted.test.tsx": "pfad",
  "tests/vormachen-routine/word-panel-anzeige.test.tsx": "pfad",
  "tests/w45-integritaet/office-operationen.test.ts": "fixture",
  // A5 · Ende der nachgeführten Treffer.
};

// ------------------------------------------------------------------------------------------------
// Erhebung
// ------------------------------------------------------------------------------------------------

function quelldateienUnter(dir: string): string[] {
  const raus: string[] = [];
  if (!existsSync(dir)) {
    return raus;
  }
  for (const eintrag of readdirSync(dir)) {
    if (eintrag === "node_modules" || eintrag === "dist") {
      continue;
    }
    const pfad = join(dir, eintrag);
    if (statSync(pfad).isDirectory()) {
      raus.push(...quelldateienUnter(pfad));
    } else if (/\.tsx?$/.test(eintrag)) {
      raus.push(pfad);
    }
  }
  return raus;
}

/**
 * Nur Tests und ihre Helfer — Produktdateien bleiben draußen. `services/**` und `apps/**` tragen
 * beides, deshalb die Endung als Grenze; unter `tests/**` zählt auch ein reiner Helfer
 * (`klara-panel-fixture.ts` ist der wichtigste Mitfahrer überhaupt und trägt kein `.test.`).
 */
function istTestdatei(kurz: string): boolean {
  return kurz.startsWith(`tests${sep}`) || /\.test\.tsx?$/.test(kurz);
}

const ALLE: readonly string[] = FLAECHEN.flatMap((f) => quelldateienUnter(join(REPO_WURZEL, f)))
  .map((p) => relative(REPO_WURZEL, p))
  .filter((p) => istTestdatei(p) && p !== SELBST)
  .sort();

function griffeVon(kurz: string): Griff[] {
  const inhalt = readFileSync(join(REPO_WURZEL, kurz), "utf8");
  return GRIFFE.filter((g) => g.muster.test(inhalt)).map((g) => g.kennung);
}

const GEFUNDEN = new Map<string, Griff[]>();
for (const kurz of ALLE) {
  const griffe = griffeVon(kurz);
  if (griffe.length > 0) {
    GEFUNDEN.set(kurz, griffe);
  }
}

// ------------------------------------------------------------------------------------------------

describe("JOB 3014 · A — die Mitfahrer der Zerlegung, abgeleitet statt behauptet", () => {
  it("A1 · der Sammler erreicht den Baum und greift nicht ins Leere", () => {
    expect(ALLE.length, "keine Testdateien gefunden").toBeGreaterThan(500);
    expect(GEFUNDEN.size).toBeGreaterThan(20);
    // Die Datei, um die es geht, existiert — sonst misst der Rest ein Phantom.
    expect(existsSync(join(REPO_WURZEL, TASKPANE_RELATIV))).toBe(true);
  });

  it("A2 · die abgeleitete Menge ist exakt das gepinnte Verzeichnis", () => {
    const abgeleitet: Record<string, string> = {};
    for (const [kurz, griffe] of [...GEFUNDEN.entries()].sort()) {
      abgeleitet[kurz] = griffe.join(",");
    }
    const neu = Object.keys(abgeleitet).filter((k) => MITFAHRER[k] === undefined);
    const weg = Object.keys(MITFAHRER).filter((k) => abgeleitet[k] === undefined);
    const anders = Object.keys(abgeleitet).filter(
      (k) => MITFAHRER[k] !== undefined && MITFAHRER[k] !== abgeleitet[k],
    );
    expect(neu, "neu im Baum, aber nicht gepinnt — Verzeichnis nachfuehren").toEqual([]);
    expect(weg, "gepinnt, aber im Baum nicht mehr gefunden").toEqual([]);
    expect(anders, "der Griff hat sich geaendert — Verzeichnis nachfuehren").toEqual([]);
  });

  // AUFNAHME 20260922 · ZERLEGUNG-AUFRAEUMEN (Bens Befund K1, Nacharbeit 2): A2 allein bestaetigt
  // nur den Bestand, den es vorfindet — fehlt der Bestandsblick-Mitfahrer im Baum UND im
  // Verzeichnis, ist A2 trotzdem gruen. A2b verlangt ihn deshalb ausdruecklich: Datei im Baum,
  // vom Sammler gefunden, gepinnt, und der gepinnte Griff ist der abgeleitete.
  it("A2b · der Bestandsblick-Mitfahrer ist im Baum, gefunden und mit seinem Griff gepinnt", () => {
    const datei = join("tests", "app", "ka3-bestandsblick-aktueller-stand.test.tsx");
    const kurz = datei.split(sep).join("/");
    expect(existsSync(join(REPO_WURZEL, datei)), `${kurz} fehlt im Baum`).toBe(true);
    expect(ALLE, `${kurz} vom Sammler nicht erfasst`).toContain(datei);
    const abgeleitet = GEFUNDEN.get(datei);
    expect(abgeleitet, `${kurz} greift das Fenster nicht an`).toBeDefined();
    expect(MITFAHRER[kurz], `${kurz} fehlt im gepinnten Verzeichnis`).toBeDefined();
    expect(MITFAHRER[kurz]).toBe((abgeleitet ?? []).join(","));
  });

  it("A3 · jeder Griff ist kalibriert: Positivdatei greift, Gegenprobe greift NICHT", () => {
    const befunde: string[] = [];
    for (const g of GRIFFE) {
      for (const datei of [g.positiv, g.gegenprobe]) {
        if (!existsSync(join(REPO_WURZEL, datei))) {
          befunde.push(`${g.kennung}: ${datei} existiert nicht`);
        }
      }
      if (!griffeVon(g.positiv).includes(g.kennung)) {
        befunde.push(`${g.kennung}: findet seine eigene Positivdatei ${g.positiv} NICHT`);
      }
      if (griffeVon(g.gegenprobe).includes(g.kennung)) {
        befunde.push(`${g.kennung}: greift auf seine Gegenprobe ${g.gegenprobe} — er ist zu weit`);
      }
    }
    expect(befunde, "Griff ohne tragende Kalibrierung").toEqual([]);
  });

  it("A4 · das Verzeichnis, gedruckt — Datei, Griff, Zweck", () => {
    const zeilenDaten = [...GEFUNDEN.entries()]
      .sort()
      .map(([kurz, griffe]) => [kurz, griffe.join(",")]);
    console.log(
      [
        "",
        `JOB 3014 · Mitfahrer einer Zerlegung von ${TASKPANE_RELATIV} (${GEFUNDEN.size} Dateien):`,
        tabelle(["Testdatei", "Griff"], zeilenDaten),
        "",
        ...GRIFFE.map((g) => `  ${g.kennung.padEnd(16)} — ${g.zweck}`),
        "",
      ].join("\n"),
    );
    expect(zeilenDaten.length).toBe(GEFUNDEN.size);
  });
});

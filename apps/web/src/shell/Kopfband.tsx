import { Menu, Search } from "lucide-react";
import { type FormEvent, type Ref, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useLocation } from "react-router-dom";
import { useGuardedNavigate } from "../app/NavGuardContext";
import { DemoKennzeichen } from "../auth/BrandPanel";
import { useKuerzel } from "../lib/tastenkuerzel";
import { ArbeitsbereicheMenue } from "./ArbeitsbereicheMenue";
import { ExternStatus } from "./ExternStatus";
import { KiLageZeile } from "./KiLageZeile";
import { KopfbandPunkte } from "./KopfbandPunkte";
import { Logo } from "./Logo";
import { MeldungenUndKonto } from "./MeldungenMenue";
import { ZahnradMenue } from "./ZahnradMenue";
import { useKopfbandStufe } from "./kopfbandStufe";
import { useMediaQuery } from "./useMediaQuery";

// ================================================================================================
// JOB 3525 · CHR-NAVIGATION-SCHMAL — DIE SCHMALE BREITE ZERFÄLLT IN ZWEI BÄNDER, NICHT IN EINES.
// JOB 3605 — UND AUF DEM OBEREN DER BEIDEN STEHT KEIN NAVIGATIONSPUNKT MEHR, NUR NOCH „GEHE ZU …".
// ================================================================================================
//
// PEDIS BEFUND (10.09. 09:05, Bildschirmfoto bei Codex): mit schmalerem Fenster waren die
// Menüpunkte fort, sichtbar war nur ein Symbol — der Weg zu „Meine Entwürfe" und „Gehe zu …" war
// nicht zu finden. Das Symbol trug bis hierher NUR ein `aria-label`; fürs Auge stand dort nichts.
//
// PEDIS VORGABE (11.09. Vormittag, über Codex, Nachricht 0bd3a41e): „Meine Entwürfe" stand daraufhin
// allein neben dem Logo. Er verlangt „normaler Teil der gesamten Navigation, keine Sonderstellung /
// kein immer sichtbarer Sonderknopf". Der Punkt ist deshalb fort von hier
// (`KopfbandPunkte.tsx`, Block „JOB 3605"); das Band selbst BLEIBT, weil „Gehe zu …" weiter darauf
// steht. Es ist kein Navigationspunkt, sondern eine Funktion — §3.3 des Auftrags lässt es stehen.
// DESHALB HEISST DIE KONSTANTE JETZT ANDERS: sie sagt seit JOB 3605 nichts mehr über Punkte aus,
// und ein Name, der das täte, wäre eine Behauptung ohne Deckung.
//
// DIE OBERE GRENZE IST ZWINGEND DIESELBE WIE `NARROW_QUERY` (899 px). Läge sie auch nur ein Pixel
// daneben, entstünde genau die Zwischenbreite, die der Auftrag verbietet: eine, in der weder
// „Gehe zu …" noch der beschriftete Menü-Knopf ihre Rolle voll ausfüllen. Der Test
// `tests/navigation-schmal/kopfband-schmal.test.tsx` (Fall G) rechnet diesen Anschluss aus BEIDEN
// Quelltexten nach, damit ein späterer Umbau die Fuge nicht still aufreißt.
//
// DIE UNTERE GRENZE IST 760 px, UND SIE IST BELEGT — in Chromium am gebauten Produkt, mit und ohne
// aktive Firmen-CI. Die Zeile besteht seit JOB 3605 aus Menü-Knopf, Wortmarke, „Gehe zu … ⌘K",
// Zahnrad und Konto — sie ist um „Meine Entwürfe" KÜRZER geworden, nicht länger. Gemessen wird
// weiter in der langen Sprache (DE); 64 px Seitenpolster, Fugen à 20 px (`gap-5`, s. u.), der Rest
// Inhalt.
//
// OHNE Firmen-CI: `tests/navigation-schmal/kopfband-schmal-chromium.test.ts` (JOB 3525), Fälle L1–L4
// und B1 bei genau 760 px — scrollWidth 760 / clientWidth 760.
//
// MIT Firmen-CI: `tests/navigation-schmal/kopfband-ci-chromium.test.ts` (JOB 3571), Fälle CI0–CI4.
// Gemessen am 11.09.2026: das Firmenlogo neben der Wortmarke (`Logo.tsx`) kostet die Zeile mehr als
// die hier früher überschlagenen „rund 45 px". Die 760-px-Kante trägt das: scrollWidth 760 /
// clientWidth 760, nichts umgebrochen, nichts angeschnitten, nichts überlappt. Der frühere Satz
// „der Überschlag steht hier als Begründung, NICHT als Beleg" ist damit eingelöst; die Zahl 760
// bleibt, weil die Messung sie trägt, nicht weil die Rechnung stimmte.
//
// JEDE ZAHL TRÄGT AB HIER DIE BREITE, FÜR DIE SIE GILT — nachgeführt JOB 3641 (11.09.2026). Bis
// dahin standen an dieser Stelle „110,3 px" und „202,5 px" ohne Breitenangabe. Das war bis JOB 3582
// richtig (damals galt eine Grösse für jede Breite) und ist es seitdem nicht mehr: der Logokasten
// hat eine ZWEISTUFIGE Obergrenze (`LOGO_MAX_BREITE_PX` = 44 px, ab `LOGO_BREITE_ZEILE_QUERY` =
// 1280 px `LOGO_MAX_BREITE_BREIT_PX` = 132 px). Die zwei alten Zahlen sind die UNGEDECKELTEN und
// gelten heute nur noch ab 1280 px:
//   · IN DIESEM BAND (760–899 px), gemessen JOB 3641 am 11.09.2026, Lauf 738ade52… · Fall CI0 bei
//     760 px: Bild 44,0 px → Logokasten 56,0 px; die Wortmarke wächst von 92,2 px auf 158,2 px,
//     also um 66,0 px. Dieselben drei Werte misst JOB 3641 im selben Lauf bei 1000 px.
//   · AB 1280 px (`LOGO_BREITE_ZEILE_QUERY`) greift die Deckelung für das heutige Bild NICHT: dort
//     steht es mit 88,3 px, der Logokasten mit 100,3 px, die Wortmarke mit 202,5 px — die alten
//     Zahlen, an ihrer heutigen Breite. Gemessen wird das nicht hier, sondern in
//     `tests/chr-navigation-ci-logo/logokasten-chromium.test.ts` (Fälle L4a/L4b, JOB 3582).
//
// DIE RESERVE IST SEIT JOB 3605 GRÖSSER, und zwar gemessen statt überschlagen: mit dem Wegfall von
// „Meine Entwürfe" bleibt bei 760 px MIT Logo viel mehr frei als die 58,5 px, die JOB 3571 dort
// gemessen hatte. Heute sind es 226,8 px (JOB 3641, 11.09.2026, Lauf 738ade52…, Fall CI0: „freier
// Raum bei 760 px: ohne CI 303,8 px → mit CI 226,8 px"). Die hier bis dahin stehende Zahl 182,5 px
// war die von JOB 3605 gemessene und ist seit JOB 3582 überholt: der gedeckelte Logokasten kostet
// die Zeile 44,3 px weniger als der ungedeckelte, um den jener Lauf noch rechnete.
// Die Kante bleibt trotzdem bei 760 px: sie trennt nicht „passt / passt nicht", sondern
// zwei Bedienformen — unter 760 px führt allein der Menü-Knopf. Eine Schwelle wegen gewonnenen
// Platzes zu verschieben, wäre eine Layoutentscheidung, die dieser Auftrag nicht trägt.
//
// WAS DIESELBE MESSUNG AUSSERHALB DIESES BANDS GEFUNDEN HAT (Fall CI5) — UND WIE ES HEUTE STEHT.
//
// BIS ZUM 11.09.2026 STAND HIER EIN OFFENER BEFUND: „Unter 760 px und in der breiten Bauform bei
// 900 px reicht der Platz mit aktiver Firmen-CI nicht — bei 390 px steht der Konto-Kreis 20,5 px,
// bei 900 px 109,5 px rechts ausserhalb des Fensters." Der Satz ist fort, weil er nicht mehr gilt;
// was an seine Stelle tritt, ist gemessen und nicht behauptet:
//
//   · BEHOBEN DURCH JOB 3582. Der Logokasten hat seitdem eine benannte Obergrenze
//     (`LOGO_MAX_BREITE_PX`, `Logo.tsx`), und in der einen Spanne, in der die Zeile ihn in KEINER
//     Grösse trägt, steht er gar nicht (`LOGO_OHNE_PLATZ_QUERY`, 900–999 px).
//   · 390 px IST SEITDEM ZUGESICHERT wie jede andere Breite (`kopfband-ci-chromium.test.ts`,
//     `ZUGESICHERT`, Fall CI1). CI5 sagt heute das Gegenteil des alten Befunds und wird rot, wenn
//     der Überschuss zurückkommt.
//   · 1000 px, gemessen JOB 3641 (11.09.2026, Läufe 738ade52… und — nach der Korrektur des
//     Bereitschaftsnachweises in Runde 2, zeichengleiche Zahlen — 6638f0f1…,
//     `tests/chr-kopfband-1000/`, Fälle K0/K1/K2):
//     der rechteste Kasten („konto") endet bei 968,0 px in einem 1000 px breiten Fenster, also
//     32,0 px INNERHALB; kein Überschuss auf der Zeilenachse (scrollWidth 1000 / clientWidth 1000)
//     und keiner auf der Dokumentachse (1000 / 1000) — es steht also auch kein waagerechter
//     Rollbalken da. Die 32,0 px sind das Seitenpolster (`px-8`), KEINE Reserve: der freie Raum der
//     Zeile ist dort mit UND ohne Firmen-CI gemessene 0,0 px. Bezahlt wird der Logokasten vom
//     Suchfeld, das im selben Lauf von 92,8 px auf 26,8 px schrumpft — genau die 66,0 px, um die
//     die Wortmarke wächst. Das Suchfeld ist Bestand von JOB 3060 und wird hier nur gemessen.
//     ZU DEN ZAHLEN DIESER ZEILE GEHÖRT IHR LAUF: Textbreiten hängen an den Schriften der
//     Maschine. Auf dem Arbeitsrechner misst derselbe Fall 110,8 px → 44,8 px statt
//     92,8 px → 26,8 px. Der UNTERSCHIED ist in beiden Umgebungen zeichengleich 66,0 px, und
//     die Aussage — konto endet bei 968,0 px, freier Raum 0,0 px — ebenfalls.
//   · DASS DIE DECKELUNG DAS TRÄGT, ist an derselben Stelle gegengeprobt (JOB 3641, Lauf
//     2a321f97…, wiederholt in Runde 2 als Lauf 0c1abc94… mit denselben Zahlen):
//     `LOGO_MAX_BREITE_PX` von 44 auf 132 gestellt — also auf einen Wert, der für das
//     heutige Bild nicht mehr greift — und bei 1000 px kommen die alten Zahlen zurück, Konto-Kreis
//     9,5 px draussen, scrollWidth 1010 / clientWidth 1000.
//
// Das Band 760–899 px, um das es hier geht, war von dem Befund nie betroffen.
//
// jsdom könnte keine dieser Fragen beantworten: dort gibt es kein Layout.
//
// 760 ist zugleich die Zahl, die das Produkt an dieser Stelle bereits führt (`useMediaQuery.ts`,
// `TABLET_LESE_QUERY`: „das Band ZWISCHEN Telefon und Desktop"). Eine EIGENE Konstante steht hier
// trotzdem, weil die beiden Bänder verschiedene Fragen beantworten — die Bibliothek entscheidet
// über ihre Lesespalten, das Kopfband über „Gehe zu …". Verschiebt die Bibliothek ihre
// Leseschwelle, soll das Kopfband nicht mitwandern.
export const SCHMAL_GEHEZU_QUERY = "(min-width: 760px) and (max-width: 899px)";

/**
 * FE-002: die Laptop-Breite der breiten Bauform — unter 1280 px (`LOGO_BREITE_ZEILE_QUERY` in
 * Logo.tsx beginnt dort) rücken die Blöcke auf 20 px zusammen. Nach unten grenzt `NARROW_QUERY`.
 */
const LAPTOP_QUERY = "(max-width: 1279px)";

// ================================================================================================
// JOB 3060 · H1 — DAS EINE KOPFBAND (Mockup design/klarwerk/Main.dc.html Z.17-34).
// ================================================================================================
//
// 56 px hoch, Nachtblau, 32 px Seitenpolster, 36 px Abstand: links KLARWERK, dann die Punkte
// (JOB 3060: fünf; seit JOB 3503 sechs, „Meine Entwürfe" zwischen Erfassen und Prüfen),
// rechts das Suchfeld (260 px), das Zahnrad und der Konto-Kreis — sonst nichts. Die Werte stehen
// hier als Klassen (Maße) und in styles/modern.css (Farben, unter dem modernen Thema); gemessen
// werden sie an der gebauten Seite in tests/design/zielbild-h1-huelle.test.ts.
//
// Was NICHT mehr hier steht, hat einen benannten Ort (Auftrag 5a/5b): Mobil, Design und Abmelden im
// Konto-Menü; Hilfe, Status, Rechtliches, Version und Seitenhilfe im Zahnrad-Menü; Sprache auf
// /profil — und seit JOB 3323 ZUSÄTZLICH im Konto-Menü (`components/SprachSchalter.tsx`), damit der
// Wechsel aus jeder laufenden Szene erreichbar ist.
//
// ================================================================================================
// FE-002 · VIER ZWECKE, VIER SICHTBARE WEGE (Pedi, 26.09.2026 — Umsetzungsvorschlag, noch nicht
// menschlich abgenommen; Prüfpaket docs/belege/fe-002/PRUEFPAKET.md).
// ================================================================================================
//
// Pedis Befund an /start (Adminansicht, .612): Arbeitsseiten lagen hinter dem Zahnrad, das
// Suchfeld sagte sichtbar nur „Suchen", „Gehe zu …" erklärte seinen Zweck nicht, und Meldungen
// waren erst im Kontomenü benannt. Die Leiste trägt deshalb jetzt, von links nach rechts:
//   · die Punkte (Hauptnavigation, häufige Aufgaben — unverändert)
//   · „Arbeitsbereiche ▾" — die Übersicht über alle weiteren Seiten (ArbeitsbereicheMenue.tsx),
//     bisher „Zahnrad → Bereiche"
//   · „Seite finden ⌘K" — der Schnellzugriff per Seitennamen, bisher „Gehe zu …"; dieselbe Palette
//   · das Suchfeld mit dem sichtbaren Wort „Wissen suchen" — bisher nur im `aria-label`
//   · das Zahnrad, jetzt benannt „Einstellungen und Hilfe" und NUR noch dafür
//   · „Meldungen" mit Glocke und Zahl der ungelesenen (MeldungenMenue.tsx), bisher nur ein Punkt
//     am Konto-Kreis
//   · der Konto-Kreis — nur noch das Konto
//
// PLATZ: die Zeile war an ihren Laptop-Breiten schon ausgemessen voll (JOB 3641: 0,0 px frei bei
// 1000 px). Zwei neue Griffe passen dort nur, wenn etwas nachgibt. Nachgeben darf NICHT ein Weg und
// NICHT eine Benennung, sondern nur Doppeltes und Ausführliches: die rechte Gruppe misst im Browser,
// ob sie passt, und stuft zurück (`kopfbandStufe.ts`, Regeln in index.css) — erst das Wort
// „Meldungen", dann der Knopf „Seite finden ⌘K" (er steht immer auch unter „Arbeitsbereiche", und
// ⌘K/Strg+K wirkt überall), zuletzt die Suche in kompakter Form mit weiterhin SICHTBAREM „Wissen
// suchen". Gemessen, nicht geschätzt: Runde 2 nach Bens Linux-Befund (nl/1024 px/Firmen-CI).
// Geprüft in `tests/fe002-kopfband/kopfband-fe002-chromium.test.ts`.
//
// DER MELDUNGSZUSTAND wohnt EINMAL für Meldungszugang UND Konto-Menü (`MeldungenUndKonto`): beide
// zeigen dieselbe Zahl, und eine optimistische Markierung läuft nicht in zwei Kopien auseinander.
// Er wohnt bewusst NICHT hier im Kopfband: jede Antwort des Meldungsabrufs zeichnete sonst die
// ganze Leiste neu (gemessen: dreifache Dauer im Frischetest `h1-konto-punkt-frische-mounted`).
//
// Navigation läuft ausschließlich über den Ungespeichert-Wächter (`useGuardedNavigate`,
// `GuardedLink` in den Bausteinen; mega39 B, shell-links-guarded.test.ts).
export function Kopfband({
  narrow = false,
  onOpenMenu,
  menuButtonRef,
  leisteSichtbar = false,
}: {
  narrow?: boolean;
  onOpenMenu?: () => void;
  // E2E-017 (bens Block F/Drawer): Referenz auf den Hamburger, damit der Drawer den Fokus beim
  // Schließen genau hierher zurückgibt.
  menuButtonRef?: Ref<HTMLButtonElement>;
  /**
   * MACOS-20261014 · MAC-03 (Ben/Führung Nacharbeit 54 · MAC5-03): die Arbeitsbereichsleiste links ist
   * eingeblendet. Dann stehen die Arbeitsbereiche DORT — das Kopfband zeigt sie nicht ein zweites
   * Mal (redundante Einstiege zusammengeführt). Ausgeblendet trägt das Kopfband sie wie bisher.
   */
  leisteSichtbar?: boolean;
} = {}): JSX.Element {
  const { t } = useTranslation();
  const kuerzel = useKuerzel("K");
  const navigate = useGuardedNavigate();
  const [q, setQ] = useState("");
  // ARBEITSWEGE AM SELBEN ARTIKEL — DAS FELD ZEIGT DIE GELTENDE SUCHE, NICHT EINE ALTE EINGABE.
  // Bis hierher behielt das Feld, was einmal getippt wurde: wer danach in der Bibliothek weiter-
  // suchte oder die Suche dort leerte, sah oben noch das alte Wort — zwei Suchtexte, von denen nur
  // einer galt. Jetzt: auf `/bibliothek` steht hier ihr `q` aus der Adresse (dieselbe Quelle, die
  // `BibliothekFlaeche.tsx` liest), auf jeder anderen Seite nichts. Getippt wird weiter frei; nur
  // wenn sich die GELTENDE Suche ändert, folgt das Feld ihr — eine noch nicht abgeschickte Eingabe
  // geht bei einem Seitenwechsel ohne Suche nicht verloren.
  const location = useLocation();
  const geltendeSuche =
    location.pathname === "/bibliothek"
      ? (new URLSearchParams(location.search).get("q") ?? "")
      : "";
  useEffect(() => {
    setQ(geltendeSuche);
  }, [geltendeSuche]);
  // JOB 3525: das obere der beiden schmalen Bänder (760–899 px). Der Wert wird IMMER gelesen, auch
  // breit — `narrow` entscheidet danach, ob er überhaupt etwas bedeutet. Ein Haken darf nicht
  // hinter einer Bedingung stehen.
  const geheZuSchmal = useMediaQuery(SCHMAL_GEHEZU_QUERY);
  /** Das UNTERE schmale Band (< 760 px): dort führt allein der beschriftete Menü-Knopf. */
  const nurMenue = narrow && !geheZuSchmal;

  // Das Kopfbandinventar gilt in JEDEM Zustand — auch in der Rollen-Vorschau des Admins. Der
  // Rückweg „Zur Admin-Ansicht" wohnt deshalb ausschließlich im Zahnrad-Menü (RollenVorschau.tsx),
  // nicht als Pille hier (Codex, JOB 3060 R5).

  // Enter → /bibliothek?q=… — derselbe Weg wie die Konsole der Startseite (pages/Start.tsx) und
  // gelesen in pages/Library.tsx (`params.get("q")`).
  const submitSearch = (e: FormEvent): void => {
    e.preventDefault();
    const term = q.trim();
    navigate(term ? `/bibliothek?q=${encodeURIComponent(term)}` : "/bibliothek");
  };

  // ==============================================================================================
  // JOB 3525 · DER ABSTAND SCHMAL — UND WARUM ER NICHT IM KLASSENSTRING STEHT.
  // ==============================================================================================
  //
  // SACHE: der Abstand zwischen den Blöcken ist BREIT unverändert 36 px (`gap-9`, Mockup
  // Main.dc.html) und SCHMAL 20 px. Das war der Platz, aus dem JOB 3525 seine Lieferung 2 bezahlt
  // hat: Fugen à 36 px sind auf 760 px ein spürbarer Teil der ganzen Zeile.
  //
  // JOB 3605 hat jene Lieferung zurückgenommen (der Punkt ist fort, Begründung oben) — der schmale
  // Abstand BLEIBT trotzdem 20 px. Er ist kein Gegenstück zu einem einzelnen Punkt, sondern der
  // Abstand, in dem die schmale Zeile gemessen wurde und in dem sie weiter gemessen wird
  // (`kopfband-messung.ts`, `SCHMALE_FUGE`); ihn jetzt zu verstellen hiesse, eine belegte Zeile
  // ohne Not gegen eine ungemessene zu tauschen.
  //
  // FORM (Runde 2, nach ROT): in Runde 1 stand der Abstand als eingesetzte Klasse in einem
  // Vorlagentext (className={`kw-kopfband … ${abstand} …`}). Das hat ZWEI Prüfer gebrochen, die den
  // Klassenstring dieses `<header>` als STRING-LITERAL lesen und lesen müssen:
  //   · `tests/kontokreis-funke/konto-kreis-traegt-den-funke.test.ts:313` bricht ausdrücklich ab
  //     („`className` ist kein String-Literal") statt zu raten — die ganze Datei sammelte 0 Fälle;
  //   · `tests/legal/mega62-kontrast-pflichtflaechen.test.ts:224` sucht das Klassenattribut dieses
  //     Elements WÖRTLICH im Quelltext, weil die Kontrastrechnung sonst an einem geratenen Pfad
  //     hinge. (Die gesuchte Zeichenfolge steht hier mit Absicht NICHT im Klartext: ein Kommentar,
  //     der sie abschriebe, hielte jene Prüfung grün, während das Attribut längst fort wäre —
  //     gemessen in der Gegenprobe dieser Runde, wo genau das geschah.)
  // Beide haben recht: der DOM-Pfad des Kopfbands ist die Voraussetzung fremder Messungen, und eine
  // berechnete Klassenliste macht ihn unlesbar. Der Klassenstring bleibt deshalb, was er war.
  //
  // Der schmale Abstand steht stattdessen als EIGENSCHAFT am Element — `columnGap`, also genau die
  // Achse, um die es geht (umgebrochen wird nichts, `row-gap` wäre ohne Wirkung). BREIT ist das
  // Attribut `undefined`: die breite Ansicht trägt kein `style`, ihr DOM ist zeichengleich der
  // Bestand von JOB 3060 (Lieferung 3, Fälle F und B3).
  //
  // FE-002: die Zeile trägt zwei Griffe mehr („Arbeitsbereiche", „Meldungen"). Unter 1280 px wird
  // der Platz dafür aus Fugen und Seitenpolster genommen, nicht aus einem Griff — gemessen mit und
  // ohne Firmen-CI in `tests/fe002-kopfband/kopfband-fe002-chromium.test.ts`:
  //   · schmal (< 900 px): Fugen 12 px, Seitenpolster 20 px — bei 390 px mit Firmen-CI stehen
  //     Menü, Marke, Zahnrad, Glocke und Konto-Kreis sonst nicht nebeneinander.
  //   · Laptop (900–1279 px): Fugen 16 px, Seitenpolster 16 px (wie der Inhalt schmal, `px-4`).
  //   · ab 1280 px: unverändert der Bestand des Mockups (36 px, 32 px; Zielbild V12) — kein `style`.
  const laptop = useMediaQuery(LAPTOP_QUERY);
  const bandRef = useRef<HTMLElement>(null);
  const gruppeRef = useRef<HTMLDivElement>(null);
  useKopfbandStufe(bandRef, gruppeRef, narrow ? "schmal" : "breit");
  const schmalerAbstand = narrow
    ? { columnGap: "12px", paddingLeft: "20px", paddingRight: "20px" }
    : laptop
      ? { columnGap: "16px", paddingLeft: "16px", paddingRight: "16px" }
      : undefined;

  return (
    // ============================================================================================
    // JOB 3761 · DIE DEMO-KENNZEICHNUNG STEHT ÜBER DER ZEILE, NICHT IN IHR.
    // ============================================================================================
    //
    // Pedis Vorgabe (11.09. 17:20 über Codex, DEMO-ZUGANG-START): „man muss ihr ansehen, dass sie
    // die Demo ist und nicht das Echte". Auf JEDER Seite, ohne Klick, ohne Adresszeile.
    //
    // WARUM EINE EIGENE ZEILE UND KEIN KASTEN IN DER KOPFBANDZEILE — das ist hier die ganze Frage.
    // Die Zeile ist an ihren engen Breiten AUSGEMESSEN und an mehreren Stellen auf den Pixel
    // zugesagt: bei 1000 px ist ihr freier Zwischenraum mit UND ohne Firmen-CI gemessene 0,0 px
    // (JOB 3641, Fälle K0/K1, s. o.), bei 390 px hat JOB 3582 den Logokasten deckeln müssen, damit
    // der Konto-Kreis überhaupt im Fenster bleibt. Ein zusätzlicher Kasten IN dieser Zeile nähme
    // genau dort Breite weg und schöbe im schlimmsten Fall das Firmenlogo oder den Konto-Kreis
    // hinaus — der Auftrag verlangt ausdrücklich das Gegenteil („darf die vorhandene Firmen-CI
    // nicht verdrängen und nicht überlappen — auf 390 px wie auf 1280 px"). Eine eigene Zeile
    // kostet die Kopfbandzeile NULL Breite; die Aussage gilt damit an jeder Breite aus der Bauform
    // heraus und nicht erst aus einer Messung. Der Preis ist eine um die Bandhöhe tiefer
    // beginnende Inhaltsfläche — auf der Vorführinstanz, und nur dort.
    //
    // FÜR DAS DOM DER ECHTEN INSTANZ ÄNDERT SICH NICHTS: Ist der Schalter aus (die Vorgabe), gibt
    // `DemoKennzeichen` `null` zurück, und dieses Fragment rendert zeichengleich das `<header>`,
    // das hier vorher allein stand. Die `<ModalRegion>` um das Kopfband trägt `display: contents`
    // (`app/ModalBoundaryContext.tsx:201`), das Band wird in der Spalte der Hülle also ein eigenes
    // Geschwister von `<main>` und liegt nie ÜBER dem Inhalt.
    <>
      <DemoKennzeichen form="band" />
      {/* Auftrag gesamt-ki-freigaberegeln (R-0606): der wirksame Stand der zentralen Adminfreigabe
          für öffentliche KI — dieselbe Bauform wie die Demo-Kennzeichnung (eigene Zeile, NULL Breite
          in der vermessenen Kopfbandzeile). Ohne Serverauskunft rendert sie nichts. */}
      <ExternStatus />
      <header
        ref={bandRef}
        data-testid="kopfband"
        className="kw-kopfband relative flex h-[56px] shrink-0 items-center gap-9 bg-ink px-8 text-white"
        style={schmalerAbstand}
      >
        {/* ==========================================================================================
          E2E-017 · JOB 3525 — DER SCHMALE KOPF TRÄGT EIN WORT, NICHT NUR EIN ZEICHEN.
          ==========================================================================================
          Bis JOB 3525 stand hier ein `grid h-9 w-9`-Kästchen mit dem Hamburger und einem
          `aria-label`. Wer sieht, sah nichts; wer hört, hörte „Menü öffnen". Genau diese Hälfte hat
          Pedi gefehlt. Jetzt steht das Wort DA — und es ist ein eigener, kurzer Schlüssel
          (`topbar.menuShort`, de/en/nl), nicht der Satz „Menü öffnen": eine Beschriftung ist ein
          Name, keine Aufforderung.

          DAS `aria-label` BLEIBT „Menü öffnen" und behält damit die Handlung im zugänglichen Namen.
          Es ENTHÄLT das sichtbare Wort („Menü" in „Menü öffnen", „Menu" in „Open menu") — die
          Bedingung von WCAG 2.5.3 „Label in Name", die ein Sprachbediener braucht, um „Klick Menü"
          sagen zu können. Ein `aria-label`, das das sichtbare Wort NICHT enthielte, wäre hier der
          eigentliche Fehler; der Test hält beides zusammen (Fall A).

          `shrink-0`: der Knopf gibt keinen Platz ab — er ist auf dem unteren Band der einzige Weg
          in die Navigation. `-ml-3` und `h-9` sind unverändert, die Kopfbandhöhe von 56 px bleibt
          damit unberührt (im Browser gemessen, Fall L1). */}
        {narrow ? (
          <button
            type="button"
            ref={menuButtonRef}
            data-testid="kopfband-menue"
            aria-label={t("topbar.openMenu")}
            onClick={() => onOpenMenu?.()}
            className="kw-kopfband-menue -ml-3 flex h-9 shrink-0 items-center gap-1.5 rounded-btn px-1.5 text-hairline hover:text-white"
          >
            <Menu size={20} aria-hidden="true" />
            <span className="text-[13px] leading-none">{t("topbar.menuShort")}</span>
          </button>
        ) : null}
        <Logo />
        {/* JOB 3605: schmal steht hier NICHTS mehr. Bis dahin zog `KopfbandPunkteSchmal` auf dem Band
          760–899 px „Meine Entwürfe" allein neben das Logo; Pedi hat am 11.09. genau das als
          Sonderstellung beanstandet. Die Navigation wohnt schmal vollständig hinter dem
          beschrifteten Menü-Knopf. Breit ändert sich nichts. */}
        {/* MAC-03 (Nacharbeit 54): bei eingeblendeter Arbeitsbereichsleiste stehen dieselben
            Bereiche links — hier dann nicht ein zweites Mal. Suche, „Seite finden“ (⌘K), Meldungen,
            Zahnrad und Konto bleiben im Kopfband. */}
        {narrow || leisteSichtbar ? null : <KopfbandPunkte nachsatz={<ArbeitsbereicheMenue />} />}
        {/* FE-002: `flex-1` — die Gruppe nimmt den RESTPLATZ der Zeile. Ob ihre Griffe darin passen,
            misst `useKopfbandStufe` im Browser und setzt `data-stufe` (0–3); was eine Stufe
            ausblendet, steht in index.css. `justify-end` hält die Gruppe rechts. */}
        <div
          ref={gruppeRef}
          data-bauform={narrow ? "schmal" : "breit"}
          data-stufe="0"
          className="kw-kopfband-rechts ml-auto flex min-w-0 flex-1 items-center justify-end gap-1.5 min-[1280px]:gap-4"
        >
          {/* ==========================================================================================
            JOB 3503 · TEIL 3b — „GEHE ZU …" STEHT OBEN, NICHT NUR HINTER DEM ZAHNRAD.
            ==========================================================================================
            Pedi (10.09. 06:48 über Codex): „Gehe zu" soll ebenfalls direkt sichtbar oben im Kopfband
            stehen, nicht nur hinter dem Zahnrad. Der vorhandene Tastaturweg bleibt und soll
            erkennbar bleiben.

            ES IST DERSELBE EINSTIEG, KEIN ZWEITER: gerufen wird das Fensterereignis
            `open-command-palette`, das `shell/CommandPalette.tsx` seit langem hört und das die Zeile
            im Zahnrad-Menü (`ZahnradMenue.tsx`, `schnellnavigation`) schon benutzt. Hier entsteht
            KEINE zweite Palette, keine zweite Trefferliste und keine zweite Namensregel — nur ein
            zweiter Griff an dieselbe Fläche. Auch die Beschriftung ist die vorhandene
            (`menue.schnellnavigation`, de/en/nl), und das Kürzel steht als „⌘K" da, zeichengleich
            mit der Zahnrad-Zeile.

            DIE TASTENKOMBINATION BLEIBT ERKENNBAR und sie bleibt der eigentliche Weg: der Knopf
            NENNT sie, er ersetzt sie nicht. ⌘K/Strg+K hängt unverändert am Fenster-Zuhörer in
            `CommandPalette.tsx` — dieser Knopf fasst ihn nicht an.

            `shrink-0`: der Knopf gibt keinen Platz ab. Das Suchfeld daneben ist schrumpffähig und
            trägt bei 1280 px unverändert seine gemessenen 260 px (Zielbild V12).

            SCHMAL, SEIT JOB 3525: der Knopf steht auf dem OBEREN schmalen Band (760–899 px)
            ebenfalls hier — er ist einer der beiden Wege, die Pedi am 10.09. gesucht hat. Seit
            JOB 3605 ist er dort das EINZIGE, was oben steht: die Navigationspunkte sind ins Menü
            gewandert, er nicht, weil er keiner ist (§3.3 jenes Auftrags). Nur
            unter 760 px entfällt er, und dann führt die Beschriftung des Menü-Knopfes dorthin: die
            Zeile „Gehe zu …" steht unverändert im Zahnrad-Menü, das der Drawer mitträgt
            (`DrawerMenue.tsx`, `ZahnradEintraege`). Ein zweiter Bau entsteht dadurch nicht — es ist
            derselbe Knopf, nur eine Bedingung weiter. */}
          {/* FE-002: „Gehe zu …" heißt jetzt „Seite finden" — dieselbe Palette, dasselbe Kürzel,
            aber ein Name, der sagt, WAS gefunden wird (Seiten, nicht Wissen). In der breiten Bauform
            (`data-bauform="breit"` an der Gruppe) tritt er zurück, wenn die Zeile eng wird
            (Begründung oben, Block FE-002; Regel in index.css). Schmal (760–899 px) bleibt er, wie
            JOB 3525 ihn gestellt hat. */}
          {nurMenue ? null : (
            <button
              type="button"
              data-testid="kopfband-gehezu"
              aria-label={t("fe002.seiteFindenLabel")}
              title={t("fe002.seiteFindenLabel")}
              onClick={() => window.dispatchEvent(new Event("open-command-palette"))}
              className="kw-kopfband-gehezu flex shrink-0 items-center gap-2 whitespace-nowrap rounded-[9px] border border-hairline/25 px-2.5 py-[6px] text-[13px] leading-normal text-hairline outline-none hover:border-hairline/50 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
            >
              <span>{t("fe002.seiteFinden")}</span>
              {/* R-0987: das Kürzel folgt der Plattform — „⌘K" auf Apple, sonst „Strg+K"/„Ctrl+K"
                (`lib/tastenkuerzel.ts`, dieselbe Quelle wie die Zeile unter „Arbeitsbereiche"). */}
              <span className="rounded-[5px] bg-hairline/15 px-1.5 py-px font-mono text-klein text-hairline">
                {kuerzel}
              </span>
            </button>
          )}
          {/* E2E-017: auf schmalen Breiten entfällt das Suchfeld (die Suche bleibt über die
            Bibliothek erreichbar); Zahnrad und Konto bleiben.
            FE-002: das Feld sagt SICHTBAR, was es durchsucht — „Wissen suchen" statt „Suchen" —,
            und der Name für Vorlesewerkzeuge ist dasselbe Wort (WCAG 2.5.3); der Zeigehinweis
            nennt zusätzlich die Bibliothek als Ort. Es schrumpft bis 140 px, nicht darunter; wird es
            enger, zeigt Stufe 3 die Lupe mit dem Wort „Wissen suchen" darunter (zweizeilig) — ein
            Klick darauf öffnet die Wissenssuche der Bibliothek. */}
          {narrow ? null : (
            <form
              onSubmit={submitSearch}
              title={t("topbar.search")}
              className="kw-kopfband-suche flex w-[260px] min-w-[140px] shrink items-center gap-2 rounded-[9px] bg-surface px-3 py-[7px] text-[13px] text-muted-2 focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-brand"
            >
              <button
                type="submit"
                aria-label={t("fe002.wissenSuchen")}
                className="flex shrink-0 items-center gap-1.5 text-muted-2 hover:text-text"
              >
                <Search size={15} strokeWidth={1.8} aria-hidden="true" />
                <span
                  data-testid="kopfband-wissen-suchen-kurz"
                  className="kw-kopfband-suche-kurz w-min text-left text-[11px] font-medium leading-[12px]"
                >
                  {t("fe002.wissenSuchen")}
                </span>
              </button>
              <input
                type="search"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder={t("fe002.wissenSuchen")}
                aria-label={t("fe002.wissenSuchen")}
                data-testid="kopfband-wissen-suchen"
                className="w-full min-w-0 bg-transparent text-[13px] leading-normal text-text outline-none placeholder:text-muted-2"
              />
            </form>
          )}
          <ZahnradMenue />
          <MeldungenUndKonto />
        </div>
        {/* R-0599: die KI-Lage, dauerhaft und für jede Rolle — ausserhalb des Flusses der Zeile
            (`relative` am Band oben), damit sie keine gemessene Breite kostet. Begründung in
            `KiLageZeile.tsx`. */}
        <KiLageZeile />
      </header>
    </>
  );
}

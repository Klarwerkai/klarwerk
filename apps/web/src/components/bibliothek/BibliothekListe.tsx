import { Images, Languages, Search, Trash2 } from "lucide-react";
import { type ReactNode, type UIEvent, useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { CONF_TONE_CLASS, type ConfidentialityTone } from "../../lib/confidentiality";
import type { KoPreviewSource } from "../../lib/koPreview";
import { useLesevariante } from "../../lib/lesevariante";
import { statusSchluessel } from "../../lib/wissensstatus";
import { leerzustandsRahmen } from "../EmptyStateCtas";
import { KoSummaryDisclosure } from "../KoSummaryDisclosure";
import { bindungsText } from "../LesevarianteHinweis";
import { Button, cx } from "../ui";
import { BIB_SEGMENTE, type BibSegment, type ZustandsTon, amListenende } from "./zustand";

// ==================================================================================================
// JOB 3063 · H4 — DIE LINKE SPALTE: SUCHEN, EINGRENZEN, WÄHLEN. MEHR STEHT HIER NICHT.
// ==================================================================================================
//
// Maßstab ist `design/klarwerk/Bibliothek.dc.html` Z.37-100: 380 px breit, weiß, rechte Haarlinie;
// oben Suchfeld und Umschalter, darunter die Einträge als Punkt + Titel + eine Meta-Zeile, unten der
// Zähler. Jede Zahl dieser Datei wird in `tests/design/zielbild-h4-bibliothek.test.ts` an der
// GEBAUTEN Seite in Chromium gegen genau diese Vorlage gemessen — nicht hier behauptet.
//
// ZUSTANDSMODELL (Auftrag §9), und es ist der Grund für die `null`-fähige Zahl unten:
//   laden   → leere Spalte OHNE Text (ein „Lädt …" wäre der Erklärsatz, den diese Seite loswird)
//   leer    → EIN Satz plus ein Knopf
//   Fehler  → EIN Satz plus „Erneut versuchen"
//   pausiert → EIN Satz über die VERBINDUNG plus die Zusage, dass es von selbst weitergeht. Kein
//             Leerzustand: offline wird gar nicht gerufen, und ein Leerzustand behauptete dann ein
//             Ergebnis, das niemand geholt hat (JOB 3099 · Q6c). Kein Knopf: der Abruf ist
//             angehalten, nicht gescheitert (JOB 3531 · Q6d, s. den Zweig unten)
//   Zähler  → NUR nach erfolgreichem frischem Abruf eine Zahl; sonst „–". Ein Zähler aus altem
//             Cache behauptete Aktualität, die niemand geprüft hat.

// Der Punkt links: der Zustand als Farbe UND als Wort in der Meta-Zeile daneben, nie nur als Farbe.
const PUNKT_TON: Record<ZustandsTon, string> = {
  pos: "bg-trust-pos-fill",
  warn: "bg-trust-warn-fill",
  crit: "bg-trust-crit-fill",
};

export interface BibZeile {
  art: "eintrag";
  id: string;
  titel: string;
  // „Bereich · Zustand" — genau die zwei Angaben der Vorlage, aus `ko.category` und `status.*`.
  bereich: string;
  zustandWort: string;
  ton: ZustandsTon;
  // JOB 3034: die Vertraulichkeitsstufe im Klartext, auch die fehlende — s. `vertraulichkeitsAuskunft`.
  stufe: { labelKey: string; tone: ConfidentialityTone };
  // ================================================================================================
  // JOB 3488 · BIBLIOTHEK-VORSCHAU-AUFKLAPPER — DIE QUELLE DES VORSCHAUTEXTES, MEHR NICHT.
  // ================================================================================================
  // Der Aufklapper der Zeile liest AUSSCHLIESSLICH, was der Aufrufer hier hereinreicht; gekürzt wird
  // an der einen vorhandenen Stelle (`lib/koPreview.ts`, `koPreviewText`), nicht hier. Das Feld ist
  // optional, weil eine Zeile ohne Kernaussage schlicht keinen Aufklapper bekommt — kein leerer
  // Kasten, kein erfundener Text (`KoSummaryDisclosure.tsx:50-53` gibt dann `null` zurück).
  mitBildern?: boolean;
  vorschau?: KoPreviewSource;
}

// D-BIB: die Untergruppen-Ansicht überlebt als Zwischenüberschrift in derselben Liste (vorher
// aufklappbare Karten). Ohne gewählte Untergruppe kommt keine einzige davon vor — die Vorlage bleibt.
export interface BibGruppenkopf {
  art: "gruppe";
  id: string;
  titel: string;
  anzahl: number;
}

export type BibListenPosten = BibZeile | BibGruppenkopf;

// ==================================================================================================
// JOB 3335 · UX-21 — WIE BREIT DIE LISTE IST, STEHT HIER. NUR HIER.
// ==================================================================================================
//
// Bis zu diesem Auftrag hielt diese Datei die 380 px der Vorlage bedingungslos fest, und die Fläche
// darüber überschrieb sie schmal per Nachfahren-Selektor auf die Marke dieser Liste — ein
// Fremdgriff, dessen Kommentar selbst sagte, er sei nur der Weg, „ohne die Datei anzufassen".
// Jetzt sagt die Fläche der Liste, in welcher LAGE sie steht, und die Liste kleidet sich selbst:
//   spalte    → neben dem Bericht, 380 px, rechte Haarlinie (Desktop; die Vorlage, gemessen in
//               `tests/design/zielbild-h4-bibliothek.test.ts` V1/D1)
//   allein    → sie trägt die Fläche, volle Breite (Telefon; Tablet ohne gewählten Bericht)
//   darueber  → das Lese-Tablet mit ausgeklappter Liste: 380 px als Schublade ÜBER dem Bericht,
//               links, mit Schatten nach rechts, bis zum unteren Rand der Fläche (die gibt dafür
//               `relative` und ihre feste Höhe, in der die Spur unten rollt) — und UNTER der
//               haftenden Leiste des Berichts (`top-12` = deren Höhe `h-12`, `BibliothekFlaeche.tsx`),
//               damit Rückweg und Schalter frei liegen und bedienbar bleiben. Der Bericht weicht
//               nicht — sonst stünde er wieder in den 356 px von N-0044.
// Die Fläche entscheidet, OB die Liste steht (`zeigeListe`); hier steht, WIE BREIT und WO.
//
// DREI FLACHE KONSTANTEN UND EINE ENTSCHEIDUNG DAZWISCHEN — nicht ein Nachschlagen `TABELLE[lage]`:
// der Klassensammler (`tests/app/mega47-modale-flaechen-sammler.test.tsx`, JOB 1181) liest flache
// Konstanten vollständig auf; offen bleibt allein die Wahl (dieselbe Bauform wie
// `cx(STAND_ZEILE, … ? STAND_GESTOERT : STAND_RUHIG)`, JOB 3135). Ein berechneter Klassenname
// wäre ihm ein dritter, stiller Zustand (Auflage aus JOB 3267).
type BibListenLage = "spalte" | "allein" | "darueber";
const LAGE_SPALTE = "w-[380px] shrink-0";
const LAGE_ALLEIN = "w-full";
const LAGE_DARUEBER =
  "absolute bottom-0 left-0 top-12 z-20 w-[380px] shadow-[8px_0_24px_rgba(14,22,38,0.12)]";

// ==================================================================================================
// JOB 3362 · LESEVARIANTE-FLAECHEN — DER ZEILENTITEL STEHT IN DER LESESPRACHE.
// ==================================================================================================
//
// Liegt für dieses Wissensobjekt eine Leseübersetzung in der Oberflächensprache vor, trägt die Zeile
// den übersetzten Titel — mit derselben Kennzeichnung wie überall sonst („Übersetzung · Original:
// Englisch"). Die ENTSCHEIDUNG darüber fällt nicht hier, sondern an der einen Stelle aus JOB 3326
// (`lib/lesevariante.ts`, `useLesevariante` → `anzuzeigendeVariante`): andere Sprache als das
// Original, Variante vorhanden — sonst `undefined`, und dann steht das Original ohne jeden Hinweis
// da. Diese Datei zeichnet nur, sie entscheidet nichts.
//
// WARUM DIE KURZFORM UND NICHT DER BAUSTEIN `LesevarianteHinweis`: der Baustein trägt seinen
// Umschalter „Original anzeigen" als eigenen `<button>`, und dieser Umschalter gehört in den
// ZEILENKNOPF hinein — dort, wo der Titel steht, den er umschaltet. Ein Knopf im Knopf ist im DOM
// nicht erlaubt und mit der Tastatur nicht erreichbar. Die Zeile trägt die Kennzeichnung deshalb als
// reinen Text — in DERSELBEN Bauform wie die Kurzvorschau (`KoSummaryDisclosure.tsx:75-84`), mit
// denselben Schlüsseln aus JOB 3326 und ohne einen zweiten Wortlaut. Der Weg zum Original ist die
// Lesefläche rechts, die den vollen Baustein samt Umschalter zeigt.
//
// JOB 3488 — DIE ALTE BEGRÜNDUNG „die Zeile IST ein `<button>`" GILT SO NICHT MEHR und ist deshalb
// hier nachgeführt: die Zeile ist seit dem Vorschau-Aufklapper ein BLOCK aus Zeilenknopf und
// Umschalter als GESCHWISTER (s. unten am Markup). Was bleibt, ist die Regel selbst — ein Knopf in
// einem Knopf entsteht nicht. Für die Lesevariante ändert das nichts: ihr Umschalter säße nicht
// neben dem Titel, sondern müsste ihn ersetzen, und dafür ist die Lesefläche der Ort.
//
// DAS ORIGINAL BLEIBT WAHRHEIT, und zwar messbar: `title=` am Titel führt weiter den ORIGINALtitel
// (der Werkzeugtipp an der abgeschnittenen Zeile), und Suche, Reihung und Gruppierung entstehen
// unverändert in `BibliothekFlaeche.tsx` aus `ko.title` — diese Datei bekommt `posten` fertig
// gereicht und ändert daran nichts.
function ZeilenTitel({ zeile, gewaehlt }: { zeile: BibZeile; gewaehlt: boolean }): JSX.Element {
  const { t } = useTranslation();
  const variante = useLesevariante(zeile.id);
  // Eine Variante OHNE Titel ist für diese Zeile keine: dann steht das Original da, ohne
  // Kennzeichnung. Ein leerer Titel mit dem Vermerk „Übersetzung" wäre die Behauptung einer
  // Übersetzung, die man nicht lesen kann.
  const uebersetzt = variante && variante.title.trim().length > 0 ? variante : undefined;
  // Dieselbe Regel wie im Hinweis-Baustein (`LesevarianteHinweis.tsx:32-37`): der Sprachname kommt
  // aus der Übersetzungsfläche; ein unbekannter Code wird als Code gezeigt und nicht erfunden.
  const sprachname = (code: string): string => {
    const schluessel = `lesevariante.sprache.${code}`;
    const name = t(schluessel);
    return name === schluessel ? code.toUpperCase() : name;
  };
  // Peter Nr. 20: die Zeile sagt sichtbar „Maschinelle Lesehilfe"; Originalquelle und Fassung
  // stehen als Werkzeugtipp (`bindungsText`) — der volle Baustein steht in der Lesefläche rechts.
  const kennzeichnung = uebersetzt
    ? t("lesevariante.badge.uebersetzung", { sprache: sprachname(uebersetzt.originalLanguage) })
    : "";
  return (
    <>
      <span
        data-bib-text="zeile-titel"
        title={zeile.titel}
        className={cx(
          "block truncate text-[14px] text-text",
          gewaehlt ? "font-semibold" : "font-medium",
        )}
      >
        {uebersetzt ? uebersetzt.title : zeile.titel}
      </span>
      {uebersetzt ? (
        <span
          data-testid="bib-zeile-uebersetzung"
          title={bindungsText(uebersetzt, t)}
          className="flex items-center gap-1 text-[11px] font-semibold text-muted-2"
        >
          <Languages size={12} aria-hidden="true" className="shrink-0" />
          {kennzeichnung} · {t("lesevariante.kurzMaschinell")}
        </span>
      ) : null}
    </>
  );
}

// ================================================================================================
// R-1006 (K16) — KOMPAKTE LISTE (STANDARD) ODER KARTEN, UND MEHRFACHAUSWAHL VON ZEILEN.
// ================================================================================================
// Beides ist eine Darstellung DERSELBEN Treffer: dieselben Posten, dieselbe Reihenfolge, derselbe
// Zeilenknopf mit `data-testid="bib-zeile"` (fremder Code fokussiert und rollt ihn). Die Liste
// bleibt Vorgabe; in der Liste ändert sich ohne Umschalten kein Pixel (H4-Zeilenmaße V10/V11).
// Die Mehrfachauswahl ist ein eigener Zustand neben der EINEN geöffneten Zeile (`gewaehlt`) — ein
// Häkchen öffnet nichts, und das Öffnen setzt kein Häkchen.
export const BIB_ANSICHTEN = ["liste", "karten"] as const;
export type BibAnsicht = (typeof BIB_ANSICHTEN)[number];

export interface BibMarkierung {
  readonly ids: ReadonlySet<string>;
  readonly onUmschalten: (id: string) => void;
  readonly onLeeren: () => void;
}

// ================================================================================================
// R-0959 · LÖSCHEN DIREKT AUS DER TREFFERLISTE — DIE LISTE ZEICHNET, DIE FLÄCHE ENTSCHEIDET.
// ================================================================================================
// Bis v0.9.32 trug die Trefferzeile einen Papierkorb mit Inline-Rückfrage (SCRUM-401, Layout
// SCRUM-419). Beim Umbau zur Fläche (JOB 3063) ist er weggefallen, ohne in der Umzugstabelle von
// `BibliothekFlaeche.tsx` aufzutauchen; gelöscht wurde seitdem nur noch über das „…"-Menü des
// GELESENEN Eintrags. Hier steht er wieder — als Geschwister des Zeilenknopfs (kein Knopf im Knopf).
//
// DIE RÜCKFRAGE IST EINE RUHIGE ZEILE UNTER DEM TREFFER, KEIN DIALOG: sie steht genau dort, wo
// geklickt wurde (der Befund aus JOB 3637 — eine Rückfrage ausserhalb des Blicks „tut nichts" —
// kann hier baulich nicht entstehen), sie sperrt den Rest der Liste nicht, und sie nimmt die
// Bauform der Prüfliste auf (Frage · Behalten · Ja, löschen; `pages/Validation.tsx`). Die Liste
// kennt weder Rechte noch Aufruf: `darf`, `laeuft` und `fehler` kommen von der Fläche.
export interface BibZeilenLoeschen {
  /** Darf der angemeldete Mensch DIESEN Beitrag löschen? Ohne Recht kein Papierkorb. */
  readonly darf: (id: string) => boolean;
  /** Die Zeile, deren Rückfrage gerade offen ist — höchstens eine. */
  readonly offen: string | null;
  /** Der Löschaufruf läuft: beide Knöpfe der Rückfrage sind gesperrt. */
  readonly laeuft: boolean;
  /** Der Grund eines ECHTEN Fehlschlags (nicht 404), am Bedienort; sonst `null`. */
  readonly fehler: string | null;
  readonly onFragen: (id: string) => void;
  readonly onBehalten: () => void;
  readonly onLoeschen: (id: string) => void;
}

export function BibliothekListe({
  q,
  onQ,
  eingegrenzt,
  ortszeile,
  segment,
  onSegment,
  menues,
  posten,
  gewaehlt,
  onWaehle,
  laedt,
  fehler,
  pausiert,
  hinweis,
  onErneut,
  gesamt,
  onNachladen,
  leerAktion,
  leerRaum,
  leerFilter = null,
  lage,
  ansicht = "liste",
  markierung = null,
  antwort = null,
  loeschen = null,
}: {
  q: string;
  onQ: (wert: string) => void;
  // JOB 3788: Hat der Mensch die Trefferliste irgendwie eingegrenzt — Suchwort, Facette, Zeitraum,
  // Umschalter, Gruppierung oder Geltungsbereich? Der Aufrufer weiss es (er hält alle sechs
  // Zustände), die Liste nicht; sie wertet die Antwort nur im Leerzweig aus (`:413`) und entscheidet
  // damit, ob dort die Aussage über den BESTAND oder die über die AUSWAHL steht.
  eingegrenzt: boolean;
  // JOB 381 · `P-1`: die Ortszeile — WORIN gerade gesucht wird. Sie steht ÜBER dem Suchfeld, weil
  // sie den Bestand benennt, auf den sich Suche, Umschalter und Menüs beziehen; die Tabreihenfolge
  // folgt damit der Leserichtung (`R-17`/`A-9`). Der Aufrufer baut sie, die Liste gibt ihr den Ort.
  ortszeile: ReactNode;
  segment: BibSegment;
  onSegment: (wert: BibSegment) => void;
  // Die drei Menüs der Kopfzeile („…", „Bereich", „Filter") — sie kennen die Filterlogik, die
  // Liste kennt sie nicht.
  menues: { punkte: ReactNode; bereich: ReactNode; filter: ReactNode };
  posten: readonly BibListenPosten[];
  gewaehlt: string | null;
  onWaehle: (id: string) => void;
  laedt: boolean;
  fehler: boolean;
  // JOB 3099: der Abruf ist offline ANGEHALTEN und hat für diese Suche NICHTS VORZUZEIGEN. Weder
  // ein Laden noch ein Fehler — und deshalb erst recht kein Ergebnis. Der Aufrufer bildet die Lage
  // (`BibliothekFlaeche.tsx:1424`, `angehalten(query) && (query.data === undefined ||
  // query.data.length === 0)`); die Liste wertet sie nur aus.
  //
  // JOB 3531 — ES SIND ZWEI QUELLEN DERSELBEN LAGE, nicht eine: „noch keine Antwort" (`undefined`)
  // UND der LEERE Zwischenspeicher. Ein einmal erfolgreich geholtes `[]` trägt die Aussage „es gibt
  // nichts" nur so lange, wie sie nachgeprüft werden kann; offline kann sie das nicht. Die ältere
  // Fassung dieses Satzes nannte nur die erste Quelle und war damit unvollständig (Codex an
  // JOB 3531, `archiv/3531/runde-1/ben.md:31`).
  pausiert: boolean;
  // Nur im Fall gesetzt: der Auffrischungs-Hinweis über dem Bestand, den der Aufrufer baut
  // (`AUFFRISCHUNG_HINWEIS_MARKE`, eine Bauform für Liste UND Lesefläche).
  hinweis: ReactNode;
  onErneut: () => void;
  // `null` = kein frischer erfolgreicher Abruf ⇒ die Fläche zeigt „–" statt einer Zahl.
  gesamt: number | null;
  onNachladen: () => void;
  // Ein Knopf im Leerzustand (Erfassen) — die Rolle entscheidet der Aufrufer.
  leerAktion: ReactNode;
  // R-0446: WORIN nichts gefunden wurde (und ggf. der Weg in den anderen Bestand). Steht nur unter
  // „Nichts gefunden." — der Bestandssatz „Noch keine Einträge." braucht keinen Suchraum.
  leerRaum: ReactNode;
  // SPEICHERN-ERHOLUNG (Ausbauliste Punkt 6): WELCHE Filter den Nulltreffer verursachen und der
  // direkte Weg, sie zurückzusetzen. Der Aufrufer kennt die Filter (s. `menues`); die Liste gibt
  // ihnen nur den Ort unter „Nichts gefunden.". `null` = kein aktiver Filter, dann steht nichts da.
  leerFilter?: ReactNode;
  // JOB 3335: die Lage auf der Fläche — s. `LAGE_KLASSE` oben. Der Aufrufer weiss, welches Band
  // gilt; diese Datei weiss, wie breit sie darin ist.
  lage: BibListenLage;
  // R-1006: Darstellung der Treffer (Vorgabe Liste) und — nur im Auswahlmodus gesetzt — die
  // Mehrfachauswahl. Beide optional: ohne sie zeichnet die Liste exakt wie bisher.
  ansicht?: BibAnsicht;
  markierung?: BibMarkierung | null;
  // R-0429 Slice 2: der Antwortbereich „Von der KI verdichtet" (`BibliothekAntwort.tsx`). Er steht
  // ÜBER den Treffern und getrennt von ihnen; der Aufrufer setzt ihn nur, solange gesucht wird.
  antwort?: ReactNode;
  // R-0959: der Papierkorb je Treffer samt ruhiger Rückfrage. Ohne ihn zeichnet die Liste keinen.
  loeschen?: BibZeilenLoeschen | null;
}): JSX.Element {
  const { t } = useTranslation();
  const spur = useRef<HTMLDivElement | null>(null);

  // Nachladen beim Scrollen ans Ende — und einmal nach dem Zeichnen, falls die sichtbaren Zeilen
  // die Spalte gar nicht füllen (dann gäbe es nie ein Scroll-Ereignis und der Rest bliebe unsichtbar).
  useEffect(() => {
    const el = spur.current;
    if (el && !laedt && !fehler && amListenende(el)) {
      onNachladen();
    }
  });

  // R-0959: öffnet sich die Rückfrage einer Zeile, geht der Fokus auf „Behalten" — der bewahrende
  // Knopf, damit ein versehentliches Enter nichts löscht. Schliesst sie über „Behalten", kehrt er
  // auf den Papierkorb derselben Zeile zurück, statt im Nichts zu landen. Gesucht wird über die
  // Marken in der Spur; die Liste hält dafür keinen Ref je Zeile. Die Kennung wird am Attribut
  // verglichen und nicht in den Selektor geschrieben — sie ist eine fremde Zeichenkette, und
  // `CSS.escape` ist nicht überall da (dieselbe Vorsicht wie `MehrAbschnitte.tsx`).
  const zeileLoeschbar = (id: string): boolean => loeschen?.darf(id) ?? false;
  const offeneLoeschung = loeschen?.offen ?? null;
  const vorherOffen = useRef<string | null>(null);
  useEffect(() => {
    const el = spur.current;
    const vorher = vorherOffen.current;
    vorherOffen.current = offeneLoeschung;
    if (!el || vorher === offeneLoeschung) {
      return;
    }
    const zuZeile = (marke: string, id: string): HTMLElement | undefined =>
      [...el.querySelectorAll<HTMLElement>(`[data-testid="${marke}"]`)].find(
        (k) => k.dataset.bibId === id,
      );
    if (offeneLoeschung !== null) {
      zuZeile("bib-zeile-loeschen-rueckfrage", offeneLoeschung)
        ?.querySelector<HTMLElement>("[data-zeile-behalten]")
        ?.focus();
    } else if (vorher !== null) {
      zuZeile("bib-zeile-loeschen", vorher)?.focus();
    }
  }, [offeneLoeschung]);

  const beiScroll = (e: UIEvent<HTMLDivElement>): void => {
    if (amListenende(e.currentTarget)) {
      onNachladen();
    }
  };

  const eintraege = posten.filter((p): p is BibZeile => p.art === "eintrag");

  return (
    <div
      // Die Kennung ist das Ziel von `aria-controls` am Schalter „Trefferliste" der Fläche
      // (JOB 3335): der Schalter sagt damit, WELCHEN Bereich er ein- und ausklappt.
      id="bib-liste"
      data-testid="bib-liste"
      data-lage={lage}
      className={cx(
        "flex flex-col border-r border-hairline bg-surface",
        lage === "spalte" ? LAGE_SPALTE : lage === "allein" ? LAGE_ALLEIN : LAGE_DARUEBER,
      )}
    >
      <div className="flex flex-col gap-2.5 px-4 pb-2.5 pt-4">
        {ortszeile}
        <div className="flex items-center gap-2">
          <div
            data-testid="bib-suchfeld"
            className="flex min-w-0 flex-1 items-center gap-2 rounded-btn border border-hairline bg-page px-3 py-2"
          >
            <Search size={15} strokeWidth={1.8} aria-hidden className="shrink-0 text-muted" />
            <label htmlFor="bib-suche" className="sr-only">
              {t("lib.searchLabel")}
            </label>
            <input
              id="bib-suche"
              type="search"
              value={q}
              onChange={(e) => onQ(e.target.value)}
              placeholder={t("lib.searchLabel")}
              data-testid="bib-suche"
              // WCAG 1.4.3 (Audit nacharbeit-6): das Mockup-Grau #9AA2B1 maß als Platzhalter auf der
              // Seitenfläche 2,3–2,4:1. Wie auf Start und Fragen (zielbild-h5) nimmt das Produkt
              // Tinte-2 (`muted`), die in beiden Themen ≥ 4,5:1 erreicht.
              className="min-w-0 flex-1 bg-transparent text-[13px] text-text outline-none placeholder:text-muted"
            />
          </div>
          {menues.punkte}
        </div>
        <div className="flex items-center justify-between gap-2">
          {/* Ein echtes `fieldset` statt `role="group"` — die im Haus getroffene Entscheidung
              (`RichTextEditor.tsx:1826`): die Gruppe bekommt ihren
              Namen aus dem Element plus `aria-label`, nicht aus einem ARIA-Nachbau. */}
          <fieldset
            data-testid="bib-segment"
            aria-label={t("lib.segment.label")}
            className="flex rounded-btn border-0 bg-[#EEEAE3] p-0.5"
          >
            {BIB_SEGMENTE.map((s) => {
              const aktiv = segment === s;
              return (
                <button
                  key={s}
                  type="button"
                  aria-pressed={aktiv}
                  data-testid={`bib-segment-${s}`}
                  onClick={() => onSegment(s)}
                  className={cx(
                    "rounded-[7px] px-[14px] py-1.5 text-[13px] outline-none",
                    aktiv
                      ? "bg-surface font-semibold text-text shadow-[0_1px_2px_rgba(14,22,38,0.08)]"
                      : "text-muted",
                  )}
                >
                  {s === "alle" ? t("lib.segment.alle") : t(statusSchluessel(s))}
                </button>
              );
            })}
          </fieldset>
          <div className="flex shrink-0 items-center gap-1">
            {menues.bereich}
            {menues.filter}
          </div>
        </div>
      </div>

      {antwort}

      {/* JOB 3063 R6: der Hinweis „Stand von <Zeit> · Auffrischung fehlgeschlagen" — die zweite
          Hälfte der Zusage aus REGELN §7 und Auftrag §9. Die Zeilen bleiben stehen (dafür sorgt
          `fehler` in der Fläche), und HIER steht, dass sie nicht mehr frisch sind. Er steht über
          der Liste und nicht im Fuss, damit der Fuss weiter genau EINE Angabe trägt: den Zähler,
          der in derselben Lage „–" zeigt. Ohne den Fall ist hier nichts. */}
      {hinweis ? <div className="px-4">{hinweis}</div> : null}

      {/* R-1006: im Auswahlmodus sagt eine Zeile, wie viele Treffer markiert sind, und hebt die
          Auswahl auf. Ohne Auswahlmodus steht hier nichts. */}
      {markierung ? (
        <div
          data-testid="bib-auswahl-leiste"
          className="flex items-center justify-between gap-2 border-b border-hairline-soft px-4 py-1.5 text-[12px] text-muted"
        >
          <span data-testid="bib-auswahl-anzahl">
            {t("lib.auswahl.anzahl", { count: markierung.ids.size })}
          </span>
          <button
            type="button"
            data-testid="bib-auswahl-leeren"
            disabled={markierung.ids.size === 0}
            onClick={markierung.onLeeren}
            className="rounded-btn px-1.5 py-0.5 font-semibold text-text hover:bg-hairline-soft disabled:opacity-45"
          >
            {t("lib.auswahl.leeren")}
          </button>
        </div>
      ) : null}

      {/* ==========================================================================================
          JOB 3531 · Q6d — OFFLINE SAGT DIE LISTE, WAS MIT IHR IST. NICHTS ÜBER DEN BESTAND.
          ==========================================================================================
          HIER STAND BIS JOB 3531 NICHTS. Der Zweig `pausiert` war seit JOB 3099 aus dem
          Leerzustand ausgenommen (zu Recht — s. den Leerzweig in der Spur), und an seine Stelle trat
          Schweigen: eine leere Fläche, aus der niemand ablesen kann, ob gesucht wurde, ob es nichts
          gibt oder ob die Verbindung fehlt.

          WAS DER SATZ SAGEN DARF UND WAS NICHT: Er ist eine Aussage über die MASCHINE („ohne
          Verbindung kann gerade nicht gesucht werden"), nie eine über den Bestand. Offline geht
          gar kein Ruf hinaus — über Treffer weiss diese Fläche nichts, und genau das steht da.
          Dazu die Zusage, dass es von selbst weitergeht (N-0036): der Abruf ist ANGEHALTEN, nicht
          gescheitert. Deshalb entsteht hier auch KEIN Knopf — ein „Erneut versuchen" wäre eine
          Handlung ohne Wirkung; der Wiederholungsknopf bleibt, wo er hingehört, im Zweig `fehler`.
          Der Suchtext bleibt unangetastet im Feld (`q` oben), denn die Suche läuft mit dem Netz von
          selbst weiter.

          AUFTRAG gesamt-suchfehler (N-0036 „für assistive Technik ankündigen"): bis hierher stand der
          Block als stummes `<div>` IN der Spur; die Gegenprüfung vom 06.09. fand „keine
          Status-/Alert-/Live-Region". Die Bauform ist die des Hauses (`AuffrischungHinweis.tsx`,
          `MehrAbschnitte.tsx`): ein `<output aria-live="polite">`. Anders als dort steht die Region
          hier IMMER, nur ihr Inhalt hängt an `pausiert` — ein Vorleseprogramm meldet zuverlässig nur
          Änderungen in einer Region, die schon vor der Änderung im Baum stand; eine mit dem Satz
          zusammen eingefügte Region bleibt je nach Programm stumm. Sie steht ÜBER der Spur und nicht
          darin, weil die Spur in der Kartenansicht ein Raster ist und eine leere Region dort eine
          leere Zelle samt Abstand belegen würde. `polite` und nicht `assertive`: der Satz unterbricht
          niemanden beim Tippen, er folgt danach. */}
      <output aria-live="polite" data-testid="bib-offline-ansage" className="block shrink-0">
        {!laedt && !fehler && pausiert ? (
          <span data-testid="bib-offline" className="block px-4 py-3">
            <span className="block text-[12.5px] leading-relaxed text-muted">
              {t("lib.liste.offline")}
            </span>
            <span className="mt-1 block text-[12.5px] leading-relaxed text-muted">
              {t("lib.liste.offlineWeiter")}
            </span>
          </span>
        ) : null}
      </output>

      {/* JOB 3335: die Marke trägt die Rollspur nach aussen — die Fläche merkt sich beim Einklappen
          der Liste (Tablet) deren Rollstand und stellt ihn beim Ausklappen wieder her; dafür muss
          sie das rollende Element finden, ohne seine Klassen zu kennen. */}
      <div
        ref={spur}
        onScroll={beiScroll}
        data-testid="bib-spur"
        data-ansicht={ansicht}
        className={cx(
          "min-h-0 flex-1 overflow-y-auto",
          // Karten: ein Raster, das sich nach der Breite der Spur richtet (schmal eine Spalte).
          ansicht === "karten"
            ? "grid content-start gap-3 p-3 [grid-template-columns:repeat(auto-fill,minmax(220px,1fr))]"
            : "",
        )}
      >
        {/* Laden: keine Zeile, kein Text. Erst wenn etwas feststeht, steht hier etwas. */}
        {fehler ? (
          <div className="px-4 py-3">
            <p className="text-[12.5px] leading-relaxed text-muted">{t("lib.liste.fehler")}</p>
            <button
              type="button"
              onClick={onErneut}
              className="mt-2 rounded-btn border border-hairline px-2.5 py-1 text-[12.5px] font-semibold text-text hover:bg-hairline-soft"
            >
              {t("lib.liste.erneut")}
            </button>
          </div>
        ) : null}
        {/* Der Offline-Satz (Lage `pausiert`) steht seit Auftrag gesamt-suchfehler nicht mehr hier,
            sondern in der Live-Region `bib-offline-ansage` über der Spur — s. die Begründung dort. */}
        {/* ==========================================================================================
            JOB 3099 · Q6c — DER LEERZUSTAND VERLANGT EINEN ERFOLGREICHEN ABRUF.
            ==========================================================================================
            Der Leerzustand ist eine TATSACHENAUSSAGE über den Bestand („gesucht, nichts gefunden")
            samt Angebot, den Eintrag neu zu erfassen. Er darf deshalb nur nach einem erfolgreichen
            Abruf entstehen. Die dritte Lage `pausiert` (offline angehalten) war bis JOB 3099 keiner
            der beiden alten Zweige — und fiel damit in den Leerzweig. Sie hat seit JOB 3531 ihren
            eigenen Zweig (heute die Live-Region `bib-offline-ansage` über der Spur); `!pausiert`
            hält die beiden auseinander, damit nie beide Aussagen zugleich dastehen.

            ==========================================================================================
            JOB 3788 — WELCHER DER ZWEI SÄTZE GILT, ENTSCHEIDET DIE FLÄCHE. NICHT MEHR DAS SUCHFELD.
            ==========================================================================================
            HIER STAND BIS JOB 3788 `q.trim() ? … : …`. Das war die falsche Frage: „Noch keine
            Einträge." ist eine Aussage über den BESTAND, „Nichts gefunden." eine über die AUSWAHL —
            und das Suchfeld ist nur EINE von sechs Wahlen, die die Auswahl einengen. Facetten,
            Zeitraum, Umschalter, Gruppierung und Geltungsbereich zählten nicht mit; wer auf einer
            gefüllten Bibliothek eine trefferlose Abteilung wählte und das Suchfeld leer liess,
            bekam seinen Bestand für leer erklärt (gemessen von JOB 3762,
            `jobs/3762/runde-1/RUECKGABE.md:42`). Der alte Weg ist ERSETZT, nicht ergänzt: `q.trim()`
            entscheidet hier nichts mehr, `q` trägt nur noch das Suchfeld oben (`:281`).

            WARUM DIE LISTE NICHT SELBST RECHNET: die Kopfzeilenmenüs kennen die Filterlogik, diese
            Datei kennt sie nicht (s. `menues` in der Signatur). Der Aufrufer bildet den Ausdruck
            EINMAL (`BibliothekFlaeche.tsx:1238`, `anyFilterActive` — derselbe, an dem „Diese Suche
            merken" hängt) und reicht ihn durch. Ein zweiter Filterbegriff hier wären zwei Wahrheiten
            über dieselbe Sache, die auseinanderlaufen, sobald eine Dimension dazukommt. */}
        {!laedt && !fehler && !pausiert && eintraege.length === 0 ? (
          <div data-testid="bib-leer" className="px-4 py-3">
            <p className="text-[12.5px] leading-relaxed text-muted">
              {eingegrenzt ? t("lib.liste.leerSuche") : t("lib.liste.leer")}
            </p>
            {/* R-0956 (Ben, Nacharbeit 7): der WIRKLICH leere Bestand ordnet in den Wissenskreis ein
                — gemeinsamer Rahmen, ohne zweiten Knopf: der nächste Schritt ist `leerAktion` unten.
                Der eingegrenzte Bestand (Filter/Suche) bekommt sie nicht; dort ist nichts leer. */}
            {eingegrenzt ? null : leerzustandsRahmen(t, "library", [], () => null)}
            {/* Der erste Absatz bleibt der Satz selbst (Tests lesen `bib-leer p`); die Ortsangabe
                folgt als eigener Block darunter. */}
            {eingegrenzt ? (
              <div
                data-testid="bib-leer-raum"
                className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12.5px] leading-relaxed text-muted"
              >
                {leerRaum}
              </div>
            ) : null}
            {eingegrenzt && leerFilter ? (
              <div
                data-testid="bib-leer-filter"
                className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12.5px] leading-relaxed text-muted"
              >
                {leerFilter}
              </div>
            ) : null}
            <div className="mt-2">{leerAktion}</div>
          </div>
        ) : null}
        {posten.map((p) =>
          p.art === "gruppe" ? (
            <div
              key={p.id}
              data-testid="bib-gruppenkopf"
              className="flex items-center gap-2 border-b border-hairline-soft bg-page px-4 py-1.5"
            >
              <span className="min-w-0 flex-1 truncate text-[12px] font-semibold text-text">
                {p.titel}
              </span>
              <span className="shrink-0 text-[11px] text-muted">{p.anzahl}</span>
            </div>
          ) : (
            // ======================================================================================
            // JOB 3488 · DIE ZEILE IST EIN BLOCK: ZEILENKNOPF UND VORSCHAU-UMSCHALTER SIND
            // GESCHWISTER.
            // ======================================================================================
            // Bis hierher war die ganze Zeile EIN `<button>` und damit der einzige Bedienweg — wer
            // wissen wollte, worum es geht, musste den Eintrag öffnen und die Liste verlassen. Der
            // Aufklapper braucht einen zweiten Knopf; ein Knopf IM Knopf ist im DOM nicht erlaubt und
            // mit der Tastatur nicht erreichbar (die Regel oben). Also trägt jetzt ein Block beides
            // nebeneinander. Der alte Aufbau steht nicht als zweiter Zweig daneben, er ist ersetzt.
            //
            // WAS DER BLOCK TRÄGT UND WAS DER KNOPF: gezeichnet werden Auswahlanstrich und
            // Trennlinie GENAU EINMAL, nämlich am Block — sonst stünden zwei Haarlinien
            // übereinander, sobald ein Aufklapper darunter hängt. Der Knopf ERBT beides
            // (`bg-inherit`, `border-inherit`) und behält seine gemessenen Zeilenmaße (12/16 px
            // Polster). Damit misst `tests/design/zielbild-h4-bibliothek.test.ts` V10/V11 an der
            // Zeile weiter genau die Werte, die die Zeile zeigt.
            //
            // WAS AM KNOPF BLEIBEN MUSS, weil fremder Code es liest: `data-testid="bib-zeile"` plus
            // `data-bib-id` an einem FOKUSSIERBAREN Element (`BibliothekFlaeche.tsx:1011-1012`
            // sucht es, `:1017`/`:1029`/`:1037` fokussiert es, `:1030` rollt es ins Bild) und
            // `aria-current` für die gewählte Zeile. Eine Marke am umhüllenden `div` machte den
            // Fokus- und Rollweg aus JOB 3121/3335 kaputt.
            <div
              key={p.id}
              data-testid="bib-zeilenblock"
              data-bib-id={p.id}
              data-markiert={markierung ? String(markierung.ids.has(p.id)) : undefined}
              className={cx(
                ansicht === "karten"
                  ? "overflow-hidden rounded-card border border-hairline"
                  : "border-b border-hairline-soft",
                p.id === gewaehlt ? "bg-[#FDEADD]" : "hover:bg-hairline-soft",
                // R-0959: der Papierkorb sitzt oben rechts im Block (s. unten).
                zeileLoeschbar(p.id) ? "relative" : "",
                // Im Auswahlmodus ein Raster: Häkchen links über beide Reihen, Zeilenknopf und
                // Aufklapper rechts — ohne zusätzliche Hülle, die Liste ohne Auswahl bleibt DOM-gleich.
                markierung ? "grid grid-cols-[auto_minmax(0,1fr)]" : "",
              )}
            >
              {/* R-1006: das Häkchen ist ein eigenes Steuerelement NEBEN dem Zeilenknopf (kein
                  Steuerelement im Knopf). Sein Name nennt den Titel, damit ein Screenreader weiß,
                  WAS markiert wird. */}
              {markierung ? (
                <input
                  type="checkbox"
                  data-testid="bib-zeile-markieren"
                  data-bib-id={p.id}
                  checked={markierung.ids.has(p.id)}
                  onChange={() => markierung.onUmschalten(p.id)}
                  aria-label={t("lib.auswahl.zeile", { titel: p.titel })}
                  className="row-span-2 ml-4 mt-[14px] h-4 w-4 shrink-0 accent-brand"
                />
              ) : null}
              <button
                type="button"
                data-testid="bib-zeile"
                data-bib-id={p.id}
                aria-current={p.id === gewaehlt ? "true" : undefined}
                onClick={() => onWaehle(p.id)}
                className={cx(
                  "group flex w-full items-start gap-2.5 border-inherit bg-inherit px-4 py-3 text-left outline-none",
                  // R-0959: rechts Platz für den Papierkorb, damit er keinen Titel überdeckt. Nur
                  // das RECHTE Polster — die gemessenen Zeilenmaße (oben/links, V10) bleiben.
                  zeileLoeschbar(p.id) ? "pr-11" : "",
                )}
              >
                <span
                  aria-hidden
                  data-testid="bib-punkt"
                  className={cx("mt-1.5 h-2 w-2 shrink-0 rounded-[50%]", PUNKT_TON[p.ton])}
                />
                <span className="flex min-w-0 flex-col gap-[3px]">
                  {/* JOB 3362: der Titel in der Lesesprache, wenn es eine Übersetzung gibt — samt
                    Kennzeichnung. Die Begründung steht am Bauteil selbst. */}
                  <ZeilenTitel zeile={p} gewaehlt={p.id === gewaehlt} />
                  <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[12px] text-muted">
                    <span data-bib-text="zeile-meta">{`${p.bereich} · ${p.zustandWort}`}</span>
                    {p.mitBildern && (
                      <span
                        data-testid="bib-zeile-mit-bildern"
                        className="inline-flex items-center gap-1"
                      >
                        <Images size={13} aria-hidden="true" />
                        {t("lib.liste.mitBildern")}
                      </span>
                    )}
                  </span>
                  {/* JOB 3034 · JOB 3063 R6: die Vertraulichkeitsstufe im Klartext — JEDE Zeile trägt
                    genau EINE, und die fehlende sagt „Nicht eingestuft" statt zu schweigen. Sie
                    steht bewusst NEBEN der Meta-Zeile und nicht darin: die Meta-Zeile ist auf
                    „Bereich · Zustand" gemessen (`zielbild-h4-bibliothek` V15, genau zwei Teile).
                    Der Einbau der Runde 5 reichte die Stufe bis hierher durch und zeichnete sie
                    dann nicht — der Weg endete blind, und `stufe-im-klartext` fand nichts. */}
                  <span
                    data-testid="ko-vertraulichkeitsstufe"
                    data-bib-text="zeile-stufe"
                    title={t("conf.field")}
                    className={cx(
                      "mt-[3px] w-fit rounded-pill px-1.5 py-0.5 text-[11px] font-semibold",
                      CONF_TONE_CLASS[p.stufe.tone],
                    )}
                  >
                    {t(p.stufe.labelKey)}
                  </span>
                </span>
              </button>
              {/* Der Aufklapper — der EINE vorhandene Baustein, importiert und nicht abgeschrieben.
                  Er hält seinen Offen-Zustand je Vorkommen (`KoSummaryDisclosure.tsx:38`), also je
                  Treffer, und sein Umschalter hält Klick und Vorgabe an (`:60-62`): weder wechselt
                  die Auswahl mit, noch wandert die Adresse. Ohne Kernaussage gibt er `null` zurück —
                  dann steht hier nichts, und die Zeile behauptet auch nicht, es gäbe nichts.
                  `id` reicht die Kennung nur für die Leseübersetzung durch (JOB 3326).
                  DAS POLSTER: der Umschalter rückt in das Fusspolster des Zeilenknopfs (`-mt-2`) und
                  beginnt an der Textspalte (34 px = 16 px Polster + 8 px Punkt + 10 px Abstand) —
                  so bleiben die gemessenen Zeilenmaße unangetastet und der Block fällt trotzdem
                  nicht auseinander. */}
              <KoSummaryDisclosure
                source={{ ...p.vorschau, id: p.id }}
                className="-mt-2 pb-3 pl-[34px] pr-4"
              />
              {/* R-0959: der Papierkorb — nur für Berechtigte, ruhig in der Textfarbe der Meta-Zeile;
                  die Warnfarbe trägt erst der bestätigende Knopf der Rückfrage. Er öffnet nichts und
                  wechselt keine Auswahl, er fragt nur.
                  WARUM ER IM DOM HINTER DEM AUFKLAPPER STEHT, obwohl er oben rechts sitzt: die
                  Tastenfolge je Treffer bleibt Zeilenknopf → Vorschau-Umschalter, wie JOB 3488 sie
                  festgelegt hat, und der Papierkorb kommt als DRITTER Halt desselben Treffers dazu
                  — vor dem nächsten Treffer. Geschwister, kein Knopf im Knopf. */}
              {loeschen?.darf(p.id) ? (
                <button
                  type="button"
                  data-testid="bib-zeile-loeschen"
                  data-bib-id={p.id}
                  aria-label={t("zeilenloeschen.knopf", { titel: p.titel })}
                  title={t("ko.deleteButton")}
                  aria-expanded={loeschen.offen === p.id}
                  disabled={loeschen.laeuft}
                  onClick={() => loeschen.onFragen(p.id)}
                  className="absolute right-2 top-2.5 rounded-btn p-1.5 text-muted outline-none hover:bg-hairline-soft hover:text-text focus-visible:ring-2 focus-visible:ring-brand disabled:opacity-45"
                >
                  <Trash2 size={15} aria-hidden="true" />
                </button>
              ) : null}
              {/* R-0959: die ruhige Zeile. Sie steht UNTER dem Treffer, über die volle Breite des
                  Blocks (im Auswahlraster über beide Spalten), mit einer Haarlinie statt eines
                  Kastens. Die Frage ist umbruchfähig (`min-w-0 flex-1`), damit ein langer Text die
                  Knöpfe nicht wegdrückt (Pedis Layout-Befund vom 04.07., gehalten vom Sammler in
                  `tests/app/mega45-loeschbestaetigung-sammler.test.ts`). `aria-busy` trägt den
                  laufenden Aufruf; der Fehlergrund steht hier und bleibt, statt als Meldung zu
                  verfallen — dieselbe Regel wie an der Rückfrage der Lesefläche. */}
              {loeschen?.offen === p.id ? (
                <div
                  data-testid="bib-zeile-loeschen-rueckfrage"
                  data-bib-id={p.id}
                  aria-busy={loeschen.laeuft}
                  className="col-span-full border-t border-hairline-soft px-4 py-2"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="min-w-0 flex-1 text-[12.5px] font-semibold text-text">
                      {t("ko.deleteQ")}
                    </span>
                    <Button
                      variant="ghost"
                      data-zeile-behalten=""
                      disabled={loeschen.laeuft}
                      onClick={loeschen.onBehalten}
                    >
                      {t("ko.deleteKeep")}
                    </Button>
                    <Button
                      variant="danger"
                      disabled={loeschen.laeuft}
                      onClick={() => loeschen.onLoeschen(p.id)}
                    >
                      {t("ko.deleteYes")}
                    </Button>
                  </div>
                  {loeschen.fehler ? (
                    <p
                      data-testid="bib-zeile-loeschen-fehler"
                      className="mt-2 rounded-btn bg-trust-crit-bg px-3 py-2 text-[12.5px] text-trust-crit-text"
                    >
                      {loeschen.fehler}
                    </p>
                  ) : null}
                </div>
              ) : null}
            </div>
          ),
        )}
      </div>

      <div
        data-testid="bib-fuss"
        data-bib-text="zaehler"
        className="mt-auto border-t border-hairline-soft px-4 py-2.5 text-[12px] text-muted"
      >
        {gesamt === null
          ? t("lib.liste.eintraegeUnbekannt")
          : t("lib.liste.eintraege", { count: gesamt })}
      </div>
    </div>
  );
}

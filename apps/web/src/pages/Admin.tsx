// ==================================================================================================
// JOB 3065 H6 — „EINSTELLUNGEN" NACH DEM PAGES-MASSSTAB (Zielbild `design/klarwerk/Admin.dc.html`).
// ==================================================================================================
//
// Pedi 04.09. 06:50: Apple Pages — Knopf und Feld erklären sich selbst, Erklärtext im Verhältnis
// 1:100. Bis hierher war diese Seite die texthaltigste der App: 1844 Zeilen, zwölf Hilfe-Zeichen, eine
// Kartenwand mit Fließtext über fünf Pillen-Bereiche.
//
// JETZT: links die Themenspalte, rechts Karten aus Zeilen — Label links, Wert rechts, dahinter ein
// Chevron in die Detailkarte oder ein Schloss (nur lesbar). Auf der Fläche steht sonst KEIN Satz;
// gemessen von `tests/design/zielbild-h6-kein-erklaertext.test.ts`.
//
// NICHTS GEHT VERLOREN (Pedi 04.09. 07:58): jede Karte von gestern lebt als Detailkarte weiter
// (`AdminKontenDetails` · `AdminKiDetails` · `AdminDatenDetails` · `AdminSicherheitDetails`), jeder
// Hilfetext im „?"-Menü seiner Karte. Das Inventar hält `tests/design/h6-funktionsinventar.test.ts`.
//
// EHRLICHKEIT VOR OPTIK: der Wert jeder Zeile entsteht aus `components/einstellungen/zeilenWert.ts`
// — „–" solange geladen oder offline, „nicht abrufbar" bei Fehler, „keine" nur nach einer
// erfolgreichen leeren Antwort, und ein Bestand aus dem Zwischenspeicher trägt „Stand von …" bzw.
// zusätzlich „nicht aktualisiert" (REGELN §7, Auftrag §9).
//
// ==================================================================================================
// JOB 3337 · ADMIN-NAVIGATION — SIEBEN THEMEN, UND EIN ZUSTAND, DEN MAN ADRESSIEREN KANN.
// ==================================================================================================
//
// Pedi 08.09.: „alle im Admin-Bereich befindlichen Seiten … schlecht und unlogisch." Zwei Befunde
// von Codex stehen dahinter, und beide sind hier behoben:
//
//   1  DIE GLIEDERUNG. Vier Behälter (Konten · KI · Daten · Sicherheit) sind jetzt die sieben
//      Themen der Vorlage. Welche Detailkarte in welchem Thema wohnt, steht NICHT mehr in dieser
//      Datei verstreut, sondern einmal in `lib/adminSections.ts` — dieselbe Quelle, aus der das
//      Menü und der Direktzugang ihre Namen und Wege ziehen.
//
//   2  DER ZUSTAND WAR NICHT ADRESSIERBAR. Reiter und offene Karte lagen in `useState`
//      (`Admin.tsx:93-95` im Befund): ein Neuladen, ein Browser-Zurück oder ein weitergegebener
//      Link landeten IMMER wieder auf „Konten". Jetzt trägt die Adresse den Zustand
//      (`/admin?bereich=…&detail=…`), und zwar über `useSearchParams` — also über den Router, der
//      seinen History-Index selbst stempelt (`tests/app/navguard-history-authority.test.ts`).
//
//      DER QUERYTEXT WIRD GEPRÜFT, BEVOR ER ZUSTAND WIRD. `isAdminSectionId`/`isAdminDetailId`
//      sind die Weiche; was nicht durchkommt, führt auf die Übersicht des Themas und ruft keine
//      Komponente auf. `/admin` ohne Query bleibt wortgleich gültig — alle alten Links, Hilfe-
//      kapitel und FAQ-Einträge zeigen weiterhin dorthin.
//
// ==================================================================================================
// ADMIN-01 · `/admin` OHNE THEMA IST DIE STARTSEITE DER VERWALTUNG (produkt:20261009).
// ==================================================================================================
//
// Beobachtet am 09.10.2026: „Der Adminbereich beginnt in der Nutzerliste." Ohne gültigen Bereich und
// ohne gültiges Detail steht jetzt `AdminUebersicht` — Aufgaben mit Zählern und die sieben
// fachlichen Gruppen mit ihrem Zweck. Die Nutzerliste hat ihre eigene Adresse
// (`/admin?bereich=konten`); jede Themen- und Detailadresse gilt unverändert, und `/admin` selbst
// bleibt der Einstieg, auf den alte Links, Hilfe und Zahnrad zeigen. Ein unerlaubter Bereichswert
// fällt deshalb auf die Übersicht statt auf „Benutzer und Rollen".
//
// Der Filter der Kontenliste („wartet auf Freigabe", Ziel des gleichnamigen Zählers) steht in der
// Adresse (`&filter=wartet`) und reist beim Öffnen und Schliessen einer Kontokarte mit — Zurück,
// Vorwärts und Neuladen landen wieder in der gefilterten Liste.
//
// ADMIN-04 (produkt:20261009:admin-nutzer-uebersicht): dazu Suche nach Name/E-Mail, Rolle und
// Zugang (`lib/nutzerliste.ts`) — gemeinsam wirkend, ebenfalls in der Adresse. Ohne Treffer nennt
// die Filterkarte die aktiven Filter und setzt sie mit einem Knopf zurück. Je Zeile stehen
// Beiträge und andere offene Vorgänge, sobald der Server sie erhoben hat.
import { useQuery } from "@tanstack/react-query";
import { ArrowUpRight } from "lucide-react";
import { type ReactNode, useState } from "react";
import { useTranslation } from "react-i18next";
import { useSearchParams } from "react-router-dom";
import { endpoints } from "../api/endpoints";
import {
  useAnalytics,
  useAuditSeite,
  useUsers,
  useValidationBoard,
  useValidationOverview,
} from "../api/hooks";
import type { PublicUser } from "../api/types";
import { UNTERNEHMEN_PFAD } from "../api/unternehmen";
import { type KontoVerantwortung, verantwortungApi } from "../api/verantwortung";
import { GuardedLink, useGuardedNavigate } from "../app/NavGuardContext";
import { useRole } from "../app/RoleContext";
import { ALL_ITEMS, ROLES, type Role, anzeigeNameKey, canSee, roleAllows } from "../app/navigation";
import { isAdminDetailId, verwaltungsPfadTeile } from "../app/navigationGliederung";
import { HelpTip } from "../components/HelpTip";
import { Fehlerbox } from "../components/einstellungen/Abfragehuelle";
import { Detailkarte } from "../components/einstellungen/Detailkarte";
import { EinstellungenSeite } from "../components/einstellungen/Seite";
import { UebersetzungenDetail } from "../components/einstellungen/UebersetzungsPflege";
import {
  Flaechenknopf,
  Kicker,
  Zeile,
  Zeilenkarte,
  useWertText,
} from "../components/einstellungen/Zeilenkarte";
import { freiheitenSchluessel, kiWahlFrei } from "../components/einstellungen/rollenFreiheiten";
import {
  abfragelage,
  gruppenlage,
  useIstOnline,
  wertBefund,
} from "../components/einstellungen/zeilenWert";
import { KONTO_AUDIT_AKTIONEN } from "../lib/adminForms";
import {
  ADMIN_SECTIONS,
  type AdminSectionId,
  DEFAULT_ADMIN_SECTION,
  adminHref,
  adminSectionFuerDetail,
  isAdminSectionId,
} from "../lib/adminSections";
import { nurWartendeKonten, wartendeKonten } from "../lib/adminUebersicht";
import { aiAccessRows, anbieterUndModell } from "../lib/aiOverview";
import { ANALYTICS_AUDIT_PATH } from "../lib/analyticsSections";
import { auftraegeJePerson } from "../lib/auftraegeJePerson";
import {
  type KontenFilter,
  type KontoZugang,
  ZUGAENGE,
  filterAktiv,
  filtereKonten,
  kontenFilterAus,
  kontenFilterQuery,
  kontoZugang,
} from "../lib/nutzerliste";
import { SECURITY_POINTS } from "../lib/securityStatements";
import { readinessRows } from "../lib/vipReadiness";
// JOB 4025 (KUNDENBETRIEB-BACKUP): die Betriebs-Auskünfte des Reiters „System" — bisher genau eine,
// die Sicherung. Eigene Datei statt eines Anbaus an `AdminSicherheitDetails`: die Sicherung ist eine
// Betriebsfrage („liegt hier ein Backup?"), keine Sicherheits- oder Nachweisfrage.
import { SICHERUNGEN_KEY, SicherungDetail } from "./AdminBetriebDetails";
import {
  AuditDetail,
  DemodatenDetail,
  PapierkorbDetail,
  WerkseinstellungenDetail,
} from "./AdminDatenDetails";
import { DemopaketeDetail, TestimporteDetail } from "./AdminDemoDetails";
import { AdminErscheinungsbild } from "./AdminErscheinungsbild";
import { AdminFunktionskatalog } from "./AdminFunktionskatalog";
import {
  KiDetail,
  KiDupDetail,
  KiExternDetail,
  KiFunktionenDetail,
  KiGrenzenDetail,
  KiZugaengeDetail,
  referenzAus,
} from "./AdminKiDetails";
import { KiReferenzDetail } from "./AdminKiReferenz";
import {
  AnsichtAlsRolleDetail,
  NutzerAnlegenDetail,
  NutzerDetail,
  RolleDetail,
  lesbarerAblauf,
} from "./AdminKontenDetails";
import { Sammelbearbeitung } from "./AdminKontenSammel";
import { ProduktbudgetDetail } from "./AdminProduktbudget";
import { AdminProduktwissen } from "./AdminProduktwissen";
import {
  BereitschaftDetail,
  DatenschutzDetail,
  PruefprotokollDetail,
} from "./AdminSicherheitDetails";
import { TeamDetail, TeamsDetail } from "./AdminTeams";
import { AdminUebersicht } from "./AdminUebersicht";

/** Der Zeilenwert der Fläche (`wert` in `Admin`) — als Typ, damit Teilbereiche ihn nutzen können. */
type ZeilenWertFn = (
  q: {
    data: unknown;
    isError: boolean;
    isFetching: boolean;
    fetchStatus: string;
    dataUpdatedAt: number;
  },
  fachwert: string | null,
  leer?: boolean,
) => string;

/**
 * Die Zeilen des Reiters „Sicherheit und Nachweise".
 *
 * produkt:20261009:admin-audit-verstaendlich (ADMIN-03): beide Protokollzeilen lesen nur noch den
 * JÜNGSTEN Eintrag über den Seitenweg (`limit: 1`) statt der ganzen Kette. Die Benutzeränderungen
 * nennen deshalb den Tag ihres letzten Eintrags statt einer Gesamtzahl — eine Zahl über alle
 * Einträge hieße, alle zu laden. Die Zeilen stehen in einem eigenen Bauteil, damit die Abrufe nur
 * laufen, wenn dieser Reiter offen ist.
 */
function SicherheitsZeilen({
  wert,
  oeffne,
}: {
  wert: ZeilenWertFn;
  oeffne: (karte: string) => void;
}): JSX.Element {
  const { t } = useTranslation();
  const protokoll = useAuditSeite({ limit: 1 });
  const konten = useAuditSeite({ actions: KONTO_AUDIT_AKTIONEN, limit: 1 });
  const tagDesJuengsten = (seite: typeof protokoll.data): string | null => {
    const juengster = seite?.entries[0];
    return juengster ? new Date(juengster.at).toLocaleDateString() : null;
  };
  return (
    <Zeilenkarte>
      <Zeile
        label={t("adm.ziel.protokoll")}
        wert={wert(
          protokoll,
          tagDesJuengsten(protokoll.data),
          protokoll.data !== undefined && protokoll.data.entries.length === 0,
        )}
        onOeffnen={() => oeffne("protokoll")}
        testId="zeile-pruefprotokoll"
      />
      <Zeile
        label={t("adm.sich.dataTitle")}
        wert={t("einst.sich.punkte", { count: SECURITY_POINTS.length })}
        onOeffnen={() => oeffne("datenschutz")}
        testId="zeile-datenschutz"
      />
      {/* Die Vorlage verlangt ausdrücklich, die zwei Protokollumfänge NICHT
          zusammenzuwerfen: oben das hash-verkettete Prüfprotokoll, hier die
          Benutzeränderungen aus dem Audit-Log. Zwei Zeilen, zwei Karten, zwei Namen. */}
      <Zeile
        label={t("adm.auditTitle")}
        wert={wert(
          konten,
          tagDesJuengsten(konten.data),
          konten.data !== undefined && konten.data.entries.length === 0,
        )}
        onOeffnen={() => oeffne("audit")}
        testId="zeile-audit"
      />
    </Zeilenkarte>
  );
}

/**
 * Eine Zeile, die AUS der Verwaltung hinausführt (Kurzlink).
 *
 * Sie sieht aus wie eine Zeile und verhält sich wie ein Link — deshalb trägt sie bewusst KEIN
 * `data-einst="chevron"`: das Chevron verspricht in dieser Fläche eine Detailkarte, und wer es hier
 * sähe, erwartete eine Karte statt eines Seitenwechsels. Der Pfeil nach schräg oben ist die
 * eingeführte Form für „führt woandershin".
 *
 * NAVIGATION LÄUFT ÜBER `GuardedLink` — also durch den Ungespeichert-Wächter, wie jeder andere Weg
 * der Hülle (mega39 B). Runde 1 hatte hier ein rohes `Link` stehen, weil vier ältere gemountete
 * Messungen dieser Seite ohne `NavGuardProvider` montieren; Codex hat das in Runde 2 verworfen —
 * eine Schutzregel wird nicht nach der Bequemlichkeit eines Prüfstands geschnitten. Die vier
 * Prüfstände montieren den Anbieter jetzt mit.
 *
 * R-1581 (390-px-Befund): derselbe Umbruchvertrag wie `Zeile` (`Zeilenkarte.tsx`, JOB 3117) — im
 * Engpass rückt der Wert unter die Beschriftung, nichts wird gekürzt; nur der Pfeil ist unteilbar.
 */
function Kurzlink({
  label,
  wert,
  to,
  testId,
}: {
  label: string;
  wert?: string;
  to: string;
  testId?: string;
}): JSX.Element {
  return (
    <GuardedLink
      to={to}
      data-einst="zeile"
      data-testid={testId}
      className="flex w-full flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b border-hairline px-4 py-[13px] text-left no-underline last:border-b-0 hover:bg-hairline-soft"
    >
      <span data-einst="label" className="min-w-0 break-words text-[14px] text-text">
        {label}
      </span>
      <span className="ml-auto flex min-w-0 items-center gap-1.5 break-words text-[14px] text-muted-2">
        {wert === undefined ? null : (
          <span data-einst="wert" className="min-w-0 break-words">
            {wert}
          </span>
        )}
        <ArrowUpRight
          data-einst="kurzlink"
          className="shrink-0"
          size={13}
          strokeWidth={2}
          aria-hidden="true"
        />
      </span>
    </GuardedLink>
  );
}

/**
 * Ein Bereich der App, den die Verwaltung als Kurzlink anbietet — mit der ehrlichen Unterscheidung,
 * die die Vorlage ausdrücklich verlangt: „Modul ausgeschaltet ist nicht fehlende Rolle."
 *
 *   Rolle reicht nicht  → die Zeile steht gar nicht da (Rechte bleiben, was sie sind).
 *   Rolle reicht, Stufe 2 aus → die Zeile steht da, sagt „Modul aus" und trägt ein Schloss.
 *                               Der Weg zum Einschalten steht als Kicker unter der Karte; hier
 *                               wird NICHTS still aktiviert.
 *   Beides an           → Kurzlink auf den bisherigen Bedienort.
 *
 * ADMIN-16: der frühere Sonderfall mit Anker (die Demopakete als Kasten auf `/import#demopakete`)
 * ist weg — die Pakete haben jetzt eine eigene Karte unter „Vorführdaten".
 */
function BereichsZeile({ id, testId }: { id: string; testId: string }): JSX.Element | null {
  const { t } = useTranslation();
  const { role, stufe2 } = useRole();
  const item = ALL_ITEMS.find((i) => i.id === id);
  if (!item || !roleAllows(item, role)) {
    return null;
  }
  const name = t(anzeigeNameKey(item));
  if (!canSee(item, role, stufe2)) {
    return <Zeile label={name} wert={t("einst.modul.aus")} testId={testId} />;
  }
  return <Kurzlink label={name} to={item.path} testId={testId} />;
}

/** Sieht diese Rolle den Bereich, hat er aber Stufe 2 aus? Dann gehört der Aktivierungsweg darunter. */
function useModulAusHinweis(ids: readonly string[]): boolean {
  const { role, stufe2 } = useRole();
  return ids.some((id) => {
    const item = ALL_ITEMS.find((i) => i.id === id);
    return item !== undefined && roleAllows(item, role) && !canSee(item, role, stufe2);
  });
}

export function Admin(): JSX.Element {
  const { t, i18n } = useTranslation();
  const online = useIstOnline();
  const wertText = useWertText();
  const { role, stufe2, setStufe2, canPreview, previewActive } = useRole();
  // Jeder Wechsel von Thema und Karte ist ab jetzt eine Navigation — und läuft deshalb durch
  // denselben Ungespeichert-Wächter wie jeder andere Weg der Anwendung (mega39 B).
  const navigate = useGuardedNavigate();
  const [params, setParams] = useSearchParams();

  // ------------------------------------------------------------------------------------------------
  // DER ZUSTAND KOMMT AUS DER ADRESSE — und zwar nur, was durch die Weiche passt.
  // ------------------------------------------------------------------------------------------------
  const detailRoh = params.get("detail") ?? "";
  const detail = isAdminDetailId(detailRoh) ? detailRoh : null;
  const bereichRoh = params.get("bereich") ?? "";
  // Das Thema folgt dem Detail: ein Link auf `?detail=papierkorb` landet auch ohne `bereich` unter
  // „Quellen und Daten" und nicht in einer Übersicht, in der die Karte gar nicht wohnt.
  // ADMIN-01: ohne gültiges Thema `null` — dann steht die Startseite der Verwaltung.
  const section: AdminSectionId | null =
    (detail === null ? null : adminSectionFuerDetail(detail)) ??
    (isAdminSectionId(bereichRoh) ? bereichRoh : null);

  // ADMIN-01: der Filter „wartet auf Freigabe" gilt nur in „Benutzer und Rollen" und bleibt beim
  // Öffnen und Schliessen einer Karte dieses Themas in der Adresse.
  const nurWartende = section === "konten" && nurWartendeKonten(params);
  // ADMIN-04: Suche, Rolle und Zugang reisen genauso mit — wer aus einer gefilterten Liste ein
  // Konto öffnet, kommt mit „Zurück" in dieselbe Liste.
  const kontenFilter: KontenFilter =
    section === "konten" ? kontenFilterAus(params) : { suche: "", rolle: null, zugang: null };
  const geheZu = (ziel: AdminSectionId, karte?: string): void => {
    const href = adminHref(ziel, karte);
    const filterQuery = ziel === "konten" ? kontenFilterQuery(kontenFilter) : "";
    navigate(filterQuery === "" ? href : `${href}&${filterQuery}`);
  };
  /**
   * Einen Filter der Kontenliste setzen. Getippte Suche ERSETZT den Verlaufseintrag (sonst hiesse
   * jeder Buchstabe einen Zurück-Schritt); Rolle und Zugang legen einen neuen an.
   */
  const setzeKontenFilter = (neu: KontenFilter, ersetzen: boolean): void => {
    const query = kontenFilterQuery(neu);
    setParams(new URLSearchParams(`bereich=konten${query === "" ? "" : `&${query}`}`), {
      replace: ersetzen,
    });
  };
  // Ein offenes Detail hat immer ein Thema (`adminSectionFuerDetail`); der Rückfall ist nur für
  // den Typ da.
  const zurueck = (): void => geheZu(section ?? DEFAULT_ADMIN_SECTION);

  // Die Quellen der Zeilenwerte. Es sind dieselben Queries (dieselben Schlüssel), die die
  // Detailkarten verwenden — ein Zwischenspeicher, ein Abruf.
  const users = useUsers();
  // ================================================================================================
  // JOB 4103 R2 · DIE BEFRISTUNG STEHT AM LISTENEINTRAG — NICHT ERST IN DER KARTE DAHINTER.
  // ================================================================================================
  //
  // BEN-Korrekturpflicht 1 aus Runde 1, an dieser Zeile gemessen: Das Anlegen konnte den Gast seit
  // Runde 1 in EINEM Aufruf befristen, aber die Liste zeigte davon nichts — sie trug Name, Rolle
  // und Freigabestatus, sonst nichts. Wer einen befristeten Zugang angelegt hatte, musste dessen
  // Karte öffnen, um zu sehen, ob und bis wann er endet; ein Bestand aus zwanzig Konten liess sich
  // nur durch zwanzig Kartenbesuche prüfen. Das ist die Hälfte, die Lieferung 6 verlangt.
  //
  // OHNE UHR, UND DAS IST ABSICHT. Die Kontokarte urteilt über die GELTUNG („Gültig bis …" /
  // „Abgelaufen am …") und hält dafür einen Wecker, der beim Ablaufzeitpunkt neu zeichnet
  // (`AdminKontenDetails.tsx`, F11/F13). Diese Liste bekommt keinen zweiten Wecker — 50 Zeilen
  // wären 50 Wecker. Sie sagt stattdessen, was OHNE laufende Uhr wahr bleibt: worauf der Zugang
  // befristet IST. Verstreicht der Zeitpunkt, während die Liste offen steht, bleibt „befristet bis
  // 30.09.2026" eine richtige Aussage; nur die schärfere Auskunft „abgelaufen am …" erscheint erst
  // beim nächsten Zeichnen. Eine Zeile, die zu lange die mildere WAHRE Aussage zeigt, ist etwas
  // anderes als eine, die eine falsche zeigt — und nur letzteres wäre der Fehler aus JOB 4021 R1.
  //
  // DIE LESBARKEIT wird nicht hier entschieden, sondern von `lesbarerAblauf` aus der Kartendatei —
  // eine Regel, eine Stelle. Ein unlesbarer Wert wird BENANNT: schwiege die Zeile, läse sich das
  // neben befristeten Nachbarzeilen als „endet nicht", und dafür gibt es keinen Beleg.
  const fristKurz = (wert: string | undefined): string | null => {
    if (wert === undefined) {
      return null;
    }
    const zeitpunkt = lesbarerAblauf(wert);
    if (zeitpunkt === undefined) {
      return t("einst.konten.fristUnlesbar");
    }
    const datum = new Date(zeitpunkt).toLocaleDateString(i18n.language);
    return zeitpunkt <= Date.now()
      ? t("einst.konten.abgelaufen", { datum })
      : t("einst.konten.befristet", { datum });
  };

  // ================================================================================================
  // ADMIN-04 · VERANTWORTUNG AN DER ZEILE — vom Server gezählt, nie geschätzt.
  // ================================================================================================
  // Beiträge (Hauptverantwortung, `GET /api/verantwortung/uebersicht`) und andere offene Vorgänge
  // (Entwürfe, zugewiesene Lücken, Prüfaufgaben) stehen GETRENNT; ein Vorgang gehört genau einer
  // Ablage an und wird darum nicht doppelt gezählt. Fehlt die Antwort, steht an der Zeile nichts
  // dazu — die Filterkarte sagt dann „nicht abrufbar", statt still eine Null zu zeigen.
  const verantwortung = useQuery({
    queryKey: ["verantwortung", "uebersicht"],
    queryFn: verantwortungApi.uebersicht,
    enabled: section === "konten" && detail === null,
  });
  const verantwortungPersonen = verantwortung.data?.personen;
  const verantwortungJe = new Map<string, KontoVerantwortung>(
    (Array.isArray(verantwortungPersonen) ? verantwortungPersonen : []).map((p) => [p.id, p]),
  );
  const offeneVorgaenge = (v: KontoVerantwortung): number | null =>
    v.vorgaenge === null
      ? null
      : v.vorgaenge.entwuerfe + v.vorgaenge.luecken + v.vorgaenge.pruefaufgaben;

  /** Was rechts an einer Nutzerzeile steht: Rolle · (wartet auf Freigabe) · (Befristung). */
  const nutzerWert = (u: PublicUser): string => {
    const v = verantwortungJe.get(u.id);
    const vorgaenge = v === undefined ? null : offeneVorgaenge(v);
    return [
      t(`role.name.${u.role}`),
      u.approved ? null : t("einst.konten.wartet"),
      fristKurz(u.accessExpiresAt),
      v !== undefined && v.beitraege > 0
        ? t("nutzerliste.zeile.beitraege", { anzahl: v.beitraege })
        : null,
      vorgaenge !== null && vorgaenge > 0
        ? t("nutzerliste.zeile.vorgaenge", { anzahl: vorgaenge })
        : null,
    ]
      .filter((teil): teil is string => teil !== null)
      .join(" · ");
  };

  // Eine Uhr je Zeichnen — dieselbe Lesart wie `fristKurz` (ohne Wecker, s. dort).
  const jetzt = Date.now();
  const zugangVon = (u: PublicUser): KontoZugang =>
    kontoZugang(u.approved, lesbarerAblauf(u.accessExpiresAt), jetzt);
  const gefilterteKonten = filtereKonten(users.data ?? [], kontenFilter, zugangVon);
  const [sammelOffen, setSammelOffen] = useState(false);
  /** Die aktiven Filter in Worten — für die Trefferzeile und die Leermeldung. */
  const filterWorte = [
    kontenFilter.suche.trim() === ""
      ? null
      : t("nutzerliste.filter.suche", { suche: kontenFilter.suche.trim() }),
    kontenFilter.rolle === null
      ? null
      : t("nutzerliste.filter.rolle", { rolle: t(`role.name.${kontenFilter.rolle}`) }),
    kontenFilter.zugang === null
      ? null
      : t("nutzerliste.filter.zugang", {
          zugang: t(`nutzerliste.zugang.${kontenFilter.zugang}`),
        }),
  ]
    .filter((w): w is string => w !== null)
    .join(" · ");
  // Der Zähler „wartet auf Freigabe" hat seit ADMIN-01 seine eigene Karte; die Trefferzeile steht
  // erst da, wenn mehr als dieser eine Filter wirkt.
  const nurWartefilter =
    nurWartende && kontenFilter.suche.trim() === "" && kontenFilter.rolle === null;

  const analytics = useAnalytics();
  const board = useValidationBoard();
  // R-0756: Prüfaufträge je Person (Namen aus derselben Kontenliste wie die Nutzerzeilen).
  const pruefOverview = useValidationOverview();
  const auftragsZeilen = auftraegeJePerson(pruefOverview.data ?? [], users.data ?? []);
  const auftragsWert = (offen: number, erledigt: number): string =>
    `${t("prueferzuweisung.person.offen")} ${offen} · ${t("prueferzuweisung.person.erledigt")} ${erledigt}`;
  const aiConfig = useQuery({ queryKey: ["reasonerConfig"], queryFn: endpoints.reasoner.config });
  const presets = useQuery({
    queryKey: ["reasoner", "assistPresets"],
    queryFn: endpoints.reasoner.assistPresets,
  });
  const uploadLimitsQ = useQuery({
    queryKey: ["upload-limits"],
    queryFn: endpoints.uploadLimits.get,
  });
  const extPolicy = useQuery({
    queryKey: ["external", "policy"],
    queryFn: endpoints.external.policy,
  });
  const dupSettingsQ = useQuery({
    queryKey: ["duplicates", "settings"],
    queryFn: endpoints.duplicates.settings,
  });
  const demoStatus = useQuery({
    queryKey: ["admin", "demo-status"],
    queryFn: endpoints.admin.demoStatus,
  });
  const factoryResetStatus = useQuery({
    queryKey: ["factory-reset-status"],
    queryFn: endpoints.admin.factoryResetStatus,
  });
  const trash = useQuery({ queryKey: ["kos", "trash"], queryFn: endpoints.ko.trash });
  // JOB 4025 (KUNDENBETRIEB-BACKUP): DERSELBE Abfrageschlüssel, den auch `SicherungDetail` fährt.
  // Zeile und Karte teilen sich damit EINEN Abruf — es entsteht kein zweiter Weg zu derselben
  // Auskunft, und das Öffnen der Karte fragt den Server nicht noch einmal.
  const sicherungen = useQuery({
    queryKey: SICHERUNGEN_KEY,
    queryFn: endpoints.admin.sicherungen,
  });

  /** Der sichtbare Wert einer Zeile aus einer Abfrage — das Zustandsmodell in einer Zeile Code. */
  function wert(
    q: {
      data: unknown;
      isError: boolean;
      isFetching: boolean;
      fetchStatus: string;
      dataUpdatedAt: number;
    },
    fachwert: string | null,
    leer = false,
    leerText?: string,
  ): string {
    return wertText(wertBefund(abfragelage(q, online), fachwert, leer), leerText);
  }

  // ---- Konten -----------------------------------------------------------------------------------
  const nutzerBefund = wertBefund(
    abfragelage(users, online),
    users.data ? String(users.data.length) : null,
    (users.data?.length ?? 0) === 0,
  );
  // Die Standzeile erscheint nur, wenn sie etwas zu sagen hat: keine Daten, leerer Bestand oder ein
  // Bestand, der aus dem Zwischenspeicher stammt.
  const zeigeNutzerStand =
    nutzerBefund.art !== "wert" || nutzerBefund.standMs > 0 || nutzerBefund.nichtAktualisiert;
  /**
   * JOB 3065 R4 — BENs Korrekturpflicht 1.
   *
   * `/api/users` ist die EINZIGE Quelle der Einstellungen, deren Bedienort auf der Fläche selbst
   * liegt: hinter der Nutzerliste steht keine Detailkarte, die den Ausweg tragen könnte, und ohne
   * Nutzerzeilen gibt es auch kein Chevron in eine. Scheiterte der Abruf, sagte die Zeile deshalb
   * zwar ehrlich „nicht abrufbar", ließ den Admin aber ohne jeden Weg zurück — und nach dem Ende
   * einer vorübergehenden Störung kamen die Konten von selbst nicht wieder.
   *
   * Jetzt trägt die Fläche denselben Fehlerzustand wie jede Detailkarte: dieselbe `Fehlerbox`,
   * derselbe Wortlaut, derselbe Knopf, der `/api/users` WIRKLICH neu abruft (Auftrag §9: „Fehler =
   * Wert ‚nicht abrufbar' mit Knopf ‚Erneut'"). Liegen bereits Nutzer vor, bleiben sie sichtbar und
   * die Zeile nennt Stand und „nicht aktualisiert" — die Box tritt nur an, wenn NICHTS da ist.
   */
  const nutzerOhneAusweg = nutzerBefund.art === "fehler" || nutzerBefund.art === "offline";

  const freiheiten = (r: Role): string => {
    const worte = freiheitenSchluessel(r).map((k) => t(k));
    const kern = r === "viewer" ? worte.join(", ") : `+ ${worte.join(", ")}`;
    return kiWahlFrei(r) ? `${kern} · ${t("einst.rollen.kiWahl")}` : kern;
  };

  // ---- System: Bereitschaft ----------------------------------------------------------------------
  //
  // JOB 3065 R5 (BENs Korrekturpflicht 1): Die sechs Quellen laufen durch `gruppenlage()` und damit
  // durch DENSELBEN `wertBefund` wie jede einzelne Zeile. Vorher fasste `lib/loadingState.ts` sie
  // zusammen — das kennt nur `isError`, weshalb ein Verbindungsabbruch nach erfolgreichem Laden hier
  // unsichtbar blieb und die Zeile weiter „4 von 6 ohne Warnung" als frische Wahrheit trug.
  const readySources = [aiConfig, analytics, board, uploadLimitsQ, extPolicy, demoStatus];
  const readyLage = gruppenlage(readySources.map((q) => abfragelage(q, online)));
  const readyRows = readinessRows({
    kiBoth: (aiConfig.data?.cloudConfigured ?? false) && (aiConfig.data?.localConfigured ?? false),
    kiAny: (aiConfig.data?.cloudConfigured ?? false) || (aiConfig.data?.localConfigured ?? false),
    validated: analytics.data?.byStatus.validiert ?? 0,
    openReviews: board.data?.length ?? 0,
    uploadLimits: uploadLimitsQ.data ?? null,
    externalStage: extPolicy.data?.stage ?? null,
    demo: demoStatus.data ?? null,
    loading: !readyLage.hatDaten,
  });
  const bereitschaftWert = wertText(
    wertBefund(
      readyLage,
      // Die Zusammenfassung entsteht AUSSCHLIESSLICH aus vollständigen Daten; ohne sie gibt
      // `wertBefund` ohnehin keinen Wert aus (siehe `zeilenWert.ts`).
      readyLage.hatDaten
        ? t("einst.sich.bereitWert", {
            ok: readyRows.filter((r) => r.tone === "ok").length,
            gesamt: readyRows.length,
          })
        : null,
    ),
  );

  // ---- Sicherung (JOB 4025) ----------------------------------------------------------------------
  //
  // Der Zeilenwert läuft durch dasselbe Zustandsmodell wie jede andere Zeile. Eigen ist hier genau
  // eines: `kein_verzeichnis` und `unlesbar` sind ERFOLGREICHE Abrufe — der Server hat geantwortet,
  // er konnte nur nichts feststellen. Für `wertBefund` wäre das ein „Wert", und ohne diese Weiche
  // stünde dort eine Zahl oder „keine". Beides wäre gelogen; die Zeile sagt stattdessen ausdrücklich
  // „nicht feststellbar" und schickt zur Karte, wo der Grund steht (Auftrag §9).
  const sicherungsstand = sicherungen.data;
  const sicherungAnzahl =
    sicherungsstand?.zustand === "gelesen" ? sicherungsstand.sicherungen.length : null;
  const sicherungWert = wert(
    sicherungen,
    sicherungAnzahl === null ? t("adm.backup.row.unknown") : String(sicherungAnzahl),
    sicherungAnzahl === 0,
    t("adm.backup.row.none"),
  );

  const berichteAus = useModulAusHinweis(["output", "graph", "kapital"]);
  const quellenAus = useModulAusHinweis(["import"]);
  // SCRUM-229: der Audit-Deep-Link ist kein eigener Bereich — er hängt an der Sichtbarkeit von
  // Analytics, genau wie im Direktzugang (`app/navigationGliederung.ts`). Eine zweite Rechteregel
  // gibt es hier nicht.
  const analyticsItem = ALL_ITEMS.find((i) => i.id === "analytics");
  const analyticsSichtbar = analyticsItem !== undefined && canSee(analyticsItem, role, stufe2);

  // ---- Die Detailkarten --------------------------------------------------------------------------
  function detailKarte(): JSX.Element | null {
    if (detail === null) {
      return null;
    }
    if (detail.startsWith("nutzer:")) {
      return <NutzerDetail nutzerId={detail.slice("nutzer:".length)} onZurueck={zurueck} />;
    }
    if (detail.startsWith("rolle:")) {
      return <RolleDetail rolle={detail.slice("rolle:".length) as Role} onZurueck={zurueck} />;
    }
    // ADMIN-06: ein Team — der Rückweg führt in die Teamliste, nicht in die Kontenliste.
    if (detail.startsWith("team:")) {
      return (
        <TeamDetail
          teamId={detail.slice("team:".length)}
          onZurueck={() => geheZu("konten", "teams")}
        />
      );
    }
    switch (detail) {
      case "nutzerNeu":
        return <NutzerAnlegenDetail onZurueck={zurueck} />;
      case "teams":
        return (
          <TeamsDetail onZurueck={zurueck} onOeffnen={(id) => geheZu("konten", `team:${id}`)} />
        );
      case "ansichtRolle":
        return <AnsichtAlsRolleDetail onZurueck={zurueck} />;
      case "ki":
        return <KiDetail onZurueck={zurueck} />;
      case "kiReferenz":
        return <KiReferenzDetail onZurueck={zurueck} />;
      case "kiZugaenge":
        return <KiZugaengeDetail onZurueck={zurueck} />;
      case "kiFunktionen":
        return <KiFunktionenDetail onZurueck={zurueck} />;
      case "kiGrenzen":
        return <KiGrenzenDetail onZurueck={zurueck} />;
      case "kiExtern":
        return <KiExternDetail onZurueck={zurueck} />;
      case "kiDup":
        return <KiDupDetail onZurueck={zurueck} />;
      // produkt:20261013:produktbudget-anwender-admin: die Produktbudgets.
      case "produktbudget":
        return <ProduktbudgetDetail onZurueck={zurueck} />;
      case "demo":
        return <DemodatenDetail onZurueck={zurueck} />;
      // ADMIN-16: bis hierher Kästen auf der Importseite — jetzt eigene Karten unter Vorführdaten.
      case "produktwissen":
        return <AdminProduktwissen onZurueck={zurueck} />;
      case "pakete":
        return <DemopaketeDetail onZurueck={zurueck} />;
      case "testimporte":
        return <TestimporteDetail onZurueck={zurueck} />;
      case "werk":
        return <WerkseinstellungenDetail onZurueck={zurueck} />;
      case "papierkorb":
        return <PapierkorbDetail onZurueck={zurueck} />;
      case "audit":
        return <AuditDetail onZurueck={zurueck} />;
      case "protokoll":
        return <PruefprotokollDetail onZurueck={zurueck} />;
      case "datenschutz":
        return <DatenschutzDetail onZurueck={zurueck} />;
      // JOB 4025: die Sicherungsauskunft. Sie liest nur — auslösen, löschen oder herunterladen tut
      // sie nichts (Auftrag §10), deshalb braucht sie hier keinen Rückruf außer dem Weg zurück.
      case "sicherung":
        return <SicherungDetail onZurueck={zurueck} />;
      // R-1034 / FR-I18N-02: Oberflächentexte pflegen und weitere Sprachen vorbereiten.
      case "farbwelt":
        return <AdminErscheinungsbild onZurueck={zurueck} />;
      case "uebersetzungen":
        return <UebersetzungenDetail onZurueck={zurueck} />;
      case "bereitschaft":
        return (
          <BereitschaftDetail
            onZurueck={zurueck}
            onDemodaten={() => geheZu("vorfuehrdaten", "demo")}
          />
        );
      default:
        // Hierher kommt seit JOB 3337 kein Querytext mehr — `isAdminDetailId` hält ihn vorher auf.
        // Die Karte bleibt als letzte Auffanglinie stehen: ein künftiger interner Aufruf mit einer
        // Kennung, die in `ADMIN_DETAILS` fehlt, soll es SAGEN und zurückführen, nicht leer stehen.
        return (
          <Detailkarte titel={t("state.error")} onZurueck={zurueck}>
            <p className="text-[12.5px] text-muted-2">{t("einst.detail.unbekannt")}</p>
          </Detailkarte>
        );
    }
  }

  /**
   * Der lesbare Pfad über der Detailansicht: „Verwaltung › Vorführdaten › Demodaten".
   *
   * Vorlage, Punkt 5. Er ist eine AUSKUNFT, kein Bedienelement: der Rückweg ist der Knopf „Zurück"
   * in der Karte darunter, und zwei Rückwege nebeneinander wären zwei Wahrheiten über denselben
   * Schritt.
   */
  function pfadzeile(): ReactNode {
    return (
      <nav
        data-einst="pfad"
        aria-label={t("einst.pfad")}
        className="-mb-2 text-[12px] text-muted-2"
      >
        {verwaltungsPfadTeile(t, section ?? DEFAULT_ADMIN_SECTION, detail).join(" › ")}
      </nav>
    );
  }

  return (
    <EinstellungenSeite
      titel={t("einst.titel")}
      seitenSchluessel="admin"
      reiter={ADMIN_SECTIONS.map((s) => ({
        id: s.id,
        label: t(s.labelKey),
        ...(s.id === "funktionen" ? { href: adminHref(s.id) } : {}),
      }))}
      aktiv={section ?? ""}
      onWechsel={(id) => {
        // Ein Themenwechsel beginnt ohne Filter — der Filter gehört zu der Liste, aus der er kam.
        if (isAdminSectionId(id)) {
          navigate(adminHref(id));
        }
      }}
      start={{
        label: t("verwaltung.uebersicht"),
        aktiv: section === null && detail === null,
        onOeffnen: () => navigate("/admin"),
      }}
    >
      {detail !== null ? (
        <>
          {pfadzeile()}
          {detailKarte()}
        </>
      ) : (
        <>
          {/* ======================================================================================
              JOB 3670 · DIE SEITENHILFE DIESER ÜBERSICHT — im Zahnrad, nicht im Sichtfeld.
              ======================================================================================
              `HelpTip` zeichnet nichts (JOB 3060, `components/HelpTip.tsx:11`); er meldet Titel und
              Text beim Sammler an, und das Zahnrad-Menü listet sie unter „Seitenhilfe". Pedis
              Vorgabe vom 04.09. steht wörtlich in `shell/SeitenhilfeContext.tsx:16-20`: „Erklärung
              gehört hinter Zahnrad/Profil, nicht ins Sichtfeld."

              ER STEHT IM ÜBERSICHTSZWEIG, NICHT ÜBER BEIDEN. Ist eine Detailkarte offen, rendert
              der Zweig darüber AUSSCHLIESSLICH Pfadzeile und Karte — von den sieben Themen, den
              Zeilenwerten und der Themenleiste ist dann nichts zu sehen. Ein Text, der sie
              beschreibt, wäre dort eine Aussage über eine Fläche, auf der man gar nicht steht;
              die Karte bringt ihre eigene mit. */}
          <HelpTip
            title={t("seitenhilfe.admin.uebersicht.titel")}
            body={t("seitenhilfe.admin.uebersicht.text")}
          />
          {section === null ? <AdminUebersicht /> : null}
          {section === "konten" ? (
            <>
              {nurWartende ? (
                <Zeilenkarte testId="filter-konten">
                  <Zeile
                    label={t("verwaltung.filter.wartet")}
                    // Derselbe Wertvertrag wie jede Zeile: ohne Antwort „–"/„nicht abrufbar", nie
                    // eine Zahl ohne Daten (`zeilenWert.ts`).
                    wert={wertText(
                      wertBefund(
                        abfragelage(users, online),
                        users.data ? String(wartendeKonten(users.data).length) : null,
                        users.data !== undefined && wartendeKonten(users.data).length === 0,
                      ),
                      t("verwaltung.filter.keineWartenden"),
                    )}
                    testId="zeile-filter-wartet"
                    steuerung={
                      <button
                        type="button"
                        data-testid="knopf-filter-aufheben"
                        onClick={() => navigate(adminHref("konten"))}
                        className="rounded-[8px] border border-hairline px-2.5 py-1 text-[13px] text-text hover:bg-hairline-soft"
                      >
                        {t("verwaltung.filter.aufheben")}
                      </button>
                    }
                  />
                </Zeilenkarte>
              ) : null}
              {/* ADMIN-04 · SUCHE UND FILTER — alle drei wirken gemeinsam und stehen in der
                  Adresse. Die Auswahlfelder tragen `data-einst="wert"`: was sie zeigen, ist der
                  gesetzte Wert des Filters, kein Erklärtext (Textmesser H6). */}
              <Zeilenkarte testId="nutzer-filter">
                <Zeile
                  label={t("nutzerliste.suche")}
                  testId="zeile-nutzer-suche"
                  steuerung={
                    <input
                      type="search"
                      data-testid="nutzer-suche"
                      aria-label={t("nutzerliste.sucheHilfe")}
                      value={kontenFilter.suche}
                      onChange={(e) =>
                        setzeKontenFilter({ ...kontenFilter, suche: e.target.value }, true)
                      }
                      className="h-8 w-[14rem] min-w-0 max-w-full rounded-input border border-hairline bg-surface px-2 text-[13px] text-text"
                    />
                  }
                />
                <Zeile
                  label={t("nutzerliste.rolleTitel")}
                  testId="zeile-nutzer-rolle"
                  steuerung={
                    <span data-einst="wert" className="min-w-0">
                      <select
                        data-testid="nutzer-filter-rolle"
                        aria-label={t("nutzerliste.rolleTitel")}
                        value={kontenFilter.rolle ?? ""}
                        onChange={(e) =>
                          setzeKontenFilter(
                            {
                              ...kontenFilter,
                              rolle: e.target.value === "" ? null : (e.target.value as Role),
                            },
                            false,
                          )
                        }
                        className="h-8 max-w-full rounded-input border border-hairline bg-surface px-2 text-[13px] text-text"
                      >
                        <option value="">{t("nutzerliste.alle")}</option>
                        {ROLES.map((r) => (
                          <option key={r} value={r}>
                            {t(`role.name.${r}`)}
                          </option>
                        ))}
                      </select>
                    </span>
                  }
                />
                <Zeile
                  label={t("nutzerliste.zugangTitel")}
                  testId="zeile-nutzer-zugang"
                  steuerung={
                    <span data-einst="wert" className="min-w-0">
                      <select
                        data-testid="nutzer-filter-zugang"
                        aria-label={t("nutzerliste.zugangTitel")}
                        value={kontenFilter.zugang ?? ""}
                        onChange={(e) => {
                          const wert = e.target.value as KontoZugang | "";
                          setzeKontenFilter(
                            { ...kontenFilter, zugang: wert === "" ? null : wert },
                            false,
                          );
                        }}
                        className="h-8 max-w-full rounded-input border border-hairline bg-surface px-2 text-[13px] text-text"
                      >
                        <option value="">{t("nutzerliste.alle")}</option>
                        {ZUGAENGE.map((z) => (
                          <option key={z} value={z}>
                            {t(`nutzerliste.zugang.${z}`)}
                          </option>
                        ))}
                      </select>
                    </span>
                  }
                />
                {filterAktiv(kontenFilter) && !nurWartefilter && users.data !== undefined ? (
                  <Zeile
                    label={
                      gefilterteKonten.length === 0
                        ? t("nutzerliste.leer")
                        : t("nutzerliste.treffer", {
                            anzahl: gefilterteKonten.length,
                            gesamt: users.data.length,
                          })
                    }
                    wert={filterWorte}
                    ton={gefilterteKonten.length === 0 ? "kritisch" : "ruhig"}
                    testId={
                      gefilterteKonten.length === 0 ? "nutzer-filter-leer" : "nutzer-filter-stand"
                    }
                    steuerung={
                      <button
                        type="button"
                        data-testid="nutzer-filter-zuruecksetzen"
                        onClick={() => navigate(adminHref("konten"))}
                        className="rounded-[8px] border border-hairline px-2.5 py-1 text-[13px] text-text hover:bg-hairline-soft"
                      >
                        {t("nutzerliste.zuruecksetzen")}
                      </button>
                    }
                  />
                ) : null}
                {/* Nur lesbar und nur, wenn die Liste selbst steht: scheitert schon `/api/users`,
                    trägt die Fehlerbox der Liste den einen Ausweg („Erneut"). */}
                {verantwortung.isError && users.data !== undefined ? (
                  <Zeile
                    label={t("nutzerliste.verantwortung")}
                    wert={t("einst.wert.nichtAbrufbar")}
                    testId="zeile-verantwortung-fehler"
                  />
                ) : null}
              </Zeilenkarte>
              <Zeilenkarte testId="flaeche-nutzer">
                {nutzerOhneAusweg ? (
                  <div className="px-4 py-[13px]">
                    <Fehlerbox
                      label={t("einst.konten.nutzer")}
                      offline={nutzerBefund.art === "offline"}
                      onErneut={() => void users.refetch()}
                    />
                  </div>
                ) : zeigeNutzerStand ? (
                  <Zeile
                    label={t("einst.konten.nutzer")}
                    wert={wertText(nutzerBefund, t("einst.konten.leer"))}
                    testId="zeile-nutzer-stand"
                  />
                ) : null}
                {/* `filter=wartet` ist der Zugang „gesperrt" — dieselbe Auswahl wie
                    `wartendeKonten` (`!approved`), mit Suche und Rolle darüber. */}
                {gefilterteKonten.map((u) => (
                  <Zeile
                    key={u.id}
                    label={u.name}
                    wert={nutzerWert(u)}
                    schmalUntereinander
                    onOeffnen={() => geheZu("konten", `nutzer:${u.id}`)}
                  />
                ))}
              </Zeilenkarte>
              <Flaechenknopf
                testId="knopf-nutzer-hinzufuegen"
                onClick={() => geheZu("konten", "nutzerNeu")}
              >
                {t("einst.konten.hinzufuegen")}
              </Flaechenknopf>
              {/* ADMIN-06 · TEAMS — ein Mitgliedschaftsweg auf diesen Konten, keine Kopie davon. */}
              <Zeilenkarte testId="flaeche-teams">
                <Zeile
                  label={t("teams.titel")}
                  onOeffnen={() => geheZu("konten", "teams")}
                  testId="zeile-teams"
                />
              </Zeilenkarte>
              {/* ADMIN-04 · MEHRERE KONTEN — nur für die echte Verwaltungsrolle (in einer
                  Vorschaurolle ist diese Seite ohnehin gesperrt), und der Server prüft jeden
                  einzelnen Aufruf. Ein Schalter, kein Chevron: hier öffnet sich keine Karte. */}
              {role === "admin" && users.data !== undefined ? (
                <>
                  <Zeilenkarte testId="nutzer-sammel">
                    <Zeile
                      label={t("nutzerliste.sammel.titel")}
                      testId="zeile-sammel"
                      steuerung={
                        <input
                          type="checkbox"
                          data-testid="sammel-schalter"
                          aria-label={t("nutzerliste.sammel.titel")}
                          checked={sammelOffen}
                          onChange={(e) => setSammelOffen(e.target.checked)}
                          className="accent-brand"
                        />
                      }
                    />
                  </Zeilenkarte>
                  {sammelOffen ? <Sammelbearbeitung konten={gefilterteKonten} /> : null}
                </>
              ) : null}
              {canPreview ? (
                <Zeilenkarte>
                  <Zeile
                    label={t("role.viewAs")}
                    wert={previewActive ? t(`role.name.${role}`) : t("einst.konten.ansichtAus")}
                    onOeffnen={() => geheZu("konten", "ansichtRolle")}
                    testId="zeile-ansicht-rolle"
                  />
                </Zeilenkarte>
              ) : null}
              <Kicker>{t("einst.rollen.kicker")}</Kicker>
              <Zeilenkarte>
                {ROLES.map((r) => (
                  <Zeile
                    key={r}
                    label={t(`role.name.${r}`)}
                    wert={freiheiten(r)}
                    onOeffnen={() => geheZu("konten", `rolle:${r}`)}
                    testId={`zeile-rolle-${r}`}
                  />
                ))}
              </Zeilenkarte>
              {/* R-0756: offene und erledigte Prüfaufträge je Person — dieselbe Ableitung wie in
                  der Auswertung (`auftraegeJePerson`). Erst sichtbar, wenn die Übersicht antwortet. */}
              {pruefOverview.data ? (
                <>
                  <Kicker>{t("prueferzuweisung.person.titel")}</Kicker>
                  <Zeilenkarte testId="flaeche-pruefauftraege">
                    {auftragsZeilen.length === 0 ? (
                      <Zeile label={t("prueferzuweisung.person.leer")} />
                    ) : (
                      auftragsZeilen.map((z) => (
                        <Zeile
                          key={z.userId}
                          label={z.name ?? t("prueferzuweisung.person.unbekannt")}
                          wert={auftragsWert(z.open, z.done)}
                          testId={`zeile-pruefauftraege-${z.userId}`}
                        />
                      ))
                    )}
                  </Zeilenkarte>
                </>
              ) : null}
            </>
          ) : null}

          {section === "ki" ? (
            <Zeilenkarte>
              <Zeile
                label={t("adm.ai.title")}
                wert={wert(
                  aiConfig,
                  // JOB 3134: derselbe Name wie auf der Karte (JOB 3120: ein Dienst, ein Name) —
                  // hier stand die rohe Kennung, während die Karte „ChatGPT (OpenAI) · …" sagte.
                  // `provider`/`model` ist der Anbieter, den die gespeicherte Wahl bestimmt.
                  aiConfig.data
                    ? `${anbieterUndModell(aiConfig.data.model ?? aiConfig.data.provider)} · ${
                        aiConfig.data.mode === "model"
                          ? t("adm.ai.modeModel")
                          : t("adm.ai.modeDemo")
                      }`
                    : null,
                )}
                onOeffnen={() => geheZu("ki", "ki")}
                testId="zeile-ki"
              />
              {/* REF-03: die Referenz-KI als eigene Prüfrolle. Der Wert kommt aus derselben
                  Konfiguration wie die KI-Zeile — „erlaubt" ist kein Prüfnachweis; den Zustand je
                  Option nennt erst die Karte. */}
              <Zeile
                label={t("referenzpruefung.einstieg.titel")}
                wert={wert(
                  aiConfig,
                  aiConfig.data
                    ? referenzAus(aiConfig.data).length > 0
                      ? t("referenzpruefung.einstieg.wert", {
                          anzahl: referenzAus(aiConfig.data).length,
                        })
                      : t("referenzpruefung.einstieg.aus")
                    : null,
                )}
                onOeffnen={() => geheZu("ki", "kiReferenz")}
                testId="zeile-ki-referenz"
              />
              <Zeile
                label={t("adm.ai.accessTitle")}
                wert={wert(
                  aiConfig,
                  aiConfig.data
                    ? t("einst.ki.aktivZahl", {
                        count: aiAccessRows(aiConfig.data).filter((r) => r.state === "active")
                          .length,
                      })
                    : null,
                )}
                onOeffnen={() => geheZu("ki", "kiZugaenge")}
                testId="zeile-ki-zugaenge"
              />
              <Zeile
                label={t("adm.presets.title")}
                wert={wert(
                  presets,
                  presets.data ? String(presets.data.length) : null,
                  (presets.data?.length ?? 0) === 0,
                )}
                onOeffnen={() => geheZu("ki", "kiFunktionen")}
                testId="zeile-ki-funktionen"
              />
              <Zeile
                label={t("einst.ki.grenzen")}
                wert={wert(
                  uploadLimitsQ,
                  uploadLimitsQ.data
                    ? t("einst.ki.grenzeWert", {
                        mb: uploadLimitsQ.data.maxAttachmentBytes / 1_000_000,
                      })
                    : null,
                )}
                onOeffnen={() => geheZu("ki", "kiGrenzen")}
                testId="zeile-ki-grenzen"
              />
              <Zeile
                label={t("adm.ext.title")}
                wert={wert(
                  extPolicy,
                  extPolicy.data ? t(`adm.ext.stage.${extPolicy.data.stage}`) : null,
                )}
                onOeffnen={() => geheZu("ki", "kiExtern")}
                testId="zeile-ki-extern"
              />
              <Zeile
                label={t("adm.dup.title")}
                wert={wert(
                  dupSettingsQ,
                  dupSettingsQ.data
                    ? t("einst.ki.dupWert", {
                        prozent: Math.round(dupSettingsQ.data.minConfidence * 100),
                      })
                    : null,
                )}
                onOeffnen={() => geheZu("ki", "kiDup")}
                testId="zeile-ki-dup"
              />
              {/* produkt:20261013:produktbudget-anwender-admin: ohne eigenen Zeilenwert — Beträge,
                  Verbrauch und Stand stehen erst in der Karte, aus genau einer Abfrage. */}
              <Zeile
                label={t("produktbudget.titel")}
                onOeffnen={() => geheZu("ki", "produktbudget")}
                testId="zeile-ki-produktbudget"
              />
            </Zeilenkarte>
          ) : null}

          {/* Quellen und Daten: der Papierkorb wohnt hier, Import und die Uploadgrenzen behalten
              ihren bisherigen Bedienort und werden von hier VERWIESEN (Vorlage: „vorhandene
              Daten-/Uploadgrenzen über eindeutigen Verweis auf ihren bisherigen Bedienort"). */}
          {section === "quellen" ? (
            <>
              <Zeilenkarte>
                <BereichsZeile id="import" testId="zeile-import" />
                <Zeile
                  label={t("adm.trash.title")}
                  wert={wert(
                    trash,
                    trash.data ? String(trash.data.length) : null,
                    (trash.data?.length ?? 0) === 0,
                  )}
                  onOeffnen={() => geheZu("quellen", "papierkorb")}
                  testId="zeile-papierkorb"
                />
                <Kurzlink
                  label={t("einst.ki.grenzen")}
                  to={adminHref("ki", "kiGrenzen")}
                  testId="zeile-grenzen-verweis"
                />
              </Zeilenkarte>
              {quellenAus ? <Kicker>{t("einst.modul.weg")}</Kicker> : null}
            </>
          ) : null}

          {/* Vorführdaten: EIN Auffindeort für die allgemeinen Demodaten, die Pakete aus
              JOB 3277/3326 und das Aufräumen von Testimporten. ADMIN-16: Pakete und Aufräumen
              standen bis hierher als Kästen auf /import und wurden von hier nur VERWIESEN; jetzt
              ist dies ihr einziger Bedienort. Sie hängen damit auch nicht mehr am Schalter
              „Erweiterte Module" — das Recht prüft weiterhin der Server (`users.manage`). Der Wert
              rechts sagt vor dem Öffnen, worum es geht: erfundene Daten bzw. ALLE Importe. */}
          {section === "vorfuehrdaten" ? (
            <Zeilenkarte>
              <Zeile
                label={t("adm.ziel.demo")}
                wert={wert(
                  demoStatus,
                  demoStatus.data?.present
                    ? t("einst.daten.demoDa", { count: demoStatus.data.count })
                    : null,
                  demoStatus.data !== undefined && !demoStatus.data.present,
                )}
                onOeffnen={() => geheZu("vorfuehrdaten", "demo")}
                testId="zeile-demodaten"
              />
              <Zeile
                label={t("betriebdemo.ziel.pakete")}
                wert={t("betriebdemo.wert.fiktiv")}
                onOeffnen={() => geheZu("vorfuehrdaten", "pakete")}
                testId="zeile-demopakete"
              />
              <Zeile
                label={t("betriebdemo.produkt.titel")}
                onOeffnen={() => geheZu("vorfuehrdaten", "produktwissen")}
                testId="zeile-produktwissen"
              />
              <Zeile
                label={t("betriebdemo.ziel.testimporte")}
                wert={t("betriebdemo.wert.alleImporte")}
                onOeffnen={() => geheZu("vorfuehrdaten", "testimporte")}
                testId="zeile-testimporte"
              />
            </Zeilenkarte>
          ) : null}

          {section === "funktionen" ? <AdminFunktionskatalog /> : null}
          {section === "sicherheit" ? (
            <SicherheitsZeilen wert={wert} oeffne={(karte) => geheZu("sicherheit", karte)} />
          ) : null}

          {/* Berichte und Analyse: ausschließlich Kurzlinks auf vorhandene Bereiche — kein Ziel
              bekommt hier einen zweiten Bedienort, und keine Rechte-/Modulgrenze verschiebt sich. */}
          {section === "berichte" ? (
            <>
              <Zeilenkarte>
                <BereichsZeile id="analytics" testId="zeile-analytics" />
                {analyticsSichtbar ? (
                  <Kurzlink
                    label={t("cmd.audit")}
                    to={ANALYTICS_AUDIT_PATH}
                    testId="zeile-analytics-audit"
                  />
                ) : null}
                <BereichsZeile id="output" testId="zeile-output" />
                <BereichsZeile id="graph" testId="zeile-graph" />
                <BereichsZeile id="kapital" testId="zeile-kapital" />
              </Zeilenkarte>
              {berichteAus ? <Kicker>{t("einst.modul.weg")}</Kicker> : null}
            </>
          ) : null}

          {section === "system" ? (
            <>
              <Zeilenkarte>
                <Zeile
                  label={t("farbwelt.titel")}
                  onOeffnen={() => geheZu("system", "farbwelt")}
                  testId="zeile-farbwelt"
                />
                <Zeile
                  label={t("adm.ready.title")}
                  wert={bereitschaftWert}
                  onOeffnen={() => geheZu("system", "bereitschaft")}
                  testId="zeile-bereitschaft"
                />
                {/* JOB 4025 (KUNDENBETRIEB-BACKUP): die Sicherung wohnt neben der Bereitschaft —
                    beides sind Auskünfte über den Zustand des Hauses, keine Handlungen. Bis hierher
                    konnte ein Betreiber ohne Terminal nicht erfahren, ob seine Sicherung je gelaufen
                    ist; ab hier steht die Antwort hinter dieser Zeile. */}
                <Zeile
                  label={t("adm.backup.title")}
                  wert={sicherungWert}
                  onOeffnen={() => geheZu("system", "sicherung")}
                  testId="zeile-sicherung"
                />
                {/* R-1034 / FR-I18N-02: der Bedienort der Übersetzungspflege. Der Wert ist eine
                    feste Beschreibung, keine Zahl — die Karte lädt ihren Bestand erst beim Öffnen. */}
                <Zeile
                  label={t("uebersetzungen.titel")}
                  wert={t("uebersetzungen.zeileWert")}
                  onOeffnen={() => geheZu("system", "uebersetzungen")}
                  testId="zeile-uebersetzungen"
                />
                {/* Bis JOB 3060 saß das Stufe-2-Häkchen in der Seitenleiste, bis JOB 3337 unter
                    „Konten". Hier ist sein Ort: die Vorlage führt „Erweiterte Module" unter System,
                    neben der Bereitschaft — und genau hierauf zeigt der Hinweis unter einem
                    ausgeschalteten Bereich. */}
                <Zeile
                  label={t("role.stage2")}
                  wert={stufe2 ? t("einst.an") : t("einst.aus")}
                  testId="zeile-stufe2"
                  steuerung={
                    <input
                      type="checkbox"
                      aria-label={t("role.stage2")}
                      checked={stufe2}
                      onChange={(e) => setStufe2(e.target.checked)}
                      className="accent-brand"
                    />
                  }
                />
              </Zeilenkarte>
              {/* ADMIN-15: Unternehmensprofil und interne Richtlinien haben ihren eigenen Bedienort
                  (`/unternehmen`); hier steht nur der Verweis dorthin. Die feste Markenwahl unter
                  „Vorführdaten" bleibt davon unberührt. */}
              <Zeilenkarte>
                <Kurzlink
                  label={t("unternehmen.verwaltung.zeile")}
                  to={UNTERNEHMEN_PFAD}
                  testId="zeile-unternehmen"
                />
              </Zeilenkarte>
              {/* „Werkseinstellungen in eindeutigem eigenen Abschnitt" (Vorlage): eine eigene Karte,
                  damit der Reset nicht neben einem Häkchen steht, das man versehentlich trifft. */}
              <Zeilenkarte>
                <Zeile
                  label={t("adm.factory.title")}
                  wert={wert(
                    factoryResetStatus,
                    factoryResetStatus.data
                      ? factoryResetStatus.data.available
                        ? t("einst.daten.werkVerfuegbar")
                        : t("einst.daten.werkNicht")
                      : null,
                  )}
                  onOeffnen={() => geheZu("system", "werk")}
                  testId="zeile-werkseinstellungen"
                />
              </Zeilenkarte>
            </>
          ) : null}
        </>
      )}
    </EinstellungenSeite>
  );
}

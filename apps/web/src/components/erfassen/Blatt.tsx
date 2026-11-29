import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { ReactNode, RefObject } from "react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useSearchParams } from "react-router-dom";
import { ApiError } from "../../api/client";
import { type CreateFromDocumentRequest, endpoints } from "../../api/endpoints";
import { useDrafts, useGaps, useKos } from "../../api/hooks";
import type {
  AssistResult,
  Confidentiality,
  DraftPayload,
  KnowledgeType,
  SchutzdatenArt,
  StructureResult,
} from "../../api/types";
import { type VorlagenBezug, befundeAus } from "../../api/vorlagen";
import { useSession } from "../../app/AuthContext";
import { ImageDescribeProvider } from "../../app/ImageDescribeContext";
import {
  NavGuardSaveError,
  WACHE_FLAECHE,
  useNavGuard,
  useUnloadGuard,
} from "../../app/NavGuardContext";
import { useToast } from "../../app/ToastContext";
import { useLiveKnowledgeCheck } from "../../hooks/useLiveKnowledgeCheck";
import {
  type AuswahlModus,
  type TextAuswahl,
  auswahlImFeld,
  auswahlNochGueltig,
  auswahlUebernehmen,
} from "../../lib/auswahlAssist";
import {
  applyBodyAssist,
  applySpellingAssistPreservingHtml,
  applyStructureProposal,
  bodyTextForAssist,
  structureCardKnowledgeType,
  structureProposalTitleOnly,
  withDecidedKnowledgeType,
} from "../../lib/bodyAiAssist";
import { objectRawHref } from "../../lib/bodyFileLink";
import {
  ASSIST_ACTIONS,
  type AssistAction,
  assistActionInstructionKey,
  assistActionLabelKey,
} from "../../lib/captureAiAssist";
import { readGapId, resolveGapQuestion } from "../../lib/captureFromGap";
import {
  FRONT_DOOR_STRUCTURING_UNAVAILABLE_KEY,
  buildFrontDoorPayload,
  buildFrontDoorStructureInput,
  createFrontDoorDraft,
  deriveFrontDoorTitle,
  frontDoorBodyFromDraft,
  submitFrontDoorDraft,
  withFrontDoorSaveTimeout,
} from "../../lib/captureFrontDoor";
import { CONFIDENTIALITY_LEVELS, confidentialityOf } from "../../lib/confidentiality";
import {
  createConflictOffersRestart,
  createOperationIsSettled,
  newCreateOperationId,
} from "../../lib/createOperation";
import { isDemoContext } from "../../lib/demoPilotPath";
import { deriveStatus } from "../../lib/displayStatus";
import { CLEARED_DRAFT_BODY_HTML } from "../../lib/draftBody";
import { KNOWLEDGE_TYPES_DRAFT } from "../../lib/draftForm";
import { erfassenFehlersatz } from "../../lib/erfassenFehlersatz";
import { dominantCategory, pickExampleKo } from "../../lib/intakeExample";
import { INTAKE_STARTERS, type IntakeStarter } from "../../lib/intakeStarters";
import { deriveIntakeSuggestion } from "../../lib/intakeSuggestion";
import { kiBremsSatz } from "../../lib/kiBremse";
import { REASONER_ENTWURF_FLAECHE, ergebnisStufeFuerVorschlag } from "../../lib/kiHerkunft";
import { useNetzOnline } from "../../lib/netzzustand";
import { pruefHref } from "../../lib/objektbezug";
// JOB 3266 (D1): dasselbe Datumsformat wie überall sonst in der Oberfläche — und dieselbe
// Ehrlichkeit: ein fehlender oder unlesbarer Zeitwert wird `null`, nicht ein erfundenes Datum.
import { toReasonerLocale } from "../../lib/reasonerLocale";
import { draftProvenance } from "../../lib/reasonerProvenance";
import { isEmptyHtml } from "../../lib/richText";
import { type SpeechRec, diktatSprache, makeRec } from "../../lib/speechDictation";
import { hasSpeechRecognition, istIosGeraet } from "../../lib/speechSupport";
import { type Speicherzustand, speicherzustand } from "../../lib/speicherzustand";
import type { TitelMitQuelle } from "../../lib/titelRangfolge";
import { useAiBillable } from "../../lib/useAiBillable";
import { umfangKurz } from "../../lib/vorschauUmfang";
import { AiAssistInstructions } from "../AiAssistBox";
import { AiAusfuehrerZeile } from "../AiAusfuehrerZeile";
import { AiCostHint } from "../AiCostHint";
import { AiGeneratedNotice } from "../AiGeneratedNotice";
import { Begriffshinweise } from "../Begriffshinweise";
// JOB 3426: die EINE Entwurfsliste des Produkts (Suche, Sortierung, Löschen) — bis hierher nur im
// alten Arbeitsraum verdrahtet, siehe der Block an ihrem Aufruf unten.
import { CaptureDraftList } from "../CaptureDraftList";
import { DemoBanner } from "../DemoBanner";
import { DraftBodyGallery } from "../DraftBodyGallery";
import { leerzustandsZeile } from "../EmptyStateCtas";
import { HelpTip } from "../HelpTip";
import { RichTextEditor } from "../RichTextEditor";
import { RoleLink } from "../RoleLink";
import { VorlagenWahl, befundText } from "../VorlagenWahl";
import { LiveReactionZone } from "../capture/intake/LiveReactionZone";
import { useSprachaufnahme } from "../sprache/useSprachaufnahme";
import { ErgebnisStufeMarke } from "../trust/ErgebnisStufeMarke";
import { StatusPill } from "../trust/StatusPill";
import type { DisplayStatus } from "../trust/types";
import { Button } from "../ui";
import { LueckenInterviewAngebot } from "./LueckenInterviewAngebot";
import { Menue, MenueEintrag, MenueFlaeche, MenueTrenner } from "./Menue";
import { NegativwissenHinweis } from "./NegativwissenHinweis";
import {
  SymbolBild,
  SymbolDatei,
  SymbolHilfe,
  SymbolKi,
  SymbolMehr,
  SymbolMikrofon,
} from "./Symbole";
import { BLATT_HILFE_THEMEN } from "./hilfe";
import { BLATT_WEGE, BLATT_WEG_PARAMETER, blattWegAusAdresse, blattWegLabelKey } from "./wege";

// ================================================================================================
// JOB 3062 · H3 — EIN BLATT WIE IN PAGES.
// ================================================================================================
//
// PEDIS URTEIL ZUM ALTEN STAND (04.09. 06:50): „Das Erfassen von Wissen schreckt jeden ab … Text
// über Text über Text." Drei Flächen für einen Zweck (Capture 6297 Zeilen, CaptureFrontDoor 1686,
// KnowledgeIntake 175), ein Standardweg-Kasten, eine Modus-Leiste, Status- und Bereitschaftskarten,
// 42 Hilfe-Tipps — und der Mensch wollte nur einen Satz aufschreiben.
//
// PEDIS VORGABE (04.09. 07:58): „Stelle 100 % sicher, dass wir keine Funktion verlieren. Orientiere
// dich an Pages, arbeite mit Untermenüs. Behalte die klare Linie bei."
//
// DIESE DATEI IST DIE FLÄCHE: eine Werkzeugzeile, ein weißes Blatt mit Titel und Text, unten rechts
// zwei Knöpfe. Alles, was die drei Seiten konnten, liegt in den Untermenüs der Zeile — der Ort je
// Funktion steht im Funktionsinventar des Auftrags (§5a) und wird von
// `tests/design/h3-funktionsinventar.test.ts` an der GEBAUTEN Seite nachgefahren.
//
// SIE ERSETZT, SIE ERGÄNZT NICHT: Die gesamte Logik der Vordertür (Entwurf laden/speichern,
// Einreichen, Vorgangsschlüssel, Standkonflikt, KI-Vorschlag, Navigations- und Entladewächter) ist
// hierher UMGEZOGEN — `CaptureFrontDoor.tsx` hat sie nicht mehr, sondern rendert dieses Blatt. Die
// Kommentare der einzelnen Entscheidungen sind mitgezogen, weil ihre Begründung unverändert gilt.
//
// DER ARBEITSRAUM KOMMT ALS BAUTEIL VON AUSSEN (`arbeitsraum`), nicht per Import: Interview,
// Dateiimport und Expertenformular leben weiter in `pages/Capture.tsx`, und ein Import von dort
// würde einen Ring bauen (Capture → Blatt → Capture). Die drei Seiten reichen das Bauteil herein.

export type ArbeitsraumModus = "interview" | "datei" | "formular";

// FR-MOB-03 / R-1018 (Aufnahme `gesamt-dialog-bedienung`) — die zwei Verlust-Rückfragen des
// Blattes. Sie standen als `window.confirm` da, also als Systemdialog des Betriebssystems; auf dem
// Telefon ist das ein fremdes Fenster ausserhalb der Anwendung. Jetzt fragt das Blatt SELBST, in
// einer Zeile unter der Werkzeugzeile (`rueckfrageZeile`). `null` heisst „keine Frage offen".
type BlattRueckfrage = { art: "verwerfen" } | { art: "oeffnen"; entwurfId: string };

// Die Frage benennt die Zeile für Hilfsmittel (`aria-labelledby`) — wer auf „Weiter bearbeiten"
// landet, hört zuerst, worum es geht.
const BLATT_RUECKFRAGE_ID = "blatt-rueckfrage-text";

/**
 * JOB 3378 (UX-18-M1): Womit ein Arbeitsraum SEIN Wegziel auszeichnet — den Bedienknopf, den ein
 * über die Adresse hergekommener Mensch als nächsten Schritt sucht. Der Wert ist der Modus
 * (`ArbeitsraumModus`), damit ein Arbeitsraum mit mehreren Modi je Modus ein eigenes Ziel benennen
 * kann.
 *
 * BEWUSST NICHT EXPORTIERT: der Name muss auf der anderen Seite ohnehin als JSX-Attributliteral
 * stehen (`data-wegziel="datei"` in `components/CaptureFileImport.tsx`) — ein Import brächte dort
 * nichts, weil ein berechneter Attributname in JSX nicht typgeprüft werden kann. Es ist dieselbe
 * Lage wie bei `data-testid`. Die Bindung hält stattdessen der TYP: die auszeichnende Stelle
 * schreibt ihren Wert als `ArbeitsraumModus`, und dieser Typ kommt aus genau dieser Datei.
 */
const BLATT_WEGZIEL = "data-wegziel";

/**
 * SPEICHERN-ERHOLUNG: der Abbruch eines ohne Netz angehaltenen Speicherns, weil der Mensch die
 * Eingabe inzwischen verworfen hat. Eine eigene Klasse, damit `save.onError` ihn von einem echten
 * Fehlschlag unterscheiden kann — er ist keiner und bekommt keinen Fehlersatz.
 */
class WartendesSpeichernVerworfen extends Error {
  constructor() {
    super("Wartendes Speichern verworfen");
    this.name = "WartendesSpeichernVerworfen";
  }
}

/**
 * SPEICHERN-ERHOLUNG (Nacharbeit 1): der beim Klick EINGEFRORENE Stand eines Speicherns. Aus ihm
 * baut `save.mutationFn` die Nutzlast und `save.onMutate` den Bezugspunkt „gesichert" — beide
 * sehen denselben Wert, auch wenn die Mutation ohne Netz wartet und danach weitergetippt wurde.
 */
interface Speicherauftrag {
  readonly title: string;
  readonly bodyHtml: string;
  readonly confidentiality: Confidentiality;
  readonly gewaehlteVertraulichkeit: Confidentiality | undefined;
  readonly kategorie: string;
  // FR-STR-01: die entschiedene Wissensart (aus dem Ordnen-Vorschlag übernommen oder geladen).
  readonly wissensart: KnowledgeType | undefined;
  readonly activeDraftId: string | null;
  readonly bodyNieGeliefert: boolean;
  readonly fallbackTitle: string;
  // produkt:20261007:templates-default: Vorlage + Fassung + Space, eingefroren wie der Bereich.
  readonly vorlage: VorlagenBezug | null;
  /** Trug dieses Blatt je einen Bezug? Nur dann reist `null` als ausdrückliches „frei" mit. */
  readonly vorlageBekannt: boolean;
}

/**
 * produkt:20261007:templates-default — der Vorlagenbezug am Rumpf. Ein Blatt, das nie eine Vorlage
 * hatte, schickt das Feld NICHT mit (die Nutzlast bleibt wie bisher); hatte es eine und ist jetzt
 * frei, reist `null`, damit der partielle Merge den alten Bezug wirklich löst.
 */
function mitVorlage(
  rumpf: DraftPayload,
  vorlage: VorlagenBezug | null,
  bekannt: boolean,
): DraftPayload {
  return vorlage || bekannt ? { ...rumpf, vorlage } : rumpf;
}

/** Der Vergleichsstand für `savedStateRef` — genau die Felder, die das Dirty-Prädikat liest. */
function abgesendetAus(auftrag: Speicherauftrag): {
  title: string;
  bodyHtml: string;
  confidentiality: Confidentiality;
  kategorie: string;
  wissensart: KnowledgeType | undefined;
} {
  return {
    title: auftrag.title,
    bodyHtml: auftrag.bodyHtml,
    confidentiality: auftrag.confidentiality,
    kategorie: auftrag.kategorie,
    wissensart: auftrag.wissensart,
  };
}

/** SPEICHERN-ERHOLUNG: der Farbton je Lage — neutral, Warnung, Fehler, bestätigt. */
const SPEICHERLAGE_TON: Record<Speicherzustand, string> = {
  laeuft: "text-muted",
  wartet: "text-trust-warn-text",
  fehlgeschlagen: "text-trust-crit-text",
  gespeichert: "text-trust-pos-text",
};

export type ArbeitsraumFabrik = (args: {
  modus: ArbeitsraumModus;
  /**
   * AUFNAHME 20260922 · WISSEN-INTERVIEW (R-0091): das Thema, zu dem das Blatt nach einer Vorschau
   * ohne Treffer ein Lücken-Interview angeboten hat. `null`, wenn der Arbeitsraum anders geöffnet
   * wurde.
   */
  thema: string | null;
  /** Der Arbeitsraum hat einen Entwurf gesichert — das Blatt übernimmt ihn und kommt zurück. */
  onEntwurfInsBlatt: (entwurfId: string) => void;
  /**
   * JOB 3282 (EDITOR-R26): Der Arbeitsraum ist ABGEBROCHEN worden und hat nichts mehr zu zeigen —
   * das Blatt nimmt die Fläche zurück.
   *
   * DER BELEGTE BEFUND (Codex, Nutzerprüfung review26-ki-editor, 08.09., Live 1.185): „Nach
   * Abbrechen blieb /erfassen auch neun Sekunden später ohne Editor stehen." Der Weg dorthin:
   * `arbeitsraumOeffnen("datei")` setzt die Ansicht auf „datei", und ab da rendert das Blatt seinen
   * Arbeitsraum statt seines Schreibfeldes. „Abbrechen" räumte darin den Import-Zustand — aber die
   * ANSICHT gehört dem Blatt, und niemand sagte ihm Bescheid. Zurück kam man nur über die Adresse.
   *
   * DAS IST PFLICHT UND NICHT OPTIONAL: Drei Seiten reichen den Arbeitsraum herein (`Capture`,
   * `CaptureFrontDoor`, `KnowledgeIntake`). Wäre der Rückweg optional, hätte ihn eine davon
   * vergessen können — genau die Klasse, an der `documentTitle` im `RichTextEditor` schon einmal
   * hing. So zählt der Compiler die Einbindungen selbst auf.
   */
  onZurueckInsBlatt: () => void;
}) => ReactNode;

type Ansicht = "blatt" | ArbeitsraumModus;

// Freie Anweisungen reisen unverändert mit, auch wenn der Mensch nach einem Fehler wiederholt.
type AssistRequest = AssistAction | { instruction: string };

/**
 * Die zuletzt versuchte Handlung (Auftrag §9) — das, was „Erneut versuchen" wiederholt.
 *
 * Die KI-Hilfe führt ihre Handlung MIT: ohne sie wäre „wiederhole die letzte KI-Hilfe" eine
 * Handlung, die der Mensch nicht bestellt hat. Struktur und Assistent sind getrennte Fälle, weil
 * sie getrennte Wege sind (`task: "structure"` bzw. `task: "assist"`).
 */
type LetzteAktion =
  | { art: "laden" | "speichern" | "einreichen" | "struktur" }
  | { art: "assist"; aktion: AssistRequest };

// ================================================================================================
// JOB 3353 · B — DIE GESPERRTE CLOUD IST KEIN „irgendwas ist schiefgegangen".
// ================================================================================================
//
// GEMESSEN (Codex 21:57, Live 1.202): „KI → Rechtschreibung" endete in der generischen Karte
// `fd.errAssist`. Der Server hatte den Grund die ganze Zeit gewusst — der Text galt als vertraulich,
// die Cloud-KI durfte ihn nicht bearbeiten —, aber er reiste als 500, und ein 500 heisst für die
// Fläche „kaputt". Pedi stand vor einer Karte ohne Weg, obwohl es drei gibt: sichern, umstufen,
// lokale KI wählen.
//
// JETZT typisiert die Route diesen einen Ausgang (409, `CONFIDENTIAL_CLOUD_BLOCKED`) und liefert den
// anzeigbaren Satz gleich mit, in der Sprache des Requests. Hier wird er nur noch DURCHGEREICHT.
//
// WARUM DIE KENNUNG HIER GETIPPT UND NICHT IMPORTIERT IST: keine Datei unter `apps/web/src` darf
// aus `services/` importieren (Wächter, belegt in `apps/web/src/auth/job2686-sso-klick-mounted.test.tsx:38`).
// Die Zeichenkette ist der Drahtvertrag; ihre eine Quelle steht in
// `services/app/src/routes/reasoner-routes.ts` (`CONFIDENTIAL_CLOUD_BLOCKED`). Dass beide Seiten
// dieselbe meinen, misst der gemountete Test in `tests/ask-c02/`, nicht ein Kommentar.
//
// NUR DIESE EINE KENNUNG. Jeder andere Fehler — Zeitlimit, Modellstörung, Netz — behält seinen
// bisherigen Satz; die Fläche deutet nichts um, was der Server nicht ausdrücklich benannt hat.
const CLOUD_GESPERRT_CODE = "CONFIDENTIAL_CLOUD_BLOCKED";

// KI-WAHL-BETRIEBSABNAHME · N-0070: die Aufgaben, die die KI-Palette des Blattes auslöst —
// Strukturieren und alle Umformulier-Wege (Werksaktionen, freie Anweisung, Vorlagen).
const KI_PALETTE_AUFGABEN = ["structure", "assist"] as const;

// Aufnahme gesamt-integrations-api (R-0842): die ZWEITE ausdrücklich benannte Kennung. Hat die
// KI-Bremse des Servers abgewiesen (`KI_ANFRAGEN_GEBREMST`), steht ihr Satz mit Wartezeit da —
// für Strukturierung und Assistent gleichermassen (`kiBremsSatz`, apps/web/src/lib/kiBremse.ts).
function kiFehlerMeldung(err: unknown, rueckfall: string): string {
  const bremsSatz = kiBremsSatz(err);
  if (bremsSatz) {
    return bremsSatz;
  }
  return err instanceof ApiError && err.code === CLOUD_GESPERRT_CODE ? err.message : rueckfall;
}

// JOB 2705 (R2-23 b), unverändert übernommen: Der LADEPFAD meldet einen LADEFEHLER. Eine fachliche
// Servermeldung gewinnt; alles Technische („Failed to fetch") bekommt den ehrlichen Satz.
//
// ================================================================================================
// JOB 3782 — MIT EINER AUSNAHME, UND SIE HAT EINEN GRUND.
// ================================================================================================
// Seit diesem Auftrag hat der Entwurfsabruf eine Frist (`api/endpoints.ts`, `DRAFT_LOAD_TIMEOUT_MS`).
// Läuft sie ab, wirft der Client einen `ApiError(408, "TIMEOUT", …)` — und dessen Meldung ist ein
// DEUTSCHER TECHNIKSATZ aus `api/client.ts` („… wurde clientseitig abgebrochen"), der in einer
// englischen oder niederländischen Fläche nichts zu suchen hat. Die Regel von JOB 2705 („die
// Servermeldung gewinnt") trägt hier nicht: dieser Fehler kommt gar nicht vom Server, es ist die
// eigene Fläche, die aufgehört hat zu warten. Also gilt für ihn der übersetzte Rückfallsatz
// `fd.errLoadFailed`, den es in DE/EN/NL bereits gibt — kein neuer Katalogschlüssel.
//
// GEPRÜFT WERDEN BEIDE KENNZEICHEN (`code` UND `status`), weil sie zusammen die eine Quelle
// bezeichnen: `client.ts` setzt beide in derselben Zeile. Ein Server, der 408 ohne diesen Code
// schickte, wäre eine fachliche Auskunft und behielte seinen Satz.
function ladeFehlerMeldung(err: unknown, rueckfall: string): string {
  if (err instanceof ApiError) {
    return err.code === "TIMEOUT" && err.status === 408 ? rueckfall : err.message;
  }
  return rueckfall;
}

// Diktiertes reist als Absatz in den Rumpf — derselbe Weg, den jeder getippte Absatz nimmt.
function diktatAnhaengen(bodyHtml: string, text: string): string {
  const satz = text.trim();
  if (!satz) {
    return bodyHtml;
  }
  const abschnitt = `<p>${satz
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")}</p>`;
  return isEmptyHtml(bodyHtml) ? abschnitt : `${bodyHtml}${abschnitt}`;
}

/**
 * JOB 3114 (UX-05): Die `id` des Erklärsatzes am Vertraulichkeits-Menü. Sie steht als Konstante,
 * weil sie an ZWEI Stellen dieselbe sein muss — am Satz selbst und im `aria-describedby` des
 * Menüknopfs. Zwei getippte Zeichenketten wären die Bauform, in der ein Verweis ins Leere zeigt.
 */
const BLATT_VERTRAULICHKEIT_HINWEIS_ID = "blatt-vertraulichkeit-hinweis";

/**
 * R-0658 (BEN, Nacharbeit 5): die `id` der Schutzdatenwarnung — aus demselben Grund eine Konstante
 * wie oben: Warnung und `aria-describedby` der Erfolgszeile müssen dieselbe Kennung tragen.
 */
const BLATT_SCHUTZDATEN_WARNUNG_ID = "blatt-schutzdaten-warnung";

/**
 * JOB 3141 (CAP-P1): Die `id` des Satzes, der sagt, warum das Blatt gerade nichts annimmt. Aus
 * demselben Grund eine Konstante wie oben: sie steht am Satz UND im `aria-describedby` des
 * Titelfeldes — der eine Grund gilt für beide Felder, also darf er nicht zweimal getippt werden.
 */
const BLATT_LADEN_HINWEIS_ID = "blatt-laden-hinweis";

/**
 * N-0084 — DIE AUSGANGSFRAGE ÜBER DEM EDITOR.
 *
 * Befund (Seiteninventar 08.09.): „Wissen erfassen" aus einer Lücke öffnete `/erfassen?gap=<id>`,
 * und seit `/erfassen` das Blatt rendert, stand dort ein leerer Editor ohne den Wortlaut der Frage —
 * die Karte mit der Ausgangsfrage lag nur im alten Arbeitsraum. Man musste sich die Frage merken.
 *
 * Dieselbe Auflösung wie im Arbeitsraum (`resolveGapQuestion`): der Text kommt nur aus der
 * serverseitig berechtigungsgefilterten Lückenliste; eine redigierte oder unbekannte Lücke zeigt
 * nichts. Eine eigene Komponente, damit die Lückenliste NUR bei `?gap=` abgefragt wird.
 */
/** R-1626: der Adressparameter des Themas (Einstieg aus `lib/meineEinzelquellen.ts`). */
const BLATT_THEMA_PARAMETER = "thema";

function BlattAusgangsfrage({ gapId }: { gapId: string }): JSX.Element | null {
  const { t } = useTranslation();
  const gaps = useGaps();
  const frage = resolveGapQuestion(gapId, gaps.data);
  if (!frage) {
    return null;
  }
  return (
    <section
      data-testid="blatt-ausgangsfrage"
      aria-label={t("gap.ausgangsfrage")}
      className="rounded-[10px] border border-dashed border-hairline bg-surface px-4 py-3"
    >
      <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-2">
        {t("gap.ausgangsfrage")}
      </div>
      {/* REVIEW26 „Lückenbezug" (K19): eigene Kennung für den Wortlaut — die Gegenprobe
          `review26-lueckenbezug` und Bild B7 lesen ihn hier. */}
      <p
        data-testid="blatt-ausgangsfrage-text"
        className="mt-1 break-words text-[14px] leading-snug text-text"
      >
        „{frage}“
      </p>
    </section>
  );
}

/**
 * Die zwei Regeln, mit denen das Blatt den `RichTextEditor` von aussen auf Blatt-Maß bringt.
 * Sie stehen bewusst als benannte Konstante und nicht als Zeichenkette im JSX — was sie tun und
 * warum, steht an ihrer Verwendungsstelle.
 */
const BLATT_EDITOR_CSS = `
.blatt-text div:has(> [data-testid^="caption-form-title-"]) { display: none; }
.blatt-text > div > div:last-child > p { display: none; }
`;

export function Blatt({
  arbeitsraum,
  startText,
}: {
  arbeitsraum: ArbeitsraumFabrik;
  /** `/erfassen/neu?text=…` — ein Deep-Link-Inhalt startet als Text im Blatt (Lieferung 1). */
  startText?: string | undefined;
}): JSX.Element {
  const { i18n, t } = useTranslation();
  const { user } = useSession();
  // Auftrag anzeige-kosten (R-0952): JE AUFGABE, nicht als Paar. Die Mehrfachform sagte „ja",
  // sobald EINE der beiden kostet — lief dann die andere (lokal/deterministisch), stand der
  // Kostensatz über einem Klick, der nichts kostet. Unten wird jede Auskunft an IHREN Lauf gebunden.
  const strukturKostet = useAiBillable("structure");
  const assistKostet = useAiBillable("assist");
  const { push } = useToast();
  const qc = useQueryClient();
  const { setGuard } = useNavGuard();
  const [searchParams, setSearchParams] = useSearchParams();
  const resumeDraftId = searchParams.get("draft");
  const gapId = readGapId(searchParams);
  // R-1626: aus „Wissen, das nur bei dir liegt" geöffnet — das Thema steht als Kontext über dem
  // Blatt bzw. dem Interview. Ein Kategoriename, kein Freitext; begrenzt wie ein Lückentitel.
  const thema = (searchParams.get(BLATT_THEMA_PARAMETER) ?? "").trim().slice(0, 120);
  const themaZeile = thema ? (
    <p data-testid="blatt-thema" className="px-1 text-[12.5px] text-muted">
      <span className="font-mono text-[11px] uppercase tracking-wider text-muted-2">
        {t("einzelquelle.themaLabel")}:
      </span>{" "}
      <span className="break-words text-text">{thema}</span>
    </p>
  ) : null;

  // ---- Inhalt des Blattes ----------------------------------------------------------------------
  const [title, setTitle] = useState("");
  const [bodyHtml, setBodyHtml] = useState(() =>
    startText?.trim() ? diktatAnhaengen("", startText) : "",
  );
  // N-0064 (Auftrag gesamt-entwurf-datenerhalt) — DER GANZE TITEL STEHT AM FELD. Das Titelfeld ist
  // einzeilig; ein langer Titel lief rechts aus dem Blick, und was gespeichert würde, war nicht mehr
  // zu lesen. Läuft er WIRKLICH über (gemessen am Feld, nicht an einer Zeichenzahl), steht er direkt
  // darunter vollständig und umbrochen. Ein kurzer Titel bekommt keine zweite Zeile.
  const titelFeldRef = useRef<HTMLInputElement | null>(null);
  const [titelUeberlaeuft, setTitelUeberlaeuft] = useState(false);
  useEffect(() => {
    const feld = titelFeldRef.current;
    if (!feld) {
      return;
    }
    const messen = (): void =>
      setTitelUeberlaeuft(title.trim().length > 0 && feld.scrollWidth > feld.clientWidth + 1);
    messen();
    if (typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", messen);
      return () => window.removeEventListener("resize", messen);
    }
    const beobachter = new ResizeObserver(messen);
    beobachter.observe(feld);
    return () => beobachter.disconnect();
  }, [title]);
  const [kategorie, setKategorie] = useState("");
  // FR-STR-01 (R-0315): die ENTSCHIEDENE Wissensart dieses Blatts. `undefined` = noch keine
  // Entscheidung — dann reist sie nicht mit, und ein KI-Vorschlag darf sie in der Karte vorbelegen.
  // Gesetzt wird sie nur durch bewusste Übernahme eines Ordnen-Vorschlags oder durch Laden eines
  // Entwurfs, der eine Wissensart trägt.
  const [wissensart, setWissensart] = useState<KnowledgeType | undefined>(undefined);
  // produkt:20261007:templates-default: Vorlage + Fassung + Space dieses Blatts (`null` = frei).
  // `vorlageBekanntRef`: trug das Blatt je einen Bezug — dann reist auch „frei" (`null`) mit.
  const [vorlagenBezug, setVorlagenBezug] = useState<VorlagenBezug | null>(null);
  const vorlageBekanntRef = useRef(false);
  const vorlageWaehlen = useCallback((bezug: VorlagenBezug | null): void => {
    vorlageBekanntRef.current = vorlageBekanntRef.current || bezug !== null;
    setVorlagenBezug(bezug);
  }, []);
  const [confidentiality, setConfidentiality] = useState<Confidentiality>("intern");
  // JOB 504 D2 (übernommen): der ROHE Herkunftswert — `undefined` heisst „der fortgesetzte Entwurf
  // trug KEINE Stufe". Er steuert die Modell-Provenienz und wird bewusst NICHT geglättet.
  //
  // JOB 3082 (Q3 a): ER BEGINNT LEER. Bis hierher startete er auf „intern" — das Menü zeigte
  // deshalb auf einem frischen Blatt „Öffentlich-intern" an, obwohl niemand das gewählt hatte.
  // Eine Vorbelegung, die wie eine Entscheidung aussieht, ist eine erfundene Einstufung; dieselbe
  // Grenze zieht die Anzeigeseite schon (`lib/confidentiality.ts:126-134`, „Nicht eingestuft").
  const [declaredConfidentiality, setDeclaredConfidentiality] = useState<
    Confidentiality | undefined
  >(undefined);

  // ---- Fläche ----------------------------------------------------------------------------------
  const [offenesMenue, setOffenesMenue] = useState<string | null>(null);
  // Die zweite Ebene des „…"-Menüs (Pages-Art): welche FLÄCHE darin gerade offen steht.
  const [mehrFlaeche, setMehrFlaeche] = useState<
    "entwuerfe" | "anhaenge" | "status" | "beispiel" | "klara" | null
  >(null);
  const [ansicht, setAnsicht] = useState<Ansicht>("blatt");
  // AUFNAHME 20260922 · WISSEN-INTERVIEW (R-0091): Thema des angebotenen Lücken-Interviews.
  const [arbeitsraumThema, setArbeitsraumThema] = useState<string | null>(null);
  // JOB 3341 (UX-18-R1): die Arbeitsraum-Fläche, damit der Fokus ihr nach einem Deep-Link folgen
  // kann. Sie ist NUR programmatisch fokussierbar (`tabIndex={-1}`) — der Tab-Lauf der Seite bleibt
  // damit genau der, der er war.
  const arbeitsraumRef = useRef<HTMLDivElement | null>(null);
  // Der stille Chip unter dem Blatt: zu = eine Zeile, offen = die bestehende Live-Zone (JOB 3045).
  const [liveOffen, setLiveOffen] = useState(false);

  // ---- Entwurf ---------------------------------------------------------------------------------
  const [activeDraftId, setActiveDraftId] = useState<string | null>(null);
  const [wordEvidence, setWordEvidence] = useState<{
    draftId: string;
    documents: CreateFromDocumentRequest["documents"];
  } | null>(null);
  const wordDocuments = wordEvidence?.draftId === activeDraftId ? wordEvidence.documents : [];
  // Aufnahme entwurf-in-gemeinsamen-pool-geben (Pedi, entscheidung:297afc57): ist der geladene
  // Entwurf ein FREMDER Pool-Entwurf? Dann darf dieses Blatt ihn fortsetzen und sichern, aber nicht
  // einreichen — der Knopf steht nicht da (der Server weist den Aufruf ohnehin ab). Kennung und
  // Befund reisen zusammen: nach einem Wechsel sagt ein veralteter Eintrag nichts mehr, weil
  // `activeDraftId` passen muss. Nur ein Pool-Entwurf kann fremd sein — einen fremden privaten
  // Entwurf gibt der Server gar nicht heraus.
  const [geladenVon, setGeladenVon] = useState<{
    id: string;
    autor: string;
    imPool: boolean;
  } | null>(null);
  // produkt:20261010:poc-ki-ausfall-weiterarbeiten (nacharbeit-3): `geladenVon` wird ausdrücklich
  // geprüft. Liefert eine Speicherantwort keine Kennung, ist `activeDraftId` zur Laufzeit
  // `undefined`, und `geladenVon?.id === activeDraftId` wäre bei `null` wahr — der Zugriff auf
  // `imPool` riss dann die ganze Fläche ab, statt den Entwurf schlicht nicht als fremd zu führen.
  const fremderPoolEntwurf =
    activeDraftId !== null &&
    activeDraftId !== undefined &&
    geladenVon !== null &&
    geladenVon.id === activeDraftId &&
    geladenVon.imPool &&
    geladenVon.autor !== "" &&
    // Fail-closed: solange die Sitzung nicht feststeht, gilt ein Pool-Entwurf als fremd.
    geladenVon.autor !== user?.id;
  // ==============================================================================================
  // JOB 3556 R3 — WIE OFT DER GESPEICHERTE STAND DIESES BLATTES NEU GESETZT WURDE.
  // ==============================================================================================
  // Der Live-Check fragt den Server, und der SERVER entscheidet am gespeicherten Entwurf, nicht am
  // getippten Text (`knowledge-check-routes.ts::resolveDraftConfidential`). Wer einen vertraulich
  // gespeicherten Entwurf im Menü auf „intern" stellt und SICHERT, hat damit eine neue Frage
  // gestellt — ohne ein Zeichen am Text zu ändern. Ohne diesen Zähler blieb der alte Befund stehen
  // („Auf Widerspruch noch nicht geprüft"), obwohl die Prüfung ab jetzt laufen dürfte (BEN, R2).
  //
  // EIN ZÄHLER UND KEIN INHALT: die Fläche kennt den gespeicherten Stand nicht — sie weiß nur, DASS
  // er neu gesetzt wurde (geladen oder gesichert). Genau das steht hier. Ein `updatedAt` wäre die
  // ehrlichere Marke, ist aber optional (`draft.updatedAt ?? null`, `:856`): fehlte es, änderte sich
  // der Schlüssel nach dem Sichern nicht — die Lücke wäre offen geblieben.
  const [gespeicherterStand, setGespeicherterStand] = useState(0);
  // JOB 3426 (ENTWUERFE-VERWALTEN): Die Zeile, deren Löschung gerade zur Rückfrage steht. `null`
  // heisst „keine Frage offen". Der Löschbefehl geht ausschliesslich über die Bestätigung —
  // derselbe Bestätigungsweg, den `CaptureDraftList` schon für den Arbeitsraum führt (Bugfix Pedi
  // 04.07.: kein stiller Verlust), nicht ein zweiter daneben.
  const [loeschFrageId, setLoeschFrageId] = useState<string | null>(null);
  // FR-MOB-03: die offene Verlust-Rückfrage des Blattes (Verwerfen, anderen Entwurf öffnen).
  const [rueckfrage, setRueckfrage] = useState<BlattRueckfrage | null>(null);
  const rueckfrageRef = useRef<HTMLFieldSetElement | null>(null);
  const werkzeugzeileRef = useRef<HTMLDivElement | null>(null);
  // ==============================================================================================
  // JOB 3106 (UX-01) — DER ENTWURF, DEN DER SERVER GERADE QUITTIERT HAT.
  // ==============================================================================================
  // Kennung und Titel stammen aus der ANTWORT, nicht aus dem Blattzustand: die Bestätigungszeile
  // unter den Knöpfen behauptet nur, was der Server bestätigt hat. `null` heisst „es gibt keine
  // quittierte Sicherung, über die zu sprechen wäre" — vor dem ersten Speichern, nach dem
  // Einreichen und nach jedem Blattwechsel.
  const [gesicherterEntwurf, setGesicherterEntwurf] = useState<{
    id: string;
    titel: string;
  } | null>(null);
  const [quellBildzahl, setQuellBildzahl] = useState<number | null>(null);
  // ==============================================================================================
  // JOB 3141 (CAP-P1) — DAS LADEN BEGINNT MIT DEM ERSTEN BILDAUFBAU, NICHT ERST MIT DEM EFFEKT.
  // ==============================================================================================
  // Trägt die Adresse beim Aufbau einen Entwurf, dann WIRD er geholt — der Effekt unten hat auf
  // diesem Weg keinen Zweig, der das unterliesse. Stünde hier `false`, gäbe es genau einen
  // Bildaufbau lang eine aufnahmebereite Schreibfläche, deren Inhalt der Ladevorgang unmittelbar
  // danach ersetzte: das Fenster aus §2 des Auftrags, nur kürzer.
  const [loadingDraft, setLoadingDraft] = useState(() => resumeDraftId !== null);
  const [err, setErr] = useState<string | null>(null);
  // ==============================================================================================
  // JOB 3633 — DER HALBE LADEVORGANG, ÜBER DEN DIESES BLATT GESCHWIEGEN HAT.
  // ==============================================================================================
  //
  // DER BEFUND, im echten Chromium an der echten Fastify-App gemessen (Fall A7 in
  // `tests/entwurf-aus-adresse/adresse-entwurf-chromium.test.ts`, rot im Lauf
  // 19fe05381142467c8b0796f8fb9d7828): Beruft sich ein Entwurf auf ein gesichertes Original, das es
  // nicht mehr gibt, hält der Server den übernommenen Text ZURÜCK — `bodyHtml: null` — und sagt
  // ausdrücklich, warum: `anchorsMissing` am Entwurfsumschlag (`services/capture/src/service.ts`,
  // `withAnchorCheck`). Das Expertenformular liest das Feld und erklärt die Lage
  // (`pages/Capture.tsx`, `resumeAnchorsMissing`). DIESES Blatt las es nirgends: `/erfassen?draft=<id>`
  // öffnete den Entwurf mit Titel und Bereich, der ganze übernommene Text fehlte, und die Fläche
  // sagte dazu KEIN WORT. Gemessen: Titelfeld gefüllt, Lagezeile `null`.
  //
  // DAS IST DIESELBE KLASSE WIE DIE WEISSE SEITE, nur eine Stufe kleiner — eine Fläche, die auf die
  // Frage „wo ist mein Text?" nichts antwortet. Und sie ist teurer als ein sichtbarer Fehler: nichts
  // sieht kaputt aus, also sucht der Mensch den Fehler bei sich.
  //
  // EINE ZAHL UND KEIN INHALT. Gebraucht wird genau eine Auskunft — GIBT ES zurückgehaltenen Text?
  // Welche Objektkennungen fehlen, ist für diese Fläche ohne Verwendung: sie zeigt keine Ankerliste
  // und bietet keine Neubindung an (s. die drei Absätze bei `BlattLage`). Ein hier gehaltener
  // Kennungsvorrat wäre Zustand ohne Leser.
  const [rumpfZurueckgehalten, setRumpfZurueckgehalten] = useState(0);
  const [staleConflict, setStaleConflict] = useState(false);
  const [reloadNonce, setReloadNonce] = useState(0);
  const loadedUpdatedAtRef = useRef<string | null>(null);
  // JOB 3106 (UX-01): der Merker des Speicherweges für den Ladeeffekt — `<kennung>#<reloadNonce>`.
  // Seine Begründung steht am Ladeeffekt, wo er gelesen wird.
  const speicherAdresseRef = useRef<string | null>(null);
  // ==============================================================================================
  // JOB 3426 R2 (bens Korrekturpflicht 1) — DER LADEVORGANG, DER GERADE IN DER LUFT IST.
  // ==============================================================================================
  // bens Messung: Ladeantwort zurückhalten, denselben Entwurf bestätigt löschen, Ladeantwort
  // freigeben → „bereits gelöschter Entwurf wird wieder als offen geführt". Die Antwort war schon
  // unterwegs, als der Server die Löschung quittierte; ihr `.then` setzte danach Titel, aktive
  // Kennung und `savedStateRef` — das Blatt behauptete einen gespeicherten Stand, den es nicht
  // mehr gibt.
  //
  // WARUM NICHT `cancelled` DES EFFEKTS REICHT: Der Löschweg setzt die Adresse zurück
  // (`setSearchParams({})`), und erst DAS räumt den Effekt ab. Zwischen der Quittung des Servers
  // und dem nächsten Bildaufbau liegen aber Mikroaufgaben, in denen die Ladeantwort eintreffen
  // kann — `cancelled` ist dann noch `false`. Dieses Merkzettelchen dagegen wird IM Löschzweig
  // gesetzt, synchron, bevor irgendetwas anderes läuft.
  //
  // WARUM KEINE LISTE ALLER JE GELÖSCHTEN KENNUNGEN: Ein solcher Vorrat verwürfe auch einen
  // SPÄTEREN, ausdrücklichen Ladeversuch derselben Kennung (Zurück-Taste auf `?draft=<gelöscht>`)
  // — und dort ist die ehrliche Auskunft der Fehlertext „Der Entwurf konnte nicht geladen werden",
  // nicht ein wortloses Nichts. Verworfen wird deshalb nur der Ladevorgang, der zum Zeitpunkt der
  // Löschung WIRKLICH lief.
  const laufendesLadenRef = useRef<{ id: string; verworfen: boolean } | null>(null);
  // ================================================================================================
  // JOB 3323 R2 — DIE ÜBERSETZUNG DARF DEN LADEEFFEKT NICHT AUSLÖSEN.
  // ================================================================================================
  // Der Ladeeffekt braucht `t` an genau einer Stelle: der FEHLERTEXT, wenn das Holen scheitert.
  // Stünde `t` deshalb in seinen Abhängigkeiten, wäre jeder Sprachwechsel ein Ladebefehl — react-
  // i18next gibt bei jedem Wechsel eine neue `t`-Identität heraus, und die Bewachung darüber
  // (`speicherAdresseRef`) greift beim ÖFFNEN eines Entwurfs nicht: sie wird erst nach eigenem
  // Speichern gesetzt. Gemessen (JOB 3323 R2, `tests/app-sprachschalter/gespeicherter-entwurf.test.tsx`):
  // ein gespeicherter Entwurf wurde beim Sprachwechsel ein zweites Mal geholt, und die Antwort
  // setzte Titel, Rumpf und Vertraulichkeit auf den Serverstand zurück — die ungesicherte Arbeit
  // war weg. Genau das verbietet der Auftrag („ohne Verlust von Entwurf").
  //
  // WARUM EIN REF UND KEIN `getFixedT`: die Meldung soll in der Sprache stehen, die BEIM EINTREFFEN
  // DES FEHLERS gilt, nicht in der vom Start des Ladevorgangs. `getFixedT("de")` fröre sie ein —
  // gemessen in JOB 3323 R3: mit `getFixedT("de")` meldet der Fall unten „Der Entwurf konnte nicht
  // geladen werden", obwohl die Oberfläche längst englisch ist. Das Ref trägt dagegen immer die
  // aktuelle Übersetzung und ist trotzdem stabil — es löst keinen Ladevorgang aus.
  //
  // EHRLICH DAZU, WAS DAS REF NICHT LEISTET (Runde 3, gemessen statt angenommen): Ein einfach
  // eingeschlossenes `t` aus einem früheren Render übersetzt EBENFALLS aktuell — react-i18next
  // reicht an die lebende Instanz durch, nur die IDENTITÄT von `t` wechselt. Für die Sprache wäre
  // ein `t` hier also gleichwertig; der Grund für das Ref ist allein die STABILITÄT (es darf nicht
  // in die Abhängigkeiten unten, sonst lädt der Effekt neu). Der Fall unten unterscheidet deshalb
  // `tRef` von `getFixedT`, NICHT von `t` — das ist geprüft und hier festgehalten, damit niemand
  // dem Ref eine Wirkung zuschreibt, die es nicht hat.
  const tRef = useRef(t);
  useEffect(() => {
    tRef.current = t;
  }, [t]);
  const bodyNieGeliefertRef = useRef(false);
  const savedStateRef = useRef<{
    title: string;
    bodyHtml: string;
    confidentiality: Confidentiality;
    // JOB 3062 R6 (bens Befund 1): der BEREICH gehört in den gesicherten Stand. Ohne ihn galt eine
    // geänderte Bereichswahl nicht als ungespeicherte Änderung — der Navigationswächter liess den
    // Menschen ziehen, und die Wahl war weg.
    kategorie: string;
    // FR-STR-01: eine übernommene, noch nicht gesicherte Wissensart ist eine ungespeicherte Änderung.
    wissensart: KnowledgeType | undefined;
  }>({
    title: "",
    bodyHtml: "",
    confidentiality: "intern",
    kategorie: "",
    wissensart: undefined,
  });

  // ---- KI --------------------------------------------------------------------------------------
  const [structureProposal, setStructureProposal] = useState<StructureResult | null>(null);
  const [structureErr, setStructureErr] = useState<string | null>(null);
  const [structureAccepted, setStructureAccepted] = useState(false);
  const [structureKeptRichBody, setStructureKeptRichBody] = useState(false);
  const [structureTitleAdopted, setStructureTitleAdopted] = useState(false);
  // FR-STR-01: die Wissensart-Auswahl IN der Vorschlagskarte — vorbelegt nach
  // `structureCardKnowledgeType`, vom Menschen korrigierbar, übernommen erst mit „Übernehmen".
  const [structureCardType, setStructureCardType] = useState<KnowledgeType | undefined>(undefined);
  // R-0300: `auswahl` ist die Markierung, auf die sich der Vorschlag bezieht — `null` heisst
  // „ganzer Text" (der bisherige Weg, unverändert).
  const [assistProposal, setAssistProposal] = useState<
    (AssistResult & { action: AssistRequest; auswahl: TextAuswahl | null }) | null
  >(null);
  // R-0300: die zuletzt im Schreibfeld markierte Stelle. Ein Ref, kein Zustand: sie wird bei jeder
  // Auswahländerung gelesen und erst beim Auslösen einer KI-Aktion gebraucht — ein Rendern je
  // Mausbewegung wäre reiner Aufwand.
  const markierungRef = useRef<TextAuswahl | null>(null);
  // Die Markierung DER laufenden Anfrage — gesetzt in `onMutate`, gelesen in `mutationFn`.
  const anfrageAuswahlRef = useRef<TextAuswahl | null>(null);
  const [assistErr, setAssistErr] = useState<string | null>(null);
  const [assistAccepted, setAssistAccepted] = useState(false);

  // ---- Vorgang ---------------------------------------------------------------------------------
  const [submittedKo, setSubmittedKo] = useState<Eingereicht | null>(null);
  // Aufnahme `gesamt-erfassung-einstieg` (R-0084): Nach dem Einreichen springt der Blick auf die
  // Erfolgszeile, statt auf dem gerade leer geräumten Blatt stehen zu bleiben. Fokus statt nur
  // Bildlauf: Tastatur und Screenreader landen damit auf „Eingereicht: …" und ihren drei Wegen.
  const erfolgRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (submittedKo) {
      erfolgRef.current?.focus();
    }
  }, [submittedKo]);
  const [submitValidation, setSubmitValidation] = useState(false);
  const [restartOffer, setRestartOffer] = useState<string | null>(null);
  // JOB 3062 R6 (Auftrag §9): welche Handlung zuletzt versucht wurde — sie und keine andere
  // wiederholt „Erneut versuchen".
  //
  // JOB 3062 R7 (bens Korrekturpflicht 2): SIE KENNT JETZT AUCH DIE KI-WEGE. Bis R6 führte sie nur
  // Laden, Speichern und Einreichen — der erste KI-Fehler einer frischen Sitzung stand deshalb ohne
  // Wiederholweg da (ben hat genau das in Chromium gemessen), und nach einem früheren Speichern
  // hätte der Knopf sogar die FALSCHE Handlung ausgelöst. Die KI-Hilfe trägt ihre Handlung mit:
  // „Erneut versuchen" nach einem misslungenen „Klarer" wiederholt „Klarer" und nicht „Erweitern".
  const [letzteAktion, setLetzteAktion] = useState<LetzteAktion | null>(null);
  const saveRequestedRef = useRef(false);
  const submitRequestedRef = useRef(false);
  const guardSaveRef = useRef(false);
  const submitOperationRef = useRef<string | null>(null);
  const submitDraftRef = useRef<string | null>(null);
  const saveOperationRef = useRef<string | null>(null);
  // SPEICHERN-ERHOLUNG (Ausbauliste Punkt 6) — EIN WARTENDES SPEICHERN, DAS DER MENSCH VERWORFEN HAT.
  //
  // Ohne Verbindung hält react-query das Speichern an (`save.isPaused`) und schickt es von selbst,
  // sobald das Netz zurück ist. Verwirft der Mensch die Eingabe in dieser Zeit („Verwerfen und
  // wechseln", „Eingabe verwerfen"), darf der angehaltene Aufruf danach NICHT doch noch schreiben —
  // sonst entstünde später ein Entwurf aus einem Text, den er ausdrücklich weggeworfen hat. Die
  // Marke ist ein Ref, weil der wieder anlaufende Aufruf sie lesen muss, auch wenn dieses Blatt
  // längst ausgehängt ist; der Zustand daneben nimmt nur die Anzeige „wartet" zurück.
  const wartendVerworfenRef = useRef(false);
  const [wartendVerworfen, setWartendVerworfen] = useState(false);
  // Die EINE Quelle des Onlinezustands (`lib/netzzustand.ts`) — dieselbe, aus der react-query sein
  // `isPaused` ableitet. Gebraucht nur von der Wache: ohne Netz kann „Speichern und wechseln" nicht
  // halten, was es verspricht.
  const netzOnline = useNetzOnline();

  // ---- Bild und Diktat -------------------------------------------------------------------------
  const [captionRequest, setCaptionRequest] = useState<{
    imageId: string;
    src: string;
    index: number;
    koerper?: string | undefined;
    nonce: number;
  } | null>(null);
  const [diktatLaeuft, setDiktatLaeuft] = useState(false);
  // FR-CAP-03: das noch nicht Endgültige, sofort sichtbar — reine Anzeige, nie im Rumpf.
  const [diktatZwischen, setDiktatZwischen] = useState("");
  // FR-CAP-03 / R-0925: ohne Spracherkennung (oder auf iOS) erklärt der Knopf auf Klick, warum —
  // als sichtbarer Text, nicht nur im `title` eines gesperrten Knopfes (auf Touch unerreichbar).
  const [diktatHinweisOffen, setDiktatHinweisOffen] = useState(false);
  const recRef = useRef<SpeechRec | null>(null);
  const diktatMoeglich = hasSpeechRecognition(window);
  // R-0104 (Aufnahme gesamt-sprachassistent): Sprechen über das Browser-Diktat hinaus. Die Aufnahme
  // verschriftlicht die vorhandene Server-Transkription; das Transkript kommt als Absatz in den
  // Rumpf — derselbe Weg wie ein diktierter Satz. Verschriftlicht wird unter der GEWÄHLTEN Stufe;
  // ohne Wahl gilt die Aufnahme beim Server als vertraulich (dieselbe Regel wie beim Upload).
  // Getrennt wird sie an denselben Stellen wie das Diktat (`diktatVomBlattTrennen`).
  const sprachaufnahme = useSprachaufnahme({
    anhaengen: (text: string) => setBodyHtml((prev) => diktatAnhaengen(prev, text)),
    vertraulichkeit: declaredConfidentiality,
  });
  const aufnahmeTrennen = sprachaufnahme.trennen;

  // ---- Bestand für Bereich, Entwürfe, Beispiel -------------------------------------------------
  const kos = useKos();
  const drafts = useDrafts();

  const authorName = user?.name ?? user?.email ?? "-";
  // JOB 3062 R6 (Auftrag §5a, Zeile „Struktur-Chips"): die VERMUTETE QUELLE. Dieselbe Ableitung wie
  // im Intake — nicht abgeschrieben, sondern aufgerufen.
  const quellenVorschlag = deriveIntakeSuggestion("", authorName).source;
  const fallbackTitle = t("cfd.fallbackTitle");
  const derivedTitle = deriveFrontDoorTitle(title, bodyHtml, fallbackTitle);
  const hasBody = !isEmptyHtml(bodyHtml);
  const isDraftUpdate = activeDraftId !== null;
  const hasTitle = title.trim().length > 0;
  const locale = toReasonerLocale(i18n.language);
  const structureInput = buildFrontDoorStructureInput({ title, bodyHtml });
  const hasStructureInput = structureInput.length > 0;
  const proposalTitleOnly = structureProposalTitleOnly(bodyHtml);
  const assistInput = bodyTextForAssist(bodyHtml);
  const hasAssistInput = assistInput.trim().length > 0;
  const submitComplete = submittedKo !== null;
  const hasPendingProposal = structureProposal !== null || assistProposal !== null;

  // ================================================================================================
  // JOB 3062 R6 (bens Befund 3, Korrekturpflicht 3) — DER TITELVORSCHLAG ZIEHT INS TITEL-MENÜ.
  // ================================================================================================
  //
  // Der `RichTextEditor` trägt über dem Schreibfeld eine gerahmte Karte mit dem Titelvorschlag
  // (JOB 2954 D3). Auf dem Blatt war sie das, was Pedi „Text über Text" nennt: ein Kasten mit
  // Beschriftung, Herkunftssatz — und im Normalfall dem SATZ „Aus diesem Bild ließ sich kein Titel
  // ableiten", also einer Erklärung dafür, dass es nichts zu sagen gibt.
  //
  // NACH PAGES-ART GEHÖRT ER AN DEN TITEL: Wer den Titel anfasst, bekommt dort angeboten, was das
  // Haus über den Titel weiß. Die RANGFOLGE bleibt, wo sie hingehört (`lib/titelRangfolge.ts`) —
  // seit R8 ruft das Blatt sie nicht einmal mehr selbst auf, sondern zeigt die Entscheidung, die
  // der Editor daraus gebildet hat. Es entsteht keine zweite Ableitung und kein zweiter Wortlaut:
  // auch die Beschriftungen sind die Schlüssel des Editors (`editor.titleSuggest.*`).
  //
  // ================================================================================================
  // JOB 3062 R8 (bens Korrekturpflichten 1 und 2) — EIN EINZIGER, AUTORITATIVER TITELKANAL.
  // ================================================================================================
  //
  // WAS R7 FALSCH GEMACHT HAT, und ben hat es in Chromium gemessen: Das Blatt schachtelte einen
  // zweiten Anbieter in den Bildkanal und hörte die `describe`-ANTWORT mit. Damit lief es der
  // Gültigkeitsprüfung des Editors DAVOR. Wer den Vorschlag anfordert und das Formular abbricht,
  // bevor die Antwort kommt, bekam den Titel trotzdem angeboten: `stillCurrent()` verwarf die
  // Antwort im Editor (`RichTextEditor.tsx:854`), im Blatt war sie da schon im Zustand. Ein
  // Vorschlag aus einer Handlung, die der Mensch zurückgenommen hat.
  //
  // DIE PRÜFUNG IST NICHT NACHBAUBAR, UND SIE SOLL ES AUCH NICHT SEIN. `captionFormResponseApplicable`
  // vergleicht Bild-Kennung, Bildquelle, Formularlauf, Generation und die Identität des Fußnoten-
  // Knotens (`lib/captionAiSuggest.ts:176`) — alles Zustand, der IM Editor lebt. Eine zweite Kopie
  // davon im Blatt wäre eine zweite Wahrheit über dieselbe Frage; genau davor warnt Auftrag §7.
  //
  // DESHALB IST DER KANAL JETZT DER EDITOR SELBST. Er rendert seine geprüfte Entscheidung ohnehin:
  // `caption-form-title-text` trägt den Titel, `caption-form-title-quelle` trägt über `data-quelle`
  // die Herkunft (JOB 2489 D1, Rang 1 „objekttext" vor Rang 2 „bild"). Diese Knoten entstehen ERST
  // NACH `stillCurrent()` und verschwinden mit `setCaptionFormAi(null)` — also bei Abbruch
  // (`closeCaptionForm`), beim Speichern, beim Bildwechsel und beim Entwurfswechsel. Das Blatt liest
  // sie, statt sie zu erraten: EINE Rangfolge, EINE Gültigkeitsprüfung, EIN veröffentlichter Titel.
  //
  // WARUM ÜBER DEN DOM UND NICHT ÜBER EINEN PROP: `components/RichTextEditor.tsx` liegt nicht in den
  // ZIELPFADEN dieses Auftrags — ein neuer Rückgabe-Prop wäre eine Änderung an fremdem Code. Der
  // Griff in den Editor-DOM ist an dieser Fläche kein neues Mittel: das Werkzeug „Bild" löst den
  // vorhandenen Einfügeknopf genauso aus (`bildEinfuegen`). Und er ist hier der ehrlichere Weg,
  // weil er DAS ergebnis liest, das der Mensch sähe, wenn die Karte nicht verborgen wäre.
  //
  // DIE KARTE IST VERBORGEN, NICHT ENTFERNT (`BLATT_EDITOR_CSS`): `display: none` nimmt sie von der
  // Fläche, lässt den Textinhalt aber im Baum — genau das, was hier gelesen wird.
  const [titelVorschlag, setTitelVorschlag] = useState<TitelMitQuelle | null>(null);
  const editorHuelleRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const huelle = editorHuelleRef.current;
    if (ansicht !== "blatt" || !huelle) {
      // Im Arbeitsraum gibt es kein Schreibfeld und damit keine geprüfte Entscheidung. Einen alten
      // Vorschlag weiterzuführen hiesse, über etwas zu sprechen, das gerade niemand ansieht.
      setTitelVorschlag(null);
      return;
    }
    const lesen = (): void => {
      const titel = (
        huelle.querySelector('[data-testid="caption-form-title-text"]')?.textContent ?? ""
      ).trim();
      const quelle = huelle
        .querySelector('[data-testid="caption-form-title-quelle"]')
        ?.getAttribute("data-quelle");
      const gelesen: TitelMitQuelle | null =
        titel.length > 0 && (quelle === "objekttext" || quelle === "bild")
          ? { titel, quelle }
          : null;
      // Identität halten, wenn sich nichts geändert hat: sonst erzeugte jeder Tastendruck im
      // Schreibfeld ein neues Objekt und mit ihm ein überflüssiges Rendern des Titel-Menüs.
      setTitelVorschlag((vorher) =>
        vorher?.titel === gelesen?.titel && vorher?.quelle === gelesen?.quelle ? vorher : gelesen,
      );
    };
    lesen();
    const beobachter = new MutationObserver(lesen);
    beobachter.observe(huelle, {
      subtree: true,
      childList: true,
      characterData: true,
      attributes: true,
      attributeFilter: ["data-quelle"],
    });
    return () => beobachter.disconnect();
  }, [ansicht]);

  // R-0300 — DIE MARKIERUNG IM SCHREIBFELD MERKEN, solange sie dort steht. Wandert die Auswahl
  // AUS dem Feld (Klick in das KI-Menü), bleibt die gemerkte Stelle stehen: genau sie soll die
  // Aktion bearbeiten. Wird IM Feld nur noch ein Cursor gesetzt, gilt wieder der ganze Text.
  // Das Bildbeschreibungsformular hat ein eigenes Textfeld (`#caption-form-text`) — es zählt nicht.
  useEffect(() => {
    const lesen = (): void => {
      const feld = editorHuelleRef.current?.querySelector<HTMLElement>(
        '[role="textbox"]:not(#caption-form-text)',
      );
      const auswahl = document.getSelection();
      if (!feld || !auswahl || auswahl.rangeCount === 0) {
        return;
      }
      if (!feld.contains(auswahl.getRangeAt(0).startContainer)) {
        return;
      }
      markierungRef.current = auswahlImFeld(feld, auswahl);
    };
    document.addEventListener("selectionchange", lesen);
    return () => document.removeEventListener("selectionchange", lesen);
  }, []);

  // Die stille Live-Reaktion (§5): sie hört auf den Klartext des Blattes, nicht auf ein zweites Feld.
  const liveText = useMemo(() => bodyTextForAssist(bodyHtml), [bodyHtml]);
  // ================================================================================================
  // JOB 3556 (LIVE-CHECK-VERDRAHTUNG A) — DER LIVE-CHECK SENDET, WAS DAS BLATT WIRKLICH WEISS.
  // ================================================================================================
  // Bis hierher ging nur der blanke Text an `/api/knowledge/check`. Die Route stuft eine fehlende
  // Herkunft fail-safe als vertraulich ein und lässt den Widerspruchs-Judge aus — im Standardeditor
  // konnte deshalb GRUNDSÄTZLICH kein Widerspruch gemeldet werden; er stand dauerhaft als „noch
  // nicht geprüft" da. Ab jetzt reist die echte Herkunft mit, über dieselbe `draftProvenance`, die
  // die übrigen KI-Wege dieses Blattes benutzen (`:930`, `:965`, `:2527`).
  //
  // WAS HIER NICHT PASSIERT, und warum:
  //  - Kein Vorgabewert: hat niemand eine Stufe gewählt, geht KEINE Herkunft hinaus (`undefined`)
  //    — der Server bleibt fail-safe, der Status bleibt ehrlich „nicht geprüft".
  //    `draftProvenance(undefined)` wäre hier falsch: es deklarierte „vertraulich", also eine
  //    Einstufung, die niemand vorgenommen hat.
  //  - Kein erfundenes `koId`: dieses Blatt bearbeitet einen Entwurf, kein Wissensobjekt.
  //  - Kein Absenken durch den Client: die `draftId` reist mit, und der Server hebt daran die
  //    GESPEICHERTE Stufe (JOB 3556, `knowledge-check-routes.ts::resolveDraftConfidential`). Eine
  //    Menüwahl unter der gespeicherten Stufe gibt den Text also nicht frei — und zwar dort
  //    entschieden, wo es zählt, nicht im Browser. Genau dieselbe Bauform wie bei `structure`/
  //    `assist` (`:930`, `:965`): Deklaration plus Anker, die Auflösung macht der Server.
  const livePruefHerkunft = useMemo(
    () =>
      declaredConfidentiality === undefined
        ? undefined
        : draftProvenance(declaredConfidentiality, undefined, activeDraftId ?? undefined),
    [declaredConfidentiality, activeDraftId],
  );
  const { verdict, checkStatus, pruefumfang, negativwissen } = useLiveKnowledgeCheck(
    liveText,
    livePruefHerkunft,
    gespeicherterStand,
  );
  // JOB 3427: Der bisherige pending-Text behauptet zusätzlich „nichts Ähnliches gefunden“.
  // Das folgt NICHT aus pending. Hier nur die belegte Aussage über die Konfliktprüfung.
  const liveAusfallSatz =
    checkStatus === "pending"
      ? {
          de: "Auf Widerspruch noch nicht geprüft.",
          en: "Conflict check not yet run.",
          nl: "Nog niet op tegenstrijdigheid gecontroleerd.",
        }[toReasonerLocale(i18n.language)]
      : t("intake.live.unavailable");
  // AUFNAHME 20260922 · VORSCHAU-REICHWEITE: auch ohne Konfliktprüfung ist die Ähnlichkeitsvorschau
  // gelaufen. Blieb sie leer, sagt das Blatt das mit ihrem belegten Umfang — in einer EIGENEN Zeile,
  // damit der Satz über die Konfliktprüfung unverändert für sich steht.
  const liveVorschauSatz =
    checkStatus === "pending" && verdict.status === "pending" && pruefumfang !== null
      ? t("vorschau.ohneTreffer", { umfang: umfangKurz(t, pruefumfang) })
      : null;

  // Die Bereiche kommen aus dem BESTAND, nicht aus einer erfundenen Liste: was es im Haus gibt,
  // steht zur Wahl. Fehlt der Bestand noch, sagt das Menü das (Zustandsmodell §9), statt eine
  // vollständige Liste vorzutäuschen.
  const bereiche = useMemo(() => {
    const gesehen = new Set<string>();
    for (const ko of kos.data ?? []) {
      const wert = (ko.category ?? "").trim();
      if (wert) {
        gesehen.add(wert);
      }
    }
    return [...gesehen].sort((a, b) => a.localeCompare(b));
  }, [kos.data]);

  // SCRUM-527, hierher mitgezogen: das Beispiel ist DOMÄNENNAH, nicht irgendeines. Die bevorzugte
  // Kategorie kommt aus den EIGENEN KOs des Nutzers; hat er keine, bleibt sie undefined und
  // `pickExampleKo` nimmt den Org-Bestand — nie ein fachfremdes Muster. Ohne diesen Schritt (so
  // stand es bis hierher: `pickExampleKo(kos.data, undefined)`) verlöre „Beispiel ansehen" die
  // Domänennähe, die `KnowledgeIntake.tsx:43-50` heute liefert — ein stiller Funktionsverlust.
  const preferCategory = useMemo(() => {
    const mine = (kos.data ?? []).filter((k) => user?.id && k.author === user.id);
    return dominantCategory(mine.length > 0 ? mine : undefined);
  }, [kos.data, user?.id]);

  const beispiel = useMemo(
    () => pickExampleKo(kos.data, preferCategory),
    [kos.data, preferCategory],
  );

  const clearStructureState = useCallback((): void => {
    setStructureProposal(null);
    setStructureErr(null);
    setStructureAccepted(false);
    setStructureKeptRichBody(false);
    setStructureTitleAdopted(false);
    setStructureCardType(undefined);
  }, []);

  const clearAssistState = useCallback((): void => {
    setAssistProposal(null);
    setAssistErr(null);
    setAssistAccepted(false);
  }, []);

  // ================================================================================================
  // JOB 3062 R6 (bens Befund 1) — DER BEREICH REIST MIT. AN GENAU EINER STELLE.
  // ================================================================================================
  //
  // DER SCHADEN, gemessen von ben: Das Menü „Bereich" schrieb seine Wahl in den Zustand — und
  // niemand las sie je wieder. Weder das Anlegen noch das Aktualisieren noch das Einreichen gab sie
  // weiter; `buildFrontDoorPayload` setzt beim Neuanlegen hart `category: "Allgemein"`, und genau
  // das kam am Server an. Wer „Konstruktion" wählte, bekam „Allgemein" — eine Scheinwahl.
  //
  // WARUM DIESE FUNKTION UND NICHT DER PAYLOAD-BAUER: Der richtige Ort wäre
  // `lib/captureFrontDoor.ts` (dort steht die Voreinstellung). Diese Datei liegt NICHT in den
  // ZIELPFADEN dieses Auftrags; sie zu ändern wäre ungeprüfter Code (Regel 3). Deshalb sitzt der
  // Bereich hier an EINER Stelle, durch die JEDER der drei Schreibwege läuft — Anlegen,
  // Aktualisieren, Einreichen. Eine zweite Ableitung gibt es nicht; die Auslassung des Payload-
  // Bauers steht in der Rückgabe unter ABWEICHUNGEN.
  //
  // LEER HEISST NICHT LEEREN: Ohne Wahl bleibt der Schlüssel WEG. Über einem bestehenden Entwurf
  // liest der Merge einen mitgeschickten Leerwert als LÖSCHUNG (`services/capture/src/service.ts`,
  // zitiert in `captureFrontDoor.ts`) — ein Blatt ohne Bereichswahl würde sonst die Kategorie eines
  // fremden Entwurfs beim ersten Speichern austragen.
  // FR-STR-01: die entschiedene Wissensart reist an DERSELBEN Stelle mit (Regel am Helfer).
  const mitBereich = useCallback(
    (rumpf: DraftPayload): DraftPayload =>
      mitVorlage(
        withDecidedKnowledgeType(
          kategorie.trim() ? { ...rumpf, category: kategorie.trim() } : rumpf,
          wissensart,
        ),
        vorlagenBezug,
        vorlageBekanntRef.current,
      ),
    [kategorie, wissensart, vorlagenBezug],
  );

  const changeKategorie = (next: string): void => {
    setKategorie(next);
    // Wie bei Titel und Rumpf: eine neue Wahl ist eine neue Absicht — ein bereits eingereichtes
    // Ergebnis steht ihr nicht mehr im Weg, und ein zweiter Klick auf „Entwurf sichern" ist wieder
    // erlaubt (die Sperren sind Doppelklick-Schutz, keine Zustandswahrheit).
    setSubmittedKo(null);
    saveRequestedRef.current = false;
    submitRequestedRef.current = false;
  };

  const changeTitle = (next: string): void => {
    if (submitComplete) {
      return;
    }
    setTitle(next);
    setSubmittedKo(null);
    saveRequestedRef.current = false;
    submitRequestedRef.current = false;
    clearStructureState();
    clearAssistState();
  };

  const changeBodyHtml = (next: string): void => {
    if (submitComplete) {
      return;
    }
    setBodyHtml(next);
    // JOB 2705 (R2-23 a): Ab hier hat der Mensch den Rumpf selbst in der Hand. Leert er ihn jetzt,
    // ist das eine echte Löschung und muss als Löschmarker reisen.
    bodyNieGeliefertRef.current = false;
    setSubmittedKo(null);
    setSubmitValidation(false);
    saveRequestedRef.current = false;
    submitRequestedRef.current = false;
    clearStructureState();
    clearAssistState();
  };

  // AUFNAHME erfassen-verwerfen (N-0061): der Zustandsteil von `resetForNewEntry` OHNE die Adresse.
  // Die Wache ruft ihn nach der Entscheidung im Dialog (`DirtyGuard.abschliessen`); dort gehört die
  // Adresse dem Wechsel, der unmittelbar folgt. Ein zweites Leeren daneben gibt es nicht: der
  // Menüweg „Eingabe verwerfen" und jeder andere Aufrufer gehen weiter durch `resetForNewEntry`.
  const blattLeeren = (): void => {
    // SPEICHERN-ERHOLUNG: ein angehaltenes Speichern gehört zur verworfenen Eingabe (s. Marke oben).
    if (save.isPaused) {
      wartendVerworfenRef.current = true;
      setWartendVerworfen(true);
    }
    setTitle("");
    setBodyHtml("");
    setQuellBildzahl(null);
    // Ein neuer Eintrag ist eine NEUE Entscheidung über den Egress: die Stufe des eben
    // eingereichten Objekts darf nicht stillschweigend auf den nächsten Text übergehen. Das Blatt
    // startet deshalb wie frisch geöffnet — Stufe zurück auf den Anfangswert, Wahl wieder offen
    // (Auftrag §4 und §8.5: Vertraulichkeit vor Egress bleibt Pflicht).
    setConfidentiality("intern");
    setDeclaredConfidentiality(undefined);
    setVertraulichkeitMarkiert(false);
    setKategorie("");
    setWissensart(undefined);
    setVorlagenBezug(null);
    vorlageBekanntRef.current = false;
    savedStateRef.current = {
      title: "",
      bodyHtml: "",
      confidentiality: "intern",
      kategorie: "",
      wissensart: undefined,
    };
    bodyNieGeliefertRef.current = false;
    // JOB 3633: Ein neues Blatt trägt keinen Befund über den Entwurf, den es gerade verlassen hat —
    // derselbe Grund wie beim Merker eine Zeile darüber.
    setRumpfZurueckgehalten(0);
    setSubmittedKo(null);
    setActiveDraftId(null);
    // JOB 3106 (UX-01): ein neues Blatt spricht nicht mehr über die Sicherung des alten.
    setGesicherterEntwurf(null);
    setSubmitValidation(false);
    saveRequestedRef.current = false;
    submitRequestedRef.current = false;
    clearStructureState();
    clearAssistState();
    setErr(null);
  };

  const resetForNewEntry = (): void => {
    blattLeeren();
    setSearchParams({}, { replace: true });
  };

  // ================================================================================================
  // JOB 3256 (CAP-P1-R, Lieferung 4) — DIE EINE TRENNUNG, DREI AUFRUFER.
  // ================================================================================================
  //
  // WAS EINE TRENNUNG LEISTEN MUSS, hat JOB 3141 R2 gemessen (die Begründung im Langen steht am
  // Diktat-Werkzeug weiter unten): `stop()` ist nach Web-Speech §4.1.4 eine BITTE um Abschluss —
  // das laufende Ergebnis kommt noch, `end` folgt danach. Die Grenze ist deshalb der Merker
  // `recRef.current` (die Identität des Rekorders, der das Blatt gerade FÜHRT), nicht der Anruf.
  // Die Reihenfolge ist die ganze Wirkung:
  //   1. den Merker leeren — ab hier fallen beide Rückrufe in `diktatUmschalten` von selbst durch;
  //   2. den Läuft-Zustand selbst zurücksetzen — der Rekorder darf ihn nicht mehr melden, also muss
  //      es der tun, der ihn getrennt hat;
  //   3. `stop()` — das Mikrofon geht aus. Was danach gemeldet wird, gehört keinem Blatt mehr.
  //
  // WARUM SIE HIER STEHT UND NICHT DREIMAL (Auftrag 3256, Prüfpunkt 7): bis dahin stand diese Folge
  // INLINE im Ladeeffekt und war damit an das Ladefenster gebunden. Die zwei anderen Wege, die dem
  // Blatt seinen Rumpf wegnehmen — einen anderen Entwurf öffnen und „Eingabe verwerfen" —, hatten
  // sie nicht; auf einem Blatt OHNE `?draft` läuft der Ladeeffekt gar nicht, und der Nachzügler der
  // verworfenen Sitzung schrieb in das gerade leergeräumte Blatt. Drei Kopien wären drei
  // Gelegenheiten zum Auseinanderlaufen: der Merker wird im ganzen Blatt an genau EINER Stelle
  // geleert, nämlich in der ersten Zeile unten.
  //
  // NICHT GETRENNT WIRD BEIM MANUELLEN STOPP über den Diktat-Knopf. Wer selbst anhält, nimmt sich
  // seinen Rumpf ja nicht weg — sein Abschlussergebnis gehört ihm und soll noch ankommen.
  const diktatVomBlattTrennen = useCallback((): void => {
    // R-0104: auch eine laufende oder schon gesendete Sprachaufnahme gehört ab hier keinem Blatt
    // mehr — ihr Transkript fiele sonst in den geladenen oder geleerten Rumpf.
    aufnahmeTrennen();
    const getrennt = recRef.current;
    if (!getrennt) {
      return;
    }
    recRef.current = null;
    setDiktatLaeuft(false);
    setDiktatZwischen("");
    getrennt.stop();
  }, [aufnahmeTrennen]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: reloadNonce erzwingt das Neuladen nach einem Standkonflikt (JOB 2684 D1)
  useEffect(() => {
    if (!resumeDraftId) {
      setActiveDraftId(null);
      setQuellBildzahl(null);
      // JOB 3106 R3 (bens Korrekturpflicht 1): HIER ENDET DER MERKER, UND ZWAR IMMER. Trägt die
      // Adresse keinen Entwurf mehr, hält das Blatt auch keinen — jede Aussage „diesen Entwurf
      // haben wir schon" ist ab hier falsch. Dieser Zweig ist der EINE Ort, durch den alle drei
      // Verlassenswege laufen (`resetForNewEntry`, `submit.onSuccess`, „neuer Vorgang"): sie alle
      // setzen `setSearchParams({})`. Ohne diese Zeile überlebte der Merker das Verwerfen — und
      // das erneute Öffnen DESSELBEN Entwurfs übersprang dann das Laden (bens Messung: richtige
      // Adresse, leeres Blatt, danach `create` statt `update` und ein zweiter Entwurf).
      speicherAdresseRef.current = null;
      // JOB 3141 (CAP-P1, Lieferung 6): UND HIER ENDET DIE SPERRE. Dieser Zweig ist der eine Ort,
      // an dem ein LAUFENDES Laden nicht durch sein eigenes `.finally` beendet wird: die Aufräumung
      // des vorigen Effekts setzt `cancelled = true`, das angehaltene Versprechen kommt also
      // wortlos nirgends mehr an. Ohne diese Zeile bliebe das Blatt für immer gesperrt — vor JOB
      // 3141 fiel das kaum auf (nur das Titelfeld war gesperrt), seit die Schreibfläche derselben
      // Regel folgt, wäre es eine tote Seite. Gemessen in F3b: von `/erfassen?draft=…` mitten im
      // Laden auf `/erfassen` zurück.
      //
      // ES IST KEINE ZWEITE ABSICHERUNG DESSELBEN LOCHS, sondern die Zustandsaussage DIESES
      // Zweiges: die Adresse nennt keinen Entwurf, es ist also nichts zu laden — und ein Blatt ohne
      // Ladevorgang ist bereit.
      setLoadingDraft(false);
      // JOB 3633: UND DER BEFUND ÜBER DEN ZURÜCKGEHALTENEN RUMPF ENDET HIER MIT. Er gehört dem
      // Entwurf, den die Adresse nennt; nennt sie keinen, gibt es keinen Rumpf, über den zu sprechen
      // wäre. Derselbe Grund und dieselbe Stelle wie beim Merker darüber (JOB 3106 R3).
      setRumpfZurueckgehalten(0);
      return;
    }
    // ============================================================================================
    // JOB 3106 (UX-01) — DAS FESTHALTEN DER KENNUNG IST KEIN LADEBEFEHL.
    // ============================================================================================
    // Seit diesem Auftrag schreibt der Speicherweg die Kennung des gerade gesicherten Entwurfs in
    // die Adresse (`save.onSuccess`), damit ein Neuladen denselben Text wiederfindet. Ohne diese
    // Bewachung liefe dieser Effekt daraufhin los und HOLTE denselben Entwurf noch einmal vom
    // Server — und was der Mensch während dieser Runde tippt, wäre von der Antwort überschrieben.
    // Zu laden gibt es hier nichts: der Blattinhalt IST der Stand, den der Server eben quittiert
    // hat.
    //
    // DER MERKER TRÄGT DIE LADERUNDE MIT (`#<reloadNonce>`), nicht nur die Kennung. Sonst bliebe
    // „Neu laden" nach einem Standkonflikt (JOB 2684 D1) wirkungslos: dort ändert sich allein der
    // Nonce, die Kennung nicht. Gelöscht wird er erst auf dem Weg, der WIRKLICH lädt — damit ein
    // späteres Zurückkehren zu demselben Entwurf (über die Fläche „Entwürfe") wieder lädt und ein
    // doppelt ausgeführter Effekt (React StrictMode) nicht doch noch einen Ladevorgang auslöst.
    //
    // UND ER ENDET, SOBALD DIE ADRESSE KEINEN ENTWURF MEHR NENNT (Zweig oben, JOB 3106 R3). Das ist
    // die zweite Hälfte seines Lebenslaufs und der Grund, warum es hier bei EINER Bedingung bleibt:
    // eine zusätzliche Prüfung auf `activeDraftId` wäre eine zweite Absicherung derselben Lücke —
    // und keine der beiden liesse sich dann noch einzeln messen (jede allein hielte den Fall grün).
    if (speicherAdresseRef.current === `${resumeDraftId}#${reloadNonce}`) {
      return;
    }
    speicherAdresseRef.current = null;
    // JOB 2974 D3 (F-0040): die Kennung, die VOR diesem Ladeversuch aktiv war.
    const vorherigeKennung = activeDraftId;
    let cancelled = false;
    // JOB 3426 R2 (bens Korrekturpflicht 1): AB HIER IST DIESER LADEVORGANG „IN DER LUFT". Der
    // Löschweg unten findet ihn über dieses Merkzettelchen und erklärt ihn für verworfen, wenn er
    // genau die Kennung holt, die eben gelöscht wurde. Die Begründung steht an der Deklaration.
    const lauf = { id: resumeDraftId, verworfen: false };
    laufendesLadenRef.current = lauf;
    setLoadingDraft(true);
    // JOB 3141 (CAP-P1, Lieferung 1 und 4): DER DRITTE EINGABEWEG WIRD MIT ANGEHALTEN. Tastatur und
    // Einfügen laufen über die Schreibfläche, die es ab jetzt während des Ladens nicht gibt — das
    // Diktat läuft daran vorbei: sein Rückruf schreibt über `setBodyHtml` unmittelbar in den
    // Blattzustand (`diktatUmschalten`). Ein weiterlaufendes Diktat hängte also Absätze an einen
    // Rumpf, den `:645` gleich darauf ersetzt.
    //
    // JOB 3141 R2 (bens Korrekturpflicht 1) — GETRENNT WIRD ZUERST, ANGEHALTEN DANACH. Runde 1 rief
    // nur `stop()`, und das ist nach der Web-Speech-Spezifikation eine Bitte um Abschluss: das
    // laufende Ergebnis kommt noch. ben hat es gemessen — der Satz landete IM frisch geladenen
    // Entwurf.
    //
    // JOB 3256: die Folge selbst steht seit CAP-P1-R oben in `diktatVomBlattTrennen` — dieselbe
    // Trennung, die auch das Öffnen eines anderen Entwurfs und „Eingabe verwerfen" rufen. Hier wird
    // sie nur noch ausgelöst, nicht mehr beschrieben.
    diktatVomBlattTrennen();
    setLetzteAktion({ art: "laden" });
    setErr(null);
    // JOB 3633: Der Befund des VORIGEN Entwurfs darf nicht über diesen Ladevorgang hinweg stehen
    // bleiben — bis die Antwort da ist, weiss niemand, ob dieser hier einen Anker verloren hat.
    // Hier und nicht im `.then`: ein Befund, der während des Ladens noch vom alten Entwurf stammt,
    // wäre genau die Aussage ohne Voraussetzung, die §9 verbietet.
    setRumpfZurueckgehalten(0);

    endpoints.drafts
      .get(resumeDraftId)
      .then((draft) => {
        if (cancelled || lauf.verworfen) {
          return;
        }
        const loadedTitle = draft.payload.title ?? "";
        const loadedBody = frontDoorBodyFromDraft(draft.payload);
        // JOB 2705 (R2-23 a): `null` IST NICHT `""` — der Unterschied, den der String nicht trägt.
        bodyNieGeliefertRef.current = draft.payload.bodyHtml === null;
        // JOB 3633: UND HIER WIRD GELESEN, WAS DER SERVER AUSDRÜCKLICH GESAGT HAT. Das Feld steht am
        // Umschlag und nicht in der Nutzlast, weil es ein Befund ÜBER den Entwurf ist (api/types.ts).
        // Gefragt wird nur nach der Anzahl — die Begründung steht an der Zustandszeile oben.
        setRumpfZurueckgehalten(draft.anchorsMissing?.length ?? 0);
        // JOB 3082 (Q3 a): NUR EINE GÜLTIGE STUFE ZÄHLT ALS WAHL. Was hier ankommt, ist Drahtwert
        // — ein fehlendes Feld, `null` oder ein unbekannter String sind KEINE Einstufung. Dieselbe
        // Prüfung wie in `vertraulichkeitsAuskunft` (lib/confidentiality.ts:119-121) und wie
        // serverseitig `discloseConfidentiality`: gültig oder gar nichts, nie geraten.
        const declared = CONFIDENTIALITY_LEVELS.includes(
          draft.payload.confidentiality as Confidentiality,
        )
          ? (draft.payload.confidentiality as Confidentiality)
          : undefined;
        const loadedConfidentiality = confidentialityOf(declared);
        // FR-STR-01: eine gespeicherte, gültige Wissensart ist eine bestehende Entscheidung — sie
        // wird geschützt (kein KI-Vorschlag ersetzt sie ungefragt). Fehlt sie, bleibt sie offen.
        const loadedWissensart = KNOWLEDGE_TYPES_DRAFT.includes(draft.payload.type as KnowledgeType)
          ? (draft.payload.type as KnowledgeType)
          : undefined;
        setActiveDraftId(draft.id);
        setGeladenVon({ id: draft.id, autor: draft.originalAuthor, imPool: draft.imPool === true });
        const sources = draft.payload.pendingSources ?? [];
        const documents = (draft.payload.anchorDocuments ?? []).flatMap(({ key, ...anchor }) => {
          const points = sources.filter(
            (source) => source.anchorKey === key && source.objectId === anchor.objectId,
          );
          return points.length > 0
            ? [
                {
                  anchor,
                  points: points.map(({ label, excerpt, url }) => ({
                    label,
                    ...(excerpt !== undefined ? { excerpt } : {}),
                    ...(url ? { url } : {}),
                  })),
                },
              ]
            : [];
        });
        setWordEvidence(
          documents.length && sources.some((point) => point.sourceProvider === "word_selection")
            ? { draftId: draft.id, documents }
            : null,
        );
        setTitle(loadedTitle);
        setBodyHtml(loadedBody);
        setKategorie(draft.payload.category ?? "");
        setWissensart(loadedWissensart);
        // produkt:20261007:templates-default: der Entwurf behält Vorlage, Fassung und Space.
        vorlageBekanntRef.current = Boolean(draft.payload.vorlage);
        setVorlagenBezug(draft.payload.vorlage ?? null);
        loadedUpdatedAtRef.current = draft.updatedAt ?? null;
        // JOB 3556 R3: ab hier steht ein anderer gespeicherter Stand hinter diesem Blatt.
        setGespeicherterStand((n) => n + 1);
        setStaleConflict(false);
        setQuellBildzahl(draft.payload.sourceImageCount ?? null);
        setConfidentiality(loadedConfidentiality);
        // JOB 3082 (Q3 a): DAS IST DER EINE ORT, an dem ein Ladevorgang über die Wahl entscheidet
        // — und er entscheidet nach dem, was WIRKLICH im Entwurf steht. Trägt die Nutzlast eine
        // gültige Stufe, gilt sie als gewählt (auch das ausdrückliche „intern"); trägt sie keine,
        // bleibt die Wahl offen und das Einreichen gesperrt. Ein `setVertraulichkeitGewaehlt(true)`
        // ohne Bedingung stand hier bis JOB 3082 und war der Befund R-1560.
        setDeclaredConfidentiality(declared);
        setVertraulichkeitMarkiert(false);
        savedStateRef.current = {
          title: loadedTitle,
          bodyHtml: loadedBody,
          confidentiality: loadedConfidentiality,
          kategorie: draft.payload.category ?? "",
          wissensart: loadedWissensart,
        };
        setSubmitValidation(false);
        setSubmittedKo(null);
        // JOB 3106 (UX-01): ein GELADENER Entwurf ist keine frische Sicherung. Die
        // Bestätigungszeile spräche sonst über einen Speichervorgang, der zu diesem Blattinhalt
        // gar nicht gehört.
        setGesicherterEntwurf(null);
        saveRequestedRef.current = false;
        submitRequestedRef.current = false;
        clearStructureState();
        clearAssistState();
      })
      .catch((e: unknown) => {
        // JOB 3426 R2: Ein Ladevorgang, dessen Entwurf inzwischen gelöscht wurde, SCHEITERT in der
        // Regel — der Server kennt die Kennung nicht mehr. „Der Entwurf konnte nicht geladen
        // werden" wäre hier eine Störungsmeldung für einen Vorgang, der genau so gewollt war und
        // eben quittiert wurde („Entwurf gelöscht"). Verworfen ist verworfen, in beiden Zweigen.
        if (cancelled || lauf.verworfen) {
          return;
        }
        // JOB 2974 D3 (F-0040, Variante A): Eine abgelehnte FREMDE Kennung darf den eigenen Entwurf
        // nicht mitnehmen — die eigene bleibt aktiv, die Adresse wird zurückgesetzt, die Meldung
        // reist als Toast (ein zweiter Lauf würde ein `setErr` sofort wieder löschen).
        if (vorherigeKennung && vorherigeKennung !== resumeDraftId) {
          push("error", ladeFehlerMeldung(e, tRef.current("fd.errLoadFailed")));
          setSearchParams({ draft: vorherigeKennung }, { replace: true });
          return;
        }
        setActiveDraftId(null);
        setErr(ladeFehlerMeldung(e, tRef.current("fd.errLoadFailed")));
      })
      .finally(() => {
        if (laufendesLadenRef.current === lauf) {
          laufendesLadenRef.current = null;
        }
        // Auch ein VERWORFENER Lauf gibt das Blatt frei: die Sperre gehört zum Ladevorgang, nicht
        // zum Ergebnis. Ohne diese Zeile bliebe die Schreibfläche nach einer Löschung mitten im
        // Laden gesperrt, bis der nächste Bildaufbau den Effekt abräumt.
        if (!cancelled) {
          setLoadingDraft(false);
        }
      });

    return () => {
      cancelled = true;
      if (laufendesLadenRef.current === lauf) {
        laufendesLadenRef.current = null;
      }
    };
    // JOB 3323 R2: `t` steht hier BEWUSST NICHT (Begründung an `tRef`, oben). Die übrigen vier
    // sind stabil (`useCallback` mit leerer Liste bzw. Zustandswerte) — dieser Effekt läuft damit
    // genau dann, wenn sich die Entwurfskennung oder die Laderunde ändert, und sonst nie.
  }, [resumeDraftId, reloadNonce, clearStructureState, clearAssistState, diktatVomBlattTrennen]);

  const structure = useMutation({
    mutationFn: () =>
      endpoints.reasoner.structure(
        structureInput,
        locale,
        // JOB 3353 A (Codex-Messung 21:57/22:17 auf 1.202/1.203): HIER FEHLTE DIE KENNUNG. Der
        // Server behandelt `source:"draft"` OHNE auflösbaren Anker fail-closed als vertraulich
        // (JOB 2692 D2, reasoner-routes.ts `resolveProvenance`) — die Cloud fällt dann aus der
        // Providerkette, und seit JOB 3276 gibt es dafür keinen Scheinvorschlag mehr, sondern
        // einen Fehler. Gemessen: HTTP 500 in 86 ms, „The text is classified as confidential",
        // OHNE Modellaufruf, AUCH bei einem gespeicherten, als „intern" eingestuften Entwurf
        // (?draft=618ba277…). Die Fläche kannte die Kennung die ganze Zeit — sie gab sie nur an
        // dieser einen Stelle nicht weiter (Zeile 2087 tut es längst richtig).
        // DIE SCHUTZREGEL BLEIBT UNANGETASTET: ohne gespeicherten Entwurf ist `activeDraftId`
        // null, es wird kein Anker mitgeschickt, und der Server entscheidet weiter fail-closed.
        draftProvenance(confidentiality, undefined, activeDraftId ?? undefined),
      ),
    onMutate: () => {
      // JOB 3062 R7: HIER und nicht am Menüeintrag — dann merkt sich das Blatt die Handlung auch
      // dann, wenn „Erneut versuchen" sie auslöst, und der Auslöser steht nur an einer Stelle.
      setLetzteAktion({ art: "struktur" });
      setErr(null);
      setStructureErr(null);
      setStructureProposal(null);
      setStructureAccepted(false);
      setAssistProposal(null);
      setAssistErr(null);
      setAssistAccepted(false);
    },
    onSuccess: (proposal) => {
      setStructureProposal(proposal);
      // FR-STR-01: eine entschiedene Wissensart geht vor; sonst steht der KI-Vorschlag vorbelegt.
      setStructureCardType(structureCardKnowledgeType(wissensart, proposal));
      setStructureErr(null);
    },
    onError: (e: unknown) => {
      // JOB 3353 B: die typisierte Sperrmeldung des Servers statt „Strukturieren nicht verfügbar" —
      // sie sagt, WAS zu tun ist. Alles andere behält den bisherigen Satz (Begründung bei
      // `kiFehlerMeldung`).
      setStructureErr(kiFehlerMeldung(e, t(FRONT_DOOR_STRUCTURING_UNAVAILABLE_KEY)));
    },
  });

  const assist = useMutation({
    mutationFn: (action: AssistRequest) =>
      endpoints.reasoner.assist(
        // R-0300: die markierte Stelle, wenn es eine gibt — sonst wie bisher der ganze Text.
        anfrageAuswahlRef.current?.text ?? assistInput,
        locale,
        typeof action === "string" ? t(assistActionInstructionKey(action)) : action.instruction,
        // JOB 3353 A: dieselbe fehlende Kennung wie bei `structure` eine Ebene höher — und dies
        // ist der Aufruf, den Codex live gemessen hat (POST /api/reasoner, task assist, Payload
        // ohne draftId/koId). Begründung und Grenzen stehen dort.
        draftProvenance(confidentiality, undefined, activeDraftId ?? undefined),
      ),
    onMutate: (action: AssistRequest) => {
      // Die KONKRETE Handlung, nicht „KI": sie ist es, die wiederholt werden muss.
      setLetzteAktion({ art: "assist", aktion: action });
      setErr(null);
      setAssistErr(null);
      setAssistProposal(null);
      setAssistAccepted(false);
      setStructureProposal(null);
      setStructureErr(null);
      setStructureAccepted(false);
      // Eine Markierung zählt nur, wenn der Rumpf sie noch trägt (Entwurfswechsel, Weiterschreiben
      // ohne Cursor im Feld); sonst gilt der ganze Text.
      const markierung = markierungRef.current;
      const auswahl =
        markierung !== null && auswahlNochGueltig(bodyHtml, markierung) ? markierung : null;
      anfrageAuswahlRef.current = auswahl;
      return { auswahl };
    },
    onSuccess: (proposal, action, kontext) => {
      setAssistProposal({ ...proposal, action, auswahl: kontext?.auswahl ?? null });
      setAssistErr(null);
    },
    onError: (e: unknown) => {
      // JOB 3353 B: DIES ist die Karte, die Codex live gesehen hat. Trägt der Fehler die Kennung
      // der Vertraulichkeitssperre, steht jetzt der Grund des Servers darin.
      setAssistErr(kiFehlerMeldung(e, t("fd.errAssist")));
    },
  });

  // Aufnahme `gesamt-erfassung-einstieg` (Bens Befund BEN-1, N-0068): Der Arbeitsraum, der nach
  // einem erfolgreichen Sichern zu öffnen ist — gesetzt von `formularOeffnen`, wenn der Mensch dort
  // „erst sichern, dann im Formular weiter" gewählt hat. Ein Fehler beim Sichern räumt ihn ab: dann
  // bleibt das Blatt mit seinem Fehlersatz stehen, statt in einen älteren Stand zu wechseln.
  const nachSichernOeffnenRef = useRef<ArbeitsraumModus | null>(null);
  // Der Arbeitsraum, der nach einem ERFOLGREICHEN vorgeschalteten Sichern zur Entscheidung ansteht
  // (s. Effekt `formularNachSichern` bei `formularOeffnen`).
  const [formularNachSichern, setFormularNachSichern] = useState<ArbeitsraumModus | null>(null);
  const save = useMutation({
    // ==============================================================================================
    // SPEICHERN-ERHOLUNG (Nacharbeit 1, BEN) — NUTZLAST UND QUITTUNG AUS DEMSELBEN SCHNAPPSCHUSS.
    // ==============================================================================================
    //
    // BIS HIERHER las `mutationFn` Titel, Rumpf, Stufe und Bereich aus dem Abschluss des Renders,
    // `onMutate` hielt dagegen den Klickstand fest. react-query reicht einer LAUFENDEN Mutation bei
    // jedem Render die neuen Optionen weiter (`mutationObserver.setOptions`), und eine ohne Netz
    // angehaltene Mutation ruft beim Wiederanlauf die AKTUELLE `mutationFn`. Wer während des Wartens
    // von A auf B änderte, schickte also B — und das Blatt hielt A für gespeichert. Ein späteres
    // Zurückändern auf A zeigte „Gespeichert – vom Server bestätigt", obwohl der Server B trug.
    //
    // JETZT ist der Stand eine VARIABLE der Mutation (`Speicherauftrag`, eingefroren beim Klick):
    // `mutationFn` baut die Nutzlast daraus, `onMutate` den Bezugspunkt `savedStateRef` daraus. Beide
    // sehen denselben, unveränderlichen Wert; was danach getippt wird, bleibt ungespeichert und zählt
    // als Änderung. Der gesehene Serverstand (`loadedUpdatedAtRef`) wird bewusst erst beim Absenden
    // gelesen — er ist keine Eingabe, sondern die Bedingung des Schreibvorgangs.
    mutationFn: (auftrag: Speicherauftrag) => {
      // SPEICHERN-ERHOLUNG: der Aufruf läuft erst JETZT an — nach einer Wartezeit ohne Netz womöglich
      // lange nach dem Klick. Hat der Mensch die Eingabe inzwischen verworfen, geht nichts hinaus.
      if (wartendVerworfenRef.current) {
        wartendVerworfenRef.current = false;
        return Promise.reject(new WartendesSpeichernVerworfen());
      }
      // FR-STR-01: die eingefrorene Wissensart reist an derselben Stelle wie der Bereich.
      const mitAuftragsBereich = (rumpf: DraftPayload): DraftPayload =>
        mitVorlage(
          withDecidedKnowledgeType(
            auftrag.kategorie.trim() ? { ...rumpf, category: auftrag.kategorie.trim() } : rumpf,
            auftrag.wissensart,
          ),
          auftrag.vorlage,
          auftrag.vorlageBekannt,
        );
      if (auftrag.activeDraftId) {
        // AUFTRAG-mega7 Block A: Speichern auf einen BESTEHENDEN Entwurf ist ein PUT über den
        // Bestand — die Entwurfs-Id mitgeben, damit ein bewusst geleerter Rumpf als Löschmarker
        // reist statt vom partiellen Merge durch den Altwert ersetzt zu werden.
        const rumpf = buildFrontDoorPayload({
          title: auftrag.title,
          bodyHtml: auftrag.bodyHtml,
          fallbackTitle: auftrag.fallbackTitle,
          // JOB 3082: NUR eine getroffene Wahl reist mit. Sichern bleibt ohne Stufe erlaubt (ein
          // halber Gedanke muss sich wegspeichern lassen) — der Entwurf trägt dann kein Feld, und
          // das Fortsetzen fragt wieder nach.
          gewaehlteVertraulichkeit: auftrag.gewaehlteVertraulichkeit,
          activeDraftId: auftrag.activeDraftId,
        });
        // JOB 2705 (R2-23 a): DER LÖSCHMARKER AUS DEM NICHTS. Hat der Server den Rumpf nie
        // geliefert und hat der Mensch ihn seither nicht angefasst, geht der Schlüssel GAR NICHT
        // mit — der partielle Merge lässt den Altwert stehen.
        if (auftrag.bodyNieGeliefert && rumpf.bodyHtml === CLEARED_DRAFT_BODY_HTML) {
          // biome-ignore lint/performance/noDelete: Schluessel muss fehlen, nicht leer sein
          delete rumpf.bodyHtml;
        }
        return withFrontDoorSaveTimeout(
          endpoints.drafts.update(
            auftrag.activeDraftId,
            mitAuftragsBereich(rumpf),
            loadedUpdatedAtRef.current
              ? { expectedUpdatedAt: loadedUpdatedAtRef.current }
              : undefined,
          ),
        );
      }
      // JOB 2697 — DER SCHLÜSSEL ENTSTEHT BEIM ERSTEN KLICK UND ÜBERLEBT DIE WIEDERHOLUNG.
      if (!saveOperationRef.current) {
        saveOperationRef.current = newCreateOperationId();
      }
      return createFrontDoorDraft(
        {
          title: auftrag.title,
          bodyHtml: auftrag.bodyHtml,
          fallbackTitle: auftrag.fallbackTitle,
          gewaehlteVertraulichkeit: auftrag.gewaehlteVertraulichkeit,
        },
        (payload, operationId) => endpoints.drafts.create(mitAuftragsBereich(payload), operationId),
        undefined,
        saveOperationRef.current,
      );
    },
    onMutate: (auftrag: Speicherauftrag) => {
      setErr(null);
      setSubmittedKo(null);
      // JOB 2705 (R2-23 c): DER STAND, DER WIRKLICH ABGESENDET WIRD — seit der Nacharbeit derselbe
      // eingefrorene Auftrag, aus dem `mutationFn` die Nutzlast baut.
      return { abgesendet: abgesendetAus(auftrag) };
    },
    onSuccess: (draft, auftrag, kontext) => {
      setActiveDraftId(draft.id);
      // JOB 3408 (KI-UEBERNAHME-SPEICHERN): DER VORGANG IST VORBEI, ALSO IST DIE SPERRE VORBEI.
      // `saveRequestedRef` schützt EINEN laufenden Schreibvorgang vor einem zweiten Auslöser im
      // selben Augenblick — sie ist Doppelklick-Schutz, keine Zustandswahrheit (wie bei Titel,
      // Rumpf und Bereich, `:559-561`). Der Fehlerweg unten löst sie längst; hier fehlte sie, und
      // deshalb blieb nach einem ERFOLGREICHEN Sichern jede Änderung ohne Tastatureingabe still
      // gesperrt — Codex hat es am 09.09. gegen LIVE 1.229 gemessen: sichern, KI-Rechtschreibung
      // übernehmen, wieder sichern → kein zweiter Aufruf, der Server trug weiter den Tippfehler.
      // Der Schutz bleibt vollständig: solange der Vorgang läuft, steht die Sperre (und der Knopf
      // trägt sie sichtbar über `busy` → `canSave`).
      saveRequestedRef.current = false;
      saveOperationRef.current = null;
      loadedUpdatedAtRef.current = draft.updatedAt ?? null;
      // JOB 3556 R3 — DAS SICHERN IST EINE NEUE FRAGE AN DEN LIVE-CHECK. Der Server prüft den
      // Egress am GESPEICHERTEN Entwurf; er ist ab diesem Augenblick ein anderer (etwa: eben noch
      // vertraulich, jetzt intern). Ohne diese Zeile bliebe die Antwort zur alten Stufe stehen,
      // solange niemand den Text anfasst.
      setGespeicherterStand((n) => n + 1);
      setStaleConflict(false);
      setErr(null);
      // JOB 2705 (R2-23 c): der ABGESENDETE Stand ist der Bezugspunkt, nicht der aktuelle — sonst
      // gälte als „gesichert", was der Mensch während des Speicherns getippt hat.
      const abgesendet = kontext?.abgesendet ?? abgesendetAus(auftrag);
      savedStateRef.current = abgesendet;
      setSubmitValidation(false);
      push("success", t("fd.toastSaved"));
      void qc.invalidateQueries({ queryKey: ["drafts"] });
      if (guardSaveRef.current) {
        guardSaveRef.current = false;
      }
      // ==========================================================================================
      // JOB 3106 (UX-01) — DIE ADRESSE HÄLT DEN GERADE GESICHERTEN ENTWURF FEST.
      // ==========================================================================================
      //
      // WAS HIER BIS JETZT STAND und was daran falsch war: „Das Blatt BLEIBT stehen … ein Sprung
      // auf dieselbe Adresse wäre eine Bewegung ohne Ziel." Der erste Halbsatz gilt weiter — das
      // Blatt springt nirgendwohin. Der zweite hat die Frage verwechselt: es geht nicht um einen
      // SPRUNG, sondern darum, WAS die Adresse trägt. Sie trug nichts, und deshalb war nach einem
      // Neuladen von `/erfassen` das eben gesicherte Blatt leer (Codex' Live-Befund N-0005:
      // „URL bleibt /erfassen. Nach Reload ist das Blatt leer.").
      //
      // ES IST DERSELBE WEG, DEN `entwurfOeffnen` GEHT — nicht ein zweiter: die Kennung steht in
      // `?draft=`, der Ladeweg liest sie beim nächsten Aufbau (`resumeDraftId`), und weil sie
      // `activeDraftId` wieder füllt, aktualisiert auch das nächste Speichern denselben Entwurf,
      // statt einen zweiten anzulegen.
      //
      // `replace: true` wie dort: das Festhalten der Kennung ist kein Schritt, den der Mensch
      // gegangen ist — der Zurück-Weg des Browsers bekommt davon keinen Zwischenhalt.
      //
      // NUR, WENN DIE ADRESSE SIE NOCH NICHT TRÄGT: beim Aktualisieren eines offenen Entwurfs
      // steht sie schon dort, und ein erneutes Setzen wäre ein Navigationsvorgang ohne Wirkung.
      if (resumeDraftId !== draft.id) {
        speicherAdresseRef.current = `${draft.id}#${reloadNonce}`;
        setSearchParams({ draft: draft.id }, { replace: true });
      }
      // Die Bestätigungszeile (Lieferung 2) nennt den Titel, den der SERVER quittiert hat. Fehlt
      // er in der Antwort, steht der Titel da, unter dem gerade abgesendet wurde — dieselbe
      // Ableitung, die die Nutzlast gebaut hat (`buildFrontDoorPayload`), keine zweite Regel.
      setGesicherterEntwurf({
        id: draft.id,
        titel:
          draft.payload?.title?.trim() ||
          deriveFrontDoorTitle(abgesendet.title, abgesendet.bodyHtml, fallbackTitle),
      });
      // BEN-1: Die Kennung steht jetzt in `?draft=`. Geöffnet wird hier aber NICHT: dieser
      // Rückruf kennt nur den ABGESENDETEN Stand. Das Titelfeld und die Schreibfläche bleiben
      // während des Sicherns bedienbar (Runde 3, Bens Gegenprobe: ein Nachtrag im Titel während der
      // laufenden Anfrage fehlte danach wortlos im Formular). Entschieden wird deshalb im Effekt
      // `formularNachSichern` unten, nach dem Ende der Speicherung und mit dem AKTUELLEN Blatt.
      const nachSichern = nachSichernOeffnenRef.current;
      if (nachSichern) {
        nachSichernOeffnenRef.current = null;
        setFormularNachSichern(nachSichern);
      }
    },
    onError: (e) => {
      saveRequestedRef.current = false;
      nachSichernOeffnenRef.current = null;
      // SPEICHERN-ERHOLUNG: kein Fehler, sondern die Wirkung der Wahl „Verwerfen". Es wurde nichts
      // geschickt, also gibt es auch keinen Fehlersatz — und kein Vorgangsschlüssel ist offen.
      if (e instanceof WartendesSpeichernVerworfen) {
        saveOperationRef.current = null;
        guardSaveRef.current = false;
        setWartendVerworfen(false);
        return;
      }
      // JOB 2697: den Schlüssel NUR fallen lassen, wenn der Server EINDEUTIG geantwortet hat.
      if (createOperationIsSettled(e instanceof ApiError ? e.status : undefined)) {
        saveOperationRef.current = null;
      }
      if (e instanceof ApiError && e.code === "DRAFT_STALE") {
        setStaleConflict(true);
        setErr(null);
        return;
      }
      setRestartOffer(
        e instanceof ApiError && createConflictOffersRestart(e.status, e.code) ? e.message : null,
      );
      setErr(erfassenFehlersatz(e, t, t("fd.errSaveFailed")));
    },
  });

  const submit = useMutation({
    mutationFn: () => {
      // AUFTRAG-mega23 Block A: EIN Vorgang, EIN Schlüssel — über alle Wiederholungen hinweg.
      if (!submitOperationRef.current) {
        submitOperationRef.current = newCreateOperationId();
      }
      return submitFrontDoorDraft(
        {
          title,
          bodyHtml,
          activeDraftId,
          fallbackTitle,
          // JOB 3082: hier steht die Wahl, die der Mensch getroffen hat — und `requestSubmit` unten
          // lässt diesen Weg gar nicht erst laufen, solange sie fehlt.
          gewaehlteVertraulichkeit: declaredConfidentiality,
          expectedUpdatedAt: activeDraftId ? loadedUpdatedAtRef.current : null,
        },
        {
          // JOB 3062 R6: DERSELBE Bereich auf BEIDEN Wegen dieses Vorgangs. Der Rumpf reist zweimal
          // — einmal beim Anlegen des Entwurfs, einmal als `draftPayload` IM Promote, aus dem das
          // Wissensobjekt entsteht (`toKoInput`). Bekäme nur einer der beiden den Bereich, hinge das
          // Ergebnis davon ab, ob gerade ein Entwurf vorlag; und der Serverabdruck des Vorgangs
          // (`createOperationFingerprint`) enthält den Payload — zwei verschieden gebaute Rümpfe
          // wären für den Server zwei Vorgänge und die Wiederholung liefe ins IDEMPOTENCY-Nein.
          createDraft: (payload) => endpoints.drafts.create(mitBereich(payload)),
          promoteDraft: (id, vorgang) => {
            const request = { ...vorgang, draftPayload: mitBereich(vorgang.draftPayload) };
            return wordDocuments.length > 0 && wordEvidence?.draftId === id
              ? endpoints.ko.createFromDocument({
                  ...request,
                  draftId: id,
                  documents: wordDocuments,
                  includeUnanchoredDraftSources: true,
                })
              : endpoints.drafts.promote(id, request);
          },
        },
        { id: submitOperationRef.current, draftRef: submitDraftRef },
      );
    },
    onMutate: () => {
      setErr(null);
      setSubmittedKo(null);
    },
    onSuccess: (ko) => {
      submitOperationRef.current = null;
      submitDraftRef.current = null;
      setRestartOffer(null);
      // R-0658 (BEN, Nacharbeit 5): die Quarantäne-Auskunft des Servers wird NICHT verworfen —
      // sie ist die Warnung, die der Mensch an genau dieser Stelle lesen muss (`BlattLage`).
      const schutzdatenArten = ko.schutzdatenQuarantaene?.arten ?? [];
      setSubmittedKo({
        id: ko.id,
        title: ko.title,
        zustand: deriveStatus(ko),
        ...(schutzdatenArten.length > 0 ? { schutzdatenArten } : {}),
      });
      setTitle("");
      setBodyHtml("");
      setActiveDraftId(null);
      // JOB 3106 (UX-01): der Entwurf ist im Einreichen aufgegangen — es gibt ihn nicht mehr, und
      // die Erfolgszeile des Vorgangs ist ab hier die eine Auskunft (`BlattLage`).
      setGesicherterEntwurf(null);
      loadedUpdatedAtRef.current = null;
      setStaleConflict(false);
      setKategorie("");
      setWissensart(undefined);
      setVorlagenBezug(null);
      vorlageBekanntRef.current = false;
      savedStateRef.current = {
        title: "",
        bodyHtml: "",
        confidentiality,
        kategorie: "",
        wissensart: undefined,
      };
      setSubmitValidation(false);
      setSearchParams({}, { replace: true });
      clearStructureState();
      clearAssistState();
      setErr(null);
      push("success", t("fd.toastSubmitted"));
      void qc.invalidateQueries({ queryKey: ["validation"] });
      void qc.invalidateQueries({ queryKey: ["kos"] });
      void qc.invalidateQueries({ queryKey: ["drafts"] });
    },
    onError: (e) => {
      submitRequestedRef.current = false;
      if (createOperationIsSettled(e instanceof ApiError ? e.status : undefined)) {
        submitOperationRef.current = null;
        submitDraftRef.current = null;
      }
      setRestartOffer(
        e instanceof ApiError && createConflictOffersRestart(e.status, e.code) ? e.message : null,
      );
      if (e instanceof ApiError && e.code === "DRAFT_STALE") {
        setStaleConflict(true);
        setErr(null);
        return;
      }
      // produkt:20261007:templates-default: fehlende Pflichtangaben in Worten der Oberfläche, je
      // Feld ein Satz — der Entwurf ist gesichert und bleibt stehen.
      const befunde = befundeAus(e);
      if (befunde && befunde.length > 0) {
        setErr(befunde.map((b) => befundText(t, b)).join(" "));
        return;
      }
      setErr(erfassenFehlersatz(e, t, t("fd.errSaveFailed")));
    },
  });

  const busy = save.isPending || submit.isPending || loadingDraft || submittedKo !== null;

  // ================================================================================================
  // JOB 3141 (CAP-P1) — EINE REGEL FÜR TITEL UND RUMPF: NIMMT DAS BLATT GERADE ETWAS AN?
  // ================================================================================================
  //
  // PEDIS BEFUND: Wer `/erfassen?draft=<id>` öffnet und sofort losschreibt, sah seinen Satz
  // verschwinden — der Ladeweg setzt Titel und Rumpf bedingungslos auf den Serverstand (`:611-612`).
  // Die Sperre dagegen war HALB da: `disabled={loadingDraft}` am Titelfeld, NICHTS an der
  // Schreibfläche. Genau diese Ungleichbehandlung ist der Fehler, nicht ihr Fehlen an einer Stelle.
  //
  // GEWÄHLT IST WEG B — „Bedienung bis Bereitschaft verhindern", und zwar ganz. Der andere Weg aus
  // dem Auftrag („frühe Eingaben erhalten") ist geprüft und verworfen: Er müsste entscheiden, was
  // mit dem gerade geholten Entwurfstext geschieht, dem der eigene Satz gegenübersteht — also
  // zusammenführen oder eines von beidem verwerfen. Das ist eine Konfliktzusammenführung, und die
  // ist in §10 ausdrücklich NICHT Teil dieses Auftrags. Ausserdem hinge dann `savedStateRef` (`:625`)
  // an einem Stand, den der Server nicht kennt: das Blatt hielte den fremden Entwurf für
  // gespeichert, obwohl es den eigenen Text zeigt — genau die Unwahrheit, die Lieferung 5 verbietet.
  // Weg B braucht keine dieser Entscheidungen: was nie entstehen konnte, muss auch nicht gerettet
  // werden.
  //
  // DIESE EINE ABLESUNG IST DIE GANZE REGEL. Sie wird an JEDEM Eingabeweg gelesen und nirgends
  // nachgebaut: Titelfeld (`disabled`), Schreibfläche (sie wird gar nicht erst gerendert),
  // Diktat-Knopf und Bild-Knopf. Die KI-Wege hängen über `busy` schon daran. Der frühere
  // Einzelausdruck `disabled={loadingDraft}` am Titelfeld ist damit ERSETZT, nicht ergänzt.
  //
  // WARUM DIE SCHREIBFLÄCHE NICHT „NUR" GESPERRT WIRD: `RichTextEditor` ist ein unkontrolliertes
  // `contentEditable` (`RichTextEditor.tsx:2972`) ohne Sperr-Eingang, und seine Datei liegt nicht in
  // den Zielpfaden. Die naheliegenden Alternativen sind gemessen und untauglich: ein `inert` oder
  // `aria-disabled` an einer Hülle ändert in jsdom NICHTS am Tastatur- und Einfügeweg (der Test F2
  // fügt HTML über den echten `onPaste`-Weg ein und misst, dass es ankommt) — die Sperre wäre also
  // eine Behauptung, die kein Test halten kann; `pointer-events: none` liesse die Tastatur ganz
  // offen. Bleibt das VERZÖGERTE MONTIEREN: solange geladen wird, gibt es keinen Editor und damit
  // keinen Empfänger. Das ist keine halbe Sperre, sondern die vollständige — und sie ist messbar.
  const blattNimmtAn = !loadingDraft;
  const hasSavableContent = isDraftUpdate || hasBody || hasTitle;
  const canSave = hasSavableContent && !busy;
  const canStructure = hasStructureInput && !structure.isPending && !busy;
  const canAssist = hasAssistInput && !assist.isPending && !busy;

  // §5.4: Vertraulichkeit bleibt Pflicht vor dem Einreichen. Ist sie nicht gewählt, bekommt das
  // Menü einen Rand, den Fokus — und seit JOB 3114 (UX-05, Befund N-0017) einen Erklärsatz am Feld,
  // der über `aria-describedby` am Menüknopf hängt. Rand und Fokus allein sind für einen Menschen,
  // der die Farbe nicht sieht oder den Sprung nicht bemerkt, ein Knopf, der wortlos nichts tut.
  // ==============================================================================================
  // WANN IST DIE VERTRAULICHKEIT „NICHT GEWÄHLT"? (Auftrag §4)
  // ==============================================================================================
  // ==============================================================================================
  // JOB 3082 (Q3 a) — DIE FRAGE HAT EINEN EINZIGEN TRÄGER: `declaredConfidentiality`.
  // ==============================================================================================
  //
  // WAS VORHER FALSCH WAR, und Codex hat es am lebenden System gemessen (Befund R-1560, 05.09.):
  // Ein zweites Feld (`vertraulichkeitGewaehlt`) führte dieselbe Tatsache noch einmal — und der
  // Ladeweg setzte es BEDINGUNGSLOS auf „gewählt", auch für eine Entwurfsnutzlast ganz ohne Feld
  // `confidentiality`. Ein fortgesetzter Entwurf, bei dem die Frage übersprungen worden war, kam
  // damit durch die Pflicht hindurch: „Fortsetzen und Einreichen führt zu POST promote … GET KO
  // confidentiality null."
  //
  // Die damalige Begründung („ein fehlendes Drahtfeld IST die Kodierung für intern") hing an genau
  // der Sonderregel, die dieser Auftrag abschafft: der Client sendet ein ausdrückliches „intern"
  // ab jetzt mit (`lib/captureFrontDoor.ts`). Ein fehlendes Feld heisst deshalb wieder das, was es
  // sagt — NIEMAND HAT GEWÄHLT. Für Entwürfe aus der Zeit davor ist das die ausdrücklich
  // angenommene Folge: sie fragen beim Fortsetzen erneut, statt eine Einstufung zu behaupten.
  //
  // EIN ZUSTAND STATT ZWEI: „gewählt" ist keine eigene Flagge mehr, sondern die Ablesung des
  // einen Wertes. Zwei Felder für dieselbe Tatsache waren die Bauform, in der der Fehler überhaupt
  // erst möglich war — eines konnte „gewählt" sagen, während das andere leer stand.
  // `declaredConfidentiality` bleibt dabei der UNGEGLÄTTETE Wert für die Modell-Provenienz
  // (JOB 504 D2): er trägt nur gültige Stufen oder gar nichts.
  const vertraulichkeitGewaehlt = declaredConfidentiality !== undefined;
  const vertraulichkeitOffen = !vertraulichkeitGewaehlt;
  const [vertraulichkeitMarkiert, setVertraulichkeitMarkiert] = useState(false);
  const vertraulichkeitRef = useRef<HTMLDivElement | null>(null);
  // JOB 3114 (UX-05): DER HINWEIS IST KEIN ZUSTAND, SONDERN EINE ABLESUNG. Rand (`markiert`),
  // `aria-invalid` und der Erklärsatz lesen denselben einen Ausdruck — deshalb erlischt der Satz
  // an JEDER heute schon vorhandenen Rücksetzung (Menüauswahl unten) und braucht keine eigene.
  // Eine zweite Flagge daneben wäre genau die Bauform, die JOB 3082 hier abgeschafft hat.
  const vertraulichkeitHinweisSteht = vertraulichkeitMarkiert && vertraulichkeitOffen;

  const discardStructureProposal = (): void => {
    setStructureProposal(null);
    setStructureErr(null);
    setStructureAccepted(false);
    setStructureCardType(undefined);
  };

  const discardAssistProposal = (): void => {
    setAssistProposal(null);
    setAssistErr(null);
    setAssistAccepted(false);
  };

  const acceptStructureProposal = (): void => {
    if (!structureProposal) {
      return;
    }
    // WP-D6/WP-D6b: „Original ist heilig" — die gesamte Übernahme-Entscheidung liegt in der puren,
    // getesteten `applyStructureProposal`; hier steht nur setState.
    const result = applyStructureProposal({
      currentTitle: title,
      currentBodyHtml: bodyHtml,
      proposal: structureProposal,
    });
    setTitle(result.title);
    setBodyHtml(result.bodyHtml);
    setStructureKeptRichBody(result.preserved);
    setStructureTitleAdopted(result.titleAdopted);
    // FR-STR-01: übernommen wird genau die Wissensart, die beim Klick in der Kartenauswahl steht —
    // vorbelegt, aber vom Menschen bestätigt oder korrigiert. Keine Auswahl ⇒ nichts ändert sich.
    if (structureCardType !== undefined) {
      setWissensart(structureCardType);
    }
    setStructureCardType(undefined);
    setStructureProposal(null);
    setStructureErr(null);
    setStructureAccepted(true);
  };

  const acceptAssistProposal = (modus: AuswahlModus = "ersetzen"): void => {
    if (!assistProposal) {
      return;
    }
    if (assistProposal.auswahl !== null) {
      // R-0300: nur die markierte Stelle wird ersetzt bzw. hinter ihr eingefügt; alles andere —
      // Text wie Formatierung — bleibt, wie es ist.
      const rechtschreibung = assistProposal.action === "spelling";
      const neu = auswahlUebernehmen(bodyHtml, assistProposal.auswahl, assistProposal.text, {
        modus,
        rechtschreibung,
      });
      if (neu === null) {
        // Zwei Gründe, zwei Sätze: die Stelle hat sich geändert — oder (Rechtschreibung) die
        // Wörter des Vorschlags lassen sich nicht sicher auf die Formatierung verteilen.
        let grund = rechtschreibung ? "fd.errSpelling" : "fd.errAssist";
        if (!auswahlNochGueltig(bodyHtml, assistProposal.auswahl)) {
          grund = "schreibhilfe.auswahlVeraltet";
        }
        setAssistErr(t(grund));
        setAssistAccepted(false);
        return;
      }
      setBodyHtml(neu);
      markierungRef.current = null;
    } else if (assistProposal.action === "spelling") {
      const result = applySpellingAssistPreservingHtml(bodyHtml, assistProposal.text);
      if (!result.applied) {
        setAssistErr(t("fd.errSpelling"));
        setAssistAccepted(false);
        return;
      }
      setBodyHtml(result.html);
    } else {
      setBodyHtml(applyBodyAssist("replace", bodyHtml, assistProposal.text));
    }
    setAssistProposal(null);
    setAssistErr(null);
    setAssistAccepted(true);
    clearStructureState();
  };

  // AUFTRAG-mega9 Block B: das ehrliche Dirty-Prädikat — Abweichung des TATSÄCHLICHEN Inhalts vom
  // gesicherten Stand plus ein offener KI-Vorschlag. Bewusst nicht „ist gesetzt": das bloße Öffnen
  // eines gespeicherten Entwurfs ist keine ungespeicherte Änderung.
  // Aufnahme `gesamt-erfassung-einstieg` (BEN-4): der INHALTSTEIL steht für sich, denn nur er lässt
  // sich durch Sichern beheben. Ein offener KI-Vorschlag bleibt nach jedem Sichern offen — wer ihn
  // als „durch Sichern behebbar" las, fragte und sicherte endlos (`formularOeffnen`).
  const inhaltWeichtAb =
    title !== savedStateRef.current.title ||
    bodyHtml !== savedStateRef.current.bodyHtml ||
    confidentiality !== savedStateRef.current.confidentiality ||
    // JOB 3062 R6 (bens Befund 1): eine geänderte Bereichswahl IST eine ungespeicherte Änderung.
    kategorie !== savedStateRef.current.kategorie ||
    // FR-STR-01: ebenso eine übernommene, noch nicht gesicherte Wissensart.
    wissensart !== savedStateRef.current.wissensart;
  const istSchmutzig = inhaltWeichtAb || hasPendingProposal;

  // JOB 3106 (UX-01): die Bestätigungszeile steht, SOLANGE das Blatt dem gesicherten Stand
  // entspricht. Sie hängt bewusst am vorhandenen Dirty-Prädikat und nicht an einem zweiten
  // Vergleich derselben Felder: wer weiterschreibt, hat einen Stand, den der Server nicht
  // quittiert hat — und über den darf die Zeile nicht mehr „gesichert" sagen.
  const gesichertZeile = gesicherterEntwurf !== null && !istSchmutzig ? gesicherterEntwurf : null;

  const unsicherbareGruende = useMemo<string[]>(
    () => [
      ...(hasPendingProposal ? [t("fd.unsavable.proposal")] : []),
      ...(!hasSavableContent && confidentiality !== savedStateRef.current.confidentiality
        ? [t("fd.unsavable.confidentialityOnly")]
        : []),
    ],
    [hasPendingProposal, hasSavableContent, confidentiality, t],
  );

  // SPEICHERN-ERHOLUNG (Nacharbeit 1): der eine Ort, an dem der Klickstand eingefroren wird. Die
  // Wache liest ihn über den Ref, damit ihre Anmeldung nicht bei jedem Tastendruck neu läuft —
  // gelesen wird trotzdem der Stand des letzten Renders, also genau das, was im Dialog zu sehen war.
  const speicherauftrag = (): Speicherauftrag =>
    Object.freeze({
      title,
      bodyHtml,
      confidentiality,
      gewaehlteVertraulichkeit: declaredConfidentiality,
      kategorie,
      wissensart,
      activeDraftId,
      bodyNieGeliefert: bodyNieGeliefertRef.current,
      fallbackTitle,
      vorlage: vorlagenBezug,
      vorlageBekannt: vorlageBekanntRef.current,
    });
  const speicherauftragRef = useRef(speicherauftrag);
  speicherauftragRef.current = speicherauftrag;

  const requestSave = (): void => {
    if (!canSave || saveRequestedRef.current) {
      return;
    }
    setLetzteAktion({ art: "speichern" });
    saveRequestedRef.current = true;
    save.mutate(speicherauftrag());
  };

  const requestSubmit = (): void => {
    if (busy || submitRequestedRef.current) {
      return;
    }
    // §5.4: fehlt der Inhalt oder die Vertraulichkeit, wird der Versuch nicht still verschluckt —
    // das betroffene Feld wird markiert und fokussiert. JOB 3114 (UX-05): bei der Vertraulichkeit
    // trägt genau diese Markierung zusätzlich den Erklärsatz an der Wahl (s. Werkzeugzeile). Hier
    // ändert sich dafür NICHTS: kein zweiter Zustand, keine zweite Bedingung, dieselbe Fokuszeile.
    if (!hasBody || vertraulichkeitOffen) {
      setSubmitValidation(true);
      if (vertraulichkeitOffen) {
        setVertraulichkeitMarkiert(true);
        vertraulichkeitRef.current?.querySelector("button")?.focus();
      }
      return;
    }
    setLetzteAktion({ art: "einreichen" });
    submitRequestedRef.current = true;
    submit.mutate();
  };

  // ================================================================================================
  // JOB 3062 R6 (bens Befund 4 / Auftrag §9) — „ERNEUT VERSUCHEN" AM FEHLER, NICHT NUR EIN SATZ.
  // ================================================================================================
  //
  // §9 verlangt beim Fehler „EIN Satz unter den Knöpfen + ,Erneut versuchen'". Bis R5 stand nur der
  // Satz da: wem das Speichern wegen einer abgerissenen Verbindung misslang, der hatte kein Mittel
  // ausser einem zweiten Klick auf denselben Knopf — und beim LADEFEHLER nicht einmal das, denn
  // dort gibt es keinen Knopf, der den Ladeweg noch einmal anstiesse.
  //
  // WAS WIEDERHOLT WIRD, IST DIE ZULETZT VERSUCHTE HANDLUNG — nicht „irgendetwas". Deshalb merkt
  // sich das Blatt sie ausdrücklich, statt sie aus `isError`-Flaggen zu raten: nach einem
  // fehlgeschlagenen Einreichen wiederholt der Knopf das EINREICHEN, nicht das Speichern. Ein
  // Wiederholversuch, der stillschweigend etwas anderes täte, wäre schlimmer als keiner.
  //
  // DIE VORGANGSSCHLÜSSEL BLEIBEN UNBERÜHRT: `saveOperationRef`/`submitOperationRef` werden hier
  // NICHT zurückgesetzt. Genau darin liegt der Sinn der Wiederholung — derselbe Schlüssel, derselbe
  // Vorgang, keine zweite Anlage (`lib/createOperation.ts`).
  //
  // JOB 3062 R7 (bens Korrekturpflicht 2): DIE BEIDEN KI-WEGE GEHÖREN DAZU. Sie wiederholen NICHT
  // über `requestSave`, sondern über dieselbe Mutation mit denselben Eingaben — bei der KI-Hilfe
  // mit derselben Handlung. Der Request ist damit Zeichen für Zeichen derselbe: gleicher Text,
  // gleiche Anweisung, gleiche Provenienz.
  const wiederholen = (): void => {
    if (letzteAktion === null) {
      return;
    }
    switch (letzteAktion.art) {
      case "laden":
        setErr(null);
        setReloadNonce((n) => n + 1);
        return;
      case "einreichen":
        requestSubmit();
        return;
      case "struktur":
        structure.mutate();
        return;
      case "assist":
        assist.mutate(letzteAktion.aktion);
        return;
      default:
        requestSave();
    }
  };

  useUnloadGuard(istSchmutzig);

  // AUFNAHME erfassen-verwerfen (N-0061): was nach der Entscheidung im Dialog der Wache geschieht —
  // die Bearbeitung des bisherigen Entwurfs endet, gleich ob verworfen oder gesichert wurde. Dieselbe
  // Folge wie „Eingabe verwerfen" (erst trennen, dann leeren), dazu zurück aufs Blatt: ein offener
  // Arbeitsraum trüge sonst seine Datei oder sein Formular in die neue, leere Erfassung hinüber.
  // Über einen Ref, damit die Anmeldung unten nicht bei jedem Render neu läuft, nur weil diese
  // Funktion neu entsteht; sie ruft ausschliesslich Setter und stabile Rückrufe.
  const abschlussRef = useRef<() => void>(() => undefined);
  abschlussRef.current = () => {
    diktatVomBlattTrennen();
    blattLeeren();
    setOffenesMenue(null);
    setAnsicht("blatt");
  };

  useEffect(() => {
    setGuard({
      abschliessen: () => abschlussRef.current(),
      // JOB 4335 R4: DAS BLATT IST DIE ÄUSSERE WACHE DIESER FLÄCHE und speichert deshalb ZUERST —
      // der speziellere Stand des Arbeitsraums schreibt danach und gewinnt, falls beide denselben
      // Entwurf anfassen. Die Angabe steht hier im Quelltext und nicht im Renderverlauf; genau das
      // war BENs Korrekturpflicht 1 aus Runde 3 (Begründung in `app/NavGuardContext.tsx`).
      reihe: WACHE_FLAECHE,
      isDirty: () => istSchmutzig,
      unsavableDirtyReasons: () => unsicherbareGruende,
      save: async () => {
        if (!hasSavableContent) {
          return;
        }
        // SPEICHERN-ERHOLUNG: ohne Netz bliebe `mutateAsync` angehalten, und der Dialog stünde
        // wortlos mit gesperrten Knöpfen da, bis die Verbindung irgendwann zurückkommt. Stattdessen
        // sagt er den Grund, bleibt offen und lässt „Hier bleiben" und „Verwerfen" wählbar — die
        // Wache wechselt bei einem Wurf nicht (`NavGuardContext.saveAndGo`).
        if (!netzOnline) {
          throw new NavGuardSaveError(t("erholung.speichern.wechselOhneVerbindung"));
        }
        guardSaveRef.current = true;
        try {
          await save.mutateAsync(speicherauftragRef.current());
        } catch (e) {
          guardSaveRef.current = false;
          throw e;
        }
      },
    });
    return () => setGuard(null);
  }, [setGuard, istSchmutzig, unsicherbareGruende, hasSavableContent, save, netzOnline, t]);

  // ==============================================================================================
  // EINE LAGE, EIN SATZ (Zustandsmodell §9).
  // ==============================================================================================
  // Die Vordertür hatte fünf Kästen nebeneinander: KI-Fehler, Standkonflikt, Speicherfehler,
  // Abdruckkonflikt und die Feldvalidierung. Auf dem Blatt steht davon EINE Zeile — in der
  // Reihenfolge, in der der Mensch reagieren muss.
  //
  // ==============================================================================================
  // JOB 3062 R7 (bens Korrekturpflicht 2 / Auftrag §9) — DER KI-FEHLER STEHT IN DER KARTE.
  // ==============================================================================================
  //
  // §9 trennt die beiden Lagen ausdrücklich: „Fehler = EIN Satz unter den Knöpfen" gilt für den
  // Blattweg (Laden, Speichern, Einreichen) — für die KI heisst es „Fehler = ein Satz IN DER
  // VORSCHLAGSKARTE". Bis R6 lief der KI-Fehler in dieselbe Zeile unter den Knöpfen; er stand damit
  // weit weg von dem Menü, das ihn ausgelöst hat, und teilte sich den Wiederholweg mit dem
  // Speichern. Jetzt hat er seine eigene Karte, an der Stelle, an der sonst der Vorschlag steht —
  // mit dem Satz, warum nichts passiert ist, und mit dem Knopf, der genau diese Handlung wiederholt.
  //
  // BEIM KI-FEHLER GEHÖRT DER ZUSATZ DAZU: „Originaltext bleibt unverändert." ist die eigentliche
  // Auskunft (es ist NICHTS mit dem Text passiert), nicht Beiwerk. Ohne ihn läse sich ein
  // KI-Fehler wie ein Schaden am eigenen Absatz.
  const kiFehler = structureErr ?? assistErr;
  const kiFehlerSatz = kiFehler ? `${kiFehler} ${t("fd.originalUnchanged")}` : null;
  const blattFehler: string | null =
    (staleConflict ? t("fd.draftStale") : null) ?? err ?? restartOffer;
  // ==============================================================================================
  // SPEICHERN-ERHOLUNG (Ausbauliste Punkt 6) — DIE LAGE DES EXPLIZITEN SPEICHERNS, SICHTBAR.
  // ==============================================================================================
  //
  // Bis hierher sah der Mensch nach „Entwurf sichern" nur einen grauen Knopf: ob die Anfrage
  // unterwegs war oder ohne Netz angehalten stand, war von aussen nicht zu unterscheiden. Die vier
  // Lagen kommen aus EINER Ableitung (`lib/speicherzustand.ts`) und lesen nur, was schon da ist:
  //   · unterwegs / angehalten — die Mutation selbst (`isPending`, `isPaused`). Ein verworfenes
  //     Warten zählt nicht mehr: die Eingabe ist weg, und „wartet" wäre eine Zusage ohne Gegenstand.
  //   · fehlgeschlagen — der Satz unter den Knöpfen steht, und er gehört zum SPEICHERN (nicht zum
  //     Einreichen oder Laden). Der Satz selbst bleibt, wo er war (`BlattLage`).
  //   · gespeichert — dieselbe Ablesung wie die Bestätigungszeile (`gesichertZeile`): der Server hat
  //     quittiert, und das Blatt zeigt noch genau diesen Stand.
  const speicherlage = speicherzustand({
    unterwegs: save.isPending && !wartendVerworfen,
    angehalten: save.isPaused,
    fehlgeschlagen: blattFehler !== null && letzteAktion?.art === "speichern",
    gespeichert: gesichertZeile !== null,
  });

  // ---- Werkzeuge ------------------------------------------------------------------------------

  // ================================================================================================
  // JOB 3141 R2 (bens Korrekturpflicht 1) — `recRef.current` IST DIE GRENZE, NICHT `stop()`.
  // ================================================================================================
  //
  // BENS MESSUNG an Runde 1, wörtlich: „`stop()` kehrt zurück, Entwurf wird geladen, anschließend
  // trifft das abschließende Diktatergebnis ein" — Editorinhalt danach: „Vor jedem Anlauf die
  // Schmierstellen prüfen.BEN verspätetes Ergebnis aus dem alten Blatt". Ein fremder Satz IM
  // geladenen Entwurf, also schlimmer als der Verlust, den dieser Auftrag schliesst.
  //
  // WARUM `stop()` DAS NICHT LEISTEN KANN: Die Web-Speech-Spezifikation sagt zu `stop()` ausdrücklich
  // zu, dass die laufende Erkennung noch ZU ENDE GEFÜHRT und ihr Ergebnis noch gemeldet wird (§4.1.4;
  // `end` folgt danach, §4.1.5). `stop()` ist eine Bitte um Abschluss, keine Trennung. Runde 1 hat
  // eine Bitte für eine Zusage gehalten.
  //
  // DIE GRENZE IST DESHALB DIE IDENTITÄT: `recRef.current` ist der Rekorder, der das Blatt GERADE
  // FÜHRT. Beide Rückrufe fragen zuerst, ob sie das noch sind — der Ladeweg trennt die alte Sitzung,
  // indem er den Merker leert (`:619` ff.). Danach schreibt sie nichts mehr, gleich wie spät sie
  // kommt, und gleich ob das Laden gelingt oder scheitert.
  //
  // AUCH DAS ENDE FRAGT (`beendet`), und das ist genau der Absender, den `makeRec` seit JOB 3038 R3
  // mitgibt: Ein spät gemeldetes `end` der ALTEN Sitzung nähme einem inzwischen NEU gestarteten
  // Diktat sonst den Läuft-Zustand — der Stoppknopf verschwände, während das Mikrofon läuft. Der
  // Kommentar in `lib/speechDictation.ts:83-98` beschreibt genau diesen Fall; das Blatt liest den
  // Absender bis hierher nicht.
  const diktatUmschalten = (): void => {
    setOffenesMenue(null);
    if (!diktatMoeglich) {
      // Kein Rekorder, kein Start — nur die Erklärung auf- und zuklappen.
      setDiktatHinweisOffen((offen) => !offen);
      return;
    }
    if (diktatLaeuft) {
      // Der Mensch selbst hält an: hier wird NICHT getrennt, also NICHT `diktatVomBlattTrennen`.
      // Sein Abschlussergebnis gehört ihm und soll noch ankommen — das ist der Unterschied zu den
      // drei Wegen, die ihm den Rumpf WEGNEHMEN (Laden, einen anderen Entwurf öffnen, „Eingabe
      // verwerfen"). Dort wäre ein nachgeliefertes Ergebnis eine fremde Beimischung, hier ist es
      // das Ende seines eigenen Satzes.
      recRef.current?.stop();
      return;
    }
    // Die Vorschau gehört nur einer LAUFENDEN Sitzung. `recRef` zeigt nach dem Ende weiter auf sie
    // (das Abschlussergebnis darf noch ankommen, s. N7) — ein verspätetes Zwischenergebnis fiele
    // also durch den Identitätsriegel und tauchte beim nächsten Start als fremder Text wieder auf.
    let sitzungZu = false;
    const rec = makeRec(
      (text) => {
        if (recRef.current !== rec) {
          return;
        }
        setBodyHtml((prev) => diktatAnhaengen(prev, text));
      },
      (beendet) => {
        sitzungZu = true;
        if (recRef.current !== beendet) {
          return;
        }
        setDiktatLaeuft(false);
        setDiktatZwischen("");
      },
      diktatSprache(i18n.language),
      (text) => {
        // Derselbe Identitätsriegel: eine getrennte oder beendete Sitzung malt nicht in dieses Blatt.
        if (recRef.current === rec && !sitzungZu) {
          setDiktatZwischen(text);
        }
      },
    );
    if (!rec) {
      return;
    }
    recRef.current = rec;
    setDiktatZwischen("");
    rec.start();
    setDiktatLaeuft(true);
  };

  // „Bild" führt in den EINEN Bildweg des Produkts — den des Editors (Rasterprüfung, Verankerung,
  // Beschreibungspflicht). Kein zweiter Einfügepfad: das Werkzeug löst den vorhandenen aus.
  const bildEinfuegen = (): void => {
    setOffenesMenue(null);
    const knopf = editorHuelleRef.current?.querySelector<HTMLButtonElement>(
      `button[title="${t("editor.image")}"]`,
    );
    knopf?.click();
  };

  // ================================================================================================
  // JOB 3256 (CAP-P1-R, Lieferungen 2-4) — ÖFFNEN NIMMT NICHTS MEHR OHNE ZUSTIMMUNG WEG.
  // ================================================================================================
  //
  // WAS HIER VORHER STAND und warum es ERSETZT und nicht umgangen ist: drei bedingungslose Zeilen
  // (Menü zu, Ansicht „blatt", `?draft=<id>`). Danach lief der Ladeeffekt und setzte Titel und
  // Rumpf auf den Serverstand — der eigene, ungesicherte Satz war wortlos weg. Drei Bildschirm-
  // seiten weiter unten fragt „Eingabe verwerfen" im GLEICHEN Menü bei genau demselben Verlust sehr
  // wohl nach. Dasselbe Blatt behandelte zwei gleichwertige Verluste ungleich.
  //
  // WARUM NICHT DER VORHANDENE WÄCHTER, gemessen statt vermutet:
  //   · `useUnloadGuard` (`app/NavGuardContext.tsx:115-127`) hängt allein am `beforeunload` des
  //     Browsers. Hier wird kein Dokument entladen, das Ereignis entsteht gar nicht.
  //   · Der Router-Wächter ist QUELLENBASIERT: `guard()` (`NavGuardContext.tsx:202-212`) wird nur
  //     von `useGuardedNavigate` und den beiden `Guarded…`-Verweisen gerufen (`:428-519`). Dieser
  //     Weg ruft keinen davon — er ändert über `useSearchParams` nur die Suchparameter.
  //   · Und selbst über den Zurück-Wächter griffe er nicht: `shouldBlock` (`:237-242`, „Kante 8")
  //     verlangt ausdrücklich einen PFADwechsel. Ein reiner Query-Wechsel auf derselben Route ist
  //     für ihn bewusst KEIN Wechsel — die Seite bleibt eingehängt, durch die Navigation selbst
  //     geht nichts verloren.
  // Alle drei Entscheidungen sind richtig und bleiben, wie sie sind (Auftrag §10): der Verlust
  // entsteht hier nicht durch den Ortswechsel, sondern durch den LADEEFFEKT, der auf den neuen
  // Parameter reagiert. Deshalb fragt der Auslöser — an derselben Stelle und in derselben Form wie
  // beim Verwerfen.
  //
  // GEFRAGT WIRD NUR, WENN ES ETWAS ZU VERLIEREN GIBT — an `istSchmutzig`, derselben einen
  // Ablesung, an der schon der Entlade- und der Routenwächter hängen (`useUnloadGuard(istSchmutzig)`
  // und `isDirty` weiter oben). Eine zweite Schmutzigkeitsrechnung entsteht hier nicht.
  //
  // BEWUSST NICHT `hasSavableContent` DAZU, obwohl der Verwerfen-Eintrag beide liest: dort geht es
  // um „gibt es überhaupt etwas zurückzusetzen", hier um „geht etwas verloren". `hasSavableContent`
  // ist auch bei einem GESPEICHERTEN, unveränderten Entwurf wahr (`isDraftUpdate`) — die Rückfrage
  // erschiene dann ausgerechnet auf dem häufigsten Weg, dem Blättern zwischen Entwürfen, und hätte
  // dort nichts zu melden. Am sauberen Blatt bleibt der Ein-Klick-Weg Zeichen für Zeichen erhalten.
  //
  // UND WENN DER MENSCH ZUSTIMMT, IST DER VERLUST SEINE ENTSCHEIDUNG — auch dann, wenn der
  // Ladeversuch gleich darauf scheitert (der `.catch`-Zweig des Ladeeffekts, etwa ohne Netz) und er
  // mit einem leeren Blatt dasteht. Die Rückfrage ist rein örtlich und braucht kein Netz; dass
  // danach nichts mehr da ist,
  // ist die bestätigte Folge seiner Zusage und kein stiller Verlust. Zusammengeführt wird nichts:
  // die Begründung dafür steht bei `blattNimmtAn` und gilt hier gleichlautend.
  //
  // FR-MOB-03: GEFRAGT WIRD IN DER ANWENDUNG, nicht mehr über `window.confirm`. Die Frage steht in
  // der Rückfragezeile unter der Werkzeugzeile; erst ihr „Verwerfen" ruft `entwurfOeffnenOhneFrage`.
  const entwurfOeffnenOhneFrage = (entwurfId: string): void => {
    setRueckfrage(null);
    setOffenesMenue(null);
    // Lieferung 4: auch dieser Weg nimmt dem Blatt den Rumpf — also gilt für eine laufende
    // Diktatsitzung dieselbe Trennung wie im Ladeeffekt, und zwar VOR dem Adresswechsel.
    diktatVomBlattTrennen();
    setAnsicht("blatt");
    // LAUF 6 (erfassen-doppelklick, bens B6): NENNT DIE ADRESSE DIESEN ENTWURF SCHON, ÄNDERT SICH AN
    // IHR NICHTS — und der Ladeeffekt liefe nicht. Genau so kam der Arbeitsraum zurück, nachdem er
    // den geöffneten Entwurf aktualisiert hatte: das Blatt zeigte weiter seinen Stand von vor dem
    // Speichern (alter Titel), obwohl der Server längst den neuen trug. Ein neuer Laderunde-Zähler
    // holt den gespeicherten Stand; derselbe Weg wie „Neu laden" nach einem Standkonflikt.
    if (resumeDraftId === entwurfId) {
      setReloadNonce((n) => n + 1);
      return;
    }
    setSearchParams({ draft: entwurfId }, { replace: true });
  };
  const entwurfOeffnen = (entwurfId: string): void => {
    setOffenesMenue(null);
    if (istSchmutzig) {
      setRueckfrage({ art: "oeffnen", entwurfId });
      return;
    }
    entwurfOeffnenOhneFrage(entwurfId);
  };

  // FR-MOB-03: „Eingabe verwerfen" nach der Zustimmung in der Rückfragezeile. JOB 3256 (CAP-P1-R,
  // Lieferung 5): ERST TRENNEN, DANN LEEREN. `resetForNewEntry` räumt den Rumpf; eine laufende
  // Diktatsitzung schrieb bis dahin gleich wieder hinein — auf einem Blatt OHNE `?draft` läuft der
  // Ladeeffekt nicht, es gab hier also gar keine Trennung. Dieselbe eine Funktion wie dort.
  const eingabeVerwerfenOhneFrage = (): void => {
    setRueckfrage(null);
    diktatVomBlattTrennen();
    resetForNewEntry();
  };

  // Die Rückfrage holt den Fokus auf den SICHEREN Knopf („Weiter bearbeiten"): der Menüeintrag, der
  // sie ausgelöst hat, ist mit dem Menü verschwunden, und ohne diesen Schritt stünde der Fokus auf
  // `body`. Ein versehentliches Enter verliert so nichts.
  useEffect(() => {
    if (rueckfrage === null) {
      return;
    }
    const sicher = rueckfrageRef.current?.querySelector<HTMLButtonElement>(
      '[data-testid="blatt-rueckfrage-nein"]',
    );
    sicher?.focus();
  }, [rueckfrage]);

  // „Weiter bearbeiten": nichts geht verloren, der Fokus kehrt an das „…"-Werkzeug zurück, von dem
  // beide Wege ausgehen.
  const rueckfrageZuruecknehmen = (): void => {
    setRueckfrage(null);
    const werkzeug = werkzeugzeileRef.current?.querySelector<HTMLButtonElement>(
      '[data-testid="blatt-werkzeug-mehr"]',
    );
    werkzeug?.focus();
  };

  // ==============================================================================================
  // JOB 3426 (ENTWUERFE-VERWALTEN) — DER LÖSCHWEG DES EDITORS.
  // ==============================================================================================
  //
  // Es ist DERSELBE Weg wie im Arbeitsraum (`Capture.tsx:2311`): `DELETE /api/drafts/<id>`, danach
  // den Bestand für ungültig erklären. Kein neuer Endpunkt, keine zweite Zustandsquelle — die Liste
  // liest weiterhin allein `useDrafts()`.
  //
  // WAS PASSIERT, WENN DER GELÖSCHTE ENTWURF DER GERADE OFFENE IST: Die Adresse darf ihn nicht
  // weiter nennen — der Ladeweg (`resumeDraftId`) holte sonst beim nächsten Aufbau einen Stand, den
  // es nicht mehr gibt, und landete in der Fehlermeldung „Der Entwurf konnte nicht geladen werden".
  // Der TEXT auf dem Blatt bleibt dabei stehen: ihn wegzuräumen wäre ein zweiter, ungefragter
  // Verlust — gefragt wurde nach dem gespeicherten Stand, nicht nach der Arbeit auf dem Blatt.
  //
  // UND ER GILT AB DA ALS UNGESICHERT: `savedStateRef` ist der Bezugspunkt für „ungespeicherte
  // Änderung" (`istSchmutzig`). Bliebe der gelöschte Stand darin stehen, hielte das Blatt seinen
  // Inhalt für gesichert — der Entlade- und der Routenwächter schwiegen, und beim Verlassen wäre er
  // wirklich weg. Der Bezugspunkt ist deshalb das leere Blatt: es gibt keinen gesicherten Stand mehr.
  //
  // ==============================================================================================
  // JOB 3426 R2 (bens Korrekturpflicht 1) — DER GELÖSCHTE ENTWURF KANN GERADE NOCH IM LADEN SEIN.
  // ==============================================================================================
  // bens Gegenprobe: Ladeantwort zurückhalten → denselben Entwurf bestätigt löschen → Ladeantwort
  // freigeben. Danach führte das Blatt den gelöschten Entwurf wieder als offen. ZWEI verschiedene
  // Löcher steckten darin, und beide werden hier einzeln gestopft:
  //
  //   1. DIE BEDINGUNG LAS DEN FALSCHEN ZUSTAND. `activeDraftId` ist erst gesetzt, wenn die
  //      Ladeantwort DA war — mitten im Laden ist sie `null`, und die Aufräumung darunter wurde
  //      übersprungen: die Adresse nannte den gelöschten Entwurf weiter. Gefragt wird deshalb auch
  //      die ADRESSE (`resumeDraftId`): sie trägt die Kennung vom ersten Augenblick an.
  //   2. DIE ANTWORT WAR SCHON UNTERWEGS. Das Zurücksetzen der Adresse räumt den Ladeeffekt erst
  //      beim nächsten Bildaufbau ab; bis dahin kann das `.then` eintreffen und Titel, Kennung und
  //      `savedStateRef` setzen. Der laufende Ladevorgang wird deshalb HIER, synchron, für
  //      verworfen erklärt — bevor irgendeine Mikroaufgabe dazwischenkommt.
  //
  // Jedes der beiden ist für sich messbar (Fall K und Fall L in
  // `tests/entwuerfe-verwalten/blatt-entwuerfe-verwalten.test.tsx`): ohne 1 bleibt `?draft=` stehen,
  // ohne 2 kommt der gelöschte Titel zurück aufs Blatt.
  const entwurfLoeschen = useMutation({
    mutationFn: (id: string) => endpoints.drafts.remove(id),
    onSuccess: (_leer, id) => {
      const lauf = laufendesLadenRef.current;
      if (lauf?.id === id) {
        lauf.verworfen = true;
      }
      setLoeschFrageId(null);
      void qc.invalidateQueries({ queryKey: ["drafts"] });
      push("success", t("capture.draftDiscarded"));
      if (activeDraftId !== id && resumeDraftId !== id) {
        return;
      }
      setActiveDraftId(null);
      setGesicherterEntwurf(null);
      loadedUpdatedAtRef.current = null;
      setStaleConflict(false);
      savedStateRef.current = {
        title: "",
        bodyHtml: "",
        confidentiality: "intern",
        kategorie: "",
        wissensart: undefined,
      };
      if (resumeDraftId === id) {
        setSearchParams({}, { replace: true });
      }
    },
    onError: (e) => {
      // §4b.5: Der Eintrag bleibt stehen — gelöscht ist nur, was der Server bestätigt hat. Die
      // Rückfrage geht zu, damit die Zeile wieder bedienbar ist; die Störung steht im Hinweis.
      setLoeschFrageId(null);
      push("error", erfassenFehlersatz(e, t, t("state.error")));
    },
  });

  // ==============================================================================================
  // JOB 3266 (D1) — DIE EINE HANDBEWEGUNG, DIE DIE ENTWURFSLISTE AUFKLAPPT.
  // ==============================================================================================
  // Drei Auslöser führen zu DERSELBEN Fläche: das benannte Werkzeug „Meine Entwürfe" der
  // Werkzeugzeile, der Weg in der Bestätigungszeile nach dem Sichern (JOB 3106) und die Adresse
  // `?entwuerfe=1`, mit der die Startseite hierher führt. Sie stehen deshalb nicht dreimal
  // nebeneinander: eine zweite Auffassung davon, was „Entwürfe zeigen" heisst, wäre genau die
  // Drift, an der die Fläche später auseinanderliefe.
  //
  // SIE ÖFFNET NUR — sie lädt nichts, sie setzt keine Kennung, sie fasst den Blattinhalt nicht an.
  // Das Öffnen eines Entwurfs bleibt `entwurfOeffnen` oben, der eine Weg über die Adresse.
  const entwuerfeAufklappen = useCallback((): void => {
    setOffenesMenue("mehr");
    setMehrFlaeche("entwuerfe");
  }, []);

  // ==============================================================================================
  // JOB 3266 (D1) — VON DER STARTSEITE HIERHER, MIT OFFENER LISTE.
  // ==============================================================================================
  // PEDIS BEFUND (Vorführung 07.09.): Der gespeicherte Entwurf war beim späteren Besuch nicht zu
  // finden. Die Startseite trägt seit diesem Auftrag den benannten Zugang „Meine Entwürfe"; er
  // führt auf `/erfassen?entwuerfe=1`, und dieses Zeichen ist der Öffnungsbefehl für die Liste.
  //
  // WARUM EIN ADRESSZEICHEN UND KEINE ZWEITE LISTE AUF START: Die Titel, ihr Pool, der
  // Eigentumsfilter des Servers und der Weg ins Blatt liegen HIER. Eine zweite Liste auf der
  // Startseite wäre ein zweiter Abruf, ein zweiter Leerzustand und ein zweiter Öffnungsweg —
  // dreimal dieselbe Zusage, die auseinanderlaufen kann.
  //
  // EINMAL, NICHT BEI JEDEM BILDAUFBAU: Der Merker hält fest, dass dieser Aufbau den Befehl schon
  // ausgeführt hat. Ohne ihn klappte die Liste bei jedem Zustandswechsel wieder auf und der Mensch
  // könnte sie nicht schliessen. Die Adresse selbst bleibt stehen: sie beschreibt, womit diese
  // Seite geöffnet wurde, und ein „Zurück" darauf tut wieder dasselbe.
  const entwuerfeBefehlRef = useRef(false);
  const entwuerfeBefehl = searchParams.get("entwuerfe") === "1";
  useEffect(() => {
    if (!entwuerfeBefehl || entwuerfeBefehlRef.current) {
      return;
    }
    entwuerfeBefehlRef.current = true;
    entwuerfeAufklappen();
  }, [entwuerfeBefehl, entwuerfeAufklappen]);

  // Was das Titel-Menü zu bieten hat: die vier Starter nur am wirklich leeren Blatt (so misst es
  // `h3-funktionsinventar.test.ts`: genau vier Einträge), den Vorschlag, sobald es einen gibt.
  const starterZeigen = !title && !hasBody;
  const titelMenueHatEtwas = starterZeigen || titelVorschlag !== null;

  // JOB 3341 (UX-18-R1): `useCallback` — nicht aus Sparsamkeit, sondern weil der Deep-Link-Effekt
  // unten diesen EINEN Öffnungsweg als Abhängigkeit führt. Eine bei jedem Bildaufbau neu gebaute
  // Funktion machte den Effekt bei jedem Zustandswechsel wieder fällig. Ein zweiter Öffnungspfad
  // wäre die Alternative gewesen — und genau die zweite Auffassung davon, was „Arbeitsraum öffnen"
  // heisst, die dieses Bauteil nicht bekommen soll.
  const arbeitsraumOeffnen = useCallback((modus: ArbeitsraumModus): void => {
    setOffenesMenue(null);
    setArbeitsraumThema(null);
    setAnsicht(modus);
  }, []);

  // AUFNAHME 20260922 · WISSEN-INTERVIEW (R-0091): die Vorschau fand nichts — das Blatt bietet an,
  // das Wissen gleich im Gespräch abzuholen. Thema ist der Titel, sonst der Text des Blattes; der
  // Arbeitsraum begrenzt es. Derselbe eine Öffnungsweg, danach steht das Thema fest.
  const lueckenInterviewOeffnen = (): void => {
    arbeitsraumOeffnen("interview");
    setArbeitsraumThema(title.trim() || liveText.trim() || null);
  };

  // ==============================================================================================
  // Aufnahme `gesamt-erfassung-einstieg` (Bens Befund BEN-1, N-0068) — DAS FORMULAR ÜBERNIMMT DEN
  // STAND DES BLATTES ODER SAGT, DASS ES DAS NICHT TUT.
  // ==============================================================================================
  //
  // Der Arbeitsraum liest den Entwurf aus `?draft=` beim SERVER (`Capture.tsx`, Ladeeffekt des
  // Expertenwegs). Ungesicherte Änderungen auf dem Blatt kennt er nicht: Ben hat gemessen, dass
  // nach „Datei → Formular" wortlos der ältere Titel bzw. ein leeres Formular erschien.
  //
  // Jetzt, wenn das Blatt vom gesicherten Stand abweicht (`istSchmutzig`, dasselbe Prädikat wie die
  // Verlassen-Wache):
  //   · lässt es sich sichern → Rückfrage „sichern und im Formular weiter?"; Ja sichert über den
  //     EINEN Speicherweg (`requestSave`) und öffnet das Formular erst nach der Serverbestätigung;
  //     Nein lässt alles, wie es ist (man bleibt auf dem Blatt).
  //   · lässt es sich gerade nicht sichern → Rückfrage, die den Wechsel zum gesicherten Stand
  //     ausdrücklich nennt. Das Blatt bleibt dabei montiert und unverändert (`arbeitsraumSchliessen`).
  // Ist das Blatt nicht verändert, zeigt das Formular ohnehin denselben Stand — keine Rückfrage.
  //
  // BEN-4 (Lauf 3): EIN OFFENER KI-VORSCHLAG IST KEIN NACHTRAG. Das Formular kennt ihn nicht, und
  // Sichern beseitigt ihn nicht (er ist nicht Teil des Entwurfs). Früher galt er als „ungesichert",
  // also fragte das Blatt, sicherte ohne neue Eingabe, fand ihn danach noch offen und fragte erneut —
  // ohne Ende, und das Formular öffnete nie. Jetzt steht GENAU EINE erklärende Meldung: erst
  // übernehmen oder verwerfen. Es wird nichts gesichert, nichts gewechselt; Vorschlag und Blatt
  // bleiben, wie sie sind.
  const vorschlagZuerstKlaeren = (): void => {
    setOffenesMenue(null);
    window.alert(t("einstieg.formular.vorschlagOffen"));
  };
  const formularOeffnen = (): void => {
    if (!istSchmutzig) {
      arbeitsraumOeffnen("formular");
      return;
    }
    if (hasPendingProposal) {
      vorschlagZuerstKlaeren();
      return;
    }
    setOffenesMenue(null);
    if (canSave) {
      if (window.confirm(t("einstieg.formular.sichernFrage"))) {
        nachSichernOeffnenRef.current = "formular";
        requestSave();
      }
      return;
    }
    if (window.confirm(t("einstieg.formular.ohneSichernFrage"))) {
      arbeitsraumOeffnen("formular");
    }
  };

  // Runde 3 (Bens Befund BEN-1, Rest): DIE ENTSCHEIDUNG NACH DEM VORGESCHALTETEN SICHERN.
  //
  // Erst wenn die Speicherung wirklich zu Ende ist (`save.isPending` false) und mit dem Blatt, wie
  // es JETZT ist: `savedStateRef` trägt seit `onSuccess` den abgesendeten Stand, `istSchmutzig`
  // sagt also genau, ob während der Anfrage weitergeschrieben wurde.
  //   · nichts nachgetragen → das Formular öffnet und lädt genau diesen gesicherten Stand;
  //   · nachgetragen → das Formular kennt den Nachtrag nicht. Statt wortlos zu wechseln, fragt das
  //     Blatt erneut und nennt den Grund; Ja sichert auch den Nachtrag und führt über denselben Weg
  //     hierher zurück, Nein lässt alles auf dem Blatt.
  // BEN-4: gemessen wird der Nachtrag am INHALT (`inhaltWeichtAb`), nicht an `istSchmutzig` — ein
  // offener KI-Vorschlag ist kein Nachtrag und durch erneutes Sichern nicht zu beheben. Ist einer
  // offen (etwa weil eine schon laufende Strukturierung während des Sicherns eintraf), steht
  // dieselbe eine Meldung wie in `formularOeffnen`, und es bleibt beim Blatt.
  // biome-ignore lint/correctness/useExhaustiveDependencies: entschieden wird genau einmal je Wunsch, mit dem Stand dieses Bildaufbaus
  useEffect(() => {
    if (!formularNachSichern || save.isPending) {
      return;
    }
    const modus = formularNachSichern;
    setFormularNachSichern(null);
    if (hasPendingProposal) {
      vorschlagZuerstKlaeren();
      return;
    }
    if (!inhaltWeichtAb) {
      arbeitsraumOeffnen(modus);
      return;
    }
    if (canSave) {
      if (window.confirm(t("einstieg.formular.nachtragFrage"))) {
        nachSichernOeffnenRef.current = modus;
        requestSave();
      }
      return;
    }
    if (window.confirm(t("einstieg.formular.ohneSichernFrage"))) {
      arbeitsraumOeffnen(modus);
    }
  }, [formularNachSichern, save.isPending]);

  // JOB 3282 (EDITOR-R26): der Rückweg zum Schreibfeld, wenn der Arbeitsraum abgebrochen wurde.
  // Er fasst den Blattinhalt NICHT an: Titel, Rumpf und Entwurfskennung leben in diesem Bauteil,
  // das während der Arbeitsraum-Ansicht montiert bleibt. Zurückzukommen heisst deshalb wirklich
  // „unverändert weiterschreiben" und nicht „neu laden".
  const arbeitsraumSchliessen = (): void => {
    setOffenesMenue(null);
    setAnsicht("blatt");
  };

  // ==============================================================================================
  // JOB 3341 (UX-18-R1) — DER EINE SCHRITT VON DER IMPORT-KACHEL IN DIE DATEIAUSWAHL.
  // ==============================================================================================
  //
  // Die Adresse `/erfassen?weg=datei` nennt einen Weg des Menüs „Datei ▾"; welche Werte gelten und
  // wie ein unbekannter behandelt wird, steht an EINER Stelle (`./wege.ts`) und nicht hier.
  // Geöffnet wird über `arbeitsraumOeffnen` — dasselbe, das der Menüeintrag ruft. Ein zweiter
  // Öffnungsweg hiesse: zwei Auffassungen davon, was danach gilt (offenes Menü, Ansicht, Rückweg).
  //
  // GENAU EINMAL, und danach ist der Parameter WEG. Beides ist nötig, und zwar für zwei
  // verschiedene Dinge:
  //   · Der Merker sorgt dafür, dass kein späterer Zustandswechsel den Arbeitsraum erneut aufreisst.
  //   · Das Entfernen aus der Adresse sorgt dafür, dass „Abbrechen" (`arbeitsraumSchliessen`, der
  //     Rückweg aus JOB 3282) wirklich das Blatt zeigt — stünde `?weg=datei` noch da, wäre der
  //     Abbruch nur ein Bildaufbau lang sichtbar. Und es hält den Browser-Rückweg sauber: mit
  //     `replace` wird der Eintrag `/erfassen?weg=datei` durch `/erfassen` ERSETZT, ein „Zurück"
  //     führt also weiterhin auf `/import` und nicht auf eine Zwischenadresse.
  //
  // NUR DIESER EINE PARAMETER FÄLLT. Die anderen Wege dieser Fläche schreiben `setSearchParams({})`
  // — das ist dort richtig, weil sie die Adresse wirklich leeren wollen. Hier wäre es falsch:
  // `?draft=…` (der fortgesetzte Entwurf), `?entwuerfe=1` und `?demo=…` gehören nicht diesem
  // Auftrag, und ein Deep-Link darf sie nicht mitnehmen.
  // ==============================================================================================
  // RUNDE 2 (Codex fc454b48) — UND ER WARTET, WENN DIE ADRESSE ZUGLEICH EINEN ENTWURF NENNT.
  // ==============================================================================================
  //
  // DER BEFUND: `/erfassen?draft=<nicht ladbar>&weg=datei` riss den Arbeitsraum SOFORT auf. Dessen
  // früher return (`:2132`) liefert eine eigene Fläche und kommt an `BlattLage` (`:2633`) gar nicht
  // mehr vorbei — der Ladefehler des Entwurfs setzt aber nur `setErr` (`:753`). Ergebnis: der
  // Mensch stand im Dateiimport, und dass sein fortgesetzter Entwurf gar nicht geladen wurde, sagte
  // ihm niemand. Genau das verbietet §9 des Auftrags: „der Arbeitsraum überdeckt sie nicht".
  //
  // DIE ANTWORT IST WARTEN, NICHT ZWEITMELDEN. Die Meldung ein zweites Mal in den Arbeitsraum zu
  // hängen wäre eine zweite Fläche für dieselbe Lage — und der Wiederholknopf stünde dann neben
  // einem Dateiimport, mit dem er nichts zu tun hat. Der Weg ist stattdessen AUFGESCHOBEN, solange
  // die Adresse eine offene Frage über ihren Entwurf hat:
  //   · Solange geladen wird, ist noch nichts entschieden — der Arbeitsraum wartet.
  //   · Ist das Laden gescheitert, bleibt das Blatt das Blatt: es zeigt die Ladefehlermeldung und
  //     ihren Wiederholweg (`blatt-lage`, `blatt-erneut`). Der Befehl bleibt dabei in der Adresse
  //     STEHEN, er ist ja nicht ausgeführt — gelingt „Erneut versuchen" (`:1234`, `reloadNonce`),
  //     fällt die Bedingung, und der eine Schritt geht doch noch zu Ende. Ein Wegwerfen des Wunsches
  //     wäre die bequemere, aber ärmere Antwort.
  //   · Ist der Entwurf da, öffnet der Arbeitsraum ÜBER dem geladenen Blatt — „Abbrechen" gibt
  //     danach ein Blatt mit Inhalt zurück und nicht ein leeres.
  //
  // OHNE `?draft=` ändert sich nichts: `resumeDraftId` ist dann `null`, die Bedingung ist wahr, und
  // der Weg läuft wie bisher beim ersten Bildaufbau. Das ist der Fall der Import-Kachel (E1–E5).
  //
  // ==============================================================================================
  // RUNDE 3 (Codex 63d4453e) — GEFRAGT WIRD NACH DEM ERGEBNIS, NICHT NACH ZWEI LAUFMERKERN.
  // ==============================================================================================
  //
  // DER BEFUND: Runde 2 setzte die Bedingung aus `loadingDraft || err !== null` zusammen. Beide
  // Merker beschreiben den LAUF, nicht seinen Ausgang, und zwischen ihnen klafft genau ein Render:
  // „Erneut versuchen" (`:1234`) löscht `err` und erhöht `reloadNonce`; im Render unmittelbar
  // danach ist `err` schon null, `loadingDraft` aber noch false — der Ladeeffekt (`:669`) setzt es
  // erst im Effektlauf DIESES Renders, und der Weg-Effekt hier las aus demselben Render bereits
  // „geklärt". Er riss den Arbeitsraum auf, während der zweite Abruf noch lief; scheiterte auch
  // dieser, verschwand die Meldung wieder darunter. Gemessen in `einschritt-mounted.test.tsx` Z11:
  // `AssertionError: der Arbeitsraum ist aufgegangen, während der zweite Abruf noch läuft`.
  //
  // DIE ANTWORT IST EIN ERGEBNIS STATT ZWEIER FLAGGEN. Gefragt wird jetzt genau das, worauf der Weg
  // wirklich wartet: LIEGT DER ENTWURF, DEN DIE ADRESSE NENNT, WIRKLICH IM BLATT? Das sagt
  // `activeDraftId` — der Ladeweg setzt ihn bei Erfolg auf die geladene Kennung (`:708`) und bei
  // Misserfolg auf `null` (`:752`). Diese Aussage kennt kein Zwischenfenster: solange der Abruf
  // läuft, ist sie unverändert falsch, und sie wird erst wahr, wenn der Entwurf da ist. Ein
  // zusätzliches `setLoadingDraft(true)` im Wiederholweg wäre die andere mögliche Antwort gewesen —
  // aber es schriebe den Ladezustand an einer ZWEITEN Stelle und sicherte dieselbe Lücke doppelt;
  // keine der beiden Hälften liesse sich dann noch einzeln messen (dieselbe Erwägung wie `:658`).
  //
  // WARUM DAS DEN SPEICHERWEG NICHT BREMST: schreibt `save.onSuccess` die frisch gesicherte Kennung
  // in die Adresse (`:869`), ist `activeDraftId` bereits dieselbe — die Bedingung ist sofort wahr,
  // und der Ladeeffekt läuft dort ohnehin nicht (`speicherAdresseRef`, `:662`).
  const wegBefehlRef = useRef(false);
  const wegFokusOffenRef = useRef(false);
  const wegBefehl = blattWegAusAdresse(searchParams.get(BLATT_WEG_PARAMETER));
  const entwurfGeklaert = resumeDraftId === null || activeDraftId === resumeDraftId;
  useEffect(() => {
    if (wegBefehl === null || wegBefehlRef.current || !entwurfGeklaert) {
      return;
    }
    wegBefehlRef.current = true;
    wegFokusOffenRef.current = true;
    arbeitsraumOeffnen(wegBefehl as ArbeitsraumModus);
    const ohneWeg = new URLSearchParams(searchParams);
    ohneWeg.delete(BLATT_WEG_PARAMETER);
    setSearchParams(ohneWeg, { replace: true });
  }, [wegBefehl, entwurfGeklaert, arbeitsraumOeffnen, searchParams, setSearchParams]);

  // Der Fokus geht MIT. Ein Weg, der über die Adresse eine neue Fläche aufmacht, lässt den Fokus
  // sonst auf `body` zurück — wer mit Tab und Enter hergekommen ist, müsste die halbe Seite noch
  // einmal durchtabben (dieselbe Klasse wie JOB 3282 D: „Escape … stellt den Fokus nicht zurück").
  // Gesetzt wird er auf die Arbeitsraum-FLÄCHE selbst (`tabIndex={-1}`, also nicht im Tab-Lauf):
  // welcher Bedienknopf darin der erste ist, entscheidet der Arbeitsraum und nicht das Blatt — und
  // ein Griff auf ein Dateifeld verböte sich ohnehin, er öffnete ein Betriebssystemfenster, das
  // niemand bestellt hat. Nur nach dem Deep-Link, nicht nach dem Menüklick: dort steht der Fokus
  // schon in der Nähe, und ihn zu versetzen wäre ein Griff, den der Mensch nicht gemacht hat.
  //
  // ==============================================================================================
  // JOB 3378 (UX-18-M1) — UND DER ANGEKÜNDIGTE NÄCHSTE SCHRITT KOMMT MIT INS BILD.
  // ==============================================================================================
  //
  // DER BEFUND, im echten Chromium bei 390×720 gemessen (JOB 3299 R3, in JOB 3378 R1 nachgemessen):
  // nach dem MAUSKLICK auf die Word-Kachel von `/import` lag „Datei auswählen" vollständig oberhalb
  // des Fensters — DE `top=-93,875 / bottom=-61,125`, EN `top=-129,0625 / bottom=-96,3125`. Der
  // Mensch stand auf einer Seite, deren angekündigten nächsten Schritt er nicht sah. (Der deutsche
  // Wert schwankt um 35 px — je nachdem, wie weit die Plattform vor dem Klick zur Kachel scrollen
  // musste, wurde auch `-128,875` gemessen. „Vollständig oberhalb" gilt in beiden Fällen.)
  //
  // DIE URSACHE IST GEMESSEN, NICHT VERMUTET. Das Fenster scrollt in dieser Anwendung gar nicht
  // (`window.scrollY` durchgehend 0); der scrollende Knoten ist `<main>`, und er ÜBERLEBT den
  // Seitenwechsel. Auf `/import` steht die Word-Kachel bei 390 px unter dem Falz (`top=1765`), ein
  // echter Mausklick muss also erst dorthin scrollen — und auf `/erfassen` steht `main.scrollTop`
  // unverändert bei 1073 (DE) bzw. 1064 (EN). Der Tastaturweg fiel deshalb nicht auf: sein
  // Weitertabben scrollt den Knopf durch echte Bedienung selbst ins Bild.
  //
  // WARUM `flaeche.focus()` DAS NICHT SCHON ERLEDIGT — auch das ist gemessen: der Aufruf löst
  // KEINEN Bildlauf aus (Bildlaufstand und Knopflage sind davor und danach identisch), und das ist
  // richtig so. Die Fläche ist 2100 px hoch und überspannt den 664 px hohen Scrollbereich
  // vollständig; für sie ist nichts hineinzuscrollen. Aus demselben Grund reicht auch ein Bildlauf
  // AUF die Fläche nicht: der Auswahlknopf liegt 746 px (DE) bzw. 707 px (EN) unter ihrer
  // Oberkante, also selbst dann noch ausserhalb, wenn ihre Oberkante am oberen Rand stünde.
  //
  // DESHALB WIRD DAS ZIEL DES WEGES GESCROLLT, und nicht die Fläche. WELCHES Element das ist, sagt
  // wieder der Arbeitsraum und nicht das Blatt — genau wie beim Fokus zwei Absätze höher: das Ziel
  // meldet sich selbst mit `data-wegziel="<modus>"` (heute genau eine Stelle: der Knopf „Datei
  // auswählen" in `components/CaptureFileImport.tsx`). Das Blatt kennt nur die Regel „nach dem
  // Deep-Link steht das Ziel im Bild"; es kennt kein `capture-file-pick`.
  //
  // GESCROLLT WIRD NUR, WENN DIE ZUSAGE VERLETZT IST, und die Bedingung ist die Zusage selbst
  // (`top >= 0` und `bottom <= innerHeight`) — kein Näherungsmass. Steht der Knopf schon im Bild,
  // geschieht nichts; das ist am Desktop der Regelfall.
  //
  // DIESELBE ZURÜCKHALTUNG WIE BEIM FOKUS, und sie steht in derselben Bedingung: `wegFokusOffenRef`
  // ist nur nach dem Deep-Link gesetzt. Nach dem Menüklick springt nichts — dort hat der Mensch
  // seinen Bildlauf selbst eingestellt. Ein `scrollIntoView` im Knopf selbst wäre die naheliegende,
  // ärmere Antwort gewesen: es spränge auch beim Menüweg und beim Wiederaufnehmen eines Entwurfs.
  //
  // DAS ZIEL IST IN DIESEM BILDAUFBAU NOCH NICHT DA, und das ist gemessen und nicht vermutet: der
  // Arbeitsraum startet auf `freitext` (`pages/Capture.tsx:555`, ausdrücklich begründet) und
  // übernimmt den gewünschten Modus erst in einem EIGENEN Effekt. In dem Bildaufbau, in dem das
  // Blatt hier seinen Fokus setzt, gibt es den Knopf „Datei auswählen" also noch gar nicht — die
  // erste Fassung dieses Griffes scrollte deshalb ins Leere (`main.scrollTop` blieb bei 1073).
  //
  // GEWARTET WIRD AUF DAS ZIEL, NICHT AUF EINE ZAHL VON BILDAUFBAUTEN. Die Wache fragt genau das,
  // worauf es ankommt — ist das Ziel da? — und endet an zwei ehrlichen Stellen: beim ersten
  // Treffer, und wenn diese Ansicht geht (Aufräumen des Effekts).
  //
  // EINE FRIST STAND HIER SCHON EINMAL, ein `requestAnimationFrame`, das die Wache „spätestens mit
  // dem nächsten Bildaufbau" beenden sollte — und sie ist gemessen gescheitert: in Gegenprobe G3
  // dieses Auftrags gewann sie auf dem MENÜweg das Rennen gegen den Arbeitsraum. Der Bildlauf fiel
  // dort still aus, und der Wächterfall N konnte einen erzwungenen Bildlauf gar nicht mehr sehen.
  // Eine geratene Frist gegen einen Bildaufbau ist kein Bauteil, sondern ein Zufall.
  //
  // WAS DAFÜR IN KAUF GENOMMEN WIRD, ausdrücklich: „interview" und „formular" zeichnen heute kein
  // Wegziel aus; wird einer von ihnen über die Adresse geöffnet, beobachtet die Wache seine Fläche,
  // bis die Ansicht wechselt. Das kostet je Mutationsbündel eine `querySelector`-Abfrage und keinen
  // Bildlauf. Der umgekehrte Fehler — ein Ziel, das nach Fristende erscheint und den Menschen ohne
  // seinen nächsten Schritt stehen lässt — wäre der teurere.
  //
  // DIE EXISTENZPRÜFUNGEN SIND KEIN ZUGESTÄNDNIS AN DEN PRÜFSTAND: jsdom bringt `scrollIntoView`
  // nicht mit (`Ask.tsx:860`, `MehrAbschnitte.tsx:518` sichern sich aus demselben Grund so ab), und
  // die gemounteten Wege dieser Fläche laufen dort.
  useEffect(() => {
    if (!wegFokusOffenRef.current || ansicht === "blatt") {
      return;
    }
    const flaeche = arbeitsraumRef.current;
    if (flaeche === null) {
      return;
    }
    wegFokusOffenRef.current = false;
    flaeche.focus();

    const insBild = (): boolean => {
      const ziel = flaeche.querySelector(`[${BLATT_WEGZIEL}="${ansicht}"]`);
      if (ziel === null || typeof ziel.scrollIntoView !== "function") {
        return false;
      }
      // GEFRAGT WIRD DIE ZUSAGE SELBST, nicht ein Näherungswert: steht der Knopf schon ganz im
      // Fenster, geschieht NICHTS. Am Desktop ist das der Regelfall, und ein Sprung wäre dort ein
      // Griff, den niemand gemacht hat.
      const kasten = ziel.getBoundingClientRect();
      if (kasten.top >= 0 && kasten.bottom <= window.innerHeight) {
        return true;
      }
      // UND SONST MIT LUFT: `center` statt `nearest`. Gemessen in Gegenprobe G2 dieses Auftrags —
      // wenn `nearest` den Knopf an die UNTERKANTE legt, schiebt ihn das Nachwachsen des
      // Arbeitsraums (Schriften, die Kachelliste darunter) wieder hinaus: er stand danach bei
      // `bottom=764,875` gegen `innerHeight=720`. Aus der Mitte heraus trägt die Zusage auch das.
      ziel.scrollIntoView({ block: "center" });
      return true;
    };
    if (insBild() || typeof MutationObserver !== "function") {
      return;
    }
    const wache = new MutationObserver(() => {
      if (insBild()) {
        wache.disconnect();
      }
    });
    wache.observe(flaeche, { childList: true, subtree: true });
    return () => wache.disconnect();
  }, [ansicht]);

  // ---- Werkzeugzeile ---------------------------------------------------------------------------

  const werkzeugzeile = (
    <div
      ref={werkzeugzeileRef}
      data-testid="blatt-werkzeugzeile"
      // `flex-wrap`, KEIN zweiter Abstand: Die Zeile trägt bei 1280 px alle Werkzeuge nebeneinander
      // (so misst sie `tests/design/zielbild-h3-erfassen.test.ts` V17 gegen das Mockup, gap 22 px in
      // beide Richtungen). Bei 390 px ist die Summe ihrer Werkzeuge breiter als das Fenster; ohne
      // Umbruch schöben sie waagerecht über den Rand hinaus — genau der Überlauf, den
      // `tests-smoke/demo-ux-v1-capture-frontdoor.spec.ts` (Fall 5) bei 390×844 und 768×1024 misst.
      // Ein Pages-Werkzeugkasten bricht um, er schiebt nicht.
      className="flex flex-wrap items-center gap-[22px] px-1"
      // Ein Klick in die Zeile schließt kein Menü — das erledigt der Hörer in `Menue`.
    >
      {/* ============================================================================================
          JOB 3062 · NACHZUG 1 — DIESELBEN HILFETEXTE AUCH IN DER SEITENHILFE DER HÜLLE.
          ============================================================================================
          JOB 3060 (H1) hat parallel zu diesem Auftrag den `HelpTip` umgebaut: er rendert nichts mehr,
          sondern meldet Titel und Text bei `shell/SeitenhilfeContext` an, und das Zahnrad-Menü zeigt
          sie unter „Seitenhilfe" für die aktuelle Seite. Sein Inventar (`tests/design/h1-funktions-
          inventar.test.ts`, Zeile Z-helptips) nennt „Erfassen 33" ausdrücklich — und stand nach dem
          Umbau dieser Fläche auf /erfassen leer da, weil hier kein `HelpTip` mehr montiert ist.

          KEINE ZWEITE FLÄCHE UND KEIN ZWEITER TEXTBESTAND: gemeldet wird genau das Register
          `BLATT_HILFE_THEMEN` aus `./hilfe.ts`, dasselbe, das auch das „?"-Werkzeug rechts zeigt
          (Auftrag §5a: „Alle 33 Hilfe-Tipps … → „?"-Menü der Seite"). Eine Quelle, zwei Türen —
          die des Blattes und die der Hülle. `HelpTip` rendert `null`; im Sichtfeld ändert sich nichts,
          der Textmesser bleibt bei seinen 4 Zeichen. */}
      {BLATT_HILFE_THEMEN.map((thema) => (
        <HelpTip key={thema.id} title={t(thema.titleKey)} body={t(thema.bodyKey)} />
      ))}
      <button
        type="button"
        data-testid="blatt-werkzeug-diktieren"
        // JOB 3141 (CAP-P1): dieselbe eine Regel. Diktiertes reist über `setBodyHtml` in den Rumpf —
        // es wäre der eine Eingabeweg, der die fehlende Schreibfläche umginge.
        // Ohne Spracherkennung bleibt der Knopf bedienbar: sein Klick öffnet die Erklärung darunter.
        disabled={!blattNimmtAn}
        title={blattNimmtAn ? undefined : t("erfassen.laden.nichtBereit")}
        aria-expanded={diktatMoeglich ? undefined : diktatHinweisOffen}
        aria-controls={diktatMoeglich ? undefined : "blatt-diktat-na"}
        onClick={diktatUmschalten}
        className={`inline-flex items-center gap-1.5 text-[13px] ${
          !diktatMoeglich || !blattNimmtAn
            ? "text-muted-2 opacity-50"
            : diktatLaeuft
              ? "font-semibold text-text"
              : "text-muted-2 hover:text-text"
        }`}
      >
        <SymbolMikrofon />
        {t("erfassen.werkzeug.diktieren")}
      </button>
      {diktatLaeuft && diktatZwischen ? (
        <span
          data-testid="blatt-diktat-zwischen"
          aria-live="polite"
          className="max-w-[16rem] truncate text-[13px] italic text-muted-2"
        >
          {diktatZwischen}
        </span>
      ) : null}
      {!diktatMoeglich && diktatHinweisOffen ? (
        // `<output>` trägt die Rolle `status` von Haus aus — eine höfliche Live-Region ohne `role`.
        <output
          id="blatt-diktat-na"
          data-testid="blatt-diktat-na"
          className="basis-full rounded-btn bg-trust-warn-bg px-2.5 py-2 text-[12px] text-trust-warn-text"
        >
          {t("capture.diktatUnsupported")}
          {istIosGeraet(window) ? ` ${t("diktat.iosTastatur")}` : null}
        </output>
      ) : null}
      {/* R-0104: die Aufnahme mit Server-Transkription — nur, wo der Browser aufnehmen kann. */}
      {sprachaufnahme.moeglich ? (
        <button
          type="button"
          data-testid="blatt-werkzeug-aufnehmen"
          disabled={!blattNimmtAn || sprachaufnahme.verarbeitet}
          title={blattNimmtAn ? undefined : t("erfassen.laden.nichtBereit")}
          aria-pressed={sprachaufnahme.laeuft}
          aria-busy={sprachaufnahme.verarbeitet}
          onClick={() => {
            setOffenesMenue(null);
            sprachaufnahme.umschalten();
          }}
          className={`inline-flex items-center gap-1.5 text-[13px] ${
            !blattNimmtAn
              ? "text-muted-2 opacity-50"
              : sprachaufnahme.laeuft
                ? "font-semibold text-text"
                : "text-muted-2 hover:text-text"
          }`}
        >
          <SymbolMikrofon />
          {sprachaufnahme.verarbeitet
            ? t("sprachaufnahme.verarbeitet")
            : sprachaufnahme.laeuft
              ? t("sprachaufnahme.stop")
              : t("sprachaufnahme.start")}
        </button>
      ) : null}
      {sprachaufnahme.meldung ? (
        <output
          data-testid="blatt-aufnahme-meldung"
          className="basis-full rounded-btn bg-trust-warn-bg px-2.5 py-2 text-[12px] text-trust-warn-text"
        >
          {sprachaufnahme.meldung}
        </output>
      ) : null}

      <button
        type="button"
        data-testid="blatt-werkzeug-bild"
        // JOB 3141 (CAP-P1): dieselbe eine Regel. „Bild" löst den Einfügeknopf IM Editor aus
        // (`bildEinfuegen`); ohne montierten Editor fände der Griff ins Leere und der Knopf täte
        // wortlos nichts — eine Scheinfläche. Gesperrt sagt er, dass er gerade nicht kann.
        disabled={!blattNimmtAn}
        title={blattNimmtAn ? undefined : t("erfassen.laden.nichtBereit")}
        onClick={bildEinfuegen}
        className={`inline-flex items-center gap-1.5 text-[13px] ${
          blattNimmtAn ? "text-muted-2 hover:text-text" : "text-muted-2 opacity-50"
        }`}
      >
        <SymbolBild />
        {t("erfassen.werkzeug.bild")}
      </button>

      <Menue
        name="datei"
        offen={offenesMenue}
        setOffen={setOffenesMenue}
        wort={t("erfassen.werkzeug.datei")}
        symbol={<SymbolDatei />}
      >
        {/* Die drei Wege kommen aus `./wege.ts` und stehen hier nicht ein zweites Mal: ein neuer
            Erzählweg erscheint ohne Nacharbeit im Menü. */}
        {BLATT_WEGE.map((weg) => (
          <MenueEintrag
            key={weg}
            onClick={() =>
              weg === "formular" ? formularOeffnen() : arbeitsraumOeffnen(weg as ArbeitsraumModus)
            }
          >
            {t(blattWegLabelKey(weg))}
          </MenueEintrag>
        ))}
      </Menue>

      <Menue
        name="ki"
        offen={offenesMenue}
        setOffen={setOffenesMenue}
        wort={t("erfassen.werkzeug.ki")}
        symbol={<SymbolKi />}
        gesperrt={structure.isPending || assist.isPending}
      >
        <MenueEintrag
          gesperrt={!canStructure}
          onClick={() => {
            setOffenesMenue(null);
            structure.mutate();
          }}
        >
          {t("erfassen.ki.struktur")}
        </MenueEintrag>
        <MenueTrenner />
        {/* Drei statt fünf Aktionszeilen sparen am schmalen Gerät die gemessenen 72 px. */}
        <div className="grid grid-cols-2 sm:block">
          {ASSIST_ACTIONS.map((action) => (
            <MenueEintrag
              key={action}
              gesperrt={!canAssist}
              onClick={() => {
                setOffenesMenue(null);
                assist.mutate(action);
              }}
            >
              {t(assistActionLabelKey(action))}
            </MenueEintrag>
          ))}
        </div>
        <MenueTrenner />
        <MenueFlaeche>
          <AiAssistInstructions
            disabled={!canAssist}
            onRun={(instruction) => {
              setOffenesMenue(null);
              assist.mutate({ instruction });
            }}
          />
          {/* KI-WAHL-BETRIEBSABNAHME · N-0070: wer das ausführt — Strukturieren (`structure`) und
              alle Umformulier-Wege samt freier Anweisung und Vorlagen (`assist`). Sie steht beim
              Öffnen der Palette da, also vor jedem Ausführen, aber UNTER Eingabe und Knopf: jede
              Zeile darüber schob am 390-px-Telefon die freie Eingabe unter den Rand (gemessen,
              `ki-palette-390px-chromium.test.ts` B5a, 31,3 px). Begründung in `AiAusfuehrerZeile.tsx`. */}
          <AiAusfuehrerZeile tasks={KI_PALETTE_AUFGABEN} />
        </MenueFlaeche>
      </Menue>

      {/* Auch die rechte Hälfte bricht um, statt zu schieben — sie ist bei 390 px für sich allein
          schon breiter als das Fenster. */}
      <div className="ml-auto flex flex-wrap items-center gap-2.5">
        <Menue
          name="bereich"
          offen={offenesMenue}
          setOffen={setOffenesMenue}
          wort={kategorie || t("erfassen.werkzeug.bereich")}
          gerahmt
        >
          {kos.isLoading ? (
            <MenueEintrag gesperrt onClick={() => undefined}>
              {t("state.loading")}
            </MenueEintrag>
          ) : null}
          {bereiche.map((wert) => (
            <MenueEintrag
              key={wert}
              gewaehlt={wert === kategorie}
              onClick={() => {
                changeKategorie(wert);
                setOffenesMenue(null);
              }}
            >
              {wert}
            </MenueEintrag>
          ))}
          {kategorie ? (
            <>
              <MenueTrenner />
              <MenueEintrag
                onClick={() => {
                  changeKategorie("");
                  setOffenesMenue(null);
                }}
              >
                {t("erfassen.bereich.leeren")}
              </MenueEintrag>
            </>
          ) : null}
        </Menue>

        <div ref={vertraulichkeitRef} className="max-w-full">
          <Menue
            name="vertraulichkeit"
            offen={offenesMenue}
            setOffen={setOffenesMenue}
            wort={
              declaredConfidentiality
                ? t(`conf.level.${declaredConfidentiality}`)
                : t("erfassen.werkzeug.vertraulichkeit")
            }
            gerahmt
            markiert={vertraulichkeitHinweisSteht}
            // JOB 3114 (UX-05): Der Verweis steht nur, SOLANGE der Satz steht — sonst zeigte
            // `aria-describedby` auf eine `id`, die es im Dokument nicht gibt.
            beschriebenVon={
              vertraulichkeitHinweisSteht ? BLATT_VERTRAULICHKEIT_HINWEIS_ID : undefined
            }
            ungueltig={vertraulichkeitHinweisSteht}
          >
            {CONFIDENTIALITY_LEVELS.map((lvl) => (
              <MenueEintrag
                key={lvl}
                gewaehlt={lvl === declaredConfidentiality}
                onClick={() => {
                  setConfidentiality(lvl);
                  // Eine bewusste Auswahl IST eine Deklaration — ab hier gilt sie auch für den
                  // Egress. Und sie ist zugleich die Wahl selbst: seit JOB 3082 gibt es keine
                  // zweite Flagge daneben, die „gewählt" auch ohne Wert behaupten könnte.
                  setDeclaredConfidentiality(lvl);
                  setVertraulichkeitMarkiert(false);
                  setOffenesMenue(null);
                }}
              >
                {t(`conf.level.${lvl}`)}
              </MenueEintrag>
            ))}
          </Menue>
          {/* ======================================================================================
              JOB 3114 (UX-05, Befund N-0017) — DER SATZ AM FELD, NICHT NUR DIE FARBE.
              ======================================================================================
              Er steht UNTER dem Menü und damit in derselben Hülle, auf die `vertraulichkeitRef`
              zeigt: Die Fokuszeile in `requestSubmit` sucht dort das ERSTE `<button>` — das ist
              weiterhin der Menüknopf, denn der Satz ist ein `<span>` und steht dahinter.

              `role="alert"` und nicht bloß Text: Der Fokussprung allein kündigt nichts an; ohne
              Live-Region liest ein Screenreader den Satz erst, wenn jemand ihn zufällig ansteuert.
              Genau das hat Codex gemessen — „status/alert sind leer".

              `max-w` und Umbruch, damit die Werkzeugzeile bei 320 px umbricht statt zu schieben
              (dieselbe Regel wie `flex-wrap` an der Zeile selbst). */}
          {vertraulichkeitHinweisSteht ? (
            <span
              id={BLATT_VERTRAULICHKEIT_HINWEIS_ID}
              role="alert"
              data-testid="blatt-vertraulichkeit-hinweis"
              className="mt-1 block max-w-[260px] break-words text-[12px] leading-snug text-trust-crit-text"
            >
              {t("conf.requiredHint")}
            </span>
          ) : null}
        </div>

        {/* ==========================================================================================
            DAS „…"-MENÜ — ZWEI EBENEN WIE IN PAGES.
            ==========================================================================================
            Erste Ebene: die fünf Orte als Liste. Zweite Ebene: die gewählte FLÄCHE im selben Menü,
            mit einem Rückweg nach oben.

            WARUM NICHT FÜNF MENÜS NEBENEINANDER (der erste Bauversuch dieses Auftrags): Dann trüge
            die Werkzeugzeile fünf zusätzliche gerahmte Knöpfe — „Entwürfe · Anhänge · Status ·
            Beispiel · Klara" — und wäre genau das Gegenteil dessen, was Pedi verlangt hat. Ein
            Untermenü hat EINEN Zugang; was dahinter liegt, liegt DAHINTER. */}
        {/* ==========================================================================================
            JOB 3266 (D1) — DER DAUERHAFTE, BENANNTE ZUGANG ZU DEN EIGENEN ENTWÜRFEN.
            ==========================================================================================
            PEDI, Vorführung 07.09.: Er hatte ein Dokument importiert und als Entwurf gesichert —
            und fand es beim nächsten Besuch nicht wieder. Der Weg gab es (im „…"-Menü), aber er
            trug kein Wort: ein Symbolknopf, hinter dem sich fünf Flächen verbergen.

            DIESES WERKZEUG IST DAS WORT DAZU. Es steht IMMER da — nicht nur nach einer Sicherung
            wie die Bestätigungszeile unten (JOB 3106), die ihren Weg nur so lange nennt, wie
            gerade etwas gesichert wurde. Wer den Zugang braucht, hat in aller Regel NICHTS gerade
            gesichert; er kommt neu auf die Seite.

            ES ÖFFNET DIE VORHANDENE FLÄCHE, ES BAUT KEINE ZWEITE: derselbe Aufruf wie die
            Bestätigungszeile (`entwuerfeAufklappen`), dieselbe Liste im „…"-Menü daneben. Ein
            zweiter Ort für dieselben Titel wäre ein zweiter Zustand — und der wäre irgendwann der
            falsche. */}
        <button
          type="button"
          data-testid="blatt-werkzeug-entwuerfe"
          onClick={entwuerfeAufklappen}
          className="inline-flex items-center gap-1.5 text-[13px] text-muted-2 hover:text-text"
        >
          {t("fd.saved.toDrafts")}
        </button>

        <Menue
          name="mehr"
          offen={offenesMenue}
          setOffen={(name) => {
            setOffenesMenue(name);
            if (name === null) {
              setMehrFlaeche(null);
            }
          }}
          wort=""
          // JOB 3266 (D1): Der Knopf trägt nur ein Symbol — sein NAME steht deshalb hier, übersetzt
          // (DE „Mehr", EN „More"). Bis hierher meldete ein Screenreader eine namenlose
          // Schaltfläche, und Pedi las auf der Fläche nichts, was ihm sagte, was dahinter liegt.
          beschriftung={t("erfassen.werkzeug.mehr")}
          symbol={<SymbolMehr />}
          gerahmt
        >
          {mehrFlaeche === null ? (
            <>
              <MenueEintrag onClick={() => setMehrFlaeche("entwuerfe")}>
                {t("erfassen.mehr.entwuerfe")}
              </MenueEintrag>
              <MenueEintrag onClick={() => setMehrFlaeche("anhaenge")}>
                {t("erfassen.mehr.anhaenge")}
              </MenueEintrag>
              <MenueEintrag onClick={() => setMehrFlaeche("status")}>
                {t("erfassen.mehr.status")}
              </MenueEintrag>
              <MenueEintrag onClick={() => setMehrFlaeche("beispiel")}>
                {t("erfassen.mehr.beispiel")}
              </MenueEintrag>
              <MenueTrenner />
              <MenueEintrag onClick={() => setMehrFlaeche("klara")}>
                {/* N-0042: dieselbe Vorschau wie auf Start, derselbe Name (`texte/wordvorschau.ts`). */}
                {t("wordvorschau.menu")}
              </MenueEintrag>
              {/* Der Knopf „Eingabe verwerfen" der Vordertür. Er bleibt ein BEWUSSTER Schritt mit
                  Rückfrage — nur seine Prominenz auf der Fläche ist weg (Auftrag §5a: „Zurück"
                  wandert ins Menü). FR-MOB-03: die Rückfrage stellt das Blatt selbst
                  (`rueckfrageZeile`), nicht mehr das Betriebssystem. */}
              <MenueEintrag
                gesperrt={!istSchmutzig && !hasSavableContent}
                onClick={() => {
                  setOffenesMenue(null);
                  setRueckfrage({ art: "verwerfen" });
                }}
              >
                {t("fd.discardInput")}
              </MenueEintrag>
            </>
          ) : (
            <>
              <MenueEintrag onClick={() => setMehrFlaeche(null)}>
                {`\u2039 ${t("erfassen.mehr.zurueck")}`}
              </MenueEintrag>
              <MenueTrenner />
              {mehrFlaeche === "entwuerfe" ? (
                <MenueFlaeche>
                  {/* Auftrag §5: Das Banner „Vordertür-Entwurf geöffnet" stand als Kasten auf der
                      Fläche. Es verschwindet von dort, aber NICHT aus dem Produkt — es wird diese
                      eine Zeile unter „Entwürfe". Sie sagt dem Menschen, was die fette Zeile in
                      der Liste darunter bedeutet: er schreibt in einen bestehenden Entwurf, nicht
                      in ein neues Blatt. Ohne sie wäre die Hervorhebung eine Auszeichnung ohne
                      Auskunft. Sie steht nur, wenn wirklich ein Entwurf offen ist. */}
                  {activeDraftId ? (
                    <p
                      data-testid="blatt-entwurf-offen"
                      className="px-2 py-1 text-[12.5px] text-muted"
                    >
                      {t("fd.draftOpen")}
                    </p>
                  ) : null}
                  {/* JOB 3266 (D1): Die drei Lagen tragen je einen eigenen Anker und ihren eigenen
                      Satz — „lädt", „leer" und „gestört" sind drei verschiedene Auskünfte und
                      dürfen nicht als dieselbe stille Fläche enden. Ein Fehler zeigt zusätzlich
                      seinen Rückweg: ohne ihn wäre die Liste nach einem Netzabriss eine
                      Sackgasse. */}
                  {drafts.isLoading ? (
                    <p data-testid="blatt-entwuerfe-laedt" className="text-[12.5px] text-muted">
                      {t("state.loading")}
                    </p>
                  ) : null}
                  {drafts.isError ? (
                    <p data-testid="blatt-entwuerfe-fehler" className="text-[12.5px] text-muted">
                      {t("state.error")}
                      <button
                        type="button"
                        data-testid="blatt-entwuerfe-erneut"
                        onClick={() => {
                          void drafts.refetch();
                        }}
                        className="ml-2 font-semibold underline"
                      >
                        {t("erfassen.erneutVersuchen")}
                      </button>
                    </p>
                  ) : null}
                  {(drafts.data ?? []).length === 0 && !drafts.isLoading && !drafts.isError ? (
                    <p data-testid="blatt-entwuerfe-leer" className="text-[12.5px] text-muted">
                      {t("erfassen.entwuerfe.keine")}
                    </p>
                  ) : null}
                  {/* ==================================================================================
                      JOB 3426 (ENTWUERFE-VERWALTEN) — DIESELBE LISTE WIE IM ARBEITSRAUM.
                      ==================================================================================
                      Hier stand die ROHE Abbildung `(drafts.data ?? []).map(...)`: Titel, Datum, ein
                      Öffnen-Knopf — ohne Suche, ohne Sortierung, ohne Löschweg. Die fertige Bedienung
                      lag seit AUFTRAG-sortfilter in `CaptureDraftList` und hing nur am alten
                      Arbeitsraum (`Capture.tsx`). Sie wird jetzt hier gerufen, statt ein zweites Mal
                      geschrieben zu werden; die Anker `blatt-entwurf-eintrag*` und die
                      Titel-Lesbarkeit aus JOB 3266 R3 sind mit umgezogen und stehen dort unverändert.

                      DIE DREI LAGEN DARÜBER BLEIBEN HIER (JOB 3266, D1): „lädt", „leer" und „gestört"
                      sind Auskünfte über den ABRUF. Die Liste bekommt bei einem gescheiterten Abruf
                      gar keine Entwürfe zu sehen und könnte über ihn nichts sagen.

                      ÖFFNEN ist der vorhandene eine Weg `entwurfOeffnen` (über die Adresse), LÖSCHEN
                      der vorhandene Entwurfsweg `entwurfLoeschen` — beide oben, mit ihrer Begründung.

                      JOB 3256 (Zustandsmodell §9 „laden"): Während das Blatt lädt, nimmt es keinen
                      zweiten Entwurf an (`blattNimmtAn`). Die Zeilen sind dann gesperrt und sagen im
                      Titel, warum — statt es wortlos zu tun. */}
                  <CaptureDraftList
                    variant="blatt"
                    drafts={drafts.data ?? []}
                    titleFallback={fallbackTitle}
                    entriesDisabled={!blattNimmtAn}
                    entriesDisabledTitle={t("erfassen.laden.nichtBereit")}
                    editingId={activeDraftId}
                    highlightId={gesicherterEntwurf?.id ?? null}
                    confirmDiscardId={loeschFrageId}
                    onConfirmDiscard={setLoeschFrageId}
                    discardPending={entwurfLoeschen.isPending}
                    onDiscard={(id) => entwurfLoeschen.mutate(id)}
                    onResume={(d) => entwurfOeffnen(d.id)}
                    // Pool-Auftrag (297afc57): fremde Pool-Entwürfe tragen keinen Löschknopf.
                    nutzerKennung={user?.id}
                  />
                </MenueFlaeche>
              ) : null}
              {mehrFlaeche === "anhaenge" ? (
                <MenueFlaeche>
                  <AnhangListe bodyHtml={bodyHtml} />
                  {/* Das Hochladen und Verwalten von Anhängen lebt unverändert im Arbeitsraum
                      (Belegprüfung, Grenzen, Ankerbindung). Dieser Eintrag führt dorthin, statt
                      einen zweiten Uploadweg zu bauen. */}
                  <button
                    type="button"
                    onClick={formularOeffnen}
                    className="mt-1 block w-full rounded-[7px] px-2 py-1.5 text-left text-[13px] font-semibold text-text hover:bg-hairline-soft"
                  >
                    {t("erfassen.anhaenge.verwalten")}
                  </button>
                </MenueFlaeche>
              ) : null}
              {mehrFlaeche === "status" ? (
                <MenueFlaeche>
                  <dl className="space-y-2 text-[13px]">
                    <div>
                      <dt className="text-[12px] text-muted">{t("fd.titleOnSave")}</dt>
                      <dd className="mt-0.5 font-semibold text-text">{derivedTitle}</dd>
                    </div>
                    <div>
                      <dt className="text-[12px] text-muted">{t("fd.author")}</dt>
                      <dd className="mt-0.5 text-text">{authorName}</dd>
                    </div>
                    <div>
                      <dt className="text-[12px] text-muted">{t("fd.whatOnSave")}</dt>
                      <dd className="mt-0.5 leading-relaxed text-text">{t("fd.whatOnSaveBody")}</dd>
                    </div>
                    {/* JOB 3062 R6 (bens Befund 4 / Auftrag §5a): DIE QUELLENZEILE.
                        Der Struktur-Chip „Vermutete Quelle" aus dem Intake hatte laut Inventar hier
                        seinen Ort — und stand bis R5 nirgends. Die Ableitung ist DIESELBE Funktion
                        wie im Intake (`deriveIntakeSuggestion`, Kommentar dort: „die vermutete
                        Quelle ist die erfassende Person"), nicht eine zweite Regel neben ihr; auch
                        die Beschriftung ist der Intake-Schlüssel. */}
                    <div>
                      <dt className="text-[12px] text-muted">{t("intake.structure.source")}</dt>
                      <dd data-testid="blatt-status-quelle" className="mt-0.5 text-text">
                        {quellenVorschlag}
                      </dd>
                    </div>
                    {/* Dieselbe Auskunft wie auf dem Blatt, auch in der Statusübersicht. */}
                    {checkStatus === "pending" || checkStatus === "failed" ? (
                      <div>
                        <dt className="text-[12px] text-muted">
                          {t("erfassen.status.livePruefung")}
                        </dt>
                        <dd data-testid="blatt-status-livepruefung" className="mt-0.5 text-text">
                          {liveAusfallSatz}
                        </dd>
                      </div>
                    ) : null}
                    <div>
                      <dt className="text-[12px] text-muted">{t("chelp.savedNext.title")}</dt>
                      <dd className="mt-0.5 leading-relaxed text-text">{t("capture.savedBody")}</dd>
                    </div>
                  </dl>
                </MenueFlaeche>
              ) : null}
              {mehrFlaeche === "beispiel" ? (
                <MenueFlaeche>
                  {/* JOB 1118 · D-036 (A4) GILT HIER WEITER. „Im Bestand liegt noch kein passendes
                      Beispiel" ist eine TATSACHENAUSSAGE über den Bestand; sie setzt voraus, dass
                      der Bestand geladen ist. `pickExampleKo` liefert auch beim Laden `null` —
                      ohne diese Unterscheidung sähe ein wartender Mensch denselben Satz wie bei
                      einem wirklich leeren Bestand. Erst laden, dann behaupten; scheitert es,
                      steht der Fehler da und nicht die Leerbehauptung. */}
                  {kos.isPending ? (
                    <p className="text-[12.5px] text-muted">{t("state.loading")}</p>
                  ) : kos.isError ? (
                    <p className="text-[12.5px] text-muted">{t("state.error")}</p>
                  ) : beispiel ? (
                    <>
                      <p className="text-[13px] font-semibold text-text">{beispiel.title}</p>
                      <p className="mt-1 text-[12.5px] leading-relaxed text-muted">
                        {beispiel.statement}
                      </p>
                    </>
                  ) : (
                    <p className="text-[12.5px] text-muted">{t("erfassen.beispiel.keins")}</p>
                  )}
                </MenueFlaeche>
              ) : null}
              {mehrFlaeche === "klara" ? (
                <MenueFlaeche>
                  {/* Der Klara-Teaser hatte auf der Fläche einen eigenen Kasten
                      (`Capture.tsx:3592`). Sein Inhalt lebt hier weiter — dieselben Schlüssel,
                      kein zweiter Textbestand. */}
                  <p className="text-[13px] font-semibold text-text">
                    {t("klara.path.capture.title")}
                  </p>
                  <p className="mt-1 text-[12.5px] leading-relaxed text-muted">
                    {t("klara.path.capture.body")}
                  </p>
                  <p className="mt-2 text-[12.5px] leading-relaxed text-muted">
                    {t("klara.path.m365.body")}
                  </p>
                </MenueFlaeche>
              ) : null}
            </>
          )}
        </Menue>

        <Menue
          name="hilfe"
          offen={offenesMenue}
          setOffen={setOffenesMenue}
          wort={t("erfassen.werkzeug.hilfe")}
          symbol={<SymbolHilfe />}
          pruefname="blatt-werkzeug-hilfe"
        >
          <MenueFlaeche>
            {/* ======================================================================================
                §5 — DIE HILFE-TEXTE ALLER `HelpTip`s, AN EINEM ORT, NIE AUF DER FLÄCHE.
                ======================================================================================
                JOB 3062 R7 (bens Korrekturpflicht 1): Bis R6 stand hier NUR die Hilfekarte
                `lib/captureHelp.ts` — 23 Themen. Am Basisstand tragen aber acht `HelpTip`s ihre
                Schlüssel unmittelbar am Aufruf (`capture.help.category.*` und sieben weitere); sie
                waren nach dem Umbau nirgends mehr erreichbar. Das Register in `./hilfe.ts` führt
                jetzt BEIDE Herkünfte zusammen, und der Inventartest fährt jede einzelne Kennung des
                Basisstandes hier nach. Kein abgeschriebener Wortlaut: jedes Thema nennt seinen
                i18n-Schlüssel, keinen Text. */}
            {BLATT_HILFE_THEMEN.map((thema) => (
              <details
                key={thema.id}
                data-testid={`blatt-hilfe-${thema.id}`}
                className="border-b border-hairline last:border-b-0"
              >
                <summary className="cursor-pointer py-1.5 text-[13px] font-semibold text-text">
                  {t(thema.titleKey)}
                </summary>
                <p className="pb-2 text-[12.5px] leading-relaxed text-muted">{t(thema.bodyKey)}</p>
              </details>
            ))}
          </MenueFlaeche>
        </Menue>
      </div>
    </div>
  );

  // ---- Die Rückfragezeile (FR-MOB-03) ----------------------------------------------------------
  // Steht nur, solange eine Frage offen ist — das ruhende Blatt bleibt zeichengleich. Sie liegt in
  // BEIDEN Ansichten direkt unter der Werkzeugzeile: „anderen Entwurf öffnen" kann auch aus dem
  // Arbeitsraum kommen (`onEntwurfInsBlatt`). Die Frage selbst auf neutraler Fläche, die Warnfarbe
  // nur am verlierenden Knopf (dieselbe Regel wie `destructive-button-colour.test.ts`).
  // `<fieldset>` trägt die Gruppenrolle nativ; ihr Name ist die Frage (`aria-labelledby`).
  let rueckfrageZeile: JSX.Element | null = null;
  if (rueckfrage !== null) {
    const frage = rueckfrage;
    rueckfrageZeile = (
      <fieldset
        ref={rueckfrageRef}
        aria-labelledby={BLATT_RUECKFRAGE_ID}
        data-testid="blatt-rueckfrage"
        data-rueckfrage={frage.art}
        className="flex flex-wrap items-center gap-2 rounded-[10px] border border-hairline bg-surface px-3 py-2"
      >
        <span id={BLATT_RUECKFRAGE_ID} className="text-[13px] text-text">
          {t(frage.art === "verwerfen" ? "fd.confirmDiscard" : "fd.confirmOpenDraft")}
        </span>
        <span className="ml-auto flex flex-wrap gap-1.5">
          <Button
            variant="ghost"
            data-testid="blatt-rueckfrage-nein"
            onClick={rueckfrageZuruecknehmen}
          >
            {t("studio.confirmDiscard.keep")}
          </Button>
          <Button
            variant="danger"
            data-testid="blatt-rueckfrage-ja"
            onClick={() => {
              if (frage.art === "verwerfen") {
                eingabeVerwerfenOhneFrage();
                return;
              }
              entwurfOeffnenOhneFrage(frage.entwurfId);
            }}
          >
            {t("studio.confirmDiscard.discard")}
          </Button>
        </span>
      </fieldset>
    );
  }

  // ---- Der Arbeitsraum als Blatt-Ansicht -------------------------------------------------------
  if (ansicht !== "blatt") {
    return (
      <div className="mx-auto flex w-[820px] max-w-full flex-col gap-3.5 pt-6">
        {werkzeugzeile}
        {rueckfrageZeile}
        {themaZeile}
        <div
          data-testid="blatt-arbeitsraum"
          ref={arbeitsraumRef}
          // JOB 3341 (UX-18-R1): −1 heisst „nicht im Tab-Lauf, aber programmatisch fokussierbar".
          // Der Fokusring steht an `focus:` und nicht an `focus-visible:`: gesetzt wird der Fokus
          // hier von der Anwendung, und ein programmatischer Fokus erfüllt `:focus-visible` in
          // Chromium nicht zuverlässig — die Anzeige wäre dann genau in dem Fall unsichtbar, für
          // den sie da ist.
          tabIndex={-1}
          className="min-h-[60vh] flex-grow rounded-t-[14px] border border-hairline bg-surface px-9 py-8 shadow-tile focus:outline focus:outline-2 focus:outline-offset-2"
        >
          {arbeitsraum({
            modus: ansicht,
            thema: arbeitsraumThema,
            onEntwurfInsBlatt: entwurfOeffnen,
            onZurueckInsBlatt: arbeitsraumSchliessen,
          })}
        </div>
      </div>
    );
  }

  // ---- Das Blatt --------------------------------------------------------------------------------
  return (
    <ImageDescribeProvider
      provenance={draftProvenance(declaredConfidentiality, undefined, activeDraftId ?? undefined)}
    >
      {/* ============================================================================================
          JOB 3062 R6 (bens Korrekturpflicht 3) — DIE ZWEI SÄTZE, DIE DER EDITOR MITBRINGT.
          ============================================================================================

          BEFUND: Der Textmesser der Runde 5 nahm `[data-testid="blatt-text"]` PAUSCHAL aus der
          Messung und erlaubte die Editor-Prosa danach in einer Ausnahmeliste. Das war ein Freibrief
          für genau die Sätze, die auf dem Blatt stehen bleiben sollten — und ben hat ihn zu Recht
          kassiert. Gemessen wird ab R6 die GANZE Fläche; ausgenommen bleiben nur Bedienelemente und
          der Text, den der Mensch selbst geschrieben hat.

          DAMIT DAS EHRLICH GEHT, MÜSSEN DIE SÄTZE WIRKLICH WEG. Es sind zwei, und beide gehören dem
          `RichTextEditor`, dessen Datei NICHT in den ZIELPFADEN dieses Auftrags liegt:

            1. DIE TITELZEILE über dem Schreibfeld (JOB 2954 D3) — eine gerahmte Karte mit
               Beschriftung, Herkunftssatz und im Normalfall dem Satz „Aus diesem Bild ließ sich kein
               Titel ableiten". Ihre FUNKTION ist nicht verschwunden, sie ist UMGEZOGEN: das
               Titel-Menü des Blattes bietet denselben Vorschlag aus derselben Rangfolge an
               (`titelVorschlag`, oben). Das hier ist die zweite Hälfte desselben Umzugs — ohne sie
               stünde die Karte doppelt da. R-0071 (Ben, Nacharbeit 4): verborgen bleibt NUR die
               gerahmte Karte des Editors; die immer sichtbare Titelzeile mit Herkunft steht als
               eigene, knappe Zeile des Blattes über dem Schreibfeld (`blatt-titelzeile`).
            2. DER ABLAGEHINWEIS „Bilder hierher ziehen oder einfügen" in der Fußzeile des Editors.
               Sein TEXT ist nicht gelöscht: er steht als eigener Eintrag im „?"-Menü, mit DEMSELBEN
               i18n-Schlüssel — der Ort, an den §5 alle Erklärtexte verweist.

          WAS AUSDRÜCKLICH STEHEN BLEIBT: `editor-anchor-notice` in derselben Fußzeile. Das ist keine
          Erklärung, sondern eine MELDUNG über einen konkreten Vorfall („zu diesem Bild liess sich
          kein Anker herstellen", AUFTRAG-mega88 Block C). Sie zu verstecken hiesse, einen stillen
          Ausfall wiederherzustellen. Deshalb trifft die zweite Regel `> p` und nicht die Fußzeile —
          die Meldung ist ein `div` und bleibt sichtbar.

          DIE SELEKTOREN SIND AM GEBAUTEN DOM ABGELESEN, nicht geraten: Die Titelkarte ist der
          Eltern-`div` von `caption-form-title-none` bzw. `caption-form-title-suggestion`; die
          Fußzeile ist der LETZTE Kindknoten der Editor-Wurzel (davor: die versteckten Dateifelder,
          die Werkzeugleiste, die Titelkarte, die Schreibfeld-Hülle). Ausdrücklich NICHT
          `[role=textbox] + div`: dieser Geschwisterknoten ist der PLATZHALTER des Schreibfeldes,
          und ihn zu treffen hätte „Text" von der leeren Seite genommen.

          WARUM EIN STYLESHEET UND KEINE TAILWIND-VARIANTE: Die Titelkarte trägt selbst keinen Anker;
          erreichbar ist sie nur über `:has()` an ihrem Kind. Das als Tailwind-Klasse zu schreiben
          wäre eine unlesbare Zeichenkette — hier steht es als CSS, das man lesen kann. */}
      <style>{BLATT_EDITOR_CSS}</style>
      <div
        data-testid="blatt-huelle"
        className="relative mx-auto flex w-[820px] max-w-full flex-col gap-3.5 pt-6"
      >
        {/* ==========================================================================================
            JOB 3062 R6 (bens Befund 3) — DER DEMO-PFAD ERREICHT DAS BLATT WIEDER.
            ==========================================================================================
            SCRUM-296 hatte das Banner auf der Erfassungsseite; seit R5 rendert `/erfassen` aber das
            BLATT, und das Banner lag im alten Arbeitsraum, den diese Adresse nicht mehr betritt.
            `/erfassen?demo=stage1` zeigte deshalb NICHTS — ein stiller Verlust genau auf dem Weg,
            den eine Vorführung geht. Die Bedingung ist unverändert `isDemoContext` (ein Ort, eine
            Regel), das Bauteil unverändert `DemoBanner`: ohne `?demo=` bleibt die Fläche leer, und
            der Textmesser misst weiterhin das ruhende Blatt. */}
        {isDemoContext(searchParams) ? <DemoBanner surface="capture" /> : null}
        {werkzeugzeile}
        {rueckfrageZeile}
        {/* N-0084: aus einer Lücke geöffnet — die Ausgangsfrage steht über dem Blatt. */}
        {gapId ? <BlattAusgangsfrage gapId={gapId} /> : null}
        {themaZeile}

        <div
          data-testid="blatt"
          // `px-6 sm:px-[72px]`: 72 px sind der Mockup-Wert und gelten ab 640 px Fensterbreite —
          // dort misst `zielbild-h3-erfassen.test.ts` V13 (1280×800). Auf einem 390-px-Telefon
          // blieben von 390 px abzüglich 2 × 72 px nur 246 px für Titel, Text und Editorleiste; das
          // Blatt wäre dann Rand statt Blatt. Ein Pages-Blatt behält seinen Rand nicht um jeden Preis.
          className="flex min-h-[60vh] flex-grow flex-col gap-[22px] rounded-t-[14px] border border-hairline bg-surface px-6 pt-[56px] shadow-tile sm:px-[72px]"
        >
          <div className="relative">
            <input
              ref={titelFeldRef}
              data-testid="blatt-titel"
              value={title}
              // JOB 3141 (CAP-P1): DIESELBE Ablesung wie die Schreibfläche darunter. Hier stand
              // `disabled={loadingDraft}` — die eine Hälfte einer Regel, die es nur an diesem Feld
              // gab. Sie ist ersetzt, nicht ergänzt.
              disabled={!blattNimmtAn}
              // Ein gesperrtes Feld schweigt von sich aus. Der Verweis steht nur, solange der Satz
              // steht — sonst zeigte `aria-describedby` auf eine `id`, die es nicht gibt.
              aria-describedby={blattNimmtAn ? undefined : BLATT_LADEN_HINWEIS_ID}
              onChange={(event) => changeTitle(event.target.value)}
              onFocus={() => {
                // Das Menü öffnet, wenn es etwas anzubieten hat: die vier Starter am LEEREN Blatt,
                // den Titelvorschlag, sobald Text da ist. Hat es beides nicht, bleibt es zu — ein
                // leeres Menü wäre wieder eine Fläche, die spricht, ohne etwas zu sagen.
                if (titelMenueHatEtwas) {
                  setOffenesMenue("titel");
                }
              }}
              placeholder={t("erfassen.platzhalter.titel")}
              aria-label={t("erfassen.platzhalter.titel")}
              // WCAG 1.4.11: die Titelzeile ist Teil des Blattes, wie der Rumpf darunter — eine
              // Dokument-Schreibfläche, kein Formularfeld. Ihre Lage zeigen der 28-px-Platzhalter
              // und die Schreibmarke; ein Feldrahmen wäre ein Formular im Dokument. Der Audit nimmt
              // genau so markierte Flächen von der Feldgrenzen-Regel aus.
              data-kw-dokumentflaeche=""
              className="w-full bg-transparent text-[28px] font-[650] leading-tight tracking-[-0.3px] text-text outline-none placeholder:text-muted-2"
            />
            {/* N-0064: die vollständige Titelanzeige, nur bei echtem Überlauf (Messung oben). Für
                Hilfstechnik verborgen — das Feld selbst trägt den ganzen Wert schon. */}
            {titelUeberlaeuft ? (
              <p
                data-testid="blatt-titel-voll"
                aria-hidden="true"
                className="mt-1 whitespace-pre-wrap break-words text-[15px] font-[550] leading-snug text-muted"
              >
                {title}
              </p>
            ) : null}
            {/* §5: Die vier Starter-Chips leben im Titel-Menü des LEEREN Blattes — und seit R6 auch
                der Titelvorschlag, der bis dahin als gerahmte Karte über dem Schreibfeld stand. */}
            {offenesMenue === "titel" && titelMenueHatEtwas ? (
              <div
                role="menu"
                data-testid="blatt-menue-titel"
                className="absolute left-0 top-full z-40 mt-1 min-w-[260px] rounded-[10px] border border-hairline bg-surface p-1 shadow-tile"
              >
                {/* R-0071: „die Herkunft des Vorschlags nennt" — SICHTBAR am Eintrag, nicht nur als
                    `title`-Tooltip: den gibt es ohne Zeiger (Telefon, Tastatur) nicht. Die Zeile
                    steht im Menü, also erst, wenn jemand den Titel anfasst (JOB 3062 R6). */}
                {titelVorschlag ? (
                  <MenueEintrag
                    onClick={() => {
                      changeTitle(titelVorschlag.titel);
                      setOffenesMenue(null);
                    }}
                  >
                    <span className="flex min-w-0 flex-col leading-tight">
                      <span
                        data-testid="blatt-titelvorschlag"
                        data-quelle={titelVorschlag.quelle}
                        className="truncate"
                      >
                        {t("editor.titleSuggest.label")}: {titelVorschlag.titel}
                      </span>
                      <span
                        data-testid="blatt-titelvorschlag-herkunft"
                        className="truncate text-[11px] text-muted-2"
                      >
                        {t(
                          titelVorschlag.quelle === "objekttext"
                            ? "editor.titleSuggest.sourceText"
                            : "editor.titleSuggest.sourceImage",
                        )}
                      </span>
                    </span>
                  </MenueEintrag>
                ) : null}
                {starterZeigen
                  ? INTAKE_STARTERS.map((starter: IntakeStarter) => (
                      <MenueEintrag
                        key={starter.id}
                        onClick={() => {
                          changeTitle(t(starter.labelKey));
                          setOffenesMenue(null);
                        }}
                      >
                        {t(starter.labelKey)}
                      </MenueEintrag>
                    ))
                  : null}
              </div>
            ) : null}
          </div>

          {/* ======================================================================================
              R-0071 (Ben, Nacharbeit 4) — DIE TITELZEILE ÜBER DEM SCHREIBFELD, IMMER SICHTBAR.
              ======================================================================================
              „Über dem Schreibfeld steht dafür eine Titelzeile, die immer sichtbar bleibt und die
              Herkunft des Vorschlags nennt. Lässt sich nichts ableiten, wird nichts erfunden; ein
              selbst geschriebener Titel wird nie verdrängt." Dazu Pedi 27.08.: „die Titelzeile
              immer sichtbar lassen, so ist es richtig" — kein hidden, keine Höhe 0.

              JOB 3062 R6 hatte die Karte des Editors verborgen und den Vorschlag ins Titel-Menü
              gelegt. Eine Entscheidung, die R-0071 für das Blatt aufhebt, ist nicht zugeordnet;
              der Kommentar dort belegt keine. Deshalb steht die Zeile wieder hier — AUS DERSELBEN
              QUELLE wie das Menü (`titelVorschlag`, die geprüfte Entscheidung des Editors), also
              ohne zweite Rangfolge und ohne zweiten Wortlaut.

              WARUM EIN KNOPF UND KEIN ABSATZ: Die Zeile IST die Übernahme — ein Klick setzt den
              Vorschlag ins Titelfeld, sonst geschieht nichts (kein selbst geschriebener Titel wird
              verdrängt). Ohne Vorschlag ist sie gesperrt und sagt in drei Wörtern, dass keiner da
              ist — sie verschwindet nicht. */}
          <button
            type="button"
            data-testid="blatt-titelzeile"
            data-quelle={titelVorschlag?.quelle ?? "keine"}
            disabled={titelVorschlag === null || !blattNimmtAn}
            onClick={() => {
              if (titelVorschlag) {
                changeTitle(titelVorschlag.titel);
              }
            }}
            className="-mt-2 flex w-full min-w-0 flex-wrap items-baseline gap-x-1.5 rounded-[8px] px-0 py-0.5 text-left text-[12.5px] leading-snug text-muted enabled:hover:text-text disabled:cursor-default"
          >
            {titelVorschlag ? (
              <>
                <span className="break-words font-semibold text-ai">
                  {t("editor.titleSuggest.label")}: {titelVorschlag.titel}
                </span>
                <span data-testid="blatt-titelzeile-herkunft" className="text-muted-2">
                  {t(
                    titelVorschlag.quelle === "objekttext"
                      ? "editor.titleSuggest.sourceText"
                      : "editor.titleSuggest.sourceImage",
                  )}
                </span>
              </>
            ) : (
              <span className="text-muted-2">{t("schreibhilfe.titelKeiner")}</span>
            )}
          </button>

          {/* §5.4: Fehlt der Inhalt beim Einreichversuch, bekommt das FELD den Rand — hier ohne
              Erklärsatz. Das war bis JOB 3114 auch beim Vertraulichkeits-Menü so; dort trägt die
              Markierung jetzt zusätzlich einen Satz (UX-05, Befund N-0017). Für den leeren Text ist
              das NICHT nachgezogen: N-0017 nennt die Vertraulichkeit, und der leere Rahmen sagt
              anders als eine ungestellte Frage von selbst, was fehlt. Eine eigene Zeile — nicht
              „dieselbe Sprache". */}
          {/* DAS BLATT IST DER RAHMEN, NICHT DER EDITOR (Mockup Z.46-52). Der `RichTextEditor` bringt
              seine eigene Karte mit (Radius, Haarlinie, Fläche) und schreibt 14,5 px auf 1,5 — auf
              dem Blatt wäre das ein Kasten im Kasten und die falsche Schriftgröße. Die Umgebung
              räumt beides von aussen ab, statt eine zweite Editorfassung zu bauen: die Datei
              `components/RichTextEditor.tsx` bleibt unberührt (sie liegt nicht in den Zielpfaden
              dieses Auftrags) und trägt weiterhin genau EINEN Bildweg, EINE Beschreibungspflicht
              und EINE Verankerung.
              Seine Werkzeugleiste (H2 · B · I · Listen · Link · Bild · Callouts) BLEIBT sichtbar —
              sie ist die Formatleiste des Blattes, wie Pages sie hat. Sie zu verbergen hiesse,
              Auszeichnen, Listen und Links ersatzlos zu verlieren. */}
          {/* produkt:20261007:templates-default: die Vorlage über dem Schreibfeld — eine Zeile, die
              den vorgewählten Standard (oder die Space-Vorgabe) nennt und sich zur Auswahl öffnet.
              Nichts wird ohne Klick eingesetzt; freie Eingabe bleibt der unveränderte Normalfall. */}
          {blattNimmtAn ? (
            <VorlagenWahl
              kompakt
              bodyHtml={bodyHtml}
              onApply={changeBodyHtml}
              bezug={vorlagenBezug}
              onBezug={vorlageWaehlen}
              category={kategorie}
              tags={[]}
            />
          ) : null}
          <div
            ref={editorHuelleRef}
            data-testid="blatt-text"
            className={`blatt-text flex-grow text-[16px] leading-[1.75] [&>div]:!rounded-none [&>div]:!border-0 [&>div]:!bg-transparent [&_[role=textbox]+div]:!p-0 [&_[role=textbox]+div]:!text-[16px] [&_[role=textbox]+div]:!leading-[1.75] [&_[role=textbox]]:!p-0 [&_[role=textbox]]:!text-[16px] [&_[role=textbox]]:!leading-[1.75] ${
              submitValidation && !hasBody ? "rounded-[10px] ring-1 ring-trust-crit-fill" : ""
            }`}
          >
            {/* ======================================================================================
                JOB 3141 (CAP-P1) — SOLANGE GELADEN WIRD, GIBT ES HIER KEINE SCHREIBFLÄCHE.
                ======================================================================================
                Der Grund für diese Bauform steht bei `blattNimmtAn` oben. Kurz: der Editor ist ein
                unkontrolliertes `contentEditable` ohne Sperr-Eingang, seine Datei ist gesperrt, und
                eine Hülle mit `inert`/`aria-disabled` hält weder Tastatur noch Einfügen auf. Was
                nicht montiert ist, nimmt nichts an — und genau das ist hier die Zusage.

                AN SEINER STELLE STEHT DER GRUND, nicht eine leere Fläche: Zustandsmodell §9 verlangt
                „ausdrücklich nicht bereit mit sichtbarem, übersetztem Grund". `role="status"` sagt
                ihn auch der Vorlesehilfe an; die `id` trägt zugleich das `aria-describedby` des
                Titelfeldes, damit BEIDE Felder denselben einen Grund nennen.

                DER EDITOR VERLIERT DABEI NICHTS: Sein Inhalt lebt in `bodyHtml`, nicht in ihm. Nach
                dem Laden montiert er frisch auf dem geladenen Rumpf — dieselbe Fassung, die er sonst
                über den Wert-Effekt geschrieben bekäme. */}
            {blattNimmtAn ? (
              <RichTextEditor
                value={bodyHtml}
                onChange={changeBodyHtml}
                placeholder={t("erfassen.platzhalter.text")}
                captionFormRequest={captionRequest ?? undefined}
                documentTitle={derivedTitle}
                onTitelVorschlag={changeTitle}
              />
            ) : (
              // `<output>` statt `<p role="status">`: dieselbe Ansage an die Vorlesehilfe, aber als
              // semantisches Element — so verlangt es die a11y-Regel `useSemanticElements`, und so
              // steht es schon an der Verlustmeldung der Galerie (`DraftBodyGallery.tsx:52`).
              <output
                id={BLATT_LADEN_HINWEIS_ID}
                data-testid="blatt-nicht-bereit"
                className="block rounded-[10px] border border-dashed border-hairline px-3 py-6 text-[13px] leading-relaxed text-muted"
              >
                {t("erfassen.laden.nichtBereit")}
              </output>
            )}
          </div>

          {blattNimmtAn &&
            wordDocuments.map(({ anchor, points }) => (
              <details
                key={anchor.objectId}
                className="my-4 rounded-xl border border-hairline px-4 py-3"
              >
                <summary className="cursor-pointer text-[14px] font-semibold text-text">
                  {t("fd.wordPassage", { name: anchor.name })}
                </summary>
                <blockquote className="mt-3 whitespace-pre-wrap border-l-2 border-accent pl-3 text-[14px] leading-relaxed text-text">
                  {points.map((point) => point.excerpt).join("")}
                </blockquote>
                {objectRawHref(anchor.objectId) && (
                  <a
                    className="mt-3 inline-block text-[13px] font-semibold underline"
                    href={objectRawHref(anchor.objectId) ?? undefined}
                    download={anchor.name}
                  >
                    {t("fd.downloadOriginal")}
                  </a>
                )}
              </details>
            ))}

          {/* Die Galerie steht UNTER dem Text im Blatt (§5.2). */}
          <DraftBodyGallery
            bodyHtml={bodyHtml}
            onEditCaption={(imageId, src, index, koerper) =>
              setCaptionRequest((prev) => ({
                imageId,
                src,
                index,
                koerper,
                nonce: (prev?.nonce ?? 0) + 1,
              }))
            }
            quellBildzahl={quellBildzahl}
          />

          {/* Firmenwörterbuch: Begriffshinweise zum Text des Blattes — nur im Fall, je Fundstelle
              bewusst zu übernehmen oder zu verwerfen. Der Geltungsbereich ist der gewählte Bereich
              des Blattes; ohne Bereich gelten alle Einträge, und mehrdeutige Funde sagen das.
              Übernehmen läuft über denselben Weg wie eine Eingabe (`changeBodyHtml`). */}
          {blattNimmtAn ? (
            <Begriffshinweise
              bodyHtml={bodyHtml}
              kontext={kategorie.trim() || null}
              onUebernehmen={changeBodyHtml}
            />
          ) : null}

          {/* AUFNAHME 20260922 · NEGATIVWISSEN-HINWEIS (R-1629): ähnelt der Text einem dokumentierten
              Fehlschlag, steht das OFFEN da — nicht im zugeklappten Chip darunter. Ohne Treffer
              rendert nichts. */}
          <NegativwissenHinweis treffer={negativwissen} />

          {/* ==========================================================================================
              §5 — EIN STILLER CHIP UNTER DEM BLATT, NUR IM FALL, AUFKLAPPBAR.
              ==========================================================================================
              Die alte Live-Reaktionszone stand IMMER da und sprach auch dann, wenn sie nichts zu
              sagen hatte („hört zu", „prüft"). Auf dem Blatt erscheint sie nur noch, wenn es
              wirklich einen Treffer gibt — als ein Chip in einer Zeile.

              AUFGEKLAPPT IST ES DIE BESTEHENDE ZONE, nicht ein Nachbau: `LiveReactionZone` trägt
              seit JOB 3045 die FUNDORTZEILE (Kategorie und Zustand des getroffenen Objekts) samt
              ihrer null-Regeln. Sie hier nachzubauen hiesse, diese Arbeit wegzuwerfen und eine
              zweite Wahrheit über denselben Befund zu schreiben. */}
          {/* JOB 3427: Der Prüfstatus steht vor dem Treffer. Deterministische Ähnlichkeit bleibt
              auch ohne Konflikturteil sichtbar; idle/checking bleiben still. */}
          {checkStatus === "pending" || checkStatus === "failed" ? (
            <output data-testid="blatt-live-ausfall" className="block text-[12px] text-muted">
              {liveAusfallSatz}
            </output>
          ) : null}
          {liveVorschauSatz === null ? null : (
            <output data-testid="blatt-live-vorschau" className="block text-[12px] text-muted">
              {liveVorschauSatz}
            </output>
          )}
          {/* AUFNAHME 20260922 · VORSCHAU-REICHWEITE: der Chip heisst „Vorschau" und behauptet nichts
              über den ganzen Bestand. Ohne Treffer nennt er nur den belegten Umfang — hier stand
              „Das ist neu". */}
          {verdict.status === "empty" ||
          verdict.status === "similar" ||
          verdict.status === "conflict" ? (
            <div data-testid="blatt-live-chip" data-lage={verdict.status} className="w-fit">
              <button
                type="button"
                aria-expanded={liveOffen}
                onClick={() => setLiveOffen((v) => !v)}
                className="inline-flex w-fit items-center gap-1.5 rounded-[999px] border border-hairline bg-page px-2.5 py-1 text-[12px] text-muted hover:text-text"
              >
                <span className="font-semibold uppercase text-klein">{t("vorschau.name")}</span>
                {verdict.status === "conflict"
                  ? t("erfassen.live.widerspruch")
                  : verdict.status === "similar"
                    ? t("erfassen.live.aehnlich")
                    : t("vorschau.keinTreffer")}
                {verdict.status === "empty" ? (
                  <span>· {umfangKurz(t, verdict.coverage)}</span>
                ) : (
                  <span className="font-medium">{verdict.match.title}</span>
                )}
              </button>
              {liveOffen ? (
                <div className="mt-1.5">
                  <LiveReactionZone verdict={verdict} />
                </div>
              ) : null}
            </div>
          ) : null}
          {/* AUFNAHME 20260922 · WISSEN-INTERVIEW (R-0091): die Vorschau fand nichts — abgeschlossen
              ohne Treffer ODER ohne Konfliktprüfung, aber mit belegtem leeren Ähnlichkeitsumfang. */}
          {verdict.status === "empty" || liveVorschauSatz !== null ? (
            <LueckenInterviewAngebot onStart={lueckenInterviewOeffnen} />
          ) : null}

          {/* ==========================================================================================
              §9 — DER KI-FEHLER: EIN SATZ IN DER VORSCHLAGSKARTE, MIT DEM WEG ZURÜCK.
              ==========================================================================================
              Die Karte steht dort, wo der Vorschlag gestanden hätte — und sie sagt beides: dass es
              nicht geklappt hat, und dass am eigenen Text nichts geschehen ist. „Erneut versuchen"
              wiederholt DIESELBE Handlung (`letzteAktion`), nicht irgendeine; während der Wiederholung
              ist der Knopf gesperrt, damit kein zweiter Lauf danebenläuft. */}
          {kiFehlerSatz ? (
            <div
              data-testid="blatt-ki-fehler"
              className="rounded-[10px] border border-ai/30 bg-surface p-3"
            >
              <span className="rounded-pill bg-ai-surface-1 px-2 py-0.5 text-klein font-semibold uppercase text-ai">
                {t("erfassen.ki.pille")}
              </span>
              <p className="mt-1.5 text-[13px] leading-relaxed text-trust-crit-text">
                {kiFehlerSatz}
              </p>
              <button
                type="button"
                data-testid="blatt-ki-erneut"
                disabled={structure.isPending || assist.isPending}
                onClick={wiederholen}
                className="mt-2 rounded-[8px] border border-hairline bg-page px-2.5 py-1 text-[13px] font-semibold text-text disabled:opacity-50"
              >
                {t("erfassen.erneutVersuchen")}
              </button>
            </div>
          ) : null}

          {/* Der KI-Vorschlag als Karte im Blatt: „Übernehmen"/„Verwerfen", Pille „KI", nie
              automatisch übernommen (§5.2). */}
          {structureProposal ? (
            <div
              data-testid="blatt-ki-vorschlag"
              // R-1020: vom Modell erzeugt → Entwurfsfläche (violett, gestrichelt); der
              // regelbasierte Rückfall behält die ruhige Karte und heisst „Empfehlung" (R-1695).
              className={`rounded-[10px] p-3 ${structureProposal.demo ? "border border-ai/30 bg-surface" : REASONER_ENTWURF_FLAECHE}`}
            >
              <span className="rounded-pill bg-ai-surface-1 px-2 py-0.5 text-klein font-semibold uppercase text-ai">
                {t("erfassen.ki.pille")}
              </span>
              <ErgebnisStufeMarke
                stufe={ergebnisStufeFuerVorschlag(!structureProposal.demo)}
                className="ml-1.5"
              />
              {/* WP-D8 (Pedis Live-ROT B) / WP-D10 Fix 3 / WP-SHIP9-S2: Ein Fallback-Kennzeichen
                  allein erklärt nichts. Hier steht ehrlich, WARUM dieser Vorschlag eine einfache
                  Ableitung ist — kein Modell, Modellfehler, Zeitüberschreitung oder
                  vertraulichkeitsbedingter Cloud-Ausschluss. Vier Ursachen, vier Sätze. */}
              {structureProposal.demo ? (
                <>
                  <span className="ml-1.5 rounded-pill bg-trust-warn-bg px-2 py-0.5 text-klein font-semibold uppercase text-trust-warn-text">
                    {t("fd.fallback")}
                  </span>
                  <p className="mt-1.5 text-[12px] leading-relaxed text-trust-warn-text">
                    {structureProposal.fallbackReason === "model-timeout"
                      ? t("fd.fallbackModelTimeout")
                      : structureProposal.fallbackReason === "model-error"
                        ? t("fd.fallbackModelError")
                        : structureProposal.fallbackReason === "confidential"
                          ? t("fd.fallbackConfidential")
                          : t("fd.fallbackNoModel")}
                  </p>
                </>
              ) : null}
              <p className="mt-1.5 text-[12px] leading-relaxed text-muted">
                {t("fd.aiProposalCheck")}
              </p>
              <p className="mt-2 text-[13.5px] font-semibold text-text">
                {structureProposal.title}
              </p>
              {/* WP-D7 (Befund 3): Bleibt der reiche Rumpf erhalten, zeigt die Karte NUR den Titel —
                  und sagt WARUM. Der Satz ist keine Zierde: ohne ihn sähe der Mensch einen
                  Vorschlag, dessen Übernahme an seinem Text scheinbar nichts tut. */}
              <p className="mt-1 text-[12.5px] leading-relaxed text-muted">
                {proposalTitleOnly ? t("fd.structureRichTitleOnly") : structureProposal.statement}
              </p>
              {/* FR-STR-01 (R-0315): die Wissensart des Vorschlags — vorbelegt, korrigierbar,
                  übernommen erst mit „Übernehmen". Eine bereits entschiedene Wissensart steht
                  vorne; der abweichende KI-Vorschlag wird daneben genannt, nicht eingesetzt. */}
              {structureCardType !== undefined ? (
                <div data-testid="blatt-ki-vorschlag-wissensart" className="mt-2">
                  <label className="flex items-center gap-2 text-[12.5px] text-muted">
                    {t("capture.fType")}
                    <select
                      value={structureCardType}
                      onChange={(e) => setStructureCardType(e.target.value as KnowledgeType)}
                      className="rounded-[8px] border border-hairline bg-page px-2 py-1 text-[13px] text-text"
                    >
                      {KNOWLEDGE_TYPES_DRAFT.map((art) => (
                        <option key={art} value={art} label={t(`ktype.${art}`)} />
                      ))}
                    </select>
                  </label>
                  {structureProposal.knowledgeType &&
                  structureProposal.knowledgeType !== structureCardType ? (
                    <p
                      data-testid="blatt-ki-vorschlag-wissensart-ki"
                      className="mt-1 text-[12px] text-muted"
                    >
                      {t("fd.aiProposal")}: {t(`ktype.${structureProposal.knowledgeType}`)}
                    </p>
                  ) : null}
                </div>
              ) : null}
              {/* mega61 Block E: der dauerhaft sichtbare KI-Satz (Art. 50 Abs. 1 und 5 KI-VO). Er
                  stand an der Vordertür und gehört an JEDE Modellfläche — diese Karte IST die
                  Modellfläche des Blattes. Er steht IN der Karte, nicht auf dem ruhenden Blatt:
                  sichtbar, sobald ein Vorschlag da ist, und ohne Erklärtext auf dem leeren Blatt.
                  R-0604: nur, wenn ein Modell ihn geschrieben hat — den regelbasierten Rückfall
                  benennt die Rückfall-Plakette darüber, „von KI erzeugt" wäre dort falsch. */}
              {structureProposal.demo ? null : <AiGeneratedNotice className="mt-1.5 block" />}
              <div className="mt-2 flex gap-2">
                <button
                  type="button"
                  onClick={acceptStructureProposal}
                  className="rounded-[8px] border border-hairline bg-page px-2.5 py-1 text-[13px] font-semibold text-text"
                >
                  {t("fd.accept")}
                </button>
                <button
                  type="button"
                  onClick={discardStructureProposal}
                  className="rounded-[8px] px-2.5 py-1 text-[13px] text-muted"
                >
                  {t("fd.discardProposal")}
                </button>
              </div>
            </div>
          ) : null}

          {assistProposal ? (
            <div
              data-testid="blatt-ki-vorschlag"
              // R-1020 / R-1695: dieselbe Bindung an den Modellweg wie beim Strukturvorschlag.
              className={`rounded-[10px] p-3 ${assistProposal.demo ? "border border-ai/30 bg-surface" : REASONER_ENTWURF_FLAECHE}`}
            >
              <span className="rounded-pill bg-ai-surface-1 px-2 py-0.5 text-klein font-semibold uppercase text-ai">
                {t("erfassen.ki.pille")}
              </span>
              <ErgebnisStufeMarke
                stufe={ergebnisStufeFuerVorschlag(!assistProposal.demo)}
                className="ml-1.5"
              />
              {assistProposal.demo ? (
                <span className="ml-1.5 rounded-pill bg-trust-warn-bg px-2 py-0.5 text-klein font-semibold uppercase text-trust-warn-text">
                  {t("fd.fallback")}
                </span>
              ) : null}
              <p className="mt-1.5 text-[12px] leading-relaxed text-muted">
                {t("fd.assistProposalCheck", {
                  action:
                    typeof assistProposal.action === "string"
                      ? t(assistActionLabelKey(assistProposal.action))
                      : assistProposal.action.instruction,
                })}
              </p>
              {/* R-0300: Bezieht sich der Vorschlag auf eine Markierung, steht sie hier — wer
                  übernimmt, soll sehen, WELCHE Stelle ersetzt wird. */}
              {assistProposal.auswahl !== null ? (
                <p
                  data-testid="blatt-ki-auswahl"
                  className="mt-1.5 line-clamp-2 whitespace-pre-wrap text-[12px] leading-relaxed text-muted"
                >
                  {t("schreibhilfe.auswahlBezug", { text: assistProposal.auswahl.text })}
                </p>
              ) : null}
              <p className="mt-2 max-h-40 overflow-auto whitespace-pre-wrap text-[13px] leading-relaxed text-text">
                {assistProposal.text}
              </p>
              {/* mega61 Block E — wie oben: auch die KI-Hilfe ist eine Modellfläche.
                  R-0604: dieselbe Bindung an den Modellweg wie beim Strukturvorschlag. */}
              {assistProposal.demo ? null : <AiGeneratedNotice className="mt-1.5 block" />}
              <div className="mt-2 flex gap-2">
                <button
                  type="button"
                  onClick={() => acceptAssistProposal("ersetzen")}
                  className="rounded-[8px] border border-hairline bg-page px-2.5 py-1 text-[13px] font-semibold text-text"
                >
                  {t("fd.accept")}
                </button>
                {assistProposal.auswahl !== null ? (
                  <button
                    type="button"
                    data-testid="blatt-ki-einfuegen"
                    onClick={() => acceptAssistProposal("einfuegen")}
                    className="rounded-[8px] border border-hairline bg-page px-2.5 py-1 text-[13px] font-semibold text-text"
                  >
                    {t("schreibhilfe.einfuegen")}
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={discardAssistProposal}
                  className="rounded-[8px] px-2.5 py-1 text-[13px] text-muted"
                >
                  {t("fd.discardProposal")}
                </button>
              </div>
            </div>
          ) : null}
        </div>

        {/* ============================================================================================
            §5.4 UND §9 — DIE BEIDEN KNÖPFE, UND DARUNTER DIE EINE ZEILE.
            ============================================================================================
            JOB 3062 R6: Die Lagezeile stand bis hierher IM Blatt, oberhalb der Knöpfe. §9 sagt aber
            wörtlich „Fehler = EIN Satz UNTER den Knöpfen + ,Erneut versuchen'", und das ist kein
            Formalismus: wer gerade geklickt hat, sieht auf den Knopf. Antwort und Handlung stehen
            jetzt beieinander — Fehler und Wiederholung, Erfolg und Weiterweg. */}
        <div className="pointer-events-none sticky bottom-0 flex flex-col items-end gap-1.5 pb-7 pr-0">
          {/* `pointer-events-none` an der Leiste, `pointer-events-auto` an JEDEM Kind, das man
              anfassen soll: Die Leiste liegt über dem Blatt und dürfte sonst das Schreiben in der
              letzten Zeile blockieren. Beim Umzug der Lagezeile hierher war das in R6 einen Lauf
              lang vergessen — die Links der Erfolgszeile („Objekt ansehen", „Validierung öffnen")
              nahmen keinen Klick mehr an, und `demo-ux-v1-capture-frontdoor.spec.ts` (Fall 4) lief
              genau deshalb in den Zeitablauf. Gemessen, nicht überlegt. */}
          {/* Aufnahme `gesamt-erfassung-einstieg` (R-0084): Was jeder der beiden Knöpfe FOLGT,
              steht an ihm selbst — als Beschreibung für Screenreader (`aria-describedby`) und als
              Hinweis beim Überfahren (`title`). Kein Absatz auf der Fläche: das Zielbild H3 hat
              den Erklärtext bewusst entfernt (`zielbild-h3-kein-erklaertext.test.ts`). Die Form
              unterscheidet die beiden weiterhin ohne Lesen: umrandet gegen gefüllt. */}
          <span id="blatt-folge-entwurf" hidden>
            {t("einstieg.knopf.entwurf")}
          </span>
          <span id="blatt-folge-einreichen" hidden>
            {t("einstieg.knopf.einreichen")}
          </span>
          <div className="pointer-events-auto flex gap-2">
            <button
              type="button"
              data-testid="blatt-entwurf-sichern"
              disabled={!canSave}
              onClick={requestSave}
              aria-describedby="blatt-folge-entwurf"
              title={t("einstieg.knopf.entwurf")}
              className="rounded-[10px] border border-hairline bg-surface px-5 py-2.5 text-[14px] text-text disabled:opacity-50"
            >
              {t("erfassen.entwurfSichern")}
            </button>
            {/* Pool-Auftrag (297afc57): einen fremden Pool-Entwurf reicht nur sein Autor ein. */}
            {fremderPoolEntwurf ? null : (
              <button
                type="button"
                data-testid="blatt-einreichen"
                disabled={busy}
                onClick={requestSubmit}
                aria-describedby="blatt-folge-einreichen"
                title={t("einstieg.knopf.einreichen")}
                className="rounded-[10px] bg-[#C2500A] px-5 py-2.5 text-[14px] font-semibold text-white disabled:opacity-50"
              >
                {t("erfassen.einreichen")}
              </button>
            )}
          </div>
          {/* SPEICHERN-ERHOLUNG: die Lage des Speicherns, direkt unter dem Knopf, der sie ausgelöst
              hat. Die Region steht IMMER im Baum (nur ihr Inhalt wechselt) — ein Vorleseprogramm
              meldet zuverlässig nur Änderungen in einer Region, die schon vorher da war; dieselbe
              Bauform wie `bib-offline-ansage`. In Ruhe ist sie leer und trägt keine Prosa. Der
              Wartesatz sagt ausdrücklich, dass die Eingabe nur in diesem Fenster liegt: ein Neuladen
              ohne Netz schützt dieses Blatt NICHT, und das wird nicht verschwiegen. */}
          <output
            aria-live="polite"
            data-testid="blatt-speicherzustand"
            data-zustand={speicherlage ?? "ruhe"}
            className="pointer-events-auto block max-w-[420px] text-right text-[13px]"
          >
            {speicherlage ? (
              <span className={`block ${SPEICHERLAGE_TON[speicherlage]}`}>
                <span data-testid="blatt-speicherzustand-satz" className="block font-semibold">
                  {t(`erholung.speichern.${speicherlage}`)}
                </span>
                {speicherlage === "wartet" ? (
                  <span data-testid="blatt-speicherzustand-hinweis" className="mt-0.5 block">
                    {t("erholung.speichern.wartetHinweis")}
                  </span>
                ) : null}
              </span>
            ) : null}
          </output>
          {/* ========================================================================================
              JOB 3106 (UX-01) — DIE BESTÄTIGUNG NENNT DIE WEGE, STATT ZU VERWEHEN.
              ========================================================================================
              Bis hierher war die einzige Antwort auf „Entwurf sichern" ein Toast („Entwurf
              gespeichert."), der nach ein paar Sekunden weg ist und keinen Weg nennt — Codex'
              Befund N-0018: „Über … → Entwürfe ist der gespeicherte Text vollständig erreichbar.
              Die Speicherbestätigung nennt diesen Weg nicht."

              SIE STEHT, SIE BLINKT NICHT: Die Zeile bleibt, solange das Blatt dem gesicherten
              Stand entspricht, und verschwindet in dem Moment, in dem der Mensch weiterschreibt —
              dann ist „gesichert" nicht mehr wahr. Der Toast bleibt unverändert daneben; er ist
              die flüchtige Quittung, das hier ist der Weg.

              KEIN SECHSTER GERAHMTER KNOPF (Lieferung 3): Der Knopf öffnet den EINEN vorhandenen
              Zugang zu den eigenen Entwürfen — dasselbe „…"-Menü, dieselbe Fläche, dieselbe Liste.
              Er ist ein echtes `<button>`: Tab erreicht ihn, Enter löst ihn aus, und den sichtbaren
              Fokusring bringt die globale `*:focus-visible`-Regel mit (index.css, Scheibe D-024). */}
          {gesichertZeile ? (
            <div
              data-testid="blatt-entwurf-gespeichert"
              // WELCHER Entwurf gemeint ist, steht an der Zeile selbst — dieselbe Kennung, die die
              // Adresse trägt. Ohne sie wäre „gesichert" eine Aussage ohne Gegenstand.
              data-entwurf={gesichertZeile.id}
              className="pointer-events-auto text-[13px] text-trust-pos-text"
            >
              {t("fd.saved.line", { titel: gesichertZeile.titel })}
              <button
                type="button"
                data-testid="blatt-entwurf-gespeichert-entwuerfe"
                // JOB 3266 (D1): derselbe Aufruf wie das benannte Werkzeug oben — ein Weg, eine
                // Fläche. Vorher stand die Handbewegung hier ein zweites Mal ausgeschrieben.
                onClick={entwuerfeAufklappen}
                className="ml-2 font-semibold underline"
              >
                {t("fd.saved.toDrafts")}
              </button>
            </div>
          ) : null}
          <BlattLage
            fehler={blattFehler}
            erfolg={submittedKo}
            kostet={(strukturKostet && structure.isPending) || (assistKostet && assist.isPending)}
            uebernommen={structureAccepted || assistAccepted}
            rumpfZurueckgehalten={rumpfZurueckgehalten}
            keptRichBody={structureKeptRichBody}
            titleAdopted={structureTitleAdopted}
            aufNeuLaden={
              staleConflict
                ? () => {
                    setStaleConflict(false);
                    setReloadNonce((n) => n + 1);
                  }
                : null
            }
            aufNeuerVorgang={
              restartOffer
                ? () => {
                    submitOperationRef.current = null;
                    submitDraftRef.current = null;
                    saveOperationRef.current = null;
                    setActiveDraftId(null);
                    // JOB 3106 (UX-01): ein neuer Vorgang lässt den alten Entwurf hinter sich —
                    // die Bestätigungszeile spräche sonst über eine Sicherung, zu der die Adresse
                    // gerade nicht mehr führt.
                    setGesicherterEntwurf(null);
                    setSearchParams({}, { replace: true });
                    setRestartOffer(null);
                    setErr(null);
                  }
                : null
            }
            aufNeuerEintrag={submittedKo ? resetForNewEntry : null}
            erfolgRef={erfolgRef}
            // JOB 3062 R7: Der Knopf UNTER den Knöpfen wiederholt nur BLATTWEGE. Wäre er auch für
            // die KI zuständig, könnte er nach einem KI-Lauf und einem späteren Speicherfehler die
            // falsche Handlung auslösen — genau der Fehler, den ben an R6 beschrieben hat. Der
            // KI-Fehler hat seinen eigenen Knopf in seiner eigenen Karte.
            aufWiederholen={
              blattFehler &&
              letzteAktion &&
              letzteAktion.art !== "struktur" &&
              letzteAktion.art !== "assist" &&
              !busy
                ? wiederholen
                : null
            }
          />
        </div>
      </div>
    </ImageDescribeProvider>
  );
}

// ------------------------------------------------------------------------------------------------
// Die Anhangsliste des „…"-Menüs: die Bilder und Dateien, die WIRKLICH im Rumpf hängen. Sie wird
// aus dem Rumpf abgeleitet und nicht zweitgeführt — eine zweite Liste liefe auseinander.
// ------------------------------------------------------------------------------------------------
function AnhangListe({ bodyHtml }: { bodyHtml: string }): JSX.Element {
  const { t } = useTranslation();
  const anzahl = (bodyHtml.match(/<img\b/gi) ?? []).length;
  if (anzahl === 0) {
    return (
      <>
        <p className="text-[12.5px] text-muted">{t("erfassen.anhaenge.keine")}</p>
        {/* R-0956 (Nacharbeit 7): die leere Liste ordnet in den Wissenskreis ein. */}
        {leerzustandsZeile(t, "entwuerfe")}
      </>
    );
  }
  return <p className="text-[12.5px] text-text">{t("erfassen.anhaenge.anzahl", { n: anzahl })}</p>;
}

/**
 * AUFNAHME gesamt-entwurf-einreichen (R-0102, R-0111, R-1014): was nach dem Einreichen gilt. Neben
 * Titel und Kennung reist der ZUSTAND des neuen Objekts mit — aus der Serverantwort abgeleitet
 * (`deriveStatus`, dieselbe Ableitung wie Bibliothek und Antwortquellen), nicht angenommen.
 */
interface Eingereicht {
  readonly id: string;
  readonly title: string;
  readonly zustand: DisplayStatus;
  /**
   * R-0658 (Nacharbeit 5): die Quarantäne-Auskunft des Servers (`schutzdatenQuarantaene.arten`) —
   * nur die ARTEN, nie Werte. Sie trägt die Warnung in `BlattLage`.
   */
  readonly schutzdatenArten?: SchutzdatenArt[];
}

// ------------------------------------------------------------------------------------------------
// Die Lage des Blattes — EIN Satz, nie eine Karte (Zustandsmodell §9). Fehler bekommt seinen Weg
// zurück, Erfolg eine Zeile mit Link. „Gespeichert"/„eingereicht" steht nur nach Serverbestätigung.
// ------------------------------------------------------------------------------------------------
function BlattLage({
  fehler,
  erfolg,
  kostet,
  uebernommen,
  rumpfZurueckgehalten,
  keptRichBody,
  titleAdopted,
  aufNeuLaden,
  aufNeuerVorgang,
  aufNeuerEintrag,
  aufWiederholen,
  erfolgRef,
}: {
  fehler: string | null;
  erfolg: Eingereicht | null;
  kostet: boolean;
  uebernommen: boolean;
  /**
   * JOB 3633: Wie viele gesicherte Originale der Server nicht mehr findet — und damit: ob er den
   * übernommenen Text zurückgehalten hat. `0` heisst „vollständig geladen".
   */
  rumpfZurueckgehalten: number;
  keptRichBody: boolean;
  titleAdopted: boolean;
  aufNeuLaden: (() => void) | null;
  aufNeuerVorgang: (() => void) | null;
  aufNeuerEintrag: (() => void) | null;
  /** §9: der Wiederholweg jedes Fehlers — auch dessen, für den es keinen eigenen Rückweg gibt. */
  aufWiederholen: (() => void) | null;
  /** R-0084: Nach dem Einreichen springt der Blick auf diese Zeile (Fokus, s. `Blatt`). */
  erfolgRef: RefObject<HTMLDivElement>;
}): JSX.Element | null {
  const { t } = useTranslation();
  if (erfolg) {
    // ============================================================================================
    // EINE ZEILE — MIT ALLEN DREI WEGEN DER ALTEN ERFOLGSKARTE.
    // ============================================================================================
    // Die Karte der Vordertür bot „Validierung öffnen", „Objekt ansehen" und „Neuer Eintrag" an,
    // dazu zwei Erklärabsätze. Die Absätze fallen (Auftrag §9: EINE Zeile), die drei WEGE nicht —
    // sonst wäre aus dem Aufräumen ein Funktionsverlust geworden.
    //
    // `RoleLink` bei der Validierung, nicht `Link`: `/validierung` verlangt die Rolle `controller`.
    // Wer hier einreicht, darf ihr in aller Regel NICHT folgen; der Weg bleibt sichtbar, hört aber
    // auf, ein Weg zu sein (dieselbe Bauform wie AUFTRAG-mega70 Block B an der alten Karte).
    // JOB 3062 R6 (bens Hinweis): `div` STATT `p`. `RoleLink` rendert die NICHT begehbare Fassung
    // bewusst als `<div data-role-no-reach>` (RoleLink.tsx) — in einem `<p>` ist das ungültige
    // Verschachtelung, und React meldete das in jedem Testlauf. Der Browser bricht ein solches `<p>`
    // an der Stelle auf; die „eine Zeile" wäre dann genau bei der Rolle, die den Weg NICHT gehen
    // darf, zwei Zeilen gewesen. `inline-flex` an beiden Fassungen hält sie in der Zeile.
    // R-0658 (BEN, Nacharbeit 5): hat der Server Schutzdaten erkannt, steht die Warnung als
    // eigene Zeile UNTER der Erfolgszeile — `role="alert"`, damit sie angesagt wird, und über
    // `aria-describedby` der Zeile zugeordnet, die nach dem Einreichen den Fokus bekommt.
    const arten = erfolg.schutzdatenArten ?? [];
    const warnung =
      arten.length > 0
        ? t("schutzdaten.warnung", {
            arten: arten.map((art) => t(`schutzdaten.art.${art}`)).join(t("schutzdaten.und")),
          })
        : null;
    return (
      <div
        ref={erfolgRef}
        data-testid="blatt-lage"
        tabIndex={-1}
        aria-describedby={warnung ? BLATT_SCHUTZDATEN_WARNUNG_ID : undefined}
        className="pointer-events-auto text-[13px] text-trust-pos-text"
      >
        {t("erfassen.eingereicht")}{" "}
        <Link className="font-semibold underline" to={`/wissen/${erfolg.id}`}>
          {erfolg.title}
        </Link>{" "}
        {/* AUFNAHME gesamt-entwurf-einreichen (R-0102/R-0111): der Zustand steht AN der Zeile —
            „Offen" bzw. „In Prüfung" statt raten. Die vorhandene `StatusPill`, kein neuer Satz und
            kein neuer Schlüssel; die Zeile bleibt EINE Zeile (§9). Die KI-Prüfung läuft danach im
            Hintergrund weiter (WP-SUBMIT-ASYNC); ihr Ergebnis steht am Objekt, nicht hier. */}
        <span data-testid="blatt-lage-zustand" data-zustand={erfolg.zustand}>
          <StatusPill status={erfolg.zustand} />
        </span>
        {/* Arbeitswege am selben Artikel: die Prüfung DIESES Beitrags (`ko=<id>`), nicht der
            erste Eintrag einer anders sortierten Liste. */}
        <RoleLink
          className="ml-2 inline-flex items-center gap-1 font-semibold underline"
          hoverClassName="hover:opacity-80"
          to={pruefHref(erfolg.id)}
        >
          {() => t("fd.openValidation")}
        </RoleLink>
        {aufNeuerEintrag ? (
          <button type="button" onClick={aufNeuerEintrag} className="ml-2 font-semibold underline">
            {t("fd.newEntry")}
          </button>
        ) : null}
        {warnung ? (
          <span
            id={BLATT_SCHUTZDATEN_WARNUNG_ID}
            role="alert"
            data-testid="blatt-schutzdaten-warnung"
            data-arten={arten.join(" ")}
            className="mt-1 block text-trust-crit-text"
          >
            {warnung}
          </span>
        ) : null}
      </div>
    );
  }
  if (fehler) {
    return (
      <p data-testid="blatt-lage" className="pointer-events-auto text-[13px] text-trust-crit-text">
        {fehler}
        {aufNeuLaden ? (
          <button type="button" onClick={aufNeuLaden} className="ml-2 font-semibold underline">
            {t("fd.draftStaleReload")}
          </button>
        ) : null}
        {aufNeuerVorgang ? (
          <button type="button" onClick={aufNeuerVorgang} className="ml-2 font-semibold underline">
            {t("capture.restartOfferAction")}
          </button>
        ) : null}
        {/* §9: JEDER Fehler bekommt seinen Wiederholweg. Die beiden Knöpfe darüber sind die
            SPEZIELLEN Rückwege (Standkonflikt, Abdruckkonflikt); dieser hier ist der allgemeine
            und deckt genau die Fälle, die bis R5 in einer Sackgasse endeten — Netzabriss beim
            Speichern, Zeitüberschreitung beim Einreichen, fehlgeschlagenes Laden eines Entwurfs. */}
        {aufWiederholen ? (
          <button
            type="button"
            data-testid="blatt-erneut"
            onClick={aufWiederholen}
            className="ml-2 font-semibold underline"
          >
            {t("erfassen.erneutVersuchen")}
          </button>
        ) : null}
      </p>
    );
  }
  if (uebernommen) {
    return (
      <p data-testid="blatt-lage" className="pointer-events-auto text-[13px] text-muted">
        {keptRichBody
          ? titleAdopted
            ? t("fd.structureKeptRichBodyTitle")
            : t("fd.structureKeptRichBodyNoTitle")
          : t("fd.structureAccepted")}
      </p>
    );
  }
  if (kostet) {
    // mega62: der Kostenhinweis kommt aus SEINER Komponente, nicht aus einem zweiten `t()`-Aufruf.
    // Ein abgeschriebener Wortlaut wäre eine zweite Wahrheit über dieselben Kosten — und der
    // Sammler, der jede Auslösestelle prüft, sähe diese Fläche gar nicht.
    // `billable` ist hier definitionsgemäß wahr: `kostet` IST „die LAUFENDE Aufgabe ist billable".
    return (
      <p data-testid="blatt-lage" className="pointer-events-auto text-[13px] text-muted">
        <AiCostHint billable />
      </p>
    );
  }
  // ==============================================================================================
  // JOB 3633 — DER ZURÜCKGEHALTENE TEXT BEKOMMT SEINEN SATZ.
  // ==============================================================================================
  //
  // ER STEHT ZULETZT, UND DAS IST GEMESSEN GEGEN DIE LAGE, IN DER ER GEBRAUCHT WIRD. Diese Fläche
  // führt EINE Zeile; jede Einordnung nimmt also einer anderen Lage ihren Platz. Im Augenblick, auf
  // den es ankommt — der Mensch öffnet `/erfassen?draft=<id>` und sein Text fehlt —, ist keine der
  // anderen Lagen wahr: kein Fehler, keine Einreichung, keine KI-Übernahme, kein laufender
  // KI-Aufruf. Der Satz steht also trotz letzter Stelle sofort da.
  //
  // WEITER OBEN WÄRE ER TEURER: er gilt, solange der Entwurf offen ist, und hätte damit den
  // Kostenhinweis der KI (`kostet`) für die ganze Zeit verdrängt — eine Zusage über GELD, die genau
  // dann fehlte, wenn sie gilt. Ein stehender Satz darf keinen laufenden verdecken.
  //
  // EIN SATZ, NICHT DIE KARTE DES EXPERTENFORMULARS. `pages/Capture.tsx` zeigt für dieselbe Lage
  // eine Karte mit drei Absätzen und zwei Knöpfen (AUFTRAG-mega20 Block D). Das ist dort richtig und
  // wäre hier falsch: diese Fläche führt EINE Zeile (Zustandsmodell §9, s. den Kopf dieser
  // Komponente). Der Wortlaut ist deshalb ZITIERT und nicht neu gedichtet — derselbe
  // i18n-Schlüssel, den die Karte als Überschrift trägt. Ein zweiter Satz für dieselbe Lage wäre
  // eine zweite Wahrheit, und die dreisprachige Pflege hätte zwei Orte statt einem.
  //
  // AUSDRÜCKLICH NICHT ÜBERNOMMEN werden die beiden Wege der Karte und ihr Satz
  // `capture.anchorsMissingNext`. Beide sagen etwas, das auf DIESER Fläche nicht stimmt:
  //   · „Als Entwurf speichern ist gesperrt" — hier ist es das nicht, und es MUSS es nicht sein: der
  //     Speicherweg dieses Blattes lässt den Rumpf-Schlüssel in genau dieser Lage WEG (JOB 2705,
  //     s. `bodyNieGeliefertRef` im Speicherzweig). Der partielle Merge des Servers lässt den
  //     gespeicherten Text damit stehen — es gibt nichts zu sperren. Eine Sperre zu behaupten, die
  //     es nicht gibt, wäre dieselbe ungedeckte Zusage, die AUFTRAG-mega22 Block F beseitigt hat.
  //   · „Original erneut auswählen" — das öffnet im Expertenformular das Übernahme-Panel. Dieses
  //     Blatt hat keines; ein Knopf, der hier nichts täte, wäre eine Fläche, die spricht, ohne etwas
  //     zu sagen.
  // Was der Mensch hier tun kann, ist genau das, was ohnehin offen steht: weiterschreiben, sichern,
  // oder über „Datei ▾ → Formular (Experten)" die Fläche betreten, die die Neubindung kann.
  if (rumpfZurueckgehalten > 0) {
    return (
      <p
        data-testid="blatt-lage"
        // WIE VIELE Originale fehlen, steht am Knoten und nicht im Satz: die eine Zeile bleibt
        // dieselbe, und ein Prüfstand kann den Befund am Wert festmachen statt am Wortlaut.
        data-anker-fehlt={rumpfZurueckgehalten}
        className="pointer-events-auto text-[13px] text-trust-crit-text"
      >
        {t("capture.anchorsMissingTitle")}
      </p>
    );
  }
  return null;
}

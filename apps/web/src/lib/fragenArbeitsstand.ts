// ================================================================================================
// PEDI 28.09.2026 · ERGÄNZUNG 1 — DIE ARBEIT AUF DER SEITE „FRAGEN" GEHT NICHT MEHR VERLOREN.
// ================================================================================================
//
// Bis hierher lebten Entwurf und Antwort der Fragenseite nur im React-Zustand von `pages/Ask.tsx`.
// Jeder Abbau der Seite nahm beides mit: das Tutorial öffnen, die Breite wechseln (`AppShell` hat
// für schmal und breit getrennte Rückgaben und montiert die Seite neu), weg- und zurücknavigieren,
// neu laden, ab- und wieder anmelden.
//
// DIE BAUFORM, und warum sie so eng ist:
//   · EIN Eintrag JE KONTO. Der Schlüssel trägt die Kontokennung aus der zuletzt beantworteten
//     Sitzungsabfrage; ohne Kennung wird weder gelesen noch geschrieben. Ein anderes Konto im
//     selben Browser liest einen anderen Schlüssel und sieht nichts. Das Abmelden löscht den
//     Eintrag bewusst NICHT — „nach erneuter Anmeldung wieder aufnehmen" ist die Zusage.
//   · Die Antwort wird so abgelegt, wie sie angezeigt wurde — mit ihren Quellen, ihrem Beleg und
//     ihrer Lücken-Id. Beim Wiederkommen wird sie aus dem Speicher gezeigt; es geht KEINE neue
//     Modellanfrage hinaus.
//   · Verwerfen heißt Löschen. Ein geleertes Feld ist ein verworfener Entwurf und wird als leer
//     gespeichert; der Knopf „Entwurf verwerfen" tut dasselbe ausdrücklich. Nichts davon kann
//     später wieder auftauchen, weil es keine zweite Ablage gibt.
//   · Jeder Speicherfehler (gesperrter Speicher, Quote voll, kaputter Eintrag) endet still in
//     „kein Arbeitsstand" — dieselbe fehlertolerante Grenze wie `persistentToggle.ts`.
//
// DOM-frei: der Speicher wird hereingereicht, damit die Regeln ohne Browser prüfbar sind.
import type {
  AnswerResult,
  Fragekontext,
  ReferenzPruefung,
  VerschlossenHinweis,
} from "../api/types";
import { SITZUNGSENDE_EVENT, lokaleEreignisse, lokalesKontoErlaubt } from "./lokaleSitzung";

type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;

const PRAEFIX = "kw.fragen.arbeitsstand.v1:";

// Ein erkannter Rechtewechsel entfernt Antwortkopien; nur eine neue Antwort darf sie ersetzen.
// Eigene Fragen und Eingaben werden getrennt erhalten.
const ungespeicherteAntwortSperren = new Set<string>();
// Nur eigene Eingaben puffern, falls ein volles/gestörtes Kontingent die bereinigte Fassung ablehnt.
const antwortfreieStaende = new Map<string, FragenArbeitsstand>();
lokaleEreignisse.addEventListener?.(SITZUNGSENDE_EVENT, (e: Event) => {
  const konto = (e as CustomEvent<unknown>).detail;
  if (typeof konto === "string") antwortfreieStaende.delete(konto);
});
lokaleEreignisse.addEventListener?.("storage", (e: Event) => {
  const key = (e as Event & { key?: string | null }).key;
  const praefix = "kw.konto-abgemeldet.v1:";
  if (key?.startsWith(praefix)) antwortfreieStaende.delete(key.slice(praefix.length));
});

/** Die zuletzt angezeigte Antwort — genau das, was die Fläche zum Zeichnen braucht. */
export interface GespeicherteAntwort {
  /** The source title and its current visibility must be read again when returning. */
  themenbezug?: { id: string; fassung: number };
  /** Bekannter Rechtewechsel: erst neue Quellenabrufe dürfen diese Antwort wieder freigeben. */
  rechtepruefungAusstehend?: true;
  /** Die Frage, zu der diese Antwort gehört. */
  frage: string;
  result: AnswerResult;
  /** Der Answer-Receipt dieses Antwortvorgangs (für „Das hat mir geholfen"). */
  receipt: string;
  verschlossen: VerschlossenHinweis[];
  gapId: string | null;
  /** Zeitpunkt der Antwort (ISO) — die Fläche nennt ihn, damit niemand sie für frisch hält. */
  angezeigtAm: string;
  /**
   * R-0293 / R-0317: die Kennung des dauerhaften Antwortbelegs DIESER Antwort — der Schlüssel zu
   * „Wie kam diese Antwort zustande?". Sie reist mit der Antwort im Stand desselben Kontos, damit
   * der Erklärweg nach Neuladen und Wiederaufnahme bleibt.
   *
   * DREI LAGEN, bewusst unterschieden:
   *   · fehlt das Feld  -> ALTBESTAND: der Eintrag stammt von vor dieser Regel; eine Kennung wurde
   *                        nie gemerkt. Die Fläche bietet dann keine Erklärung an, statt zu raten.
   *   · `null`          -> der Server hat zu dieser Antwort keinen Beleg geschrieben.
   *   · Zeichenkette    -> die Kennung des Belegs.
   */
  answerId?: string | null;
  /**
   * R-0338: die Fassung jeder herangezogenen Quelle, wie der SERVER sie zu dieser Antwort meldete
   * (`AskResponse.quellenStand`) — Grundlage des Auffrischen-Vertrags (`antwortFrische`). Eigener
   * Schlüsselname: ein früherer, nie ausgelieferter Stand legte unter `quellenStand` einen Wert aus
   * dem Browserbestand ab; der wird bewusst nicht als Serverstand gelesen.
   */
  serverQuellenStand?: QuellenStand;
  /** R-0338, Regel 4: die Fassungen, die die Fläche beim Eintreffen kannte (`beobachtungAus`). */
  beobachtet?: QuellenStand;
  /**
   * R-0305/R-1099 (Ben, Nacharbeit 10): der Fragekontext (R-1633), mit dem DIESE Antwort gestellt
   * wurde — die Zweitmeinung nach einer Wiederaufnahme fragt mit genau ihm. Drei Lesarten:
   *   · ein Objekt — mit diesem Werk/dieser Schicht/Rolle gefragt;
   *   · `null`     — ausdrücklich OHNE Kontext gefragt;
   *   · fehlt      — Altstand von vor dieser Ablage: der Kontext ist UNBEKANNT. Dann wird keine
   *                  kontextgleiche Zweitmeinung behauptet (s. `components/fragen/Zweitmeinung.tsx`).
   */
  fragekontext?: Fragekontext | null;
  /**
   * REF-02 (Ben nacharbeit-3): die Referenzprüfung GENAU DIESER Antwort und der Text je Aussage —
   * damit sie auf dem Rückweg (Fundstelle öffnen, zurück) wieder an der Antwort steht. Fehlt bei
   * Altständen und ohne Prüfdienst; dann steht ehrlich keine Prüfung.
   */
  referenzpruefung?: ReferenzPruefung;
  aussageTexte?: [string, string][];
  /**
   * REF-04 (K5, Befund nacharbeit-2): die Passage je Fundstelle DIESER Antwort (REF-01-Bindung),
   * damit der Wechsel Aussage → Fundstelle auch nach Neuaufbau der Seite (Rückweg von der Quelle,
   * Wechsel der Ansicht) die Passage zeigt. Angezeigt wird sie nur an einer vom Server mit den
   * AKTUELLEN Rechten bestätigten Prüfung (`bestaetigtFuer` in pages/Ask.tsx); eine verworfene
   * Fundstelle steht dort nicht mehr, ihre Passage also auch nicht.
   */
  fundstellenAuszuege?: [string, string][];
}

/**
 * REF-02: eine gespeicherte Referenzprüfung — nur in der Grundform gelesen (Kennung, Status,
 * Aussagen, Hinweise, Versuch). Alles andere ist „keine Prüfung", nie eine geratene.
 */
function referenzpruefungAus(roh: unknown): ReferenzPruefung | undefined {
  if (
    !istObjekt(roh) ||
    typeof roh.pruefId !== "string" ||
    (roh.status !== "geprueft" && roh.status !== "nicht_pruefbar") ||
    !Array.isArray(roh.aussagen) ||
    !Array.isArray(roh.hinweise) ||
    !istObjekt(roh.versuch) ||
    !istObjekt(roh.rollen)
  ) {
    return undefined;
  }
  return roh as unknown as ReferenzPruefung;
}

function aussageTexteAus(roh: unknown): [string, string][] | undefined {
  if (!Array.isArray(roh)) {
    return undefined;
  }
  const paare = roh.filter(
    (p): p is [string, string] =>
      Array.isArray(p) && p.length === 2 && typeof p[0] === "string" && typeof p[1] === "string",
  );
  return paare.length === roh.length ? paare : undefined;
}

/**
 * Der gespeicherte Fragekontext — streng gelesen: `null` bleibt „ohne Kontext", ein Objekt nur mit
 * Zeichenketten in `werk`/`schicht`/`rolle`, alles andere (fehlt, beschädigt) ist `undefined` =
 * UNBEKANNT. Ein beschädigter Kontext wird nie zu „ohne Kontext" umgedeutet.
 */
function fragekontextAus(roh: unknown): Fragekontext | null | undefined {
  if (roh === null) {
    return null;
  }
  if (!istObjekt(roh)) {
    return undefined;
  }
  const kontext: Fragekontext = {};
  for (const feld of ["werk", "schicht", "rolle"] as const) {
    const wert = roh[feld];
    if (wert === undefined) {
      continue;
    }
    if (typeof wert !== "string") {
      return undefined;
    }
    kontext[feld] = wert;
  }
  return kontext;
}

export interface FragenArbeitsstand {
  /** Der Text im Fragefeld, wie er zuletzt stand. Leer = kein Entwurf. */
  entwurf: string;
  fragenFaden?: string[];
  antwort: GespeicherteAntwort | null;
  /**
   * Die Startadressen (`?q=`/`?ask=1` samt Navigationskennung), die dieser Stand schon übernommen
   * hat — s. `startadresseMarke`. Öffnet eine davon die Seite erneut (Neuladen, Zurück, Vor), ist
   * sie verbraucht: dann gewinnt der Stand, und es wird nicht noch einmal gefragt.
   *
   * Ben R2, F2/F3: bis Runde 2 stand hier nur die ZULETZT übernommene Marke. Lag dazwischen eine
   * zweite Startadresse, galt die ältere beim Zurückgehen wieder als neu — sie holte einen
   * verworfenen Entwurf zurück und fragte das Modell ein zweites Mal. Deshalb eine Liste.
   *
   * Ben R3, F2/F3: Runde 3 begrenzte die Liste auf 50 Marken. Nach der 51. Startadresse galt die
   * erste wieder als neu — mit denselben beiden Folgen. Ein Verlaufseintrag behält seine Kennung,
   * solange es ihn gibt; eine Grenze, ab der er „vergessen" werden darf, gibt es nicht. Die Liste
   * ist deshalb UNBEGRENZT. Eine Marke ist rund 25 Zeichen lang (Kennung, Antwortwunsch, Prüfwert —
   * kein Fragetext); selbst tausende Startadressen bleiben weit unter der Speichergrenze, und
   * scheitert das Schreiben doch, greift dieselbe stille Grenze wie bei jedem Speicherfehler.
   */
  startadressen: string[];
  /**
   * produkt:20261010:fragen-pruefen-einstieg (K2, Ben Nacharbeit 3): die AKTUELLE Auswahl
   * „Ich frage für" (R-1633) — begonnen, aber noch mit keiner Frage gesendet. Sie ist bewusst
   * getrennt von `antwort.fragekontext`: der gehört zur stehenden Antwort und ändert sich nicht,
   * wenn die Auswahl danach geändert wird. Fehlt = nichts gewählt.
   */
  fragekontext?: Fragekontext;
  /** Dieselbe Zusage für die begonnenen Szenarioangaben „Was wäre, wenn …" (R-1628). */
  szenario?: Szenario;
}

/** Die drei Eingaben der Gegenüberstellung „Was wäre, wenn …" (`components/Bedingungswechsel.tsx`). */
export interface Szenario {
  bisher: string;
  neu: string;
  thema: string;
}

export const LEERES_SZENARIO: Szenario = { bisher: "", neu: "", thema: "" };

/** Trägt die Auswahl „Ich frage für" mindestens eine nicht leere Angabe? */
export function kontextGesetzt(kontext: Fragekontext | undefined): kontext is Fragekontext {
  return [kontext?.werk, kontext?.schicht, kontext?.rolle].some(
    (teil) => typeof teil === "string" && teil.trim() !== "",
  );
}

/** Trägt das Szenario mindestens eine nicht leere Eingabe? */
export function szenarioGesetzt(szenario: Szenario | undefined): szenario is Szenario {
  return [szenario?.bisher, szenario?.neu, szenario?.thema].some(
    (teil) => typeof teil === "string" && teil.trim() !== "",
  );
}

/** Die gespeicherte aktuelle Auswahl — nur mit Inhalt, sonst `undefined` (= nichts gewählt). */
function kontextAuswahlAus(roh: unknown): Fragekontext | undefined {
  const kontext = fragekontextAus(roh);
  return kontext && kontextGesetzt(kontext) ? kontext : undefined;
}

function szenarioAus(roh: unknown): Szenario | undefined {
  if (!istObjekt(roh)) {
    return undefined;
  }
  const { bisher, neu, thema } = roh;
  if (typeof bisher !== "string" || typeof neu !== "string" || typeof thema !== "string") {
    return undefined;
  }
  const szenario = { bisher, neu, thema };
  return szenarioGesetzt(szenario) ? szenario : undefined;
}

/**
 * Der Browserspeicher — oder `undefined`, wenn es keinen gibt oder schon das Ermitteln wirft
 * (gesperrter Speicher, `SecurityError`). Dieselbe Grenze wie `safeLocalStorage`, nur mit
 * `removeItem`, weil Verwerfen hier Löschen heißt.
 */
export function fragenSpeicher(): StorageLike | undefined {
  try {
    const holder = globalThis as unknown as { localStorage?: StorageLike };
    return holder.localStorage ?? undefined;
  } catch {
    return undefined;
  }
}

function arbeitsstandSchluessel(konto: string): string {
  return `${PRAEFIX}${konto}`;
}

function istObjekt(wert: unknown): wert is Record<string, unknown> {
  return typeof wert === "object" && wert !== null && !Array.isArray(wert);
}

function antwortAus(roh: unknown): GespeicherteAntwort | null {
  if (!istObjekt(roh)) {
    return null;
  }
  const { frage, result, receipt, verschlossen, gapId, angezeigtAm, answerId } = roh;
  // R-0293: eine VORHANDENE Kennung muss eine Kennung oder `null` sein; ein anderer Wert ist ein
  // beschädigter Eintrag. Eine FEHLENDE ist Altbestand und kein Fehler.
  const kennungGueltig =
    !("answerId" in roh) ||
    answerId === null ||
    (typeof answerId === "string" && answerId.trim() !== "");
  const fragekontext = fragekontextAus(roh.fragekontext);
  if (
    !kennungGueltig ||
    typeof frage !== "string" ||
    frage.trim() === "" ||
    !istObjekt(result) ||
    typeof result.answered !== "boolean" ||
    !Array.isArray(result.sources) ||
    typeof receipt !== "string" ||
    !Array.isArray(verschlossen) ||
    !(gapId === null || typeof gapId === "string") ||
    typeof angezeigtAm !== "string" ||
    Number.isNaN(Date.parse(angezeigtAm))
  ) {
    return null;
  }
  const serverQuellenStand = quellenStandLesen(roh.serverQuellenStand);
  const beobachtet = quellenStandLesen(roh.beobachtet);
  const referenzpruefung = referenzpruefungAus(roh.referenzpruefung);
  const aussageTexte = aussageTexteAus(roh.aussageTexte);
  // REF-04: dieselbe strenge Lesart wie die Aussagetexte — beschädigt heißt „keine Passagen".
  const fundstellenAuszuege = aussageTexteAus(roh.fundstellenAuszuege);
  const bezug = roh.themenbezug;
  const themenbezug =
    !result.answered &&
    istObjekt(bezug) &&
    typeof bezug.id === "string" &&
    /^[\w-]{1,128}$/u.test(bezug.id) &&
    typeof bezug.fassung === "number" &&
    Number.isSafeInteger(bezug.fassung) &&
    bezug.fassung > 0
      ? { id: bezug.id, fassung: bezug.fassung }
      : undefined;
  return {
    frage,
    ...(themenbezug ? { themenbezug } : {}),
    ...(roh.rechtepruefungAusstehend === true ? { rechtepruefungAusstehend: true } : {}),
    result: result as unknown as AnswerResult,
    receipt,
    verschlossen: verschlossen as VerschlossenHinweis[],
    gapId,
    angezeigtAm,
    // Altbestand bleibt Altbestand: ohne Feld im Speicher entsteht hier auch keins.
    ...("answerId" in roh ? { answerId: answerId as string | null } : {}),
    ...(serverQuellenStand ? { serverQuellenStand } : {}),
    ...(beobachtet ? { beobachtet } : {}),
    // Fehlt oder beschädigt: das Feld fehlt auch hier — „unbekannt" hat genau eine Darstellung.
    ...(fragekontext === undefined ? {} : { fragekontext }),
    ...(referenzpruefung ? { referenzpruefung } : {}),
    ...(aussageTexte ? { aussageTexte } : {}),
    ...(fundstellenAuszuege ? { fundstellenAuszuege } : {}),
  };
}

// Ein beschädigter Stand ist KEIN Grund, die Antwort zu verwerfen — er ist dann bloss unbekannt,
// und es gilt Regel 4 des Auffrischen-Vertrags (wie für einen Eintrag von vor diesem Feld).
function quellenStandLesen(roh: unknown): QuellenStand | undefined {
  if (!istObjekt(roh)) {
    return undefined;
  }
  const eintraege = Object.entries(roh);
  return eintraege.every(([, v]) => typeof v === "number" && Number.isInteger(v))
    ? (Object.fromEntries(eintraege) as QuellenStand)
    : undefined;
}

// ================================================================================================
// R-0338 (Aufnahme gesamt-suchindex-aktualitaet) — DER AUFFRISCHEN-VERTRAG DER FRAGENSEITE.
// ================================================================================================
//
// Ändert sich Wissen, zeigt Klara nicht weiter den alten Stand. WANN NEU GELADEN WIRD:
//   1 Jede gestellte Frage — auch dieselbe noch einmal — holt die Antwort neu vom Server. Der liest
//     die Suchprojektion, die im selben Schreibvorgang wie jede Überarbeitung entsteht; eine
//     ersetzte, zurückgezogene oder aufgegangene Fassung ist dort kein Kandidat.
//   2 Eine STEHENDE Antwort (wiederaufgenommen oder eben angekommen) wird nie von selbst neu
//     erzeugt — es geht ohne Absenden keine Modellanfrage hinaus (Ergänzung 1). Sie wird aber gegen
//     den Bestand geprüft, sooft der neu geladen ist (Öffnen der Seite, Fensterfokus, Auffrischung
//     nach einer Änderung): hat sich eine ihrer Quellen seither geändert, ist sie ÜBERHOLT und wird
//     nicht mehr gezeigt. Die Fläche sagt das und bietet „Neu fragen" an.
//   3 MIT QUELLENSTAND. Der Stand kommt vom SERVER (`AskResponse.quellenStand`): die Fassungen, die
//     die Antwort tatsächlich gelesen hat — nicht der Browserbestand von eben (Ben, Nacharbeit 3).
//     Überholt ist sie, sobald eine Quelle im Bestand fehlt (Papierkorb, nicht mehr sichtbar — etwa
//     nach einer Heraufstufung), aufgegangen ist oder eine NEUERE Fassung trägt. Kennt der Browser
//     nur eine ÄLTERE Fassung als die Antwort, ist sein Bestand der veraltete, nicht die Antwort.
//   4 OHNE BELASTBAREN QUELLENSTAND (Altbestand, ein älterer Server, eine Quelle fehlt im Stand)
//     bleibt die Antwort nicht unbegrenzt stehen. Überholt ist sie, sobald eine Quelle fehlt oder
//     aufgegangen ist — und für jede Quelle sonst:
//       · kannte die Fläche sie beim Eintreffen der Antwort (`beobachtet`), sobald sie seither eine
//         neuere Fassung trägt. Das ist KEINE Aussage darüber, was die Antwort gelesen hat, nur eine
//         Untergrenze: was danach kam, kam nach der Antwort;
//       · sonst nach ihrem Verlauf: eine Änderung NACH dem Zeitpunkt der Antwort — oder es lässt
//         sich gar nicht sagen (kein lesbarer Zeitpunkt, eine spätere Fassung ohne Verlauf);
//       · eine Quelle, die die Fläche beim Eintreffen nicht kannte und die im Bestand fehlt, gilt
//         nur bis zum nächsten erfolgreichen Laden des Bestands NACH der Antwort als unauffällig;
//         fehlt sie dann noch, ist die Antwort überholt (Ben, Nacharbeit 5).
//     Im Zweifel also „Neu fragen", nie still der alte Stand.
//   5 Ohne geladenen Bestand ist die Antwort UNGEPRÜFT: sie bleibt mit ihrem Zeitpunkt stehen —
//     der Bestand lädt mit der Seite, das ist ein Augenblick und kein Dauerzustand.

/** Die Fassung jeder herangezogenen Quelle, wie die Antwort sie gelesen hat. */
export type QuellenStand = Record<string, number>;

export type AntwortFrische = "aktuell" | "ueberholt" | "ungeprueft";

/** Was die Regel vom Bestand braucht — genau die Felder, die eine Änderung verraten. */
export interface QuellenBestandEintrag {
  id: string;
  version: number;
  mergedInto?: unknown;
  /** Der Änderungsverlauf (Fassung + Zeitpunkt) — für Antworten ohne Quellenstand (Regel 4). */
  history?: readonly { version: number; at: string }[];
}

/**
 * Den Quellenstand einer eben angekommenen Antwort festhalten — aus dem, was der SERVER zu dieser
 * Antwort meldet. `undefined`, wenn er keinen oder einen unvollständigen Stand meldet: dann gibt es
 * keinen Stand, für den die Fläche bürgen könnte, und es gilt Regel 4.
 */
export function quellenStandAus(
  quellen: readonly string[],
  vomServer: Readonly<Record<string, unknown>> | undefined,
): QuellenStand | undefined {
  if (!vomServer) {
    return undefined;
  }
  const stand: QuellenStand = {};
  for (const id of quellen) {
    const fassung = vomServer[id];
    if (typeof fassung !== "number" || !Number.isInteger(fassung)) {
      return undefined;
    }
    stand[id] = fassung;
  }
  return stand;
}

/**
 * Regel 4, erster Spiegelstrich: die Fassungen, die die FLÄCHE beim Eintreffen der Antwort von
 * ihren Quellen kannte — nur die, die sie kannte. Ohne geladenen Bestand leer.
 */
export function beobachtungAus(
  quellen: readonly string[],
  bestand: readonly QuellenBestandEintrag[] | undefined,
): QuellenStand {
  const nachId = new Map((bestand ?? []).map((ko) => [ko.id, ko]));
  const beobachtet: QuellenStand = {};
  for (const id of quellen) {
    const ko = nachId.get(id);
    if (ko) {
      beobachtet[id] = ko.version;
    }
  }
  return beobachtet;
}

/** Die Antwort, wie die Regel sie sieht: Quellen, Serverstand, Beobachtung, Zeitpunkt. */
export interface StehendeAntwort {
  quellen: readonly string[];
  stand: QuellenStand | undefined;
  beobachtet?: QuellenStand | undefined;
  am: string | null;
}

/**
 * Regeln 3–5 des Vertrags (oben). `bestandGeladenAm` ist der Zeitpunkt (ms), zu dem `bestand`
 * zuletzt erfolgreich geladen wurde — er entscheidet über die eine Ausnahme in Regel 4.
 */
export function antwortFrische(
  antwort: StehendeAntwort,
  bestand: readonly QuellenBestandEintrag[] | undefined,
  bestandGeladenAm?: number,
): AntwortFrische {
  if (!bestand) {
    return "ungeprueft";
  }
  const nachId = new Map(bestand.map((ko) => [ko.id, ko]));
  const { stand } = antwort;
  if (stand) {
    for (const [id, fassung] of Object.entries(stand)) {
      const ko = nachId.get(id);
      if (!ko || ko.mergedInto || ko.version > fassung) {
        return "ueberholt";
      }
    }
    return "aktuell";
  }
  if (antwort.quellen.length === 0) {
    // Ohne Quelle gibt es nichts, das sich ändern könnte — wie bisher mit Zeitpunkt.
    return "ungeprueft";
  }
  const am = antwort.am === null ? Number.NaN : Date.parse(antwort.am);
  for (const id of antwort.quellen) {
    const ko = nachId.get(id);
    const gesehen = antwort.beobachtet?.[id];
    if (!ko) {
      // Fehlte die Quelle der Fläche schon beim Eintreffen, belegt ihr Fehlen nur so lange keine
      // Änderung, wie der Bestand noch der von damals sein KANN. Ben, Nacharbeit 5: diese Ausnahme
      // ist nicht dauerhaft — ist der Bestand NACH der Antwort erfolgreich neu geladen und fehlt
      // die Quelle weiterhin, gibt es keinen Beleg mehr für ihre Aktualität: „Neu fragen".
      // Ohne Beobachtung (Altbestand) ist Fehlen ohnehin der sichere Grund.
      const nachDerAntwortGeladen =
        bestandGeladenAm !== undefined && !Number.isNaN(am) && bestandGeladenAm > am;
      if (antwort.beobachtet && gesehen === undefined && !nachDerAntwortGeladen) {
        continue;
      }
      return "ueberholt";
    }
    if (ko.mergedInto) {
      return "ueberholt";
    }
    if (gesehen !== undefined ? ko.version > gesehen : seitherGeaendert(ko, am)) {
      return "ueberholt";
    }
  }
  return "ungeprueft";
}

/** Regel 4: hat sich die Quelle nach `am` geändert — oder lässt sich das nicht ausschliessen? */
function seitherGeaendert(ko: QuellenBestandEintrag, am: number): boolean {
  if (Number.isNaN(am)) {
    return true;
  }
  const verlauf = ko.history ?? [];
  if (verlauf.length === 0) {
    // Ohne Verlauf ist nur die Erstfassung sicher unverändert.
    return ko.version > 1;
  }
  return verlauf.some((eintrag) => {
    const zeit = Date.parse(eintrag.at);
    return Number.isNaN(zeit) || zeit > am;
  });
}

/**
 * Den Arbeitsstand EINES Kontos lesen. `null` heißt „nichts wiederaufzunehmen" — ohne Konto, ohne
 * Speicher, ohne Eintrag, bei beschädigtem Eintrag und bei einem Eintrag ohne Inhalt.
 */
export function arbeitsstandLesen(
  storage: StorageLike | undefined,
  konto: string | null,
): FragenArbeitsstand | null {
  if (!storage || !konto || !lokalesKontoErlaubt(konto)) {
    return null;
  }
  const bereinigt = antwortfreieStaende.get(konto);
  if (bereinigt) return bereinigt;
  try {
    const roh = storage.getItem(arbeitsstandSchluessel(konto));
    if (roh === null) {
      return null;
    }
    const wert: unknown = JSON.parse(roh);
    if (!istObjekt(wert) || typeof wert.entwurf !== "string") {
      return null;
    }
    const gelesen = antwortAus(wert.antwort);
    const legacyEntzug = gelesen?.rechtepruefungAusstehend === true;
    const antwort: GespeicherteAntwort | null =
      legacyEntzug || ungespeicherteAntwortSperren.has(konto) ? null : gelesen;
    // Runde-2-Einträge trugen EINE Marke unter `startfrage` — sie wird übernommen, nicht verloren.
    const startadressen = Array.isArray(wert.startadressen)
      ? wert.startadressen.filter((m): m is string => typeof m === "string")
      : typeof wert.startfrage === "string"
        ? [wert.startfrage]
        : [];
    const fragenFaden = Array.isArray(wert.fragenFaden)
      ? wert.fragenFaden.filter((f): f is string => typeof f === "string").slice(-3)
      : [];
    const fragekontext = kontextAuswahlAus(wert.fragekontext);
    const szenario = szenarioAus(wert.szenario);
    if (
      wert.entwurf.trim() === "" &&
      antwort === null &&
      startadressen.length === 0 &&
      fragenFaden.length === 0 &&
      !legacyEntzug &&
      !fragekontext &&
      !szenario
    ) {
      return null;
    }
    const stand: FragenArbeitsstand = {
      entwurf: wert.entwurf,
      antwort,
      startadressen,
      ...(fragenFaden.length ? { fragenFaden } : {}),
      ...(fragekontext ? { fragekontext } : {}),
      ...(szenario ? { szenario } : {}),
    };
    if (legacyEntzug) {
      ungespeicherteAntwortSperren.add(konto);
      const fragen = stand.fragenFaden ?? (gelesen?.frage ? [gelesen.frage] : []);
      const sauber = { ...stand, ...(fragen.length ? { fragenFaden: fragen } : {}) };
      arbeitsstandSchreiben(storage, konto, sauber);
      return sauber;
    }
    return stand;
  } catch {
    return null;
  }
}

/** Nur der tatsächlich erkannte Wechsel markiert den vorhandenen eigenen Antwortstand. */
export function merkeAntwortRechtewechsel(
  storage: StorageLike | undefined,
  konto: string | null,
): void {
  if (konto === null) return;
  const stand = arbeitsstandLesen(storage, konto);
  ungespeicherteAntwortSperren.add(konto);
  if (!stand) return;
  arbeitsstandSchreiben(storage, konto, {
    ...stand,
    antwort: null,
    fragenFaden: stand.fragenFaden ?? (stand.antwort?.frage ? [stand.antwort.frage] : []),
  });
}

/**
 * Den Arbeitsstand EINES Kontos schreiben. Ein leerer Stand (kein Entwurf, keine Antwort, keine
 * verbrauchte Startadresse) löscht den Eintrag — es bleibt nichts liegen, was niemand mehr braucht.
 * Die Startadresse allein hält den Eintrag: sonst käme ein bewusst geleertes Feld beim Neuladen
 * derselben Adresse mit der Startfrage wieder.
 */
export function arbeitsstandSchreiben(
  storage: StorageLike | undefined,
  konto: string | null,
  stand: FragenArbeitsstand,
): void {
  if (konto === null || !lokalesKontoErlaubt(konto)) return;
  const gesperrt = ungespeicherteAntwortSperren.has(konto);
  const fragenFaden = stand.fragenFaden ?? (stand.antwort?.frage ? [stand.antwort.frage] : []);
  const sauber = gesperrt
    ? { ...stand, antwort: null, ...(fragenFaden.length ? { fragenFaden } : {}) }
    : stand;
  if (gesperrt) antwortfreieStaende.set(konto, sauber);
  if (!schreibversuch(storage, konto, sauber) && gesperrt) {
    // Ein alter Klartext darf nach dem Entzug auch bei einem Schreibfehler nicht liegen bleiben.
    storage?.removeItem(arbeitsstandSchluessel(konto));
  }
}

function schreibversuch(
  storage: StorageLike | undefined,
  konto: string | null,
  stand: FragenArbeitsstand,
): boolean {
  if (!storage || !konto) {
    return false;
  }
  try {
    const schluessel = arbeitsstandSchluessel(konto);
    const { fragekontext, szenario, ...rest } = stand;
    const mitKontext = kontextGesetzt(fragekontext);
    const mitSzenario = szenarioGesetzt(szenario);
    if (
      rest.entwurf.trim() === "" &&
      rest.antwort === null &&
      rest.startadressen.length === 0 &&
      (rest.fragenFaden?.length ?? 0) === 0 &&
      !mitKontext &&
      !mitSzenario
    ) {
      storage.removeItem(schluessel);
      return true;
    }
    // Leere Auswahl und leeres Szenario werden nicht abgelegt — „nichts gewählt" hat genau eine
    // Darstellung (das Feld fehlt).
    storage.setItem(
      schluessel,
      JSON.stringify({
        ...rest,
        ...(mitKontext ? { fragekontext } : {}),
        ...(mitSzenario ? { szenario } : {}),
      }),
    );
    return true;
  } catch {
    // Speicher voll/verweigert → der Stand lebt dann nur in dieser Sitzung.
    return false;
  }
}

/**
 * Ist der Entwurf etwas, das NOCH NICHT gesendet wurde? Ein Feld, in dem genau die beantwortete
 * Frage steht, ist kein offener Entwurf — sonst hieße jede Rückkehr „du hast etwas angefangen".
 */
function offenerEntwurf(stand: FragenArbeitsstand): boolean {
  const entwurf = stand.entwurf.trim();
  return entwurf !== "" && entwurf !== stand.antwort?.frage.trim();
}

/** Was beim Wiederkommen aufgenommen wurde — die Grundlage des sichtbaren Hinweises. */
export interface Wiederaufnahme {
  /** Ein ungesendeter Entwurf steht wieder im Feld. */
  entwurf: boolean;
  /** Zeitpunkt der wieder angezeigten Antwort; `null`, wenn keine aufgenommen wurde. */
  antwortAm: string | null;
}

/**
 * Den Hinweis aus dem gelesenen Stand ableiten. Kam eine Startfrage über die Adresse (`?q=`),
 * steht SIE im Feld und nicht der Entwurf — dann wird auch kein Entwurf angekündigt.
 */
export function wiederaufnahmeAus(
  stand: FragenArbeitsstand | null,
  startfrageAusAdresse: boolean,
): Wiederaufnahme | null {
  if (stand === null) {
    return null;
  }
  const entwurf = !startfrageAusAdresse && offenerEntwurf(stand);
  const antwortAm = stand.antwort?.angezeigtAm ?? null;
  return entwurf || antwortAm !== null ? { entwurf, antwortAm } : null;
}

/**
 * Die Marke einer Startadresse: Navigationskennung + Startfrage + Antwortwunsch — oder `null`, wenn
 * die Adresse keine Startfrage trägt.
 *
 * WARUM DIE NAVIGATIONSKENNUNG (`location.key`) DAZUGEHÖRT: Jeder neue Weg auf die Seite (Link,
 * Enter auf Start, Suche) erzeugt eine neue Kennung — die Startfrage gilt dann, auch wenn sie
 * wörtlich dieselbe ist wie beim letzten Mal. Neuladen und Zurück behalten die Kennung — dann ist
 * es DIESELBE Adresse, sie wurde schon übernommen, und der gespeicherte Stand gewinnt.
 */
/**
 * Eine Marke der Liste der übernommenen Startadressen hinzufügen: ohne Doppel, die jüngste zuletzt,
 * ohne Obergrenze (s. `FragenArbeitsstand.startadressen`). Ohne Marke bleibt die Liste, wie sie ist.
 */
export function startadresseMerken(liste: readonly string[], marke: string | null): string[] {
  if (marke === null) {
    return [...liste];
  }
  return [...liste.filter((m) => m !== marke), marke];
}

export function startadresseMarke(
  navigationsKennung: string,
  startfrage: string | null,
  autoFrage: boolean,
): string | null {
  return startfrage === null
    ? null
    : `${navigationsKennung}:${autoFrage ? "1" : "0"}:${pruefwert(startfrage)}`;
}

/**
 * Die Marke trägt die Startfrage NICHT im Klartext, sondern als Prüfwert (FNV-1a, 32 Bit): Sie
 * bleibt auch nach „Entwurf verwerfen" im Speicher stehen, und dort soll dann kein Fragetext mehr
 * liegen (Datenschutzerklärung Abschnitt 4, `s4.p8`: „Ein verworfener Entwurf wird sofort
 * entfernt"). Für die einzige Frage, die sie beantwortet — „ist das dieselbe Adresse?" —, reicht
 * die Gleichheit des Prüfwerts.
 */
function pruefwert(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16);
}

/**
 * Ben R1, F8: Der Antwortbeleg (Receipt) gilt auf dem Server 30 Minuten
 * (`services/ask/src/receipt.ts`, `ANSWER_RECEIPT_TTL_MS`). Die Fläche rechnet mit einer Minute
 * Abstand, damit ein Klick kurz vor Ablauf nicht erst am Server scheitert. Gemessen wird ab dem
 * Zeitpunkt, zu dem die Antwort ankam — der Beleg entstand unmittelbar davor.
 */
const BELEG_GUELTIG_MS = 29 * 60_000;

/** Kann „Hat geholfen" mit dem Beleg dieser Antwort noch angenommen werden? */
export function belegNochGueltig(
  receipt: string,
  antwortAm: string | null,
  jetztMs: number,
): boolean {
  if (receipt === "" || antwortAm === null) {
    return false;
  }
  const am = Date.parse(antwortAm);
  return !Number.isNaN(am) && jetztMs - am < BELEG_GUELTIG_MS;
}

export function bestaetigeNeueAntwort(konto: string | null): void {
  if (konto !== null && lokalesKontoErlaubt(konto)) {
    ungespeicherteAntwortSperren.delete(konto);
    antwortfreieStaende.delete(konto);
  }
}

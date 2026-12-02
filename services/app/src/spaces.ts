import type { Pool } from "pg";
import type { Role } from "../../auth";
import { PRODUKTWISSEN_SPACE } from "../../knowledge-object/src/produktwissen-space";
import { can } from "../../rbac";
import type { Bereichsmarken } from "./firmenbereich";

// ================================================================================================
// SPACES — ARBEITSRÄUME MIT ZWECK, MITGLIEDERN, VERANTWORTLICHKEIT UND RECHTEN.
// ================================================================================================
//
// Auftrag `produkt:20261007:spaces`. Ein Space ist KEIN Ordner: er hat keine Unterordner und
// enthält keine Kopien. Ein Wissensobjekt nennt höchstens EINEN führenden Space (`spaceId` am
// Objekt); dieser bestimmt, wer das Objekt sehen darf. Tags und die gespeicherten Ansichten eines
// Space zeigen dasselbe Objekt (dieselbe Kennung, dieselbe Fassung) an weiteren Stellen — sie
// geben nie mehr Sicht, als der führende Space und die Vertraulichkeitsstufe erlauben.
//
// DIE RECHTEREGEL wird hier nur als DATUM erhoben (`lesbareSpaces`). Angewendet wird sie an der
// einen bestehenden Stelle `services/app/src/sichtbarkeit.ts` (`darfSehen` und SQL-Trim) — so gilt
// sie für Detailabruf, Liste, Suche, Vorschau, Anhänge und Klara gleich.
//
// ZWEI VERANTWORTUNGEN, BEWUSST GETRENNT:
//   · `verantwortlich` am Space — wer den Arbeitsraum führt (Zweck, Mitglieder, Zugang).
//   · `ownership.owner` am Wissensobjekt (`knowledge-object/src/ownership.ts`) — wer für den
//     einzelnen Inhalt geradesteht. Ein Spacewechsel ändert diese Angabe nicht.

export const SPACE_ZUGAENGE = ["alle", "mitglieder"] as const;
export type SpaceZugang = (typeof SPACE_ZUGAENGE)[number];

export const SPACE_RECHTE = ["lesen", "schreiben"] as const;
export type SpaceRecht = (typeof SPACE_RECHTE)[number];

export interface SpaceMitglied {
  nutzer: string;
  recht: SpaceRecht;
}

/**
 * produkt:20261009:admin-teams — ein Team als Mitgliedschaftsweg: jedes AKTIVE Mitglied des Teams
 * hat in diesem Space das genannte Recht. Gespeichert wird nur die Bindung, nie eine Kopie der
 * Mitglieder; wer im Team ist, steht allein am Team (`teams.ts`).
 */
export interface SpaceTeam {
  team: string;
  recht: SpaceRecht;
}

/**
 * Eine aus einem Team ABGELEITETE Mitgliedschaft — erhoben beim Lesen aus dem aktuellen Teamstand
 * (`teams.ts`, `TeamAufloesendeSpaces`), nie gespeichert. Ein archiviertes Team trägt keine bei.
 */
export interface SpaceTeamMitglied {
  nutzer: string;
  recht: SpaceRecht;
  team: string;
}

/** Eine gespeicherte Ansicht: alle für den Betrachter sichtbaren Objekte mit diesem Tag. */
export interface SpaceAnsicht {
  id: string;
  name: string;
  tag: string;
}

// ================================================================================================
// aufnahme:20260922:gesamt-wissensprojekte — DER FIRMENFILTER ALS KONTEXT EINES SPACE.
// ================================================================================================
//
// Pedis Entscheidung (Frage 51, 11.10.2026): „Firmenfilter als serverseitig berechtigter Firmen-/
// Partner-/öffentlicher Kontext“ — eigene Firmeninstanz, ausdrücklich erlaubte Partnerbereiche und
// öffentliche Quellen klar unterscheiden. Ausgearbeitet am bestehenden Space:
//   · `firma`       — Inhalte der eigenen Firmeninstanz. Vorgabe; auch jeder Space ohne Angabe und
//                     jeder Artikel ohne Space gehört hierher. Zugang wie bisher frei wählbar.
//   · `partner`     — ein Bereich für EINEN benannten Partner (`partner`). Nur AUSDRÜCKLICH
//                     berechtigte Konten (Mitglieder, Zuständige) lesen ihn: Zugang `alle` ist
//                     unzulässig. Kein Rollen-Durchgriff (dieselbe Regel wie jeder geschlossene Space).
//   · `oeffentlich` — öffentliche Quellen. Für alle mit Leserecht offen: Zugang `mitglieder` ist
//                     unzulässig, sonst wäre „öffentlich“ eine falsche Auskunft.
// Die Sicht entscheidet weiterhin allein `darfSehen` (`../sichtbarkeit`) über den führenden Space;
// der Kontext ist die Einordnung, nach der gefiltert wird, und legt die zulässigen Zugänge fest.
export const SPACE_KONTEXTE = ["firma", "partner", "oeffentlich"] as const;
export type SpaceKontext = (typeof SPACE_KONTEXTE)[number];

export interface SpaceEingabe {
  name: string;
  zweck: string;
  /** Spacezuständigkeit — eine Konto-Kennung. */
  verantwortlich: string;
  /** `alle`: jeder mit Leserecht sieht die Inhalte; `mitglieder`: nur Mitglieder und Zuständige. */
  zugang: SpaceZugang;
  mitglieder: SpaceMitglied[];
  ansichten: SpaceAnsicht[];
  /** Teams als Mitgliedschaftsweg. Fehlt in Fassungen von vor den Teams — dann gibt es keine. */
  teams?: SpaceTeam[];
  /** Abgeleitet aus `teams` und dem aktuellen Teamstand; nie Teil einer gespeicherten Fassung. */
  teamMitglieder?: SpaceTeamMitglied[];
  /**
   * produkt:20261007:spaces:admin-20261009 (ADMIN-07) — eine OPTIONALE, flache Gruppierung für die
   * Verwaltungsübersicht (z. B. „Produktion"). Sie ist ein Etikett, KEIN Elternordner: sie trägt
   * keine Rechte, keine Inhalte und keine Unterebenen.
   */
  gruppe?: string;
  /** Die Spaceregeln in Worten: was hineingehört, wie gepflegt wird. Rechte stehen NICHT hier. */
  regeln?: string;
  /** Der Firmenkontext; fehlt er (Fassungen vor diesem Auftrag), gilt `firma`. */
  kontext?: SpaceKontext;
  /**
   * Nur bei `kontext: "partner"`: der Name des Partners. produkt:20261011:peter-p14 liest daraus
   * die freigegebenen PARTNERBEREICHE des Firmenfilters (`partnerbereiche`, `firmenbereich.ts`) —
   * eine Einordnung, KEIN Recht: wer die Inhalte lesen darf, entscheiden Zugang und Mitglieder.
   */
  partner?: string;
  /**
   * produkt:20261011:peter-p14 (Bens Befund 3, Nacharbeit 5) — das ausdrücklich vergebene,
   * BEREICHSGEBUNDENE EXISTENZRECHT (Peters Antwort 25: „Existenzhinweise nur mit ausdrücklichem
   * Recht; sonst allgemeine Meldung unabhängig von geheimen Treffern"). Konto-Kennungen, die
   * erfahren dürfen, DASS es in diesem Space zu ihrer Suche passendes Wissen gibt — ohne Titel,
   * Inhalt, Zahl oder Kennung (`existenzhinweis.ts`). Es ist KEIN Leserecht und öffnet nichts;
   * wer die Inhalte lesen darf, entscheiden weiter Zugang und Mitglieder. Fehlt das Feld: niemand.
   */
  existenz?: string[];
}

/**
 * Der Kontext eines Space — `firma`, wenn eine ältere Fassung keinen trägt. Eine Fassung aus den
 * P14-Kandidaten vor der Zusammenführung trägt nur den Partnernamen (ohne `kontext`): sie war als
 * Partnerbereich angelegt und bleibt es.
 */
export function kontextVon(space: Pick<SpaceEingabe, "kontext" | "partner">): SpaceKontext {
  return space.kontext ?? (space.partner ? "partner" : "firma");
}

/**
 * ADMIN-09 (produkt:20261009:admin-freigaberegeln): eine Vertretung — `durch` prüft an Stelle von
 * `fuer`, wenn dessen Prüfaufgabe überfällig oder das Konto nicht aktiv ist.
 */
export interface FreigabeVertretung {
  fuer: string;
  durch: string;
}

/**
 * ADMIN-09: die Freigaberegel eines Space. Die Regeln dazu (zulässige Werte, Prüferkreis,
 * Selbstprüfung, Frist) stehen in `freigaberegeln.ts`; hier steht nur die gespeicherte Form.
 */
export interface FreigabeRegel {
  /** Mindestzahl grüner Zustimmungen der aktuellen Fassung (1–5). */
  zustimmungen: number;
  /** Prüfergruppe: einzelne Konten. Leer zusammen mit `prueferTeams`: alle mit Prüfrecht. */
  pruefer: string[];
  /** Prüfergruppe: Teams (ihre aktiven Mitglieder). */
  prueferTeams: string[];
  /** Frist einer Prüfaufgabe in Tagen ab Zuweisung — `null`: keine Frist. */
  fristTage: number | null;
  vertretungen: FreigabeVertretung[];
}

/**
 * ADMIN-07: was eine Fassung gegenüber der vorigen getan hat — für den Verlauf nach Reload.
 * ADMIN-09 (produkt:20261009:admin-freigaberegeln): `freigaberegel` — nur die Freigaberegel hat sich
 * geändert (`freigaberegeln-routes.ts`); Mitglieder, Zugang und Spaceregeln sind unverändert.
 */
export type SpaceVorgang =
  | "angelegt"
  | "geaendert"
  | "archiviert"
  | "wiederaufgenommen"
  | "freigaberegel";

/** Eine gespeicherte, unveränderliche Fassung eines Space. */
export interface SpaceFassung extends SpaceEingabe {
  id: string;
  version: number;
  angelegtVon: string;
  angelegtAm: string;
  geaendertVon: string;
  geaendertAm: string;
  /**
   * aufnahme:20260922:gesamt-wissensprojekte — gesetzt nur an der LETZTEN Fassung eines gelöschten
   * Space (Löschvermerk). Die Fassungen davor bleiben unverändert stehen; `aktuelle()` führt einen
   * so vermerkten Space nicht mehr.
   */
  geloeschtAm?: string;
  /**
   * ADMIN-07: archiviert — Inhalte bleiben für die bisherigen Leser lesbar, aber nichts wird mehr
   * hinein- oder herausbewegt und der Space wird nicht mehr gepflegt, bis er wiederaufgenommen
   * ist. Fehlt in Fassungen von vor ADMIN-07: dann aktiv.
   */
  archiviert?: boolean;
  /** Fehlt in Fassungen von vor ADMIN-07; Version 1 gilt dann als „angelegt", jede weitere als „geaendert". */
  vorgang?: SpaceVorgang;
  /** Pflicht beim Archivieren und Wiederaufnehmen: warum — damit nichts still verschwindet. */
  begruendung?: string;
  /**
   * ADMIN-09: die Freigaberegel dieses Space — Prüfergruppe, erforderliche Zustimmungen, Frist und
   * Vertretung. Fehlt sie, gilt die bestehende Regel ohne Space-Zusatz (jede Person mit
   * `ko.validate`, Standard-Prüferanzahl). Gepflegt nur über `freigaberegeln-routes.ts`; die
   * übrigen Pflegewege übernehmen sie unverändert in die nächste Fassung.
   */
  freigabe?: FreigabeRegel;
}

/** Trägt diese Fassung den Löschvermerk? */
export function istGeloescht(fassung: SpaceFassung | undefined): boolean {
  return typeof fassung?.geloeschtAm === "string";
}

export const SPACE_GRENZEN = {
  name: 80,
  zweck: 1_000,
  mitglieder: 200,
  teams: 50,
  ansichten: 20,
  ansichtName: 80,
  tag: 80,
  gruppe: 60,
  regeln: 2_000,
  begruendung: 1_000,
  partner: 80,
  existenz: 200,
} as const;

/** Der Vorgang einer Fassung — auch für Fassungen, die das Feld noch nicht tragen. */
export function vorgangVon(f: Pick<SpaceFassung, "version" | "vorgang">): SpaceVorgang {
  return f.vorgang ?? (f.version === 1 ? "angelegt" : "geaendert");
}

export function istArchiviert(space: SpaceEingabe & { archiviert?: boolean }): boolean {
  return space.archiviert === true;
}

export class SpaceFehler extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "SpaceFehler";
  }
}

function text(wert: unknown): string {
  return typeof wert === "string" ? wert.normalize("NFC").replace(/\s+/g, " ").trim() : "";
}

function ansichtId(name: string, vergeben: ReadonlySet<string>): string {
  const basis =
    name
      .toLocaleLowerCase()
      .normalize("NFKD")
      .replace(/\p{M}+/gu, "")
      .replace(/[^\p{L}\p{N}]+/gu, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 40) || "ansicht";
  let id = basis;
  for (let n = 2; vergeben.has(id); n += 1) {
    id = `${basis}-${n}`;
  }
  return id;
}

/**
 * Prüft eine Pflege-Eingabe und gibt sie bereinigt zurück — oder wirft `SpaceFehler`.
 *
 * `konten` ist die Menge der bestehenden Konto-Kennungen dieser Instanz: Zuständige und Mitglieder
 * müssen echte Konten sein, sonst verspräche der Space Rechte an niemanden. Eine doppelte
 * Mitgliedschaft wird zusammengefasst; das stärkere Recht gilt.
 *
 * `teams` sind die Teams, die dieser Space binden darf: die aktiven und die schon gebundenen
 * (ein archiviertes Team erzeugt keine NEUE Bindung, eine bestehende bleibt als Verlauf stehen).
 */
export function pruefeSpaceEingabe(
  roh: unknown,
  konten: ReadonlySet<string>,
  teams: ReadonlySet<string> = new Set(),
): SpaceEingabe {
  if (typeof roh !== "object" || roh === null) {
    throw new SpaceFehler("SPACE_UNGUELTIG", "Erwartet wird ein Space als Objekt.");
  }
  const r = roh as Record<string, unknown>;
  const name = text(r.name);
  const zweck = text(r.zweck);
  const verantwortlich = text(r.verantwortlich);
  if (!name || name.length > SPACE_GRENZEN.name) {
    throw new SpaceFehler("SPACE_UNGUELTIG", "Der Name fehlt oder ist zu lang.");
  }
  if (!zweck || zweck.length > SPACE_GRENZEN.zweck) {
    throw new SpaceFehler("SPACE_UNGUELTIG", "Der Zweck fehlt oder ist zu lang.");
  }
  if (!verantwortlich || !konten.has(verantwortlich)) {
    throw new SpaceFehler(
      "SPACE_UNGUELTIG",
      "Die Spacezuständigkeit fehlt oder nennt kein bestehendes Konto.",
    );
  }
  const zugang = r.zugang ?? "mitglieder";
  if (!SPACE_ZUGAENGE.includes(zugang as SpaceZugang)) {
    throw new SpaceFehler("SPACE_UNGUELTIG", "Der Zugang ist „alle“ oder „mitglieder“.");
  }
  const rohMitglieder = r.mitglieder ?? [];
  if (!Array.isArray(rohMitglieder) || rohMitglieder.length > SPACE_GRENZEN.mitglieder) {
    throw new SpaceFehler("SPACE_UNGUELTIG", "Die Mitglieder sind keine gültige Liste.");
  }
  const mitglieder: SpaceMitglied[] = [];
  for (const eintrag of rohMitglieder) {
    const e = (typeof eintrag === "object" && eintrag !== null ? eintrag : {}) as Record<
      string,
      unknown
    >;
    const nutzer = text(e.nutzer);
    const recht = e.recht ?? "lesen";
    if (!nutzer || !konten.has(nutzer)) {
      throw new SpaceFehler("SPACE_UNGUELTIG", "Ein Mitglied nennt kein bestehendes Konto.");
    }
    if (!SPACE_RECHTE.includes(recht as SpaceRecht)) {
      throw new SpaceFehler("SPACE_UNGUELTIG", "Ein Mitgliedsrecht ist „lesen“ oder „schreiben“.");
    }
    const vorhanden = mitglieder.find((m) => m.nutzer === nutzer);
    if (vorhanden) {
      if (recht === "schreiben") {
        vorhanden.recht = "schreiben";
      }
      continue;
    }
    mitglieder.push({ nutzer, recht: recht as SpaceRecht });
  }
  const rohTeams = r.teams ?? [];
  if (!Array.isArray(rohTeams) || rohTeams.length > SPACE_GRENZEN.teams) {
    throw new SpaceFehler("SPACE_UNGUELTIG", "Die Teams sind keine gültige Liste.");
  }
  const gebunden: SpaceTeam[] = [];
  for (const eintrag of rohTeams) {
    const e = (typeof eintrag === "object" && eintrag !== null ? eintrag : {}) as Record<
      string,
      unknown
    >;
    const team = text(e.team);
    const recht = e.recht ?? "lesen";
    if (!team || !teams.has(team)) {
      throw new SpaceFehler(
        "SPACE_UNGUELTIG",
        "Ein Team ist unbekannt oder archiviert und kann nicht neu gebunden werden.",
      );
    }
    if (!SPACE_RECHTE.includes(recht as SpaceRecht)) {
      throw new SpaceFehler("SPACE_UNGUELTIG", "Ein Teamrecht ist „lesen“ oder „schreiben“.");
    }
    const vorhanden = gebunden.find((t) => t.team === team);
    if (vorhanden) {
      if (recht === "schreiben") {
        vorhanden.recht = "schreiben";
      }
      continue;
    }
    gebunden.push({ team, recht: recht as SpaceRecht });
  }
  const rohAnsichten = r.ansichten ?? [];
  if (!Array.isArray(rohAnsichten) || rohAnsichten.length > SPACE_GRENZEN.ansichten) {
    throw new SpaceFehler("SPACE_UNGUELTIG", "Die Ansichten sind keine gültige Liste.");
  }
  const ansichten: SpaceAnsicht[] = [];
  const vergeben = new Set<string>();
  for (const eintrag of rohAnsichten) {
    const e = (typeof eintrag === "object" && eintrag !== null ? eintrag : {}) as Record<
      string,
      unknown
    >;
    const ansichtName = text(e.name);
    const tag = text(e.tag);
    if (!ansichtName || ansichtName.length > SPACE_GRENZEN.ansichtName) {
      throw new SpaceFehler("SPACE_UNGUELTIG", "Eine Ansicht braucht einen Namen.");
    }
    if (!tag || tag.length > SPACE_GRENZEN.tag) {
      throw new SpaceFehler("SPACE_UNGUELTIG", "Eine Ansicht braucht ein Tag.");
    }
    const gewuenscht = text(e.id);
    const id =
      gewuenscht && !vergeben.has(gewuenscht) && /^[\p{L}\p{N}-]{1,48}$/u.test(gewuenscht)
        ? gewuenscht
        : ansichtId(ansichtName, vergeben);
    vergeben.add(id);
    ansichten.push({ id, name: ansichtName, tag });
  }
  // ADMIN-07: Gruppe ist ein einzelnes Etikett — ein „/" würde eine Ordnerhierarchie vortäuschen.
  const gruppe = text(r.gruppe);
  if (gruppe.length > SPACE_GRENZEN.gruppe || gruppe.includes("/")) {
    throw new SpaceFehler(
      "SPACE_UNGUELTIG",
      "Die Gruppe ist ein kurzes Etikett ohne „/“ — keine Ordnerebene.",
    );
  }
  const regeln = typeof r.regeln === "string" ? r.regeln.normalize("NFC").trim() : "";
  if (regeln.length > SPACE_GRENZEN.regeln) {
    throw new SpaceFehler("SPACE_UNGUELTIG", "Die Spaceregeln sind zu lang.");
  }
  const kontext = r.kontext ?? "firma";
  if (!SPACE_KONTEXTE.includes(kontext as SpaceKontext)) {
    throw new SpaceFehler(
      "SPACE_UNGUELTIG",
      "Der Kontext ist „firma“, „partner“ oder „oeffentlich“.",
    );
  }
  // produkt:20261011:peter-p14: ein Partnername ist Text (oder fehlt / `null`); anderes ist ungültig.
  if (r.partner !== undefined && r.partner !== null && typeof r.partner !== "string") {
    throw new SpaceFehler("SPACE_UNGUELTIG", "Der Partnerbereich nennt den Namen des Partners.");
  }
  const partner = text(r.partner);
  if (kontext === "partner") {
    if (!partner || partner.length > SPACE_GRENZEN.partner) {
      throw new SpaceFehler(
        "SPACE_UNGUELTIG",
        "Ein Partnerbereich braucht den Namen des Partners.",
      );
    }
    if (zugang === "alle") {
      throw new SpaceFehler(
        "SPACE_KONTEXT_ZUGANG",
        "Ein Partnerbereich ist nur für ausdrücklich berechtigte Mitglieder offen.",
      );
    }
  } else if (partner) {
    throw new SpaceFehler("SPACE_UNGUELTIG", "Einen Partner nennt nur ein Partnerbereich.");
  }
  if (kontext === "oeffentlich" && zugang !== "alle") {
    throw new SpaceFehler(
      "SPACE_KONTEXT_ZUGANG",
      "Öffentliche Quellen sind für alle mit Leserecht offen.",
    );
  }
  // P14 · Existenzrecht: wie Mitglieder nur echte Konten; doppelte Nennung wird zusammengefasst.
  const rohExistenz = r.existenz ?? [];
  if (!Array.isArray(rohExistenz) || rohExistenz.length > SPACE_GRENZEN.existenz) {
    throw new SpaceFehler("SPACE_UNGUELTIG", "Das Existenzrecht ist keine gültige Kontoliste.");
  }
  const existenz: string[] = [];
  for (const eintrag of rohExistenz) {
    const nutzer = text(eintrag);
    if (!nutzer || !konten.has(nutzer)) {
      throw new SpaceFehler("SPACE_UNGUELTIG", "Das Existenzrecht nennt kein bestehendes Konto.");
    }
    if (!existenz.includes(nutzer)) {
      existenz.push(nutzer);
    }
  }
  return {
    name,
    zweck,
    verantwortlich,
    zugang: zugang as SpaceZugang,
    mitglieder,
    ansichten,
    ...(gebunden.length > 0 ? { teams: gebunden } : {}),
    ...(gruppe ? { gruppe } : {}),
    ...(regeln ? { regeln } : {}),
    // Nur ein GENANNTER Kontext wird Teil der Fassung; ohne Angabe gilt `firma` (`kontextVon`).
    ...(r.kontext !== undefined ? { kontext: kontext as SpaceKontext } : {}),
    ...(kontext === "partner" ? { partner } : {}),
    ...(existenz.length > 0 ? { existenz } : {}),
  };
}

/**
 * produkt:20261011:peter-p14 — die Kennungen der freigegebenen Partnerbereiche des Firmenfilters:
 * Spaces im Kontext `partner` (aufnahme:20260922:gesamt-wissensprojekte). Ein Partnername ohne
 * diesen Kontext kann eine Fassung nicht tragen (`pruefeSpaceEingabe`); gezählt wird der Kontext.
 */
export function partnerbereiche(spaces: readonly SpaceFassung[]): Set<string> {
  return new Set(spaces.filter((s) => kontextVon(s) === "partner").map((s) => s.id));
}

/**
 * Bens Befund (Nacharbeit 8, AC01): die Bereichsmarken für die EINE Bereichsableitung
 * (`firmenbereichVon`/`firmenTrim`) — Partner- UND öffentliche Spaces, beide über `kontextVon`.
 */
export function bereichsmarken(spaces: readonly SpaceFassung[]): Bereichsmarken {
  return {
    partner: partnerbereiche(spaces),
    oeffentlich: new Set(spaces.filter((s) => kontextVon(s) === "oeffentlich").map((s) => s.id)),
  };
}

/**
 * P14 · Existenzrecht — die Spaces, für die dieser Mensch AUSDRÜCKLICH das Existenzrecht hat, deren
 * Inhalte er aber NICHT lesen darf. Wer lesen darf, findet die Treffer in der Suche selbst; ein
 * Hinweis wäre dort nur eine zweite Ausgabe derselben Sache.
 */
export function existenzbereiche(
  spaces: readonly SpaceFassung[],
  nutzerId: string,
): Pick<SpaceFassung, "id" | "name">[] {
  return spaces
    .filter(
      (s) =>
        nutzerId.length > 0 &&
        (s.existenz ?? []).includes(nutzerId) &&
        !darfSpaceInhalteLesen(s, nutzerId),
    )
    .map((s) => ({ id: s.id, name: s.name }));
}

/** Eine Begründung für Archivieren/Wiederaufnehmen — bereinigt, oder `SpaceFehler`. */
export function pruefeBegruendung(roh: unknown): string {
  const b = text(roh);
  if (!b || b.length > SPACE_GRENZEN.begruendung) {
    throw new SpaceFehler(
      "BEGRUENDUNG_FEHLT",
      "Bitte begründen, warum der Space archiviert oder wiederaufgenommen wird.",
    );
  }
  return b;
}

// ================================================================================================
// DIE RECHTE — EIN SPACE ENTSCHEIDET ÜBER SEINE INHALTE, NICHT DIE ROLLE ALLEIN.
// ================================================================================================

export interface SpaceNutzer {
  id: string;
  role: Role;
}

/** Direkt ODER über ein aktives Team Mitglied — beide Wege tragen dieselbe Wirkung. */
function istMitglied(space: SpaceEingabe, nutzerId: string): boolean {
  return (
    space.mitglieder.some((m) => m.nutzer === nutzerId) ||
    (space.teamMitglieder ?? []).some((m) => m.nutzer === nutzerId)
  );
}

/**
 * Darf dieser Mensch die INHALTE dieses Space lesen? Zugang `alle`, Mitgliedschaft oder
 * Zuständigkeit. Bewusst ohne Rollen-Ausnahme: die Administration verwaltet Spaces, liest aber
 * nicht automatisch jeden geschlossenen Inhalt (kein Admin-Bypass am Sichtbarkeitstrim, s.
 * `services/rbac/src/policy.ts`).
 */
export function darfSpaceInhalteLesen(space: SpaceEingabe, nutzerId: string): boolean {
  return (
    space.zugang === "alle" || space.verantwortlich === nutzerId || istMitglied(space, nutzerId)
  );
}

/** Die Kennungen aller Spaces, deren Inhalte dieser Mensch lesen darf — das Datum für den Trim. */
export function lesbareSpaces(spaces: readonly SpaceFassung[], nutzerId: string): Set<string> {
  return new Set(spaces.filter((s) => darfSpaceInhalteLesen(s, nutzerId)).map((s) => s.id));
}

/**
 * Darf dieser Mensch Wissensobjekte in diesen Space legen oder aus ihm heraus verschieben?
 * ADMIN-07: in einem archivierten Space niemand — auch nicht die Zuständigen; erst die
 * Wiederaufnahme öffnet ihn wieder.
 */
export function darfInSpaceSchreiben(
  space: SpaceEingabe & { archiviert?: boolean },
  nutzer: SpaceNutzer,
): boolean {
  if (("id" in space && space.id === PRODUKTWISSEN_SPACE) || istArchiviert(space)) {
    return false;
  }
  if (space.verantwortlich === nutzer.id) {
    return true;
  }
  if (space.mitglieder.some((m) => m.nutzer === nutzer.id && m.recht === "schreiben")) {
    return true;
  }
  if ((space.teamMitglieder ?? []).some((m) => m.nutzer === nutzer.id && m.recht === "schreiben")) {
    return true;
  }
  return space.zugang === "alle" && can(nutzer.role, "ko.create");
}

/**
 * produkt:20261009:admin-teams — WOHER ein Zugang kommt, je Weg getrennt: Spacezuständigkeit,
 * direkte Mitgliedschaft, jedes Team einzeln, offener Zugang. Die globale Rolle ist KEIN Weg zu
 * Inhalten (kein Admin-Durchgriff); sie wirkt nur im offenen Space über `ko.create` aufs Schreiben.
 */
export interface SpaceZugangsweg {
  art: "zustaendig" | "direkt" | "team" | "offen";
  recht: SpaceRecht;
  team?: string;
}

export function zugangswege(
  space: SpaceEingabe & { archiviert?: boolean },
  nutzer: SpaceNutzer,
): SpaceZugangsweg[] {
  // ADMIN-07: im Archiv trägt jeder Weg nur noch Lesen — die Herkunft bleibt trotzdem benannt.
  const r = (recht: SpaceRecht): SpaceRecht => (istArchiviert(space) ? "lesen" : recht);
  const wege: SpaceZugangsweg[] = [];
  if (space.verantwortlich === nutzer.id) {
    wege.push({ art: "zustaendig", recht: r("schreiben") });
  }
  for (const m of space.mitglieder) {
    if (m.nutzer === nutzer.id) {
      wege.push({ art: "direkt", recht: r(m.recht) });
    }
  }
  for (const m of space.teamMitglieder ?? []) {
    if (m.nutzer === nutzer.id) {
      wege.push({ art: "team", recht: r(m.recht), team: m.team });
    }
  }
  if (space.zugang === "alle") {
    wege.push({ art: "offen", recht: r(can(nutzer.role, "ko.create") ? "schreiben" : "lesen") });
  }
  return wege;
}

/** Zweck, Mitglieder, Zugang und Ansichten ändern: die Zuständigen oder die Kontoverwaltung. */
export function darfSpaceBearbeiten(space: SpaceEingabe, nutzer: SpaceNutzer): boolean {
  if ("id" in space && space.id === PRODUKTWISSEN_SPACE) return false;
  return space.verantwortlich === nutzer.id || can(nutzer.role, "users.manage");
}

/** Den Space selbst (Name, Zweck, Zuständigkeit) sehen: wer seine Inhalte liest oder ihn verwaltet. */
export function darfSpaceSehen(space: SpaceEingabe, nutzer: SpaceNutzer): boolean {
  if ("id" in space && space.id === PRODUKTWISSEN_SPACE)
    return darfSpaceInhalteLesen(space, nutzer.id);
  return darfSpaceInhalteLesen(space, nutzer.id) || can(nutzer.role, "users.manage");
}

/** Das eigene Recht im Space, so wie es die Oberfläche und Klara benennen. */
export function eigenesSpaceRecht(
  space: SpaceEingabe,
  nutzer: SpaceNutzer,
): "zustaendig" | "schreiben" | "lesen" | "verwalten" | "keins" {
  if (space.verantwortlich === nutzer.id) {
    return "zustaendig";
  }
  if (darfInSpaceSchreiben(space, nutzer)) {
    return "schreiben";
  }
  if (darfSpaceInhalteLesen(space, nutzer.id)) {
    return "lesen";
  }
  return can(nutzer.role, "users.manage") ? "verwalten" : "keins";
}

// ================================================================================================
// DIE ABLAGE — JEDE ÄNDERUNG IST EINE NEUE, UNVERÄNDERLICHE FASSUNG.
// ================================================================================================

export interface SpacesRepo {
  /** Je Space die jüngste Fassung — ohne gelöschte Spaces (Löschvermerk an der jüngsten Fassung). */
  aktuelle(): Promise<SpaceFassung[]>;
  /**
   * Alle Fassungen eines Space, aufsteigend nach Version — leer, wenn es ihn nicht gibt. Bei einem
   * gelöschten Space ist die letzte Fassung der Löschvermerk.
   */
  fassungen(id: string): Promise<SpaceFassung[]>;
  /**
   * Legt eine neue Fassung ab. `false`, wenn es diese Version schon gibt (paralleler Schreiber) oder
   * der Space gelöscht ist (der Löschvermerk ist endgültig).
   */
  lege(fassung: SpaceFassung): Promise<boolean>;
  /**
   * aufnahme:20260922:gesamt-wissensprojekte (Nacharbeit 4, Bens Befund) — führt `arbeit` exklusiv
   * gegen jede andere `exklusiv`-Arbeit aus. Spacewechsel und Spacelöschung prüfen UND schreiben
   * darunter, sodass zwischen Prüfung und Schreiben weder Quelle noch Ziel gelöscht und kein Artikel
   * in einen zu löschenden Space gelegt werden kann. Eine Rücknahme im Nachhinein gibt es nicht mehr.
   */
  exklusiv<T>(arbeit: () => Promise<T>): Promise<T>;
}

/** Eine prozessweite Warteschlange: jede Arbeit beginnt erst, wenn die vorige beendet ist. */
function warteschlange(): <T>(arbeit: () => Promise<T>) => Promise<T> {
  let kette: Promise<unknown> = Promise.resolve();
  return <T>(arbeit: () => Promise<T>): Promise<T> => {
    const lauf = kette.then(arbeit);
    kette = lauf.catch(() => undefined);
    return lauf;
  };
}

export class InMemorySpacesRepo implements SpacesRepo {
  private readonly zeilen = new Map<string, SpaceFassung[]>();
  private readonly reihe = warteschlange();

  exklusiv<T>(arbeit: () => Promise<T>): Promise<T> {
    return this.reihe(arbeit);
  }

  aktuelle(): Promise<SpaceFassung[]> {
    const raus: SpaceFassung[] = [];
    for (const liste of this.zeilen.values()) {
      const letzte = liste[liste.length - 1];
      if (letzte && !istGeloescht(letzte)) {
        raus.push(structuredClone(letzte));
      }
    }
    return Promise.resolve(raus);
  }

  fassungen(id: string): Promise<SpaceFassung[]> {
    return Promise.resolve((this.zeilen.get(id) ?? []).map((f) => structuredClone(f)));
  }

  lege(fassung: SpaceFassung): Promise<boolean> {
    const liste = this.zeilen.get(fassung.id) ?? [];
    // Der Löschvermerk ist endgültig: auf einen gelöschten Space folgt keine Fassung mehr.
    if (liste.some((f) => f.version === fassung.version || istGeloescht(f))) {
      return Promise.resolve(false);
    }
    liste.push(structuredClone(fassung));
    liste.sort((a, b) => a.version - b.version);
    this.zeilen.set(fassung.id, liste);
    return Promise.resolve(true);
  }
}

/**
 * Die Tabelle der Fassungen. REIN ADDITIV UND WIEDERHOLBAR: `CREATE TABLE IF NOT EXISTS`, kein
 * DROP, kein DELETE, kein UPDATE, kein Fremdschlüssel, kein Seed. Der zusammengesetzte
 * Primärschlüssel ist die Nebenläufigkeitsregel (zweiter Schreiber derselben Version → 409).
 * Auch das Löschen eines Space ist eine weitere Zeile (Löschvermerk `geloeschtAm` im JSON), kein
 * DELETE — der Verlauf bleibt nachlesbar.
 */
export const SPACES_SCHEMA = `
CREATE TABLE IF NOT EXISTS spaces_fassungen (
  space_id text NOT NULL,
  version integer NOT NULL,
  data jsonb NOT NULL,
  geaendert_von text NOT NULL,
  geaendert_am timestamptz NOT NULL,
  PRIMARY KEY (space_id, version)
);
`;

interface FassungsZeile {
  data: SpaceFassung;
}

/** Schlüssel der Datenbanksperre für Spacewechsel und Spacelöschung (`pg_advisory_lock`). */
export const SPACES_SPERRE = "746120091801";

export class PgSpacesRepo implements SpacesRepo {
  private readonly reihe = warteschlange();

  constructor(private readonly pool: Pool) {}

  /**
   * Erst die prozessweite Warteschlange, dann die Datenbanksperre: so hält je Prozess höchstens eine
   * wartende Arbeit eine Verbindung, und mehrere App-Prozesse an derselben Datenbank schliessen sich
   * ebenfalls aus. Die Arbeit selbst nutzt gewöhnliche Pool-Verbindungen.
   */
  exklusiv<T>(arbeit: () => Promise<T>): Promise<T> {
    return this.reihe(async () => {
      const verbindung = await this.pool.connect();
      try {
        await verbindung.query("SELECT pg_advisory_lock($1::bigint)", [SPACES_SPERRE]);
      } catch (e) {
        verbindung.release(true);
        throw e;
      }
      try {
        return await arbeit();
      } finally {
        try {
          await verbindung.query("SELECT pg_advisory_unlock($1::bigint)", [SPACES_SPERRE]);
          verbindung.release();
        } catch {
          // Endet die Sitzung, gibt PostgreSQL die Sperre selbst frei.
          verbindung.release(true);
        }
      }
    });
  }

  async aktuelle(): Promise<SpaceFassung[]> {
    // Erst die jüngste Fassung je Space, DANN der Löschvermerk — sonst träte eine ältere Fassung
    // eines gelöschten Space wieder an seine Stelle.
    const res = await this.pool.query<FassungsZeile>(
      `SELECT data FROM (
         SELECT DISTINCT ON (space_id) data
           FROM spaces_fassungen
          ORDER BY space_id, version DESC
       ) AS juengste
       WHERE NOT (data ? 'geloeschtAm')`,
    );
    return res.rows.map((z) => z.data);
  }

  async fassungen(id: string): Promise<SpaceFassung[]> {
    const res = await this.pool.query<FassungsZeile>(
      "SELECT data FROM spaces_fassungen WHERE space_id=$1 ORDER BY version ASC",
      [id],
    );
    return res.rows.map((z) => z.data);
  }

  async lege(fassung: SpaceFassung): Promise<boolean> {
    // Der Löschvermerk ist endgültig: auf einen gelöschten Space folgt keine Fassung mehr — sonst
    // belebte etwa eine Freigaberegel- oder Archivfassung den Space still wieder.
    const res = await this.pool.query(
      `INSERT INTO spaces_fassungen(space_id, version, data, geaendert_von, geaendert_am)
       SELECT $1::text, $2::integer, $3::jsonb, $4::text, $5::timestamptz
        WHERE NOT EXISTS (
          SELECT 1 FROM spaces_fassungen WHERE space_id=$1::text AND data ? 'geloeschtAm'
        )
       ON CONFLICT (space_id, version) DO NOTHING`,
      [
        fassung.id,
        fassung.version,
        JSON.stringify(fassung),
        fassung.geaendertVon,
        fassung.geaendertAm,
      ],
    );
    return (res.rowCount ?? 0) === 1;
  }
}

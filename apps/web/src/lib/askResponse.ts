// Reine, DOM-freie Selektoren für den Ask-Response-Wrapper (SCRUM-138).
// Backend `POST /api/ask` liefert `{ result: AnswerResult, gap: Gap | null }`.
import type { AbsatzBeleg, AnswerResult, AskResponse } from "../api/types";
import { type ReasonerLocale, spracheDerFrage } from "./reasonerLocale";

// ================================================================================================
// Aufnahme 20260922 · antwort-quellenanzeige (R-0310, Ben zu 6cc581b4) — NUR BELEGTE ABSÄTZE.
// ================================================================================================
//
// „Jeder sachliche Absatz einer Antwort endet mit einer kleinen nummerierten Quellenmarke; ein
// Absatz ohne Beleg wird gar nicht erst ausgegeben." Der Server liefert die ausdrückliche Zuordnung
// `absaetze` (services/app/src/absatz-belege.ts). Sie wird HIER angewandt, an der einen Stelle, an
// der die Antwort in die Flächen kommt: Fragenseite und Mobilseite und damit jeder ihrer
// Ausgabewege (Anzeige, Kopieren, Export, Druck, Vorlesen, Arbeitsstand) lesen denselben Stand.
//   · Ausgegeben werden nur Absätze, die mindestens eine TRAGENDE Quelle (`citedSources`) belegt.
//   · Bei mehreren Absätzen trägt jeder die Marke `[n]` seiner Quellen (n = Stelle in `sources`,
//     dieselbe Nummer wie der Chip), sofern sie nicht schon im Absatz steht. Ein einzelner Absatz
//     bleibt wörtlich — seine Marken setzt die Fläche wie bisher an das Textende.
//   · Ist kein Absatz belegt, gibt es keine Antwort: die Wissenslücke. Fehlt jede tragende Quelle
//     (Zuordnung unbekannt, R-0325), sagt die Lücke das ausdrücklich (`zuordnungUnbekannt`).
// Ohne das Feld (älterer Server, Lücke) bleibt die Antwort unverändert.
const MARKE = /\[([0-9\s,]+)\]/g;

function markenIn(text: string): Set<number> {
  const nummern = new Set<number>();
  for (const m of text.matchAll(MARKE)) {
    for (const teil of (m[1] ?? "").split(",")) {
      const n = Number.parseInt(teil.trim(), 10);
      if (Number.isInteger(n)) nummern.add(n);
    }
  }
  return nummern;
}

/** Die belegten Absätze als ein Text; ohne belegten Absatz `null`. */
function belegterText(
  result: AnswerResult,
  absaetze: AbsatzBeleg[],
  tragend: ReadonlySet<string>,
): string | null {
  const belegt = absaetze
    .map((a) => ({ text: a.text.trim(), quellen: a.quellen.filter((id) => tragend.has(id)) }))
    .filter((a) => a.text !== "" && a.quellen.length > 0);
  if (belegt.length === 0) {
    return null;
  }
  return belegt.length === 1
    ? (belegt[0]?.text ?? "")
    : belegt
        .map((a) => {
          const da = markenIn(a.text);
          const fehlen = a.quellen
            .map((id) => result.sources.indexOf(id) + 1)
            .filter((n) => n > 0 && !da.has(n));
          return fehlen.length > 0 ? `${a.text} [${fehlen.join(", ")}]` : a.text;
        })
        .join("\n\n");
}

function ohneLesefassung(result: AnswerResult): AnswerResult {
  if (!result.lesefassung) {
    return result;
  }
  const { lesefassung: _entfaellt, ...ohne } = result;
  return ohne;
}

function belegteAntwort(result: AnswerResult, absaetze: AbsatzBeleg[] | undefined): AnswerResult {
  if (!result.answered || !Array.isArray(absaetze)) {
    return ohneLesefassung(result);
  }
  const tragend = new Set((result.citedSources ?? []).filter((id) => result.sources.includes(id)));
  const text = belegterText(result, absaetze, tragend);
  if (text === null) {
    // Ben zu 8e6c9d73: auch bei UNBEKANNTER Zuordnung (keine tragende Quelle) wird nichts
    // Unbelegtes ausgegeben — die Lücke nennt den Grund ausdrücklich (`zuordnungUnbekannt`).
    return {
      ...ohneLesefassung(result),
      answered: false,
      answer: null,
      knowledgeClass: "unbekannt",
      ...(tragend.size === 0 ? { zuordnungUnbekannt: true as const } : {}),
    };
  }
  const beantwortet = { ...ohneLesefassung(result), answer: text };
  // Antwort in Fragesprache: die Lesefassung durchläuft DIESELBE Auswahl — ihre Absätze tragen die
  // Quellen des Originals (Server: `leseabsaetze`). Danach steht in `lesefassung.text` der Text, den
  // die Fläche statt `answer` zeigt, vorliest und kopiert; `answer` bleibt das Original. Ohne
  // Absatzbindung oder wortgleich zum Original gibt es keine Lesefassung; `text: null` (für eine
  // anderssprachige Antwort gerade nicht verfügbar) bleibt als Auskunft stehen.
  const lese = result.lesefassung;
  if (!lese) {
    return beantwortet;
  }
  if (lese.text === null) {
    return { ...beantwortet, lesefassung: { sprache: lese.sprache, text: null } };
  }
  const lesetext =
    Array.isArray(lese.absaetze) && lese.absaetze.length === absaetze.length
      ? belegterText(result, lese.absaetze, tragend)
      : null;
  return lesetext !== null && lesetext !== text
    ? { ...beantwortet, lesefassung: { sprache: lese.sprache, text: lesetext } }
    : beantwortet;
}

export function selectAnswer(response: AskResponse): AnswerResult {
  return belegteAntwort(response.result, response.absaetze);
}

/**
 * Die Sprache, in der der gezeigte Antworttext vorgelesen wird: die der gezeigten Lesefassung,
 * sonst die der Frage (`fragesprache`, an der Antwort festgehalten). Fehlt die Lesefassung, steht
 * das Original in einer anderen Sprache da: es wird in seiner eigenen, sicher erkannten Sprache
 * vorgelesen. Ist sie unklar oder fehlt jede Angabe, entscheidet die Oberfläche (`undefined`).
 */
export function vorlesesprache(result: AnswerResult): ReasonerLocale | undefined {
  if (result.lesefassung?.text) {
    return result.lesefassung.sprache;
  }
  if (!result.lesefassung) {
    return result.fragesprache;
  }
  // Dieselbe Erkennung wie für die Frage; „unklar“ heißt: zwei Oberflächen, zwei Ergebnisse.
  const text = (result.answer ?? "").replace(MARKE, " ");
  const original = spracheDerFrage(text, "de");
  return original === spracheDerFrage(text, "en") && original !== result.lesefassung.sprache
    ? original
    : undefined;
}

// R-1349: Hier stand `selectGap`. Ask liest `r.gap` unmittelbar (R-0991 Nr. 5); der Selektor hatte
// keinen Produktleser und ist entfernt.

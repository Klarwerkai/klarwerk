import {
  type KnowledgeObject,
  erkenneSchutzdaten,
  inSchutzdatenQuarantaene,
} from "../../knowledge-object";
import {
  type AnswerResult,
  DEFAULT_TOP_K,
  type KnowledgeRef,
  QUELLWORTLAUTE,
  type ReasonerLocale,
  answerStanding,
  queryTokens,
  sourceLabel,
  standortWoerter,
  suchStandorte,
  waehleKandidaten,
} from "../../reasoner";

function netzschreibweise(text: string): string {
  return text
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\p{Pd}\u00ad]/gu, " ")
    .replace(/\s+/gu, " ")
    .trim();
}

const gastnetzBezeichnung =
  /\b(?:(?:guest|visitor)\s+(?:wi\s*fi|wireless(?:\s+network)?|network)|(?:g[aä]ste?|gäste|gasten|bezoekers?)\s*(?:wlan|wi\s*fi|netz|netwerk))\b/u;

export function istGastnetzStichwort(frage: string): boolean {
  const begriff = netzschreibweise(frage)
    .replace(/[?.!]$/u, "")
    .trim();
  return begriff.match(gastnetzBezeichnung)?.[0] === begriff;
}

// These are retrieval hints. Neither a shared subject nor a shared place licenses an answer.
function gastnetzThema(text: string): boolean {
  const normal = netzschreibweise(text);
  if (gastnetzBezeichnung.test(normal)) return true;
  const besucher =
    /\b(?:guests?|visitors?|outsiders?|people visiting|g[aä]ste?n?|gast|besucher\p{L}*|bezoek(?:er\p{L}*)?|buitenstaander\p{L}*)\b/u;
  const verbindung =
    /\b(?:wi\s*fi|wlan|wireless\p{L}*|draadlo\p{L}*|drahtlos\p{L}*|funkverbindung\p{L}*|intranet|networks?|netwerk\p{L}*|netz\p{L}*)\b/u;
  return besucher.test(normal) && verbindung.test(normal);
}

export function mehrsprachigeSuchterme(
  frage: string,
  bisher: readonly string[],
): readonly string[] {
  if (istGastnetzStichwort(frage))
    return ["guest", "gast", "gäst", "visitor", "bezoek", "wifi", "wlan", "wireless"];
  if (!gastnetzThema(frage)) return bisher;
  // Keep specific multi-word names available even in a long question. The repository still
  // applies its normal per-query and per-term budgets. No tenant names or source IDs are used.
  const namen = frage.match(/\b\p{Lu}[\p{Ll}\d]+(?:\s+\p{Lu}[\p{Ll}\d]+)+/gu) ?? [];
  return [
    ...new Set([
      ...namen.flatMap(queryTokens),
      ...bisher.slice(0, 2),
      "guest",
      "gast",
      "gäst",
      ...bisher.slice(-2),
      ...bisher,
    ]),
  ];
}

// A related entry is navigation, not evidence that the answer is known. Only link an
// unambiguous site and topic among the already visible, released candidates of this search.
export function themenquelleBeiLuecke(
  frage: string,
  kandidaten: readonly KnowledgeRef[],
  fassungen: ReadonlyMap<string, number>,
): { id: string; titel: string; fassung: number } | undefined {
  const orte = suchStandorte(frage);
  const ort = orte[0];
  if (!ort || orte.length !== 1 || !gastnetzThema(frage)) return undefined;
  const passend = kandidaten.filter((ko) => {
    const text = `${ko.title} ${ko.statement}`;
    return standortWoerter(text).includes(ort) && gastnetzThema(text);
  });
  const quelle = passend[0];
  if (!quelle || passend.length !== 1) return undefined;
  const fassung = fassungen.get(quelle.id);
  return fassung ? { id: quelle.id, titel: quelle.title, fassung } : undefined;
}

export function semantischeSuchauswahl(
  frage: string,
  refs: readonly KnowledgeRef[],
  objekte: readonly KnowledgeObject[],
  nurObjekt: string | null | undefined,
  stichwort: boolean,
): KnowledgeRef[] {
  const themensuche = gastnetzThema(frage);
  const gerankt = new Set(waehleKandidaten(frage, refs, DEFAULT_TOP_K).map((ref) => ref.id));
  const auswahl: KnowledgeRef[] = [];
  let zeichen = frage.length;
  for (const [index, ref] of refs.entries()) {
    const ko = objekte[index];
    if (
      !ko ||
      ko.id !== ref.id ||
      ko.deletedAt ||
      ko.status !== "validiert" ||
      ref.haltbarkeitAbgelaufen ||
      inSchutzdatenQuarantaene(ko) ||
      (nurObjekt !== undefined && nurObjekt !== ref.id)
    )
      continue;
    if (
      stichwort &&
      (!ref.statement.trim() ||
        !gastnetzBezeichnung.test(netzschreibweise(`${ref.title} ${ref.statement}`)))
    )
      continue;
    if (
      !gerankt.has(ref.id) &&
      !(themensuche && gastnetzThema(`${ref.title} ${ref.statement} ${ref.bodyText ?? ""}`))
    )
      continue;
    const auflagen = [...ko.conditions, ...ko.measures];
    const felder = [
      ref.title,
      ref.statement,
      ...(stichwort ? [] : [ref.bodyText ?? ""]),
      ...auflagen,
    ];
    if (erkenneSchutzdaten(felder).length) continue;
    zeichen += felder.reduce((summe, feld) => summe + feld.length, 0);
    // Do not drop the qualifications of a matching source to squeeze it into the model context.
    if (zeichen > 48_000) return [];
    auswahl.push({ ...ref, ...(auflagen.length ? { suchAuflagen: auflagen } : {}) });
    if (auswahl.length === DEFAULT_TOP_K) break;
  }
  return auswahl;
}

// A bare topic requests records. Each original statement keeps its own title and evidence link.
export function themenfundstellen(
  refs: readonly KnowledgeRef[],
  locale: ReasonerLocale,
): AnswerResult {
  const ids = refs.map((ref) => ref.id);
  const absaetze = refs.map((ref) => ({
    text: refs.length > 1 ? `${ref.title}: ${ref.statement}` : ref.statement,
    quellen: [ref.id],
  }));
  return {
    ...answerStanding(refs),
    ...(!refs.length ? { knowledgeClass: "unbekannt" as const } : {}),
    answered: refs.length > 0,
    answer: absaetze.length ? absaetze.map((absatz) => absatz.text).join("\n\n") : null,
    [QUELLWORTLAUTE]: absaetze,
    sources: ids,
    citedSources: ids,
    steps: refs.map((ref) => ({
      description: sourceLabel(ref.title, locale),
      sourceId: ref.id,
      snippet: ref.statement,
    })),
    argumentation: refs.map((ref) => ({
      aussage: ref.statement,
      quellen: [ref.id],
      belegtDurch: ref.id,
    })),
    demo: true,
  };
}

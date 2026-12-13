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

function suchschreibweise(text: string): string {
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
  const begriff = suchschreibweise(frage)
    .replace(/[?.!]$/u, "")
    .trim();
  return begriff.match(gastnetzBezeichnung)?.[0] === begriff;
}

const frageNachDauer =
  /^(?:wie (?:lange|lang) (?:ist|dauert)|how long (?:is|does)|hoe lang (?:is|duurt)) /u;
const bestimmterArtikel = /^(?:der|die|das|the|de|het) /u;
const menge =
  /(?:\d+(?:[.,]\d+)?|ein(?:e[nrms]?)?|zwei|drei|vier|fünf|sechs|sieben|acht|neun|zehn|elf|zwölf|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|een|twee|drie|vijf|zes|zeven|negen|tien|twaalf)/u;
const zeiteinheit =
  /(?:tag(?:e[n]?)?|woche[n]?|monat(?:e[n]?)?|jahr(?:e[n]?)?|stunden?|hours?|days?|weeks?|months?|years?|dag(?:en)?|weken|maand(?:en)?|jaar|jaren|uur|uren)/u;
const expliziteDauer = new RegExp(
  `^(?:beträgt|dauert|ist|lasts|is|duurt) ${menge.source} ${zeiteinheit.source}\\b`,
  "u",
);

// Bei einem eindeutigen Artikeltitel trägt die freigegebene Aussage die Auskunft.
// Bei einer Dauerfrage muss sie die Dauer genau dieses Gegenstands nennen.
export function eindeutigeTitelquelle(
  frage: string,
  refs: readonly KnowledgeRef[],
  objekte: readonly KnowledgeObject[],
  nurObjekt: string | null | undefined,
): KnowledgeRef | undefined {
  const normal = suchschreibweise(frage)
    .replace(/[?.!]$/u, "")
    .trim();
  const dauerfrage = frageNachDauer.test(normal);
  const gegenstand = dauerfrage
    ? normal.replace(frageNachDauer, "").replace(/(?: bei uns| bij ons| last)$/u, "")
    : normal.replace(/^(?:was ist|what is|wat is) /u, "");
  const thema = gegenstand.replace(bestimmterArtikel, "");
  if (!thema || !queryTokens(thema).length) return;
  const titelPasst = (text: string) =>
    suchschreibweise(text).replace(bestimmterArtikel, "") === thema;
  const treffer = refs.filter(
    (ref) =>
      (nurObjekt === undefined || ref.id === nurObjekt) &&
      ref.status === "validiert" &&
      !ref.haltbarkeitAbgelaufen &&
      titelPasst(ref.title),
  );
  const ref = treffer[0];
  if (treffer.length !== 1 || !ref?.statement.trim()) return;
  const ko = objekte.find((k) => k.id === ref.id);
  if (
    !ko ||
    ko.deletedAt ||
    ko.mergedInto ||
    ko.geschlossen ||
    ko.conditions.length ||
    ko.measures.length ||
    inSchutzdatenQuarantaene(ko)
  )
    return;
  if (erkenneSchutzdaten([ref.title, ref.statement]).length) return;
  if (dauerfrage) {
    const aussage = suchschreibweise(ref.statement);
    const anfang = aussage.replace(bestimmterArtikel, "");
    if (!anfang.startsWith(`${thema} `)) return;
    const dauer = anfang.slice(thema.length + 1);
    if (!expliziteDauer.test(dauer)) return;
  }
  return ref;
}

// These are retrieval hints. Neither a shared subject nor a shared place licenses an answer.
function gastnetzThema(text: string): boolean {
  const normal = suchschreibweise(text);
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
  hinweis?: { id: string; satz: string },
): { id: string; titel: string; fassung: number; originalstelle?: string } | undefined {
  if (hinweis) {
    const ref = kandidaten.find((k) => k.id === hinweis.id);
    const fassung = fassungen.get(hinweis.id);
    if (
      ref?.status === "validiert" &&
      !ref.haltbarkeitAbgelaufen &&
      fassung &&
      hinweis.satz.trim() &&
      hinweis.satz.length <= 600 &&
      (ref.statement.includes(hinweis.satz) || ref.bodyText?.includes(hinweis.satz))
    ) {
      return { id: ref.id, titel: ref.title, fassung, originalstelle: hinweis.satz };
    }
  }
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
  suchweg: "stichwort" | "worttreffer" | "nachsuche",
): KnowledgeRef[] {
  const stichwort = suchweg === "stichwort";
  const ausNachsuche = suchweg === "nachsuche";
  const themensuche = gastnetzThema(frage);
  const gerankt = ausNachsuche
    ? undefined
    : new Set(waehleKandidaten(frage, refs, DEFAULT_TOP_K).map((ref) => ref.id));
  const auswahl: KnowledgeRef[] = [];
  let zeichen = frage.length;
  for (const [index, ref] of refs.entries()) {
    const ko = objekte[index];
    if (
      !ko ||
      ko.id !== ref.id ||
      ko.deletedAt ||
      ko.mergedInto ||
      ko.geschlossen ||
      ko.status !== "validiert" ||
      ref.haltbarkeitAbgelaufen ||
      inSchutzdatenQuarantaene(ko) ||
      (nurObjekt !== undefined && nurObjekt !== ref.id)
    )
      continue;
    if (
      stichwort &&
      (!ref.statement.trim() ||
        !gastnetzBezeichnung.test(suchschreibweise(`${ref.title} ${ref.statement}`)))
    )
      continue;
    if (
      gerankt &&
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
    const umfang = felder.reduce((summe, feld) => summe + feld.length, 0);
    // Do not drop the qualifications of a matching source to squeeze it into the model context.
    if (zeichen + umfang > 48_000) {
      if (ausNachsuche) continue;
      return [];
    }
    zeichen += umfang;
    auswahl.push({
      ...ref,
      ...(auflagen.length ? { suchAuflagen: auflagen } : {}),
      ...(ko.conditions.length ? { suchBedingungen: ko.conditions } : {}),
    });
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

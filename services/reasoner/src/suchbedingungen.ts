import { queryTokens } from "./provider";

// A special circumstance needs its own evidence in the cited passage. These equivalents
// verify explicit qualifications across languages; they never nominate sources.
const ausdruecke = [
  /\b(?:wartung\p{L}*|instandhaltung\p{L}*|maintenance|onderhoud\p{L}*)\b/iu,
  /\b(?:notf[aä]ll\p{L}*|notlag\p{L}*|emergenc(?:y|ies)|noodgeval\p{L}*|noodsituatie\p{L}*)\b/iu,
  /\b(?:störung\p{L}*|ausf[aä]ll\p{L}*|outages?|storingen|storing)\b/iu,
  /\b(?:genehmig\p{L}*|zustimmung\p{L}*|ja (?:gesagt|sagt)|approv(?:al|als|e|es|ed|ing)|authori[sz](?:ation|ed|es)|sign(?:s|ed)?[ -]+off|says? yes|giv(?:e|es|en) (?:a nod|the go-ahead)|consent|toestemming\p{L}*|goedkeur\p{L}*|goedgekeurd\p{L}*|ja (?:heeft |had )?(?:gezegd|zegt))\b/iu,
];
const bedingungssatz =
  /\b(?:if|unless|provided that|during|while|whenever|after|before|once|when(?!\s+(?:is|are|do|does|did|will|can|should|may|must)\b)|in (?:the )?(?:event|case) of|falls|wenn|sofern|während|solange|nachdem|bevor|sobald|beim|bei (?:einem|einer)|indien|tijdens|nadat|voordat|zodra|zolang|terwijl|mits|tenzij|wanneer(?!\s+(?:is|zijn|kan|mogen|mag|kunnen)\b)|in geval van|bij een|als)\b/iu;

// A role ("as a visitor") and the approval status of a source qualify a noun, not the policy.
const rollenangabe =
  /\bals\s+(?:gast|besucher(?:in)?|bezoeker|buitenstaander)(?=\s+(?:über|per|mit|ins?|auf|an|in|via|met|op|bij|aan|toegang|zugang)\b|\s*[,?.!]|$)/giu;
const quellenfreigabe =
  /\b(?:approved\s+(?:company\s+)?(?:sources?|polic(?:y|ies)|rules?|documents?)|(?:freigegeben|genehmigt)\p{L}*\s+(?:quelle\p{L}*|regel\p{L}*|dokument\p{L}*)|goedgekeurde?\s+(?:bron(?:nen)?|regel\p{L}*|document\p{L}*))\b/giu;

// For circumstances outside the known equivalents, the model aligns their meaning. Its
// evidence must come from the conditional clause itself, not from the main rule next to it.
function ausBedingungssatz(satz: string, auszug: string): boolean {
  return satz.split(/[,;.!?]/u).some((teil) => {
    const anfang = bedingungssatz.exec(teil);
    if (!anfang) return false;
    const bedingung = teil.slice(anfang.index).trim();
    const inhalt = bedingung.slice(anfang[0].length).trim();
    return (
      bedingung.includes(auszug) &&
      (auszug.match(/[\p{L}\p{N}]{3,}/gu) ?? []).some((wort) => inhalt.includes(wort))
    );
  });
}

// A clausal marker ("wenn …", "while …") owns every content word up to the next marker or
// punctuation mark. A nominal adjunct ("beim Schleifen von Hand im Freien") owns its noun and
// everything attached to it. In German and Dutch the main predicate follows in the same clause;
// it begins at the first determiner or pronoun that no preposition governs ("… meine Augen
// schützen"). Without such a boundary the whole remainder counts, which fails closed.
const nominalerUmstand = /^(?:beim|bei (?:einem|einer)|bij een)$/iu;
const jederBedingungssatz = new RegExp(bedingungssatz.source, "giu");
const satzglied =
  /^(?:die|das|den|dem|eine?[nm]?|kein(?:e[nmrs]?)?|(?:mein|dein|sein|ihr|unser|eur)(?:e[nmrs]?)?|euer|ich|wir|man|er|sie|es|mich|mir|uns|de|het|een|geen|mijn|je|jouw|zijn|haar|onze|ons|ik|we|wij|men)$/iu;
const verhaeltniswort =
  /^(?:von|vom|ohne|mit|in|im|an|am|auf|unter|über|für|zu|zum|zur|bei|beim|nach|vor|aus|durch|neben|hinter|zwischen|gegen|wegen|trotz|um|van|zonder|met|op|onder|aan|buiten|binnen|door|voor|na|bij|naast|tussen|tegen|uit|over|om)$/iu;

type Umstand = { nominal: boolean; begriffe: string[] };

function umstandsbegriffe(text: string): Umstand[] {
  return text.split(/[,;.!?]/u).flatMap((teil) => {
    const anfaenge = [...teil.matchAll(jederBedingungssatz)];
    return anfaenge.map((anfang, i) => {
      const rest = teil
        .slice((anfang.index ?? 0) + anfang[0].length, anfaenge[i + 1]?.index ?? teil.length)
        .trim();
      const nominal = nominalerUmstand.test(anfang[0]);
      if (!nominal) return { nominal, begriffe: queryTokens(rest) };
      const woerter = rest.split(/\s+/u);
      const ende = woerter.findIndex(
        (wort, stelle) =>
          stelle > 0 && satzglied.test(wort) && !verhaeltniswort.test(woerter[stelle - 1] ?? ""),
      );
      return {
        nominal,
        begriffe: queryTokens(woerter.slice(0, ende < 0 ? woerter.length : ende).join(" ")),
      };
    });
  });
}

// Query tokens consist of letters and digits only; each must begin a word of the sentence.
const nennt = (satz: string, begriff: string) =>
  new RegExp(`(?<![\\p{L}\\p{N}])${begriff}`, "u").test(satz);

// The cited original sentence itself names the circumstance. This needs no model claim, and a
// circumstance the sentence does not mention (maintenance, supervision, approval) stays open.
function woertlichGenannt(umstaende: readonly string[][], saetze: readonly string[]): boolean {
  return (
    umstaende.length > 0 &&
    umstaende.every(
      (begriffe) =>
        begriffe.length > 0 &&
        saetze.some((satz) => begriffe.every((begriff) => nennt(satz, begriff))),
    )
  );
}

export function sindSuchbedingungenBelegt(
  frage: string,
  belegsaetze: readonly string[],
  bindungen: unknown,
  // Question and cited sentences are reliably written in different languages.
  anderssprachig = false,
  // Where the answer is given in the language of the question: the renderings of the cited
  // sentences in that language (the bound reading view; empty if there is none). They were
  // written without the pairing below and never count as evidence by themselves.
  stuetze?: readonly string[],
): boolean {
  const umstaende = frage.replace(rollenangabe, " ").replace(quellenfreigabe, " ");
  if (!bedingungssatz.test(umstaende) && !ausdruecke.some((wort) => wort.test(umstaende)))
    return true;
  const normal = (s: string) => s.normalize("NFC").toLowerCase().replace(/\s+/gu, " ").trim();
  const frageNormal = normal(frage);
  const saetze = belegsaetze.map(normal);
  const stuetzen = stuetze?.map(normal);
  // Bindings are optional model metadata. A malformed or unsupported one proves nothing and is
  // ignored; it cannot remove what the cited sentence itself states, and nothing below passes
  // on the model's word alone.
  const gedeckteUmstaende = new Set<RegExp>();
  const gebunden = new Set<string>();
  let belegt = 0;
  for (const bindung of Array.isArray(bindungen) ? bindungen : []) {
    if (!bindung || typeof bindung.frage !== "string" || typeof bindung.beleg !== "string")
      continue;
    const gefragt = normal(bindung.frage);
    const gedeckt = normal(bindung.beleg);
    if (!gefragt || !gedeckt || !frageNormal.includes(gefragt)) continue;
    const genannt = ausdruecke.filter((wort) => wort.test(gefragt));
    // A model may select the approval phrase within a full sentence that also states the
    // maintenance period. Both must be evidenced in that very sentence, never in another source.
    if (genannt.length && !genannt.some((wort) => wort.test(gedeckt))) continue;
    if (
      saetze.some(
        (satz) =>
          satz.includes(gedeckt) &&
          (genannt.length
            ? genannt.every((wort) => wort.test(satz))
            : ausBedingungssatz(satz, gedeckt)),
      )
    ) {
      belegt += 1;
      for (const wort of genannt) gedeckteUmstaende.add(wort);
      for (const wort of queryTokens(gefragt)) gebunden.add(wort);
    }
  }
  if (!ausdruecke.every((wort) => !wort.test(umstaende) || gedeckteUmstaende.has(wort)))
    return false;
  return umstandsbegriffe(umstaende).every(({ nominal, begriffe }) => {
    // Where the original uses the question's own word for the circumstance, no model claim can
    // stand in for a modifier the original does not contain ("von Hand", "im Freien").
    // Across languages the original shares only names with the question ("op de Nordkai"). The
    // circumstance is then the first word it does not contain, wherever the clause puts its verb.
    const genannt = (wort: string) => saetze.some((satz) => nennt(satz, wort));
    const kopf = anderssprachig
      ? (begriffe.find((wort) => !genannt(wort)) ?? begriffe[0])
      : begriffe[0];
    if (kopf !== undefined && genannt(kopf)) return woertlichGenannt([begriffe], saetze);
    // In another wording a verified binding must name this circumstance, and for a clause all
    // of it, not just its unmodified core.
    if (kopf === undefined) return belegt > 0;
    // A pairing is the model's word: it can copy the whole clause of the question next to a real
    // but unrelated span of the sentence. Every term of the circumstance (the activity and each
    // added manner, place or condition) must therefore also stand in the cited sentence or in
    // its rendering in the language of the question. The activity itself is the term the
    // original lacks, so a name both share never supports it. The known equivalents above are
    // such a support of their own.
    const gestuetzt = (wort: string) =>
      !stuetzen ||
      genannt(wort) ||
      stuetzen.some((satz) => nennt(satz, wort)) ||
      ausdruecke.some((gleich) => gleich.test(wort) && saetze.some((satz) => gleich.test(satz)));
    return (
      gebunden.has(kopf) &&
      begriffe.every(gestuetzt) &&
      (nominal ||
        begriffe.every((wort) => gebunden.has(wort) || saetze.some((satz) => nennt(satz, wort))))
    );
  });
}

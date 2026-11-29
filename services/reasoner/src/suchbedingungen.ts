// A special circumstance needs its own evidence in the cited passage. These equivalents
// verify explicit qualifications across languages; they never nominate sources.
const ausdruecke = [
  /\b(?:wartung\p{L}*|instandhaltung\p{L}*|maintenance|onderhoud\p{L}*)\b/iu,
  /\b(?:notf[aä]ll\p{L}*|notlag\p{L}*|emergenc(?:y|ies)|noodgeval\p{L}*|noodsituatie\p{L}*)\b/iu,
  /\b(?:störung\p{L}*|ausf[aä]ll\p{L}*|outages?|storingen|storing)\b/iu,
  /\b(?:genehmig\p{L}*|zustimmung\p{L}*|approv(?:al|als|e|es|ed|ing)|authori[sz](?:ation|ed|es)|sign(?:s|ed)?[ -]+off|consent|toestemming\p{L}*|goedkeur\p{L}*|goedgekeurd\p{L}*)\b/iu,
];
const bedingungssatz =
  /\b(?:if|unless|provided that|during|while|whenever|after|before|once|when(?!\s+(?:is|are|do|does|did|will|can|should|may|must)\b)|in (?:the )?(?:event|case) of|falls|wenn|sofern|während|solange|nachdem|bevor|sobald|beim|bei (?:einem|einer)|indien|tijdens|nadat|voordat|zodra|zolang|terwijl|mits|tenzij|wanneer(?!\s+(?:is|zijn|kan|mogen|mag|kunnen)\b)|in geval van|bij een|als)\b/iu;

// A role ("as a visitor") and the approval status of a source qualify a noun, not the policy.
const rollenangabe =
  /\bals\s+(?:gast|besucher(?:in)?|bezoeker|buitenstaander)(?=\s+(?:über|per|mit|ins?|auf|an|in|via|met|op|bij|aan|toegang|zugang)\b|\s*[,?.!]|$)/giu;
const quellenfreigabe =
  /\b(?:approved\s+(?:company\s+)?(?:sources?|polic(?:y|ies)|rules?|documents?)|(?:freigegeben|genehmigt)\p{L}*\s+(?:quelle\p{L}*|regel\p{L}*|dokument\p{L}*)|goedgekeurde?\s+(?:bron(?:nen)?|regel\p{L}*|document\p{L}*))\b/giu;

export function sindSuchbedingungenBelegt(
  frage: string,
  belegsaetze: readonly string[],
  bindungen: unknown,
): boolean {
  const umstaende = frage.replace(rollenangabe, " ").replace(quellenfreigabe, " ");
  if (!bedingungssatz.test(umstaende) && !ausdruecke.some((wort) => wort.test(umstaende)))
    return true;
  const normal = (s: string) => s.normalize("NFC").toLowerCase().replace(/\s+/gu, " ").trim();
  const frageNormal = normal(frage);
  const saetze = belegsaetze.map(normal);
  if (!Array.isArray(bindungen) || !bindungen.length) return false;
  const gedeckteUmstaende = new Set<RegExp>();
  for (const bindung of bindungen) {
    if (!bindung || typeof bindung.frage !== "string" || typeof bindung.beleg !== "string")
      return false;
    const gefragt = normal(bindung.frage);
    const gedeckt = normal(bindung.beleg);
    if (!gefragt || !gedeckt || !frageNormal.includes(gefragt)) return false;
    const genannt = ausdruecke.filter((wort) => wort.test(gefragt));
    // A model may select the approval phrase within a full sentence that also states the
    // maintenance period. Both must be evidenced in that very sentence, never in another source.
    if (genannt.length && !genannt.some((wort) => wort.test(gedeckt))) return false;
    if (!saetze.some((satz) => satz.includes(gedeckt) && genannt.every((wort) => wort.test(satz))))
      return false;
    for (const wort of genannt) gedeckteUmstaende.add(wort);
  }
  return ausdruecke.every((wort) => !wort.test(umstaende) || gedeckteUmstaende.has(wort));
}

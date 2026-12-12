import { queryTokens } from "./provider";
import type { KnowledgeRef } from "./types";

export function standortWoerter(text: string): string {
  return ` ${text
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()} `;
}

const ortsname = /\p{Lu}[\p{Ll}\p{M}\d'-]+(?:[ \t]+\p{Lu}[\p{Ll}\p{M}\d'-]+){1,4}/u.source;
const ortsverbindung = /\s+(?:und|and|en|sowie|versus|vs\.?|&)\s+/u;
// After a German article the capitalised words are ordinary nouns of the sentence ("in der
// Schleiferei Augenschutz erforderlich"), not one multi-word name; `ortsangabenBelegt` checks
// such a place phrase against the original.
const standortangabe = new RegExp(
  `\\b(?:[Ss]tandort|[Ll]ocatie|[Ss]ite|[Aa]t|[Ii]n|[Bb]ij|[Oo]p)\\s+(?:(?:the|de|het)\\s+)?(${ortsname}(?:${ortsverbindung.source}${ortsname})*)`,
  "gu",
);
// English and Dutch capitalise names only. A single capitalised word after a word that
// introduces a site is therefore a name. German capitalises every noun: see `ortsangabenBelegt`.
const einzelname = /\p{Lu}[\p{Ll}\p{M}\d'-]+/u.source;
const einzelstandort = new RegExp(
  `\\b(?:[Ss]tandort|[Ll]ocatie|[Ss]ite|[Aa]t|[Bb]ij|[Vv]an|[Oo]p)\\s+(?:(?:the|de|het)\\s+)?(${einzelname})(?![\\p{L}\\p{M}\\d'-]|[ \\t]+\\p{Lu})`,
  "gu",
);

// In a comparison the preposition can apply to several sites, e.g. “at North Quay and Oak Dock”.
export function suchStandorte(frage: string): string[] {
  const orte = [...frage.matchAll(standortangabe)].flatMap((treffer) =>
    (treffer[1] ?? "").split(ortsverbindung).map(standortWoerter),
  );
  for (const treffer of frage.matchAll(einzelstandort))
    orte.push(standortWoerter(treffer[1] ?? ""));
  return [...new Set(orte)];
}

// German place phrases: "am Nordkai", "in der Schleiferei", "im Freien". Case cannot tell a site
// name from an ordinary noun here. A German original does not translate such a noun, so it has
// to contain it: another site, room or setting is not what the original regulates. Against an
// original in another language an ordinary noun may be translated and cannot be compared.
const ortsphrase =
  /(?<![\p{L}\p{N}])(?:[Aa]m|[Ii]m|[Aa]uf|[Aa]n|[Ii]n)\s+(?:(?:der|dem|den|einem|einer)\s+)?(\p{Lu}[\p{L}\p{M}\d]+)/gu;
const deutschesFunktionswort =
  /(?<![\p{L}\p{N}])(?:der|das|ist|und|eine|einen|zu|dem|beim|am|im|nicht|wird|sind|für|mit|auf)(?![\p{L}\p{N}])/gu;

export function ortsangabenBelegt(frage: string, herkunft: string): boolean {
  const wortlaut = herkunft.normalize("NFKC").toLowerCase();
  if (new Set(wortlaut.match(deutschesFunktionswort)).size < 2) return true;
  return [...frage.matchAll(ortsphrase)].every((treffer) => {
    const wort = queryTokens(treffer[1] ?? "")[0] ?? (treffer[1] ?? "").toLowerCase();
    return new RegExp(`(?<![\\p{L}\\p{N}])${wort}`, "u").test(wortlaut);
  });
}

export function quellenAmStandort(
  quellen: readonly KnowledgeRef[],
  orte: readonly string[],
): readonly KnowledgeRef[] {
  if (!orte.length) return quellen;
  return quellen.filter((quelle) => {
    const wortlaut = standortWoerter(
      `${quelle.title} ${quelle.statement} ${quelle.bodyText ?? ""}`,
    );
    return orte.some((ort) => wortlaut.includes(ort));
  });
}

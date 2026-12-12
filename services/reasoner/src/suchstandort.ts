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

const nameImSatz = /\p{Lu}[\p{L}\p{M}\p{N}'’-]*(?:[ \t]+\p{Lu}[\p{L}\p{M}\p{N}'’-]*)*/u.source;
// In a German source an explicitly named site, or the locality qualifying a named work
// area, identifies the site independently of the title or the user's question.
const quellort = new RegExp(
  `(?:\\b(?:Standort|Niederlassung|Standorte)|\\b(?:[Ii]n|[Aa]n|[Aa]uf|[Bb]ei|[Vv]or|[Ii]m)\\s+(?:(?:der|dem|den|einer|einem)\\s+)?(?:[\\p{Ll}][\\p{L}-]+\\s+){0,2}\\p{Lu}[\\p{L}-]+\\s+(am|im|in|bei|von))\\s+(${nameImSatz})`,
  "gu",
);
// English and Dutch leave ordinary place nouns lower-case. A capitalised site introduced
// in the reading must occur in the quoted sentence, even when the question names no site.
const leseort = new RegExp(
  `\\b(?:[Aa]t|[Ii]n|[Oo]n|[Nn]ear|[Ff]rom|[Bb]ij|[Oo]p|[Aa]an|[Vv]an|[Nn]aast|[Ss]ite|[Ll]ocatie)\\s+(?:(?:the|de|het)\\s+)?(${nameImSatz})`,
  "gu",
);
// Both languages capitalise calendar names. “Am Mittwoch” and “on Wednesday” can occupy the
// same syntactic position as a site, but a translation should use its own day or month name.
const kalendernamen = new Set(
  ["de", "en"].flatMap((sprache) => {
    const tag = new Intl.DateTimeFormat(sprache, { weekday: "long", timeZone: "UTC" });
    const monat = new Intl.DateTimeFormat(sprache, { month: "long", timeZone: "UTC" });
    return [
      ...Array.from({ length: 7 }, (_, i) => tag.format(Date.UTC(2024, 0, i + 1))),
      ...Array.from({ length: 12 }, (_, i) => monat.format(Date.UTC(2024, i, 1))),
    ];
  }),
);
const bereichOhneEigennamen = /^(?:Freien|Außenbereich|Aussenbereich|Innenbereich)$/u;

export function lesungBewahrtOrte(original: string, lesung: string, sprache?: string): boolean {
  const quelle = standortWoerter(original);
  const ziel = standortWoerter(lesung);
  for (const [, ortswort, name] of original.matchAll(quellort)) {
    if (!name || (ortswort === "im" && bereichOhneEigennamen.test(name))) continue;
    if (!kalendernamen.has(name) && !ziel.includes(standortWoerter(name))) return false;
  }
  if (sprache === "en" || sprache === "nl") {
    for (const ort of lesung.matchAll(leseort)) {
      if (ort[1] && !kalendernamen.has(ort[1]) && !quelle.includes(standortWoerter(ort[1])))
        return false;
    }
  }
  return true;
}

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

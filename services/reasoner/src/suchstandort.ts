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
const standortangabe = new RegExp(
  `\\b(?:[Ss]tandort|[Ll]ocatie|[Ss]ite|[Aa]t|[Ii]n|[Bb]ij)\\s+(?:(?:the|de|het|der|dem)\\s+)?(${ortsname}(?:${ortsverbindung.source}${ortsname})*)`,
  "gu",
);

// In a comparison the preposition can apply to several sites, e.g. “at North Quay and Oak Dock”.
export function suchStandorte(frage: string): string[] {
  const orte = [...frage.matchAll(standortangabe)].flatMap((treffer) =>
    (treffer[1] ?? "").split(ortsverbindung).map(standortWoerter),
  );
  return [...new Set(orte)];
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

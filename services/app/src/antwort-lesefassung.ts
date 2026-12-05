import { type Lesesprache, uebersetzeImLesedienst } from "./artikeluebersetzung";

/** Reading view only. Keep the answer receipt, evidence offsets and citation numbers in the original. */
export async function antwortLesefassung(
  antwort: string,
  sprache: Lesesprache,
  lesen = uebersetzeImLesedienst,
): Promise<{ sprache: Lesesprache; text: string | null }> {
  const teile = antwort.split(/(\[\d+\]|\r?\n+|`[^\n`]+`|https?:\/\/[^\s]+)/u);
  const ausgabe: string[] = [];
  try {
    for (const [i, teil] of teile.entries()) {
      if (i % 2 || !/\p{L}/u.test(teil)) {
        ausgabe.push(teil);
        continue;
      }
      const stuecke = teil.match(/[\s\S]{1,1980}(?:\s+|$)|[\s\S]{1,1980}/gu) ?? [];
      for (const stueck of stuecke) {
        const kern = stueck.trim();
        if (!kern) {
          ausgabe.push(stueck);
          continue;
        }
        const text = await lesen(kern, sprache);
        if (!text?.trim()) return { sprache, text: null };
        ausgabe.push(
          stueck.slice(0, stueck.indexOf(kern)),
          text,
          stueck.slice(stueck.indexOf(kern) + kern.length),
        );
      }
    }
  } catch {
    return { sprache, text: null };
  }
  return { sprache, text: ausgabe.join("") };
}

import { lesungBewahrtOrte, textsprache } from "../../reasoner";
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

const MARKEN = /\[[0-9\s,]+\]/g;

/**
 * Binds the reading view to the evidence of the original: one reading paragraph per original
 * paragraph, with the same source marks and that paragraph's sources. Anything else is no
 * reading view of this answer.
 */
export function leseabsaetze(
  original: readonly { text: string; quellen: readonly string[] }[] | undefined,
  lesetext: string,
): { text: string; quellen: string[] }[] | undefined {
  const teile = lesetext
    .split(/\n[ \t]*\n/)
    .map((teil) => teil.trim())
    .filter((teil) => teil.length > 0);
  if (!original?.length || teile.length !== original.length) return undefined;
  const marken = (text: string) => (text.match(MARKEN) ?? []).join("");
  const gebunden = original.map((absatz, i) => ({
    text: teile[i] ?? "",
    quellen: [...absatz.quellen],
  }));
  return gebunden.every((absatz, i) => marken(absatz.text) === marken(original[i]?.text ?? ""))
    ? gebunden
    : undefined;
}

export type GebundeneLesefassung = {
  sprache: Lesesprache;
  text: string | null;
  absaetze?: { text: string; quellen: string[] }[];
};

/**
 * The reading view an answer carries in the language of its question. A candidate counts only
 * bound paragraph by paragraph to the evidence of the original, and never when it is the original
 * again or recognisably written in another language than requested. `undefined`: nothing is due.
 * `text: null`: a reading view is due but not available; the original stands, and says so.
 */
export async function lesefassungDerAntwort(eingabe: {
  original: string;
  absaetze: readonly { text: string; quellen: readonly string[] }[] | undefined;
  sprache: Lesesprache;
  /** The rendering the answering model supplied with its selection, if any. */
  modell: string | undefined;
  /** The local reader, only where this path may use a model at all. */
  lokal?: () => Promise<{ text: string | null }>;
}): Promise<GebundeneLesefassung | undefined> {
  const { original, absaetze, sprache, modell, lokal } = eingabe;
  const erkannt = textsprache(original.replace(MARKEN, " "));
  if (erkannt === sprache) return undefined;
  const kern = (text: string) => text.replace(/\s+/gu, " ").trim();
  const gleich = (text: string | null | undefined) =>
    typeof text === "string" && kern(text) === kern(original);
  const geprueft = (text: string | null | undefined): GebundeneLesefassung | undefined => {
    if (!text || gleich(text)) return undefined;
    const geschrieben = textsprache(text.replace(MARKEN, " "));
    if (geschrieben !== undefined && geschrieben !== sprache) return undefined;
    const gebunden = leseabsaetze(absaetze, text);
    if (
      !gebunden ||
      !absaetze?.every((quelle, i) =>
        lesungBewahrtOrte(quelle.text, gebunden[i]?.text ?? "", sprache),
      )
    )
      return undefined;
    return { sprache, text, absaetze: gebunden };
  };
  const ausModell = geprueft(modell);
  if (ausModell) return ausModell;
  // A short sentence does not reveal its language. Where this path may read locally, the reader
  // decides: its bound rendering is the reading view, and a reading equal to the original
  // confirms the original as it stands (same language, or a language-neutral identifier).
  const gelesen = lokal ? (await lokal()).text : undefined;
  const ausLesung = geprueft(gelesen);
  if (ausLesung) return ausLesung;
  // Still unknown, and nothing says another language: no rendering was confirmed missing.
  if (erkannt === undefined && (gleich(gelesen) || (!gelesen && (!modell || gleich(modell)))))
    return undefined;
  return { sprache, text: null };
}

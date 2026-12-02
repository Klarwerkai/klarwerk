import {
  type KnowledgeObject,
  type KoService,
  inSchutzdatenQuarantaene,
} from "../../knowledge-object";
import { PRODUKTWISSEN_SPACE } from "../../knowledge-object/public";
import { queryTokens } from "../../reasoner";
import { htmlToPlainText } from "../../structure";
import { uebersetzeImLesedienst } from "./artikeluebersetzung";
import type { SessionUser } from "./http";
import { darfSehen, sqlSichtbarkeitFuer } from "./sichtbarkeit";

const FACHFRAGE = new Set(
  [
    "where",
    "which",
    "would",
    "should",
    "could",
    "whether",
    "handbook",
    "according",
    "tell",
    "say",
    "says",
    "please",
    "waar",
    "welk",
    "welke",
    "staat",
    "handboek",
    "handbuch",
  ].flatMap(queryTokens),
);
const absatzTag = /<(h[1-6]|p|li|td|pre|blockquote)\b[^>]*>([\s\S]*?)<\/\1>/gi;

export function lesbarerHandbuchartikel(user: SessionUser, ko: KnowledgeObject) {
  return (
    ko.spaceId === PRODUKTWISSEN_SPACE &&
    !!ko.produktwissenHerkunft &&
    ko.status === "validiert" &&
    !ko.deletedAt &&
    !ko.mergedInto &&
    !inSchutzdatenQuarantaene(ko) &&
    darfSehen(user, ko)
  );
}

function passagen(ko: KnowledgeObject) {
  let abschnitt = "";
  const result = [{ text: ko.statement, abschnitt }];
  for (const match of (ko.bodyHtml ?? "").matchAll(absatzTag)) {
    const tag = match[1] ?? "";
    const text = htmlToPlainText(match[2] ?? "");
    if (tag.startsWith("h")) {
      if (text === "Related articles" || text === "Source references") break;
      abschnitt = text;
    } else if (text) {
      // The quoted prefix is kept verbatim. Each excerpt fits the versioned source viewer.
      for (const satz of text.length <= 580 ? [text] : text.split(/(?<=[.!?])\s+/u)) {
        const zitat = satz.length <= 580 ? satz : satz.slice(0, 580).replace(/\s+\S*$/u, "");
        if (zitat) result.push({ text: zitat, abschnitt });
      }
    }
  }
  return result;
}

export interface HandbuchFund {
  id: string;
  version: number;
  titel: string;
  abschnitt: string;
  zitat: string;
  autor: string;
}

/** All query concepts must occur in the same article, with a majority in the passage and its headings.
 * Shared headings alone cannot supply an answer. The output is always verbatim. */
export function findeHandbuchstelle(
  kos: readonly KnowledgeObject[],
  frage: string,
): HandbuchFund | null {
  const wortschatz = new Map<string, string[]>();
  // The shared question tokenizer handles function words, IDs and plurals. Fold English verb
  // inflections before it processes them. The original quotation never goes through this path.
  function woerter(text: string): Set<string> {
    const ergebnis = new Set<string>();
    const normal = text.toLowerCase().replace(/\bback(?:ed|ing)?[ -]+up\b/gu, "backup");
    for (const roh of normal.match(/[\p{L}\p{N}]+/gu) ?? []) {
      let formen = wortschatz.get(roh);
      if (!formen) {
        const wort = roh
          .replace(/ied$/u, "y")
          .replace(/ies$/u, "y")
          .replace(/^(.{3,}?)(?:ing|ed)$/u, "$1")
          .replace(/(.)\1$/u, (end) => (end === "nn" || end === "tt" ? (end[0] ?? end) : end));
        formen = [...new Set([...queryTokens(roh), ...queryTokens(wort)])];
        wortschatz.set(roh, formen);
      }
      for (const form of formen) ergebnis.add(form);
    }
    return ergebnis;
  }
  const inhaltsworte = [
    ...new Set(
      frage
        .toLowerCase()
        .replace(/\bback(?:ed|ing)?[ -]+up\b/gu, "backup")
        .match(/[\p{L}\p{N}]+/gu) ?? [],
    ),
  ];
  const suchworte = inhaltsworte
    .map((w) => woerter(w))
    .filter((formen) => formen.size > 0 && ![...formen].some((w) => FACHFRAGE.has(w)));
  if (!suchworte.length || suchworte.length > 32) return null;
  const treffer = (text: string) => {
    const worte = woerter(text);
    return suchworte.flatMap((formen, i) => ([...formen].some((w) => worte.has(w)) ? [i] : []));
  };
  let bester: HandbuchFund | null = null;
  let hoechstwert = 0;
  for (const ko of kos) {
    const titel = treffer(ko.title);
    const eintrag = new Set(titel);
    const teile = passagen(ko).map(({ text, abschnitt }) => {
      const direkt = treffer(text);
      const ort = treffer(abschnitt);
      for (const term of [...direkt, ...ort]) eintrag.add(term);
      return { text, abschnitt, direkt, ort };
    });
    if (eintrag.size !== suchworte.length) continue;
    for (const { text, abschnitt, direkt, ort } of teile) {
      const abdeckung = new Set([...direkt, ...ort, ...titel]).size;
      if (!direkt.length || abdeckung < Math.ceil(suchworte.length * 0.6)) continue;
      // Reward each distinct concept covered by the quotation in its own context.
      // An incidental list of keywords elsewhere in the handbook may cover less of the question.
      const wert =
        abdeckung * 6 +
        direkt.length * 8 +
        titel.length * 3 +
        ort.length * 2 +
        (abschnitt && text.length > 45 ? 1 : 0);
      if (wert < hoechstwert || (wert === hoechstwert && bester && ko.id >= bester.id)) continue;
      hoechstwert = wert;
      bester = {
        id: ko.id,
        version: ko.version,
        titel: ko.title,
        abschnitt,
        zitat: text,
        autor: ko.history.find((h) => h.version === ko.version)?.author ?? ko.author,
      };
    }
  }
  return bester;
}

export async function frageImHandbuch(
  ko: KoService,
  user: SessionUser,
  frage: string,
  sprache: "de" | "en" | "nl",
): Promise<HandbuchFund | null> {
  if (!user.spaceLesbar?.has(PRODUKTWISSEN_SPACE) || !frage.trim() || frage.length > 2000)
    return null;
  const kandidat = (
    await ko.list(
      { status: "validiert", tag: "klarwerk-product-knowledge" },
      sqlSichtbarkeitFuer(user),
    )
  ).filter((artikel) => lesbarerHandbuchartikel(user, artikel));
  if (!kandidat.length) return null;
  if (sprache !== "en") {
    const uebersetzt = await uebersetzeImLesedienst(frage, "en").catch(() => null);
    if (uebersetzt && uebersetzt !== frage) {
      const fund = findeHandbuchstelle(kandidat, uebersetzt);
      if (fund) return fund;
    }
  }
  return findeHandbuchstelle(kandidat, frage);
}

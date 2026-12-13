import { type KnowledgeObject, visibleTextFromBodyHtml } from "../../knowledge-object";
import { type AnswerResult, type ReasonerLocale, excerptRangesInDocument } from "../../reasoner";
import { type AnswerRecord, modelAnswerTextHash } from "./types";

/** Bind the verdict and the original passages used by this run. The user's text is saved only by the consented conversation. */
export async function wordPruefbeleg(
  dokument: string,
  sprache: ReasonerLocale,
  result: AnswerResult,
  quellen: readonly KnowledgeObject[],
  ladeBody: (ko: KnowledgeObject) => Promise<string | null | undefined>,
): Promise<AnswerRecord["wordPruefung"]> {
  if (result.abgeschnitten || result.ersatzGrund || result.demo) return;
  const satzHash = modelAnswerTextHash(dokument);
  if (!result.answered) return { art: "offen", satzHash, sprache, stellen: [] };
  const art = result.dokumentUrteil?.art;
  if (!art || !result.argumentation?.length) return;
  const stellen: NonNullable<AnswerRecord["wordPruefung"]>["stellen"][number][] = [];
  const bodies = new Map<string, string>();
  for (const glied of result.argumentation) {
    const id = glied.belegtDurch;
    const ko = quellen.find((q) => q.id === id);
    if (!ko || ko.status !== "validiert" || !result.citedSources.includes(id) || !glied.aussage)
      return;
    // The provider already bound the quotation to this specific source. Read its literal
    // typography, preferring the body just like the saved-version viewer.
    let body = bodies.get(id);
    if (body === undefined) {
      body = visibleTextFromBodyHtml(ko.bodyHtml ?? (await ladeBody(ko)));
      bodies.set(id, body);
    }
    const imBody = excerptRangesInDocument(glied.aussage, body);
    const erster = imBody.next().value;
    const fundorte = erster ? imBody : excerptRangesInDocument(glied.aussage, ko.statement);
    const fund = erster ?? fundorte.next().value;
    if (!fund) return;
    const feld = erster ? "body" : "statement";
    const { start, end } = fund;
    const original = (erster ? body : ko.statement).slice(start, end);
    if (
      stellen.some(
        (s) => s.id === id && s.feld === feld && s.start === start && s.laenge === original.length,
      )
    )
      continue;
    const eindeutig = fundorte.next().done === true;
    stellen.push({
      id,
      fassung: ko.version,
      feld,
      start,
      laenge: original.length,
      hash: modelAnswerTextHash(original),
      eindeutig,
    });
  }
  if (!result.citedSources.every((id) => stellen.some((s) => s.id === id))) return;
  return { art, satzHash, sprache, stellen };
}

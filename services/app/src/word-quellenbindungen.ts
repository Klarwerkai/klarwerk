import { createHash } from "node:crypto";
import type { Pool } from "pg";
import type { KnowledgeObject } from "../../knowledge-object";
import { htmlToPlainText } from "../../structure";

export interface WordLinkInput {
  documentId: string;
  stepId: string;
  documentTitle: string;
  reviewTitle?: string;
  koId: string;
  sourceVersion: number;
  quote: string;
  stepText: string;
}

export interface WordStepChange {
  fromVersion: number;
  toVersion: number;
  oldStep: string;
  newStep: string;
}

export interface WordSourceBinding extends WordLinkInput {
  id: string;
  owner: string;
  revision: number;
  initialFingerprint: string;
  lastApplied?: WordStepChange;
}

export function wordBindingId(owner: string, documentId: string, stepId: string): string {
  return createHash("sha256")
    .update(JSON.stringify([owner, documentId, stepId]))
    .digest("hex");
}

export function registrationFingerprint(input: WordLinkInput): string {
  return createHash("sha256")
    .update(
      JSON.stringify([
        input.documentTitle,
        input.reviewTitle ?? null,
        input.koId,
        input.sourceVersion,
        input.quote,
        input.stepText,
      ]),
    )
    .digest("hex");
}

// A reviewer records the meaning of a change to this source passage. It applies
// to uses of that passage without publishing anyone's private document content.
export interface SourceDecision {
  id: string;
  koId: string;
  fromVersion: number;
  toVersion: number;
  oldQuote: string;
  quote: string | null;
  mode: "add" | "replace";
  revision: number;
  by: string;
}

export function sourceDecisionId(
  koId: string,
  fromVersion: number,
  toVersion: number,
  oldQuote: string,
) {
  return createHash("sha256")
    .update(JSON.stringify([koId, fromVersion, toVersion, oldQuote]))
    .digest("hex");
}

export interface WordSourceRepo {
  get(id: string): Promise<WordSourceBinding | undefined>;
  forDocument(owner: string, documentId: string): Promise<WordSourceBinding[]>;
  forReview(koId: string): Promise<WordSourceBinding[]>;
  decisions(koId: string, toVersion: number): Promise<SourceDecision[]>;
  decide(row: SourceDecision, baseRevision: number, sourceRow: number): Promise<boolean>;
  save(binding: WordSourceBinding, baseRevision: number, sourceRow: number): Promise<boolean>;
}

export class MemoryWordSourceRepo implements WordSourceRepo {
  private readonly rows = new Map<string, WordSourceBinding>();
  private readonly impacts = new Map<string, SourceDecision>();
  async decisions(koId: string, toVersion: number) {
    return structuredClone(
      [...this.impacts.values()].filter((r) => r.koId === koId && r.toVersion === toVersion),
    );
  }
  async decide(row: SourceDecision, baseRevision: number) {
    if (
      row.revision !== baseRevision + 1 ||
      (this.impacts.get(row.id)?.revision ?? 0) !== baseRevision
    )
      return false;
    this.impacts.set(row.id, structuredClone(row));
    return true;
  }
  async get(id: string) {
    return structuredClone(this.rows.get(id));
  }
  async forDocument(owner: string, documentId: string) {
    return structuredClone(
      [...this.rows.values()].filter((b) => b.owner === owner && b.documentId === documentId),
    );
  }
  async forReview(koId: string) {
    return structuredClone([...this.rows.values()].filter((b) => b.koId === koId));
  }
  async save(binding: WordSourceBinding, baseRevision: number) {
    if (
      binding.revision !== baseRevision + 1 ||
      (this.rows.get(binding.id)?.revision ?? 0) !== baseRevision
    )
      return false;
    this.rows.set(binding.id, structuredClone(binding));
    return true;
  }
}

export const WORD_QUELLENBINDUNGEN_SCHEMA = `
CREATE TABLE IF NOT EXISTS word_quellenbindungen (
  id text PRIMARY KEY, ko_id text NOT NULL REFERENCES kos(id) ON DELETE CASCADE,
  owner_id text NOT NULL, document_id text NOT NULL, revision integer NOT NULL,
  data jsonb NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_word_quellenbindungen_document ON word_quellenbindungen(owner_id, document_id);
CREATE INDEX IF NOT EXISTS idx_word_quellenbindungen_source ON word_quellenbindungen(ko_id);
CREATE TABLE IF NOT EXISTS word_quellenentscheidungen (
  id text PRIMARY KEY, ko_id text NOT NULL REFERENCES kos(id) ON DELETE CASCADE,
  version integer NOT NULL, revision integer NOT NULL, data jsonb NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_word_quellenentscheidungen_source ON word_quellenentscheidungen(ko_id,version);
`;

export class PgWordSourceRepo implements WordSourceRepo {
  constructor(private readonly pool: Pool) {}
  async decisions(koId: string, toVersion: number) {
    const res = await this.pool.query<{ data: SourceDecision }>(
      "SELECT data FROM word_quellenentscheidungen WHERE ko_id=$1 AND version=$2",
      [koId, toVersion],
    );
    return res.rows.map((row) => row.data);
  }
  async decide(row: SourceDecision, baseRevision: number, sourceRow: number) {
    if (row.revision !== baseRevision + 1) return false;
    const source = `WITH source AS (SELECT id FROM kos WHERE id=$2 AND (data->>'version')::int=$3
      AND COALESCE((data->>'rowVersion')::int,0)=$6 AND data->>'deletedAt' IS NULL FOR SHARE)`;
    const res = await this.pool.query(
      baseRevision === 0
        ? `${source} INSERT INTO word_quellenentscheidungen(id,ko_id,version,revision,data)
      SELECT $1,id,$3,$4,$5::jsonb FROM source ON CONFLICT DO NOTHING`
        : `${source} UPDATE word_quellenentscheidungen e SET revision=$4,data=$5::jsonb FROM source
      WHERE e.id=$1 AND e.ko_id=source.id AND e.version=$3 AND e.revision=$7`,
      [
        row.id,
        row.koId,
        row.toVersion,
        row.revision,
        JSON.stringify(row),
        sourceRow,
        ...(baseRevision === 0 ? [] : [baseRevision]),
      ],
    );
    return res.rowCount === 1;
  }
  async get(id: string) {
    const res = await this.pool.query<{ data: WordSourceBinding }>(
      "SELECT data FROM word_quellenbindungen WHERE id=$1",
      [id],
    );
    return res.rows[0]?.data;
  }
  async forDocument(owner: string, documentId: string) {
    const res = await this.pool.query<{ data: WordSourceBinding }>(
      "SELECT data FROM word_quellenbindungen WHERE owner_id=$1 AND document_id=$2 ORDER BY id",
      [owner, documentId],
    );
    return res.rows.map((row) => row.data);
  }
  async forReview(koId: string) {
    const res = await this.pool.query<{ data: WordSourceBinding }>(
      "SELECT data FROM word_quellenbindungen WHERE ko_id=$1 ORDER BY id",
      [koId],
    );
    return res.rows.map((row) => row.data);
  }
  async save(binding: WordSourceBinding, baseRevision: number, sourceRow: number) {
    if (binding.revision !== baseRevision + 1) return false;
    // The row version protects both the content and its classification. Hold the
    // source lock through the write, including a retry racing with a new release.
    const source = `WITH source AS (
      SELECT id FROM kos WHERE id=$2 AND COALESCE((data->>'rowVersion')::int,0)=$7
        AND data->>'deletedAt' IS NULL FOR SHARE)`;
    const res = await this.pool.query(
      baseRevision === 0
        ? `${source} INSERT INTO word_quellenbindungen(id,ko_id,owner_id,document_id,revision,data)
          SELECT $1,id,$3,$4,$5,$6::jsonb FROM source ON CONFLICT DO NOTHING`
        : `${source} UPDATE word_quellenbindungen w SET revision=$5,data=$6::jsonb
          FROM source WHERE w.id=$1 AND w.ko_id=source.id AND w.owner_id=$3 AND w.document_id=$4 AND w.revision=$8`,
      [
        binding.id,
        binding.koId,
        binding.owner,
        binding.documentId,
        binding.revision,
        JSON.stringify(binding),
        sourceRow,
        ...(baseRevision === 0 ? [] : [baseRevision]),
      ],
    );
    return res.rowCount === 1;
  }
}

type Source = Pick<KnowledgeObject, "statement" | "bodyHtml" | "conditions" | "measures">;
export function whitespace(text: string): string {
  return text.trim().replace(/\s+/gu, " ");
}

function passages(source: Source): string[][] {
  return [
    source.statement,
    source.bodyHtml ? htmlToPlainText(source.bodyHtml) : "",
    ...(source.conditions ?? []),
    ...(source.measures ?? []),
  ].map((text) =>
    text
      .split(/(?<=[.!?])\s+|\n+/u)
      .map(whitespace)
      .filter(Boolean),
  );
}

export function hasOriginalQuote(source: Source, quote: string): boolean {
  const match = whitespace(quote);
  if (!match) return false;
  return passages(source).some((group) => group.join(" ").includes(match));
}

function sameSentence(a: string, b: string): boolean {
  const plain = (s: string) =>
    whitespace(s)
      .normalize("NFC")
      .toLocaleLowerCase()
      .replace(/[.!?]+$/u, "");
  return plain(a) === plain(b);
}

export function reviewOptions(before: Source, current: Source, anchor: string) {
  const oldGroups = passages(before);
  const old = oldGroups.flat();
  const groups = passages(current);
  const sentences = groups.flat();
  const additions = [
    ...new Set(sentences.filter((s) => !old.some((o) => sameSentence(o, s)) && s.length <= 2000)),
  ];
  const entirelyAdditive = old.every((o) => sentences.some((s) => sameSentence(s, o)));
  const added = additions.length === 1 ? additions[0] : undefined;
  // A changed wording alone is never an alert. Only a separate, additional
  // instruction beside the bound passage, or an explicitly added measure,
  // is preselected in the review. Word only sees an explicitly confirmed decision.
  const checkInstruction =
    /^(?:(?:also|then|zusätzlich|anschließend|danach|auch|ook|vervolgens)\s+)*(?:check|verify|test|confirm|record|prüf(?:e|en)?|überprüf(?:e|en)?|teste?n?|kontrollier(?:e|en)|dokumentier(?:e|en)|controleer|test|verifieer|bevestig|registreer)\b/iu;
  const adjacent =
    added &&
    groups.some((group) => {
      const index = group.indexOf(added);
      return index > 0 && sameSentence(group[index - 1] ?? "", anchor);
    });
  const markedMeasure =
    added &&
    old.length > 0 &&
    old.every((s) => sameSentence(s, anchor)) &&
    (current.measures ?? []).some((m) => sameSentence(m, added));
  const suggested =
    added &&
    entirelyAdditive &&
    hasOriginalQuote(current, anchor) &&
    (markedMeasure || (adjacent && checkInstruction.test(added)))
      ? added
      : null;
  return { additions, suggested };
}

export function proposedChange(
  binding: WordSourceBinding,
  current: KnowledgeObject,
  decision: SourceDecision | undefined,
) {
  const newQuote = decision?.quote;
  if (
    !decision ||
    !newQuote ||
    decision.koId !== binding.koId ||
    decision.fromVersion !== binding.sourceVersion ||
    decision.toVersion !== current.version ||
    decision.oldQuote !== binding.quote ||
    !hasOriginalQuote(current, newQuote)
  )
    return;
  const newStep = decision?.mode === "replace" ? newQuote : `${binding.stepText} ${newQuote}`;
  if (newStep === binding.stepText || newStep.length > 4000) return;
  return {
    stepId: binding.stepId,
    koId: current.id,
    sourceTitle: current.title,
    fromVersion: binding.sourceVersion,
    toVersion: current.version,
    oldQuote: binding.quote,
    newQuote,
    oldStep: binding.stepText,
    newStep,
  };
}

import type { FastifyPluginAsync, FastifyReply } from "fastify";
import type { SessionUser } from "../../../auth";
import {
  type KnowledgeObject,
  type KoService,
  haltbarkeitAbgelaufen,
} from "../../../knowledge-object";
import type { Guards } from "../http";
import { darfSehen } from "../sichtbarkeit";
import {
  type SourceDecision,
  type WordLinkInput,
  type WordSourceBinding,
  type WordSourceRepo,
  hasOriginalQuote,
  proposedChange,
  registrationFingerprint,
  reviewOptions,
  sourceDecisionId,
  wordBindingId,
} from "../word-quellenbindungen";

type Input = Record<string, unknown>;
function text(value: unknown, limit: number): value is string {
  return typeof value === "string" && value.trim().length > 0 && value.length <= limit;
}
function id(value: unknown): value is string {
  return typeof value === "string" && /^[\w.:-]{1,128}$/u.test(value);
}
function version(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0;
}
function fail(reply: FastifyReply, status: 400 | 404 | 409) {
  return reply
    .code(status)
    .send({ error: { 400: "INVALID_INPUT", 404: "NOT_FOUND", 409: "VERSION_CONFLICT" }[status] });
}
function permitted(
  user: SessionUser,
  source: KnowledgeObject | undefined,
): source is KnowledgeObject {
  return !!source && !source.deletedAt && !source.schutzdatenQuarantaene && darfSehen(user, source);
}
function receipt(b: WordSourceBinding) {
  return {
    documentId: b.documentId,
    stepId: b.stepId,
    koId: b.koId,
    sourceVersion: b.sourceVersion,
  };
}

export function wordQuellenbindungRoutes(
  ko: Pick<KoService, "get" | "versionsOf" | "gelernteHalbwertszeiten">,
  repo: WordSourceRepo,
  guards: Guards,
  canReview: (user: SessionUser, source: KnowledgeObject) => Promise<boolean>,
): FastifyPluginAsync {
  async function published(user: SessionUser, source: KnowledgeObject | undefined) {
    return (
      permitted(user, source) &&
      source.status === "validiert" &&
      !haltbarkeitAbgelaufen(source, Date.now(), await ko.gelernteHalbwertszeiten())
    );
  }

  async function oldVersions(user: SessionUser, source: KnowledgeObject) {
    const versions = await ko.versionsOf(source.id);
    return new Map(
      versions
        .filter(
          (v) =>
            v.koId === source.id &&
            v.snapshot.id === source.id &&
            v.snapshot.version === v.version &&
            permitted(user, v.snapshot),
        )
        .map((v) => [v.version, v.snapshot]),
    );
  }

  function options(
    binding: WordSourceBinding,
    source: KnowledgeObject,
    history: Map<number, KnowledgeObject>,
  ) {
    if (binding.koId !== source.id || binding.sourceVersion >= source.version) return;
    const before = history.get(binding.sourceVersion);
    if (!before || !hasOriginalQuote(before, binding.quote)) return;
    return reviewOptions(before, source, binding.quote);
  }

  async function decisions(source: KnowledgeObject) {
    return new Map((await repo.decisions(source.id, source.version)).map((d) => [d.id, d]));
  }

  function impactId(binding: WordSourceBinding, source: KnowledgeObject) {
    return sourceDecisionId(source.id, binding.sourceVersion, source.version, binding.quote);
  }
  async function unchanged(user: SessionUser, source: KnowledgeObject) {
    const fresh = await ko.get(source.id);
    return (
      permitted(user, fresh) &&
      fresh.version === source.version &&
      fresh.rowVersion === source.rowVersion &&
      fresh.status === source.status
    );
  }

  return async (app) => {
    app.addHook("onRequest", async (_request, reply) => {
      reply.header("Cache-Control", "private, no-store");
    });
    app.post<{ Body: Input }>("/api/office/word-quellenbindungen", async (request, reply) => {
      const user = await guards.requirePermission("ko.read", request, reply);
      if (!user) return;
      const b = request.body ?? {};
      if (
        !id(b.documentId) ||
        !id(b.stepId) ||
        !id(b.koId) ||
        !version(b.sourceVersion) ||
        !text(b.documentTitle, 255) ||
        !text(b.quote, 4000) ||
        !text(b.stepText, 4000) ||
        (b.reviewTitle !== undefined && !text(b.reviewTitle, 255))
      )
        return fail(reply, 400);
      const input: WordLinkInput = {
        documentId: b.documentId,
        stepId: b.stepId,
        koId: b.koId,
        documentTitle: b.documentTitle,
        quote: b.quote,
        stepText: b.stepText,
        sourceVersion: b.sourceVersion,
        ...(b.reviewTitle ? { reviewTitle: b.reviewTitle } : {}),
      };
      const key = wordBindingId(user.id, input.documentId, input.stepId);
      const fingerprint = registrationFingerprint(input);
      const source = await ko.get(input.koId);
      if (!source || !(await published(user, source))) return fail(reply, 404);
      const existing = await repo.get(key);
      if (existing)
        return existing.initialFingerprint === fingerprint ? receipt(existing) : fail(reply, 409);
      if (source.version !== input.sourceVersion || !hasOriginalQuote(source, input.quote))
        return fail(reply, 409);
      const binding: WordSourceBinding = {
        ...input,
        owner: user.id,
        id: key,
        revision: 1,
        initialFingerprint: fingerprint,
      };
      if (!(await unchanged(user, source))) return fail(reply, 409);
      if (await repo.save(binding, 0, source.rowVersion ?? 0)) return receipt(binding);
      const concurrent = await repo.get(key);
      return concurrent?.initialFingerprint === fingerprint
        ? receipt(concurrent)
        : fail(reply, 409);
    });

    app.get<{ Params: { documentId: string } }>(
      "/api/office/word-quellenbindungen/:documentId",
      async (request, reply) => {
        const user = await guards.requirePermission("ko.read", request, reply);
        if (!user) return;
        const { documentId } = request.params;
        if (!id(documentId)) return fail(reply, 400);
        const rows = await repo.forDocument(user.id, documentId);
        const changes = [];
        for (const koId of new Set(rows.map((b) => b.koId))) {
          const source = await ko.get(koId);
          if (!source || !(await published(user, source))) continue;
          const older = rows.filter((b) => b.koId === koId && b.sourceVersion < source.version);
          if (!older.length) continue;
          const history = await oldVersions(user, source);
          const choices = await decisions(source);
          const found = older.flatMap((b) => {
            const past = history.get(b.sourceVersion);
            const change =
              past &&
              hasOriginalQuote(past, b.quote) &&
              proposedChange(b, source, choices.get(impactId(b, source)));
            return change ? [change] : [];
          });
          if (await unchanged(user, source)) changes.push(...found);
        }
        return { changes };
      },
    );

    app.post<{ Params: { documentId: string; stepId: string }; Body: Input }>(
      "/api/office/word-quellenbindungen/:documentId/:stepId/uebernehmen",
      async (request, reply) => {
        const user = await guards.requirePermission("ko.read", request, reply);
        if (!user) return;
        const { documentId, stepId } = request.params;
        const body = request.body ?? {};
        if (
          !id(documentId) ||
          !id(stepId) ||
          !version(body.fromVersion) ||
          !version(body.toVersion) ||
          !text(body.oldStep, 4000) ||
          !text(body.newStep, 4000)
        )
          return fail(reply, 400);
        const idempotent = (row: WordSourceBinding) =>
          row.lastApplied !== undefined &&
          row.lastApplied.fromVersion === body.fromVersion &&
          row.lastApplied.toVersion === body.toVersion &&
          row.lastApplied.oldStep === body.oldStep &&
          row.lastApplied.newStep === body.newStep;
        const binding = await repo.get(wordBindingId(user.id, documentId, stepId));
        if (!binding) return fail(reply, 404);
        const source = await ko.get(binding.koId);
        if (!source || !(await published(user, source))) return fail(reply, 404);
        if (idempotent(binding)) return receipt(binding);
        if (
          source.version !== body.toVersion ||
          binding.sourceVersion !== body.fromVersion ||
          binding.stepText !== body.oldStep
        )
          return fail(reply, 409);
        const past = (await oldVersions(user, source)).get(binding.sourceVersion);
        const choice = (await decisions(source)).get(impactId(binding, source));
        const change =
          past && hasOriginalQuote(past, binding.quote) && proposedChange(binding, source, choice);
        if (!change || change.newStep !== body.newStep || !(await unchanged(user, source)))
          return fail(reply, 409);
        const next = {
          ...binding,
          revision: binding.revision + 1,
          sourceVersion: change.toVersion,
          quote: change.newQuote,
          stepText: change.newStep,
          lastApplied: {
            fromVersion: change.fromVersion,
            toVersion: change.toVersion,
            oldStep: change.oldStep,
            newStep: change.newStep,
          },
        };
        if (await repo.save(next, binding.revision, source.rowVersion ?? 0)) return receipt(next);
        const concurrent = await repo.get(binding.id);
        return concurrent && idempotent(concurrent) ? receipt(concurrent) : fail(reply, 409);
      },
    );

    app.get<{ Params: { id: string } }>("/api/kos/:id/word-checklisten", async (request, reply) => {
      const user = await guards.requirePermission("ko.validate", request, reply);
      if (!user) return;
      const source = await ko.get(request.params.id);
      if (!permitted(user, source)) return fail(reply, 404);
      const empty = { sourceVersion: source.version, checklists: [] };
      if (!(await canReview(user, source))) return empty;
      const rows = await repo.forReview(source.id);
      if (!rows.length) return empty;
      const history = await oldVersions(user, source);
      const choices = await decisions(source);
      type Usage = {
        id: string;
        titles: string[];
        privateUse: boolean;
        fromVersion: number;
        revision: number;
        oldQuote: string;
        candidates: string[];
        selected: string | null;
        suggested: string | null;
        mode: "add" | "replace";
        confirmed: boolean;
      };
      const uses = new Map<string, Usage>();
      for (const binding of rows) {
        const key = impactId(binding, source);
        const title = binding.owner === user.id ? binding.documentTitle : binding.reviewTitle;
        const existing = uses.get(key);
        if (existing) {
          if (!title) existing.privateUse = true;
          else if (!existing.titles.includes(title)) existing.titles.push(title);
          continue;
        }
        const result = options(binding, source, history);
        if (!result?.additions.length) continue;
        const choice = choices.get(key);
        // Only a source-passage key is returned. A source reviewer cannot derive
        // a document/step identifier or personal checklist text from this key.
        uses.set(key, {
          id: key,
          titles: title ? [title] : [],
          privateUse: !title,
          fromVersion: binding.sourceVersion,
          revision: choice?.revision ?? 0,
          oldQuote: binding.quote,
          candidates: result.additions,
          selected: choice?.quote ?? null,
          suggested: result.suggested,
          mode: choice?.mode ?? "add",
          confirmed: !!choice,
        });
      }
      if (!(await unchanged(user, source)) || !(await canReview(user, source))) return empty;
      return { sourceVersion: source.version, checklists: [...uses.values()] };
    });

    app.post<{ Params: { id: string }; Body: Input }>(
      "/api/kos/:id/word-checklisten",
      async (request, reply) => {
        const user = await guards.requirePermission("ko.validate", request, reply);
        if (!user) return;
        const b = request.body ?? {};
        if (
          !id(b.impactId) ||
          !version(b.sourceVersion) ||
          !(b.revision === 0 || version(b.revision)) ||
          (b.mode !== "add" && b.mode !== "replace") ||
          (b.quote !== null && !text(b.quote, 2000))
        )
          return fail(reply, 400);
        const source = await ko.get(request.params.id);
        if (!permitted(user, source)) return fail(reply, 404);
        if (!(await canReview(user, source))) return fail(reply, 404);
        if (source.version !== b.sourceVersion || source.status !== "offen")
          return fail(reply, 409);
        const binding = (await repo.forReview(source.id)).find(
          (row) => impactId(row, source) === b.impactId,
        );
        if (!binding) return fail(reply, 404);
        const result = options(binding, source, await oldVersions(user, source));
        if (
          !result ||
          (b.quote !== null && !result.additions.includes(b.quote)) ||
          !(await unchanged(user, source)) ||
          !(await canReview(user, source))
        )
          return fail(reply, 409);
        const next: SourceDecision = {
          id: b.impactId,
          koId: source.id,
          fromVersion: binding.sourceVersion,
          toVersion: source.version,
          oldQuote: binding.quote,
          quote: b.quote,
          mode: b.mode,
          by: user.id,
          revision: b.revision + 1,
        };
        if (!(await repo.decide(next, b.revision, source.rowVersion ?? 0))) return fail(reply, 409);
        return { revision: next.revision };
      },
    );
  };
}

import { afterEach, describe, expect, it } from "vitest";
import { buildApp, buildServices, inMemoryRepos } from "../../services/app/src/build-app";
import {
  type JournalEntry,
  journaledRepos,
  replayJournal,
} from "../../services/app/src/dev-persist";
import {
  type WordLinkInput,
  reviewOptions,
  sourceDecisionId,
  wordBindingId,
} from "../../services/app/src/word-quellenbindungen";

const apps: ReturnType<typeof buildApp>[] = [];
afterEach(async () => {
  for (const app of apps.splice(0)) await app.close();
});
const old = "Verify that a guest device cannot reach the staff network.";
const paraphrase = "Check that devices on guest Wi-Fi cannot access the internal staff network.";
const extra = "Verify the separation a second time after reconnecting the guest device.";
const localStep = "Private checklist for the Cedar Quay visit.";
const url = "/api/office/word-quellenbindungen";

async function setup() {
  const services = buildServices();
  const app = buildApp(services);
  apps.push(app);
  const post = (path: string, headers: Record<string, string>, payload: Record<string, unknown>) =>
    app.inject({ method: "POST", url: path, headers, payload });
  const get = (path: string, headers: Record<string, string>) =>
    app.inject({ method: "GET", url: path, headers });
  const password = "test-passphrase";
  async function login(email: string) {
    const r = await post("/api/auth/login", {}, { email, password });
    expect(r.statusCode).toBe(200);
    return { authorization: `Bearer ${r.json().token}` };
  }
  expect(
    (
      await post(
        "/api/auth/register",
        {},
        { name: "Reviewer", email: "review@check.test", password },
      )
    ).statusCode,
  ).toBe(201);
  const reviewer = await login("review@check.test");
  async function account(name: string, role: string) {
    const email = `${name}@check.test`;
    const r = await post("/api/users", reviewer, { name, email, password, role });
    expect(r.statusCode).toBe(201);
    return { headers: await login(email), id: r.json().id as string };
  }
  const owner = await account("writer", "experte");
  const second = await account("other", "viewer");
  const article = await post("/api/kos", reviewer, {
    title: "Guest Wi-Fi acceptance",
    statement: old,
    type: "best_practice",
    category: "Access",
    confidentiality: "intern",
  });
  expect(article.statusCode).toBe(201);
  const koId = article.json().id as string;
  const sourceUrl = `/api/kos/${koId}`;
  const reviewUrl = `${sourceUrl}/word-checklisten`;
  const put = (payload: Record<string, unknown>) =>
    app.inject({ method: "PUT", url: sourceUrl, headers: reviewer, payload });
  async function release(v: number) {
    const result = await put({ action: "admin-validate", expectedVersion: v });
    expect(result.statusCode, result.body).toBe(200);
  }
  async function revise(v: number, statement: string) {
    const result = await put({ action: "revise", expectedVersion: v, changes: { statement } });
    expect(result.statusCode, result.body).toBe(200);
  }
  await release(1);
  const input = {
    koId,
    sourceVersion: 1,
    stepId: "step-7",
    documentId: "doc-7",
    documentTitle: "Private personal document.docx",
    quote: old,
    stepText: localStep,
  };
  const changes = () => get(`${url}/${input.documentId}`, owner.headers);
  const accept = (data: Record<string, unknown>) =>
    post(`${url}/${input.documentId}/${input.stepId}/uebernehmen`, owner.headers, data);
  async function select(quote: string, mode = "add") {
    const review = (await get(reviewUrl, reviewer)).json();
    const row = review.checklists[0];
    const response = await post(reviewUrl, reviewer, {
      impactId: row.id,
      sourceVersion: review.sourceVersion,
      revision: row.revision,
      quote,
      mode,
    });
    expect(response.statusCode, response.body).toBe(200);
    return row;
  }
  return {
    services,
    post,
    get,
    owner,
    second,
    reviewer,
    input,
    reviewUrl,
    sourceUrl,
    release,
    revise,
    changes,
    accept,
    select,
  };
}

describe("source-bound Word checklist", () => {
  it("two accounts, private and shared checklists, draft/release boundary and idempotent application", async () => {
    const w = await setup();
    for (const input of [
      w.input,
      { ...w.input, reviewTitle: "Gast-WLAN-Checkliste", documentId: "doc-shared" },
    ]) {
      const first = await w.post(url, w.owner.headers, input);
      expect(first.statusCode, first.body).toBe(200);
      expect((await w.post(url, w.owner.headers, input)).json()).toEqual(first.json());
    }
    const guessed = { ...w.input, documentId: "different", quote: "unpublished detail" };
    expect((await w.post(url, w.owner.headers, guessed)).statusCode).toBe(409);
    expect(
      (await w.post(url, w.owner.headers, { ...w.input, stepText: "Changed use" })).statusCode,
    ).toBe(409);
    await w.revise(1, `${old} ${extra}`);
    const reading = await w.get(w.reviewUrl, w.reviewer);
    expect(reading.statusCode, reading.body).toBe(200);
    expect(reading.json().checklists).toEqual([
      expect.objectContaining({
        titles: ["Gast-WLAN-Checkliste"],
        privateUse: true,
        oldQuote: old,
        suggested: extra,
        selected: null,
        confirmed: false,
      }),
    ]);
    for (const secret of [
      w.input.documentTitle,
      w.input.documentId,
      w.input.stepId,
      w.input.stepText,
      w.owner.id,
    ])
      expect(reading.body).not.toContain(secret);
    expect((await w.get(w.reviewUrl, w.second.headers)).statusCode).toBe(403);
    await w.select(extra);
    expect((await w.changes()).json()).toEqual({ changes: [] });
    await w.release(2);
    const change = (await w.changes()).json().changes[0];
    expect(change).toMatchObject({
      stepId: w.input.stepId,
      koId: w.input.koId,
      fromVersion: 1,
      toVersion: 2,
      oldQuote: old,
      newQuote: extra,
      oldStep: localStep,
      newStep: `${localStep} ${extra}`,
    });
    expect((await w.get(`${url}/doc-7`, w.second.headers)).json()).toEqual({ changes: [] });
    expect((await w.accept({ ...change, newStep: "Unproven" })).statusCode).toBe(409);
    const both = await Promise.all([w.accept(change), w.accept(change)]);
    expect(both.map((r) => r.statusCode)).toEqual([200, 200]);
    expect(both[0]?.json().sourceVersion).toBe(2);
    expect((await w.changes()).json()).toEqual({ changes: [] });
    expect((await w.post(url, w.owner.headers, w.input)).json().sourceVersion).toBe(2);
  });
  it("silent rephrasing in v2, explicit evidence in v3, revocation and stale acceptance", async () => {
    const w = await setup();
    expect((await w.post(url, w.owner.headers, w.input)).statusCode).toBe(200);
    await w.revise(1, paraphrase);
    await w.release(2);
    expect((await w.changes()).json()).toEqual({ changes: [] });
    await w.revise(2, `${paraphrase} ${extra}`);
    const choice = await w.select(extra);
    expect(choice.fromVersion).toBe(1);
    expect(choice.candidates).toContain(extra);
    await w.release(3);
    const change = (await w.changes()).json().changes[0];
    expect(change).toMatchObject({ fromVersion: 1, toVersion: 3, oldQuote: old, newQuote: extra });
    await w.revise(3, "Verify a different requirement.");
    expect((await w.accept(change)).statusCode).toBe(404);
    await w.release(4);
    expect((await w.accept(change)).statusCode).toBe(409);
    await w.services.ko.setQuellrechte(
      w.input.koId,
      { stufe: "intern", leser: [], version: 4 },
      "import",
    );
    expect((await w.changes()).json()).toEqual({ changes: [] });
    expect((await w.accept(change)).statusCode).toBe(404);
    expect((await w.get(w.reviewUrl, w.reviewer)).statusCode).toBe(404);
  });
  it("release without a reviewer decision cannot introduce a second phrasing as a new requirement", async () => {
    const w = await setup();
    await w.post(url, w.owner.headers, w.input);
    await w.revise(1, `${old} ${paraphrase}`);
    await w.release(2);
    expect((await w.changes()).json()).toEqual({ changes: [] });
  });
  it("never preselects a second instruction added to an unrelated step in a multi-step source", () => {
    const serial = "Document the serial number.";
    const other = "Confirm the serial number against the purchase receipt.";
    const before = { statement: `${old} ${serial}`, conditions: [], measures: [] };
    const after = { ...before, statement: `${before.statement} ${other}`, measures: [other] };
    expect(reviewOptions(before, after, old).suggested).toBeNull();
    expect(reviewOptions(before, after, serial).suggested).toBe(other);
  });
  it("retains the document binding, decision and accepted version after a journal restart", async () => {
    const journal: JournalEntry[] = [];
    const repos = journaledRepos(inMemoryRepos(), (entry) => journal.push(entry));
    const input: WordLinkInput = {
      documentId: "doc",
      documentTitle: "Only mine",
      stepId: "step",
      stepText: old,
      koId: "ko",
      sourceVersion: 1,
      quote: old,
    };
    const binding = {
      ...input,
      owner: "owner",
      id: wordBindingId("owner", "doc", "step"),
      initialFingerprint: "binding-fingerprint",
      revision: 1,
    };
    const decision = {
      id: sourceDecisionId("ko", 1, 2, old),
      koId: "ko",
      fromVersion: 1,
      toVersion: 2,
      oldQuote: old,
      quote: extra,
      mode: "add" as const,
      revision: 1,
      by: "reviewer",
    };
    expect(await repos.wordSources.save(binding, 0, 1)).toBe(true);
    expect(await repos.wordSources.decide(decision, 0, 2)).toBe(true);
    const current = {
      ...binding,
      revision: 2,
      sourceVersion: 2,
      quote: extra,
      stepText: `${old} ${extra}`,
    };
    expect(await repos.wordSources.save(current, 1, 3)).toBe(true);
    const restored = inMemoryRepos();
    await replayJournal(
      restored,
      journal.map((entry, i) => ({ lineNumber: i + 1, entry })),
    );
    expect(await restored.wordSources.forDocument("owner", "doc")).toEqual([current]);
    expect(await restored.wordSources.forDocument("other", "doc")).toEqual([]);
    expect(await restored.wordSources.decisions("ko", 2)).toEqual([decision]);
  });
});

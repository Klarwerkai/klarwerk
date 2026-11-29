import JSZip from "jszip";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { buildApp, buildServices } from "../../services/app/src/build-app";
import { createWordSelectionDraft } from "../../services/app/src/word-selection-draft";
import type { Draft } from "../../services/capture";
import { docxTestBuffer } from "../fixtures/docx-test-buffer";

const quote = "Guest Wi-Fi must not provide access to the internal staff network.";
const mime = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
const source = {
  name: "Guest Wi-Fi.docx",
  title: "Guest Wi-Fi",
  category: "Technical",
  confidentiality: "intern",
  selection: { quote, statement: quote, bodyHtml: `<p>${quote}</p>` },
};
const services = buildServices();
const app = buildApp(services);
let headers: Record<string, string>;
let other: Record<string, string>;
let data: string;
async function create(operationId: string, change: Record<string, unknown> = {}) {
  return app.inject({
    method: "POST",
    url: "/api/drafts/from-docx",
    headers,
    payload: { ...source, operationId, data, ...change },
  });
}
beforeAll(async () => {
  const archive = await JSZip.loadAsync(docxTestBuffer());
  const xml = await archive.file("word/document.xml")?.async("string");
  archive.file(
    "word/document.xml",
    xml?.replace("Ventil bei Überdruck schließen.", `Introduction. ${quote} Additional context.`) ??
      "",
  );
  data = await archive.generateAsync({ type: "base64" });
  const setup = await app.inject({
    method: "POST",
    url: "/api/auth/setup",
    payload: { name: "Autor", email: "autor@auswahl.test", password: "probeauswahl123" },
  });
  expect(setup.statusCode).toBe(201);
  headers = { cookie: String(setup.headers["set-cookie"]).split(";")[0] ?? "" };
  const account = { name: "Fachbereich", email: "team@auswahl.test", password: "probeauswahl123" };
  await app.inject({
    method: "POST",
    url: "/api/users",
    headers,
    payload: { ...account, role: "experte" },
  });
  const login = await app.inject({ method: "POST", url: "/api/auth/login", payload: account });
  expect(login.statusCode).toBe(200);
  other = { authorization: `Bearer ${login.json().token}` };
});
afterAll(async () => {
  await app.close();
});

describe("Word-Markierung als Originalbeleg", () => {
  it("speichert Original und markierten Satz gemeinsam, wiederholt eindeutig und bindet beide beim Einreichen", async () => {
    const first = await create("guest-wifi");
    expect(first.statusCode, first.body).toBe(201);
    const draft = first.json<Draft & { selectionEvidence: boolean }>();
    expect(draft.selectionEvidence).toBe(true);
    const ref = draft.payload.anchorDocuments?.[0];
    expect(ref).toBeDefined();
    if (!ref) throw new Error("Original fehlt");
    const { key, ...anchor } = ref;
    expect(anchor).toMatchObject({ name: source.name, mime });
    expect(draft.payload).toMatchObject({
      title: source.title,
      statement: quote,
      bodyHtml: source.selection.bodyHtml,
      category: source.category,
      pendingSources: [
        {
          anchorKey: key,
          objectId: anchor.objectId,
          excerpt: quote,
          sourceProvider: "word_selection",
        },
      ],
    });
    const raw = await app.inject({ url: `/api/objects/${anchor.objectId}/raw`, headers });
    expect(raw.rawPayload.equals(Buffer.from(data, "base64"))).toBe(true);
    const fremd = await app.inject({ url: `/api/objects/${anchor.objectId}/raw`, headers: other });
    expect(fremd.statusCode).toBe(404);
    const replay = await create("guest-wifi");
    expect(replay.statusCode, replay.body).toBe(200);
    expect(replay.json()).toMatchObject({
      id: draft.id,
      selectionEvidence: true,
      payload: { anchorDocuments: [ref] },
    });
    expect(
      (await services.objects.list()).filter((r) => r.lifecycle?.draftId === draft.id),
    ).toHaveLength(1);
    expect((await create("guest-wifi", { title: "Changed" })).statusCode).toBe(409);
    const submit = {
      draftId: draft.id,
      draftPayload: { ...draft.payload, type: "best_practice" },
      expectedUpdatedAt: draft.updatedAt,
      documents: [{ anchor, points: [{ label: source.name, excerpt: quote }] }],
      operationId: "guest-wifi-submit",
    };
    const result = await app.inject({
      method: "POST",
      url: "/api/kos/from-document",
      headers,
      payload: submit,
    });
    expect(result.statusCode, result.body).toBe(201);
    expect(result.json()).toMatchObject({
      title: source.title,
      statement: quote,
      attachments: [{ name: source.name, objectId: anchor.objectId }],
      sources: [{ label: source.name, excerpt: quote }],
    });
    const bytesAfter = await app.inject({ url: `/api/objects/${anchor.objectId}/raw`, headers });
    expect(bytesAfter.rawPayload.equals(Buffer.from(data, "base64"))).toBe(true);
  });
  it("bindet den Beleg an seinen Entwurf und bewahrt ihn beim Bearbeiten und Einreichen", async () => {
    const created = await create("originalgebunden");
    const draft = created.json<Draft>();
    const actual = draft.payload.anchorDocuments?.[0];
    if (!actual) throw new Error("Original fehlt");
    const { key, ...anchor } = actual;
    const edited = await services.capture.continueDraft(
      draft.id,
      {
        title: "Anderer Titel",
        pendingSources: [],
        anchorDocuments: [],
      },
      draft.originalAuthor,
    );
    expect(edited.payload.anchorDocuments).toEqual(draft.payload.anchorDocuments);
    expect(edited.payload.pendingSources).toEqual(draft.payload.pendingSources);
    expect(
      (
        await app.inject({
          method: "POST",
          url: `/api/drafts/${draft.id}/promote`,
          headers,
          payload: {},
        })
      ).statusCode,
    ).toBe(409);
    const points = [{ label: source.name, excerpt: quote }];
    const withoutDraft = await app.inject({
      method: "POST",
      url: "/api/kos/from-document",
      headers,
      payload: {
        create: { ...edited.payload, type: "best_practice" },
        operationId: "andere-anlage",
        documents: [{ anchor, points }],
      },
    });
    expect(withoutDraft.statusCode).toBe(400);
    const mismatch = await app.inject({
      method: "POST",
      url: "/api/kos/from-document",
      headers,
      payload: {
        draftId: draft.id,
        draftPayload: { ...edited.payload, type: "best_practice" },
        expectedUpdatedAt: edited.updatedAt,
        operationId: "anderes-zitat",
        documents: [{ anchor, points: [{ label: source.name, excerpt: "Geänderter Beleg" }] }],
      },
    });
    expect(mismatch.statusCode).toBe(400);
    expect((await services.capture.getDraft(draft.id))?.payload.pendingSources).toEqual(
      draft.payload.pendingSources,
    );
  });

  it("erhält bei mehrteiligen Markierungen Leerzeichen, Absatzgrenzen und Unicode bis ins Wissensobjekt", async () => {
    const selected = `${"a".repeat(499)} \n😀 Weiter.`;
    const archive = await JSZip.loadAsync(docxTestBuffer());
    const xml = await archive.file("word/document.xml")?.async("string");
    archive.file(
      "word/document.xml",
      xml?.replace("Ventil bei Überdruck schließen.", selected.replace(/\s+/gu, " ")) ?? "",
    );
    const binary = await archive.generateAsync({ type: "base64" });
    const response = await create("mehrteilig", {
      data: binary,
      selection: { quote: selected, statement: "Weiter.", bodyHtml: "<p>Weiter.</p>" },
    });
    expect(response.statusCode, response.body).toBe(201);
    const draft = response.json<Draft>();
    const original = draft.payload.anchorDocuments?.[0];
    if (!original) throw new Error("Original fehlt");
    const { key, ...anchor } = original;
    const points = (draft.payload.pendingSources ?? []).map(({ label, excerpt }) => ({
      label,
      excerpt,
    }));
    expect(points).toHaveLength(2);
    expect(points.map((p) => p.excerpt).join("")).toBe(selected);
    const submit = {
      draftId: draft.id,
      expectedUpdatedAt: draft.updatedAt,
      draftPayload: { ...draft.payload, type: "best_practice" },
      documents: [{ anchor, points }],
      operationId: "mehrteilig-submit",
    };
    const result = await app.inject({
      method: "POST",
      url: "/api/kos/from-document",
      headers,
      payload: submit,
    });
    expect(result.statusCode, result.body).toBe(201);
    expect(result.json().sources).toEqual([
      expect.objectContaining({ excerpt: selected, objectId: anchor.objectId }),
    ]);
    const evidence = await app.inject({ url: `/api/kos/${result.json().id}/evidence`, headers });
    expect(evidence.json().filter((row: { kind: string }) => row.kind === "source")).toEqual([
      expect.objectContaining({
        excerpt: selected,
        sourceId: result.json().sources[0].id,
        attachmentId: result.json().attachments[0].id,
      }),
    ]);
  });

  it("übernimmt zusätzlich erlaubte ankerlose Quellen beim Blatt-Einreichen genau einmal", async () => {
    const response = await create("studio-zusatz");
    const draft = response.json<Draft>();
    const original = draft.payload.anchorDocuments?.[0];
    if (!original) throw new Error("Original fehlt");
    const { key, ...anchor } = original;
    const added = {
      label: "Fachquelle",
      url: "https://example.org/company",
      excerpt: "Zusatz aus dem Studio.",
    };
    const saved = await services.capture.continueDraft(
      draft.id,
      { type: "best_practice", pendingSources: [...(draft.payload.pendingSources ?? []), added] },
      draft.originalAuthor,
    );
    const submit = async (stand: string) =>
      app.inject({
        method: "POST",
        url: "/api/kos/from-document",
        headers,
        payload: {
          includeUnanchoredDraftSources: true,
          draftId: draft.id,
          draftPayload: saved.payload,
          expectedUpdatedAt: stand,
          operationId: "studio-zusatz-submit",
          documents: [{ anchor, points: [{ label: source.name, excerpt: quote }] }],
        },
      });
    const denied = await submit(saved.updatedAt);
    expect(denied.statusCode, denied.body).toBe(403);
    const policy = await app.inject({
      method: "PUT",
      url: "/api/external/policy",
      headers,
      payload: { stage: "open" },
    });
    expect(policy.statusCode, policy.body).toBe(200);
    const current = await services.capture.getDraft(draft.id);
    const result = await submit(current?.updatedAt ?? "");
    expect(result.statusCode, result.body).toBe(201);
    const sources = result.json().sources;
    expect(sources).toHaveLength(2);
    expect(sources).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ ...added }),
        expect.objectContaining({ label: source.name, excerpt: quote, objectId: anchor.objectId }),
      ]),
    );
  });

  it("lehnt abweichenden Wortlaut, fehlende Vorgangskennung und überlange Auszüge vor der Ablage ab", async () => {
    const before = await services.objects.list();
    const switched = await create("konto", { expectedOwner: "anderes-Konto" });
    expect(switched.statusCode).toBe(409);
    expect(switched.json().error).toBe("DRAFT_OWNER_MISMATCH");
    const mismatch = await create("wrong-quote", {
      selection: { ...source.selection, quote: quote.replace("not ", "") },
    });
    expect(mismatch.statusCode).toBe(422);
    expect(mismatch.json().error).toBe("SELECTION_NOT_IN_ORIGINAL");
    expect((await create("")).statusCode).toBe(400);
    expect(
      (await create("long", { selection: { ...source.selection, quote: "x".repeat(12501) } }))
        .statusCode,
    ).toBe(413);
    expect(await services.objects.list()).toEqual(before);
  });
  it("bindet gleichzeitige Wiederholungen und trennt identische Vorgänge zweier Autoren", async () => {
    const bytes = Buffer.from(data, "base64");
    const operationId = "parallel";
    const run = (actor: string) =>
      createWordSelectionDraft(
        services.capture,
        services.objects,
        actor,
        { ...source, data, operationId },
        bytes,
        quote,
        20_000_000,
      );
    const [a, b, c] = await Promise.all([run("A"), run("A"), run("B")]);
    expect([a.angelegt, b.angelegt].sort()).toEqual([false, true]);
    expect(a.draft.id).toBe(b.draft.id);
    expect(c.draft.id).not.toBe(a.draft.id);
    expect(a.draft.payload.anchorDocuments).toEqual(b.draft.payload.anchorDocuments);
    expect(a.draft.payload.anchorDocuments).not.toEqual(c.draft.payload.anchorDocuments);
    const refs = (await services.objects.list()).filter(
      (r) => r.lifecycle?.owner === "A" || r.lifecycle?.owner === "B",
    );
    expect(refs).toHaveLength(2);
    const cross = await services.capture.verifyDraftAnchors({
      ...a.draft,
      payload: c.draft.payload,
    });
    expect(cross.missing).toEqual([c.draft.payload.anchorDocuments?.[0]?.objectId]);
  });
});

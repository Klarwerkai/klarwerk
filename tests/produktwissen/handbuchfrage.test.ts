import { expect, it, vi } from "vitest";
import { assembleServices, buildApp, inMemoryRepos } from "../../services/app/src/build-app";
import { artikelId } from "../../services/app/src/produktwissen";
import { findeHandbuchstelle } from "../../services/app/src/produktwissen-fragen";
import { arbeitswegBeobachtung } from "../../services/app/src/vormachen-arbeitswege";
import { fixture, sha } from "./fixture";

vi.mock("../../services/app/src/produktwissen-freigabe", async () => ({
  ATLAS_PAKET_SHA256: (await import("./fixture")).sha,
}));

it("prefers a passage that answers the question in its article context over an incidental list of keywords", async () => {
  const { ko } = assembleServices(inMemoryRepos());
  const source = { author: "fixture", type: "technik", category: "Lab" } as const;
  const instructions = await ko.create({
    ...source,
    title: "Calibrate the active sensor and verify calibration",
    statement: "Use the instructions for the installed instrument.",
    bodyHtml: "<p>Cobalt calibration begins with a dark reference reading.</p>",
  });
  const inventory = await ko.create({
    ...source,
    title: "Inventory records",
    statement: "Calibration of the active cobalt sensor is recorded here.",
    bodyHtml: "<p>Calibrate and verify signatures on the inventory form.</p>",
  });
  const question = "How do I calibrate the active cobalt sensor and verify calibration?";
  for (const articles of [
    [inventory, instructions],
    [instructions, inventory],
  ]) {
    expect(findeHandbuchstelle(articles, question)).toMatchObject({
      id: instructions.id,
      zitat: "Cobalt calibration begins with a dark reference reading.",
    });
    expect(findeHandbuchstelle(articles, `${question} Is cryogenic cooling required?`)).toBeNull();
  }
});

it("answers a private reader with a versioned verbatim passage, without generating a model answer, recording a question or leaking after revocation", async () => {
  vi.stubEnv("KLARWERK_PRODUKTWISSEN_OWNER_EMAIL", "owner@atlas-fixture.example");
  vi.stubEnv("KLARWERK_PRODUKTWISSEN_OWNER_ID", undefined);
  const services = assembleServices(inMemoryRepos());
  const app = buildApp(services);
  const personal = {
    scope: "product-handbook",
    mode: "retrieval-only",
    locale: "en",
    question: "What is the Orchid orbit calibration?",
  };
  const normal = vi.spyOn(services.ask, "ask");
  const outbound = vi
    .spyOn(globalThis, "fetch")
    .mockRejectedValue(new Error("Unexpected network call"));
  try {
    async function account(email: string, name: string) {
      const password = "Local-fixture-approval-2026";
      const registration = await services.auth.register({ email, name, password });
      if (!registration.approved) await services.auth.approveUser(registration.id, "test");
      const login = await app.inject({
        method: "POST",
        url: "/api/auth/login",
        payload: { email, password },
      });
      expect(login.statusCode).toBe(200);
      return { id: registration.id, headers: { authorization: `Bearer ${login.json().token}` } };
    }
    const owner = await account("owner@atlas-fixture.example", "Fixture Author");
    const reader = await account("reader@fixture.test", "Reader");
    for (const [method, suffix, payload] of [
      ["PUT", "/paket", { datei: fixture }],
      ["POST", "/laden", { offset: 0, sha }],
    ] as const) {
      const res = await app.inject({
        method,
        url: `/api/admin/produktwissen${suffix}`,
        headers: owner.headers,
        payload,
      });
      expect(res.statusCode).toBe(200);
    }
    const ask = (headers: typeof owner.headers, payload: object = personal) =>
      app.inject({ method: "POST", url: "/api/ask", headers, payload });
    const access = (revision: number, konten: string[]) =>
      app.inject({
        method: "PUT",
        url: "/api/admin/produktwissen/leser",
        payload: { revision, konten },
        headers: owner.headers,
      });
    const links = (headers: typeof owner.headers, topic: string) =>
      ask(headers, { scope: "article-links", mode: "retrieval-only", topic });
    expect((await links(reader.headers, "Orchid")).json()).toEqual({ articles: [] });
    expect((await ask(reader.headers)).json()).toEqual({ passage: null });
    expect((await access(1, [reader.id])).statusCode).toBe(200);
    const listing = await links(reader.headers, "Orchid");
    expect(listing.statusCode).toBe(200);
    expect(listing.headers["cache-control"]).toContain("no-store");
    expect(listing.json().articles).toEqual([
      {
        id: artikelId("fixture.pump"),
        title: "Orchid fixture",
        version: 1,
        author: owner.id,
      },
    ]);
    expect((await links(owner.headers, "")).json().articles).toHaveLength(2);
    expect(
      (
        await ask(reader.headers, {
          scope: "article-links",
          mode: "retrieval-only",
          topic: "Orchid",
          selection: "document",
        })
      ).statusCode,
    ).toBe(400);
    const res = await ask(reader.headers);
    expect(res.statusCode).toBe(200);
    expect(res.headers["cache-control"]).toContain("no-store");
    expect(res.json().passage).toMatchObject({
      id: artikelId("fixture.pump"),
      titel: "Orchid fixture",
      version: 1,
      zitat: "Orbit calibration is purple.",
      autor: "Fixture Author",
    });
    expect(
      (
        await ask(reader.headers, {
          ...personal,
          question: "Which Orchid telescope orbits Neptune?",
        })
      ).json(),
    ).toEqual({ passage: null });
    expect((await ask(reader.headers, { ...personal, mode: undefined })).statusCode).toBe(400);
    expect((await ask(reader.headers, { ...personal, zweitmeinung: true })).statusCode).toBe(400);
    expect(
      arbeitswegBeobachtung({
        methode: "POST",
        route: "/api/ask",
        kopf: { "x-klarwerk-host": "klarwerk_web" },
        rumpf: personal,
        parameter: {},
        antwort: res.body,
      }),
    ).toBeNull();
    expect((await access(2, [])).statusCode).toBe(200);
    expect((await links(reader.headers, "Orchid")).json()).toEqual({ articles: [] });
    expect((await ask(reader.headers)).json()).toEqual({ passage: null });
    expect(normal).not.toHaveBeenCalled();
    expect(outbound).not.toHaveBeenCalled();
  } finally {
    vi.unstubAllEnvs();
    normal.mockRestore();
    outbound.mockRestore();
    await app.close();
  }
}, 30000);

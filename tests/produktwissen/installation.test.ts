import { createHash } from "node:crypto";
import { expect, it, vi } from "vitest";
import { assembleServices, buildApp, inMemoryRepos } from "../../services/app/src/build-app";
import { artikelId, leseFreigegebenesPaket } from "../../services/app/src/produktwissen";
import { verifizierungFuer } from "../../services/app/src/verifizierungsmarke";
import { BESTANDSRESET_LOESCHGRAPH } from "../../services/db-tx/src/bestandsreset";
import { PRODUKTWISSEN_SPACE } from "../../services/knowledge-object/src/produktwissen-space";

import { fixture, sha } from "./fixture";
vi.mock("../../services/app/src/produktwissen-freigabe", async () => ({
  ATLAS_PAKET_SHA256: (await import("./fixture")).sha,
}));

it("pins the approval to the exact file and rejects ambiguous or broken references", () => {
  expect(leseFreigegebenesPaket(fixture, sha)?.articles).toHaveLength(2);
  expect(leseFreigegebenesPaket(fixture.trim(), sha)).toBeUndefined();
  for (const edit of [
    (a: Record<string, unknown>) => {
      a.related = ["missing"];
    },
    (a: Record<string, unknown>) => {
      a.key = "fixture.review";
    },
  ]) {
    const copy = JSON.parse(fixture);
    edit(copy.articles[0]);
    const raw = JSON.stringify(copy);
    expect(
      leseFreigegebenesPaket(raw, createHash("sha256").update(raw).digest("hex")),
    ).toBeUndefined();
  }
  expect(BESTANDSRESET_LOESCHGRAPH).toContain("kos");
  expect(BESTANDSRESET_LOESCHGRAPH).not.toContain("produktwissen_installation");
});

it("loads signed articles once, proves Peter/Atlas, follows related links and revokes direct, search, export and index access", async () => {
  const alteKettenkonten = process.env.KLARWERK_AUDIT_KETTENEINSICHT;
  const repos = inMemoryRepos();
  const services = assembleServices(repos);
  const app = buildApp(services);
  try {
    const konto = async (email: string, name: string) => {
      const pass = "Test-passphrase-only-2026";
      const reg = await services.auth.register({ email, name, password: pass });
      if (!reg.approved) await services.auth.approveUser(reg.id, "test-fixture");
      const login = await app.inject({
        method: "POST",
        url: "/api/auth/login",
        payload: { email, password: pass },
      });
      expect(login.statusCode).toBe(200);
      return { id: reg.id, headers: { authorization: `Bearer ${login.json().token}` } };
    };
    const peter = await konto("owner@atlas-fixture.example", "Peter Kohnert");
    const reader = await konto("reader@fixture.test", "Reader");
    const admin = await konto("admin@fixture.test", "Other admin");
    await services.auth.changeRole(admin.id, "admin", peter.id);
    process.env.KLARWERK_AUDIT_KETTENEINSICHT = admin.id;
    const root = "/api/admin/produktwissen";
    const get = (url: string, k = peter) => app.inject({ method: "GET", url, headers: k.headers });
    const put = (url: string, payload: object, k = peter) =>
      app.inject({ method: "PUT", url, headers: k.headers, payload });
    const load = (k = peter) =>
      app.inject({
        method: "POST",
        url: `${root}/laden`,
        headers: k.headers,
        payload: { sha, offset: 0 },
      });
    const id = artikelId("fixture.pump");
    vi.stubEnv("KLARWERK_PRODUKTWISSEN_OWNER_ID", undefined);
    vi.stubEnv("KLARWERK_PRODUKTWISSEN_OWNER_EMAIL", undefined);
    expect((await put(`${root}/paket`, { datei: fixture })).statusCode).toBe(404);
    vi.stubEnv("KLARWERK_PRODUKTWISSEN_OWNER_EMAIL", "OWNER@ATLAS-FIXTURE.EXAMPLE");
    vi.stubEnv("KLARWERK_PRODUKTWISSEN_OWNER_ID", admin.id);
    expect((await put(`${root}/paket`, { datei: fixture })).statusCode).toBe(404);
    vi.stubEnv("KLARWERK_PRODUKTWISSEN_OWNER_ID", peter.id);
    expect((await put(`${root}/paket`, { datei: fixture }, admin)).statusCode).toBe(404);
    expect((await put(`${root}/paket`, { datei: fixture.trim() })).statusCode).toBe(422);
    expect((await put(`${root}/paket`, { datei: fixture })).statusCode).toBe(200);
    expect((await load()).json()).toMatchObject({ added: 2, retained: 0, done: true });
    expect(await services.ko.get(id)).toBeUndefined(); // detached job without a personal reading scope
    const obj = await repos.koRepo.findById(id);
    expect(obj).toMatchObject({
      author: peter.id,
      originalAuthor: peter.id,
      spaceId: PRODUKTWISSEN_SPACE,
      status: "validiert",
      version: 1,
      confidentiality: "vertraulich",
      stufeNurAnheben: true,
    });
    expect(obj?.bodyHtml).toContain(`href="/wissen/${artikelId("fixture.review")}"`);
    if (!obj) throw new Error("Missing product article");
    expect(await verifizierungFuer(obj, services.audit)).toMatchObject({
      mensch: { pruefer: "Atlas", fassung: 1, aktuell: true },
    });
    expect((await load()).json()).toMatchObject({ added: 0, retained: 2, done: true });
    expect((await get("/api/produktwissen/artikel")).json().articles).toHaveLength(2);
    expect((await get(`/api/kos/${id}`)).statusCode).toBe(200);
    const denied = async (k: typeof reader) => {
      expect((await get(`/api/kos/${id}`, k)).statusCode).toBe(404);
      expect((await get(`/api/kos/${id}/versions`, k)).statusCode).toBe(404);
      expect((await get("/api/produktwissen/artikel", k)).json()).toEqual({ articles: [] });
      for (const path of [
        "/api/kos",
        "/api/library/search?q=Orchid",
        "/api/library/export?format=json",
      ]) {
        const r = await get(path, k);
        expect(r.statusCode).toBe(200);
        expect(r.body).not.toContain("Orchid fixture");
      }
      for (const path of [
        "/api/graph",
        "/api/wissensnetz/luecken",
        "/api/me/impact",
        "/api/me/author-transfers",
        "/api/model-runs",
        "/api/library/images?q=Orchid",
      ]) {
        const r = await get(path, k);
        expect(r.statusCode, path).toBe(
          path === "/api/me/author-transfers" && k.id !== admin.id ? 403 : 200,
        );
        expect(r.body, path).not.toContain("Orchid fixture");
        expect(r.body, path).not.toContain(id);
      }
      const antwort = await app.inject({
        method: "POST",
        url: "/api/ask",
        headers: k.headers,
        payload: { question: "Orchid orbit calibration", mode: "retrieval-only", locale: "en" },
      });
      expect(antwort.statusCode).toBe(200);
      expect(antwort.body).not.toContain(id);
      expect(antwort.body).not.toContain("Orbit calibration is purple.");
      if (k.id === admin.id) {
        for (const path of ["/api/audit", "/api/audit/export", "/api/audit/seite"]) {
          const audit = await get(path, k);
          expect(audit.statusCode, path).toBe(200);
          expect(audit.body, path).not.toContain("fixture.pump");
          expect(audit.body, path).not.toContain(id);
        }
      }
      expect((await get(root, k)).statusCode).toBe(404);
    };
    await denied(admin);
    await denied(reader);
    const stand = (await get(root)).json().stand;
    expect(
      (await put(`${root}/leser`, { revision: stand.revision, konten: ["absent-account"] }))
        .statusCode,
    ).toBe(400);
    expect(
      (await put(`${root}/leser`, { revision: stand.revision, konten: [reader.id] })).statusCode,
    ).toBe(200);
    expect((await get(`/api/kos/${id}`, reader)).statusCode).toBe(200);
    const revision = {
      action: "revise-release",
      expectedVersion: 1,
      changes: { statement: "Current fixture text." },
    };
    expect([403, 404]).toContain((await put(`/api/kos/${id}`, revision, reader)).statusCode);
    const approved = await put(`/api/kos/${id}`, revision);
    expect(approved.statusCode, approved.body).toBe(200);
    expect(approved.json()).toMatchObject({ version: 2, status: "validiert" });
    const versions = (await get(`/api/kos/${id}/versions`)).json() as {
      version: number;
      snapshot: { statement: string };
    }[];
    expect(versions.find((v) => v.version === 1)?.snapshot.statement).toBe(
      "Orbit calibration is purple.",
    );
    expect(versions.find((v) => v.version === 2)?.snapshot.statement).toBe("Current fixture text.");

    expect((await get("/api/produktwissen/artikel", reader)).json().articles).toHaveLength(2);
    expect((await get(root, reader)).statusCode).toBe(404);
    expect((await put(`${root}/leser`, { revision: stand.revision, konten: [] })).statusCode).toBe(
      409,
    );
    expect(
      (await put(`${root}/leser`, { revision: stand.revision + 1, konten: [] })).statusCode,
    ).toBe(200);
    await denied(reader);
    const own = await repos.users.findById(peter.id);
    const other = await repos.users.findById(admin.id);
    if (!own || !other) throw new Error("Missing fixture account");
    await repos.users.update({ ...own, email: "renamed@fixture.test" });
    await repos.users.update({ ...other, email: "owner@atlas-fixture.example" });
    expect((await get(root)).statusCode).toBe(200);
    expect((await get(root, admin)).statusCode).toBe(404);
  } finally {
    if (alteKettenkonten === undefined) delete process.env.KLARWERK_AUDIT_KETTENEINSICHT;
    else process.env.KLARWERK_AUDIT_KETTENEINSICHT = alteKettenkonten;
    await app.close();
    vi.unstubAllEnvs();
  }
}, 30000);

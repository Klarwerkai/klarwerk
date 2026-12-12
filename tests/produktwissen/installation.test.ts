import { createHash } from "node:crypto";
import { expect, it, vi } from "vitest";
import { assembleServices, buildApp, inMemoryRepos } from "../../services/app/src/build-app";
import { artikelId, leseFreigegebenesPaket } from "../../services/app/src/produktwissen";
import { verifizierungFuer } from "../../services/app/src/verifizierungsmarke";
import { BESTANDSRESET_LOESCHGRAPH } from "../../services/db-tx/src/bestandsreset";
import { PRODUKTWISSEN_SPACE } from "../../services/knowledge-object/src/produktwissen-space";

import { abbildung, fixture, flow, png, sha } from "./fixture";
const testRelease = vi.hoisted(() => ({ sha: "", vorherige: [] as string[] }));
vi.mock("../../services/app/src/produktwissen-freigabe", async () => {
  const { sha } = await import("./fixture");
  return {
    get ATLAS_LESBARE_VORFASSUNGEN() {
      return testRelease.vorherige;
    },
    get ATLAS_PAKET_SHA256() {
      return testRelease.sha || sha;
    },
  };
});

it("pins the approval to the exact file and rejects ambiguous or broken references", () => {
  expect(leseFreigegebenesPaket(fixture, sha)?.articles).toHaveLength(2);
  expect(leseFreigegebenesPaket(fixture.trim(), sha)).toBeUndefined();
  for (const edit of [
    (a: Record<string, unknown>) => {
      a.related = ["missing"];
    },
    (a: Record<string, unknown>) => {
      a.key = "guide.start";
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

it("rejects duplicated, unrelated or untranslated flows and paths with missing headings", () => {
  for (const invalid of [
    { fieldReview: { state: "shipped-maybe", note: "Unknown status." } },
    { fieldReview: { state: "planned", note: "" } },
    { flows: [], fieldReview: { state: "usable", note: "Missing feature." } },
    { flows: [flow, flow] },
    { flows: [{ ...flow, id: "another-feature" }] },
    { flows: [{ ...flow, input: { de: "Messwert", en: "Reading" } }] },
    { flows: [{ ...flow, status: "unknown" }] },
    { path: { word: "Calibration", review: "Missing heading", source: "Another heading" } },
  ]) {
    const copy = JSON.parse(fixture);
    Object.assign(copy.readingEdition.articles["guide.start"], invalid);
    const raw = JSON.stringify(copy);
    expect(
      leseFreigegebenesPaket(raw, createHash("sha256").update(raw).digest("hex")),
    ).toBeUndefined();
  }
});

it("lists only individually visible, signed first editions in the handbook screenshot directory", async () => {
  const overviewKey = "feature.v20";
  const raw = fixture.replaceAll("guide.start", overviewKey);
  const digest = createHash("sha256").update(raw).digest("hex");
  testRelease.sha = digest;
  const repos = inMemoryRepos();
  const services = assembleServices(repos);
  const app = buildApp(services);
  const email = "owner@picture-directory.example";
  const password = "Local-fixture-2026";
  vi.stubEnv("KLARWERK_PRODUKTWISSEN_OWNER_EMAIL", email);
  vi.stubEnv("KLARWERK_PRODUKTWISSEN_OWNER_ID", undefined);
  try {
    await services.auth.register({ email, name: "Fixture owner", password });
    const login = await app.inject({
      method: "POST",
      url: "/api/auth/login",
      payload: { email, password },
    });
    const headers = { authorization: `Bearer ${login.json().token}` };
    const installed = await app.inject({
      method: "PUT",
      url: "/api/admin/produktwissen/paket",
      headers,
      payload: { datei: raw },
    });
    expect(installed.statusCode).toBe(200);
    const imported = await app.inject({
      method: "POST",
      url: "/api/admin/produktwissen/laden",
      headers,
      payload: { sha: digest, offset: 0 },
    });
    expect(imported.json().done).toBe(true);
    const read = async () =>
      (
        await app.inject({
          method: "GET",
          url: `/api/produktwissen/artikel?lesebilder=${artikelId(overviewKey)}&fassung=1`,
          headers,
        })
      ).json();
    const id = artikelId("fixture.pump");
    expect((await read()).illustratedArticles).toEqual([{ id, title: "Orchid fixture" }]);
    const original = await repos.koRepo.findById(id);
    if (!original) throw new Error("Missing test article");
    await repos.koRepo.update({
      ...original,
      quellrechte: { stufe: "vertraulich", leser: ["different-reader"] },
    });
    expect((await read()).illustratedArticles).toEqual([]);
    const restricted = await repos.koRepo.findById(id);
    if (restricted?.rowVersion === undefined)
      throw new Error("Missing restricted article revision");
    await repos.koRepo.update({ ...original, rowVersion: restricted.rowVersion });
    const updated = await app.inject({
      method: "PUT",
      url: `/api/kos/${id}`,
      headers,
      payload: {
        action: "revise-release",
        expectedVersion: 1,
        changes: { statement: "Reviewed second edition." },
      },
    });
    expect(updated.json()).toMatchObject({ version: 2, status: "validiert" });
    expect((await read()).illustratedArticles).toEqual([]);
  } finally {
    await app.close();
    testRelease.sha = "";
    vi.unstubAllEnvs();
  }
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
    const bilder = (version: number, koId = id) =>
      `/api/produktwissen/artikel?lesebilder=${koId}&fassung=${version}`;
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
    expect(obj?.bodyHtml).toContain(`href="/wissen/${artikelId("guide.start")}"`);
    if (!obj) throw new Error("Missing product article");
    expect(await verifizierungFuer(obj, services.audit)).toMatchObject({
      mensch: { pruefer: "Atlas", fassung: 1, aktuell: true },
    });
    expect((await load()).json()).toMatchObject({ added: 0, retained: 2, done: true });
    const uebersicht = "/api/produktwissen/artikel?uebersicht=1";
    expect((await get(uebersicht)).json()).toEqual({ id: artikelId("guide.start") });
    const bild = await get(bilder(1));
    expect(bild.statusCode).toBe(200);
    expect(bild.headers["cache-control"]).toContain("no-store");
    expect(bild.json()).toEqual({ figures: [{ ...abbildung, data: png }] });
    expect((await get(bilder(2))).json()).toEqual({ figures: [] });
    expect((await get(bilder(1, artikelId("guide.start")))).json()).toEqual({
      figures: [],
      flows: [flow],
      fieldReview: { state: "planned", note: "The calibration workflow is planned." },
    });
    expect((await get(bilder(2, artikelId("guide.start")))).json()).toEqual({ figures: [] });
    expect((await get("/api/produktwissen/artikel")).json().articles).toHaveLength(2);
    expect((await get(`/api/kos/${id}`)).statusCode).toBe(200);
    const denied = async (k: typeof reader) => {
      expect((await get(uebersicht, k)).statusCode).toBe(404);
      expect((await get(bilder(1, artikelId("guide.start")), k)).statusCode).toBe(404);
      const verborgeneBilder = await get(bilder(1), k);
      expect(verborgeneBilder.statusCode).toBe(404);
      expect(verborgeneBilder.body).not.toContain(png);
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
    expect((await get(bilder(1), reader)).json().figures[0].data).toBe(png);
    expect((await get("/api/produktwissen/artikel", reader)).json().articles).toContainEqual(
      expect.objectContaining({ id, lesebilder: true }),
    );
    const revision = {
      action: "revise-release",
      expectedVersion: 1,
      changes: { statement: "Current fixture text." },
    };
    expect([403, 404]).toContain((await put(`/api/kos/${id}`, revision, reader)).statusCode);
    const approved = await put(`/api/kos/${id}`, revision);
    expect(approved.statusCode, approved.body).toBe(200);
    expect(approved.json()).toMatchObject({ version: 2, status: "validiert" });
    expect((await get(bilder(1), reader)).json()).toEqual({ figures: [] });
    expect((await get(bilder(2), reader)).json()).toEqual({ figures: [] });
    expect(
      (await get("/api/produktwissen/artikel", reader))
        .json()
        .articles.find((a: { id: string }) => a.id === id),
    ).not.toHaveProperty("lesebilder");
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

it("adds private illustrations to an existing installation, preserving original approval, edits and reader grants", async () => {
  const { readingEdition: _, ...alteAusgabe } = JSON.parse(fixture);
  const alt = JSON.stringify(alteAusgabe);
  const altSha = createHash("sha256").update(alt).digest("hex");
  testRelease.sha = altSha;
  const repos = inMemoryRepos();
  const dienste = assembleServices(repos);
  const altApp = buildApp(dienste);
  let neuApp: ReturnType<typeof buildApp> | undefined;
  let folgeApp: ReturnType<typeof buildApp> | undefined;
  vi.stubEnv("KLARWERK_PRODUKTWISSEN_OWNER_ID", undefined);
  vi.stubEnv("KLARWERK_PRODUKTWISSEN_OWNER_EMAIL", "one@atlas-fixture.example");
  try {
    const password = "Synthetic-reader-upgrade-42";
    const besitzer = await dienste.auth.register({
      email: "one@atlas-fixture.example",
      name: "Owner",
      password,
    });
    const leser = await dienste.auth.register({
      email: "two@atlas-fixture.example",
      name: "Reader",
      password,
    });
    if (!leser.approved) await dienste.auth.approveUser(leser.id, besitzer.id);
    const login = async (email: string) => {
      const session = await altApp.inject({
        method: "POST",
        url: "/api/auth/login",
        payload: { email, password },
      });
      expect(session.statusCode).toBe(200);
      return { authorization: `Bearer ${session.json().token}` };
    };
    const headers = await login("one@atlas-fixture.example");
    const leserechte = await login("two@atlas-fixture.example");
    const laden = (app: typeof altApp, hash: string) =>
      app.inject({
        method: "POST",
        url: "/api/admin/produktwissen/laden",
        headers,
        payload: { sha: hash, offset: 0 },
      });
    const speichern = (app: typeof altApp, datei: string) =>
      app.inject({
        method: "PUT",
        url: "/api/admin/produktwissen/paket",
        headers,
        payload: { datei },
      });
    expect((await speichern(altApp, alt)).statusCode).toBe(200);
    expect((await laden(altApp, altSha)).json().added).toBe(2);
    expect(
      (
        await altApp.inject({
          method: "PUT",
          url: "/api/admin/produktwissen/leser",
          headers,
          payload: { revision: 1, konten: [leser.id] },
        })
      ).statusCode,
    ).toBe(200);
    const id = artikelId("fixture.pump");
    const vor = await repos.koRepo.findById(id);
    const geaendert = artikelId("guide.start");
    expect(
      (
        await altApp.inject({
          method: "PUT",
          url: `/api/kos/${geaendert}`,
          headers,
          payload: {
            action: "revise-release",
            expectedVersion: 1,
            changes: { statement: "Reviewed by the owner." },
          },
        })
      ).statusCode,
    ).toBe(200);
    testRelease.sha = sha;
    neuApp = buildApp(dienste);
    expect((await speichern(neuApp, fixture)).statusCode).toBe(200);
    for (let i = 0; i < 2; i++) {
      expect((await laden(neuApp, sha)).json()).toMatchObject({
        added: 0,
        retained: 1,
        changed: 1,
        done: true,
      });
    }
    expect(await repos.koRepo.findById(id)).toEqual(vor);
    expect(vor?.produktwissenHerkunft?.paketSha256).toBe(altSha);
    expect(await repos.koRepo.findById(geaendert)).toMatchObject({
      version: 2,
      statement: "Reviewed by the owner.",
    });
    expect(await dienste.produktwissen.stand()).toMatchObject({
      sha,
      leser: [leser.id],
      owner: besitzer.id,
    });
    const antwort = await neuApp.inject({
      method: "GET",
      url: `/api/produktwissen/artikel?lesebilder=${id}&fassung=1`,
      headers: leserechte,
    });
    expect(antwort.json()).toEqual({ figures: [{ ...abbildung, data: png }] });

    // The next software release is active before the owner can import its private archive.
    testRelease.sha = createHash("sha256").update(fixture).update("\n").digest("hex");
    testRelease.vorherige = [altSha, sha];
    folgeApp = buildApp(dienste);
    const abbildungen = `/api/produktwissen/artikel?lesebilder=${id}&fassung=1`;
    const vorImport = await folgeApp.inject({ url: abbildungen, headers: leserechte });
    expect(vorImport.statusCode).toBe(200);
    expect(vorImport.json()).toEqual(antwort.json());
    const index = await folgeApp.inject({ url: "/api/produktwissen/artikel", headers: leserechte });
    expect(index.json().articles).toContainEqual(expect.objectContaining({ id, lesebilder: true }));
    expect((await folgeApp.inject({ url: abbildungen })).statusCode).toBe(401);
    const anderer = await dienste.auth.register({
      email: "outside@atlas-fixture.example",
      name: "Outside reader",
      password,
    });
    if (!anderer.approved) await dienste.auth.approveUser(anderer.id, besitzer.id);
    const ohneFreigabe = await login("outside@atlas-fixture.example");
    expect((await folgeApp.inject({ url: abbildungen, headers: ohneFreigabe })).statusCode).toBe(
      404,
    );
    expect((await speichern(folgeApp, fixture)).statusCode).toBe(422);
    expect((await laden(folgeApp, sha)).statusCode).toBe(409);
    testRelease.vorherige = [sha, altSha];
    expect((await folgeApp.inject({ url: abbildungen, headers: leserechte })).json()).toEqual(
      antwort.json(),
    );
    testRelease.vorherige = [altSha];
    expect((await folgeApp.inject({ url: abbildungen, headers: leserechte })).json()).toEqual({
      figures: [],
    });
  } finally {
    if (folgeApp) await folgeApp.close();
    testRelease.vorherige = [];
    await altApp.close();
    if (neuApp) await neuApp.close();
    testRelease.sha = "";
    vi.unstubAllEnvs();
  }
}, 30000);

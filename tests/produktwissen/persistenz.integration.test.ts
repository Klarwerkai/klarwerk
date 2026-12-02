import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import { GenericContainer, type StartedTestContainer, Wait } from "testcontainers";
import { expect, it, vi } from "vitest";
import { buildApp, buildPgServices } from "../../services/app/src/build-app";
import { migrate } from "../../services/app/src/db";
import { artikelId } from "../../services/app/src/produktwissen";
import { fixture, sha } from "./fixture";
vi.mock("../../services/app/src/produktwissen-freigabe", async () => ({
  ATLAS_PAKET_SHA256: (await import("./fixture")).sha,
}));
import { PRODUKTWISSEN_SCHEMA, PgProduktwissen } from "../../services/app/src/produktwissen";
import { darfSehen, sqlSichtbarkeitFuer } from "../../services/app/src/sichtbarkeit";
import { fuehreBestandsresetAus, guardedLocalPgTestUrl } from "../../services/db-tx";
import { PRODUKTWISSEN_SPACE } from "../../services/knowledge-object/src/produktwissen-space";

it("keeps local ownership, CAS grants and the approved pack across adapter restarts; SQL and application trim agree", async () => {
  vi.stubEnv("KLARWERK_PRODUKTWISSEN_OWNER_ID", undefined);
  vi.stubEnv("KLARWERK_PRODUKTWISSEN_OWNER_EMAIL", "owner@atlas-fixture.example");
  let url = guardedLocalPgTestUrl();
  let container: StartedTestContainer | undefined;
  if (!url) {
    if (process.env.KLARWERK_PG_TEST_URL) throw new Error("Unzulässige Testdatenbank");
    container = await new GenericContainer("postgres:16-alpine")
      .withEnvironment({ POSTGRES_PASSWORD: "test", POSTGRES_DB: "klarwerk_test" })
      .withExposedPorts(5432)
      .withWaitStrategy(Wait.forLogMessage(/database system is ready to accept connections/, 2))
      .start();
    url = `postgres://postgres:test@${container.getHost()}:${container.getMappedPort(5432)}/klarwerk_test`;
  }
  const schema = `atlas_${randomUUID().replaceAll("-", "")}`;
  const root = new Pool({ connectionString: url });
  const pool = new Pool({ connectionString: url, options: `-c search_path=${schema}` });
  try {
    await root.query(`CREATE SCHEMA ${schema}`);
    await pool.query(PRODUKTWISSEN_SCHEMA);
    const a = new PgProduktwissen(pool);
    const b = new PgProduktwissen(pool);
    const idx = [{ id: "fixture", key: "test", featureIds: ["sample"] }];
    expect(await a.speichere("fixture-owner", "approved file", "digest-one", idx)).toBe(true);
    expect(await b.speichere("other", "changed file", "digest-two", [])).toBe(false);
    expect(await a.speichere("fixture-owner", "approved file", "digest-one", idx)).toBe(true);
    expect(await b.stand()).toMatchObject({ revision: 1, owner: "fixture-owner", anzahl: 1 });
    const changes = await Promise.all([
      a.leserSpeichern("fixture-owner", 1, ["reader"]),
      b.leserSpeichern("fixture-owner", 1, ["reader"]),
    ]);
    expect(changes.sort()).toEqual([false, true]);
    const c = new PgProduktwissen(pool);
    expect(await c.index("digest-one")).toEqual(idx);
    expect(await c.paket("digest-one")).toBe("approved file");
    expect(await c.paket("digest-two")).toBeUndefined();
    expect(await c.stand()).toMatchObject({
      revision: 2,
      owner: "fixture-owner",
      leser: ["reader"],
    });
    const ko = {
      id: "synthetic",
      spaceId: PRODUKTWISSEN_SPACE,
      author: "fixture-owner",
      confidentiality: "vertraulich" as const,
    };
    const users = [
      {
        id: "reader",
        role: "viewer" as const,
        freigabe: "intern" as const,
        spaceLesbar: new Set([PRODUKTWISSEN_SPACE]),
      },
      { id: "unlisted", role: "admin" as const, spaceLesbar: new Set<string>() },
    ];
    await pool.query(
      "CREATE TABLE kos (data jsonb NOT NULL, deleted_at_key text, author_key text)",
    );
    await pool.query("INSERT INTO kos(data,author_key) VALUES($1,$2)", [
      JSON.stringify(ko),
      ko.author,
    ]);
    for (const user of users) {
      const trim = sqlSichtbarkeitFuer(user);
      const res = await pool.query(`SELECT 1 FROM kos WHERE ${trim.sql("kos", 1)}`, [
        ...trim.params,
      ]);
      expect(res.rowCount === 1).toBe(darfSehen(user, ko));
      expect(res.rowCount === 1).toBe(user.id === "reader");
    }
    await pool.query("DROP TABLE kos, produktwissen_installation");
    await migrate(pool);
    const services = buildPgServices(pool);
    const app = buildApp(services);
    try {
      const pwd = "Synthetic-PG-123456";
      await services.auth.register({
        name: "Fixture Peter",
        email: "owner@atlas-fixture.example",
        password: pwd,
      });
      const login = await app.inject({
        method: "POST",
        url: "/api/auth/login",
        payload: { email: "owner@atlas-fixture.example", password: pwd },
      });
      const headers = { authorization: `Bearer ${login.json().token}` };
      const pack = await app.inject({
        method: "PUT",
        url: "/api/admin/produktwissen/paket",
        headers,
        payload: { datei: fixture },
      });
      expect(pack.statusCode, pack.body).toBe(200);
      const laden = () =>
        app.inject({
          method: "POST",
          url: "/api/admin/produktwissen/laden",
          headers,
          payload: { sha, offset: 0 },
        });
      const geladen = await laden();
      expect(geladen.json()).toMatchObject({ added: 2, done: true });
      const id = artikelId("fixture.pump");
      const versionen = await app.inject({
        method: "GET",
        url: `/api/kos/${id}/versions`,
        headers,
      });
      expect(versionen.statusCode).toBe(200);
      const ver = versionen.json();
      expect(ver).toMatchObject([
        {
          snapshot: {
            status: "validiert",
            spaceId: PRODUKTWISSEN_SPACE,
            produktwissenHerkunft: { paketSha256: sha },
          },
        },
      ]);
      const nachricht = (await services.audit.list({ target: id })).find(
        (e) => e.action === "ko.owner-validated",
      );
      expect(nachricht).toMatchObject({
        actor: "Atlas",
        payload: { produktwissen: { paketSha256: sha, schluessel: "fixture.pump" } },
      });
      expect((await laden()).json()).toMatchObject({
        added: 0,
        retained: 2,
        changed: 0,
        done: true,
      });
      // Exercise the same reset graph in this disposable schema. The original signed
      // package and locally assigned accounts remain; the freshly imported articles do not.
      const ownerVorher = await services.produktwissen.stand();
      await fuehreBestandsresetAus(pool, randomUUID());
      expect((await app.inject({ method: "GET", url: `/api/kos/${id}`, headers })).statusCode).toBe(
        404,
      );
      expect(await services.produktwissen.stand()).toEqual(ownerVorher);
      expect((await laden()).json()).toMatchObject({ added: 2, done: true });
      const wiederDa = await app.inject({ method: "GET", url: `/api/kos/${id}`, headers });
      expect(wiederDa.statusCode).toBe(200);
      expect(wiederDa.json()).toMatchObject({ id, version: 1, status: "validiert" });
    } finally {
      await app.close();
    }
  } finally {
    await pool.end();
    await root.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
    await root.end();
    await container?.stop();
    vi.unstubAllEnvs();
  }
});

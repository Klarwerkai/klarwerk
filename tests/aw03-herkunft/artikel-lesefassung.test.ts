import { afterEach, describe, expect, it, vi } from "vitest";
import { buildApp, buildServices } from "../../services/app/src/build-app";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("Bound article provenance and private reading translation", () => {
  it("uses the chosen version, rechecks permission after the model and never writes a reading copy", async () => {
    vi.stubEnv("KLARWERK_LESEUEBERSETZER", "");
    vi.stubEnv("KLARWERK_SKIP_KEYCHAIN", "1");
    const services = buildServices();
    const app = buildApp(services);
    try {
      const account = {
        email: "translation@example.test",
        password: "Beispiel-191!",
        name: "Source reader",
      };
      expect(
        (await app.inject({ method: "POST", url: "/api/auth/register", payload: account }))
          .statusCode,
      ).toBe(201);
      const login = await app.inject({
        method: "POST",
        url: "/api/auth/login",
        payload: { email: account.email, password: account.password },
      });
      const headers = { authorization: `Bearer ${login.json().token}` };
      const ursprungsautor = "Rita de Vries";
      const item = await services.ko.create({
        title: "Guest Wi-Fi",
        statement: "Guest Wi-Fi must stay separate.",
        type: "technik",
        category: "Networking",
        author: "importer",
        originalAuthor: ursprungsautor,
        importedVia: "library_import",
      });
      await services.ko.revise(
        item.id,
        { statement: "Staff equipment needs wired access." },
        "editor",
      );
      const path = `/api/kos/${item.id}`;
      const meta = await app.inject({ method: "GET", url: `${path}?belegfassung=1`, headers });
      expect(meta.json()).toMatchObject({ autor: ursprungsautor, fassung: 1 });
      const translate = (fassung: number) =>
        app.inject({
          method: "POST",
          url: `${path}/leseuebersetzung`,
          headers,
          payload: { sprache: "nl", fassung },
        });
      const model = vi
        .spyOn(services.reasoner, "assistText")
        .mockResolvedValue({ text: "Gastwifi moet gescheiden blijven.", demo: false });
      expect(
        (
          await app.inject({
            method: "POST",
            url: `${path}/leseuebersetzung`,
            payload: { sprache: "nl", fassung: 1 },
          })
        ).statusCode,
      ).toBe(401);
      expect((await translate(70)).statusCode).toBe(404);
      expect(model).not.toHaveBeenCalled();
      const out = await translate(1);
      expect(out.statusCode, out.body).toBe(200);
      expect(out.headers["cache-control"]).toContain("no-store");
      expect(out.json()).toMatchObject({
        fassung: 1,
        sprache: "nl",
        text: "Gastwifi moet gescheiden blijven.",
      });
      expect(model.mock.calls[0]?.[0]).toContain("must stay separate");
      expect(model.mock.calls[0]?.[0]).not.toContain("wired access");
      expect((await services.ko.get(item.id))?.version).toBe(2);
      model.mockImplementationOnce(async () => {
        await services.ko.delete(item.id, "editor");
        return { text: "must not be delivered", demo: false };
      });
      const revoked = await translate(1);
      expect(revoked.statusCode, revoked.body).toBe(404);
      expect(revoked.body).not.toContain("must not be delivered");
      const missing = await services.ko.create({
        title: "Imported",
        statement: "No author supplied.",
        author: "importer",
        type: "technik",
        category: "Test",
        importedVia: "library_import",
      });
      const unknown = await app.inject({
        method: "GET",
        url: `/api/kos/${missing.id}?belegfassung=1`,
        headers,
      });
      expect(unknown.json().autor).toBeNull();
    } finally {
      await app.close();
    }
  }, 20000);
});

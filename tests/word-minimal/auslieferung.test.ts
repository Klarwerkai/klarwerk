import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import Fastify from "fastify";
import { expect, it } from "vitest";
import {
  KLARA_BEGLEITUNG_FASSUNG,
  KLARA_BEGLEITUNG_PFAD,
  KLARA_FASSUNG_KOPF,
  KLARA_OFFICE_TASKPANE_FASSUNG,
  KLARA_OFFICE_TASKPANE_PFAD,
  KLARA_TASKPANE_FASSUNG,
  KLARA_TASKPANE_PFAD,
  registerWebStatic,
} from "../../services/app/src/web-static";

it.each([
  [KLARA_TASKPANE_PFAD, KLARA_TASKPANE_FASSUNG, "word-addin", "klara-manifest.xml"],
  [KLARA_BEGLEITUNG_PFAD, KLARA_BEGLEITUNG_FASSUNG, "word-addin", "klara-begleitung-manifest.xml"],
  [
    KLARA_OFFICE_TASKPANE_PFAD,
    KLARA_OFFICE_TASKPANE_FASSUNG,
    "office-addin",
    "klara-excel-manifest.xml",
  ],
  [
    KLARA_OFFICE_TASKPANE_PFAD,
    KLARA_OFFICE_TASKPANE_FASSUNG,
    "office-addin",
    "klara-powerpoint-manifest.xml",
  ],
])(
  "UI-MIN: %s liefert dieselbe Fassung in Manifest, HTML, Assets und HEAD",
  async (path, version, docFolder, manifest) => {
    const dir = mkdtempSync(join(tmpdir(), "word-ui-min-delivery-"));
    const app = Fastify();
    try {
      mkdirSync(join(dir, "word-addin"));
      writeFileSync(join(dir, "index.html"), "<!doctype html><title>Test</title>");
      for (const file of ["taskpane.html", "begleitung.html"]) {
        writeFileSync(
          join(dir, "word-addin", file),
          readFileSync(join("apps/web/public/word-addin", file)),
        );
      }
      mkdirSync(join(dir, "office-addin"));
      writeFileSync(
        join(dir, "office-addin/taskpane.html"),
        readFileSync("apps/web/public/office-addin/taskpane.html"),
      );
      await registerWebStatic(app, dir);
      const result = await app.inject({ method: "GET", url: path });
      expect(result.statusCode).toBe(200);
      expect(result.headers[KLARA_FASSUNG_KOPF]).toBe(version);
      expect(result.headers["cache-control"]).toBe("no-cache");
      expect(result.body).toContain(`name="kw-loaded-version" content="${version}"`);
      expect(result.body).not.toContain("__KW_FASSUNG__");
      for (const asset of [
        "minimal.js",
        "minimal-funktionen.js",
        "minimal.css",
        "/farbwelten.css",
        "marke.js",
      ]) {
        expect(result.body).toContain(`${asset}?v=${version}`);
      }
      expect(result.headers.etag).toBe(
        `"${createHash("sha256").update(result.body).digest("hex").slice(0, 32)}"`,
      );
      const head = await app.inject({ method: "HEAD", url: path });
      expect(head.body).toBe("");
      expect(head.headers[KLARA_FASSUNG_KOPF]).toBe(version);
      const xml = readFileSync(join("docs", docFolder, manifest), "utf8");
      expect(xml).toContain(`<Version>${version}</Version>`);
      expect(xml).toContain(`${path}?v=${version}`);
    } finally {
      await app.close();
      rmSync(dir, { recursive: true, force: true });
    }
  },
);

it("beide Word-Dialoge laden den gemeinsamen Firmenstand mit der Word-Fassung", async () => {
  const app = Fastify();
  try {
    await registerWebStatic(app, join(process.cwd(), "apps/web/public"));
    for (const datei of ["anmeldung.html", "quellrueckkehr.html"]) {
      const antwort = await app.inject({ method: "GET", url: `/word-addin/${datei}` });
      expect(antwort.statusCode).toBe(200);
      expect(antwort.body).toContain(`/farbwelten.css?v=${KLARA_TASKPANE_FASSUNG}`);
      expect(antwort.body).toContain(`marke.js?v=${KLARA_TASKPANE_FASSUNG}`);
      expect(antwort.body).not.toContain("__KW_FASSUNG__");
    }
    const stil = await app.inject({
      method: "GET",
      url: `/farbwelten.css?v=${KLARA_TASKPANE_FASSUNG}`,
    });
    expect(stil.statusCode).toBe(200);
    expect(stil.headers["content-type"]).toContain("text/css");
  } finally {
    await app.close();
  }
});

it("UI-MIN: eine fehlende Begleitung wird als 404 ausgeliefert", async () => {
  const dir = mkdtempSync(join(tmpdir(), "word-ui-min-missing-"));
  const app = Fastify();
  try {
    writeFileSync(join(dir, "index.html"), "<!doctype html><title>SPA</title>");
    await registerWebStatic(app, dir);
    const result = await app.inject({ method: "GET", url: KLARA_BEGLEITUNG_PFAD });
    expect(result.statusCode).toBe(404);
    expect(result.body).toBe("Not Found");
  } finally {
    await app.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

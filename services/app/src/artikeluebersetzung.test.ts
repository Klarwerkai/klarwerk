import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { anbieterZugelassen } from "../../reasoner";
import { leseauftrag, leseseiten, uebersetzeLeseseite } from "./artikeluebersetzung";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});
describe("Private article reading translation", () => {
  it("accepts only bound versions, supported target languages and positive pages", () => {
    expect(leseauftrag({ fassung: 1, sprache: "nl" })).toEqual({
      fassung: 1,
      sprache: "nl",
      seite: 1,
    });
    for (const body of [
      null,
      { fassung: "1", sprache: "en" },
      { fassung: 1, sprache: "es" },
      { fassung: 1, sprache: "nl", seite: 0 },
    ])
      expect(leseauftrag(body)).toBeNull();
  });
  it("keeps all text in order and strips HTML before model input", () => {
    const paragraph = "An independent staff network is required. ".repeat(120).trim();
    const pages = leseseiten({
      title: "Policy",
      statement: "Guest access",
      bodyHtml: `<h2>Scope &amp; use</h2><p>${paragraph}</p>`,
      conditions: ["Guest devices"],
      measures: ["Check reachability"],
    });
    expect(pages.length).toBeGreaterThan(1);
    expect(pages.every((p) => p.text.length <= 2000)).toBe(true);
    expect(
      pages
        .map((p) => p.text)
        .join(" ")
        .replace(/\s+/g, " "),
    ).toBe(`Policy Guest access Scope & use ${paragraph} Guest devices Check reachability`);
  });
  it("keeps literal code, flags, indentation and redirections in the original", () => {
    const pages = leseseiten({
      title: "Commands",
      statement: "Run the following.",
      bodyHtml:
        "<p>Run the following.</p><pre><code>  first --dry-run\n  second &gt; file</code></pre><p>Then verify <code>HTTP_STATUS</code>.</p>",
      conditions: [],
      measures: [],
    });
    expect(pages.filter((p) => p.original).map((p) => p.text)).toEqual([
      "  first --dry-run\n  second > file",
      "HTTP_STATUS",
    ]);
    expect(
      pages
        .filter((p) => !p.original)
        .map((p) => p.text)
        .join(" "),
    ).not.toContain("--dry-run");
  });
  it("excludes external providers even when a model fallback exists and rejects demo rewrites", async () => {
    vi.stubEnv("KLARWERK_LESEUEBERSETZER", "");
    const assistText = vi.fn(async () => {
      expect(anbieterZugelassen("openai")).toBe(false);
      return { demo: true, text: "a rewrite" };
    });
    expect(await uebersetzeLeseseite({ assistText }, "account", "Private.", "de")).toBeNull();
    expect(assistText).toHaveBeenCalledWith(
      "Private.",
      "de",
      expect.stringContaining("German"),
      true,
    );
  });
  it("uses only the private service, never follows redirects and only returns the translation", async () => {
    vi.stubEnv("KLARWERK_LESEUEBERSETZER", "loopback");
    const dir = await mkdtemp(join(tmpdir(), "atlas-service-key-"));
    const datei = join(dir, "service");
    await writeFile(datei, "test-only-offline-secret-00000000000000000000", { mode: 0o600 });
    vi.stubEnv("KLARWERK_LESEUEBERSETZER_TOKEN_FILE", datei);
    const http = vi.fn(async () => Response.json({ translatedText: "Privétekst." }));
    vi.stubGlobal("fetch", http);
    const assistText = vi.fn();
    const uit = await uebersetzeLeseseite({ assistText }, "account", "Private text.", "nl");
    expect(uit).toBe("Privétekst.");
    expect(http).toHaveBeenCalledWith(
      "http://127.0.0.1:5187/translate",
      expect.objectContaining({
        redirect: "error",
        body: JSON.stringify({ q: "Private text.", source: "auto", target: "nl", format: "text" }),
      }),
    );
    expect(assistText).not.toHaveBeenCalled();
    await rm(dir, { recursive: true });
  });
});

// ================================================================================================
// produkt:20261011:assistenz-skills-werkzeuge (BPA-11) · AC10 — DIE HERMETISCHE GRENZE BLEIBT.
// ================================================================================================
//
// `echtprobe-wikipedia.ts` führt den realen Aufruf aus, wenn ihm der Suchweg übergeben wird
// (`echtaufruf-wikipedia.integration.test.ts`, Integrationslauf). Hier prüfen wir ohne Netz,
// wann die Probe sendet, wie sie sich ausweist und wie sie eine Drosselung meldet.
import { afterEach, describe, expect, it, vi } from "vitest";
import { ExternalSearchService, createWikipediaProvider } from "../../services/external-search";
import { SUCHBEGRIFF, fuehreEchtprobeAus } from "./echtprobe-wikipedia";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("AC10 · ohne Suchweg im hermetischen Lauf keine Netzanfrage", () => {
  it("EXTERNAL_SEARCH=off ohne übergebenen Suchweg: keine Netzanfrage, Grund benannt", async () => {
    expect(process.env.EXTERNAL_SEARCH).toBe("off");
    const netz = vi.spyOn(globalThis, "fetch");
    const beleg = await fuehreEchtprobeAus({ env: { ...process.env } });
    expect(beleg.stand).toBe("voraussetzung_fehlt");
    expect(beleg.voraussetzungen.join(" ")).toContain("EXTERNAL_SEARCH=off");
    expect(beleg.auftragId).toBeNull();
    expect(netz).not.toHaveBeenCalled();
  });
});

describe("AC10 · HTTP-Vertrag mit Wikipedia", () => {
  function mitWikipedia() {
    return fuehreEchtprobeAus({
      externeSuche: new ExternalSearchService({ provider: createWikipediaProvider() }),
    });
  }

  it("weist Suche und Originalabruf mit demselben Produkt und der öffentlichen Supportadresse aus", async () => {
    const netz = vi
      .spyOn(globalThis, "fetch")
      .mockRejectedValue(new Error("Ungeplanter Abruf"))
      .mockResolvedValueOnce(Response.json({ query: { search: [{ title: SUCHBEGRIFF }] } }))
      .mockResolvedValueOnce(new Response(SUCHBEGRIFF));
    const beleg = await mitWikipedia();
    expect(beleg.stand).toBe("durchgefuehrt");
    const kennung = "Klarwerk-Wikipedia/1.0.0 (+https://github.com/Klarwerkai/klarwerk/issues)";
    expect(
      netz.mock.calls.map(([ziel, optionen]) => {
        const url = new URL(String(ziel));
        return [url.origin, url.pathname, new Headers(optionen?.headers).get("user-agent")];
      }),
    ).toEqual([
      ["https://de.wikipedia.org", "/w/api.php", kennung],
      ["https://de.wikipedia.org", `/wiki/${SUCHBEGRIFF}`, kennung],
    ]);
  });

  it("meldet eine 429 als fehlgeschlagene Suche ohne weiteren Aufruf", async () => {
    const netz = vi
      .spyOn(globalThis, "fetch")
      .mockRejectedValue(new Error("Ungeplanter Abruf"))
      .mockResolvedValueOnce(new Response(null, { status: 429, headers: { "Retry-After": "60" } }));
    const beleg = await mitWikipedia();
    expect(netz).toHaveBeenCalledTimes(1);
    expect(beleg.stand).toBe("fehlgeschlagen");
    expect(beleg.ergebnis).toMatchObject({
      stand: "fehlgeschlagen",
      meldung: expect.stringContaining("429"),
    });
    expect(beleg.wirkung).toEqual({ url: null, httpStatus: null, titelGefunden: null });
  });
});

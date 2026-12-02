// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { api } from "../../apps/web/src/api/client";
import { adminHref } from "../../apps/web/src/lib/adminSections";
import {
  abbauen,
  beruhige,
  klicke,
  montiere,
  ohneNetz,
  setzeStufe2,
  sprache,
  tippe,
} from "../admin-navigation/vorrichtung";
vi.mock("../../apps/web/src/api/auth", async (importOriginal) => {
  const orig = await importOriginal<typeof import("../../apps/web/src/api/auth")>();
  return {
    ...orig,
    authApi: {
      ...orig.authApi,
      status: vi.fn(async () => ({ needsSetup: false })),
      me: vi.fn(async () => ({
        id: "owner",
        name: "Fixture",
        email: "owner@fixture.test",
        role: "admin",
      })),
    },
  };
});
afterEach(async () => {
  await sprache("de");
  vi.clearAllMocks();
});
it.each([
  ["de", "Klarwerk-Produktwissen"],
  ["en", "Klarwerk product knowledge"],
  ["nl", "Klarwerk-productkennis"],
])(
  "shows the private loader and pinned reader in %s without writing on navigation",
  async (lang, titel) => {
    setzeStufe2(true);
    await sprache(lang as "de" | "en" | "nl");
    const netz = ohneNetz({
      "/api/admin/produktwissen": {
        owner: "owner",
        stand: { sha: "digest", revision: 2, anzahl: 12, leser: ["reader"] },
        konten: [
          { id: "owner", name: "Fixture", email: "owner@fixture.test" },
          { id: "reader", name: "Reader", email: "reader@fixture.test" },
        ],
      },
    });
    const ui = montiere(adminHref("vorfuehrdaten", "produktwissen"));
    try {
      await beruhige();
      const pan = ui.container.querySelector('[data-testid="detail-produktwissen"]');
      expect(pan?.textContent).toContain(titel);
      expect(pan?.textContent).toContain("12");
      const boxes = pan?.querySelectorAll('input[type="checkbox"]') as NodeListOf<HTMLInputElement>;
      expect([...boxes].map((b) => [b.checked, b.disabled])).toEqual([
        [true, true],
        [true, false],
      ]);
      expect(netz.schreibend()).toEqual([]);
      const fragesek = pan?.querySelector("section[aria-label]");
      await klicke(fragesek?.querySelector("button") ?? null);
      const feld = fragesek?.querySelector("input");
      expect(feld).toBeTruthy();
      await tippe(feld ?? null, "Orchid calibration");
      const post = vi.spyOn(api, "post").mockResolvedValue({
        passage: {
          id: "orchid-1",
          version: 1,
          titel: "Orchid fixture",
          abschnitt: "Calibration",
          zitat: "Orbit calibration is purple.",
          autor: "Fixture Author",
        },
      });
      try {
        await klicke(fragesek?.querySelector("button[type=submit]") ?? null);
        expect(post).toHaveBeenCalledWith("/ask", {
          scope: "product-handbook",
          mode: "retrieval-only",
          locale: lang,
          question: "Orchid calibration",
        });
        expect(fragesek?.querySelector("blockquote")?.textContent).toBe(
          "Orbit calibration is purple.",
        );
        expect(fragesek?.textContent).toContain("Fixture Author");
        const url = new URL(fragesek?.querySelector("a")?.href ?? "about:blank");
        expect(url.pathname).toBe("/wissen/orchid-1");
        expect(url.searchParams.get("fassung")).toBe("1");
        expect(new URLSearchParams(url.hash.slice(1)).get("zitat")).toBe(
          "Orbit calibration is purple.",
        );
        expect(url.search).not.toContain("calibration");
      } finally {
        post.mockRestore();
      }
    } finally {
      abbauen(ui);
    }
  },
);

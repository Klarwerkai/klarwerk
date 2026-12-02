import { afterEach, expect, it, vi } from "vitest";
// @vitest-environment jsdom
import { act, createElement } from "../../apps/web/node_modules/react";
import { createRoot } from "../../apps/web/node_modules/react-dom/client";
import { endpoints } from "../../apps/web/src/api/endpoints";
import { ArtikelLesesprache } from "../../apps/web/src/components/ArtikelLesesprache";
import i18n from "../../apps/web/src/i18n";
import {
  rechtekontextGesehen,
  rechtekontextZuruecksetzen,
} from "../../apps/web/src/lib/rechtekontext";

afterEach(() => {
  vi.restoreAllMocks();
  rechtekontextZuruecksetzen();
});
it.each(["de", "en", "nl"] as const)(
  "offers the reading view in %s, displays plain text, and clears on rights change",
  async (lang) => {
    await i18n.changeLanguage(lang);
    const c = document.createElement("div");
    const root = createRoot(c);
    const original = "Guest Wi-Fi is separate.";
    const lesen = vi
      .spyOn(endpoints.ko, "leseuebersetzung")
      .mockImplementation(async (id, fassung, sprache, seite) => ({
        id,
        fassung,
        sprache,
        seite,
        seiten: 1,
        original: false,
        text: "<b>Translation</b>",
      }));
    const buttons = () => [...c.querySelectorAll("button")];
    const click = async (text: string) => {
      const b = buttons().find((e) => e.textContent === text);
      expect(b).toBeTruthy();
      await act(async () => {
        b?.click();
      });
    };
    try {
      await act(async () =>
        root.render(
          createElement(
            "main",
            null,
            createElement("article", null, original),
            createElement(ArtikelLesesprache, { koId: "guest", fassung: 2 }),
          ),
        ),
      );
      expect(lesen).not.toHaveBeenCalled();
      await click(i18n.t("begleiter.lesesprache.titel"));
      await click(i18n.t("begleiter.lesesprache.start"));
      expect(lesen).toHaveBeenCalledWith("guest", 2, lang, 1);
      expect(c.querySelector('[data-klara-lesart="uebersetzung"]')?.textContent).toContain(
        "<b>Translation</b>",
      );
      expect(c.querySelector("b")).toBeNull();
      expect(c.querySelector("article")?.textContent).toBe(original);
      await act(async () => {
        rechtekontextGesehen("first", 0);
        rechtekontextGesehen("revoked", 0);
      });
      expect(c.querySelector('[data-klara-lesart="uebersetzung"]')).toBeNull();
    } finally {
      await act(async () => root.unmount());
    }
  },
);

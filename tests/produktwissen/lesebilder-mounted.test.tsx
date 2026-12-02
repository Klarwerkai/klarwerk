import { afterEach, expect, it, vi } from "vitest";
// @vitest-environment jsdom
import {
  QueryClient,
  QueryClientProvider,
  focusManager,
} from "../../apps/web/node_modules/@tanstack/react-query";
import { act, createElement } from "../../apps/web/node_modules/react";
import { createRoot } from "../../apps/web/node_modules/react-dom/client";
import { BrowserRouter } from "../../apps/web/node_modules/react-router-dom";
import { api } from "../../apps/web/src/api/client";
import {
  HandbuchBilderleiste,
  HandbuchLesetext,
  HandbuchUebersicht,
} from "../../apps/web/src/components/bibliothek/HandbuchLesetext";
import i18n from "../../apps/web/src/i18n";
import { abbildung, png } from "./fixture";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
afterEach(() => vi.restoreAllMocks());

it.each([
  ["en", "Fig. 1.", "Handbook contents", "Screenshots"],
  ["de", "Abb. 1.", "Handbuchübersicht", "Screenshots"],
  ["nl", "Afb. 1.", "Inhoud van het handboek", "Schermafbeeldingen"],
])(
  "shows a caption at the right section, real table cells, intact source and handbook contents in %s",
  async (lang, prefix, contents, galleryTitle) => {
    const vorher = window.location.href;
    window.history.replaceState(null, "", "/wissen/pump#screenshots");
    await i18n.changeLanguage(lang);
    const get = vi
      .spyOn(api, "get")
      .mockImplementation(async (path) =>
        path.includes("lesebilder=")
          ? { figures: [{ ...abbildung, data: png }] }
          : { id: "overview" },
      );
    const mount = document.createElement("div");
    document.body.append(mount);
    const root = createRoot(mount);
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const code = "const check = a < b && b > c;\n  check();";
    const html =
      "<h2>Calibration</h2><table><thead><tr><th>Property</th><th>Value</th></tr></thead><tbody><tr><td>Distance</td><td>2 cm</td></tr></tbody></table><h3>Procedure</h3><pre>const check = a &lt; b &amp;&amp; b &gt; c;\n  check();</pre>";
    const htmlRender = (fassung: number) =>
      createElement(
        BrowserRouter,
        {},
        createElement(
          QueryClientProvider,
          { client },
          createElement(HandbuchUebersicht, { koId: "pump" }),
          createElement(HandbuchBilderleiste, { koId: "pump", fassung }),
          createElement(HandbuchLesetext, { html, koId: "pump", fassung }),
        ),
      );
    try {
      await act(async () => {
        root.render(htmlRender(1));
      });
      await vi.waitFor(async () => {
        await act(async () => {
          await new Promise((resolve) => setTimeout(resolve, 0));
        });
        expect(mount.querySelector("figure")).toBeTruthy();
      });
      const fig = mount.querySelector("figure");
      expect(fig?.querySelector("figcaption")?.textContent).toBe(`${prefix} ${abbildung.caption}`);
      expect(fig?.querySelector("img")?.alt).toBe(abbildung.alt);
      expect(fig?.querySelector("img")?.getAttribute("src")).toBe(`data:image/png;base64,${png}`);
      expect(fig?.previousElementSibling?.querySelector("h2")?.textContent).toBe("Calibration");
      expect(fig?.nextElementSibling?.querySelector("h3")?.textContent).toBe("Procedure");
      expect(mount.querySelector("[data-kw-lesehuelle] th")?.textContent).toBe("Property");
      expect(mount.querySelector("pre")?.textContent).toBe(code);
      expect(mount.querySelector("a")?.textContent).toBe(contents);
      expect(mount.querySelector("a")?.getAttribute("href")).toBe("/wissen/overview");
      const galerie = mount.querySelector<HTMLElement>("#screenshots");
      expect(galerie?.getAttribute("aria-label")).toBe(galleryTitle);
      expect(document.activeElement).toBe(galerie);
      const knopf = galerie?.querySelector("button");
      expect(knopf?.getAttribute("aria-label")).toContain(abbildung.alt);
      await act(async () => knopf?.click());
      const dialog = mount.querySelector("dialog[open]");
      expect(dialog?.querySelector("img")?.alt).toBe(abbildung.alt);
      expect(dialog?.querySelector("figcaption")?.textContent).toBe(abbildung.caption);
      await act(async () => {
        window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
      });
      expect(mount.querySelector("dialog[open]")).toBeNull();
      await act(async () => {
        root.render(htmlRender(2));
      });
      expect(mount.querySelector("figure")).toBeNull();
      expect(mount.querySelector("#screenshots")).toBeNull();
      expect(get).not.toHaveBeenCalledWith(expect.stringContaining("fassung=2"));
    } finally {
      await act(async () => {
        root.unmount();
      });
      client.clear();
      mount.remove();
      window.history.replaceState(null, "", vorher);
    }
  },
);

it("removes the previous picture and contents link after a failed focus refetch following reader revocation", async () => {
  let erlaubt = true;
  vi.spyOn(api, "get").mockImplementation(async (path) => {
    if (!erlaubt) throw new Error("404");
    return path.includes("lesebilder=")
      ? { figures: [{ ...abbildung, data: png }] }
      : { id: "overview" };
  });
  const mount = document.createElement("div");
  const root = createRoot(mount);
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Number.POSITIVE_INFINITY } },
  });
  try {
    await act(async () => {
      root.render(
        createElement(
          BrowserRouter,
          {},
          createElement(
            QueryClientProvider,
            { client },
            createElement(HandbuchUebersicht, { koId: "pump" }),
            createElement(HandbuchBilderleiste, { koId: "pump", fassung: 1 }),
            createElement(HandbuchLesetext, {
              html: "<h2>Calibration</h2>",
              koId: "pump",
              fassung: 1,
            }),
          ),
        ),
      );
    });
    await vi.waitFor(async () => {
      await act(async () => {
        await new Promise((r) => setTimeout(r, 0));
      });
      expect(mount.querySelector("img")).toBeTruthy();
      expect(mount.querySelector("a")).toBeTruthy();
    });
    await act(async () => {
      mount.querySelector<HTMLButtonElement>("#screenshots button")?.click();
    });
    expect(mount.querySelector("dialog[open]")).toBeTruthy();
    erlaubt = false;
    await act(async () => {
      focusManager.setFocused(false);
      focusManager.setFocused(true);
    });
    await vi.waitFor(async () => {
      await act(async () => {
        await new Promise((r) => setTimeout(r, 0));
      });
      const queries = client.getQueryCache().getAll();
      expect(queries).toHaveLength(2);
      expect(queries.every((q) => q.state.status === "error" && q.state.data !== undefined)).toBe(
        true,
      );
      expect(mount.querySelector("img")).toBeNull();
      expect(mount.querySelector("dialog[open]")).toBeNull();
      expect(mount.querySelector("#screenshots")).toBeNull();
      expect(mount.querySelector("a")).toBeNull();
    });
  } finally {
    await act(async () => {
      root.unmount();
    });
    focusManager.setFocused(undefined);
    client.clear();
  }
});

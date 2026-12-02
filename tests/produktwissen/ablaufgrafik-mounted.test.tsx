// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import {
  QueryClient,
  QueryClientProvider,
} from "../../apps/web/node_modules/@tanstack/react-query";
import { act, createElement } from "../../apps/web/node_modules/react";
import { createRoot } from "../../apps/web/node_modules/react-dom/client";
import { BrowserRouter } from "../../apps/web/node_modules/react-router-dom";
import { api } from "../../apps/web/src/api/client";
import {
  HandbuchBilderleiste,
  HandbuchLesetext,
} from "../../apps/web/src/components/bibliothek/HandbuchLesetext";
import i18n from "../../apps/web/src/i18n";
import { flow } from "./fixture";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
afterEach(() => vi.restoreAllMocks());

it.each([
  ["de", "Geplant", "Prüfprotokoll", "Vom Satz zur geprüften Quelle"],
  ["en", "Planned", "Test record", "From passage to approved source"],
  ["nl", "Gepland", "Meetrapport", "Van passage naar goedgekeurde bron"],
])(
  "shows the catalogue status and a keyboard-navigable path in %s only for the bound edition",
  async (locale, status, result, name) => {
    await i18n.changeLanguage(locale);
    const path = { word: "Capture", review: "Approval", source: "Comparison" };
    const fieldReview = { state: "planned", note: "A new calibration workflow is planned." };
    vi.spyOn(api, "get").mockResolvedValue({ figures: [], flows: [flow], path, fieldReview });
    const mount = document.createElement("div");
    document.body.append(mount);
    const root = createRoot(mount);
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const render = (fassung: number) =>
      root.render(
        createElement(
          BrowserRouter,
          {},
          createElement(
            QueryClientProvider,
            { client },
            createElement(HandbuchBilderleiste, { koId: "fixture", fassung }),
            createElement(HandbuchLesetext, {
              html: "<h2>Capture</h2><p>First.</p><h2>Approval</h2><p>Second.</p><h2>Comparison</h2><p>Third.</p>",
              koId: "fixture",
              fassung,
            }),
          ),
        ),
      );
    try {
      await act(async () => render(1));
      await vi.waitFor(async () => {
        await act(async () => {
          await new Promise((resolve) => setTimeout(resolve, 0));
        });
        expect(mount.querySelector(".handbuch-ablauf")?.textContent).toContain(result);
      });
      expect(mount.querySelector(".handbuch-pruefstand summary")?.textContent).toContain(status);
      expect(mount.querySelector(".handbuch-pruefstand p")?.textContent).toBe(fieldReview.note);
      expect(mount.querySelector("#screenshots")).toBeNull();
      const nav = mount.querySelector(`nav[aria-label="${name}"]`);
      const stations = Array.from(nav?.querySelectorAll<HTMLButtonElement>("button") ?? []);
      expect(stations).toHaveLength(3);
      for (const [index, station] of stations.entries()) {
        await act(async () => station.click());
        expect(document.activeElement?.textContent).toBe(Object.values(path)[index]);
      }
      await act(async () => render(2));
      expect(mount.querySelector(".handbuch-ablauf")).toBeNull();
      expect(mount.querySelector(".handbuch-pruefstand")).toBeNull();
      expect(mount.querySelector(".prose-kw h2")?.textContent).toBe("Capture");
    } finally {
      await act(async () => root.unmount());
      client.clear();
      mount.remove();
    }
  },
);

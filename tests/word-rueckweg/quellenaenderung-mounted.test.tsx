import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import {
  QueryClient,
  QueryClientProvider,
} from "../../apps/web/node_modules/@tanstack/react-query";
// @vitest-environment jsdom
import { act, createElement } from "../../apps/web/node_modules/react";
import { createRoot } from "../../apps/web/node_modules/react-dom/client";
import { api } from "../../apps/web/src/api/client";
import { WordChecklistReview } from "../../apps/web/src/components/WordChecklistReview";
import i18n from "../../apps/web/src/i18n";

beforeAll(() => vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true));
afterAll(() => vi.unstubAllGlobals());
afterEach(() => vi.restoreAllMocks());

describe("linked checklists in the source review", () => {
  it.each([
    [
      "de",
      "Als zusätzlichen Prüfschritt bestätigen",
      "Private Word-Checkliste",
      "Diese Freigabe betrifft Word-Checklisten",
    ],
    [
      "en",
      "Confirm as an additional check",
      "Private Word checklist",
      "Word checklists affected by this approval",
    ],
    [
      "nl",
      "Bevestig als extra controlestap",
      "Privéchecklist in Word",
      "Deze goedkeuring raakt Word-checklists",
    ],
  ])(
    "%s · reviewer can identify both the shared and private uses and confirm the actual source sentence",
    async (locale, label, privateLabel, affected) => {
      await i18n.changeLanguage(locale);
      const quote = "Verify separation again with a second guest device.";
      let selected: string | null = null;
      vi.spyOn(api, "get").mockImplementation(async () => ({
        sourceVersion: 2,
        checklists: [
          {
            id: "source-passage",
            titles: ["Gast-WLAN-Checkliste"],
            privateUse: true,
            confirmed: selected !== null,
            revision: selected ? 1 : 0,
            fromVersion: 1,
            oldQuote: "Verify separation.",
            candidates: [quote],
            suggested: quote,
            selected,
            mode: "add",
          },
        ],
      }));
      const save = vi.spyOn(api, "post").mockImplementation(async () => {
        selected = quote;
        return { revision: 1 };
      });
      const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
      const host = document.createElement("div");
      const root = createRoot(host);
      try {
        await act(async () => {
          root.render(
            createElement(
              QueryClientProvider,
              { client },
              createElement(WordChecklistReview, { koId: "wifi", version: 2 }),
            ),
          );
        });
        await act(async () => {
          await new Promise((r) => setTimeout(r, 12));
        });
        expect(host.textContent).toContain(privateLabel);
        expect(host.textContent).toContain("Gast-WLAN-Checkliste");
        expect(host.textContent).toContain(quote);
        const button = [...host.querySelectorAll("button")].find((b) => b.textContent === label);
        expect(button).toBeDefined();
        await act(async () => {
          button?.click();
          await new Promise((r) => setTimeout(r, 12));
        });
        expect(save).toHaveBeenCalledWith("/kos/wifi/word-checklisten", {
          impactId: "source-passage",
          sourceVersion: 2,
          revision: 0,
          quote,
          mode: "add",
        });
        expect(host.textContent).toContain(affected);
      } finally {
        await act(async () => root.unmount());
        client.clear();
      }
    },
  );
});

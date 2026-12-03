// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import type { KoAttachment } from "../api/types";
import { altbestandMitBildern, hatBibliotheksbilder } from "./bibliotheksbilder";
import { PRODUKTWISSEN_SPACE } from "./produktwissen";

describe("image indication in the library", () => {
  const row = { id: "notice", version: 1 };
  const none = new Set<string>();
  const noLegacy = new Map<string, number>();
  const file = (mime: string): KoAttachment => ({
    id: "1",
    name: "source",
    mime,
    author: "author",
    at: "today",
  });

  it("recognises indexed inline pictures including captions with no image id", () => {
    expect(
      hatBibliotheksbilder(
        { ...row, bildInhalte: [{ imageId: null, inhaltskennung: null }] },
        noLegacy,
        none,
      ),
    ).toBe(true);
    expect(hatBibliotheksbilder({ ...row, bildInhalte: [] }, noLegacy, none)).toBe(false);
  });

  it("distinguishes an image attachment from a document", () => {
    expect(
      hatBibliotheksbilder({ ...row, attachments: [file("image/jpeg")] }, noLegacy, none),
    ).toBe(true);
    expect(
      hatBibliotheksbilder({ ...row, attachments: [file("application/pdf")] }, noLegacy, none),
    ).toBe(false);
  });

  it("uses a real image in a legacy body only on the matching version", () => {
    const old = altbestandMitBildern([
      { ...row, bodyHtml: '<p>Figure</p><img src="/api/objects/legacy-image/raw" alt="">' },
      { id: "plain", version: 1, bodyHtml: "<p>&lt;img src=x&gt;</p>" },
    ]);
    expect([...old]).toEqual([["notice", 1]]);
    expect(hatBibliotheksbilder(row, old, none)).toBe(true);
    expect(hatBibliotheksbilder({ ...row, version: 2 }, old, none)).toBe(false);
    expect(hatBibliotheksbilder({ ...row, bildInhalte: [] }, old, none)).toBe(false);
  });

  it("accepts a signed screenshot only for a visible handbook edition", () => {
    const article = { ...row, spaceId: PRODUKTWISSEN_SPACE };
    const visible = new Set([row.id]);
    expect(hatBibliotheksbilder(article, noLegacy, visible)).toBe(true);
    expect(hatBibliotheksbilder(article, noLegacy, none)).toBe(false);
    expect(hatBibliotheksbilder({ ...article, version: 2 }, noLegacy, visible)).toBe(false);
    expect(hatBibliotheksbilder(row, noLegacy, visible)).toBe(false);
  });
});

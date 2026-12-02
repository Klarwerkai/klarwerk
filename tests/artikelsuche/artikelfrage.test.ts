import { describe, expect, it } from "vitest";
import { artikelThema } from "../../apps/web/src/lib/artikelfrage";

describe("recognising a request for library links in all clients", () => {
  it.each([
    "hast du artikel bezueglich ocr",
    "Do you have any articles about OCR?",
    "Heb je artikelen over OCR?",
    "Hast du OCR-Artikel?",
    "Do you have OCR articles?",
    "Heb je OCR-artikelen?",
    "Welche Artikel behandeln OCR?",
    "Which articles cover OCR?",
    "Welke artikelen gaan over OCR?",
    "Kannst du mir alle Artikel zu OCR zeigen?",
    "Kun je de artikelen over OCR laten zien?",
  ])("extracts only the requested topic from %s", (question) => {
    expect(artikelThema(question)?.toLowerCase()).toBe("ocr");
  });
  it.each(["Liste alle Artikel", "Show me all articles", "Toon alle artikelen"])(
    "keeps an explicit unfiltered list: %s",
    (question) => {
      expect(artikelThema(question)).toBe("");
    },
  );
  it.each([
    "What is in this article?",
    "What does it say in the OCR article?",
    "Which network is mentioned in this article?",
    "Was sagt der Artikel über OCR?",
    "Wat staat er in dit artikel?",
    "Is this passage correct?",
    "I wrote three articles",
  ])("preserves ordinary questions: %s", (question) => {
    expect(artikelThema(question)).toBeNull();
  });
  it("preserves a multiword topic and a technical acronym", () => {
    expect(artikelThema("Please show me articles on guest Wi-Fi")).toBe("guest Wi-Fi");
    expect(artikelThema("IoT articles")).toBe("IoT");
  });
});

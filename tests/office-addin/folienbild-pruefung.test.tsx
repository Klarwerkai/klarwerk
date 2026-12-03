// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { bildpassagen, eingebettetesBild } from "../../apps/web/src/lib/folienbild";
import type { OcrWort } from "../../apps/web/src/lib/ocr";

function line(text: string, y: number, xHeight = 17): OcrWort[] {
  return text.split(" ").map((word, i) => ({
    text: word,
    confidence: 94,
    bbox: { x0: 10 + i * 58, x1: 55 + i * 58, y0: y, y1: y + xHeight },
  }));
}

describe("PowerPoint · korrekt gebundener Bildtext", () => {
  it.each([
    ["de", "Im Gastnetz ist der Zugang", "nicht erlaubt."],
    ["en", "The staff network is off limits to devices", "using the guest Wi-Fi."],
    ["nl", "Het personeelsnetwerk blijft afgesloten voor", "apparaten op het gastnetwerk."],
  ])(
    "%s · bindet die vollständige Aussage und markiert beide tatsächlichen Bildzeilen",
    (_lang, first, next) => {
      const start = line(first, 90);
      // Ein kleines Schlusswort verkürzt den vorigen Zeilenrahmen nicht.
      const last = start[start.length - 1];
      if (last?.bbox) last.bbox.y0 += 8;
      const words = [...line("Cedar Quay", 8), ...start, ...line(next, 121)];
      const result = bildpassagen(
        { status: "success", text: `Cedar Quay\n\n${first}\n${next}`, woerter: words },
        900,
        200,
      );
      expect(result.map((p) => p.text)).toEqual(["Cedar Quay", `${first} ${next}`]);
      expect(result[1]?.zeilen).toHaveLength(2);
      expect(result[1]?.zeilen.map((z) => z.y0)).toEqual([90, 121]);
      expect(result[1]?.lesbar).toBe(true);
    },
  );

  it("verwirft fehlende Wörter und Koordinaten und macht eine instabile Negation unlesbar", () => {
    const text = "Visitors must not enter.";
    const words = line(text, 20);
    const read = (woerter: OcrWort[]) =>
      bildpassagen({ status: "success", text, woerter }, 400, 100);
    expect(read(words.filter((w) => w.text !== "not"))).toEqual([]);
    expect(
      read(words.map((w) => (w.text === "not" ? { text: w.text, confidence: w.confidence } : w))),
    ).toEqual([]);
    expect(
      read(words.map((w) => (w.text === "not" ? { ...w, abweichend: true } : w)))[0]?.lesbar,
    ).toBe(false);
    expect(
      read(words.map((w) => (w.text === "not" ? { ...w, confidence: 53 } : w)))[0]?.lesbar,
    ).toBe(false);
    expect(read([])).toEqual([]);
  });

  it("lässt getrennte vollständige Aussagen zusammen mit ihrer eigenen Position wählen", () => {
    const words = [...line("First statement.", 10), ...line("Second statement.", 40)];
    expect(
      bildpassagen(
        { status: "success", text: "First statement.\nSecond statement.", woerter: words },
        400,
        100,
      ),
    ).toEqual([
      { text: "First statement.", zeilen: [{ x0: 10, x1: 113, y0: 10, y1: 27 }], lesbar: true },
      { text: "Second statement.", zeilen: [{ x0: 10, x1: 113, y0: 40, y1: 57 }], lesbar: true },
    ]);
  });
});

const P = "http://schemas.openxmlformats.org/presentationml/2006/main";
const A = "http://schemas.openxmlformats.org/drawingml/2006/main";
const R = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const PKG = "http://schemas.openxmlformats.org/package/2006/relationships";
const xml = (s: string) => new TextEncoder().encode(s);
const rel = (id: string, target: string, type: string, extra = "") =>
  xml(
    `<Relationships xmlns="${PKG}"><Relationship Id="${id}" Target="${target}" Type="${R}/${type}" ${extra}/></Relationships>`,
  );
function fixture(crop = "", effect = "", external = false) {
  return {
    "ppt/presentation.xml": xml(
      `<p:presentation xmlns:p="${P}" xmlns:r="${R}"><p:sldIdLst><p:sldId id="258" r:id="r4"/></p:sldIdLst></p:presentation>`,
    ),
    "ppt/_rels/presentation.xml.rels": rel("r4", "slides/slide13.xml", "slide"),
    "ppt/slides/slide13.xml": xml(
      `<p:sld xmlns:p="${P}" xmlns:a="${A}" xmlns:r="${R}"><p:cSld><p:spTree><p:pic><p:nvPicPr><p:cNvPr name="Notice" id="2" descr="unrelated alternative text"/></p:nvPicPr><p:blipFill><a:blip r:embed="pic"/>${crop}<a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr>${effect}<a:prstGeom prst="rect"/></p:spPr></p:pic></p:spTree></p:cSld></p:sld>`,
    ),
    "ppt/slides/_rels/slide13.xml.rels": rel(
      "pic",
      "../media/notice.png",
      "image",
      external ? 'TargetMode="External"' : "",
    ),
    "ppt/media/notice.png": new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]),
  };
}
describe("PowerPoint bis API 1.9 · originale unbeschnittene Bilddatei", () => {
  it("bindet Slide-ID und Bildform über interne Beziehungen, unabhängig von Folienreihenfolge und Namen anderer Folien", () => {
    const read = eingebettetesBild(fixture(), "258", "2", "Notice");
    expect(eingebettetesBild(fixture(), "258#native", "2#native", "Notice").type).toBe("image/png");
    expect(read.type).toBe("image/png");
    expect(read.size).toBe(8);
    expect(() => eingebettetesBild(fixture(), "13", "2", "Notice")).toThrow();
    expect(() => eingebettetesBild(fixture(), "258", "8", "Notice")).toThrow();
    expect(() => eingebettetesBild(fixture(), "258", "2", "Other picture")).toThrow();
  });
  it("verwirft ausgeblendeten Bildinhalt, Masken, Drehung und externe Bildbeziehungen", () => {
    for (const files of [
      fixture('<a:srcRect l="30000"/>'),
      fixture("", '<a:xfrm rot="1000"/>'),
      fixture("", "<a:custGeom/>"),
      fixture("", "", true),
    ]) {
      expect(() => eingebettetesBild(files, "258", "2", "Notice")).toThrow();
    }
  });
});

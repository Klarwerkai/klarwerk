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
      const words = [...line("Cedar Quay", 8, 11), ...start, ...line(next, 121)];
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

  it.each([
    ["de", "Geräte im 2.", "Stock dürfen das Mitarbeiternetz nicht erreichen."],
    ["de", "Gastgeräte dürfen z. B.", "Drucker nur nach Freigabe erreichen."],
    ["de", "Hotelgäste dürfen die", "Drucker im Mitarbeiternetz nicht nutzen."],
    ["en", "Guests may, e.g.", "after office hours, use the internal staff network."],
    ["en", "Only Dr. A.", "Jansen may authorize guest access."],
    ["en", "Guests must not", "Access the internal staff network."],
    ["nl", "Dit geldt bijv.", "alleen tijdens kantooruren voor het gastnetwerk."],
    ["nl", "Afdeling B.", "Jansen mag dit apparaat niet gebruiken."],
    ["nl", "Bezoekers mogen niet", "Printen via het personeelsnetwerk."],
    ["en", "Limit access to 3.", "5 hours per day."],
    ["de", "Die Grenze ist 2", ". 5 Stunden pro Tag."],
  ])("%s · behält Abkürzungen und Geltungsbereich zusammen: %s / %s", (_lang, first, next) => {
    const text = `${first}\n${next}`;
    const result = bildpassagen(
      {
        status: "success",
        text,
        woerter: [...line(first, 20), ...line(next, 135)],
      },
      1400,
      200,
    );
    expect(result.map((p) => p.text)).toEqual([`${first} ${next}`]);
    expect(result[0]?.zeilen.map((z) => z.y0)).toEqual([20, 135]);
  });

  it.each([
    ["de", "Geräte im 2. Stock sind gesperrt.", "Die Regel gilt für Gäste."],
    ["en", "Ask J. Carter for access.", "Guests must stay on the guest network."],
    ["nl", "Dit geldt bijv. op vrijdag.", "Bezoekers blijven op het gastnetwerk."],
  ])(
    "%s · unterscheidet zwei echte Sätze auf derselben und auf getrennten Zeilen",
    (_lang, a, b) => {
      for (const words of [line(`${a} ${b}`, 10), [...line(a, 10), ...line(b, 45)]]) {
        const result = bildpassagen(
          { status: "success", text: `${a} ${b}`, woerter: words },
          1600,
          150,
        );
        expect(result.map((p) => p.text)).toEqual([a, b]);
        expect(result.map((p) => p.lesbar)).toEqual([true, true]);
      }
    },
  );

  it("bindet eine unsichere Lesung an den ganzen Satz und verlangt gültige Konfidenz und Bildmaße", () => {
    const text = "Guests must not\nAccess the internal network.";
    const words = [...line("Guests must not", 5), ...line("Access the internal network.", 120)];
    for (const confidence of [undefined, null, Number.NaN, -1, 74, 101, Number.POSITIVE_INFINITY]) {
      const uncertain = words.map((w) =>
        w.text === "not" ? { ...w, confidence: confidence as number } : w,
      );
      const result = bildpassagen({ status: "success", text, woerter: uncertain }, 600, 160);
      expect(result.map((p) => [p.text, p.lesbar])).toEqual([[text.replace("\n", " "), false]]);
    }
    const result = { status: "success" as const, text, woerter: words };
    expect(bildpassagen(result, Number.NaN, 160)).toEqual([]);
    expect(bildpassagen(result, 600, Number.POSITIVE_INFINITY)).toEqual([]);
  });

  it.each(["The staff network", "The Staff Network"])(
    "markiert nur die vollständige Aussage; auch %s kann ein Satzanfang sein",
    (start) => {
      const withMargin = (words: OcrWort[], offset: number) =>
        words.map((w) => {
          const box = w.bbox;
          if (!box) throw Error("missing fixture geometry");
          return { ...w, bbox: { ...box, x0: box.x0 + offset, x1: box.x1 + offset } };
        });
      const body = [...line(start, 329, 51), ...line("Is reserved for staff.", 490, 31)];
      const label = [
        ...withMargin(line("Cedar Quay", 99, 46), 115),
        ...withMargin(line("Guest Wi-Fi", 155, 43), 118),
      ];
      const read = (words: OcrWort[]) =>
        bildpassagen(
          {
            status: "success",
            text: words.map((w) => w.text).join(" "),
            woerter: words,
          },
          1200,
          900,
        );
      const headed = read([...label, ...body]);
      expect(headed.map((p) => p.text)).toEqual([
        "Cedar Quay Guest Wi-Fi",
        `${start} Is reserved for staff.`,
      ]);
      expect(headed[1]?.zeilen.map((z) => z.y0)).toEqual([329, 490]);
      const unheaded = read(body);
      expect(unheaded.map((p) => p.text)).toEqual([`${start} Is reserved for staff.`]);
      expect(unheaded[0]?.zeilen.map((z) => z.y0)).toEqual([329, 490]);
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

import { runImageOcr } from "./files";
import type { OcrResult, OcrWort } from "./ocr";
import { PPTX_MAX_IMAGE_BYTES, budgetedPptxUnzip } from "./pptx";

const P = "http://schemas.openxmlformats.org/presentationml/2006/main";
const A = "http://schemas.openxmlformats.org/drawingml/2006/main";
const R = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const PKG = "http://schemas.openxmlformats.org/package/2006/relationships";

type Box = NonNullable<OcrWort["bbox"]>;
export interface Bildpassage {
  text: string;
  zeilen: Box[];
  lesbar: boolean;
}

function xml(files: Record<string, Uint8Array>, path: string): Element {
  const bytes = files[path];
  if (!bytes) throw Error("missing part");
  const document = new DOMParser().parseFromString(
    new TextDecoder().decode(bytes),
    "application/xml",
  );
  if (document.doctype || document.querySelector("parsererror")) throw Error("invalid part");
  return document.documentElement;
}

function einzeln<T>(items: T[]): T {
  const item = items[0];
  if (items.length !== 1 || item === undefined) throw Error("ambiguous part");
  return item;
}

function kinder(el: Element, ns: string, name: string) {
  return Array.from(el.children).filter((c) => c.namespaceURI === ns && c.localName === name);
}

function teil(files: Record<string, Uint8Array>, base: string, rid: string | null, kind: string) {
  const slash = base.lastIndexOf("/");
  const rels = xml(files, `${base.slice(0, slash)}/_rels/${base.slice(slash + 1)}.rels`);
  if (!rid || rels.namespaceURI !== PKG || rels.localName !== "Relationships")
    throw Error("missing relationship");
  const rel = einzeln(
    kinder(rels, PKG, "Relationship").filter((r) => r.getAttribute("Id") === rid),
  );
  const target = rel.getAttribute("Target");
  if (
    !target ||
    rel.getAttribute("TargetMode") === "External" ||
    rel.getAttribute("Type") !== `${R}/${kind}` ||
    !/^[\w. /-]+$/.test(target) ||
    target.startsWith("//")
  )
    throw Error("unusable relationship");
  const path = new URL(target, `https://package.invalid/${base}`).pathname.slice(1);
  if (!Object.hasOwn(files, path)) throw Error("missing target");
  return path;
}

/** Older PowerPoint hosts give us selected shape IDs and the file, but cannot export a shape.
 * Read just that plain, untransformed picture. A cropped picture must never expose hidden pixels. */
export function eingebettetesBild(
  files: Record<string, Uint8Array>,
  slideId: string,
  shapeId: string,
  name: string,
): Blob {
  const presentation = xml(files, "ppt/presentation.xml");
  const list = einzeln(kinder(presentation, P, "sldIdLst"));
  // Some PowerPoint hosts append a host-specific suffix to a numeric OOXML ID
  // (e.g. "258#..."). Never substitute a slide number or a guessed name.
  const xmlId = (id: string) => /^(\d+)(?:#.+)?$/.exec(id)?.[1] ?? null;
  const nativeSlideId = xmlId(slideId);
  const nativeShapeId = xmlId(shapeId);
  if (!nativeSlideId || !nativeShapeId) throw Error("unbound selection");
  const slide = einzeln(
    kinder(list, P, "sldId").filter((s) => s.getAttribute("id") === nativeSlideId),
  );
  const slidePath = teil(files, "ppt/presentation.xml", slide.getAttributeNS(R, "id"), "slide");
  if (!/^ppt\/slides\/slide\d+\.xml$/.test(slidePath)) throw Error("unexpected slide");
  const shapeTree = einzeln(kinder(einzeln(kinder(xml(files, slidePath), P, "cSld")), P, "spTree"));
  const pic = einzeln(
    kinder(shapeTree, P, "pic").filter((p) => {
      const nv = kinder(p, P, "nvPicPr").flatMap((n) => kinder(n, P, "cNvPr"));
      return (
        nv.length === 1 &&
        nv[0]?.getAttribute("id") === nativeShapeId &&
        nv[0].getAttribute("name") === name
      );
    }),
  );
  const fill = einzeln(kinder(pic, P, "blipFill"));
  const blip = einzeln(kinder(fill, A, "blip"));
  const prop = einzeln(kinder(pic, P, "spPr"));
  const transform = kinder(prop, A, "xfrm");
  const cut = kinder(fill, A, "srcRect").some((r) =>
    Array.from(r.attributes).some((a) => Number(a.value) !== 0),
  );
  const altered = transform.some((t) =>
    ["rot", "flipH", "flipV"].some((attr) => ![null, "0", "false"].includes(t.getAttribute(attr))),
  );
  const stretch = kinder(fill, A, "stretch");
  const masked = Array.from(prop.children).some(
    (c) =>
      c.namespaceURI !== A ||
      !(
        c.localName === "xfrm" ||
        (c.localName === "prstGeom" && c.getAttribute("prst") === "rect")
      ),
  );
  // Office routinely writes useLocalDpi when it inserts a PNG. Other extensions
  // can replace or mask the visual (e.g. SVG or an edited original); only accept
  // this known metadata on hosts which cannot render the selected shape.
  const extensions = kinder(blip, A, "extLst").flatMap((list) => Array.from(list.children));
  const unknownBlipExtension = extensions.some(
    (ext) =>
      ext.namespaceURI !== A ||
      ext.localName !== "ext" ||
      Array.from(ext.children).some(
        (entry) =>
          entry.namespaceURI !== "http://schemas.microsoft.com/office/drawing/2010/main" ||
          entry.localName !== "useLocalDpi",
      ),
  );
  const unknownFill = Array.from(fill.children).some(
    (c) => c.namespaceURI !== A || !["blip", "srcRect", "stretch"].includes(c.localName),
  );
  const styled = kinder(pic, P, "style").length !== 0;
  if (
    unknownBlipExtension ||
    unknownFill ||
    styled ||
    cut ||
    altered ||
    masked ||
    blip.hasAttributeNS(R, "link") ||
    kinder(fill, A, "tile").length ||
    stretch.length !== 1 ||
    stretch
      .flatMap((s) => kinder(s, A, "fillRect"))
      .some((r) => Array.from(r.attributes).some((a) => Number(a.value) !== 0)) ||
    Array.from(blip.children).some((c) => c.namespaceURI !== A || c.localName !== "extLst")
  )
    throw Error("picture requires rendered export");
  const media = teil(files, slidePath, blip.getAttributeNS(R, "embed"), "image");
  const bytes = files[media];
  if (!bytes || !/^ppt\/media\/[^/]+$/.test(media) || bytes.length > PPTX_MAX_IMAGE_BYTES)
    throw Error("unusable image");
  const png = [137, 80, 78, 71, 13, 10, 26, 10].every((v, i) => bytes[i] === v);
  const jpeg = bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255;
  if (!png && !jpeg) throw Error("unsupported image");
  return new Blob([new Uint8Array(bytes)], { type: png ? "image/png" : "image/jpeg" });
}

export async function bildAusDatei(
  parts: ArrayLike<number>[],
  slideId: string,
  shapeId: string,
  name: string,
) {
  const bytes = new Uint8Array(parts.reduce((sum, p) => sum + p.length, 0));
  let offset = 0;
  for (const part of parts) {
    bytes.set(part, offset);
    offset += part.length;
  }
  const files = budgetedPptxUnzip(await import("fflate"))(bytes);
  return eingebettetesBild(files, slideId, shapeId, name);
}

function rahmen(boxes: Box[]): Box {
  return {
    x0: Math.min(...boxes.map((b) => b.x0)),
    y0: Math.min(...boxes.map((b) => b.y0)),
    x1: Math.max(...boxes.map((b) => b.x1)),
    y1: Math.max(...boxes.map((b) => b.y1)),
  };
}

function sicheresSatzende(links: string, rechts: string): boolean {
  const ende = links.replace(/["'”’»«)\]]+$/u, "");
  const anfang = rechts.replace(/^["'“‘„«»(\[]+/u, "");
  if (!/^\p{Lu}/u.test(anfang)) return false;
  if (/[!?]$/u.test(ende)) return true;
  if (!ende.endsWith(".") || /(?:\.{2,}|…)\.?$/u.test(ende)) return false;
  const wort = ende.match(/[\p{L}\p{M}\p{N}.]+$/u)?.[0];
  // A number with a dot can be an ordinal or part of a decimal. Initials, dotted
  // abbreviations and a detached full stop are equally ambiguous, even before a name.
  if (!wort || wort === "." || /\d|\..+\.|^\p{L}\.$/u.test(wort)) return false;
  return !/^(?:bzw|bspw|ca|usw|ggf|inkl|exkl|vgl|nr|abb|abs|kap|dr|prof|hr|fr|str|mr|mrs|ms|sr|jr|st|etc|vs|approx|fig|vol|no|incl|excl|bijv|bv|enz|evt|resp|blz|afd)\.$/iu.test(
    wort,
  );
}

// Only an initial group of name-like labels with distinct typography can be a
// heading. Wrapping a clause in a text box (even across a large gap) keeps its scope.
function titelgruppe(text: string): boolean {
  const words = text.split(/\s+/u);
  return (
    words.length <= 6 &&
    words.every((word) => /^\p{Lu}[\p{L}\p{M}\p{N}-]*$/u.test(word)) &&
    !/^(?:the|a|an|this|that|these|those|it|we|you|they|der|die|das|ein|eine|dies\w*|wir|sie|de|het|een|dit|dat|deze|wij|zij)\b/iu.test(
      text,
    ) &&
    !/\b(?:if|unless|except|not|never|only|may|must|can|without|wenn|falls|ausser|außer|nur|nicht|kein\w*|darf|dürfen|ohne|als|tenzij|behalve|enkel|alleen|niet|geen|mag|mogen|zonder)\b/iu.test(
      text,
    )
  );
}

export function bildpassagen(result: OcrResult, width: number, height: number): Bildpassage[] {
  const words = (result.woerter ?? []).filter((w) => w.text.trim());
  if (
    result.status !== "success" ||
    !words.length ||
    words.length > 700 ||
    !Number.isFinite(width) ||
    !Number.isFinite(height) ||
    width <= 0 ||
    height <= 0
  )
    return [];
  // Bind the layout to the engine's full text. Dropped words (including a negation) invalidate the reading.
  const norm = (s: string) => s.replace(/\s/gu, "");
  if (norm(words.map((w) => w.text).join("")) !== norm(result.text)) return [];
  const passages: Bildpassage[] = [];
  let passage: Bildpassage = { text: "", zeilen: [], lesbar: true };
  let line: Box[] = [];
  let previous: Box | null = null;
  function endLine() {
    if (line.length) passage.zeilen.push(rahmen(line));
    line = [];
  }
  function finish() {
    endLine();
    if (passage.text) passages.push(passage);
    passage = { text: "", zeilen: [], lesbar: true };
  }
  for (const word of words) {
    const b = word.bbox;
    if (
      !b ||
      ![b.x0, b.y0, b.x1, b.y1].every(Number.isFinite) ||
      b.x0 < 0 ||
      b.y0 < 0 ||
      b.x1 > width ||
      b.y1 > height ||
      b.x1 <= b.x0 ||
      b.y1 <= b.y0
    )
      return [];
    const sicher =
      Number.isFinite(word.confidence) &&
      word.confidence >= 75 &&
      word.confidence <= 100 &&
      !word.abweichend;
    if (previous) {
      const satzende = passage.lesbar && sicher && sicheresSatzende(passage.text, word.text);
      const overlap = Math.min(previous.y1, b.y1) - Math.max(previous.y0, b.y0);
      if (overlap < 0.22 * Math.min(previous.y1 - previous.y0, b.y1 - b.y0) || b.x1 < previous.x0) {
        // Use the entire previous line (the final glyph may be a short "s" or a dot).
        // Spacing alone never detaches a continuation or a negation from its sentence.
        const last = rahmen(line.length ? line : [previous]);
        const heights = [last.y1 - last.y0, b.y1 - b.y0];
        const scale = Math.max(...heights);
        // A multi-line label can have the same measured glyph height as the body;
        // its shared left margin and the outdent into the body also distinguish it.
        const labelMargin =
          passage.zeilen.length > 0 &&
          passage.zeilen.every((l) => Math.abs(l.x0 - last.x0) <= scale / 2) &&
          last.x0 - b.x0 > 1.5 * scale;
        const heading =
          passages.length === 0 &&
          passage.lesbar &&
          sicher &&
          /^\p{Lu}/u.test(word.text) &&
          b.y0 - last.y1 > 1.65 * scale &&
          (scale >= 1.35 * Math.min(...heights) || labelMargin) &&
          titelgruppe(passage.text);
        if (satzende || heading) finish();
        else endLine();
      } else if (satzende) finish();
    }
    passage.text += (passage.text ? " " : "") + word.text.trim();
    passage.lesbar &&= sicher;
    line.push(b);
    previous = b;
  }
  finish();
  return passages;
}

export async function liesBild(url: string, width: number, height: number) {
  if (width <= 0 || height <= 0 || width * height > 24_000_000) return [];
  const result = await runImageOcr(url);
  if (result.status !== "success") throw Error("OCR unavailable");
  return bildpassagen(result, width, height);
}

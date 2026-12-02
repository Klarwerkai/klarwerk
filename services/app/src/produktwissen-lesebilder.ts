import { type KatalogEintrag, katalogStatus } from "./funktionskatalog/vertrag";

interface ArtikelMitAblauf {
  readonly bodyHtml: string;
  readonly featureIds: readonly string[];
}

export type HandbuchAblauf = Pick<KatalogEintrag, "id" | "title" | "input" | "output" | "status">;
const pruefstaende = [
  "usable",
  "partial",
  "technical",
  "planned",
  "specified",
  "commissioned",
  "idea",
  "deferred",
  "historical",
  "excluded",
  "unverified",
] as const;
export type Funktionspruefung = { state: (typeof pruefstaende)[number]; note: string };

export interface HandbuchGrafiken {
  fieldReview?: Funktionspruefung;
  flows?: HandbuchAblauf[];
  path?: { word: string; review: string; source: string };
}

export interface Lesebild {
  id: string;
  afterHeading: string;
  caption: string;
  label?: string;
  alt: string;
}

export interface Leseausgabe {
  figures: Record<string, { mime: "image/png"; data: string }>;
  articles: Record<string, { figures: Lesebild[] } & HandbuchGrafiken>;
}

function objekt(wert: unknown): wert is Record<string, unknown> {
  return typeof wert === "object" && wert !== null && !Array.isArray(wert);
}

function text(wert: unknown, maximum: number): wert is string {
  return typeof wert === "string" && wert.trim().length > 0 && wert.length <= maximum;
}

function gueltigeAblaufgrafiken(
  ansicht: Record<string, unknown>,
  artikel: ArtikelMitAblauf,
): boolean {
  if (ansicht.fieldReview !== undefined) {
    const review = ansicht.fieldReview;
    if (
      !Array.isArray(ansicht.flows) ||
      !ansicht.flows.length ||
      !objekt(review) ||
      !pruefstaende.some((state) => state === review.state) ||
      !text(review.note, 1024)
    )
      return false;
  }
  if (ansicht.flows !== undefined) {
    if (!Array.isArray(ansicht.flows) || ansicht.flows.length > artikel.featureIds.length)
      return false;
    const ids = new Set<string>();
    for (const flow of ansicht.flows) {
      if (
        !objekt(flow) ||
        typeof flow.id !== "string" ||
        !artikel.featureIds.includes(flow.id) ||
        ids.has(flow.id) ||
        !katalogStatus.some((s) => s === flow.status) ||
        ![flow.title, flow.input, flow.output].every(
          (entry) => objekt(entry) && ["de", "en", "nl"].every((lang) => text(entry[lang], 2048)),
        )
      )
        return false;
      ids.add(flow.id);
    }
  }
  if (ansicht.path !== undefined) {
    if (!objekt(ansicht.path)) return false;
    const headings = [ansicht.path.word, ansicht.path.review, ansicht.path.source];
    if (new Set(headings).size !== headings.length) return false;
    return headings.every((h) => text(h, 256) && artikel.bodyHtml.includes(`<h2>${h}</h2>`));
  }
  return true;
}

export function gueltigeLeseausgabe(
  wert: unknown,
  artikel: ReadonlyMap<string, ArtikelMitAblauf>,
): wert is Leseausgabe {
  if (!objekt(wert) || !objekt(wert.figures) || !objekt(wert.articles)) return false;
  for (const [id, bild] of Object.entries(wert.figures)) {
    if (!/^[a-z0-9][a-z0-9-]{0,95}$/.test(id) || !objekt(bild) || bild.mime !== "image/png") {
      return false;
    }
    if (!text(bild.data, 6 * 1024 * 1024) || !bild.data.startsWith("iVBORw0KGgo")) return false;
    const png = Buffer.from(bild.data, "base64");
    if (
      png.length < 33 ||
      png.toString("base64") !== bild.data ||
      png.toString("ascii", 12, 16) !== "IHDR"
    )
      return false;
    const breite = png.readUInt32BE(16);
    const hoehe = png.readUInt32BE(20);
    if (!breite || !hoehe || breite * hoehe > 32_000_000) return false;
  }
  const bilder = new Set(Object.keys(wert.figures));
  for (const [key, ansicht] of Object.entries(wert.articles)) {
    const quelle = artikel.get(key);
    if (
      !quelle ||
      !objekt(ansicht) ||
      !Array.isArray(ansicht.figures) ||
      ansicht.figures.length > 12 ||
      !gueltigeAblaufgrafiken(ansicht, quelle)
    )
      return false;
    const verwendet = new Set<string>();
    for (const bild of ansicht.figures) {
      if (
        !objekt(bild) ||
        typeof bild.id !== "string" ||
        !bilder.has(bild.id) ||
        verwendet.has(bild.id) ||
        !text(bild.afterHeading, 256) ||
        !text(bild.alt, 512) ||
        (bild.label !== undefined && !text(bild.label, 150)) ||
        !text(bild.caption, 1024)
      )
        return false;
      verwendet.add(bild.id);
    }
  }
  return true;
}

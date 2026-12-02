export interface Lesebild {
  id: string;
  afterHeading: string;
  caption: string;
  alt: string;
}

export interface Leseausgabe {
  figures: Record<string, { mime: "image/png"; data: string }>;
  articles: Record<string, { figures: Lesebild[] }>;
}

function objekt(wert: unknown): wert is Record<string, unknown> {
  return typeof wert === "object" && wert !== null && !Array.isArray(wert);
}

function text(wert: unknown, maximum: number): wert is string {
  return typeof wert === "string" && wert.trim().length > 0 && wert.length <= maximum;
}

export function gueltigeLeseausgabe(wert: unknown, artikel: Set<string>): wert is Leseausgabe {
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
    if (
      !artikel.has(key) ||
      !objekt(ansicht) ||
      !Array.isArray(ansicht.figures) ||
      ansicht.figures.length > 12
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
        !text(bild.caption, 1024)
      )
        return false;
      verwendet.add(bild.id);
    }
  }
  return true;
}

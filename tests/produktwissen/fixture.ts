import { createHash } from "node:crypto";
// A synthetic 1 × 1 PNG; the private handbook never enters the public checkout.
export const png =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+xAyAAAAAASUVORK5CYII=";
export const abbildung = {
  id: "calibration",
  afterHeading: "Calibration",
  alt: "Test meter.",
  caption: "The reading is stable.",
};
export const flow = {
  id: "fixture-reading",
  status: "planned",
  input: { de: "Messwert", en: "Reading", nl: "Meetwaarde" },
  title: { de: "Vergleichen", en: "Compare", nl: "Vergelijken" },
  output: { de: "Prüfprotokoll", en: "Test record", nl: "Meetrapport" },
} as const;
export const fixture = (() => {
  const a = {
    key: "fixture.pump",
    title: "Orchid fixture",
    statement: "Orbit calibration is purple.",
    bodyHtml: "<h2>Calibration</h2><p>Specification for the orbit fixture.</p>",
    status: "planned",
    featureIds: ["demo-function"],
    related: ["guide.start"],
    sourceRefs: ["fixture reference"],
  };
  return `${JSON.stringify({
    schema: 1,
    readingEdition: {
      figures: { calibration: { mime: "image/png", data: png } },
      articles: {
        "fixture.pump": { figures: [abbildung] },
        "guide.start": {
          figures: [],
          flows: [flow],
          fieldReview: { state: "planned", note: "The calibration workflow is planned." },
        },
      },
    },

    articles: [
      a,
      { ...a, key: "guide.start", title: "Peer fixture", featureIds: [flow.id], related: [] },
    ],
  })}\n`;
})();
export const sha = createHash("sha256").update(fixture).digest("hex");

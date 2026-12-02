import { createHash } from "node:crypto";
export const fixture = (() => {
  const a = {
    key: "fixture.pump",
    title: "Orchid fixture",
    statement: "Orbit calibration is purple.",
    bodyHtml: "<p>Specification for the orbit fixture.</p>",
    status: "planned",
    featureIds: ["demo-function"],
    related: ["fixture.review"],
    sourceRefs: ["fixture reference"],
  };
  return `${JSON.stringify({
    schema: 1,
    articles: [
      a,
      { ...a, key: "fixture.review", title: "Peer fixture", featureIds: [], related: [] },
    ],
  })}\n`;
})();
export const sha = createHash("sha256").update(fixture).digest("hex");

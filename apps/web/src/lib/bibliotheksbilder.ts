import type { KnowledgeObject } from "../api/types";
import { PRODUKTWISSEN_SPACE } from "./produktwissen";
import { isSafeImgSrc } from "./richText";

type BildZeile = Pick<
  KnowledgeObject,
  "id" | "version" | "spaceId" | "bildInhalte" | "attachments" | "bodyHtml"
>;

// Older objects may predate the image index. Use the already-authorized full rows;
// the library search deliberately excludes the rich body.
export function altbestandMitBildern(rows: readonly BildZeile[]): Map<string, number> {
  const versions = new Map<string, number>();
  for (const row of rows) {
    if (row.bildInhalte !== undefined || !row.bodyHtml || !/<img\b/i.test(row.bodyHtml)) continue;
    // A template keeps image resources inert. Legacy images need not have an image id.
    const template = document.createElement("template");
    template.innerHTML = row.bodyHtml;
    const pictures = Array.from(template.content.querySelectorAll("img[src]"));
    if (pictures.some((picture) => isSafeImgSrc(picture.getAttribute("src") ?? ""))) {
      versions.set(row.id, row.version);
    }
  }
  return versions;
}

export function hatBibliotheksbilder(
  row: BildZeile,
  legacy: ReadonlyMap<string, number>,
  handbook: ReadonlySet<string>,
): boolean {
  return (
    Boolean(row.bildInhalte?.length) ||
    Boolean(row.attachments?.some((image) => image.mime?.toLowerCase().startsWith("image/"))) ||
    (row.bildInhalte === undefined && legacy.get(row.id) === row.version) ||
    (row.spaceId === PRODUKTWISSEN_SPACE && row.version === 1 && handbook.has(row.id))
  );
}

import type { KnowledgeObject } from "../../knowledge-object";

/** Unattributed imports have an importing account, but no evidenced source author. */
export function quellautor(stand: KnowledgeObject): string | null {
  if (stand.importedVia || stand.importCandidateId) {
    if (
      stand.importAutorGenannt === false ||
      (stand.importAutorGenannt === undefined &&
        stand.originalAuthor ===
          (stand.history?.find((h) => h.version === 1)?.author ?? stand.author))
    )
      return null;
  }
  return stand.originalAuthor?.trim() || null;
}

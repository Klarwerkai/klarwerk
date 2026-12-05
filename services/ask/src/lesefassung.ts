import { createHash } from "node:crypto";

const KENNUNG = "klarwerk:klara:lesefassung:v1";

/**
 * Bindet eine Lesefassung an genau die Originalantwort, zu der sie entstand. Gespeichert wird
 * am Antwortdatensatz nur dieser Wert (`AnswerRecord.lesefassungHash`), nie der übersetzte Text.
 */
export function klaraLesefassungHash(original: string, sprache: string, text: string): string {
  return createHash("sha256")
    .update(JSON.stringify([KENNUNG, original, sprache, text]), "utf8")
    .digest("hex");
}

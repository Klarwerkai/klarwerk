import { createHash, randomUUID } from "node:crypto";
import { MAX_INLINE_BODY_HTML_BYTES } from "../../../apps/web/src/lib/docx";
import { CaptureError, type CaptureService, DRAFT_LIMITS, type DraftPayload } from "../../capture";
import { createOperationFingerprint, isValidConfidentiality } from "../../knowledge-object";
import { MAX_OBJECT_BYTES, type ObjectStore } from "../../object-store";
import { kernaussageAusKlartext, sanitizeHtml } from "../../structure";
/** Was das Panel schickt: die `.docx` als Base64 plus die Angaben, die es ohnehin kennt. */
export interface DocxDraftRequest {
  expectedOwner?: string;
  category?: string;
  selection?: { quote: string; statement: string; bodyHtml: string };
  /** Dateiname, für Titel und Formatprüfung. */
  name?: string;
  /** Die `.docx`-Bytes, Base64-kodiert. */
  data: string;
  /** Titelvorschlag des Panels; ohne ihn wird der Dateiname genommen. */
  title?: string;
  /**
   * R-0632: die im Panel mit einem Klick GEWÄHLTE Stufe. Fehlt sie, entsteht der Entwurf wie
   * bisher ohne Stufe — „nicht gewählt" wird nicht als Wahl ausgegeben, und das Einreichen fragt
   * danach (Q3). Ein gesetzter, aber unbekannter Wert wird mit 400 abgewiesen, nie geraten.
   */
  confidentiality?: unknown;
  /** R-0169 (Nacharbeit 5): die im Word-Dokument gespeicherte Dokumentkennung, falls vorhanden. */
  dokumentId?: string;
  operationId?: string;
}

const DOCX_MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

export class WordSelectionError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
  ) {
    super(code);
  }
}

// Office uses CR for paragraph breaks; Mammoth may use two newlines for the same boundary.
// Only whitespace is folded for lookup. The evidence itself retains Word's exact characters.
function comparable(text: string): string {
  return text.replace(/\s+/gu, " ").trim();
}

function excerpts(quote: string): string[] {
  const parts: string[] = [];
  let part = "";
  for (const character of quote) {
    if (part.length + character.length > DRAFT_LIMITS.sourceExcerpt) {
      parts.push(part);
      part = "";
    }
    if (parts.length >= DRAFT_LIMITS.sources) {
      throw new WordSelectionError(413, "SELECTION_TOO_LONG");
    }
    part += character;
  }
  if (part) parts.push(part);
  return parts;
}

export async function createWordSelectionDraft(
  capture: CaptureService,
  objects: ObjectStore,
  actor: string,
  request: DocxDraftRequest,
  bytes: Buffer,
  documentText: string,
  maxAttachmentBytes: number,
) {
  const { selection, operationId, name, category, title } = request;
  if (
    !selection ||
    typeof selection.quote !== "string" ||
    !selection.quote.trim() ||
    typeof selection.statement !== "string" ||
    !selection.statement.trim() ||
    typeof selection.bodyHtml !== "string" ||
    !selection.bodyHtml.trim() ||
    typeof name !== "string" ||
    !name.trim() ||
    name.length > DRAFT_LIMITS.sourceLabel ||
    typeof operationId !== "string" ||
    !operationId.trim() ||
    operationId.length > 256 ||
    (category !== undefined && typeof category !== "string") ||
    (title !== undefined && typeof title !== "string")
  ) {
    throw new WordSelectionError(400, "WORD_SELECTION_INVALID");
  }
  const { quote } = selection;
  const parts = excerpts(quote);
  if (!comparable(documentText).includes(comparable(quote))) {
    throw new WordSelectionError(422, "SELECTION_NOT_IN_ORIGINAL");
  }
  const data = `data:${DOCX_MIME};base64,${bytes.toString("base64")}`;
  if (data.length > Math.min(MAX_OBJECT_BYTES, maxAttachmentBytes)) {
    throw new WordSelectionError(413, "DOCX_TOO_LARGE");
  }
  if (Buffer.byteLength(selection.bodyHtml, "utf8") > MAX_INLINE_BODY_HTML_BYTES) {
    throw new WordSelectionError(413, "SELECTION_TOO_LONG");
  }
  const confidentiality = isValidConfidentiality(request.confidentiality)
    ? request.confidentiality
    : "intern";
  const payload: DraftPayload = {
    title: title?.trim() || name.replace(/\.docx$/i, ""),
    statement: kernaussageAusKlartext(selection.statement),
    bodyHtml: sanitizeHtml(selection.bodyHtml),
    ...(category ? { category } : {}),
    origin: "word_addin",
    confidentiality,
  };
  const digest = createHash("sha256").update(bytes).digest("hex");
  const key = `word-${digest}`;
  const fingerprint = createOperationFingerprint({
    weg: "word-selection",
    name,
    digest,
    quote,
    payload,
  });
  const draftId = randomUUID();
  const ref = await objects.put({
    name,
    mime: DOCX_MIME,
    kind: "document",
    purpose: "anchor",
    owner: actor,
    draftId,
    confidentiality,
    wordSelection: { quoteSha256: createHash("sha256").update(quote).digest("hex") },
    data,
  });
  let result: Awaited<ReturnType<CaptureService["createDraftVorgang"]>>;
  try {
    result = await capture.createDraftVorgang(
      {
        ...payload,
        anchorDocuments: [{ key, objectId: ref.id, name, mime: DOCX_MIME }],
        pendingSources: parts.map((excerpt) => ({
          label: name,
          excerpt,
          sourceProvider: "word_selection",
          anchorKey: key,
          objectId: ref.id,
        })),
      },
      actor,
      operationId,
      { originalAnlage: { entwurfId: draftId, fingerprint, objectId: ref.id } },
    );
  } catch (error) {
    // Bei ungewissem Datenbankausgang bleibt das Original für den berechtigten Entwurf erhalten.
    if (error instanceof CaptureError) await objects.delete(ref.id);
    throw error;
  }
  if (!result.angelegt) {
    await objects.delete(ref.id);
    const original = result.draft.payload.anchorDocuments?.find((a) => a.key === key);
    const metadata = original && (await objects.metadata(original.objectId));
    const bound = result.draft.payload.pendingSources?.filter(
      (s) =>
        s.objectId === original?.objectId &&
        s.anchorKey === key &&
        s.sourceProvider === "word_selection",
    );
    if (
      !metadata ||
      metadata.lifecycle?.owner !== actor ||
      metadata.lifecycle.draftId !== result.draft.id ||
      bound?.map((s) => s.excerpt).join("") !== quote ||
      (request.dokumentId &&
        result.draft.dokumentHerkunft &&
        result.draft.dokumentHerkunft.dokumentId !== request.dokumentId)
    ) {
      throw new WordSelectionError(409, "WORD_EVIDENCE_CHANGED");
    }
  }
  return result;
}

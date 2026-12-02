import "../../public/word-addin/artikelthema.js";

/** null for ordinary questions, an empty topic for an explicit list of all articles. */
export const artikelThema = (
  globalThis as typeof globalThis & {
    KlarwerkArtikelThema: (question: string) => string | null;
  }
).KlarwerkArtikelThema;

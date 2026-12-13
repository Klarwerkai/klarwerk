// produkt:20261008:klara-basis — der Drahtvertrag der persönlichen Klara-Gespräche
// (Spiegel von `services/app/src/klara-gespraech.ts` und `routes/klara-gespraech-routes.ts`) und der
// abbrechbare Frageweg für Klara. Die Frage selbst geht über den UNVERÄNDERTEN Frageweg `/api/ask`:
// KI-Abschaltung, Sichtbarkeit und die zentralen Freigaben wirken dort, nicht hier.
import type { ReasonerLocale } from "../lib/reasonerLocale";
import { api } from "./client";
import type {
  AnswerResult,
  AntwortAussagenBeleg,
  AskPruefrahmen,
  VerschlossenHinweis,
} from "./types";

/** Klara 03: Seite, Markierung oder freies Gespräch. */
export type KlaraBezug = "seite" | "markierung" | "frei";

export interface KlaraObjektbezug {
  pfad: string;
  seitenName: string;
  objekt: string;
  artikelId?: string;
  absatz?: number;
  // produkt:20261007:klara-kontext-tutorial (Klara 03) — der Bezug aus dem Appzustand.
  koId?: string;
  fassung?: number;
  modus?: "lesen" | "bearbeiten";
  pruefstatus?: "geprueft" | "ungeprueft";
  lesart?: "original" | "uebersetzung";
  bezug?: KlaraBezug;
  /** Der Anfang der Markierung (höchstens 300 Zeichen), nur beim Bezug „markierung". */
  auswahl?: string;
  /** Nacharbeit 6: der tatsächlich gesendete Seitenkontext — Art und Wortlaut (≤ 300 Zeichen). */
  kontextArt?: "artikel" | "entwurf" | "frage";
  kontextText?: string;
}

/**
 * Klara 03 (Nacharbeit 5): der gewählte Seitenkontext für den Frageweg (`POST /api/ask`,
 * `seitenbezug`). Ein Wissensobjekt löst der Server unter den Rechten der Person auf und antwortet
 * nur aus ihm; Entwurfstitel und aktuelle Frage reisen als Zusammenhang. Freies Gespräch: keiner.
 */
export interface KlaraSeitenbezug {
  art: "artikel" | "entwurf" | "frage";
  koId?: string;
  fassung?: number;
  kontext?: string;
}

/** Klara 03: was der Server über den verwendeten Seitenbezug sagt (`seitenbezug` der Antwort). */
export interface KlaraSeitenbezugAuskunft {
  art: KlaraSeitenbezug["art"];
  status: "objekt" | "kontext" | "nicht_zugaenglich" | "vertraulich";
  koId?: string;
  fassung?: number;
  angefragteFassung?: number;
  fassungAbweichend?: boolean;
  verwendet?: boolean;
}

/** Klara 03: Titel, Fassung und Prüfstatus einer Antwortquelle, wie der Frageweg sie nannte. */
export interface KlaraQuellenAngabe {
  originalstelle?: string;
  /** Einsbasierte Stelle in den tatsächlichen Antwortkandidaten; fehlt bei historischem Altbestand. */
  readonly kandidatenIndex?: number;
  koId: string;
  titel: string;
  fassung: number | null;
  geprueft: boolean | null;
}

export type KlaraModus =
  | "frage"
  | "hilfe"
  | "ki"
  | "ohne_ki"
  | "hilfetext"
  | "abgebrochen"
  | "fehler";

export interface KlaraGespraechNachricht {
  /** Vom Server für die heutige Leseberechtigung aus dem ursprünglichen Prüfbeleg gebildet. */
  satzvergleich?: {
    art: "bestaetigt" | "widersprochen" | "offen";
    sprache: ReasonerLocale;
    dokument: string;
    belege: { id: string; fassung: number; titel: string; text: string; eindeutig: boolean }[];
  };
  lueckeId?: string;
  themenquelle?: AskPruefrahmen["themenquelle"];
  pruefungUnvollstaendig?: { anzahl: number; gesamt: number };
  lesesprache?: ReasonerLocale;
  lesefassung?: { sprache: ReasonerLocale; text: string | null };
  id: string;
  von: "du" | "klara";
  modus: KlaraModus;
  text: string;
  objektbezug: KlaraObjektbezug;
  antwortId: string | null;
  quellen: string[];
  /** Klara 03 — fehlt bei älteren Nachrichten. */
  quellenAngaben?: KlaraQuellenAngabe[];
  wissensklasse: string | null;
  grund: string | null;
  angelegtAm: string;
}

export type KlaraSchrittStand = "laeuft" | "beantwortet" | "abgebrochen" | "fehlgeschlagen";

export interface KlaraSchritt {
  art: "frage" | "hilfe";
  text: string;
  objektbezug: KlaraObjektbezug;
  stand: KlaraSchrittStand;
  begonnenAm: string;
  geaendertAm: string;
}

export interface KlaraGespraech {
  id: string;
  objektbezug: KlaraObjektbezug;
  nachrichten: KlaraGespraechNachricht[];
  letzterSchritt: KlaraSchritt | null;
  einwilligungAm: string | null;
  angelegtAm: string;
  geaendertAm: string;
}

/** Was Klara festhalten will — der Server prüft jedes Feld selbst. */
export interface KlaraNachrichtEingabe {
  wordPruefsatz?: string;
  lueckeId?: string;
  lesesprache?: ReasonerLocale;
  modellLesetext?: string;
  von: "du" | "klara";
  modus: KlaraModus;
  text: string;
  objektbezug: KlaraObjektbezug;
  antwortId?: string;
  quellen?: string[];
  quellenAngaben?: KlaraQuellenAngabe[];
  wissensklasse?: string;
  grund?: string;
}

/** Die Antwort von `POST /api/ask`, soweit Klara sie liest — `answerId` bindet die Ablage. */
export interface KlaraAskAntwort {
  gepruefteAussage?: string;
  gap?: { id: string } | null;
  aussagen?: AntwortAussagenBeleg;
  result: AnswerResult;
  answerId?: string | null;
  /** Klara 03: die Fassung jeder herangezogenen Quelle, wie DIESE Antwort sie las (R-0338). */
  quellenStand?: Record<string, number>;
  /** Klara 03: Treffer, die nicht antworten durften (ungeprüft, Freigabe fehlt) — nur Kennung/Titel. */
  verschlossen?: VerschlossenHinweis[];
  /** Klara 03: nur, wenn ein Seitenbezug mitging. */
  seitenbezug?: KlaraSeitenbezugAuskunft;
}

const BASIS = "/me/klara";

export const klaraGespraechApi = {
  aktuelles: () => api.get<{ gespraech: KlaraGespraech | null }>(`${BASIS}/gespraech`),
  hole: (id: string) =>
    api.get<{ gespraech: KlaraGespraech }>(`${BASIS}/gespraeche/${encodeURIComponent(id)}`),
  beginne: (objektbezug: KlaraObjektbezug) =>
    api.post<{ gespraech: KlaraGespraech }>(`${BASIS}/gespraeche`, { objektbezug }),
  nachricht: (id: string, eingabe: KlaraNachrichtEingabe) =>
    api.post<{ nachricht: KlaraGespraechNachricht; gespraech: KlaraGespraech }>(
      `${BASIS}/gespraeche/${encodeURIComponent(id)}/nachrichten`,
      eingabe,
    ),
  schritt: (id: string, schritt: Pick<KlaraSchritt, "art" | "text" | "objektbezug" | "stand">) =>
    api.put<{ gespraech: KlaraGespraech }>(
      `${BASIS}/gespraeche/${encodeURIComponent(id)}/schritt`,
      schritt,
    ),
  einwilligung: (id: string, erteilt: boolean) =>
    api.put<{ gespraech: KlaraGespraech }>(
      `${BASIS}/gespraeche/${encodeURIComponent(id)}/einwilligung`,
      { erteilt },
    ),
  loesche: (id: string) =>
    api.del<{ geloescht: number }>(`${BASIS}/gespraeche/${encodeURIComponent(id)}`),
  /** Der Frageweg der Fragen-Seite, nur abbrechbar. Der Faden sind die vorigen Fragen. */
  frage: (
    question: string,
    locale: ReasonerLocale,
    thread: readonly string[],
    signal: AbortSignal,
    seitenbezug?: KlaraSeitenbezug,
  ) =>
    api.postAbbrechbar<KlaraAskAntwort>(
      "/ask",
      {
        question,
        locale,
        antwortInFragesprache: true,
        ...(thread.length > 0 ? { thread } : {}),
        ...(seitenbezug ? { seitenbezug } : { getippteAussagePruefen: true }),
      },
      signal,
    ),
};

import { createHash, randomUUID } from "node:crypto";
import type { Pool } from "pg";
import {
  type AnswerSnapshotRepo,
  gehoertNutzer,
  klaraLesefassungHash,
  modelAnswerTextHash,
} from "../../ask";
import { antwortLesefassung } from "./antwort-lesefassung";
import type { KiAuftragEintrag } from "./ki-arbeitsbegleitung";
import {
  type KlaraAuftrag,
  type KlaraAuftragEingabe,
  KlaraAuftragFehler,
  type KlaraAuftragGrund,
  type KlaraAuftragSchritt,
  type KlaraSchrittEingabe as KlaraAuftragSchrittEingabe,
  type KlaraKorrekturEingabe,
  type KlaraMelder,
  type KlaraSchreibwirkung,
  type KlaraServerAuftragHerkunft,
  type KlaraServerZusatz,
  type KlaraStaende,
  brecheAb,
  korrigiere,
  merkeSchreibwirkung,
  merkeStaende,
  merkeVorher,
  mitNeuemAuftrag,
  neuerAuftrag,
  setzeSchritt as setzeAuftragSchritt,
  unterbrechung,
} from "./klara-auftrag";
import type { BrowserAuftragEintrag } from "./klara-browser-verlauf-typen";
import type { NotizSchreibbedingung } from "./klara-notiz-schreibbedingung";

// ================================================================================================
// produkt:20261008:klara-basis — DAS PERSÖNLICHE KLARA-GESPRÄCH, SERVERSEITIG UNTER DER EIGENEN PERSON.
// ================================================================================================
//
// „Persönliche Gespräche serverseitig unter der eigenen Person speichern und nach Neuladen, erneuter
// Anmeldung und Seitenwechsel fortsetzen. Der letzte bewusst begonnene Schritt und sein Objektbezug
// bleiben erhalten." (Auftrag Klara 01.)
//
// EIN EIGENER DATENRAUM wie das Interaktionsgedächtnis (`interaktionsgedaechtnis.ts`):
//   · Ein Gespräch gehört GENAU EINEM KONTO. Jede Operation nimmt die Kontokennung aus der Sitzung;
//     ein fremdes und ein unbekanntes Gespräch antworten gleich (404). Auch Administratoren lesen
//     fremde Gespräche nicht.
//   · Das Gespräch trägt seinen URSPRÜNGLICHEN OBJEKTBEZUG (Seite und Objekt beim Beginn), jede
//     Nachricht ihren eigenen, und den LETZTEN BEWUSST BEGONNENEN SCHRITT mit Stand.
//   · Eine Antwort „aus dem Frageweg" (`ki`/`ohne_ki`) braucht eine Antwortkennung, die serverseitig
//     nachgeschlagen wird und dem Konto gehört (`gehoertNutzer`, dieselbe Regel wie im Gedächtnis).
//     Eine erfundene oder fremde Kennung wird abgewiesen — eine gespeicherte Klara-Antwort ist damit
//     immer an einen echten, eigenen Lauf von `POST /api/ask` gebunden.
//   · Fragen und Antworten aus dem Frageweg setzen die EINWILLIGUNG dieses Gesprächs voraus
//     (`einwilligungAm`). Ohne sie lehnt der Server die Ablage ab — er hält nichts fest, was ohne
//     Zustimmung an den Frageweg gegangen wäre.
//
// BEWUSST NICHT HIER: Der Server ruft keine KI. Die Frage geht über den unveränderten Frageweg
// `POST /api/ask` (KI-Abschaltung, Sichtbarkeit, Grund- und Vertraulichkeitsfreigabe wirken dort);
// diese Ablage hält nur fest, was die Person gefragt und was sie zurückbekommen hat.

export type KlaraVon = "du" | "klara";

/**
 * Was eine Nachricht ist:
 *   frage        — eine getippte Frage, die an den Frageweg ging (Einwilligung nötig)
 *   hilfe        — eine Bitte an Klaras eingebaute Hilfe (Tutorial, Seitenerklärung), ohne KI
 *   ki           — eine Antwort des Fragewegs, von einem Modell formuliert
 *   ohne_ki      — eine Antwort des Fragewegs OHNE Modell (wörtliche geprüfte Aussage oder Lücke)
 *   hilfetext    — Klaras eingebaute Hilfeantwort, ohne KI
 *   abgebrochen  — die Person hat die Anfrage gestoppt; es kam keine Antwort
 *   fehler       — der tatsächliche Fehlerzustand (Abschaltung, Anmeldung, Berechtigung, Netz …)
 */
export type KlaraModus =
  | "frage"
  | "hilfe"
  | "ki"
  | "ohne_ki"
  | "hilfetext"
  | "abgebrochen"
  | "fehler";

const MODI_DU: readonly KlaraModus[] = ["frage", "hilfe"];
const MODI_KLARA: readonly KlaraModus[] = ["ki", "ohne_ki", "hilfetext", "abgebrochen", "fehler"];
/** Diese Modi stammen aus dem Frageweg oder gingen an ihn — sie setzen die Einwilligung voraus. */
const MODI_MIT_EINWILLIGUNG: readonly KlaraModus[] = ["frage", "ki", "ohne_ki"];
/** Diese Modi tragen eine geprüfte Antwortkennung — und nur sie. */
const MODI_MIT_ANTWORT: readonly KlaraModus[] = ["ki", "ohne_ki"];

export type KlaraSchrittArt = "frage" | "hilfe";
export type KlaraSchrittStand = "laeuft" | "beantwortet" | "abgebrochen" | "fehlgeschlagen";
const SCHRITT_ARTEN: readonly KlaraSchrittArt[] = ["frage", "hilfe"];
const SCHRITT_STAENDE: readonly KlaraSchrittStand[] = [
  "laeuft",
  "beantwortet",
  "abgebrochen",
  "fehlgeschlagen",
];

/** Klara 03: der Bezug, den die Person für einen Schritt gewählt hat. */
export type KlaraBezug = "seite" | "markierung" | "frei";
const BEZUEGE: readonly KlaraBezug[] = ["seite", "markierung", "frei"];
const MODI_SEITE = ["lesen", "bearbeiten"] as const;
const PRUEFSTAENDE = ["geprueft", "ungeprueft"] as const;
const LESARTEN = ["original", "uebersetzung"] as const;
const KONTEXTARTEN = ["artikel", "entwurf", "frage"] as const;
export const KLARA_AUSWAHL_MAX = 300;

/** Wo etwas geschah: Seite und Objekt, wie Klara sie auf dem Bildschirm gelesen hat. */
export interface KlaraObjektbezug {
  readonly pfad: string;
  readonly seitenName: string;
  readonly objekt: string;
  readonly artikelId?: string;
  readonly absatz?: number;
  // produkt:20261007:klara-kontext-tutorial (Klara 03) — der Bezug aus dem Appzustand, alles
  // wahlweise: ein Gespräch aus Klara 01 trägt nichts davon und bleibt gültig.
  /** Das Wissensobjekt, auf das sich der Schritt bezog, und die Fassung, die dabei zu sehen war. */
  readonly koId?: string;
  readonly fassung?: number;
  /** Lese- oder Bearbeitungsmodus der Seite in diesem Augenblick. */
  readonly modus?: (typeof MODI_SEITE)[number];
  /** Prüfstatus des Objekts in diesem Augenblick (Anzeige, keine Freigabeentscheidung). */
  readonly pruefstatus?: (typeof PRUEFSTAENDE)[number];
  /** Original oder Leseübersetzung — woraus eine Markierung stammt. */
  readonly lesart?: (typeof LESARTEN)[number];
  /** Seite, Markierung oder freies Gespräch. */
  readonly bezug?: KlaraBezug;
  /** Der Anfang der Markierung (gekürzt), wenn der Bezug die Markierung war. */
  readonly auswahl?: string;
  /**
   * Nacharbeit 6: der Seitenkontext, der mit der Frage TATSÄCHLICH an den Frageweg ging
   * (`seitenbezug` von `POST /api/ask`) — Art und Wortlaut (Entwurfstitel, aktuelle Frage).
   * „Erneut fragen“ schickt genau ihn wieder; die Rechte prüft der Frageweg jedes Mal neu.
   */
  readonly kontextArt?: (typeof KONTEXTARTEN)[number];
  readonly kontextText?: string;
}

/**
 * Klara 03: eine Quelle einer Antwort, wie der Frageweg sie für DIESE Antwort nannte — Titel, die
 * gelesene Fassung und ob die Quelle geprüft war. `null` heisst: der Frageweg hat es nicht gesagt.
 */
export interface KlaraQuellenAngabe {
  readonly originalstelle?: string;
  /** Einsbasierte Stelle in den tatsächlichen Antwortkandidaten; fehlt bei historischem Altbestand. */
  readonly kandidatenIndex?: number;
  readonly koId: string;
  readonly titel: string;
  readonly fassung: number | null;
  readonly geprueft: boolean | null;
}

export interface KlaraNachricht {
  /** Private, consented document text. Exposed only within the verified read projection. */
  readonly wordPruefsatz?: string;
  readonly satzvergleich?: {
    art: "bestaetigt" | "widersprochen" | "offen";
    sprache: "de" | "en" | "nl";
    dokument: string;
    belege: readonly {
      id: string;
      fassung: number;
      titel: string;
      text: string;
      eindeutig: boolean;
    }[];
  };
  /** The gap ID is rechecked against the question and its current participants before display. */
  readonly lueckeId?: string;
  /** Read projection from the server-owned record only. */
  readonly themenquelle?: { id: string; fassung: number; titel: string; originalstelle?: string };
  readonly pruefungUnvollstaendig?: { anzahl: number; gesamt: number };
  readonly lesesprache?: "de" | "en" | "nl";
  /** Private reading view. Notes, receipts and checks always use the canonical text below. */
  readonly lesefassung?: { sprache: "de" | "en" | "nl"; text: string | null };
  readonly id: string;
  readonly von: KlaraVon;
  readonly modus: KlaraModus;
  readonly text: string;
  readonly objektbezug: KlaraObjektbezug;
  /** Nur bei `ki`/`ohne_ki`: die geprüfte Kennung der eigenen Antwort. */
  readonly antwortId: string | null;
  /** Nur bei `ki`/`ohne_ki`: die herangezogenen Quellen (Kennungen), wie der Frageweg sie nannte. */
  readonly quellen: readonly string[];
  /**
   * Klara 03, nur bei `ki`/`ohne_ki`: Titel, Fassung und Prüfstatus der Quellen. Fehlt das Feld,
   * stammt die Nachricht aus der Zeit davor oder der Frageweg nannte nichts dazu.
   */
  readonly quellenAngaben?: readonly KlaraQuellenAngabe[];
  /** Nur bei `ki`/`ohne_ki`: die Einstufung der Antwort (`knowledgeClass`). */
  readonly wissensklasse: string | null;
  /** Fehlergrund oder in der Serverausgabe `keine_belegte_antwort` für einen quelllosen Fragelauf. */
  readonly grund: string | null;
  readonly angelegtAm: string;
}

export interface KlaraSchritt {
  readonly art: KlaraSchrittArt;
  readonly text: string;
  readonly objektbezug: KlaraObjektbezug;
  readonly stand: KlaraSchrittStand;
  readonly begonnenAm: string;
  readonly geaendertAm: string;
}

export interface KlaraGespraech {
  readonly automatisch?: { readonly art: "d_normereignis"; readonly pruefVorgang: string };
  readonly id: string;
  readonly kontoId: string;
  /** Der Objektbezug beim BEGINN des Gesprächs — er ändert sich nie. */
  readonly objektbezug: KlaraObjektbezug;
  readonly nachrichten: readonly KlaraNachricht[];
  readonly letzterSchritt: KlaraSchritt | null;
  readonly einwilligungAm: string | null;
  readonly angelegtAm: string;
  readonly geaendertAm: string;
  /** Zähler für den Standvergleich beim Schreiben (kein stilles Überschreiben paralleler Tabs). */
  readonly fassung: number;
  /**
   * BPA-13 (produkt:20261011:assistenz-ki-arbeitsbegleitung): die KI-Aufträge dieses Gesprächs —
   * Paket, Jobstand, Antworten und Belege im BESTEHENDEN Verlauf, kein eigener Datenraum.
   * Optional und ohne Migration (Voll-JSONB); ein Gespräch ohne das Feld hat keine KI-Aufträge.
   * Gelesen und geschrieben ausschliesslich über `KiArbeitsbegleitungDienst`.
   */
  readonly kiAuftraege?: readonly KiAuftragEintrag[];
  /**
   * Klara 05 (produkt:20261008:klara-aktionen): die in diesem Gespräch gegebenen Ausführungsaufträge
   * mit ihrer Grenze und ihren Schritten (`klara-auftrag.ts`). Fehlt bei Gesprächen von davor.
   */
  readonly auftraege?: readonly KlaraAuftrag[];
  /**
   * BPA-03 (produkt:20261011:assistenz-browser-aktionen): die Browseraufträge dieses Gesprächs —
   * Wortlaut, Ziel, Schritte mit Aktionskennung, Ergebnis, Bestätigung und Rücknahme als
   * Ergebnisbeleg im BESTEHENDEN Verlauf, kein eigener Datenraum (wie `kiAuftraege`). Optional und
   * ohne Migration (Voll-JSONB). Keine Seiteninhalte; Werte nur im Wortlaut der Person selbst.
   * Gelesen und geschrieben ausschliesslich über `BrowserAktionDienst`.
   */
  readonly browserAuftraege?: readonly BrowserAuftragEintrag[];
}

export const KLARA_GESPRAECH_MAX_NACHRICHTEN = 400;
/** BPA-13: höchstens so viele KI-Aufträge je Gespräch. */
export const KLARA_GESPRAECH_MAX_KI_AUFTRAEGE = 50;
/** BPA-03: höchstens so viele Browseraufträge je Gespräch. */
export const KLARA_GESPRAECH_MAX_BROWSER_AUFTRAEGE = 50;
export const KLARA_GESPRAECH_MAX_JE_KONTO = 100;
export const KLARA_FRAGE_MAX = 8_000;
export const KLARA_ANTWORT_MAX = 20_000;
const MAX_QUELLEN = 20;

// ------------------------------------------------------------------------------------------------
// DIE ABLAGE
// ------------------------------------------------------------------------------------------------

export interface KlaraGespraechRepo {
  /** Das zuletzt geänderte Gespräch des Kontos — oder `null`. */
  aktuelles(kontoId: string): Promise<KlaraGespraech | null>;
  hole(kontoId: string, id: string): Promise<KlaraGespraech | null>;
  anzahl(kontoId: string): Promise<number>;
  lege(g: KlaraGespraech): Promise<void>;
  legeEinmal?(g: KlaraGespraech, bedingung: NotizSchreibbedingung): Promise<boolean>;
  /** Schreibt `g`, wenn das gespeicherte Gespräch noch `fassung - 1` trägt; sonst `false`. */
  ersetze(g: KlaraGespraech, bedingung?: NotizSchreibbedingung): Promise<boolean>;
  entferne(kontoId: string, id: string): Promise<boolean>;
}

export class InMemoryKlaraGespraechRepo implements KlaraGespraechRepo {
  private readonly gespraeche = new Map<string, KlaraGespraech>();
  /** Schreibreihenfolge — entscheidet bei gleichem Zeitstempel, welches Gespräch das aktuelle ist. */
  private readonly geschrieben = new Map<string, number>();
  private takt = 0;

  private eigene(kontoId: string): KlaraGespraech[] {
    return [...this.gespraeche.values()].filter((g) => g.kontoId === kontoId);
  }

  aktuelles(kontoId: string): Promise<KlaraGespraech | null> {
    const sortiert = this.eigene(kontoId)
      .filter((g) => !g.automatisch)
      .sort(
        (a, b) =>
          b.geaendertAm.localeCompare(a.geaendertAm) ||
          (this.geschrieben.get(b.id) ?? 0) - (this.geschrieben.get(a.id) ?? 0),
      );
    return Promise.resolve(sortiert[0] ?? null);
  }

  hole(kontoId: string, id: string): Promise<KlaraGespraech | null> {
    const g = this.gespraeche.get(id);
    return Promise.resolve(g?.kontoId === kontoId ? g : null);
  }

  anzahl(kontoId: string): Promise<number> {
    return Promise.resolve(this.eigene(kontoId).length);
  }

  lege(g: KlaraGespraech): Promise<void> {
    this.gespraeche.set(g.id, g);
    this.takt += 1;
    this.geschrieben.set(g.id, this.takt);
    return Promise.resolve();
  }

  legeEinmal(g: KlaraGespraech, bedingung: NotizSchreibbedingung): Promise<boolean> {
    if (bedingung.gilt?.() !== true || this.gespraeche.has(g.id)) return Promise.resolve(false);
    this.gespraeche.set(g.id, g);
    this.takt += 1;
    this.geschrieben.set(g.id, this.takt);
    return Promise.resolve(true);
  }

  ersetze(g: KlaraGespraech, bedingung?: NotizSchreibbedingung): Promise<boolean> {
    if (bedingung && bedingung.gilt?.() !== true) return Promise.resolve(false);
    const alt = this.gespraeche.get(g.id);
    if (!alt || alt.kontoId !== g.kontoId || alt.fassung !== g.fassung - 1) {
      return Promise.resolve(false);
    }
    this.gespraeche.set(g.id, g);
    this.takt += 1;
    this.geschrieben.set(g.id, this.takt);
    return Promise.resolve(true);
  }

  entferne(kontoId: string, id: string): Promise<boolean> {
    const g = this.gespraeche.get(id);
    if (!g || g.kontoId !== kontoId) {
      return Promise.resolve(false);
    }
    this.geschrieben.delete(id);
    return Promise.resolve(this.gespraeche.delete(id));
  }
}

/**
 * Eine Zeile je Gespräch, der Inhalt als JSON. REIN ADDITIV UND WIEDERHOLBAR: ein
 * `CREATE TABLE IF NOT EXISTS` und ein `CREATE INDEX IF NOT EXISTS`, kein DROP, kein Fremdschlüssel,
 * keine Extension, kein Seed.
 */
export const KLARA_GESPRAECH_SCHEMA = `
CREATE TABLE IF NOT EXISTS klara_gespraeche (
  id text PRIMARY KEY,
  konto_id text NOT NULL,
  fassung integer NOT NULL,
  geaendert_am timestamptz NOT NULL,
  data jsonb NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_klara_gespraeche_konto
  ON klara_gespraeche (konto_id, geaendert_am DESC);
`;

export class PgKlaraGespraechRepo implements KlaraGespraechRepo {
  constructor(private readonly pool: Pool) {}

  async aktuelles(kontoId: string): Promise<KlaraGespraech | null> {
    const res = await this.pool.query<{ data: KlaraGespraech }>(
      `SELECT data FROM klara_gespraeche WHERE konto_id = $1 AND NOT (data ? 'automatisch')
        ORDER BY geaendert_am DESC, id DESC LIMIT 1`,
      [kontoId],
    );
    return res.rows[0]?.data ?? null;
  }

  async hole(kontoId: string, id: string): Promise<KlaraGespraech | null> {
    const res = await this.pool.query<{ data: KlaraGespraech }>(
      "SELECT data FROM klara_gespraeche WHERE id = $1 AND konto_id = $2",
      [id, kontoId],
    );
    return res.rows[0]?.data ?? null;
  }

  async anzahl(kontoId: string): Promise<number> {
    const res = await this.pool.query<{ n: number }>(
      "SELECT count(*)::int AS n FROM klara_gespraeche WHERE konto_id = $1",
      [kontoId],
    );
    return res.rows[0]?.n ?? 0;
  }

  async lege(g: KlaraGespraech): Promise<void> {
    await this.pool.query(
      `INSERT INTO klara_gespraeche (id, konto_id, fassung, geaendert_am, data)
       VALUES ($1, $2, $3, $4, $5)`,
      [g.id, g.kontoId, g.fassung, g.geaendertAm, JSON.stringify(g)],
    );
  }

  async legeEinmal(g: KlaraGespraech, bedingung: NotizSchreibbedingung): Promise<boolean> {
    const werte: unknown[] = [g.id, g.kontoId, g.fassung, g.geaendertAm, JSON.stringify(g)];
    const b = bedingung.sql?.(werte.length + 1);
    if (bedingung.gilt?.() === false || !b || !b.und.length) return false;
    const r = await this.pool.query(
      `INSERT INTO klara_gespraeche(id,konto_id,fassung,geaendert_am,data)
      SELECT $1::text,$2::text,$3::int,$4::timestamptz,$5::jsonb WHERE ${b.und.join(" AND ")}
      ON CONFLICT(id) DO NOTHING`,
      [...werte, ...b.params],
    );
    return (r.rowCount ?? 0) > 0;
  }

  async ersetze(g: KlaraGespraech, bedingung?: NotizSchreibbedingung): Promise<boolean> {
    const werte: unknown[] = [
      g.id,
      g.kontoId,
      g.fassung,
      g.geaendertAm,
      JSON.stringify(g),
      g.fassung - 1,
    ];
    const zusatz = bedingung?.sql?.(werte.length + 1);
    if (bedingung && (!zusatz || !zusatz.und.length || bedingung.gilt?.() === false)) return false;
    const res = await this.pool.query(
      `UPDATE klara_gespraeche SET fassung = $3, geaendert_am = $4, data = $5
        WHERE id = $1 AND konto_id = $2 AND fassung = $6 ${zusatz ? `AND ${zusatz.und.join(" AND ")}` : ""}`,
      [...werte, ...(zusatz?.params ?? [])],
    );
    return (res.rowCount ?? 0) > 0;
  }

  async entferne(kontoId: string, id: string): Promise<boolean> {
    const res = await this.pool.query(
      "DELETE FROM klara_gespraeche WHERE id = $1 AND konto_id = $2",
      [id, kontoId],
    );
    return (res.rowCount ?? 0) > 0;
  }
}

// ------------------------------------------------------------------------------------------------
// DER DIENST
// ------------------------------------------------------------------------------------------------

export type KlaraGespraechGrund =
  | "eingabe"
  | "unbekannt"
  | "antwort_unbekannt"
  | "einwilligung_fehlt"
  | "voll"
  | "konflikt"
  | KlaraAuftragGrund;

export class KlaraGespraechFehler extends Error {
  /**
   * produkt:20261010:assistenz-aktionen-verlauf-ruecknahme: `konflikt` erklärt einer abgelehnten
   * Rücknahme den betroffenen Stand (eigener und aktueller Stand, Weg zum Korrigieren) — nur an die
   * Person selbst, nie ins Prüfprotokoll.
   */
  constructor(
    readonly status: 400 | 404 | 409,
    readonly grund: KlaraGespraechGrund,
    message: string,
    readonly konflikt?: Readonly<Record<string, string | boolean | null>>,
  ) {
    super(message);
    this.name = "KlaraGespraechFehler";
  }
}

export interface KlaraNachrichtEingabe {
  wordPruefsatz?: unknown;
  lueckeId?: unknown;
  lesesprache?: unknown;
  modellLesetext?: unknown;
  von?: unknown;
  modus?: unknown;
  text?: unknown;
  objektbezug?: unknown;
  antwortId?: unknown;
  quellen?: unknown;
  quellenAngaben?: unknown;
  wissensklasse?: unknown;
  grund?: unknown;
}

export interface KlaraSchrittEingabe {
  art?: unknown;
  text?: unknown;
  objektbezug?: unknown;
  stand?: unknown;
}

export interface KlaraGespraechDienstDeps {
  readonly leseantwort?: typeof antwortLesefassung;
  readonly repo: KlaraGespraechRepo;
  /** Ohne Angabe ist keine Antwort aus dem Frageweg ablegbar — jede Antwortkennung wird abgewiesen. */
  readonly antworten?: Pick<AnswerSnapshotRepo, "findRecord">;
  readonly jetzt?: () => number;
  readonly neueId?: () => string;
}

function eingabeFehler(message: string): KlaraGespraechFehler {
  return new KlaraGespraechFehler(400, "eingabe", message);
}

function kurzerText(wert: unknown, max: number, feld: string): string {
  if (typeof wert !== "string" || wert.trim().length === 0 || wert.length > max) {
    throw eingabeFehler(`${feld} ist Pflicht und höchstens ${max} Zeichen lang.`);
  }
  return wert.trim();
}

function wahlweiseText(wert: unknown, max: number, feld: string): string | null {
  if (wert === undefined || wert === null) {
    return null;
  }
  return kurzerText(wert, max, feld);
}

function wahlweiseWahl<T extends string>(
  wert: unknown,
  erlaubt: readonly T[],
  feld: string,
): T | null {
  if (wert === undefined || wert === null) {
    return null;
  }
  if (typeof wert !== "string" || !(erlaubt as readonly string[]).includes(wert)) {
    throw eingabeFehler(`${feld} muss einer der Werte ${erlaubt.join(", ")} sein.`);
  }
  return wert as T;
}

function wahlweiseFassung(wert: unknown, feld: string): number | null {
  if (wert === undefined || wert === null) {
    return null;
  }
  if (typeof wert !== "number" || !Number.isSafeInteger(wert) || wert < 1) {
    throw eingabeFehler(`${feld} muss eine positive ganze Zahl sein.`);
  }
  return wert;
}

/** Prüft einen Objektbezug aus dem Netz — nur die bekannten Felder werden übernommen. */
export function pruefeObjektbezug(roh: unknown): KlaraObjektbezug {
  if (typeof roh !== "object" || roh === null || Array.isArray(roh)) {
    throw eingabeFehler("objektbezug ist Pflicht.");
  }
  const o = roh as Record<string, unknown>;
  const pfad = kurzerText(o.pfad, 300, "objektbezug.pfad");
  // R-1398: dieselbe Regel wie `internerPfad` in der Oberfläche — `//` oder `/\` am Anfang, ein
  // Backslash oder ein Steuerzeichen machen aus dem Pfad eine fremde Adresse.
  // biome-ignore lint/suspicious/noControlCharactersInRegex: genau diese Zeichen werden abgewiesen.
  if (!pfad.startsWith("/") || pfad.startsWith("//") || /[\\\u0000-\u001f\u007f]/.test(pfad)) {
    throw eingabeFehler("objektbezug.pfad muss eine Adresse dieser Anwendung sein.");
  }
  const bezug: {
    -readonly [K in keyof KlaraObjektbezug]: KlaraObjektbezug[K];
  } = {
    pfad,
    seitenName: kurzerText(o.seitenName, 120, "objektbezug.seitenName"),
    objekt: kurzerText(o.objekt, 300, "objektbezug.objekt"),
  };
  const artikelId = wahlweiseText(o.artikelId, 80, "objektbezug.artikelId");
  if (artikelId !== null) {
    bezug.artikelId = artikelId;
  }
  if (o.absatz !== undefined && o.absatz !== null) {
    if (typeof o.absatz !== "number" || !Number.isInteger(o.absatz) || o.absatz < 1) {
      throw eingabeFehler("objektbezug.absatz muss eine positive ganze Zahl sein.");
    }
    bezug.absatz = o.absatz;
  }
  // Klara 03 — dieselbe Regel für jedes neue Feld: bekannt und gültig, sonst abgewiesen; fehlt es,
  // fehlt es auch in der Ablage (kein Füllwert, der etwas behauptet).
  const koId = wahlweiseText(o.koId, 200, "objektbezug.koId");
  if (koId !== null) {
    bezug.koId = koId;
  }
  const fassung = wahlweiseFassung(o.fassung, "objektbezug.fassung");
  if (fassung !== null) {
    bezug.fassung = fassung;
  }
  const modus = wahlweiseWahl(o.modus, MODI_SEITE, "objektbezug.modus");
  if (modus !== null) {
    bezug.modus = modus;
  }
  const pruefstatus = wahlweiseWahl(o.pruefstatus, PRUEFSTAENDE, "objektbezug.pruefstatus");
  if (pruefstatus !== null) {
    bezug.pruefstatus = pruefstatus;
  }
  const lesart = wahlweiseWahl(o.lesart, LESARTEN, "objektbezug.lesart");
  if (lesart !== null) {
    bezug.lesart = lesart;
  }
  const gewaehlt = wahlweiseWahl(o.bezug, BEZUEGE, "objektbezug.bezug");
  if (gewaehlt !== null) {
    bezug.bezug = gewaehlt;
  }
  const auswahl = wahlweiseText(o.auswahl, KLARA_AUSWAHL_MAX, "objektbezug.auswahl");
  if (auswahl !== null) {
    if (gewaehlt !== "markierung") {
      throw eingabeFehler("objektbezug.auswahl gehört nur zum Bezug markierung.");
    }
    bezug.auswahl = auswahl;
  }
  // Nacharbeit 6: der gesendete Seitenkontext. Ein Wortlaut gehört zu einer Kontextart, und ein
  // freies Gespräch hat keinen Seitenkontext.
  const kontextArt = wahlweiseWahl(o.kontextArt, KONTEXTARTEN, "objektbezug.kontextArt");
  const kontextText = wahlweiseText(o.kontextText, KLARA_AUSWAHL_MAX, "objektbezug.kontextText");
  if (kontextArt !== null) {
    if (gewaehlt === "frei") {
      throw eingabeFehler("objektbezug.kontextArt gehört nicht zum freien Gespräch.");
    }
    bezug.kontextArt = kontextArt;
  }
  if (kontextText !== null) {
    if (kontextArt === null) {
      throw eingabeFehler("objektbezug.kontextText gehört zu einer kontextArt.");
    }
    bezug.kontextText = kontextText;
  }
  return bezug;
}

/**
 * Klara 03: Titel, Fassung und Prüfstatus der Quellen einer Antwort. Jede Angabe muss zu einer der
 * genannten Quellen gehören — eine Angabe zu einer Kennung, die die Antwort gar nicht nennt, wäre
 * eine erfundene Quelle.
 */
function quellennummer(value: unknown): number {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 1 || value > 10_000)
    throw eingabeFehler("Ungültiger Kandidatenindex.");
  return value;
}

function quellenAngabenAus(roh: unknown, quellen: readonly string[]): KlaraQuellenAngabe[] {
  if (roh === undefined || roh === null) {
    return [];
  }
  if (!Array.isArray(roh) || roh.length > MAX_QUELLEN) {
    throw eingabeFehler(`quellenAngaben: höchstens ${MAX_QUELLEN} Angaben.`);
  }
  const gesehen = new Set<string>();
  return roh.map((eintrag, i) => {
    if (typeof eintrag !== "object" || eintrag === null || Array.isArray(eintrag)) {
      throw eingabeFehler(`quellenAngaben[${i}] ist keine Angabe.`);
    }
    const e = eintrag as Record<string, unknown>;
    const koId = kurzerText(e.koId, 200, `quellenAngaben[${i}].koId`);
    if (!quellen.includes(koId) || gesehen.has(koId)) {
      throw eingabeFehler(`quellenAngaben[${i}] gehört zu keiner (weiteren) Quelle der Antwort.`);
    }
    gesehen.add(koId);
    if (e.geprueft !== undefined && e.geprueft !== null && typeof e.geprueft !== "boolean") {
      throw eingabeFehler(`quellenAngaben[${i}].geprueft muss true, false oder null sein.`);
    }
    return {
      koId,
      ...(e.originalstelle === undefined
        ? {}
        : { originalstelle: kurzerText(e.originalstelle, KLARA_ANTWORT_MAX, "originalstelle") }),
      ...(e.kandidatenIndex === undefined
        ? {}
        : { kandidatenIndex: quellennummer(e.kandidatenIndex) }),
      titel: kurzerText(e.titel, 300, `quellenAngaben[${i}].titel`),
      fassung: wahlweiseFassung(e.fassung, `quellenAngaben[${i}].fassung`),
      geprueft: typeof e.geprueft === "boolean" ? e.geprueft : null,
    };
  });
}

function quellenAus(roh: unknown): string[] {
  if (roh === undefined || roh === null) {
    return [];
  }
  if (
    !Array.isArray(roh) ||
    roh.length > MAX_QUELLEN ||
    roh.some((q) => typeof q !== "string" || q.length === 0 || q.length > 200)
  ) {
    throw eingabeFehler(`quellen: höchstens ${MAX_QUELLEN} Kennungen.`);
  }
  return [...new Set(roh as string[])];
}

export class KlaraGespraechDienst {
  private readonly leseantwort: typeof antwortLesefassung;
  private readonly repo: KlaraGespraechRepo;
  private readonly antworten: KlaraGespraechDienstDeps["antworten"];
  private readonly jetzt: () => number;
  private readonly neueId: () => string;

  constructor(deps: KlaraGespraechDienstDeps) {
    this.leseantwort = deps.leseantwort ?? antwortLesefassung;
    this.repo = deps.repo;
    this.antworten = deps.antworten;
    this.jetzt = deps.jetzt ?? Date.now;
    this.neueId = deps.neueId ?? randomUUID;
  }

  private jetztIso(): string {
    return new Date(this.jetzt()).toISOString();
  }

  aktuelles(kontoId: string): Promise<KlaraGespraech | null> {
    return this.repo.aktuelles(kontoId);
  }

  async hole(kontoId: string, id: string): Promise<KlaraGespraech> {
    const g = await this.repo.hole(kontoId, id);
    if (!g) {
      // Fremd und unbekannt antworten gleich — die Kennung verrät nichts über fremde Gespräche.
      throw new KlaraGespraechFehler(404, "unbekannt", "Gespräch nicht gefunden.");
    }
    return g;
  }

  async beginne(kontoId: string, objektbezug: unknown): Promise<KlaraGespraech> {
    const bezug = pruefeObjektbezug(objektbezug);
    if ((await this.repo.anzahl(kontoId)) >= KLARA_GESPRAECH_MAX_JE_KONTO) {
      throw new KlaraGespraechFehler(
        409,
        "voll",
        `Es sind höchstens ${KLARA_GESPRAECH_MAX_JE_KONTO} Gespräche gespeichert. Bitte zuerst ältere löschen.`,
      );
    }
    const jetzt = this.jetztIso();
    const g: KlaraGespraech = {
      id: this.neueId(),
      kontoId,
      objektbezug: bezug,
      nachrichten: [],
      letzterSchritt: null,
      einwilligungAm: null,
      angelegtAm: jetzt,
      geaendertAm: jetzt,
      fassung: 1,
    };
    await this.repo.lege(g);
    return g;
  }

  /** Ein tatsächlicher D-Journaleingang, ohne den zuletzt von der Person geöffneten Chat zu ersetzen. */
  async dNormEingang(
    kontoId: string,
    pruefVorgang: string,
    bedingung: NotizSchreibbedingung,
  ): Promise<KlaraGespraech> {
    const id = `d-norm-${createHash("sha256")
      .update(JSON.stringify([kontoId, pruefVorgang]))
      .digest("hex")}`;
    const alt = await this.repo.hole(kontoId, id);
    if (alt) return alt;
    if (!this.repo.legeEinmal || !bedingung.sql)
      throw new KlaraGespraechFehler(409, "herkunft_gesperrt", "Der bedingte D-Eingang fehlt.");
    if ((await this.repo.anzahl(kontoId)) >= KLARA_GESPRAECH_MAX_JE_KONTO)
      throw new KlaraGespraechFehler(
        409,
        "voll",
        "Der eigene Gesprächsbestand ist voll. Keine Ersatzablage.",
      );
    const jetzt = this.jetztIso();
    const g: KlaraGespraech = {
      id,
      kontoId,
      automatisch: { art: "d_normereignis", pruefVorgang },
      objektbezug: {
        pfad: "/aufgaben",
        seitenName: "Persönliche Normprüfung",
        objekt: pruefVorgang,
      },
      nachrichten: [],
      letzterSchritt: null,
      einwilligungAm: null,
      angelegtAm: jetzt,
      geaendertAm: jetzt,
      fassung: 1,
    };
    if (await this.repo.legeEinmal(g, bedingung)) return g;
    const gefunden = await this.repo.hole(kontoId, id);
    if (gefunden) return gefunden;
    throw new KlaraGespraechFehler(
      409,
      "herkunft_gesperrt",
      "Die aktuelle D-Bedingung lässt keinen Eingang zu.",
    );
  }

  /**
   * Liest, ändert und schreibt mit Standvergleich. Ein paralleles Schreiben (zweiter Tab) wird
   * erkannt und bis zu dreimal neu angewandt — nie still überschrieben.
   */
  private async aendere(
    kontoId: string,
    id: string,
    f: (g: KlaraGespraech, jetzt: string) => Promise<KlaraGespraech> | KlaraGespraech,
    bedingung?: NotizSchreibbedingung,
  ): Promise<KlaraGespraech> {
    for (let versuch = 0; versuch < 3; versuch++) {
      const alt = await this.hole(kontoId, id);
      const jetzt = this.jetztIso();
      const neu = { ...(await f(alt, jetzt)), geaendertAm: jetzt, fassung: alt.fassung + 1 };
      if (await this.repo.ersetze(neu, bedingung)) {
        return neu;
      }
    }
    throw new KlaraGespraechFehler(
      409,
      "konflikt",
      "Das Gespräch wurde gleichzeitig an anderer Stelle geändert. Bitte erneut versuchen.",
    );
  }

  async fuegeHinzu(
    kontoId: string,
    id: string,
    eingabe: KlaraNachrichtEingabe,
  ): Promise<{ gespraech: KlaraGespraech; nachricht: KlaraNachricht }> {
    const von = eingabe.von;
    if (von !== "du" && von !== "klara") {
      throw eingabeFehler("von muss du oder klara sein.");
    }
    const modus = eingabe.modus as KlaraModus;
    if (!(von === "du" ? MODI_DU : MODI_KLARA).includes(modus)) {
      throw eingabeFehler(`modus passt nicht zu ${von}.`);
    }
    const text = kurzerText(
      eingabe.text,
      von === "du" ? KLARA_FRAGE_MAX : KLARA_ANTWORT_MAX,
      "text",
    );
    const objektbezug = pruefeObjektbezug(eingabe.objektbezug);
    const mitAntwort = MODI_MIT_ANTWORT.includes(modus);
    if (
      !mitAntwort &&
      (eingabe.antwortId !== undefined ||
        eingabe.quellen !== undefined ||
        eingabe.quellenAngaben !== undefined)
    ) {
      throw eingabeFehler("Nur eine Antwort des Fragewegs trägt Antwortkennung und Quellen.");
    }
    const quellen = mitAntwort ? quellenAus(eingabe.quellen) : [];
    const lesesprache = eingabe.lesesprache;
    if (
      lesesprache !== undefined &&
      (!mitAntwort || (lesesprache !== "de" && lesesprache !== "en" && lesesprache !== "nl"))
    )
      throw eingabeFehler("Ungültige Lesesprache.");
    const quellenAngaben = mitAntwort ? quellenAngabenAus(eingabe.quellenAngaben, quellen) : [];
    const wissensklasse = mitAntwort
      ? wahlweiseText(eingabe.wissensklasse, 40, "wissensklasse")
      : null;
    const grund = modus === "fehler" ? wahlweiseText(eingabe.grund, 40, "grund") : null;
    let antwortId: string | null = null;
    let lesefassungHash: string | undefined;
    let wordPruefsatz: string | undefined;
    if (mitAntwort) {
      const kennung = kurzerText(eingabe.antwortId, 200, "antwortId");
      const record = this.antworten ? await this.antworten.findRecord(kennung) : undefined;
      if (!record || !gehoertNutzer(record, kontoId)) {
        throw new KlaraGespraechFehler(404, "antwort_unbekannt", "Antwort nicht gefunden.");
      }
      antwortId = record.answerId;
      lesefassungHash = record.lesefassungHash;
      if (
        record.wordPruefung &&
        typeof eingabe.wordPruefsatz === "string" &&
        eingabe.wordPruefsatz.length <= KLARA_FRAGE_MAX &&
        modelAnswerTextHash(eingabe.wordPruefsatz) === record.wordPruefung.satzHash
      )
        wordPruefsatz = eingabe.wordPruefsatz.trim();
    }
    let lesefassung: KlaraNachricht["lesefassung"];
    if (quellen.length && (lesesprache === "de" || lesesprache === "en" || lesesprache === "nl")) {
      if (!(await this.hole(kontoId, id)).einwilligungAm)
        throw new KlaraGespraechFehler(
          409,
          "einwilligung_fehlt",
          "Für dieses Gespräch liegt keine Einwilligung vor.",
        );
      const modelltext = eingabe.modellLesetext;
      lesefassung =
        lesefassungHash &&
        typeof modelltext === "string" &&
        modelltext.length > 0 &&
        modelltext.length <= KLARA_ANTWORT_MAX &&
        klaraLesefassungHash(text, lesesprache, modelltext) === lesefassungHash
          ? { sprache: lesesprache, text: modelltext }
          : await this.leseantwort(text, lesesprache);
    }
    const angelegt: { nachricht?: KlaraNachricht } = {};
    const gespraech = await this.aendere(kontoId, id, (g, jetzt) => {
      if (MODI_MIT_EINWILLIGUNG.includes(modus) && !g.einwilligungAm) {
        throw new KlaraGespraechFehler(
          409,
          "einwilligung_fehlt",
          "Für dieses Gespräch liegt keine Einwilligung vor, Fragen an den Frageweg zu schicken.",
        );
      }
      if (g.nachrichten.length >= KLARA_GESPRAECH_MAX_NACHRICHTEN) {
        throw new KlaraGespraechFehler(
          409,
          "voll",
          `Ein Gespräch hält höchstens ${KLARA_GESPRAECH_MAX_NACHRICHTEN} Nachrichten. Bitte ein neues beginnen.`,
        );
      }
      const nachricht: KlaraNachricht = {
        id: this.neueId(),
        von,
        modus,
        text,
        objektbezug,
        antwortId,
        ...(mitAntwort &&
        !quellen.length &&
        typeof eingabe.lueckeId === "string" &&
        eingabe.lueckeId.length > 0 &&
        eingabe.lueckeId.length <= 200
          ? { lueckeId: eingabe.lueckeId }
          : {}),
        quellen,
        ...(lesesprache ? { lesesprache } : {}),
        ...(lesefassung ? { lesefassung } : {}),
        ...(wordPruefsatz ? { wordPruefsatz } : {}),
        ...(quellenAngaben.length > 0 ? { quellenAngaben } : {}),
        wissensklasse,
        grund,
        angelegtAm: jetzt,
      };
      angelegt.nachricht = nachricht;
      return { ...g, nachrichten: [...g.nachrichten, nachricht] };
    });
    const nachricht = angelegt.nachricht;
    if (!nachricht) {
      throw new Error("Nachricht wurde nicht angelegt.");
    }
    return { gespraech, nachricht };
  }

  setzeSchritt(kontoId: string, id: string, eingabe: KlaraSchrittEingabe): Promise<KlaraGespraech> {
    const art = eingabe.art as KlaraSchrittArt;
    if (!SCHRITT_ARTEN.includes(art)) {
      throw eingabeFehler("art muss frage oder hilfe sein.");
    }
    const stand = eingabe.stand as KlaraSchrittStand;
    if (!SCHRITT_STAENDE.includes(stand)) {
      throw eingabeFehler("stand ist unbekannt.");
    }
    const text = kurzerText(eingabe.text, KLARA_FRAGE_MAX, "text");
    const objektbezug = pruefeObjektbezug(eingabe.objektbezug);
    return this.aendere(kontoId, id, (g, jetzt) => {
      // Derselbe Schritt (gleiche Art und gleicher Text) behält seinen Beginn; ein neuer beginnt neu.
      const vorher = g.letzterSchritt;
      const derselbe = vorher?.art === art && vorher.text === text && stand !== "laeuft";
      return {
        ...g,
        letzterSchritt: {
          art,
          text,
          objektbezug,
          stand,
          begonnenAm: derselbe && vorher ? vorher.begonnenAm : jetzt,
          geaendertAm: jetzt,
        },
      };
    });
  }

  setzeEinwilligung(kontoId: string, id: string, erteilt: unknown): Promise<KlaraGespraech> {
    if (typeof erteilt !== "boolean") {
      throw eingabeFehler("erteilt muss true oder false sein.");
    }
    return this.aendere(kontoId, id, (g, jetzt) => ({
      ...g,
      einwilligungAm: erteilt ? (g.einwilligungAm ?? jetzt) : null,
    }));
  }

  /**
   * BPA-13: die KI-Aufträge dieses Gesprächs mit demselben Standvergleich ändern wie jede andere
   * Änderung (kein stilles Überschreiben). `f` darf werfen — dann wird nichts geschrieben.
   */
  aendereKiAuftraege(
    kontoId: string,
    id: string,
    f: (liste: readonly KiAuftragEintrag[], jetzt: string) => readonly KiAuftragEintrag[],
  ): Promise<KlaraGespraech> {
    return this.aendere(kontoId, id, (g, jetzt) => {
      const neu = f(g.kiAuftraege ?? [], jetzt);
      if (neu.length > KLARA_GESPRAECH_MAX_KI_AUFTRAEGE) {
        throw new KlaraGespraechFehler(
          409,
          "voll",
          `Ein Gespräch hält höchstens ${KLARA_GESPRAECH_MAX_KI_AUFTRAEGE} KI-Aufträge. Bitte ein neues beginnen.`,
        );
      }
      return { ...g, kiAuftraege: neu };
    });
  }

  /**
   * BPA-03: die Browseraufträge dieses Gesprächs mit demselben Standvergleich ändern wie jede andere
   * Änderung. `f` darf werfen — dann wird nichts geschrieben.
   */
  aendereBrowserAuftraege(
    kontoId: string,
    id: string,
    f: (liste: readonly BrowserAuftragEintrag[], jetzt: string) => readonly BrowserAuftragEintrag[],
  ): Promise<KlaraGespraech> {
    return this.aendere(kontoId, id, (g, jetzt) => {
      const neu = f(g.browserAuftraege ?? [], jetzt);
      if (neu.length > KLARA_GESPRAECH_MAX_BROWSER_AUFTRAEGE) {
        throw new KlaraGespraechFehler(
          409,
          "voll",
          `Ein Gespräch hält höchstens ${KLARA_GESPRAECH_MAX_BROWSER_AUFTRAEGE} Browseraufträge. Bitte ein neues beginnen.`,
        );
      }
      return { ...g, browserAuftraege: neu };
    });
  }

  loesche(kontoId: string, id: string): Promise<boolean> {
    return this.repo.entferne(kontoId, id);
  }

  // ----------------------------------------------------------------------------------------------
  // Klara 05 (produkt:20261008:klara-aktionen) — Ausführungsaufträge mit fester Grenze.
  // Dieselbe Ablage, derselbe Standvergleich, dieselbe Kontobindung wie das Gespräch; die Regeln der
  // Grenze stehen rein in `klara-auftrag.ts`. Ein Auftrag braucht keine Einwilligung: er geht an
  // keine KI, sondern an vorhandene Produktwege, die ihre Rechte selbst prüfen.
  // ----------------------------------------------------------------------------------------------

  /** Übersetzt einen Regelverstoss der Grenze in die Fehlerform dieses Dienstes. */
  private async mitGrenze<T>(f: () => Promise<T>): Promise<T> {
    try {
      return await f();
    } catch (fehler) {
      if (fehler instanceof KlaraAuftragFehler) {
        throw new KlaraGespraechFehler(fehler.status, fehler.grund, fehler.message);
      }
      throw fehler;
    }
  }

  private static auftragIn(g: KlaraGespraech, auftragId: string): KlaraAuftrag {
    const a = (g.auftraege ?? []).find((x) => x.id === auftragId);
    if (!a) {
      throw new KlaraGespraechFehler(404, "auftrag_unbekannt", "Auftrag nicht gefunden.");
    }
    return a;
  }

  private static ersetzeAuftrag(g: KlaraGespraech, neu: KlaraAuftrag): KlaraGespraech {
    return { ...g, auftraege: (g.auftraege ?? []).map((a) => (a.id === neu.id ? neu : a)) };
  }

  async auftraege(kontoId: string, id: string): Promise<readonly KlaraAuftrag[]> {
    return (await this.hole(kontoId, id)).auftraege ?? [];
  }

  legeAuftragAn(
    kontoId: string,
    id: string,
    eingabe: KlaraAuftragEingabe,
    herkunft?: KlaraServerAuftragHerkunft,
    bedingung?: NotizSchreibbedingung,
  ): Promise<KlaraAuftrag> {
    return this.mitGrenze(async () => {
      if ((eingabe.quelle === "d_routine") !== (herkunft?.art === "d_normereignis"))
        throw new KlaraGespraechFehler(
          400,
          "eingabe",
          "D-Herkunft wird ausschließlich am internen D-Port gesetzt.",
        );
      if (herkunft?.art === "d_normereignis" && !bedingung?.sql)
        throw new KlaraGespraechFehler(
          409,
          "herkunft_gesperrt",
          "Die echte D-Schreibbedingung fehlt.",
        );
      const gleich = (a: KlaraAuftrag) => {
        const h = a.herkunft;
        if (!h || !herkunft || h.art !== herkunft.art || h.eigentuemer !== herkunft.eigentuemer)
          return false;
        return h.art === "routine" && herkunft.art === "routine"
          ? h.routineId === herkunft.routineId && h.lauf === herkunft.lauf
          : h.art === "d_normereignis" &&
              herkunft.art === "d_normereignis" &&
              h.pruefVorgang === herkunft.pruefVorgang;
      };
      const auftragId = this.neueId();
      // Zuerst prüfen, dann schreiben: eine ungültige Eingabe berührt das Gespräch nicht.
      neuerAuftrag(eingabe, kontoId, auftragId, this.jetztIso());
      const g = await this.aendere(
        kontoId,
        id,
        (alt, jetzt) => {
          const vorhanden = herkunft && (alt.auftraege ?? []).find(gleich);
          if (vorhanden) {
            if (vorhanden.herkunft?.abdruck !== herkunft?.abdruck)
              throw new KlaraGespraechFehler(
                409,
                "konflikt",
                "Diese Laufkennung gehört zu anderen Eingaben.",
              );
            return alt;
          }
          const neu = neuerAuftrag(eingabe, kontoId, auftragId, jetzt);
          return {
            ...alt,
            auftraege: mitNeuemAuftrag(alt.auftraege ?? [], herkunft ? { ...neu, herkunft } : neu),
          };
        },
        bedingung,
      );
      const gefunden =
        herkunft &&
        (g.auftraege ?? []).find((a) => gleich(a) && a.herkunft?.abdruck === herkunft.abdruck);
      return gefunden || KlaraGespraechDienst.auftragIn(g, auftragId);
    });
  }

  korrigiereAuftrag(
    kontoId: string,
    id: string,
    auftragId: string,
    eingabe: KlaraKorrekturEingabe,
  ): Promise<KlaraAuftrag> {
    return this.mitGrenze(async () => {
      const g = await this.aendere(kontoId, id, (alt, jetzt) =>
        KlaraGespraechDienst.ersetzeAuftrag(
          alt,
          korrigiere(KlaraGespraechDienst.auftragIn(alt, auftragId), eingabe, jetzt),
        ),
      );
      return KlaraGespraechDienst.auftragIn(g, auftragId);
    });
  }

  /**
   * Beginnt einen Schritt oder meldet sein Ergebnis. Eine Wiederholung mit demselben Schlüssel und
   * Stand schreibt nichts und antwortet mit dem gespeicherten Schritt (`wiederholt: true`).
   */
  /** Ein eigener Auftrag — oder 404 wie bei einem unbekannten Gespräch. */
  async auftrag(kontoId: string, id: string, auftragId: string): Promise<KlaraAuftrag> {
    return KlaraGespraechDienst.auftragIn(await this.hole(kontoId, id), auftragId);
  }

  /**
   * Nacharbeit 2 (Ben): `melder` sagt, wer meldet. Die Tür aus dem Netz meldet immer als `browser`
   * und kann damit keine Wirkung behaupten; die gebundene Serverausführung meldet als `server`.
   */
  setzeAuftragsschritt(
    kontoId: string,
    id: string,
    auftragId: string,
    schluessel: string,
    eingabe: KlaraAuftragSchrittEingabe,
    melder: KlaraMelder = "browser",
    zusatz: KlaraServerZusatz = {},
  ): Promise<{ auftrag: KlaraAuftrag; schritt: KlaraAuftragSchritt; wiederholt: boolean }> {
    return this.mitGrenze(async () => {
      const vorab = KlaraGespraechDienst.auftragIn(await this.hole(kontoId, id), auftragId);
      const probe = setzeAuftragSchritt(
        vorab,
        schluessel,
        eingabe,
        this.jetztIso(),
        melder,
        zusatz,
      );
      if (probe.wiederholt) {
        return probe;
      }
      const lage: { schritt?: KlaraAuftragSchritt; wiederholt: boolean } = { wiederholt: false };
      const g = await this.aendere(kontoId, id, (alt, jetzt) => {
        const r = setzeAuftragSchritt(
          KlaraGespraechDienst.auftragIn(alt, auftragId),
          schluessel,
          eingabe,
          jetzt,
          melder,
          zusatz,
        );
        lage.schritt = r.schritt;
        lage.wiederholt = r.wiederholt;
        return KlaraGespraechDienst.ersetzeAuftrag(alt, r.auftrag);
      });
      if (!lage.schritt) {
        throw new Error("Schritt wurde nicht gesetzt.");
      }
      return {
        auftrag: KlaraGespraechDienst.auftragIn(g, auftragId),
        schritt: lage.schritt,
        wiederholt: lage.wiederholt,
      };
    });
  }

  /** Nacharbeit 2: die vor einer Bearbeitung am Server gelesenen Felder am Schritt festhalten. */
  merkeVorher(
    kontoId: string,
    id: string,
    auftragId: string,
    schluessel: string,
    vorher: { title: string; statement: string },
  ): Promise<KlaraAuftrag> {
    return this.mitGrenze(async () => {
      const g = await this.aendere(kontoId, id, (alt, jetzt) =>
        KlaraGespraechDienst.ersetzeAuftrag(
          alt,
          merkeVorher(KlaraGespraechDienst.auftragIn(alt, auftragId), schluessel, vorher, jetzt),
        ),
      );
      return KlaraGespraechDienst.auftragIn(g, auftragId);
    });
  }

  /** Nacharbeit 4: bestätigte Schreibwirkung festhalten, bevor nachgelesen wird. */
  merkeSchreibwirkung(
    kontoId: string,
    id: string,
    auftragId: string,
    schluessel: string,
    schreibwirkung: KlaraSchreibwirkung,
  ): Promise<KlaraAuftrag> {
    return this.mitGrenze(async () => {
      const g = await this.aendere(kontoId, id, (alt, jetzt) =>
        KlaraGespraechDienst.ersetzeAuftrag(
          alt,
          merkeSchreibwirkung(
            KlaraGespraechDienst.auftragIn(alt, auftragId),
            schluessel,
            schreibwirkung,
            jetzt,
          ),
        ),
      );
      return KlaraGespraechDienst.auftragIn(g, auftragId);
    });
  }

  /** produkt:20261010:assistenz-aktionen-verlauf-ruecknahme: vorherigen bzw. Rücknahmestand festhalten. */
  merkeStaende(
    kontoId: string,
    id: string,
    auftragId: string,
    schluessel: string,
    staende: KlaraStaende,
  ): Promise<KlaraAuftrag> {
    return this.mitGrenze(async () => {
      const g = await this.aendere(kontoId, id, (alt, jetzt) =>
        KlaraGespraechDienst.ersetzeAuftrag(
          alt,
          merkeStaende(KlaraGespraechDienst.auftragIn(alt, auftragId), schluessel, staende, jetzt),
        ),
      );
      return KlaraGespraechDienst.auftragIn(g, auftragId);
    });
  }

  unterbrecheAuftrag(
    kontoId: string,
    id: string,
    auftragId: string,
    fortsetzen: boolean,
    fassung: unknown,
  ): Promise<KlaraAuftrag> {
    return this.mitGrenze(async () => {
      const g = await this.aendere(kontoId, id, (alt, jetzt) =>
        KlaraGespraechDienst.ersetzeAuftrag(
          alt,
          unterbrechung(KlaraGespraechDienst.auftragIn(alt, auftragId), fortsetzen, fassung, jetzt),
        ),
      );
      return KlaraGespraechDienst.auftragIn(g, auftragId);
    });
  }

  brecheAuftragAb(kontoId: string, id: string, auftragId: string): Promise<KlaraAuftrag> {
    return this.mitGrenze(async () => {
      const g = await this.aendere(kontoId, id, (alt, jetzt) =>
        KlaraGespraechDienst.ersetzeAuftrag(
          alt,
          brecheAb(KlaraGespraechDienst.auftragIn(alt, auftragId), jetzt),
        ),
      );
      return KlaraGespraechDienst.auftragIn(g, auftragId);
    });
  }
}

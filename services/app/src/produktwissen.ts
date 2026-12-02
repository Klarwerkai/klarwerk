import { createHash } from "node:crypto";
import type { Pool } from "pg";
import { PRODUKTWISSEN_SPACE } from "../../knowledge-object/public";
import { type Leseausgabe, gueltigeLeseausgabe } from "./produktwissen-lesebilder";
import type { SpaceFassung, SpacesRepo } from "./spaces";

export const PAKET_BYTES = 60 * 1024 * 1024;
const SCHLUESSEL = /^[a-z0-9][a-z0-9.-]{0,127}$/;
export interface Artikel {
  key: string;
  title: string;
  statement: string;
  bodyHtml: string;
  status: string;
  featureIds: string[];
  related: string[];
  sourceRefs?: string[];
}
export interface Paket {
  schema: 1;
  articles: Artikel[];
  readingEdition?: Leseausgabe;
}
export interface ArtikelIndex {
  artikelSha256?: string;
  key: string;
  id: string;
  featureIds: string[];
  lesebilder?: true;
  ablaufgrafik?: true;
}
export function artikelId(key: string): string {
  const b = createHash("sha256")
    .update(`klarwerk-product-knowledge:v1:${key}`)
    .digest()
    .subarray(0, 16);
  b[6] = (b.readUInt8(6) & 15) | 80;
  b[8] = (b.readUInt8(8) & 63) | 128;
  const h = b.toString("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}
export function leseFreigegebenesPaket(datei: unknown, digest: string): Paket | undefined {
  if (
    typeof datei !== "string" ||
    Buffer.byteLength(datei) > PAKET_BYTES ||
    createHash("sha256").update(datei, "utf8").digest("hex") !== digest
  )
    return;
  let p: unknown;
  try {
    p = JSON.parse(datei);
  } catch {
    return;
  }
  if (
    !p ||
    typeof p !== "object" ||
    !("schema" in p) ||
    p.schema !== 1 ||
    !("articles" in p) ||
    !Array.isArray(p.articles) ||
    !p.articles.length ||
    p.articles.length > 3000
  )
    return;
  const byKey = new Map<string, Artikel>();
  const linien = (x: unknown, n: number): x is string[] =>
    Array.isArray(x) && x.every((v) => typeof v === "string" && v.length > 0 && v.length <= n);
  for (const a of p.articles) {
    if (
      !a ||
      typeof a !== "object" ||
      typeof a.key !== "string" ||
      !SCHLUESSEL.test(a.key) ||
      byKey.has(a.key) ||
      ![a.title, a.statement, a.status, a.bodyHtml].every(
        (v) => typeof v === "string" && v.trim(),
      ) ||
      Buffer.byteLength(a.bodyHtml) > 1024 * 1024 ||
      !linien(a.featureIds, 256) ||
      !linien(a.related, 128) ||
      (a.sourceRefs !== undefined && !linien(a.sourceRefs, 4096))
    )
      return;
    byKey.set(a.key, a);
  }
  if (p.articles.some((a) => a.related.some((key: string) => !byKey.has(key)))) return;
  if ("readingEdition" in p) {
    if (!gueltigeLeseausgabe(p.readingEdition, byKey)) return;
    return { schema: 1, articles: p.articles, readingEdition: p.readingEdition };
  }
  return { schema: 1, articles: p.articles };
}

export const PRODUKTWISSEN_SCHEMA = `
CREATE TABLE IF NOT EXISTS produktwissen_installation (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  owner_id text NOT NULL, leser text[] NOT NULL DEFAULT '{}', revision integer NOT NULL,
  sha text NOT NULL, index_liste jsonb NOT NULL, datei text NOT NULL,
  angelegt timestamptz NOT NULL DEFAULT now(), geaendert timestamptz NOT NULL DEFAULT now()
);`;
export interface PaketStand {
  owner: string;
  leser: string[];
  revision: number;
  sha: string;
  anzahl: number;
  angelegt: string;
  geaendert: string;
}
export interface ProduktwissenRepo {
  stand(): Promise<PaketStand | undefined>;
  speichere(owner: string, datei: string, sha: string, index: ArtikelIndex[]): Promise<boolean>;
  leserSpeichern(owner: string, revision: number, leser: string[]): Promise<boolean>;
  paket(sha: string): Promise<string | undefined>;
  index(sha: string): Promise<ArtikelIndex[]>;
}
export class MemoryProduktwissen implements ProduktwissenRepo {
  private info?: PaketStand;
  private raw?: string;
  private liste: ArtikelIndex[] = [];
  async stand() {
    return this.info && structuredClone(this.info);
  }
  async speichere(owner: string, datei: string, sha: string, index: ArtikelIndex[]) {
    if (this.info && this.info.owner !== owner) return false;
    if (this.info?.sha === sha) return true;
    const jetzt = new Date().toISOString();
    this.info = {
      owner,
      leser: this.info?.leser ?? [],
      revision: (this.info?.revision ?? 0) + 1,
      sha,
      anzahl: index.length,
      angelegt: this.info?.angelegt ?? jetzt,
      geaendert: jetzt,
    };
    this.raw = datei;
    this.liste = structuredClone(index);
    return true;
  }
  async leserSpeichern(owner: string, revision: number, leser: string[]) {
    if (!this.info || this.info.owner !== owner || this.info.revision !== revision) return false;
    this.info = {
      ...this.info,
      revision: revision + 1,
      leser: [...leser],
      geaendert: new Date().toISOString(),
    };
    return true;
  }
  async paket(sha: string) {
    return this.info?.sha === sha ? this.raw : undefined;
  }
  async index(sha: string) {
    return this.info?.sha === sha ? structuredClone(this.liste) : [];
  }
}
export class PgProduktwissen implements ProduktwissenRepo {
  constructor(private readonly pool: Pool) {}
  async stand(): Promise<PaketStand | undefined> {
    const {
      rows: [r],
    } = await this.pool.query(
      "SELECT owner_id, leser, revision, sha, jsonb_array_length(index_liste) AS anzahl, angelegt, geaendert FROM produktwissen_installation WHERE singleton",
    );
    return (
      r && {
        owner: r.owner_id,
        leser: r.leser,
        revision: r.revision,
        sha: r.sha,
        anzahl: r.anzahl,
        angelegt: r.angelegt.toISOString(),
        geaendert: r.geaendert.toISOString(),
      }
    );
  }
  async speichere(owner: string, datei: string, sha: string, index: ArtikelIndex[]) {
    const q = await this.pool.query(
      `INSERT INTO produktwissen_installation AS p(owner_id,revision,sha,index_liste,datei) VALUES ($1,1,$2,$3::jsonb,$4)
      ON CONFLICT(singleton) DO UPDATE SET sha=excluded.sha,index_liste=excluded.index_liste,datei=excluded.datei,
      revision=p.revision+1,geaendert=now() WHERE p.owner_id=excluded.owner_id AND p.sha<>excluded.sha RETURNING owner_id`,
      [owner, sha, JSON.stringify(index), datei],
    );
    if (q.rowCount === 1) return true;
    const s = await this.stand();
    return s?.owner === owner && s.sha === sha;
  }
  async leserSpeichern(owner: string, revision: number, leser: string[]) {
    const q = await this.pool.query(
      "UPDATE produktwissen_installation SET leser=$3, revision=revision+1, geaendert=now() WHERE singleton AND owner_id=$1 AND revision=$2",
      [owner, revision, leser],
    );
    return q.rowCount === 1;
  }
  async paket(sha: string): Promise<string | undefined> {
    return (
      await this.pool.query(
        "SELECT datei FROM produktwissen_installation WHERE singleton AND sha=$1",
        [sha],
      )
    ).rows[0]?.datei;
  }
  async index(sha: string): Promise<ArtikelIndex[]> {
    return (
      (
        await this.pool.query(
          "SELECT index_liste FROM produktwissen_installation WHERE singleton AND sha=$1",
          [sha],
        )
      ).rows[0]?.index_liste ?? []
    );
  }
}
export class ProduktwissenSpaces implements SpacesRepo {
  constructor(
    private readonly basis: SpacesRepo,
    private readonly repo: ProduktwissenRepo,
  ) {}
  private async fassung(): Promise<SpaceFassung[]> {
    const s = await this.repo.stand();
    return s
      ? [
          {
            id: PRODUKTWISSEN_SPACE,
            name: "Klarwerk product knowledge",
            zweck: "Product engineering",
            version: s.revision,
            zugang: "mitglieder",
            verantwortlich: s.owner,
            mitglieder: s.leser.map((nutzer) => ({ nutzer, recht: "lesen" })),
            ansichten: [],
            angelegtVon: s.owner,
            geaendertVon: s.owner,
            angelegtAm: s.angelegt,
            geaendertAm: s.geaendert,
          },
        ]
      : [];
  }
  async aktuelle() {
    const [basis, paket] = await Promise.all([this.basis.aktuelle(), this.fassung()]);
    return [...basis.filter((x) => x.id !== PRODUKTWISSEN_SPACE), ...paket];
  }
  fassungen(id: string) {
    return id === PRODUKTWISSEN_SPACE ? this.fassung() : this.basis.fassungen(id);
  }
  lege(f: SpaceFassung) {
    return f.id === PRODUKTWISSEN_SPACE ? Promise.resolve(false) : this.basis.lege(f);
  }
  exklusiv<T>(fn: () => Promise<T>) {
    return this.basis.exklusiv(fn);
  }
}

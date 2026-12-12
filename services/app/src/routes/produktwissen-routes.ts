import { createHash } from "node:crypto";
import type { FastifyPluginAsync, FastifyReply } from "fastify";
import { type AuthService, type SessionUser, istKontozugangAbgelaufen } from "../../../auth";
import type { KoService } from "../../../knowledge-object";
import { PRODUKTWISSEN_SPACE } from "../../../knowledge-object/public";
import type { Guards } from "../http";
import {
  type Artikel,
  PAKET_BYTES,
  type PaketStand,
  type ProduktwissenRepo,
  artikelId,
  leseFreigegebenesPaket,
} from "../produktwissen";
import { ATLAS_LESBARE_VORFASSUNG_SHA256, ATLAS_PAKET_SHA256 } from "../produktwissen-freigabe";
import { darfSehen, sqlSichtbarkeitFuer } from "../sichtbarkeit";
import type { SpacesRepo } from "../spaces";

const artikelHash = (artikel: Artikel) =>
  createHash("sha256").update(JSON.stringify(artikel)).digest("hex");
const TAG = "klarwerk-product-knowledge";
const escapeText = (s: string) =>
  s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

function bodyMitVerweisen(a: Artikel, byKey: Map<string, Artikel>): string {
  const links = a.related.map(
    (key) =>
      `<li><a href="/wissen/${artikelId(key)}">${escapeText(byKey.get(key)?.title ?? key)}</a></li>`,
  );
  const quellen = (a.sourceRefs ?? []).map((ref) => `<li>${escapeText(ref)}</li>`);
  return (
    a.bodyHtml +
    (links.length ? `<h2>Related articles</h2><ul>${links.join("")}</ul>` : "") +
    (quellen.length ? `<h2>Source references</h2><ul>${quellen.join("")}</ul>` : "")
  );
}
interface Dienste {
  produktwissen: ProduktwissenRepo;
  auth: AuthService;
  ko: KoService;
  spaces: SpacesRepo;
}
export function produktwissenRoutes(
  s: Dienste,
  guards: Guards,
  digest = ATLAS_PAKET_SHA256,
): FastifyPluginAsync {
  async function eigentuemer(user: SessionUser, stand: PaketStand | undefined): Promise<boolean> {
    if (stand) return user.id === stand.owner;
    if (user.role !== "admin") return false;
    const id = process.env.KLARWERK_PRODUKTWISSEN_OWNER_ID?.trim();
    const email = process.env.KLARWERK_PRODUKTWISSEN_OWNER_EMAIL?.trim().toLowerCase();
    if ((!id && !email) || (id && id !== user.id)) return false;
    return (await s.auth.listUsers()).some(
      (k) => k.id === user.id && k.approved && (!email || k.email.trim().toLowerCase() === email),
    );
  }
  const fehlt = (reply: FastifyReply) => reply.code(404).send({ error: "NOT_FOUND" });
  const konflikt = (reply: FastifyReply) =>
    reply.code(409).send({ error: "STALE_OR_INCOMPATIBLE_PACK" });
  return async (app) => {
    app.get("/api/admin/produktwissen", async (req, reply) => {
      const user = await guards.requireUser(req, reply);
      if (!user) return;
      const stand = await s.produktwissen.stand();
      if (!(await eigentuemer(user, stand))) return fehlt(reply);
      const konten = (await s.auth.listUsers())
        .filter((k) => k.approved && !istKontozugangAbgelaufen(k, Date.now()))
        .map(({ id, name, email }) => ({ id, name, email }));
      return reply
        .header("Cache-Control", "private, no-store")
        .send({ stand: stand ?? null, owner: user.id, konten });
    });
    app.put<{ Body: { datei?: string } }>(
      "/api/admin/produktwissen/paket",
      {
        bodyLimit: 2 * PAKET_BYTES + 1024,
        onRequest: async (req, reply) => {
          const u = await guards.requireUser(req, reply);
          if (!u) return reply;
          if (!(await eigentuemer(u, await s.produktwissen.stand()))) return fehlt(reply);
        },
      },
      async (req, reply) => {
        const user = await guards.requireUser(req, reply);
        if (!user) return;
        if (!(await eigentuemer(user, await s.produktwissen.stand()))) return fehlt(reply);
        const raw = req.body?.datei;
        const paket = leseFreigegebenesPaket(raw, digest);
        if (!paket || typeof raw !== "string")
          return reply.code(422).send({ error: "UNATTESTED_PACK" });
        const index = paket.articles.map((artikel) => {
          const { key, featureIds } = artikel;
          const ansicht = paket.readingEdition?.articles[key];
          return {
            key,
            id: artikelId(key),
            artikelSha256: artikelHash(artikel),
            featureIds,
            ...(ansicht?.figures.length ? { lesebilder: true as const } : {}),
            ...(ansicht?.flows?.length || ansicht?.path ? { ablaufgrafik: true as const } : {}),
          };
        });
        const done = await s.produktwissen.speichere(user.id, raw, digest, index);
        if (!done) return konflikt(reply);
        return reply.send({ sha: digest, anzahl: index.length });
      },
    );
    app.put<{ Body: { revision?: number; konten?: string[] } }>(
      "/api/admin/produktwissen/leser",
      async (req, reply) => {
        const user = await guards.requireUser(req, reply);
        if (!user) return;
        const stand = await s.produktwissen.stand();
        if (!stand || !(await eigentuemer(user, stand))) return fehlt(reply);
        const { revision, konten } = req.body ?? {};
        if (
          typeof revision !== "number" ||
          !Number.isInteger(revision) ||
          !Array.isArray(konten) ||
          !konten.every((k) => typeof k === "string")
        )
          return reply.code(400).send({ error: "INVALID_ACCOUNTS" });
        const aktiv = new Set(
          (await s.auth.listUsers())
            .filter((k) => k.approved && !istKontozugangAbgelaufen(k, Date.now()))
            .map((k) => k.id),
        );
        if (konten.some((k) => !aktiv.has(k)))
          return reply.code(400).send({ error: "UNKNOWN_ACCOUNT" });
        if (
          !(await s.produktwissen.leserSpeichern(
            user.id,
            revision,
            [...new Set(konten)].filter((k) => k !== user.id),
          ))
        )
          return konflikt(reply);
        return reply.send({ ok: true });
      },
    );
    app.post<{ Body: { offset?: number; sha?: string } }>(
      "/api/admin/produktwissen/laden",
      async (req, reply) => {
        const user = await guards.requireUser(req, reply);
        if (!user) return;
        const stand = await s.produktwissen.stand();
        if (!stand || !(await eigentuemer(user, stand))) return fehlt(reply);
        const { offset, sha } = req.body ?? {};
        if (sha !== stand.sha || sha !== digest) return konflikt(reply);
        if (
          typeof offset !== "number" ||
          !Number.isInteger(offset) ||
          offset < 0 ||
          offset >= stand.anzahl
        )
          return reply.code(400).send({ error: "INVALID_OFFSET" });
        return s.spaces.exklusiv(async () => {
          const paket = leseFreigegebenesPaket(await s.produktwissen.paket(sha), digest);
          if (!paket) return konflikt(reply);
          const byKey = new Map(paket.articles.map((a) => [a.key, a]));
          let added = 0;
          let changed = 0;
          const batch = paket.articles.slice(offset, offset + 12);
          for (const a of batch) {
            const id = artikelId(a.key);
            const artikelSha256 = artikelHash(a);
            const alt = (await s.ko.get(id)) ?? (await s.ko.papierkorbFassungVon(id));
            if (alt) {
              if (alt.spaceId !== PRODUKTWISSEN_SPACE) return konflikt(reply);
              if (
                alt.produktwissenHerkunft?.artikelSha256 !== artikelSha256 ||
                alt.deletedAt ||
                alt.version !== 1
              )
                changed++;
              continue;
            }
            await s.ko.createFromReviewedWorkflow(
              {
                title: a.title,
                statement: a.statement,
                bodyHtml: bodyMitVerweisen(a, byKey),
                author: user.id,
                originalAuthor: user.id,
                neededValidations: 1,
                confidentiality: "vertraulich",
                stufeNurAnheben: true,
                category: "Product engineering",
                type: "technik",
                tags: [TAG, a.status],
              },
              "Atlas",
              async () => {},
              { id, herkunft: { schluessel: a.key, artikelSha256, paketSha256: digest } },
            );
            added++;
          }
          const nextOffset = offset + batch.length;
          return reply.send({
            added,
            retained: batch.length - added - changed,
            changed,
            nextOffset,
            done: nextOffset === paket.articles.length,
          });
        });
      },
    );
    app.get<{ Querystring: { lesebilder?: string; fassung?: string; uebersicht?: string } }>(
      "/api/produktwissen/artikel",
      async (req, reply) => {
        const user = await guards.requirePermission("ko.read", req, reply);
        if (!user) return;
        reply.header("Cache-Control", "private, no-store");
        const { lesebilder, fassung, uebersicht } = req.query;
        const keinZugriff = () =>
          lesebilder !== undefined || uebersicht !== undefined
            ? fehlt(reply)
            : reply.send({ articles: [] });
        if (!user.spaceLesbar?.has(PRODUKTWISSEN_SPACE)) return keinZugriff();
        const stand = await s.produktwissen.stand();
        if (!stand || (user.id !== stand.owner && !stand.leser.includes(user.id)))
          return keinZugriff();
        const lesefreigabe = stand.sha === digest || stand.sha === ATLAS_LESBARE_VORFASSUNG_SHA256;
        const lesbareObjekte = async () => {
          const kos = await s.ko.listForSearch(
            { status: "validiert", tag: TAG },
            sqlSichtbarkeitFuer(user),
          );
          return new Map(
            kos
              .filter((objekt) => objekt.spaceId === PRODUKTWISSEN_SPACE && darfSehen(user, objekt))
              .map((objekt) => [objekt.id, objekt]),
          );
        };
        if (uebersicht === "1") {
          for (const key of ["feature.v20", "guide.start"]) {
            const ziel = await s.ko.get(artikelId(key));
            if (
              ziel &&
              !ziel.deletedAt &&
              !ziel.mergedInto &&
              ziel.status === "validiert" &&
              ziel.spaceId === PRODUKTWISSEN_SPACE &&
              ziel.produktwissenHerkunft?.schluessel === key &&
              darfSehen(user, ziel)
            )
              return reply.send({ id: ziel.id });
          }
          return reply.send({ id: null });
        }
        if (lesebilder !== undefined) {
          if (typeof lesebilder !== "string") return fehlt(reply);
          const ko = await s.ko.get(lesebilder);
          if (
            !ko ||
            ko.deletedAt ||
            ko.mergedInto ||
            ko.spaceId !== PRODUKTWISSEN_SPACE ||
            !darfSehen(user, ko)
          )
            return fehlt(reply);
          if (fassung !== "1" || ko.version !== 1 || ko.status !== "validiert" || !lesefreigabe)
            return reply.send({ figures: [] });
          const herkunft = ko.produktwissenHerkunft;
          const eintrag = (await s.produktwissen.index(stand.sha)).find((a) => a.id === ko.id);
          if (
            (!eintrag?.lesebilder && !eintrag?.ablaufgrafik) ||
            !herkunft ||
            herkunft.schluessel !== eintrag.key
          )
            return reply.send({ figures: [] });
          const paket = leseFreigegebenesPaket(await s.produktwissen.paket(stand.sha), stand.sha);
          const ausgabe = paket?.readingEdition;
          const quelle = paket?.articles.find((a) => a.key === eintrag.key);
          if (!ausgabe || !quelle || artikelHash(quelle) !== herkunft.artikelSha256)
            return reply.send({ figures: [] });
          const ansicht = ausgabe.articles[eintrag.key];
          let illustratedArticles: { id: string; title: string }[] | undefined;
          if (eintrag.key === "feature.v20") {
            const sichtbar = await lesbareObjekte();
            illustratedArticles = paket.articles.flatMap((artikel) => {
              if (!ausgabe.articles[artikel.key]?.figures.length) return [];
              const ziel = sichtbar.get(artikelId(artikel.key));
              if (
                !ziel ||
                ziel.version !== 1 ||
                ziel.produktwissenHerkunft?.schluessel !== artikel.key ||
                ziel.produktwissenHerkunft.artikelSha256 !== artikelHash(artikel)
              )
                return [];
              return [{ id: ziel.id, title: ziel.title }];
            });
          }
          return reply.send({
            illustratedArticles,
            fieldReview: ansicht?.fieldReview,
            flows: ansicht?.flows,
            path: ansicht?.path,
            figures: (ansicht?.figures ?? []).map((bild) => ({
              ...bild,
              data: ausgabe.figures[bild.id]?.data,
            })),
          });
        }
        const [index, sichtbareObjekte] = await Promise.all([
          s.produktwissen.index(stand.sha),
          lesbareObjekte(),
        ]);
        const articles = index.flatMap((eintrag) => {
          const ko = sichtbareObjekte.get(eintrag.id);
          if (!ko) return [];
          if (
            lesefreigabe &&
            ko.version === 1 &&
            ko.produktwissenHerkunft?.schluessel === eintrag.key &&
            (eintrag.artikelSha256
              ? ko.produktwissenHerkunft.artikelSha256 === eintrag.artikelSha256
              : ko.produktwissenHerkunft.paketSha256 === stand.sha)
          ) {
            return [
              {
                id: eintrag.id,
                key: eintrag.key,
                featureIds: eintrag.featureIds,
                lesebilder: eintrag.lesebilder,
                ablaufgrafik: eintrag.ablaufgrafik,
              },
            ];
          }
          return [{ id: eintrag.id, key: eintrag.key, featureIds: eintrag.featureIds }];
        });
        return reply.send({ articles });
      },
    );
  };
}

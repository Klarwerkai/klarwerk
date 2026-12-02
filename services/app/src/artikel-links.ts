import type { FastifyReply, FastifyRequest } from "fastify";
import type { KoService } from "../../knowledge-object";
import type { Guards } from "./http";
import { quellautor } from "./quellautor";
import { sichtbareFuer, sqlSichtbarkeitFuer } from "./sichtbarkeit";

export async function artikelLinks(
  ko: KoService,
  guards: Guards,
  request: FastifyRequest<{ Body: Record<string, unknown> }>,
  reply: FastifyReply,
) {
  reply.header("Cache-Control", "private, no-store");
  const { mode, topic } = request.body;
  if (
    mode !== "retrieval-only" ||
    typeof topic !== "string" ||
    topic.length > 2000 ||
    Object.keys(request.body).some((key) => !["scope", "mode", "topic"].includes(key))
  ) {
    return reply.code(400).send({ error: "INVALID_ARTICLE_SEARCH" });
  }
  const user = request.askSessionUser;
  if (request.authContext?.authKind === "addon" || !user)
    return reply.code(403).send({ error: "FORBIDDEN" });
  const artikel = await ko.findeArtikel(topic.trim(), sqlSichtbarkeitFuer(user));
  const jetzt = await guards.requirePermission("ko.read", request, reply);
  if (!jetzt) return;
  if (jetzt.id !== user.id) return reply.code(403).send({ error: "FORBIDDEN" });
  const articles = sichtbareFuer(jetzt, artikel).map((eintrag) => ({
    id: eintrag.id,
    title: eintrag.title,
    version: eintrag.version,
    author: quellautor(eintrag),
  }));
  return reply.send({ articles });
}

import { expect, it, vi } from "vitest";
import { produktKontextPruefung } from "../../services/app/src/assistenz-faehigkeiten-anbindung";
import { assembleServices, buildApp, inMemoryRepos } from "../../services/app/src/build-app";
import { detectConflictsForKo } from "../../services/app/src/conflict-detection";
import {
  type SemanticPrefilter,
  detectDuplicatesForKo,
  indexKoForDuplicatePrefilter,
  vektorBleibtFuer,
} from "../../services/app/src/duplicate-detection";
import { hintergrundArt } from "../../services/app/src/hintergrundpruefung";
import { artikelId } from "../../services/app/src/produktwissen";
import { PRODUKTWISSEN_SPACE } from "../../services/knowledge-object/src/produktwissen-space";
import { bestandsStempelVon } from "../../services/knowledge-object/src/pruefbasis";
import { ModelProvider, Reasoner } from "../../services/reasoner";
import { erteileKiFreigabe } from "../../services/reasoner/src/testhelfer-ki-freigabe";
import { fixture, sha } from "../produktwissen/fixture";
vi.mock("../../services/app/src/produktwissen-freigabe", async () => ({
  ATLAS_PAKET_SHA256: (await import("../produktwissen/fixture")).sha,
}));

it("sends no handbook passages even with both cloud approvals, while ordinary approved editor text still reaches the provider", async () => {
  const repos = inMemoryRepos();
  const services = assembleServices(repos);
  const external = vi.fn(async () => '{"points": []}');
  const reasoner = new Reasoner(new ModelProvider({ name: "openai", complete: external }));
  services.reasoner = reasoner;
  await erteileKiFreigabe(reasoner, { oeffentlicheKi: true, vertraulicheInhalte: true });
  const app = buildApp(services);
  try {
    const email = "owner@atlas-fixture.example";
    vi.stubEnv("KLARWERK_PRODUKTWISSEN_OWNER_EMAIL", email);
    vi.stubEnv("KLARWERK_PRODUKTWISSEN_OWNER_ID", undefined);
    const password = "Synthetic-fixture-only-2026";
    const user = await services.auth.register({ email, password, name: "Fixture Peter" });
    const sign = await app.inject({
      method: "POST",
      url: "/api/auth/login",
      payload: { email, password },
    });
    const headers = { authorization: `Bearer ${sign.json().token}` };
    const put = await app.inject({
      method: "PUT",
      url: "/api/admin/produktwissen/paket",
      headers,
      payload: { datei: fixture },
    });
    expect(put.statusCode, put.body).toBe(200);
    const load = await app.inject({
      method: "POST",
      url: "/api/admin/produktwissen/laden",
      headers,
      payload: { sha, offset: 0 },
    });
    expect(load.json().added).toBe(2);
    const id = artikelId("fixture.pump");
    const priv = await repos.koRepo.findById(id);
    if (!priv) throw Error("Missing synthetic product article");
    const editor = (task: string, koId: string, text: string) =>
      app.inject({
        method: "POST",
        url: "/api/reasoner",
        headers,
        payload: { task, koId, source: "draft", confidentiality: "intern", locale: "en", text },
      });
    for (const task of ["structure", "assist", "extract"]) {
      const res = await editor(task, id, priv.statement);
      expect([200, 409], `${task}: ${res.body}`).toContain(res.statusCode);
      expect(external, task).not.toHaveBeenCalled();
    }
    const original = await services.ko.create({
      title: "Ordinary sample",
      statement: "A normal maintenance ticket.",
      author: user.id,
      type: "technik",
      category: "Fixture",
      confidentiality: "intern",
    });
    const regular = await editor(
      "extract",
      original.id,
      "After the pump has started, wait for ten seconds and then release the air before checking pressure.",
    );
    expect(regular.statusCode, regular.body).toBe(200);
    expect(external).toHaveBeenCalled();
    external.mockClear();

    // Deliberately pass the raw storage adapter, as a detached worker could see all objects.
    const all = [original, priv];
    const knowledge = {
      get: async (k: string) => all.find((obj) => obj.id === k),
      list: async () => all,
    };
    const check = {
      ko: knowledge,
      conflicts: services.conflicts,
      overlaps: services.overlaps,
      settings: services.overlapSettings,
      reasoner,
    };
    const cf = vi.spyOn(services.conflicts, "detectForSubject");
    const dp = vi.spyOn(services.overlaps, "detectForSubject");
    for (const k of all) {
      await detectConflictsForKo(k.id, check);
      await detectDuplicatesForKo(k.id, check);
    }
    expect(cf).not.toHaveBeenCalled();
    expect(dp).not.toHaveBeenCalled();
    expect(external).not.toHaveBeenCalled();
    expect(bestandsStempelVon([original])).toBe(bestandsStempelVon(all));
    expect(
      hintergrundArt(
        { ...priv, aiCheck: { status: "pending", requestedAt: "2026-01-01T00:00:00.000Z" } },
        Date.now(),
      ),
    ).toBeNull();
    const embed = vi.fn();
    const prefilter = { embedder: { embed }, store: {} } as unknown as SemanticPrefilter;
    // Even an inconsistent legacy classification must not expose the reserved space.
    const mislabeled = { ...priv, confidentiality: "intern" as const };
    await indexKoForDuplicatePrefilter(mislabeled, prefilter);
    expect(vektorBleibtFuer(mislabeled)).toBe(false);
    expect(embed).not.toHaveBeenCalled();
    const features = produktKontextPruefung({
      konten: () => services.auth.listUsers(),
      lesbareSpaces: async () => new Set([PRODUKTWISSEN_SPACE]),
      wissen: knowledge,
    });
    const context = [{ kennung: id, fassung: "1", schutz: "vertraulich" as const }];
    expect(await features.lade?.(user.id, context)).toBeNull();
    expect(await features.pruefe(user.id, context, "ausfuehrung")).toMatchObject({
      art: "kontextrecht",
    });
  } finally {
    await app.close();
    vi.unstubAllEnvs();
  }
});

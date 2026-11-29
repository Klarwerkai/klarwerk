import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { assembleServices, buildApp, inMemoryRepos } from "../../services/app/src/build-app";
import { ABSAGE_MARKE } from "../../services/reasoner/src/provider-model";
import { mitKiFreigabe } from "../../services/reasoner/src/testhelfer-ki-freigabe";
import { aussagen, fallarten, gastnetzEinrichten } from "./semantik-faelle";

function modellUrteil(urteil: string, beleg = "") {
  return JSON.stringify({ urteil, belege: beleg });
}

const transport = vi.hoisted(() => vi.fn(async (_system: string, _user: string) => ""));
// The Team API, source resolution, model prompts and citation checks run as in production.
// Only the external model transport is replaced. It has no network client or credentials.
vi.mock("../../services/reasoner", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../services/reasoner")>()),
  createCappedCloudClientFromEnv: () => ({
    openai: { name: "cloud:openai:test", complete: transport },
    anthropic: undefined,
    gruende: {},
  }),
  createCappedLocalClientFromEnv: () => undefined,
}));

describe("Semantische Teamprüfung von Aussagen gegen die englische Freigabe", () => {
  let app: ReturnType<typeof buildApp>;
  let probe: Awaited<ReturnType<typeof gastnetzEinrichten>>;
  const beispiel = aussagen.en.original;
  beforeAll(async () => {
    const s = assembleServices(inMemoryRepos());
    await s.reasoner.setTaskConfig(mitKiFreigabe({ global: "openai", perTask: {} }));
    app = buildApp(s);
    transport.mockImplementation(async (_system, nutzer) =>
      nutzer.includes("Guest Wi-Fi must provide access to the internal staff network.")
        ? modellUrteil("widersprochen", `${beispiel} [2]`)
        : ABSAGE_MARKE,
    );
    probe = await gastnetzEinrichten(s, app);
  });
  afterAll(async () => {
    await app?.close();
  });
  it.each(["de", "en", "nl"] as const)(
    "liefert den Beleg und die geprüfte Fassung über die Nutzerroute (%s)",
    async (sprache) => {
      for (const art of Object.keys(fallarten) as (keyof typeof fallarten)[]) {
        const eingabe = aussagen[sprache][art];
        const stand = fallarten[art];
        const urteil = { belegt: "bestaetigt", widerspruch: "widersprochen", offen: "offen" }[
          stand
        ];
        // Fixed provider output exercises selection, source numbering, grounding and publication.
        // Model comprehension is measured separately with the real provider.
        transport
          .mockClear()
          .mockResolvedValue(modellUrteil(urteil, stand === "offen" ? "" : `${beispiel} [2]`));
        const res = await probe.fragen(sprache, eingabe);
        expect(res.statusCode, res.body).toBe(200);
        expect(res.json().antwort, eingabe).toMatchObject({
          stand,
          quellen: stand === "offen" ? [] : [{ id: probe.f.ko.id, version: 1, auszug: beispiel }],
        });
        expect(res.json().antwort.pruefung).not.toBe("unvollstaendig");
        if (eingabe === beispiel) {
          expect(transport).not.toHaveBeenCalled();
        } else {
          expect(transport).toHaveBeenCalledTimes(1);
          const [, vorlage] = transport.mock.calls[0] ?? [];
          expect(vorlage).toContain(eingabe);
          expect(vorlage).toContain(beispiel);
          expect(vorlage).toContain(probe.empfang.statement);
        }
      }
    },
  );
  it.each([
    ["unbekannte Quellennummer", `${beispiel} [99]`],
    ["richtiger Text unter der falschen Quelle", `${beispiel} [1]`],
    ["erfundener Beleg", "The staff Wi-Fi is available to visitors. [2]"],
    ["um die Negation verkürztes Zitat", "provide access to the internal staff network. [2]"],
  ])("urteilt bei %s offen", async (_grund, zitat) => {
    transport.mockResolvedValue(modellUrteil("bestaetigt", zitat));
    const res = await probe.fragen("de", aussagen.de.umschreibung);
    expect(res.statusCode, res.body).toBe(200);
    expect(res.json().antwort).toMatchObject({
      stand: "offen",
      quellen: [],
      pruefung: "unvollstaendig",
    });
  });
});

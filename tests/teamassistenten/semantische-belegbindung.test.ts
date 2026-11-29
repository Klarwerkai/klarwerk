import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { assembleServices, buildApp, inMemoryRepos } from "../../services/app/src/build-app";
import { mitKiFreigabe } from "../../services/reasoner/src/testhelfer-ki-freigabe";
import { anfrage } from "./aufbau";
import {
  aussagen,
  bedingung,
  eingabenOhneSatzzeichen,
  fallarten,
  gastnetzEinrichten,
  uebergabeAssistent,
} from "./semantik-faelle";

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
  let s: ReturnType<typeof assembleServices>;
  let probe: Awaited<ReturnType<typeof gastnetzEinrichten>>;
  const beispiel = aussagen.en.original;
  beforeAll(async () => {
    s = assembleServices(inMemoryRepos());
    await s.reasoner.setTaskConfig(mitKiFreigabe({ global: "openai", perTask: {} }));
    app = buildApp(s);
    transport.mockImplementation(async (_system, nutzer) => {
      if (nutzer.includes(`\n${beispiel}\n`)) return modellUrteil("bestaetigt", `${beispiel} [2]`);
      if (nutzer.includes("Guest Wi-Fi must provide access to the internal staff network."))
        return modellUrteil("widersprochen", `${beispiel} [2]`);
      return modellUrteil("offen");
    });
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
        const urteil = {
          belegt: "bestaetigt",
          widerspruch: "widersprochen",
          offen: "offen",
        }[stand];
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
        expect(transport).toHaveBeenCalledTimes(1);
        const [, vorlage] = transport.mock.calls[0] ?? [];
        expect(vorlage).toContain(eingabe);
        expect(vorlage).toContain(beispiel);
        expect(vorlage).toContain(probe.empfang.statement);
      }
    },
  );
  it.each(["de", "en", "nl"] as const)(
    "unterscheidet informell getippte Relativsätze und W-Fragen ohne Interpunktion (%s)",
    async (sprache) => {
      const fall = eingabenOhneSatzzeichen[sprache];
      transport.mockResolvedValue(modellUrteil("bestaetigt", `${beispiel} [2]`));
      const aussage = await probe.fragen(sprache, fall.relativsatz);
      expect(aussage.json().antwort, aussage.body).toMatchObject({
        stand: "belegt",
        quellen: [{ id: probe.f.ko.id, version: 1, auszug: beispiel }],
      });
      expect(aussage.json().antwort.text).not.toContain(fall.fundtext);
      transport.mockResolvedValue(modellUrteil("sachfrage", `${probe.empfang.statement} [1]`));
      for (const sachfrage of [fall.sachfrage, `${fall.sachfrage}?`]) {
        const frage = await probe.fragen(sprache, sachfrage);
        expect(frage.json().antwort, frage.body).toMatchObject({
          stand: "belegt",
          quellen: [
            {
              id: probe.empfang.id,
              version: 1,
              auszug: probe.empfang.statement,
            },
          ],
        });
        expect(frage.json().antwort.text).toContain(fall.fundtext);
      }
    },
  );
  it("liest bei einer wortgleichen Aussage auch die ausdrückliche Einschränkung in derselben Fassung", async () => {
    transport.mockImplementation(async (_system, nutzer) => {
      if (nutzer.includes(`\n${probe.empfang.statement}\n`))
        return modellUrteil("bestaetigt", `${probe.empfang.statement} [1]`);
      if (nutzer.includes("stays open until midnight"))
        return modellUrteil("widersprochen", `${probe.empfang.statement} [1]`);
      return modellUrteil("offen");
    });
    const eingeschraenkt = await uebergabeAssistent(s, app, probe);
    transport.mockClear().mockResolvedValue(modellUrteil("widersprochen", `${bedingung} [3]`));
    const res = await eingeschraenkt.fragen(beispiel);
    expect(res.statusCode, res.body).toBe(200);
    expect(res.json().antwort).toMatchObject({
      stand: "widerspruch",
      quellen: [{ id: eingeschraenkt.ko.id, version: 1, auszug: bedingung }],
    });
    expect(transport).toHaveBeenCalledTimes(1);
    expect(transport.mock.calls[0]?.[1]).toContain(bedingung);
    expect(res.json().antwort.text).not.toContain("sources disagree");
  });
  it("sperrt die Freigabe auch dann, wenn gerade der erwartete offene Prüffall technisch abbricht", async () => {
    const { f } = probe;
    const autor = anfrage(app, f.autor.token);
    const offen = aussagen.en.unbelegteAusnahme;
    const neu = await autor("POST", f.api, {
      teamId: f.team.id,
      definition: {
        ...f.definition,
        beispiele: [...f.definition.beispiele.slice(0, 2), { frage: offen, erwartet: "offen" }],
      },
    });
    expect(neu.statusCode, neu.body).toBe(201);
    const pfad = `${f.api}/${neu.json().id}`;
    const pruefen = (revision: number) =>
      autor("POST", `${pfad}/pruefen`, { revision, sprache: "en" });
    const freigeben = (revision: number) =>
      autor("POST", `${pfad}/freigeben`, { revision, version: 1 });
    function antworten(technischerFehler: boolean) {
      transport.mockImplementation(async (_system, nutzer) => {
        if (nutzer.includes(offen)) return technischerFehler ? "{" : modellUrteil("offen");
        return modellUrteil("widersprochen", `${beispiel} [1]`);
      });
    }
    antworten(true);
    const abbruch = await pruefen(1);
    expect(abbruch.statusCode, abbruch.body).toBe(200);
    const ergebnis = abbruch.json();
    expect(ergebnis.pruefung.bestanden).toBe(false);
    expect(ergebnis.pruefung.faelle[2]).toMatchObject({
      erwartet: "offen",
      ist: "offen",
      pruefung: "unvollstaendig",
      bestanden: false,
    });
    expect((await freigeben(ergebnis.revision)).statusCode).toBe(409);
    antworten(false);
    const nachprobe = await pruefen(ergebnis.revision);
    expect(nachprobe.json().pruefung.bestanden, nachprobe.body).toBe(true);
    antworten(true);
    expect((await freigeben(nachprobe.json().revision)).statusCode).toBe(409);
    antworten(false);
    expect((await freigeben(nachprobe.json().revision)).statusCode).toBe(200);
  });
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

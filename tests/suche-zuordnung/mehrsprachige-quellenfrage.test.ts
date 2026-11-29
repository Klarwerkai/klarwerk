import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { assembleServices, buildApp, inMemoryRepos } from "../../services/app/src/build-app";
import { themenquelleBeiLuecke } from "../../services/ask/src/mehrsprachige-quellensuche";
import { zugeordneteSuchterme } from "../../services/ask/src/service";
import { DeterministicProvider, type KnowledgeRef, ModelProvider } from "../../services/reasoner";
import { mitKiFreigabe } from "../../services/reasoner/src/testhelfer-ki-freigabe";

const transport = vi.hoisted(() => vi.fn(async (_system: string, _frage: string) => ""));
vi.mock("../../services/reasoner", async (original) => ({
  ...(await original<typeof import("../../services/reasoner")>()),
  createCappedCloudClientFromEnv: () => ({
    openai: { name: "cloud:openai:test", complete: transport },
    anthropic: undefined,
    gruende: {},
  }),
  createCappedLocalClientFromEnv: () => undefined,
}));

const standort = "Bright Harbor";
const titel = `${standort} – Guest Wi-Fi policy`;
const satz = `At ${standort}, guest Wi-Fi must not provide access to the internal staff network.`;
const ref: KnowledgeRef = {
  id: "harbor",
  title: titel,
  statement: satz,
  status: "validiert",
  trust: 95,
};

describe("Mehrsprachige Fragen an freigegebene Quellen", () => {
  const s = assembleServices(inMemoryRepos());
  const app = buildApp(s);
  let quelle: string;
  const weitereQuellen: string[] = [];
  let headers: { authorization: string };
  beforeAll(async () => {
    const benutzer = await s.auth.register({
      name: "Test",
      email: "hafen@example.test",
      password: "Test-Passwort-810!",
    });
    const token = await s.auth.login({
      email: "hafen@example.test",
      password: "Test-Passwort-810!",
    });
    headers = { authorization: `Bearer ${token.token}` };
    await s.reasoner.setTaskConfig(mitKiFreigabe({ global: "openai", perTask: {} }));
    const basis = {
      type: "best_practice" as const,
      category: "Technik",
      author: benutzer.id,
      confidentiality: "intern" as const,
    };
    const ko = await s.ko.create({ ...basis, title: titel, statement: satz });
    await s.validation.adminValidate(ko.id, benutzer.id, { erwarteteFassung: 1 });
    quelle = ko.id;
    for (const [title, statement] of [
      ["Oak Dock – Guest Wi-Fi", "At Oak Dock, guest Wi-Fi is available on the ground floor."],
      ["General guest network policy", "Guest Wi-Fi is for registered visitors."],
    ] as const) {
      const andere = await s.ko.create({ ...basis, title, statement });
      await s.validation.adminValidate(andere.id, benutzer.id, { erwarteteFassung: 1 });
      weitereQuellen.push(andere.id);
    }
    await s.ko.create({
      ...basis,
      title: "Bright Harbor Gast-WLAN ENTWURFSQUELLE",
      statement: satz,
    });
    const privat = await s.ko.create({
      ...basis,
      confidentiality: "vertraulich",
      title: "Bright Harbor Guest Wi-Fi PRIVATQUELLE",
      statement: satz,
    });
    await s.validation.adminValidate(privat.id, benutzer.id);
  });
  afterAll(async () => {
    await app.close();
  });

  const fragen = (question: string, locale: string) =>
    app.inject({ method: "POST", url: "/api/ask", headers, payload: { question, locale } });
  it("findet dieselbe Fassung auch vom Suchfeld der Bibliothek aus", async () => {
    for (const q of ["Gast-WLAN", "Guest Wi-Fi", "gastnetwerk", "Guest Wi‑Fi"]) {
      const response = await app.inject({
        method: "GET",
        url: "/api/library/search",
        query: { q, status: "validiert" },
        headers,
      });
      expect(response.statusCode).toBe(200);
      const treffer = response.json() as { id: string; version: number; status: string }[];
      expect(treffer.map((ko) => ko.id)).toEqual(
        expect.arrayContaining([quelle, ...weitereQuellen]),
      );
      expect(treffer.find((ko) => ko.id === quelle)).toMatchObject({
        status: "validiert",
        version: 1,
      });
      expect(treffer.every((ko) => ko.status === "validiert")).toBe(true);
    }
    for (const einzelwort of ["guest", "gast", "wlan"]) {
      expect(zugeordneteSuchterme([einzelwort]).flatMap((paar) => paar.ergaenzt)).not.toContain(
        "gastnetwerk",
      );
    }
  });
  it.each([
    ["de", "Welche Regel gilt für das Gast-WLAN am Standort Bright Harbor?"],
    ["de", "Können Besucher am Bright Harbor per Funk ins Netz der Beschäftigten?"],
    ["en", "Can people visiting Bright Harbor reach employee systems wirelessly?"],
    [
      "nl",
      "Welke afspraken gelden bij Bright Harbor voor bezoekers die draadloos verbinding maken met het personeelsnetwerk?",
    ],
    ["de", "Komme ich in Bright Harbor als Besucher über WLAN an das interne Mitarbeiternetz?"],
    [
      "nl",
      "Kun je in Bright Harbor als buitenstaander via de wifi voor bezoek bij de interne systemen van het personeel komen?",
    ],
    ["en", "Which approved source covers guest Wi-Fi at Bright Harbor?"],
    ["de", "Welche genehmigte Quelle gilt für Gast-WLAN in Bright Harbor?"],
    ["nl", "Welke goedgekeurde bron gaat over het gastnetwerk in Bright Harbor?"],
    ["nl", "Geldt dit voor het gastnetwerk in Bright Harbor?"],
  ])("findet bei %s / %s die echte Fassung und den wörtlichen Beleg", async (sprache, frage) => {
    transport.mockImplementation(async (_system, eingabe) => {
      expect(eingabe).toContain(frage);
      expect(eingabe).not.toMatch(/ENTWURFSQUELLE|PRIVATQUELLE/u);
      const nummer = eingabe
        .split("\n")
        .find((zeile) => zeile.includes(titel))
        ?.match(/^\[(\d+)\]/u)?.[1];
      return nummer ? JSON.stringify({ stellen: [`S${nummer}.1`], bedingungen: [] }) : "";
    });
    const res = await fragen(frage, sprache);
    expect(res.statusCode, res.body).toBe(200);
    const out = res.json();
    expect(out.result).toMatchObject({ answered: true, citedSources: [quelle] });
    expect(out.result.answer).toContain(satz);
    expect(out.quellenStand[quelle]).toBe(1);
  });
  it.each([
    ["de", "Gast-WLAN"],
    ["en", "Guest Wi-Fi"],
    ["nl", "gastnetwerk"],
  ])("die reine Themensuche belegt jeden Geltungsbereich einzeln (%s)", async (locale, frage) => {
    transport.mockClear();
    const response = await fragen(frage, locale);
    expect(response.statusCode).toBe(200);
    const out = response.json();
    const ids = [quelle, ...weitereQuellen];
    expect(out.result.answered).toBe(true);
    expect(new Set(out.result.citedSources)).toEqual(new Set(ids));
    for (const id of ids) expect(out.quellenStand[id]).toBe(1);
    expect(out.result.argumentation).toContainEqual({
      aussage: satz,
      quellen: [quelle],
      belegtDurch: quelle,
    });
    expect(out.result.answer).toContain(
      "At Oak Dock, guest Wi-Fi is available on the ground floor.",
    );
    expect(transport).not.toHaveBeenCalled();
  });
  it("verwendet keinen Kandidaten als Ersatz für eine unbelegte Ausnahme", async () => {
    transport.mockResolvedValue(JSON.stringify({ stellen: [], bedingungen: [] }));
    const res = await fragen(
      "Mag het gastnetwerk in Bright Harbor tijdens onderhoud op het bedrijfsnetwerk?",
      "nl",
    );
    expect(res.json().result).toMatchObject({ answered: false, sources: [], citedSources: [] });
  });
  it.each([
    [
      "de",
      "War das interne Mitarbeiternetz in Bright Harbor beim letzten Test über das Gast-WLAN erreichbar?",
    ],
    ["en", "Is the internal staff network at Bright Harbor reachable over guest Wi-Fi?"],
    ["nl", "Is het interne personeelsnetwerk in Bright Harbor bereikbaar via het gastnetwerk?"],
  ])(
    "hält die freigegebene Standortquelle bei einer offenen Frage auffindbar (%s)",
    async (sprache, frage) => {
      transport.mockResolvedValue(JSON.stringify({ stellen: [], bedingungen: [] }));
      const response = await fragen(frage, sprache);
      expect(response.statusCode).toBe(200);
      const { result, pruefrahmen, quellenStand } = response.json();
      expect(result).toMatchObject({
        answered: false,
        answer: null,
        sources: [],
        citedSources: [],
      });
      expect(quellenStand).not.toHaveProperty(quelle);
      expect(pruefrahmen.themenquelle).toEqual({ id: quelle, titel, fassung: 1 });
    },
  );
  it.each([
    ["Guest Wi-Fi at Unknown Harbor?"],
    ["Compare guest Wi-Fi at Bright Harbor and Oak Dock."],
    ["Is there a vegetarian canteen at Bright Harbor?"],
  ])(
    "zeigt keinen beliebigen Themenlink bei fehlendem oder mehrdeutigem Bezug (%s)",
    async (frage) => {
      transport.mockResolvedValue(JSON.stringify({ stellen: [], bedingungen: [] }));
      const response = await fragen(frage, "en");
      expect(response.statusCode).toBe(200);
      expect(response.json().pruefrahmen.themenquelle).toBeUndefined();
    },
  );
});

describe("Wortlautbindung der semantischen Suche", () => {
  it("wählt bei zwei gleich passenden Standortartikeln keinen willkürlichen Themenlink", () => {
    const gleichfalls = { ...ref, id: "zweiter", title: "Bright Harbor visitor network" };
    const frage = "Is the internal staff network at Bright Harbor reachable over guest Wi-Fi?";
    expect(
      themenquelleBeiLuecke(
        frage,
        [ref, gleichfalls],
        new Map([
          [ref.id, 1],
          [gleichfalls.id, 2],
        ]),
      ),
    ).toBeUndefined();
    expect(themenquelleBeiLuecke(frage, [ref], new Map())).toBeUndefined();
  });
  it.each([
    "Could someone calling in at Bright Harbor use the wireless connection meant for outsiders to reach employee-only systems?",
    "Kun je in Bright Harbor als buitenstaander via de wifi voor bezoek bij de interne systemen van het personeel komen?",
  ])("hält die Standortquelle auch bei umschriebener Besucherrolle erreichbar (%s)", (frage) => {
    expect(themenquelleBeiLuecke(frage, [ref], new Map([[ref.id, 1]]))).toEqual({
      id: ref.id,
      titel,
      fassung: 1,
    });
  });
  it.each([
    [
      "de",
      "Können Geräte aus dem internen Mitarbeiternetz in Bright Harbor einen Laptop eines Besuchers im Gast-WLAN erreichen?",
      false,
    ],
    [
      "en",
      "Can staff devices at Bright Harbor reach a visitor’s laptop from the internal network?",
      false,
    ],
    [
      "nl",
      "Kunnen apparaten op het interne personeelsnetwerk in Bright Harbor de laptop van een bezoeker op het gastnetwerk bereiken?",
      false,
    ],
    ["de", "Ist das interne Mitarbeiternetz in Bright Harbor über das Gast-WLAN erreichbar?", true],
    ["en", "Is the internal staff network at Bright Harbor reachable over guest Wi-Fi?", true],
    [
      "nl",
      "Is het interne personeelsnetwerk in Bright Harbor bereikbaar via het gastnetwerk?",
      true,
    ],
    [
      "de",
      "Ist das Gast-WLAN in Bright Harbor für Mitarbeiter aus dem internen Netz erreichbar?",
      false,
    ],
    [
      "en",
      "Is a visitor device at Bright Harbor accessible from the internal staff network?",
      false,
    ],
    ["nl", "Is het personeelsnetwerk in Bright Harbor vanuit het gastnetwerk bereikbaar?", true],
  ] as const)(
    "belegt die erfragte Zugriffsrichtung auch bei anderer Satzstellung (%s, %s)",
    async (locale, frage, vonGast) => {
      const model = new ModelProvider({
        name: "test",
        complete: async () => JSON.stringify({ stellen: ["S1.1"], bedingungen: [] }),
      });
      const gegenrichtung =
        "At Bright Harbor, staff devices on the internal company network must not connect to visitor devices on the guest Wi-Fi.";
      for (const [statement, erwartet] of [
        [satz, vonGast],
        [gegenrichtung, !vonGast],
      ] as const) {
        const antwort = await model.answer(
          frage,
          [{ ...ref, statement }],
          locale,
          false,
          undefined,
          undefined,
          "quellenfrage",
        );
        expect(antwort).toMatchObject({
          answered: erwartet,
          citedSources: erwartet ? [ref.id] : [],
        });
      }
    },
  );
  it.each([
    ["de", "Darf das Gast-WLAN beim Wartungsfenster ins Mitarbeiternetz?", "Wartungsfenster"],
    ["en", "Can a visitor access the intranet if the manager signs off?", "manager signs off"],
    ["nl", "Werkt het gastnetwerk bij een noodgeval?", "noodgeval"],
  ] as const)(
    "eine allgemeine Regel belegt die Zusatzbedingung nicht (%s)",
    async (locale, frage, aspekt) => {
      const model = new ModelProvider({
        name: "test",
        complete: async () =>
          JSON.stringify({
            stellen: ["S1.1"],
            bedingungen: [{ frage: aspekt, beleg: "guest Wi-Fi" }],
          }),
      });
      expect(
        (await model.answer(frage, [ref], locale, false, undefined, undefined, "quellenfrage"))
          .answered,
      ).toBe(false);
    },
  );
  it.each([
    ["en", "Can guests reach the intranet while the router is being replaced?"],
    ["nl", "Mag het gastnetwerk op het intranet nadat de router is vervangen?"],
    ["nl", "Kan ik op het interne netwerk als de technicus aanwezig is?"],
  ] as const)(
    "eine ungebundene zusätzliche Voraussetzung bleibt offen (%s)",
    async (locale, vraag) => {
      const model = new ModelProvider({
        name: "test",
        complete: async () => JSON.stringify({ stellen: ["S1.1"], bedingungen: [] }),
      });
      expect(
        (await model.answer(vraag, [ref], locale, false, undefined, undefined, "quellenfrage"))
          .answered,
      ).toBe(false);
    },
  );
  it("eine ausdrücklich geregelte Ausnahme zählt auch in einer anderen Sprache", async () => {
    const original =
      "During maintenance approved by the IT manager, the guest network is available in reception.";
    const frage =
      "Ist das Gast-WLAN bei einer Wartung mit Genehmigung des IT-Leiters am Empfang verfügbar?";
    const model = new ModelProvider({
      name: "test",
      complete: async () =>
        JSON.stringify({
          stellen: ["S1.1"],
          bedingungen: [
            { frage: "bei einer Wartung", beleg: "During maintenance" },
            { frage: "Genehmigung des IT-Leiters", beleg: "approved by the IT manager" },
          ],
        }),
    });
    expect(
      await model.answer(
        frage,
        [{ ...ref, statement: original }],
        "de",
        false,
        undefined,
        undefined,
        "quellenfrage",
      ),
    ).toMatchObject({ answered: true, citedSources: [ref.id] });
  });
  it.each([
    ["nl", "nadat de chef mondeling ja heeft gezegd", "guest Wi-Fi", false],
    ["en", "after their supervisor gives a nod", "guest Wi-Fi", false],
    ["de", "wenn ein Kollege den Bildschirm beobachtet", "guest Wi-Fi", false],
    ["en", "while the router is being replaced", "guest Wi-Fi", false],
    ["de", "wenn ein Techniker sie begleitet", "accompanied by a network technician", true],
  ] as const)(
    "bindet den behaupteten Umstand an den Bedingungssatz (%s, %s)",
    async (locale, umstand, beleg, erwartet) => {
      const original =
        "Only while accompanied by a network technician, visitors can use guest Wi-Fi.";
      const model = new ModelProvider({
        name: "test",
        complete: async () =>
          JSON.stringify({
            stellen: ["S1.1"],
            bedingungen: [{ frage: umstand, beleg }],
          }),
      });
      const result = await model.answer(
        `${umstand}?`,
        [{ ...ref, statement: original }],
        locale,
        false,
        undefined,
        undefined,
        "quellenfrage",
      );
      expect(result.answered).toBe(erwartet);
    },
  );
  it.each([true, false])(
    "bindt een samengestelde voorwaarde aan dezelfde geciteerde zin (%s)",
    async (samen) => {
      const vraag =
        "Mag ik het gastnetwerk gebruiken als de dienstdoende IT-manager de geplande onderhoudsperiode heeft goedgekeurd?";
      const deel = "als de dienstdoende IT-manager de geplande onderhoudsperiode heeft goedgekeurd";
      const toestemming = "approved by the on-duty IT manager";
      const eerste = samen
        ? "Guest Wi-Fi is available during a scheduled maintenance window approved by the on-duty IT manager."
        : "Guest Wi-Fi is available when approved by the on-duty IT manager.";
      const elders = "Parking is closed during scheduled maintenance.";
      const model = new ModelProvider({
        name: "test",
        complete: async () =>
          JSON.stringify({
            stellen: samen ? ["S1.1"] : ["S1.1", "S2.1"],
            bedingungen: [{ frage: deel, beleg: toestemming }],
          }),
      });
      const resultaat = await model.answer(
        vraag,
        [
          { ...ref, statement: eerste },
          { ...ref, id: "parking", title: "Parking", statement: elders },
        ],
        "nl",
        false,
        undefined,
        undefined,
        "quellenfrage",
      );
      expect(resultaat.answered).toBe(samen);
    },
  );
  it.each([
    "Guest Wi-Fi must provide access to the internal staff network. [1]",
    "provide access to the internal staff network. [1]",
    `${satz} [2]`,
    `${satz} [1][99]`,
    `${satz} [1][1,999]`,
    `${satz} [1] Uncited addition.`,
  ])("verwirft geänderte, verkürzte und falsch gebundene Antworten (%s)", async (belege) => {
    const model = new ModelProvider({
      name: "test",
      complete: async () => JSON.stringify({ urteil: "sachfrage", belege }),
    });
    const out = await model.answer(
      "Guest Wi-Fi in Bright Harbor?",
      [ref],
      "en",
      false,
      undefined,
      undefined,
      "quellenfrage",
    );
    expect(out).toMatchObject({ answered: false, citedSources: [] });
  });
  it("löst Satz-IDs gegen das Original auf und bietet PDF-/Word-Zeilenumbrüche nicht als eigene Sätze an", async () => {
    const model = new ModelProvider({
      name: "test",
      complete: async (_system, angebot) => {
        expect(angebot).toContain(`S1.1 | ${satz}`);
        expect(angebot).not.toContain("S1.2 |");
        return 'Result:\n```json\n{"stellen":["S1.1"],"bedingungen":[]}\n```';
      },
    });
    const result = await model.answer(
      "Wat geldt er in Bright Harbor voor bezoekers?",
      [
        {
          ...ref,
          bodyText: satz.replace("must not", "\r\nmust not"),
        },
      ],
      "nl",
      false,
      undefined,
      undefined,
      "quellenfrage",
    );
    expect(result).toMatchObject({ answered: true, answer: `${satz} [1]`, citedSources: [ref.id] });
  });
  it.each([
    '{"stellen":["S1.1","S1.9"]}',
    '{"stellen":["S100.1"]}',
    '{"stellen":["S1.1"],"urteil":"offen"}',
    '{"stellen":[]} {"stellen":["S1.1"]}',
    '{"stellen":["S1.1: must provide access"]}',
    '{"stellen":[1]}',
  ])("unbekannte, unklare und frei erfundene Fundstellen bleiben offen (%s)", async (antwort) => {
    const model = new ModelProvider({ name: "test", complete: async () => antwort });
    expect(
      (
        await model.answer(
          "Which rule applies?",
          [ref],
          "en",
          false,
          undefined,
          undefined,
          "quellenfrage",
        )
      ).answered,
    ).toBe(false);
  });
  it.each([
    ["de", "Wie ist das am Standort Bright Harbor mit dem Gast-WLAN?"],
    ["en", "What rules apply at Bright Harbor?"],
    ["nl", "Mogen gasten in Bright Harbor via wifi op het personeelsnetwerk?"],
    ["de", "Wie ist das am Standort Maple Quay mit dem Gast-WLAN?"],
    ["en", "What rules apply at Bright Harbor North?"],
    ["nl", "Mogen gasten in Bright Bay op het personeelsnetwerk?"],
  ] as const)(
    "eine allgemeine Quelle ersetzt den ausdrücklich genannten Standort nicht (%s)",
    async (locale, frage) => {
      const general = {
        ...ref,
        id: "allgemein",
        title: "Guest network",
        statement: "Guest Wi-Fi is available to visitors.",
      };
      const model = new ModelProvider({
        name: "test",
        complete: async () => JSON.stringify({ stellen: ["S2.1"], bedingungen: [] }),
      });
      expect(
        (
          await model.answer(
            frage,
            [ref, general],
            locale,
            false,
            undefined,
            undefined,
            "quellenfrage",
          )
        ).answered,
      ).toBe(false);
    },
  );
  it("ein Modell-Ausfall macht die lexikalische Vorauswahl nicht zum Beleg", async () => {
    const aus = new DeterministicProvider();
    expect(
      (
        await aus.answer(
          "Bright Harbor Ausnahme?",
          [ref],
          "de",
          false,
          undefined,
          undefined,
          "quellenfrage",
        )
      ).answered,
    ).toBe(false);
  });
  it.each([
    ["de", "Kommen Besucher in Bright Harbor per Funk ins interne Netz?"],
    ["en", "Can visitors at Bright Harbor reach the company intranet over wireless?"],
    ["nl", "Kan ik in Bright Harbor via de bezoekerswifi op het intranet?"],
  ] as const)(
    "bietet bei benanntem Standort nur dessen freigegebene Stellen an (%s)",
    async (locale, frage) => {
      const allgemein = {
        ...ref,
        id: "ohne-ort",
        title: "Guest Wi-Fi",
        statement: "Guests must not enter the staff network.",
      };
      const anderswo = {
        ...ref,
        id: "anderer-ort",
        title: "Oak Dock only",
        statement: "Guest Wi-Fi is available at Oak Dock.",
      };
      const model = new ModelProvider({
        name: "test",
        complete: async (_system, prompt) => {
          expect(prompt).toContain(ref.title);
          expect(prompt).not.toContain(allgemein.statement);
          expect(prompt).not.toContain(anderswo.statement);
          const ids = [...prompt.matchAll(/^(S\d+\.\d+) \|/gmu)].map((t) => t[1]);
          return JSON.stringify({ stellen: ids, bedingungen: [] });
        },
      });
      const out = await model.answer(
        frage,
        [allgemein, ref, anderswo],
        locale,
        false,
        undefined,
        undefined,
        "quellenfrage",
      );
      expect(out).toMatchObject({ answered: true, citedSources: [ref.id] });
    },
  );
  it.each([
    ["de", "Was gilt in Bright Harbor und Oak Dock?"],
    ["en", "Compare guest access at Bright Harbor and Oak Dock."],
    ["nl", "Welke regels gelden in Bright Harbor en Oak Dock?"],
  ] as const)("behält beide ausdrücklich verglichenen Standorte (%s)", async (locale, frage) => {
    const zweiterOrt = {
      ...ref,
      id: "dock",
      title: "Oak Dock",
      statement: "Guests at Oak Dock can use the guest network in reception.",
    };
    const nennen = (stellen: string[]) =>
      new ModelProvider({
        name: "test",
        complete: async () => JSON.stringify({ stellen, bedingungen: [] }),
      });
    const antwort = (stellen: string[]) =>
      nennen(stellen).answer(
        frage,
        [ref, zweiterOrt],
        locale,
        false,
        undefined,
        undefined,
        "quellenfrage",
      );
    expect(await antwort(["S1.1", "S2.1"])).toMatchObject({
      answered: true,
      citedSources: [ref.id, zweiterOrt.id],
    });
    expect(await antwort(["S1.1"])).toMatchObject({ answered: false, citedSources: [] });
  });
  it("prüft die gewählte Stelle auch dann, wenn nur ein anderer Absatz den Standort nennt", async () => {
    const allgemeinerSatz = {
      ...ref,
      title: "Company handbook",
      statement: "Visitors use the wireless connection.",
      bodyText: "The Bright Harbor office has a reception.",
    };
    const model = new ModelProvider({
      name: "test",
      complete: async () => JSON.stringify({ stellen: ["S1.1"], bedingungen: [] }),
    });
    const out = await model.answer(
      "Can visitors at Bright Harbor reach the intranet?",
      [allgemeinerSatz],
      "en",
      false,
      undefined,
      undefined,
      "quellenfrage",
    );
    expect(out).toMatchObject({ answered: false, citedSources: [] });
  });
});

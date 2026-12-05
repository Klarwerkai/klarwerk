import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { assembleServices, buildApp, inMemoryRepos } from "../../services/app/src/build-app";
import { schluesselBetrachter, sichtbarkeitsfilterFuer } from "../../services/app/src/sichtbarkeit";
import { klaraLesefassungHash } from "../../services/ask";
import { mitKiFreigabe } from "../../services/reasoner/src/testhelfer-ki-freigabe";

const transport = vi.hoisted(() => vi.fn(async (_system: string, _frage: string) => ""));
const verbindung = vi.hoisted(() => ({ aktiv: true }));
vi.mock("../../services/reasoner", async (original) => ({
  ...(await original<typeof import("../../services/reasoner")>()),
  createCappedCloudClientFromEnv: () => ({
    openai: verbindung.aktiv ? { name: "cloud:openai:test", complete: transport } : undefined,
    gruende: {},
  }),
  createCappedLocalClientFromEnv: () => undefined,
}));

const personal = [
  [
    "de",
    "Probezeit",
    "Die Probezeit beträgt sechs Monate.",
    "Was ist die Probezeit?",
    "Wie lange dauert die Probezeit?",
  ],
  [
    "en",
    "Probation period",
    "The probation period is six months.",
    "What is the probation period?",
    "How long is the probation period?",
  ],
  [
    "nl",
    "Proeftijd",
    "De proeftijd is zes maanden.",
    "Wat is de proeftijd?",
    "Hoe lang is de proeftijd?",
  ],
] as const;
const brille = "Nordkai – Schutzbrille in der Schleiferei";
const vorschrift =
  "In der Schleiferei am Nordkai ist beim Arbeiten an den Maschinen eine Schutzbrille zu tragen.";
const bahn = "Für den Arbeitsweg stellt die Firma eine Monatskarte für die Bahn bereit.";
const umschreibungen = [
  ["de", "Muss ich am Nordkai beim Schleifen meine Augen schützen?"],
  ["de", "Muss ich beim Schleifen meine Augen schützen?"],
  ["en", "Is eye protection required in the grinding shop at Nordkai?"],
  ["en", "Is eye protection required in the grinding shop?"],
  ["nl", "Moet je in de slijperij van Nordkai oogbescherming dragen?"],
  ["nl", "Moet je in de slijperij oogbescherming dragen?"],
] as const;

async function aufbau(modell: boolean, fuellbestand: number) {
  verbindung.aktiv = modell;
  const repos = inMemoryRepos();
  const s = assembleServices(repos);
  const app = buildApp(s);
  const password = "Testkonto-Abnahme-810!";
  const admin = await s.auth.register({
    name: "Freigabe",
    email: "freigabe@example.test",
    password,
  });
  const autorToken = await s.auth.login({ email: "freigabe@example.test", password });
  const angelegt = await app.inject({
    method: "POST",
    url: "/api/users",
    headers: { authorization: `Bearer ${autorToken.token}` },
    payload: { name: "Leserin", email: "lesen@example.test", password, role: "viewer" },
  });
  expect(angelegt.statusCode, angelegt.body).toBe(201);
  const leserToken = await s.auth.login({ email: "lesen@example.test", password });
  const headers = { authorization: `Bearer ${leserToken.token}` };
  if (modell) await s.reasoner.setTaskConfig(mitKiFreigabe({ global: "openai", perTask: {} }));
  async function artikel(title: string, statement: string, freigabe = true, vertraulich = false) {
    const ko = await s.ko.create({
      title,
      statement,
      category: "Betrieb",
      type: "best_practice",
      author: admin.id,
      confidentiality: vertraulich ? "vertraulich" : "intern",
    });
    if (freigabe) await s.validation.adminValidate(ko.id, admin.id, { erwarteteFassung: 1 });
    return ko.id;
  }
  const ids = new Map<string, string>();
  for (const [, titel, satz] of personal) ids.set(titel, await artikel(titel, satz));
  // Im größeren Bestand teilen viele Freigaben nur den Standort oder nur das Thema.
  for (let i = 0; i < fuellbestand / 2; i++) {
    await artikel(
      `Schutzbrille Ausgabe ${i}`,
      `Im Lager ${i} liegt eine Ersatz-Schutzbrille bereit.`,
    );
    await artikel(`Nordkai – Aushang ${i}`, `Am Nordkai hängt der Aushang ${i} am Tor.`);
  }
  ids.set(brille, await artikel(brille, vorschrift));
  ids.set("Fahrkarte", await artikel("Fahrkarte", bahn));
  await artikel(
    "Nordkai – Gast-WLAN",
    "Am Nordkai darf das Gast-WLAN keinen Zugang zum internen Mitarbeiternetz bieten.",
  );
  for (let i = 0; i < fuellbestand; i++)
    await artikel(`Briefpost ${i}`, "Briefpost wird morgens abgeholt.");
  await artikel("Schutzbrille im ENTWURF", "Entwurfsmerkmal", false);
  await artikel("Schutzbrille VERTRAULICH", "Vertraulichkeitsmerkmal", true, true);
  const privat = await artikel("Schutzbrille PRIVAT", "Raumkennzeichen");
  const raum = await app.inject({
    method: "POST",
    url: "/api/spaces",
    headers: { authorization: `Bearer ${autorToken.token}` },
    payload: {
      name: "Interne Entwicklung",
      zweck: "Entwürfe",
      verantwortlich: admin.id,
      zugang: "mitglieder",
      mitglieder: [],
      ansichten: [],
    },
  });
  expect(raum.statusCode, raum.body).toBe(201);
  await s.ko.setLeadingSpace(privat, raum.json().id, admin.id, null);
  expect((await app.inject({ url: `/api/kos/${privat}`, headers })).statusCode).toBe(404);
  const fragen = async (question: string, locale: string, nurLesen = false) => {
    const response = await app.inject({
      method: "POST",
      url: "/api/ask",
      headers,
      payload: {
        question,
        locale,
        ...(nurLesen ? { mode: "retrieval-only" } : { getippteAussagePruefen: true }),
      },
    });
    expect(response.statusCode, response.body).toBe(200);
    return response.json();
  };
  // Der Dienst direkt, mit dem engsten Betrachter: nur „intern“, nur offene Arbeitsräume.
  const direkt = (question: string, locale: "de" | "en" | "nl", titelfrageMitModell: boolean) =>
    s.ask.ask(
      question,
      angelegt.json().id,
      locale,
      { validatedOnly: true, titelfrageMitModell },
      sichtbarkeitsfilterFuer(schluesselBetrachter(new Set())),
    );
  const rolle = (aus: Awaited<ReturnType<typeof direkt>>) => s.ask.antwortRolleVon(aus);
  const beleg = (answerId: string | null) => repos.answerSnapshots.findRecord(answerId ?? "");
  return { app, ids, fragen, artikel, direkt, rolle, beleg };
}

describe("Ask Klara – eindeutige Titel ohne Modell", () => {
  let probe: Awaited<ReturnType<typeof aufbau>>;
  beforeAll(async () => {
    probe = await aufbau(false, 0);
  });
  afterAll(() => probe?.app.close());
  beforeEach(() => {
    transport.mockReset();
  });
  it.each(personal)(
    "liefert in %s den Wortlaut und die richtige Fassung",
    async (locale, titel, satz, allgemein, dauer) => {
      const id = probe.ids.get(titel) ?? "";
      for (const nurLesen of [false, true]) {
        for (const frage of [allgemein, dauer]) {
          const aus = await probe.fragen(frage, locale, nurLesen);
          expect(aus.result).toMatchObject({ answered: true, answer: satz, citedSources: [id] });
          expect(aus.quellenStand).toEqual({ [id]: 1 });
        }
      }
      expect(transport).not.toHaveBeenCalled();
    },
  );
  it("verwechselt die Dauer nicht mit einer unbelegten Ausnahme oder dem Termin einer anderen Sache", async () => {
    await probe.artikel(
      "Einarbeitung",
      "Die Personalabteilung prüft die Unterlagen nach drei Monaten.",
    );
    for (const frage of [
      "Wie lange dauert die Einarbeitung?",
      "Kann man die Probezeit verlängern?",
    ]) {
      expect((await probe.fragen(frage, "de")).result).toMatchObject({
        answered: false,
        citedSources: [],
      });
    }
    expect(transport).not.toHaveBeenCalled();
  });
  it.each(personal)(
    "bleibt ohne Modell auch mit Modellwunsch beim Wortlaut (%s)",
    async (locale, titel, satz, allgemein) => {
      const id = probe.ids.get(titel) ?? "";
      const aus = await probe.direkt(allgemein, locale, true);
      expect(aus.result).toMatchObject({ answered: true, answer: satz, citedSources: [id] });
      expect(aus.quellenStand).toEqual({ [id]: 1 });
      expect(probe.rolle(aus)?.stufe).toBe("deterministic");
      expect(transport).not.toHaveBeenCalled();
    },
  );
  it("der genaue Titel öffnet keine Quelle aus einem fremden Arbeitsraum", async () => {
    for (const nurLesen of [false, true]) {
      const aus = await probe.fragen("Was ist die Schutzbrille PRIVAT?", "de", nurLesen);
      expect(aus.result).toMatchObject({ answered: false, citedSources: [] });
      expect(aus.quellenStand).toEqual({});
    }
    expect(transport).not.toHaveBeenCalled();
  });
  it("nennt beide Freigaben, wenn eine weitere relevante Quelle abweicht", async () => {
    const erste = await probe.artikel("Abgabe Frist", "Die Abgabe erfolgt am Montag.");
    const zweite = await probe.artikel(
      "Abgabe Frist Sondertarif",
      "Die Abgabe erfolgt am Dienstag.",
    );
    const aus = await probe.fragen("Was ist die Abgabe Frist?", "de");
    expect(aus.result.knowledgeClass).toBe("ungeprueft");
    expect(new Set(aus.result.citedSources)).toEqual(new Set([erste, zweite]));
  });
});

describe.each([0, 20])(
  "Ask Klara – Quellenauswahl mit %i zusätzlichen Artikeln",
  (fuellbestand) => {
    let probe: Awaited<ReturnType<typeof aufbau>>;
    beforeAll(async () => {
      probe = await aufbau(true, fuellbestand);
    });
    afterAll(() => probe?.app.close());
    beforeEach(() => {
      transport.mockReset();
    });

    // Das Modell wählt die Stelle, sobald sie vorliegt, und nennt wie bei einer gewöhnlichen
    // Frage keine Sonderbedingung. Den Umstand muss der zitierte Satz selbst belegen.
    const waehleVorschrift = (frage: string, terms: readonly string[]) =>
      transport.mockImplementation(async (_system, input) => {
        if (input === frage) return JSON.stringify({ terms });
        const quelle = input.split("\n").find((zeile) => zeile.endsWith(`| ${vorschrift}`));
        const stelle = quelle?.split(" | ")[0];
        return JSON.stringify({ stellen: stelle ? [stelle] : [], bedingungen: [] });
      });
    const thema = [
      "goggles",
      "Schutzbrille",
      "veiligheidsbril",
      "grinding",
      "Schleiferei",
      "slijperij",
    ];
    // Nennt die Frage den Standort, trifft hier nur ein Suchwort die Quelle – und ebenso
    // viele andere Freigaben. Dann entscheidet der genannte Standort mit.
    const umschrieben = [
      "veiligheidsbril",
      "oogbescherming",
      "slijperij",
      "goggles",
      "eyewear",
      "grinding",
      "Schutzbrille",
      "Augenschutz",
    ];

    it.each(umschreibungen)("%s / %s", async (locale, frage) => {
      waehleVorschrift(frage, frage.includes("Nordkai") ? umschrieben : thema);
      const id = probe.ids.get(brille) ?? "";
      const aus = await probe.fragen(frage, locale);
      expect(aus.result).toMatchObject({ answered: true, citedSources: [id] });
      expect(aus.result.answer).toContain(vorschrift);
      expect(aus.quellenStand[id]).toBe(1);
      expect(transport.mock.calls).toHaveLength(fuellbestand ? 2 : 1);
      for (const [, eingabe] of transport.mock.calls) {
        expect(eingabe).not.toMatch(
          /Raumkennzeichen|VERTRAULICH|Vertraulichkeitsmerkmal|ENTWURF|Entwurfsmerkmal|PRIVAT/u,
        );
      }
    });
    it.each([
      ["de", "Muss ich am Standort Oak Dock beim Schleifen meine Augen schützen?"],
      ["en", "Is eye protection required in the grinding shop at Oak Dock?"],
      ["nl", "Moet je in de slijperij bij Oak Dock oogbescherming dragen?"],
      ["de", "Muss ich am Südkai beim Schleifen meine Augen schützen?"],
      ["en", "Is eye protection required in the grinding shop at Southport?"],
      ["nl", "Moet je in de slijperij van Zuidhaven oogbescherming dragen?"],
    ] as const)(
      "ein unbekannter Standort erhält nicht die Regel des Nordkais (%s)",
      async (locale, frage) => {
        waehleVorschrift(frage, thema);
        const aus = await probe.fragen(frage, locale);
        expect(aus.result).toMatchObject({ answered: false, answer: null, citedSources: [] });
        expect(aus.quellenStand).toEqual({});
      },
    );
    it.each([
      [
        "de",
        "Gilt die Schutzbrille bei einem Austausch der Schleifscheibe unter Aufsicht eines Vorgesetzten?",
      ],
      ["de", "Muss ich beim Reinigen der Schleiferei meine Augen schützen?"],
      ["de", "Muss ich beim Schleifen von Hand ohne Maschinen im Freien meine Augen schützen?"],
      ["nl", "Mag de oogbescherming af tijdens onderhoud in de slijperij?"],
    ] as const)(
      "ein im Original nicht genannter Umstand bleibt offen (%s / %s)",
      async (locale, frage) => {
        waehleVorschrift(frage, thema);
        const aus = await probe.fragen(frage, locale);
        expect(transport.mock.calls.some(([, input]) => input.includes(vorschrift))).toBe(true);
        expect(aus.result).toMatchObject({ answered: false, answer: null, citedSources: [] });
        expect(aus.quellenStand).toEqual({});
      },
    );
    it("sucht genau einmal nach, wenn die Wortauswahl die tragende Quelle verdeckt", async () => {
      const frage = "Gilt am Nordkai neben den internen Regeln eine Pflicht zum Augenschutz?";
      waehleVorschrift(frage, thema);
      const id = probe.ids.get(brille) ?? "";
      const aus = await probe.fragen(frage, "de");
      expect(aus.result).toMatchObject({ answered: true, citedSources: [id] });
      expect(aus.quellenStand[id]).toBe(1);
      const vorgelegt = transport.mock.calls.filter(([, input]) => input.includes("S1.1 |"));
      expect(vorgelegt).toHaveLength(2);
      expect(vorgelegt[0]?.[1]).not.toContain(vorschrift);
      expect(transport.mock.calls).toHaveLength(fuellbestand ? 3 : 2);
      for (const [, eingabe] of transport.mock.calls) {
        expect(eingabe).not.toMatch(
          /Raumkennzeichen|VERTRAULICH|Vertraulichkeitsmerkmal|ENTWURF|Entwurfsmerkmal|PRIVAT/u,
        );
      }
    });
    it.each(personal)(
      "der eindeutige Titel geht auf Wunsch zuerst an das Modell und bleibt belegt (%s)",
      async (locale, titel, satz, allgemein, dauer) => {
        const id = probe.ids.get(titel) ?? "";
        for (const frage of [allgemein, dauer]) {
          transport.mockReset();
          transport.mockResolvedValue(JSON.stringify({ stellen: ["S1.1"], bedingungen: [] }));
          const aus = await probe.direkt(frage, locale, true);
          expect(transport).toHaveBeenCalledTimes(1);
          expect(transport.mock.calls[0]?.[1]).toContain(`[1] ${titel}\nS1.1 | ${satz}`);
          expect(transport.mock.calls[0]?.[1]).not.toContain("[2]");
          expect(aus.result).toMatchObject({
            answered: true,
            answer: `${satz} [1]`,
            citedSources: [id],
          });
          expect(aus.quellenStand).toEqual({ [id]: 1 });
          expect(probe.rolle(aus)?.stufe).not.toBe("deterministic");
        }
      },
    );
    it("belegt das Modell die Titelquelle nicht, gilt ihr freigegebener Wortlaut", async () => {
      const [locale, titel, satz, allgemein] = personal[0];
      const id = probe.ids.get(titel) ?? "";
      for (const antwort of [JSON.stringify({ stellen: [], bedingungen: [] }), "kein JSON"]) {
        transport.mockReset();
        transport.mockResolvedValue(antwort);
        const aus = await probe.direkt(allgemein, locale, true);
        expect(transport).toHaveBeenCalledTimes(1);
        expect(aus.result).toMatchObject({ answered: true, answer: satz, citedSources: [id] });
        expect(aus.quellenStand).toEqual({ [id]: 1 });
        expect(probe.rolle(aus)?.stufe).toBe("deterministic");
      }
    });
    it("ohne den Wunsch bleibt der Titelweg auch bei laufendem Modell wörtlich", async () => {
      const [locale, titel, satz, allgemein] = personal[0];
      const aus = await probe.direkt(allgemein, locale, false);
      expect(aus.result).toMatchObject({
        answered: true,
        answer: satz,
        citedSources: [probe.ids.get(titel)],
      });
      expect(transport).not.toHaveBeenCalled();
    });
    it("eine unbelegte Frage bleibt eine Wissenslücke", async () => {
      transport.mockImplementation(async (_system, input) =>
        JSON.stringify(
          input.includes("S1.1 |")
            ? { stellen: [], bedingungen: [] }
            : { terms: ["ferry", "fähre", "veerboot"] },
        ),
      );
      const aus = await probe.fragen("What time does the last ferry leave?", "en");
      expect(aus.result).toMatchObject({ answered: false, answer: null, citedSources: [] });
      expect(aus.quellenStand).toEqual({});
    });
    it("findet ebenso einen anderssprachigen Beleg aus einem weiteren Fachgebiet", async () => {
      const frage = "Can I commute by rail at company expense?";
      transport.mockImplementation(async (_system, input) => {
        if (input === frage)
          return JSON.stringify({ terms: ["commute", "Fahrkarte", "trein", "Monatskarte"] });
        const stelle = input
          .split("\n")
          .find((zeile) => zeile.endsWith(`| ${bahn}`))
          ?.split(" | ")[0];
        return JSON.stringify({ stellen: stelle ? [stelle] : [], bedingungen: [] });
      });
      const aus = await probe.fragen(frage, "en");
      expect(aus.result).toMatchObject({
        answered: true,
        citedSources: [probe.ids.get("Fahrkarte")],
      });
      expect(aus.result.answer).toContain(bahn);
    });
    it("die Pflicht beim Schleifen belegt keine Ausnahme während der Wartung", async () => {
      const frage = "May we waive eye protection during maintenance in the grinding shop?";
      transport.mockImplementation(async (_system, input) => {
        if (input === frage)
          return JSON.stringify({
            terms: ["Schutzbrille", "Schleiferei", "grinding", "slijperij"],
          });
        const stelle = input
          .split("\n")
          .find((zeile) => zeile.endsWith(`| ${vorschrift}`))
          ?.split(" | ")[0];
        return JSON.stringify({ stellen: stelle ? [stelle] : [], bedingungen: [] });
      });
      const aus = await probe.fragen(frage, "en");
      expect(transport.mock.calls.some(([, input]) => input.includes(vorschrift))).toBe(true);
      expect(aus.result).toMatchObject({ answered: false, answer: null, citedSources: [] });
    });
    it("der reine Leseweg sendet auch bei laufendem Modell keine Umschreibung", async () => {
      const aus = await probe.fragen(
        "Is eye protection required in the grinding shop?",
        "en",
        true,
      );
      expect(aus.result).toMatchObject({ answered: false, citedSources: [] });
      expect(transport).not.toHaveBeenCalled();
    });
    it.each([
      [
        "en",
        "Is eye protection required in the grinding shop?",
        "Is eye protection required in the grinding shop at Southport?",
        "Safety goggles must be worn in the grinding shop at Nordkai when working on the machines.",
      ],
      [
        "nl",
        "Moet je in de slijperij oogbescherming dragen?",
        "Moet je in de slijperij van Zuidhaven oogbescherming dragen?",
        "In de slijperij aan de Nordkai is bij het werken aan de machines een veiligheidsbril verplicht.",
      ],
    ] as const)(
      "die Lesefassung gibt nur die gewählten Originalsätze wieder (%s)",
      async (locale, frage, andererOrt, wiedergabe) => {
        // Das Modell wählt die Stelle und liefert dazu, was `lesefassung` aus ihrer ID macht.
        const modell = (lesefassung: (stelle: string) => unknown) =>
          transport.mockImplementation(async (_system, input) => {
            if (input === frage || input === andererOrt) return JSON.stringify({ terms: thema });
            const stelle = input
              .split("\n")
              .find((zeile) => zeile.endsWith(`| ${vorschrift}`))
              ?.split(" | ")[0];
            return JSON.stringify(
              stelle
                ? { stellen: [stelle], bedingungen: [], lesefassung: lesefassung(stelle) }
                : { stellen: [], bedingungen: [] },
            );
          });
        const id = probe.ids.get(brille) ?? "";
        modell((stelle) => ({ [stelle]: wiedergabe }));
        const mit = await probe.direkt(frage, locale, true);
        const original = mit.result.answer ?? "";
        const text = original.replace(vorschrift, wiedergabe);
        expect(mit.result).toMatchObject({ answered: true, citedSources: [id] });
        expect(original).toContain(vorschrift);
        expect(original).not.toContain(wiedergabe);
        expect(mit.result.lesefassung).toEqual({ sprache: locale, text });
        expect(mit.quellenStand?.[id]).toBe(1);
        const gebunden = await probe.beleg(mit.answerId);
        expect(gebunden?.lesefassungHash).toBe(klaraLesefassungHash(original, locale, text));
        expect(JSON.stringify(gebunden)).not.toContain(wiedergabe);
        // Dafür gab es keinen eigenen Modellaufruf.
        const aufrufe = transport.mock.calls.length;

        // Ohne Opt-in wird die Wiedergabe weder angefordert noch herausgegeben oder gebunden.
        transport.mockClear();
        const ohne = await probe.direkt(frage, locale, false);
        expect(ohne.result).toMatchObject({ answered: true, answer: original });
        expect(ohne.result.lesefassung).toBeUndefined();
        expect((await probe.beleg(ohne.answerId))?.lesefassungHash).toBeUndefined();
        expect(transport.mock.calls).toHaveLength(aufrufe);
        expect(transport.mock.calls.some(([system]) => system.includes("lesefassung"))).toBe(false);
        expect((await probe.fragen(frage, locale)).result.lesefassung).toBeUndefined();

        // Eine unbrauchbare Wiedergabe entfällt; die belegte Originalantwort bleibt.
        for (const unbrauchbar of [
          (stelle: string) => ({ [stelle]: `${wiedergabe} [9]` }),
          (stelle: string) => ({ [stelle]: `${wiedergabe} Further rules may apply.` }),
          (stelle: string) => ({ [stelle]: `<b>${wiedergabe}</b>` }),
          (stelle: string) => ({ [stelle]: `${wiedergabe} https://example.test` }),
          (stelle: string) => ({ [stelle]: wiedergabe.replace("Nordkai", "Nordkai 2") }),
          (stelle: string) => ({ [stelle]: wiedergabe, "S9.9": wiedergabe }),
          () => ({}),
          () => wiedergabe,
        ]) {
          modell(unbrauchbar);
          const aus = await probe.direkt(frage, locale, true);
          expect(aus.result).toMatchObject({ answered: true, answer: original });
          expect(aus.result.lesefassung).toBeUndefined();
          expect((await probe.beleg(aus.answerId))?.lesefassungHash).toBeUndefined();
        }

        // Ein nicht gedeckter Beleg nimmt die Lesefassung mit.
        modell((stelle) => ({ [stelle]: wiedergabe }));
        const fremd = await probe.direkt(andererOrt, locale, true);
        expect(fremd.result).toMatchObject({ answered: false, answer: null, citedSources: [] });
        expect(fremd.result.lesefassung).toBeUndefined();
      },
    );
    it("eine reine Fehlersuche erhält die Regel auch nach der Nachsuche nicht", async () => {
      const frage = "Warum läuft die Maschine in der Schleiferei nicht an?";
      transport.mockImplementation(async (_system, input) =>
        JSON.stringify(
          input === frage
            ? { terms: thema }
            : { stellen: [], bedingungen: [{ frage: "nicht an", beleg: vorschrift }] },
        ),
      );
      const aus = await probe.fragen(frage, "de");
      expect(aus.result).toMatchObject({ answered: false, answer: null, citedSources: [] });
      expect(aus.quellenStand).toEqual({});
      expect(transport.mock.calls.length).toBeLessThanOrEqual(3);
    });
    // Zuletzt, weil der zusätzliche Artikel im Bestand dieser Gruppe bleibt.
    it.each([
      ["Muss ich beim Schleifen meine Augen schützen?", true],
      ["Muss ich am Nordkai beim Schleifen meine Augen schützen?", true],
      ["Muss ich am Südkai beim Schleifen meine Augen schützen?", false],
      ["Muss ich beim Schleifen von Hand im Freien meine Augen schützen?", false],
    ] as const)(
      "ein bloßer Worttreffer verhindert den Bedeutungsvergleich nicht (%s)",
      async (frage, erwartet) => {
        // Trägt jedes Fragewort, beantwortet die Frage aber nicht.
        const ablenkung = "Schleifpapier und Augen der Messgeräte vor Nässe schützen.";
        if (!probe.ids.has("Schleifpapier"))
          probe.ids.set("Schleifpapier", await probe.artikel("Schleifpapier", ablenkung));
        // Auf dem gewöhnlichen Antwortweg sagt das Modell ab; Stellen wählt es nur aus Passagen.
        transport.mockImplementation(async (_system, input) => {
          if (input === frage) return JSON.stringify({ terms: thema });
          if (!input.includes("S1.1 |")) return "KEINE_DECKUNG";
          const stelle = input
            .split("\n")
            .find((zeile) => zeile.endsWith(`| ${vorschrift}`))
            ?.split(" | ")[0];
          return JSON.stringify({ stellen: stelle ? [stelle] : [], bedingungen: "unbrauchbar" });
        });
        const id = probe.ids.get(brille) ?? "";
        const aus = await probe.fragen(frage, "de");
        expect(transport.mock.calls[0]?.[1]).toContain(ablenkung);
        expect(transport.mock.calls.some(([, input]) => input.includes(vorschrift))).toBe(true);
        expect(aus.result).toMatchObject(
          erwartet
            ? { answered: true, citedSources: [id] }
            : { answered: false, answer: null, citedSources: [] },
        );
        if (erwartet) {
          expect(aus.result.answer).toContain(vorschrift);
          expect(aus.quellenStand[id]).toBe(1);
        }
        expect(transport.mock.calls.length).toBeLessThanOrEqual(3);
      },
    );
  },
);

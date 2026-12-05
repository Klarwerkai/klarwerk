import { describe, expect, it } from "vitest";
import { type KnowledgeRef, ModelProvider } from "../../services/reasoner";
import { sindSuchbedingungenBelegt } from "../../services/reasoner/src/suchbedingungen";
import { suchStandorte } from "../../services/reasoner/src/suchstandort";

// Der zitierte Originalsatz: die Pflicht gilt beim Arbeiten an den Maschinen der Schleiferei.
const vorschrift =
  "In der Schleiferei am Nordkai ist beim Arbeiten an den Maschinen eine Schutzbrille zu tragen.";
const quelle: KnowledgeRef = {
  id: "brille",
  title: "Nordkai – Schutzbrille in der Schleiferei",
  statement: vorschrift,
  status: "validiert",
  trust: 95,
};
// Dieselbe Regel in den beiden anderen Sprachen und mit dem Standort nur im Titel.
const nurImTitel: KnowledgeRef = {
  ...quelle,
  statement: "In der Schleiferei ist beim Arbeiten an den Maschinen eine Schutzbrille zu tragen.",
};
const englisch: KnowledgeRef = {
  ...quelle,
  title: "Nordkai – eye protection in the grinding shop",
  statement: "In the grinding shop at Nordkai, eye protection is required when operating machines.",
};
const niederlaendisch: KnowledgeRef = {
  ...quelle,
  title: "Nordkai – oogbescherming in de slijperij",
  statement: "In de slijperij van Nordkai is oogbescherming verplicht bij het werken aan machines.",
};

// Das ungünstigste Modell: es wählt die Stelle immer und behauptet, was man ihm vorgibt.
const frageAn = async (frage: string, ref: KnowledgeRef, bedingungen: unknown = []) => {
  const modell = new ModelProvider({
    name: "test",
    complete: async () => JSON.stringify({ stellen: ["S1.1"], bedingungen }),
  });
  return (await modell.answer(frage, [ref], "de", false, undefined, undefined, "quellenfrage"))
    .answered;
};

describe("Umstand der Frage am zitierten Originalsatz", () => {
  it.each([
    ["Muss ich beim Schleifen meine Augen schützen?", []],
    ["Muss ich am Nordkai beim Schleifen meine Augen schützen?", []],
    ["Muss ich beim Schleifen meine Augen schützen?", undefined],
    ["Muss ich beim Schleifen eine Schutzbrille tragen?", []],
    ["Muss ich beim Arbeiten an den Maschinen meine Augen schützen?", []],
    // Das Modell nennt den Ort statt des Bedingungssatzes; der Satz selbst nennt das Schleifen.
    [
      "Muss ich beim Schleifen meine Augen schützen?",
      [{ frage: "beim Schleifen", beleg: "In der Schleiferei" }],
    ],
    // Anderssprachig trägt nur eine Bindung an den Bedingungssatz des Originals.
    [
      "Do I have to protect my eyes while grinding?",
      [{ frage: "while grinding", beleg: "beim Arbeiten an den Maschinen" }],
    ],
    ["Is eye protection required in the grinding shop at Nordkai?", []],
    ["Moet je in de slijperij van Nordkai oogbescherming dragen?", []],
    // Unbrauchbare Zusatzangaben des Modells nehmen dem zitierten Satz nichts weg.
    ["Muss ich beim Schleifen meine Augen schützen?", "keine Liste"],
    ["Muss ich beim Schleifen meine Augen schützen?", [null, { frage: 1 }]],
    [
      "Muss ich beim Schleifen meine Augen schützen?",
      [{ frage: "meine Augen schützen", beleg: "Augenschutz ist Pflicht" }],
    ],
    [
      "Muss ich beim Schleifen meine Augen schützen?",
      [{ frage: "when grinding", beleg: "beim Arbeiten an den Maschinen" }],
    ],
    [
      "Muss ich am Nordkai beim Schleifen meine Augen schützen?",
      [{ frage: "am Nordkai", beleg: "at the Nordkai site" }],
    ],
  ])("belegt: %s", (frage, bindungen) => {
    expect(sindSuchbedingungenBelegt(frage, [vorschrift], bindungen)).toBe(true);
  });

  const behauptet = (frage: string) => [{ frage, beleg: "beim Arbeiten an den Maschinen" }];
  it.each([
    ["Muss ich beim Reinigen der Maschinen eine Schutzbrille tragen?", []],
    ["Muss ich beim Schleifen auch während der Wartung eine Schutzbrille tragen?", []],
    ["Darf ich bei einer Wartung in der Schleiferei auf die Schutzbrille verzichten?", []],
    [
      "Gilt die Schutzbrille bei einem Austausch der Schleifscheibe unter Aufsicht eines Vorgesetzten?",
      [],
    ],
    ["Darf ich beim Schleifen ohne Schutzbrille arbeiten, wenn der Vorgesetzte zustimmt?", []],
    ["Do I have to protect my eyes while grinding?", []],
    ["May we waive eye protection during maintenance in the grinding shop?", []],
    ["Mag de oogbescherming af tijdens onderhoud in de slijperij?", []],
    // Veränderter Umstand: der Satz nennt das Schleifen, nicht „von Hand“ oder „im Freien“.
    ["Muss ich beim Schleifen von Hand ohne Maschinen im Freien meine Augen schützen?", []],
    ["Muss ich beim Schleifen von Hand meine Augen schützen?", []],
    ["Muss ich beim Schleifen draußen meine Augen schützen?", []],
    ["Muss ich beim Schleifen der Werkstücke von Hand eine Schutzbrille tragen?", []],
    // … auch dann nicht, wenn das Modell den Umstand ganz oder im Kern für belegt erklärt.
    [
      "Muss ich beim Schleifen von Hand ohne Maschinen im Freien meine Augen schützen?",
      behauptet("beim Schleifen"),
    ],
    [
      "Muss ich beim Schleifen von Hand ohne Maschinen im Freien meine Augen schützen?",
      behauptet("beim Schleifen von Hand ohne Maschinen im Freien"),
    ],
    ["Muss ich beim Schleifen von Hand meine Augen schützen?", behauptet("beim Schleifen")],
    // Anderssprachig deckt eine Bindung des unveränderten Kerns den veränderten Umstand nicht.
    ["Do I have to protect my eyes while grinding by hand outdoors?", behauptet("while grinding")],
    [
      "Moet je je ogen beschermen tijdens het slijpen met de hand buiten?",
      behauptet("tijdens het slijpen"),
    ],
    // Eine behauptete Bindung an Wörter vor dem Bedingungssatz des Originals bleibt wirkungslos.
    [
      "Gilt die Schutzbrille bei einem Austausch der Schleifscheibe unter Aufsicht eines Vorgesetzten?",
      [{ frage: "unter Aufsicht eines Vorgesetzten", beleg: "In der Schleiferei am Nordkai" }],
    ],
    [
      "May we waive eye protection during maintenance in the grinding shop?",
      behauptet("during maintenance"),
    ],
    // Eine gültige Bindung für einen anderen Satzteil deckt den Umstand nicht mit.
    [
      "Muss ich beim Reinigen meine Augen schützen?",
      [{ frage: "meine Augen schützen", beleg: "eine Schutzbrille zu tragen" }],
    ],
    ["Muss ich beim Reinigen meine Augen schützen?", [{ frage: "beim Reinigen", beleg: "frei" }]],
    ["Muss ich beim Reinigen meine Augen schützen?", "keine Liste"],
  ])("nicht belegt: %s", (frage, bindungen) => {
    expect(sindSuchbedingungenBelegt(frage, [vorschrift], bindungen)).toBe(false);
  });

  it("ein anderer Satz als der zitierte belegt den Umstand nicht", () => {
    expect(
      sindSuchbedingungenBelegt(
        "Muss ich beim Schleifen meine Augen schützen?",
        ["Am Nordkai ist eine Schutzbrille zu tragen."],
        [],
      ),
    ).toBe(false);
  });
});

describe("Ein einzelner Standortname bindet die Quelle", () => {
  it.each([
    ["Is eye protection required in the grinding shop at Southport?", ["southport"]],
    ["Moet je in de slijperij van Zuidhaven oogbescherming dragen?", ["zuidhaven"]],
    ["Moet je bij Nordkai oogbescherming dragen?", ["nordkai"]],
    ["Is eye protection required at North Quay and Oak Dock?", ["north quay", "oak dock"]],
    // Gewöhnliche Wörter und deutsche Substantive sind keine Standortnamen.
    ["Is eye protection required in the grinding shop?", []],
    ["Moet je in de slijperij oogbescherming dragen?", []],
    ["Muss ich in der Schleiferei beim Schleifen meine Augen schützen?", []],
  ])("%s", (frage, orte) => {
    expect(suchStandorte(frage).map((ort) => ort.trim())).toEqual(orte);
  });

  it.each([
    ["de", "Muss ich am Nordkai beim Schleifen meine Augen schützen?"],
    ["de", "Muss ich beim Schleifen meine Augen schützen?"],
    ["de", "Muss ich in der Schleiferei am Nordkai eine Schutzbrille tragen?"],
    ["en", "Is eye protection required in the grinding shop at Nordkai?"],
    ["en", "Is eye protection required in the grinding shop?"],
    ["nl", "Moet je in de slijperij van Nordkai oogbescherming dragen?"],
    ["nl", "Moet je in de slijperij oogbescherming dragen?"],
  ])("der genannte oder kein Standort erhält die Regel (%s / %s)", async (_sprache, frage) => {
    // „beim Schleifen“ belegt ohne Bindung nur ein Original, das das Schleifen selbst nennt.
    const quellen = frage.includes("beim")
      ? [quelle, nurImTitel]
      : [quelle, nurImTitel, englisch, niederlaendisch];
    for (const ref of quellen) expect(await frageAn(frage, ref), ref.statement).toBe(true);
  });

  it.each([
    ["de", "Muss ich am Südkai beim Schleifen meine Augen schützen?"],
    ["de", "Muss ich in der Schleiferei am Südkai eine Schutzbrille tragen?"],
    ["de", "Muss ich am Standort Südkai eine Schutzbrille tragen?"],
    ["en", "Is eye protection required in the grinding shop at Southport?"],
    ["nl", "Moet je in de slijperij van Zuidhaven oogbescherming dragen?"],
    ["nl", "Moet je bij Zuidhaven in de slijperij oogbescherming dragen?"],
  ])("ein anderer Standort erhält sie nicht (%s / %s)", async (sprache, frage) => {
    const gleichsprachig = { de: [quelle, nurImTitel], en: [englisch], nl: [niederlaendisch] };
    const alle = [quelle, nurImTitel, englisch, niederlaendisch];
    // Der Großbuchstabe trägt in Englisch und Niederländisch über alle Quellsprachen.
    const quellen = sprache === "de" ? gleichsprachig.de : alle;
    for (const ref of quellen) expect(await frageAn(frage, ref), ref.statement).toBe(false);
  });

  it.each([
    "Muss ich in der Lackiererei am Nordkai eine Schutzbrille tragen?",
    "Muss ich im Freien am Nordkai beim Schleifen meine Augen schützen?",
    "Muss ich im Lager beim Schleifen meine Augen schützen?",
  ])("ein anderer Ort am selben Standort erhält sie nicht (%s)", async (frage) => {
    for (const ref of [quelle, nurImTitel]) expect(await frageAn(frage, ref)).toBe(false);
  });
});

describe("Eine Einschränkung der Regel steht im gezeigten Originalsatz", () => {
  const allgemein = "Is eye protection required in the grinding shop?";
  const bedingung = "Nur beim Arbeiten an den Maschinen in der Schleiferei am Nordkai.";

  it.each([
    [
      "nur im einschränkenden Titel",
      {
        ...quelle,
        title: "Nur Nordkai − Schleiferei",
        statement: "Beim Arbeiten an den Maschinen ist eine Schutzbrille zu tragen.",
      },
    ],
    [
      "nur in den Bedingungen",
      {
        ...quelle,
        title: "Augenschutz",
        statement: "Eine Schutzbrille ist zu tragen.",
        suchAuflagen: [bedingung],
        suchBedingungen: [bedingung],
      },
    ],
  ] satisfies [string, KnowledgeRef][])("%s: der verkürzte Satz ist kein Beleg", async (_, ref) => {
    expect(await frageAn(allgemein, ref)).toBe(false);
  });

  it.each([
    ["trägt ihren Geltungsbereich im Satz", quelle],
    ["wiederholt ihre Bedingung im Satz", { ...quelle, suchBedingungen: [bedingung] }],
    [
      "nennt den Bereich des einschränkenden Titels im Satz",
      { ...quelle, title: "Nur Nordkai − Schleiferei" },
    ],
    [
      "hat nur eine Maßnahme als weiteren Hinweis",
      { ...quelle, suchAuflagen: ["Beschädigte Brillen beim Vorarbeiter tauschen."] },
    ],
  ] satisfies [string, KnowledgeRef][])("die Vorschrift bleibt Beleg: %s", async (_, ref) => {
    expect(await frageAn(allgemein, ref)).toBe(true);
    expect(await frageAn("Is eye protection required in the grinding shop at Nordkai?", ref)).toBe(
      true,
    );
  });
});

describe("Lesefassung: nur eine treue Wiedergabe", () => {
  const lesen = async (
    frage: string,
    sprache: "de" | "en" | "nl",
    text: string | undefined,
    ref: KnowledgeRef = quelle,
  ) => {
    const modell = new ModelProvider({
      name: "test",
      complete: async () =>
        JSON.stringify({
          stellen: ["S1.1"],
          bedingungen: [],
          ...(text === undefined ? {} : { lesefassung: { "S1.1": text } }),
        }),
    });
    const ergebnis = await modell.answer(
      frage,
      [ref],
      sprache,
      false,
      undefined,
      undefined,
      "quellenfrage_lesefassung",
    );
    return { beantwortet: ergebnis.answered, text: ergebnis.lesefassung?.text };
  };
  const nl = "Moet je in de slijperij van Nordkai oogbescherming dragen?";
  const treu =
    "Bij het werken aan de machines in de slijperij op Nordkai is het dragen van een veiligheidsbril verplicht.";

  it("eine treue Wiedergabe wird angezeigt", async () => {
    expect(await lesen(nl, "nl", treu)).toEqual({ beantwortet: true, text: `${treu} [1]` });
  });

  it.each([
    ["ohne den Standortnamen", treu.replace(" op Nordkai", "")],
    ["mit Verbot statt Pflicht", treu.replace("verplicht", "verboden")],
    ["mit verneinter Pflicht", treu.replace("verplicht", "niet verplicht")],
  ])("%s entfällt nur die Lesefassung, nicht die Antwort", async (_, text) => {
    expect(await lesen(nl, "nl", text)).toEqual({ beantwortet: true, text: undefined });
  });

  it.each([
    ["en", "Is eye protection required in the grinding shop at Nordkai?", "No eye protection."],
    ["en", "Is eye protection required in the grinding shop at Nordkai?", "Goggles are worn."],
  ] as const)("auch auf %s: %s → %s", async (sprache, frage, text) => {
    expect(await lesen(frage, sprache, text)).toEqual({ beantwortet: true, text: undefined });
  });

  // Die Frage nennt keinen Standort; Titelkopf und „am Nordkai“ im Original weisen ihn aus.
  it.each([
    [
      "nl",
      "Moet je in de slijperij oogbescherming dragen?",
      treu,
      "Bij het werken aan de machines in de slijperij is het dragen van een veiligheidsbril verplicht.",
    ],
    [
      "en",
      "Is eye protection required in the grinding shop?",
      "Safety glasses are mandatory in the grinding shop at Nordkai when working at the machines.",
      "Safety glasses are mandatory in the grinding shop when working at the machines.",
    ],
  ] as const)(
    "der Standort der Quelle gehört in die Lesefassung, auch ungefragt (%s)",
    async (sprache, frage, vollstaendig, ohneOrt) => {
      expect(await lesen(frage, sprache, vollstaendig)).toEqual({
        beantwortet: true,
        text: `${vollstaendig} [1]`,
      });
      expect(await lesen(frage, sprache, ohneOrt)).toEqual({ beantwortet: true, text: undefined });
    },
  );

  it.each([
    ["de", quelle, "Muss ich am Nordkai beim Schleifen meine Augen schützen?"],
    ["en", englisch, "Is eye protection required in the grinding shop at Nordkai?"],
    ["nl", niederlaendisch, nl],
  ] as const)(
    "ein Original in der Fragesprache (%s) ist seine eigene Lesefassung",
    async (sprache, ref, frage) => {
      const original = `${ref.statement} [1]`;
      const verdreht = ref.statement.replace(/ist|is /u, (wort) => `${wort.trim()} NIET `);
      expect(await lesen(frage, sprache, verdreht, ref)).toEqual({
        beantwortet: true,
        text: original,
      });
      expect(await lesen(frage, sprache, undefined, ref)).toEqual({
        beantwortet: true,
        text: original,
      });
    },
  );
});

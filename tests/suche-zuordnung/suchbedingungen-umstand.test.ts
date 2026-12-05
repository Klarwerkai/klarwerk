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
    ["Muss ich beim Schleifen meine Augen schützen?", "keine Liste"],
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

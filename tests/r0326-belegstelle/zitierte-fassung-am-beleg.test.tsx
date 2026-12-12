// @vitest-environment jsdom
// Bens Gegenprobe (Quellfassung): zwischen Antwort und Quellenklick wird Fassung 3 freigegeben.
// Der Beleg der stehenden Antwort (`?stelle=…&fassung=2`) öffnet die zitierte gespeicherte
// Fassung 2 mit ihrem damaligen Wortlaut — nicht den heutigen Inhalt. Geprüft wird die
// Entscheidung der Seite `/wissen/:id`; Lesefläche und gespeicherte Ansicht sind hier Attrappen
// (ihre eigenen Wege prüfen `belegstelle-im-lesetext-chromium` und `aw03-herkunft`).
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, createElement } from "../../apps/web/node_modules/react";
import { createRoot } from "../../apps/web/node_modules/react-dom/client";
import { MemoryRouter, Route, Routes } from "../../apps/web/node_modules/react-router-dom";
import { belegstelleHref } from "../../apps/web/src/lib/belegstelle";
import { meldeGelesenenStand } from "../../apps/web/src/lib/objektbezug";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const leer = () => null;
vi.mock("../../apps/web/src/api/hooks", () => ({ useKo: () => ({ data: undefined }) }));
vi.mock("../../apps/web/src/app/RoleContext", () => ({ useRole: () => ({ role: "viewer" }) }));
vi.mock("../../apps/web/src/lib/lesevariante", () => ({
  sprachcode: () => "de",
  useFrischeLesevariante: () => ({ zustand: "aus" }),
}));
vi.mock("../../apps/web/src/components/HelpTip", () => ({ HelpTip: leer }));
vi.mock("../../apps/web/src/components/AufgegangenHinweis", () => ({ AufgegangenHinweis: leer }));
vi.mock("../../apps/web/src/components/SpaceZeile", () => ({ SpaceZeile: leer }));
vi.mock("../../apps/web/src/components/VorlagenHerkunft", () => ({ VorlagenHerkunft: leer }));
vi.mock("../../apps/web/src/components/ChatGespraechKnopf", () => ({ ChatGespraechKnopf: leer }));
vi.mock("../../apps/web/src/components/LesevarianteHinweis", () => ({
  LesevarianteHinweis: leer,
}));
vi.mock("../../apps/web/src/components/GespeicherteFassung", () => ({
  GespeicherteFassung: leer,
}));
vi.mock("../../apps/web/src/components/bibliothek/BibliothekFlaeche", () => ({
  BibliothekFlaeche: () => createElement("div", { "data-testid": "heutiger-inhalt" }),
}));
vi.mock("../../apps/web/src/components/ZitierteQuellansicht", () => ({
  ZurWordStelle: leer,
  ZitierteQuellansicht: (p: { koId: string; fassung: number; zitat: string }) =>
    createElement("div", {
      "data-testid": "quellenfokus",
      "data-ko": p.koId,
      "data-fassung": p.fassung,
      "data-zitat": p.zitat,
    }),
}));

const { KnowledgeDetail } = await import("../../apps/web/src/pages/KnowledgeDetail");

const DAMALS = "Beim Arbeiten an den Maschinen ist in der Schleiferei eine Schutzbrille zu tragen.";
let abbau: (() => void) | undefined;

afterEach(() => {
  abbau?.();
  abbau = undefined;
});

/** Öffnet den Beleg der Antwort; die Lesefläche meldet danach die heute gelesene Fassung. */
async function oeffnen(fassungDerAntwort: number, heute: number, koId = "q1") {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  abbau = () => {
    act(() => root.unmount());
    container.remove();
  };
  await act(async () =>
    root.render(
      createElement(
        MemoryRouter,
        {
          initialEntries: [belegstelleHref("q1", { passage: DAMALS, fassung: fassungDerAntwort })],
        },
        createElement(
          Routes,
          null,
          createElement(Route, { path: "/wissen/:id", element: createElement(KnowledgeDetail) }),
        ),
      ),
    ),
  );
  await act(async () => meldeGelesenenStand({ koId, fassung: heute }));
  return {
    fokus: container.querySelector<HTMLElement>('[data-testid="quellenfokus"]'),
    heute: container.querySelector('[data-testid="heutiger-inhalt"]'),
  };
}

describe("Der Beleg einer stehenden Antwort öffnet die zitierte Fassung", () => {
  it("seither neu freigegeben: gespeicherte Fassung 2 mit dem damaligen Wortlaut, nicht der heutige Inhalt", async () => {
    const { fokus, heute } = await oeffnen(2, 3);
    expect(heute).toBeNull();
    expect(fokus?.dataset).toMatchObject({ ko: "q1", fassung: "2", zitat: DAMALS });
  });

  it("unveränderte Fassung: die Lesefläche markiert wie bisher", async () => {
    const { fokus, heute } = await oeffnen(2, 2);
    expect(fokus).toBeNull();
    expect(heute).not.toBeNull();
  });

  it("eine Fassung, die es noch nicht gibt, und der Stand eines anderen Eintrags öffnen nichts Gespeichertes", async () => {
    const spaeter = await oeffnen(4, 3);
    expect(spaeter.fokus).toBeNull();
    expect(spaeter.heute).not.toBeNull();
    abbau?.();
    const fremd = await oeffnen(2, 3, "q2");
    expect(fremd.fokus).toBeNull();
    expect(fremd.heute).not.toBeNull();
  });
});

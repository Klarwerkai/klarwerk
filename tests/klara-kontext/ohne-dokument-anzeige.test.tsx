// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  QueryClient,
  QueryClientProvider,
} from "../../apps/web/node_modules/@tanstack/react-query";
import { act, createElement } from "../../apps/web/node_modules/react";
import { createRoot } from "../../apps/web/node_modules/react-dom/client";
import { MemoryRouter } from "../../apps/web/node_modules/react-router-dom";
import {
  type KlaraGespraechNachricht,
  klaraGespraechApi,
} from "../../apps/web/src/api/klaraGespraech";
import { AuthProvider } from "../../apps/web/src/app/AuthContext";
import { KlaraEchtGespraech } from "../../apps/web/src/components/klara-vorschau/KlaraEchtGespraech";
import { fragen, ladeEcht, leseEcht } from "../../apps/web/src/components/klara-vorschau/echt";
import i18n from "../../apps/web/src/i18n";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const bezug = { pfad: "/begleiter", seitenName: "Klara", objekt: "Klara" };
const antwort: KlaraGespraechNachricht = {
  id: "antwort",
  von: "klara",
  modus: "ki",
  text: "Confirmed by the source. [1]\n\nThe test card is square. [1]",
  objektbezug: bezug,
  antwortId: "a1",
  quellen: ["karte"],
  quellenAngaben: [
    { koId: "karte", titel: "Testkarte", fassung: 1, geprueft: true, kandidatenIndex: 1 },
  ],
  wissensklasse: "gesichert",
  grund: null,
  angelegtAm: "2026-11-28T09:00:00Z",
};

afterEach(() => vi.unstubAllGlobals());

describe("Ohne Dokument fragen", () => {
  it("sendet die vollständige getippte Frage; der Seitenbezug behält seinen bisherigen Frageweg", async () => {
    const bodies: unknown[] = [];
    vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
      expect(url).toBe("/api/ask");
      bodies.push(JSON.parse(String(init.body)));
      return Response.json({});
    });
    const frage = 'Is this correct: "The test card is square"?';
    const signal = new AbortController().signal;
    await klaraGespraechApi.frage(frage, "en", [], signal);
    await klaraGespraechApi.frage(frage, "en", [], signal, { art: "artikel", koId: "karte" });
    expect(bodies).toEqual([
      { question: frage, locale: "en", antwortInFragesprache: true, getippteAussagePruefen: true },
      {
        question: frage,
        locale: "en",
        antwortInFragesprache: true,
        seitenbezug: { art: "artikel", koId: "karte" },
      },
    ]);
  });

  it("sendet den Lesetext zur Bindung mit und zeigt den vom Server bestätigten Stand", async () => {
    const original = "Die Karte liegt im Labor. [1]";
    const nl = "De kaart ligt in het laboratorium. [1]";
    const nachrichten: KlaraGespraechNachricht[] = [];
    const gespraech = {
      id: "g1",
      objektbezug: bezug,
      nachrichten,
      letzterSchritt: null,
      einwilligungAm: "2026-11-28T09:00:00Z",
      angelegtAm: "",
      geaendertAm: "",
    };
    const eingaben: Record<string, unknown>[] = [];
    vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
      if (url === "/api/ask") {
        expect(JSON.parse(String(init?.body)).locale).toBe("nl");
        return Response.json({
          answerId: "a1",
          result: {
            answered: true,
            answer: original,
            sources: ["karte"],
            citedSources: ["karte"],
            lesefassung: { sprache: "nl", text: nl },
            demo: false,
            knowledgeClass: "gesichert",
          },
        });
      }
      if (url.endsWith("/nachrichten")) {
        const eingabe = JSON.parse(String(init?.body));
        eingaben.push(eingabe);
        const nachricht = {
          ...antwort,
          ...eingabe,
          id: String(nachrichten.length + 1),
          ...(eingabe.von === "klara" ? { lesefassung: { sprache: "nl", text: nl } } : {}),
        };
        nachrichten.push(nachricht);
        return Response.json({ nachricht, gespraech });
      }
      return Response.json({ gespraech });
    });
    await ladeEcht("testkonto-lesefassung", i18n.t);
    expect(await fragen("Waar ligt de kaart?", bezug, "en", i18n.t)).toBe("beantwortet");
    expect(eingaben.find((e) => e.von === "klara")).toMatchObject({
      text: original,
      modellLesetext: nl,
      lesesprache: "nl",
      antwortId: "a1",
    });
    expect(leseEcht().nachrichten.at(-1)).toMatchObject({
      text: original,
      lesefassung: { sprache: "nl", text: nl },
      gespeichert: "ja",
    });
  });

  it.each(["de", "en", "nl"] as const)(
    "liest beim Wiederöffnen die Freigabe der zitierten Fassung (%s)",
    async (locale) => {
      const originalstelle = "Im Labor steht die rote Karte.";
      const lesetext = {
        de: "Im Labor steht die rote Karte. [1]",
        en: "The red card is in the lab. [1]",
        nl: "De rode kaart staat in het laboratorium. [1]",
      }[locale];
      const nachrichten = [
        antwort,
        {
          ...antwort,
          id: "widerspruch",
          text: `${originalstelle} [1]`,
          lesefassung: { sprache: locale, text: lesetext },
          quellenAngaben: [
            {
              koId: "karte",
              titel: "Testkarte",
              fassung: 1,
              geprueft: true,
              kandidatenIndex: 1,
              originalstelle,
            },
          ],
        },
        {
          ...antwort,
          id: "gemischt",
          text: "The reviewed and unreviewed sources differ. [1] [2]",
          quellen: ["karte", "entwurf", "alt"],
          quellenAngaben: [
            ...(antwort.quellenAngaben ?? []),
            { koId: "entwurf", titel: "Draft", fassung: 4, geprueft: false, kandidatenIndex: 2 },
          ],
        },
        { ...antwort, id: "woertlich", modus: "ohne_ki", text: "The test card is square. [1]" },
        {
          ...antwort,
          id: "ohne",
          modus: "ohne_ki",
          text: "Server-Fallback",
          quellen: [],
          quellenAngaben: [],
          grund: "keine_belegte_antwort",
        },
      ];
      const leser = { id: "leser", name: "Aktueller Leser" };
      const pruefer = { id: "pruefer", name: "Mara Berg" };
      const autor = { id: "ursprung", name: "Peter Kohnert" };
      const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
      const aufrufe: string[] = [];
      let gelieferteFassung = 1;
      vi.stubGlobal("fetch", async (url: string) => {
        aufrufe.push(url);
        if (url === "/api/me/klara/gespraech")
          return Response.json({
            gespraech: {
              id: "g1",
              objektbezug: bezug,
              nachrichten,
              letzterSchritt: null,
              einwilligungAm: "2026-11-28T09:00:00Z",
              angelegtAm: "",
              geaendertAm: "",
            },
          });
        if (url === "/api/auth/status") return Response.json({ needsSetup: false });
        if (url === "/api/kos/karte/versions")
          return Response.json([
            { koId: "karte", version: 1, snapshot: { statement: originalstelle, bodyHtml: "" } },
            {
              koId: "karte",
              version: 2,
              snapshot: { statement: "Heute steht die Karte im Lager.", bodyHtml: "" },
            },
          ]);
        if (url === "/api/auth/me") return Response.json(leser);
        if (url === "/api/directory") return Response.json([leser, pruefer, autor]);
        if (url === "/api/kos/karte?belegfassung=1")
          return Response.json({
            id: "karte",
            fassung: gelieferteFassung,
            titel: "Testkarte",
            freigegebenVon: pruefer.id,
            autor: autor.id,
            aktuellBestaetigteFassung: 2,
          });
        return new Promise<Response>(() => {});
      });
      await i18n.changeLanguage(locale);
      await ladeEcht(leser.id + locale, i18n.t);
      const c = document.createElement("div");
      const root = createRoot(c);
      try {
        await act(async () =>
          root.render(
            createElement(
              QueryClientProvider,
              { client: qc },
              createElement(
                AuthProvider,
                null,
                createElement(
                  MemoryRouter,
                  null,
                  createElement(KlaraEchtGespraech, {
                    kontext: bezug,
                    pfad: bezug.pfad,
                    ki: { abgeschaltet: false, ohneModell: false, unbekannt: false, extern: null },
                    onErneutFragen() {},
                    onNeuLaden() {},
                    minimal: true,
                  }),
                ),
              ),
            ),
          ),
        );
        for (let versuch = 0; versuch < 50 && !c.textContent?.includes(pruefer.name); versuch++) {
          await act(async () => new Promise<void>((resolve) => setTimeout(resolve, 10)));
        }
        const karten = Array.from(c.querySelectorAll('[data-modus="ki"]'));
        expect(karten).toHaveLength(3);
        for (const [index, karte] of karten.entries()) {
          const n = nachrichten[index];
          const ersterAbsatz = (n?.lesefassung?.text ?? n?.text)?.split("\n")[0];
          expect(karte.firstElementChild?.getAttribute("data-testid")).toBe("klara-antworttext");
          expect(karte.firstElementChild?.textContent).toContain(ersterAbsatz);
          expect(karte.textContent).not.toContain(i18n.t("ask.knowledgeClass.gesichert"));
          expect(karte.textContent).toContain(i18n.t("klaragespraech.label.kiHinweis"));
        }
        const gemischt = karten[2];
        const ungeprueft = gemischt?.querySelector('[data-ko="entwurf"]');
        expect(ungeprueft?.textContent).toContain(i18n.t("klarakontext.quelle.geprueft.nein"));
        expect(ungeprueft?.textContent).not.toContain(pruefer.name);
        const ohneStand = gemischt?.querySelector('[data-ko="alt"]');
        expect(ohneStand?.textContent).toContain(i18n.t("klarakontext.quelle.geprueft.unbekannt"));
        expect(ohneStand?.textContent).toContain(i18n.t("klarakontext.quelle.fassungUnbekannt"));
        expect(ohneStand?.textContent).not.toContain(pruefer.name);
        expect(
          aufrufe.some((u) => u.startsWith("/api/kos/entwurf?") || u.startsWith("/api/kos/alt?")),
        ).toBe(false);
        const quelle = c.querySelector('[data-testid="klara-quelle"]');
        expect(quelle?.textContent).toContain(i18n.t("klarakontext.fassung", { nr: 1 }));
        expect(quelle?.textContent).toContain(
          i18n.t("begleiter.quellenautor.name", { person: autor.name }),
        );
        expect(quelle?.textContent).toContain(
          i18n.t("begleiter.vergleich.freigegebenVon", { person: pruefer.name }),
        );
        expect(quelle?.textContent).not.toContain(leser.name);
        expect(quelle?.querySelector("a")?.getAttribute("href")).toBe(
          "/wissen/karte?fassung=1&ansicht=gespeichert",
        );
        expect(c.textContent).toContain("Confirmed by the source.");
        expect(c.textContent).toContain("The test card is square.");
        const belegt = karten[1]?.querySelector<HTMLElement>('[data-testid="klara-quelle"]');
        const href = belegt?.querySelector("a")?.getAttribute("href") ?? "";
        expect(new URLSearchParams(href.split("#")[1]).get("zitat")).toBe(originalstelle);
        const original = belegt?.querySelector("details");
        expect(original).toBeTruthy();
        await act(async () => {
          if (original) {
            original.open = true;
            original.dispatchEvent(new Event("toggle"));
          }
        });
        await vi.waitFor(() =>
          expect(original?.querySelector("blockquote")?.textContent).toBe(originalstelle),
        );
        expect(c.textContent).toContain(i18n.t("klaragespraech.antwort.keine"));
        expect(c.textContent).not.toContain("Server-Fallback");
        const luecke = c.querySelector('[data-testid="klara-grundlage-fehlt"]')?.closest("li");
        expect(luecke?.textContent).toContain(i18n.t("klarakontext.grundlage.kennzeichen"));
        expect(luecke?.textContent).not.toContain(i18n.t("klaragespraech.label.ohneKi"));
        expect(luecke?.querySelector('[data-testid="klara-nachricht-erinnern"]')).toBeNull();
        const woertlich = c
          .querySelector('[data-modus="ohne_ki"] [data-testid="klara-quelle"]')
          ?.closest('[data-testid="klara-nachricht"]');
        expect(woertlich?.textContent).toContain(i18n.t("klaragespraech.label.ohneKi"));
        expect(woertlich?.querySelector('[data-testid="klara-nachricht-als-notiz"]')).toBeTruthy();
        expect(luecke?.querySelector('[data-testid="klara-nachricht-als-notiz"]')).toBeNull();
        expect(aufrufe).not.toContain("/api/kos/karte?belegfassung=2");
        // Eine abweichende Serverfassung darf keinen Namen für den alten Beleg liefern.
        gelieferteFassung = 2;
        await act(async () => {
          await qc.invalidateQueries({ queryKey: ["begleiter-belegfassung"] });
          await new Promise<void>((resolve) => setTimeout(resolve, 10));
        });
        expect(quelle?.textContent).not.toContain(pruefer.name);
        expect(quelle?.textContent).toContain(i18n.t("begleiter.vergleich.freigabeUnbekannt"));
      } finally {
        await act(async () => root.unmount());
        qc.clear();
      }
    },
  );
});

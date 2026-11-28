import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { type H4Stand, ORIGIN, fn, h4Stand, spracheSetzen } from "../design/h4-harness";
import baueFrisch from "../review26-pruefen-schmal/bau";

const belege = [
  {
    label: "Netzwerkstandard · Abschnitt 4",
    excerpt:
      "Gäste dürfen das Internet nutzen. Das Gast-WLAN darf keinen Zugriff auf das interne Mitarbeiternetz ermöglichen.",
  },
  {
    label: "Übergabeprotokoll · Netzwerktest",
    excerpt:
      "Bei der Übergabe wird mit einem Gastgerät geprüft und dokumentiert, dass der interne Testdienst unerreichbar ist.",
  },
  { label: "Besprechungsnotiz", excerpt: null },
];
const bereich = "[data-pruefen-beleg]";
const chip = 'button[data-testid="pruefen-chip"]';
let stand: H4Stand;
let eintrag: string;
let fassung: number;

beforeAll(async () => {
  await baueFrisch();
  stand = await h4Stand("/bibliothek", "pruefkarte@example.test", async ({ services, autorId }) => {
    const ko = await services.ko.create({
      title: "Zugang über das Gast-WLAN",
      statement: "Das Gast-WLAN ist vom internen Mitarbeiternetz getrennt.",
      type: "best_practice",
      category: "IT-Betrieb",
      author: autorId,
      confidentiality: "intern",
      neededValidations: 1,
    });
    eintrag = ko.id;
    for (const q of belege) {
      const mitQuelle = await services.ko.addSource(ko.id, autorId, q);
      fassung = mitQuelle.version;
    }
  });
}, 180_000);

afterAll(async () => {
  await stand?.browser.close();
  await stand?.app.close();
});

describe("Belegstelle direkt an der Prüfkarte", () => {
  for (const [sprache, ueberschrift, zurueck] of [
    ["de", "Belegstelle", "Zurück zur Aussage"],
    ["en", "Source passage", "Back to statement"],
    ["nl", "Bronpassage", "Terug naar de uitspraak"],
  ] as const) {
    it(`${sprache}: zwei Quellen sind mit Maus und Tastatur einzeln erreichbar`, async () => {
      const seite = stand.seite;
      await spracheSetzen(stand, sprache);
      const ziel = `${ORIGIN}/validierung?ko=${encodeURIComponent(eintrag)}&fassung=${fassung}`;
      await seite.goto(ziel, { waitUntil: "load" });
      await seite.waitForFunction(fn(`() => document.querySelectorAll('${chip}').length === 2`));
      expect(
        await seite.evaluate(
          fn(`() => document.querySelector('span[data-testid="pruefen-chip"]')?.textContent`),
        ),
      ).toContain(belege[2]?.label);
      await seite.click('span[data-testid="pruefen-chip"]');
      expect(await seite.evaluate(fn("() => location.href"))).toBe(ziel);
      const erster = `${chip}:nth-child(1)`;
      const zweiter = `${chip}:nth-child(2)`;
      await seite.click(erster);
      await seite.waitForFunction(fn(`() => document.activeElement?.matches('${bereich}')`));
      const auszug = () =>
        seite.evaluate(fn(`() => document.querySelector('${bereich} blockquote')?.textContent`));
      expect(await auszug()).toBe(belege[0]?.excerpt);
      expect(
        await seite.evaluate(fn(`() => document.querySelector('${bereich}')?.textContent`)),
      ).toContain(ueberschrift);
      expect(
        await seite.evaluate(fn(`() => document.querySelector('${bereich} button')?.textContent`)),
      ).toBe(zurueck);
      if (sprache === "de" && process.env.KLARWERK_PRUEFKARTE_BILD) {
        await seite.screenshot({ path: process.env.KLARWERK_PRUEFKARTE_BILD });
      }
      await seite.click(`${bereich} button`);
      expect(await seite.evaluate(fn(`() => document.activeElement?.matches('${erster}')`))).toBe(
        true,
      );
      await seite.keyboard.press("Tab");
      expect(await seite.evaluate(fn(`() => document.activeElement?.matches('${zweiter}')`))).toBe(
        true,
      );
      await seite.keyboard.press("Enter");
      await seite.waitForFunction(fn(`() => document.activeElement?.matches('${bereich}')`));
      expect(await auszug()).toBe(belege[1]?.excerpt);
      await seite.keyboard.press("Escape");
      expect(await seite.evaluate(fn(`() => document.activeElement?.matches('${zweiter}')`))).toBe(
        true,
      );
      expect(await seite.evaluate(fn(`() => document.querySelector('${bereich}')?.hidden`))).toBe(
        true,
      );
      expect(await seite.evaluate(fn("() => location.href"))).toBe(ziel);
      expect(
        await seite.evaluate(
          fn("() => document.querySelectorAll('[data-testid^=pruefen-entscheidung-]').length"),
        ),
      ).toBe(3);
    });
  }
});

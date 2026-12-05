import { describe, expect, it, vi } from "vitest";
import { spracheDerFrage } from "../../apps/web/src/lib/reasonerLocale";
import { antwortLesefassung } from "../../services/app/src/antwort-lesefassung";
import {
  InMemoryKlaraGespraechRepo,
  KlaraGespraechDienst,
} from "../../services/app/src/klara-gespraech";
import { klaraLesefassungHash } from "../../services/ask";

describe("Antwort in Fragesprache und Beleg im Original", () => {
  it("erkennt die Fragesprache unabhängig von der Oberfläche und lässt mehrdeutige Kurzformen offen", () => {
    expect(spracheDerFrage("Moet je in de werkplaats een helm dragen?", "de")).toBe("nl");
    expect(spracheDerFrage("Muss ich meine Unterlagen mitbringen?", "en")).toBe("de");
    expect(spracheDerFrage("Where do I find the signed form?", "nl")).toBe("en");
    expect(spracheDerFrage("ISO 9001?", "nl")).toBe("nl");
  });

  it("bewahrt beim Lesen Quellenziffern, Absätze und Code und liefert bei Ausfall keinen halben Text", async () => {
    const lesen = vi.fn(async (text: string) => text.toUpperCase());
    expect(await antwortLesefassung("Regel [2]\n\nAusnahme `code` [1]", "nl", lesen)).toEqual({
      sprache: "nl",
      text: "REGEL [2]\n\nAUSNAHME `code` [1]",
    });
    expect(lesen.mock.calls.map(([text]) => text)).toEqual(["Regel", "Ausnahme"]);
    expect(
      await antwortLesefassung(
        "Eins [1] Zwei [2]",
        "en",
        vi.fn().mockResolvedValueOnce("One").mockRejectedValueOnce(new Error()),
      ),
    ).toEqual({ sprache: "en", text: null });
  });

  it("behält den geprüften Wortlaut beim Wiederöffnen und erzeugt die Lesefassung erst für die eigene freigegebene Anfrage", async () => {
    const repo = new InMemoryKlaraGespraechRepo();
    const original = "Nur in der Werkstatt. [1]";
    const modelltext = "This applies only in the workshop. [1]";
    const lesen = vi.fn(async () => ({
      sprache: "en" as const,
      text: "Only in the workshop. [1]",
    }));
    const dienst = new KlaraGespraechDienst({
      repo,
      leseantwort: lesen,
      antworten: {
        findRecord: async () => ({
          answerId: "a",
          askExecutionId: "x",
          createdAt: "2026-01-01",
          schemaVersion: 1,
          owner: { kind: "user", userId: "u" },
          lesefassungHash: klaraLesefassungHash(original, "en", modelltext),
        }),
      },
    });
    const objektbezug = { pfad: "/begleiter", seitenName: "Klara", objekt: "Klara" };
    const g = await dienst.beginne("u", objektbezug);
    const nachricht = {
      von: "klara",
      modus: "ki",
      text: original,
      objektbezug,
      antwortId: "a",
      quellen: ["ko"],
      lesesprache: "en",
      quellenAngaben: [
        {
          koId: "ko",
          fassung: 2,
          geprueft: true,
          titel: "Werkstatt",
          originalstelle: "Nur in der Werkstatt.",
        },
      ],
    };
    await expect(dienst.fuegeHinzu("u", g.id, nachricht)).rejects.toMatchObject({
      grund: "einwilligung_fehlt",
    });
    await expect(dienst.fuegeHinzu("fremd", g.id, nachricht)).rejects.toMatchObject({
      grund: "antwort_unbekannt",
    });
    expect(lesen).not.toHaveBeenCalled();
    await dienst.setzeEinwilligung("u", g.id, true);
    await dienst.fuegeHinzu("u", g.id, nachricht);
    expect((await dienst.hole("u", g.id)).nachrichten[0]).toMatchObject({
      text: nachricht.text,
      lesefassung: { sprache: "en", text: "Only in the workshop. [1]" },
      quellenAngaben: nachricht.quellenAngaben,
    });
    expect(lesen).toHaveBeenCalledWith(nachricht.text, "en");
    lesen.mockClear();
    const mitModell = { ...nachricht, modellLesetext: modelltext };
    const gebunden = (await dienst.fuegeHinzu("u", g.id, mitModell)).nachricht;
    expect(gebunden).toMatchObject({
      text: original,
      lesefassung: { sprache: "en", text: modelltext },
      quellenAngaben: nachricht.quellenAngaben,
    });
    expect(lesen).not.toHaveBeenCalled();
    for (const abweichung of [
      { modellLesetext: "Anywhere. [1]" },
      { lesesprache: "nl" },
      { text: "Im Lager. [1]" },
    ]) {
      const { nachricht: rueckfall } = await dienst.fuegeHinzu("u", g.id, {
        ...mitModell,
        ...abweichung,
      });
      expect(rueckfall.lesefassung?.text).toBe("Only in the workshop. [1]");
    }
    expect(lesen).toHaveBeenCalledTimes(3);
  });
});

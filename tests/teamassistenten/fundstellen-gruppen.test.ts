import { expect, it, vi } from "vitest";
import { pruefeGebundeneTeamAussage } from "../../services/app/src/teamassistenten-aussage";
import type { AnswerResult, KnowledgeRef } from "../../services/reasoner";

function quelle(id: string, statement: string): KnowledgeRef {
  return { id, title: id, statement, trust: 90, status: "validiert" };
}

const regel = quelle("regel", "Werkstattlieferungen erfolgen am Montag.");
const ausnahme = quelle("ausnahme", "An Feiertagen erfolgen keine Lieferungen.");
const frage = "Kommt die Lieferung auch dann, wenn der Montag ein Feiertag ist?";

function antwort(stellen: KnowledgeRef[], result: Partial<AnswerResult>): AnswerResult {
  const ids = stellen.map((s) => s.id);
  return {
    answered: true,
    answer: stellen.map((s) => s.statement).join("\n"),
    knowledgeClass: "gesichert",
    trust: 90,
    sources: ids,
    citedSources: ids,
    argumentation: stellen.map((s) => ({
      aussage: s.statement,
      quellen: [s.id],
      belegtDurch: s.id,
    })),
    steps: [],
    demo: false,
    ...result,
  };
}

it("zieht Regel und Ausnahme aus verschiedenen Quellgruppen für ein gemeinsames Urteil heran", async () => {
  const bestand = [
    regel,
    quelle("a", "a".repeat(30_000)),
    quelle("b", "b".repeat(30_000)),
    ausnahme,
  ];
  const auftraege: string[] = [];
  const ergebnis = await pruefeGebundeneTeamAussage(frage, bestand, async (stellen, auftrag) => {
    auftraege.push(auftrag);
    if (auftrag === "teamsuche") {
      const relevant = stellen.filter((s) => s === regel || s === ausnahme);
      expect(relevant).toHaveLength(1);
      return antwort(relevant, { teamPruefstatus: "fundstellen" });
    }
    expect(stellen).toEqual([regel, ausnahme]);
    return antwort([regel, ausnahme], {
      dokumentUrteil: {
        art: "widersprochen",
        texte: { de: "Widerspruch", en: "Contradicted", nl: "Tegengesproken" },
      },
    });
  });
  expect(auftraege).toEqual(["teamsuche", "teamsuche", "teamfundstellen"]);
  expect(ergebnis).toEqual({ art: "widersprochen", belege: ["regel", "ausnahme"] });
});

it("unterscheidet fehlende Deckung von einer unvollständigen Prüfung", async () => {
  const luecke = antwort([], { answered: false, answer: null, teamPruefstatus: "offen" });
  expect(await pruefeGebundeneTeamAussage(frage, [regel], async () => luecke)).toEqual({
    art: "offen",
  });

  const keineBelege = antwort([regel], {
    dokumentUrteil: { art: "bestaetigt", texte: { de: "", en: "", nl: "" } },
    argumentation: [
      { aussage: "Lieferungen erfolgen immer.", quellen: [regel.id], belegtDurch: regel.id },
    ],
  });
  expect(await pruefeGebundeneTeamAussage(frage, [regel], async () => keineBelege)).toEqual({
    art: "unvollstaendig",
  });

  const modell = vi.fn();
  expect(
    await pruefeGebundeneTeamAussage(frage, [quelle("lang", "a".repeat(60_000))], modell),
  ).toEqual({ art: "unvollstaendig" });
  expect(modell).not.toHaveBeenCalled();
});

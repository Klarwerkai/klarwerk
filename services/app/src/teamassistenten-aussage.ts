import type { AnswerResult, KnowledgeRef, TeamPruefauftrag } from "../../reasoner";

type Modellpruefung = (
  gruppe: readonly KnowledgeRef[],
  auftrag: TeamPruefauftrag,
) => Promise<AnswerResult | undefined>;

type Urteil =
  | { art: "bestaetigt" | "widersprochen" | "sachfrage"; belege: string[] }
  | { art: "offen" | "unvollstaendig" | "ohne_modell" };

// Large sources are searched in complete passages. Reserve one final model call to
// compare across groups, including evidence which qualifies an earlier passage.
const GRUPPE_ZEICHEN = 48_000;
const MAX_SUCHGRUPPEN = 4;

function quellgruppen(stellen: readonly KnowledgeRef[], platz: number) {
  const gruppen: KnowledgeRef[][] = [[]];
  let gruppe = gruppen[0] as KnowledgeRef[];
  let umfang = 0;
  for (const stelle of stellen) {
    const zeichen = stelle.title.length + stelle.statement.length + 12;
    if (zeichen > platz) return;
    if (umfang + zeichen > platz) {
      if (gruppen.length === MAX_SUCHGRUPPEN) return;
      gruppe = [];
      gruppen.push(gruppe);
      umfang = 0;
    }
    gruppe.push(stelle);
    umfang += zeichen;
  }
  return gruppen;
}

function satz(text: string) {
  return text
    .trim()
    .replace(/\s+/gu, " ")
    .replace(/[.!?]$/u, "")
    .trim();
}

// The provider has bound each quotation to a number. Also require it to cover
// that entire source passage so omitting a negation or qualification cannot pass.
function zitierteStellen(out: AnswerResult, refs: readonly KnowledgeRef[]) {
  if (!out.answered || out.abgeschnitten || !out.argumentation?.length) return;
  const fundorte = new Map(refs.map((stelle) => [stelle.id, stelle]));
  const nummern = new Set<string>();
  for (const glied of out.argumentation) {
    const stelle = fundorte.get(glied.belegtDurch);
    if (!stelle || !out.citedSources.includes(stelle.id)) return;
    const text = glied.aussage.trim();
    if (
      satz(stelle.statement) !== satz(text) &&
      satz(stelle.statement) !== satz(text.replace(/^[„“"«]|[”»"“]$/gu, ""))
    )
      return;
    nummern.add(stelle.id);
  }
  return out.citedSources.every((id) => nummern.has(id)) ? [...nummern] : undefined;
}

export async function pruefeGebundeneTeamAussage(
  frage: string,
  stellen: readonly KnowledgeRef[],
  pruefen: Modellpruefung,
  auftrag: "teamfundstellen" | "teamfrageform" = "teamfundstellen",
): Promise<Urteil> {
  const platz = GRUPPE_ZEICHEN - frage.length;
  const gruppen = quellgruppen(stellen, platz);
  if (!gruppen) return { art: "unvollstaendig" };
  let auswahl = stellen;
  if (gruppen.length > 1) {
    const gefunden = new Set<string>();
    for (const gruppe of gruppen) {
      const out = await pruefen(gruppe, "teamsuche");
      if (out?.demo && !out.ersatzGrund) return { art: "ohne_modell" };
      if (out?.teamPruefstatus === "offen") continue;
      const belege = out?.teamPruefstatus === "fundstellen" && zitierteStellen(out, gruppe);
      if (!belege) return { art: "unvollstaendig" };
      for (const id of belege) gefunden.add(id);
    }
    if (!gefunden.size) return { art: "offen" };
    auswahl = stellen.filter((stelle) => gefunden.has(stelle.id));
    if (quellgruppen(auswahl, platz)?.length !== 1) return { art: "unvollstaendig" };
  }
  const out = await pruefen(auswahl, auftrag);
  if (out?.demo && !out.ersatzGrund) return { art: "ohne_modell" };
  if (out?.teamPruefstatus === "offen") return { art: "offen" };
  const art = out?.dokumentUrteil?.art;
  const belege = out && !out.demo ? zitierteStellen(out, auswahl) : undefined;
  if (auftrag === "teamfrageform" && out?.teamPruefstatus === "sachfrage" && belege?.length)
    return { art: "sachfrage", belege };
  return (art === "bestaetigt" || art === "widersprochen") && belege?.length
    ? { art, belege }
    : { art: "unvollstaendig" };
}

// SCRUM-88 / FR-I18N-01: bildet die UI-Sprache (i18next `language`, z. B. "de-DE", "en-US",
// "nl-NL") auf die vom Reasoner unterstützten Sprachen ab.
//
// AUFTRAG-mega52 D1 — NIEDERLÄNDISCH ERREICHT DAS MODELL.
//
// DER BEFUND (Pedi, 28.07.): Englisch UND Niederländisch übersetzten nur die Metadaten, nicht den
// Antwortkörper. Für Niederländisch lag die Ursache HIER: die Zuordnung war `startsWith("en") ? "en"
// : "de"` — alles Nicht-Englische fiel auf Deutsch, obwohl NL eine vollwertige Oberflächensprache
// ist. Das Modell hat die gewählte Sprache also nie erfahren; es konnte sie gar nicht treffen.
//
// Die Reihenfolge ist bewusst „bekannte Sprache zuerst, Deutsch zuletzt": eine vierte
// Oberflächensprache landet weiterhin auf dem sicheren Default und nicht auf einem Prompt, den
// niemand geschrieben hat.
export type ReasonerLocale = "de" | "en" | "nl";

// For short or ambiguous input the user's chosen interface language is the tie-breaker.
const frageWoerter: Record<ReasonerLocale, ReadonlySet<string>> = {
  de: new Set(
    "wer wo wann wie welcher welche welches warum wieso weshalb wofür wozu wovon darf dürfen soll sollte sollen muss müssen kann können ich wir sie mich ist sind hat haben der die das ein eine einen den dem beim ohne gilt gibt was für und mit mein meine mir brauche brauchen dauert lange bitte".split(
      " ",
    ),
  ),
  en: new Set(
    "who where when how which why what should shall could would must can do does did we you i me my is are has have the an for from with without about there required this these that long may need please of whether".split(
      " ",
    ),
  ),
  nl: new Set(
    "wie waar wanneer hoe welke waarom waarvoor waardoor hoelang mag mogen moet moeten kun kunt kunnen ik je jij we wij zij mij mijn de het een is zijn wordt gelden bij tijdens zonder voor over naar deze dit wat hebben duurt graag als van".split(
      " ",
    ),
  ),
};

export function spracheDerFrage(frage: string, oberflaeche: ReasonerLocale): ReasonerLocale {
  const woerter = new Set(frage.toLocaleLowerCase().match(/\p{L}+/gu) ?? []);
  const punkte = (sprache: ReasonerLocale) =>
    [...woerter].filter((wort) => frageWoerter[sprache].has(wort)).length;
  const rang = (["de", "en", "nl"] as const)
    .map((sprache) => ({ sprache, anzahl: punkte(sprache) }))
    .sort((a, b) => b.anzahl - a.anzahl);
  const [erste, zweite] = rang;
  return woerter.size >= 2 && erste && zweite && erste.anzahl > zweite.anzahl
    ? erste.sprache
    : oberflaeche;
}

export function toReasonerLocale(language: string | undefined | null): ReasonerLocale {
  const tag = (language ?? "").toLowerCase();
  if (tag.startsWith("en")) {
    return "en";
  }
  if (tag.startsWith("nl")) {
    return "nl";
  }
  return "de";
}

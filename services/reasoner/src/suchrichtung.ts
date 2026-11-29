// A network access rule is directional. Where a question explicitly distinguishes both
// endpoints, verify the relation in the selected original instead of trusting the source ID alone.
type Netzseite = "gast" | "intern";
type Richtung = Netzseite | "beide";

const gast =
  /\b(?:guest\p{L}*|visitor\p{L}*|outsiders?|gast\p{L}*|gäst\p{L}*|besuch\p{L}*|bezoek\p{L}*|buitenstaander\p{L}*)\b/iu;
const intern =
  /\b(?:internal|intern(?:al|e|en|er|es|em)?|intranet\p{L}*|staff|employee\p{L}*|mitarbeiter\p{L}*|belegschaft\p{L}*|beschäftigt\p{L}*|personeel\p{L}*|medewerker\p{L}*|bedrijfsnet\p{L}*)\b/iu;
const netz =
  /\b(?:wi[\s\p{Pd}]*fi|wlan|wireless|draadlo\p{L}*|funk|intranet\p{L}*|\p{L}*(?:network|netz|netwerk)\p{L}*)\b/iu;
const zugriff =
  /\b(?:reach\p{L}*|access\p{L}*|connect\p{L}*|erreich\p{L}*|zug[äa]\p{L}*|zugr\p{L}*|verbind\p{L}*|bereik\p{L}*|toegang\p{L}*|verbinding\p{L}*|komen|ins|naar|op het)\b/iu;
const ursprung =
  /\b(?:from|aus|vom|von|vanuit|vanaf)\s+((?:(?:the|a|an|dem|den|der|einem|einer|de|het|een|company|firmen)\s+){0,3}[\p{L}-]+)/giu;
const passiv =
  /\b(?:accessible|reachable|reached|erreichbar|zugänglich|erreicht|bereikbaar|toegankelijk|bereikt)\b/iu;
const handelnder =
  /(?<![\p{L}\p{N}])(?:by|for|für|voor|door|to|über|over|via)\s+((?:(?:the|a|an|das|die|den|dem|einen|de|het|een)\s+){0,2}[\p{L}-]+)/giu;

function genannteSeite(wortlaut: string): Netzseite | undefined {
  if (gast.test(wortlaut)) return "gast";
  if (intern.test(wortlaut)) return "intern";
  return undefined;
}

function zugriffsrichtung(text: string): Richtung | undefined {
  if (!netz.test(text) || !zugriff.test(text)) return undefined;
  const gaststelle = gast.exec(text);
  const internstelle = intern.exec(text);
  if (!gaststelle || !internstelle) return undefined;
  if (
    /\b(?:both directions|either direction|beide[nr]? richtung\p{L}*|beide richtingen)\b/iu.test(
      text,
    )
  )
    return "beide";
  for (const marker of passiv.test(text) ? [ursprung, handelnder] : [ursprung]) {
    for (const treffer of text.matchAll(marker)) {
      const seite = genannteSeite(treffer[1] ?? "");
      if (seite) return seite;
    }
  }
  // “Can visitors reach the intranet?” / “Kunnen apparaten op het personeelsnetwerk
  // een bezoeker bereiken?” introduce the acting endpoint before the destination.
  return gaststelle.index < internstelle.index ? "gast" : "intern";
}

export function istSuchrichtungBelegt(frage: string, saetze: readonly string[]): boolean {
  const gefragt = zugriffsrichtung(frage);
  if (!gefragt) return true;
  const belegt = new Set(saetze.map(zugriffsrichtung));
  if (belegt.has("beide")) return true;
  if (gefragt === "beide") return belegt.has("gast") && belegt.has("intern");
  return belegt.has(gefragt) && !belegt.has(gefragt === "gast" ? "intern" : "gast");
}

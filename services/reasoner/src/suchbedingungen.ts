import { queryTokens } from "./provider";
import { standortWoerter } from "./suchstandort";

// A special circumstance needs its own evidence in the cited passage. These equivalents
// verify explicit qualifications across languages; they never nominate sources.
const ausdruecke = [
  /\b(?:wartung\p{L}*|instandhaltung\p{L}*|maintenance|onderhoud\p{L}*)\b/iu,
  /\b(?:notf[aä]ll\p{L}*|notlag\p{L}*|emergenc(?:y|ies)|noodgeval\p{L}*|noodsituatie\p{L}*)\b/iu,
  /\b(?:störung\p{L}*|ausf[aä]ll\p{L}*|outages?|storingen|storing)\b/iu,
  /\b(?:genehmig\p{L}*|zustimmung\p{L}*|ja (?:gesagt|sagt)|approv(?:al|als|e|es|ed|ing)|authori[sz](?:ation|ed|es)|sign(?:s|ed)?[ -]+off|says? yes|giv(?:e|es|en) (?:a nod|the go-ahead)|consent|toestemming\p{L}*|goedkeur\p{L}*|goedgekeurd\p{L}*|ja (?:heeft |had )?(?:gezegd|zegt))\b/iu,
];
// These locative and manner adverbials can qualify an entire question without any if/when
// clause. A model's pairing or translation cannot add them to the approved original.
const freieUmstaende = [
  /(?<![\p{L}\p{N}])(?:draußen|draussen|im freien|unter freiem himmel|im außenbereich|im aussenbereich|outdoors?|in the open air|outside(?!\s+(?:of|the|a|an|this|that)\b)|in de openlucht|in de buitenlucht|buitenshuis|buiten(?!\s+(?:de|het|een|dit|deze)\b))(?![\p{L}\p{N}])/iu,
  /(?<![\p{L}\p{N}])(?:drinnen|in geschlossenen r[aä]umen|im innenbereich|indoors?|binnenshuis)(?![\p{L}\p{N}])/iu,
  /(?<![\p{L}\p{N}])(?:von hand|per hand|manuell|by hand|manually|met de hand|handmatig)(?![\p{L}\p{N}])/iu,
];
const nachfrage =
  /^(?:(?:and\s+)?(?:what|how) about|und (?:bei|für|mit)|en (?:bij|voor|met))\s+(.+?)[?.!]*$/iu;
const anwendung =
  /^(?:(?:gilt|gelten|geldt)\b[^?!.]*?\s+(?:für|bei|voor|bij)|(?:does|do|would|will|should|can|is|are)\b[^?!.]*?\b(?:apply|hold|applicable)\s+(?:(?:also|equally)\s+)?(?:to|for)|(?:ist|sind|is|zijn)\b[^?!.]*?\b(?:anwendbar auf|van toepassing op))\s+(.+?)[?.!]*$/iu;
export const letzterAuftrag = (frage: string) => frage.split(" → ").at(-1)?.trim() ?? frage;

function gefragterZusatz(frage: string): string | undefined {
  const aktuell = letzterAuftrag(frage);
  const kurz = nachfrage.exec(aktuell)?.[1];
  if (kurz) return kurz;
  // A standalone “Does this apply to <topic>?” can simply name the subject. A previous
  // question or an explicit “also” identifies a new scope of an already known rule.
  return aktuell !== frage.trim() ||
    /\b(?:auch|ebenfalls|also|too|as well|ook|eveneens)\b/iu.test(aktuell)
    ? anwendung.exec(aktuell)?.[1]
    : undefined;
}

export function hatEigenenGeltungszusatz(frage: string): boolean {
  const aktuell = letzterAuftrag(frage);
  return Boolean(gefragterZusatz(frage)) || freieUmstaende.some((grenze) => grenze.test(aktuell));
}
export function freieUmstaendeBelegt(text: string, saetze: readonly string[]): boolean {
  const freie = freieUmstaende.filter((grenze) => grenze.test(text));
  return !freie.length || saetze.some((satz) => freie.every((grenze) => grenze.test(satz)));
}
// This only requests a scope check. A source may describe the wider setting in
// different words or a different language; the marker alone proves nothing.
export const ausdruecklichAusserhalb =
  /(?<![\p{L}\p{N}])(?:au(?:ß|ss)erhalb|beyond|outside\s+(?:of\s+)?(?:the|a|an|this|that|these|those)|buiten\s+(?:de|het|een|dit|deze|die|dat))(?![\p{L}\p{N}])/iu;
// A bare verb names the work the user is asking about. This enables a second reading of one
// already nominated passage; it never exempts that passage from the scope and evidence checks.
const grundtaetigkeit =
  /\b(?:(?:when|while)\s+[\p{L}-]+ing|(?:als|wanneer|terwijl)\s+(?:ik|je|wij|we|men)\s+[\p{L}-]+)\s*[?!.]*$/iu;
// Dutch puts the verb after its site. Compare the entire intervening phrase with a named
// location in the selected original. An added time, method or condition is a different phrase.
const ortVorTaetigkeit =
  /\b((?:als|wanneer|terwijl)\s+(?:ik|je|wij|we|men))\s+(?:op|in|aan|bij)\s+(?:(?:de|het)\s+)?([\p{L}\p{M}\d’' -]+?)\s+([\p{L}-]+)(?=\s*[?!.]*$)/iu;
const nameAmOrt = /\p{Lu}[\p{L}\p{M}\d’'-]*(?:[ \t]+\p{Lu}[\p{L}\p{M}\d’'-]*)*/u.source;
const benannterOrtImBeleg = new RegExp(
  `\\b(?:[Aa]m|[Ii]m|[Ii]n|[Aa]t|[Bb]ei|[Oo]p|[Aa]an|[Bb]ij|[Vv]an)\\s+(?:(?:der|dem|den|einer|einem|the|de|het)\\s+)?(${nameAmOrt})`,
  "gu",
);
// Only the lexical check of the remaining activity uses this projection. The model receives
// the whole original question and the eventual answer must retain the site's actual wording.
function ohneBelegtenTaetigkeitsort(text: string, belege: readonly string[]): string {
  const fund = ortVorTaetigkeit.exec(text);
  if (!fund?.[2]) return text;
  const ort = standortWoerter(fund[2]);
  const belegt = belege.some((satz) =>
    [...satz.matchAll(benannterOrtImBeleg)].some(
      (name) => name[1] && standortWoerter(name[1]) === ort,
    ),
  );
  return belegt ? text.replace(ortVorTaetigkeit, "$1 $3") : text;
}
export function fragtNachGrundtaetigkeit(frage: string, original: string): boolean {
  const aktuell = ohneBelegtenTaetigkeitsort(letzterAuftrag(frage), [original]);
  if (hatEigenenGeltungszusatz(frage) || ausdruecke.some((wort) => wort.test(aktuell)))
    return false;
  if (grundtaetigkeit.test(aktuell)) return true;
  // In German the bare nominalised verb can precede the object and main predicate:
  // “beim Schleifen meine Augen schützen”. The ordinary clause parser isolates that adjunct.
  const [umstand, weiterer] = umstandsbegriffe(aktuell);
  return (
    /\b[Bb]eim\s+\p{Lu}[\p{L}-]*(?:en|eln|ern)\b/u.test(aktuell) &&
    !weiterer &&
    umstand?.nominal === true &&
    umstand.begriffe.length === 1
  );
}
const bedingungssatz =
  /\b(?:if|unless|provided that|during|while|whenever|after|before|once|when(?!\s+(?:is|are|do|does|did|will|can|should|may|must)\b)|in (?:the )?(?:event|case) of|falls|wenn|sofern|während|solange|nachdem|bevor|sobald|beim|bei (?:einem|einer)|indien|tijdens|nadat|voordat|zodra|zolang|terwijl|mits|tenzij|wanneer(?!\s+(?:is|zijn|kan|mogen|mag|kunnen)\b)|in geval van|bij een|als)\b/iu;

// A role ("as a visitor") and the approval status of a source qualify a noun, not the policy.
const rollenangabe =
  /\bals\s+(?:gast|besucher(?:in)?|bezoeker|buitenstaander)(?=\s+(?:über|per|mit|ins?|auf|an|in|via|met|op|bij|aan|toegang|zugang)\b|\s*[,?.!]|$)/giu;
const quellenfreigabe =
  /\b(?:approved\s+(?:company\s+)?(?:sources?|polic(?:y|ies)|rules?|documents?)|(?:freigegeben|genehmigt)\p{L}*\s+(?:quelle\p{L}*|regel\p{L}*|dokument\p{L}*)|goedgekeurde?\s+(?:bron(?:nen)?|regel\p{L}*|document\p{L}*))\b/giu;

// For circumstances outside the known equivalents, the model aligns their meaning. Its
// evidence must come from the conditional clause itself, not from the main rule next to it.
function ausBedingungssatz(satz: string, auszug: string): boolean {
  return satz.split(/[,;.!?]/u).some((teil) => {
    const anfang = bedingungssatz.exec(teil);
    if (!anfang) return false;
    const bedingung = teil.slice(anfang.index).trim();
    const inhalt = bedingung.slice(anfang[0].length).trim();
    return (
      bedingung.includes(auszug) &&
      (auszug.match(/[\p{L}\p{N}]{3,}/gu) ?? []).some((wort) => inhalt.includes(wort))
    );
  });
}

// A work area can name its activity directly. A pairing to a locative noun in the original
// is admissible only across languages, with the whole circumstance independently present in
// the reading view below. A site name that the question already contains cannot be that anchor.
const ortsgruppe =
  /\b(?:in|im|am|at|bij|op|aan)\s+(?:(?:der|dem|den|einer|einem|the|de|het|een)\s+)?([\p{L}][\p{L}\p{M}-]{2,})/giu;
const nachgestellterStandort = new RegExp(
  `^\\s+(?:am|im|in|bei|von|at|op|aan|bij|van)\\s+(?:(?:the|de|het)\\s+)?${nameAmOrt}`,
  "u",
);
function ausOrtsangabe(original: string, auszug: string, frage: string, gefragt: string): boolean {
  const geschrieben = original.normalize("NFC").replace(/\s+/gu, " ").trim();
  const satz = geschrieben.toLowerCase();
  const argument =
    queryTokens(gefragt).length === 1 && fragtNachGrundtaetigkeit(frage, original)
      ? frage
      : gefragt;
  const [umstand, weiterer] = umstandsbegriffe(ohneBelegtenTaetigkeitsort(argument, [original]));
  if (!umstand || weiterer || umstand.begriffe.filter((wort) => !nennt(satz, wort)).length !== 1)
    return false;
  return [...satz.matchAll(ortsgruppe)].some((ort) => {
    const wort = ort[1];
    if (!wort || frage.includes(wort) || !auszug.includes(wort)) return false;
    if (ort[0].includes(auszug)) return true;
    // The cited work area may itself name a site. Showing the complete original with this
    // site does not require the user to have mentioned it. Explicit sites are checked at selection.
    const ortsende = (ort.index ?? 0) + ort[0].length;
    const standort = nachgestellterStandort.exec(geschrieben.slice(ortsende))?.[0];
    if (standort && (ort[0] + standort.toLowerCase()).endsWith(auszug)) return true;
    return (
      auszug.startsWith(ort[0]) &&
      queryTokens(auszug.slice(ort[0].length)).every((teil) => nennt(frage, teil))
    );
  });
}

// A clausal marker ("wenn …", "while …") owns every content word up to the next marker or
// punctuation mark. A nominal adjunct ("beim Schleifen von Hand im Freien") owns its noun and
// everything attached to it. In German and Dutch the main predicate follows in the same clause;
// it begins at the first determiner or pronoun that no preposition governs ("… meine Augen
// schützen"). Without such a boundary the whole remainder counts, which fails closed.
const nominalerUmstand = /^(?:beim|bei (?:einem|einer)|bij een)$/iu;
const jederBedingungssatz = new RegExp(bedingungssatz.source, "giu");
const satzglied =
  /^(?:die|das|den|dem|eine?[nm]?|kein(?:e[nmrs]?)?|(?:mein|dein|sein|ihr|unser|eur)(?:e[nmrs]?)?|euer|ich|wir|man|er|sie|es|mich|mir|uns|de|het|een|geen|mijn|je|jouw|zijn|haar|onze|ons|ik|we|wij|men)$/iu;
const verhaeltniswort =
  /^(?:von|vom|ohne|mit|in|im|an|am|auf|unter|über|für|zu|zum|zur|bei|beim|nach|vor|aus|durch|neben|hinter|zwischen|gegen|wegen|trotz|um|van|zonder|met|op|onder|aan|buiten|binnen|door|voor|na|bij|naast|tussen|tegen|uit|over|om)$/iu;

type Umstand = { nominal: boolean; begriffe: string[] };

function umstandsbegriffe(text: string): Umstand[] {
  return text.split(/[,;.!?]/u).flatMap((teil) => {
    const anfaenge = [...teil.matchAll(jederBedingungssatz)];
    return anfaenge.map((anfang, i) => {
      const rest = teil
        .slice((anfang.index ?? 0) + anfang[0].length, anfaenge[i + 1]?.index ?? teil.length)
        .trim();
      const nominal = nominalerUmstand.test(anfang[0]);
      if (!nominal) return { nominal, begriffe: queryTokens(rest) };
      const woerter = rest.split(/\s+/u);
      const ende = woerter.findIndex(
        (wort, stelle) =>
          stelle > 0 && satzglied.test(wort) && !verhaeltniswort.test(woerter[stelle - 1] ?? ""),
      );
      return {
        nominal,
        begriffe: queryTokens(woerter.slice(0, ende < 0 ? woerter.length : ende).join(" ")),
      };
    });
  });
}

// Query tokens consist of letters and digits only; each must begin a word of the sentence.
const nennt = (satz: string, begriff: string) =>
  new RegExp(`(?<![\\p{L}\\p{N}])${begriff}`, "u").test(satz);

// The cited original sentence itself names the circumstance. This needs no model claim, and a
// circumstance the sentence does not mention (maintenance, supervision, approval) stays open.
function woertlichGenannt(umstaende: readonly string[][], saetze: readonly string[]): boolean {
  return (
    umstaende.length > 0 &&
    umstaende.every(
      (begriffe) =>
        begriffe.length > 0 &&
        saetze.some((satz) => begriffe.every((begriff) => nennt(satz, begriff))),
    )
  );
}

// A date or a qualification can precede the Dutch main verb's object, outside the
// activity clause. The pairing for the activity alone says nothing about either one.
const kalenderformen = new Map<string, string>([
  ["tomorrow", "morgen"],
  ["vandaag", "heute"],
  ["today", "heute"],
  ["gisteren", "gestern"],
  ["yesterday", "gestern"],
  ["overmorgen", "übermorgen"],
  ["eergisteren", "vorgestern"],
]);
for (const sprache of ["de", "en", "nl"]) {
  const monat = new Intl.DateTimeFormat(sprache, { month: "long", timeZone: "UTC" });
  const tag = new Intl.DateTimeFormat(sprache, { weekday: "long", timeZone: "UTC" });
  for (let n = 1; n <= 12; n++) {
    kalenderformen.set(monat.format(Date.UTC(2024, n - 1, 1)).toLowerCase(), `monat${n}`);
    if (n <= 7) kalenderformen.set(tag.format(Date.UTC(2024, 0, n)).toLowerCase(), `tag${n}`);
  }
}
const kalendertext = (text: string) =>
  standortWoerter(text.replace(/\bam Morgen\b/gu, "morgens")).replace(
    /\p{L}+/gu,
    (wort) => kalenderformen.get(wort) ?? wort,
  );
const zeitangaben =
  /(?<![\p{L}\p{N}])(?:(?:\d{1,2} )?monat\d+(?: \d{4})?|\d{1,2} \d{1,2}(?: \d{4})?|tag\d+|morgen|heute|gestern|übermorgen|vorgestern)(?![\p{L}\p{N}])/gu;
const vorangestellteArt =
  /\b(zonder|onder)\s+(.+?)(?=\s+(?:mijn|jouw|zijn|haar|onze|hun|ik|wij|we|moet|moeten|mag|kan)\b|[,;?!]|$)/giu;

function vorfeldBelegt(
  frage: string,
  saetze: readonly string[],
  bindungen: unknown,
  stuetze?: readonly string[],
): boolean {
  const beginn = /\b(?:als|wanneer|terwijl)\s+(?:ik|je|wij|we|men)\b/iu.exec(letzterAuftrag(frage));
  if (!beginn || !grundtaetigkeit.test(ohneBelegtenTaetigkeitsort(beginn.input, saetze)))
    return true;
  const vorfeld = beginn.input.slice(0, beginn.index);
  const zeiten = [...kalendertext(vorfeld).matchAll(zeitangaben)].map((fund) => ` ${fund[0]} `);
  if (
    zeiten.length &&
    !saetze.some((satz) => zeiten.every((zeit) => kalendertext(satz).includes(zeit)))
  )
    return false;
  return [...vorfeld.matchAll(vorangestellteArt)].every((fund) => {
    const zusatz = standortWoerter(fund[0]);
    if (saetze.some((satz) => standortWoerter(satz).includes(zusatz))) return true;
    if (!Array.isArray(bindungen) || !stuetze) return false;
    const beleganfang =
      fund[1]?.toLowerCase() === "zonder"
        ? /^(?:ohne|without|zonder)\s+\S/iu
        : /^(?:unter|under|onder)\s+\S/iu;
    return bindungen.some(
      (b) =>
        typeof b?.frage === "string" &&
        typeof b.beleg === "string" &&
        standortWoerter(b.frage).includes(zusatz) &&
        beleganfang.test(b.beleg.trim()) &&
        saetze.some(
          (satz, i) =>
            standortWoerter(satz).includes(standortWoerter(b.beleg)) &&
            standortWoerter(stuetze[i] ?? "").includes(zusatz),
        ),
    );
  });
}

export function sindSuchbedingungenBelegt(
  frage: string,
  belegsaetze: readonly string[],
  bindungen: unknown,
  // Question and cited sentences are reliably written in different languages.
  anderssprachig = false,
  // Where the answer is given in the language of the question: the renderings of the cited
  // sentences in that language (the bound reading view; empty if there is none). They were
  // written without the pairing below and never count as evidence by themselves.
  stuetze?: readonly string[],
): boolean {
  if (!vorfeldBelegt(frage, belegsaetze, bindungen, stuetze)) return false;
  const umstaende = ohneBelegtenTaetigkeitsort(frage, belegsaetze)
    .replace(rollenangabe, " ")
    .replace(quellenfreigabe, " ");
  if (!freieUmstaendeBelegt(umstaende, belegsaetze)) return false;
  const normal = (s: string) => s.normalize("NFC").toLowerCase().replace(/\s+/gu, " ").trim();
  const frageNormal = normal(frage);
  const saetze = belegsaetze.map(normal);
  const stuetzen = stuetze?.map(normal);
  const zusatz = gefragterZusatz(frage);
  if (zusatz) {
    const begriffe = queryTokens(zusatz);
    if (!woertlichGenannt([begriffe], saetze)) {
      // Across languages require both the independent rendering and a literal application
      // phrase of the original. The duration/obligation in the main clause proves no exception.
      const paar =
        Array.isArray(bindungen) &&
        bindungen.some((b) => {
          if (typeof b?.frage !== "string" || typeof b.beleg !== "string") return false;
          const fragt = normal(b.frage);
          const nenntBeleg = normal(b.beleg);
          if (
            !frageNormal.includes(fragt) ||
            !woertlichGenannt([begriffe], [fragt]) ||
            !queryTokens(nenntBeleg).length
          )
            return false;
          return saetze.some((satz) => {
            const pos = satz.indexOf(nenntBeleg);
            if (pos < 0) return false;
            const bezug =
              /(?:^|\s)(?:für|bei|mit|for|with|voor|bij|met)\s+(?:[\p{L}-]+\s+){0,2}$/iu;
            return (
              ausBedingungssatz(satz, nenntBeleg) ||
              bezug.test(satz.slice(0, pos)) ||
              /^(?:für|bei|mit|for|with|voor|bij|met)\s+/iu.test(nenntBeleg)
            );
          });
        });
      if (!anderssprachig || !paar || !woertlichGenannt([begriffe], stuetzen ?? [])) return false;
    }
  }
  if (!bedingungssatz.test(umstaende) && !ausdruecke.some((wort) => wort.test(umstaende)))
    return true;
  // Bindings are optional model metadata. A malformed or unsupported one proves nothing and is
  // ignored; it cannot remove what the cited sentence itself states, and nothing below passes
  // on the model's word alone.
  const gedeckteUmstaende = new Set<RegExp>();
  const gebunden = new Set<string>();
  let belegt = 0;
  for (const bindung of Array.isArray(bindungen) ? bindungen : []) {
    if (!bindung || typeof bindung.frage !== "string" || typeof bindung.beleg !== "string")
      continue;
    const gefragt = normal(bindung.frage);
    const gedeckt = normal(bindung.beleg);
    if (!gefragt || !gedeckt || !frageNormal.includes(gefragt)) continue;
    const genannt = ausdruecke.filter((wort) => wort.test(gefragt));
    // A model may select the approval phrase within a full sentence that also states the
    // maintenance period. Both must be evidenced in that very sentence, never in another source.
    if (genannt.length && !genannt.some((wort) => wort.test(gedeckt))) continue;
    if (
      saetze.some(
        (satz, i) =>
          satz.includes(gedeckt) &&
          (genannt.length
            ? genannt.every((wort) => wort.test(satz))
            : ausBedingungssatz(satz, gedeckt) ||
              (anderssprachig &&
                Boolean(stuetzen?.length) &&
                ausOrtsangabe(belegsaetze[i] ?? "", gedeckt, frageNormal, gefragt))),
      )
    ) {
      belegt += 1;
      for (const wort of genannt) gedeckteUmstaende.add(wort);
      for (const wort of queryTokens(gefragt)) gebunden.add(wort);
    }
  }
  if (!ausdruecke.every((wort) => !wort.test(umstaende) || gedeckteUmstaende.has(wort)))
    return false;
  return umstandsbegriffe(umstaende).every(({ nominal, begriffe }) => {
    // Where the original uses the question's own word for the circumstance, no model claim can
    // stand in for a modifier the original does not contain ("von Hand", "im Freien").
    // Across languages the original shares only names with the question ("op de Nordkai"). The
    // circumstance is then the first word it does not contain, wherever the clause puts its verb.
    const genannt = (wort: string) => saetze.some((satz) => nennt(satz, wort));
    const kopf = anderssprachig
      ? (begriffe.find((wort) => !genannt(wort)) ?? begriffe[0])
      : begriffe[0];
    if (kopf !== undefined && genannt(kopf)) return woertlichGenannt([begriffe], saetze);
    // In another wording a verified binding must name this circumstance, and for a clause all
    // of it, not just its unmodified core.
    if (kopf === undefined) return belegt > 0;
    // A pairing is the model's word: it can copy the whole clause of the question next to a real
    // but unrelated span of the sentence. Every term of the circumstance (the activity and each
    // added manner, place or condition) must therefore also stand in the cited sentence or in
    // its rendering in the language of the question. The activity itself is the term the
    // original lacks, so a name both share never supports it. The known equivalents above are
    // such a support of their own.
    const gestuetzt = (wort: string) =>
      !stuetzen ||
      genannt(wort) ||
      stuetzen.some((satz) => nennt(satz, wort)) ||
      ausdruecke.some((gleich) => gleich.test(wort) && saetze.some((satz) => gleich.test(satz)));
    return (
      gebunden.has(kopf) &&
      begriffe.every(gestuetzt) &&
      (nominal ||
        begriffe.every((wort) => gebunden.has(wort) || saetze.some((satz) => nennt(satz, wort))))
    );
  });
}

// R-0348: der Gesprächsfaden der Fragen-Seite — DOM-freie Regeln. Eine Nachfrage fängt nicht bei
// null an: die vorangegangenen Fragen derselben Fragestrecke reisen mit (`thread` an POST /api/ask).
// R-0345 bleibt: kein offener Chatbot — der Server nutzt den Faden nur, um Quellen zu finden; die
// Antwort bleibt quellengebunden. Derselbe Deckel wie am Server (`GESPRAECHSFADEN_MAX_FRAGEN`).
export const FADEN_MAX_FRAGEN = 3;

// Nur eine sprachlich abhängige Frage übernimmt einen Themenanker. Die Antwortsuche
// entscheidet weiterhin über die Bedeutung und prüft die Quelle.
const ANSCHLUSSFORMEN = [
  /^(?:und|aber) (?:bei|in|im|mit|ohne|wenn|danach|dann)\b|^(?:und )?(?:was ist mit|wie sieht es mit)\b/u,
  /^(?:and|but) (?:if|when|for|in|after|without)\b|^(?:and )?(?:what|how) about\b/u,
  /^(?:en|maar) (?:bij|in|met|zonder|als|dan|daarna)\b|^(?:en )?hoe zit (?:dat|het) met\b/u,
  /\b(?:dafür|dabei|darauf|dazu|damit|daarvoor|daarbij|daarop|daarmee)\b/u,
  /\b(?:es|sie|ihn|ihm|er|dies|das|it|them|this|that|die|dit|dat|het)$/u,
  /\b(?:gilt|bedeutet|dauert|betrifft|funktioniert) (?:sie|er|das|dies|es) (?:auch|für|bei|in|dann|noch|genau)\b/u,
  /\b(?:does|would|could|will|can) (?:that|this|it)\b|\b(?:is|was) (?:that|this)\b/u,
  /\b(?:geldt|betekent|werkt|duurt) (?:die|dat|dit|het) (?:ook|voor|bij|in|dan|nog|precies)\b/u,
  /^(?:warum|wieso|weshalb|wie lange|wie genau|seit wann|bis wann|why|how so|how long|since when|when exactly|waarom|hoezo|hoe lang|sinds wanneer|tot wanneer)$/u,
];

function istAnschlussfrage(frage: string): boolean {
  // Im zweiten Teilsatz kann sich „sie“ auf ein in derselben Frage neu eingeführtes Thema beziehen.
  const text = frage.trim().toLowerCase().replace(/\s+/gu, " ");
  const ersterTeilsatz =
    text.split(/[.!?;…]|\s+(?:und|aber|and|but|en|maar)\s+/u, 1)[0]?.trim() ?? "";
  return ANSCHLUSSFORMEN.some((form) => form.test(ersterTeilsatz));
}

// Ben, Nacharbeit 2: DER THEMENANKER BLEIBT. Die erste Frage des Fadens nennt das Thema („Wie
// werden Urlaubstage berechnet?"); die Nachfragen danach („Und bei …?") tun das oft nicht mehr.
// Ein reines „die jüngsten drei" warf den Anker nach drei Nachfragen hinaus, und der Zusammenhang
// war weg. Begrenzt wird deshalb auf den Anker plus die jüngsten Nachfragen.
export function fadenBegrenzen(fragen: readonly string[]): string[] {
  if (fragen.length <= FADEN_MAX_FRAGEN) {
    return [...fragen];
  }
  return [...fragen.slice(0, 1), ...fragen.slice(-(FADEN_MAX_FRAGEN - 1))];
}

// Was zu einer Frage mitgeschickt wird: der Faden OHNE diese Frage selbst — dieselbe Frage erneut
// zu stellen ist eine Auffrischung, keine Nachfrage auf sich selbst.
export function fadenFuerAnfrage(faden: readonly string[], frage: string): string[] {
  if (!istAnschlussfrage(frage)) {
    return [];
  }
  // Gespeicherte Gespräche können mehrere frühere Themen enthalten.
  let start = faden.length - 1;
  while (start > 0 && istAnschlussfrage(faden[start] ?? "")) start--;
  return fadenBegrenzen(faden.slice(Math.max(start, 0)).filter((f) => f !== frage));
}

// Nach einer angekommenen Antwort (auch einer Wissenslücke) gehört die Frage zum Faden — als
// jüngste, ohne Doppelung. Die Auffrischung des Ankers selbst lässt den Faden, wie er ist.
export function fadenNachAntwort(faden: readonly string[], frage: string): string[] {
  if (faden[0] === frage) {
    return [...faden];
  }
  if (!istAnschlussfrage(frage)) {
    return [frage];
  }
  return fadenBegrenzen([...fadenFuerAnfrage(faden, frage), frage]);
}

// KW-STR / SCRUM-45/46/48: DOM-freie Richtext-Helfer für den WYSIWYG-Editor.
// Der Server ist die autoritative Sanitizing-Instanz; dies hier ist Defense-in-Depth
// für Preview/UX (gleiche Allowlist) plus Editor-State-Helfer. Rein/testbar ohne DOM.

import { decodeHtmlEntities } from "./htmlEntities";
import { normalizeImageWidth } from "./imageResize";

const ALLOWED_TAGS = new Set([
  "p",
  "br",
  "h2",
  "h3",
  "strong",
  "em",
  "u",
  "ul",
  "ol",
  "li",
  "a",
  "img",
  "blockquote",
  "pre",
  "code",
  "div",
  // Formatierung Stufe 2: Tabellen aus Import/Paste ERHALTEN (nicht editieren). Reine Struktur-Tags
  // ohne style/Handler; an Zellen nur colspan/rowspan (numerisch). Sicher — kein XSS-Vektor.
  "table",
  "thead",
  "tbody",
  "tfoot",
  "tr",
  "th",
  "td",
  "caption",
  // WP-BILD-1a (Pedi 20.07.): Bild-Fußnoten — <figure> umschließt <img> + editierbare <figcaption>.
  // figcaption trägt nur data-image-id (Anker), keine Script-/Event-Attribute.
  "figure",
  "figcaption",
]);
const VOID_TAGS = new Set(["br", "img"]);

// WP-D6b (bens ROT-Fix 1): der AUTORITATIVE Rich-Text-Tag-Vertrag wird exportiert, damit abgeleitete
// Entscheidungen NICHT eine zweite, driftanfällige Liste führen. Kommt ein neues erlaubtes Struktur-/
// Formatier-Tag dazu, schützt der Vorschlags-Guard es automatisch mit.
// R-1349 (Aufnahme gesamt-aufruferwaechter), gemessen: die Produktentscheidungen (`shouldPreserveRichBody`,
// `draftBody.ts`, `editorFigures.ts`) lesen `FLAT_BODY_TAGS` darunter; DIESEN Export liest allein
// `tests/capture/huelle-tagbewusste-grenze.test.ts`, der daraus seine Grundmenge erhebt. Er bleibt
// deshalb mit Grund stehen (Register `BEWUSST_WEB` des Aufrufer-Wächters): eine Abschrift der Liste im
// Test wäre genau die Drift, gegen die er steht.
export const RICH_TEXT_ALLOWED_TAGS: ReadonlySet<string> = ALLOWED_TAGS;
// R-1160: die Lesehülle (SanitizedHtml) zerlegt die AUSGABE dieses Sanitizers nach Tiefe und muss
// wissen, welche Tags kein Schließ-Tag bekommen — aus derselben Liste, nicht aus einer Abschrift.
export const RICH_TEXT_VOID_TAGS: ReadonlySet<string> = VOID_TAGS;
// Wirklich FLACHE Body-Tags: nur Absatz und Zeilenumbruch tragen keine erhaltenswerte Struktur/
// Formatierung. ALLES andere aus RICH_TEXT_ALLOWED_TAGS (und jedes unbekannte Tag) gilt als reich —
// bewusst konservativ (lieber erhalten als zerstören).
export const FLAT_BODY_TAGS: ReadonlySet<string> = new Set(["p", "br"]);
// SCRUM-458 (Formatierungs-Erhaltung): identische Tag-Abbildung wie der Server-Sanitizer —
// semantische Formatier-Tags aus Word/Browser-Paste auf das erlaubte Äquivalent abbilden statt
// verwerfen (Fett/Kursiv/Überschriften bleiben). Kein style; Tabellen werden als Struktur ERHALTEN
// (Stufe 2, siehe ALLOWED_TAGS) — sie werden durchgelassen, nicht abgebildet.
const TAG_MAP: Record<string, string> = {
  b: "strong",
  i: "em",
  h1: "h2",
  h4: "h3",
  h5: "h3",
  h6: "h3",
};
const ALLOWED_ATTRS: Record<string, Set<string>> = {
  a: new Set(["href", "title"]),
  // WP-BILD-1b: img trägt zusätzlich data-image-id (beidseitige Verankerung Bild↔Fußnote).
  // R-0014: `width` NUR als gezogene Prozentbreite (normalizeImageWidth) — Pixelwerte fallen.
  img: new Set(["src", "alt", "data-kw-scale", "data-image-id", "width"]),
  div: new Set(["class"]),
  // Formatierung Stufe 2 (Tabellen): nur numerische Zell-Spannen erhalten (Merges aus Word/HTML).
  th: new Set(["colspan", "rowspan"]),
  td: new Set(["colspan", "rowspan"]),
  // WP-BILD-1a: Bild-Fußnoten-Anker — nur eine sichere, tokenisierte ID (keine sonstigen Attribute).
  figcaption: new Set(["data-image-id"]),
  // JOB 509 / D5: Spiegel zu services/structure — auch der figure-CONTAINER trägt den Anker (Dreifach-
  // anker figure/img/figcaption). GENAU dieses eine Attribut, keine allgemeine Freigabe: style, class,
  // id und on* fallen weiter. Ohne diesen Eintrag löschte der Client den Container-Anker beim Speichern
  // aus dem Editor — der serverseitig gesetzte Dreifachanker wäre nach einem Roundtrip wieder ein
  // Zweifachanker. Die Identität ERZEUGT weiterhin nur der Server; der Client erhält sie.
  figure: new Set(["data-image-id"]),
};

export const IMAGE_SCALE_VALUES = ["25", "50", "75", "100"] as const;
export type ImageScaleValue = (typeof IMAGE_SCALE_VALUES)[number];
export const DEFAULT_IMAGE_SCALE: ImageScaleValue = "100";

export function normalizeImageScale(value: string | null | undefined): ImageScaleValue | null {
  if (!value) {
    return null;
  }
  const scale = value.trim();
  return IMAGE_SCALE_VALUES.includes(scale as ImageScaleValue) ? (scale as ImageScaleValue) : null;
}

// H8 / WEBA-4 / WEBB-2 / BIB-6 — LINKZIEL NACH POSITIVLISTE, GEPRUEFT AN DEM, WAS DER BROWSER LIEST.
// Die alte Pruefung sah den ROHEN Attributwert per Regex an. Der Browser dekodiert aber zuerst die
// Entities (`&#106;avascript:`, `javascript&colon;`), streicht Tab/Zeilenumbruch (`java&Tab;script:`)
// und fuehrende Steuerzeichen (`\x01javascript:`) und deutet `//`, `/\`, `\\` als fremden Host.
// Deshalb: dekodieren, Steuerzeichen (C0, inkl. Tab/LF/CR) entfernen, trimmen, dann mit dem
// WHATWG-URL-Parser auswerten. Erlaubt sind nur http:/https:/mailto:, reine Anker `#…` und Pfade mit
// genau EINEM fuehrenden `/`, die beim eigenen Ursprung bleiben. Alles andere: href entfaellt.
// AUSGEGEBEN wird der gepruefte (dekodierte) Wert, vollstaendig escaped — ein Entity, das unser
// Decoder nicht kennt (`&sol;`, `&NewLine;`), darf den Browser nicht als Entity erreichen, sonst
// wird aus dem geprueften `/&sol;evil` dort ein `//evil`. Wortgleich in services/structure/src/sanitize.ts.
const LINK_BASIS = "https://klarwerk.invalid/";
const LINK_BASIS_URSPRUNG = new URL(LINK_BASIS).origin;
const LINK_SCHEMATA: ReadonlySet<string> = new Set(["http:", "https:", "mailto:"]);

function ohneSteuerzeichen(text: string): string {
  let out = "";
  for (const zeichen of text) {
    if (zeichen.charCodeAt(0) > 0x1f) {
      out += zeichen;
    }
  }
  return out;
}

// Prueft ein bereits dekodiertes, bereinigtes Linkziel gegen die Positivliste. Exportiert, weil der
// Link-Dialog (editorLinks.ts) dieselbe Positivliste anlegt (BIB-6) — keine Zweitkopie.
export function istErlaubtesLinkziel(ziel: string): boolean {
  if (ziel.startsWith("#")) {
    return true;
  }
  let url: URL;
  try {
    url = new URL(ziel, LINK_BASIS);
  } catch {
    return false;
  }
  if (ziel.startsWith("/")) {
    return !/^\/[/\\]/.test(ziel) && url.origin === LINK_BASIS_URSPRUNG;
  }
  const schema = /^([a-zA-Z][a-zA-Z0-9+.-]*):/.exec(ziel);
  return (
    schema !== null &&
    `${(schema[1] ?? "").toLowerCase()}:` === url.protocol &&
    LINK_SCHEMATA.has(url.protocol)
  );
}

// Attributwert → gepruefter Linkziel-Wert, oder null (href entfaellt).
function sicheresLinkziel(wert: string): string | null {
  const ziel = ohneSteuerzeichen(decodeHtmlEntities(wert)).trim();
  return istErlaubtesLinkziel(ziel) ? ziel : null;
}

// Vollstaendiges Escaping fuer das Linkziel: JEDES `&` wird `&amp;` (escapeAttr liesse `&sol;` stehen).
function escapeLinkziel(ziel: string): string {
  return ziel
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

// img src: Object-Store-raw oder data:image für SICHERE Rastertypen (kein SVG → XSS).
// WP-D9c (Galerie-Auflage 3): exportiert als ZENTRALE Policy — die Galerie-Ableitung (bodyImages.ts)
// prüft damit dieselbe Grenze wie der Sanitizer (keine Zweitkopie, kein Drift).
export function isSafeImgSrc(value: string): boolean {
  const v = value.trim();
  return (
    /^\/api\/objects\/[\w-]+\/raw$/.test(v) || /^data:image\/(png|jpe?g|gif|webp);base64,/i.test(v)
  );
}

// SCRUM-314: nur sichere, statische Block-Klassen erlaubt (Basis + vier Blocktypen). Fremde Klassen,
// style und on*-Handler werden weiterhin entfernt; Reihenfolge der erlaubten Klassen bleibt stabil.
const ALLOWED_DIV_CLASSES = new Set([
  "panel",
  "callout",
  "panel-info",
  "panel-note",
  "panel-warning",
  "panel-success",
  // SCRUM-355: schmale Erweiterung für sichere Body-Datei-Referenzen (Link auf Object-Store-Raw-Pfad).
  "attachment",
  // SCRUM-438: Herkunfts-Marker für übernommenes Public-KI-/Web-Wissen („extern · ungeprüft").
  "panel-external",
]);

function sanitizeDivClass(value: string): string | null {
  const classes = value.split(/\s+/).filter((c) => ALLOWED_DIV_CLASSES.has(c));
  return classes.length > 0 ? classes.join(" ") : null;
}

function escapeText(text: string): string {
  return text
    .replace(/&(?![a-zA-Z][a-zA-Z0-9]*;|#\d+;|#x[0-9a-fA-F]+;)/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

// JOB 2675 D1 (R2-15) — DIESELBE SICHERUNG WIE SERVERSEITIG, WORTGLEICH.
//
// Der Befund und die Begruendung stehen ausgeschrieben in `services/structure/src/sanitize.ts`
// bei der dortigen `escapeAttr`. Kurz: der Tokenizer nimmt einfach gequotete Attribute an, die
// Ausgabe quotet doppelt, und `escapeText` escaped kein `"` — aus einem Attribut werden zwei,
// das zweite aktiv. Gemessen, nicht vermutet.
//
// WARUM AUCH HIER: Diese Datei ist der Spiegel des Server-Sanitizers. Waere nur eine Seite
// gefixt, bliebe die halbe Luecke — und die beiden Fassungen liefen auseinander, was in Befund 10
// desselben Reviews schon einmal Thema war. Der Paritaetstest aus JOB 2656 D3 deckt bisher nur
// die BILD-Allowlist ab; fuer diese Funktion ist er in JOB 2675 D1 erweitert worden.
function escapeAttr(value: string): string {
  return escapeText(value).replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

function parseAttrs(raw: string): Map<string, string> {
  const attrs = new Map<string, string>();
  const re = /([a-zA-Z_:][-a-zA-Z0-9_:.]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g;
  let m: RegExpExecArray | null = re.exec(raw);
  while (m !== null) {
    const name = (m[1] ?? "").toLowerCase();
    const value = m[2] ?? m[3] ?? m[4] ?? "";
    if (name && !attrs.has(name)) {
      attrs.set(name, value);
    }
    m = re.exec(raw);
  }
  return attrs;
}

// AUFNAHME 20260922 (R-0090, Kriterium 2): die SPUR einer Kennungsreparatur. Genau ein Attribut mit
// genau zwei festen Werten, nur an figure/img/figcaption — kein Fremdwert passiert:
//   · `ungueltig` — die mitgebrachte `data-image-id` war kein Token und wurde verworfen,
//   · `doppelt`   — die Kennung war schon vergeben, das Bild wurde getrennt (nur der Server trennt).
// Der Editor liest die Spur beim Öffnen, meldet sie und nimmt sie aus seinem Inhalt; gespeichert
// wird danach ohne sie. So verschweigt die Speicherung ihre Bereinigung nicht.
export const KENNUNG_SPUR_ATTR = "data-kw-kennung";
const KENNUNG_SPUR_WERTE: ReadonlySet<string> = new Set(["doppelt", "ungueltig"]);

function renderAttrs(tag: string, raw: string): string {
  const allowed = ALLOWED_ATTRS[tag];
  if (!allowed) {
    return "";
  }
  const out: string[] = [];
  let spur: string | null = null;
  for (const [name, value] of parseAttrs(raw)) {
    // AUFNAHME 20260922 (R-0090, Runde 2 Bens Befund B4): eine ungültige Kennung fällt weiter
    // weg (Sicherheitsgrenze), aber NICHT spurlos. An ihre Stelle tritt genau ein festes Merkmal
    // `data-kw-kennung="ungueltig"`, das der Editor beim Öffnen meldet. Wortgleich in beiden Sanitizern.
    if (name === KENNUNG_SPUR_ATTR) {
      if (KENNUNG_SPUR_WERTE.has(value)) {
        spur = spur ?? value;
      }
      continue;
    }
    if (name.startsWith("on") || !allowed.has(name)) {
      continue;
    }
    if (tag === "a" && name === "href") {
      const ziel = sicheresLinkziel(value);
      if (ziel !== null) {
        out.push(`href="${escapeLinkziel(ziel)}"`);
      }
      continue;
    }
    if (tag === "img" && name === "src" && !isSafeImgSrc(value)) {
      return "__INVALID_IMG__";
    }
    if (tag === "img" && name === "data-kw-scale") {
      const scale = normalizeImageScale(value);
      if (scale) {
        out.push(`${name}="${scale}"`);
      }
      continue;
    }
    // R-0014: die frei gezogene Breite — nur innerhalb der Grenzen, kanonisch („37.5%").
    if (tag === "img" && name === "width") {
      const width = normalizeImageWidth(value);
      if (width) {
        out.push(`${name}="${width}"`);
      }
      continue;
    }
    if (tag === "div" && name === "class") {
      const cls = sanitizeDivClass(value);
      if (!cls) {
        continue;
      }
      out.push(`class="${escapeAttr(cls)}"`);
      continue;
    }
    // WP-BILD-1a/1b: data-image-id (auf figcaption UND img) nur als sicheres Token (Wort-/Bindestrich-
    // Zeichen) übernehmen; alles andere fällt weg (Anker bleibt harmlos, Sanitizer-Vertrag gewahrt).
    // JOB 509 / D5: identischer Filter am figure-Container — derselbe Vertrag wie serverseitig.
    if ((tag === "figcaption" || tag === "img" || tag === "figure") && name === "data-image-id") {
      if (/^[\w-]{1,64}$/.test(value)) {
        out.push(`${name}="${value}"`);
      } else if (value !== "") {
        spur = "ungueltig";
      }
      continue;
    }
    // Formatierung Stufe 2 (Tabellen): Zell-Spannen nur als positive Ganzzahl (1–999) übernehmen.
    if ((tag === "td" || tag === "th") && (name === "colspan" || name === "rowspan")) {
      if (/^[1-9]\d{0,2}$/.test(value)) {
        out.push(`${name}="${value}"`);
      }
      continue;
    }
    // JOB 2675 D1 (R2-15): `escapeAttr` statt `escapeText` — hier entstand die Luecke, wortgleich
    // zur Serverfassung.
    out.push(`${name}="${escapeAttr(value)}"`);
  }
  if (tag === "a") {
    out.push('rel="noopener noreferrer nofollow"', 'target="_blank"');
  }
  // Die Spur steht immer am Ende des Tags — ein zweiter Durchlauf liest sie dort und schreibt sie
  // an dieselbe Stelle (Fixpunkt).
  if (spur !== null && (tag === "figcaption" || tag === "img" || tag === "figure")) {
    out.push(`${KENNUNG_SPUR_ATTR}="${spur}"`);
  }
  return out.length > 0 ? ` ${out.join(" ")}` : "";
}

// Tags, deren INHALT komplett verworfen wird (gespiegelt zu services/structure).
const DROP_CONTENT_TAGS = new Set(["script", "style", "iframe"]);

function attrValue(raw: string, name: string): string | null {
  const re = new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'>]+))`, "i");
  const match = re.exec(raw);
  return match ? (match[1] ?? match[2] ?? match[3] ?? "") : null;
}

function stripOfficeMarkup(html: string): string {
  return html
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<\?xml[\s\S]*?\?>/gi, "")
    .replace(/<xml\b[\s\S]*?<\/xml>/gi, "")
    .replace(/<o:p\b[^>]*>[\s\S]*?<\/o:p>/gi, "")
    .replace(/<\/?o:p\b[^>]*>/gi, "")
    .replace(/<meta\b[^>]*>/gi, "")
    .replace(/<link\b[^>]*>/gi, "")
    .replace(/<\/?(?:html|head|body|font)\b[^>]*>/gi, "")
    .replace(/\s(?:xmlns(?::\w+)?|lang)\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "");
}

// Formatierung Stufe 2 (Paste-Normalisierer): Word/Browser liefern Fett/Kursiv/Unterstrichen oft als
// style-basierte <span> (z. B. style="font-weight:700") statt als <b>/<i>/<u>. Der Sanitizer verwirft
// <span> (nicht erlaubt) + style → die Formatierung ginge verloren. Wir bilden die häufigen, EINDEUTIGEN
// Fälle VOR dem Sanitizing auf semantische Tags ab; der Sanitizer räumt danach auf (Sicherheitsnetz).
// Konservativ und idempotent — nach der Umschreibung matcht nichts mehr.
export function normalizeInlineFormatting(html: string): string {
  if (html.indexOf("<span") === -1) {
    return html;
  }
  return html.replace(/<span\b([^>]*)>([\s\S]*?)<\/span>/gi, (_full, rawAttrs, body) => {
    const style = attrValue(String(rawAttrs), "style");
    let out = String(body);
    if (!style) {
      return out;
    }
    if (/text-decoration(?:-line)?\s*:[^;]*underline/i.test(style)) {
      out = `<u>${out}</u>`;
    }
    if (/font-style\s*:\s*italic/i.test(style)) {
      out = `<em>${out}</em>`;
    }
    if (/font-weight\s*:\s*(?:bold|[6-9]00)\b/i.test(style)) {
      out = `<strong>${out}</strong>`;
    }
    return out;
  });
}

export function normalizeRichTextInput(input: string): string {
  if (!input) {
    return "";
  }
  return normalizeInlineFormatting(stripOfficeMarkup(input));
}

export function normalizePastedHtml(input: string): string {
  return sanitizeHtml(input);
}

export function sanitizeHtml(input: string): string {
  if (!input) {
    return "";
  }
  // Formatierung Stufe 2: style-basierte Formatierung vor dem Sanitizing auf semantische Tags abbilden.
  const html = normalizeRichTextInput(input);
  const out: string[] = [];
  const openStack: string[] = [];
  const tagRe = /<\/?([a-zA-Z][a-zA-Z0-9]*)((?:[^<>"']|"[^"]*"|'[^']*')*)>/g;
  let last = 0;
  let dropUntil: string | null = null;
  let m: RegExpExecArray | null = tagRe.exec(html);
  while (m !== null) {
    const full = m[0];
    const rawTag = (m[1] ?? "").toLowerCase();
    // SCRUM-458: bekannte Formatier-Tags auf ihr erlaubtes Äquivalent abbilden (b→strong usw.).
    const tag = TAG_MAP[rawTag] ?? rawTag;
    const isClose = full.startsWith("</");
    const text = html.slice(last, m.index);
    last = tagRe.lastIndex;

    if (dropUntil) {
      if (isClose && tag === dropUntil) {
        dropUntil = null;
      }
      m = tagRe.exec(html);
      continue;
    }

    if (text) {
      out.push(escapeText(text));
    }

    if (DROP_CONTENT_TAGS.has(tag) && !isClose) {
      dropUntil = tag;
    } else if (ALLOWED_TAGS.has(tag)) {
      if (isClose) {
        if (!VOID_TAGS.has(tag)) {
          const idx = openStack.lastIndexOf(tag);
          if (idx >= 0) {
            for (let i = openStack.length - 1; i >= idx; i -= 1) {
              out.push(`</${openStack[i]}>`);
            }
            openStack.splice(idx);
          }
        }
      } else {
        const attrs = renderAttrs(tag, m[2] ?? "");
        if (attrs !== "__INVALID_IMG__") {
          out.push(`<${tag}${attrs}>`);
          if (!VOID_TAGS.has(tag)) {
            openStack.push(tag);
          }
        }
      }
    }
    m = tagRe.exec(html);
  }
  if (!dropUntil) {
    const tail = html.slice(last);
    if (tail) {
      out.push(escapeText(tail));
    }
  }
  for (let i = openStack.length - 1; i >= 0; i -= 1) {
    out.push(`</${openStack[i]}>`);
  }
  return out.join("");
}

// ── AUFTRAG-mega84 Block B: Formatierung IN der Bildbeschreibung ────────────────────────────────
//
// Pedis entschiedener Umfang (31.07., 13:30): fett, kursiv, Zeilenumbruch — mehr nicht. Das ist
// eine VERENGUNG der vorhandenen Allowlist, keine zweite: `sanitizeCaptionHtml` schickt seine
// Eingabe zuerst durch den EINEN Sanitizer oben (`sanitizeHtml`) und wirft danach alles weg, was
// nicht zu diesen dreien gehört. Es kann also nichts durch die Fußnote hereinkommen, was nicht
// ohnehin schon durch den Body-Vertrag käme — kein `style`, keine Klassen, kein neues Tag.
// Serverseitig sind `strong`/`em`/`br` in derselben Allowlist (services/structure/src/sanitize.ts),
// `b`/`i` werden dort auf sie abgebildet; die Fußnote überlebt den Roundtrip damit unverändert.
export const CAPTION_ALLOWED_TAGS: ReadonlySet<string> = new Set(["strong", "em", "br"]);

// Ein Tag-Durchlauf über bereits sanitisiertes HTML: erlaubte Tags bleiben (NACKT — nach
// `sanitizeHtml` trägt keines von ihnen Attribute, weil keines in ALLOWED_ATTRS steht), alles
// andere fällt weg. Der Text dazwischen bleibt unberührt und damit escaped, wie er war.
export function sanitizeCaptionHtml(input: string): string {
  if (!input) {
    return "";
  }
  const safe = sanitizeHtml(input);
  const out: string[] = [];
  const tagRe = /<\/?([a-zA-Z][a-zA-Z0-9]*)((?:[^<>"']|"[^"]*"|'[^']*')*)>/g;
  let last = 0;
  let m: RegExpExecArray | null = tagRe.exec(safe);
  while (m !== null) {
    out.push(safe.slice(last, m.index));
    last = tagRe.lastIndex;
    const tag = (m[1] ?? "").toLowerCase();
    if (CAPTION_ALLOWED_TAGS.has(tag)) {
      out.push(m[0].startsWith("</") ? `</${tag}>` : `<${tag}>`);
    }
    m = tagRe.exec(safe);
  }
  out.push(safe.slice(last));
  return out.join("");
}

// Der Zähler und die Grenze der Bildbeschreibung zählen KLARTEXT, nicht Markup — sonst würde ein
// einziges <strong> dem Nutzer 17 Zeichen seines Budgets stehlen. Ein <br> zählt als ein Zeichen
// (genau das, was htmlToPlainText daraus macht), damit die Kappung nie unter ihrer eigenen Zusage
// bleibt.
export function captionPlainText(html: string): string {
  return htmlToPlainText(html);
}

// Für die Übernahme eines Vorschlags: Klartext → sicherer Fußnoten-Inhalt (dieselbe Escaping-Regel,
// die der Sanitizer auf Textknoten anwendet — eine Quelle, keine Zweitkopie).
export function escapeCaptionText(text: string): string {
  return escapeText(text);
}

// Harte Kappung auf ein KLARTEXT-Budget, ohne das Markup zu zerreißen: Tags laufen kostenlos durch
// (die Verschachtelung bleibt damit gültig), nur Textläufe werden gekürzt. Ergebnis ist nie länger
// als `max` Klartextzeichen — es kann durch Whitespace-Kollaps kürzer wirken, nie länger.
export function capCaptionHtml(html: string, max: number): string {
  if (!html) {
    return "";
  }
  const out: string[] = [];
  let budget = max;
  const tagRe = /<\/?([a-zA-Z][a-zA-Z0-9]*)((?:[^<>"']|"[^"]*"|'[^']*')*)>/g;
  let last = 0;
  const nimmText = (roh: string): void => {
    if (!roh) {
      return;
    }
    const klar = decodeHtmlEntities(roh);
    if (klar.length <= budget) {
      out.push(roh);
      budget -= klar.length;
      return;
    }
    out.push(escapeText(klar.slice(0, Math.max(0, budget))));
    budget = 0;
  };
  let m: RegExpExecArray | null = tagRe.exec(html);
  while (m !== null) {
    nimmText(html.slice(last, m.index));
    last = tagRe.lastIndex;
    const tag = (m[1] ?? "").toLowerCase();
    if (tag === "br") {
      // Ein Umbruch wird zu einem Klartextzeichen — er muss sein Budget also auch bezahlen.
      if (budget >= 1) {
        out.push(m[0]);
        budget -= 1;
      }
    } else {
      out.push(m[0]);
    }
    m = tagRe.exec(html);
  }
  nimmText(html.slice(last));
  return out.join("");
}

// WP-IC-PAKET-1 (Teil 1): Entity-Dekodierung als EIN Durchlauf über den zentralen Client-Decoder
// (htmlEntities.ts, Spiegel des Server-Originals) — die alte Ersetzungskette ließ &uuml;/&#228; roh
// stehen und war doppel-dekodier-anfällig (&amp; zuerst). Gleiches Verhalten wie
// services/structure htmlToPlainText (Parität per Test gepinnt).
export function htmlToPlainText(html: string): string {
  return decodeHtmlEntities(
    html
      .replace(/<\/(p|h2|h3|li|blockquote|div|caption|figcaption|th|td|tr|pre)>/gi, " ")
      .replace(/<br\s*\/?>/gi, " ")
      .replace(/<[^>]*>/g, ""),
  )
    .replace(/\s+/g, " ")
    .trim();
}

// Leer = kein sichtbarer Inhalt (nur Whitespace/leere Tags).
export function isEmptyHtml(html: string | null | undefined): boolean {
  if (!html) {
    return true;
  }
  return htmlToPlainText(html).length === 0 && !/<img\b/i.test(html);
}

// Bild aus dem Object-Store als <img>-Markup (für insert-at-cursor im Editor).
export function insertImageHtml(objectId: string, alt: string): string {
  return insertImageSrcHtml(`/api/objects/${objectId}/raw`, alt);
}

export function insertImageSrcHtml(src: string, alt: string): string {
  const safeSrc = src.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
  const safeAlt = alt.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
  return `<img src="${safeSrc}" alt="${safeAlt}" data-kw-scale="${DEFAULT_IMAGE_SCALE}">`;
}

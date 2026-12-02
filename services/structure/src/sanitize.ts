// SCRUM-45/46/48 (KW-STR) / NFR-SEC-04: reiner, DOM-freier Allowlist-Sanitizer für
// den WYSIWYG-Body. Server-autoritativ — jedes bodyHtml läuft hier durch, bevor es
// persistiert wird. Bewusst eng: nur eine kleine, sichere Tag-/Attribut-Menge.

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
  // figcaption trägt nur data-image-id (Anker), keine Script-/Event-Attribute. Server-autoritativ, damit
  // die Fußnote beim Speichern nicht verloren geht (Gegenstück zum Client-Sanitizer richText.ts).
  "figure",
  "figcaption",
]);

// Selbstschließende/leere Elemente ohne End-Tag.
const VOID_TAGS = new Set(["br", "img"]);

// SCRUM-458 (Formatierungs-Erhaltung, Pedi K.-o.-Kriterium): Beim Einfügen aus Word/Browser kommen
// oft semantische Formatier-Tags, die nicht in unserer engen Allowlist stehen — sie werden auf das
// erlaubte Äquivalent ABGEBILDET statt verworfen, damit Fett/Kursiv/Überschriften erhalten bleiben.
// (Rein semantisch, kein style/kein Skript — die Sicherheits-Leitplanke bleibt unangetastet.)
// Tabellen werden inzwischen als Struktur ERHALTEN (Stufe 2, siehe ALLOWED_TAGS) — durchgelassen,
// nicht abgebildet. Weiterhin NICHT enthalten: style-basierte Formatierung
// (z. B. <span style="font-weight:bold">) — das übernimmt der Paste-Normalisierer in Stufe 2.
const TAG_MAP: Record<string, string> = {
  b: "strong",
  i: "em",
  h1: "h2",
  h4: "h3",
  h5: "h3",
  h6: "h3",
};

// WP-BILD-1a/1b + JOB 509 / R2: Der Bild-Fußnoten-Anker ist ein reines Token (Wort-/Bindestrich-
// Zeichen, höchstens 64). Eine Wahrheit für Sanitizer UND Fußnoten-Scanner (captions.ts) — sonst
// driften Schreib- und Leseseite der Identität auseinander.
export const IMAGE_ANCHOR_ATTR = "data-image-id";
const IMAGE_ANCHOR_TOKEN_RE = /^[\w-]{1,64}$/;

export function isImageAnchorId(value: string): boolean {
  return IMAGE_ANCHOR_TOKEN_RE.test(value);
}

// Erlaubte Attribute je Tag (alles andere wird verworfen, inkl. on*-Handler/style).
const ALLOWED_ATTRS: Record<string, Set<string>> = {
  a: new Set(["href", "title"]),
  // WP-BILD-1b: img trägt zusätzlich data-image-id (beidseitige Verankerung Bild↔Fußnote).
  // R-0014: `width` NUR als gezogene Prozentbreite (sanitizeImageWidth) — Pixelwerte fallen.
  img: new Set(["src", "alt", "data-kw-scale", "data-image-id", "width"]),
  div: new Set(["class"]),
  // Formatierung Stufe 2 (Tabellen): nur numerische Zell-Spannen erhalten (Merges aus Word/HTML).
  th: new Set(["colspan", "rowspan"]),
  td: new Set(["colspan", "rowspan"]),
  // WP-BILD-1a: Bild-Fußnoten-Anker — nur eine sichere, tokenisierte ID (keine sonstigen Attribute).
  figcaption: new Set(["data-image-id"]),
  // JOB 509 / R2+D5: auch die figure trägt den Anker (Dreifachanker figure/img/figcaption) — GENAU
  // dieses eine Attribut, keine allgemeine Freigabe (style/class/id/on* fallen weiter). Vorher fiel ein
  // am Container gesetzter Anker ersatzlos weg, womit die Klammer um Bild + Fußnote nur aus der Position
  // bestand. Gesetzt wird er in anchorFigures(); hier steht nur, dass er die Allowlist passieren darf.
  figure: new Set(["data-image-id"]),
};

const IMAGE_SCALE_VALUES = new Set(["25", "50", "75", "100"]);

function sanitizeImageScale(value: string): string | null {
  const scale = value.trim();
  return IMAGE_SCALE_VALUES.has(scale) ? scale : null;
}

// R-0014 (Bildgröße frei an Griffen ziehen): die gezogene Breite als HTML-`width` am <img>, NUR als
// Prozent der Spalte mit höchstens einer Nachkommastelle, 10–100. Kanonische Ausgabe („37.0%" →
// „37%"), damit sanitize(sanitize(x)) === sanitize(x). Pixelwerte, Einheiten, Ausdrücke und Werte
// außerhalb der Grenzen fallen ersatzlos. Spiegel: apps/web/src/lib/imageResize.ts.
const IMAGE_WIDTH_MIN_PERCENT = 10;
const IMAGE_WIDTH_MAX_PERCENT = 100;
const IMAGE_WIDTH_RE = /^(\d{1,3}(?:\.\d)?)%$/;

function sanitizeImageWidth(value: string): string | null {
  const m = IMAGE_WIDTH_RE.exec(value.trim());
  if (!m) {
    return null;
  }
  const percent = Number(m[1]);
  if (
    !Number.isFinite(percent) ||
    percent < IMAGE_WIDTH_MIN_PERCENT ||
    percent > IMAGE_WIDTH_MAX_PERCENT
  ) {
    return null;
  }
  const gerundet = Math.round(percent * 10) / 10;
  return Number.isInteger(gerundet) ? `${gerundet}%` : `${gerundet.toFixed(1)}%`;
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
// wird aus dem geprueften `/&sol;evil` dort ein `//evil`. Wortgleich in apps/web/src/lib/richText.ts.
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

// Prueft ein bereits dekodiertes, bereinigtes Linkziel gegen die Positivliste.
function istErlaubtesLinkziel(ziel: string): boolean {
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

// img src: nur interner Object-Store-Raw-Pfad oder data:image für SICHERE Rastertypen.
// image/svg+xml ist bewusst NICHT erlaubt (SVG kann Skripte tragen → XSS).
function isSafeImgSrc(value: string): boolean {
  const v = value.trim();
  return (
    /^\/api\/objects\/[\w-]+\/raw$/.test(v) || /^data:image\/(png|jpe?g|gif|webp);base64,/i.test(v)
  );
}

// SCRUM-314: div nur als Panel/Callout-Container + vier sichere Blocktyp-Varianten. Fremde Klassen,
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
  // SCRUM-438: übernommener Public-KI-/Web-Block wird als „extern · ungeprüft" markiert (stabiles,
  // sprachunabhängiges Herkunfts-Marker-Klassenzeichen; nur eine Klasse, kein Skript/Style).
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

// ================================================================================================
// JOB 2675 D1 (R2-15) — EIN ATTRIBUTWERT DARF DEN ATTRIBUTWERT NICHT VERLASSEN.
// ================================================================================================
//
// DER BEFUND, ausgefuehrt und nicht gelesen: Der Tokenizer nimmt EINFACH gequotete Attribute an
// (`'([^']*)'` in `parseAttrs`), deren Wert also ein `"` enthalten darf. `renderAttrs` gibt aber
// DOPPELT gequotet aus — und `escapeText` escaped `&`, `<`, `>`, jedoch KEIN `"`. Gemessen an
// dieser Datei, vor dem Fix:
//
//     Eingabe:     <img src="data:image/png;base64,AAAA" alt='x" onerror="alert(1)'>
//     Gespeichert: <img src="data:image/png;base64,AAAA" alt="x" onerror="alert(1)">
//
// Aus EINEM harmlosen Attribut wurden ZWEI, das zweite aktiv. Das ist gespeichertes Markup, kein
// Anzeigefehler: es steht so im Entwurf und im Wissensobjekt.
//
// WARUM `escapeText` DAFUER NICHT REICHT UND AUCH NICHT ERWEITERT WIRD: Es escaped TEXTinhalt,
// und dort ist ein `"` voellig harmlos — `<p>Er sagte "hallo"</p>` soll genau so lesbar bleiben.
// Ein `&quot;` im Fliesstext waere eine Verschlechterung ohne Sicherheitsgewinn. Die beiden Orte
// haben verschiedene Gefahren, also brauchen sie zwei Funktionen.
//
// `'` WIRD MIT ESCAPED, obwohl die Ausgabe doppelt quotet: Es kostet nichts und macht die Funktion
// unabhaengig davon, mit welchem Anfuehrungszeichen ein kuenftiger Aufrufer ausgibt. Eine
// Sicherung, die nur unter der heutigen Ausgabeform haelt, ist eine halbe.
//
// DIE EIGENTLICHE ZUSICHERUNG IST DER FIXPUNKT: `sanitize(sanitize(x)) === sanitize(x)`. Ein
// Sanitizer, dessen Ausgabe beim zweiten Durchlauf anders aussieht, hat beim ersten etwas erzeugt,
// das er selbst fuer gefaehrlich haelt. Gepinnt in `sanitize.test.ts`.
function escapeAttr(value: string): string {
  return escapeText(value).replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

function parseAttrs(raw: string): Map<string, string> {
  const attrs = new Map<string, string>();
  const re = /([a-zA-Z_:][-a-zA-Z0-9_:.]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g;
  let m: RegExpExecArray | null;
  // biome-ignore lint/suspicious/noAssignInExpressions: Standard-Regex-Iteration.
  while ((m = re.exec(raw)) !== null) {
    const name = (m[1] ?? "").toLowerCase();
    const value = m[2] ?? m[3] ?? m[4] ?? "";
    if (name && !attrs.has(name)) {
      attrs.set(name, value);
    }
  }
  return attrs;
}

// AUFNAHME 20260922 (R-0090, Kriterium 2): die SPUR einer Kennungsreparatur. Genau ein Attribut mit
// genau zwei festen Werten, nur an figure/img/figcaption — kein Fremdwert passiert:
//   · `ungueltig` — die mitgebrachte `data-image-id` war kein Token und wurde verworfen,
//   · `doppelt`   — die Kennung war schon vergeben, das Bild wurde getrennt (nur der Server trennt).
// Der Editor liest die Spur beim Öffnen, meldet sie und nimmt sie aus seinem Inhalt; gespeichert
// wird danach ohne sie. So verschweigt die Speicherung ihre Bereinigung nicht.
const KENNUNG_SPUR_ATTR = "data-kw-kennung";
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
      return "__INVALID_IMG__"; // Bild ohne sichere src komplett verwerfen
    }
    if (tag === "img" && name === "data-kw-scale") {
      const scale = sanitizeImageScale(value);
      if (scale) {
        out.push(`${name}="${scale}"`);
      }
      continue;
    }
    if (tag === "img" && name === "width") {
      const width = sanitizeImageWidth(value);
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
    // JOB 509 / R2: dieselbe Tokenprüfung gilt jetzt auch für figure — EINE Wahrheit (isImageAnchorId).
    if ((tag === "figcaption" || tag === "img" || tag === "figure") && name === IMAGE_ANCHOR_ATTR) {
      if (isImageAnchorId(value)) {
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
    // JOB 2675 D1 (R2-15): `escapeAttr` statt `escapeText` — HIER entstand die Luecke. Der Wert
    // wird doppelt gequotet ausgegeben, also muss ein `"` im Wert unschaedlich gemacht werden,
    // sonst schliesst er das Attribut und alles Folgende wird zu eigenen Attributen.
    out.push(`${name}="${escapeAttr(value)}"`);
  }
  // Links immer mit Schutz öffnen.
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

// Tags, deren INHALT komplett verworfen wird (nicht als Text behalten) — XSS/Style-Leaks.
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

// Formatierung Stufe 2 (Paste-Normalisierer, autoritativ am Server): Word/Browser liefern Fett/Kursiv/
// Unterstrichen oft als style-basierte <span> (z. B. style="font-weight:700") statt als <b>/<i>/<u>.
// Der Sanitizer verwirft <span> + style → Formatierung ginge verloren. Wir bilden die häufigen,
// EINDEUTIGEN Fälle VOR dem Sanitizing auf semantische Tags ab; der Sanitizer räumt danach auf.
// Konservativ und idempotent — nach der Umschreibung matcht nichts mehr.
function normalizeInlineFormatting(html: string): string {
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

function normalizeRichTextInput(input: string): string {
  if (!input) {
    return "";
  }
  return normalizeInlineFormatting(stripOfficeMarkup(input));
}

// ============================================================================================
// JOB 509 / R2: FIGURE-/BILD-/FUSSNOTEN-ANKER — Identität statt Position.
// ============================================================================================
// Bisher entstand die Paarung Bild ↔ Fußnote allein aus der Verschachtelung. Das trägt genau so
// lange, wie niemand die Reihenfolge anfasst: Zwei figures mit DERSELBEN Bildquelle und DEMSELBEN
// Fußnotentext sind nach dem Sanitizing ununterscheidbar — Byte-Budget, Editor-Roundtrip, Import
// oder Suche können sie dann vertauschen, ohne dass es auffällt.
//
// Dieser Durchlauf zieht die Identität deshalb in den Anker: Innerhalb jeder figure teilen der
// CONTAINER, das Bild und die Fußnote GENAU EIN tokenvalidiertes data-image-id, das bodyweit
// eindeutig ist. Vorhandene Anker führen (nichts wird ohne Not umbenannt); nur wenn keiner da oder
// einer schon vergeben ist, entsteht ein frischer, rein zählend vergebener Anker — deterministisch,
// ohne Zufall und ohne Uhrzeit.
//
// JOB 509 / D5: Der Anker wird am figure-Tag auch ERZEUGT, nicht nur erhalten. Ein Container ohne
// eigene Identität wäre nur über seine Position auffindbar — genau das, was dieser Vertrag ausschließt.
// Fehlt die Fußnote, teilen figure und img denselben Wert. Der Client-Sanitizer (richText.ts) erhält
// denselben Anker unter demselben Tokenfilter, damit er den Editor-Roundtrip überlebt.
const GENERATED_ANCHOR_PREFIX = "kw-fig-";
const ANCHOR_TAG_RE = /<(\/?)(figure|img|figcaption)\b([^>]*)>/g;

interface AnchorSlot {
  readonly start: number;
  readonly end: number;
  readonly name: string;
  readonly text: string;
}

interface FigureGroup {
  readonly figure: AnchorSlot;
  readonly children: AnchorSlot[];
}

// Liest den Anker aus einem bereits sanitisierten Open-Tag (Form: name="token", immer doppelt
// gequotet — renderAttrs erzeugt nichts anderes). Ungültige Werte gelten als „kein Anker".
function readAnchor(tagText: string): string | null {
  const marker = ` ${IMAGE_ANCHOR_ATTR}="`;
  const at = tagText.indexOf(marker);
  if (at < 0) {
    return null;
  }
  const from = at + marker.length;
  const to = tagText.indexOf('"', from);
  if (to < 0) {
    return null;
  }
  const value = tagText.slice(from, to);
  return isImageAnchorId(value) ? value : null;
}

function stripAnchor(tagText: string): string {
  const marker = ` ${IMAGE_ANCHOR_ATTR}="`;
  const at = tagText.indexOf(marker);
  if (at < 0) {
    return tagText;
  }
  const to = tagText.indexOf('"', at + marker.length);
  return to < 0 ? tagText : tagText.slice(0, at) + tagText.slice(to + 1);
}

// Setzt den Anker; ein bereits passender Anker bleibt an SEINER Stelle stehen (Idempotenz: ein
// zweiter Durchlauf darf das Markup nicht ein einziges Byte verschieben).
function withAnchor(tagText: string, name: string, id: string): string {
  if (readAnchor(tagText) === id) {
    return tagText;
  }
  const base = stripAnchor(tagText);
  const nameEnd = 1 + name.length;
  return `${base.slice(0, nameEnd)} ${IMAGE_ANCHOR_ATTR}="${id}"${base.slice(nameEnd)}`;
}

// R-0090: die Spur an ein Tag setzen — an dessen Ende, wie `renderAttrs` sie schreibt, damit ein
// zweiter Durchlauf sie an derselben Stelle wiederfindet. Eine vorhandene Spur bleibt (je Tag eine).
function mitKennungsSpur(tagText: string, wert: string): string {
  if (tagText.includes(` ${KENNUNG_SPUR_ATTR}="`)) {
    return tagText;
  }
  return `${tagText.slice(0, -1)} ${KENNUNG_SPUR_ATTR}="${wert}">`;
}

function anchorFigures(html: string): string {
  if (html.indexOf("<figure") < 0) {
    return html;
  }
  const groups: FigureGroup[] = [];
  const loose: AnchorSlot[] = [];
  const used = new Set<string>();
  const stack: FigureGroup[] = [];
  ANCHOR_TAG_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  // biome-ignore lint/suspicious/noAssignInExpressions: Standard-Regex-Iteration.
  while ((m = ANCHOR_TAG_RE.exec(html)) !== null) {
    const name = m[2] ?? "";
    if (m[1] === "/") {
      if (name === "figure") {
        stack.pop();
      }
      continue;
    }
    const slot: AnchorSlot = {
      start: m.index,
      end: ANCHOR_TAG_RE.lastIndex,
      name,
      text: m[0],
    };
    const present = readAnchor(slot.text);
    if (present) {
      used.add(present);
    }
    if (name === "figure") {
      const group: FigureGroup = { figure: slot, children: [] };
      groups.push(group);
      stack.push(group);
      continue;
    }
    const open = stack[stack.length - 1];
    if (open) {
      open.children.push(slot);
    } else {
      loose.push(slot);
    }
  }

  const claimed = new Set<string>();
  const replacements = new Map<number, string>();
  let seq = 0;
  const nextGeneratedAnchor = (): string => {
    for (;;) {
      seq += 1;
      const candidate = `${GENERATED_ANCHOR_PREFIX}${seq}`;
      if (!used.has(candidate)) {
        used.add(candidate);
        return candidate;
      }
    }
  };

  for (const group of groups) {
    const figureAnchor = readAnchor(group.figure.text);
    if (group.children.length === 0 && !figureAnchor) {
      continue; // leere figure — es gibt nichts zu verankern
    }
    // AUFNAHME 20260922 (Bildidentität, R-0009 / I50 erstens): DIE KENNUNG KOMMT VOM BILD.
    //
    // Bis hierher führte der Container, danach das erste Kind mit freiem Anker. Zwei Folgen, beide
    // still und beide dauerhaft, weil jeder Speicherweg hier durchläuft:
    //   · Rahmen `a`, Bild `a`, Fußnote `b` → alle `a`. Die fremde Beschreibung hing danach an
    //     Bild `a`, und die Kennungen behaupteten, das sei richtig — der Fehler löschte seine Spur.
    //   · Bild OHNE Kennung neben Fußnote `x` (ein ersetztes Bild, I50 erstens) → das Bild erbte
    //     `x` und damit die alte Beschreibung.
    // Jetzt führt die Kennung des ERSTEN BILDES. Ist sie schon vergeben, bekommt es eine frische.
    // Hat es keine, aber die Hülle ist verankert, ist das Bild nachträglich hineingekommen (jede
    // verankernde Stelle setzt Hülle UND Bild): es bekommt eine frische und erbt nichts. Nur in
    // einer nie verankerten Hülle (Altbestand, fremdes Markup) gilt die alte Reihenfolge — dort ist
    // die Struktur die einzige Auskunft. Fußnoten werden unten nur noch angeglichen, wenn sie keine
    // Kennung tragen oder der Kennung eines Bildes dieser Hülle folgen; jede andere behält ihre.
    // Dieselbe Regel steht im Editor (`ensureImageAnchors`, `apps/web/src/lib/editorFigures.ts`).
    const erstesBild = group.children.find((child) => child.name === "img");
    const bildAnker = erstesBild ? readAnchor(erstesBild.text) : null;
    const bildFuehrt = erstesBild !== undefined && (bildAnker !== null || figureAnchor !== null);
    let id: string | null = null;
    if (bildFuehrt) {
      id = bildAnker && !claimed.has(bildAnker) ? bildAnker : null;
    } else {
      id = figureAnchor && !claimed.has(figureAnchor) ? figureAnchor : null;
    }
    if (!id && !bildFuehrt) {
      for (const child of group.children) {
        const childAnchor = readAnchor(child.text);
        if (childAnchor && !claimed.has(childAnchor)) {
          id = childAnchor;
          break;
        }
      }
    }
    if (!id) {
      if (group.children.length === 0) {
        // Container mit bereits vergebenem Anker und ohne Inhalt: der Doppelanker fällt.
        replacements.set(group.figure.start, stripAnchor(group.figure.text));
        continue;
      }
      id = nextGeneratedAnchor();
    }
    claimed.add(id);
    // JOB 509 / D5: Der Container trägt den Anker immer mit — auch wenn er im Eingang keinen hatte.
    replacements.set(group.figure.start, withAnchor(group.figure.text, "figure", id));

    // SHIP 12 (18.08.2026): ZWEI BILDER SIND ZWEI GEGENSTÄNDE, auch in EINER Hülle.
    //
    // Bis hierher bekam die ganze Gruppe einen Anker, der auf alle Kinder geschrieben wurde. Für
    // den Regelfall — ein Bild, eine Fußnote — ist das genau richtig und bleibt so. Word liefert
    // aber regelmäßig EINE figure mit ZWEI Bildern; die trugen danach beide `kw-fig-1`.
    //
    // Der Schaden entstand eine Etage später und war deshalb schwer zu finden: Der Editor macht die
    // Hülle flach (`editorFigures.ts`), respektiert dabei vorhandene Kennungen — zu Recht, denn
    // Überschreiben hat früher Zuordnungen zerstört — und trug die Doppelung weiter. Im Browser
    // standen dann zwei Bilder mit derselben Identität: Wer beide beschreibt, beschreibt am Ende
    // dasselbe oder verliert eine Beschreibung beim Wiederöffnen. Drei Browserfälle melden das seit
    // dem 15.08. (huelle-tabelle, huelle2-reihenfolge, mega89-mehrbild) und galten als Editordefekt.
    //
    // JEDES WEITERE BILD bekommt deshalb hier seine eigene Identität. Ein bereits vorhandener,
    // noch freier Anker führt weiter (Stabilität, dieselbe Regel wie oben); sonst entsteht ein
    // frischer, rein zählend vergebener.
    //
    // DIE FUSSNOTE BLEIBT BEIM ERSTEN BILD. Bei einer Fußnote und zwei Bildern ist nicht
    // entscheidbar, welches sie beschreibt — sie an beide zu hängen behauptete genau das für jedes
    // von ihnen. Das ist wörtlich dieselbe Antwort wie in `editorFigures.ts`, nicht eine zweite.
    //
    // `bildFolge` hält fest, welche EINGANGSKENNUNG eines Bildes zu welcher AUSGANGSKENNUNG wurde.
    // Eine Fußnote mit der Eingangskennung eines Bildes dieser Hülle folgt ihm — auch wenn das Bild
    // wegen einer Doppelung umbenannt wurde. Das Paar bleibt zusammen.
    const bildFolge = new Map<string, string>();
    let erstes = true;
    for (const child of group.children) {
      if (child.name !== "img") {
        continue;
      }
      const eigener = readAnchor(child.text);
      let ziel = id;
      if (!erstes) {
        ziel = eigener && !claimed.has(eigener) ? eigener : nextGeneratedAnchor();
        claimed.add(ziel);
      }
      erstes = false;
      if (eigener && !bildFolge.has(eigener)) {
        bildFolge.set(eigener, ziel);
      }
      // R-0090 (Runde 2, Bens Befund B4): trug das Bild eine Kennung und bekommt jetzt eine andere,
      // war sie schon vergeben — es wurde getrennt. Das bleibt als Spur am Bild stehen.
      const getrennt = eigener !== null && eigener !== ziel;
      const neu = withAnchor(child.text, child.name, ziel);
      replacements.set(child.start, getrennt ? mitKennungsSpur(neu, "doppelt") : neu);
    }
    for (const child of group.children) {
      if (child.name === "img") {
        continue;
      }
      const eigener = readAnchor(child.text);
      if (!eigener) {
        replacements.set(child.start, withAnchor(child.text, child.name, id));
        continue;
      }
      // Eine Fußnote mit eigener, abweichender Kennung behält sie — auch in einer Hülle ohne Bild.
      // Sichtbar danebenstehende Kennungen sind reparierbar; eine überschriebene ist es nicht.
      const folgt = bildFolge.get(eigener);
      if (folgt !== undefined) {
        replacements.set(child.start, withAnchor(child.text, child.name, folgt));
      }
    }
  }

  // Anker außerhalb jeder figure gehören zu keinem Paar. Sie bleiben stehen.
  //
  // AUFNAHME 20260922 (Runde 2, Bens Befund B2): hier fiel bisher JEDER lose Anker, dessen
  // Kennung eine figure beanspruchte — auch der einer losen FUSSNOTE. Deren Kennung ist aber gerade
  // die Aussage „ich beschreibe dieses Bild"; getrennt gespeichert war die Zuordnung danach fort.
  // Eine lose Fußnote behält ihre Kennung jetzt immer; Editor (`ensureImageAnchors`) und Galerie
  // (`bodyImages.ts`) lesen sie als Beschreibung, wenn sie die einzige mit dieser Kennung ist.
  // Ein loses BILD mit schon vergebener Kennung ist dagegen ein Doppel: seine Kennung fällt wie
  // bisher (der Editor verankert es beim Öffnen neu), aber mit der Spur „doppelt".
  for (const slot of loose) {
    const present = readAnchor(slot.text);
    if (present && claimed.has(present) && slot.name === "img") {
      replacements.set(slot.start, mitKennungsSpur(stripAnchor(slot.text), "doppelt"));
    }
  }

  if (replacements.size === 0) {
    return html;
  }
  const slots: AnchorSlot[] = [];
  for (const group of groups) {
    slots.push(group.figure, ...group.children);
  }
  slots.push(...loose);
  slots.sort((a, b) => a.start - b.start);
  const out: string[] = [];
  let cursor = 0;
  for (const slot of slots) {
    const next = replacements.get(slot.start);
    if (next === undefined || next === slot.text) {
      continue;
    }
    out.push(html.slice(cursor, slot.start), next);
    cursor = slot.end;
  }
  out.push(html.slice(cursor));
  return out.join("");
}

// Allowlist-Tokenizer: läuft das HTML einmal durch, gibt nur erlaubte Tags + Text aus.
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
  let dropUntil: string | null = null; // wenn gesetzt: Inhalt bis zum Close-Tag verwerfen
  let m: RegExpExecArray | null;
  // biome-ignore lint/suspicious/noAssignInExpressions: Standard-Regex-Iteration.
  while ((m = tagRe.exec(html)) !== null) {
    const full = m[0];
    const rawTag = (m[1] ?? "").toLowerCase();
    // SCRUM-458: bekannte Formatier-Tags auf das erlaubte Äquivalent abbilden (b→strong usw.);
    // Open- und Close-Tag werden identisch abgebildet, damit der Schließ-Stack konsistent bleibt.
    const tag = TAG_MAP[rawTag] ?? rawTag;
    const isClose = full.startsWith("</");
    const text = html.slice(last, m.index);
    last = tagRe.lastIndex;

    // Innerhalb von script/style/iframe: Text + alle Tags verwerfen, bis zum Close.
    if (dropUntil) {
      if (isClose && tag === dropUntil) {
        dropUntil = null;
      }
      continue;
    }

    if (text) {
      out.push(escapeText(text));
    }

    if (DROP_CONTENT_TAGS.has(tag) && !isClose) {
      dropUntil = tag; // Inhalt komplett verwerfen
      continue;
    }
    if (!ALLOWED_TAGS.has(tag)) {
      continue; // unbekannte/gefährliche Tags verwerfen (Inhalt bleibt als Text)
    }
    if (isClose) {
      if (VOID_TAGS.has(tag)) {
        continue;
      }
      const idx = openStack.lastIndexOf(tag);
      if (idx >= 0) {
        // alle bis dahin offenen Tags schließen (toleriert Verschachtelungsfehler)
        for (let i = openStack.length - 1; i >= idx; i -= 1) {
          out.push(`</${openStack[i]}>`);
        }
        openStack.splice(idx);
      }
      continue;
    }

    const attrs = renderAttrs(tag, m[2] ?? "");
    if (attrs === "__INVALID_IMG__") {
      continue;
    }
    if (VOID_TAGS.has(tag)) {
      out.push(`<${tag}${attrs}>`);
    } else {
      out.push(`<${tag}${attrs}>`);
      openStack.push(tag);
    }
  }
  // Tail nur ausgeben, wenn nicht in einem Drop-Block (unbalanciertes script o. Ä.).
  if (!dropUntil) {
    const tail = html.slice(last);
    if (tail) {
      out.push(escapeText(tail));
    }
  }
  // Noch offene Tags sauber schließen.
  for (let i = openStack.length - 1; i >= 0; i -= 1) {
    out.push(`</${openStack[i]}>`);
  }
  // JOB 509 / R2: zum Schluss die Bild-/Fußnoten-Paarung eindeutig verankern (siehe anchorFigures).
  // Läuft nur an, wenn der Body überhaupt eine figure enthält.
  return anchorFigures(out.join(""));
}

// WP-IC-PAKET-1 (Teil 1, Pedis Screenshot &uuml;/&auml;/&middot;): HTML-Entities EINMAL und vollständig
// dekodieren. Die alte 6-Entity-Kette ließ benannte Latin-/Satzzeichen-Entities (&uuml; &middot; …) und
// numerische (&#228; &#xE4;) roh im Text stehen — UND war doppel-dekodier-anfällig, weil &amp; ZUERST
// ersetzt wurde (aus &amp;lt; wurde erst &lt;, dann fälschlich <). Hier: EIN einziger Regex-Durchlauf —
// String.replace scannt die Ausgabe NICHT erneut, daher wird &amp;uuml; korrekt zu „&uuml;" (Literal),
// nie zu ü. Unbekannte benannte Entities bleiben unverändert (ehrlich, nichts raten); ungültige
// Codepoints (Steuerzeichen, Surrogate, > U+10FFFF) bleiben als Roh-Text stehen (fail-closed).
// Ergebnis ist IMMER nur ein STRING für Text-Kontexte — nie HTML (XSS-neutral; wer ihn rendert,
// rendert Text).
// WP-IC-PAKET-1b (GELB-1): exportiert, damit der Paritäts-Test die GENERIERTE Matrix (alle benannten
// Entities + numerische Stichproben) gegen den Client-Spiegel fahren kann — keine endliche Fixture-Liste.
export const NAMED_HTML_ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  auml: "ä",
  ouml: "ö",
  uuml: "ü",
  Auml: "Ä",
  Ouml: "Ö",
  Uuml: "Ü",
  szlig: "ß",
  middot: "·",
  ndash: "–",
  mdash: "—",
  hellip: "…",
  sect: "§",
  para: "¶",
  deg: "°",
  plusmn: "±",
  sup2: "²",
  sup3: "³",
  euro: "€",
  copy: "©",
  reg: "®",
  trade: "™",
  laquo: "«",
  raquo: "»",
  bdquo: "„",
  ldquo: "“",
  rdquo: "”",
  lsquo: "‘",
  rsquo: "’",
  eacute: "é",
  egrave: "è",
  agrave: "à",
  acirc: "â",
  ecirc: "ê",
  icirc: "î",
  ocirc: "ô",
  ucirc: "û",
  ccedil: "ç",
  ntilde: "ñ",
  aacute: "á",
  iacute: "í",
  oacute: "ó",
  uacute: "ú",
  times: "×",
  divide: "÷",
};

const HTML_ENTITY_RE = /&(#\d{1,7}|#[xX][0-9a-fA-F]{1,6}|[a-zA-Z][a-zA-Z0-9]{1,30});/g;

export function decodeHtmlEntities(text: string): string {
  return text.replace(HTML_ENTITY_RE, (match, body: string) => {
    if (body.startsWith("#")) {
      const hex = body[1] === "x" || body[1] === "X";
      const code = Number.parseInt(hex ? body.slice(2) : body.slice(1), hex ? 16 : 10);
      // WP-IC-PAKET-1b (bens GELB-1): auch DEL (U+007F) und die C1-Steuerzeichen (U+0080..U+009F)
      // bleiben fail-closed als Roh-Text stehen — wie die C0-Zeichen (außer Tab/LF/CR).
      const isControl =
        (code < 32 && code !== 9 && code !== 10 && code !== 13) ||
        code === 0x7f ||
        (code >= 0x80 && code <= 0x9f);
      if (
        !Number.isInteger(code) ||
        isControl ||
        (code >= 0xd800 && code <= 0xdfff) ||
        code > 0x10ffff
      ) {
        return match; // ungültiger Codepoint → Roh-Text behalten (fail-closed)
      }
      return String.fromCodePoint(code);
    }
    // Benannte Entities case-SENSITIV (auml ≠ Auml); Unbekanntes bleibt unverändert.
    return NAMED_HTML_ENTITIES[body] ?? match;
  });
}

// Reine Plaintext-Ableitung aus HTML (für die statement-Kurzfassung).
// WP-IC-PAKET-1 (Teil 1): Entity-Dekodierung läuft als EIN Durchlauf NACH dem Tag-Strippen (statt der
// alten, doppel-dekodier-anfälligen Ersetzungskette) — damit landen &uuml;/&#228;/&middot; aus dem
// Confluence-Storage-Format als echte Zeichen im importierten Text.
export function htmlToPlainText(html: string): string {
  const teile: string[] = [];
  let position = 0;
  while (position < html.length) {
    const start = html.indexOf("<", position);
    if (start < 0) break;
    const ende = html.indexOf(">", start + 1);
    // Wie bisher bleibt ein nicht geschlossenes Konstrukt Klartext. Einmal suchen genügt.
    if (ende < 0) break;
    teile.push(html.slice(position, start));
    const tag = html.slice(start, ende + 1);
    if (
      /^<\/(p|h2|h3|li|blockquote|div|caption|figcaption|th|td|tr|pre)>$/i.test(tag) ||
      /^<br\s*\/?>$/i.test(tag)
    )
      teile.push(" ");
    position = ende + 1;
  }
  teile.push(html.slice(position));
  return decodeHtmlEntities(teile.join("")).replace(/\s+/g, " ").trim();
}

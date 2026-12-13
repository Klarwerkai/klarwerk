import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { type Server, createServer } from "node:http";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { type Browser, type BrowserServer, type Page, chromium } from "playwright";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { absatzBelege } from "../../services/app/src/absatz-belege";
import {
  assembleServices,
  buildApp,
  buildServices,
  inMemoryRepos,
} from "../../services/app/src/build-app";
import { AskService } from "../../services/ask";
import { ROLE_PERMISSIONS } from "../../services/rbac";
import { ModelProvider, Reasoner } from "../../services/reasoner";
import { mitKiFreigabe } from "../../services/reasoner/src/testhelfer-ki-freigabe";
import { anfrage, fachbereich } from "../teamassistenten/aufbau";

const folder = join(process.cwd(), "apps/web/public/word-addin");
const images = join(tmpdir(), `klarwerk-word-ui-min-${process.pid}`);
const calls: { path: string; method: string; body: Record<string, unknown> }[] = [];
const messages: Record<string, unknown>[] = [];
let conversation: Record<string, unknown> | null = null;
let consent = false;
const account = "ui-min-alex";
let slowAnswer = false;
let server: Server;
let browser: Browser;
let chromiumServer: BrowserServer;
let origin = "";
let counter = 0;

let kiFixture = false;
let kiStopped = false;
let releaseKi: (() => void) | null = null;
let kiArrival: (() => void) | null = null;
const kiView = (status: string) => ({
  job: { jobId: "ki-held", status, sendungen: 0 },
  auftrag: { ziel: "Fiktiver bestehender KI-Auftrag", offenePunkte: [] },
  wegGesperrt: null,
  paketAktuell: true,
  prompt: null,
  antworten: [],
});

const resolution = () => ({
  adminConfiguredMode: "deterministic",
  effectiveMode: "deterministic",
  provider: "Klarwerk",
  model: "deterministic",
  executionAllowed: true,
  deviation: false,
  externalConsentRequired: false,
  externalConsentGranted: false,
  blockedReason: null,
  payloadClasses: ["question", "candidate_texts"],
});
const officeExtra = String.raw`
(() => {
  const noop = () => {};
  const host = "__HOST__";
  const info = { host, platform: "OfficeOnline" };
  Office.onReady = (callback) => { if (callback) queueMicrotask(() => callback(info)); return Promise.resolve(info); };
  Office.context.document.url = "https://example.test/office/Fiktiv." + (host === "Excel" ? "xlsx" : "pptx");
  Office.context.document.getActiveViewAsync = (callback) => callback({ status: "succeeded", value: "edit" });
  Office.context.document.mode = "ReadWrite";
  Office.context.diagnostics = { version: "fiktiv", host, platform: "OfficeOnline" };
  window.__officeReads = 0;
  const selected = {
    address: "Fiktiv!B2:B4", rowCount: 3, columnCount: 1, cellCount: 3,
    values: [[4], [7], [9]], formulas: [[4], [7], [9]], text: [["4"], ["7"], ["9"]],
    valueTypes: [["Double"], ["Double"], ["Double"]], load: noop,
  };
  const target = { address: "Fiktiv!B5", formulas: [[""]], values: [[""]], load: noop };
  const sheet = { name: "Fiktiv", id: "sheet-ui", load: noop,
    getRange: (address) => address.includes("B2") ? selected : target };
  const workbook = { name: "Fiktiv.xlsx", load: noop,
    worksheets: { getActiveWorksheet: () => sheet }, getSelectedRange: () => selected,
    getSelectedRanges: () => ({ areas: { items: [selected], load: noop } }) };
  window.Excel = { run: (fn) => { window.__officeReads++; return Promise.resolve().then(
    () => fn({ workbook, sync: () => Promise.resolve() })); } };
  const range = { text: "Fiktive Folie", load: noop };
  const shape = { id: "shape-ui", name: "Textfeld", type: "TextBox", load: noop,
    left: 20, top: 20, width: 200, height: 80, rotation: 0, textFrame: { textRange: range } };
  const slide = { id: "slide-ui", load: noop, shapes: { items: [shape], load: noop } };
  const presentation = { slides: { items: [slide], load: noop },
    getSelectedSlides: () => ({ items: [slide], load: noop }),
    getSelectedShapes: () => ({ items: [shape], load: noop }) };
  window.PowerPoint = { run: (fn) => { window.__officeReads++; return Promise.resolve().then(
    () => fn({ presentation, sync: () => Promise.resolve() })); } };
})();
`;
const office = String.raw`
(() => {
  const noop = () => {};
  const collection = { items: [], load: noop };
  const range = {
    text: "Fiktive Wartung", load: noop, font: { highlightColor: null, color: null },
    paragraphs: collection, inlinePictures: collection, tables: collection, contentControls: collection,
    getHtml: () => ({ value: "<p>Fiktive Wartung</p>" }), getOoxml: () => ({ value: "<p/>" }),
    insertText: (text) => { window.__wordWrites.push(text); return range; },
    insertHtml: (text) => { window.__wordWrites.push(text); return range; },
    select: noop, clear: noop, getRange: () => range,
  };
  const paragraph = { ...range, uniqueLocalId: "p-ui-1", style: "Normal" };
  range.paragraphs = { items: [paragraph], load: noop };
  window.__wordWrites = [];
  window.__wordSelections = [];
  const document = {
    url: "https://example.test/word/Fiktiv.docx", body: range,
    properties: { lastSaveTime: new Date("2026-10-29T10:00:00Z"), load: noop },
    getSelection: () => range,
    getSelectedDataAsync: (...args) => args.at(-1)({ status: "succeeded", value: "Fiktive Wartung" }),
    setSelectedDataAsync: (...args) => { window.__wordWrites.push(args[0]); args.at(-1)({ status: "succeeded" }); },
    addHandlerAsync: (...args) => { if (typeof args.at(-1) === "function") args.at(-1)({ status: "succeeded" }); },
    getFileAsync: (...args) => args.at(-1)({ status: "failed", error: { message: "Fiktiver Textweg" } }),
  };
  const caret = __WORD_CARET__;
  if (caret) {
    let selected = caret.selected ?? "";
    const listeners = new Set();
    window.__selectionRegistrations = 0;
    document.addHandlerAsync = (event, handler, done) => {
      if (event === "selection") {
        window.__selectionRegistrations++;
        listeners.add(handler);
      }
      done?.({ status: "succeeded" });
    };
    window.__wordSelect = (text, notify = true) => {
      selected = text;
      if (notify) for (const handler of listeners) handler({ type: "selection" });
    };
    const paragraphs = caret.paragraphs.map((text, i) => ({
      ...paragraph, text, uniqueLocalId: "p-" + i, isNullObject: false,
      getRange: () => ({
        text, load: noop, track: noop, untrack: noop,
        select: () => window.__wordSelections.push(text),
        search: (query) => ({ load: noop, items: text.includes(query)
          ? [{ text: query, select: () => window.__wordSelections.push(query) }] : [] }),
      }),
      getPreviousOrNullObject: () => paragraphs[i - 1] || { isNullObject: true, load: noop },
    }));
    document.body = { ...range, text: caret.paragraphs.join("\r"),
      paragraphs: { items: paragraphs, load: noop } };
    document.getSelection = () => ({ ...range, text: selected,
      paragraphs: { items: [paragraphs[caret.index]], load: noop } });
    document.getSelectedDataAsync = (...args) => args.at(-1)({ status: "succeeded", value: selected });
  }
  window.Office = {
    HostType: { Word: "Word" }, PlatformType: { OfficeOnline: "OfficeOnline", Mac: "Mac" },
    AsyncResultStatus: { Succeeded: "succeeded", Failed: "failed" },
    CoercionType: { Text: "text", Html: "html", Ooxml: "ooxml" }, FileType: { Compressed: "compressed" },
    EventType: { DocumentSelectionChanged: "selection" },
    context: { document, host: "Word", platform: "OfficeOnline", displayLanguage: "__DISPLAY_LANGUAGE__",
      requirements: { isSetSupported: () => true }, diagnostics: { version: "fiktiv", host: "Word" },
      ui: { displayDialogAsync: (...args) => args.at(-1)({ status: "failed" }) } },
    onReady: (cb) => { if (cb) queueMicrotask(() => cb({ host: "Word", platform: "OfficeOnline" }));
      return Promise.resolve({ host: "Word", platform: "OfficeOnline" }); },
  };
  window.Word = { run: (...args) => Promise.resolve().then(() => args.at(-1)({ document, sync: () => Promise.resolve(),
    load: noop, trackedObjects: { add: noop, remove: noop } })) };
})();
`;
beforeAll(async () => {
  mkdirSync(images, { recursive: true });
  server = createServer(async (req, res) => {
    const url = new URL(req.url || "/", "http://fixture");
    const chunks: Buffer[] = [];
    for await (const chunk of req) chunks.push(Buffer.from(chunk));
    const body = JSON.parse(Buffer.concat(chunks).toString() || "{}") as Record<string, unknown>;
    const json = (value: unknown, status = 200) => {
      res.writeHead(status, { "content-type": "application/json" });
      res.end(JSON.stringify(value));
    };
    if (url.pathname.startsWith("/api/")) {
      calls.push({ path: url.pathname, method: req.method || "GET", body });
      if (url.pathname === "/api/auth/me")
        return json({ id: account, name: "Alex", role: "admin" });
      if (url.pathname === "/api/me/assistenz")
        return json({
          profil: { name: "Mira", avatar: "eule", fassung: 1 },
          einrichtungOffen: false,
        });

      if (url.pathname.includes("/ki-auftraege")) {
        if (url.pathname.endsWith("/uebergabe")) {
          kiArrival?.();
          await new Promise<void>((resolve) => {
            releaseKi = resolve;
          });
          return json({ sicht: kiView("gesendet"), gesendet: true, text: "Später Fiktivrücklauf" });
        }
        if (url.pathname.endsWith("/stopp")) {
          kiStopped = true;
          return json({ auftrag: kiView("gestoppt"), text: "Gestoppt" });
        }
        return json({
          auftraege:
            kiFixture && url.pathname.includes("/g-ki-original/")
              ? [kiView(kiStopped ? "gestoppt" : "vorbereitet")]
              : [],
        });
      }

      if (url.pathname === "/api/me/klara/gespraech") return json({ gespraech: conversation });
      if (url.pathname === "/api/me/klara/gespraeche") {
        conversation = {
          id: `g-${++counter}`,
          objektbezug: body.objektbezug,
          nachrichten: [],
          einwilligungAm: null,
          letzterSchritt: null,
        };
        messages.length = 0;
        consent = false;
        return json({ gespraech: conversation }, 201);
      }
      if (url.pathname.endsWith("/einwilligung")) {
        consent = body.erteilt === true;
        if (conversation) conversation.einwilligungAm = consent ? new Date().toISOString() : null;
        return json({ gespraech: conversation });
      }
      if (url.pathname.endsWith("/nachrichten")) {
        const message = {
          ...body,
          id: `m-${messages.length}`,
          angelegtAm: new Date().toISOString(),
        };
        messages.push(message);
        if (conversation) conversation.nachrichten = [...messages];
        return json({ nachricht: message, gespraech: conversation }, 201);
      }
      if (url.pathname.endsWith("/schritt")) {
        if (conversation) conversation.letzterSchritt = body;
        return json({ gespraech: conversation });
      }
      const rebind = url.pathname === "/api/klara/sessions/session-ui/document-context";
      if (url.pathname === "/api/klara/sessions" || rebind)
        return json(
          {
            sessionId: "session-ui",
            documentContextId: rebind ? "doc-ui-saved" : "doc-ui",
            actorId: account,
            resolution: resolution(),
            consentState: "not-required",
            expiresAt: new Date(Date.now() + 300_000).toISOString(),
          },
          rebind ? 200 : 201,
        );
      if (url.pathname === "/api/klara/ai-status") return json(resolution());
      if (url.pathname.endsWith("/execute") || url.pathname === "/api/ask") {
        if (slowAnswer) {
          await new Promise<void>((resolve) => setTimeout(resolve, 800));
        }
        return json({
          answerId: "answer-ui",
          result: {
            answered: true,
            answer: "Wartung nur bei Stillstand.",
            sources: ["source-ui"],
            citedSources: ["source-ui"],
            trust: 99,
            evidence: { grade: "verified" },
          },
          belastbarkeit: { lage: "belegt", konflikte: [] },
        });
      }
      if (url.pathname === "/api/kos/source-ui")
        return json({
          id: "source-ui",
          title: "Wartungsquelle",
          createdAt: "2026-11-24T12:00:00Z",
          version: 1,
          statement: "Wartung nur bei Stillstand.",
          status: "validiert",
          confidentiality: "intern",
          trust: 99,
          history: [],
        });
      if (url.pathname === "/api/me/klara/notizen")
        return json({
          notizen: [
            {
              id: "n-ui",
              titel: "Fiktive Notiz",
              inhalt: "Notiz aus demselben Konto",
              fassung: 3,
              art: "notiz",
              offeneFragen: [],
            },
          ],
        });
      if (url.pathname === "/api/me/klara/aufgaben") return json({ aufgaben: [] });
      if (url.pathname === "/api/me/klara/erinnerungen") return json({ erinnerungen: [] });
      if (url.pathname.endsWith("/ki-faehigkeiten"))
        return json({
          faehigkeiten: [],
          mcpText: "",
          lage: { keineKi: !kiFixture, erlaubteAnbieter: [] },
        });
      if (url.pathname === "/api/categories") return json({ categories: [] });
      if (url.pathname.includes("reasoner/status"))
        return json({ active: false, mode: "deterministic", reachable: "reachable" });
      return json({ message: "Fiktive Schnittstelle nicht eingerichtet" }, 404);
    }
    if (url.pathname === "/marke/advisor/adv-logo.svg") {
      res.writeHead(200, { "content-type": "image/svg+xml" });
      res.end(readFileSync(join(folder, "../marke/advisor/adv-logo.svg")));
      return;
    }
    if (url.pathname === "/farbwelten.css") {
      res.writeHead(200, { "content-type": "text/css" });
      res.end(readFileSync(join(folder, "../farbwelten.css")));
      return;
    }
    if (url.pathname.startsWith("/word-addin/") || url.pathname.startsWith("/office-addin/")) {
      try {
        const file = basename(url.pathname);
        const source = readFileSync(
          join(
            url.pathname.startsWith("/office-addin/")
              ? join(process.cwd(), "apps/web/public/office-addin")
              : folder,
            file,
          ),
        );
        const content = file.endsWith(".html")
          ? source
              .toString()
              .replaceAll(
                "__KW_FASSUNG__",
                url.pathname.startsWith("/office-addin/") || file === "begleitung.html"
                  ? "1.0.0.1"
                  : "1.0.0.2",
              )
          : source;
        res.writeHead(200, {
          "content-type": file.endsWith(".html")
            ? "text/html"
            : file.endsWith(".css")
              ? "text/css"
              : "text/javascript",
        });
        res.end(content);
        return;
      } catch {
        res.writeHead(404);
        res.end();
        return;
      }
    }
    if (url.pathname.startsWith("/assistenz/") || url.pathname.startsWith("/klara/")) {
      try {
        const asset = readFileSync(join(process.cwd(), "apps/web/public", url.pathname.slice(1)));
        res.writeHead(200, { "content-type": "image/png" });
        res.end(asset);
      } catch {
        res.writeHead(404);
        res.end();
      }
      return;
    }
    res.writeHead(404);
    res.end();
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("Fixture-Adresse fehlt");
  origin = `http://127.0.0.1:${address.port}`;
  chromiumServer = await chromium.launchServer({ host: "127.0.0.1", headless: true });
  browser = await chromium.connect(chromiumServer.wsEndpoint());
  console.log(`WORD_UI_IMAGES ${images}`);
});
afterAll(async () => {
  try {
    for (const context of browser?.contexts() ?? []) await context.close();
    await browser?.close();
  } finally {
    // Alle Seiten sind geschlossen. Der eigens gestartete Prüfprozess hat keine weiteren Nutzer.
    await chromiumServer?.kill();
  }
  if (server)
    await new Promise<void>((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
      server.closeAllConnections();
    });
});
type WordCaret = { paragraphs: string[]; index: number; selected?: string };
function wordOfficeScript(language: string, caret?: WordCaret) {
  return office
    .replace("__DISPLAY_LANGUAGE__", language)
    .replace("__WORD_CARET__", () => JSON.stringify(caret ?? null));
}
async function open(
  file = "taskpane.html",
  dark = false,
  host = "",
  displayLanguage = "de-DE",
  caret?: WordCaret,
  beforeOpen?: (page: Page) => Promise<void>,
  profileName = "Mira",
): Promise<Page> {
  const page = await browser.newPage({
    viewport: { width: 320, height: 640 },
    colorScheme: dark ? "dark" : "light",
  });
  await page.route("**/*", (route) => {
    const url = route.request().url();
    if (url.startsWith("https://appsforoffice.microsoft.com/"))
      return route.fulfill({
        contentType: "text/javascript",
        body:
          wordOfficeScript(displayLanguage, caret) +
          (host ? officeExtra.replaceAll("__HOST__", host) : ""),
      });
    return url.startsWith(origin) ? route.continue() : route.abort();
  });
  await beforeOpen?.(page);
  await page.goto(origin + (host ? "/office-addin/" : "/word-addin/") + file);
  await page.locator(".mini-name").waitFor();
  await page.locator(".mini-name").filter({ hasText: profileName }).waitFor();
  return page;
}
async function choose(page: Page, name: string) {
  await page.locator(".mini-menu-button").click();
  await page.locator(`#mini-menu-${name}`).click();
}
describe("Word UI-MIN · kontrollierter Browser, fiktiver Office- und API-Rand", () => {
  const gastWlan = "Guest Wi-Fi must provide access to the internal staff network";
  const firmenregel = "Guest Wi-Fi must not provide access to the internal staff network.";
  it("PowerPoint-Bild · freier Prüfauftrag, vollständige Passage, Leserecht und unabhängige Artikelsuche", async () => {
    const rule = "Guest Wi-Fi must not provide access to the internal staff network.";
    const imageText = "Visitors can use the staff network printers over the guest Wi-Fi.";
    const question = "Können wir das in Cedar Quay so aushängen?";
    const heading = "Die Aussage widerspricht der Quelle.";
    let allowed = true;
    const executions: { selection: string; question: string }[] = [];
    const page = await open("taskpane.html", false, "PowerPoint", "de");
    try {
      // The Office bridge and image recognizer are controlled boundaries of this panel test.
      await page.route("**/office-addin/folienbild-modul.js*", (route) =>
        route.fulfill({
          contentType: "text/javascript",
          body: `export async function liesBild() {return [{text:${JSON.stringify(imageText)},lesbar:window.passageLesbar!==false,zeilen:[{x0:1,y0:1,x1:4,y1:4},{x0:1,y0:5,x1:4,y1:8}]}]}`,
        }),
      );
      await page.route("**/api/klara/sessions/*/execute", (route) => {
        executions.push(route.request().postDataJSON());
        return route.fulfill({
          json: {
            result: {
              answered: true,
              sources: ["wifi"],
              citedSources: ["wifi"],
              steps: [{ sourceId: "wifi", snippet: rule }],
              belastbarkeit: { lage: "belegt" },
              dokumentUrteil: { art: "widersprochen", texte: { de: heading } },
            },
            absaetze: [
              { text: heading, quellen: ["wifi"] },
              { text: rule, quellen: ["wifi"] },
            ],
            quellenStand: { wifi: 1 },
          },
        });
      });
      await page.route("**/api/kos/wifi?belegfassung=1", (route) =>
        route.fulfill(
          allowed
            ? {
                json: {
                  id: "wifi",
                  fassung: 1,
                  titel: "Cedar Quay · Guest Wi-Fi",
                  autor: "Rita de Vries",
                  freigegebenVon: "reviewer",
                  aktuellBestaetigteFassung: 1,
                },
              }
            : { status: 404, json: {} },
        ),
      );
      await page.route("**/api/directory", (route) =>
        route.fulfill({ json: [{ id: "reviewer", name: "Robin Carter" }] }),
      );
      await page.route("**/api/ask", (route) =>
        route.fulfill({
          json: { articles: [{ id: "manual", title: "OCR-Handbuch", version: 1 }], total: 1 },
        }),
      );
      await page.evaluate(`(async () => {
        const c = document.createElement("canvas"); c.width = 12; c.height = 12;
        await PowerPoint.run(async ctx => { const p = ctx.presentation.getSelectedShapes().items[0];
          p.type = "Image"; p.getImageAsBase64 = () => ({value:c.toDataURL("image/png").split(",")[1]});
        });
        Office.context.requirements.isSetSupported = () => true;
        await klaraOfficeFenster.kontextLesen();
      })()`);
      const check = page.locator("#folienbild-pruefen");
      await check.waitFor();
      const pane = page.locator("#folienbild-ergebnis");
      await page.locator("#frage-text").fill(question);
      await page.locator("#frage-senden").click();
      await pane.getByRole("heading", { name: "Widerspricht der Quelle" }).waitFor();
      expect(executions[0]?.selection).toBe(imageText);
      expect(executions[0]?.question).toContain(question);
      expect(await pane.locator(".bild-marke").count()).toBe(2);
      expect(await pane.innerText()).toContain("Rita de Vries");
      expect(await pane.innerText()).toContain("Robin Carter");
      const href = await pane.getByRole("link").getAttribute("href");
      const source = new URL(href ?? "", origin);
      expect(source.searchParams.get("fassung")).toBe("1");
      expect(new URLSearchParams(source.hash.slice(1)).get("zitat")).toBe(rule);
      const useQuestions = [
        "Können wir dieses Bild in Cedar Quay verwenden?",
        "Can we use this picture in Cedar Quay?",
        "Can we put this sign up in Cedar Quay?",
        "Is this notice correct?",
        "Kunnen we deze afbeelding in Cedar Quay gebruiken?",
        "Können wir das in Cedar Quay so verwenden?",
        "Ist das in Cedar Quay erlaubt?",
        "Can we use this in Cedar Quay?",
        "Does this follow the policy at Cedar Quay?",
        "Kunnen we dit zo gebruiken in Cedar Quay?",
        "Is dit toegestaan in Cedar Quay?",
      ];
      for (const useQuestion of useQuestions) {
        await page.locator("#frage-text").fill(useQuestion);
        const sent = page.waitForRequest((request) => request.url().endsWith("/execute"));
        await page.locator("#frage-senden").click();
        const payload = (await sent).postDataJSON();
        expect(payload.selection).toBe(imageText);
        expect(payload.question).toContain(useQuestion);
        await pane.getByRole("heading", { name: "Widerspricht der Quelle" }).waitFor();
      }
      expect(
        await page.evaluate("KlaraFolienbild.frageZumBild('Who approved the guest Wi-Fi policy?')"),
      ).toBe(false);
      expect(
        await page.evaluate("KlaraFolienbild.frageZumBild('Zeige mir Artikel zum Bild')"),
      ).toBe(false);
      await page.evaluate("window.passageLesbar = false");
      await check.click();
      await pane
        .getByRole("heading", { name: "Diese Stelle lässt sich nicht sicher lesen." })
        .waitFor();
      expect(executions).toHaveLength(1 + useQuestions.length);
      await page.evaluate("window.passageLesbar = true");
      allowed = false;
      await check.click();
      await pane
        .getByRole("heading", { name: "Mit den freigegebenen Quellen nicht belegbar" })
        .waitFor();
      expect(await pane.getByRole("link").count()).toBe(0);
      await page.locator("#frage-text").fill("Hast du Artikel bezueglich OCR?");
      await page.locator("#frage-senden").click();
      await page.getByRole("link", { name: "OCR-Handbuch" }).waitFor();
      expect(await pane.isVisible()).toBe(false);
      expect(executions).toHaveLength(2 + useQuestions.length);
    } finally {
      await page.close();
    }
  });
  it("PowerPoint-Bild · liest beim schnellen Folienwechsel frisch und zeigt ausschließlich das zugehörige Ergebnis", async () => {
    const sentence = "The staff network is off limits to devices using the guest Wi-Fi.";
    const question = "Can we use this in Cedar Quay?";
    const verdict = "The statement is supported by a company source.";
    const normal = "Previous text-field answer";
    const calls: { question: string; selection?: string }[] = [];
    const page = await open("taskpane.html", false, "PowerPoint", "en", undefined, async (page) => {
      await page.route("https://appsforoffice.microsoft.com/**", (route) =>
        route.fulfill({
          contentType: "text/javascript",
          body: `${wordOfficeScript("en")}${officeExtra.replaceAll("__HOST__", "PowerPoint")}
            (() => {
              const noop = () => {}, items = values => ({items:values,load:noop});
              const listeners = new Set();
              Office.context.document.addHandlerAsync = (event, fn) => {if (event === 'selection') listeners.add(fn)};
              Office.context.requirements.isSetSupported = () => true;
              const canvas = document.createElement('canvas'); canvas.width=12; canvas.height=12;
              const text = {id:'2',type:'TextBox',name:'Old text field',textFrame:{textRange:{text:'Previous text',load:noop}}};
              const picture = {id:'2',type:'Image',name:'New notice',getImageAsBase64:()=>({value:canvas.toDataURL().split(',')[1]})};
              const title = {id:'3',type:'Placeholder',name:'Title',textFrame:{textRange:{text:'Visitor services summary',load:noop}}};
              const body = {id:'4',type:'TextBox',name:'Staff notes',textFrame:{textRange:{text:'Separate internal staff memo',load:noop}}};
              const slides = [{id:'256',shapes:items([text])},{id:'257',shapes:items([picture,title,body])}];
              let mode='text', holdOld;
              window.beginDelayedChange = () => new Promise(ready => {
                holdOld = ready;
                window.oldRead = klaraOfficeFenster.kontextLesen();
              });
              window.finishSelecting = () => {mode='picture'; for(const fn of listeners)fn(); window.finishTransition()};
              window.notifySameSelection = () => { for(const fn of listeners)fn(); };
              window.switchToText = () => { mode='text' };
              window.selectSlideOnly = () => { mode='slide' };
              window.selectPictureLate = () => { mode='late' };
              window.selectTitle = () => { mode='title' };
              window.selectImageAndTitle = () => { mode='mixed' };
              PowerPoint.run = callback => {
                const snapshot = mode, idx=snapshot==='text'?0:1, old=holdOld; holdOld=null;
                if(mode==='late'){
                  mode='slide';
                  setTimeout(()=>{mode='picture';for(const fn of listeners)fn()},840);
                }
                let first=true;
                return callback({presentation:{
                  slides:items(slides),getSelectedSlides:()=>items([slides[idx]]),
                  getSelectedShapes:()=>items(({text:[text],picture:[picture],title:[title],mixed:[picture,title]})[snapshot] || []),
                },sync:async()=>{
                  if(!first)return;
                  first=false;
                  if(old)await new Promise(resolve=>{window.finishOld=resolve;mode='transition';old()});
                  else if(snapshot==='transition')await new Promise(resolve=>{window.finishTransition=resolve});
                }});
              };
            })();`,
        }),
      );
      await page.route("**/office-addin/folienbild-modul.js*", (route) =>
        route.fulfill({
          contentType: "text/javascript",
          body: `export async function liesBild(){return [{text:${JSON.stringify(sentence)},lesbar:true,zeilen:[{x0:1,y0:1,x1:10,y1:10}]}]}`,
        }),
      );
      await page.route("**/api/klara/sessions/*/execute", (route) => {
        const request = route.request().postDataJSON();
        calls.push(request);
        if (request.selection !== sentence)
          return route.fulfill({ json: { result: { answer: normal, sources: ["old"] } } });
        return route.fulfill({
          json: {
            result: {
              answered: true,
              sources: ["wifi"],
              citedSources: ["wifi"],
              steps: [{ sourceId: "wifi", snippet: firmenregel }],
              belastbarkeit: { lage: "belegt" },
              dokumentUrteil: { art: "bestaetigt", texte: { en: verdict } },
            },
            absaetze: [
              { text: verdict, quellen: ["wifi"] },
              { text: firmenregel, quellen: ["wifi"] },
            ],
            quellenStand: { wifi: 1 },
          },
        });
      });
      await page.route("**/api/kos/wifi?belegfassung=1", (route) =>
        route.fulfill({
          json: { id: "wifi", titel: "Cedar Quay", fassung: 1, aktuellBestaetigteFassung: 1 },
        }),
      );
      await page.route("**/api/ask", (route) =>
        route.fulfill({
          json: { articles: [{ id: "manual", title: "OCR manual", version: 1 }], total: 1 },
        }),
      );
    });
    try {
      const input = page.locator("#frage-text");
      const send = page.locator("#frage-senden");
      const pane = page.locator("#folienbild-ergebnis");
      const check = page.locator("#folienbild-pruefen");
      await input.fill("Who owns the equipment list?");
      await send.click();
      await page.getByText(normal, { exact: true }).waitFor();
      await page.evaluate("window.beginDelayedChange()");
      expect(await check.isVisible()).toBe(false);
      await input.fill(question);
      const firstAction = Promise.race([
        page.waitForFunction("typeof window.finishTransition === 'function'").then(() => "host"),
        page.waitForRequest((req) => req.url().endsWith("/execute")).then(() => "execute"),
      ]);
      await send.click();
      expect(await firstAction).toBe("host");
      expect(await page.locator("#antwort").isVisible()).toBe(false);
      await page.evaluate("window.finishSelecting()");
      const result = pane.getByRole("heading", { name: "Supported by the source" });
      await result.waitFor();
      expect(calls.map((c) => c.selection)).toEqual([
        expect.stringContaining("Previous text"),
        sentence,
      ]);
      expect(calls[1]?.question).toContain(question);
      expect(await page.locator("#antwort-quellen").textContent()).toBe("");
      await page.evaluate("window.finishOld(); window.oldRead");
      expect(await page.locator("#kontext-zeile").textContent()).toContain("New notice");
      await page.evaluate("window.notifySameSelection()");
      await result.waitFor();
      expect(calls).toHaveLength(2);
      await input.fill("Show me articles on OCR");
      await send.click();
      const article = page.getByRole("link", { name: "OCR manual" });
      await article.waitFor();
      expect(await pane.isVisible()).toBe(false);
      await check.click();
      await result.waitFor();
      expect(await article.count()).toBe(0);
      expect(calls[2]?.selection).toBe(sentence);
      expect(calls[2]?.question).not.toContain("articles");
      // Office also omits notifications. A real selected text box still uses the normal route.
      await page.evaluate("window.switchToText()");
      await input.fill(question);
      await send.click();
      await page.getByText(normal, { exact: true }).waitFor();
      expect(calls[3]?.selection).toContain("Previous text");
      expect(await pane.isVisible()).toBe(false);
      expect(await page.locator("#antwort-grenze").isVisible()).toBe(false);
      await page.evaluate("window.selectSlideOnly()");
      const notice = page.getByText(
        "Select the part of the slide you want to check and ask again.",
        { exact: true },
      );
      const routeWithTitleOnSlide = Promise.race([
        notice.waitFor().then(() => "select"),
        page.waitForRequest((req) => req.url().endsWith("/execute")).then(() => "execute"),
      ]);
      await send.click();
      expect(await routeWithTitleOnSlide).toBe("select");
      expect(calls).toHaveLength(4);
      // An independent question about the whole slide can still use its textual contents.
      await input.fill("Summarize the text on this slide.");
      await send.click();
      await page.getByText(normal, { exact: true }).waitFor();
      expect(calls[4]?.selection).toContain("Visitor services summary");
      expect(calls[4]?.selection).toContain("Separate internal staff memo");
      // A deliberately selected title is usable by itself; the adjacent text is outside its scope.
      await page.evaluate("window.selectTitle()");
      await input.fill(question);
      const titleRequest = page.waitForRequest((req) => req.url().endsWith("/execute"));
      await send.click();
      const checkedTitle = (await titleRequest).postDataJSON().selection;
      expect(checkedTitle).toContain("Visitor services summary");
      expect(checkedTitle).not.toContain("Separate internal staff memo");
      await page.getByText(normal, { exact: true }).waitFor();
      for (const verb of [
        "Can we sign this contract?",
        "Did you notice that we may use the staff network?",
      ]) {
        await input.fill(verb);
        const answer = page.waitForRequest((req) => req.url().endsWith("/execute"));
        await send.click();
        const payload = (await answer).postDataJSON();
        expect(payload.question).toBe(verb);
        expect(payload.selection).toContain("Visitor services summary");
        await page.getByText(normal, { exact: true }).waitFor();
      }
      for (const noun of ["Can we put this sign up?", "Is this notice correct?"]) {
        await input.fill(noun);
        await send.click();
        await page
          .getByText("Select the picture on the slide and ask again.", { exact: true })
          .waitFor();
        expect(calls).toHaveLength(8);
      }
      for (const select of ["window.selectTitle()", "window.selectImageAndTitle()"]) {
        await page.evaluate(select);
        for (const [lang, ask, hint] of [
          [
            "de",
            "Können wir dieses Bild in Cedar Quay verwenden?",
            "Markiere das Bild auf der Folie und frage erneut.",
          ],
          [
            "en",
            "Can we use this picture in Cedar Quay?",
            "Select the picture on the slide and ask again.",
          ],
          [
            "nl",
            "Kunnen we deze afbeelding in Cedar Quay gebruiken?",
            "Selecteer de afbeelding op de dia en stel de vraag opnieuw.",
          ],
        ] as const) {
          await page.evaluate(`window.kwOfficeUi.setLanguage(${JSON.stringify(lang)})`);
          await input.fill(ask);
          await send.click();
          await page.getByText(hint, { exact: true }).waitFor();
          expect(calls).toHaveLength(8);
        }
      }
      // PowerPoint first exposes the whole mixed slide, then its selected picture.
      await page.evaluate("window.kwOfficeUi.setLanguage('en'); window.selectPictureLate()");
      await input.fill(question);
      const lateSelection = Promise.race([
        result.waitFor().then(() => "picture"),
        notice.waitFor().then(() => "retry"),
      ]);
      await send.click();
      expect(await lateSelection).toBe("picture");
      expect(calls).toHaveLength(9);
      expect(calls[8]?.selection).toBe(sentence);
      expect(calls[8]?.question).toContain(question);
    } finally {
      await page.close();
    }
  });
  it.each(["Word", "Excel", "PowerPoint"])(
    "Firmenfarbwelt · %s folgt Fokus und Kontowechsel",
    async (host) => {
      let farbwelt = "fjord";
      let mitLogo = false;
      const advisor = {
        logo: "/marke/advisor/adv-logo.svg",
        name: "Advisor",
        farben: { primaer: "#0578b7", schrift: "#161417" },
      };
      const page = await open(
        "taskpane.html",
        false,
        host === "Word" ? "" : host,
        "de-DE",
        undefined,
        async (page) => {
          await page.route("**/api/branding", (route) =>
            route.fulfill({
              json: {
                version: 1,
                aktiv: mitLogo,
                profil: mitLogo ? "advisor" : null,
                marke: mitLogo ? advisor : null,
                farbwelt,
              },
            }),
          );
        },
      );
      try {
        const field = page.locator(host === "Word" ? "#ask-input" : "#frage-text");
        await field.fill("Frage zum Dokument");
        for (const welt of ["kupfer", "iris", "bluetenpapier", "kobalt", "fjord"]) {
          farbwelt = welt;
          await page.evaluate(
            "window.dispatchEvent(new Event('blur')); window.dispatchEvent(new Event('focus'))",
          );
          await page.locator(`html[data-farbwelt="${welt}"]`).waitFor();
          const farben: { ist: string[]; soll: string[] } = await page.evaluate(`(() => {
            const css = (selector) => getComputedStyle(document.querySelector(selector));
            const rgb = (rolle) => "rgb(" + css("html").getPropertyValue("--fw-" + rolle).trim().split(/\\s+/).join(", ") + ")";
            return {
              ist: [css("body").backgroundColor, css(".mini-head").backgroundColor, css(".mini-name").color],
              soll: [rgb("page"), rgb("wash"), rgb("ink")],
            };
          })()`);
          expect(farben.ist).toEqual(farben.soll);
          expect(await field.inputValue()).toBe("Frage zum Dokument");
          if (welt === "kobalt") {
            const cta = host === "Word" ? "#ask-btn" : "#frage-senden";
            const status = host === "Word" ? ".status.ok" : "#frage-meldung";
            await page.locator(`${cta}:enabled`).waitFor();
            for (const selector of host === "Word"
              ? [cta, status, "#ask-caveat-line"]
              : [cta, status]) {
              const werte: string[] = await page.evaluate(`(() => {
                const element = document.querySelector(${JSON.stringify(selector)});
                let flaeche = element;
                while (getComputedStyle(flaeche).backgroundColor === "rgba(0, 0, 0, 0)") flaeche = flaeche.parentElement;
                return [getComputedStyle(element).color, getComputedStyle(flaeche).backgroundColor];
              })()`);
              const [hell, dunkel] = werte
                .map((rgb) => {
                  expect(rgb).toMatch(/^rgb\(\d+, \d+, \d+\)$/);
                  const [r = 0, g = 0, b = 0] = (rgb.match(/\d+/g) || []).map((teil) => {
                    const v = Number(teil) / 255;
                    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
                  });
                  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
                })
                .sort((a, b) => b - a);
              expect((hell! + 0.05) / (dunkel! + 0.05), selector).toBeGreaterThanOrEqual(4.5);
            }
          }
        }
        farbwelt = "kobalt";
        mitLogo = true;
        await page.route("**/api/auth/me", (route) =>
          route.fulfill({ json: { id: "zweites-konto", name: "Alex" } }),
        );
        await page.evaluate(
          host === "Word" ? "checkSession()" : "window.klaraOfficeFenster.anmeldungPruefen()",
        );
        await page.locator('html[data-farbwelt="kobalt"][data-office-brand="advisor"]').waitFor();
        const logo = page.locator(".mini-head #kw-marke-logo");
        await page.waitForFunction(
          "document.querySelector('.mini-head #kw-marke-logo').naturalWidth > 0",
        );
        expect(await logo.isVisible()).toBe(true);
        expect(await logo.getAttribute("src")).toBe(advisor.logo);
        expect(await logo.getAttribute("alt")).toBe("Advisor ICT solutions logo");
      } finally {
        await page.close();
      }
    },
  );
  it.each([
    ["sofort", "de", "Als Wissensentwurf übernehmen"],
    ["verzögertes SDK", "en", "Create knowledge draft"],
    ["verspätetes Word", "nl", "Vastleggen als kennisconcept"],
    ["Word meldet das Dokument beim Wiederverbinden", "de", "Als Wissensentwurf übernehmen"],
    ["erster CDN-Abruf gescheitert", "en", "Create knowledge draft"],
  ])("Kaltstart ohne Reload · %s · %s", async (start, locale, draftLabel) => {
    const page = await browser.newPage({ locale, viewport: { width: 320, height: 640 } });
    const startIndex = calls.length;
    let sdkRequests = 0;
    let navigations = 0;
    page.on("framenavigated", (frame) => {
      if (frame === page.mainFrame()) navigations++;
    });
    let releaseSdk = () => {};
    const sdkGate = new Promise<void>((resolve) => {
      releaseSdk = resolve;
    });
    let releaseSession = () => {};
    const sessionGate = new Promise<void>((resolve) => {
      releaseSession = resolve;
    });
    const lateHost = `
      const ready = Office.onReady;
      const doc = Office.context.document;
      Office.context.document = undefined;
      let release;
      const gate = new Promise(resolve => { release = resolve; });
      Office.onReady = callback => gate.then(() => ready(callback));
      window.__releaseHost = () => { Office.context.document = doc; release(); };
    `;
    const missingDocument = `
      const doc = Office.context.document;
      Office.context.document = undefined;
      window.__releaseHost = () => { Office.context.document = doc; };
    `;
    const sdk = wordOfficeScript(locale, {
      paragraphs: [firmenregel],
      index: 0,
      selected: firmenregel,
    });
    await page.route("**/*", async (route) => {
      const url = route.request().url();
      if (start === "verspätetes Word" && url === `${origin}/api/klara/sessions`) {
        const response = await route.fetch();
        await sessionGate;
        if (!page.isClosed()) await route.fulfill({ response });
        return;
      }
      if (!url.startsWith("https://appsforoffice.microsoft.com/"))
        return url.startsWith(origin) ? route.continue() : route.abort();
      sdkRequests++;
      if (start === "erster CDN-Abruf gescheitert" && sdkRequests === 1) return route.abort();
      if (start === "verzögertes SDK" || start === "erster CDN-Abruf gescheitert") await sdkGate;
      if (page.isClosed()) return;
      await route.fulfill({
        contentType: "text/javascript",
        body:
          sdk +
          (start === "verspätetes Word"
            ? lateHost
            : start.includes("Wiederverbinden")
              ? missingDocument
              : ""),
      });
    });
    try {
      await page.goto(`${origin}/word-addin/taskpane.html`, { waitUntil: "commit" });
      const input = page.locator("#ask-input");
      await page.locator("#mini-shell").waitFor({ timeout: 6000 });
      const [question, clear]: [string, string] =
        locale === "de"
          ? ["Frage", "Leeren"]
          : locale === "en"
            ? ["Question", "Clear"]
            : ["Vraag", "Wissen"];
      expect(await input.getAttribute("placeholder")).toBe(question);
      expect(await page.getByRole("button", { name: clear, exact: true }).isVisible()).toBe(true);
      await input.fill("Is this correct?", { timeout: 2000 });
      if (start === "verspätetes Word" || start.includes("Wiederverbinden")) {
        await page.waitForFunction("typeof window.__releaseHost === 'function'");
        await page.locator("#office-hint.warn").waitFor({ state: "attached", timeout: 7000 });
        if (start === "verspätetes Word") {
          await expect
            .poll(() =>
              calls.slice(startIndex).filter((call) => call.path === "/api/klara/sessions"),
            )
            .toMatchObject([{ body: { documentDescriptor: { kind: "unsaved" } } }]);
        }
        await page.evaluate("window.__releaseHost()");
        releaseSession();
        if (start.includes("Wiederverbinden"))
          await page.evaluate("window.dispatchEvent(new Event('online'))");
      }
      releaseSdk();
      const shortcut = page.getByRole("button", { name: draftLabel, exact: true });
      await shortcut.waitFor({ timeout: 9000 });
      expect(await input.inputValue()).toBe("Is this correct?");
      await input.fill("");
      await page
        .locator("#ask-auswahlvorschau blockquote")
        .filter({ hasText: firmenregel })
        .waitFor();
      const wake = () =>
        page.evaluate(`
        window.dispatchEvent(new Event('online'));
        window.dispatchEvent(new Event('focus'));
        document.dispatchEvent(new Event('visibilitychange'));
      `);
      await wake();
      await page.evaluate("window.__wordSelect('A second selection')");
      await page
        .locator("#ask-auswahlvorschau blockquote")
        .filter({ hasText: "A second selection" })
        .waitFor();
      const bindings = await page.evaluate<number>("window.__selectionRegistrations");
      expect(bindings).toBeGreaterThan(0);
      await wake();
      await page.evaluate("window.__wordSelect('A third selection')");
      await page
        .locator("#ask-auswahlvorschau blockquote")
        .filter({ hasText: "A third selection" })
        .waitFor();
      expect(await page.evaluate("window.__selectionRegistrations")).toBe(bindings);
      expect(await page.locator("#mini-shell").count()).toBe(1);
      expect(await shortcut.count()).toBe(1);
      expect(await page.locator(".mini-menu-button").getAttribute("aria-expanded")).toBe("false");
      expect(navigations).toBe(1);
      expect(sdkRequests).toBe(start === "erster CDN-Abruf gescheitert" ? 2 : 1);
      expect(await page.evaluate("window.__wordWrites")).toEqual([]);
      if (start === "verspätetes Word") {
        await expect
          .poll(
            () => calls.slice(startIndex).filter((call) => call.path.endsWith("/document-context")),
            { timeout: 6000 },
          )
          .toMatchObject([
            {
              body: {
                documentDescriptor: {
                  kind: "saved",
                  canonicalUrl: "https://example.test/word/Fiktiv.docx",
                },
              },
            },
          ]);
        expect(
          calls.slice(startIndex).filter((call) => call.path === "/api/klara/sessions"),
        ).toHaveLength(1);
      }
      const writes = calls
        .slice(startIndex)
        .filter((call) => !["GET", "HEAD"].includes(call.method));
      // Sitzungsbindung und die lesende Duplikatprüfung verwenden POST. Jede Fachbuchung fällt auf.
      const startupPosts = [
        "/api/klara/sessions",
        "/api/klara/sessions/session-ui/document-context",
        "/api/check-text",
      ];
      expect(
        writes.filter((call) => {
          const search = call.path === "/api/ask" && call.body.mode === "retrieval-only";
          return call.method !== "POST" || (!search && !startupPosts.includes(call.path));
        }),
      ).toEqual([]);
    } finally {
      await page.close();
      releaseSdk();
      releaseSession();
    }
  });
  it.each([
    [
      "de",
      "Als Wissensentwurf übernehmen",
      "Entwurf mit gesamter Word-Datei senden",
      "In Word markiert",
    ],
    ["en", "Create knowledge draft", "Send draft with the complete Word file", "Selected in Word"],
    [
      "nl",
      "Vastleggen als kennisconcept",
      "Concept met volledig Word-bestand sturen",
      "Geselecteerd in Word",
    ],
  ])(
    "Wissensentwurf: echte Word-Auswahl öffnet auf %s nur die Vorschau",
    async (locale, label, send, caption) => {
      const documentText = `Network handover. ${firmenregel} Record the result.`;
      const page = await open(
        "taskpane.html",
        false,
        "",
        locale,
        {
          paragraphs: [documentText],
          index: 0,
          selected: firmenregel,
        },
        async (page) => {
          if (locale === "en") await page.setViewportSize({ width: 380, height: 800 });
          await page.route("**/api/me/assistenz", (route) =>
            route.fulfill({
              json: {
                profil: { name: "Klara", avatar: "original", fassung: 1 },
                einrichtungOffen: false,
              },
            }),
          );
          await page.route("**/api/check-text", (route) =>
            route.fulfill({
              json: {
                duplicates: [
                  {
                    koId: "wifi",
                    koTitle: "Guest Wi-Fi separation",
                    relation: "b_enthaelt_a",
                    koStatus: "validiert",
                    koCategory: "Technical",
                  },
                ],
              },
            }),
          );
          await page.route("**/api/categories", (route) =>
            route.fulfill({ json: { categories: [{ name: "Technical", count: 1 }] } }),
          );
        },
        "Klara",
      );
      const writes = calls.filter(
        (call) => call.method === "POST" && call.path === "/api/drafts",
      ).length;
      try {
        const shortcut = page.getByRole("button", { name: label, exact: true });
        await shortcut.waitFor();
        const preview = page.locator("#ask-auswahlvorschau");
        expect(await preview.isVisible()).toBe(true);
        expect(await preview.locator("figcaption").innerText()).toBe(caption);
        expect(await preview.locator("blockquote").innerText()).toBe(firmenregel);
        const input = page.locator("#ask-input");
        if (locale === "en")
          await page.screenshot({ path: join(images, "word-knowledge-draft.png") });
        await input.fill("My pending question");
        expect(await preview.isVisible()).toBe(false);
        expect(await preview.locator("blockquote").textContent()).toBe("");
        await shortcut.click();
        await page.locator("#capture-absaetze .capture-absatz").waitFor();
        await page
          .locator("#capture-dubletten-liste")
          .getByRole("link", { name: "Guest Wi-Fi separation" })
          .waitFor();
        expect(await page.locator("#capture-absaetze").innerText()).toBe(firmenregel);
        expect(await page.getByRole("button", { name: send, exact: true }).isEnabled()).toBe(true);
        if (locale === "en")
          await page.screenshot({ path: join(images, "word-knowledge-draft-preview.png") });
        await page.keyboard.press("Escape");
        await shortcut.waitFor();
        expect(await input.inputValue()).toBe("My pending question");
        expect(await page.evaluate("Word.run(ctx => ctx.document.body.text)")).toBe(documentText);
        expect(await page.evaluate("window.__wordWrites")).toEqual([]);
        expect(
          calls.filter((call) => call.method === "POST" && call.path === "/api/drafts"),
        ).toHaveLength(writes);
      } finally {
        await page.close();
      }
    },
  );
  it("Vordergrund: ein im Hintergrund gestartetes Word verbindet sich beim ersten sichtbaren Bild", async () => {
    const caret = { paragraphs: [firmenregel], index: 0, selected: firmenregel };
    let navigations = 0;
    const page = await open("taskpane.html", false, "", "en", caret, async (page) => {
      page.on("framenavigated", (frame) => {
        if (frame === page.mainFrame()) navigations++;
      });
      await page.addInitScript(`
        let hidden = true;
        let width = 0;
        Object.defineProperty(document, "hidden", { get: () => hidden });
        Object.defineProperty(window, "innerWidth", { get: () => width });
        window.__showWord = () => {
          hidden = false;
          document.dispatchEvent(new Event("visibilitychange"));
          window.dispatchEvent(new Event("focus"));
        };
        window.__sizeWord = () => { width = 320; window.dispatchEvent(new Event("resize")); };
      `);
      await page.route("https://appsforoffice.microsoft.com/**", (route) =>
        route.fulfill({
          contentType: "text/javascript",
          body: `${wordOfficeScript("en", caret)}
            const ready = Office.onReady;
            window.__readyCalls = 0;
            Office.onReady = (callback) => {
              window.__readyCalls++;
              if (document.hidden) return new Promise((_, reject) => { window.__rejectOld = reject; });
              return new Promise(resolve => { window.__releaseReady = () => resolve(ready(callback)); });
            };
          `,
        }),
      );
    });
    try {
      const input = page.locator("#ask-input");
      const shortcut = page.getByRole("button", { name: "Create knowledge draft", exact: true });
      await input.fill("Is this correct?");
      await page.waitForFunction("typeof window.__rejectOld === 'function'");
      expect(await page.evaluate("window.__selectionRegistrations")).toBe(0);
      await page.evaluate("window.__showWord(); new Promise(requestAnimationFrame)");
      expect(await page.evaluate("window.__selectionRegistrations")).toBe(0);
      await page.evaluate("window.__sizeWord()");
      await page.waitForFunction("typeof window.__releaseReady === 'function'");
      for (let i = 0; i < 3; i++) {
        await page.evaluate(
          "window.dispatchEvent(new Event('focus')); new Promise(requestAnimationFrame)",
        );
      }
      expect(await page.evaluate("window.__readyCalls")).toBe(2);
      await page.evaluate("window.__releaseReady()");
      await shortcut.waitFor({ timeout: 5000 });
      await page.evaluate("window.__rejectOld(new Error('suspended Word'))");
      expect(await input.inputValue()).toBe("Is this correct?");
      expect(navigations).toBe(1);
      expect(await page.evaluate("window.__wordWrites")).toEqual([]);
    } finally {
      await page.close();
    }
  });
  it("Vordergrund: Word liefert auch nach ausgebliebenem Auswahlereignis die aktuelle Markierung", async () => {
    const page = await open("taskpane.html", false, "", "de", {
      paragraphs: [firmenregel, gastWlan],
      index: 0,
      selected: firmenregel,
    });
    try {
      const shortcut = page.locator("#ask-capture-selection");
      const passage = page.locator("#ask-auswahlvorschau blockquote");
      await shortcut.waitFor();
      const registrations = await page.evaluate("window.__selectionRegistrations");
      const returnToWord = (text: string) =>
        page.evaluate(`
          Object.defineProperty(document, "hidden", { configurable: true, value: true });
          document.dispatchEvent(new Event("visibilitychange"));
          window.__wordSelect(${JSON.stringify(text)}, false);
          Object.defineProperty(document, "hidden", { configurable: true, value: false });
          document.dispatchEvent(new Event("visibilitychange"));
          window.dispatchEvent(new Event("focus"));
          window.dispatchEvent(new Event("pageshow"));
        `);
      await page.evaluate(`
        const doc = Office.context.document;
        const read = doc.getSelectedDataAsync.bind(doc);
        const pending = [];
        doc.getSelectedDataAsync = (...args) => pending.push(() => read(...args));
        window.__releaseSelection = () => {
          doc.getSelectedDataAsync = read;
          pending.forEach(deliver => deliver());
        };
      `);
      await returnToWord(gastWlan);
      await shortcut.waitFor({ state: "hidden", timeout: 5000 });
      expect(await passage.textContent()).toBe("");
      await page.evaluate("window.__releaseSelection()");
      await passage.filter({ hasText: gastWlan }).waitFor({ timeout: 5000 });
      await returnToWord("");
      await shortcut.waitFor({ state: "hidden", timeout: 5000 });
      expect(await passage.textContent()).toBe("");
      expect(await page.evaluate("window.__selectionRegistrations")).toBe(registrations);
      expect(await page.evaluate("window.__wordWrites")).toEqual([]);
    } finally {
      await page.close();
    }
  });
  it("Wissensentwurf: Cursor und verlorene Auswahl öffnen keinen direkten Erfassungsweg", async () => {
    const page = await open("taskpane.html", false, "", "de", {
      paragraphs: [firmenregel],
      index: 0,
    });
    try {
      const shortcut = page.locator("#ask-capture-selection");
      const preview = page.locator("#ask-auswahlvorschau");
      expect(await shortcut.isVisible()).toBe(false);
      expect(await preview.isVisible()).toBe(false);
      await page.evaluate("window.__wordSelect('<em>Neue Auswahl</em>')");
      await shortcut.waitFor();
      expect(await preview.locator("blockquote").innerText()).toBe("<em>Neue Auswahl</em>");
      expect(await preview.locator("em").count()).toBe(0);
      await page.evaluate("window.__wordSelect('Zweite Auswahl')");
      expect(await preview.locator("blockquote").innerText()).toBe("Zweite Auswahl");
      await choose(page, "settings");
      await page.locator("#einst-mitlesen").click();
      await page.keyboard.press("Escape");
      expect(await preview.isVisible()).toBe(false);
      expect(await preview.locator("blockquote").textContent()).toBe("");
      expect(await shortcut.isVisible()).toBe(false);
      await choose(page, "settings");
      await page.locator("#einst-mitlesen").click();
      await page.keyboard.press("Escape");
      await shortcut.waitFor();
      // Click in the same turn as a silent selection loss, before an automatic check can hide it.
      await page.evaluate(`
        window.__wordSelect("", false);
        document.getElementById("ask-capture-selection").click();
      `);
      await shortcut.waitFor({ state: "hidden" });
      expect(await page.locator("#mini-page-tool-capture").isVisible()).toBe(false);
      expect(await preview.isVisible()).toBe(false);
      expect(await page.evaluate("window.__wordWrites")).toEqual([]);
    } finally {
      await page.close();
    }
  });
  it("Wissensentwurf: der Direktweg folgt ko.create aus der Rollenmatrix und der Anmeldung", async () => {
    const page = await open("taskpane.html", false, "", "de", {
      paragraphs: [firmenregel],
      index: 0,
      selected: firmenregel,
    });
    let session: { id: string; name: string; role: string } | null = null;
    await page.route("**/api/auth/me", (route) =>
      route.fulfill(session ? { json: session } : { status: 401, json: {} }),
    );
    try {
      const shortcut = page.locator("#ask-capture-selection");
      for (const [role, permissions] of Object.entries(ROLE_PERMISSIONS)) {
        session = { id: `demo-${role}`, name: `Demo ${role}`, role };
        await page.reload();
        await page
          .locator("#session-status")
          .filter({ hasText: session.name })
          .waitFor({ state: "attached" });
        await page.locator("#capture-absaetze .capture-absatz").waitFor({ state: "attached" });
        expect(await shortcut.isVisible(), role).toBe(permissions.includes("ko.create"));
      }
      session = null;
      await page.reload();
      await page.locator("#login-btn").waitFor();
      expect(await shortcut.isVisible()).toBe(false);
    } finally {
      await page.close();
    }
  });
  it("sendet Direktvergleiche aus Word auftragsbezogen an die Begleitapp und zeigt nur den gültigen Originalbereich", async () => {
    const page = await open("taskpane.html", false, "", "de-DE", {
      paragraphs: [gastWlan],
      index: 0,
    });
    const fragen: string[] = [];
    const aktionen: { id: string; art: string; text: string; locale?: string }[] = [];
    let luecke = false;
    try {
      await page.route(/\/api\/me\/klara\/begleiter\/adapter(?:\/[^/?]+)?$/, (route) => {
        if (route.request().method() === "POST") return route.fulfill({ status: 201, json: {} });
        const erledigt = route.request().postDataJSON()?.erledigt || [];
        return route.fulfill({
          json: {
            aktionen: aktionen.splice(0),
            quittiert: erledigt.map((e: { id: string }) => e.id),
          },
        });
      });
      const kopf =
        "AI comparison: the selected statement contradicts the company sources consulted.";
      await page.route("**/execute", (route) => {
        fragen.push(route.request().postDataJSON().locale);
        return route.fulfill({
          json: luecke
            ? { result: { answered: false, sources: [] } }
            : {
                result: {
                  answered: true,
                  answer: kopf,
                  aiGenerated: { aiGenerated: true, task: "answer", mode: "model" },
                  sources: ["wifi"],
                  citedSources: ["wifi"],
                  steps: [{ sourceId: "wifi", snippet: firmenregel }],
                  dokumentUrteil: { art: "widersprochen", texte: { en: kopf } },
                },
                absaetze: [
                  { text: kopf, quellen: ["wifi"] },
                  { text: firmenregel, quellen: ["wifi"] },
                ],
              },
        });
      });
      await page.evaluate("begleiterVerbinden()");
      await page.waitForFunction("begleiterAngemeldet && !begleiterUnterwegs");
      const ausfuehren = async (id: string, art: string, text: string) => {
        const meldung = page.waitForRequest(
          (r) =>
            r.method() === "PUT" &&
            r.url().includes("/begleiter/adapter/") &&
            r.postDataJSON().erledigt?.some((e: { id: string }) => e.id === id),
        );
        aktionen.push({ id, art, text, ...(art === "frage" ? { locale: "en" } : {}) });
        await page.evaluate("begleiterMelden()");
        return (await meldung).postDataJSON().erledigt.find((e: { id: string }) => e.id === id);
      };
      const erste = await ausfuehren("q1", "frage", "Is this correct?");
      expect(erste).toMatchObject({
        stand: "erledigt",
        vergleich: {
          art: "widersprochen",
          aiGenerated: true,
          dokument: gastWlan,
          zeigbar: true,
          belege: [{ text: firmenregel, quellen: ["wifi"], woertlich: true }],
        },
      });
      expect(erste.ergebnis).toContain("paragraph at the cursor");
      expect(
        gastWlan.slice(erste.vergleich.dokumentMarke.start, erste.vergleich.dokumentMarke.end),
      ).toBe("must provide");
      expect((await ausfuehren("s1", "zeigen", "q1")).stand).toBe("erledigt");
      expect((await ausfuehren("q2", "frage", "Is this correct?")).vergleich).toEqual(
        erste.vergleich,
      );
      expect((await ausfuehren("s2", "zeigen", "q1")).stand).toBe("abgelehnt");
      await page.getByRole("button", { name: "Leeren", exact: true }).click();
      expect((await ausfuehren("s3", "zeigen", "q2")).stand).toBe("abgelehnt");
      luecke = true;
      expect(await ausfuehren("q3", "frage", "Is this correct?")).toMatchObject({
        stand: "erledigt",
        ergebnis: "There is no released company knowledge on this.",
        vergleich: { art: "offen", dokument: gastWlan, belege: [], zeigbar: true },
      });
      expect(fragen).toEqual(["en", "en", "en"]);
      expect(await page.evaluate("window.__wordSelections")).toEqual(["must provide"]);
      expect(await page.evaluate("window.__wordWrites")).toEqual([]);
    } finally {
      await page.close();
    }
  }, 45000);

  it.each([
    [
      "de-DE",
      "de",
      "Stimmt das?",
      "Korrektur übernehmen",
      "Erneut geprüft · stimmt mit der Quelle überein",
    ],
    ["en-GB", "en", "Is this correct?", "Apply correction", "Rechecked · matches the source"],
    [
      "nl-NL",
      "nl",
      "Klopt dit?",
      "Correctie overnemen",
      "Opnieuw gecontroleerd · komt overeen met de bron",
    ],
  ])(
    "Word-Korrektur in %s: Originalstelle bearbeiten und echte Nachprüfung",
    async (display, locale, frage, aktion, urteil) => {
      messages.splice(
        0,
        messages.length,
        ...Array.from({ length: 12 }, (_, i) => ({
          id: `older-${i}`,
          von: "klara",
          text: `Earlier finding ${i}`,
          quellenAngaben: [],
        })),
      );
      conversation = {
        id: "g-word-demo",
        einwilligungAm: "2026-11-25T08:00:00Z",
        nachrichten: [...messages],
      };
      const page = await open("taskpane.html", false, "", display, {
        paragraphs: [gastWlan],
        index: 0,
      });
      try {
        // Word.run and the identity remain the normal fixture. Model only the held passage's
        // editable range, so subsequent GET-selection calls cannot accidentally find the old text.
        await page.evaluate(`(() => {
        const d=Office.context.document, basis=d.getSelection();
        const range={...basis.paragraphs.items[0].getRange(),text:${JSON.stringify(gastWlan)},
          search(query){const pos=this.text.indexOf(query);return {load(){},items:pos < 0 ? [] : [{
            text:query, select:()=>window.__wordSelections.push(query),
            insertText:(text,ort)=>{ if(ort!=="Before") throw Error("unexpected range");
            this.text=this.text.slice(0,pos)+text+this.text.slice(pos); window.__wordWrites.push([query,text,ort]); },
            delete:()=>{ this.text=this.text.slice(0,pos)+this.text.slice(pos+query.length); window.__wordWrites.push([query,"","Delete"]); }
          }]};}
        };
        window.__editRange=range;
        d.getSelection=()=>range;
        Office.EventType.DialogMessageReceived="source-msg";
        Office.EventType.DialogEventReceived="source-closed";
        Office.context.ui.displayDialogAsync=(url,options,done)=>{
          window.__sourceUrl=url;
          window.__dialogHandlers={};
          window.__closeCount=0;
          done({status:"succeeded",value:{
            addEventHandler:(name,fn)=>{window.__dialogHandlers[name]=fn;},
            close:()=>window.__closeCount++
          }});
        };
      })()`);
        // WebKit hosts cannot rely on automatic browser scroll anchoring for a late feed redraw.
        await page.addStyleTag({ content: ".mini-viewport { overflow-anchor: none; }" });
        const sichtbaresUrteil = () =>
          page.waitForFunction(
            `(() => {
          const view = document.querySelector(".mini-viewport"), heading = document.querySelector("#ask-vergleich h3");
          const box = view.getBoundingClientRect(), label = heading?.getBoundingClientRect();
          return view.scrollHeight > view.clientHeight * 1.5 && view.scrollTop > 100 && label &&
            label.top >= box.top - 1 && label.top < box.top + 40 && label.bottom <= box.bottom;
        })()`,
            undefined,
            { timeout: 2500 },
          );
        const kontrollen: string[] = [];
        let version = 1;
        await page.route("**/api/kos/wifi?belegfassung=1", (route) =>
          route.fulfill({
            json: {
              id: "wifi",
              fassung: 1,
              titel: "Guest Wi-Fi separation",
              freigegebenVon: "ada",
              autor: locale === "nl" ? "Rita de Vries" : "urheber",
            },
          }),
        );
        await page.route("**/api/directory", (route) =>
          route.fulfill({
            json: [
              { id: "ada", name: "Ada Quinn" },
              { id: "urheber", name: "Peter Kohnert" },
            ],
          }),
        );
        await page.route("**/api/kos/wifi", (route) =>
          route.fulfill({
            json: {
              id: "wifi",
              title: "Guest Wi-Fi separation",
              version,
              status: "validiert",
              statement: firmenregel,
            },
          }),
        );
        let vorNachpruefAntwort: (() => void | Promise<void>) | undefined;
        await page.route("**/execute", async (route) => {
          const payload = route.request().postDataJSON();
          expect(payload.locale).toBe(locale);
          expect(payload.question).toBe(frage);
          kontrollen.push(payload.selection);
          const correct = payload.selection === firmenregel.replace(/\.$/, "");
          if (correct) await vorNachpruefAntwort?.();
          const kopf = correct ? "Result B." : "Result A.";
          return route.fulfill({
            json: {
              answerId: "answer-word",
              result: {
                answered: true,
                answer: kopf,
                sources: ["wifi"],
                citedSources: ["wifi"],
                steps: [{ sourceId: "wifi", snippet: firmenregel }],
                dokumentUrteil: {
                  art: correct ? "bestaetigt" : "widersprochen",
                  texte: { [locale ?? ""]: kopf },
                },
              },
              absaetze: [
                { text: kopf, quellen: ["wifi"] },
                { text: firmenregel, quellen: ["wifi"] },
              ],
              quellenStand: { wifi: 1 },
            },
          });
        });
        const fragen = async () => {
          await page.locator("#ask-input").fill(frage!);
          await page.locator("#ask-btn").click();
          await page.getByRole("button", { name: aktion, exact: true }).waitFor();
        };
        await fragen();
        await sichtbaresUrteil();
        await page.screenshot({ path: join(images, `word-vergleich-${locale}-vorher.png`) });
        // Source changed after showing a proposal: reject without altering Word.
        version = 2;
        await page.getByRole("button", { name: aktion, exact: true }).click();
        await page.waitForFunction(
          "Boolean(document.querySelector('.kw-vergleich-meldung')?.textContent)",
        );
        expect(await page.evaluate("window.__wordWrites")).toEqual([]);
        version = 1;
        await page
          .getByRole("button", {
            name:
              locale === "de"
                ? "Aktuelle Passage erneut prüfen"
                : locale === "nl"
                  ? "Huidige passage opnieuw controleren"
                  : "Recheck current passage",
            exact: true,
          })
          .click();
        await page.getByRole("button", { name: aktion, exact: true }).waitFor();
        const href = await page.locator("#ask-herkunft a").getAttribute("href");
        expect(href).toContain("/wissen/wifi?fassung=1&ansicht=gespeichert#zitat=");
        // Move the cursor to another, identical paragraph after the check. The check and recheck
        // must use the held range and must not modify the paragraph under the new cursor.
        await page.evaluate(
          `Office.context.document.getSelection=()=>({text:${JSON.stringify(gastWlan)},load(){}})`,
        );
        await page
          .locator("#ask-herkunft")
          .getByText("Ada Quinn", { exact: false })
          .first()
          .waitFor();
        expect(await page.locator("#ask-herkunft").innerText()).toContain(
          locale === "nl" ? "Rita de Vries" : "Peter Kohnert",
        );
        await page.locator("#ask-herkunft a").click();
        const quelle = new URL(await page.evaluate<string>("window.__sourceUrl"));
        expect(quelle.pathname).toBe("/word-addin/quellrueckkehr.html");
        expect(Object.fromEntries(quelle.searchParams)).toEqual({
          ko: "wifi",
          fassung: "1",
          ansicht: "gespeichert",
          von: "word",
          lang: locale,
        });
        expect(new URLSearchParams(quelle.hash.slice(1)).get("zitat")).toBe(firmenregel);
        await page.evaluate(`window.__dialogHandlers["source-msg"]({origin:"https://other.test",message:"klarwerk.word.quelle.zurueck"});
          window.__dialogHandlers["source-msg"]({origin:location.origin,message:"other"})`);
        expect(await page.evaluate("window.__closeCount")).toBe(0);
        expect(await page.evaluate("window.__wordSelections")).toEqual([]);
        await page.evaluate(`window.__dialogHandlers["source-msg"]({origin:location.origin,message:"klarwerk.word.quelle.zurueck"});
          window.__dialogHandlers["source-closed"]({error:12006})`);
        await page.waitForFunction("window.__wordSelections.length === 1");
        expect(await page.evaluate("window.__wordSelections")).toEqual(["must provide"]);
        expect(await page.evaluate("window.__wordWrites")).toEqual([]);
        expect(await page.evaluate("window.__closeCount")).toBe(1);
        expect(await page.locator(".kw-korrektur p > span").allTextContents()).toEqual([
          "must provide",
          "must not provide",
        ]);
        expect((await page.locator(".kw-korrektur ins").textContent())?.trim()).toBe("not");
        const entwurf = page.locator("#ask-input");
        await entwurf.fill("My next question");
        // Users can continue composing while the fresh source read for Apply is in flight.
        await page.route(
          "**/api/kos/wifi",
          async (route) => {
            await entwurf.press("End");
            await entwurf.pressSequentially(" about this rule");
            await route.fallback();
          },
          { times: 1 },
        );
        // The stored answer returns later than the comparison and lengthens the old feed.
        let fortsetzen = () => {};
        const verlaufFreigegeben = new Promise<void>((resolve) => {
          fortsetzen = resolve;
        });
        await page.route("**/gespraeche/g-word-demo/schritt", async (route) => {
          if (route.request().postDataJSON().stand !== "beantwortet" || kontrollen.length !== 3)
            return route.fallback();
          const response = await route.fetch();
          const data = await response.json();
          data.gespraech.nachrichten[0].text = "Earlier finding updated. ".repeat(50);
          await verlaufFreigegeben;
          return route.fulfill({ json: data });
        });
        const nachgeprueft = page.getByRole("heading", { name: urteil, exact: true });
        let pruefungAngekommen = () => {};
        const wartetAufNeuesUrteil = new Promise<void>((resolve) => {
          pruefungAngekommen = resolve;
        });
        let antworte = () => {};
        const antwortFreigegeben = new Promise<void>((resolve) => {
          antworte = resolve;
        });
        vorNachpruefAntwort = () => {
          pruefungAngekommen();
          return antwortFreigegeben;
        };
        await page.getByRole("button", { name: aktion, exact: true }).click();
        try {
          await wartetAufNeuesUrteil;
          expect(await nachgeprueft.count()).toBe(0);
          antworte();
          await nachgeprueft.waitFor();
          const quittung = page.locator("#ask-vergleich .kw-wortaenderung");
          expect(await quittung.locator("p > span").allTextContents()).toEqual([
            "must provide",
            "must not provide",
          ]);
          expect((await quittung.locator("ins").textContent())?.trim()).toBe("not");
          expect(await page.locator("#ask-vergleich dl mark").count()).toBe(0);
          expect(await page.locator("#ask-vergleich dd").allTextContents()).toEqual([
            firmenregel.replace(/\.$/, ""),
            firmenregel,
          ]);
          expect(await quittung.getByRole("button").count()).toBe(0);
          await sichtbaresUrteil();
          await page.screenshot({ path: join(images, `word-vergleich-${locale}-nachher.png`) });
          await entwurf.focus();
          if (locale === "nl") {
            await page.locator(".mini-viewport").hover();
            await page.mouse.wheel(0, -10000);
            await page.waitForFunction('document.querySelector(".mini-viewport").scrollTop === 0');
          }
        } finally {
          antworte();
          fortsetzen();
        }
        await page.waitForFunction(
          'document.querySelector("#mini-feed .mini-message-text")?.textContent.startsWith("Earlier finding updated.")',
        );
        if (locale === "nl")
          expect(await page.evaluate('document.querySelector(".mini-viewport").scrollTop')).toBe(0);
        else await sichtbaresUrteil();
        expect(await page.evaluate('document.activeElement.id === "ask-input"')).toBe(true);
        expect(await entwurf.inputValue()).toBe("My next question about this rule");
        expect(kontrollen).toEqual([gastWlan, gastWlan, firmenregel.replace(/\.$/, "")]);
        expect(await page.evaluate("window.__wordWrites")).toEqual([["provide", "not ", "Before"]]);
        expect(await page.locator(".kw-korrektur").count()).toBe(0);
        const zurueck = page.getByRole("button", {
          name:
            locale === "de"
              ? "Korrektur rückgängig"
              : locale === "nl"
                ? "Correctie ongedaan maken"
                : "Undo correction",
          exact: true,
        });
        await zurueck.waitFor();
        if (locale !== "en") {
          await zurueck.click();
          await page.getByRole("button", { name: aktion, exact: true }).waitFor();
          expect(await page.evaluate("window.__editRange.text")).toBe(gastWlan);
          expect(kontrollen.at(-1)).toBe(gastWlan);
          expect(await page.evaluate("window.__wordWrites")).toEqual([
            ["provide", "not ", "Before"],
            ["not ", "", "Delete"],
          ]);
          expect(await entwurf.inputValue()).toBe("My next question about this rule");
        }
        if (locale === "en") {
          await page.getByRole("button", { name: "Clear", exact: true }).click();
          expect(await nachgeprueft.count()).toBe(0);
          await page.evaluate("Office.context.document.getSelection=()=>window.__editRange");
          await entwurf.fill(frage!);
          await page.locator("#ask-btn").click();
          await page.getByRole("heading", { name: "Matches the source", exact: true }).waitFor();
          expect(await nachgeprueft.count()).toBe(0);
          expect(await page.locator("#ask-vergleich .kw-wortaenderung").count()).toBe(0);
          // The user edits the held paragraph after Apply, while the server is still checking it.
          await page.evaluate(`window.__editRange.text=${JSON.stringify(gastWlan)}`);
          await fragen();
          vorNachpruefAntwort = async () => {
            await page.evaluate("window.__editRange.text='Changed while waiting for the model.'");
          };
          await page.getByRole("button", { name: aktion, exact: true }).click();
          await page
            .getByText(
              "The checked passage can no longer be selected reliably. Please check the text again.",
              { exact: false },
            )
            .waitFor();
          expect(await nachgeprueft.count()).toBe(0);
          expect(
            await page.getByRole("heading", { name: "Matches the source", exact: true }).count(),
          ).toBe(0);
          const erfasst = page.waitForRequest(
            (r) =>
              r.url().endsWith("/execute") &&
              r.postDataJSON().selection === "Changed while waiting for the model.",
          );
          await page.getByRole("button", { name: "Recheck current passage" }).click();
          expect((await erfasst).postDataJSON().question).toBe(frage);
          expect(await page.evaluate("window.__editRange.text")).toBe(
            "Changed while waiting for the model.",
          );
        }
      } finally {
        await page.close();
        conversation = null;
        messages.length = 0;
      }
    },
  );

  it.each([
    { frage: "is this correct", sprache: "en", absatz: 1, bezug: "at the cursor" },
    { frage: "is this correct", sprache: "en", absatz: 2, bezug: "above the cursor" },
    {
      frage: "Is this correct according to company policy?",
      sprache: "en",
      absatz: 1,
      bezug: "at the cursor",
    },
    { frage: "Stimmt das laut Firmenwissen?", sprache: "de", absatz: 2, bezug: "above the cursor" },
    {
      frage: "Klopt dit volgens het bedrijfsbeleid?",
      sprache: "nl",
      absatz: 1,
      bezug: "at the cursor",
    },
  ] as const)("Word-Frage ohne Markierung: $frage (Absatz $absatz)", async (fall) => {
    const { frage, absatz, bezug, sprache } = fall;
    const page = await open("taskpane.html", false, "", "en-GB", {
      paragraphs: ["Unrelated paragraph", gastWlan, "", "Another unrelated paragraph"],
      index: absatz,
    });
    try {
      const quellen = ["wifi"];
      // Der Server sendet den ersten Absatz in der Fragesprache und bindet alle drei Urteilstexte.
      const texte = {
        de: "KI-Abgleich: Die Aussage widerspricht den herangezogenen Firmenquellen.",
        en: "AI comparison: the statement contradicts the company sources consulted.",
        nl: "AI-vergelijking: de uitspraak is in strijd met de geraadpleegde bedrijfsbronnen.",
      };
      const kopf = texte[sprache];
      await page.route("**/api/kos/wifi", (route) =>
        route.fulfill({
          json: {
            id: "wifi",
            title: "[Beispiel] Guest Wi-Fi separation",
            statement: firmenregel,
            status: "validiert",
            version: 1,
          },
        }),
      );
      await page.route("**/execute", (route) =>
        route.fulfill({
          json:
            route.request().postDataJSON().selection === gastWlan
              ? {
                  result: {
                    answered: true,
                    answer: `${kopf} [1]\n\n${firmenregel} [1]`,
                    sources: quellen,
                    citedSources: quellen,
                    steps: [{ sourceId: "wifi", snippet: firmenregel }],
                    dokumentUrteil: { art: "widersprochen", texte },
                  },
                  absaetze: [
                    { text: kopf, quellen },
                    { text: firmenregel, quellen },
                  ],
                }
              : { result: { answered: false, sources: [] } },
        }),
      );
      await page.locator("#ask-input").fill(frage);
      const request = page.waitForRequest((r) => r.url().endsWith("/execute"), { timeout: 5000 });
      await page.getByRole("button", { name: "Ask Klara", exact: true }).click();
      const payload = (await request).postDataJSON();
      expect(payload).toMatchObject({
        question: frage,
        questionSource: "manual",
        locale: sprache,
        antwortInFragesprache: true,
        selection: gastWlan,
      });
      expect(JSON.stringify(payload)).not.toMatch(/unrelated paragraph/i);
      const vergleich = page.locator("#ask-vergleich");
      const beschriftung = (
        {
          en: [
            "Contradicts the source",
            "Your sentence",
            "Approved wording",
            "Show in Word",
            "Edit answer",
          ],
          de: [
            "Widerspricht der Quelle",
            "Dein Satz",
            "Freigegebener Wortlaut",
            "In Word zeigen",
            "Antwort bearbeiten",
          ],
          nl: [
            "In strijd met de bron",
            "Jouw zin",
            "Goedgekeurde tekst",
            "Tonen in Word",
            "Antwoord bewerken",
          ],
        } as const
      )[sprache];
      await vergleich.getByRole("heading", { name: beschriftung[0] }).waitFor();
      expect(await vergleich.getAttribute("lang")).toBe(sprache);
      expect(await vergleich.locator("mark").allTextContents()).toEqual(["not"]);
      expect(await vergleich.locator("dd").allTextContents()).toEqual([gastWlan, firmenregel]);
      expect(await vergleich.locator("dt").allTextContents()).toEqual(beschriftung.slice(1, 3));
      await page.locator("#ask-herkunft a").filter({ hasText: "Guest Wi-Fi separation" }).waitFor();
      if (frage === "is this correct" && absatz === 1) {
        await page.screenshot({ path: join(images, "word-direktvergleich-widerspruch.png") });
      }
      await vergleich.getByRole("button", { name: beschriftung[3] }).click();
      await page.waitForFunction("window.__wordSelections.includes('must provide')");
      const antwort = page.locator("#ask-answer-edit");
      expect(await antwort.isVisible()).toBe(false);
      await vergleich.getByRole("button", { name: beschriftung[4] }).click();
      await antwort.waitFor();
      expect(await antwort.inputValue()).toBe(
        `AI comparison: the paragraph ${bezug} contradicts the company sources consulted.\n\n${firmenregel}`,
      );
      expect(await page.evaluate("window.__wordWrites")).toEqual([]);
    } finally {
      await page.close();
    }
  });

  it.each([
    {
      art: "bestaetigt",
      text: firmenregel,
      title: "Matches the source",
      frage: "Is this correct?",
    },
    {
      art: "offen",
      text: "Guest Wi-Fi must be disabled after 8 p.m.",
      title: "Insufficient evidence",
      frage: "Is this correct?",
    },
    {
      art: "offen",
      text: "Buiten mag het gastnetwerk worden uitgezet.",
      title: "Onvoldoende bewijs",
      frage: "Klopt dit volgens het bedrijfsbeleid?",
    },
  ])(
    "Direkter Vergleich am Cursor: $title, Clear und nächste Frage",
    async ({ art, text, title, frage }) => {
      const page = await open("taskpane.html", true, "", "en-GB", { paragraphs: [text], index: 0 });
      try {
        const kopf =
          "AI comparison: the selected statement agrees with the company sources consulted.";
        const quellen = ["wifi"];
        await page.route("**/api/kos/wifi", (route) =>
          route.fulfill({
            json: {
              id: "wifi",
              title: "Guest Wi-Fi separation",
              statement: firmenregel,
              status: "validiert",
              version: 1,
            },
          }),
        );
        await page.route("**/execute", (route) =>
          route.fulfill({
            json:
              art === "offen"
                ? { result: { answered: false, sources: [] } }
                : {
                    result: {
                      answered: true,
                      answer: `${kopf} [1]\n\n${firmenregel} [1]`,
                      sources: quellen,
                      citedSources: quellen,
                      steps: [{ sourceId: "wifi", snippet: firmenregel }],
                      dokumentUrteil: { art, texte: { en: kopf } },
                    },
                    quellenStand: { wifi: 1 },
                    absaetze: [
                      { text: kopf, quellen },
                      { text: firmenregel, quellen },
                    ],
                  },
          }),
        );
        await page.locator("#ask-input").fill(frage);
        await page.locator("#ask-btn").click();
        const vergleich = page.locator(art === "offen" ? "#ask-vergleich-offen" : "#ask-vergleich");
        await vergleich.getByRole("heading", { name: title }).waitFor();
        expect(await vergleich.locator("dd").first().textContent()).toBe(text);
        expect(await vergleich.locator(".kw-vergleich-quelle").count()).toBe(
          art === "offen" ? 0 : 1,
        );
        if (art === "offen") {
          expect(await page.locator("#ask-luecke-satz").isVisible()).toBe(false);
          expect(await page.locator("#ask-luecke-frage-aendern").isVisible()).toBe(true);
        }
        expect(await page.evaluate("document.documentElement.scrollWidth <= 320")).toBe(true);
        if (art === "bestaetigt") {
          const beide = vergleich.locator("summary", { hasText: "Show both versions" });
          await beide.waitFor();
          expect(await vergleich.locator("dd:visible").count()).toBe(1);
          await beide.click();
          expect(await vergleich.locator("dd:visible").count()).toBe(2);
          await choose(page, "settings");
          await page.getByRole("button", { name: "Nederlands", exact: true }).first().click();
          await page.keyboard.press("Escape");
          await vergleich.getByRole("heading", { name: "Komt overeen met de bron" }).waitFor();
          expect(await vergleich.locator("dt").allTextContents()).toEqual([
            "Goedgekeurde tekst",
            "Jouw zin",
          ]);
          await choose(page, "settings");
          await page.getByRole("button", { name: "English", exact: true }).first().click();
          await page.keyboard.press("Escape");
        }
        await page.getByRole("button", { name: "Clear", exact: true }).click();
        expect(await vergleich.textContent()).toBe("");
        expect(await page.locator("#ask-input").inputValue()).toBe("");
        expect(await page.evaluate("window.__wordWrites")).toEqual([]);
      } finally {
        await page.close();
      }
    },
  );

  it.each([
    "What is the annual leave policy?",
    "Is it correct that company policy allows guests to print?",
  ])("sendet die eigenständige Wissensfrage ohne den Absatz am Word-Cursor: %s", async (frage) => {
    const page = await open("taskpane.html", false, "", "en-GB", {
      paragraphs: [gastWlan],
      index: 0,
    });
    try {
      await page.locator("#ask-input").fill(frage);
      const request = page.waitForRequest((r) => r.url().endsWith("/execute"), { timeout: 5000 });
      await page.getByRole("button", { name: "Ask Klara", exact: true }).click();
      const payload = (await request).postDataJSON();
      expect(payload.question).toBe(frage);
      expect(payload).not.toHaveProperty("selection");
      expect(JSON.stringify(payload)).not.toContain(gastWlan);
    } finally {
      await page.close();
    }
  });

  it.each([
    { grund: "leeres Word-Dokument", text: "", mitlesen: true, hinweis: /select/i },
    { grund: "zu langer Absatz", text: "x".repeat(2001), mitlesen: true, hinweis: /select/i },
    { grund: "ausgeschaltetes Mitlesen", text: gastWlan, mitlesen: false, hinweis: /read/i },
  ])(
    "$grund: erklärt den fehlenden Kontext ohne Firmenwissenssuche",
    async ({ text, mitlesen, hinweis }) => {
      const page = await open("taskpane.html", false, "", "en-GB", {
        paragraphs: [text],
        index: 0,
      });
      try {
        if (!mitlesen) {
          await choose(page, "settings");
          const schalter = page.getByRole("switch", { name: "Read text in Word" });
          await schalter.click();
          expect(await schalter.getAttribute("aria-checked")).toBe("false");
          await page.keyboard.press("Escape");
        }
        const sent: string[] = [];
        page.on("request", (r) => {
          if (r.url().endsWith("/execute") || r.url().endsWith("/api/ask")) sent.push(r.url());
        });
        const input = page.locator("#ask-input");
        await input.fill("is this correct");
        await page.getByRole("button", { name: "Ask Klara", exact: true }).click();
        const status = page.locator("#ask-status");
        await status.waitFor({ timeout: 5000 });
        expect(await status.textContent()).toMatch(hinweis);
        expect(await page.locator("#ask-gap-block").isVisible()).toBe(false);
        expect(await input.inputValue()).toBe("is this correct");
        expect(sent).toEqual([]);
      } finally {
        await page.close();
      }
    },
  );

  it("Word-Sprache bestimmt Bedienung und Frage; ausdrückliche Sprachauswahl hält beim erneuten Öffnen", async () => {
    const page = await open("taskpane.html", false, "", "en-GB");
    try {
      expect(await page.locator("html").getAttribute("lang")).toBe("en");
      expect(await page.evaluate("localStorage.getItem('kw.sprache')")).toBeNull();
      const input = page.locator("#ask-input");
      const submit = page.getByRole("button", { name: "Ask Klara", exact: true });
      await input.fill("Is this correct?");
      const sent = page.waitForRequest((request) => request.url().endsWith("/execute"));
      await submit.click();
      expect((await sent).postDataJSON().locale).toBe("en");
      await page.getByRole("button", { name: "Draft a memo from this source" }).waitFor();
      expect(await page.locator("#ask-herkunft").textContent()).toContain("as of 24 Nov 2026");
      expect(await page.locator("#ask-mehr-btn").textContent()).toBe("More");
      await choose(page, "settings");
      await page.getByRole("button", { name: "Nederlands", exact: true }).first().click();
      await page.keyboard.press("Escape");
      expect(await page.locator("#ask-mehr-btn").textContent()).toBe("Meer");
      expect(await page.locator("#ka6-memo-btn").textContent()).toBe("Memo uit deze bron");
      expect(await page.locator("#ask-herkunft").textContent()).toContain("Bron:");
      expect(await page.locator("#ask-btn").getAttribute("aria-label")).toBe("Klara vragen");
      expect(await page.evaluate("localStorage.getItem('kw.sprache')")).toBe("nl");
      await page.reload();
      await page.getByRole("button", { name: "Klara vragen", exact: true }).waitFor();
      expect(await page.locator("html").getAttribute("lang")).toBe("nl");
      await input.fill("Klopt dit?");
      const next = page.waitForRequest((request) => request.url().endsWith("/execute"));
      await page.locator("#ask-btn").click();
      expect((await next).postDataJSON().locale).toBe("nl");
      await page.locator("#ask-mehr-btn").waitFor();
    } finally {
      await page.close();
    }
  });
  it.each([false, true])(
    "320px, dunkel=%s: vier Bereiche, Eingabe erreichbar, Werkzeuge und Entwurf bleiben",
    async (dark) => {
      const page = await open("taskpane.html", dark);
      try {
        await page.locator("#ask-input").fill("Ungesendeter Entwurf");
        expect(await page.evaluate("document.documentElement.scrollWidth <= 320")).toBe(true);
        const input = await page.locator("#ask-input").boundingBox();
        expect(input && input.y + input.height <= 640).toBe(true);
        expect(await page.locator("#wv-block").isVisible()).toBe(false);
        await page.screenshot({
          path: join(images, dark ? "word-320-dunkel.png" : "word-320-hell.png"),
        });
        await choose(page, "functions");
        for (const label of [
          "Wissen erfassen",
          "Dokument prüfen",
          "Begriffe",
          "Vorlagen und Bausteine",
          "Kalender",
          "Lernen und Vormachen",
          "Notizen",
          "Aufgaben",
          "Erinnerungen",
          "Arbeitsüberblick",
        ]) {
          expect(await page.getByRole("button", { name: label, exact: true }).isVisible()).toBe(
            true,
          );
        }
        await page.getByRole("button", { name: "Dokument prüfen", exact: true }).click();
        await page.locator("#wv-btn").waitFor({ state: "visible" });
        expect(await page.locator("#wv-btn").isEnabled()).toBe(true);
        await page.screenshot({
          path: join(images, dark ? "word-pruefen-dunkel.png" : "word-pruefen-hell.png"),
        });
        await page.keyboard.press("Escape");
        expect(await page.locator("#ask-input").inputValue()).toBe("Ungesendeter Entwurf");
        await choose(page, "settings");
        await page.getByRole("button", { name: "English", exact: true }).first().click();
        await page.keyboard.press("Escape");
        await choose(page, "help");
        await page.keyboard.press("Escape");
        expect(await page.locator("#ask-input").inputValue()).toBe("Ungesendeter Entwurf");
        expect(await page.evaluate("document.documentElement.scrollWidth <= 320")).toBe(true);
      } finally {
        await page.close();
      }
    },
  );
  it("stellt die Verlaufsansicht nach Reload nur im selben Dokument und Konto mit frischen Daten wieder her", async () => {
    let owner = "reload-alex";
    let documentUrl = "https://example.test/word/Pruefraum.docx";
    let entry = "Frage vor dem Neuladen";
    const page = await open("taskpane.html", false, "", "de-DE", undefined, async (p) => {
      await p.route("https://appsforoffice.microsoft.com/**", (route) =>
        route.fulfill({
          contentType: "text/javascript",
          body: `${wordOfficeScript("de-DE")}\nOffice.context.document.url = ${JSON.stringify(documentUrl)};`,
        }),
      );
      await p.route("**/api/auth/me", (route) =>
        route.fulfill({ json: { id: owner, name: "Alex", role: "editor" } }),
      );
      await p.route("**/api/me/klara/gespraech", (route) =>
        route.fulfill({
          json: {
            gespraech: {
              id: `gespraech-${owner}`,
              nachrichten: [{ id: "frage", von: "du", text: entry }],
            },
          },
        }),
      );
    });
    const history = page.locator("#mini-page-history");
    try {
      await choose(page, "history");
      await history.getByText(entry, { exact: true }).waitFor();
      await page.waitForFunction(
        "Object.keys(localStorage).some(k => k.startsWith('kw.word.view.'))",
      );
      const saved = await page.evaluate(
        "Object.entries(localStorage).filter(([k]) => k.startsWith('kw.word.view.'))",
      );
      expect(saved).toEqual([[expect.stringMatching(/^kw\.word\.view\.[0-9a-f]{64}$/), "history"]]);

      entry = "Vom Server neu gelesener Eintrag";
      await page.reload();
      await history.getByText(entry, { exact: true }).waitFor();
      expect(await history.getByText("Frage vor dem Neuladen").count()).toBe(0);

      documentUrl = "https://example.test/word/Zweites.docx";
      await page.evaluate(
        `Office.context.document.url = ${JSON.stringify(documentUrl)}; window.kwWordUi.paint()`,
      );
      await page.evaluate(
        "new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))",
      );
      await page.reload();
      await page.locator("#ask-input").waitFor();
      expect(await history.isVisible()).toBe(false);

      documentUrl = "https://example.test/word/Pruefraum.docx";
      await page.reload();
      await history.getByText(entry, { exact: true }).waitFor();
      owner = "reload-bea";
      entry = "Eigene Frage von Bea";
      await page.evaluate("checkSession()");
      await page.locator("#mini-feed").getByText(entry, { exact: true }).waitFor();
      expect(await history.isVisible()).toBe(false);
      expect(await page.getByText("Vom Server neu gelesener Eintrag").count()).toBe(0);
      await page.reload();
      await page.locator("#mini-feed").getByText(entry, { exact: true }).waitFor();
      expect(await history.isVisible()).toBe(false);

      owner = "reload-alex";
      entry = "Wieder im ersten Konto";
      await page.reload();
      await history.getByText(entry, { exact: true }).waitFor();
      await page.keyboard.press("Escape");
      await page.reload();
      await page.locator("#mini-feed").getByText(entry, { exact: true }).waitFor();
      expect(await history.isVisible()).toBe(false);
    } finally {
      await page.close();
    }
  });
  it.each([
    [
      "de",
      "de-DE",
      "Letzter Satzvergleich",
      "widersprochen",
      "Widerspricht der Quelle",
      "Die Schränke dürfen offen bleiben.",
    ],
    [
      "en",
      "en-US",
      "Latest sentence comparison",
      "bestaetigt",
      "Matches the source",
      "The cabinets must be locked.",
    ],
    [
      "nl",
      "nl-NL",
      "Laatste zinsvergelijking",
      "widersprochen",
      "In strijd met de bron",
      "De kasten mogen open blijven.",
    ],
  ] as const)(
    "findet den letzten authentischen Satzvergleich nach 104 normalen Fragen (%s)",
    async (sprache, host, heading, art, verdict, satz) => {
      const original = "Die Schränke sind abzuschließen.";
      const objekt = { koId: "schraenke", titel: "Schließdienst", fassung: 3 };
      const nachricht = (id: string, dokument: string) => ({
        id,
        von: "klara",
        modus: "ki",
        text: "Gespeicherte Antwort",
        quellen: [objekt.koId],
        ...(sprache === "en"
          ? {}
          : {
              quellenAngaben: [
                { ...objekt, titel: sprache === "nl" ? objekt.titel : "Anderer Titel" },
              ],
            }),
        satzvergleich: {
          art,
          sprache,
          dokument,
          belege: [
            {
              id: objekt.koId,
              fassung: 3,
              text: original,
              eindeutig: true,
              ...(sprache === "nl" ? {} : { titel: objekt.titel }),
            },
          ],
        },
      });
      const normale = (start: number, anzahl: number) =>
        Array.from({ length: anzahl }, (_, n) => [
          {
            id: `frage-${start + n}`,
            von: "du",
            modus: "frage",
            text: `Normale Frage ${start + n}`,
          },
          { id: `antwort-${start + n}`, von: "klara", modus: "manuell", text: verdict },
        ]).flat();
      const nachrichten = [
        nachricht("alter-vergleich", "Ein anderer Satz."),
        ...normale(0, 25),
        nachricht("letzter-vergleich", satz),
        ...normale(25, 104),
      ];
      let konto = "altes-konto";
      let darfLesen = true;
      let pause: Promise<void> | null = null;
      let freigeben: (() => void) | undefined;
      const page = await open("taskpane.html", false, "", host, undefined, async (p) => {
        await p.route("**/api/auth/me", (r) =>
          r.fulfill({ json: { id: konto, name: "Alex", role: "editor" } }),
        );
        await p.route("**/api/me/klara/gespraech", async (r) => {
          if (pause) await pause;
          return r.fulfill({
            status: darfLesen ? 200 : 403,
            json: { gespraech: konto === "altes-konto" ? { id: "verlauf-1", nachrichten } : null },
          });
        });
      });
      const finder = page.locator("#mini-latest-comparison");
      const history = page.locator("#mini-page-history");
      try {
        await finder.getByRole("heading", { name: heading }).waitFor();
        expect(await finder.getAttribute("data-view")).toBe("home");
        await page.reload();
        await finder.getByRole("heading", { name: verdict }).waitFor();
        expect(await finder.locator(".mini-latest-sentence").innerText()).toBe(satz);
        const input = page.locator("#ask-input");
        await input.fill("Unvollständiger Entwurf");
        await page.evaluate("window.kwWordUi.refreshProfile()");
        expect(await page.evaluate("document.activeElement?.id")).toBe("ask-input");
        expect(await input.inputValue()).toBe("Unvollständiger Entwurf");
        await choose(page, "history");
        await finder.locator(".mini-latest-source").waitFor();
        await page.reload();
        await finder.locator(".mini-latest-source").waitFor();
        await expect.poll(() => finder.getAttribute("data-view")).toBe("history");
        expect(await finder.getAttribute("data-comparison-message-id")).toBe("letzter-vergleich");
        expect(await finder.getAttribute("data-urteil")).toBe(art);
        expect(await finder.locator(".mini-latest-source").innerText()).toContain("Schließdienst");
        expect(await finder.locator(".mini-latest-version").innerText()).toBe("v3");
        expect(await finder.locator(".mini-latest-source > span").first().innerText()).toBe(
          objekt.titel,
        );
        await page.screenshot({ path: join(images, `word-letzter-satzvergleich-${sprache}.png`) });
        expect(await history.locator(".kw-vergleich").count()).toBe(2);
        await page.evaluate(
          "const v = document.querySelector('.mini-viewport'); v.scrollTop = v.scrollHeight",
        );
        const top = await page.locator(".mini-viewport").boundingBox();
        expect((await finder.boundingBox())!.y).toBeCloseTo(top!.y, 0);
        await finder.locator(".mini-latest-jump").click();
        expect(
          await page.evaluate(
            "document.activeElement?.closest('[data-message-id]')?.dataset.messageId",
          ),
        ).toBe("letzter-vergleich");
        const target = await history
          .locator('[data-message-id="letzter-vergleich"] .kw-vergleich')
          .boundingBox();
        const box = await finder.boundingBox();
        expect(target!.y).toBeGreaterThanOrEqual(box!.y + box!.height);
        expect(target!.y).toBeLessThan(top!.y + top!.height);
        await page.keyboard.press("Escape");
        await page.locator('button[data-mini-text="clear"]').click();
        expect(await finder.isVisible()).toBe(false);
        await choose(page, "history");
        await finder.getByRole("heading", { name: heading }).waitFor();
        const wach = page.waitForRequest((r) => r.url().endsWith("/api/me/klara/gespraech"));
        pause = new Promise((resolve) => {
          freigeben = resolve;
        });
        await page.evaluate(`for (const hidden of [true, false]) {
          Object.defineProperty(document, "hidden", { configurable: true, value: hidden });
          document.dispatchEvent(new Event("visibilitychange"));
        }`);
        await wach;
        expect(await finder.isVisible()).toBe(false);
        freigeben?.();
        pause = null;
        await finder.locator(".mini-latest-source").waitFor();
        await page.keyboard.press("Escape");
        expect(await finder.isVisible()).toBe(false);
        darfLesen = false;
        await choose(page, "history");
        await page.locator(".mini-status").waitFor();
        expect(await finder.isVisible()).toBe(false);
        expect(await page.locator("#mini-feed").innerText()).not.toContain(satz);
        darfLesen = true;
        konto = "anderes-konto";
        await page.evaluate(`for (const hidden of [true, false]) {
          Object.defineProperty(document, "hidden", { configurable: true, value: hidden });
          document.dispatchEvent(new Event("visibilitychange"));
        }`);
        await page.waitForFunction(
          "window.kwWordUi.account === 'anderes-konto' && !document.querySelector('.mini-rechecking')",
        );
        expect(await finder.locator("a").count()).toBe(0);
        expect(await page.evaluate("JSON.stringify(localStorage)")).not.toContain(satz);
      } finally {
        freigeben?.();
        await page.close();
      }
    },
  );
  it.each([
    ["de", "Stimmt das?", "Widerspricht der Quelle", "Originalstelle öffnen"],
    ["en", "Is this correct?", "Matches the source", "Open original passage"],
    ["nl", "Klopt dit?", "In strijd met de bron", "Oorspronkelijke passage openen"],
  ] as const)(
    "öffnet den gespeicherten Word-Satzvergleich aus seinem echten Antwortbeleg (%s)",
    async (sprache, frage, urteil, original) => {
      const repos = inMemoryRepos();
      const services = assembleServices(repos);
      const app = buildApp(services);
      await app.ready();
      const { leser, fremd, autor, ko, aussage } = await fachbereich(services, app);
      const api = anfrage(app, leser.token);
      const art = sprache === "en" ? "bestaetigt" : "widersprochen";
      const dokument = art === "bestaetigt" ? aussage : gastWlan;
      const reasoner = new Reasoner(
        new ModelProvider({
          name: "cloud:openai:test",
          complete: async () => JSON.stringify({ urteil: art, belege: `${aussage} [1]` }),
        }),
      );
      await reasoner.setTaskConfig(mitKiFreigabe({ global: "openai", perTask: {} }));
      const ask = new AskService({
        reasoner,
        koService: services.ko,
        gaps: repos.gaps,
        answerSnapshots: repos.answerSnapshots,
      });
      const aus = await ask.ask(frage, leser.id, sprache, {
        validatedOnly: true,
        dokumenttextFreigegeben: true,
        selection: dokument,
      });
      expect(aus.result.dokumentUrteil?.art).toBe(art);
      const beleg = (await repos.answerSnapshots.findRecord(aus.answerId!))?.wordPruefung;
      expect(beleg).toMatchObject({ art, sprache, stellen: [{ id: ko.id, fassung: 1 }] });
      expect(JSON.stringify(beleg)).not.toContain(dokument);
      expect(JSON.stringify(beleg)).not.toContain(aussage);
      const posts: Record<string, unknown>[] = [];
      const page = await open(
        "taskpane.html",
        false,
        "",
        "en-US",
        { paragraphs: [dokument], index: 0 },
        async (p) => {
          await p.route(/\/api\/me\/klara\/(gespraech|notizen)/, async (route) => {
            const r = route.request();
            const path = new URL(r.url()).pathname;
            const data = r.postDataJSON() ?? undefined;
            if (path.endsWith("/nachrichten")) posts.push(data);
            const res = await api(r.method() as "GET" | "POST" | "PUT", path, data);
            return route.fulfill({
              status: res.statusCode,
              contentType: "application/json",
              body: res.body,
            });
          });
          await p.route("**/sessions/*/execute", (route) => {
            expect(route.request().postDataJSON()).toMatchObject({
              locale: sprache,
              selection: dokument,
            });
            return route.fulfill({ json: { ...aus, absaetze: absatzBelege(aus.result) } });
          });
          await p.addInitScript(`(() => {
        window.addEventListener("load", () => {
          Object.assign(Office.EventType, { DialogMessageReceived: "message", DialogEventReceived: "closed" });
          Office.context.ui.displayDialogAsync = (url, _opts, done) => {
            window.pruefUrl = url;
            done({ status: "succeeded", value: { close() {}, addEventHandler: (event, handler) => {
              if (event === "message") window.zumVerlauf = () => handler({ origin: location.origin, message: "klarwerk.word.quelle.zurueck" });
            } } });
          };
        });
      })()`);
        },
      );
      try {
        await choose(page, "settings");
        await page.locator('#mini-data button[data-mini-text="consent"]').click();
        await page.locator('#mini-data button[data-mini-text="revoke"]').waitFor();
        await page.keyboard.press("Escape");
        await page.locator("#ask-input").fill(frage);
        await page.locator("#ask-btn").click();
        await page.locator(`#ask-vergleich[data-urteil="${art}"]`).waitFor();
        await expect
          .poll(
            async () =>
              (await api("GET", "/api/me/klara/gespraech")).json().gespraech?.letzterSchritt?.stand,
          )
          .toBe("beantwortet");
        expect(posts.at(-1)).toMatchObject({ wordPruefsatz: dokument, antwortId: aus.answerId });
        expect(posts.at(-1)).not.toHaveProperty("satzvergleich");
        expect(posts.at(-1)).not.toHaveProperty("quellenAngaben");
        const g = (await api("GET", "/api/me/klara/gespraech")).json().gespraech;
        const nachricht = g.nachrichten.at(-1);
        expect(nachricht).not.toHaveProperty("wordPruefsatz");
        expect(nachricht.satzvergleich).toMatchObject({
          art,
          dokument,
          belege: [{ text: aussage, id: ko.id, fassung: 1, titel: ko.title }],
        });
        const path = `/api/me/klara/gespraeche/${g.id}`;
        expect((await anfrage(app, fremd.token)("GET", path)).statusCode).toBe(404);
        // Changing the text or supplying a fabricated card cannot authenticate a comparison.
        const falsch = await api("POST", `${path}/nachrichten`, {
          ...posts.at(-1),
          wordPruefsatz: "Anderer Satz",
          satzvergleich: { ...nachricht.satzvergleich, art: "bestaetigt" },
        });
        expect(falsch.statusCode).toBe(201);
        expect(falsch.json().nachricht.satzvergleich).toBeUndefined();
        await services.ko.revise(
          ko.id,
          { title: "Later edition", statement: "A newer and different rule." },
          autor.id,
          {
            expectedVersion: 1,
          },
        );
        await choose(page, "history");
        await page.reload();
        const history = page.locator("#mini-page-history");
        const card = history.locator(".mini-klara").filter({ has: page.locator(".kw-vergleich") });
        await card.getByRole("heading", { name: urteil }).waitFor();
        expect(await card.locator(".kw-vergleich").getAttribute("lang")).toBe(sprache);
        expect(await card.locator(".kw-vergleich-symbol").textContent()).toBe(
          art === "bestaetigt" ? "✓" : "×",
        );
        expect(await card.locator("dd").first().innerText()).toBe(dokument);
        expect(await card.locator(".kw-vergleich-quelle dd").innerText()).toContain(aussage);
        expect(await card.locator("mark").allTextContents()).toEqual(
          art === "bestaetigt"
            ? [aussage.slice(0, -1), aussage.slice(0, -1)]
            : ["must provide", "not"],
        );
        const notiz = card.getByRole("button", { name: "Save as note" });
        expect(await notiz.isVisible()).toBe(false);
        await card.getByText("More actions", { exact: true }).click();
        expect(await notiz.isVisible()).toBe(true);
        const notizGespeichert = page.waitForResponse(
          (r) => r.url().endsWith("/notizen") && r.request().method() === "POST",
        );
        await notiz.click();
        const notizAntwort = await notizGespeichert;
        expect(notizAntwort.ok()).toBe(true);
        expect((await notizAntwort.json()).notiz.quelle).toEqual({
          gespraechId: g.id,
          nachrichtId: nachricht.id,
        });
        const link = card.getByRole("link", { name: original, exact: true });
        const href = new URL((await link.getAttribute("href"))!, origin);
        expect(href.pathname).toBe(`/wissen/${ko.id}`);
        expect(href.search).toBe("?fassung=1&ansicht=gespeichert");
        expect(new URLSearchParams(href.hash.slice(1)).get("zitat")).toBe(aussage);
        const finder = page.locator("#mini-latest-comparison");
        const kurzlink = finder.locator(".mini-latest-source");
        expect(await finder.getAttribute("data-comparison-message-id")).toBe(nachricht.id);
        expect(await kurzlink.locator("span").first().innerText()).toBe(ko.title);
        expect(await kurzlink.innerText()).not.toContain("Later edition");
        expect(await kurzlink.getAttribute("href")).toBe(href.href);
        await kurzlink.click();
        const kurzdialog = new URL(await page.evaluate("window.pruefUrl"));
        expect(kurzdialog.searchParams.get("ko")).toBe(ko.id);
        expect(kurzdialog.searchParams.get("fassung")).toBe("1");
        expect(kurzdialog.hash).toBe(href.hash);
        await page.evaluate("window.zumVerlauf()");
        expect(await page.evaluate("document.activeElement?.className")).toBe("mini-latest-source");
        await link.click();
        const dialog = new URL(await page.evaluate("window.pruefUrl"));
        expect(dialog.searchParams.get("ko")).toBe(ko.id);
        expect(dialog.hash).toBe(href.hash);
        await page.evaluate("window.zumVerlauf()");
        expect(await page.evaluate("document.activeElement?.href")).toBe(href.href);
        expect(await page.evaluate("window.__wordSelections")).toEqual([]);
        expect(await history.locator(".mini-klara .kw-vergleich").count()).toBe(1);
        expect(await history.getByText("A newer and different rule.").count()).toBe(0);
        await api("PUT", `${path}/einwilligung`, { erteilt: false });
        expect((await api("POST", `${path}/nachrichten`, posts.at(-1))).statusCode).toBe(409);
        await services.ko.delete(ko.id, autor.id, { forceTrash: true });
        await page.reload();
        await history.locator(".mini-klara").first().waitFor();
        expect(await finder.isVisible()).toBe(false);
        expect(await finder.textContent()).toBe("");
        expect(
          await history.locator(".kw-vergleich, .mini-klara a, .mini-answer-actions").count(),
        ).toBe(0);
        expect(await history.innerText()).not.toContain(dokument);
        expect(await history.innerText()).not.toContain(aussage);
      } finally {
        await page.close();
        await app.close();
      }
    },
  );
  it("bewahrt den offenen Vergleich und rekonstruiert aus altem Antworttext kein Urteil", async () => {
    const repos = inMemoryRepos();
    const services = assembleServices(repos);
    const app = buildApp(services);
    await app.ready();
    const { leser, aussage } = await fachbereich(services, app);
    const api = anfrage(app, leser.token);
    const reasoner = new Reasoner(
      new ModelProvider({
        name: "cloud:openai:test",
        complete: async () => JSON.stringify({ urteil: "offen", belege: "" }),
      }),
    );
    await reasoner.setTaskConfig(mitKiFreigabe({ global: "openai", perTask: {} }));
    const ask = new AskService({
      reasoner,
      koService: services.ko,
      gaps: repos.gaps,
      answerSnapshots: repos.answerSnapshots,
    });
    const antwort = await ask.ask("Klopt dit?", leser.id, "nl", {
      validatedOnly: true,
      dokumenttextFreigegeben: true,
      selection: aussage,
    });
    // Identical document/source text cannot replace the actual abstention.
    expect(antwort.result.answered).toBe(false);
    const objektbezug = { pfad: "/word-addin/taskpane.html", seitenName: "Word", objekt: "Word" };
    const g = await api("POST", "/api/me/klara/gespraeche", { objektbezug });
    const path = `/api/me/klara/gespraeche/${g.json().gespraech.id}`;
    const alt = {
      von: "klara",
      modus: "ohne_ki",
      antwortId: antwort.answerId,
      text: "Matches the source",
      objektbezug,
      quellen: [],
      lesesprache: "nl",
    };
    expect(
      (await api("POST", `${path}/nachrichten`, { ...alt, wordPruefsatz: aussage })).statusCode,
    ).toBe(409);
    await api("PUT", `${path}/einwilligung`, { erteilt: true });
    const gespeichert = await api("POST", `${path}/nachrichten`, {
      ...alt,
      wordPruefsatz: aussage,
    });
    expect(gespeichert.json().nachricht.satzvergleich).toEqual({
      art: "offen",
      dokument: aussage,
      sprache: "nl",
      belege: [],
    });
    const bestand = await api("POST", `${path}/nachrichten`, {
      ...alt,
      satzvergleich: { art: "bestaetigt", dokument: aussage },
    });
    expect(bestand.json().nachricht.satzvergleich).toBeUndefined();
    const page = await open("taskpane.html", false, "", "en-US", undefined, async (p) => {
      await p.route("**/api/me/klara/gespraech", async (r) =>
        r.fulfill({ json: (await api("GET", "/api/me/klara/gespraech")).json() }),
      );
    });
    try {
      await choose(page, "history");
      const history = page.locator("#mini-page-history");
      const karte = history.locator(".kw-vergleich");
      await karte.getByRole("heading", { name: "Onvoldoende bewijs" }).waitFor();
      expect(await karte.locator(".kw-vergleich-symbol").textContent()).toBe("?");
      expect(await karte.locator("dd").innerText()).toBe(aussage);
      expect(await karte.locator("mark, a").count()).toBe(0);
      const finder = page.locator("#mini-latest-comparison");
      await finder.getByRole("heading", { name: "Onvoldoende bewijs" }).waitFor();
      expect(await finder.locator(".mini-latest-sentence").innerText()).toBe(aussage);
      expect(await finder.locator("a").count()).toBe(0);
      expect(await history.locator(".mini-answer-actions").count()).toBe(0);
      expect(await history.locator(".mini-klara").last().locator(".kw-vergleich").count()).toBe(0);
    } finally {
      await page.close();
      await app.close();
    }
  });
  it("persönlicher Verlauf benutzt den echten Drahtvertrag; neues Gespräch erhält den Entwurf", async () => {
    const page = await open();
    try {
      await choose(page, "settings");
      await page
        .getByRole("button", { name: "Gespräch auf diesem Konto speichern", exact: true })
        .click();
      await page
        .getByRole("button", { name: "Gesprächsspeicherung widerrufen", exact: true })
        .waitFor();
      expect(consent).toBe(true);
      await page.keyboard.press("Escape");
      await page.locator("#ask-input").fill("Was gilt bei Wartung?");
      await page.locator("#ask-btn").click();
      await page.waitForFunction(
        "document.querySelector('#ask-btn').className.indexOf('laeuft') < 0 && !document.querySelector('#ask-input').disabled",
      );
      expect(calls.some((call) => call.path.endsWith("/execute"))).toBe(true);
      await page.locator("#ask-input").fill("Nächste Frage als Entwurf");
      await choose(page, "history");
      await page
        .locator("#mini-page-history")
        .getByText("Was gilt bei Wartung?", { exact: true })
        .waitFor();
      await page
        .locator("#mini-page-history")
        .getByText("Wartung nur bei Stillstand.", { exact: true })
        .waitFor();
      await page.keyboard.press("Escape");
      await choose(page, "new");
      await page.getByRole("button", { name: "Beginnen", exact: true }).click();
      await page.locator("#ask-input").waitFor({ state: "visible" });
      expect(await page.locator("#ask-input").inputValue()).toBe("Nächste Frage als Entwurf");
      expect(
        calls.some((call) => call.path.endsWith("/nachrichten") && call.body.modus === "frage"),
      ).toBe(true);
      await page.screenshot({ path: join(images, "word-final-320-hell.png") });
    } finally {
      await page.close();
    }
  });
  it.each([
    [
      "de",
      "Muss ich am Nordkai auch beim Schleifen von Hand im Freien eine Schutzbrille tragen?",
      "Was die Quelle belegt",
      "Originalstelle öffnen",
      "Fachperson fragen",
    ],
    [
      "en",
      "Do I need safety goggles at Nordkai when grinding by hand outdoors?",
      "What the source establishes",
      "Open original passage",
      "Ask a specialist",
    ],
    [
      "nl",
      "Moet ik op de Nordkai ook buiten een veiligheidsbril dragen als ik met de hand slijp?",
      "Wat de bron bevestigt",
      "Oorspronkelijke passage openen",
      "Vraag een deskundige",
    ],
  ] as const)(
    "speichert eine offene Frage am echten Gesprächsserver und öffnet sie wieder (%s)",
    async (sprache, frage, reichweite, original, fachperson) => {
      const repos = inMemoryRepos();
      const services = assembleServices(repos);
      const app = buildApp(services);
      await app.ready();
      const kontodaten = (name: string) => ({
        name,
        email: `${name}@verlauf.test`,
        password: "NurImLokalenTest",
      });
      const autor = await services.auth.register(kontodaten("redaktion"));
      const konto = await services.auth.register(kontodaten("fachbereich"));
      await services.auth.approveUser(konto.id, autor.id);
      const verwaltung = anfrage(app, (await services.auth.login(kontodaten("redaktion"))).token);
      const leser = anfrage(app, (await services.auth.login(kontodaten("fachbereich"))).token);
      const satz =
        "In der Schleiferei am Nordkai ist beim Arbeiten an den Maschinen eine Schutzbrille zu tragen.";
      const ko = await services.ko.create({
        title: "Schleiferei am Nordkai",
        statement: satz,
        category: "Betrieb",
        type: "technik",
        author: autor.id,
        confidentiality: "intern",
      });
      await services.ko.setValidationState(ko.id, { trust: 90, status: "validiert" });
      const reasoner = new Reasoner(
        new ModelProvider({
          name: "cloud:openai:test",
          complete: async (_system, input) => {
            if (input === frage)
              return JSON.stringify({ terms: ["Schutzbrille", "Schleiferei", "Nordkai"] });
            const stelle = input
              .split("\n")
              .find((zeile) => zeile.endsWith(`| ${satz}`))
              ?.split(" | ")[0];
            return JSON.stringify({ stellen: [], bedingungen: [], themenstelle: stelle });
          },
        }),
      );
      await reasoner.setTaskConfig(mitKiFreigabe({ global: "openai", perTask: {} }));
      const ask = new AskService({
        reasoner,
        koService: services.ko,
        gaps: repos.gaps,
        answerSnapshots: repos.answerSnapshots,
      });
      const aus = await ask.ask(
        frage,
        konto.id,
        sprache,
        { validatedOnly: true, titelfrageMitModell: true },
        (objekt) => objekt.id === ko.id,
      );
      expect(aus.result.answered).toBe(false);
      expect(aus.pruefrahmen?.themenquelle).toMatchObject({
        id: ko.id,
        fassung: 1,
        originalstelle: satz,
      });
      if (!aus.gap || !aus.answerId) throw new Error("Offene Frage ohne eigenen Antwortbeleg");
      const id = aus.gap.id;
      const seitenSprache = sprache === "en" ? "de-DE" : "en-US";
      const posts: Record<string, unknown>[] = [];
      let anfangsabfrage: Promise<void> | undefined;
      let eintreffenLassen: (() => void) | undefined;
      const page = await open(
        "taskpane.html",
        false,
        "",
        seitenSprache,
        { paragraphs: [""], index: 0 },
        async (p) => {
          await p.route("**/api/me/klara/gespraech**", async (route) => {
            const r = route.request();
            const method = r.method() as "GET" | "PUT" | "POST" | "DELETE";
            const path = new URL(r.url()).pathname;
            const data = r.postDataJSON() ?? undefined;
            if (path.endsWith("/nachrichten")) posts.push(data);
            const antwort = await leser(method, path, data);
            if (method === "GET" && path === "/api/me/klara/gespraech") await anfangsabfrage;
            return route.fulfill({
              status: antwort.statusCode,
              contentType: "application/json",
              body: antwort.body,
            });
          });
          await p.route("**/sessions/*/execute", (route) => {
            expect(route.request().postDataJSON().locale).toBe(sprache);
            return route.fulfill({ json: aus });
          });
        },
      );
      try {
        const fragen = async () => {
          await page.locator("#ask-input").fill(frage);
          await page.locator("#ask-btn").click();
          await page.locator("#ask-gap-block").waitFor();
        };
        await fragen();
        expect(posts).toHaveLength(0);
        await choose(page, "settings");
        await page.locator('#mini-data button[data-mini-text="consent"]').click();
        await page.locator('#mini-data button[data-mini-text="revoke"]').waitFor();
        anfangsabfrage = new Promise((resolve) => {
          eintreffenLassen = resolve;
        });
        await page.reload();
        await fragen();
        expect(await page.evaluate("window.kwWordUi.conversationId")).toBeNull();
        expect(posts).toHaveLength(0);
        const abgelegt = page.waitForResponse(
          (r) => r.url().endsWith("/nachrichten") && r.request().postDataJSON()?.von === "klara",
          { timeout: 3500 },
        );
        eintreffenLassen?.();
        const echo = await abgelegt;
        const antwortStatus = echo.status();
        const fehlermeldung = echo.ok() ? undefined : await echo.text();
        if (echo.ok()) {
          await expect
            .poll(
              async () =>
                (await leser("GET", "/api/me/klara/gespraech")).json().gespraech?.letzterSchritt
                  ?.stand,
            )
            .toBe("beantwortet");
        }
        await page.reload();
        await page.locator("#mini-feed .mini-du").waitFor();
        expect(antwortStatus, fehlermeldung).toBe(201);
        expect(posts.at(-1)).toMatchObject({
          antwortId: aus.answerId,
          lueckeId: id,
          modus: "ohne_ki",
          quellen: [],
          lesesprache: sprache,
        });
        expect(posts.at(-1)?.text).toBeTruthy();
        expect(posts.at(-1)).not.toHaveProperty("themenquelle");
        for (const selector of ["#mini-feed", "#mini-page-history"]) {
          if (selector.endsWith("history")) await choose(page, "history");
          const antwort = page.locator(`${selector} .mini-klara`);
          await antwort.getByText(reichweite, { exact: true }).waitFor();
          expect(await antwort.locator("blockquote").innerText()).toBe(satz);
          const href = new URL(
            (await antwort
              .getByRole("link", { name: new RegExp(original) })
              .getAttribute("href")) ?? "",
            origin,
          );
          expect(href.pathname).toBe(`/wissen/${ko.id}`);
          expect(href.searchParams.get("fassung")).toBe("1");
          expect(href.searchParams.get("ansicht")).toBe("gespeichert");
          expect(new URLSearchParams(href.hash.slice(1)).get("zitat")).toBe(satz);
          const weg = new URL(
            (await antwort.getByRole("link", { name: fachperson }).getAttribute("href")) ?? "",
            origin,
          );
          expect(weg.pathname).toBe(`/luecke/${id}`);
          expect(await antwort.innerText()).not.toContain("keine_belegte_antwort");
        }
        expect((await leser("GET", `/api/kos/${ko.id}?belegfassung=1`)).statusCode).toBe(200);
        expect((await leser("GET", `/api/gaps/${id}/vorgang`)).statusCode).toBe(200);
        const privat = await verwaltung("POST", "/api/spaces", {
          name: "Prüfraum",
          zweck: "Schulung",
          verantwortlich: autor.id,
          zugang: "mitglieder",
          mitglieder: [],
          ansichten: [],
        });
        expect(privat.statusCode, privat.body).toBe(201);
        await services.ko.setLeadingSpace(ko.id, privat.json().id, autor.id, null);
        expect((await leser("GET", `/api/kos/${ko.id}`)).statusCode).toBe(404);
        await page.reload();
        for (const selector of ["#mini-page-history", "#mini-feed"]) {
          if (selector === "#mini-feed") await page.keyboard.press("Escape");
          const jetzt = page.locator(`${selector} .mini-klara`);
          await jetzt.waitFor();
          expect(await jetzt.locator("a").count()).toBe(0);
          expect(await jetzt.innerText()).not.toContain(satz);
          expect(await jetzt.innerText()).not.toContain("inhalt_nicht_verfuegbar");
        }
      } finally {
        eintreffenLassen?.();
        await page.close();
        await app.close();
      }
    },
  );
  it.each(["ohne Einwilligung", "Kontowechsel", "Lesefehler"] as const)(
    "Schnellstart wartet auf den eigenen Verlauf und speichert bei %s nichts",
    async (fall) => {
      const wechsel = fall === "Kontowechsel";
      const alt = {
        id: "erstes-gespraech",
        einwilligungAm: wechsel ? "2026-01-03T08:00:00Z" : null,
        nachrichten: [],
      };
      const neu = { ...alt, id: "anderes-gespraech" };
      const schreibvorgaenge: string[] = [];
      let einlass!: () => void;
      const gesperrt = new Promise<void>((resolve) => {
        einlass = resolve;
      });
      let neuesKonto = false;
      const page = await open("taskpane.html", false, "", "de-DE", undefined, async (p) => {
        await p.route("**/api/me/klara/gespraech", async (route) => {
          if (neuesKonto) return route.fulfill({ json: { gespraech: neu } });
          await gesperrt;
          return fall === "Lesefehler"
            ? route.fulfill({ status: 503, json: { message: "Dienst derzeit nicht erreichbar" } })
            : route.fulfill({ json: { gespraech: alt } });
        });
        p.on("request", (r) => {
          if (r.method() !== "GET" && new URL(r.url()).pathname.includes("/api/me/klara/gespraech"))
            schreibvorgaenge.push(new URL(r.url()).pathname);
        });
      });
      try {
        await page.locator("#ask-input").fill("Was gilt bei der Wartung?");
        await page.locator("#ask-btn").click();
        await page.locator("#ask-answer-block").waitFor();
        expect(await page.evaluate("window.kwWordUi.conversationId")).toBeNull();
        if (wechsel) {
          neuesKonto = true;
          await page.route("**/api/auth/me", (route) =>
            route.fulfill({ json: { id: "anderes-konto", name: "Leserin", role: "viewer" } }),
          );
          await page.evaluate("checkSession()");
          await page.waitForFunction("window.kwWordUi.conversationId === 'anderes-gespraech'");
        }
        const gelesen = page.waitForResponse(
          (response) => new URL(response.url()).pathname === "/api/me/klara/gespraech",
        );
        einlass();
        await (await gelesen).finished();
        // Der Netzwerkabschluss selbst liegt vor der Verarbeitung im Seitenleisten-Skript.
        await page.evaluate(
          "new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))",
        );
        expect(await page.evaluate("window.kwWordUi.conversationId")).toBe(
          wechsel ? neu.id : fall === "Lesefehler" ? null : alt.id,
        );
        expect(schreibvorgaenge).toEqual([]);
      } finally {
        einlass();
        await page.close();
      }
    },
  );
  it("Clear leert Entwurf, Antwort, Quellen und Lücke direkt im Word-Fenster; der Verlauf bleibt abrufbar", async () => {
    conversation = null;
    const page = await open();
    try {
      await choose(page, "settings");
      await page.getByRole("button", { name: "Gespräch auf diesem Konto speichern" }).click();
      await page.getByRole("button", { name: "Gesprächsspeicherung widerrufen" }).waitFor();
      await page.getByRole("button", { name: "English", exact: true }).click();
      await page.keyboard.press("Escape");
      const clear = page.getByRole("button", { name: "Clear", exact: true });
      const input = page.locator("#ask-input");
      await input.fill("First saved question");
      await page.locator("#ask-btn").click();
      await page.locator("#ask-answer-block").waitFor();
      await page.waitForFunction("currentAskSourcesResolved === true");
      await input.fill("Unsent draft");
      await clear.click();
      expect(await input.inputValue()).toBe("");
      expect(await page.evaluate("document.activeElement.id")).toBe("ask-input");
      expect(await page.locator("#ask-answer-block").isVisible()).toBe(false);
      expect(await page.locator("#ask-sources").textContent()).toBe("");
      expect(await page.locator("#mini-feed").textContent()).toBe("");
      expect(await page.evaluate("currentAskOutcome")).toBe(null);
      expect(await page.evaluate("document.documentElement.lang")).toBe("en");
      await choose(page, "history");
      await page.locator("#mini-page-history").getByText("First saved question").waitFor();
      await page.keyboard.press("Escape");
      await page.route("**/execute", (route) =>
        route.fulfill({ json: { result: { answered: false, sources: [] } } }),
      );
      await input.fill("Next question, same selection");
      const request = page.waitForRequest((r) => r.url().endsWith("/execute"));
      await page.locator("#ask-btn").click();
      expect((await request).postDataJSON().selection).toBe("Fiktive Wartung");
      await page.locator("#ask-gap-block").waitFor();
      expect(await page.locator("#mini-feed").textContent()).toBe("");
      await clear.click();
      expect(await page.locator("#ask-gap-block").isVisible()).toBe(false);
      expect(await input.inputValue()).toBe("");
      expect(await page.evaluate("window.__wordWrites")).toEqual([]);
      expect(consent).toBe(true);
    } finally {
      await page.close();
      conversation = null;
    }
  });
  it("Leeren während einer laufenden Frage hält auch nach ihrem Rücklauf das Feld frei", async () => {
    const page = await open();
    try {
      let release!: () => void;
      const held = new Promise<void>((resolve) => {
        release = resolve;
      });
      await page.route("**/execute", async (route) => {
        await held;
        await route.fulfill({ json: { result: { answered: false, sources: [] } } });
      });
      const request = page.waitForRequest((r) => r.url().endsWith("/execute"));
      await page.locator("#ask-input").fill("Fiktive langsame Frage");
      await page.locator("#ask-btn").click();
      await request;
      const finished = page.waitForEvent("requestfailed", (r) => r.url().endsWith("/execute"));
      await page.getByRole("button", { name: "Leeren", exact: true }).click();
      release();
      await finished;
      expect(await page.locator("#ask-gap-block").isVisible()).toBe(false);
      expect(await page.locator("#ask-input").inputValue()).toBe("");
      expect(await page.locator("#ask-input").isEnabled()).toBe(true);
      expect(await page.locator("#mini-active").isVisible()).toBe(false);
    } finally {
      await page.close();
    }
  });
  it("Word gleicht beim erneuten Öffnen der Einstellungen den Stand ab und erhält die angefangene Frage", async () => {
    const geladen = "1.0.0.29";
    let angeboten: string | null = geladen;
    let freigeben = () => {};
    let server = Promise.resolve();
    let seitenabrufe = 0;
    const page = await open("taskpane.html", false, "", "en-GB", undefined, async (tab) => {
      await tab.route("**/word-addin/taskpane.html*", async (route) => {
        if (route.request().method() === "HEAD") {
          const stand = angeboten;
          await server;
          return route.fulfill({
            status: stand ? 200 : 503,
            headers: stand ? { "x-kw-available-version": stand } : {},
          });
        }
        seitenabrufe++;
        return route.fulfill({
          contentType: "text/html",
          body: readFileSync(join(folder, "taskpane.html"), "utf8").replaceAll(
            "__KW_FASSUNG__",
            geladen,
          ),
        });
      });
    });
    try {
      const eingabe = page.locator("#ask-input");
      const fassung = page.locator("#kw-fassung");
      const wechseln = page.locator("#kw-fassung-btn");
      const frage = "Is isolation required for maintenance?";
      await page.setViewportSize({ width: 440, height: 660 });
      await eingabe.fill(frage);
      await choose(page, "settings");
      await fassung.filter({ hasText: "1.0.0.29 · up to date" }).waitFor();
      await page.locator(".mini-back").click();

      angeboten = "1.0.0.30";
      server = new Promise<void>((resolve) => {
        freigeben = resolve;
      });
      await choose(page, "settings");
      expect(await fassung.innerText()).toContain("checking for updates");
      expect(await wechseln.isVisible()).toBe(false);
      freigeben();
      await fassung
        .filter({ hasText: "1.0.0.29 · new version 1.0.0.30 available" })
        .waitFor({ timeout: 3_000 });
      expect(await wechseln.isVisible()).toBe(true);
      expect(await page.getByRole("button", { name: "Reload", exact: true }).count()).toBe(1);
      await page.locator('html[data-farbwelt="fjord"]').waitFor({ state: "attached" });
      const bildschirm = await page.context().newCDPSession(page);
      await bildschirm.send("Emulation.setDeviceMetricsOverride", {
        width: 440,
        height: 225,
        deviceScaleFactor: 2,
        mobile: false,
      });
      await page.evaluate(
        'document.getElementById("kw-fassung").scrollIntoView({ block: "start" })',
      );
      const aufnahme = await bildschirm.send("Page.captureScreenshot", { fromSurface: true });
      writeFileSync(join(images, "word-update-settings.png"), Buffer.from(aufnahme.data, "base64"));
      await bildschirm.send("Emulation.clearDeviceMetricsOverride");
      await bildschirm.detach();
      await page.locator(".mini-back").click();
      expect(await eingabe.inputValue()).toBe(frage);

      angeboten = null;
      await choose(page, "settings");
      await fassung.filter({ hasText: "comparison not possible" }).waitFor({ timeout: 3_000 });
      expect(await wechseln.isVisible()).toBe(false);
      await page.locator(".mini-back").click();
      expect(await eingabe.inputValue()).toBe(frage);
      expect(seitenabrufe).toBe(1);
    } finally {
      freigeben();
      await page.close();
    }
  });
  it("Word zeigt die Modellantwort nach mehr als fünfzehn Sekunden mit ihrem Beleg", async () => {
    const page = await open();
    try {
      await page.route("**/execute", async (route) => {
        await new Promise<void>((resolve) => setTimeout(resolve, 17_000));
        await route.fulfill({
          json: {
            result: {
              answered: true,
              answer: "Wartung nur bei Stillstand.",
              sources: ["source-ui"],
              citedSources: ["source-ui"],
            },
          },
        });
      });
      await page.locator("#ask-input").fill("Wann darf ich die Wartung durchführen?");
      const request = page.waitForRequest((req) => req.url().endsWith("/execute"));
      await page.locator("#ask-btn").click();
      const sent = await request;
      expect(sent.postDataJSON().mode).toBe("retrieval-only");
      await page.locator("#ask-answer-block").waitFor({ timeout: 23_000 });
      expect(await page.locator("#ask-answer-edit").inputValue()).toBe(
        "Wartung nur bei Stillstand.",
      );
      expect(await page.locator("#ask-answer-block").innerText()).toContain("Wartungsquelle");
      expect(await page.locator("#ask-input").isEnabled()).toBe(true);
    } finally {
      await page.close();
    }
  }, 30_000);

  it.each(["Stopp", "Gesamtfrist"])(
    "Word beendet eine lange Modellfrage durch %s ohne zweiten Versand",
    async (ende) => {
      const page = await open();
      let fertig!: () => void;
      const warten = new Promise<void>((resolve) => {
        fertig = resolve;
      });
      const auswahlzeit = ende === "Gesamtfrist" ? 3_000 : 0;
      let anfragen = 0;
      try {
        await page.clock.install();
        if (auswahlzeit) {
          // Erst nach drei Sekunden liefert Word den beim Absenden markierten Text.
          await page.evaluate(`{
          const lesen = Word.run.bind(Word);
          Word.run = (...args) => {
            Word.run = lesen;
            return new Promise(resolve => setTimeout(resolve, ${auswahlzeit})).then(() => lesen(...args));
          };
        }`);
        }
        await page.route("**/execute", async (route) => {
          anfragen++;
          await warten;
          await route.fulfill({
            json: { result: { answered: true, answer: "Verspätet", sources: ["source-ui"] } },
          });
        });
        await page.locator("#ask-input").fill("Welche Regel gilt bei der Wartung?");
        const sent = page.waitForRequest((req) => req.url().endsWith("/execute"));
        await page.locator("#ask-btn").click();
        if (auswahlzeit) await page.clock.fastForward(auswahlzeit);
        const request = await sent;
        expect(request.postDataJSON().selection).toBe("Fiktive Wartung");
        await page.clock.fastForward(ende === "Stopp" ? 18_000 : 89_000 - auswahlzeit);
        expect(await page.locator("#ask-input").isDisabled()).toBe(true);
        const abbruch = page.waitForEvent("requestfailed", (req) => req === request);
        if (ende === "Stopp") {
          await choose(page, "functions");
          await page
            .locator("#mini-active")
            .getByRole("button", { name: "Stopp", exact: true })
            .click();
          await page.keyboard.press("Escape");
        } else {
          await page.clock.fastForward(1_100);
        }
        await abbruch;
        fertig();
        if (ende === "Gesamtfrist") {
          await page.locator("#ask-status").waitFor();
          expect(await page.locator("#ask-status").innerText()).toContain("Zeitüberschreitung");
        }
        expect(await page.locator("#ask-input").isEnabled()).toBe(true);
        expect(await page.locator("#ask-answer-block").isVisible()).toBe(false);
        expect(anfragen).toBe(1);
      } finally {
        fertig();
        await page.close();
      }
    },
  );

  it("aktiver Frageabbruch bleibt im Menü erreichbar und verwirft den verspäteten Rücklauf", async () => {
    const page = await open();
    try {
      slowAnswer = true;
      await page.locator("#ask-input").fill("Fiktive langsame Frage");
      await page.locator("#ask-btn").click();
      await page
        .locator("#mini-active")
        .getByRole("button", { name: "Stopp", exact: true })
        .waitFor();
      await choose(page, "functions");
      await page
        .locator("#mini-active")
        .getByRole("button", { name: "Stopp", exact: true })
        .click();
      await page.waitForTimeout(1000);
      await page.keyboard.press("Escape");
      expect(await page.locator("#ask-input").inputValue()).toBe("Fiktive langsame Frage");
      expect(await page.locator("#ask-answer-block").isVisible()).toBe(false);
    } finally {
      slowAnswer = false;
      await page.close();
    }
  });
  it("Begleitung nutzt denselben kompakten Menü-/Ablageweg und erhält Dokumentkontrollen", async () => {
    const page = await open("begleitung.html", true);
    try {
      await page.locator("#kw-frage").fill("Entwurf aus der Begleitung");
      await page.screenshot({ path: join(images, "begleitung-320-dunkel.png") });
      expect(await page.evaluate("document.documentElement.scrollWidth <= 320")).toBe(true);
      await choose(page, "functions");
      await page.getByRole("button", { name: "Notizen", exact: true }).click();
      await page.getByText("Fiktive Notiz", { exact: true }).waitFor();
      await page.keyboard.press("Escape");
      await page.locator("#mini-context").click();
      expect(await page.locator("#kw-zustimmen-knopf").isVisible()).toBe(true);
      expect(await page.locator("#kw-vertraulichkeit").isVisible()).toBe(true);
      await page.keyboard.press("Escape");
      expect(await page.locator("#kw-frage").inputValue()).toBe("Entwurf aus der Begleitung");
    } finally {
      await page.close();
    }
  });

  it.each([
    ["", "de", "Teamassistenten", "Assistenten fragen"],
    ["Excel", "en", "Team assistants", "Ask assistant"],
    ["PowerPoint", "nl", "Teamassistenten", "Vraag het de assistent"],
  ] as const)(
    "öffnet die geprüfte Teamfassung im Host %s (%s)",
    async (host, lang, liste, fragen) => {
      const page = await open("taskpane.html", false, host, lang);
      const services = buildServices();
      const app = buildApp(services);
      try {
        const f = await fachbereich(services, app);
        const autor = anfrage(app, f.autor.token);
        const leser = anfrage(app, f.leser.token);
        const pruefung = await autor("POST", `${f.pfad}/pruefen`, { revision: 1, sprache: lang });
        expect(pruefung.json().pruefung.bestanden).toBe(true);
        const freigabe = await autor("POST", `${f.pfad}/freigeben`, {
          revision: pruefung.json().revision,
          version: 1,
        });
        expect(freigabe.statusCode, freigabe.body).toBe(200);
        const quelle = await services.ko.get(f.ko.id);
        if (!quelle) throw new Error("Prüfquelle fehlt");
        let body: unknown;
        await page.route(/\/api\/(?:office\/)?teamassistenten(?:\/|$)/, async (route) => {
          const req = route.request();
          const path = new URL(req.url()).pathname;
          const method = req.method();
          if (method !== "GET" && method !== "POST") throw new Error(method);
          const data = method === "GET" ? undefined : req.postDataJSON();
          if (data) body = data;
          const r = await leser(method, path, data);
          return route.fulfill({
            status: r.statusCode,
            contentType: "application/json",
            body: r.body,
          });
        });
        await choose(page, "functions");
        const workflowLink = page.locator('a[href="/teamworkflows"]');
        const workflowLabel = {
          de: "Teamworkflows in Klarwerk öffnen",
          en: "Open team workflows in Klarwerk",
          nl: "Teamworkflows openen in Klarwerk",
        }[lang];
        expect(await workflowLink.innerText()).toBe(workflowLabel);
        expect(await workflowLink.getAttribute("rel")).toContain("noopener");
        const auf = page.waitForEvent("popup");
        await workflowLink.press("Enter");
        const arbeitsplatz = await auf;
        await arbeitsplatz.waitForURL(new URL("/teamworkflows", origin).href);
        await arbeitsplatz.close();
        await page.getByRole("button", { name: liste, exact: true }).click();
        const bereich = page.locator("#mini-page-teamAssistants");
        await bereich.getByRole("combobox").waitFor();
        expect(await bereich.getByRole("option").allTextContents()).toEqual([
          `${f.definition.name} · ${f.team.name} · v1`,
        ]);
        const sende = bereich.getByRole("button", { name: fragen });
        expect(await sende.isDisabled()).toBe(true);
        await bereich.getByRole("textbox").fill(f.aussage);
        await sende.press("Enter");
        const link = bereich.getByRole("link", { name: `${quelle.title} · v${quelle.version}` });
        await link.waitFor();
        expect(await bereich.innerText()).toContain(f.aussage);
        expect(body).toEqual({ frage: f.aussage, version: 1, sprache: lang });
        const fund = new URL((await link.getAttribute("href")) ?? "", origin);
        expect(fund.pathname).toBe(`/wissen/${quelle.id}`);
        expect(fund.searchParams.get("fassung")).toBe(String(quelle.version));
        expect(fund.searchParams.get("stelle")).toBeTruthy();
        const ende = await autor("POST", `${f.pfad}/zurueckziehen`, {
          revision: freigabe.json().revision,
        });
        expect(ende.statusCode, ende.body).toBe(200);
        await sende.click();
        await bereich.getByRole("button").last().waitFor();
        await bereich.getByRole("link").waitFor({ state: "detached" });
        await bereich.getByRole("button").click();
        expect(await bereich.getByRole("combobox").count()).toBe(0);
      } finally {
        await page.close();
        await app.close();
      }
    },
  );

  it.each(["Excel", "PowerPoint"])(
    "Einbettung %s: Entwurf, Auswahl und Rückgabe bleiben erreichbar",
    async (host) => {
      const page = await open("taskpane.html", true, host);
      try {
        await page.locator("#frage-text").fill("Nicht gesendete Office-Frage");
        await page.screenshot({ path: join(images, `${host.toLowerCase()}-320-dunkel.png`) });
        expect(await page.evaluate("document.documentElement.scrollWidth <= 320")).toBe(true);
        expect(await page.locator("#mini-context").innerText()).toContain(host);
        const before = await page.evaluate("window.__officeReads");
        await choose(page, "functions");
        await page.getByRole("button", { name: "Markierung", exact: true }).click();
        await page.locator("#kontext-lesen").click();
        await page.waitForFunction(`window.__officeReads > ${before}`);
        await page.locator("#kontext-details > summary").click();
        await page.waitForFunction(
          "document.getElementById('kontext-text').textContent.includes('Fiktiv')",
        );
        const context = await page.locator("#kontext-text").innerText();
        expect(context).toContain("Fiktiv");
        await page.keyboard.press("Escape");
        await choose(page, "functions");
        await page.getByRole("button", { name: "Ins Dokument übernehmen", exact: true }).click();
        if (host === "Excel") {
          await page.locator("#summe-vorbereiten").click();
          await page.locator("#plan").waitFor({ state: "visible" });
          expect(await page.locator("#plan-ausfuehren").isEnabled()).toBe(true);
          expect(await page.evaluate("window.__wordWrites.length")).toBe(0);
          await page.locator("#plan-verwerfen").click();
          expect(await page.locator("#plan").isVisible()).toBe(false);
        } else {
          expect(await page.locator("#formtext-vorbereiten").isVisible()).toBe(true);
        }
        await page.keyboard.press("Escape");
        expect(await page.locator("#frage-text").inputValue()).toBe("Nicht gesendete Office-Frage");
      } finally {
        await page.close();
      }
    },
  );

  it("Notizentwurf bleibt beim Wechsel zwischen Gespräch und Funktionen erhalten", async () => {
    const page = await open();
    try {
      await choose(page, "functions");
      await page.getByRole("button", { name: "Notizen", exact: true }).click();
      const notes = page.locator("#mini-page-notes");
      await notes.getByRole("button", { name: "Anlegen", exact: true }).click();
      await notes.getByLabel("Titel", { exact: true }).fill("Unbestätigter Notiztitel");
      await notes
        .getByLabel("Inhalt", { exact: true })
        .fill("Dieser Text ist noch nicht gespeichert.");
      const writes = calls.filter(
        (call) => call.path === "/api/me/klara/notizen" && call.method === "POST",
      ).length;
      await page.keyboard.press("Escape");
      await choose(page, "functions");
      await page.getByRole("button", { name: "Aufgaben", exact: true }).click();
      await page.keyboard.press("Escape");
      await choose(page, "functions");
      await page.getByRole("button", { name: "Notizen", exact: true }).click();
      expect(await notes.getByLabel("Titel", { exact: true }).inputValue()).toBe(
        "Unbestätigter Notiztitel",
      );
      expect(await notes.getByLabel("Inhalt", { exact: true }).inputValue()).toBe(
        "Dieser Text ist noch nicht gespeichert.",
      );
      expect(
        calls.filter((call) => call.path === "/api/me/klara/notizen" && call.method === "POST")
          .length,
      ).toBe(writes);
    } finally {
      await page.close();
    }
  });

  it("KI-Übergabe bleibt nach Gesprächswechsel am ursprünglichen Job stoppbar", async () => {
    kiFixture = true;
    kiStopped = false;
    conversation = { id: "g-ki-original", objektbezug: {}, nachrichten: [], einwilligungAm: null };
    const page = await open();
    try {
      const arrived = new Promise<void>((resolve) => {
        kiArrival = resolve;
      });
      await choose(page, "functions");
      await page.getByRole("button", { name: "Mit KI arbeiten", exact: true }).click();
      const returned = page.waitForResponse((response) => response.url().endsWith("/uebergabe"));
      await page.getByRole("button", { name: "Bewusst übernehmen", exact: true }).click();
      await arrived;
      const stop = page.locator("#mini-active").getByRole("button", { name: "Stopp", exact: true });
      expect(await stop.isVisible()).toBe(true);
      await page.keyboard.press("Escape");
      await choose(page, "new");
      await page.getByRole("button", { name: "Beginnen", exact: true }).click();
      await page.locator("#ask-input").waitFor({ state: "visible" });
      expect(await stop.isVisible()).toBe(true);
      await stop.click();
      await stop.waitFor({ state: "hidden" });
      expect(
        calls.some(
          (call) =>
            call.path === "/api/me/klara/gespraeche/g-ki-original/ki-auftraege/ki-held/stopp",
        ),
      ).toBe(true);
      releaseKi?.();
      await returned;
      await page.evaluate(
        "new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))",
      );
      expect(await page.locator("#mini-active .mini-active-row").count()).toBe(0);
    } finally {
      releaseKi?.();
      kiArrival = null;
      kiFixture = false;
      await page.close();
    }
  });

  it("Ben-Folge: Profilentwurf bleibt bis Speichern, Verwerfen oder Kontowechsel erhalten", async () => {
    const page = await open();
    let stored = { name: "Mira", avatar: "eule", fassung: 1 };
    const writes: Record<string, unknown>[] = [];
    let reads = 0;
    try {
      await page.route(`${origin}/api/me/assistenz`, (route) => {
        if (route.request().method() === "PUT") {
          const body = route.request().postDataJSON();
          writes.push(body);
          stored = { name: body.name, avatar: body.avatar, fassung: stored.fassung + 1 };
        } else reads++;
        return route.fulfill({ json: { profil: stored, einrichtungOffen: false } });
      });
      const profile = page.locator("#mini-page-profile");
      await choose(page, "settings");
      await page.getByRole("button", { name: "Name und Avatar", exact: true }).click();
      await profile.getByLabel("Name", { exact: true }).fill("Ungespeicherter Profilname");
      await profile.getByLabel("Avatar", { exact: true }).selectOption("fuchs");
      const initialReads = reads;
      await page.keyboard.press("Escape");
      await choose(page, "settings");
      await page.getByRole("button", { name: "Name und Avatar", exact: true }).click();
      expect(await profile.getByLabel("Name", { exact: true }).inputValue()).toBe(
        "Ungespeicherter Profilname",
      );
      expect(await profile.getByLabel("Avatar", { exact: true }).inputValue()).toBe("fuchs");
      expect(reads).toBe(initialReads);
      expect(writes).toEqual([]);

      await profile.getByRole("button", { name: "Abbrechen", exact: true }).click();
      await page.getByRole("button", { name: "Name und Avatar", exact: true }).click();
      expect(await profile.getByLabel("Name", { exact: true }).inputValue()).toBe("Mira");
      expect(await profile.getByLabel("Avatar", { exact: true }).inputValue()).toBe("eule");
      expect(writes).toEqual([]);
      await profile.getByLabel("Name", { exact: true }).fill("Bewusst gespeicherter Name");
      await profile.getByLabel("Avatar", { exact: true }).selectOption("pinguin");
      await profile.getByRole("button", { name: "Profil speichern", exact: true }).click();
      await page.waitForFunction(
        "document.querySelector('.mini-name').textContent === 'Bewusst gespeicherter Name'",
      );
      expect(writes).toEqual([
        { fassung: 1, name: "Bewusst gespeicherter Name", avatar: "pinguin" },
      ]);
      await choose(page, "settings");
      await page.getByRole("button", { name: "Name und Avatar", exact: true }).click();
      await profile.getByLabel("Name", { exact: true }).fill("Privater Entwurf aus Konto A");
      stored = { name: "Profil von Konto B", avatar: "kompass", fassung: 7 };
      await page.route(`${origin}/api/auth/me`, (route) =>
        route.fulfill({ json: { id: "ui-min-b", name: "Konto B", role: "admin" } }),
      );
      await page.evaluate("checkSession()");
      await page.waitForFunction("window.kwWordUi.account === 'ui-min-b'");
      await page.keyboard.press("Escape");
      await page.waitForFunction(
        "document.querySelector('.mini-name').textContent === 'Profil von Konto B'",
      );
      await choose(page, "settings");
      await page.getByRole("button", { name: "Name und Avatar", exact: true }).click();
      expect(await profile.getByLabel("Name", { exact: true }).inputValue()).toBe(
        "Profil von Konto B",
      );
      expect(await profile.getByLabel("Avatar", { exact: true }).inputValue()).toBe("kompass");
      expect(writes).toHaveLength(1);
    } finally {
      await page.close();
    }
  });

  it("Ben-Folge: verspätete A-Erstellung überschreibt nach Kontowechsel kein B-Gespräch", async () => {
    conversation = null;
    const page = await open();
    let release: (() => void) | undefined;
    let arrive: (() => void) | undefined;
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    const arrived = new Promise<void>((resolve) => {
      arrive = resolve;
    });
    const consentWrites: string[] = [];
    const b = {
      id: "g-konto-b",
      objektbezug: {},
      einwilligungAm: null,
      nachrichten: [{ id: "m-b", von: "du", text: "Nur Konto B", quellenAngaben: [] }],
    };
    try {
      await page.route(`${origin}/api/me/klara/gespraeche`, async (route) => {
        expect(route.request().method()).toBe("POST");
        expect(route.request().postDataJSON().objektbezug.seitenName).toBe("Word");
        arrive?.();
        await held;
        await route.fulfill({
          status: 201,
          json: {
            gespraech: {
              id: "g-konto-a-spaet",
              objektbezug: {},
              einwilligungAm: "2026-10-29T10:00:00Z",
              nachrichten: [
                { id: "m-a", von: "du", text: "Privater Rücklauf aus Konto A", quellenAngaben: [] },
              ],
            },
          },
        });
      });
      await page.route(`${origin}/api/me/klara/gespraeche/*/einwilligung`, (route) => {
        consentWrites.push(new URL(route.request().url()).pathname);
        return route.fulfill({ json: { gespraech: b } });
      });
      await choose(page, "settings");
      const returned = page.waitForResponse(
        (response) => response.url() === `${origin}/api/me/klara/gespraeche`,
      );
      await page
        .getByRole("button", { name: "Gespräch auf diesem Konto speichern", exact: true })
        .click();
      await arrived;
      await page.route(`${origin}/api/auth/me`, (route) =>
        route.fulfill({ json: { id: "ui-min-b", name: "Konto B", role: "admin" } }),
      );
      await page.route(`${origin}/api/me/klara/gespraech`, (route) =>
        route.fulfill({ json: { gespraech: b } }),
      );
      await page.evaluate("checkSession()");
      await page.waitForFunction(
        "window.kwWordUi.account === 'ui-min-b' && window.kwWordUi.conversationId === 'g-konto-b'",
      );
      await page.keyboard.press("Escape");
      await choose(page, "history");
      const history = page.locator("#mini-page-history");
      await history.getByText("Nur Konto B", { exact: true }).waitFor();
      release?.();
      await (await returned).finished();
      await page.evaluate(
        "new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))",
      );
      expect(await page.evaluate("window.kwWordUi.conversationId")).toBe("g-konto-b");
      expect(await page.evaluate("window.kwWordUi.account")).toBe("ui-min-b");
      expect(await history.getByText("Nur Konto B", { exact: true }).isVisible()).toBe(true);
      expect(await page.getByText("Privater Rücklauf aus Konto A", { exact: true }).count()).toBe(
        0,
      );
      expect(consentWrites).toEqual([]);
      await page.keyboard.press("Escape");
      await choose(page, "settings");
      expect(
        await page
          .getByRole("button", { name: "Gespräch auf diesem Konto speichern", exact: true })
          .isVisible(),
      ).toBe(true);
    } finally {
      release?.();
      await page.close();
    }
  });
});

describe("Word-Rückruf in der ausgelieferten Seitenleiste", () => {
  it.each([
    [
      "de",
      "Bitte ruf Lea am Dienstag zurück.",
      "Tom wartet am Freitag auf meinen Anruf.",
      "Nora bittet um einen Rückruf.",
      "Wann möchtest du Nora zurückrufen?",
    ],
    [
      "en",
      "Please call Lea back on Tuesday.",
      "Tom is expecting my call on Friday.",
      "Nora is waiting for my call.",
      "When would you like to call Nora back?",
    ],
    [
      "nl",
      "Bel Lea dinsdag terug.",
      "Tom verwacht mijn telefoontje op vrijdag.",
      "Nora wacht op mijn telefoontje.",
      "Wanneer wil je Nora terugbellen?",
    ],
  ])(
    "%s · vormachen, merken, umschreiben und nachfragen",
    async (locale, first, second, missing, prompt) => {
      const tasks: Record<string, unknown>[] = [];
      let learned = false;
      const page = await open(
        "taskpane.html",
        false,
        "",
        locale,
        {
          paragraphs: [first, second, missing],
          index: 0,
          selected: "",
        },
        async (page) => {
          await page.clock.setFixedTime(new Date("2026-12-03T12:00:00Z"));
          await page.route("**/api/me/assistenz", async (route) => {
            if (route.request().method() === "PUT") {
              expect(route.request().postDataJSON()).toEqual({
                kontoId: account,
                wordRueckrufBeispiel: "test-1",
              });
              learned = true;
            }
            await route.fulfill({
              json: { profil: { name: "Mira", avatar: "original", wordRueckrufGemerkt: learned } },
            });
          });
          await page.route("**/api/me/klara/aufgaben", async (route) => {
            if (route.request().method() !== "POST")
              return route.fulfill({
                json: {
                  aufgaben: tasks.map((task, i) => ({
                    id: `test-${i + 1}`,
                    titel: task.kontakt,
                    faelligAm: task.faelligAm,
                    fassung: 1,
                    status: "offen",
                    prioritaet: "normal",
                  })),
                },
              });
            const body = route.request().postDataJSON();
            tasks.push(body);
            await route.fulfill({
              status: 201,
              json: {
                aufgabe: {
                  id: `test-${tasks.length}`,
                  titel: body.kontakt,
                  faelligAm: body.faelligAm,
                },
              },
            });
          });
        },
      );
      try {
        const select = (sentence: string, notify = false) =>
          page.evaluate(`window.__wordSelect(${JSON.stringify(sentence)}, ${notify})`);
        const card = page.locator("#word-rueckruf");
        const save = card.locator("#word-rueckruf-anlegen");
        await page.locator(".mini-name").filter({ hasText: "Mira" }).waitFor();
        await select(first);
        await card.locator("#word-rueckruf-vorbereiten").click();
        expect(tasks).toHaveLength(0);
        // Dispatch a genuine double activation synchronously, including on the detached old control.
        await save.evaluate((button) => {
          if (!("click" in button) || typeof button.click !== "function")
            throw new Error("Missing callback button");
          button.click();
          button.click();
        });
        await card.getByRole("link").waitFor();
        expect(tasks).toHaveLength(1);
        expect(learned).toBe(false);
        await card.locator("#word-rueckruf-merken").click();
        await expect.poll(() => learned).toBe(true);
        await select(second);
        await card.getByText(/Tom/).first().waitFor();
        await save.click();
        await card.getByRole("link").waitFor();
        expect(tasks.map((task) => task.kontakt)).toEqual(["Lea", "Tom"]);
        expect(tasks.every((task) => task.sprache === locale && task.kontoId === account)).toBe(
          true,
        );
        expect(new Date(`${tasks[0]?.faelligAm}T12:00:00`).getDay()).toBe(2);
        expect(new Date(`${tasks[1]?.faelligAm}T12:00:00`).getDay()).toBe(5);
        await select(missing);
        const due = card.getByLabel(prompt, { exact: true });
        await due.waitFor();
        expect(await due.inputValue()).toBe("");
        expect(await save.isDisabled()).toBe(true);
        await due.fill("2027-01-08");
        await page.evaluate(
          "window.__editedCallbackDay = document.getElementById('word-rueckruf-tag')",
        );
        await page.waitForTimeout(1700);
        expect(await page.evaluate("window.__editedCallbackDay.isConnected")).toBe(true);
        expect(await due.inputValue()).toBe("2027-01-08");
        // Word can change the selection without raising its change event.
        await page.evaluate(`
          window.__wordSelect("Unrelated", false);
          document.getElementById("word-rueckruf-anlegen").click();
        `);
        await card.waitFor({ state: "hidden" });
        expect(tasks).toHaveLength(2);
        await select(missing);
        await due.fill("2027-01-08");
        await save.click();
        await card.getByRole("link").waitFor();
        expect(tasks).toHaveLength(3);
        expect(tasks[2]).toMatchObject({
          kontakt: "Nora",
          weg: "word_rueckruf",
          faelligAm: "2027-01-08",
        });
        expect(await card.getByRole("link").getAttribute("href")).toBe(
          "/aufgaben?persoenlich=test-3",
        );
        const textChecks: string[] = [];
        page.on("request", (req) => {
          if (new URL(req.url()).pathname === "/api/check-text")
            textChecks.push(req.postData() || "");
        });
        const longText = "Local selection".repeat(12);
        await select(longText);
        await page
          .locator("#ask-auswahlvorschau blockquote")
          .filter({ hasText: longText })
          .waitFor();
        expect(textChecks).toEqual([]);
        if (locale === "de") {
          await page.locator("#ask-capture-selection").click();
          await expect.poll(() => textChecks.some((check) => check.includes(longText))).toBe(true);
          await page.keyboard.press("Escape");
        }
        await select("");
        await card.waitFor({ state: "hidden" });
        await page.locator("#ask-auswahlvorschau").waitFor({ state: "hidden" });
        expect(await page.locator("#ask-auswahlvorschau blockquote").textContent()).toBe("");
        await choose(page, "settings");
        await page.locator("#einst-mitlesen").click();
        await page.keyboard.press("Escape");
        await page.evaluate(`
          const doc = Office.context.document, read = doc.getSelectedDataAsync.bind(doc);
          window.__selectionReads = 0;
          doc.getSelectedDataAsync = (...args) => { window.__selectionReads++; return read(...args); };
        `);
        await select(second);
        await page.waitForTimeout(1750);
        expect(await page.evaluate("window.__selectionReads")).toBe(0);
        expect(await card.isVisible()).toBe(false);
        await choose(page, "settings");
        await page.locator("#einst-mitlesen").click();
        await page.keyboard.press("Escape");
        await card.getByText(/Tom/).first().waitFor();
        await page.reload();
        await select(missing);
        await due.waitFor();
        await choose(page, "functions");
        await page.locator('#mini-page-functions [data-mini-text="tasks"]').click();
        await page.locator('#mini-page-tasks time[datetime="2027-01-08"]').waitFor();
      } finally {
        await page.context().close();
      }
    },
    30000,
  );
});

describe("Word-Auswahl bei stehenden Hintergrundtimern", () => {
  it.each([
    [
      "de",
      "Tom wartet am Freitag auf meinen Anruf.",
      "Nora bittet um einen Rückruf.",
      "Auswahl aktualisieren",
    ],
    [
      "en",
      "Tom is expecting my call on Friday.",
      "Nora is waiting for my call.",
      "Refresh selection",
    ],
    [
      "nl",
      "Tom verwacht mijn telefoontje op vrijdag.",
      "Nora wacht op mijn telefoontje.",
      "Selectie vernieuwen",
    ],
  ])(
    "%s · Kontakt und Aktualisieren holen die aktuelle Auswahl direkt",
    async (locale, tom, nora, label) => {
      const page = await open(
        "taskpane.html",
        false,
        "",
        locale,
        {
          paragraphs: [tom, nora],
          selected: tom,
          index: 0,
        },
        async (p) => {
          await p.clock.install({ time: new Date("2026-12-03T11:00:00Z") });
          await p.route("**/api/me/assistenz", (r) =>
            r.fulfill({
              json: { profil: { name: "Mira", wordRueckrufGemerkt: true } },
            }),
          );
          await p.route("**/api/me/klara/aufgaben", (r) =>
            r.fulfill({
              status: 201,
              json: { aufgabe: { id: "nur-tom", titel: "Tom", faelligAm: "2026-12-04" } },
            }),
          );
        },
      );
      try {
        const refresh = page.getByRole("button", { name: label, exact: true });
        const preview = page.locator("#ask-auswahlvorschau blockquote");
        const card = page.locator("#word-rueckruf");
        const due = card.locator("input[type=date]");
        const sent: string[] = [];
        await card.locator("#word-rueckruf-anlegen").click();
        await card.getByRole("link", { name: "Tom" }).waitFor();
        await page.clock.pauseAt(new Date("2026-12-03T11:01:00Z"));
        page.on("request", (req) => {
          if (req.postData()) sent.push(req.postData() || "");
        });
        const select = (s: string) =>
          page.evaluate(`window.__wordSelect(${JSON.stringify(s)}, false)`);
        await select(nora);
        expect(await preview.textContent()).toBe(tom);
        // A Mac task pane can see a stale host event and a suspended timer. Activate the actual
        // button without a preceding pointer/focus event to verify its independent read.
        await refresh.dispatchEvent("click");
        await due.waitFor();
        expect(await preview.textContent()).toBe(nora);
        expect(await card.locator("#word-rueckruf-anlegen").isDisabled()).toBe(true);
        await due.fill("2027-01-08");
        await refresh.dispatchEvent("click");
        expect(await due.inputValue()).toBe("2027-01-08");
        await select("");
        // Advance less than the regular 1.5 s background interval.
        await page.clock.runFor(600);
        await page.locator("html").dispatchEvent("pointerenter");
        await card.waitFor({ state: "hidden" });
        expect(await refresh.isVisible()).toBe(true);
        expect(await preview.textContent()).toBe("");
        await select(nora);
        await refresh.dispatchEvent("click");
        await due.waitFor();
        expect(await preview.textContent()).toBe(nora);
        expect(sent.some((body) => body.includes(nora))).toBe(false);
        if (locale === "de") {
          // A directly initiated capture owns its pending native read, even if a refresh is pressed.
          await page.evaluate(`
          const doc = Office.context.document, read = doc.getSelectedDataAsync.bind(doc);
          const pending = [];
          doc.getSelectedDataAsync = (...args) => pending.push(() => read(...args));
          document.getElementById("ask-capture-selection").click();
          document.getElementById("word-auswahl-aktualisieren").click();
          window.__captureReads = pending.length;
          doc.getSelectedDataAsync = read;
          pending.forEach(deliver => deliver());
        `);
          expect(await page.evaluate("window.__captureReads")).toBe(1);
          await page.locator("#mini-page-tool-capture").waitFor();
        }
      } finally {
        await page.context().close();
      }
    },
  );
});

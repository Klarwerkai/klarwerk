// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { type FakeRoute, type KlaraPanel, createKlaraPanel, reply } from "./klara-panel-fixture";

const satz = "Guest Wi-Fi must  not provide access to the internal staff network.";
const html =
  "<p>Guest Wi-Fi must  <strong>not</strong> provide access to the internal staff network.</p>";
const original = [80, 75, 3, 4, 0, 255, 1];
const nachweis = {
  id: "gast-wlan",
  selectionEvidence: true,
  payload: {
    anchorDocuments: [{ objectId: "word-original" }],
    pendingSources: [
      { objectId: "word-original", excerpt: satz, sourceProvider: "word_selection" },
    ],
  },
};
let panel: KlaraPanel | undefined;
afterEach(() => {
  panel?.restore();
  vi.restoreAllMocks();
});

function oeffnen(
  dateiname = "file:///Users/demo/Gast%20WLAN.docx",
  antwort: unknown = nachweis,
  route?: FakeRoute,
) {
  const p = createKlaraPanel({
    docxDatei: { bytes: original, scheibenBytes: 2 },
    selectionText: satz,
    wordMarkierung: { lage: "sofort", html, absaetze: [{ text: satz }] },
    routes: {
      "/api/auth/me": reply(200, { id: "word-fachperson", name: "Word-Test" }),
      "/api/drafts/from-docx": route ?? reply(201, antwort),
    },
  });
  panel = p;
  const doc = (
    globalThis as unknown as {
      Office: {
        context: {
          document: {
            url: string;
            getFileAsync?: (...args: unknown[]) => void;
          };
        };
      };
    }
  ).Office.context.document;
  doc.url = dateiname;
  p.setTab("capture");
  return { p, doc };
}

function sendungen(p: KlaraPanel) {
  return p.calls.filter((c) => c.method === "POST" && c.url.startsWith("/api/drafts"));
}

describe("Word-Auswahl als Wissensentwurf mit Originalbeleg", () => {
  it("liest erst beim Senden die vollständigen Dateischeiben und erhält die markierte Stelle im Wortlaut", async () => {
    const { p, doc } = oeffnen();
    const exportieren = vi.spyOn(doc, "getFileAsync");
    await p.flush();
    expect(exportieren).not.toHaveBeenCalled();
    expect(sendungen(p)).toHaveLength(0);
    p.q("#send-btn")?.click();
    await p.flush();
    expect(exportieren).toHaveBeenCalledTimes(1);
    const posts = sendungen(p);
    expect(posts.map((c) => c.url)).toEqual(["/api/drafts/from-docx"]);
    expect(JSON.parse(posts[0]?.body ?? "{}")).toMatchObject({
      name: "Gast WLAN.docx",
      expectedOwner: "word-fachperson",
      data: Buffer.from(original).toString("base64"),
      selection: { quote: satz, statement: satz, bodyHtml: html },
      operationId: expect.stringMatching(/^office-/),
    });
    expect(p.text("#capture-ergebnis")).toContain(p.t("captureOriginalSent"));
    expect(p.q("#open-link")?.href).toContain("/capture/frontdoor?draft=gast-wlan");
  });

  it.each(["de", "en", "nl"] as const)(
    "ohne gespeicherte DOCX sichtbarer Hinweis auf %s, kein Entwurf",
    async (lang) => {
      const { p } = oeffnen("");
      p.setLang(lang);
      await p.flush();
      p.q("#send-btn")?.click();
      await p.flush();
      expect(sendungen(p)).toHaveLength(0);
      expect(p.text("#send-status")).toBe(p.t("captureOriginalSave"));
      expect(p.q("#capture-ergebnis")?.className).toBe("hidden");
    },
  );

  it("bei fehlender Datei-API trotz gültigem Dateinamen kein Textentwurf", async () => {
    const { p, doc } = oeffnen();
    Reflect.deleteProperty(doc, "getFileAsync");
    await p.flush();
    p.q("#send-btn")?.click();
    await p.flush();
    expect(sendungen(p)).toHaveLength(0);
    expect(p.text("#send-status")).toBe(p.t("captureOriginalUnavailable"));
  });

  it("wiederholt bei verlorener Antwort denselben Export mit derselben Vorgangskennung", async () => {
    const antwort = vi
      .fn()
      .mockImplementationOnce(() => {
        throw new Error("Network error");
      })
      .mockReturnValueOnce(reply(200, nachweis));
    const { p, doc } = oeffnen("Gast WLAN.docx", nachweis, antwort);
    const exportieren = vi.spyOn(doc, "getFileAsync");
    await p.flush();
    p.q("#send-btn")?.click();
    await p.flush();
    expect(p.text("#send-status")).toBe(p.t("sendOffline"));
    p.q("#send-status-btn")?.click();
    await p.flush();
    const posts = sendungen(p);
    expect(posts).toHaveLength(2);
    expect(posts[0]?.body).toBe(posts[1]?.body);
    expect(exportieren).toHaveBeenCalledTimes(1);
    expect(p.text("#capture-ergebnis")).toContain(p.t("captureOriginalSent"));
  });

  it("prüft die angezeigte Quellenstelle auch bei gebundener Archiv-ID gegen den Originalwortlaut", async () => {
    const { p } = oeffnen("Gast WLAN.docx", {
      ...nachweis,
      payload: {
        ...nachweis.payload,
        pendingSources: [
          {
            objectId: "word-original",
            sourceProvider: "word_selection",
            excerpt: satz.replace("not ", ""),
          },
        ],
      },
    });
    await p.flush();
    p.q("#send-btn")?.click();
    await p.flush();
    expect(p.text("#send-status")).toBe(p.t("captureOriginalUnconfirmed"));
    expect(p.q("#capture-ergebnis")?.className).toBe("hidden");
  });

  it("erteilt bei einer 201-Antwort ohne gebundenen Beleg keine Erfolgsbestätigung", async () => {
    const { p } = oeffnen("Gast WLAN.docx", {
      ...nachweis,
      payload: { anchorDocuments: [], pendingSources: [] },
    });
    await p.flush();
    p.q("#send-btn")?.click();
    await p.flush();
    expect(sendungen(p)).toHaveLength(1);
    expect(p.text("#send-status")).toBe(p.t("captureOriginalUnconfirmed"));
    expect(p.q("#capture-ergebnis")?.className).toBe("hidden");
  });
});

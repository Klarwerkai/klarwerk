import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { runInContext } from "node:vm";
import { describe, expect, it, vi } from "vitest";

type PanelApi = {
  attach(panel: HTMLElement, ui: unknown): void;
  offer(
    actions: HTMLElement,
    message: HTMLElement,
    result: unknown,
    sources: unknown[],
    anchor: unknown,
    current: () => boolean,
  ): void;
};
const { JSDOM } = createRequire(import.meta.url)("jsdom") as {
  JSDOM: new (
    html: string,
    options: object,
  ) => {
    window: Window & typeof globalThis & { KlarwerkQuellschritte: PanelApi };
    getInternalVMContext(): import("node:vm").Context;
  };
};

const script = readFileSync("apps/web/public/word-addin/quellschritte.js", "utf8");
const stepId = "a6200052-ee94-4ec1-bdb3-fbc1013bc273";
const documentId = "a6200052-ee94-4ec1-bdb3-fbc1013bc274";
const old = "Check that the guest network cannot reach the staff network.";
const next = "Check staff network isolation and record a second test on another guest device.";
const change = {
  stepId,
  koId: "wifi",
  sourceTitle: "Cedar Quay",
  fromVersion: 1,
  toVersion: 2,
  oldStep: old,
  newStep: next,
  oldQuote: old,
  newQuote: next,
};
type Change = typeof change;
function present<T>(value: T | null | undefined): T {
  if (value == null) throw new Error("Missing element in the Word pane");
  return value;
}

function fixture(locale = "en") {
  const dom = new JSDOM("<section></section><aside></aside><p></p>", {
    url: "https://klarwerk.test/word-addin/taskpane.html",
    runScripts: "outside-only",
    pretendToBeVisual: true,
  });
  const w = dom.window;
  const panel = present(w.document.querySelector("section"));
  const actions = present(w.document.querySelector("aside"));
  const message = present(w.document.querySelector("p"));
  const settings = new Map<string, string>([["klarwerkQuellschritteDokument", documentId]]);
  const office = {
    context: {
      document: {
        mode: "readWrite",
        url: "file:///Documents/Cedar%20Quay.docx",
        settings: {
          get: (k: string) => settings.get(k),
          set: (k: string, v: string) => settings.set(k, v),
          remove: (k: string) => settings.delete(k),
          saveAsync: (cb: (r: { status: string }) => void) => cb({ status: "succeeded" }),
        },
      },
      requirements: { isSetSupported: () => true },
    },
    AsyncResultStatus: { Succeeded: "succeeded" },
  };
  let value = old;
  let count = 1;
  let queue = [change];
  const ranges = {
    select: vi.fn(),
    load: vi.fn(),
    get text() {
      return value;
    },
    insertText: vi.fn((v: string) => {
      value = v;
    }),
    parentContentControlOrNullObject: { load: vi.fn(), isNullObject: true },
    contentControls: { load: vi.fn(), items: [] },
    insertContentControl: vi.fn(() => ({ tag: "", title: "", appearance: "" })),
  };
  const ctx = {
    sync: async () => {},
    document: {
      save: vi.fn(),
      contentControls: {
        getByTag: (tag: string) => ({
          load: vi.fn(),
          items:
            tag === `kw-step:${stepId}`
              ? Array.from({ length: count }, () => ({ getRange: () => ranges }))
              : [],
        }),
      },
    },
  };
  type Run = (c: typeof ctx) => Promise<void>;
  const word = {
    run: (a: Run | typeof ranges, b?: Run) => (typeof a === "function" ? a(ctx) : b?.(ctx)),
  };
  let failReceipt = false;
  const request = vi.fn(async (_url: string, method?: string, _body?: object) => {
    if (method === "POST" && _url.endsWith("/uebernehmen")) {
      if (failReceipt) throw new Error("offline");
      queue = [];
    }
    return { changes: structuredClone(queue) };
  });
  const ui = { locale, generation: 1, account: "reader", request, notify: vi.fn() };
  Object.assign(w, { Word: word, Office: office, kwWordUi: ui, askMitlesen: true });
  runInContext(script, dom.getInternalVMContext());
  const api = w.KlarwerkQuellschritte;
  function open() {
    api.attach(panel, ui);
  }
  const button = (name: string) =>
    present(Array.from(panel.querySelectorAll("button")).find((b) => b.textContent === name));
  return {
    dom,
    w,
    ui,
    panel,
    actions,
    message,
    settings,
    request,
    ranges,
    ctx,
    open,
    button,
    api,
    anchor: { bereich: ranges, original: old, text: old },
    setValue: (v: string) => {
      value = v;
    },
    setCount: (v: number) => {
      count = v;
    },
    setQueue: (v: Change[]) => {
      queue = v;
    },
    setReceiptFailure: (v: boolean) => {
      failReceipt = v;
    },
  };
}

describe("source-linked checklist step in Word", () => {
  it.each([
    ["de", "Änderung übernehmen"],
    ["en", "Apply change"],
    ["nl", "Wijziging overnemen"],
  ])(
    "shows the two editions, original link and changes only after confirmation, %s",
    async (locale, apply) => {
      const f = fixture(locale);
      try {
        f.open();
        await vi.waitFor(() => expect(f.panel.textContent).toContain(next));
        expect(f.panel.textContent).toContain(old);
        const link = present(f.panel.querySelector("a"));
        const url = new URL(link.href);
        expect(url.pathname).toBe("/wissen/wifi");
        expect(url.searchParams.get("fassung")).toBe("2");
        expect(new URLSearchParams(url.hash.slice(1)).get("zitat")).toBe(next);
        expect(f.ranges.insertText).not.toHaveBeenCalled();
        expect(f.ctx.document.save).not.toHaveBeenCalled();
        f.button(apply).click();
        await vi.waitFor(() => expect(f.panel.hidden).toBe(true));
        expect(f.ranges.insertText.mock.calls).toEqual([[next, "Replace"]]);
        expect(f.ctx.document.save).toHaveBeenCalledOnce();
        expect(f.request).toHaveBeenCalledWith(
          expect.stringContaining(`${stepId}/uebernehmen`),
          "POST",
          { fromVersion: 1, toVersion: 2, oldStep: old, newStep: next },
        );
      } finally {
        f.dom.window.close();
      }
    },
  );
  it("finds the anchored step on request without writing to Word", async () => {
    const f = fixture();
    try {
      f.open();
      await vi.waitFor(() => expect(f.button("Show in Word")).toBeTruthy());
      f.button("Show in Word").click();
      await vi.waitFor(() => expect(f.ranges.select).toHaveBeenCalledOnce());
      expect(f.ranges.insertText).not.toHaveBeenCalled();
      expect(f.ctx.document.save).not.toHaveBeenCalled();
    } finally {
      f.dom.window.close();
    }
  });
  it.each(["edited", "duplicate", "deleted", "newer approval"])(
    "keeps the document and server receipt intact after %s",
    async (kind) => {
      const f = fixture();
      try {
        f.open();
        await vi.waitFor(() => expect(f.button("Apply change")).toBeTruthy());
        if (kind === "edited") f.setValue("A local change");
        if (kind === "duplicate") f.setCount(2);
        if (kind === "deleted") f.setCount(0);
        if (kind === "newer approval") f.setQueue([{ ...change, toVersion: 3 }]);
        f.button("Apply change").click();
        await vi.waitFor(() => expect(f.panel.textContent).toContain("check it again"));
        expect(f.ranges.insertText).not.toHaveBeenCalled();
        expect(f.ctx.document.save).not.toHaveBeenCalled();
        expect(f.request.mock.calls.some(([, method]) => method === "POST")).toBe(false);
      } finally {
        f.dom.window.close();
      }
    },
  );
  it("retries a lost receipt without applying the document edit twice", async () => {
    const f = fixture();
    try {
      f.setReceiptFailure(true);
      f.open();
      await vi.waitFor(() => expect(f.button("Apply change")).toBeTruthy());
      f.button("Apply change").click();
      await vi.waitFor(() => expect(f.panel.textContent).toContain("could not be confirmed"));
      f.setReceiptFailure(false);
      f.button("Apply change").click();
      await vi.waitFor(() => expect(f.panel.hidden).toBe(true));
      expect(f.ranges.insertText).toHaveBeenCalledOnce();
    } finally {
      f.dom.window.close();
    }
  });
  it("opens quietly after an editorial revision and stops on a change of account", async () => {
    const f = fixture();
    try {
      f.setQueue([]);
      f.open();
      await vi.waitFor(() => expect(f.request).toHaveBeenCalledOnce());
      expect(f.panel.hidden).toBe(true);
      f.setQueue([change]);
      f.w.dispatchEvent(new f.w.Event("focus"));
      await vi.waitFor(() => expect(f.panel.hidden).toBe(false));
      f.ui.account = "";
      f.ui.generation++;
      f.w.dispatchEvent(new f.w.Event("kw-office-kontowechsel"));
      expect(f.panel.textContent).toBe("");
      expect(f.panel.hidden).toBe(true);
    } finally {
      f.dom.window.close();
    }
  });
  it("registers exactly the tracked text and approved quotation on a named Word document", async () => {
    const f = fixture();
    try {
      const out = {
        direktvergleich: {
          art: "bestaetigt",
          dokument: old,
          quellfassungen: [{ id: "wifi", fassung: 1 }],
          belege: [{ woertlich: true, quellen: ["wifi"], text: old }],
        },
      };
      const source = [{ id: "wifi", geladen: true, version: 1, status: "validiert" }];
      f.api.offer(
        f.actions,
        f.message,
        out,
        [{ ...source[0], status: "offen" }],
        f.anchor,
        () => true,
      );
      expect(f.actions.children.length).toBe(0);
      f.api.offer(f.actions, f.message, out, source, f.anchor, () => true);
      present(f.actions.querySelector("button")).click();
      await vi.waitFor(() => expect(f.message.textContent).toContain("linked"));
      expect(f.request).toHaveBeenCalledWith("/api/office/word-quellenbindungen", "POST", {
        documentId,
        documentTitle: "Cedar Quay.docx",
        reviewTitle: "Cedar Quay",
        stepId: expect.stringMatching(/^[a-f0-9-]{36}$/),
        koId: "wifi",
        sourceVersion: 1,
        quote: old,
        stepText: old,
      });
      expect(f.ranges.insertText).not.toHaveBeenCalled();
    } finally {
      f.dom.window.close();
    }
  });
});

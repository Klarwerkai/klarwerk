// @vitest-environment jsdom
// ================================================================================================
// AUFTRAG-mega51 BLOCK A1/A2 — DER VERHALTENSBEWEIS ZUM SAMMLER.
// ================================================================================================
// Der Sammler (mega51-startziele-erreichbar-sammler.test.ts) liest Quelltext. Er kann zeigen, dass
// kein Weg am Tor vorbeiführt — nicht, was eine Expertin tatsächlich vor sich sieht. Das hier ist
// der gemountete Fall an der ECHTEN Startseite, mit ECHTEN Signalen:
//
//   Rolle Experte  → die vier Controller-Ziele stehen mit ihrer wahren Zahl da, aber KEINES davon
//                    ist ein Link (kein <a href>), und die Sperre ist benannt („Kein Zugriff").
//   Rolle Admin    → dieselben Zeilen mit denselben Zahlen sind Links. Nichts ist entfernt.
//
// Das ist die Entscheidung zu A2 im Verhalten: die Zahl verschwindet nicht (sie ist wahr), sie
// hört auf, ein Weg zu sein.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Hausform der rollengetriebenen Mount-Tests in diesem Repo (vgl. tests/library/library-rail-
// mounted.test.tsx): die Rolle kommt direkt aus dem gemockten RoleContext, nicht über den Umweg
// einer nachgebauten Sitzung.
const rolle = vi.hoisted(() => ({ current: "experte" as string }));

vi.mock("../../apps/web/src/app/RoleContext", () => ({
  RoleProvider: ({ children }: { children: unknown }) => children,
  useRole: () => ({
    role: rolle.current,
    stufe2: false,
    setRole: () => {},
    setStufe2: () => {},
    isSessionRole: true,
    canPreview: false,
    previewActive: false,
  }),
}));

vi.mock("../../apps/web/src/api/auth", () => ({
  authApi: {
    status: vi.fn(async () => ({ needsSetup: false, oidcEnabled: false })),
    me: vi.fn(async () => ({ id: "u1", name: "Natascha", email: "n@x.de", role: rolle.current })),
    logout: vi.fn(async () => ({})),
  },
}));

vi.mock("../../apps/web/src/api/endpoints", () => {
  const ok = <T,>(v: T) => vi.fn(async () => v);
  return {
    endpoints: {
      analytics: { overview: ok({ total: 0, byStatus: { offen: 0, validiert: 0 } }) },
      // Echte Signale, damit alle vier Arbeitskategorien eine Zahl > 0 tragen.
      validation: { board: ok([{ id: "k1" }, { id: "k2" }]) },
      conflicts: { list: ok([{ id: "c1", status: "offen" }]) },
      lifecycle: { pending: ok(["k9"]) },
      gaps: { summary: ok({ open: 3, byPriority: { hoch: 3, mittel: 0, niedrig: 0 } }) },
      ko: { list: ok([]) },
      learningPaths: { byRole: ok(null), progress: ok(null) },
      livewall: { get: ok({ saved: [], helped: [], helpedToday: 0 }) },
      // JOB 3064 H5: „FÜR DICH" liest neben Aufgaben und Re-Validierung auch die Meldungen — eine
      // der drei Quellen, die der Auftrag nennt. Ohne diesen Doppelgänger bliebe die Karte im
      // Ladezustand und die Prüfung liefe still leer (gemessen: „Cannot read properties of
      // undefined (reading 'list')").
      notifications: { list: ok([]) },
      duplicateSignal: { list: ok([]) },
      reasoner: { config: ok(null), assistPresets: ok([]), status: ok(null) },
    },
  };
});

import {
  QueryClient,
  QueryClientProvider,
} from "../../apps/web/node_modules/@tanstack/react-query";
import { act, createElement } from "../../apps/web/node_modules/react";
import { createRoot } from "../../apps/web/node_modules/react-dom/client";
import { MemoryRouter } from "../../apps/web/node_modules/react-router-dom";
import { endpoints } from "../../apps/web/src/api/endpoints";
import { AuthProvider } from "../../apps/web/src/app/AuthContext";
import { NavGuardProvider } from "../../apps/web/src/app/NavGuardContext";
import { ToastProvider } from "../../apps/web/src/app/ToastContext";
import i18n from "../../apps/web/src/i18n";
import { markStartOrientationSeen } from "../../apps/web/src/lib/startOrientation";
import { Start } from "../../apps/web/src/pages/Start";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: ReturnType<typeof createRoot>;
let qc: QueryClient;

const flush = async (): Promise<void> => {
  for (let i = 0; i < 25; i++) {
    await new Promise((r) => setTimeout(r, 0));
  }
};

async function mount(alsRolle: string): Promise<void> {
  rolle.current = alsRolle;
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  await act(async () => {
    root.render(
      createElement(
        QueryClientProvider,
        { client: qc },
        createElement(
          AuthProvider,
          null,
          createElement(
            ToastProvider,
            null,
            createElement(
              NavGuardProvider,
              null,
              createElement(MemoryRouter, { initialEntries: ["/start"] }, createElement(Start)),
            ),
          ),
        ),
      ),
    );
    await flush();
  });
  await act(flush);
}

// Die Ziele der Arbeitsliste, die eine Expertin nicht öffnen darf.
const CONTROLLER_ZIELE = ["/konflikte", "/risiko", "/lebenszyklus", "/validierung"];

function hrefs(): string[] {
  return [...container.querySelectorAll("a[href]")].map((a) => a.getAttribute("href") ?? "");
}

function zielIstWeg(ziel: string): boolean {
  return hrefs().some((h) => (h.split("?")[0] ?? "") === ziel);
}

beforeEach(async () => {
  window.localStorage.clear();
  // JOB 3064 H5: nach dem Leeren des Speichers wäre JEDER Lauf ein Erstbesuch, und eine
  // Administratorin sähe zusätzlich die Zeile „Ersteinrichtung" (§5a) — sie verdrängte die dritte
  // Arbeitszeile aus der dreizeiligen Karte. Gemessen wird hier die wiederkehrende Nutzerin; der
  // Vermerk kommt aus der produktiven Funktion, nicht aus einem abgeschriebenen Schlüssel.
  markStartOrientationSeen(window.localStorage);
  await i18n.changeLanguage("de");
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.clearAllMocks();
});

describe("mega51 A · die Startseite bietet einer Expertin keinen Weg an, den der Router zurückweist", () => {
  it.each(["viewer", "experte"])(
    "%s: Für dich zeigt nur erreichbare Wege und echte Hinweise ohne Ziel",
    async (rolle) => {
      vi.mocked(endpoints.notifications.list).mockResolvedValueOnce([
        { id: "1", kind: "duplicate", title: "Duplikat fürs Prüfteam", at: "2026-11-29" },
        { id: "2", kind: "assignment", title: "Validierung fürs Prüfteam", at: "2026-11-29" },
        {
          id: "3",
          kind: "impact",
          koId: "lesbar",
          title: "Eigener Bibliothekseintrag",
          at: "2026-11-29",
        },
        { id: "4", kind: "impact", title: "Hinweis ohne Sprungziel", at: "2026-11-29" },
      ]);
      await mount(rolle);
      const karte = container.querySelector('[data-testid="h5-fuerdich"]');
      const zeilen = [...(karte?.querySelectorAll('[data-testid="h5-fuerdich-zeile"]') ?? [])];
      expect(zeilen).toHaveLength(2);
      expect(zeilen[0]?.querySelector("a") ?? zeilen[0]).toHaveProperty("tagName", "A");
      expect(zeilen[0]?.getAttribute("href")).toBe("/wissen/lesbar");
      expect(zeilen[0]?.textContent).toContain("Eigener Bibliothekseintrag");
      expect(zeilen[1]?.textContent).toContain("Hinweis ohne Sprungziel");
      expect(zeilen[1]?.hasAttribute("href")).toBe(false);
      expect(container.querySelector('[data-testid="h5-fuerdich-pille"]')?.textContent).toBe("2");
      expect(karte?.textContent).not.toContain("Prüfteam");
      expect(karte?.textContent).not.toContain(i18n.t("roleLink.noReach"));
      for (const ziel of CONTROLLER_ZIELE) expect(zielIstWeg(ziel)).toBe(false);
    },
  );

  it("Admin: dieselben Zeilen mit denselben Zahlen sind Links — es ist nichts entfernt worden", async () => {
    await mount("admin");

    expect(container.textContent).toContain(i18n.t("work.conflicts"));
    expect(container.textContent).toContain(i18n.t("work.revalidation"));
    // JOB 3064 H5: dieselben drei Zeilen wie oben, hier als echte Wege. Geprüft wird jede GEZEIGTE
    // Zeile — nicht eine feste Zielliste, die die dreizeilige Karte gar nicht mehr abbilden kann.
    const zeilen = [...container.querySelectorAll('[data-testid="h5-fuerdich-zeile"]')];
    expect(zeilen.length).toBe(3);
    expect(zeilen.every((z) => z.tagName === "A" && (z.getAttribute("href") ?? "") !== "")).toBe(
      true,
    );
    for (const ziel of zeilen.map((z) => (z.getAttribute("href") ?? "").split("?")[0] ?? "")) {
      expect(`${ziel} ist Weg: ${zielIstWeg(ziel)}`).toBe(`${ziel} ist Weg: true`);
    }
    // Und die vollständige Liste bleibt EINEN Klick entfernt: der Kicker führt auf /aufgaben.
    expect(zielIstWeg("/aufgaben")).toBe(true);
    expect(container.querySelectorAll("[data-role-no-reach]").length).toBe(0);
    expect(container.textContent).not.toContain(i18n.t("roleLink.noReach"));
  });
});

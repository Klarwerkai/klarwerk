// @vitest-environment jsdom
// AW04/PV05-03: echter Gesprächsclient und Auth-Sitzung über InMemory-App/HTTP im selben Prozess.
// Nur fiktive gespeicherte Antwortbelege. Kein ask/Modell/Provider/Listener/Browser/Office.
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  QueryClient,
  QueryClientProvider,
} from "../../apps/web/node_modules/@tanstack/react-query";
import { act, createElement } from "../../apps/web/node_modules/react";
import { createRoot } from "../../apps/web/node_modules/react-dom/client";
import { MemoryRouter } from "../../apps/web/node_modules/react-router-dom";
import { AuthProvider } from "../../apps/web/src/app/AuthContext";
import { NavGuardProvider } from "../../apps/web/src/app/NavGuardContext";
import { RoleProvider } from "../../apps/web/src/app/RoleContext";
import { ToastProvider } from "../../apps/web/src/app/ToastContext";
import { KlaraVorschau } from "../../apps/web/src/components/klara-vorschau/KlaraVorschau";
import {
  einwilligen,
  fadenAus,
  hilfe,
  leseEcht,
  neuesGespraech,
  pruefeEcht,
  vergiss,
} from "../../apps/web/src/components/klara-vorschau/echt";
import {
  fuegeAbgewiesenHinzu,
  leseEingabe,
  setzeEingabe,
} from "../../apps/web/src/components/klara-vorschau/eingabe";
import { zuruecksetzenGanz } from "../../apps/web/src/components/klara-vorschau/zustand";
import i18n from "../../apps/web/src/i18n";
import {
  anfrageEpoche,
  rechtekontextGesehen,
  rechtekontextZuruecksetzen,
} from "../../apps/web/src/lib/rechtekontext";
import { SESSION_REFRESH_MS } from "../../apps/web/src/lib/sessionState";
import { Begleiter } from "../../apps/web/src/pages/Begleiter";
import { AppShell } from "../../apps/web/src/shell/AppShell";
import { assembleServices, buildApp, inMemoryRepos } from "../../services/app/src/build-app";
import type { KlaraGespraech } from "../../services/app/src/klara-gespraech";
import { type AnswerEvidenceSnapshot, hashAnswerSnapshot } from "../../services/ask";
import { bis, klick, medienStub, q, ruhe, tippe } from "../fe003-tutorial-fragen/huelle";

const BASIS = "/api/me/klara/gespraeche";
const MARKE = "Fiktive-AW04-Clientquelle-Nord";
const MISCHTEXT = `${MARKE}: Druckwert 73; allgemeine Empfehlung: regelmäßig prüfen.`;
const EIGEN = "Meine freie eigene Arbeitsnotiz für morgen.";
const FREI = { pfad: "/fragen", seitenName: "Fragen", objekt: "Eigene Frage" };
const PASSWORT = "Aw04-fiktives-Kennwort-3";
type Konto = { id: string; token: string };
let services: ReturnType<typeof assembleServices>;
let app: ReturnType<typeof buildApp>;
let anna: Konto;
let admin: Konto;
let root: ReturnType<typeof createRoot> | null = null;
let qc: QueryClient;
let container: HTMLDivElement;
let nachAntwort: ((pfad: string, methode: string, r: Response) => Promise<Response>) | null = null;
const abrufe: { pfad: string; status: number; rechte: string | null }[] = [];

async function auf(
  wer: Konto | null,
  method: "GET" | "POST" | "PUT",
  url: string,
  payload?: Record<string, unknown>,
) {
  return app.inject({
    method,
    url,
    headers: wer ? { authorization: `Bearer ${wer.token}` } : {},
    ...(payload ? { payload } : {}),
  });
}
async function anmelden(email: string): Promise<Konto> {
  const r = await auf(null, "POST", "/api/auth/login", { email, password: PASSWORT });
  expect(r.statusCode, r.body).toBe(200);
  const token = r.json<{ token: string }>().token;
  const me = await app.inject({
    url: "/api/auth/me",
    headers: { authorization: `Bearer ${token}` },
  });
  expect(me.statusCode, me.body).toBe(200);
  return { id: me.json<{ id: string }>().id, token };
}

beforeEach(async () => {
  localStorage.clear();
  sessionStorage.clear();
  vergiss();
  zuruecksetzenGanz();
  rechtekontextZuruecksetzen();
  medienStub();
  await i18n.changeLanguage("de");
  abrufe.length = 0;
  nachAntwort = null;
  services = assembleServices(inMemoryRepos());
  app = buildApp(services);
  expect(
    (
      await auf(null, "POST", "/api/auth/register", {
        name: "AW04 Admin",
        email: "admin-client@klarwerk.test",
        password: PASSWORT,
      })
    ).statusCode,
  ).toBe(201);
  admin = await anmelden("admin-client@klarwerk.test");
  expect(
    (
      await auf(admin, "POST", "/api/users", {
        name: "Anna fiktiv",
        email: "anna-client@klarwerk.test",
        password: PASSWORT,
        role: "experte",
      })
    ).statusCode,
  ).toBe(201);
  anna = await anmelden("anna-client@klarwerk.test");
  vi.stubGlobal(
    "fetch",
    async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
      const pfad =
        new URL(url, "http://klarwerk.test").pathname + new URL(url, "http://klarwerk.test").search;
      if (!url.startsWith("/api/") || pfad.startsWith("/api/ask"))
        throw new Error("Kein externer, Modell- oder Ask-Aufruf in dieser Clientprobe.");
      const methode = init?.method ?? "GET";
      if (methode !== "GET" && methode !== "POST" && methode !== "PUT" && methode !== "DELETE")
        throw new Error("Nicht benötigte Methode");
      const r = await app.inject({
        method: methode,
        url: pfad,
        headers: {
          authorization: `Bearer ${anna.token}`,
          ...Object.fromEntries(new Headers(init?.headers)),
        },
        ...(typeof init?.body === "string" ? { payload: init.body } : {}),
      });
      const headers = new Headers();
      for (const [k, v] of Object.entries(r.headers))
        if (v !== undefined) headers.set(k, Array.isArray(v) ? v.join(", ") : String(v));
      abrufe.push({ pfad, status: r.statusCode, rechte: headers.get("x-klarwerk-rechtekontext") });
      const antwort = new Response(r.statusCode === 204 ? null : r.body, {
        status: r.statusCode,
        headers,
      });
      return nachAntwort ? nachAntwort(pfad, methode, antwort) : antwort;
    },
  );
});
afterEach(async () => {
  await act(async () => {
    root?.unmount();
  });
  root = null;
  qc?.clear();
  container?.remove();
  vergiss();
  zuruecksetzenGanz();
  rechtekontextZuruecksetzen();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  await app.close();
});

async function bestand(antworten = 1, freigegebeneFassung = false) {
  const kos = [];
  for (const title of [MARKE, "Freie fiktive Checkliste"]) {
    let ko = await services.ko.create({
      title,
      statement: `${title}: Prüfhinweis.`,
      type: "best_practice",
      category: "AW04 fiktiv",
      confidentiality: "intern",
      author: admin.id,
    });
    if (freigegebeneFassung) {
      ko = await services.ko.revise(
        ko.id,
        { statement: `${title}: freigegebener Satz.` },
        admin.id,
      );
      const freigabe = await auf(admin, "PUT", `/api/kos/${ko.id}`, { action: "admin-validate" });
      expect(freigabe.statusCode, freigabe.body).toBe(200);
      expect(ko.version).toBe(2);
    }
    await services.ko.setQuellrechte(ko.id, { stufe: "intern", leser: [anna.id] }, admin.id);
    kos.push(ko);
  }
  const geheim = kos[0];
  if (!geheim) throw new Error("Fiktive Quelle fehlt");
  const bezug = {
    pfad: `/wissen/${geheim.id}`,
    seitenName: "Wissen",
    objekt: MARKE,
    koId: geheim.id,
    fassung: geheim.version,
  };
  const r = await auf(anna, "POST", BASIS, { objektbezug: bezug });
  expect(r.statusCode, r.body).toBe(201);
  const id = r.json<{ gespraech: KlaraGespraech }>().gespraech.id;
  expect(
    (await auf(anna, "PUT", `${BASIS}/${id}/einwilligung`, { erteilt: true })).statusCode,
  ).toBe(200);
  expect(
    (
      await auf(anna, "POST", `${BASIS}/${id}/nachrichten`, {
        von: "du",
        modus: "frage",
        text: EIGEN,
        objektbezug: FREI,
      })
    ).statusCode,
  ).toBe(201);
  const antwortId = `aw04-client-${id}`;
  expect(
    await services.answerSnapshots.createRecord({
      answerId: antwortId,
      askExecutionId: `lauf-${id}`,
      createdAt: new Date().toISOString(),
      schemaVersion: 1,
      owner: { kind: "user", userId: anna.id },
    }),
  ).toBe(true);
  const snapshot: AnswerEvidenceSnapshot = {
    answerId: antwortId,
    snapshotRevision: 1,
    supersedesSnapshotRevision: null,
    schemaVersion: 1,
    capturedAt: new Date().toISOString(),
    citedSources: kos.map((k) => k.id),
    evidence: kos.map((k) => ({
      knowledgeObjectId: k.id,
      knowledgeObjectVersion: k.version,
      evidenceRole: "carrying",
      sourceRecordId: null,
      sourceRecordIdReason: "no_source_anchor",
      locator: null,
      locatorReason: "no_source_anchor",
      validationReferenceAbsenceReason: "NOT_AVAILABLE_AT_EXECUTION",
    })),
    resolutionId: null,
    resolutionIdReason: "w1_not_on_answer_path",
    validationDecisionRef: null,
    validationDecisionRefReason: "w3_23_ref_liegt_je_evidence",
    status: "INCOMPLETE",
    integrityHash: "",
    generationMode: "deterministic",
  };
  expect(
    await services.answerSnapshots.appendSnapshot({
      ...snapshot,
      integrityHash: hashAnswerSnapshot(snapshot),
    }),
  ).toBe(true);
  for (let i = 0; i < antworten; i++) {
    const r = await auf(anna, "POST", `${BASIS}/${id}/nachrichten`, {
      von: "klara",
      modus: "ohne_ki",
      text: MISCHTEXT,
      objektbezug: bezug,
      antwortId,
      quellen: kos.map((k) => k.id),
      quellenAngaben: kos.map((k) => ({
        koId: k.id,
        titel: k.title,
        fassung: k.version,
        geprueft: freigegebeneFassung,
        ...(freigegebeneFassung ? { originalstelle: k.statement } : {}),
      })),
    });
    expect(r.statusCode, r.body).toBe(201);
  }
  return { id, geheim, antwortId };
}
async function montiere(begleiter = false) {
  vi.useFakeTimers({ toFake: ["Date", "setInterval", "clearInterval"] });
  qc = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () =>
    root?.render(
      createElement(
        QueryClientProvider,
        { client: qc },
        createElement(
          AuthProvider,
          null,
          createElement(
            RoleProvider,
            null,
            createElement(
              ToastProvider,
              null,
              createElement(
                NavGuardProvider,
                null,
                createElement(
                  MemoryRouter,
                  { initialEntries: [begleiter ? "/begleiter" : "/fragen"] },
                  begleiter
                    ? createElement(AppShell, null, createElement(Begleiter))
                    : createElement<NonNullable<Parameters<typeof KlaraVorschau>[0]>>(
                        KlaraVorschau,
                        {
                          betriebsart: "produkt",
                        },
                      ),
                ),
              ),
            ),
          ),
        ),
      ),
    ),
  );
  const figur = begleiter ? "begleiter-figur" : "klara-figur";
  await bis(() => Boolean(q(document, figur)), 160);
  await klick(q(document, figur));
  await bis(() => leseEcht().laden === "bereit", 160);
  await ruhe();
}

it("PV05-03 Client: normaler erfolgreicher Sessiontakt entfernt gesperrten Mischtext bei gleicher Konto-ID und gleichem Rechteheader", async () => {
  const b = await bestand();
  await montiere();
  expect(document.body.textContent).toContain(MISCHTEXT);
  expect(document.body.textContent).toContain(EIGEN);
  const davor = await auf(anna, "GET", "/api/auth/me");
  const meVorher = abrufe.filter((a) => a.pfad === "/api/auth/me").length;
  await services.ko.setQuellrechte(b.geheim.id, { stufe: "intern", leser: [] }, admin.id);
  expect((await auf(anna, "GET", `/api/kos/${b.geheim.id}`)).statusCode).toBe(404);
  const danach = await auf(anna, "GET", "/api/auth/me");
  expect(danach.headers["x-klarwerk-rechtekontext"]).toBe(
    davor.headers["x-klarwerk-rechtekontext"],
  );
  expect(danach.json<{ id: string }>().id).toBe(anna.id);
  await act(async () => {
    await vi.advanceTimersByTimeAsync(SESSION_REFRESH_MS);
  });
  await bis(
    () => abrufe.filter((a) => a.pfad === "/api/auth/me" && a.status === 200).length > meVorher,
    160,
  );
  await ruhe();
  expect(leseEcht().kontoId).toBe(anna.id);
  expect(document.body.textContent).not.toContain(MARKE);
  expect(document.body.textContent).not.toContain("Druckwert 73");
  expect(document.body.textContent).toContain(EIGEN);
});

async function entziehen(b: Awaited<ReturnType<typeof bestand>>) {
  await services.ko.setQuellrechte(b.geheim.id, { stufe: "intern", leser: [] }, admin.id);
  expect((await auf(anna, "GET", `/api/kos/${b.geheim.id}`)).statusCode).toBe(404);
}

/** Nur die fertige lokale HTTP-Antwort anhalten, keine fremden Netze oder Dienste. */
function halteNaechsteAntwort(pfad: string, methode = "GET") {
  let hinein: () => void = () => {};
  let weiter: () => void = () => {};
  const eingetreten = new Promise<void>((resolve) => {
    hinein = resolve;
  });
  const freigabe = new Promise<void>((resolve) => {
    weiter = resolve;
  });
  nachAntwort = async (p, m, r) => {
    if (p !== pfad || m !== methode) return r;
    nachAntwort = null;
    hinein();
    await freigabe;
    return r;
  };
  return { eingetreten, weiter };
}

it.each(["Entzug", "Fristablauf", "Netzverlust", "Kontowechsel"])(
  "Begleiter lässt die zitierte Fassung und den Fokus beim Auffrischen offen und schließt bei %s",
  async (ende) => {
    const b = await bestand(1, true);
    const pfad = `${BASIS}/${b.id}`;
    // jsdom stellt HTMLDialogElement ohne die beiden nativen Fensteroperationen bereit.
    const prototyp = HTMLDialogElement.prototype;
    const modal = Object.getOwnPropertyDescriptor(prototyp, "showModal");
    const schliessen = Object.getOwnPropertyDescriptor(prototyp, "close");
    prototyp.showModal = function () {
      this.open = true;
    };
    prototyp.close = function () {
      this.open = false;
    };
    try {
      await montiere(true);
      const feld = q<HTMLInputElement>(document, "begleiter-eingabe");
      const link = document.querySelector<HTMLAnchorElement>(
        `a[aria-haspopup="dialog"][href^="/wissen/${b.geheim.id}"]`,
      );
      const beleg = q<HTMLDetailsElement>(document, "klara-quellen-details");
      if (!feld || !link || !beleg) throw new Error("Quelle, Beleg oder Eingabe fehlt.");
      await tippe(feld, "Meine offene Rückfrage");
      await klick(beleg.querySelector("summary"));
      await klick(link);
      const fenster = q<HTMLDialogElement>(document, "begleiter-vergleich-quelle");
      if (!fenster) throw new Error("Quellfenster fehlt.");
      await bis(() => Boolean(q(fenster, "quellenfokus-zitat")));
      const historie = q<HTMLDetailsElement>(fenster, "quellenfokus-historie");
      const fokus = historie?.querySelector("summary");
      await klick(fokus);
      fokus?.focus();
      const weiterhinOffen = () => {
        expect(q(document, "begleiter-vergleich-quelle")).toBe(fenster);
        expect(fenster.open).toBe(true);
        expect(q(fenster, "gespeicherte-fassung")?.dataset.fassung).toBe("2");
        expect(q(fenster, "quellenfokus-zitat")?.querySelector("mark")?.textContent).toBe(
          b.geheim.statement,
        );
        expect(document.activeElement).toBe(fokus);
        expect(historie?.open).toBe(true);
        expect(beleg.open).toBe(true);
        expect(feld.value).toBe("Meine offene Rückfrage");
      };
      weiterhinOffen();
      for (let takt = 0; takt < 2; takt++) {
        const haelt = halteNaechsteAntwort(pfad);
        try {
          await act(() => vi.advanceTimersByTimeAsync(15_000));
          await haelt.eingetreten;
          weiterhinOffen();
        } finally {
          haelt.weiter();
          await ruhe();
        }
        weiterhinOffen();
      }
      if (ende === "Entzug") {
        await entziehen(b);
        await act(() => vi.advanceTimersByTimeAsync(15_000));
        await bis(() => Boolean(q(document, "klara-inhalt-nicht-verfuegbar")));
        expect(q(document, "klara-inhalt-nicht-verfuegbar")).not.toBeNull();
      } else if (ende === "Fristablauf") {
        const haelt = halteNaechsteAntwort(pfad);
        try {
          await act(() => vi.advanceTimersByTimeAsync(15_000));
          await haelt.eingetreten;
          await act(() => vi.advanceTimersByTimeAsync(44_999));
          weiterhinOffen();
          await act(() => vi.advanceTimersByTimeAsync(1));
          expect(q(document, "begleiter-vergleich-quelle")).toBeNull();
        } finally {
          haelt.weiter();
          await ruhe();
        }
      } else if (ende === "Netzverlust") {
        act(() => window.dispatchEvent(new Event("offline")));
      } else {
        anna = admin;
        await act(() => qc.refetchQueries({ queryKey: ["auth", "me"] }));
        await bis(() => leseEcht().kontoId === admin.id && leseEcht().laden === "bereit");
        expect(leseEcht().kontoId).toBe(admin.id);
      }
      expect(q(document, "begleiter-vergleich-quelle")).toBeNull();
      expect(document.body.textContent).not.toContain(MARKE);
      expect(document.querySelector(`a[href^="/wissen/${b.geheim.id}"]`)).toBeNull();
      expect(q<HTMLInputElement>(document, "begleiter-eingabe")?.value).toBe(
        ende === "Kontowechsel" ? "" : "Meine offene Rückfrage",
      );
    } finally {
      if (ende === "Netzverlust") {
        act(() => window.dispatchEvent(new Event("online")));
        await ruhe();
      }
      if (modal) Object.defineProperty(prototyp, "showModal", modal);
      else Reflect.deleteProperty(prototyp, "showModal");
      if (schliessen) Object.defineProperty(prototyp, "close", schliessen);
      else Reflect.deleteProperty(prototyp, "close");
    }
  },
);

it.each([
  [
    "de",
    "Quellenzugriff wird geprüft …",
    "Dieser gespeicherte Inhalt ist derzeit nicht verfügbar.",
  ],
  ["en", "Checking source access …", "This saved content is currently unavailable."],
  [
    "nl",
    "Toegang tot bronnen wordt gecontroleerd …",
    "Deze opgeslagen inhoud is momenteel niet beschikbaar.",
  ],
])(
  "Begleiter %s erneuert drei Antworten über 60 s und prüft nach Rückkehr die heutigen Leserechte",
  async (sprache, pruefung, entzogen) => {
    const b = await bestand(3);
    const pfad = `${BASIS}/${b.id}`;
    const lesungen = () => abrufe.filter((a) => a.pfad === pfad).length;
    const antworten = () => document.querySelectorAll('[data-testid="klara-antworttext"]');
    const sichtbarkeit = vi.spyOn(document, "visibilityState", "get").mockReturnValue("visible");
    try {
      await montiere(true);
      await act(() => i18n.changeLanguage(sprache));
      const abrufeVorher = lesungen();
      expect(antworten()).toHaveLength(3);
      for (let i = 1; i <= 5; i++) {
        await act(() => vi.advanceTimersByTimeAsync(15_000));
        await bis(() => leseEcht().laden === "bereit");
        expect(lesungen()).toBe(abrufeVorher + i);
        expect([...antworten()].map((a) => a.textContent)).toEqual([
          MISCHTEXT,
          MISCHTEXT,
          MISCHTEXT,
        ]);
        expect(document.querySelector(`a[href^="/wissen/${b.geheim.id}"]`)).not.toBeNull();
      }

      sichtbarkeit.mockReturnValue("hidden");
      act(() => document.dispatchEvent(new Event("visibilitychange")));
      await act(() => vi.advanceTimersByTimeAsync(60_000));
      expect(lesungen()).toBe(abrufeVorher + 5);
      expect(document.body.textContent).not.toContain(MARKE);
      expect(JSON.stringify(leseEcht())).not.toContain(b.antwortId);
      await entziehen(b);
      const haelt = halteNaechsteAntwort(pfad);
      try {
        sichtbarkeit.mockReturnValue("visible");
        act(() => {
          document.dispatchEvent(new Event("visibilitychange"));
          window.dispatchEvent(new Event("focus"));
        });
        await haelt.eingetreten;
        expect(lesungen()).toBe(abrufeVorher + 6);
        expect(q(document, "klara-echt-hinweis")?.textContent).toBe(pruefung);
        expect(
          document.querySelectorAll('[data-testid="klara-nachricht"][data-modus="fehler"]'),
        ).toHaveLength(0);
        expect(document.body.textContent).not.toContain(MARKE);
        expect(document.body.textContent).toContain(EIGEN);
      } finally {
        haelt.weiter();
      }
      await bis(() => leseEcht().laden === "bereit");
      const fehlend = document.querySelectorAll('[data-testid="klara-inhalt-nicht-verfuegbar"]');
      expect([...fehlend].map((e) => e.textContent)).toEqual([entzogen, entzogen, entzogen]);
      expect(q(document, "klara-echt-hinweis")?.textContent).toBe("");
      expect(antworten()).toHaveLength(0);
      expect(document.body.textContent).not.toContain(MARKE);
      expect(document.querySelector(`a[href^="/wissen/${b.geheim.id}"]`)).toBeNull();

      await klick(q(document, "begleiter-figur"));
      act(() => window.dispatchEvent(new Event("focus")));
      await act(() => vi.advanceTimersByTimeAsync(30_000));
      expect(lesungen()).toBe(abrufeVorher + 6);
    } finally {
      sichtbarkeit.mockRestore();
    }
  },
);

it.each(["nachricht", "einwilligung"] as const)(
  "PV05-03 Client: vollständiges bereinigtes %s-Echo ersetzt auch alte geladene Zeilen",
  async (weg) => {
    const b = await bestand();
    await montiere();
    await entziehen(b);
    expect(document.body.textContent).toContain(MARKE); // Vor dem neuen Echo noch der konkrete alte Cache.
    await act(async () => {
      if (weg === "nachricht") await hilfe("Eigene neue freie Bitte", "Freie Hilfe", FREI);
      else await einwilligen(false, FREI, i18n.t);
    });
    expect(document.body.textContent).not.toContain(MARKE);
    expect(JSON.stringify(leseEcht())).not.toContain(b.antwortId);
    expect(document.body.textContent).toContain(EIGEN);
  },
);

it("PV05-03 Client: erkannter Rechtewechsel verbirgt Altinhalt bereits während verzögerter/fehlgeschlagener Prüfung; Regrant braucht frischen Server", async () => {
  const b = await bestand();
  await montiere();
  await entziehen(b);
  const h = halteNaechsteAntwort(`${BASIS}/${b.id}`);
  await act(async () => {
    rechtekontextGesehen("aw04-neue-rechte-epoche", anfrageEpoche());
  });
  try {
    await h.eingetreten;
    expect(document.body.textContent).not.toContain(MARKE);
    expect(document.body.textContent).toContain(EIGEN);
  } finally {
    h.weiter();
  }
  await bis(() => leseEcht().laden === "bereit");
  nachAntwort = async (p, _m, r) =>
    p === `${BASIS}/${b.id}`
      ? new Response(
          JSON.stringify({ error: "INTERNAL", message: "Fiktive Transportgegenprobe" }),
          { status: 503 },
        )
      : r;
  await act(async () => {
    await pruefeEcht(anna.id, i18n.t);
  });
  expect(leseEcht().laden).toBe("fehler");
  expect(document.body.textContent).not.toContain(MARKE);
  expect(document.body.textContent).toContain(EIGEN);
  nachAntwort = null;
  await services.ko.setQuellrechte(b.geheim.id, { stufe: "intern", leser: [anna.id] }, admin.id);
  await act(async () => {
    await pruefeEcht(anna.id, i18n.t);
  });
  expect(document.body.textContent).toContain(MISCHTEXT);
});

it("PV05-03 Client: verspätete alte Wiederprüfantwort setzt heutige bereinigte Zeilen nicht zurück", async () => {
  const b = await bestand();
  await montiere();
  const h = halteNaechsteAntwort(`${BASIS}/${b.id}`);
  const alt = pruefeEcht(anna.id, i18n.t);
  try {
    await h.eingetreten;
    await entziehen(b);
    await act(async () => {
      await pruefeEcht(anna.id, i18n.t);
    });
    expect(document.body.textContent).not.toContain(MARKE);
  } finally {
    h.weiter();
    await act(async () => {
      await alt;
    });
  }
  expect(document.body.textContent).not.toContain(MARKE);
  expect(document.body.textContent).toContain(EIGEN);
});

it.each(["neues", "vergessen", "konto", "Begleiterkonto"] as const)(
  "PV05-03 Client: eine gehaltene alte Antwort überschreibt %s nicht",
  async (weg) => {
    const b = await bestand();
    await montiere(weg === "Begleiterkonto");
    const h = halteNaechsteAntwort(`${BASIS}/${b.id}`);
    const alt = pruefeEcht(anna.id, i18n.t);
    let neuesId: string | null = null;
    try {
      await h.eingetreten;
      if (weg === "neues") {
        await act(async () => {
          await neuesGespraech(FREI, i18n.t);
        });
        neuesId = leseEcht().gespraech?.id ?? null;
        expect(neuesId).not.toBe(b.id);
      } else if (weg === "vergessen") {
        act(() => vergiss());
      } else {
        expect(
          (
            await auf(admin, "POST", "/api/users", {
              name: "Bert fiktiv",
              email: "bert-client@klarwerk.test",
              password: PASSWORT,
              role: "experte",
            })
          ).statusCode,
        ).toBe(201);
        anna = await anmelden("bert-client@klarwerk.test");
        await act(async () => {
          await qc.refetchQueries({ queryKey: ["auth", "me"] });
        });
        await bis(() => leseEcht().kontoId === anna.id && leseEcht().laden === "bereit");
      }
    } finally {
      h.weiter();
      await act(async () => {
        await alt;
      });
    }
    expect(leseEcht().gespraech?.id ?? null).toBe(neuesId);
    expect(document.body.textContent).not.toContain(MARKE);
    if (weg === "Begleiterkonto") expect(document.body.textContent).not.toContain(EIGEN);
  },
);

it("Begleiter verwirft beim Netzverlust auch die verspätete Lesung und öffnet dieselbe Auswahl erst mit frischen Rechten", async () => {
  const b = await bestand();
  await montiere(true);
  expect(document.body.textContent).toContain(MISCHTEXT);
  const pfad = `${BASIS}/${b.id}`;
  const haelt = halteNaechsteAntwort(pfad);
  try {
    act(() => window.dispatchEvent(new Event("focus")));
    await haelt.eingetreten;
    act(() => window.dispatchEvent(new Event("offline")));
    expect(document.body.textContent).toContain("Der Server ist nicht erreichbar.");
  } finally {
    haelt.weiter();
  }
  await ruhe();
  expect(document.body.textContent).not.toContain(MARKE);
  expect(JSON.stringify(leseEcht())).not.toContain(b.antwortId);
  expect(leseEcht().gespraech?.id).toBe(b.id);
  nachAntwort = async (p, _m, r) => (p === pfad ? new Response("{}", { status: 503 }) : r);
  act(() => window.dispatchEvent(new Event("online")));
  await bis(() => Boolean(q(document, "klara-echt-ladefehler")));
  expect(q(document, "klara-echt-ladefehler")?.textContent).toContain("503");
  expect(document.body.textContent).not.toContain(MARKE);
  nachAntwort = null;
  await klick(q(document, "klara-echt-nochmal-laden"));
  await bis(() => leseEcht().laden === "bereit");
  expect(leseEcht().gespraech?.id).toBe(b.id);
  expect(document.body.textContent).toContain(MISCHTEXT);
});

it("PV05-03 Client: eigene laufende Nachricht, Eingabe, abgewiesener Entwurf und freier Faden überstehen Wiederprüfung desselben Gesprächs", async () => {
  const b = await bestand();
  await montiere();
  const h = halteNaechsteAntwort(`${BASIS}/${b.id}/nachrichten`, "POST");
  const eigeneBitte = "Meine noch lokale freie Bitte";
  act(() => {
    setzeEingabe(anna.id, "Mein nicht gesendeter Entwurf");
    expect(fuegeAbgewiesenHinzu(anna.id, "Mein abgewiesener Entwurf", null)).toBe(true);
  });
  const entwurf = sessionStorage.getItem("klarwerk.assistenz.eingabe");
  const eigene = hilfe(eigeneBitte, "Freie Hilfe", FREI);
  try {
    await h.eingetreten;
    expect(
      leseEcht().nachrichten.some((n) => n.text === eigeneBitte && n.gespeichert === "laeuft"),
    ).toBe(true);
    // Ein anderes Tab hat ein neueres aktuelles Gespräch. Geprüft wird das hier geöffnete Original.
    expect((await auf(anna, "POST", BASIS, { objektbezug: FREI })).statusCode).toBe(201);
    await entziehen(b);
    await act(async () => {
      await pruefeEcht(anna.id, i18n.t);
    });
    expect(leseEcht().gespraech?.id).toBe(b.id);
    expect(
      leseEcht().nachrichten.some((n) => n.text === eigeneBitte && n.gespeichert === "laeuft"),
    ).toBe(true);
    expect(leseEingabe()).toBe("Mein nicht gesendeter Entwurf");
    expect(sessionStorage.getItem("klarwerk.assistenz.eingabe")).toBe(entwurf);
    expect(fadenAus(leseEcht().nachrichten)).toContain(EIGEN);
    expect(JSON.stringify(fadenAus(leseEcht().nachrichten))).not.toContain(MARKE);
  } finally {
    h.weiter();
    await act(async () => {
      await eigene;
    });
  }
  expect(document.body.textContent).not.toContain(MARKE);
  expect(document.body.textContent).toContain(eigeneBitte);
  expect(leseEcht().nachrichten.filter((n) => n.text === eigeneBitte)).toHaveLength(1);
});

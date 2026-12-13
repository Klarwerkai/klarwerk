// @vitest-environment jsdom
// W3 / AW03-K02: neue Montage auf 86f2/.1017. Definitionen, noch kein Laufbeleg.
// Reale Import-/KO-Dienste, regulär registrierte HTTP-Leserouten und echte Webhooks;
// nur GA-Ablage In-Memory und fetch -> app.inject. Kein Browser-/Office-/Host-/PG-Nachweis.
import { randomUUID } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  QueryClient,
  QueryClientProvider,
} from "../../apps/web/node_modules/@tanstack/react-query";
import { type ReactNode, act, createElement } from "../../apps/web/node_modules/react";
import { createRoot } from "../../apps/web/node_modules/react-dom/client";
import { MemoryRouter } from "../../apps/web/node_modules/react-router-dom";
import type { AnweisungLesestand, KoVersionSnapshot } from "../../apps/web/src/api/types";
import { AuthProvider } from "../../apps/web/src/app/AuthContext";
import { Belegtitel } from "../../apps/web/src/components/Belegtitel";
import {
  GespeicherteFassung,
  GespeicherteFassungAnsicht,
} from "../../apps/web/src/components/GespeicherteFassung";
import { ZitierteQuellansicht } from "../../apps/web/src/components/ZitierteQuellansicht";
import { LesestandAnsicht } from "../../apps/web/src/components/gesamtanweisung/LesestandAnsicht";
import i18n from "../../apps/web/src/i18n";
import { zitatAusFragment, zitatFragment } from "../../apps/web/src/lib/belegstelle";
import { formatKoTimestamp } from "../../apps/web/src/lib/koDates";
import { leseGespeicherteFassung, notizPruefbezug } from "../../apps/web/src/lib/objektbezug";
import { quellabschnitteAus as webAbschnitte } from "../../apps/web/src/lib/quellabschnitt";
import { buildApp, buildServices } from "../../services/app/src/build-app";
import { sichtbarkeitsfilterFuer } from "../../services/app/src/sichtbarkeit";
import { quellabschnitteAus } from "../../services/knowledge-object";
import { GesamtanweisungDienst } from "../../services/knowledge-object/src/gesamtanweisung-service";
import type { ImportItem } from "../../services/library-analytics";
import { InMemoryAnweisungRepo } from "../wiki-gesamtanweisung/pruefstand";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

type App = ReturnType<typeof buildApp>;
type Auth = { authorization: string };
const OFFEN = sichtbarkeitsfilterFuer({ id: "w3-autor", role: "admin" });
const apps: App[] = [];
const mounts: { root: ReturnType<typeof createRoot>; container: HTMLDivElement }[] = [];
const clients: QueryClient[] = [];

beforeEach(async () => {
  vi.stubEnv("KLARWERK_SKIP_KEYCHAIN", "1");
  await i18n.changeLanguage("de");
});
afterEach(async () => {
  await act(async () => {
    for (const { root } of mounts.splice(0)) root.unmount();
  });
  for (const client of clients.splice(0)) client.clear();
  for (const container of document.querySelectorAll("[data-w3-mount]")) container.remove();
  for (const app of apps.splice(0)) await app.close();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

async function zeichne(element: ReactNode) {
  const container = document.createElement("div");
  container.dataset.w3Mount = "";
  document.body.appendChild(container);
  const root = createRoot(container);
  mounts.push({ root, container });
  await act(async () => root.render(element));
  return container;
}

async function anmelden(app: App, email: string): Promise<Auth> {
  const res = await app.inject({
    method: "POST",
    url: "/api/auth/login",
    payload: { email, password: "fiktiv12345" },
  });
  expect(res.statusCode, res.body).toBe(200);
  return { authorization: `Bearer ${res.json().token}` };
}

async function bestand() {
  const services = buildServices();
  const app = buildApp(services);
  apps.push(app);
  const registriert = await app.inject({
    method: "POST",
    url: "/api/auth/register",
    payload: { name: "W3 Admin", email: "admin@w3.test", password: "fiktiv12345" },
  });
  expect(registriert.statusCode, registriert.body).toBe(201);
  const admin = await anmelden(app, "admin@w3.test");
  const angelegt = await app.inject({
    method: "POST",
    url: "/api/users",
    headers: admin,
    payload: { name: "W3 Leser", email: "leser@w3.test", password: "fiktiv12345", role: "viewer" },
  });
  expect(angelegt.statusCode, angelegt.body).toBe(201);
  const viewer = await anmelden(app, "leser@w3.test");
  const quelle = (version: number): ImportItem => ({
    title: "Fiktive W3-Pumpenwartung",
    statement: `W3 Quellfassung ${version}`,
    bodyHtml: `<p>W3 Quelltext ${version}.</p>`,
    type: "best_practice",
    category: "W3",
    provider: "Confluence",
    externalId: "W3-SEITE",
    sourceVersion: version,
    url: "https://wiki.example.test/w3",
    confidentiality: "intern",
  });
  for (const version of [7, 8]) {
    await services.library.importJson([quelle(version)], "w3-autor", () => ({ dublette: false }), {
      zielDarf: () => true,
    });
  }
  const [ko] = await services.ko.list();
  if (!ko) throw new Error("W3-Erstimport fehlt");
  await services.ko.revise(ko.id, { statement: "W3 heutige Fachüberarbeitung" }, "w3-autor");
  const fassungen = await services.ko.versionsOf(ko.id);
  expect(fassungen.map((f) => f.version)).toEqual([1, 2, 3]);
  const anker = fassungen
    .find((f) => f.version === 1)
    ?.snapshot.sources.find((s) => s.externalId === "W3-SEITE");
  if (!anker?.sourceRecordId) throw new Error("W3 gebundene Revision fehlt");
  const dienst = new GesamtanweisungDienst({
    ko: services.ko,
    repo: new InMemoryAnweisungRepo(),
    kennung: randomUUID,
    jetzt: () => "2026-10-21T00:00:00.000Z",
  });
  let anweisung = await dienst.anlegen({ titel: "W3 fiktive Anleitung" }, "w3-autor");
  anweisung = await dienst.bausteinAufnehmen(
    anweisung.id,
    anweisung.version,
    { koId: ko.id, koVersion: 1, nachweisHash: null },
    OFFEN,
  );
  return { app, services, admin, viewer, id: ko.id, anker, dienst, anweisung };
}

function revision(app: App, auth: Auth, id: string, sourceRecordId: string) {
  return app.inject({
    method: "GET",
    headers: auth,
    url: `/api/kos/${encodeURIComponent(id)}/quellrevisionen/${encodeURIComponent(sourceRecordId)}`,
  });
}

async function gespeicherteAnsicht(
  f: Awaited<ReturnType<typeof bestand>>,
  auth: Auth,
  element = createElement(GespeicherteFassung, {
    koId: f.id,
    fassung: 1,
    ankerId: f.anker.id,
  }) as ReactNode,
) {
  vi.stubGlobal("fetch", async (input: unknown) => {
    const res = await f.app.inject({ method: "GET", url: String(input), headers: auth });
    // Auch der heutige Rechtekontext-Kopf läuft durch den unveränderten API-Client.
    return {
      status: res.statusCode,
      ok: res.statusCode >= 200 && res.statusCode < 300,
      statusText: String(res.statusCode),
      headers: new Headers(res.headers as HeadersInit),
      text: async () => res.body,
    };
  });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  clients.push(client);
  const container = await zeichne(createElement(QueryClientProvider, { client }, element));
  return { client, container };
}

const marke = (container: HTMLElement, name: string) =>
  container.querySelector<HTMLElement>(`[data-testid="gespeicherte-fassung${name}"]`);

async function bis(soll: () => void) {
  await vi.waitFor(
    async () => {
      await act(async () => {
        await Promise.resolve();
      });
      soll();
    },
    { timeout: 3000, interval: 10 },
  );
}

describe("W3 · gebundene Quelle am heutigen Öffnungsweg", () => {
  it("zeigt die Freigabe der importierten Fassung nach weiteren Freigaben nur mit passendem Beleg", async () => {
    const f = await bestand();
    const { app, services, admin, viewer } = f;
    const neuesKonto = await app.inject({
      method: "POST",
      url: "/api/users",
      headers: admin,
      payload: {
        name: "W3 Folgefreigabe",
        email: "folge@w3.test",
        password: "fiktiv12345",
        role: "admin",
      },
    });
    expect(neuesKonto.statusCode, neuesKonto.body).toBe(201);
    const folge = await anmelden(app, "folge@w3.test");
    const titel = "Importierte Gast-WLAN-Regel";
    await services.library.importJson(
      [
        {
          title: titel,
          statement: "Gast-WLAN ist getrennt.",
          type: "best_practice",
          category: "W3",
          provider: "Confluence",
          externalId: "W3-WLAN",
          sourceVersion: 1,
          confidentiality: "intern",
        },
      ],
      "w3-import",
      () => ({ dublette: false }),
      { zielDarf: () => true },
    );
    const quelle = (await services.ko.list()).find((eintrag) => eintrag.title === titel);
    if (!quelle) throw new Error("Testimport fehlt");
    const url = `/api/kos/${quelle.id}`;
    const lesen = async (fassung: number) => {
      const r = await app.inject({
        method: "GET",
        url: `${url}?belegfassung=${fassung}`,
        headers: viewer,
      });
      expect(r.statusCode, r.body).toBe(200);
      return r.json();
    };
    const freigeben = async (payload: Record<string, unknown>, headers = admin) => {
      const r = await app.inject({ method: "PUT", url, headers, payload });
      expect(r.statusCode, r.body).toBe(200);
    };
    await freigeben({ action: "admin-validate" });
    const original = await lesen(1);
    expect(original).toMatchObject({
      fassung: 1,
      freigegebenVon: expect.any(String),
      freigegebenAm: expect.any(String),
    });
    for (const fassung of [2, 3]) {
      await freigeben(
        {
          action: "revise-release",
          expectedVersion: fassung - 1,
          changes: { statement: `Regel ${fassung}.` },
        },
        folge,
      );
      expect(await lesen(1)).toEqual({ ...original, aktuellBestaetigteFassung: fassung });
    }
    expect((await lesen(3)).freigegebenVon).not.toBe(original.freigegebenVon);
    const { container } = await gespeicherteAnsicht(
      f,
      viewer,
      createElement(AuthProvider, {
        children: createElement(
          MemoryRouter,
          {},
          createElement(ZitierteQuellansicht, {
            koId: quelle.id,
            fassung: 1,
            ankerId: null,
            zitat: "Gast-WLAN ist getrennt.",
          }),
        ),
      }),
    );
    await bis(() =>
      expect(container.querySelector('[data-testid="quellenfokus-freigabe"]')?.textContent).toBe(
        "Autor nicht belegt · Freigegeben von W3 Admin · Fassung 1",
      ),
    );
    const historie = container.querySelector<HTMLDetailsElement>(
      '[data-testid="quellenfokus-historie"]',
    );
    expect(historie?.open).toBe(false);
    await act(async () => historie?.querySelector("summary")?.click());
    expect(historie?.open).toBe(true);
    expect(historie?.textContent).toContain("Fassung 1");
    expect(historie?.textContent).not.toContain("Fassung 3");
    const versionen = await services.ko.versionsOf(quelle.id);
    const nachfolger = versionen.find((v) => v.version === 2);
    expect(nachfolger?.snapshot.annahmeRef?.koVersion).toBe(1);
    const falscherHash = versionen.map((v) => {
      const ref = v.snapshot.annahmeRef;
      return v.version === 2 && ref
        ? { ...v, snapshot: { ...v.snapshot, annahmeRef: { ...ref, auditHash: "ungueltig" } } }
        : v;
    });
    vi.spyOn(services.ko, "versionsOf").mockResolvedValueOnce(falscherHash);
    expect(await lesen(1)).toMatchObject({ freigegebenVon: null, freigegebenAm: null });
  });

  it("vom tatsächlichen Absatzlink zur Quellfassung 7 trotz Re-Sync und manueller Fassung 3", async () => {
    const f = await bestand();
    const vorher = await f.services.ko.versionsOf(f.id);
    const stand = JSON.parse(
      JSON.stringify(await f.dienst.lesen(f.anweisung.id, OFFEN)),
    ) as AnweisungLesestand;
    const absatz = await zeichne(
      createElement(LesestandAnsicht, {
        stand,
        lage: { art: "stand", frisch: true, auffrischungGescheitert: false, offline: false },
        zeit: stand.geaendertAm,
      }),
    );
    const link = absatz.querySelector<HTMLAnchorElement>(
      '[data-testid="ga-lesestand-fassung-oeffnen"]',
    );
    expect(link).not.toBeNull();
    const href = new URL(link?.getAttribute("href") ?? "", "https://klarwerk.example.test");
    expect(href.pathname).toBe(`/wissen/${f.id}`);
    expect(leseGespeicherteFassung(href.searchParams)).toEqual({ fassung: 1, ankerId: f.anker.id });
    expect(stand.bausteine[0]?.quellabschnitte?.[0]).toMatchObject({
      quellfassung: 7,
      quellrevision: f.anker.sourceRecordId,
      fundstelle: "quellseite:W3-SEITE@7",
    });
    const quellinhalt = await revision(f.app, f.viewer, f.id, f.anker.sourceRecordId ?? "");
    expect(quellinhalt.statusCode, quellinhalt.body).toBe(200);
    expect(quellinhalt.json()).toMatchObject({
      uebernommenInFassung: 1,
      abgleich: "bestaetigt",
      inhalt: { statement: "W3 Quellfassung 7", bodyHtml: "<p>W3 Quelltext 7.</p>" },
    });
    const { container } = await gespeicherteAnsicht(f, f.viewer);
    await bis(() =>
      expect(marke(container, "-quellinhalt-aussage")?.textContent).toBe("W3 Quellfassung 7"),
    );
    expect(container.textContent).not.toContain("W3 heutige Fachüberarbeitung");
    expect(container.textContent).not.toContain("W3 Quelltext 8");
    expect((await revision(f.app, f.viewer, f.id, "fremde-revision")).statusCode).toBe(404);
    expect(await f.services.ko.versionsOf(f.id)).toEqual(vorher);
  });

  it("heutige Quellleser, Freigabestufe und Space gelten auch für alte Inhalte und gecachte Abfragen", async () => {
    const f = await bestand();
    const { client, container } = await gespeicherteAnsicht(f, f.viewer);
    await bis(() =>
      expect(marke(container, "-quellinhalt-aussage")?.textContent).toBe("W3 Quellfassung 7"),
    );
    await f.services.ko.setQuellrechte(
      f.id,
      { stufe: "intern", leser: [], version: 8 },
      "w3-autor",
    );
    await act(async () => {
      await client.invalidateQueries({ queryKey: ["ko", f.id] });
    });
    await bis(() => expect(marke(container, "-fehler")).not.toBeNull());
    expect(container.textContent).not.toContain("W3 Quelltext 7");
    for (const auth of [f.admin, f.viewer]) {
      expect((await revision(f.app, auth, f.id, f.anker.sourceRecordId ?? "")).statusCode).toBe(
        404,
      );
    }
    const route = `/api/kos/${f.id}/versions`;
    expect((await f.app.inject({ method: "GET", url: route, headers: f.viewer })).statusCode).toBe(
      404,
    );
    await f.services.ko.setQuellrechte(f.id, { stufe: "intern", version: 8 }, "w3-autor");
    await f.services.ko.setConfidentiality(f.id, "vertraulich", "w3-autor");
    expect((await revision(f.app, f.viewer, f.id, f.anker.sourceRecordId ?? "")).statusCode).toBe(
      404,
    );
    expect((await revision(f.app, f.admin, f.id, f.anker.sourceRecordId ?? "")).statusCode).toBe(
      200,
    );
    await f.services.ko.setLeadingSpace(f.id, "w3-nicht-lesbarer-space", "w3-autor", null);
    expect((await revision(f.app, f.admin, f.id, f.anker.sourceRecordId ?? "")).statusCode).toBe(
      404,
    );
    expect((await f.app.inject({ method: "GET", url: route, headers: f.admin })).statusCode).toBe(
      404,
    );
    // Auch die Absatzprojektion muss den aktuellen Space an dieselbe Sichtbarkeitsregel tragen.
    const danach = await f.dienst.lesen(f.anweisung.id, OFFEN);
    expect(danach.bausteine).toHaveLength(0);
    expect(JSON.stringify(danach)).not.toContain("W3 Quelltext 7");
  });

  it("zeigt den Auszug einer kopierten Langfassung im Kopf und den vollständigen damaligen Text im Artikel", async () => {
    const f = await bestand();
    const [alt] = (await f.services.ko.versionsOf(f.id)) as KoVersionSnapshot[];
    if (!alt) throw new Error("Fassung 1 fehlt");
    const details = "Die Vorschrift für diesen Arbeitsschritt ist dokumentiert. ".repeat(20).trim();
    const schluss = "Diese Ausnahme gilt nur bei Stillstand.";
    const karte = await zeichne(
      createElement(GespeicherteFassungAnsicht, {
        fassung: alt.version,
        ankerId: null,
        lage: {
          art: "da",
          fassungen: [
            {
              ...alt,
              snapshot: {
                ...alt.snapshot,
                statement: `${details} ${schluss}`,
                bodyHtml: `<p>${details}</p><p>${schluss}</p>`,
              },
            },
          ],
        },
      }),
    );
    expect(marke(karte, "-aussage")?.parentElement?.textContent).toContain(
      "Aussage dieser Fassung (Auszug)",
    );
    expect(marke(karte, "-aussage")?.textContent).not.toContain(schluss);
    expect(karte.querySelector(".prose-kw p:last-child")?.textContent).toBe(schluss);
  });

  it("markiert das eindeutige Klara-Zitat nur in der bestellten Fassung, über Inline-Elemente hinweg", async () => {
    const f = await bestand();
    const versionen = (await f.services.ko.versionsOf(f.id)) as KoVersionSnapshot[];
    const [alt] = versionen;
    if (!alt) throw new Error("Fassung 1 fehlt");
    const zitat = "Guest Wi-Fi must not provide access.";
    const fassungen = [
      {
        ...alt,
        snapshot: {
          ...alt.snapshot,
          statement: zitat,
          bodyHtml:
            "<p>Scope: visitors.</p><p>Guest <b>Wi-Fi</b> must<br>not provide access.</p><p>Other sentence.</p>",
        },
      },
      ...versionen.slice(1),
    ];
    const anzeigen = (fassung: number, text: string, html = fassungen[0]?.snapshot.bodyHtml) =>
      zeichne(
        createElement(GespeicherteFassungAnsicht, {
          fassung,
          ankerId: null,
          zitat: zitatAusFragment(zitatFragment(text)),
          lage: {
            art: "da",
            fassungen: [
              { ...alt, snapshot: { ...alt.snapshot, statement: zitat, bodyHtml: html ?? null } },
              ...fassungen.slice(1),
            ],
          },
        }),
      );
    const treffer = (c: HTMLElement) =>
      Array.from(c.querySelectorAll("mark[data-bib-belegstelle]"));
    const richtig = await anzeigen(1, zitat);
    expect(treffer(richtig).map((m) => m.textContent)).toEqual([
      "Guest ",
      "Wi-Fi",
      " must",
      "not provide access.",
    ]);
    expect(richtig.querySelector('[data-testid="quellenfokus-davor"]')?.textContent).toBe(
      "Scope: visitors.",
    );
    expect(richtig.querySelector('[data-testid="quellenfokus-danach"]')?.textContent).toBe(
      "Other sentence.",
    );
    expect(marke(richtig, "-aussage")?.querySelector("mark")?.textContent).toBe(zitat);
    expect(marke(richtig, "-aussage")?.closest("details")).toBeNull();
    expect(treffer(await anzeigen(1, zitat, "<p>Other sentence.</p>"))[0]?.textContent).toBe(zitat);
    const doppelt = await anzeigen(1, zitat, `<p>${zitat}</p><p>${zitat}</p>`);
    expect(treffer(doppelt)).toHaveLength(0);
    expect(doppelt.querySelector('[data-testid="quellenfokus-zitat"]')).toBeNull();
    expect(doppelt.querySelector('[data-testid="quellenfokus-danach"]')).toBeNull();
    expect(doppelt.querySelector('[data-testid="quellenfokus-ohne-zitat"]')?.textContent).toContain(
      "nicht eindeutig",
    );
    expect(treffer(await anzeigen(2, zitat))).toHaveLength(0);
    expect(treffer(await anzeigen(1, "must provide access"))).toHaveLength(0);
    expect(treffer(await anzeigen(1, "uest Wi-Fi"))).toHaveLength(0);
    expect(treffer(await anzeigen(1, "access.Other"))).toHaveLength(0);
    expect(treffer(await anzeigen(1, ""))).toHaveLength(0);
    expect(zitatFragment("x".repeat(601))).toBe("");
    expect(zitatAusFragment("#zitat=one&zitat=two")).toBe("");
  });

  it.each([
    [
      "de",
      "Vollständige Fassung und Quellen",
      "Heutigen Eintrag öffnen",
      "Fassung 3",
      "Zurück zum Satz in Word",
    ],
    [
      "en",
      "Full version and sources",
      "Open the current entry",
      "Version 3",
      "Back to the sentence in Word",
    ],
    [
      "nl",
      "Volledige versie en bronnen",
      "Huidig item openen",
      "Versie 3",
      "Terug naar de zin in Word",
    ],
  ])(
    "öffnet Zitat, Freigabeperson und vollständige Fassung in %s",
    async (lang, volltext, aktuell, sichtbareFassung, wordZurueck) => {
      const f = await bestand();
      const zitat = "W3 heutige Fachüberarbeitung";
      const freigabe = await f.app.inject({
        method: "PUT",
        url: `/api/kos/${f.id}`,
        headers: f.admin,
        payload: { action: "admin-validate" },
      });
      expect(freigabe.statusCode, freigabe.body).toBe(200);
      const gebucht = await f.app.inject({
        method: "GET",
        url: `/api/kos/${f.id}?belegfassung=3`,
        headers: f.viewer,
      });
      const metadaten = gebucht.json();
      expect(metadaten.freigegebenAm).toEqual(expect.any(String));
      expect(metadaten.aktuellBestaetigteFassung).toBe(3);
      await i18n.changeLanguage(lang);
      const { container } = await gespeicherteAnsicht(
        f,
        f.viewer,
        createElement(AuthProvider, {
          children: createElement(
            MemoryRouter,
            {},
            createElement(ZitierteQuellansicht, {
              koId: f.id,
              fassung: 3,
              ankerId: null,
              zitat,
              ausWordDialog: true,
            }),
          ),
        }),
      );
      await bis(() =>
        expect(
          container.querySelector('[data-testid="quellenfokus-freigabe"]')?.textContent,
        ).toContain("W3 Admin"),
      );
      expect(container.querySelector('[data-testid="quellenfokus-zitat"]')?.textContent).toBe(
        zitat,
      );
      const wortlink = container.querySelector('a[href^="/word-addin/quellrueckkehr.html"]');
      expect(wortlink?.textContent).toBe(wordZurueck);
      expect(wortlink?.getAttribute("href")).toBe(`/word-addin/quellrueckkehr.html?lang=${lang}`);
      expect(wortlink?.getAttribute("target")).toBe("_self");
      const byline = container.querySelector('[data-testid="quellenfokus-freigabe"]');
      expect(byline?.textContent).toContain(sichtbareFassung);
      expect(byline?.closest("details")).toBeNull();
      const gespeichert = (await f.services.ko.versionsOf(f.id)).find((v) => v.version === 3);
      expect(marke(container, "-titel")?.textContent).toBe(gespeichert?.snapshot.title);
      const gespeicherteZeit =
        lang === "en"
          ? formatKoTimestamp(gespeichert?.at, "en-GB", "short")
          : formatKoTimestamp(gespeichert?.at, lang);
      expect(marke(container, "-titelzeile")?.textContent).toContain(gespeicherteZeit);
      expect(marke(container, "-titelzeile")?.textContent).toContain("3");
      expect(container.textContent).toContain(formatKoTimestamp(metadaten.freigegebenAm, lang));
      const details = container.querySelector("details");
      expect(details?.open).toBe(false);
      const protokoll = container.querySelector<HTMLDetailsElement>(
        '[data-testid="quellenfokus-protokoll"]',
      );
      expect(protokoll?.open).toBe(false);
      expect(protokoll?.contains(marke(container, "-titelzeile"))).toBe(true);
      await act(async () => protokoll?.querySelector("summary")?.click());
      expect(protokoll?.open).toBe(true);
      expect(protokoll?.textContent).toContain(formatKoTimestamp(metadaten.freigegebenAm, lang));
      const karte = marke(container, "");
      expect(karte?.firstElementChild).toBe(marke(container, "-titel"));
      expect(karte?.children[1]?.contains(marke(container, "-aussage"))).toBe(true);
      expect(karte?.children[2]).toBe(byline);
      const summary = details?.querySelector("summary");
      expect(summary?.textContent).toBe(volltext);
      await act(async () => summary?.click());
      expect(details?.open).toBe(true);
      expect(details?.textContent).toContain("W3 Quelltext 8.");
      const link = container.querySelector('a[data-testid="quellenfokus-aktuell"]');
      expect(link?.textContent).toBe(aktuell);
      expect(link?.getAttribute("href")).toBe(`/wissen/${f.id}`);
    },
  );

  it.each([
    ["de", "Beispiel"],
    ["en", "Example"],
    ["nl", "Voorbeeld"],
  ])("zeigt in %s nur die nachgewiesene Paketkennzeichnung übersetzt", async (lang, zusatz) => {
    await i18n.changeLanguage(lang);
    const titel = "[Beispiel] Guest Wi-Fi separation";
    const paket = await zeichne(createElement(Belegtitel, { titel, demoSeed: true }));
    expect(paket.textContent).toBe(`${zusatz} Guest Wi-Fi separation`);
    expect(paket.querySelector("[title]")?.getAttribute("title")).toBe(titel);
    const eigenerTitel = await zeichne(createElement(Belegtitel, { titel }));
    expect(eigenerTitel.textContent).toBe(titel);
    expect(eigenerTitel.querySelector("[title]")).toBeNull();
    expect(formatKoTimestamp("2026-11-24T12:30:00Z", "en-GB", "short")).toMatch(/^24 Nov 2026 /);
  });

  it("zeigt dem Leser den angenommenen Notizauszug nur an der daraus entstandenen Fassung", async () => {
    const f = await bestand();
    const freigabe = await f.app.inject({
      method: "PUT",
      url: `/api/kos/${f.id}`,
      headers: f.admin,
      payload: { action: "admin-validate" },
    });
    expect(freigabe.statusCode).toBe(200);
    const beleg = {
      notizId: "private-besprechung-18",
      fassung: 2,
      auszug: "Der Einkauf prüft ab 800 Euro.",
    };
    const { proposal } = await f.services.ko.addProposal(f.id, "einkauf", {
      baseVersion: 3,
      statement: "Ab 800 Euro prüft der Einkauf.",
      notizbeleg: beleg,
    });
    const verzeichnis = await f.app.inject({
      method: "GET",
      url: "/api/directory",
      headers: f.viewer,
    });
    const pruefer = verzeichnis
      .json<{ id: string; name: string }[]>()
      .find((konto) => konto.name === "W3 Admin");
    if (!pruefer) throw new Error("Fachprüfer fehlt");
    await f.services.ko.decideProposal(f.id, proposal.id, pruefer.id, "uebernehmen", {
      trust: 100,
    });
    await f.services.ko.reviseUndFreigeben(
      f.id,
      { statement: "Eine spätere Fassung." },
      "wartung",
      { trust: 100, expectedVersion: 4 },
    );
    for (const fassung of [3, 4, 5]) {
      const { container: seite } = await gespeicherteAnsicht(
        f,
        f.viewer,
        createElement(GespeicherteFassung, {
          koId: f.id,
          fassung,
          ankerId: null,
        }),
      );
      await bis(() => expect(marke(seite, "")).not.toBeNull());
      if (fassung === 4) {
        await bis(() =>
          expect(seite.querySelector('[data-testid="beschluss-freigabe"]')?.textContent).toContain(
            "W3 Admin",
          ),
        );
      } else {
        expect(seite.querySelector('[data-testid="beschluss-freigabe"]')).toBeNull();
      }
      expect(seite.textContent?.includes(beleg.auszug)).toBe(fassung === 4);
      expect(seite.innerHTML).not.toContain(beleg.notizId);
    }
  });

  it("alte Anker bleiben ungeprüft und eine fehlende gebundene Fassung bleibt ohne Ersatz", async () => {
    const f = await bestand();
    const saetze = await f.services.ko.versionsOf(f.id);
    const snapshot = saetze[0]?.snapshot;
    if (!snapshot) throw new Error("W3 gespeicherter Inhalt fehlt");
    const {
      externalId: _id,
      sourceVersion: _version,
      sourceRecordId: _revision,
      ...ohneStand
    } = f.anker;
    const alt = { ...ohneStand, excerpt: null, url: "javascript:alert(1)" };
    const anker = [alt];
    expect(webAbschnitte(anker)).toEqual(quellabschnitteAus(anker));
    expect(quellabschnitteAus(anker)?.[0]).toMatchObject({ stand: "ungeprueft", fundstelle: null });
    const fassungen = [
      { ...saetze[0], snapshot: { ...snapshot, sources: anker } },
    ] as KoVersionSnapshot[];
    const container = await zeichne(
      createElement(GespeicherteFassungAnsicht, {
        fassung: 1,
        ankerId: f.anker.id,
        lage: { art: "da", fassungen },
      }),
    );
    expect(marke(container, "-quellinhalt-nicht-erhalten")).not.toBeNull();
    expect(container.querySelector("a")).toBeNull();
    const fehlt = await zeichne(
      createElement(GespeicherteFassungAnsicht, {
        fassung: 99,
        ankerId: null,
        lage: { art: "da", fassungen: saetze as KoVersionSnapshot[] },
      }),
    );
    expect(marke(fehlt, "-fehlt")).not.toBeNull();
    expect(fehlt.textContent).not.toContain("W3 Quelltext 7");
    const unbekannt = await zeichne(
      createElement(GespeicherteFassungAnsicht, {
        fassung: 1,
        ankerId: null,
        lage: {
          art: "da",
          fassungen: [
            { ...fassungen[0], snapshot: { ...snapshot, sources: undefined } },
          ] as unknown as KoVersionSnapshot[],
        },
      }),
    );
    expect(marke(unbekannt, "-quellen-unbekannt")).not.toBeNull();
  });
});

it("bindet den Rückweg an dieselbe private Notiz, ihre Aussage und ihre konkrete Prüfung", () => {
  const notiz = randomUUID();
  const aussage = "aus_0123456789abcdef_2";
  const pruefstand = `ref_${randomUUID()}`;
  const params = new URLSearchParams({ vonNotiz: notiz, aussage, pruefstand });
  const bezug = notizPruefbezug(params);
  expect(bezug?.zurAussage).toBe(`/start?${new URLSearchParams({ notiz, aussage, pruefstand })}`);
  expect(bezug?.anQuelle).toBe(params.toString());
  params.delete("aussage");
  expect(notizPruefbezug(params)).toBeNull();
});

it("öffnet eine jüngere freigegebene Fassung und behält den Rückweg in dieselbe Notiz", async () => {
  const f = await bestand();
  await f.app.inject({
    method: "PUT",
    url: `/api/kos/${f.id}`,
    headers: f.admin,
    payload: { action: "admin-validate" },
  });
  const params = new URLSearchParams({
    vonNotiz: randomUUID(),
    aussage: "aus_0123456789abcdef",
    pruefstand: `ref_${randomUUID()}`,
  });
  const notizbezug = notizPruefbezug(params);
  const { container } = await gespeicherteAnsicht(
    f,
    f.viewer,
    createElement(AuthProvider, {
      children: createElement(
        MemoryRouter,
        {},
        createElement(ZitierteQuellansicht, {
          koId: f.id,
          fassung: 1,
          ankerId: null,
          zitat: "W3 Quelltext 7.",
          notizbezug,
        }),
      ),
    }),
  );
  await bis(() =>
    expect(container.querySelector('[data-testid="quellenfokus-aktuell"]')?.textContent).toBe(
      "Was gilt heute? · Fassung 3",
    ),
  );
  expect(
    container.querySelector('[data-testid="quellenfokus-aktuell"]')?.getAttribute("href"),
  ).toBe(`/wissen/${f.id}?${params}`);
  expect(container.querySelector("a")?.getAttribute("href")).toBe(notizbezug?.zurAussage);
});

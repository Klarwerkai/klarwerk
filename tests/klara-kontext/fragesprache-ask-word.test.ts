// Antwort in der Sprache der Frage — an beiden Flächen des Prüfprotokolls (P-04): der Fragenseite
// (`POST /api/ask`, `selectAnswer`) und der Word-Seitenleiste (`performAsk` des ausgelieferten
// Fensters über `POST /api/klara/sessions/{id}/execute`). Echter Fragedienst, echte Routen, echte
// Auswahl der Originalstelle; nur der Modelltransport und der lokale Lesedienst antworten
// kontrolliert. Die Tests behaupten damit keine Übersetzungsgüte eines echten Modells.
import { readFileSync } from "node:fs";
import Fastify from "fastify";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { AskResponse } from "../../apps/web/src/api/types";
import { selectAnswer, vorlesesprache } from "../../apps/web/src/lib/askResponse";
import { type ReasonerLocale, spracheDerFrage } from "../../apps/web/src/lib/reasonerLocale";
import {
  antwortLesefassung,
  lesefassungDerAntwort,
} from "../../services/app/src/antwort-lesefassung";
import type { KlaraGespraech } from "../../services/app/src/klara-gespraech";
import { KlaraGespraechAusgabe } from "../../services/app/src/klara-gespraech-ausgabe";
import { askRoutes, klaraAusfuehrungRoutes } from "../../services/app/src/routes/ask-routes";
import { KlaraSessionService } from "../../services/app/src/services/klara-session-service";
import { AskService, InMemoryAnswerSnapshotRepo, InMemoryGapRepo } from "../../services/ask";
import { InMemoryKoRepo, KoService } from "../../services/knowledge-object";
import { InMemoryKlaraSessionRepo, ModelProvider, Reasoner } from "../../services/reasoner";
import { quellSegmente, saetze } from "../../services/reasoner/src/provider-model";
import { sindSuchbedingungenBelegt } from "../../services/reasoner/src/suchbedingungen";
import { mitKiFreigabe } from "../../services/reasoner/src/testhelfer-ki-freigabe";
import { panelQuelleAus } from "../support/panelquelle";

const PROBEZEIT = "Die Probezeit beträgt sechs Monate.";
const BRILLE =
  "In der Schleiferei am Nordkai ist beim Arbeiten an den Maschinen eine Schutzbrille zu tragen.";
const WIEDERGABE = {
  en: "Safety goggles must be worn in the grinding shop at Nordkai when working on the machines.",
  nl: "In de slijperij aan de Nordkai is bij het werken aan de machines een veiligheidsbril verplicht.",
} as const;
const THEMA = [
  "goggles",
  "Schutzbrille",
  "veiligheidsbril",
  "grinding",
  "Schleiferei",
  "slijperij",
];

// Die sieben Fragen des Prüfprotokolls, je mit der erwarteten Quelle.
const FRAGEN = [
  ["de", "Was ist die Probezeit?", PROBEZEIT],
  ["de", "Muss ich am Nordkai beim Schleifen meine Augen schützen?", BRILLE],
  ["de", "Muss ich beim Schleifen meine Augen schützen?", BRILLE],
  ["en", "Is eye protection required in the grinding shop at Nordkai?", BRILLE],
  ["en", "Is eye protection required in the grinding shop?", BRILLE],
  ["nl", "Moet je in de slijperij van Nordkai oogbescherming dragen?", BRILLE],
  ["nl", "Moet je in de slijperij oogbescherming dragen?", BRILLE],
] as const;
const EN_OHNE_ORT = "Is eye protection required in the grinding shop?";
// Eine englische Titelfrage, die auch die Enge ohne Modell wörtlich aus der deutschen Regel belegt.
const HALLE =
  "Die Halle ist nach der Arbeit zu fegen und das Tor ist mit dem Schlüssel zu schließen.";
const EN_TITELFRAGE = "What is the Hallenordnung?";

const panelQuelle = panelQuelleAus("apps/web/public/word-addin/taskpane.html");
function schnitt(von: string, bis: string): string {
  const start = panelQuelle.indexOf(von);
  const ende = panelQuelle.indexOf(bis, start);
  expect(start).toBeGreaterThan(0);
  expect(ende).toBeGreaterThan(start);
  return panelQuelle.slice(start, ende);
}
const fragesprachBlock = schnitt("// KW-FRAGESPRACHE-START", "// KW-FRAGESPRACHE-END");
const wordFragesprache = new Function(`${fragesprachBlock}; return wordFragesprache;`)() as (
  frage: string,
  oberflaeche: ReasonerLocale,
) => ReasonerLocale;
const frageweg = [
  schnitt(
    "    function stripAskAnswerMarkdown(answer) {",
    "    // R-0310 (Spiegel von wordAddin.ts#askAbsaetzeLesen):",
  ),
  schnitt("    function askAbsaetzeLesen(body, cited) {", "    // AUFTRAG-JOB507-D4 — Retry-After"),
  schnitt("// KW-KLARA-AI-MARK-START", "// KW-KLARA-AI-MARK-END"),
  schnitt("    function askGradeOf(evidence) {", "    // AUFTRAG-mega34 B2: DERSELBE Hinweis"),
  schnitt("// KW-KLARA-ASK-FETCH-START", "// KW-KLARA-ASK-FETCH-END"),
].join("\n");

interface WordErgebnis {
  kind: string;
  answerId?: string;
  direktvergleich?: { art: string; sprache: string; dokument: string };
  answer?: string;
  absaetze?: { text: string; quellen: string[] }[];
  sources?: string[];
  citedSources?: string[];
  snippet?: string;
  lesefassung?: { sprache: string; original?: string; fehlt?: boolean };
  quellenStand?: Record<string, number>;
  quellenZitate?: Record<string, string>;
  originalstelle?: { id: string; zitierteFassung: number; passage: string };
  lueckeId?: string;
  themenquelle?: { id: string; titel: string; fassung: number; originalstelle?: string };
}
const performAsk = new Function(`${frageweg}; return performAsk;`)() as (
  frage: string,
  locale: string,
  fetchFn: (url: string, init: { headers: Record<string, string>; body: string }) => unknown,
  frist: number,
  kopf: Record<string, string>,
  markierung: string | undefined,
  herkunft: string,
  abbruch: undefined,
  inFragesprache: boolean,
) => Promise<WordErgebnis>;

// Das Modell: wählt die Originalstelle und gibt sie — nur wenn darum gebeten — in der
// Lesesprache wieder. `wiedergeben = false` ist ein Modell, das keine Lesefassung liefert.
const modell = vi.fn(async (_system: string, _eingabe: string): Promise<string> => "");
const lage = {
  satz: BRILLE as string,
  wiedergeben: true,
  // Was das Modell statt der treuen Wiedergabe schreibt (Bens Befunde), sonst `undefined`.
  wiedergabe: undefined as string | undefined,
  // Bens Paarnachfrage: das Modell kopiert in der Klärung den ganzen Fragezusatz.
  vollesPaar: false,
  vorschlag: undefined as "passend" | "erfunden" | "keiner" | undefined,
};
const PROBEZEIT_WIEDERGABE = {
  en: "The probationary period is six months.",
  nl: "De proeftijd bedraagt zes maanden.",
} as const;
// Die gezielte Klärung: das Modell paart den Umstand der Frage mit dem Bedingungssatz des Originals.
const UMSTAND = /when grinding(?: at Nordkai)?|als ik (?:op de Nordkai )?slijp/u;
// Der lokale Lesedienst: kennt die beiden Wiedergaben, gibt Text in der Zielsprache unverändert
// zurück (wie `services/leseuebersetzer/server.py`) und fällt mit `an = false` aus.
const lesedienst = { an: true };
const lesen = vi.fn(async (text: string, sprache: ReasonerLocale): Promise<string | null> => {
  if (!lesedienst.an) return null;
  if (sprache === "de") return text;
  return text === BRILLE
    ? WIEDERGABE[sprache]
    : text === PROBEZEIT
      ? PROBEZEIT_WIEDERGABE[sprache]
      : text;
});

async function aufbau(pruefblatt?: string) {
  const ko = new KoService({ repo: new InMemoryKoRepo() });
  await ko.activateSearchProjectionV2();
  const ids = new Map<string, string>();
  for (const [title, statement] of [
    ["Probezeit", PROBEZEIT],
    ["Nordkai – Schutzbrille in der Schleiferei", BRILLE],
    ["Fahrkarte", "Für den Arbeitsweg stellt die Firma eine Monatskarte für die Bahn bereit."],
    ["Hallenordnung", HALLE],
  ] as const) {
    const angelegt = await ko.create({
      title,
      statement,
      type: "best_practice",
      category: "Betrieb",
      author: "peter",
      confidentiality: "intern",
    });
    if (pruefblatt && statement === BRILLE)
      await ko.revise(angelegt.id, { statement, bodyHtml: pruefblatt }, "peter");
    await ko.setValidationState(angelegt.id, { status: "validiert", trust: 90 });
    ids.set(statement, angelegt.id);
  }
  const reasoner = new Reasoner(
    new ModelProvider({ name: "cloud:openai:test", complete: (s, e) => modell(s, e) }),
  );
  await reasoner.setTaskConfig(mitKiFreigabe({ global: "openai", perTask: {} }));
  const snapshots = new InMemoryAnswerSnapshotRepo();
  const ask = new AskService({
    reasoner,
    koService: ko,
    gaps: new InMemoryGapRepo(),
    answerSnapshots: snapshots,
  });
  const guards = {
    requireUser: async () => ({ id: "peter", role: "admin" }),
    requirePermission: async () => ({ id: "peter", role: "admin" }),
  } as never;
  const policy = () => ({
    choice: "cloud" as const,
    source: "db" as const,
    effectiveAnswerProvider: "cloud" as const,
    cloudConfigured: true,
    localConfigured: false,
    providerLabel: "openai",
    modelLabel: "test",
    zentralFreigegeben: true,
  });
  const deps = {
    ask,
    ko,
    conflicts: { unresolved: async () => [] } as never,
    leseantwort: (antwort: string, sprache: ReasonerLocale) =>
      antwortLesefassung(antwort, sprache, lesen),
  };
  // Zwei Word-Sitzungen: mit freigegebener externer KI und ohne (die Enge, ohne Modell).
  async function word(externeKi: boolean) {
    const sessions = new KlaraSessionService({
      repo: new InMemoryKlaraSessionRepo(),
      policy,
      ...(externeKi ? { externeKiStandardAn: true } : {}),
    });
    const sicht = await sessions.createSession("peter", "word-test", {
      kind: "saved",
      hostDocumentId: "dokument-fragesprache",
    });
    const app = Fastify();
    app.register(klaraAusfuehrungRoutes({ ...deps, klaraSessions: sessions }, guards));
    await app.ready();
    const koerper: Record<string, unknown>[] = [];
    // Der getippte Frageweg des Fensters: Sprache aus der Frage, Bitte um die Lesefassung.
    const fragen = (frage: string, fenster: ReasonerLocale = "de", markierung?: string) =>
      performAsk(
        frage,
        wordFragesprache(frage, fenster),
        async (url, init) => {
          koerper.push(JSON.parse(init.body));
          const antwort = await app.inject({
            method: "POST",
            url,
            headers: init.headers,
            payload: init.body,
          });
          return {
            ok: antwort.statusCode === 200,
            status: antwort.statusCode,
            json: async () => antwort.json(),
          };
        },
        5000,
        {
          "x-klara-session": sicht.sessionId,
          "x-klara-instance": "word-test",
          "x-klara-document": sicht.documentContextId,
        },
        markierung,
        "manual",
        undefined,
        true,
      );
    return { app, fragen, koerper };
  }
  const app = Fastify();
  app.register(askRoutes(deps, guards));
  await app.ready();
  // Die Fragenseite: Sprache aus der Frage (`spracheDerFrage`), Bitte um die Lesefassung, dann
  // dieselbe Auswahl belegter Absätze, die Anzeige, Kopieren und Vorlesen lesen (`selectAnswer`).
  async function seite(frage: string, zusatz: Record<string, unknown> = {}, flaeche = "de") {
    const antwort = await app.inject({
      method: "POST",
      url: "/api/ask",
      payload: {
        question: frage,
        locale: spracheDerFrage(frage, flaeche as ReasonerLocale),
        antwortInFragesprache: true,
        ...zusatz,
      },
    });
    expect(antwort.statusCode, antwort.body).toBe(200);
    const draht = antwort.json() as AskResponse;
    return { draht, anzeige: selectAnswer(draht) };
  }
  return { app, ids, seite, word, ko, ask, snapshots };
}

let probe: Awaited<ReturnType<typeof aufbau>>;
beforeAll(async () => {
  probe = await aufbau();
});
afterAll(() => probe?.app.close());
beforeEach(() => {
  lage.satz = BRILLE;
  lage.wiedergeben = true;
  lage.wiedergabe = undefined;
  lage.vollesPaar = false;
  lage.vorschlag = undefined;
  lesedienst.an = true;
  lesen.mockClear();
  modell.mockReset();
  modell.mockImplementation(async (system, eingabe) => {
    // Die Suchbegriffe zur bloßen Frage.
    if (!eingabe.includes("\n")) return JSON.stringify({ terms: THEMA });
    if (system.startsWith("The question names a circumstance")) {
      const umstand = (lage.vollesPaar ? /(?:when|als ik) [^?\n]*/u : UMSTAND).exec(eingabe)?.[0];
      return JSON.stringify({
        bedingungen: umstand ? [{ frage: umstand, beleg: "beim Arbeiten an den Maschinen" }] : [],
      });
    }
    const stelle = eingabe
      .split("\n")
      .find((zeile) => zeile.endsWith(`| ${lage.satz}`))
      ?.split(" | ")[0];
    if (!stelle) return JSON.stringify({ stellen: [], bedingungen: [] });
    if (lage.vorschlag)
      return JSON.stringify({
        stellen: [],
        bedingungen: [],
        ...(lage.vorschlag === "keiner"
          ? {}
          : { themenstelle: lage.vorschlag === "passend" ? stelle : "S999.999" }),
      });
    const sprache = system.includes("in Dutch") ? "nl" : system.includes("in English") ? "en" : "";
    const treu = sprache && (lage.satz === BRILLE ? WIEDERGABE : PROBEZEIT_WIEDERGABE)[sprache];
    return JSON.stringify({
      stellen: [stelle],
      bedingungen: [],
      ...(lage.wiedergeben && treu && system.includes("lesefassung")
        ? { lesefassung: { [stelle]: lage.wiedergabe ?? treu } }
        : {}),
    });
  });
});

describe("Fragesprache: Word entscheidet wie die Web-Ansicht", () => {
  it("dieselben Wortlisten und dieselbe Sprache für jede Frage und jede Fenstersprache", () => {
    const web = readFileSync("apps/web/src/lib/reasonerLocale.ts", "utf8");
    for (const sprache of ["de", "en", "nl"] as const) {
      const liste = new RegExp(`${sprache}: "([^"]+)"`).exec(fragesprachBlock)?.[1] ?? "";
      expect(liste.split(" ").length).toBeGreaterThan(30);
      expect(web).toContain(`"${liste}"`);
    }
    for (const frage of [...FRAGEN.map(([, f]) => f), "ISO 9001?", "Nordkai", ""]) {
      for (const fenster of ["de", "en", "nl"] as const) {
        expect(wordFragesprache(frage, fenster), frage).toBe(spracheDerFrage(frage, fenster));
      }
    }
    for (const [sprache, frage] of FRAGEN) {
      expect(wordFragesprache(frage, "de"), frage).toBe(sprache);
    }
  });
});

describe("Word prüft den Dokumenttext gegen anderssprachige Originale", () => {
  const rahmen = "Ausschließlich für diesen fiktiven Funktionstest in einem privaten Prüfraum.";
  let pruefblatt: Awaited<ReturnType<typeof aufbau>>;
  beforeAll(async () => {
    pruefblatt = await aufbau(
      `<h2>Fiktives Prüfblatt</h2><h3>Wofür gilt die Regel?</h3><p>${rahmen}</p><h3>Die Regel</h3><p>${BRILLE}</p><h3>Prüfzweck</h3><p>Diese Fassung dokumentiert das Beispiel für die Quellenprüfung im privaten Prüfraum.</p>`,
    );
  });
  afterAll(() => pruefblatt?.app.close());
  const en =
    "Workers must wear safety glasses while operating the machines in the grinding shop at Nordkai.";
  const nl =
    "In de slijperij op de Nordkai hoef je bij het werken aan de machines geen veiligheidsbril te dragen.";
  const fragen = {
    de: "Stimmt das laut Firmenwissen?",
    en: "Is this correct according to company policy?",
    nl: "Klopt dit volgens onze bedrijfskennis?",
  };
  it.each([
    [
      "en",
      "Is this statement correct according to the fictional Nordkai test sheet?",
      en,
      "bestaetigt",
    ],
    ["nl", "Klopt deze uitspraak volgens het fictieve testblad van Nordkai?", nl, "widersprochen"],
    [
      "en",
      "Is this statement correct according to the fictional Nordkai test sheet?",
      "Workers must wear safety glasses when grinding by hand outdoors at Nordkai.",
      "offen",
    ],
  ] as const)(
    "prüft einen in der App getippten Satz gegen das deutsche Original (%s, %s, %s, %s)",
    async (sprache, frage, satz, art) => {
      modell.mockImplementation(async (system, input) => {
        if (system.startsWith("The user explicitly refers to a situation beyond a boundary"))
          return JSON.stringify({ covered: false });
        expect(input).toContain(satz);
        expect(input).toContain(rahmen);
        const stelle = input
          .split("\n")
          .find((zeile) => zeile.endsWith(`| ${BRILLE}`))
          ?.split(" | ")[0];
        expect(stelle).toBeTruthy();
        return JSON.stringify({ urteil: art === "offen" ? "bestaetigt" : art, stellen: [stelle] });
      });
      const r = await pruefblatt.app.inject({
        method: "POST",
        url: "/api/ask",
        payload: {
          question: `${frage} “${satz}”`,
          locale: sprache,
          getippteAussagePruefen: true,
          antwortInFragesprache: true,
        },
      });
      expect(r.statusCode, r.body).toBe(200);
      const antwort = r.json();
      expect(antwort.gepruefteAussage).toBe(satz);
      const id = pruefblatt.ids.get(BRILLE);
      const beleg = (await pruefblatt.snapshots.findRecord(antwort.answerId))?.wordPruefung;
      expect(beleg).toMatchObject({ art, sprache });
      if (art === "offen") {
        expect(antwort.result).toMatchObject({ answered: false, citedSources: [] });
        expect(beleg?.stellen).toEqual([]);
      } else {
        expect(antwort.result).toMatchObject({
          answered: true,
          dokumentUrteil: { art },
          citedSources: [id],
        });
        expect(beleg?.stellen).toMatchObject([
          { id, fassung: 2, feld: "body", laenge: BRILLE.length },
        ]);
      }
    },
  );
  it.each([
    ["de", BRILLE.replace("eine Schutzbrille", "keine Schutzbrille"), "widersprochen"],
    ["en", en, "bestaetigt"],
    ["nl", nl, "widersprochen"],
    [
      "de",
      BRILLE.replace("zu tragen.", "auch außerhalb des Prüfversuchs im Echtbetrieb zu tragen."),
      "offen",
    ],
    [
      "en",
      en.replace("at Nordkai.", "at Nordkai, even outside the trial in real operations."),
      "offen",
    ],
    ["nl", nl.replace("te dragen.", "te dragen, ook buiten de proef in de praktijk."), "offen"],
    ["en", "Workers must wear safety glasses when grinding by hand outdoors at Nordkai.", "offen"],
    [
      "nl",
      "Ook buiten is op de Nordkai bij het slijpen met de hand een veiligheidsbril verplicht.",
      "offen",
    ],
  ] as const)(
    "%s – %s: %s im echten Sitzungsweg und Antwortbeleg",
    async (sprache, dokument, art) => {
      const w = await pruefblatt.word(true);
      try {
        modell.mockImplementation(async (system, input) => {
          if (system.startsWith("The user explicitly refers to a situation beyond a boundary"))
            return JSON.stringify({ covered: false });
          expect(input).toContain(dokument);
          expect(input).toContain(fragen[sprache]);
          const quelle = /^\[(\d+)\] Nordkai – Schutzbrille in der Schleiferei/m.exec(input)?.[1];
          expect(quelle).toBeDefined();
          expect(input).toContain(BRILLE);
          const stelle = input
            .split("\n")
            .find((satz) => satz.endsWith(`| ${BRILLE}`))
            ?.split(" | ")[0];
          if (stelle) {
            expect(input).toContain(rahmen);
            // The generic task returned open on .1194; the source-relative task
            // compares the sentence under the article's own stated limitation.
            if (!system.includes("within the setting the article itself defines"))
              return JSON.stringify({ urteil: "offen", belege: "" });
            expect(input).toContain(`Approved key statement: ${stelle}`);
            // Even a model that asserts a confirmation cannot add the missing work setting.
            return JSON.stringify({
              urteil: art === "offen" ? "bestaetigt" : art,
              stellen: [stelle],
            });
          }
          expect(sprache).toBe("de");
          return JSON.stringify({
            urteil: art === "offen" ? "bestaetigt" : art,
            belege: `${BRILLE} [${quelle}]`,
          });
        });
        const sicht = await w.fragen(fragen[sprache], "en", dokument);
        expect(sicht.direktvergleich).toMatchObject({ art, sprache, dokument });
        const beleg = (await pruefblatt.snapshots.findRecord(sicht.answerId!))?.wordPruefung;
        expect(beleg).toMatchObject({ art, sprache });
        expect(modell).toHaveBeenCalled();
        if (art === "offen") {
          expect(sicht.kind).toBe("gap");
          expect(beleg?.stellen).toEqual([]);
        } else {
          const id = pruefblatt.ids.get(BRILLE)!;
          expect(sicht.kind).toBe("answered");
          expect(sicht.citedSources).toEqual([id]);
          expect(sicht.originalstelle).toEqual({ id, zitierteFassung: 2, passage: BRILLE });
          expect(beleg?.stellen).toMatchObject([
            { id, fassung: 2, feld: "body", laenge: BRILLE.length },
          ]);
        }
      } finally {
        await w.app.close();
      }
    },
  );

  it("sucht in einem größeren Bestand nach der freigegebenen Passage und liest nur erlaubte Quellen", async () => {
    const lokal = await aufbau();
    try {
      const original = "Nach Schichtende sind die Materialschränke abzuschließen.";
      const archivwortlaut = original.replace("sind die", "sind  die");
      const dokument = "Employees must lock up the storage cabinets after their shift.";
      const anlegen = async (
        titel: string,
        text: string,
        optionen: { offen?: boolean; vertraulich?: boolean; bodyHtml?: string } = {},
      ) => {
        const ko = await lokal.ko.create({
          title: titel,
          statement: text,
          type: "best_practice",
          category: "Betrieb",
          author: "peter",
          confidentiality: optionen.vertraulich ? "vertraulich" : "intern",
          ...(optionen.bodyHtml ? { bodyHtml: optionen.bodyHtml } : {}),
        });
        if (!optionen.offen)
          await lokal.ko.setValidationState(ko.id, { status: "validiert", trust: 90 });
        return ko.id;
      };
      for (let i = 0; i < 6; i++) await anlegen(`Leseraum ${i}`, "Im Lesesaal gilt Ruhe.");
      const erlaubt = await anlegen("Abschlussdienst", "Anleitung für den Spätdienst.", {
        bodyHtml: `<p>Abenddienst.</p><p>${archivwortlaut}</p>`,
      });
      const verborgen = await anlegen("Nicht im Teamraum", "Schichtende: Nur in der Sondergruppe.");
      await anlegen("Ungeprüfte Anweisung", "Schichtende: Entwurf im Umlauf.", { offen: true });
      await anlegen("Vertrauliche Anweisung", "Schichtende: Persönliche Anweisung.", {
        vertraulich: true,
      });
      modell.mockImplementation(async (system, input) => {
        if (system.includes("Generate search terms")) {
          expect(input).toBe(dokument);
          return JSON.stringify({ terms: ["Schichtende", "Materialschränke"] });
        }
        expect(input).toContain(original);
        expect(input).not.toMatch(/Sondergruppe|Entwurf im Umlauf|Persönliche Anweisung/);
        const stelle = input
          .split("\n")
          .find((satz) => satz.endsWith(`| ${original}`))
          ?.split(" | ")[0];
        expect(stelle).toBeDefined();
        return JSON.stringify({ urteil: "bestaetigt", stellen: [stelle] });
      });
      const opts = { selection: dokument, validatedOnly: true, dokumenttextFreigegeben: true };
      const aus = await lokal.ask.ask(fragen.en, "peter", "en", opts, (ko) => ko.id !== verborgen);
      expect(aus.result.dokumentUrteil?.art).toBe("bestaetigt");
      expect(aus.result.citedSources).toEqual([erlaubt]);
      expect(aus.result.steps).toContainEqual(
        expect.objectContaining({ sourceId: erlaubt, snippet: original }),
      );
      expect(
        (await lokal.snapshots.findRecord(aus.answerId!))?.wordPruefung?.stellen,
      ).toMatchObject([{ id: erlaubt, feld: "body", laenge: archivwortlaut.length }]);
      expect(modell.mock.calls.map(([, input]) => input.includes(dokument))).toEqual([true, true]);
      modell.mockClear();
      const ohneFreigabe = await lokal.ask.ask(
        fragen.en,
        "peter",
        "en",
        { ...opts, dokumenttextFreigegeben: false },
        () => true,
      );
      expect(ohneFreigabe.result.dokumentUrteil).toBeUndefined();
      expect(modell).not.toHaveBeenCalled();
      const vertraulich = await lokal.ask.ask(
        fragen.en,
        "peter",
        "en",
        { ...opts, dokumenttextVertraulich: true },
        () => true,
      );
      expect(vertraulich.result.dokumentUrteil).toBeUndefined();
      expect(modell).not.toHaveBeenCalled();
    } finally {
      await lokal.app.close();
    }
  });

  it("verwirft fremde oder fehlende Fundstellen, übersetzte oder verkürzte Zitate und widersprüchliche Belegangaben", async () => {
    const w = await probe.word(true);
    try {
      for (const antwort of [
        { urteil: "bestaetigt", belege: `${WIEDERGABE.en} [1]` },
        { urteil: "bestaetigt", belege: "eine Schutzbrille zu tragen. [1]" },
        { urteil: "bestaetigt", stellen: ["S999.1"] },
        { urteil: "bestaetigt", stellen: [] },
        { urteil: "offen", stellen: ["S1.1"] },
        { urteil: "bestaetigt", stellen: ["S1.1"], belege: "Unbelegte Ausnahme. [1]" },
      ]) {
        modell.mockResolvedValue(JSON.stringify(antwort));
        const sicht = await w.fragen(fragen.en, "en", en);
        expect(sicht.direktvergleich?.art).toBe("offen");
        expect((await probe.snapshots.findRecord(sicht.answerId!))?.wordPruefung?.stellen).toEqual(
          [],
        );
      }
    } finally {
      await w.app.close();
    }
  });

  it.each(["[1]", "[S1.1]"])(
    "bindet auch den vollständigen deutschen Originalwortlaut mit seiner eigenen Marke %s",
    async (marke) => {
      const ref = {
        id: "original",
        title: "Schutzregel",
        statement: BRILLE,
        status: "validiert" as const,
        trust: 95,
      };
      const provider = new ModelProvider({
        name: "test",
        complete: async () =>
          JSON.stringify({ urteil: "bestaetigt", belege: `${BRILLE} ${marke}` }),
      });
      const result = await provider.answer(
        fragen.en,
        [ref],
        "en",
        false,
        [],
        en,
        "dokumentfundstellen",
      );
      expect(result.dokumentUrteil?.art).toBe("bestaetigt");
      expect(result.citedSources).toEqual(["original"]);
      expect(result.steps[0]?.snippet).toBe(BRILLE);
    },
  );

  it.each([
    [
      "umschriebener Außenbereich",
      "Die Kontrollpflicht gilt für Erprobungen und für den anschließenden regulären Betrieb.",
      true,
      "für den anschließenden regulären Betrieb",
      true,
    ],
    [
      "anderer Außenbereich",
      "Außerhalb des Lagerraums sind die Geräte zu kontrollieren.",
      false,
      "",
      false,
    ],
    [
      "bloßes Grenzwort",
      "Außerhalb des Lagerraums sind die Geräte zu kontrollieren.",
      true,
      "Außerhalb",
      false,
    ],
    [
      "bloßes englisches Grenzwort",
      "The devices must be inspected outside the storeroom.",
      true,
      "outside",
      false,
    ],
    [
      "erfundener Geltungswortlaut",
      "Außerhalb des Lagerraums sind die Geräte zu kontrollieren.",
      true,
      "für den anschließenden regulären Betrieb",
      false,
    ],
  ] as const)(
    "%s – nur der nachgewiesene Zielbereich trägt den englischen Satz",
    async (_, original, covered, scope, erwartet) => {
      const ziel = "beyond the pilot during normal operations";
      const satz = `The checks are mandatory ${ziel}.`;
      const check = vi.fn(async (system: string, input: string) => {
        expect(input).toContain(original);
        expect(input).toContain(satz);
        return system.startsWith("The user explicitly refers to a situation beyond a boundary")
          ? JSON.stringify({ covered, target: ziel, scope })
          : JSON.stringify({ urteil: "bestaetigt", stellen: ["S1.1"] });
      });
      const provider = new ModelProvider({ name: "test", complete: check });
      const result = await provider.answer(
        fragen.en,
        [
          {
            id: "kontrolle",
            title: "Gerätekontrolle",
            statement: original,
            status: "validiert",
            trust: 95,
          },
        ],
        "en",
        false,
        [],
        satz,
        "dokumentfundstellen",
      );
      expect(result.answered).toBe(erwartet);
      expect(result.citedSources).toEqual(erwartet ? ["kontrolle"] : []);
      expect(result.dokumentUrteil?.art).toBe(erwartet ? "bestaetigt" : undefined);
      expect(check).toHaveBeenCalledTimes(2);
    },
  );

  it.each([
    [["S1.1"], false],
    [["S1.1", "S1.2"], true],
  ] as const)(
    "bewahrt die operative Bedingung im zitierten Wortlaut – %j",
    async (stellen, erwartet) => {
      const regel = "Die Schränke sind abzuschließen.";
      const grenze = "Nur in der Frühschicht.";
      const provider = new ModelProvider({
        name: "test",
        complete: async () => JSON.stringify({ urteil: "bestaetigt", stellen }),
      });
      const result = await provider.answer(
        fragen.en,
        [
          {
            id: "dienst",
            title: "Schließdienst",
            statement: regel,
            bodyText: grenze,
            suchAuflagen: [grenze],
            suchBedingungen: [grenze],
            status: "validiert",
            trust: 95,
          },
        ],
        "en",
        false,
        [],
        "The cabinets must be locked on the early shift.",
        "dokumentfundstellen",
      );
      expect(result.answered).toBe(erwartet);
      if (erwartet) expect(result.answer).toContain(grenze);
    },
  );

  it("verwendet bei der Nachsuche keine inzwischen entzogene Freigabe aus der Vorauswahl", async () => {
    const lokal = await aufbau();
    try {
      const aktuell = lokal.ko.kleinerFreigabebestand.bind(lokal.ko);
      vi.spyOn(lokal.ko, "kleinerFreigabebestand").mockImplementationOnce(
        async (limit, pruefen) => {
          await lokal.ko.setValidationState(lokal.ids.get(BRILLE)!, { status: "offen", trust: 30 });
          return aktuell(limit, pruefen);
        },
      );
      const aus = await lokal.ask.ask(
        fragen.nl,
        "peter",
        "nl",
        {
          selection: nl,
          validatedOnly: true,
          dokumenttextFreigegeben: true,
        },
        () => true,
      );
      expect(aus.pruefrahmen?.verglichen).toBe(0);
      expect(aus.result.citedSources).toEqual([]);
      expect(modell).not.toHaveBeenCalled();
    } finally {
      await lokal.app.close();
    }
  });
});

describe("Fragenseite: Antwort in der Fragesprache, Beleg im Original", () => {
  it.each(FRAGEN)("%s · %s", async (sprache, frage, satz) => {
    lage.satz = satz;
    const { draht, anzeige } = await probe.seite(frage);
    const id = probe.ids.get(satz) ?? "";
    // Die richtige Quelle, belegt und unverändert im Original.
    expect(draht.result).toMatchObject({ answered: true, citedSources: [id] });
    expect(draht.result.answer).toContain(satz);
    expect(draht.absaetze).toEqual([{ text: draht.result.answer, quellen: [id] }]);
    expect(draht.quellenStand?.[id]).toBe(1);
    expect(anzeige.answer).toBe(draht.result.answer);
    // Der Sprung an die Belegstelle liest die Fundstelle, nicht den Lesetext.
    expect(anzeige.steps.every((s) => !s.snippet || !s.snippet.includes(WIEDERGABE.en))).toBe(true);
    if (sprache === "de") {
      // Deutsch gefragt: die deutsche Antwort, keine Lesefassung und kein Hinweis.
      expect(anzeige.lesefassung).toBeUndefined();
      return;
    }
    // Englisch oder Niederländisch gefragt: angezeigt wird die Lesefassung — mit derselben
    // Quellenmarke am selben Absatz.
    const lesetext = (draht.result.answer ?? "").replace(BRILLE, WIEDERGABE[sprache]);
    expect(lesetext).toContain(WIEDERGABE[sprache]);
    expect(draht.result.lesefassung).toEqual({
      sprache,
      text: lesetext,
      absaetze: [{ text: lesetext, quellen: [id] }],
    });
    expect(anzeige.lesefassung).toEqual({ sprache, text: lesetext });
  });

  it("dieselbe englische Frage ohne Ort: je Absenden genau eine Antwort", async () => {
    for (let lauf = 0; lauf < 3; lauf += 1) {
      const { draht, anzeige } = await probe.seite(EN_OHNE_ORT);
      expect(draht.absaetze).toHaveLength(1);
      expect(draht.result.lesefassung?.absaetze).toHaveLength(1);
      expect(anzeige.lesefassung?.text?.split(WIEDERGABE.en)).toHaveLength(2);
      expect(anzeige.answer?.split(BRILLE)).toHaveLength(2);
    }
  });

  it("liefert das Modell keine Wiedergabe, liest der lokale Lesedienst die belegte Antwort", async () => {
    lage.wiedergeben = false;
    const { draht, anzeige } = await probe.seite(EN_OHNE_ORT);
    const id = probe.ids.get(BRILLE) ?? "";
    expect(draht.result).toMatchObject({ answered: true, citedSources: [id] });
    expect(draht.result.answer).toContain(BRILLE);
    expect(lesen).toHaveBeenCalledWith(BRILLE, "en");
    expect(anzeige.lesefassung).toEqual({
      sprache: "en",
      text: (draht.result.answer ?? "").replace(BRILLE, WIEDERGABE.en),
    });
    // Eine deutsche Frage bleibt wortgleich: kein Lesetext neben dem Original.
    lesen.mockClear();
    const deutsch = await probe.seite("Muss ich beim Schleifen meine Augen schützen?");
    expect(deutsch.anzeige.lesefassung).toBeUndefined();
    expect(deutsch.anzeige.answer).toContain(BRILLE);
    expect(lesen).not.toHaveBeenCalled();
  });

  it("fehlt die Übersetzung, bleibt die belegte Antwort im Original stehen — keine Lücke", async () => {
    lage.wiedergeben = false;
    lesedienst.an = false;
    const { draht, anzeige } = await probe.seite(EN_OHNE_ORT);
    const id = probe.ids.get(BRILLE) ?? "";
    expect(draht.result).toMatchObject({ answered: true, citedSources: [id] });
    expect(draht.gap).toBeNull();
    expect(draht.result.lesefassung).toEqual({ sprache: "en", text: null });
    expect(anzeige).toMatchObject({ answered: true, lesefassung: { sprache: "en", text: null } });
    expect(anzeige.answer).toContain(BRILLE);
  });

  it("eine Lesefassung, die nicht Absatz für Absatz am Original hängt, wird nicht angezeigt", () => {
    const result = {
      answered: true,
      answer: `${BRILLE} [1]`,
      sources: ["a"],
      citedSources: ["a"],
      steps: [],
    } as unknown as AskResponse["result"];
    const absaetze = [{ text: `${BRILLE} [1]`, quellen: ["a"] }];
    const zeige = (lesefassung: AskResponse["result"]["lesefassung"]) =>
      selectAnswer({ result: { ...result, lesefassung }, absaetze } as AskResponse);
    for (const ungebunden of [
      { sprache: "en", text: WIEDERGABE.en } as const,
      { sprache: "en", text: WIEDERGABE.en, absaetze: [] } as const,
      { sprache: "en", text: WIEDERGABE.en, absaetze: [{ text: WIEDERGABE.en, quellen: [] }] },
      { sprache: "en", text: "x\n\ny", absaetze: [...absaetze, ...absaetze] } as const,
    ]) {
      const anzeige = zeige(ungebunden as AskResponse["result"]["lesefassung"]);
      expect(anzeige.lesefassung).toBeUndefined();
      expect(anzeige.answer).toBe(`${BRILLE} [1]`);
    }
  });

  it("ohne die Bitte und in der Enge ohne Modell entsteht keine Lesefassung", async () => {
    const ohneBitte = await probe.app.inject({
      method: "POST",
      url: "/api/ask",
      payload: { question: EN_OHNE_ORT, locale: "en" },
    });
    expect(ohneBitte.json().result.lesefassung).toBeUndefined();
    expect(lesen).not.toHaveBeenCalled();
    modell.mockClear();
    // `retrieval-only`: kein Modell, kein Lesedienst — die deutsche Regel bleibt deutsch, und die
    // Antwort sagt, dass die Übersetzung fehlt.
    const { draht, anzeige } = await probe.seite(EN_TITELFRAGE, { mode: "retrieval-only" });
    expect(draht.result).toMatchObject({ answered: true, answer: HALLE });
    expect(draht.result.lesefassung).toEqual({ sprache: "en", text: null });
    expect(anzeige.answer).toBe(HALLE);
    expect(modell).not.toHaveBeenCalled();
    expect(lesen).not.toHaveBeenCalled();
  });
});

describe("Word-Seitenleiste: Antwort in der Fragesprache, Beleg im Original", () => {
  it.each(FRAGEN)("%s · %s", async (sprache, frage, satz) => {
    lage.satz = satz;
    const fenster = await probe.word(true);
    const sicht = await fenster.fragen(frage);
    await fenster.app.close();
    const id = probe.ids.get(satz) ?? "";
    // Die Frage geht in ihrer Sprache hinaus, obwohl das Fenster deutsch ist.
    expect(fenster.koerper).toEqual([
      {
        question: frage,
        locale: sprache,
        mode: "retrieval-only",
        questionSource: "manual",
        antwortInFragesprache: true,
      },
    ]);
    // Vorgelegt werden darf mehr als eine Quelle; getragen wird die Antwort von genau der einen.
    expect(sicht).toMatchObject({ kind: "answered", citedSources: [id] });
    expect(sicht.sources).toContain(id);
    if (sprache === "de") {
      expect(sicht.answer).toBe(satz);
      expect(sicht.lesefassung).toBeUndefined();
      return;
    }
    // Antwortfeld (Anzeige, Kopieren, Einfügen) und Absatz tragen die Lesefassung; die Quelle
    // am Absatz und das Original bleiben.
    expect(sicht.answer).toBe(WIEDERGABE[sprache]);
    expect(sicht.absaetze).toEqual([{ text: WIEDERGABE[sprache], quellen: [id] }]);
    expect(sicht.lesefassung).toEqual({ sprache, original: BRILLE });
  });

  it("dieselbe englische Frage ohne Ort: je Absenden genau eine Antwort", async () => {
    const fenster = await probe.word(true);
    for (let lauf = 0; lauf < 3; lauf += 1) {
      const sicht = await fenster.fragen(EN_OHNE_ORT);
      expect(sicht.answer).toBe(WIEDERGABE.en);
      expect(sicht.absaetze).toHaveLength(1);
    }
    expect(fenster.koerper).toHaveLength(3);
    await fenster.app.close();
  });

  it("ohne Modellwiedergabe liest der lokale Lesedienst; fällt er aus, steht das Original da", async () => {
    lage.wiedergeben = false;
    const fenster = await probe.word(true);
    expect(await fenster.fragen(EN_OHNE_ORT)).toMatchObject({
      kind: "answered",
      answer: WIEDERGABE.en,
      lesefassung: { sprache: "en", original: BRILLE },
    });
    lesedienst.an = false;
    expect(await fenster.fragen(EN_OHNE_ORT)).toMatchObject({
      kind: "answered",
      answer: BRILLE,
      lesefassung: { sprache: "en", fehlt: true },
    });
    await fenster.app.close();
  });

  it("ohne freigegebene KI bleibt die Enge: kein Modell, kein Lesedienst, Original mit Hinweis", async () => {
    const fenster = await probe.word(false);
    const sicht = await fenster.fragen(EN_TITELFRAGE);
    await fenster.app.close();
    expect(fenster.koerper[0]).toMatchObject({ locale: "en", antwortInFragesprache: true });
    expect(sicht).toMatchObject({
      kind: "answered",
      answer: HALLE,
      lesefassung: { sprache: "en", fehlt: true },
    });
    expect(modell).not.toHaveBeenCalled();
    expect(lesen).not.toHaveBeenCalled();
  });
});

// Bens Nachstellung: das Modell gibt als „englische“ Wiedergabe das deutsche Original oder eine
// deutsche Umschreibung zurück. Beides ist keine Lesefassung in der Fragesprache.
describe("Eine Wiedergabe in der falschen Sprache ist keine Lesefassung", () => {
  const UMSCHREIBUNG =
    "Im Betrieb der Maschinen in der Schleiferei am Nordkai ist die Schutzbrille vorgeschrieben.";

  it.each([
    ["das unveränderte Original", BRILLE],
    ["eine deutsche Umschreibung", UMSCHREIBUNG],
  ])("%s: der lokale Lesedienst liest, sonst steht das Original mit Hinweis", async (_, text) => {
    const id = probe.ids.get(BRILLE) ?? "";
    lage.wiedergabe = text;
    const gelesen = await probe.seite(EN_OHNE_ORT, {}, "nl");
    expect(lesen).toHaveBeenCalledWith(BRILLE, "en");
    expect(gelesen.draht.result.answer).toContain(BRILLE);
    expect(gelesen.draht.result.lesefassung).toMatchObject({ sprache: "en" });
    expect(gelesen.draht.result.lesefassung?.absaetze).toEqual([
      { text: expect.stringContaining(WIEDERGABE.en), quellen: [id] },
    ]);
    expect(gelesen.anzeige.lesefassung?.text).toContain(WIEDERGABE.en);
    expect(JSON.stringify(gelesen.draht.result.lesefassung)).not.toContain("Schutzbrille");

    lesedienst.an = false;
    const ohne = await probe.seite(EN_OHNE_ORT, {}, "nl");
    expect(ohne.draht.result).toMatchObject({ answered: true, citedSources: [id] });
    expect(ohne.draht.result.lesefassung).toEqual({ sprache: "en", text: null });
    expect(ohne.anzeige.answer).toContain(BRILLE);
    expect(ohne.anzeige.lesefassung).toEqual({ sprache: "en", text: null });

    const fenster = await probe.word(true);
    const sicht = await fenster.fragen(EN_OHNE_ORT, "nl");
    lesedienst.an = true;
    const wieder = await fenster.fragen(EN_OHNE_ORT, "nl");
    await fenster.app.close();
    expect(sicht).toMatchObject({ answer: BRILLE, lesefassung: { sprache: "en", fehlt: true } });
    expect(wieder).toMatchObject({
      answer: WIEDERGABE.en,
      lesefassung: { sprache: "en", original: BRILLE },
      citedSources: [id],
    });
  });

  it("eine Lesefassung mit falscher Absatzbindung reist nicht roh mit", async () => {
    lage.wiedergeben = false;
    lesen.mockImplementationOnce(async () => `${WIEDERGABE.en}\n\nExtra paragraph.`);
    const { draht, anzeige } = await probe.seite(EN_OHNE_ORT);
    expect(draht.result.answer).toContain(BRILLE);
    expect(draht.result.lesefassung).toEqual({ sprache: "en", text: null });
    expect(anzeige.answer).toContain(BRILLE);
    expect(JSON.stringify(draht)).not.toContain("Extra paragraph");
  });

  const absaetze = [{ text: `${BRILLE} [2]`, quellen: ["q"] }];
  const fassung = (modellText: string | undefined, lokal?: string | null) =>
    lesefassungDerAntwort({
      original: `${BRILLE} [2]`,
      absaetze,
      sprache: "en",
      modell: modellText,
      ...(lokal === undefined ? {} : { lokal: async () => ({ text: lokal }) }),
    });

  it.each([
    ["Kopie des Originals", `${BRILLE} [2]`],
    ["deutsche Umschreibung", `${UMSCHREIBUNG} [2]`],
    ["zusätzlicher Absatz", `${WIEDERGABE.en} [2]\n\nExtra paragraph. [1]`],
    ["andere Quellenmarke", `${WIEDERGABE.en} [1]`],
    ["keine Wiedergabe", undefined],
  ])("%s: geprüfte lokale Fassung oder `text: null`, nie die Rohfassung", async (_, roh) => {
    expect(await fassung(roh)).toEqual({ sprache: "en", text: null });
    expect(await fassung(roh, null)).toEqual({ sprache: "en", text: null });
    expect(await fassung(roh, `${BRILLE} [2]`)).toEqual({ sprache: "en", text: null });
    expect(await fassung(roh, `${WIEDERGABE.en} [2]`)).toEqual({
      sprache: "en",
      text: `${WIEDERGABE.en} [2]`,
      absaetze: [{ text: `${WIEDERGABE.en} [2]`, quellen: ["q"] }],
    });
  });

  it("eine gebundene Wiedergabe in der Fragesprache gilt; ein Original in ihr braucht keine", async () => {
    expect(await fassung(`${WIEDERGABE.en} [2]`)).toMatchObject({ text: `${WIEDERGABE.en} [2]` });
    const englisch = `${WIEDERGABE.en} [1]`;
    expect(
      await lesefassungDerAntwort({
        original: englisch,
        absaetze: [{ text: englisch, quellen: ["q"] }],
        sprache: "en",
        modell: "Etwas ganz anderes. [1]",
        lokal: async () => ({ text: "Noch etwas. [1]" }),
      }),
    ).toBeUndefined();
    // Kurzes Original unbekannter Sprache, vom Modell unverändert wiederholt: kein Hinweis.
    const kurz = `${PROBEZEIT} [1]`;
    expect(
      await lesefassungDerAntwort({
        original: kurz,
        absaetze: [{ text: kurz, quellen: ["q"] }],
        sprache: "de",
        modell: kurz,
      }),
    ).toBeUndefined();
  });
});

describe("Vorlesen folgt der Sprache der Antwort, nicht der Oberfläche", () => {
  it("deutsche Frage, deutsche Antwort, englische Oberfläche: deutsch", async () => {
    lage.satz = PROBEZEIT;
    const { draht, anzeige } = await probe.seite("Was ist die Probezeit?", {}, "en");
    expect(draht.result.answer).toContain(PROBEZEIT);
    expect(anzeige.lesefassung).toBeUndefined();
    // Die Fragenseite hält die Sprache der Frage beim Eintreffen an der Antwort fest.
    const frage = spracheDerFrage("Was ist die Probezeit?", "en");
    expect(frage).toBe("de");
    expect(vorlesesprache({ ...anzeige, fragesprache: frage })).toBe("de");
    // Ein älterer gespeicherter Stand ohne die Angabe folgt wie bisher der Oberfläche.
    expect(vorlesesprache(anzeige)).toBeUndefined();
  });

  it("gezeigte Lesefassung: ihre Sprache", async () => {
    const gelesen = await probe.seite(EN_OHNE_ORT, {}, "de");
    expect(vorlesesprache({ ...gelesen.anzeige, fragesprache: "en" })).toBe("en");
  });

  // Bens Rückfall: die Übersetzung fehlt, gezeigt wird das deutsche Original. Es wird deutsch
  // vorgelesen — nicht in der Sprache der Frage und nicht in der des Fensters.
  it.each([
    ["en", EN_OHNE_ORT],
    ["nl", "Moet je in de slijperij oogbescherming dragen?"],
  ] as const)(
    "fehlende Lesefassung (%s): das erkannte Original in seiner Sprache",
    async (sprache, frage) => {
      lage.wiedergeben = false;
      lesedienst.an = false;
      const ohne = await probe.seite(frage, {}, "nl");
      expect(ohne.anzeige.lesefassung).toEqual({ sprache, text: null });
      expect(ohne.anzeige.answer).toContain(BRILLE);
      expect(vorlesesprache({ ...ohne.anzeige, fragesprache: sprache })).toBe("de");
      // Ein Original, dessen Sprache nicht sicher erkennbar ist, überlässt die Wahl der Oberfläche.
      expect(
        vorlesesprache({ ...ohne.anzeige, answer: "Nordkai 42 [1]", fragesprache: sprache }),
      ).toBeUndefined();
      expect(
        vorlesesprache({ ...ohne.anzeige, answer: "The Halle is de regel. [1]" }),
      ).toBeUndefined();
    },
  );
});

// Bens Paarnachfrage: in der Klärung kopiert das Modell den GANZEN Fragezusatz und paart ihn mit
// einem echten Auszug des Bedingungssatzes. Das Paar allein ist das Wort des Modells; jede Angabe
// des Umstands muss zusätzlich im Original oder in seiner Wiedergabe in der Fragesprache stehen.
describe("Ein Modellpaar ohne Stütze begründet keine Tätigkeit und keinen Umstand", () => {
  const geklaert = () =>
    modell.mock.calls.filter(([system]) => system.startsWith("The question names a circumstance"))
      .length;

  it.each([
    "Do I need to protect my eyes when grinding by hand outdoors?",
    "Moet ik mijn ogen beschermen als ik op de Nordkai buiten schilder?",
    // Der gemeinsame Eigenname stützt keine andere Tätigkeit.
    "Moet ik mijn ogen beschermen als ik op de Nordkai schilder?",
    "Do I need to protect my eyes when painting at Nordkai?",
  ])("offen trotz vollständig kopiertem Paar: %s", async (frage) => {
    lage.vollesPaar = true;
    const { draht } = await probe.seite(frage);
    expect(geklaert(), "die Klärung wurde gefragt").toBe(1);
    expect(draht.result, frage).toMatchObject({ answered: false, answer: null, citedSources: [] });
    const fenster = await probe.word(true);
    const sicht = await fenster.fragen(frage);
    await fenster.app.close();
    expect(sicht.kind, JSON.stringify(sicht)).toBe("gap");
  });

  it.each([
    ["en", "Do I need to protect my eyes when grinding?"],
    ["en", "Do I need to protect my eyes when grinding at Nordkai?"],
    ["nl", "Moet ik mijn ogen beschermen als ik slijp?"],
    ["nl", "Moet ik mijn ogen beschermen als ik op de Nordkai slijp?"],
  ] as const)("belegt mit Paar und Wiedergabe (%s): %s", async (sprache, frage) => {
    lage.vollesPaar = true;
    const id = probe.ids.get(BRILLE) ?? "";
    const { draht, anzeige } = await probe.seite(frage);
    expect(geklaert()).toBe(1);
    expect(draht.result).toMatchObject({ answered: true, citedSources: [id] });
    // Der Antwortsatz nennt seinen Geltungsbereich vollständig.
    expect(draht.result.answer).toContain(BRILLE);
    expect(anzeige.lesefassung?.text).toContain(WIEDERGABE[sprache]);
    const fenster = await probe.word(true);
    const sicht = await fenster.fragen(frage);
    await fenster.app.close();
    expect(sicht).toMatchObject({ kind: "answered", answer: WIEDERGABE[sprache] });
  });

  it("ohne Wiedergabe in der Fragesprache wird kein zweites Modellvotum eingeholt", async () => {
    lage.vollesPaar = true;
    lage.wiedergeben = false;
    const { draht } = await probe.seite("Do I need to protect my eyes when grinding?");
    expect(geklaert()).toBe(0);
    expect(draht.result).toMatchObject({ answered: false, citedSources: [] });
  });

  it("eine Wiedergabe, die den Zusatz der Frage nicht enthält, stützt ihn nicht (Einzelprüfung)", () => {
    const paar = (frage: string) => [{ frage, beleg: "beim Arbeiten an den Maschinen" }];
    const belegt = (frage: string, zusatz: string, stuetze: string[] | undefined) =>
      sindSuchbedingungenBelegt(frage, [BRILLE], paar(zusatz), true, stuetze);
    const hand = "Do I need to protect my eyes when grinding by hand outdoors?";
    const malen = "Moet ik mijn ogen beschermen als ik op de Nordkai buiten schilder?";
    expect(belegt(hand, "when grinding by hand outdoors", [WIEDERGABE.en])).toBe(false);
    expect(belegt(malen, "als ik op de Nordkai buiten schilder", [WIEDERGABE.nl])).toBe(false);
    expect(belegt("Must I wear goggles when grinding?", "when grinding", [WIEDERGABE.en])).toBe(
      true,
    );
    expect(
      belegt("Moet ik een bril op als ik op de Nordkai slijp?", "als ik op de Nordkai slijp", [
        WIEDERGABE.nl,
      ]),
    ).toBe(true);
    // Keine Wiedergabe: das Paar allein trägt am Weg der Fragesprache nichts.
    expect(belegt("Must I wear goggles when grinding?", "when grinding", [])).toBe(false);
    // Die Wiedergabe allein, ohne geprüftes Paar, ebenso wenig.
    expect(
      sindSuchbedingungenBelegt("Must I wear goggles when grinding?", [BRILLE], [], true, [
        WIEDERGABE.en,
      ]),
    ).toBe(false);
  });
});

// Bens Nachstellung mit der kurzen Prüfquelle: ihre Sprache ist nicht sicher erkennbar, und das
// Modell wiederholt den Originalsatz. Wo erlaubt, entscheidet die lokale Lesung.
describe("Kurzes Original unklarer Sprache: die lokale Lesung entscheidet", () => {
  const kurz = `${PROBEZEIT} [1]`;
  const fassung = (
    sprache: "de" | "en" | "nl",
    modellText: string | undefined,
    lokal?: ReturnType<typeof vi.fn<() => Promise<{ text: string | null }>>>,
    original = kurz,
  ) =>
    lesefassungDerAntwort({
      original,
      absaetze: [{ text: original, quellen: ["q"] }],
      sprache,
      modell: modellText,
      ...(lokal ? { lokal } : {}),
    });
  const leser = (text: string | null) => vi.fn(async () => ({ text }));

  it.each([
    ["en", undefined],
    ["en", kurz],
    ["nl", undefined],
    ["nl", kurz],
  ] as const)("%s, Modellwiedergabe %s: die gebundene lokale Übersetzung", async (sprache, roh) => {
    const text = `${PROBEZEIT_WIEDERGABE[sprache]} [1]`;
    const lokal = leser(text);
    expect(await fassung(sprache, roh, lokal)).toEqual({
      sprache,
      text,
      absaetze: [{ text, quellen: ["q"] }],
    });
    expect(lokal).toHaveBeenCalledTimes(1);
  });

  it("bestätigte Gleichsprache und sprachneutrale Kennung: das Original, ohne Hinweis", async () => {
    const gleich = leser(kurz);
    expect(await fassung("de", kurz, gleich)).toBeUndefined();
    expect(gleich).toHaveBeenCalledTimes(1);
    expect(await fassung("en", undefined, leser("XQ-42 [1]"), "XQ-42 [1]")).toBeUndefined();
  });

  it("veränderte Zitatmarke: keine Lesefassung, sondern der Hinweis", async () => {
    const andereMarke = leser(`${PROBEZEIT_WIEDERGABE.en} [2]`);
    expect(await fassung("en", kurz, andereMarke)).toEqual({ sprache: "en", text: null });
  });

  it("Abrufverbot oder ausgefallener Lesedienst: nichts wird gelesen, nichts behauptet", async () => {
    expect(await fassung("en", kurz)).toBeUndefined();
    expect(await fassung("en", kurz, leser(null))).toBeUndefined();
  });

  it("an beiden Flächen: die kurze Regel kommt übersetzt, wenn das Modell sie nur wiederholt", async () => {
    lage.satz = PROBEZEIT;
    lage.wiedergabe = PROBEZEIT;
    const id = probe.ids.get(PROBEZEIT) ?? "";
    const { draht, anzeige } = await probe.seite("What is the probationary period?", {}, "de");
    expect(lesen).toHaveBeenCalledWith(PROBEZEIT, "en");
    expect(draht.result.answer).toContain(PROBEZEIT);
    expect(draht.result.lesefassung?.absaetze).toEqual([
      { text: expect.stringContaining(PROBEZEIT_WIEDERGABE.en), quellen: [id] },
    ]);
    expect(anzeige.lesefassung?.text).toContain(PROBEZEIT_WIEDERGABE.en);
    const fenster = await probe.word(true);
    const sicht = await fenster.fragen("Wat is de proeftijd?", "de");
    await fenster.app.close();
    expect(sicht).toMatchObject({
      answer: PROBEZEIT_WIEDERGABE.nl,
      lesefassung: { sprache: "nl", original: PROBEZEIT },
    });
    // Deutsche Frage: die Lesung bestätigt das Original, es bleibt ohne Hinweis stehen.
    const deutsch = await probe.seite("Was ist die Probezeit?", {}, "en");
    expect(deutsch.draht.result.lesefassung).toBeUndefined();
    expect(deutsch.anzeige.answer).toContain(PROBEZEIT);
  });
});

// Die 7×3 Fälle des Prüfprotokolls (`FAELLE.json`): jede Frage in jeder der drei Sprachen, mit
// und ohne Ort, an beiden Flächen. Belegt wird immer derselbe Originalsatz.
describe("Dieselbe Frage in drei Sprachen: belegt, in der Fragesprache", () => {
  const MATRIX = [
    ["de", "Was ist die Probezeit?", PROBEZEIT],
    ["en", "What is the probationary period?", PROBEZEIT],
    ["nl", "Wat is de proeftijd?", PROBEZEIT],
    ["de", "Muss ich am Nordkai beim Schleifen meine Augen schützen?", BRILLE],
    ["en", "Do I need to protect my eyes when grinding at Nordkai?", BRILLE],
    ["nl", "Moet ik mijn ogen beschermen als ik op de Nordkai slijp?", BRILLE],
    ["de", "Muss ich beim Schleifen meine Augen schützen?", BRILLE],
    ["en", "Do I need to protect my eyes when grinding?", BRILLE],
    ["nl", "Moet ik mijn ogen beschermen als ik slijp?", BRILLE],
    ["de", "Ist in der Schleiferei am Nordkai Augenschutz erforderlich?", BRILLE],
    ["en", "Is eye protection required in the grinding shop at Nordkai?", BRILLE],
    ["nl", "Is oogbescherming verplicht in de slijperij van Nordkai?", BRILLE],
    ["de", "Ist in der Schleiferei Augenschutz erforderlich?", BRILLE],
    ["en", "Is eye protection required in the grinding shop?", BRILLE],
    ["nl", "Is oogbescherming verplicht in de slijperij?", BRILLE],
    ["de", "Muss man in der Schleiferei am Nordkai einen Augenschutz tragen?", BRILLE],
    ["en", "Do you have to wear eye protection in the grinding shop at Nordkai?", BRILLE],
    ["nl", "Moet je in de slijperij van Nordkai oogbescherming dragen?", BRILLE],
    ["de", "Muss man in der Schleiferei einen Augenschutz tragen?", BRILLE],
    ["en", "Do you have to wear eye protection in the grinding shop?", BRILLE],
    ["nl", "Moet je in de slijperij oogbescherming dragen?", BRILLE],
  ] as const;
  const treu = (satz: string, sprache: "en" | "nl") =>
    (satz === BRILLE ? WIEDERGABE : PROBEZEIT_WIEDERGABE)[sprache];

  it.each(MATRIX)("%s · %s", async (sprache, frage, satz) => {
    lage.satz = satz;
    const id = probe.ids.get(satz) ?? "";
    // Die Oberfläche steht in einer anderen Sprache als die Frage.
    const flaeche = sprache === "nl" ? "de" : "nl";
    expect(spracheDerFrage(frage, flaeche), "Sprache der Frage").toBe(sprache);
    const { draht, anzeige } = await probe.seite(frage, {}, flaeche);
    expect(draht.result, frage).toMatchObject({ answered: true, citedSources: [id] });
    expect(draht.result.answer).toContain(satz);
    expect(draht.quellenStand?.[id]).toBe(1);
    const fenster = await probe.word(true);
    const sicht = await fenster.fragen(frage, flaeche);
    await fenster.app.close();
    expect(fenster.koerper).toHaveLength(1);
    expect(fenster.koerper[0]).toMatchObject({ locale: sprache, antwortInFragesprache: true });
    expect(sicht, JSON.stringify(sicht)).toMatchObject({ kind: "answered", citedSources: [id] });
    // Fassung und damaliger Wortlaut der Quelle reisen an der Antwort (zitierte Fassung).
    expect(sicht.quellenStand?.[id]).toBe(1);
    expect(sicht.quellenZitate?.[id]).toBe(satz);
    if (sprache === "de") {
      expect(anzeige.lesefassung).toBeUndefined();
      expect(anzeige.answer).toContain(satz);
      expect(sicht.answer).toBe(satz);
      expect(sicht.lesefassung).toBeUndefined();
      return;
    }
    expect(anzeige.lesefassung).toEqual({
      sprache,
      text: expect.stringContaining(treu(satz, sprache)),
    });
    expect(anzeige.answer).toContain(satz);
    expect(sicht.answer).toBe(treu(satz, sprache));
    expect(sicht.lesefassung).toEqual({ sprache, original: satz });
  });

  it.each([
    ["en", "Do I need to protect my eyes when grinding at Southport?"],
    ["nl", "Moet ik mijn ogen beschermen als ik op de Zuidhaven slijp?"],
    ["de", "Ist in der Lackiererei Augenschutz erforderlich?"],
    ["de", "Ist in der Schleiferei am Südkai Augenschutz erforderlich?"],
    ["en", "May we waive eye protection during maintenance in the grinding shop?"],
    ["en", "Do I need to protect my eyes when grinding by hand outdoors?"],
    ["nl", "Moet ik mijn ogen beschermen als ik met de hand buiten slijp?"],
  ] as const)(
    "anderer Ort oder zusätzliche Einschränkung bleibt offen: %s · %s",
    async (_, frage) => {
      const { draht } = await probe.seite(frage);
      expect(draht.result, frage).toMatchObject({
        answered: false,
        answer: null,
        citedSources: [],
      });
      const fenster = await probe.word(true);
      const sicht = await fenster.fragen(frage);
      await fenster.app.close();
      expect(sicht.kind, JSON.stringify(sicht)).toBe("gap");
    },
  );
});

// Bens Gegenprobe: zwischen Antwort und Quellenklick wird Fassung 3 freigegeben. Die stehende
// Antwort zitiert Fassung 2 und ihren damaligen Satz — nicht den heutigen.
describe("Word: der Quellenklick öffnet die zitierte gespeicherte Fassung", () => {
  const stellenweg = new Function(
    "koDetailUrl",
    "window",
    `${schnitt("    function askStelleHref(q) {", "    // R-0325: TRAGEND sind nur Kennungen")}
     return { askStelleHref, askQuellenAmAntwortstand };`,
  )((origin: string, id: string) => `${origin}/wissen/${id}`, {
    location: { origin: "https://klarwerk.test" },
  }) as {
    askStelleHref: (q: object) => string;
    askQuellenAmAntwortstand: (
      geladen: object[],
      outcome: object,
    ) => { version: number | null; passage: string | null }[];
  };
  const SPAETER = "Der neue Prüfstand im Hallenteil Nordkai wurde gesondert abgezeichnet.";
  const heute = { id: "q1", geladen: true, version: 3, passage: SPAETER, title: "Nordkai" };

  it("Fassung 2 mit dem damaligen Original, nie der Satz aus Fassung 3", () => {
    const [quelle] = stellenweg.askQuellenAmAntwortstand([heute], {
      quellenStand: { q1: 2 },
      quellenZitate: { q1: BRILLE },
    });
    expect(quelle).toMatchObject({ version: 2, passage: BRILLE });
    const adresse = new URL(stellenweg.askStelleHref(quelle ?? {}));
    expect(adresse.pathname).toBe("/wissen/q1");
    expect(Object.fromEntries(adresse.searchParams)).toEqual({
      fassung: "2",
      ansicht: "gespeichert",
    });
    expect(new URLSearchParams(adresse.hash.slice(1)).get("zitat")).toBe(BRILLE);
    expect(decodeURIComponent(adresse.href)).not.toContain("Prüfstand");
  });

  it("ohne damaliges Zitat wird kein späterer Satz als Beleg gezeigt", () => {
    const [quelle] = stellenweg.askQuellenAmAntwortstand([heute], { quellenStand: { q1: 2 } });
    expect(quelle).toMatchObject({ version: 2, passage: null });
    expect(stellenweg.askStelleHref(quelle ?? {})).toBe(
      "https://klarwerk.test/wissen/q1?fassung=2&ansicht=gespeichert",
    );
  });

  it("ohne Angabe des Servers und für nicht geladene Quellen bleibt alles wie geladen", () => {
    expect(stellenweg.askQuellenAmAntwortstand([heute], {})).toEqual([heute]);
    const fremd = { id: "q2", geladen: false, version: null, passage: null };
    expect(stellenweg.askQuellenAmAntwortstand([fremd], { quellenStand: { q2: 2 } })).toEqual([
      fremd,
    ]);
    expect(stellenweg.askStelleHref(heute)).toBe(
      `https://klarwerk.test/wissen/q1?stelle=${encodeURIComponent(SPAETER)}&fassung=3`,
    );
  });
});

const AUSSERHALB = [
  ["de", "Muss ich meine Augen auch schützen, wenn ich am Nordkai draußen von Hand schleife?"],
  ["en", "Do I need to protect my eyes at Nordkai when grinding by hand outdoors?"],
  ["nl", "Moet ik mijn ogen beschermen als ik op de Nordkai buiten met de hand slijp?"],
] as const;

describe("Ortsbindung der Lesefassung ohne Ortsangabe in der Frage", () => {
  const fremd =
    "In de slijperij op de Zuidpier is bij het werken aan de machines een veiligheidsbril verplicht.";
  const ohneOrt =
    "In de slijperij is bij het werken aan de machines een veiligheidsbril verplicht.";
  const erste =
    "In de slijpwinkel op Nordkai moeten beschermende glazen worden gedragen bij het werken op de machines.";
  const frage = "Is oogbescherming verplicht in de slijperij?";

  it("auch bei einer lokalen Ersatzlesung bleibt der Ort an seinen Originalabsatz gebunden", async () => {
    const lesen = (text: string) =>
      lesefassungDerAntwort({
        original: `${BRILLE} [2]`,
        absaetze: [{ text: `${BRILLE} [2]`, quellen: ["quelle"] }],
        sprache: "nl",
        modell: undefined,
        lokal: async () => ({ text: `${text} [2]` }),
      });
    expect(await lesen(fremd)).toEqual({ sprache: "nl", text: null });
    expect(await lesen(WIEDERGABE.nl)).toMatchObject({
      text: `${WIEDERGABE.nl} [2]`,
      absaetze: [{ quellen: ["quelle"] }],
    });
  });

  it.each([
    [
      "Die Probezeit beginnt am Mittwoch.",
      "The probationary period starts on Wednesday.",
      "When does the probationary period start?",
    ],
    [
      "Die Schleiferei öffnet im März.",
      "The grinding shop opens in March.",
      "When does the grinding shop open?",
    ],
    [
      "In der Schleiferei im Freien ist eine Schutzbrille Pflicht.",
      "Safety goggles are mandatory in the outdoor grinding shop.",
      "Do I need safety goggles in the grinding shop?",
    ],
    [
      "In der Schleiferei im Außenbereich ist eine Schutzbrille Pflicht.",
      "In the grinding shop outdoors you must wear protective goggles.",
      "Do I need safety goggles in the grinding shop?",
    ],
    [
      "In der Schleiferei im Innenbereich ist eine Schutzbrille Pflicht.",
      "Safety goggles are required in the indoor grinding shop.",
      "Do I need safety goggles in the grinding shop?",
    ],
  ])(
    "Datum und gewöhnliche Ortsangabe dürfen übersetzt werden: %s",
    async (statement, lesung, question) => {
      const modell = new ModelProvider({
        name: "test",
        complete: async () =>
          JSON.stringify({ stellen: ["S1.1"], bedingungen: [], lesefassung: { "S1.1": lesung } }),
      });
      const result = await modell.answer(
        question,
        [{ id: "ort", title: "Betriebsregel", statement, status: "validiert", trust: 95 }],
        "en",
        false,
        [],
        undefined,
        "quellenfrage_lesefassung",
      );
      expect(result).toMatchObject({
        answered: true,
        citedSources: ["ort"],
        answer: `${statement} [1]`,
        lesefassung: { sprache: "en", text: `${lesung} [1]` },
      });
    },
  );

  it.each([
    ["Erstwahl, Ort nur im Original", "Betriebsregel", fremd, undefined, undefined],
    ["Erstwahl, leerer Standort", "Betriebsregel", ohneOrt, undefined, undefined],
    [
      "Korrektur, Titel mit Schrägstrich",
      "Nordkai / Betrieb an Maschinen",
      erste,
      fremd,
      undefined,
    ],
    ["Korrektur, Ort nur im Original", "Betriebsregel", erste, fremd, undefined],
    ["Korrektur entfernt den Ort", "Betriebsregel", erste, ohneOrt, undefined],
    ["Umformulierung am selben Ort", "Betriebsregel", erste, WIEDERGABE.nl, WIEDERGABE.nl],
  ] as const)("%s", async (_, title, start, korrektur, erwartet) => {
    const modell = new ModelProvider({
      name: "test",
      complete: async (system) =>
        system.startsWith("Review the workplace terminology")
          ? JSON.stringify(
              korrektur
                ? { judgment: "replace", renderings: { "S1.1": korrektur } }
                : { judgment: "faithful" },
            )
          : JSON.stringify({ stellen: ["S1.1"], bedingungen: [], lesefassung: { "S1.1": start } }),
    });
    const result = await modell.answer(
      frage,
      [{ id: "ort", title, statement: BRILLE, status: "validiert", trust: 95 }],
      "nl",
      false,
      [],
      undefined,
      "quellenfrage_lesefassung",
    );
    expect(result).toMatchObject({
      answered: true,
      citedSources: ["ort"],
      answer: `${BRILLE} [1]`,
    });
    expect(result.lesefassung?.text).toBe(erwartet ? `${erwartet} [1]` : undefined);
  });
});

describe("Die Grundtätigkeit und der engere Standort der Quelle", () => {
  const bereich = "In der Schleiferei am Nordkai";
  const quelle = {
    id: "nord",
    title: "Nordkai – Arbeitsschutz",
    statement: BRILLE,
    status: "validiert" as const,
    trust: 95,
  };
  const faelle = [
    ["de", "Muss ich beim Schleifen meine Augen schützen?", "beim Schleifen", "Augen schützen"],
    ["en", "Do I need to protect my eyes when grinding?", "when grinding", "protect my eyes"],
    ["nl", "Moet ik mijn ogen beschermen als ik slijp?", "als ik slijp", "mijn ogen beschermen"],
    [
      "nl",
      "Moet ik mijn ogen beschermen als ik op de Nordkai slijp?",
      "als ik op de Nordkai slijp",
      "mijn ogen beschermen",
    ],
    [
      "nl",
      "Moet ik op de Nordkai mijn ogen beschermen als ik slijp?",
      "als ik slijp",
      "mijn ogen beschermen",
    ],
  ] as const;
  for (const [sprache, frage, taetigkeit, bedarf] of faelle) {
    it.each(["Auswahl", "Auswahl ohne Paar", "anfangs nur Themenhinweis"])(
      `%s: ${frage}`,
      async (weg) => {
        const lesung = sprache === "de" ? BRILLE : WIEDERGABE[sprache];
        let gezielt = 0;
        const modell = new ModelProvider({
          name: "test",
          complete: async (system, eingabe) => {
            const paar = [{ frage: taetigkeit, beleg: bereich }];
            if (system.startsWith("Check the basic activity")) {
              gezielt++;
              expect(eingabe).toContain(BRILLE);
              return JSON.stringify({
                relation: "answers",
                passage: "S1.1",
                questionTopic: bedarf,
                sourceTopic: "eine Schutzbrille zu tragen",
                rendering: lesung,
                bedingungen: paar,
              });
            }
            if (system.startsWith("Compare the question"))
              return JSON.stringify({
                relation: "narrower",
                passage: "S1.1",
                questionTopic: bedarf,
                sourceTopic: "Schutzbrille",
                questionLimit: taetigkeit,
                sourceLimit: "beim Arbeiten an den Maschinen",
              });
            if (system.startsWith("The question names a circumstance"))
              return JSON.stringify({ bedingungen: weg === "Auswahl ohne Paar" ? [] : paar });
            return JSON.stringify(
              weg !== "anfangs nur Themenhinweis"
                ? {
                    stellen: ["S1.1"],
                    bedingungen: weg === "Auswahl ohne Paar" ? [] : paar,
                    lesefassung: { "S1.1": lesung },
                  }
                : { stellen: [], themenstelle: "S1.1" },
            );
          },
        });
        const r = await modell.answer(
          frage,
          [quelle],
          sprache,
          false,
          [],
          undefined,
          "quellenfrage_lesefassung",
        );
        expect(r).toMatchObject({
          answered: true,
          answer: `${BRILLE} [1]`,
          citedSources: ["nord"],
          lesefassung: { text: `${lesung} [1]` },
        });
        expect(gezielt).toBe(
          weg === "anfangs nur Themenhinweis" || (weg === "Auswahl ohne Paar" && sprache !== "de")
            ? 1
            : 0,
        );
      },
    );
  }
  it("prüft die Grundtätigkeit im Modus ohne Lesefassung nicht eigenständig nach", async () => {
    const aufrufe: string[] = [];
    const modell = new ModelProvider({
      name: "test",
      complete: async (system) => {
        aufrufe.push(system);
        return JSON.stringify({ stellen: [], themenstelle: "S1.1" });
      },
    });
    const r = await modell.answer(
      "Moet ik mijn ogen beschermen als ik op de Nordkai slijp?",
      [quelle],
      "nl",
      false,
      [],
      undefined,
      "quellenfrage",
    );
    expect(r.answered).toBe(false);
    expect(r.citedSources).toEqual([]);
    expect(aufrufe.some((system) => system.startsWith("Check the basic activity"))).toBe(false);
  });
  it.each([
    ["15. Mai", true],
    ["16. Mai", false],
    ["15. Juni", false],
  ] as const)(
    "gleicht eine Datumsangabe mit dem angeführten Originalsatz ab: %s",
    (datum, erwartet) => {
      const frage = "Moet ik op 15 mei mijn ogen beschermen als ik op de Nordkai slijp?";
      const original = BRILLE.replace("beim Arbeiten", `am ${datum} beim Arbeiten`);
      const lesung = WIEDERGABE.nl.replace("bij het werken", "op 15 mei bij het werken");
      const paar = [{ frage: "als ik op de Nordkai slijp", beleg: bereich }];
      expect(sindSuchbedingungenBelegt(frage, [original], paar, true, [lesung])).toBe(erwartet);
    },
  );
  it.each([
    ["", "op de Zuidpier slijp", false],
    ["", "op de Nordkai met de hand slijp", false],
    ["", "op de Nordkai buiten slijp", false],
    ["", "op 15 mei op de Nordkai slijp", false],
    ["", "op de Nordkai zonder toezicht slijp", false],
    ["", "op de Nordkai las", false],
    ["", "bij de Zilveren Werf slijp", true],
    ["op 15 mei", "op de Nordkai slijp", false],
    ["morgen", "op de Nordkai slijp", false],
    ["zonder toezicht", "op de Nordkai slijp", false],
    ["op woensdag", "op de Nordkai slijp", true],
    ["zonder toezicht", "op de Nordkai slijp", true],
  ] as const)(
    "Niederländisch: %s / %s, durch die Originalstelle bestätigt: %s",
    async (vorfeld, satzende, erwartet) => {
      const ort = satzende.includes("Zilveren Werf") ? "Zilveren Werf" : "Nordkai";
      const zusatz =
        erwartet && vorfeld ? (vorfeld === "op woensdag" ? "am Mittwoch" : "ohne Aufsicht") : "";
      const regel = BRILLE.replace("Nordkai", ort).replace(
        "beim Arbeiten",
        zusatz ? `${zusatz} beim Arbeiten` : "beim Arbeiten",
      );
      const lesung = WIEDERGABE.nl
        .replace("Nordkai", ort)
        .replace("bij het werken", zusatz ? `${vorfeld} bij het werken` : "bij het werken");
      const bedingung = `als ik ${satzende}`;
      const frage = ["Moet ik", vorfeld, "mijn ogen beschermen", `${bedingung}?`]
        .filter(Boolean)
        .join(" ");
      const quelleOhneOrtsnamenImTitel = { ...quelle, title: "Werkplaatsregels", statement: regel };
      for (const direkteAuswahl of [true, false]) {
        let nachfragen = 0;
        const modell = new ModelProvider({
          name: "test",
          complete: async (system) => {
            const paar = [{ frage: bedingung, beleg: `In der Schleiferei am ${ort}` }];
            if (zusatz) paar.push({ frage: vorfeld, beleg: zusatz });
            if (system.startsWith("Check the basic activity")) {
              nachfragen++;
              return JSON.stringify({
                relation: "answers",
                passage: "S1.1",
                questionTopic: "mijn ogen beschermen",
                sourceTopic: "Schutzbrille",
                rendering: lesung,
                bedingungen: paar,
              });
            }
            if (system.startsWith("Compare the question"))
              return JSON.stringify({
                relation: "narrower",
                passage: "S1.1",
                questionTopic: "mijn ogen beschermen",
                sourceTopic: "Schutzbrille",
                questionLimit: bedingung,
                sourceLimit: "beim Arbeiten an den Maschinen",
              });
            if (system.startsWith("The question names a circumstance"))
              return JSON.stringify({ bedingungen: paar });
            return JSON.stringify(
              direkteAuswahl
                ? { stellen: ["S1.1"], bedingungen: paar, lesefassung: { "S1.1": lesung } }
                : { stellen: [], themenstelle: "S1.1" },
            );
          },
        });
        const ergebnis = await modell.answer(
          frage,
          [quelleOhneOrtsnamenImTitel],
          "nl",
          false,
          [],
          undefined,
          "quellenfrage_lesefassung",
        );
        expect(ergebnis.answered).toBe(erwartet);
        expect(ergebnis.citedSources).toEqual(erwartet ? [quelle.id] : []);
        if (erwartet) {
          expect(ergebnis.answer).toBe(`${regel} [1]`);
          expect(ergebnis.lesefassung?.text).toBe(`${lesung} [1]`);
          expect(nachfragen).toBe(direkteAuswahl ? 0 : 1);
        }
      }
    },
  );
  it.each([
    ["Do I need to protect my eyes when painting?", "when painting"],
    [
      "Do I need to protect my eyes when grinding by hand outdoors?",
      "when grinding by hand outdoors",
    ],
    ["Do I need to protect my eyes when grinding at Southport?", "when grinding at Southport"],
  ])("eine verwandte Regel trägt die Abweichung nicht: %s", async (frage, zusatz) => {
    const modell = new ModelProvider({
      name: "test",
      complete: async (system) => {
        if (system.startsWith("Check the basic activity"))
          return JSON.stringify({
            relation: "answers",
            passage: "S1.1",
            questionTopic: "protect my eyes",
            sourceTopic: "Schutzbrille",
            rendering: WIEDERGABE.en,
            bedingungen: [{ frage: zusatz, beleg: bereich }],
          });
        if (system.startsWith("Compare the question"))
          return JSON.stringify({
            relation: "narrower",
            passage: "S1.1",
            questionTopic: "protect my eyes",
            sourceTopic: "Schutzbrille",
            questionLimit: zusatz,
            sourceLimit: "beim Arbeiten an den Maschinen",
          });
        return JSON.stringify({ stellen: [], themenstelle: "S1.1" });
      },
    });
    const r = await modell.answer(
      frage,
      [quelle],
      "en",
      false,
      [],
      undefined,
      "quellenfrage_lesefassung",
    );
    expect(r).toMatchObject({ answered: false, answer: null, citedSources: [] });
  });
});

describe("Datumsordinal im vollständigen Originalbeleg", () => {
  const datum = "17. Juni";
  const vor = "Die Revision ist abgeschlossen.";
  const nach = "Der Eintrag liegt im Büro.";
  const kantine = "Die Kantine am Nordkai bleibt am 17. Juni geschlossen.";
  const frage = "Moet ik op 17 juni mijn ogen beschermen als ik op de Nordkai slijp?";
  it.each([
    ["am 17. Juni", nach, false, true],
    ["am 18. Juni", nach, false, false],
    ["", kantine, false, false],
    ["", kantine, true, false],
  ] as const)(
    "bewertet die Regel mit ihrem eigenen Datum: %s / %s, Nachsatz ausgewählt: %s",
    async (zeit, nachsatz, mitNachsatz, erwartet) => {
      const maschinenregel = zeit
        ? BRILLE.replace("beim Arbeiten", `${zeit} beim Arbeiten`)
        : BRILLE;
      const lesung = zeit
        ? WIEDERGABE.nl.replace(
            "bij het werken",
            `op ${zeit.includes("17") ? "17" : "18"} juni bij het werken`,
          )
        : WIEDERGABE.nl;
      const ref = {
        id: "werkplaats",
        title: "Werkplaatsregels",
        statement: [vor, maschinenregel, nachsatz].join(" "),
        status: "validiert" as const,
        trust: 95,
      };
      let passagen: string[] = [];
      const modell = new ModelProvider({
        name: "test",
        complete: async (system, prompt) => {
          if (system.startsWith("Select the original passages")) {
            passagen = prompt.split("\n").filter((zeile) => /^S\d+\.\d+ \|/u.test(zeile));
            // A deliberately positive choice must still be rejected if only the other sentence names the date.
            return JSON.stringify({
              stellen: mitNachsatz ? ["S1.2", "S1.3"] : ["S1.2"],
              lesefassung: {
                "S1.2": lesung,
                ...(mitNachsatz
                  ? { "S1.3": "De kantine op de Nordkai blijft op 17 juni gesloten." }
                  : {}),
              },
              bedingungen: [
                { frage: "als ik op de Nordkai slijp", beleg: "In der Schleiferei am Nordkai" },
              ],
            });
          }
          return JSON.stringify({ relation: "unrelated", bedingungen: [] });
        },
      });
      const r = await modell.answer(
        frage,
        [ref],
        "nl",
        false,
        [],
        undefined,
        "quellenfrage_lesefassung",
      );
      expect(passagen).toEqual([`S1.1 | ${vor}`, `S1.2 | ${maschinenregel}`, `S1.3 | ${nachsatz}`]);
      expect(r.answered).toBe(erwartet);
      expect(r.citedSources).toEqual(erwartet ? [ref.id] : []);
      if (erwartet) {
        expect(r.answer).toBe(`${maschinenregel} [1]`);
        expect(r.lesefassung?.text).toBe(`${lesung} [1]`);
        const zitat = r.answer?.replace(/ \[1\]$/u, "") ?? "";
        expect(ref.statement.indexOf(zitat)).toBe(vor.length + 1);
      }
    },
  );
  it("behält den genauen Wortlaut bei allen zwölf ausgeschriebenen Monaten", () => {
    const monate = [
      "Januar",
      "Februar",
      "März",
      "April",
      "Mai",
      "Juni",
      "Juli",
      "August",
      "September",
      "Oktober",
      "November",
      "Dezember",
    ];
    for (const monat of monate) {
      const satz = `Die nächste Prüfung ist am 1.\u00a0${monat} fällig.`;
      expect(saetze(`${vor} ${satz} ${nach}`)).toEqual([vor, satz, nach]);
    }
    expect(saetze(`„${datum} ist der Stichtag.“ Danach folgt der Bericht.`)).toEqual([
      `„${datum} ist der Stichtag.“`,
      "Danach folgt der Bericht.",
    ]);
  });
  it("trennt Absatz-, Satz-, Feld- und Nummerngrenzen weiterhin", () => {
    expect(saetze("Beginn am 17.\n\nJuni folgt als Überschrift.")).toEqual([
      "Beginn am 17.",
      "Juni folgt als Überschrift.",
    ]);
    expect(saetze("Die Station hat die Nummer 17. Juni ist der nächste Termin.")).toEqual([
      "Die Station hat die Nummer 17.",
      "Juni ist der nächste Termin.",
    ]);
    expect(saetze("Beginn am 17. Später wird geprüft.")).toEqual([
      "Beginn am 17.",
      "Später wird geprüft.",
    ]);
    const teile = quellSegmente({
      id: "test",
      title: "Beginn am 17.",
      statement: "Juni folgt als Überschrift.",
      status: "validiert",
      trust: 95,
    });
    expect(teile).toHaveLength(2);
  });
});

describe("Klickbarer Datumsbeleg aus derselben Fassung", () => {
  const vor = "Für den 16. Juni gibt es eine gesonderte Regel.";
  const original = BRILLE.replace("beim Arbeiten", "am 17. Juni beim Arbeiten");
  const nach = "Am 18. Juni gelten andere Vorgaben.";
  const quelltext = [vor, original, nach].join(" ");
  let umgebung: Awaited<ReturnType<typeof aufbau>>;
  let id: string;
  beforeAll(async () => {
    umgebung = await aufbau();
    const erste = await umgebung.ko.create({
      title: "Arbeitsschutz im Juni am Nordkai",
      statement: vor,
      category: "Betrieb",
      type: "best_practice",
      author: "peter",
      confidentiality: "intern",
    });
    id = erste.id;
    await umgebung.ko.revise(id, { statement: quelltext }, "peter", { expectedVersion: 1 });
    await umgebung.ko.setValidationState(id, { status: "validiert", trust: 90 });
  });
  afterAll(() => umgebung?.app.close());
  it.each([
    ["de", "Ist am 17. Juni in der Schleiferei am Nordkai Augenschutz erforderlich?", original],
    [
      "en",
      "Is eye protection required in the grinding shop at Nordkai on June 17?",
      WIEDERGABE.en.replace("when working", "on June 17 when working"),
    ],
    [
      "nl",
      "Moet je op 17 juni in de slijperij op de Nordkai oogbescherming dragen?",
      WIEDERGABE.nl.replace("bij het werken", "op 17 juni bij het werken"),
    ],
  ] as const)(
    "Ask und Word übergeben der Quellenansicht das volle Original bei einer Frage auf %s",
    async (sprache, frage, lesung) => {
      lage.satz = original;
      lage.wiedergabe = lesung;
      const { draht, anzeige } = await umgebung.seite(frage, {}, sprache);
      expect(draht.result.citedSources).toEqual([id]);
      expect(draht.quellenStand?.[id]).toBe(2);
      expect(anzeige.lesefassung?.text ?? anzeige.answer).toContain(lesung);
      const fund = draht.aussagen?.aussagen
        .flatMap((a) => a.teile.flatMap((teil) => teil.fundstellen))
        .find((f) => f.art === "intern" && f.koId === id && f.koVersion === 2);
      expect(fund).toMatchObject({
        auszug: original,
        start: vor.length + 1,
        ende: vor.length + 1 + original.length,
        kontextVor: vor,
        kontextNach: nach,
      });
      const fenster = await umgebung.word(true);
      try {
        const sicht = await fenster.fragen(frage, sprache);
        expect(sicht).toMatchObject({
          kind: "answered",
          answer: lesung,
          originalstelle: { id, zitierteFassung: 2, passage: original },
        });
      } finally {
        await fenster.app.close();
      }
    },
  );
});

describe("Geltungsabgleich nach einer leeren Modellwahl", () => {
  it("der deutsche Satzanfangsartikel ist beim niederländischen Pronomen kein Eigenname", async () => {
    lage.satz = PROBEZEIT;
    lesedienst.an = false;
    const { draht, anzeige } = await probe.seite(
      "Hoe lang duurt die?",
      { gespraechsfaden: ["Wat is de proeftijd?"] },
      "nl",
    );
    expect(draht.result.citedSources).toEqual([probe.ids.get(PROBEZEIT)]);
    expect(anzeige.lesefassung?.text).toContain(PROBEZEIT_WIEDERGABE.nl);
  });

  it.each([
    [
      "replace",
      "In de slijpwinkel op Nordkai moeten beschermende glazen worden gedragen bij het werken op de machines.",
      WIEDERGABE.nl,
    ],
    [
      "faithful",
      "Werk je aan machines in het slijpatelier aan de Nordkai, dan moet je een veiligheidsbril dragen.",
      "Werk je aan machines in het slijpatelier aan de Nordkai, dan moet je een veiligheidsbril dragen.",
    ],
  ])(
    "prüft die niederländischen Fachbegriffe am gewählten Satz: %s",
    async (judgment, ersterText, erwartet) => {
      lage.wiedergabe = ersterText;
      const sonst = modell.getMockImplementation();
      const gelesen: string[] = [];
      modell.mockImplementation(async (system, eingabe) => {
        if (!system.startsWith("Review the workplace terminology"))
          return (await sonst?.(system, eingabe)) ?? "";
        gelesen.push(eingabe);
        const id = eingabe
          .split("\n")
          .find((zeile) => zeile.endsWith(`| ${BRILLE}`))
          ?.split(" | ")[0];
        return JSON.stringify({ judgment, ...(id ? { renderings: { [id]: WIEDERGABE.nl } } : {}) });
      });
      const { draht, anzeige } = await probe.seite("Is oogbescherming verplicht in de slijperij?");
      expect(gelesen).toHaveLength(1);
      expect(gelesen[0]).toContain(BRILLE);
      expect(gelesen[0]).not.toContain(PROBEZEIT);
      expect(draht.result).toMatchObject({ answered: true, citedSources: [probe.ids.get(BRILLE)] });
      expect(anzeige.lesefassung?.text).toContain(erwartet);
    },
  );

  it.each([
    [
      "Was ist die Probezeit?",
      "Und bei Teilzeit?",
      "Die Probezeit beträgt auch bei Teilzeit sechs Monate.",
    ],
    [
      "What is the probationary period?",
      "What about part-time staff?",
      "The probationary period for part-time staff is six months.",
    ],
    ["Wat is de proeftijd?", "En bij deeltijd?", "Bij deeltijd is de proeftijd zes maanden."],
    [
      "Was ist die Probezeit?",
      "Gilt das auch für Auszubildende?",
      "Die Probezeit beträgt auch für Auszubildende sechs Monate.",
    ],
    [
      "What is the probationary period?",
      "Does that also apply to temporary workers?",
      "The probationary period for temporary workers is six months.",
    ],
    [
      "Wat is de proeftijd?",
      "Geldt dit ook voor uitzendkrachten?",
      "De proeftijd voor uitzendkrachten is zes maanden.",
    ],
  ])(
    "die kurze Rückfrage braucht ihren eigenen Beleg: %s → %s",
    async (vorher, frage, explizit) => {
      lage.satz = PROBEZEIT;
      const auswahl = (saetze: string[]) =>
        sindSuchbedingungenBelegt(`${vorher} → ${frage}`, saetze, [], true, []);
      expect(auswahl([PROBEZEIT])).toBe(false);
      expect(auswahl([explizit])).toBe(true);
      const { draht } = await probe.seite(frage, { gespraechsfaden: [vorher] });
      expect(draht.result).toMatchObject({ answered: false, answer: null, citedSources: [] });
    },
  );

  it.each([
    "Ist die Schutzbrille draußen am Nordkai vorgeschrieben?",
    "Are safety glasses required outdoors at Nordkai?",
    "Is een veiligheidsbril verplicht buiten op de Nordkai?",
  ])("ein freier Ortsumstand braucht die Originalaussage selbst: %s", async (frage) => {
    const aussen = "Am Nordkai ist im Freien eine Schutzbrille vorgeschrieben.";
    const modellbehauptung = [{ frage, beleg: "beim Arbeiten an den Maschinen" }];
    expect(sindSuchbedingungenBelegt(frage, [BRILLE], modellbehauptung, true, [aussen])).toBe(
      false,
    );
    expect(sindSuchbedingungenBelegt(frage, [aussen], [], true, [])).toBe(true);
    const { draht } = await probe.seite(frage);
    expect(draht.result).toMatchObject({ answered: false, answer: null, citedSources: [] });
    expect(draht.pruefrahmen?.themenquelle?.originalstelle).toBe(BRILLE);
  });

  it("auch ein fremdsprachiger Worttreffer erhält den fachsprachlichen Leseauftrag", async () => {
    const sonst = modell.getMockImplementation();
    modell.mockImplementation(async (system, eingabe) => {
      if (eingabe.includes("\n") && system.includes("numbered sources")) return `${BRILLE} [1]`;
      return (await sonst?.(system, eingabe)) ?? "";
    });
    const { draht, anzeige } = await probe.seite("Nordkai Schutzbrille?", {}, "nl");
    const erster = modell.mock.calls.find(([, eingabe]) => eingabe.includes(BRILLE));
    expect(erster?.[0]).toContain("lesefassung");
    expect(draht.result.citedSources).toEqual([probe.ids.get(BRILLE)]);
    expect(anzeige.lesefassung?.text).toContain(WIEDERGABE.nl);
  });

  function zweitesUrteil(antwort: (stelle: string) => object, satz = BRILLE) {
    lage.satz = satz;
    lage.vorschlag = "keiner";
    const sonst = modell.getMockImplementation();
    modell.mockImplementation(async (system, eingabe) => {
      if (!system.startsWith("Compare the question with each original passage")) {
        return (await sonst?.(system, eingabe)) ?? "";
      }
      const original = eingabe.split("\n").find((zeile) => zeile.endsWith(`| ${satz}`));
      const stelle = original?.split(" | ")[0];
      return JSON.stringify(stelle ? antwort(stelle) : { relation: "unrelated" });
    });
  }

  it.each([
    ["What is the probationary period?", "probationary period", "en"],
    ["Wat is de proeftijd?", "proeftijd", "nl"],
  ] as const)(
    "beantwortet die Titelfrage aus dem vollständigen Original: %s",
    async (frage, thema, sprache) => {
      zweitesUrteil(
        (id) => ({
          relation: "answers",
          passage: id,
          questionTopic: thema,
          sourceTopic: "Probezeit",
          rendering: PROBEZEIT_WIEDERGABE[sprache],
        }),
        PROBEZEIT,
      );
      const { draht, anzeige } = await probe.seite(frage);
      expect(draht.result).toMatchObject({
        answered: true,
        citedSources: [probe.ids.get(PROBEZEIT)],
      });
      expect(draht.result.answer).toContain(PROBEZEIT);
      expect(anzeige.lesefassung?.text).toContain(PROBEZEIT_WIEDERGABE[sprache]);
    },
  );

  it.each([
    [
      "Do I need safety glasses when grinding by hand outdoors at Nordkai?",
      "safety glasses",
      "by hand outdoors",
    ],
    [
      "Moet ik op de Nordkai ook buiten een veiligheidsbril dragen als ik met de hand slijp?",
      "veiligheidsbril",
      "met de hand",
    ],
  ])("liefert den engeren Beleg ohne Zusage zur Ausnahme: %s", async (frage, thema, grenze) => {
    zweitesUrteil((id) => ({
      relation: "narrower",
      passage: id,
      questionTopic: thema,
      sourceTopic: "Schutzbrille",
      questionLimit: grenze,
      sourceLimit: "beim Arbeiten an den Maschinen",
    }));
    const { draht } = await probe.seite(frage);
    expect(draht.result).toMatchObject({ answered: false, answer: null, citedSources: [] });
    expect(draht.pruefrahmen?.themenquelle).toMatchObject({
      id: probe.ids.get(BRILLE),
      fassung: 1,
      originalstelle: BRILLE,
    });
  });

  it.each([
    ["erfundener Wortlaut", "handgeführte Geräte", AUSSERHALB[1][1]],
    ["nur gleicher Standort", "Nordkai", AUSSERHALB[1][1]],
    [
      "anderer Standort",
      "Schutzbrille",
      "Do I need to protect my eyes at Southport when grinding by hand outdoors?",
    ],
  ])("%s ergibt auch im zweiten Vergleich keinen Verweis", async (_, thema, frage) => {
    zweitesUrteil((id) => ({
      relation: "narrower",
      passage: id,
      questionTopic: "eyes",
      sourceTopic: thema,
      questionLimit: "by hand outdoors",
      sourceLimit: "beim Arbeiten an den Maschinen",
    }));
    const { draht } = await probe.seite(frage);
    expect(draht.result.answered).toBe(false);
    expect(draht.pruefrahmen?.themenquelle).toBeUndefined();
  });

  it.each([
    [
      "Do I need to protect my eyes when grinding at Nordkai?",
      "when grinding at Nordkai",
      WIEDERGABE.en,
    ],
    [
      "Moet ik mijn ogen beschermen als ik op de Nordkai slijp?",
      "als ik op de Nordkai slijp",
      WIEDERGABE.nl,
    ],
  ])(
    "prüft die Tätigkeit auch am im Original genannten Arbeitsort: %s",
    async (frage, umstand, lesefassung) => {
      const sonst = modell.getMockImplementation();
      modell.mockImplementation(async (system, eingabe) =>
        system.startsWith("The question names a circumstance")
          ? JSON.stringify({ bedingungen: [{ frage: umstand, beleg: "Schleiferei" }] })
          : ((await sonst?.(system, eingabe)) ?? ""),
      );
      const { draht, anzeige } = await probe.seite(frage);
      expect(draht.result).toMatchObject({ answered: true, citedSources: [probe.ids.get(BRILLE)] });
      expect(anzeige.lesefassung?.text).toContain(lesefassung);
    },
  );
});

describe("Eine engere Regel ist ein Lesehinweis für die offene Frage", () => {
  it.each(AUSSERHALB)(
    "%s: Ask und Word liefern Originalstelle und eigenen Klärungsweg",
    async (sprache, frage) => {
      lage.vorschlag = "passend";
      const { draht } = await probe.seite(frage);
      expect(draht.result).toMatchObject({
        answered: false,
        answer: null,
        citedSources: [],
        sources: [],
      });
      const ref = { id: probe.ids.get(BRILLE), fassung: 1, originalstelle: BRILLE };
      expect(draht.pruefrahmen?.themenquelle).toMatchObject(ref);
      expect(draht.gap?.id).toBeTruthy();
      const fenster = await probe.word(true);
      try {
        const aus = await fenster.fragen(frage, sprache);
        expect(aus).toMatchObject({ kind: "gap", themenquelle: ref, lueckeId: draht.gap?.id });
      } finally {
        await fenster.app.close();
      }
    },
  );

  it.each(["erfunden", "keiner"] as const)(
    "%s: kein Vorschlag aus einem fehlenden oder erfundenen Beleg",
    async (wert) => {
      lage.vorschlag = wert;
      const { draht } = await probe.seite(AUSSERHALB[1][1]);
      expect(draht.result.answered).toBe(false);
      expect(draht.pruefrahmen?.themenquelle).toBeUndefined();
    },
  );

  it("Klara belegt die Navigation aus dem eigenen Lauf und prüft das heutige Leserecht erneut", async () => {
    lage.vorschlag = "passend";
    const { draht } = await probe.seite(AUSSERHALB[1][1]);
    const { draht: andere } = await probe.seite(AUSSERHALB[2][1]);
    if (!draht.answerId || !draht.gap || !andere.gap) throw Error("Missing recorded test run");
    const objektbezug = { pfad: "/fragen", seitenName: "Ask", objekt: "Klara" };
    const zeit = new Date().toISOString();
    const g: KlaraGespraech = {
      id: "dialog",
      kontoId: "peter",
      objektbezug,
      letzterSchritt: null,
      einwilligungAm: zeit,
      angelegtAm: zeit,
      geaendertAm: zeit,
      fassung: 1,
      nachrichten: [
        {
          von: "klara",
          modus: "ohne_ki",
          grund: null,
          wissensklasse: null,
          id: "beitrag",
          text: "injected answer",
          objektbezug,
          antwortId: draht.answerId,
          quellen: [],
          lueckeId: draht.gap.id,
          angelegtAm: zeit,
          lesesprache: "en",
        },
      ],
    };
    let sichtbar = true;
    const sicht = new KlaraGespraechAusgabe({
      ko: probe.ko,
      antworten: probe.snapshots,
      eigeneOffeneFrage: (id, konto, hash) => probe.ask.eigeneOffeneFrage(id, konto, hash),
      rechte: {
        nutzer: async (id) => ({ id, role: "admin" }),
        lies: async () => (sichtbar ? ({ quelle: { id: probe.ids.get(BRILLE) } } as never) : null),
      },
    });
    const eigene = (await sicht.sicht(g)).nachrichten[0];
    expect(eigene).toMatchObject({
      quellen: [],
      grund: "keine_belegte_antwort",
      lueckeId: draht.gap.id,
      themenquelle: { originalstelle: BRILLE, id: probe.ids.get(BRILLE), fassung: 1 },
    });
    expect(eigene?.text).not.toContain("injected");
    const anderesZiel = (
      await sicht.sicht({
        ...g,
        nachrichten: g.nachrichten.map((n) => ({ ...n, lueckeId: andere.gap?.id ?? "invalid" })),
      })
    ).nachrichten[0];
    expect(anderesZiel?.lueckeId).toBeUndefined();
    sichtbar = false;
    for (const kontoId of ["peter", "zweiter"]) {
      const verborgen = (await sicht.sicht({ ...g, kontoId })).nachrichten[0];
      expect(verborgen).toMatchObject({
        grund: "inhalt_nicht_verfuegbar",
        quellen: [],
        antwortId: null,
      });
      expect(verborgen?.themenquelle).toBeUndefined();
      expect(verborgen?.lueckeId).toBeUndefined();
    }
  });
});

import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { describe, expect, it } from "vitest";

const script = readFileSync("apps/web/public/word-addin/rueckruf-erkennung.js", "utf8");
const { erkennen, tagErkennen } = runInNewContext(`${script}\nKlaraRueckrufErkennung`) as {
  erkennen(
    text: string,
    lang: string,
    now: Date,
  ): { person: string | null; tag: string | null } | null;
  tagErkennen(text: string, lang: string, now: Date): string | null;
};
const now = new Date(2026, 11, 3, 10, 30);
const tuesday = "2026-12-08";
const friday = "2026-12-04";

describe("Rückruf aus der Word-Auswahl", () => {
  it.each([
    ["de", "Bitte ruf Lea am Dienstag zurück.", "Lea", tuesday],
    ["de", "Tom wartet am Freitag auf meinen Anruf.", "Tom", friday],
    ["de", "Nora bittet um einen Rückruf.", "Nora", null],
    ["en", "Please call Lea back on Tuesday.", "Lea", tuesday],
    ["en", "Tom is expecting my call on Friday.", "Tom", friday],
    ["en", "Nora is waiting for my call.", "Nora", null],
    ["nl", "Bel Lea dinsdag terug.", "Lea", tuesday],
    ["nl", "Tom verwacht mijn telefoontje op vrijdag.", "Tom", friday],
    ["nl", "Nora wacht op mijn telefoontje.", "Nora", null],
    ["de", "Ruf am Dienstag André van Dijk an!", "André van Dijk", tuesday],
    ["de", "Ich soll Zoë morgen zurückrufen.", "Zoë", friday],
    ["en", "I owe Siân O’Connor a call tomorrow.", "Siân O’Connor", friday],
    ["en", "Eva-Marie is waiting for a call back from me on Friday.", "Eva-Marie", friday],
    ["nl", "Kun je de Vries vrijdag terugbellen?", "de Vries", friday],
    ["nl", "Li verwacht dat ik haar vrijdag terugbel.", "Li", friday],
    ["en", "Tom wartet auf meinen Anruf.", "Tom", null],
    ["de", "Ruf bitte Lea am Dienstag zurück.", "Lea", tuesday],
    ["de", "Rückruf bei Lea am Freitag.", "Lea", friday],
    ["en", "Tom asked me to call him back on Friday.", "Tom", friday],
    ["en", "Call back Lea on Tuesday.", "Lea", tuesday],
    ["nl", "Bel alsjeblieft Lea dinsdag terug.", "Lea", tuesday],
    ["nl", "Nora op dinsdag terugbellen.", "Nora", tuesday],
    ["de", "Bitte ruf ihn am Freitag zurück.", null, friday],
    ["nl", "Bel haar terug.", null, null],
    ["en", "Call him back on 2026-12-08.", null, tuesday],
    ["de", "Tom wartet seit Freitag auf meinen Anruf.", "Tom", null],
    ["en", "Call Lea back on Tuesday or Friday.", "Lea", null],
  ] as const)("erkennt %s · %s", (lang, text, person, tag) => {
    expect(erkennen(text, lang, now)).toEqual({ person, tag });
  });

  it.each([
    "Bitte ruf Lea nicht am Dienstag zurück.",
    "Tom ruft mich am Freitag an.",
    "Tom soll mich am Freitag zurückrufen.",
    "Do not call Lea on Friday.",
    "Tom's waiting for Joe to call on Friday.",
    "Tom will call me back on Tuesday.",
    "Bel Lea niet op vrijdag.",
    "Tom belt mij vrijdag terug.",
    "Tom wacht op het pakket.",
    "Ruf Lea und Nora am Freitag an.",
    "Call off the meeting on Friday.",
    "If possible call Tom back.",
    "Please call Lea back. Return Tom's call on Tuesday.",
  ])("bietet keinen Rückruf für %s an", (text) => {
    expect(erkennen(text, "de", now)).toBeNull();
  });
});

describe("Fälligkeit als lokaler Kalendertag", () => {
  it.each([
    ["de", "Dienstag", tuesday],
    ["en", "On Friday", friday],
    ["nl", "op vrijdag", friday],
    ["en", "day after tomorrow", "2026-12-05"],
    ["de", "übermorgen", "2026-12-05"],
    ["nl", "overmorgen", "2026-12-05"],
    ["en", "2026-12-04", friday],
    ["de", "04.12.2026", friday],
    ["nl", "04-12-2026", friday],
    ["en", "04/05/2027", null],
    ["en", "Friday or Tuesday", null],
    ["de", "letzten Dienstag", null],
    ["nl", "vorige week vrijdag", null],
    ["de", "am Morgen", null],
    ["en", "never Friday", null],
    ["de", "2026-02-31", null],
    ["nl", "gisteren", null],
    ["de", "Donnerstag", null],
    ["en", "today", "2026-12-03"],
    ["en", "2026-12-01", null],
  ] as const)("%s · %s", (lang, input, tag) => {
    expect(tagErkennen(input, lang, now)).toBe(tag);
  });
  it("wechselt rund um Mitternacht und Jahresgrenze den lokalen Kalendertag", () => {
    expect(tagErkennen("tomorrow", "en", new Date(2026, 11, 31, 23, 58))).toBe("2027-01-01");
    expect(tagErkennen("morgen", "nl", new Date(2026, 2, 28, 23, 58))).toBe("2026-03-29");
  });
});

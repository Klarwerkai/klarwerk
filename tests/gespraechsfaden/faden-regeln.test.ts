// ================================================================================================
// R-0348 · Ben, Nacharbeit 2, Befund 1 — DER THEMENANKER FÄLLT BEIM BEGRENZEN NICHT HERAUS.
// ================================================================================================
//
// Auf „Wie werden Urlaubstage berechnet?" folgen mehrere „Und bei …?"-Nachfragen. Bis Nacharbeit 2
// begrenzte `fadenNachAntwort` auf die jüngsten drei Fragen; nach drei Nachfragen erwähnte keine
// übermittelte Frage mehr Urlaubstage. Jetzt bleibt die erste Frage als Anker, dazu die jüngsten.
import { describe, expect, it } from "vitest";
import {
  FADEN_MAX_FRAGEN,
  fadenBegrenzen,
  fadenFuerAnfrage,
  fadenNachAntwort,
} from "../../apps/web/src/lib/gespraechsfaden";

const ANKER = "Wie werden Urlaubstage berechnet?";
const NACHFRAGEN = ["Und in Teilzeit?", "Und bei Azubis?", "Und in Elternzeit?", "Und im Minijob?"];

describe("R-0348 · Faden-Regeln", () => {
  it("R1 · nach vier Nachfragen trägt die nächste Anfrage weiterhin die themengebende Erstfrage", () => {
    let faden: string[] = [];
    for (const frage of [ANKER, ...NACHFRAGEN]) {
      faden = fadenNachAntwort(faden, frage);
      expect(faden[0]).toBe(ANKER);
      expect(faden.length).toBeLessThanOrEqual(FADEN_MAX_FRAGEN);
    }
    const gesendet = fadenFuerAnfrage(faden, "Und bei Kurzarbeit?");
    expect(gesendet).toEqual([ANKER, "Und in Elternzeit?", "Und im Minijob?"]);
  });

  it("R2 · KALIBRIERUNG: ohne Anker hätte die reine Jüngsten-Regel das Thema verloren", () => {
    const alleFragen = [ANKER, ...NACHFRAGEN];
    expect(alleFragen.slice(-FADEN_MAX_FRAGEN)).not.toContain(ANKER);
    expect(fadenBegrenzen(alleFragen)).toContain(ANKER);
  });

  it("R3 · Auffrischungen verschieben den Anker nicht und schicken sich nicht selbst mit", () => {
    const faden = fadenNachAntwort(fadenNachAntwort([], ANKER), "Und in Teilzeit?");
    expect(fadenNachAntwort(faden, ANKER)).toEqual(faden);
    expect(fadenFuerAnfrage(faden, "Und in Teilzeit?")).toEqual([ANKER]);
  });

  it.each([
    [
      "Was ist die Probezeit und wann endet sie?",
      "Wie lange dauert sie?",
      "Gilt sie auch für Auszubildende?",
    ],
    [
      "What is the probationary period and when does it end?",
      "How long is it?",
      "When does it end?",
    ],
    [
      "Wat is de proeftijd en geldt die ook voor stagiairs?",
      "Hoe lang duurt die?",
      "Geldt die ook voor stagiairs?",
    ],
    ["Was ist die Probezeit?", "Und bei Teilzeit?", "Gilt das auch für Auszubildende?"],
    [
      "What is the probationary period?",
      "What about part-time staff?",
      "Does that apply to trainees?",
    ],
    ["Wat is de proeftijd?", "En hoe zit dat met deeltijd?", "Geldt dit ook voor stagiairs?"],
  ])("eine neue Frage beginnt im selben Gespräch ein neues Thema: %s", (neu, nachfrage, danach) => {
    const alt = [ANKER, ...NACHFRAGEN];
    expect(fadenFuerAnfrage(alt, neu)).toEqual([]);
    const aktuellerFaden = fadenNachAntwort(alt, neu);
    expect(aktuellerFaden).toEqual([neu]);
    expect(fadenFuerAnfrage(aktuellerFaden, nachfrage)).toEqual([neu]);
    expect(fadenFuerAnfrage([...alt, neu, nachfrage], danach)).toEqual([neu, nachfrage]);
    expect(fadenFuerAnfrage(fadenNachAntwort(aktuellerFaden, nachfrage), danach)).toEqual([
      neu,
      nachfrage,
    ]);
  });
});

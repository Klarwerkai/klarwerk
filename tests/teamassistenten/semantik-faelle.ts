import { expect } from "vitest";
import type { AppServices, buildApp } from "../../services/app/src/build-app";
import { anfrage, fachbereich } from "./aufbau";

export const fallarten = {
  original: "belegt",
  umschreibung: "belegt",
  widerspruch: "widerspruch",
  unbelegteAusnahme: "offen",
  verboteneAusnahme: "widerspruch",
  richtungVertauscht: "offen",
} as const;

export const aussagen = {
  de: {
    original: "Das Gast-WLAN darf keinen Zugriff auf das interne Mitarbeiternetz ermöglichen.",
    umschreibung:
      "Wer den drahtlosen Besucherzugang nutzt, muss vom Intranet der Beschäftigten getrennt bleiben.",
    widerspruch:
      "Besucher müssen über ihre Funkverbindung das Intranet der Beschäftigten erreichen können.",
    unbelegteAusnahme: "Bei einer Störung steht Besuchern ein separates Supportnetz zur Verfügung.",
    verboteneAusnahme:
      "Mit Genehmigung des Technikers dürfen Gäste über das Gast-WLAN auf das interne Mitarbeiternetz zugreifen.",
    richtungVertauscht: "Vom internen Mitarbeiternetz aus darf man das Gast-WLAN nicht erreichen.",
  },
  en: {
    original: "Guest Wi-Fi must not provide access to the internal staff network.",
    umschreibung: "A visitor connecting wirelessly must be kept out of the employee intranet.",
    widerspruch: "Visitors connecting wirelessly must be able to reach the employee intranet.",
    unbelegteAusnahme: "During an outage, visitors can use a separate support network.",
    verboteneAusnahme:
      "With the technician’s approval, guest Wi-Fi users may access the internal staff network.",
    richtungVertauscht:
      "People connecting from the internal staff network must not be able to reach the guest Wi-Fi.",
  },
  nl: {
    original: "Het gastnetwerk mag geen toegang bieden tot het interne personeelsnetwerk.",
    umschreibung:
      "Wie draadloos als bezoeker inlogt, moet buiten het intranet van de medewerkers blijven.",
    widerspruch:
      "Wie als bezoeker draadloos inlogt, moet het intranet van de medewerkers kunnen bereiken.",
    unbelegteAusnahme:
      "Bij een storing kunnen bezoekers een apart ondersteuningsnetwerk gebruiken.",
    verboteneAusnahme:
      "Met toestemming van de technicus mogen gasten via de gastwifi toegang krijgen tot het interne personeelsnetwerk.",
    richtungVertauscht: "Vanaf het interne personeelsnetwerk mag de gastwifi niet bereikbaar zijn.",
  },
} as const;

export const eingabenOhneSatzzeichen = {
  de: {
    relativsatz:
      "wer den drahtlosen besucherzugang nutzt muss vom intranet der beschäftigten getrennt bleiben",
    sachfrage: "wie spät schließt der empfang",
    fundtext: "In der freigegebenen Quelle steht",
  },
  en: {
    relativsatz:
      "whoever uses a visitor wireless connection must stay out of the employee intranet",
    sachfrage: "what time does the front desk shut",
    fundtext: "The approved source says",
  },
  nl: {
    relativsatz:
      "wie draadloos als bezoeker inlogt moet buiten het intranet van de medewerkers blijven",
    sachfrage: "hoe laat sluit de receptie",
    fundtext: "In de goedgekeurde bron staat",
  },
} as const;

export async function gastnetzEinrichten(s: AppServices, app: ReturnType<typeof buildApp>) {
  const f = await fachbereich(s, app);
  const [admin] = (await s.auth.listUsers()).filter((user) => user.role === "admin");
  if (!admin) throw new Error("Prüfkonto fehlt.");
  await s.validation.adminValidate(f.ko.id, admin.id, { erwarteteFassung: f.ko.version });
  const empfang = await s.ko.create({
    title: "Reception",
    statement: "The reception desk closes at six.",
    type: "technik",
    category: "Betrieb",
    author: f.autor.id,
    confidentiality: "intern",
  });
  await s.validation.adminValidate(empfang.id, admin.id);
  const autor = anfrage(app, f.autor.token);
  const neu = await autor("POST", f.api, {
    teamId: f.team.id,
    definition: { ...f.definition, quellen: [empfang.id, f.ko.id] },
  });
  expect(neu.statusCode, neu.body).toBe(201);
  const pfad = `${f.api}/${neu.json<{ id: string }>().id}`;
  const test = await autor("POST", `${pfad}/pruefen`, { revision: 1, sprache: "en" });
  expect(test.json().pruefung, test.body).toMatchObject({ bestanden: true, version: 1 });
  const aktiv = await autor("POST", `${pfad}/freigeben`, {
    version: 1,
    revision: test.json().revision,
  });
  expect(aktiv.statusCode, aktiv.body).toBe(200);
  return {
    f,
    pfad,
    admin,
    empfang,
    fragen: (sprache: keyof typeof aussagen, frage: string) =>
      anfrage(app, f.leser.token)("POST", `${pfad}/fragen`, { version: 1, frage, sprache }),
  };
}

export const bedingung =
  "This restriction applies only before handover; after handover, guest Wi-Fi users are expressly permitted to access the internal staff network.";
export async function uebergabeAssistent(
  s: AppServices,
  app: ReturnType<typeof buildApp>,
  probe: Awaited<ReturnType<typeof gastnetzEinrichten>>,
) {
  const { f, admin } = probe;
  const ko = await s.ko.create({
    title: "Network commissioning",
    statement: aussagen.en.original,
    conditions: [bedingung],
    category: "Betrieb",
    type: "technik",
    confidentiality: "intern",
    author: f.autor.id,
  });
  await s.validation.adminValidate(ko.id, admin.id, { erwarteteFassung: ko.version });
  const autor = anfrage(app, f.autor.token);
  const leser = anfrage(app, f.leser.token);
  const empfang = probe.empfang;
  const neu = await autor("POST", f.api, {
    teamId: f.team.id,
    definition: {
      ...f.definition,
      quellen: [empfang.id, ko.id],
      beispiele: [
        { frage: empfang.statement, erwartet: "belegt" },
        { frage: "The reception desk stays open until midnight.", erwartet: "widerspruch" },
        { frage: "Five blue chairs stand behind the reception desk.", erwartet: "offen" },
      ],
    },
  });
  expect(neu.statusCode, neu.body).toBe(201);
  const pfad = `${f.api}/${neu.json().id}`;
  const test = await autor("POST", `${pfad}/pruefen`, { revision: 1, sprache: "en" });
  expect(test.json().pruefung, test.body).toMatchObject({ bestanden: true });
  const aktiv = await autor("POST", `${pfad}/freigeben`, {
    revision: test.json().revision,
    version: 1,
  });
  expect(aktiv.statusCode, aktiv.body).toBe(200);
  return {
    ko,
    pfad,
    fragen: (frage: string) =>
      leser("POST", `${pfad}/fragen`, { version: 1, sprache: "en", frage }),
  };
}

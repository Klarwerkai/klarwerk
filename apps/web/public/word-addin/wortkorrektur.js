// biome-ignore lint/suspicious/noRedundantUseStrict: Office loads this file as a classic script.
"use strict";

function askKorrekturAusschnitt(aenderung, sprache) {
  const ausschnitt = document.createElement("section");
  ausschnitt.className = "kw-wortaenderung";
  function zeile(label, text, tag) {
    const p = document.createElement("p");
    const titel = document.createElement("strong");
    titel.textContent = t(label, null, sprache);
    const umfeld = document.createElement("span");
    umfeld.append(aenderung.links);
    if (text) {
      const wort = document.createElement(tag);
      wort.textContent = text;
      umfeld.appendChild(wort);
    }
    umfeld.append(aenderung.rechts);
    p.append(titel, " ", umfeld);
    ausschnitt.appendChild(p);
  }
  zeile("askKorrekturVorher", aenderung.vorher, "del");
  zeile("askKorrekturNachher", aenderung.ersatz, "ins");
  return ausschnitt;
}

function askGebundenePassagePruefen(anker, frage, aenderung, quellstand) {
  askKorrekturAuftrag = {
    anker: anker,
    text: anker.text,
    frage: frage,
    aenderung: aenderung,
    quellstand: quellstand,
  };
  try {
    askKlara();
  } finally {
    askKorrekturAuftrag = null;
  }
}

function askGeaendertePassage(meldung, schluessel, anker, frage, sprache) {
  meldung.textContent = `${t(schluessel, null, sprache)} `;
  if (!anker || !askVergleichHatWordBereich(anker.text)) return;
  const erneut = document.createElement("button");
  erneut.type = "button";
  erneut.textContent = t("askVergleichErneut", null, sprache);
  erneut.addEventListener("click", async () => {
    if (
      askLaeuft ||
      askKorrekturInArbeit ||
      anker !== askVergleichWordAnker ||
      !askVergleichHatWordBereich(anker.text)
    )
      return;
    erneut.disabled = true;
    try {
      const original = await Word.run(anker.bereich, async (context) => {
        anker.bereich.load("text");
        await context.sync();
        return anker.bereich.text;
      });
      const text = original.replace(/\r\n?/g, "\n").trim();
      if (
        anker !== askVergleichWordAnker ||
        !askVergleichHatWordBereich(anker.text) ||
        !text ||
        text.length > WORD_ADDIN_ASK_MAX_CHARS
      ) {
        meldung.textContent = t(
          text.length > WORD_ADDIN_ASK_MAX_CHARS ? "askAbsatzZuLang" : "askVergleichVeraltet",
          null,
          sprache,
        );
        return;
      }
      if (anker.original !== original) anker.ruecknahme = null;
      anker.original = original;
      anker.text = text;
      askGebundenePassagePruefen(anker, frage, null, null);
    } catch (e) {
      meldung.textContent = t("askVergleichVeraltet", null, sprache);
    } finally {
      erneut.disabled = false;
    }
  });
  meldung.appendChild(erneut);
}

function askRuecknahmeZeichnen(aktionen, meldung, anker, frage, sprache) {
  const ruecknahme = anker?.ruecknahme;
  if (!ruecknahme) return;
  const knopf = document.createElement("button");
  knopf.type = "button";
  knopf.textContent = t("askKorrekturZurueck", null, sprache);
  function gilt() {
    return (
      !askLaeuft &&
      !klaraS4FragenGesperrt() &&
      askVergleichWordAnker === anker &&
      anker.ruecknahme === ruecknahme &&
      askVergleichHatWordBereich(anker.text)
    );
  }
  knopf.addEventListener("click", async () => {
    if (!gilt() || askKorrekturInArbeit) return;
    askKorrekturInArbeit = anker;
    knopf.disabled = true;
    try {
      const stand = await wordKorrekturAnwenden(Word, anker, ruecknahme, gilt);
      if (stand !== "geschrieben") {
        if (stand === "ungewiss") anker.ruecknahme = null;
        askGeaendertePassage(
          meldung,
          stand === "ungewiss" ? "askKorrekturErneut" : "askVergleichVeraltet",
          anker,
          frage,
          sprache,
        );
        return;
      }
      anker.ruecknahme = null;
      askGebundenePassagePruefen(anker, frage, null, null);
    } finally {
      if (askKorrekturInArbeit === anker) askKorrekturInArbeit = null;
    }
  });
  aktionen.appendChild(knopf);
}

function askKorrekturZeichnen(block, outcome, meldung) {
  const officeDokument = window.Office && Office.context && Office.context.document;
  if (String(officeDokument?.mode).toLowerCase() === "readonly") return;
  const korrektur = askWortkorrektur(outcome, askQuellenAufgeloest);
  if (!korrektur) return;
  const dokument = outcome.direktvergleich.dokument;
  const sprache = outcome.direktvergleich.sprache;
  const aenderung = {
    links: dokument.slice(korrektur.kontext.start, korrektur.start),
    vorher: korrektur.vorher,
    ersatz: korrektur.ersatz,
    rechts: dokument.slice(korrektur.start + korrektur.vorher.length, korrektur.kontext.end),
  };
  const vorschau = askKorrekturAusschnitt(aenderung, sprache);
  vorschau.classList.add("kw-korrektur");
  const wortpaar = document.createElement("div");
  wortpaar.className = "kw-korrekturpaar";
  const pfeil = document.createElement("span");
  pfeil.setAttribute("aria-hidden", "true");
  pfeil.textContent = "→";
  wortpaar.append(vorschau.firstElementChild, pfeil, vorschau.lastElementChild);
  vorschau.appendChild(wortpaar);
  const uebernehmen = document.createElement("button");
  uebernehmen.type = "button";
  uebernehmen.textContent = t("askKorrekturAnwenden", null, sprache);
  const anker = askVergleichWordAnker;
  const frage = currentAskQuestion;
  function gilt() {
    return (
      currentAskOutcome === outcome &&
      anker === askVergleichWordAnker &&
      askVergleichHatWordBereich(dokument) &&
      !askLaeuft &&
      !klaraS4FragenGesperrt()
    );
  }
  uebernehmen.addEventListener("click", async () => {
    if (askKorrekturInArbeit || !gilt() || anker.korrekturVerbraucht) return;
    askKorrekturInArbeit = anker;
    uebernehmen.disabled = true;
    try {
      const quellen = await resolveAskSources([outcome.direktvergleich.quellfassungen[0].id], true);
      if (!gilt()) return;
      if (!askWortkorrektur(outcome, quellen)) {
        askGeaendertePassage(meldung, "askKorrekturQuelleVeraltet", anker, frage, sprache);
        return;
      }
      const stand = await wordKorrekturAnwenden(Word, anker, korrektur, gilt);
      if (stand !== "geschrieben") {
        if (stand === "ungewiss") anker.korrekturVerbraucht = true;
        askGeaendertePassage(
          meldung,
          stand === "veraltet" ? "askVergleichVeraltet" : "askKorrekturErneut",
          anker,
          frage,
          sprache,
        );
        return;
      }
      if (currentAskOutcome !== outcome || !askVergleichHatWordBereich(korrektur.nachher)) return;
      // Do not read a moved cursor or overwrite a question the user has begun typing.
      anker.ruecknahme = askWortaenderung(korrektur.nachher, dokument);
      askGebundenePassagePruefen(
        anker,
        frage,
        aenderung,
        outcome.direktvergleich.quellfassungen[0],
      );
    } finally {
      if (askKorrekturInArbeit === anker) askKorrekturInArbeit = null;
    }
  });
  vorschau.appendChild(uebernehmen);
  block.appendChild(vorschau);
  return true;
}

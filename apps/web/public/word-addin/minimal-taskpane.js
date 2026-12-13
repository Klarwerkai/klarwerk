/* Die vorhandenen Word-Handler werden an die gemeinsame UI-MIN-Navigation angeschlossen. */
(() => {
  if (!window.KlarwerkWordMinimal) return;
  const el = (id) => document.getElementById(id);
  const companion = el("mini-begleiter");
  let rueckruf = null;
  const toolRoots = ["section-capture", "kw-einstellungen", "kw-hilfe"];
  let auswahlPlanen = null;
  let aktualisiererZeichnen = null;
  let quellschritte = null;
  let historyBinding = null;
  let chosenPage = null;

  function rememberView() {
    if (!historyBinding?.key || chosenPage === null) return;
    try {
      if (chosenPage === "history") localStorage.setItem(historyBinding.key, "history");
      else localStorage.removeItem(historyBinding.key);
    } catch {
      // The History menu also works in a host that disables web storage.
    }
  }

  function bindHistoryView(page) {
    const ui = window.kwWordUi;
    const account = ui?.account;
    const url = officeUsable() && klaraS4Beschreiber().canonicalUrl;
    if (historyBinding && historyBinding.account === account && historyBinding.url === url) return;
    const changed = Boolean(historyBinding);
    const binding =
      account &&
      url &&
      typeof window.crypto?.subtle?.digest === "function" &&
      typeof TextEncoder === "function"
        ? { account, url, key: null }
        : null;
    historyBinding = binding;
    if (changed) {
      chosenPage = null;
      if (page === "history") ui.show("home", false);
    }
    if (!binding) return;
    // The Mac host can replace the whole web view on Reload. Keep just a navigation
    // preference across views. Conversation data and access always come from the server.
    const bytes = new TextEncoder().encode(JSON.stringify([account, url]));
    crypto.subtle
      .digest("SHA-256", bytes)
      .then((digest) => {
        if (
          historyBinding !== binding ||
          ui.account !== account ||
          klaraS4Beschreiber().canonicalUrl !== url
        )
          return;
        binding.key = `kw.word.view.${begleiterHex(digest)}`;
        if (chosenPage !== null) rememberView();
        else if (
          localStorage.getItem(binding.key) === "history" &&
          !el("ask-input").value &&
          document.activeElement !== el("ask-input") &&
          el("mini-menu").hidden
        ) {
          ui.show("history", false);
        }
      })
      .catch(() => {});
  }

  window.kwWordUi = window.KlarwerkWordMinimal.create({
    header: "kw-kopf",
    home: "section-ask",
    composer: "ask-feld",
    input: el("ask-input"),
    settings: ["kw-einstellungen"],
    help: ["kw-hilfe"],
    language: typeof lang === "string" ? lang : "de",
    tools: [
      { key: "capture", ids: ["section-capture"] },
      { key: "compare", ids: ["wv-block"] },
      { key: "terms", ids: ["begriffe-block"] },
      { key: "templates", ids: ["anleitung-block"] },
      { key: "calendar", ids: ["kalender-block"] },
      { key: "learn", ids: ["kw-routinen"] },
      { key: "writing", ids: ["ka6-block", "m5-bild-block"] },
      { key: "knowledge", ids: ["bestand-block", "ka7-block", "ka3-karten", "ka1-block"] },
    ],
    activeElements: ["kw-vormachen"],
    contextText: () => {
      const state = el("klara-s4-mode").textContent;
      return [
        "Word",
        (typeof askMarkierungDa !== "undefined" && askMarkierungDa) || captureAuswahlImFragefeld()
          ? window.kwWordUi?.t("selection")
          : "",
        state === "–" ? el("session-status").textContent : state,
      ]
        .filter(Boolean)
        .join(" · ");
    },
    sourceHref: (id) => koDetailUrl(window.location.origin, id),
    renderSavedComparison: askGespeichertenVergleichZeigen,
    renderLatestComparison: askLetztenVergleichZeigen,
    refreshAccount: checkSession,
    renderOpenQuestion: (parent, message, language) =>
      askOffeneFrageZeigen(parent, message.themenquelle, message.lueckeId, language),
    request: (path, method, body) =>
      fetch(path, {
        method,
        credentials: "include",
        ...(method === "GET" && path === "/api/me/klara/gespraech" ? { cache: "no-store" } : {}),
        ...(body === undefined
          ? {}
          : {
              headers: {
                ...(path.startsWith("/api/office/teamassistenten/") ? klaraS4Header() : {}),
                "content-type": "application/json",
              },
              body: JSON.stringify(body),
            }),
      }).then(async (res) => ({
        status: res.status,
        json: await res.json().catch(() => null),
        version: res.headers.get("x-kw-available-version"),
      })),
    navigate: (page, userAction) => {
      if (userAction) {
        chosenPage = page;
        rememberView();
      }
      if (page === "tool-capture") setTab("capture");
      else
        kwAnsichtSetzen(
          page === "settings" ? "einstellungen" : page === "help" ? "hilfe" : "fragen",
        );
      if (page.startsWith("tool-")) {
        if (typeof updateAskState === "function") updateAskState();
        if (typeof bestandNeuzeichnen === "function") bestandNeuzeichnen();
        if (typeof m5SichtbarkeitZeichnen === "function") m5SichtbarkeitZeichnen();
        if (typeof ka7SichtbarkeitZeichnen === "function") ka7SichtbarkeitZeichnen();
        if (typeof anleitungZeichnen === "function") anleitungZeichnen();
        if (typeof wvSichtbarkeitZeichnen === "function") wvSichtbarkeitZeichnen();
      }
    },
    paint: (page) => {
      if (companion) companion.hidden = page !== "home";
      el("section-ask").hidden = page !== "home";
      for (const id of toolRoots)
        el(id).hidden =
          id === "section-capture"
            ? page !== "tool-capture"
            : id === "kw-einstellungen"
              ? page !== "settings"
              : page !== "help";
      if (typeof signedIn !== "undefined" && signedIn && !currentAskOutcome) {
        el("ask-ruhe-satz").textContent = window.kwWordUi?.t("empty") || "Wie kann ich helfen?";
      }
      const preview = el("ask-auswahlvorschau");
      const showPreview =
        page === "home" &&
        captureAuswahlImFragefeld() &&
        !askLaeuft &&
        !currentAskOutcome &&
        !el("ask-input").value &&
        !el("mini-feed").childElementCount;
      const first = showPreview ? captureMarkierung[0] : "";
      const excerpt =
        first.length > 240 || (showPreview && captureMarkierung.length > 1)
          ? `${first.slice(0, 240).replace(/[\uD800-\uDBFF]$/, "")}…`
          : first;
      const quote = preview.querySelector("blockquote");
      if (quote.textContent !== excerpt) quote.textContent = excerpt;
      preview.hidden = !showPreview;
      el("ask-ruhe-satz").hidden = Boolean(showPreview);
      rueckruf?.paint(page === "home");
      quellschritte?.paint();
      aktualisiererZeichnen?.();
      auswahlPlanen?.();
      bindHistoryView(page);
    },
    onAccountChange: () => {
      historyBinding = null;
      chosenPage = null;
      askMinimalAbbrechen();
    },
    setLanguage: (value) => wordSpracheWaehlen(value),
    reset: () => {
      if (!askLaeuft) resetAskResult();
    },
    clear: () => {
      askMinimalAbbrechen();
      askNeueFrage();
    },
    onPageHide: [
      () => {
        if (typeof askMinimalAbbrechen === "function") askMinimalAbbrechen();
      },
    ],
  });
  const ui = window.kwWordUi;
  if (el("kw-quellschritte")) {
    quellschritte = window.KlarwerkQuellschritte?.attach(el("kw-quellschritte"), ui);
  }
  // Word on macOS generally reports a selection change, but sometimes keeps the task pane
  // visible without sending an event. Read only the selection, on this device, while permitted.
  let timer = null;
  let bindung = null;
  let laufendeProbe = null;
  let verlassen = false;
  function lesbaresWord() {
    return (
      ui.account &&
      signedIn &&
      askMitlesen &&
      !el("section-ask").hidden &&
      String(window.Office?.context?.host).toLowerCase() === "word" &&
      officeUsable()
    );
  }
  function erlaubtesDokument() {
    return (
      !verlassen && !document.hidden && window.innerWidth && window.innerHeight && lesbaresWord()
    );
  }
  function passt(stand) {
    return (
      stand &&
      bindung === stand &&
      erlaubtesDokument() === stand.dokument &&
      ui.generation === stand.generation &&
      stand.dokument.url === stand.url
    );
  }
  auswahlPlanen = (sofort = false) => {
    const dokument = erlaubtesDokument();
    if (!dokument) {
      clearTimeout(timer);
      timer = null;
      bindung = null;
      return;
    }
    const neueBindung = !passt(bindung);
    if (neueBindung) {
      bindung = { dokument, generation: ui.generation, url: dokument.url, wartezeit: 1500 };
    }
    if (
      (laufendeProbe?.dokument === dokument && captureLesungAusstehend) ||
      (timer !== null && !sofort && !neueBindung)
    )
      return;
    if (timer !== null) clearTimeout(timer);
    const stand = bindung;
    timer = setTimeout(
      () => {
        timer = null;
        if (!passt(stand)) return auswahlPlanen();
        laufendeProbe = stand;
        captureMarkierungLesen(
          (erfolgreich) => {
            if (laufendeProbe !== stand) return;
            laufendeProbe = null;
            stand.wartezeit = erfolgreich ? 1500 : Math.min(stand.wartezeit * 2, 30000);
            auswahlPlanen();
          },
          () => passt(stand),
        );
      },
      sofort || neueBindung ? 0 : stand.wartezeit,
    );
  };
  const aufwecken = () => auswahlPlanen(true);
  window.addEventListener("focus", aufwecken);
  document.addEventListener("visibilitychange", aufwecken);
  window.addEventListener("resize", () => auswahlPlanen());
  window.addEventListener("pagehide", () => {
    verlassen = true;
    auswahlPlanen();
  });
  window.addEventListener("pageshow", () => {
    verlassen = false;
    aufwecken();
  });
  rueckruf = window.KlaraWordRueckruf?.create(el("word-rueckruf"), {
    context: () => {
      if (!ui.account || !captureAuswahlImFragefeld()) return null;
      const doc = Office.context.document;
      return {
        account: ui.account,
        document: doc,
        documentUrl: doc.url,
        text: captureMarkierung.join("\n"),
        locale: ui.locale,
        learned: ui.wordRueckrufGemerkt,
      };
    },
    selection: (doc) =>
      new Promise((resolve) => {
        const timer = setTimeout(() => resolve(null), 4000);
        try {
          doc.getSelectedDataAsync(Office.CoercionType.Text, (result) => {
            clearTimeout(timer);
            resolve(
              result?.status === Office.AsyncResultStatus.Succeeded
                ? captureAbsaetze(result.value).join("\n")
                : null,
            );
          });
        } catch {
          clearTimeout(timer);
          resolve(null);
        }
      }),
    reread: () => captureMarkierungLesen(),
    request: ui.request,
    refreshProfile: ui.refreshProfile,
  });
  el("ask-input").addEventListener("input", ui.paint);
  const draft = el("ask-capture-selection");
  draft.addEventListener("click", () => {
    if (!captureDirektMoeglich()) return;
    const owner = ui.generation;
    captureMarkierungLesen(() => {
      if (owner === ui.generation && !el("ask-feld").hidden && captureDirektMoeglich()) {
        ui.show("tool-capture");
      }
    });
  });
  const kontext = el("mini-context");
  const kontextzeile = document.createElement("div");
  kontextzeile.className = "word-kontextzeile";
  kontext.before(kontextzeile);
  const neuLesen = document.createElement("button");
  neuLesen.type = "button";
  neuLesen.id = "word-auswahl-aktualisieren";
  neuLesen.setAttribute("aria-controls", "ask-auswahlvorschau word-rueckruf");
  const symbol = document.createElement("span");
  symbol.setAttribute("aria-hidden", "true");
  symbol.textContent = "↻";
  const label = document.createElement("span");
  neuLesen.append(symbol, label);
  const rueckmeldung = document.createElement("span");
  rueckmeldung.className = "word-auswahl-status";
  rueckmeldung.setAttribute("role", "status");
  kontextzeile.append(kontext, neuLesen, rueckmeldung);
  if (companion) kontextzeile.after(companion);
  aktualisiererZeichnen = () => {
    neuLesen.hidden = !lesbaresWord();
    const titel = ui.t("refreshSelection");
    if (label.textContent !== titel) {
      label.textContent = titel;
      neuLesen.title = titel;
    }
  };

  let kontaktLauf = 0;
  let meldetimer = null;
  let letzterKontakt = Number.NEGATIVE_INFINITY;
  function auswahlBeiKontakt(klick, event) {
    if (verlassen && event.isTrusted) verlassen = false;
    const dokument = lesbaresWord();
    if (!dokument || verlassen) return;
    const jetzt = performance.now();
    // A single movement into the pane can deliver enter, focus and press together.
    if (!klick && jetzt - letzterKontakt < 500) return;
    letzterKontakt = jetzt;
    const lauf = ++kontaktLauf;
    const generation = ui.generation;
    const url = dokument.url;
    const gueltig = () =>
      !verlassen &&
      generation === ui.generation &&
      lauf === kontaktLauf &&
      lesbaresWord() === dokument &&
      dokument.url === url;
    if (klick) {
      clearTimeout(meldetimer);
      symbol.textContent = "↻";
      rueckmeldung.textContent = "";
    }
    // Call the host in this gesture. An embedded Mac web view can suspend background timers
    // while the actual selection is fully available to a foreground read.
    captureMarkierungLesen(
      (erfolg) => {
        if (!klick || !gueltig()) return;
        const meldung = ui.t(erfolg ? "selectionRefreshed" : "selectionRefreshFailed");
        symbol.textContent = erfolg ? "✓" : "!";
        neuLesen.title = meldung;
        rueckmeldung.textContent = meldung;
        meldetimer = setTimeout(() => {
          symbol.textContent = "↻";
          neuLesen.title = ui.t("refreshSelection");
        }, 2000);
      },
      gueltig,
      true,
    );
  }
  neuLesen.addEventListener("click", (event) => auswahlBeiKontakt(true, event));
  const kontakt = (event) => {
    if (!neuLesen.contains(event.target)) auswahlBeiKontakt(false, event);
  };
  document.documentElement.addEventListener("pointerenter", kontakt);
  document.addEventListener("pointerdown", kontakt, true);
  document.addEventListener("focusin", kontakt);

  const compareStop = el("wv-abbrechen");
  if (compareStop) {
    const refresh = () =>
      ui.activity(
        "word-compare",
        el("wv-stand")?.textContent || ui.t("compare"),
        compareStop.classList.contains("hidden") ? null : () => compareStop.click(),
      );
    new MutationObserver(refresh).observe(compareStop, {
      attributes: true,
      attributeFilter: ["class", "hidden"],
    });
    refresh();
  }
  ui.paint();
  // Dieselbe Sitzungsprüfung liefert Konto, Rechte und den S4-Zustand; kein zweites Login.
  checkSession();
})();

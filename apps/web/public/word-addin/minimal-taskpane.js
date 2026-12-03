/* Die vorhandenen Word-Handler werden an die gemeinsame UI-MIN-Navigation angeschlossen. */
(() => {
  if (!window.KlarwerkWordMinimal) return;
  const el = (id) => document.getElementById(id);
  const companion = el("mini-begleiter");
  let rueckruf = null;
  const toolRoots = ["section-capture", "kw-einstellungen", "kw-hilfe"];
  let auswahlPlanen = null;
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
    request: (path, method, body) =>
      fetch(path, {
        method,
        credentials: "include",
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
    navigate: (page) => {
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
      auswahlPlanen?.();
    },
    onAccountChange: () => askMinimalAbbrechen(),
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
  // Word on macOS generally reports a selection change, but sometimes keeps the task pane
  // visible without sending an event. Read only the selection, on this device, while permitted.
  let timer = null;
  let bindung = null;
  let laufendeProbe = null;
  let verlassen = false;
  function erlaubtesDokument() {
    if (
      verlassen ||
      !ui.account ||
      !signedIn ||
      !askMitlesen ||
      document.hidden ||
      !window.innerWidth ||
      !window.innerHeight ||
      el("section-ask").hidden ||
      String(window.Office?.context?.host).toLowerCase() !== "word"
    )
      return null;
    return officeUsable() || null;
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
  if (companion) el("mini-context").after(companion);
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

// Persistent, document-local anchors for checklist steps linked to an approved source.
(() => {
  const endpoint = "/api/office/word-quellenbindungen";
  const setting = "klarwerkQuellschritteDokument";
  const tagPrefix = "kw-step:";
  const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
  const text = {
    de: {
      bind: "Schritt mit Quelle verknüpfen",
      share: "Checklistenname für die Quellenprüfung",
      confirm: "Verknüpfen",
      bound: "Schritt mit der freigegebenen Quelle verknüpft.",
      title: "Quelle aktualisiert",
      before: "Dein Schritt",
      after: "Freigegebene Änderung",
      added: "Neuer Prüfschritt",
      locate: "Stelle in Word zeigen",
      apply: "Änderung übernehmen",
      version: "Fassung",
      source: "Originalstelle öffnen",
      done: "Schritt aktualisiert.",
      retry: "Erneut prüfen",
      changed: "Die Stelle wurde bearbeitet oder verschoben. Bitte prüfe sie erneut.",
      error: "Der Stand konnte nicht bestätigt werden. Bitte erneut prüfen.",
      doc: "Word-Checkliste",
      save: "Die Übernahme speichert das Word-Dokument.",
    },
    en: {
      bind: "Link step to source",
      share: "Checklist name shown to source reviewers",
      confirm: "Link step",
      bound: "Step linked to the approved source.",
      title: "Source updated",
      before: "Your step",
      after: "Approved change",
      added: "Additional check",
      locate: "Show in Word",
      apply: "Apply change",
      version: "Version",
      source: "Open original passage",
      done: "Step updated.",
      retry: "Check again",
      changed: "This passage has been edited or moved. Please check it again.",
      error: "The current version could not be confirmed. Please check again.",
      doc: "Word checklist",
      save: "Applying the change saves the Word document.",
    },
    nl: {
      bind: "Stap aan bron koppelen",
      share: "Naam van de checklist voor de bronbeoordelaars",
      confirm: "Koppelen",
      bound: "Stap gekoppeld aan de goedgekeurde bron.",
      title: "Bron bijgewerkt",
      before: "Jouw stap",
      after: "Goedgekeurde wijziging",
      added: "Extra controle",
      locate: "Toon in Word",
      apply: "Wijziging overnemen",
      version: "Versie",
      source: "Oorspronkelijke passage openen",
      done: "Stap bijgewerkt.",
      retry: "Opnieuw controleren",
      changed: "Deze passage is bewerkt of verplaatst. Controleer de passage opnieuw.",
      error: "De huidige versie kon niet worden bevestigd. Probeer het opnieuw.",
      doc: "Word-checklist",
      save: "Bij het overnemen wordt het Word-document opgeslagen.",
    },
  };
  const labels = () => text[window.kwWordUi?.locale] || text.de;
  const stale = () => new Error("step-changed");
  const consent = () =>
    window.kwWordUi?.account && typeof askMitlesen !== "undefined" && askMitlesen;
  const doc = () => window.Office?.context?.document;
  const id = () => {
    try {
      const value = doc()?.settings?.get(setting);
      return typeof value === "string" && uuid.test(value) ? value : null;
    } catch {
      // Office may publish its context before document settings become accessible.
      return null;
    }
  };
  async function ensureId() {
    if (id()) return id();
    const settings = doc()?.settings;
    if (!settings?.saveAsync) throw stale();
    const value = window.crypto.randomUUID();
    settings.set(setting, value);
    try {
      await new Promise((ok, fail) =>
        settings.saveAsync((result) =>
          result.status === Office.AsyncResultStatus.Succeeded ? ok() : fail(stale()),
        ),
      );
    } catch (error) {
      if (settings.get(setting) === value) settings.remove(setting);
      throw error;
    }
    if (id() !== value) throw stale();
    return value;
  }
  function title() {
    const name = doc()?.url?.split(/[?#]/)[0].split(/[\\/]/).pop();
    try {
      return (decodeURIComponent(name || "") || labels().doc).slice(0, 120);
    } catch {
      return labels().doc;
    }
  }
  let busy = false;
  function canWrite() {
    return (
      consent() &&
      window.Word?.run &&
      String(doc()?.mode).toLowerCase() !== "readonly" &&
      Office.context.requirements?.isSetSupported("WordApi", "1.3")
    );
  }
  function eligible(outcome, sources) {
    const v = outcome?.direktvergleich;
    if (
      v?.art !== "bestaetigt" ||
      outcome.abgeschnitten ||
      outcome.konflikte?.length ||
      outcome.lage === "belegt_mit_konflikt" ||
      v.quellfassungen?.length !== 1 ||
      v.belege?.length !== 1 ||
      !v.dokument ||
      /[\r\n]/.test(v.dokument)
    )
      return null;
    const source = v.quellfassungen[0];
    const quote = v.belege[0];
    if (
      !quote.woertlich ||
      quote.quellen?.length !== 1 ||
      quote.quellen[0] !== source.id ||
      !quote.text ||
      !sources.some(
        (q) =>
          q.geladen &&
          q.id === source.id &&
          q.version === source.fassung &&
          q.status === "validiert",
      )
    )
      return null;
    return {
      koId: source.id,
      sourceVersion: source.fassung,
      quote: quote.text,
      stepText: v.dokument,
    };
  }
  async function mark(anchor, valid) {
    return Word.run(anchor.bereich, async (context) => {
      const range = anchor.bereich;
      const parent = range.parentContentControlOrNullObject;
      const children = range.contentControls;
      range.load("text");
      parent.load("tag,text");
      children.load("items/tag,items/text");
      await context.sync();
      if (
        !valid() ||
        range.text !== anchor.original ||
        range.text.trim() !== anchor.text ||
        /[\r\n]/.test(range.text.trim())
      )
        throw stale();
      const controls = [...children.items];
      if (!parent.isNullObject && !controls.some((item) => item.tag === parent.tag))
        controls.push(parent);
      if (controls.length) {
        const existing = controls[0];
        const stepId = existing.tag?.slice(tagPrefix.length);
        if (
          controls.length !== 1 ||
          !existing.tag?.startsWith(tagPrefix) ||
          !uuid.test(stepId) ||
          existing.text.trim() !== anchor.text
        )
          throw stale();
        return stepId;
      }
      const stepId = window.crypto.randomUUID();
      const control = range.insertContentControl();
      control.tag = tagPrefix + stepId;
      control.title = labels().doc;
      control.appearance = "Hidden";
      await context.sync();
      return stepId;
    });
  }
  function offer(actions, message, outcome, sources, anchor, current) {
    const payload = eligible(outcome, sources);
    if (!payload || !anchor || !canWrite()) return;
    const wording = text[outcome.direktvergleich.sprache] || labels();
    const form = document.createElement("details");
    form.className = "kw-quellbindung";
    const summary = document.createElement("summary");
    summary.textContent = wording.bind;
    const label = document.createElement("label");
    label.textContent = wording.share;
    const input = document.createElement("input");
    input.type = "text";
    input.maxLength = 100;
    input.value = title()
      .replace(/\.doc[xm]$/i, "")
      .slice(0, 100);
    label.appendChild(input);
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = wording.confirm;
    button.addEventListener("click", async () => {
      if (busy || !current() || !canWrite()) return;
      const ui = window.kwWordUi;
      const generation = ui.generation;
      const valid = () => canWrite() && generation === ui.generation && current();
      busy = button.disabled = true;
      try {
        const documentId = await ensureId();
        if (!valid()) throw stale();
        const stepId = await mark(anchor, valid);
        if (!valid() || documentId !== id()) throw stale();
        await ui.request(endpoint, "POST", {
          ...payload,
          documentId,
          stepId,
          documentTitle: title(),
          ...(input.value.trim() ? { reviewTitle: input.value.trim() } : {}),
        });
        if (valid()) {
          form.open = false;
          message.textContent = wording.bound;
        }
      } catch (error) {
        if (generation === ui.generation)
          message.textContent = error.message === "step-changed" ? wording.changed : wording.error;
      } finally {
        busy = button.disabled = false;
      }
    });
    form.append(summary, label, button);
    actions.appendChild(form);
  }
  const same = (a, b) =>
    a &&
    [
      "stepId",
      "koId",
      "fromVersion",
      "toVersion",
      "oldStep",
      "newStep",
      "oldQuote",
      "newQuote",
    ].every((k) => a[k] === b[k]);
  async function inWord(change, apply, valid) {
    await Word.run(async (context) => {
      const collection = context.document.contentControls.getByTag(tagPrefix + change.stepId);
      collection.load("items/text");
      await context.sync();
      if (!valid() || collection.items.length !== 1) throw stale();
      const step = collection.items[0];
      const range = step.getRange("Content");
      range.load("text");
      await context.sync();
      if (!valid()) throw stale();
      const value = range.text;
      if (!apply) {
        range.select();
        await context.sync();
        return;
      }
      if (value.trim() !== change.oldStep && value.trim() !== change.newStep) throw stale();
      if (value.trim() !== change.newStep) {
        const start = value.indexOf(change.oldStep);
        range.insertText(
          value.slice(0, start) + change.newStep + value.slice(start + change.oldStep.length),
          "Replace",
        );
      }
      // A server receipt must not get ahead of the version the user will reopen.
      context.document.save();
      await context.sync();
    });
  }
  function attach(panel, ui) {
    let serial = 0;
    let who = null;
    let changes = [];
    let failed = false;
    let handling = false;
    let active = true;
    const path = (key) => `${endpoint}/${encodeURIComponent(key)}`;
    const current = (generation, key) =>
      active && consent() && ui.generation === generation && key === id();
    const make = (tag, value) => {
      const el = document.createElement(tag);
      el.textContent = value;
      return el;
    };
    function action(label, fn) {
      const button = make("button", label);
      button.type = "button";
      button.addEventListener("click", fn);
      return button;
    }
    function render() {
      const l = labels();
      panel.replaceChildren();
      panel.hidden = !consent() || (!failed && !changes.length);
      if (panel.hidden) return;
      if (failed) {
        panel.append(make("p", l.error), action(l.retry, refresh));
        return;
      }
      panel.append(make("h3", l.title));
      for (const change of changes) {
        const card = document.createElement("article");
        card.append(
          make("strong", change.sourceTitle),
          make("small", `${l.version} ${change.fromVersion} → ${change.toVersion}`),
        );
        const values = document.createElement("dl");
        const addition = change.newStep === `${change.oldStep} ${change.newQuote}`;
        const replacement = make("dd", "");
        const newText = make("ins", addition ? change.newQuote : change.newStep);
        replacement.append(newText);
        values.append(
          make("dt", l.before),
          make("dd", change.oldStep),
          make("dt", addition ? l.added : l.after),
          replacement,
        );
        const link = make("a", l.source);
        link.href = `/wissen/${encodeURIComponent(change.koId)}?fassung=${change.toVersion}&ansicht=gespeichert#${new URLSearchParams({ zitat: change.newQuote })}`;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        const message = make("p", "");
        message.setAttribute("role", "status");
        const use = async (apply) => {
          if (busy || handling || !consent() || (apply && !canWrite())) return;
          const generation = ui.generation;
          const key = id();
          const valid = () => current(generation, key);
          busy = handling = true;
          for (const b of panel.querySelectorAll("button")) b.disabled = true;
          try {
            const result = await ui.request(path(key));
            if (!valid() || !result.changes.some((x) => same(x, change))) throw stale();
            await inWord(change, apply, valid);
            if (apply && valid()) {
              await ui.request(
                `${path(key)}/${encodeURIComponent(change.stepId)}/uebernehmen`,
                "POST",
                {
                  fromVersion: change.fromVersion,
                  toVersion: change.toVersion,
                  oldStep: change.oldStep,
                  newStep: change.newStep,
                },
              );
              if (valid()) ui.notify(l.done);
            }
          } catch (error) {
            if ([401, 403, 404].includes(error.status) || !valid()) {
              changes = [];
              failed = false;
              render();
            } else {
              message.textContent = error.message === "step-changed" ? l.changed : l.error;
            }
            return;
          } finally {
            busy = handling = false;
            for (const b of panel.querySelectorAll("button")) b.disabled = false;
            if (!valid()) void refresh();
          }
          if (apply && valid()) await refresh();
        };
        card.append(
          values,
          link,
          action(l.locate, () => use(false)),
        );
        if (canWrite()) {
          const apply = action(l.apply, () => use(true));
          apply.className = "kw-quellschritt-uebernehmen";
          card.append(apply, make("small", l.save));
        }
        card.append(message);
        panel.append(card);
      }
    }
    async function refresh() {
      if (handling) return;
      const run = ++serial;
      const key = id();
      const generation = ui.generation;
      changes = [];
      failed = false;
      render();
      if (!key || !current(generation, key) || document.hidden) return;
      try {
        const result = await ui.request(path(key));
        if (run !== serial || !current(generation, key)) return;
        changes = result.changes;
      } catch {
        if (run !== serial || !current(generation, key)) return;
        failed = true;
      }
      render();
    }
    function paint() {
      const state = `${ui.generation}/${Boolean(consent())}/${id() || ""}/${ui.locale}`;
      if (who === state) return;
      who = state;
      void refresh();
    }
    window.addEventListener("focus", refresh);
    window.addEventListener("kw-office-kontowechsel", () => {
      serial++;
      changes = [];
      failed = false;
      render();
      void refresh();
    });
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("pageshow", () => {
      active = true;
      void refresh();
    });
    window.addEventListener("pagehide", () => {
      active = false;
      serial++;
      changes = [];
      failed = false;
      render();
    });
    paint();
    return { paint };
  }
  window.KlarwerkQuellschritte = { offer, attach };
})();

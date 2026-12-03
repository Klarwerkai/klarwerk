/* A marked callback becomes a personal task only after an explicit click. */
(() => {
  const copy = {
    de: {
      prepare: "Als Rückruf übernehmen",
      create: "Rückruf anlegen",
      remember: "Fürs nächste Mal merken",
      learned: "Fürs nächste Mal gemerkt",
      created: "Aufgabe angelegt",
      edit: "Ändern",
      who: "Wen möchtest du zurückrufen?",
      when: (name) => (name ? `Wann möchtest du ${name} zurückrufen?` : "An welchem Tag?"),
      title: (name) => `${name} zurückrufen`,
      contact: "Kontakt",
      due: "Fällig am",
      error: "Speichern fehlgeschlagen. Bitte erneut versuchen.",
      retry: "Erneut versuchen",
      selection: "Bitte markiere den Rückrufsatz erneut.",
      working: "Wird gespeichert …",
    },
    en: {
      prepare: "Use as a callback",
      create: "Create callback",
      remember: "Remember for next time",
      learned: "Remembered for next time",
      created: "Task created",
      edit: "Edit",
      who: "Who would you like to call back?",
      when: (name) => (name ? `When would you like to call ${name} back?` : "Which day?"),
      title: (name) => `Call ${name} back`,
      contact: "Contact",
      due: "Due date",
      error: "Couldn't save. Please try again.",
      retry: "Try again",
      selection: "Please select the callback sentence again.",
      working: "Saving …",
    },
    nl: {
      prepare: "Als terugbeltaak gebruiken",
      create: "Terugbeltaak maken",
      remember: "Onthouden voor de volgende keer",
      learned: "Onthouden voor de volgende keer",
      created: "Taak aangemaakt",
      edit: "Wijzigen",
      who: "Wie wil je terugbellen?",
      when: (name) => (name ? `Wanneer wil je ${name} terugbellen?` : "Op welke dag?"),
      title: (name) => `${name} terugbellen`,
      contact: "Contact",
      due: "Vervaldatum",
      error: "Opslaan is mislukt. Probeer het opnieuw.",
      retry: "Opnieuw proberen",
      selection: "Selecteer de zin over terugbellen opnieuw.",
      working: "Bezig met opslaan …",
    },
  };
  function same(a, b) {
    return (
      a &&
      b &&
      a.account === b.account &&
      a.document === b.document &&
      a.documentUrl === b.documentUrl &&
      a.text === b.text &&
      a.locale === b.locale
    );
  }

  function create(panel, host) {
    let current = null;
    let visible = false;
    const node = (tag, text, cls) => {
      const element = document.createElement(tag);
      if (text) element.textContent = text;
      if (cls) element.className = cls;
      return element;
    };

    function draw(s) {
      if (current !== s) return;
      const t = copy[s.ctx.locale];
      const action = (id, label, handler, cls) => {
        const button = node("button", label, cls);
        button.type = "button";
        button.id = id;
        button.disabled = s.busy;
        button.addEventListener("click", handler);
        return button;
      };
      const box = document.createDocumentFragment();
      const status = (message) => {
        const p = node("p", message, "mini-meta");
        p.setAttribute("role", "status");
        box.append(p);
      };
      const dueDate = (tag) =>
        node(
          "span",
          new Date(`${tag}T12:00:00`).toLocaleDateString(s.ctx.locale, {
            weekday: "long",
            day: "numeric",
            month: "long",
            year: "numeric",
          }),
          "mini-meta",
        );
      panel.setAttribute("aria-label", t.create);
      if (s.task) {
        status(t.created);
        const link = node("a", s.task.titel);
        link.href = `/aufgaben?persoenlich=${encodeURIComponent(s.task.id)}`;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        box.append(link, dueDate(s.task.faelligAm || s.tag));
        if (!s.learned) box.append(action("word-rueckruf-merken", t.remember, () => save(s, true)));
        else if (s.justLearned) status(t.learned);
      } else if (!s.open && !s.learned) {
        box.append(
          action("word-rueckruf-vorbereiten", t.prepare, () => {
            s.open = true;
            draw(s);
            panel.querySelector("input, button")?.focus();
          }),
        );
      } else {
        const edit = s.edit;
        const field = (key, label, type, value) => {
          const labelNode = node("label", label);
          const input = node("input");
          labelNode.htmlFor = input.id = `word-rueckruf-${key}`;
          input.type = type;
          input.value = value;
          input.required = true;
          input.disabled = s.busy || Boolean(s.sent);
          if (type === "text") input.maxLength = 120;
          input.addEventListener("input", () => {
            s[key] = input.value;
            confirm.disabled = !s.person.trim() || !s.tag || !input.validity.valid;
          });
          box.append(labelNode, input);
        };
        if (s.person && !edit && !s.askPerson) box.append(node("strong", t.title(s.person)));
        else field("person", s.askPerson ? t.who : t.contact, "text", s.person);
        if (edit || s.askDay) field("tag", s.askDay ? t.when(s.person) : t.due, "date", s.tag);
        else box.append(dueDate(s.tag));
        const buttons = node("div", "", "word-rueckruf-actions");
        const confirm = action(
          "word-rueckruf-anlegen",
          s.busy ? t.working : s.sent ? t.retry : t.create,
          () => save(s, false),
          "primary",
        );
        confirm.disabled ||= !s.person.trim() || !s.tag;
        buttons.append(confirm);
        if (!edit && !s.sent && !(s.askDay && s.askPerson)) {
          buttons.append(
            action(
              "word-rueckruf-aendern",
              t.edit,
              () => {
                s.edit = true;
                draw(s);
                panel.querySelector("input")?.focus();
              },
              "ghost",
            ),
          );
        }
        box.append(buttons);
      }
      if (s.error) status(t[s.error]);
      panel.replaceChildren(box);
    }

    async function save(s, remember) {
      if (current !== s || s.busy || !visible || !same(s.ctx, host.context())) return;
      if (remember ? !s.task || s.learned : Boolean(s.task) || !s.person.trim() || !s.tag) return;
      s.busy = true;
      s.error = null;
      draw(s);
      try {
        const selected = await host.selection(s.ctx.document);
        if (current !== s || !visible || !same(s.ctx, host.context())) return;
        if (selected !== s.ctx.text) {
          s.error = "selection";
          host.reread();
          return;
        }
        if (remember) {
          const result = await host.request("/api/me/assistenz", "PUT", {
            kontoId: s.ctx.account,
            wordRueckrufBeispiel: s.task.id,
          });
          if (current !== s) return;
          if (!result?.profil?.wordRueckrufGemerkt) throw new Error("Missing callback preference");
          s.learned = s.justLearned = true;
          await host.refreshProfile();
        } else {
          // Keep this key and payload across an ambiguous network outcome.
          s.sent ??= {
            weg: "word_rueckruf",
            kontoId: s.ctx.account,
            vorgang: crypto.randomUUID(),
            sprache: s.ctx.locale,
            kontakt: s.person.trim(),
            faelligAm: s.tag,
          };
          const result = await host.request("/api/me/klara/aufgaben", "POST", s.sent);
          if (current !== s) return;
          if (!result?.aufgabe?.id || !result.aufgabe.titel)
            throw new Error("Missing callback task");
          s.task = result.aufgabe;
        }
      } catch (error) {
        if (current !== s) return;
        if (error.status === 400) s.sent = null;
        s.error = "error";
      } finally {
        s.busy = false;
        draw(s);
      }
    }

    function paint(onHome) {
      visible = onHome;
      const ctx = host.context();
      if (!same(current?.ctx, ctx)) {
        const match = ctx && window.KlaraRueckrufErkennung?.erkennen(ctx.text, ctx.locale);
        current = match && {
          ctx,
          learned: ctx.learned,
          person: match.person || "",
          tag: match.tag || "",
          askPerson: !match.person,
          askDay: !match.tag,
        };
        if (current) draw(current);
        else if (panel.childElementCount) panel.replaceChildren();
      } else if (ctx.learned && !current.learned) {
        current.learned = true;
        draw(current);
      }
      panel.hidden = !visible || !current;
    }
    return { paint };
  }
  window.KlaraWordRueckruf = { create };
})();

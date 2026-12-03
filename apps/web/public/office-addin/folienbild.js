/* Only the selected picture is read. The image and OCR coordinates stay in the Office webview. */
(() => {
  const panel = window.klaraOfficeFenster;
  const button = document.getElementById("folienbild-pruefen");
  const card = document.getElementById("folienbild-ergebnis");
  if (!panel || !button || !card) return;
  const text = {
    de: {
      action: "Bild prüfen",
      reading: "Bild wird gelesen …",
      comparing: "Aussage wird geprüft …",
      choose: "Welche Aussage möchtest du prüfen?",
      yes: "Durch die Quelle bestätigt",
      no: "Widerspricht der Quelle",
      open: "Mit den freigegebenen Quellen nicht belegbar",
      unreadable: "Diese Stelle lässt sich nicht sicher lesen.",
      noImage: "Dieses Bild kann PowerPoint hier nicht unverändert bereitstellen.",
      offline: "Die Prüfung ist gerade nicht verfügbar.",
      selected: "Ausgewähltes Folienbild",
      passage: "Geprüfte Stelle",
      source: "Quelle",
      author: "Autor",
      reviewer: "Freigegeben von",
      version: "Fassung",
      question: "Stimmt die Aussage im Bild mit dem freigegebenen Firmenwissen überein?",
      read: "Bildtext",
      other: "Andere Stelle prüfen",
    },
    en: {
      action: "Check image",
      reading: "Reading image …",
      comparing: "Checking statement …",
      choose: "Which statement would you like to check?",
      yes: "Supported by the source",
      no: "Contradicts the source",
      open: "Not established by the approved sources",
      unreadable: "This passage cannot be read reliably.",
      noImage: "PowerPoint cannot provide a faithful copy of this picture here.",
      offline: "The check is currently unavailable.",
      selected: "Selected slide picture",
      passage: "Checked passage",
      source: "Source",
      author: "Author",
      reviewer: "Approved by",
      version: "Version",
      question:
        "Is the statement in the image correct according to the approved company knowledge?",
      read: "Image text",
      other: "Check another passage",
    },
    nl: {
      action: "Afbeelding controleren",
      reading: "Afbeelding wordt gelezen …",
      comparing: "Uitspraak wordt gecontroleerd …",
      choose: "Welke uitspraak wil je controleren?",
      yes: "Bevestigd door de bron",
      no: "In strijd met de bron",
      open: "Niet onderbouwd door de goedgekeurde bronnen",
      unreadable: "Deze passage is niet betrouwbaar leesbaar.",
      noImage: "PowerPoint kan hier geen getrouwe kopie van deze afbeelding leveren.",
      offline: "De controle is momenteel niet beschikbaar.",
      selected: "Geselecteerde afbeelding op de dia",
      passage: "Gecontroleerde passage",
      source: "Bron",
      author: "Auteur",
      reviewer: "Goedgekeurd door",
      version: "Versie",
      question: "Klopt de uitspraak op de afbeelding volgens de goedgekeurde bedrijfskennis?",
      read: "Afbeeldingstekst",
      other: "Andere passage controleren",
    },
  };
  const locale = () => window.kwOfficeUi?.locale || document.documentElement.lang || "de";
  const t = () => text[locale()] || text.de;
  const node = (tag, content, cls) => {
    const n = document.createElement(tag);
    if (content) n.textContent = content;
    if (cls) n.className = cls;
    return n;
  };
  let active = null;
  const chosen = (duringSelectionRead = false) => {
    const z = panel.zustand;
    if (
      z.host !== "powerpoint" ||
      !z.angemeldet ||
      !z.sitzung ||
      (!z.kontextGueltig && !duringSelectionRead) ||
      z.lage?.folien?.length !== 1 ||
      z.lage.formen?.length !== 1
    )
      return null;
    const shape = z.lage.formen[0];
    if (String(shape.typ).toLowerCase() !== "image") return null;
    return {
      slide: String(z.lage.folien[0].id),
      shape: String(shape.id),
      name: shape.name,
      session: z.sitzung,
      doc: z.sitzungsDokument,
    };
  };
  const current = (job) => {
    const pick = chosen(true);
    return (
      active === job &&
      pick &&
      job.locale === locale() &&
      pick.slide === job.slide &&
      pick.shape === job.shape &&
      pick.name === job.name &&
      pick.session === job.session &&
      pick.doc === job.doc &&
      (window.Office?.context?.document?.url || "") === job.doc
    );
  };
  function reset() {
    active?.controller.abort();
    active = null;
    card.removeAttribute("data-urteil");
    card.replaceChildren();
    card.hidden = true;
    button.disabled = false;
  }
  function paint() {
    if (active && !current(active)) reset();
    // Office can notify twice for the same selection. Hide while it is being
    // reread; retain the result only if the confirmed slide and shape still match.
    if (active) card.hidden = !panel.zustand.kontextGueltig || !card.childElementCount;
    button.textContent = t().action;
    button.hidden = !chosen();
    button.disabled = !!active?.busy || panel.zustand.beschaeftigt;
  }
  async function selectedShape(job, exportImage) {
    return PowerPoint.run(async (ctx) => {
      const shapes = ctx.presentation.getSelectedShapes();
      const slides = ctx.presentation.getSelectedSlides();
      shapes.load("items/id,items/name,items/type");
      slides.load("items/id");
      await ctx.sync();
      const shape = shapes.items[0];
      if (
        !current(job) ||
        slides.items.length !== 1 ||
        String(slides.items[0].id) !== job.slide ||
        shapes.items.length !== 1 ||
        String(shape.id) !== job.shape ||
        shape.name !== job.name ||
        String(shape.type).toLowerCase() !== "image"
      )
        throw Error("changed selection");
      if (
        exportImage &&
        Office.context.requirements?.isSetSupported("PowerPointApi", "1.10") &&
        typeof shape.getImageAsBase64 === "function"
      ) {
        const image = shape.getImageAsBase64({ width: 1600 });
        await ctx.sync();
        if (
          typeof image.value !== "string" ||
          image.value.length > 10 * 1024 * 1024 ||
          !image.value.startsWith("iVBORw0KGgo")
        )
          throw Error("invalid image");
        return `data:image/png;base64,${image.value}`;
      }
      return null;
    });
  }
  async function readPicture(job, module) {
    let url = await selectedShape(job, true);
    if (!url && current(job)) {
      const parts = await window.KlaraFolienHerkunft.dateiLesen();
      if (!current(job)) throw Error("changed selection");
      const blob = await module.bildAusDatei(parts, job.slide, job.shape, job.name);
      url = await new Promise((ok, fail) => {
        const reader = new FileReader();
        reader.onload = () => ok(reader.result);
        reader.onerror = fail;
        reader.readAsDataURL(blob);
      });
    }
    const image = new Image();
    await new Promise((ok, fail) => {
      image.onload = ok;
      image.onerror = fail;
      image.src = url;
    });
    if (!current(job)) throw Error("changed selection");
    job.url = url;
    job.width = image.naturalWidth;
    job.height = image.naturalHeight;
  }
  function message(job, key) {
    if (!current(job)) return;
    card.removeAttribute("data-urteil");
    card.hidden = !panel.zustand.kontextGueltig;
    card.replaceChildren(node("p", t()[key], "bild-status"));
  }
  function preview(job, passage) {
    const frame = node("div", "", "bild-vorschau");
    const picture = node("img");
    picture.src = job.url;
    picture.alt = t().selected;
    frame.append(picture);
    for (const box of passage?.zeilen || []) {
      const line = node("span", "", "bild-marke");
      line.setAttribute("aria-hidden", "true");
      Object.assign(line.style, {
        left: `${(100 * box.x0) / job.width}%`,
        top: `${(100 * box.y0) / job.height}%`,
        width: `${(100 * (box.x1 - box.x0)) / job.width}%`,
        height: `${(100 * (box.y1 - box.y0)) / job.height}%`,
      });
      frame.append(line);
    }
    return frame;
  }
  function choose(job) {
    if (!current(job)) return;
    job.busy = false;
    card.dataset.urteil = "offen";
    card.replaceChildren(node("h3", t().choose), preview(job));
    for (const passage of job.passages) {
      const option = node("button", passage.text, "bild-passage");
      option.type = "button";
      option.addEventListener("click", () => void compare(job, passage));
      card.append(option);
    }
    paint();
  }
  function result(job, passage, verdict, evidence) {
    if (!current(job)) return;
    card.dataset.urteil = verdict;
    card.replaceChildren(node("h3", t()[verdict]), preview(job, passage));
    const label = node("p", t().passage, "bild-label");
    card.append(label, node("p", passage.text, "bild-zitat"));
    for (const e of evidence || []) {
      const group = node("div", "", "bild-beleg");
      const link = node("a", e.titel);
      const url = new URL(`/wissen/${encodeURIComponent(e.id)}`, location.origin);
      url.searchParams.set("fassung", e.fassung);
      url.searchParams.set("ansicht", "gespeichert");
      if (e.quote && e.quote.length <= 600)
        url.hash = new URLSearchParams({ zitat: e.quote }).toString();
      link.href = url.href;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      group.append(node("p", t().source, "bild-label"), link, node("p", e.quote, "bild-zitat"));
      const details = [
        e.author && `${t().author}: ${e.author}`,
        e.reviewer && `${t().reviewer}: ${e.reviewer}`,
        `${t().version} ${e.fassung}`,
      ].filter(Boolean);
      group.append(node("p", details.join(" · "), "bild-meta"));
      card.append(group);
    }
    if (job.passages.length > 1) {
      const other = node("button", t().other, "bild-passage");
      other.type = "button";
      other.addEventListener("click", () => choose(job));
      card.append(other);
    }
  }
  async function evidenceFor(job, body, passage) {
    const r = body?.result;
    const verdict = r?.dokumentUrteil?.art;
    if (
      !r?.answered ||
      !["bestaetigt", "widersprochen"].includes(verdict) ||
      !["belegt", "belegt_zustaendig_fehlt"].includes(r.belastbarkeit?.lage) ||
      r.abgeschnitten ||
      !Array.isArray(r.citedSources) ||
      !Array.isArray(r.sources) ||
      !r.citedSources.every((id) => r.sources.includes(id))
    )
      return null;
    const paragraphs = askAbsaetzeLesen(body, r.citedSources);
    if (!paragraphs?.length || paragraphs[0].text !== r.dokumentUrteil.texte?.[job.locale])
      return null;
    const comparison = askDirektvergleich(
      verdict,
      passage.text,
      paragraphs.slice(1),
      r.steps || [],
      r.citedSources.length === 1,
      body.quellenStand,
    );
    if (!comparison.belege.length || !comparison.quellfassungen?.length) return null;
    const json = async (path) => {
      const response = await panel.abruf(
        path,
        { method: "GET", cache: "no-store" },
        15000,
        job.controller,
      );
      return response.ok ? response.json() : null;
    };
    const people = await json("/api/directory").catch(() => null);
    const person = (id) => Array.isArray(people) && people.find((p) => p?.id === id);
    const sources = [];
    for (const id of new Set(r.citedSources)) {
      const fassung = comparison.quellfassungen.find((f) => f.id === id)?.fassung;
      const candidates = comparison.belege.filter(
        (e) => e.quellen.length === 1 && e.quellen[0] === id,
      );
      const direct = candidates.find((candidate) => candidate.woertlich)?.text;
      // A quote from the article body can live outside the shorter steps[].snippet.
      // Only bind it to a passage already resolved by the server against this same version.
      const passages =
        body.aussagen?.aussagen?.flatMap((a) => a.teile.flatMap((teil) => teil.fundstellen)) || [];
      const normal = (s) => s.replace(/\s+/g, " ").trim();
      const quote =
        direct ||
        candidates.find((c) =>
          passages.some(
            (f) =>
              f.koId === id &&
              f.koVersion === fassung &&
              typeof f.auszug === "string" &&
              normal(f.auszug).includes(normal(c.text)),
          ),
        )?.text;
      if (!fassung || !quote || !current(job)) return null;
      const receipt = await json(`/api/kos/${encodeURIComponent(id)}?belegfassung=${fassung}`);
      if (
        receipt?.id !== id ||
        !receipt.titel ||
        receipt.fassung !== fassung ||
        receipt.aktuellBestaetigteFassung !== fassung
      )
        return null;
      sources.push({
        id,
        fassung,
        quote,
        titel: receipt.titel,
        author: wordQuellautorName(receipt.autor, person(receipt.autor)),
        reviewer: receipt.freigegebenVonName || person(receipt.freigegebenVon)?.name || null,
      });
    }
    return sources.length ? { verdict: verdict === "bestaetigt" ? "yes" : "no", sources } : null;
  }
  async function compare(job, passage) {
    if (!current(job)) return;
    if (!passage.lesbar || passage.text.length > 4000) {
      result(job, passage, "unreadable");
      return;
    }
    job.busy = true;
    paint();
    message(job, "comparing");
    try {
      await selectedShape(job, false);
      if (!current(job)) return;
      const res = await panel.abruf(
        `/api/klara/sessions/${encodeURIComponent(job.session)}/execute`,
        {
          method: "POST",
          headers: { ...panel.sitzungsKoepfe(), "content-type": "application/json" },
          body: JSON.stringify({
            question: [t().question, job.question].filter(Boolean).join(" "),
            locale: job.locale,
            mode: "retrieval-only",
            selection:
              job.header && passage !== job.passages[0]
                ? `${job.header}\n\n${passage.text}`
                : passage.text,
            questionSource: "manual",
          }),
        },
        90000,
        job.controller,
      );
      if (!res.ok) throw Error("request failed");
      const body = await res.json();
      if (!current(job)) return;
      const answer = await evidenceFor(job, body, passage);
      await selectedShape(job, false);
      result(job, passage, answer?.verdict || "open", answer?.sources);
    } catch {
      message(job, "offline");
    } finally {
      job.busy = false;
      paint();
    }
  }
  async function start(question) {
    const selection = chosen();
    if (
      !selection ||
      panel.zustand.beschaeftigt ||
      (window.Office?.context?.document?.url || "") !== selection.doc
    )
      return;
    reset();
    window.kwOfficeUi?.clearArticles();
    const job = {
      ...selection,
      question,
      locale: locale(),
      controller: new AbortController(),
      busy: true,
    };
    active = job;
    paint();
    message(job, "reading");
    let phase = "offline";
    try {
      const version = document.querySelector('meta[name="kw-office-fassung"]')?.content;
      const moduleUrl = new URL("/office-addin/folienbild-modul.js", location.origin);
      if (/^\d+(?:\.\d+){3}$/.test(version)) moduleUrl.searchParams.set("v", version);
      const module = await import(moduleUrl.href);
      phase = "noImage";
      await readPicture(job, module);
      phase = "offline";
      const passages = await module.liesBild(job.url, job.width, job.height);
      if (!current(job)) return;
      job.passages = passages;
      if (!passages.length) message(job, "unreadable");
      else {
        const last = passages.at(-1);
        // A short heading above a single complete rule is context for that rule. A second
        // statement or uncertain context calls for an explicit choice.
        const headers = passages.slice(0, -1);
        const titleAndRule =
          last &&
          /[.!?]$/.test(last.text) &&
          headers.length === 1 &&
          headers[0].lesbar &&
          headers[0].text.trim().split(/\s+/u).length <= 6 &&
          !/[.!?;:]$/.test(headers[0].text);
        if (passages.length === 1 || titleAndRule) {
          if (titleAndRule) job.header = headers[0].text;
          await compare(job, last);
        } else choose(job);
      }
    } catch {
      message(job, phase);
    } finally {
      job.busy = false;
      paint();
    }
  }
  const nenntBild = (question) =>
    /\b(?:bild|folienbild|abbildung|foto|aushang|schild|image|picture|photo|photograph|afbeelding|plaatje|bord|screenshot)\b/iu.test(
      question,
    ) ||
    // “Sign” and “notice” can also be verbs when the user asks about selected text.
    /\b(?:this|that|the|a|my|your|our|their)\s+(?:(?:selected|posted|printed)\s+)?(?:sign|notice)\b/iu.test(
      question,
    );
  function pruefauftrag(question) {
    if (!question.trim()) return false;
    if (window.KlarwerkArtikelThema && window.KlarwerkArtikelThema(question) !== null) return false;
    // A selected picture supplies the referent in ordinary permission and policy questions.
    // A self-contained question about a different subject stays on the general question path.
    const verweist =
      /\b(?:dies(?:e[snrm]?)?|so|this|that|it|dit|dat|deze|zo)\b/iu.test(question) ||
      /\b[Dd]as\b(?!\s+\p{Lu})/u.test(question);
    const fragtNachGeltung =
      /\b(?:darf|dürfen|duerfen|kann|können|koennen|erlaubt|zulässig|zulaessig|verwenden|benutzen|gilt|gelten|entspricht|passt|can|could|may|allowed|permitted|complies|comply|follows?|use|consistent|mag|mogen|kan|kunnen|toegestaan|gebruiken|voldoet|geldt)\b/iu.test(
        question,
      );
    const anzeigen =
      /\b(?:aufhängen|aushängen|aufhaengen|aushaengen|zeigen|hängen|display|hang|post|put (?:up|(?:this|that|it|this notice|this sign) up)|ophangen|uithangen|tonen|plaatsen)\b/iu.test(
        question,
      );
    const pruefen =
      /\b(?:prüfe[n]?|pruefe[n]?|stimmt|korrekt|richtig|check|verify|correct|accurate|controleer|klopt|juist)\b/iu.test(
        question,
      );
    const ausgewaehlt =
      /\b(?:im|auf dem|das|dieses|auf diesem|in the|on the|this|that|op de|deze|dit)\s+(?:bild|foto|aushang|schild|image|picture|photo|notice|sign|afbeelding|bord)\b/iu.test(
        question,
      );
    return (
      askPrueftAussage(question) ||
      (verweist && (fragtNachGeltung || anzeigen)) ||
      (nenntBild(question) && (pruefen || ausgewaehlt))
    );
  }
  button.addEventListener(
    "click",
    () => void panel.folienfrage(document.getElementById("frage-text").value.trim(), true),
  );
  window.KlaraFolienbild = {
    start,
    reset,
    paint,
    hatAuswahl: () => !!chosen(),
    nenntBild,
    pruefauftrag,
    frageZumBild: (question) => !!chosen() && pruefauftrag(question),
  };
  paint();
})();

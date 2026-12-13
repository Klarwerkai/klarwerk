/* Word UI-MIN: gemeinsame Navigation und persönliche Ablage über die vorhandenen Dienste.
 * Die Hostadapter behalten Lesen, Freigabe und bewusstes Einfügen. Keine lokale Gesprächsablage.
 */
((root) => {
  const TEXT = {
    de: {
      name: "Deine Assistenz",
      menu: "Menü",
      back: "Zurück zum Gespräch",
      new: "Neues Gespräch",
      clear: "Leeren",
      history: "Verlauf",
      latestComparison: "Letzter Satzvergleich",
      jumpToComparison: "Zum Vergleich im Gespräch",
      functions: "Meine Funktionen",
      teamAssistants: "Teamassistenten",
      teamWorkflows: "Teamworkflows in Klarwerk öffnen",
      teamChoose: "Freigegebenen Assistenten wählen",
      teamEmpty: "Für deine Teams ist noch kein Assistent freigegeben.",
      teamQuestion: "Frage zum Firmenwissen",
      teamAsk: "Assistenten fragen",
      teamChanged:
        "Die Freigabe oder dein Zugriff hat sich geändert. Lade die Teamassistenten erneut.",
      settings: "Einstellungen",
      help: "Hilfe",
      context: "Kontext und Datenwege",
      empty: "Wie kann ich helfen?",
      loading: "Wird geladen …",
      retry: "Erneut versuchen",
      error: "Nicht geladen. Bitte erneut versuchen.",
      login: "Bitte anmelden.",
      saved: "Auf diesem Konto gespeichert",
      unsaved: "Nicht gespeichert",
      consent: "Gespräch auf diesem Konto speichern",
      comparisonStorage: "Bei Satzvergleichen wird auch der geprüfte Dokumenttext gespeichert.",
      revoke: "Gesprächsspeicherung widerrufen",
      consentInfo:
        "Fragen, Antworten und Quellen werden erst nach deiner Zustimmung persönlich gespeichert. Die Freigabe für externe KI im Dokument bleibt davon getrennt.",
      erase: "Dieses Gespräch löschen",
      eraseConfirm: "Dieses gespeicherte Gespräch jetzt löschen?",
      newInfo: "Ein neues Gespräch beginnen? Deine ungesendete Eingabe bleibt erhalten.",
      start: "Beginnen",
      cancel: "Abbrechen",
      you: "Du",
      sources: "Quellen",
      sourceAuthor: "Autor",
      articles: "Artikel",
      officeQuestion: "Deine Frage",
      askKlara: "Klara fragen",
      noArticles: "Keine passenden Artikel in deiner Bibliothek.",
      sourceAuthorUnknown: "Autor nicht belegt",
      note: "Als Notiz sichern",
      answerActions: "Weitere Aktionen",
      stop: "Stopp",
      stopped: "Gestoppt. Bereits ausgeführte Schritte werden dadurch nicht zurückgenommen.",
      working: "Frage wird bearbeitet",
      details: "Details",
      storageError: "Antwort sichtbar, Speicherung nicht bestätigt. Erneut laden.",
      noEvidence: "Für diesen Fall liegt keine belegte Antwort vor.",
      unavailableMessage: "Dieser gespeicherte Inhalt ist derzeit nicht verfügbar.",
      questionFailed: "Die Frage konnte nicht abgeschlossen werden.",
      account: "Konto",
      language: "Sprache",
      display: "Darstellung",
      palette: "Firmenfarbwelt",
      system: "System",
      light: "Hell",
      dark: "Dunkel",
      dictation: "Diktieren",
      dictating: "Diktat läuft",
      noSpeech: "Diktat ist in diesem Host nicht verfügbar. Du kannst die Frage eingeben.",
      read: "Vorlesen",
      readStop: "Vorlesen stoppen",
      word: "Word",
      selection: "Markierung",
      refreshSelection: "Auswahl aktualisieren",
      selectionRefreshed: "Auswahl aktualisiert",
      selectionRefreshFailed: "Auswahl konnte nicht gelesen werden. Bitte erneut versuchen.",
      tools: "Word-Werkzeuge",
      unavailable: "Für diese Funktion bitte anmelden und ein Word-Dokument öffnen.",
      notes: "Notizen",
      tasks: "Aufgaben",
      reminders: "Erinnerungen",
      overview: "Arbeitsüberblick",
      create: "Anlegen",
      save: "Speichern",
      delete: "Löschen",
      title: "Titel",
      content: "Inhalt",
      done: "Erledigt",
      open: "Offen",
      taskFromNote: "Aufgabe aus Notiz",
      noEntries: "Noch keine Einträge.",
      confirm: "Bewusst übernehmen",
      date: "Datum",
      dueDay: "Fällig am",
      time: "Uhrzeit",
      zone: "Zeitzone",
      preview: "Vorschau",
      pause: "Pausieren",
      resume: "Fortsetzen",
      end: "Beenden",
      reminderInfo: "Die Erinnerung meldet sich über die vorhandene Klarwerk-Glocke.",
      change: "Bearbeiten",
      mark: "Prüfen",
      capture: "Wissen erfassen",
      compare: "Dokument prüfen",
      terms: "Begriffe",
      templates: "Vorlagen und Bausteine",
      calendar: "Kalender",
      learn: "Lernen und Vormachen",
      writing: "Schreiben und Bildsuche",
      knowledge: "Bestandsblick und Quellen",
      finish: "Zurück",
      profile: "Name und Avatar",
      profileSave: "Profil speichern",
      avatar: "Avatar",
      nameLabel: "Name",
      neutral: "Neutral",
      use: "Ins Dokument übernehmen",
      provenance: "Quellen und Herkunft",
      ki: "Mit KI arbeiten",
      update: "Neue Fassung laden",
      memory: "Daten und Freigaben",
      external: "Verbindungen und externe KI",
    },
    en: {
      name: "Your assistant",
      menu: "Menu",
      back: "Back to conversation",
      new: "New conversation",
      clear: "Clear",
      history: "History",
      latestComparison: "Latest sentence comparison",
      jumpToComparison: "Go to comparison in conversation",
      functions: "My functions",
      teamAssistants: "Team assistants",
      teamWorkflows: "Open team workflows in Klarwerk",
      teamChoose: "Choose a published assistant",
      teamEmpty: "No assistant has been published for your teams yet.",
      teamQuestion: "Question about company knowledge",
      teamAsk: "Ask assistant",
      teamChanged: "The published version or your access has changed. Reload the team assistants.",
      settings: "Settings",
      help: "Help",
      context: "Context and data access",
      empty: "How can I help?",
      loading: "Loading …",
      retry: "Try again",
      error: "Could not load. Please try again.",
      login: "Please sign in.",
      saved: "Saved to this account",
      unsaved: "Not saved",
      consent: "Save conversation to this account",
      comparisonStorage: "Saved sentence comparisons include the document text you checked.",
      revoke: "Revoke conversation storage",
      consentInfo:
        "Questions, answers and sources are saved personally only with your consent. Permission to use external AI with this document remains separate.",
      erase: "Delete this conversation",
      eraseConfirm: "Delete this saved conversation now?",
      newInfo: "Start a new conversation? Your unsent text will be kept.",
      start: "Start",
      cancel: "Cancel",
      you: "You",
      sources: "Sources",
      sourceAuthor: "Author",
      articles: "Articles",
      officeQuestion: "Your question",
      askKlara: "Ask Klara",
      noArticles: "No articles in your library match this search.",
      sourceAuthorUnknown: "Author not recorded",
      note: "Save as note",
      answerActions: "More actions",
      stop: "Stop",
      working: "Processing question",
      stopped: "Stopped. Steps already performed are not undone.",
      details: "Details",
      storageError: "Answer is visible, but saving was not confirmed. Reload to check.",
      noEvidence: "No source confirms this particular case.",
      unavailableMessage: "This saved content is currently unavailable.",
      questionFailed: "The question could not be completed.",
      account: "Account",
      language: "Language",
      display: "Appearance",
      palette: "Company palette",
      system: "System",
      light: "Light",
      dark: "Dark",
      dictation: "Dictate",
      dictating: "Dictating",
      noSpeech: "Dictation is unavailable in this host. You can type your question.",
      read: "Read aloud",
      readStop: "Stop reading",
      word: "Word",
      selection: "Selection",
      refreshSelection: "Refresh selection",
      selectionRefreshed: "Selection refreshed",
      selectionRefreshFailed: "Could not read the selection. Please try again.",
      tools: "Word tools",
      unavailable: "Sign in and open a Word document to use this function.",
      notes: "Notes",
      tasks: "Tasks",
      reminders: "Reminders",
      overview: "Work overview",
      create: "Create",
      save: "Save",
      delete: "Delete",
      title: "Title",
      content: "Content",
      done: "Done",
      open: "Open",
      taskFromNote: "Task from note",
      noEntries: "No entries yet.",
      confirm: "Confirm",
      date: "Date",
      dueDay: "Due date",
      time: "Time",
      zone: "Time zone",
      preview: "Preview",
      pause: "Pause",
      resume: "Resume",
      end: "End",
      reminderInfo: "The reminder uses the existing Klarwerk notification bell.",
      change: "Edit",
      mark: "Check",
      capture: "Capture knowledge",
      compare: "Check document",
      terms: "Terms",
      templates: "Templates and building blocks",
      calendar: "Calendar",
      learn: "Learn and demonstrate",
      writing: "Writing and image search",
      knowledge: "Knowledge and sources",
      finish: "Back",
      profile: "Name and avatar",
      profileSave: "Save profile",
      avatar: "Avatar",
      nameLabel: "Name",
      neutral: "Neutral",
      use: "Use in document",
      provenance: "Sources and provenance",
      ki: "Work with AI",
      update: "Load new version",
      memory: "Data and permissions",
      external: "Connections and external AI",
    },
    nl: {
      name: "Je assistent",
      menu: "Menu",
      back: "Terug naar gesprek",
      new: "Nieuw gesprek",
      clear: "Wissen",
      history: "Geschiedenis",
      latestComparison: "Laatste zinsvergelijking",
      jumpToComparison: "Naar vergelijking in het gesprek",
      functions: "Mijn functies",
      teamAssistants: "Teamassistenten",
      teamWorkflows: "Teamworkflows openen in Klarwerk",
      teamChoose: "Kies een vrijgegeven assistent",
      teamEmpty: "Voor je teams is nog geen assistent vrijgegeven.",
      teamQuestion: "Vraag over bedrijfskennis",
      teamAsk: "Vraag het de assistent",
      teamChanged: "De vrijgave of je toegang is gewijzigd. Laad de teamassistenten opnieuw.",
      settings: "Instellingen",
      help: "Hulp",
      context: "Context en gegevens",
      empty: "Hoe kan ik helpen?",
      loading: "Laden …",
      retry: "Opnieuw proberen",
      error: "Niet geladen. Probeer opnieuw.",
      login: "Meld je aan.",
      saved: "Op dit account opgeslagen",
      unsaved: "Niet opgeslagen",
      consent: "Gesprek op dit account opslaan",
      comparisonStorage:
        "Bij zinsvergelijkingen wordt ook de gecontroleerde documenttekst opgeslagen.",
      revoke: "Toestemming voor gespreksopslag intrekken",
      consentInfo:
        "Vragen, antwoorden en bronnen worden alleen met jouw toestemming persoonlijk opgeslagen. Toestemming voor externe AI met dit document blijft apart.",
      erase: "Dit gesprek verwijderen",
      eraseConfirm: "Dit opgeslagen gesprek nu verwijderen?",
      newInfo: "Een nieuw gesprek beginnen? Je ongestuurde tekst blijft behouden.",
      start: "Beginnen",
      cancel: "Annuleren",
      you: "Jij",
      sources: "Bronnen",
      sourceAuthor: "Auteur",
      articles: "Artikelen",
      officeQuestion: "Je vraag",
      askKlara: "Vraag het Klara",
      noArticles: "Geen passende artikelen in je bibliotheek.",
      sourceAuthorUnknown: "Auteur niet vastgelegd",
      note: "Als notitie opslaan",
      answerActions: "Meer acties",
      stop: "Stop",
      stopped: "Gestopt. Reeds uitgevoerde stappen worden hiermee niet teruggedraaid.",
      working: "Vraag verwerken",
      details: "Details",
      storageError: "Antwoord zichtbaar, maar opslag niet bevestigd. Laad opnieuw.",
      noEvidence: "Er is geen onderbouwd antwoord voor deze situatie.",
      unavailableMessage: "Deze opgeslagen inhoud is momenteel niet beschikbaar.",
      questionFailed: "De vraag kon niet worden afgerond.",
      account: "Account",
      language: "Taal",
      display: "Weergave",
      palette: "Bedrijfskleuren",
      system: "Systeem",
      light: "Licht",
      dark: "Donker",
      dictation: "Dicteren",
      dictating: "Dictaat loopt",
      noSpeech: "Dicteren is niet beschikbaar in deze host. Je kunt de vraag typen.",
      read: "Voorlezen",
      readStop: "Voorlezen stoppen",
      word: "Word",
      selection: "Selectie",
      refreshSelection: "Selectie vernieuwen",
      selectionRefreshed: "Selectie vernieuwd",
      selectionRefreshFailed: "De selectie kon niet worden gelezen. Probeer het opnieuw.",
      tools: "Word-hulpmiddelen",
      unavailable: "Meld je aan en open een Word-document voor deze functie.",
      notes: "Notities",
      tasks: "Taken",
      reminders: "Herinneringen",
      overview: "Werkoverzicht",
      create: "Aanmaken",
      save: "Opslaan",
      delete: "Verwijderen",
      title: "Titel",
      content: "Inhoud",
      done: "Gedaan",
      open: "Open",
      taskFromNote: "Taak uit notitie",
      noEntries: "Nog geen items.",
      confirm: "Bevestigen",
      date: "Datum",
      dueDay: "Vervaldatum",
      time: "Tijd",
      zone: "Tijdzone",
      preview: "Voorbeeld",
      pause: "Pauzeren",
      resume: "Hervatten",
      end: "Beëindigen",
      reminderInfo: "De herinnering gebruikt de bestaande Klarwerk-meldingen.",
      change: "Bewerken",
      mark: "Controleren",
      capture: "Kennis vastleggen",
      compare: "Document controleren",
      terms: "Begrippen",
      templates: "Sjablonen en bouwstenen",
      calendar: "Agenda",
      learn: "Leren en voordoen",
      writing: "Schrijven en afbeeldingen",
      knowledge: "Kennis en bronnen",
      finish: "Terug",
      profile: "Naam en avatar",
      profileSave: "Profiel opslaan",
      avatar: "Avatar",
      nameLabel: "Naam",
      neutral: "Neutraal",
      use: "In document gebruiken",
      provenance: "Bronnen en herkomst",
      ki: "Met AI werken",
      update: "Nieuwe versie laden",
      memory: "Gegevens en toestemming",
      external: "Verbindingen en externe AI",
    },
  };
  const AVATARS = [
    "original",
    "lichtwesen",
    "roboter",
    "eule",
    "fuchs",
    "pinguin",
    "wolke",
    "kompass",
    "prisma",
    "wissensbuch",
    "verbindungsknoten",
    "monolith",
    "leuchtkreis",
  ];
  function create(config) {
    const doc = config.document || root.document;
    const byId = (id) => doc.getElementById(id);
    const node = (tag, cls, text) => {
      const el = doc.createElement(tag);
      if (cls) el.className = cls;
      if (text !== undefined) el.textContent = text;
      return el;
    };
    let userLanguage = config.language;
    if (!userLanguage) {
      try {
        const saved = root.localStorage.getItem("kw.sprache");
        if (Object.hasOwn(TEXT, saved)) userLanguage = saved;
      } catch {
        // Office can disable web storage. The current pane still keeps a manual choice.
      }
    }
    const hostLanguage = () => {
      const language = root.Office?.context?.displayLanguage || root.navigator?.language;
      const code = language?.toLowerCase().split("-")[0];
      return Object.hasOwn(TEXT, code) ? code : "de";
    };
    let locale = userLanguage || hostLanguage();
    let page = "home";
    let account = null;
    let generation = 0;
    let conversation = null;
    let readFailed = false;
    let readSequence = 0;
    let resumeRead = null;
    let initialConversation = null;
    let conversationCreation = 0;
    let profile = null;
    let beforeTurn = Number.POSITIVE_INFINITY;
    // Nach „Leeren“ beginnt die sichtbare Unterhaltung bei der nächsten gespeicherten Frage.
    // Der vollständige, ausdrücklich gespeicherte Verlauf bleibt über das Menü erreichbar.
    let feedWindow = null;
    let revealedComparison = null;
    let writeQueue = Promise.resolve();
    let navigating = false;
    const rooms = new Map();
    const active = new Map();
    const t = (key) => (TEXT[locale] || TEXT.de)[key] || TEXT.de[key] || key;
    const button = (key, action, cls = "") => {
      const el = node("button", cls, t(key));
      el.type = "button";
      el.dataset.miniText = key;
      el.addEventListener("click", action);
      return el;
    };
    const status = node("p", "mini-status");
    status.setAttribute("role", "status");
    status.setAttribute("aria-live", "polite");
    const shell = node("div", "mini-shell");
    shell.id = "mini-shell";
    doc.body.classList.add("kw-minimal");
    const header = byId(config.header);
    const back = button("back", () => show("home"), "mini-back");
    back.textContent = "‹";
    back.dataset.miniLabel = "back";
    delete back.dataset.miniText;
    const avatar = node("img", "mini-avatar");
    avatar.alt = "";
    avatar.src = "/klara/klara-avatar-v1.png";
    const title = node("strong", "mini-name", t("name"));
    const menuButton = button(
      "menu",
      () => (menu.hidden ? openMenu() : closeMenu()),
      "mini-menu-button",
    );
    menuButton.textContent = "⋯";
    menuButton.dataset.miniLabel = "menu";
    delete menuButton.dataset.miniText;
    menuButton.setAttribute("aria-expanded", "false");
    menuButton.setAttribute("aria-controls", "mini-menu");
    const head = node("header", "mini-head");
    head.append(back, avatar, title);
    const logo = byId("kw-marke-logo");
    if (logo) head.append(logo);
    const clearButton = config.clear
      ? button("clear", () => {
          closeMenu();
          feedWindow = { firstMessage: null };
          clearArticles();
          config.clear();
          notify("");
          renderFeed();
          viewport.scrollTop = 0;
          config.input.focus();
        })
      : null;
    if (clearButton) head.append(clearButton);
    head.append(menuButton);
    // Der alte Kopf lebt für seine bestehenden Status-/Profil-Handler in den Kontextdetails weiter.
    const menu = node("nav", "mini-menu");
    menu.id = "mini-menu";
    menu.setAttribute("aria-label", t("menu"));
    menu.hidden = true;
    for (const key of ["new", "history", "functions", "settings", "help"]) {
      const el = button(key, () => {
        closeMenu();
        show(key);
      });
      el.id = `mini-menu-${key}`;
      menu.append(el);
    }
    const context = button("context", () => show("context"), "mini-context");
    context.id = "mini-context";
    const ongoing = node("section", "mini-active");
    ongoing.id = "mini-active";
    ongoing.setAttribute("aria-live", "polite");
    ongoing.setAttribute("aria-label", t("stop"));
    ongoing.dataset.miniLabel = "stop";
    const viewport = node("main", "mini-viewport");
    const latest = config.renderLatestComparison ? node("section", "mini-latest-comparison") : null;
    const lastComparison = new Map();
    let latestKey = null;
    if (latest) {
      latest.id = "mini-latest-comparison";
      latest.setAttribute("aria-labelledby", "mini-latest-heading");
      latest.hidden = true;
      viewport.append(latest);
    }
    const home = node("section", "mini-home");
    const feed = node("div", "mini-feed");
    feed.id = "mini-feed";
    const homePanel = byId(config.home);
    const composer = byId(config.composer);
    const homePosition = homePanel.parentNode;
    homePosition.insertBefore(shell, homePanel);
    for (const id of config.homeExtras || []) {
      const el = byId(id);
      if (el) home.append(el);
    }
    const articleList = node("section", "mini-article-list");
    articleList.hidden = true;
    articleList.setAttribute("aria-live", "polite");
    home.append(articleList, feed, homePanel);
    viewport.append(home);
    shell.append(head, context, menu, ongoing, status, viewport, composer);
    const contextRoom = room("context");
    if (header) contextRoom.append(header);
    for (const id of config.contextDetails || []) {
      const el = byId(id);
      if (el && !header?.contains(el)) contextRoom.append(el);
    }
    const settings = room("settings");
    const data = node("section", "mini-data");
    data.id = "mini-data";
    settings.append(data);
    // Word supplies its own version status and update action in the settings below.
    if (!byId("kw-fassung")) {
      const version = node(
        "p",
        "mini-meta",
        doc.querySelector('meta[name="kw-loaded-version"]')?.content || "dev",
      );
      settings.append(version);
      void config
        .request(root.location.pathname, "HEAD")
        .then((response) => {
          const available = response.version;
          if (available && available !== version.textContent)
            settings.append(
              button("update", () => {
                if (!config.input.value.trim() || root.confirm(t("newInfo")))
                  root.location.reload();
              }),
            );
        })
        .catch(() => {});
    }
    for (const id of config.settings || []) {
      const el = byId(id);
      if (el) settings.append(el);
    }
    const help = room("help");
    help.append(
      button("context", () => show("context")),
      button("settings", () => show("settings")),
    );
    for (const id of config.help || []) {
      const el = byId(id);
      if (el) help.append(el);
    }
    const functions = room("functions");
    const tools = new Map();
    for (const group of config.tools || []) {
      const tool = room(`tool-${group.key}`);
      tool.dataset.tool = group.key;
      tools.set(group.key, tool);
      const entry = button(group.key, () => show(`tool-${group.key}`), "mini-function");
      entry.dataset.miniTool = group.key;
      functions.append(entry);
    }
    const observer = new root.MutationObserver(() => adoptTools());
    function adoptTools() {
      for (const group of config.tools || []) {
        for (const id of group.ids) {
          const el = byId(id);
          const destination = tools.get(group.key);
          if (el && !destination.contains(el)) destination.append(el);
        }
      }
      for (const id of config.activeElements || []) {
        const el = byId(id);
        if (el && el.parentNode !== ongoing) ongoing.append(el);
      }
    }
    adoptTools();
    observer.observe(doc.body, { childList: true, subtree: true });
    function room(key) {
      if (rooms.has(key)) return rooms.get(key);
      const el = node("section", "mini-room");
      el.id = `mini-page-${key}`;
      el.hidden = key !== page;
      el.dataset.miniLabel = key.replace("tool-", "");
      el.setAttribute("aria-label", t(el.dataset.miniLabel));
      rooms.set(key, el);
      viewport.append(el);
      return el;
    }
    function paint() {
      back.hidden = page === "home";
      if (clearButton) clearButton.hidden = page !== "home";
      title.textContent =
        page === "home" ? profile?.name || t("name") : t(page.replace("tool-", ""));
      context.textContent = config.contextText?.() || config.hostName?.() || t("word");
      context.title = t("context");
      home.hidden = page !== "home";
      for (const [key, el] of rooms) el.hidden = key !== page;
      renderLatest();
      // Die Eingabe bleibt derselbe Knoten und damit samt Fokus-/Hosthandlern erhalten.
      composer.hidden = page !== "home";
      menuButton.setAttribute("aria-expanded", String(!menu.hidden));
      status.hidden = !status.textContent;
      ongoing.hidden =
        active.size === 0 &&
        !Array.from(ongoing.children).some((el) => !el.hidden && !el.classList.contains("hidden"));
      config.paint?.(page);
    }
    function show(key, userAction = true) {
      page = key;
      closeMenu();
      navigating = true;
      try {
        config.navigate?.(key, userAction);
      } finally {
        navigating = false;
      }
      if (key === "new") renderNew();
      if (key === "history") void loadConversation(true);
      if (key === "settings") renderData();
      if (key === "context") settings.setAttribute("aria-label", t("settings"));
      paint();
      viewport.scrollTop = 0;
      if (!userAction) return;
      const heading = rooms.get(key);
      if (heading) {
        heading.tabIndex = -1;
        heading.focus();
      } else if (key === "home") config.input.focus();
    }
    function legacy(name) {
      if (navigating) return;
      const target = {
        fragen: "home",
        erfassen: "tool-capture",
        einstellungen: "settings",
        hilfe: "help",
      }[name];
      if (target) {
        page = target;
        paint();
      }
    }
    function reveal(id) {
      const element = byId(id);
      if (!element) return;
      const owner = Array.from(rooms).find(([, room]) => room.contains(element));
      show(owner ? owner[0] : "home");
    }
    function openMenu() {
      menu.hidden = false;
      paint();
      menu.querySelector("button")?.focus();
    }
    function closeMenu() {
      menu.hidden = true;
      menuButton.setAttribute("aria-expanded", "false");
    }
    doc.addEventListener("keydown", (event) => {
      if (event.key !== "Escape") return;
      if (!menu.hidden) {
        event.preventDefault();
        closeMenu();
        menuButton.focus();
      } else if (page !== "home") {
        event.preventDefault();
        show("home");
      }
    });
    function notify(text) {
      status.textContent = text || "";
      paint();
    }
    async function request(path, method, body) {
      const requestMethod = method === undefined ? "GET" : method;
      if (!path.startsWith("/api/")) throw new Error("Same-origin API required");
      const response = await config.request(path, requestMethod, body);
      if (response.status < 200 || response.status >= 300) {
        const error = new Error(response.json?.message || `HTTP ${response.status}`);
        error.status = response.status;
        throw error;
      }
      return response.json;
    }
    async function guarded(action) {
      const stamp = generation;
      try {
        return await action(stamp);
      } catch (error) {
        if (stamp === generation)
          notify(
            error.status === 401 ? t("login") : error.status === 409 ? error.message : t("error"),
          );
      }
    }
    const base = "/api/me/klara";
    const conversationPath = () => `${base}/gespraeche/${encodeURIComponent(conversation.id)}`;
    const reference = () => ({
      pfad: root.location.pathname,
      seitenName: config.hostName?.() || "Word",
      objekt: config.hostName?.() || "Word",
      bezug: "frei",
    });
    async function loadConversation(history, refresh = false) {
      return guarded(async (stamp) => {
        if (!account) {
          if (history) room("history").replaceChildren(node("p", "", t("login")));
          return;
        }
        if (history) {
          room("history").replaceChildren(node("p", "", t("loading")));
          renderLatest();
        }
        if (history && initialConversation) {
          await initialConversation;
          if (stamp === generation) renderHistory();
          return;
        }
        const read = ++readSequence;
        const previous = conversation;
        let data;
        try {
          data = await request(`${base}/gespraech`);
        } catch (error) {
          if (read !== readSequence || stamp !== generation) return;
          if (latest && previous?.id === conversation?.id) {
            conversation = null;
            readFailed = true;
            renderFeed();
            if (rooms.has("history")) renderHistory();
            renderData();
          }
          throw error;
        }
        if (stamp !== generation || read !== readSequence) return;
        if (previous !== conversation || (!history && !refresh && conversation)) {
          if (history && page === "history") renderHistory();
          return;
        }
        readFailed = false;
        // A retained Office pane can wake with a focused control or a partly read
        // history. An identical authorized read needs no new DOM or scroll position.
        if (refresh && JSON.stringify(previous) === JSON.stringify(data.gespraech)) return previous;
        conversation = data.gespraech;
        renderFeed();
        renderData();
        if (history || page === "history") renderHistory();
        return conversation;
      });
    }
    function renderMessages(parent, messages, showLatest = true) {
      parent.replaceChildren();
      const owner = generation;
      const conversationId = conversation?.id;
      let last = null;
      for (const message of messages) {
        const article = node("article", `mini-message mini-${message.von}`);
        article.dataset.messageId = message.id;
        article.append(
          node("strong", "", message.von === "du" ? t("you") : profile?.name || t("name")),
        );
        const language = Object.hasOwn(TEXT, message.lesesprache) ? message.lesesprache : locale;
        const open =
          message.modus === "ohne_ki" &&
          !message.quellen?.length &&
          message.grund === "keine_belegte_antwort";
        const unavailable = message.grund === "inhalt_nicht_verfuegbar";
        const comparison =
          !unavailable &&
          message.von === "klara" &&
          message.satzvergleich &&
          (open
            ? message.satzvergleich.art === "offen"
            : (message.modus === "ki" || message.modus === "ohne_ki") &&
              message.satzvergleich.art !== "offen") &&
          config.renderSavedComparison?.(article, message.satzvergleich, (href) => {
            if (
              owner !== generation ||
              conversation?.id !== conversationId ||
              page !== (parent === feed ? "home" : "history")
            )
              return null;
            const current = Array.from(parent.children).find(
              (row) => row.dataset.messageId === message.id,
            );
            return (
              current &&
              Array.from(current.querySelectorAll(".kw-vergleich a")).find((a) => a.href === href)
            );
          });
        if (comparison && showLatest) last = { message, article };
        if (open) {
          const scope = node("div", "mini-scope");
          scope.lang = language;
          if (!message.themenquelle || !config.renderOpenQuestion)
            scope.append(node("p", "mini-message-text", TEXT[language].noEvidence));
          config.renderOpenQuestion?.(scope, message, language);
          article.append(scope);
        } else if (!comparison) {
          article.append(
            node(
              "p",
              "mini-message-text",
              unavailable ? TEXT[language].unavailableMessage : message.text,
            ),
          );
        }
        if (message.quellenAngaben?.length) {
          const details = node("details", "mini-sources");
          details.append(node("summary", "", t("sources")));
          const autorenzeilen = [];
          for (const source of message.quellenAngaben) {
            const link = node("a", "", source.titel);
            const url = new URL(config.sourceHref(source.koId), root.location.origin);
            if (Number.isSafeInteger(source.fassung) && source.fassung > 0) {
              url.searchParams.set("fassung", String(source.fassung));
              url.searchParams.set("ansicht", "gespeichert");
            }
            link.href = url.href;
            link.target = "_blank";
            link.rel = "noopener";
            details.append(
              link,
              node("span", "", source.fassung === null ? "" : ` · v${source.fassung}`),
            );
            const element = node("span", "mini-meta");
            details.append(element);
            autorenzeilen.push({ id: source.koId, fassung: source.fassung, element });
          }
          details.addEventListener("toggle", () => {
            if (details.open) root.wordZeigeQuellenautoren?.(autorenzeilen, t);
          });
          article.append(details);
        }
        if (message.von === "klara" && !open && !unavailable) {
          const actions = config.renderSavedComparison
            ? node("details", "mini-answer-actions")
            : article;
          if (actions !== article) {
            actions.append(node("summary", "", t("answerActions")));
            article.append(actions);
          }
          actions.append(
            button(
              "note",
              () =>
                guarded(async (stamp) => {
                  const result = await request(`${base}/notizen`, "POST", {
                    vorgang: `word-gespraech-${message.id}`,
                    weg: "gespraech",
                    quelle: { gespraechId: conversation.id, nachrichtId: message.id },
                  });
                  if (stamp === generation) notify(`${t("saved")}: ${result.notiz.titel}`);
                }),
              "mini-inline",
            ),
          );
          if (config.read) article.append(button("read", () => read(message.text), "mini-inline"));
        }
        parent.append(article);
      }
      if (latest) {
        if (last) {
          // A new server read may change a source's visibility or its title. Retain the
          // controls (and keyboard focus) only while the displayed data still match.
          last.key = JSON.stringify([
            owner,
            conversationId,
            last.message.id,
            last.message.satzvergleich,
            last.message.quellenAngaben,
          ]);
          lastComparison.set(parent, last);
        } else lastComparison.delete(parent);
        renderLatest();
      }
    }
    function currentLatest() {
      if (!account || (page !== "history" && page !== "home")) return null;
      const parent = page === "history" ? rooms.get("history") : feed;
      const row = lastComparison.get(parent);
      return row && conversation?.nachrichten?.includes(row.message) && parent.contains(row.article)
        ? row
        : null;
    }
    function renderLatest() {
      if (!latest) return;
      const row = currentLatest();
      const key = row ? `${page}/${locale}/${row.key}` : null;
      if (latestKey === key) return;
      latestKey = key;
      latest.replaceChildren();
      latest.hidden = !row;
      if (!row) {
        delete latest.dataset.comparisonMessageId;
        delete latest.dataset.urteil;
        return;
      }
      latest.dataset.view = page;
      latest.dataset.comparisonMessageId = row.message.id;
      const heading = node("h2", "", t("latestComparison"));
      heading.id = "mini-latest-heading";
      latest.append(heading);
      config.renderLatestComparison(latest, row.message, (href) => {
        const link = latest.querySelector(".mini-latest-source");
        return latestKey === key && currentLatest()?.key === row.key && link?.href === href
          ? link
          : null;
      });
      latest.append(
        button(
          "jumpToComparison",
          () => {
            const current = currentLatest();
            if (latestKey !== key || current?.key !== row.key) return;
            const target = current.article.querySelector(".kw-vergleich");
            if (!target) return;
            target.tabIndex = -1;
            target.focus({ preventScroll: true });
            const inset =
              root.getComputedStyle(latest).position === "sticky" ? latest.offsetHeight : 0;
            viewport.scrollTop +=
              target.getBoundingClientRect().top - viewport.getBoundingClientRect().top - inset - 8;
          },
          "mini-latest-jump",
        ),
      );
    }
    function comparisonOffset() {
      if (page !== "home" || !revealedComparison?.getClientRects().length) return null;
      return revealedComparison.getBoundingClientRect().top - viewport.getBoundingClientRect().top;
    }
    function revealComparison(element) {
      if (!element || !home.contains(element)) return;
      revealedComparison = element;
      const offset = comparisonOffset();
      if (offset !== null && (offset < 0 || offset > 24)) viewport.scrollTop += offset - 8;
    }
    function renderFeed() {
      // Saved history arrives asynchronously above the result. Preserve its reading position only
      // while the user is still viewing the verdict at the top of the task pane.
      const before = comparisonOffset();
      const messages = conversation?.nachrichten || [];
      const start = feedWindow ? messages.findIndex((m) => m.id === feedWindow.firstMessage) : 0;
      // The active answer already displays its own comparison. An older saved row
      // must not be labelled "latest" while this newer one is on screen.
      const current =
        Number.isFinite(beforeTurn) && messages.slice(beforeTurn).some((m) => m.satzvergleich);
      renderMessages(feed, start < 0 ? [] : messages.slice(start, beforeTurn), !current);
      if (before !== null && before >= -1 && before <= 24) {
        viewport.scrollTop += comparisonOffset() - before;
      }
    }
    function renderHistory() {
      const el = room("history");
      renderMessages(el, conversation?.nachrichten || []);
      if (!conversation?.nachrichten?.length) el.append(node("p", "mini-meta", t("noEntries")));
      const step = conversation?.letzterSchritt?.stand;
      if (step === "laeuft" || step === "abgebrochen" || step === "fehlgeschlagen") {
        const label = {
          laeuft: "working",
          abgebrochen: "stopped",
          fehlgeschlagen: "questionFailed",
        }[step];
        el.append(node("p", "mini-meta", t(label)));
      }
      el.append(button("finish", () => show("home")));
    }
    async function ensureConversation() {
      const stamp = generation;
      const owner = account;
      if (!owner) {
        const error = new Error(t("login"));
        error.status = 401;
        throw error;
      }
      if (!conversation && initialConversation) await initialConversation;
      if (!conversation && readFailed) {
        await loadConversation(false, true);
        if (readFailed) return null;
      }
      if (stamp !== generation || owner !== account) return null;
      if (conversation) return conversation;
      const operation = ++conversationCreation;
      const data = await request(`${base}/gespraeche`, "POST", { objektbezug: reference() });
      if (
        stamp !== generation ||
        owner !== account ||
        operation !== conversationCreation ||
        conversation
      )
        return null;
      conversation = data.gespraech;
      return conversation;
    }
    function renderData() {
      const info = config.renderSavedComparison
        ? `${t("consentInfo")} ${t("comparisonStorage")}`
        : t("consentInfo");
      data.replaceChildren(node("h2", "", t("memory")), node("p", "mini-meta", info));
      data.append(
        button(conversation?.einwilligungAm ? "revoke" : "consent", () =>
          guarded(async (stamp) => {
            const target = await ensureConversation();
            if (stamp !== generation || !target || target !== conversation) return;
            const response = await request(`${conversationPath()}/einwilligung`, "PUT", {
              erteilt: !target.einwilligungAm,
            });
            if (stamp !== generation || target !== conversation) return;
            conversation = response.gespraech;
            renderData();
          }),
        ),
      );
      if (conversation)
        data.append(
          button("erase", () => {
            if (!root.confirm(t("eraseConfirm"))) return;
            void guarded(async (stamp) => {
              await request(conversationPath(), "DELETE");
              if (stamp !== generation) return;
              conversation = null;
              beforeTurn = Number.POSITIVE_INFINITY;
              feedWindow = null;
              renderFeed();
              renderData();
            });
          }),
        );
      const languages = node("div", "mini-row");
      languages.append(node("span", "", t("language")));
      for (const lang of ["de", "en", "nl"]) {
        const el = node("button", "", { de: "Deutsch", en: "English", nl: "Nederlands" }[lang]);
        el.type = "button";
        el.setAttribute("aria-pressed", String(locale === lang));
        el.addEventListener("click", () => {
          if (config.setLanguage) config.setLanguage(lang);
          else {
            userLanguage = lang;
            try {
              root.localStorage.setItem("kw.sprache", lang);
            } catch {
              // The selection still applies in this pane.
            }
            setLanguage(lang);
          }
        });
        languages.append(el);
      }
      data.append(languages);
      const theme = node("select");
      theme.setAttribute("aria-label", t("display"));
      for (const value of ["palette", "system", "light", "dark"]) {
        const option = node("option", "", t(value));
        option.value = value;
        theme.append(option);
      }
      theme.value = doc.documentElement.dataset.wordTheme || "palette";
      theme.addEventListener("change", () => {
        doc.documentElement.dataset.wordTheme = theme.value;
        root.dispatchEvent(new root.Event("kw-office-darstellung"));
      });
      data.append(theme);
    }
    function renderNew() {
      const el = room("new");
      el.replaceChildren(node("p", "", t("newInfo")));
      const start = button("start", () =>
        guarded(async (stamp) => {
          start.disabled = true;
          try {
            await writeQueue;
            if (stamp !== generation) return;
            const result = await request(`${base}/gespraeche`, "POST", {
              objektbezug: reference(),
            });
            if (stamp !== generation) return;
            conversation = result.gespraech;
            beforeTurn = Number.POSITIVE_INFINITY;
            feedWindow = null;
            config.reset?.();
            renderFeed();
            show("home");
          } finally {
            start.disabled = false;
          }
        }),
      );
      start.disabled = active.has("frage");
      el.append(
        start,
        button("cancel", () => show("home")),
      );
    }
    function setLanguage(value) {
      locale = Object.hasOwn(TEXT, value) ? value : "de";
      doc.documentElement.lang = locale;
      for (const el of shell.querySelectorAll("[data-mini-text]"))
        el.textContent = t(el.dataset.miniText);
      for (const el of shell.querySelectorAll("[data-mini-label]"))
        el.setAttribute("aria-label", t(el.dataset.miniLabel));
      menu.setAttribute("aria-label", t("menu"));
      if (page === "new") renderNew();
      renderFeed();
      renderData();
      paint();
    }
    async function refreshProfile() {
      if (!account) return;
      return guarded(async (stamp) => {
        const data = await request("/api/me/assistenz");
        if (stamp !== generation) return;
        profile = data.profil;
        const id = profile?.avatar || "original";
        if (AVATARS.includes(id))
          avatar.src =
            id === "original"
              ? "/klara/klara-avatar-v1.png"
              : `/assistenz/erstauswahl-v1/${id}.png`;
        else avatar.removeAttribute("src");
        avatar.hidden = !AVATARS.includes(id);
        renderFeed();
        if (page === "history") renderHistory();
        paint();
      });
    }
    let articleRequest = 0;
    function clearArticles() {
      articleRequest++;
      articleList.hidden = true;
      articleList.replaceChildren();
    }
    async function searchArticles(topic) {
      clearArticles();
      const current = articleRequest;
      if (!account) return;
      articleList.hidden = false;
      articleList.textContent = t("loading");
      try {
        const [result, people] = await Promise.all([
          request("/api/ask", "POST", { mode: "retrieval-only", scope: "article-links", topic }),
          request("/api/directory").catch(() => []),
        ]);
        if (current !== articleRequest) return;
        if (!Array.isArray(result?.articles)) throw new Error("Missing articles");
        const names = new Map((Array.isArray(people) ? people : []).map((p) => [p.id, p.name]));
        const heading = node(
          "h2",
          "",
          [t("articles"), topic, `(${result.articles.length})`].filter(Boolean).join(" · "),
        );
        articleList.replaceChildren(heading);
        const list = node("ul");
        for (const article of result.articles) {
          const item = node("li");
          const link = node("a", "", article.title);
          link.href = config.sourceHref(article.id);
          link.target = "_blank";
          link.rel = "noopener noreferrer";
          const author = names.get(article.author) || article.author;
          item.append(
            link,
            node(
              "small",
              "mini-meta",
              `${author ? `${t("sourceAuthor")}: ${author}` : t("sourceAuthorUnknown")} · v${article.version}`,
            ),
          );
          list.append(item);
        }
        articleList.append(result.articles.length ? list : node("p", "", t("noArticles")));
        articleList.scrollIntoView?.({ block: "nearest" });
      } catch {
        if (current === articleRequest) articleList.textContent = t("error");
      }
    }
    async function setAccount(user) {
      const id = user?.id || user?.user?.id || null;
      if (id === account) return;
      clearArticles();
      for (const row of active.values()) row.remove();
      active.clear();
      if (account !== null) {
        config.onAccountChange?.();
        if (page === "history") page = "home";
      }
      generation++;
      readFailed = false;
      lastComparison.clear();
      account = id;
      root.dispatchEvent(new root.Event("kw-office-kontowechsel"));
      conversation = null;
      initialConversation = null;
      writeQueue = Promise.resolve();
      profile = null;
      beforeTurn = Number.POSITIVE_INFINITY;
      feedWindow = null;
      for (const key of [
        "history",
        "teamAssistants",
        "notes",
        "tasks",
        "reminders",
        "overview",
        "ki",
        "profile",
        "new",
      ]) {
        const room = rooms.get(key);
        if (room) {
          delete room.dataset.miniDraft;
          room.replaceChildren(node("p", "mini-meta", account ? t("loading") : t("login")));
        }
      }
      renderFeed();
      renderData();
      paint();
      if (!account) return;
      const loading = loadConversation(false);
      initialConversation = loading;
      void loading.finally(() => {
        if (initialConversation === loading) initialConversation = null;
      });
      void refreshProfile();
    }
    function turn(text, language) {
      clearArticles();
      beforeTurn = conversation?.nachrichten?.length ?? Number.POSITIVE_INFINITY;
      renderFeed();
      const snapshot = {
        generation,
        feedWindow,
        id: null,
        consent: null,
        reference: reference(),
        text,
        language: Object.hasOwn(TEXT, language) ? language : locale,
        saved: false,
      };
      // Bind even a fast first question to the consent that was already in force when it was asked.
      // The answer can be shown while that account's initial history request is still in flight.
      const target = conversation || initialConversation;
      if (account && target) {
        writeQueue = writeQueue
          .catch(() => {})
          .then(async () => {
            const atStart = await target;
            if (snapshot.generation !== generation) return;
            if (
              !atStart?.einwilligungAm ||
              atStart.id !== conversation?.id ||
              atStart.einwilligungAm !== conversation.einwilligungAm
            )
              return;
            snapshot.id = atStart.id;
            snapshot.consent = atStart.einwilligungAm;
            if (beforeTurn === Number.POSITIVE_INFINITY) beforeTurn = atStart.nachrichten.length;
            const path = `${base}/gespraeche/${encodeURIComponent(snapshot.id)}`;
            const posted = await request(`${path}/nachrichten`, "POST", {
              von: "du",
              modus: "frage",
              text,
              objektbezug: snapshot.reference,
            });
            if (snapshot.generation !== generation) return;
            if (snapshot.feedWindow && !snapshot.feedWindow.firstMessage)
              snapshot.feedWindow.firstMessage = posted.nachricht?.id;
            await request(`${path}/schritt`, "PUT", {
              art: "frage",
              text,
              objektbezug: snapshot.reference,
              stand: "laeuft",
            });
            snapshot.saved = true;
          })
          .catch(() => {
            if (snapshot.generation === generation && snapshot.feedWindow === feedWindow)
              notify(t("storageError"));
          });
      }
      return snapshot;
    }
    function answer(snapshot, result) {
      if (!snapshot || snapshot.generation !== generation) return Promise.resolve();
      writeQueue = writeQueue
        .then(async () => {
          if (
            !snapshot.saved ||
            snapshot.generation !== generation ||
            snapshot.id !== conversation?.id ||
            snapshot.consent !== conversation.einwilligungAm
          )
            return;
          const path = `${base}/gespraeche/${encodeURIComponent(snapshot.id)}`;
          if (result.answerId) {
            const open = result.kind === "gap";
            await request(`${path}/nachrichten`, "POST", {
              von: "klara",
              modus: !open && result.aiGenerated ? "ki" : "ohne_ki",
              text: open ? TEXT[snapshot.language].noEvidence : result.answer || "",
              objektbezug: snapshot.reference,
              antwortId: result.answerId,
              quellen: open ? [] : result.sources || [],
              ...(result.direktvergleich &&
              !result.abgeschnitten &&
              result.lage !== "belegt_mit_konflikt" &&
              !result.konflikte?.length
                ? { wordPruefsatz: result.direktvergleich.dokument }
                : {}),
              ...(open ? { lesesprache: snapshot.language } : {}),
              ...(open && result.lueckeId ? { lueckeId: result.lueckeId } : {}),
            });
          }
          const data = await request(`${path}/schritt`, "PUT", {
            art: "frage",
            text: snapshot.text,
            objektbezug: snapshot.reference,
            stand: result.stopped
              ? "abgebrochen"
              : result.answerId
                ? "beantwortet"
                : "fehlgeschlagen",
          });
          if (snapshot.generation !== generation) return;
          conversation = data.gespraech;
          renderFeed();
          if (page === "history") renderHistory();
          if (!result.answerId && !result.stopped && snapshot.feedWindow === feedWindow)
            notify(t("storageError"));
        })
        .catch(() => {
          if (snapshot.generation === generation && snapshot.feedWindow === feedWindow)
            notify(t("storageError"));
        });
      return writeQueue;
    }
    function activity(id, label, stop) {
      const old = active.get(id);
      old?.remove();
      active.delete(id);
      if (stop) {
        const row = node("div", "mini-active-row");
        const description = node("span", "", label);
        if (id === "frage") description.dataset.miniText = "working";
        row.append(description, button("stop", stop));
        active.set(id, row);
        ongoing.prepend(row);
      }
      paint();
    }
    function read(text) {
      config.read?.(text);
    }
    if (latest) {
      let sleeping = false;
      function suspend() {
        sleeping = true;
        viewport.classList.add("mini-rechecking");
      }
      function resume() {
        if (!sleeping || doc.hidden) return;
        sleeping = false;
        const fresh = (async () => {
          await config.refreshAccount();
          if (initialConversation) await initialConversation;
          else if (account) await loadConversation(false, true);
        })();
        resumeRead = fresh;
        fresh.finally(() => {
          if (!sleeping && resumeRead === fresh) {
            resumeRead = null;
            viewport.classList.remove("mini-rechecking");
          }
        });
      }
      doc.addEventListener("visibilitychange", () => {
        if (doc.hidden) suspend();
        else resume();
      });
      root.addEventListener("pagehide", suspend);
      root.addEventListener("pageshow", resume);
    }
    root.addEventListener("pagehide", () => {
      clearArticles();
      observer.disconnect();
      for (const stop of config.onPageHide || []) stop();
    });
    if (!config.read) functions.append(node("p", "mini-meta", t("noSpeech")));
    const ui = {
      t,
      searchArticles,
      clearArticles,
      button,
      node,
      room,
      show,
      paint,
      legacy,
      reveal,
      revealComparison,
      notify,
      request,
      guarded,
      setAccount,
      setLanguage,
      turn,
      answer,
      activity,
      reference,
      read,
      refreshProfile,
      ensureConversation,
      get conversationId() {
        return conversation?.id || null;
      },
      get pendingConversationRead() {
        return resumeRead;
      },
      isToolPage: () => page.startsWith("tool-"),
      get account() {
        return account;
      },
      get wordRueckrufGemerkt() {
        return profile?.wordRueckrufGemerkt === true;
      },
      get generation() {
        return generation;
      },
      get locale() {
        return locale;
      },
    };
    root.KlarwerkWordFunktionen?.attach(ui, functions, settings);
    setLanguage(locale);
    if (!config.language) {
      root.Office?.onReady?.(() => {
        if (!userLanguage && locale !== hostLanguage()) setLanguage(hostLanguage());
      });
    }
    return ui;
  }
  root.KlarwerkWordMinimal = { create };
})(typeof window === "undefined" ? globalThis : window);

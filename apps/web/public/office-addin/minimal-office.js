/* Derselbe UI-MIN-Kern; alle Office-Wirkungen bleiben im vorhandenen Hostkern/Panel. */
(() => {
  const panel = window.klaraOfficeFenster;
  if (!panel || !window.KlarwerkWordMinimal) return;
  const el = (id) => document.getElementById(id);
  const home = document.createElement("section");
  home.id = "office-conversation";
  const composer = el("frage-block");
  composer.before(home);
  for (const id of ["antwort", "frage-meldung", "folienbild-ergebnis"]) home.append(el(id));
  const ui = window.KlarwerkWordMinimal.create({
    header: "klara-figur",
    home: "office-conversation",
    homeExtras: ["anmeldung-block"],
    composer: "frage-block",
    input: el("frage-text"),
    settings: ["zustimmung"],
    help: ["anleitung"],
    contextDetails: ["host-block", "ki-zeile"],
    tools: [
      { key: "selection", ids: ["kontext-block"] },
      { key: "use", ids: ["rueckgabe-block"] },
      { key: "provenance", ids: ["herkunft-block"] },
    ],
    hostName: () =>
      panel.zustand.host === "excel"
        ? "Excel"
        : panel.zustand.host === "powerpoint"
          ? "PowerPoint"
          : "Office",
    sourceHref: (id) => `/wissen/${encodeURIComponent(id)}`,
    request: (path, method, body) =>
      panel
        .abruf(path, {
          method,
          ...(body === undefined
            ? {}
            : {
                headers: {
                  ...(path.startsWith("/api/office/teamassistenten/")
                    ? panel.sitzungsKoepfe()
                    : {}),
                  "content-type": "application/json",
                },
                body: JSON.stringify(body),
              }),
        })
        .then(async (res) => ({
          status: res.status,
          json: await res.json().catch(() => null),
          version: res.headers.get("x-kw-available-version"),
        })),
    contextText: () => {
      const z = panel.zustand;
      if (!z.kontext) return null;
      const lang = document.documentElement.lang;
      if (z.host !== "powerpoint" || (lang !== "en" && lang !== "nl"))
        return el("kontext-zeile").textContent;
      const slides = z.kontext.folien.map((f) =>
        `${lang === "en" ? "Slide" : "Dia"} ${f.nummer || ""}`.trim(),
      );
      const forms = z.kontext.formen;
      const shape =
        forms.length === 1
          ? forms[0].name
          : forms.length
            ? `${forms.length} ${lang === "en" ? "shapes" : "vormen"}`
            : "";
      return ["PowerPoint", z.kontext.praesentation, slides.join(", "), shape]
        .filter(Boolean)
        .join(" · ");
    },
    paint: () => {
      window.KlaraFolienbild?.paint();
      const account = el("anmeldung-block");
      const destination = panel.zustand.angemeldet ? el("mini-page-settings") : home.parentNode;
      if (destination && account.parentNode !== destination) destination.append(account);
      const source = document.querySelector('[data-mini-tool="provenance"]');
      if (source) {
        source.disabled = panel.zustand.host !== "powerpoint";
        source.title = source.disabled ? "PowerPoint" : "";
      }
    },
    reset: () => window.KlaraFolienbild?.reset(),
    onAccountChange: () => {
      window.KlaraFolienbild?.reset();
      panel.frageAbbrechen();
    },
    onPageHide: [
      () => {
        window.KlaraFolienbild?.reset();
        panel.frageAbbrechen();
      },
    ],
  });
  window.kwOfficeUi = ui;
  panel.anmeldungPruefen();
})();

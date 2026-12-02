// The dialog belongs to this Word task pane. Its only message requests navigation back.
function wordQuellfenster(link, sprache, darfZurueck, zurueck, meldeFehler) {
  if (!window.Office?.context?.ui?.displayDialogAsync || !darfZurueck()) return;
  let offen = false;
  let extern = false;
  link.addEventListener("click", (event) => {
    if (
      extern ||
      event.defaultPrevented ||
      event.button !== 0 ||
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey ||
      event.altKey ||
      !darfZurueck()
    )
      return;
    event.preventDefault();
    if (offen) return;
    const quelle = new URL(link.href);
    if (quelle.origin !== location.origin || !quelle.pathname.startsWith("/wissen/")) return;
    const ziel = new URL("/word-addin/quellrueckkehr.html", location.origin);
    ziel.search = quelle.search;
    ziel.searchParams.set("ko", decodeURIComponent(quelle.pathname.slice("/wissen/".length)));
    ziel.searchParams.set("von", "word");
    ziel.searchParams.set("lang", sprache);
    ziel.hash = quelle.hash;
    const fehler = () => {
      offen = false;
      extern = true;
      if (darfZurueck()) meldeFehler();
    };
    offen = true;
    try {
      Office.context.ui.displayDialogAsync(
        ziel.href,
        { height: 78, width: 58, displayInIframe: false },
        (result) => {
          if (result.status !== Office.AsyncResultStatus.Succeeded || !result.value) {
            fehler();
            return;
          }
          const dialog = result.value;
          if (!darfZurueck()) {
            offen = false;
            dialog.close();
            return;
          }
          let erledigt = false;
          const ende = (schliessen) => {
            if (erledigt) return;
            erledigt = true;
            offen = false;
            if (schliessen) dialog.close();
            if (darfZurueck()) zurueck();
          };
          dialog.addEventHandler(Office.EventType.DialogMessageReceived, (arg) => {
            if (
              arg.message === "klarwerk.word.quelle.zurueck" &&
              (!arg.origin || arg.origin === location.origin)
            )
              ende(true);
          });
          dialog.addEventHandler(Office.EventType.DialogEventReceived, (arg) => {
            if (Number(arg.error) === 12006) ende(false);
            else if (!erledigt) {
              erledigt = true;
              fehler();
            }
          });
        },
      );
    } catch {
      fehler();
    }
  });
}

// Older source receipts carry either a directory ID or a source's literal byline in "autor".
// Keep a readable byline; unresolved identifiers must never be shown as people's names.
function wordQuellautorName(wert, konto) {
  if (konto) return typeof konto.name === "string" ? konto.name.trim() || null : null;
  if (typeof wert !== "string") return null;
  const name = wert.trim();
  return /^\p{L}[\p{L}\p{M}.'’\p{Pd}]*(?:[ \u00a0]+\p{L}[\p{L}\p{M}.'’\p{Pd}]*)+$/u.test(name)
    ? name
    : null;
}

async function wordQuellfreigaben(fassungen) {
  async function lade(pfad) {
    const antwort = await fetch(pfad, { credentials: "include", cache: "no-store" });
    if (!antwort.ok) return null;
    return antwort.json();
  }
  const verzeichnis = lade("/api/directory").catch(() => null);
  return Promise.all(
    fassungen.map(async ({ id, fassung }) => {
      const beleg = await lade(`/api/kos/${encodeURIComponent(id)}?belegfassung=${fassung}`).catch(
        () => null,
      );
      if (beleg?.id !== id || beleg.fassung !== fassung) return null;
      const personen = await verzeichnis;
      const person =
        Array.isArray(personen) && personen.find((p) => p?.id === beleg.freigegebenVon);
      const autor = Array.isArray(personen) && personen.find((p) => p?.id === beleg.autor);
      return {
        id,
        fassung,
        autor: wordQuellautorName(beleg.autor, autor),
        titel: beleg.titel,
        demoSeed: beleg.demoSeed === true,
        person: beleg.freigegebenVonName ?? (typeof person?.name === "string" ? person.name : null),
      };
    }),
  );
}

/** Resolve one rendered set of references against the versions actually cited. */
async function wordZeigeQuellenautoren(zeilen, t) {
  const gebunden = zeilen.filter((z) => Number.isSafeInteger(z.fassung) && z.fassung > 0);
  if (!gebunden.length) return;
  const belege = await wordQuellfreigaben(gebunden);
  for (const [i, zeile] of gebunden.entries()) {
    if (!zeile.element.isConnected) continue;
    const beleg = belege[i];
    if (beleg)
      zeile.element.textContent = beleg.autor
        ? ` · ${t("sourceAuthor")}: ${beleg.autor}`
        : ` · ${t("sourceAuthorUnknown")}`;
  }
}

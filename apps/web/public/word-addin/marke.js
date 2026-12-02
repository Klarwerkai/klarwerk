// Gemeinsame Firmen-CI und Farbwelt der Office-Aufgabenfenster und ihrer Dialoge.
"use strict";

    // ============================================================================================
    // KW-MARKE-START — DIE FIRMEN-CI DER VORFUEHRUNG (JOB 3512).
    // ============================================================================================
    var KW_MARKE_PFAD = "/api/branding";
    var KW_MARKE_ABSTAND_MS = 60000;
    /** Der Abtoenungsfaktor der texttragenden Markentoene — 0.8, wie in `styles/marke.css`. */
    var KW_MARKE_ABTOENUNG = 0.8;
    /** Die Deckung des Knopfscheins. Sie ist der Bestandswert, nur die Farbe wandert mit. */
    var KW_MARKE_SCHEIN = 0.45;
    /**
     * Der Alternativtext JE PROFIL. Er steht hier und NICHT im Woerterbuch: „Advisor ICT solutions
     * logo" ist der Alternativtext der Originaldatei (Auftragsgrundlage), also eine Eigenschaft des
     * Bildes und keine Uebersetzung — und als Zuordnung, damit ein zweites Profil ihn nicht erbt.
     */
    var KW_MARKE_ALT = { advisor: "Advisor ICT solutions logo" };
    /** Genau die Stellen, die die Marke belegt. Ausschalten heisst: diese fuenf wieder freigeben. */
    var KW_MARKE_TOKEN = ["--brand", "--brand-deep", "--brand-text", "--ink", "--shadow-primary"];
    /** Das zuletzt AUFGETRAGENE Aussehen (Kennung, s. u.); `null` = es wurde noch nichts gesetzt. */
    var kwMarkeAussehen = null;
    var kwMarkeLetzterAbruf = Number.NEGATIVE_INFINITY;
    var kwMarkeLaeuft = false;
    var kwMarkeGeneration = 0;
    var kwMarkeVerlassen = false;
    var kwMarkeSystem = typeof window !== "undefined" && typeof window.matchMedia === "function"
      ? window.matchMedia("(prefers-color-scheme: dark)") : null;

    function kwMarkeFarbwelt(stand) {
      var wahl = stand.farbwelt;
      return ["fjord", "kupfer", "iris", "bluetenpapier", "kobalt"].indexOf(wahl) !== -1 ? wahl : "fjord";
    }

    function kwMarkeHelligkeit() {
      var html = document.documentElement;
      var wahl = html.getAttribute("data-word-theme");
      var farbweltDunkel = html.getAttribute("data-farbwelt") === "kobalt";
      var dunkel = wahl === "system" ? Boolean(kwMarkeSystem && kwMarkeSystem.matches)
        : wahl === "dark" || (wahl !== "light" && farbweltDunkel);
      html.setAttribute("data-word-scheme", dunkel ? "dark" : "light");
    }

    /** Die drei Kanaele eines 6-stelligen Hexwerts — oder `null`, wenn es keiner ist. */
    function kwMarkeKanaele(hex) {
      var treffer = /^#([0-9a-fA-F]{6})$/.exec(String(hex === undefined || hex === null ? "" : hex).trim());
      if (!treffer) { return null; }
      return [
        parseInt(treffer[1].slice(0, 2), 16),
        parseInt(treffer[1].slice(2, 4), 16),
        parseInt(treffer[1].slice(4, 6), 16)
      ];
    }

    /** Kanaele mit einem Faktor multipliziert, wieder als Hexwert (Faktor 1 = nur normalisiert). */
    function kwMarkeAbgetoent(kanaele, faktor) {
      var teile = [];
      for (var i = 0; i < 3; i += 1) {
        var wert = Math.round(kanaele[i] * faktor);
        wert = wert < 0 ? 0 : (wert > 255 ? 255 : wert);
        teile.push((wert < 16 ? "0" : "") + wert.toString(16));
      }
      return "#" + teile.join("");
    }

    /**
     * Traegt dieser Stand wirklich eine anzeigbare Marke?
     *
     * Der Server loest das schon auf (`brandingAntwort`: die Marke haengt an Profil UND Schalter) —
     * diese Flaeche verlaesst sich aber nicht darauf. Fehlt eine der Voraussetzungen oder ist ein
     * Farbwert unlesbar, gilt „keine Firmen-CI" und nicht „Firmen-CI mit halben Werten".
     */
    function kwMarkeGueltig(stand) {
      if (!stand || typeof stand !== "object" || stand.aktiv !== true) { return false; }
      if (typeof stand.profil !== "string" || !stand.profil) { return false; }
      var marke = stand.marke;
      if (!marke || typeof marke !== "object" || !marke.farben) { return false; }
      if (typeof marke.logo !== "string" || !marke.logo) { return false; }
      return !!(kwMarkeKanaele(marke.farben.primaer) && kwMarkeKanaele(marke.farben.schrift));
    }

    /** Den Stand auf die Flaeche schreiben — oder sie vollstaendig zurueckgeben. */
    function kwMarkeAnwenden(stand) {
      var wurzel = document.documentElement.style;
      document.documentElement.setAttribute("data-farbwelt", kwMarkeFarbwelt(stand));
      kwMarkeHelligkeit();
      var bild = document.getElementById("kw-marke-logo");
      if (!kwMarkeGueltig(stand)) {
        document.documentElement.removeAttribute("data-office-brand");
        for (var i = 0; i < KW_MARKE_TOKEN.length; i += 1) {
          wurzel.removeProperty(KW_MARKE_TOKEN[i]);
        }
        if (bild) {
          bild.className = "hidden";
          // Kein `src = ""`: das waere ein Abruf auf die eigene Adresse, kein leeres Bild.
          bild.removeAttribute("src");
          bild.setAttribute("alt", "");
        }
        return;
      }
      document.documentElement.setAttribute("data-office-brand", stand.profil);
      var primaer = kwMarkeKanaele(stand.marke.farben.primaer);
      var schrift = kwMarkeKanaele(stand.marke.farben.schrift);
      var tief = kwMarkeAbgetoent(primaer, KW_MARKE_ABTOENUNG);
      wurzel.setProperty("--brand", kwMarkeAbgetoent(primaer, 1));
      wurzel.setProperty("--brand-deep", tief);
      wurzel.setProperty("--brand-text", tief);
      wurzel.setProperty("--ink", kwMarkeAbgetoent(schrift, 1));
      wurzel.setProperty(
        "--shadow-primary",
        "0 2px 10px -2px rgba(" + primaer[0] + ", " + primaer[1] + ", " + primaer[2] + ", " + KW_MARKE_SCHEIN + ")"
      );
      if (bild) {
        bild.setAttribute("src", stand.marke.logo);
        bild.setAttribute("alt", KW_MARKE_ALT[stand.profil] || stand.marke.name || "");
        bild.className = "";
      }
    }

    /**
     * Was dieser Stand SICHTBAR traegt — die Kennung des Aussehens, nicht die des Zaehlers.
     *
     * Verglichen wird genau das, was `kwMarkeAnwenden` schreibt: Profil, die beiden Markenfarben
     * und die Logoadresse. Zwei Staende mit derselben Kennung sehen zeichengleich aus; ein zweiter
     * Auftrag waere dann Arbeit ohne Wirkung.
     */
    function kwMarkeKennung(stand) {
      if (!kwMarkeGueltig(stand)) { return kwMarkeFarbwelt(stand) + "|aus"; }
      return [
        kwMarkeFarbwelt(stand),
        stand.profil,
        stand.marke.farben.primaer,
        stand.marke.farben.schrift,
        stand.marke.logo
      ].join("|");
    }

    /**
     * Einen eingetroffenen Stand pruefen und uebernehmen — AM AUSSEHEN, NICHT AM ZAEHLER.
     *
     * FRUEHER STAND HIER „nur vorwaerts": `version <= meine` wurde verworfen. Das war falsch, und
     * zwar an der Stelle, an der es weh tut. `version` gilt laut Vertrag (JOB 3510, Rueckgabe
     * Runde 3) NUR INNERHALB EINES PROZESSLAUFS: die Wahl liegt im Speicher, nach einem
     * Serverneustart beginnt der Zaehler wieder bei 0. Ein offenes Aufgabenfenster, das vorher
     * `version 9` gesehen hat, haette danach JEDE weitere Schaltung verworfen — es waere blau
     * geblieben, waehrend der Server laengst „aus" sagt. Der Vertrag schreibt darum ausdruecklich
     * „auf Version UNGLEICH meiner pruefen, nicht auf groesser als meine".
     *
     * Hier wird noch eine Stufe strenger verglichen, naemlich am AUSSEHEN: auch „ungleich" traegt
     * nach einem Neustart nicht sicher, weil derselbe Zaehlerstand dann einen ANDEREN Stand
     * bezeichnen kann (v2 vor dem Neustart „an", v2 danach „aus"). Die Kennung kann das nicht
     * verwechseln — sie ist aus den angezeigten Werten selbst gebildet.
     *
     * Und das Ueberholen, gegen das der Zaehler einmal antreten sollte? Dagegen steht `kwMarkeLaeuft`:
     * es ist baulich immer nur EIN Abruf offen (gemessen in W8), also kann keine aeltere Antwort
     * eine neuere ueberholen. Der Zaehler hat diesen Schutz nie geleistet, er hat nur den
     * Neustartfall zerstoert.
     *
     * `version` bleibt trotzdem gelesen — aber als VERTRAGSMERKMAL: eine 200er-Antwort ohne
     * numerische `version` ist keine Auskunft ueber die Marke, sondern Unsinn auf der Leitung. Sie
     * wird verworfen, und der zuletzt bekannte Look bleibt stehen (LEHREN §7).
     */
    function kwMarkeUebernehmen(stand) {
      if (!stand || typeof stand !== "object" || typeof stand.version !== "number") { return; }
      var kennung = kwMarkeKennung(stand);
      if (kennung === kwMarkeAussehen) { return; }
      kwMarkeAussehen = kennung;
      kwMarkeAnwenden(stand);
    }

    /** Einmal nachsehen. Gedrosselt ueber ALLE Anlaesse zusammen, nie zwei Abrufe gleichzeitig. */
    function kwMarkeHolen(erzwingen) {
      if (kwMarkeLaeuft || typeof fetch !== "function") { return; }
      var jetzt = Date.now();
      if (!erzwingen && jetzt - kwMarkeLetzterAbruf < KW_MARKE_ABSTAND_MS) { return; }
      kwMarkeLaeuft = true;
      kwMarkeLetzterAbruf = jetzt;
      var generation = kwMarkeGeneration;
      var fertig = function () {
        kwMarkeLaeuft = false;
        if (generation !== kwMarkeGeneration) { kwMarkeHolen(true); }
      };
      fetch(KW_MARKE_PFAD, { credentials: "include", cache: "no-store" })
        .then(function (antwort) { return antwort && antwort.ok ? antwort.json() : null; })
        .then(function (stand) {
          if (generation === kwMarkeGeneration) { kwMarkeUebernehmen(stand); }
        }).then(fertig, fertig);
    }

    /** Die naechste Frist stellen — immer genau eine offene, gestellt NACH dem letzten Blick. */
    function kwMarkeFristStellen() {
      setTimeout(function () {
        kwMarkeHolen(false);
        kwMarkeFristStellen();
      }, KW_MARKE_ABSTAND_MS);
    }

    function kwMarkeZurueck() {
      var frisch = kwMarkeVerlassen;
      kwMarkeVerlassen = false;
      if (frisch) { kwMarkeGeneration += 1; }
      kwMarkeHolen(frisch);
    }

    if (typeof document !== "undefined" &&
        (document.getElementById("kw-marke-logo") || document.documentElement.hasAttribute("data-farbwelt"))) {
      kwMarkeHelligkeit();
      document.addEventListener("visibilitychange", function () {
        if (document.hidden) { kwMarkeVerlassen = true; }
        else { kwMarkeZurueck(); }
      });
      if (typeof window !== "undefined" && window.addEventListener) {
        window.addEventListener("blur", function () { kwMarkeVerlassen = true; });
        window.addEventListener("focus", kwMarkeZurueck);
        window.addEventListener("kw-office-kontowechsel", function () {
          kwMarkeGeneration += 1;
          kwMarkeHolen(true);
        });
        window.addEventListener("kw-office-darstellung", kwMarkeHelligkeit);
        if (kwMarkeSystem && kwMarkeSystem.addEventListener) {
          kwMarkeSystem.addEventListener("change", kwMarkeHelligkeit);
        }
      }
      if (typeof setTimeout === "function") { kwMarkeFristStellen(); }
      kwMarkeHolen(true);
    }
    // KW-MARKE-END

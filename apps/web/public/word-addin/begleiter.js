// ================================================================================================
// KLARA · BEGLEITAPP — DER BLOCK KW-BEGLEITER: DIESES WORD-FENSTER ALS OFFICE-ADAPTER.
// ================================================================================================
//
// AUFTRAG `produkt:20261010:klara-office-mac-maskottchen` (KLARA-OFFICE-02): Die frei bewegliche
// Begleitapp auf dem Mac (`apps/desktop/klara-begleiter`) bekommt ihren Office-Kontext
// AUSSCHLIESSLICH von hier — nie aus Bildschirmbildern, Fenstertiteln oder Bedienungshilfen.
// Office liefert Host, Hostfassung, Dokumentadresse und Auswahl; dieser Block reicht genau das an
// die eigene Klarwerk-Instanz weiter (`/api/me/klara/begleiter/*`, Kanal `klara-begleiter.ts`), und
// die Begleitapp liest es dort unter derselben Anmeldung.
//
// WAS DER BLOCK TUT, und wann:
//   · Erst per Klick im Hauptpanel oder in den Einstellungen. Beide bedienen dieselbe Verbindung.
//     Bei jedem Laden des Fensters ist sie aus; die Wahl wird nirgends gespeichert.
//   · EINGESCHALTET meldet er dieses Fenster an (Host, Fassung, Dokumentkennung, Dateiname) und
//     danach alle zwei Sekunden: die aktuelle Markierung (höchstens 4.000 Zeichen, dazu die volle
//     Länge) sowie bei erlaubtem Mitlesen die Prüfpassage (bis 2.000 Zeichen) mit Auswahlstand.
//     Die Dokumentadresse bleibt in Word; gesendet werden ihre SHA-256-Prüfsumme und der Dateiname.
//   · AKTIONEN der Begleitapp kommen als Antwort auf die Meldung zurück und werden HIER ausgeführt:
//       - „einfuegen": der Text kommt HINTER den bestätigten, verfolgten Office-Bereich — nur,
//         wenn seither keine Auswahländerung kam (auch nicht bei gleichem Text), die Markierung
//         noch genau dieser Bereich ist und sein Text gleich blieb; sonst wird abgelehnt.
//       - „frage": die Frage geht in das Fragefeld DIESES Fensters und über dessen eigenen,
//         gebundenen Frageweg (Sitzung, Einwilligung, Rechte, Markierungsregeln unverändert). Was
//         das Fenster als Antwort oder Fehler zeigt, geht als Ergebnis zurück.
//   · AUSGESCHALTET, beim Schließen des Fensters und beim Abmelden meldet er sich ab.
//
// WARUM EINE EIGENE DATEI: dieselbe Bauform wie `begriffe.js` und `anleitung.js` — `taskpane.js`
// ist in seiner Grösse bewacht (`tests/klara-zerlegung/schnittflaechen.test.ts` B3). Klassisches
// Skript, ES5 wie das Fenster, auf der Ignorierliste von Biome, im KOPF von `taskpane.html`
// geladen; es schliesst sich erst bei `DOMContentLoaded` an. Das Markup (eine Einstellungszeile)
// baut der Block selbst. Er liest die Globale `lang` des Fensters und ruft `fetch` erst beim
// Abruf — so trägt jeder Aufruf den Zugangsschlüssel des Fensters (Word im Web). Ohne Anmeldung
// antwortet der Server 401; die Zeile sagt dann „Bitte zuerst bei Klarwerk anmelden".
//
// DATENFLUSS (ausgewiesen): Nur bei eingeschaltetem Schalter gehen Host, Hostfassung, Dateiname,
// Prüfsumme der Dokumentadresse, Markierung und freigegebene Prüfpassage an DIESELBE Klarwerk-Instanz, unter dem eigenen
// Konto, in den Arbeitsspeicher des Servers (nichts davon wird gespeichert oder protokolliert).
// Kein Modell, kein externer Dienst. In das Dokument geschrieben wird nur auf eine Aktion aus der
// Begleitapp, und nur hinter die unveränderte Markierung.
// ================================================================================================
"use strict";

    // KW-BEGLEITER-START
    var BEGLEITER_TEXTE = {
      de: {
        titel: "Mit Begleitapp verbinden",
        verbinden: "Klara-App verbinden",
        trennen: "Trennen",
        kurzVerbunden: "Klara-App verbunden",
        hinweis: "Teilt Host, Dateiname und Markierung (bis 4.000 Zeichen) mit der Begleitapp auf deinem Konto. Bei aktivem Mitlesen sieht sie auch die Prüfpassage am Cursor (bis 2.000 Zeichen).",
        aus: "Nicht verbunden.",
        verbindet: "Verbindet …",
        verbunden: "Verbunden · Begleitapp sieht dieses Fenster.",
        getrennt: "Verbindung unterbrochen — wird erneut versucht.",
        anmeldung: "Bitte zuerst bei Klarwerk anmelden.",
        keinOffice: "Ohne Word-Dokument gibt es nichts zu teilen.",
        frageAbgebrochen: "In der Begleitapp gestoppt."
      },
      en: {
        titel: "Connect companion app",
        verbinden: "Connect Klara app",
        trennen: "Disconnect",
        kurzVerbunden: "Klara app connected",
        hinweis: "Shares the host, file name and selection (up to 4,000 characters) with the companion app on your account. When reading is enabled it also shows the passage at the cursor (up to 2,000 characters).",
        aus: "Not connected.",
        verbindet: "Connecting …",
        verbunden: "Connected · the companion app sees this window.",
        getrennt: "Connection interrupted — retrying.",
        anmeldung: "Please sign in to Klarwerk first.",
        keinOffice: "Without a Word document there is nothing to share.",
        frageAbgebrochen: "Stopped in the companion app."
      },
      nl: {
        titel: "Verbinden met begeleider-app",
        verbinden: "Klara-app verbinden",
        trennen: "Verbinding verbreken",
        kurzVerbunden: "Klara-app verbonden",
        hinweis: "Deelt de host, bestandsnaam en selectie (maximaal 4.000 tekens) met de begeleider-app op je account. Bij ingeschakeld meelezen toont deze ook de passage bij de cursor (maximaal 2.000 tekens).",
        aus: "Niet verbonden.",
        verbindet: "Verbinden …",
        verbunden: "Verbonden · de begeleider-app ziet dit venster.",
        getrennt: "Verbinding onderbroken — opnieuw proberen.",
        anmeldung: "Meld je eerst aan bij Klarwerk.",
        keinOffice: "Zonder Word-document valt er niets te delen.",
        frageAbgebrochen: "Gestopt in de begeleider-app."
      }
    };
    var BEGLEITER_BASIS = "/api/me/klara/begleiter";
    var BEGLEITER_TAKT_MS = 2000;
    var BEGLEITER_AUSWAHL_MAX = 4000;
    var BEGLEITER_ERGEBNIS_MAX = 8000;
    var BEGLEITER_FRAGE_FRIST_MS = 90000;

    var begleiterAn = false;
    var begleiterLage = "aus";
    var begleiterInstanz = null;
    var begleiterAngemeldet = false;
    var begleiterSeq = 0;
    var begleiterAuswahl = null;
    var begleiterAuswahlStand = 0;
    var begleiterPassage = null;
    var begleiterPassageLauf = null;
    var begleiterLetztePassageBindung = null;
    var begleiterTimer = null;
    var begleiterUnterwegs = false;
    var begleiterErledigt = [];
    // produkt:20261011:assistenz-minimalistische-oberflaeche (UI-MIN-06/14): die Aufträge, die
    // DIESES Fenster gerade ausführt — je Kennung ihr Abbruch. Fordert die Begleitapp den Abbruch an
    // (`abbrechen` in der Meldeantwort), endet die weitere Arbeit hier und das Ende wird bestätigt.
    var begleiterLaufend = {};
    // Der eine Haken im Abruf des Fragefelds (siehe `begleiterFrageAbfangen`) — oder `null`.
    var begleiterFrageHaken = null;
    // Nur während des synchronen Klicks nimmt askKlara diesen Empfänger für genau seinen Lauf an.
    var begleiterFrageBeimKlick = null;
    var begleiterVergleichZiel = null;
    var begleiterAnmeldung = 0;
    var begleiterDokument = null;
    var begleiterNonce = null;
    var begleiterAuswahlHandler = false;
    var begleiterAuswahlVerzoegerung = null;
    // Jede Verbindung hat ihre Runde; eine Antwort aus einer alten Runde (ausgeschaltet, neu
    // verbunden) wird verworfen, statt den Zustand der neuen zu überschreiben.
    var begleiterRunde = 0;

    function begleiterT(schluessel) {
      var sprache = (typeof lang === "string" && BEGLEITER_TEXTE[lang]) ? lang : "de";
      return BEGLEITER_TEXTE[sprache][schluessel] || BEGLEITER_TEXTE.de[schluessel] || "";
    }

    function begleiterHex(puffer) {
      var bytes = new Uint8Array(puffer);
      var hex = "";
      for (var i = 0; i < bytes.length; i += 1) {
        hex += ("0" + bytes[i].toString(16)).slice(-2);
      }
      return hex;
    }

    function begleiterZufall(praefix) {
      var puffer = new Uint8Array(16);
      (self.crypto || window.crypto).getRandomValues(puffer);
      return praefix + "-" + begleiterHex(puffer.buffer);
    }

    /** Welcher Host? Office sagt es selbst (`diagnostics.platform`) — nichts wird geraten. */
    function begleiterHost() {
      var d = null;
      try { d = window.Office && Office.context && Office.context.diagnostics; } catch (e) { d = null; }
      var plattform = d && typeof d.platform === "string" ? d.platform : "";
      var fassung = d && typeof d.version === "string" ? d.version.slice(0, 40) : "";
      var host = plattform === "Mac" ? "word-mac"
        : plattform === "OfficeOnline" ? "word-web"
        : plattform === "PC" ? "word-windows"
        : "word-andere";
      return { host: host, fassung: fassung.replace(/[^0-9A-Za-z .()_-]/g, "") };
    }

    function begleiterTitelAus(url) {
      var ohne = url.split("#")[0].split("?")[0];
      var teile = ohne.split(/[\/\\]/);
      var name = teile[teile.length - 1] || "";
      try { name = decodeURIComponent(name); } catch (e) { /* roh lassen */ }
      return name.replace(/[\u0000-\u001F\u007F]/g, "").slice(0, 120);
    }

    /**
     * Die Dokumentkennung aus Office: für ein gespeichertes Dokument die Prüfsumme seiner Adresse
     * (dieselbe Adresse → dieselbe Kennung, auch in zwei Fenstern), sonst eine Nonce dieses Fensters.
     */
    function begleiterDokumentLesen(fertig) {
      var url = "";
      try {
        url = (window.Office && Office.context && Office.context.document && Office.context.document.url) || "";
      } catch (e) { url = ""; }
      if (typeof url !== "string" || url.length === 0 || !(window.crypto && crypto.subtle)) {
        if (begleiterNonce === null) { begleiterNonce = begleiterZufall("neu").slice(4); }
        fertig({ kennung: "neu-" + begleiterNonce, titel: "", gespeichert: false });
        return;
      }
      var bytes = new TextEncoder().encode(url);
      crypto.subtle.digest("SHA-256", bytes).then(function (summe) {
        fertig({ kennung: "url-" + begleiterHex(summe).slice(0, 32), titel: begleiterTitelAus(url), gespeichert: true });
      }, function () {
        if (begleiterNonce === null) { begleiterNonce = begleiterZufall("neu").slice(4); }
        fertig({ kennung: "neu-" + begleiterNonce, titel: "", gespeichert: false });
      });
    }

    // DER BESTÄTIGTE BEREICH (Ben, Nacharbeit 2): Ein Einfügen gilt nicht für „die Auswahl, die
    // gerade ist", sondern für GENAU den Office-Bereich, den die Begleitapp gesehen hat. Beim Lesen
    // der Markierung wird der Bereich über `Word.run` geholt und verfolgt (`track`); ein späterer
    // Auftrag schreibt in DIESEN Bereich (`Word.run(bereich, …)`), nie in `getSelection()`. Jede
    // Auswahländerung — auch ein Positionswechsel mit identischem Text — macht den Bereich SOFORT
    // ungültig (Stand steigt im Ereignis, nicht erst nach dem verzögerten Lesen).
    var begleiterBereich = null;

    function begleiterBereichFreigeben() {
      var alt = begleiterBereich;
      begleiterBereich = null;
      if (alt && alt.bereich && typeof alt.bereich.untrack === "function" && window.Word && Word.run) {
        try {
          Word.run(alt.bereich, function (context) {
            alt.bereich.untrack();
            return context.sync();
          }).then(null, function () { /* Word hat ihn schon verworfen */ });
        } catch (e) { /* ohne Kontext nichts freizugeben */ }
      }
    }

    /** Jede Auswahländerung: sofort ungültig — Stand steigt, Auswahl und Bereich verfallen. */
    function begleiterAuswahlUngueltig() {
      begleiterAuswahlStand += 1;
      begleiterPassage = null;
      begleiterAuswahl = null;
      begleiterBereichFreigeben();
    }

    // Derselbe Word-Satz wie beim ausdrücklichen Prüfauftrag, ohne Range zu halten oder
    // ein Modell zu rufen. Die Vorschau darf die Zustellung anderer Aktionen nie aufhalten.
    function begleiterPassageBindung() {
      if (!begleiterAn || !begleiterAngemeldet || typeof askMitlesen === "undefined" || !askMitlesen ||
          typeof klaraS4Header !== "function" || typeof klaraS4FragenGesperrt !== "function" || klaraS4FragenGesperrt()) return null;
      var h = klaraS4Header();
      return h["x-klara-session"] && h["x-klara-document"] && h["x-klara-instance"] ?
        JSON.stringify([h["x-klara-session"], h["x-klara-document"], h["x-klara-instance"]]) : null;
    }

    function begleiterPrueftext(roh) {
      if (typeof roh !== "string") return null;
      var text = roh.replace(/\r\n?/g, "\n").trim();
      return text && text.length <= 2000 && !/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/.test(text) ? text : null;
    }

    async function begleiterPassageAuffrischen() {
      var bindung = begleiterPassageBindung();
      if (begleiterLetztePassageBindung && begleiterLetztePassageBindung !== bindung) {
        // Auch bei demselben Wortlaut in einem anderen Dokument ist der alte Auftrag verbraucht.
        begleiterLetztePassageBindung = bindung;
        begleiterAuswahlUngueltig();
        begleiterAuswahlLesen();
        return;
      }
      begleiterLetztePassageBindung = bindung;
      if (!bindung || !window.Word || !Word.run) { begleiterPassage = null; return; }
      var runde = begleiterRunde, stand = begleiterAuswahlStand;
      if (stand < 1 || (begleiterPassageLauf && begleiterPassageLauf.stand === stand &&
          begleiterPassageLauf.runde === runde && begleiterPassageLauf.bindung === bindung)) return;
      var lauf = { stand: stand, runde: runde, bindung: bindung };
      begleiterPassageLauf = lauf;
      var veraltet = function () {
        return lauf !== begleiterPassageLauf || runde !== begleiterRunde || stand !== begleiterAuswahlStand ||
          bindung !== begleiterPassageBindung();
      };
      var text = null;
      try {
        text = await Word.run(async function (context) {
          var auswahl = context.document.getSelection();
          auswahl.load("text");
          await context.sync();
          if (veraltet()) return null;
          if (auswahl.text.trim()) return begleiterPrueftext(auswahl.text);
          if (!auswahl.paragraphs) return null;
          var gelesen = await askPruefpassageAmCursor(context, auswahl, veraltet);
          return begleiterPrueftext(gelesen && gelesen.text);
        });
      } catch (e) { /* Word kann die Stelle gerade nicht lesen. */ }
      var gueltig = !veraltet();
      if (begleiterPassageLauf === lauf) begleiterPassageLauf = null;
      if (!gueltig) return;
      if ((begleiterPassage && begleiterPassage.text) === text && (!text || begleiterPassage.bindung === bindung)) return;
      begleiterPassage = text ? { text: text, stand: stand, bindung: bindung } : null;
      begleiterMelden();
    }

    function begleiterAuswahlLesen() {
      begleiterPassageAuffrischen();
      var runde = begleiterRunde;
      var stand = begleiterAuswahlStand;
      // Gibt `true` zurück, wenn `bereich` als Bindung ÜBERNOMMEN wurde. Sonst gehört er niemandem
      // und muss vom Aufrufer im selben Kontext wieder freigegeben werden (Ben, Nacharbeit 4).
      var uebernehmen = function (text, bereich) {
        // Hat sich die Auswahl seit Beginn des Lesens erneut geändert, gilt dieser Stand nicht.
        if (runde !== begleiterRunde || !begleiterAn || stand !== begleiterAuswahlStand) { return false; }
        begleiterAuswahl = text.length === 0 ? null : { voll: text };
        // Eine noch gehaltene Bindung (sollte nach `begleiterAuswahlUngueltig` nicht vorkommen)
        // wird freigegeben, bevor die neue sie ersetzt — nie still überschrieben.
        if (begleiterBereich !== null) { begleiterBereichFreigeben(); }
        var gebunden = text.length > 0 && Boolean(bereich);
        begleiterBereich = gebunden ? { bereich: bereich, stand: stand, text: text } : null;
        // Eine geänderte Markierung geht sofort hinaus, nicht erst mit dem nächsten Takt.
        begleiterMelden();
        return gebunden;
      };
      if (window.Word && Word.run) {
        Word.run(function (context) {
          var bereich = context.document.getSelection();
          var verfolgt = typeof bereich.track === "function";
          bereich.load("text");
          if (verfolgt) { bereich.track(); }
          return context.sync().then(function () {
            var uebernommen = uebernehmen(typeof bereich.text === "string" ? bereich.text : "", bereich);
            // Leere Auswahl, veraltetes Ergebnis (Auswahlwechsel), Ausschalten oder Rundenwechsel:
            // der verfolgte Bereich wird hier, unabhängig von `begleiterBereich`, wieder freigegeben —
            // und die Freigabe mit `context.sync()` abgeschlossen.
            if (!uebernommen && verfolgt && typeof bereich.untrack === "function") {
              bereich.untrack();
              return context.sync();
            }
            return undefined;
          });
        }).then(null, function () { /* nicht lesbar: keine Auswahl */ });
        return;
      }
      // Ohne Word-API nur der Text — ohne Bereich ist ein Einfügen nicht möglich (s. unten).
      if (!(window.Office && Office.context && Office.context.document && Office.context.document.getSelectedDataAsync)) {
        return;
      }
      Office.context.document.getSelectedDataAsync(Office.CoercionType.Text, function (ergebnis) {
        uebernehmen(ergebnis && ergebnis.status === Office.AsyncResultStatus.Succeeded && typeof ergebnis.value === "string"
          ? ergebnis.value : "", null);
      });
    }

    function begleiterAuswahlBeobachten() {
      if (begleiterAuswahlHandler || !(window.Office && Office.context && Office.context.document
        && Office.context.document.addHandlerAsync && Office.EventType)) {
        return;
      }
      begleiterAuswahlHandler = true;
      Office.context.document.addHandlerAsync(Office.EventType.DocumentSelectionChanged, function () {
        if (!begleiterAn) { return; }
        begleiterAuswahlUngueltig();
        clearTimeout(begleiterAuswahlVerzoegerung);
        begleiterAuswahlVerzoegerung = setTimeout(begleiterAuswahlLesen, 300);
      });
    }

    function begleiterAbruf(methode, pfad, koerper, keepalive) {
      var init = { method: methode, credentials: "include", headers: {} };
      if (koerper) {
        init.headers["content-type"] = "application/json";
        init.body = JSON.stringify(koerper);
      }
      if (keepalive) { init.keepalive = true; }
      return window.fetch(BEGLEITER_BASIS + pfad, init).then(function (res) {
        return res.json().then(function (body) { return { status: res.status, body: body }; },
          function () { return { status: res.status, body: null }; });
      });
    }

    function begleiterLageSetzen(lage) {
      begleiterLage = lage;
      begleiterZeichnen();
    }

    /** Nacharbeit 64: die laufenden Aufträge dieses Fensters für die Anmeldung (höchstens zehn). */
    function begleiterLaufendMelden() {
      var liste = [];
      for (var id in begleiterLaufend) {
        if (Object.prototype.hasOwnProperty.call(begleiterLaufend, id) && liste.length < 10) {
          var eintrag = { id: id, art: begleiterLaufend[id].art };
          if (begleiterLaufend[id].schluessel) { eintrag.schluessel = begleiterLaufend[id].schluessel; }
          // Nacharbeit 65: ein hier schon angenommener Abbruch geht mit.
          if (begleiterLaufend[id].abgebrochen) { eintrag.abbruch = true; }
          liste.push(eintrag);
        }
      }
      return liste;
    }

    function begleiterAnmelden() {
      var runde = begleiterRunde;
      var instanz = begleiterInstanz;
      begleiterUnterwegs = true;
      begleiterDokumentLesen(function (dokument) {
        if (runde !== begleiterRunde || !begleiterAn) { return; }
        begleiterDokument = dokument;
        var host = begleiterHost();
        begleiterAbruf("POST", "/adapter", {
          instanz: instanz,
          host: host.host,
          hostFassung: host.fassung,
          dokument: dokument,
          // Nacharbeit 64: vollständig, was dieses Fenster noch ausführt (auch leer) — nach einem
          // Serverneustart übernimmt der Kanal es samt Stopp und klärt danach auftragsbezogen.
          laufend: begleiterLaufendMelden()
        }).then(function (antwort) {
          if (runde !== begleiterRunde || !begleiterAn) {
            // Das erste DELETE kann vor diesem POST beim Server angekommen sein.
            if (antwort.status === 201) { begleiterAbmelden(instanz); }
            return;
          }
          begleiterUnterwegs = false;
          if (antwort.status === 201) {
            begleiterAnmeldung++;
            begleiterVergleichZiel = null;
            begleiterAngemeldet = true;
            begleiterSeq = 0;
            begleiterLageSetzen("verbunden");
            begleiterAuswahlUngueltig();
            begleiterAuswahlLesen();
            begleiterMelden();
          } else {
            begleiterLageSetzen(antwort.status === 401 ? "anmeldung" : "getrennt");
          }
        }, function () {
          if (runde !== begleiterRunde || !begleiterAn) { return; }
          begleiterUnterwegs = false;
          begleiterLageSetzen("getrennt");
        });
      });
    }

    function begleiterMelden() {
      if (!begleiterAn || begleiterUnterwegs) { return; }
      if (!begleiterAngemeldet) { begleiterAnmelden(); return; }
      var runde = begleiterRunde;
      begleiterSeq += 1;
      var ergebnisse = begleiterErledigt.slice(0, 10);
      var passage = begleiterPassage;
      var koerper = { seq: begleiterSeq, erledigt: ergebnisse,
        passage: passage && passage.stand === begleiterAuswahlStand && passage.bindung === begleiterPassageBindung()
          ? { text: passage.text, stand: passage.stand } : null };
      if (begleiterAuswahl !== null) {
        koerper.auswahl = {
          text: begleiterAuswahl.voll.slice(0, BEGLEITER_AUSWAHL_MAX).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, " "),
          laenge: begleiterAuswahl.voll.length,
          stand: begleiterAuswahlStand
        };
      } else {
        koerper.auswahl = null;
        koerper.auswahlStand = begleiterAuswahlStand;
      }
      begleiterUnterwegs = true;
      begleiterAbruf("PUT", "/adapter/" + begleiterInstanz, koerper).then(function (antwort) {
        if (runde !== begleiterRunde || !begleiterAn) { return; }
        begleiterUnterwegs = false;
        if (antwort.status === 200) {
          // Nacharbeit 65 (Ben): entfernt wird nur, was der Kanal ausdrücklich quittiert hat; ein
          // abgewiesenes Endergebnis bleibt und geht mit dem nächsten Takt erneut hinaus.
          var liste = antwort.body && antwort.body.quittiert;
          var quittiert = Array.isArray(liste) ? liste : [];
          begleiterErledigt = begleiterErledigt.filter(function (e, i) {
            return i >= ergebnisse.length || quittiert.indexOf(e.id) < 0;
          });
          if (begleiterLage !== "verbunden") { begleiterLageSetzen("verbunden"); }
          var auftraege = antwort.body && antwort.body.aktionen;
          if (auftraege && auftraege.length) {
            for (var i = 0; i < auftraege.length; i += 1) { begleiterAusfuehren(auftraege[i]); }
          }
          var abbrechen = antwort.body && antwort.body.abbrechen;
          if (abbrechen && abbrechen.length) {
            for (var j = 0; j < abbrechen.length; j += 1) { begleiterAbbrechen(abbrechen[j]); }
          }
        } else if (antwort.status === 404 || antwort.status === 409) {
          // Vergessen (Neustart, Frist) oder aus dem Takt: neu anmelden — die Wiederverbindung.
          begleiterVergleichZiel = null;
          begleiterAngemeldet = false;
          begleiterLageSetzen("verbindet");
        } else {
          begleiterLageSetzen(antwort.status === 401 ? "anmeldung" : "getrennt");
        }
      }, function () {
        if (runde !== begleiterRunde || !begleiterAn) { return; }
        begleiterUnterwegs = false;
        begleiterLageSetzen("getrennt");
      });
    }

    function begleiterErgebnis(id, stand, ergebnis, grund, vergleich) {
      delete begleiterLaufend[id];
      var meldung = {
        id: id,
        stand: stand,
        ergebnis: ergebnis === null ? null : String(ergebnis).slice(0, BEGLEITER_ERGEBNIS_MAX),
        grund: grund === null ? null : String(grund).slice(0, 200)
      };
      if (vergleich) meldung.vergleich = vergleich;
      begleiterErledigt.push(meldung);
      begleiterMelden();
    }

    /** Auswahl ausschließlich über die ursprüngliche Frage, Word-Bindung und ihren verfolgten Bereich. */
    async function begleiterVergleichZeigen(auftrag) {
      var ziel = begleiterVergleichZiel;
      var runde = begleiterRunde;
      var lauf = {
        art: "zeigen", schluessel: auftrag.schluessel, abgebrochen: false,
        abbrechen: function () { lauf.abgebrochen = true; }
      };
      begleiterLaufend[auftrag.id] = lauf;
      function aktuell() {
        return !lauf.abgebrochen && begleiterAn && begleiterAngemeldet && runde === begleiterRunde &&
          ziel && ziel === begleiterVergleichZiel && auftrag.text === ziel.id &&
          ziel.anker === askVergleichWordAnker && ziel.aktuell();
      }
      var gezeigt = aktuell() && await askVergleichInWordZeigen(ziel.dokument, ziel.marke, aktuell);
      if (begleiterAn && runde === begleiterRunde) {
        if (!gezeigt && lauf.abgebrochen) begleiterErgebnis(auftrag.id, "gestoppt", null, "abgebrochen");
        else begleiterErgebnis(auftrag.id, gezeigt ? "erledigt" : "abgelehnt", null, gezeigt ? null : "vergleich_veraltet");
      }
    }

    /**
     * Einfügen in den BESTÄTIGTEN Bereich. Abgelehnt wird vor jedem Schreiben, wenn
     *   · der Auftrag einem anderen Auswahlstand gilt oder seither eine Auswahländerung kam,
     *   · es keinen bestätigten Bereich zu diesem Stand gibt,
     *   · die aktuelle Markierung nicht mehr genau dieser Bereich ist (`compareLocationWith`) oder
     *   · sein Text sich geändert hat.
     */
    function begleiterEinfuegen(auftrag) {
      var b = begleiterBereich;
      if (auftrag.auswahlStand !== begleiterAuswahlStand || !b || b.stand !== auftrag.auswahlStand) {
        begleiterErgebnis(auftrag.id, "abgelehnt", null, "auswahl_geaendert");
        return;
      }
      if (!(window.Word && Word.run)) {
        begleiterErgebnis(auftrag.id, "fehler", null, "word_api_fehlt");
        return;
      }
      // Abbruch vor dem Schreiben: es wird nichts eingefügt. Danach ist die Einfügung geschehen und
      // wird als `erledigt` gemeldet — zurücknehmen kann sie nur Word selbst (Rückgängig).
      var laufend = { abgebrochen: false, abbrechen: function () { laufend.abgebrochen = true; } };
      // Nacharbeit 64: für die Bestandsmeldung bei einer Neuanmeldung.
      laufend.art = "einfuegen";
      laufend.schluessel = typeof auftrag.schluessel === "string" ? auftrag.schluessel : null;
      begleiterLaufend[auftrag.id] = laufend;
      Word.run(b.bereich, function (context) {
        var jetzt = context.document.getSelection();
        var lage = typeof jetzt.compareLocationWith === "function" ? jetzt.compareLocationWith(b.bereich) : null;
        b.bereich.load("text");
        return context.sync().then(function () {
          if (laufend.abgebrochen) { return "abgebrochen"; }
          var unveraendert = auftrag.auswahlStand === begleiterAuswahlStand && begleiterBereich === b
            && (lage === null || lage.value === "Equal") && b.bereich.text === b.text;
          if (!unveraendert) { return "auswahl_geaendert"; }
          b.bereich.insertText(auftrag.text, "After");
          return context.sync().then(function () { return null; });
        });
      }).then(function (grund) {
        if (grund === "abgebrochen") {
          begleiterErgebnis(auftrag.id, "gestoppt", null, grund);
        } else if (grund) {
          begleiterErgebnis(auftrag.id, "abgelehnt", null, grund);
        } else {
          begleiterErgebnis(auftrag.id, "erledigt", null, null);
        }
      }, function (fehler) {
        begleiterErgebnis(auftrag.id, "fehler", null, (fehler && fehler.code) || "word_fehler");
      });
    }

    function begleiterTextVon(id) {
      var el = document.getElementById(id);
      return el ? (el.textContent || "").trim() : "";
    }

    /**
     * Die Frage geht über das Fragefeld DIESES Fensters — derselbe Knopf, den die Person drücken
     * würde, mit allen Toren des Fensters. Gewartet wird auf eine NEUE Antwort oder einen Status.
     */
    function begleiterFragen(auftrag) {
      if (auftrag.pruefpassage !== undefined && (!begleiterPassage || auftrag.auswahlStand !== begleiterAuswahlStand ||
          auftrag.pruefpassage !== begleiterPassage.text || begleiterPassage.bindung !== begleiterPassageBindung())) {
        begleiterErgebnis(auftrag.id, "abgelehnt", null, "passage_geaendert");
        return;
      }
      begleiterVergleichZiel = null;
      var feld = document.getElementById("ask-input");
      var knopf = document.getElementById("ask-btn");
      if (!feld || !knopf) {
        begleiterErgebnis(auftrag.id, "fehler", null, "fragefeld_fehlt");
        return;
      }
      if (feld.disabled) {
        begleiterErgebnis(auftrag.id, "abgelehnt", null, "frage_gesperrt");
        return;
      }
      var reiter = document.getElementById("tab-ask");
      if (reiter && typeof reiter.click === "function") { reiter.click(); }
      feld.value = auftrag.text;
      feld.dispatchEvent(new Event("input", { bubbles: true }));
      if (knopf.disabled) {
        begleiterErgebnis(auftrag.id, "abgelehnt", null, begleiterTextVon("ask-status").slice(0, 200) || "frage_gesperrt");
        return;
      }
      var antwortVorher = begleiterTextVon("ask-answer-text");
      var statusVorher = begleiterTextVon("ask-status");
      var beginn = Date.now();
      var fertig = false;
      // produkt:20261011:assistenz-minimalistische-oberflaeche (UI-MIN-06/14, Nacharbeit 8): der
      // Abbruch erreicht den FRAGEVORGANG selbst. Für genau diese eine Frage hängt sich der Block in
      // den Abruf, den das Fragefeld gleich absetzt (`/api/ask` bzw. `/api/klara/sessions/:id/execute`
      // — keine neue Adresse), und gibt ihm ein eigenes Abbruchsignal. Ein Abbruch vor dem Senden
      // lässt die Frage gar nicht hinausgehen; danach bricht er den laufenden Abruf (auch das Lesen der
      // Antwort) ab, sodass das Fragefeld KEINE Antwort übernimmt. `gestoppt` wird erst gemeldet, wenn
      // genau das eingetreten ist — vorher bleibt der Auftrag laufend und in der Begleitapp stoppbar.
      // Grenze: was der Server mit einer schon empfangenen Anfrage tut, endet dort; ihr Ergebnis wird
      // verworfen.
      var frage = begleiterFrageAbfangen(function (grund) { beenden("gestoppt", null, grund); });
      // Nacharbeit 10 (UI-MIN-14): der Haken wird erst abgebaut, wenn der Fragevorgang des Fensters
      // SICHER zu Ende ist. Solange das Fragefeld gesperrt ist (`askLaeuft` in taskpane.js setzt genau
      // dann `#ask-input.disabled`), kann ein verspäteter Auswahlrückruf noch einen Abruf auslösen —
      // ein abgebrochener Vorgang muss ihn dann weiterhin abweisen. Erst danach ist nichts mehr offen.
      function aufraeumenWennSicher() {
        if (feld.disabled) { return; }
        clearInterval(pruefen);
        frage.freigeben();
      }
      function beenden(stand, ergebnis, grund, vergleich) {
        if (fertig) { return; }
        fertig = true;
        begleiterErgebnis(auftrag.id, stand, ergebnis, grund, vergleich);
        aufraeumenWennSicher();
      }
      var anmeldung = begleiterAnmeldung;
      var pruefbindung = begleiterPassage && begleiterPassage.bindung;
      var empfang = {
        text: auftrag.text,
        locale: ["de", "en", "nl"].indexOf(auftrag.locale) >= 0 ? auftrag.locale : null,
        aktuell: null,
        passagePruefen: auftrag.pruefpassage === undefined ? null : function (roh) {
          if (begleiterPassage && auftrag.auswahlStand === begleiterAuswahlStand &&
              begleiterPassage.bindung === pruefbindung && pruefbindung === begleiterPassageBindung() &&
              auftrag.pruefpassage === begleiterPrueftext(roh)) return true;
          beenden("abgelehnt", null, "passage_geaendert");
          begleiterPassageAuffrischen();
          return false;
        },
        antwort: function (text, vergleich, kiErzeugt) {
          if (fertig || !empfang.aktuell()) return;
          var karte;
          if (vergleich) {
            var zeigbar = begleiterAngemeldet && anmeldung === begleiterAnmeldung && askVergleichHatWordBereich(vergleich.dokument);
            karte = Object.assign({}, vergleich, { zeigbar: zeigbar });
            if (kiErzeugt && vergleich.art !== "offen") karte.aiGenerated = true;
            if (zeigbar) begleiterVergleichZiel = {
              id: auftrag.id, aktuell: empfang.aktuell, anker: askVergleichWordAnker,
              dokument: vergleich.dokument, marke: vergleich.dokumentMarke
            };
          }
          beenden("erledigt", text, null, karte);
        }
      };
      begleiterFrageBeimKlick = empfang;
      try { knopf.click(); } finally { begleiterFrageBeimKlick = null; }
      var pruefen = setInterval(function () {
        // Gemeldet (oder getrennt): nur noch warten, bis der Fragevorgang sicher zu Ende ist.
        if (fertig) { aufraeumenWennSicher(); return; }
        // Das große Panel liefert sein typisiertes Ergebnis direkt an diesen Aufruf, auch bei
        // identischen Antworten und Lücken. Das alte Fragefeld unterstützt nur den Klartextweg.
        if (empfang.aktuell) {
          if (!empfang.aktuell()) {
            if (fragEintrag && fragEintrag.abgebrochen) beenden("gestoppt", null, "abgebrochen");
            else beenden("abgelehnt", null, "frage_verworfen");
          }
          else if (!feld.disabled) beenden("fehler", null, begleiterTextVon("ask-status") || "frage_fehlgeschlagen");
          else if (Date.now() - beginn > BEGLEITER_FRAGE_FRIST_MS) beenden("fehler", null, "zeitueberschreitung");
          return;
        }
        var antwort = begleiterTextVon("ask-answer-text");
        var status = begleiterTextVon("ask-status");
        var block = document.getElementById("ask-answer-block");
        var sichtbar = !block || block.className.indexOf("hidden") < 0;
        if (antwort && antwort !== antwortVorher && sichtbar) {
          beenden("erledigt", antwort, null);
        } else if (!knopf.disabled && status && status !== statusVorher && Date.now() - beginn > 500) {
          beenden("fehler", null, status);
        } else if (Date.now() - beginn > BEGLEITER_FRAGE_FRIST_MS) {
          beenden("fehler", null, "zeitueberschreitung");
        }
      }, 400);
      // Abbruch: das Signal geht an den Fragevorgang; `gestoppt` meldet erst dessen bestätigte Wirkung
      // (siehe `begleiterFrageAbfangen`). Erscheint die Antwort trotzdem (sie war schon übernommen),
      // gilt sie als `erledigt` — es wird kein Stopp behauptet, der nicht galt.
      if (!fertig) {
        var fragEintrag = {
          // Nacharbeit 64: für die Bestandsmeldung bei einer Neuanmeldung.
          art: "frage",
          schluessel: typeof auftrag.schluessel === "string" ? auftrag.schluessel : null,
          // Nacharbeit 65: ein angenommener Abbruch wird für die Bestandsmeldung festgehalten.
          abgebrochen: false,
          abbrechen: function () { fragEintrag.abgebrochen = true; frage.abbrechen(); },
          // Getrennt: nichts mehr melden. Der Vorgang ist DAUERHAFT entwertet — ein noch ausstehender
          // Abruf (etwa nach einem verspäteten Auswahlrückruf von Word) wird abgewiesen, ein laufender
          // abgebrochen; der Haken bleibt, bis der Fragevorgang des Fensters sicher beendet ist.
          aufgeben: function () {
            fragEintrag.abgebrochen = true;
            frage.abbrechen();
            fertig = true;
            aufraeumenWennSicher();
          }
        };
        begleiterLaufend[auftrag.id] = fragEintrag;
      }
    }

    /** Die Abrufziele des Fragefelds — dieselben, die `performAsk` in taskpane.js anspricht. */
    function begleiterIstFrageziel(ziel) {
      return ziel === "/api/ask" || /^\/api\/klara\/sessions\/[^\/?#]+\/execute$/.test(ziel);
    }

    /**
     * Hängt sich für GENAU EINE Frage in den nächsten Abruf des Fragefelds. Andere Abrufe gehen
     * unverändert durch; nach dieser einen Frage (oder mit `freigeben`) ist der Haken wieder weg.
     * `bestaetigt(grund)` wird nur gerufen, wenn der Abbruch nachweislich gewirkt hat:
     *   · `vor_dem_senden` — die Frage ging nicht hinaus;
     *   · `abgebrochen`    — der laufende Abruf bzw. das Lesen der Antwort wurde abgebrochen, das
     *                        Fragefeld erhält einen Fehler statt einer Antwort.
     */
    function begleiterFrageAbfangen(bestaetigt) {
      // Höchstens EIN Haken: ein noch nicht abgebauter Haken einer früheren Frage gehört zu einem
      // beendeten Fragevorgang (aufgerufen wird nur bei freiem Fragefeld-Knopf, also ohne `askLaeuft`)
      // und darf die neue Frage nicht abweisen.
      if (begleiterFrageHaken) { begleiterFrageHaken.freigeben(); }
      var vorher = window.fetch;
      var steuerung = typeof AbortController === "function" ? new AbortController() : null;
      var zustand = { abgebrochen: false, gesendet: false };
      function abbruchFehler(grund) {
        bestaetigt(grund);
        return new Error(begleiterT("frageAbgebrochen"));
      }
      var haken = null;
      function freigeben() {
        if (window.fetch === umleitung) { window.fetch = vorher; }
        if (begleiterFrageHaken === haken) { begleiterFrageHaken = null; }
      }
      function umleitung(eingabe, init) {
        var ziel = String(eingabe && typeof eingabe === "object" && eingabe.url ? eingabe.url : eingabe);
        if (!begleiterIstFrageziel(ziel)) { return vorher.apply(this, arguments); }
        freigeben();
        if (zustand.abgebrochen) { return Promise.reject(abbruchFehler("vor_dem_senden")); }
        zustand.gesendet = true;
        var eigen = {};
        for (var k in (init || {})) {
          if (Object.prototype.hasOwnProperty.call(init, k)) { eigen[k] = init[k]; }
        }
        if (steuerung) {
          // Die eigene Frist des Fragefelds wirkt weiter: ihr Signal bricht auch unseres ab.
          var fremd = init && init.signal;
          if (fremd && fremd.aborted) { steuerung.abort(); }
          else if (fremd && typeof fremd.addEventListener === "function") {
            fremd.addEventListener("abort", function () { steuerung.abort(); });
          }
          eigen.signal = steuerung.signal;
        }
        return vorher.call(window, eingabe, eigen).then(function (res) {
          if (zustand.abgebrochen) { throw abbruchFehler("abgebrochen"); }
          var lesen = res && res.json;
          if (typeof lesen === "function") {
            try {
              res.json = function () {
                return lesen.call(res).then(function (koerper) {
                  if (zustand.abgebrochen) { throw abbruchFehler("abgebrochen"); }
                  return koerper;
                }, function (fehler) {
                  if (zustand.abgebrochen) { throw abbruchFehler("abgebrochen"); }
                  throw fehler;
                });
              };
            } catch (e) { /* nicht überschreibbar: dann gilt nur der Abbruch des Abrufs */ }
          }
          return res;
        }, function (fehler) {
          if (zustand.abgebrochen) { throw abbruchFehler("abgebrochen"); }
          throw fehler;
        });
      }
      window.fetch = umleitung;
      haken = {
        abbrechen: function () {
          if (zustand.abgebrochen) { return; }
          zustand.abgebrochen = true;
          if (steuerung) { try { steuerung.abort(); } catch (e) { /* schon beendet */ } }
        },
        freigeben: freigeben
      };
      begleiterFrageHaken = haken;
      return haken;
    }

    /**
     * Die Begleitapp fordert den Abbruch eines übergebenen Auftrags an. Läuft er hier noch, endet er
     * und wird als `gestoppt` bestätigt. Ist sein Ergebnis schon unterwegs, gilt dieses. Sonst läuft
     * in diesem Fenster nichts mehr dazu (etwa nach Neuladen) — auch das ist ein bestätigtes Ende.
     */
    function begleiterAbbrechen(id) {
      if (typeof id !== "string") { return; }
      var laufend = begleiterLaufend[id];
      if (laufend) { laufend.abbrechen(); return; }
      for (var i = 0; i < begleiterErledigt.length; i += 1) {
        if (begleiterErledigt[i].id === id) { return; }
      }
      begleiterErgebnis(id, "gestoppt", null, "nicht_in_arbeit");
    }

    function begleiterAusfuehren(auftrag) {
      if (!auftrag || typeof auftrag.id !== "string") { return; }
      if (auftrag.art === "einfuegen") { begleiterEinfuegen(auftrag); }
      else if (auftrag.art === "frage") { begleiterFragen(auftrag); }
      else if (auftrag.art === "zeigen") { begleiterVergleichZeigen(auftrag); }
      else { begleiterErgebnis(auftrag.id, "abgelehnt", null, "unbekannte_aktion"); }
    }

    function begleiterVerbinden() {
      begleiterVergleichZiel = null;
      begleiterRunde += 1;
      begleiterLetztePassageBindung = null;
      begleiterPassage = null;
      begleiterPassageLauf = null;
      begleiterAn = true;
      begleiterInstanz = begleiterZufall("bgl");
      begleiterAngemeldet = false;
      begleiterAuswahl = null;
      begleiterAuswahlStand = 0;
      begleiterBereichFreigeben();
      begleiterErledigt = [];
      begleiterLaufend = {};
      begleiterLageSetzen("verbindet");
      begleiterAuswahlBeobachten();
      begleiterAnmelden();
      clearInterval(begleiterTimer);
      begleiterTimer = setInterval(function () { begleiterPassageAuffrischen(); begleiterMelden(); }, BEGLEITER_TAKT_MS);
    }

    function begleiterAbmelden(instanz) {
      begleiterAbruf("DELETE", "/adapter/" + instanz, null, true).then(null, function () { /* Serverfrist räumt ab */ });
    }

    function begleiterTrennen() {
      var instanz = begleiterInstanz;
      begleiterVergleichZiel = null;
      begleiterRunde += 1;
      begleiterLetztePassageBindung = null;
      begleiterPassage = null;
      begleiterPassageLauf = null;
      begleiterAn = false;
      begleiterAngemeldet = false;
      begleiterUnterwegs = false;
      // Getrennt: kein Auftrag dieses Fensters arbeitet für die Begleitapp weiter.
      for (var laufendId in begleiterLaufend) {
        if (Object.prototype.hasOwnProperty.call(begleiterLaufend, laufendId)) {
          var eintrag = begleiterLaufend[laufendId];
          if (typeof eintrag.aufgeben === "function") { eintrag.aufgeben(); } else { eintrag.abbrechen(); }
        }
      }
      begleiterLaufend = {};
      begleiterAuswahl = null;
      begleiterBereichFreigeben();
      clearInterval(begleiterTimer);
      begleiterTimer = null;
      begleiterLageSetzen("aus");
      if (instanz) { begleiterAbmelden(instanz); }
      begleiterInstanz = null;
    }

    function begleiterZeichnen() {
      var schalter = document.getElementById("einst-begleiter");
      var titel = document.getElementById("einst-begleiter-text");
      var lageZeile = document.getElementById("einst-begleiter-lage");
      if (!schalter || !titel || !lageZeile) { return; }
      var officeDa = Boolean(window.Office && Office.context && Office.context.document);
      var lage = (!officeDa && !begleiterAn) ? "keinOffice" : begleiterLage;
      var hinweisText = begleiterT("hinweis");
      begleiterTextSetzen(titel, begleiterT("titel"));
      schalter.setAttribute("aria-checked", begleiterAn ? "true" : "false");
      schalter.className = begleiterAn ? "schalter an" : "schalter";
      schalter.disabled = !officeDa && !begleiterAn;
      begleiterTextSetzen(lageZeile, begleiterT(lage));
      lageZeile.setAttribute("data-lage", begleiterLage);
      lageZeile.setAttribute("title", hinweisText);
      begleiterTextSetzen(document.getElementById("einst-begleiter-hinweis"), hinweisText);

      var direkt = document.getElementById("mini-begleiter-knopf");
      var direktLage = document.getElementById("mini-begleiter-lage");
      var direktHinweis = document.getElementById("mini-begleiter-hinweis");
      if (!direkt || !direktLage || !direktHinweis) { return; }
      var direktGruppe = document.getElementById("mini-begleiter");
      if (direktGruppe) direktGruppe.classList.toggle("mini-begleiter-verfuegbar", officeDa || begleiterAn);
      begleiterTextSetzen(document.getElementById("mini-begleiter-kurz"), begleiterT(begleiterAn ? (lage === "verbunden" ? "kurzVerbunden" : lage) : "verbinden"));
      direkt.disabled = schalter.disabled;
      begleiterTextSetzen(direkt, begleiterT(begleiterAn ? "trennen" : "verbinden"));
      begleiterTextSetzen(direktLage, begleiterT(lage === "verbunden" ? "kurzVerbunden" : lage));
      direktLage.setAttribute("data-lage", lage);
      begleiterTextSetzen(direktHinweis, hinweisText);
      direktHinweis.hidden = begleiterAn || !officeDa;
    }

    // Der Sprachtakt darf dieselbe Statusmeldung nicht alle 1,5 Sekunden neu vorlesen lassen.
    function begleiterTextSetzen(element, text) {
      if (element && element.textContent !== text) { element.textContent = text; }
    }

    function begleiterUmschalten() {
      if (begleiterAn) { begleiterTrennen(); } else { begleiterVerbinden(); }
    }

    function begleiterAnschliessen() {
      if (document.getElementById("einst-begleiter")) { return; }
      var nachbar = document.getElementById("einst-absatzblick");
      var zeile = nachbar && nachbar.parentNode;
      var gruppe = zeile && zeile.parentNode;
      if (!gruppe) { return; }
      var neu = document.createElement("div");
      neu.className = "einst-zeile";
      neu.id = "einst-begleiter-zeile";
      var text = document.createElement("span");
      text.id = "einst-begleiter-text";
      var schalter = document.createElement("button");
      schalter.type = "button";
      schalter.id = "einst-begleiter";
      schalter.setAttribute("role", "switch");
      schalter.setAttribute("aria-labelledby", text.id);
      var knopf = document.createElement("span");
      knopf.className = "knopf";
      schalter.appendChild(knopf);
      neu.appendChild(text);
      neu.appendChild(schalter);
      var lageZeile = document.createElement("p");
      lageZeile.id = "einst-begleiter-lage";
      lageZeile.className = "einst-hinweis";
      lageZeile.setAttribute("aria-live", "polite");
      gruppe.insertBefore(lageZeile, zeile.nextSibling);
      gruppe.insertBefore(neu, lageZeile);
      var hinweis = document.createElement("p");
      hinweis.id = "einst-begleiter-hinweis";
      hinweis.className = "einst-hinweis";
      schalter.setAttribute("aria-describedby", hinweis.id);
      gruppe.insertBefore(hinweis, lageZeile.nextSibling);
      schalter.addEventListener("click", begleiterUmschalten);
      var direkt = document.getElementById("mini-begleiter-knopf");
      if (direkt) { direkt.addEventListener("click", begleiterUmschalten); }
      document.addEventListener("kw-word-language", begleiterZeichnen);
      // Das Fenster schliesst: abmelden, solange der Seitenabbau es noch zulässt.
      window.addEventListener("pagehide", function () { if (begleiterAn) { begleiterTrennen(); } });
      begleiterZeichnen();
      // Sprachwechsel und Anmeldestand des Fensters folgen ohne eigenen Haken am Fenster.
      setInterval(begleiterZeichnen, 1500);
    }

    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", begleiterAnschliessen);
    } else {
      begleiterAnschliessen();
    }
    // KW-BEGLEITER-END

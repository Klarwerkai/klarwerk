// ================================================================================================
// ADMIN-16 · DEMO UND TESTDATEN GETRENNT VON DER TÄGLICHEN VERWALTUNG — die Texte dieses Auftrags.
// ================================================================================================
//
// WOHER SIE KOMMEN: `produkt:20261009:admin-demo-diagnose`. Die Beispiel-/Demopakete und das
// Aufräumen von Testimporten standen als Kästen auf der produktiven Importseite. Sie wohnen jetzt in
// der Verwaltung unter „Vorführdaten", je hinter einer eigenen Karte (`pages/AdminDemoDetails.tsx`).
//
// WAS DIE SÄTZE NICHT BEHAUPTEN: dass das Aufräumen nur Testdaten träfe. Es betrifft den GESAMTEN
// Importbestand; Zeilenwert und Hilfe sagen das, bevor jemand die Vorschau lädt. Und wo etwas nicht
// verfügbar ist, steht der Grund und wer zuständig ist — kein Knopf, der ins Leere führt.
import type { Textmodul } from "./intern/pruefung";

export default {
  praefix: "betriebdemo.",
  legacySchluessel: [],
  de: {
    "betriebdemo.lesen.funktionsstand": "Funktionsstand",
    "betriebdemo.stand.usable": "Nutzbar",
    "betriebdemo.stand.partial": "Teilweise nutzbar",
    "betriebdemo.stand.technical": "Technischer Ablauf",
    "betriebdemo.stand.planned": "Geplant",
    "betriebdemo.stand.specified": "Geplant (vertraglich festgelegt)",
    "betriebdemo.stand.commissioned": "Geplant (beauftragt)",
    "betriebdemo.stand.idea": "Diskutierte Idee",
    "betriebdemo.stand.deferred": "Zurückgestellt",
    "betriebdemo.stand.historical": "Historisch",
    "betriebdemo.stand.excluded": "Außerhalb des Umfangs",
    "betriebdemo.stand.unverified": "Nutzbarkeit offen",
    "betriebdemo.lesen.uebersicht": "Handbuchübersicht",
    "betriebdemo.lesen.screenshots": "Screenshots",
    "betriebdemo.lesen.bildoeffnen": "Bild vergrößern: {{bild}}",
    "betriebdemo.lesen.bildlink": "Screenshots im Handbuch",
    "betriebdemo.lesen.bildregister": "Kapitel mit Screenshots",
    "betriebdemo.lesen.kapitelsuche": "Kapitel suchen",
    "betriebdemo.lesen.treffer": "Treffer: {{anzahl}}",
    "betriebdemo.lesen.inhalt": "In diesem Artikel",
    "betriebdemo.lesen.abbildung": "Abb. {{nr}}.",
    "betriebdemo.frage.titel": "Handbuch fragen",
    "betriebdemo.frage.eingabe": "Frage an das Produkthandbuch",
    "betriebdemo.frage.suchen": "Suchen",
    "betriebdemo.frage.sucht": "Belegstelle wird gesucht …",
    "betriebdemo.frage.fehler": "Die Handbuchsuche ist gerade nicht erreichbar.",
    "betriebdemo.frage.leer": "Keine passende Belegstelle im freigegebenen Handbuch gefunden.",
    "betriebdemo.frage.beleg": "Fassung {{fassung}} · Autor der Fassung: {{autor}}",
    "betriebdemo.frage.unbekannt": "Unbekannt",
    "betriebdemo.produkt.abweichend":
      "Abweichende Fassungen oder Artikel im Papierkorb wurden beibehalten ({{count}}).",
    "betriebdemo.produkt.titel": "Klarwerk-Produktwissen",
    "betriebdemo.produkt.hinweis":
      "Das von Atlas freigegebene Paket enthält vertrauliche Bibliotheksartikel von Peter Kohnert. Gewählte Konten erhalten Leserechte für den gesamten Bestand.",
    "betriebdemo.produkt.datei": "Freigegebene Paketdatei wählen",
    "betriebdemo.produkt.laden": "{{gesamt}} Artikel in die Bibliothek laden",
    "betriebdemo.produkt.leser": "Zugriff auf das Produktwissen",
    "betriebdemo.produkt.speichern": "Leserechte speichern",
    "betriebdemo.produkt.gespeichert": "Leserechte gespeichert.",
    "betriebdemo.produkt.importiert": "Paket geprüft und für diese Installation hinterlegt.",
    "betriebdemo.produkt.fertig": "{{neu}} von {{gesamt}} Artikeln neu angelegt.",
    "betriebdemo.produkt.fortschritt": "{{aktuell}} von {{gesamt}} Artikeln geprüft.",
    "betriebdemo.produkt.fehler":
      "Produktwissen konnte nicht verarbeitet werden. Prüfe Kontozugang und freigegebene Paketdatei.",
    "betriebdemo.ziel.pakete": "Beispiel- und Demopakete",
    "betriebdemo.ziel.pakete.syn":
      "Demopakete, Beispielpakete, Beispieldaten, Advisor, demo packages, sample packages",
    "betriebdemo.ziel.testimporte": "Testdaten aus Importen",
    "betriebdemo.ziel.testimporte.syn":
      "Testdaten aufräumen, Import aufräumen, Import-Warteschlange leeren, test data, cleanup",
    "betriebdemo.wert.fiktiv": "erfundene Daten",
    "betriebdemo.wert.alleImporte": "betrifft alle Importe",
    "betriebdemo.hilfe.pakete.titel": "Beispiel- und Demopakete",
    "betriebdemo.hilfe.pakete.text":
      "Alle Inhalte dieser Pakete sind erfunden und an jedem Beitrag als Beispiel gekennzeichnet. Vor dem Laden nennt jede Karte Umfang und Bereiche. Zurücksetzen und Entfernen zeigen zuerst die Kennungen der betroffenen Objekte und wirken nur auf das gewählte Demopaket — eigene Beiträge und andere Pakete bleiben unverändert. Die kleinen Beispielpakete lassen sich nur laden; sie verschwinden mit „Demodaten entfernen“ in der Karte Demodaten. „Zurück“ führt nach Vorführdaten.",
    "betriebdemo.hilfe.testimporte.titel": "Testdaten aus Importen",
    "betriebdemo.hilfe.testimporte.text":
      "Das Aufräumen betrifft den gesamten Importbestand: jeden Eintrag der Import-Warteschlange und jeden aus Confluence oder Jira übernommenen Beitrag — nicht nur Testdaten. Die Vorschau nennt vorher die Zahlen und verändert nichts. Erst die Bestätigung leert die Warteschlange endgültig und legt die Beiträge in den Papierkorb, aus dem sie wiederherstellbar sind. Demodaten, Demopakete und selbst erstellte Beiträge bleiben unberührt. „Zurück“ führt nach Vorführdaten.",
    "betriebdemo.pakete.nichtAbrufbar":
      "Demopakete gerade nicht abrufbar — solange der Bestand unbekannt ist, wird kein Paket angeboten. Bleibt der Abruf gestört, ist der Serverbetrieb dieser Installation zuständig.",
    "betriebdemo.pakete.erneut": "Erneut versuchen",
    "betriebdemo.pakete.keine":
      "In dieser Installation ist kein Demopaket hinterlegt. Zuständig ist der Produktbetrieb, der die Demopakete ausliefert.",
    "betriebdemo.paketFehlt":
      "In dieser Installation nicht verfügbar — dieses Demopaket ist hier nicht hinterlegt. Zuständig ist der Produktbetrieb, der die Demopakete ausliefert.",
    "betriebdemo.konfliktHinweis":
      "Zum Ausprobieren gibt es das Beispielpaket „Widersprüchliche Aussagen“ in den Einstellungen unter Vorführdaten.",
  },
  en: {
    "betriebdemo.lesen.funktionsstand": "Feature status",
    "betriebdemo.stand.usable": "Available",
    "betriebdemo.stand.partial": "Partially available",
    "betriebdemo.stand.technical": "Technical operation",
    "betriebdemo.stand.planned": "Planned",
    "betriebdemo.stand.specified": "Planned (specified in a contract)",
    "betriebdemo.stand.commissioned": "Planned (commissioned)",
    "betriebdemo.stand.idea": "Discussed idea",
    "betriebdemo.stand.deferred": "Deferred",
    "betriebdemo.stand.historical": "Historical",
    "betriebdemo.stand.excluded": "Out of scope",
    "betriebdemo.stand.unverified": "Availability unverified",
    "betriebdemo.lesen.uebersicht": "Handbook contents",
    "betriebdemo.lesen.screenshots": "Screenshots",
    "betriebdemo.lesen.bildoeffnen": "Enlarge screenshot: {{bild}}",
    "betriebdemo.lesen.bildlink": "Screenshots in the handbook",
    "betriebdemo.lesen.bildregister": "Chapters with screenshots",
    "betriebdemo.lesen.kapitelsuche": "Find a chapter",
    "betriebdemo.lesen.treffer": "Matches: {{anzahl}}",
    "betriebdemo.lesen.inhalt": "On this page",
    "betriebdemo.lesen.abbildung": "Fig. {{nr}}.",
    "betriebdemo.frage.titel": "Ask the handbook",
    "betriebdemo.frage.eingabe": "Question about the product handbook",
    "betriebdemo.frage.suchen": "Search",
    "betriebdemo.frage.sucht": "Finding a passage …",
    "betriebdemo.frage.fehler": "Handbook search is temporarily unavailable.",
    "betriebdemo.frage.leer": "No matching passage in the approved handbook.",
    "betriebdemo.frage.beleg": "Version {{fassung}} · Version author: {{autor}}",
    "betriebdemo.frage.unbekannt": "Unknown",
    "betriebdemo.produkt.abweichend":
      "Existing revisions or articles in the trash were preserved ({{count}}).",
    "betriebdemo.produkt.titel": "Klarwerk product knowledge",
    "betriebdemo.produkt.hinweis":
      "The pack approved by Atlas contains confidential library articles by Peter Kohnert. Selected accounts can read the entire collection.",
    "betriebdemo.produkt.datei": "Choose approved pack file",
    "betriebdemo.produkt.laden": "Load {{gesamt}} library articles",
    "betriebdemo.produkt.leser": "Product knowledge access",
    "betriebdemo.produkt.speichern": "Save read access",
    "betriebdemo.produkt.gespeichert": "Read access saved.",
    "betriebdemo.produkt.importiert": "Pack verified and stored for this installation.",
    "betriebdemo.produkt.fertig": "Added {{neu}} new articles out of {{gesamt}}.",
    "betriebdemo.produkt.fortschritt": "Checked {{aktuell}} of {{gesamt}} articles.",
    "betriebdemo.produkt.fehler":
      "Unable to process product knowledge. Check your account access and the approved pack file.",
    "betriebdemo.ziel.pakete": "Sample and demo packages",
    "betriebdemo.ziel.pakete.syn":
      "demo packages, sample packages, sample data, Advisor, Demopakete, Beispielpakete",
    "betriebdemo.ziel.testimporte": "Test data from imports",
    "betriebdemo.ziel.testimporte.syn":
      "clean up test data, clean up import, empty import queue, cleanup, Testdaten aufräumen",
    "betriebdemo.wert.fiktiv": "fictional data",
    "betriebdemo.wert.alleImporte": "affects all imports",
    "betriebdemo.hilfe.pakete.titel": "Sample and demo packages",
    "betriebdemo.hilfe.pakete.text":
      "All content in these packages is fictional and marked as a sample on every contribution. Before loading, each card states its scope and areas. Reset and remove first show the IDs of the affected objects and act only on the chosen demo package — your own contributions and other packages stay unchanged. The small sample packages can only be loaded; they disappear with “Remove demo data” in the Demo data card. “Back” returns to Demo and sample data.",
    "betriebdemo.hilfe.testimporte.titel": "Test data from imports",
    "betriebdemo.hilfe.testimporte.text":
      "The clean-up affects the entire import stock: every entry in the import queue and every contribution taken over from Confluence or Jira — not only test data. The preview states the figures first and changes nothing. Only the confirmation empties the queue for good and moves the contributions to the trash, from where they can be restored. Demo data, demo packages and contributions created by hand stay untouched. “Back” returns to Demo and sample data.",
    "betriebdemo.pakete.nichtAbrufbar":
      "Demo packages cannot be retrieved right now — while the stock is unknown, no package is offered. If retrieval keeps failing, the server operator of this installation is responsible.",
    "betriebdemo.pakete.erneut": "Try again",
    "betriebdemo.pakete.keine":
      "No demo package is installed here. The product operator who ships the demo packages is responsible.",
    "betriebdemo.paketFehlt":
      "Not available in this installation — this demo package is not installed here. The product operator who ships the demo packages is responsible.",
    "betriebdemo.konfliktHinweis":
      "To try it out, the sample package “Contradicting statements” is available in Settings under Demo and sample data.",
  },
  nl: {
    "betriebdemo.lesen.funktionsstand": "Functiestatus",
    "betriebdemo.stand.usable": "Beschikbaar",
    "betriebdemo.stand.partial": "Deels beschikbaar",
    "betriebdemo.stand.technical": "Technisch proces",
    "betriebdemo.stand.planned": "Gepland",
    "betriebdemo.stand.specified": "Gepland (contractueel vastgelegd)",
    "betriebdemo.stand.commissioned": "Gepland (in opdracht)",
    "betriebdemo.stand.idea": "Besproken idee",
    "betriebdemo.stand.deferred": "Uitgesteld",
    "betriebdemo.stand.historical": "Historisch",
    "betriebdemo.stand.excluded": "Buiten de scope",
    "betriebdemo.stand.unverified": "Beschikbaarheid niet vastgesteld",
    "betriebdemo.lesen.uebersicht": "Inhoud van het handboek",
    "betriebdemo.lesen.screenshots": "Schermafbeeldingen",
    "betriebdemo.lesen.bildoeffnen": "Schermafbeelding vergroten: {{bild}}",
    "betriebdemo.lesen.bildlink": "Schermafbeeldingen in het handboek",
    "betriebdemo.lesen.bildregister": "Hoofdstukken met schermafbeeldingen",
    "betriebdemo.lesen.kapitelsuche": "Hoofdstuk zoeken",
    "betriebdemo.lesen.treffer": "Gevonden: {{anzahl}}",
    "betriebdemo.lesen.inhalt": "In dit artikel",
    "betriebdemo.lesen.abbildung": "Afb. {{nr}}.",
    "betriebdemo.frage.titel": "Vraag het handboek",
    "betriebdemo.frage.eingabe": "Vraag over het producthandboek",
    "betriebdemo.frage.suchen": "Zoeken",
    "betriebdemo.frage.sucht": "Bewijspassage zoeken …",
    "betriebdemo.frage.fehler": "De handboekzoekfunctie is tijdelijk niet beschikbaar.",
    "betriebdemo.frage.leer": "Geen passende passage gevonden in het goedgekeurde handboek.",
    "betriebdemo.frage.beleg": "Versie {{fassung}} · Auteur van deze versie: {{autor}}",
    "betriebdemo.frage.unbekannt": "Onbekend",
    "betriebdemo.produkt.abweichend":
      "Bestaande versies en artikelen in de prullenbak zijn behouden ({{count}}).",
    "betriebdemo.produkt.titel": "Klarwerk-productkennis",
    "betriebdemo.produkt.hinweis":
      "Het door Atlas goedgekeurde pakket bevat vertrouwelijke bibliotheekartikelen van Peter Kohnert. Geselecteerde accounts kunnen de hele verzameling lezen.",
    "betriebdemo.produkt.datei": "Goedgekeurd pakketbestand kiezen",
    "betriebdemo.produkt.laden": "{{gesamt}} artikelen in de bibliotheek laden",
    "betriebdemo.produkt.leser": "Toegang tot productkennis",
    "betriebdemo.produkt.speichern": "Leesrechten opslaan",
    "betriebdemo.produkt.gespeichert": "Leesrechten opgeslagen.",
    "betriebdemo.produkt.importiert": "Pakket gecontroleerd en voor deze installatie opgeslagen.",
    "betriebdemo.produkt.fertig": "{{neu}} van {{gesamt}} artikelen nieuw toegevoegd.",
    "betriebdemo.produkt.fortschritt": "{{aktuell}} van {{gesamt}} artikelen gecontroleerd.",
    "betriebdemo.produkt.fehler":
      "De productkennis kon niet worden verwerkt. Controleer je accounttoegang en het goedgekeurde pakketbestand.",
    "betriebdemo.ziel.pakete": "Voorbeeld- en demopakketten",
    "betriebdemo.ziel.pakete.syn":
      "demopakketten, voorbeeldpakketten, voorbeeldgegevens, Advisor, demo packages, sample packages",
    "betriebdemo.ziel.testimporte": "Testgegevens uit imports",
    "betriebdemo.ziel.testimporte.syn":
      "testgegevens opruimen, import opruimen, importwachtrij legen, test data, cleanup",
    "betriebdemo.wert.fiktiv": "verzonnen gegevens",
    "betriebdemo.wert.alleImporte": "betreft alle imports",
    "betriebdemo.hilfe.pakete.titel": "Voorbeeld- en demopakketten",
    "betriebdemo.hilfe.pakete.text":
      "Alle inhoud van deze pakketten is verzonnen en bij elke bijdrage als voorbeeld gemarkeerd. Vóór het laden noemt elke kaart omvang en gebieden. Terugzetten en verwijderen tonen eerst de kenmerken van de betrokken objecten en werken alleen op het gekozen demopakket — eigen bijdragen en andere pakketten blijven ongewijzigd. De kleine voorbeeldpakketten kunnen alleen worden geladen; ze verdwijnen met „Demogegevens verwijderen” in de kaart Demogegevens. „Terug” leidt naar Demo- en voorbeeldgegevens.",
    "betriebdemo.hilfe.testimporte.titel": "Testgegevens uit imports",
    "betriebdemo.hilfe.testimporte.text":
      "Het opruimen betreft de volledige importvoorraad: elke regel in de importwachtrij en elke uit Confluence of Jira overgenomen bijdrage — niet alleen testgegevens. Het voorbeeld noemt eerst de aantallen en verandert niets. Pas de bevestiging leegt de wachtrij definitief en verplaatst de bijdragen naar de prullenbak, waaruit ze herstelbaar zijn. Demogegevens, demopakketten en zelf gemaakte bijdragen blijven onaangeroerd. „Terug” leidt naar Demo- en voorbeeldgegevens.",
    "betriebdemo.pakete.nichtAbrufbar":
      "Demopakketten zijn nu niet op te halen — zolang de voorraad onbekend is, wordt geen pakket aangeboden. Blijft het ophalen mislukken, dan is de serverbeheerder van deze installatie verantwoordelijk.",
    "betriebdemo.pakete.erneut": "Opnieuw proberen",
    "betriebdemo.pakete.keine":
      "In deze installatie is geen demopakket aanwezig. Verantwoordelijk is het productbeheer dat de demopakketten levert.",
    "betriebdemo.paketFehlt":
      "Niet beschikbaar in deze installatie — dit demopakket is hier niet aanwezig. Verantwoordelijk is het productbeheer dat de demopakketten levert.",
    "betriebdemo.konfliktHinweis":
      "Om het uit te proberen staat het voorbeeldpakket „Tegenstrijdige uitspraken” in de instellingen onder Demo- en voorbeeldgegevens.",
  },
} satisfies Textmodul;

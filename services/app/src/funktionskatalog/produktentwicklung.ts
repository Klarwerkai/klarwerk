import type { KatalogEintrag, KatalogPlattform, KatalogStatus, KatalogText } from "./vertrag";

const text = (de: string, en: string, nl: string): KatalogText => ({ de, en, nl });
function eintrag(
  id: string,
  group: string,
  platforms: KatalogPlattform[],
  status: KatalogStatus,
  ref: string,
  title: KatalogText,
  input: KatalogText,
  output: KatalogText,
): KatalogEintrag {
  return {
    id,
    group,
    platforms,
    status,
    title,
    description: output,
    input,
    output,
    scope:
      status === "commissioned"
        ? text("Von Peter beauftragt.", "Commissioned by Peter.", "In opdracht van Peter.")
        : text(
            "Der Beleg gilt für diesen Arbeitsweg.",
            "Evidence covers this workflow.",
            "Het bewijs geldt voor deze werkwijze.",
          ),
    sources: [{ label: text("Bezugsstand", "Reference", "Referentie"), reference: ref }],
  };
}
const alle: KatalogPlattform[] = ["klarwerk", "office", "app"];
export const produktentwicklung = [
  eintrag(
    "V09",
    "konten-und-verwaltung",
    ["klarwerk"],
    "available",
    ".1139–.1140",
    text(
      "Funktionen und ihre Wege erkunden",
      "Explore the feature map",
      "De functiekaart verkennen",
    ),
    text(
      "Funktion, Produkt oder Thema wählen.",
      "Select a feature, product or topic.",
      "Kies een functie, product of onderwerp.",
    ),
    text(
      "Liste und Karte verbinden Arbeitsschritte mit dem belegten oder vorgesehenen Stand.",
      "List and map connect working steps to their documented or intended status.",
      "Lijst en kaart verbinden werkstappen met hun aangetoonde of beoogde status.",
    ),
  ),
  eintrag(
    "V10",
    "erfassen-und-importieren",
    ["office", "klarwerk"],
    "available",
    ".1157",
    text(
      "Word-Original mit dem markierten Satz übernehmen",
      "Capture the Word original with its selected passage",
      "Het Word-origineel met de selectie overnemen",
    ),
    text(
      "Im geöffneten Dokument Text für einen Wissensentwurf auswählen.",
      "Select text in an open document for a knowledge draft.",
      "Selecteer tekst in het geopende document voor een kennisconcept.",
    ),
    text(
      "Der Entwurf führt die Originaldatei mit. Bei der Prüfung lässt sich die übernommene Stelle als Beleg öffnen.",
      "The draft carries the original DOCX. During review the captured passage opens as supporting evidence.",
      "Het concept bevat de oorspronkelijke DOCX. Bij beoordeling kan de overgenomen passage als bewijs worden geopend.",
    ),
  ),
  eintrag(
    "V11",
    "office-und-desktop",
    ["office"],
    "available",
    ".1158–.1159",
    text(
      "Word-Seitenleiste beim Fensterwechsel aktivieren",
      "Reconnect the Word pane on activation",
      "Het Word-paneel bij activering verbinden",
    ),
    text(
      "Word öffnen oder ein Hintergrundfenster aktivieren.",
      "Open Word or activate a background window.",
      "Open Word of activeer een achtergrondvenster.",
    ),
    text(
      "Klara liest den aktuellen Dokumentkontext und zeigt ihn nach der Hostantwort an.",
      "Klara obtains the current document context and displays it when Word responds.",
      "Klara haalt de actuele documentcontext op en toont deze wanneer Word reageert.",
    ),
  ),
  eintrag(
    "V12",
    "personliche-arbeit",
    ["app", "klarwerk"],
    "available",
    ".1152",
    text(
      "KI-Notizen mit einem zweiten Modell prüfen",
      "Check AI notes with a second model",
      "AI-notities met een tweede model toetsen",
    ),
    text(
      "Notiz aus einem Modelllauf und die zugehörigen Quellfassungen auswählen.",
      "Select a model-generated note and its source versions.",
      "Kies een door een model gemaakte notitie met de bijbehorende bronversies.",
    ),
    text(
      "Herkunft und Prüfung sind je Aussage sichtbar. Der Beleg öffnet die Passage der geprüften Fassung.",
      "Each claim exposes its generation provenance and review outcome. Its evidence opens the passage in the reviewed version.",
      "Elke uitspraak toont de modelherkomst en de toetsing. Het bewijs opent de passage in de beoordeelde versie.",
    ),
  ),
  eintrag(
    "V13",
    "sprache-und-antworten",
    alle,
    "available",
    ".1154–.1161",
    text(
      "Getippte und umschriebene Aussagen prüfen",
      "Check a typed or paraphrased claim",
      "Een getypte of geparafraseerde uitspraak toetsen",
    ),
    text(
      "Aussage oder markierten Satz in eigenen Worten vorlegen.",
      "Submit a statement or selected sentence in your own words.",
      "Dien een uitspraak of geselecteerde zin in eigen woorden in.",
    ),
    text(
      "Urteil, entscheidendes Wortpaar und freigegebene Quellfassung sind über den Rückweg wieder erreichbar.",
      "The verdict, decisive wording and approved source version remain accessible through the return path.",
      "Het oordeel, de beslissende woorden en de goedgekeurde bronversie blijven via de terugweg bereikbaar.",
    ),
  ),
  eintrag(
    "V14",
    "bedienung-und-zugang",
    ["klarwerk"],
    "available",
    ".1153–.1156, .1162–.1164",
    text(
      "Fragen, Prüfen und Weiterarbeiten vom Start aus",
      "Ask, review and resume from Home",
      "Vragen, toetsen en hervatten vanaf Start",
    ),
    text(
      "Anmelden und ein erreichbares Arbeitsziel öffnen.",
      "Sign in and open an available work destination.",
      "Meld je aan en open een beschikbaar werkdoel.",
    ),
    text(
      "Die Startseite führt zur eigenen Aufgabe oder Fassung. Im Fragenbereich stehen Antwort und Quelle zuerst.",
      "Home leads to the assigned task or version. The question workspace puts the answer and source first.",
      "Start leidt naar de eigen taak of versie. In het vragengebied staan antwoord en bron vooraan.",
    ),
  ),
  eintrag(
    "V15",
    "bibliothek-und-suche",
    ["klarwerk"],
    "available",
    ".1165–.1168",
    text(
      "Standortwissen in drei Sprachen finden",
      "Find site-specific knowledge in three languages",
      "Locatiekennis in drie talen vinden",
    ),
    text(
      "Suchbegriff oder eigene Frage mit Standort eingeben.",
      "Enter a topic or a question about a named site.",
      "Voer een zoekterm of een eigen vraag over een locatie in.",
    ),
    text(
      "Klarwerk öffnet die belegte Passage. Bei einer offenen Frage kann ein freigegebener Themenartikel separat geöffnet werden.",
      "Klarwerk opens the supporting passage. An unanswered question can offer an approved related article separately.",
      "Klarwerk opent de bewijspassage. Bij een open vraag kan een goedgekeurd artikel over het onderwerp apart worden geopend.",
    ),
  ),
  eintrag(
    "V16",
    "rechte-und-datenschutz",
    alle,
    "partial",
    "02.12.2026 · .1169",
    text(
      "Autor der Quellfassung anzeigen",
      "See who authored a source version",
      "De auteur van een bronversie zien",
    ),
    text(
      "Eine Quelle oder zitierte Fassung öffnen.",
      "Open a source or a cited version.",
      "Open een bron of aangehaalde versie.",
    ),
    text(
      "Die Quellansicht unterscheidet den überlieferten Autor und die Person, die diese Fassung freigegeben hat.",
      "The source view identifies its recorded author and the reviewer who approved that version.",
      "De bronweergave toont de vastgelegde auteur en wie deze versie heeft goedgekeurd.",
    ),
  ),
  eintrag(
    "V17",
    "demo-und-abnahme",
    ["klarwerk"],
    "partial",
    "02.12.2026 · .1169",
    text(
      "Vertrauliches Produktwissen laden",
      "Load the private product handbook",
      "Het vertrouwelijke producthandboek laden",
    ),
    text(
      "Den eigenständigen Produktwissensbestand wählen und Konten zulassen.",
      "Select the product handbook and grant access to accounts.",
      "Kies het producthandboek en geef accounts toegang.",
    ),
    text(
      "Die Bibliothek enthält freigegebene, verknüpfte Fachartikel. Bestehende Demodaten bleiben erhalten. Berechtigte Leser öffnen sie über Funktionen oder finden mit einer privaten Frage die belegte Textstelle.",
      "The library holds approved, linked specifications alongside the existing demo data. Authorised readers can open them from Features or ask the handbook for a cited passage privately.",
      "De bibliotheek bevat goedgekeurde, gekoppelde specificaties naast de bestaande demogegevens. Bevoegde lezers openen ze via Functies of vinden met een privévraag de bijbehorende passage.",
    ),
  ),
  eintrag(
    "V18",
    "sprache-und-antworten",
    alle,
    "partial",
    "02.12.2026 · .1169",
    text(
      "Artikel für die Ansicht übersetzen",
      "Translate an article for reading",
      "Een artikel vertalen om te lezen",
    ),
    text(
      "Eine Fassung öffnen und die Lesesprache wählen.",
      "Open a version and select the reading language.",
      "Open een versie en kies de leestaal.",
    ),
    text(
      "Die KI-Lesefassung lässt sich mit dem Original vergleichen. Freigabe und Quellenangabe beziehen sich auf das Original.",
      "Readers can compare the AI translation with the original. Approval and source attribution belong to the original version.",
      "Lezers kunnen de AI-vertaling met het origineel vergelijken. Goedkeuring en bronvermelding horen bij de oorspronkelijke versie.",
    ),
  ),
  eintrag(
    "V19",
    "konten-und-verwaltung",
    alle,
    "available",
    ".1172",
    text(
      "Farbwelt für den Arbeitsplatz wählen",
      "Choose a shared colour palette",
      "Een kleurenpalet voor de werkomgeving kiezen",
    ),
    text(
      "Unter Einstellungen das Erscheinungsbild öffnen und eine der fünf Farbwelten auswählen.",
      "Open Appearance in Settings and choose one of five palettes.",
      "Open Weergave in Instellingen en kies een van de vijf kleurenpaletten.",
    ),
    text(
      "Die Auswahl gilt für Klarwerk, Klara 365, die Klara-App und das vertrauliche Handbuch. Fjord ist der Standard.",
      "The selection applies to Klarwerk, Klara 365, the Klara app and the confidential handbook. Fjord is the default.",
      "De keuze geldt voor Klarwerk, Klara 365, de Klara-app en het vertrouwelijke handboek. Fjord is de standaard.",
    ),
  ),
  eintrag(
    "V20",
    "bedienung-und-zugang",
    ["klarwerk"],
    "available",
    ".1172",
    text(
      "Das illustrierte Produkthandbuch lesen",
      "Read the illustrated product handbook",
      "Het geïllustreerde producthandboek lezen",
    ),
    text(
      "Einen Handbuchartikel öffnen und den passenden Abschnitt wählen.",
      "Open a handbook article and select a section.",
      "Open een handboekartikel en kies een onderdeel.",
    ),
    text(
      "Überschriften, Tabellen und geschützte Bildschirmaufnahmen erläutern die Arbeitsschritte. Die Bilder zeigen die Anwendung in Fjord.",
      "Section headings, tables and access-controlled screenshots explain the workflow. The screenshots show the application in Fjord.",
      "Koppen, tabellen en afgeschermde schermafbeeldingen leggen de stappen uit. De afbeeldingen tonen de toepassing in Fjord.",
    ),
  ),
  eintrag(
    "V21",
    "powerpoint",
    ["office"],
    "available",
    ".1178",
    text(
      "Einen Aushang auf der Folie prüfen",
      "Check a notice in a slide image",
      "Een mededeling op een dia controleren",
    ),
    text(
      "Ein Bild auf der Folie auswählen und direkt eine Frage dazu stellen oder „Bild prüfen“ wählen.",
      "Select a picture on the slide and ask about it straight away, or choose ‘Check image’.",
      "Selecteer een afbeelding op de dia en stel er meteen een vraag over, of kies ‘Afbeelding controleren’.",
    ),
    text(
      "Klara liest den Satz im Bild und prüft seine Bedeutung an freigegebenen Quellen. Beim Bildwechsel gehören die markierte Stelle, das Urteil und der Quellenlink zur neuen Auswahl.",
      "Klara reads the sentence in the image and checks its meaning against approved sources. After you switch pictures, the highlighted passage, verdict and source link refer to the new selection.",
      "Klara leest de zin in de afbeelding en toetst de betekenis aan goedgekeurde bronnen. Na het wisselen van afbeelding horen de gemarkeerde passage, het oordeel en de bronlink bij de nieuwe selectie.",
    ),
  ),
  eintrag(
    "V22",
    "bibliothek-und-suche",
    ["klarwerk"],
    "available",
    ".1177",
    text(
      "Bebilderte Einträge in der Bibliothek erkennen",
      "Find illustrated entries in the library",
      "Artikelen met afbeeldingen herkennen",
    ),
    text(
      "Die Bibliothek öffnen oder nach einem Artikel suchen.",
      "Open the library or search for an article.",
      "Open de bibliotheek of zoek naar een artikel.",
    ),
    text(
      "Das Bildsymbol mit „Mit Bildern“ kennzeichnet Einträge mit eingebetteten Bildern, Bildanhängen oder zugänglichen Handbuchaufnahmen. Ein Klick auf den Titel öffnet den Eintrag.",
      "An image icon labelled ‘With images’ identifies entries with embedded pictures, image attachments or accessible handbook screenshots. Select the title to open the entry.",
      "Het pictogram ‘Met afbeeldingen’ markeert artikelen met ingesloten afbeeldingen, afbeeldingsbijlagen of toegankelijke schermafbeeldingen uit het handboek. Open het artikel via de titel.",
    ),
  ),
  eintrag(
    "V23",
    "personliche-arbeit",
    ["office"],
    "available",
    ".1179–.1181",
    text(
      "Rückrufe in Word vormachen und wiederverwenden",
      "Teach and reuse a call-back in Word",
      "Terugbelacties in Word voordoen en hergebruiken",
    ),
    text(
      "Den ersten Rückruf anlegen und merken. Dann einen anderen Rückrufsatz in Word markieren. Steht noch der vorige Name in der Seitenleiste, „Auswahl aktualisieren“ wählen.",
      "Create the first call-back and remember the action. Select another call-back request in Word. If the pane still shows the previous name, choose “Refresh selection”.",
      "Maak de eerste terugbeltaak en onthoud de actie. Selecteer een ander terugbelverzoek in Word. Staat de vorige naam nog in het deelvenster, kies dan ‘Selectie vernieuwen’.",
    ),
    text(
      "Die Vorschau übernimmt den Kontakt aus dem neu markierten Satz. Fehlt der Tag, fragt Klara nach dem Rückrufdatum. Erst nach der Bestätigung erscheint die Aufgabe in der persönlichen Aufgabenliste.",
      "The preview shows the contact from the new selection. If the day is missing, Klara asks when to call. Confirm the date and create the task to add it to your personal task list.",
      "Het voorbeeld toont de contactpersoon uit de nieuwe selectie. Ontbreekt de dag, dan vraagt Klara wanneer je wilt terugbellen. Bevestig de datum en maak de taak aan om die op je persoonlijke takenlijst te zetten.",
    ),
  ),
];

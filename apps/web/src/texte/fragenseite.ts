// ================================================================================================
// R-0286 · DIE FRAGENSEITE: FELD OBEN, ANTWORT DIREKT DARUNTER — UND DER SATZ, DER DAS BESCHREIBT.
// ================================================================================================
//
// Seit Nacharbeit 2 steht die Antwort sichtbar UNTER dem Fragefeld (vorher, nach Zielbild H5,
// darüber). Der Wiederaufnahme-Satz für „Entwurf und Antwort" sagte „darüber deine zuletzt
// angezeigte Antwort" (`ask.wiederaufnahme.beides`) und wäre damit falsch geworden. Er steht hier
// mit der neuen Lage; der Grundbestand in `woerterbuch/` bleibt Byte für Byte unverändert
// (`tests/i18n-woerterbuch/aufteilung-unveraendert.test.ts`).
//
// R-0348 · der Gesprächsfaden über dem Fragefeld (`fadenTitel`, `fadenNeu`): die nächste Frage
// knüpft an, „Neues Thema beginnen" fängt bewusst neu an. Kein Chatbot-Versprechen — gesagt wird
// nur, dass die Quellen im Zusammenhang gesucht werden.
//
// R-0338 · der Auffrischen-Vertrag (`lib/fragenArbeitsstand.ts`, `antwortFrische`): hat sich eine
// Quelle der stehenden Antwort seither geändert, steht statt der Antwort `antwortUeberholt` mit dem
// Knopf `neuFragen`. Die Antwort wird nicht von selbst neu erzeugt.
import type { Textmodul } from "./intern/pruefung";

export default {
  praefix: "fragenseite.",
  legacySchluessel: [],
  de: {
    "fragenseite.artikelliste": "Artikel in deiner Bibliothek ({{anzahl}})",
    "fragenseite.artikelthema": "Artikel zu „{{thema}}“ ({{anzahl}})",
    "fragenseite.keineArtikel": "Zu dieser Suche findest du in deiner Bibliothek keine Artikel.",
    "fragenseite.artikelfehler":
      "Die Artikelliste konnte nicht geladen werden. Bitte versuche es erneut.",
    "fragenseite.widerspruchPruefen": "Widerspruch zur Quelle – Aussagen prüfen",
    "fragenseite.quelle": "Quelle",
    "fragenseite.quellen": "Quellen",
    "fragenseite.optionen": "Frageoptionen",
    "fragenseite.pruefdetails": "Prüfdetails",
    "fragenseite.verlauf": "Frageverlauf",
    "fragenseite.rechtepruefung":
      "Deine Zugriffsrechte haben sich geändert. Die gespeicherte Antwortkopie wurde entfernt. Deine Eingabe und deine Fragen bleiben erhalten. Frage erneut für eine aktuelle Antwort.",
    "fragenseite.wiederaufnahmeBeides":
      "Hier kannst du weitermachen: Dein noch nicht gesendeter Entwurf steht wieder im Fragefeld, darunter deine zuletzt angezeigte Antwort vom {{zeit}}. Sie wurde nicht neu erzeugt.",
    "fragenseite.fadenTitel":
      "Du kannst nachfragen: Deine nächste Frage knüpft an dieses Gespräch an, Klara sucht die Quellen im Zusammenhang.",
    "fragenseite.fadenNeu": "Neues Thema beginnen",
    "fragenseite.antwortUeberholt":
      "Deine Antwort vom {{zeit}} wird nicht mehr gezeigt: Mindestens eine ihrer Quellen hat sich seitdem geändert. Frag noch einmal, dann antwortet Klara mit dem heutigen Stand.",
    "fragenseite.neuFragen": "Neu fragen",
  },
  en: {
    "fragenseite.artikelliste": "Articles in your library ({{anzahl}})",
    "fragenseite.artikelthema": "Articles about “{{thema}}” ({{anzahl}})",
    "fragenseite.keineArtikel": "No articles in your library match this search.",
    "fragenseite.artikelfehler": "The article list could not be loaded. Please try again.",
    "fragenseite.widerspruchPruefen": "Source contradicts the answer – review statements",
    "fragenseite.quelle": "Source",
    "fragenseite.quellen": "Sources",
    "fragenseite.optionen": "Question options",
    "fragenseite.pruefdetails": "Verification details",
    "fragenseite.verlauf": "Question history",
    "fragenseite.rechtepruefung":
      "Your access rights have changed. The stored answer copy has been removed. Your input and questions are preserved. Ask again for a current answer.",
    "fragenseite.wiederaufnahmeBeides":
      "Pick up where you left off: your unsent draft is back in the question field, with the answer you last saw, from {{zeit}}, below it. It was not generated again.",
    "fragenseite.fadenTitel":
      "You can follow up: your next question builds on this conversation, and Klara looks for sources in context.",
    "fragenseite.fadenNeu": "Start a new topic",
    "fragenseite.antwortUeberholt":
      "Your answer from {{zeit}} is no longer shown: at least one of its sources has changed since. Ask again and Klara will answer with today's knowledge.",
    "fragenseite.neuFragen": "Ask again",
  },
  nl: {
    "fragenseite.artikelliste": "Artikelen in je bibliotheek ({{anzahl}})",
    "fragenseite.artikelthema": "Artikelen over ‘{{thema}}’ ({{anzahl}})",
    "fragenseite.keineArtikel":
      "Er zijn geen artikelen in je bibliotheek die bij deze zoekopdracht passen.",
    "fragenseite.artikelfehler": "De artikellijst kon niet worden geladen. Probeer het opnieuw.",
    "fragenseite.widerspruchPruefen": "Bron spreekt het antwoord tegen – bekijk de uitspraken",
    "fragenseite.quelle": "Bron",
    "fragenseite.quellen": "Bronnen",
    "fragenseite.optionen": "Vraagopties",
    "fragenseite.pruefdetails": "Controledetails",
    "fragenseite.verlauf": "Eerdere vragen",
    "fragenseite.rechtepruefung":
      "Je toegangsrechten zijn gewijzigd. De opgeslagen antwoordkopie is verwijderd. Je invoer en vragen blijven behouden. Vraag opnieuw voor een actueel antwoord.",
    "fragenseite.wiederaufnahmeBeides":
      "Hier kun je verdergaan: je nog niet verzonden concept staat weer in het vraagveld, daaronder het antwoord dat je het laatst zag, van {{zeit}}. Het is niet opnieuw gegenereerd.",
    "fragenseite.fadenTitel":
      "Je kunt doorvragen: je volgende vraag bouwt voort op dit gesprek en Klara zoekt de bronnen in samenhang.",
    "fragenseite.fadenNeu": "Nieuw onderwerp beginnen",
    "fragenseite.antwortUeberholt":
      "Je antwoord van {{zeit}} wordt niet meer getoond: ten minste één van de bronnen is sindsdien gewijzigd. Vraag het opnieuw, dan antwoordt Klara met de kennis van vandaag.",
    "fragenseite.neuFragen": "Opnieuw vragen",
  },
} satisfies Textmodul;

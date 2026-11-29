export type Sprache = "de" | "en" | "nl";

// JOB 3562: Dieser Katalog ist ein BLATT — er importiert aus keinem anderen Modul unter
// services/auth/src. Er übersetzt die Fehler dieser Module; bezöge er einen seiner Texte von dort,
// änderte eine Umformulierung im Dienstmodul still einen Text, den Menschen in drei Sprachen sehen,
// und nur die deutsche Fassung liefe mit. Gehalten von tests/q9-oidc-literalquelle/.
export const MELDUNGEN = {
  EMAIL_CHANGE_INVALID: {
    de: "Diese Adressbestätigung ist ungültig oder abgelaufen.",
    en: "This email confirmation is invalid or has expired.",
    nl: "Deze adresbevestiging is ongeldig of verlopen.",
  },
  EMAIL_CHANGE_UNAVAILABLE: {
    de: "Die neue Adresse kann derzeit nicht per E-Mail bestätigt werden. Die bisherige Adresse bleibt gültig.",
    en: "The new address cannot currently be confirmed by email. The previous address remains valid.",
    nl: "Het nieuwe adres kan momenteel niet per e-mail worden bevestigd. Het vorige adres blijft geldig.",
  },
  EMAIL_CHANGE_SUBJECT: {
    de: "KLARWERK: Neue E-Mail-Adresse bestätigen",
    en: "KLARWERK: Confirm your new email address",
    nl: "KLARWERK: Bevestig je nieuwe e-mailadres",
  },
  EMAIL_CHANGE_BODY: {
    de: "Bestätigen Sie Ihre neue Adresse über diesen Link (15 Minuten gültig). Melden Sie sich dazu mit Ihrem bisherigen Konto an:",
    en: "Confirm your new email address using this link (valid for 15 minutes). Sign in with your existing account:",
    nl: "Bevestig je nieuwe e-mailadres via deze link (15 minuten geldig). Meld je aan met je bestaande account:",
  },

  INVALID_REQUEST_BODY: {
    de: "Die Eingabe ist unvollständig oder hat ein ungültiges Format.",
    en: "The input is incomplete or has an invalid format.",
    nl: "De invoer is onvolledig of heeft een ongeldig formaat.",
  },
  PASSWORD_MANAGED_BY_SSO: {
    de: "Das Passwort dieses Kontos wird über die Firmenanmeldung verwaltet.",
    en: "This account’s password is managed through company sign-in.",
    nl: "Het wachtwoord van dit account wordt via de bedrijfsaanmelding beheerd.",
  },
  INVALID_CREDENTIALS: {
    de: "E-Mail oder Passwort falsch.",
    en: "Email or password is incorrect.",
    nl: "E-mailadres of wachtwoord is onjuist.",
  },
  NOT_APPROVED: {
    de: "Konto ist noch nicht freigegeben.",
    en: "Your account has not been approved yet.",
    nl: "Je account is nog niet goedgekeurd.",
  },
  // JOB 3756: der Nachbar von NOT_APPROVED und ausdrücklich nicht dasselbe. „Noch nicht
  // freigegeben" und „abgelaufen" sind zwei verschiedene Lagen mit zwei verschiedenen Wegen zurück
  // (Freigabe erteilen · Befristung nehmen oder verlängern); ein gemeinsamer Satz schickte die
  // Hälfte der Betroffenen in die falsche Richtung.
  //
  // JOB 4265 · ZWEITER SATZTEIL: DIE HANDLUNG. Bis hierher nannte der Text nur die LAGE. Ein Gast
  // las damit, WAS ist, und nicht, WAS ER TUN KANN — und weil es keinen Selbstbedienungsweg gibt,
  // blieb ihm nur Raten. Der zweite Teil sagt beides, was er braucht: an wen er sich wendet (den
  // Admin) und worum er bittet (die Verlängerung der Befristung). Die Lage bleibt dabei VORNE; wer
  // nur noch „Bitte vom Admin verlängern lassen." läse, wüsste nicht, warum er draussen steht.
  //
  // DER TEXT NENNT WEITERHIN WEDER DATUM NOCH KONTO NOCH EINEN NAMENTLICHEN ZUSTÄNDIGEN, und das
  // ist keine Auslassung, sondern der Grund, aus dem er überhaupt EIN Satz sein kann: er steht vor
  // jedem abgelaufenen Zugang gleich da und weiss von alldem nichts. „Admin" ist eine Rolle und
  // kein Name — die kennt der Katalog. Ein Datum, das er nicht kennt, wäre eine Erfindung; ein
  // Link auf eine Selbstbedienung, die es nicht gibt, eine Sackgasse mit Wegweiser.
  // Gehalten von D5/D6 in `tests/gast-nutzerweg/gesperrter-gast-liest-seinen-satz.test.ts`.
  //
  // DIE BAUFORM IST DIE VON `OIDC_ACCOUNT_MISSING` weiter unten („… Bitte vom Admin anlegen
  // lassen."): erst die Lage, dann der eine Handgriff, der sie auflöst. Zwei Sätze derselben Form
  // für zwei Lagen, die derselbe Mensch auflöst.
  ACCESS_EXPIRED: {
    de: "Ihr Zugang ist abgelaufen. Bitte vom Admin verlängern lassen.",
    en: "Your access has expired. Please ask an administrator to extend it.",
    nl: "Je toegang is verlopen. Vraag een beheerder om deze te verlengen.",
  },
  // JOB 4011: der Nachbar von ACCESS_EXPIRED und ausdrücklich nicht dasselbe. Dort ist eine
  // Befristung ABGELAUFEN und der Satz steht vor dem Gast; hier hat ein ADMIN einen Zeitpunkt
  // eingegeben, den das Produkt nicht lesen kann, und es ist noch gar nichts geschehen.
  //
  // ER LÖST „Unerwarteter Fehler." AB. Bis hierher warf `setAccessExpiry` für ein unlesbares Datum
  // `INTERNAL` (`service.ts:427` am Stand b0315de), und `service.ts:402-406` nannte den eigenen
  // Satz selbst als offenen Auftrag: „Es gibt keinen eigenen Meldungstext für diesen Fall; der
  // Admin liest ‚Unerwarteter Fehler.'". Ein Tippfehler ist aber kein Serverfehler — und ein Satz,
  // der nicht sagt, was falsch war, lässt den Admin denselben Fehler noch einmal machen.
  //
  // DER SATZ NENNT DIE FORM UND NICHT DIE REGEL. Datum, Uhrzeit und Zeitzone sind genau die drei
  // Stücke, deren Fehlen `ISO_ZEITSTEMPEL` (`service.ts:47`) abweist — „2026-09-11" (ohne Uhrzeit)
  // und „2026-09-11T12:00:00" (ohne Zone) sind die beiden Eingaben, die ein Mensch wirklich tippt.
  // Das Beispiel steht dabei, weil eine Formbeschreibung ohne Beispiel niemanden weiterbringt.
  //
  // NICHT für einen fremden TYP (Array, Zahl, Objekt): den kann keine Oberfläche erzeugen, er
  // behält `INTERNAL` (routes.ts, die Formwachen beider Wege).
  ACCESS_EXPIRY_UNREADABLE: {
    de: "Ablaufdatum nicht lesbar. Bitte einen vollständigen Zeitpunkt mit Datum, Uhrzeit und Zeitzone angeben, zum Beispiel 2026-12-31T23:59:00Z.",
    en: "The expiry date is not readable. Please enter a complete point in time with date, time and time zone, for example 2026-12-31T23:59:00Z.",
    nl: "De vervaldatum is niet leesbaar. Voer een volledig tijdstip in met datum, tijd en tijdzone, bijvoorbeeld 2026-12-31T23:59:00Z.",
  },
  WEAK_PASSWORD: {
    de: "Passwort muss mindestens 8 Zeichen haben.",
    en: "Password must be at least 8 characters long.",
    nl: "Het wachtwoord moet minstens 8 tekens lang zijn.",
  },
  EMAIL_TAKEN: {
    de: "E-Mail ist bereits vergeben.",
    en: "This email address is already in use.",
    nl: "Dit e-mailadres is al in gebruik.",
  },
  OIDC_ACCOUNT_MISSING: {
    de: "Kein Konto für diese E-Mail. Bitte vom Admin anlegen lassen.",
    en: "There is no account for this email address. Please ask an administrator to create one.",
    nl: "Er is geen account voor dit e-mailadres. Vraag een beheerder om er een aan te maken.",
  },
  ACCOUNT_NOT_FOUND: {
    de: "Konto nicht gefunden.",
    en: "Account not found.",
    nl: "Account niet gevonden.",
  },
  SELF_DEMOTION_FORBIDDEN: {
    de: "Rollenänderung nicht erlaubt: Ein Admin kann sich die Admin-Rolle nicht selbst entziehen.",
    en: "Role change not allowed: administrators cannot remove their own admin role.",
    nl: "Rolwijziging niet toegestaan: beheerders kunnen hun eigen beheerdersrol niet verwijderen.",
  },
  LAST_ADMIN_DEMOTION: {
    de: "Der letzte aktive Admin kann nicht herabgestuft werden — sonst wäre niemand mehr verwaltungsberechtigt.",
    en: "The last active administrator cannot be demoted, as no one would be left to administer the system.",
    nl: "De laatste actieve beheerder kan niet worden gedegradeerd, omdat dan niemand het systeem meer kan beheren.",
  },
  CURRENT_PASSWORD_INCORRECT: {
    de: "Aktuelles Passwort ist falsch.",
    en: "Your current password is incorrect.",
    nl: "Je huidige wachtwoord is onjuist.",
  },
  // R-0582: ein Konto ohne lokales Passwort (reines SSO) bestätigt eine neue E-Mail über eine
  // erneute Anmeldung beim eigenen Anbieter — der Satz nennt genau diesen Weg.
  SSO_CONFIRMATION_REQUIRED: {
    de: "Bitte bestätige die neue E-Mail zuerst mit einer erneuten SSO-Anmeldung.",
    en: "Please confirm the new email address by signing in with SSO again first.",
    nl: "Bevestig het nieuwe e-mailadres eerst door opnieuw via SSO aan te melden.",
  },
  RESET_TOKEN_INVALID: {
    de: "Reset-Token ungültig oder abgelaufen.",
    en: "The password reset link is invalid or has expired.",
    nl: "De link om je wachtwoord opnieuw in te stellen is ongeldig of verlopen.",
  },
  LAST_ADMIN_DELETION: {
    de: "Der letzte aktive Admin kann nicht gelöscht werden — sonst wäre niemand mehr verwaltungsberechtigt.",
    en: "The last active administrator cannot be deleted, as no one would be left to administer the system.",
    nl: "De laatste actieve beheerder kan niet worden verwijderd, omdat dan niemand het systeem meer kan beheren.",
  },
  USER_NOT_FOUND: {
    de: "Nutzer nicht gefunden.",
    en: "User not found.",
    nl: "Gebruiker niet gevonden.",
  },
  INTERNAL: {
    de: "Unerwarteter Fehler.",
    en: "An unexpected error occurred.",
    nl: "Er is een onverwachte fout opgetreden.",
  },
  NOT_SIGNED_IN: {
    de: "Nicht angemeldet.",
    en: "You are not signed in.",
    nl: "Je bent niet aangemeld.",
  },
  ADMIN_REQUIRED: {
    de: "Adminrecht erforderlich.",
    en: "Administrator access is required.",
    nl: "Beheerdersrechten zijn vereist.",
  },
  // JOB 3792: der Nachbar von ADMIN_REQUIRED und ausdrücklich nicht dasselbe. „Adminrecht
  // erforderlich" nennt EINE Rolle; hier fehlt ein bestimmtes Recht, und welches, ist die einzige
  // Auskunft darüber, was dem Konto fehlt — sie bleibt deshalb im Satz. Der Rechtename wird in
  // KEINER Sprache übersetzt: `ko.create` ist eine Kennung des Systems, kein Wort.
  //
  // DER EINZIGE EINTRAG MIT EINER EINSETZSTELLE. `%s` nimmt den Rechtenamen auf, den
  // `services/app/src/http.ts` mitgibt; ohne Wert bleibt `%s` sichtbar stehen (siehe `meldung()`).
  // Der deutsche Wortlaut ist zeichengleich mit dem Literal, das bis JOB 3792 in `http.ts` stand —
  // fünf Bestandstests pinnen ihn wörtlich, und `tests/q9-rechtefehler/` misst ihn am Draht.
  PERMISSION_MISSING: {
    de: "Recht fehlt: %s",
    en: "Missing permission: %s",
    nl: "Ontbrekend recht: %s",
  },
  // JOB 3956: der Nachbar von PERMISSION_MISSING und ausdrücklich nicht dasselbe. Dort FEHLT ein
  // bestimmtes Recht, und der Satz nennt es; hier fehlt das Recht an DIESER Handlung, ohne Namen.
  // Der deutsche Wortlaut ist zeichengleich mit dem Literal, das bis JOB 3956 im damaligen
  // RBAC-Wächter `services/rbac/src/guard.ts` stand. R-1349: der Wächter ist entfernt (kein
  // Aufrufer); gesendet wird der Satz von `requireVisibleDraft(…, { nurAutor: true })` in
  // `services/app/src/routes/capture-routes.ts`, gemessen in `tests/q9-entwurfsfehler/` (G1–G4).
  PERMISSION_DENIED: {
    de: "Keine Berechtigung.",
    en: "You do not have permission.",
    nl: "Je hebt geen toestemming.",
  },
  // JOB 3956 · DIE ZWEI SÄTZE DES ENTWURFS-LADEWEGS (`services/app/src/routes/capture-routes.ts`).
  // Sie sind ZWEI und nicht einer: „gibt es nicht" und „gehört jemand anderem" sind zwei Lagen mit
  // zwei verschiedenen Wegen zurück, und ein gemeinsamer Satz schickte die Hälfte der Betroffenen in
  // die falsche Richtung (gehalten von F4 in `tests/q9-entwurfsfehler/`).
  //
  // DIE ASCII-SCHREIBWEISE „verfuegbar" IST ABSICHT UND EIN BEFUND, kein Versehen: mehrere
  // Bestandstests pinnen den deutschen Satz wörtlich (u. a.
  // `tests/entwurf-fortsetzen-fehlersatz/serversatz-bis-blatt.test.tsx:174`). Sie zu berichtigen wäre
  // eine Wortlautänderung und ein zweiter Zweck; die deutsche Fassung bleibt deshalb zeichengleich
  // mit dem früheren Literal. EN und NL erben den fehlenden Umlaut NICHT — sie sind richtig
  // geschrieben.
  //
  // aufnahme:20260922:gesamt-leserechte (R-0239, Entscheidung J24 vom 13.08.2026: „404"): der
  // zweite Satz (`DRAFT_NOT_VISIBLE`, „Entwurf nicht verfuegbar.") ist entfallen. Er war genau die
  // Auskunft „gibt es, gehört jemand anderem" — und damit die Existenzauskunft über einen Entwurf,
  // den der Fragende nicht sehen darf („403 verraet, dass der Entwurf existiert"). Ein nicht
  // sichtbarer Entwurf antwortet seither zeichengleich wie ein unbekannter: dieser eine Satz.
  DRAFT_NOT_FOUND: {
    de: "Entwurf nicht gefunden.",
    en: "Draft not found.",
    nl: "Concept niet gevonden.",
  },
  DRAFT_SOURCE_NOT_AVAILABLE: {
    de: "Die Quelle ist derzeit nicht verfügbar. Dein Entwurf bleibt erhalten.",
    en: "The source is currently unavailable. Your draft is preserved.",
    nl: "De bron is momenteel niet beschikbaar. Je concept blijft bewaard.",
  },
  // JOB 4249 · DER DRITTE SATZ DER ENTWURFSROUTEN, und er gehört zum ANLEGEN, nicht zum Lesen.
  // `POST /api/drafts` nimmt seit JOB 4249 die Voraussetzung `expectedOwner` entgegen — das Konto,
  // für das der Absender seine Nutzlast zusammengestellt hat (dieselbe Bauform wie
  // `expectedUpdatedAt` beim Aktualisieren). Kommt der Aufruf mit einem ANDEREN angemeldeten Konto
  // an, weil das Konto zwischen Zusammenstellen und Absenden gewechselt hat, wird NICHTS angelegt.
  //
  // WARUM NICHT `DRAFT_NOT_VISIBLE` ODER `PERMISSION_DENIED`: Beide sagen etwas Falsches. Es fehlt
  // kein Recht (das Konto darf Entwürfe anlegen), und es ist kein fremder Entwurf im Spiel — es
  // gibt noch gar keinen. Die Lage ist: dieser VORGANG gehört jemand anderem. Wer sie mit einem
  // Rechtesatz beantwortete, schickte die Betroffenen zur Rechteverwaltung statt zur Anmeldung.
  //
  // DER SATZ NENNT KEIN KONTO — weder das erwartete noch das angemeldete. Er wird von einem Konto
  // gelesen, das die fremde Arbeit nichts angeht (Auftrag Lieferung 5: derselbe Schlüssel gibt nie
  // etwas Fremdes heraus), und eine Kontokennung im Fehlertext wäre ein Leseweg an jeder
  // Berechtigung vorbei. Er sagt zwei Tatsachen über DIESEN Aufruf und den Weg zurück, sonst nichts.
  DRAFT_OWNER_MISMATCH: {
    de: "Dieser Vorgang wurde von einem anderen Konto erfasst. Es wurde nichts angelegt — melde dich mit dem Konto an, von dem er stammt.",
    en: "This entry was created by a different account. Nothing was saved — sign in with the account it belongs to.",
    nl: "Dit item is met een ander account gemaakt. Er is niets opgeslagen — meld je aan met het account waar het bij hoort.",
  },
  WORD_ORIGINAL_REQUIRED: {
    de: "Reiche diesen Word-Entwurf zusammen mit seiner Originaldatei ein.",
    en: "Submit this Word draft together with its original document.",
    nl: "Dien dit Word-concept samen met het oorspronkelijke document in.",
  },
  WORD_SELECTION_INVALID: {
    de: "Originaldatei, Markierung oder Vorgangskennung fehlt oder ist ungültig.",
    en: "The original document, selection or operation ID is missing or invalid.",
    nl: "Het oorspronkelijke document, de selectie of de bewerkingscode ontbreekt of is ongeldig.",
  },
  SELECTION_TOO_LONG: {
    de: "Der markierte Auszug ist zu groß. Wähle eine kürzere Stelle.",
    en: "The selected passage is too large. Select a shorter passage.",
    nl: "De geselecteerde passage is te groot. Selecteer een kortere passage.",
  },
  SELECTION_NOT_IN_ORIGINAL: {
    de: "Die Markierung wurde im Word-Original nicht gefunden. Wähle die Stelle erneut aus.",
    en: "The selected passage could not be found in the original document. Select it again in Word.",
    nl: "De geselecteerde passage is niet gevonden in het oorspronkelijke document. Selecteer deze opnieuw in Word.",
  },
  DOCX_TOO_LARGE: {
    de: "Die Originaldatei überschreitet die eingestellte Anhanggrenze.",
    en: "The original document exceeds the attachment size limit.",
    nl: "Het oorspronkelijke document overschrijdt de maximale bijlagegrootte.",
  },
  WORD_EVIDENCE_CHANGED: {
    de: "Der gespeicherte Entwurf trägt einen anderen Originalbeleg.",
    en: "The saved draft has different source evidence.",
    nl: "Het opgeslagen concept heeft ander bronbewijs.",
  },
  WORD_EVIDENCE_MISMATCH: {
    de: "Der Originalbeleg muss die in Word markierte Stelle enthalten.",
    en: "The source evidence must contain the passage selected in Word.",
    nl: "Het bronbewijs moet de in Word geselecteerde passage bevatten.",
  },
  // Aufnahme entwurf-in-gemeinsamen-pool-geben (R-2099) · der Eingabefehler des Pool-Schalters
  // (`PUT /api/drafts/:id/pool`): der Rumpf trägt keinen Wahrheitswert `imPool`. Es ändert sich
  // nichts am Entwurf. Gemessen in EN und NL in `tests/entwurf-pool/pool-rechte.test.ts` (A3b/A3c).
  DRAFT_POOL_INVALID: {
    de: "Ob der Entwurf im gemeinsamen Pool liegt, braucht die Angabe imPool: true oder false. Es wurde nichts geändert.",
    en: "Whether the draft is in the shared pool needs imPool: true or false. Nothing was changed.",
    nl: "Of het concept in de gedeelde pool staat, vraagt imPool: true of false. Er is niets gewijzigd.",
  },
  REGISTRATION_DISABLED: {
    de: "Registrierung nur per Einladung.",
    en: "Registration is by invitation only.",
    nl: "Registreren kan alleen op uitnodiging.",
  },
  REGISTRATION_RATE_LIMITED: {
    de: "Zu viele Registrierungen. Bitte später erneut versuchen.",
    en: "Too many registrations. Please try again later.",
    nl: "Te veel registraties. Probeer het later opnieuw.",
  },
  NAME_REQUIRED: {
    de: "Name ist erforderlich.",
    en: "A name is required.",
    nl: "Een naam is vereist.",
  },
  EMAIL_REQUIRED: {
    de: "Gültige E-Mail ist erforderlich.",
    en: "A valid email address is required.",
    nl: "Een geldig e-mailadres is vereist.",
  },
  LOGIN_RATE_LIMITED: {
    de: "Zu viele Anmeldeversuche. Bitte später erneut versuchen.",
    en: "Too many sign-in attempts. Please try again later.",
    nl: "Te veel aanmeldpogingen. Probeer het later opnieuw.",
  },
  RESET_RATE_LIMITED: {
    de: "Zu viele Versuche. Bitte später erneut versuchen.",
    en: "Too many attempts. Please try again later.",
    nl: "Te veel pogingen. Probeer het later opnieuw.",
  },
  OIDC_DISABLED: {
    de: "SSO ist nicht konfiguriert.",
    en: "SSO is not configured.",
    nl: "SSO is niet geconfigureerd.",
  },
  OIDC_STATE_INVALID: {
    de: "SSO-Status ungültig.",
    en: "The SSO state is invalid.",
    nl: "De SSO-status is ongeldig.",
  },
  OIDC_LOGIN_FAILED: {
    de: "SSO-Anmeldung fehlgeschlagen.",
    en: "SSO sign-in failed.",
    nl: "Aanmelden via SSO is mislukt.",
  },
  ALREADY_SETUP: {
    de: "Instanz ist bereits eingerichtet.",
    en: "This instance has already been set up.",
    nl: "Deze instantie is al ingesteld.",
  },
  UNKNOWN_ROLE: {
    de: "Unbekannte Rolle.",
    en: "Unknown role.",
    nl: "Onbekende rol.",
  },
  OIDC_UNREACHABLE: {
    de: "Anmeldedienst antwortet nicht.",
    en: "The sign-in service is not responding.",
    nl: "De aanmelddienst reageert niet.",
  },
  // R-0562: die eigene Zwei-Faktor-Anmeldung (Bestätigungscode vom zweiten Gerät).
  SECOND_FACTOR_REQUIRED: {
    de: "Bitte den Bestätigungscode aus der Authenticator-App eingeben.",
    en: "Please enter the confirmation code from your authenticator app.",
    nl: "Voer de bevestigingscode uit je authenticator-app in.",
  },
  SECOND_FACTOR_INVALID: {
    de: "Bestätigungscode falsch oder abgelaufen.",
    en: "The confirmation code is incorrect or has expired.",
    nl: "De bevestigingscode is onjuist of verlopen.",
  },
  SECOND_FACTOR_CHALLENGE_INVALID: {
    de: "Die Anmeldung ist abgelaufen. Bitte erneut mit E-Mail und Passwort anmelden.",
    en: "The sign-in has expired. Please sign in again with email and password.",
    nl: "De aanmelding is verlopen. Meld je opnieuw aan met e-mailadres en wachtwoord.",
  },
  SECOND_FACTOR_RATE_LIMITED: {
    de: "Zu viele falsche Bestätigungscodes. Bitte später erneut versuchen.",
    en: "Too many incorrect confirmation codes. Please try again later.",
    nl: "Te veel onjuiste bevestigingscodes. Probeer het later opnieuw.",
  },
  SECOND_FACTOR_ALREADY_ACTIVE: {
    de: "Die Zwei-Faktor-Anmeldung ist bereits eingerichtet.",
    en: "Two-factor sign-in is already set up.",
    nl: "Aanmelden in twee stappen is al ingesteld.",
  },
  SECOND_FACTOR_NOT_ACTIVE: {
    de: "Die Zwei-Faktor-Anmeldung ist nicht eingerichtet.",
    en: "Two-factor sign-in is not set up.",
    nl: "Aanmelden in twee stappen is niet ingesteld.",
  },
  SECOND_FACTOR_SETUP_MISSING: {
    de: "Die Einrichtung ist abgelaufen. Bitte neu beginnen.",
    en: "The setup has expired. Please start again.",
    nl: "De instelling is verlopen. Begin opnieuw.",
  },
  SECOND_FACTOR_PASSWORD_ACCOUNT_ONLY: {
    de: "Die eigene Zwei-Faktor-Anmeldung gibt es nur für Konten mit Passwort.",
    en: "Two-factor sign-in is only available for accounts with a password.",
    nl: "Aanmelden in twee stappen is alleen beschikbaar voor accounts met een wachtwoord.",
  },
  // R-0541: die Anmeldung mit Passwort ist abgeschaltet, es gilt nur der Firmen-Login.
  PASSWORD_LOGIN_DISABLED: {
    de: "Die Anmeldung mit Passwort ist auf dieser Instanz abgeschaltet. Bitte über den Firmen-Login (SSO) anmelden.",
    en: "Password sign-in is switched off on this instance. Please sign in with your company login (SSO).",
    nl: "Aanmelden met een wachtwoord is op deze instantie uitgeschakeld. Meld je aan via de bedrijfslogin (SSO).",
  },
  // R-0541 (Ben, Nacharbeit 2): das Passwort ist abgeschaltet, der Firmen-Login aber noch nicht
  // eingerichtet. Die Sperre gilt trotzdem — der Satz sagt, wer das auflöst.
  SSO_ONLY_NOT_CONFIGURED: {
    de: "Die Anmeldung mit Passwort ist abgeschaltet, der Firmen-Login ist aber noch nicht eingerichtet. Bitte die IT bitten, die Anbieterwerte zu ergänzen.",
    en: "Password sign-in is switched off, but the company login has not been set up yet. Please ask your IT team to add the provider settings.",
    nl: "Aanmelden met een wachtwoord is uitgeschakeld, maar de bedrijfslogin is nog niet ingericht. Vraag je IT-afdeling de gegevens van de aanbieder aan te vullen.",
  },
  // R-0560: die SAML-Anmeldung.
  SAML_DISABLED: {
    de: "SAML ist nicht konfiguriert.",
    en: "SAML is not configured.",
    nl: "SAML is niet geconfigureerd.",
  },
  SAML_LOGIN_FAILED: {
    de: "Die Anmeldung über den Firmen-Login (SAML) ist fehlgeschlagen. Bitte erneut anmelden.",
    en: "Signing in with the company login (SAML) failed. Please sign in again.",
    nl: "Aanmelden via de bedrijfslogin (SAML) is mislukt. Meld je opnieuw aan.",
  },
} as const satisfies Record<string, Record<Sprache, string>>;

export type Meldungsschluessel = keyof typeof MELDUNGEN;

/**
 * Unbekannte Schlüssel geben weder Diagnosen noch interne Kennungen nach außen.
 *
 * JOB 3792 · DIE EINSETZSTELLE. `werte` füllt die `%s` des Satzes, von links nach rechts. Der
 * Parameter ist OPTIONAL und die Signatur damit abwärtskompatibel: jeder heutige Aufruf liefert
 * denselben Satz wie zuvor, und kein Bestandstext trägt ein `%s` (gemessen in
 * `tests/q9-rechtefehler/rechtetor-sprachfaelle.test.ts` Q5e).
 *
 * VIER REGELN, jede einzeln gemessen (Q5a–Q5d):
 *   · Ohne Werte bleibt `%s` STEHEN. Keine stille Leerung — ein Satz, dem der Wert fehlt, soll
 *     auffallen und nicht so aussehen, als sei er vollständig.
 *   · Überzählige Werte werden ignoriert; zu wenige lassen die restlichen `%s` stehen.
 *   · Ersetzt wird von links nach rechts.
 *   · Ein eingesetzter Wert wird NICHT erneut nach `%s` durchsucht. Das leistet `replace` mit
 *     globalem Muster von selbst: es läuft über die VORLAGE, nicht über das Ergebnis. Und weil der
 *     Ersatz aus einer FUNKTION kommt, ist `$&` im Wert ein Zeichen und kein Sonderzeichen.
 */
export function meldung(
  schluessel: string,
  sprache?: string,
  werte: readonly string[] = [],
): string {
  const key = Object.hasOwn(MELDUNGEN, schluessel)
    ? (schluessel as Meldungsschluessel)
    : "INTERNAL";
  const text = MELDUNGEN[key][sprache === "en" || sprache === "nl" ? sprache : "de"];
  let naechster = 0;
  return text.replace(/%s/g, (stelle) => werte[naechster++] ?? stelle);
}

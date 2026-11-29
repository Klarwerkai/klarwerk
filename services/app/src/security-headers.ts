import fastifyHelmet from "@fastify/helmet";
import type { FastifyInstance, FastifyRequest } from "fastify";
import { leseOfficeEditorUmgebung } from "./office-artikel";
import { leseM365Mandanten, wordAddinFrameAncestors } from "./office-host";

// WP-KLARA-1b (bens Sicherheits-Befunde K1/K2): Security-Header als EXPORTIERTE Produktionsfunktion —
// server.ts verdrahtet exakt diese Registrierung, und der Header-Matrix-Test (tests/app/
// word-addin-csp.test.ts) prüft DIESELBE Funktion per echtem HTTP-inject (kein Quelltext-String-Pin,
// keine Test-Kopie, keine Drift). Gleiches Muster wie registerNoindexHook (WP-E2).

// K1: die CSP-Ausnahme fürs Word-Taskpane ist EXAKT an die real ausgelieferte kanonische Menge
// gebunden — keine Präfixe, keine Regex. WP-D10b (bens Hinweis): NUR das Taskpane braucht die Ausnahme —
// die beiden Manifest-Icons (icon-32/80.png) sind statische Bilder, die der Office-Host per <img>/HTTP
// lädt; weder frame-ancestors noch die Skript-/CDN-Direktiven spielen dort eine Rolle → sie behalten die
// strikte globale CSP. Jede weitere Ausnahme muss hier BEWUSST eingetragen werden.
// JOB 4076 (OFFICE-WEB-ANMELDUNG): DER ZWEITE EINTRAG, UND WARUM ER EINER SEIN MUSS.
// `/word-addin/anmeldung.html` ist die Dialogseite, die der Anmeldeknopf des Taskpane im
// Office-Dialog oeffnet. Sie laedt `office.js` von derselben Microsoft-CDN wie das Taskpane, weil
// sie `Office.context.ui.messageParent` braucht — ohne diese Ausnahme blockiert die strikte globale
// CSP (`script-src 'self'`) das Skript, und der Dialog koennte seine Anmeldung nicht weitergeben.
// Sie ist TOP-LEVEL und wird nie eingebettet; `frame-ancestors` spielt fuer sie keine Rolle und
// wird ihr auch nicht gebraucht — sie faehrt die GEMEINSAME Ausnahme (WORD_ADDIN_CSP unten), weil
// eine zweite CSP-Konstante fuer eine Direktive Unterschied die Fassung waere, die als Erste
// veraltet. Die exakte, fail-closed Pfadpruefung darunter bleibt unveraendert; alles, was nicht
// byte-genau einem dieser zwei Strings entspricht, behaelt die strikte globale CSP.
export const WORD_ADDIN_CSP_PATHS: readonly string[] = [
  "/word-addin/taskpane.html",
  "/word-addin/anmeldung.html",
  "/word-addin/begleitung.html",
  "/word-addin/quellrueckkehr.html",
];

// aufnahme:20260922:excel-erster-weg (KO-04-01): DAS AUFGABENFENSTER FÜR EXCEL UND POWERPOINT.
// Es ist ein zweites Taskpane mit demselben Bedarf wie das Word-Taskpane: office.js von der
// Microsoft-CDN, Einbettung durch Excel bzw. PowerPoint im Browser (dieselben Office-Herkünfte,
// `office-host.ts`) samt der eingetragenen SharePoint-Mandanten. Eine EIGENE Liste, damit die
// Word-Menge (oben, am Draht gepinnt) unverändert bleibt; dieselbe exakte, fail-closed Prüfung.
// Die Anmeldung nutzt die vorhandene Dialogseite `/word-addin/anmeldung.html` — kein zweiter Dialog.
export const OFFICE_ADDIN_CSP_PATHS: readonly string[] = ["/office-addin/taskpane.html"];

// K2: die Einbettungs-Erlaubnis (`frame-ancestors`) steht seit JOB 4016 NICHT mehr hier. Sie ist
// eine Kenntnis über Microsofts Office-Runtime und keine Eigenschaft dieser CSP-Konstante; ihr Ort
// ist `office-host.ts` — dort stehen die belegten Hosts, ihre Herkunft, die bewusst NICHT
// freigegebenen Plattformfamilien und die exakte Prüfung samt Gegenprobe. Diese Datei setzt nur
// noch ein, was von dort kommt (`wordAddinFrameAncestors`) — samt den SharePoint-Herkünften der
// Mandanten, die die Installation in KLARWERK_M365_MANDANTEN einträgt (gelesen EINMAL beim
// Registrieren, siehe `registerSecurityHeaders`).
// Cookie-Hinweis (bens explizite Warnung): das Session-Cookie bleibt SameSite=Lax — NICHT auf None
// ändern, um Word-Online-iframe-Sessions zu „reparieren"; das wäre eine eigene, bewusste
// CSRF-Risiko-Entscheidung und ist NICHT Teil dieser Ausnahme.
function wordAddinCsp(mandanten: readonly string[] = []): string {
  return [
    "default-src 'self'",
    "script-src 'self' 'unsafe-inline' https://appsforoffice.microsoft.com",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data:",
    "connect-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    wordAddinFrameAncestors(mandanten),
  ].join("; ");
}

/** Die Ersatz-CSP OHNE eingetragene Mandanten — so, wie sie vor KLARWERK_M365_MANDANTEN hiess. */
export const WORD_ADDIN_CSP = wordAddinCsp();

// AUFTRAG-mega15 Block C (bens SB-3) — `upgrade-insecure-requests` NUR auf echten HTTPS-Antworten.
//
// Der Befund: die Direktive stammt aus den helmet-Vorgaben (useDefaults) und stand deshalb auf
// JEDER Antwort, auch auf plain HTTP. Chromium und Firefox nehmen 127.0.0.1 davon aus, WebKit nicht:
// es zieht jede gleich-origin Unterressource auf https hoch, ein ohne TLS ausgelieferter Server
// antwortet darauf nicht, alle Ressourcen scheitern — die Seite bleibt WEISS. Das trifft jede
// lokale oder interne plain-HTTP-Installation, die jemand mit Safari öffnet.
//
// bens Einordnung, die den Fix trägt: „Auf einer HTTP-Antwort kann die Direktive kein fehlendes TLS
// erzeugen; dort schafft sie in WebKit nur die weisse Seite." Sie hat also auf HTTP keinen
// Sicherheitsnutzen, den man abwägen müsste — sie ist dort schlicht falsch am Platz.
//
// Pedis Entscheidung: der Fix steckt IM PRODUKT, nicht in einer Reverse-Proxy-Anleitung. Er wirkt
// deshalb auch dort, wo niemand einen Proxy einrichtet.
export const UPGRADE_INSECURE_REQUESTS = "upgrade-insecure-requests";

// Aufnahme `gesamt-tls-betrieb` · R-0837 (KLLM-73): EIN QUELLSTAND FÜR INSEL UND PRODUKTION.
//
// Der Inselbauer (`scripts/insel/build-current-release.mjs`) schrieb früher im ausgelieferten Paket
// `hsts: false` und `upgradeInsecureRequests: null` in `server.ts` — ein Eingriff, der vom
// Quellstand abwich und seit dem Umzug der Registrierung hierher ins Leere griff. Er ist entfernt.
// Was lokal ohne Zertifikat die weiße Seite erzeugte, ist die Direktive oben; sie steht nur noch
// auf echtem HTTPS. HSTS bleibt bewusst auf jeder Antwort: ein Browser wertet den Kopf nur aus,
// wenn er ihn über eine fehlerfreie HTTPS-Verbindung erhält (RFC 6797 §8.1), auf plain HTTP greift
// er also nicht. An `isHttpsRequest` gekoppelt fiele er in der Produktion weg, solange der Proxy
// weder vertraut (`KLARWERK_TRUST_PROXY`) noch per TLS angebunden ist (R-2057) — dort aber muss er
// greifen. Die Insel startet ebenfalls mit NODE_ENV=production; NODE_ENV trennt die Wege nicht.
// Belegt in `tests/app/csp-upgrade-insecure-requests.test.ts` (R-0837).

// Ist DIESE Antwort wirklich über HTTPS unterwegs?
//
// `request.protocol` ist Fastifys eigene Auskunft. Ohne Proxy liest sie den TLS-Zustand des Sockets
// (`raw.socket.encrypted`). MIT Proxy wertet sie `X-Forwarded-Proto` aus — aber AUSSCHLIESSLICH,
// wenn die Gegenstelle laut `trustProxy` vertrauenswürdig ist. Genau das ist bens Auflage: die
// Proxy-Signale laufen über die bereits gehärtete Trust-Proxy-Konfiguration (`resolveTrustProxy`,
// addon-auth-throttle.ts; verdrahtet in build-app.ts:573) und über NICHTS sonst. Ein beliebiger
// Client, der `X-Forwarded-Proto: https` mitschickt, bewirkt damit nichts — belegt im Header-Test.
//
// Eine Sonderregel am `Host`-Header hat ben ausdrücklich verworfen; sie steht hier bewusst nicht.
export function isHttpsRequest(request: FastifyRequest): boolean {
  return request.protocol === "https";
}

// Hängt die Direktive an eine bestehende CSP — genau einmal, und nur wenn es überhaupt eine CSP gibt.
export function withUpgradeInsecureRequests(csp: string): string {
  const value = csp.trim().replace(/;$/, "");
  if (value.length === 0 || value.split(";").some((d) => d.trim() === UPGRADE_INSECURE_REQUESTS)) {
    return csp;
  }
  return `${value}; ${UPGRADE_INSECURE_REQUESTS}`;
}

// K1: fällt dieser Request-Pfad in die Word-Add-in-CSP-Ausnahme? NUR Query/Fragment strippen, dann
// EXAKTER String-Vergleich gegen die kanonische Menge. Bewusst KEINE weitere Normalisierung/Dekodierung:
// alles, was nicht byte-genau einem der kanonischen Strings entspricht — /word-addin/../x,
// /word-addinX/…, //word-addin/…, %2e-Encoding-Varianten, Groß-/Kleinschreibung, Trailing-Slash —
// matcht schlicht NICHT und behält fail-closed die strikte globale CSP (frame-ancestors 'none').
export function isWordAddinCspPath(rawUrl: string | undefined): boolean {
  return WORD_ADDIN_CSP_PATHS.includes(pfadOhneQuery(rawUrl));
}

/** Dasselbe für das Excel-/PowerPoint-Fenster — exakter Vergleich, keine Präfixe. */
export function isOfficeAddinCspPath(rawUrl: string | undefined): boolean {
  return OFFICE_ADDIN_CSP_PATHS.includes(pfadOhneQuery(rawUrl));
}

function pfadOhneQuery(rawUrl: string | undefined): string {
  return (rawUrl ?? "").split("?")[0]?.split("#")[0] ?? "";
}

// Die Mandanten-Herkünfte gelten nur für eingebettete Aufgaben- und Begleitfenster.
// Die Dialogseite ist top-level und behält die Ersatz-CSP ohne Mandanten.
const TASKPANE_PATH = "/word-addin/taskpane.html";
const TASKPANE_PATHS: readonly string[] = [
  TASKPANE_PATH,
  "/word-addin/begleitung.html",
  ...OFFICE_ADDIN_CSP_PATHS,
];

// ================================================================================================
// WORD-HOST-GESAMTWEG (Realhostbeleg 05.10.2026) — DIE DIALOGSEITE DARF DEN OFFICE-OPENER NICHT KAPPEN.
// ================================================================================================
//
// Gemessen in Word für das Web: der Dialog meldete „Signed in", die Anmeldung kam im
// Seitenfenster nie an, und office.js warf beim Start `Sys.ArgumentNullException … conversationId`.
// Word im Web öffnet `/word-addin/anmeldung.html` als EIGENES Browserfenster aus einem Office-Rahmen
// FREMDER Herkunft; office.js im Dialog findet seine Gegenstelle über diese Opener-Beziehung.
// helmet setzt global `Cross-Origin-Opener-Policy: same-origin`. Für ein Dokument, das ein
// fremder Opener geöffnet hat, erzwingt das einen Wechsel der Browsing-Context-Group: `opener`
// wird getrennt, `window.name` geleert — die Kennung des Gesprächs ist weg, `messageParent` hat
// keine Gegenstelle. Der Live-Kopf trug genau diesen Wert (HOST-20261005/LIVE-anmeldung.html.headers).
//
// DIE KORREKTUR IST SO ENG WIE MÖGLICH: NUR dieser eine Pfad (Query/Fragment abgestreift, sonst
// byte-genau; der Dialog trägt `?_host_Info=…`) bekommt `unsafe-none` — der Wert, der die
// Opener-Beziehung bestehen lässt. Alles andere, das Taskpane eingeschlossen (ein iframe, für den
// COOP ohnehin nicht gilt), behält `same-origin`. Keine CSP-, Cookie- oder Anmeldeänderung: der
// Übergabeweg (`messageParent` → einmaliger Code → `/api/auth/office-handover/redeem`) bleibt
// derselbe. Die Weiterleitungen des SSO-Rückwegs sind 302-Antworten, für die der Kopf nicht gilt;
// ihr Ziel ist wieder diese Seite.
export const OFFICE_DIALOG_PATH = "/word-addin/anmeldung.html";
export const OFFICE_DIALOG_COOP = "unsafe-none";

export function isOfficeDialogPath(rawUrl: string | undefined): boolean {
  const pfad = pfadOhneQuery(rawUrl);
  // The source dialog opens a dedicated SPA entry and then navigates client-side to
  // its versioned source. Only these two top-level documents keep the Office opener.
  return (
    pfad === OFFICE_DIALOG_PATH ||
    pfad === "/word-quelle" ||
    pfad === "/word-addin/quellrueckkehr.html"
  );
}

// Globale Security-Header (helmet) + die exakt gebundene Word-Add-in-CSP-Ausnahme. Alle Routen außer
// dem kanonischen Taskpane-Pfad behalten die strikte globale CSP inkl. frame-ancestors 'none'
// und X-Frame-Options.
//
// KLARWERK_M365_MANDANTEN wird HIER, einmal beim Start, gelesen und ausgewertet (`office-host.ts`).
// Jeder verworfene Eintrag steht mit Grund im Startprotokoll; er gelangt nie in die Direktive,
// gültige Einträge daneben wirken weiter (fail-closed). Der Umgebungssatz ist ein Parameter, damit
// der Test denselben Weg mit eigenem Wert am echten Server messen kann.
export async function registerSecurityHeaders(
  app: FastifyInstance,
  env: NodeJS.ProcessEnv = process.env,
): Promise<void> {
  const NICHT_IN_DER_DIREKTIVE = "Er erscheint NICHT in frame-ancestors des Word-Taskpanes.";
  const { mandanten, verworfen } = leseM365Mandanten(env.KLARWERK_M365_MANDANTEN);
  for (const { eintrag, grund } of verworfen) {
    app.log.warn(
      `KLARWERK_M365_MANDANTEN: Eintrag ${JSON.stringify(eintrag)} verworfen — ${grund}. ${NICHT_IN_DER_DIREKTIVE}`,
    );
  }
  if (mandanten.length > 0) {
    app.log.info(
      `KLARWERK_M365_MANDANTEN: Word im Browser darf Klara aus den SharePoint-Herkünften von ${mandanten.join(", ")} einbetten.`,
    );
  }
  const taskpaneCsp = wordAddinCsp(mandanten);
  const ersatzCsp = (rawUrl: string): string =>
    TASKPANE_PATHS.includes(pfadOhneQuery(rawUrl)) ? taskpaneCsp : WORD_ADDIN_CSP;
  // produkt:20261007:office-artikel-editor (Plan 3.1): die Artikelseite bettet den Office-Editor
  // per Formular-POST in ein iframe. Dafür bekommen `frame-src` und `form-action` GENAU die eine
  // Editor-Herkunft aus KLARWERK_OFFICE_EDITOR_URL — keine Platzhalterfamilie. Ohne vollständige
  // Einrichtung bleibt alles bei `'self'`.
  const office = leseOfficeEditorUmgebung(env);
  const editorHerkunft = office.eingerichtet ? [office.umgebung.editorHerkunft] : [];

  await app.register(fastifyHelmet, {
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        // Aufnahme `gesamt-ocr` · R-0151 (Nacharbeit 13): `'wasm-unsafe-eval'` erlaubt NUR das
        // Übersetzen von WebAssembly — den Kern der Bild-Texterkennung (tesseract.js-core), der als
        // gleichherkünftige Datei ausgeliefert wird. Kein `eval` von JavaScript, keine fremde
        // Herkunft. Ohne ihn scheiterte jede Erkennung in der ausgelieferten Anwendung (gemessen mit
        // `tests-smoke/ocr-technische-probe-browser.spec.ts`, fiktives Bild).
        scriptSrc: ["'self'", "'wasm-unsafe-eval'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        imgSrc: ["'self'", "data:"],
        fontSrc: ["'self'"],
        connectSrc: ["'self'"],
        objectSrc: ["'none'"],
        baseUri: ["'self'"],
        frameSrc: ["'self'", ...editorHerkunft],
        formAction: ["'self'", ...editorHerkunft],
        frameAncestors: ["'none'"],
        // AUFTRAG-mega15 Block C (bens SB-3): helmets Vorgabe setzt `upgrade-insecure-requests`
        // global. `null` nimmt sie aus der Vorgabemenge heraus; der onSend-Hook unten setzt sie
        // stattdessen NUR auf Antworten, die wirklich über HTTPS gehen.
        upgradeInsecureRequests: null,
      },
    },
    hsts: { maxAge: 31_536_000, includeSubDomains: true, preload: true },
  });

  // WP-KLARA-1: das Word-Taskpane MUSS im Office-Webview einbettbar sein (Word Online lädt es im
  // iframe → frame-ancestors 'none' würde es blockieren) und lädt office.js von der offiziellen
  // Microsoft-CDN + eigenes Inline-JS/CSS (bewusst selbstenthaltende statische Seite ohne Build).
  // connect-src bleibt 'self' (API-Aufrufe sind same-origin — kein CORS-Umbau).
  // WP-E-Regel: app-globale onSend-Hooks IMMER synchron im Callback-Stil (kein async — s.
  // sync-onsend-hooks.test.ts; ein async-Hook öffnete das Doppel-Send-Fenster ERR_HTTP_HEADERS_SENT).
  app.addHook("onSend", (request, reply, payload, done) => {
    const wordAddin = isWordAddinCspPath(request.url) || isOfficeAddinCspPath(request.url);
    if (wordAddin) {
      reply.header("Content-Security-Policy", ersatzCsp(request.url));
      // X-Frame-Options kennt keine Domain-Liste — für diese exakten Pfade entfernen; die
      // CSP-frame-ancestors oben ist die präzisere, von modernen Engines bevorzugte Grenze.
      // WICHTIG (Befund der Header-Matrix, WP-KLARA-1b): helmet schreibt seine Header auf die
      // RAW-Response (res.setHeader) — reply.removeHeader() räumt nur Fastifys Header-Store und ließ
      // X-Frame-Options: SAMEORIGIN real im Draht. Beide Ebenen räumen, sonst blockt der Header die
      // Office-Einbettung trotz korrekter CSP.
      reply.removeHeader("X-Frame-Options");
      reply.raw.removeHeader("X-Frame-Options");
    }
    // Nur die Dialogseite: helmet hat `same-origin` auf die RAW-Response gelegt (derselbe Befund
    // wie bei X-Frame-Options) — beide Ebenen räumen, dann den einen Wert setzen.
    if (isOfficeDialogPath(request.url)) {
      reply.raw.removeHeader("Cross-Origin-Opener-Policy");
      reply.header("Cross-Origin-Opener-Policy", OFFICE_DIALOG_COOP);
    }
    // AUFTRAG-mega15 Block C: die Direktive kommt erst HIER dazu, und nur auf echtem HTTPS.
    // Gelesen wird die RAW-Response, weil helmet seine Header dort ablegt (derselbe Befund wie bei
    // X-Frame-Options oben); geschrieben wird über `reply.header`, das beim Senden gewinnt.
    if (isHttpsRequest(request)) {
      const current = wordAddin
        ? ersatzCsp(request.url)
        : String(
            reply.getHeader("Content-Security-Policy") ??
              reply.raw.getHeader("content-security-policy") ??
              "",
          );
      const next = withUpgradeInsecureRequests(current);
      if (next !== current) {
        reply.header("Content-Security-Policy", next);
      }
    }
    done(null, payload);
  });
}

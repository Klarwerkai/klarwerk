import { type Browser, chromium } from "playwright";
import { afterAll, beforeAll, expect, it } from "vitest";
import { assembleServices, buildApp, inMemoryRepos } from "../../services/app/src/build-app";
import { registerSecurityHeaders } from "../../services/app/src/security-headers";
import { mitFlaeche } from "../gast-nutzerweg/browserweg";
import { stelleFlaecheBereit } from "../import-wiederoeffnen-nutzerweg/strecke";
import { fachbereich } from "../teamassistenten/aufbau";

const dienste = assembleServices(inMemoryRepos());
const app = buildApp(dienste);
let basis: string;
let browser: Browser;
let quelle: Awaited<ReturnType<typeof fachbereich>>;

beforeAll(async () => {
  stelleFlaecheBereit();
  await registerSecurityHeaders(app);
  await mitFlaeche().vorListen(app);
  quelle = await fachbereich(dienste, app);
  const ada = (await dienste.auth.listUsers()).find((p) => p.name === "Ada");
  if (!ada) throw new Error("Prüfkonto fehlt");
  await dienste.validation.adminValidate(quelle.ko.id, ada.id, {
    erwarteteFassung: quelle.ko.version,
  });
  basis = await app.listen({ host: "127.0.0.1", port: 0 });
  browser = await chromium.launch();
}, 120_000);

afterAll(async () => {
  await browser?.close();
  await app.close();
});

it.each([
  ["de", "Zurück zum Satz in Word"],
  ["en", "Back to the sentence in Word"],
  ["nl", "Terug naar de zin in Word"],
])(
  "öffnet die freigegebene Fassung samt Zitat und kehrt im Word-Dialog zurück · %s",
  async (sprache, zurueck) => {
    const profil = await browser.newContext({ baseURL: basis });
    try {
      const login = await profil.request.post("/api/auth/login", {
        data: { email: "leser@team.test", password: "synthetisch123" },
      });
      expect(login.status()).toBe(200);
      const page = await profil.newPage();
      page.setDefaultTimeout(8000);
      // The actual Word host supplies these two calls. Keep all app/auth/source code real.
      await page.route("https://appsforoffice.microsoft.com/**", (route) =>
        route.fulfill({
          contentType: "application/javascript",
          body: `window.Office={onReady:()=>Promise.resolve({host:null}),context:{ui:{
        messageParent:(message,options)=>{ window.__officeReturn={message,origin:options.targetOrigin}; }
      }}};`,
        }),
      );
      const ziel = new URL("/word-addin/quellrueckkehr.html", basis);
      ziel.search = new URLSearchParams({
        ko: quelle.ko.id,
        fassung: String(quelle.ko.version),
        von: "word",
        ansicht: "gespeichert",
        lang: sprache,
        _host_Info: "local-fixture",
      }).toString();
      ziel.hash = new URLSearchParams({ zitat: quelle.aussage }).toString();
      const einstieg = await profil.request.get(ziel.href);
      expect(einstieg.headers()["cross-origin-opener-policy"]).toBe("unsafe-none");
      await page.goto(ziel.href);
      const zitat = page.getByTestId("quellenfokus-zitat").locator("mark");
      await zitat.waitFor();
      expect(await zitat.innerText()).toBe(quelle.aussage);
      expect(await page.getByTestId("gespeicherte-fassung").getAttribute("data-fassung")).toBe(
        String(quelle.ko.version),
      );
      await page.getByTestId("quellenfokus-freigabe").filter({ hasText: "Ada" }).waitFor();
      expect(new URL(page.url()).pathname).toBe(`/wissen/${quelle.ko.id}`);
      expect(page.url()).not.toContain("local-fixture");
      await page.getByRole("link", { name: zurueck, exact: true }).click();
      await page.waitForFunction("Boolean(window.__officeReturn)");
      expect(await page.evaluate("window.__officeReturn")).toEqual({
        message: "klarwerk.word.quelle.zurueck",
        origin: basis,
      });
      expect(new URL(page.url()).pathname).toBe("/word-addin/quellrueckkehr.html");
    } finally {
      await profil.close();
    }
  },
  40_000,
);

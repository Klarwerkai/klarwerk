import type { Page } from "playwright";
import { expect } from "vitest";

export async function pruefeKlaraTeamfassung(
  page: Page,
  id: string,
  frage: string,
  erwartet: string,
  details: string,
  version: string,
) {
  const vorher = page.url();
  await page.goto(new URL("/begleiter", vorher).href);
  await page.getByTestId("begleiter-figur").click();
  await page.getByTestId("begleiter-menue-knopf").click();
  await page.getByTestId("klara-menue-funktionen").click();
  await page.getByTestId("begleiter-in-klarwerk").locator("summary").press("Enter");
  const auf = page.waitForEvent("popup");
  await page.getByTestId("begleiter-teamworkflows").press("Enter");
  const workflows = await auf;
  await workflows.waitForURL(new URL("/teamworkflows", vorher).href);
  await workflows.getByRole("heading", { level: 1 }).waitFor();
  expect((await workflows.request.get("/api/teamworkflows")).status()).toBe(200);
  await workflows.close();
  const bereich = page.getByTestId("begleiter-teamassistenten");
  await bereich.locator("summary").press("Enter");
  expect(await page.getByTestId("begleiter-in-klarwerk").isVisible()).toBe(false);
  expect(await page.getByTestId("begleiter-nav-kalender").isVisible()).toBe(true);
  expect(await page.getByTestId("begleiter-nav-notizen").isVisible()).toBe(true);
  await bereich.getByTestId("teamassistent-auswahl").selectOption(id);
  await bereich.getByTestId("teamassistent-frage").fill(frage);
  await bereich.getByTestId("teamassistent-senden").press("Enter");
  const antwort = bereich.getByTestId("teamassistent-antwort");
  await antwort.waitFor();
  const urteil = antwort.getByRole("heading");
  const feld = bereich.getByTestId("teamassistent-frage");
  expect(await feld.isVisible()).toBe(false);
  expect(await bereich.getByTestId("teamassistent-auswahl").isVisible()).toBe(false);
  expect(await urteil.evaluate((el) => el === document.activeElement)).toBe(true);
  const kopf = await bereich.locator(":scope > summary").boundingBox();
  const urteilBox = await urteil.boundingBox();
  expect(kopf && urteilBox && urteilBox.y - (kopf.y + kopf.height)).toBeLessThan(50);
  expect(await antwort.innerText()).toContain(erwartet);
  expect((await antwort.innerText()).split(erwartet)).toHaveLength(2);
  const auskunft = antwort.locator("details");
  expect(await auskunft.getAttribute("open")).toBeNull();
  await auskunft.getByText(details, { exact: true }).press("Enter");
  expect(await auskunft.innerText()).toContain(version);
  await auskunft.locator("summary").press("Enter");
  expect(await auskunft.getAttribute("open")).toBeNull();
  expect(await antwort.getByRole("link").first().getAttribute("href")).toMatch(/^\/wissen\//);
  const link = antwort.getByRole("link").first();
  await antwort.getByText(/Ada/).waitFor();
  await link.press("Enter");
  const dialog = page.getByRole("dialog");
  await dialog.waitFor();
  expect(await dialog.getByTestId("quellenfokus-zitat").locator("mark").innerText()).toBe(frage);
  expect(await dialog.getByTestId("gespeicherte-fassung").getAttribute("data-fassung")).toBe("1");
  const zurueck = dialog.getByTestId("begleiter-quelle-zurueck");
  expect(await zurueck.evaluate((el) => el === document.activeElement)).toBe(true);
  await zurueck.press("Enter");
  expect(await link.evaluate((el) => el === document.activeElement)).toBe(true);
  await link.press("Enter");
  await page.keyboard.press("Escape");
  expect(await link.evaluate((el) => el === document.activeElement)).toBe(true);
  const bearbeiten = bereich.getByTestId("teamassistent-frage-bearbeiten");
  await bearbeiten.press("Enter");
  expect(await feld.inputValue()).toBe(frage);
  expect(await feld.evaluate((el) => el === document.activeElement)).toBe(true);
  await feld.fill(`${frage} `);
  await bereich.getByTestId("teamassistent-senden").press("Enter");
  await urteil.waitFor();
  expect(await antwort.innerText()).toContain(erwartet);
  await bereich.locator(":scope > summary").press("Enter");
  expect(await page.getByTestId("begleiter-in-klarwerk").isVisible()).toBe(true);
  await page.goto(vorher);
}

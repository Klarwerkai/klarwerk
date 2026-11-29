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
  expect(await antwort.innerText()).toContain(erwartet);
  expect((await antwort.innerText()).split(erwartet)).toHaveLength(2);
  const auskunft = antwort.locator("details");
  expect(await auskunft.getAttribute("open")).toBeNull();
  await auskunft.getByText(details, { exact: true }).press("Enter");
  expect(await auskunft.innerText()).toContain(version);
  await auskunft.locator("summary").press("Enter");
  expect(await auskunft.getAttribute("open")).toBeNull();
  expect(await antwort.getByRole("link").first().getAttribute("href")).toMatch(/^\/wissen\//);
  await bereich.locator(":scope > summary").press("Enter");
  expect(await page.getByTestId("begleiter-in-klarwerk").isVisible()).toBe(true);
  await page.goto(vorher);
}

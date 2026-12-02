import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

it("bindet denselben gepatchten Router für DOM und Pfadabgleich", () => {
  const manifest = JSON.parse(readFileSync("apps/web/package.json", "utf8"));
  const lock = JSON.parse(readFileSync("apps/web/package-lock.json", "utf8")).packages;
  const gebunden = manifest.dependencies["react-router-dom"];
  expect(gebunden).toMatch(/^7\.\d+\.\d+$/);
  const [, minor, patch] = gebunden.split(".").map(Number);
  // Beide November-Advisories sind im v7-Zweig ab 7.18.3 behoben.
  expect(minor > 18 || (minor === 18 && patch >= 3)).toBe(true);
  expect(lock[""].dependencies["react-router-dom"]).toBe(gebunden);
  expect(lock["node_modules/react-router-dom"].version).toBe(gebunden);
  expect(lock["node_modules/react-router-dom"].dependencies["react-router"]).toBe(gebunden);
  expect(lock["node_modules/react-router"].version).toBe(gebunden);
  expect(Object.keys(lock).some((p) => p.endsWith("/@remix-run/router"))).toBe(false);
});

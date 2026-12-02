// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { api } from "../../apps/web/src/api/client";
import {
  type BrandingStand,
  type Farbwelt,
  setzeFarbwelt,
  uebernimmBranding,
} from "../../apps/web/src/lib/brandTheme";
import { kontrastVerhaeltnis } from "../../services/app/src/unternehmensprofil";
import { repoPfad } from "../support/repoPfad";

const css = readFileSync(repoPfad("apps/web/public/farbwelten.css"), "utf8");
const { document: doc } = globalThis as unknown as {
  document: { documentElement: { getAttribute(name: string): string | null } };
};
const basis: BrandingStand = { aktiv: false, profil: null, version: 1, marke: null };
const welten: Farbwelt[] = ["fjord", "kupfer", "iris", "bluetenpapier", "kobalt"];

describe("Firmenfarbwelt", () => {
  it.each(welten)(
    "%s erreicht die Wurzel und alle Text-/Flächenpaare halten AA ein",
    (farbwelt) => {
      uebernimmBranding({ ...basis, farbwelt });
      expect(doc.documentElement.getAttribute("data-farbwelt")).toBe(farbwelt);
      const start = css.indexOf(`.farbwelt-muster[data-farbwelt="${farbwelt}"] {`);
      expect(start).toBeGreaterThan(-1);
      const block = css.slice(start, css.indexOf("}", start));
      const farbe = (token: string): string => {
        const match = block.match(new RegExp(`--fw-${token}: (\\d+) (\\d+) (\\d+);`));
        if (!match) throw new Error(`Fehlender Farbwert für ${farbwelt}: ${token}`);
        return `#${match
          .slice(1)
          .map((teil) => Number(teil).toString(16).padStart(2, "0"))
          .join("")}`;
      };
      for (const hintergrund of ["page", "surface", "wash"]) {
        for (const text of ["ink", "muted", "accent"]) {
          expect(kontrastVerhaeltnis(farbe(hintergrund), farbe(text))).toBeGreaterThanOrEqual(4.5);
        }
      }
      expect(kontrastVerhaeltnis(farbe("accent"), farbe("on-accent"))).toBeGreaterThanOrEqual(4.5);
      expect(block).toContain(`color-scheme: ${farbwelt === "kobalt" ? "dark" : "light"}`);
    },
  );

  it("verwendet Fjord für alte und unbekannte Serverwerte", () => {
    uebernimmBranding({ ...basis, farbwelt: "kobalt" });
    uebernimmBranding(basis);
    expect(doc.documentElement.getAttribute("data-farbwelt")).toBe("fjord");
    uebernimmBranding({ ...basis, farbwelt: "unbekannt" as Farbwelt });
    expect(doc.documentElement.getAttribute("data-farbwelt")).toBe("fjord");
  });

  it("ändert über den bestehenden Verwaltungsweg ausschließlich die Farbwelt", async () => {
    const antwort: BrandingStand = { ...basis, farbwelt: "iris", version: 2 };
    const put = vi.spyOn(api, "put").mockResolvedValue(antwort);
    try {
      expect(await setzeFarbwelt("iris")).toEqual(antwort);
      expect(put).toHaveBeenCalledWith("/admin/branding", { farbwelt: "iris" });
    } finally {
      put.mockRestore();
    }
  });
});

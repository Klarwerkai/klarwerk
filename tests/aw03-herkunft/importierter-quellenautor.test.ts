import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { describe, expect, it } from "vitest";
import { makeAuthorNameResolver } from "../../apps/web/src/lib/koAuthor";
import { autorenNamenAus } from "../../services/app/src/autorennamen";

const directory = [{ id: "account-1", name: "Peter Kohnert" }];
const faelle = [
  ["Rita de Vries", "Rita de Vries"],
  ["Élodie D’Ávila", "Élodie D’Ávila"],
  ["account-1", "Peter Kohnert"],
  ["unbekannte-id", null],
  ["", null],
  [null, null],
] as const;

describe("Imported source bylines", () => {
  it.each(faelle)(
    "renders the version's byline %s in Word, Klarwerk, Klara and export",
    async (autor, soll) => {
      const context = {
        fetch: async (url: string) => ({
          ok: true,
          json: async () =>
            url === "/api/directory" ? directory : { id: "source", fassung: 1, autor },
        }),
      };
      const word = runInNewContext(
        `${readFileSync("apps/web/public/word-addin/quellenfenster.js", "utf8")}\nwordQuellfreigaben`,
        context,
      ) as (refs: { id: string; fassung: number }[]) => Promise<{ autor: string | null }[]>;
      expect((await word([{ id: "source", fassung: 1 }]))[0]?.autor).toBe(soll);
      const name = makeAuthorNameResolver(
        { data: directory, isPending: false, isError: false },
        { unknown: () => "unknown", loading: () => "loading", unavailable: () => "unavailable" },
      );
      expect(autor ? name(autor) : null).toBe(autor ? (soll ?? "unknown") : null);
      const exportNamen = autorenNamenAus({
        listUsers: async () =>
          directory as Awaited<ReturnType<Parameters<typeof autorenNamenAus>[0]["listUsers"]>>,
        listDeletedUserIds: async () => [],
      });
      const ausgegeben = (await exportNamen(autor ? [autor] : [])).get(autor ?? "");
      if (soll) expect(ausgegeben).toBe(soll);
      else if (autor) expect(ausgegeben).toMatch(/^Unbekannte Person/);
      else expect(ausgegeben).toBeUndefined();
    },
  );
});

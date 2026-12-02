import { expect } from "vitest";
import { act } from "../../apps/web/node_modules/react";

/** BibliothekLesen wird als eigener Chunk geladen. Erst der gerenderte Titel belegt den Mount. */
export async function warteAufLesespalte(container: HTMLElement): Promise<void> {
  const titel = () => container.querySelector('[data-testid="bib-titel"]');
  const ende = performance.now() + 10_000;
  while (!titel() && performance.now() < ende) {
    await act(async () => {
      await new Promise<void>((resolve) => setTimeout(resolve, 16));
    });
  }
  expect(titel(), "Die Lesespalte muss ihren eigenen Titel gerendert haben").not.toBeNull();
}

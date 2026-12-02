import { AsyncLocalStorage } from "node:async_hooks";
import { PRODUKTWISSEN_SPACE, istProduktartikel } from "./produktwissen-space";

// Ordinary routes that read a service without its optional SQL visibility predicate must
// not accidentally export product articles. Unauthenticated HTTP starts closed. Background
// maintenance and unbound jobs must use a dedicated local maintenance repository for this pack.
const anfrage = new AsyncLocalStorage<{ erlaubt: boolean }>();
const requestScopes = new WeakMap<object, { erlaubt: boolean }>();
export function mitProduktwissenAnfrage(request: object, fn: () => void): void {
  const kontext = requestScopes.get(request) ?? { erlaubt: false };
  requestScopes.set(request, kontext);
  anfrage.run(kontext, fn);
}
export function bindeProduktwissenSicht(request: object, spaces?: ReadonlySet<string>): void {
  const kontext = requestScopes.get(request) ?? { erlaubt: false };
  kontext.erlaubt = spaces?.has(PRODUKTWISSEN_SPACE) === true;
  requestScopes.set(request, kontext);
}
export function artikelDerAnfrageLesbar(ko: { spaceId?: string }): boolean {
  return !istProduktartikel(ko) || anfrage.getStore()?.erlaubt === true;
}

/** Reserved leading space. Membership is managed only by the pack owner. */
export const PRODUKTWISSEN_SPACE = "klarwerk-produktwissen-atlas";

/** Product provenance and the reserved space independently prohibit outbound processing. */
export function istProduktartikel(ko: {
  spaceId?: unknown;
  produktwissenHerkunft?: unknown;
}): boolean {
  return ko.spaceId === PRODUKTWISSEN_SPACE || ko.produktwissenHerkunft != null;
}

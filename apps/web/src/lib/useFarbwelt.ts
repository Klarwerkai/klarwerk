import { useSyncExternalStore } from "react";
import { type Farbwelt, abonniereBranding, aktuellesBranding, istFarbwelt } from "./brandTheme";

/** Auch die schwebende Assistenz und das separate Begleiterfenster folgen dem Firmenstand. */
export function useFarbwelt(): Farbwelt {
  const stand = useSyncExternalStore(abonniereBranding, aktuellesBranding, aktuellesBranding);
  return istFarbwelt(stand?.farbwelt) ? stand.farbwelt : "fjord";
}

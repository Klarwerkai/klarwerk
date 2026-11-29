import { skipToken, useQuery } from "@tanstack/react-query";
import { endpoints } from "../api/endpoints";
import { isKnownNonConfidential } from "./confidentiality";
import type { GespeicherteAntwort } from "./fragenArbeitsstand";
import { anfrageEpoche } from "./rechtekontext";

export function useFragenThemenquelle(
  konto: string | null,
  bezug: GespeicherteAntwort["themenbezug"],
) {
  const abfrage = useQuery({
    queryKey: ["fragen-themenquelle", konto, bezug?.id, bezug?.fassung, anfrageEpoche()],
    queryFn:
      konto && bezug
        ? async () => {
            const aktuell = await endpoints.ko.get(encodeURIComponent(bezug.id));
            if (
              aktuell.id !== bezug.id ||
              aktuell.status !== "validiert" ||
              aktuell.mergedInto ||
              !isKnownNonConfidential(aktuell.confidentiality)
            )
              return null;
            if (aktuell.version === bezug.fassung) return { ...bezug, titel: aktuell.title };
            const stand = await endpoints.ko.belegfassung(bezug.id, bezug.fassung);
            return stand.id === bezug.id &&
              stand.fassung === bezug.fassung &&
              stand.freigegebenVon &&
              stand.aktuellBestaetigteFassung
              ? { ...bezug, titel: stand.titel }
              : null;
          }
        : skipToken,
    retry: false,
    gcTime: 0,
    refetchOnMount: "always",
  });
  return bezug && abfrage.isSuccess && abfrage.isFetchedAfterMount && !abfrage.isFetching
    ? abfrage.data
    : null;
}

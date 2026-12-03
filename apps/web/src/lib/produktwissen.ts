import { useQuery } from "@tanstack/react-query";
import { api } from "../api/client";

/** Reserved space used by the signed product handbook. */
export const PRODUKTWISSEN_SPACE = "klarwerk-produktwissen-atlas";

interface ArtikelVerweis {
  id: string;
  featureIds: string[];
  lesebilder?: true;
}

export function useProduktwissenArtikel(
  enabled: boolean,
  account?: string,
): ArtikelVerweis[] | undefined {
  const artikel = useQuery({
    queryKey: ["produktwissen", "artikel", account],
    queryFn: () => api.get<{ articles: ArtikelVerweis[] }>("/produktwissen/artikel"),
    enabled,
    retry: false,
    gcTime: 0,
    refetchOnMount: "always",
    refetchOnWindowFocus: "always",
  });
  return enabled && artikel.isSuccess && artikel.isFetchedAfterMount && !artikel.isFetching
    ? artikel.data.articles
    : undefined;
}

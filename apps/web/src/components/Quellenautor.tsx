import { skipToken, useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { endpoints } from "../api/endpoints";
import { useSession } from "../app/AuthContext";
import { useAuthorName } from "../lib/useAuthorName";

export function Quellenautor({ koId, fassung }: { koId: string; fassung?: number | null }) {
  const { user } = useSession();
  const { t } = useTranslation();
  const name = useAuthorName();
  const beleg = useQuery({
    queryKey: ["begleiter-belegfassung", user?.id, koId, fassung],
    queryFn: user && fassung ? () => endpoints.ko.belegfassung(koId, fassung) : skipToken,
    retry: false,
    gcTime: 0,
  });
  const quelle = beleg.data;
  if (!quelle || quelle.id !== koId || quelle.fassung !== fassung) return null;
  return (
    <span className="text-xs font-normal text-muted">
      {quelle.autor
        ? t("begleiter.quellenautor.name", { person: name(quelle.autor) })
        : t("begleiter.quellenautor.unbekannt")}
    </span>
  );
}

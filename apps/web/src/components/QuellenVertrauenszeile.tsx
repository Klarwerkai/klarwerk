import { useTranslation } from "react-i18next";

export function QuellenVertrauenszeile({
  autor,
  freigabeperson,
  fassung,
}: {
  autor: string | null;
  freigabeperson: string | null;
  fassung: number | null;
}): JSX.Element {
  const { t } = useTranslation();
  return (
    <p data-testid="quellenfokus-freigabe" className="mt-2 break-words text-sm text-muted">
      {autor
        ? t("begleiter.quellenautor.name", { person: autor })
        : t("begleiter.quellenautor.unbekannt")}
      {" · "}
      {freigabeperson
        ? t("begleiter.vergleich.freigegebenVon", { person: freigabeperson })
        : t("begleiter.vergleich.freigabeUnbekannt")}
      {" · "}
      {fassung === null
        ? t("quellen.fokus.fassungUnbekannt")
        : t("quellen.fokus.fassung", { version: fassung })}
    </p>
  );
}

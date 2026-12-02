import { FileText } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import type { ArtikelLink } from "../../api/types";
import { useAuthorName } from "../../lib/useAuthorName";

export function ArtikelTreffer({
  thema,
  articles,
  href,
  oeffnen,
}: {
  thema: string;
  articles: readonly ArtikelLink[];
  href: (id: string) => string;
  oeffnen?: (path: string) => boolean;
}) {
  const { t } = useTranslation();
  const nameOf = useAuthorName();
  return (
    <section
      aria-labelledby="ask-artikel-titel"
      className="rounded-card border border-hairline bg-surface px-5 py-4"
    >
      <h2 id="ask-artikel-titel" className="text-lg font-semibold text-text">
        {t(thema ? "fragenseite.artikelthema" : "fragenseite.artikelliste", {
          thema,
          anzahl: articles.length,
        })}
      </h2>
      {articles.length ? (
        <ul className="mt-2 divide-y divide-hairline">
          {articles.map((artikel) => (
            <li key={artikel.id}>
              <Link
                to={href(artikel.id)}
                onClick={(event) => {
                  if (
                    !event.metaKey &&
                    !event.ctrlKey &&
                    !event.shiftKey &&
                    !event.altKey &&
                    oeffnen?.(href(artikel.id))
                  )
                    event.preventDefault();
                }}
                className="flex items-start gap-3 rounded-btn py-3 text-brand-text hover:underline"
              >
                <FileText size={17} aria-hidden="true" className="mt-1 shrink-0" />
                <span className="min-w-0">
                  <span className="block break-words font-semibold">{artikel.title}</span>
                  <span className="block text-xs text-muted">
                    {artikel.author
                      ? t("begleiter.quellenautor.name", { person: nameOf(artikel.author) })
                      : t("begleiter.quellenautor.unbekannt")}{" "}
                    · v{artikel.version}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-2 text-sm text-muted">{t("fragenseite.keineArtikel")}</p>
      )}
    </section>
  );
}

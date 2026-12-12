import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import type { AskPruefrahmen } from "../../api/types";
import { zitatFragment } from "../../lib/belegstelle";
import { gespeicherteFassungHref } from "../../lib/objektbezug";

/** Navigation to a related approved passage. It must never become evidence for the open case. */
export function Quellreichweite({
  quelle,
  sprache,
  href = (weg) => weg,
}: {
  quelle: NonNullable<AskPruefrahmen["themenquelle"]>;
  sprache?: string | undefined;
  href?: (weg: string) => string;
}): JSX.Element {
  const { t } = useTranslation(undefined, sprache ? { lng: sprache } : {});
  const stelle = quelle.originalstelle;
  const weg =
    href(gespeicherteFassungHref(quelle.id, quelle.fassung)) + zitatFragment(stelle ?? "");
  const locale = sprache ? { lng: sprache } : {};
  return (
    <section className="space-y-2" data-testid="ask-themenquelle">
      <p className="font-semibold text-text">
        {t(stelle ? "ask.scopeRegel" : "ask.offeneQuellenfrage", locale)}
      </p>
      {stelle && (
        <blockquote className="border-l-2 border-hairline pl-3 text-text">{stelle}</blockquote>
      )}
      <p className="text-sm text-muted">
        {t(stelle ? "ask.scopeOffen" : "ask.themenquelle", locale)}
      </p>
      <Link to={weg} className="font-semibold text-brand-text hover:underline">
        {stelle && <>{t("ask.scopeOriginal", locale)} · </>}
        {quelle.titel}
      </Link>
    </section>
  );
}

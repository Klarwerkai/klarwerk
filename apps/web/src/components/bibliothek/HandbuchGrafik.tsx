import { BookOpenCheck, FileText, SearchCheck } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { HandbuchGrafiken } from "../../../../../services/app/src/produktwissen-lesebilder";
import { Ablaufstrecke, Funktionsablauf } from "../Funktionsablauf";

export type { HandbuchGrafiken } from "../../../../../services/app/src/produktwissen-lesebilder";

function geheZumAbschnitt(button: HTMLButtonElement, ueberschrift: string) {
  const titel = button.closest(".handbuch-lesetext")?.querySelectorAll<HTMLElement>(".prose-kw h2");
  const ziel = Array.from(titel ?? []).find((h) => h.textContent?.trim() === ueberschrift);
  if (!ziel) return;
  ziel.tabIndex = -1;
  ziel.scrollIntoView?.({ block: "start" });
  ziel.focus({ preventScroll: true });
}

export function HandbuchGrafik({ flows, path, fieldReview }: HandbuchGrafiken) {
  const { t, i18n } = useTranslation();
  const lng = (i18n.resolvedLanguage ?? i18n.language).split("-")[0];
  const sprache = lng === "en" || lng === "nl" ? lng : "de";
  if (!path && !flows?.length) return null;
  return (
    <div className="handbuch-ablauf">
      {path && (
        <nav aria-label={t("funktionskatalog.passagePath")}>
          <div className="katalog-ablauf-kopf">
            <h3>{t("funktionskatalog.passagePath")}</h3>
          </div>
          <Ablaufstrecke
            schritte={[
              { label: "Word", key: "word", Icon: FileText },
              { label: "Klarwerk", key: "review", Icon: BookOpenCheck },
              { label: t("funktionskatalog.product.app"), key: "source", Icon: SearchCheck },
            ].map(({ label, key, Icon }) => ({
              label,
              Icon,
              wert: (
                <button
                  type="button"
                  onClick={(event) =>
                    geheZumAbschnitt(event.currentTarget, path[key as keyof typeof path])
                  }
                >
                  {t(`funktionskatalog.jump.${key}`)}
                </button>
              ),
            }))}
          />
        </nav>
      )}
      {flows?.map((e) => (
        <Funktionsablauf key={e.id} eintrag={e} sprache={sprache} status={!fieldReview} />
      ))}
    </div>
  );
}

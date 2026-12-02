import { ArrowDownToLine, ArrowRight, type LucideIcon, ScanLine, Workflow } from "lucide-react";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import type {
  KatalogEintrag,
  KatalogSprache,
  KatalogStatus,
} from "../../../../services/app/src/funktionskatalog/vertrag";
import "./Funktionsablauf.css";

const badgeFarben: Record<KatalogStatus, string> = {
  available: "bg-trust-pos-bg text-trust-pos-text",
  poc: "bg-trust-info-bg text-trust-info-text",
  contract: "bg-trust-warn-bg text-trust-warn-text",
  partial: "bg-trust-warn-bg text-trust-warn-text",
  commissioned: "bg-trust-info-bg text-trust-info-text",
  planned: "bg-trust-info-bg text-trust-info-text",
  idea: "bg-hairline-soft text-muted",
  deferred: "bg-trust-warn-bg text-trust-warn-text",
  excluded: "bg-trust-crit-bg text-trust-crit-text",
  historical: "bg-hairline-soft text-muted",
};

export const katalogStatusOptionen = Object.keys(badgeFarben) as KatalogStatus[];

export function KatalogStatusMarke({ status }: { status: KatalogStatus }): JSX.Element {
  const { t } = useTranslation();
  return (
    <span
      className={`inline-flex w-fit shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${badgeFarben[status]}`}
    >
      <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-current" />
      {t(`funktionskatalog.status.${status}`)}
    </span>
  );
}

interface Schritt {
  label: string;
  wert: ReactNode;
  Icon: LucideIcon;
}

export function Ablaufstrecke({ schritte }: { schritte: Schritt[] }) {
  return (
    <div className="katalog-ablauf">
      <ol className="katalog-ablauf-stationen">
        {schritte.map(({ label, wert, Icon }, i) => (
          <li key={label} className="katalog-ablauf-station">
            <div className="katalog-ablauf-begriff">
              <Icon size={16} aria-hidden="true" />
              {label}
            </div>
            <div>{wert}</div>
            {i < schritte.length - 1 && (
              <ArrowRight size={14} aria-hidden="true" className="katalog-ablauf-pfeil" />
            )}
          </li>
        ))}
      </ol>
    </div>
  );
}

export function Funktionsablauf({
  eintrag,
  sprache,
  status,
}: {
  eintrag: Pick<KatalogEintrag, "input" | "title" | "output" | "status">;
  sprache: KatalogSprache;
  status?: boolean;
}) {
  const { t } = useTranslation();
  return (
    <section aria-label={t("funktionskatalog.flow")}>
      <div className="katalog-ablauf-kopf">
        <h3>{t("funktionskatalog.flow")}</h3>
        {status && <KatalogStatusMarke status={eintrag.status} />}
      </div>
      <Ablaufstrecke
        schritte={[
          { label: t("funktionskatalog.input"), wert: eintrag.input[sprache], Icon: ScanLine },
          { label: t("funktionskatalog.action"), wert: eintrag.title[sprache], Icon: Workflow },
          {
            label: t("funktionskatalog.output"),
            wert: eintrag.output[sprache],
            Icon: ArrowDownToLine,
          },
        ]}
      />
    </section>
  );
}

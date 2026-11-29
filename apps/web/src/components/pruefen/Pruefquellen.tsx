import { ArrowUp, ChevronDown, FileText, Image as ImageIcon } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import type { KoAttachment, KoSource } from "../../api/types";
import { objectRawHref } from "../../lib/bodyFileLink";
import { quellHinweise, quellennachweis } from "../../lib/koSource";
import { ExterneQuelleKennung } from "../ko/ExterneQuelleKennung";

const CHIP =
  "inline-flex max-w-full items-center gap-[6px] rounded-[8px] border border-hairline bg-page px-[10px] py-[5px] text-left";

export function Pruefquellen({
  quellen,
  anhaenge,
  bildanzahl,
}: {
  quellen: readonly KoSource[];
  anhaenge: readonly KoAttachment[];
  bildanzahl: number;
}): JSX.Element {
  const { t, i18n } = useTranslation();
  const bereichId = useId();
  const [offen, setOffen] = useState<string | null>(null);
  const ausloeser = useRef<HTMLButtonElement | null>(null);
  const bereich = useRef<HTMLElement>(null);
  const quelle = quellen.find((q) => q.id === offen);
  const beleg = quelle && quellennachweis(quelle, anhaenge, i18n.language);
  const originalHref = beleg?.datei ? objectRawHref(quelle?.objectId) : null;
  const geloeschtAm = quelle && quellHinweise(quelle, i18n.language).geloeschtAm;

  useEffect(() => {
    if (offen !== null) bereich.current?.focus();
  }, [offen]);

  const schliessen = (): void => {
    setOffen(null);
    ausloeser.current?.focus();
  };

  return (
    <div data-pruefen-quellen className="min-w-0">
      <div className="flex flex-wrap gap-[8px]">
        {quellen.map((q) => {
          const { zeit, auszug } = quellennachweis(q, anhaenge, i18n.language);
          const zeitId = zeit ? `${bereichId}-zeit-${q.id}` : undefined;
          const ausgewaehlt = q.id === offen;
          const name = (
            <>
              <FileText
                size={13}
                strokeWidth={1.8}
                aria-hidden="true"
                className="shrink-0 text-muted"
              />
              <span className="min-w-0 text-[12px] font-semibold text-text [overflow-wrap:anywhere]">
                {q.label}
              </span>
              {zeit ? (
                <span
                  id={zeitId}
                  data-testid="pruefen-quelle-zeit"
                  className="text-[12px] text-muted"
                >
                  {zeit}
                </span>
              ) : null}
            </>
          );
          if (!auszug) {
            return (
              <span key={q.id} data-text="chip" data-testid="pruefen-chip" className={CHIP}>
                {name}
              </span>
            );
          }
          return (
            <button
              key={q.id}
              type="button"
              data-text="chip"
              data-testid="pruefen-chip"
              aria-label={t("pruefboard.beleg.quelle", { quelle: q.label })}
              aria-describedby={zeitId}
              aria-expanded={ausgewaehlt}
              aria-controls={bereichId}
              onClick={(e) => {
                ausloeser.current = e.currentTarget;
                setOffen(ausgewaehlt ? null : q.id);
              }}
              className={`${CHIP} cursor-pointer hover:border-brand aria-expanded:border-brand`}
            >
              {name}
              <ChevronDown
                size={14}
                aria-hidden="true"
                className={`shrink-0 text-muted ${ausgewaehlt ? "rotate-180" : ""}`}
              />
            </button>
          );
        })}
        {bildanzahl > 0 ? (
          <span data-text="chip" data-testid="pruefen-chip" className={CHIP}>
            <ImageIcon size={13} aria-hidden="true" className="text-muted" />
            <span className="text-[12px] text-muted">{t("pruefen.images", { n: bildanzahl })}</span>
          </span>
        ) : null}
      </div>
      <section
        id={bereichId}
        ref={bereich}
        hidden={!beleg?.auszug}
        aria-label={quelle ? t("pruefboard.beleg.quelle", { quelle: quelle.label }) : undefined}
        tabIndex={-1}
        data-pruefen-beleg
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            e.stopPropagation();
            schliessen();
          }
        }}
        className="mt-3 rounded-card border border-hairline bg-surface px-4 py-3 focus-visible:outline-brand"
      >
        {quelle && beleg?.auszug ? (
          <>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] text-muted">
              <span className="font-semibold text-text">{t("pruefboard.beleg.titel")}</span>
              <span className="min-w-0 [overflow-wrap:anywhere]">{quelle.label}</span>
              <ExterneQuelleKennung source={quelle} />
            </div>
            <blockquote className="my-3 whitespace-pre-wrap border-l-2 border-brand pl-3 text-[16px] leading-relaxed text-text [overflow-wrap:anywhere]">
              {quelle.excerpt}
            </blockquote>
            {originalHref && beleg.datei && (
              <a
                href={originalHref}
                download={beleg.datei}
                className="mb-2 block w-fit text-sm font-semibold text-brand-text underline"
              >
                {t("fd.downloadOriginal")}
              </a>
            )}
            {geloeschtAm ? (
              <p className="mb-2 text-sm text-trust-warn-text">
                {t("ko.source.removedInOrigin", { zeit: geloeschtAm })}
              </p>
            ) : null}
            <button
              type="button"
              onClick={schliessen}
              className="inline-flex items-center gap-1 rounded-btn py-1 text-sm font-semibold text-brand-text hover:underline"
            >
              <ArrowUp size={14} aria-hidden="true" />
              {t("pruefboard.beleg.zurueck")}
            </button>
          </>
        ) : null}
      </section>
    </div>
  );
}

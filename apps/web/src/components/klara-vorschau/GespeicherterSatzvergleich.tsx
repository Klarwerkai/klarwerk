import { useTranslation } from "react-i18next";
import type { KlaraGespraechNachricht } from "../../api/klaraGespraech";
import { STELLE_MAX } from "../../lib/belegstelle";
import { VERGLEICHSURTEIL } from "./BegleiterDirektvergleich";
import { KlaraQuelllink } from "./BegleiterVergleichsquelle";

export function GespeicherterSatzvergleich({
  nachricht,
  zumEintrag,
}: {
  nachricht: KlaraGespraechNachricht;
  zumEintrag?: () => void;
}): JSX.Element | null {
  const { t } = useTranslation();
  const vergleich = nachricht.satzvergleich;
  if (!vergleich) return null;
  const { symbol: Standzeichen, farbe } = VERGLEICHSURTEIL[vergleich.art];
  const kurzbeleg =
    vergleich.belege.find((b) => b.eindeutig && b.text.length <= STELLE_MAX) ?? vergleich.belege[0];
  const belege = zumEintrag ? (kurzbeleg ? [kurzbeleg] : []) : vergleich.belege;
  return (
    <section
      data-testid={
        zumEintrag ? "begleiter-letzter-satzvergleich" : "klara-gespeicherter-satzvergleich"
      }
      data-vergleich-id={nachricht.id}
      data-urteil={vergleich.art}
      className={
        zumEintrag ? "min-w-0 rounded-card border border-hairline bg-surface px-3 py-2" : "min-w-0"
      }
    >
      {zumEintrag && (
        <h3 className="text-[13px] font-semibold text-ink">{t("begleiter.vergleich.letzter")}</h3>
      )}
      <p
        lang={vergleich.sprache}
        className={`mt-1 flex w-fit max-w-full items-center gap-1 text-[13px] font-semibold ${zumEintrag ? `rounded-btn px-1.5 py-0.5 ${farbe}` : "text-text"}`}
      >
        {zumEintrag && <Standzeichen aria-hidden="true" size={15} className="shrink-0" />}
        {t(`begleiter.vergleich.${vergleich.art}`, { lng: vergleich.sprache })}
      </p>
      <p
        dir="auto"
        className={`mt-1 whitespace-pre-wrap break-words text-[13px] text-text ${zumEintrag ? "line-clamp-2" : ""}`}
      >
        {vergleich.dokument}
      </p>
      {belege.map((b) => (
        <div key={JSON.stringify([b.id, b.fassung, b.text])}>
          {!zumEintrag && (
            <blockquote dir="auto" className="mt-2 border-l-2 border-hairline pl-2 text-[13px]">
              {b.text}
            </blockquote>
          )}
          <div className="mt-1.5 text-[12px] leading-snug">
            <KlaraQuelllink
              id={b.id}
              fassung={b.fassung}
              zitat={b.eindeutig && b.text.length <= STELLE_MAX ? b.text : ""}
              zurueckText={t("quellen.fokus.zumVergleich")}
            >
              {b.titel ||
                nachricht.quellenAngaben?.find((q) => q.koId === b.id && q.fassung === b.fassung)
                  ?.titel ||
                t("ask.scopeOriginal")}
              {` · ${t("begleiter.vergleich.fassung", { fassung: b.fassung })}`}
            </KlaraQuelllink>
          </div>
        </div>
      ))}
      {zumEintrag && (
        <button
          type="button"
          onClick={zumEintrag}
          data-testid="begleiter-vergleich-zum-eintrag"
          className="mt-1.5 rounded-sm text-[12px] font-semibold text-brand-text hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand"
        >
          {t("begleiter.vergleich.zumEintrag")}
        </button>
      )}
    </section>
  );
}

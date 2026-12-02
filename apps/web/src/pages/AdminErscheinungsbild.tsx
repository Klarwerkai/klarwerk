import { useMutation, useQuery } from "@tanstack/react-query";
import { useState, useSyncExternalStore } from "react";
import { useTranslation } from "react-i18next";
import { Abfragehuelle } from "../components/einstellungen/Abfragehuelle";
import { Detailkarte } from "../components/einstellungen/Detailkarte";
import { Button } from "../components/ui";
import {
  type BrandingStand,
  type Farbwelt,
  abonniereBranding,
  aktuellesBranding,
  holeMarkeFuerFlaeche,
  setzeFarbwelt,
  uebernimmBranding,
} from "../lib/brandTheme";

const FARBWELTEN: readonly Farbwelt[] = ["fjord", "kupfer", "iris", "bluetenpapier", "kobalt"];

export function AdminErscheinungsbild({ onZurueck }: { onZurueck: () => void }): JSX.Element {
  const { t } = useTranslation();
  const stand = useSyncExternalStore(abonniereBranding, aktuellesBranding, aktuellesBranding);
  const anfrage = useQuery({
    queryKey: ["admin", "branding"],
    queryFn: holeMarkeFuerFlaeche,
    enabled: stand === null,
    refetchOnWindowFocus: false,
  });
  const [entwurf, setEntwurf] = useState<Farbwelt | null>(null);
  const speichern = useMutation({
    mutationFn: setzeFarbwelt,
    onSuccess(antwort) {
      uebernimmBranding(antwort);
      setEntwurf(null);
    },
  });
  const auswahl = (aktuell: BrandingStand) => {
    const gespeichert = aktuell.farbwelt ?? "fjord";
    const auswahlId = entwurf ?? gespeichert;
    return (
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (auswahlId !== gespeichert && !speichern.isPending) speichern.mutate(auswahlId);
        }}
      >
        <fieldset disabled={speichern.isPending} aria-describedby="farbwelt-geltung">
          <legend className="text-base font-semibold text-text">{t("farbwelt.auswahl")}</legend>
          <p id="farbwelt-geltung" className="mb-4 mt-1 text-[13px] leading-relaxed text-muted">
            {t("farbwelt.geltung")}
          </p>
          <div className="grid gap-2 [grid-template-columns:repeat(auto-fit,minmax(min(100%,8.5rem),1fr))]">
            {FARBWELTEN.map((id) => (
              <label
                key={id}
                className="relative flex cursor-pointer flex-col gap-2 rounded-card border border-hairline bg-surface p-2.5 text-[13px] font-medium text-text has-[:checked]:border-brand has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-brand"
              >
                <span
                  className="farbwelt-muster flex h-12 items-center gap-1.5 overflow-hidden rounded-md border px-2.5"
                  data-farbwelt={id}
                  aria-hidden="true"
                  style={{
                    backgroundColor: "rgb(var(--fw-page))",
                    borderColor: "rgb(var(--fw-rule))",
                  }}
                >
                  <span
                    className="h-6 w-6 rounded-full"
                    style={{ backgroundColor: "rgb(var(--fw-accent))" }}
                  />
                  <span
                    className="h-6 w-6 rounded-full"
                    style={{ backgroundColor: "rgb(var(--fw-ink))" }}
                  />
                  <span
                    className="h-6 w-6 rounded-full border"
                    style={{
                      backgroundColor: "rgb(var(--fw-wash))",
                      borderColor: "rgb(var(--fw-rule))",
                    }}
                  />
                </span>
                <span className="flex items-center gap-2">
                  <input
                    type="radio"
                    name="farbwelt"
                    value={id}
                    checked={id === auswahlId}
                    data-testid={`farbwelt-${id}`}
                    onChange={() => {
                      speichern.reset();
                      setEntwurf(id);
                    }}
                    className="accent-brand"
                  />
                  {t(`farbwelt.${id}`)}
                </span>
              </label>
            ))}
          </div>
        </fieldset>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <Button type="submit" disabled={auswahlId === gespeichert || speichern.isPending}>
            {t("farbwelt.anwenden")}
          </Button>
          <output className="text-[13px] text-muted">
            {speichern.isSuccess ? t("farbwelt.gespeichert") : null}
          </output>
          {speichern.isError ? (
            <span role="alert" className="text-[13px] text-trust-crit-text">
              {t("farbwelt.fehler")}
            </span>
          ) : null}
        </div>
      </form>
    );
  };
  return (
    <Detailkarte titel={t("farbwelt.titel")} onZurueck={onZurueck} testId="farbwelt-auswahl">
      {stand === null ? (
        <Abfragehuelle abfrage={anfrage} testId="farbwelt-laden">
          {auswahl}
        </Abfragehuelle>
      ) : (
        auswahl(stand)
      )}
    </Detailkarte>
  );
}

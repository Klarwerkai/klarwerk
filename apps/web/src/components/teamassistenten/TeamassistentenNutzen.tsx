import { useMutation } from "@tanstack/react-query";
import { CheckCircle2, ChevronDown, CircleHelp, Pencil, TriangleAlert } from "lucide-react";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import type { TeamLauf } from "../../api/teamassistenten";
import { teamFehler, teamassistenten } from "../../api/teamassistenten";
import { Fassungsquelle } from "../klara-vorschau/BegleiterVergleichsquelle";
import { Button, Field } from "../ui";
import { eingabestil, useTeamKontext, useTeamListe } from "./teamKontext";

type Auswahl = {
  assistentId?: string | undefined;
  frage?: string | undefined;
  zumGespraech?: () => void;
};

export function TeamassistentenNutzen(props: Auswahl) {
  const kontext = useTeamKontext();
  const { i18n } = useTranslation();
  return (
    <Nutzung
      key={JSON.stringify([kontext, props.assistentId, props.frage, i18n.language])}
      {...props}
      kontext={kontext}
    />
  );
}

function Nutzung({ assistentId, frage, zumGespraech, kontext }: Auswahl & { kontext: string }) {
  const { t } = useTranslation();
  const liste = useTeamListe(kontext);
  const [wahl, setWahl] = useState(assistentId ?? "");
  if (!kontext || liste.isError) return <p role="alert">{t(teamFehler(liste.error))}</p>;
  if (!liste.data) return <output>{t("teamassistenten.laden")}</output>;
  const aktiv = liste.data.assistenten.filter((a) => a.nutzbar && a.aktiv !== null);
  if (!aktiv.length)
    return (
      <div className="space-y-2">
        <p className="text-sm text-muted">{t("teamassistenten.keinAktiver")}</p>
        {zumGespraech && (
          <Button variant="outline" onClick={zumGespraech}>
            {t("teamassistenten.imGespraechFragen")}
          </Button>
        )}
      </div>
    );
  const auswahl = wahl || (aktiv.length === 1 ? aktiv[0]?.id : "");
  const ausgesucht = aktiv.find((a) => a.id === auswahl);
  const teamName = (id: string) => liste.data.teams.find((team) => team.id === id)?.name;
  const auswahlfeld = (
    <Field label={t("teamassistenten.auswahl")}>
      <select
        className={eingabestil}
        data-testid="teamassistent-auswahl"
        value={ausgesucht?.id ?? ""}
        onChange={(e) => setWahl(e.target.value)}
      >
        <option value="">{t("teamassistenten.waehlen")}</option>
        {aktiv.map((a) => (
          <option key={a.id} value={a.id}>
            {a.aktivName} · {teamName(a.teamId)} ·{" "}
            {t("teamassistenten.version", { version: a.aktiv })}
          </option>
        ))}
      </select>
    </Field>
  );
  return (
    <div className="space-y-4" data-testid="teamassistenten-nutzen">
      {ausgesucht && ausgesucht.aktiv !== null ? (
        <Frage
          key={JSON.stringify([ausgesucht.id, ausgesucht.aktiv])}
          auswahlfeld={auswahlfeld}
          id={ausgesucht.id}
          version={ausgesucht.aktiv}
          start={frage ?? ""}
          aktualisieren={() => void liste.refetch()}
        />
      ) : (
        <>
          {auswahlfeld}
          {wahl && <output>{t("teamassistenten.zugang")}</output>}
        </>
      )}
    </div>
  );
}

function Frage({
  auswahlfeld,
  id,
  version,
  start,
  aktualisieren,
}: {
  auswahlfeld: ReactNode;
  id: string;
  version: number;
  start: string;
  aktualisieren: () => void;
}) {
  const { t, i18n } = useTranslation();
  const [frage, setFrage] = useState(start);
  const feld = useRef<HTMLTextAreaElement>(null);
  const titel = useRef<HTMLHeadingElement>(null);
  const bearbeiten = useRef(false);
  const bereich = useRef<HTMLDivElement>(null);
  const lauf = useMutation({
    meta: { leseantwort: true },
    mutationFn: () => teamassistenten.fragen(id, version, frage.trim(), i18n.language),
    onError: aktualisieren,
  });
  useEffect(() => {
    if (lauf.isSuccess) {
      const fokus = document.activeElement;
      if (fokus === document.body || bereich.current?.contains(fokus)) titel.current?.focus();
    } else if (lauf.isIdle && bearbeiten.current) {
      bearbeiten.current = false;
      feld.current?.focus();
    }
  }, [lauf.isIdle, lauf.isSuccess]);
  return (
    <div ref={bereich} className="space-y-4">
      {lauf.isSuccess ? (
        <>
          <Ergebnis lauf={lauf.data} titel={titel} />
          <button
            type="button"
            data-testid="teamassistent-frage-bearbeiten"
            className="inline-flex min-h-9 items-center gap-2 rounded-btn px-2 text-sm font-semibold text-brand-text hover:bg-ink/5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand"
            onClick={() => {
              bearbeiten.current = true;
              lauf.reset();
            }}
          >
            <Pencil size={15} aria-hidden="true" />
            {t("teamassistenten.frageBearbeiten")}
          </button>
        </>
      ) : (
        <>
          {auswahlfeld}
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              if (frage.trim() && !lauf.isPending) lauf.mutate();
            }}
          >
            <Field label={t("teamassistenten.frage")}>
              <textarea
                ref={feld}
                className={eingabestil}
                rows={3}
                maxLength={1000}
                data-testid="teamassistent-frage"
                required
                value={frage}
                disabled={lauf.isPending}
                placeholder={t("teamassistenten.frageHinweis")}
                onChange={(e) => {
                  setFrage(e.target.value);
                  lauf.reset();
                }}
              />
            </Field>
            <Button
              type="submit"
              variant="primary"
              data-testid="teamassistent-senden"
              disabled={!frage.trim() || lauf.isPending}
            >
              {t(lauf.isPending ? "teamassistenten.antwortet" : "teamassistenten.fragen")}
            </Button>
          </form>
          {lauf.isError ? <p role="alert">{t(teamFehler(lauf.error))}</p> : null}
        </>
      )}
    </div>
  );
}

function Ergebnis({ lauf, titel }: { lauf: TeamLauf; titel: React.RefObject<HTMLHeadingElement> }) {
  const { t } = useTranslation();
  const { stand, text, quellen, kurzurteil } = lauf.antwort;
  // Der Server liefert den vollständigen Antworttext auch für Clients ohne Quellenkarte.
  // Nur den exakt wiederkehrenden Quellenblock abtrennen. Eigene Erläuterungen bleiben sichtbar.
  const zitate = quellen.map((q) => q.auszug).join("\n\n");
  const doppelteZitate = zitate.length > 0 && text.endsWith(`\n\n${zitate}`);
  const antworttext = doppelteZitate
    ? kurzurteil
      ? ""
      : text.slice(0, -(zitate.length + 2))
    : text;
  const Standzeichen = { belegt: CheckCircle2, widerspruch: TriangleAlert, offen: CircleHelp }[
    stand
  ];
  const farbe = {
    belegt: "text-trust-pos-text",
    widerspruch: "text-trust-crit-text",
    offen: "text-muted",
  }[stand];
  return (
    <div data-testid="teamassistent-antwort" className="space-y-3 pt-1">
      <h3
        ref={titel}
        tabIndex={-1}
        className={`flex w-fit items-center gap-2 rounded-sm text-lg font-semibold leading-tight ${farbe} focus-visible:outline focus-visible:outline-1 focus-visible:outline-offset-2 focus-visible:outline-brand`}
      >
        <Standzeichen size={17} aria-hidden="true" />
        {t(
          lauf.antwort.pruefung === "unvollstaendig"
            ? "teamassistenten.pruefungUnvollstaendig"
            : `teamassistenten.${stand}`,
        )}
      </h3>
      {antworttext && (
        <p className="whitespace-pre-line text-sm leading-relaxed text-text">{antworttext}</p>
      )}
      {quellen.map((q, index) => (
        <figure
          key={JSON.stringify([q.id, q.version, q.auszug])}
          className="min-w-0 space-y-2 border-l-2 border-hairline pl-3"
        >
          <blockquote className="whitespace-pre-line break-words text-sm leading-relaxed text-ink">
            {q.auszug}
          </blockquote>
          <figcaption>
            <Fassungsquelle
              id={q.id}
              fassung={q.version}
              zitat={q.auszug}
              titel={q.titel}
              nummer={index + 1}
              zurueckText={t("teamassistenten.zurAntwort")}
            />
          </figcaption>
        </figure>
      ))}
      <details className="group text-xs text-muted">
        <summary className="inline-flex min-h-8 cursor-pointer list-none items-center gap-1 rounded-sm font-semibold hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand [&::-webkit-details-marker]:hidden">
          <ChevronDown size={14} className="group-open:rotate-180" aria-hidden="true" />
          {t("teamassistenten.antwortdetails")}
        </summary>
        <p>{t("teamassistenten.beantwortetMit", { version: lauf.version })}</p>
      </details>
    </div>
  );
}

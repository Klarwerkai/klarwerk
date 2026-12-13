// ================================================================================================
// KLARA 01 (produkt:20261008:klara-basis) — das ECHTE Gespräch in Klaras Fläche.
// ================================================================================================
//
// Zeigt, was im echten Betrieb gilt, und zwar so, wie es TATSÄCHLICH ist:
//   · die Lage der KI (abgeschaltet, kein Modell, Status unbekannt) und den wirksamen Stand der
//     zentralen Freigabe für externe KI — dieselben Auskünfte wie Fragen-Seite und Kopfzeile;
//   · Beginn und Objektbezug des Gesprächs, den zuletzt bewusst begonnenen Schritt samt Stand;
//   · die Einwilligung dieses Gesprächs (ohne sie geht keine Frage los);
//   · jede Nachricht mit ihrer Herkunft („KI-Antwort" nur bei `demo: false`) und ihrem Speicherstand.
// Die Eingabe, der Stopp und die Figur stehen in `KlaraVorschau.tsx`.
import { skipToken, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Link } from "react-router-dom";
import { endpoints } from "../../api/endpoints";
import { useReasonerStatus } from "../../api/hooks";
import type { KlaraObjektbezug } from "../../api/klaraGespraech";
import type { KnowledgeClass } from "../../api/types";
import { useSession } from "../../app/AuthContext";
import { HOME_ROUTE } from "../../app/navigation";
// produkt:20261010:assistenz-name-avatar: `t` mit dem persönlichen Namen (`{{assistenz}}`).
import { useAssistenzT } from "../../lib/assistenzProfil";
import { zitatFragment } from "../../lib/belegstelle";
import { useKurzeAntworten } from "../../lib/gedaechtnis";
import { internerPfad } from "../../lib/internerPfad";
import { KNOWLEDGE_CLASS_META } from "../../lib/knowledgeClass";
import { formatKoTimestamp } from "../../lib/koDates";
import { gespeicherteFassungHref, leserHref } from "../../lib/objektbezug";
import { htmlToPlainText } from "../../lib/richText";
import { useAiAvailable } from "../../lib/useAiAvailable";
import { useAuthorName } from "../../lib/useAuthorName";
import { type ExternStand, externStand } from "../../shell/ExternStatus";
import { AnswerMarkdown } from "../AnswerMarkdown";
import { Quellreichweite } from "../fragen/Quellreichweite";
import { KlaraQuelllink } from "./BegleiterVergleichsquelle";
import { GespeicherterSatzvergleich } from "./GespeicherterSatzvergleich";
import { KiArbeitsweg } from "./KiArbeitsweg";
import { KlaraBrowserAuftraege } from "./KlaraBrowserAuftraege";
import { VorlesenKnopf } from "./KlaraSprache";
import {
  type EchtNachricht,
  einwilligen,
  loescheGespraech,
  neuesGespraech,
  nochmalSpeichern,
  schrittUnterbrochen,
  useEchtGespraech,
} from "./echt";
import { kurzText, starteEntwurf } from "./erinnerungen";
import { legeNotiz } from "./notizen";

const KNOPF =
  "inline-flex h-8 items-center gap-1 rounded-btn border border-hairline bg-surface px-2.5 text-[12px] font-semibold text-text hover:border-ink/30 disabled:opacity-40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand";
const KNOPF_KI =
  "inline-flex h-8 items-center rounded-btn border border-ai bg-ai-surface-2 px-2.5 text-[12px] font-semibold text-ai hover:bg-ai-surface-1 disabled:opacity-40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand";
const KLEINTITEL = "font-mono text-klein font-semibold uppercase tracking-wider text-muted-2";
const SCHILD = "rounded-pill px-1.5 py-0.5 font-mono text-klein font-semibold uppercase";

export interface KiLage {
  /** Der Administrator hat die KI abgeschaltet (D5) — dann geht keine Frage los. */
  abgeschaltet: boolean;
  /** Kein nutzbares Modell für „answer": Antworten kommen dann ohne KI. */
  ohneModell: boolean;
  /** Der Status ist nicht abrufbar. */
  unbekannt: boolean;
  extern: ExternStand | null;
}

/** Die Lage der KI für Klaras Frageweg — aus demselben öffentlichen Status wie Fragen-Seite und Kopfzeile. */
export function useKlaraKiLage(): KiLage {
  const status = useReasonerStatus();
  const antwort = useAiAvailable("answer");
  const abgeschaltet = status.data?.kiAbgeschaltet === true;
  return {
    abgeschaltet,
    ohneModell: !abgeschaltet && !antwort.isLoading && !antwort.statusUnknown && !antwort.available,
    unbekannt: antwort.statusUnknown,
    extern: externStand(status.data),
  };
}

function bezugZeile(b: KlaraObjektbezug): { seite: string; objekt: string } {
  return { seite: b.seitenName, objekt: b.objekt };
}

/**
 * Klara 03 · K2: der Bezug, mit dem ein Schritt festgehalten wurde — Markierung oder frei, Fassung
 * und Absatz von DAMALS. Er kommt aus der Ablage und wird nie aus der aktuellen Seite ergänzt.
 */
function BezugVonDamals({ b }: { b: KlaraObjektbezug }): JSX.Element | null {
  const { t } = useAssistenzT();
  const teile: string[] = [];
  if (b.bezug === "frei") {
    teile.push(t("klarakontext.verlauf.frei"));
  } else if (b.bezug === "markierung") {
    teile.push(
      b.absatz
        ? t("klarakontext.verlauf.markierungAbsatz", { nr: b.absatz })
        : t("klarakontext.verlauf.markierung"),
    );
  }
  if (b.fassung) {
    teile.push(t("klarakontext.fassung", { nr: b.fassung }));
  }
  if (teile.length === 0) {
    return null;
  }
  return (
    <span data-testid="klara-nachricht-bezug" data-bezug={b.bezug ?? ""}>
      {teile.join(" · ")}
    </span>
  );
}

/** Die Freigabe gehört zur zitierten Fassung, auch wenn inzwischen jemand eine neuere freigab. */
function Freigabeperson({ koId, fassung }: { koId: string; fassung: number }): JSX.Element | null {
  const { t } = useAssistenzT();
  const { user } = useSession();
  const name = useAuthorName();
  const beleg = useQuery({
    queryKey: ["begleiter-belegfassung", user?.id, koId, fassung],
    queryFn: user ? () => endpoints.ko.belegfassung(koId, fassung) : skipToken,
    retry: false,
    gcTime: 0,
  });
  if (beleg.isPending || beleg.isFetching) return null;
  const freigegebenVon =
    beleg.isSuccess && beleg.data.id === koId && beleg.data.fassung === fassung
      ? beleg.data.freigegebenVon
      : null;
  return (
    <span className="text-muted">
      {beleg.data?.id === koId && beleg.data.fassung === fassung && (
        <>
          {beleg.data.autor
            ? t("begleiter.quellenautor.name", { person: name(beleg.data.autor) })
            : t("begleiter.quellenautor.unbekannt")}
          {" · "}
        </>
      )}
      {freigegebenVon
        ? t("begleiter.vergleich.freigegebenVon", {
            person: beleg.data?.freigegebenVonName ?? name(freigegebenVon),
          })
        : t("begleiter.vergleich.freigabeUnbekannt")}
    </span>
  );
}

function Originalbeleg({
  koId,
  fassung,
  stelle,
  sprache,
}: { koId: string; fassung: number; stelle: string; sprache?: string | undefined }): JSX.Element {
  const { t } = useAssistenzT(sprache);
  const { user } = useSession();
  const [offen, setOffen] = useState(false);
  const versionen = useQuery({
    queryKey: ["klara-originalbeleg", user?.id, koId, fassung],
    queryFn: user && offen ? () => endpoints.ko.versions(koId) : skipToken,
    staleTime: 0,
    gcTime: 0,
    retry: false,
  });
  const f =
    offen && user && versionen.isSuccess && !versionen.isFetching
      ? versionen.data.find((v) => v.koId === koId && v.version === fassung)?.snapshot
      : undefined;
  const belegt =
    f && (f.statement.includes(stelle) || htmlToPlainText(f.bodyHtml ?? "").includes(stelle));
  return (
    <details className="mt-1 text-muted" onToggle={(e) => setOffen(e.currentTarget.open)}>
      <summary className="cursor-pointer">
        {t("ask.scopeOriginal", sprache ? { lng: sprache } : {})}
      </summary>
      {offen &&
        (belegt ? (
          <blockquote className="mt-1 border-l-2 border-hairline pl-2 text-text">
            {stelle}
          </blockquote>
        ) : (
          <output>
            {t(versionen.isFetching ? "quellen.gespeichert.laedt" : "quellen.gespeichert.fehler")}
          </output>
        ))}
    </details>
  );
}

/** Titel und tatsächlich zitierte Fassung stehen direkt am Urteil. */
function QuellenZeile({
  n,
  kompakt = false,
  herkunft,
}: { n: EchtNachricht; kompakt?: boolean; herkunft: JSX.Element }): JSX.Element {
  const { t } = useAssistenzT(n.lesesprache);
  const angaben = new Map((n.quellenAngaben ?? []).map((a) => [a.koId, a]));
  return (
    <ul
      className="mt-3 space-y-1.5 border-t border-hairline pt-2 text-[12px]"
      data-testid="klara-quellen"
    >
      <li className="font-semibold text-muted">{t("klaragespraech.quellen")}</li>
      {n.quellen.map((q) => {
        const a = angaben.get(q);
        const geprueft = a?.geprueft === true ? "ja" : a?.geprueft === false ? "nein" : "unbekannt";
        const fassung = a?.fassung ?? null;
        const linktext = `[${a?.kandidatenIndex ?? "?"}] ${a?.titel ?? t("klarakontext.quelle.ohneTitel")}`;
        return (
          <li
            key={q}
            data-testid="klara-quelle"
            data-ko={q}
            data-fassung={fassung ?? ""}
            data-geprueft={geprueft}
            className="min-w-0"
          >
            {kompakt && fassung && geprueft === "ja" ? (
              <KlaraQuelllink
                id={q}
                fassung={fassung}
                zitat={a?.originalstelle ?? ""}
                zurueckText={t("teamassistenten.zurAntwort")}
              >
                {linktext}
              </KlaraQuelllink>
            ) : (
              <Link
                to={
                  fassung
                    ? gespeicherteFassungHref(q, fassung) + zitatFragment(a?.originalstelle ?? "")
                    : leserHref({ koId: q, fassung: null })
                }
                className="rounded-sm font-semibold text-brand-text underline underline-offset-2 focus-visible:outline focus-visible:outline-2 [overflow-wrap:anywhere]"
              >
                {linktext}
              </Link>
            )}
            <div className="flex flex-wrap items-baseline gap-x-2 text-muted">
              <span>
                {fassung
                  ? t("klarakontext.fassung", { nr: fassung })
                  : t("klarakontext.quelle.fassungUnbekannt")}
              </span>
              {(!kompakt || geprueft !== "ja" || !fassung) && (
                <span className={geprueft === "nein" ? "text-trust-warn-text" : undefined}>
                  {t(`klarakontext.quelle.geprueft.${geprueft}`)}
                </span>
              )}
              {fassung && geprueft !== "nein" ? (
                <Freigabeperson koId={q} fassung={fassung} />
              ) : null}
            </div>
            {fassung && a?.originalstelle && (
              <Originalbeleg
                koId={q}
                fassung={fassung}
                stelle={a.originalstelle}
                sprache={n.lesesprache}
              />
            )}
          </li>
        );
      })}
      {kompakt && (
        <li>
          <details data-testid="klara-quellen-details">
            <summary className="cursor-pointer text-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand">
              {t("klaragespraech.antwort.details")}
            </summary>
            <div className="mt-1 flex flex-wrap gap-x-1 text-muted">{herkunft}</div>
            <p className="mt-1 text-muted">{t("assistenzminimal.quellen.details")}</p>
            <ul className="mt-0.5 space-y-0.5 pl-2 text-muted">
              {n.quellen.map((q) => {
                const a = angaben.get(q);
                const geprueft =
                  a?.geprueft === true ? "ja" : a?.geprueft === false ? "nein" : "unbekannt";
                const fassung = a?.fassung
                  ? t("klarakontext.fassung", { nr: a.fassung })
                  : t("klarakontext.quelle.fassungUnbekannt");
                const angabe = a
                  ? `${fassung} · ${t(`klarakontext.quelle.geprueft.${geprueft}`)}`
                  : t("klarakontext.quelle.ohneAngaben");
                return (
                  <li key={q} data-testid="klara-quelle-detail" data-ko={q}>
                    [{a?.kandidatenIndex ?? "?"}] {angabe}
                  </li>
                );
              })}
            </ul>
          </details>
        </li>
      )}
    </ul>
  );
}

function NachrichtEcht({
  n,
  sprecher,
  gespraechId,
  kompakt = false,
}: {
  n: EchtNachricht;
  sprecher?: string | undefined;
  /** Klara 06: das gespeicherte Gespräch, aus dem eine Nachricht zur Notiz werden kann. */
  gespraechId: string | null;
  kompakt?: boolean;
}): JSX.Element {
  // produkt:20261010:assistenz-name-avatar: `t` mit dem persönlichen Namen (`{{assistenz}}`).
  const { t, i18n } = useAssistenzT(n.lesesprache);
  const klasse =
    n.wissensklasse && n.wissensklasse !== "gesichert" && n.wissensklasse in KNOWLEDGE_CLASS_META
      ? KNOWLEDGE_CLASS_META[n.wissensklasse as KnowledgeClass]
      : null;
  const kurz = useKurzeAntworten();
  if (n.grund === "inhalt_nicht_verfuegbar") {
    return (
      <li data-testid="klara-inhalt-nicht-verfuegbar" className="text-[12px] text-muted">
        {t("klaragespraech.inhaltNichtVerfuegbar")}
      </li>
    );
  }
  const istAntwort = n.modus === "ki" || n.modus === "ohne_ki";
  // Klara 03 · K3: eine Antwort ohne jede Quelle hat keine Grundlage — das steht als Kennzeichen da.
  const ohneGrundlage = n.modus === "ohne_ki" && n.quellen.length === 0;
  const keineBelegteAntwort = ohneGrundlage && n.grund === "keine_belegte_antwort";
  const wartetAufLesefassung = Boolean(
    n.lesesprache && n.gespeichert === "laeuft" && n.quellen.length,
  );
  const nachrichtentext = wartetAufLesefassung
    ? ""
    : keineBelegteAntwort
      ? t("klaragespraech.antwort.keine", n.lesesprache ? { lng: n.lesesprache } : {})
      : (n.lesefassung?.text ?? n.text);
  // Der erste Absatz bleibt auch bei kurzen Antworten lesbar, wenn weitere Absätze folgen.
  const absatzende = kurz ? nachrichtentext.search(/\r?\n\s*\n/) : -1;
  const herkunft = (
    <>
      <span className={istAntwort ? undefined : "font-semibold text-text"}>
        {n.von === "du"
          ? t("klaravorschau.verlauf.du")
          : (sprecher ?? t("klaravorschau.verlauf.klara"))}
      </span>
      <span data-testid="klara-nachricht-herkunft">
        {t("klaravorschau.verlauf.auf", bezugZeile(n.objektbezug))}
      </span>
      <BezugVonDamals b={n.objektbezug} />
    </>
  );
  // Klara 06: nur eine vom Server bestätigte Nachricht mit Inhalt (kein Fehler, kein Stopp).
  const notizFaehig =
    gespraechId !== null &&
    n.gespeichert === "ja" &&
    !keineBelegteAntwort &&
    n.modus !== "fehler" &&
    n.modus !== "abgebrochen";
  return (
    <li
      data-testid="klara-nachricht"
      id={`klara-nachricht-${n.id}`}
      data-nachricht-id={n.id}
      tabIndex={n.satzvergleich ? -1 : undefined}
      data-von={n.von}
      data-modus={n.modus}
      data-gespeichert={n.gespeichert}
      className={`rounded-card px-2.5 py-2 text-[12px] leading-relaxed ${
        n.von === "du"
          ? "ml-6 bg-ink/5 text-text"
          : n.modus === "fehler"
            ? "mr-2 border border-hairline bg-trust-crit-bg text-trust-crit-text"
            : istAntwort
              ? "mr-2 border border-hairline bg-surface text-text"
              : "mr-2 border border-ai/30 bg-ai-surface-2 text-text"
      }`}
    >
      {istAntwort && n.satzvergleich ? (
        <div data-testid="klara-antworttext">
          <GespeicherterSatzvergleich nachricht={n} />
        </div>
      ) : (
        istAntwort && (
          <div data-testid="klara-antworttext" className="text-[14px] leading-relaxed text-text">
            {wartetAufLesefassung && (
              <output>
                {t("klaragespraech.lesefassungLaedt", n.lesesprache ? { lng: n.lesesprache } : {})}
              </output>
            )}
            {(n.lesefassung?.text === null ||
              (n.lesesprache && n.gespeichert === "nein" && n.quellen.length > 0)) && (
              <p className="mb-1 text-[12px] text-muted">
                {t("klaragespraech.lesefehlt", {
                  lng: n.lesesprache ?? n.lesefassung?.sprache ?? i18n.language,
                })}
              </p>
            )}
            {wartetAufLesefassung ? null : kurz && !keineBelegteAntwort ? (
              <>
                {absatzende > 0 && (
                  <AnswerMarkdown
                    className="font-semibold"
                    text={nachrichtentext.slice(0, absatzende)}
                  />
                )}
                <details data-testid="klara-antwort-kurz">
                  <summary className="cursor-pointer font-semibold text-brand-text">
                    {t("klaragedaechtnis.vollstaendig")}
                  </summary>
                  <AnswerMarkdown
                    text={
                      absatzende > 0
                        ? nachrichtentext.slice(absatzende).trimStart()
                        : nachrichtentext
                    }
                  />
                </details>
              </>
            ) : keineBelegteAntwort && n.themenquelle ? (
              <Quellreichweite quelle={n.themenquelle} sprache={n.lesesprache} />
            ) : (
              <AnswerMarkdown className="[&>p:first-child]:font-semibold" text={nachrichtentext} />
            )}
          </div>
        )
      )}
      {istAntwort && !n.satzvergleich && n.quellen.length > 0 ? (
        <QuellenZeile n={n} kompakt={kompakt} herkunft={herkunft} />
      ) : null}
      {keineBelegteAntwort && n.lueckeId && (
        <Link
          to={`/luecke/${encodeURIComponent(n.lueckeId)}`}
          className="mt-2 inline-block font-semibold text-brand-text hover:underline"
        >
          {t("ask.scopeFachperson", n.lesesprache ? { lng: n.lesesprache } : {})}
        </Link>
      )}
      {istAntwort && n.pruefungUnvollstaendig && (
        <details className="mt-2 text-xs text-muted">
          <summary className="cursor-pointer">
            {t("ask.scopePruefung", n.lesesprache ? { lng: n.lesesprache } : {})}
          </summary>
          <p>
            {t("ask.checkCaveat.incomplete", {
              ...(n.lesesprache ? { lng: n.lesesprache } : {}),
              unproven: n.pruefungUnvollstaendig.anzahl,
              total: n.pruefungUnvollstaendig.gesamt,
            })}
          </p>
        </details>
      )}
      <div
        className={`flex flex-wrap items-baseline gap-x-1.5 text-klein text-muted ${istAntwort ? "mt-3" : "mb-0.5"}`}
      >
        {n.modus === "ki" ? (
          <>
            <span data-testid="klara-echt-kennzeichen" className="font-semibold text-text">
              {t("klaragespraech.label.ki")}
            </span>
            <span aria-hidden="true">·</span>
            <span>{t("klaragespraech.label.kiHinweis")}</span>
          </>
        ) : n.modus === "ohne_ki" && !ohneGrundlage ? (
          <span
            data-testid="klara-echt-kennzeichen"
            className={`${SCHILD} border border-hairline bg-surface text-muted`}
          >
            {t("klaragespraech.label.ohneKi")}
          </span>
        ) : n.modus === "hilfetext" ? (
          <span
            data-testid="klara-echt-kennzeichen"
            className={`${SCHILD} border border-hairline bg-surface text-muted`}
          >
            {t("klaragespraech.label.hilfetext")}
          </span>
        ) : n.modus === "abgebrochen" ? (
          <span data-testid="klara-echt-kennzeichen" className={`${SCHILD} bg-ink/5 text-text`}>
            {t("klaragespraech.label.abgebrochen")}
          </span>
        ) : n.modus === "fehler" ? (
          <span
            data-testid="klara-echt-kennzeichen"
            className={`${SCHILD} border border-hairline bg-surface text-trust-crit-text`}
          >
            {t("klaragespraech.label.fehler")}
          </span>
        ) : null}
        {(!kompakt || !istAntwort || n.quellen.length === 0) && herkunft}
        {klasse ? (
          <span className={`${SCHILD} border border-hairline bg-surface text-muted`}>
            {t(klasse.labelKey)}
          </span>
        ) : null}
        {ohneGrundlage ? (
          <span
            data-testid="klara-grundlage-fehlt"
            className={`${SCHILD} bg-trust-warn-bg text-trust-warn-text`}
          >
            {t("klarakontext.grundlage.kennzeichen")}
          </span>
        ) : null}
      </div>
      {!istAntwort && <p className="whitespace-pre-line">{nachrichtentext}</p>}
      {/* Klara 02: jede Antwort und jeder Hilfetext kann vorgelesen werden — nur auf Klick.
          Klara 06: eine GESPEICHERTE Nachricht kann zur privaten Notiz werden; der Server übernimmt
          Wortlaut und Ort aus dem eigenen Gespräch. Derselbe Vorgang je Nachricht: keine Doppelnotiz. */}
      {(n.von === "klara" && nachrichtentext) || notizFaehig ? (
        <div className="mt-1 flex flex-wrap items-center gap-1.5">
          {n.von === "klara" && nachrichtentext ? (
            <VorlesenKnopf id={n.id} text={nachrichtentext} />
          ) : null}
          {notizFaehig && gespraechId ? (
            <button
              type="button"
              data-testid="klara-nachricht-als-notiz"
              onClick={() =>
                void legeNotiz(
                  { weg: "gespraech", quelle: { gespraechId, nachrichtId: n.id } },
                  t,
                  `gespraech-${n.id}`,
                )
              }
              className={KNOPF}
            >
              {t("klaranotiz.nachrichtAlsNotiz")}
            </button>
          ) : null}
          {/* Klara 10: aus einer gespeicherten Nachricht eine Erinnerung anfangen — gespeichert
              wird erst nach geklärter Zeit im Entwurf unter „Meine Erinnerungen“. */}
          {notizFaehig && gespraechId ? (
            <button
              type="button"
              data-testid="klara-nachricht-erinnern"
              title={t("klaraerinnerung.erinnernHilfe")}
              onClick={() =>
                starteEntwurf(
                  { art: "gespraech", gespraechId, nachrichtId: n.id },
                  t("klaraerinnerung.bezug.gespraech", { auszug: kurzText(nachrichtentext) }),
                  kurzText(nachrichtentext),
                )
              }
              className={KNOPF}
            >
              {t("klaraerinnerung.erinnern")}
            </button>
          ) : null}
        </div>
      ) : null}
      {n.gespeichert === "laeuft" ? (
        <p data-testid="klara-speicherstand" className="mt-1 text-klein text-muted-2">
          {t("klaragespraech.gespeichert.laeuft")}
        </p>
      ) : n.gespeichert === "nein" ? (
        <p
          data-testid="klara-speicherstand"
          className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] font-semibold text-trust-crit-text"
        >
          {n.ohneBeleg
            ? t("klaragespraech.gespeichert.ohneBeleg")
            : t("klaragespraech.gespeichert.nein")}
          {n.nochmal ? (
            <button
              type="button"
              data-testid="klara-nochmal-speichern"
              onClick={() => void nochmalSpeichern(n.id)}
              className={KNOPF}
            >
              {t("klaragespraech.gespeichert.nochmal")}
            </button>
          ) : null}
        </p>
      ) : null}
    </li>
  );
}

export function KlaraEchtGespraech({
  kontext,
  pfad,
  ki,
  onErneutFragen,
  onNeuLaden,
  sprecher,
  minimal = false,
  begruessungImVerlauf = true,
}: {
  kontext: KlaraObjektbezug;
  pfad: string;
  ki: KiLage;
  /**
   * produkt:20261011:assistenz-minimalistische-oberflaeche: im Gesprächsbereich der Grundansicht
   * nur, was zum Gespräch gehört — Ladezustand, Fehler, ein unbeantworteter letzter Schritt und der
   * ungekürzte Verlauf. KI-Lage, Datenweg, Beginn, Einwilligung und Verwaltung stehen in
   * Kontextdetails und Menü (`AssistenzMinimal.tsx`).
   */
  minimal?: boolean;
  begruessungImVerlauf?: boolean;
  /** Klara 03: der gespeicherte Wortlaut UND der Bezug von damals — nichts wird neu zusammengesetzt. */
  onErneutFragen: (frage: string, bezug: KlaraObjektbezug) => void;
  onNeuLaden: () => void;
  /**
   * Assistenz im Produkt: der sichtbare Name der Assistenz an ihren Nachrichten und im leeren
   * Verlauf (Profilname oder neutral). Ohne Angabe wie geliefert „Klara“.
   */
  sprecher?: string;
}): JSX.Element {
  const { t, i18n } = useAssistenzT();
  const e = useEchtGespraech();
  const sichtbareNachrichten = e.nachrichten.filter((n) => !n.rechteUngeprueft);
  const ladetext =
    e.laden === "fehler"
      ? ""
      : sichtbareNachrichten.length < e.nachrichten.length
        ? t("klaragespraech.quellzugriffPruefen")
        : e.laden === "laedt"
          ? t("klaragespraech.laden")
          : "";
  const [loeschenFragen, setLoeschenFragen] = useState(false);
  const g = e.gespraech;
  const schritt = g?.letzterSchritt ?? null;
  const unterbrochen = schrittUnterbrochen(schritt, e.laeuftSeit);
  const schrittStand = unterbrochen ? "unterbrochen" : (schritt?.stand ?? null);

  if (minimal) {
    const offenerSchritt =
      schritt?.art === "frage" &&
      schrittStand !== null &&
      schrittStand !== "beantwortet" &&
      schrittStand !== "laeuft";
    return (
      <>
        {/* Der Ladezustand als Merkmal (Tests, Hilfstechnik) — sichtbar nur, solange er etwas sagt. */}
        <p
          data-testid="klara-echt-hinweis"
          data-laden={e.laden}
          aria-live="polite"
          className={ladetext ? "text-[11.5px] text-muted-2" : "sr-only"}
        >
          {ladetext}
        </p>
        {e.laden === "fehler" ? (
          <div
            data-testid="klara-echt-ladefehler"
            className="rounded-btn bg-trust-crit-bg px-2.5 py-1.5 text-[11.5px] text-trust-crit-text"
          >
            <p>{t("klaragespraech.ladeFehler", { grund: e.ladeFehler ?? "" })}</p>
            <button
              type="button"
              data-testid="klara-echt-nochmal-laden"
              onClick={onNeuLaden}
              className={`${KNOPF} mt-1`}
            >
              {t("klaragespraech.ladenNochmal")}
            </button>
          </div>
        ) : null}
        {e.hinweis ? (
          <p
            role="alert"
            data-testid="klara-echt-fehlerhinweis"
            className="rounded-btn bg-trust-crit-bg px-2.5 py-1.5 text-[11.5px] text-trust-crit-text"
          >
            {e.hinweis}
          </p>
        ) : null}
        {/* Der ganze gespeicherte Verlauf — keine Kürzung zugunsten der Optik. */}
        <section data-testid="klara-verlauf" aria-label={t("klaravorschau.verlauf.titel")}>
          {begruessungImVerlauf && e.nachrichten.length === 0 && e.laden === "bereit" ? (
            <p data-testid="klara-echt-leer" className="py-6 text-center text-[15px] text-muted">
              {t("assistenzminimal.leer")}
            </p>
          ) : (
            <ol className="space-y-2">
              {sichtbareNachrichten.map((n) => (
                <NachrichtEcht
                  key={n.id}
                  n={n}
                  sprecher={sprecher}
                  gespraechId={g?.id ?? null}
                  kompakt
                />
              ))}
            </ol>
          )}
        </section>
        {/* Vorhandene Browseraktionsbelege bleiben auch in der kompakten Gesprächsansicht erreichbar. */}
        {g ? <KlaraBrowserAuftraege gespraechId={g.id} /> : null}
        {/* Ein unbeantworteter letzter Schritt (unterbrochen, gestoppt, fehlgeschlagen) mit dem
            Weg, ihn mit Wortlaut und Bezug von damals erneut zu stellen. */}
        {offenerSchritt && schritt ? (
          <div
            data-testid="klara-letzter-schritt"
            data-stand={schrittStand ?? ""}
            className="rounded-card border border-hairline bg-page px-2.5 py-2 text-[12px] text-text"
          >
            <p>
              {t("klaragespraech.schritt.frage", { text: schritt.text })}
              {" · "}
              <span data-testid="klara-letzter-schritt-stand" className="font-semibold">
                {t(`klaragespraech.schritt.stand.${schrittStand}`)}
              </span>
            </p>
            {g?.einwilligungAm && !ki.abgeschaltet && e.laeuftSeit === null ? (
              <button
                type="button"
                data-testid="klara-schritt-nochmal"
                onClick={() => onErneutFragen(schritt.text, schritt.objektbezug)}
                className={`${KNOPF_KI} mt-1`}
              >
                {t("klaragespraech.schritt.nochmal")}
              </button>
            ) : null}
          </div>
        ) : null}
        {!e.schrittGespeichert ? (
          <p
            data-testid="klara-schritt-nicht-gespeichert"
            className="text-[11px] font-semibold text-trust-crit-text"
          >
            {t("klaragespraech.schritt.nichtGespeichert")}
          </p>
        ) : null}
      </>
    );
  }

  return (
    <>
      <p
        data-testid="klara-echt-hinweis"
        data-laden={e.laden}
        className="rounded-btn bg-ai-surface-2 px-2.5 py-1.5 text-[11.5px] leading-relaxed text-text"
      >
        {t("klaragespraech.hinweis")}
      </p>

      {/* Die Lage der KI — so, wie der Server sie meldet. */}
      {ki.abgeschaltet ? (
        <p
          data-testid="klara-ki-aus"
          className="rounded-btn bg-trust-crit-bg px-2.5 py-1.5 text-[11.5px] leading-relaxed text-trust-crit-text"
        >
          {t("d5kiaus.hinweis")}
        </p>
      ) : ki.ohneModell ? (
        <p
          data-testid="klara-ki-ohne-modell"
          className="rounded-btn bg-trust-warn-bg px-2.5 py-1.5 text-[11.5px] leading-relaxed text-trust-warn-text"
        >
          {t("klaragespraech.ki.ohneModell")}
        </p>
      ) : ki.unbekannt ? (
        <p data-testid="klara-ki-unbekannt" className="text-[11.5px] text-muted-2">
          {t("klaragespraech.ki.unbekannt")}
        </p>
      ) : null}
      {ki.extern ? (
        <p
          data-testid="klara-extern"
          data-extern={ki.extern}
          title={t("topbar.extern.hinweis")}
          className="text-[11px] font-semibold text-muted"
        >
          {ki.extern === "blockiert"
            ? t("topbar.extern.blockiert")
            : ki.extern === "frei"
              ? t("topbar.extern.frei")
              : t("topbar.extern.freiVertraulich")}
        </p>
      ) : null}

      {ladetext ? (
        <p data-testid="klara-echt-laden" aria-live="polite" className="text-[11.5px] text-muted-2">
          {ladetext}
        </p>
      ) : e.laden === "fehler" ? (
        <div
          data-testid="klara-echt-ladefehler"
          className="rounded-btn bg-trust-crit-bg px-2.5 py-1.5 text-[11.5px] text-trust-crit-text"
        >
          <p>{t("klaragespraech.ladeFehler", { grund: e.ladeFehler ?? "" })}</p>
          <button
            type="button"
            data-testid="klara-echt-nochmal-laden"
            onClick={onNeuLaden}
            className={`${KNOPF} mt-1`}
          >
            {t("klaragespraech.ladenNochmal")}
          </button>
        </div>
      ) : null}

      {/* Beginn und letzter Schritt — mit dem Objektbezug von damals. */}
      {g ? (
        <section data-testid="klara-echt-stand" className="space-y-1">
          <p data-testid="klara-gespraech-beginn" className="text-[11.5px] text-muted">
            {t("klaragespraech.beginn", bezugZeile(g.objektbezug))}{" "}
            {g.objektbezug.pfad !== pfad ? (
              <Link
                // R-1398: der Pfad kommt vom Server zurück — nur ein interner Pfad wird Ziel.
                to={internerPfad(g.objektbezug.pfad, HOME_ROUTE)}
                data-testid="klara-gespraech-beginn-link"
                className="font-semibold text-brand-text hover:underline"
              >
                {t("klaragespraech.zurueck")}
              </Link>
            ) : null}
          </p>
          {schritt ? (
            <div
              data-testid="klara-letzter-schritt"
              data-stand={schrittStand ?? ""}
              className="rounded-card border border-hairline bg-page px-2.5 py-2"
            >
              <p className={KLEINTITEL}>{t("klaragespraech.schritt.titel")}</p>
              <p className="text-[12px] text-text">
                {schritt.art === "frage"
                  ? t("klaragespraech.schritt.frage", { text: schritt.text })
                  : t("klaragespraech.schritt.hilfe", { text: schritt.text })}
                {" · "}
                <span data-testid="klara-letzter-schritt-stand" className="font-semibold">
                  {t(`klaragespraech.schritt.stand.${schrittStand ?? "laeuft"}`)}
                </span>
              </p>
              <p data-testid="klara-letzter-schritt-ort" className="text-[11px] text-muted">
                {t("klaragespraech.schritt.ort", bezugZeile(schritt.objektbezug))}{" "}
                {schritt.objektbezug.pfad !== pfad ? (
                  <Link
                    to={internerPfad(schritt.objektbezug.pfad, HOME_ROUTE)}
                    className="font-semibold text-brand-text hover:underline"
                  >
                    {t("klaragespraech.zurueck")}
                  </Link>
                ) : null}
              </p>
              {schritt.art === "frage" &&
              schrittStand !== "beantwortet" &&
              schrittStand !== "laeuft" &&
              g.einwilligungAm &&
              !ki.abgeschaltet &&
              e.laeuftSeit === null ? (
                <button
                  type="button"
                  data-testid="klara-schritt-nochmal"
                  onClick={() => onErneutFragen(schritt.text, schritt.objektbezug)}
                  className={`${KNOPF_KI} mt-1`}
                >
                  {t("klaragespraech.schritt.nochmal")}
                </button>
              ) : null}
            </div>
          ) : null}
        </section>
      ) : null}
      {!e.schrittGespeichert ? (
        <p
          data-testid="klara-schritt-nicht-gespeichert"
          className="text-[11px] font-semibold text-trust-crit-text"
        >
          {t("klaragespraech.schritt.nichtGespeichert")}
        </p>
      ) : null}

      {/* Einwilligung dieses Gesprächs — erst wenn das gespeicherte Gespräch gelesen ist, damit
          keine Zustimmung ein zweites, leeres Gespräch neben dem vorhandenen anlegt. */}
      {e.laden === "bereit" && !g?.einwilligungAm ? (
        <section
          data-testid="klara-einwilligung"
          className="rounded-card border border-ai/40 bg-surface px-3 py-2.5"
        >
          <h3 className="text-[12px] font-semibold text-ink">
            {t("klaragespraech.einwilligung.titel")}
          </h3>
          <p className="mt-0.5 text-[11.5px] leading-relaxed text-text">
            {t("klaragespraech.einwilligung.text")}
          </p>
          <button
            type="button"
            data-testid="klara-einwilligung-erteilen"
            onClick={() => void einwilligen(true, kontext, t)}
            className={`${KNOPF_KI} mt-1.5`}
          >
            {t("klaragespraech.einwilligung.erteilen")}
          </button>
        </section>
      ) : g?.einwilligungAm ? (
        <p
          data-testid="klara-einwilligung-erteilt"
          className="flex flex-wrap items-center gap-1.5 text-[11px] text-muted"
        >
          {t("klaragespraech.einwilligung.erteilt", {
            zeit: formatKoTimestamp(g.einwilligungAm, i18n.language) ?? "—",
          })}
          <button
            type="button"
            data-testid="klara-einwilligung-widerrufen"
            disabled={e.laeuftSeit !== null}
            onClick={() => void einwilligen(false, kontext, t)}
            className={KNOPF}
          >
            {t("klaragespraech.einwilligung.widerrufen")}
          </button>
        </p>
      ) : null}

      {e.hinweis ? (
        <p
          role="alert"
          data-testid="klara-echt-fehlerhinweis"
          className="rounded-btn bg-trust-crit-bg px-2.5 py-1.5 text-[11.5px] text-trust-crit-text"
        >
          {e.hinweis}
        </p>
      ) : null}

      {/* Verlauf — jede Nachricht mit Herkunft und Speicherstand. */}
      <section data-testid="klara-verlauf" aria-label={t("klaravorschau.verlauf.titel")}>
        <p className={KLEINTITEL}>{t("klaravorschau.verlauf.titel")}</p>
        {e.nachrichten.length === 0 ? (
          <p data-testid="klara-echt-leer" className="mt-1 text-[11.5px] text-muted-2">
            {sprecher ? t("klaraprodukt.leer") : t("klaragespraech.leer")}
          </p>
        ) : (
          <ol className="mt-1 space-y-2">
            {sichtbareNachrichten.map((n) => (
              <NachrichtEcht key={n.id} n={n} sprecher={sprecher} gespraechId={g?.id ?? null} />
            ))}
          </ol>
        )}
      </section>

      {/* BPA-13: mit einer ausgewählten KI arbeiten — am eigenen, gespeicherten Gespräch. */}
      {g ? <KiArbeitsweg gespraechId={g.id} kontext={kontext} /> : null}

      {/* BPA-03: was Klara im Browser auf einer freigegebenen Seite getan hat — der Ergebnisbeleg. */}
      {g ? <KlaraBrowserAuftraege gespraechId={g.id} /> : null}

      {g ? (
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            data-testid="klara-neues-gespraech"
            disabled={e.laeuftSeit !== null}
            onClick={() => {
              setLoeschenFragen(false);
              void neuesGespraech(kontext, t);
            }}
            className={KNOPF}
          >
            {t("klaragespraech.neu")}
          </button>
          {loeschenFragen ? (
            <>
              <button
                type="button"
                data-testid="klara-gespraech-loeschen-bestaetigen"
                onClick={() => {
                  setLoeschenFragen(false);
                  void loescheGespraech(t);
                }}
                className={KNOPF}
              >
                {t("klaragespraech.loeschenBestaetigen")}
              </button>
              <button
                type="button"
                data-testid="klara-gespraech-loeschen-abbrechen"
                onClick={() => setLoeschenFragen(false)}
                className={KNOPF}
              >
                {t("klaragespraech.loeschenAbbrechen")}
              </button>
            </>
          ) : (
            <button
              type="button"
              data-testid="klara-gespraech-loeschen"
              disabled={e.laeuftSeit !== null}
              onClick={() => setLoeschenFragen(true)}
              className={KNOPF}
            >
              {t("klaragespraech.loeschen")}
            </button>
          )}
        </div>
      ) : null}
    </>
  );
}

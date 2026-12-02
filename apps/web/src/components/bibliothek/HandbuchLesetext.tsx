import { useQuery } from "@tanstack/react-query";
import { CalendarClock, CircleCheck, Info } from "lucide-react";
import { Fragment, type RefObject, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useLocation } from "react-router-dom";
import { api } from "../../api/client";
import { sanitizeHtml } from "../../lib/richText";
import { Modal } from "../Modal";
import { SanitizedHtml } from "../SanitizedHtml";
import { HandbuchGrafik, type HandbuchGrafiken } from "./HandbuchGrafik";

import "./HandbuchLesetext.css";

interface Abbildung {
  id: string;
  afterHeading: string;
  alt: string;
  caption: string;
  label?: string;
  data: string;
}

/** Match illustrations against the headings in the actual sanitised edition. */
function abschnitte(html: string) {
  if (typeof document === "undefined") return [{ titel: "", html }];
  const vorlage = document.createElement("template");
  vorlage.innerHTML = sanitizeHtml(html);
  const teile = [];
  let titel = "";
  let inhalt = document.createElement("div");
  for (const kind of Array.from(vorlage.content.childNodes)) {
    if (kind.nodeType === 1 && /^H[23]$/.test(kind.nodeName)) {
      if (inhalt.hasChildNodes()) teile.push({ titel, html: inhalt.innerHTML });
      inhalt = document.createElement("div");
      titel = (kind.textContent ?? "").trim();
    }
    inhalt.append(kind);
  }
  if (inhalt.hasChildNodes()) teile.push({ titel, html: inhalt.innerHTML });
  return teile;
}

export function useHandbuchAusgabe(koId: string, fassung: number) {
  const bilderabfrage = useQuery({
    queryKey: ["produktwissen", "lesebilder", koId, fassung],
    queryFn: () =>
      api.get<
        {
          figures?: Abbildung[];
          illustratedArticles?: { id: string; title: string }[];
        } & HandbuchGrafiken
      >(`/produktwissen/artikel?lesebilder=${encodeURIComponent(koId)}&fassung=${fassung}`),
    enabled: fassung === 1,
    retry: false,
    gcTime: 0,
    refetchOnMount: "always",
    refetchOnWindowFocus: "always",
  });
  return fassung === 1 &&
    bilderabfrage.isSuccess &&
    bilderabfrage.isFetchedAfterMount &&
    !bilderabfrage.isFetching
    ? bilderabfrage.data
    : undefined;
}

export function HandbuchPruefstand({
  pruefung,
}: { pruefung: NonNullable<HandbuchGrafiken["fieldReview"]> }) {
  const { t } = useTranslation();
  const Icon =
    pruefung.state === "planned" ? CalendarClock : pruefung.state === "usable" ? CircleCheck : Info;
  return (
    <details className="handbuch-pruefstand">
      <summary>
        <Icon size={16} aria-hidden="true" />
        <span>{t("betriebdemo.lesen.funktionsstand")}</span>
        <strong>{t(`betriebdemo.stand.${pruefung.state}`)}</strong>
      </summary>
      <p lang="en">{pruefung.note}</p>
    </details>
  );
}

export function HandbuchBilderleiste({ koId, fassung }: { koId: string; fassung: number }) {
  const ausgabe = useHandbuchAusgabe(koId, fassung);
  const anker = useRef<HTMLElement>(null);
  const letzterSprung = useRef<string | null>(null);
  const ort = useLocation();
  const hatBilder = Boolean(ausgabe?.figures?.length);
  useEffect(() => {
    if (ort.hash !== "#screenshots") {
      letzterSprung.current = null;
      return;
    }
    const ziel = `${ort.key}:${koId}`;
    if (hatBilder && anker.current && letzterSprung.current !== ziel) {
      letzterSprung.current = ziel;
      anker.current.focus({ preventScroll: true });
      anker.current.scrollIntoView?.({ block: "start" });
    }
  }, [hatBilder, koId, ort.key, ort.hash]);
  return (
    <>
      {ausgabe?.fieldReview && <HandbuchPruefstand pruefung={ausgabe.fieldReview} />}
      {ausgabe?.figures?.length ? (
        <HandbuchBildergalerie key={koId} bilder={ausgabe.figures} anker={anker} />
      ) : null}
      {ausgabe?.illustratedArticles?.length ? (
        <HandbuchBildregister artikel={ausgabe.illustratedArticles} />
      ) : null}
    </>
  );
}

function HandbuchBildregister({ artikel }: { artikel: { id: string; title: string }[] }) {
  const { t } = useTranslation();
  const [suche, setSuche] = useState("");
  const wortlaut = suche.trim().toLowerCase();
  const treffer = artikel.filter((kapitel) => kapitel.title.toLowerCase().includes(wortlaut));
  return (
    <details className="handbuch-bildregister">
      <summary>
        {t("betriebdemo.lesen.bildregister")} ({artikel.length})
      </summary>
      <input
        type="search"
        value={suche}
        onChange={(e) => setSuche(e.target.value)}
        placeholder={t("betriebdemo.lesen.kapitelsuche")}
        aria-label={t("betriebdemo.lesen.kapitelsuche")}
        className="w-full max-w-sm rounded-btn border border-hairline bg-surface px-3 py-1.5 text-text"
      />
      {wortlaut ? (
        <output className="ml-2 text-muted">
          {t("betriebdemo.lesen.treffer", { anzahl: treffer.length })}
        </output>
      ) : null}
      <ul>
        {treffer.map((kapitel) => (
          <li key={kapitel.id}>
            <Link to={`/wissen/${encodeURIComponent(kapitel.id)}#screenshots`}>
              {kapitel.title}
            </Link>
          </li>
        ))}
      </ul>
    </details>
  );
}

function HandbuchBildergalerie({
  bilder,
  anker,
}: { bilder: Abbildung[]; anker: RefObject<HTMLElement> }) {
  const { t } = useTranslation();
  const [auswahl, setAuswahl] = useState<string | null>(null);
  const bild = bilder.find((eintrag) => eintrag.id === auswahl);
  return (
    <section
      id="screenshots"
      tabIndex={-1}
      ref={anker}
      className="handbuch-bilderleiste"
      aria-label={t("betriebdemo.lesen.screenshots")}
    >
      <div className="handbuch-bildtitel">
        <h2>{t("betriebdemo.lesen.screenshots")}</h2>
        <span>({bilder.length})</span>
      </div>
      <ul>
        {bilder.map((vorschau) => (
          <li key={vorschau.id}>
            <button
              type="button"
              aria-haspopup="dialog"
              aria-label={t("betriebdemo.lesen.bildoeffnen", {
                bild: vorschau.label ?? vorschau.alt,
              })}
              onClick={() => setAuswahl(vorschau.id)}
            >
              <img src={`data:image/png;base64,${vorschau.data}`} alt="" decoding="async" />
              <span>{vorschau.label ?? vorschau.caption}</span>
            </button>
          </li>
        ))}
      </ul>
      {bild && (
        <Modal
          open
          onClose={() => setAuswahl(null)}
          wide
          title={bild.label ?? t("betriebdemo.lesen.abbildung", { nr: bilder.indexOf(bild) + 1 })}
        >
          <figure className="handbuch-abbildung handbuch-grossbild">
            <img src={`data:image/png;base64,${bild.data}`} alt={bild.alt} />
            <figcaption>{bild.caption}</figcaption>
          </figure>
        </Modal>
      )}
    </section>
  );
}

export function HandbuchLesetext({
  html,
  koId,
  fassung,
}: { html: string; koId: string; fassung: number }) {
  const { t } = useTranslation();
  const teile = useMemo(() => abschnitte(html), [html]);
  const ausgabe = useHandbuchAusgabe(koId, fassung);
  const bilder = ausgabe?.figures ?? [];
  return (
    <div className="handbuch-lesetext">
      <HandbuchGrafik
        flows={ausgabe?.flows}
        path={ausgabe?.path}
        fieldReview={ausgabe?.fieldReview}
      />
      {teile.map((teil, index) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: headings can repeat and signed sections keep their order across figure loading.
        <Fragment key={index}>
          <SanitizedHtml html={teil.html} className="prose-kw" lesehuellen />
          {bilder.map(
            (bild, nr) =>
              bild.afterHeading === teil.titel && (
                <figure className="handbuch-abbildung" key={bild.id}>
                  <img
                    src={`data:image/png;base64,${bild.data}`}
                    alt={bild.alt}
                    loading="lazy"
                    decoding="async"
                  />
                  <figcaption>
                    <strong>{t("betriebdemo.lesen.abbildung", { nr: nr + 1 })}</strong>{" "}
                    {bild.caption}
                  </figcaption>
                </figure>
              ),
          )}
        </Fragment>
      ))}
    </div>
  );
}

export function HandbuchUebersicht({ koId }: { koId: string }) {
  const { t } = useTranslation();
  const index = useQuery({
    queryKey: ["produktwissen", "uebersicht"],
    queryFn: () => api.get<{ id?: string }>("/produktwissen/artikel?uebersicht=1"),
    retry: false,
    gcTime: 0,
    refetchOnMount: "always",
    refetchOnWindowFocus: "always",
  });
  const ziel =
    index.isSuccess && index.isFetchedAfterMount && !index.isFetching ? index.data.id : undefined;
  if (!ziel || ziel === koId) return null;
  return (
    <Link
      className="text-sm font-semibold text-brand-text hover:underline"
      to={`/wissen/${encodeURIComponent(ziel)}`}
    >
      {t("betriebdemo.lesen.uebersicht")}
    </Link>
  );
}

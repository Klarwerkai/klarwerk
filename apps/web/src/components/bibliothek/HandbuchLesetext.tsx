import { useQuery } from "@tanstack/react-query";
import { Fragment, useMemo } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { api } from "../../api/client";
import { sanitizeHtml } from "../../lib/richText";
import { SanitizedHtml } from "../SanitizedHtml";

import "./HandbuchLesetext.css";

interface Abbildung {
  id: string;
  afterHeading: string;
  alt: string;
  caption: string;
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

export function HandbuchLesetext({
  html,
  koId,
  fassung,
}: { html: string; koId: string; fassung: number }) {
  const { t } = useTranslation();
  const teile = useMemo(() => abschnitte(html), [html]);
  const bilderabfrage = useQuery({
    queryKey: ["produktwissen", "lesebilder", koId, fassung],
    queryFn: () =>
      api.get<{ figures?: Abbildung[] }>(
        `/produktwissen/artikel?lesebilder=${encodeURIComponent(koId)}&fassung=${fassung}`,
      ),
    enabled: fassung === 1,
    retry: false,
    gcTime: 0,
    refetchOnMount: "always",
    refetchOnWindowFocus: "always",
  });
  const bilder =
    fassung === 1 &&
    bilderabfrage.isSuccess &&
    bilderabfrage.isFetchedAfterMount &&
    !bilderabfrage.isFetching
      ? (bilderabfrage.data?.figures ?? [])
      : [];

  return (
    <div className="handbuch-lesetext">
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

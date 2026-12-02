import { Languages } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { endpoints } from "../api/endpoints";
import { aufRechtekontextwechsel } from "../lib/rechtekontext";

type Sprache = "de" | "en" | "nl";
type Leseseite = Awaited<ReturnType<typeof endpoints.ko.leseuebersetzung>>;

/** Scoped to the currently displayed version. Leaving the view drops the translated text. */
export function ArtikelLesesprache({ koId, fassung }: { koId: string; fassung: number }) {
  const { t, i18n } = useTranslation();
  const ui = i18n.language.split("-")[0];
  const [sprache, setSprache] = useState<Sprache>(ui === "nl" || ui === "en" ? ui : "de");
  const [offen, setOffen] = useState(false);
  const [laedt, setLaedt] = useState(false);
  const [fehler, setFehler] = useState(false);
  const [sicht, setSicht] = useState<Leseseite | null>(null);
  const generation = useRef(0);

  useEffect(() => {
    const zurueck = () => {
      generation.current++;
      setSicht(null);
      setLaedt(false);
      setFehler(false);
      setOffen(false);
    };
    const entfernen = aufRechtekontextwechsel(zurueck);
    return () => {
      generation.current++;
      entfernen();
    };
  }, []);

  async function laden(zielland: Sprache, seite: number) {
    const lauf = ++generation.current;
    setLaedt(true);
    setFehler(false);
    setSicht(null);
    try {
      const daten = await endpoints.ko.leseuebersetzung(koId, fassung, zielland, seite);
      if (lauf !== generation.current) return;
      if (
        daten.id !== koId ||
        daten.fassung !== fassung ||
        daten.sprache !== zielland ||
        daten.seite !== seite
      )
        throw new Error();
      setSicht(daten);
    } catch {
      if (lauf === generation.current) setFehler(true);
    } finally {
      if (lauf === generation.current) setLaedt(false);
    }
  }

  return (
    <section className="my-2 text-sm" aria-label={t("begleiter.lesesprache.titel")}>
      <button
        type="button"
        className="inline-flex min-h-9 items-center gap-2 text-brand-text"
        aria-expanded={offen}
        onClick={() => {
          generation.current++;
          setOffen(!offen);
          setSicht(null);
          setFehler(false);
          setLaedt(false);
        }}
      >
        <Languages size={16} aria-hidden="true" />
        {t(offen ? "begleiter.lesesprache.schliessen" : "begleiter.lesesprache.titel")}
      </button>
      {offen && (
        <div className="rounded-card border border-line p-3" data-klara-lesart="uebersetzung">
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label={t("begleiter.lesesprache.sprache")}
              value={sprache}
              onChange={(event) => {
                generation.current++;
                setSprache(event.target.value as Sprache);
                setSicht(null);
                setFehler(false);
                setLaedt(false);
              }}
              className="rounded-btn border border-line bg-surface p-2"
            >
              <option value="de">{t("klarakontext.sprache.de")}</option>
              <option value="en">{t("klarakontext.sprache.en")}</option>
              <option value="nl">{t("klarakontext.sprache.nl")}</option>
            </select>
            <button
              type="button"
              className="min-h-9 rounded-btn border border-line px-3"
              disabled={laedt}
              onClick={() => void laden(sprache, 1)}
            >
              {t("begleiter.lesesprache.start")}
            </button>
          </div>
          <p className="mt-2 text-xs text-muted">
            {t("begleiter.lesesprache.hinweis", { fassung })}
          </p>
          <div aria-live="polite">
            {laedt && <p>{t("begleiter.lesesprache.laedt")}</p>}
            {fehler && <p>{t("begleiter.lesesprache.fehler")}</p>}
            {sicht && (
              <div>
                {sicht.original && (
                  <p className="mt-2 text-xs text-muted">{t("begleiter.lesesprache.code")}</p>
                )}
                <p
                  className={`mt-3 whitespace-pre-wrap ${sicht.original ? "font-mono break-words" : ""}`}
                  lang={sicht.original ? undefined : sprache}
                  dir="auto"
                >
                  {sicht.text}
                </p>
                {sicht.seiten > 1 && (
                  <div className="mt-3 flex items-center gap-3">
                    <button
                      type="button"
                      disabled={sicht.seite <= 1}
                      aria-label={t("begleiter.lesesprache.zurueck")}
                      onClick={() => void laden(sprache, sicht.seite - 1)}
                    >
                      ←
                    </button>
                    <span>
                      {sicht.seite} / {sicht.seiten}
                    </span>
                    <button
                      type="button"
                      disabled={sicht.seite >= sicht.seiten}
                      aria-label={t("begleiter.lesesprache.weiter")}
                      onClick={() => void laden(sprache, sicht.seite + 1)}
                    >
                      →
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}

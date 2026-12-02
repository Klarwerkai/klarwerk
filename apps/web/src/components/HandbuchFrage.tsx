import { BookOpen, Search } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { api } from "../api/client";
import { GuardedLink } from "../app/NavGuardContext";
import { zitatFragment } from "../lib/belegstelle";
import { gespeicherteFassungHref } from "../lib/objektbezug";
import { aufRechtekontextwechsel } from "../lib/rechtekontext";

interface Passage {
  id: string;
  version: number;
  titel: string;
  abschnitt: string;
  zitat: string;
  autor: string | null;
}

export function HandbuchFrage() {
  const { t, i18n } = useTranslation();
  const [offen, setOffen] = useState(false);
  const [frage, setFrage] = useState("");
  const [fund, setFund] = useState<Passage | null>(null);
  const [lage, setLage] = useState<"leer" | "sucht" | "fertig" | "fehler">("leer");
  const generation = useRef(0);
  useEffect(() => {
    const abmelden = aufRechtekontextwechsel(() => {
      generation.current++;
      setFrage("");
      setFund(null);
      setLage("leer");
      setOffen(false);
    });
    return () => {
      generation.current++;
      abmelden();
    };
  }, []);
  async function suchen() {
    const lauf = ++generation.current;
    setLage("sucht");
    setFund(null);
    try {
      const { passage } = await api.post<{ passage: Passage | null }>("/ask", {
        scope: "product-handbook",
        mode: "retrieval-only",
        question: frage.trim(),
        locale: i18n.language.split("-")[0],
      });
      if (generation.current === lauf) {
        setFund(passage);
        setLage("fertig");
      }
    } catch {
      if (generation.current === lauf) setLage("fehler");
    }
  }

  return (
    <section className="my-2 text-sm" aria-label={t("betriebdemo.frage.titel")}>
      <button
        className="inline-flex min-h-9 items-center gap-2 text-brand-text"
        type="button"
        aria-expanded={offen}
        onClick={() => {
          generation.current++;
          setOffen(!offen);
          setFrage("");
          setFund(null);
          setLage("leer");
        }}
      >
        <BookOpen size={16} aria-hidden="true" />
        {t("betriebdemo.frage.titel")}
      </button>
      {offen && (
        <div className="space-y-3 rounded-card border border-line p-3">
          <form
            className="flex items-center gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              if (frage.trim() && lage !== "sucht") void suchen();
            }}
          >
            <input
              type="text"
              maxLength={2000}
              value={frage}
              autoComplete="off"
              placeholder={t("betriebdemo.frage.eingabe")}
              aria-label={t("betriebdemo.frage.eingabe")}
              className="min-w-0 flex-1 rounded-btn border border-line p-2"
              onChange={(event) => {
                generation.current++;
                setFrage(event.target.value);
                setLage("leer");
                setFund(null);
              }}
            />
            <button
              type="submit"
              className="inline-flex min-h-10 items-center gap-1 rounded-btn border border-line px-3"
              disabled={!frage.trim() || lage === "sucht"}
            >
              <Search size={16} aria-hidden="true" />
              {t("betriebdemo.frage.suchen")}
            </button>
          </form>
          <div aria-live="polite">
            {lage === "sucht" && <span>{t("betriebdemo.frage.sucht")}</span>}
            {lage === "fehler" && <span>{t("betriebdemo.frage.fehler")}</span>}
            {lage === "fertig" &&
              (fund ? (
                <>
                  <blockquote
                    className="border-l-2 border-brand-text pl-3 leading-relaxed"
                    lang="en"
                  >
                    {fund.zitat}
                  </blockquote>
                  <GuardedLink
                    className="mt-2 inline-flex items-center gap-1 text-brand-text underline"
                    to={gespeicherteFassungHref(fund.id, fund.version) + zitatFragment(fund.zitat)}
                  >
                    {fund.titel}
                    {fund.abschnitt && ` · ${fund.abschnitt}`}
                  </GuardedLink>
                  <p className="mt-1 text-muted">
                    {t("betriebdemo.frage.beleg", {
                      fassung: fund.version,
                      autor: fund.autor ?? t("betriebdemo.frage.unbekannt"),
                    })}
                  </p>
                </>
              ) : (
                <span>{t("betriebdemo.frage.leer")}</span>
              ))}
          </div>
        </div>
      )}
    </section>
  );
}

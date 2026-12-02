import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { api } from "../api/client";
import { HandbuchFrage } from "../components/HandbuchFrage";
import { Detailkarte } from "../components/einstellungen/Detailkarte";

interface Verwaltung {
  owner: string;
  konten: { id: string; name: string; email: string }[];
  stand: { sha: string; revision: number; anzahl: number; leser: string[] } | null;
}
const ziel = "/admin/produktwissen";
export function AdminProduktwissen({ onZurueck }: { onZurueck: () => void }): JSX.Element {
  const { t } = useTranslation();
  const [data, setData] = useState<Verwaltung>();
  const [wahl, setWahl] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [fehler, setFehler] = useState(false);
  const [nachricht, setNachricht] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const aktualisiere = useCallback(async () => {
    const neu = await api.get<Verwaltung>(ziel);
    setData(neu);
    setWahl(neu.stand?.leser.filter((id) => neu.konten.some((k) => k.id === id)) ?? []);
  }, []);
  useEffect(() => {
    aktualisiere().catch(() => setFehler(true));
  }, [aktualisiere]);
  async function arbeit(fn: () => Promise<void>) {
    setBusy(true);
    setFehler(false);
    setNachricht("");
    try {
      await fn();
      await aktualisiere();
    } catch {
      setFehler(true);
    } finally {
      setBusy(false);
    }
  }
  async function lade(s: NonNullable<Verwaltung["stand"]>) {
    let offset = 0;
    let added = 0;
    let changed = 0;
    while (offset < s.anzahl) {
      const ergebnis = await api.post<{ nextOffset: number; added: number; changed: number }>(
        `${ziel}/laden`,
        {
          offset,
          sha: s.sha,
        },
      );
      if (
        !Number.isInteger(ergebnis.nextOffset) ||
        ergebnis.nextOffset <= offset ||
        ergebnis.nextOffset > s.anzahl
      )
        throw new Error("INVALID_OFFSET");
      added += ergebnis.added;
      changed += ergebnis.changed;
      offset = ergebnis.nextOffset;
      setNachricht(t("betriebdemo.produkt.fortschritt", { aktuell: offset, gesamt: s.anzahl }));
    }
    setNachricht(
      [
        t("betriebdemo.produkt.fertig", { neu: added, gesamt: s.anzahl }),
        changed ? t("betriebdemo.produkt.abweichend", { count: changed }) : "",
      ]
        .filter(Boolean)
        .join(" "),
    );
  }
  const stand = data?.stand;
  return (
    <Detailkarte
      titel={t("betriebdemo.produkt.titel")}
      onZurueck={onZurueck}
      testId="detail-produktwissen"
    >
      {fehler && <p role="alert">{t("betriebdemo.produkt.fehler")}</p>}
      {data && (
        <>
          <p>{t("betriebdemo.produkt.hinweis")}</p>
          <input
            ref={input}
            hidden
            type="file"
            accept=".json,application/json"
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (!file) return;
              void arbeit(async () => {
                await api.put(`${ziel}/paket`, { datei: await file.text() });
                setNachricht(t("betriebdemo.produkt.importiert"));
              });
            }}
          />
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="btn btn-secondary"
              disabled={busy}
              onClick={() => input.current?.click()}
            >
              {t("betriebdemo.produkt.datei")}
            </button>
            {stand && (
              <button
                type="button"
                className="btn btn-primary"
                disabled={busy}
                onClick={() => void arbeit(() => lade(stand))}
              >
                {t("betriebdemo.produkt.laden", { gesamt: stand.anzahl })}
              </button>
            )}
          </div>
          {nachricht && <output>{nachricht}</output>}
          {stand && <HandbuchFrage />}
          {stand && (
            <fieldset className="mt-5 space-y-3" disabled={busy}>
              <legend>{t("betriebdemo.produkt.leser")}</legend>
              {data.konten.map((k) => (
                <label key={k.id} className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={k.id === data.owner || wahl.includes(k.id)}
                    disabled={k.id === data.owner}
                    onChange={(event) =>
                      setWahl((alt) =>
                        event.target.checked ? [...alt, k.id] : alt.filter((id) => id !== k.id),
                      )
                    }
                  />
                  <span>
                    {k.name} · {k.email}
                  </span>
                </label>
              ))}
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() =>
                  void arbeit(async () => {
                    await api.put(`${ziel}/leser`, { revision: stand.revision, konten: wahl });
                    setNachricht(t("betriebdemo.produkt.gespeichert"));
                  })
                }
              >
                {t("betriebdemo.produkt.speichern")}
              </button>
            </fieldset>
          )}
        </>
      )}
    </Detailkarte>
  );
}

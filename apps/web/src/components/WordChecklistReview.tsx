import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ListChecks } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { api } from "../api/client";

interface Checklist {
  id: string;
  titles: string[];
  privateUse: boolean;
  confirmed: boolean;
  suggested: string | null;
  revision: number;
  fromVersion: number;
  oldQuote: string;
  candidates: string[];
  selected: string | null;
  mode: "add" | "replace";
}
interface Review {
  sourceVersion: number;
  checklists: Checklist[];
}

function Selection({ row, koId, version }: { row: Checklist; koId: string; version: number }) {
  const { t } = useTranslation();
  const client = useQueryClient();
  const [quote, setQuote] = useState((row.confirmed ? row.selected : row.suggested) ?? "");
  const [mode, setMode] = useState(row.mode);
  const mutation = useMutation({
    mutationKey: ["word-checklist-selection", koId],
    mutationFn: (selection: { quote: string | null; mode: "add" | "replace" }) =>
      api.post(`/kos/${encodeURIComponent(koId)}/word-checklisten`, {
        impactId: row.id,
        sourceVersion: version,
        revision: row.revision,
        quote: selection.quote,
        mode: selection.mode,
      }),
    onSuccess: () => client.invalidateQueries({ queryKey: ["word-checklisten", koId, version] }),
  });
  return (
    <li className="space-y-2">
      <div className="flex items-start gap-2">
        <ListChecks aria-hidden="true" size={17} className="mt-0.5 shrink-0" />
        <span className="font-semibold">
          {[...row.titles, ...(row.privateUse ? [t("wordcheck.private")] : [])].join(" · ")}
        </span>
      </div>
      {row.selected ? (
        <p className="ml-6">
          <span className="font-medium">{t("wordcheck.confirmed")} </span>
          {row.selected}
        </p>
      ) : null}
      {!row.confirmed && row.suggested ? (
        <div className="ml-6 space-y-1">
          <p>{row.suggested}</p>
          <button
            type="button"
            className="font-semibold text-accent underline-offset-2 hover:underline"
            disabled={mutation.isPending}
            onClick={() => mutation.mutate({ quote: row.suggested, mode: "add" })}
          >
            {t("wordcheck.confirm")}
          </button>
        </div>
      ) : null}
      <details className="ml-6">
        <summary className="cursor-pointer text-muted">{t("wordcheck.step")}</summary>
        <div className="mt-2 grid gap-2">
          <blockquote className="border-l-2 border-hairline pl-2 text-muted">
            <span className="block text-xs">
              {t("wordcheck.was", { version: row.fromVersion })}
            </span>
            {row.oldQuote}
          </blockquote>
          <label className="grid gap-1">
            {t("wordcheck.quote")}
            <select
              className="min-w-0 max-w-full rounded border border-hairline bg-surface p-2"
              value={quote}
              onChange={(e) => setQuote(e.target.value)}
            >
              <option value="">{t("wordcheck.none")}</option>
              {row.candidates.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </label>
          {quote ? (
            <label className="grid gap-1">
              {t("wordcheck.action")}
              <select
                className="min-w-0 rounded border border-hairline bg-surface p-2"
                value={mode}
                onChange={(e) => setMode(e.target.value === "replace" ? "replace" : "add")}
              >
                <option value="add">{t("wordcheck.add")}</option>
                <option value="replace">{t("wordcheck.replace")}</option>
              </select>
            </label>
          ) : null}
          <button
            type="button"
            className="justify-self-start rounded border border-hairline px-3 py-1.5"
            disabled={
              mutation.isPending ||
              (row.confirmed && quote === (row.selected ?? "") && mode === row.mode)
            }
            onClick={() => mutation.mutate({ quote: quote || null, mode })}
          >
            {t("wordcheck.save")}
          </button>
        </div>
      </details>
      {mutation.isError ? <p role="alert">{t("wordcheck.failed")}</p> : null}
    </li>
  );
}

export function WordChecklistReview({ koId, version }: { koId: string; version: number }) {
  const { t } = useTranslation();
  const query = useQuery({
    queryKey: ["word-checklisten", koId, version],
    queryFn: () => api.get<Review>(`/kos/${encodeURIComponent(koId)}/word-checklisten`),
    retry: false,
  });
  if (query.isError)
    return (
      <div className="text-sm text-muted" aria-live="polite">
        {t("wordcheck.unavailable")}{" "}
        <button
          type="button"
          className="underline"
          onClick={() => {
            void query.refetch();
          }}
        >
          {t("wordcheck.retry")}
        </button>
      </div>
    );
  if (query.data?.sourceVersion !== version) return null;
  const rows = query.data.checklists;
  if (!rows.length) return null;
  return (
    <section
      aria-label={t("wordcheck.heading")}
      className="rounded-[10px] border border-hairline px-4 py-3 text-sm text-text"
    >
      <h3 className="mb-2 font-semibold">
        {t(rows.some((r) => r.selected) ? "wordcheck.affected" : "wordcheck.heading")}
      </h3>
      <ul className="space-y-3">
        {rows.map((row) => (
          <Selection key={`${row.id}:${row.revision}`} row={row} koId={koId} version={version} />
        ))}
      </ul>
    </section>
  );
}

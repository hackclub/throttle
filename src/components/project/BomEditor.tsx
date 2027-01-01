"use client";

import { useState, useTransition, type FormEvent } from "react";
import { saveBom } from "@/app/(workspace)/projects/actions";
import { BomList } from "@/components/project/BomList";
import { CopyForGitHub } from "@/components/project/CopyForGitHub";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Field";
import type { BomRow } from "@/lib/bom";
import {
  EMPTY_DRAFT,
  MAX_BOM_ROWS,
  MAX_LINK_CHARS,
  MAX_PART_CHARS,
  bomCsv,
  bomTable,
  isEmptyDraft,
  readDraft,
  toDraft,
  totalCents,
  type BomDraft,
} from "@/lib/bom-list";
import { formatUSD } from "@/lib/tiers";

type Row = BomDraft & { key: number };

const withKeys = (drafts: BomDraft[], from = 0): Row[] => drafts.map((d, i) => ({ ...d, key: from + i }));

const FIELDS = [
  { name: "part", label: "Part", className: "col-span-2 sm:col-span-1", maxLength: MAX_PART_CHARS },
  { name: "qty", label: "Quantity", inputMode: "numeric", maxLength: 6 },
  { name: "price", label: "Price each (USD)", inputMode: "decimal", maxLength: 12 },
  { name: "link", label: "Link (optional)", className: "col-span-2 sm:col-span-4", inputMode: "url", maxLength: MAX_LINK_CHARS },
] as const;

type Props = {
  projectId: string;
  saved: BomRow[];
  repoUrl: string | null;
  /** False once the project is closed. */
  canEdit: boolean;
};

/** The copy buttons. They always copy what's saved. */
function CopyBom({ rows, repoUrl, unsaved }: { rows: BomRow[]; repoUrl: string | null; unsaved: boolean }) {
  const csv = bomCsv(rows);
  const table = bomTable(rows);
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-start gap-x-6 gap-y-3">
        <CopyForGitHub
          key={csv}
          text={csv}
          file="bom.csv"
          label="Copy bom.csv"
          repoUrl={repoUrl}
          note="Paste over what's in the file, then commit. Copy again after you change your parts."
          disabled={unsaved || rows.length === 0}
        />
        <CopyForGitHub
          key={table}
          text={table}
          file="README.md"
          label="Copy README table"
          repoUrl={repoUrl}
          note="Paste it into your README, over the old table if there is one, then commit. Copy again after you change your parts."
          disabled={unsaved || rows.length === 0}
        />
      </div>
      <p aria-live="polite" className="text-sm text-hc-muted empty:hidden">
        {unsaved ? "Save your changes before you copy." : ""}
      </p>
    </div>
  );
}

/** The BOM tab: the maker's parts list, saved as a whole. */
export function BomEditor({ projectId, saved, repoUrl, canEdit }: Props) {
  const [rows, setRows] = useState<Row[]>(() =>
    withKeys(saved.length ? saved.map(toDraft) : [EMPTY_DRAFT]),
  );
  const [nextKey, setNextKey] = useState(rows.length);
  /** By row key. */
  const [rowErrors, setRowErrors] = useState<Record<number, string>>({});
  const [message, setMessage] = useState<{ text: string; bad: boolean } | null>(null);
  const [pending, startTransition] = useTransition();

  const filled = rows.filter((r) => !isEmptyDraft(r));
  const asText = (drafts: BomDraft[]) => JSON.stringify(drafts.map((d) => [d.part, d.qty, d.price, d.link]));
  const dirty = asText(filled) !== asText(saved.map(toDraft));
  const total = totalCents(
    filled.flatMap((d) => {
      // A row still being typed counts once it has a quantity and a price.
      const read = readDraft({ ...d, part: d.part || "part", link: "" });
      return "row" in read ? [read.row] : [];
    }),
  );

  function change(next: Row[]) {
    setRows(next);
    setMessage(null);
  }

  function addRow() {
    change([...rows, { ...EMPTY_DRAFT, key: nextKey }]);
    setNextKey(nextKey + 1);
  }

  function showErrors(errors: { index: number; message: string }[]) {
    setRowErrors(Object.fromEntries(errors.map((e) => [filled[e.index].key, e.message])));
    setMessage({ text: "Fix the rows marked below, then save.", bad: true });
  }

  function save(event: FormEvent) {
    event.preventDefault();
    const errors = filled.flatMap((d, index) => {
      const read = readDraft(d);
      return "error" in read ? [{ index, message: read.error }] : [];
    });
    if (errors.length) return showErrors(errors);
    setRowErrors({});
    setMessage(null);

    startTransition(async () => {
      try {
        const result = await saveBom(
          projectId,
          filled.map(({ part, qty, price, link }) => ({ part, qty, price, link })),
        );
        if (result.rowErrors) return showErrors(result.rowErrors);
        if (!result.rows) return setMessage({ text: result.error ?? "Couldn't save.", bad: true });
        const drafts = result.rows.length ? result.rows.map(toDraft) : [EMPTY_DRAFT];
        setRows(withKeys(drafts, nextKey));
        setNextKey(nextKey + drafts.length);
        setMessage({ text: "Saved.", bad: false });
      } catch {
        setMessage({ text: "Couldn't save. Copy anything you need, then reload the page.", bad: true });
      }
    });
  }

  if (!canEdit) {
    return saved.length ? (
      <div className="space-y-4">
        <BomList rows={saved} />
        <p className="text-right font-mono text-sm tabular-nums">Total {formatUSD(totalCents(saved))}</p>
        <CopyBom rows={saved} repoUrl={repoUrl} unsaved={false} />
      </div>
    ) : (
      <div className="rounded-lg border border-line bg-white px-5 py-10 text-center text-sm text-hc-dark/80">
        No parts listed.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <form onSubmit={save} noValidate className="rounded-lg border border-line bg-white">
        <fieldset disabled={pending} className="min-w-0">
          <ol className="divide-y divide-line">
            {rows.map((row, i) => {
              const error = rowErrors[row.key];
              const errorId = `bom-${row.key}-error`;
              return (
                <li key={row.key} className="px-5 py-4">
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-[minmax(0,1fr)_6rem_8rem_auto]">
                    {FIELDS.map((field) => (
                      <div key={field.name} className={"className" in field ? field.className : undefined}>
                        <label htmlFor={`bom-${row.key}-${field.name}`} className="mb-1 block text-xs text-hc-muted">
                          {field.label}
                        </label>
                        <Input
                          id={`bom-${row.key}-${field.name}`}
                          value={row[field.name]}
                          maxLength={field.maxLength}
                          inputMode={"inputMode" in field ? field.inputMode : undefined}
                          invalid={!!error}
                          aria-describedby={error ? errorId : undefined}
                          onChange={(e) =>
                            change(rows.map((r) => (r.key === row.key ? { ...r, [field.name]: e.target.value } : r)))
                          }
                        />
                      </div>
                    ))}
                    <Button
                      variant="ghost"
                      size="sm"
                      className="col-span-2 justify-self-start text-hc-muted sm:col-span-1 sm:col-start-4 sm:row-start-1 sm:self-end sm:mb-0.5"
                      aria-label={`Remove part ${i + 1}`}
                      onClick={() => change(rows.filter((r) => r.key !== row.key))}
                    >
                      Remove
                    </Button>
                  </div>
                  {error && (
                    <p id={errorId} className="mt-2 text-sm text-cherry">
                      {error}
                    </p>
                  )}
                </li>
              );
            })}
          </ol>

          <div className="flex flex-wrap items-center gap-3 border-t border-line px-5 py-4">
            <Button variant="secondary" size="sm" onClick={addRow} disabled={rows.length >= MAX_BOM_ROWS}>
              Add part
            </Button>
            <p className="ml-auto font-mono text-sm tabular-nums">Total {formatUSD(total)}</p>
            <Button type="submit" size="sm">
              {pending ? "Saving…" : "Save"}
            </Button>
            <p aria-live="polite" className={`w-full text-sm empty:hidden ${message?.bad ? "text-cherry" : "text-hc-muted"}`}>
              {message?.text}
            </p>
          </div>
        </fieldset>
      </form>
      {(saved.length > 0 || dirty) && <CopyBom rows={saved} repoUrl={repoUrl} unsaved={dirty} />}
    </div>
  );
}

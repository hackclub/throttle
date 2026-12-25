import { PERSONAL_COLUMNS, previewRow } from "@/lib/airtable";

const cell = "space-y-1 px-4 py-3";
const name = "text-xs font-medium text-hc-muted";

/** The Airtable row an approved review would become. Admins only. */
export async function AirtablePreview({ submissionId, reviewId }: { submissionId: string; reviewId: string }) {
  const row = await previewRow(submissionId, reviewId);
  if ("problem" in row) return <p className="px-4 py-3 text-sm text-cherry">{row.problem}</p>;

  return (
    <dl className="divide-y divide-line">
      {row.fields.map((f) => (
        <div key={f.name} className={cell}>
          <dt className={name}>{f.name}</dt>
          <dd className="text-sm break-words whitespace-pre-line text-hc-dark">{f.value}</dd>
        </div>
      ))}
      <div className={cell}>
        <dt className={name}>Screenshot</dt>
        <dd className="space-y-2 text-sm break-words text-hc-dark">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={row.screenshot} alt="" className="max-h-48 rounded-lg border border-line" />
          <span className="block">{row.screenshot}</span>
        </dd>
      </div>
      <div className={cell}>
        <dt className={name}>{PERSONAL_COLUMNS.join(", ")}</dt>
        <dd className="text-sm text-hc-dark">
          Filled in from the maker&apos;s Hack Club account when you send it. They&apos;re private, so they aren&apos;t
          shown here.
        </dd>
      </div>
    </dl>
  );
}

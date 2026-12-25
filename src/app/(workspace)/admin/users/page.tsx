import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import {
  BannedPill,
  EmptyPanel,
  FilterTabs,
  PageTitle,
  Pager,
  RolePill,
  SearchForm,
  TableSkeleton,
  adminUserHref,
  hrefWith,
  panel,
  td,
  th,
  theadRow,
} from "@/components/admin/AdminUI";
import { RoleSelect } from "@/components/admin/RoleSelect";
import { IdvPill, NewMemberPill } from "@/components/ui/Pill";
import { Fuel } from "@/components/ui/Fuel";
import { cx } from "@/components/ui/cx";
import {
  USER_FILTERS,
  listUsers,
  parsePage,
  parseQuery,
  parseUserFilter,
  type AdminUserRow,
} from "@/lib/admin";
import { requireAdmin } from "@/lib/auth/session";
import { formatDate } from "@/lib/format";

export const metadata: Metadata = { title: "Users · Admin · Throttle" };

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

const BASE = "/admin/users";

export default function AdminUsersPage({ searchParams }: Props) {
  return (
    <div className="space-y-6">
      <PageTitle title="Users" />
      <Suspense fallback={<TableSkeleton />}>
        <Users searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Users({ searchParams }: Props) {
  const viewer = await requireAdmin();
  const params = await searchParams;
  const q = parseQuery(params.q);
  const page = parsePage(params.page);
  const filter = parseUserFilter(params.filter);
  const result = await listUsers({ filter, q, page });
  const kept = filter === "all" ? undefined : filter;

  return (
    <div className="space-y-5">
      <SearchForm action={BASE} q={q} placeholder="Name, email or Slack ID" keep={kept ? { filter: kept } : {}} />

      <FilterTabs
        label="Users"
        items={USER_FILTERS.map((f) => ({
          href: hrefWith(BASE, { filter: f.key === "all" ? undefined : f.key, q }),
          label: f.label,
          current: f.key === filter,
        }))}
      />

      {result.rows.length === 0 ? (
        <EmptyPanel>No users match</EmptyPanel>
      ) : (
        <UsersTable
          rows={result.rows}
          viewerId={viewer.id}
          canEditRoles={viewer.role === "admin"}
        />
      )}

      <Pager
        page={result.page}
        pageCount={result.pageCount}
        total={result.total}
        noun={result.total === 1 ? "user" : "users"}
        hrefFor={(p) => hrefWith(BASE, { filter: kept, q, page: p > 1 ? p : undefined })}
      />
    </div>
  );
}

function UsersTable({
  rows,
  viewerId,
  canEditRoles,
}: {
  rows: AdminUserRow[];
  viewerId: string;
  canEditRoles: boolean;
}) {
  return (
    <div className={cx(panel, "overflow-x-auto")}>
      <table className="w-full min-w-[54rem] text-sm">
        <thead>
          <tr className={theadRow}>
            <th scope="col" className={th}>
              Name
            </th>
            <th scope="col" className={th}>
              Email
            </th>
            <th scope="col" className={th}>
              Slack ID
            </th>
            <th scope="col" className={th}>
              Role
            </th>
            <th scope="col" className={cx(th, "text-right")}>
              Aircraft
            </th>
            <th scope="col" className={cx(th, "text-right")}>
              Fuel
            </th>
            <th scope="col" className={th}>
              Joined
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {rows.map((u) => (
            <tr key={u.id}>
              <td className={cx(td, "max-w-48")}>
                <span className="block truncate font-medium">
                  <Link href={adminUserHref(u.number)} className="hover:underline">
                    {u.displayName}
                  </Link>
                  {u.id === viewerId && <span className="font-normal text-hc-muted"> (you)</span>}
                </span>
                {u.banned && <BannedPill />} <IdvPill status={u.idvStatus} /> <NewMemberPill isNew={u.newToHackClub} />
                <span className="block truncate text-xs text-hc-muted">Legal name: {u.legalName}</span>
              </td>
              <td className={cx(td, "max-w-60 truncate font-mono text-xs")}>{u.email}</td>
              <td className={cx(td, "whitespace-nowrap font-mono text-xs text-hc-dark/80")}>
                {u.slackId ?? <span className="text-hc-muted">-</span>}
              </td>
              <td className={td}>
                {canEditRoles ? (
                  <RoleSelect
                    key={`${u.id}-${u.role}`}
                    userId={u.id}
                    role={u.role}
                    self={u.id === viewerId}
                  />
                ) : (
                  <RolePill role={u.role} />
                )}
              </td>
              <td className={cx(td, "text-right font-mono tabular-nums")}>{u.aircraft}</td>
              <td className={cx(td, "text-right")}>
                <Fuel amount={u.fuel} />
              </td>
              <td className={cx(td, "whitespace-nowrap font-mono text-xs text-hc-muted")}>
                <time dateTime={u.createdAt.toISOString()}>{formatDate(u.createdAt)}</time>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

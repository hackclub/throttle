import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ActivityTable } from "@/components/admin/ActivityTable";
import {
  BackLink,
  BannedPill,
  DetailList,
  EmptyPanel,
  Section,
  TableSkeleton,
  adminProjectHref,
  panel,
} from "@/components/admin/AdminUI";
import { RoleSelect } from "@/components/admin/RoleSelect";
import { StaffNotes } from "@/components/admin/StaffNotes";
import { BanForm, FuelForm, UnbanForm } from "@/components/admin/UserForms";
import { fulfilmentHref } from "@/components/fulfilment/view";
import { OrderStatus } from "@/components/shop/OrderStatus";
import { Avatar } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { Fuel } from "@/components/ui/Fuel";
import { Icon } from "@/components/ui/Icon";
import { IdvPill, NewMemberPill, StatusPill, TierPill } from "@/components/ui/Pill";
import { Stat } from "@/components/ui/Stat";
import { cx } from "@/components/ui/cx";
import { getAdminUser, type AdminUser } from "@/lib/admin-user";
import { listActivity } from "@/lib/admin";
import { requireAdmin } from "@/lib/auth/session";
import { formatDate, formatDateTime } from "@/lib/format";
import { listOrdersForUser, type OwnOrder } from "@/lib/orders";
import { profileHref } from "@/lib/profiles";
import { approvedGrantCentsForUser, listProjectsForUser, type ProjectSummary } from "@/lib/projects";
import { listNotes } from "@/lib/staff-notes";
import { formatHours, formatUSD } from "@/lib/tiers";

export const metadata: Metadata = { title: "User · Admin · Throttle" };

type Props = { params: Promise<{ number: string }> };

export default function AdminUserPage({ params }: Props) {
  return (
    <div className="space-y-6">
      <BackLink href="/admin/users">Users</BackLink>
      <Suspense fallback={<TableSkeleton />}>
        <UserDetail params={params} />
      </Suspense>
    </div>
  );
}

async function UserDetail({ params }: Props) {
  const viewer = await requireAdmin();
  const detail = await getAdminUser((await params).number);
  if (!detail) notFound();
  const { user, displayName, ban } = detail;
  const self = user.id === viewer.id;

  const [projects, orders, notes, activity, grantCents] = await Promise.all([
    listProjectsForUser(user.id),
    listOrdersForUser(user.id),
    listNotes({ userId: user.id }),
    listActivity({ page: 1, pageSize: 20, userId: user.id }),
    approvedGrantCentsForUser(user.id),
  ]);
  const minutes = projects.reduce((sum, p) => sum + p.designMinutes + p.buildMinutes, 0);

  return (
    <div className="space-y-8">
      <header className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <Avatar name={displayName} url={user.avatarUrl} className="size-14 text-xl" />
        <div className="min-w-0 flex-1 basis-56">
          <h1 className="text-2xl font-bold break-words">
            {displayName}
            {self && <span className="font-normal text-hc-muted"> (you)</span>}
          </h1>
          <div className="mt-1 flex flex-wrap gap-1.5">
            {ban && <BannedPill />}
            <IdvPill status={user.idvStatus} />
            <NewMemberPill isNew={user.newToHackClub} />
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button href={profileHref(user.number)} variant="secondary" size="sm">
            Profile
          </Button>
          {user.slackId && (
            <Button
              href={`https://hackclub.slack.com/team/${encodeURIComponent(user.slackId)}`}
              target="_blank"
              rel="noopener noreferrer"
              variant="secondary"
              size="sm"
            >
              Slack
              <Icon name="external" size={14} />
            </Button>
          )}
        </div>
      </header>

      {ban && (
        <div className="flex flex-wrap items-center gap-3 rounded-lg border border-hc-red bg-hc-red/10 px-5 py-3 text-sm">
          <p className="min-w-0 flex-1 basis-64 break-words">
            Banned by {ban.byName} on {formatDate(ban.createdAt)}: {ban.reason}
          </p>
          <UnbanForm userId={user.id} />
        </div>
      )}

      <div className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-line bg-line sm:grid-cols-4">
        <Stat label="Aircraft" value={projects.length} className="bg-white px-5 py-4" />
        <Stat label="Logged" value={formatHours(minutes, "minutes")} className="bg-white px-5 py-4" />
        <Stat label="Grants approved" value={formatUSD(grantCents)} className="bg-white px-5 py-4" />
        <Stat label="Fuel" value={<Fuel amount={user.fuel} />} className="bg-white px-5 py-4" />
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-2">
        <Section title="Details">
          <div className={cx(panel, "px-5 py-4")}>
            <DetailList
              items={[
                ["Legal name", user.name],
                ["Email", <span key="email" className="font-mono text-xs break-all">{user.email}</span>],
                ["Slack ID", user.slackId && <span className="font-mono text-xs">{user.slackId}</span>],
                ["Joined", formatDate(user.createdAt)],
                ["Last seen", detail.lastSeenAt && formatDateTime(detail.lastSeenAt)],
                ["Lapse", detail.hasLapse ? "Connected" : "Not connected"],
                ["Hackatime", detail.hasHackatime ? "Connected" : "Not connected"],
                [
                  "Role",
                  <RoleSelect key={user.role} userId={user.id} role={user.role} self={self} />,
                ],
              ]}
            />
          </div>
        </Section>

        <Section title="Notes">
          <div className={panel}>
            <StaffNotes target={{ userId: user.id }} notes={notes} />
          </div>
        </Section>
      </div>

      <Section title="Fuel">
        <FuelPanel detail={detail} />
      </Section>

      <Section title="Aircraft">
        {projects.length === 0 ? <EmptyPanel>No aircraft yet</EmptyPanel> : <Aircraft projects={projects} />}
      </Section>

      {orders.length > 0 && (
        <Section title="Shop orders">
          <Orders orders={orders} />
        </Section>
      )}

      <Section title="Recent activity">
        {activity.rows.length === 0 ? (
          <EmptyPanel>Nothing logged yet</EmptyPanel>
        ) : (
          <ActivityTable rows={activity.rows} />
        )}
      </Section>

      {!self && !ban && (
        <Section title="Ban">
          <div className={cx(panel, "space-y-3 px-5 py-4 text-sm")}>
            <p className="text-hc-dark/80">
              {user.role === "maker"
                ? "This signs them out and stops them signing in. Their aircraft stay, but can't be approved."
                : "You can't ban a reviewer or admin. Change their role to maker first."}
            </p>
            {user.role === "maker" && <BanForm userId={user.id} name={displayName} />}
          </div>
        </Section>
      )}
    </div>
  );
}

function FuelPanel({ detail }: { detail: AdminUser }) {
  const { user, fuel, adjustments } = detail;
  const sign = (n: number) => (n > 0 ? `+${n.toLocaleString("en-US")}` : n.toLocaleString("en-US"));
  return (
    <div className={cx(panel, "divide-y divide-line text-sm")}>
      <div className="grid grid-cols-3">
        <Stat label="From reviews" value={fuel.earned.toLocaleString("en-US")} className="px-5 py-4" />
        <Stat label="Spent" value={fuel.spent.toLocaleString("en-US")} className="border-l border-line px-5 py-4" />
        <Stat label="By hand" value={sign(fuel.adjusted)} className="border-l border-line px-5 py-4" />
      </div>
      <div className="px-5 py-4">
        <FuelForm userId={user.id} requestKey={crypto.randomUUID()} />
      </div>
      {adjustments.length > 0 && (
        <ul className="divide-y divide-line">
          {adjustments.map((a) => (
            <li key={a.id} className="flex flex-wrap items-baseline gap-x-4 gap-y-1 px-5 py-2.5">
              <span className="w-20 font-mono font-bold tabular-nums">{sign(a.amount)}</span>
              <span className="min-w-0 flex-1 basis-48 break-words">{a.reason}</span>
              <span className="text-xs text-hc-muted">
                {a.adminName} · <time dateTime={a.createdAt.toISOString()}>{formatDate(a.createdAt)}</time>
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

const row = "flex flex-wrap items-center gap-x-4 gap-y-1.5 px-5 py-3";

function Aircraft({ projects }: { projects: ProjectSummary[] }) {
  return (
    <ul className={cx(panel, "divide-y divide-line text-sm")}>
      {projects.map((p) => (
        <li key={p.id} className={row}>
          <Link href={adminProjectHref(p.id)} className="min-w-0 flex-1 basis-40 truncate font-medium hover:underline">
            {p.title}
          </Link>
          <span className="font-mono text-xs tabular-nums text-hc-muted">
            {formatHours(p.designMinutes + p.buildMinutes, "minutes")}
          </span>
          <TierPill tier={p.tier} />
          <StatusPill status={p.status} />
        </li>
      ))}
    </ul>
  );
}

const ORDER_LABEL = { pending: "To order", ordered: "On the way", fulfilled: "Done", cancelled: "Cancelled" };

function Orders({ orders }: { orders: OwnOrder[] }) {
  return (
    <ul className={cx(panel, "divide-y divide-line text-sm")}>
      {orders.map((o) => (
        <li key={o.id} className={row}>
          <Link
            href={fulfilmentHref({ filter: o.status, order: o.id })}
            className="min-w-0 flex-1 basis-40 truncate font-medium hover:underline"
          >
            #{o.id} {o.itemName}
          </Link>
          <Fuel amount={o.fuel} />
          <time dateTime={o.createdAt.toISOString()} className="font-mono text-xs text-hc-muted">
            {formatDate(o.createdAt)}
          </time>
          <OrderStatus status={o.status} label={ORDER_LABEL[o.status]} />
        </li>
      ))}
    </ul>
  );
}

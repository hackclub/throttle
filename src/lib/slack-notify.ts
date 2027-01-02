import "server-only";
import { eq } from "drizzle-orm";
import { logAudit } from "@/lib/audit";
import { appUrl } from "@/lib/auth/hackclub";
import { getDb } from "@/lib/db";
import { displayNameSql } from "@/lib/db/names";
import { projects, reviews, shopOrders, submissions, users, type Submission } from "@/lib/db/schema";
import { bonusesForReview } from "@/lib/maker-streak";
import { MAX_BONUS_PERCENT } from "@/lib/streaks";
import { reviewHref } from "@/lib/reviews";
import { slackIdForEmail } from "@/lib/slack";
import { escapeSlack, quoteSlack, section, slackCall } from "@/lib/slack-api";
import { formatHoursExact, formatUSD, fuelFor } from "@/lib/tiers";

// DMs to makers about their own project, and to staff (SLACK_STAFF_IDS) about
// every project: when it joins the queue, is reviewed, or has its grant sent.
// Shop orders work the same way, and never include the address.
// Nothing is posted in a channel, and the internal justification goes nowhere.
// Call these inside after().

const REVIEW_NAME: Record<Submission["kind"], string> = {
  design: "Design Review",
  flight: "Build Review",
};

type Recipient = { slackId: string | null; email: string };
type About =
  | { targetType: "submission" | "review"; targetId: string; projectId: string; title: string }
  | { targetType: "order"; targetId: string; title: string };

function postDm(slackId: string, paragraphs: string[]) {
  return slackCall("chat.postMessage", {
    channel: slackId,
    text: paragraphs[0],
    blocks: paragraphs.map(section),
    unfurl_links: false,
  });
}

/**
 * DMs a maker. If it can't be delivered, staff get a DM and it goes in the admin
 * activity log, so someone can tell the maker another way.
 */
async function dmMaker(to: Recipient, paragraphs: string[], about: About): Promise<void> {
  if (!process.env.SLACK_BOT_TOKEN) return;
  const slackId = to.slackId || (await slackIdForEmail(to.email));
  const sent = slackId
    ? await postDm(slackId, paragraphs)
    : { ok: false as const, error: "no_slack_account" };
  if (!sent.ok) {
    const isOrder = about.targetType === "order";
    await logAudit(null, "slack.dm_failed", about.targetType, about.targetId, {
      ...(isOrder ? {} : { projectId: about.projectId }),
      reason: sent.error,
    });
    const who = isOrder ? "person who ordered" : "maker of";
    const link = isOrder ? ordersLink("See the orders") : projectLink(about.projectId, "See the project");
    await dmStaff([
      `:warning: Couldn't DM the ${who} *${escapeSlack(about.title)}* about their latest update (${escapeSlack(sent.error)}). ${link}`,
    ]);
  }
}

/** DMs everyone in SLACK_STAFF_IDS. */
async function dmStaff(paragraphs: string[]): Promise<void> {
  if (!process.env.SLACK_BOT_TOKEN) return;
  const ids = (process.env.SLACK_STAFF_IDS ?? "").split(",").map((id) => id.trim()).filter(Boolean);
  await Promise.all([...new Set(ids)].map((id) => postDm(id, paragraphs)));
}

function projectLink(projectId: string, label: string): string {
  return `<${appUrl()}/projects/${projectId}|${label}>`;
}

function reviewLink(projectId: string, label: string): string {
  return `<${appUrl()}${reviewHref(projectId)}|${label}>`;
}

function ordersLink(label: string): string {
  return `<${appUrl()}/admin/fulfilment|${label}>`;
}

/** Runs each part on its own, so one failed DM doesn't stop the other. */
async function runAll(what: string, ...work: Promise<unknown>[]): Promise<void> {
  for (const result of await Promise.allSettled(work)) {
    if (result.status === "rejected") console.error(`[slack] ${what} failed`, result.reason);
  }
}

export async function notifySubmitted(submissionId: string): Promise<void> {
  const db = await getDb();
  const [row] = await db
    .select({
      kind: submissions.kind,
      project: projects,
      maker: displayNameSql<string>(users),
      slackId: users.slackId,
      email: users.email,
    })
    .from(submissions)
    .innerJoin(projects, eq(submissions.projectId, projects.id))
    .innerJoin(users, eq(projects.ownerId, users.id))
    .where(eq(submissions.id, submissionId))
    .limit(1);
  if (!row) return;
  const { kind, project } = row;
  const review = REVIEW_NAME[kind];

  await runAll(
    "submission notice",
    dmMaker(
      row,
      [
        `:inbox_tray: *${escapeSlack(project.title)}* is in the queue for ${review}!`,
        `Your journal is locked until a reviewer is done with it. We'll DM you here as soon as there's news. If you need to change something, you can unship it, but you'll lose your spot in the queue. ${projectLink(project.id, "See your project")}`,
      ],
      { targetType: "submission", targetId: submissionId, projectId: project.id, title: project.title },
    ),
    dmStaff([
      `:inbox_tray: *${escapeSlack(project.title)}* by ${escapeSlack(row.maker)} is in the queue for ${review}! ${reviewLink(project.id, "Review it")}`,
    ]),
  );
}

export async function notifyReviewed(reviewId: string): Promise<void> {
  const db = await getDb();
  const [row] = await db
    .select({
      // Named columns, so the internal justification can't end up in a message.
      result: reviews.result,
      hoursSubmitted: reviews.hoursSubmitted,
      hoursOverride: reviews.hoursOverride,
      tier: reviews.tier,
      tierOverride: reviews.tierOverride,
      grantCents: reviews.grantCents,
      unusedHours: reviews.unusedHours,
      fuel: reviews.fuel,
      feedback: reviews.feedback,
      reviewerId: reviews.reviewerId,
      maker: displayNameSql<string>(users),
      kind: submissions.kind,
      projectId: projects.id,
      title: projects.title,
      slackId: users.slackId,
      email: users.email,
    })
    .from(reviews)
    .innerJoin(submissions, eq(reviews.submissionId, submissions.id))
    .innerJoin(projects, eq(reviews.projectId, projects.id))
    .innerJoin(users, eq(projects.ownerId, users.id))
    .where(eq(reviews.id, reviewId))
    .limit(1);
  if (!row) return;

  const [reviewer] = await db
    .select({ name: displayNameSql<string>(users) })
    .from(users)
    .where(eq(users.id, row.reviewerId))
    .limit(1);

  const bonuses = await bonusesForReview(reviewId);
  const fuel = bonuses.reduce((sum, b) => sum + b.fuel, row.fuel);
  const title = `*${escapeSlack(row.title)}*`;
  const review = REVIEW_NAME[row.kind];
  const design = row.kind === "design";
  const who = `${title} by ${escapeSlack(row.maker)}`;
  const paragraphs: string[] = [];
  let staffLine: string;

  if (row.result === "approved") {
    paragraphs.push(
      design
        ? `:tada: The design for ${title} is approved!${row.grantCents > 0 ? ` Your parts grant is *${formatUSD(row.grantCents)}*.` : ""}`
        : `:airplane: ${title} is officially airborne! You earned *${fuel} fuel*.`,
    );
    if (bonuses.length) {
      paragraphs.push(
        bonuses.map((b) => `${b.fuel} of that is your ${b.percent}% ${b.kind} bonus`).join("\n"),
      );
    }
    // Say so when the numbers changed, rather than leaving people to work it out.
    const submitted = formatHoursExact(row.hoursSubmitted);
    const approved = formatHoursExact(row.hoursOverride ?? row.hoursSubmitted);
    const changes = [
      ...(approved !== submitted ? [`You logged ${submitted}, and the reviewer approved ${approved}.`] : []),
      ...(row.tierOverride && row.tierOverride !== row.tier
        ? [`They also changed the tier from ${row.tier} to ${row.tierOverride}.`]
        : []),
    ];
    if (changes.length) paragraphs.push(changes.join(" "));
    if (design && row.unusedHours > 0) {
      paragraphs.push(
        `Your grant didn't use ${formatHoursExact(row.unusedHours)} of your design hours, so you'll get *${fuelFor(row.unusedHours)} fuel* for them after Build Review. Streaks and a kept resolution can add up to ${MAX_BONUS_PERCENT}% on top.`,
      );
    }
    staffLine = design
      ? `:white_check_mark: ${who} passed ${review}. ${row.grantCents > 0 ? `There's a *${formatUSD(row.grantCents)}* grant to send.` : "There's no grant to send."}`
      : `:airplane: ${who} passed ${review} and earned ${fuel} fuel.`;
  } else if (row.result === "returned") {
    paragraphs.push(`:wrench: ${title} needs a few changes before it can pass ${review}. Fix them and send it in again.`);
    staffLine = `:wrench: ${who} was sent back in ${review}.`;
  } else {
    paragraphs.push(`${title} was rejected in ${review}, so it can't go any further in Throttle.`);
    staffLine = `:x: ${who} was rejected in ${review}.`;
  }

  const feedback = row.feedback ? quoteSlack(row.feedback) : null;
  if (feedback) paragraphs.push("*From your reviewer:*", feedback);
  paragraphs.push(
    row.result === "approved" && design && row.grantCents > 0
      ? `The grant comes as an HCB card. We'll DM you when it's sent. ${projectLink(row.projectId, "See your project")}`
      : `${projectLink(row.projectId, "See your project")}. Questions? Ask in #throttle-help.`,
  );

  await runAll(
    "review notice",
    dmMaker(row, paragraphs, {
      targetType: "review",
      targetId: reviewId,
      projectId: row.projectId,
      title: row.title,
    }),
    dmStaff([
      `${staffLine} Reviewed by ${escapeSlack(reviewer?.name ?? "someone")}. ${reviewLink(row.projectId, "See the review")}`,
      ...(feedback ? [feedback] : []),
    ]),
  );
}

export async function notifyGrantSent(reviewId: string): Promise<void> {
  const db = await getDb();
  const [row] = await db
    .select({
      grantCents: reviews.grantCents,
      projectId: projects.id,
      title: projects.title,
      slackId: users.slackId,
      email: users.email,
    })
    .from(reviews)
    .innerJoin(projects, eq(reviews.projectId, projects.id))
    .innerJoin(users, eq(projects.ownerId, users.id))
    .where(eq(reviews.id, reviewId))
    .limit(1);
  if (!row) return;
  await runAll(
    "grant notice",
    dmMaker(
      row,
      [
        `:credit_card: Your *${formatUSD(row.grantCents)}* grant for *${escapeSlack(row.title)}* has been sent! Check your email for the HCB card.`,
        `Order your parts, then journal your build as you go. ${projectLink(row.projectId, "See your project")}`,
      ],
      { targetType: "review", targetId: reviewId, projectId: row.projectId, title: row.title },
    ),
    dmStaff([
      `:credit_card: The *${formatUSD(row.grantCents)}* grant for *${escapeSlack(row.title)}* was marked as sent. ${projectLink(row.projectId, "See the project")}`,
    ]),
  );
}

async function loadOrder(orderId: string) {
  const db = await getDb();
  const [row] = await db
    .select({
      // Named columns, so an address can't end up in a message.
      item: shopOrders.itemName,
      fuel: shopOrders.fuel,
      staffNote: shopOrders.staffNote,
      trackingUrl: shopOrders.trackingUrl,
      maker: displayNameSql<string>(users),
      slackId: users.slackId,
      email: users.email,
    })
    .from(shopOrders)
    .innerJoin(users, eq(shopOrders.userId, users.id))
    .where(eq(shopOrders.id, orderId))
    .limit(1);
  return row;
}

const yourOrders = () => `<${appUrl()}/shop/orders|See your orders>`;

export async function notifyOrderPlaced(orderId: string): Promise<void> {
  const row = await loadOrder(orderId);
  if (!row) return;
  await runAll(
    "order notice",
    dmStaff([
      `:shopping_trolley: ${escapeSlack(row.maker)} ordered *${escapeSlack(row.item)}* for ${row.fuel} fuel (#${orderId}). ${ordersLink("Fulfil it")}`,
    ]),
  );
}

export async function notifyOrderFulfilled(orderId: string): Promise<void> {
  const row = await loadOrder(orderId);
  if (!row) return;
  await runAll(
    "order notice",
    dmMaker(
      row,
      [
        `:package: Your *${escapeSlack(row.item)}* is on its way!`,
        ...(row.staffNote ? [quoteSlack(row.staffNote)] : []),
        `${yourOrders()}. Questions? Ask in #throttle-help.`,
      ],
      { targetType: "order", targetId: orderId, title: row.item },
    ),
  );
}

// The maker never hears what it cost, where exactly it was bought, or who bought it.

/** A link people pasted, safe inside Slack's <url|label>. */
function slackLink(url: string, label: string): string {
  return `<${escapeSlack(url).replace(/\|/g, "%7C")}|${label}>`;
}

async function dmOrderUpdate(orderId: string, write: (row: NonNullable<Awaited<ReturnType<typeof loadOrder>>>) => string[]) {
  const row = await loadOrder(orderId);
  if (!row) return;
  await runAll(
    "order notice",
    dmMaker(row, [...write(row), `${yourOrders()}. Questions? Ask in #throttle-help.`], {
      targetType: "order",
      targetId: orderId,
      title: row.item,
    }),
  );
}

export async function notifyOrderOrdered(orderId: string): Promise<void> {
  await dmOrderUpdate(orderId, (row) => [
    `:package: Your *${escapeSlack(row.item)}* is on its way!`,
    ...(row.trackingUrl ? [slackLink(row.trackingUrl, "Track your package")] : []),
    ...(row.staffNote ? [quoteSlack(row.staffNote)] : []),
  ]);
}

/** A tracking link that came after the order went out. */
export async function notifyOrderTracking(orderId: string): Promise<void> {
  await dmOrderUpdate(orderId, (row) =>
    row.trackingUrl
      ? [`:mag: Here's the tracking for your *${escapeSlack(row.item)}*.`, slackLink(row.trackingUrl, "Track your package")]
      : [`:package: Your *${escapeSlack(row.item)}* is on its way!`],
  );
}

export async function notifyOrderGrantSent(orderId: string): Promise<void> {
  await dmOrderUpdate(orderId, (row) => [
    `:credit_card: We sent you a grant for your *${escapeSlack(row.item)}*! Check your email for the HCB grant, then order it yourself.`,
    ...(row.staffNote ? [quoteSlack(row.staffNote)] : []),
  ]);
}

/** When staff cancel it, the maker hears why. When the maker does, staff hear not to send it. */
export async function notifyOrderCancelled(orderId: string, by: "maker" | "staff"): Promise<void> {
  const row = await loadOrder(orderId);
  if (!row) return;
  await runAll(
    "order notice",
    by === "maker"
      ? dmStaff([
          `:x: ${escapeSlack(row.maker)} cancelled their *${escapeSlack(row.item)}* order (#${orderId}), so don't send it.`,
        ])
      : dmMaker(
          row,
          [
            `We had to cancel your *${escapeSlack(row.item)}* order. You have your *${row.fuel} fuel* back.`,
            ...(row.staffNote ? [quoteSlack(row.staffNote)] : []),
            `${yourOrders()}. Questions? Ask in #throttle-help.`,
          ],
          { targetType: "order", targetId: orderId, title: row.item },
        ),
  );
}

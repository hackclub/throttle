"use client";

import {
  startTransition,
  useActionState,
  useImperativeHandle,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
  type Ref,
} from "react";
import { decide } from "@/app/(workspace)/admin/reviews/actions";
import {
  MAX_OVERRIDE_HOURS,
  MIN_FEATURES_CHARS,
  MIN_HOURS_REASON_CHARS,
  MIN_JUSTIFICATION_CHARS,
  type DecideState,
  type ReviewResult,
} from "@/app/(workspace)/admin/reviews/form-state";
import { BONUS_NAME, previewBonuses, totalFuel, type Percents } from "@/components/streaks/money";
import { Button } from "@/components/ui/Button";
import { Field, Input, Select, Textarea, describedBy } from "@/components/ui/Field";
import { Fuel } from "@/components/ui/Fuel";
import { cx } from "@/components/ui/cx";
import type { CommitEvidence } from "@/lib/db/schema";
import {
  aiWarning,
  commitSummary,
  commitsWarning,
  fullHoursWarning,
  maxHoursWithAi,
  sameHours,
  vagueWarning,
} from "@/lib/justification";
import {
  FUEL_PER_HOUR,
  TIERS,
  formatHoursExact,
  formatRate,
  formatUSD,
  fuelFor,
  grantFor,
  rateCents,
  type Tier,
} from "@/lib/tiers";

const TIER_KEYS = [1, 2, 3] as const satisfies readonly Tier[];

const CHECKLIST: Record<"design" | "flight", string[]> = {
  design: [
    "README says what it is and how to build it",
    "BOM lists every part by its exact name, and prices look right",
    "3D-printed parts have editable CAD (.STEP or .F3D), not just .STL",
    "Electronics have a wiring diagram, and any PCB has its schematic and project files",
    "Journal hours are believable for the work shown",
    "Tier fits the difficulty",
  ],
  flight: [
    "Video shows a sustained, controlled flight",
    "Aircraft in the video matches the project",
    "README, BOM, CAD and wiring match what was built",
    "Code is in the repo, if it needs any to fly",
    "Build journal hours are believable",
  ],
};

const VERB: Record<ReviewResult, string> = {
  approved: "Approve",
  returned: "Return",
  rejected: "Reject",
};

export type DecisionHandle = {
  /** Validates, asks window.confirm with the computed amount, then submits. */
  trigger: (result: ReviewResult) => void;
  focusFeedback: () => void;
  focusJustification: () => void;
};

/** What Hack Club gets without the reviewer typing it. */
export type JournalEvidence = {
  url: string;
  summary: string;
  lapseHours: number;
  hackatimeHours: number;
  aiHours: number;
  /** Null when GitHub couldn't tell us. */
  commits: CommitEvidence | null;
};

type Props = {
  ref?: Ref<DecisionHandle>;
  submissionId: string;
  kind: "design" | "flight";
  hoursSubmitted: number;
  journal: JournalEvidence;
  projectTier: Tier;
  /** Design only: what the maker says it costs. Missing on older submissions. */
  costCents?: number;
  /** Flight only: design hours the grant didn't use, which turn into fuel now. */
  unusedHours: number;
  /** The maker's streak and resolution bonuses. At Design Review, as they stand today. */
  percents?: Percents;
  /** Their resolution isn't kept yet, but still can be. */
  resolutionOpen?: boolean;
};

const initial: DecideState = {};

type Payout = Pick<Props, "kind" | "costCents" | "unusedHours" | "percents" | "resolutionOpen"> & {
  hours: number;
  tier: Tier;
};

/** "276 fuel (240 + 12 streak bonus + 24 resolution bonus)" */
function fuelLine(base: number, percents?: Percents): string {
  const bonuses = percents ? previewBonuses(base, percents) : [];
  const total = `${totalFuel(base, bonuses).toLocaleString("en-US")} fuel`;
  if (bonuses.length === 0) return total;
  const parts = bonuses.map((b) => `${b.fuel.toLocaleString("en-US")} ${BONUS_NAME[b.kind].toLowerCase()}`);
  return `${total} (${[base.toLocaleString("en-US"), ...parts].join(" + ")})`;
}

/** What approving pays, as plain text for the confirm dialog. */
function payoutLine({ kind, hours, tier, costCents, unusedHours, percents }: Payout): string {
  if (kind === "flight") return fuelLine(fuelFor(hours + unusedHours), percents);
  const grant = grantFor(hours, tier, costCents);
  const fuel = fuelFor(grant.unusedHours);
  return `${formatUSD(grant.cents)} grant${fuel ? `, then about ${fuelLine(fuel, percents)} after Build Review` : ""}`;
}

/** Each bonus on that fuel, then the total. Nothing without a bonus. */
function BonusRows({ base, percents, totalLabel, strong }: { base: number; percents?: Percents; totalLabel: string; strong?: boolean }) {
  const bonuses = percents ? previewBonuses(base, percents) : [];
  if (bonuses.length === 0) return null;
  return (
    <>
      {bonuses.map((b) => (
        <Row
          key={b.kind}
          label={`${BONUS_NAME[b.kind]} +${b.percent}%${b.kind === "streak" ? ` (best streak ${percents?.streakDays} days)` : ""}`}
        >
          <Fuel amount={b.fuel} />
        </Row>
      ))}
      <Row label={totalLabel} strong={strong}>
        <Fuel amount={totalFuel(base, bonuses)} />
      </Row>
    </>
  );
}

const resolutionNote = (
  <div className="text-xs text-hc-muted">
    Their resolution isn&apos;t kept yet. If they keep it, its bonus is added later.
  </div>
);

/** The same for the page, with the working shown. */
function PayoutRows({ kind, hours, tier, costCents, unusedHours, percents, resolutionOpen }: Payout) {
  if (kind === "flight") {
    const base = fuelFor(hours + unusedHours);
    const hasBonus = percents !== undefined && previewBonuses(base, percents).length > 0;
    return (
      <>
        <Row label="Build hours">{formatHoursExact(hours)}</Row>
        {unusedHours > 0 && (
          <Row label="Unused design hours">{formatHoursExact(unusedHours)}</Row>
        )}
        <Row label={`${hasBonus ? "Base fuel" : "Fuel if approved"} (${FUEL_PER_HOUR} / h)`} strong={!hasBonus}>
          <Fuel amount={base} />
        </Row>
        <BonusRows base={base} percents={percents} totalLabel="Fuel if approved" strong />
        {resolutionOpen && resolutionNote}
      </>
    );
  }
  const grant = grantFor(hours, tier, costCents);
  return (
    <>
      <Row label="Cost they entered">
        {costCents === undefined ? "None" : formatUSD(costCents)}
      </Row>
      <Row label={`Most they can get (${formatHoursExact(hours)} × ${formatUSD(rateCents(tier))})`}>
        {formatUSD(grant.maxCents)}
      </Row>
      <Row label="Grant if approved" strong>
        {formatUSD(grant.cents)}
      </Row>
      {grant.unusedHours > 0 && (
        <>
          <Row label={`Unused ${formatHoursExact(grant.unusedHours)}, after Build Review`}>
            <Fuel amount={fuelFor(grant.unusedHours)} />
          </Row>
          <BonusRows
            base={fuelFor(grant.unusedHours)}
            percents={percents}
            totalLabel="Fuel after Build Review, as of today"
          />
          {resolutionOpen && resolutionNote}
        </>
      )}
    </>
  );
}

function Row({ label, strong, children }: { label: string; strong?: boolean; children: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <dt className="text-xs text-hc-muted">{label}</dt>
      <dd className={cx("font-mono text-sm tabular-nums text-hc-dark", strong && "font-bold")}>
        {children}
      </dd>
    </div>
  );
}

export function DecisionPanel({
  ref,
  submissionId,
  kind,
  hoursSubmitted,
  journal,
  projectTier,
  costCents,
  unusedHours,
  percents,
  resolutionOpen,
}: Props) {
  const [state, formAction, pending] = useActionState(decide, initial);
  const [override, setOverride] = useState("");
  const [tier, setTier] = useState<Tier>(projectTier);
  const [technicalFeatures, setTechnicalFeatures] = useState("");
  const [justification, setJustification] = useState("");
  const [hoursChangeReason, setHoursChangeReason] = useState("");
  const [feedback, setFeedback] = useState("");
  const [localErrors, setLocalErrors] = useState<DecideState["fieldErrors"]>({});

  const formRef = useRef<HTMLFormElement>(null);
  const featuresRef = useRef<HTMLTextAreaElement>(null);
  const justificationRef = useRef<HTMLTextAreaElement>(null);
  const hoursReasonRef = useRef<HTMLTextAreaElement>(null);
  const feedbackRef = useRef<HTMLTextAreaElement>(null);

  const overrideNum = override.trim() === "" ? null : Number(override);
  const overrideValid =
    overrideNum === null ||
    (Number.isFinite(overrideNum) && overrideNum >= 0 && overrideNum <= MAX_OVERRIDE_HOURS);
  const hours = overrideNum !== null && overrideValid ? overrideNum : hoursSubmitted;
  const payout: Payout = { kind, hours, tier, costCents, unusedHours, percents, resolutionOpen };
  const line = payoutLine(payout);
  const hoursChanged = !sameHours(hours, hoursSubmitted);
  const aiProblem = aiWarning(hoursSubmitted, hours, journal.aiHours);
  const mostHours = maxHoursWithAi(hoursSubmitted, journal.aiHours);
  const warnings = [
    commitsWarning(journal.commits, hours),
    fullHoursWarning(hoursSubmitted, hours, journal.lapseHours + journal.hackatimeHours),
    vagueWarning(`${justification}\n${hoursChangeReason}`),
  ].filter((w) => w !== null);

  const fe = { ...state.fieldErrors, ...localErrors };

  /** Client-side mirror of the server checks. Returns false (and focuses the field) if invalid. */
  function validate(result: ReviewResult): boolean {
    const errors: NonNullable<DecideState["fieldErrors"]> = {};
    if (!overrideValid) errors.hoursOverride = `Hours must be between 0 and ${MAX_OVERRIDE_HOURS}.`;
    if (result === "approved" && technicalFeatures.trim().length < MIN_FEATURES_CHARS) {
      errors.technicalFeatures = `Write at least ${MIN_FEATURES_CHARS} characters: what did they make?`;
    }
    if (justification.trim().length < MIN_JUSTIFICATION_CHARS[result]) {
      errors.justification = `Write at least ${MIN_JUSTIFICATION_CHARS[result]} characters: what did you check?`;
    }
    if (result === "approved" && hoursChanged && hoursChangeReason.trim().length < MIN_HOURS_REASON_CHARS) {
      errors.hoursChangeReason = `Write at least ${MIN_HOURS_REASON_CHARS} characters: why this number?`;
    }
    if (result !== "approved" && feedback.trim().length === 0) {
      errors.feedback = "Tell the builder what to change.";
    }
    setLocalErrors(errors);
    if (errors.technicalFeatures) featuresRef.current?.focus();
    else if (errors.hoursChangeReason) hoursReasonRef.current?.focus();
    else if (errors.justification) justificationRef.current?.focus();
    else if (errors.feedback) feedbackRef.current?.focus();
    return Object.keys(errors).length === 0;
  }

  function submit(result: ReviewResult) {
    const form = formRef.current;
    if (!form || pending) return;
    const data = new FormData(form);
    data.set("result", result);
    startTransition(() => formAction(data));
  }

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const submitter = (e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
    const result = (submitter?.value ?? "") as ReviewResult;
    if (!(result in VERB) || !validate(result)) return;
    submit(result);
  }

  useImperativeHandle(ref, () => ({
    trigger(result) {
      if (pending || !validate(result)) return;
      const note = result === "approved" ? [line, ...(aiProblem ? [aiProblem] : []), ...warnings].join("\n\n") : `${line} (not paid on ${VERB[result].toLowerCase()})`;
      if (!window.confirm(`${VERB[result]} this submission?\n\n${note}`)) return;
      submit(result);
    },
    focusFeedback: () => feedbackRef.current?.focus(),
    focusJustification: () => justificationRef.current?.focus(),
  }));

  return (
    <form
      ref={formRef}
      onSubmit={onSubmit}
      noValidate
      className="space-y-5 rounded-lg border border-line bg-white px-5 py-5"
    >
      {/* Disabled default button: pressing Enter in a field must not approve. */}
      <button type="submit" disabled hidden aria-hidden tabIndex={-1} />
      <input type="hidden" name="submissionId" value={submissionId} />
      <h2 className="text-sm font-medium">Decision</h2>

      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <p className="text-sm font-medium text-hc-dark">Hours submitted</p>
          <p className="flex h-9 items-center font-mono text-sm tabular-nums">
            {formatHoursExact(hoursSubmitted)}
          </p>
        </div>
        <Field label="Hours override" htmlFor="hoursOverride" error={fe.hoursOverride}>
          <Input
            id="hoursOverride"
            name="hoursOverride"
            type="number"
            inputMode="decimal"
            min={0}
            max={MAX_OVERRIDE_HOURS}
            step={0.25}
            placeholder={String(Math.round(hoursSubmitted * 100) / 100)}
            value={override}
            onChange={(e) => setOverride(e.target.value)}
            className="font-mono tabular-nums"
            invalid={!!fe.hoursOverride}
            aria-describedby={describedBy("hoursOverride", { error: fe.hoursOverride })}
          />
        </Field>
      </div>

      {aiProblem && (
        <div className="space-y-2 rounded-lg border border-hc-yellow bg-hc-yellow/15 px-3 py-2.5 text-sm text-hc-dark">
          <p>{aiProblem}</p>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              setOverride(String(mostHours));
              setHoursChangeReason(
                (reason) =>
                  reason ||
                  `${formatHoursExact(journal.aiHours)} of the time on Hackatime was AI coding, and only a third of that is counted.`,
              );
            }}
          >
            Use {formatHoursExact(mostHours)}
          </Button>
        </div>
      )}

      {/* The tier sets the grant. Fuel is the same for every tier. */}
      {kind === "design" && (
        <Field label="Tier (override)" htmlFor="tier" error={fe.tier}>
          <Select
            id="tier"
            name="tier"
            value={tier}
            onChange={(e) => setTier(Number(e.target.value) as Tier)}
            invalid={!!fe.tier}
          >
            {TIER_KEYS.map((t) => (
              <option key={t} value={t}>
                {TIERS[t].name} · {formatRate(t)}
                {t === projectTier ? " (project)" : ""}
              </option>
            ))}
          </Select>
        </Field>
      )}

      <dl
        className="space-y-1.5 rounded-lg border border-line bg-mist px-3 py-2.5"
        aria-live="polite"
      >
        <PayoutRows {...payout} />
      </dl>

      <fieldset className="space-y-1.5">
        <legend className="mb-1.5 text-sm font-medium text-hc-dark">Reviewer checklist</legend>
        {CHECKLIST[kind].map((item) => (
          <label key={item} className="flex cursor-pointer items-start gap-2.5 text-sm">
            <input type="checkbox" className="mt-0.5 size-4 shrink-0 accent-hc-blue" />
            <span className="text-hc-dark/90">{item}</span>
          </label>
        ))}
        <p className="text-xs text-hc-muted">Just for you. Not saved.</p>
      </fieldset>

      <div className="space-y-1 rounded-lg border border-line bg-mist px-3 py-2.5 text-sm">
        <p className="font-medium text-hc-dark">Added for Airtable</p>
        <p className="text-hc-dark/80">{journal.summary}</p>
        <p className="text-hc-dark/80">
          {formatHoursExact(hoursSubmitted)} claimed, {formatHoursExact(hours)} approved
          {journal.lapseHours > 0 && `, ${formatHoursExact(journal.lapseHours)} on Lapse`}
          {journal.hackatimeHours > 0 && `, ${formatHoursExact(journal.hackatimeHours)} on Hackatime`}
          {journal.aiHours > 0 && ` (${formatHoursExact(journal.aiHours)} of it AI coding)`}
        </p>
        {journal.commits && (
          <a
            href={journal.commits.url}
            target="_blank"
            rel="noopener noreferrer"
            className="block text-hc-blue-dark hover:underline"
          >
            {commitSummary(journal.commits)}
          </a>
        )}
        <a
          href={journal.url}
          target="_blank"
          rel="noopener noreferrer"
          className="block break-all text-hc-blue-dark hover:underline"
        >
          {journal.url}
        </a>
      </div>

      <Field
        label="Technical features (internal)"
        htmlFor="technicalFeatures"
        hint="Required to approve"
        error={fe.technicalFeatures}
      >
        <Textarea
          ref={featuresRef}
          id="technicalFeatures"
          name="technicalFeatures"
          value={technicalFeatures}
          onChange={(e) => setTechnicalFeatures(e.target.value)}
          placeholder={
            kind === "design"
              ? "What they designed that took the time: wing and airfoil, printed parts, wiring, code. Not just the BOM and PCB."
              : "What's new since the design and took the time: what they built, wired, coded and fixed."
          }
          className="min-h-24"
          invalid={!!fe.technicalFeatures}
          aria-describedby={describedBy("technicalFeatures", { hint: true, error: fe.technicalFeatures })}
        />
      </Field>

      <Field
        label="Deflation justification (internal)"
        htmlFor="hoursChangeReason"
        hint={
          hoursChanged
            ? `Required, because ${formatHoursExact(hoursSubmitted)} became ${formatHoursExact(hours)}. Airtable gets exactly what you write.`
            : "Optional while you approve every hour. Airtable gets exactly what you write."
        }
        error={fe.hoursChangeReason}
      >
        <Textarea
          ref={hoursReasonRef}
          id="hoursChangeReason"
          name="hoursChangeReason"
          value={hoursChangeReason}
          onChange={(e) => setHoursChangeReason(e.target.value)}
          placeholder={
            hoursChanged
              ? `${hours > hoursSubmitted ? "Raised" : "Deflated"} from ${formatHoursExact(hoursSubmitted)} to ${formatHoursExact(hours)} because…`
              : "No deflation, because…"
          }
          className="min-h-24"
          invalid={!!fe.hoursChangeReason}
          aria-describedby={describedBy("hoursChangeReason", { hint: true, error: fe.hoursChangeReason })}
        />
      </Field>

      <Field
        label="Additional justification (internal)"
        htmlFor="justification"
        hint="Why the hours are right. For Return or Reject, say what you checked."
        error={fe.justification}
      >
        <Textarea
          ref={justificationRef}
          id="justification"
          name="justification"
          value={justification}
          onChange={(e) => setJustification(e.target.value)}
          placeholder="Which work took the time and what shows it, what the README covers, how someone could rebuild it, and how experienced they are. Don't just sum up the journal."
          className="min-h-36"
          invalid={!!fe.justification}
          aria-describedby={describedBy("justification", { hint: true, error: fe.justification })}
        />
      </Field>

      <Field
        label="Feedback to the builder"
        htmlFor="feedback"
        hint="Required for Return and Reject"
        error={fe.feedback}
      >
        <Textarea
          ref={feedbackRef}
          id="feedback"
          name="feedback"
          value={feedback}
          onChange={(e) => setFeedback(e.target.value)}
          placeholder="What does the builder need to know?"
          className="min-h-24"
          invalid={!!fe.feedback}
          aria-describedby={describedBy("feedback", { hint: true, error: fe.feedback })}
        />
      </Field>

      {state.error && <p className="text-sm text-cherry">{state.error}</p>}

      <div aria-live="polite">
        {warnings.length > 0 && (
          <ul className="space-y-2 rounded-lg border border-hc-yellow bg-hc-yellow/15 px-3 py-2.5 text-sm text-hc-dark">
            {warnings.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        )}
      </div>

      <div className="space-y-2 border-t border-line pt-4">
        <DecisionButton result="approved" variant="primary" hint="A" disabled={pending} />
        <div className="grid grid-cols-2 gap-2">
          <DecisionButton result="returned" variant="secondary" hint="R" disabled={pending} />
          <DecisionButton
            result="rejected"
            variant="ghost"
            hint="X"
            disabled={pending}
            className="text-cherry hover:text-cherry"
          />
        </div>
        {pending && <p className="font-mono text-xs text-hc-muted">Saving…</p>}
      </div>
    </form>
  );
}

function DecisionButton({
  result,
  variant,
  hint,
  disabled,
  className,
}: {
  result: ReviewResult;
  variant: "primary" | "secondary" | "ghost";
  hint: string;
  disabled: boolean;
  className?: string;
}) {
  return (
    <Button
      type="submit"
      name="result"
      value={result}
      variant={variant}
      disabled={disabled}
      className={cx("w-full", className)}
    >
      {VERB[result]}
      <kbd
        className={cx(
          "rounded border px-1 font-mono text-[11px] leading-4",
          variant === "primary" ? "border-on-color/40 text-on-color/80" : "border-line text-hc-muted",
        )}
      >
        {hint}
      </kbd>
    </Button>
  );
}

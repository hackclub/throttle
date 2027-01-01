"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { saveResolution } from "@/app/(workspace)/hangar/actions";
import type { ResolutionState } from "@/app/(workspace)/hangar/form-state";
import { Button } from "@/components/ui/Button";
import { Field, Input, describedBy } from "@/components/ui/Field";
import { RESOLUTION_NOTE_MAX } from "@/lib/streaks";
import { ENDS_LABEL } from "./dates";

type Props = {
  /** What the button that opens the form says. */
  open: string;
  goalDays: number;
  note: string;
  min: number;
  max: number;
  /** Once it's kept only the note can change. */
  kept?: boolean;
  hint: string;
};

const initial: ResolutionState = {};

export function ResolutionForm({ open, goalDays, note, min, max, kept = false, hint }: Props) {
  const [state, formAction, pending] = useActionState(saveResolution, initial);
  const [days, setDays] = useState(String(goalDays));
  const [text, setText] = useState(note);
  // Which save the form was opened after. A new save closes it.
  const [openedAt, setOpenedAt] = useState<number | null>(null);
  const shown = openedAt !== null && openedAt === (state.savedAt ?? 0);
  const toggle = useRef<HTMLButtonElement>(null);
  const fe = state.fieldErrors ?? {};

  useEffect(() => {
    if (state.savedAt) toggle.current?.focus();
  }, [state.savedAt]);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        <button
          ref={toggle}
          type="button"
          aria-expanded={shown}
          aria-controls="resolution-form"
          onClick={() => {
            if (shown) return setOpenedAt(null);
            setDays(String(goalDays));
            setText(note);
            setOpenedAt(state.savedAt ?? 0);
          }}
          className="inline-flex h-8 items-center rounded-lg border border-line bg-white px-3 text-sm font-medium text-hc-dark transition-colors hover:bg-mist focus-visible:ring-2 focus-visible:ring-hc-blue/40 focus-visible:outline-none"
        >
          {shown ? "Cancel" : open}
        </button>
        <span role="status" className="text-sm text-hc-muted">
          {state.savedAt && !shown ? "Saved." : ""}
        </span>
      </div>

      <form
        id="resolution-form"
        hidden={!shown}
        action={(data) => {
          data.set("timeZone", Intl.DateTimeFormat().resolvedOptions().timeZone);
          formAction(data);
        }}
        className="max-w-md space-y-3"
      >
        {kept ? (
          <input type="hidden" name="goalDays" value={goalDays} />
        ) : (
          <Field label={`Days to journal on by ${ENDS_LABEL}`} htmlFor="goalDays" hint={hint} error={fe.goalDays}>
            <Input
              id="goalDays"
              name="goalDays"
              type="number"
              inputMode="numeric"
              required
              min={min}
              max={max}
              step={1}
              value={days}
              onChange={(e) => setDays(e.target.value)}
              className="w-28 font-mono tabular-nums"
              invalid={!!fe.goalDays}
              aria-describedby={describedBy("goalDays", { hint: true, error: fe.goalDays })}
            />
          </Field>
        )}
        <Field
          label="A short note (optional)"
          htmlFor="note"
          hint={`Everyone can see it. ${text.length}/${RESOLUTION_NOTE_MAX}`}
          error={fe.note}
        >
          <Input
            id="note"
            name="note"
            maxLength={RESOLUTION_NOTE_MAX}
            value={text}
            onChange={(e) => setText(e.target.value)}
            invalid={!!fe.note}
            aria-describedby={describedBy("note", { hint: true, error: fe.note })}
          />
        </Field>
        {state.error && (
          <p role="alert" className="text-sm text-cherry">
            {state.error}
          </p>
        )}
        <Button type="submit" size="sm" disabled={pending}>
          {pending ? "Saving…" : "Save"}
        </Button>
      </form>
    </div>
  );
}

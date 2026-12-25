"use client";

import { useActionState, useState } from "react";
import { useFormStatus } from "react-dom";
import { MAX_REASON_CHARS, type AdminFormState } from "@/app/(workspace)/admin/form-state";
import { adjustFuel, banUser, unbanUser } from "@/app/(workspace)/admin/users/actions";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Field";
import { FormError } from "./FormError";

export function FuelForm({ userId, requestKey }: { userId: string; requestKey: string }) {
  const [state, action, pending] = useActionState<AdminFormState, FormData>(adjustFuel, {});
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");
  const [savedId, setSavedId] = useState<string>();
  if (state.savedId !== savedId) {
    setSavedId(state.savedId);
    if (state.savedId) {
      setAmount("");
      setReason("");
    }
  }
  const taking = amount.trim().startsWith("-");
  return (
    <form action={action} className="space-y-2">
      <input type="hidden" name="userId" value={userId} />
      <input type="hidden" name="requestKey" value={requestKey} />
      <div className="flex flex-wrap gap-2">
        <Input
          name="amount"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          autoComplete="off"
          aria-label="Fuel to add, or a minus to take away"
          placeholder="50 or -50"
          className="h-8 max-w-28 py-0 font-mono"
        />
        <Input
          name="reason"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          autoComplete="off"
          maxLength={MAX_REASON_CHARS}
          aria-label="Why"
          placeholder="Why? Only admins see this"
          className="h-8 min-w-0 flex-1 basis-48 py-0"
        />
        <Button type="submit" size="sm" variant="secondary" disabled={pending || !amount.trim()}>
          {pending ? "Saving…" : taking ? "Take fuel" : "Give fuel"}
        </Button>
      </div>
      <FormError>{state.error}</FormError>
    </form>
  );
}

export function BanForm({ userId, name }: { userId: string; name: string }) {
  const [state, action, pending] = useActionState<AdminFormState, FormData>(banUser, {});
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  if (!open) {
    return (
      <Button size="sm" variant="secondary" onClick={() => setOpen(true)}>
        Ban {name}
      </Button>
    );
  }
  return (
    <form action={action} className="space-y-2">
      <input type="hidden" name="userId" value={userId} />
      <Input
        name="reason"
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        autoFocus
        autoComplete="off"
        maxLength={MAX_REASON_CHARS}
        aria-label="Why you're banning them"
        placeholder="Why? Only admins see this"
      />
      <div className="flex flex-wrap gap-2">
        <Button type="submit" size="sm" disabled={pending || !reason.trim()}>
          {pending ? "Banning…" : `Ban ${name}`}
        </Button>
        <Button size="sm" variant="ghost" onClick={() => setOpen(false)}>
          Go back
        </Button>
      </div>
      <FormError>{state.error}</FormError>
    </form>
  );
}

function UnbanButton() {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" size="sm" variant="secondary" disabled={pending}>
      {pending ? "Unbanning…" : "Unban"}
    </Button>
  );
}

export function UnbanForm({ userId }: { userId: string }) {
  return (
    <form action={unbanUser}>
      <input type="hidden" name="userId" value={userId} />
      <UnbanButton />
    </form>
  );
}

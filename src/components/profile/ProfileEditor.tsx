"use client";

import { startTransition, useActionState, useState, type FormEvent } from "react";
import { saveProfile } from "@/app/(workspace)/profile/actions";
import { MAX_BIO_CHARS, MAX_NAME_CHARS, type ProfileState } from "@/app/(workspace)/profile/form-state";
import { Button } from "@/components/ui/Button";
import { Field, Input, Textarea, describedBy } from "@/components/ui/Field";

type Props = {
  userId: string;
  /** What they're called now. */
  name: string;
  /** False when the name comes from Slack. */
  nameIsCustom: boolean;
  bio: string | null;
  /** False when an admin is editing someone else. */
  own: boolean;
};

/** An "Edit profile" button that opens into the form. */
export function ProfileEditor({ userId, name, nameIsCustom, bio, own }: Props) {
  const [open, setOpen] = useState(false);
  const [state, formAction, pending] = useActionState(async (prev: ProfileState, data: FormData) => {
    const next = await saveProfile(prev, data);
    if (next.saved) setOpen(false);
    return next;
  }, {});
  const fe = state.fieldErrors ?? {};

  // Submitting by hand skips React's form reset, so an error doesn't wipe what was typed.
  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (pending) return;
    const data = new FormData(e.currentTarget);
    startTransition(() => formAction(data));
  }

  if (!open) {
    return (
      <Button variant="secondary" size="sm" onClick={() => setOpen(true)}>
        Edit profile
      </Button>
    );
  }

  return (
    <form
      onSubmit={onSubmit}
      noValidate
      className="w-full max-w-lg space-y-4 rounded-lg border border-line bg-white px-5 py-5"
    >
      <input type="hidden" name="userId" value={userId} />
      <Field
        label="Name"
        htmlFor="name"
        hint={own ? "Leave it empty to use your Slack name." : "Leave it empty to use their Slack name."}
        error={fe.name}
      >
        <Input
          id="name"
          name="name"
          defaultValue={nameIsCustom ? name : ""}
          placeholder={nameIsCustom ? undefined : name}
          maxLength={MAX_NAME_CHARS}
          autoComplete="off"
          autoFocus
          invalid={!!fe.name}
          aria-describedby={describedBy("name", { hint: true, error: fe.name })}
        />
      </Field>
      <Field
        label="Bio"
        htmlFor="bio"
        hint={`Up to ${MAX_BIO_CHARS} characters. Leave out your school, address and phone number.`}
        error={fe.bio}
      >
        <Textarea
          id="bio"
          name="bio"
          defaultValue={bio ?? ""}
          placeholder="What do you like to build?"
          maxLength={MAX_BIO_CHARS}
          className="min-h-20"
          invalid={!!fe.bio}
          aria-describedby={describedBy("bio", { hint: true, error: fe.bio })}
        />
      </Field>
      {state.error && <p className="text-sm text-cherry">{state.error}</p>}
      <div className="flex gap-2">
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : "Save"}
        </Button>
        <Button variant="ghost" disabled={pending} onClick={() => setOpen(false)}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

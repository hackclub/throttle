"use client";

import { useActionState } from "react";
import { setUserRole } from "@/app/(workspace)/admin/users/actions";
import { ROLES, type Role, type RoleState } from "@/app/(workspace)/admin/users/form-state";

const initial: RoleState = {};

/** Saves as soon as a new role is picked. Your own row is locked. */
export function RoleSelect({ userId, role, self }: { userId: string; role: Role; self: boolean }) {
  const [state, action, pending] = useActionState(setUserRole, initial);
  return (
    <form action={action} className="flex items-center gap-2">
      <input type="hidden" name="userId" value={userId} />
      <select
        name="role"
        defaultValue={role}
        disabled={self || pending}
        title={self ? "You can't change your own role" : undefined}
        aria-label="Role"
        onChange={(e) => e.currentTarget.form?.requestSubmit()}
        className="h-7 rounded-md border border-line bg-white px-2 text-xs capitalize text-hc-dark focus:border-hc-blue focus:outline-none focus-visible:ring-2 focus-visible:ring-hc-blue/40 disabled:cursor-not-allowed disabled:bg-mist disabled:text-hc-muted"
      >
        {ROLES.map((r) => (
          <option key={r} value={r}>
            {r}
          </option>
        ))}
      </select>
      {state.error && (
        <span role="alert" className="text-xs text-cherry">
          {state.error}
        </span>
      )}
    </form>
  );
}

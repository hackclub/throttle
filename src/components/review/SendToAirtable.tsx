"use client";

import { useFormStatus } from "react-dom";
import { sendAllReviewsToAirtable, sendReviewToAirtable } from "@/app/(workspace)/admin/reviews/actions";
import { Button } from "@/components/ui/Button";

function Submit({ children, primary }: { children: string; primary?: boolean }) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" variant={primary ? "primary" : "secondary"} size="sm" disabled={pending}>
      {pending ? "Sending…" : children}
    </Button>
  );
}

export function SendToAirtable({ reviewId }: { reviewId: string }) {
  return (
    <form action={sendReviewToAirtable}>
      <input type="hidden" name="reviewId" value={reviewId} />
      <Submit>Send to Airtable</Submit>
    </form>
  );
}

export function SendAllToAirtable({ children }: { children: string }) {
  return (
    <form action={sendAllReviewsToAirtable}>
      <Submit primary>{children}</Submit>
    </form>
  );
}

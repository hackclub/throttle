import type { Metadata } from "next";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { NewProjectForm } from "@/components/project/NewProjectForm";
import { requireUser } from "@/lib/auth/session";

export const metadata: Metadata = { title: "New aircraft · Throttle" };

export default function NewProjectPage() {
  return (
    <div className="logbook mx-auto max-w-xl">
      <Link
        href="/hangar"
        className="text-sm text-hc-muted transition-colors hover:text-hc-dark"
      >
        ← Hangar
      </Link>
      <h1 className="mt-3 text-2xl font-bold">New aircraft</h1>
      <p className="mt-1 text-hc-dark/80">
        Give it a name and start logging design hours. The GitHub repo can wait until you submit.
      </p>
      <div className="mt-8">
        <Suspense fallback={<div className="h-[640px]" aria-hidden />}>
          <SignedIn>
            <NewProjectForm />
          </SignedIn>
        </Suspense>
      </div>
    </div>
  );
}

// Sends signed-out visitors to /signin before they fill anything in.
async function SignedIn({ children }: { children: ReactNode }) {
  await requireUser();
  return children;
}

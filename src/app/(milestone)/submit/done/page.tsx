import type { Metadata } from "next";
import { Suspense } from "react";
import { Button } from "@/components/ui/Button";

export const metadata: Metadata = { title: "Submitted · Throttle" };

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

// Lives in its own route group so it skips the workspace header: a full-page
// milestone screen after a submission goes in.
export default function SubmitDonePage({ searchParams }: Props) {
  return (
    <main className="blueprint flex min-h-screen flex-col items-center justify-center px-6 py-16 text-center text-hc-dark">
      <Suspense fallback={<div className="h-40" aria-hidden />}>
        <Done searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

function first(v: string | string[] | undefined): string | undefined {
  return Array.isArray(v) ? v[0] : v;
}

async function Done({ searchParams }: Props) {
  const params = await searchParams;
  const kind = first(params.kind) === "flight" ? "flight" : "design";
  const projectId = first(params.project);
  // Only things that look like a project id make it into the link.
  const href =
    projectId && /^[a-zA-Z0-9-]{1,64}$/.test(projectId) ? `/projects/${projectId}` : "/hangar";

  return (
    <>
      <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">
        {kind === "flight" ? "Maiden flight submitted" : "Design submitted"}
      </h1>
      <p className="mt-4 max-w-md text-lg text-hc-dark/80">
        It&apos;s in the queue. When a reviewer gets to it, their notes show up on your project page.
      </p>
      <Button href={href} variant="secondary" className="mt-10">
        Back to your aircraft
      </Button>
    </>
  );
}

import Link from "next/link";
import { buttonClass } from "@/components/ui/Button";

export default function NotFound() {
  return (
    <main className="blueprint flex min-h-svh flex-col items-center justify-center px-4 py-12 text-center text-hc-dark">
      <p className="font-mono text-sm text-hc-muted">404</p>
      <h1 className="mt-3 text-5xl font-bold tracking-tight sm:text-6xl">Where are we?</h1>
      <p className="mt-3 max-w-sm text-lg text-hc-dark/80">
        We can&apos;t find that page. It might not exist, or it might belong to someone else&apos;s
        project.
      </p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <Link href="/" className={buttonClass({ className: "rounded-md!" })}>
          Back to the runway
        </Link>
        <Link href="/hangar" className={buttonClass({ variant: "secondary", className: "rounded-md!" })}>
          Hangar
        </Link>
      </div>
    </main>
  );
}

import Link from "next/link";
import { ArtSlot } from "@/components/ui/ArtSlot";

const action =
  "rounded-xl px-5 py-2.5 font-bold transition-[background-color,transform] active:scale-[0.98]";

export default function NotFound() {
  return (
    <main className="sky flex min-h-svh flex-col items-center justify-center px-4 py-12 text-center">
      <ArtSlot name="lost.webp" ratio="1/1" className="max-w-[220px]" />
      <h1 className="mt-6 text-5xl font-bold tracking-tight text-white [text-shadow:0_3px_0_rgba(236,55,80,0.55)] sm:text-6xl">
        Where are we?
      </h1>
      <p className="mt-3 max-w-sm text-lg text-white [text-shadow:0_1px_4px_rgba(23,23,29,0.35)]">
        We can&apos;t find that page. It might not exist, or it might belong to someone else&apos;s
        project.
      </p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <Link href="/" className={`${action} bg-hc-red text-white hover:bg-hc-red/90`}>
          Back to the runway
        </Link>
        <Link href="/hangar" className={`${action} bg-white text-hc-dark hover:bg-mist`}>
          Hangar
        </Link>
      </div>
    </main>
  );
}

import { cx } from "@/components/ui/cx";

// Picking a version of an item: buttons on its card, links on the order page.

export const OPTION_ROW = "mt-3 flex gap-1.5";

export const optionClass = (chosen: boolean) =>
  cx(
    "flex h-8 flex-1 items-center justify-center rounded-lg border px-3 text-sm font-medium transition-colors",
    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-hc-blue/40",
    chosen ? "border-hc-dark bg-hc-dark text-white" : "border-line bg-white text-hc-dark hover:bg-mist",
  );

import type { ReactNode } from "react";

/** A hand-drawn red underline for one highlighted word. */
export function Squiggle({ children }: { children: ReactNode }) {
  return (
    <span className="relative inline-block whitespace-nowrap">
      {children}
      <svg
        aria-hidden="true"
        viewBox="0 0 120 14"
        preserveAspectRatio="none"
        className="absolute -bottom-2 left-0 h-3 w-full overflow-visible"
      >
        <path
          d="M3 9C13 2 23 2 33 8S53 14 63 8 83 2 93 8 110 13 117 6"
          fill="none"
          stroke="#ec3750"
          strokeWidth="3"
          strokeLinecap="round"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
    </span>
  );
}

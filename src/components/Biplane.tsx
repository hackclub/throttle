import { cx } from "@/components/ui/cx";

/**
 * The size both frames were drawn at, with the same framing; only the propeller
 * differs. The files are smaller copies, since the plane never shows wider than 180px.
 */
export const BIPLANE_W = 1537;
export const BIPLANE_H = 1085;

/**
 * The two propeller frames stacked at the same spot. CSS (.prop-frame in
 * globals.css) flips between them every 70ms; with reduced motion only
 * frame A shows. Use inside an <svg>.
 */
export function BiplaneFrames({
  x,
  y,
  width,
  height,
}: {
  x: number;
  y: number;
  width: number;
  height: number;
}) {
  return (
    <>
      <image
        className="prop-frame prop-frame-a"
        href="/art/biplane-prop-a.webp"
        x={x}
        y={y}
        width={width}
        height={height}
      />
      <image
        className="prop-frame prop-frame-b"
        href="/art/biplane-prop-b.webp"
        x={x}
        y={y}
        width={width}
        height={height}
      />
    </>
  );
}

/** Small standalone biplane with a spinning prop, cropped to the plane (nav logo). */
export function BiplaneMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="130 190 1160 720"
      className={cx("aspect-[1160/720] w-auto overflow-visible", className ?? "h-7")}
      aria-hidden="true"
      focusable="false"
    >
      <BiplaneFrames x={0} y={0} width={BIPLANE_W} height={BIPLANE_H} />
    </svg>
  );
}

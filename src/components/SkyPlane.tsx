"use client";

import { useEffect, useRef } from "react";
import { BIPLANE_H, BIPLANE_W, BiplaneFrames } from "@/components/Biplane";

// The biplane frames are 1537×1085.
const PLANE_W = 180;
const PLANE_H = (PLANE_W * BIPLANE_H) / BIPLANE_W;

/** Red biplane flying across the sky on a swooping sine path. */
export default function SkyPlane() {
  const svgRef = useRef<SVGSVGElement>(null);
  const planeRef = useRef<SVGGElement>(null);

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let raf = 0;
    let last = performance.now();
    let x = Number.NaN;

    const tick = (now: number) => {
      const W = svg.clientWidth;
      const H = svg.clientHeight;
      const small = W < 640;
      const scale = small ? 0.6 : 0.95;
      const A = small ? 26 : 46; // swoop height
      const lambda = Math.max(small ? 360 : 560, W * 0.6); // swoop length
      const baseY = H * (small ? 0.13 : 0.15);
      const X0 = -140;
      const X1 = W + 140;
      const speed = Math.max(90, W / 11);

      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (Number.isNaN(x)) x = reduce ? W * 0.62 : X0 + (X1 - X0) * 0.35;
      if (!reduce) {
        x += speed * dt;
        if (x > X1) x = X0;
      }

      const k = (2 * Math.PI) / lambda;
      const ang = Math.atan(A * k * Math.cos(k * x));
      const py = baseY + A * Math.sin(k * x);

      planeRef.current?.setAttribute(
        "transform",
        `translate(${x} ${py}) rotate(${(ang * 180) / Math.PI}) scale(${scale})`,
      );

      if (!reduce) raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  return (
    <svg
      ref={svgRef}
      className="pointer-events-none absolute inset-0 z-[5] h-full w-full"
      aria-hidden="true"
    >
      {/* biplane art (two prop frames), facing right, centred on the origin */}
      <g ref={planeRef} transform="translate(-400 -400)">
        <BiplaneFrames x={-PLANE_W / 2} y={-PLANE_H / 2} width={PLANE_W} height={PLANE_H} />
      </g>
    </svg>
  );
}

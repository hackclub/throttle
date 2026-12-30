"use client";

import { useCallback, useEffect, useRef, useState, type PointerEvent } from "react";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";

type Picture = { src: string; alt: string; link: HTMLAnchorElement };

/**
 * Full-screen viewer for the guide's pictures. They're plain links to the files
 * without JavaScript; this takes over clicks on the ones inside `target`.
 */
export function ImageViewer({ target }: { target: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  const opener = useRef<HTMLAnchorElement | null>(null);
  const [pictures, setPictures] = useState<Picture[]>([]);
  const [index, setIndex] = useState<number | null>(null);
  const [full, setFull] = useState(false);

  useEffect(() => {
    const root = document.getElementById(target);
    if (!root) return;
    const open = (e: MouseEvent) => {
      // Ctrl, cmd and shift clicks still open the file in a new tab.
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const link = (e.target as Element).closest<HTMLAnchorElement>("a[data-zoom]");
      if (!link) return;
      e.preventDefault();
      const all = Array.from(root.querySelectorAll<HTMLAnchorElement>("a[data-zoom]"), (a) => ({
        src: a.getAttribute("href")!,
        alt: a.querySelector("img")?.alt ?? "",
        link: a,
      }));
      opener.current = link;
      setPictures(all);
      setFull(false);
      setIndex(all.findIndex((p) => p.link === link));
    };
    root.addEventListener("click", open);
    return () => root.removeEventListener("click", open);
  }, [target]);

  const isOpen = index !== null;

  // Open the dialog and hold the page behind it still.
  useEffect(() => {
    const el = dialog.current;
    if (!isOpen || !el) return;
    const html = document.documentElement;
    const before = html.style.overflow;
    el.showModal();
    html.style.overflow = "hidden";
    return () => {
      html.style.overflow = before;
      el.close();
      opener.current?.focus({ preventScroll: true });
    };
  }, [isOpen]);

  const step = useCallback(
    (by: number) => {
      setFull(false);
      setIndex((i) => (i === null ? i : (i + by + pictures.length) % pictures.length));
    },
    [pictures.length],
  );

  // At full size, start in the middle of the picture.
  const center = () => {
    const box = stage.current;
    if (!box) return;
    box.scrollLeft = (box.scrollWidth - box.clientWidth) / 2;
    box.scrollTop = (box.scrollHeight - box.clientHeight) / 2;
  };
  useEffect(center, [full, index]);

  const picture = index === null ? undefined : pictures[index];

  // Touch pans by scrolling; a mouse needs to be able to drag.
  const press = (e: PointerEvent) => {
    drag.current = e.pointerType === "mouse" ? { x: e.clientX, y: e.clientY, moved: false } : null;
  };
  const move = (e: PointerEvent) => {
    const d = drag.current;
    if (!d || !(e.buttons & 1) || !full || !stage.current) return;
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    if (!d.moved && Math.abs(dx) + Math.abs(dy) < 5) return;
    stage.current.scrollLeft -= dx;
    stage.current.scrollTop -= dy;
    drag.current = { x: e.clientX, y: e.clientY, moved: true };
  };
  const click = () => {
    if (drag.current?.moved) drag.current = null;
    else setFull((f) => !f);
  };

  return (
    <dialog
      ref={dialog}
      aria-label="Picture viewer"
      onClose={() => setIndex(null)}
      onKeyDown={(e) => {
        if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
        e.preventDefault();
        step(e.key === "ArrowLeft" ? -1 : 1);
      }}
      className="m-0 h-dvh max-h-none w-screen max-w-none flex-col bg-mist p-0 text-hc-dark open:flex"
    >
      {picture && index !== null && (
        <>
          <div className="flex items-center gap-2 border-b border-line bg-white p-2">
            <Button variant="secondary" size="sm" aria-label="Previous picture" onClick={() => step(-1)}>
              <Icon name="chevron-left" />
            </Button>
            <span aria-live="polite" className="min-w-16 text-center font-mono text-sm">
              {index + 1} / {pictures.length}
            </span>
            <Button variant="secondary" size="sm" aria-label="Next picture" onClick={() => step(1)}>
              <Icon name="chevron-right" />
            </Button>
            <Button variant="secondary" size="sm" className="ml-auto" onClick={() => setFull((f) => !f)}>
              {full ? "Fit" : "Full size"}
            </Button>
            <Button variant="secondary" size="sm" aria-label="Close" onClick={() => setIndex(null)}>
              <Icon name="x" />
            </Button>
          </div>
          <div
            ref={stage}
            className={
              full
                ? "flex min-h-0 flex-1 overflow-auto overscroll-contain"
                : "relative min-h-0 flex-1 overflow-hidden"
            }
          >
            {/* The buttons above do the same from the keyboard. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              key={picture.src}
              src={picture.src}
              alt={picture.alt}
              draggable={false}
              onLoad={center}
              onPointerDown={press}
              onPointerMove={move}
              onClick={click}
              className={
                full
                  ? "m-auto max-w-none shrink-0 cursor-grab select-none active:cursor-grabbing"
                  : "absolute inset-0 h-full w-full cursor-zoom-in object-scale-down p-2"
              }
            />
          </div>
        </>
      )}
    </dialog>
  );
}

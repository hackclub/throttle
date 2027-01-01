"use client";

import { useRouter } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useTransition,
  type ReactNode,
} from "react";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";

type Done = {
  message: string;
  /** Puts it back, then opens `back`. */
  undo?: { action: (formData: FormData) => Promise<void>; orderId: string; back: string };
};

type Flash = {
  /** Says what just happened and moves to `next`. Focus follows. */
  done: (done: Done, next: string, focus: string) => void;
  /** The id of the heading that should take focus when it appears. */
  takeFocus: (id: string) => boolean;
};

const Context = createContext<Flash | null>(null);

export function useFlash(): Flash {
  const flash = useContext(Context);
  if (!flash) throw new Error("useFlash needs a FlashProvider");
  return flash;
}

/** Keeps the "done, undo" line on screen while the order under it changes. */
export function FlashProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [current, setCurrent] = useState<Done | null>(null);
  const [undoing, startUndo] = useTransition();
  const focusOn = useRef<string | null>(null);

  const takeFocus = useCallback((id: string) => {
    if (focusOn.current !== id) return false;
    focusOn.current = null;
    return true;
  }, []);
  const done = useCallback(
    (said: Done, next: string, focus: string) => {
      focusOn.current = focus;
      setCurrent(said);
      router.replace(next);
    },
    [router],
  );
  const value = useMemo(() => ({ done, takeFocus }), [done, takeFocus]);

  const undo = current?.undo;
  return (
    <Context value={value}>
      {children}
      <div role="status" className="pointer-events-none fixed inset-x-0 bottom-0 z-20 flex justify-center p-3">
        {current && (
          <div className="pointer-events-auto flex max-w-xl items-center gap-3 rounded-lg border border-line bg-mist py-2 pr-2 pl-4 text-sm shadow-lg">
            <Icon name="check" className="shrink-0 text-hc-green" />
            <p className="min-w-0 break-words">{current.message}</p>
            {undo && (
              <Button
                variant="secondary"
                size="sm"
                disabled={undoing}
                onClick={() =>
                  startUndo(async () => {
                    const data = new FormData();
                    data.set("orderId", undo.orderId);
                    await undo.action(data);
                    focusOn.current = undo.orderId;
                    setCurrent(null);
                    router.replace(undo.back);
                  })
                }
              >
                {undoing ? "Undoing…" : "Undo"}
              </Button>
            )}
            <button
              type="button"
              onClick={() => setCurrent(null)}
              aria-label="Dismiss"
              className="grid size-8 shrink-0 place-items-center rounded-md text-hc-muted hover:text-hc-dark focus-visible:ring-2 focus-visible:ring-hc-blue/60 focus-visible:outline-none"
            >
              <Icon name="x" />
            </button>
          </div>
        )}
      </div>
    </Context>
  );
}

/** A heading that takes focus when we've just moved here after finishing something. */
export function FocusHeading({
  id,
  as: Tag = "h2",
  className,
  children,
}: {
  id: string;
  as?: "h1" | "h2";
  className?: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLHeadingElement>(null);
  const { takeFocus } = useFlash();
  useEffect(() => {
    if (takeFocus(id)) ref.current?.focus();
  });
  return (
    <Tag ref={ref} tabIndex={-1} className={`${className ?? ""} scroll-mt-4 outline-none`}>
      {children}
    </Tag>
  );
}

"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

export type Viewer = { state: "loading" } | { state: "out" } | { state: "in"; fuel: number };

const LOADING: Viewer = { state: "loading" };
const ViewerContext = createContext<Viewer>(LOADING);
const SetViewerContext = createContext<(viewer: Viewer) => void>(() => {});

/**
 * Lets the whole shop be one static page. Only <ShopViewer> waits for the session,
 * so the items aren't rendered and sent again for every visitor.
 */
export function ShopViewerProvider({ children }: { children: ReactNode }) {
  const [viewer, setViewer] = useState<Viewer>(LOADING);
  return (
    <SetViewerContext value={setViewer}>
      <ViewerContext value={viewer}>{children}</ViewerContext>
    </SetViewerContext>
  );
}

/** Tells the shop who's looking. `fuel` is null when they're signed out. */
export function ShopViewer({ fuel }: { fuel: number | null }) {
  const setViewer = useContext(SetViewerContext);
  useEffect(() => {
    setViewer(fuel === null ? { state: "out" } : { state: "in", fuel });
  }, [fuel, setViewer]);
  return null;
}

export const useViewer = () => useContext(ViewerContext);

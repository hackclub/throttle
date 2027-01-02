"use client";

import { createContext, useContext, type ReactNode } from "react";
import type { ShopSection } from "@/lib/shop";

const SectionsContext = createContext<ShopSection[]>([]);

/** The shop as it is right now, so goals are looked up in what's on the shelves. */
export function ShopSectionsProvider({ sections, children }: { sections: ShopSection[]; children: ReactNode }) {
  return <SectionsContext value={sections}>{children}</SectionsContext>;
}

export const useShopSections = () => useContext(SectionsContext);

"use client";

import { useSyncExternalStore } from "react";
import { findShopItem, goalKey, type ShopItem } from "@/lib/shop";

// The goal lives in the browser, so it works signed out and needs no table.
const KEY = "throttle-shop-goal";
const listeners = new Set<() => void>();

function subscribe(onChange: () => void) {
  listeners.add(onChange);
  window.addEventListener("storage", onChange); // other tabs
  return () => {
    listeners.delete(onChange);
    window.removeEventListener("storage", onChange);
  };
}

function read(): string | null {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null; // storage blocked
  }
}

export function setGoal(item: ShopItem | null) {
  try {
    if (item) localStorage.setItem(KEY, goalKey(item));
    else localStorage.removeItem(KEY);
  } catch {
    // Storage blocked: the goal just isn't kept.
  }
  listeners.forEach((notify) => notify());
}

/** Forgets the goal if it's this item, at any size or version. */
export function clearGoal(itemKey: string) {
  const goal = findShopItem(read());
  if (goal && goal.id === findShopItem(itemKey)?.id) setGoal(null);
}

/** undefined until the browser has been asked, null when there is no goal. */
export function useGoal(): ShopItem | null | undefined {
  const key = useSyncExternalStore(subscribe, read, () => undefined);
  return key === undefined ? undefined : (findShopItem(key) ?? null);
}

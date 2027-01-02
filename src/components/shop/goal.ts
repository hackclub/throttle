"use client";

import { useSyncExternalStore } from "react";
import { findShopItem, goalKey, type ShopItem } from "@/lib/shop";
import { useShopSections } from "./sections";

// Goals live in the browser, so they work signed out and need no table. Saved as
// keys with commas between them, oldest first. One key is how a single goal was saved.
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

// Changes work on the saved keys, not on items, so a goal whose item is hidden
// isn't lost and comes back if the item does.
const savedKeys = (saved: string | null) => (saved ?? "").split(",").filter(Boolean);
const idOf = (key: string) => key.split(":")[0];

function save(keys: string[]) {
  try {
    if (keys.length) localStorage.setItem(KEY, keys.join(","));
    else localStorage.removeItem(KEY);
  } catch {
    // Storage blocked: the goals just aren't kept.
  }
  listeners.forEach((notify) => notify());
}

/** Adds a goal. If the item is one already, this changes its size or version. */
export function setGoal(item: ShopItem) {
  const keys = savedKeys(read());
  const at = keys.findIndex((key) => idOf(key) === item.id);
  save(at < 0 ? [...keys, goalKey(item)] : keys.with(at, goalKey(item)));
}

/** Forgets the goal for this item, at any size or version. */
export function clearGoal(itemKey: string) {
  const keys = savedKeys(read());
  const rest = keys.filter((key) => idOf(key) !== idOf(itemKey));
  if (rest.length < keys.length) save(rest);
}

/** The goals that are on the shelves. undefined until the browser has been asked. */
export function useGoals(): ShopItem[] | undefined {
  const sections = useShopSections();
  const saved = useSyncExternalStore(subscribe, read, () => undefined);
  return saved === undefined ? undefined : savedKeys(saved).flatMap((key) => findShopItem(sections, key) ?? []);
}

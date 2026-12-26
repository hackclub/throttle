"use client";

import { useSyncExternalStore } from "react";
import { findShopItem, goalKey, type ShopItem } from "@/lib/shop";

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

function parse(saved: string | null): ShopItem[] {
  return (saved ?? "").split(",").flatMap((key) => findShopItem(key) ?? []);
}

function save(goals: ShopItem[]) {
  try {
    if (goals.length) localStorage.setItem(KEY, goals.map(goalKey).join(","));
    else localStorage.removeItem(KEY);
  } catch {
    // Storage blocked: the goals just aren't kept.
  }
  listeners.forEach((notify) => notify());
}

/** Adds a goal. If the item is one already, this changes its size or version. */
export function setGoal(item: ShopItem) {
  const goals = parse(read());
  const at = goals.findIndex((goal) => goal.id === item.id);
  save(at < 0 ? [...goals, item] : goals.with(at, item));
}

/** Forgets the goal for this item, at any size or version. */
export function clearGoal(itemKey: string) {
  const id = findShopItem(itemKey)?.id;
  const goals = parse(read());
  if (goals.some((goal) => goal.id === id)) save(goals.filter((goal) => goal.id !== id));
}

/** undefined until the browser has been asked. */
export function useGoals(): ShopItem[] | undefined {
  const saved = useSyncExternalStore(subscribe, read, () => undefined);
  return saved === undefined ? undefined : parse(saved);
}

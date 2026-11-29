"use client";
import { useSyncExternalStore } from "react";
import type { Mode } from "./notes";

export type Theme = "light" | "charcoal" | "system";
export type Settings = {
  mode: Mode;
  translation: string;
  theme: Theme;
  textSize: "s" | "m" | "l";
  includePrayers: boolean;
  lastOpened?: string;
};

const KEY = "heed-settings";
const DEFAULTS: Settings = { mode: "guided", translation: "KJV", theme: "system", textSize: "m", includePrayers: false };
const listeners = new Set<() => void>();
let cache: Settings | null = null;

export function read(): Settings {
  if (cache) return cache;
  try {
    cache = { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) || "{}") };
  } catch {
    cache = DEFAULTS;
  }
  return cache!;
}

export function setSettings(patch: Partial<Settings>) {
  cache = { ...read(), ...patch };
  localStorage.setItem(KEY, JSON.stringify(cache));
  applyTheme(cache.theme, cache.textSize);
  listeners.forEach((l) => l());
}

export function applyTheme(theme: Theme, size: Settings["textSize"]) {
  document.documentElement.dataset.theme = theme;
  document.documentElement.dataset.size = size;
}

export const useSettings = () =>
  useSyncExternalStore(
    (l) => (listeners.add(l), () => listeners.delete(l)),
    read,
    () => DEFAULTS,
  );

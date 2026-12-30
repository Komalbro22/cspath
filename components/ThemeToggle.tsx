"use client";

import { useSyncExternalStore } from "react";
import { Moon, Sun } from "lucide-react";

type Scheme = "light" | "dark";
const THEME_EVENT = "cspath-theme-change";

function getSystemScheme(): Scheme {
  if (typeof window === "undefined") return "light";
  return window.matchMedia("(prefers-color-scheme: dark)").matches
    ? "dark"
    : "light";
}

function getStoredScheme(): Scheme | null {
  try {
    const val = localStorage.getItem("color-scheme");
    return val === "light" || val === "dark" ? val : null;
  } catch {
    return null;
  }
}

function applyScheme(stored: Scheme | null) {
  const meta = document.querySelector<HTMLMetaElement>(
    'meta[name="color-scheme"]'
  );
  if (stored) {
    if (meta) meta.content = stored;
    document.documentElement.dataset.theme = stored;
  } else {
    if (meta) meta.content = "light dark";
    delete document.documentElement.dataset.theme;
  }
}

function subscribe(callback: () => void) {
  const media = window.matchMedia("(prefers-color-scheme: dark)");
  const onStorage = (e: StorageEvent) => {
    if (e.key === "color-scheme") {
      applyScheme(getStoredScheme());
      callback();
    }
  };
  const onCustom = () => callback();
  const onMedia = () => {
    if (!getStoredScheme()) callback();
  };

  media.addEventListener("change", onMedia);
  window.addEventListener("storage", onStorage);
  window.addEventListener(THEME_EVENT, onCustom);
  return () => {
    media.removeEventListener("change", onMedia);
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(THEME_EVENT, onCustom);
  };
}

function getSnapshot(): Scheme | "ssr" {
  return getStoredScheme() ?? getSystemScheme();
}

function getServerSnapshot(): Scheme | "ssr" {
  return "ssr";
}

export function ThemeToggle() {
  const snapshot = useSyncExternalStore(
    subscribe,
    getSnapshot,
    getServerSnapshot
  );

  const handleToggle = () => {
    const current = getStoredScheme() ?? getSystemScheme();
    const target: Scheme = current === "dark" ? "light" : "dark";
    const system = getSystemScheme();

    try {
      if (target === system) {
        localStorage.removeItem("color-scheme");
        applyScheme(null);
      } else {
        localStorage.setItem("color-scheme", target);
        applyScheme(target);
      }
    } catch {
      applyScheme(target);
    }

    window.dispatchEvent(new Event(THEME_EVENT));
  };

  const label =
    snapshot === "dark"
      ? "Switch to light theme"
      : snapshot === "light"
      ? "Switch to dark theme"
      : "Toggle color theme";

  return (
    <button
      type="button"
      onClick={handleToggle}
      aria-label={label}
      title={label}
      className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-border bg-surface text-ink transition-colors hover:bg-surface-muted hover:border-border-strong cursor-pointer"
    >
      {snapshot === "dark" ? (
        <Sun className="h-[18px] w-[18px]" aria-hidden="true" />
      ) : snapshot === "light" ? (
        <Moon className="h-[18px] w-[18px]" aria-hidden="true" />
      ) : (
        <Moon className="h-[18px] w-[18px] opacity-0" aria-hidden="true" />
      )}
    </button>
  );
}

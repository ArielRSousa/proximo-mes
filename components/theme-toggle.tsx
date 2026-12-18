"use client";

import { useSyncExternalStore } from "react";
import { Moon, Sun } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  applyTheme,
  getStoredTheme,
  resolvedTheme,
  setTheme,
  THEME_KEY,
  type ThemeMode,
} from "@/lib/theme";

const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

function subscribe(onStore: () => void) {
  if (listeners.size === 0) applyTheme(getStoredTheme());
  listeners.add(onStore);
  const media = window.matchMedia("(prefers-color-scheme: dark)");
  const onMedia = () => {
    if (getStoredTheme() === "system") {
      applyTheme("system");
      emit();
    }
  };
  media.addEventListener("change", onMedia);
  const onStorage = (event: StorageEvent) => {
    if (event.key === THEME_KEY || event.key === null) {
      applyTheme(getStoredTheme());
      emit();
    }
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(onStore);
    media.removeEventListener("change", onMedia);
    window.removeEventListener("storage", onStorage);
  };
}

function getClientSnapshot(): ThemeMode {
  return getStoredTheme();
}

function getServerSnapshot(): ThemeMode {
  return "system";
}

function useThemeMode(): ThemeMode {
  return useSyncExternalStore(subscribe, getClientSnapshot, getServerSnapshot);
}

function useHydrated() {
  return useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
}

export function ThemeToggle() {
  const hydrated = useHydrated();
  const mode = useThemeMode();

  if (!hydrated) {
    return (
      <Button
        type="button"
        variant="outline"
        size="icon"
        aria-label="Alternar tema"
        className="size-11 rounded-full border-line bg-surface text-ink"
        disabled
      >
        <Sun className="size-4" aria-hidden />
      </Button>
    );
  }

  const resolved = resolvedTheme(mode);
  const next: ThemeMode = resolved === "dark" ? "light" : "dark";

  return (
    <Button
      type="button"
      variant="outline"
      size="icon"
      aria-label={resolved === "dark" ? "Usar tema claro" : "Usar tema escuro"}
      className="size-11 rounded-full border-line bg-surface text-ink hover:bg-mint"
      onClick={() => {
        setTheme(next);
        emit();
      }}
    >
      {resolved === "dark" ? <Sun className="size-4" aria-hidden /> : <Moon className="size-4" aria-hidden />}
    </Button>
  );
}

/** Tiny inline boot script — keeps first paint from flashing the wrong theme. */
export const themeBootScript = `(function(){try{var t=localStorage.getItem(${JSON.stringify(THEME_KEY)});var d=t==="dark"||(t!=="light"&&window.matchMedia("(prefers-color-scheme: dark)").matches);document.documentElement.classList.toggle("dark",d);document.documentElement.style.colorScheme=d?"dark":"light";}catch(e){}})();`;

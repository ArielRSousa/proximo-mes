export type ThemeMode = "light" | "dark" | "system";

export const THEME_KEY = "proximo-mes.theme";

export function getStoredTheme(): ThemeMode {
  try {
    const value = localStorage.getItem(THEME_KEY);
    if (value === "light" || value === "dark" || value === "system") return value;
  } catch {}
  return "system";
}

export function systemPrefersDark(): boolean {
  return window.matchMedia("(prefers-color-scheme: dark)").matches;
}

export function resolvedTheme(mode: ThemeMode): "light" | "dark" {
  if (mode === "system") return systemPrefersDark() ? "dark" : "light";
  return mode;
}

export function applyTheme(mode: ThemeMode): "light" | "dark" {
  const resolved = resolvedTheme(mode);
  document.documentElement.classList.toggle("dark", resolved === "dark");
  document.documentElement.style.colorScheme = resolved;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", resolved === "dark" ? "#0c1411" : "#1b4636");
  return resolved;
}

export function setTheme(mode: ThemeMode): "light" | "dark" {
  try {
    localStorage.setItem(THEME_KEY, mode);
  } catch {}
  return applyTheme(mode);
}

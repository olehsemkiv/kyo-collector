import {
  DEFAULT_THEME,
  THEME_STORAGE_KEY,
  isTheme,
  themeAttribute,
  type Theme,
} from "./theme-script";
import { THEME_COLOR_DARK, THEME_COLOR_LIGHT } from "./theme-colors";

const CHANGE_EVENT = "kyo-theme-change";

// Вибір у цій сесії, якщо localStorage недоступний (приватний режим):
// інакше ThemeController/ThemeSwitcher скидали б тему на типову.
let memoryTheme: Theme | null = null;

export function readStoredTheme(): Theme {
  try {
    const value = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (isTheme(value)) return value;
    return memoryTheme ?? DEFAULT_THEME;
  } catch {
    return memoryTheme ?? DEFAULT_THEME;
  }
}

export function applyTheme(theme: Theme) {
  const attr = themeAttribute(theme);
  const root = document.documentElement;
  if (attr) root.setAttribute("data-theme", attr);
  else root.removeAttribute("data-theme");
  syncThemeColor(attr);
}

/**
 * Колір рядка браузера. Next рендерить два `<meta name="theme-color">` з media
 * (prefers-color-scheme): це працює для "системи". При явному виборі обидва
 * отримують колір обраної теми, а для "системи" повертаються свої.
 */
export function syncThemeColor(attr: "light" | "dark" | undefined) {
  if (typeof document === "undefined" || typeof document.querySelectorAll !== "function") return;
  document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]').forEach((meta) => {
    const own = (meta.media ?? "").includes("dark") ? THEME_COLOR_DARK : THEME_COLOR_LIGHT;
    meta.content = attr ? (attr === "dark" ? THEME_COLOR_DARK : THEME_COLOR_LIGHT) : own;
  });
}

export function setTheme(theme: Theme) {
  memoryTheme = theme;
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // localStorage недоступний (приватний режим): тема діє до перезавантаження
  }
  applyTheme(theme);
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

/** Для useSyncExternalStore: зміни в цій вкладці й в інших (подія storage). */
export function subscribeTheme(onChange: () => void) {
  const onStorage = (e: StorageEvent) => {
    if (e.key === null || e.key === THEME_STORAGE_KEY) onChange();
  };
  window.addEventListener(CHANGE_EVENT, onChange);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(CHANGE_EVENT, onChange);
    window.removeEventListener("storage", onStorage);
  };
}

export function getServerTheme(): Theme {
  return DEFAULT_THEME;
}

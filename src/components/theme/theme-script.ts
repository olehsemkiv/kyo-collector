import { THEME_COLOR_DARK, THEME_COLOR_LIGHT } from "./theme-colors";

export type Theme = "light" | "dark" | "system";

export const THEME_STORAGE_KEY = "kyo-theme";

/** Тема, коли користувач ще нічого не обирав: за системою (рішення користувача). */
export const DEFAULT_THEME: Theme = "system";

export function isTheme(value: unknown): value is Theme {
  return value === "light" || value === "dark" || value === "system";
}

/** Значення атрибута data-theme на <html> для теми ("system" = без атрибута). */
export function themeAttribute(theme: Theme): "light" | "dark" | undefined {
  return theme === "system" ? undefined : theme;
}

/**
 * Інлайн-скрипт для <head>: виконується під час парсингу, до першого малювання.
 * Явний вибір ставить data-theme; "system" знімає атрибут (тоді CSS
 * color-scheme: light dark сам іде за ОС); відсутнє/некоректне значення = тема за
 * замовчуванням. При явному виборі одразу ставить колір обох <meta name="theme-color"> (якщо вони вже є в DOM; інакше це зробить ThemeController). Зламаний localStorage не кидає.
 */
export const THEME_SCRIPT = `(function(){try{var t=localStorage.getItem(${JSON.stringify(
  THEME_STORAGE_KEY,
)});if(t!=="light"&&t!=="dark"&&t!=="system")t=${JSON.stringify(
  DEFAULT_THEME,
)};var e=document.documentElement;if(t==="system")e.removeAttribute("data-theme");else{e.setAttribute("data-theme",t);try{var c=t==="dark"?${JSON.stringify(
  THEME_COLOR_DARK,
)}:${JSON.stringify(
  THEME_COLOR_LIGHT,
)};document.querySelectorAll('meta[name="theme-color"]').forEach(function(m){m.setAttribute("content",c)})}catch(_){}}}catch(_){}})()`;

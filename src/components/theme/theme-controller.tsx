"use client";

import { useLayoutEffect } from "react";
import { THEME_STORAGE_KEY } from "./theme-script";
import { applyTheme, readStoredTheme } from "./theme-store";

/**
 * Повторно застосовує збережену тему разом із кольором рядка браузера (у dev Strict Mode
 * скидає атрибути <html> при ремаунті) і синхронізує тему між вкладками через подію storage.
 */
export function ThemeController() {
  useLayoutEffect(() => {
    applyTheme(readStoredTheme());
    const onStorage = (e: StorageEvent) => {
      if (e.key === null || e.key === THEME_STORAGE_KEY) applyTheme(readStoredTheme());
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);
  return null;
}

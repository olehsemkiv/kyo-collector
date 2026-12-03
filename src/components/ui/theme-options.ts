import type { Theme } from "@/components/theme/theme-script";

/** Варіанти теми (окремо від клієнтського ThemeSwitcher, щоб імпортувати й на сервері). */
export const THEME_OPTIONS: { value: Theme; label: string }[] = [
  { value: "system", label: "Як у системі" },
  { value: "light", label: "Світла" },
  { value: "dark", label: "Темна" },
];

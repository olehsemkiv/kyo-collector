import { Monitor, Moon, Sun, type LucideIcon } from "lucide-react";
import type { Theme } from "@/components/theme/theme-script";
import { MenuDisclosure } from "@/components/ui/menu-disclosure";
import { ThemeSwitcher } from "@/components/ui/theme-switcher";
import { THEME_OPTIONS } from "@/components/ui/theme-options";

const ICONS: Record<Theme, LucideIcon> = { system: Monitor, light: Sun, dark: Moon };

/**
 * Кнопка сайдбару: іконка поточної теми + поповер з вибором.
 * Рендерить усі три варіанти (іконка + sr-only назва), видимий лише той, що
 * відповідає `html[data-theme]` (CSS `theme-on`): без стрибка після гідратації.
 * Доступна назва — «Тема оформлення: <поточна>» з видимого варіанта.
 */
export function SidebarThemeMenu() {
  return (
    <MenuDisclosure
      summaryClassName="size-10 rounded-full text-subtle hover:bg-surface-2 hover:text-fg"
      panelClassName="bottom-0 left-full ml-3 w-52"
      summary={THEME_OPTIONS.map(({ value, label }) => {
        const Icon = ICONS[value];
        return (
          <span key={value} data-value={value} className="hidden items-center justify-center theme-on:inline-flex">
            <Icon size={20} strokeWidth={1.75} aria-hidden="true" />
            <span className="sr-only">Тема оформлення: {label}</span>
          </span>
        );
      })}
    >
      <ThemeSwitcher variant="list" />
    </MenuDisclosure>
  );
}

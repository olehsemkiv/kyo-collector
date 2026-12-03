"use client";

import { useRef, useSyncExternalStore } from "react";
import { Check, Monitor, Moon, Sun, type LucideIcon } from "lucide-react";
import type { Theme } from "@/components/theme/theme-script";
import { getServerTheme, readStoredTheme, setTheme, subscribeTheme } from "@/components/theme/theme-store";
import { cn } from "./cn";
import { THEME_OPTIONS } from "./theme-options";

const ICONS: Record<Theme, LucideIcon> = { system: Monitor, light: Sun, "dark": Moon };

/** Радіогрупа вибору теми (стрілки клавіатури, roving tabindex). */
export function ThemeSwitcher({
  className,
  variant = "segmented",
}: {
  className?: string;
  /** segmented — пілюля з трьома кнопками (Налаштування); list — вертикальний список (меню). */
  variant?: "segmented" | "list";
}) {
  const theme = useSyncExternalStore(subscribeTheme, readStoredTheme, getServerTheme);
  const groupRef = useRef<HTMLDivElement>(null);

  function onKeyDown(e: React.KeyboardEvent, index: number) {
    let next: number;
    if (e.key === "ArrowRight" || e.key === "ArrowDown") next = (index + 1) % THEME_OPTIONS.length;
    else if (e.key === "ArrowLeft" || e.key === "ArrowUp") next = (index - 1 + THEME_OPTIONS.length) % THEME_OPTIONS.length;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = THEME_OPTIONS.length - 1;
    else return;
    e.preventDefault();
    setTheme(THEME_OPTIONS[next].value);
    groupRef.current?.querySelectorAll<HTMLElement>('[role="radio"]')[next]?.focus();
  }

  return (
    <div
      ref={groupRef}
      role="radiogroup"
      aria-label="Вибір теми"
      className={cn(
        variant === "list"
          ? "flex flex-col gap-0.5"
          : "inline-flex flex-wrap gap-1 rounded-full border border-line bg-surface-2 p-1",
        className,
      )}
    >
      {THEME_OPTIONS.map(({ value, label }, i) => {
        const Icon = ICONS[value];
        const checked = theme === value; // aria-checked; візуальний стан — CSS theme-on (без стрибка до гідратації)
        return (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={checked}
            tabIndex={checked ? 0 : -1}
            onClick={() => setTheme(value)}
            onKeyDown={(e) => onKeyDown(e, i)}
            data-value={value}
            className={cn(
              "interactive focus-visible:focus-ring",
              variant === "list"
                ? "flex w-full items-center gap-2.5 rounded-control px-3 py-2 text-left text-sm text-muted hover:bg-surface-2 hover:text-fg theme-on:bg-accent-soft theme-on:text-accent-ink"
                : "inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-[13px] font-medium text-muted hover:text-fg theme-on:bg-accent theme-on:text-on-accent",
            )}
          >
            <Icon size={16} strokeWidth={1.75} aria-hidden="true" />
            {label}
            {variant === "list" ? (
              <Check
                size={16}
                strokeWidth={2}
                aria-hidden="true"
                data-value={value}
                className="ml-auto hidden theme-on:block"
              />
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

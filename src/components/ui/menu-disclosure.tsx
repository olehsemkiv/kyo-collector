"use client";

import { useEffect, useRef } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { cn } from "./cn";

/**
 * Випадне меню на `<details>`: працює без JS. Закривається після переходу (зміна шляху
 * або параметрів), по Escape (фокус повертається на кнопку), по кліку й фокусу поза меню.
 * Закриття — зняттям `open`, без перемонтування, тож стан дітей не скидається.
 */
export function MenuDisclosure({
  summary,
  label,
  className,
  summaryClassName,
  panelClassName,
  children,
}: {
  summary: React.ReactNode;
  /** Доступна назва кнопки (summary). Без неї назва береться з вмісту (напр. sr-only текст). */
  label?: string;
  className?: string;
  summaryClassName?: string;
  panelClassName?: string;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDetailsElement>(null);
  const pathname = usePathname();
  const search = useSearchParams().toString();

  useEffect(() => {
    if (ref.current) ref.current.open = false;
  }, [pathname, search]);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const onPointerDown = (e: PointerEvent) => {
      if (el.open && e.target instanceof Node && !el.contains(e.target)) el.open = false;
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented || !el.open) return;
      // Закриваємо лише меню, у якому фокус (або будь-яке відкрите, якщо фокус ні в якому).
      const active = document.activeElement;
      const focusInside = active instanceof Node && el.contains(active);
      const focusInOther =
        active instanceof Element && !focusInside && active.closest("details[open]") !== null;
      if (!focusInside && focusInOther) return;
      el.open = false;
      if (focusInside) el.querySelector("summary")?.focus();
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, []);

  function onBlur(e: React.FocusEvent<HTMLDetailsElement>) {
    const next = e.relatedTarget;
    // relatedTarget === null (клік по нефокусованому місцю) обробляє pointerdown.
    if (next instanceof Node && !e.currentTarget.contains(next)) e.currentTarget.open = false;
  }

  return (
    <details ref={ref} onBlur={onBlur} className={cn("group/menu relative", className)}>
      <summary
        aria-label={label}
        className={cn(
          "flex cursor-pointer list-none items-center justify-center interactive focus-visible:focus-ring [&::-webkit-details-marker]:hidden",
          summaryClassName,
        )}
      >
        {summary}
      </summary>
      <div
        className={cn(
          "absolute z-50 rounded-panel border border-line bg-surface p-2 shadow-pop",
          panelClassName,
        )}
      >
        {children}
      </div>
    </details>
  );
}

/** Рядок меню (посилання або кнопка) в єдиному стилі. */
export const menuItemClasses =
  "flex w-full items-center gap-2.5 rounded-control px-3 py-2 text-left text-sm text-muted interactive hover:bg-surface-2 hover:text-fg focus-visible:focus-ring";

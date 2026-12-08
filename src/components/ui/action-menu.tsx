"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { LucideIcon } from "lucide-react";
import { cn } from "./cn";
import { nextMenuIndex } from "./action-menu-logic";
import { menuItemClasses } from "./menu-disclosure";
import { placePopover } from "./popover-position";
import { shouldIgnoreTriggerClick } from "./select-menu-logic";

export type ActionMenuItem = {
  key: string;
  label: string;
  icon?: LucideIcon;
  /** Колір іконки (токен `text-*-ink`). */
  iconClassName?: string;
  onSelect: () => void;
};

const MIN_WIDTH = 176; // 11rem
const DEFAULT_HEIGHT = 140;

/**
 * Загальна кнопка з меню (WAI-ARIA «menu button»): тригер і `popover="auto"` у top layer
 * (не обрізається `overflow` батьків). Без бізнес-логіки: пункти лише викликають `onSelect`.
 * Клавіатура: Enter/Space/ArrowDown відкривають з фокусом на першому пункті, ArrowUp — на останньому;
 * у меню стрілки ходять по колу, Home/End — на межі, Tab закриває, Escape закриває браузер.
 */
export function ActionMenu({
  id,
  label,
  menuLabel,
  heading,
  items,
  align = "start",
  disabled = false,
  triggerClassName,
  children,
}: {
  id: string;
  /** Доступне ім'я тригера. */
  label: string;
  /** Доступне ім'я меню. */
  menuLabel: string;
  /** Видимий підпис над пунктами. */
  heading?: string;
  items: ActionMenuItem[];
  align?: "start" | "end";
  /** `aria-disabled`: фокус не губиться, відкриття заблоковане. */
  disabled?: boolean;
  triggerClassName?: string;
  /** Вміст тригера (іконка). */
  children: React.ReactNode;
}) {
  const panelId = `${id}-menu`;
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const closedAtRef = useRef<number | null>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);

  const place = useCallback(() => {
    const trigger = triggerRef.current;
    const panel = panelRef.current;
    if (!trigger || !panel) return;
    const rect = trigger.getBoundingClientRect();
    const viewport = { width: window.innerWidth, height: window.innerHeight };
    panel.style.width = `${Math.min(MIN_WIDTH, viewport.width - 16)}px`;
    const natural = panel.offsetHeight || DEFAULT_HEIGHT;
    const p = placePopover(rect, viewport, natural, MIN_WIDTH, align);
    if (p.side === "top") {
      panel.style.top = "auto";
      panel.style.bottom = `${p.bottom}px`;
    } else {
      panel.style.top = `${p.top}px`;
      panel.style.bottom = "auto";
    }
    panel.style.left = `${p.left}px`;
    panel.style.width = `${p.width}px`;
    panel.style.maxHeight = `${p.maxHeight}px`;
  }, [align]);

  function focusItem(index: number) {
    const els = panelRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]');
    els?.[index]?.focus({ preventScroll: true });
  }

  function openMenu(which: "first" | "last") {
    const panel = panelRef.current;
    if (!panel || disabled || items.length === 0) return;
    const index = which === "last" ? items.length - 1 : 0;
    setActive(index);
    if (!panel.matches(":popover-open")) panel.showPopover();
    place();
    focusItem(index);
  }

  function closeMenu() {
    const panel = panelRef.current;
    if (panel?.matches(":popover-open")) panel.hidePopover();
  }

  // Поки відкрито: перерахунок позиції при прокрутці (будь-якої, у т. ч. всередині панелей) і зміні розміру.
  useEffect(() => {
    if (!open) return;
    let raf = 0;
    const schedule = (e?: Event) => {
      if (e?.target instanceof Node && panelRef.current?.contains(e.target)) return;
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(place);
    };
    window.addEventListener("scroll", schedule, true);
    window.addEventListener("resize", schedule);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("scroll", schedule, true);
      window.removeEventListener("resize", schedule);
    };
  }, [open, place]);

  function onToggle(e: React.ToggleEvent<HTMLDivElement>) {
    const isOpen = e.newState === "open";
    setOpen(isOpen);
    if (isOpen) return;
    closedAtRef.current = e.timeStamp;
    // Фокус повертається на тригер, якщо він нікуди не пішов (Escape, світле закриття).
    const a = document.activeElement;
    if (!a || a === document.body || panelRef.current?.contains(a)) triggerRef.current?.focus();
  }

  function onTriggerClick(e: React.MouseEvent<HTMLButtonElement>) {
    if (disabled) return;
    if (shouldIgnoreTriggerClick(closedAtRef.current, e.timeStamp)) {
      closedAtRef.current = null;
      return;
    }
    openMenu("first");
  }

  function onTriggerKeyDown(e: React.KeyboardEvent<HTMLButtonElement>) {
    if (disabled) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      openMenu(e.key === "ArrowUp" ? "last" : "first");
    }
  }

  function onMenuKeyDown(e: React.KeyboardEvent<HTMLDivElement>) {
    const k = e.key;
    if (k === "ArrowDown" || k === "ArrowUp" || k === "Home" || k === "End") {
      e.preventDefault();
      const els = panelRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]');
      const current = els ? Array.from(els).findIndex((el) => el === document.activeElement) : -1;
      const next = nextMenuIndex(k, current, items.length);
      setActive(next);
      focusItem(next);
    } else if (k === "Tab") {
      closeMenu();
    }
  }

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        id={id}
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={panelId}
        aria-disabled={disabled || undefined}
        onClick={onTriggerClick}
        onKeyDown={onTriggerKeyDown}
        className={triggerClassName}
      >
        {children}
      </button>
      <div
        ref={panelRef}
        id={panelId}
        popover="auto"
        role="menu"
        aria-label={menuLabel}
        onToggle={onToggle}
        onKeyDown={onMenuKeyDown}
        className={cn(
          // display лише для відкритого: інакше author-стиль перебив би UA-правило [popover]:not(:popover-open)
          "m-0 inset-auto min-w-44 overflow-hidden rounded-panel border border-line bg-surface p-1.5 text-fg shadow-pop [&:popover-open]:flex [&:popover-open]:flex-col",
        )}
      >
        {heading && (
          <p aria-hidden="true" className="px-3 pb-1 pt-1 text-[12px] font-medium text-subtle">
            {heading}
          </p>
        )}
        {items.map((item, i) => {
          const Icon = item.icon;
          return (
            <button
              key={item.key}
              type="button"
              role="menuitem"
              tabIndex={i === active ? 0 : -1}
              onClick={() => {
                closeMenu();
                item.onSelect();
              }}
              className={menuItemClasses}
            >
              {Icon && (
                <Icon size={16} strokeWidth={1.75} aria-hidden="true" className={cn("shrink-0", item.iconClassName)} />
              )}
              {item.label}
            </button>
          );
        })}
      </div>
    </>
  );
}

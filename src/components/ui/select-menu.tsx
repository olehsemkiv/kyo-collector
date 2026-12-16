"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, Layers, Search } from "lucide-react";
import { CatalogImage } from "@/components/catalog-image";
import { Button } from "./button";
import { cn } from "./cn";
import { inputClasses, selectTriggerClasses } from "./form-controls";
import { placePopover } from "./popover-position";
import {
  filterOptions,
  groupOptions,
  moveActive,
  isResetAllKey,
  sameSelection,
  shouldIgnoreTriggerClick,
  spaceExtendsBuffer,
  summaryText,
  toggleValue,
  typeahead,
  type SelectOption,
  type SelectSection,
} from "./select-menu-logic";

export type { SelectOption, SelectSection } from "./select-menu-logic";

const SEARCH_THRESHOLD = 8;
const DESKTOP_QUERY = "(min-width: 48rem)";
const MAX_PANEL_HEIGHT = 384;
const MIN_PANEL_WIDTH = 288;
const TYPEAHEAD_RESET_MS = 500;

type Props = {
  /** `id` тригера (на нього повертається фокус; `label htmlFor` вказує сюди). */
  id: string;
  /** Ім'я hidden-полів: по одному `<input type="hidden">` на кожне закомічене значення. */
  name: string;
  /** `id` видимого підпису поля. */
  labelId: string;
  /** Текст підпису (заголовок нижнього аркуша на телефоні). */
  label: string;
  options: SelectOption[];
  /** Заголовки секцій (гурти), коли їх ≥ 2. */
  sections?: SelectSection[];
  multiple: boolean;
  /** Закомічені значення (для одиночного — масив з 0–1 елемента). */
  value: string[];
  placeholder: string;
  disabled?: boolean;
  disabledText?: string;
  /** Типово: опцій більше 8. */
  searchable?: boolean;
  searchPlaceholder?: string;
  /** Мульти: при закритті, якщо вибір змінився. Одиночний: одразу при виборі. */
  onCommit: (values: string[]) => void;
  /** Лише для розмітки в тестах / початкового відкриття. */
  defaultOpen?: boolean;
  /** Триває перехід, ініційований цим полем (приглушення). */
  busy?: boolean;
  /** Поле з помилкою валідації (`aria-invalid` на тригері). */
  invalid?: boolean;
  /** `id` елемента з текстом помилки (`aria-describedby` на тригері). */
  describedBy?: string;
  /** Мульти: не більше стільки вибраних; на ліміті невибрані опції вимкнені. */
  maxSelected?: number;
};

/**
 * Власний select (одиночний або мультиселект) за патерном WAI-ARIA «select-only combobox»:
 * кнопка-тригер і список у `popover="auto"` (top layer: не обрізається `overflow` батьків, світло-закриття
 * й Escape дає браузер). Фокус лишається на тригері-полі пошуку або списку; активна опція —
 * `aria-activedescendant`. На вузьких екранах — нижній аркуш.
 */
export function SelectMenu({
  id,
  name,
  labelId,
  label,
  options,
  sections,
  multiple,
  value,
  placeholder,
  disabled = false,
  disabledText,
  searchable,
  searchPlaceholder = "Пошук…",
  onCommit,
  defaultOpen = false,
  busy = false,
  invalid = false,
  describedBy,
  maxSelected,
}: Props) {
  const listboxId = `${id}-listbox`;
  const panelId = `${id}-panel`;
  const hintId = `${id}-hint`;
  const optionId = (i: number) => `${id}-opt-${i}`;
  const isSearchable = searchable ?? options.length > SEARCH_THRESHOLD;

  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const draftRef = useRef<string[]>(value);
  const closedAtRef = useRef<number | null>(null);
  const typeBuffer = useRef<{ text: string; timer: ReturnType<typeof setTimeout> | null }>({
    text: "",
    timer: null,
  });

  const [open, setOpen] = useState(defaultOpen);
  const [draft, setDraftState] = useState<string[]>(value);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(-1);
  // Після закриття тригер показує щойно закомічений вибір, поки не прийшли нові `value` (без блимання старого).
  const [pending, setPending] = useState<{ values: string[]; base: string[] } | null>(null);

  const setDraft = (next: string[]) => {
    draftRef.current = next;
    setDraftState(next);
  };

  const visible = useMemo(() => filterOptions(options, query), [options, query]);
  const grouped = useMemo(() => groupOptions(visible, sections), [visible, sections]);
  const flat = grouped.flat;
  const activeIndex = active >= flat.length ? flat.length - 1 : active;

  const shown = pending && busy && sameSelection(value, pending.base) ? pending.values : value;
  const selectedLabels = options.filter((o) => shown.includes(o.value)).map((o) => o.label);
  const triggerText = disabled && disabledText ? disabledText : summaryText(selectedLabels, { placeholder });

  const place = useCallback(() => {
    const trigger = triggerRef.current;
    const panel = panelRef.current;
    if (!trigger || !panel) return;
    if (!window.matchMedia(DESKTOP_QUERY).matches) {
      // Нижній аркуш: позицію задають CSS-класи.
      panel.style.top = "";
      panel.style.bottom = "";
      panel.style.left = "";
      panel.style.width = "";
      panel.style.maxHeight = "";
      return;
    }
    const rect = trigger.getBoundingClientRect();
    const viewport = { width: window.innerWidth, height: window.innerHeight };
    const width = Math.min(Math.max(rect.width, MIN_PANEL_WIDTH), viewport.width - 16);
    panel.style.width = `${width}px`;
    panel.style.maxHeight = "";
    const natural = Math.min(panel.offsetHeight, MAX_PANEL_HEIGHT);
    const p = placePopover(rect, viewport, natural, MIN_PANEL_WIDTH);
    // Угору панель прив'язана нижнім краєм: при пошуку (зміні висоти) вона не «відлітає».
    if (p.side === "top") {
      panel.style.top = "auto";
      panel.style.bottom = `${p.bottom}px`;
    } else {
      panel.style.top = `${p.top}px`;
      panel.style.bottom = "auto";
    }
    panel.style.left = `${p.left}px`;
    panel.style.width = `${p.width}px`;
    panel.style.maxHeight = `${Math.min(p.maxHeight, MAX_PANEL_HEIGHT)}px`;
  }, []);

  const openMenu = useCallback(
    (which: "selected" | "last" = "selected") => {
      const panel = panelRef.current;
      if (!panel || disabled) return;
      const all = groupOptions(options, sections).flat;
      const firstSelected = all.findIndex((o) => value.includes(o.value));
      setDraft(value);
      setQuery("");
      setActive(which === "last" ? all.length - 1 : firstSelected >= 0 ? firstSelected : all.length > 0 ? 0 : -1);
      if (!panel.matches(":popover-open")) panel.showPopover();
      place();
      (inputRef.current ?? listRef.current)?.focus({ preventScroll: true });
    },
    [disabled, options, sections, value, place],
  );

  // Для розмітки в тестах і початкового відкриття.
  useEffect(() => {
    if (defaultOpen) openMenu();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Поки відкрито: перерахунок позиції при прокрутці сторінки (але не самого списку) і зміні розміру вікна.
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

  useEffect(() => {
    if (open && activeIndex >= 0) {
      document.getElementById(optionId(activeIndex))?.scrollIntoView({ block: "nearest" });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, activeIndex]);

  useEffect(() => {
    const buf = typeBuffer.current;
    return () => {
      if (buf.timer) clearTimeout(buf.timer);
    };
  }, []);

  function closeMenu() {
    const panel = panelRef.current;
    if (panel?.matches(":popover-open")) panel.hidePopover();
  }

  function onToggle(e: React.ToggleEvent<HTMLDivElement>) {
    const isOpen = e.newState === "open";
    setOpen(isOpen);
    if (isOpen) return;
    closedAtRef.current = performance.now();
    setQuery("");
    const chosen = draftRef.current;
    if (!sameSelection(chosen, value)) {
      setPending({ values: chosen, base: value });
      onCommit(chosen);
    }
    // Фокус повертається на тригер, якщо він нікуди не пішов (Escape, «Готово», вибір в одиночному).
    const a = document.activeElement;
    if (!a || a === document.body || panelRef.current?.contains(a)) triggerRef.current?.focus();
  }

  function choose(index: number) {
    const option = flat[index];
    if (!option) return;
    if (multiple) {
      const cur = draftRef.current;
      if (maxSelected !== undefined && !cur.includes(option.value) && cur.length >= maxSelected) return;
      setDraft(toggleValue(cur, option.value));
    } else {
      setDraft([option.value]);
      closeMenu();
    }
  }

  function onTriggerClick() {
    // Клік по тригеру при відкритому списку спершу закриває його світлим закриттям: не відкриваємо знову.
    if (shouldIgnoreTriggerClick(closedAtRef.current, performance.now())) {
      closedAtRef.current = null;
      return;
    }
    openMenu("selected");
  }

  function onTriggerKeyDown(e: React.KeyboardEvent<HTMLButtonElement>) {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      openMenu(e.key === "ArrowUp" ? "last" : "selected");
    }
  }

  function onListKeyDown(e: React.KeyboardEvent<HTMLElement>) {
    const inInput = e.target === inputRef.current;
    const k = e.key;
    if (k === "ArrowDown" || k === "ArrowUp" || k === "PageDown" || k === "PageUp" || (!inInput && (k === "Home" || k === "End"))) {
      e.preventDefault();
      setActive(moveActive(k, activeIndex, flat.length));
    } else if (k === "Enter") {
      e.preventDefault(); // Enter у пошуку не сабмітить форму
      if (e.ctrlKey || e.metaKey) closeMenu();
      else if (activeIndex >= 0) choose(activeIndex);
    } else if (k === " " && !inInput && !(!isSearchable && spaceExtendsBuffer(typeBuffer.current.text))) {
      e.preventDefault();
      if (activeIndex >= 0) choose(activeIndex);
    } else if (k === "Tab") {
      // Закриваємо (і застосовуємо); браузер повертає фокус на тригер, і Tab іде далі від нього.
      closeMenu();
    } else if (multiple && isResetAllKey(k, { ctrl: e.ctrlKey || e.metaKey, query })) {
      e.preventDefault();
      setDraft([]);
    } else if (!isSearchable && k.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
      if (k === " ") e.preventDefault(); // не прокручувати список
      const buf = typeBuffer.current;
      if (buf.timer) clearTimeout(buf.timer);
      buf.text += k;
      buf.timer = setTimeout(() => {
        buf.text = "";
      }, TYPEAHEAD_RESET_MS);
      const hit = typeahead(buf.text, flat.map((o) => o.label), activeIndex);
      if (hit >= 0) setActive(hit);
    }
  }

  const count = draft.length;
  const limitReached = multiple && maxSelected !== undefined && count >= maxSelected;

  return (
    <div>
      {value.map((v) => (
        <input key={v} type="hidden" name={name} value={v} />
      ))}
      <button
        ref={triggerRef}
        type="button"
        id={id}
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listboxId}
        aria-labelledby={`${labelId} ${id}`}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        disabled={disabled}
        onClick={onTriggerClick}
        onKeyDown={onTriggerKeyDown}
        className={cn(selectTriggerClasses, busy && "opacity-70", value.length === 0 && !disabled && "text-muted")}
      >
        <span className="min-w-0 truncate">{triggerText}</span>
        <ChevronDown size={16} strokeWidth={1.75} aria-hidden="true" className="shrink-0 text-subtle" />
      </button>

      <div
        ref={panelRef}
        id={panelId}
        popover="auto"
        onToggle={onToggle}
        className={cn(
          // display лише для відкритого: інакше author-стиль перебив би UA-правило [popover]:not(:popover-open)
          "m-0 overflow-hidden rounded-panel border border-line bg-surface p-1.5 text-fg shadow-pop [&:popover-open]:flex [&:popover-open]:flex-col",
          "md:inset-auto md:max-h-96 md:min-w-72",
          "max-md:inset-x-0 max-md:top-auto max-md:bottom-0 max-md:max-h-[75dvh] max-md:w-full max-md:rounded-b-none max-md:pb-[max(0.75rem,env(safe-area-inset-bottom))] max-md:backdrop:bg-overlay",
        )}
      >
        <div className="px-2 pb-2 pt-1 text-sm font-medium text-fg md:hidden">{label}</div>
        {isSearchable && (
          <div className="relative mb-1.5">
            <Search
              size={16}
              strokeWidth={1.75}
              aria-hidden="true"
              className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-subtle"
            />
            <input
              ref={inputRef}
              type="text"
              role="combobox"
              aria-label={label}
              aria-autocomplete="list"
              aria-expanded={open}
              aria-controls={listboxId}
              aria-describedby={multiple ? hintId : undefined}
              aria-activedescendant={activeIndex >= 0 ? optionId(activeIndex) : undefined}
              autoComplete="off"
              spellCheck={false}
              placeholder={searchPlaceholder}
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setActive(0);
              }}
              onKeyDown={onListKeyDown}
              className={cn(inputClasses, "py-1.5 pl-8")}
            />
          </div>
        )}
        <ul
          ref={listRef}
          id={listboxId}
          role="listbox"
          aria-labelledby={labelId}
          aria-multiselectable={multiple ? true : undefined}
          aria-describedby={multiple ? hintId : undefined}
          aria-activedescendant={!isSearchable && activeIndex >= 0 ? optionId(activeIndex) : undefined}
          tabIndex={isSearchable ? -1 : 0}
          onKeyDown={isSearchable ? undefined : onListKeyDown}
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain rounded-control focus-visible:focus-ring"
        >
          {grouped.items.map((item) =>
            item.type === "option" ? (
              <OptionRow
                key={item.entry.option.value}
                optionId={optionId(item.entry.index)}
                entry={item.entry}
                selected={draft.includes(item.entry.option.value)}
                active={item.entry.index === activeIndex}
                disabled={limitReached && !draft.includes(item.entry.option.value)}
                multiple={multiple}
                onChoose={choose}
                onHover={setActive}
              />
            ) : (
              <li key={item.id} role="presentation">
                <ul role="group" aria-labelledby={`${id}-sec-${item.id}`}>
                  <li
                    role="presentation"
                    id={`${id}-sec-${item.id}`}
                    className="sticky top-0 z-10 bg-surface px-2.5 pb-1 pt-2 text-[12px] font-medium text-subtle"
                  >
                    {item.label}
                  </li>
                  {item.entries.map((entry) => (
                    <OptionRow
                      key={entry.option.value}
                      optionId={optionId(entry.index)}
                      entry={entry}
                      selected={draft.includes(entry.option.value)}
                      active={entry.index === activeIndex}
                      disabled={limitReached && !draft.includes(entry.option.value)}
                      multiple={multiple}
                      onChoose={choose}
                      onHover={setActive}
                    />
                  ))}
                </ul>
              </li>
            ),
          )}
        </ul>
        {flat.length === 0 && (
          <p role="status" className="px-2.5 py-3 text-sm text-muted">
            Нічого не знайдено
          </p>
        )}
        {multiple && (
          <p id={hintId} className="sr-only">
            Ctrl+Enter — застосувати, Escape — застосувати й закрити, Backspace у порожньому пошуку — скинути все.
          </p>
        )}
        {multiple && (
          <div className="mt-1.5 flex items-center justify-between gap-2 border-t border-line px-1 pt-2">
            <p aria-live="polite" className="text-xs text-muted">
              Вибрано: {count}
              {maxSelected !== undefined ? ` з ${maxSelected}` : ""}
              {limitReached ? " — ліміт" : ""}
            </p>
            <div className="flex gap-2">
              <Button type="button" variant="ghost" size="sm" onClick={() => setDraft([])}>
                Скинути
              </Button>
              <Button type="button" size="sm" onClick={closeMenu}>
                Готово
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function OptionRow({
  optionId,
  entry,
  selected,
  active,
  disabled = false,
  multiple,
  onChoose,
  onHover,
}: {
  optionId: string;
  entry: { option: SelectOption; index: number };
  selected: boolean;
  active: boolean;
  disabled?: boolean;
  multiple: boolean;
  onChoose: (index: number) => void;
  onHover: (index: number) => void;
}) {
  const { option, index } = entry;
  return (
    <li
      id={optionId}
      role="option"
      aria-selected={selected}
      aria-disabled={disabled || undefined}
      data-active={active ? "" : undefined}
      // не забираємо фокус у поля пошуку / списку
      onMouseDown={(e) => e.preventDefault()}
      onClick={() => onChoose(index)}
      onPointerMove={(e) => {
        if (!active && (e.movementX !== 0 || e.movementY !== 0)) onHover(index);
      }}
      className={cn(
        "flex cursor-pointer items-center gap-2.5 rounded-control px-2.5 py-1.5 text-sm text-fg data-active:bg-surface-2",
        disabled && "cursor-not-allowed opacity-50",
        !multiple && selected && "text-accent-ink",
      )}
    >
      {multiple && (
        <span
          aria-hidden="true"
          className={cn(
            "flex size-4 shrink-0 items-center justify-center rounded border",
            selected ? "border-accent bg-accent text-on-accent" : "border-field-border",
          )}
        >
          {selected && <Check size={12} strokeWidth={2.5} />}
        </span>
      )}
      {option.icon === "other" && (
        <span
          aria-hidden="true"
          className="flex size-6 shrink-0 items-center justify-center rounded-photo bg-surface-2 text-muted"
        >
          <Layers size={14} strokeWidth={1.75} />
        </span>
      )}
      {!option.icon && option.thumb && (
        <CatalogImage
          path={option.thumb.path}
          alt=""
          fallbackLabel={option.label}
          fallbackTextClassName="text-[10px]"
          sizes="24px"
          className={cn("size-6", option.thumb.shape === "round" ? "rounded-full" : "rounded-photo")}
        />
      )}
      <span className="min-w-0 flex-1 truncate">{option.label}</span>
      {option.description && <span className="shrink-0 text-xs text-subtle">{option.description}</span>}
      {!multiple && selected && <Check size={16} strokeWidth={1.75} aria-hidden="true" className="shrink-0" />}
    </li>
  );
}

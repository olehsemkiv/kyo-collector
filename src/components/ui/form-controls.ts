// Класи полів форм на токенах. Рамка поля — --field-border (≥ 3:1, WCAG 1.4.11), плейсхолдер — --muted (≥ 4.5:1).
export const inputClasses =
  "w-full rounded-control border border-field-border bg-surface-2 px-3 py-2 text-sm text-fg " +
  "placeholder:text-muted interactive hover:border-muted focus-visible:border-accent-ink " +
  "disabled:cursor-not-allowed disabled:opacity-50";

export const selectClasses =
  "w-full rounded-control border border-field-border bg-surface-2 px-3 py-2 text-sm text-fg " +
  "interactive hover:border-muted focus-visible:border-accent-ink " +
  "disabled:cursor-not-allowed disabled:opacity-50";

/** Тригер кастомного select (`SelectMenu`): вигляд поля `selectClasses`, але кнопка. */
export const selectTriggerClasses =
  selectClasses + " flex cursor-pointer items-center justify-between gap-2 text-left focus-visible:focus-ring";

export const labelClasses = "mb-1.5 block text-sm font-medium text-fg";

export const hintClasses = "mt-1.5 text-xs text-muted";

/** Компактне поле без повної ширини (інлайн-редагування): розмір задає контекст (`w-24`, `flex-1`). */
export const inputCompactClasses =
  "rounded-control border border-field-border bg-surface-2 px-3 py-1 text-sm text-fg " +
  "placeholder:text-muted interactive hover:border-muted focus-visible:border-accent-ink " +
  "disabled:cursor-not-allowed disabled:opacity-50";

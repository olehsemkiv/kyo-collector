import type { LucideIcon } from "lucide-react";
import { cn } from "./cn";
import { labelClasses } from "./form-controls";

export type SegmentedOption<T extends string> = {
  value: T;
  label: string;
  icon?: LucideIcon;
};

/**
 * Сегментований перемикач — вибір ОДНОГО з кількох (статус, тип). Нативні radio:
 * форма сама отримує `name`/`value`, стрілки клавіатури — браузерні, працює і
 * неконтрольованим (`defaultValue`), і контрольованим (`value` + `onChange`).
 * Для мультивибору — `ChoiceChip` (з галочкою).
 */
export function SegmentedControl<T extends string>({
  legend,
  legendHidden = false,
  name,
  options,
  value,
  defaultValue,
  onChange,
  disabled = false,
  fullWidth = false,
  wrapOnNarrow = false,
  className,
}: {
  legend: string;
  legendHidden?: boolean;
  name: string;
  options: readonly SegmentedOption<T>[];
  value?: T;
  defaultValue?: T;
  onChange?: (value: T) => void;
  disabled?: boolean;
  fullWidth?: boolean;
  /** На вузькому екрані (< sm) сегменти йдуть сіткою 2 колонки (для 4 варіантів). */
  wrapOnNarrow?: boolean;
  className?: string;
}) {
  const controlled = value !== undefined;
  return (
    <fieldset disabled={disabled} className={cn("min-w-0", className)}>
      <legend className={legendHidden ? "sr-only" : labelClasses}>{legend}</legend>
      <div
        className={cn(
          "gap-1 border border-line bg-surface-2 p-1",
          wrapOnNarrow
            ? "grid grid-cols-2 rounded-control sm:inline-flex sm:max-w-full sm:rounded-full"
            : fullWidth
              ? "flex w-full rounded-full"
              : "inline-flex max-w-full rounded-full",
        )}
      >
        {options.map((o) => {
          const Icon = o.icon;
          return (
            <label
              key={o.value}
              className={cn(
                "relative inline-flex h-8 min-w-0 cursor-pointer select-none items-center justify-center gap-1.5 rounded-full px-3 text-[13px] font-medium whitespace-nowrap text-muted interactive",
                "hover:text-fg has-checked:bg-accent has-checked:text-on-accent has-checked:hover:text-on-accent",
                "has-focus-visible:focus-ring has-disabled:cursor-not-allowed has-disabled:opacity-50",
                fullWidth && "flex-1",
              )}
            >
              <input
                type="radio"
                name={name}
                value={o.value}
                className="sr-only"
                {...(controlled
                  ? { checked: value === o.value, onChange: () => onChange?.(o.value) }
                  : {
                      defaultChecked: defaultValue === o.value,
                      onChange: onChange ? () => onChange(o.value) : undefined,
                    })}
              />
              {Icon ? <Icon size={14} strokeWidth={1.75} aria-hidden="true" className="shrink-0" /> : null}
              <span className="truncate">{o.label}</span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

import type { InputHTMLAttributes } from "react";
import { Check } from "lucide-react";
import { cn } from "./cn";

/**
 * Чип мультивибору: справжній checkbox (peer, `sr-only`) + видима пілюля.
 * Вибране — акцент і галочка (CSS-стан `group-has-checked`, тож працює і з `defaultChecked`).
 * Для вибору одного з кількох — `SegmentedControl`, не чипи.
 * Довгі назви обрізаються, повна назва — у `title`.
 */
export function ChoiceChip({
  label,
  className,
  ...input
}: {
  label: string;
  className?: string;
} & Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "className" | "children">) {
  return (
    <label className="group relative inline-flex max-w-full">
      <input {...input} type="checkbox" className="peer sr-only" />
      <span
        title={label}
        className={cn(
          "inline-flex h-8 max-w-full cursor-pointer items-center gap-1.5 rounded-full border border-line bg-surface px-3 text-[13px] text-muted interactive",
          "hover:border-line-strong hover:text-fg",
          "peer-checked:border-accent peer-checked:bg-accent-soft peer-checked:text-accent-ink",
          "peer-focus-visible:focus-ring peer-disabled:cursor-not-allowed peer-disabled:opacity-50",
          className,
        )}
      >
        <Check aria-hidden="true" strokeWidth={2.5} className="hidden size-3.5 shrink-0 group-has-checked:block" />
        <span className="truncate">{label}</span>
      </span>
    </label>
  );
}

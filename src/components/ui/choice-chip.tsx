import type { InputHTMLAttributes } from "react";
import { cn } from "./cn";

/**
 * Чип-вибір: справжній checkbox/radio (peer, `sr-only`) + видима пілюля.
 * Виглядає як `Chip`, але бере участь у формі; фокус видно на пілюлі, вибране — акцентом.
 * Довгі назви обрізаються, повна назва — у `title`.
 */
export function ChoiceChip({
  type = "checkbox",
  label,
  className,
  ...input
}: {
  type?: "checkbox" | "radio";
  label: string;
  className?: string;
} & Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "className" | "children">) {
  return (
    <label className="relative inline-flex max-w-full">
      <input {...input} type={type} className="peer sr-only" />
      <span
        title={label}
        className={cn(
          "inline-flex h-8 max-w-full cursor-pointer items-center rounded-full border border-line bg-surface px-3 text-[13px] text-muted interactive",
          "hover:border-line-strong hover:text-fg",
          "peer-checked:border-accent peer-checked:bg-accent-soft peer-checked:text-accent-ink",
          "peer-focus-visible:focus-ring peer-disabled:cursor-not-allowed peer-disabled:opacity-50",
          className,
        )}
      >
        <span className="truncate">{label}</span>
      </span>
    </label>
  );
}

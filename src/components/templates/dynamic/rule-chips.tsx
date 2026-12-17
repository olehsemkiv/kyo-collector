import Link from "next/link";
import { InlineAlert } from "@/components/ui/inline-alert";
import { cn } from "@/components/ui/cn";
import { describeMissing, type RuleChip, type RuleWarnings } from "@/lib/templates/rule";
import { templateEditHref } from "@/lib/templates/links";

const TONES: Record<RuleChip["tone"], string> = {
  include: "border-line bg-surface-2 text-fg",
  exclude: "border-danger/40 bg-danger-soft text-danger-ink",
  missing: "border-warning/40 bg-warning-soft text-warning-ink",
};

/** Рядок чипів правила (лише показ): включення звичайні, виключення — «крім / без», видалене — з попередженням. */
export function RuleChips({ chips }: { chips: RuleChip[] }) {
  if (chips.length === 0) return null;
  return (
    <ul className="flex flex-wrap gap-1.5" aria-label="Правило темплейту">
      {chips.map((c, i) => (
        <li
          key={`${c.label}-${i}`}
          className={cn("inline-flex h-7 max-w-full items-center rounded-full border px-2.5 text-xs", TONES[c.tone])}
        >
          <span className="truncate">{c.label}</span>
        </li>
      ))}
    </ul>
  );
}

/** Попередження про посилання правила на видалене з каталогу. Автору — посилання на редагування, іншим — підказка. */
export function RuleWarningAlert({
  warnings,
  templateId,
  isAuthor,
}: {
  warnings: RuleWarnings;
  templateId: string;
  isAuthor: boolean;
}) {
  const what = describeMissing(warnings).join(", ");
  return (
    <InlineAlert tone="warning">
      <p>Правило посилається на видалене з каталогу: {what}.</p>
      {isAuthor ? (
        <p className="mt-1">
          <Link href={templateEditHref(templateId)} className="font-medium underline underline-offset-2">
            Змінити правило
          </Link>
        </p>
      ) : (
        <p className="mt-1">Автор має оновити правило.</p>
      )}
    </InlineAlert>
  );
}

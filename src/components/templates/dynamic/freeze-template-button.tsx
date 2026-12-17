"use client";

import { useActionState } from "react";
import { Snowflake } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfirmForm } from "@/components/ui/confirm-form";
import { freezeTemplate, type FreezeState } from "@/app/(app)/templates/dynamic-actions";

const INITIAL: FreezeState = { message: null };

/** «Заморозити»: перетворює динамічний темплейт на звичайний із поточними картками (з підтвердженням). */
export function FreezeTemplateButton({
  templateId,
  cards,
  sections,
  disabledReason,
}: {
  templateId: string;
  cards: number;
  sections: number;
  /** Якщо заморозити не можна (забагато розділів чи карток) — пояснення. */
  disabledReason?: string;
}) {
  const [state, formAction] = useActionState(freezeTemplate, INITIAL);
  return (
    <div className="flex flex-col items-start gap-1">
      <ConfirmForm
        action={formAction}
        confirm={{
          title: "Заморозити темплейт?",
          message: `Він стане звичайним темплейтом із поточними картками (карток: ${cards}, розділів: ${sections}). Нові картки каталогу більше не додаватимуться самі. Скасувати це не можна.`,
          confirmLabel: "Заморозити",
        }}
      >
        <input type="hidden" name="templateId" value={templateId} />
        <Button type="submit" variant="secondary" icon={Snowflake} disabled={Boolean(disabledReason)} title={disabledReason}>
          Заморозити
        </Button>
      </ConfirmForm>
      {disabledReason && <p className="max-w-xs text-xs text-muted">{disabledReason}</p>}
      {state.message && (
        <p role="alert" className="max-w-xs text-xs text-danger-ink">
          {state.message}
        </p>
      )}
    </div>
  );
}

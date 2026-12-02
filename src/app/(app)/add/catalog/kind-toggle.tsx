"use client";

import type { GroupKind } from "@/lib/types/catalog";
import { setGroupKind } from "./actions";
import { useCatalogAction } from "./use-catalog-action";

/** Перемикач «Зробити соло» / «Зробити гуртом» (лише для автора групи). */
export function KindToggle({ groupId, kind }: { groupId: string; kind: GroupKind }) {
  const [state, action, pending] = useCatalogAction(setGroupKind);
  const toSolo = kind === "group";
  const confirmText = toSolo
    ? "Зробити виконавця соло? Єдина учасниця отримає назву виконавця."
    : "Зробити соло-виконавця гуртом? Тоді можна буде додавати учасниць.";
  return (
    <form
      action={action}
      onSubmit={(e) => {
        if (!window.confirm(confirmText)) e.preventDefault();
      }}
      className="inline-flex flex-wrap items-center gap-2"
    >
      <input type="hidden" name="id" value={groupId} />
      <input type="hidden" name="kind" value={toSolo ? "solo" : "group"} />
      <button
        type="submit"
        disabled={pending}
        className="rounded-md border border-zinc-300 px-2 py-1 text-xs font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-50"
      >
        {toSolo ? "Зробити соло" : "Зробити гуртом"}
      </button>
      {state.status === "error" && state.message && (
        <span role="alert" className="text-xs text-red-600">
          {state.message}
        </span>
      )}
    </form>
  );
}

"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";
import { hintClasses, inputClasses, labelClasses } from "@/components/ui/form-controls";
import { ModalDialog } from "@/components/ui/modal-dialog";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { createGroup } from "./actions";
import { useCatalogAction } from "./use-catalog-action";

/**
 * Кнопка «Новий гурт» під списком гуртів -> модалка: Гурт/Соло + назва. Після створення відкриваємо
 * новий гурт із модалкою редагування (`?new=1`), де одразу можна додати фото (фото потребує id запису).
 */
export function NewGroupButton() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        className={cn(
          "flex w-full items-center gap-2.5 rounded-control border border-dashed border-line-strong px-3 py-2 text-sm text-muted interactive",
          "hover:border-accent hover:bg-accent-soft hover:text-accent-ink focus-visible:focus-ring",
        )}
      >
        <span aria-hidden="true" className="flex size-8 shrink-0 items-center justify-center">
          <Plus size={18} strokeWidth={1.75} />
        </span>
        <span className="truncate font-medium">Додати гурт</span>
      </button>
      {open && <NewGroupDialog onClose={() => setOpen(false)} />}
    </>
  );
}

function NewGroupDialog({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const uid = useId();
  const titleId = `${uid}-title`;
  const nameRef = useRef<HTMLInputElement>(null);
  const [state, action, pending] = useCatalogAction(createGroup);
  const [kind, setKind] = useState<"group" | "solo">("group");

  useEffect(() => {
    nameRef.current?.focus();
  }, []);

  useEffect(() => {
    if (state.status === "success" && state.id) {
      router.push(`/add/catalog?group=${state.id}&new=1`);
      onClose();
    }
  }, [state, router, onClose]);

  const nameError = !pending ? state.errors?.name : undefined;
  const message = !pending && state.status === "error" ? state.message : undefined;

  return (
    <ModalDialog onClose={onClose} titleId={titleId} busy={pending}>
      <form action={action} className="space-y-5">
        <h2 id={titleId} className="text-base font-semibold text-fg">
          Новий гурт або виконавець
        </h2>
        <SegmentedControl
          legend="Тип"
          legendHidden
          name="kind"
          fullWidth
          value={kind}
          onChange={setKind}
          options={[
            { value: "group", label: "Гурт" },
            { value: "solo", label: "Соло" },
          ]}
        />
        <div>
          <label htmlFor={`${uid}-name`} className={labelClasses}>
            {kind === "solo" ? "Ім’я виконавця" : "Назва гурту"}
          </label>
          <input
            id={`${uid}-name`}
            ref={nameRef}
            name="name"
            required
            maxLength={50}
            defaultValue={state.values?.name ?? ""}
            aria-invalid={nameError ? true : undefined}
            aria-describedby={nameError ? `${uid}-name-err` : `${uid}-hint`}
            className={inputClasses}
          />
          {nameError ? (
            <p id={`${uid}-name-err`} role="alert" className="mt-1 text-sm text-danger-ink">
              {nameError}
            </p>
          ) : (
            <p id={`${uid}-hint`} className={hintClasses}>
              Фото додасте одразу після створення.
            </p>
          )}
        </div>
        {message && (
          <p role="alert" className="text-sm text-danger-ink">
            {message}
          </p>
        )}
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="ghost" onClick={onClose} disabled={pending}>
            Скасувати
          </Button>
          <Button type="submit" disabled={pending}>
            {pending ? "Створення…" : "Створити"}
          </Button>
        </div>
      </form>
    </ModalDialog>
  );
}

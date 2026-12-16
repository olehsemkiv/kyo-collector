"use client";

import { useId } from "react";
import { Button } from "@/components/ui/button";
import { TAG_NAME_MAX } from "@/lib/catalog/validation";
import { hintClasses, inputClasses } from "@/components/ui/form-controls";
import { createAlbum, createGroup, createMember, createTag } from "./actions";
import { useCatalogAction } from "./use-catalog-action";

export type CreateKind = "group" | "member" | "album" | "tag";

const actions = {
  group: createGroup,
  member: createMember,
  album: createAlbum,
  tag: createTag,
} as const;

const inputClass = inputClasses;

export function CreateForm({
  kind,
  groupId,
  placeholder,
}: {
  kind: CreateKind;
  groupId?: string;
  placeholder?: string;
}) {
  const [state, formAction, pending] = useCatalogAction(actions[kind]);
  const uid = useId();
  const isAlbum = kind === "album";
  const maxLength = kind === "tag" ? TAG_NAME_MAX : isAlbum ? 100 : 50;
  const nameKey = isAlbum ? "title" : "name";
  const fieldError = state.errors?.[nameKey];
  const nameErrId = `${uid}-name-err`;
  const dateError = state.errors?.releaseDate;
  const dateErrId = `${uid}-date-err`;

  return (
    <form action={formAction} className="space-y-1">
      {groupId && <input type="hidden" name="groupId" value={groupId} />}
      <div className="flex flex-wrap items-start gap-2">
        <div className="min-w-0 flex-1 basis-40">
          <label htmlFor={`${uid}-name`} className="sr-only">
            {placeholder ?? "Назва"}
          </label>
          <input
            id={`${uid}-name`}
            name={nameKey}
            placeholder={placeholder ?? "Назва"}
            defaultValue={state.values?.[nameKey] ?? ""}
            maxLength={maxLength}
            required
            aria-invalid={fieldError ? true : undefined}
            aria-describedby={fieldError ? nameErrId : undefined}
            className={inputClass}
          />
          {fieldError && (
            <p id={nameErrId} role="alert" className="mt-1 text-sm text-danger-ink">
              {fieldError}
            </p>
          )}
        </div>
        {isAlbum && (
          <div className="w-40">
            <label htmlFor={`${uid}-date`} className="sr-only">
              Дата релізу (необов’язково)
            </label>
            <input
              id={`${uid}-date`}
              name="releaseDate"
              type="date"
              min="1990-01-01"
              max="2100-12-31"
              defaultValue={state.values?.releaseDate ?? ""}
              aria-invalid={dateError ? true : undefined}
              aria-describedby={dateError ? dateErrId : undefined}
              className={inputClass}
            />
            {dateError && (
              <p id={dateErrId} role="alert" className="mt-1 text-sm text-danger-ink">
                {dateError}
              </p>
            )}
          </div>
        )}
        <Button type="submit" disabled={pending}>
          {pending ? "Додавання…" : "Додати"}
        </Button>
      </div>
      {isAlbum && (
        <p className={hintClasses}>
          Дата релізу необов’язкова: з неї беруться рік і порядок альбомів.
        </p>
      )}
      {kind === "group" && (
        <fieldset className="flex gap-4 text-sm text-fg">
          <legend className="sr-only">Тип</legend>
          <label className="inline-flex items-center gap-1.5">
            <input type="radio" name="kind" value="group" defaultChecked className="size-4 accent-accent" />
            Гурт
          </label>
          <label className="inline-flex items-center gap-1.5">
            <input type="radio" name="kind" value="solo" className="size-4 accent-accent" />
            Соло-виконавець
          </label>
        </fieldset>
      )}
      {state.status === "error" && state.message && (
        <p role="alert" className="text-sm text-danger-ink">
          {state.message}
        </p>
      )}
    </form>
  );
}

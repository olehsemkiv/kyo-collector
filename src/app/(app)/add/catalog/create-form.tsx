"use client";

import { useId } from "react";
import { Button } from "@/components/ui/button";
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

/** Вибір дати автоматично підставляє її рік у поле «Рік» тієї ж форми. */
function syncYearFromDate(e: React.ChangeEvent<HTMLInputElement>) {
  const year = e.target.value.slice(0, 4);
  const field = e.target.form?.elements.namedItem("year");
  if (field instanceof HTMLInputElement && /^[0-9]{4}$/.test(year)) field.value = year;
}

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
  const maxLength = kind === "tag" ? 30 : isAlbum ? 100 : 50;
  const nameKey = isAlbum ? "title" : "name";
  const fieldError = state.errors?.[nameKey];
  const yearError = state.errors?.year;
  const nameErrId = `${uid}-name-err`;
  const yearErrId = `${uid}-year-err`;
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
              Дата релізу
            </label>
            <input
              id={`${uid}-date`}
              name="releaseDate"
              type="date"
              min="1990-01-01"
              max="2100-12-31"
              defaultValue={state.values?.releaseDate ?? ""}
              onChange={syncYearFromDate}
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
        {isAlbum && (
          <div className="w-24">
            <label htmlFor={`${uid}-year`} className="sr-only">
              Рік
            </label>
            <input
              id={`${uid}-year`}
              name="year"
              type="number"
              inputMode="numeric"
              min={1990}
              max={2100}
              placeholder="Рік"
              defaultValue={state.values?.year ?? ""}
              aria-invalid={yearError ? true : undefined}
              aria-describedby={yearError ? yearErrId : undefined}
              className={inputClass}
            />
            {yearError && (
              <p id={yearErrId} role="alert" className="mt-1 text-sm text-danger-ink">
                {yearError}
              </p>
            )}
          </div>
        )}
        <Button type="submit" disabled={pending}>
          {pending ? "Додавання…" : "Додати"}
        </Button>
      </div>
      {isAlbum && (
        <p className={hintClasses}>Можна вказати лише рік; дата потрібна для сортування.</p>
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

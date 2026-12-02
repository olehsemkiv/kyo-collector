"use client";

import { useId } from "react";
import { createAlbum, createGroup, createMember, createTag } from "./actions";
import { useCatalogAction } from "./use-catalog-action";

export type CreateKind = "group" | "member" | "album" | "tag";

const actions = {
  group: createGroup,
  member: createMember,
  album: createAlbum,
  tag: createTag,
} as const;

const inputClass = "w-full rounded-md border border-zinc-300 px-3 py-2 text-sm";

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
            <p id={nameErrId} role="alert" className="mt-1 text-sm text-red-600">
              {fieldError}
            </p>
          )}
        </div>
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
              <p id={yearErrId} role="alert" className="mt-1 text-sm text-red-600">
                {yearError}
              </p>
            )}
          </div>
        )}
        <button
          type="submit"
          disabled={pending}
          className="rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-700 disabled:opacity-50"
        >
          {pending ? "Додавання…" : "Додати"}
        </button>
      </div>
      {state.status === "error" && state.message && (
        <p role="alert" className="text-sm text-red-600">
          {state.message}
        </p>
      )}
    </form>
  );
}

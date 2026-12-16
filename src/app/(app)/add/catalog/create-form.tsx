"use client";

import { useId } from "react";
import { Button } from "@/components/ui/button";
import { TAG_NAME_MAX } from "@/lib/catalog/validation";
import { hintClasses, inputClasses } from "@/components/ui/form-controls";
import { SegmentedControl } from "@/components/ui/segmented-control";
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

  const isGroup = kind === "group";

  return (
    <form action={formAction} className={isGroup ? "space-y-3" : "space-y-1"}>
      {groupId && <input type="hidden" name="groupId" value={groupId} />}
      {isGroup && (
        <SegmentedControl
          legend="Тип"
          legendHidden
          name="kind"
          fullWidth
          defaultValue={state.values?.kind === "solo" ? "solo" : "group"}
          options={[
            { value: "group", label: "Гурт" },
            { value: "solo", label: "Соло" },
          ]}
        />
      )}
      <div className={isGroup ? "flex flex-nowrap items-start gap-2" : "flex flex-wrap items-start gap-2"}>
        <div className={isGroup ? "min-w-0 flex-1" : "min-w-0 flex-1 basis-40"}>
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
        <Button type="submit" disabled={pending} className="shrink-0">
          {pending ? "Додавання…" : "Додати"}
        </Button>
      </div>
      {isAlbum && (
        <p className={hintClasses}>
          Дата релізу необов’язкова: з неї беруться рік і порядок альбомів.
        </p>
      )}
      {state.status === "error" && state.message && (
        <p role="alert" className="text-sm text-danger-ink">
          {state.message}
        </p>
      )}
    </form>
  );
}

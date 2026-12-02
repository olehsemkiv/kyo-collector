"use client";

import { useId, useState, type ReactNode } from "react";
import { CatalogImage } from "@/components/catalog-image";
import { albumYearLabel } from "@/lib/catalog/album-date";
import {
  deleteAlbum,
  deleteGroup,
  deleteMember,
  deleteTag,
  renameGroup,
  renameMember,
  renameTag,
  updateAlbum,
} from "./actions";
import { useCatalogAction } from "./use-catalog-action";

export type ItemKind = "group" | "member" | "album" | "tag";

export type RowItem = {
  id: string;
  label: string;
  year?: number | null;
  /** ISO YYYY-MM-DD; показується лише в полі редагування. */
  releaseDate?: string | null;
  /** Шлях обкладинки/фото для мініатюри (album/member). */
  imagePath?: string | null;
};

const renameActions = {
  group: renameGroup,
  member: renameMember,
  album: updateAlbum,
  tag: renameTag,
} as const;

const deleteActions = {
  group: deleteGroup,
  member: deleteMember,
  album: deleteAlbum,
  tag: deleteTag,
} as const;

/** Вибір дати автоматично підставляє її рік у поле «Рік» тієї ж форми. */
function syncYearFromDate(e: React.ChangeEvent<HTMLInputElement>) {
  const year = e.target.value.slice(0, 4);
  const field = e.target.form?.elements.namedItem("year");
  if (field instanceof HTMLInputElement && /^[0-9]{4}$/.test(year)) field.value = year;
}

const inputClass = "rounded-md border border-zinc-300 px-2 py-1 text-sm";
const linkButton =
  "rounded-md px-2 py-1 text-sm text-zinc-600 hover:bg-zinc-100 disabled:opacity-50";

export function ItemRow({
  item,
  kind,
  canEdit,
  confirmText,
  heading = false,
  extra,
}: {
  item: RowItem;
  kind: ItemKind;
  canEdit: boolean;
  confirmText: string;
  heading?: boolean;
  /** Слот під рядком (наприклад, завантаження фото). */
  extra?: ReactNode;
}) {
  const uid = useId();
  const [renameState, renameAction, renamePending] = useCatalogAction(
    renameActions[kind],
  );
  const [deleteState, deleteAction, deletePending] = useCatalogAction(
    deleteActions[kind],
  );
  // Стан рядка на момент відкриття редагування (null = не редагуємо).
  // Успішне збереження дає новий об'єкт стану зі status "success" і закриває режим.
  const [openedFrom, setOpenedFrom] = useState<object | null>(null);
  const editing =
    openedFrom !== null &&
    !(renameState.status === "success" && renameState !== openedFrom);
  // Помилки й значення, що з'явилися вже після відкриття редагування.
  const fresh = editing && renameState !== openedFrom ? renameState : null;

  const isAlbum = kind === "album";
  const renameError =
    fresh?.message ?? fresh?.errors?.name ?? fresh?.errors?.title ??
    fresh?.errors?.year ??
    fresh?.errors?.releaseDate;
  const deleteError =
    !deletePending && deleteState.status === "error" ? deleteState.message : undefined;
  const nameKey = isAlbum ? "title" : "name";
  const errId = `${uid}-err`;

  const showThumb = kind === "album" || kind === "member";
  const text = (
    <span
      className={`min-w-0 break-words ${
        heading ? "text-lg font-semibold text-zinc-900" : "text-sm text-zinc-900"
      }`}
    >
      {item.label}
      {isAlbum && item.year != null && (
        <span className="ml-2 text-zinc-500">{albumYearLabel({ year: item.year })}</span>
      )}
    </span>
  );

  return (
    <div className="space-y-1">
      {editing ? (
        <form
          action={renameAction}
          onKeyDown={(e) => {
            if (e.key === "Escape") setOpenedFrom(null);
          }}
          className="flex flex-wrap items-center gap-2"
        >
          <input type="hidden" name="id" value={item.id} />
          <label htmlFor={`${uid}-name`} className="sr-only">
            Назва
          </label>
          <input
            id={`${uid}-name`}
            name={nameKey}
            defaultValue={fresh?.values?.[nameKey] ?? item.label}
            autoFocus
            required
            maxLength={isAlbum ? 100 : kind === "tag" ? 30 : 50}
            aria-invalid={renameError ? true : undefined}
            aria-describedby={renameError ? errId : undefined}
            className={`${inputClass} min-w-0 flex-1 basis-40`}
          />
          {isAlbum && (
            <>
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
                defaultValue={fresh?.values?.year ?? item.year ?? ""}
                placeholder="Рік"
                className={`${inputClass} w-24`}
              />
              <label htmlFor={`${uid}-date`} className="sr-only">
                Дата релізу
              </label>
              <input
                id={`${uid}-date`}
                name="releaseDate"
                type="date"
                min="1990-01-01"
                max="2100-12-31"
                defaultValue={fresh?.values?.releaseDate ?? item.releaseDate ?? ""}
                onChange={syncYearFromDate}
                className={`${inputClass} w-40`}
              />
            </>
          )}
          <button
            type="submit"
            disabled={renamePending}
            className="rounded-md bg-zinc-900 px-3 py-1 text-sm font-medium text-white hover:bg-zinc-700 disabled:opacity-50"
          >
            {renamePending ? "Збереження…" : "Зберегти"}
          </button>
          <button type="button" onClick={() => setOpenedFrom(null)} className={linkButton}>
            Скасувати
          </button>
        </form>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-3">
            {showThumb && (
              <CatalogImage
                path={item.imagePath ?? null}
                alt={item.label}
                sizes="40px"
                className="size-10"
              />
            )}
            {text}
          </div>
          {canEdit && (
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setOpenedFrom(renameState)}
                aria-label={`Перейменувати «${item.label}»`}
                className={linkButton}
              >
                Перейменувати
              </button>
              <form
                action={deleteAction}
                onSubmit={(e) => {
                  if (!window.confirm(confirmText)) e.preventDefault();
                }}
              >
                <input type="hidden" name="id" value={item.id} />
                <button
                  type="submit"
                  disabled={deletePending}
                  aria-label={`Видалити «${item.label}»`}
                  className="rounded-md px-2 py-1 text-sm text-red-600 hover:bg-red-50 disabled:opacity-50"
                >
                  Видалити
                </button>
              </form>
            </div>
          )}
        </div>
      )}
      {!editing && extra}
      {editing && renameError && (
        <p id={errId} role="alert" className="text-sm text-red-600">
          {renameError}
        </p>
      )}
      {!editing && deleteError && (
        <p role="alert" className="text-sm text-red-600">
          {deleteError}
        </p>
      )}
    </div>
  );
}

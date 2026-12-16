"use client";

import { useEffect, useId, useRef, useState } from "react";
import { CatalogImage } from "@/components/catalog-image";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { ConfirmForm } from "@/components/ui/confirm-form";
import { inputClasses, hintClasses, labelClasses } from "@/components/ui/form-controls";
import { ModalDialog } from "@/components/ui/modal-dialog";
import { TAG_NAME_MAX } from "@/lib/catalog/validation";
import { groupKindLabel } from "@/lib/catalog/display";
import type { GroupKind } from "@/lib/types/catalog";
import {
  createAlbum,
  createMember,
  deleteAlbum,
  deleteGroup,
  deleteMember,
  deleteTag,
  renameGroup,
  renameMember,
  renameTag,
  updateAlbum,
} from "./actions";
import { ImageUploader } from "./image-uploader";
import { KindToggle } from "./kind-toggle";
import { useCatalogAction } from "./use-catalog-action";

export type ItemKind = "group" | "member" | "album" | "tag";

export type EditItem = {
  id: string;
  label: string;
  /** ISO YYYY-MM-DD (лише альбом). */
  releaseDate?: string | null;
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

const createActions = { member: createMember, album: createAlbum } as const;

const EDIT_TITLES: Record<ItemKind, string> = {
  group: "Редагувати гурт",
  member: "Редагувати учасницю",
  album: "Редагувати альбом",
  tag: "Редагувати тег",
};

const CREATE_TITLES = { member: "Нова учасниця", album: "Новий альбом" } as const;

/** Зображення, яке можна замінити в цьому діалозі (у соло-виконавця це фото його єдиної учасниці). */
export type DialogPhoto = {
  kind: "album" | "member" | "group";
  id: string;
  path: string | null;
  /** Може завантажувати лише автор запису, якому належить зображення. */
  canUpload: boolean;
};

type Props = {
  userId: string;
  onClose: () => void;
} & (
  | {
      mode: "edit";
      kind: ItemKind;
      item: EditItem;
      photo?: DialogPhoto | null;
      /** Лише для kind "group": поточний тип (перемикач Гурт/Соло). */
      groupKind?: GroupKind;
      confirmText: string;
    }
  | { mode: "create"; kind: "member" | "album"; groupId: string }
);

/**
 * Модалка об'єкта каталогу: перейменування (+ дата релізу альбому), фото, видалення з підтвердженням.
 * Для створення (учасниця / альбом) — лише назва (й дата): фото додається після створення, у модалці плитки.
 * Монтується лише поки відкрита; закривається успішним збереженням, Escape, затемненням або «Закрити».
 */
export function ItemEditDialog(props: Props) {
  const { userId, onClose } = props;
  const uid = useId();
  const titleId = `${uid}-title`;
  const edit = props.mode === "edit";
  const kind = props.kind;
  const isAlbum = kind === "album";
  const nameKey = isAlbum ? "title" : "name";

  const saveAction = edit ? renameActions[props.kind] : createActions[props.kind as "member" | "album"];
  const [saveState, save, savePending] = useCatalogAction(async (prev, formData) => {
    const result = await saveAction(prev, formData);
    if (result.status === "success") onClose();
    return result;
  });
  const [deleteState, deleteAct, deletePending] = useCatalogAction(deleteActions[edit ? props.kind : "member"]);

  const nameError = saveState.errors?.[nameKey];
  const dateError = saveState.errors?.releaseDate;
  const saveMessage = saveState.status === "error" ? saveState.message : undefined;
  const deleteError = !deletePending && deleteState.status === "error" ? deleteState.message : undefined;
  const maxLength = isAlbum ? 100 : kind === "tag" ? TAG_NAME_MAX : 50;
  const savedName = edit ? props.item.label : "";
  const savedDate = edit ? (props.item.releaseDate ?? "") : "";
  const [name, setName] = useState(savedName);
  const [date, setDate] = useState(savedDate);
  const [uploading, setUploading] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);
  // Незбережені зміни: назва (і дата альбому) відрізняються від збережених.
  const dirty = name.trim() !== savedName.trim() || (isAlbum && date !== savedDate);
  const busy = savePending || deletePending || uploading;

  // Фокус при відкритті — завжди в полі назви (ефект дочірнього ModalDialog вже відкрив діалог через showModal).
  useEffect(() => {
    nameRef.current?.focus();
  }, []);

  function requestClose() {
    if (busy) return;
    if (dirty) setConfirmLeave(true);
    else onClose();
  }
  const photo = edit ? props.photo : null;
  const title = edit ? EDIT_TITLES[kind] : CREATE_TITLES[props.kind as "member" | "album"];

  return (
    <ModalDialog onClose={requestClose} titleId={titleId} busy={busy}>
      <div className="space-y-5">
        <div className="flex items-start justify-between gap-3">
          <h2 id={titleId} className="text-base font-semibold text-fg">
            {title}
          </h2>
        </div>

        {photo && (
          <div className="flex items-center gap-4">
            <CatalogImage
              path={photo.path}
              alt={edit ? props.item.label : ""}
              sizes="112px"
              className={kind === "member" || (kind === "group" && photo.kind === "member") ? "size-28 rounded-full!" : "size-28 rounded-tile!"}
            />
            <div className="min-w-0 space-y-1">
              {photo.canUpload ? (
                <ImageUploader
                  key={photo.path ?? "none"}
                  kind={photo.kind}
                  id={photo.id}
                  userId={userId}
                  currentPath={photo.path}
                  label={edit ? props.item.label : ""}
                  onBusyChange={setUploading}
                />
              ) : (
                <p className="text-xs text-muted">Змінювати фото може лише автор запису</p>
              )}
              {kind === "album" && <p className={hintClasses}>З фото береться колір шматка діаграми</p>}
            </div>
          </div>
        )}

        <form action={save} className="space-y-3">
          {edit && <input type="hidden" name="id" value={props.item.id} />}
          {!edit && <input type="hidden" name="groupId" value={props.groupId} />}
          <div>
            <label htmlFor={`${uid}-name`} className={labelClasses}>
              Назва
            </label>
            <input
              id={`${uid}-name`}
              name={nameKey}
              ref={nameRef}
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              maxLength={maxLength}
              aria-invalid={nameError ? true : undefined}
              aria-describedby={nameError ? `${uid}-name-err` : undefined}
              className={inputClasses}
            />
            {nameError && (
              <p id={`${uid}-name-err`} role="alert" className="mt-1 text-sm text-danger-ink">
                {nameError}
              </p>
            )}
          </div>
          {isAlbum && (
            <div>
              <label htmlFor={`${uid}-date`} className={labelClasses}>
                Дата релізу (необов’язково)
              </label>
              <input
                id={`${uid}-date`}
                name="releaseDate"
                type="date"
                min="1990-01-01"
                max="2100-12-31"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                aria-invalid={dateError ? true : undefined}
                aria-describedby={dateError ? `${uid}-date-err` : undefined}
                className={inputClasses}
              />
              {dateError ? (
                <p id={`${uid}-date-err`} role="alert" className="mt-1 text-sm text-danger-ink">
                  {dateError}
                </p>
              ) : (
                <p className={hintClasses}>З дати беруться рік і порядок альбомів.</p>
              )}
            </div>
          )}
          {saveMessage && (
            <p role="alert" className="text-sm text-danger-ink">
              {saveMessage}
            </p>
          )}
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="ghost" onClick={requestClose} disabled={busy}>
              {edit ? "Закрити" : "Скасувати"}
            </Button>
            <Button type="submit" disabled={savePending}>
              {savePending ? "Збереження…" : edit ? "Зберегти" : "Додати"}
            </Button>
          </div>
        </form>

        {edit && props.kind === "group" && props.groupKind && (
          <div className="flex flex-wrap items-center gap-3 border-t border-line pt-4 text-sm text-muted">
            <span>{groupKindLabel(props.groupKind)}</span>
            <KindToggle key={props.groupKind} groupId={props.item.id} kind={props.groupKind} />
          </div>
        )}

        {edit && (
          <div className="space-y-2 border-t border-line pt-4">
            <ConfirmForm
              action={deleteAct}
              confirm={{ title: "Видалити?", message: props.confirmText, confirmLabel: "Видалити", danger: true }}
              className="flex justify-start"
            >
              <input type="hidden" name="id" value={props.item.id} />
              <Button
                type="submit"
                variant="danger"
                size="sm"
                disabled={deletePending}
                aria-label={`Видалити «${props.item.label}»`}
              >
                Видалити
              </Button>
            </ConfirmForm>
            {deleteError && (
              <p role="alert" className="text-sm text-danger-ink">
                {deleteError}
              </p>
            )}
          </div>
        )}
      </div>
      <ConfirmDialog
        open={confirmLeave}
        title="Вийти без збереження?"
        message="Зміни назви не збережено."
        confirmLabel="Вийти без збереження"
        cancelLabel="Залишитись"
        onCancel={() => setConfirmLeave(false)}
        onConfirm={() => {
          setConfirmLeave(false);
          onClose();
        }}
      />
    </ModalDialog>
  );
}

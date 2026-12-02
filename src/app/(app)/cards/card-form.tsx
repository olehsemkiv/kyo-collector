"use client";

import { useActionState, useEffect, useId, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { CardImage } from "@/components/card-image";
import type { Album, Group, Member, Tag } from "@/lib/types/catalog";
import type { CardDetail } from "@/lib/types/card";
import {
  CARD_BUCKET,
  CARD_CACHE_CONTROL,
  cardObjectPath,
} from "@/lib/cards/storage";
import { compareAlbumsByRelease } from "@/lib/catalog/album-date";
import {
  cardRawFromFormData,
  newCardRawFromFormData,
  validateCardInput,
  validateNewCardInput,
} from "@/lib/cards/validation";
import { STATUS_LABELS, type CollectionStatus } from "@/lib/collection/status";
import { createCard, updateCard, type CardFormState } from "./actions";
import { PhotoPicker, type PickedPhoto } from "./photo-picker";
import { SimilarCards } from "../add/similar-cards";

const inputClass = "w-full rounded-md border border-zinc-300 px-3 py-2 text-sm";
const labelClass = "block text-sm font-medium text-zinc-700";
const initialState: CardFormState = { status: "idle" };

export function CardForm({
  mode,
  userId,
  groups,
  members,
  albums,
  tags,
  initial,
  onSuccess,
  onCancel,
}: {
  mode: "create" | "edit";
  userId: string;
  groups: Group[];
  members: Member[];
  albums: Album[];
  tags: Tag[];
  initial?: CardDetail;
  onSuccess?: () => void;
  onCancel?: () => void;
}) {
  const uid = useId();
  const formId = `${uid}-form`;
  const [caption, setCaption] = useState(initial?.caption ?? "");
  const [groupId, setGroupId] = useState(initial?.group_id ?? "");
  const [memberId, setMemberId] = useState(initial?.member_id ?? "");
  const [albumId, setAlbumId] = useState(initial?.album_id ?? "");
  const [tagIds, setTagIds] = useState<Set<string>>(
    () => new Set(initial?.tags.map((t) => t.id) ?? []),
  );
  // Лише для режиму create: чи додавати картку в мою колекцію (і з яким статусом).
  const [addStatus, setAddStatus] = useState<CollectionStatus | "">("have");
  const [quantity, setQuantity] = useState("1");
  const [note, setNote] = useState("");
  const [photo, setPhoto] = useState<PickedPhoto | null>(null);

  const [state, formAction, pending] = useActionState(
    async (_prev: CardFormState, fd: FormData): Promise<CardFormState> => {
      const path = photo
        ? cardObjectPath(userId, crypto.randomUUID(), photo.blob.type)
        : (initial?.image_path ?? "");
      // Та сама валідація, що й на сервері: якщо не пройшла, у Storage нічого не вантажимо.
      const v =
        mode === "create"
          ? validateNewCardInput(newCardRawFromFormData(fd, path), userId)
          : validateCardInput(cardRawFromFormData(fd, path), userId);
      if (!v.ok) return { status: "error", errors: v.errors };

      const supabase = createClient();
      const uploaded = Boolean(photo);
      if (photo) {
        const { error } = await supabase.storage
          .from(CARD_BUCKET)
          .upload(path, photo.blob, {
            contentType: photo.blob.type,
            upsert: false,
            cacheControl: CARD_CACHE_CONTROL,
          });
        if (error) {
          return {
            status: "error",
            message: "Не вдалося завантажити фото. Спробуйте ще раз.",
          };
        }
      }
      fd.set("imagePath", path);

      const removeUploaded = async () => {
        if (uploaded) await supabase.storage.from(CARD_BUCKET).remove([path]);
      };

      // Виняток (мережа/5xx/redirect) НЕ видаляє файл: невідомо, чи сервер уже зберіг картку.
      // Файл видаляємо лише при визначеній відповіді status "error".
      const result: CardFormState | undefined = await (mode === "create"
        ? createCard
        : updateCard)(initialState, fd);
      if (result?.status === "error") {
        await removeUploaded();
        return result;
      }
      if (result?.status === "success") onSuccess?.();
      return result ?? initialState;
    },
    initialState,
  );

  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.status !== "error") return;
    formRef.current
      ?.querySelector<HTMLElement>('[aria-invalid="true"]')
      ?.focus();
  }, [state]);

  const errors = state.status === "error" ? (state.errors ?? {}) : {};
  const err = (key: string) => errors[key];
  const eid = (key: string) => `${uid}-${key}-err`;
  const a11y = (key: string) =>
    err(key)
      ? ({ "aria-invalid": true, "aria-describedby": eid(key) } as const)
      : ({} as const);
  const fieldError = (key: string) =>
    err(key) ? (
      <p id={eid(key)} role="alert" className="mt-1 text-sm text-red-600">
        {err(key)}
      </p>
    ) : null;

  const groupMembers = members.filter((m) => m.group_id === groupId);
  const groupAlbums = albums
    .filter((a) => a.group_id === groupId)
    .sort(compareAlbumsByRelease);
  const isSolo = groups.find((g) => g.id === groupId)?.kind === "solo";
  // Соло: учасниця одна, її підставляємо автоматично (на сервері те саме гарантує тригер).
  const soloMemberId = isSolo ? (groupMembers[0]?.id ?? "") : "";
  const sortedTags = [...tags].sort(
    (a, b) => Number(b.is_system) - Number(a.is_system) || a.name.localeCompare(b.name, "uk"),
  );

  function toggleTag(id: string) {
    setTagIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  return (
    <div className="space-y-5">
      <form id={formId} ref={formRef} action={formAction} className="space-y-5">
        {mode === "edit" && initial && <input type="hidden" name="id" value={initial.id} />}

        <div className="space-y-2">
          <span className={labelClass}>Фото</span>
          {mode === "edit" && initial && !photo && (
            <div className="w-40">
              <CardImage
                path={initial.image_path}
                alt={initial.caption}
                sizes="160px"
                fit="contain"
              />
            </div>
          )}
          <PhotoPicker
            value={photo}
            onChange={setPhoto}
            label={mode === "edit" ? "Замінити фото" : photo ? "Обрати інше фото" : "Обрати фото"}
            invalid={Boolean(err("image"))}
            describedBy={err("image") ? eid("image") : undefined}
          />
          {fieldError("image")}
        </div>

        <div>
          <label htmlFor={`${uid}-caption`} className={labelClass}>
            Назва версії
          </label>
          <input
            id={`${uid}-caption`}
            name="caption"
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
            maxLength={100}
            required
            className={inputClass}
            {...a11y("caption")}
          />
          <p className="mt-1 text-xs text-zinc-500">напр. «Ver. A», «POB Soundwave»</p>
          {fieldError("caption")}
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label htmlFor={`${uid}-group`} className={labelClass}>
              Гурт / виконавець
            </label>
            <select
              id={`${uid}-group`}
              name="groupId"
              value={groupId}
              onChange={(e) => {
                setGroupId(e.target.value);
                setMemberId("");
                setAlbumId("");
              }}
              required
              className={inputClass}
              {...a11y("groupId")}
            >
              <option value="">Оберіть гурт або виконавця</option>
              {groups.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                  {g.kind === "solo" ? " (соло)" : ""}
                </option>
              ))}
            </select>
            {fieldError("groupId")}
          </div>
          {isSolo ? (
            <div>
              <span className={labelClass}>Учасниця</span>
              <input type="hidden" name="memberId" value={soloMemberId} />
              <p className="mt-2 text-sm text-zinc-600">
                Соло-виконавець — учасницю підставлено автоматично
              </p>
            </div>
          ) : (
          <div>
            <label htmlFor={`${uid}-member`} className={labelClass}>
              Учасниця
            </label>
            <select
              id={`${uid}-member`}
              name="memberId"
              value={memberId}
              onChange={(e) => setMemberId(e.target.value)}
              disabled={!groupId}
              className={`${inputClass} disabled:bg-zinc-50`}
              {...a11y("memberId")}
            >
              <option value="">— вся група —</option>
              {groupMembers.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
            {!groupId && <p className="mt-1 text-xs text-zinc-500">Спершу оберіть групу</p>}
            {fieldError("memberId")}
          </div>
          )}
          <div>
            <label htmlFor={`${uid}-album`} className={labelClass}>
              Альбом
            </label>
            <select
              id={`${uid}-album`}
              name="albumId"
              value={albumId}
              onChange={(e) => setAlbumId(e.target.value)}
              disabled={!groupId}
              className={`${inputClass} disabled:bg-zinc-50`}
              {...a11y("albumId")}
            >
              <option value="">— без альбому —</option>
              {groupAlbums.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.title}
                  {a.year != null ? ` (${a.year})` : ""}
                </option>
              ))}
            </select>
            {!groupId && <p className="mt-1 text-xs text-zinc-500">Спершу оберіть групу</p>}
            {fieldError("albumId")}
          </div>
        </div>

        <fieldset
          {...(err("tagIds")
            ? { "aria-invalid": true, "aria-describedby": eid("tagIds") }
            : {})}
        >
          <legend className={labelClass}>Теги</legend>
          {sortedTags.length === 0 ? (
            <p className="mt-1 text-sm text-zinc-500">Тегів ще немає (їх можна додати у вкладці «Додати» → «Гурти, учасниці, альбоми, теги»)</p>
          ) : (
            <div className="mt-2 flex flex-wrap gap-2">
              {sortedTags.map((t) => (
                <label
                  key={t.id}
                  className="flex cursor-pointer items-center gap-2 rounded-md border border-zinc-300 px-2 py-1 text-sm text-zinc-700"
                >
                  <input
                    type="checkbox"
                    name="tagIds"
                    value={t.id}
                    checked={tagIds.has(t.id)}
                    onChange={() => toggleTag(t.id)}
                  />
                  {t.name}
                </label>
              ))}
            </div>
          )}
          {fieldError("tagIds")}
        </fieldset>

        {mode === "create" && (
          <fieldset className="space-y-3 rounded-md border border-zinc-200 p-4">
            <legend className={`${labelClass} px-1`}>Додати собі в колекцію</legend>
            <div className="flex flex-wrap gap-2">
              {(
                [
                  ["have", STATUS_LABELS.have],
                  ["shipping", STATUS_LABELS.shipping],
                  ["wishlist", STATUS_LABELS.wishlist],
                  ["", "Не додавати"],
                ] as const
              ).map(([value, label]) => (
                <label
                  key={value}
                  className="flex cursor-pointer items-center gap-2 rounded-md border border-zinc-300 px-3 py-1.5 text-sm text-zinc-700"
                >
                  <input
                    type="radio"
                    name="addStatus"
                    value={value}
                    checked={addStatus === value}
                    onChange={() => setAddStatus(value)}
                  />
                  {label}
                </label>
              ))}
            </div>
            {fieldError("addStatus")}

            {(addStatus === "have" || addStatus === "shipping") && (
              <div className="max-w-40">
                <label htmlFor={`${uid}-qty`} className={labelClass}>
                  Кількість
                </label>
                <input
                  id={`${uid}-qty`}
                  name="quantity"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={99}
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                  required
                  className={inputClass}
                  {...a11y("quantity")}
                />
                {fieldError("quantity")}
              </div>
            )}

            {addStatus !== "" && (
              <div>
                <label htmlFor={`${uid}-note`} className={labelClass}>
                  Нотатка
                </label>
                <textarea
                  id={`${uid}-note`}
                  name="note"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  maxLength={500}
                  rows={4}
                  className={inputClass}
                  {...a11y("note")}
                />
                <p className="mt-1 text-xs text-zinc-500">{[...note].length}/500</p>
                {fieldError("note")}
              </div>
            )}
          </fieldset>
        )}

        {state.status === "error" && state.message && (
          <p role="alert" className="text-sm text-red-600">
            {state.message}
          </p>
        )}
      </form>

      {mode === "create" && (
        <SimilarCards
          userId={userId}
          groupId={groupId}
          memberId={isSolo ? soloMemberId : memberId}
          albumId={albumId}
          caption={caption}
        />
      )}

      <div className="flex items-center gap-2">
        <button
          type="submit"
          form={formId}
          disabled={pending}
          className="rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-700 disabled:opacity-50"
        >
          {pending ? "Збереження…" : mode === "create" ? "Додати картку" : "Зберегти"}
        </button>
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            disabled={pending}
            className="rounded-md px-3 py-2 text-sm text-zinc-600 hover:bg-zinc-100 disabled:opacity-50"
          >
            Скасувати
          </button>
        )}
      </div>
    </div>
  );
}

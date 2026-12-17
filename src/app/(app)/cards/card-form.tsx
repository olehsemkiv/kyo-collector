"use client";

import { useActionState, useEffect, useId, useMemo, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { CardImage } from "@/components/card-image";
import { InlineAlert } from "@/components/ui/inline-alert";
import { TagPicker } from "@/components/ui/tag-picker";
import { Button } from "@/components/ui/button";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { useUnsavedChanges } from "@/components/navigation/unsaved-changes";
import { cardFormSnapshot, isCardFormDirty } from "@/lib/cards/form-dirty";
import { actionErrorMessage } from "@/lib/net/action-error";
import { STATUS_ICONS } from "@/components/collection/status-badge";
import { hintClasses, inputClasses, labelClasses } from "@/components/ui/form-controls";
import { SelectMenu, type SelectOption } from "@/components/ui/select-menu";
import type { Album, Group, Member, Tag } from "@/lib/types/catalog";
import type { CardDetail } from "@/lib/types/card";
import {
  CARD_BUCKET,
  CARD_CACHE_CONTROL,
  cardObjectPath,
} from "@/lib/cards/storage";
import { albumYearLabel, compareAlbumsByRelease } from "@/lib/catalog/album-date";
import { groupImagePath } from "@/lib/groups/group-image";
import { NO_ALBUM_LABEL } from "@/lib/catalog/display";
import {
  MAX_TAGS_PER_CARD,
  UNIT_MAX,
  cardRawFromFormData,
  newCardRawFromFormData,
  validateCardInput,
  validateNewCardInput,
} from "@/lib/cards/validation";
import { STATUS_LABELS, type CollectionStatus } from "@/lib/collection/status";
import { createCard, updateCard, type CardFormState } from "./actions";
import { PhotoPicker, type PickedPhoto } from "./photo-picker";
import { orderCatalogMatches } from "@/lib/catalog/similar";
import { cardSubtitle, memberLabel } from "@/lib/catalog/display";
import {
  allUnitIds,
  memberIdOnDisable,
  pruneUnitIds,
  unitHint,
  unitIdsOnEnable,
} from "@/lib/cards/unit-members";
import { CATALOG_MATCHES_ID, CatalogMatchesPanel } from "../add/catalog-matches-panel";
import { useCatalogMatches } from "../add/use-catalog-matches";

const inputClass = inputClasses;
const labelClass = labelClasses;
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
  // «Юніт-картка» (2+ учасниць одного гурту): тоді замість одиночної учасниці діє мультиселект.
  const [isUnit, setIsUnit] = useState((initial?.members.length ?? 0) >= 2);
  const [unitIds, setUnitIds] = useState<string[]>(
    (initial?.members.length ?? 0) >= 2 ? initial!.members.map((m) => m.id) : [],
  );
  const [albumId, setAlbumId] = useState(initial?.album_id ?? "");
  const [tagIds, setTagIds] = useState<Set<string>>(
    () => new Set(initial?.tags.map((t) => t.id) ?? []),
  );
  // Лише для режиму create: чи додавати картку в мою колекцію (і з яким статусом).
  const [addStatus, setAddStatus] = useState<CollectionStatus | "">("have");
  const [quantity, setQuantity] = useState("1");
  const [note, setNote] = useState("");
  const [photo, setPhoto] = useState<PickedPhoto | null>(null);

  const current = cardFormSnapshot({
    caption,
    groupId,
    memberId,
    isUnit,
    unitIds,
    albumId,
    tagIds,
    hasPhoto: photo !== null,
    addStatus,
    quantity,
    note,
  });
  const [baseline] = useState(() =>
    cardFormSnapshot({
      caption: initial?.caption ?? "",
      groupId: initial?.group_id ?? "",
      memberId: initial?.member_id ?? "",
      isUnit: (initial?.members.length ?? 0) >= 2,
      unitIds: (initial?.members.length ?? 0) >= 2 ? initial!.members.map((m) => m.id) : [],
      albumId: initial?.album_id ?? "",
      tagIds: initial?.tags.map((t) => t.id) ?? [],
      hasPhoto: false,
    }),
  );
  const guard = useUnsavedChanges(isCardFormDirty(baseline, current), JSON.stringify(current));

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

      // Виняток (мережа/5xx) НЕ видаляє файл: невідомо, чи сервер уже зберіг картку.
      // Файл видаляємо лише при визначеній відповіді status "error". redirect() після
      // успіху теж приходить винятком — його віддаємо Next; решту показуємо в формі,
      // а не на екрані помилки (інакше введене пропадає).
      let result: CardFormState | undefined;
      try {
        result = await (mode === "create" ? createCard : updateCard)(initialState, fd);
      } catch (e) {
        return { status: "error", message: actionErrorMessage(e) };
      }
      if (result?.status === "error") {
        await removeUploaded();
        return result;
      }
      if (result?.status === "success") {
        guard.release();
        onSuccess?.();
      }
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

  // Миттєва клієнтська перевірка гурту перед сабмітом (без запуску дії); скидається вибором гурту.
  const [groupMissing, setGroupMissing] = useState(false);
  const errors: Record<string, string> = {
    ...(state.status === "error" ? (state.errors ?? {}) : {}),
    ...(groupMissing && !groupId ? { groupId: "Оберіть групу" } : {}),
  };
  const err = (key: string) => errors[key];
  const eid = (key: string) => `${uid}-${key}-err`;
  const a11y = (key: string) =>
    err(key)
      ? ({ "aria-invalid": true, "aria-describedby": eid(key) } as const)
      : ({} as const);
  const fieldError = (key: string) =>
    err(key) ? (
      <p id={eid(key)} role="alert" className="mt-1 text-sm text-danger-ink">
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
  const unitOptions: SelectOption[] = groupMembers.map((m) => ({
    value: m.id,
    label: m.name,
    thumb: { path: m.photo_path, shape: "round" },
  }));
  const groupOptions: SelectOption[] = groups.map((g) => ({
    value: g.id,
    label: g.name,
    description: g.kind === "solo" ? "соло" : undefined,
    thumb: { path: groupImagePath(g, members, albums), shape: "square" },
  }));
  const memberOptions: SelectOption[] = [
    { value: "", label: "Уся група" },
    ...unitOptions,
  ];
  const albumOptions: SelectOption[] = [
    { value: "", label: NO_ALBUM_LABEL, description: "без альбому", icon: "other" },
    ...groupAlbums.map((a) => ({
      value: a.id,
      label: a.title,
      description: albumYearLabel(a) || undefined,
      thumb: { path: a.cover_path, shape: "square" as const },
    })),
  ];
  // Панель «Уже є в каталозі» (лише create): запит живе тут, бо кількість збігів потрібна й підказці біля кнопки.
  const matches = useCatalogMatches({
    userId,
    groupId: mode === "create" ? groupId : "",
    memberIds: isSolo ? (soloMemberId ? [soloMemberId] : []) : isUnit ? pruneUnitIds(unitIds, groupMembers) : memberId ? [memberId] : [],
    albumId,
  });
  const ordered = useMemo(() => orderCatalogMatches(matches.rows, caption), [matches.rows, caption]);
  const matchesSummary = (() => {
    const g = groups.find((x) => x.id === groupId);
    if (!g) return "";
    return cardSubtitle({
      groupName: g.name,
      memberName: isUnit
        ? memberLabel(groupMembers.filter((m) => unitIds.includes(m.id)))
        : groupMembers.find((m) => m.id === memberId)?.name,
      albumTitle: groupAlbums.find((a) => a.id === albumId)?.title,
      groupKind: g.kind,
    });
  })();

  const main = (
    <div className="min-w-0 space-y-5">
      <form
        id={formId}
        ref={formRef}
        action={formAction}
        onSubmit={(e) => {
          if (groupId) return;
          e.preventDefault();
          setGroupMissing(true);
          document.getElementById(`${uid}-group`)?.focus();
        }}
        className="space-y-5"
      >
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
          <p className={hintClasses}>напр. «Ver. A», «POB Soundwave»</p>
          {fieldError("caption")}
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label id={`${uid}-group-label`} htmlFor={`${uid}-group`} className={labelClass}>
              Гурт / виконавець
            </label>
            <SelectMenu
              id={`${uid}-group`}
              name="groupId"
              labelId={`${uid}-group-label`}
              label="Гурт / виконавець"
              multiple={false}
              options={groupOptions}
              value={groupId ? [groupId] : []}
              placeholder="Оберіть гурт або виконавця"
              searchPlaceholder="Пошук гурту…"
              invalid={Boolean(err("groupId"))}
              describedBy={err("groupId") ? eid("groupId") : undefined}
              onCommit={([v]) => {
                const next = v ?? "";
                if (next === groupId) return;
                setGroupId(next);
                setGroupMissing(false);
                setMemberId("");
                setIsUnit(false);
                setUnitIds([]);
                setAlbumId("");
              }}
            />
            {fieldError("groupId")}
          </div>
          {isSolo ? (
            <div>
              <span className={labelClass}>Учасниця</span>
              <input type="hidden" name="memberId" value={soloMemberId} />
              <p className="mt-2 text-sm text-muted">
                Соло-виконавець — учасницю підставлено автоматично
              </p>
            </div>
          ) : (
          <div>
            <label id={`${uid}-member-label`} htmlFor={`${uid}-member`} className={labelClass}>
              {isUnit ? "Учасниці" : "Учасниця"}
            </label>
            {isUnit ? (
              <SelectMenu
                id={`${uid}-member`}
                name="memberIds"
                labelId={`${uid}-member-label`}
                label="Учасниці"
                multiple
                options={unitOptions}
                value={pruneUnitIds(unitIds, groupMembers)}
                placeholder="Оберіть учасниць"
                searchPlaceholder="Пошук учасниці…"
                disabled={!groupId}
                invalid={Boolean(err("memberIds"))}
                describedBy={err("memberIds") ? eid("memberIds") : undefined}
                onCommit={setUnitIds}
              />
            ) : (
              <SelectMenu
                id={`${uid}-member`}
                name="memberId"
                labelId={`${uid}-member-label`}
                label="Учасниця"
                multiple={false}
                options={memberOptions}
                value={[memberId]}
                placeholder="Уся група"
                searchPlaceholder="Пошук учасниці…"
                disabled={!groupId}
                disabledText="Спершу оберіть групу"
                invalid={Boolean(err("memberId"))}
                describedBy={err("memberId") ? eid("memberId") : undefined}
                onCommit={([v]) => setMemberId(v ?? "")}
              />
            )}
            {groupId && (
              <div className="mt-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                <label className="flex items-center gap-2 text-sm text-fg">
                  <input
                    type="checkbox"
                    name="isUnit"
                    value="1"
                    checked={isUnit}
                    onChange={(e) => {
                      if (e.target.checked) {
                        setUnitIds(unitIdsOnEnable(memberId));
                        setMemberId("");
                      } else {
                        setMemberId(memberIdOnDisable(pruneUnitIds(unitIds, groupMembers)));
                        setUnitIds([]);
                      }
                      setIsUnit(e.target.checked);
                    }}
                    className="size-4 shrink-0 rounded accent-accent focus-visible:focus-ring"
                  />
                  Юніт-картка
                </label>
                {isUnit && (
                  <Button
                    variant="ghost"
                    onClick={() => setUnitIds(allUnitIds(groupMembers))}
                    disabled={groupMembers.length === 0}
                  >
                    Усі учасниці
                  </Button>
                )}
              </div>
            )}
            {isUnit && groupMembers.length > UNIT_MAX && (
              <p className={hintClasses}>«Усі учасниці» обирає перші {UNIT_MAX} зі списку</p>
            )}
            {isUnit && (
              <p className={hintClasses}>{unitHint(pruneUnitIds(unitIds, groupMembers).length)}</p>
            )}
            {fieldError("memberId")}
            {fieldError("memberIds")}
          </div>
          )}
          <div>
            <label id={`${uid}-album-label`} htmlFor={`${uid}-album`} className={labelClass}>
              Альбом
            </label>
            <SelectMenu
              id={`${uid}-album`}
              name="albumId"
              labelId={`${uid}-album-label`}
              label="Альбом"
              multiple={false}
              options={albumOptions}
              value={[albumId]}
              placeholder={NO_ALBUM_LABEL}
              searchPlaceholder="Пошук альбому…"
              disabled={!groupId}
              disabledText="Спершу оберіть групу"
              invalid={Boolean(err("albumId"))}
              describedBy={err("albumId") ? eid("albumId") : undefined}
              onCommit={([v]) => setAlbumId(v ?? "")}
            />
            {groupId && !albumId && (
              <p className={hintClasses}>Не з альбому (концерти, журнали, мерч) — розподіляйте тегами</p>
            )}
            {fieldError("albumId")}
          </div>
        </div>

        <fieldset
          {...(err("tagIds") ? { "aria-describedby": eid("tagIds") } : {})}
        >
          <legend className={labelClass}>Теги</legend>
          {tags.length === 0 ? (
            <p className="mt-1 text-sm text-muted">Тегів ще немає (їх можна додати у вкладці «Додати» → «Теги»)</p>
          ) : (
            <div className="mt-2">
              <TagPicker
                idPrefix={`${uid}-tag`}
                name="tagIds"
                tags={tags}
                selected={[...tagIds]}
                onChange={(ids) => setTagIds(new Set(ids))}
                max={MAX_TAGS_PER_CARD}
              />
            </div>
          )}
          {fieldError("tagIds")}
        </fieldset>

        {mode === "create" && (
          <fieldset className="space-y-3 rounded-tile border border-line p-4">
            <legend className={`${labelClass} px-1`}>Додати собі в колекцію</legend>
            <SegmentedControl
              legend="Статус"
              legendHidden
              name="addStatus"
              wrapOnNarrow
              value={addStatus}
              onChange={setAddStatus}
              options={[
                { value: "have", label: STATUS_LABELS.have, icon: STATUS_ICONS.have },
                { value: "shipping", label: STATUS_LABELS.shipping, icon: STATUS_ICONS.shipping },
                { value: "wishlist", label: STATUS_LABELS.wishlist, icon: STATUS_ICONS.wishlist },
                { value: "", label: "Не додавати" },
              ]}
            />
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
                <p className={`${hintClasses} tabular-nums`}>{[...note].length}/500</p>
                {fieldError("note")}
              </div>
            )}
          </fieldset>
        )}

        {state.status === "error" && state.message && (
          <InlineAlert tone="danger">{state.message}</InlineAlert>
        )}
      </form>

      <div className="flex items-center gap-2">
        <Button type="submit" form={formId} disabled={pending}>
          {pending ? "Збереження…" : mode === "create" ? "Додати картку" : "Зберегти"}
        </Button>
        {onCancel && (
          <Button variant="ghost" onClick={() => guard.confirmLeave(onCancel)} disabled={pending}>
            Скасувати
          </Button>
        )}
      </div>

      {/* Під кнопкою сабміту: поява підказки не зсуває кнопку під пальцем. */}
      {mode === "create" && matches.state === "ready" && ordered.likely.length > 0 && (
        <InlineAlert tone="warning" className="xl:hidden">
          Схожа картка вже є в каталозі.{" "}
          <a href={`#${CATALOG_MATCHES_ID}`} className="font-medium underline">
            Переглянути
          </a>
        </InlineAlert>
      )}
    </div>
  );

  if (mode === "edit") return main;
  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,42rem)_minmax(20rem,26rem)] xl:items-start">
      {main}
      <CatalogMatchesPanel matches={matches} ordered={ordered} summary={matchesSummary} />
    </div>
  );
}

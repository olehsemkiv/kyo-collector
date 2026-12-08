import { isUuid, normalizeName } from "@/lib/catalog/validation";
import {
  itemRawFromFormData,
  validateCollectionItemInput,
  type CollectionItemField,
  type CollectionItemInput,
} from "@/lib/collection/item-validation";
import { isOwnCardPath } from "./storage";

export const MAX_TAGS_PER_CARD = 20;
export const UNIT_MIN = 2;
export const UNIT_MAX = 20;

export type CardRawInput = {
  caption: string;
  groupId: string;
  memberId: string;
  /** Галочка «Юніт-картка»: тоді діє `memberIds`, а `memberId` ігнорується. */
  isUnit: boolean;
  memberIds: string[];
  albumId: string;
  imagePath: string;
  tagIds: string[];
};

export type CardInput = {
  caption: string;
  groupId: string;
  memberId: string | null;
  /** Учасниці юніт-картки (2..20); порожній, якщо картка не юніт. */
  memberIds: string[];
  albumId: string | null;
  imagePath: string;
  tagIds: string[];
};

export type CardField =
  | "caption"
  | "groupId"
  | "memberId"
  | "memberIds"
  | "albumId"
  | "tagIds"
  | "image";

export type CardValidation =
  | { ok: true; data: CardInput }
  | { ok: false; errors: Partial<Record<CardField, string>> };

export function validateCardInput(raw: CardRawInput, userId: string): CardValidation {
  const errors: Partial<Record<CardField, string>> = {};

  const caption = normalizeName(raw.caption.replace(/\r\n?/g, "\n"));
  const captionLen = [...caption].length;
  if (captionLen < 1 || captionLen > 100) {
    errors.caption = "Назва версії: від 1 до 100 символів";
  }

  if (!isUuid(raw.groupId)) errors.groupId = "Оберіть групу";

  let memberId: string | null = null;
  let memberIds: string[] = [];
  if (raw.isUnit) {
    memberIds = [...new Set(raw.memberIds)];
    if (memberIds.some((m) => !isUuid(m))) errors.memberIds = "Некоректна учасниця";
    else if (memberIds.length < UNIT_MIN) errors.memberIds = `Оберіть щонайменше ${UNIT_MIN} учасниці`;
    else if (memberIds.length > UNIT_MAX) errors.memberIds = `Не більше ${UNIT_MAX} учасниць`;
  } else if (raw.memberId !== "") {
    if (isUuid(raw.memberId)) memberId = raw.memberId;
    else errors.memberId = "Некоректна учасниця";
  }

  let albumId: string | null = null;
  if (raw.albumId !== "") {
    if (isUuid(raw.albumId)) albumId = raw.albumId;
    else errors.albumId = "Некоректний альбом";
  }

  const tagIds = [...new Set(raw.tagIds)];
  if (tagIds.some((t) => !isUuid(t))) {
    errors.tagIds = "Некоректний тег";
  } else if (tagIds.length > MAX_TAGS_PER_CARD) {
    errors.tagIds = `Не більше ${MAX_TAGS_PER_CARD} тегів на картку`;
  }

  if (!isOwnCardPath(raw.imagePath, userId)) errors.image = "Додайте фото картки";

  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return {
    ok: true,
    data: {
      caption,
      groupId: raw.groupId,
      memberId,
      memberIds,
      albumId,
      imagePath: raw.imagePath,
      tagIds,
    },
  };
}

/** Збирає сирі значення з FormData (однаково на клієнті й на сервері). */
export function cardRawFromFormData(formData: FormData, imagePath?: string): CardRawInput {
  const s = (key: string) => String(formData.get(key) ?? "").replace(/\r\n?/g, "\n");
  return {
    caption: s("caption"),
    groupId: s("groupId"),
    memberId: s("memberId"),
    isUnit: s("isUnit") === "1",
    memberIds: formData.getAll("memberIds").map(String),
    albumId: s("albumId"),
    imagePath: imagePath ?? s("imagePath"),
    tagIds: formData.getAll("tagIds").map(String),
  };
}

// ===== Нова картка + (необов'язково) запис у власній колекції =====

export type NewCardRawInput = CardRawInput & {
  /** '' = «Не додавати в колекцію» */
  addStatus: string;
  quantity: string;
  note: string;
};

export type NewCardInput = CardInput & { item: CollectionItemInput | null };

export type NewCardField = CardField | CollectionItemField | "addStatus";

export type NewCardValidation =
  | { ok: true; data: NewCardInput }
  | { ok: false; errors: Partial<Record<NewCardField, string>> };

export function validateNewCardInput(raw: NewCardRawInput, userId: string): NewCardValidation {
  const card = validateCardInput(raw, userId);
  const errors: Partial<Record<NewCardField, string>> = card.ok ? {} : { ...card.errors };

  let item: CollectionItemInput | null = null;
  if (raw.addStatus !== "") {
    const it = validateCollectionItemInput({
      status: raw.addStatus,
      quantity: raw.quantity,
      note: raw.note,
    });
    if (it.ok) item = it.data;
    else {
      const { status, ...rest } = it.errors;
      Object.assign(errors, rest);
      if (status) errors.addStatus = status;
    }
  }

  if (!card.ok || Object.keys(errors).length > 0) return { ok: false, errors };
  return { ok: true, data: { ...card.data, item } };
}

export function newCardRawFromFormData(formData: FormData, imagePath?: string): NewCardRawInput {
  const item = itemRawFromFormData(formData, "addStatus");
  return {
    ...cardRawFromFormData(formData, imagePath),
    addStatus: item.status,
    quantity: item.quantity,
    note: item.note,
  };
}

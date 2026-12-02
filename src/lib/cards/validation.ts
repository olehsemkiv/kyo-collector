import { isUuid, normalizeName } from "@/lib/catalog/validation";
import { isOwnCardPath } from "./storage";

export const MAX_TAGS_PER_CARD = 20;

export type CardRawInput = {
  caption: string;
  groupId: string;
  memberId: string;
  albumId: string;
  quantity: string;
  note: string;
  imagePath: string;
  tagIds: string[];
};

export type CardInput = {
  caption: string;
  groupId: string;
  memberId: string | null;
  albumId: string | null;
  quantity: number;
  note: string | null;
  imagePath: string;
  tagIds: string[];
};

export type CardField =
  | "caption"
  | "groupId"
  | "memberId"
  | "albumId"
  | "quantity"
  | "note"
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
    errors.caption = "Підпис: від 1 до 100 символів";
  }

  if (!isUuid(raw.groupId)) errors.groupId = "Оберіть групу";

  let memberId: string | null = null;
  if (raw.memberId !== "") {
    if (isUuid(raw.memberId)) memberId = raw.memberId;
    else errors.memberId = "Некоректна учасниця";
  }

  let albumId: string | null = null;
  if (raw.albumId !== "") {
    if (isUuid(raw.albumId)) albumId = raw.albumId;
    else errors.albumId = "Некоректний альбом";
  }

  let quantity = 0;
  const q = raw.quantity.trim();
  if (/^\d{1,2}$/.test(q) && Number(q) >= 1 && Number(q) <= 99) {
    quantity = Number(q);
  } else {
    errors.quantity = "Кількість: ціле число від 1 до 99";
  }

  const noteTrim = raw.note.replace(/\r\n?/g, "\n").trim();
  let note: string | null = null;
  if (noteTrim !== "") {
    if ([...noteTrim].length > 500) errors.note = "Нотатка: не більше 500 символів";
    else note = noteTrim;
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
      albumId,
      quantity,
      note,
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
    albumId: s("albumId"),
    quantity: s("quantity"),
    note: s("note"),
    imagePath: imagePath ?? s("imagePath"),
    tagIds: formData.getAll("tagIds").map(String),
  };
}

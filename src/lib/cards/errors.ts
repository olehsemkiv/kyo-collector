import { NOT_FOUND_OR_FORBIDDEN } from "@/lib/catalog/errors";
import { SHOWCASE_LIMIT } from "@/lib/collection/showcase";
import { UNIT_MAX, UNIT_MIN } from "./validation";
import { CARD_FORMS, plural } from "@/lib/stats/slices";

export { NOT_FOUND_OR_FORBIDDEN };

export type CardOp = "create" | "update" | "delete" | "add" | "item" | "feature";
export type CardErrorField = "groupId" | "memberId" | "memberIds" | "albumId" | "tagIds";

export type CardErrorInput = { code?: string; message?: string; details?: string };

const FK_MAP: { name: string; field: CardErrorField; message: string }[] = [
  {
    name: "cards_member_group_fkey",
    field: "memberId",
    message: "Учасниця не належить до вибраної групи (або її видалили)",
  },
  {
    name: "card_members_member_fkey",
    field: "memberIds",
    message: "Учасниця не належить до вибраної групи (або її видалили)",
  },
  {
    name: "cards_album_group_fkey",
    field: "albumId",
    message: "Альбом не належить до вибраної групи (або його видалили)",
  },
  {
    name: "cards_group_fkey",
    field: "groupId",
    message: "Групу не знайдено (можливо, її видалили)",
  },
  {
    name: "card_tags_tag_fkey",
    field: "tagIds",
    message: "Один із тегів видалено. Оновіть сторінку",
  },
];

const UNIT_ERRORS: { token: string; message: string }[] = [
  { token: "kyo:unit_too_few", message: `Оберіть щонайменше ${UNIT_MIN} учасниці` },
  { token: "kyo:unit_too_many", message: `Не більше ${UNIT_MAX} учасниць` },
  { token: "kyo:unit_with_member", message: "Юніт-картка не може мати одну учасницю" },
  { token: "kyo:unit_solo", message: "Юніт-картка можлива лише для гурту, не для соло-виконавця" },
];

export const CARD_IN_USE_MESSAGE =
  "Цю картку мають у колекціях інші — видалити її не можна. Можна прибрати її зі своєї колекції";
export const ALREADY_IN_COLLECTION_MESSAGE = "Картка вже у вашій колекції";
export const FEATURED_LIMIT_MESSAGE = `У вітрині вже ${SHOWCASE_LIMIT} ${plural(SHOWCASE_LIMIT, CARD_FORMS)}. Спершу приберіть одну`;
export const FEATURED_NOT_HAVE_MESSAGE = "У вітрину можна додати лише картку «В наявності»";
export const CARD_GONE_MESSAGE = "Картку видалено з каталогу";

function unitOrGeneric(text: string): { field?: CardErrorField; message: string } {
  const unit = UNIT_ERRORS.find((u) => text.includes(u.token));
  return unit ? { field: "memberIds", message: unit.message } : { message: "Некоректні дані" };
}

export function cardErrorMessage(
  op: CardOp,
  err: CardErrorInput,
): { field?: CardErrorField; message: string } {
  const text = `${err.message ?? ""} ${err.details ?? ""}`;
  switch (err.code) {
    case "23503": {
      if (text.includes('"collection_items_card_fkey"')) return { message: CARD_GONE_MESSAGE };
      const hit = FK_MAP.find((f) => text.includes(`"${f.name}"`));
      if (hit) return { field: hit.field, message: hit.message };
      break;
    }
    case "23505":
      if (text.includes('"collection_items_pkey"')) return { message: ALREADY_IN_COLLECTION_MESSAGE };
      return { message: "Некоректні дані" };
    case "23514":
      if (text.includes("kyo:card_in_use")) return { message: CARD_IN_USE_MESSAGE };
      if (text.includes("kyo:featured_limit")) return { message: FEATURED_LIMIT_MESSAGE };
      if (text.includes("kyo:featured_not_have")) return { message: FEATURED_NOT_HAVE_MESSAGE };
      return unitOrGeneric(text);
    case "22P02":
      return { message: "Некоректні дані" };
    case "42501":
      return { message: "Немає прав на цю дію" };
  }
  return {
    message:
      op === "delete"
        ? "Не вдалося видалити. Спробуйте ще раз."
        : "Не вдалося зберегти. Спробуйте ще раз.",
  };
}

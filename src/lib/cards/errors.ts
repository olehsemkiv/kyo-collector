import { NOT_FOUND_OR_FORBIDDEN } from "@/lib/catalog/errors";

export { NOT_FOUND_OR_FORBIDDEN };

export type CardOp = "create" | "update" | "delete";
export type CardErrorField = "groupId" | "memberId" | "albumId" | "tagIds";

export type CardErrorInput = { code?: string; message?: string; details?: string };

const FK_MAP: { name: string; field: CardErrorField; message: string }[] = [
  {
    name: "cards_member_group_fkey",
    field: "memberId",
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

export function cardErrorMessage(
  op: CardOp,
  err: CardErrorInput,
): { field?: CardErrorField; message: string } {
  switch (err.code) {
    case "23503": {
      const text = `${err.message ?? ""} ${err.details ?? ""}`;
      const hit = FK_MAP.find((f) => text.includes(`"${f.name}"`));
      if (hit) return { field: hit.field, message: hit.message };
      break;
    }
    case "23505":
    case "23514":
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

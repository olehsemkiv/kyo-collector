export type CatalogEntity = "group" | "member" | "album" | "tag";
export type CatalogOp = "create" | "update" | "delete";

export const NOT_FOUND_OR_FORBIDDEN = "Немає прав або запис уже видалено";

const DUPLICATE: Record<CatalogEntity, string> = {
  group: "Така група вже існує",
  member: "Така учасниця вже є в цій групі",
  album: "Такий альбом уже є в цій групі",
  tag: "Такий тег уже існує",
};

export function catalogErrorMessage(
  entity: CatalogEntity,
  op: CatalogOp,
  code?: string,
): string {
  switch (code) {
    case "23505":
      return DUPLICATE[entity];
    case "23503":
      if (op === "delete") {
        return entity === "group"
          ? "Не можна видалити групу: спершу видаліть її учасниць і альбоми"
          : "Не можна видалити: є картки";
      }
      if (op === "create") return "Групу не знайдено (можливо, її видалили)";
      break;
    case "23514":
      return "Некоректні дані";
    case "42501":
      return "Немає прав на цю дію";
  }
  return op === "delete"
    ? "Не вдалося видалити. Спробуйте ще раз."
    : "Не вдалося зберегти. Спробуйте ще раз.";
}

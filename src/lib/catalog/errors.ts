export type CatalogEntity = "group" | "member" | "album" | "tag";
export type CatalogOp = "create" | "update" | "delete";

export const NOT_FOUND_OR_FORBIDDEN = "Немає прав або запис уже видалено";

const DUPLICATE: Record<CatalogEntity, string> = {
  group: "Така група вже існує",
  member: "Така учасниця вже є в цій групі",
  album: "Такий альбом уже є в цій групі",
  tag: "Такий тег уже існує",
};

const GENERIC = {
  delete: "Не вдалося видалити. Спробуйте ще раз.",
  save: "Не вдалося зберегти. Спробуйте ще раз.",
};

const KYO_MESSAGES: Record<string, string> = {
  solo_member_locked: "Учасницю соло-виконавця змінюють через саму картку виконавця",
  solo_many_members: "Соло може мати лише одну учасницю: спершу видаліть зайвих",
  solo_foreign_group_cards:
    "Не можна: у когось із друзів є картки «вся група» цього гурту",
  image_not_own: "Немає прав на цю дію",
};

export function catalogImageErrorMessage(code?: string): string {
  if (code === "42501") return "Немає прав на цю дію";
  return "Не вдалося зберегти фото. Спробуйте ще раз.";
}

export function catalogErrorMessage(
  entity: CatalogEntity,
  op: CatalogOp,
  code?: string,
  message?: string,
): string {
  if (message?.startsWith("kyo:")) {
    const key = message.slice(4);
    const known = Object.hasOwn(KYO_MESSAGES, key) ? KYO_MESSAGES[key] : undefined;
    return known ?? (op === "delete" ? GENERIC.delete : GENERIC.save);
  }
  switch (code) {
    case "23505":
      return DUPLICATE[entity];
    case "23503":
      if (op === "delete") {
        return entity === "group"
          ? "Не можна видалити групу: у ній є учасниці, альбоми або картки"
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

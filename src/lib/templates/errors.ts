export type TemplateOp = "save" | "delete" | "add" | "remove";

export const TEMPLATE_NOT_FOUND_OR_FORBIDDEN = "Немає прав або темплейт уже видалено";
export const TEMPLATE_BAD_DATA = "Некоректні дані";
export const TEMPLATE_TOO_BIG =
  "Забагато: максимум 50 розділів, 100 карток у розділі й 1000 карток у темплейті";

type Err = { code?: string; message?: string; details?: string };

const GENERIC: Record<TemplateOp, string> = {
  save: "Не вдалося зберегти. Спробуйте ще раз.",
  delete: "Не вдалося видалити. Спробуйте ще раз.",
  add: "Не вдалося додати. Спробуйте ще раз.",
  remove: "Не вдалося прибрати. Спробуйте ще раз.",
};

export function templateErrorMessage(op: TemplateOp, err: Err): string {
  const text = `${err.message ?? ""} ${err.details ?? ""}`;
  if (op === "add") {
    if (err.code === "23503" && text.includes("template_saves_template_fkey")) return "Темплейт видалено";
    if (err.code === "42501") return "Це ваш темплейт";
    return GENERIC.add;
  }
  if (op === "save") {
    if (text.includes("kyo:template_too_big")) return TEMPLATE_TOO_BIG;
    if (text.includes("kyo:template_bad_payload")) return TEMPLATE_BAD_DATA;
    if (text.includes("kyo:template_not_found") || err.code === "42501") {
      return TEMPLATE_NOT_FOUND_OR_FORBIDDEN;
    }
    // 22P02 — не-uuid у card_ids/album_id, 23502 — порожнє значення там, де воно обов'язкове.
    if (err.code === "22P02" || err.code === "23502") return TEMPLATE_BAD_DATA;
    if (err.code === "23505" && text.includes("template_cards_template_card_key")) {
      return "Картка вже є в іншому розділі";
    }
    if (err.code === "23503" && text.includes("template_cards_card_fkey")) {
      return "Деякі картки видалено з каталогу — оновіть сторінку редактора";
    }
    if (err.code === "23503" && text.includes("template_sections_album_fkey")) {
      return "Альбом видалено з каталогу";
    }
    if (err.code === "23514") return TEMPLATE_BAD_DATA;
  }
  if (op === "delete" && err.code === "42501") return TEMPLATE_NOT_FOUND_OR_FORBIDDEN;
  return GENERIC[op];
}

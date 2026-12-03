export type TemplateSaveState = "author" | "saved" | "not_saved";

export function templateSaveState(t: {
  viewer_is_author: boolean;
  viewer_saved: boolean;
}): TemplateSaveState {
  if (t.viewer_is_author) return "author";
  return t.viewer_saved ? "saved" : "not_saved";
}

export const SAVE_LABELS = {
  add: "Додати до моїх",
  saved: "У моїх ✓",
  remove: "Прибрати з моїх",
  author: "Ваш",
} as const;

export function addAriaLabel(title: string): string {
  return `Додати «${title}» до моїх темплейтів`;
}

export function removeAriaLabel(title: string): string {
  return `Прибрати «${title}» з моїх темплейтів`;
}

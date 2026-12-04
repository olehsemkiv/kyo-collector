/** Перша літера назви у верхньому регістрі (для заглушок зображень); "?" для порожнього рядка. */
export function initialLetter(label: string): string {
  return Array.from(label.trim())[0]?.toUpperCase() ?? "?";
}

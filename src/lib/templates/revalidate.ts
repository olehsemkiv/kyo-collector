import "server-only";
import { revalidatePath } from "next/cache";

/** Список і перегляд темплейтів у всіх трьох місцях (мої, друга, каталог). */
export function revalidateTemplates() {
  revalidatePath("/templates", "layout");
  revalidatePath("/u/[username]/templates", "layout");
  revalidatePath("/catalog/templates");
}

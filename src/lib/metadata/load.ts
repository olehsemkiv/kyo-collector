import "server-only";
import type { Metadata } from "next";
import { unstable_rethrow } from "next/navigation";
import { connection } from "next/server";
import { PAGE_TITLES } from "./titles";

/**
 * Безпечний `generateMetadata`: спершу `connection()` (запити до Supabase читають `Date.now()`),
 * збій БД не ламає сторінку, а `null` дає «Не знайдено».
 */
export async function safeTitle(
  load: () => Promise<string | null>,
  fallback: string,
): Promise<Metadata> {
  await connection();
  try {
    const title = await load();
    return { title: title ?? PAGE_TITLES.notFound };
  } catch (e) {
    unstable_rethrow(e);
    console.error("generateMetadata: не вдалося завантажити заголовок", e);
    return { title: fallback };
  }
}

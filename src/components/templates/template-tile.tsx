import Link from "next/link";
import { Avatar } from "@/components/avatar";
import { CardImage } from "@/components/card-image";
import { templateSaveState, SAVE_LABELS } from "@/lib/templates/save-state";
import { templateEditHref, templateHref } from "@/lib/templates/links";
import type { TemplateSummary } from "@/lib/types/template";
import { ProgressBar } from "./progress-bar";
import { TemplateSaveButton } from "./template-save-button";

function plural(n: number, one: string, few: string, many: string): string {
  const m10 = n % 10;
  const m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return one;
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few;
  return many;
}

/** Плитка сітки темплейтів. Дія — поза `Link` (без вкладеної інтерактивності). */
export function TemplateTile({
  template: t,
  viewHref,
  viewerId,
}: {
  template: TemplateSummary;
  /** Базовий шлях перегляду (`/templates` або `/u/<x>/templates`). */
  viewHref: string;
  viewerId: string;
}) {
  const state = templateSaveState(t);
  const isMine = t.created_by === viewerId;
  const href = templateHref(viewHref, t.id);
  const covers = t.cover_paths.slice(0, 4);
  return (
    <div className="flex h-full flex-col gap-3 rounded-lg border border-zinc-200 bg-white p-3">
      <Link href={href} className="group block space-y-3">
        {covers.length > 0 ? (
          <div className="grid grid-cols-4 gap-1.5">
            {covers.map((p, i) => (
              <CardImage key={`${p}-${i}`} path={p} alt="" sizes="120px" />
            ))}
          </div>
        ) : (
          <div className="flex aspect-[4/1] items-center justify-center rounded-md bg-zinc-100 text-xs text-zinc-500">
            Немає карток
          </div>
        )}
        <div className="min-w-0">
          <p className="break-words text-base font-medium text-zinc-900 group-hover:underline">
            {t.title}
          </p>
          <p className="text-xs text-zinc-500">
            {t.sections} {plural(t.sections, "розділ", "розділи", "розділів")} · {t.total}{" "}
            {plural(t.total, "картка", "картки", "карток")}
          </p>
        </div>
      </Link>
      <p className="flex min-w-0 items-center gap-2 text-xs text-zinc-600">
        <Avatar url={t.author_avatar_url} name={t.author_display_name} size={20} alt="" />
        <span className="truncate">{isMine ? "Ви" : t.author_display_name}</span>
        {t.saves_count > 0 && <span className="shrink-0 text-zinc-500">· Додали: {t.saves_count}</span>}
      </p>
      <ProgressBar
        have={t.have}
        shipping={t.shipping}
        total={t.total}
        label={`Прогрес «${t.title}»`}
      />
      <div className="mt-auto">
        {state === "author" ? (
          <div className="flex items-center gap-2">
            <span className="inline-block rounded-full bg-zinc-100 px-2 py-0.5 text-xs font-medium text-zinc-700">
              {SAVE_LABELS.author}
            </span>
            <Link
              href={templateEditHref(t.id)}
              aria-label={`Редагувати «${t.title}»`}
              className="inline-flex min-h-8 items-center rounded-md border border-zinc-300 px-2 py-1 text-xs text-zinc-800 hover:bg-zinc-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900"
            >
              Редагувати
            </Link>
          </div>
        ) : (
          <TemplateSaveButton templateId={t.id} title={t.title} saved={state === "saved"} />
        )}
      </div>
    </div>
  );
}

import Link from "next/link";
import { Sparkles } from "lucide-react";
import { Avatar } from "@/components/avatar";
import { CardImage } from "@/components/card-image";
import { templateSaveState, SAVE_LABELS } from "@/lib/templates/save-state";
import { templateEditHref, templateHref } from "@/lib/templates/links";
import type { TemplateSummary } from "@/lib/types/template";
import { Badge } from "@/components/ui/badge";
import { buttonClasses } from "@/components/ui/button";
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
  showProgress = true,
}: {
  template: TemplateSummary;
  /** Базовий шлях перегляду (`/templates` або `/u/<x>/templates`). */
  viewHref: string;
  viewerId: string;
  /** Прогрес (have/total) показуємо лише у «моїх» сітках; у каталозі — ні. */
  showProgress?: boolean;
}) {
  const state = templateSaveState(t);
  const isMine = t.created_by === viewerId;
  const href = templateHref(viewHref, t.id);
  const covers = t.cover_paths.slice(0, 4);
  const dynamic = t.kind === "dynamic";
  return (
    <div className="flex h-full flex-col gap-3 rounded-tile border border-line bg-surface p-3 lift-link">
      <Link href={href} className="group block space-y-3 rounded-photo focus-visible:focus-ring">
        {covers.length > 0 ? (
          <div className="grid grid-cols-4 gap-1.5">
            {covers.map((p, i) => (
              <CardImage key={`${p}-${i}`} path={p} alt="" sizes="120px" />
            ))}
          </div>
        ) : (
          <div className="flex aspect-[4/1] items-center justify-center rounded-photo bg-surface-2 text-xs text-muted">
            Немає карток
          </div>
        )}
        <div className="min-w-0 space-y-1">
          <p className="break-words text-base font-semibold text-fg">
            {t.title}
            {dynamic && (
              <Badge tone="accent" icon={Sparkles} className="ml-2 align-middle">
                Динамічний
              </Badge>
            )}
          </p>
          <p className="text-xs text-muted interactive group-hover:text-fg">
            {dynamic && <>{t.rule_missing ? "Гурт видалено" : (t.rule_group_name ?? "Динамічний")} · </>}
            {t.sections} {plural(t.sections, "розділ", "розділи", "розділів")} · {t.total}{" "}
            {plural(t.total, "картка", "картки", "карток")}
          </p>
        </div>
      </Link>
      <p className="flex min-w-0 items-center gap-2 text-xs text-muted">
        <Avatar url={t.author_avatar_url} name={t.author_display_name} size={20} alt="" />
        <span className="truncate">{isMine ? "Ви" : t.author_display_name}</span>
        {t.saves_count > 0 && <span className="shrink-0 text-muted">· Додали: {t.saves_count}</span>}
      </p>
      {showProgress && (
        <ProgressBar
          have={t.have}
          shipping={t.shipping}
          total={t.total}
          label={`Прогрес «${t.title}»`}
        />
      )}
      <div className="mt-auto">
        {state === "author" ? (
          <div className="flex items-center gap-2">
            <Badge>{SAVE_LABELS.author}</Badge>
            <Link
              href={templateEditHref(t.id)}
              aria-label={`Редагувати «${t.title}»`}
              className={buttonClasses({ variant: "secondary", size: "sm" })}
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

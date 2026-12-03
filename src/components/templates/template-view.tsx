import Link from "next/link";
import { notFound } from "next/navigation";
import { Avatar } from "@/components/avatar";
import { PeopleSwitcher } from "@/components/groups/people-switcher";
import type { ViewOwner } from "@/lib/auth/view-owner";
import type { RawSearchParams } from "@/lib/collection/params";
import { sortFriends } from "@/lib/friends/list";
import { listFriends } from "@/lib/friends/queries";
import { templateEditHref, templateHref, templatesBaseHref } from "@/lib/templates/links";
import { buildTemplateView, parseTemplateViewParams, type TemplateShow } from "@/lib/templates/progress";
import { getTemplate, listTemplateItems, listTemplates } from "@/lib/templates/queries";
import { templateSaveState, SAVE_LABELS } from "@/lib/templates/save-state";
import { ProgressBar } from "./progress-bar";
import { TemplateSaveButton } from "./template-save-button";
import { TemplateSection } from "./template-section";

const TABS: { show: TemplateShow; label: string }[] = [
  { show: "all", label: "Усі" },
  { show: "missing", label: "Бракує" },
];

/** Перегляд темплейту зі звіркою з колекцією `ctx.owner` (я або друг). */
export async function TemplateView({
  templateId,
  ctx,
  rawParams,
}: {
  templateId: string;
  ctx: ViewOwner;
  rawParams: RawSearchParams;
}) {
  const { owner, isOwner, basePath, userId } = ctx;
  const { show } = parseTemplateViewParams(rawParams);
  const [template, itemsRes, friends, mine] = await Promise.all([
    getTemplate(templateId),
    listTemplateItems(templateId, owner.id),
    listFriends(),
    listTemplates(userId, "all", templateId), // рядок для кнопок «того, хто дивиться»
  ]);
  if (!template) notFound();

  const myRow = mine.items.find((t) => t.id === template.id);
  // Якщо рядок не завантажився — стан кнопки невідомий: автора знаємо й так, решті кнопку не показуємо.
  const saveState = myRow
    ? templateSaveState(myRow)
    : template.created_by === userId
      ? "author"
      : null;
  const savesCount = myRow?.saves_count ?? 0;

  // Лічильники перемикача: прогрес кожної людини саме в цьому темплейті (≤ 4 запитів, cache).
  const people = friends.error ? [] : sortFriends(friends.items, userId);
  const rows =
    people.length > 1
      ? await Promise.all(people.map((f) => listTemplates(f.id, "all", templateId)))
      : [];
  const switcher =
    people.length > 1
      ? people.map((f, i) => {
          const r = rows[i]?.items.find((t) => t.id === template.id);
          return {
            id: f.id,
            label: f.isMe ? "Ви" : f.display_name,
            count: r?.have ?? 0,
            countLabel: r ? `${r.have}/${r.total}` : undefined,
            href: templateHref(templatesBaseHref(f.isMe ? null : f.username), template.id, { show }),
            active: f.id === owner.id,
          };
        })
      : [];

  const view = buildTemplateView(template.sections, itemsRes.items, show);
  const fromUsername = isOwner ? undefined : owner.username;
  const authorIsMe = template.created_by === userId;

  return (
    <div className="space-y-6">
      <PeopleSwitcher options={switcher} label="Чия колекція" />
      <header className="space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <h1 className="break-words text-2xl font-semibold text-zinc-900">{template.title}</h1>
            {template.description && (
              <p className="whitespace-pre-line break-words text-sm text-zinc-600">
                {template.description}
              </p>
            )}
            <p className="flex flex-wrap items-center gap-2 text-xs text-zinc-600">
              <Avatar
                url={template.author.avatar_url}
                name={template.author.display_name}
                size={20}
                alt=""
              />
              <span>{authorIsMe ? "Ви" : template.author.display_name}</span>
              {savesCount > 0 && <span className="text-zinc-500">· Додали: {savesCount}</span>}
            </p>
          </div>
          <div>
            {saveState === null ? null : saveState === "author" ? (
              <div className="flex items-center gap-2">
                <span className="inline-block rounded-full bg-zinc-100 px-2 py-0.5 text-xs font-medium text-zinc-700">
                  {SAVE_LABELS.author}
                </span>
                <Link
                  href={templateEditHref(template.id)}
                  className="inline-flex min-h-9 items-center rounded-md border border-zinc-300 bg-white px-3 py-1.5 text-sm text-zinc-800 hover:bg-zinc-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900"
                >
                  Редагувати
                </Link>
              </div>
            ) : (
              <TemplateSaveButton
                templateId={template.id}
                title={template.title}
                saved={saveState === "saved"}
                variant="full"
              />
            )}
          </div>
        </div>
        {!itemsRes.error && (
          <div className="max-w-md space-y-1">
            {!isOwner && (
              <p className="text-xs text-zinc-500">Колекція {owner.display_name}</p>
            )}
            <ProgressBar
              have={view.progress.have}
              shipping={view.progress.shipping}
              total={view.progress.total}
              label={`Прогрес «${template.title}»`}
            />
          </div>
        )}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <nav aria-label="Показати" className="flex gap-1 border-b border-zinc-200">
            {TABS.map((t) => {
              const active = t.show === show;
              return (
                <Link
                  key={t.show}
                  href={templateHref(basePath, template.id, { show: t.show })}
                  aria-current={active ? "page" : undefined}
                  className={`-mb-px border-b-2 px-3 py-2 text-sm ${
                    active
                      ? "border-zinc-900 font-medium text-zinc-900"
                      : "border-transparent text-zinc-600 hover:text-zinc-900"
                  }`}
                >
                  {t.label}
                </Link>
              );
            })}
          </nav>
          <p className="flex items-center gap-3 text-xs text-zinc-600">
            <span className="flex items-center gap-1">
              <span aria-hidden="true" className="inline-block size-3 rounded-sm bg-green-600/60" />
              Зелений — є
            </span>
            <span className="flex items-center gap-1">
              <span aria-hidden="true" className="inline-block size-3 rounded-sm bg-yellow-300/80" />
              Жовтий — в дорозі
            </span>
          </p>
        </div>
      </header>
      {itemsRes.error ? (
        <p className="text-sm text-red-700" role="alert">
          Не вдалося завантажити картки. Спробуйте оновити сторінку.
        </p>
      ) : view.sections.length === 0 ? (
        <p className="text-sm text-zinc-600">У темплейті ще немає розділів</p>
      ) : (
        <div className="space-y-4">
          {view.sections.map((s) => (
            <TemplateSection key={s.section.id} view={s} show={show} fromUsername={fromUsername} />
          ))}
        </div>
      )}
    </div>
  );
}

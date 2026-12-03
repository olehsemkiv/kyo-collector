import Link from "next/link";
import { notFound } from "next/navigation";
import { LayoutTemplate, Pencil } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { buttonClasses } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { InlineAlert } from "@/components/ui/inline-alert";
import { PageHeader } from "@/components/ui/page-header";
import { Panel } from "@/components/ui/panel";
import { PillTabs } from "@/components/ui/pill-tabs";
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
            countAria: r ? `${r.have} з ${r.total}` : undefined,
            href: templateHref(templatesBaseHref(f.isMe ? null : f.username), template.id, { show }),
            active: f.id === owner.id,
            name: f.display_name,
            avatarUrl: f.avatar_url,
          };
        })
      : [];

  const view = buildTemplateView(template.sections, itemsRes.items, show);
  const fromUsername = isOwner ? undefined : owner.username;
  const authorIsMe = template.created_by === userId;

  return (
    <div className="space-y-6">
      <PeopleSwitcher options={switcher} label="Чия колекція" />
      <PageHeader
        icon={LayoutTemplate}
        title={template.title}
        description={template.description ?? undefined}
        preserveLineBreaks
        actions={
          saveState === null ? null : saveState === "author" ? (
            <>
              <Badge>{SAVE_LABELS.author}</Badge>
              <Link href={templateEditHref(template.id)} className={buttonClasses({ variant: "secondary" })}>
                <Pencil size={16} strokeWidth={1.75} aria-hidden="true" />
                Редагувати
              </Link>
            </>
          ) : (
            <TemplateSaveButton
              templateId={template.id}
              title={template.title}
              saved={saveState === "saved"}
              variant="full"
            />
          )
        }
      />
      <Panel as="div" className="space-y-4">
        <p className="flex flex-wrap items-center gap-2 text-[13px] text-muted">
          <Avatar
            url={template.author.avatar_url}
            name={template.author.display_name}
            size={22}
            alt=""
          />
          <span>{authorIsMe ? "Ви" : template.author.display_name}</span>
          {savesCount > 0 && <span>· Додали: {savesCount}</span>}
        </p>
        {!itemsRes.error && (
          <div className="max-w-md space-y-1">
            {!isOwner && <p className="text-xs text-muted">Колекція {owner.display_name}</p>}
            <ProgressBar
              have={view.progress.have}
              shipping={view.progress.shipping}
              total={view.progress.total}
              label={`Прогрес «${template.title}»`}
            />
          </div>
        )}
      </Panel>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <PillTabs
          aria-label="Показати"
          items={TABS.map((t) => ({
            href: templateHref(basePath, template.id, { show: t.show }),
            label: t.label,
            current: t.show === show,
          }))}
        />
        <p className="flex items-center gap-3 text-xs text-muted">
          <span className="flex items-center gap-1.5">
            <span aria-hidden="true" className="inline-block size-3 rounded-sm bg-photo-have opacity-60" />
            Зелений — є
          </span>
          <span className="flex items-center gap-1.5">
            <span aria-hidden="true" className="inline-block size-3 rounded-sm bg-photo-shipping opacity-70" />
            Жовтий — в дорозі
          </span>
        </p>
      </div>
      {itemsRes.error ? (
        <InlineAlert tone="danger">Не вдалося завантажити картки. Спробуйте оновити сторінку.</InlineAlert>
      ) : view.sections.length === 0 ? (
        <EmptyState icon={LayoutTemplate} title="У темплейті ще немає розділів" />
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

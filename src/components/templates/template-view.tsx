import Link from "next/link";
import { notFound } from "next/navigation";
import { LayoutTemplate, Pencil, Sparkles } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { buttonClasses } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { InlineAlert } from "@/components/ui/inline-alert";
import { PageHeader } from "@/components/ui/page-header";
import { Panel } from "@/components/ui/panel";
import { PillTabs } from "@/components/ui/pill-tabs";
import { Avatar } from "@/components/avatar";
import { PeopleSwitcher } from "@/components/groups/people-switcher";
import type { TemplateItem, TemplateSection as TemplateSectionData } from "@/lib/types/template";
import type { ViewOwner } from "@/lib/auth/view-owner";
import type { RawSearchParams } from "@/lib/collection/params";
import { listAllAlbums, listAllMembers, listGroups, listTags } from "@/lib/catalog/queries";
import { buildDynamicSections, freezePayload } from "@/lib/templates/dynamic-sections";
import { CATALOG_UNAVAILABLE_MESSAGE, catalogUnavailable, describeRuleChips, hasRuleWarnings, ruleWarnings, TEMPLATE_RULE_LIMITS } from "@/lib/templates/rule";
import { listRuleItems } from "@/lib/templates/rule-queries";
import { sortFriends } from "@/lib/friends/list";
import { listFriends } from "@/lib/friends/queries";
import { templateEditHref, templateHref, templatesBaseHref } from "@/lib/templates/links";
import { buildTemplateView, parseTemplateViewParams, type TemplateShow } from "@/lib/templates/progress";
import { getTemplate, listTemplateItems, listTemplates } from "@/lib/templates/queries";
import { templateSaveState, SAVE_LABELS } from "@/lib/templates/save-state";
import { FreezeTemplateButton } from "./dynamic/freeze-template-button";
import { RuleChips, RuleWarningAlert } from "./dynamic/rule-chips";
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
  const [template, friends, mine] = await Promise.all([
    getTemplate(templateId),
    listFriends(),
    listTemplates(userId, "all", templateId), // рядок для кнопок «того, хто дивиться»
  ]);
  if (!template) notFound();

  // Динамічний: картки підбираються за правилом з каталогу, розділи — за альбомами (без збереження в БД).
  const dynamic = template.kind === "dynamic" && template.rule !== null ? template.rule : null;
  let itemsRes: { error: boolean } = { error: false };
  let sections: TemplateSectionData[] = template.sections;
  let items: TemplateItem[] = [];
  let dynamicInfo: {
    chips: ReturnType<typeof describeRuleChips>;
    warnings: ReturnType<typeof ruleWarnings>;
    matchedTotal: number;
    catalogDown: boolean;
    freeze: { cards: number; sections: number } | null;
    freezeReason: string | undefined;
  } | null = null;
  if (!dynamic) {
    const manualRes = await listTemplateItems(templateId, owner.id);
    itemsRes = manualRes;
    items = manualRes.items;
  } else {
    const [ruleRes, groups, members, albums, tags] = await Promise.all([
      listRuleItems(dynamic, owner.id),
      listGroups(),
      listAllMembers(),
      listAllAlbums(),
      listTags(),
    ]);
    const catalog = { groups, members, albums, tags };
    const built = buildDynamicSections(ruleRes.items);
    sections = built.sections;
    items = built.items;
    itemsRes = { error: ruleRes.error };
    const isAuthor = template.created_by === userId;
    // «Заморозити» бачить лише автор: знімок рахуємо тільки йому.
    const frozen = isAuthor ? freezePayload(ruleRes.items) : null;
    const tooMany = ruleRes.matchedTotal > TEMPLATE_RULE_LIMITS.cardsTotal;
    // Збій читання каталогу ([]) — це не «усе видалено»: не показуємо хибних попереджень.
    const catalogDown = catalogUnavailable(dynamic, catalog);
    const canFreeze = frozen !== null && frozen.ok && !tooMany;
    dynamicInfo = {
      chips: catalogDown ? [] : describeRuleChips(dynamic, catalog),
      warnings: catalogDown ? { groupMissing: false, missing: [] } : ruleWarnings(dynamic, catalog),
      matchedTotal: ruleRes.matchedTotal,
      catalogDown,
      freeze: canFreeze ? { cards: frozen.totalCards, sections: frozen.sections.length } : null,
      freezeReason:
        canFreeze || frozen === null ? undefined : "Забагато для звичайного темплейту (максимум 50 розділів і 1000 карток) — звузьте правило",
    };
  }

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

  const view = buildTemplateView(sections, items, show);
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
              {dynamicInfo && (
                <Badge tone="accent" icon={Sparkles}>
                  Динамічний
                </Badge>
              )}
              <Badge>{SAVE_LABELS.author}</Badge>
              <Link href={templateEditHref(template.id)} className={buttonClasses({ variant: "secondary" })}>
                <Pencil size={16} strokeWidth={1.75} aria-hidden="true" />
                {dynamicInfo ? "Змінити правило" : "Редагувати"}
              </Link>
              {dynamicInfo && (
                <FreezeTemplateButton
                  templateId={template.id}
                  cards={dynamicInfo.freeze?.cards ?? 0}
                  sections={dynamicInfo.freeze?.sections ?? 0}
                  disabledReason={dynamicInfo.freezeReason}
                />
              )}
            </>
          ) : (
            <>
              {dynamicInfo && (
                <Badge tone="accent" icon={Sparkles}>
                  Динамічний
                </Badge>
              )}
            <TemplateSaveButton
              templateId={template.id}
              title={template.title}
              saved={saveState === "saved"}
              variant="full"
            />
            </>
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
        {dynamicInfo && <RuleChips chips={dynamicInfo.chips} />}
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
      {dynamicInfo?.catalogDown && <InlineAlert tone="danger">{CATALOG_UNAVAILABLE_MESSAGE}</InlineAlert>}
      {dynamicInfo && hasRuleWarnings(dynamicInfo.warnings) && (
        <RuleWarningAlert warnings={dynamicInfo.warnings} templateId={template.id} isAuthor={authorIsMe} />
      )}
      {dynamicInfo && dynamicInfo.matchedTotal > TEMPLATE_RULE_LIMITS.cardsTotal && (
        <InlineAlert tone="warning">
          Під правило підходить {dynamicInfo.matchedTotal} карток, показано перші {TEMPLATE_RULE_LIMITS.cardsTotal}.
          Звузьте правило.
        </InlineAlert>
      )}
      {itemsRes.error ? (
        <InlineAlert tone="danger">Не вдалося завантажити картки. Спробуйте оновити сторінку.</InlineAlert>
      ) : view.sections.length === 0 ? (
        dynamicInfo ? (
          // Видалений гурт: лише попередження вище, а не «порожньо».
          dynamicInfo.warnings.groupMissing ? null : (
            <EmptyState
              icon={LayoutTemplate}
              title="Зараз під правило не підходить жодна картка"
              description="Нові картки з'являться тут самі"
              action={
                authorIsMe ? (
                  <Link href={templateEditHref(template.id)} className={buttonClasses({ variant: "secondary" })}>
                    Змінити правило
                  </Link>
                ) : undefined
              }
            />
          )
        ) : (
          <EmptyState icon={LayoutTemplate} title="У темплейті ще немає розділів" />
        )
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

import Link from "next/link";
import { LayoutTemplate, Plus } from "lucide-react";
import { Avatar } from "@/components/avatar";
import { buttonClasses } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { InlineAlert } from "@/components/ui/inline-alert";
import { PageHeader } from "@/components/ui/page-header";
import { PeopleSwitcher } from "@/components/groups/people-switcher";
import type { ViewOwner } from "@/lib/auth/view-owner";
import { sortFriends } from "@/lib/friends/list";
import { listFriends } from "@/lib/friends/queries";
import { CATALOG_TEMPLATES_HREF, NEW_TEMPLATE_HREF, templatesBaseHref } from "@/lib/templates/links";
import { listTemplates } from "@/lib/templates/queries";
import type { TemplateScope } from "@/lib/types/template";
import { TemplateTile } from "./template-tile";

/**
 * Спільний вміст сіток: `/templates` і `/u/<x>/templates` (scope `mine`, прогрес власника сторінки)
 * та `/catalog/templates` (scope `all`, без прогресу). Кнопки на плитках завжди стосуються мене.
 */
export async function TemplatesGridView({
  ctx,
  scope,
  showHeading = true,
}: {
  ctx: ViewOwner;
  scope: TemplateScope;
  /** У каталозі заголовок і кнопка «Новий темплейт» живуть у layout/сторінці. */
  showHeading?: boolean;
}) {
  const { owner, isOwner, basePath, userId } = ctx;
  const [res, friends] = await Promise.all([listTemplates(owner.id, scope), listFriends()]);

  const sorted = friends.error ? [] : sortFriends(friends.items, userId);
  const counts =
    scope === "mine" && sorted.length > 1
      ? await Promise.all(sorted.map((f) => listTemplates(f.id, "mine")))
      : [];
  const switcher = sorted.length > 1 && scope === "mine"
    ? sorted.map((f, i) => ({
        id: f.id,
        label: f.isMe ? "Ви" : f.display_name,
        count: counts[i]?.items.length ?? 0,
        countAria: `${counts[i]?.items.length ?? 0} темплейтів`,
        href: templatesBaseHref(f.isMe ? null : f.username),
        active: f.id === owner.id,
        name: f.display_name,
        avatarUrl: f.avatar_url,
      }))
    : [];

  const heading = !showHeading ? null : isOwner ? (
    <PageHeader
      icon={LayoutTemplate}
      title="Мої темплейти"
      actions={
        <Link href={NEW_TEMPLATE_HREF} className={buttonClasses()}>
          <Plus size={16} strokeWidth={1.75} aria-hidden="true" />
          Новий темплейт
        </Link>
      }
    />
  ) : (
    <PageHeader
      icon={LayoutTemplate}
      leading={<Avatar url={owner.avatar_url} name={owner.display_name} size={48} alt="" />}
      title={`Темплейти ${owner.display_name}`}
    />
  );

  if (res.error) {
    return (
      <div className="space-y-6">
        {heading}
        <InlineAlert tone="danger">
          Не вдалося завантажити темплейти. Спробуйте оновити сторінку.
        </InlineAlert>
      </div>
    );
  }

  const empty =
    scope === "all" ? (
      <EmptyState
        icon={LayoutTemplate}
        title="Темплейтів ще немає"
        action={
          <Link href={NEW_TEMPLATE_HREF} className={buttonClasses()}>
            Створити перший
          </Link>
        }
      />
    ) : isOwner ? (
      <EmptyState
        icon={LayoutTemplate}
        title="У вас ще немає темплейтів"
        action={
          <div className="flex flex-wrap justify-center gap-2">
            <Link href={NEW_TEMPLATE_HREF} className={buttonClasses()}>
              Створити
            </Link>
            <Link href={CATALOG_TEMPLATES_HREF} className={buttonClasses({ variant: "secondary" })}>
              Переглянути темплейти друзів
            </Link>
          </div>
        }
      />
    ) : (
      <EmptyState icon={LayoutTemplate} title={`У ${owner.display_name} ще немає темплейтів`} />
    );

  return (
    <div className="space-y-6">
      {switcher.length > 0 && <PeopleSwitcher options={switcher} label="Чиї темплейти" />}
      {heading}
      {res.items.length === 0 ? (
        empty
      ) : (
        <div className="@container">
          <ul className="grid grid-cols-1 gap-4 @xl:grid-cols-2 @3xl:grid-cols-3 @6xl:grid-cols-4">
            {res.items.map((t) => (
              <li key={t.id} className="min-w-0">
                <TemplateTile
                  template={t}
                  // З каталогу й зі свого списку — мій перегляд; зі сторінки друга — перегляд друга.
                  viewHref={scope === "all" ? templatesBaseHref(null) : basePath}
                  viewerId={userId}
                  // Каталог — бібліотека темплейтів без прогресу (фідбек №2, п. 8).
                  showProgress={scope === "mine"}
                />
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

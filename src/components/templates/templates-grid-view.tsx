import Link from "next/link";
import { Avatar } from "@/components/avatar";
import { PeopleSwitcher } from "@/components/groups/people-switcher";
import type { ViewOwner } from "@/lib/auth/view-owner";
import { sortFriends } from "@/lib/friends/list";
import { listFriends } from "@/lib/friends/queries";
import { CATALOG_TEMPLATES_HREF, NEW_TEMPLATE_HREF, templatesBaseHref } from "@/lib/templates/links";
import { listTemplates } from "@/lib/templates/queries";
import type { TemplateScope } from "@/lib/types/template";
import { TemplateTile } from "./template-tile";

const BUTTON =
  "rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-700";

/**
 * Спільний вміст сіток: `/templates` і `/u/<x>/templates` (scope `mine`, прогрес власника сторінки)
 * та `/catalog/templates` (scope `all`, прогрес мій). Кнопки на плитках завжди стосуються мене.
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
        href: templatesBaseHref(f.isMe ? null : f.username),
        active: f.id === owner.id,
      }))
    : [];

  const heading = !showHeading ? null : isOwner ? (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h1 className="text-2xl font-semibold text-zinc-900">Мої темплейти</h1>
      <Link href={NEW_TEMPLATE_HREF} className={BUTTON}>
        Новий темплейт
      </Link>
    </div>
  ) : (
    <div className="flex flex-wrap items-center gap-3">
      <Avatar url={owner.avatar_url} name={owner.display_name} size={40} alt="" />
      <h1 className="min-w-0 break-words text-2xl font-semibold text-zinc-900">
        Темплейти {owner.display_name}
      </h1>
    </div>
  );

  if (res.error) {
    return (
      <div className="space-y-6">
        {heading}
        <p className="text-sm text-danger-ink" role="alert">
          Не вдалося завантажити темплейти. Спробуйте оновити сторінку.
        </p>
      </div>
    );
  }

  const empty =
    scope === "all" ? (
      <div className="space-y-2 text-sm text-muted">
        <p>Темплейтів ще немає</p>
        <Link href={NEW_TEMPLATE_HREF} className="underline">
          Створити перший
        </Link>
      </div>
    ) : isOwner ? (
      <div className="space-y-2 text-sm text-muted">
        <p>У вас ще немає темплейтів</p>
        <p className="flex flex-wrap gap-4">
          <Link href={NEW_TEMPLATE_HREF} className="underline">
            Створити
          </Link>
          <Link href={CATALOG_TEMPLATES_HREF} className="underline">
            Переглянути темплейти друзів
          </Link>
        </p>
      </div>
    ) : (
      <p className="text-sm text-muted">У {owner.display_name} ще немає темплейтів</p>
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
                />
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

# Етап D: «Мої гурти» і сторінка гурту з альбомами

## Мета
Нова вкладка «Мої гурти» показує гурти й соло-виконавців, які є в колекції користувача. Сторінка гурту працює як «біндер»: праворуч панель альбомів (обкладинка, назва, рік, від новіших до старіших), у центрі картки, згруповані за альбомами, фільтр за учасницею, а клік по альбому показує те саме в межах одного альбому. Статистика гурту з етапу A лишається на окремій підвкладці. Гурти друга мають окремі адреси під `/u/<username>/…`.

Пункт фідбеку: 7, друга половина (`docs/feedback-01.md`). Модель даних — з етапу C (`docs/features/08-catalog-cards.md`): спільний каталог `cards`, записи `collection_items` зі статусами, view `collection_cards`, статистика рахує лише `have`.

## Рішення користувача (2026-12-03) — мають пріоритет над текстом нижче
1. **Статистика гурту — окрема вкладка** `/groups/[id]/stats` поруч із «Картки».
2. **Гурти друга — окремі адреси:** `/u/<username>/groups`, `/u/<username>/groups/[id]`, `/u/<username>/groups/[id]/stats`. `/groups` і `/groups/[id]` показують **лише мої** гурти, параметра `?user=` там більше немає. Старі посилання `/groups/<id>?user=<username>` редіректять на `/u/<username>/groups/<id>`.
3. **Панель альбомів** показує лише альбоми, з яких у власника є картки (have + shipping).
4. **«Мої гурти» впорядковані за кількістю карток** (`have` desc → назва → id).

## Огляд рішень

### Маршрути
| URL | Що показує |
|---|---|
| `/groups` | «Мої гурти»: сітка плиток гуртів/соло з моєї колекції (**нова** сторінка) |
| `/groups/[id]` (`?member=<uuid>&album=<uuid\|none>`) | моя сторінка гурту: панель альбомів, картки за альбомами, фільтр учасниці (**переписується**; зараз тут статистика) |
| `/groups/[id]/stats` | моя статистика гурту (діаграми «За альбомами», «За учасницями»), **переноситься** з `/groups/[id]` без змін логіки |
| `/u/[username]/groups` | «Гурти <ім'я>» (**нова**) |
| `/u/[username]/groups/[id]` (`?member=&album=`) | сторінка гурту друга (**нова**) |
| `/u/[username]/groups/[id]/stats` | статистика гурту друга (**нова**) |

`/u/<я>/groups…` показує мій власний вигляд **без редиректу**, як `/u/<я>/collection` (рішення з HANDOFF §7). Посилання всередині лишаються в межах `/u/<я>/groups`, бо базовий шлях береться з маршруту, як `basePath` у `CollectionView`.

Чому `stats` окремий підмаршрут: сторінка гурту з усіма картками довга, тож діаграми внизу ніхто не побачить. Окремий URL має власний Suspense і не вантажить картки.

### Як уникнути дублювання між `/groups/…` і `/u/[username]/groups/…`
Маршрутні файли тонкі. Вони лише визначають **власника** й **базовий шлях**, а весь вміст малюють спільні серверні компоненти в `src/components/groups/`:

| Спільний компонент | Пропи |
|---|---|
| `MyGroupsView` | `owner: { id, username, display_name, avatar_url }`, `isOwner`, `basePath` |
| `GroupBinderView` | `groupId`, `owner`, `isOwner`, `basePath`, `rawParams` (member/album) |
| `GroupStatsPageView` | `groupId`, `owner`, `isOwner`, `basePath`; всередині наявний `GroupStatsView` |
| `GroupHeader` (у двох останніх) | `group`, `owner`, `isOwner`, `basePath`, `tab: 'cards' \| 'stats'`, `counts`, `switcher` |

Розв'язання власника — один хелпер `src/lib/groups/owner.ts` (`server-only`):
- `resolveGroupsOwner({ kind: 'me' })`: `requireUser()` → власник = поточний користувач (профіль через наявний `getProfile`/`getCurrentUser…`, на розсуд developer), `basePath = '/groups'`, `isOwner = true`.
- `resolveGroupsOwner({ kind: 'user', segment })`: `requireUser()` + `parseUsernameSegment` → `getProfileByUsername` → `null` дає `notFound()`; `basePath = '/u/<username>/groups'`, `isOwner = owner.id === user.id`.

Обидва спершу роблять `await connection()` (`requireUser` уже робить). Шість маршрутних `*-content.tsx` по 10–15 рядків: `resolveGroupsOwner` → спільний View.

Посилання — чисті функції (одне місце, `src/lib/friends/links.ts`):
- `groupsBaseHref(username: string | null)` → `/groups` або `/u/<username>/groups` (з `encodeURIComponent`);
- `groupHref(basePath, groupId, { memberId?, albumId? })` → `<base>/<id>?member=…&album=…` (порядок стабільний, порожні не пишемо);
- `groupStatsHref(basePath, groupId)` → `<base>/<id>/stats`. Сигнатура змінюється: замість `(groupId, username)` тепер `(basePath, groupId)`.

Перемикач людей «Ви · N / Друг · M» (на сторінці гурту — з `listGroupOwnerTotals`, на списку гуртів — з `listFriends`) будує посилання через `groupsBaseHref(f.isMe ? null : f.username)` і **зберігає поточний таб** (cards/stats), а `member`/`album` скидає.

### Старі посилання `?user=`
Редирект у `next.config.ts` (`redirects()`, вже є запис для `/cards/new`):
```ts
{
  source: '/groups/:id',
  has: [{ type: 'query', key: 'user', value: '(?<user>[A-Za-z0-9_]{3,20})' }],
  destination: '/u/:user/groups/:id',
  permanent: false,
}
```
- Перевірено за `node_modules/next/dist/docs/01-app/03-api-reference/05-config/01-next-config-js/redirects.md`. `has` з `type: 'query'` і named capture `(?<user>…)` дає `:user` у destination. Query **пробрасується** в destination, тож отримаємо `/u/ann/groups/<id>?user=ann`. Нові сторінки параметр `user` ігнорують, тому це нешкідливо.
- Регекс відповідає `USERNAME_RE` (`^[a-z0-9_]{3,20}$` у `src/lib/profile/validation.ts`) з великими літерами: `parseUsernameSegment` нормалізує регістр, як раніше `parseUserParam`. Developer перевіряє, чи `value` якориться повністю (`?user=ann!!` не має редіректити на `/u/ann…`). Якщо ні — `^(?<user>…)$`.
- `?user=` з недійсним значенням або порожнє → редиректу немає → `/groups/<id>` показує мій вигляд і ігнорує параметр (раніше було 404; тепер м'якше, і це прийнятно).
- `?user=<мій username>` → `/u/<я>/groups/<id>` = мій вигляд (див. вище).
- Свідомо **не** редіректимо `/groups/<id>/stats?user=` і `/groups?user=`, бо таких адрес раніше не існувало.
- `parseUserParam` після цього етапу ніде не використовується на сторінках гуртів. Видалити його разом із тестами, якщо більше ніде не потрібен (developer перевіряє grep-ом).

### Пункт меню
`main-nav.tsx`: «Колекція · **Мої гурти** · Каталог · Додати».

Підсвічування узгоджене з наявною логікою «Колекції» (`/u/*/collection` підсвічує «Колекцію», бо пункт означає **розділ**, а чия це колекція, видно з заголовка й панелі друзів):
- «Мої гурти» активне для `/groups`, `/groups/**` **і** `/u/<username>/groups`, `/u/<username>/groups/**`;
- заголовок сторінки друга — «Гурти <ім'я>», а панель друзів (`activeUsernameFromPath` уже розбирає `/u/<x>/…`) підсвічує друга;
- профіль `/u/<x>` не підсвічує жодного пункту, як зараз.

Щоб логіка не розходилась, винести матчінг у чисту функцію `navSection(pathname): 'collection' | 'groups' | 'catalog' | 'add' | null` (`src/lib/nav.ts`, з тестами). Регекси: `^/u/[^/]+/collection(/|$)`, `^/u/[^/]+/groups(/|$)`, `^/groups(/|$)` тощо. Нинішній `endsWith('/collection')` замінити на регекс (поведінка та сама). На вузькому екрані в хедері чотири пункти плюс лого й аватар: `flex-wrap` / `gap-3` у `MainNav`, перевірити на 375px.

### Які статуси показуємо
| Місце | Картки | Лічильники |
|---|---|---|
| списки гуртів — плитки | гурт є в списку, якщо в колекції є хоч одна картка `have` або `shipping` | число = лише `have` («12 карток»); якщо `have = 0`, а `shipping > 0` — підпис «Лише в дорозі» |
| сторінка гурту — картки | `have` + `shipping` (як «Мої» в `/cards`), на плитці `shipping` наявний `StatusBadge` «В дорозі» | шапка: «У вас / У <ім'я> N карток цього гурту» (лише `have`) + «· M в дорозі», якщо M > 0 |
| панель альбомів, чипи учасниць | — | лише `have`; `shipping` — дрібно «+M в дорозі» |
| Wishlist | на сторінці гурту не показуємо | посилання «Wishlist цього гурту →» на `<collectionHrefFor(...)>?group=<id>&status=wishlist`, без підрахунку |

`COUNTED_STATUSES` (`['have']`) і `OWNED_STATUSES` (`['have','shipping']`) уже є в `src/lib/collection/status.ts`. Нових констант не вводимо.

### Звідки потрапити
- Меню «Мої гурти» → `/groups`.
- Профіль (`profile-view.tsx`): біля «Колекція за групами» нове посилання «Усі гурти →» → `groupsBaseHref(isOwner ? null : owner.username)`. «Сторінка групи →» → `groupHref(groupsBaseHref(...), groupId)` (картки гурту, а не діаграми).
- Плитки на `/u/<x>/groups` ведуть на `/u/<x>/groups/<id>`; картки друга → `/cards/<id>?from=<username>` (наявний проп `fromUsername`).
- `/add/catalog` («/groups/<id>») — без змін, моя сторінка гурту.

### Сторінка гурту: поведінка
- **Фільтр учасниці** (`member`): чипи «Усі · <учасниця> …» (з фото `members.photo_path` через `CatalogImage`, якщо є). У списку лише учасниці, що є в картках власника цього гурту (have+shipping), за іменем (uk). Картки «Уся група» (`member_id = null`) видно лише в «Усі». Для соло (`kind = 'solo'`) чипів немає, і `member` ігнорується.
- **Панель альбомів** (рішення 3): лише альбоми, з яких у власника є картки цього гурту (have+shipping), відсортовані `compareAlbumsByRelease` (рік desc → `release_date` desc → назва → id). Пункт: обкладинка (`CatalogImage`, size-12), назва, рік (`albumYearLabel`), лічильник `have` з урахуванням фільтра учасниці. Альбоми, де за поточною учасницею 0 карток, лишаються (панель не «стрибає»), але приглушені. Першим іде «Усі альбоми», останнім — «Без альбому» (`album=none`), якщо такі картки є.
- **Основна область**: секції за альбомами в тому самому порядку. Заголовок секції: обкладинка, назва, рік, «N карток». Картки в секції: учасниця (uk; «Уся група» в кінці) → назва версії (uk) → id. «Без альбому» завжди остання. Порожні за фільтром секції не рендеримо.
- **Обраний альбом** (`album=<uuid>|none`): одна секція з більшою обкладинкою (size-24) і посиланням «← Усі альбоми». Фільтр учасниці зберігається при перемиканні альбому, і навпаки.
- **Невідомі значення** (`member`/`album`, яких немає в картках гурту, не-uuid): ігноруємо, як `sanitizeCollectionFilters` (без 404 і без редиректу). Якщо обраний альбом за фільтром учасниці порожній — «У цьому альбомі немає карток <учасниці>» і посилання «Показати всіх учасниць».
- **Порожній гурт** (гурт є в каталозі, у власника нічого з have/shipping): «У вас ще немає карток цього гурту» + «Переглянути в каталозі →» (`/catalog?group=<id>`) + «Додати картку» (`/add`). Для друга — «У <ім'я> немає карток цього гурту».
- **Посилання** в шапці: «Переглянути в колекції →» (`collectionHrefFor(isOwner, username)` з `group`, `member`, `album`; для `album=none` — без album) і «Керувати гуртом у каталозі» (як зараз).
- **Пагінації немає**: для групування потрібні всі картки гурту. Ліміт запиту — 1000 рядків (стандартний `max-rows` Supabase). Якщо прийшло рівно 1000, показуємо попередження «Показано перші 1000 карток. Повний список — у Колекції →». Фото — `CardImage` (next/image, `unoptimized`, lazy за замовчуванням).

### Сторінка «Мої гурти» / «Гурти <ім'я>»
- Плитка: зображення, назва, лічильник, мітка «Соло» для `kind = 'solo'`. Зображення: для соло — фото учасниці (`members.photo_path`); для гурту — обкладинка найновішого альбому з колекції власника, що має обкладинку, інакше найновіша обкладинка гурту в каталозі, інакше плейсхолдер-літера (`CatalogImage` це вже вміє).
- Сортування (рішення 4): `have` desc → назва (uk) → id. Гурти «Лише в дорозі» — у кінці.
- Згори — перемикач людей «Ви · N · Друг · M» (N = `have` з `listFriends()`, він уже кешований і викликається layout-ом).
- Порожньо: «У вас ще немає карток» + «Додати першу картку» (`/add`) / «Переглянути каталог» (`/catalog`). Для друга — «У <ім'я> ще немає карток».

### Запити — без нових міграцій
Усе потрібне вже є у view з `security_invoker` і грантах етапу C:

| Дані | Джерело | Хелпер |
|---|---|---|
| картки гурту власника (have+shipping) | `collection_cards`: `.eq('owner_id').eq('group_id').in('status', OWNED_STATUSES).order('created_at', desc).order('id', desc).limit(1000)`, колонки `COLUMNS + album_id` | **новий** `listGroupCollectionCards(ownerId, groupId)` у `src/lib/collection/queries.ts` → `{ items: GroupCard[]; truncated: boolean; error: boolean }` |
| гурт (404 / помилка) | `groups` | наявний `getGroupBasic` (кидає при помилці БД, `null` → 404) |
| метадані альбомів (обкладинка, рік, дата) і учасниць (фото) | `albums`, `members` | наявний `getGroupWithChildren` (кешований). Помилки лише логуються, тому fallback — назва альбому з картки (`album_title`) без обкладинки й року |
| перемикач людей на сторінці гурту | `collection_album_stats` | наявний `listGroupOwnerTotals` |
| список гуртів власника (have+shipping) | `collection_facets` kind=group | наявний `listCollectionFacets(ownerId, null, 'owned')` |
| лічильники `have` за гуртами й альбомами | `collection_album_stats` | наявний `listAlbumStats(ownerId)` + `groupTotals` |
| kind гуртів, фото соло, обкладинки | `groups`, `members`, `albums` | наявні кешовані `listGroups`, `listAllMembers`, `listAllAlbums` |
| перемикач людей на списку гуртів | `profile_card_counts` | наявний `listFriends` |

`GroupCard = CardListItem & { album_id: string | null }` — окремий тип, щоб не чіпати `CardListItem` і всі його конструктори. `collection_cards` уже має `album_id`.

Якщо колись знадобляться лічильники Wishlist чи `shipping` на списку гуртів без зайвих запитів, тоді — нове view `collection_group_counts` (`security_invoker = true`, `revoke all … from public, anon, authenticated; grant select … to authenticated`). Зараз **не робимо**.

### Next.js 16 (cacheComponents) — перевірено
- Context7 `/vercel/next.js` v16 (guides/migrating-to-cache-components, optimizing-the-static-shell): `params` і `searchParams` — Promise. Page передає їх **без await** у компонент усередині `<Suspense>`, `await` — там. Доступ поза Suspense дає `blocking-prerender-runtime`.
- `04-functions/connection.md`: компонент із `connection()` має бути під Suspense. Кожен `*-content.tsx` спершу `await connection()` (через `resolveGroupsOwner` → `requireUser`), потім `Promise.all([...])` із Supabase-запитами (HANDOFF §5.2). Запит карток залежить від `owner.id`, тож йде другою хвилею.
- Context7 `link.mdx`: `<Link scroll={false}>` для чипів учасниць (сторінка не стрибає вгору). Пункти панелі альбомів — зі звичайним `scroll` (на телефоні панель зверху, і прокрутка до вмісту потрібна).
- Фільтри — звичайні `<Link>`, `href` збирає чиста функція. Клієнтських компонентів і `router.replace` не треба, «назад» працює природно.
- `05-config/01-next-config-js/redirects.md`: `has` / `type: 'query'` / named capture; query пробрасується в destination; `permanent: false` (307).
- `04-functions/revalidatePath.md`: записи колекції вже роблять `revalidatePath("/", "layout")`, що покриває `/groups/**` і `/u/**`. В `add/catalog/actions.ts`, де є `revalidatePath(`/groups/${id}`)`, додати `revalidatePath(`/groups/${id}/stats`)` і `revalidatePath("/groups")`; для сторінок друзів — `revalidatePath("/u/[username]/groups", "layout")` (шаблон з динамічним сегментом вимагає `type`). Те саме для змін альбому (назва, дата, обкладинка) і фото учасниці. Developer перевіряє, що `type: 'layout'` для шляху без власного `layout.tsx` працює. Інакше — `revalidatePath("/", "layout")`, як у `cards/actions.ts`.

### Адаптивність
- Сітка сторінки гурту: `grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_16rem] gap-8`. Панель альбомів у DOM **перша** (`<nav aria-label="Альбоми">`); на `lg+` — `lg:order-last lg:sticky lg:top-6 lg:max-h-[calc(100vh-3rem)] lg:overflow-y-auto`, вертикальний список.
- Нижче `lg` — горизонтальна стрічка зверху (`flex overflow-x-auto snap-x`, пункти ~7rem: обкладинка + назва у 2 рядки + рік). Обраний пункт виділено рамкою й `aria-current="page"`. `<details>` не використовуємо, бо на десктопі його не утримати відкритим без JS.
- Чипи учасниць — `flex flex-wrap gap-2`; для великих гуртів на телефоні — `overflow-x-auto` в один рядок.
- Сітка карток: наявний `CollectionGrid` + новий необов'язковий проп `className`; на сторінці гурту `grid-cols-2 sm:grid-cols-3 xl:grid-cols-4` (на `xl` праворуч ще панель друзів, контенту ~670px).
- Списки гуртів: `grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5`, квадратні зображення.

## Зміни в базі
**Немає.** Міграцій не додаємо. RLS і гранти етапу C покривають читання `collection_cards`, `collection_facets`, `collection_album_stats`, `groups`, `members`, `albums` для всіх з білого списку.

## Файли

### Створити — чиста логіка
| Файл | Призначення |
|---|---|
| `src/lib/groups/binder.ts` | **чисті** функції (без `server-only` і Supabase): `parseGroupPageParams(raw) → { memberId: string \| null; albumId: string \| 'none' \| null }` (перше значення, uuid → lowercase, інакше null); `sanitizeGroupPageParams(p, { memberIds, albumIds, hasNoAlbum, isSolo })`; `filterByMember(cards, memberId)`; `countStatuses(cards) → { have, shipping }`; `compareCardsInAlbum(a, b)` (учасниця uk, null в кінці → caption uk → id); `buildAlbumSections(cards, albumMeta: Map<id, Album>) → Section[]` (`{ key: id \| 'none', album: { id, title, year, cover_path } \| null, cards, have, shipping }`, порядок `compareAlbumsByRelease`, `none` останнім, fallback на `album_title`); `buildAlbumPanel(allCards, filteredCards, albumMeta) → PanelItem[]` (альбоми з allCards; лічильники з filteredCards; `dimmed`); `buildMemberChips(cards, members) → { id, name, photo_path, have }[]` (uk) |
| `src/lib/groups/binder.test.ts` | Vitest |
| `src/lib/groups/my-groups.ts` | `buildMyGroups({ facetGroups, albumStats, groups, members, albums }) → GroupTile[]` (`{ id, name, kind, have, onlyShipping, image_path }`); `pickGroupImage(...)`; `compareGroupTiles` (have desc → name uk → id; `onlyShipping` в кінці) |
| `src/lib/groups/my-groups.test.ts` | Vitest |
| `src/lib/nav.ts` | `navSection(pathname)` для `MainNav` |
| `src/lib/nav.test.ts` | Vitest |

### Створити — серверне
| Файл | Призначення |
|---|---|
| `src/lib/groups/owner.ts` | `server-only`: `resolveGroupsOwner({ kind: 'me' } \| { kind: 'user', segment })` → `{ user, owner, isOwner, basePath }` або `notFound()` |
| `src/components/groups/my-groups-view.tsx` | спільний вміст списку гуртів: другою хвилею `Promise.all([listCollectionFacets(owner.id, null, 'owned'), listAlbumStats(owner.id), listGroups(), listAllMembers(), listAllAlbums(), listFriends()])` → `buildMyGroups`; заголовок «Мої гурти» / «Гурти <ім'я>», перемикач людей, сітка `GroupTile`, порожні стани; помилка фасетів чи статистики → `role="alert"` «Не вдалося завантажити гурти…» |
| `src/components/groups/group-binder-view.tsx` | спільний вміст сторінки гурту: `Promise.all([getGroupBasic(id), getGroupWithChildren(id), listFriends(), listGroupOwnerTotals(id), listGroupCollectionCards(owner.id, id)])`; `null` → `notFound()`; `sanitizeGroupPageParams` → `filterByMember` → `buildAlbumSections` / `buildAlbumPanel` / `buildMemberChips`; рендер `GroupHeader tab="cards"` + чипи + сітка (панель + секції) + попередження `truncated` + порожні стани |
| `src/components/groups/group-stats-page-view.tsx` | **перенесений** вміст нинішнього `group-content.tsx`: `GroupHeader tab="stats"` + `GroupStatsView` |
| `src/components/groups/group-header.tsx` | серверний, без запитів: `<h1>` назва, фото соло, рядок лічильника, посилання на профіль друга (якщо не власник), перемикач людей (зберігає таб, скидає фільтри), таби «Картки · Статистика» (`aria-current`), «Керувати гуртом у каталозі» |
| `src/components/groups/album-panel.tsx` | `<nav aria-label="Альбоми">`: «Усі альбоми», пункти, «Без альбому» |
| `src/components/groups/member-chips.tsx` | чипи-посилання (`scroll={false}`, `aria-current`) |
| `src/components/groups/album-section.tsx` | заголовок секції + `CollectionGrid` (`fromUsername`, якщо не власник) |
| `src/components/groups/group-tile.tsx` | плитка списку (`CatalogImage`, назва, лічильник, «Соло», «Лише в дорозі») |
| `src/components/groups/groups-skeleton.tsx` | `MyGroupsSkeleton`, `GroupBinderSkeleton` |

### Створити — маршрути (тонкі: Suspense → content → `resolveGroupsOwner` → View)
| Файл | Власник / basePath |
|---|---|
| `src/app/(app)/groups/page.tsx` + `my-groups-content.tsx` | `{ kind: 'me' }` → `/groups` |
| `src/app/(app)/groups/[id]/stats/page.tsx` + `stats-content.tsx` | `{ kind: 'me' }`; `isUuid(id)` інакше `notFound()` |
| `src/app/(app)/u/[username]/groups/page.tsx` + `user-groups-content.tsx` | `{ kind: 'user', segment }` → `/u/<username>/groups` |
| `src/app/(app)/u/[username]/groups/[id]/page.tsx` + `user-group-content.tsx` | те саме + `isUuid(id)` |
| `src/app/(app)/u/[username]/groups/[id]/stats/page.tsx` + `user-group-stats-content.tsx` | те саме |
| `src/app/(app)/u/[username]/groups/[id]/not-found.tsx` | «Гурт або користувача не знайдено» (як `groups/[id]/not-found.tsx`). Він же ловить невідомий username на маршрутах `…/[id]`; для `/u/<x>/groups` без `[id]` невідомий username ловить `u/[username]/not-found.tsx` |

### Змінити
| Файл | Зміна |
|---|---|
| `src/app/(app)/main-nav.tsx` | пункт «Мої гурти» (`/groups`), матчінг через `navSection`, `flex-wrap` |
| `next.config.ts` | редирект `/groups/:id` з `has` query `user` → `/u/:user/groups/:id` (див. вище) |
| `src/app/(app)/groups/[id]/page.tsx` | fallback → `GroupBinderSkeleton` |
| `src/app/(app)/groups/[id]/group-content.tsx` | замінити на тонкий: `{ kind: 'me' }` → `GroupBinderView`. `?user=` більше не читається (його обробляє редирект) |
| `src/lib/collection/queries.ts` | `listGroupCollectionCards` (перевикористати `toCardListItem` + `album_id`) |
| `src/lib/types/card.ts` | `export type GroupCard = CardListItem & { album_id: string \| null }` |
| `src/components/collection/collection-grid.tsx` | необов'язковий проп `className` |
| `src/lib/friends/links.ts` (+ `links.test.ts`, `links.edge.test.ts`) | нові `groupsBaseHref`, `groupHref`; `groupStatsHref(basePath, groupId)` → `<base>/<id>/stats`; тести оновити (екранування username у `/u/<username>/groups`) |
| `src/lib/friends/params.ts` (+ тести) | `parseUserParam` видалити, якщо більше ніде не використовується |
| `src/components/stats/profile-view.tsx` | «Сторінка групи →» → `groupHref`; нове «Усі гурти →» → `groupsBaseHref(isOwner ? null : owner.username)` |
| `src/components/stats/group-stats-view.tsx` | проп `hideTitle` (або `<h2>`), бо `<h1>` уже в `GroupHeader` |
| `src/app/(app)/add/catalog/actions.ts` | `revalidatePath` для `/groups`, `/groups/${id}/stats`, `/u/[username]/groups` (див. «Next.js 16») |
| `docs/plan.md` | маршрути `/groups…` і `/u/[username]/groups…`, редирект `?user=` |
| `HANDOFF.md` | після завершення: етап D готовий, маршрути, редирект |

Не чіпати: міграції, `collection_items`, `CollectionView`/`/cards`, `/catalog`, `/add`, `stats/slices.ts`, `card-tile.tsx` (бейдж `shipping` уже є), `friends/list.ts` (`activeUsernameFromPath` уже покриває `/u/<x>/groups…`).

## Кроки реалізації
1. [x] Перечитати `node_modules/next/dist/docs/01-app/03-api-reference/04-functions/{connection,revalidatePath,not-found}.md`, `02-components/link.md`, `05-config/01-next-config-js/redirects.md`, гайд `02-guides/migrating-to-cache-components`.
2. [x] Чисті модулі з тестами: `groups/binder.ts`, `groups/my-groups.ts`, `nav.ts`, посилання в `friends/links.ts`. `npm run test`.
3. [x] `listGroupCollectionCards` + `GroupCard`; `groups/owner.ts`.
4. [x] `GroupHeader` + `GroupStatsPageView`; перенести статистику на `/groups/[id]/stats`, `hideTitle` у `GroupStatsView`. Перевірити діаграми.
5. [x] `GroupBinderView`, `AlbumPanel`, `MemberChips`, `AlbumSection`, скелетон; переписати `/groups/[id]`.
6. [x] `MyGroupsView`, `GroupTile`, `/groups`.
7. [x] Маршрути `/u/[username]/groups`, `…/[id]`, `…/[id]/stats`, `not-found.tsx`.
8. [x] Редирект у `next.config.ts`, меню (`navSection`), посилання в профілі, `revalidatePath`, `CollectionGrid.className`, прибрати `parseUserParam`.
9. [x] `npm run lint`, `npm run test`, `npm run build`. Не має бути `blocking-prerender-*` / «1 issue» у dev.
10. [~] Ручна перевірка (нижче), `docs/plan.md`, `HANDOFF.md`. Коміт — за командою користувача.

## Як перевірити

### Unit-тести (Vitest)
`binder.test.ts`:
- `parseGroupPageParams`: `{}` → обидва null; `member=<UUID у верхньому регістрі>` → lowercase; `album=none` → `'none'`; `album=None`, `album=abc`, `member=none` → null; масив → перше значення.
- `sanitizeGroupPageParams`: невідомі member/album → null; `album=none` без карток без альбому → null; соло → `memberId = null` навіть для відомої учасниці.
- `filterByMember`: null → усі; uuid → лише її картки, без «Уся група».
- `countStatuses`: have і shipping окремо; wishlist (якщо раптом прийшов) ніде не рахується.
- `buildAlbumSections`: альбоми `2024-05-01`, `2024-11-20`, `2023` (без дати) → 2024-11 → 2024-05 → 2023; альбом без року — після всіх з роком; «Без альбому» завжди останній; у секції: учасниця А, Б, потім «Уся група»; при однаковій учасниці — caption (uk: «Є» після «Д»), потім id; альбом без метаданих (є в картці, немає в Map) → секція з `album_title` без обкладинки перед «Без альбому»; порожній вхід → `[]`; `have`/`shipping` секції правильні.
- `buildAlbumPanel`: лише альбоми з карток (рішення 3); альбом без карток обраної учасниці → `have: 0, dimmed: true`; порядок як у секціях; «Без альбому» лише за наявності.
- `buildMemberChips`: лише учасниці з карток; uk-сортування; `have` не рахує shipping; картки без учасниці чипа не дають.

`my-groups.test.ts`:
- гурт лише з `shipping` (є у фасетах, немає у статистиці) → `have: 0, onlyShipping: true`, у кінці;
- сортування have desc → назва uk → id (рішення 4);
- `pickGroupImage`: соло → фото учасниці або null; гурт → обкладинка найновішого альбому власника, що її має → найновіша в каталозі → null;
- гурт, якого немає в `listGroups` (гонка), пропускається без падіння.

`nav.test.ts`: `/groups`, `/groups/<id>`, `/groups/<id>/stats`, `/u/ann/groups`, `/u/ann/groups/<id>/stats` → `groups`; `/cards`, `/cards/<id>`, `/u/ann/collection` → `collection`; `/u/ann` → null; `/u/groups` (username «groups») → null; `/u/ann/collectionx`, `/groupsx` → null; `/catalog` → `catalog`; `/add/catalog` → `add`.

Посилання: `groupsBaseHref(null)` = `/groups`; `groupsBaseHref('ann')` = `/u/ann/groups`; `groupHref('/u/ann/groups', G, { memberId: M, albumId: 'none' })` = `/u/ann/groups/G?member=M&album=none`; `groupHref('/groups', G)` = `/groups/G`; `groupStatsHref('/groups', G)` = `/groups/G/stats`. Edge-тести: username з символами, що потребують екранування, не ламає шлях.

### Браузер (`npm run dev`, http://localhost:3000)
Тестові дані: `supabase/dev/seed_collection.sql` (є `shipping` і `wishlist`), плюс вручну в `/add/catalog`: соло-виконавець і гурт із 3 альбомами з повними датами в одному році, з обкладинками, один без обкладинки. Справжні картки не змінювати.
1. Меню: «Колекція · Мої гурти · Каталог · Додати». «Мої гурти» підсвічене на `/groups`, `/groups/<id>`, `/groups/<id>/stats` і на `/u/<друг>/groups…`; на `/u/<друг>` — нічого; на `/u/<друг>/collection` — «Колекція».
2. `/groups`: є всі гурти з have/shipping; гурт, де лише Wishlist, відсутній; «Лише в дорозі» — з підписом і в кінці; порядок за кількістю карток. Лічильник збігається з `/groups/<id>/stats` і таблицею профілю. Соло — з фото й міткою.
3. `/groups/<id>`: панель праворуч лише з альбомами, де є картки, від новіших до старіших (у межах року — за датою); обкладинки й роки; «Без альбому» внизу. Секції в тому ж порядку. Картка «В дорозі» з бейджем, Wishlist-картки немає. Шапка «N карток · M в дорозі».
4. Чип учасниці: картки й лічильники панелі змінились, сторінка не прокрутилась угору, `?member=` у URL; альбоми без її карток приглушені. «Усі» повертає все.
5. Клік по альбому: одна секція, «← Усі альбоми», `?album=`, учасниця зберігається. «Без альбому» → `album=none`. «Назад» браузера повертає попередній стан.
6. Сміття в URL (`?album=abc&member=xyz`) → як без фільтрів, без 404. Невідомий гурт → `not-found` (і в `/groups/…`, і в `/u/<друг>/groups/…`).
7. Соло: чипів немає, `?member=<uuid>` ігнорується.
8. Таб «Статистика» → `…/stats`: обидві діаграми як до етапу D; перемикач «Ви / друг» зберігає таб і скидає фільтри.
9. Друг: профіль друга → «Усі гурти →» → `/u/<друг>/groups` («Гурти <ім'я>», у панелі друзів підсвічено друга) → плитка → `/u/<друг>/groups/<id>` → картка → `/cards/<id>?from=<друг>` з «← До колекції …». `/u/<неіснуючий>/groups` → `not-found` профілю.
10. `/u/<я>/groups` і `/u/<я>/groups/<id>` — мій вигляд без редиректу («Мої гурти», «У вас …»), посилання лишаються під `/u/<я>/groups`.
11. Редирект: `/groups/<id>?user=<друг>` → `/u/<друг>/groups/<id>` (307, Network); `?user=ANN` теж; `?user=` порожнє або `?user=a!` → лишається `/groups/<id>`, мій вигляд.
12. Порожній гурт (з `/add/catalog` для гурту без моїх карток) → «У вас ще немає карток цього гурту» + посилання на каталог.
13. Зміна статусу картки («В дорозі» → «В наявності») → лічильники на `/groups` і сторінці гурту оновились. Зміна обкладинки альбому в `/add/catalog` → нова обкладинка в панелі (і в друга).
14. Вузький екран (375px через DevTools-емуляцію; HANDOFF §5.10 — `resize_window` не працює): меню переноситься, стрічка альбомів зверху гортається горизонтально, чипи не розпирають сторінку, картки у 2 колонки.
15. Немає червоного «1 issue» у dev; `npm run build` без `blocking-prerender-*`.

## Ризики
- **Розмір гурту.** Без пагінації — до 1000 карток (попередження `truncated`). Якщо колекції виростуть: для обраного альбому — серверний фільтр `.eq('album_id')`, для «усіх альбомів» — пагінація секціями.
- **Два джерела лічильників.** Список гуртів бере `have` з `collection_album_stats`, сторінка гурту рахує з карток. Обидва фільтрують `status = 'have'`; ручна перевірка п. 2 це звіряє.
- **Метадані альбомів** з `getGroupWithChildren`: при помилці — лише лог, секції йдуть із fallback (без обкладинок і років), сторінка працює.
- **Старі закладки.** `/groups/<id>` тепер ведуть на картки, а не на діаграми (свідомо). `/groups/<id>?user=…` рятує редирект; недійсний `?user=` тепер дає мій вигляд замість 404.
- **Редирект і регекс `has`.** Якщо `value` не якориться повністю, `?user=ann!!` може піти на `/u/ann…` або на неіснуючий профіль. Це закривають ручна перевірка п. 11 і явні `^…$`.
- **Шість маршрутних файлів** — свідома ціна окремих адрес (рішення 2). Логіка живе в одному місці (`components/groups/*` + `lib/groups/*`), маршрути лише вибирають власника.

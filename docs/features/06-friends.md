# Етап 6: Друзі (бокова панель, колекції та статистика друзів у режимі читання)

## Мета
На всіх сторінках застосунку є бокова панель зі списком усіх користувачів з allowlist (аватар, ім'я, кількість карток). Клік по користувачу відкриває його профіль, а звідти можна перейти до повної колекції друга (`/u/<username>/collection`), до статистики друга по групі та до карток друга. Усе в режимі читання: жодних кнопок додавання, редагування чи видалення на чужих даних.

## Затверджені рішення (відповіді користувача)
1. Панель праворуч на desktop; на вузьких екранах розкривачка «Друзі (N)» під header.
2. Порядок: ви першим, далі за ім'ям (`localeCompare('uk')`).
3. Рядок: «N карток», копії лише якщо відрізняються.
4. `/u/<я>/collection` рендерить власну колекцію без редиректу, з owner UI.
5. Статистика групи друга: `/groups/[id]?user=<username>`.
6. Перемикач власника на сторінці групи включено («Ви · 16 / Ann · 5»).
7. `revalidatePath("/", "layout")` після змін карток (коментар про лічильники в layout збережено).
8. Тестування з другим користувачем відкладено на після деплою: SQL-перевірки й сценарії нижче лишаються, seed другого користувача зараз не потрібен.
9. «← До колекції {ім'я}» веде на чисту колекцію без фільтрів.

## Рішення, що потребували відповіді користувача (історія)
Нижче рекомендації планувальника. Реалізація стартує після схвалення.

1. **Де панель.** Рекомендація: на desktop (≥1024px, `lg`) **праворуч** від контенту, шириною ~15rem, header лишається як є. Праворуч, бо ліворуч у колекції вже стоїть панель фільтрів (16rem), і дві ліві колонки поспіль читаються погано. На екранах <1024px панелі збоку немає. Замість неї під header з'являється смужка-розкривачка «Друзі (N)» (нативний `<details>`, працює без JS), яка закривається після переходу. Альтернатива: панель ліворуч.
2. **Порядок у списку.** Рекомендація: **ви першим рядком** з позначкою «Ви», далі інші за ім'ям (`localeCompare(…, 'uk')`, потім username). Альтернатива: за кількістю карток (спадання), але тоді порядок «стрибає» після кожної доданої картки.
3. **Що показує рядок.** Аватар 32px, ім'я (обрізається), під ним «71 картка» або «71 картка · 73 копії», якщо копії відрізняються (той самий `countsLabel`, що й у профілі). Користувачі без карток показуються з «0 карток».
4. **`/u/<я>/collection`.** Рекомендація: **рендерити власну колекцію без редиректу**, з заголовком «Мої картки» і кнопкою «Додати картку», як на `/cards`. Причина та сама, що на етапі 5 для `/`: `redirect()` після початку стрімінгу під `cacheComponents` стає meta-редиректом з миготінням, а редирект у `proxy.ts` потребує запиту до БД. Зате адреса `/u/<username>/collection` — це одне посилання, яким можна поділитися: друг побачить ту саму колекцію в режимі читання. `/cards` лишається «моєю» короткою адресою. Альтернатива: клієнтський редирект на `/cards`.
5. **Статистика групи друга.** Рекомендація: **`/groups/[id]?user=<username>`**, а не `/u/[username]/groups/[id]`. Обґрунтування:
   - група — це сутність спільного каталогу, а власник — лише параметр перегляду, так само як `?group=` у профілі;
   - не треба дублювати дерево маршруту (page, content, skeleton, not-found) і окремо ревалідувати новий шаблон шляху;
   - на одній сторінці можна поставити перемикач власника «Ви · 16 / Ann · 5 / Bo · 0» (див. п. 6);
   - без `?user` сторінка поводиться як зараз (ваші числа), тож старі посилання й «Статистика групи →» у каталозі не ламаються.
   Невалідний або невідомий `user` дає 404 «Групу або користувача не знайдено». `?user=<я>` показує ваш звичайний вигляд.
   **Рішення етапу 5 переглядається:** «Сторінка групи →» у профілі друга тепер **показується** і веде на `/groups/<id>?user=<username друга>`.
6. **Перемикач власника на сторінці групи** (рекомендовано, дешево). Чипи «Ви · 16», «Ann · 5», «Bo · 0» над діаграмами, активний з `aria-current`. Дані беруться з одного запиту до `collection_album_stats` по `group_id` (сума в JS) плюс уже закешованого списку друзів. Якщо не потрібно, крок 8б можна пропустити.
7. **Ревалідація після змін карток.** Бокова панель живе в `(app)/layout.tsx`, а спільний layout при клієнтській навігації не перерендерюється. Тому в `createCard`/`updateCard`/`deleteCard` замінюємо вузький `revalidateStats()` на `revalidatePath("/", "layout")` (так уже зроблено в `settings/actions.ts`). За `revalidatePath.md` це скидає Client Cache, і лічильник у панелі оновлюється без F5.
8. **Тестування з другим користувачем.** Рекомендація: **ваш другий Google-акаунт** (див. «Другий користувач»), бо тільки так можна пройти сценарії «очима друга» в браузері. Якщо другого акаунта немає, підійде тестовий користувач, створений у Dashboard, плюс SQL-імперсонація.
9. **Посилання «← До колекції Ann»** на сторінці картки веде на чисту `/u/ann/collection`, без попередніх фільтрів (стан фільтрів між сторінками не передаємо). Кнопка «Назад» браузера фільтри зберігає.

## Ключові технічні рішення

### Next.js 16.4.6 (Context7 недоступний; перевірено в `node_modules/next/dist/docs/`)
- `cacheComponents: true`. Як на етапах 3–5: `page.tsx` синхронний, `params` і `searchParams` (Promise) передаються в async-дочірній компонент усередині `<Suspense>`. `PageProps<'/u/[username]/collection'>` згенерується після `next dev` / `next build`.
- **Layout і Suspense.** `(app)/layout.tsx` лишається синхронним. Панель — це окремі async server components під власними `<Suspense>` з skeleton, тож сторінки на неї не чекають (як `HeaderUser`).
- **Помилки в layout.** `(app)/error.tsx` перехоплює помилки сторінок, але **не** свого layout (вони йдуть до кореня, де `error.tsx` немає). Тому запит списку друзів **ніколи не кидає**: повертає `{ items, error }`, а панель при помилці показує короткий текст. Виняток — `requireUser()`, який уже кидає в `HeaderUser`, тож поведінка не змінюється.
- **Одна вибірка на запит.** `listFriends = cache(async () => …)` з `react` (як `requireUser`, `getProfileByUsername`). Desktop-панель, мобільна розкривачка й перемикач на сторінці групи викликають її, але запит до БД буде один.
- **`usePathname`** (`use-pathname.md`, розділ про `cacheComponents`): на маршрутах з динамічними параметрами хук суспендиться, тому client component з ним має бути під `<Suspense>`. Наші клієнтські частини панелі вже всередині Suspense панелі. Хук потрібен для: (а) `aria-current="page"` у рядку користувача, чию сторінку відкрито, і (б) `key={pathname}` у мобільному `<details>`, щоб розкривачка закривалася після переходу.
- **`redirect`** (`redirect.md`): у streaming-контексті вставляє meta-тег. Звідси рішення 4.
- **`revalidatePath`** (`revalidatePath.md`): `('/', 'layout')` «purge the Client Cache». Для шаблонів з динамічним сегментом тип обов'язковий.
- `notFound()` у дочірньому компоненті під Suspense працює як на етапі 5. Для `/u/[username]/collection` спрацює наявний `src/app/(app)/u/[username]/not-found.tsx` («Користувача не знайдено»).

### Supabase / PostgREST
- Генерованих типів немає: ручний тип рядка + `.returns<…>()` / `.maybeSingle<…>()`, як раніше.
- `profile_card_counts`: view з `security_invoker = true`, тобто RLS `profiles` і `cards` (`is_allowed()`) діють з правами викликача. Користувач поза allowlist отримає порожній список, `anon` — 42501.
- Ліміт відповіді (`max rows` 1000) не проблема: користувачів 2–4.

### Безпека: аудит owner-only UI (результат перевірки коду)
- Серверні дії вже перевіряють власника на рівні БД:
  - `updateCard` → RPC `update_card` (`owner_id = auth.uid()`, інакше 42501 → `NOT_FOUND_OR_FORBIDDEN`);
  - `deleteCard` → RLS `cards_delete_own` (0 рядків → `NOT_FOUND_OR_FORBIDDEN`); файл видаляється лише якщо `image_path` починається з `user.id/`;
  - `createCard` → `owner_id default auth.uid()` + `cards_insert_own` + CHECK `image_path` з `owner_id`;
  - Storage: запис і видалення лише у свою папку;
  - settings: лише `eq('id', user.id)` + RLS `profiles_update_own`.
  Нових дій етап не додає.
- UI зараз: `CardOwnerPanel` («Редагувати», «Видалити») рендериться лише при `isOwner`. «Налаштування», «Додати першу картку», «Додати картку», «Уся колекція → /cards», «Переглянути в колекції → /cards?…» показуються лише при `isOwner`. Нова сторінка `/u/<друг>/collection` **не має** кнопки «Додати картку» (на відміну від `cards/page.tsx`). Каталог спільний за доменом, і там редагування вже обмежене `created_by`, тож він поза цим аудитом.

## Зміни в базі

Файл `supabase/migrations/20261207000000_friends.sql`. Ідемпотентний, **користувач виконує його вручну в SQL Editor**. Нових таблиць і RLS-політик немає.

```sql
-- Етап 6: список користувачів з кількістю карток для бокової панелі. Виконується вручну в SQL Editor. Ідемпотентна.
-- security_invoker: RLS profiles/cards (is_allowed()) і гранти діють з правами викликача (PG15+).
-- left join: користувачі без карток теж у списку (cards = 0, copies = 0).
-- group by p.id (PK) дозволяє вибирати username/display_name/avatar_url (функціональна залежність).
-- Якщо змінюється набір/порядок колонок: спершу drop view if exists public.profile_card_counts;

create or replace view public.profile_card_counts
with (security_invoker = true) as
select
  p.id,
  p.username,
  p.display_name,
  p.avatar_url,
  count(c.id)::int                    as cards,
  coalesce(sum(c.quantity), 0)::int   as copies
from public.profiles p
left join public.cards c on c.owner_id = p.id
group by p.id;

comment on view public.profile_card_counts is 'Етап 6: користувачі з кількістю карток/копій для бокової панелі (security_invoker, лише читання)';

-- Права: нічого автоматично; лише SELECT для authenticated, нічого для anon/public.
revoke all on public.profile_card_counts from public, anon, authenticated;
grant select on public.profile_card_counts to authenticated;

notify pgrst, 'reload schema';
```
Примітки:
- Чому не агрегувати `collection_album_stats`: користувачів без карток там немає (потрібен однаково join з `profiles`), а view, побудований на іншому view, блокує майбутні `drop view` без `cascade` (те саме застереження, що на етапі 5). Агрегат по всіх картках усіх користувачів (кілька тисяч рядків) коштує мілісекунди. Вистачає `cards_owner_created_idx`.
- `count(c.id)` (а не `count(*)`) дає 0 для профілю без карток при `left join`.
- Якщо SQL Editor видасть `42803 must appear in the GROUP BY clause`, додати `p.username, p.display_name, p.avatar_url` у `group by`.
- View з `GROUP BY` не auto-updatable, write-грантів немає. Supabase linter не має показувати «Security Definer View».

## Файли

### Створити
| Файл | Призначення |
|---|---|
| `supabase/migrations/20261207000000_friends.sql` | міграція вище |
| `src/lib/friends/params.ts` | чистий модуль без клієнтів БД. **`parseUsernameSegment(raw: string): string \| null`**: `decodeURIComponent` у try/catch (помилка → null) → `normalizeUsername` → `isValidUsername`, інакше null. **`parseUserParam(raw: RawSearchParams): { kind: 'none' } \| { kind: 'user'; username: string } \| { kind: 'invalid' }`**: береться перше значення `raw.user`; `undefined` / `''` → `none`; валідний (після `normalizeUsername`) → `user`; інше → `invalid`. Не кидає. `RawSearchParams` з `@/lib/collection/params`, `isValidUsername` / `normalizeUsername` з `@/lib/profile/validation` |
| `src/lib/friends/params.test.ts` | тести (нижче) |
| `src/lib/friends/links.ts` | чистий: `profileHref(username)` → `/u/<u>`; `friendCollectionHref(username)` → `/u/<u>/collection`; **`groupStatsHref(groupId, username: string \| null)`** → `/groups/<id>` або `/groups/<id>?user=<u>`; **`collectionHrefFor(isOwner, username)`** → `/cards` або `/u/<u>/collection` (база для `buildCollectionHref`) |
| `src/lib/friends/links.test.ts` | тести |
| `src/lib/friends/list.ts` | чистий. Тип `FriendRow = { id; username; display_name; avatar_url: string \| null; cards: number; copies: number }`, `Friend = FriendRow & { isMe: boolean }`. **`sortFriends(rows, meId): Friend[]`**: не мутує вхід; `isMe` першим; решта за `display_name.localeCompare(b, 'uk', { sensitivity: 'base' })`, далі `username`. **`activeUsernameFromPath(pathname: string): string \| null`**: `/u/<seg>` або `/u/<seg>/…` → `parseUsernameSegment(seg)`, інакше null (`/`, `/cards`, `/u/`, `/users/x` → null) |
| `src/lib/friends/list.test.ts` | тести |
| `src/lib/friends/queries.ts` | `import 'server-only'`. **`listFriends = cache(async (): Promise<{ items: FriendRow[]; error: boolean }> => …)`**: `from('profile_card_counts').select('id, username, display_name, avatar_url, cards, copies').limit(100).returns<FriendRow[]>()`. Помилка → `console.error` + `{ items: [], error: true }` (не кидає, бо викликається з layout). **`listGroupOwnerTotals(groupId)`** → `{ totals: Map<ownerId, { cards; copies }>; error: boolean }`: `from('collection_album_stats').select('owner_id, cards, copies').eq('group_id', groupId).limit(1000)`, сума в JS (для перемикача з рішення 6) |
| `src/components/friends/friend-link.tsx` | `'use client'`. Пропи: `{ friend: Friend; children: React.ReactNode }`. `<Link href={profileHref(username)}>` з `aria-current="page"`, якщо `activeUsernameFromPath(usePathname()) === friend.username` (активний рядок з темнішим фоном, як активний чип `GroupSwitcher`). Вміст (аватар, текст) рендерить сервер і передає як `children` |
| `src/components/friends/friends-list.tsx` | server, без запитів. Пропи: `{ friends: Friend[]; error: boolean }`. `<ul>` рядків: `FriendLink` → `Avatar size={32} alt=""` + ім'я (`truncate`) + бейдж «Ви» для `isMe` + рядок `countsLabel({cards, copies})` дрібно (`text-xs text-zinc-500`). Стани: `error` → «Не вдалося завантажити список» (`text-sm text-zinc-500`, без `role=alert`, щоб не спамити на кожній сторінці); лише ви → під вашим рядком підказка «Друзі з'являться тут після першого входу» |
| `src/components/friends/friends-aside.tsx` | async server: `const [{ id }, res] = await Promise.all([requireUser(), listFriends()])` → `sortFriends` → `<nav aria-labelledby="friends-heading"><h2 id="friends-heading">Друзі</h2><FriendsList/></nav>`. Desktop-варіант |
| `src/components/friends/friends-bar.tsx` | async server: ті самі дані → `<FriendsDisclosure count={n}><FriendsList/></FriendsDisclosure>`. Мобільний варіант (обгортка `lg:hidden`) |
| `src/components/friends/friends-disclosure.tsx` | `'use client'`. `<details key={usePathname()} className="lg:hidden border-b …"><summary>Друзі ({count})</summary><nav aria-label="Друзі">{children}</nav></details>`. Новий `key` після переходу перемонтовує елемент і закриває його. Без JS — звичайний `<details>` |
| `src/components/friends/friends-skeleton.tsx` | `FriendsListSkeleton` (3 рядки: коло 32px + 2 смужки, `animate-pulse`) і `FriendsBarSkeleton` (смужка висотою summary, `lg:hidden`) |
| `src/app/(app)/u/[username]/collection/page.tsx` | `FriendCollectionPage(props: PageProps<'/u/[username]/collection'>)` → `<Suspense fallback={<><div className="h-9 w-64 animate-pulse rounded-md bg-zinc-100"/><CollectionSkeleton/></>}><UserCollectionContent params searchParams/></Suspense>` |
| `src/app/(app)/u/[username]/collection/user-collection-content.tsx` | async server: `requireUser()`; `parseUsernameSegment((await params).username)` → null → `notFound()`; `getProfileByUsername` → null → `notFound()`; `isOwner = owner.id === user.id`; `await searchParams`. Шапка: для власника `h1` «Мої картки» + «Додати картку» (`/cards/new`, стиль як у `cards/page.tsx`); для друга `Avatar 40` + `h1` «Колекція {display_name}» + посилання «← Профіль» (`/u/<u>`). Далі `<CollectionView ownerId={owner.id} basePath={friendCollectionHref(owner.username)} rawParams isOwner={isOwner} ownerName={owner.display_name}/>` |

### Змінити
| Файл | Зміна |
|---|---|
| `src/app/(app)/layout.tsx` | Під `<header>` додати `<Suspense fallback={<FriendsBarSkeleton/>}><FriendsBar/></Suspense>` (видно лише <lg). `<main className="mx-auto w-full max-w-5xl flex-1 p-6">` замінити на обгортку `<div className="mx-auto flex w-full max-w-7xl flex-1 gap-8 p-6"><main className="min-w-0 flex-1">{children}</main><aside className="hidden w-60 shrink-0 lg:block"><div className="sticky top-6"><Suspense fallback={<FriendsListSkeleton/>}><FriendsAside/></Suspense></div></aside></div>`. Ширина контенту на desktop ≈ 80rem − 15rem − 2rem ≈ 63rem, тобто майже як нинішні 64rem. Header не змінюється |
| `src/app/(app)/u/[username]/profile-content.tsx` | Розбір username через `parseUsernameSegment` замість локального try/catch (поведінка та сама) |
| `src/components/stats/profile-view.tsx` | (а) «Сторінка групи →» показувати **для всіх**, `href={groupStatsHref(groupId, isOwner ? null : owner.username)}`. (б) «Уся колекція →» показувати для всіх: `isOwner ? '/cards' : friendCollectionHref(owner.username)` (у секції «Останні додані»; у порожньому стані не показується, як зараз) |
| `src/components/stats/group-stats-view.tsx` | Пропи: `ownerName?: string` замінити на `owner: { username: string; display_name: string } \| null` (null = поточний користувач, `isOwner`), додати `collectionBasePath: string`. Текст для друга: «У {display_name} {cardsText} цієї групи{copiesText}» (так само, як для себе, тільки «У вас» → «У {ім'я}»). Посилання «Переглянути в колекції →» показувати **для всіх**: `buildCollectionHref(collectionBasePath, { ...parseCollectionParams({}), groupId })`, для друга текст «Переглянути в колекції {ім'я} →». Порожній стан для друга лишається «У {ім'я} немає карток цієї групи» без «Додати картку» |
| `src/app/(app)/groups/[id]/page.tsx` | Передати `searchParams={props.searchParams}` у `GroupContent` |
| `src/app/(app)/groups/[id]/group-content.tsx` | `await searchParams` → `parseUserParam`. `invalid` → `notFound()`. `user` → `getProfileByUsername` → null → `notFound()`. Якщо `owner.id === user.id` або `none`, то власник = поточний користувач (`isOwner`). Для друга над `GroupStatsView` рядок-«чип» власника: `Avatar 24` + «Колекція {ім'я}» → `/u/<u>`. Перемикач власника (рішення 6, крок 8б): `Promise.all([listFriends(), listGroupOwnerTotals(id)])` → `<nav aria-label="Чия статистика">` з чипами в порядку `sortFriends` («Ви · 16», «Ann · 5», «Bo · 0»), `href = groupStatsHref(id, f.isMe ? null : f.username)`, активний з `aria-current="page"`. Помилка будь-якого з двох запитів → перемикач не показується, решта сторінки працює. «Каталог групи» лишається |
| `src/app/(app)/groups/[id]/not-found.tsx` | Текст «Групу або користувача не знайдено» |
| `src/lib/cards/queries.ts` | В embed власника додати `avatar_url`: `owner:profiles!cards_owner_fkey(id, username, display_name, avatar_url)` |
| `src/lib/types/card.ts` | `CardDetail.owner` += `avatar_url: string \| null` |
| `src/app/(app)/cards/[id]/card-detail-content.tsx` | Над `view` / `CardOwnerPanel` посилання назад: для власника «← До моїх карток» (`/cards`), для чужої картки «← До колекції {owner.display_name}» (`friendCollectionHref(owner.username)`). Рядок «Власник» для чужої: `<Link href={profileHref}>` з `Avatar size={24} alt=""` + ім'я. «Група» для чужої картки стає посиланням на `buildCollectionHref(friendCollectionHref(u), { ...parseCollectionParams({}), groupId })`, аналогічно до `/cards?group=` для власника. Контролів редагування як і раніше немає (`catalogs === null`) |
| `src/app/(app)/cards/actions.ts` | `revalidateStats()` замінити на `revalidatePath("/", "layout")` з коментарем «бокова панель (лічильники) живе в layout» (рішення 7). Окремі `revalidatePath('/cards')`, ``/cards/${id}`` можна лишити або прибрати як надлишкові (developer вирішує, головне — `layout` присутній у всіх трьох діях) |
| `docs/features/06-friends.md` | відмічати кроки `[x]` |

Не чіпати: `collection-view.tsx` (повністю owner-agnostic, використовується як є), `collection-filters.tsx`, `params.ts` колекції, `header-user.tsx`, `dal.ts`, supabase-клієнти, `proxy.ts`, міграції етапів 1–5, `card-owner-panel.tsx`.

## Кроки реалізації
1. [x] Отримати від користувача відповіді на «Рішення» 1–9.
2. [x] Написати `supabase/migrations/20261207000000_friends.sql` (файл створено; користувач застосовує вручну). **Зупинитися**: користувач виконує міграцію і SQL-перевірки (розділ нижче).
3. [x] `src/lib/friends/params.ts`, `links.ts`, `list.ts` + тести → `npm run test`.
4. [x] `src/lib/friends/queries.ts` (`listFriends`, `listGroupOwnerTotals`). Тестовим рендером перевірити, що `profile_card_counts` доступний (`PGRST205` → `notify pgrst, 'reload schema';`).
5. [x] Компоненти `src/components/friends/*`, потім `(app)/layout.tsx`. Перевірити, що сторінки рендеряться, поки панель ще в skeleton (штучна затримка локально), і що на `/u/<x>` рядок активний.
6. [x] `profile-content.tsx` → `parseUsernameSegment`; маршрут `/u/[username]/collection` (page + content).
7. [x] `profile-view.tsx`: «Уся колекція →» і «Сторінка групи →» для друзів.
8. [x] а) `group-stats-view.tsx` (нові пропи, тексти, посилання), `groups/[id]/page.tsx`, `group-content.tsx` з `?user=`, `not-found.tsx`. б) (рішення 6) перемикач власника.
9. [x] Картка: `cards/queries.ts` (`avatar_url`), `types/card.ts`, `card-detail-content.tsx`.
10. [x] `cards/actions.ts` → `revalidatePath("/", "layout")`.
11. [x] `npm run lint`, `npm run test`, `npm run build`. Помилок «uncached data / params / usePathname outside Suspense» бути не повинно.
12. [ ] (відкладено до після деплою, рішення 8) Підготувати другого користувача (розділ нижче), seed, браузерні сценарії, cleanup.

Стиль нейтральний (zinc), як на етапах 2–5. Дизайн буде на етапі 7. Усі тексти українською.

## Як перевірити

### Unit-тести (Vitest)
`src/lib/friends/params.test.ts`:
- `parseUsernameSegment`: `'ann_1'` → `'ann_1'`; `'Ann'` → `'ann'`; `'%41nn'` → `'ann'`; `' ann '` → `'ann'`; `'%E0%A4%A'` (битий percent-encoding) → null, без винятку; `'ann-1'`, `'an'`, `'a'.repeat(21)`, `'../x'`, `'%2e%2e'`, `''` → null.
- `parseUserParam`: `{}` → `none`; `{ user: '' }` → `none`; `{ user: 'Ann' }` → `{ kind:'user', username:'ann' }`; `{ user: ['ann', 'bo'] }` → `'ann'`; `{ user: "' or 1=1" }`, `{ user: '../x' }`, `{ user: 'a'.repeat(21) }` → `invalid`; невідомі ключі й `__proto__` ігноруються, функція не кидає.

`src/lib/friends/links.test.ts`:
- `groupStatsHref('<id>', null)` → `'/groups/<id>'`; `('<id>', 'ann')` → `'/groups/<id>?user=ann'`.
- `friendCollectionHref('ann')` → `'/u/ann/collection'`; `profileHref('ann')` → `'/u/ann'`.
- `collectionHrefFor(true, 'ann')` → `'/cards'`; `(false, 'ann')` → `'/u/ann/collection'`.
- Комбінація з `buildCollectionHref(friendCollectionHref('ann'), { ...parseCollectionParams({}), groupId })` → `'/u/ann/collection?group=<id>'`.

`src/lib/friends/list.test.ts`:
- `sortFriends`: «я» першим, навіть якщо ім'я за алфавітом останнє; решта за ім'ям з кирилицею й латиницею без урахування регістру (`'ann'`, `'Bo'`, `'Аня'`, `'борис'` у стабільному порядку `localeCompare('uk')`); однакові імена → за username; вхідний масив не мутується; `isMe` true рівно в одного; якщо `meId` немає у списку, просто відсортований список без `isMe`.
- `activeUsernameFromPath`: `'/u/ann'` → `'ann'`; `'/u/ann/collection'` → `'ann'`; `'/u/Ann'` → `'ann'`; `'/'`, `'/cards'`, `'/u/'`, `'/u'`, `'/users/ann'`, `'/u/a-b'` → null.

Існуючі тести етапів 1–5 мають лишитися зеленими (`npm run test`).

### SQL-перевірки (SQL Editor, після міграції)
```sql
-- гранти: лише SELECT для authenticated, нічого для anon/PUBLIC
select grantee, privilege_type from information_schema.role_table_grants
where table_schema = 'public' and table_name = 'profile_card_counts'
  and grantee in ('anon','authenticated','PUBLIC') order by 1,2;     -- лише authenticated | SELECT
-- security_invoker увімкнено
select relname, reloptions from pg_class where relname = 'profile_card_counts';  -- {security_invoker=true}

-- усі профілі присутні (включно з тими, у кого 0 карток), числа збігаються з базовою таблицею (як postgres)
select (select count(*) from public.profile_card_counts) as view_rows,
       (select count(*) from public.profiles)            as profiles;          -- рівні
select v.username, v.cards, v.copies,
       (select count(*) from public.cards c where c.owner_id = v.id)                   as cards_base,
       (select coalesce(sum(quantity),0) from public.cards c where c.owner_id = v.id)  as copies_base
from public.profile_card_counts v order by v.username;                       -- cards = cards_base, copies = copies_base

-- імперсонація друга B: бачить усіх і їхні числа; чужі картки змінити не може
begin;
set local role authenticated;
set local request.jwt.claims = '{"sub":"<uid_B>","email":"<email_B>","role":"authenticated"}';
select username, cards, copies from public.profile_card_counts order by username;  -- усі профілі
update public.cards set caption = 'hack' where owner_id = '<uid_A>';             -- UPDATE 0
delete from public.cards where owner_id = '<uid_A>';                              -- DELETE 0
select public.update_card('<card_id_A>', '<group_id>', null, null, 'hack',
  '<uid_A>/00000000-0000-0000-0000-000000000000.webp', 1::smallint, null, '{}'); -- ERROR 42501
-- не з allowlist: порожньо
set local request.jwt.claims = '{"sub":"<uid_B>","email":"stranger@gmail.com","role":"authenticated"}';
select count(*) from public.profile_card_counts;                                  -- 0
rollback;

begin; set local role anon;
select count(*) from public.profile_card_counts;                                  -- 42501 permission denied
rollback;
```
`<email_B>` має бути в `allowed_emails`, бо `is_allowed()` читає email з JWT.

### Другий користувач

**Варіант А (рекомендовано): справжній друг або ваш другий Google-акаунт.**
1. Додати email у білий список (SQL Editor, email у нижньому регістрі):
   ```sql
   insert into public.allowed_emails (email) values ('friend@gmail.com') on conflict do nothing;
   ```
2. Поки OAuth-клієнт Google у статусі **Testing**, вхід дозволено лише тестовим користувачам. Google Cloud Console → **Google Auth Platform → Audience → Test users → Add users** → той самий email. Якщо застосунок уже «In production», цей крок не потрібен.
3. Друг (або ви в іншому профілі браузера / інкогніто) відкриває застосунок і один раз входить через Google. Хук `hook_before_user_created` пропускає email з allowlist, тригер `handle_new_user` створює профіль. Перевірка: `select username, display_name from public.profiles order by created_at;`.
4. За бажанням друг змінює username в `/settings`.
5. Тестові картки для друга: `supabase/dev/seed_stats.sql` з `v_username` = username друга (каталог `[seed]` не дублюється, якщо seed уже запускали для себе). Для перевірки пагінації колекції друга (48 на сторінку) можна також `seed_collection.sql` з його username. Справжні картки з фото друг додає через UI.

**Варіант Б (без другого Google-акаунта): тестовий користувач з Dashboard.**
- Вставляти рядок напряму в `auth.users` через SQL **не рекомендовано**. Технічно `postgres` може це зробити, і тригер створить профіль. Але `auth.*` — внутрішня схема GoTrue з обов'язковими службовими полями (`instance_id`, `aud`, `role`, токени як `''`, а не NULL). Supabase не підтримує прямий запис у неї й поступово обмежує зміни в `auth`, тож можна отримати «битого» користувача. Фейковий профіль без `auth.users` неможливий: FK `profiles.id → auth.users`.
- Офіційний еквівалент: Supabase Dashboard → **Authentication → Users → Add user → Create new user**. Email на зразок `friend.test@example.com`, будь-який пароль, увімкнути **Auto Confirm User**. Перед цим додати цей email в `allowed_emails` (крок 1 варіанту А), бо хук «Before User Created» може відхилити створення. Тригер створить профіль (username = `friendtest`, перевірити запитом вище).
- Цей користувач не зможе увійти в застосунок (у нас лише Google-вхід), але для етапу цього досить. Ви дивитеся його профіль, колекцію, групи й картки зі свого акаунта, а сценарії «очима друга» (спроби змінити чуже) перевіряються SQL-імперсонацією вище з `<uid_B>` = його id і `<email_B>` = `friend.test@example.com`.
- Картки: `seed_stats.sql` з його username.
- **Cleanup варіанту Б** (порядок важливий):
  1. `supabase/dev/cleanup_stats_seed.sql` з username тестового користувача (і з вашим, якщо seed запускали для себе), а за потреби `cleanup_collection_seed.sql`;
  2. Dashboard → Authentication → Users → тестовий користувач → **Delete user**. Каскадом видаляться `profiles` і решта його `cards` (`on delete cascade`); у записах каталогу, створених ним, `created_by` стане NULL;
  3. `delete from public.allowed_emails where email = 'friend.test@example.com';`
  4. Перевірити, що панель знову показує лише справжніх користувачів.

### Браузер (`npm run dev`, http://localhost:3000)
Підготовка: міграція виконана. Є другий користувач (А або Б) з seed-картками (71/73), а у вас кілька справжніх карток (числа інші, щоб не сплутати).

**Як ви (власник):**
1. Desktop ≥1024px: праворуч панель «Друзі». Ви першим рядком з бейджем «Ви», далі друг. У кожного аватар (або ініціали), ім'я, «N карток» (з копіями, якщо відрізняються). Числа збігаються з SQL. Користувач з 0 карток теж у списку («0 карток»).
2. Панель є на `/`, `/cards`, `/cards/new`, `/cards/<id>`, `/catalog`, `/settings`, `/u/…`, `/groups/…`. Під час завантаження видно skeleton панелі, а контент сторінки не чекає на неї (DevTools → Network → Slow 3G).
3. Клік по другу → `/u/<друг>`, рядок друга підсвічений (`aria-current="page"`). На `/u/<друг>/collection` теж підсвічений.
4. Профіль друга: немає «Налаштування». «Уся колекція →» веде на `/u/<друг>/collection`. Вибір групи в перемикачі → з'являється «Сторінка групи →» → `/groups/<id>?user=<друг>`.
5. `/u/<друг>/collection`: заголовок «Колекція {ім'я}», «← Профіль», **немає** «Додати картку». Фільтри показують лише групи, учасниць і альбоми друга. Сортування, пошук, теги, «дублікати», пагінація працюють, URL виду `/u/<друг>/collection?group=…&page=2`. Чипи й «Скинути фільтри» ведуть на `/u/<друг>/collection`. Скопійований URL відкривається в новій вкладці з тим самим станом.
6. `/u/<друг>/collection?group=<група, якої в друга немає>` → фільтр проігноровано. `/u/nobody_here/collection`, `/u/A!/collection` → «Користувача не знайдено».
7. Друг без карток (варіант Б до seed або після cleanup): профіль «У {ім'я} ще немає карток», колекція «У {ім'я} ще немає карток», без кнопок додавання.
8. `/groups/<Alpha>?user=<друг>`: «У {ім'я} 16 карток цієї групи (18 копій)», дві діаграми з числами друга, чип «Колекція {ім'я}». «Переглянути в колекції {ім'я} →» → `/u/<друг>/collection?group=<Alpha>`. **Немає** «Додати картку». Перемикач власника: «Ви · N», «{ім'я} · 16»; клік «Ви» → `/groups/<Alpha>` з вашими числами.
9. `/groups/<Gamma>?user=<друг>` → «У {ім'я} немає карток цієї групи». `?user=abc-!`, `?user=nobody_here` → «Групу або користувача не знайдено». `?user=<мій username>` → звичайний ваш вигляд («У вас …», «Додати картку» в порожньому стані).
10. Картка друга (клік по плитці в його колекції): посилання «← До колекції {ім'я}», рядок «Власник» з аватаром веде на профіль друга, «Група» веде на колекцію друга з фільтром групи. **Немає** «Редагувати» / «Видалити». Своя картка: «← До моїх карток», кнопки редагування на місці.
11. `/u/<я>/collection`: «Мої картки» + «Додати картку», фільтри працюють, `basePath` лишається `/u/<я>/collection`.
12. Додати картку через UI → після редиректу на `/cards/<id>` лічильник у вашому рядку панелі вже +1 (без F5). Видалити її → після редиректу на `/cards` лічильник повернувся. Змінити ім'я в `/settings` → панель показує нове ім'я.
13. Ширина ~375px і ~800px: збоку панелі немає. Під header смужка «Друзі (N)». Відкрити → список → клік по другу → перехід, і розкривачка закрилась. Горизонтального скролу немає, колекція з фільтрами за кнопкою «Фільтри» працює як раніше. Без JS `<details>` відкривається й посилання працюють.
14. Клавіатура: Tab доходить до рядків панелі, фокус видно. Screen reader (або DevTools → Accessibility) показує landmark «Друзі» і `aria-current` на активному рядку. На desktop мобільна смужка прихована (`display:none`), тож дублів у дереві доступності немає.

**Як друг (лише варіант А, в іншому профілі браузера чи інкогніто):**
15. Друг бачить панель, де першим іде він сам з «Ви», а ви — другим рядком.
16. Друг відкриває вашу колекцію, профіль, групу й картку: усе в режимі читання, немає жодних «Додати / Редагувати / Видалити / Налаштування» щодо ваших даних. Свої кнопки в нього на своїх сторінках є.
17. (Необов'язково) DevTools → Console: спроба викликати `deleteCard` на вашій картці неможлива з UI. Перевірка на рівні БД — SQL-імперсонація вище (UPDATE 0 / DELETE 0 / 42501).

**Загальне:**
18. `npm run build` проходить, у терміналі немає попереджень про params/searchParams/usePathname поза Suspense, у консолі браузера немає hydration-помилок.
19. Після перевірки — cleanup seed (і тестового користувача для варіанту Б).

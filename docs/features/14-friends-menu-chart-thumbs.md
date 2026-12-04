# Етап H — пункт меню «Друзі» і мініатюри в таблицях діаграм (фідбек №2: п. 4, 11)

## Мета
1. Замість аватарок друзів під «Додати» в сайдбарі з'являється окремий пункт меню «Друзі» з іконкою, як у решти пунктів. Клік відкриває поповер зі списком друзів.
2. У розгорнутих таблицях «Усі альбоми / Усі учасниці / Усі групи» під діаграмами поруч із назвою з'являються маленькі мініатюри: обкладинка альбому, фото учасниці, зображення гурту.

План будується **поверх незакомічених змін етапу G** (`docs/features/13-polish-g.md`). Файли, які чіпав G (`profile-view.tsx`, `globals.css`, `nav`-тести), спершу треба прочитати в поточному стані робочої копії.

## Зміни в базі
**Немає.** Міграцій, RLS і нових RPC не буде.
- П. 4: список друзів дає наявне view `profile_card_counts` через `listFriends()`.
- П. 11: view `collection_album_stats` / `collection_member_stats` (`…10_catalog_cards.sql`) не мають `cover_path` / `photo_path`. Проте таблиці `albums` і `members` усі залогінені й так читають (спільний каталог), а для них уже є кешовані функції `getGroupWithChildren(groupId)`, `listAllAlbums()`, `listAllMembers()` і `listGroups()` у `src/lib/catalog/queries.ts`. Їх запускаємо **паралельно** зі статистикою (без каскаду запитів) і зіставляємо за `id` у JS. Міграція з розширенням view дала б той самий результат, але її довелося б застосовувати вручну з revoke/grant. Варіант без міграції не гірший: каталог малий (2–4 користувачі, десятки альбомів), а запити тривіальні.

---

## П. 4. Пункт меню «Друзі» з поповером

### Що є зараз
- `src/app/(app)/sidebar.tsx`: під `SidebarNav` стоїть окремий блок `flex-1 overflow-y-auto border-t` із `SidebarFriends` (аватарки 36px інших користувачів, без мене).
- `src/components/friends/sidebar-friends.tsx` → `SidebarFriendLink` (`friend-link.tsx`): кільце акценту на активному другові, `aria-current` page/true.
- Мобільна версія **вже має** кнопку «Друзі (N)» у міні-шапці: `src/components/friends/mobile-friends.tsx`, тобто `MenuDisclosure` + `FriendsList`, без мене.
- `src/components/ui/menu-disclosure.tsx` (`MenuDisclosure`) — спільний поповер на `<details>/<summary>`. Його вже використовують `SidebarThemeMenu` (`theme-menu.tsx`), `UserMenu` (`user-menu.tsx`) і `MobileFriends`. Він закривається після переходу (pathname/search), по Escape (фокус повертається на summary), по кліку поза меню й коли фокус іде назовні. Працює без JS. Клас `group/menu` на `<details>` дає варіант `group-open/menu:`.
- **Правої панелі друзів (xl+) уже немає**: її прибрали на етапі 7b (`docs/features/12-design.md`, рядки 19 і 247; у `src/` немає `friends-aside`). У HANDOFF §7 ця згадка застаріла. Робити з нею нічого не треба, лише виправити документацію.
- `src/lib/nav.ts`: `navSection()` на `/u/<x>/collection|groups|templates` підсвічує відповідний розділ, а на профілі друга `/u/<x>` не підсвічує нічого (раніше там «світився» аватар).

### Рішення

**Компонент.** Перевикористовуємо `MenuDisclosure`. Нативний `popover` / `<dialog>` не беремо: у проєкті вже є перевірений поповер із закриттям за навігацією, Escape і кліком поза ним. Новий механізм дав би дві різні поведінки меню в одному сайдбарі.

**Доступність.**
- `<summary>` браузери самі озвучують як кнопку зі станом «розгорнуто/згорнуто» (Chrome, Firefox, Safari). Ручний `aria-expanded` на summary **не додаємо**: без JS він розсинхронізувався б, а нативний стан коректний завжди. У браузері перевірити через DevTools → Accessibility (`expanded: true/false`).
- Escape закриває й повертає фокус на кнопку. Клік або фокус поза меню закриває. Після переходу на профіль друга меню закривається. Усе це вже робить `MenuDisclosure`.
- Фокус при відкритті лишається на кнопці, далі Tab веде в список (шаблон disclosure, як у меню користувача).
- Усередині панелі є видимий заголовок «Друзі» (`<p id>`) і `<nav aria-labelledby>` зі списком. Кожен рядок — `FriendLink` (наявний): `aria-current="page"` на профілі друга, `"true"` на його підсторінках.

**Сайдбар (десктоп).**
1. `src/app/(app)/nav-items.ts`:
   - додати `FRIENDS_NAV = { label: "Друзі", icon: Users }` (іконка з мапи `docs/design.md` §7);
   - винести спільні класи пункту сайдбару, щоб тригер друзів виглядав так само, як `Link` у `SidebarNav`: `sidebarItemClasses` (обгортка: `group flex flex-col items-center gap-1 rounded-control px-1 py-1.5 text-[11px] font-medium …max-height:640px…`), `sidebarPillClasses(active)` і `sidebarLabelClasses(active)`. `SidebarNav` перейти на ці константи без зміни вигляду.
2. `src/app/(app)/sidebar-nav.tsx`: у `SidebarNav` додати проп `trailing?: React.ReactNode`, який рендериться останнім `<li>` у тому ж `<ul>`. Тоді «Друзі» — сьомий пункт того самого списку навігації («список, 7 елементів»), хоча це кнопка, а не посилання.
3. Новий `src/components/friends/friends-menu.tsx` (серверний, async; **не кидає**, HANDOFF п. 5.3):
   - `FriendsMenu({ placement: "sidebar" | "header" })` викликає `Promise.all([getCurrentUserIdSafe(), listFriends()])` (обидві безпечні; `listFriends` уже робить `connection()`, п. 5.2) і далі `sortFriends(...).filter(f => !f.isMe)` (див. питання 1);
   - рендерить `MenuDisclosure`:
     - `sidebar`: `className="w-full"`, `summaryClassName` = `sidebarItemClasses` (перекриває `justify-center`/`items-center` базового summary через `cn`), `panelClassName="top-0 left-full ml-3 w-72 max-h-[min(28rem,calc(100dvh-2rem))] overflow-y-auto"`;
     - `header`: як зараз у `MobileFriends` (`right-0 top-full mt-2 w-72 max-w-[calc(100vw-2rem)] max-h-[70vh] overflow-y-auto`, тригер-пілюля «Друзі (N)»);
   - `summary` — клієнтський `<FriendsMenuTrigger placement friendUsernames={…} count={…} />` (див. нижче);
   - вміст панелі — новий `FriendsMenuPanel` (заголовок «Друзі» + `FriendsList` / порожній стан / помилка).
4. Новий клієнтський `src/components/friends/friends-menu-trigger.tsx`:
   - `usePathname()` → `activeFriendUsername(pathname, friendUsernames)` (нова чиста функція, див. нижче);
   - `sidebar`: пілюля 44×32 з `Users` 20px + підпис «Друзі» (класи з `nav-items.ts`). Активна — `bg-accent-soft text-accent-ink`. Стан «відкрито» — `group-open/menu:bg-surface-2 group-open/menu:text-fg` (якщо не активна);
   - `header`: наявний вигляд «Друзі (N)»; активна — `bg-accent-soft text-accent-ink`;
   - коли активна, додати sr-only «, переглядаєте профіль друга». `aria-current` на `<summary>` не ставимо: це кнопка, а не поточна сторінка;
   - доступна назва: видимий текст «Друзі» (sidebar) або «Друзі (N)» (header: зробити текст видимим для a11y, без `aria-hidden`, щоб назва збігалася з видимою — label-in-name). `label` у `MenuDisclosure` не передаємо.
5. Порожній стан у `FriendsMenuPanel`:
   - немає інших користувачів: іконка `Users` (muted) + «Поки що тут нікого» і підказка «Друзі з'являться після першого входу на сайт». Наявний рядок у `FriendsList` перенести сюди, щоб не дублювався;
   - помилка (`res.error` або `meId === null`): «Не вдалося завантажити список друзів». Сам пункт меню при цьому лишається, сайдбар не «стрибає».
6. `src/app/(app)/sidebar.tsx`:
   - прибрати імпорт і блок `SidebarFriends`;
   - передати `trailing={<Suspense fallback={<SidebarItemSkeleton/>}><FriendsMenu placement="sidebar" /></Suspense>}` у `SidebarNav`. Server-компонент передається пропом у client-компонент, це дозволено;
   - на місці старого блоку друзів поставити порожній розпірник `flex-1` (без `border-t`), щоб нижній блок (налаштування, тема, меню) лишився внизу;
   - `NavFallback` змінити з `h-[25.5rem]` на висоту 7 пунктів (≈ `h-[29.5rem]`; developer міряє в браузері, щоб не було стрибка).
7. `src/app/(app)/mobile-header.tsx`: `MobileFriends` → `<FriendsMenu placement="header" />` (скелетон той самий).
8. Видалити: `src/components/friends/sidebar-friends.tsx`, `src/components/friends/mobile-friends.tsx`, `SidebarFriendLink` з `friend-link.tsx` (`FriendLink` і `useFriendActive` лишаються).
9. `src/lib/friends/list.ts`: нова `activeFriendUsername(pathname, usernames: readonly string[]): string | null`. Вона повертає username із `/u/<x>[/…]`, лише якщо він є серед друзів (не я). Через `activeUsernameFromPath` (зі нормалізацією `parseUsernameSegment`).
10. `src/lib/nav.ts`: оновити JSDoc `navSection` («профіль друга `/u/<x>` — підсвічується пункт „Друзі"»). Логіка розділів не змінюється (див. питання 2).

**Активний стан.** «Друзі» підсвічується на будь-якій сторінці `/u/<друг>/…`, де друг — не я. На `/u/<я>/…` не підсвічується: це мій профіль, «Головна». Розділ (Колекція / Мої гурти / Темплейти) на `/u/<друг>/<розділ>` лишається підсвіченим, як зараз. Колись так само поводилися кільце аватара разом із розділом, див. питання 2.

**Мобільна версія.** Нижня панель лишається з 6 пунктів. **Рекомендація:** лишити кнопку «Друзі (N)» у міні-шапці, як є. Вона вже існує, доступна в один дотик і видна на кожній сторінці. Переводимо її на спільний `FriendsMenu` (той самий вміст, порожній стан, підсвітка на сторінках друга). Варіант «у Моє меню» гірший: два дотики і змішування «мого» з «друзями».

**Права панель друзів (xl+).** Її немає з 7b, тому нічого не робимо. Повертати не рекомендую: вона з'їдала ширину під 6 колонок карток, а новий поповер доступний з будь-якої сторінки.

**Відомі обмеження.** На екранах заввишки ≤ 480px сайдбар отримує `overflow-y-auto`, і поповери ліворуч обрізаються. Це вже стосується теми й меню користувача, тут нічого нового.

### Тести п. 4 (Vitest)
- `src/lib/friends/list.test.ts`: `activeFriendUsername`:
  - `/u/ann` і `/u/ann/groups/x` → `"ann"`;
  - `/u/me` (не в списку) → `null`;
  - `/cards` → `null`;
  - регістр і екранування — як у `parseUsernameSegment` (`/u/Ann` → згідно з нормалізацією).
- Новий `src/components/friends/friends-menu.test.ts` (моки `next/navigation`: `usePathname`, `useSearchParams`; `@/lib/auth/dal`; `@/lib/friends/queries`, як у `nav-server-components.test.ts`):
  - `sidebar`: розмітка починається з `<details` (закритий), є текст «Друзі», посилання `/u/ann` і `/u/bob`, немає `/u/me`;
  - список відсортований за ім'ям;
  - лише я → «Поки що тут нікого», посилань `/u/` немає;
  - помилка або `meId = null` → «Не вдалося завантажити список друзів», `<details>` усе одно є;
  - `header`: видимий текст «Друзі (2)», без `aria-hidden` на ньому;
  - `<summary>` не має `aria-label` і `aria-current`.
- Новий `src/components/friends/friends-menu-trigger.test.ts`:
  - pathname `/u/ann/collection` → є `bg-accent-soft` і sr-only «переглядаєте профіль друга»;
  - `/u/me` і `/` → немає.
- `src/app/(app)/nav-components.test.ts`:
  - прибрати тести `SidebarFriendLink`, лишити `FriendLink` (`aria-current` page/true);
  - новий кейс: `SidebarNav` з `trailing` → 7 `<li>`, 6 `<a>`, останній `<li>` містить `trailing`;
  - `MobileNav` як і раніше має 6 пунктів;
  - класи пункту з `nav-items.ts` однакові для `Link` і тригера (порівняти рядок `sidebarItemClasses`).
- `src/app/(app)/nav-server-components.test.ts`: блок «друзі без себе» переписати на `FriendsMenu` (обидва placement).
- Source-тест (`readFileSync`), напр. у `nav-components.test.ts`:
  - `sidebar.tsx` не містить `sidebar-friends`;
  - файли `sidebar-friends.tsx` і `mobile-friends.tsx` не існують;
  - `friend-link.tsx` не експортує `SidebarFriendLink`.
- `no-raw-colors.test.ts` лишається зеленим.

---

## П. 11. Мініатюри в таблицях «Усі альбоми / Усі учасниці / Усі групи»

### Звідки дані
- `src/lib/stats/queries.ts`: `listAlbumStats(ownerId, groupId?)` (view `collection_album_stats`) і `listMemberStats(ownerId, groupId)` (view `collection_member_stats`). Шляхів до зображень у них немає.
- Перетворення: `src/lib/stats/slices.ts` → `albumItems`, `memberItems`, `groupItems`, `bucketSlices` («Інші» створюється як новий об'єкт), `toSlices`.
- Рендер: `src/components/stats/stats-breakdown.tsx`. Діаграма й легенда (`<ol>` з кольоровими кружками) завжди на виду. Таблиця сховано в `<details>` «Усі альбоми (N)» і будується з `items`, а не зі `slices`, тому **рядка «Інші» в таблиці немає**. «Без альбому» / «Уся група» (`kind: "none"`) там є.
- Хто викликає:
  - `src/components/stats/group-stats-view.tsx` (`/groups/<id>/stats` і `/u/<x>/groups/<id>/stats` через `group-stats-page-view.tsx`): альбоми + учасниці;
  - `src/components/stats/profile-view.tsx` (`/` і `/u/<x>`): «Усі групи» (`groupItems`) або вкладка гурту (`albumItems`, лише альбоми).
- Зображення:
  - `albums.cover_path` і `members.photo_path` — bucket `catalog`;
  - `src/components/catalog-image.tsx` (`CatalogImage`: `next/image` `fill unoptimized` + заглушка з літерою);
  - для гуртів власного фото немає, є `pickGroupImage()` у `src/lib/groups/my-groups.ts`: соло — фото учасниці, гурт — обкладинка найновішого альбому з колекції власника, інакше найновіша в каталозі. Саме так виглядають плитки «Мої гурти».

### Рішення
1. **Тип.** `StatItem` у `slices.ts` отримує `imagePath?: string | null`. `albumItems`, `memberItems` і `groupItems` не змінюються, шляхи додає окремий крок.
2. **Новий `src/lib/stats/thumbs.ts`** (чисті функції):
   - `withImages(items, paths: ReadonlyMap<string, string | null>)`: для `kind: "item"` ставить `imagePath = paths.get(key) ?? null`, а `none`/`other` не чіпає. Не мутує вхід;
   - `albumCoverMap(albums)` / `memberPhotoMap(members)` → `Map<id, path|null>`;
   - `groupImageMap(groups, members, albums, rows)`: для кожної групи з `rows` викликає `pickGroupImage(group, members, albums, ownedAlbumIds)`, де `ownedAlbumIds` — `album_id` з рядків статистики власника. Так зображення гурту збігається з плиткою «Мої гурти».
3. **`group-stats-view.tsx`:** у наявний `Promise.all` додати `getGroupWithChildren(group.id)` (кешований; при помилці вже повертає порожні масиви й лише логує, тож сторінка не падає). Далі `albumAll = withImages(albumItems(...), albumCoverMap(gw?.albums ?? []))` і так само для учасниць. Додатковий запит паралельний, каскаду немає.
4. **`profile-view.tsx`** (з урахуванням правок G у файлі): у `Promise.all` додати `listGroups()`, `listAllMembers()`, `listAllAlbums()` (усі `cache()` і не кидають: при помилці `[]`, тобто заглушки). Вкладка гурту → `withImages(albumItems(...), albumCoverMap(albums))`. «Усі групи» → `withImages(groupItems(groups), groupImageMap(...))` (див. питання 3).
5. **Новий `src/components/stats/stat-thumb.tsx`** (серверний):
   - `StatThumb({ item, shape: "square" | "round" })`, розмір 28px (`size-7`), `sizes="28px"`;
   - `item.imagePath` → `CatalogImage` з `alt=""` (декоративне: назва поруч текстом), `rounded-photo` або `rounded-full`;
   - без зображення (`null`/`undefined`) → декоративна заглушка `aria-hidden="true"`: `bg-surface-2 text-subtle text-[11px] font-medium`, перша літера `label` (як у `CatalogImage`);
   - `kind: "none"` → іконка замість літери: `Disc3` для «Без альбому», `UsersRound` для «Уся група» (16px, `strokeWidth 1.75`, `aria-hidden`);
   - `kind: "other"` → `null` (у таблиці його й так немає; захист на майбутнє).
6. **`CatalogImage`** (`src/components/catalog-image.tsx`): зараз при `alt=""` і невалідному шляху заглушка отримує `role="img" aria-label=""` і «?». Виправити: коли `alt === ""`, заглушка рендериться з `aria-hidden="true"` без `role`, а літера береться з нового необов'язкового пропа `fallbackLabel`. Зворотна сумісність збережена. `StatThumb` передає `fallbackLabel={item.label}`.
7. **`stats-breakdown.tsx`:**
   - новий проп `thumbnails?: boolean` (типово `true`);
   - форма мініатюри: `round` для «учасницями», `square` для «альбомами» / «групами»;
   - у `<th scope="row">` першої колонки: `<span className="flex items-center gap-2.5"><StatThumb …/><span className="min-w-0">{i.label}</span></span>`, вертикальний відступ рядка `py-1` → `py-1.5`;
   - заголовок колонки не змінюється;
   - **легенду не чіпаємо** (див. питання 4).
   - Зображення в закритому `<details>` браузер не вантажить, доки таблицю не розгорнуто (`loading="lazy"` у `next/image` за замовчуванням), тож вартість для сторінки нульова.
8. **Дизайн-токени:** лише `bg-surface-2`, `text-subtle`, `ring-line` (через `CatalogImage`). Нових кольорів немає.

### Тести п. 11 (Vitest)
- Новий `src/lib/stats/thumbs.test.ts`:
  - `withImages`: item з картою → шлях; item поза картою → `null`; `none` без `imagePath`; не мутує вхід;
  - `bucketSlices(withImages(...))` → «Інші» без `imagePath`;
  - `groupImageMap`: соло → фото учасниці; гурт → власний альбом з обкладинкою має пріоритет над новішим із каталогу; без обкладинок → `null` (перевикористати фабрики з `my-groups.test.ts`).
- Новий `src/components/stats/stats-breakdown.test.ts`:
  - моки: `./donut-loader` (`LazyDonutChart: () => null`) і `@/components/catalog-image` (`<i data-thumb={path} data-label={fallbackLabel}>`);
  - альбом з `imagePath` → `data-thumb` у рядку таблиці поруч із назвою; без → заглушка з першою літерою й `aria-hidden="true"`; «Без альбому» → svg-іконка `aria-hidden`;
  - `unitLabel="учасницями"` → `rounded-full`; «альбомами» → без `rounded-full`;
  - `thumbnails={false}` → мініатюр немає;
  - легенда (`<ol>`) мініатюр не містить;
  - текст назви в `<th scope="row">` на місці.
- `src/components/catalog-image.test.ts` (новий; `path: null`, тож без `next/image`):
  - `alt=""` → `aria-hidden="true"`, немає `role="img"`, літера з `fallbackLabel`;
  - `alt="IVE"` → як раніше (`role="img" aria-label="IVE"`).
- Наявні `slices*.test.ts` лишаються зеленими (тип розширено необов'язковим полем).

---

## Файли (зведено)
**Нові:**
- `src/components/friends/friends-menu.tsx`
- `src/components/friends/friends-menu-trigger.tsx`
- `src/components/friends/friends-menu.test.ts`
- `src/components/friends/friends-menu-trigger.test.ts`
- `src/lib/stats/thumbs.ts`
- `src/lib/stats/thumbs.test.ts`
- `src/components/stats/stat-thumb.tsx`
- `src/components/stats/stats-breakdown.test.ts`
- `src/components/catalog-image.test.ts`

**Змінити:**
- `src/app/(app)/sidebar.tsx`, `sidebar-nav.tsx`, `nav-items.ts`, `mobile-header.tsx`
- `src/components/friends/friend-link.tsx`, `friends-list.tsx` (порожній рядок → у панель)
- `src/lib/friends/list.ts` (+ тест), `src/lib/nav.ts` (JSDoc)
- `src/lib/stats/slices.ts` (тип)
- `src/components/stats/stats-breakdown.tsx`, `group-stats-view.tsx`, `profile-view.tsx`
- `src/components/catalog-image.tsx`
- тести `nav-components.test.ts`, `nav-server-components.test.ts`
- `docs/design.md` (§7 — «Друзі» як пункт меню; §9 — 7 пунктів у сайдбарі / 6 у нижній панелі + «Друзі» в шапці; §12 — мініатюри в таблицях)
- `HANDOFF.md` §1 і §7 (прибрати «панель друзів праворуч (xl+)», описати поповер) — наприкінці етапу

**Видалити:** `src/components/friends/sidebar-friends.tsx`, `src/components/friends/mobile-friends.tsx`.

## Кроки реалізації
1. [x] `activeFriendUsername` у `lib/friends/list.ts` + тести.
2. [x] Спільні класи пункту сайдбару в `nav-items.ts`, `SidebarNav` на них + проп `trailing` (вигляд не має змінитися: звірити скріншот до/після).
3. [x] `FriendsMenuTrigger`, `FriendsMenuPanel`, `FriendsMenu` + тести.
4. [x] Підключити в `sidebar.tsx` (розпірник, `NavFallback`) і `mobile-header.tsx`; видалити старі компоненти; оновити `nav-*`-тести.
5. [x] `CatalogImage`: декоративна заглушка + `fallbackLabel` + тест.
6. [x] `StatItem.imagePath`, `lib/stats/thumbs.ts` + тести.
7. [x] `StatThumb`, `StatsBreakdown` (`thumbnails`) + тест.
8. [x] Дані: `group-stats-view.tsx` (`getGroupWithChildren`), `profile-view.tsx` (`listGroups/listAllMembers/listAllAlbums`).
9. [x] `docs/design.md`, HANDOFF; `docs/feedback-02.md` (H — готово) лишається до перевірки в браузері.
10. `npm run test`, `npm run lint`, `npm run build`. У лозі не має бути `blocking-prerender-*`, бо в layout додаються лише безпечні функції з `connection()`.

## Як перевірити
**Автоматично:** `npm run test` (усі наявні й нові, включно з `no-raw-colors`, `contrast`), `npm run lint`, `npm run build`.

**У браузері** (`npm run dev`, Chrome користувача, світла й темна теми):
1. **Сайдбар:**
   - під «Додати» стоїть пункт «Друзі» (іконка `Users` у пілюлі + підпис), вигляд як у сусідів, аватарок друзів більше немає;
   - нижній блок (налаштування, тема, аватар) притиснутий донизу;
   - при перезавантаженні немає стрибка висоти меню (скелетон 7 пунктів).
2. **Клік «Друзі»:**
   - праворуч від сайдбару відкривається поповер із заголовком «Друзі» і рядками друзів (аватар, ім'я, «N карток»), без мене;
   - клік на друга → `/u/<username>`, поповер закрився;
   - повторний клік закриває; Escape закриває, фокус на кнопці;
   - клік поза поповером закриває;
   - Tab заходить у список, Tab за останнім рядком закриває меню;
   - DevTools → Accessibility: summary «Друзі», `expanded` змінюється.
3. **Активний стан:**
   - на `/u/stromz12345` і `/u/stromz12345/groups/<id>` пункт «Друзі» підсвічений;
   - на `/u/stromz12345/collection` підсвічені «Колекція» і «Друзі» (або лише «Друзі» — за відповіддю на питання 2);
   - на `/` і власному `/u/<я>` «Друзі» не підсвічений;
   - у відкритому списку рядок поточного друга підсвічений.
4. **Порожній стан і помилка:**
   - тимчасово у DevTools або тестовому акаунті без друзів — «Поки що тут нікого»;
   - при недоступному Supabase сайдбар не падає, пункт є, у поповері повідомлення про помилку.
5. **Мобільний** (DevTools device mode 360/390):
   - нижня панель із 6 пунктів без змін;
   - у шапці «Друзі (1)», список відкривається під шапкою, не виходить за екран;
   - на сторінці друга кнопка підсвічена.
6. **Статистика гурту** `/groups/<IVE id>/stats` і `/u/stromz12345/groups/<id>/stats`:
   - розгорнути «Усі альбоми (N)»: поруч із назвою квадратна мініатюра обкладинки (28px);
   - альбом без обкладинки — літера на сірому;
   - «Без альбому» — іконка диска;
   - «Усі учасниці»: круглі фото, «Уся група» — іконка;
   - легенда й діаграма без змін;
   - Network: картинки вантажаться лише після розгортання.
7. **Профіль** `/`:
   - «Колекція за групами» → «Усі групи (N)»: мініатюри гуртів як на плитках «Мої гурти» (за відповіддю на питання 3);
   - вкладка гурту → «Усі альбоми»: обкладинки;
   - «Інші (N груп)» у легенді без мініатюри.
8. Темна тема: заглушки й рамки мініатюр видно, контраст тексту не змінився.

---

## Питання до користувача
1. **Чи показувати себе («Ви») у списку «Друзі»?** Варіанти: (а) лише інші (як зараз у сайдбарі й на мобільному); (б) «Ви» першим, далі друзі за ім'ям (як колись у правій панелі). **Рекомендація: (а)** — свій профіль є на «Головній» і в «Моєму меню»; список коротший і не дублює навігацію.
2. **Підсвітка на сторінках друга `/u/<друг>/collection|groups|templates`.** (а) Світяться і розділ (Колекція / Мої гурти / Темплейти), і «Друзі»; (б) лише «Друзі». **Рекомендація: (а)** — так було з кільцем аватара; видно і «чиє», і «що саме». На самому профілі друга `/u/<друг>` світиться лише «Друзі».
3. **Мініатюри в таблиці «Усі групи» на профілі?** Власного фото в гурту немає, тож беремо те саме зображення, що на плитці «Мої гурти» (соло — фото учасниці; гурт — обкладинка найновішого альбому з вашої колекції). **Рекомендація: так** — однаково з «Моїми гуртами», без нових даних.
4. **Мініатюри в легенді діаграми теж?** **Рекомендація: ні, лише в таблиці.** Легенда — це ключ кольорів до діаграми: кружок кольору плюс фото в кожному рядку перевантажать вузьку колонку й відволікатимуть від кольору. Таблиця — саме місце для «каталожного» вигляду. Якщо хочеться, можна додати мініатюри й у легенду, лишивши кольоровий кружок перед ними.

## Рішення користувача (2026-12-04)
1. У списку «Друзі» — лише друзі, без «Ви».
2. На `/u/<друг>/collection|groups|templates` підсвічуються і розділ, і «Друзі»; на профілі друга — лише «Друзі».
3. Мініатюри — у таблицях «Усі альбоми», «Усі учасниці» і «Усі групи» (профіль). У легенді діаграми — ні.

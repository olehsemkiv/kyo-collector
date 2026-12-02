# Етап 4: Колекція (фільтри, сортування, пагінація)

## Мета
Сторінка «Мої картки» (`/cards`) стає повноцінною колекцією. Тут є фільтри за групою, учасницею, альбомом, тегами, пошук за підписом і фільтр «є дублікати», а також сортування й пагінація. Увесь стан зберігається в URL, тож посиланням можна поділитися, а back/forward працює. Перегляд зроблено як серверний компонент, параметризований `ownerId`. На етапі 6 його без змін підключать на `/u/[username]/collection` у режимі читання.

## Рішення (затверджено користувачем)
1. **Теги: OR** (картка має *хоча б один* з вибраних тегів) через `.overlaps()` на `tag_ids`. AND можна додати пізніше параметром `tagmode=all` (`.contains()`).
2. **URL лишається `/cards`**. `/collection` не створюємо.
3. **Фільтри групи/учасниці/альбому показують лише те, що є в картках власника.** Список груп, а для вибраної групи учасниць і альбомів беремо з легкого view `public.collection_facets` (distinct група/учасниця/альбом на власника), а не з усього каталогу. Теги беруться з усього каталогу.
4. **Нова міграція** `20261205000000_collection.sql` з двома view (`collection_cards`, `collection_facets`, обидва `security_invoker`). Користувач виконує її вручну в SQL Editor.
5. **Колація `"uk-x-icu"`** (є в БД) для алфавітного сортування підпису, назви групи й імені учасниці. Fallback `lower()` не потрібен.
6. **На вузькому екрані фільтри за кнопкою «Фільтри»**. Без JS на телефоні панель прихована, це прийнятно.

## Ключові технічні рішення

### Next.js 16.4 (перевірено в `node_modules/next/dist/docs/`)
- `cacheComponents: true`. Патерн як у `catalog/page.tsx`: сторінка синхронна, `props.searchParams` (Promise) передаємо в async-дочірній компонент усередині `<Suspense>` і там робимо `await`. `useSearchParams` **не використовуємо** (`use-search-params.md`: краще читати `searchParams` у page і передавати пропсами). Через це клієнтській формі не потрібен окремий Suspense.
- Форма фільтрів — звичайний `<form method="get" action={basePath}>`. Без JS це нативний GET, і він працює. З JS `onSubmit` робить `preventDefault()` і викликає `router.push(buildCollectionHref(...), { scroll: false })` усередині `startTransition`. URL виходить чистим, без `?member=&album=&q=`, а кожна зміна фільтра потрапляє в history, тож back/forward працюють. `next/form` (`02-components/form.md`) не беремо: свій `onSubmit` з `preventDefault` однаково вимикає його поведінку, а `key` на `<Form>` з рядковим action не підтримується.
- Поля форми **неконтрольовані** (`defaultValue`/`defaultChecked`). Після будь-якої навігації (клік по чипу, back, пагінація) форма має показувати новий стан, тому сервер рендерить `<CollectionFilters key={canonicalQuery} …/>`, де `canonicalQuery` — рядок з `buildCollectionHref`. Новий key перемонтовує форму.
- Пагінація й чипи — серверні `<Link>` з `href` від `buildCollectionHref`. Для пагінації scroll за замовчуванням (на початок сторінки).
- `'use cache'` не використовуємо, бо дані залежать від сесії. `listCollection` не обгортаємо в `React.cache`: аргумент — об'єкт, тож дедуплікації не буде, і в межах запиту функцію викликаємо один раз.

### Supabase / PostgREST (перевірено в `node_modules/@supabase/postgrest-js` 2.120.0)
- `select(cols, { count: 'exact' })` разом з `.range(from, to)` повертає `count` у тому ж запиті. `range` виставляє query-параметри `offset`/`limit` (`index.mjs:1068`).
- `.overlaps(col, string[])` дає `ov.{a,b}`, а `.contains(col, string[])` дає `cs.{…}`. `.ilike(col, pattern)` дає `ilike.<pattern>`. URL-кодування робить `URLSearchParams`, коми в pattern для простого фільтра (не `or()`) безпечні.
- `order(column, { ascending, nullsFirst })` можна викликати кілька разів, порядок викликів = порядок ключів.
- Генерованих типів `Database`, як і раніше, немає: ручний тип рядка + `.returns<…>()`.

### Чому view, а не `card_tags!inner` чи RPC
Розглянуті варіанти:
- **`card_tags!inner(tag_id)` + `.in('card_tags.tag_id', ids)`**. PostgREST не дублює батьківські рядки, тож count коректний. Але це покриває лише OR. Сортування «група → учасниця» за назвами потребує embed `members` через складений FK, а від нього на етапі 3 відмовились: зараз учасниць добирають окремим `.in()`-запитом. Сортувати в БД за назвою учасниці без embed не вийде.
- **RPC `list_collection(...)` (security invoker)**. Повний контроль, але треба вручну писати динамічний SQL або громіздкий `where (p_x is null or …)`, окремо повертати count і підтримувати сигнатуру. Для такого масштабу це надто складно.
- **Обрано view `public.collection_cards` з `security_invoker = true`**. Це один плаский рядок на картку з `group_name`, `member_name`, `album_title` і `tag_ids uuid[]`. Усі фільтри, сортування, count і range робляться стандартним PostgREST-запитом за звичайними колонками. RLS діє з правами викликача: view лише читає `cards`, `groups`, `members`, `albums`, `card_tags`, а SELECT на них у `authenticated` уже є. Окремі `.in()`-запити для учасниць більше не потрібні. View також знадобиться на етапах 5 і 6.
- Продуктивність: `tag_ids` обчислюється підзапитом для кожного рядка власника. Для кількох тисяч карток це мілісекунди. Наявний індекс `cards_owner_created_idx (owner_id, created_at desc)` покриває дефолтне сортування, а PK `card_tags (card_id, tag_id)` покриває підзапит. **Нових індексів, зокрема trigram, не додаємо.**

### Пошук (`q`)
- Шукаємо лише в `caption`, через `ilike '%…%'`. Функція `escapeLike(s)` екранує `\` → `\\`, `%` → `\%`, `_` → `\_` (у Postgres escape-символ LIKE за замовчуванням `\`). Pattern = `%${escapeLike(q)}%`.
- Особливість PostgREST: у значенні `like/ilike` символ `*` трактується як `%`. Тому `*` у запиті користувача видаляємо в парсері, разом із нормалізацією пробілів. У тесті це перевіряється.

### Сортування (стабільне, з tie-breaker `id`)
| `sort` | Ключі |
|---|---|
| `new` (дефолт, не пишеться в URL) | `created_at desc`, `id desc` |
| `old` | `created_at asc`, `id asc` |
| `caption` (А–Я) | `caption asc`, `created_at desc`, `id desc` |
| `group` | `group_name asc`, `member_name asc nullsFirst` (групові картки «вся група» першими), `caption asc`, `id asc` |
| `qty` | `quantity desc`, `created_at desc`, `id desc` |

### Параметри URL
`group`, `member`, `album` — uuid. `tag` повторюється (`?tag=a&tag=b`, так їх і подають нативні чекбокси з `name="tag"`). Далі `q`, `dup=1`, `sort`, `page`. Канонічний порядок задає `buildCollectionHref`. Дефолти (`sort=new`, `page=1`, `dup` вимкнено, порожні значення) у URL не пишуться. Будь-яка зміна фільтра чи сортування скидає `page`.

## Зміни в базі

Файл `supabase/migrations/20261205000000_collection.sql`. Ідемпотентний, **користувач виконує його вручну в SQL Editor**. Нових таблиць немає, лише view. Ескіз:

```sql
-- Етап 4: плаский view колекції для фільтрів/сортування/пагінації. Виконується вручну. Ідемпотентна.
-- security_invoker: RLS і гранти базових таблиць діють з правами викликача (PG15+).
-- Якщо колації "und-x-icu" немає (див. перевірку) — замінити `x collate "und-x-icu"` на `lower(x)`.
create or replace view public.collection_cards
with (security_invoker = true) as
select
  c.id,
  c.owner_id,
  c.group_id,
  c.member_id,
  c.album_id,
  c.caption collate "und-x-icu"  as caption,
  c.image_path,
  c.quantity,
  c.created_at,
  g.name    collate "und-x-icu"  as group_name,
  m.name    collate "und-x-icu"  as member_name,
  a.title                        as album_title,
  a.year                         as album_year,
  array(select ct.tag_id from public.card_tags ct where ct.card_id = c.id) as tag_ids
from public.cards c
join public.groups g       on g.id = c.group_id
left join public.members m on m.id = c.member_id
left join public.albums a  on a.id = c.album_id;

comment on view public.collection_cards is 'Етап 4: колекція (security_invoker, лише читання)';

-- Права: нічого автоматично; лише SELECT для authenticated, нічого для anon.
revoke all on public.collection_cards from public, anon, authenticated;
grant select on public.collection_cards to authenticated;

notify pgrst, 'reload schema';
```
Примітки:
- `create or replace view` повторно з тим самим визначенням проходить без помилок. Якщо колонки колись доведеться змінити (порядок чи типи), спершу `drop view if exists public.collection_cards;`.
- `array(subquery)` повертає `'{}'` замість `null`, тож `coalesce` не потрібен.
- Колація `und-x-icu` детермінована, тож `ilike` по `caption` працює. Перевірити до запуску: `select collname from pg_collation where collname = 'und-x-icu';`. Якщо порожньо, використати fallback `lower(...)` (тоді сортування за `caption` теж іде по lower-колонці, а `ilike` лишається на оригінальному `c.caption`, тобто треба додати окрему колонку `caption_sort = lower(c.caption)` і сортувати за нею).
- RLS на view не вмикається (у Postgres view не має власних RLS-політик). Безпеку забезпечує `security_invoker`. Supabase linter не повинен показувати «Security Definer View».
- Write-грантів немає. View з join не є auto-updatable, і в нас лише SELECT.

## Файли

### Створити
| Файл | Призначення |
|---|---|
| `supabase/migrations/20261205000000_collection.sql` | міграція вище |
| `supabase/dev/seed_collection.sql` | **dev-only** seed тестових карток (див. «Як перевірити»). Не міграція, у `migrations/` не класти |
| `supabase/dev/cleanup_collection_seed.sql` | видалення seed-карток |
| `src/lib/collection/params.ts` | чистий модуль без імпорту клієнтів. Типи: `CollectionSort = 'new'\|'old'\|'caption'\|'group'\|'qty'`; `CollectionFilters = { groupId: string\|null; memberId: string\|null; albumId: string\|null; tagIds: string[]; q: string\|null; dup: boolean; sort: CollectionSort; page: number }`; `RawSearchParams = Record<string, string \| string[] \| undefined>`. Константи `COLLECTION_PAGE_SIZE = 48`, `MAX_TAG_FILTERS = 20`, `MAX_Q_LENGTH = 100`, `MAX_PAGE = 10000`, `SORT_OPTIONS: { value, label }[]` («Спочатку нові», «Спочатку старі», «Підпис А–Я», «Група → учасниця», «Найбільше копій»). Функції: **`parseCollectionParams(raw)`** працює так: перше значення для скалярів; uuid через `isUuid` з `@/lib/catalog/validation` і `toLowerCase()`; `member`/`album` без валідного `group` відкидаються; `tag` збирається з усіх значень, лише uuid, lowercase, без дублікатів, перші 20; `q` → видалити `*`, `normalizeName` (trim + схлопнути пробіли), обрізати до 100 code points (`[...s]`), `''` → null; `dup === '1'`; `sort` з enum, інакше `'new'`; `page` за `^\d{1,5}$`, у межах `1..MAX_PAGE`, інакше 1. Невідомі ключі ігноруються, функція ніколи не кидає винятків. **`sanitizeCollectionFilters(f, { groupIds: Set<string>; selected: { members: {id}[]; albums: {id}[] } \| null; tagIds: Set<string> })`**: група не існує → group/member/album = null; учасниця не з цієї групи → null; альбом так само; теги лише наявні. **`buildCollectionHref(basePath, f, patch?: Partial<CollectionFilters>)`** будує канонічний URL (порядок `group, member, album, tag…, q, dup, sort, page`, дефолти пропускає). Якщо `patch` змінює щось, крім `page`, і в ньому немає `page`, то `page` = 1. Якщо в `patch` змінюється `groupId`, то member і album = null. **`hasActiveFilters(f)`**: group/member/album/tags/q/dup, без sort і page. **`filtersFromFormData(fd)`**: обгортка над `parseCollectionParams` для клієнтського submit (`getAll('tag')`) |
| `src/lib/collection/params.test.ts` | тести (нижче) |
| `src/lib/collection/query-helpers.ts` | чисті функції: `escapeLike(s)`, `captionPattern(q)` → `%…%`; `sortSpec(sort): { column: 'created_at'\|'caption'\|'group_name'\|'member_name'\|'quantity'\|'id'; ascending: boolean; nullsFirst?: boolean }[]` (таблиця вище); `pageRange(page, size)` → `{ from: (page-1)*size, to: page*size-1 }`; `totalPages(total, size)` → `max(1, ceil(total/size))`; `pluralCards(n)` → «картку/картки/карток» за правилами української (1, 21 → «картку»; 2–4, 22–24 → «картки»; 0, 5–20, 11–14, 111 → «карток») |
| `src/lib/collection/query-helpers.test.ts` | тести |
| `src/lib/collection/queries.ts` | `import 'server-only'`. `listCollection(ownerId, f): Promise<{ items: CardListItem[]; total: number; outOfRange: boolean }>`. Запит: `from('collection_cards').select('id, caption, image_path, quantity, created_at, group_id, group_name, member_id, member_name', { count: 'exact' }).eq('owner_id', ownerId)`, далі умовно `.eq('group_id')`, `.eq('member_id')`, `.eq('album_id')`, `.overlaps('tag_ids', f.tagIds)` (якщо не порожній), `.ilike('caption', captionPattern(q))`, `.gt('quantity', 1)` (dup). Потім цикл `sortSpec(f.sort)` → `.order(...)`, `.range(pageRange(...))`, `.returns<CollectionRow[]>()`. Мапінг у `CardListItem` (`group: { id: group_id, name: group_name }`, `member: member_id && member_name ? {…} : null`). **Сторінка поза межами:** якщо `error.code === 'PGRST103'` (PostgREST 416) або `data.length === 0 && count > 0`, зробити повторний запит з тими ж фільтрами і `{ count: 'exact', head: true }` та повернути `{ items: [], total, outOfRange: true }`. Будування фільтрів винести в локальну функцію `applyFilters(query, ownerId, f)`, щоб основний запит і count-запит не розходились. Інші помилки → `console.error` + `{ items: [], total: 0, outOfRange: false }` |
| `src/components/collection/collection-view.tsx` | **async server**, owner-agnostic. Пропи: `{ ownerId: string; basePath: string; rawParams: RawSearchParams; isOwner: boolean; ownerName?: string }`. Логіка: `parseCollectionParams` → `Promise.all([listGroups(), listTags(), parsed.groupId ? getGroupWithChildren(parsed.groupId) : null])` (з `@/lib/catalog/queries`) → `sanitizeCollectionFilters` → `listCollection(ownerId, filters)`. Макет: `grid grid-cols-1 gap-8 md:grid-cols-[16rem_1fr]` (як у `catalog-content.tsx`). Ліворуч `<CollectionFilters key={canonical} …/>`. Праворуч рядок «Знайдено {total} {pluralCards(total)}» + `ActiveFilterChips` + `CollectionGrid` + `Pagination`. Порожні стани: `total === 0 && !hasActiveFilters` → «Карток ще немає» (для `isOwner` ще посилання «Додати першу картку» → `/cards/new`; для чужої — «У {ownerName} ще немає карток»), панель фільтрів у цьому стані не показувати. `total === 0 && hasActiveFilters` → «За цими фільтрами нічого не знайдено» + посилання «Скинути фільтри» (`basePath`). `outOfRange` → «Сторінки {page} немає» + посилання на останню сторінку |
| `src/components/collection/collection-filters.tsx` | `'use client'`. Пропи: `basePath`, `filters`, `groups`, `members` (лише вибраної групи), `albums` (лише вибраної групи), `tags`. Вміст: `<form method="get" action={basePath}>` з полями: пошук `name="q"` (`type="search"`, `maxLength=100`, placeholder «Пошук за підписом»); `select name="group"` («Усі групи» + групи); `select name="member"` («Усі учасниці», disabled без групи з підказкою «Спершу оберіть групу»); `select name="album"` (так само, у підписі рік); чекбокси `name="tag" value={id}` (системні першими); чекбокс `name="dup" value="1"` «Лише з дублікатами (×2+)»; `select name="sort"`; кнопка «Застосувати» (видима завжди, бо потрібна без JS) і посилання «Скинути фільтри» → `basePath`. З JS: зміна `group` очищає member і album (`form.elements` → `value = ''`) і викликає `form.requestSubmit()`; зміни інших select і чекбоксів теж одразу роблять `requestSubmit()`, а `q` подається через Enter або кнопку. `onSubmit`: `preventDefault` → `filtersFromFormData` → `startTransition(() => router.push(buildCollectionHref(basePath, f), { scroll: false }))`. Поки `isPending`, кнопка disabled з підписом «Застосування…». Мобільне згортання: кнопка `md:hidden` «Фільтри{N > 0 ? ` · ${N}` : ''}», `aria-expanded`, панель `open ? 'block' : 'hidden md:block'`. Без JS на desktop панель видима. Стилі інпутів як у `card-form.tsx` (zinc) |
| `src/components/collection/active-filter-chips.tsx` | server. Для кожного активного фільтра показує чип «Група: X ×», «Учасниця: Y ×», «Альбом: Z ×», «Тег: T ×» (кожен тег окремо), «Пошук: “q” ×», «Дублікати ×». `<Link>` з `buildCollectionHref(basePath, f, patch)`: прибирає саме цей фільтр; прибирання групи скидає й учасницю з альбомом. Назви беруться з уже завантажених каталогів. Якщо чипів більше одного, наприкінці посилання «Скинути все» |
| `src/components/collection/collection-grid.tsx` | server. Сітка `grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4` (у правій колонці вужче, ніж на етапі 3). Плитка: розмітка з `cards-grid.tsx` переїжджає в `card-tile.tsx`. `sizes="(min-width:1024px) 18vw, (min-width:640px) 30vw, 50vw"`. `priority` для перших 4 плиток не ставимо: `unoptimized` + lazy достатньо |
| `src/components/collection/card-tile.tsx` | server. Одна плитка (посилання на `/cards/{id}`, `CardImage`, бейдж `×N`, caption, «Група · Учасниця»). Буде перевикористана на етапі 5 («останні додані картки») |
| `src/components/collection/pagination.tsx` | server. Пропи: `basePath`, `filters`, `total`. Якщо `totalPages ≤ 1`, нічого не показує. `<nav aria-label="Пагінація">`: «← Попередня» / «Сторінка X з Y» / «Наступна →». На крайніх сторінках замість посилання `<span aria-disabled>`. У посиланнях `rel="prev"` / `rel="next"` |
| `src/components/collection/collection-skeleton.tsx` | fallback для Suspense: сайдбар-плейсхолдер + 12 плиток `aspect-[55/85] animate-pulse` |
| `src/app/(app)/cards/my-collection.tsx` | async server: `{ searchParams }: { searchParams: Promise<RawSearchParams> }` → `requireUser()` + `await searchParams` → `<CollectionView ownerId={user.id} basePath="/cards" rawParams={…} isOwner />` |

### Змінити
| Файл | Зміна |
|---|---|
| `src/app/(app)/cards/page.tsx` | `CardsPage(props: PageProps<'/cards'>)`: заголовок «Мої картки» + «Додати картку» лишаються; `<Suspense fallback={<CollectionSkeleton/>}><MyCollection searchParams={props.searchParams}/></Suspense>`. Локальний `GridSkeleton` видалити |
| `src/lib/cards/queries.ts` | видалити `CARDS_LIMIT` і `listMyCards` (разом з типом `ListRow`). `getCard` не чіпати |
| `src/lib/types/card.ts` | без змін (`CardListItem` перевикористовується) |
| `docs/features/04-collection.md` | відмічати кроки `[x]` під час реалізації |

### Видалити
- `src/app/(app)/cards/cards-grid.tsx`. Розмітка переїжджає в `card-tile.tsx` / `collection-grid.tsx`, напис «Показано останні 200» зникає.

Не чіпати: `actions.ts` (там уже є `revalidatePath('/cards')`, і цього достатньо), `card-form.tsx`, `dal.ts`, supabase-клієнти, `catalog/*`. Маршрут `/u/[username]/collection` зараз **не створюємо**.

## Кроки реалізації
1. [x] Отримати від користувача відповіді на «Рішення» 1–6. Перечитати `node_modules/next/dist/docs/01-app/01-getting-started/08-caching.md` (searchParams у Suspense), `03-api-reference/03-file-conventions/page.md` (`searchParams`), `03-api-reference/04-functions/use-router.md` (`push`, `scroll: false`).
2. [x] Написати `supabase/migrations/20261205000000_collection.sql` (колація `uk-x-icu`, додано view `collection_facets`). Користувач виконує вручну. ~~Зупинитися~~: попросити користувача виконати `select collname from pg_collation where collname = 'und-x-icu';` (якщо порожньо, перейти на fallback `lower`), потім саму міграцію та SQL-перевірки нижче.
3. [x] `src/lib/collection/params.ts` + `query-helpers.ts` з тестами → `npm run test`.
4. [x] `src/lib/collection/queries.ts`. Одним тестовим рендером перевірити, що `collection_cards` доступний через PostgREST (якщо помилка `PGRST205` «relation not found», значить кеш схеми не оновився: виконати `notify pgrst, 'reload schema';`).
5. [x] Компоненти `src/components/collection/*` (спершу `card-tile` і `collection-grid`, потім `pagination`, `active-filter-chips`, `collection-filters`, `collection-view`, `collection-skeleton`).
6. [x] `my-collection.tsx`, оновлений `cards/page.tsx`. Видалити `cards-grid.tsx`, `listMyCards`, `CARDS_LIMIT`.
7. [x] `npm run lint`, `npm run test`, `npm run build`. Помилок «uncached data / searchParams outside Suspense» бути не повинно.
8. [x] Seed-скрипти в `supabase/dev/`. Користувач запускає seed для свого username, далі браузерна перевірка, потім cleanup.

Стиль нейтральний (zinc), як на етапах 2–3. Дизайн буде на етапі 7. Усі тексти українською.

## Як перевірити

### Unit-тести (Vitest)
`params.test.ts`:
- Порожній об'єкт → дефолти (`sort 'new'`, `page 1`, усе null/порожнє/false).
- `group` не uuid (`'abc'`, `"' or 1=1"`, `''`) → null. Uuid у верхньому регістрі → lowercase. Масив `['<uuid>', 'x']` → перший.
- `member`/`album` валідні, але без `group` → null. З `group` → лишаються.
- `tag`: рядок → `[id]`; масив з дублікатами, сміттям і різним регістром → унікальні lowercase uuid; 25 валідних → 20.
- `q`: `'  Winter   POB '` → `'Winter POB'`; `'   '` → null; 150 символів → 100 code points (з емодзі не рветься surrogate pair); `'50%*off'` → `'50%off'` (зірочка видалена, `%` лишається, бо екранування робить builder).
- `dup`: `'1'` → true; `'true'`, `'0'`, масив `['0','1']` → false (береться перше значення).
- `sort`: кожне значення enum → воно ж; `'NEW'`, `'random'`, `''` → `'new'`.
- `page`: `'2'` → 2; `'0'`, `'-1'`, `'1.5'`, `'abc'`, `'1e3'`, `'999999'`, `''` → 1; `'10000'` → 10000; `'10001'` → 1.
- Невідомі ключі (`foo`, `__proto__`) ігноруються, не кидає.
- `sanitizeCollectionFilters`: неіснуюча група → усі три null; учасниця з іншої групи → null, альбом лишається; невідомий тег відкидається.
- `buildCollectionHref`: дефолти → рівно `basePath` без `?`; повний набір → канонічний порядок і коректне кодування (`q` з пробілом, кирилицею, `&`, `#`); patch `{ groupId: X }` скидає member, album і page; patch `{ page: 3 }` зберігає решту; patch `{ tagIds: [...] }` скидає page. Roundtrip: `parseCollectionParams(Object.fromEntries-з-getAll(new URL(href).searchParams))` дорівнює вихідним фільтрам.
- `hasActiveFilters`: лише sort/page → false; будь-який фільтр → true.

`query-helpers.test.ts`:
- `escapeLike`: `'50%'` → `'50\%'`, `'a_b'` → `'a\_b'`, `'C:\x'` → `'C:\\x'`, звичайний текст без змін. `captionPattern('a_b')` → `'%a\_b%'`.
- `sortSpec`: для кожного `sort` перевіряється точна послідовність ключів з таблиці; останній ключ завжди `id`; у `group` для `member_name` стоїть `nullsFirst: true`.
- `pageRange(1, 48)` → `{0, 47}`, `pageRange(3, 48)` → `{96, 143}`. `totalPages(0)` → 1, `(48)` → 1, `(49)` → 2, `(96)` → 2, `(97)` → 3.
- `pluralCards`: 0 → «карток», 1 → «картку», 2 → «картки», 4 → «картки», 5 → «карток», 11 → «карток», 12 → «карток», 21 → «картку», 22 → «картки», 101 → «картку», 111 → «карток».

### SQL-перевірки (SQL Editor, після міграції)
```sql
-- гранти: лише SELECT для authenticated, нічого для anon
select grantee, privilege_type from information_schema.role_table_grants
where table_schema = 'public' and table_name = 'collection_cards'
  and grantee in ('anon','authenticated','PUBLIC') order by 1,2;
-- security_invoker увімкнено
select relname, reloptions from pg_class where relname = 'collection_cards';  -- {security_invoker=true}

begin;
set local role authenticated;
set local request.jwt.claims = '{"sub":"<uid_B>","email":"<email_B>","role":"authenticated"}';
select count(*) from public.collection_cards where owner_id = '<uid_A>';      -- = кількість карток A (читання друзів)
select id, tag_ids from public.collection_cards where owner_id = '<uid_A>' limit 3; -- tag_ids = '{}' або масив
select count(*) from public.collection_cards
 where owner_id = '<uid_A>' and tag_ids && array['<T1>','<T2>']::uuid[];      -- OR-фільтр
set local request.jwt.claims = '{"sub":"<uid_A>","email":"stranger@gmail.com","role":"authenticated"}';
select count(*) from public.collection_cards;                                  -- 0 (не в allowlist)
rollback;

begin; set local role anon;
select count(*) from public.collection_cards;                                  -- 42501 permission denied
rollback;

-- сортування кирилиці/латиниці (після seed): очікуємо нечутливий до регістру алфавітний порядок
select caption from public.collection_cards where owner_id = '<uid_A>' order by caption limit 20;
```

### Тестові дані: seed і cleanup
Перевикористати одне фото не вийде: `cards_image_path_key unique` і CHECK вимагають шлях `{owner_id}/{uuid}.(webp|jpg)`. Пропонований безпечний підхід:
- **Seed у SQL Editor** (`supabase/dev/seed_collection.sql`) вставляє, наприклад, 120 карток з **унікальними фіктивними шляхами** `owner_id || '/' || gen_random_uuid() || '.webp'`, без файлів у Storage. CHECK і unique проходять. `CardImage` отримає валідний шлях, але браузер покаже бите зображення. Для перевірки фільтрів, сортування й пагінації цього достатньо. Позначка: caption починається з `[seed] `, щоб cleanup зачіпав лише ці рядки.
- **Cleanup** (`supabase/dev/cleanup_collection_seed.sql`) робить `delete … where owner_id = v_owner and caption like '[seed] %'` (`card_tags` видаляються каскадом). Файлів у Storage немає, тож сиріт не буде. Якщо seed-картку видалити через UI, `storage.remove` неіснуючого файлу лише залогує помилку, і це нормально.
- (Необов'язково, якщо потрібні справжні фото.) Додати кілька карток через UI. Для пагінації вистачить фіктивних.

Ескіз seed (developer доводить до робочого стану; `REPLACE_ME` = свій username; SQL Editor працює як `postgres`, тому RLS обходиться, а `owner_id` задаємо явно):
```sql
-- DEV ONLY. Не міграція. Створює 120 seed-карток для одного користувача.
do $$
declare
  v_owner uuid := (select id from public.profiles where username = 'REPLACE_ME');
  v_group uuid; v_member uuid; v_album uuid; v_card uuid;
  v_names text[] := array['Winter POB','айдол','Ёлка','apple','Banana','Зима','ʼЯблуко','Fansign','бонус','Zeta'];
  i int;
begin
  if v_owner is null then raise exception 'profile not found'; end if;
  if not exists (select 1 from public.groups) then raise exception 'catalog is empty'; end if;
  for i in 1..120 loop
    select id into v_group from public.groups order by random() limit 1;
    v_member := null; v_album := null;
    if random() > 0.2 then
      select id into v_member from public.members where group_id = v_group order by random() limit 1;
    end if;
    if random() > 0.3 then
      select id into v_album from public.albums where group_id = v_group order by random() limit 1;
    end if;
    insert into public.cards (owner_id, group_id, member_id, album_id, caption, image_path, quantity, created_at)
    values (v_owner, v_group, v_member, v_album,
            '[seed] ' || v_names[1 + (i % array_length(v_names, 1))] || ' ' || i,
            v_owner::text || '/' || gen_random_uuid()::text || '.webp',
            case when random() < 0.2 then 2 + floor(random() * 3)::int else 1 end,
            now() - make_interval(mins => i))
    returning id into v_card;
    insert into public.card_tags (card_id, tag_id)
      select v_card, t.id from public.tags t where random() < 0.3;
  end loop;
end $$;
```
Примітка: префікс `[seed] ` однаковий у всіх, тож сортування «Підпис А–Я» по seed-картках фактично йде за частиною після префікса. Цього достатньо, щоб перевірити змішані латиницю/кирилицю й регістр.

Cleanup:
```sql
delete from public.cards
where owner_id = (select id from public.profiles where username = 'REPLACE_ME')
  and caption like '[seed] %'
returning id;
```

### Браузер (`npm run dev`, http://localhost:3000)
Підготовка: у каталозі ≥2 групи з учасницями й альбомами, кілька тегів; запущено seed (120 карток) + 2–3 справжні картки через UI.
1. `/cards`: «Знайдено 123 картки», 48 плиток, від найновіших, внизу «Сторінка 1 з 3» і «Наступна →». Напису «Показано останні 200» немає.
2. Пагінація: «Наступна» → `?page=2`, інші плитки, scroll на початок. «Попередня» на сторінці 1 і «Наступна» на останній неактивні. Остання сторінка містить решту (27). Ручний `?page=99` → «Сторінки 99 немає» + посилання на останню. `?page=abc`, `?page=0`, `?page=-5` → сторінка 1 без помилок.
3. Група: вибрати G1 → URL `?group=<G1>`, усі плитки з G1, лічильник оновився, у select «Учасниця» лише учасниці G1, в «Альбом» лише альбоми G1. Вибрати учасницю M1 → `?group=…&member=…`. Змінити групу на G2 → учасниця й альбом скинулись, URL без `member`/`album`.
4. Альбом: вибрати A1 → лише картки цього альбому. Чип «Альбом: A1 ×» прибирає лише його.
5. Теги: позначити POB → лише картки з POB. Додати Фансайн → картки з POB **або** Фансайн, і лічильник не менший, ніж з одним POB. Дублікатів плиток немає (картка з обома тегами показується один раз, count збігається з кількістю плиток на всіх сторінках).
6. Пошук: `winter` → знаходить «Winter POB» (регістр неважливий). Кирилиця `зима` → «Зима …». `%` і `_` шукаються буквально (створити картку з підписом `50%_off`: `50%` знаходить лише її, `_` не працює як wildcard).
7. «Лише з дублікатами» → усі плитки мають бейдж `×N`.
8. Сортування: «Спочатку старі» (перша — найстаріша seed-картка); «Підпис А–Я» (латиниця й кирилиця за алфавітом, великі й малі не розділені); «Група → учасниця» (групи за алфавітом, усередині групові картки «вся група» першими, далі учасниці за алфавітом); «Найбільше копій» (спершу ×4, ×3, …). При зміні сортування фільтри зберігаються, а `page` скидається.
9. Комбінація: група + тег + пошук + dup + sort + page 2. Скопіювати URL в нову вкладку → той самий стан форми і той самий результат. Back/forward проходять по кроках, і форма синхронізується (значення полів відповідають URL).
10. Чипи: кожен × прибирає один фільтр. «Скинути фільтри» / «Скинути все» → чистий `/cards`.
11. Невалідні параметри: `?group=abc&member=<uuid без group>&tag=xyz&sort=hack&dup=yes&foo=1` → сторінка без помилок, усі фільтри проігноровані. `?group=<випадковий uuid>` → фільтр групи проігноровано (чипа немає).
12. Порожні стани: фільтр без збігів (пошук `qqqzzz`) → «За цими фільтрами нічого не знайдено» + «Скинути фільтри». Після cleanup і видалення своїх карток, або з другим акаунтом без карток → «Карток ще немає» + «Додати першу картку», панелі фільтрів немає.
13. Без JS (DevTools → Disable JavaScript): форма працює кнопкою «Застосувати» (URL з порожніми параметрами допустимий: парсер їх ігнорує). Зміна групи без JS + «Застосувати» → невідповідну учасницю відкинуто санітизацією.
14. Ширина ~375px: фільтри сховані за кнопкою «Фільтри · N», відкриваються над сіткою. Сітка у 2 колонки, нічого не вилазить за межі. На ≥768px сайдбар ліворуч.
15. Після додавання, редагування чи видалення картки повернення на `/cards` показує актуальні дані (`revalidatePath` з етапу 3).
16. `npm run build` проходить. У консолі немає помилок, у терміналі немає попереджень про searchParams поза Suspense.
17. Після перевірки запустити cleanup і переконатися, що лишились лише справжні картки.

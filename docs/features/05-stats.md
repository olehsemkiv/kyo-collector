# Етап 5: Статистика (профіль і сторінка групи)

## Мета
Сторінка профілю `/u/[username]` показує аватар, ім'я, загальну кількість карток, кругову діаграму (donut) «% колекції за альбомами» з перемикачем «Усі групи / конкретна група» та останні 12 доданих карток. Сторінка групи `/groups/[id]` показує, скільки у вас карток цієї групи, і розподіл за альбомами й учасницями. Обидва перегляди owner-agnostic (`ownerId` + `isOwner`), тож на етапі 6 їх лише підключать до друзів.

## Рішення, що потребують відповіді користувача

**Відповідь користувача: схвалено всі рекомендації планувальника (1–7 нижче).** Підсумок:
1. Картки (рядки `cards`) для діаграм і відсотків; копії другим числом, якщо відрізняються («71 картка · 73 копії»).
2. «Без альбому» — окремий нейтральний сегмент, ніколи не в «Інших».
3. Максимум 8 сегментів разом з «Інші» і «Без альбому»; повна таблиця в `<details>`.
4. `/` рендерить власний профіль без редиректу.
5. «Останні» = 12 останніх доданих карток (`created_at`).
6. Сторінка групи: дві діаграми — за альбомами й за учасницями («Уся група» для карток без учасниці).
7. `/u/[username]` працює read-only для будь-кого з allowlist; посилання «Уся колекція» в чужому профілі поки немає.
1. **Одиниця підрахунку.** Рекомендація: діаграма й відсотки рахуються **за картками** (рядки `cards`, кожна картка один раз, без дублікатів), бо питання «які альбоми я збираю» стосується різних карток, а не копій. Копії (сума `quantity`) показуємо другим числом, коли вони відрізняються: «71 картка · 73 копії». Альтернатива: усе рахувати за копіями. Обидва числа беруться з одного запиту, тож перемкнути пізніше легко.
2. **Картки без альбому** (івенти, фансайни, POB) — окремий сегмент «Без альбому» нейтрального кольору. Він **ніколи не потрапляє в «Інші»**, бо це смислово інша категорія, і користувачеві важливо бачити її частку. Альтернатива: не показувати їх у діаграмі зовсім, але тоді відсотки не відповідатимуть «% усієї колекції» з побажань.
3. **«Інші»**: не більше **8 сегментів**. Якщо елементів більше, показуємо найбільші альбоми, а решту зводимо в «Інші (K альбомів)». «Без альбому» й «Інші» входять у ліміт 8. Повний список без групування доступний у таблиці під діаграмою (`<details>` «Усі альбоми (N)»).
4. **Головна `/`**: рекомендація — **рендерити на `/` власний профіль** тим самим компонентом (`basePath="/"`), без редиректу. Причина: під `cacheComponents` сесія читається лише всередині `<Suspense>`, а `redirect()` після початку стрімінгу стає клієнтським meta-редиректом (`redirect.md`) з помітним миготінням. Редирект у `proxy.ts` потребував би зайвого запиту до БД на кожен `/`. Альтернатива: клієнтський редирект на `/u/<username>`, якщо потрібна одна канонічна адреса.
5. **«Останні оновлення»**: беремо **останні додані** (`created_at`). Редаговані картки (`updated_at`) не показуємо, щоб дрібна правка підпису не піднімала стару картку нагору. Кількість: 12.
6. **Сторінка групи**: дві діаграми поруч — «За альбомами» і «За учасницями» (групові картки без учасниці йдуть сегментом «Уся група»). Альтернатива: лише альбоми, як у `docs/plan.md`.
7. **Чужі профілі вже зараз**: `/u/[username]` одразу працює для **будь-якого користувача з allowlist**, у режимі читання. RLS це дозволяє вже з етапу 1, а за правилами домену друзі й так бачать усе. Етап 6 додасть лише навігацію (бокову панель) і `/u/[username]/collection`. До того в чужому профілі посилання «Уся колекція» немає.

## Ключові технічні рішення

### Next.js 16.4 (перевірено в `node_modules/next/dist/docs/`)
- Патерн як на етапах 3–4: `page.tsx` синхронний, `props.params` і `props.searchParams` (Promise) передаються в async-дочірній компонент усередині `<Suspense>`, де робиться `await`. Тип `PageProps<'/u/[username]'>` / `PageProps<'/groups/[id]'>` генерується під час `next dev` / `next build`.
- `notFound()` викликається в дочірньому компоненті під Suspense (`not-found.md`, розділ «after streaming has started»). Рендериться найближчий `not-found.tsx`, статус лишається 200 + `noindex`. Для закритого застосунку це прийнятно, так само як у `/cards/[id]`.
- `'use cache'` не використовуємо (дані залежать від сесії). `getProfileByUsername` обгортаємо в `React.cache` (аргумент — рядок, тож дедуплікація працює).
- Recharts працює лише в **client component** (`'use client'`). Серверні компоненти передають у нього тільки серіалізовані дані (масив сегментів).

### Recharts (Context7 недоступний; після встановлення перевірити в `node_modules/recharts`)
- Встановити: `npm i recharts`. Очікується версія 3.x. Перевірити `node_modules/recharts/package.json` → `peerDependencies`: мають бути `react`/`react-dom` `^19` і, можливо, `react-is`. Якщо npm попередить про `react-is`, виконати `npm i react-is@19.3.0` (версія як у `react`). `--legacy-peer-deps` **не використовувати**: якщо peer-конфлікт не вирішується, зупинитися й повідомити.
- API звірити з `node_modules/recharts/types/` (`polar/Pie.d.ts`, `chart/PieChart.d.ts`, `component/Tooltip.d.ts`, `component/Cell.d.ts`): `PieChart width height`, `Pie data dataKey nameKey innerRadius outerRadius startAngle endAngle paddingAngle stroke isAnimationActive`, колір сегмента — поле `fill` у кожному об'єкті `data` або `<Cell fill>` (якщо `Cell` у 3.x позначено deprecated, брати `fill` у даних).
- **Фіксований розмір** `PieChart width={240} height={240}`, без `ResponsiveContainer`. `ResponsiveContainer` міряє DOM і на сервері рендериться з нульовим розміром, що дає попередження й стрибок макета. На вузькому екрані 240px поміщається.
- **SSR**: спершу пробуємо звичайний рендер client component. Після `npm run build` + `npm run dev` перевірити консоль на hydration-попередження і те, що на сервері немає помилок (`window is not defined`). Якщо проблеми є, обгорнути діаграму в `next/dynamic(() => import('./donut-chart'), { ssr: false, loading: () => <коло-плейсхолдер 240×240/> })`. Це робиться **всередині client-файлу** (`ssr:false` у server component заборонено, `lazy-loading.md`). Легенда й таблиця все одно серверні, тож без JS зміст доступний.
- `isAnimationActive={false}`: немає розбіжностей при гідратації і не потрібно окремо обробляти `prefers-reduced-motion`.
- `startAngle={90} endAngle={-270}`: перший (найбільший) сегмент починається з 12 години й іде за годинниковою стрілкою, в тому ж порядку, що й легенда. `paddingAngle={slices.length > 1 ? 1 : 0}` (один сегмент на 100% без розриву), `stroke="#fff"` `strokeWidth={2}` для розділення сусідніх кольорів.
- Tooltip: власний `content` або `formatter`: «Назва — N карток (P%)», копії, якщо вони відрізняються.
- Число в центрі donut (загальна кількість) — **HTML-оверлей** (`absolute inset-0 flex items-center justify-center`) над SVG, не `<Label>`. Він рендериться на сервері і не залежить від Recharts.

### Доступність і dataviz
- Обгортка діаграми: `<figure>` з `role="img"` на контейнері SVG і `aria-label="Діаграма: розподіл 71 картки за альбомами"`. Поруч **видима легенда** `<ol>`: кольоровий квадрат, назва (альбом · рік, у режимі «Усі групи» ще « · Група»), кількість, відсоток. Колір не єдиний носій інформації, бо легенда текстова й у тому ж порядку.
- Під легендою `<details><summary>Усі альбоми (N)</summary><table>…` — повна таблиця без «Інших» (Альбом | Рік | Група | Картки | Копії | %). Це fallback без діаграми.
- Палітра (`src/lib/stats/palette.ts`): 8 насичених кольорів з контрастом ≥3:1 до білого фону (WCAG 1.4.11), сусідні за відтінком рознесені: `#2563EB` (blue-600), `#D97706` (amber-600), `#7C3AED` (violet-600), `#059669` (emerald-600), `#DC2626` (red-600), `#0891B2` (cyan-600), `#DB2777` (pink-600), `#65A30D` (lime-600). Нейтральні: «Без альбому» / «Уся група» = `#52525B` (zinc-600), «Інші» = `#A1A1AA` (zinc-400). Кольори призначаються за рангом сегмента в поточному перегляді. Перед здачею developer перевіряє контраст у DevTools. Остаточні кольори дасть дизайн-система на етапі 7, тому палітра лежить в окремому модулі.
- Rainbow-перевантаження немає: максимум 8 сегментів, решта йде в «Інші».

### Відсотки (сума рівно 100)
- **Метод найбільших залишків (Hamilton)** на цілих відсотках: `floor(v*100/total)`, залишок `100 - Σfloor` розподіляється по одиниці сегментам з найбільшою дробовою частиною. При рівних залишках перевага більшому значенню, далі порядку сегментів (детерміновано).
- Сегмент з `value > 0`, що округлився до 0, показується як «<1%» (лише відображення, сума чисел лишається 100).
- Відсотки рахуються **після** bucketing («Інші» отримує власне округлення). У повній таблиці відсотки рахуються окремо по всіх рядках, тому сума «Інших» у таблиці може відрізнятися від сегмента на 1 п.п. Це нормально.
- `total === 0` → порожній масив, ділення на нуль неможливе.

### Порядок і bucketing сегментів
- Сортування: `cards desc`, потім `year desc` (null в кінці), потім назва (`localeCompare(…, 'uk')`), потім id. «Без альбому» й «Інші» стоять завжди в кінці (спершу «Інші», потім «Без альбому»), незалежно від розміру.
- Алгоритм `bucketSlices(items, { max: 8 })`: `special` = 1, якщо є «Без альбому» з `cards > 0`, інакше 0. `regular` = решта, відсортована. Якщо `regular.length + special ≤ max`, показуються всі елементи без «Інших». Інакше `keep = max - 1 - special` найбільших, а `regular.slice(keep)` (завжди ≥ 2 елементи, бо `regular.length ≥ max - special + 1`) зводиться в «Інші (K альбомів)» із сумою `cards` і `copies`. Для учасниць підпис «Інші (K учасниць)».

### База: чому view, а не RPC
- Два агрегатні view з `security_invoker = true`: `collection_album_stats` (власник × група × альбом) і `collection_member_stats` (власник × група × учасниця). Як і на етапі 4, це стандартні PostgREST-запити `.eq('owner_id')`, `.eq('group_id')`, без підтримки сигнатур функцій. Предикат на `owner_id` / `group_id` (колонки групування) Postgres проштовхує під `GROUP BY`, тож використовується індекс `cards_owner_created_idx` і агрегується лише колекція одного власника.
- **Не будуємо поверх `collection_cards`**: там немає назви альбому, тож однаково знадобиться join з `albums`. Крім того, view-залежність заблокувала б `drop view collection_cards` при майбутніх змінах колонок (довелося б робити `cascade` і перестворювати статистику). Агрегат з `cards ⋈ groups ⟕ albums` — три join і жодних підзапитів. `collection_cards` **перевикористовуємо для «останніх карток»** (той самий маппінг у `CardListItem`, що й у сітці колекції).
- Режим «Усі групи» не потребує окремого запиту: альбом належить рівно одній групі, тож рядки view і є сегментами. JS лише зводить «Без альбому» з усіх груп в один сегмент. Підсумки по групах (для перемикача) і загальні підсумки теж рахуються в JS з тих самих рядків: **один запит на профіль**.
- Supabase обмежує відповідь API (`max rows`, за замовчуванням 1000). Рядків «альбом власника» реально десятки, але запит робимо з `.limit(1000)`, а якщо прийшло рівно 1000, пишемо `console.warn`.

## Зміни в базі

Файл `supabase/migrations/20261206000000_stats.sql`. Ідемпотентний, **користувач виконує його вручну в SQL Editor**. Нових таблиць і RLS-політик немає: view з `security_invoker` використовують RLS `cards`/`groups`/`albums`/`members` викликача (`is_allowed()`). Ескіз:

```sql
-- Етап 5: агрегати статистики колекції. Виконується вручну в SQL Editor. Ідемпотентна.
-- security_invoker: RLS і гранти базових таблиць діють з правами викликача (PG15+).
-- GROUP BY за PK (g.id, a.id, m.id) дозволяє вибирати name/title/year (функціональна залежність).
-- Якщо змінюється набір/порядок колонок: спершу drop view if exists ... ;

create or replace view public.collection_album_stats
with (security_invoker = true) as
select
  c.owner_id,
  c.group_id,
  (g.name collate "uk-x-icu")::text  as group_name,
  c.album_id,                                   -- null = без альбому
  (a.title collate "uk-x-icu")::text as album_title,
  a.year                             as album_year,
  count(*)::int                      as cards,
  sum(c.quantity)::int               as copies
from public.cards c
join public.groups g      on g.id = c.group_id
left join public.albums a on a.id = c.album_id
group by c.owner_id, c.group_id, g.id, c.album_id, a.id;

comment on view public.collection_album_stats is 'Етап 5: картки/копії за альбомами на власника і групу (security_invoker, лише читання)';

create or replace view public.collection_member_stats
with (security_invoker = true) as
select
  c.owner_id,
  c.group_id,
  c.member_id,                                  -- null = групова картка
  (m.name collate "uk-x-icu")::text  as member_name,
  count(*)::int                      as cards,
  sum(c.quantity)::int               as copies
from public.cards c
left join public.members m on m.id = c.member_id
group by c.owner_id, c.group_id, c.member_id, m.id;

comment on view public.collection_member_stats is 'Етап 5: картки/копії за учасницями на власника і групу (security_invoker, лише читання)';

-- Права: нічого автоматично; лише SELECT для authenticated, нічого для anon/public.
revoke all on public.collection_album_stats  from public, anon, authenticated;
grant select on public.collection_album_stats  to authenticated;
revoke all on public.collection_member_stats from public, anon, authenticated;
grant select on public.collection_member_stats to authenticated;

notify pgrst, 'reload schema';
```
Примітки:
- `group by ... g.id` при `join` на `g.id = c.group_id`: `g.name` функціонально залежить від `g.id` (PK), тож Postgres це приймає. Якщо SQL Editor видасть `42803 must appear in the GROUP BY clause`, додати `g.name, a.title, a.year` / `m.name` у `group by`.
- `count(*)` / `sum` повертають `bigint` / `numeric`, тому вони приводяться до `int`: PostgREST віддає звичайні JSON-числа (максимум 99 × кількість карток, переповнення немає).
- View з `GROUP BY` не auto-updatable, write-грантів немає.
- Supabase linter не має показувати «Security Definer View».

## Файли

### Створити
| Файл | Призначення |
|---|---|
| `supabase/migrations/20261206000000_stats.sql` | міграція вище |
| `supabase/dev/seed_stats.sql` | **dev-only**, не міграція. Створює детермінований `[seed]` каталог і картки з відомими відсотками (див. «Тестові дані») |
| `supabase/dev/cleanup_stats_seed.sql` | видаляє seed-картки й seed-каталог |
| `src/lib/stats/slices.ts` | чистий модуль без клієнтів БД. Типи: `AlbumStatRow = { group_id; group_name; album_id: string\|null; album_title: string\|null; album_year: number\|null; cards: number; copies: number }`, `MemberStatRow = { group_id; member_id: string\|null; member_name: string\|null; cards; copies }`, `StatItem = { key: string; label: string; sublabel?: string; cards: number; copies: number; kind: 'item'\|'none'\|'other'; year?: number\|null }`, `Slice = StatItem & { percent: number; percentLabel: string; color: string }`. Функції: **`largestRemainderPercents(values: number[]): number[]`** (сума = 100 при total > 0, усі 0 при total = 0, без від'ємних); **`percentLabel(value, percent)`** → `'<1%'` / `'37%'`; **`sortStatItems(items)`** (порядок вище); **`bucketSlices(items, { max = 8, otherLabel })`** → `StatItem[]`; **`toSlices(items, palette)`** → `Slice[]` (відсотки + кольори; `none` → нейтральний, `other` → сірий, решта за рангом); **`albumItems(rows, groupId: string\|null)`**: фільтр за групою (якщо задано), рядки з `album_id = null` зводяться в один `kind:'none'` «Без альбому» (key `none`); у режимі «Усі групи» `sublabel = group_name`; label = `album_title` + (` · ${year}`, якщо є); **`memberItems(rows)`**: `member_id = null` → `kind:'none'` «Уся група»; **`groupTotals(rows)`** → `{ id; name; cards; copies }[]`, відсортовано за `cards desc`, далі назвою; **`totals(rows)`** → `{ cards; copies }`; **`plural(n, [one, few, many])`** для «картка/картки/карток», «копія/копії/копій», «альбом/альбоми/альбомів», «учасниця/учасниці/учасниць» (називний відмінок: «1 картка», «21 картка», «73 копії») |
| `src/lib/stats/slices.test.ts` | тести (нижче) |
| `src/lib/stats/palette.ts` | `CHART_COLORS` (8), `COLOR_NONE`, `COLOR_OTHER` |
| `src/lib/stats/params.ts` | чистий: **`parseStatsParams(raw: RawSearchParams)`** → `{ groupId: string\|null }` (перше значення, `isUuid`, lowercase, інакше null, не кидає); **`sanitizeStatsGroup(groupId, knownGroupIds: Set<string>)`** → null, якщо групи немає в колекції власника (як на етапі 4: невідома група мовчки ігнорується); **`statsHref(basePath, groupId)`** → `basePath` або `${basePath}?group=<id>`. `RawSearchParams` імпортується з `@/lib/collection/params` |
| `src/lib/stats/params.test.ts` | тести |
| `src/lib/stats/queries.ts` | `import 'server-only'`. `listAlbumStats(ownerId, groupId?: string)` → `{ rows: AlbumStatRow[]; error: boolean }` (`from('collection_album_stats').select('group_id, group_name, album_id, album_title, album_year, cards, copies').eq('owner_id', ownerId)`, опційно `.eq('group_id')`, `.limit(1000)`, `.returns<…>()`). `listMemberStats(ownerId, groupId)` аналогічно для `collection_member_stats`. Помилка → `console.error` + `error: true` (не плутати з «порожньо») |
| `src/lib/profile/queries.ts` | `import 'server-only'`. `getProfileByUsername = cache(async (username) => Profile \| null)` — `from('profiles').select('id, username, display_name, avatar_url, created_at').eq('username', username).maybeSingle<Profile>()`. Помилка → `console.error` + **кидаємо** `Error`, а не `null`, щоб збій БД не перетворився на 404 (обробить `error.tsx` за замовчуванням) |
| `src/components/stats/donut-chart.tsx` | `'use client'`. Пропи: `{ slices: Slice[]; ariaLabel: string; centerValue: string; centerCaption: string }`. `PieChart 240×240`, `Pie` (`dataKey="cards"`, `nameKey="label"`, `innerRadius={70}`, `outerRadius={110}`, налаштування вище), `Tooltip` з українським форматуванням, HTML-оверлей у центрі. Якщо `slices` порожній, не рендериться (стан вирішує батько) |
| `src/components/stats/stats-breakdown.tsx` | server. Пропи: `{ title: string; slices: Slice[]; items: StatItem[] (повний список для таблиці); total: { cards; copies }; showGroupColumn: boolean; unitLabel: 'альбомами'\|'учасницями' }`. Макет: `flex flex-col sm:flex-row gap-6` — `DonutChart` + `<ol>` легенди (квадрат кольору, label, sublabel дрібно, `N`, `P%`). Нижче `<details>` з повною таблицею (`largestRemainderPercents` по всіх `items`) |
| `src/components/stats/group-switcher.tsx` | server. `<nav aria-label="Група для діаграми">` з `<Link>`-чипами: «Усі групи · 71», далі кожна група з `groupTotals` «Alpha · 16». Активний має `aria-current="page"` і темний фон (як список груп у `catalog-content.tsx`). `href` через `statsHref`, `scroll={false}`. Список переноситься (`flex flex-wrap`). Якщо групи 0–1, перемикач не показується |
| `src/components/stats/profile-view.tsx` | **async server, owner-agnostic**. Пропи: `{ owner: Profile; isOwner: boolean; basePath: string; rawParams: RawSearchParams }`. `Promise.all([listAlbumStats(owner.id), listRecentCards(owner.id, 12)])` → `parseStatsParams` → `sanitizeStatsGroup` (за `groupTotals`). Шапка: `Avatar size={96}`, `h1 display_name`, `@username`, «N карток · M копій» (копії лише якщо M ≠ N). Для `isOwner` посилання «Налаштування» (`/settings`). Секція «Колекція за альбомами»: `GroupSwitcher`, `StatsBreakdown` (title «Усі групи» або назва групи). Якщо вибрана група, поруч посилання «Сторінка групи →» (`/groups/<id>`). Секція «Останні додані»: `CollectionGrid items={recent}`; для `isOwner` посилання «Уся колекція →» (`/cards`). **Стани:** помилка будь-якого запиту → `role="alert"` «Не вдалося завантажити статистику. Спробуйте оновити сторінку.» (шапка профілю лишається); `totals.cards === 0` → «Карток ще немає» + для власника «Додати першу картку» (`/cards/new`), для чужого — «У {display_name} ще немає карток»; діаграма, перемикач і «Останні» не показуються |
| `src/components/stats/group-stats-view.tsx` | **async server, owner-agnostic**. Пропи: `{ ownerId: string; isOwner: boolean; ownerName?: string; group: { id; name } }`. `Promise.all([listAlbumStats(ownerId, group.id), listMemberStats(ownerId, group.id)])`. Заголовок «{group.name}», рядок «У вас N карток цієї групи (M копій)» (для чужого: «У колекції {ownerName} — N карток»). Дві `StatsBreakdown` у `grid md:grid-cols-2`: «За альбомами», «За учасницями». Для `isOwner` посилання «Переглянути в колекції →» `/cards?group=<id>` (через `buildCollectionHref` з дефолтними фільтрами + `groupId`). Стани: помилка → alert; 0 карток → «У вас ще немає карток цієї групи» + «Додати картку» (`/cards/new`), для чужого — «У {ownerName} немає карток цієї групи» |
| `src/components/stats/stats-skeleton.tsx` | fallback: коло 240×240 `animate-pulse` + 6 рядків легенди + 6 плиток. Варіанти `ProfileSkeleton` (з кружком аватара) і `GroupStatsSkeleton` |
| `src/app/(app)/u/[username]/page.tsx` | `ProfilePage(props: PageProps<'/u/[username]'>)` → `<Suspense fallback={<ProfileSkeleton/>}><ProfileContent params={props.params} searchParams={props.searchParams}/></Suspense>` |
| `src/app/(app)/u/[username]/profile-content.tsx` | async server: `await params` → `normalizeUsername` → `isValidUsername`, інакше `notFound()`. Далі `requireUser()`, `getProfileByUsername`, `null` → `notFound()`. `await searchParams` → `<ProfileView owner isOwner={owner.id === user.id} basePath={`/u/${owner.username}`} rawParams/>` |
| `src/app/(app)/u/[username]/not-found.tsx` | «Користувача не знайдено» + посилання «На головну» (`/`) |
| `src/app/(app)/groups/[id]/page.tsx` | `<Suspense fallback={<GroupStatsSkeleton/>}><GroupContent params={props.params}/></Suspense>` |
| `src/app/(app)/groups/[id]/group-content.tsx` | `await params` → `isUuid`, інакше `notFound()`. `requireUser()`, `getGroupWithChildren(id)` (наявний, з `@/lib/catalog/queries`), `null` → `notFound()` → `<GroupStatsView ownerId={user.id} isOwner group={…}/>`. Тут же посилання «Каталог групи» → `/catalog?group=<id>` |
| `src/app/(app)/groups/[id]/not-found.tsx` | «Групу не знайдено» + «До каталогу» (`/catalog`) |
| `src/app/(app)/home-profile.tsx` | async server: `requireUser()` + `await searchParams` → `<ProfileView owner={user.profile} isOwner basePath="/" rawParams/>` (рішення 4) |

### Змінити
| Файл | Зміна |
|---|---|
| `package.json` / `package-lock.json` | `recharts` (+ `react-is`, якщо цього вимагають peer) — лише через `npm i` |
| `src/lib/collection/queries.ts` | Винести маппінг `CollectionRow → CardListItem` у локальну `toCardListItem` і використати в `listCollection`. Додати `listRecentCards(ownerId, limit = 12)` → `{ items: CardListItem[]; error: boolean }`: `from('collection_cards').select(COLUMNS).eq('owner_id', ownerId).order('created_at', { ascending: false }).order('id', { ascending: false }).limit(limit)` |
| `src/lib/profile/validation.ts` | експортувати `isValidUsername(s) => USERNAME_RE.test(s)` (той самий regex, що й у БД) |
| `src/lib/profile/validation.test.ts` | тест `isValidUsername` |
| `src/app/(app)/page.tsx` | Замість привітання: `HomePage(props: PageProps<'/'>)` → `<Suspense fallback={<ProfileSkeleton/>}><HomeProfile searchParams={props.searchParams}/></Suspense>` |
| `src/app/(app)/header-user.tsx` | Аватар та ім'я стають `<Link href={`/u/${profile.username}`}>`, плюс текстове посилання «Профіль» перед «Налаштування». Статичний `nav` у `layout.tsx` username не знає, тому посилання саме тут (воно вже під Suspense) |
| `src/app/(app)/catalog/catalog-content.tsx` | Під заголовком вибраної групи посилання «Статистика групи →» (`/groups/<id>`) |
| `src/app/(app)/cards/[id]/card-detail-content.tsx` | Назва групи в `<dd>` стає `<Link href={`/groups/${card.group.id}`}>` (дрібна зручність; на чужій картці група показує вашу статистику, і це очікувано) |
| `src/app/(app)/cards/actions.ts` | У `createCard`, `updateCard`, `deleteCard` додати `revalidatePath("/", "layout")` (як у `settings/actions.ts`), щоб профіль, `/` і `/groups/[id]` не показали застарілих чисел з клієнтського router cache. Наявні виклики лишаються |
| `docs/features/05-stats.md` | відмічати кроки `[x]` |

Не чіпати: міграції етапів 1–4, `collection-view.tsx`, `collection-filters.tsx`, `query-helpers.ts` (`pluralCards` — знахідний відмінок для «Знайдено …»), `dal.ts`, supabase-клієнти, `proxy.ts`.

## Кроки реалізації
1. [x] Отримати від користувача відповіді на «Рішення» 1–7.
2. [x] `npm i recharts`. Перевірити `peerDependencies` і версію, при потребі `react-is`. Звірити API в `node_modules/recharts/types/` (Pie, PieChart, Tooltip, Cell) і README щодо SSR/`'use client'`. Розбіжності з цим планом записати сюди.
   - Результат: `recharts@3.11.3`, peer `react ^19` OK, `react-is` у peer `^16.8 || … || ^19`. npm без попереджень, але для recharts підтягнувся транзитивний `react-is@16.13.1` (від `prop-types`), який не розпізнає елементи React 19, тому додатково `npm i react-is@19.3.0` (без `--legacy-peer-deps`). Тепер recharts використовує 19.3.0.
   - `Cell` у 3.x deprecated (буде видалений у 4.0) → колір сегмента береться з поля `fill` у даних. `activeShape` теж deprecated, не використовується.
3. [x] Написати `supabase/migrations/20261206000000_stats.sql`. **Зупинитися**: користувач виконує міграцію і SQL-перевірки нижче.
4. [x] `src/lib/stats/palette.ts`, `slices.ts`, `params.ts` + тести → `npm run test`.
5. [x] `isValidUsername`, `src/lib/profile/queries.ts`, `src/lib/stats/queries.ts`, `listRecentCards` з `toCardListItem`. Перевірити, що `npm run test` для етапу 4 зелений.
6. [x] `donut-chart.tsx` (client), потім `stats-breakdown`, `group-switcher`, `stats-skeleton`, `profile-view`, `group-stats-view`.
7. [x] Маршрути `/u/[username]`, `/groups/[id]` з `not-found.tsx`; `/` через `home-profile.tsx`; header, catalog, card-detail, `revalidatePath` в actions.
8. [x] `npm run lint`, `npm run test`, `npm run build`. Помилок «uncached data / params outside Suspense» бути не повинно. Подивитися на hydration-попередження від Recharts і за потреби перейти на `dynamic(..., { ssr: false })` (див. вище).
   - Результат: SSR у Node рендерить лише порожню обгортку `recharts-wrapper` 240×240 (SVG з'являється після гідратації, `window is not defined` немає). Місце під діаграму зарезервовано, тож стрибка макета немає; `dynamic(ssr:false)` не знадобився. Без JS діаграма не показується, працюють легенда й таблиця.
9. [ ] Seed (`supabase/dev/seed_stats.sql`) → браузерні сценарії → cleanup.

Стиль нейтральний (zinc), як на етапах 2–4. Дизайн буде на етапі 7. Усі тексти українською.

## Як перевірити

### Unit-тести (Vitest)
`slices.test.ts`:
- `largestRemainderPercents`: `[6,3,3,4]` → `[37,19,19,25]` (сума 100; дві частки по .75 отримують +1). `[7,5,2,2]` → `[44,31,13,12]` (Ari .75 → +1, з рівних .5 перевага першому). `[1,1,1]` → `[34,33,33]`. `[1, 999]` → `[0, 100]`. `[0,0]` → `[0,0]`. `[]` → `[]`. `[5]` → `[100]`. Властивість: для 200 псевдовипадкових масивів (фіксований seed) сума завжди 100 при total > 0, кожен результат дорівнює `floor` або `floor + 1` від точного значення.
- `percentLabel(1, 0)` → `'<1%'`; `(0, 0)` → `'0%'`; `(5, 37)` → `'37%'`.
- `sortStatItems`: рівні `cards` → новіший рік першим, null-рік після, далі назва (`'uk'`), далі id; `none` і `other` завжди в кінці (`other` перед `none`).
- `bucketSlices`: 8 елементів без `none` → 8 без «Інших»; 7 + `none` → 8 без «Інших»; 9 без `none` → 7 + «Інші (2 альбоми)» з сумою cards і copies; 13 + `none` → 6 + «Інші (7 альбомів)» + «Без альбому» (рівно 8); `none` ніколи не входить в «Інші»; суми `cards`/`copies` до й після bucketing однакові; підпис з правильним відмінком («2 альбоми», «5 альбомів», «21 альбом»).
- `toSlices`: кольори за рангом з палітри, `none` → `COLOR_NONE`, `other` → `COLOR_OTHER`, однакових кольорів у звичайних сегментів немає.
- `albumItems`: рядки з двох груп з `album_id = null` у режимі «Усі групи» дають **один** «Без альбому» з сумою; з `groupId` — лише рядки цієї групи; `sublabel` = група лише в режимі «Усі»; рік у label лише якщо не null.
- `memberItems`: `member_id = null` → «Уся група» (`kind:'none'`).
- `groupTotals` / `totals`: суми cards і copies; порядок.
- `plural`: 1 → «картка», 2/3/4 → «картки», 5, 11, 12, 14 → «карток», 21 → «картка», 22 → «картки», 111 → «карток»; копії: 1 → «копія», 3 → «копії», 73 → «копії», 75 → «копій».

`params.test.ts`:
- `parseStatsParams({})` → `{ groupId: null }`; валідний uuid у верхньому регістрі → lowercase; `'abc'`, `"' or 1=1"`, `''` → null; масив `['<uuid>', 'x']` → перший; невідомі ключі й `__proto__` ігноруються, не кидає.
- `sanitizeStatsGroup`: групи немає в множині → null; є → без змін; null → null.
- `statsHref('/u/ann', null)` → `'/u/ann'`; з id → `'/u/ann?group=<id>'`; `statsHref('/', id)` → `'/?group=<id>'`.
- `isValidUsername` (у `src/lib/profile/validation.test.ts`): `'ann_1'` → true; `'An'`, `'ann-1'`, `'a'.repeat(21)`, `'../x'`, `''` → false.

### SQL-перевірки (SQL Editor, після міграції)
```sql
-- гранти: лише SELECT для authenticated, нічого для anon/PUBLIC
select table_name, grantee, privilege_type from information_schema.role_table_grants
where table_schema = 'public'
  and table_name in ('collection_album_stats','collection_member_stats')
  and grantee in ('anon','authenticated','PUBLIC') order by 1,2,3;
-- security_invoker увімкнено
select relname, reloptions from pg_class
where relname in ('collection_album_stats','collection_member_stats');  -- {security_invoker=true}

-- узгодженість агрегатів з базовою таблицею (як postgres)
select (select sum(cards)  from public.collection_album_stats  where owner_id = '<uid_A>') as cards_view,
       (select count(*)    from public.cards where owner_id = '<uid_A>')                 as cards_base,
       (select sum(copies) from public.collection_album_stats  where owner_id = '<uid_A>') as copies_view,
       (select sum(quantity) from public.cards where owner_id = '<uid_A>')               as copies_base,
       (select sum(cards)  from public.collection_member_stats where owner_id = '<uid_A>') as cards_by_member;
-- усі три «cards» рівні, обидва «copies» рівні

begin;
set local role authenticated;
set local request.jwt.claims = '{"sub":"<uid_B>","email":"<email_B>","role":"authenticated"}';
select * from public.collection_album_stats where owner_id = '<uid_A>' order by cards desc;  -- друг бачить статистику A
select * from public.collection_member_stats where owner_id = '<uid_A>' limit 5;
set local request.jwt.claims = '{"sub":"<uid_A>","email":"stranger@gmail.com","role":"authenticated"}';
select count(*) from public.collection_album_stats;   -- 0 (не в allowlist)
select count(*) from public.collection_member_stats;  -- 0
rollback;

begin; set local role anon;
select count(*) from public.collection_album_stats;   -- 42501 permission denied
rollback;

-- (необов'язково) план: фільтр owner_id проштовхнуто під GROUP BY
explain select * from public.collection_album_stats where owner_id = '<uid_A>';
```

### Тестові дані: seed і cleanup
Seed етапу 4 бере випадкові групи з каталогу, тож відсотки непередбачувані, а порожній каталог дає помилку. Для етапу 5 потрібен **детермінований** набір. `supabase/dev/seed_stats.sql` (SQL Editor працює як `postgres`, RLS обходиться; `REPLACE_ME` = свій username):
1. **Каталог** (`created_by = null`, назви з префіксом `[seed] `, ідемпотентно через `where not exists` / `on conflict do nothing`):
   - `[seed] Alpha`: учасниці Ari, Bo, Ceya; альбоми `[seed] Alpha One` (2021), `[seed] Alpha Two` (2022), `[seed] Alpha Three` (2023).
   - `[seed] Beta`: учасниці Dana, Eun; альбоми `[seed] Beta 01` (2015) … `[seed] Beta 10` (2024), тобто `Beta NN` має рік `2014 + NN`.
   - `[seed] Gamma`: 1 учасниця, 1 альбом, **жодної картки** (для порожнього стану сторінки групи).
2. **Картки** (caption `'[seed] …'`, тож працює й наявний `cleanup_collection_seed.sql`; фіктивний `image_path = owner || '/' || gen_random_uuid() || '.webp'`; `created_at = now() - make_interval(mins => i)`, щоб «останні» були передбачувані):
   - Alpha: One — 6, Two — 3, Three — 3 (одна з них `quantity = 3`), без альбому — 4. Разом **16 карток, 18 копій**. Учасниці: Ari 7, Bo 5, Ceya 2, без учасниці 2.
   - Beta: Beta 01…10 — 10, 9, 8, 7, 6, 5, 4, 3, 2, 1. Разом **55 карток, 55 копій**, без альбому — 0.
   - Усього **71 картка, 73 копії**.
3. Наприкінці скрипта `raise notice` з підсумками (`count(*)`, `sum(quantity)` по seed-картках власника).

Очікувані значення:
- Alpha (за альбомами): One 37%, Two 19%, Three 19%, Без альбому 25% (сума 100, перевіряє largest remainder).
- Alpha (за учасницями): Ari 44%, Bo 31%, Ceya 13%, Уся група 12% (точні 43.75/31.25/12.5/12.5; floor-сума 98; +1 до .75 і +1 до першого з рівних .5).
- Beta: 7 найбільших (10, 9, 8, 7, 6, 5, 4) + «Інші (3 альбоми)» = 6 карток.
- Усі групи: Beta 01 (10), Beta 02 (9), Beta 03 (8), Beta 04 (7), Alpha One (6, 2021), Beta 05 (6, 2019) + «Інші (7 альбомів)» = 21 + «Без альбому» = 4. Сума 71. При рівних 6 Alpha One перша, бо рік новіший.

`supabase/dev/cleanup_stats_seed.sql` (у порядку FK-restrict):
```sql
-- DEV ONLY. REPLACE_ME = username. Спершу seed-картки, потім seed-каталог.
delete from public.cards
 where owner_id = (select id from public.profiles where username = 'REPLACE_ME')
   and caption like '[seed] %';
delete from public.albums  where group_id in (select id from public.groups where name like '[seed] %');
delete from public.members where group_id in (select id from public.groups where name like '[seed] %');
delete from public.groups  where name like '[seed] %';
```
Якщо на seed-групи посилаються несидові картки (додані вручну через UI) або seed-картки іншого користувача, `on delete restrict` зупинить видалення з помилкою FK. Так і має бути: спершу прибрати ці картки. Для перевірки «друг бачить» seed можна запустити вдруге з username другого акаунта (каталог не дублюється). Cleanup тоді треба виконати для обох username.

### Браузер (`npm run dev`, http://localhost:3000)
Підготовка: міграція виконана, seed запущено для свого акаунта (за бажанням і для другого), плюс 2 справжні картки (quantity 1) через UI.
1. Header: аватар та ім'я і посилання «Профіль» ведуть на `/u/<мій username>`. Логотип веде на `/`, де показано той самий профіль.
2. `/u/<я>`: аватар 96px, ім'я, `@username`, «73 картки · 75 копій» (seed + 2 справжні; числа звірити з SQL). Перемикач «Усі групи · 73» активний.
3. Donut «Усі групи»: ≤8 сегментів, легенда в тому ж порядку, що й сегменти за годинниковою стрілкою від 12 години. «Інші (K альбомів)» сірий, «Без альбому» темно-сірий і останній. Сума відсотків у легенді = 100 (порахувати вручну). Hover на сегмент показує tooltip «Назва — N карток (P%)». Число в центрі = загальна кількість.
4. `<details>` «Усі альбоми (N)» розгортається у повну таблицю, де видно альбоми з «Інших» (Beta 06…10, Alpha Two/Three) з копіями.
5. Клік «[seed] Alpha · 16» → URL `?group=<id>`, без прокрутки нагору. Діаграма: One 37%, Two 19%, Three 19%, Без альбому 25%. Шапка з загальними числами не змінилась. З'явилось посилання «Сторінка групи →». Back повертає «Усі групи».
6. «[seed] Beta» → 7 сегментів + «Інші (3 альбоми)» = 6.
7. `?group=abc`, `?group=<випадковий uuid>`, `?group=<id [seed] Gamma>` (група без моїх карток) → показано «Усі групи», без помилок.
8. «Останні додані»: 12 плиток, найновіші першими (справжні картки, далі seed), клік відкриває `/cards/<id>`. «Уся колекція →» веде на `/cards`.
9. `/groups/<Alpha>`: «У вас 16 карток цієї групи (18 копій)». «За альбомами» — 37/19/19/25. «За учасницями» — Ari 44%, Bo 31%, Ceya 13%, Уся група 12%. «Переглянути в колекції →» відкриває `/cards?group=<Alpha>` з колекцією на 16 карток.
10. `/groups/<Gamma>` → «У вас ще немає карток цієї групи» + «Додати картку». Діаграм немає.
11. `/groups/abc` і `/groups/<випадковий uuid>` → «Групу не знайдено». `/u/nobody_here` і `/u/A!` → «Користувача не знайдено».
12. Каталог: у вибраній групі посилання «Статистика групи →». На сторінці картки назва групи веде на `/groups/<id>`.
13. Чужий профіль (другий акаунт або `/u/<username друга>`): усе в режимі читання, немає «Налаштування», «Додати першу картку» й «Уся колекція». Порожній стан: «У {ім'я} ще немає карток».
14. Порожній стан свого профілю (після cleanup, без справжніх карток, або новий акаунт): «Карток ще немає» + «Додати першу картку». Діаграми, перемикача й «Останніх» немає. Стан помилки (тимчасово змінити назву view у `queries.ts` локально) → alert «Не вдалося завантажити статистику», а **не** «Карток ще немає».
15. Додати картку через UI → повернутися на `/` або профіль → числа й «Останні» оновились без ручного перезавантаження (`revalidatePath`). Видалити її → так само.
16. Ширина ~375px: діаграма 240px поміщається, легенда під нею, чипи перемикача переносяться, сітка в 2 колонки, горизонтального скролу немає.
17. Без JS: легенда, таблиця, числа й перемикач (звичайні посилання) працюють; на місці діаграми або статичний SVG, або плейсхолдер.
18. Консоль браузера без hydration-помилок. `npm run build` проходить, у терміналі немає попереджень про params/searchParams поза Suspense.
19. Після перевірки запустити `cleanup_stats_seed.sql` і переконатися, що seed-групи зникли з `/catalog`.

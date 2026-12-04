# Етап 18 — переробка сторінки профілю

## Мета
Профіль (`/` і `/u/<username>`) отримує нову структуру: широкий банер з великим портретом-аватаром, ім'ям, улюбленими учасницею й альбомом і трьома помітними кнопками «Колекція / Гурти / Темплейти». Під банером іде смужка зі статистикою й мініатюрами гуртів, далі діаграма і компактна вітрина на 4 картки в правій колонці. Вміст профілю не змінюється, змінюються структура й вигляд, і стає менше порожнього місця.

Запит користувача: «Контент подобається, не подобається структура і вигляд. Дуже багато пустого місця, аватар маленький». Референс — шапка сторінки ідола на kpopping-подібному сайті.

---

## 1. Поточний стан (що є)

- **Сторінки:** `src/app/(app)/page.tsx` → `home-profile.tsx` (`requireUser()` → `ProfileView isOwner basePath="/"`); `src/app/(app)/u/[username]/page.tsx` → `profile-content.tsx` (`getProfileByUsername` → `ProfileView isOwner={owner.id === user.id}`). Обидві під `Suspense` з `ProfileSkeleton`. `requireUser()` уже викликає `await connection()` до Supabase.
- **`src/components/stats/profile-view.tsx`** (async server):
  1. Шапка — `Panel as="div"`: `Avatar` 88px (коло), `h1` `pageTitleClasses`, `@username`; праворуч `StatTile` (картки, копії лише коли відрізняються, групи).
  2. `Panel` «Колекція за групами» з `ArrowLink` «Сторінка групи / Усі гурти / Темплейти» (це ті «непомітні» посилання), `GroupSwitcher`, `StatsBreakdown`.
  3. `ShowcaseSection` (сцена, до 12 карток, розкладка `showcaseLayout`: solo / row 2–4 / grid 5–12).
  4. `Panel` «Останні додані» (`CollectionGrid`, 12 карток, `action` «Уся колекція»).
  Усе стоїть одна під одною на всю ширину (`space-y-8`), тому при 1–3 картках у вітрині й вузькій діаграмі багато порожнього місця.
- **Аватар:** `src/components/avatar.tsx` (коло, `next/image`, fallback — ініціали на `surface-2`). `profiles.avatar_url` при реєстрації вже заповнює тригер `handle_new_user` Google-аватаром (`lh3.googleusercontent.com/...=s96-c`, тобто **96px**). Власні аватари стискаються до **256px** (`AVATAR_COMPRESSION_OPTIONS`). Для портрета 200×280 (на ретині ×2) обидва джерела замалі.
- **Профіль у БД** (`20261202000000_auth_profiles.sql`): `id, username, display_name, avatar_url, created_at`. RLS: `profiles_select_allowed`, `profiles_update_own`. Права: `revoke all` → `grant select` + `grant update (username, display_name, avatar_url)`. Тригер `profiles_check_avatar_url` (before update) перевіряє лише зміну `avatar_url`.
- **Тип `Profile`** (`src/lib/types/profile.ts`) читають явним списком колонок у `requireUser`, `getCurrentUserSafe` (`lib/auth/dal.ts`), `getProfileByUsername` (`lib/profile/queries.ts`) і в join-ах `author:profiles!…`.
- **`/settings`** (`src/app/(app)/settings/`): `Panel` «Профіль» = `AvatarUploader` + `ProfileForm` (`useActionState(updateProfile)`), `Panel` «Тема». Дії — `actions.ts` (`updateProfile`, `updateAvatarUrl`, обидві `revalidatePath("/", "layout")`).
- **Вітрина:** `collection_items.featured_at`; тригер `collection_items_featured_guard` (`>= 12` → `kyo:featured_limit`); `SHOWCASE_LIMIT = 12` (`lib/collection/showcase.ts`) використовують `listShowcaseCards` (`.limit`), `showcase-layout.ts`, `showcase-stage.tsx` (`N / 12`), `showcase-empty.tsx` («0 / 12», «до 12 карток»). Повідомлення `FEATURED_LIMIT_MESSAGE` («У вітрині вже 12 карток…») — `lib/cards/errors.ts`. Тест `showcase.test.ts` звіряє ліміт з текстом міграції `…12_showcase.sql`.
- **Готове до перевикористання:** `CatalogImage` (обкладинки/фото учасниць), `StatThumb`, `groupImageMap` / `albumCoverMap` (`lib/stats/thumbs.ts`), `groupTotals`/`totals`/`plural`, `collectionHrefFor`, `groupsBaseHref`, `groupHref(base, id, {memberId, albumId})` (`lib/friends/links.ts`), `templatesBaseHref` (`lib/templates/links.ts`), `buttonClasses`, `IconTile`, `SelectMenu` (одиночний, пошук, секції, мініатюри `thumb`), `listGroups`/`listAllMembers`/`listAllAlbums` (кешовані), `isUuid` (`lib/catalog/validation.ts`), токени й утиліти сцени `stage-*`/`holo`.
- **Обмеження з попередніх рішень:** порядок «шапка → діаграми → вітрина → останні» (HANDOFF 5.8); порожню вітрину друга не показуємо; у профілі немає посилання «Налаштування» (фідбек №2 п. 5, тест `profile-view.source.test.ts`); «без капсу в підписах» (`docs/design.md` §1); «вітрина — єдине гучне місце профілю» (`design.md`, етап I). Останні два правила цей етап змінює свідомо (див. §3 і питання).

---

## 2. Нова структура сторінки

### Десктоп (вікно ≥ 1280px, `xl`; контент ≈ 1136–1344px)
```
┌──────────────────────────────── БАНЕР (rounded-panel, на всю ширину, ~296px) ────────────────────────────────┐
│ ┌──────────┐  [@username] [З нами з 2026]                                                                     │
│ │          │                                                                                                  │
│ │ ПОРТРЕТ  │  ІМ'Я (Unbounded 60px, до 2 рядків)                                                              │
│ │ 200×280  │                                                                                                  │
│ │ (аватар) │  (фото) Улюблена: Wonyoung · IVE    (обкл.) Улюблений альбом: Love Dive                          │
│ │          │                                                                                                  │
│ │          │  [■ Колекція] [Гурти] [Темплейти] [+]                                              [✎ Редагувати] │
│ └──────────┘                                                                                                  │
└───────────────────────────────────────────────────────────────────────────────────────────────────────────────┘
┌──────────── СМУЖКА (rounded-panel, bg-surface) ───────────────────────────────────────────────────────────────┐
│ Гурти: (IVE)(ITZY)(aespa)(…)(+3)                       [▣ 128 карток]  [▣ 140 копій]  [▣ 7 гуртів]  [▣ 19 альб.] │
└───────────────────────────────────────────────────────────────────────────────────────────────────────────────┘
┌──────── Колекція за групами (Panel) ───────────────────────────┐ ┌──── ВІТРИНА (сцена, 22rem) ────┐
│ [Усі групи][IVE][ITZY]…   «Сторінка групи →» (лише коли обрано) │ │ ★ Вітрина  3 / 4               │
│ (донат)   легенда / таблиця                                     │ │  ┌────┐ ┌────┐                 │
│                                                                 │ │  │    │ │    │  2×2            │
│                                                                 │ │  └────┘ └────┘                 │
│                                                                 │ │  ┌────┐ ┌────┐                 │
└─────────────────────────────────────────────────────────────────┘ └────────────────────────────────┘
┌──────── Останні додані (Panel, на всю ширину, 12 карток = 2 ряди по 6) ─── «Уся колекція →» ──────────────────┐
└───────────────────────────────────────────────────────────────────────────────────────────────────────────────┘
```
- Сітка тіла: `xl:grid xl:grid-cols-[minmax(0,1fr)_22rem] xl:items-start gap-6`. Діаграма ліворуч, вітрина праворуч. У DOM діаграма йде **першою** (порядок фокусу = порядок читання і збігається з попереднім рішенням «діаграми → вітрина»). Вітрина `xl:sticky xl:top-6` не потрібна: висоти близькі.
- Друг без вітрини: правої колонки немає, діаграма займає всю ширину (клас сітки ставиться лише за наявності вітрини).
- Власник з порожньою вітриною: у правій колонці компактна «порожня сцена» (силуети 2×2 + кнопка «Обрати картки»).

### Планшет (768–1279px)
Банер той самий, але портрет 160×224, ім'я 44px. Кнопки переносяться в рядок під інфо. Смужка: мініатюри зліва, статистика справа (`flex-wrap`). Тіло — один стовпець: діаграма → вітрина на всю ширину (сцена широка, 4 картки в ряд, режим `row`) → останні.

### Телефон (< 768px), банер складається вертикально
```
┌──── БАНЕР ────────────────────┐
│                         [✎]   │  ← «Редагувати» лише іконка (aria-label), правий верхній кут
│          ┌────────┐           │
│          │ПОРТРЕТ │ 132×184   │
│          └────────┘           │
│   [@username] [З нами з 2026] │
│     ІМ'Я (32px, по центру)    │
│ (фото) Улюблена: Wonyoung·IVE │
│ (обкл.) Альбом: Love Dive     │
│ [Колекція][ Гурти ][Темплейти]│  ← grid-cols-3, на всю ширину; «+» (Додати) у мобільній навігації вже є
└───────────────────────────────┘
┌ СМУЖКА: статистика grid-cols-3 (2 при копіях = 4 плитки) ┐
│ мініатюри гуртів — горизонтальна прокрутка                │
└───────────────────────────────────────────────────────────┘
Колекція за групами → Вітрина (2×2, як у колонці) → Останні додані
```
- Порядок блоків на телефоні той самий, що в DOM. Банер `flex-col items-center text-center` до `md`, з `md` — `flex-row items-stretch text-left`.
- Прокрутка мініатюр: `overflow-x-auto -m-1.5 p-1.5` (правило 7e про кільце фокусу).

### Банер: деталі
- **Розмітка:** `<header aria-labelledby={h1Id} class="relative isolate overflow-hidden rounded-panel …">`. Шари `aria-hidden`: (1) фон — розмита обкладинка улюбленого альбому (`next/image fill unoptimized`, `object-cover scale-110 blur-2xl`; статичний `filter` без анімації) або градієнт, якщо альбому/обкладинки немає; (2) скрим `--hero-scrim` + градієнт зліва направо для читабельності. Потім вміст `relative`.
- **Портрет:** новий `ProfilePortrait` — `rounded-tile` прямокутник `aspect-[5/7]` (`w-33 md:w-40 xl:w-50`), кільце `ring-1 ring-hero-line`, `next/image fill` з `sizes="(min-width:1280px) 200px, (min-width:768px) 160px, 132px"` і `loading="eager"` (Next 16: `priority` застарів, документація радить `loading="eager"`/`fetchPriority="high"` замість `preload`, коли LCP може бути різним). Джерело — §5 «Аватар».
- **Чипи** над ім'ям (дрібні, `text-xs`, `rounded-full`, «скло» `bg-hero-fg/10 border-hero-line text-hero-fg`): `@username` і «З нами з <рік>» (з `created_at`). Без капсу.
- **Ім'я:** єдиний `h1` сторінки: `font-display font-bold text-[32px] md:text-[44px] xl:text-[60px] leading-[1.05] tracking-[-0.01em] text-hero-fg break-words line-clamp-2` + `title={display_name}` (ім'я до 50 символів).
- **Улюблені** (рядок під ім'ям, `flex flex-wrap gap-x-5 gap-y-2`): кожен пункт — посилання з мініатюрою 32px (`CatalogImage`, учасниця `rounded-full`, альбом `rounded-photo`) і двома рядками: дрібний підпис `text-hero-muted` («Улюблена учасниця» / «Улюблений альбом») і значення `text-hero-fg font-medium` («Wonyoung · IVE»; для соло — лише ім'я; альбом — «Love Dive · 2022»). Посилання: учасниця → `groupHref(groupsBase, groupId, { memberId })`, альбом → `groupHref(groupsBase, groupId, { albumId })`, де `groupsBase = groupsBaseHref(isOwner ? null : username)`. Пункт без значення не показується. Власнику, у якого нічого не вибрано, — одне посилання-підказка «Оберіть улюблену учасницю й альбом» → `/settings` (лише `isOwner`).
- **Кнопки дій** (`flex flex-wrap gap-2`, на телефоні `grid grid-cols-3 w-full`):
  - «Колекція» — primary (`buttonClasses()`, іконка `GalleryVerticalEnd`) → `collectionHrefFor(isOwner, username)`;
  - «Гурти» — `UsersRound` → `groupsBaseHref(isOwner ? null : username)`;
  - «Темплейти» — `LayoutTemplate` → `templatesBaseHref(isOwner ? null : username)`;
  - «Гурти» і «Темплейти» — новий варіант кнопки `variant: "glass"` (`bg-hero-fg/10 border border-hero-line text-hero-fg hover:bg-hero-fg/15`). Розмір `md`, висота 44px (ціль на тачі);
  - квадратна іконкова кнопка лише власнику, від `md`: «Додати картку» (`SquarePlus`, `aria-label`, 44×44, glass) → `/add`.
- **«Редагувати»** (лише `isOwner`, рішення — питання 4): `absolute right-4 bottom-4` від `md` (glass, `size: "sm"`, іконка `Pencil`, текст «Редагувати»); на телефоні — `absolute right-3 top-3`, лише іконка з `aria-label="Редагувати профіль"`. Веде на `/settings`.
- `ArrowLink` «Усі гурти» і «Темплейти» з панелі діаграми **прибрати** (тепер вони в банері). «Сторінка групи →» лишається, коли вибрано гурт.

### Смужка під банером
- `<section aria-label="Підсумок колекції" class="rounded-panel border border-line bg-surface p-3 md:px-5 md:py-4 flex flex-col-reverse gap-4 md:flex-row md:items-center md:justify-between">`.
- **Ліворуч — мініатюри гуртів:** топ-6 гуртів за кількістю карток (`groupTotals` уже відсортовані? developer перевіряє; інакше сортувати за `cards desc, name`). Кожна — посилання на `groupHref(groupsBase, id)`, `CatalogImage` 40px (`rounded-full`, зображення з `groupImageMap`), `title` і `aria-label` «<гурт>, N карток». Якщо гуртів більше 6 — чип «+N» → `groupsBase`. Підпис групи мініатюр: «Гурти» (`text-xs text-muted`, без капсу).
- **Праворуч — статистика:** `StatTile` новий варіант `variant="inline"` (без рамки-плитки: `IconTile sm neutral` + число `text-lg font-semibold tabular-nums` + підпис `text-xs text-muted`). Набір: картки, копії (лише якщо ≠ картки), гурти, альбоми (кількість різних `album_id` у `stats.rows`, без «Без альбому»). На телефоні `grid grid-cols-2 sm:grid-cols-4`.
- При `stats.error` або 0 карток смужка не показується (банер лишається).

### Вітрина (компактна, ліміт 4)
- Сцена та сама (`stage-bg`, нахили, ореол, голограма, `ShowcaseTilt`, reduced motion), лише менша: падинг `p-4 @xl:p-6`, шапка «Вітрина» + `N / 4` (власник).
- **Нова розкладка `showcaseLayout(count)`** (контейнер < `@xl` = вузька колонка або телефон; ≥ `@xl` = широка сцена на планшеті):

| Карток | Вузько (< @xl: права колонка 22rem, телефон) | Широко (≥ @xl: планшет, повна ширина) |
|---|---|---|
| 1 | `solo`: по центру, `max-w-[13rem]` | по центру, `max-w-[15rem]` |
| 2 | `grid grid-cols-2 gap-4` | ряд: головна 15rem + 12rem, `items-end justify-center` |
| 3 | головна зверху по центру (`col-span-2 justify-self-center w-[62%]`), під нею 2 | ряд з 3 |
| 4 | `grid grid-cols-2 gap-4` (2×2; головна відрізняється `holo-idle`, не розміром) | ряд з 4 |

  Режими: `"solo" | "pair" | "trio" | "quad"`; режим `grid` 5–12 і стрічка зі scroll-snap прибираються (`restListClass` більше не потрібен, `ShowcaseStage` рендерить один `<ul>`). Класи — повні літерали. `showcaseTilt` без змін (у вузькій колонці цикл ±1.5° на картці ~150px зсуває кути на ~4px, тож `gap-4` вистачає).
- `SHOWCASE_HERO_SIZES` / `SHOWCASE_ITEM_SIZES` оновити під менші картки (фото `unoptimized`, тож це лише для коректності).
- Тексти: `ShowcaseEmpty` — «Позначте зірочкою до 4 карток…», силуети компактніші (2×2 або 3 менші). Помилка ліміту: «У вітрині вже 4 картки. Спершу приберіть одну» (будувати з `SHOWCASE_LIMIT` + `plural`).

---

## 3. Зміни в базі

Одна міграція `supabase/migrations/20261216000000_profile_rework.sql`. Ідемпотентна, вручну в SQL Editor одним запуском.

### SQL-ескіз (фінальний SQL пише developer)
```sql
-- Етап 18 (переробка профілю): улюблені учасниця й альбом у profiles; ліміт вітрини 12 -> 4.
-- Сумісна зі старим кодом (старі select-и profiles перелічують колонки явно; старий UI вітрини
-- лише покаже «N / 12» і текст про 12 у короткому вікні до деплою). Порядок: ця міграція -> деплой.

-- ===== 1. profiles: улюблені (FK, on delete set null) =====
alter table public.profiles add column if not exists favorite_member_id uuid;
alter table public.profiles add column if not exists favorite_album_id  uuid;

alter table public.profiles drop constraint if exists profiles_favorite_member_fkey;
alter table public.profiles add constraint profiles_favorite_member_fkey
  foreign key (favorite_member_id) references public.members(id) on delete set null;
alter table public.profiles drop constraint if exists profiles_favorite_album_fkey;
alter table public.profiles add constraint profiles_favorite_album_fkey
  foreign key (favorite_album_id) references public.albums(id) on delete set null;

-- Індекси для on delete set null (скан profiles при видаленні учасниці/альбому; таблиця мала, але дешево)
create index if not exists profiles_favorite_member_idx on public.profiles (favorite_member_id)
  where favorite_member_id is not null;
create index if not exists profiles_favorite_album_idx on public.profiles (favorite_album_id)
  where favorite_album_id is not null;

comment on column public.profiles.favorite_member_id is 'Етап 18: улюблена учасниця (спільний каталог), null = не вибрано';
comment on column public.profiles.favorite_album_id  is 'Етап 18: улюблений альбом (спільний каталог), null = не вибрано';

-- ===== 2. Права: повний набір наново (самодостатньо; RLS profiles_update_own без змін) =====
revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
grant update (username, display_name, avatar_url, favorite_member_id, favorite_album_id)
  on public.profiles to authenticated;
-- insert/delete не видаємо (профіль створює тригер). REFERENCES не потрібен: FK перевіряє власник таблиці.

-- ===== 3. Вітрина: ліміт 4 =====
-- 3a. Функція тригера: та сама, що в 20261212000000_showcase.sql, змінюється лише число в перевірці:
create or replace function public.collection_items_featured_guard()
returns trigger language plpgsql set search_path = '' as $$
begin
  -- … без змін …
  if (select count(*) from public.collection_items ci
       where ci.user_id = new.user_id and ci.featured_at is not null and ci.card_id <> new.card_id) >= 4 then
    raise exception 'kyo:featured_limit' using errcode = '23514';
  end if;
  -- … без змін …
end $$;
revoke execute on function public.collection_items_featured_guard() from public, anon, authenticated;
comment on column public.collection_items.featured_at is
  'Момент додавання у вітрину (null = не у вітрині). Лише status = have, до 4 на користувача (тригер, етап 18)';

-- 3b. Дані: лишити 4 найновіші (той самий порядок, що й listShowcaseCards: featured_at desc, card_id desc)
with ranked as (
  select user_id, card_id,
         row_number() over (partition by user_id order by featured_at desc, card_id desc) as rn
  from public.collection_items
  where featured_at is not null
)
update public.collection_items ci
   set featured_at = null
  from ranked r
 where ci.user_id = r.user_id and ci.card_id = r.card_id and r.rn > 4;

notify pgrst, 'reload schema';

-- Відкат (не комітити): alter table public.profiles drop column favorite_member_id, drop column favorite_album_id;
-- grant update (username, display_name, avatar_url) як у 20261202; функцію тригера повернути з 20261212 (>= 12).
-- Зняті зірочки НЕ відновлюються: перед застосуванням зберегти знімок (supabase/dev/18_precheck.sql).
```
Примітки для developer:
- Функцію 3a скопіювати **повністю** з `20261212000000_showcase.sql`, змінити лише `>= 12` → `>= 4` і коментар. Тригер `collection_items_featured_bu` не перестворювати (він посилається на функцію за ім'ям).
- 3a стоїть **перед** 3b: новий ліміт діє ще до прибирання. SQL Editor виконує скрипт як один запит (неявна транзакція). Developer може для ясності обгорнути все в `begin; … commit;`.
- Прибирання (`featured_at` → null) запускає `collection_items_featured_guard` (гілка «знято», без помилок) і `collection_items_set_updated_at`: `updated_at` цих рядків оновиться. Це нешкідливо, ключ `MyItemPanel` перемонтується.
- RI-дія `on delete set null` виконується від власника таблиці й не залежить від RLS. Вона запускає before-update тригер `profiles_check_avatar_url`, але той реагує лише на зміну `avatar_url`.
- Вибір ембеду: з `profiles` до `members` тепер **дві** зв'язки (`members.created_by → profiles` і `profiles.favorite_member_id → members`), тож у PostgREST-запитах обов'язково підказка `members!profiles_favorite_member_fkey(...)` (та сама техніка, що `author:profiles!cards_owner_fkey` у коді). Аналогічно для `albums`.
- Узгодженості «альбом і учасниця з одного гурту» БД не вимагає (свідомо): улюблений альбом може бути іншого гурту.

### Dev-скрипти
- `supabase/dev/18_precheck.sql` (запити по одному, результат читати з DOM): (1) `select user_id, count(*) from collection_items where featured_at is not null group by 1` — знімок «до»; (2) список рядків, з яких зірочку знімуть (`rn > 4`: user, card_id, caption, featured_at), щоб показати користувачу перед застосуванням; (3) поточні права на `profiles` (`has_column_privilege`).
- `supabase/dev/18_report.sql` — один `do $$ … raise exception 'REPORT …' $$` (усе відкочується). Очікування:
  - `t1`: `max(count featured per user) <= 4`;
  - `t2`: `has_column_privilege('authenticated','public.profiles','favorite_member_id','UPDATE')` і те саме для `favorite_album_id` = true; `…'INSERT'` = false; `has_table_privilege('anon','public.profiles','SELECT')` = false; `has_table_privilege('authenticated','public.profiles','TRUNCATE')` = false;
  - `t3`: тимчасово створити учасницю/альбом у тестовому гурті, поставити як улюблені тестовому профілю, видалити → у профілі null;
  - `t4`: для користувача з 4 зірочками ставлення 5-ї дає `kyo:featured_limit`; з 3 — 4-та проходить;
  - `t5`: `pg_get_constraintdef` обох FK містить `ON DELETE SET NULL`.

### Порядок застосування
1. `18_precheck.sql` — знімок «до» і список зірочок, які знімуться (показати користувачу; справжні картки не чіпаються, лише прапорець `featured_at`).
2. Застосувати `…16_profile_rework.sql` **до пушу**. Вона сумісна зі старим кодом. Новий код без неї ламається: `getProfileFavorites` упаде на неіснуючій зв'язці, і без колонок не збережуться налаштування.
3. `18_report.sql` + знімок «після» (сума зірочок на користувача = min(до, 4)).
4. Коміт → push → перевірка проду.
5. Міграції «прибирання» не потрібно: колонки не видаляються, гранти вже фінальні.

Вікно між кроками 2 і 4: старий UI показує «N / 12», а при спробі поставити 5-ту зірочку — «У вітрині вже 12 карток». Вікно коротке, це свідомо.

---

## 4. Файли

### Створити
| Файл | Призначення |
|---|---|
| `supabase/migrations/20261216000000_profile_rework.sql` | §3 |
| `supabase/dev/18_precheck.sql`, `supabase/dev/18_report.sql` | §3 «Dev-скрипти» |
| `src/lib/profile/favorites.ts` | чисте: тип `ProfileFavorites = { memberId, albumId, member: {id,name,photo_path,group:{id,name,kind}} \| null, album: {id,title,year,cover_path,group:{id,name,kind}} \| null }`; `favoriteMemberLabel(m)` («Wonyoung · IVE», соло — лише ім'я); `favoriteAlbumLabel(a)` («Love Dive · 2022»); `buildFavoriteOptions(groups, members, albums)` → `{ memberOptions, memberSections, albumOptions, albumSections }` для `SelectMenu` (секція = гурт, сортування за гуртом/назвою; учасниці соло — в секції свого «гурту»; `thumb` фото/обкладинка; альбом `description` = рік); `parseFavoritesInput({ favoriteMemberId, favoriteAlbumId })` → uuid або null (порожньо → null, не-uuid → помилка поля) |
| `src/lib/profile/favorites.test.ts` | Vitest для функцій вище |
| `src/lib/profile/portrait.ts` (або додати в `avatar.ts`) | `avatarSrcForSize(url, px)`: для `lh3.googleusercontent.com` замінює суфікс `=s\d+(-c)?` на `=s{px}-c` (або дописує, якщо суфікса немає); інші URL без змін; некоректний → як є (рендер усе одно фільтрує `isRenderableAvatarUrl`) |
| `src/components/profile/profile-banner.tsx` | серверний: банер (§2 «Банер»): фон/скрим, `ProfilePortrait`, чипи, `h1`, `ProfileFavoritesLine`, кнопки, «Редагувати» |
| `src/components/profile/profile-portrait.tsx` | серверний: прямокутний портрет (`next/image fill`, `loading="eager"`, `sizes`), fallback (питання 2) |
| `src/components/profile/profile-favorites.tsx` | серверний: рядок «Улюблена учасниця / Улюблений альбом» з мініатюрами й посиланнями; підказка власнику без вибору |
| `src/components/profile/profile-summary-strip.tsx` | серверний: смужка (мініатюри гуртів + `StatTile variant="inline"`) |
| `src/components/profile/profile-banner.test.ts`, `profile-summary-strip.test.ts` | Vitest `renderToStaticMarkup` (див. §6) |
| `src/app/(app)/settings/favorites-form.tsx` | `'use client'`: два `SelectMenu` (одиночні, `searchable`, секції, мініатюри), кнопки «Прибрати» біля кожного (ghost sm, ставить `[]`), «Зберегти» (`useActionState(updateFavorites)`), `InlineAlert` success/danger |

### Змінити
| Файл | Зміна |
|---|---|
| `src/components/stats/profile-view.tsx` | нова композиція: `ProfileBanner` → `ProfileSummaryStrip` → сітка (`Panel` діаграми + `ShowcaseSection` праворуч на `xl`) → «Останні додані». Паралельно (`Promise.all`) додати `getProfileFavorites(owner.id)`. Каталожні `listGroups/listAllMembers/listAllAlbums` тепер потрібні завжди (мініатюри смужки), тож рахувати `groupImageMap` один раз. Прибрати `ArrowLink` «Усі гурти» і «Темплейти», `Avatar`, `pageTitleClasses`, верхній `StatTile`-блок. Порожній стан і стан помилки — банер (+ без смужки) + `EmptyState`/`InlineAlert` як зараз |
| `src/components/stats/profile-view.source.test.ts` | оновити за питанням 4: дозволити `href="/settings"` лише як «Редагувати» (наприклад, перевірка «не містить слова «Налаштування»» лишається, а `/settings` перевіряється в тесті банера: лише при `isOwner`) |
| `src/components/stats/stats-skeleton.tsx` | `ProfileSkeleton` під нову структуру: банер (`h-[296px]` на `md`, портрет-прямокутник), смужка, двоколонкове тіло на `xl`, сітка 12. Без «стрибка» при завантаженні |
| `src/lib/profile/queries.ts` | `getProfileFavorites(profileId)` (`cache`): `from("profiles").select("favorite_member_id, favorite_album_id, favorite_member:members!profiles_favorite_member_fkey(id, name, photo_path, group:groups(id, name, kind)), favorite_album:albums!profiles_favorite_album_fkey(id, title, year, cover_path, group:groups(id, name, kind))").eq("id", profileId).maybeSingle()`. **Не кидає**: при помилці `console.error` і порожні улюблені (профіль має рендеритися) |
| `src/lib/types/profile.ts` | `Profile` **не розширювати** (інакше треба міняти всі select-и й join-и). Тип улюблених — у `lib/profile/favorites.ts` |
| `src/app/(app)/settings/page.tsx` | нова `Panel` «Улюблене» (іконка `Heart` уже зайнята wishlist → `Sparkles` або `Star`? див. примітку) між «Профіль» і «Тема»: `FavoritesForm` з опціями з `buildFavoriteOptions(await listGroups(), listAllMembers(), listAllAlbums())` і поточними id з `getProfileFavorites(user.id)`. Під `Suspense` зі скелетоном |
| `src/app/(app)/settings/actions.ts` | `updateFavorites(prev, formData)`: `requireUser()` → `parseFavoritesInput` → `update({ favorite_member_id, favorite_album_id }).eq("id", user.id).select("id")`; `23503` → «Учасницю або альбом не знайдено (можливо, їх видалили). Оберіть ще раз»; інше → «Не вдалося зберегти…»; успіх → `revalidatePath("/", "layout")`, «Збережено» |
| `src/app/(app)/settings/settings-forms.test.ts` | додати перевірки `updateFavorites` (мок Supabase, як для `updateProfile`) |
| `src/lib/profile/avatar.ts` | `AVATAR_COMPRESSION_OPTIONS`: `maxWidthOrHeight: 256 → 640`, `maxSizeMB: 0.1 → 0.2` (bucket дозволяє 512 КБ); оновити `avatar.test.ts`, якщо перевіряє числа |
| `src/components/ui/stat-tile.tsx` | проп `variant?: "tile" \| "inline"` (типово `tile`, поведінка не змінюється) |
| `src/components/ui/button.tsx` | варіант `glass` (лише для банера, токени `hero-*`) |
| `src/lib/collection/showcase.ts` | `SHOWCASE_LIMIT = 4` |
| `src/lib/collection/showcase.test.ts` | очікування `4`, читати нову міграцію `20261216000000_profile_rework.sql` (`>= 4`) |
| `src/lib/collection/showcase.migration.test.ts` | лишити для `…12` (історія), але не перевіряти там число; новий блок або `profile-rework.migration.test.ts` (див. §6) |
| `src/lib/collection/showcase-layout.ts` (+ `.test.ts`) | нова розкладка 1–4 (§2), прибрати `grid`/`restListClass`, затискання `0..4` |
| `src/components/stats/showcase-stage.tsx` | один `<ul>`, компактний падинг і шапка, `N / 4` |
| `src/components/stats/showcase-empty.tsx` | компактна «порожня сцена» для колонки 22rem, текст «до 4 карток» |
| `src/components/stats/showcase-section.tsx` | коментар «до 4»; API не змінюється |
| `src/components/stats/showcase-stage.test.ts`, `showcase-section*.test.ts` | 12 → 4 картки, `N / 4`, один `<ul>` |
| `src/lib/cards/errors.ts` (+ `errors.test.ts`, `collection-actions.featured.test.ts`) | `FEATURED_LIMIT_MESSAGE` = «У вітрині вже 4 картки. Спершу приберіть одну» (з `SHOWCASE_LIMIT` і `plural`) |
| `src/app/(app)/cards/collection-actions.ts` | коментар «до 4» |
| `src/app/globals.css` | токени `--hero-*` (§5 «Токени»), `@theme inline` (`--color-hero-fg/-muted/-line`), за потреби утиліта `hero-bg` (градієнт-fallback) і `hero-scrim` |
| `src/components/ui/cn.ts` | `COLOR_TOKENS` += `hero-fg`, `hero-muted`, `hero-line` |
| `src/lib/design/contrast.test.ts` | контраст `hero-*` (§6) |
| `docs/design.md` | новий розділ «Етап 18 (профіль)»: банер, токени `hero-*`, кнопка `glass`, типографіка 32/44/60 для імені, оновлене правило «гучних місць» (банер + вітрина) і розкладка вітрини 1–4; §12 «Профіль» переписати |
| `HANDOFF.md` | після завершення: етап 18, міграція `…16`, порядок застосування, ліміт 4 |

Не чіпати: `listShowcaseCards` (лише константа), `FeatureToggle`, `CollectionGrid`, `StatsBreakdown`, `GroupSwitcher`, `requireUser`/`getCurrentUserSafe`, `Avatar` (лишається для сайдбару, меню, таблиць).

Примітка про іконки (`design.md` §7): нові іконки — `Pencil` (Редагувати), `Sparkles` (панель «Улюблене» в налаштуваннях і, за бажання, підпис улюблених). `Heart` не брати: це wishlist.

---

## 5. Дизайн-рішення

### Токени `--hero-*` (`globals.css`)
Банер у референсі темний. Пропоную темний банер **в обох темах** (незалежний від теми, як `--photo-*` і `--holo-*`): світла тема отримує контрастну «обкладинку» профілю, і текст на фото-фоні читається однаково. Стартові значення (developer підганяє під тести):

| Токен | Значення | Призначення |
|---|---|---|
| `--hero-a` | `#0a1a1a` | градієнт-fallback, аква-край (= `stage-a` темна) |
| `--hero-b` | `#1e0f16` | градієнт-fallback, корал-край |
| `--hero-glow` | `#0f3b38` | радіальний «прожектор» за портретом |
| `--hero-scrim` | `rgb(9 9 12 / .70)` | затемнення поверх розмитої обкладинки |
| `--hero-fg` | `#f3f3f6` | ім'я, значення |
| `--hero-muted` | `#c4c4d0` | підписи, чипи |
| `--hero-line` | `#3a5552` | рамки чипів/glass-кнопок, кільце портрета |

Фокус на банері: якщо `accent-ink` світлої теми (`#0F766E`) дає < 3:1 на `hero-a`, то на `<header>` перевизначити `--focus` на `#2DD4BF` (через токен `--hero-focus`).

### Аватар
1. `profiles.avatar_url` — Google (з підміною розміру на `=s640-c` через `avatarSrcForSize`) або власне фото (нове — 640px).
2. Якщо `avatar_url` немає або URL не рендериться — fallback за питанням 2 (рекомендація: ініціали `font-display` 64px на градієнті `accent → accent-2`, як `IconTile`/логотип).
3. Старі власні аватари 256px на портреті 200×280 будуть трохи м'якими. Підказка в `/settings` під аватаром: «Для профілю краще фото від 600 px».

### Що свідомо змінюється в дизайн-системі
- «Вітрина — єдине гучне місце» → «два гучні місця: банер (верх) і вітрина (компактна, праворуч)». Між ними спокійні панелі.
- «Без капсу в підписах» **зберігаємо**: у референсі підписи статистики капсом, у нас звичайний регістр `text-xs text-muted` (див. питання 5, якщо користувач наполягає).

---

## 6. Кроки реалізації (для developer)
1. [x] **Міграція й dev-скрипти** (§3): `…16_profile_rework.sql`, `18_precheck.sql`, `18_report.sql`. Статичний тест міграції `src/lib/profile/profile-rework.migration.test.ts`. Застосовує Claude (не developer) за §3 «Порядок».
2. [x] **Чисте:** `lib/profile/favorites.ts`, `avatarSrcForSize`, `SHOWCASE_LIMIT = 4`, `FEATURED_LIMIT_MESSAGE`, нова `showcaseLayout` + тести. Оновити тести, що чекають 12.
3. [x] **Запит:** `getProfileFavorites` (+ тест з моком Supabase: рядок select містить обидві FK-підказки; помилка → порожні улюблені, без throw).
4. [x] **Налаштування:** `updateFavorites`, `FavoritesForm`, панель «Улюблене» в `/settings`; аватар 640px. Тести дій.
5. [x] **Токени:** `--hero-*`, `@theme inline`, `cn.ts`, варіант кнопки `glass`, `StatTile variant="inline"`; `contrast.test.ts`.
6. [x] **Компоненти профілю:** `ProfilePortrait`, `ProfileFavorites`, `ProfileBanner`, `ProfileSummaryStrip` + render-тести.
7. [x] **Вітрина:** `ShowcaseStage` (один список, компактна), `ShowcaseEmpty` (компактна), тести.
8. [x] **Композиція:** `profile-view.tsx` (сітка `xl`), `ProfileSkeleton`, `profile-view.source.test.ts`.
9. [x] `npm run lint`, `npm run test`, `npm run build`; у dev немає «1 issue» (усі запити Supabase в `ProfileView` ідуть після `requireUser()`, який уже викликає `connection()`; нових серверних викликів у layout немає).
10. [x] `docs/design.md`; `HANDOFF.md` оновлює головна сесія після застосування міграції. Коміт — за командою користувача.

---

## 7. Як перевірити

### Vitest (tester)
- `profile-rework.migration.test.ts` (текст без `--`-коментарів): `add column if not exists favorite_member_id`/`favorite_album_id`; обидва FK `on delete set null` на `public.members(id)` / `public.albums(id)` з іменами `profiles_favorite_member_fkey` / `profiles_favorite_album_fkey`; `drop constraint if exists` перед `add constraint` (ідемпотентність); `revoke all on public.profiles from anon, authenticated`; `grant update (` містить рівно `username, display_name, avatar_url, favorite_member_id, favorite_album_id`; немає `grant insert|delete|all … on public.profiles`; функція `collection_items_featured_guard` з `set search_path = ''`, `>= 4`, `kyo:featured_limit`, `revoke execute`; прибирання використовує `row_number() over (partition by user_id order by featured_at desc, card_id desc)` і `rn > 4`; `notify pgrst`.
- `showcase.test.ts`: `SHOWCASE_LIMIT === 4` і збігається з `>= 4` у новій міграції.
- `showcase-layout.test.ts`: 0/1 → `solo`; 2 → `pair`; 3 → `trio`; 4 → `quad`; 5, 12, −1, NaN затискаються (≥ 5 → як 4); у вузькому режимі 4 → `grid-cols-2`; у trio головна має `col-span-2`; класи — літерали у файлі; `showcaseTilt` без змін.
- `showcase-stage.test.ts`: 4 картки → 4 `<li>`, перша `data-hero` + `holo-idle`; власник `4 / 4`, друг без лічильника й зірочок; один `<ul aria-label="Картки у вітрині">`; зірочка поза `<a>`.
- `favorites.test.ts`: мітки (гурт / соло / без року); опції з секціями за гуртом і `thumb` (`round` для учасниць, `square` для альбомів); `parseFavoritesInput`: `""` → null, валідний uuid → uuid, сміття/ін'єкція → помилка.
- `settings-forms.test.ts`: `updateFavorites` — успіх (`update` з обома полями й `.eq("id", user.id)`), очищення (null), `23503` → повідомлення про видалене, порожній `data` → загальна помилка, невалідний uuid → без запиту в БД.
- `avatar.test.ts`: `avatarSrcForSize` (`=s96-c` → `=s640-c`; без суфікса — дописує; Supabase URL без змін; `http:`/сміття без змін).
- `profile-banner.test.ts` (`renderToStaticMarkup`, мок `next/image`): один `h1` з ім'ям; три посилання: для власника `/cards`, `/groups`, `/templates`, для друга `/u/<username>/collection|groups|templates` (з `encodeURIComponent`); «Редагувати» і «Додати картку» лише у власника (`/settings`, `/add`); улюблені: посилання `groupHref` з `?member=` / `?album=`, соло без « · гурт»; без улюблених у друга рядка немає, у власника — підказка на `/settings`; фон-обкладинка `aria-hidden`; немає слова «Налаштування».
- `profile-summary-strip.test.ts`: копії лише коли ≠ карткам; альбоми рахують різні `album_id` без null; > 6 гуртів → чип «+N» на `groupsBase`; `aria-label` мініатюр з кількістю.
- `contrast.test.ts`: `hero-fg` і `hero-muted` ≥ 4.5 до `hero-a`, `hero-b`, `hero-glow` і до «найгіршого» композиту `hero-scrim` поверх `#FFFFFF`; `hero-line` ≥ 1.4 до `hero-a`; фокус на банері ≥ 3.
- `no-raw-colors.test.ts` — без нових винятків.

### Браузер (`npm run dev`, Claude in Chrome; справжні картки не змінювати)
1. `/` у власника, 1280 і 1920: банер з портретом на всю висоту, ім'я Unbounded ~60px, кнопки «Колекція» (акцент), «Гурти», «Темплейти», «+» і «Редагувати» праворуч унизу. Під ним смужка: мініатюри гуртів ліворуч, статистика праворуч. Діаграма ліворуч, вітрина 2×2 праворуч, без великих порожніх полів.
2. `/settings` → «Улюблене»: вибрати учасницю (пошук, секції за гуртом, фото) і альбом → «Зберегти» → «Збережено» → на `/` у банері «Улюблена учасниця: … · …» з фото й «Улюблений альбом» з обкладинкою. Фон банера — розмита обкладинка (за рішенням 1). «Прибрати» → зберегти → рядок зникає, фон стає градієнтом.
3. Клік по улюбленій учасниці / альбому → біндер гурту з фільтром.
4. Вітрина: 0 (порожня сцена в колонці), 1, 2, 3, 4 картки (розкладка за таблицею §2), нахил, голограма, рух за курсором. Спроба поставити 5-ту зірочку в `/cards` → «У вітрині вже 4 картки…».
5. Профіль друга `/u/stromz12345`: кнопки ведуть на `/u/stromz12345/collection|groups|templates`, немає «Редагувати» й «+», улюблені друга (якщо він вибрав) клікабельні на його біндер. Друг без вітрини → діаграма на всю ширину.
6. Обидві теми (`localStorage.setItem("kyo-theme","dark"|"light")`): банер темний і читабельний, на світлій темі смужка й панелі світлі.
7. Ширини 375 / 768 / 1024 / 1280 / 1920 (DevTools Device Mode, бо `resize_window` не допомагає): на 375 банер вертикальний, портрет по центру, кнопки в 3 колонки, «Редагувати» — іконка вгорі праворуч, нічого не вилазить горизонтально. На 768–1279 вітрина на всю ширину рядом з 4 картками.
8. Довге ім'я (50 символів) → 2 рядки з обрізанням, `title`. Без аватара (тимчасово в dev) → fallback.
9. Reduced motion (DevTools → Rendering): нахилів і руху у вітрині немає; банер статичний.
10. Lighthouse/Network: портрет вантажиться одразу (eager), розмита обкладинка `unoptimized` не блокує; у dev немає «1 issue».

---

## 8. Ризики
- **Незворотне зняття зірочок** (у кого > 4). Пом'якшення: знімок і список у `18_precheck.sql`, показати користувачу до застосування; лишаються 4 найновіші — саме ті, що й зараз видно першими.
- **Якість портрета:** Google-аватар підміною `=s640-c` стає чітким, але старі власні аватари (256px) будуть м'якими до повторного завантаження.
- **Розмита обкладинка** 400px (`CATALOG_COMPRESSION_OPTIONS`) на банері ~1300px — під `blur-2xl` це непомітно. `filter: blur` на великій площі дорожчий при першому малюванні, але статичний, без анімації.
- **Неоднозначна зв'язка PostgREST** `profiles ↔ members/albums`: без `!profiles_favorite_*_fkey` запит падає з PGRST201. Покривається тестом рядка select.
- **Колонка 22rem на 1280px** робить діаграму ≈ 790px — `StatsBreakdown` перемикає донат/легенду за `sm:` (вікно), тож розкладка лишається горизонтальною. Перевірити на 1280.
- **Відхід від рішень фідбеку №2** (кнопка до налаштувань у профілі) — потрібне підтвердження (питання 4).
- **Мобільний вигляд** не вдається перевірити у вікні Chrome користувача (HANDOFF 5.11) — через DevTools Device Mode або попросити користувача глянути з телефона.

---

## 9. Питання до користувача
1. **Фон банера.**
   - A *(рекомендую)*: розмита обкладинка улюбленого альбому під темним затемненням; якщо альбому немає — темний градієнт аква → корал. Банер темний в обох темах, як у референсі.
   - B: завжди градієнт (без обкладинки), темний в обох темах.
   - C: банер іде за темою (світлий у світлій, як сцена вітрини), без обкладинки.
2. **Аватар, якщо фото немає** (зараз фото є в усіх, бо Google-аватар підставляється автоматично; це про випадок, коли його видалили чи він не завантажився).
   - A *(рекомендую)*: великі ініціали на фірмовому градієнті аква → корал.
   - B: фото улюбленої учасниці (з маленькою позначкою «улюблена»). Мінус: профіль виглядає так, ніби це сторінка ідола, а не людини.
   - Окремо: збільшити якість аватарів (Google 640px, нові завантаження 640px) — рекомендую так.
3. **Вітрина 12 → 4: що з тими, у кого зараз більше 4 зірочок?**
   - A *(рекомендую)*: міграція лишає 4 найновіші (саме ті, що зараз стоять першими), з решти зірочку знімає. Перед цим покажу список.
   - B: лишити 4 найстаріші.
   - C: нічого не знімати, просто показувати 4 найновіші, а нові зірочки блокувати, поки людина сама не зніме зайві (у колекції лишаться «невидимі» зірочки — плутає).
4. **Кнопка «Редагувати» в банері** (у фідбеку №2 ви просили прибрати «Налаштування» з профілю).
   - A *(рекомендую)*: так, як у референсі — лише у власника, праворуч унизу банера (на телефоні — іконка олівця вгорі), веде в `/settings`, де тепер і вибір улюбленої учасниці/альбому.
   - B: ні, налаштування лише в меню.
5. **Смужка під банером: що показати ліворуч і як підписати статистику.**
   - A *(рекомендую)*: мініатюри топ-6 гуртів (клік → біндер гурту, «+N» → усі гурти); праворуч картки / копії / гурти / альбоми звичайним регістром (як у всьому сайті).
   - B: мініатюри 6 останніх доданих карток.
   - Окремо: підписи статистики капсом, як у референсі (тоді це виняток з правила дизайн-системи «без капсу»)?

---

## 10. Рішення користувача
1. Рішення: A. Фон банера — розмита обкладинка улюбленого альбому під темним затемненням; без альбому — темний градієнт аква → корал; банер темний в обох темах.
2. Рішення: A. Аватар без фото — великі ініціали на фірмовому градієнті; якість аватарів піднімаємо до 640px (Google `=s640-c`, нові завантаження 640px).
3. Рішення: A. Вітрина з > 4 зірочками — лишити 4 найновіші за `featured_at`, решту зняти (precheck/report-скрипти як у плані).
4. Рішення: A. «Редагувати» в банері — лише у власника, веде на `/settings`.
5. Рішення: смужка під банером ліворуч — НЕ гурти, а мініатюри 6 останніх доданих карток (клік — на сторінку картки, «+N» / посилання на колекцію), праворуч статистика; підписи звичайним регістром (без капсу). Це змінює §2 «Смужка» (замість мініатюр гуртів).
6. Іконка панелі «Улюблене» в `/settings` — `Sparkles`.

Відхилення при реалізації: мініатюри смужки беруться з уже завантажених `listRecentCards(owner.id, 12)` (перші 6), додаткового запиту немає; «+N» = усі картки − 6 -> колекція; `FEATURED_LIMIT_MESSAGE` будується з `SHOWCASE_LIMIT` і `plural`; міграція обгорнута в `begin; … commit;`.

# Етап 2: Спільний каталог (групи, учасниці, альбоми, теги) і сторінка `/catalog`

## Мета
Спільний для всіх allowlisted-користувачів каталог груп, учасниць, альбомів і тегів, на який посилатимуться картки етапу 3. На сторінці `/catalog` будь-хто з білого списку може додавати записи, а перейменовувати й видаляти — лише ті, що створив сам.

## Ключові технічні рішення

### Next.js 16.4 (перевірено в `node_modules/next/dist/docs/`)
- `cacheComponents: true`: `searchParams` (Promise) і будь-який Supabase-запит читаються **лише всередині `<Suspense>`**. Сторінка синхронна: вона передає `props.searchParams` у дочірній async-компонент, як у `01-getting-started/08-caching.md` (приклад `SearchPage` → `<Results searchParams=…/>`). Тип: `PageProps<'/catalog'>`.
- `'use cache'` не використовуємо: дані залежать від сесії. Дедуплікація в межах запиту через `React.cache()`, як у `requireUser`.
- Після мутацій у server action викликаємо `revalidatePath('/catalog')` (`04-functions/revalidatePath.md`). Цього достатньо, щоб оновити поточну сторінку. Альтернатива `refresh()` з `next/cache` теж існує, але працює лише в Server Actions. Беремо `revalidatePath`, як на етапі 1.
- Вибрана група зберігається в URL: `/catalog?group=<uuid>`. Посиланням можна поділитися, а перемикання груп робиться через `<Link>` без клієнтського стану.

### Supabase
- Як і на етапі 1, генерованих `Database`-типів немає. Пишемо ручні типи в `src/lib/types/catalog.ts` і використовуємо `.returns<…>()`/`maybeSingle<…>()`.
- `order(column, { ascending, nullsFirst })` є в postgrest-js (`node_modules/@supabase/postgrest-js/dist/index.d.cts`). Альбоми сортуються так: `.order('year', { ascending: false, nullsFirst: false }).order('title')`.
- Коди помилок Postgres, які мапимо на тексти: `23505` (unique), `23503` (FK: restrict при delete або неіснуючий `group_id` при insert), `23514` (check), `42501` (немає прав). Якщо RLS не пускає до update/delete, PostgREST помилки **не** повертає, а просто змінює 0 рядків. Тому кожна мутація робиться з `.select('id')`, і порожній результат означає «Немає прав або запис уже видалено» (той самий патерн, що в `updateProfile`).

### Рішення щодо FK і видалення
- `members.group_id` і `albums.group_id`: `on delete restrict` (рішення користувача). Групу можна видалити лише порожню: якщо в ній є учасниці або альбоми, delete дає `23503`, і UI показує «Не можна видалити групу: спершу видаліть її учасниць і альбоми». Каскаду немає, тож автор групи не може знищити чужих учасниць/альбоми. Для групи достатньо простого `confirm` без кількостей.
- **Захист даних у картках (етап 3):** `cards.group_id`, `cards.member_id`, `cards.album_id` будуть `on delete restrict`. Видалення учасниці або альбому з картками дасть `23503`, тому для member/album/tag мапимо `23503` при delete на «Не можна видалити: є картки», і на етапі 3 цей текст запрацює без змін у коді.
- Для етапу 3 вже зараз додаємо `unique (id, group_id)` на `members` і `albums`. Тоді `cards` зможе мати складені FK `(member_id, group_id) references members(id, group_id)` і БД гарантуватиме, що учасниця й альбом належать саме групі картки.
- `card_tags.tag_id` на етапі 3: `on delete restrict` (так само «Не можна видалити: є картки»).
- `created_by references public.profiles(id) on delete set null`. Посилання саме на profiles, а не на auth.users, щоб пізніше можна було вбудувати ім'я автора через PostgREST. Колонка nullable, бо `null` позначає системні теги та записи видаленого користувача. INSERT-політика вимагає `created_by = auth.uid()`, тож користувач не зможе вставити `null`.

## Зміни в базі

Файл: `supabase/migrations/20261203000000_catalog.sql`. Ідемпотентний, користувач **вручну** виконує його в Supabase SQL Editor. Ескіз (developer пише SQL за ним):

```sql
-- Етап 2: спільний каталог. Виконується вручну в SQL Editor. Ідемпотентна.

-- 1. Групи
create table if not exists public.groups (
  id uuid primary key default gen_random_uuid(),
  name text not null check (name = btrim(name) and char_length(name) between 1 and 50),
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create unique index if not exists groups_name_lower_key on public.groups (lower(name));

-- 2. Учасниці
create table if not exists public.members (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete restrict,
  name text not null check (name = btrim(name) and char_length(name) between 1 and 50),
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  constraint members_id_group_key unique (id, group_id)          -- для складеного FK з cards
);
create unique index if not exists members_group_name_lower_key on public.members (group_id, lower(name));

-- 3. Альбоми
create table if not exists public.albums (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete restrict,
  title text not null check (title = btrim(title) and char_length(title) between 1 and 100),
  year smallint check (year between 1990 and 2100),
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  constraint albums_id_group_key unique (id, group_id)
);
-- nulls not distinct (PG15+): «X» без року не можна додати двічі
create unique index if not exists albums_group_title_year_key
  on public.albums (group_id, lower(title), year) nulls not distinct;

-- 4. Теги
create table if not exists public.tags (
  id uuid primary key default gen_random_uuid(),
  name text not null check (name = btrim(name) and char_length(name) between 1 and 30),
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create unique index if not exists tags_name_lower_key on public.tags (lower(name));

-- індекси під FK / RLS
create index if not exists members_group_id_idx on public.members (group_id); -- покривається unique(group_id, lower(name)), можна пропустити
create index if not exists albums_group_id_idx  on public.albums (group_id);
create index if not exists groups_created_by_idx  on public.groups (created_by);
create index if not exists members_created_by_idx on public.members (created_by);
create index if not exists albums_created_by_idx  on public.albums (created_by);
create index if not exists tags_created_by_idx    on public.tags (created_by);

-- 5. RLS + політики (однаковий набір для кожної з 4 таблиць; приклад для groups)
alter table public.groups enable row level security;

drop policy if exists "groups_select_allowed" on public.groups;
create policy "groups_select_allowed" on public.groups
  for select to authenticated using ((select public.is_allowed()));

drop policy if exists "groups_insert_own" on public.groups;
create policy "groups_insert_own" on public.groups
  for insert to authenticated
  with check (created_by = (select auth.uid()) and (select public.is_allowed()));

drop policy if exists "groups_update_own" on public.groups;
create policy "groups_update_own" on public.groups
  for update to authenticated
  using (created_by = (select auth.uid()) and (select public.is_allowed()))
  with check (created_by = (select auth.uid()) and (select public.is_allowed()));

drop policy if exists "groups_delete_own" on public.groups;
create policy "groups_delete_own" on public.groups
  for delete to authenticated
  using (created_by = (select auth.uid()) and (select public.is_allowed()));
-- те саме для members, albums, tags (імена політик: <table>_select_allowed / _insert_own / _update_own / _delete_own)
-- системні теги (created_by is null) під update/delete-політики не потрапляють: null = uid завжди не true

-- 6. Права: нічого не видається автоматично, а дефолт може містити TRUNCATE.
--    Column-level insert/update: id, created_by, created_at клієнт не задає і не змінює.
revoke all on public.groups, public.members, public.albums, public.tags from anon, authenticated;

grant select, delete on public.groups, public.members, public.albums, public.tags to authenticated;

grant insert (name)                  on public.groups  to authenticated;
grant insert (group_id, name)        on public.members to authenticated;
grant insert (group_id, title, year) on public.albums  to authenticated;
grant insert (name)                  on public.tags    to authenticated;

grant update (name)        on public.groups  to authenticated;
grant update (name)        on public.members to authenticated;  -- group_id не змінюється (переносу між групами немає)
grant update (title, year) on public.albums  to authenticated;
grant update (name)        on public.tags    to authenticated;
-- uuid-ключі: послідовностей немає, usage на sequence не потрібен.

-- 7. Системні теги
insert into public.tags (name, created_by) values
  ('Альбом', null), ('Івент', null), ('POB', null), ('Фансайн', null)
on conflict do nothing;
```

Примітки:
- `on conflict do nothing` без target спрацьовує на expression-індексі `lower(name)`. У SQL Editor `auth.uid()` дорівнює `null`, тому `created_by` передаємо явно як `null`.
- Під час insert `created_by default auth.uid()` підставляє uid на сервері. Колонки немає в insert-grant, тож клієнт її не передасть. Якщо передасть, отримає `42501`.
- `delete ... returning` (`.select('id')`) потребує select-права і select-політики. Обидва є.

## Файли

### Створити
| Файл | Призначення |
|---|---|
| `supabase/migrations/20261203000000_catalog.sql` | міграція вище |
| `src/lib/types/catalog.ts` | `Group { id, name, created_by, created_at }`, `Member { id, group_id, name, created_by }`, `Album { id, group_id, title, year: number \| null, created_by }`, `Tag { id, name, created_by }` |
| `src/lib/catalog/validation.ts` | чисті функції: `normalizeName(v)` (trim + схлопування пробілів `\s+` → `' '`); `validateGroupName`, `validateMemberName` (1–50), `validateTagName` (1–30), `validateAlbumInput({ title, year })` (title 1–100; year: порожній рядок → `null`, інакше ціле 1990–2100); `isUuid(v)`. Результат `{ ok: true, data } \| { ok: false, errors: { name?/title?/year? } }`, як у `profile/validation.ts`. Межі ті самі, що в CHECK |
| `src/lib/catalog/validation.test.ts` | тести (див. «Як перевірити») |
| `src/lib/catalog/errors.ts` | чиста `catalogErrorMessage(entity: 'group'\|'member'\|'album'\|'tag', op: 'create'\|'update'\|'delete', code?: string): string`. `23505` → «Така група вже існує» / «Така учасниця вже є в цій групі» / «Такий альбом уже є в цій групі» / «Такий тег уже існує»; `23503` + delete: група → «Не можна видалити групу: спершу видаліть її учасниць і альбоми», інші → «Не можна видалити: є картки»; `23503` + create → «Групу не знайдено (можливо, її видалили)»; `23514` → «Некоректні дані»; `42501` → «Немає прав на цю дію»; інше → «Не вдалося зберегти. Спробуйте ще раз.». Константа `NOT_FOUND_OR_FORBIDDEN = 'Немає прав або запис уже видалено'` |
| `src/lib/catalog/errors.test.ts` | тести мапінгу |
| `src/lib/catalog/queries.ts` | `import 'server-only'`; функції в `React.cache`: `listGroups()` (order name), `getGroupWithChildren(groupId)` → `{ group, members (order name), albums (year desc nulls last, title) } \| null`, `listTags()` (order name). Кожна викликає `createClient()` із `@/lib/supabase/server` |
| `src/app/(app)/catalog/page.tsx` | синхронна сторінка: `<h1>Каталог</h1>` + `<Suspense fallback=skeleton><CatalogContent searchParams={props.searchParams}/></Suspense>` |
| `src/app/(app)/catalog/catalog-content.tsx` | async server: `requireUser()`, `await searchParams`, `group` → `isUuid` інакше ігнор; паралельно `listGroups()`, `listTags()`, `getGroupWithChildren(id)`. Сітка з двох колонок (`grid-cols-[16rem_1fr]`, на мобільному одна): ліва колонка: список груп (`<Link href="/catalog?group=id">`, активна підсвічена) + `<CreateForm entity="group">`; права: вибрана група (rename/delete своєї) → секції «Учасниці» і «Альбоми» з формами додавання, або підказка «Оберіть групу» (якщо `?group` невалідний або не знайдений, показати «Групу не знайдено»). Нижче секція «Теги»: системні з позначкою «системний», без кнопок. `canEdit = item.created_by === user.id` |
| `src/app/(app)/catalog/actions.ts` | `'use server'`. Тип `CatalogFormState = { status: 'idle'\|'success'\|'error'; message?: string; errors?: Record<string,string> }`. Дії у форматі `(prev, formData)`: `createGroup`, `renameGroup`, `deleteGroup`, `createMember`, `renameMember`, `deleteMember`, `createAlbum`, `updateAlbum`, `deleteAlbum`, `createTag`, `renameTag`, `deleteTag`. Кожна: `requireUser()` → валідація (+ `isUuid` для `id`/`groupId`) → запит з `.select('id')` → `error` → `catalogErrorMessage`; порожній результат → `NOT_FOUND_OR_FORBIDDEN` → `revalidatePath('/catalog')`. `created_by` **не передаємо** (default у БД). Update/delete фільтруються лише за `.eq('id', id)`, власника перевіряє RLS. `deleteGroup` після успіху робить `redirect('/catalog')` (поза try/catch) |
| `src/app/(app)/catalog/create-form.tsx` | `'use client'`. Невелика форма з `useActionState`: для group/member/tag одне поле «Назва», для album поля «Назва» і «Рік» (`type=number`, необов'язкове). Hidden `groupId` для member/album. Після `success` форма скидається (`key`, що змінюється від лічильника успіхів, або `formRef.reset()` в effect). Помилки під полем, pending → disabled |
| `src/app/(app)/catalog/item-row.tsx` | `'use client'`. Рядок елемента: текст (+ рік для альбому); якщо `canEdit`, кнопки «Перейменувати» (inline-режим: input(и) + «Зберегти»/«Скасувати», `useActionState(renameAction)`, hidden `id`) і «Видалити» (форма з `useActionState(deleteAction)`, `onSubmit` → `confirm(confirmText)`, інакше `preventDefault`). Помилка показується поруч з рядком. Пропси: `item`, `kind`, `canEdit`, `confirmText` (для групи простий текст без кількостей) |

Server actions передаються в client-компоненти як пропси (або імпортуються напряму з `./actions`). Простіше й типобезпечніше обрати дію за `kind` через map усередині client-компонента з прямим імпортом.

### Змінити
| Файл | Зміна |
|---|---|
| `src/app/(app)/layout.tsx` | у хедер поруч із логотипом додати `<nav>` з `<Link href="/catalog">Каталог</Link>` (статичний, поза Suspense). `main`: `max-w-3xl` → `max-w-5xl`, щоб каталог мав місце для двох колонок |
| `src/app/(app)/settings/page.tsx` | обгорнути вміст у `max-w-xl`, щоб форма не розтягнулася після розширення `main` |
| `docs/features/02-catalog.md` | відмічати кроки `[x]` під час реалізації |

Більше нічого не чіпати (proxy, dal, supabase-клієнти лишаються як є).

## Кроки реалізації
1. [x] Перечитати `node_modules/next/dist/docs/01-app/01-getting-started/08-caching.md` (Suspense + searchParams) та `03-api-reference/04-functions/revalidatePath.md`, `redirect.md` (redirect у server action).
2. [x] Написати `supabase/migrations/20261203000000_catalog.sql` за ескізом (усі 4 таблиці: RLS, 4 політики, revoke/grant, seed). **Зупинитися й попросити користувача виконати її в SQL Editor** та прогнати SQL-перевірки нижче. (Файл написано; виконання в SQL Editor за користувачем.)
3. [x] `src/lib/types/catalog.ts`, `src/lib/catalog/validation.ts` + `errors.ts` з тестами. Прогнати `npm run test`.
4. [x] `src/lib/catalog/queries.ts`.
5. [x] `actions.ts` (усі 12 дій за спільним шаблоном; допоміжну функцію для «виконати запит → змапити помилку → revalidate» можна винести всередині файлу, не експортуючи її: у `'use server'`-файлі всі експорти мають бути async server actions).
6. [x] `create-form.tsx`, `item-row.tsx`, `catalog-content.tsx`, `page.tsx`.
7. [x] Посилання «Каталог» у хедері та зміна ширини `main` і `settings`.
8. [x] `npm run lint`, `npm run test`, `npm run build`. Збірка має пройти без помилок «uncached data / searchParams outside Suspense».
9. [ ] Ручна перевірка в браузері (нижче).

Стиль нейтральний: `zinc`-палітра, стилі інпутів і кнопок як у `profile-form.tsx`. Справжній дизайн буде на етапі 7. Усі тексти українською.

## Як перевірити

### Unit-тести (Vitest)
- `normalizeName`: `'  Red   Velvet '` → `'Red Velvet'`.
- `validateGroupName`: `''` і `'   '` → помилка; 50 символів → ok; 51 → помилка; кирилиця/емодзі дозволені.
- `validateMemberName` так само; `validateTagName`: 30 ok, 31 помилка.
- `validateAlbumInput`: title порожній → помилка; 100/101 символів; year `''` → `null`; `'2023'` → 2023; `'1989'`, `'2101'`, `'20.5'`, `'abc'` → помилка в `errors.year`.
- `isUuid`: валідний v4 → true; `'abc'`, `''`, uuid з зайвими символами → false.
- `catalogErrorMessage`: `23505` для кожної сутності → свій текст (група → «Така група вже існує»); `('group','delete','23503')` → «Не можна видалити групу: спершу видаліть її учасниць і альбоми»; `('member','delete','23503')` → «Не можна видалити: є картки»; `('member','create','23503')` → «Групу не знайдено…»; невідомий код / `undefined` → загальний текст.

### SQL-перевірки (SQL Editor, після міграції)
```sql
-- права: має бути лише SELECT, DELETE + column-level INSERT/UPDATE; жодних TRUNCATE/REFERENCES/TRIGGER, нічого для anon
select table_name, grantee, privilege_type from information_schema.role_table_grants
where table_schema = 'public' and table_name in ('groups','members','albums','tags')
  and grantee in ('anon','authenticated') order by 1,2,3;
select table_name, column_name, privilege_type from information_schema.column_privileges
where table_schema = 'public' and table_name in ('groups','members','albums','tags')
  and grantee = 'authenticated' and privilege_type in ('INSERT','UPDATE') order by 1,3,2;
select relname, relrowsecurity from pg_class where relname in ('groups','members','albums','tags'); -- усі true
select name, created_by, is_system from public.tags; -- 4 системні: created_by null, is_system true
```
RLS: користувач A (`<uid_A>`, дозволений email) створює групу, користувач B (`<uid_B>`, теж дозволений) її бачить, але змінити не може:
```sql
begin;
set local role authenticated;
set local request.jwt.claims = '{"sub":"<uid_A>","email":"<email_A>","role":"authenticated"}';
insert into public.groups (name) values ('Test RLS') returning id, created_by;   -- created_by = uid_A
insert into public.groups (name) values ('test rls');                             -- 23505
insert into public.groups (name, created_by) values ('X', '<uid_B>');             -- 42501 (немає column grant)
set local request.jwt.claims = '{"sub":"<uid_B>","email":"<email_B>","role":"authenticated"}';
select count(*) from public.groups where name = 'Test RLS';                       -- 1 (читає)
update public.groups set name = 'Hacked' where name = 'Test RLS' returning id;    -- 0 рядків
delete from public.groups where name = 'Test RLS' returning id;                   -- 0 рядків
update public.tags set name = 'X' where name = 'POB' returning id;                -- 0 рядків (системний)
update public.groups set created_by = '<uid_B>';                                  -- 42501
truncate public.groups;                                                           -- 42501
set local request.jwt.claims = '{"sub":"<uid_A>","email":"stranger@gmail.com","role":"authenticated"}';
select count(*) from public.groups;                                               -- 0 (не в allowlist)
rollback;
```
Альбом: `insert into albums (group_id, title) values (g, 'Feel')` двічі → другий дає `23505` (nulls not distinct). Те саме з `year = 2023` двічі → `23505`; `year = 1980` → `23514`. Якщо другого реального користувача ще немає, `uid_B` має бути id наявного профілю (через FK на profiles). Для перевірки RLS update/delete можна взяти будь-який uuid з дозволеним email, бо update/delete не перевіряють FK.

### Браузер (`npm run dev`, http://localhost:3000)
1. У хедері є «Каталог» → `/catalog`. Без вибраної групи праворуч підказка «Оберіть групу». У секції «Теги» 4 системні теги без кнопок.
2. Додати групу «aespa» → з'явилась у списку. Додати «AESPA» → «Така група вже існує». Порожня назва → помилка під полем.
3. Клік по групі → URL `?group=<id>`, праворуч учасниці й альбоми. Додати учасниць «Karina», «Winter», дубль «karina» → «Така учасниця вже є в цій групі».
4. Додати альбоми «Savage» 2021, «Drama» 2023, «Whiplash» 2024, «Без року» без року → порядок: 2024, 2023, 2021, далі без року. Рік 1980 → помилка під полем «Рік».
5. Перейменувати учасницю/альбом/групу inline → «Скасувати» повертає старе значення, «Зберегти» оновлює. Перейменування в назву, що вже існує → текст про дубль.
6. Видалити альбом (confirm) → зник. Видалити групу з учасницями/альбомами → «Не можна видалити групу: спершу видаліть її учасниць і альбоми». Видалити порожню групу → простий confirm, редірект на `/catalog`.
7. Додати власний тег «Season's Greetings», перейменувати, видалити. Дубль «pob» → «Такий тег уже існує».
8. Увійти другим акаунтом: групи першого видно, але кнопок «Перейменувати»/«Видалити» біля них немає. Свої записи редагуються.
9. `/catalog?group=abc` і `?group=<випадковий uuid>` → сторінка не падає, показує «Групу не знайдено».
10. Вузьке вікно (~375px): колонки йдуть одна під одною, нічого не вилазить за екран. `npm run build` проходить.
11. «Не можна видалити: є картки» поки перевіряється лише unit-тестом. У браузері це стане можливим на етапі 3.

# Етап C: картки в спільному каталозі, колекція окремо

## Мета
Картка стає спільним записом каталогу: одна на всіх, без дублікатів, із фото від автора. Колекція користувача стає набором особистих записів «картка каталогу + статус (В наявності / В дорозі / Wishlist) + кількість + нотатка». Наявні картки переносимо автоматично, нічого не втрачаємо. Сайт не має падати між застосуванням міграції і деплоєм.

Пункти фідбеку: 6 і частина 7 (вкладка «Додати», `docs/feedback-01.md`). Рішення користувача для етапу C (там само) мають пріоритет.

## Під-етапи (кожен деплоїться окремо)

| Під-етап | Що входить | Міграція |
|---|---|---|
| **C1** — модель і перенесення | нова таблиця записів колекції, перенесення даних, view/RPC/RLS, сумісність зі старим кодом на час деплою. Наявні сторінки працюють на новій моделі без втрати функцій: `/cards` отримує фільтр статусу, `/cards/new` створює картку каталогу й одразу пропонує додати її собі, `/cards/[id]` показує дані каталогу, мій запис і «хто ще має» | `20261210000000_catalog_cards.sql` |
| **C1b** — прибирання | видалення тимчасових RPC-«прокладок» і застарілих колонок `cards.quantity` / `cards.note`. Застосовується **після** того, як код C1 задеплоєно і перевірено | `20261211000000_catalog_cards_cleanup.sql` |
| **C2** — нові вкладки | меню «Колекція / Каталог / Додати». `/catalog` стає переглядом усіх карток каталогу з фільтрами й кнопкою «Додати в колекцію». `/add` містить форму нової картки з попередженням про схожі картки, а `/add/catalog` — керування гуртами, учасницями, альбомами й тегами (переноситься з нинішнього `/catalog`). Редирект `/cards/new` → `/add` | немає (усе потрібне в БД створює C1) |

## Огляд рішень

### Що перейменовувати: `cards` лишається каталогом, колекція — нова таблиця
Таблиця `public.cards` стає каталогом, а записи колекції лягають у нову `public.collection_items`. Цей варіант безпечніший і ламає найменше:
- Не змінюються `id` карток, отже й URL `/cards/<id>`, FK `card_tags`, тригер `cards_solo_member`, шляхи фото `cards/{uid}/…` (uid = автор), CHECK `cards_image_path_check`, RLS `card_tags`, а також definer-тригери соло, що звертаються до `cards.owner_id`. Тригер соло **не треба переносити**: він уже на таблиці каталогу.
- Зворотний варіант (нова таблиця каталогу + `cards` → записи колекції) вимагав би копіювати фото й теги, змінювати `id` карток (ламаються закладки), переносити тригери й FK. Ризик втрат вищий.
- Колонку `cards.owner_id` **не перейменовуємо** в `created_by`. Тепер вона означає «автор картки каталогу» (додаємо `comment on column`). Застосунок читає автора лише через view `catalog_cards.created_by` і через embed `owner:profiles!cards_owner_fkey` у `getCard`. Перейменування зачепило б тексти plpgsql-функцій соло, ім'я FK і старий код на час деплою, а користі не дає. Можна зробити колись окремо (див. «Ризики»).

### Модель
- **`cards` (каталог):** фото, гурт, учасниця, альбом (null), `caption` (назва версії), теги. Insert може робити будь-хто з білого списку; update і delete — лише автор (наявні RLS-політики `owner_id = auth.uid()` уже так працюють). Видалити можна лише картку, яку **ніхто інший** не має в колекції: це гарантує тригер `kyo:card_in_use`, власний запис автора видаляється каскадом.
- **`collection_items` (колекція):** PK `(user_id, card_id)` — одна картка дає один запис на користувача. Поля: `status ('have' | 'shipping' | 'wishlist')`, `quantity 1..99`, `note`, `added_at`, `updated_at`. Окремий surrogate `id` не потрібен.
  - Етап E (вітрина) пізніше додасть сюди колонку `is_featured boolean`. Етап F (темплейти) посилатиметься на `cards.id`. Модель цього не блокує.
  - `added_at` означає «коли картка потрапила в колекцію». Коли запис переходить із `wishlist` у `have`/`shipping`, тригер ставить `added_at = now()`, щоб картка з'явилась в «Останніх доданих». Для перенесених записів `added_at = cards.created_at`, тож порядок «Останніх доданих» не зміниться.
- **Статуси у статистиці** (питання 1, рекомендація B): діаграми, лічильники профілю й бокової панелі та «Останні додані» рахують `have` + `shipping`, а Wishlist не рахують. Фільтр зашитий у view, тож якщо рішення зміниться, достатньо однієї маленької міграції.
- **Дублікати** (питання 4, рекомендація A): у формі створення м'яке попередження «Схожі картки вже є в каталозі». Показуємо мініатюри карток того самого гурту з тією самою учасницею й тим самим альбомом (null = null), відсортовані за схожістю підпису. Точний збіг нормалізованого підпису виділяємо окремо. Кожну схожу картку можна відкрити або одразу «Додати в колекцію». Жорсткий унікальний індекс — лише якщо користувач обере варіант B.

### Чому RPC лишаються security invoker
Як і в етапі 3: RLS і column grants викликача діють усередині функції, а картка, теги й запис колекції створюються в одній транзакції.

### Перевірене API
- **supabase-js** (Context7 `/supabase/supabase-js`): `upsert(values, { onConflict, ignoreDuplicates })` перетворюється на `INSERT … ON CONFLICT DO UPDATE SET` для **всіх** колонок payload, тобто потребує UPDATE-права і на `card_id`. Тому upsert **не використовуємо**. «Додати в колекцію» = `insert` (23505 на `collection_items_pkey` означає «вже у колекції»), «змінити» = `update … eq(user_id).eq(card_id).select()`, «прибрати» = `delete`. Для фільтра «немає учасниці» — `.is('member_id', null)`.
- **Next 16** (`node_modules/next/dist/docs/01-app/03-api-reference/05-config/01-next-config-js/redirects.md`): `redirects()` у `next.config.ts` з `permanent: false` (307) і проброшенням query. Цей механізм перевіряється раніше за файлову систему, тому `/cards/new` → `/add` працює і після видалення сторінки. `revalidatePath("/", "layout")` лишається, як у `cards/actions.ts`, бо лічильники в layout. `refresh()` з `next/cache` доступний лише в Server Actions; він не потрібен, бо вистачає revalidatePath. Перед кодом developer перечитує `04-functions/{revalidatePath,redirect,connection}.md`.
- **cacheComponents:** будь-який новий серверний запит до Supabase іде після `requireUser()`, який сам викликає `await connection()`. Нові хелпери, що можуть викликатись без нього (наприклад, `listCardHolders` у `Promise.all`), на початку теж роблять `await connection()` (HANDOFF §5.2). `next/image` для фото — `unoptimized` (через наявний `CardImage`).

## Зміни в базі

### C1: `supabase/migrations/20261210000000_catalog_cards.sql` (ескіз; фінальний SQL пише developer)

```sql
-- Етап C1 (фідбек №1, п. 6): cards = спільний каталог карток; collection_items = особисті записи колекції.
-- Виконується вручну в SQL Editor ОДНИМ запуском (весь скрипт — одна транзакція). Ідемпотентна.
-- Сумісність: старий код застосунку (до деплою C1) працює й після цієї міграції — див. розділ «Порядок розгортання».

-- ===== 0. Семантика cards =====
comment on column public.cards.owner_id is 'Етап C: автор картки каталогу (редагує/видаляє лише він)';
comment on column public.cards.quantity is 'DEPRECATED (етап C): перенесено в collection_items, видаляється в C1b';
comment on column public.cards.note     is 'DEPRECATED (етап C): перенесено в collection_items, видаляється в C1b';

-- ===== 1. Записи колекції =====
create table if not exists public.collection_items (
  user_id    uuid not null default auth.uid(),
  card_id    uuid not null,
  status     text not null default 'have',
  quantity   smallint not null default 1,
  note       text,
  added_at   timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint collection_items_pkey primary key (user_id, card_id),
  constraint collection_items_user_fkey foreign key (user_id) references public.profiles(id) on delete cascade,
  constraint collection_items_card_fkey foreign key (card_id) references public.cards(id)    on delete cascade,
  constraint collection_items_status_check   check (status in ('have', 'shipping', 'wishlist')),
  constraint collection_items_quantity_check check (quantity between 1 and 99),
  constraint collection_items_note_check     check (note is null or char_length(note) between 1 and 500)
);
create index if not exists collection_items_user_added_idx on public.collection_items (user_id, added_at desc);
create index if not exists collection_items_card_id_idx    on public.collection_items (card_id); -- «хто має», каскад

drop trigger if exists collection_items_set_updated_at on public.collection_items;
create trigger collection_items_set_updated_at before update on public.collection_items
  for each row execute function public.set_updated_at();

-- wishlist -> have/shipping: картка «щойно додана» (для «Останніх доданих»)
create or replace function public.collection_items_status_added()
returns trigger language plpgsql set search_path = '' as $$
begin
  if old.status = 'wishlist' and new.status <> 'wishlist' then new.added_at := now(); end if;
  return new;
end $$;
revoke execute on function public.collection_items_status_added() from public, anon, authenticated;
drop trigger if exists collection_items_status_bu on public.collection_items;
create trigger collection_items_status_bu before update of status on public.collection_items
  for each row execute function public.collection_items_status_added();

-- ===== 2. RLS =====
alter table public.collection_items enable row level security;
drop policy if exists "collection_items_select_allowed" on public.collection_items;
create policy "collection_items_select_allowed" on public.collection_items
  for select to authenticated using ((select public.is_allowed()));
drop policy if exists "collection_items_insert_own" on public.collection_items;
create policy "collection_items_insert_own" on public.collection_items
  for insert to authenticated
  with check (user_id = (select auth.uid()) and (select public.is_allowed()));
drop policy if exists "collection_items_update_own" on public.collection_items;
create policy "collection_items_update_own" on public.collection_items
  for update to authenticated
  using      (user_id = (select auth.uid()) and (select public.is_allowed()))
  with check (user_id = (select auth.uid()) and (select public.is_allowed()));
drop policy if exists "collection_items_delete_own" on public.collection_items;
create policy "collection_items_delete_own" on public.collection_items
  for delete to authenticated
  using (user_id = (select auth.uid()) and (select public.is_allowed()));

-- ===== 3. Права (нічого автоматично; revoke all прибирає TRUNCATE/REFERENCES/TRIGGER) =====
revoke all on public.collection_items from anon, authenticated;
grant select, delete on public.collection_items to authenticated;
grant insert (card_id, status, quantity, note) on public.collection_items to authenticated; -- user_id = default auth.uid()
grant update (status, quantity, note)          on public.collection_items to authenticated; -- card_id/user_id незмінні

-- ===== 4. Картку каталогу не можна видалити, якщо її має хтось інший =====
-- BEFORE DELETE спрацьовує до FK-каскаду, тож бачить усі записи. Власний запис автора видаляє каскад.
-- invoker: читає collection_items під RLS select (читання дозволене всім з білого списку).
create or replace function public.cards_delete_guard()
returns trigger language plpgsql set search_path = '' as $$
begin
  if exists (select 1 from public.collection_items i
             where i.card_id = old.id and i.user_id is distinct from (select auth.uid())) then
    raise exception 'kyo:card_in_use' using errcode = '23514';
  end if;
  return old;
end $$;
revoke execute on function public.cards_delete_guard() from public, anon, authenticated;
drop trigger if exists cards_delete_guard_bd on public.cards;
create trigger cards_delete_guard_bd before delete on public.cards
  for each row execute function public.cards_delete_guard();

-- ===== 5. Перенесення даних (лише один раз: поки таблиця порожня) =====
-- Кожна наявна картка -> запис колекції її власника зі статусом 'have'; quantity/note/дати переносяться.
-- Злиття дублікатів немає (рішення користувача). Справжні й [seed] картки переносяться однаково.
do $$
begin
  if not exists (select 1 from public.collection_items) then
    insert into public.collection_items (user_id, card_id, status, quantity, note, added_at, updated_at)
    select c.owner_id, c.id, 'have', c.quantity, c.note, c.created_at, c.updated_at
    from public.cards c
    on conflict (user_id, card_id) do nothing;
  end if;
end $$;

-- ===== 6. Нові RPC (security invoker; одна транзакція) =====
-- Створює картку каталогу (+ теги) і, якщо p_status не null, одразу запис у колекції викликача.
create or replace function public.create_catalog_card(
  p_group_id uuid, p_member_id uuid, p_album_id uuid,
  p_caption text, p_image_path text, p_tag_ids uuid[],
  p_status text, p_quantity smallint, p_note text
) returns uuid language plpgsql security invoker set search_path = '' as $$
declare v_tags uuid[] := coalesce(p_tag_ids, '{}'); v_id uuid;
begin
  if cardinality(v_tags) > 20 or exists (select 1 from unnest(v_tags) t where t is null) then
    raise exception 'invalid tags' using errcode = '23514';
  end if;
  insert into public.cards (group_id, member_id, album_id, caption, image_path)
  values (p_group_id, p_member_id, p_album_id, p_caption, p_image_path)
  returning id into v_id;
  insert into public.card_tags (card_id, tag_id) select distinct v_id, t from unnest(v_tags) t;
  if p_status is not null then
    insert into public.collection_items (card_id, status, quantity, note)
    values (v_id, p_status, coalesce(p_quantity, 1), p_note);   -- CHECK перевіряє status/quantity/note
  end if;
  return v_id;
end $$;
-- revoke execute ... from public, anon; grant execute ... to authenticated (повна сигнатура)

-- Оновлює лише поля каталогу (автор). Повертає СТАРИЙ image_path (сервер прибирає старий файл).
create or replace function public.update_catalog_card(
  p_id uuid, p_group_id uuid, p_member_id uuid, p_album_id uuid,
  p_caption text, p_image_path text, p_tag_ids uuid[]
) returns text language plpgsql security invoker set search_path = '' as $$
-- як нинішній update_card, але без quantity/note:
--   select image_path ... where id = p_id and owner_id = (select auth.uid()) for update; not found -> 42501
--   update public.cards set group_id, member_id, album_id, caption, image_path where id = p_id;
--   синхронізація card_tags (delete <> all + insert on conflict do nothing)
$$;
-- revoke/grant як вище

-- ===== 7. Тимчасова сумісність зі СТАРИМ кодом (вікно між міграцією й деплоєм). Видаляються в C1b. =====
-- Ті самі сигнатури, що в міграції 04, тож старі server actions працюють без змін.
create or replace function public.create_card(
  p_group_id uuid, p_member_id uuid, p_album_id uuid,
  p_caption text, p_image_path text, p_quantity smallint, p_note text, p_tag_ids uuid[]
) returns uuid language plpgsql security invoker set search_path = '' as $$
begin
  return public.create_catalog_card(p_group_id, p_member_id, p_album_id, p_caption, p_image_path,
                                    p_tag_ids, 'have', p_quantity, p_note);
end $$;

create or replace function public.update_card(
  p_id uuid, p_group_id uuid, p_member_id uuid, p_album_id uuid,
  p_caption text, p_image_path text, p_quantity smallint, p_note text, p_tag_ids uuid[]
) returns text language plpgsql security invoker set search_path = '' as $$
declare v_old text;
begin
  v_old := public.update_catalog_card(p_id, p_group_id, p_member_id, p_album_id, p_caption, p_image_path, p_tag_ids);
  update public.collection_items set quantity = p_quantity, note = p_note
   where card_id = p_id and user_id = (select auth.uid());
  return v_old;
end $$;
-- права на create_card/update_card вже видані міграцією 04 і не змінюються

-- ===== 8. Views (колонки старих view лише ДОПИСУЄМО в кінець; назви/типи/порядок незмінні) =====
-- collection_cards: та сама форма, джерело = collection_items + cards.
--   id = cards.id (URL /cards/<id> не змінюється), owner_id = ci.user_id, quantity = ci.quantity,
--   created_at = ci.added_at. Нові колонки в кінці: status, created_by (= c.owner_id), card_created_at.
create or replace view public.collection_cards with (security_invoker = true) as
select c.id, ci.user_id as owner_id, c.group_id, c.member_id, c.album_id,
       c.caption collate "uk-x-icu" as caption, c.image_path, ci.quantity, ci.added_at as created_at,
       g.name collate "uk-x-icu" as group_name, m.name collate "uk-x-icu" as member_name,
       array(select ct.tag_id from public.card_tags ct where ct.card_id = c.id) as tag_ids,
       a.title collate "uk-x-icu" as album_title, g.kind as group_kind,
       ci.status, c.owner_id as created_by, c.created_at as card_created_at
from public.collection_items ci
join public.cards c   on c.id = ci.card_id
join public.groups g  on g.id = c.group_id
left join public.members m on m.id = c.member_id
left join public.albums  a on a.id = c.album_id;

-- collection_facets: ті самі 3 гілки union, джерело collection_items ci join cards c, owner_id = ci.user_id;
--   у кінець кожної гілки + ci.status (застосунок фільтрує статуси й дедуплікує за item_id).

-- Статистика: ТА САМА форма, джерело collection_items + cards, фільтр ci.status <> 'wishlist' (питання 1):
--   collection_album_stats  (owner_id = ci.user_id, cards = count(*), copies = sum(ci.quantity))
--   collection_member_stats (те саме)
--   profile_card_counts: left join public.collection_items ci on ci.user_id = p.id and ci.status <> 'wishlist';
--                        cards = count(ci.card_id), copies = coalesce(sum(ci.quantity), 0)

-- Нові view каталогу:
create or replace view public.catalog_cards with (security_invoker = true) as
select c.id, c.owner_id as created_by, c.group_id, c.member_id, c.album_id,
       c.caption collate "uk-x-icu" as caption, c.image_path, c.created_at,
       g.name collate "uk-x-icu" as group_name, m.name collate "uk-x-icu" as member_name,
       array(select ct.tag_id from public.card_tags ct where ct.card_id = c.id) as tag_ids,
       a.title collate "uk-x-icu" as album_title, g.kind as group_kind,
       (select count(*) from public.collection_items i
         where i.card_id = c.id and i.status <> 'wishlist')::int as holders
from public.cards c
join public.groups g on g.id = c.group_id
left join public.members m on m.id = c.member_id
left join public.albums  a on a.id = c.album_id;

-- catalog_facets: як collection_facets, але з public.cards і без owner_id/status
--   (kind, group_id, item_id, name, year, release_date).

-- Права для КОЖНОГО view (collection_cards, collection_facets, collection_album_stats, collection_member_stats,
-- profile_card_counts, catalog_cards, catalog_facets):
--   revoke all on public.<view> from public, anon, authenticated; grant select on public.<view> to authenticated;

notify pgrst, 'reload schema';
```

Примітки до SQL:
- `create or replace view` дозволяє змінити джерело (`FROM`), якщо назви, типи й порядок наявних колонок ті самі, а нові колонки дописано в кінець. `ci.quantity` — smallint, як і `c.quantity`, а `ci.added_at` — timestamptz, як `c.created_at`. Developer перевіряє типи колонок до і після через `\d+` / `information_schema.columns`.
- Повторний запуск C1 безпечний. Таблиця, тригери, політики, функції й view перезаписуються ідентично, а перенесення даних пропускається, бо таблиця вже не порожня. Після C1b файл C1 **не запускати** повторно, бо він відновив би прокладки `create_card`/`update_card`. Це звичайне правило: міграції застосовуються по порядку.
- `cards_delete_guard` з `auth.uid() = null` (SQL Editor, роль postgres) блокує видалення картки, якщо в неї є будь-який запис. Тому dev-скрипти прибирання спершу видаляють записи `collection_items` (див. «Зміни коду»).
- Видалення профілю каскадно видаляє картки його авторства, а guard заблокує це, якщо такі картки є в чужих колекціях. Профілі зараз ніхто не видаляє. Це відомий компроміс (див. «Ризики»).
- Definer-тригери соло (`groups_solo_before_update` / `_after_update`) не змінюються. `cards.owner_id` у них тепер означає «картки каталогу авторства викликача». Поведінка `group → solo` (проставити учасницю у **свої** картки «вся група», а за наявності **чужих** — відмова) для каталогу коректна.

### C1b: `supabase/migrations/20261211000000_catalog_cards_cleanup.sql`
```sql
-- Етап C1b: прибирання після деплою C1. Ідемпотентна. Застосовувати ЛИШЕ після того, як код C1 на проді.
drop function if exists public.update_card(uuid, uuid, uuid, uuid, text, text, smallint, text, uuid[]);
drop function if exists public.create_card(uuid, uuid, uuid, text, text, smallint, text, uuid[]);
alter table public.cards drop column if exists quantity;   -- column grants зникають разом із колонкою
alter table public.cards drop column if exists note;
notify pgrst, 'reload schema';
```
Перед запуском перевірити, що жоден view не залежить від цих колонок: `select * from information_schema.view_column_usage where table_name = 'cards' and column_name in ('quantity','note');` має повернути 0 рядків. Інакше `drop column` відмовить, і це правильно.

## Порядок розгортання (вікно простою = 0)
1. **Перед міграцією** (SQL Editor) зберегти знімок для звірки:
   `select owner_id, count(*), sum(quantity), count(note) from public.cards group by 1;`
   `select owner_id, group_id, album_id, cards, copies from public.collection_album_stats order by 1,2,3;`
2. **Застосувати C1** одним запуском. Старий живий код далі працює:
   - читання колекції, статистики, лічильників — через view тієї самої форми (усі записи зараз `have`);
   - `/cards/[id]` (старий `getCard`) читає `cards.quantity/note`. Колонки ще існують, значення актуальні на момент перенесення;
   - створення й редагування йдуть через прокладки `create_card` / `update_card`, що пишуть і в каталог, і в запис колекції;
   - видалення (`delete from cards`) працює: власний запис видаляє каскад, чужих записів ще немає.
3. **Звірка** (див. «SQL-перевірки», блок «Після перенесення»): кількості й суми збігаються зі знімком.
4. **Задеплоїти код C1** (`git push origin main`, Vercel ~2 хв) і перевірити живий сайт.
5. **Застосувати C1b.** Новий код не використовує прокладки й колонки, тож ризику немає.
6. **C2** — лише код, без міграції. Деплоїться, коли готовий.

Відкат C1 до деплою коду: дані в `cards` не змінювались, тож достатньо `drop` нових view/таблиці й повернути view з міграції 09. Скрипт відкату developer тримає під рукою (не комітити як міграцію).

## Зміни коду по файлах

### C1 — створити
| Файл | Призначення |
|---|---|
| `supabase/migrations/20261210000000_catalog_cards.sql` | міграція C1 |
| `supabase/migrations/20261211000000_catalog_cards_cleanup.sql` | міграція C1b |
| `src/lib/collection/status.ts` | чисті функції: `COLLECTION_STATUSES = ['have','shipping','wishlist'] as const`, `type CollectionStatus`, `STATUS_LABELS` («В наявності», «В дорозі», «Wishlist»), `isCollectionStatus(v)`, `COUNTED_STATUSES = ['have','shipping']` (один рядок узгоджено з SQL-фільтром view), `type StatusFilter = 'owned' \| CollectionStatus` (`'owned'` = have+shipping), `statusFilterValues(f): CollectionStatus[]` |
| `src/lib/collection/status.test.ts` | тести |
| `src/lib/collection/item-validation.ts` | `validateCollectionItemInput({ status, quantity, note })`: статус зі списку; для `wishlist` кількість завжди 1 (поле ігнорується); нотатка — правила, перенесені з `cards/validation.ts`. `itemRawFromFormData(fd)` |
| `src/lib/collection/item-validation.test.ts` | тести |
| `src/lib/collection/item-queries.ts` | `server-only`: `getMyItem(cardId, userId)`; `listCardHolders(cardId)` → `collection_items.select('user_id, status, quantity, user:profiles!collection_items_user_fkey(id, username, display_name, avatar_url)')` (чужі нотатки не тягнемо); `listMyStatuses(userId, cardIds)` → `Map<cardId, status>` (для каталогу в C2). Кожна функція спершу `await connection()` |
| `src/app/(app)/cards/collection-actions.ts` | `'use server'`: `addToCollection(prev, fd)` (`cardId`, `status`, `quantity?`, `note?` → `insert`; 23505 → «Картка вже у вашій колекції»; 23503 `collection_items_card_fkey` → «Картку видалено з каталогу»), `updateCollectionItem(prev, fd)` (`update … .eq('user_id', user.id).eq('card_id', id).select('card_id')`; 0 рядків → `NOT_FOUND_OR_FORBIDDEN`), `removeFromCollection(prev, fd)` (`delete` так само). Скрізь `requireUser` → `isUuid` → валідація → `revalidatePath("/", "layout")` |
| `src/app/(app)/cards/[id]/my-item-panel.tsx` | `'use client'`. Якщо запису немає — `AddToCollection` (див. нижче). Якщо є — бейдж статусу, кількість і нотатка; «Змінити» відкриває інлайн-форму (select статусу, кількість ховається при `wishlist`, нотатка); «Прибрати з колекції» з `window.confirm` |
| `src/components/collection/add-to-collection.tsx` | `'use client'`, компактний: select статусу (дефолт «В наявності») + кнопка «Додати в колекцію» → `addToCollection`. Пропи: `cardId`, `compact?` (для плиток каталогу в C2). Після успіху показує бейдж статусу |
| `src/components/collection/status-badge.tsx` | бейдж статусу. `have` у колекції не показується (шум), `shipping` / `wishlist` — кольорові мітки на плитці |
| `src/components/collection/status-tabs.tsx` | серверний: посилання-таби «Мої (в наявності + в дорозі) · В наявності · В дорозі · Wishlist» через `buildCollectionHref`, `aria-current` |
| `src/app/(app)/cards/[id]/card-holders.tsx` | серверний: «Є в колекції» — аватари й імена з бейджем статусу (і `×N`), посилання на профіль. Власний рядок показується як «Ви» |

### C1 — змінити
| Файл | Зміна |
|---|---|
| `src/lib/types/card.ts` | `CardRow` прибирає `quantity`, `note`, `owner_id` → `created_by`. `CardDetail.owner` → `author`. Новий `CollectionItem = { user_id, card_id, status, quantity, note, added_at, updated_at }`. `CardListItem` += `status: CollectionStatus \| null` (у колекції — статус власника колекції, у каталозі — мій або null) |
| `src/lib/cards/validation.ts` | `validateCardInput` → лише поля каталогу (caption, group, member, album, tags, image). `quantity`/`note` прибрати з `CardRawInput` / `CardInput` / `CardField`. Новий `validateNewCardInput` = каталог + опційний запис колекції (`addStatus: '' \| CollectionStatus`, де `''` означає «не додавати»; кількість і нотатка — через `validateCollectionItemInput`) |
| `src/lib/cards/validation*.test.ts`, `crlf.test.ts` | прибрати кейси quantity/note (перенести в `item-validation.test.ts`), додати кейси `addStatus` |
| `src/lib/cards/errors.ts` | `kyo:card_in_use` (23514 з message) → «Цю картку мають у колекціях інші — видалити її не можна. Можна прибрати її зі своєї колекції». 23505 `collection_items_pkey` → «Картка вже у вашій колекції». FK `collection_items_card_fkey` → «Картку видалено з каталогу». Решта без змін |
| `src/lib/cards/errors*.test.ts` | нові кейси |
| `src/lib/cards/queries.ts` | `getCard`: select без `quantity, note`, `owner:` → `author:profiles!cards_owner_fkey(...)` (FK-ім'я не змінюється), `owner_id` у select лишається, мапиться в `created_by` |
| `src/app/(app)/cards/actions.ts` | `createCard` → RPC `create_catalog_card` (+ `p_status/p_quantity/p_note` з `validateNewCardInput`), redirect на `/cards/<id>`. `updateCard` → `update_catalog_card` без quantity/note. `deleteCard`: помилка `kyo:card_in_use` через мапер. Решта як є (прибирання файлу автором, `revalidateAll`) |
| `src/app/(app)/cards/card-form.tsx` | режим `create`: замість полів «Кількість»/«Нотатка» — fieldset «Додати собі в колекцію»: радіо «В наявності» (дефолт) / «В дорозі» / «Wishlist» / «Не додавати». Кількість (ховається при Wishlist / «Не додавати») і нотатка. Режим `edit` (автор): лише поля каталогу. Підпис «Підпис» → «Назва версії» з підказкою «напр. „Ver. A“, „POB Soundwave“». Попередження про схожі картки — у C2 |
| `src/app/(app)/cards/[id]/card-detail-content.tsx` | структура: фото + «Картка каталогу» (гурт, учасниця, альбом, теги, автор, дата в каталозі) + `MyItemPanel` + `CardHolders`. Автору — `CardOwnerPanel` (редагування й видалення картки каталогу). Прибрати «Кількість/Нотатка» з каталожного блоку. Посилання гурту веде на `/cards?group=…` (моя колекція). Кнопка «назад»: за `?from=<username>` (через `parseUsernameSegment`) — «← До колекції <ім'я>», інакше «← До моїх карток». `Promise.all([getCard, getMyItem, listCardHolders, …каталоги для автора])` |
| `src/app/(app)/cards/[id]/card-owner-panel.tsx` | перейменувати → `card-author-panel.tsx`. Confirm видалення: «Видалити картку з каталогу? Вона зникне і з вашої колекції. Фото теж буде видалено». Текст помилки `card_in_use` показується як є |
| `src/app/(app)/cards/[id]/page.tsx` | прокинути `searchParams` (для `from`) |
| `src/lib/collection/params.ts` | `CollectionFilters.status: StatusFilter` (дефолт `'owned'`, питання 2). Параметр URL `status=have\|shipping\|wishlist` (`owned` у URL не пишемо). Оновити `parseCollectionParams`, `buildCollectionHref`, `filtersFromFormData` (з hidden-поля `status`, щоб submit фільтрів не скидав таб), `hasActiveFilters` (таб — не «активний фільтр», чипів для нього немає) |
| `src/lib/collection/params*.test.ts`, `filter-injection.test.ts` | кейси `status`: невідоме значення → `owned`; round-trip; зміна табу скидає `page` |
| `src/lib/collection/queries.ts` | `COLUMNS` += `status`; `applyFilters` += `.in('status', statusFilterValues(f.status))`; `toCardListItem` + `status`. `listRecentCards` → `.in('status', COUNTED_STATUSES)`. `listCollectionFacets(ownerId, groupId, statuses)` → `.in('status', …)` + дедуплікація за `item_id` (Map), бо view тепер дає рядок на статус |
| `src/components/collection/collection-view.tsx` | `StatusTabs` над сіткою. Порожні стани з урахуванням табу («У Wishlist поки порожньо»). Плиткам передати `from` для чужої колекції |
| `src/components/collection/collection-filters.tsx` | hidden `status` у формі |
| `src/components/collection/card-tile.tsx` | `StatusBadge` у кутку (shipping/wishlist); `×N` лише якщо не wishlist; проп `fromUsername?` → `?from=` у href |
| `src/components/collection/collection-grid.tsx` | прокинути `fromUsername?` |
| `src/app/(app)/u/[username]/collection/user-collection-content.tsx` | `fromUsername` у `CollectionView` |
| `src/components/stats/profile-view.tsx`, `group-stats-view.tsx` | лише тексти лічильника, якщо треба («у колекції»). Дані вже фільтрує view |
| `src/app/(app)/cards/page.tsx` | заголовок «Моя колекція» (кнопка «Додати картку» лишається на `/cards/new` до C2) |
| `supabase/dev/seed_collection.sql`, `seed_stats.sql` | після кожного `insert into cards` додати `insert into collection_items (user_id, card_id, status, quantity, added_at)` (status `'have'`; для перевірки статусів кілька карток seed_collection — `shipping` / `wishlist`). `quantity` у `cards` не вставляти (після C1b колонки немає). Перевірки «вже є» — через `collection_items` |
| `supabase/dev/cleanup_collection_seed.sql`, `cleanup_stats_seed.sql` | спершу `delete from collection_items` для `[seed]`-карток (усіх користувачів), потім `delete from cards` (інакше `kyo:card_in_use`) |
| `docs/plan.md` | модель даних: `cards` = каталог, + `collection_items`; «Відомі обмеження» + пункт про `owner_id` = автор |

Не чіпати в C1: `catalog/*` (керування гуртами), тригери соло, Storage-політики, `dal.ts`, `friends/queries.ts` (view тієї самої форми), `stats/queries.ts` і `slices.ts`.

### C2 — створити / змінити
| Файл | Зміна |
|---|---|
| `src/app/(app)/layout.tsx` | меню: «Колекція» (`/cards`), «Каталог» (`/catalog`), «Додати» (`/add`) |
| `next.config.ts` | `redirects()`: `{ source: '/cards/new', destination: '/add', permanent: false }` |
| `src/app/(app)/cards/new/*` | видалити (редирект). Усі посилання `/cards/new` (`cards/page.tsx`, `collection-view.tsx`, `user-collection-content.tsx`, `profile-view.tsx`, `group-stats-view.tsx`) → `/add` |
| `src/app/(app)/add/layout.tsx` | підменю-таби «Нова картка» (`/add`) · «Гурти, учасниці, альбоми, теги» (`/add/catalog`) |
| `src/app/(app)/add/page.tsx` + `add-card-content.tsx` | нинішній `new-card-content.tsx` (форма `CardForm mode="create"` + `SimilarCards`). Якщо гуртів немає, посилання на `/add/catalog` |
| `src/app/(app)/add/catalog/*` | **перенести** з `src/app/(app)/catalog/`: `catalog-content.tsx`, `create-form.tsx`, `item-row.tsx`, `image-uploader.tsx`, `kind-toggle.tsx`, `use-catalog-action.ts`, `actions.ts`. У них замінити `/catalog?group=` → `/add/catalog?group=`, `revalidatePath('/catalog')` → `revalidatePath('/add/catalog')`, `redirect('/catalog')` → `redirect('/add/catalog')`. `groups/[id]/not-found.tsx` → посилання на `/catalog` (перегляд) лишається коректним |
| `src/lib/catalog/similar.ts` | чисті: `normalizeCaption(s)` (NFKC, lower, згортання пробілів і `.`/`-`/`_`, без `[seed] `-префікса не чіпати), `captionSimilarity(a, b)` (exact → 1; contains → 0.7; спільні токени → Jaccard), `rankSimilarCards(candidates, caption)` → `{ exact: Card[], similar: Card[] }` (≤ 8) |
| `src/lib/catalog/similar.test.ts` | тести |
| `src/app/(app)/add/similar-cards.tsx` | `'use client'`. Коли вибрано гурт (а учасниця/альбом змінюються), із debounce 400 мс запит браузерним клієнтом до `catalog_cards`: `.eq('group_id')`, `member_id` / `album_id` через `.eq` або `.is(…, null)`, `.limit(50)`. Ранжування — `rankSimilarCards`. Показ: «Схожі картки вже є в каталозі» — мініатюри (`CardImage`), посилання на `/cards/<id>`, `AddToCollection compact`. Exact-збіг підсвічено: «Ймовірно, це та сама картка». Помилка запиту — тихо нічого не показуємо (це лише підказка) |
| `src/app/(app)/cards/card-form.tsx` | у режимі create рендерить `SimilarCards` під полями гурт/учасниця/альбом/назва (проп-слот, щоб форма не знала про запит) |
| `src/app/(app)/catalog/page.tsx` | заголовок «Каталог карток». `CatalogBrowse` у Suspense з `CollectionSkeleton` |
| `src/app/(app)/catalog/catalog-browse.tsx` | серверний: перевикористати `CollectionView` у режимі `source="catalog"` (див. нижче). Над сіткою кнопка «Додати картку» → `/add` |
| `src/components/collection/collection-view.tsx` | проп `source: { kind: 'collection'; ownerId; isOwner; ownerName? } \| { kind: 'catalog'; userId }`. Для catalog: без `StatusTabs`, без `dup` і сортування `qty`; після сторінки — `listMyStatuses(userId, ids)` → `item.status`; у плитці замість бейджа власника — «У колекції · <статус>» або `AddToCollection compact` |
| `src/lib/collection/queries.ts` | `listCatalog(f)` і `listCatalogFacets(groupId)` на view `catalog_cards` / `catalog_facets`. Спільний `applyFilters(query, ownerId \| null, f)`: без `owner_id` і `status` для каталогу |
| `src/lib/collection/params.ts`, `query-helpers.ts` | `SORT_OPTIONS_CATALOG` (без `qty`). `parseCollectionParams(raw, { mode })`: у режимі catalog `dup` і `status` ігноруються, `qty` → `new` |
| `src/components/collection/collection-filters.tsx`, `card-tile.tsx`, `collection-grid.tsx` | проп `mode`; у catalog — без чекбокса «дублікати» і без `qty` у сортуванні; плитка показує слот `action` (`AddToCollection`) поза `<Link>` (без вкладеної інтерактивності в посиланні) |
| `src/lib/collection/params*.test.ts`, `query-helpers.test.ts` | кейси режиму catalog |

## Кроки реалізації

### C1
1. [x] Отримати рішення за «Питаннями до користувача». Перечитати `node_modules/next/dist/docs/01-app/03-api-reference/04-functions/{revalidatePath,redirect,connection}.md`.
2. [~] Міграції C1 і C1b написано (+ `supabase/dev/rollback_catalog_cards_c1.sql`); НЕ застосовано (за домовленістю застосовує користувач: знімок → міграція → звірка).
3. [x] Чисті модулі з тестами: `collection/status.ts`, `collection/item-validation.ts`, розділення `cards/validation.ts`, `cards/errors.ts`, `collection/params.ts` (`status`). `npm run test`.
4. [x] Типи й запити: `types/card.ts`, `cards/queries.ts`, `collection/queries.ts`, `collection/item-queries.ts`.
5. [x] Server actions: `cards/actions.ts` (нові RPC), `cards/collection-actions.ts`.
6. [x] UI: `card-form.tsx` (fieldset «Додати собі в колекцію»), сторінка картки (`card-detail-content`, `card-author-panel`, `my-item-panel`, `card-holders`), `add-to-collection`, `status-badge`, `status-tabs`, `card-tile`, `collection-view`, `collection-filters`.
7. [x] Dev-скрипти seed/cleanup, `docs/plan.md`.
8. [x] `npm run lint`, `npm run test`, `npm run build`. Не має бути `blocking-prerender-current-time` і «uncached data outside Suspense».
9. [ ] Ручна перевірка (нижче). Коміт за командою → push → перевірка живого сайту → **застосувати C1b** → ще раз перевірити створення, редагування й видалення.

### C2
10. [x] `catalog/similar.ts` + тести.
11. [x] Перенести керування каталогом у `/add/catalog` (шляхи, revalidatePath, redirect). Створити `/add`, `add/layout.tsx`, `similar-cards.tsx`, редирект `/cards/new`, оновити посилання.
12. [x] Перегляд каталогу `/catalog`: режим `catalog` у `CollectionView`/фільтрах/плитках, `listCatalog`, `listCatalogFacets`, `listMyStatuses`.
13. [x] Меню в `layout.tsx`.
14. [~] lint/test/build зелені; ручна перевірка в браузері, коміт і push — за користувачем.

## Як перевірити

### Unit-тести (Vitest)
- `status.ts`: `isCollectionStatus` (`'have'` ok; `'HAVE'`, `''`, `'owned'` — ні); `statusFilterValues('owned')` = `['have','shipping']`; `COUNTED_STATUSES` не містить `wishlist`; кожен статус має мітку.
- `item-validation.ts`: валідні три статуси; невідомий статус → помилка; `wishlist` + `quantity: '5'` → 1; `have` + `'0'`, `'100'`, `'1.5'`, `'abc'` → помилка; нотатка `' '` → null, 501 символ → помилка, CRLF → LF.
- `validateCardInput` (каталог): старі кейси caption/group/member/album/tags/image без змін; поля quantity/note більше не впливають. `validateNewCardInput`: `addStatus: ''` → без запису; `'have'` + кількість 3 → запис; `'wishlist'` → кількість 1; некоректний `addStatus` → помилка.
- `cardErrorMessage`: `{ code: '23514', message: 'kyo:card_in_use' }` → текст про інших колекціонерів; `23505` + `collection_items_pkey` → «вже у вашій колекції»; `23503` + `collection_items_card_fkey` → «видалено з каталогу»; старі кейси не змінились.
- `params.ts`: `?status=wishlist` → `'wishlist'`; `?status=foo` → `'owned'`; `buildCollectionHref` не пише `status=owned`; зміна `status` скидає `page`; `filtersFromFormData` зберігає `status`; `hasActiveFilters` ігнорує таб. Ін'єкції (`filter-injection.test.ts`): `status=have,wishlist`, `status=have)` → `'owned'`.
- C2 `similar.ts`: `normalizeCaption(' Ver.A ') === normalizeCaption('ver a')`; `rankSimilarCards`: exact у `exact`, `«POB Soundwave»` vs `«Soundwave»` — у `similar` вище за інші; ліміт 8; порожній caption — усі кандидати за датою.
- C2 `params` у режимі catalog: `dup=1`, `sort=qty`, `status=wishlist` ігноруються.

### SQL-перевірки (SQL Editor; очікувані помилки — у `savepoint s; … rollback to s;`)
```sql
-- Права й RLS
select grantee, privilege_type from information_schema.role_table_grants
 where table_schema = 'public' and table_name = 'collection_items' and grantee in ('anon','authenticated','public');
 -- лише authenticated: SELECT, DELETE (без TRUNCATE/REFERENCES/TRIGGER)
select column_name, privilege_type from information_schema.column_privileges
 where table_name = 'collection_items' and grantee = 'authenticated' and privilege_type in ('INSERT','UPDATE');
 -- INSERT: card_id,status,quantity,note; UPDATE: status,quantity,note
select relname, relrowsecurity from pg_class where relname = 'collection_items';                -- true
select table_name, grantee, privilege_type from information_schema.role_table_grants
 where table_name in ('collection_cards','collection_facets','collection_album_stats','collection_member_stats',
                      'profile_card_counts','catalog_cards','catalog_facets') and grantee in ('anon','authenticated','public');
 -- лише authenticated SELECT
select c.relname, c.reloptions from pg_class c where c.relname in ('collection_cards','catalog_cards','catalog_facets',
 'collection_facets','collection_album_stats','collection_member_stats','profile_card_counts');  -- security_invoker=true

-- Після перенесення (порівняти зі знімком «до»)
select user_id, count(*), sum(quantity), count(note) from public.collection_items group by 1;   -- = знімок cards
select count(*) from public.cards c where not exists (select 1 from public.collection_items i
  where i.card_id = c.id and i.user_id = c.owner_id);                                           -- 0
select count(*) from public.collection_items where status <> 'have';                            -- 0
select owner_id, group_id, album_id, cards, copies from public.collection_album_stats order by 1,2,3; -- = знімок
select count(*) from public.cards where caption like '[seed] %';                                -- як до міграції

-- Поведінка (begin … rollback)
begin;
set local role authenticated;
set local request.jwt.claims = '{"sub":"<uid_A>","email":"<email_A>","role":"authenticated"}';
select public.create_catalog_card('<G>', null, null, '[seed] C test', '<uid_A>/00000000-0000-4000-8000-0000000000c1.webp',
                                  '{}', 'wishlist', 5::smallint, null);                         -- X; запис wishlist, quantity 5 (CHECK ok)
select public.create_catalog_card('<G>', null, null, '[seed] C bad', '<uid_A>/00000000-0000-4000-8000-0000000000c2.webp',
                                  '{}', 'sold', 1::smallint, null);                             -- 23514 status_check, картки немає
select count(*) from public.profile_card_counts where id = '<uid_A>';                          -- wishlist X не додав до cards
update public.collection_items set status = 'have' where card_id = '<X>' returning added_at;    -- added_at = now()
insert into public.collection_items (card_id) values ('<X>');                                   -- 23505 pkey
-- інший користувач
set local request.jwt.claims = '{"sub":"<uid_B>","email":"<email_B>","role":"authenticated"}';
insert into public.collection_items (card_id, status) values ('<X>', 'shipping');               -- ok (своя колекція, чужа картка)
insert into public.collection_items (user_id, card_id) values ('<uid_A>', '<X>');               -- 42501 (немає column grant user_id)
update public.collection_items set quantity = 9 where user_id = '<uid_A>' returning 1;          -- 0 рядків
update public.cards set caption = 'hack' where id = '<X>' returning 1;                          -- 0 рядків (не автор)
select public.update_catalog_card('<X>', '<G>', null, null, 'hack', '<uid_B>/…c3.webp', '{}');  -- 42501
delete from public.cards where id = '<X>' returning 1;                                          -- 0 рядків (RLS)
-- автор не може видалити, бо B має картку
set local request.jwt.claims = '{"sub":"<uid_A>","email":"<email_A>","role":"authenticated"}';
delete from public.cards where id = '<X>';                                                      -- 23514 kyo:card_in_use
set local request.jwt.claims = '{"sub":"<uid_B>","email":"<email_B>","role":"authenticated"}';
delete from public.collection_items where card_id = '<X>';                                      -- ok
set local request.jwt.claims = '{"sub":"<uid_A>","email":"<email_A>","role":"authenticated"}';
delete from public.cards where id = '<X>' returning id;                                         -- ok, запис A зник каскадом
-- сумісність зі старим кодом (лише до C1b)
select public.create_card('<G>', null, null, '[seed] C old', '<uid_A>/…c4.webp', 2::smallint, 'n', '{}'); -- картка + запис have ×2
select status, quantity, note from public.collection_items where card_id = '<id з рядка вище>';           -- have, 2, n
-- соло-тригер на каталозі працює як раніше
select public.create_catalog_card('<SOLO>', null, null, '[seed] C solo', '<uid_A>/…c5.webp', '{}', null, null, null);
select member_id from public.cards where caption = '[seed] C solo';                            -- = учасниця соло; запису колекції немає
rollback;
```
Після C1b: `select proname from pg_proc where proname in ('create_card','update_card');` → 0. `\d public.cards` без `quantity` і `note`. `select * from public.collection_cards limit 1;` працює.

### Браузер (`npm run dev`, http://localhost:3000), тестові дані `[seed] …`; справжні картки не змінювати
**C1**
1. Одразу після міграції, ще на **старому** коді: `/cards`, профіль, сторінка гурту, бокова панель показують ті самі числа, що й до міграції. Створення, редагування й видалення тестової картки працюють.
2. Новий код: `/cards` — таб «Мої» показує все, що було, і «Знайдено N» = як до міграції. Таби «В дорозі» / «Wishlist» порожні з дружнім текстом.
3. `/cards/new`: картка з «Додати собі: В дорозі», кількість 2 → сторінка картки показує блок «Моя колекція: В дорозі ×2». У `/cards` таб «В дорозі» її містить, на плитці бейдж «В дорозі». Лічильник профілю +1.
4. Нова картка з «Wishlist» → таб «Wishlist». Лічильники профілю й панелі друзів, діаграми й «Останні додані» **не** змінились. Змінити статус на «В наявності» → картка першою в «Останніх доданих», лічильник +1.
5. Нова картка з «Не додавати» → сторінка картки має кнопку «Додати в колекцію», у колекції картки немає.
6. Мій запис: змінити кількість і нотатку → збережено. «Прибрати з колекції» → картка зникла з `/cards`, але сторінка картки відкривається (вона в каталозі).
7. Другий акаунт: відкрити картку друга з його колекції (`?from=` → «← До колекції …»). «Додати в колекцію» → «В наявності». У блоці «Є в колекції» обидва користувачі. Кнопок «Редагувати» і «Видалити» картки каталогу немає.
8. Автор пробує видалити цю картку → «Цю картку мають у колекціях інші…» (`window.confirm = () => true` перед кліком у Chrome-автоматизації, HANDOFF §5.7). Після того як друг її прибрав — видалення успішне, файл у Storage зник.
9. Автор змінює фото/назву → друг бачить зміни у своїй колекції. Старий файл видалено.
10. Соло-виконавець: нова картка соло — учасниця підставляється, як і раніше.
11. Немає червоного індикатора «1 issue»; вузьке вікно (~375px): таби статусів переносяться, блок «Є в колекції» не розпирає сторінку.
12. Після C1b: ще раз пункти 3, 6, 8 на живому сайті.

**C2**
13. Меню «Колекція / Каталог / Додати». `/cards/new` → редирект на `/add`.
14. `/catalog`: усі картки каталогу обох користувачів, фільтри гурт/учасниця/альбом/теги/пошук працюють. Сортування без «Найбільше копій», немає чекбокса «дублікати». На плитках моїх карток «У колекції · …», на решті «Додати в колекцію» → після додавання бейдж і картка в `/cards`.
15. `/add`: вибрати гурт і учасницю, де вже є картки → блок «Схожі картки вже є» з мініатюрами. Ввести точну назву наявної → «Ймовірно, це та сама картка». «Додати в колекцію» зі схожої картки працює без створення нової.
16. `/add/catalog`: створення гурту, соло, альбому, учасниці, тегу, обкладинок працює як раніше. Після видалення гурту — повернення на `/add/catalog`.
17. Прибрати тестові записи `[seed] …` скриптами cleanup.

## Ризики
- **Сумісність вікна деплою.** Тримається на прокладках `create_card`/`update_card` і на тому, що view зберігають форму. Якщо developer змінить порядок або тип старих колонок view, старий код впаде, а `create or replace view` відмовить. Перевірка: `information_schema.columns` до і після.
- **C1b зарано.** Якщо C1b застосувати до деплою коду C1, старий `getCard` (читає `cards.quantity`) і старі RPC впадуть. У «Порядку розгортання» C1b явно йде після перевірки живого сайту.
- **Повторний запуск C1 після C1b** відновив би прокладки (без колонок вони падають при виклику). Міграції застосовуються лише по порядку; про це є коментар у файлі.
- **Перенесення даних** виконується один раз, бо guard — порожня таблиця. Якщо міграція впаде посеред, транзакція відкотиться повністю. Звірка зі знімком обов'язкова.
- **Автор змінює спільну картку.** Нове фото чи назва змінюють картку в усіх колекціях. Це рішення користувача («редагує лише автор»). Кнопка «Редагувати» показує підказку «Зміни побачать усі, хто має цю картку», якщо `holders > 1`.
- **`cards.owner_id` означає «автор».** Ім'я колонки історичне, тому коментар на колонці й `created_by` у view. Перейменування можливе окремою міграцією пізніше (потрібно переписати 2 функції соло, 2 RPC, FK-ім'я й `getCard`).
- **Видалення профілю** каскадно видаляє картки автора і буде заблоковане guard-ом, якщо картки є в чужих колекціях. Зараз профілі не видаляються. Якщо знадобиться, змінимо FK на `set null` з передачею авторства.
- **Публічний bucket `cards`** — без змін. Фото картки каталогу бачать усі, як і раніше.
- **Дублікати** без жорсткого обмеження можливі, якщо двоє одночасно створять ту саму картку або проігнорують попередження. Кнопку «об'єднати» користувач не просив, тож дубль автор видаляє вручну.
- **Продуктивність.** `catalog_cards.holders` — корельований підзапит. Для сотень карток це дрібниця; на тисячах можна винести в агрегат.

## Рішення користувача (2026-12-02) — мають пріоритет над текстом плану вище
1. **Діаграми, лічильник карток у профілі, «Останні додані» (і статистика групи) рахують ЛИШЕ «В наявності» ('have').** «В дорозі» і Wishlist не рахуються. (Відхилення від рекомендації B — виправити view статистики/лічильників і `listRecentCards` відповідно.)
2. **`/cards` за замовчуванням — «Мої» (have + shipping) + таби «В наявності» / «В дорозі» / «Wishlist»** (варіант A). Так само для колекцій друзів.
3. **Видалення картки, яку мають інші, — заборонено** (`kyo:card_in_use`); автор може лише прибрати її зі своєї колекції (варіант A).
4. **Дублікати — лише м'яке попередження** зі схожими картками й кнопкою «Додати цю собі»; жорсткої заборони немає (варіант A).
5. **Керування гуртами/альбомами/тегами після C2 — у вкладці «Додати», таб `/add/catalog`** (варіант A; відповідає фідбеку п. 7).

-- Етап C1 (фідбек №1, п. 6): cards = спільний каталог карток; collection_items = особисті записи колекції.
-- Виконується вручну в SQL Editor ОДНИМ запуском (кілька команд в одному запиті = одна транзакція; будь-яка помилка
-- відкочує все). Ідемпотентна. ПЕРЕД запуском зробіть знімок даних (див. docs/features/08-catalog-cards.md).
--
-- Сумісність: старий код застосунку (до деплою C1) працює й після цієї міграції:
--   * view зберігають назви/типи/порядок наявних колонок (нові колонки лише в кінці);
--   * create_card / update_card лишаються (тимчасові «прокладки», видаляє C1b);
--   * cards.quantity / cards.note лишаються й підтримуються прокладками в актуальному стані (їх читає старий getCard).
-- Не запускати повторно ПІСЛЯ міграції C1b (20261211…): вона відновила б прокладки без колонок.
--
-- Рішення користувача (2026-12-02): діаграми, лічильники профілю/друзів, «Останні додані» й статистика групи
-- рахують ЛИШЕ status = 'have' (не 'shipping', не 'wishlist').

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

-- Картка «щойно потрапила в колекцію» (для «Останніх доданих» і сортування «нові»): коли статус
-- піднімається вгору (wishlist -> shipping/have, shipping -> have), added_at = now().
create or replace function public.collection_items_status_added()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.status is distinct from old.status
     and old.status <> 'have' and new.status <> 'wishlist' then
    new.added_at := now();
  end if;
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
-- Увага: при auth.uid() = null (SQL Editor, роль postgres) заблокує видалення картки з будь-яким записом.
-- Каскад від видалення профілю (FK cards_owner_fkey on delete cascade) guard пропускає: видалення cards іде
-- всередині RI-тригера profiles, тому pg_trigger_depth() > 1 (пряме видалення автором: глибина 1).
create or replace function public.cards_delete_guard()
returns trigger language plpgsql set search_path = '' as $$
begin
  if pg_trigger_depth() > 1 then
    return old;
  end if;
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

-- ===== 5. Перенесення даних (один раз: ознака — службовий коментар на collection_items) =====
-- Кожна наявна картка -> запис колекції її власника зі статусом 'have'; quantity/note/дати переносяться.
-- Злиття дублікатів немає (рішення користувача). Справжні й [seed] картки переносяться однаково.
-- Ознака «перенесення вже було» — коментар 'kyo:c1_migrated' на таблиці (ставиться в кінці перенесення), а не
-- порожність таблиці: повторний запуск не воскрешає записи, які користувачі вже прибрали зі своїх колекцій.
-- cards не змінюється. Якщо після перенесення кількість записів не збігається з кількістю карток,
-- виняток відкочує всю міграцію.
do $$
declare
  v_inserted bigint;
  v_cards bigint;
begin
  if coalesce(obj_description('public.collection_items'::regclass, 'pg_class'), '') <> 'kyo:c1_migrated' then
    insert into public.collection_items (user_id, card_id, status, quantity, note, added_at, updated_at)
    select c.owner_id, c.id, 'have', c.quantity, c.note, c.created_at, c.updated_at
    from public.cards c
    on conflict (user_id, card_id) do nothing;
    get diagnostics v_inserted = row_count;
    select count(*) into v_cards from public.cards;
    if v_inserted <> v_cards then
      raise exception 'kyo: перенесено % записів, карток %. Міграцію відкочено.', v_inserted, v_cards;
    end if;
    comment on table public.collection_items is 'kyo:c1_migrated';
    raise notice 'перенесено карток у collection_items: %', v_inserted;
  else
    raise notice 'перенесення C1 уже виконано: пропущено';
  end if;
end $$;

-- ===== 6. Нові RPC (security invoker; одна транзакція) =====
-- Створює картку каталогу (+ теги) і, якщо p_status не null, одразу запис у колекції викликача.
create or replace function public.create_catalog_card(
  p_group_id uuid, p_member_id uuid, p_album_id uuid,
  p_caption text, p_image_path text, p_tag_ids uuid[],
  p_status text, p_quantity smallint, p_note text
) returns uuid language plpgsql security invoker set search_path = '' as $$
declare
  v_tags uuid[] := coalesce(p_tag_ids, '{}');
  v_id uuid;
begin
  if cardinality(v_tags) > 20 or exists (select 1 from unnest(v_tags) t where t is null) then
    raise exception 'invalid tags' using errcode = '23514';
  end if;
  insert into public.cards (group_id, member_id, album_id, caption, image_path)
  values (p_group_id, p_member_id, p_album_id, p_caption, p_image_path)
  returning id into v_id;
  insert into public.card_tags (card_id, tag_id)
    select distinct v_id, t from unnest(v_tags) as t;
  if p_status is not null then
    insert into public.collection_items (card_id, status, quantity, note)
    values (v_id, p_status, coalesce(p_quantity, 1), p_note);   -- CHECK перевіряє status/quantity/note
  end if;
  return v_id;
end $$;
revoke execute on function public.create_catalog_card(uuid, uuid, uuid, text, text, uuid[], text, smallint, text)
  from public, anon;
grant execute on function public.create_catalog_card(uuid, uuid, uuid, text, text, uuid[], text, smallint, text)
  to authenticated;

-- Оновлює лише поля каталогу (автор). Повертає СТАРИЙ image_path (сервер прибирає старий файл).
create or replace function public.update_catalog_card(
  p_id uuid, p_group_id uuid, p_member_id uuid, p_album_id uuid,
  p_caption text, p_image_path text, p_tag_ids uuid[]
) returns text language plpgsql security invoker set search_path = '' as $$
declare
  v_tags uuid[] := coalesce(p_tag_ids, '{}');
  v_old text;
begin
  if cardinality(v_tags) > 20 or exists (select 1 from unnest(v_tags) t where t is null) then
    raise exception 'invalid tags' using errcode = '23514';
  end if;
  select image_path into v_old from public.cards
    where id = p_id and owner_id = (select auth.uid()) for update;
  if not found then
    raise exception 'card not found or not owned' using errcode = '42501';
  end if;
  update public.cards set
    group_id = p_group_id, member_id = p_member_id, album_id = p_album_id,
    caption = p_caption, image_path = p_image_path
  where id = p_id;
  delete from public.card_tags where card_id = p_id and tag_id <> all (v_tags);
  insert into public.card_tags (card_id, tag_id)
    select distinct p_id, t from unnest(v_tags) as t
  on conflict do nothing;
  return v_old;
end $$;
revoke execute on function public.update_catalog_card(uuid, uuid, uuid, uuid, text, text, uuid[])
  from public, anon;
grant execute on function public.update_catalog_card(uuid, uuid, uuid, uuid, text, text, uuid[])
  to authenticated;

-- ===== 7. Тимчасова сумісність зі СТАРИМ кодом (вікно між міграцією й деплоєм). Видаляються в C1b. =====
-- Ті самі сигнатури, що в міграції 04 (create or replace зберігає видані права на виконання).
-- Окрім collection_items, прокладки підтримують у актуальному стані застарілі cards.quantity/note,
-- бо старий getCard читає саме їх.
create or replace function public.create_card(
  p_group_id uuid, p_member_id uuid, p_album_id uuid,
  p_caption text, p_image_path text, p_quantity smallint, p_note text,
  p_tag_ids uuid[]
) returns uuid language plpgsql security invoker set search_path = '' as $$
declare v_id uuid;
begin
  v_id := public.create_catalog_card(p_group_id, p_member_id, p_album_id, p_caption, p_image_path,
                                     p_tag_ids, 'have', p_quantity, p_note);
  update public.cards set quantity = p_quantity, note = p_note where id = v_id;
  return v_id;
end $$;

create or replace function public.update_card(
  p_id uuid,
  p_group_id uuid, p_member_id uuid, p_album_id uuid,
  p_caption text, p_image_path text, p_quantity smallint, p_note text,
  p_tag_ids uuid[]
) returns text language plpgsql security invoker set search_path = '' as $$
declare v_old text;
begin
  v_old := public.update_catalog_card(p_id, p_group_id, p_member_id, p_album_id, p_caption, p_image_path, p_tag_ids);
  update public.cards set quantity = p_quantity, note = p_note where id = p_id;
  update public.collection_items set quantity = p_quantity, note = p_note
    where card_id = p_id and user_id = (select auth.uid());
  return v_old;
end $$;
-- права на create_card/update_card вже видані міграцією 04 і не змінюються

-- ===== 8. Views =====
-- Колонки наявних view лише ДОПИСУЄМО в кінець; назви/типи/порядок наявних незмінні (create or replace це вимагає).

-- collection_cards: та сама форма, джерело = collection_items + cards.
--   id = cards.id (URL /cards/<id> не змінюється), owner_id = власник запису колекції, quantity = ci.quantity,
--   created_at = ci.added_at (момент потрапляння в колекцію).
--   Нові колонки: status, created_by (автор картки каталогу), card_created_at.
--   Тут усі статуси: фільтр за статусом робить застосунок (таби «Мої / В наявності / В дорозі / Wishlist»).
create or replace view public.collection_cards
with (security_invoker = true) as
select
  c.id,
  ci.user_id as owner_id,
  c.group_id,
  c.member_id,
  c.album_id,
  c.caption collate "uk-x-icu" as caption,
  c.image_path,
  ci.quantity,
  ci.added_at as created_at,
  g.name collate "uk-x-icu" as group_name,
  m.name collate "uk-x-icu" as member_name,
  array(select ct.tag_id from public.card_tags ct where ct.card_id = c.id) as tag_ids,
  a.title collate "uk-x-icu" as album_title,
  g.kind as group_kind,
  ci.status,
  c.owner_id as created_by,
  c.created_at as card_created_at
from public.collection_items ci
join public.cards c on c.id = ci.card_id
join public.groups g on g.id = c.group_id
left join public.members m on m.id = c.member_id
left join public.albums a on a.id = c.album_id;

-- collection_facets: ті самі 3 гілки union, джерело collection_items + cards; у кінці status
-- (застосунок фільтрує за статусами й дедуплікує за kind + item_id).
create or replace view public.collection_facets
with (security_invoker = true) as
select ci.user_id as owner_id, 'group'::text as kind, c.group_id,
       g.id as item_id, (g.name collate "uk-x-icu")::text as name, null::smallint as year,
       null::date as release_date, ci.status
from public.collection_items ci
join public.cards c on c.id = ci.card_id
join public.groups g on g.id = c.group_id
union
select ci.user_id, 'member'::text, c.group_id,
       m.id, (m.name collate "uk-x-icu")::text, null::smallint, null::date, ci.status
from public.collection_items ci
join public.cards c on c.id = ci.card_id
join public.members m on m.id = c.member_id
union
select ci.user_id, 'album'::text, c.group_id,
       a.id, (a.title collate "uk-x-icu")::text, a.year, a.release_date, ci.status
from public.collection_items ci
join public.cards c on c.id = ci.card_id
join public.albums a on a.id = c.album_id;

-- Статистика: ТА САМА форма, джерело collection_items + cards, лише ci.status = 'have'.
create or replace view public.collection_album_stats
with (security_invoker = true) as
select
  ci.user_id as owner_id,
  c.group_id,
  (g.name collate "uk-x-icu")::text  as group_name,
  c.album_id,                                   -- null = без альбому
  (a.title collate "uk-x-icu")::text as album_title,
  a.year                             as album_year,
  count(*)::int                      as cards,
  sum(ci.quantity)::int              as copies,
  a.release_date                     as album_release_date
from public.collection_items ci
join public.cards c       on c.id = ci.card_id
join public.groups g      on g.id = c.group_id
left join public.albums a on a.id = c.album_id
where ci.status = 'have'
group by ci.user_id, c.group_id, g.id, c.album_id, a.id;

create or replace view public.collection_member_stats
with (security_invoker = true) as
select
  ci.user_id as owner_id,
  c.group_id,
  c.member_id,                                  -- null = групова картка
  (m.name collate "uk-x-icu")::text  as member_name,
  count(*)::int                      as cards,
  sum(ci.quantity)::int              as copies
from public.collection_items ci
join public.cards c       on c.id = ci.card_id
left join public.members m on m.id = c.member_id
where ci.status = 'have'
group by ci.user_id, c.group_id, c.member_id, m.id;

-- Лічильники бокової панелі: лише 'have'. left join: користувачі без карток теж у списку (0 / 0).
create or replace view public.profile_card_counts
with (security_invoker = true) as
select
  p.id,
  p.username,
  p.display_name,
  p.avatar_url,
  count(ci.card_id)::int                  as cards,
  coalesce(sum(ci.quantity), 0)::int      as copies
from public.profiles p
left join public.collection_items ci on ci.user_id = p.id and ci.status = 'have'
group by p.id;

-- Нові view каталогу (для етапу C2; створюємо тут, щоб уся БД-частина була в одній міграції).
-- holders = кількість записів колекцій з цією карткою (усі статуси).
create or replace view public.catalog_cards
with (security_invoker = true) as
select
  c.id,
  c.owner_id as created_by,
  c.group_id,
  c.member_id,
  c.album_id,
  c.caption collate "uk-x-icu" as caption,
  c.image_path,
  c.created_at,
  g.name collate "uk-x-icu" as group_name,
  m.name collate "uk-x-icu" as member_name,
  array(select ct.tag_id from public.card_tags ct where ct.card_id = c.id) as tag_ids,
  a.title collate "uk-x-icu" as album_title,
  g.kind as group_kind,
  (select count(*) from public.collection_items i where i.card_id = c.id)::int as holders
from public.cards c
join public.groups g on g.id = c.group_id
left join public.members m on m.id = c.member_id
left join public.albums a on a.id = c.album_id;

create or replace view public.catalog_facets
with (security_invoker = true) as
select 'group'::text as kind, c.group_id,
       g.id as item_id, (g.name collate "uk-x-icu")::text as name, null::smallint as year,
       null::date as release_date
from public.cards c
join public.groups g on g.id = c.group_id
union
select 'member'::text, c.group_id,
       m.id, (m.name collate "uk-x-icu")::text, null::smallint, null::date
from public.cards c
join public.members m on m.id = c.member_id
union
select 'album'::text, c.group_id,
       a.id, (a.title collate "uk-x-icu")::text, a.year, a.release_date
from public.cards c
join public.albums a on a.id = c.album_id;

comment on view public.collection_cards is 'Етап C: колекція (collection_items + cards, усі статуси; security_invoker)';
comment on view public.collection_album_stats is 'Етап C: картки/копії за альбомами, лише status = have';
comment on view public.collection_member_stats is 'Етап C: картки/копії за учасницями, лише status = have';
comment on view public.profile_card_counts is 'Етап C: лічильники профілів, лише status = have';
comment on view public.catalog_cards is 'Етап C: усі картки каталогу + кількість записів колекцій (security_invoker)';

-- Права на КОЖНЕ view: нічого автоматично; лише SELECT для authenticated.
revoke all on public.collection_cards       from public, anon, authenticated;
revoke all on public.collection_facets      from public, anon, authenticated;
revoke all on public.collection_album_stats from public, anon, authenticated;
revoke all on public.collection_member_stats from public, anon, authenticated;
revoke all on public.profile_card_counts    from public, anon, authenticated;
revoke all on public.catalog_cards          from public, anon, authenticated;
revoke all on public.catalog_facets         from public, anon, authenticated;
grant select on public.collection_cards        to authenticated;
grant select on public.collection_facets       to authenticated;
grant select on public.collection_album_stats  to authenticated;
grant select on public.collection_member_stats to authenticated;
grant select on public.profile_card_counts     to authenticated;
grant select on public.catalog_cards           to authenticated;
grant select on public.catalog_facets          to authenticated;

notify pgrst, 'reload schema';

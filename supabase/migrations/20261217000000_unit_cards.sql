-- Етап 20 (фідбек №3, п. 6): юніт-картки — картка каталогу з 2+ учасницями ОДНОГО гурту (напр. Yuna + Yeji).
-- Вручну в SQL Editor ОДНИМ запуском (одна транзакція). Ідемпотентна.
-- Сумісна зі старим кодом: наявні колонки/сигнатури не змінюються (нові колонки view — лише в кінці),
-- а юнітів до деплою не існує. Порядок: dev/20_precheck.sql -> ця міграція -> dev/20_report.sql -> деплой ->
-- 20261218000000_unit_cards_cleanup.sql.
--
-- Модель: cards.member_id лишається (одна учасниця / соло). Юніт = member_id null + рядки в card_members.
-- Інваріант (тригер): або уся група (0 рядків), або одна учасниця (member_id, 0 рядків), або юніт (2..20 рядків,
-- member_id null, гурт kind = 'group'). View віддають уніфіковані member_ids / members / member_names.

-- ===== 1. Унікальність (id, group_id) на cards — ціль складеного FK =====
do $$
begin
  if not exists (select 1 from pg_constraint
                  where conrelid = 'public.cards'::regclass and conname = 'cards_id_group_key') then
    alter table public.cards add constraint cards_id_group_key unique (id, group_id);
  end if;
end $$;

-- ===== 2. Таблиця card_members =====
create table if not exists public.card_members (
  card_id    uuid not null,
  member_id  uuid not null,
  group_id   uuid not null,                       -- заповнює тригер із cards; клієнт не задає
  created_at timestamptz not null default now(),
  constraint card_members_pkey primary key (card_id, member_id)
);

-- Учасниця з того самого гурту, що й картка — складеними FK (як cards_member_group_fkey).
-- Інших FK на cards/members НЕ додавати: інакше embedding у PostgREST стане неоднозначним (PGRST201).
alter table public.card_members drop constraint if exists card_members_card_fkey;
alter table public.card_members add constraint card_members_card_fkey
  foreign key (card_id, group_id) references public.cards (id, group_id)
  on delete cascade on update cascade;
alter table public.card_members drop constraint if exists card_members_member_fkey;
alter table public.card_members add constraint card_members_member_fkey
  foreign key (member_id, group_id) references public.members (id, group_id)
  on delete restrict;

create index if not exists card_members_member_idx on public.card_members (member_id, group_id); -- restrict при delete members

comment on table public.card_members is
  'Етап 20: учасниці юніт-картки (2..20 рядків на картку з member_id null). Одна учасниця — у cards.member_id';
comment on column public.card_members.group_id is 'Заповнює тригер card_members_fill_group (= cards.group_id)';

-- ===== 3. group_id береться з картки (клієнт не може підмінити) =====
create or replace function public.card_members_fill_group()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.group_id := (select c.group_id from public.cards c where c.id = new.card_id);
  return new;
end $$;
revoke execute on function public.card_members_fill_group() from public, anon, authenticated;
drop trigger if exists card_members_fill_group_bi on public.card_members;
create trigger card_members_fill_group_bi before insert on public.card_members
  for each row execute function public.card_members_fill_group();

-- ===== 4. Інваріант (відкладений constraint trigger: перевіряється в кінці транзакції) =====
create or replace function public.card_units_check()
returns trigger language plpgsql set search_path = '' as $$
declare
  v_card uuid;
  v_member uuid;
  v_kind text;
  v_n int;
begin
  if tg_table_name = 'cards' then
    v_card := new.id;
  else
    v_card := coalesce(new.card_id, old.card_id);
  end if;
  select c.member_id, g.kind into v_member, v_kind
    from public.cards c join public.groups g on g.id = c.group_id
   where c.id = v_card;
  if not found then
    return null;                                  -- картку вже видалено (каскад)
  end if;
  select count(*) into v_n from public.card_members where card_id = v_card;
  if v_n = 0 then
    return null;
  end if;
  if v_kind = 'solo' then
    raise exception 'kyo:unit_solo' using errcode = '23514';
  end if;
  if v_member is not null then
    raise exception 'kyo:unit_with_member' using errcode = '23514';
  end if;
  if v_n < 2 then
    raise exception 'kyo:unit_too_few' using errcode = '23514';
  end if;
  if v_n > 20 then
    raise exception 'kyo:unit_too_many' using errcode = '23514';
  end if;
  return null;
end $$;
revoke execute on function public.card_units_check() from public, anon, authenticated;

drop trigger if exists card_members_unit_ct on public.card_members;
create constraint trigger card_members_unit_ct after insert or update or delete on public.card_members
  deferrable initially deferred for each row execute function public.card_units_check();
drop trigger if exists cards_unit_ct on public.cards;
create constraint trigger cards_unit_ct after update of member_id, group_id on public.cards
  deferrable initially deferred for each row execute function public.card_units_check();

-- ===== 5. RLS (шаблон card_tags; update-політики немає) =====
alter table public.card_members enable row level security;

drop policy if exists "card_members_select_allowed" on public.card_members;
create policy "card_members_select_allowed" on public.card_members
  for select to authenticated using ((select public.is_allowed()));

drop policy if exists "card_members_insert_own" on public.card_members;
create policy "card_members_insert_own" on public.card_members
  for insert to authenticated
  with check ((select public.is_allowed()) and exists (
    select 1 from public.cards c where c.id = card_id and c.owner_id = (select auth.uid())));

drop policy if exists "card_members_delete_own" on public.card_members;
create policy "card_members_delete_own" on public.card_members
  for delete to authenticated
  using ((select public.is_allowed()) and exists (
    select 1 from public.cards c where c.id = card_id and c.owner_id = (select auth.uid())));

-- ===== 6. Права (нічого автоматично; revoke all прибирає TRUNCATE/REFERENCES/TRIGGER) =====
revoke all on public.card_members from anon, authenticated;
grant select, delete on public.card_members to authenticated;
grant insert (card_id, member_id) on public.card_members to authenticated;   -- group_id/created_at — сервер

-- ===== 7. RPC: нові перевантаження з p_member_ids (обов'язковий параметр — старий виклик не стає неоднозначним) =====
-- p_member_ids null або '{}' = «не юніт». Інакше: p_member_id має бути null, без null-ів, 2..20 різних.
create or replace function public.create_catalog_card(
  p_group_id uuid, p_member_id uuid, p_album_id uuid,
  p_caption text, p_image_path text, p_tag_ids uuid[],
  p_status text, p_quantity smallint, p_note text,
  p_member_ids uuid[]
) returns uuid language plpgsql security invoker set search_path = '' as $$
declare
  v_tags uuid[] := coalesce(p_tag_ids, '{}');
  v_units uuid[] := coalesce(p_member_ids, '{}');
  v_id uuid;
begin
  if cardinality(v_tags) > 20 or exists (select 1 from unnest(v_tags) t where t is null) then
    raise exception 'invalid tags' using errcode = '23514';
  end if;
  if cardinality(v_units) > 0 then
    if p_member_id is not null then
      raise exception 'kyo:unit_with_member' using errcode = '23514';
    end if;
    if exists (select 1 from unnest(v_units) u where u is null)
       or (select count(distinct u) from unnest(v_units) u) < 2 then
      raise exception 'kyo:unit_too_few' using errcode = '23514';
    end if;
    if cardinality(v_units) > 20 then
      raise exception 'kyo:unit_too_many' using errcode = '23514';
    end if;
  end if;
  insert into public.cards (group_id, member_id, album_id, caption, image_path)
  values (p_group_id, p_member_id, p_album_id, p_caption, p_image_path)
  returning id into v_id;
  insert into public.card_members (card_id, member_id)
    select distinct v_id, u from unnest(v_units) as u;
  insert into public.card_tags (card_id, tag_id)
    select distinct v_id, t from unnest(v_tags) as t;
  if p_status is not null then
    insert into public.collection_items (card_id, status, quantity, note)
    values (v_id, p_status, coalesce(p_quantity, 1), p_note);
  end if;
  return v_id;
end $$;
revoke execute on function public.create_catalog_card(uuid, uuid, uuid, text, text, uuid[], text, smallint, text, uuid[])
  from public, anon;
grant execute on function public.create_catalog_card(uuid, uuid, uuid, text, text, uuid[], text, smallint, text, uuid[])
  to authenticated;

-- Оновлює поля каталогу (автор). Повертає СТАРИЙ image_path. Рядки card_members спершу видаляються
-- (зміна гурту каскадом переносить group_id і зламала б FK на members), потім вставляються нові.
create or replace function public.update_catalog_card(
  p_id uuid, p_group_id uuid, p_member_id uuid, p_album_id uuid,
  p_caption text, p_image_path text, p_tag_ids uuid[],
  p_member_ids uuid[]
) returns text language plpgsql security invoker set search_path = '' as $$
declare
  v_tags uuid[] := coalesce(p_tag_ids, '{}');
  v_units uuid[] := coalesce(p_member_ids, '{}');
  v_old text;
begin
  if cardinality(v_tags) > 20 or exists (select 1 from unnest(v_tags) t where t is null) then
    raise exception 'invalid tags' using errcode = '23514';
  end if;
  if cardinality(v_units) > 0 then
    if p_member_id is not null then
      raise exception 'kyo:unit_with_member' using errcode = '23514';
    end if;
    if exists (select 1 from unnest(v_units) u where u is null)
       or (select count(distinct u) from unnest(v_units) u) < 2 then
      raise exception 'kyo:unit_too_few' using errcode = '23514';
    end if;
    if cardinality(v_units) > 20 then
      raise exception 'kyo:unit_too_many' using errcode = '23514';
    end if;
  end if;
  select image_path into v_old from public.cards
    where id = p_id and owner_id = (select auth.uid()) for update;
  if not found then
    raise exception 'card not found or not owned' using errcode = '42501';
  end if;
  delete from public.card_members where card_id = p_id;
  update public.cards set
    group_id = p_group_id, member_id = p_member_id, album_id = p_album_id,
    caption = p_caption, image_path = p_image_path
  where id = p_id;
  insert into public.card_members (card_id, member_id)
    select distinct p_id, u from unnest(v_units) as u;
  delete from public.card_tags where card_id = p_id and tag_id <> all (v_tags);
  insert into public.card_tags (card_id, tag_id)
    select distinct p_id, t from unnest(v_tags) as t
  on conflict do nothing;
  return v_old;
end $$;
revoke execute on function public.update_catalog_card(uuid, uuid, uuid, uuid, text, text, uuid[], uuid[])
  from public, anon;
grant execute on function public.update_catalog_card(uuid, uuid, uuid, uuid, text, text, uuid[], uuid[])
  to authenticated;

-- ===== 8. View: наявні колонки не змінюємо, нові дописуємо в кінець =====
-- Учасниці картки з обох джерел: одна (cards.member_id) або юніт (card_members). Сортування за алфавітом (uk), потім id.

-- catalog_cards: + member_ids, members, member_names після holders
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
  (select count(*) from public.collection_items i where i.card_id = c.id)::int as holders,
  cmem.ids as member_ids,
  cmem.members as members,
  cmem.names collate "uk-x-icu" as member_names
from public.cards c
join public.groups g on g.id = c.group_id
left join public.members m on m.id = c.member_id
left join public.albums a on a.id = c.album_id
left join lateral (
  select
    coalesce(array_agg(u.id order by u.name collate "uk-x-icu", u.id), '{}'::uuid[]) as ids,
    coalesce(jsonb_agg(jsonb_build_object('id', u.id, 'name', u.name)
                       order by u.name collate "uk-x-icu", u.id), '[]'::jsonb) as members,
    string_agg(u.name, ', ' order by u.name collate "uk-x-icu", u.id) as names
  from (
    select m2.id, m2.name from public.members m2 where m2.id = c.member_id
    union all
    select m3.id, m3.name from public.card_members cm
      join public.members m3 on m3.id = cm.member_id where cm.card_id = c.id
  ) u
) cmem on true;

-- collection_cards: + ті самі три після featured_at (останнє визначення — 20261212000000_showcase.sql)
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
  c.created_at as card_created_at,
  ci.featured_at,
  cmem.ids as member_ids,
  cmem.members as members,
  cmem.names collate "uk-x-icu" as member_names
from public.collection_items ci
join public.cards c on c.id = ci.card_id
join public.groups g on g.id = c.group_id
left join public.members m on m.id = c.member_id
left join public.albums a on a.id = c.album_id
left join lateral (
  select
    coalesce(array_agg(u.id order by u.name collate "uk-x-icu", u.id), '{}'::uuid[]) as ids,
    coalesce(jsonb_agg(jsonb_build_object('id', u.id, 'name', u.name)
                       order by u.name collate "uk-x-icu", u.id), '[]'::jsonb) as members,
    string_agg(u.name, ', ' order by u.name collate "uk-x-icu", u.id) as names
  from (
    select m2.id, m2.name from public.members m2 where m2.id = c.member_id
    union all
    select m3.id, m3.name from public.card_members cm
      join public.members m3 on m3.id = cm.member_id where cm.card_id = c.id
  ) u
) cmem on true;

-- collection_member_stats: та сама форма; юніт-картка рахується КОЖНІЙ учасниці, уся група -> member_id null.
-- collection_album_stats і profile_card_counts не чіпаємо: загальні підсумки не подвоюються.
create or replace view public.collection_member_stats
with (security_invoker = true) as
select
  ci.user_id as owner_id,
  c.group_id,
  u.id as member_id,                            -- null = групова картка
  (u.name collate "uk-x-icu")::text  as member_name,
  count(*)::int                      as cards,
  sum(ci.quantity)::int              as copies
from public.collection_items ci
join public.cards c on c.id = ci.card_id
left join lateral (
  select m2.id, m2.name from public.members m2 where m2.id = c.member_id
  union all
  select m3.id, m3.name from public.card_members cm
    join public.members m3 on m3.id = cm.member_id where cm.card_id = c.id
) u on true
where ci.status = 'have'
group by ci.user_id, c.group_id, u.id, u.name;

-- collection_facets: у гілці 'member' додано учасниць юнітів (union знімає дублікати)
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
select ci.user_id, 'member'::text, cm.group_id,
       m.id, (m.name collate "uk-x-icu")::text, null::smallint, null::date, ci.status
from public.collection_items ci
join public.card_members cm on cm.card_id = ci.card_id
join public.members m on m.id = cm.member_id
union
select ci.user_id, 'album'::text, c.group_id,
       a.id, (a.title collate "uk-x-icu")::text, a.year, a.release_date, ci.status
from public.collection_items ci
join public.cards c on c.id = ci.card_id
join public.albums a on a.id = c.album_id;

-- catalog_facets: те саме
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
select 'member'::text, cm.group_id,
       m.id, (m.name collate "uk-x-icu")::text, null::smallint, null::date
from public.card_members cm
join public.members m on m.id = cm.member_id
union
select 'album'::text, c.group_id,
       a.id, (a.title collate "uk-x-icu")::text, a.year, a.release_date
from public.cards c
join public.albums a on a.id = c.album_id;

-- Права на КОЖНЕ перестворене view
revoke all on public.catalog_cards          from public, anon, authenticated;
revoke all on public.collection_cards       from public, anon, authenticated;
revoke all on public.collection_member_stats from public, anon, authenticated;
revoke all on public.collection_facets      from public, anon, authenticated;
revoke all on public.catalog_facets         from public, anon, authenticated;
grant select on public.catalog_cards           to authenticated;
grant select on public.collection_cards        to authenticated;
grant select on public.collection_member_stats to authenticated;
grant select on public.collection_facets       to authenticated;
grant select on public.catalog_facets          to authenticated;

-- template_items: + member_ids, member_names у кінець returns table (тип змінюється -> drop/create)
drop function if exists public.template_items(uuid, uuid);
create function public.template_items(p_template_id uuid, p_owner uuid)
returns table (
  section_id uuid, "position" smallint, card_id uuid, caption text, image_path text,
  group_id uuid, group_name text, group_kind text, member_id uuid, member_name text,
  album_id uuid, album_title text, status text,
  member_ids uuid[], member_names text
) language sql stable security invoker set search_path = '' as $$
  select tc.section_id, tc.position, tc.card_id, c.caption, c.image_path,
         c.group_id, g.name, g.kind, c.member_id, m.name,
         c.album_id, a.title, ci.status,
         cmem.ids, cmem.names
    from public.template_cards tc
    join public.template_sections s on s.id = tc.section_id
    join public.cards c on c.id = tc.card_id
    join public.groups g on g.id = c.group_id
    left join public.members m on m.id = c.member_id
    left join public.albums a on a.id = c.album_id
    left join public.collection_items ci on ci.card_id = tc.card_id and ci.user_id = p_owner
    left join lateral (
      select
        coalesce(array_agg(u.id order by u.name collate "uk-x-icu", u.id), '{}'::uuid[]) as ids,
        string_agg(u.name, ', ' order by u.name collate "uk-x-icu", u.id) as names
      from (
        select m2.id, m2.name from public.members m2 where m2.id = c.member_id
        union all
        select m3.id, m3.name from public.card_members cm
          join public.members m3 on m3.id = cm.member_id where cm.card_id = c.id
      ) u
    ) cmem on true
   where tc.template_id = p_template_id
   order by s.position, tc.position
$$;
revoke execute on function public.template_items(uuid, uuid) from public, anon;
grant execute on function public.template_items(uuid, uuid) to authenticated;

comment on view public.catalog_cards is 'Етап C/20: усі картки каталогу + holders + member_ids/members/member_names (security_invoker)';
comment on view public.collection_cards is 'Етап C/20: колекція (усі статуси) + member_ids/members/member_names (security_invoker)';

notify pgrst, 'reload schema';

-- Відкат (не комітити; create or replace view колонки не прибирає):
-- 1) drop view public.catalog_cards, public.collection_cards, public.collection_member_stats,
--      public.collection_facets, public.catalog_facets;
-- 2) створити їх знову за визначеннями: catalog_cards, collection_member_stats, catalog_facets — з
--    20261210000000_catalog_cards.sql; collection_cards — з 20261212000000_showcase.sql; collection_facets —
--    з 20261210000000_catalog_cards.sql. Повторити revoke all ... from public, anon, authenticated; grant select ... to authenticated.
-- 3) drop function public.template_items(uuid, uuid); створити за 20261213000000_templates.sql + revoke/grant.
-- 4) drop function public.create_catalog_card(uuid, uuid, uuid, text, text, uuid[], text, smallint, text, uuid[]),
--      public.update_catalog_card(uuid, uuid, uuid, uuid, text, text, uuid[], uuid[]);
-- 5) drop trigger cards_unit_ct on public.cards; drop table public.card_members;  drop function public.card_units_check(), public.card_members_fill_group();
-- 6) alter table public.cards drop constraint cards_id_group_key;

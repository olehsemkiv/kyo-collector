-- DEV/EMERGENCY ONLY. НЕ міграція, не комітити в supabase/migrations.
-- Відкат міграції C1 (20261210000000_catalog_cards.sql) ДО деплою нового коду й ДО C1b.
-- Повертає view/RPC з міграцій 04–09 і видаляє collection_items. Кількість/нотатка записів АВТОРА копіюються
-- назад у cards.quantity/note; записи НЕ-авторів (чужі картки в колекціях), статуси shipping/wishlist
-- та їхні кількості при відкаті ГУБЛЯТЬСЯ.
-- Не застосовувати після C1b (колонок cards.quantity/note вже не буде).
-- Запускати одним запуском у SQL Editor.

-- 1. view: прибираємо нові й повертаємо старі (create or replace не вміє видаляти колонки)
drop view if exists public.catalog_cards;
drop view if exists public.catalog_facets;
drop view if exists public.collection_cards;
drop view if exists public.collection_facets;
drop view if exists public.collection_album_stats;
drop view if exists public.collection_member_stats;
drop view if exists public.profile_card_counts;

create view public.collection_cards with (security_invoker = true) as
select c.id, c.owner_id, c.group_id, c.member_id, c.album_id,
       c.caption collate "uk-x-icu" as caption, c.image_path, c.quantity, c.created_at,
       g.name collate "uk-x-icu" as group_name, m.name collate "uk-x-icu" as member_name,
       array(select ct.tag_id from public.card_tags ct where ct.card_id = c.id) as tag_ids,
       a.title collate "uk-x-icu" as album_title, g.kind as group_kind
from public.cards c
join public.groups g on g.id = c.group_id
left join public.members m on m.id = c.member_id
left join public.albums a on a.id = c.album_id;

create view public.collection_facets with (security_invoker = true) as
select c.owner_id, 'group'::text as kind, c.group_id,
       g.id as item_id, (g.name collate "uk-x-icu")::text as name, null::smallint as year,
       null::date as release_date
from public.cards c join public.groups g on g.id = c.group_id
union
select c.owner_id, 'member'::text, c.group_id,
       m.id, (m.name collate "uk-x-icu")::text, null::smallint, null::date
from public.cards c join public.members m on m.id = c.member_id
union
select c.owner_id, 'album'::text, c.group_id,
       a.id, (a.title collate "uk-x-icu")::text, a.year, a.release_date
from public.cards c join public.albums a on a.id = c.album_id;

create view public.collection_album_stats with (security_invoker = true) as
select c.owner_id, c.group_id, (g.name collate "uk-x-icu")::text as group_name, c.album_id,
       (a.title collate "uk-x-icu")::text as album_title, a.year as album_year,
       count(*)::int as cards, sum(c.quantity)::int as copies, a.release_date as album_release_date
from public.cards c
join public.groups g on g.id = c.group_id
left join public.albums a on a.id = c.album_id
group by c.owner_id, c.group_id, g.id, c.album_id, a.id;

create view public.collection_member_stats with (security_invoker = true) as
select c.owner_id, c.group_id, c.member_id, (m.name collate "uk-x-icu")::text as member_name,
       count(*)::int as cards, sum(c.quantity)::int as copies
from public.cards c
left join public.members m on m.id = c.member_id
group by c.owner_id, c.group_id, c.member_id, m.id;

create view public.profile_card_counts with (security_invoker = true) as
select p.id, p.username, p.display_name, p.avatar_url,
       count(c.id)::int as cards, coalesce(sum(c.quantity), 0)::int as copies
from public.profiles p
left join public.cards c on c.owner_id = p.id
group by p.id;

revoke all on public.collection_cards, public.collection_facets, public.collection_album_stats,
              public.collection_member_stats, public.profile_card_counts from public, anon, authenticated;
grant select on public.collection_cards, public.collection_facets, public.collection_album_stats,
                public.collection_member_stats, public.profile_card_counts to authenticated;

-- 2. RPC: повертаємо оригінальні create_card / update_card (міграція 04), прибираємо нові
create or replace function public.create_card(
  p_group_id uuid, p_member_id uuid, p_album_id uuid,
  p_caption text, p_image_path text, p_quantity smallint, p_note text,
  p_tag_ids uuid[]
) returns uuid language plpgsql security invoker set search_path = '' as $$
declare
  v_tags uuid[] := coalesce(p_tag_ids, '{}');
  v_id uuid;
begin
  if cardinality(v_tags) > 20 or exists (select 1 from unnest(v_tags) t where t is null) then
    raise exception 'invalid tags' using errcode = '23514';
  end if;
  insert into public.cards (group_id, member_id, album_id, caption, image_path, quantity, note)
  values (p_group_id, p_member_id, p_album_id, p_caption, p_image_path, p_quantity, p_note)
  returning id into v_id;
  insert into public.card_tags (card_id, tag_id)
    select distinct v_id, t from unnest(v_tags) as t;
  return v_id;
end $$;

create or replace function public.update_card(
  p_id uuid,
  p_group_id uuid, p_member_id uuid, p_album_id uuid,
  p_caption text, p_image_path text, p_quantity smallint, p_note text,
  p_tag_ids uuid[]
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
    caption = p_caption, image_path = p_image_path, quantity = p_quantity, note = p_note
  where id = p_id;
  delete from public.card_tags where card_id = p_id and tag_id <> all (v_tags);
  insert into public.card_tags (card_id, tag_id)
    select distinct p_id, t from unnest(v_tags) as t
  on conflict do nothing;
  return v_old;
end $$;

drop function if exists public.create_catalog_card(uuid, uuid, uuid, text, text, uuid[], text, smallint, text);
drop function if exists public.update_catalog_card(uuid, uuid, uuid, uuid, text, text, uuid[]);

-- 3. guard, таблиця колекції (триггери й політики видаляються разом із нею)
drop trigger if exists cards_delete_guard_bd on public.cards;
drop function if exists public.cards_delete_guard();
-- синхронізуємо стару модель із записів автора (старий код читає cards.quantity/note)
update public.cards c set quantity = ci.quantity, note = ci.note
  from public.collection_items ci
  where ci.card_id = c.id and ci.user_id = c.owner_id;
drop table if exists public.collection_items;
drop function if exists public.collection_items_status_added();

comment on column public.cards.owner_id is null;
comment on column public.cards.quantity is null;
comment on column public.cards.note is null;

notify pgrst, 'reload schema';

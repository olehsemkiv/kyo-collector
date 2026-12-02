-- Етап B (фідбек №1, п. 1, 2, 3, 5): соло-виконавці, дата релізу, обкладинки, фото учасниць.
-- Виконується вручну в SQL Editor. Ідемпотентна.

-- ============ 1. Соло-виконавці ============
alter table public.groups add column if not exists kind text not null default 'group';
alter table public.groups drop constraint if exists groups_kind_check;
alter table public.groups add constraint groups_kind_check check (kind in ('group', 'solo'));

-- Побічні ефекти на members/cards (after insert / after update / before delete) робимо SECURITY DEFINER:
-- право на дію вже перевірила RLS групи (insert/update/delete групи дозволені лише автору).
-- Свідомий компроміс: ці тригери діють лише в межах групи автора, але можуть перейменувати/видалити
-- учасницю соло, створену іншим користувачем, і (при group -> solo) проставити member_id у власні
-- картки викликача. search_path = '' + повні імена, без динамічного SQL.
create or replace function public.groups_solo_after_insert()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.kind = 'solo' then
    insert into public.members (group_id, name, created_by) values (new.id, new.name, new.created_by);
  end if;
  return null;
end $$;

-- group -> solo лише якщо учасниць <= 1 і немає ЧУЖИХ карток «уся група» (member_id null).
create or replace function public.groups_solo_before_update()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  if new.kind = 'solo' and old.kind = 'group' then
    if (select count(*) from public.members where group_id = new.id) > 1 then
      raise exception 'kyo:solo_many_members' using errcode = '23514';
    end if;
    if exists (select 1 from public.cards where group_id = new.id and member_id is null
               and owner_id is distinct from auth.uid()) then
      raise exception 'kyo:solo_foreign_group_cards' using errcode = '23514';
    end if;
  end if;
  return new;
end $$;

-- Синхронізує учасницю соло з назвою; при group -> solo створює/перейменовує єдину учасницю
-- і проставляє її у СВОЇ картки з member_id null.
create or replace function public.groups_solo_after_update()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_member uuid;
begin
  if new.kind = 'solo' then
    select id into v_member from public.members where group_id = new.id;
    if v_member is null then
      insert into public.members (group_id, name, created_by)
        values (new.id, new.name, new.created_by) returning id into v_member;
    else
      update public.members set name = new.name where id = v_member and name is distinct from new.name;
    end if;
    if old.kind = 'group' then
      update public.cards set member_id = v_member
        where group_id = new.id and member_id is null and owner_id = auth.uid();
    end if;
  end if;
  return null;
end $$;

-- Прибирає учасницю соло перед видаленням групи (FK restrict). Якщо в неї є картки,
-- delete members дасть 23503 cards_member_group_fkey і все відкотиться.
create or replace function public.groups_solo_before_delete()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if old.kind = 'solo' then
    delete from public.members where group_id = old.id;
  end if;
  return old;
end $$;

-- Охорона учасниці соло від прямих змін через API. pg_trigger_depth() > 1 означає,
-- що виклик іде з тригера групи вище (це дозволено). Якщо колись з'явиться інший тригер,
-- що змінює members, охорона для нього не спрацює.
create or replace function public.members_solo_guard()
returns trigger language plpgsql set search_path = '' as $$
declare v_kind text; v_name text; v_group uuid := coalesce(new.group_id, old.group_id);
begin
  select kind, name into v_kind, v_name from public.groups where id = v_group;
  if v_kind is distinct from 'solo' or pg_trigger_depth() > 1 then
    return coalesce(new, old);
  end if;
  if tg_op = 'INSERT' then
    raise exception 'kyo:solo_member_locked' using errcode = '23514';
  elsif tg_op = 'UPDATE' and new.name is distinct from old.name then
    raise exception 'kyo:solo_member_locked' using errcode = '23514';
  elsif tg_op = 'DELETE' then
    raise exception 'kyo:solo_member_locked' using errcode = '23514';
  end if;
  return coalesce(new, old); -- UPDATE лише photo_path дозволено
end $$;

-- Картки соло: member_id завжди = єдина учасниця.
create or replace function public.cards_solo_member()
returns trigger language plpgsql set search_path = '' as $$
begin
  if (select kind from public.groups where id = new.group_id) = 'solo' then
    select id into new.member_id from public.members where group_id = new.group_id limit 1;
  end if;
  return new;
end $$;

revoke execute on function public.groups_solo_after_insert()  from public, anon, authenticated;
revoke execute on function public.groups_solo_before_update() from public, anon, authenticated;
revoke execute on function public.groups_solo_after_update()  from public, anon, authenticated;
revoke execute on function public.groups_solo_before_delete() from public, anon, authenticated;
revoke execute on function public.members_solo_guard()        from public, anon, authenticated;
revoke execute on function public.cards_solo_member()         from public, anon, authenticated;

drop trigger if exists groups_solo_ai on public.groups;
create trigger groups_solo_ai after insert on public.groups
  for each row execute function public.groups_solo_after_insert();
drop trigger if exists groups_solo_bu on public.groups;
create trigger groups_solo_bu before update of kind on public.groups
  for each row execute function public.groups_solo_before_update();
drop trigger if exists groups_solo_au on public.groups;
create trigger groups_solo_au after update of name, kind on public.groups
  for each row execute function public.groups_solo_after_update();
drop trigger if exists groups_solo_bd on public.groups;
create trigger groups_solo_bd before delete on public.groups
  for each row execute function public.groups_solo_before_delete();
drop trigger if exists members_solo_guard_biud on public.members;
create trigger members_solo_guard_biud before insert or update or delete on public.members
  for each row execute function public.members_solo_guard();
drop trigger if exists cards_solo_member_biu on public.cards;
create trigger cards_solo_member_biu before insert or update of group_id, member_id on public.cards
  for each row execute function public.cards_solo_member();

-- ============ 2. Дата релізу ============
alter table public.albums add column if not exists release_date date;
alter table public.albums drop constraint if exists albums_release_date_check;
alter table public.albums add constraint albums_release_date_check check (
  release_date is null
  or (year is not null and extract(year from release_date)::int = year));

-- ============ 3. Обкладинки і фото ============
alter table public.albums  add column if not exists cover_path text;
alter table public.members add column if not exists photo_path text;

alter table public.albums drop constraint if exists albums_cover_path_check;
alter table public.albums add constraint albums_cover_path_check check (cover_path is null or cover_path ~
  '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(webp|jpg)$');
alter table public.members drop constraint if exists members_photo_path_check;
alter table public.members add constraint members_photo_path_check check (photo_path is null or photo_path ~
  '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(webp|jpg)$');

create unique index if not exists albums_cover_path_key  on public.albums  (cover_path);
create unique index if not exists members_photo_path_key on public.members (photo_path);

-- Новий шлях має лежати в папці ТОГО, ХТО його ставить (інакше можна «присвоїти» чужий файл).
-- null можна ставити завжди.
create or replace function public.check_catalog_image_path()
returns trigger language plpgsql set search_path = '' as $$
declare v_new text; v_old text;
begin
  if tg_table_name = 'albums' then
    v_new := new.cover_path;
    v_old := case when tg_op = 'UPDATE' then old.cover_path end;
  else
    v_new := new.photo_path;
    v_old := case when tg_op = 'UPDATE' then old.photo_path end;
  end if;
  if v_new is not null and v_new is distinct from v_old
     and split_part(v_new, '/', 1) is distinct from (select auth.uid())::text then
    raise exception 'kyo:image_not_own' using errcode = '42501';
  end if;
  return new;
end $$;
revoke execute on function public.check_catalog_image_path() from public, anon, authenticated;

drop trigger if exists albums_check_cover_path on public.albums;
create trigger albums_check_cover_path before insert or update of cover_path on public.albums
  for each row execute function public.check_catalog_image_path();
drop trigger if exists members_check_photo_path on public.members;
create trigger members_check_photo_path before insert or update of photo_path on public.members
  for each row execute function public.check_catalog_image_path();

-- ============ 4. Права (column grants) ============
-- Таблиці вже мають revoke all + select/delete; додаємо лише потрібні колонки.
grant insert (name, kind)                           on public.groups  to authenticated;
grant update (name, kind)                           on public.groups  to authenticated;
grant insert (group_id, title, year, release_date)  on public.albums  to authenticated;
grant update (title, year, release_date, cover_path) on public.albums to authenticated;
grant update (name, photo_path)                     on public.members to authenticated;
-- insert у members не розширюємо: фото ставиться лише через update після створення.

-- ============ 5. Storage: bucket catalog ============
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('catalog', 'catalog', true, 524288, array['image/webp', 'image/jpeg'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- UPDATE-політики немає навмисно: файли іммутабельні (upsert: false, нове фото = новий uuid).
drop policy if exists "catalog_obj_select_own" on storage.objects;
create policy "catalog_obj_select_own" on storage.objects for select to authenticated
  using (bucket_id = 'catalog' and (storage.foldername(name))[1] = (select auth.uid())::text
         and (select public.is_allowed()));

drop policy if exists "catalog_obj_insert_own" on storage.objects;
create policy "catalog_obj_insert_own" on storage.objects for insert to authenticated
  with check (bucket_id = 'catalog' and (storage.foldername(name))[1] = (select auth.uid())::text
              and (select public.is_allowed()));

drop policy if exists "catalog_obj_delete_own" on storage.objects;
create policy "catalog_obj_delete_own" on storage.objects for delete to authenticated
  using (bucket_id = 'catalog' and (storage.foldername(name))[1] = (select auth.uid())::text
         and (select public.is_allowed()));

-- ============ 6. Views (колонки лише дописуємо в кінець) ============
create or replace view public.collection_cards
with (security_invoker = true) as
select
  c.id,
  c.owner_id,
  c.group_id,
  c.member_id,
  c.album_id,
  c.caption collate "uk-x-icu" as caption,
  c.image_path,
  c.quantity,
  c.created_at,
  g.name collate "uk-x-icu" as group_name,
  m.name collate "uk-x-icu" as member_name,
  array(select ct.tag_id from public.card_tags ct where ct.card_id = c.id) as tag_ids,
  a.title collate "uk-x-icu" as album_title,
  g.kind as group_kind
from public.cards c
join public.groups g on g.id = c.group_id
left join public.members m on m.id = c.member_id
left join public.albums a on a.id = c.album_id;

revoke all on public.collection_cards from public, anon, authenticated;
grant select on public.collection_cards to authenticated;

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
  sum(c.quantity)::int               as copies,
  a.release_date                     as album_release_date
from public.cards c
join public.groups g      on g.id = c.group_id
left join public.albums a on a.id = c.album_id
group by c.owner_id, c.group_id, g.id, c.album_id, a.id;

create or replace view public.collection_facets
with (security_invoker = true) as
select c.owner_id, 'group'::text as kind, c.group_id,
       g.id as item_id, (g.name collate "uk-x-icu")::text as name, null::smallint as year,
       null::date as release_date
from public.cards c
join public.groups g on g.id = c.group_id
union
select c.owner_id, 'member'::text, c.group_id,
       m.id, (m.name collate "uk-x-icu")::text, null::smallint, null::date
from public.cards c
join public.members m on m.id = c.member_id
union
select c.owner_id, 'album'::text, c.group_id,
       a.id, (a.title collate "uk-x-icu")::text, a.year, a.release_date
from public.cards c
join public.albums a on a.id = c.album_id;

revoke all on public.collection_album_stats from public, anon, authenticated;
grant select on public.collection_album_stats to authenticated;
revoke all on public.collection_facets from public, anon, authenticated;
grant select on public.collection_facets to authenticated;

notify pgrst, 'reload schema';

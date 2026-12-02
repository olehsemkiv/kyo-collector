-- Етап 3: картки, теги карток, bucket cards. Виконується вручну в SQL Editor. Ідемпотентна.

-- 0. Спільний тригер updated_at (тригер спрацьовує незалежно від EXECUTE-прав ролі, тому revoke безпечний)
create or replace function public.set_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin new.updated_at := now(); return new; end $$;
revoke execute on function public.set_updated_at() from public, anon, authenticated;

-- 1. Картки
create table if not exists public.cards (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid(),
  group_id uuid not null,
  member_id uuid,                 -- null = групова картка / без учасниці
  album_id uuid,                  -- null = івент, фансайн, POB тощо (позначаються тегом)
  caption text not null check (caption = btrim(caption) and char_length(caption) between 1 and 100),
  image_path text not null,
  quantity smallint not null default 1 check (quantity between 1 and 99),
  note text check (note is null or char_length(note) between 1 and 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint cards_owner_fkey foreign key (owner_id)
    references public.profiles(id) on delete cascade,
  constraint cards_group_fkey foreign key (group_id)
    references public.groups(id) on delete restrict,
  -- MATCH SIMPLE (дефолт): при member_id/album_id = null перевірка не виконується
  constraint cards_member_group_fkey foreign key (member_id, group_id)
    references public.members(id, group_id) on delete restrict,
  constraint cards_album_group_fkey foreign key (album_id, group_id)
    references public.albums(id, group_id) on delete restrict,
  -- фото лише у власній папці: {owner_id}/{uuid}.webp|jpg (uuid у нижньому регістрі, як дає crypto.randomUUID)
  constraint cards_image_path_check check (
    image_path ~ ('^' || owner_id::text ||
      '/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(webp|jpg)$')),
  constraint cards_image_path_key unique (image_path)
);

create index if not exists cards_owner_created_idx on public.cards (owner_id, created_at desc);
create index if not exists cards_group_id_idx  on public.cards (group_id);
create index if not exists cards_member_id_idx on public.cards (member_id);   -- для restrict при delete members
create index if not exists cards_album_id_idx  on public.cards (album_id);

drop trigger if exists cards_set_updated_at on public.cards;
create trigger cards_set_updated_at before update on public.cards
  for each row execute function public.set_updated_at();

-- 2. Теги карток
create table if not exists public.card_tags (
  card_id uuid not null,
  tag_id uuid not null,
  constraint card_tags_pkey primary key (card_id, tag_id),
  constraint card_tags_card_fkey foreign key (card_id) references public.cards(id) on delete cascade,
  constraint card_tags_tag_fkey  foreign key (tag_id)  references public.tags(id)  on delete restrict
);
create index if not exists card_tags_tag_id_idx on public.card_tags (tag_id);

-- 3. RLS: cards
alter table public.cards enable row level security;

drop policy if exists "cards_select_allowed" on public.cards;
create policy "cards_select_allowed" on public.cards
  for select to authenticated using ((select public.is_allowed()));

drop policy if exists "cards_insert_own" on public.cards;
create policy "cards_insert_own" on public.cards
  for insert to authenticated
  with check (owner_id = (select auth.uid()) and (select public.is_allowed()));

drop policy if exists "cards_update_own" on public.cards;
create policy "cards_update_own" on public.cards
  for update to authenticated
  using (owner_id = (select auth.uid()) and (select public.is_allowed()))
  with check (owner_id = (select auth.uid()) and (select public.is_allowed()));

drop policy if exists "cards_delete_own" on public.cards;
create policy "cards_delete_own" on public.cards
  for delete to authenticated
  using (owner_id = (select auth.uid()) and (select public.is_allowed()));

-- 4. RLS: card_tags (update немає: рядок або є, або ні)
alter table public.card_tags enable row level security;

drop policy if exists "card_tags_select_allowed" on public.card_tags;
create policy "card_tags_select_allowed" on public.card_tags
  for select to authenticated using ((select public.is_allowed()));

drop policy if exists "card_tags_insert_own" on public.card_tags;
create policy "card_tags_insert_own" on public.card_tags
  for insert to authenticated
  with check ((select public.is_allowed()) and exists (
    select 1 from public.cards c where c.id = card_id and c.owner_id = (select auth.uid())));

drop policy if exists "card_tags_delete_own" on public.card_tags;
create policy "card_tags_delete_own" on public.card_tags
  for delete to authenticated
  using ((select public.is_allowed()) and exists (
    select 1 from public.cards c where c.id = card_id and c.owner_id = (select auth.uid())));

-- 5. Права (нічого автоматично; revoke all прибирає TRUNCATE/REFERENCES/TRIGGER)
revoke all on public.cards, public.card_tags from anon, authenticated;

grant select, delete on public.cards to authenticated;
-- id, owner_id, created_at, updated_at клієнт не задає і не змінює
grant insert (group_id, member_id, album_id, caption, image_path, quantity, note)
  on public.cards to authenticated;
grant update (group_id, member_id, album_id, caption, image_path, quantity, note)
  on public.cards to authenticated;

grant select, insert, delete on public.card_tags to authenticated;

-- 6. Атомарні створення/оновлення картки разом із тегами (security invoker:
--    RLS і column grants викликача діють і всередині функцій; усе в одній транзакції).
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
revoke execute on function public.create_card(uuid, uuid, uuid, text, text, smallint, text, uuid[])
  from public, anon;
grant execute on function public.create_card(uuid, uuid, uuid, text, text, smallint, text, uuid[])
  to authenticated;

-- Повертає СТАРИЙ image_path (щоб сервер після успіху видалив старий файл).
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
revoke execute on function public.update_card(uuid, uuid, uuid, uuid, text, text, smallint, text, uuid[])
  from public, anon;
grant execute on function public.update_card(uuid, uuid, uuid, uuid, text, text, smallint, text, uuid[])
  to authenticated;

-- 7. Storage: bucket cards (варіант A: public read за точним URL; ≤1 МБ; webp/jpeg)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('cards', 'cards', true, 1048576, array['image/webp', 'image/jpeg'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- select (потрібен для remove/exists), insert, delete: лише своя папка і лише allowed.
-- UPDATE-політики немає навмисно: файли іммутабельні (upsert: false, нове фото = новий uuid).
drop policy if exists "cards_obj_select_own" on storage.objects;
create policy "cards_obj_select_own" on storage.objects for select to authenticated
  using (bucket_id = 'cards' and (storage.foldername(name))[1] = (select auth.uid())::text
         and (select public.is_allowed()));

drop policy if exists "cards_obj_insert_own" on storage.objects;
create policy "cards_obj_insert_own" on storage.objects for insert to authenticated
  with check (bucket_id = 'cards' and (storage.foldername(name))[1] = (select auth.uid())::text
              and (select public.is_allowed()));

drop policy if exists "cards_obj_delete_own" on storage.objects;
create policy "cards_obj_delete_own" on storage.objects for delete to authenticated
  using (bucket_id = 'cards' and (storage.foldername(name))[1] = (select auth.uid())::text
         and (select public.is_allowed()));

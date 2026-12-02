-- Етап 2: спільний каталог (групи, учасниці, альбоми, теги).
-- Виконується вручну в Supabase SQL Editor. Ідемпотентна.

-- 1. Групи
create table if not exists public.groups (
  id uuid primary key default gen_random_uuid(),
  name text not null check (name = btrim(name) and char_length(name) between 1 and 50),
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create unique index if not exists groups_name_lower_key on public.groups (lower(name));

-- 2. Учасниці (групу з учасницями видалити не можна: on delete restrict)
create table if not exists public.members (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete restrict,
  name text not null check (name = btrim(name) and char_length(name) between 1 and 50),
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  constraint members_id_group_key unique (id, group_id) -- для складеного FK з cards (етап 3)
);
create unique index if not exists members_group_name_lower_key on public.members (group_id, lower(name));

-- 3. Альбоми (on delete restrict, як і в учасниць)
create table if not exists public.albums (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete restrict,
  title text not null check (title = btrim(title) and char_length(title) between 1 and 100),
  year smallint check (year between 1990 and 2100),
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  constraint albums_id_group_key unique (id, group_id)
);
-- nulls not distinct (PG15+): альбом без року не можна додати двічі
create unique index if not exists albums_group_title_year_key
  on public.albums (group_id, lower(title), year) nulls not distinct;

-- 4. Теги
create table if not exists public.tags (
  id uuid primary key default gen_random_uuid(),
  name text not null check (name = btrim(name) and char_length(name) between 1 and 30),
  is_system boolean not null default false, -- клієнти не вставляють і не змінюють (немає в column grants)
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
alter table public.tags add column if not exists is_system boolean not null default false;
create unique index if not exists tags_name_lower_key on public.tags (lower(name));

-- Індекси під FK / RLS (members.group_id покривається унікальним індексом з group_id першим)
create index if not exists albums_group_id_idx    on public.albums (group_id);
create index if not exists groups_created_by_idx  on public.groups (created_by);
create index if not exists members_created_by_idx on public.members (created_by);
create index if not exists albums_created_by_idx  on public.albums (created_by);
create index if not exists tags_created_by_idx    on public.tags (created_by);

-- 5. RLS + політики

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

alter table public.members enable row level security;

drop policy if exists "members_select_allowed" on public.members;
create policy "members_select_allowed" on public.members
  for select to authenticated using ((select public.is_allowed()));

drop policy if exists "members_insert_own" on public.members;
create policy "members_insert_own" on public.members
  for insert to authenticated
  with check (created_by = (select auth.uid()) and (select public.is_allowed()));

drop policy if exists "members_update_own" on public.members;
create policy "members_update_own" on public.members
  for update to authenticated
  using (created_by = (select auth.uid()) and (select public.is_allowed()))
  with check (created_by = (select auth.uid()) and (select public.is_allowed()));

drop policy if exists "members_delete_own" on public.members;
create policy "members_delete_own" on public.members
  for delete to authenticated
  using (created_by = (select auth.uid()) and (select public.is_allowed()));

alter table public.albums enable row level security;

drop policy if exists "albums_select_allowed" on public.albums;
create policy "albums_select_allowed" on public.albums
  for select to authenticated using ((select public.is_allowed()));

drop policy if exists "albums_insert_own" on public.albums;
create policy "albums_insert_own" on public.albums
  for insert to authenticated
  with check (created_by = (select auth.uid()) and (select public.is_allowed()));

drop policy if exists "albums_update_own" on public.albums;
create policy "albums_update_own" on public.albums
  for update to authenticated
  using (created_by = (select auth.uid()) and (select public.is_allowed()))
  with check (created_by = (select auth.uid()) and (select public.is_allowed()));

drop policy if exists "albums_delete_own" on public.albums;
create policy "albums_delete_own" on public.albums
  for delete to authenticated
  using (created_by = (select auth.uid()) and (select public.is_allowed()));

alter table public.tags enable row level security;

drop policy if exists "tags_select_allowed" on public.tags;
create policy "tags_select_allowed" on public.tags
  for select to authenticated using ((select public.is_allowed()));

drop policy if exists "tags_insert_own" on public.tags;
create policy "tags_insert_own" on public.tags
  for insert to authenticated
  with check (created_by = (select auth.uid()) and (select public.is_allowed()));

drop policy if exists "tags_update_own" on public.tags;
create policy "tags_update_own" on public.tags
  for update to authenticated
  using (created_by = (select auth.uid()) and (select public.is_allowed()))
  with check (created_by = (select auth.uid()) and (select public.is_allowed()));

drop policy if exists "tags_delete_own" on public.tags;
create policy "tags_delete_own" on public.tags
  for delete to authenticated
  using (created_by = (select auth.uid()) and (select public.is_allowed()));

-- 6. Права: нічого не видається автоматично, а дефолт може містити TRUNCATE.
revoke all on public.groups, public.members, public.albums, public.tags from anon, authenticated;

grant select, delete on public.groups, public.members, public.albums, public.tags to authenticated;

-- Column-level insert/update: id, created_by, created_at клієнт не задає і не змінює.
grant insert (name)                  on public.groups  to authenticated;
grant insert (group_id, name)        on public.members to authenticated;
grant insert (group_id, title, year) on public.albums  to authenticated;
grant insert (name)                  on public.tags    to authenticated;

grant update (name)        on public.groups  to authenticated;
grant update (name)        on public.members to authenticated; -- group_id не змінюється
grant update (title, year) on public.albums  to authenticated;
grant update (name)        on public.tags    to authenticated;

-- 7. Системні теги (created_by = null; в SQL Editor auth.uid() теж null)
insert into public.tags (name, created_by, is_system) values
  ('Альбом', null, true), ('Івент', null, true), ('POB', null, true), ('Фансайн', null, true)
on conflict do nothing;
update public.tags set is_system = true where created_by is null;

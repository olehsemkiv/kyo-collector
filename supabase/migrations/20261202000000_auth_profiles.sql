-- Етап 1: білий список, профілі, auth hook, bucket avatars.
-- Виконується вручну в Supabase SQL Editor. Ідемпотентна.

-- 1. Білий список
create table if not exists public.allowed_emails (
  email text primary key check (email = lower(email)),
  created_at timestamptz not null default now()
);
alter table public.allowed_emails enable row level security;
revoke all on public.allowed_emails from anon, authenticated;
-- Політик немає навмисно: клієнти не читають/не пишуть; доступ лише через
-- security definer функції та SQL Editor.

-- 2. Хелпер для всіх RLS-політик
create or replace function public.is_allowed()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.allowed_emails
    where email = lower(coalesce(auth.jwt() ->> 'email', ''))
  );
$$;
revoke execute on function public.is_allowed() from public, anon;
grant execute on function public.is_allowed() to authenticated;

-- 3. Auth hook: Before User Created
create or replace function public.hook_before_user_created(event jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_email text := lower(event -> 'user' ->> 'email');
begin
  if v_email is null or not exists (select 1 from public.allowed_emails where email = v_email) then
    return jsonb_build_object('error', jsonb_build_object(
      'http_code', 403, 'message', 'Цей email не має доступу до kyo-collector'));
  end if;
  return '{}'::jsonb;
end $$;
revoke execute on function public.hook_before_user_created(jsonb) from public, anon, authenticated;
grant execute on function public.hook_before_user_created(jsonb) to supabase_auth_admin;
grant usage on schema public to supabase_auth_admin;

-- 4. Профілі
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text not null unique check (username ~ '^[a-z0-9_]{3,20}$'),
  display_name text not null check (char_length(display_name) between 1 and 50),
  avatar_url text,
  created_at timestamptz not null default now()
);
alter table public.profiles enable row level security;

drop policy if exists "profiles_select_allowed" on public.profiles;
create policy "profiles_select_allowed" on public.profiles
  for select to authenticated using ((select public.is_allowed()));

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own" on public.profiles
  for update to authenticated
  using (id = (select auth.uid()) and (select public.is_allowed()))
  with check (id = (select auth.uid()) and (select public.is_allowed()));
-- insert/delete політик немає: профіль створює лише тригер

-- обмежити, які колонки можна оновлювати
-- Нові проєкти Supabase не видають прав на таблиці автоматично: видаємо явно.
-- revoke all також забирає TRUNCATE/REFERENCES/TRIGGER, які обходять RLS.
revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
grant update (username, display_name, avatar_url) on public.profiles to authenticated;

-- avatar_url: лише NULL, public-аватар цього проєкту в папці власника, або Google-аватар.
create or replace function public.check_profile_avatar_url()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.avatar_url is distinct from old.avatar_url and new.avatar_url is not null then
    if not (
      new.avatar_url ~ ('^https://jjkwcfnszbroztphaaqi\.supabase\.co/storage/v1/object/public/avatars/'
                        || new.id::text || '/[0-9]+\.webp$')
      or new.avatar_url ~ '^https://lh3\.googleusercontent\.com/\S*$'
    ) then
      raise exception 'Недопустимий avatar_url' using errcode = '22023';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists profiles_check_avatar_url on public.profiles;
create trigger profiles_check_avatar_url before update on public.profiles
  for each row execute function public.check_profile_avatar_url();

-- 5. Тригер автостворення профілю
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
declare base text; candidate text; i int := 0;
begin
  base := left(regexp_replace(lower(split_part(coalesce(new.email, ''), '@', 1)), '[^a-z0-9_]', '', 'g'), 15);
  if char_length(base) < 3 then base := 'user'; end if;
  candidate := base;
  while exists (select 1 from public.profiles where username = candidate) loop
    i := i + 1; candidate := base || i::text;
  end loop;
  insert into public.profiles (id, username, display_name, avatar_url)
  values (
    new.id, candidate,
    left(coalesce(
      nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''),
      nullif(trim(new.raw_user_meta_data ->> 'name'), ''),
      candidate), 50),
    coalesce(new.raw_user_meta_data ->> 'avatar_url', new.raw_user_meta_data ->> 'picture')
  );
  return new;
end $$;
revoke execute on function public.handle_new_user() from public, anon, authenticated;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- 6. Storage: bucket avatars (public read, <=512 KB, лише зображення)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 524288, array['image/webp', 'image/jpeg', 'image/png'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- select (потрібен для remove/upsert), insert, update, delete: своя папка і лише allowed
drop policy if exists "avatars_select_own" on storage.objects;
create policy "avatars_select_own" on storage.objects for select to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text
         and (select public.is_allowed()));

drop policy if exists "avatars_insert_own" on storage.objects;
create policy "avatars_insert_own" on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text
              and (select public.is_allowed()));

drop policy if exists "avatars_update_own" on storage.objects;
create policy "avatars_update_own" on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text
         and (select public.is_allowed()));

drop policy if exists "avatars_delete_own" on storage.objects;
create policy "avatars_delete_own" on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text
         and (select public.is_allowed()));

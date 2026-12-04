-- Етап 18 (переробка профілю): улюблені учасниця й альбом у profiles; ліміт вітрини 12 -> 4.
-- Вручну в SQL Editor одним запуском. Ідемпотентна.
-- Сумісна зі старим кодом (старі select-и profiles перелічують колонки явно). Порядок: ця міграція -> деплой.

begin;

-- ===== 1. profiles: улюблені (FK, on delete set null) =====
alter table public.profiles add column if not exists favorite_member_id uuid;
alter table public.profiles add column if not exists favorite_album_id  uuid;

alter table public.profiles drop constraint if exists profiles_favorite_member_fkey;
alter table public.profiles add constraint profiles_favorite_member_fkey
  foreign key (favorite_member_id) references public.members(id) on delete set null;
alter table public.profiles drop constraint if exists profiles_favorite_album_fkey;
alter table public.profiles add constraint profiles_favorite_album_fkey
  foreign key (favorite_album_id) references public.albums(id) on delete set null;

create index if not exists profiles_favorite_member_idx on public.profiles (favorite_member_id)
  where favorite_member_id is not null;
create index if not exists profiles_favorite_album_idx on public.profiles (favorite_album_id)
  where favorite_album_id is not null;

comment on column public.profiles.favorite_member_id is 'Етап 18: улюблена учасниця (спільний каталог), null = не вибрано';
comment on column public.profiles.favorite_album_id  is 'Етап 18: улюблений альбом (спільний каталог), null = не вибрано';

-- ===== 2. Права: повний набір наново (RLS profiles_update_own без змін) =====
revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
grant update (username, display_name, avatar_url, favorite_member_id, favorite_album_id)
  on public.profiles to authenticated;
-- insert/delete не видаємо: профіль створює тригер.

-- ===== 3. Вітрина: ліміт 4 =====
-- 3a. Функція тригера: та сама, що в 20261212000000_showcase.sql, змінено лише число в перевірці.
create or replace function public.collection_items_featured_guard()
returns trigger language plpgsql set search_path = '' as $$
begin
  -- Статус став не «have» -> зірочка знімається мовчки (навіть якщо в тому ж update її ставили).
  if new.status <> 'have' then
    if new.status is distinct from old.status then
      new.featured_at := null;
      return new;
    end if;
    -- Статус не змінювався й не «have»: ставити зірочку не можна.
    if new.featured_at is not null and old.featured_at is null then
      raise exception 'kyo:featured_not_have' using errcode = '23514';
    end if;
    return new;
  end if;

  if new.featured_at is null then
    return new; -- знято (або й не було)
  end if;

  if old.featured_at is not null then
    new.featured_at := old.featured_at; -- повторна зірочка: порядок не змінюється
    return new;
  end if;

  -- null -> not null: ліміт 4 (advisory lock проти паралельних кліків)
  perform pg_advisory_xact_lock(hashtextextended('kyo:featured:' || new.user_id::text, 0));
  if (select count(*) from public.collection_items ci
       where ci.user_id = new.user_id and ci.featured_at is not null and ci.card_id <> new.card_id) >= 4 then
    raise exception 'kyo:featured_limit' using errcode = '23514';
  end if;
  new.featured_at := now(); -- клієнтське значення ігноруємо
  return new;
end $$;
revoke execute on function public.collection_items_featured_guard() from public, anon, authenticated;
comment on column public.collection_items.featured_at is
  'Момент додавання у вітрину (null = не у вітрині). Лише status = have, до 4 на користувача (тригер, етап 18)';

-- 3b. Дані: лишити 4 найновіші (порядок як у listShowcaseCards: featured_at desc, card_id desc)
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

commit;

notify pgrst, 'reload schema';

-- Відкат (не комітити): alter table public.profiles drop column favorite_member_id, drop column favorite_album_id;
-- grant update (username, display_name, avatar_url) як у 20261202; функцію тригера повернути з 20261212 (>= 12).
-- Зняті зірочки НЕ відновлюються: перед застосуванням зберегти знімок (supabase/dev/18_precheck.sql).

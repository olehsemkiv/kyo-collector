-- Етап E (фідбек №1, п. 4): вітрина — до 12 карток «В наявності», позначених зірочкою.
-- Вручну в SQL Editor одним запуском. Ідемпотентна. Даних не переносить (усі featured_at = null).
-- Сумісна зі старим кодом (нова колонка view дописана в кінець): спершу міграція, потім деплой.

-- ===== 1. Колонка й індекс =====
alter table public.collection_items add column if not exists featured_at timestamptz;
comment on column public.collection_items.featured_at is
  'Етап E: момент додавання у вітрину (null = не у вітрині). Лише status = have, до 12 на користувача (тригер)';
create index if not exists collection_items_user_featured_idx
  on public.collection_items (user_id, featured_at desc) where featured_at is not null;

-- ===== 2. Тригер: лише have, ліміт 12, час ставить сервер, зміна статусу знімає зірочку =====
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

  -- null -> not null: ліміт 12 (advisory lock проти паралельних кліків)
  perform pg_advisory_xact_lock(hashtextextended('kyo:featured:' || new.user_id::text, 0));
  if (select count(*) from public.collection_items ci
       where ci.user_id = new.user_id and ci.featured_at is not null and ci.card_id <> new.card_id) >= 12 then
    raise exception 'kyo:featured_limit' using errcode = '23514';
  end if;
  new.featured_at := now(); -- клієнтське значення ігноруємо
  return new;
end $$;
revoke execute on function public.collection_items_featured_guard() from public, anon, authenticated;
drop trigger if exists collection_items_featured_bu on public.collection_items;
create trigger collection_items_featured_bu before update of status, featured_at on public.collection_items
  for each row execute function public.collection_items_featured_guard();

-- ===== 3. Права: лише update нової колонки (revoke all для таблиці зроблено в C1) =====
grant update (featured_at) on public.collection_items to authenticated;
-- insert (featured_at) НЕ видаємо: нова картка ніколи не потрапляє у вітрину одразу.

-- ===== 4. View collection_cards: та сама форма + featured_at У КІНЦІ =====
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
  ci.featured_at
from public.collection_items ci
join public.cards c on c.id = ci.card_id
join public.groups g on g.id = c.group_id
left join public.members m on m.id = c.member_id
left join public.albums a on a.id = c.album_id;

revoke all on public.collection_cards from public, anon, authenticated;
grant select on public.collection_cards to authenticated;

notify pgrst, 'reload schema';

-- Відкат (не комітити; create or replace view колонку не прибирає, а drop column впаде через залежний view):
-- 1) drop view public.collection_cards;
-- 2) створити view знову за визначенням з 20261210000000_catalog_cards.sql (~рядок 242, без featured_at)
--    і повторити: revoke all on public.collection_cards from public, anon, authenticated;
--                 grant select on public.collection_cards to authenticated;
-- 3) drop trigger collection_items_featured_bu on public.collection_items;
--    drop function public.collection_items_featured_guard();
-- 4) drop index public.collection_items_user_featured_idx;
-- 5) alter table public.collection_items drop column featured_at;

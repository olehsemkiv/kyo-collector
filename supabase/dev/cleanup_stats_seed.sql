-- DEV ONLY. Прибирає seed етапу 5 (seed_stats.sql). Запускати в SQL Editor.
-- ЄДИНЕ місце налаштування: замініть REPLACE_ME на username (profiles.username).
-- Порядок: спершу seed-картки користувача, потім seed-каталог. Каталог '[seed] %' видаляється,
-- лише якщо на нього вже не посилаються жодні картки (свої несидові або іншого користувача);
-- інакше залишається і виводиться notice. Для другого seed-користувача запустіть cleanup для кожного username.
-- Картки seed_collection.sql (caption '[seed] …') прибирає cleanup_collection_seed.sql, тут вони не чіпаються.
-- Тому seed-групи можуть лишитися, якщо на них посилаються ті картки (буде notice).
do $$
declare
  v_username text := 'REPLACE_ME';   -- <== ТУТ
  v_owner uuid;
  v_deleted int;
  v_kept int;
begin
  select id into v_owner from public.profiles where username = v_username;
  if v_owner is null then
    raise exception 'profile not found for username %. Replace REPLACE_ME.', v_username;
  end if;

  -- cards_delete_guard: спершу записи колекції цих карток (усіх користувачів), потім самі картки
  delete from public.collection_items
    where card_id in (select id from public.cards where owner_id = v_owner and caption like '[seed] stats %');
  delete from public.cards where owner_id = v_owner and caption like '[seed] stats %';
  get diagnostics v_deleted = row_count;
  raise notice 'видалено seed-карток: %', v_deleted;

  -- Групи seed-каталогу, на які більше ніхто не посилається
  create temp table _seed_free_groups on commit drop as
    select g.id from public.groups g
    where g.name like '[seed] %'
      and not exists (select 1 from public.cards c where c.group_id = g.id);

  delete from public.albums  where group_id in (select id from _seed_free_groups);
  delete from public.members where group_id in (select id from _seed_free_groups);
  delete from public.groups  where id in (select id from _seed_free_groups);

  select count(*) into v_kept from public.groups where name like '[seed] %';
  if v_kept > 0 then
    raise notice 'seed-груп залишилось: % (на них ще посилаються картки інших користувачів або несидові)', v_kept;
  end if;
end $$;

-- DEV ONLY. Не міграція. Детермінований seed для перевірки статистики (етап 5).
-- Запускати в SQL Editor (роль postgres, RLS обходиться). Фото фіктивні (шляхи без файлів у Storage).
--
-- ЄДИНЕ місце налаштування: замініть REPLACE_ME нижче на свій username (profiles.username).
-- Каталог ідемпотентний (повторний запуск не дублює групи/учасниць/альбоми, у т.ч. для другого username).
-- Картки НЕ ідемпотентні: якщо '[seed] stats ' картки цього користувача вже є, скрипт зупиняється.
-- Якщо раніше запускали seed_collection.sql (120 карток), спершу виконайте його cleanup, інакше числа в UI не збігуться.
--
-- Потребує міграції C1 (collection_items). Усі записи мають status 'have' (статистика рахує лише його).
-- Очікувано (лише seed): 71 картка, 73 копії.
--   [seed] Alpha: 16 карток, 18 копій (One 6, Two 3, Three 3 (одна x3), без альбому 4; Ari 7, Bo 5, Ceya 2, без учасниці 2)
--   [seed] Beta:  55 карток, 55 копій (Beta 01..10 = 10, 9, ... 1)
--   [seed] Gamma: 0 карток (порожній стан сторінки групи)
do $$
declare
  v_username text := 'REPLACE_ME';   -- <== ТУТ
  v_owner uuid;
  g_alpha uuid; g_beta uuid; g_gamma uuid;
  v_album uuid; v_member uuid;
  v_alpha_albums text[] := array['[seed] Alpha One','[seed] Alpha Two','[seed] Alpha Three'];
  v_alpha_years  int[]  := array[2021, 2022, 2023];
  v_alpha_counts int[]  := array[6, 3, 3];
  v_alpha_members text[] := array['Ari','Ari','Ari','Ari','Ari','Ari','Ari','Bo','Bo','Bo','Bo','Bo','Ceya','Ceya',null,null];
  v_title text;
  n int; k int; i int := 0; qty int; idx int := 0;
  v_cards int; v_copies int; v_card uuid;
begin
  select id into v_owner from public.profiles where username = v_username;
  if v_owner is null then
    raise exception 'profile not found for username %. Replace REPLACE_ME.', v_username;
  end if;
  if exists (select 1 from public.cards where owner_id = v_owner and caption like '[seed] stats %')
     or exists (select 1 from public.collection_items i join public.cards c on c.id = i.card_id
                where i.user_id = v_owner and c.caption like '[seed] stats %') then
    raise exception 'stats seed cards already exist for %. Run cleanup_stats_seed.sql first.', v_username;
  end if;

  -- Каталог (created_by = власник, щоб cleanup і RLS поводилися як для звичайних записів)
  insert into public.groups (name, created_by) values
    ('[seed] Alpha', v_owner), ('[seed] Beta', v_owner), ('[seed] Gamma', v_owner)
  on conflict do nothing;
  select id into g_alpha from public.groups where lower(name) = lower('[seed] Alpha');
  select id into g_beta  from public.groups where lower(name) = lower('[seed] Beta');
  select id into g_gamma from public.groups where lower(name) = lower('[seed] Gamma');

  insert into public.members (group_id, name, created_by) values
    (g_alpha, 'Ari', v_owner), (g_alpha, 'Bo', v_owner), (g_alpha, 'Ceya', v_owner),
    (g_beta, 'Dana', v_owner), (g_beta, 'Eun', v_owner),
    (g_gamma, 'Gem', v_owner)
  on conflict do nothing;

  for n in 1..3 loop
    insert into public.albums (group_id, title, release_date, created_by)
    values (g_alpha, v_alpha_albums[n], make_date(v_alpha_years[n], 6, 1), v_owner) on conflict do nothing;
  end loop;
  for n in 1..10 loop
    insert into public.albums (group_id, title, release_date, created_by)
    values (g_beta, '[seed] Beta ' || lpad(n::text, 2, '0'), make_date(2014 + n, 6, 1), v_owner) on conflict do nothing;
  end loop;
  insert into public.albums (group_id, title, release_date, created_by)
  values (g_gamma, '[seed] Gamma One', make_date(2020, 6, 1), v_owner) on conflict do nothing;

  -- Alpha: 16 карток. Альбоми: One 6, Two 3, Three 3, без альбому 4; учасниці за v_alpha_members.
  for n in 1..4 loop
    v_title := case when n <= 3 then v_alpha_albums[n] else null end;
    v_album := null;
    if v_title is not null then
      select id into v_album from public.albums where group_id = g_alpha and title = v_title;
    end if;
    for k in 1..(case when n <= 3 then v_alpha_counts[n] else 4 end) loop
      i := i + 1; idx := idx + 1;
      v_member := null;
      if v_alpha_members[idx] is not null then
        select id into v_member from public.members where group_id = g_alpha and name = v_alpha_members[idx];
      end if;
      qty := case when n = 3 and k = 1 then 3 else 1 end;  -- одна картка Alpha Three має 3 копії
      insert into public.cards (owner_id, group_id, member_id, album_id, caption, image_path, created_at)
      values (v_owner, g_alpha, v_member, v_album,
              '[seed] stats ' || coalesce(replace(v_title, '[seed] ', ''), 'Alpha без альбому') || ' #' || k,
              v_owner::text || '/' || gen_random_uuid()::text || '.webp',
              now() - make_interval(mins => i))
      returning id into v_card;
      insert into public.collection_items (user_id, card_id, status, quantity, added_at)
      values (v_owner, v_card, 'have', qty, now() - make_interval(mins => i));
    end loop;
  end loop;

  -- Beta: Beta 01..10 = 10, 9, ... 1 карток; учасниці Dana/Eun по черзі; без альбому 0.
  for n in 1..10 loop
    v_title := '[seed] Beta ' || lpad(n::text, 2, '0');
    select id into v_album from public.albums where group_id = g_beta and title = v_title;
    for k in 1..(11 - n) loop
      i := i + 1;
      select id into v_member from public.members
        where group_id = g_beta and name = case when i % 2 = 0 then 'Dana' else 'Eun' end;
      insert into public.cards (owner_id, group_id, member_id, album_id, caption, image_path, created_at)
      values (v_owner, g_beta, v_member, v_album,
              '[seed] stats ' || replace(v_title, '[seed] ', '') || ' #' || k,
              v_owner::text || '/' || gen_random_uuid()::text || '.webp',
              now() - make_interval(mins => i))
      returning id into v_card;
      insert into public.collection_items (user_id, card_id, status, quantity, added_at)
      values (v_owner, v_card, 'have', 1, now() - make_interval(mins => i));
    end loop;
  end loop;

  select count(*), coalesce(sum(i.quantity), 0) into v_cards, v_copies
    from public.collection_items i join public.cards c on c.id = i.card_id
    where i.user_id = v_owner and c.caption like '[seed] stats %';
  raise notice 'seed для %: % карток, % копій (очікується 71 / 73)', v_username, v_cards, v_copies;
end $$;

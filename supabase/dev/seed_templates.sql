-- DEV ONLY. Не міграція. Тестові темплейти для етапу F (потребує міграції 20261213000000_templates.sql
-- та карток '[seed] …' з seed_collection.sql / seed_stats.sql — будь-якого власника).
-- Замініть REPLACE_ME_A / REPLACE_ME_B на username двох користувачів (можна однакові: тоді saves не створюється).
--   [seed] Дискографія — автор A: до 5 розділів за альбомами (до 8 карток у кожному).
--   [seed] Мікс        — автор B: до 3 розділів за гуртами (до 6 карток).
--   B додає собі «[seed] Дискографія» (template_saves).
-- Запускати в SQL Editor (роль postgres). Повторний запуск зупиняється: спершу cleanup_templates_seed.sql.
do $$
declare
  v_a_name text := 'REPLACE_ME_A';
  v_b_name text := 'REPLACE_ME_B';
  v_a uuid; v_b uuid; v_t uuid; v_sec uuid; r record; pos int;
begin
  select id into v_a from public.profiles where username = v_a_name;
  select id into v_b from public.profiles where username = v_b_name;
  if v_a is null or v_b is null then
    raise exception 'profile not found (A=%, B=%). Replace REPLACE_ME_A / REPLACE_ME_B.', v_a_name, v_b_name;
  end if;
  if exists (select 1 from public.templates where title like '[seed] %') then
    raise exception 'seed templates already exist. Run cleanup_templates_seed.sql first.';
  end if;

  -- 1. «Дискографія»: розділи за альбомами
  insert into public.templates (title, description, created_by)
  values ('[seed] Дискографія', 'Тестовий темплейт: розділ на кожен альбом', v_a) returning id into v_t;
  pos := 0;
  for r in
    select a.id, a.title, a.year from public.albums a
     where exists (select 1 from public.cards c where c.album_id = a.id and c.caption like '[seed] %')
     order by a.year nulls last, a.title limit 5
  loop
    pos := pos + 1;
    insert into public.template_sections (template_id, title, position, album_id)
    values (v_t, replace(r.title, '[seed] ', ''), pos, r.id) returning id into v_sec;
    insert into public.template_cards (template_id, section_id, card_id, position)
    select v_t, v_sec, q.id, row_number() over (order by q.caption)
      from (select c.id, c.caption from public.cards c
             where c.album_id = r.id and c.caption like '[seed] %'
             order by c.caption limit 8) q;
  end loop;

  -- 2. «Мікс»: розділи за гуртами, картки, яких немає в інших розділах цього темплейту
  insert into public.templates (title, description, created_by)
  values ('[seed] Мікс', null, v_b) returning id into v_t;
  pos := 0;
  for r in
    select g.id, g.name from public.groups g
     where exists (select 1 from public.cards c where c.group_id = g.id and c.caption like '[seed] %')
     order by g.name limit 3
  loop
    pos := pos + 1;
    insert into public.template_sections (template_id, title, position)
    values (v_t, replace(r.name, '[seed] ', ''), pos) returning id into v_sec;
    insert into public.template_cards (template_id, section_id, card_id, position)
    select v_t, v_sec, q.id, row_number() over (order by q.caption)
      from (select c.id, c.caption from public.cards c
             where c.group_id = r.id and c.caption like '[seed] %'
             order by c.caption limit 6) q;
  end loop;

  -- 3. B додає собі темплейт A
  if v_a <> v_b then
    insert into public.template_saves (user_id, template_id)
    select v_b, t.id from public.templates t where t.title = '[seed] Дискографія';
  end if;

  raise notice 'seed-темплейтів: %, карток у темплейтах: %',
    (select count(*) from public.templates where title like '[seed] %'),
    (select count(*) from public.template_cards tc join public.templates t on t.id = tc.template_id
      where t.title like '[seed] %');
end $$;

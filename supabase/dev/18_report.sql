-- Етап 18: REPORT-перевірка ПІСЛЯ міграції. Усе відкочується (завершується raise exception 'REPORT ...').
-- Результат у тексті помилки. Очікування: усі t* = true.
do $$
declare
  v_g uuid;
  v_m uuid;
  v_a uuid;
  v_uid uuid;
  v_fm uuid;
  v_fa uuid;
  r jsonb := '{}'::jsonb;
begin
  -- t1: не більше 4 зірочок на користувача
  r := r || jsonb_build_object('t1_max_featured_le_4', coalesce((
    select max(c) from (
      select count(*) as c from public.collection_items where featured_at is not null group by user_id
    ) s), 0) <= 4);

  -- t2: права
  r := r || jsonb_build_object(
    't2_member_update', has_column_privilege('authenticated', 'public.profiles', 'favorite_member_id', 'UPDATE'),
    't2_album_update', has_column_privilege('authenticated', 'public.profiles', 'favorite_album_id', 'UPDATE'),
    't2_member_insert_false', not has_column_privilege('authenticated', 'public.profiles', 'favorite_member_id', 'INSERT'),
    't2_anon_select_false', not has_table_privilege('anon', 'public.profiles', 'SELECT'),
    't2_truncate_false', not has_table_privilege('authenticated', 'public.profiles', 'TRUNCATE'));

  -- t3: видалення учасниці/альбому обнуляє улюблене
  select id into v_uid from public.profiles limit 1;
  if v_uid is not null then
    insert into public.groups (name, kind) values ('[report] 18', 'group') returning id into v_g;
    insert into public.members (group_id, name) values (v_g, 'M') returning id into v_m;
    insert into public.albums (group_id, title) values (v_g, 'A') returning id into v_a;
    update public.profiles set favorite_member_id = v_m, favorite_album_id = v_a where id = v_uid;
    delete from public.members where id = v_m;
    delete from public.albums where id = v_a;
    select favorite_member_id, favorite_album_id into v_fm, v_fa from public.profiles where id = v_uid;
    r := r || jsonb_build_object('t3_set_null', v_fm is null and v_fa is null);
  end if;

  -- t4: ліміт 4 у тригері
  r := r || jsonb_build_object('t4_guard_limit_4',
    (select prosrc like '%>= 4%' and prosrc like '%kyo:featured_limit%'
       from pg_proc where proname = 'collection_items_featured_guard'
         and pronamespace = 'public'::regnamespace));

  -- t5: FK on delete set null
  r := r || jsonb_build_object(
    't5_member_fk', (select pg_get_constraintdef(oid) ilike '%ON DELETE SET NULL%'
                       from pg_constraint where conname = 'profiles_favorite_member_fkey'),
    't5_album_fk', (select pg_get_constraintdef(oid) ilike '%ON DELETE SET NULL%'
                      from pg_constraint where conname = 'profiles_favorite_album_fkey'));

  raise exception 'REPORT %', r::text;
end $$;

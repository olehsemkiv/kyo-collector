-- Етап K: REPORT-перевірка. Усе відкочується (завершується raise exception 'REPORT ...').
-- Запускати ПІСЛЯ міграції 1 (stage 1) і ще раз ПІСЛЯ міграції 2 (stage 2).
-- Результат у тексті помилки; у SQL Editor auth.uid() = null, тож created_by = null.
-- Очікування прав: year INSERT/UPDATE для authenticated = true після міграції 1, false після міграції 2.
do $$
declare
  v_g uuid;
  v_a uuid;
  v_b uuid;
  r jsonb := '{}'::jsonb;
  v_year smallint;
begin
  insert into public.groups (name, kind) values ('[report] K', 'group') returning id into v_g;

  -- 1. рік без дати -> null
  insert into public.albums (group_id, title, year, release_date)
  values (v_g, 'A1', 2020, null) returning id, year into v_a, v_year;
  r := r || jsonb_build_object('t1_year_only_erased', v_year is null);

  -- 2. дата перекриває чужий рік
  insert into public.albums (group_id, title, year, release_date)
  values (v_g, 'A2', 1999, '2023-05-10') returning id, year into v_b, v_year;
  r := r || jsonb_build_object('t2_year_from_date', v_year = 2023);

  -- 3. зміна й очищення дати
  update public.albums set release_date = '2021-01-01' where id = v_b returning year into v_year;
  r := r || jsonb_build_object('t3a_update_date', v_year = 2021);
  update public.albums set release_date = null where id = v_b returning year into v_year;
  r := r || jsonb_build_object('t3b_clear_date', v_year is null);

  -- 4. пряма зміна year ігнорується
  update public.albums set year = 2030 where id = v_a returning year into v_year;
  r := r || jsonb_build_object('t4_direct_year_ignored', v_year is null);

  -- 5. дата поза 1990..2100 -> check_violation
  begin
    insert into public.albums (group_id, title, release_date) values (v_g, 'A5', '1985-01-01');
    r := r || jsonb_build_object('t5_range_check', false);
  exception when check_violation then
    r := r || jsonb_build_object('t5_range_check', true);
  end;

  -- 6. унікальність: однакова назва без дати -> 23505; з різними роками -> ок
  begin
    insert into public.albums (group_id, title) values (v_g, 'A1');
    r := r || jsonb_build_object('t6a_dup_no_date', false);
  exception when unique_violation then
    r := r || jsonb_build_object('t6a_dup_no_date', true);
  end;
  begin
    insert into public.albums (group_id, title, release_date) values (v_g, 'Same', '2020-01-01');
    insert into public.albums (group_id, title, release_date) values (v_g, 'Same', '2021-01-01');
    r := r || jsonb_build_object('t6b_same_title_diff_years', true);
  exception when unique_violation then
    r := r || jsonb_build_object('t6b_same_title_diff_years', false);
  end;

  -- 7. інваріант по всій таблиці
  r := r || jsonb_build_object('t7_invariant_violations',
    (select count(*) from public.albums
      where year is distinct from extract(year from release_date)::smallint));

  -- 8. тригер і check
  r := r || jsonb_build_object(
    't8_trigger_exists', exists (select 1 from pg_trigger
      where tgname = 'albums_year_from_date_biu' and tgrelid = 'public.albums'::regclass),
    't8_old_check_gone', not exists (select 1 from pg_constraint
      where conname = 'albums_release_date_check' and conrelid = 'public.albums'::regclass),
    't8_new_check_exists', exists (select 1 from pg_constraint
      where conname = 'albums_year_from_date_check' and conrelid = 'public.albums'::regclass));

  -- 9. права
  r := r || jsonb_build_object(
    't9_truncate_auth', has_table_privilege('authenticated', 'public.albums', 'TRUNCATE'),
    't9_anon_select', has_table_privilege('anon', 'public.albums', 'SELECT'),
    't9_release_date_insert', has_column_privilege('authenticated', 'public.albums', 'release_date', 'INSERT'),
    't9_year_insert', has_column_privilege('authenticated', 'public.albums', 'year', 'INSERT'),
    't9_year_update', has_column_privilege('authenticated', 'public.albums', 'year', 'UPDATE'),
    't9_fn_execute_auth', has_function_privilege('authenticated', 'public.albums_year_from_date()', 'EXECUTE'));

  raise exception 'REPORT %', r;
end $$;

-- Етап 23: REPORT-перевірка ПІСЛЯ міграції 20261221000000_group_photo_album_color.sql.
-- Усе відкочується (завершується raise exception 'REPORT ...'). Результат у тексті помилки; очікування: усі t* = true.
do $$
declare
  v_uid uuid;
  v_other uuid := gen_random_uuid();
  v_g uuid;
  v_a uuid;
  v_path text;
  v_color text;
  v_state text;
  r jsonb := '{}'::jsonb;
begin
  -- t1: колонки
  r := r || jsonb_build_object(
    't1_groups_photo_path', exists (select 1 from information_schema.columns
      where table_schema = 'public' and table_name = 'groups' and column_name = 'photo_path'),
    't1_albums_cover_color', exists (select 1 from information_schema.columns
      where table_schema = 'public' and table_name = 'albums' and column_name = 'cover_color'));

  -- t2: права
  r := r || jsonb_build_object(
    't2_group_photo_update', has_column_privilege('authenticated', 'public.groups', 'photo_path', 'UPDATE'),
    't2_color_update', has_column_privilege('authenticated', 'public.albums', 'cover_color', 'UPDATE'),
    't2_group_photo_insert_false', not has_column_privilege('authenticated', 'public.groups', 'photo_path', 'INSERT'),
    't2_color_insert_false', not has_column_privilege('authenticated', 'public.albums', 'cover_color', 'INSERT'),
    't2_groups_truncate_false', not has_table_privilege('authenticated', 'public.groups', 'TRUNCATE'),
    't2_albums_truncate_false', not has_table_privilege('authenticated', 'public.albums', 'TRUNCATE'),
    't2_anon_select_false', not has_table_privilege('anon', 'public.groups', 'SELECT'));

  -- Далі працюємо від імені першого профілю (рядки створюються й відкочуються).
  select id into v_uid from public.profiles limit 1;
  if v_uid is null then
    raise exception 'REPORT %', (r || jsonb_build_object('skipped', 'no profiles'))::text;
  end if;
  perform set_config('request.jwt.claims', json_build_object('sub', v_uid, 'role', 'authenticated')::text, true);
  insert into public.groups (name, kind, created_by) values ('[report] 23', 'group', v_uid) returning id into v_g;
  insert into public.albums (group_id, title, created_by) values (v_g, 'A', v_uid) returning id into v_a;

  -- t3: check кольору відкидає '#FFF' і 'red', приймає '#a1b2c3'
  begin
    update public.albums set cover_color = '#FFF' where id = v_a;
    r := r || jsonb_build_object('t3_check_rejects_short', false);
  exception when check_violation then
    r := r || jsonb_build_object('t3_check_rejects_short', true);
  end;
  begin
    update public.albums set cover_color = 'red' where id = v_a;
    r := r || jsonb_build_object('t3_check_rejects_name', false);
  exception when check_violation then
    r := r || jsonb_build_object('t3_check_rejects_name', true);
  end;
  update public.albums set cover_color = '#a1b2c3' where id = v_a;
  r := r || jsonb_build_object('t3_check_accepts_hex', (select cover_color from public.albums where id = v_a) = '#a1b2c3');

  -- t4: заміна обкладинки разом з кольором ставить новий колір (навіть такий самий hex не стирається)
  update public.albums set cover_path = v_uid::text || '/' || gen_random_uuid()::text || '.webp',
                           cover_color = '#112233' where id = v_a;
  update public.albums set cover_path = v_uid::text || '/' || gen_random_uuid()::text || '.webp',
                           cover_color = '#112233' where id = v_a;
  select cover_color into v_color from public.albums where id = v_a;
  r := r || jsonb_build_object('t4_keep_same_color_on_replace', v_color = '#112233');

  -- t5: заміна без кольору колір не чіпає (задокументована поведінка для старого коду)
  update public.albums set cover_path = v_uid::text || '/' || gen_random_uuid()::text || '.webp' where id = v_a;
  select cover_color into v_color from public.albums where id = v_a;
  r := r || jsonb_build_object('t5_replace_without_color_keeps', v_color = '#112233');

  -- t6: прибирання обкладинки скидає колір
  update public.albums set cover_path = null where id = v_a;
  select cover_color into v_color from public.albums where id = v_a;
  r := r || jsonb_build_object('t6_reset_on_remove', v_color is null);

  -- t7: фото гурту: власний шлях ок, чужий -> kyo:image_not_own, поганий формат -> check
  update public.groups set photo_path = v_uid::text || '/' || gen_random_uuid()::text || '.webp' where id = v_g;
  r := r || jsonb_build_object('t7_own_path_ok', (select photo_path is not null from public.groups where id = v_g));
  begin
    update public.groups set photo_path = v_other::text || '/' || gen_random_uuid()::text || '.webp' where id = v_g;
    r := r || jsonb_build_object('t7_foreign_path_rejected', false);
  exception when others then
    get stacked diagnostics v_state = message_text;
    r := r || jsonb_build_object('t7_foreign_path_rejected', v_state like '%kyo:image_not_own%');
  end;
  begin
    update public.groups set photo_path = v_uid::text || '/bad.png' where id = v_g;
    r := r || jsonb_build_object('t7_bad_format_rejected', false);
  exception when check_violation then
    r := r || jsonb_build_object('t7_bad_format_rejected', true);
  end;

  -- t8: функція скидання не виконується клієнтом
  r := r || jsonb_build_object('t8_fn_not_executable',
    not has_function_privilege('authenticated', 'public.albums_cover_color_reset()', 'EXECUTE'));

  raise exception 'REPORT %', r::text;
end $$;

-- Етап 24: REPORT-перевірка ПІСЛЯ міграції 20261222000000_dynamic_templates.sql. Усе відкочується
-- (завершується raise exception 'REPORT ...'). Результат — у тексті помилки. Очікування: усі t* = true.
-- Дані: гурт G (учасниці A, B, C), альбоми X (2024) і Y (2023), теги POB і JP, 7 карток; другий гурт, соло.
do $$
declare
  v_uid uuid;
  v_email text;
  v_other uuid := gen_random_uuid();
  v_g uuid; v_g2 uuid; v_solo uuid;
  v_a uuid; v_b uuid; v_c uuid; v_x uuid; v_s uuid;
  v_ax uuid; v_ay uuid;
  v_pob uuid; v_jp uuid;
  c1 uuid; c2 uuid; c3 uuid; c4 uuid; c5 uuid; c6 uuid; c7 uuid;
  v_t uuid; v_t2 uuid; v_tm uuid;
  v_n int;
  v_msg text;
  v_row record;
  v_mt int;
  v_have boolean;
  v_sections jsonb;
  r jsonb := '{}'::jsonb;
begin
  -- Відкладені constraint trigger-и каталогу (юніти) інакше не спрацюють: блок відкочується до commit.
  set constraints all immediate;

  -- t1: колонки
  r := r || jsonb_build_object(
    't1_kind', exists (select 1 from information_schema.columns
      where table_schema = 'public' and table_name = 'templates' and column_name = 'kind'),
    't1_rule_cols_9', (select count(*) = 9 from information_schema.columns
      where table_schema = 'public' and table_name = 'templates'
        and column_name in ('kind', 'rule_group_id', 'rule_member_ids', 'rule_album_ids', 'rule_album_none',
                            'rule_exclude_album_ids', 'rule_exclude_album_none', 'rule_tag_ids', 'rule_exclude_tag_ids')));

  -- t2: права
  r := r || jsonb_build_object(
    't2_update_rule_members', has_column_privilege('authenticated', 'public.templates', 'rule_member_ids', 'UPDATE'),
    't2_insert_kind', has_column_privilege('authenticated', 'public.templates', 'kind', 'INSERT'),
    't2_anon_update_false', not has_column_privilege('anon', 'public.templates', 'rule_member_ids', 'UPDATE'),
    't2_anon_insert_false', not has_column_privilege('anon', 'public.templates', 'kind', 'INSERT'),
    't2_truncate_false', not has_table_privilege('authenticated', 'public.templates', 'TRUNCATE'),
    't2_anon_select_false', not has_table_privilege('anon', 'public.templates', 'SELECT'),
    't2_rls', (select relrowsecurity from pg_class where oid = 'public.templates'::regclass),
    't2_fn_auth', has_function_privilege('authenticated',
        'public.template_rule_match(uuid, uuid[], uuid[], boolean, uuid[], boolean, uuid[], uuid[])', 'EXECUTE')
      and has_function_privilege('authenticated',
        'public.template_rule_items(uuid, uuid, uuid[], uuid[], boolean, uuid[], boolean, uuid[], uuid[], int)', 'EXECUTE')
      and has_function_privilege('authenticated',
        'public.save_dynamic_template(uuid, text, text, uuid, uuid[], uuid[], boolean, uuid[], boolean, uuid[], uuid[])', 'EXECUTE')
      and has_function_privilege('authenticated', 'public.freeze_template(uuid, jsonb)', 'EXECUTE')
      and has_function_privilege('authenticated', 'public.save_template(uuid, text, text, jsonb)', 'EXECUTE')
      and has_function_privilege('authenticated', 'public.template_list(uuid, text, uuid)', 'EXECUTE'),
    't2_fn_anon_false', not (has_function_privilege('anon',
        'public.template_rule_match(uuid, uuid[], uuid[], boolean, uuid[], boolean, uuid[], uuid[])', 'EXECUTE')
      or has_function_privilege('anon',
        'public.template_rule_items(uuid, uuid, uuid[], uuid[], boolean, uuid[], boolean, uuid[], uuid[], int)', 'EXECUTE')
      or has_function_privilege('anon',
        'public.save_dynamic_template(uuid, text, text, uuid, uuid[], uuid[], boolean, uuid[], boolean, uuid[], uuid[])', 'EXECUTE')
      or has_function_privilege('anon', 'public.freeze_template(uuid, jsonb)', 'EXECUTE')
      or has_function_privilege('anon', 'public.save_template(uuid, text, text, jsonb)', 'EXECUTE')
      or has_function_privilege('anon', 'public.template_list(uuid, text, uuid)', 'EXECUTE')),
    't2_trigger_fn_closed', not (has_function_privilege('authenticated', 'public.templates_rule_refs()', 'EXECUTE')
      or has_function_privilege('authenticated', 'public.templates_kind_guard()', 'EXECUTE')
      or has_function_privilege('authenticated', 'public.template_sections_kind_guard()', 'EXECUTE')),
    't2_list_one_overload', (select count(*) = 1 from pg_proc
      where pronamespace = 'public'::regnamespace and proname = 'template_list'));

  -- t3: існуючі темплейти лишилися звичайними
  r := r || jsonb_build_object(
    't3_all_existing_manual', (select count(*) = 0 from public.templates where kind <> 'manual'));

  select p.id into v_uid from public.profiles p limit 1;
  select a.email into v_email from public.allowed_emails a limit 1;
  if v_uid is null or v_email is null then
    raise exception 'REPORT % (немає профілів або allowed_emails для тестових даних)', r::text;
  end if;
  perform set_config('request.jwt.claims',
    json_build_object('sub', v_uid, 'role', 'authenticated', 'email', v_email)::text, true);

  -- Допоміжні функції (у тимчасовій схемі, відкочуються разом із блоком)
  create function pg_temp.mt(g uuid, m uuid[], a uuid[], an boolean, ea uuid[], ean boolean, t uuid[], et uuid[])
    returns uuid[] language sql as $f$
    select coalesce(array_agg(x order by x), '{}'::uuid[]) from public.template_rule_match(g, m, a, an, ea, ean, t, et) x
  $f$;
  create function pg_temp.srt(variadic ids uuid[]) returns uuid[] language sql as $f$
    select coalesce(array(select unnest(ids) order by 1), '{}'::uuid[])
  $f$;

  -- Тестові дані
  insert into public.groups (name, kind) values ('[report] 24', 'group') returning id into v_g;
  insert into public.groups (name, kind) values ('[report] 24b', 'group') returning id into v_g2;
  insert into public.groups (name, kind) values ('[report] 24 solo', 'solo') returning id into v_solo;
  insert into public.members (group_id, name) values (v_g, 'Gaeul') returning id into v_a;
  insert into public.members (group_id, name) values (v_g, 'Yujin') returning id into v_b;
  insert into public.members (group_id, name) values (v_g, 'Rei') returning id into v_c;
  insert into public.members (group_id, name) values (v_g2, 'Other') returning id into v_x;
  select m.id into v_s from public.members m where m.group_id = v_solo;
  insert into public.albums (group_id, title, release_date) values (v_g, 'Love Dive', '2024-05-01') returning id into v_ax;
  insert into public.albums (group_id, title, release_date) values (v_g, 'Wave', '2023-01-01') returning id into v_ay;
  insert into public.tags (name) values ('[report] POB') returning id into v_pob;
  insert into public.tags (name) values ('[report] JP') returning id into v_jp;

  -- c1: A, X, POB | c2: A, Y, POB+JP | c3: A, без альбому, без тегів | c4: юніт A+B, X, без тегів
  -- c5: уся група, X, POB | c6: C, X, POB | c7: A, без альбому, POB
  insert into public.cards (owner_id, group_id, member_id, album_id, caption, image_path)
  values (v_uid, v_g, v_a, v_ax, '[report] c1', v_uid::text || '/' || gen_random_uuid()::text || '.webp') returning id into c1;
  insert into public.cards (owner_id, group_id, member_id, album_id, caption, image_path)
  values (v_uid, v_g, v_a, v_ay, '[report] c2', v_uid::text || '/' || gen_random_uuid()::text || '.webp') returning id into c2;
  insert into public.cards (owner_id, group_id, member_id, album_id, caption, image_path)
  values (v_uid, v_g, v_a, null, '[report] c3', v_uid::text || '/' || gen_random_uuid()::text || '.webp') returning id into c3;
  insert into public.cards (owner_id, group_id, member_id, album_id, caption, image_path)
  values (v_uid, v_g, null, v_ax, '[report] c4', v_uid::text || '/' || gen_random_uuid()::text || '.webp') returning id into c4;
  insert into public.card_members (card_id, member_id) values (c4, v_a), (c4, v_b);
  insert into public.cards (owner_id, group_id, member_id, album_id, caption, image_path)
  values (v_uid, v_g, null, v_ax, '[report] c5', v_uid::text || '/' || gen_random_uuid()::text || '.webp') returning id into c5;
  insert into public.cards (owner_id, group_id, member_id, album_id, caption, image_path)
  values (v_uid, v_g, v_c, v_ax, '[report] c6', v_uid::text || '/' || gen_random_uuid()::text || '.webp') returning id into c6;
  insert into public.cards (owner_id, group_id, member_id, album_id, caption, image_path)
  values (v_uid, v_g, v_a, null, '[report] c7', v_uid::text || '/' || gen_random_uuid()::text || '.webp') returning id into c7;
  insert into public.card_tags (card_id, tag_id) values (c1, v_pob), (c2, v_pob), (c2, v_jp), (c5, v_pob), (c6, v_pob), (c7, v_pob);
  insert into public.collection_items (user_id, card_id, status, quantity) values (v_uid, c1, 'have', 1);
  insert into public.collection_items (user_id, card_id, status, quantity) values (v_uid, c4, 'shipping', 1);

  -- t4: підбір карток (кожен рядок таблиці 3.3 плану)
  r := r || jsonb_build_object(
    't4_all', pg_temp.mt(v_g, '{}', '{}', false, '{}', false, '{}', '{}') = pg_temp.srt(c1, c2, c3, c4, c5, c6, c7),
    't4_member_a_unit_in_group_out', pg_temp.mt(v_g, array[v_a], '{}', false, '{}', false, '{}', '{}') = pg_temp.srt(c1, c2, c3, c4, c7),
    't4_member_b_unit_only', pg_temp.mt(v_g, array[v_b], '{}', false, '{}', false, '{}', '{}') = pg_temp.srt(c4),
    't4_members_a_b_unit_once', pg_temp.mt(v_g, array[v_a, v_b], '{}', false, '{}', false, '{}', '{}') = pg_temp.srt(c1, c2, c3, c4, c7),
    't4_tag_include', pg_temp.mt(v_g, '{}', '{}', false, '{}', false, array[v_pob], '{}') = pg_temp.srt(c1, c2, c5, c6, c7),
    't4_tag_exclude_wins', pg_temp.mt(v_g, '{}', '{}', false, '{}', false, array[v_pob], array[v_jp]) = pg_temp.srt(c1, c5, c6, c7),
    't4_untagged_in_exclude_only', pg_temp.mt(v_g, '{}', '{}', false, '{}', false, '{}', array[v_jp]) = pg_temp.srt(c1, c3, c4, c5, c6, c7),
    't4_untagged_out_of_include', not (c3 = any(pg_temp.mt(v_g, '{}', '{}', false, '{}', false, array[v_pob], '{}'))),
    't4_exclude_album_keeps_none', pg_temp.mt(v_g, '{}', '{}', false, array[v_ay], false, '{}', '{}') = pg_temp.srt(c1, c3, c4, c5, c6, c7),
    't4_exclude_none', pg_temp.mt(v_g, '{}', '{}', false, '{}', true, '{}', '{}') = pg_temp.srt(c1, c2, c4, c5, c6),
    't4_only_none', pg_temp.mt(v_g, '{}', '{}', true, '{}', false, '{}', '{}') = pg_temp.srt(c3, c7),
    't4_only_x_and_none', pg_temp.mt(v_g, '{}', array[v_ax], true, '{}', false, '{}', '{}') = pg_temp.srt(c1, c3, c4, c5, c6, c7),
    't4_only_y', pg_temp.mt(v_g, '{}', array[v_ay], false, '{}', false, '{}', '{}') = pg_temp.srt(c2),
    't4_combo', pg_temp.mt(v_g, array[v_a], array[v_ax], false, '{}', false, array[v_pob], '{}') = pg_temp.srt(c1),
    't4_other_group_empty', pg_temp.mt(v_g2, '{}', '{}', false, '{}', false, '{}', '{}') = '{}',
    't4_no_group_empty', pg_temp.mt(null, '{}', '{}', false, '{}', false, '{}', '{}') = '{}');

  -- t5: тригери на templates (запис від імені автора без зміни ролі)
  begin
    insert into public.templates (title, kind, rule_group_id, rule_member_ids) values ('[report] bad', 'dynamic', v_g, array[v_x]);
    r := r || jsonb_build_object('t5_bad_ref_member', false);
  exception when others then
    get stacked diagnostics v_msg = message_text;
    r := r || jsonb_build_object('t5_bad_ref_member', v_msg = 'kyo:template_rule_bad_ref');
  end;
  begin
    insert into public.templates (title, kind, rule_group_id, rule_album_ids) values ('[report] bad', 'dynamic', v_g, array[gen_random_uuid()]);
    r := r || jsonb_build_object('t5_bad_ref_album', false);
  exception when others then
    get stacked diagnostics v_msg = message_text;
    r := r || jsonb_build_object('t5_bad_ref_album', v_msg = 'kyo:template_rule_bad_ref');
  end;
  begin
    insert into public.templates (title, kind, rule_group_id, rule_tag_ids) values ('[report] bad', 'dynamic', v_g, array[gen_random_uuid()]);
    r := r || jsonb_build_object('t5_bad_ref_tag', false);
  exception when others then
    get stacked diagnostics v_msg = message_text;
    r := r || jsonb_build_object('t5_bad_ref_tag', v_msg = 'kyo:template_rule_bad_ref');
  end;
  begin
    insert into public.templates (title, kind, rule_group_id) values ('[report] bad', 'dynamic', gen_random_uuid());
    r := r || jsonb_build_object('t5_bad_ref_group', false);
  exception when others then
    get stacked diagnostics v_msg = message_text;
    r := r || jsonb_build_object('t5_bad_ref_group', v_msg = 'kyo:template_rule_bad_ref');
  end;
  if v_s is null then
    r := r || jsonb_build_object('t5_solo_members', false, 't5_note', 'учасницю соло не створено тригером: тест неможливий');
  else
    begin
      insert into public.templates (title, kind, rule_group_id, rule_member_ids) values ('[report] bad', 'dynamic', v_solo, array[v_s]);
      r := r || jsonb_build_object('t5_solo_members', false);
    exception when others then
      get stacked diagnostics v_msg = message_text;
      r := r || jsonb_build_object('t5_solo_members', v_msg = 'kyo:template_rule_solo_members');
    end;
  end if;
  begin
    insert into public.templates (title, kind, rule_group_id, rule_album_ids, rule_exclude_album_ids)
    values ('[report] bad', 'dynamic', v_g, array[v_ax], array[v_ay]);
    r := r || jsonb_build_object('t5_albums_both', false);
  exception when check_violation then
    get stacked diagnostics v_msg = constraint_name;
    r := r || jsonb_build_object('t5_albums_both', v_msg = 'templates_rule_albums_check');
  end;
  begin
    insert into public.templates (title, kind, rule_group_id, rule_album_none, rule_exclude_album_none)
    values ('[report] bad', 'dynamic', v_g, true, true);
    r := r || jsonb_build_object('t5_albums_none_both', false);
  exception when check_violation then
    get stacked diagnostics v_msg = constraint_name;
    r := r || jsonb_build_object('t5_albums_none_both', v_msg = 'templates_rule_albums_check');
  end;
  begin
    insert into public.templates (title, kind, rule_group_id, rule_tag_ids, rule_exclude_tag_ids)
    values ('[report] bad', 'dynamic', v_g, array[v_pob], array[v_pob]);
    r := r || jsonb_build_object('t5_tags_both', false);
  exception when check_violation then
    get stacked diagnostics v_msg = constraint_name;
    r := r || jsonb_build_object('t5_tags_both', v_msg = 'templates_rule_tags_check');
  end;
  begin
    insert into public.templates (title, kind) values ('[report] bad', 'dynamic');
    r := r || jsonb_build_object('t5_dynamic_needs_group_via_trigger', false);
  exception when others then
    -- тригер templates_rule_refs спрацьовує раніше за check-обмеження
    get stacked diagnostics v_msg = message_text;
    r := r || jsonb_build_object('t5_dynamic_needs_group_via_trigger', v_msg = 'kyo:template_rule_bad_ref');
  end;
  begin
    insert into public.templates (title, rule_group_id) values ('[report] bad', v_g);
    r := r || jsonb_build_object('t5_manual_no_rule', false);
  exception when check_violation then
    get stacked diagnostics v_msg = constraint_name;
    r := r || jsonb_build_object('t5_manual_no_rule', v_msg = 'templates_rule_shape_check');
  end;
  begin
    insert into public.templates (title, kind) values ('[report] bad', 'weird');
    r := r || jsonb_build_object('t5_bad_kind', false);
  exception when check_violation then
    get stacked diagnostics v_msg = constraint_name;
    r := r || jsonb_build_object('t5_bad_kind', v_msg = 'templates_kind_check');
  end;

  -- t6: нормалізація (дублікати прибрано, масив відсортовано)
  insert into public.templates (title, kind, rule_group_id, rule_member_ids)
  values ('[report] norm', 'dynamic', v_g, array[v_b, v_a, v_b, v_a]) returning id into v_tm;
  r := r || jsonb_build_object(
    't6_normalized', (select rule_member_ids = pg_temp.srt(v_a, v_b) from public.templates where id = v_tm));

  -- t7: manual -> dynamic заборонено; вставка розділу в dynamic заборонена
  insert into public.templates (title) values ('[report] manual') returning id into v_t2;
  r := r || jsonb_build_object('t7_default_kind_manual', (select kind = 'manual' from public.templates where id = v_t2));
  begin
    update public.templates set kind = 'dynamic', rule_group_id = v_g where id = v_t2;
    r := r || jsonb_build_object('t7_kind_change', false);
  exception when others then
    get stacked diagnostics v_msg = message_text;
    r := r || jsonb_build_object('t7_kind_change', v_msg = 'kyo:template_kind_change');
  end;
  begin
    insert into public.template_sections (template_id, title, position) values (v_tm, 'S', 1);
    r := r || jsonb_build_object('t7_dynamic_sections', false);
  exception when others then
    get stacked diagnostics v_msg = message_text;
    r := r || jsonb_build_object('t7_dynamic_sections', v_msg = 'kyo:template_dynamic_sections');
  end;
  insert into public.template_sections (template_id, title, position) values (v_t2, 'S', 1);
  r := r || jsonb_build_object('t7_manual_sections_ok', (select count(*) = 1 from public.template_sections where template_id = v_t2));

  -- t8: RPC від імені автора (роль authenticated, RLS і column grants діють)
  perform set_config('request.jwt.claims',
    json_build_object('sub', v_uid, 'role', 'authenticated', 'email', v_email)::text, true);
  set local role authenticated;

  -- t8a: створення правила: A, усі альбоми крім Y, POB без JP -> c1, c7 (c3/c4 без POB, c2 з JP)
  v_t := public.save_dynamic_template(null, '[report] dyn', 'опис', v_g, array[v_a], '{}', false,
                                      array[v_ay], false, array[v_pob], array[v_jp]);
  r := r || jsonb_build_object(
    't8_created', v_t is not null,
    't8_kind_dynamic', (select kind = 'dynamic' and rule_group_id = v_g and created_by = v_uid
                          from public.templates where id = v_t));
  -- повторне збереження: той самий id
  r := r || jsonb_build_object('t8_resave_same_id',
    public.save_dynamic_template(v_t, '[report] dyn2', null, v_g, array[v_a], '{}', false,
                                 array[v_ay], false, array[v_pob], array[v_jp]) = v_t);

  -- t8b: template_rule_items: рядки, статус колекції, matched_total, p_limit
  select count(*), max(matched_total), bool_or(status = 'have' and card_id = c1)
    into v_n, v_mt, v_have
    from public.template_rule_items(v_uid, v_g, array[v_a], '{}', false, array[v_ay], false, array[v_pob], array[v_jp], 1000);
  r := r || jsonb_build_object('t8_items_count_2', v_n = 2, 't8_items_matched_2', v_mt = 2,
                               't8_items_have_status', v_have);
  select count(*), max(matched_total) into v_n, v_mt
    from public.template_rule_items(v_uid, v_g, '{}', '{}', false, '{}', false, '{}', '{}', 3);
  r := r || jsonb_build_object('t8_limit_rows_3', v_n = 3, 't8_limit_matched_7', v_mt = 7);
  r := r || jsonb_build_object('t8_other_owner_no_status', (select bool_and(status is null)
    from public.template_rule_items(v_other, v_g, '{}', '{}', false, '{}', false, '{}', '{}', 1000)));
  r := r || jsonb_build_object('t8_order_none_last', (select count(*) = 7 and bool_and((album_id is null) = (q.ordinality > 5))
    from public.template_rule_items(v_uid, v_g, '{}', '{}', false, '{}', false, '{}', '{}', 1000) with ordinality as q));

  -- t8c: template_list для динамічного
  select l.total, l.have, l.shipping, l.sections, l.kind, l.rule_missing, l.rule_group_name, cardinality(l.cover_paths) as covers
    into v_row
    from public.template_list(v_uid, 'mine', v_t) l;
  r := r || jsonb_build_object(
    't8_list_total', v_row.total = 2, 't8_list_have', v_row.have = 1, 't8_list_shipping', v_row.shipping = 0,
    't8_list_sections_2', v_row.sections = 2, 't8_list_kind', v_row.kind = 'dynamic',
    't8_list_not_missing', v_row.rule_missing = false, 't8_list_group_name', v_row.rule_group_name = '[report] 24',
    't8_list_covers_2', v_row.covers = 2);

  -- t8d: помилки RPC
  begin
    perform public.save_dynamic_template(null, '[report] bad', null, v_g, array[v_x], '{}', false, '{}', false, '{}', '{}');
    r := r || jsonb_build_object('t8_rpc_bad_ref', false);
  exception when others then
    get stacked diagnostics v_msg = message_text;
    r := r || jsonb_build_object('t8_rpc_bad_ref', v_msg = 'kyo:template_rule_bad_ref');
  end;
  begin
    perform public.save_dynamic_template(null, '[report] bad', null, null, '{}', '{}', false, '{}', false, '{}', '{}');
    r := r || jsonb_build_object('t8_rpc_no_group', false);
  exception when others then
    get stacked diagnostics v_msg = message_text;
    r := r || jsonb_build_object('t8_rpc_no_group', v_msg = 'kyo:template_rule_bad_ref');
  end;
  begin
    perform public.save_dynamic_template(null, '[report] bad', null, v_g, '{}', array[v_ax], false, array[v_ay], false, '{}', '{}');
    r := r || jsonb_build_object('t8_rpc_albums_both', false);
  exception when check_violation then
    r := r || jsonb_build_object('t8_rpc_albums_both', true);
  end;
  begin
    perform public.save_template(v_t, 'x', null, '[]'::jsonb);
    r := r || jsonb_build_object('t8_save_template_mismatch', false);
  exception when others then
    get stacked diagnostics v_msg = message_text;
    r := r || jsonb_build_object('t8_save_template_mismatch', v_msg = 'kyo:template_kind_mismatch');
  end;
  begin
    perform public.save_dynamic_template(v_t2, 'x', null, v_g, '{}', '{}', false, '{}', false, '{}', '{}');
    r := r || jsonb_build_object('t8_dynamic_save_on_manual_mismatch', false);
  exception when others then
    get stacked diagnostics v_msg = message_text;
    r := r || jsonb_build_object('t8_dynamic_save_on_manual_mismatch', v_msg = 'kyo:template_kind_mismatch');
  end;

  -- t9: чужий автор (інший sub): оновлення правила й заморожування -> 42501
  reset role;
  perform set_config('request.jwt.claims',
    json_build_object('sub', v_other, 'role', 'authenticated', 'email', v_email)::text, true);
  set local role authenticated;
  begin
    perform public.save_dynamic_template(v_t, 'hack', null, v_g, '{}', '{}', false, '{}', false, '{}', '{}');
    r := r || jsonb_build_object('t9_foreign_save', false);
  exception when others then
    get stacked diagnostics v_msg = message_text;
    r := r || jsonb_build_object('t9_foreign_save', v_msg = 'kyo:template_not_found');
  end;
  begin
    perform public.freeze_template(v_t, '[]'::jsonb);
    r := r || jsonb_build_object('t9_foreign_freeze', false);
  exception when others then
    get stacked diagnostics v_msg = message_text;
    r := r || jsonb_build_object('t9_foreign_freeze', v_msg = 'kyo:template_not_found');
  end;
  r := r || jsonb_build_object('t9_foreign_template_unchanged',
    (select title = '[report] dyn2' and kind = 'dynamic' from public.templates where id = v_t));
  reset role;
  perform set_config('request.jwt.claims',
    json_build_object('sub', v_uid, 'role', 'authenticated', 'email', v_email)::text, true);

  -- t10: «Заморозити» (від імені автора)
  set local role authenticated;
  select jsonb_build_array(jsonb_build_object('title', 'Усі', 'album_id', null,
           'card_ids', coalesce(jsonb_agg(i.card_id order by i.card_id), '[]'::jsonb)))
    into v_sections
    from public.template_rule_items(v_uid, v_g, array[v_a], '{}', false, array[v_ay], false, array[v_pob], array[v_jp], 1000) i;
  r := r || jsonb_build_object('t10_freeze_returns_id', public.freeze_template(v_t, v_sections) = v_t);
  reset role;
  r := r || jsonb_build_object(
    't10_kind_manual', (select kind = 'manual' from public.templates where id = v_t),
    't10_rule_cleared', (select rule_group_id is null and rule_member_ids = '{}' and rule_exclude_album_ids = '{}'
                                and rule_tag_ids = '{}' and rule_exclude_tag_ids = '{}'
                                and not rule_album_none and not rule_exclude_album_none
                           from public.templates where id = v_t),
    't10_cards_inserted', (select count(*) = 2 from public.template_cards where template_id = v_t),
    't10_section_inserted', (select count(*) = 1 from public.template_sections where template_id = v_t),
    't10_title_kept', (select title = '[report] dyn2' from public.templates where id = v_t));
  set local role authenticated;
  begin
    perform public.freeze_template(v_t, '[]'::jsonb);
    r := r || jsonb_build_object('t10_freeze_twice', false);
  exception when others then
    get stacked diagnostics v_msg = message_text;
    r := r || jsonb_build_object('t10_freeze_twice', v_msg = 'kyo:template_not_found');
  end;
  -- після заморожування save_template працює як зазвичай
  r := r || jsonb_build_object('t10_manual_save_ok', public.save_template(v_t, '[report] frozen', null, '[]'::jsonb) = v_t);
  -- заморожування з відмовою save_template відкочує тип
  v_t2 := public.save_dynamic_template(null, '[report] dyn3', null, v_g, '{}', '{}', false, '{}', false, '{}', '{}');
  begin
    perform public.freeze_template(v_t2, '{"not":"array"}'::jsonb);
    r := r || jsonb_build_object('t10_freeze_rollback', false);
  exception when others then
    get stacked diagnostics v_msg = message_text;
    r := r || jsonb_build_object('t10_freeze_rollback', v_msg = 'kyo:template_bad_payload'
      and (select kind = 'dynamic' from public.templates where id = v_t2));
  end;
  reset role;

  -- t11: видалений гурт: rule_missing (гурт без карток видаляємо; картки спершу прибираємо)
  insert into public.groups (name, kind) values ('[report] 24 gone', 'group') returning id into v_g2;
  insert into public.templates (title, kind, rule_group_id) values ('[report] gone', 'dynamic', v_g2) returning id into v_tm;
  delete from public.groups where id = v_g2;
  select l.rule_missing, l.total, l.sections, l.rule_group_name into v_row
    from public.template_list(v_uid, 'all', v_tm) l;
  r := r || jsonb_build_object('t11_rule_missing', v_row.rule_missing, 't11_missing_total_0', v_row.total = 0,
                               't11_missing_sections_0', v_row.sections = 0, 't11_missing_name_null', v_row.rule_group_name is null);

  -- t12: звичайний темплейт у template_list: kind manual, rule_missing false
  select l.kind, l.rule_missing, l.rule_group_id into v_row from public.template_list(v_uid, 'all', v_t) l;
  r := r || jsonb_build_object('t12_manual_list', v_row.kind = 'manual' and v_row.rule_missing = false and v_row.rule_group_id is null);

  raise exception 'REPORT %', r::text;
end $$;

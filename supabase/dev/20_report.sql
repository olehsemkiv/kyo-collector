-- Етап 20: REPORT-перевірка ПІСЛЯ міграції 20261217000000_unit_cards.sql. Усе відкочується
-- (завершується raise exception 'REPORT ...'). Результат — у тексті помилки. Очікування: усі t* = true
-- (t1_* — виведені значення порівняти з 20_precheck.sql; t14_overloads: 2/2 до cleanup, 1/1 після).
-- RPC під роллю authenticated тут не емулюємо: перевіряються в браузері.
do $$
declare
  v_uid uuid;
  v_g uuid; v_g2 uuid; v_solo uuid;
  v_a uuid; v_b uuid; v_c uuid; v_x uuid; v_s uuid;
  v_card uuid; v_card2 uuid;
  v_n int;
  v_msg text;
  r jsonb := '{}'::jsonb;
begin
  -- Відкладений constraint trigger інакше не спрацює: блок відкочується до commit.
  set constraints all immediate;

  -- t1: знімки (порівняти з precheck)
  r := r || jsonb_build_object(
    't1_cards', (select count(*) from public.cards),
    't1_catalog_cards', (select count(*) from public.catalog_cards),
    't1_collection_cards', (select count(*) from public.collection_cards),
    't1_member_stats_md5', (select md5(coalesce(string_agg(x::text, '|' order by x::text), '')) from public.collection_member_stats x),
    't1_album_stats_md5', (select md5(coalesce(string_agg(x::text, '|' order by x::text), '')) from public.collection_album_stats x),
    't1_facets_md5', (select md5(coalesce(string_agg(x::text, '|' order by x::text), '')) from public.collection_facets x),
    't1_catalog_facets_md5', (select md5(coalesce(string_agg(x::text, '|' order by x::text), '')) from public.catalog_facets x),
    't1_counts_md5', (select md5(coalesce(string_agg(x::text, '|' order by x::text), '')) from public.profile_card_counts x));

  -- t2: права, RLS, політики
  r := r || jsonb_build_object(
    't2_anon_select_false', not has_table_privilege('anon', 'public.card_members', 'SELECT'),
    't2_truncate_false', not has_table_privilege('authenticated', 'public.card_members', 'TRUNCATE'),
    't2_update_false', not has_table_privilege('authenticated', 'public.card_members', 'UPDATE'),
    't2_select_delete', has_table_privilege('authenticated', 'public.card_members', 'SELECT')
                        and has_table_privilege('authenticated', 'public.card_members', 'DELETE'),
    't2_insert_card_member', has_column_privilege('authenticated', 'public.card_members', 'card_id', 'INSERT')
                        and has_column_privilege('authenticated', 'public.card_members', 'member_id', 'INSERT'),
    't2_insert_group_false', not has_column_privilege('authenticated', 'public.card_members', 'group_id', 'INSERT'),
    't2_rls', (select relrowsecurity from pg_class where oid = 'public.card_members'::regclass),
    't2_policies_3', (select count(*) = 3 from pg_policies where schemaname = 'public' and tablename = 'card_members'),
    't2_views_anon_false', not (has_table_privilege('anon', 'public.catalog_cards', 'SELECT')
                                or has_table_privilege('anon', 'public.collection_cards', 'SELECT')
                                or has_table_privilege('anon', 'public.collection_member_stats', 'SELECT')
                                or has_table_privilege('anon', 'public.collection_facets', 'SELECT')
                                or has_table_privilege('anon', 'public.catalog_facets', 'SELECT')),
    't2_views_auth_select', has_table_privilege('authenticated', 'public.catalog_cards', 'SELECT')
                            and has_table_privilege('authenticated', 'public.collection_cards', 'SELECT')
                            and has_table_privilege('authenticated', 'public.collection_member_stats', 'SELECT')
                            and has_table_privilege('authenticated', 'public.collection_facets', 'SELECT')
                            and has_table_privilege('authenticated', 'public.catalog_facets', 'SELECT'),
    't2_rpc_auth', has_function_privilege('authenticated',
        'public.create_catalog_card(uuid, uuid, uuid, text, text, uuid[], text, smallint, text, uuid[])', 'EXECUTE')
      and has_function_privilege('authenticated',
        'public.update_catalog_card(uuid, uuid, uuid, uuid, text, text, uuid[], uuid[])', 'EXECUTE'),
    't2_rpc_anon_false', not (has_function_privilege('anon',
        'public.create_catalog_card(uuid, uuid, uuid, text, text, uuid[], text, smallint, text, uuid[])', 'EXECUTE')
      or has_function_privilege('anon',
        'public.update_catalog_card(uuid, uuid, uuid, uuid, text, text, uuid[], uuid[])', 'EXECUTE')));

  select id into v_uid from public.profiles limit 1;
  if v_uid is null then
    raise exception 'REPORT % (немає профілів для тестових карток)', r::text;
  end if;

  -- Тестові дані: гурт з 3 учасницями, другий гурт з 1 учасницею, соло
  insert into public.groups (name, kind) values ('[report] 20', 'group') returning id into v_g;
  insert into public.groups (name, kind) values ('[report] 20b', 'group') returning id into v_g2;
  insert into public.groups (name, kind) values ('[report] 20 solo', 'solo') returning id into v_solo;
  insert into public.members (group_id, name) values (v_g, 'Yuna') returning id into v_a;
  insert into public.members (group_id, name) values (v_g, 'Yeji') returning id into v_b;
  insert into public.members (group_id, name) values (v_g, 'Ryujin') returning id into v_c;
  insert into public.members (group_id, name) values (v_g2, 'Other') returning id into v_x;
  select id into v_s from public.members where group_id = v_solo;

  insert into public.cards (owner_id, group_id, caption, image_path)
  values (v_uid, v_g, '[report] unit', v_uid::text || '/' || gen_random_uuid()::text || '.webp') returning id into v_card;
  insert into public.card_members (card_id, member_id) values (v_card, v_a), (v_card, v_b);

  -- t3: юніт читається з view; group_id заповнено тригером; порядок за алфавітом
  r := r || jsonb_build_object(
    't3_member_ids_2', (select cardinality(member_ids) = 2 from public.catalog_cards where id = v_card),
    't3_member_names', (select member_names = 'Yeji, Yuna' from public.catalog_cards where id = v_card),
    't3_members_jsonb', (select jsonb_array_length(members) = 2 and members -> 0 ->> 'name' = 'Yeji'
                           from public.catalog_cards where id = v_card),
    't3_old_member_null', (select member_id is null and member_name is null from public.catalog_cards where id = v_card),
    't3_group_filled', (select count(*) = 2 from public.card_members where card_id = v_card and group_id = v_g),
    't3_eq_empty_other', (select count(*) = 0 from public.catalog_cards where id = v_card and member_ids = '{}'));

  -- t4: один рядок -> unit_too_few
  begin
    delete from public.card_members where card_id = v_card and member_id = v_b;
    set constraints all immediate;
    r := r || jsonb_build_object('t4_too_few', false);
  exception when others then
    get stacked diagnostics v_msg = message_text;
    r := r || jsonb_build_object('t4_too_few', v_msg = 'kyo:unit_too_few');
  end;
  -- (після винятку підтранзакція відкотилася: рядки відновлено)

  -- t5: юніт + member_id -> unit_with_member
  begin
    update public.cards set member_id = v_a where id = v_card;
    set constraints all immediate;
    r := r || jsonb_build_object('t5_with_member', false);
  exception when others then
    get stacked diagnostics v_msg = message_text;
    r := r || jsonb_build_object('t5_with_member', v_msg = 'kyo:unit_with_member');
  end;

  -- t6: учасниця іншого гурту -> 23503 card_members_member_fkey
  begin
    insert into public.card_members (card_id, member_id) values (v_card, v_x);
    r := r || jsonb_build_object('t6_foreign_member', false);
  exception when foreign_key_violation then
    get stacked diagnostics v_msg = constraint_name;
    r := r || jsonb_build_object('t6_foreign_member', v_msg = 'card_members_member_fkey');
  end;

  -- t7: соло -> unit_solo (потрібна єдина учасниця соло, створена тригером групи)
  if v_s is null then
    r := r || jsonb_build_object('t7_solo', false, 't7_note', 'учасницю соло не створено тригером: тест неможливий');
  else
  begin
    insert into public.cards (owner_id, group_id, caption, image_path)
    values (v_uid, v_solo, '[report] solo', v_uid::text || '/' || gen_random_uuid()::text || '.webp') returning id into v_card2;
    insert into public.card_members (card_id, member_id) values (v_card2, v_s);
    set constraints all immediate;
    r := r || jsonb_build_object('t7_solo', false);
  exception when others then
    get stacked diagnostics v_msg = message_text;
    r := r || jsonb_build_object('t7_solo', v_msg like 'kyo:unit_solo%' or v_msg like 'kyo:solo%'
                                          or v_msg = 'kyo:unit_solo');
  end;
  end if;

  -- t8: статистика: юніт рахується кожній учасниці, альбомна — один раз
  insert into public.collection_items (user_id, card_id, status, quantity) values (v_uid, v_card, 'have', 2);
  r := r || jsonb_build_object(
    't8_member_rows', (select count(*) = 2 and bool_and(cards = 1 and copies = 2)
                         from public.collection_member_stats
                        where owner_id = v_uid and group_id = v_g and member_id in (v_a, v_b)),
    't8_album_cards_1', (select cards = 1 and copies = 2 from public.collection_album_stats
                          where owner_id = v_uid and group_id = v_g),
    't8_collection_cards', (select cardinality(member_ids) = 2 from public.collection_cards
                             where owner_id = v_uid and id = v_card));

  -- t9: фасети
  r := r || jsonb_build_object(
    't9_collection_facets', (select count(*) = 2 from public.collection_facets
                              where owner_id = v_uid and kind = 'member' and item_id in (v_a, v_b)),
    't9_catalog_facets', (select count(*) = 2 from public.catalog_facets
                           where kind = 'member' and item_id in (v_a, v_b)),
    't9_ryujin_absent', (select count(*) = 0 from public.catalog_facets where item_id = v_c));

  -- t10: зміна гурту юніта -> 23503
  begin
    update public.cards set group_id = v_g2 where id = v_card;
    r := r || jsonb_build_object('t10_group_change', false);
  exception when foreign_key_violation then
    r := r || jsonb_build_object('t10_group_change', true);
  end;

  -- t11: видалення учасниці з юніта -> 23503
  begin
    delete from public.members where id = v_a;
    r := r || jsonb_build_object('t11_member_delete', false);
  exception when foreign_key_violation then
    r := r || jsonb_build_object('t11_member_delete', true);
  end;

  -- t12: каскад при видаленні картки (спершу прибрати запис колекції: cards_delete_guard при auth.uid() = null)
  delete from public.collection_items where card_id = v_card;
  delete from public.cards where id = v_card;
  select count(*) into v_n from public.card_members where card_id = v_card;
  r := r || jsonb_build_object('t12_cascade', v_n = 0);

  -- t13: template_items має нові колонки
  r := r || jsonb_build_object('t13_template_items',
    pg_get_function_result('public.template_items(uuid, uuid)'::regprocedure) like '%member_ids uuid[]%'
    and pg_get_function_result('public.template_items(uuid, uuid)'::regprocedure) like '%member_names text%');

  -- t14: перевантаження (2/2 до cleanup, 1/1 після)
  r := r || jsonb_build_object(
    't14_create_overloads', (select count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname = 'create_catalog_card'),
    't14_update_overloads', (select count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname = 'update_catalog_card'));

  -- t15: гурт із 3 учасницями не стає соло (kyo:solo_many_members; юніт тут ні до чого — гарантує кількість учасниць)
  begin
    update public.groups set kind = 'solo' where id = v_g;
    r := r || jsonb_build_object('t15_group_with_members_not_solo', false);
  exception when others then
    get stacked diagnostics v_msg = message_text;
    r := r || jsonb_build_object('t15_group_with_members_not_solo', v_msg = 'kyo:solo_many_members');
  end;

  raise exception 'REPORT %', r::text;
end $$;

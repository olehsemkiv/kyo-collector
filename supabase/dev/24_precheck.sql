-- Етап 24: знімок «до» перед міграцією 20261222000000_dynamic_templates.sql. Лише select.
-- Запускати по одному запиту; після міграції повторити (кількості мають збігтися, усі темплейти kind = 'manual').

-- 1. Нових колонок ще немає (очікування: 0 рядків)
select column_name from information_schema.columns
 where table_schema = 'public' and table_name = 'templates'
   and (column_name = 'kind' or left(column_name, 5) = 'rule_');

-- 2. Кількості й сума позицій (мають збігтися після міграції)
select json_build_object(
  'templates', (select count(*) from public.templates),
  'template_sections', (select count(*) from public.template_sections),
  'template_cards', (select count(*) from public.template_cards),
  'template_saves', (select count(*) from public.template_saves),
  'sum_section_positions', (select coalesce(sum(position), 0) from public.template_sections),
  'sum_card_positions', (select coalesce(sum(position), 0) from public.template_cards)
) as snapshot;

-- 3. Права на таблицю (колонкові права на нові колонки до міграції перевірити неможливо: колонок ще немає)
select has_table_privilege('authenticated', 'public.templates', 'TRUNCATE') as templates_truncate,
       has_table_privilege('anon', 'public.templates', 'SELECT') as templates_anon_select;

-- 4. Функції (очікування до міграції: save_template й template_list є; нових немає)
select proname, pg_get_function_identity_arguments(oid) as args from pg_proc
 where pronamespace = 'public'::regnamespace
   and proname in ('save_template', 'template_list', 'template_rule_match', 'template_rule_items',
                   'save_dynamic_template', 'freeze_template')
 order by proname;

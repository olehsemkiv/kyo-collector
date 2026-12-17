-- Кількості рядків ключових таблиць і файлів Storage. Той самий запит запускають на новій БД
-- після відновлення (docs/restore.md): числа мають збігтися. Запускати з `psql -t -A`.
select jsonb_pretty(jsonb_build_object(
  'auth_users', (select count(*) from auth.users),
  'allowed_emails', (select count(*) from public.allowed_emails),
  'profiles', (select count(*) from public.profiles),
  'groups', (select count(*) from public.groups),
  'members', (select count(*) from public.members),
  'albums', (select count(*) from public.albums),
  'tags', (select count(*) from public.tags),
  'cards', (select count(*) from public.cards),
  'card_tags', (select count(*) from public.card_tags),
  'card_members', (select count(*) from public.card_members),
  'collection_items', (select count(*) from public.collection_items),
  'templates', (select count(*) from public.templates),
  'template_sections', (select count(*) from public.template_sections),
  'template_cards', (select count(*) from public.template_cards),
  'template_saves', (select count(*) from public.template_saves),
  'storage', (
    select coalesce(jsonb_object_agg(bucket_id, jsonb_build_object('files', n, 'bytes', b)), '{}'::jsonb)
    from (
      select bucket_id, count(*) as n, coalesce(sum((metadata->>'size')::bigint), 0) as b
      from storage.objects
      group by bucket_id
    ) s
  )
));

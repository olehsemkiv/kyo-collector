-- Те, що pg_dump без схем auth/storage не бере, а нашому застосунку потрібне:
--   * політики storage.objects (запис у папку власника для avatars/cards/catalog),
--   * тригери на auth.users (on_auth_user_created -> public.handle_new_user()).
-- Читає системні каталоги, а не жорсткий список, тож нові політики/тригери підхопляться самі.
-- Запускається з `psql -t -A`: кожен рядок результату — одна SQL-команда.
-- Порожній search_path у сесії генерації: pg_get_triggerdef/pg_policies тоді повністю кваліфікують імена.
set search_path = '';

select '-- extras.sql: політики storage.objects і тригери auth.users (згенеровано ops/extras.sql)';
select 'set search_path = public;';

select format('drop policy if exists %I on storage.objects;', policyname)
from pg_policies
where schemaname = 'storage' and tablename = 'objects'
order by policyname;

select format(
  'create policy %I on storage.objects as %s for %s to %s%s%s;',
  policyname,
  lower(permissive),
  lower(cmd),
  array_to_string(roles, ', '),
  case when qual is not null then format(' using (%s)', qual) else '' end,
  case when with_check is not null then format(' with check (%s)', with_check) else '' end
)
from pg_policies
where schemaname = 'storage' and tablename = 'objects'
order by policyname;

select format('drop trigger if exists %I on auth.users;', t.tgname)
from pg_trigger t
join pg_class c on c.oid = t.tgrelid
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'auth' and c.relname = 'users' and not t.tgisinternal
order by t.tgname;

select pg_get_triggerdef(t.oid, true) || ';'
from pg_trigger t
join pg_class c on c.oid = t.tgrelid
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'auth' and c.relname = 'users' and not t.tgisinternal
order by t.tgname;

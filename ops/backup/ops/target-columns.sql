-- Колонки службових схем НОВОЇ БД для ops/prepare-data.mjs. Запускати з `psql -t -A`.
select coalesce(json_object_agg(t, cols), '{}'::json) from (
  select table_schema || '.' || table_name as t, json_agg(column_name::text order by ordinal_position) as cols
  from information_schema.columns
  where table_schema in ('auth', 'storage')
  group by 1
) s;

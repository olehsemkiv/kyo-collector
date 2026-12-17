#!/usr/bin/env bash
# Тестове відновлення бекапу в ЛОКАЛЬНИЙ Supabase на runner-і GitHub (supabase start).
# Робочий проєкт не чіпає: жодних секретів, лише файли з цього репозиторію.
# Повторює кроки 3–8 з RESTORE.md і звіряє кількості з meta/counts.json.
set -euo pipefail
cd "$(dirname "$0")/.."

: "${DB_URL:?DB_URL локального Supabase не заданий}"
: "${API_URL:?API_URL локального Supabase не заданий}"
: "${SERVICE_ROLE_KEY:?SERVICE_ROLE_KEY локального Supabase не заданий}"
case "$DB_URL$API_URL" in *supabase.co*|*pooler.supabase.com*) echo "Відмова: це не локальний Supabase." >&2; exit 1 ;; esac

OLD_REF="$(jq -r .project_ref meta/info.json)"
NEW_REF="restoretestlocal0000"
[[ "$OLD_REF" =~ ^[a-z0-9]{20}$ ]] || { echo "Некоректний project_ref у meta/info.json" >&2; exit 1; }
work="$(mktemp -d)"

echo "== 3. Права за замовчуванням"
psql "$DB_URL" -X -q -v ON_ERROR_STOP=1 <<'SQL'
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on functions from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
SQL

echo "== 4. Заміна ref у копіях"
# Рядки `ALTER COLUMN ... SET (pg_attver=...)` — службова позначка платформи Supabase; інші сервери її не знають,
# на дані вона не впливає. Прибираємо.
grep -v 'SET (pg_attver=' db/schema.sql | sed "s/$OLD_REF/$NEW_REF/g" > "$work/schema.sql"
sed "s/$OLD_REF/$NEW_REF/g" db/data.sql > "$work/data.sql"
left="$(cat "$work/schema.sql" "$work/data.sql" | grep -c "$OLD_REF" || true)"
[ "$left" = "0" ] || { echo "Після заміни лишилось входжень старого ref: $left" >&2; exit 1; }

echo "== 5. Ролі, схема, дані"
roles="$(grep -ci "create role" db/roles.sql || true)"
echo "CREATE ROLE у roles.sql: $roles"
if [ "$roles" != "0" ]; then psql "$DB_URL" -X -q -f db/roles.sql || true; fi
psql "$DB_URL" -X -q -t -A -v ON_ERROR_STOP=1 -f ops/target-columns.sql > "$work/columns.json"
node ops/prepare-data.mjs "$work/data.sql" "$work/columns.json" "$work/data.fit.sql" 2>&1 | tee "$work/prepare.log"
if grep -q '^УВАГА' "$work/prepare.log"; then echo "::error::Частину даних auth/storage не можна відновити (див. вище)" >&2; exit 1; fi
psql "$DB_URL" -X -q --single-transaction -v ON_ERROR_STOP=1 -f "$work/schema.sql" -f "$work/data.fit.sql"

echo "== 6. Тригер auth.users і політики Storage"
psql "$DB_URL" -X -q -v ON_ERROR_STOP=1 -f db/extras.sql

echo "== 7. Файли Storage"
(cd ops && npm ci --no-audit --no-fund --silent)
SUPABASE_URL="$API_URL" SUPABASE_SECRET_KEY="$SERVICE_ROLE_KEY" node ops/restore-storage.mjs

echo "== 8. Звірка кількостей"
psql "$DB_URL" -X -q -t -A -v ON_ERROR_STOP=1 -f ops/counts.sql > "$work/restored.json"
if diff <(jq -S . meta/counts.json) <(jq -S . "$work/restored.json"); then
  echo "OK: усі кількості збігаються з бекапом."
else
  echo "::error::Кількості після відновлення відрізняються від бекапу (diff вище)." >&2
  exit 1
fi

echo "== Додаткові перевірки"
psql "$DB_URL" -X -q -t -A -v ON_ERROR_STOP=1 <<'SQL' | tee "$work/extra.txt"
select 'rls_off_tables=' || count(*) from pg_tables where schemaname = 'public' and not rowsecurity;
select 'trigger_on_auth_users=' || count(*) from pg_trigger t join pg_class c on c.oid = t.tgrelid
  join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'auth' and c.relname = 'users' and not t.tgisinternal;
select 'storage_policies=' || count(*) from pg_policies where schemaname = 'storage';
select 'anon_can_select_cards=' || has_table_privilege('anon', 'public.cards', 'select');
select 'auth_can_truncate_cards=' || has_table_privilege('authenticated', 'public.cards', 'truncate');
SQL
grep -q '^rls_off_tables=0$' "$work/extra.txt" || { echo "::error::Є таблиці без RLS" >&2; exit 1; }
grep -q '^trigger_on_auth_users=0$' "$work/extra.txt" && { echo "::error::Немає тригера на auth.users" >&2; exit 1; }
grep -q '^storage_policies=0$' "$work/extra.txt" && { echo "::error::Немає політик Storage" >&2; exit 1; }
grep -q '^anon_can_select_cards=false$' "$work/extra.txt" || { echo "::error::anon має доступ до cards" >&2; exit 1; }
grep -q '^auth_can_truncate_cards=false$' "$work/extra.txt" || { echo "::error::authenticated має TRUNCATE" >&2; exit 1; }
echo "Тестове відновлення пройшло."

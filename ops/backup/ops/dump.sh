#!/usr/bin/env bash
# Дамп БД: ролі, схема, дані, доповнення для auth/storage, маніфест Storage, лічильники.
# Запускати з кореня репозиторію. Потрібні: supabase CLI (2.x, Docker) і psql.
set -euo pipefail

cd "$(dirname "$0")/.."
# shellcheck source=ops/lib.sh
source ops/lib.sh
: "${SUPABASE_DB_URL:?Не задано ні SUPABASE_DB_PASSWORD, ні SUPABASE_DB_URL}"

ref="$(project_ref)"
mkdir -p db storage meta

# Без supabase/config.toml CLI бере образ pg_dump дефолтної версії, а він не вміє дампити сервер новішої
# версії. Тому визначаємо major-версію сервера й пишемо мінімальний config.toml (він лише для CLI і ігнорується git).
server_version_num="$(psql "$SUPABASE_DB_URL" -X -q -t -A -v ON_ERROR_STOP=1 -c "select current_setting('server_version_num')")"
if ! [[ "$server_version_num" =~ ^[0-9]+$ ]]; then
  echo "Не вдалося визначити версію Postgres" >&2
  exit 1
fi
pg_major=$((server_version_num / 10000))
mkdir -p supabase
printf 'project_id = "kyo-collector-backup"\n\n[db]\nmajor_version = %s\n' "$pg_major" > supabase/config.toml
echo "Postgres на сервері: мажорна версія $pg_major"

echo "Дамп ролей"
supabase db dump --db-url "$SUPABASE_DB_URL" --role-only -f db/roles.sql

echo "Дамп схеми"
supabase db dump --db-url "$SUPABASE_DB_URL" -f db/schema.sql

# Виключаємо: рядки Storage (їх створює Storage API під час відновлення), сесії й токени auth
# (у новому проєкті марні, а refresh-токени чутливі), службові таблиці міграцій.
excludes=(
  storage.objects
  storage.prefixes
  storage.migrations
  storage.s3_multipart_uploads
  storage.s3_multipart_uploads_parts
  auth.schema_migrations
  auth.sessions
  auth.refresh_tokens
  auth.flow_state
  auth.one_time_tokens
  auth.audit_log_entries
  auth.mfa_amr_claims
  auth.mfa_challenges
)
exclude_args=()
for t in "${excludes[@]}"; do exclude_args+=(-x "$t"); done

echo "Дамп даних"
supabase db dump --db-url "$SUPABASE_DB_URL" --data-only --use-copy "${exclude_args[@]}" -f db/data.sql

echo "Доповнення auth/storage (політики, тригери)"
psql "$SUPABASE_DB_URL" -X -q -t -A -v ON_ERROR_STOP=1 -f ops/extras.sql -o db/extras.sql

echo "Маніфест Storage"
psql "$SUPABASE_DB_URL" -X -q -v ON_ERROR_STOP=1 -f ops/manifest.sql

echo "Лічильники"
psql "$SUPABASE_DB_URL" -X -q -t -A -v ON_ERROR_STOP=1 -f ops/counts.sql -o meta/counts.json

pg_version="$(psql "$SUPABASE_DB_URL" -X -q -t -A -v ON_ERROR_STOP=1 -c 'select version()')"
cli_version="$(supabase --version)"
# Без дати: інакше кожен запуск давав би зміну файлу й коміт.
printf '{\n  "project_ref": "%s",\n  "postgres": "%s",\n  "supabase_cli": "%s"\n}\n' \
  "$ref" "${pg_version//\"/\'}" "${cli_version//\"/\'}" > meta/info.json

echo "Дамп завершено"

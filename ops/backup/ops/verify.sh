#!/usr/bin/env bash
# Перевірки цілісності знімка перед комітом. Будь-яка невдача -> exit 1 (workflow червоний, приходить email).
set -euo pipefail
cd "$(dirname "$0")/.."

# Допуск між кількістю карток у counts.json (рахується ПІСЛЯ дампу даних) і COPY у data.sql:
# за ці секунди хтось міг додати картки. counts >= data, але не більше ніж на MAX_DRIFT.
# Повтор дампу не дав би гарантії (картки можуть з'явитись і під час повтору), а допуск проста й чесна межа.
MAX_DRIFT=20

fail() { echo "ПЕРЕВІРКА НЕ ПРОЙДЕНА: $*" >&2; exit 1; }

for f in db/roles.sql db/schema.sql db/data.sql db/extras.sql storage/manifest.csv meta/counts.json meta/info.json; do
  [ -s "$f" ] || fail "файл $f порожній або відсутній"
done

# Регулярка рядка COPY. CLI викликає pg_dump з --quote-all-identifier, тож у дампі
# `COPY "public"."cards" ("id", ...) FROM stdin;`; без лапок теж приймаємо.
copy_re() { printf '^COPY "?%s"?[.]"?%s"? ' "$1" "$2"; }

for t in public.cards public.collection_items public.profiles auth.users storage.buckets; do
  grep -Eq "$(copy_re "${t%%.*}" "${t#*.}")" db/data.sql || fail "у db/data.sql немає COPY $t"
done

# Секрети й службові таблиці не мають потрапити в дамп.
for t in auth.refresh_tokens auth.sessions storage.objects; do
  if grep -Eq "$(copy_re "${t%%.*}" "${t#*.}")" db/data.sql; then fail "у db/data.sql є COPY $t"; fi
done

grep -qi "create policy" db/extras.sql || fail "у db/extras.sql немає політик storage"
grep -qi "create trigger" db/extras.sql || fail "у db/extras.sql немає тригера на auth.users"

# Кількість рядків COPY public.cards порівняно з counts.json.
copy_rows="$(awk -v re="$(copy_re public cards)" '$0 ~ re {inside=1; next} inside && /^\\\.$/ {print n+0; exit} inside {n++}' db/data.sql)"
json_cards="$(grep -E '^\s*"cards":' meta/counts.json | tr -dc '0-9')"
[ -n "$copy_rows" ] && [ -n "$json_cards" ] || fail "не вдалося порахувати картки"
[ "$json_cards" -gt 0 ] || fail "у counts.json 0 карток (порожня або не та база)"
[ "$copy_rows" -le "$json_cards" ] && [ "$((json_cards - copy_rows))" -le "$MAX_DRIFT" ] \
  || fail "карток у data.sql: $copy_rows, у counts.json: $json_cards (допуск 0..$MAX_DRIFT)"

# Кожна картка має файл: у маніфесті Storage не менше рядків, ніж карток.
manifest_rows="$(tail -n +2 storage/manifest.csv | grep -c . || true)"
[ "$manifest_rows" -ge "$json_cards" ] || fail "у storage/manifest.csv $manifest_rows рядків, а карток $json_cards"

echo "Усі перевірки пройдено: $copy_rows карток у дампі, $manifest_rows файлів у маніфесті"

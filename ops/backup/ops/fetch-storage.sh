#!/usr/bin/env bash
# Інкрементальне завантаження фото з публічних bucket-ів за storage/manifest.csv (без service key).
#   - нові/змінені файли докачуються (curl з повторами, до 4 паралельно);
#   - файли, яких немає в маніфесті, видаляються з робочого дерева (в історії git вони лишаються);
#   - наприкінці звіряється кількість і сума розмірів по кожному bucket-у.
set -euo pipefail

SELF="$(cd "$(dirname "$0")" && pwd)/$(basename "$0")"
BUCKET_RE='^[a-z0-9_-]+$'
# Ім'я об'єкта: <uuid>/<uuid або timestamp>.<ext>; жодних "..", слешів зайвих і пробілів.
# Регістр розширення не важливий (перевіряється після приведення до нижнього регістру).
NAME_RE='^[0-9a-f-]+/[0-9a-z.-]+\.(jpe?g|png|webp|gif|avif)$'
# Службові об'єкти Supabase Storage (порожні "папки") пропускаємо з попередженням.
PLACEHOLDER='.emptyFolderPlaceholder'
# Скільки файлів дозволено прибрати зі знімка за раз без ALLOW_MASS_DELETE=1.
MAX_DELETE_ABS=50

name_ok() {
  local n="$1" ext
  [[ "$n" == *.* ]] || return 1
  ext="${n##*.}"
  [[ "${n%.*}.${ext,,}" =~ $NAME_RE ]]
}

download_one() {
  local bucket="$1" name="$2" size="$3" dest tmp actual
  dest="storage/$bucket/$name"
  tmp="$dest.part"
  mkdir -p "$(dirname "$dest")"
  if ! curl --fail --silent --show-error --location \
    --retry 3 --retry-all-errors --max-time 60 \
    -o "$tmp" "$BASE_URL/storage/v1/object/public/$bucket/$name"; then
    rm -f "$tmp"
    echo "$bucket/$name" >> "$FAILED_LOG"
    return 1
  fi
  actual="$(wc -c < "$tmp" | tr -d ' ')"
  if [ "$actual" != "$size" ]; then
    rm -f "$tmp"
    echo "Розмір не збігається для $bucket/$name: $actual != $size" >&2
    echo "$bucket/$name" >> "$FAILED_LOG"
    return 1
  fi
  mv "$tmp" "$dest"
}

if [ "${1:-}" = "--one" ]; then
  : "${BASE_URL:?}" "${FAILED_LOG:?}"
  download_one "$2" "$3" "$4"
  exit 0
fi

cd "$(dirname "$0")/.."
# shellcheck source=ops/lib.sh
source ops/lib.sh
: "${SUPABASE_DB_URL:?Не задано ні SUPABASE_DB_PASSWORD, ні SUPABASE_DB_URL}"
ref="$(project_ref)"
export BASE_URL="https://$ref.supabase.co"

manifest="storage/manifest.csv"
[ -s "$manifest" ] || { echo "Немає $manifest" >&2; exit 1; }

work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
todo="$work/todo.txt"
accepted="$work/manifest.accepted.csv"
export FAILED_LOG="$work/failed.txt"
: > "$FAILED_LOG"
expected="$work/expected.txt"
: > "$todo"
: > "$expected"
: > "$accepted"

first=1
while IFS=, read -r bucket name size _rest; do
  if [ "$first" = 1 ]; then first=0; continue; fi # заголовок
  if [[ "$bucket" =~ $BUCKET_RE ]] && [[ "$name" == "$PLACEHOLDER" || "$name" == */"$PLACEHOLDER" ]]; then
    echo "Пропущено службовий об'єкт: $bucket/$name" >&2
    continue
  fi
  if ! [[ "$bucket" =~ $BUCKET_RE ]] || ! name_ok "$name" || ! [[ "$size" =~ ^[0-9]+$ ]]; then
    echo "Пропущено небезпечний або незрозумілий рядок маніфесту (bucket='$bucket')" >&2
    exit 1
  fi
  echo "$bucket/$name" >> "$expected"
  echo "$bucket,$name,$size" >> "$accepted"
  current=-1
  if [ -f "storage/$bucket/$name" ]; then
    current="$(wc -c < "storage/$bucket/$name" | tr -d ' ')"
  fi
  if [ "$current" != "$size" ]; then
    echo "$bucket $name $size" >> "$todo"
  fi
done < "$manifest"

sort -o "$expected" "$expected"
echo "У маніфесті: $(wc -l < "$expected" | tr -d ' ') файлів, до завантаження: $(wc -l < "$todo" | tr -d ' ')"

# Захист від порожнього/пошкодженого маніфесту: інакше було б видалено весь знімок.
present_before="$(find storage -type f ! -name manifest.csv | wc -l | tr -d ' ')"
if [ ! -s "$expected" ] && [ "$present_before" -gt 0 ]; then
  echo "Маніфест порожній, а в storage/ є $present_before файлів. Відмова видаляти знімок." >&2
  exit 1
fi

if [ -s "$todo" ]; then
  xargs -P 4 -L 1 bash "$SELF" --one < "$todo" || true
  if [ -s "$FAILED_LOG" ]; then
    echo "Не вдалося завантажити $(wc -l < "$FAILED_LOG" | tr -d ' ') файлів:" >&2
    sort "$FAILED_LOG" >&2
    exit 1
  fi
fi

# Видаляємо файли, яких більше немає в маніфесті.
(cd storage && find . -type f ! -name manifest.csv -print | sed 's|^\./||' | sort) > "$work/present.txt"
comm -13 "$expected" "$work/present.txt" > "$work/stale.txt"
stale_count="$(wc -l < "$work/stale.txt" | tr -d ' ')"
total_present="$(wc -l < "$work/present.txt" | tr -d ' ')"
# Не прибираємо понад 20% файлів (з нижньою межею 5) або понад 50 за раз: це схоже на збій, а не на видалення.
if [ "${ALLOW_MASS_DELETE:-0}" != 1 ] && { [ "$stale_count" -gt "$MAX_DELETE_ABS" ] || { [ "$stale_count" -gt 5 ] && [ $((stale_count * 5)) -gt "$total_present" ]; }; }; then
  echo "Відмова видаляти $stale_count з $total_present файлів зі знімка. Якщо це справді так, запустіть з ALLOW_MASS_DELETE=1." >&2
  exit 1
fi
while IFS= read -r stale; do
  rm -f -- "storage/$stale"
  echo "Видалено зі знімка: $stale"
done < "$work/stale.txt"
find storage -mindepth 1 -type d -empty -delete 2>/dev/null || true

# Підсумкова звірка по bucket-ах: кількість і сума розмірів.
cut -d, -f1 "$accepted" | sort -u | while IFS= read -r bucket; do
  want_files="$(awk -F, -v b="$bucket" '$1==b {n++} END {print n+0}' "$accepted")"
  want_bytes="$(awk -F, -v b="$bucket" '$1==b {s+=$3} END {print s+0}' "$accepted")"
  have_files="$(find "storage/$bucket" -type f | wc -l | tr -d ' ')"
  have_bytes="$(find "storage/$bucket" -type f -exec wc -c {} + | awk '$2!="total" {s+=$1} END {print s+0}')"
  if [ "$want_files" != "$have_files" ] || [ "$want_bytes" != "$have_bytes" ]; then
    echo "Розбіжність у $bucket: файлів $have_files/$want_files, байт $have_bytes/$want_bytes" >&2
    exit 1
  fi
  echo "$bucket: $have_files файлів, $have_bytes байт — збігається з маніфестом"
done

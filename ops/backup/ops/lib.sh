#!/usr/bin/env bash
# Спільні функції. Не друкуйте SUPABASE_DB_URL: у ньому пароль.

# Ref проєкту з імені користувача Session pooler (postgres.<ref>).
project_ref() {
  local url rest userinfo user ref
  # Прибираємо пробіли/переноси й лапки по краях (часто трапляються при вставці).
  url="$(printf '%s' "${SUPABASE_DB_URL:-}" | tr -d '\r\n' | sed -e 's/^[[:space:]"'"'"']*//' -e 's/[[:space:]"'"'"']*$//')"
  rest="${url#*://}"
  userinfo="${rest%@*}"          # усе до ОСТАННЬОГО '@' (пароль може містити '@')
  user="${userinfo%%:*}"
  ref="${user#*.}"
  if [ "$ref" = "$user" ] || ! [[ "$ref" =~ ^[a-z0-9]{20}$ ]]; then
    {
      echo "Не вдалося визначити ref проєкту. Потрібен рядок Session pooler (користувач postgres.<ref>)."
      echo "Діагностика форми рядка (без значень):"
      case "$url" in postgres://*|postgresql://*) echo "  схема postgres(ql)://: так" ;; *) echo "  схема postgres(ql)://: НІ" ;; esac
      case "$rest" in *@*) echo "  є '@' (логін@хост): так" ;; *) echo "  є '@' (логін@хост): НІ" ;; esac
      case "$userinfo" in *:*) echo "  є пароль після ':': так" ;; *) echo "  є пароль після ':': НІ" ;; esac
      case "$user" in postgres.*) echo "  користувач postgres.<ref>: так (довжина ref ${#ref})" ;; postgres) echo "  користувач просто 'postgres' — це рядок Direct, потрібен Session pooler" ;; *) echo "  користувач postgres.<ref>: НІ" ;; esac
      case "$rest" in *pooler.supabase.com:5432*) echo "  хост pooler.supabase.com:5432: так" ;; *pooler.supabase.com:6543*) echo "  порт 6543 — це Transaction pooler, потрібен 5432" ;; *) echo "  хост pooler.supabase.com:5432: НІ" ;; esac
      case "$url" in *"["*|*"]"*) echo "  у рядку лишилися квадратні дужки — замініть [YOUR-PASSWORD] на пароль без дужок" ;; esac
    } >&2
    return 1
  fi
  printf '%s' "$ref"
}

# Percent-encoding для пароля в URL (байтово, щоб працювало з будь-якими символами).
urlencode() {
  local LC_ALL=C s="$1" out="" c i
  for (( i = 0; i < ${#s}; i++ )); do
    c="${s:i:1}"
    case "$c" in
      [a-zA-Z0-9.~_-]) out+="$c" ;;
      *) out+="$(printf '%%%02X' "'$c")" ;;
    esac
  done
  printf '%s' "$out"
}

# Під час підключення файлу. Основний шлях: секрет SUPABASE_DB_PASSWORD (лише пароль) + не секретні
# DB_USER/DB_HOST/DB_PORT із workflow — рядок збираємо тут. Запасний: повний SUPABASE_DB_URL.
if [ -n "${SUPABASE_DB_PASSWORD:-}" ]; then
  _pw="$(printf '%s' "$SUPABASE_DB_PASSWORD" | tr -d '\r\n')"
  SUPABASE_DB_URL="postgresql://${DB_USER:?DB_USER не заданий}:$(urlencode "$_pw")@${DB_HOST:?DB_HOST не заданий}:${DB_PORT:-5432}/postgres"
  unset _pw
  export SUPABASE_DB_URL
elif [ -n "${SUPABASE_DB_URL:-}" ]; then
  # Очищаємо рядок від пробілів/переносів/лапок по краях.
  SUPABASE_DB_URL="$(printf '%s' "$SUPABASE_DB_URL" | tr -d '\r\n' | sed -e 's/^[[:space:]"'"'"']*//' -e 's/[[:space:]"'"'"']*$//')"
  export SUPABASE_DB_URL
fi

# kyo-collector-backups

Приватний репозиторій з щотижневими бекапами сайту KYO - Karton (проєкт Supabase `kyo-collector`).
Кожен бекап — це коміт. Workflow живе тут і пушить у цей репозиторій через вбудований `GITHUB_TOKEN`
(особистий токен не потрібен). Єдиний секрет — пароль БД: `SUPABASE_DB_PASSWORD` (адреса Session pooler не секретна й записана в `env` workflow).
Запасний варіант — повний рядок підключення в секреті `SUPABASE_DB_URL` (використовується, лише якщо пароля немає).

> Джерело правди для цих файлів — папка `ops/backup/` у репозиторії `kyo-collector`. Змінили там —
> скопіюйте сюди (і навпаки не редагуйте тут без копії туди).

## Що зберігається

| Шлях | Що це |
|---|---|
| `db/roles.sql` | Кастомні ролі кластера (у нас, імовірно, лише службові) |
| `db/schema.sql` | Схема `public`: таблиці, функції, тригери, RLS-політики, права |
| `db/data.sql` | Дані: `public.*`, `auth.users`/`auth.identities` (без сесій і токенів), `storage.buckets`. Без `storage.objects` |
| `db/extras.sql` | Політики `storage.objects` і тригери на `auth.users` (дамп схеми їх не бере) |
| `storage/manifest.csv` | Список усіх файлів Storage (bucket, ім'я, розмір, тип) |
| `storage/<bucket>/…` | Самі фото (`avatars`, `cards`, `catalog`) |
| `meta/counts.json` | Кількості рядків і файлів на момент бекапу (для перевірки відновлення) |
| `meta/info.json` | Ref проєкту, версії Postgres і CLI |

У `db/data.sql` лежать email-и білого списку (`allowed_emails`) і користувачі `auth.users`. Тому репозиторій
має бути **Private**, а доступ — лише в `olehsemkiv`.

## Налаштування (один раз)

1. **Пароль БД.** Supabase Dashboard → Project Settings → Database. Якщо пароль невідомий — Reset database
   password (сайт це не ламає: він ходить через publishable key). Збережіть пароль у менеджері паролів.
   Простіше згенерувати пароль із літер і цифр: спецсимволи довелося б URL-кодувати.
2. **Адреса pooler (не секрет).** Dashboard → **Connect** → **Session pooler** (не «Direct connection»: прямий хост
   лише IPv6, а runner-и GitHub мають IPv4; і не Transaction pooler, порт 6543). Користувач `postgres.<ref>` і хост
   `aws-…pooler.supabase.com` мають збігатися з `DB_USER`/`DB_HOST` у `env` файлу `.github/workflows/backup.yml`.
3. **Секрет.** Цей репозиторій → Settings → Secrets and variables → Actions → New repository secret →
   Name `SUPABASE_DB_PASSWORD`, Value = **лише пароль** (без дужок і нічого навколо). Рядок підключення скрипт збере сам.
4. **Права.** Settings → Actions → General → Workflow permissions → Read and write permissions
   (у workflow вже є `permissions: contents: write`; перевірте, що немає обмежень на рівні організації).
5. **Сповіщення.** GitHub → Settings (особисті) → Notifications → Actions → увімкнути email для
   «Send notifications for failed workflows only».
6. **Перший запуск.** Вкладка Actions → **Backup** → Run workflow. Очікуваний час 3–5 хвилин.

## Розклад і запуск

- Автоматично: щопонеділка о 03:17 UTC.
- Вручну: Actions → Backup → Run workflow.
- Якщо на сайті нічого не змінилось, коміту немає («Без змін»). Раз на ~45 днів без змін робиться порожній
  коміт `keepalive`: GitHub вимикає розклад у репозиторіях без активності 60 днів.
- Якщо запуск упав, GitHub надішле email. Типові причини: проєкт Supabase на паузі (відновіть у Dashboard),
  змінено пароль БД (оновіть секрет), перевірка цілісності не пройшла (див. лог кроку «Verify backup»).

## Як перевірити бекап

1. У Actions останній запуск зелений, у логу немає пароля (GitHub маскує секрети, але гляньте й самі).
2. Файли `db/*.sql` непорожні; `meta/counts.json` збігається з тим, що показує `ops/counts.sql` на живій БД
   (Supabase SQL Editor, запит лише читає).
3. `db/data.sql` містить `COPY "auth"."users"` (CLI квотує всі ідентифікатори; `verify.sh` приймає й варіант без
   лапок), але не містить `COPY` для `auth.refresh_tokens`, `auth.sessions`, `storage.objects`.
4. `db/extras.sql` містить політики `avatars`/`cards`/`catalog` і тригер на `auth.users`.
5. Раз на 3 місяці — повне тестове відновлення в тимчасовий проєкт за `docs/restore.md` у репозиторії `kyo-collector`.

## Відновлення

Покрокова інструкція — `docs/restore.md` у репозиторії `kyo-collector`. Для фото потрібен `ops/restore-storage.mjs`
(Node 20+, `npm install` у папці `ops/`).

## Обслуговування

- **Версія CLI.** Закріплена у `.github/workflows/backup.yml` (`supabase/setup-cli`, `version`). Оновлюйте свідомо,
  після цього — ручний запуск і перевірка.
- **Зміна пароля БД** → оновіть секрет `SUPABASE_DB_PASSWORD`.
- **Keepalive** — щодня легкий запит до БД (Actions → Keepalive), щоб Free-проєкт Supabase не засинав.
- **Тестове відновлення** → Actions → **Restore test** → Run workflow (без секретів; також раз на квартал сам). Див. `RESTORE.md`.
- **Історія росте.** Фото незмінні (нове фото = новий файл), SQL-дамп дельтами: це десятки МБ на роки. Якщо репозиторій
  колись перевищить ~500 МБ, «стисніть» історію: створіть тег на старий стан (`git tag archive-YYYY`), зробіть
  orphan-гілку з поточним станом (`git checkout --orphan fresh && git add -A && git commit -m "snapshot"`),
  замініть `main` (`git push --force origin fresh:main`). Автоматично цього не робимо.
- **Поточні обмеження.** Бекап раз на тиждень: втрата до 7 днів змін. Частота — один рядок `cron` у workflow.

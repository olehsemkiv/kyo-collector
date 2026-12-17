# Відновлення сайту з бекапу

Інструкція для випадку, коли проєкт Supabase втрачено або треба підняти копію в новому проєкті. Бекапи лежать у приватному
репозиторії `olehsemkiv/kyo-collector-backups` (щотижня, див. `ops/backup/README.md`). Для швидкої перевірки даних без
Supabase є ZIP-експорт у `/settings` → «Експорт даних».

> Статус: кроки 3–8 перевірено автоматичним тестом 2026-12-17 (workflow «Restore test» у репозиторії бекапів: бекап
> відновлюється в локальний Supabase на runner-і GitHub, усі кількості збіглися, RLS/тригер/політики на місці).
> Кроки 9–11 (Google OAuth, Vercel, вхід на сайті) тестом не покриті — їх перевіряють лише при справжньому відновленні.

## 0. Що потрібно

- `git`, `psql` (клієнт PostgreSQL 15+; на Windows — встановлення PostgreSQL з вибраним лише Command Line Tools, або WSL)
  і Node.js 20+ (для фото).
- Акаунт Supabase (Free дозволяє 2 активні проєкти), доступ до Google Cloud (OAuth) і Vercel.

## 1. Клонувати бекап

```bash
git clone https://github.com/olehsemkiv/kyo-collector-backups.git
cd kyo-collector-backups
# потрібен стан на певну дату? знайдіть коміт у `git log` і: git checkout <коміт>
```

## 2. Новий проєкт Supabase

1. supabase.com → New project (Free). Запишіть **ref** (20 символів в URL) і пароль БД.
2. Connect → **Session pooler** → скопіюйте рядок, підставте пароль. Збережіть у змінну лише у своєму терміналі,
   без запису в історію оболонки (`read -s` не показує введене й не кладе пароль у history):

```bash
read -rsp 'Рядок підключення (Session pooler): ' NEW_DB_URL; echo; export NEW_DB_URL
export OLD_REF='jjkwcfnszbroztphaaqi'   # ref старого проєкту (є в meta/info.json)
export NEW_REF='<новий-ref>'
```

**Версії Postgres.** Подивіться `meta/info.json` (поле `postgres`): новий проєкт має бути тієї самої мажорної версії
або новішої (Dashboard → Settings → Infrastructure). Дамп із новішого сервера в старіший може не застосуватись.
У `auth.users` між версіями Supabase бувають різні набори колонок: якщо `data.sql` падає на `COPY auth.users`
(`column ... does not exist` або зайва колонка), відкрийте `\d auth.users` у новому проєкті, у копії
`/tmp/restore/data.sql` приведіть список колонок і рядки `COPY "auth"."users" (...)` до колонок нового проєкту
(зайві стовпці видаліть разом зі значеннями, відсутні лишіть за замовчуванням) і повторіть крок 5. Те саме для
`auth.identities`. Проєкт у процесі відновлення порожній, тож повтор безпечний.

## 3. Права за замовчуванням — ДО схеми

Цей проєкт не видає прав на нові таблиці автоматично. Скинемо дефолтні права, щоб права з дампу не розширились:

```bash
psql "$NEW_DB_URL" -v ON_ERROR_STOP=1 <<'SQL'
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on functions from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
SQL
```

## 4. Прив'язка до нового ref

Старий ref зашитий у функції `public.check_profile_avatar_url()` (перевірка URL аватара) і в `profiles.avatar_url`.
Замінюємо в **копіях** файлів, оригінали не чіпаємо:

```bash
mkdir -p /tmp/restore
# Рядки `SET (pg_attver=...)` — службова позначка платформи Supabase; без фільтра psql падає з
# `unrecognized parameter "pg_attver"` (перевірено тестовим відновленням). На дані не впливає.
grep -v 'SET (pg_attver=' db/schema.sql | sed "s/$OLD_REF/$NEW_REF/g" > /tmp/restore/schema.sql
sed "s/$OLD_REF/$NEW_REF/g" db/data.sql   > /tmp/restore/data.sql
grep -c "$OLD_REF" /tmp/restore/schema.sql /tmp/restore/data.sql   # має бути 0 в обох
```

Якщо `grep` знайшов ще входження — це місце, яке треба замінити вручну; запишіть сюди, що знайшли.

## 5. Ролі, схема, дані

Спершу ролі (їх треба створити до схеми, бо схема може на них посилатись). Кастомних ролей у проєкті немає, але
перевіряємо:

```bash
grep -ci "create role" db/roles.sql
```

Якщо 0 — крок пропустіть. Якщо більше — застосуйте без `ON_ERROR_STOP` (службові ролі Supabase в новому проєкті вже
існують, помилки «already exists» для них очікувані):

```bash
psql "$NEW_DB_URL" -f db/roles.sql
```

Потім схема й дані:

```bash
# Нова версія Supabase може мати інші колонки/таблиці в службових схемах auth і storage.
# Підганяємо копію даних під новий проєкт (схема public не змінюється). Якщо скрипт пише «УВАГА» —
# частину даних auth/storage відновити не можна: зупиніться й розберіться.
psql "$NEW_DB_URL" -X -q -t -A -v ON_ERROR_STOP=1 -f ops/target-columns.sql > /tmp/restore/columns.json
node ops/prepare-data.mjs /tmp/restore/data.sql /tmp/restore/columns.json /tmp/restore/data.fit.sql

psql "$NEW_DB_URL" --single-transaction -v ON_ERROR_STOP=1 -f /tmp/restore/schema.sql -f /tmp/restore/data.fit.sql
```

`data.sql` сам вмикає `session_replication_role = replica`, тож тригери під час завантаження не спрацьовують. Якщо
помилка `duplicate key` на `storage.buckets` — у новому проєкті вже є однойменні порожні bucket-и: видаліть їх
(`delete from storage.buckets where id in ('avatars','cards','catalog');` через SQL Editor) і повторіть цей крок.
Через `--single-transaction` після помилки нічого не застосується, тож повторювати безпечно.

## 6. Тригер на `auth.users` і політики Storage

```bash
psql "$NEW_DB_URL" -v ON_ERROR_STOP=1 -f db/extras.sql
```

Без цього кроку новий користувач не отримає профіль, а завантаження фото буде заборонено.

## 7. Файли Storage

Рядки `storage.objects` створює сам Storage API під час завантаження. Потрібен **секретний ключ НОВОГО проєкту**
(Dashboard → Settings → API Keys → Secret key). Вводьте його лише у своєму терміналі й видаліть після відновлення.

```bash
cd ops && npm ci && cd ..
read -rsp 'Секретний ключ нового проєкту: ' SUPABASE_SECRET_KEY; echo; export SUPABASE_SECRET_KEY
SUPABASE_URL="https://$NEW_REF.supabase.co" node ops/restore-storage.mjs
```

Скрипт відмовиться працювати зі старим проєктом, завантажить усі файли з `upsert` і звірить розміри через публічні URL.
Код виходу 0 = усе гаразд.

## 8. Перевірка кількостей

```bash
psql "$NEW_DB_URL" -X -q -t -A -f ops/counts.sql
cat meta/counts.json
```

Числа мають збігатися (`auth_users`, `cards`, `collection_items`, `storage.<bucket>.files/bytes` тощо).

## 9. Налаштування Dashboard (дампом не переносяться)

- Auth → Providers → Google: Client ID і Secret із Google Cloud (OAuth client «kyo-collector web»).
- Google Cloud → цей OAuth client → додати redirect URI `https://<новий-ref>.supabase.co/auth/v1/callback`.
- Auth → URL Configuration: Site URL `https://kyo-collector.vercel.app`; Redirect URLs `http://localhost:3000/**`
  і `https://kyo-collector.vercel.app/**`.
- Auth → Hooks → Before User Created → функція `public.hook_before_user_created`.

## 10. Застосунок

У Vercel (Settings → Environment Variables) і в локальному `.env.local` замініть `NEXT_PUBLIC_SUPABASE_URL` і
`NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` на значення нового проєкту (Dashboard → Settings → API Keys). Зробіть Redeploy.
`next.config.ts` ref не зашиває: хост для `next/image` береться зі змінної `NEXT_PUBLIC_SUPABASE_URL`.

## 11. Перевірка сайту

Увійти через Google, відкрити колекцію й кілька карток (фото відкриваються), темплейт, додати й видалити тестову картку
з фото. Потім очистити термінал: `unset NEW_DB_URL SUPABASE_SECRET_KEY`. Секретний ключ нового проєкту після відновлення краще видалити в Dashboard.

---

## Тестове відновлення

Бекап, який не перевіряли, — не бекап.

**Автоматично (основний спосіб).** У репозиторії бекапів workflow **Restore test** (Actions → Restore test →
Run workflow; сам запускається раз на квартал). Він піднімає на runner-і GitHub локальний Supabase (`supabase start`),
проходить кроки 3–8 цієї інструкції (`ops/restore-test.sh`) і звіряє кількості з `meta/counts.json`, а також перевіряє
RLS, тригер на `auth.users`, політики Storage і відсутність прав `anon`/TRUNCATE. Секретів не використовує — до робочого
проєкту доступу не має. Якщо впав — лог покаже крок; виправте скрипти й цю інструкцію разом.

Що знайшов перший запуск (уже враховано вище): службові `SET (pg_attver=...)` у схемі; інші колонки/таблиці в `auth` і
`storage` у новішій/старішій версії Supabase (→ `ops/prepare-data.mjs`, відновлюються лише `auth.users`,
`auth.identities`, `storage.buckets`); закриті для `postgres` службові таблиці Storage.

**Вручну (рідко, напр. раз на рік).** Повна перевірка разом із входом:
1. Створити тимчасовий другий Free-проєкт.
2. Пройти кроки 1–8 (Vercel не чіпати; сайт можна перевірити локально, підставивши нові ключі в `.env.local`).
3. Увійти локально через Google (потрібен крок 9 для тимчасового проєкту), глянути колекцію й фото.
4. **Видалити тимчасовий проєкт** (Project Settings → General → Delete project).

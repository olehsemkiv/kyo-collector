# Етап 25 — бекапи і експорт даних

## Мета
Не втратити колекцію, якщо щось станеться з Supabase-проєктом (Free-тариф не дає завантажувати бекапи, проєкт може «заснути»). Дві незалежні частини:
- **A.** Щотижневий автоматичний повний бекап (БД + усі фото) у приватний GitHub-репозиторій, плюс покрокова інструкція відновлення в новий Supabase-проєкт.
- **B.** Кнопка «Експорт даних» у `/settings`: ZIP із читабельними JSON/CSV і фото, щоб дані можна було перевикористати без Supabase.

Виміряно 2026-12-17: БД 15,8 МБ (разом з індексами й службовими таблицями; текстовий дамп наших даних — одиниці МБ), Storage ≈ 3,2 МБ (cards 566 файлів 2,4 МБ, catalog 49 файлів 0,65 МБ, avatars 2 файли 0,13 МБ), 566 карток, 347 записів колекції, 5 темплейтів, 2 користувачі.

## Зміни в базі
**Міграцій немає.** Обидві частини лише читають дані:
- A читає через пряме з'єднання з Postgres (роль `postgres`, пароль у GitHub Secrets), RLS не задіяний.
- B читає з браузера через наявний клієнт `@/lib/supabase/client` під RLS: `authenticated` уже має `select` на всі потрібні таблиці (`profiles`, `groups`, `members`, `albums`, `tags`, `cards`, `card_tags`, `card_members`, `collection_items`, `templates`, `template_sections`, `template_cards`, `template_saves`). `allowed_emails` і `auth.users` клієнту недоступні, тож email потрапити в експорт не може.

Bucket-и (з міграцій): `avatars` (public, `<uid>/<timestamp>.webp`), `cards` (public, `<uid>/<uuid>.webp|jpg`), `catalog` (public, `<uid>/<uuid>.webp|jpg`). Усі публічні, тож фото можна завантажити за `…/storage/v1/object/public/<bucket>/<name>` без секретного ключа. Шляхи незмінні: нове фото = новий файл. На цьому тримається інкрементальність бекапу.

---

## Частина A. Автоматичний бекап

### A1. Куди зберігати: порівняння

| Варіант | Плюси | Мінуси |
|---|---|---|
| **(а) окремий приватний репо `olehsemkiv/kyo-collector-backups`, кожен бекап = коміт** | Історія всіх тижнів без ротації. Git зберігає незмінні фото один раз, а текстовий SQL-дамп — дельтами. Можна `git clone` собі на диск. Права окремі від коду. Workflow живе в цьому ж репо й пушить у себе через `GITHUB_TOKEN`, тож **PAT не потрібен** | Історію не видалиш «просто так». Ліміти GitHub: файл до 100 МБ, репо бажано до 1 ГБ (нам вистачить на роки) |
| (б) artifacts | Нічого не комітиться | Зберігаються максимум 90 днів. Для приватних репо займають квоту Free (500 МБ). Щоразу повна копія, без дедуплікації. Старіші за 90 днів зникають, тож довгостроково не годиться |
| (в) гілка `backups` в основному репо | Один репо | Змішує код і персональні дані (Vercel клонує репо, а з ним і історію бекапів). Гілка росте разом з основним репо. Права workflow на запис у репо з кодом. Ризик випадково злити або видалити |

**Обрано (а), і workflow лежить у самому репо бекапів.** Так не потрібен PAT з доступом до іншого репо: вистачає вбудованого `GITHUB_TOKEN` з `permissions: contents: write`. Єдиний секрет — рядок підключення до БД. Основний репо `kyo-collector` бекап-workflow не містить і доступу до даних не має. Вихідні файли бекапу зберігаються в основному репо в `ops/backup/` (джерело правди, рев'ю, тести), а в репо бекапів їх один раз копіюють під час налаштування (крок A6). Змінюються вони рідко; під час зміни треба оновити обидва місця, і це записано в `ops/backup/README.md`.

PAT для пушу в інший репо описано в A7 лише як запасний варіант, якщо користувач захоче тримати workflow в основному репо. Рекомендацію див. у питаннях.

### A2. Чим дампити
**Supabase CLI** (`supabase db dump`, встановлюється через `supabase/setup-cli@v1`, версія закріплена). Перевірено в документації CLI (Context7, `/supabase/cli`):
- `db dump` запускає `pg_dump` у контейнері з образом під версію Postgres проєкту, тому потрібен Docker. На `ubuntu-latest` Docker є. Так ми не залежимо від того, що системний `pg_dump` на runner старший за сервер: `pg_dump` 16 не дампить Postgres 17.
- Схема (без прапорців) **виключає** службові схеми, серед них `auth` і `storage`.
- `--data-only` **залишає** дані `auth` і `storage` (виключено лише службові на кшталт `supabase_migrations`, `realtime`, `extensions`) і сам дописує `SET session_replication_role = replica;` на початку, тобто тригери під час відновлення не спрацьовують.
- `--role-only` дампить кастомні ролі (у нас їх, імовірно, немає, але файл беремо для повноти).
- `--use-copy` дає COPY замість INSERT: компактніше, швидше відновлюється, добре дифиться.
- `-x/--exclude <schema.table>` виключає таблиці з дампу даних. Перед реалізацією developer має перевірити точний синтаксис через `supabase db dump --help` закріпленої версії: чи можна повторювати прапорець, чи значення йдуть через кому.

Альтернатива (якщо з CLI виникнуть проблеми): `pg_dump` потрібної мажорної версії з apt.postgresql.org. Тоді схеми й виключення доведеться прописувати самим. Це запасний план, не основний.

### A3. Що саме дампимо (і чому)

| Файл | Що | Навіщо для відновлення |
|---|---|---|
| `db/roles.sql` | `--role-only` | Кастомні ролі (якщо з'являться) |
| `db/schema.sql` | Схема `public` (таблиці, view, функції, тригери, RLS-політики, grants) | Точна копія живої схеми, без залежності від того, чи всі міграції однаково застосовані |
| `db/data.sql` | `--data-only --use-copy`, **без** `storage.objects` і без auth-сесій (див. нижче) | Дані `public`, `auth.users` + `auth.identities` (вхід через Google прив'язується до тих самих `id` профілів), `storage.buckets` (налаштування bucket-ів: public, ліміти, MIME) |
| `db/extras.sql` | Генерується SQL-запитом через `psql`: `create policy …` для всіх політик `storage.objects` (з `pg_policies`) і `create trigger …` для наших тригерів на `auth.users` (`pg_get_triggerdef`, `not tgisinternal`) | Дамп схеми НЕ містить `auth` і `storage`, а наші об'єкти там є: тригер `on_auth_user_created` → `public.handle_new_user()` і політики запису в папку власника для `avatars`/`cards`/`catalog`. Без них новий проєкт не створить профіль і не дасть завантажити фото |
| `storage/manifest.csv` | `bucket_id, name, size, mimetype, created_at` з `storage.objects` (через `psql \copy`, сортовано) | Список файлів для завантаження, звірки й відновлення |
| `storage/<bucket>/<name>` | Самі файли | Відновлення Storage |
| `meta/counts.json` | Кількості рядків ключових таблиць + кількість і сума розмірів файлів за bucket-ами | Перевірка бекапу й відновлення |
| `meta/info.json` | Дата, версія Postgres (`select version()`), версія CLI, ref проєкту | Діагностика |

**Що виключаємо з `data.sql`:**
- `storage.objects`. Рядки Storage під час відновлення створює сам Storage API, коли завантажуємо файли (A8). Рядок без файлу дав би «биті» записи, а пряме видалення зі storage-таблиць у нових проєктах заблоковане. Метадані однаково лишаються в `manifest.csv`.
- `auth.sessions`, `auth.refresh_tokens`, `auth.flow_state`, `auth.one_time_tokens`, `auth.audit_log_entries`, `auth.mfa_amr_claims`, `auth.mfa_challenges`. У новому проєкті вони марні (інший JWT-секрет, після відновлення всі однаково входять заново), а refresh-токени чутливі. Якщо якоїсь із цих таблиць у проєкті немає, CLI/pg_dump може впасти, тож developer перевіряє список запитом до `information_schema.tables` перед першим запуском.

`public.allowed_emails` потрапляє в `data.sql`, отже email-и 2 користувачів лежать у приватному репо бекапів. Це неминуче, бо без білого списку відновлений сайт нікого не впустить. Репо приватне, доступ лише в `olehsemkiv`.

### A4. Фото: інкрементально, без service key
Скрипт `ops/backup/fetch-storage.sh` (bash + curl, без Node-залежностей):
1. Читає `storage/manifest.csv`.
2. Для кожного рядка, якщо `storage/<bucket>/<name>` ще немає або його розмір ≠ `size` із маніфесту, завантажує `https://<ref>.supabase.co/storage/v1/object/public/<bucket>/<name>` (`curl --fail --retry 3 --retry-all-errors`, до 4 паралельно через `xargs -P 4`). Ім'я перевіряється регуляркою `^[0-9a-f-]+/[0-9a-z.-]+\.(webp|jpg|png)$`, щоб ніщо з БД не вийшло за межі `storage/<bucket>/` (захист від `../`).
3. Файли, яких більше немає в маніфесті, видаляє з робочого дерева. В історії git вони лишаються, тобто бекап тижневої давнини їх ще містить.
4. Наприкінці звіряє: кількість файлів і сума розмірів у кожному bucket-і = маніфест. Якщо ні, `exit 1` (workflow червоний, приходить email).

Трафік: перший запуск ≈ 3 МБ, далі лише нові фото. Ліміт egress на Free (5 ГБ/міс) не загрожує.

### A5. Workflow `.github/workflows/backup.yml` (у репо бекапів)
- `on: schedule` раз на тиждень (`cron: "17 3 * * 1"`, понеділок 03:17 UTC; не рівно о годині, бо GitHub тоді перевантажений) + `workflow_dispatch` (ручний запуск кнопкою).
- `permissions: contents: write`. `concurrency: backup` (без паралельних запусків). `timeout-minutes: 20`.
- Кроки:
  1. `actions/checkout` (повна історія не потрібна, `fetch-depth: 1`).
  2. `supabase/setup-cli@v1` із закріпленою `version`.
  3. Перевірка, що секрет `SUPABASE_DB_URL` заданий (інакше зрозуміла помилка).
  4. `supabase db dump --db-url "$SUPABASE_DB_URL"` тричі (roles/schema/data, див. A3).
  5. `psql "$SUPABASE_DB_URL" -v ON_ERROR_STOP=1 -f ops/extras.sql > db/extras.sql`, потім `\copy` для маніфесту, потім `counts.sql` → `meta/counts.json`. `psql`-клієнт на runner уже є; клієнт старшої чи молодшої версії для простих запитів працює.
  6. `fetch-storage.sh`.
  7. Перевірки цілісності (`ops/verify.sh`): кожен `db/*.sql` непорожній; у `data.sql` є `COPY public.cards`, `COPY public.collection_items`, `COPY auth.users` (CLI квотує ідентифікатори: `COPY "public"."cards" (...)`, перевірки приймають обидва формати); кількість рядків COPY-блоку `public.cards` у межах `counts.json.cards` (counts не менше, не більше ніж на 20: нова картка між кроками); карток > 0, рядків маніфесту ≥ карток; Storage-звірка з кроку A4.
  8. Коміт, лише якщо є зміни: `git add -A`, автор `github-actions[bot]`, повідомлення `backup YYYY-MM-DD: N cards, M files`, `git push`.
- Секрет не потрапляє в лог: лише через `env:`, без `set -x`. Рядок підключення містить пароль, тому `echo` заборонено.
- **Сповіщення:** якщо запуск впав, GitHub сам надсилає email власнику (Settings → Notifications → Actions, «Send notifications for failed workflows only»). Додатково нічого не робимо.
- **Ресурси:** приватний репо на Free має 2000 хв Actions на місяць. Запуск займає ≈ 2–4 хв (більшість часу забирає завантаження образу Postgres), тобто ≈ 15 хв на місяць.
- **Бонус «не заснути»:** щотижневе з'єднання з БД — реальна активність. Supabase не гарантує, що саме цього достатньо, але разом зі звичайним користуванням сайтом ризик паузи мінімальний. На паузу запуск упаде з помилкою з'єднання, і прийде email, тобто це ще й сигнал.

**Ротація.** У git її не робимо: кожен тиждень є комітом, будь-який стан доступний через `git checkout <коміт>`. Оцінка росту: фото ≈ +сотні КБ на тиждень, SQL-дамп пишеться дельтами, сотні КБ на тиждень. Навіть 2–3 роки — десятки МБ, далеко від 1 ГБ. Якщо колись репо стане великим (>500 МБ), інструкція в `ops/backup/README.md` пропонує «стиснути історію»: новий orphan-коміт із поточним станом + тег на старий архів. Автоматично цього не робимо.

### A6. Кроки для користувача (налаштування, один раз)
Секрети вводить лише користувач. Claude підказує, куди натиснути.
1. **Пароль БД.** Supabase Dashboard → Project Settings → Database. Якщо пароль невідомий, Reset database password. Сайт це не зламає: застосунок ходить через publishable key, а не через пароль. Збережіть пароль у менеджері паролів.
2. **Рядок підключення.** Dashboard → кнопка **Connect** → вкладка «Connection string» → **Session pooler** (не «Direct connection»: прямий хост лише IPv6, а runner-и GitHub мають тільки IPv4). Вигляд: `postgresql://postgres.jjkwcfnszbroztphaaqi:[YOUR-PASSWORD]@aws-…pooler.supabase.com:5432/postgres`. Підставте пароль; спецсимволи в паролі треба URL-кодувати, тому простіше згенерувати пароль з літер і цифр.
3. **Репо бекапів.** GitHub (акаунт **olehsemkiv**, перевірити аватар угорі праворуч) → New repository → `kyo-collector-backups`, **Private**, без README. Або Claude створює його з дозволу користувача (див. питання).
4. **Секрет.** Репо `kyo-collector-backups` → Settings → Secrets and variables → Actions → New repository secret → Name `SUPABASE_DB_URL`, Value = рядок із кроку 2.
5. **Права workflow.** Settings → Actions → General → Workflow permissions → «Read and write permissions» (або залишити read-only: у workflow і так прописано `permissions: contents: write`; перевірити, що організаційних обмежень немає).
6. **Файли.** Claude копіює вміст `ops/backup/` з основного репо в корінь репо бекапів (`.github/workflows/backup.yml`, `ops/*.sh`, `ops/*.sql`, `README.md`, `.gitattributes` з `*.webp binary`, `*.jpg binary`) і пушить. Remote — `https://github.com/olehsemkiv/kyo-collector-backups.git`, особистий акаунт. Перед пушем `git remote -v`.
7. **Перший запуск.** Actions → «Backup» → Run workflow. Дочекатися зеленого (≈ 3 хв) і перевірити (див. «Як перевірити»).
8. **Сповіщення.** GitHub → Settings (особисті) → Notifications → Actions → увімкнути email для failed workflows.

### A7. Запасний варіант із PAT (лише якщо workflow житиме в основному репо)
GitHub → Settings → Developer settings → Personal access tokens → **Fine-grained tokens** → Generate. Resource owner `olehsemkiv`, Repository access «Only select repositories» → `kyo-collector-backups`, Permissions → Repository → **Contents: Read and write** (решта No access), термін дії 1 рік (нагадування продовжити). Токен зберегти як секрет `BACKUP_PUSH_TOKEN` в основному репо. **Не рекомендовано:** зайвий секрет із терміном дії і зв'язок «репо з кодом → дані».

### A8. Відновлення: `docs/restore.md` (новий файл)
Покрокова інструкція «як підняти все в новому Supabase-проєкті» (українською, для людини без досвіду DevOps):
1. **Підготовка:** клонувати `kyo-collector-backups` (або вибрати потрібний коміт/дату через `git checkout`). Потрібні `psql` і Node (для завантаження фото). На Windows `psql` дає встановлення PostgreSQL client або WSL; альтернатива — запуск із GitHub Codespace або з ручного workflow `restore.yml` (див. нижче).
2. **Новий проєкт:** створити Supabase-проєкт (Free), записати ref і пароль, узяти Session pooler URL.
3. **Права за замовчуванням ДО схеми** (за документацією CLI, і це наш нюанс із §5 HANDOFF): `alter default privileges in schema public revoke all on tables/functions/sequences from anon, authenticated;`.
4. **Схема й дані одним викликом:**
   `psql "$NEW_DB_URL" --single-transaction -v ON_ERROR_STOP=1 -f db/roles.sql -f db/schema.sql -f db/data.sql`
   (`data.sql` сам вимикає тригери через `session_replication_role = replica`).
5. **auth/storage-доповнення:** `psql … -f db/extras.sql` (тригер на `auth.users` і політики `storage.objects`).
6. **Прив'язка до нового ref.** Старий ref `jjkwcfnszbroztphaaqi` зашитий у: функції `public.check_profile_avatar_url()` (регулярка) і `profiles.avatar_url` (повні URL). Готовий фрагмент SQL у `docs/restore.md`: `create or replace function` з новим ref (текст брати з `schema.sql`, замінити ref) + `update public.profiles set avatar_url = replace(avatar_url, '<old>.supabase.co', '<new>.supabase.co') where avatar_url like '%<old>.supabase.co%';`. Developer грепає `schema.sql` після першого бекапу на інші входження старого ref і доповнює список.
7. **Файли Storage:** bucket-и вже є (рядки `storage.buckets` у `data.sql`). Завантажити файли скриптом `ops/restore-storage.mjs` (у репо бекапів, Node 20+, `@supabase/supabase-js`). Скрипт обходить `storage/<bucket>/**` і завантажує з `upsert: true`, `contentType` за розширенням, `cacheControl: "31536000"` для `cards`/`catalog`. Для нього потрібен **секретний ключ НОВОГО проєкту** (Settings → API Keys → Secret key). Користувач вставляє його лише в змінну середовища `SUPABASE_SECRET_KEY` у своєму терміналі, після відновлення ключ видаляє. Наприкінці скрипт звіряє кількість/розміри з `manifest.csv`.
8. **Налаштування дашборду (дампом не переносяться):** Auth → Providers → Google (Client ID/Secret з Google Cloud); Google Cloud → OAuth client → додати redirect `https://<new>.supabase.co/auth/v1/callback`; Auth → URL Configuration (Site URL, Redirect URLs, як у HANDOFF §2); Auth → Hooks → Before User Created → `public.hook_before_user_created`.
9. **Застосунок:** у Vercel (і `.env.local`) замінити `NEXT_PUBLIC_SUPABASE_URL` і publishable key на нові, Redeploy. У `next.config.ts` оновити `images.remotePatterns` з хостом Supabase, якщо там зашито старий ref (developer перевіряє грепом і записує в інструкцію точний файл/рядок).
10. **Перевірка відновлення:** SQL з `meta/counts.json`-запиту (`ops/counts.sql`) на новій БД дає ті самі числа; увійти на сайт, відкрити колекцію, фото, темплейт, додати й видалити тестову картку з фото.

**Тестове відновлення (раз на 3 місяці, в нагадуванні в `docs/restore.md`):** створити тимчасовий другий Free-проєкт (Free дозволяє 2 активні), пройти кроки 2–7 і 10 (без Vercel; сайт можна перевірити локально, підставивши нові ключі в `.env.local`), потім видалити тимчасовий проєкт. Перший такий тест — одразу після першого бекапу, в межах цього етапу (див. «Як перевірити»).

Необов'язково (не в цьому етапі, лише згадка в `restore.md`): `restore.yml` з `workflow_dispatch`, який робить кроки 3–5 у новий проєкт за секретом `RESTORE_DB_URL`.

---

## Частина B. Кнопка «Експорт даних»

### B1. Де будувати архів: у браузері
- **Сервер (Route Handler на Vercel Hobby):** тіло відповіді функції обмежене ≈ 4,5 МБ, а вже зараз фото ≈ 3,2 МБ + JSON, тож упремося після першого ж росту колекції. Додаються ліміт часу виконання і трафік Vercel. **Відхилено.**
- **Браузер:** дані читаються наявним клієнтом під RLS (сесія вже є), фото — з публічних URL (CDN Supabase, CORS для public-об'єктів відкритий), архів збирається в пам'яті й зберігається через `Blob` + `<a download>`. Обсяги (~5 МБ) для браузера дрібні.

**Бібліотека — `fflate`** (перевірено через Context7, `/101arrowz/fflate`): ZIP-стиснення ≈ 7 КБ minified, tree-shakable (`import { zipSync, strToU8 } from "fflate"`). `jszip` — ≈ 95 КБ і повільніший; нам не потрібні його можливості (читання ZIP). Завантажується **динамічним `import("fflate")` по кліку**, тобто в бандл сторінки не потрапляє. Фото (`.webp/.jpg` уже стиснуті) кладемо з `level: 0` (store), JSON/CSV/TXT — `level: 6`. Для ~5 МБ достатньо `zipSync` (менше 100 мс). Якщо архів виросте до десятків МБ, можна перейти на `zip` (async, у воркерах) без зміни формату.

### B2. Чиї дані (рекомендація — у питаннях)
За замовчуванням (рекомендація): **увесь спільний каталог + колекції ВСІХ користувачів + усі темплейти + профілі без email**. Мета — «перевикористати все заповнене в майбутньому», а друзі й так бачать усе одне одного на сайті, тож RLS нічого нового не відкриває. Альтернатива — лише своя колекція і свої темплейти (каталог однаково весь, бо колекція посилається на картки каталогу).

### B3. Формат архіву `kyo-collector-export-YYYY-MM-DD.zip`
```
README.txt                 — опис формату українською (генерується з шаблону, див. нижче)
manifest.json              — { format: "kyo-collector-export", version: 1, exportedAt, exportedBy: username,
                               counts: {...}, missingPhotos: [...] }
data/catalog.json          — { groups, members, albums, tags, cards }
data/collections.json      — [{ user: { id, username, displayName }, items: [...] }]
data/templates.json        — [{ id, title, description, kind, createdBy: username, createdAt, updatedAt,
                               savedBy: [username...],
                               sections?: [{ title, position, albumId, albumTitle, cards: [{ cardId, position }] }],
                               rule?: { groupId, groupName, members: [{id,name}], albums: [{id,title}], albumNone,
                                        excludeAlbums: [...], excludeAlbumNone, tags: [...], excludeTags: [...] } }]
data/profiles.json         — [{ id, username, displayName, avatar: "photos/avatars/…" | null,
                               favoriteMemberId, favoriteAlbumId }]   (без email, без Google-URL аватара)
csv/cards.csv              — одна картка = рядок: id, гурт, учасниці, альбом, назва, теги, автор, дата, фото
csv/collection-<username>.csv — статус, кількість, нотатка, додано, у вітрині + поля картки
photos/cards/<Гурт>/<Альбом або «Інше»>/<Учасниці> - <Назва> - <id8>.<ext>
photos/catalog/groups/<Гурт> - <id8>.<ext>
photos/catalog/members/<Гурт>/<Учасниця> - <id8>.<ext>
photos/catalog/albums/<Гурт>/<Альбом> - <id8>.<ext>
photos/avatars/<username>.<ext>
```
- **Ідентифікатори зберігаються скрізь** (uuid), а поруч людські назви. Так JSON можна і читати, і імпортувати назад.
- **Картка в `catalog.json`:** `{ id, group: {id,name}, album: {id,title}|null, members: [{id,name}]` (одиночна = 1, юніт = 2..20, «уся група» = `[]`, плюс `memberLabel` як на сайті, наприклад «Yeji, Yuna», або «Уся група»)`, tags: [{id,name}], caption, createdBy: username, createdAt, photo: "photos/cards/…" }`. Поле `photo` — **точний відносний шлях у ZIP**, тож зіставлення JSON ↔ файл однозначне.
- **Запис колекції:** `{ cardId, status: "have"|"shipping"|"wishlist", quantity, note, addedAt, featured: boolean }`.
- **Імена файлів** — чиста функція `exportFileName`: прибирає `<>:"/\|?*` і керівні символи, крапки/пробіли на кінці, зарезервовані імена Windows (`CON`, `NUL`…), обрізає до 60 символів на сегмент, а `id8` (перші 8 символів uuid) робить ім'я унікальним. Unicode (корейська, кирилиця) лишається.
- **CSV:** UTF-8 з BOM (щоб Excel відкрив кирилицю/корейську), роздільник `,`, екранування за RFC 4180 (лапки, коми, переноси в нотатках). Також захист від CSV-ін'єкцій: значення, що починаються з `= + - @`, префіксуються `'`.
- **README.txt:** що за архів, дата й автор експорту, опис кожного файлу й полів, статуси українською (have = «В наявності», shipping = «В дорозі», wishlist = «Wishlist»), як зіставити фото з JSON, «Інше» = картки без альбому, юніт-картки.

### B4. Як читаємо дані
- Новий модуль `src/lib/export/fetch.ts` (клієнтський): для кожної таблиці — явний список колонок, `.order(<pk>)` і **сторінки по 1000** через `.range(from, from+999)` (PostgREST max-rows), доки сторінка не прийде неповною. Загальний хелпер `fetchAllPages(build, pageSize = 1000)`. Таблиці: `profiles`, `groups`, `members`, `albums`, `tags`, `cards`, `card_tags`, `card_members`, `collection_items`, `templates`, `template_sections`, `template_cards`, `template_saves`. Сирі таблиці, не view: так немає PGRST201 через неоднозначні embed-и і view-логіка не дублюється.
- **Узгодженість:** читання йде кількома запитами, тож якщо хтось редагує під час експорту (кілька секунд), можна отримати «посилання на неіснуюче». Маппер це толерує: невідомий id → назва `null` + запис у `manifest.warnings`. Знімок «на момент» не гарантуємо, і це записано в README.
- **Фото:** публічні URL через наявні `cardPublicUrl` (`lib/cards/storage.ts`), `catalogPublicUrl` (`lib/catalog/images.ts`), а для аватара — `storagePathFromPublicUrl` (`lib/profile/avatar.ts`). Google-аватари (`lh3.googleusercontent.com`) **не** завантажуємо, бо це не наші дані. До 6 паралельних `fetch`, 2 повтори з паузою, `AbortSignal`. Фото, яке не вдалося отримати, **не валить експорт**: потрапляє в `manifest.missingPhotos`, а в UI з'являється попередження «Не вдалося завантажити N фото — архів створено без них».
- Чиста логіка (маппінг, імена, CSV, README) — у `src/lib/export/*.ts` **без імпортів Supabase/DOM**, щоб тестуватися у Vitest.

### B5. UI
- Нова панель у `/settings` (після «Тема»): `Panel` з іконкою `Download` (lucide), заголовок **«Експорт даних»**, опис: «Архів ZIP з усім каталогом, колекціями, темплейтами й фото. Зручно зберегти собі на диск про всяк випадок.»
- Клієнтський компонент `src/app/(app)/settings/export-panel.tsx`: кнопка `Button` **«Завантажити архів»**. Під час роботи кнопка `disabled` з текстом «Готую архів…», поруч кнопка **«Скасувати»** (`AbortController`).
- Прогрес (`aria-live="polite"`, через наявний `lib/a11y/announce.ts` для фінального повідомлення): «Читаю дані… (5/13)», «Завантажую фото: 120 з 617», «Пакую архів…», а потім «Готово: 566 карток, 617 фото, 3,4 МБ». Смужка прогресу — `<progress>` зі стилями на токенах (сирих кольорів не можна, `no-raw-colors.test.ts`).
- Помилки — `InlineAlert tone="danger"`: «Не вдалося прочитати дані. Перевірте з'єднання і спробуйте ще раз.» (збій БД/мережі на етапі даних = повний провал). Сесія закінчилась (401/PGRST301) → «Сесія закінчилась — оновіть сторінку й увійдіть знову.» Попередження про пропущені фото — `tone="warning"` (або наявний аналог; перевірити варіанти `InlineAlert`).
- Під час експорту `beforeunload` не ставимо: це лише читання, втрата нічого не ламає.
- Сторінка вже за `requireUser()` (білий список), тож доступ не ширший за наявний.

---

## Файли

### Основний репо `kyo-collector`
Створити:
- `ops/backup/README.md` — що це, як налаштувати (A6), як оновлювати копію в репо бекапів, як «стиснути історію».
- `ops/backup/.github/workflows/backup.yml` — workflow (A5). Лежить у підпапці `ops/`, тому в основному репо не запускається.
- `ops/backup/ops/fetch-storage.sh`, `ops/backup/ops/verify.sh` — A4, A5.7.
- `ops/backup/ops/extras.sql` — генерує `create policy`/`create trigger` (A3).
- `ops/backup/ops/manifest.sql`, `ops/backup/ops/counts.sql` — маніфест Storage і кількості (`json_build_object`, як у наших знімках «до/після»).
- `ops/backup/ops/restore-storage.mjs` — завантаження файлів у новий проєкт (A8 п. 7).
- `ops/backup/.gitattributes` — `*.webp binary`, `*.jpg binary`, `*.png binary`, `*.sh text eol=lf`.
- `docs/restore.md` — інструкція відновлення (A8) + тестове відновлення + чекліст «раз на 3 місяці».
- `src/lib/export/types.ts` — типи сирих рядків і формату експорту (`ExportBundle`, `ExportCard` …).
- `src/lib/export/build.ts` — чиста функція `buildExport(raw, options) → { files: Record<path, string>, photos: PhotoJob[], warnings }` (маппінг таблиць → JSON/CSV, зіставлення фото).
- `src/lib/export/file-names.ts` — `exportFileName`, `photoPathForCard/Group/Member/Album/Avatar`, гарантія унікальності шляхів.
- `src/lib/export/csv.ts` — `toCsv(rows, columns)` з BOM, RFC 4180 і захистом від формул.
- `src/lib/export/readme.ts` — текст README.txt.
- `src/lib/export/fetch.ts` — `fetchAllPages` + `fetchExportRaw(client, signal, onProgress)`.
- `src/lib/export/photos.ts` — `downloadPhotos(jobs, { concurrency: 6, retries: 2, signal, onProgress })`.
- `src/lib/export/zip.ts` — `createZip(files, photos)` через динамічний `import("fflate")`.
- `src/app/(app)/settings/export-panel.tsx` — UI (B5).
- Тести (див. нижче).

Змінити:
- `src/app/(app)/settings/page.tsx` — додати панель «Експорт даних».
- `package.json` / `package-lock.json` — залежність `fflate` (точна версія, як для dnd-kit).
- `HANDOFF.md` — §1 (етап 25), §2 (репо бекапів, секрет `SUPABASE_DB_URL`, де дивитись бекапи), §8 (нагадування про тестове відновлення).
- `docs/plan.md` — рядок у «Відомі обмеження»: бекап раз на тиждень (втрата до 7 днів змін), експорт без знімка-транзакції.

### Репо `olehsemkiv/kyo-collector-backups` (створюється на кроці A6)
`.github/workflows/backup.yml`, `ops/*`, `README.md`, `.gitattributes` (копія `ops/backup/`), далі `db/`, `storage/`, `meta/` — комітить workflow.

---

## Кроки реалізації
1. **B, чиста логіка:** `types.ts`, `file-names.ts`, `csv.ts`, `readme.ts`, `build.ts` + тести.
2. **B, I/O:** `fetch.ts` (сторінки по 1000), `photos.ts` (паралелізм, повтори, abort), `zip.ts` (`fflate`, dynamic import) + тести з моками.
3. **B, UI:** `export-panel.tsx`, підключення в `/settings`. `npm run lint`, `npm run test`, `npm run build`.
4. **A, скрипти:** `ops/backup/*` (workflow, sh, sql, mjs, README). Локальна перевірка `shellcheck` (якщо доступний) і `bash -n`. SQL-запити `extras.sql`/`counts.sql`/`manifest.sql` Claude перевіряє в Supabase SQL Editor (лише `select`, нічого не змінюють).
5. **A, документація:** `docs/restore.md`.
6. Tester + reviewer (рев'ю обов'язково дивиться: секрет не логується, регулярка шляхів у `fetch-storage.sh`, виключені auth-таблиці, CSV-ін'єкції, жодних email в експорті).
7. **Налаштування з користувачем (A6):** пароль, Session pooler URL, репо, секрет. Claude копіює файли, пушить у репо бекапів, разом запускаємо workflow вручну.
8. **Перший тест відновлення** в тимчасовий Free-проєкт (за `docs/restore.md`), уточнення інструкції за результатами, видалення тимчасового проєкту.
9. Оновити `HANDOFF.md`, `docs/plan.md`. Коміт основного репо — за командою користувача.

---

## Як перевірити

### Тести (Vitest, `src/lib/export/*.test.ts`)
- `file-names.test.ts`: заборонені символи, `CON`/`NUL`, крапка/пробіл у кінці, обрізання до 60 з цілими сурогатними парами (емодзі не ріжеться навпіл), корейські/кириличні назви лишаються, однакові назви різних карток → різні шляхи (через `id8`), картка без альбому → папка «Інше», юніт → «Yeji, Yuna», «уся група» → «Уся група».
- `csv.test.ts`: BOM, лапки/коми/переноси рядків, `null` → порожньо, префікс `'` для `=SUM(…)`, `+`, `-`, `@`.
- `build.test.ts` на маленькому фікстурному наборі: гурт + соло, юніт-картка, картка без альбому, теги, колекції 2 користувачів (have/shipping/wishlist, featured), manual-темплейт з розділами, dynamic-темплейт з правилом (включення, виключення, `album_none`), `template_saves`. Перевірити: кожне `photo` в JSON є серед шляхів `photos`; в результаті немає жодного `@` з email (у фікстурі email навмисно немає, перевіряємо, що жодне поле профілю, крім дозволених, не копіюється — allowlist полів); невідомий `album_id` → попередження, а не виняток; Google-аватар → `avatar: null`, без фото-завдання; `counts` у manifest = реальні довжини.
- `fetch.test.ts`: `fetchAllPages` склеює сторінки 1000+1000+3, зупиняється на неповній, на рівно 1000 робить ще один запит і отримує 0; помилка на 2-й сторінці → виняток; `signal.aborted` → зупинка.
- `photos.test.ts`: не більше N паралельних (лічильник у мок-fetch), повтор після 500, після вичерпання повторів → `missing`, abort зупиняє нові завдання.
- `zip.test.ts`: архів з `fflate` розпаковується `unzipSync` назад, імена й вміст збігаються, фото з `level 0`.
- `ops-backup.test.ts` (статичний, як наші `*.migration.test.ts`): у `backup.yml` є `workflow_dispatch`, `schedule`, `permissions: contents: write`, `concurrency`, `timeout-minutes`; немає `set -x`/`echo $SUPABASE_DB_URL`; `--exclude` містить `storage.objects` і `auth.refresh_tokens`; `fetch-storage.sh` містить перевірку регуляркою шляху.
- Наявні ґарди мають лишитися зеленими (`no-raw-colors`, `contrast`, `no-window-confirm`).

### У браузері (localhost, Claude in Chrome)
- `/settings`: панель «Експорт даних» в обох темах, на вузькій ширині кнопки не вилазять.
- Натиснути «Завантажити архів»: прогрес іде по етапах, файл `kyo-collector-export-2026-12-…zip` завантажився. DevTools → Network: `fflate`-чанк вантажиться лише після кліку.
- «Скасувати» посеред фото: кнопка знову активна, файлу немає, помилок у консолі немає.
- Розпакувати архів (Windows Explorer): імена папок/файлів читабельні, не обрізані дивно. `catalog.json` — 566 карток, `collections.json` — 347 записів сумарно (якщо всі користувачі), 5 темплейтів. Відкрити `csv/cards.csv` в Excel: кирилиця/корейська без «кракозябр». Вибірково 3 картки (у т.ч. юніт і «Інше»): поле `photo` → файл існує і це те саме фото, що на сайті. `grep -r "@" data/` — жодних email.
- Відключити мережу (DevTools Offline) перед кліком → зрозуміла помилка.

### Бекап (після кроку 7)
- Actions → Backup → Run workflow: зелений менш ніж за 5 хв. У лозі немає пароля (GitHub маскує секрети, але перевірити й так).
- У репо бекапів: `db/roles.sql`, `db/schema.sql`, `db/data.sql`, `db/extras.sql` непорожні; `storage/cards` — 566 файлів, `catalog` — 49, `avatars` — 2 (або актуальні числа з маніфесту); `meta/counts.json` збігається з SQL Editor-запитом на живій БД.
- `data.sql`: є `COPY "auth"."users"` (або без лапок), немає COPY для `auth.refresh_tokens`, `auth.sessions`, `storage.objects`.
- `extras.sql`: політики `avatars`/`cards`/`catalog` і тригер на `auth.users`.
- Другий ручний запуск без змін на сайті → коміту немає («nothing to commit»). Додати картку на сайті → третій запуск → коміт із 1 новим фото + diff у `data.sql`.
- Тестове відновлення (крок 8): числа збігаються, вхід Google у локальному застосунку з новими ключами працює, фото відкриваються.

---

## Ризики
- **З'єднання з runner-а.** Прямий хост `db.<ref>.supabase.co` доступний лише через IPv6, а GitHub runner-и — IPv4, тому обов'язково Session pooler (порт 5432). Transaction pooler (6543) для `pg_dump` не підходить.
- **Пароль `postgres` у GitHub Secrets** дає повний доступ до БД. Пом'якшення: секрет лише в приватному репо бекапів, workflow не приймає зовнішніх PR, сторонні actions лише офіційні (`actions/checkout`, `supabase/setup-cli`) і закріплені на версію/SHA. Покращення на потім (не в цьому етапі): окрема read-only роль для дампу. Чи дозволяє Supabase видати їй `pg_read_all_data` і читання `auth.users`, треба перевірити окремо.
- **Схема дампу без `auth`/`storage`.** Наші об'єкти там переносить `extras.sql`. Якщо в майбутньому з'явиться ще щось у цих схемах (тригер, функція), `extras.sql` має це підхопити автоматично (він читає каталоги Postgres, а не жорсткий список). Функції в `auth`/`storage` ми не створюємо: усе наше лежить у `public`.
- **Зашитий ref проєкту** (`check_profile_avatar_url`, `avatar_url`, `remotePatterns`) — під час відновлення замінюється вручну за інструкцією.
- **Зміни поведінки CLI між версіями** (прапорці, виключення схем) — версія закріплена. Оновлюємо свідомо, після цього ручний запуск і перевірка.
- **Supabase-проєкт на паузі** → бекап червоний. Email від GitHub — сигнал відновити проєкт у дашборді.
- **GitHub як єдине місце.** Якщо втратити доступ до акаунта, втратимо і код, і бекапи. Пом'якшення — частина B: періодично зберігати ZIP-експорт на свій диск або Google Drive. Можна й `git clone` репо бекапів локально.
- **Втрата до 7 днів змін** між бекапами — прийнятно для хобі-колекції, частоту можна змінити одним рядком cron.
- **Експорт у браузері на телефоні** при дуже великих колекціях може впертися в пам'ять. Поки ~5 МБ, далеко до межі. Async `zip` або стрімінг — на потім.
- **CORS публічних фото.** Якщо Supabase CDN раптом не віддасть `Access-Control-Allow-Origin`, `fetch` фото впаде. Перевірити першим у браузері (крок 3). Запасний варіант: `supabase.storage.from(bucket).download(path)` через клієнт.

---

## Питання до користувача
1. **Чиї колекції в експорті?** (а) колекції всіх друзів + каталог + усі темплейти; (б) лише своя колекція і свої темплейти, каталог повністю. **Рекомендую (а):** мета — зберегти все заповнене, друзі й так бачать одне одного.
2. **Де живе workflow бекапу?** (а) у репо бекапів, без PAT, лише секрет БД; (б) в основному репо + fine-grained PAT на репо бекапів. **Рекомендую (а).**
3. **Хто створює репо `kyo-collector-backups`?** Користувач сам (2 хв, інструкція в A6) або Claude з дозволу користувача через його залогінений GitHub у Chrome (лише акаунт olehsemkiv, Private). **Рекомендую: Claude з дозволу**, а секрет `SUPABASE_DB_URL` і пароль БД вводить лише користувач.
4. **Частота автобекапу:** раз на тиждень (рекомендую: мало хвилин Actions, втрата до 7 днів) або щодня (втрата до доби, ≈ 90 хв Actions на місяць, теж у межах Free).
5. **Скільки зберігати:** уся історія в git без ротації (рекомендую, на роки вистачить) чи раз на рік «стискати» історію.
6. **Тестове відновлення в тимчасовий Supabase-проєкт одразу після першого бекапу** (≈ 20–30 хв спільної роботи, потім проєкт видаляємо): робимо зараз (рекомендую, бо неперевірений бекап — не бекап) чи пізніше?

### Відповіді користувача (2026-12-17) — усі за рекомендаціями
1. Експорт: каталог + темплейти + колекції **усіх друзів** (без email).
2. Workflow живе в репо бекапів, пушить через `GITHUB_TOKEN` (без PAT).
3. Репозиторій `olehsemkiv/kyo-collector-backups` (приватний) створює **Claude** у Chrome під olehsemkiv; секрет `SUPABASE_DB_URL` (пароль) вводить лише користувач.
4. Частота — **щотижня** + ручний запуск.
5. Зберігання — уся історія в git, без ротації.
6. Тестове відновлення в тимчасовий Free-проєкт — **одразу після першого бекапу**.

---

## Стан реалізації (2026-12-17)

- [x] Кроки 1–3: частина B (логіка `src/lib/export/*`, тести, UI `/settings` → «Експорт даних»). Не перевірено в браузері (CORS публічних фото).
- [x] Крок 4: `ops/backup/*` (workflow, скрипти, README). `bash -n` і локальні прогони `fetch-storage.sh`/`verify.sh` з фейковим curl; сам дамп (`supabase db dump`, Docker) ще не запускався.
- [x] Крок 5: `docs/restore.md`.
- [ ] Кроки 6–9: рев'ю, налаштування репо бекапів (A6), перший запуск, тестове відновлення, HANDOFF.

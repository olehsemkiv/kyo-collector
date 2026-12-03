# Етап F: темплейти

## Мета
Темплейт — це «чеклист» карток. Він складається з довільних розділів (наприклад «Eleven», «Love Dive»…), а в кожному розділі в заданому порядку стоять картки з каталогу. Хто переглядає темплейт, бачить звірку зі своєю колекцією (або з колекцією друга): картки «В наявності» накриті зеленим, «В дорозі» — жовтим, решта без накладки. Прогрес видно по кожному розділу й загалом.

Темплейти всіх користувачів лежать у каталозі (таб «Темплейти»). Будь-який чужий темплейт можна «Додати до моїх», і тоді він з'являється в «Моїх темплейтах» з **моїм** прогресом.

Пункт фідбеку: 10 (`docs/feedback-01.md`). Референс: `docs/references/templates-reference.webp`. Це вертикальний стек білих карток-розділів: заголовок, ряд невеликих фото, під кожним підпис версії, частина фото під напівпрозорим кольоровим шаром. Модель етапів C–E така: `cards` — спільний каталог, `owner_id` у ньому — автор; `collection_items` має PK `user_id+card_id` і статуси `have / shipping / wishlist`; лічильники рахують лише `have`.

## Рішення користувача (2026-12-03) — мають пріоритет над текстом нижче
1. **Накладка на фото:** напівпрозорий **зелений** означає «В наявності» (`have`), **жовтий** — «В дорозі» (`shipping`). Без накладки показуються картки, яких немає, і Wishlist. Значка ♡ для Wishlist **немає**.
2. **Редагує й видаляє темплейт лише автор.** Інші переглядають, звіряють і можуть додати його собі.
3. **Прогрес (відсоток, бар, «7 / 10») рахує лише «В наявності».** «В дорозі» в прогрес не входить. Поруч дрібним сірим текстом показуємо «+2 в дорозі», як деінде в застосунку (рішення планувальника; це не частина прогресу).
4. **«Розділ на кожен альбом гурту» йде від старіших альбомів до новіших.**
5. **Опис темплейту** — так, необов'язковий (до 500 символів).
6. **Не робимо:** ♡ для Wishlist, кнопку «Додати в колекцію» на плитці темплейту, приватні темплейти.
7. **Картка в темплейті лише один раз** (не може стояти в кількох розділах одного темплейту).
8. За рекомендаціями планувальника: сітки сортуються за «найновіше першим» (деталі нижче); видалення картки з каталогу дозволене, і вона просто зникає з темплейтів; копіювання чужого темплейту — пізніше, не в F.
9. **Каталог має два таби:** «Картки» (те, що зараз) і «Темплейти» (усі темплейти всіх користувачів, з автором, кількістю карток, моїм прогресом і кнопкою «Додати до моїх» / «У моїх ✓»).
10. **«Мої темплейти»** (`/templates`) = створені мною + додані мною. Додані можна «Прибрати з моїх»; власні так не прибираються, лише видаляються. `/u/<username>/templates` = створені й додані другом, з прогресом друга.
11. **Пункт меню «Темплейти» лишається** (мої темплейти) + таб «Темплейти» в каталозі (усі).

## Огляд рішень

### Під-етапи
| Під-етап | Що входить | Міграція |
|---|---|---|
| **F1** — модель, перегляд, списки, «мої» | таблиці (разом із `template_saves`), RLS, RPC; `/templates` (мої: створені + додані), `/templates/[id]` (перегляд як на референсі + «Додати до моїх» / «Прибрати з моїх»), `/u/<username>/templates…`, **таб каталогу `/catalog/templates`**, server actions додавання/прибирання, пункт меню, dev-seed | `20261213000000_templates.sql` |
| **F2** — редактор | `/templates/new`, `/templates/[id]/edit`: розділи, «Заповнити з альбому», «Розділ на кожен альбом гурту», ручний пошук карток каталогу, порядок кнопками ↑/↓ (←/→ для карток), видалення темплейту | немає (усе створює F1) |

F1 і F2 розробляються й рев'юються окремо, а деплоїти краще разом, бо без редактора темплейтів немає. Якщо F1 треба випустити раніше, кнопки «Новий темплейт» приховані, а дані дає `supabase/dev/seed_templates.sql`.

### Модель даних і права
- **Таблиці:**
  - `templates(id, title 1..100, description null|1..500, created_by → profiles on delete cascade, created_at, updated_at)`.
  - `template_sections(id, template_id → templates on delete cascade, title 1..100, position 1..50, album_id null → albums on delete set null, created_at)`, `unique (template_id, position)`, `unique (id, template_id)` для складеного FK. `album_id` — необов'язкова підказка: розділ «заповнено з альбому», у заголовку показуємо обкладинку й рік. Назву розділу користувач задає сам, і від альбому вона не залежить.
  - `template_cards(template_id, section_id, card_id → cards on delete cascade, position 1..100)`, PK `(section_id, card_id)`. FK `(section_id, template_id) → template_sections(id, template_id) on delete cascade`, `unique (section_id, position)`, **`unique (template_id, card_id)`** (рішення 7). Загальний прогрес = сума прогресів розділів без подвійного рахунку.
  - **`template_saves(user_id default auth.uid() → profiles on delete cascade, template_id → templates on delete cascade, added_at)`**, PK `(user_id, template_id)`. Це «додані до моїх» чужі темплейти.
- **Чому автор без рядка в `template_saves`.** «Мої темплейти» = `created_by = X` **або** є рядок `template_saves(X, …)`. Автоматичний рядок для автора (тригер при створенні) зробив би запит на одну умову коротшим, але дав би стан, який треба підтримувати: тригер, заборона автору видаляти «свій» рядок, перенесення при зміні автора. Умова `or exists` в одному SQL-запиті простіша й не може розсинхронізуватись. Додатково RLS **забороняє автору** вставити рядок для власного темплейту, тож власний темплейт неможливо «прибрати з моїх», лише видалити.
- **Ліміти** тримають constraints: до 50 розділів (`position 1..50` + unique), до 100 карток у розділі (`position 1..100` + unique). Загальний ліміт 1000 карток на темплейт перевіряє RPC (`kyo:template_too_big`). Він м'який: прямий insert у таблицю його обходить, але ліміти розділів однаково обмежують розмір. Число 1000 вибране, бо це стандартний `max-rows` Supabase. `template_saves` обмежень не має (рядків не більше, ніж темплейтів).
- **Збереження — одним RPC `save_template`** (security invoker, одна транзакція). Редактор тримає весь темплейт у клієнтському стані й зберігає кнопкою «Зберегти». RPC оновлює `templates`, видаляє всі розділи (картки йдуть каскадом) і вставляє їх знову з `position` = порядок у масиві. Переваги: перестановка ↑/↓ — це просто зміна масиву на клієнті, усе атомарно, один `revalidatePath`. Ціна: `id` розділів змінюються при кожному збереженні, але на них ніхто не посилається. `template_saves` посилається на `templates.id`, який не змінюється, тож додавання друзів переживають редагування.
- **Видалення картки з каталогу** (рішення 8): `template_cards.card_id … on delete cascade`, картка тихо зникає з темплейтів. `cards_delete_guard` (картка є в чужих колекціях) і далі працює. Розділ може стати порожнім: він показується з написом «У розділі немає карток».
- **Видалення альбому:** `albums` має `on delete restrict` від `cards`, тож альбом із картками видалити й так не можна. Порожній альбом видаляється, а `template_sections.album_id` стає `null`: розділ лишається з тією самою назвою, лише без обкладинки.
- **Видалення темплейту автором** каскадно прибирає його з «моїх» у всіх, хто його додав. `confirm` у редакторі про це попереджає: «Темплейт додали собі N людей — у них він теж зникне». N береться з `template_list`.
- **Видалення профілю** каскадно прибирає його темплейти й додавання. Профілі зараз не видаляються, це той самий компроміс, що з картками.

### Звірка з колекцією і прогрес
| Статус у колекції того, кого дивимось | Вигляд плитки | У прогрес |
|---|---|---|
| `have` | фото + напівпрозорий **зелений** шар (`bg-green-600/45`, `mix-blend-multiply` — developer підбирає так, щоб обличчя лишалось видно) + ✓ у куті для доступності | **так** |
| `shipping` | фото + напівпрозорий **жовтий** шар (`bg-yellow-300/55`) + значок «В дорозі» | ні |
| `wishlist` | без накладки, без значка (рішення 1, 6) | ні |
| немає запису | без накладки | ні |

- **Прогрес** (рішення 3) показуємо як «**7 / 10** · 70 %». Бар **одношаровий**, зелений, рахує лише `have`. Якщо є `shipping`, поруч дрібним сірим «+2 в дорозі». Відсоток — `floor`, щоб 99,6 % не показувались як 100 %. Для `total = 0` замість відсотка «—».
- Колір не має бути єдиним носієм інформації: на `have` є ✓, на `shipping` — значок, а `aria-label` плитки містить статус («Ver. 1 — є», «Ver. 2 — в дорозі», «Ver. 3 — бракує»). Над розділами показуємо легенду «Зелений — є · Жовтий — в дорозі».
- **Фільтр перегляду** `?show=missing`: лише картки без `have` і без `shipping`. Розділ, у якому нічого не бракує, згортається в рядок «Eleven — усе зібрано ✓». Реалізація — звичайні посилання-таби «Усі · Бракує», без JS.
- **Чия колекція:** `/templates/[id]` завжди звіряє з колекцією **того, хто дивиться**, незалежно від того, мій це темплейт, доданий чи чужий. `/u/<username>/templates/[id]` звіряє з колекцією друга. Зверху перемикач людей (наявний `PeopleSwitcher` з «7/10» для кожного). `/u/<я>/templates…` дає мій вигляд без редиректу, як у гуртах.

### «Мої», «друга», «усі» — один RPC з режимом
`template_list(p_owner uuid, p_scope text)`:
- `p_scope = 'mine'`: темплейти, де `created_by = p_owner` або є `template_saves(p_owner, id)`. Використовують `/templates` (`p_owner` = я) і `/u/<x>/templates` (`p_owner` = друг).
- `p_scope = 'all'`: усі темплейти. Використовує `/catalog/templates` (`p_owner` = я).
- Прогрес у кожному рядку — колекції `p_owner`.
- Окремі колонки для кнопок **того, хто дивиться** (`auth.uid()`, а не `p_owner`): `viewer_is_author boolean`, `viewer_saved boolean`. Завдяки цьому на сторінці друга кнопка «Додати до моїх» стосується мене, а не друга.
- Інші колонки: `owner_saved_at` (момент, коли `p_owner` додав темплейт; `null` для власних), `saves_count` (скільки людей додали; для `confirm` видалення й підпису на плитці «Додали: 2»).
- Сортування (рішення 8): `mine` — `coalesce(owner_saved_at, created_at) desc, id desc` («нове в моєму списку першим»); `all` — `updated_at desc, id desc`.
- Невідомий `p_scope` → виняток `kyo:template_bad_scope` (23514).

### Маршрути й навігація
| URL | Що показує |
|---|---|
| `/templates` | «Мої темплейти»: створені мною + додані мною, з моїм прогресом; кнопка «Новий темплейт» |
| `/templates/[id]` (`?show=missing`) | перегляд будь-якого темплейту зі звіркою з моєю колекцією; кнопка «Додати до моїх» / «Прибрати з моїх» (або «Редагувати» для автора) |
| `/templates/new` | редактор нового (F2) |
| `/templates/[id]/edit` | редактор (F2), лише автор; не автору — `notFound()` |
| `/u/[username]/templates` | «Темплейти <ім'я>»: створені й додані другом, з прогресом друга |
| `/u/[username]/templates/[id]` | перегляд зі звіркою з колекцією друга |
| `/catalog` | таб «Картки» (без змін) |
| **`/catalog/templates`** | таб «Темплейти»: усі темплейти всіх користувачів |

- **Таб каталогу — окремий підмаршрут `/catalog/templates`, а не `?tab=`.** Сторінка `/catalog` уже читає багато `searchParams` фільтрів карток (`group`, `member`, `album`, `tag`, `q`, `sort`, `page`), і параметр табу змішувався б із ними (скидання фільтрів, пагінація). Підмаршрут повторює наявний шаблон `/add` + `/add/catalog` з `add/layout.tsx` + `AddTabs`. Новий `catalog/layout.tsx` малює `h1` «Каталог» і таби «Картки · Темплейти» (`CatalogTabs`, `aria-current`). Кнопка «Додати картку» лишається на сторінці табу «Картки», а на табі «Темплейти» — «Новий темплейт». `navSection` уже підсвічує «Каталог» для `/catalog/templates` (регекс `^/catalog(?:/|$)`).
- Меню (рішення 11): «Колекція · Мої гурти · **Темплейти** · Каталог · Додати». `navSection` отримує `'templates'` з регексом `^/(?:templates|u/[^/]+/templates)(?:/|$)`. Перевірити перенос меню з 5 пунктами на 375px (у `MainNav` уже є `flex-wrap`).
- Власника визначаємо так само, як у гуртах. Пропозиція — узагальнити `resolveGroupsOwner` до `resolveViewOwner(target, baseHref)` у `src/lib/auth/view-owner.ts`, а `resolveGroupsOwner` лишити тонкою обгорткою (її тести не змінюються).
- Посилання з плиток картки в перегляді ведуть на `/cards/<id>`, а для друга на `/cards/<id>?from=<username>`. Інлайн-дій на плитці картки немає (рішення 6).
- Плитки сіток ведуть на перегляд: з `/templates` і `/catalog/templates` — на `/templates/<id>`, з `/u/<x>/templates` — на `/u/<x>/templates/<id>`.

### Кнопка «Додати до моїх» / «Прибрати з моїх»
- `TemplateSaveButton` (`'use client'`, `useOptimistic` + `useTransition`, як `FeatureToggle`) викликає server actions `addTemplateToMine(id)` / `removeTemplateFromMine(id)`.
- Стани за колонками `viewer_*`:
  - автор — кнопки немає, на плитці мітка «Ваш», на сторінці перегляду «Редагувати»;
  - `viewer_saved` — «У моїх ✓». На плитці каталогу це неактивна мітка з кнопкою «Прибрати» поруч; на сторінці перегляду — «Прибрати з моїх»;
  - інакше — «Додати до моїх».
- На `/templates` у доданих темплейтів є «Прибрати з моїх» (без `confirm`: дія оборотна), а у власних — мітка «Ваш». Після прибирання плитка зникає зі списку (`revalidatePath`).
- Помилки: 23505 → «Темплейт уже у ваших» (вважаємо успіхом і показуємо «У моїх ✓»); 23503 `template_saves_template_fkey` → «Темплейт видалено»; 42501 (RLS: автор додає свій) → «Це ваш темплейт»; помилка → `role="alert"` під кнопкою, оптимістичне значення відкочується.
- Кнопка розміщена **поза** `<Link>` плитки (обгортка `relative`, як зірочка в `CardTile`), без вкладеної інтерактивності.

### Сітки темплейтів (`/templates`, `/u/<x>/templates`, `/catalog/templates`)
- Плитка `TemplateTile`: мозаїка з перших 4 фото (за порядком розділів і карток; `CardImage`, `sizes="120px"`) або плейсхолдер, назва, «N розділів · M карток», автор (аватар + ім'я; для себе «Ви»), прогрес-бар «7 / 10 · 70 %» (+ «+2 в дорозі»), слот дії (`TemplateSaveButton` або мітка «Ваш»).
- `grid-cols-1 sm:grid-cols-2 lg:grid-cols-3`.
- `/templates`: заголовок «Мої темплейти», кнопка «Новий темплейт», перемикач людей. Порожньо: «У вас ще немає темплейтів» + «Створити» (`/templates/new`) + «Переглянути темплейти друзів» (`/catalog/templates`).
- `/u/<x>/templates`: «Темплейти <ім'я>», прогрес друга, на плитках мої кнопки (`viewer_*`). Порожньо: «У <ім'я> ще немає темплейтів».
- `/catalog/templates`: усі, мій прогрес, «Новий темплейт». Порожньо: «Темплейтів ще немає» + «Створити перший».

### Сторінка темплейту (як на референсі)
- Шапка: назва (`h1`), опис, автор, «Додали: N» (якщо > 0), дія (автору на моєму вигляді — «Редагувати»; іншим — `TemplateSaveButton`), загальний прогрес-бар, перемикач людей, таби «Усі · Бракує», легенда.
- Розділи — `section` з білим тлом, рамкою й заокругленням (`rounded-lg border bg-white p-4`). Заголовок `h2` = назва розділу; якщо є `album_id`, ліворуч маленька обкладинка (`CatalogImage`, size-8) і рік. Праворуч прогрес розділу «3 / 4» (+ «+1 в дорозі»).
- Картки: `grid grid-cols-[repeat(auto-fill,minmax(5.5rem,1fr))] gap-3`, `CardImage` (`unoptimized` уже всередині, `sizes="96px"`, lazy) з накладкою статусу. Під фото підпис версії (`caption`, `text-[11px]`, до 2 рядків). Якщо в розділі картки кількох учасниць, другим рядком сірим іде ім'я учасниці. Для соло і «Уся група» другого рядка немає.
- 404: невідомий `id`, не-uuid, невідомий username.

### Редактор (F2)
Клієнтський компонент `TemplateEditor`. Стан — чистий reducer (`src/lib/templates/editor-state.ts`), тестується без React.
- Поля: назва (обов'язкова), опис (необов'язковий, до 500).
- **Розділ:** назва (інлайн-поле), ↑/↓, «Видалити розділ» (з `confirm`, якщо в ньому є картки), лічильник карток.
- **«+ Новий розділ»** — порожній розділ у кінці з фокусом на назві.
- **«Заповнити з альбому»** у розділі: вибір гурт → альбом (списки з сервера: `listGroups`, `listAllAlbums`). Браузерний клієнт робить запит до `catalog_cards` `.eq('album_id')`, сортує за учасницею, потім за назвою версії (uk; «Уся група» в кінці). У розділ додаються картки, яких ще **немає в темплейті**: дублікати пропускаються з повідомленням «3 картки вже є в інших розділах». Якщо назва розділу порожня, вона стає назвою альбому, а `album_id` записується.
- **«Розділ на кожен альбом гурту»** (верх редактора): вибір гурту створює розділи для всіх його альбомів **від старіших до новіших** (рішення 4: рік asc → `release_date` asc, без дати — після датованих того ж року → назва → id; альбоми без року — у кінці) і заповнює їх. Альбоми без карток каталогу пропускаються.
- **Ручне додавання карток:** у розділі кнопка «+ Картки» відкриває панель пошуку з фільтрами гурт/учасниця/альбом і текстом за назвою версії (debounce 400 мс, як у `SimilarCards`). Запит до `catalog_cards`, `.limit(60)`, мініатюри. Клік додає картку в кінець розділу або прибирає її. Картки, вже наявні в **іншому** розділі, неактивні з підписом «вже в розділі „…“».
- **Картки в розділі:** мініатюри з кнопками ← / → (порядок) і × (прибрати). Drag-and-drop не робимо.
- **Зберегти** викликає server action `saveTemplate(id, payload)` через `useTransition`. Після успіху `router.push('/templates/<id>')`. Поки є незбережені зміни, працює `beforeunload`-попередження і напис «Є незбережені зміни». Помилки показуються в `role="alert"` над кнопкою.
- **Видалити темплейт** (лише в режимі edit): `confirm` (з попередженням про N тих, хто додав) → `deleteTemplate(id)` → redirect `/templates`.
- Ліміти в UI: до 50 розділів, до 100 карток у розділі, до 1000 загалом. Кнопки додавання вимикаються з поясненням. Ті самі числа перевіряє сервер.

## Зміни в базі

### `supabase/migrations/20261213000000_templates.sql` (ескіз; фінальний SQL пише developer)
```sql
-- Етап F (фідбек №1, п. 10): темплейти — набори розділів із картками каталогу; «додати до моїх».
-- Вручну в SQL Editor одним запуском. Ідемпотентна. Лише нові об'єкти, тож сумісна зі старим кодом:
-- спершу міграція, потім деплой.

-- ===== 1. Таблиці =====
create table if not exists public.templates (
  id          uuid primary key default gen_random_uuid(),
  title       text not null,
  description text,
  created_by  uuid not null default auth.uid(),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint templates_created_by_fkey foreign key (created_by) references public.profiles(id) on delete cascade,
  constraint templates_title_check check (title = btrim(title) and char_length(title) between 1 and 100),
  constraint templates_description_check check (description is null or char_length(description) between 1 and 500)
);
create index if not exists templates_created_by_idx on public.templates (created_by);
create index if not exists templates_updated_idx    on public.templates (updated_at desc, id desc);

create table if not exists public.template_sections (
  id          uuid primary key default gen_random_uuid(),
  template_id uuid not null,
  title       text not null,
  position    smallint not null,
  album_id    uuid,
  created_at  timestamptz not null default now(),
  constraint template_sections_template_fkey foreign key (template_id) references public.templates(id) on delete cascade,
  constraint template_sections_album_fkey    foreign key (album_id)    references public.albums(id)    on delete set null,
  constraint template_sections_title_check    check (title = btrim(title) and char_length(title) between 1 and 100),
  constraint template_sections_position_check check (position between 1 and 50),   -- ліміт розділів
  constraint template_sections_position_key   unique (template_id, position),
  constraint template_sections_id_template_key unique (id, template_id)              -- для складеного FK
);
create index if not exists template_sections_album_id_idx on public.template_sections (album_id);

create table if not exists public.template_cards (
  template_id uuid not null,
  section_id  uuid not null,
  card_id     uuid not null,
  position    smallint not null,
  constraint template_cards_pkey primary key (section_id, card_id),
  constraint template_cards_section_fkey foreign key (section_id, template_id)
    references public.template_sections(id, template_id) on delete cascade,
  constraint template_cards_card_fkey foreign key (card_id) references public.cards(id) on delete cascade,
  constraint template_cards_position_check check (position between 1 and 100),       -- ліміт карток у розділі
  constraint template_cards_position_key unique (section_id, position),
  constraint template_cards_template_card_key unique (template_id, card_id)          -- картка в темплейті один раз
);
create index if not exists template_cards_card_id_idx on public.template_cards (card_id); -- каскад з cards

-- «Додати до моїх»: чужі темплейти в моєму списку. Автор свого рядка не має (див. RLS insert).
create table if not exists public.template_saves (
  user_id     uuid not null default auth.uid(),
  template_id uuid not null,
  added_at    timestamptz not null default now(),
  constraint template_saves_pkey primary key (user_id, template_id),
  constraint template_saves_user_fkey     foreign key (user_id)     references public.profiles(id)  on delete cascade,
  constraint template_saves_template_fkey foreign key (template_id) references public.templates(id) on delete cascade
);
create index if not exists template_saves_template_id_idx on public.template_saves (template_id); -- каскад, saves_count

drop trigger if exists templates_set_updated_at on public.templates;
create trigger templates_set_updated_at before update on public.templates
  for each row execute function public.set_updated_at();

-- ===== 2. RLS: читають усі з білого списку =====
alter table public.templates         enable row level security;
alter table public.template_sections enable row level security;
alter table public.template_cards    enable row level security;
alter table public.template_saves    enable row level security;

-- templates: select is_allowed(); insert with check created_by = auth.uid() and is_allowed();
--            update using/with check created_by = auth.uid() and is_allowed(); delete using те саме.
-- template_sections / template_cards: select is_allowed();
--   insert with check / delete using:
--     (select public.is_allowed()) and exists (select 1 from public.templates t
--        where t.id = template_id and t.created_by = (select auth.uid()))
-- template_saves:
--   select is_allowed();
--   insert with check: user_id = (select auth.uid()) and (select public.is_allowed())
--     and exists (select 1 from public.templates t
--                  where t.id = template_id and t.created_by <> (select auth.uid()))   -- свій додати не можна
--   delete using: user_id = (select auth.uid()) and (select public.is_allowed())
-- (drop policy if exists … перед кожним create policy, як у 20261203000000_catalog.sql)

-- ===== 3. Права (нічого автоматично; revoke all прибирає TRUNCATE/REFERENCES/TRIGGER) =====
revoke all on public.templates, public.template_sections, public.template_cards, public.template_saves
  from anon, authenticated;
grant select, delete on public.templates to authenticated;
grant insert (title, description) on public.templates to authenticated;   -- created_by = default auth.uid()
grant update (title, description) on public.templates to authenticated;
grant select, delete on public.template_sections to authenticated;
grant insert (template_id, title, position, album_id) on public.template_sections to authenticated;
grant select, delete on public.template_cards to authenticated;
grant insert (template_id, section_id, card_id, position) on public.template_cards to authenticated;
grant select, delete on public.template_saves to authenticated;
grant insert (template_id) on public.template_saves to authenticated;     -- user_id = default auth.uid()
-- update на розділи/картки/saves не видаємо: save_template замінює розділи повністю, saves лише insert/delete.

-- ===== 4. RPC: збереження (security invoker: RLS і column grants викликача діють усередині) =====
-- p_sections: jsonb-масив [{ "title": text, "album_id": uuid|null, "card_ids": [uuid, …] }, …]
-- p_id = null -> новий темплейт. Повертає id.
create or replace function public.save_template(
  p_id uuid, p_title text, p_description text, p_sections jsonb
) returns uuid language plpgsql security invoker set search_path = '' as $$
declare v_id uuid; v_sec jsonb; v_pos bigint; v_sec_id uuid; v_total int;
begin
  if jsonb_typeof(p_sections) is distinct from 'array' then
    raise exception 'kyo:template_bad_payload' using errcode = '23514';
  end if;
  if p_id is null then
    insert into public.templates (title, description) values (p_title, p_description) returning id into v_id;
  else
    update public.templates set title = p_title, description = p_description
     where id = p_id returning id into v_id;              -- не автор: RLS дає 0 рядків
    if v_id is null then raise exception 'kyo:template_not_found' using errcode = '42501'; end if;
    delete from public.template_sections where template_id = v_id;   -- картки — каскадом; saves не чіпаються
  end if;
  for v_sec, v_pos in select e.value, e.ordinality from jsonb_array_elements(p_sections) with ordinality e loop
    if jsonb_typeof(v_sec -> 'card_ids') is distinct from 'array' then
      raise exception 'kyo:template_bad_payload' using errcode = '23514';
    end if;
    insert into public.template_sections (template_id, title, position, album_id)
    values (v_id, v_sec ->> 'title', v_pos, nullif(v_sec ->> 'album_id', '')::uuid)
    returning id into v_sec_id;
    insert into public.template_cards (template_id, section_id, card_id, position)
    select v_id, v_sec_id, (c.value #>> '{}')::uuid, c.ordinality
      from jsonb_array_elements(v_sec -> 'card_ids') with ordinality c;
  end loop;
  select count(*) into v_total from public.template_cards where template_id = v_id;
  if v_total > 1000 then raise exception 'kyo:template_too_big' using errcode = '23514'; end if;
  return v_id;
end $$;
revoke execute on function public.save_template(uuid, text, text, jsonb) from public, anon;
grant execute on function public.save_template(uuid, text, text, jsonb) to authenticated;

-- ===== 5. RPC читання (POST: без проблем із довгим .in() у URL) =====
-- Список темплейтів. p_scope: 'mine' — створені p_owner або додані ним; 'all' — усі.
-- Прогрес — колекції p_owner. viewer_* — для кнопок того, хто дивиться (auth.uid()).
create or replace function public.template_list(p_owner uuid, p_scope text)
returns table (
  id uuid, title text, description text, created_by uuid, created_at timestamptz, updated_at timestamptz,
  author_username text, author_display_name text, author_avatar_url text,
  sections int, total int, have int, shipping int,
  cover_paths text[],
  owner_saved_at timestamptz,     -- коли p_owner додав (null для його власних і для чужих недоданих)
  saves_count int,                -- скільки людей додали собі
  viewer_is_author boolean,       -- created_by = auth.uid()
  viewer_saved boolean            -- є template_saves(auth.uid(), id)
) language plpgsql stable security invoker set search_path = '' as $$
begin
  if p_scope not in ('mine', 'all') then
    raise exception 'kyo:template_bad_scope' using errcode = '23514';
  end if;
  return query
  -- templates t join profiles p on p.id = t.created_by
  -- left join template_saves os on os.template_id = t.id and os.user_id = p_owner
  -- where p_scope = 'all' or t.created_by = p_owner or os.user_id is not null
  -- прогрес: агрегат template_cards tc left join collection_items ci on ci.card_id = tc.card_id and ci.user_id = p_owner
  --   (have = count(*) filter (where ci.status = 'have'), shipping — аналогічно; підзапитом/lateral, щоб не множити рядки)
  -- sections = (select count(*) from template_sections s where s.template_id = t.id);
  -- cover_paths = перші 4 cards.image_path за (s.position, tc.position);
  -- saves_count = (select count(*) from template_saves x where x.template_id = t.id);
  -- viewer_saved = exists (select 1 from template_saves v where v.template_id = t.id and v.user_id = (select auth.uid()))
  -- order by: 'mine' -> coalesce(os.added_at, t.created_at) desc, t.id desc; 'all' -> t.updated_at desc, t.id desc
  ;
end $$;

-- Перегляд: картки темплейту зі статусом у колекції p_owner (картки без запису: status = null).
create or replace function public.template_items(p_template_id uuid, p_owner uuid)
returns table (
  section_id uuid, position smallint, card_id uuid, caption text, image_path text,
  group_id uuid, group_name text, group_kind text, member_id uuid, member_name text,
  album_id uuid, album_title text, status text
) language sql stable security invoker set search_path = '' as $$
  -- template_cards tc join cards c join groups g left join members m left join albums a
  -- left join collection_items ci on ci.card_id = tc.card_id and ci.user_id = p_owner
  -- where tc.template_id = p_template_id order by section_id, tc.position
$$;
-- для template_list і template_items: revoke execute … from public, anon; grant execute … to authenticated
-- (повна сигнатура). Типи в returns table мають збігатися з типами колонок (group_kind — тип groups.kind,
-- лічильники — явний ::int; developer звіряє).

notify pgrst, 'reload schema';

-- Відкат (не комітити): drop function public.template_items(uuid, uuid), public.template_list(uuid, text),
--   public.save_template(uuid, text, text, jsonb); drop table public.template_saves, public.template_cards,
--   public.template_sections, public.templates;
```
Примітки:
- Нових view немає, тому `revoke … from public` для view не потрібен. Функції читання — `security invoker`, тож RLS `select` кожної таблиці (`is_allowed()`) діє всередині. Ззовні білого списку функція поверне порожньо.
- `template_list` / `template_items` можна викликати з `p_owner` будь-кого з білого списку. Це відповідає правилу «усі читають усе».
- У RPC нема окремої перевірки «картка існує»: FK дасть 23503 `template_cards_card_fkey` (картку видалили, поки редактор був відкритий). Дубль картки в темплейті дасть 23505 `template_cards_template_card_key`. Обидва випадки мапляться в зрозумілі тексти.
- `p_sections = []` дозволений: темплейт без розділів — чернетка.

## Файли

### F1 — створити
| Файл | Призначення |
|---|---|
| `supabase/migrations/20261213000000_templates.sql` | міграція (вище) |
| `src/lib/types/template.ts` | `TemplateSummary` (рядок `template_list` + `author`), `TemplateScope = 'mine' \| 'all'`, `TemplateSection` (`id, title, position, album: { id, title, year, cover_path } \| null`), `TemplateItem` (рядок `template_items`, `status: CollectionStatus \| null`), `TemplateDetail` (`id, title, description, created_by, author, updated_at, sections`) |
| `src/lib/templates/limits.ts` | `TEMPLATE_LIMITS = { sections: 50, cardsPerSection: 100, cardsTotal: 1000, title: 100, description: 500 }` |
| `src/lib/templates/progress.ts` | **чисте:** `cardState(status) → 'have' \| 'shipping' \| 'wishlist' \| 'missing'`; `progress(statuses[]) → { total, have, shipping, percent }` (`percent` лише з `have`, `floor`, `total = 0` → `percent: null`); `buildTemplateView(sections, items, show)` → розділи в порядку `position` з картками в порядку `position`, прогресом розділу, загальним прогресом (сума), `complete` для згортання в `show=missing`; `showsMemberLine(cards)` (у розділі >1 різних `member_id`); `parseTemplateViewParams(raw) → { show: 'all' \| 'missing' }`; `cardAriaLabel(caption, state)` |
| `src/lib/templates/save-state.ts` | **чисте:** `templateSaveState({ viewer_is_author, viewer_saved }) → 'author' \| 'saved' \| 'not_saved'` і тексти кнопок/aria (`«Додати „X“ до моїх темплейтів»` тощо) |
| `src/lib/templates/links.ts` | `templatesBaseHref(username \| null)`, `templateHref(basePath, id, { show? })`, `templateEditHref(id)`, `NEW_TEMPLATE_HREF`, `CATALOG_TEMPLATES_HREF = '/catalog/templates'` (з `encodeURIComponent`, як `groupsBaseHref`) |
| `src/lib/templates/errors.ts` | `templateErrorMessage(op: 'save' \| 'delete' \| 'add' \| 'remove', err)`. `add`: 23505 → «Темплейт уже у ваших» (action вважає це успіхом), 23503 `template_saves_template_fkey` → «Темплейт видалено», 42501 → «Це ваш темплейт». `save`/`delete` — коди F2 (див. нижче). Невідомий `kyo:` → загальний текст. Створюється в F1, у F2 доповнюється |
| `src/lib/templates/queries.ts` | `server-only`: `listTemplates(ownerId, scope)` → `rpc('template_list', { p_owner, p_scope })` → `{ items, error }`; `getTemplate(id)` → `templates.select('id, title, description, created_by, updated_at, author:profiles!templates_created_by_fkey(id, username, display_name, avatar_url), sections:template_sections(id, title, position, album:albums(id, title, year, cover_path))').eq('id').order('position', { referencedTable: 'template_sections' }).maybeSingle()` (помилка БД кидає, `null` → 404); `listTemplateItems(templateId, ownerId)` → `rpc('template_items', …)` → `{ items, error }`. `getTemplate` і `listTemplates` — у `react.cache` |
| `src/app/(app)/templates/save-actions.ts` | `'use server'`: `addTemplateToMine(templateId) / removeTemplateFromMine(templateId) → { ok: true; saved: boolean } \| { ok: false; message }`. `requireUser` → `isUuid`. Додавання — `insert({ template_id })`, 23505 → `{ ok: true, saved: true }`. Прибирання — `delete().eq('user_id', user.id).eq('template_id').select('template_id')`, 0 рядків → `{ ok: true, saved: false }` (ідемпотентно). Потім `revalidateTemplates()` |
| `src/lib/templates/revalidate.ts` | `server-only`: `revalidateTemplates()` = `revalidatePath('/templates', 'layout')` + `revalidatePath('/u/[username]/templates', 'layout')` + `revalidatePath('/catalog/templates')` |
| `src/lib/auth/view-owner.ts` | `resolveViewOwner(target, baseHref)` — узагальнений `resolveGroupsOwner` (з `requireUser` → `await connection()`) |
| `src/components/templates/progress-bar.tsx` | серверний: одношаровий зелений бар (`have`), `role="progressbar"`, `aria-valuenow={have}`, `aria-valuemax={total}`, `aria-valuetext="7 з 10"`. Підпис «7 / 10 · 70 %» і окремо сірим «+2 в дорозі», якщо `shipping > 0` |
| `src/components/templates/template-save-button.tsx` | `'use client'`: `useOptimistic` + `useTransition` → `add/removeTemplateFromMine`. Варіанти `compact` (плитка) і `full` (сторінка). Помилка — `role="alert"` |
| `src/components/templates/template-tile.tsx` | плитка сітки (мозаїка `CardImage`, назва, автор, лічильники, «Додали: N», `ProgressBar`, слот дії поза `Link`) |
| `src/components/templates/templates-grid-view.tsx` | спільний вміст трьох сіток: пропи `{ owner, isOwner, scope, basePath, title, emptyState, showCreate }`. `Promise.all([listTemplates(owner.id, scope), listFriends()])` → перемикач людей (лише для `mine`), сітка, порожній стан, помилка → `role="alert"` |
| `src/components/templates/template-card-tile.tsx` | плитка картки: `Link` → `/cards/<id>` (`?from=`), `CardImage sizes="96px"`, накладка за `cardState` (зелена / жовта / нічого), ✓ / значок «В дорозі», підпис версії, необов'язковий рядок учасниці, `aria-label` |
| `src/components/templates/template-section.tsx` | `section` з `h2`, обкладинкою альбому (`CatalogImage`), прогресом розділу, сіткою плиток. Згорнутий стан «усе зібрано ✓» для `show=missing`. Порожній розділ — «У розділі немає карток» |
| `src/components/templates/template-view.tsx` | спільний вміст сторінки темплейту: `Promise.all([getTemplate(id), listTemplateItems(id, owner.id), listFriends()])`, потім лічильники перемикача (див. «Кроки», п. 4) і `viewer_*` для кнопки. `notFound()` для `null`, шапка, легенда, таби «Усі · Бракує», секції. Помилка `template_items` → `role="alert"`, розділи без карток не малюються |
| `src/components/templates/templates-skeleton.tsx` | `TemplatesSkeleton`, `TemplateSkeleton` |
| `src/app/(app)/templates/page.tsx` + `templates-content.tsx` | `{ kind: 'me' }` → `TemplatesGridView scope='mine'` у Suspense |
| `src/app/(app)/templates/[id]/page.tsx` + `template-content.tsx` + `not-found.tsx` | `isUuid(id)` інакше `notFound()`; `{ kind: 'me' }` → `TemplateView` |
| `src/app/(app)/u/[username]/templates/page.tsx` + `user-templates-content.tsx` | `{ kind: 'user', segment }` → `TemplatesGridView scope='mine'` (друга) |
| `src/app/(app)/u/[username]/templates/[id]/page.tsx` + `user-template-content.tsx` + `not-found.tsx` | те саме + `isUuid` |
| `src/app/(app)/catalog/layout.tsx` + `catalog-tabs.tsx` | `h1` «Каталог» + таби «Картки» (`/catalog`) · «Темплейти» (`/catalog/templates`), як `add/layout.tsx` + `AddTabs` |
| `src/app/(app)/catalog/templates/page.tsx` + `catalog-templates-content.tsx` | `requireUser` → `TemplatesGridView scope='all'` (власник — я); кнопка «Новий темплейт» |
| `supabase/dev/seed_templates.sql` / `cleanup_templates_seed.sql` | 2–3 темплейти з назвою `[seed] …` з альбомів `seed_collection.sql` (один «дискографія» на 4–6 розділів, один змішаний з кількох гуртів), автори — різні користувачі; один рядок `template_saves` (другий користувач додав темплейт першого). Cleanup видаляє лише `[seed]`-темплейти (saves — каскадом) |
| `src/lib/templates/{progress,save-state,links,limits,errors}.test.ts` | Vitest (див. «Як перевірити») |

### F1 — змінити
| Файл | Зміна |
|---|---|
| `src/app/(app)/catalog/page.tsx` | `h1` переїжджає в `catalog/layout.tsx`; на сторінці лишаються кнопка «Додати картку» і `CatalogBrowse` (поведінка й фільтри без змін) |
| `src/lib/nav.ts` (+ `nav.test.ts`) | `NavSection` += `'templates'`, `TEMPLATES_RE`; `/catalog/templates` лишається `catalog` |
| `src/app/(app)/main-nav.tsx` | пункт «Темплейти» (`/templates`) після «Мої гурти» |
| `src/lib/groups/owner.ts` | тонка обгортка над `resolveViewOwner` (поведінка й тести без змін) |
| `src/components/groups/people-switcher.tsx` | необов'язковий `countLabel?: string` у `PersonOption` (для «7/10»); без нього як зараз |
| `src/components/stats/profile-view.tsx` | (необов'язково) посилання «Темплейти →» біля «Усі гурти →» на `templatesBaseHref(isOwner ? null : username)` |
| `docs/plan.md` | модель (`templates`, `template_sections`, `template_cards`, `template_saves`), маршрути, таб каталогу, обмеження (м'який ліміт 1000, каскад при видаленні картки й темплейту) |
| `HANDOFF.md` | після завершення: F готово, міграція `…13_templates.sql`, маршрути |

### F2 — створити
| Файл | Призначення |
|---|---|
| `src/lib/templates/editor-state.ts` | **чисте:** `EditorState = { title, description, sections: { key, title, albumId, cards: PickedCard[] }[] }`; reducer: `addSection`, `renameSection`, `moveSection(key, -1 \| 1)`, `removeSection`, `addCards(key, cards) → { state, skipped }` (дублікати в усьому темплейті пропускаються, ліміт 100/1000), `removeCard`, `moveCard`, `fillFromAlbum(key, album, cards)` (назва = назва альбому, якщо порожня; `albumId`), `sectionsFromGroupAlbums(albums, cardsByAlbum)` (**від старіших до новіших**, рішення 4); `compareAlbumsOldestFirst` (дзеркало `compareAlbumsByRelease` з `catalog/album-date.ts`, але asc; альбоми без року — у кінці); `sortAlbumCards(cards)` (учасниця uk, «Уся група» в кінці → caption uk → id; можна перевикористати `compareCardsInAlbum` з `groups/binder.ts`, якщо типи збігаються); `toPayload(state)`; `isDirty(initial, current)`; `initialFromDetail(detail, items)` |
| `src/lib/templates/validation.ts` | `validateTemplatePayload(raw: unknown)` (сервер не довіряє клієнту): назва й опис (`normalizeName` з `catalog/validation.ts`; опис `' '` → null; CRLF → LF), масив розділів ≤ 50, назва розділу 1..100, `album_id` — uuid або null, `card_ids` — uuid (lowercase), ≤ 100 у розділі, ≤ 1000 загалом, без дублікатів у межах темплейту → `{ ok, data } \| { ok: false, errors }` (помилки з індексом розділу) |
| `src/lib/templates/errors.ts` (доповнити) | `save`/`delete`: `kyo:template_too_big` → «Забагато карток: максимум 1000»; `kyo:template_not_found` / 42501 / 0 рядків → `NOT_FOUND_OR_FORBIDDEN`; 23505 `template_cards_template_card_key` → «Картка вже є в іншому розділі»; 23503 `template_cards_card_fkey` → «Деякі картки видалено з каталогу — оновіть сторінку редактора»; 23503 `template_sections_album_fkey` → «Альбом видалено з каталогу»; 23514 → «Некоректні дані» |
| `src/app/(app)/templates/actions.ts` | `'use server'`: `saveTemplate(id: string \| null, payload: unknown) → { ok: true; id } \| { ok: false; message; errors? }` (`requireUser` → `id` null чи `isUuid` → `validateTemplatePayload` → `rpc('save_template', { p_id, p_title, p_description, p_sections })` → `revalidateTemplates()`); `deleteTemplate(id)` (`delete().eq('id').eq('created_by', user.id).select('id')`, 0 рядків → `NOT_FOUND_OR_FORBIDDEN`, потім `revalidateTemplates()` і `redirect('/templates')`) |
| `src/components/templates/editor/template-editor.tsx` | `'use client'`: `useReducer(editorReducer)`, поля, список розділів, «+ Новий розділ», «Розділ на кожен альбом гурту», Зберегти / Скасувати / Видалити (з `saves_count` у `confirm`), `beforeunload` при `isDirty`, `useTransition` |
| `src/components/templates/editor/section-editor.tsx` | назва, ↑/↓, видалити, «Заповнити з альбому», «+ Картки», мініатюри з ← / → / × |
| `src/components/templates/editor/album-picker.tsx` | гурт → альбом (`select`-и), завантаження карток альбому браузерним клієнтом з `catalog_cards` |
| `src/components/templates/editor/card-picker.tsx` | пошук по каталогу (фільтри + текст через `captionPattern` з `collection/query-helpers.ts`, debounce 400 мс, `.limit(60)`), тихі помилки → «Не вдалося завантажити картки» |
| `src/app/(app)/templates/new/page.tsx` + `new-template-content.tsx` | `requireUser`, каталожні списки (`listGroups`, `listAllAlbums`, `listAllMembers`) → `TemplateEditor mode="create"` |
| `src/app/(app)/templates/[id]/edit/page.tsx` + `edit-template-content.tsx` | `getTemplate` + `listTemplateItems(id, user.id)` + каталожні списки + `saves_count`; `created_by !== user.id` → `notFound()` |
| `src/lib/templates/{editor-state,validation}.test.ts` + доповнити `errors.test.ts` | Vitest |

## Next.js 16 / серверний код (HANDOFF §5)
- Кожна сторінка — тонкий `page.tsx`: `params`/`searchParams` як Promise без `await` передаються в `*-content.tsx` у `<Suspense>`. Там спершу `resolveViewOwner` / `requireUser` (робить `await connection()`), лише потім `Promise.all` із Supabase-запитами (§5.2). Нові хелпери в `queries.ts` самі `connection()` не викликають. Якщо колись їх викличуть без `requireUser`, треба додати `await connection()`.
- **`catalog/layout.tsx` без запитів** (лише `h1` і клієнтські таби з `usePathname`), тож §5.3 (layout не можна ламати) не порушується. Головний `(app)/layout.tsx` не змінюється, `MainNav` — клієнтський без запитів.
- Фото — лише через `CardImage` / `CatalogImage` (`next/image` `unoptimized`, §5.5). Явні `sizes` (`96px` у перегляді, `120px` у мозаїці), lazy за замовчуванням.
- Мутації: Server Actions + `revalidatePath` (перевірено в `node_modules/next/dist/docs/01-app/03-api-reference/04-functions/revalidatePath.md`: для шаблону з динамічним сегментом `type` обов'язковий; `'layout'` інвалідовує все під ним). Зміни колекції вже роблять `revalidatePath('/', 'layout')`, тож прогрес оновлюється сам. `redirect` після `deleteTemplate` — поза `try/catch`. Оптимістична кнопка — `useOptimistic` + `useTransition` (`02-guides/forms.md`), як `FeatureToggle`.
- supabase-js (Context7 `/supabase/supabase-js`): `rpc(fn, args)` за замовчуванням іде **POST**-ом (аргументи в тілі, тож 1000 uuid у `jsonb` не впираються в довжину URL); `order(col, { referencedTable: 'template_sections' })` впорядковує вкладені розділи. `upsert` не використовуємо (етап C). Браузерні запити в редакторі — `catalog_cards` з `.eq / .is / .ilike / .limit`, як у `SimilarCards`.
- Розмір: перегляд — до 1000 карток одним RPC. Server action отримує payload до ~50 КБ, що набагато менше за ліміт тіла Server Actions (1 МБ за замовчуванням).
- Тексти інтерфейсу українською; кнопки ↑/↓/←/→/× і «Додати до моїх» мають `aria-label` з назвою, видимий `focus-visible`, ціль ≥ 32px.

## Кроки реалізації

### F1
1. [x] Перечитати `node_modules/next/dist/docs/01-app/03-api-reference/04-functions/{connection,revalidatePath,redirect,not-found}.md`, `02-guides/forms.md`, `03-file-conventions/layout.md` (вкладений layout `catalog/`).
2. [~] Міграція (файл створено, не застосовано — застосовує користувач) `20261213000000_templates.sql` + скрипт відкату під рукою. Застосовує Claude у SQL Editor (HANDOFF §3). Перевірки — блоком `do $$ … raise exception 'REPORT…' $$` (§5.9).
3. [x] Чисті модулі з тестами: `limits.ts`, `progress.ts`, `save-state.ts`, `links.ts`, `errors.ts` (add/remove), `nav.ts`. `npm run test`.
4. [x] Типи, `queries.ts`, `revalidate.ts`, `save-actions.ts`; `resolveViewOwner` + обгортка гуртів. Лічильники перемикача людей на сторінці темплейту: `listTemplates(friend.id, 'all')` для кожного з `listFriends()` (≤ 4 RPC, дешево, `cache`), узяти рядок цього темплейту. Якщо людей стане більше — окремий RPC `template_owner_progress(p_template_id)` (не зараз). Звідти ж `viewer_*` для кнопки.
5. [x] UI: `ProgressBar`, `TemplateSaveButton`, `TemplateTile`, `TemplatesGridView`, `TemplateCardTile`, `TemplateSection`, `TemplateView`, скелетони, маршрути `/templates…` і `/u/[username]/templates…`, `not-found`.
6. [x] Каталог: `catalog/layout.tsx` + `CatalogTabs`, перенести `h1` з `catalog/page.tsx`, `/catalog/templates`.
7. [x] Меню, `PeopleSwitcher.countLabel`, посилання в профілі, `seed_templates.sql` / cleanup.
8. [x] `npm run lint`, `npm run test`, `npm run build`. Не має бути `blocking-prerender-*` / «1 issue».

### F2
9. [x] `editor-state.ts`, `validation.ts`, доповнити `errors.ts`, з тестами.
10. [x] `actions.ts` (`saveTemplate`, `deleteTemplate`).
11. [x] Редактор: `TemplateEditor`, `SectionEditor`, `AlbumPicker`, `CardPicker`; сторінки `new` і `[id]/edit`; кнопки «Новий темплейт» / «Редагувати».
12. [~] lint/test/build пройдені; ручна перевірка в браузері й docs/plan.md, HANDOFF.md — не зроблено; ручна перевірка (нижче); `docs/plan.md`, `HANDOFF.md`. Коміт — за командою користувача. Порядок розгортання: міграція → push (вона лише додає об'єкти).

## Як перевірити

### Unit-тести (Vitest)
- `progress.test.ts`: `cardState` для 3 статусів і `null`; `progress`: `[have, have, shipping, wishlist, null]` → `total 5, have 2, shipping 1, percent 40` (shipping **не** впливає на `percent`); `percent` — `floor` (2/3 → 66; 999/1000 → 99, а не 100); `total 0` → `percent null`; `buildTemplateView` — розділи за `position` (вхід у довільному порядку), картки за `position`, порожній розділ лишається; загальний прогрес = сума розділів; `show=missing` прибирає `have` і `shipping`, а повністю зібраний розділ (усі `have`) має `complete: true`; розділ з усіма `shipping` — не `complete`, але в `missing` порожній (перевірити, як показується: «усе є або в дорозі»); елементи з невідомим `section_id` (гонка) ігноруються без падіння. `showsMemberLine`: одна учасниця / соло → false, дві → true. `parseTemplateViewParams`: `show=missing` → missing; `show=MISSING`, `show=foo`, масив → `all` / перше значення. `cardAriaLabel` — три тексти.
- `save-state.test.ts`: автор → `author` (навіть якщо `viewer_saved` раптом true); `viewer_saved` → `saved`; інакше `not_saved`; aria-тексти з назвою.
- `links.test.ts`: `templatesBaseHref(null)` = `/templates`; `templatesBaseHref('ann')` = `/u/ann/templates`; `templateHref('/u/ann/templates', T, { show: 'missing' })` = `/u/ann/templates/T?show=missing`; `show: 'all'` у URL не пишемо; екранування username.
- `nav.test.ts`: `/templates`, `/templates/<id>`, `/templates/<id>/edit`, `/templates/new`, `/u/ann/templates/<id>` → `templates`; `/catalog/templates` → `catalog`; `/templatesx`, `/u/templates` → `null`; старі кейси без змін.
- `limits.test.ts`: числа з `TEMPLATE_LIMITS` збігаються з текстом міграції (`between 1 and 50`, `between 1 and 100`, `> 1000`, `between 1 and 500`). Через `fs.readFileSync`, як у `showcase.test.ts`.
- `errors.test.ts`: `add` — 23505 / 23503 `template_saves_template_fkey` / 42501; F2 — кожен код і `kyo:`-повідомлення з таблиці; невідомий `kyo:` → загальний текст.
- F2 `editor-state.test.ts`: `moveSection` на межах (перший ↑, останній ↓) нічого не змінює; `addCards` пропускає картки з інших розділів і повертає `skipped`; ліміт 100 у розділі й 1000 загалом обрізає й повідомляє; `fillFromAlbum` ставить назву лише для порожньої назви й записує `albumId`; `sortAlbumCards` (учасниці uk, «Уся група» в кінці, «Є» після «Д»); `sectionsFromGroupAlbums`: альбоми `2022-04`, `2022-08`, `2023`, без року → 2022-04 → 2022-08 → 2023 → без року; пропускає альбоми без карток; `toPayload` зберігає порядок; `isDirty` після ↑ і ↓ назад → false; `initialFromDetail` відновлює порядок і відкидає картки, яких уже немає.
- F2 `validation.test.ts`: порожня назва / 101 символ → помилка; опис `'  '` → null, 501 → помилка; не-масив / не-uuid / uuid у верхньому регістрі (нормалізується); 51 розділ, 101 картка, 1001 загалом, дубль у двох розділах → помилки з індексом; порожній масив розділів дозволений; ін'єкційні рядки в `album_id` (`'x) or 1=1'`) → помилка.

### SQL-перевірки (`do $$ … raise exception 'REPORT…' $$` або `begin … rollback`)
```sql
-- Права: лише authenticated; без TRUNCATE/REFERENCES/TRIGGER; update на розділи/картки/saves немає
select table_name, grantee, privilege_type from information_schema.role_table_grants
 where table_name in ('templates','template_sections','template_cards','template_saves')
   and grantee in ('anon','authenticated','public');
select table_name, column_name, privilege_type from information_schema.column_privileges
 where table_name in ('templates','template_sections','template_cards','template_saves') and grantee = 'authenticated'
   and privilege_type in ('INSERT','UPDATE');
select relname, relrowsecurity from pg_class
 where relname in ('templates','template_sections','template_cards','template_saves');              -- усі true
select proname, proacl from pg_proc where proname in ('save_template','template_list','template_items'); -- без anon/public

begin;
set local role authenticated;
set local request.jwt.claims = '{"sub":"<uid_A>","email":"<email_A>","role":"authenticated"}';
select public.save_template(null, '[seed] T', null,
  '[{"title":"Eleven","album_id":"<ALB>","card_ids":["<C1>","<C2>"]},{"title":"Love Dive","album_id":null,"card_ids":["<C3>"]}]'); -- T
select title, position from public.template_sections where template_id = '<T>' order by position;   -- Eleven 1, Love Dive 2
select public.save_template('<T>', '[seed] T', null, '[{"title":"A","album_id":null,"card_ids":["<C1>"]},{"title":"B","album_id":null,"card_ids":["<C1>"]}]'); -- 23505 template_card_key
select public.save_template('<T>', '[seed] T', null, '[{"title":"A","album_id":null,"card_ids":["<NOT_A_CARD>"]}]');   -- 23503 card_fkey
select public.save_template('<T>', ' ', null, '[]');                                                                    -- 23514 title_check
select public.save_template('<T>', '[seed] T', null, '{"x":1}');                                                       -- kyo:template_bad_payload
insert into public.template_saves (template_id) values ('<T>');                       -- 42501: свій темплейт додати не можна
select * from public.template_items('<T>', '<uid_A>');                                -- 3 рядки зі статусами A
select id, viewer_is_author, viewer_saved from public.template_list('<uid_A>', 'mine'); -- T є, author = true
select public.template_list('<uid_A>', 'foo');                                        -- kyo:template_bad_scope
-- інший користувач
set local request.jwt.claims = '{"sub":"<uid_B>","email":"<email_B>","role":"authenticated"}';
select count(*) from public.template_list('<uid_B>', 'mine') where id = '<T>';        -- 0 (ще не додав)
select count(*) from public.template_list('<uid_B>', 'all')  where id = '<T>';        -- 1
insert into public.template_saves (template_id) values ('<T>');                       -- ok
insert into public.template_saves (template_id) values ('<T>');                       -- 23505 pkey
select viewer_saved, have, total from public.template_list('<uid_B>', 'mine') where id = '<T>'; -- true; прогрес колекції B
select viewer_saved from public.template_list('<uid_A>', 'mine') where id = '<T>';   -- true (viewer = B, owner = A)
insert into public.template_saves (user_id, template_id) values ('<uid_A>', '<T>');  -- 42501 (немає column grant user_id)
select public.save_template('<T>', 'hack', null, '[]');                               -- 42501 kyo:template_not_found
update public.templates set title = 'hack' where id = '<T>' returning 1;              -- 0 рядків
delete from public.template_sections where template_id = '<T>' returning 1;           -- 0 рядків
insert into public.template_sections (template_id, title, position) values ('<T>', 'x', 9); -- 42501 (RLS)
insert into public.templates (title, created_by) values ('x', '<uid_A>');            -- 42501 (немає column grant)
-- A не може прибрати запис B
set local request.jwt.claims = '{"sub":"<uid_A>","email":"<email_A>","role":"authenticated"}';
delete from public.template_saves where user_id = '<uid_B>' returning 1;              -- 0 рядків
select saves_count from public.template_list('<uid_A>', 'mine') where id = '<T>';     -- 1
-- каскади
-- (картка C3 автора A без чужих записів) delete from public.cards where id = '<C3>';  -> зникла з template_cards
delete from public.templates where id = '<T>' returning id;                           -- ok; розділи, картки й saves B — каскадом
select count(*) from public.template_saves where template_id = '<T>';                -- 0
rollback;
-- Окремо: 51-й розділ → 23514 position_check; 101 картка в розділі → 23514; 1001 картка → kyo:template_too_big.
-- Альбом без карток, на який посилається розділ: delete → album_id = null, розділ лишився.
-- Повторне збереження T автором не прибирає рядок template_saves B (id темплейту не змінюється).
```

### Браузер (`npm run dev`; тестові дані `seed_collection.sql` + `seed_templates.sql`; справжні картки й записи не змінювати)
**F1**
1. Меню: «Колекція · Мої гурти · Темплейти · Каталог · Додати». «Темплейти» підсвічене на `/templates…` і `/u/<друг>/templates…`; на `/catalog/templates` — «Каталог».
2. `/catalog`: таби «Картки · Темплейти», таб «Картки» працює як раніше (фільтри, пагінація, «Додати картку»). `/catalog/templates`: усі `[seed]`-темплейти обох користувачів, автор, «N розділів · M карток», мій прогрес. На моїх — мітка «Ваш», на чужих — «Додати до моїх».
3. «Додати до моїх» на чужому → миттєво «У моїх ✓»; `/templates` тепер показує його поруч із моїми, з **моїм** прогресом, першим (щойно доданий). «Прибрати з моїх» на `/templates` → плитка зникла; у каталозі знову «Додати до моїх».
4. `/templates/<id>`: розділи по порядку, білі картки-розділи, як на референсі. «В наявності» — зелений шар і ✓, «В дорозі» — жовтий шар і значок, Wishlist і відсутні — без шару. Під фото версія. Прогрес розділів і загальний рахує лише «В наявності», поруч «+N в дорозі». Легенда. Для чужого — кнопка «Додати до моїх» / «Прибрати з моїх», для свого — «Редагувати».
5. Змінити статус картки на її сторінці («В дорозі» → «В наявності», «Прибрати з колекції») → повернутися: колір і прогрес оновились (і в сітках).
6. Таб «Бракує»: лишились лише відсутні й Wishlist; повністю зібраний розділ — рядок «усе зібрано ✓»; «назад» повертає «Усі».
7. Друг: `/u/<друг>/templates` — його створені й додані, прогрес друга; кнопки на плитках стосуються мене. Перемикач «Ви · 7/10 · Друг · 3/10» на сторінці темплейту → `/u/<друг>/templates/<id>`: кольори за колекцією друга; клік по картці → `/cards/<id>?from=<друг>`. `/u/<я>/templates…` — мій вигляд без редиректу.
8. 404: `/templates/abc`, `/templates/<випадковий uuid>`, `/u/<неіснуючий>/templates`.
9. Скрипт cleanup → порожні стани в `/templates` і `/catalog/templates`.
10. Вузький екран (375px через DevTools-емуляцію, §5.11): меню з 5 пунктами переноситься, таби каталогу не ламаються, плитки карток ~3 в ряд, кнопка «Додати до моїх» не перекриває мозаїку.
11. Немає червоного «1 issue»; `npm run build` без `blocking-prerender-*`.

**F2**
12. «Новий темплейт» → назва «IVE» → «Розділ на кожен альбом гурту» → IVE: розділи від найстаршого альбому до найновішого з картками в порядку учасниць. Зберегти → перегляд.
13. «Редагувати»: перейменувати розділ, ↑/↓ розділ, ←/→/× картку, «+ Новий розділ» → «Заповнити з альбому», де частина карток уже є → повідомлення «N карток уже є в інших розділах». «+ Картки»: пошук за назвою версії, фільтри; картка з іншого розділу неактивна.
14. Друг додав темплейт собі → автор редагує й зберігає → у друга темплейт лишився в «моїх» з новим вмістом.
15. Спроба піти зі сторінки з незбереженими змінами → попередження браузера (у Chrome-автоматизації перед цим `window.onbeforeunload = null`, якщо заважає). «Скасувати» без змін — без попередження.
16. Ліміти: 101-ша картка в розділі — кнопка неактивна з поясненням.
17. Видалити картку каталогу (тестову, свою), що стоїть у темплейті → у перегляді її немає; редактор, відкритий раніше, при збереженні показує «Деякі картки видалено з каталогу…».
18. Видалити темплейт, який додав друг (`window.confirm = () => true`, §5.7; у тексті `confirm` — «додали собі 1 людина») → `/templates` без нього; у друга теж зник.
19. Другий акаунт: `/templates/<чужий id>/edit` → 404; кнопки «Редагувати» немає.
20. Прибрати тестові дані скриптами cleanup.

## Ризики
- **Редактор і «Назад».** Незбережені зміни ловляться при закритті вкладки (`beforeunload`) і при кліках по посиланнях (власний діалог); кнопка «Назад» у браузері не перехоплюється (відоме обмеження).
- **Перезапис розділів при збереженні.** Якщо автор відкриє редактор у двох вкладках, виграє останнє збереження. Для одного автора це прийнятно, позначено в `plan.md`.
- **Автор змінює або видаляє темплейт, який додали інші.** Вони побачать зміни або втратять темплейт. Це наслідок рішення 2 (редагує лише автор). Пом'якшують лічильник «Додали: N» і попередження в `confirm`. Копіювання чужого темплейту — окремим етапом пізніше.
- **Ліміт 1000 карток** перевіряє лише RPC. Прямі insert-и в таблиці обмежені 50×100 constraints. Шкоди немає (автор псує лише свій темплейт).
- **Тихе зникнення карток** з темплейтів при видаленні з каталогу. Автор темплейту дізнається з того, що лічильник став менший.
- **Продуктивність `template_list`:** агрегат усіх темплейтів з картками й колекцією одного користувача — сотні-тисячі рядків, для Postgres дрібниця. Перемикач людей викликає його N разів (N ≤ 4).
- **Колір накладок.** Зелений і жовтий шари мають бути видимими й на темних, і на світлих фото. Developer звіряє на seed-фото, а шар доповнюють ✓ і значок (не лише колір). Остаточну палітру уточнить етап 7 (дизайн).
- **Новий `catalog/layout.tsx`** змінює заголовок `/catalog` («Каталог карток» → «Каталог» + таби). Layout без запитів, тож не ламається. Перевірка п. 2 підтверджує, що фільтри карток не змінились.
- **Меню з 5 пунктами** на телефоні — перевірка п. 10. Мобільна версія загалом ще не перевірена (HANDOFF §8).

## Відкриті питання
Важливих немає: усі рішення зафіксовано вище. Дрібниці, які developer може змінити без окремого погодження: тексти порожніх станів і мітки «Додали: N».

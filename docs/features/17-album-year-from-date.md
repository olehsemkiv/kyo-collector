# Етап K — рік альбому з дати релізу (фідбек №2: п. 10)

## Мета
Прибрати окреме поле «Рік» в альбомах. Рік завжди виводиться з `release_date`. Дата необов'язкова: альбом без дати не має року і в усіх списках стоїть у кінці. У старих альбомів, де є рік, але немає дати, рік стираємо; сам альбом і картки лишаються.

План будується **поверх незакомічених змін G–J** у робочій копії. Перед правками `item-row.tsx`, `create-form.tsx` і `catalog-content.tsx` їх треба прочитати в поточному стані: на етапі G там уже «Редагувати» замість «Перейменувати», є тест `item-row.test.ts`.

---

## 1. Що є зараз (усі використання року)

**База** (`supabase/migrations/`):
| Де | Що |
|---|---|
| `…03_catalog.sql:29` | `albums.year smallint check (year between 1990 and 2100)` |
| `…03_catalog.sql:35` | унікальний індекс `albums_group_title_year_key (group_id, lower(title), year) nulls not distinct` |
| `…03_catalog.sql:154,159` | grant insert/update з `year` (пізніше перевизначено в 09) |
| `…09_catalog_extras.sql:130-134` | `release_date date` + `albums_release_date_check`: `release_date is null or (year is not null and extract(year from release_date)::int = year)` |
| `…09_catalog_extras.sql:182-183` | `grant insert (group_id, title, year, release_date)`, `grant update (title, year, release_date, cover_path)` — поточні права |
| `…10_catalog_cards.sql:286,300,378` | `collection_facets.year`, `collection_album_stats.album_year`, `catalog_facets.year` = `a.year` (актуальні версії view) |
| `…11`, `…12_showcase.sql`, `…13_templates.sql` | `albums` тільки join-яться (title, cover), `year` **не** читають |

**Код** (`src/`, без тестів):
| Файл | Використання |
|---|---|
| `lib/catalog/validation.ts` | `validateAlbumInput({title, year, releaseDate})`, помилки `errors.year`, «Рік не збігається з датою» |
| `app/(app)/add/catalog/actions.ts` | `createAlbum` / `updateAlbum` пишуть `year` |
| `app/(app)/add/catalog/create-form.tsx` | поле «Рік», `syncYearFromDate`, підказка «Можна вказати лише рік; дата потрібна для сортування.» |
| `app/(app)/add/catalog/item-row.tsx` | поле «Рік» у режимі редагування, `syncYearFromDate`, `errors.year`; показ року біля назви |
| `app/(app)/add/catalog/catalog-content.tsx:192` | передає `year`, `releaseDate` у `ItemRow` |
| `lib/catalog/queries.ts:51-55, 85-88` | `select … year, release_date …`, `.order("year")` → `.order("release_date")` → `.order("title")` |
| `lib/catalog/album-date.ts` | `albumYearLabel`, `compareAlbumsByRelease` (рік desc, null в кінці) |
| `lib/types/catalog.ts:23` | `Album.year` |
| `lib/cards/queries.ts:37`, `lib/types/card.ts:51`, `cards/[id]/card-detail-content.tsx:96`, `cards/card-form.tsx:285` | «Revive+ (2026)» |
| `lib/stats/queries.ts:14`, `lib/stats/slices.ts:8,29,88,183,188` | `album_year`, «Love Dive · 2022», сортування |
| `lib/collection/queries.ts:216-319`, `lib/collection/filter-options.ts:26,71` | фасети `year` → опис опції фільтра (етап J) |
| `lib/groups/binder.ts`, `components/groups/{album-panel,album-section,group-binder-view}.tsx` | біндер |
| `lib/templates/{queries,editor-state}.ts`, `lib/types/template.ts`, `components/templates/{template-section,editor/album-picker}.tsx` | темплейти: `albums(id, title, year, cover_path)`, сортування розділів рік asc |
| `supabase/dev/seed_stats.sql:53-60` | сідер вставляє альбоми з `year` без дати |

---

## 2. Варіанти схеми

### (а) `year generated always as (extract(year from release_date)) stored`
- У PostgreSQL **не можна** перетворити звичайну колонку на generated: `ALTER COLUMN … SET EXPRESSION` працює лише для колонок, які вже generated. Тому потрібен `drop column year` + `add column … generated`. Через залежності це тягне за собою `drop` трьох view (`collection_album_stats`, `collection_facets`, `catalog_facets`), унікального індексу й check, а потім їх повне перестворення з правами. Ризик розійтися з чинними визначеннями view.
- **Ламає старий код.** У generated-колонку не можна писати навіть `null`, дозволено лише `DEFAULT`. Старий `createAlbum`/`updateAlbum` завжди надсилає `year`, тож на проді створення й редагування альбомів падатимуть, доки не задеплоїться новий код.
- **Новий код на старій схемі теж ламається.** Без `year` старий check (`release_date` не null ⇒ `year` = рік дати) відхиляє вставку альбому з датою.
- Висновок: вікно поломки неминуче за будь-якого порядку. Зробити все одним патчем без простою не вийде.

### (б) Прибрати колонку, рік рахувати у view
- Старий код робить `select year` і `.order("year")` з `albums`, а також `albums(…, year, …)` у темплейтах. Після міграції це помилка 42703: на проді порожній каталог, фільтри, біндер і темплейти.
- Нові view, нові типи, переписування всіх місць читання (≈15 файлів). Потрібен поділ «сумісна → деплой → прибирання», а з дропом колонки ще й перестворення view. Найбільше змін і найбільший ризик.

### (в) Тригер, який підтримує `year` = рік із `release_date` — **рекомендовано**
- Колонка `year` лишається звичайною, але **BEFORE INSERT OR UPDATE OF year, release_date** тригер перезаписує `new.year := extract(year from new.release_date)::smallint` (null, якщо дати немає). Записати в `year` щось інше неможливо, хоч би що надіслав клієнт.
- Check замінюємо на суворіший інваріант `year is not distinct from extract(year from release_date)::smallint`.
- **Сумісно зі старим кодом.** Він надсилає `year` разом із датою, тригер дає те саме значення. Якщо у старій формі ввести лише рік, тригер його зітре. Це очікувана нова поведінка, і вікно до деплою — лічені хвилини.
- **Сумісно з новим кодом.** Новий код `year` не надсилає, тригер його обчислює.
- View, сортування, фільтри, статистика, біндер, темплейти **не змінюються**: вони й далі читають `year`/`album_year`, які тепер гарантовано рівні року дати. Рік «береться з дати» на рівні БД, а одне джерело правди тримає інваріант.
- Унікальний індекс `(group_id, lower(title), year)` лишається, семантика та сама: однакова назва в гурті дозволена лише для різних років.
- Мінус: денормалізація (рік зберігається), але її захищають тригер і check.

**Рекомендація: (в).** Це єдиний варіант, за якого одна міграція сумісна і зі старим кодом на проді, і з новим.

---

## 3. Зміни в базі

### 3.1 Міграція 1 (сумісна): `supabase/migrations/20261214000000_album_year_from_date.sql`
Ідемпотентна, застосовується вручну через SQL Editor **до** пушу. Кроки в такому порядку:

1. **Захист від конфліктів унікальності.** Якщо в одному гурті є два альбоми з однаковою `lower(title)` без дати, то після стирання року вони порушать `albums_group_title_year_key` (nulls not distinct). Перевірка:
   `group by group_id, lower(title), extract(year from release_date) having count(*) > 1`.
   Якщо такі є — `raise exception 'kyo:album_year_conflict: …'` зі списком `group_id / title`, і міграція не застосовується. Що робити (перейменувати чи поставити дату), вирішує користувач. Очікується 0.
2. **Функція тригера** `public.albums_year_from_date()`: `language plpgsql set search_path = ''`, тіло — `new.year := extract(year from new.release_date)::smallint; return new;`. Далі `revoke execute on function public.albums_year_from_date() from public, anon, authenticated;` (так само, як `check_catalog_image_path`).
3. **Тригер:** `drop trigger if exists albums_year_from_date_biu on public.albums;` → `create trigger albums_year_from_date_biu before insert or update of year, release_date on public.albums for each row execute function public.albums_year_from_date();`.
4. **Дані:** `update public.albums set year = extract(year from release_date)::smallint where year is distinct from extract(year from release_date)::smallint;`. На практиці це обнулює `year` у альбомах без дати. Альбомів із датою це не торкається: старий check гарантував збіг. Картки, `template_sections` і обкладинки не змінюються.
5. **Check:** `alter table … drop constraint if exists albums_release_date_check;`, `drop constraint if exists albums_year_from_date_check;`, потім `add constraint albums_year_from_date_check check (year is not distinct from extract(year from release_date)::smallint)`. Старий `check (year between 1990 and 2100)` лишається і тепер фактично обмежує дату 1990–2100.
6. **Права — явно, без TRUNCATE** (правило CLAUDE.md). `revoke all on public.albums from anon, authenticated;` за документацією PostgreSQL також знімає колонкові привілеї. Далі `grant select, delete on public.albums to authenticated;`, `grant insert (group_id, title, year, release_date) …`, `grant update (title, year, release_date, cover_path) …`. **`year` у grant-ах поки лишається**, бо старий код на проді ще надсилає `year`. Без цього права він отримав би `permission denied`.
7. `comment on column public.albums.year is 'Обчислюється тригером з release_date; клієнт не задає'`, `notify pgrst, 'reload schema';`.

View та RLS-політики **не змінюються**: view читають `a.year`, політики не стосуються року.

### 3.2 Міграція 2 (прибирання): `supabase/migrations/20261215000000_album_year_grants_cleanup.sql`
Застосовується **після** деплою, коли прод уже на новому коді. Лише права:
`revoke all on public.albums from anon, authenticated;`, `grant select, delete …;`, `grant insert (group_id, title, release_date) …;`, `grant update (title, release_date, cover_path) …;`, `notify pgrst, 'reload schema';`.
Новий код `year` не надсилає, тож нічого не зламається. Навіть якщо пропустити міграцію 2, тригер усе одно перезапише `year`, тому це лише захист у глибину. Колонку `year` **не дропаємо**.

### 3.3 Порядок застосування (один коміт, один пуш)
1. Перевірка перед застосуванням (§3.4) і знімок агрегатів «до» (§3.5).
2. **Міграція 1 → до пушу.** Прод на старому коді працює. Новий код без неї ламається на check під час вставки альбому з датою, тому порядок «до пушу» обов'язковий.
3. Знімок «після» + REPORT-блок (§3.6) з очікуваннями етапу 1.
4. Коміт (усе: код, обидві міграції, тести) → push → Vercel deploy → перевірка проду.
5. **Міграція 2 → після деплою.** Повторити REPORT-блок з очікуваннями етапу 2 (`year` без insert/update).

### 3.4 Перевірка перед застосуванням (запустити в SQL Editor, нічого не змінює)
```sql
-- Скільки альбомів втратять рік
select
  count(*)                                                    as albums_total,
  count(*) filter (where release_date is not null)            as dated,
  count(*) filter (where year is not null and release_date is null) as year_only,
  count(*) filter (where year is null and release_date is null)     as no_year
from public.albums;

-- Які саме (щоб користувач міг дописати дати до міграції, якщо хоче)
select a.id, g.name as group_name, a.title, a.year,
       (select count(*) from public.cards c where c.album_id = a.id) as cards
from public.albums a join public.groups g on g.id = a.group_id
where a.year is not null and a.release_date is null
order by g.name, a.year, a.title;

-- Конфлікти унікальності після стирання року (має бути 0 рядків)
select group_id, lower(title) as title, count(*)
from public.albums
group by group_id, lower(title), extract(year from release_date)
having count(*) > 1;
```

### 3.5 Знімок агрегатів (до і після, один рядок)
```sql
select
  (select count(*) from public.albums)                                          as albums_total,
  (select count(*) from public.albums where release_date is not null)           as albums_dated,
  (select count(*) from public.albums where year is not null)                   as albums_with_year,
  (select count(*) from public.albums where year is not null and release_date is null) as year_only,
  (select count(*) from public.cards where album_id is not null)                as cards_with_album,
  (select count(*) from public.collection_items)                                as collection_items,
  (select coalesce(sum(cards), 0)  from public.collection_album_stats)          as stats_cards,
  (select coalesce(sum(copies), 0) from public.collection_album_stats)          as stats_copies,
  (select count(*) from public.collection_facets where kind = 'album')          as coll_album_facets,
  (select count(*) from public.catalog_facets where kind = 'album')             as cat_album_facets,
  (select count(*) from public.template_sections where album_id is not null)    as sections_with_album;
```
Після міграції: `albums_with_year = albums_dated`, `year_only = 0`, усе інше без змін (`albums_total`, `cards_with_album`, `stats_*`, `*_facets`, `sections_with_album`). Альбоми й картки не видаляються. Число рядків фасетів не змінюється, бо `year` функціонально залежить від `a.id`.

### 3.6 REPORT-перевірка (один `do $$ … $$`, усе відкочується)
Блок закінчується `raise exception 'REPORT %', <jsonb з результатами>`, тому жодних змін не лишається. Результат читати з DOM (`[role=gridcell]`, HANDOFF 5.10). У SQL Editor `auth.uid()` = null, тож `created_by` = null. Тимчасова група `kind='group'` з назвою `[report] K`.
1. insert альбому `(year 2020, release_date null)` → `year is null`.
2. insert `(year 1999, release_date '2023-05-10')` → `year = 2023`.
3. update `release_date = '2021-01-01'` → `year = 2021`; update `release_date = null` → `year is null`.
4. update лише `year = 2030` → лишається `null`.
5. insert з `release_date '1985-01-01'` → ловимо `check_violation` (23514).
6. Два альбоми з однаковою назвою без дати в одній групі → ловимо `unique_violation` (23505). Однакова назва з датами різних років → ок.
7. Інваріант по всій таблиці: `count(*) where year is distinct from extract(year from release_date)::smallint` = 0.
8. Тригер існує: `pg_trigger` з `tgname = 'albums_year_from_date_biu'`; старого `albums_release_date_check` немає, новий check є (`pg_constraint`).
9. Права: `has_table_privilege('authenticated','public.albums','TRUNCATE')` = false; `has_table_privilege('anon','public.albums','SELECT')` = false; `has_column_privilege('authenticated','public.albums','release_date','INSERT')` = true; `has_column_privilege('authenticated','public.albums','year','INSERT'/'UPDATE')` = **true після міграції 1, false після міграції 2**; `has_function_privilege('authenticated','public.albums_year_from_date()','EXECUTE')` = false.

---

## 4. Зміни в коді

Читання не змінюється: `year` / `album_year` у view і запитах тепер завжди дорівнює року дати. Альбом без дати має `year = null`, і всі наявні сортування вже ставлять його в кінець: `.order("year", { nullsFirst: false })` у `lib/catalog/queries.ts`, `compareAlbumsByRelease`, `compareAlbums` у `editor-state.ts`, `slices.ts`. Відображення «Revive+ (2026)», «Love Dive · 2022», опис опції у фільтрі J, біндер і темплейти теж лишаються як є. Змінюється лише запис і форма.

| Файл | Зміна |
|---|---|
| `src/lib/catalog/validation.ts` | `AlbumInput = { title; releaseDate: string \| null }`, `validateAlbumInput({ title, releaseDate? })`. Прибрати розбір року, `errors.year` і «Рік не збігається з датою». Дата: порожня → null; інакше реальна дата 1990–2100, помилка «Дата: коректна дата між 1990 і 2100». |
| `src/app/(app)/add/catalog/actions.ts` | `createAlbum`: insert `{ group_id, title, release_date }`; `updateAlbum`: update `{ title, release_date }`. Не читати `formData.get("year")`. |
| `src/app/(app)/add/catalog/create-form.tsx` | Прибрати поле «Рік», `syncYearFromDate`, `yearError`/`yearErrId`. Підказка: «Дата релізу необов'язкова: з неї беруться рік і порядок альбомів». sr-only label дати — «Дата релізу (необов'язково)». |
| `src/app/(app)/add/catalog/item-row.tsx` | У режимі редагування прибрати поле «Рік» і `syncYearFromDate`, з `renameError` — `errors.year`. Показ року біля назви (`item.year` → `albumYearLabel`) лишається. Мінімальний варіант: `RowItem.year` теж лишається, бо `year` надходить із БД. |
| `src/app/(app)/add/catalog/catalog-content.tsx` | Без змін (передає `year` і `releaseDate`). Перевірити лише після G. |
| `src/lib/types/catalog.ts` | Коментар до `Album.year`: «обчислюється в БД з `release_date`, лише читання». |
| `src/lib/catalog/album-date.ts` | Без змін логіки. Оновити JSDoc: рік = рік дати, без дати — у кінці. |
| `supabase/dev/seed_stats.sql` | Вставляти `release_date` (наприклад `make_date(year, 6, 1)`) замість `year`, інакше тригер зітре роки й «відомі відсотки» сідера зміняться за ознакою року. Те саме з будь-якими іншими `insert … albums … year` у `supabase/dev/`. |
| `docs/plan.md` (рядок 25) | `albums`: `release_date`, `year` (обчислюється з дати). |
| `HANDOFF.md` | §6: дві нові міграції і порядок; §5: новий нюанс «`albums.year` пише тригер, клієнт його не надсилає». |

**Не чіпаємо:** view (`collection_album_stats`, `collection_facets`, `catalog_facets`), `template_list` / `template_items`, `lib/stats/*`, `lib/collection/*`, `lib/groups/*`, `lib/templates/*`, `card-form.tsx`, `card-detail-content.tsx`, `album-picker.tsx`.

---

## 5. Кроки реалізації
1. Перевірка в SQL Editor (§3.4) і знімок «до» (§3.5). Якщо є конфлікти, зупинитися й спитати користувача.
2. Написати `20261214000000_album_year_from_date.sql` (§3.1) і `20261215000000_album_year_grants_cleanup.sql` (§3.2).
3. `validation.ts` → `actions.ts` → `create-form.tsx` → `item-row.tsx` (§4).
4. `seed_stats.sql`, `docs/plan.md`.
5. Тести (§6): `npm run test`, `npm run lint`, `npm run build`.
6. Застосувати міграцію 1 (у Chrome через SQL Editor) → знімок «після» → REPORT (етап 1).
7. Перевірка в браузері на localhost (§6.2).
8. Коміт за командою користувача → push → перевірка проду.
9. Міграція 2 → REPORT (етап 2) → ще раз створити/відредагувати альбом на проді.
10. Оновити `HANDOFF.md`.

---

## 6. Як перевірити

### 6.1 Тести Vitest
- `src/lib/catalog/validation.test.ts`, `src/lib/catalog/catalog-extras.edge.test.ts`: переписати кейси `validateAlbumInput` без `year`.
  - Порожня або пробільна дата → `{ title, releaseDate: null }`.
  - `"2022-03-12"` → ok.
  - `"1989-12-31"`, `"2101-01-01"`, `"2023-02-30"`, `"2023-2-3"`, `"abc"` → `errors.releaseDate`.
  - Помилка назви й дати разом.
  - У результаті й помилках **немає** ключа `year`.
  - Тести `albumYearLabel`/`compareAlbumsByRelease` лишаються.
- **Новий** `src/app/(app)/add/catalog/create-form.test.ts` (`renderToStaticMarkup`, мок `./actions` і `./use-catalog-action`, як у `item-row.test.ts`). Для `kind="album"`:
  - немає `name="year"` і слова «Рік»;
  - є `name="releaseDate" type="date"` без `required`;
  - нова підказка є, старої «Можна вказати лише рік» немає.
  - Для `kind="member"` поля дати немає.
- `src/app/(app)/add/catalog/item-row.test.ts`: альбом з `year: 2022` показує «2022» біля назви, альбом з `year: null` року не показує. Режим редагування статично не рендериться, тож відсутність поля «Рік» перевіряє source-тест: у `item-row.tsx` немає `name="year"` і `syncYearFromDate`.
- **Новий** `src/lib/catalog/album-year.migration.test.ts` (статичний, за зразком `showcase.migration.test.ts`; коментарі вирізати):
  - Міграція 1 ідемпотентна: `create or replace function public.albums_year_from_date`, `drop trigger if exists albums_year_from_date_biu`, `drop constraint if exists albums_release_date_check` і `…albums_year_from_date_check`.
  - Немає `drop column` / `drop table` / `drop view`.
  - Функція з `set search_path = ''`, execute відкликано в `public, anon, authenticated`.
  - Тригер `before insert or update of year, release_date`.
  - Є перевірка конфлікту з `raise exception 'kyo:album_year_conflict`, і вона **стоїть перед** `update public.albums`.
  - `revoke all on public.albums from anon, authenticated`, немає `truncate` у grant-ах, `year` є в grant insert/update.
  - Міграція 2: `revoke all` + grant insert/update **без** `year`.
- Пошуковий ґард в одному з цих тестів: у `src/**/*.ts(x)` (окрім тестів) немає `year:` у `.insert(`/`.update(` для `albums`. Простіше: в `actions.ts` немає `year`.

### 6.2 У браузері (localhost, потім прод)
- `/add/catalog` → гурт → «Альбоми»:
  - у формі створення лише Назва + Дата, підказка нова;
  - створити альбом з датою → біля назви рік;
  - без дати → без року, у списку в кінці;
  - «Редагувати» → поля «Рік» немає; змінити дату на інший рік → рік оновився, порядок змінився; очистити дату → рік зник, альбом у кінці;
  - однакова назва без дати вдруге → «Такий альбом уже є в цій групі».
- `/add` (нова картка): у списку альбомів «Назва (рік)» або лише назва без дати.
- `/cards` і `/catalog`: мультиселект «Альбом» (J) показує рік справа лише в альбомів із датою, без дати вони в кінці.
- `/groups/<id>`: стрічка альбомів і біндер — рік або нічого, порядок за датою.
- `/groups/<id>/stats` і профіль: «Назва · рік» / «Назва».
- `/templates/<id>` і редактор: заголовки розділів і album-picker.
- Сторінка картки: «Альбом: Revive+ (2026)».
- Обидві теми, вузький екран (форма альбому в один-два рядки не ламається).
- Прод між міграцією 1 і деплоєм (за можливості): старий інтерфейс створює альбом з датою без помилки.

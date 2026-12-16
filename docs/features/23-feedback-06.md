# 23 — Фідбек №6: теги, кольори альбомів, фото гурту, селекти у формі, `/add/catalog`

Джерело: `docs/feedback-06.md`, скріни `docs/references/feedback-06/{1.webp,2.png,3.png}`. Нюанси — `HANDOFF.md` §5, відкриті пункти — §8.

## 1. Мета

Прибрати візуальний шум, що з'явився з ростом каталогу (десятки тегів, громіздка сторінка керування каталогом), зробити однаковими фото гурту й вибір у формах, а діаграму альбомів — «у кольорах обкладинок». Плюс дрібниця з фідбеку №4: «Інше» (картки без альбому) у фільтрі «Альбом» на `/cards`, `/catalog`, `/u/<x>/collection`.

## 2. Підетапи й порядок

| Етап | Пункт фідбеку | Міграція | Залежить від |
|---|---|---|---|
| **23a** | п. 6 — «Інше» у фільтрі «Альбом» | ні | — |
| **23b** | п. 4 — `SelectMenu` у формі картки | ні | — (бажано після 23a: спільна опція «Інше») |
| **23c** | п. 1 — теги: основні + «Ще…» | ні (варіант з прапорцем — так, див. §9 П1) | 23b (той самий `SelectMenu` для «Інших тегів» у формі) |
| **23d** | п. 3 — фото гурту | **так** (`groups.photo_path`) | — |
| **23e** | п. 2 — колір шматка альбому з обкладинки | **так** (`albums.cover_color`), та сама міграція, що й 23d | 23d (одна міграція) |
| **23f** | п. 5 — редизайн `/add/catalog` | ні | 23d (завантаження фото гурту), 23e (колір рахується при завантаженні обкладинки) |

Міграція одна на 23d+23e: `supabase/migrations/20261221000000_group_photo_album_color.sql`. Вона **сумісна** зі старим кодом (лише нові nullable-колонки, тригер і `grant`), тож застосовується **до пушу**; міграція-«прибирання» не потрібна (див. §4).

Коміт — один на весь раунд (як у фідбеках №4–5), або 23a окремо, якщо користувач захоче швидко отримати дрібницю.

## 3. Рішення, прийняті в плані (без перепитування)

| Питання | Рішення |
|---|---|
| «Системні» теги | **Уже є в схемі:** `tags.is_system` (міграція `…03_catalog.sql`: POB, Альбом, Івент, Фансайн; `created_by = null`; клієнт не може ставити — немає в column grants). `listTags()` уже віддає `is_system`, фільтри й форма вже сортують системні першими. Нова сутність не потрібна, якщо «основні» = системні (рекомендація, §9 П1). |
| Де показуються списки тегів | (1) фільтри `CollectionFilters` — `/cards`, `/catalog`, `/u/<x>/collection` (скрін 1); (2) `CardForm` — `/add` і редагування на сторінці картки (скрін 2); (3) `TagChips` на сторінці гурту `/groups/[id]` (лише теги з карток гурту, з лічильниками); (4) список у `/add/catalog` (керування); (5) `ActiveFilterChips` над результатами (лише вибрані — лишається як є). Змінюємо 1–4. |
| Фото гурту зараз | `pickGroupImage` (`lib/groups/my-groups.ts`): соло — фото учасниці; гурт — обкладинка найновішого альбому **з колекції того, хто дивиться** (`ownedAlbumIds`), інакше найновіша в каталозі. Звідси «десь один альбом, десь інший»: плитки «Мої гурти», опції фільтра `buildFilterOptions` (у колекції — свої альбоми, у каталозі — найновіший), мініатюри діаграми «Усі групи» (`groupImageMap`) дають різне, а шапка гурту (`GroupHeader`) для гурту фото не показує взагалі. |
| Порядок «найновішого альбому» | `release_date desc nulls last`, потім `created_at desc`, потім `id`. Лише альбоми з обкладинкою. Перевага «своїх» альбомів **прибирається** — одне фото всюди. |
| Колір: де рахувати | **На клієнті при завантаженні обкладинки** (вже є стиснутий blob у `ImageUploader`), зберігати сирий домінантний колір у `albums.cover_color` (`#rrggbb`). Коригування під контраст і розведення сусідів — **під час рендеру** чистою функцією (налаштування можна міняти без перерахунку бази). Обчислення «на льоту» в браузері відкинуто (CORS canvas, мигання, повтор на кожному перегляді); на сервері під час рендеру — відкинуто (завантаження всіх обкладинок у кожному запиті). |
| Бекфіл наявних обкладинок | Одноразовий dev-скрипт на `sharp` (вже є в `node_modules`; Context7 `/lovell/sharp`: `.resize().ensureAlpha().raw().toBuffer({ resolveWithObject: true })` для пікселів; `stats().dominant` — запасний варіант) з тією самою чистою функцією, що й у браузері. Скрипт генерує SQL `update … set cover_color = … where id = …`, Claude застосовує його в SQL Editor (як інші міграції). RLS не заважає: SQL Editor працює від `postgres`. |
| `no-raw-colors` | Кольори з БД — це дані, не літерали в коді: вони йдуть у `style={{ backgroundColor }}` (легенда `stats-breakdown.tsx`) і `fill` Recharts (`donut-chart.tsx`) — так само, як зараз кольори палітри. Нові модулі не містять hex-літералів і `rgb(`: hex збирається шаблоном `` `#${…}` `` (регулярка ґарду його не ловить), поверхні беруться з `CHART_SURFACES` (`palette.ts`, виняток ґарду). Hex-літерали лише в тестах (`*.test.ts` ґард пропускає). |
| Фото гурту: хто може ставити | Як фото учасниць і обкладинки: **лише автор гурту** (`groups_update_own`). Для чужого гурту — fallback на обкладинку. |
| Соло-виконавці | Фото соло лишається фото єдиної учасниці (уже є UI в `/add/catalog`); `groups.photo_path` для соло не показуємо й не пропонуємо (інакше два джерела фото). |
| `SelectMenu` у формі | Одиночні select гурт / учасниця / альбом → `SelectMenu multiple={false}`; юніт уже на `SelectMenu multiple`. Нативні `<select>` у редакторі темплейтів (`card-picker`, `album-picker`) — поза обсягом. |
| «Інше» у фільтрі | Опція «Інше» в кожній секції гурту (без нової фасети й міграції: показуємо завжди; якщо карток без альбому немає — звичайний порожній стан). URL — `album=none:<groupId>` (окреме поле `noAlbumGroupIds` у `CollectionFilters`). |

## 4. Зміни в базі (23d + 23e)

Файл `supabase/migrations/20261221000000_group_photo_album_color.sql` (ідемпотентна, вручну в SQL Editor, **до пушу**):

1. **`groups.photo_path`**
   - `alter table public.groups add column if not exists photo_path text;`
   - check `groups_photo_path_check` — той самий шаблон `^<uuid>/<uuid>\.(webp|jpg)$`, що в `albums_cover_path_check`/`members_photo_path_check` (`…09_catalog_extras.sql`).
   - `create unique index if not exists groups_photo_path_key on public.groups (photo_path);`
   - тригер `groups_check_photo_path before insert or update of photo_path on public.groups` → наявна `public.check_catalog_image_path()` (гілка `else` читає `new.photo_path`, тож для `groups` працює без змін функції — **developer перевіряє**, що `tg_table_name = 'groups'` справді йде в `else`; за потреби явно додати гілку `'groups'`, функція `create or replace` і `revoke execute` як у …09).
   - `grant update (photo_path) on public.groups to authenticated;` (insert не розширюємо — фото ставиться окремим update, як у учасниць). RLS не змінюється: `groups_update_own` уже обмежує автором.
2. **`albums.cover_color`**
   - `alter table public.albums add column if not exists cover_color text;`
   - check `albums_cover_color_check`: `cover_color is null or cover_color ~ '^#[0-9a-f]{6}$'`.
   - тригер `albums_cover_color_reset before update of cover_path on public.albums`: якщо `new.cover_path is distinct from old.cover_path` **і** `new.cover_color is not distinct from old.cover_color` → `new.cover_color := null`. Це робить міграцію сумісною зі старим кодом (старий «Прибрати»/«Замінити» не лишить застарілий колір), без жорсткого check «колір лише з обкладинкою» (він зламав би старий `removeCatalogImage` у вікні до деплою). Функція `security invoker`, `set search_path = ''`, `revoke execute … from public, anon, authenticated`.
   - `grant update (cover_color) on public.albums to authenticated;` (insert — ні: колір ставиться разом з обкладинкою через update).
3. Views не чіпаємо (колір і фото читаються з таблиць через `listGroups`/`listAllAlbums`/`getGroupWithChildren`/`getGroupBasic`).
4. Storage: bucket `catalog` (публічний) і його політики (`catalog_obj_*_own`, папка `<uid>/`) вже покривають фото гурту — **змін немає**.
5. `notify pgrst, 'reload schema';`

Нових таблиць немає, тож `revoke all` для таблиць не потрібен; права розширюються лише двома колонками. Dev-скрипти:
- `supabase/dev/23_precheck.sql` — знімок (кількість груп/альбомів з обкладинками), `has_column_privilege` до.
- `supabase/dev/23_report.sql` — один `do $$ … raise exception 'REPORT…' $$` (усе відкочується): колонки є; `has_column_privilege('authenticated','public.groups','photo_path','UPDATE')` і `…albums.cover_color UPDATE` = true; `…INSERT` = false; `has_table_privilege('authenticated','public.groups','TRUNCATE')` і `anon SELECT` = false; check відкидає `'#FFF'`, `'red'`; тригер скидає колір при зміні `cover_path` і **не** скидає, коли в тому самому update передано новий колір; чужий шлях у `groups.photo_path` → `kyo:image_not_own` (під `set local role authenticated` + `request.jwt.claims`, як у попередніх REPORT).
- `scripts/backfill-album-colors.ts` (23e) — див. §5.5.

## 5. Етапи детально

### 23a — «Інше» у фільтрі «Альбом» (п. 6)

**Що змінюється.** У мультиселекті «Альбом» фільтрів колекції/каталогу в кожній секції гурту першою стоїть опція «Інше» (`NO_ALBUM_LABEL`). Вибір звужує гурт до карток без альбому (можна разом з альбомами: «Інше + Gold»). Посилання «Переглянути в колекції» зі сторінки гурту при `?album=none` веде саме на ці картки.

**Файли.**
- `src/lib/collection/params.ts`
  - `CollectionFilters.noAlbumGroupIds: string[]`.
  - `parseCollectionParams`: з `album` токени `none:<uuid>` (нижній регістр, лише валідні uuid, ліміт `MAX_ID_FILTERS` спільний з альбомами) → `noAlbumGroupIds`; лише якщо є `groupIds`.
  - `sanitizeCollectionFilters`: залишає `noAlbumGroupIds` ∩ вибрані гурти.
  - `withoutGroups`: прибирає «Інше» знятих гуртів.
  - `buildCollectionHref`: пише `album=none:<gid>` (відсортовано, після uuid-альбомів).
  - `hasActiveFilters`: враховує.
  - `collectionGroupHref(…, { albumId: "none" })` → `noAlbumGroupIds: [groupId]`.
- `src/lib/collection/query-helpers.ts` — `scopeFilters` приймає `noAlbumGroupIds`: гурт вважається «уточненим альбомом», якщо в нього є uuid-альбоми або «Інше». Вираз: якщо лише uuid-альбоми і немає вільних гуртів — як зараз `in album_id`; інакше один `or`: `album_id.in.(…)`, `and(group_id.in.(<гурти з Інше>),album_id.is.null)`, `group_id.in.(<вільні>)` (порожні частини пропускаються). У рядок — лише uuid після `isUuid` (як зараз). **Developer перевіряє наживо**, що PostgREST приймає вкладений `and(...)` у `or=` (документований синтаксис логічних операторів; у разі проблем — замінити на `album_id.is.null` + окремий `group_id.in` при одному гурті).
- `src/lib/collection/filter-options.ts` — `AlbumOption` отримує `kind?: "none"`; для кожного гурту з фасет додається `{ value: "none:<gid>", label: NO_ALBUM_LABEL, description: "без альбому", groupId, imagePath: null, kind: "none" }` **першою** в секції гурту.
- `src/components/collection/collection-filters.tsx` — `albumGroup`-мапа знає `none:<gid>` → `gid` (щоб `commitField("group")` прибирав і «Інше»); `activeCount` враховує `noAlbumGroupIds`. Мініатюра «Інше» — `thumb` без шляху дає ініціал «І»; краще додати до `SelectOption` необов'язковий `icon` (lucide `Layers`/`Shapes`) — на розсуд developer, з тестом розмітки.
- `src/components/collection/active-filter-chips.tsx` — чип «Альбом: Інше · <гурт>» (з назвою гурту, якщо гуртів ≥ 2).
- `src/components/groups/group-binder-view.tsx` — `collectionHref` передає `albumId` як є (включно з `"none"`).
- `src/components/collection/collection-view.tsx` (та сторінка каталогу) — передати `noAlbumGroupIds` у sanitize (перевірити місця, де будуються `known`).

**Тести.** `params.test.ts` (parse/build/round-trip `none:<gid>`, ігнор `none:<не uuid>`, без гурту — відкидається, `withoutGroups`), `scope-filters.test.ts` (лише «Інше», «Інше»+альбом, «Інше» в одному з двох гуртів), `filter-injection.test.ts` (`none:x),group_id.in.(…` не потрапляє у вираз), `filter-options.test.ts` («Інше» першою в секції), `multiselect.gaps.test.ts` (`collectionGroupHref` з `"none"`), `collection-markup.test.ts` (опція й чип).

**Ризики.** Опція «Інше» видна й тоді, коли таких карток немає (свідомо, без міграції фасет). Довжина URL — у межах (≤ 20 значень).

### 23b — `SelectMenu` у формі картки (п. 4)

**Що змінюється.** У `CardForm` (`/add` і редагування на сторінці картки) три нативні `<select>` → `SelectMenu multiple={false}` у тому ж стилі, що фільтри: мініатюри (гурт — фото гурту з 23d або поточне `pickGroupImage` до нього; учасниці — кругле фото; альбоми — обкладинка + рік у `description`), пошук від 9 опцій, нижній аркуш на телефоні. Юніт-мультиселект лишається, але отримує ту саму висоту/стиль (він уже `SelectMenu`).

**Файли.**
- `src/app/(app)/cards/card-form.tsx`
  - **Гурт:** `SelectMenu id={`${uid}-group`} name="groupId" multiple={false} value={groupId ? [groupId] : []} placeholder="Оберіть гурт або виконавця" searchPlaceholder="Пошук гурту…"`, опції з `description: "соло"` для соло; `onCommit([v])` робить те саме, що зараз `onChange` (скидання учасниці, юніта, альбому). `invalid`/`describedBy` з `a11y("groupId")`.
  - **Учасниця (одна):** опції `[{ value: "", label: "Уся група" }, ...groupMembers]`, `value={[memberId]}` (порожній рядок — валідне значення, hidden input `memberId=""`, як зараз), `disabled={!groupId}`, `disabledText="Спершу оберіть групу"` (підказку під полем тоді прибрати, щоб не дублювати).
  - **Альбом:** опції `[{ value: "", label: NO_ALBUM_LABEL, description: "без альбому" }, ...groupAlbums]` («Інше» першим, як рішення фідбеку №4; замість `optgroup` — просто порядок; за наявності `icon` з 23a — той самий значок), `value={[albumId]}`, `disabled={!groupId}`.
  - Мітки: `<label id=… htmlFor={triggerId}>` (клік по мітці відкриває список — як у фільтрах).
  - Прибрати `selectClasses`, якщо більше не використовується.
- `src/components/ui/select-menu.tsx` — нічого обов'язкового. Перевірити: (1) одиночний режим з `value=[""]` показує мітку «Уся група», а не placeholder (`selectedLabels` фільтрує за `value` — ок); (2) `text-muted` вмикається лише при `value.length === 0` — для «Уся група»/«Інше» текст звичайний (бажано). Якщо додаємо `icon` в 23a — тут же його рендер.
- `src/lib/cards/form-dirty.ts` — без змін (працює зі станом, не з DOM). Тест: зміна гурту через `onCommit` робить форму брудною, повернення до початкового — чистою.
- Валідація й server action: імена полів (`groupId`, `memberId`, `memberIds`, `albumId`) і порожні значення ті самі, тож `newCardRawFromFormData`/`cardRawFromFormData` не змінюються. `required` у `SelectMenu` немає — порожній гурт ловить `validateNewCardInput` до завантаження фото (як зараз), фокус на `[aria-invalid="true"]` потрапляє на тригер.

**Тести.** SSR-розмітка `card-form` (новий `card-form.markup.test.ts`, за зразком `collection-markup.test.ts`): є `role="combobox"` з `aria-labelledby` для трьох полів, hidden inputs `groupId`/`memberId`/`albumId` з правильними значеннями (у т.ч. `""`), «Інше» — перша опція, немає `<select`; з `defaultOpen` — опції з мініатюрами; при помилці `aria-invalid` на тригері. `form-dirty.test.ts` — як вище.

**Ризики.** `CardForm` у режимі edit живе всередині сторінки картки — поповер у top layer, обрізання немає. Модалка незбережених змін (`showModal`) сама закриває відкритий `popover="auto"`. Клавіатура: одиночний режим закриває список і комітить при виборі — перевірити Tab-порядок «Гурт → Учасниця → Юніт-галочка → Альбом».

### 23c — Теги: основні видно, решта — у «Ще…» (п. 1)

**Рекомендований варіант (без міграції):** «основні» = системні (`is_system`). Скрізь, де теги — список вибору:
- **Основні** (4 системні) — чипи `ChoiceChip`, як зараз.
- **Інші теги** — `SelectMenu multiple` «Інші теги…» з пошуком (готовий компонент: пошук, мультивибір, «Скинути/Готово», нижній аркуш на телефоні). Підсумок у тригері — «Dicon, Lightstick» / «Dicon +3».
- **Вибрані не-основні** видно завжди: у фільтрах — у тригері й у `ActiveFilterChips` над результатами; у формі — чипами під полем з «×» (зняти тег без відкриття списку).

Альтернативи (див. §9 П1): (б) прапорець «основний» у `tags` (міграція, вмикається в `/add/catalog`); (в) топ-N за кількістю карток + «Ще N» з інлайн-розгортанням і полем пошуку.

**Файли.**
- Новий `src/components/ui/tag-picker.tsx` (клієнтський, без бізнес-логіки): пропси `name`, `tags: {id,name,is_system}[]`, режим `controlled` (`value: string[]`, `onChange`) для форми або `defaultValue` + `onCommit` для фільтрів; рендерить чипи основних + `SelectMenu` для решти (`name` той самий — `tag`/`tagIds`, тож `FormData.getAll` і server action бачать усі вибрані без змін). Якщо не-основних тегів немає — без `SelectMenu`.
- Чиста логіка `src/lib/catalog/tag-split.ts`: `splitTags(tags) → { primary, rest }` (сорт uk, id), `mergeTagSelection(primaryChecked, restSelected)`.
- `src/components/collection/collection-filters.tsx` — блок тегів → `TagPicker`. Чипи основних лишаються `name="tag"` (сабміт на `onChange`, як зараз); `SelectMenu` для решти комітить через `commitField("tag", [...checkedPrimary, ...values])` — розширити тип `commitField` полем `"tag"` і брати відмічені основні з `FormData` форми.
- `src/app/(app)/cards/card-form.tsx` — блок «Теги» → `TagPicker` (керований через `tagIds`); ліміт 20 тегів на картку (`invalid tags` у RPC) — показати лічильник/підказку, якщо вибрано 20.
- `src/components/groups/tag-chips.tsx` + `lib/groups/tag-filter.ts` — це посилання з лічильниками, тут лишаємо чипи, але: видно основні + вибрані + **топ-6 за `have`**; решта — у `<details>` «Ще N тегів» (без JS, розгортається на місці; на мобільному горизонтальний скрол лишається для видимої частини). Нова чиста `splitTagChips(chips, tagIds, limit)`.
- `src/app/(app)/add/catalog/catalog-content.tsx` — список тегів переробляється в 23f.

**Тести.** `tag-split.test.ts`, `tag-filter.test.ts` (`splitTagChips`: вибраний прихований тег піднімається у видимі, ліміт, порядок), розмітка фільтра (`collection-markup.test.ts`: 4 чипи + combobox «Інші теги»; вибраний не-основний — hidden input `tag`), розмітка форми (hidden `tagIds` для вибраних з обох частин), `form-dirty` (тег із «Інших» робить форму брудною).

**Ризики.** У фільтрі дві частини одного поля `tag`: при коміті `SelectMenu` не загубити відмічені основні (тест на `commitField`). Тег, що став «основним» або перестав (варіант б), — лише зміна розташування, значення ті самі.

### 23d — Фото гурту (п. 3)

**Що змінюється.** Автор гурту може завантажити фото гурту (як фото учасниць). Єдине правило всюди: **соло** → фото учасниці; **гурт** → `groups.photo_path`, інакше обкладинка найновішого альбому з обкладинкою (`release_date desc nulls last`, `created_at desc`, `id`), інакше плейсхолдер. Фото з'являється й у шапці сторінки гурту.

**Файли.**
- Міграція — §4.
- `src/lib/types/catalog.ts` — `Group.photo_path: string | null`; `Album.created_at: string`, `Album.cover_color: string | null` (для 23e).
- `src/lib/catalog/queries.ts` — `listGroups`, `getGroupWithChildren` (група + `photo_path`; альбоми + `created_at, cover_color`), `listAllAlbums` (+`created_at, cover_color`), `getGroupBasic` → замість `solo_photo_path` повертає `image_path` (соло-фото / фото гурту / найновіша обкладинка — embed `albums(cover_path, release_date, created_at)` і `members(photo_path)`).
- Новий `src/lib/groups/group-image.ts` — `groupImagePath(group, members, albums)` і `newestCover(albums)`; **`pickGroupImage` видалити** разом з параметром `ownedAlbumIds` і переписати виклики: `buildMyGroups` (`my-groups.ts`), `buildFilterOptions` (`filter-options.ts`, параметр `scope` для зображень більше не потрібен), `groupImageMap` (`stats/thumbs.ts`).
- `src/components/groups/group-header.tsx` — `leading` для гурту теж (`group.image_path`).
- `src/app/(app)/add/catalog/actions.ts` — `IMAGE_TARGETS.group = { table: "groups", column: "photo_path" }`; `writeCatalogImage` приймає `kind: "group"` (відхиляє соло-гурт: `kind === "solo"` → «Фото соло-виконавця — це фото учасниці»); `deleteGroup` читає й `groups.photo_path` перед видаленням і прибирає власні файли.
- `src/app/(app)/add/catalog/image-uploader.tsx` — `kind: "album" | "member" | "group"`.
- `revalidatePath` — як для інших зображень (`/add/catalog`, `/add`, `/catalog`, гурти) + `/cards`, `/` (плитки й мініатюри діаграм профілю).
- Профіль: `profile-view.tsx` вже йде через `groupImageMap` — змін, крім сигнатури, немає.

**Тести.** `group-image.test.ts` (соло, власне фото, fallback за `release_date`, рівні дати → `created_at`, без обкладинок → null, альбоми інших гуртів ігноруються), оновити `my-groups*.test.ts`, `filter-options.test.ts`, `thumbs*.test.ts` (прибрати очікування «свій альбом пріоритетніший»), `images.test.ts`/`catalog-extras.edge.test.ts` (kind `group`), міграційний тест-рядок за зразком `tag-length.migration.test.ts` (у файлі міграції є `grant update (photo_path)`, check, тригер, немає `grant insert (photo_path)`).

**Ризики.** Зміна поведінки: у «Моїх гуртах» плитка більше не підлаштовується під власні альбоми — це і є прохання користувача. Фото гурту ставить лише автор (друг для чужого гурту — ні), як і з учасницями. Сирота у Storage при видаленні гурту не автором неможлива (видаляє лише автор).

### 23e — Колір шматка альбому з обкладинки (п. 2)

**Відповідь «чи так можна»:** так. Обкладинки вже стиснуті до 400px WebP у браузері; домінантний колір рахується з мініатюри 48×48 за мілісекунди.

**Алгоритм (чисті функції, `src/lib/catalog/cover-color.ts`).**
1. `dominantColor(rgba: Uint8ClampedArray | Uint8Array): string | null` — пропуск прозорих (`a < 128`); гістограма 4096 бінів (4 біти на канал, як `sharp.stats().dominant`); вага пікселя = `0.25 + насиченість` (щоб велике біле/чорне тло не перемагало яскравий предмет); почти-білі й почти-чорні (OKLab L > 0.95 або < 0.08) мають вагу × 0.2; результат — середнє пікселів виграшного біна → `#rrggbb`. `null`, якщо непрозорих пікселів немає.
2. `src/lib/stats/cover-colors.ts`:
   - `chartColorFromCover(hex): string | null` — у OKLCH; якщо хрома < 0.04 (сіра/ч-б обкладинка) → `null` (бо сплутається з «Інше»/«Решта»); інакше бінарний пошук OKLCH-світлоти при сталих тоні й хромі (хрому зменшувати, якщо поза sRGB), доки `contrast(c, CHART_SURFACES.light) ≥ 3` **і** `contrast(c, CHART_SURFACES.dark) ≥ 3` (той самий критерій, що в `palette.test.ts`; вузька смуга відносної яскравості ≈ 0.13–0.29, тож колір завжди досяжний). Одна палітра для обох тем — як зараз.
   - `assignSliceColors(items, coverColorByKey)` — по порядку шматків: кандидат = скоригований колір обкладинки; якщо ΔE (евклідова відстань в OKLab) до вже призначених кольорів або до `COLOR_NONE`/`COLOR_OTHER` < 0.08 — спершу спробувати зсув світлоти в межах контрастної смуги, потім — наступний невикористаний колір `CHART_COLORS`, теж з перевіркою ΔE. Альбоми без кольору → палітра (без повторів із вже взятими). «Інше» — `COLOR_NONE`, «Решта альбомів» — `COLOR_OTHER` (без змін).
   - Конвертації sRGB ↔ OKLab — власні 20 рядків (без нової залежності), `contrast`/`luminance` — з `lib/design/wcag.ts`.
3. `src/lib/stats/slices.ts` — `toSlices(items, palette, percentBase, colorOverrides?: ReadonlyMap<string, string>)`: якщо задано — колір з мапи для `kind: "item"`, решта логіки як є. Мапу будує `assignSliceColors`.
4. Підключення: `group-stats-view.tsx` (діаграма «За альбомами») і `profile-view.tsx` (коли вибрано гурт — розподіл за альбомами). Мапа `albumColorMap(albums)` поруч з `albumCoverMap` у `stats/thumbs.ts`. Діаграми учасниць і «Усі групи» не змінюються (фото облич дають схожі тілесні відтінки — див. §9 П3).

**Запис кольору.**
- `image-uploader.tsx` (kind `album`): після стиснення — `extractCoverColor(blob)` (новий клієнтський `src/lib/catalog/cover-color-browser.ts`: `createImageBitmap(blob)` → `OffscreenCanvas(48,48)` (запасний — `document.createElement("canvas")`) → `getImageData` → `dominantColor`). Будь-яка помилка → `null`, завантаження не блокується.
- `setCatalogImage({ kind, id, path, color? })` — сервер валідує `^#[0-9a-f]{6}$` (інакше `null`) і пише `cover_color` в тому ж `update`, що й `cover_path`; `removeCatalogImage` пише `cover_color: null` явно (тригер — страховка).
- Бекфіл: `scripts/backfill-album-colors.ts` (запуск `npx tsx` або `node --experimental-strip-types` — developer обирає за версією Node). Вхід — JSON `[{id, cover_path}]` (Claude експортує з SQL Editor: `select json_agg(json_build_object('id',id,'cover_path',cover_path)) from albums where cover_path is not null and cover_color is null`), скрипт тягне публічні URL `catalogPublicUrl`, `sharp(buf).resize(48,48,{fit:"inside"}).ensureAlpha().raw().toBuffer({resolveWithObject:true})` → `dominantColor` → друкує один SQL-блок `update public.albums set cover_color = v.c from (values …) v(id,c) where albums.id = v.id::uuid and albums.cover_color is null;`. Без ключів і без мережевих записів — лише читання публічного bucket. Файл у `scripts/` (не в `src/`), тож ґарди його не чіпають.

**Тести.** `cover-color.test.ts` (синтетичні масиви: суцільний колір; 70 % біле тло + 30 % червоний → червоний; прозорі ігноруються; порожній → null), `cover-colors.test.ts` (результат завжди ≥ 3:1 до обох поверхонь для сітки вхідних кольорів, зокрема `#ffffff`, `#000000`, `#ffff00`, `#000080`; сіре → null; два майже однакові сусіди → другий інший (ΔE ≥ поріг); «Інше»/«Решта» не змінюються; детермінованість), `slices.test.ts` (`colorOverrides`), тест дії `setCatalogImage` з некоректним кольором → `null`.

**Ризики.** Домінантний колір «на смак» іноді не той, що запам'ятовується (обкладинки з великим фоном) — вагування насиченістю пом'якшує; ручного вибору кольору не робимо (можна пізніше, колонка вже є). Колір від чужої обкладинки: рахує той, хто її ставить (автор альбому) — інші не можуть оновити (RLS), бекфіл закриває наявні. Контрастне коригування трохи затемнює пастельні обкладинки — свідомо (WCAG 1.4.11).

### 23f — Редизайн `/add/catalog` (п. 5)

Зараз (скрін 3): кожна учасниця — рядок на всю ширину з «Редагувати / Видалити» праворуч і «Замінити / Прибрати» під іменем; те саме в альбомах; гурт — заголовок з «Редагувати / Видалити» і окремий рядок «Гурт · Зробити соло · Статистика».

**Варіанти.**
- **A. Сітка плиток + модалка редагування (рекомендація).** Учасниці — сітка аватарів (кругле фото ~72px, ім'я під ним, `auto-fill minmax(6rem,1fr)`), альбоми — сітка квадратних обкладинок з назвою й роком (≈ як плитки альбомів на сторінці гурту, з кольоровою смужкою `cover_color` знизу — заодно видно, який колір піде в діаграму). Остання плитка — «+ Додати учасницю/альбом». Клік по своїй плитці відкриває **модалку об'єкта** (`<dialog>`): велике фото з «Замінити фото / Прибрати», поле назви (і дата для альбому), «Зберегти», внизу — «Видалити» (danger, через `ConfirmForm` — вкладений діалог). Чужі плитки — без дії, `title="Змінювати може лише автор"`. Шапка гурту: фото гурту (23d) + назва + бейдж «Гурт/Соло» + посилання «Статистика» + кнопка «⋯» (`ActionMenu`: «Редагувати гурт» → та сама модалка (назва, фото, перемикач Гурт/Соло з `KindToggle`), «Видалити гурт»). Теги — хмара чипів: системні з позначкою-замком, свої — клікабельні (модалка: назва, видалити), чужі — статичні; «+ Новий тег» — інлайн-поле в кінці. Найкомпактніше й найближче до решти сайту (плитки скрізь); одна модалка на всі типи.
- **B. Компактні рядки + меню «⋯».** Кожен об'єкт — один рядок висотою 48px: мініатюра, назва (рік), праворуч «⋯» з пунктами «Перейменувати» (інлайн, як зараз), «Замінити фото», «Прибрати фото», «Видалити». Найменше роботи (реюз `ItemRow` + `ActionMenu`), але це все ще довгий список, а вибір файлу з меню потребує програмного `input.click()`.
- **C. Вкладки всередині панелі гурту.** `PillTabs` «Учасниці · Альбоми» + сітка з варіанту A, а редагування — у бічній шухляді (drawer) праворуч. Ще компактніше по висоті, але більше коду (шухляда, фокус) і ховає частину інформації за вкладкою.

**Рекомендація — A** (з можливістю розбити секції вкладками пізніше).

**Файли (варіант A).**
- Новий `src/components/ui/modal-dialog.tsx` — загальна модалка на `<dialog>.showModal()` (винести каркас з `confirm-dialog.tsx`: `aria-labelledby`, Escape → `onClose`, `backdrop:bg-overlay`, повернення фокусу на тригер), `ConfirmDialog` переписати поверх неї без зміни API.
- `src/app/(app)/add/catalog/`:
  - `item-edit-dialog.tsx` — модалка об'єкта (kind `group|member|album|tag`): форма перейменування з `useCatalogAction(renameActions[kind])`, `ImageUploader` (для `group` з 23d, `member`, `album`), `ConfirmForm` видалення; успіх збереження закриває модалку; помилки — під полем (логіка «fresh state» з `ItemRow`).
  - `catalog-tile.tsx` — плитка (кругла/квадратна) як `<button>` для своїх (відкриває діалог) або `<div>` для чужих; `aria-label` «Редагувати «Gaeul»».
  - `add-tile.tsx` — плитка «+», відкриває `item-edit-dialog` у режимі створення (поле назви + дата для альбому → `createMember`/`createAlbum`; фото — після створення, кнопкою в тій самій модалці, коли з'явиться `id`; або простіше — модалка закривається, і плитка нової учасниці підсвічується. Developer обирає простіше: створення лише з назвою).
  - `group-header-panel.tsx` — шапка гурту з фото, бейджем, «Статистика», `ActionMenu` «⋯».
  - `catalog-content.tsx` — переписати праву панель і панель тегів на нові компоненти; ліву панель гуртів доповнити мініатюрами (фото гурту з 23d) — список одразу впізнаваніший.
  - `item-row.tsx` — видалити (або залишити лише для тегів, якщо варіант тегів інлайн), з `item-row.test.ts` перенести перевірки в `item-edit-dialog.test.ts`.
  - `create-form.tsx` — лишається для гурту (ліва панель) і тегів.
  - `kind-toggle.tsx` — переїжджає в модалку гурту (без змін логіки, з `ConfirmForm`).
- Дизайн — `docs/design.md` (токени, `rounded-tile`, `shadow-pop`, `lift-link`), скіл `.claude/skills/frontend-design`; дописати розділ «Етап 23f» у `docs/design.md`.

**Тести.** SSR-розмітка: плитки своїх — `button` з `aria-label`, чужих — без кнопки; модалка з `defaultOpen` (за зразком `confirm-dialog.test.ts`) — поля, `name`-и (`id`, `name`/`title`, `releaseDate`), кнопка видалення в `ConfirmForm`; `no-window-confirm.test.ts` лишається зеленим; `no-raw-colors` — смужка кольору через `style`.

**Ризики.** Вкладені `<dialog>` (модалка → підтвердження видалення) — обидва в top layer, Escape закриває верхній; перевірити повернення фокусу. Після успішного видалення об'єкта модалка має закритися (компонент зникне з дерева після `revalidatePath` — переконатися, що `<dialog>` не лишає `inert` на сторінці). Мобільна ширина: сітка 3–4 в ряд, модалка `w-[min(32rem,calc(100vw-2rem))]`.

## 6. Кроки реалізації (порядок)

1. **23a**: `params.ts` → `query-helpers.ts` → `filter-options.ts` → фільтри/чипи → `group-binder-view.tsx`; тести; перевірка наживо `/cards?group=<IVE>&album=none:<IVE>`.
2. **23b**: `card-form.tsx` на `SelectMenu` (+`icon` у `SelectOption`, якщо робили в 23a); тести розмітки й dirty.
3. **23c**: `tag-split.ts` → `tag-picker.tsx` → фільтри → форма → `TagChips` з «Ще N»; тести.
4. **Міграція 23d+23e**: написати SQL + `23_precheck.sql`/`23_report.sql`; **Claude застосовує до пушу** (знімок до/після, REPORT усі `true`).
5. **23d**: типи й запити → `group-image.ts` (видалити `pickGroupImage`) → дії/аплоадер → `GroupHeader`; тести.
6. **23e**: `cover-color.ts`, `cover-colors.ts`, `toSlices(colorOverrides)`, підключення в діаграмах; запис кольору в аплоадері/дії; бекфіл-скрипт → Claude проганяє його й застосовує згенерований SQL.
7. **23f**: `modal-dialog.tsx` → `item-edit-dialog.tsx` → плитки → `catalog-content.tsx`; видалити `item-row.tsx`; тести; `docs/design.md`.
8. `npm run test`, `npm run lint`, `npm run build`; tester + reviewer паралельно; виправлення одним списком.
9. Перевірка в браузері (нижче), оновлення `HANDOFF.md` (міграція застосована, бекфіл, нові нюанси), коміт і пуш за командою користувача.

## 7. Як перевірити в браузері (Claude in Chrome, localhost, обидві теми)

- **23a:** на сторінці гурту IVE розділ «Інше» → «Переглянути в колекції» → лише картки без альбому; у фільтрі «Альбом» «Інше» першим у секції, чип «Альбом: Інше»; два гурти + «Інше» лише в одному.
- **23b:** `/add` — три поля як у фільтрах, пошук гурту, «Уся група», «Інше» першим, юніт-перемикач; сабміт без гурту → помилка й фокус на тригері; редагування на сторінці картки; модалка незбережених змін після зміни гурту.
- **23c:** `/catalog` з IVE — видно 4 основні + «Інші теги…»; вибір прихованого тегу → у тригері й у чипах над результатами; `/add` — те саме з чипами «×»; сторінка гурту — «Ще N тегів» розгортається, вибраний тег з прихованих — видно.
- **23d:** завантажити фото гурту IVE в `/add/catalog` → однакове в «Моїх гуртах», фільтрі гуртів (`/cards` і `/catalog`), шапці гурту, мініатюрах діаграми «Усі групи» на профілі; прибрати фото → скрізь найновіший альбом; ITZY без фото → найновіша обкладинка.
- **23e:** діаграма «За альбомами» IVE — кольори схожі на обкладинки, «Інше» сіре, «Решта альбомів» світло-сіра; світла й темна теми; замінити обкладинку → колір оновився; альбом без обкладинки — колір палітри.
- **23f:** `/add/catalog` IVE — сітка учасниць і альбомів, модалка (перейменувати, фото, видалити з підтвердженням), плитка «+», «⋯» гурту (соло ↔ гурт, видалення), теги-хмара; чужі об'єкти без дій; клавіатура (Tab/Enter/Escape), вузьке вікно (DevTools device mode).
- Наостанок: `npm run build` зелений, на проді — те саме після деплою.

## 8. Що не входить

Нативні `<select>` у редакторі темплейтів; ручний вибір кольору альбому; кольори для діаграм учасниць/груп; прив'язка тегів до гуртів; фасета «є картки без альбому» для фільтра.

## 9. Питання до користувача

**П1. Які теги вважати «основними» (завжди видно)?**
- (а) **Лише 4 системні** (POB, Альбом, Івент, Фансайн), решта — у списку «Інші теги…» з пошуком. Без міграції. — **рекомендація**
- (б) Системні + теги, позначені «основними» вручну в `/add/catalog` (зірочка; спільно для всіх; нова колонка в `tags`).
- (в) Системні + 6 найчастіших за кількістю карток (автоматично), решта — «Ще N».

**П2. Як показувати решту тегів у фільтрах і формі?**
- (а) **Поле-список «Інші теги…» з пошуком (як селекти гурту/альбому), вибрані видно в полі й чипами** — **рекомендація** (однаково з іншими полями, компактно за будь-якої кількості тегів).
- (б) Кнопка «Ще N тегів», що розгортає всі чипи на місці (+ поле пошуку зверху).

**П3. Кольори з картинок — де застосувати?**
- (а) **Лише діаграма «За альбомами» (гурт і профіль з вибраним гуртом)**; «Інше» сіре; сірі/ч-б обкладинки та альбоми без обкладинки — палітра. — **рекомендація**
- (б) Також діаграма «Усі групи» на профілі — колір з фото гурту/обкладинки (п. 3).
- (в) Нічого не змінювати автоматично — дати ручний вибір кольору альбому в `/add/catalog`.

**П4. Фото гурту.**
- (а) **Своє фото гурту (ставить автор гурту), а без нього — обкладинка найновішого альбому за датою релізу**; однаково на всіх сторінках. — **рекомендація**
- (б) Лише автоматично — завжди найновіший альбом, без завантаження.
- (в) Як (а), але фото гурту може змінювати будь-хто з друзів, не лише автор (потрібна окрема функція в БД).

**П5. Вигляд `/add/catalog`.**
- (а) **Сітка аватарів учасниць і обкладинок альбомів, клік → модалка (назва, фото, видалити); «⋯» для гурту; теги — хмара чипів** — **рекомендація**
- (б) Компактні рядки в один рядок з меню «⋯» (менше змін, але все ще довгий список).
- (в) Як (а), але учасниці й альбоми на окремих вкладках, редагування — у бічній панелі.

**П6. Як випускати?**
- (а) **Усе одним раундом (23a–23f), один коміт і деплой** — **рекомендація** (міграція одна, сумісна).
- (б) Спершу швидко 23a («Інше» у фільтрі) окремим комітом, потім решта.

## 10. Відповіді користувача (2026-12-17)
1. Основні теги — **лише 4 системні** (`is_system`), без міграції.
2. Решта тегів — **`SelectMenu` «Інші теги…» з пошуком**, вибрані видно в полі й чипами.
3. Кольори з обкладинок — **лише діаграма «За альбомами»** (не питали окремо; рекомендація).
4. Фото гурту — **своє (ставить автор гурту) + fallback на найновіший альбом**, однаково всюди.
5. `/add/catalog` — **варіант A: сітка аватарів/обкладинок + модалка редагування, «⋯» для гурту, теги хмарою**.
6. Випуск — **одним раундом**, один коміт і деплой (як попередні фідбеки).

## 11. Статус виконання (developer)

- [x] 23a — «Інше» у фільтрі «Альбом» (`album=none:<gid>`)
- [x] 23b — `SelectMenu` у формі картки
- [x] 23c — теги: основні + «Інші теги…», «Ще N тегів»
- [x] Міграція `20261221000000_group_photo_album_color.sql` + `supabase/dev/23_precheck.sql`, `23_report.sql` — **створено, не застосовано**
- [x] 23d — фото гурту (`groupImagePath`, `pickGroupImage` видалено)
- [x] 23e — колір з обкладинки (`cover-color.ts`, `cover-colors.ts`, запис у `setCatalogImage`), `scripts/backfill-album-colors.ts` — **створено, не запущено**
- [x] 23f — `/add/catalog`: сітка плиток + модалка (`item-row.tsx` видалено)

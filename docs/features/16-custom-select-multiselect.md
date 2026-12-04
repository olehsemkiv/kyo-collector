# Етап J — кастомні select-и і мультиселект у фільтрах колекції (фідбек №2: п. 7)

## Мета
Нативні `<select>` у фільтрах колекції й каталогу (`/cards`, `/catalog`, `/u/<x>/collection`) замінюємо власним компонентом у стилі сайту: кнопка-тригер і поповер зі списком, мініатюри, пошук у довгих списках, повна клавіатурна доступність. Гурт, учасниця й альбом стають **мультиселектами**, сортування — одиночний select на тому ж компоненті.

План будується **поверх незакомічених змін G, H, I**. `collection-filters.tsx` після G має sticky-`aside`, після H є `StatThumb`, `CatalogImage` з `fallbackLabel` і `lib/stats/thumbs.ts`. Перед правками ці файли треба прочитати в поточному стані робочої копії.

## Зміни в базі
**Немає.** Міграцій, RLS і нових RPC не буде.
- Фільтрація йде не через SQL-функції, а через view `collection_cards` / `catalog_cards` (`…12_showcase.sql`, `…10_catalog_cards.sql`) і supabase-js у `applyFilters` (`src/lib/collection/queries.ts`). Там зараз `.eq("group_id" | "member_id" | "album_id", id)`. Для масивів id достатньо `.in(...)` і `.or(...)` (див. «Запити»). Обидва view вже мають колонки `group_id`, `member_id`, `album_id`.
- Фасети (`collection_facets` / `catalog_facets`) уже віддають `group_id` для кожного рядка учасниці й альбому. Шляхів до зображень у них немає, але, як на етапі H, беремо їх із кешованих `listGroups()`, `listAllMembers()`, `listAllAlbums()` (`src/lib/catalog/queries.ts`) і зіставляємо за `id`. Ці запити йдуть паралельно, каталог малий.
- Context7 (supabase-js, `PostgrestFilterBuilder`): `.in(column, values[])` — список; `.or("a.in.(…),b.in.(…)")` — сирий синтаксис PostgREST. **Кожен наступний `.or()` додає окремий параметр `or=`, і PostgREST поєднує їх через AND.** На цьому тримається семантика «уточнення в межах гурту» без міграції.

---

## 1. Що є зараз

**Форма** (`src/components/collection/collection-filters.tsx`, клієнтський компонент):
- Поля: Пошук (`type=search`, застосовується Enter-ом або кнопкою), Гурт / виконавець (`<select name=group>`), Учасниця, Альбом (обидва `disabled` без групи, плейсхолдер «Спершу оберіть групу»), Теги (`ChoiceChip`, `name=tag`, «будь-який із вибраних»), «Лише з дублікатами» (тільки в колекції), Сортування, кнопка «Застосувати» і посилання «Скинути фільтри».
- Будь-яка зміна select / чекбокса через `onChange` форми робить `requestSubmit()` з `autoRef = true`, тобто `router.replace`. Ручний submit (Enter у пошуку або «Застосувати») робить `router.push`. Зміна групи очищає member/album у DOM.
- Форма має `key={canonical URL}` і після кожної навігації **перемонтовується**. Фокус повертається через `pendingFocusId` за `id` контрола. `open` (мобільне розгортання) і `useTransition` живуть у зовнішній обгортці, яка не перемонтовується.
- Етап G: `aside` липкий на `md+` (`md:sticky … md:max-h-[calc(100dvh-3rem)] md:overflow-y-auto`). **Важливо:** абсолютно позиціонований поповер усередині такого `aside` обрізався б його `overflow`, тому поповер має жити в top layer (див. §4).

**URL і парсинг** (`src/lib/collection/params.ts`):
- `?group=<uuid>&member=<uuid>&album=<uuid>&tag=<uuid>…&q=&dup=1&status=&sort=&page=`.
- `parseCollectionParams` бере **перше** значення `group/member/album` (`first()`), а `member` і `album` лише за наявності `group`. Теги вже масив (`all()`, до `MAX_TAG_FILTERS = 20`, без дублікатів).
- `sanitizeCollectionFilters` відкидає значення, яких немає у фасетах.
- `buildCollectionHref`: стабільний порядок; при зміні `groupId` у `patch` скидає member/album; теги сортуються.
- `filtersFromFormData` бере `fd.get` для group/member/album і `fd.getAll("tag")`.

**Запити** (`src/lib/collection/queries.ts`):
- `applyFilters` — спільний для основного й count-запиту: `.eq` для group/member/album, `.overlaps("tag_ids", tagIds)` (OR всередині тегів), `.ilike` для q, `.gt("quantity", 1)` для dup. Між типами — AND.
- `listFacets(scope, groupId, status)`: групи завжди, учасниці й альбоми лише для однієї вибраної групи (`.eq("group_id", groupId)`).
- `CollectionView` (`src/components/collection/collection-view.tsx`) запускає фасети, теги й сторінку паралельно, санітизує, а якщо санітизація щось змінила — перезапитує сторінку.

**Хто будує URL колекції/каталогу (усі місця):**
| Файл | Що будує |
|---|---|
| `src/components/collection/active-filter-chips.tsx` | чипи «Група/Учасниця/Альбом/Тег/Пошук/Дублікати» з «×», «Скинути все» |
| `src/components/collection/collection-filters.tsx` | submit, «Скинути фільтри» |
| `src/components/collection/collection-view.tsx` | canonical (`formKey`), «Перейти на останню сторінку», «Скинути фільтри» |
| `src/components/collection/status-tabs.tsx`, `pagination.tsx` | `buildCollectionHref(basePath, filters, patch)` — від типу полів не залежать |
| `src/components/groups/group-binder-view.tsx` | «Переглянути в колекції» (`groupId`, `memberId`, `albumId`), «Wishlist цього гурту» (`groupId`, `status`), літерал `` `/catalog?group=${group.id}` `` |
| `src/components/stats/group-stats-view.tsx` | «Переглянути в колекції» (`groupId`) |
| `src/app/(app)/cards/[id]/card-detail-content.tsx` | посилання гурту (`groupId`), літерал `` `/cards?group=${card.group.id}` `` |

Інші `?group=` — **не колекція**, їх не чіпаємо: `src/lib/stats/params.ts` (вкладка групи на профілі), `/add/catalog?group=` (`catalog-content.tsx`, `group-header.tsx`), `/groups/[id]?member=&album=` (біндер, `lib/friends/links.ts → groupHref`).

**Нативні `<select>` поза фільтрами:**
- `/add` і редагування картки — `src/app/(app)/cards/card-form.tsx`: гурт, учасниця, альбом (3);
- сторінка картки — `src/app/(app)/cards/[id]/my-item-panel.tsx`: статус (1);
- каталог — `src/components/collection/add-to-collection.tsx`: статус на плитці (1);
- редактор темплейтів — `src/components/templates/editor/album-picker.tsx` (3) і `card-picker.tsx` (3).

На `/add/catalog` нативних select-ів немає. **Рекомендація:** на етапі J міняємо лише фільтри колекції. Компонент робимо універсальним, тож форми `/add` і редактора можна перевести пізніше окремим кроком (див. питання 4).

---

## 2. Рішення: які фільтри мультиселектні і як вони взаємодіють

**Мультиселект:** гурт, учасниця, альбом (усі три). Сортування — одиночний. Теги лишаються чипами: їх мало, і чипи — це один клік без поповера.

**Семантика (рекомендована — «уточнення в межах гурту»):**
- **Між типами** — AND: гурти ∧ теги ∧ пошук ∧ дублікати ∧ статус.
- **Усередині типу** — OR, як у тегів («будь-який із вибраних»).
- **Учасниці й альбоми уточнюють лише свій гурт.** Приклад: вибрано IVE і ITZY, учасниця Gaeul (IVE). Результат — картки IVE лише з Gaeul **плюс усі картки ITZY**. Гурт без вибраних учасниць не звужується. Альбоми працюють так само й незалежно від учасниць: у межах гурту учасниці ∧ альбоми.
- Формально для кожної картки: `group ∈ G` ∧ (`member ∈ M` ∨ у групи картки немає вибраних учасниць) ∧ (`album ∈ A` ∨ у групи картки немає вибраних альбомів).
- Чому не строгий AND (`group ∈ G ∧ member ∈ M`): при IVE + ITZY + Gaeul вибір ITZY мовчки перестає щось означати, а це схоже на баг. Учасниця й альбом завжди належать одному гурту, тому «уточнення» — природне прочитання.
- Як і зараз, групові картки (`member_id IS NULL`) при вибраних учасницях свого гурту не показуються; картки без альбому при вибраних альбомах — теж.

**«Спершу оберіть групу» (рекомендовано, варіант А):**
- Учасниця й альбом активні, коли вибрано **≥ 1 гурт**. Без гурту тригер `disabled`, текст «Спершу оберіть групу» (як зараз).
- У списку — лише учасниці/альбоми **вибраних** гуртів. Якщо гуртів ≥ 2, список розбито на секції з заголовком-назвою гурту (`role="group"` + `aria-labelledby`), порядок секцій — як у списку гуртів.
- Альбоми в секції сортуються `compareAlbumsByRelease` (як зараз), учасниці — за ім'ям.
- Учасниць **соло-виконавців** у списку не показуємо: соло = одна учасниця-тезка, вибір гурту вже її покриває. Якщо вибрано лише соло, тригер «Учасниця» `disabled` з текстом «У соло-виконавців немає учасниць».
- Зняття гурту прибирає з вибору його учасниць і альбоми (на клієнті одразу, на сервері — санітизацією як страховка).
- Варіант Б (учасниці/альбоми доступні завжди, вибір автоматично додає гурт) див. у питанні 2. Дані для нього вже будуть (фасети всіх гуртів, §3), тож його можна ввімкнути й пізніше без змін у запитах.

**Зворотна сумісність URL:**
- Формат лишається тим самим, лише параметри повторюються, як `tag`: `?group=a&group=b&member=m1&album=x`. Старі `?group=<id>` і `?group=<id>&member=<id>&album=<id>` парсяться як масиви з одного елемента — той самий результат, що й раніше.
- Ліміт: `MAX_ID_FILTERS = 20` на кожен тип (як теги). Дублікати відкидаються, uuid → нижній регістр. `member/album` без жодного `group` ігноруються (як зараз).
- Порядок у canonical URL: id кожного типу відсортовані (як теги), тож `formKey` стабільний.

---

## 3. Дані й запити

### 3.1 `src/lib/collection/params.ts`
- Тип `CollectionFilters`: `groupId/memberId/albumId: string | null` → `groupIds/memberIds/albumIds: string[]`.
- `parseCollectionParams`: новий хелпер `uuidList(v, max)` (спільний із тегами — теги перевести на нього); `memberIds`/`albumIds` лише якщо `groupIds.length > 0`.
- `sanitizeCollectionFilters(f, known)`: `known = { groupIds: Set; members: {id, group_id}[]; albums: {id, group_id}[]; tagIds: Set }`. Лишаються гурти з фасетів, учасниці й альбоми з фасетів, **чий `group_id` ∈ вибраних гуртів**, і відомі теги. Поле `selected` прибрати.
- `buildCollectionHref`: прибрати автоскидання member/album при зміні `groupId` (без мапи «учасниця → гурт» його не зробити правильно). Замість нього — чиста функція:
  - `withoutGroups(f, removedGroupIds, owner: { memberGroup: Map<id, groupId>; albumGroup: Map<id, groupId> })` прибирає гурти разом з їхніми учасницями й альбомами (для чипів і форми).
  - Скидання `page` при зміні будь-якого поля, окрім `page`, лишається.
  - Серіалізація: `group`, `member`, `album` повторювані, кожен масив відсортований.
- `hasActiveFilters`: `groupIds.length || memberIds.length || albumIds.length || …`.
- `filtersFromFormData`: `getAll` для `group`, `member`, `album`, `tag`.
- Новий хелпер `collectionGroupHref(basePath, groupId, opts?: { memberId?, albumId?, status? })`. Його використовують біндер, статистика гурту й сторінка картки (замість ручного `{...parseCollectionParams({}), groupId}` і літералів `/cards?group=` / `/catalog?group=`).

### 3.2 `src/lib/collection/query-helpers.ts` — нова чиста функція
`scopeFilters(f, memberGroup, albumGroup)` повертає список операцій для `applyFilters`:
- `groupIds.length > 0` → `{ op: "in", column: "group_id", values: groupIds }`;
- для учасниць (так само для альбомів):
  - `refined` = множина гуртів вибраних учасниць, `free` = `groupIds \ refined`;
  - `free` порожня → `{ op: "in", column: "member_id", values: memberIds }`;
  - інакше → `{ op: "or", expr: "member_id.in.(m1,m2),group_id.in.(g3,g4)" }`.
- Учасниця, чийого гурту немає в `groupIds`, відкидається (захист, хоча санітизація вже це робить).
- Безпека `or`: у рядок потрапляють **лише** валідовані uuid (нижній регістр, з `isUuid`). Користувацького тексту там немає; `q` і далі йде лише через `.ilike`.

### 3.3 `src/lib/collection/queries.ts`
- `applyFilters(query, scope, f, maps)`: застосовує операції з `scopeFilters` (`.in` / `.or`). Теги, q, dup і статус без змін. Тип-обмеження generic доповнити `or: any`.
- `listCollection(ownerId, f, maps)` / `listCatalog(f, maps)` / `listPage(scope, f, maps)`: `maps = { memberGroup, albumGroup }` (порожні мапи, якщо учасниць/альбомів не вибрано).
- Фасети: `listCollectionFacets(ownerId, status)` / `listCatalogFacets()` / `listFacets(scope, status)` — без параметра `groupId`. Учасниці й альбоми **усіх** гуртів одним запитом (`.in("kind", ["member","album"])`, без `.eq("group_id")`), паралельно із запитом груп. Обсяг малий: (учасниці + альбоми) × статуси, сотні рядків.
  - `FacetMember` і `FacetAlbum` отримують `group_id`.
  - Причини: (1) мапи «учасниця/альбом → гурт» для `scopeFilters` і санітизації; (2) клієнт одразу знає, кому що належить; (3) `pickGroupImage` бере «власні» альбоми для мініатюр гуртів; (4) варіант Б пізніше — без змін у запитах.

### 3.4 Мініатюри опцій — новий `src/lib/collection/filter-options.ts` (чистий)
`buildFilterOptions({ facets, groups, members, albums, scope })` → `{ groups, members, albums }`, де:
- гурт: `{ value, label, kind, imagePath }`. `imagePath = pickGroupImage(group, allMembers, allAlbums, ownedAlbumIds)`, де `ownedAlbumIds` — альбоми з фасетів колекції (у каталозі — порожня множина, тобто найновіша обкладинка в каталозі). Так зображення збігаються з плитками «Мої гурти»;
- учасниця: `{ value, label, groupId, imagePath: photo_path }` (без учасниць соло-груп);
- альбом: `{ value, label: title, description: рік (albumYearLabel), groupId, imagePath: cover_path }`.

Перевикористати `memberPhotoMap` / `albumCoverMap` з `src/lib/stats/thumbs.ts` і `pickGroupImage` з `src/lib/groups/my-groups.ts`.

Після етапу K рік братиметься з дати релізу. Тут достатньо `albumYearLabel`; K змінить саме його.

### 3.5 `src/components/collection/collection-view.tsx`
1. `parsed = parseCollectionParams(...)`.
2. `Promise.all([facets(status), listTags(), listGroups(), listAllMembers(), listAllAlbums(), firstPage?])`:
   - якщо в `parsed` **немає** учасниць/альбомів, сторінка стартує паралельно (як зараз, мапи не потрібні);
   - якщо є, сторінку запускаємо **після** фасетів, з мапами з `facets.members/albums` і вже санітизованими фільтрами. Це один додатковий послідовний запит, лише коли вибрано учасниць/альбоми.
3. `sanitizeCollectionFilters`. Якщо результат відрізняється від `parsed`, перезапит (як зараз).
4. `buildFilterOptions(...)` → у `CollectionFilters` і `ActiveFilterChips` передаємо готові опції (а не сирі фасети).
5. Помилка фасетів / сторінки — як зараз (`InlineAlert`). Кешовані каталожні функції при помилці дають `[]` (просто без мініатюр).

### 3.6 Виклики поза фільтрами
- `group-binder-view.tsx`: `collectionHref` і `wishlistHref` → `collectionGroupHref(...)`. Літерал `/catalog?group=` → `collectionGroupHref("/catalog", group.id)`.
- `group-stats-view.tsx`: → `collectionGroupHref(collectionBasePath, group.id)`.
- `card-detail-content.tsx`: обидві гілки → `collectionGroupHref(...)`.
- Імпорт `parseCollectionParams` там, де він був лише для заготовки фільтрів, прибрати.

---

## 4. Компонент `SelectMenu` (`src/components/ui/`)

### 4.1 Бібліотека чи своє
- **Рекомендація: своє, без нових залежностей.** Списки малі (гурти — десятки, альбоми вибраних гуртів — до ~60), потрібні мініатюри, секції за гуртами, пошук, мульти- й одиночний режими, а також нестандартна стратегія застосування (за закриттям). У проєкті вже є схожі патерни: `ThemeSwitcher` (roving-клавіатура), `MenuDisclosure` (закриття поза / Escape). Логіку клавіатури винесемо в чисті функції, які покриваються Vitest без DOM (у проєкті немає jsdom / testing-library).
- Альтернатива — **Headless UI** (`@headlessui/react`, Context7: `Listbox` має `multiple` і `anchor`; `Combobox` має `multiple` з фільтрацією; `name` рендерить hidden inputs). Мінуси: пошук у списку є лише в `Combobox` (тоді тригер — це поле вводу, а не кнопка), секції й поведінка «застосувати при закритті» все одно пишуться вручну, плюс нова залежність і плаваюче позиціонування. Сильної переваги немає. Radix Select мультиселекту не має.

### 4.2 Файли
- `src/components/ui/select-menu.tsx` (`"use client"`) — компонент.
- `src/components/ui/select-menu-logic.ts` — чисті функції (без React):
  - `moveActive(key, activeIndex, enabledCount)` — ArrowDown/Up (без зациклення, як у WAI-ARIA APG), Home/End, PageUp/PageDown (±10);
  - `typeahead(buffer, labels, fromIndex)` — пошук за префіксом без урахування регістру (`toLocaleLowerCase("uk")`), повтор тієї самої літери циклічно; буфер скидається за 500 мс (таймер у компоненті);
  - `filterOptions(options, query)` — підрядок без урахування регістру, також у `description` (рік);
  - `toggleValue(values, v)`, `sameSelection(a, b)` (як множини);
  - `summaryText(selected, { placeholder, max: 2 })` → «Усі гурти й виконавці» / «IVE» / «IVE, ITZY» / «IVE +2»;
  - `groupOptions(options, sections)` → плоский список із секціями для рендеру й індексації.
- `src/components/ui/popover-position.ts` — чиста `placePopover(triggerRect, viewport, panelHeight, minWidth)` → `{ top, left, width, maxHeight, side: "bottom" | "top" }` (відкриття вгору, якщо внизу не вистачає місця; притискання до країв вікна з відступом 8px).

### 4.3 API (орієнтовно)
```
SelectMenu<multiple>({
  id, name, labelId,                  // id тригера = id поля (pendingFocusId), label через aria-labelledby
  options: SelectOption[],            // { value, label, description?, thumb?: { path, shape: "square"|"round" }, section? }
  sections?: { id, label }[],         // заголовки секцій (гурти) — коли ≥ 2
  multiple: boolean,
  value: string[],                    // для одиночного — масив з 1 елемента
  placeholder,                        // «Усі гурти й виконавці» / «Усі учасниці» / «Усі альбоми»
  disabled?, disabledText?,           // «Спершу оберіть групу»
  searchable?,                        // типово: options.length > 8
  searchPlaceholder?,                 // «Пошук альбому…»
  onCommit(values: string[]),         // мульти: при закритті, якщо змінилося; одиночний: одразу при виборі
  defaultOpen?,                       // для тестів розмітки (SSR)
})
```
- Hidden inputs `<input type="hidden" name={name} value=…>` для кожного **закоміченого** значення. Тоді `filtersFromFormData` і no-JS GET-submit отримують поточний стан.
- Мініатюра опції — `CatalogImage` (`alt=""`, `fallbackLabel`, 24px, `rounded-photo` / `rounded-full`), як `StatThumb`. Клієнтське використання `CatalogImage` безпечне: `lib/catalog/images` не `server-only`, `NEXT_PUBLIC_SUPABASE_URL` вшивається в бандл.

### 4.4 Доступність (WAI-ARIA APG: Select-Only Combobox / Listbox)
- **Тригер** `<button type="button" id role="combobox">` з `aria-haspopup="listbox"`, `aria-expanded`, `aria-controls={listboxId}`, `aria-labelledby="<labelId> <id>"` (назва = «Гурт / виконавець, IVE, ITZY»). Видимий текст — `summaryText` + `ChevronDown` (`aria-hidden`). `disabled` — нативний.
- **Список** `<ul role="listbox" id aria-labelledby={labelId}>` + `aria-multiselectable="true"` у мульти. Опції — `<li role="option" id aria-selected>`. У мульти видимий «чекбокс» декоративний (`aria-hidden`), стан передає `aria-selected`. Секції — `<li role="presentation">` → `<ul role="group" aria-labelledby={headerId}>`.
- **Фокус:** DOM-фокус лишається на одному елементі: на полі пошуку (якщо `searchable`) або на самому `listbox` (`tabIndex=0`). Активна опція — через `aria-activedescendant`, прокрутка `scrollIntoView({ block: "nearest" })`. Поле пошуку: `role="combobox"`, `aria-autocomplete="list"`, `aria-controls`, `aria-activedescendant`, без `name` (не потрапляє у форму).
- **Клавіатура:**
  - тригер: Enter / Space / ArrowDown — відкрити, активна перша вибрана (або перша); ArrowUp — відкрити, активна остання;
  - у списку: ArrowUp/Down, Home/End, PageUp/PageDown; **Space** — перемкнути (мульти) / вибрати й закрити (одиночний); **Enter** — те саме, що Space в одиночному; у мульти Enter перемикає, а Ctrl/Cmd+Enter або «Готово» закриває. Enter у полі пошуку **не сабмітить форму** (`preventDefault`);
  - **Escape** — закрити, фокус на тригер (мульти: вибір застосовується, бо перемикається «наживо»; див. §5);
  - **Tab** — закрити (застосувати) і пустити фокус далі;
  - typeahead — лише без поля пошуку (у сортуванні й коротких списках). З полем пошуку набір тексту фільтрує список, ArrowDown переходить по відфільтрованих.
- **Миша / дотик:** клік по опції перемикає; клік поза поповером закриває (через light dismiss `popover="auto"`).
- `aria-busy` на `#collection-results` під час переходу лишається (наявний ефект у обгортці).
- Оголошення кількості: у підвалі поповера `<p aria-live="polite">` «Вибрано: 2» (мульти). Пусто після фільтрації — `role="status"` «Нічого не знайдено».

### 4.5 Поповер і позиціонування
- Панель — `<div popover="auto">` (Popover API, Baseline 2024; у `@types/react` є `popover` і `onToggle`). Вона рендериться в **top layer**, тому її не обрізає `overflow-y-auto` липкого `aside` з етапу G, а z-index не конфліктує з сайдбаром. Light dismiss і Escape дає браузер. Подію закриття слухаємо через `onToggle` (`newState === "closed"`) → commit.
- Відкриття: `showPopover()`, потім `placePopover(...)` → інлайн `position: fixed; top; left; width; max-height` (ширина ≥ ширини тригера, мін. 18rem). Під час відкриття слухаємо `scroll` (capture) і `resize` → перерахунок через rAF. CSS anchor positioning не беремо: підтримка браузерами поки неповна.
- **Мобільний (< md): bottom sheet.** Стилі `max-md:` замість інлайн-позиції: `fixed inset-x-0 bottom-0 top-auto w-full max-h-[75dvh] rounded-t-panel`, внутрішній відступ `pb-[max(1rem,env(safe-area-inset-bottom))]`. Шапка шиту: назва поля + кнопка «Готово». `::backdrop` — `max-md:backdrop:bg-overlay`. Список прокручується сам (`overflow-y-auto overscroll-contain`). Вибір між шитом і поповером — `matchMedia("(min-width: 48rem)")` під час відкриття (для інлайн-позиції), стилі — CSS.
- Вигляд (лише токени): тригер = `selectClasses` + `flex items-center justify-between gap-2 text-left` (з `form-controls.ts` вивести `selectTriggerClasses`); панель `rounded-panel border border-line bg-surface shadow-pop p-1.5` (як `MenuDisclosure`); опція `rounded-control px-2.5 py-1.5 text-sm text-fg`, активна (`data-active`) `bg-surface-2`, вибрана в одиночному — `text-accent-ink` + `Check` праворуч; у мульти квадрат 16px `border-field-border`, вибраний — `bg-accent text-on-accent` + `Check` 12px. Заголовок секції — `text-[12px] font-medium text-subtle`, `sticky top-0 bg-surface`. Підвал (мульти): «Скинути» (ghost, очищає це поле, поповер лишається відкритим) і «Готово» (primary sm, закриває). Пошук зверху — `inputClasses` у компактному розмірі з іконкою `Search`.
- Reduced motion: появу (fade/scale 120 мс) вимикає наявне глобальне правило.

---

## 5. Форма фільтрів: застосування й «Застосувати»

**Рекомендація:**
- **Мультиселект застосовується при закритті поповера** (Готово / Escape / клік поза / Tab), якщо вибір змінився: `router.replace` (як зараз автофільтри; «Назад» не повертає проміжних фільтрів — рішення з HANDOFF §7).
  - Чому не на кожен клік: форма перемонтовується за `key=canonical` після кожної навігації. Поповер закривався б після першої ж галочки, а кожна галочка давала б окремий серверний рендер.
- **Одиночний (сортування)** — одразу при виборі (`replace`), як зараз.
- Теги й «Лише з дублікатами» — одразу (без змін).
- **Кнопку «Застосувати» прибрати.** Пошук застосовується Enter-ом (`push`, як зараз) і очищенням «×» (`replace`, як зараз). Праворуч у полі — іконка-кнопка `Search` (`type="submit"`, `aria-label="Шукати"`) для миші. Без JS форма й далі сабмітиться GET-ом (Enter у пошуку). Індикатор переходу — `aria-busy` і приглушення сітки (наявне), плюс `opacity` на тригері, з якого почався перехід.
- «Скинути фільтри» під формою лишається.

**Логіка в `FilterForm`:**
- `commitField(name, values)`: `fd = new FormData(form)`, `fd.delete(name)`, додати `values`. Для `group` прибрати з `member`/`album` значення, чий `groupId` не в нових гуртах (мапа з опцій). Далі `navigate(filtersFromFormData(fd, { mode }), "replace", triggerId)`. `flushSync` не потрібен.
- `onChange` форми лишається для тегів і `dup`. Гілку `target.name === "group"` прибрати: hidden inputs не генерують `change`.
- `activeCount` (бейдж кнопки «Фільтри · N» на мобільному) = сума довжин масивів + q + dup.
- `pendingFocusId` = `id` тригера. Після перемонтування фокус повертається на тригер (як зараз на `<select>`).

**`ActiveFilterChips`:** чип на кожен вибраний гурт / учасницю / альбом («Група: IVE», «Учасниця: Gaeul», «Альбом: Revive+»). Чип гурту прибирає гурт разом з його учасницями й альбомами (`withoutGroups`); чип учасниці чи альбому — лише своє значення. «Скинути все» — як зараз. Довгі списки чипів не згортаємо (≤ 20 на тип). Окремих чипів під тригерами в бічній панелі **не робимо**: чипи вже є над сіткою, а тригер показує зведення і має «Скинути» у поповері (див. питання 3).

---

## 6. Файли

**Нові:**
- `src/components/ui/select-menu.tsx`
- `src/components/ui/select-menu-logic.ts`
- `src/components/ui/popover-position.ts`
- `src/lib/collection/filter-options.ts`
- тести: `src/components/ui/select-menu-logic.test.ts`, `src/components/ui/popover-position.test.ts`, `src/components/ui/select-menu.test.ts`, `src/lib/collection/filter-options.test.ts`, `src/lib/collection/scope-filters.test.ts`

**Змінити:**
- `src/lib/collection/params.ts` (тип, парсинг, санітизація, href, `withoutGroups`, `collectionGroupHref`)
- `src/lib/collection/query-helpers.ts` (`scopeFilters`)
- `src/lib/collection/queries.ts` (`applyFilters`, `listPage`, `listFacets` без `groupId`, `group_id` у фасетах)
- `src/components/collection/collection-view.tsx`, `collection-filters.tsx`, `active-filter-chips.tsx`
- `src/components/ui/form-controls.ts` (`selectTriggerClasses`)
- `src/components/groups/group-binder-view.tsx`, `src/components/stats/group-stats-view.tsx`, `src/app/(app)/cards/[id]/card-detail-content.tsx`
- тести: `params.test.ts`, `params.edge.test.ts`, `params.catalog*.test.ts`, `params.status.edge.test.ts`, `filter-injection.test.ts`, `collection-markup.test.ts`, за потреби `groups-components.test.ts`
- `docs/design.md` (новий розділ «Етап J»; §6 — рядок `SelectMenu`; §11 — тригер select)
- `docs/feedback-02.md` (J — після перевірки), `HANDOFF.md` (наприкінці)

**Не змінювати:** міграції, `card-form.tsx`, `my-item-panel.tsx`, `add-to-collection.tsx`, редактор темплейтів (якщо користувач не скаже інакше).

---

## 7. Кроки реалізації
1. **Параметри.** `params.ts`: новий тип, `uuidList`, парсинг масивів, санітизація з `group_id`, `buildCollectionHref` (повторювані параметри, сортування, без автоскидання), `withoutGroups`, `collectionGroupHref`, `filtersFromFormData` з `getAll`. Оновити наявні `params*.test.ts` (`groupId` → `groupIds`) і додати нові кейси.
2. **Запити.** `scopeFilters` + тест через `PostgrestClient` (перехоплення URL, як у `filter-injection.test.ts`). `applyFilters` / `listPage` / `listFacets` (усі діти, `group_id`).
3. **Опції.** `filter-options.ts` + тест.
4. **`CollectionView`:** паралельні запити, умовний порядок (з мапами), санітизація, `buildFilterOptions`.
5. **Інші сторінки:** біндер, статистика гурту, сторінка картки → `collectionGroupHref`. Перевірити, що старі URL відкриваються так само.
6. **Логіка компонента:** `select-menu-logic.ts`, `popover-position.ts` + тести.
7. **`SelectMenu`:** розмітка й ARIA, Popover API, позиціонування, bottom sheet, клавіатура, пошук, секції, мініатюри, hidden inputs, `defaultOpen` для тестів. Тест розмітки.
8. **`CollectionFilters`:** три мультиселекти + сортування на `SelectMenu`, `commitField`, прибрати «Застосувати», іконка-кнопка пошуку, `activeCount`. Оновити `collection-markup.test.ts`.
9. **`ActiveFilterChips`:** чипи для масивів, `withoutGroups`.
10. **Документація:** `docs/design.md`.
11. `npm run test`, `npm run lint`, `npm run build`. Перевірка в браузері (нижче). Потім HANDOFF і feedback-02.

---

## 8. Як перевірити

### Тести (Vitest, без DOM — чисті функції й `renderToStaticMarkup`)
- **`params*.test.ts`:**
  - `?group=a` → `groupIds: [a]`;
  - `?group=a&group=b&group=a` → `[a, b]` без дублікатів; верхній регістр → нижній;
  - понад 20 → обрізано;
  - невалідні uuid відкинуто;
  - `member`/`album` без `group` → `[]`;
  - старий одиночний URL `?group=G&member=M&album=A` → масиви з 1 елемента;
  - `buildCollectionHref`: повторювані параметри, кожен тип відсортований, порожні не пишуться, `page` скидається при зміні масиву;
  - round-trip `parse(build(f)) == f`;
  - `filtersFromFormData` з кількома `group`/`member`;
  - `sanitizeCollectionFilters`: учасниця чужого (невибраного) гурту відкидається, невідомий гурт відкидається;
  - `withoutGroups` прибирає гурт з його учасницями/альбомами й лишає чужі;
  - `collectionGroupHref` для `/cards`, `/catalog`, `/u/x/collection` зі `status`/`member`/`album`;
  - `hasActiveFilters`; `resetFilters` зберігає статус.
- **`scope-filters.test.ts`:**
  - лише гурти → один `group_id=in.(…)`;
  - IVE + ITZY + Gaeul(IVE) → `group_id=in.(IVE,ITZY)` і `or=(member_id.in.(Gaeul),group_id.in.(ITZY))`;
  - учасниці в усіх вибраних гуртах → `member_id=in.(…)` без `or`;
  - учасниці + альбоми → два окремі `or=` (AND між ними);
  - учасниця гурту поза `groupIds` ігнорується;
  - у URL лише очікувані ключі (`select`, `owner_id`, `status`, `group_id`, `member_id`/`or`, …), значення — лише uuid;
  - каталожний scope — без `owner_id`/`status`.
- **`filter-injection.test.ts`:** наявні кейси зелені. Новий кейс: nasty-рядки в `group`/`member`/`album` не потрапляють ні в `in`, ні в `or`.
- **`filter-options.test.ts`:**
  - зображення гурту = `pickGroupImage` (соло → фото учасниці; гурт → власна обкладинка має пріоритет);
  - учасниці соло-груп виключено;
  - альбом має `description` = рік або порожньо;
  - порядок альбомів — `compareAlbumsByRelease`, учасниць — за ім'ям;
  - без шляху → `imagePath: null`.
- **`select-menu-logic.test.ts`:**
  - `moveActive`: межі без зациклення, Home/End, PageUp/PageDown;
  - `typeahead`: префікс, кирилиця й латиниця, регістр, повтор літери циклічно;
  - `filterOptions`: підрядок, пошук у `description` (рік);
  - `toggleValue`, `sameSelection` (порядок не важить);
  - `summaryText`: 0 / 1 / 2 / 3+ («IVE +2»).
- **`popover-position.test.ts`:** відкриття вниз; вгору, коли знизу мало місця; притискання до правого/лівого краю; `maxHeight` не більший за доступне місце; ширина ≥ тригера і ≥ мінімуму.
- **`select-menu.test.ts`** (`renderToStaticMarkup`):
  - закритий стан: `button` з `role="combobox"`, `aria-haspopup="listbox"`, `aria-expanded="false"`, `aria-controls`, `aria-labelledby` (label + тригер);
  - hidden inputs на кожне значення; `disabled` + `disabledText`;
  - `defaultOpen`: `role="listbox"`, `aria-multiselectable="true"` лише в мульти; `aria-selected` на вибраних; секції `role="group"` з `aria-labelledby`; поле пошуку, коли опцій > 8, і без нього, коли ≤ 8;
  - мініатюри: `alt=""` / `aria-hidden`;
  - підвал «Скинути» / «Готово» лише в мульти;
  - поповер має атрибут `popover="auto"`.
- **`collection-markup.test.ts`:**
  - замість `<select>` перевіряти тригери `id="f-group|f-member|f-album|f-sort"` з `role="combobox"` і `for`/`aria-labelledby`;
  - hidden `name="group"` по одному на значення;
  - член/альбом `disabled` без гуртів; при вибраному гурті — активні;
  - кнопки «Застосувати» немає, є `aria-label="Шукати"`;
  - у каталозі немає `qty` (в опціях сортування) і `dup`;
  - sticky-класи `aside` з G без змін;
  - `ActiveFilterChips`: чип гурту прибирає і його учасниць, чип учасниці лишає гурт, кілька `group=` у href.
- `no-raw-colors.test.ts`, `contrast.test.ts`, `ui-tokens.test.ts` зелені.

### У браузері (`npm run dev`, Chrome користувача, обидві теми)
1. **`/cards`:**
   - тригер «Гурт / виконавець» виглядає як поле (рамка, шеврон);
   - клік → поповер під тригером поверх сітки, не обрізаний липкою панеллю навіть після прокрутки сторінки;
   - мініатюри гуртів як на «Мої гурти».
2. **Мультиселект гуртів:**
   - вибрати IVE і ITZY: галочки, «Вибрано: 2», сітка поки не змінюється;
   - «Готово» → URL `?group=…&group=…`, «Знайдено N» = сума, чипи «Група: IVE», «Група: ITZY», фокус на тригері, текст «IVE, ITZY».
3. **Учасниці:**
   - список розбитий на секції IVE / ITZY з фото;
   - вибрати Gaeul → картки IVE лише з Gaeul **і всі ITZY**;
   - чип «Група: IVE» прибирає IVE разом із Gaeul.
4. **Альбоми:**
   - обкладинки й роки; пошук «rev» лишає «Revive+»;
   - Enter у пошуку не перезавантажує сторінку;
   - «Нічого не знайдено» при порожньому результаті.
5. **Клавіатура** (без миші):
   - Tab на тригер → Enter відкриває, стрілки рухають підсвітку, Space перемикає;
   - Home/End працюють; у сортуванні typeahead («с» → «Спочатку старі»);
   - Escape закриває й застосовує, фокус на тригері; Tab з відкритого списку закриває;
   - DevTools → Accessibility: роль combobox, expanded, listbox multiselectable, option selected.
6. **Сортування:** вибір одразу застосовується й закриває поповер; `replace` (кнопка «Назад» не повертає попереднє сортування).
7. **Пошук:** Enter і іконка застосовують, «×» очищає. Кнопки «Застосувати» немає.
8. **Старі посилання:**
   - «Переглянути в колекції» з біндера гурту (з учасницею/альбомом), «Wishlist цього гурту», «Переглянути в каталозі», з діаграм гурту, з картки (назва гурту) — фільтр вибраний коректно;
   - вручну `/cards?group=<id>` і `/cards?group=<id>&member=<id>` працюють як раніше.
9. **`/catalog` і `/u/stromz12345/collection`:** те саме; у каталозі немає дублікатів і сортування за кількістю.
10. **Мобільний** (DevTools 375/390):
    - «Фільтри · N» розгортає панель, тригер відкриває bottom sheet знизу на всю ширину із затемненням і «Готово»;
    - список прокручується, нижня навігація не перекриває кнопки;
    - темна тема: контраст опцій, рамки мініатюр.
11. **Продуктивність:** у Network один запит сторінки на закриття поповера, а не на кожну галочку.

---

## Питання до користувача
1. **Які фільтри мультиселектні і як вони поєднуються?** (а) Гурт, учасниця й альбом — усі мульти; учасниці/альбоми уточнюють лише свій гурт (IVE+Gaeul і ITZY → Gaeul з IVE плюс увесь ITZY). (б) Те саме, але строгий AND (IVE+ITZY+Gaeul → лише Gaeul). (в) Мульти лише гурт; учасниця й альбом одиночні. **Рекомендація: (а)** — найближче до того, як люди думають про «кілька гуртів», і без сюрпризів, коли вибраний гурт мовчки зникає.
2. **Учасниці й альбоми без вибраного гурту?** (А) Як зараз: «Спершу оберіть групу». При кількох гуртах список розбитий на секції за гуртом. (Б) Доступні завжди: усі учасниці/альбоми колекції, згруповані за гуртом, з пошуком; вибір учасниці автоматично додає її гурт. **Рекомендація: (А)** — короткі списки й зрозуміла послідовність. Дані для (Б) все одно будуть, тож її можна ввімкнути пізніше без змін у запитах.
3. **Коли застосовуються фільтри і чи лишається «Застосувати»?** Рекомендація:
   - мультиселект застосовується при закритті списку (Готово / Escape / клік поза ним), а не на кожну галочку;
   - сортування, теги й «дублікати» — одразу;
   - кнопку «Застосувати» прибираємо: пошук — Enter або іконка лупи;
   - вибране видно в тексті тригера («IVE, ITZY» / «IVE +2») і чипами з «×» над сіткою; окремих чипів під кожним тригером у бічній панелі не робимо.

   Альтернатива: застосовувати на кожну галочку (поповер лишається відкритим, але кожен клік — перезавантаження сітки).
4. **Обсяг:** міняти select-и лише у фільтрах колекції / каталогу / колекції друга, чи одразу й у формі `/add` (гурт, учасниця, альбом), на сторінці картки (статус) і в редакторі темплейтів? **Рекомендація: лише фільтри зараз.** Компонент універсальний, тож форми переведемо окремим невеликим етапом, коли переконаємося, що він добре працює на телефоні.

## Рішення користувача (2026-12-04)
1. Гурт, учасниця, альбом — усі мульти; учасниці/альбоми уточнюють лише свій гурт (IVE + ITZY + Gaeul → Gaeul з IVE + увесь ITZY).
2. Без вибраного гурту — «Спершу оберіть групу» (варіант А); при кількох гуртах — секції за гуртом.
3. Застосування без кнопки: мультиселект — при закритті списку; сортування, теги, дублікати — одразу; пошук — Enter/лупа. «Застосувати» прибрати.
4. Обсяг — лише фільтри (колекція, каталог, колекція друга). Інші select-и — пізніше.

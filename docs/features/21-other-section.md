# 21 — Неальбомні картки «Інше» + фільтр тегів на сторінці гурту (фідбек №4)

Джерело: `docs/feedback-04.md` (рішення користувача остаточні). Нюанси — `HANDOFF.md` §5.

## 1. Мета

Картки, що не належать до альбомів (Season's Greetings, концерти, фанміти, журнали, DVD, мерч…), — це звичайні картки з `album_id null`. Скрізь в інтерфейсі вони називаються **«Інше»**: явний перший пункт у формі, перша секція в біндері гурту, окремий шматок у діаграмі альбомів. Розподіл усередині — тегами: на сторінці гурту з'являється фільтр за тегами, а ліміт довжини тегу зростає з 30 до 60 символів.

## 2. Рішення, прийняті в плані (без перепитування)

| Питання | Рішення |
|---|---|
| Нові сутності / поле «тип картки» | Немає (рішення 1). «Інше» = `album_id is null`. Міграції даних немає (рішення 7). |
| Значення «Інше» у формі | `<option value="">Інше</option>` — перший пункт, як і зараз «— без альбому —» (просто перейменування й підказка). Сервер/валідація/RPC без змін (`''` → `null`). Окремого плейсхолдера «Оберіть альбом» не робимо: альбом необов'язковий, «Інше» — правильне значення за замовчуванням. |
| Панель «Уже є в каталозі» при «Інше» | Без змін: порожній `albumId` = не звужувати за альбомом (`matchFilters`). Це ще й стан «альбом не вибрано», тож звуження до `album_id is null` сховало б усі альбомні збіги на старті. Неальбомних карток у гурті мало, вони потраплять у загальний список. |
| `?album=` для «Інше» | Лишаємо наявне значення `none` (`parseGroupPageParams` уже його підтримує; є тести посилань). Нового значення не вводимо — старі посилання не ламаються. |
| Порядок у біндері й правому списку | «Інше» — **перша** секція й перший пункт після «Усі альбоми», далі альбоми від нових до старих. Показуємо лише коли такі картки є (як зараз). |
| Лічильник «Інше» | Як в альбомів: `have` + « +N в дорозі» у правому списку; у шапці секції «N карток · M в дорозі». Нічого нового — код уже рахує `countStatuses`. |
| Порядок у діаграмах | Шматок «Інше» лишається в кінці (після «Решта альбомів»), як зараз «Без альбому»: діаграма сортується за розміром, спецшматки — наприкінці. Рахунок карток не змінюється. |
| «Інші» → «Решта альбомів» | Лише для **діаграм альбомів** (дефолтний `otherLabel` у `bucketSlices`): `Решта альбомів (k)`. «Інші (k учасниць)» і «Інші (k груп)» не чіпаємо — там немає конфлікту з «Інше». |
| Фільтр тегів: семантика | «Будь-який із вибраних» (як у колекції, `overlaps`), кілька тегів, URL `?tag=<uuid>` (повторюваний, як у колекції). Комбінується з учасницею та альбомом через AND. |
| Фільтр тегів: які чипи | Лише теги, що є в картках гурту цього власника (have + shipping, як і весь біндер). Чипи з'являються, лише якщо хоч один такий тег є. |
| Лічильник на чипі тегу | `have` серед карток, відфільтрованих за **учасницею й альбомом** (без урахування самих тегів — бо семантика «будь-який»). Тег з 0 за поточним фільтром — приглушений (`opacity-50`), але клікабельний (як альбоми в панелі). |
| Лічильники правого списку альбомів | Тепер рахуються з карток, відфільтрованих за учасницею **і тегами** (альбоми самі — зі всіх карток гурту, як зараз). |
| Лічильники чипів учасниць | Без змін (з усіх карток гурту) — відоме дрібне обмеження з рев'ю D, не розширюємо обсяг. |
| Юніт-картки | Тег — властивість картки: юніт з тегом рахується в чипі тегу **один раз**; при вибраній учасниці юніт потрапляє в її вибірку (як зараз `filterByMember`). |
| Колекція/каталог: фільтр «Інше» за альбомом | У цьому етапі **не додаємо** (мультигурт + `album_id is null` у `or=` — окрема складність). Посилання «Переглянути в колекції» з біндера при `album=none` і далі відкидає альбом, але тепер **переносить теги**. Див. відкрите питання 1. |
| Темплейти («Заповнити з альбому», «Розділ на кожен альбом») | Не змінюємо: темплейт-розділ прив'язаний до альбому; неальбомні картки додаються в розділ вручну через пошук карток. |
| Сторінка картки | Рядок «Альбом» для `album null`: «—» → «Інше». |
| Мітки на плитках карток | Без змін (під карткою для `album_title null` нічого не пишемо — «Інше» під кожною плиткою було б шумом). |
| Довгі теги (до 60) | `ChoiceChip` уже має `truncate` + `title`. Додаємо обрізання в нових чипах тегів гурту, у `Badge` тегів на сторінці картки; чипи активних фільтрів уже мають `max-w-[16rem] truncate`. |

## 3. Зміни в базі

Одна міграція, **нових таблиць немає** → `revoke/grant` не потрібні (`alter table … add/drop constraint` не змінює привілеї). Міграція сумісна і зі старим, і з новим кодом → застосувати **до пушу** (новий код дозволяє 31–60 символів, і без міграції БД відхилить такі теги з 23514). Етапу «прибирання» немає.

### `supabase/migrations/20261220000000_tag_length.sql`
Ідемпотентна:
1. `do $$ … $$`: знайти всі check-констрейнти `public.tags`, у визначенні яких є `char_length(name)` (`pg_constraint` where `conrelid = 'public.tags'::regclass and contype = 'c' and pg_get_constraintdef(oid) ilike '%char_length(name)%'`), і `alter table public.tags drop constraint %I` для кожного. (Початковий check був inline без імені — авто-ім'я, найімовірніше, `tags_name_check`, але покладатися на це не варто.)
2. `alter table public.tags drop constraint if exists tags_name_check;`
3. `alter table public.tags add constraint tags_name_check check (name = btrim(name) and char_length(name) between 1 and 60);`
4. Коментар-шапка: що міняємо, що права не чіпаються, порядок застосування (до пушу).

Усі наявні теги ≤ 30 → `add constraint` пройде валідацію. Таблиця крихітна — блокування миттєве. Унікальний індекс `tags_name_lower_key` не змінюється.

### Перевірка після застосування (одним запитом у SQL Editor)
`select json_build_object(...)` з:
- `pg_get_constraintdef` усіх check-ів `public.tags` (рівно один із `char_length(name)`, з `60`);
- `has_table_privilege('authenticated','public.tags','INSERT'/'UPDATE'/'DELETE'/'SELECT')` — як і до міграції; `has_table_privilege('authenticated','public.tags','TRUNCATE')` = false; `has_table_privilege('anon','public.tags','SELECT')` = false; `has_column_privilege('authenticated','public.tags','is_system','INSERT')` = false;
- кількість тегів до/після (має збігтися).
Поведінку (61 символ відхиляється, 60 — ні) перевірити в `do $$ … raise exception 'REPORT …' $$` (усе відкочується), як у §5 п. 10 HANDOFF.

## 4. Файли

### Створити
- `supabase/migrations/20261220000000_tag_length.sql` — див. §3.
- `src/lib/groups/tag-filter.ts` *(або в `binder.ts`, якщо developer вирішить, що так читабельніше)* — чиста логіка тегів біндера: `filterByTags`, `buildTagChips`, `toggleTag` (див. §5 крок 4).
- `src/lib/groups/tag-filter.test.ts` — юніт-тести.
- `src/components/groups/tag-chips.tsx` — серверний компонент чипів тегів (за зразком `member-chips.tsx`).
- `src/lib/catalog/tag-length.migration.test.ts` — статичний тест тексту міграції (як `profile-rework.migration.edge.test.ts`).

### Змінити
- `src/lib/catalog/display.ts` — `export const NO_ALBUM_LABEL = "Інше";` (спільна константа для форми, біндера, сторінки картки, діаграм).
- `src/lib/stats/slices.ts` — `NO_ALBUM_LABEL` береться з `display.ts` (ре-експорт, щоб не ламати імпорти); дефолтний `otherLabel` → `` `Решта альбомів (${k})` ``; оновити JSDoc-коментарі («Без альбому» → «Інше», «Інші» → «Решта альбомів»).
- `src/lib/stats/palette.ts` — лише коментарі.
- `src/app/(app)/cards/card-form.tsx` — опція альбому + підказка (крок 2).
- `src/app/(app)/cards/[id]/card-detail-content.tsx` — «—» → `NO_ALBUM_LABEL`; `Badge` тегів: `max-w-full` + внутрішній `<span className="truncate">` + `title`.
- `src/lib/types/card.ts` — `GroupCard = CardListItem & { album_id: string | null; tag_ids: string[] }`.
- `src/lib/collection/queries.ts` — `listGroupCollectionCards`: select `${COLUMNS}, album_id, tag_ids`; `CollectionRow.tag_ids?: unknown`; мапінг у `string[]` (лише рядки-uuid, інакше `[]`).
- `src/lib/groups/binder.ts` — «Інше» першим у `buildAlbumSections`/`buildAlbumPanel`; `GroupPageParams.tagIds`; парсинг/санітизація `tag`; оновити JSDoc.
- `src/lib/friends/links.ts` — `groupHref(..., { memberId, albumId, tagIds })` (теги відсортовані, повторювані `tag=`).
- `src/lib/collection/params.ts` — `collectionGroupHref(..., { tagIds })`.
- `src/components/groups/group-binder-view.tsx` — завантаження тегів, пайплайн фільтрів, `TagChips`, проброс `tagIds` у всі посилання, порожні стани.
- `src/components/groups/album-panel.tsx` — «Інше» замість «Без альбому», іконка `Shapes` (lucide, є в `node_modules`) замість «∅», проп `tagIds` для посилань.
- `src/components/groups/album-section.tsx` — заголовок/aria-label `NO_ALBUM_LABEL`; для «Інше» — така сама іконка-плитка `Shapes` 48/96px замість обкладинки (щоб секції мали однаковий ритм).
- `src/components/groups/member-chips.tsx` — проп `tagIds` (посилання зберігають теги).
- `src/components/stats/stat-thumb.tsx` — для `kind === "none"` у діаграмі альбомів (`shape="square"`) іконка `Shapes` замість `Disc3` (учасниці — `UsersRound` без змін). *Необов'язково, але узгоджує вигляд з біндером.*
- `src/components/profile/profile-summary-strip.tsx` — лише коментар.
- `src/lib/catalog/validation.ts` — `export const TAG_NAME_MAX = 60;` `validateTagName` використовує його.
- `src/app/(app)/add/catalog/create-form.tsx`, `src/app/(app)/add/catalog/item-row.tsx` — `maxLength` для тегу = `TAG_NAME_MAX`.
- Тести (див. §6): `binder.test.ts`, `binder.edge.test.ts`, `binder.units.test.ts`, `slices.test.ts`, `slices.extra.test.ts`, `slices.edge.test.ts`, `stats-breakdown.test.ts`, `thumbs*.test.ts` (лише якщо перевіряють текст), `validation.test.ts`, `links.test.ts`/`links.edge.test.ts`, `create-form.test.ts`/`item-row.test.ts` (якщо перевіряють 30).

## 5. Кроки реалізації

### Крок 1. Константи й тексти
1. `display.ts`: `NO_ALBUM_LABEL = "Інше"`.
2. `slices.ts`: `export { NO_ALBUM_LABEL } from "@/lib/catalog/display"` (або імпорт + ре-експорт), прибрати локальну константу; дефолтний `otherLabel = (k) => \`Решта альбомів (${k})\``. `ALBUM_FORMS` лишається (використовується деінде — перевірити grep; якщо ні, не видаляти без потреби).
3. Перевірити grep-ом, що в `src/` (не тести) не лишилося «Без альбому»/«без альбому» (окрім коментарів, які теж оновити).

### Крок 2. Форма `/add` і редагування (`card-form.tsx`)
1. Опція: `<option value="">{NO_ALBUM_LABEL}</option>` — першою; далі альбоми групи (можна обгорнути в `<optgroup label="Альбоми">` для візуального відокремлення — нативний select, працює всюди).
2. Під select, коли `groupId` вибрано: підказка `hintClasses` — «Інше — картки не з альбомів: Season's Greetings, концерти, фанміти, журнали… Розподіляйте тегами.» (коротко, щоб не розтягувати колонку `sm:grid-cols-3`; при потребі — `title`/коротший текст «Не з альбому — розподіл тегами»). Підказка «Спершу оберіть групу» лишається для `!groupId`.
3. Нічого не міняємо в `validation`, `actions`, `useCatalogMatches`, `matchFilters` (рішення §2). `matchesSummary`: `albumTitle` для «Інше» лишається `undefined` (підпис панелі — лише гурт/учасниця).
4. Редагування: той самий компонент — картка з `album_id null` показує «Інше» автоматично.

### Крок 3. Біндер: «Інше» першим (`binder.ts`, компоненти)
1. `buildAlbumSections`: секцію `key: "none"` **unshift** (на початок), а не push. JSDoc: «“Інше” завжди перша».
2. `buildAlbumPanel`: так само на початок (лише якщо `allCards.some(!album_id)`), `dimmed` за відфільтрованими.
3. `album-panel.tsx`: текст `NO_ALBUM_LABEL`, іконка `Shapes` (`aria-hidden`, `size={20} strokeWidth={1.75}`) у плитці `size-12 rounded-photo bg-surface-2 text-subtle`. Рядок лічильника — як зараз (`have` + ` +N в дорозі`).
4. `album-section.tsx`: `NO_ALBUM_LABEL` у `aria-label` і `h2`; плитка з іконкою `Shapes` замість обкладинки (розмір `size-12`/`size-24` за `large`). Сітка — одна (`CollectionGrid`), без розбиття за тегами (рішення 4).
5. Порожній стан при `album=none` і учасниці без «Інше»: текст «У цьому альбомі немає карток X» → для `none` — «В «Інше» немає карток X» (узгодити відмінювання: «У розділі «Інше» немає карток X»).

### Крок 4. Фільтр тегів (логіка)
У `src/lib/groups/tag-filter.ts` (чисті функції, без Supabase):
1. `filterByTags(cards: GroupCard[], tagIds: readonly string[]): GroupCard[]` — порожній список → усі; інакше картки, у яких `tag_ids` перетинається з `tagIds` («будь-який»).
2. `buildTagChips(allCards, countCards, tags: {id, name, is_system}[]) => TagChip[]`, де `TagChip = { id, name, have, dimmed }`:
   - множина тегів — з `allCards` (have + shipping); теги без назви (видалені/невідомі) — пропустити;
   - `have` — кількість карток зі статусом `have` у `countCards` з цим тегом (юніт — один раз);
   - `dimmed = have === 0 && shipping-у теж 0` у `countCards` (тобто тег не дасть жодної картки за поточним фільтром);
   - порядок: `is_system` desc, далі `name.localeCompare(…, "uk")`, далі id (як у формі картки).
3. `toggleTag(tagIds, id)` — додає/прибирає, повертає відсортований масив (стабільні URL).
4. У `binder.ts`:
   - `GroupPageParams = { memberId; albumId; tagIds: string[] }`;
   - `parseGroupPageParams`: `tag` — усі значення, лише валідні uuid (нижній регістр), без дублікатів, не більше `MAX_TAG_FILTERS` (20, з `collection/params.ts`). Перевикористати логіку `uuidList` — винести її з `params.ts` у експортовану функцію (`parseUuidList`) і вживати в обох місцях, а не дублювати;
   - `sanitizeGroupPageParams`: `known.tagIds: ReadonlySet<string>` — лишаються лише теги, що є в картках гурту.
5. Чому не `scopeFilters`/`overlaps("tag_ids")` з колекції: біндер уже вантажить усі картки гурту одним запитом (≤ 1000) і фільтрує учасницю в JS (`filterByMember`) — фільтр тегів так само в JS, бо потрібні лічильники для кожного тегу й альбому. Семантика та сама, що в `applyFilters` (`overlaps` = «будь-який»), URL-параметр той самий (`tag`), ліміт той самий (`MAX_TAG_FILTERS`).

### Крок 5. Дані для тегів
1. `types/card.ts`: `GroupCard.tag_ids: string[]`.
2. `queries.ts` → `listGroupCollectionCards`: додати `tag_ids` у select (колонка вже є у view `collection_cards`, див. міграцію `…17_unit_cards.sql` — `array(select ct.tag_id …) as tag_ids`); мапінг `Array.isArray(r.tag_ids) ? r.tag_ids.filter(isString) : []`.
3. Назви тегів: `listTags()` з `lib/catalog/queries.ts` (React `cache`, маленька таблиця) — додати в наявний `Promise.all` у `GroupBinderView`. `connection()` не потрібен: до цього `GroupContent` уже виконав `await params` і `resolveGroupsOwner` (звернення до Supabase), тобто рендер уже динамічний; новий запит іде в тому самому `Promise.all`, що й інші. Якщо dev покаже `blocking-prerender-current-time` — додати `await connection()` на початку `GroupBinderView` (HANDOFF §5 п. 2).
4. Помилка `listTags` повертає `[]` (не кидає) → чипи тегів просто не показуються, біндер працює.

### Крок 6. `GroupBinderView` — пайплайн і розмітка
1. Санітизація з `tagIds`: `known.tagIds = new Set(all.flatMap(c => c.tag_ids))`.
2. Пайплайн:
   - `byMember = filterByMember(all, memberId)`;
   - `filtered = filterByTags(byMember, tagIds)`;
   - `panel = buildAlbumPanel(all, filtered, albumMeta)`; `totalHave = countStatuses(filtered).have`;
   - `sections = buildAlbumSections(filtered, albumMeta).filter(albumId)`;
   - тег-чипи: `countCards = albumId === null ? byMember : byMember.filter(c => albumId === "none" ? !c.album_id : c.album_id === albumId)`; `tagChips = buildTagChips(all, countCards, tags)`.
3. Розмітка: `<TagChips>` одразу під `<MemberChips>` (для соло — одразу під посиланнями, бо чипів учасниць немає). Обидва в `space-y-6` контейнері; між учасницями й тегами менший відступ — обгорнути обидва в `div.space-y-3`.
4. Посилання зберігають усі три фільтри:
   - `MemberChips`: `groupHref(..., { memberId, albumId, tagIds })`; «Усі» — `{ albumId, tagIds }`;
   - `AlbumPanel`: `{ memberId, albumId: p.key, tagIds }`; «Усі альбоми» — `{ memberId, tagIds }`;
   - стрілка «Усі альбоми» над секціями — `{ memberId, tagIds }`;
   - `TagChips`: кожен чип — `{ memberId, albumId, tagIds: toggleTag(tagIds, chip.id) }`; чип «Усі теги» (перший, `selected` коли `tagIds.length === 0`) — `{ memberId, albumId }`.
   - `scroll={false}` на всіх чипах (як у `MemberChips`).
5. «Переглянути в колекції»: `collectionGroupHref(collectionBase, group.id, { memberId, albumId: albumId !== "none" ? albumId : null, tagIds })` — колекція вже вміє `?tag=` («будь-який»).
6. Порожні стани (секцій 0):
   - є вибрані теги → заголовок «Немає карток з вибраними тегами» (+ « у цьому альбомі» / « у розділі «Інше»», + ім'я учасниці, якщо вибрано), дія «Скинути теги» → `groupHref(..., { memberId, albumId })`;
   - інакше — наявний стан (з виправленим текстом для `none`, крок 3.5).

### Крок 7. `TagChips` (`src/components/groups/tag-chips.tsx`)
- За зразком `member-chips.tsx`: `<nav aria-label="Теги">`, `ul` з тим самим `-m-1.5 … overflow-x-auto p-1.5 sm:flex-wrap sm:overflow-visible`.
- Перший чип «Усі теги» (без лічильника), далі теги: `Chip href scroll={false} selected={tagIds.includes(id)} count={have} countLabel={\`${have} ${plural(have, CARD_FORMS)}\`}`, клас `h-9 text-sm` (як учасниці), `dimmed` → `opacity-50`.
- Довгий тег: дитина `<span className="max-w-[14rem] truncate" title={name}>{name}</span>` (до 60 символів; на мобільному в горизонтальному скролі `whitespace-nowrap` + обрізання — не ламає рядок).
- Мультивибір через посилання: `aria-current="page"` у `Chip` для вибраних — для кількох вибраних це некоректна семантика. Додати до `Chip` проп для посилань-перемикачів, наприклад `pressed?: boolean` → не виставляти `aria-current`, а давати в `aria-label` / `sr-only` «, вибрано». Найпростіше: у `TagChips` передавати `active={selected}` і `selected={false}` (візуальний акцент без `aria-current`) + `<span className="sr-only">, вибрано</span>`. Developer обирає мінімальний варіант без зміни поведінки наявних чипів.
- Підпис групи для скрінрідера: перед списком `<span className="sr-only">Фільтр за тегами, будь-який із вибраних</span>` або `aria-label="Теги (будь-який із вибраних)"` на `nav`.
- Лише токени дизайну (`no-raw-colors.test.ts`), класи через `cn()`.

### Крок 8. Статистика й інші тексти
1. Після кроку 1 діаграми альбомів (`group-stats-view.tsx`, `profile-view.tsx` у режимі гурту) автоматично показують «Інше» і «Решта альбомів (k)». Профіль «Усі групи» (`Інші (k груп)`) і учасниці (`Інші (k учасниць)`) — без змін.
2. `stat-thumb.tsx`: іконка `Shapes` для `none` в альбомній розбивці (крок необов'язковий, див. §4).
3. Рахунок карток і відсотки не змінюються (лише підписи) — тести на числа лишаються як є.

### Крок 9. Ліміт тегу 60
1. `validation.ts`: `TAG_NAME_MAX = 60`; `validateTagName` → `validateName(value, TAG_NAME_MAX, "Назва тегу")`.
2. `create-form.tsx`: `kind === "tag" ? TAG_NAME_MAX : …`; `item-row.tsx`: так само.
3. Довгі теги у верстці:
   - форма картки, фільтри колекції — `ChoiceChip` уже `truncate` + `title` (перевірити, що контейнер `flex-wrap` не розтягує сторінку: у `ChoiceChip` є `max-w-full`);
   - чипи активних фільтрів — уже `max-w-[16rem] truncate`; додати `title={c.label}` на внутрішній span;
   - сторінка картки — `Badge` у `li.max-w-full`, внутрішній `span.truncate` + `title`;
   - `/add/catalog` список тегів — `break-words` (перенесення ок);
   - нові чипи біндера — крок 7.
4. Міграція §3 — **застосувати до пушу**.

### Крок 10. Перевірки якості
`npm run test`, `npm run lint`, `npm run build` — зелені.

## 6. Тести (Vitest)

### Оновити наявні
- `src/lib/groups/binder.test.ts`, `binder.edge.test.ts`: очікування порядку — `none` тепер **перша** в `buildAlbumSections` і `buildAlbumPanel` («порядок: “Інше” першою, далі нові -> старі»; «альбом без метаданих — перед … » → після «Інше»; «“Інше” перша навіть коли альбоми без року/дати»). Назви тестів «Без альбому» → «Інше». Фабрики `GroupCard` — додати `tag_ids: []` (і в `binder.units.test.ts`).
- Нові кейси в `binder*.test.ts`: `parseGroupPageParams` з `tag` (масив, невалідні, дублікати, регістр, ліміт 20); `sanitizeGroupPageParams` відкидає теги, яких немає в картках; `album=none` разом з тегами.
- `src/lib/stats/slices.test.ts`, `slices.extra.test.ts`, `slices.edge.test.ts`: «Інші (N альбомів)» → «Решта альбомів (N)»; `label: "Без альбому"` → `NO_ALBUM_LABEL`/«Інше»; кейси для учасниць/груп («Інші (3 учасниці)», «Інші (3 групи)») — **без змін**. Числа не міняються.
- `stats-breakdown.test.ts`, `thumbs.test.ts`, `thumbs.edge.test.ts` — лише тексти/назви тестів, якщо вони перевіряють підпис.
- `src/lib/catalog/validation.test.ts`: «тег: 60 ок, 61 помилка» (і кейс з кирилицею/емодзі на межі 60, бо рахуємо code points), таблиця `["тег", validateTagName, 60]`.
- `create-form.test.ts` / `item-row.test.ts` — якщо перевіряють `maxLength` 30.
- `src/lib/friends/links.test.ts`, `links.edge.test.ts`: `groupHref` з `tagIds` (сортування, повторювані `tag=`, порожній масив не дає параметра, порядок параметрів `member&album&tag`); наявні кейси з `album=none` лишаються.
- `collectionGroupHref` з `tagIds` (тест у `params*.test.ts`).

### Нові
- `src/lib/groups/tag-filter.test.ts`:
  - `filterByTags`: `[]` → усі; один тег; два теги = «будь-який» (картка з одним з них проходить); картка без тегів не проходить; юніт-картка з тегом проходить один раз.
  - `buildTagChips`: лише теги з карток гурту; `have` рахує лише `have`; shipping-only тег — `have: 0`, не `dimmed`; тег, що не трапляється в `countCards`, — `dimmed`; невідомий id (немає в `tags`) пропускається; порядок system → uk-алфавіт → id; юніт з тегом рахується 1 раз.
  - `toggleTag`: додає, прибирає, повертає відсортований масив, не мутує вхід.
  - Комбінація: учасниця + тег + альбом `none` дає очікувані секції й лічильники панелі (через `buildAlbumPanel(all, filterByTags(filterByMember(...)))`).
- `src/lib/catalog/tag-length.migration.test.ts` (статичний аналіз SQL, як `profile-rework.migration.edge.test.ts`): є `drop constraint if exists tags_name_check`, `add constraint tags_name_check check (… char_length(name) between 1 and 60)`, є пошук старих check-ів через `pg_constraint`; **немає** `grant`/`revoke`/`create table`/`truncate`; файл не містить `` ` `` і `${` (вставка через шаблонний рядок, HANDOFF §5 п. 20).
- Компонентний тест `tag-chips` (renderToStaticMarkup, як інші серверні компоненти): «Усі теги» першим, лічильник і `sr-only` підпис, довга назва має `truncate` + `title`, посилання зберігають `member`/`album`.
- Тест `album-panel`/`album-section` (якщо є відповідні тестові файли — розширити; інакше один простий): «Інше» перед першим альбомом, без «Без альбому», лічильник « +N в дорозі».

## 7. Перевірка в браузері

Під логіном у Chrome користувача (HANDOFF §5 п. 14), dev через `preview_start`. Перед перевіркою: створити 2–3 тестові картки без альбому з тегами (у т. ч. юніт і shipping), один тег довжиною 55–60 символів; після перевірки — видалити (або залишити, якщо користувач захоче).

1. **`/add`**: у виборі альбому перший пункт «Інше», підказка під полем; збереження картки з «Інше» → на сторінці картки «Альбом: Інше». Панель «Уже є в каталозі» при «Інше» показує збіги гурту/учасниці (без звуження за альбомом). Редагування картки з `album null` показує «Інше»; переключення на альбом і назад працює.
2. **`/groups/<id>`**: «Інше» — перша секція в біндері (з іконкою, лічильником і «· N в дорозі») і перший пункт правого списку після «Усі альбоми» (з « +N в дорозі»). Клік → `?album=none`, лише сітка «Інше».
3. **Фільтр тегів**: чипи під учасницями з лічильниками; вибір 1, потім 2 тегів («будь-який» — карток більше або стільки ж); комбінація з учасницею й альбомом; лічильники правого списку змінюються з тегами; теги з 0 приглушені; «Усі теги» скидає; порожній стан «Немає карток з вибраними тегами» + «Скинути теги»; «Переглянути в колекції» переносить теги. URL копіюється й відкривається в новій вкладці з тим самим станом.
4. **`/u/<друг>/groups/<id>`**: те саме, посилання лишаються в просторі друга.
5. **Соло-виконавець**: чипів учасниць немає, чипи тегів є.
6. **Статистика** `/groups/<id>/stats` і профіль із вибраним гуртом: шматок «Інше» (в кінці, сірий), «Решта альбомів (k)» для гурту з > 8 альбомами (якщо такого немає — перевірити тестами); загальна кількість карток не змінилась.
7. **Тег 60 символів**: `/add/catalog` дозволяє ввести 60, не дає 61; у формі картки, фільтрах колекції, чипах активних фільтрів, на сторінці картки, у чипах гурту — обрізання з «…» і повна назва в підказці (`title`); сторінка не має горизонтального скролу.
8. Обидві теми (світла/темна) для нових чипів і плитки «Інше»; ширини ~375 / 768 / 1280 / 1920 (якщо viewport не змінюється — попросити користувача глянути з телефона, HANDOFF §5 п. 11).
9. Dev-індикатор Next без «issues» (особливо `blocking-prerender-current-time` після додавання `listTags`).

## 8. Ризики

- **Порядок деплою:** без міграції новий UI дозволить тег 31–60 символів, а БД відхилить (помилка у формі). Міграцію застосувати до пушу; вона сумісна зі старим кодом.
- **Невідоме ім'я старого check-а:** вирішено пошуком через `pg_constraint`; якщо знайдеться кілька check-ів на `name` — усі видаляються й створюється один.
- **Кольори діаграми:** «Інше» (`COLOR_NONE`) і «Решта альбомів» (`COLOR_OTHER`) — обидва нейтральні, відрізняються лише відтінком; на діаграмі з обома шматками їх можна сплутати. Підписи в легенді рятують; якщо користувачу не сподобається — окреме рішення (див. питання 2).
- **Мультивибір посиланнями:** кожен клік по тегу — навігація (server render). Біндер уже так працює з учасницями/альбомами; `scroll={false}` тримає позицію.
- **Ліміт 1000 карток гурту:** фільтр тегів працює в межах завантажених карток (як і решта біндера; є попередження `truncated`).
- **`aria-current` для кількох вибраних тегів** — не використовувати (крок 7).
- **Тести, що порівнюють рядки «Інші (N альбомів)»**, розкидані по кількох файлах — пропущений файл дасть червоний прогін; developer шукає grep-ом `Інші (` і `Без альбому` у `src/**/*.test.ts`.
- **Context7** у цій сесії не викликався: нових API бібліотек фіча не потребує (Next `Link scroll` — наявний патерн, підтверджено в `node_modules/next/dist/docs/01-app/03-api-reference/02-components/link.md`; іконка `Shapes` є в `node_modules/lucide-react`; Postgres `alter table … drop/add constraint` — стандартний SQL).

## 9. Відкриті питання — вирішено користувачем

1. **«Інше» у фільтрі «Альбом» на `/cards` і `/catalog`:** у цьому етапі НЕ додаємо (буде пізніше). «Переглянути в колекції» з `album=none` лишає весь гурт + переносить теги.
2. **Колір шматка «Інше» в діаграмі:** лишається нейтральним сірим (`COLOR_NONE`).

## 10. Статус реалізації (2026-12-16)

Кроки 1–10 виконано: [x] константи й тексти, [x] форма `/add`, [x] біндер «Інше» першим, [x] логіка фільтра тегів, [x] дані тегів, [x] `GroupBinderView`, [x] `TagChips`, [x] статистика, [x] ліміт тегу 60, [x] тести/lint/build зелені.
Міграцію `20261220000000_tag_length.sql` написано, але НЕ застосовано (застосовує користувач до пушу). Відхилення: тест `album-panel` та `tag-chips` — у `groups-components.test.ts`; `stat-thumb` — іконка `Shapes` для всіх «none» у квадратній розбивці (не лише альбоми); `title` на чипах активних фільтрів колекції додано.

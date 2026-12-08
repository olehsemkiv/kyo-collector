# Етап M — Юніт-картки (фідбек №3, п. 6)

## 1. Мета

Картка каталогу може мати **2+ учасниць одного гурту** (напр. Yuna + Yeji). Підпис «Yuna, Yeji» скрізь, де зараз ім'я учасниці; у статистиці, фільтрах, біндері й пікерах юніт-картка рахується **кожній** своїй учасниці, а загальна кількість карток/копій не подвоюється.

Рішення користувача (схвалені): галочка «Юніт-картка» у формі → поле «Учасниця» стає мультиселектом (мінімум 2, кнопка «Усі учасниці»); без галочки все як зараз; для соло галочки немає.

Залежність: п. 3 фідбеку (права колонка «Уже є в каталозі» в `/add`) переробляє `similar-cards.tsx` на етапі L. Етап M робимо **після L** і правимо вже нову версію компонента.

---

## 2. Модель даних — обраний варіант

### Розглянуті варіанти

| | A. `member_id` лишається, юніт = `member_id null` + рядки в `card_members` (обрано) | B. Усі учасниці (і одиночні) в `card_members`, `cards.member_id` прибрати |
|---|---|---|
| Перенесення даних | немає (нова таблиця порожня) | backfill усіх карток, знімок/звірка, «сумісна → деплой → прибирання» з 2–3 міграцій |
| Соло-тригери (`cards_solo_member`, `groups_solo_after_update`, `groups_solo_before_update`) | без змін | переписати всі (вони пишуть `cards.member_id`) |
| FK restrict при видаленні учасниці, `cards_member_group_fkey`, мапа помилок | без змін + одна нова FK | переносити |
| Старий код у вікні між міграцією і деплоєм | працює без змін: юнітів ще немає, бо створити їх може лише новий UI | ламається, доки не прибрано `member_id` |
| Мінус | два джерела учасниць (`member_id` або `card_members`), тому потрібен інваріант у БД і об'єднання у view | чистіша модель, але найбільший ризик |

**Обрано A.** Мінус «двох джерел» прибираємо так: застосунок **ніколи не читає їх окремо**. Усі view/RPC віддають уніфіковані колонки `member_ids` / `members` / `member_names`, зібрані з обох джерел, а коректність комбінацій гарантує тригер-інваріант у БД.

### Інваріант (у БД)

Для кожної картки стан рівно один із трьох:
- **уся група**: `member_id is null`, 0 рядків `card_members`;
- **одна учасниця** (або соло): `member_id is not null`, 0 рядків;
- **юніт**: `member_id is null`, від 2 до 20 рядків, гурт `kind = 'group'`.

### Таблиця `public.card_members`

- Колонки: `card_id uuid not null`, `member_id uuid not null`, `group_id uuid not null`, `created_at timestamptz default now()`; PK `(card_id, member_id)`.
- «Учасниця з того самого гурту, що й картка» гарантуємо **декларативно, складеними FK** (той самий прийом, що й `cards_member_group_fkey`):
  - `card_members_card_fkey`: `(card_id, group_id) → cards(id, group_id) on delete cascade on update cascade`. Для цього в `cards` потрібен `unique (id, group_id)`: констрейнт `cards_id_group_key`. Він тривіальний, бо `id` уже PK. Додаємо його в `do $$`-блоці з перевіркою `pg_constraint`, бо `drop constraint if exists` на констрейнті, від якого залежить FK, упав би.
  - `card_members_member_fkey`: `(member_id, group_id) → members(id, group_id) on delete restrict`. Учасницю з юніта видалити не можна, як і з одиночної картки.
  - Інших FK на `cards`/`members` **не додавати**: інакше embedding у PostgREST стане неоднозначним (PGRST201, див. HANDOFF §1).
- `group_id` клієнт не задає: BEFORE INSERT тригер `card_members_fill_group` (invoker, `search_path = ''`) бере його з `cards`. Тоді FK на members перевіряє, що учасниця з гурту картки. Підмінити групу неможливо.
- Зміна гурту картки: `on update cascade` переносить `group_id` у `card_members`, після чого FK на members падає (23503). Тому RPC оновлення **спершу видаляє** рядки `card_members` і лише потім міняє `cards`.
- Індекс `card_members_member_idx (member_id, group_id)` потрібен для restrict при видаленні учасниці. PK покриває пошук за `card_id`.

### Тригер-інваріант (constraint trigger, deferred)

- Функція `card_units_check()`: plpgsql, `set search_path = ''`, invoker, `revoke execute … from public, anon, authenticated`.
- Тригери `card_members_unit_ct` (after insert/update/delete on `card_members`) і `cards_unit_ct` (after update of `member_id, group_id` on `cards`). Обидва `create constraint trigger … deferrable initially deferred for each row`. Ідемпотентно: `drop trigger if exists` → `create`.
- Логіка для `card_id` (з `new` або `old`): картки вже немає (каскад) → вихід; 0 рядків → вихід; далі по черзі `kyo:unit_solo` (гурт соло), `kyo:unit_with_member` (`member_id` не null), `kyo:unit_too_few` (< 2), `kyo:unit_too_many` (> 20). Усі з `errcode 23514`.
- Перевірка відкладена до кінця транзакції, тому RPC може видаляти/вставляти в будь-якому порядку. Пряме видалення одного рядка через API, після якого лишається 1 учасниця, впаде на commit.
- Перетворення гурт → соло з юнітами неможливе вже зараз: юніт тримає ≥ 2 учасниць (FK restrict), а `groups_solo_before_update` вимагає ≤ 1. Нових перевірок не треба, але це окремий тест у REPORT.

### RLS і права `card_members`

Шаблон той самий, що в `card_tags`.
- `enable row level security`.
- Політики: `card_members_select_allowed` (select, `is_allowed()`), `card_members_insert_own` і `card_members_delete_own` (`is_allowed()` і `exists (select 1 from cards c where c.id = card_id and c.owner_id = auth.uid())`). Update-політики немає.
- `revoke all on public.card_members from anon, authenticated;` → `grant select, delete …`; `grant insert (card_id, member_id) …` (без `group_id` і `created_at`). Update не видаємо.
- Редагує лише автор картки: RLS + RPC `update_catalog_card` перевіряє `owner_id = auth.uid()` (як і зараз).

### RPC (security invoker, одна транзакція)

- **Нові перевантаження з додатковим обов'язковим параметром** `p_member_ids uuid[]`:
  - `create_catalog_card(p_group_id, p_member_id, p_album_id, p_caption, p_image_path, p_tag_ids, p_status, p_quantity, p_note, p_member_ids)`;
  - `update_catalog_card(p_id, p_group_id, p_member_id, p_album_id, p_caption, p_image_path, p_tag_ids, p_member_ids)`.
- Чому перевантаження, а не `default`: з `default null` виклик старого коду з 9 іменованими аргументами став би неоднозначним (PGRST203). Обов'язковий параметр однозначно розводить старий виклик (9/7 аргументів) і новий (10/8).
- Семантика `p_member_ids`: `null` або `'{}'` означає «не юніт». Інакше рання перевірка дає зрозумілі `kyo:`-помилки: `p_member_id` має бути null, без null-ів, `distinct`, від 2 до 20. Тригер лишається страховкою.
- update: `select … for update` з перевіркою автора → `delete from card_members where card_id = p_id` → `update cards` → `insert` нових учасниць → теги (як зараз).
- `revoke execute … from public, anon; grant execute … to authenticated` для нових сигнатур.
- Старі сигнатури (без `p_member_ids`) **лишаються** до міграції прибирання (§3.2). Юнітів вони не створюють; редагування юніта старим UI (якщо встигне) лишає його юнітом, а спроба поставити `member_id` впаде на інваріанті.

### View та функції читання

Правило з C1: у `create or replace view` наявні колонки не змінюємо, нові **дописуємо в кінець**. Старі колонки `member_id` / `member_name` зберігають теперішній зміст (одна учасниця; у юніта null).

Спільний вираз — `left join lateral` з учасницями картки: `union all` з `members` за `c.member_id` і `card_members ⨝ members`, сортування за `name collate "uk-x-icu", id`. З нього три нові колонки:
- `member_ids uuid[]`: `coalesce(…, '{}')`; уся група = `{}`, одна = `{id}`, юніт = 2+ id. Для фільтрів (`ov`/`cs`/`eq.{}`).
- `members jsonb`: масив `[{id, name}]` у тому ж порядку (`coalesce(…, '[]')`). Застосунок отримує пари id/ім'я без розбору рядка: ім'я може містити кому.
- `member_names text`: `string_agg(name, ', ')` collate `uk-x-icu`; у всієї групи null. Для підпису й сортування «за гуртом».

Юніт розпізнаємо як `cardinality(member_ids) >= 2`, окремої колонки `is_unit` не треба.

Що змінюється:
1. `catalog_cards`: + `member_ids, members, member_names` після `holders`.
2. [x] `collection_cards`: + ті самі три після `featured_at` (останнє визначення — `…12_showcase.sql`).
3. [x] `collection_member_stats` (форма та сама): групування за `cm.member_id` з lateral-розгортання: одна учасниця → 1 рядок, юніт → рядок на кожну, уся група → null. Юніт-картка рахується кожній учасниці. `collection_album_stats` і `profile_card_counts` **не чіпаємо**, тож загальні підсумки не подвоюються.
4. [x] `collection_facets` і `catalog_facets` (форма та сама): у гілку `'member'` додаємо `union` з `card_members`. Учасниця лише з юніт-картками з'являється у фільтрі. `union` (не `union all`) знімає дублікати.
5. [x] `template_items(p_template_id, p_owner)`: + `member_ids uuid[], member_names text` у кінець `returns table`. Тип результату змінюється, тож потрібні `drop function if exists public.template_items(uuid, uuid);` → `create` → повторні `revoke`/`grant`. В одній транзакції, старий код не помітить: колонки лише додані.
6. [x] Права на кожне перестворене view: `revoke all … from public, anon, authenticated; grant select … to authenticated;`. View з `security_invoker = true`.
7. [x] Наприкінці `notify pgrst, 'reload schema';`.

`template_list` і `save_template` не змінюються.

---

## 3. Міграції і порядок застосування

### 3.1 `supabase/migrations/20261217000000_unit_cards.sql` — сумісна, застосувати ДО пушу

Ідемпотентна, один запуск = одна транзакція. Порядок секцій:
0. Коментар-шапка: що робить, «сумісна зі старим кодом», порядок застосування, посилання на dev-скрипти.
1. `cards_id_group_key` (у `do $$` з перевіркою `pg_constraint`).
2. `create table if not exists public.card_members`, FK (`drop constraint if exists` + `add`, бо на `card_members` ніщо не посилається), індекс, коментарі.
3. Тригер `card_members_fill_group` (before insert).
4. Функція й constraint-тригери інваріанту.
5. RLS-політики (`drop policy if exists` + `create`).
6. Права: `revoke all` + мінімальні `grant`.
7. Нові перевантаження RPC + права на виконання.
8. [x] View (`create or replace`, колонки в кінець) + `template_items` (drop/create) + права.
9. [x] `notify pgrst, 'reload schema'`.
10. Закоментований блок «Відкат» (як у `…12_showcase.sql`): drop view і перестворення з попередніх визначень, drop function нових сигнатур, drop table `card_members`, drop constraint `cards_id_group_key`.

Чому сумісна: старі колонки й сигнатури не змінюються, а юнітів до деплою не існує. Тому всі старі запити повертають **ті самі** дані (це звіряє знімок).

### 3.2 `supabase/migrations/20261218000000_unit_cards_cleanup.sql` — ПІСЛЯ деплою

- `drop function if exists public.create_catalog_card(uuid, uuid, uuid, text, text, uuid[], text, smallint, text);`
- `drop function if exists public.update_catalog_card(uuid, uuid, uuid, uuid, text, text, uuid[]);`
- `notify pgrst, 'reload schema'`.

Без неї теж усе працює. Вона прибирає «обхідну» стару сигнатуру, щоб надалі було лише одне джерело правди (рекомендація).

### 3.3 Dev-скрипти

**`supabase/dev/20_precheck.sql`**: запити по одному, результати зберегти як знімок «до».
- `select to_regclass('public.card_members')`: null при першому запуску (або 0 рядків).
- Наявність `cards_id_group_key` у `pg_constraint` (очікування: немає).
- Кількості: `cards` усього / з `member_id` / без; `collection_items` за статусами; `catalog_cards`, `collection_cards`.
- Контрольні суми (порядок стабільний): `md5(string_agg(row::text, '|' order by …))` для `collection_member_stats`, `collection_album_stats`, `collection_facets`, `catalog_facets`, `profile_card_counts`.
- Кількість перевантажень `create_catalog_card` / `update_catalog_card` у `pg_proc` (очікування: по 1).

**`supabase/dev/20_report.sql`**: один `do $$ … raise exception 'REPORT %', r $$`, усе відкочується. Результат читати з DOM SQL Editor (`[role=gridcell]`, HANDOFF §5.10).
- На початку `set constraints all immediate`, **інакше відкладений тригер не спрацює**: блок відкочується до commit.
- Перевірки, кожна в `begin … exception when others then …` з фіксацією `sqlerrm`:
  - `t1_*`: md5 і кількості з precheck дорівнюють поточним (обчислити й вивести; порівнює людина).
  - `t2_*`: права: `has_table_privilege('anon','public.card_members','SELECT')` = false; TRUNCATE/UPDATE для authenticated = false; SELECT/DELETE = true; `has_column_privilege` INSERT `card_id`/`member_id` = true, `group_id` = false; `relrowsecurity` = true; 3 політики в `pg_policies`; anon без SELECT на всіх перестворених view; execute нових RPC для authenticated = true, для anon = false.
  - `t3_unit_ok`: тестовий гурт `[report] 20` + 3 учасниці + картка (власник — перший профіль, `image_path` у його папці) + 2 рядки `card_members`. Тоді `catalog_cards.member_ids` має 2 елементи, `member_names = 'A, B'`, `members` — jsonb з 2 об'єктів, `group_id` у `card_members` заповнено тригером.
  - `t4_too_few`: 1 рядок → `kyo:unit_too_few`.
  - `t5_with_member`: юніт + `update cards set member_id` → `kyo:unit_with_member`.
  - `t6_foreign_member`: учасниця іншого гурту → 23503 `card_members_member_fkey`.
  - `t7_solo`: картка соло-виконавця + рядок → `kyo:unit_solo`.
  - `t8_stats`: запис `collection_items` (have, quantity 2) для юніта → `collection_member_stats` має по рядку для A і B (cards 1, copies 2), `collection_album_stats` — cards 1 (не 2).
  - `t9_facets`: A і B є в `collection_facets` / `catalog_facets` з kind `member`.
  - `t10_group_change`: зміна `cards.group_id` юніта → 23503.
  - `t11_member_delete`: видалення учасниці з юніта → 23503.
  - `t12_cascade`: видалення картки → рядків `card_members` 0.
  - `t13_template_items`: у `template_items` є колонки `member_ids`, `member_names` (через `pg_get_function_result` або тестовий темплейт).
  - `t14_overloads`: по 2 перевантаження (до 3.2) / по 1 (після 3.2).
  - `t15_solo_convert`: перетворення гурту з юнітом на соло → `kyo:solo_many_members`.
- RPC під роллю authenticated у REPORT не емулюємо: їх перевіряємо в браузері (§6).

### 3.4 Порядок (як на етапі K)

1. `20_precheck.sql` → знімок «до».
2. Застосувати `…17_unit_cards.sql` **до пушу**: новий код без нових колонок/RPC падає.
3. Знімок «після» (ті самі запити з precheck) + `20_report.sql`. Очікування: усі `t*` true, md5 збігаються.
4. Перевірка в браузері на localhost, коміт за командою, push, перевірка проду.
5. Застосувати `…18_unit_cards_cleanup.sql`, повторити `t2`/`t14` з REPORT.

Вікно між кроками 2 і 4 нешкідливе: старий UI юнітів не створює, усі старі запити дають ті самі дані.

---

## 4. Зміни в коді (по файлах)

### Типи й утиліти
- `src/lib/types/card.ts`: тип `CardMember = { id; name }`. У `CardListItem` і `CardDetail` поле `member` замінити на `members: CardMember[]` (порожній масив — уся група). Заміна, а не додавання, щоб компілятор показав усі місця. `CardRow.member_id` лишити.
- `src/lib/catalog/display.ts`: `memberLabel(members): string | null` («Yuna, Yeji»; порожньо → null) і `isUnit(members)` (≥ 2). `cardSubtitle` не змінювати, викликачі передають `memberName: memberLabel(…)` або `member_names` з view.
- `src/lib/cards/validation.ts`: константи `UNIT_MIN = 2`, `UNIT_MAX = 20`.
  - `CardRawInput` + `isUnit: boolean`, `memberIds: string[]`.
  - `CardInput` + `memberIds: string[]`: порожній, якщо не юніт; для юніта `memberId = null`.
  - Правила: юніт → дедуплікація, кожен uuid, від 2 до 20, інакше помилка поля `memberIds` («Оберіть щонайменше 2 учасниці» / «Не більше 20 учасниць» / «Некоректна учасниця»). Не юніт → `memberIds` ігнорується.
  - `cardRawFromFormData` читає `isUnit` (`"1"`) і `formData.getAll("memberIds")`.
  - Що гурт не соло, сервер перевірити не може без запиту, тому це гарантує БД (`kyo:unit_solo`).
- `src/lib/cards/errors.ts`: `CardErrorField` + `"memberIds"`. FK `card_members_member_fkey` → `memberIds`, «Учасниця не належить до вибраної групи (або її видалили)». 23514 `kyo:unit_too_few|too_many|with_member|solo` → `memberIds` з окремими текстами. Зараз `cardErrorMessage` для 23514 повертає лише `message`, тож розширити й на поле.

### Форма картки
- `src/app/(app)/cards/actions.ts`: `cardParams` + `p_member_ids: d.memberIds` для обох RPC (нові сигнатури).
- `src/app/(app)/cards/card-form.tsx`:
  - Стан `isUnit` (з `initial`: `members.length >= 2`) і `memberIds: string[]`.
  - Для не-соло гурту під полем «Учасниця» — чекбокс «Юніт-картка» (`name="isUnit" value="1"`). Без галочки — теперішній `<select name="memberId">`. З галочкою — `SelectMenu` (`multiple`, `name="memberIds"`, опції — учасниці гурту з фото, як у `favorites.ts`/`filter-options.ts`) і поруч кнопка «Усі учасниці» (ставить усіх учасниць гурту).
  - Підказка «Щонайменше 2 учасниці». Помилка поля `memberIds` через `fieldError`/`a11y`.
  - Увімкнення галочки переносить уже вибрану одиночну учасницю в мультиселект. Вимкнення: якщо вибрана рівно одна → вона стає `memberId`, інакше «вся група».
  - Зміна гурту скидає і `memberIds`, і `isUnit`. Соло: блок без змін, чекбокса немає.
  - Hidden `memberId` при юніті не надсилати (або надсилати порожнім).
  - `SimilarCards` отримує `memberIds` (див. нижче).
  - Нативний `<select>` для одиночної учасниці свідомо лишаємо (рішення J).
- `src/app/(app)/cards/[id]/card-detail-content.tsx`: підпис «Учасниця» / «Учасниці» (≥ 2) і `memberLabel(card.members) ?? "— вся група —"`.
- `src/lib/cards/queries.ts` (`getCard`): у select додати embedding `card_members(member:members(id, name))`. FK однозначна, див. §2. `members` = одна учасниця з наявного запиту або відсортовані (uk, id) учасниці юніта. Окремий запит до `members` лишити для одиночної.

### Колекція / каталог / фільтри
- `src/lib/collection/queries.ts`: `COLUMNS` і `CATALOG_COLUMNS` + `member_ids, members, member_names`. `toCardListItem` будує `members` з jsonb (винести чисту функцію `parseMembers(raw): CardMember[]` з перевіркою форми, щоб тестувати). `applyFilters` обробляє новий тип операції `ov` (`q.overlaps`).
- `src/lib/collection/query-helpers.ts`:
  - `ScopeOp`: учасниці → `{ op: "ov"; column: "member_ids"; values }`. У `or`-гілці вираз `member_ids.ov."{u1,u2}",group_id.in.(…)` (значення в лапках, бо містить коми й фігурні дужки; так радить документація PostgREST для зарезервованих символів).
  - У рядок, як і зараз, потрапляють лише uuid після `isUuid`. Альбоми без змін.
  - `sortSpec("group")`: `member_name` → `member_names` (`SortColumn` оновити).
- Фасети (`listFacets`): коду не треба, учасниць юнітів додає view.
- `src/components/collection/card-tile.tsx`, `src/components/stats/showcase-card.tsx`: `memberName: memberLabel(card.members)`. Довгий підпис уже обрізається `truncate`; перевірити в браузері.

### Біндер гурту (`/groups/[id]?member=`)
- `src/lib/groups/binder.ts`:
  - `filterByMember`: `c.members.some(m => m.id === memberId)`.
  - `compareCardsInAlbum`: ключ — `memberLabel(c.members)`. Порядок: одна учасниця і юніти за підписом, уся група в кінці.
  - `buildMemberChips`: цикл по `c.members`, лічильник `have` кожній учасниці.
  - `countStatuses` без змін: рахує картки, тому заголовок не подвоюється.
- `src/components/groups/group-binder-view.tsx`: `memberIds` для `sanitizeGroupPageParams` — `all.flatMap(c => c.members.map(m => m.id))`.

### Статистика
- `src/lib/stats/queries.ts`, `slices.ts` (`memberItems`): коду не треба, view вже віддає рядок на кожну учасницю.
- `src/components/stats/group-stats-view.tsx`: у діаграмі «За учасницями» центр і підпис — **реальна кількість карток** гурту (`total` з альбомів), а не `totals(memberAll)`. Якщо `totals(memberAll).cards > total.cards`, під заголовком показати примітку «Юніт-картки враховано кожній учасниці».
- `src/components/stats/stats-breakdown.tsx`: необов'язковий проп `percentBase?: number` (типово = `total.cards`). Відсотки в легенді й таблиці та ширина смужки рахуються від нього. Сегменти бублика лишаються пропорційними. Деталі — відкрите питання 2; реалізувати за рекомендацією, якщо користувач не вирішить інакше.

### Темплейти
- `src/lib/types/template.ts` (`TemplateItem`): + `member_ids: string[]`, `member_names: string | null`.
- `src/lib/templates/editor-state.ts` (`PickedCard`): `member_id/member_name` → `member_ids: string[]`, `member_names: string | null`. `compareCardsForTemplate` сортує за `member_names` (null в кінці). `fromDetail` (≈ рядок 309) мапить нові поля.
- `src/lib/templates/editor-queries.ts`: `COLUMNS` + `member_ids, member_names`. `toPicked` мапить нові поля. `searchCatalogCards`: `eq("member_id")` → `.contains("member_ids", [memberId])`, щоб пікер за учасницею показував і її юніти. «Заповнити з альбому» (`fetchAlbumCards`/`fetchGroupAlbumCards`) фільтра за учасницею не має: міняється лише відображення й сортування.
- `src/lib/templates/progress.ts` (`showsMemberLine`): кількість різних id з усіх `member_ids` > 1, або в розділі є юніт (тоді підпис потрібен завжди).
- `src/components/templates/template-card-tile.tsx`, `editor/section-editor.tsx`, `editor/card-picker.tsx`: `member_name` → `member_names` (у редакторі fallback «Уся група» / назва гурту як зараз).

### Схожі картки (`/add`)
- `src/app/(app)/add/similar-cards.tsx` (після переробки L): проп `memberIds: string[]` замість `memberId`. Ключ кешу — відсортовані id. Запит:
  - уся група → `.is("member_id", null).eq("member_ids", "{}")`;
  - одна учасниця → `.contains("member_ids", [id])` (її одиночні картки і юніти з нею);
  - юніт → `.contains("member_ids", ids)` (ті самі учасниці, а також ширші юніти).
  - `Row` + `member_names`, підпис через `member_names`. Точний збіг (підсвітка) = та сама множина учасниць + схожа назва: розширити `rankSimilarCards` або фільтрувати перед ним.

### Профіль / налаштування
- Улюблена учасниця (`profile-favorites.tsx`) веде на `groupHref(…, { memberId })`. Біндер тепер включає юніти, тож окремих змін не треба. «Останні додані» й вітрина йдуть через `card-tile`/`showcase-card`, вони вже враховані.
- `settings/favorites-*`: без змін.

### Документація
- `docs/plan.md` (модель даних: `card_members`, інваріант), `HANDOFF.md` (§1 модель, §5 нюанс про deferred-тригер у REPORT і перевантаження RPC, §6 список міграцій) — оновити наприкінці етапу.

### Нюанси реалізації
- Нових серверних запитів у layout немає. Якщо developer додасть паралельні запити до Supabase до іншого динамічного доступу, спершу `await connection()` (HANDOFF §5.2).
- Лише токени дизайну (`no-raw-colors.test.ts`), класи через `cn()`.

---

## 5. Кроки реалізації (по порядку)

1. [x] Міграція `…17_unit_cards.sql` + статичний тест міграції. Dev-скрипти `20_precheck.sql` / `20_report.sql`. Міграція прибирання `…18_unit_cards_cleanup.sql`.
2. Типи (`card.ts`, `template.ts`, `PickedCard`) + `display.ts` (`memberLabel`, `isUnit`) + `parseMembers`.
3. Валідація й помилки (`validation.ts`, `errors.ts`) + тести.
4. Запити: `collection/queries.ts`, `query-helpers.ts` (`ov`, сортування), `cards/queries.ts`, `templates/editor-queries.ts` + тести.
5. Біндер (`binder.ts`, `group-binder-view.tsx`) + тести.
6. Відображення: `card-tile`, `showcase-card`, `card-detail-content`, темплейтні компоненти, `progress.showsMemberLine`, `editor-state` сортування.
7. Статистика: `group-stats-view.tsx` + `stats-breakdown.tsx` (`percentBase`) + тести.
8. Форма: `actions.ts`, `card-form.tsx` (чекбокс, `SelectMenu`, «Усі учасниці»), `similar-cards.tsx`.
9. `npm run test`, `npm run lint`, `npm run build`.
10. Claude: precheck → міграція 1 → знімок «після» + REPORT → браузер → коміт → push → прод → міграція 2.

---

## 6. Як перевірити

### Vitest
- `src/lib/cards/unit-cards.migration.test.ts` (статично, за зразком `profile-rework.migration.test.ts`, коментарі вирізаються):
  - `create table if not exists public.card_members`, `enable row level security`, `revoke all on public.card_members from anon, authenticated`;
  - `grant insert (card_id, member_id)` без `group_id`; немає `grant update` на `card_members`;
  - обидві складені FK з потрібними `on delete`/`on update`; `cards_id_group_key` у `do`-блоці;
  - `create constraint trigger` × 2 з `deferrable initially deferred`;
  - функції з `set search_path = ''` і `revoke execute`;
  - нові сигнатури RPC з `revoke … from public, anon` / `grant … to authenticated`;
  - у кожному перествореному view `security_invoker = true`, revoke/grant, нові колонки **після** `holders` / `featured_at`;
  - `drop function if exists public.template_items(uuid, uuid)` перед `create` і повторний grant;
  - немає `drop table` / `drop column` поза закоментованим відкатом; є `notify pgrst`.
  - Для `…18_cleanup`: лише `drop function if exists` двох старих сигнатур.
- `validation.unit.test.ts`: юніт з 0/1/2/20/21 учасницею, дублікати, не-uuid, `isUnit` без галочки ігнорує `memberIds`, юніт обнуляє `memberId`, `cardRawFromFormData` з повторюваними `memberIds`.
- `errors.unit.test.ts`: кожен `kyo:unit_*` і `card_members_member_fkey` → поле `memberIds` з потрібним текстом; наявні мапінги не змінились.
- `scope-filters.test.ts` / `filter-injection.test.ts` (оновити): операція `ov` на `member_ids`; `or`-вираз з лапками; не-uuid і uuid чужого гурту відкидаються; у рядку немає користувацького тексту.
- `query-helpers.test.ts`: `sortSpec("group")` → `member_names`.
- `parseMembers`: валідний jsonb, null, сміття → `[]`.
- `display.test.ts`: `memberLabel` (0/1/2+), `cardSubtitle` з юнітом і соло.
- `binder.test.ts`: `filterByMember` включає юніт; чипи — юніт дає +1 `have` кожній учасниці; `countStatuses` не подвоює; `compareCardsInAlbum` з юнітами; `sanitize` приймає учасницю лише з юнітів.
- `slices`/`stats-breakdown`: відсотки від `percentBase`, центр = реальні картки.
- `templates`: `showsMemberLine` з юнітом, `compareCardsForTemplate`, `toPicked`, `fromDetail`.
- Наявні тести, що будують `CardListItem` з `member`, оновити на `members`.

### Браузер (Claude in Chrome, localhost, тестовий гурт; справжні картки користувачів не чіпати)
1. `/add`: гурт → чекбокс «Юніт-картка» → мультиселект. «Усі учасниці» ставить усіх. З 1 учасницею — помилка під полем, фото **не** вантажиться. З 2 — картка створюється, на сторінці картки «Учасниці: Yeji, Yuna».
2. Соло-виконавець: чекбокса немає, усе як раніше.
3. Редагування: зняти галочку → одна учасниця; знову юніт; зміна гурту скидає учасниць. Чужу картку редагувати не можна (кнопки немає; прямий виклик RPC → «Немає прав»).
4. Плитки (`/cards`, `/catalog`, профіль «Останні», вітрина) показують «Yeji, Yuna», довгий підпис обрізається «…».
5. Фільтр колекції/каталогу за Yuna показує її юніт; за Yeji — теж; загальна кількість у заголовку не подвоєна. Учасниця лише з юніт-карткою є у фільтрі.
6. Біндер `/groups/<id>`: чипи Yuna і Yeji мають +1; `?member=<Yuna>` показує юніт; лічильник гурту в шапці = кількість карток.
7. `/groups/<id>/stats`: у діаграмі учасниць центр = реальна кількість карток, юніт додає по 1 кожній, є примітка про юніти. Альбомна діаграма й профіль без змін.
8. Темплейт: «Заповнити з альбому» з юнітом показує підпис учасниць; пікер з фільтром «Yuna» знаходить юніт; перегляд темплейту показує рядок учасниць.
9. `/add` «Уже є в каталозі»: при виборі Yuna видно її юніт; при юніті Yuna+Yeji — та сама картка підсвічена.
10. Обидві теми; ширина 375 px (мультиселект як нижній аркуш, кнопка «Усі учасниці» не вилазить).
11. Dev-індикатор Next без «issue» (`connection()`), консоль без помилок гідратації.

---

## 7. Ризики

- **Неоднозначний embedding** (`card_members` ↔ `cards`/`members`): тримати рівно по одній FK. Інакше PGRST201 у `getCard`.
- **Відкладений тригер не спрацьовує в REPORT**, бо блок відкочується до commit. Обов'язково `set constraints all immediate`.
- **Значення з комами в `or=`**: якщо PostgREST не розбере `member_ids.ov."{…}"`, фільтр «учасниця + інший гурт» ламається. Перевірити в браузері (п. 5, два гурти, учасниця лише в одному). Запасний варіант: окремий `or`-рядок з `member_ids.cs."{id}"` на кожну учасницю.
- **`.eq("member_ids", "{}")`** для «уся група» в схожих: перевірити в dev. Запасний варіант: `.is("member_id", null)` + `member_names is null`.
- **Відсотки «за учасницями» більше не сумуються в 100 %** (якщо обрати рекомендацію). Без примітки це збиває з пантелику.
- **Зміна типу `CardListItem.member` → `members`** зачіпає багато тестів: обсяг правок великий, але механічний (компілятор усе покаже).
- **Перевантаження RPC**: до міграції прибирання існують дві сигнатури. Новий код мусить завжди передавати `p_member_ids` (навіть `[]`), інакше PostgREST викличе стару.
- **Продуктивність view** (lateral + jsonb на кожен рядок): даних сотні, прийнятно. Пагінація колекції лишається на БД.

---

## 8. Відкриті питання до користувача

1. **Порядок імен у підписі.** Рекомендація: за алфавітом (стабільно, як у чипах і легенді): «Yeji, Yuna». Альтернатива — порядок вибору (потрібна колонка `position`).
2. **Відсотки в діаграмі «За учасницями».** Рекомендація: у центрі реальна кількість карток, відсоток = «на скількох картках є учасниця» (сума може бути > 100 %), з приміткою «Юніт-картки враховано кожній учасниці». Альтернатива — частка від суми «появ» (сума 100 %, але число в центрі не збігатиметься з сумою).
3. **«Схожі картки» для одиночної учасниці** показують і її юніти? Рекомендація: так (вони рахуються їй). Для юніта — картки, де є всі вибрані учасниці.
4. **Фільтр за кількома учасницями** (Yuna + Yeji) = «будь-яка з них», як зараз. Рекомендація: лишити; «лише спільні юніти» не робимо.
5. **Юніт з усіх учасниць vs «уся група».** Рекомендація: це різні речі (юніт рахується кожній, «уся група» — окремий сегмент). Лишити обидва, без автоперетворення.
6. **Ліміт учасниць у юніті.** Рекомендація: 20 (захист від сміття, реально більше не буває).
7. **Міграцію прибирання старих RPC** застосувати одразу після деплою? Рекомендація: так.

## Рішення користувача (2026-12-08)
1. Імена в підписі — за алфавітом («Yeji, Yuna»).
2. Діаграма учасниць: у центрі реальна кількість карток, відсоток = частка карток з учасницею (сума може бути >100 %), з приміткою.
3. Схожі картки: для однієї учасниці показувати і її юніти; для юніта — картки з усіма вибраними.
4–7. За рекомендаціями: фільтр «будь-яка з них»; юніт з усіх ≠ «уся група»; ліміт 20; cleanup-міграція одразу після деплою.

## Примітки реалізації (developer)
- «Схожі картки» адаптовано до етапу 19: `matchFilters(groupId, memberIds[], albumId)` повертає `eq` (гурт, альбом) і `cs` на `member_ids` (одна учасниця — її картки й юніти з нею; юніт — картки з усіма вибраними; порожньо — не фільтрувати, як було). `.eq("member_ids","{}")` не знадобився. Підсвітка `likely` лишилась за назвою (без вимоги «та сама множина учасниць»).
- `parseMembers` винесено в `src/lib/collection/members.ts` (без `server-only`), логіка форми — `src/lib/cards/unit-members.ts`.
- Крок 10 (міграції, браузер) — за головною сесією.

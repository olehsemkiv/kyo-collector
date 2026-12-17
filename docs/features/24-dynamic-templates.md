# Етап 24: динамічні темплейти

## Мета
Темплейт може бути **динамічним**: замість списку карток він зберігає **правило** (гурт + учасниці + альбоми + теги з виключеннями). Картки підбираються з каталогу при кожному перегляді, тому нові картки, що підходять під правило, з'являються самі. Розділи будуються автоматично за альбомами.

Вихідні домовленості з користувачем: `docs/ideas/dynamic-templates.md` (2026-12-17). Вони мають пріоритет над текстом нижче. Поточна модель темплейтів описана в `docs/features/11-templates.md`.

## Рішення користувача (не переглядаються)
1. `/templates/new`: перемикач «Звичайний / Динамічний», під формою живий перегляд (скільки карток і які).
2. Правило:
   - гурт обов'язковий;
   - учасниці: одна, кілька або всі. Юніт-картка з вибраною учасницею входить;
   - альбоми: усі або вибрані (серед них може бути «Інше»), плюс «крім альбомів»;
   - теги: «будь-який із вибраних» або без обмеження, плюс «без тегів». Виключення сильніше за включення;
   - між полями діє «і», усередині поля — «будь-який».
3. Розділи будуються за альбомом картки: новіші релізи вгорі, «Інше» в кінці. За тегами розділи не будуються.
4. Прогрес рахує лише `have`.
5. «Заморозити» перетворює темплейт на звичайний з поточними картками. Далі його редагують ручним редактором.
6. «Додати до моїх» працює як зараз. Правило змінює лише автор.
7. Якщо правило посилається на видалений тег, альбом, учасницю чи гурт, показуємо попередження «змініть правило», а не порожню сторінку.
8. Не робимо: ручне «Сховати з темплейту» і «+N нових».

---

## 1. Модель даних

### 1.1 Як зберігати правило: порівняння

| Варіант | Плюси | Мінуси |
|---|---|---|
| **A. `rule jsonb` у `templates`** | одна колонка, гнучко | типи не перевіряються (uuid як рядки), у SQL потрібні касти `jsonb_array_elements_text(...)::uuid`, check-обмеження громіздкі, у підборі легко помилитися |
| **B. Дочірні таблиці** (`template_rule_members`, `…_albums`, `…_tags` з FK) | цілісність через FK | 3–4 нові таблиці, кожна з RLS і revoke/grant; збереження — перезапис кількох таблиць; нові FK на `members`/`albums`/`tags` додають шляхи embedding (ризик PGRST201, HANDOFF §5.19). Головне: при видаленні сутності з каталогу FK має або **заблокувати** видалення (`restrict`: каталог перестає видалятися через чужий темплейт), або **тихо прибрати умову** (`cascade`: видалений тег-виключення «JP» тихо розширює правило). Обидва варіанти суперечать рішенню 7 |
| **C. Типізовані колонки `uuid[]` / `boolean` у `templates` (обрано)** | Postgres сам перевіряє тип uuid; прості check-и (`cardinality`, `&&`, без null); у SQL — звичайні `= any(...)`; RLS і права вже є на `templates`; нових таблиць і FK немає, тож і embedding не змінюється | посилання «м'які» (без FK) — потрібна перевірка при збереженні (тригер) і попередження при читанні |

**Чому без FK безпечно.** У каталозі вже діють `on delete restrict`: `cards → members/albums/groups`, `card_members → members`, `card_tags → tags`. Тож учасницю, альбом чи тег можна видалити, лише коли **жодна картка** на них не посилається. Гурт можна видалити лише порожнім. Отже, видалена сутність у момент видалення не відповідала жодній картці. «Висяче» id у правилі нічого не розширює і не звужує. Наслідок лише візуальний: включення стає порожнім або виключення — непотрібним. Про це користувач бачить попередження (рішення 7). Окремо треба врахувати: тег, видалений і створений заново з тією ж назвою, має новий id. Попередження про це й підкаже.

### 1.2 Нові колонки `templates`

| Колонка | Тип | За замовчуванням | Зміст |
|---|---|---|---|
| `kind` | `text not null` | `'manual'` | `'manual' \| 'dynamic'` |
| `rule_group_id` | `uuid` | `null` | гурт (обов'язковий для dynamic) |
| `rule_member_ids` | `uuid[] not null` | `'{}'` | `{}` = усі учасниці |
| `rule_album_ids` | `uuid[] not null` | `'{}'` | режим «Лише вибрані»: альбоми |
| `rule_album_none` | `boolean not null` | `false` | режим «Лише вибрані»: + «Інше» |
| `rule_exclude_album_ids` | `uuid[] not null` | `'{}'` | режим «Усі альбоми»: крім цих |
| `rule_exclude_album_none` | `boolean not null` | `false` | режим «Усі альбоми»: крім «Інше» |
| `rule_tag_ids` | `uuid[] not null` | `'{}'` | будь-який із цих; `{}` = без обмеження |
| `rule_exclude_tag_ids` | `uuid[] not null` | `'{}'` | без цих тегів |

**Режим альбомів** у БД окремо не зберігається. Він випливає з даних: «Лише вибрані», якщо `cardinality(rule_album_ids) > 0 or rule_album_none`, інакше «Усі альбоми». Включення й виключення альбомів **взаємовиключні**. У режимі «Лише вибрані» виключення не мають сенсу: картку прибирають, просто не вибравши альбом.

**Check-обмеження** (назви з префіксом `templates_rule_`):
- `templates_kind_check`: `kind in ('manual','dynamic')`;
- `templates_rule_shape_check`:
  - `kind = 'manual'` ⇒ `rule_group_id is null`, усі масиви `'{}'`, обидва прапорці `false`;
  - `kind = 'dynamic'` ⇒ `rule_group_id is not null`;
- `templates_rule_albums_check`: не можна одночасно мати включення (`album_ids`/`album_none`) і виключення (`exclude_album_ids`/`exclude_album_none`);
- `templates_rule_tags_check`: `not (rule_tag_ids && rule_exclude_tag_ids)`;
- `templates_rule_sizes_check`:
  - `cardinality(rule_member_ids) <= 50`;
  - `cardinality(rule_album_ids) <= 100` і `cardinality(rule_exclude_album_ids) <= 100`;
  - `cardinality(rule_tag_ids) <= 20` і `cardinality(rule_exclude_tag_ids) <= 20`;
- `templates_rule_nulls_check`: у жодному масиві немає `null` (`array_position(arr, null) is null`).

Числа (50/100/20) — у `TEMPLATE_RULE_LIMITS` у TS, тест звіряє їх із міграцією.

### 1.3 Тригери (цілісність незалежно від того, як іде запис)
1. **`templates_rule_refs_biu`** (before insert/update of `kind, rule_*`, коли `new.kind = 'dynamic'`, `security invoker`, `set search_path = ''`). Перевіряє:
   - гурт існує;
   - кожна учасниця — `members.group_id = rule_group_id`;
   - кожен альбом (включення й виключення) — `albums.group_id = rule_group_id`;
   - кожен тег існує;
   - для соло-гурту (`groups.kind = 'solo'`) `rule_member_ids = '{}'`.

   Порушення → `kyo:template_rule_bad_ref` (23503) або `kyo:template_rule_solo_members` (23514). Масиви нормалізуються: прибираються дублікати й сортуються (`array(select distinct unnest(...) order by 1)`), щоб `isDirty` і порівняння були стабільні.
2. **`templates_kind_guard_bu`** (before update of `kind`): `manual → dynamic` заборонено (`kyo:template_kind_change`, 23514). Дозволено лише `dynamic → manual` (заморожування).
3. **`template_sections_kind_guard_bi`** (before insert on `template_sections`): якщо темплейт `dynamic` → `kyo:template_dynamic_sections` (23514). Динамічний темплейт не має збережених розділів і карток.

Функції тригерів: `revoke execute … from public, anon, authenticated` (як `card_units_check`).

### 1.4 RLS і права
- Нових таблиць і view немає. RLS `templates` уже покриває все: читають усі з білого списку, змінює лише автор (`templates_update_own`). Тому «правило змінює лише автор» виконується автоматично.
- Права: до наявних column grants **додаємо** (`revoke all` на таблицю не повторюємо, бо це прибрало б наявні гранти):
  `grant insert (kind, rule_group_id, rule_member_ids, rule_album_ids, rule_album_none, rule_exclude_album_ids, rule_exclude_album_none, rule_tag_ids, rule_exclude_tag_ids) on public.templates to authenticated;`
  і такий самий `grant update (…)`. RPC — `security invoker`, тож колонкові права потрібні. Цілісність тримають check-и й тригери.
- Нові функції: `revoke execute … from public, anon; grant execute … to authenticated` (повна сигнатура).

### 1.5 Підбір карток — у SQL (обрано)
**Чому SQL, а не TS через PostgREST:**
- прогрес і обкладинки плиток рахує `template_list` для **всіх** темплейтів одним запитом (у тому числі «Чия колекція» для друзів). У TS довелося б для кожного динамічного темплейту тягнути всі картки гурту;
- «Заморозити» й перегляд мають давати той самий набір, що й список. Одна SQL-функція — одне джерело правди;
- живий перегляд у формі викликає ту саму функцію з параметрами форми, тож форма показує те, що потім буде на сторінці;
- `or=`-рядки PostgREST з виключеннями (`not.ov`, `not.in`) і юнітами складні, і в них легко зробити ін'єкцію чи помилку з `null` (`scopeFilters` для цього має окремі тести).

**Функція-ядро** `template_rule_match(p_group_id uuid, p_member_ids uuid[], p_album_ids uuid[], p_album_none boolean, p_exclude_album_ids uuid[], p_exclude_album_none boolean, p_tag_ids uuid[], p_exclude_tag_ids uuid[]) returns setof uuid` — `language sql stable security invoker set search_path = ''`. Ескіз (фінальний SQL пише developer):
```sql
select c.id from public.cards c
 where c.group_id = p_group_id
   -- учасниці: {} = усі (разом із «Уся група»); інакше одиночна АБО юніт із будь-якою з них
   and (cardinality(coalesce(p_member_ids,'{}')) = 0
        or c.member_id = any(p_member_ids)
        or exists (select 1 from public.card_members cm
                    where cm.card_id = c.id and cm.member_id = any(p_member_ids)))
   -- альбоми, «Лише вибрані»
   and ((cardinality(coalesce(p_album_ids,'{}')) = 0 and not coalesce(p_album_none,false))
        or c.album_id = any(p_album_ids)
        or (coalesce(p_album_none,false) and c.album_id is null))
   -- альбоми, «крім» — NULL-безпечно! (c.album_id = any(...) для null дає null, і `not null` відкинув би «Інше»)
   and (c.album_id is null or not (c.album_id = any(coalesce(p_exclude_album_ids,'{}'))))
   and not (coalesce(p_exclude_album_none,false) and c.album_id is null)
   -- теги: будь-який із включених; жодного з виключених (виключення сильніше)
   and (cardinality(coalesce(p_tag_ids,'{}')) = 0
        or exists (select 1 from public.card_tags ct where ct.card_id = c.id and ct.tag_id = any(p_tag_ids)))
   and not exists (select 1 from public.card_tags ct
                    where ct.card_id = c.id and ct.tag_id = any(coalesce(p_exclude_tag_ids,'{}')))
```
⚠️ Через `set search_path` Postgres не вбудовує (inline) SQL-функцію, але на масштабі проєкту (сотні карток на гурт) це не має значення.

**Ліміт карток.** У звичайного темплейту 100 карток на розділ, 50 розділів і 1000 загалом. Для динамічного пропоную:
- **1000 карток загалом**. Це `max-rows` Supabase і верхня межа одного RPC;
- **без ліміту на розділ**: один альбом може мати понад 100 версій;
- `save_dynamic_template` відхиляє правило, під яке **зараз** підходить понад 1000 карток (`kyo:template_too_big`). Каталог росте, тож пізніше кількість може перевищити 1000. Тоді перегляд показує перші 1000 (новіші альбоми першими) і попередження «Під правило підходить N карток, показано 1000 — звузьте правило». Прогрес у списку рахує всі N.

### 1.6 RPC: нові й змінені
1. **`template_rule_items(p_owner uuid, p_group_id uuid, p_member_ids uuid[], p_album_ids uuid[], p_album_none boolean, p_exclude_album_ids uuid[], p_exclude_album_none boolean, p_tag_ids uuid[], p_exclude_tag_ids uuid[], p_limit int default 1000)`** — нова, `stable security invoker`.
   - Повертає ту саму форму, що й `template_items`, але без `section_id/position`: `card_id, caption, image_path, group_id, group_name, group_kind, member_id, member_name, album_id, album_title, status, member_ids, member_names`. До неї додаються `album_year smallint, album_release_date date, album_cover_path text, matched_total int` (`count(*) over ()` до `limit`).
   - `p_limit` обмежується `least(greatest(coalesce(p_limit,1000),1),1000)`.
   - Порядок: альбоми `a.year desc nulls last, a.release_date desc nulls last, a.title collate "uk-x-icu", a.id`, «Інше» (`album_id null`) в кінці, далі `c.created_at desc, c.id`. Остаточний порядок карток у розділі робить TS; SQL-порядок важливий лише для обрізання на 1000.
   - Використовують: перегляд темплейту (сервер передає правило з `getTemplate`), живий перегляд у формі (браузер, `p_limit = 60`), «Заморозити» (сервер).
2. **`save_dynamic_template(p_id uuid, p_title text, p_description text, p_group_id uuid, p_member_ids uuid[], p_album_ids uuid[], p_album_none boolean, p_exclude_album_ids uuid[], p_exclude_album_none boolean, p_tag_ids uuid[], p_exclude_tag_ids uuid[]) returns uuid` — нова, `security invoker`.
   - `p_id null` → `insert … kind = 'dynamic'`.
   - Інакше `update … where id = p_id and kind = 'dynamic' returning id`. Нуль рядків → `kyo:template_not_found` (42501): не автор або це звичайний темплейт.
   - Перевірку посилань і нормалізацію робить тригер 1.3.1. Після запису: `select count(*) from template_rule_match(...)`, якщо більше 1000 → `kyo:template_too_big` (транзакція відкочується).
3. **`freeze_template(p_id uuid, p_sections jsonb) returns uuid`** — нова, `security invoker`.
   - `update templates set kind = 'manual', rule_group_id = null, масиви = '{}', прапорці = false where id = p_id and kind = 'dynamic' returning id, title, description`. Нуль рядків → `kyo:template_not_found`.
   - Далі `return public.save_template(v_id, v_title, v_description, p_sections)`: перевикористовуємо наявні перевірки й вставку. Усе відбувається в одній транзакції.
   - Розділи (`p_sections`) будує сервер у TS (див. 3.2) з `template_rule_items` безпосередньо перед викликом.
4. **`save_template`** (`create or replace`, сигнатура та сама). На початку `update` додається умова `and kind = 'manual'`. Для динамічного темплейту функція кидає `kyo:template_kind_mismatch` (23514) і не оновлює назву мовчки.
5. **`template_list`** — змінюється `returns table`, тож потрібні `drop function` і `create` (попередження вже є в коментарі міграції `…13`). Нові колонки **в кінці**: `kind text, rule_group_id uuid, rule_group_name text, rule_missing boolean` (true, якщо гурту вже немає). Для `kind = 'dynamic'`:
   - `total/have/shipping` рахуються через `template_rule_match(t.rule_*)` з `left join collection_items` власника `p_owner`;
   - `sections` = кількість різних альбомів + 1, якщо є «Інше»;
   - `cover_paths` = перші 4 картки в порядку з п. 1.
   Для `manual` усе як зараз. Аргументи ті самі, тож старий код між міграцією й деплоєм працює (зайві колонки ігнорує).
6. `template_items` **не змінюється**: для динамічного темплейту вона просто повертає 0 рядків.

### 1.7 Сумісність і порядок застосування
Міграція **сумісна** зі старим кодом. Нові колонки мають значення за замовчуванням, тож вставка `(title, description)` дає `manual`. `save_template` має ту саму сигнатуру. У `template_list` нові колонки дописані в кінець. До деплою динамічних темплейтів не існує. Тому порядок такий: **міграція до пушу → деплой**. Окремої міграції-«прибирання» не потрібно.

Файл: `supabase/migrations/20261222000000_dynamic_templates.sql` (ідемпотентний: `add column if not exists`, `drop constraint if exists` + `add`, `drop trigger if exists`, `create or replace`, для `template_list` — `drop function if exists` + `create`; наприкінці `notify pgrst, 'reload schema'`; закоментований блок відкату).

---

## 2. Інтерфейс

### 2.1 `/templates/new`: перемикач
- Над формою — `PillTabs` з посиланнями «Звичайний» (`/templates/new`) і «Динамічний» (`/templates/new?kind=dynamic`). Це посилання, тож модалка незбережених змін (`useUnsavedChanges`, перехоплення `<a>`) спрацює сама. Окремого діалогу не потрібно.
- `new/page.tsx` передає `searchParams` (Promise, без `await`) у `NewTemplateContent`. Там: `kind === 'dynamic'` → `DynamicTemplateEditor mode="create"`, інакше наявний `TemplateEditor`.
- Для динамічного завантажуємо ще `listTags()`.

### 2.2 Форма правила (`DynamicTemplateEditor`, клієнтський)
Розкладка: ліворуч поля, праворуч від `xl` — sticky-колонка живого перегляду (як «Уже є в каталозі» на `/add`). Нижче `xl` перегляд іде під формою.

1. **Назва** й **Опис** — як у ручному редакторі (ті самі ліміти, ті самі класи `inputClasses` / `labelClasses`).
2. **Гурт** (обов'язково): `SelectMenu` single, `searchable`, з мініатюрами (як у формі картки, етап 23b). При зміні гурту скидаються учасниці й альбоми (вони прив'язані до гурту), теги лишаються. Без гурту → `invalid` + «Оберіть гурт».
3. **Учасниці**: `SelectMenu multiple`, порожньо = «Усі учасниці». Підказка: «Юніт-картки з вибраною учасницею теж входять». Для соло-гурту поле не показується.
4. **Альбоми**: `SegmentedControl` «Усі альбоми / Лише вибрані».
   - «Усі альбоми»: `SelectMenu multiple` «Крім альбомів» з пунктом «Інше» (значення `none`) першим, далі альбоми гурту від новіших (`compareAlbumsByRelease`). Підпис «Наприклад, японські релізи».
   - «Лише вибрані»: `SelectMenu multiple` «Альбоми» з тим самим списком. Порожній вибір → «Оберіть хоча б один альбом або „Інше“».
   - Перемикання режиму переносить вибір у інший список (включення ↔ виключення). Так ніхто не опиниться з обома списками одночасно.
5. **Теги**: два `TagPicker` у керованому режимі (`onChange`, `max = 20`, `primaryMode="filter"` — чипи «Альбом, POB, Other»):
   - «Будь-який із тегів» (порожньо = без обмеження);
   - «Без тегів» (наприклад, JP).

   Кожному пікеру передаємо `tags` **без** тегів, уже вибраних в іншому списку. Так тег неможливо вибрати в обох, і `TagPicker` змінювати не треба.
6. **Підсумок правила** людською мовою під полями (`describeRule`, див. 3.1). Наприклад: «IVE · Gaeul · усі альбоми, крім Wave · з тегом POB · без JP».
7. Кнопки: «Зберегти» (вимкнена, якщо `validateRule` повертає помилки або в перегляді більше 1000 карток), «Скасувати»; у режимі `edit` ще «Видалити темплейт» (наявний `deleteTemplate` + `ConfirmDialog` з `savesCount`).
8. Незбережені зміни: `useUnsavedChanges(isRuleStateDirty(baseline, state) && !saved)`.

**Живий перегляд** (`DynamicPreview` + хук `useRulePreview`):
- debounce 400 мс після зміни правила (як `use-catalog-matches.ts`). Браузерний `supabase.rpc('template_rule_items', { p_owner: <я>, …, p_limit: 60 })`. Відповіді, що прийшли пізніше за новіший запит, відкидаються (лічильник запиту);
- без гурту — «Оберіть гурт, щоб побачити картки»;
- показує «Зараз підходить: **N** карток» (`matched_total`, правильна множина), коротку розбивку за розділами («Love Dive · 12, Eleven · 8, Інше · 3» з перших 60 або «…»), сітку мініатюр перших 60 (`CardImage`, `sizes="72px"`, без накладок статусу) і «Показано 60 з N»;
- N = 0 → «Зараз під правило не підходить жодна картка. Темплейт можна зберегти — картки з'являться, коли їх додадуть у каталог»;
- N > 1000 → попередження «Забагато карток (N): максимум 1000 — звузьте правило», «Зберегти» вимкнено;
- помилка → «Не вдалося завантажити перегляд» (збереження не блокує).

### 2.3 Редагування `/templates/[id]/edit`
`EditTemplateContent`: якщо `template.kind === 'dynamic'` → `DynamicTemplateEditor mode="edit"`. Початковий стан — `ruleFormFromTemplate(template.rule, catalog)`, функція повертає `{ state, dropped }`. Посилання на видалені сутності прибираються зі стану, а над формою показуємо `InlineAlert tone="warning"`: «Частина правила посилалась на видалене з каталогу: тег „JP“, альбом … — їх прибрано. Перевірте й збережіть». Імена видалених невідомі, тому пишемо «тег (видалено)». Якщо видалено гурт, поле «Гурт» порожнє, і його треба обрати знову. Чужому темплейту — `notFound()`, як зараз.

### 2.4 Сторінка темплейту (`TemplateView`)
- Гілка `kind === 'dynamic'`: замість `listTemplateItems` викликається `listRuleItems(template.rule, owner.id)` (server, `cache`). Потім `buildDynamicSections(items)` (3.1) дає синтетичні `TemplateSection[]` і `TemplateItem[]`, а далі наявні `buildTemplateView` і `TemplateSection`. Розділ: id `album:<uuid>` / `none`, назва = назва альбому / `NO_ALBUM_LABEL`, обкладинка й рік — як у розділів «з альбому».
- Шапка: біля назви `Badge` «Динамічний» (іконка lucide, наприклад `Sparkles`; без сирих кольорів). Під описом — рядок чипів правила (`Chip`, `describeRuleChips`): включення звичайні, виключення з префіксом «без» / «крім», видалене — з тоном попередження.
- Дії автора: «Змінити правило» (→ `/templates/<id>/edit`, замість «Редагувати») і «Заморозити» (`ConfirmForm` з server action `freezeTemplate`). Підтвердження: «Заморозити темплейт? Він стане звичайним із поточними N картками в M розділах. Нові картки каталогу більше не додаватимуться самі. Скасувати це не можна.» Кнопка підтвердження — «Заморозити». Після успіху — redirect на `/templates/<id>`, де темплейт уже звичайний і є «Редагувати».
- Попередження про посилання на видалене (`ruleWarnings`): `InlineAlert tone="warning"` «Правило посилається на видалені з каталогу: … » + для автора посилання «Змінити правило», для інших — «Автор має оновити правило». Якщо видалено гурт, розділів немає, показуємо лише попередження (не «порожньо»).
- Порожній результат без видалених посилань: `EmptyState` «Зараз під правило не підходить жодна картка» + опис «Нові картки з'являться тут самі»; для автора — «Змінити правило».
- `matched_total > 1000` → `InlineAlert` «Під правило підходить N карток, показано перші 1000. Звузьте правило.»
- Таби «Усі · Бракує», легенда, прогрес, «Чия колекція», «Додати до моїх» — без змін (працюють через `template_list` і синтетичні розділи).

### 2.5 Плитки в списках (`TemplateTile`)
- `t.kind === 'dynamic'`: `Badge` «Динамічний» поруч із назвою. Підпис «Динамічний · IVE · 3 розділи · 57 карток». `rule_missing` → «Гурт видалено». Мозаїка — з `cover_paths`, як зараз.
- Для автора посилання «Редагувати» веде на той самий `/edit` (там динамічна форма). Текст лишається «Редагувати».

### 2.6 Вигляд для друга
`/u/<x>/templates/<id>` — та сама гілка `TemplateView` з `owner = друг`: `template_rule_items(p_owner = друг)`, кольори й прогрес за колекцією друга. Кнопки «Змінити правило» / «Заморозити» бачить лише автор, решта — «Додати до моїх» / «Прибрати з моїх». Попередження про видалене бачать усі, текст для не-автора інший.

### 2.7 Server actions (`src/app/(app)/templates/dynamic-actions.ts`, `'use server'`)
- `saveDynamicTemplate(id: string | null, payload: unknown)`: `requireUser` → uuid → `validateDynamicPayload` → `rpc('save_dynamic_template', …)` → `revalidateTemplates()` → `{ ok: true, id }`. Клієнт робить `router.push('/templates/<id>')`, як ручний редактор.
- `freezeTemplate(formData)` (для `ConfirmForm`):
  1. `requireUser`, `getTemplate(id)` — автор і `kind = 'dynamic'`, інакше помилка;
  2. `listRuleItems(rule, user.id)`;
  3. `matched_total > 1000` → помилка «Забагато карток для заморожування»;
  4. `freezePayload(items)` (3.2) → `validateTemplatePayload` (наявний) → `rpc('freeze_template', { p_id, p_sections })`;
  5. `revalidateTemplates()` → `redirect('/templates/<id>')` поза `try`.

  Помилка показується через `useActionState` у маленькому клієнтському компоненті `FreezeTemplateButton` (`role="alert"`).
- Ні додавання картки в каталог, ні її редагування не потребує `revalidate` темплейтів: сторінки динамічні (`connection()` через `requireUser`), кешу даних немає.

---

## 3. Чиста логіка (`src/lib/templates/*`, тестується Vitest)

### 3.1 `rule.ts`
- Тип `TemplateRule = { groupId: string; memberIds: string[]; albumMode: 'all' | 'only'; albumIds: string[]; albumNone: boolean; excludeAlbumIds: string[]; excludeAlbumNone: boolean; tagIds: string[]; excludeTagIds: string[] }`.
- `ruleFromRow(row)` (колонки `rule_*` → `TemplateRule`, режим виводиться з даних) і `ruleToRpcArgs(rule)` (`p_*`; у режимі `all` включення порожні, у `only` — виключення порожні; uuid у нижньому регістрі, без дублікатів).
- `TEMPLATE_RULE_LIMITS = { members: 50, albums: 100, tags: 20, cardsTotal: 1000, previewCards: 60 }`.
- `validateRule(rule, { groupKind })` → список помилок українською: немає гурту; соло з учасницями; «Лише вибрані» без жодного; тег в обох списках; ліміти.
- `validateDynamicPayload(raw)`: назва й опис — спільний хелпер, винесений із `validation.ts` (`validateTitleDescription`), правило — не-uuid / не-масив / зайві поля → помилки, ін'єкційні рядки відкидаються (`isUuid`).
- `ruleWarnings(rule, catalog: { groups, members, albums, tags })` → `{ groupMissing: boolean; missing: { kind: 'member' | 'album' | 'tag'; role: 'include' | 'exclude'; id }[] }`. Видаленою вважається й учасниця чи альбом, що вже належить іншому гурту (захист від ручного SQL).
- `ruleFormFromTemplate(rule, catalog)` → `{ state, dropped }` (2.3).
- `describeRuleChips(rule, catalog)` → `{ label, tone: 'include' | 'exclude' | 'missing' }[]` і `describeRule(...)`, той самий зміст одним рядком. Учасниці — за алфавітом (`sortMembers`), альбоми — від новіших, теги — за назвою (uk).
- `isRuleStateDirty(a, b)`: масиви порівнюються як множини; назва й опис — після `trim`.

### 3.2 `dynamic-sections.ts`
- `buildDynamicSections(items: RuleItem[]) → { sections: TemplateSection[]; items: TemplateItem[] }`:
  - альбоми за `compareAlbumsByRelease` (новіші вгорі), «Інше» завжди останнє;
  - картки в розділі: підпис учасниць (`member_names`, uk; «Уся група» в кінці) → `caption` (uk) → `card_id`. Це дзеркало `compareCardsInAlbum`, але для `member_names`;
  - `position` синтетичні (1..n). Порожніх розділів немає.
- `freezePayload(items, albumTitles)` → `{ title, album_id, card_ids }[]`. Порядок той самий. Розділ, де понад 100 карток, ділиться на «Назва (1)», «Назва (2)»… Назва обрізається так, щоб із суфіксом вийшло ≤ 100 символів. Понад 50 розділів → `{ ok: false, reason: 'too_many_sections' }`. Понад 1000 карток → `{ ok: false, reason: 'too_many_cards' }`. Розділ «Інше» отримує `album_id null`, альбомні — `album_id` (обкладинка в ручному темплейті).

### 3.3 Граничні випадки (кожен — тест або пункт REPORT)
| Випадок | Очікування |
|---|---|
| Порожній результат | збереження дозволене; перегляд — EmptyState «картки з'являться самі»; плитка «0 карток», прогрес «—» |
| Гурт видалено | `template_list.rule_missing = true`, 0 карток; сторінка — попередження без EmptyState; форма редагування з порожнім гуртом; збереження без гурту неможливе |
| Соло-виконавець | поле учасниць приховане; тригер відкидає учасниць; усі картки соло входять (`member_id` = єдина учасниця) |
| Юніт (Gaeul + Yujin), правило «Gaeul» | входить; правило «Yujin» — теж; правило «Gaeul, Yujin» — входить **один раз** (`setof uuid` з `cards`, без дублювання) |
| «Уся група», правило з учасницею | **не** входить (як у фільтрах колекції) — див. питання 1 |
| Картка з тегами POB і JP, правило «POB» + «без JP» | не входить (виключення сильніше) |
| Картка без тегів, правило «без JP» | входить; правило «будь-який POB» — не входить |
| «Інше» в режимі «Усі альбоми» з «крім Wave» | картки без альбому **входять** (NULL-безпечне виключення) |
| «Усі альбоми» + «крім Інше» | лише альбомні картки |
| «Лише вибрані»: лише «Інше» | лише картки без альбому |
| Включення й виключення альбомів одночасно | неможливо в UI (режими); сервер — `templates_rule_albums_check` |
| Тег і в «будь-який», і в «без» | неможливо в UI; сервер — `templates_rule_tags_check` |
| Учасниця чи альбом іншого гурту в payload | `kyo:template_rule_bad_ref` |
| Понад 1000 при збереженні / згодом | збереження — `kyo:template_too_big`; згодом — показ 1000 + попередження; заморожування — відмова |
| Альбом із понад 100 картками при заморожуванні | розділ ділиться на «(1)», «(2)» |
| `manual → dynamic` прямим `update` | `kyo:template_kind_change` |
| `save_template` для динамічного | `kyo:template_kind_mismatch` |
| Вставка розділу в динамічний | `kyo:template_dynamic_sections` |
| Друг викликає `save_dynamic_template` / `freeze_template` для чужого | 42501 `kyo:template_not_found` (RLS update) |

---

## 4. Файли

### Створити
| Файл | Призначення |
|---|---|
| `supabase/migrations/20261222000000_dynamic_templates.sql` | колонки, check-и, тригери, `template_rule_match`, `template_rule_items`, `save_dynamic_template`, `freeze_template`, оновлені `save_template` і `template_list`, гранти |
| `supabase/dev/24_precheck.sql` | знімок «до» (`json_build_object`: кількість `templates`/`template_sections`/`template_cards`/`template_saves`, сума позицій, `has_column_privilege` на нові колонки — має бути false/помилка до міграції) |
| `supabase/dev/24_report.sql` | `do $$ … raise exception 'REPORT …' $$` з перевірками з 3.3 і правами (`t* = true`), усе відкочується. Перед перевірками — `set constraints all immediate` (юніти, HANDOFF §5.19) |
| `src/lib/templates/rule.ts` (+ `rule.test.ts`) | 3.1 |
| `src/lib/templates/dynamic-sections.ts` (+ `.test.ts`) | 3.2 |
| `src/lib/templates/dynamic.migration.test.ts` | статична перевірка міграції: ліміти = `TEMPLATE_RULE_LIMITS`; кожна нова функція має `security invoker`, `set search_path = ''` і `revoke execute … from public, anon`; у міграції немає `references public.(members\|albums\|tags\|groups)` для `rule_*` (свідомо без FK); NULL-безпечне виключення альбомів (`c.album_id is null or`); `drop function if exists public.template_list(uuid, text, uuid)` перед `create` |
| `src/lib/templates/rule-queries.ts` | `server-only`: `listRuleItems(rule, ownerId)` (`cache`) → `{ items, matchedTotal, error }` |
| `src/lib/templates/rule-preview-client.ts` | браузерний виклик `template_rule_items` з `p_limit = 60` (як `editor-queries.ts`) |
| `src/app/(app)/templates/dynamic-actions.ts` (+ `.test.ts` з моком Supabase, як `actions.test.ts`) | `saveDynamicTemplate`, `freezeTemplate` |
| `src/components/templates/dynamic/dynamic-template-editor.tsx` | форма 2.2 |
| `src/components/templates/dynamic/rule-fields.tsx` | поля гурт / учасниці / альбоми / теги (керовані) |
| `src/components/templates/dynamic/dynamic-preview.tsx` + `use-rule-preview.ts` | живий перегляд |
| `src/components/templates/dynamic/rule-chips.tsx` | чипи правила + попередження (сторінка темплейту) |
| `src/components/templates/dynamic/freeze-template-button.tsx` | `ConfirmForm` + `useActionState` |

### Змінити
| Файл | Зміна |
|---|---|
| `src/lib/types/template.ts` | `TemplateKind`; `TemplateSummary` += `kind, rule_group_id, rule_group_name, rule_missing`; `TemplateDetail` += `kind`, `rule: TemplateRule \| null`; `RuleItem` (рядок `template_rule_items`) |
| `src/lib/templates/queries.ts` | `getTemplate` вибирає `kind, rule_*` і заповнює `rule` через `ruleFromRow` |
| `src/lib/templates/validation.ts` | винести `validateTitleDescription` (поведінка без змін, наявні тести зелені) |
| `src/lib/templates/errors.ts` (+ тести) | op `'freeze'`; коди: `kyo:template_rule_bad_ref` → «Правило посилається на видалене з каталогу — оновіть сторінку»; `kyo:template_rule_solo_members`; `kyo:template_too_big` для dynamic → «Під правило підходить понад 1000 карток — звузьте його»; `kyo:template_kind_mismatch` / `kyo:template_kind_change` / `kyo:template_dynamic_sections` → «Тип темплейту змінився — оновіть сторінку»; freeze too big → «Забагато для звичайного темплейту (максимум 50 розділів і 1000 карток) — звузьте правило» |
| `src/lib/templates/limits.ts` | без змін (`TEMPLATE_RULE_LIMITS` — у `rule.ts`, або тут поруч — на розсуд developer) |
| `src/app/(app)/templates/new/page.tsx`, `new-template-content.tsx` | `searchParams` → вибір редактора, `PillTabs` «Звичайний / Динамічний», `listTags()` |
| `src/app/(app)/templates/[id]/edit/edit-template-content.tsx` | гілка `kind === 'dynamic'` (+ `listTags`) |
| `src/components/templates/template-view.tsx` | гілка dynamic (2.4): бейдж, чипи, попередження, «Змінити правило», «Заморозити»; каталожні списки (`listGroups`, `listAllMembers`, `listAllAlbums`, `listTags` — усі `cache`) — лише для dynamic |
| `src/components/templates/template-tile.tsx` (+ тест) | бейдж і підпис для dynamic |
| `src/lib/metadata/titles.ts` | за потреби — заголовок «Новий динамічний темплейт» (необов'язково) |
| `docs/plan.md` | модель (`templates.kind` + `rule_*`), RPC, обмеження (м'які посилання, 1000) |
| `HANDOFF.md` | після завершення: етап 24, міграція, нюанси |
| `src/lib/templates/templates.migration.test.ts` | без змін (читає лише `…13`) |

Ручний редактор (`TemplateEditor`, `editor-state.ts`) **не змінюється**.

---

## 5. Кроки реалізації
1. ✅ Перечитати `node_modules/next/dist/docs/01-app/03-api-reference/04-functions/{connection,redirect,revalidatePath}.md`, `02-guides/forms.md` (`useActionState` з `ConfirmForm`) і `.claude/skills/frontend-design`. Context7 `/supabase/supabase-js`: `rpc()` іде POST-ом, масиви JS у тілі мапляться на `uuid[]`, результат RPC обмежений `max-rows` 1000 (перевірено планувальником).
2. ✅ **Міграція** `20261222000000_dynamic_templates.sql` + `24_precheck.sql` + `24_report.sql`. Ескізи SQL — у розділі 1.
3. ✅ Чиста логіка з тестами: `rule.ts`, `dynamic-sections.ts`, `validateTitleDescription`, `errors.ts`, `dynamic.migration.test.ts`. `npm run test`.
4. ✅ Типи, `getTemplate`, `rule-queries.ts`, `rule-preview-client.ts`, `dynamic-actions.ts` (+ тести).
5. ✅ UI: `RuleFields`, `DynamicPreview`, `DynamicTemplateEditor`; `/templates/new` (таби) і `/edit` (гілка).
6. ✅ UI: `TemplateView` (гілка dynamic, чипи, попередження, «Заморозити»), `TemplateTile`.
7. ✅ `npm run lint`, `npm run test`, `npm run build` (без `blocking-prerender-*`, без «1 issue»).
8. Claude застосовує міграцію (HANDOFF §3, §5.10, §5.20):
   - `24_precheck.sql` → знімок «до»;
   - вставити міграцію (хеш нормалізованого тексту) → Run;
   - знімок «після» (кількості збігаються, усі наявні темплейти мають `kind = 'manual'`);
   - `24_report.sql` → усі `true`.

   Міграцію застосовуємо **до пушу**: вона сумісна, і старий код працює з новим `template_list`.
9. Перевірка в браузері (розділ 6), потім `docs/plan.md` і `HANDOFF.md`. Коміт — за командою користувача, потім push.

---

## 6. Як перевірити

### Vitest
- `rule.test.ts`:
  - `ruleFromRow` / `ruleToRpcArgs` в обидва боки, режим альбомів виводиться правильно; у режимі `all` включення в args порожні;
  - `validateRule`: усі помилки з 3.3; `validateDynamicPayload` — не-uuid, верхній регістр (нормалізація), дублікати, ін'єкційний рядок у `groupId`, зайві ліміти;
  - `ruleWarnings`: видалений гурт / учасниця / альбом / тег, учасниця з іншого гурту;
  - `ruleFormFromTemplate` прибирає видалене й повертає `dropped`;
  - `describeRuleChips`: порядок і тони;
  - `isRuleStateDirty`: перестановка масиву → false, нова учасниця → true.
- `dynamic-sections.test.ts`:
  - альбоми 2024-05, 2024-01, 2023, без року + «Інше» → 2024-05 → 2024-01 → 2023 → без року → Інше;
  - порядок карток (учасниці uk, юніт «Gaeul, Yujin» поміж одиночних за підписом, «Уся група» в кінці);
  - `freezePayload`: 101 картка → «Назва (1)» (100) і «Назва (2)» (1); довга назва з суфіксом ≤ 100; 51 розділ → `too_many_sections`; «Інше» без `album_id`; порядок збережено.
- `errors.test.ts`: нові коди. `template-tile.test.ts`: бейдж «Динамічний» і «Гурт видалено». `dynamic-actions.test.ts`: не автор / не dynamic / понад 1000 → помилки; успіх викликає `freeze_template` з payload з `freezePayload`.
- `dynamic.migration.test.ts`: див. «Файли».

### SQL (`24_report.sql`, одним `do $$ … raise exception 'REPORT …' $$`)
- Права:
  - `has_column_privilege('authenticated', 'public.templates', 'rule_member_ids', 'UPDATE')` = true;
  - для `anon` — false;
  - TRUNCATE на `templates` для `authenticated` — false;
  - `proacl` нових функцій без `anon` / `public`.
- Від імені автора A (`set local role authenticated` + `request.jwt.claims`) на справжньому гурті з юніт-карткою чи тестових `[seed]`-даних:
  - кожен рядок таблиці 3.3: очікувана наявність / відсутність конкретної картки в `template_rule_match`;
  - `save_dynamic_template` — створення, повторне збереження (id той самий, `template_saves` друга лишились), bad_ref, соло з учасницями, обидва режими альбомів одночасно → check, понад 1000 (через `p_limit`-незалежний підрахунок — штучно не відтворити, тож перевірити лише текст функції / пропустити);
  - `template_list` для dynamic: `total` = `count(template_rule_match)`, `have` = перетин із `have` власника, `sections`, `rule_missing`;
  - `freeze_template`: після виклику `kind = 'manual'`, правило очищене, розділи й картки вставлені, `template_saves` збережено; повторний freeze → `kyo:template_not_found`; `save_template` на dynamic → `kind_mismatch`; `update templates set kind = 'dynamic'` на manual → `kind_change`; `insert template_sections` у dynamic → `dynamic_sections`.
- Від імені B: `save_dynamic_template(<T A>)` / `freeze_template(<T A>)` → 42501; `template_rule_items(p_owner = B)` — статуси колекції B.

### Браузер (`npm run dev`, Claude in Chrome на localhost; справжні картки не змінювати, тестові темплейти видалити наприкінці)
1. `/templates/new`: таби «Звичайний / Динамічний». Перехід із заповненою формою → модалка незбережених змін.
2. Динамічний: IVE → Gaeul → «Усі альбоми» → тег POB. Перегляд оновлюється без кнопки й показує «Зараз підходить: N». Юніт-картка з Gaeul (якщо є) у перегляді є. Додати «Без тегів: JP» (тестовий тег) → N зменшилось. «Крім альбомів: …» → альбом зник, «Інше» лишилось. «Лише вибрані: Інше» → лише неальбомні.
3. Соло-виконавець → поле учасниць зникло. Без гурту → «Зберегти» неактивна, підказка.
4. Зберегти → сторінка: бейдж «Динамічний», чипи правила, розділи від новішого альбому, «Інше» внизу, зелені / жовті накладки, прогрес лише `have`, таб «Бракує».
5. Додати в каталог нову картку, що підходить (тестову) → перезавантажити темплейт: вона з'явилась без редагування. Видалити тестову картку → зникла.
6. Плитки `/templates`, `/catalog/templates`: бейдж, «Динамічний · IVE · M розділів · N карток», мозаїка.
7. Другий акаунт (або `/u/<друг>/templates/<id>` і «Чия колекція»): кольори за колекцією друга; немає «Змінити правило» / «Заморозити»; «Додати до моїх» працює; `/templates/<id>/edit` → 404.
8. Створити тестовий тег, додати його у «Без тегів», видалити тег у `/add/tags` → сторінка темплейту показує попередження, а не порожнечу; `/edit` — повідомлення «прибрано» і правило без тегу.
9. «Заморозити» → модалка з N і M → підтвердити → звичайний темплейт з тими самими розділами й картками, кнопка «Редагувати» відкриває ручний редактор. Нова картка каталогу більше не з'являється.
10. Помилки: зберегти правило з учасницею, яку щойно видалили в іншій вкладці (якщо вийде відтворити), → зрозумілий текст.
11. Світла й темна теми; вузька ширина (DevTools-емуляція): перегляд під формою, чипи переносяться; немає червоного «1 issue».

---

## 7. Ризики
- **Ліміт 1000 і прямий запис `rule_*`** (поза RPC `save_dynamic_template`) його обходить: свідоме рішення, перевірку в тригер не додаємо. Перегляд усе одно обрізає до 1000 з попередженням.
- **М'які посилання** (без FK): цілісність тримають тригер при записі й попередження при читанні. Прямий SQL в обхід тригера неможливий: тригер діє на всі записи.
- **Висяче id після видалення каталогу** нічого не розширює, бо видаляти можна лише сутності без карток. Окремо тег, створений заново з тією ж назвою, правилом не підхоплюється — попередження підкаже.
- **Заморожування й гонка**: картка, додана між читанням і `freeze_template`, не потрапить у знімок. Це прийнятно (знімок на момент натискання).
- **Продуктивність `template_list` 'all'**: для кожного динамічного темплейту — підбір у межах одного гурту (сотні карток). Перемикач людей викликає його ≤ 4 разів. Дрібниця для Postgres. SQL-функція з `set search_path` не вбудовується, але це на масштабі не відчутно.
- **Зміна `returns table` у `template_list`** потребує `drop` + `create` в одній транзакції. Між ними старий код не бачить функції лише мілісекунди (міграція — один запуск).
- **Понад 1000 карток** з часом — показуємо 1000 і попередження; прогрес у списку рахує всі. Невелика розбіжність свідома.

---

## 8. Питання до користувача
1. **Картки «Уся група» в темплейті з вибраною учасницею.** Якщо вибрано Gaeul, чи входять групові картки IVE (без конкретної учасниці)?
   *Рекомендація:* **ні**, як у фільтрах колекції. Хто хоче групові, вибирає «Усі учасниці».
2. **Правило зараз підходить для понад 1000 карток.**
   *Рекомендація:* не давати зберегти (повідомлення «звузьте правило»). Якщо каталог виріс пізніше — показувати 1000 новіших і попередження.
3. **Заморожування, коли в альбомі понад 100 карток** (ліміт розділу звичайного темплейту).
   *Рекомендація:* автоматично ділити на «Love Dive (1)», «Love Dive (2)». Якщо розділів виходить понад 50 — відмовити з поясненням.
4. **Перетворення звичайного темплейту на динамічний.**
   *Рекомендація:* **не робимо** — лише новий динамічний. Зворотний шлях (динамічний → звичайний) уже є: «Заморозити».
5. **Де кнопка «Заморозити».**
   *Рекомендація:* у шапці сторінки темплейту поруч із «Змінити правило» (лише автор), з підтвердженням. Після заморожування лишаємось на сторінці темплейту, а не переходимо одразу в ручний редактор.

### Відповіді користувача (2026-12-17) — усі за рекомендаціями
1. Групові картки («Уся група») у темплейт учасниці **не входять** (лише її картки та юніти з нею).
2. Правило, що зараз дає понад 1000 карток, **не можна зберегти**; якщо каталог виріс пізніше — 1000 новіших + попередження.
3. «Заморозити» при розділі понад 100 карток — **ділити** на «Назва (1)», «Назва (2)»; понад 50 розділів — відмова з поясненням.
4. Звичайний → динамічний **не перетворюємо** (лише новий динамічний; назад — «Заморозити»).
5. «Заморозити» — у шапці темплейту поруч із «Змінити правило», лише автор, з підтвердженням; після — лишаємось на сторінці.

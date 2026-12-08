# Етап 19 (L, п. 2–3) — швидке «+» на фото і панель «Уже є в каталозі»

Джерело: `docs/feedback-03.md` п. 2 і 3. Міграцій немає.

## Мета
1. У каталозі (`/catalog`) додавати картку собі одним кліком: кругла кнопка «+» на фото відкриває меню з трьох статусів, вибір статусу одразу додає картку. Нативний `<select>` і кнопка «Додати» під плиткою зникають.
2. На `/add` праворуч від форми з'являється липка колонка «Уже є в каталозі». У ній мініатюри карток обраної комбінації гурт / учасниця / альбом, збіги за назвою підняті вгору, на кожній мініатюрі те саме «+». Кнопка «Додати картку» лишається біля форми.

---

## 1. Поточний стан (що є і що перевикористовуємо)

- **Плитка** `src/components/collection/card-tile.tsx` (серверна). У режимі `catalogAction` вона рендерить `<Link>` (фото + бейдж статусу `StatusPhotoBadge` зліва вгорі, для have підпис «У колекції»), а поза посиланням `<AddToCollection compact>` (нативний select і кнопка «Додати»). Панель плитки — `relative @container … lift-link`. Зірочка вітрини (`FeatureToggle`) лежить поза `<Link>`, має `absolute right-1 top-1 size-11` і всередині `PhotoBadge shape="circle"`. За цим зразком і робимо «+». У каталозі `feature` ігнорується, тож правий верхній кут фото вільний.
- **`AddToCollection`** (`add-to-collection.tsx`, client) викликає `addToCollection(prev, FormData)` з `cardId/status/quantity=1`. Використовується в трьох місцях: плитка каталогу (`compact`), `similar-cards.tsx` (`compact`) і `cards/[id]/my-item-panel.tsx` (повний варіант). Після етапу `compact` стає непотрібним, а повний варіант на сторінці картки лишається.
- **Server action** `addToCollection` (`src/app/(app)/cards/collection-actions.ts`) робить insert і `revalidatePath("/", "layout")`. Дубль дає `ALREADY_IN_COLLECTION_MESSAGE` (`lib/cards/errors.ts`). Action з `revalidatePath` повертає оновлене RSC-дерево в тій самій відповіді: на `/catalog` плитка перерендериться вже з `myStatus`, і `+` зникне сам. Клієнтський стан форми `/add` при цьому зберігається, бо дерево те саме (так працює вже зараз).
- **Popover**: `src/components/ui/select-menu.tsx` (`popover="auto"`, `showPopover()` + синхронний `place()`, перерахунок на `scroll` (capture) і `resize`, повернення фокусу в `onToggle`, захист від повторного відкриття `shouldIgnoreTriggerClick`). `popover-position.ts` → `placePopover(rect, viewport, height, minWidth)`, панель вирівняна лише по лівому краю тригера. `select-menu-logic.ts` → `moveActive`, `shouldIgnoreTriggerClick`.
- **Статуси**: `COLLECTION_STATUSES`, `STATUS_LABELS` (`lib/collection/status`). Іконки Check / Truck / Heart лежать у `status-badge.tsx` (мапа `ICONS` не експортована). Токени `text-have-ink / shipping-ink / wishlist-ink`, `text-photo-*`.
- **Форма `/add`**: `add-card-content.tsx` (server) → `<div className="max-w-2xl"><CardForm mode="create"/></div>`. `CardForm` (client) тримає `caption/groupId/memberId/albumId` у `useState` і рендерить `<form id>`, під ним `<SimilarCards>`, а нижче кнопку сабміту `form={formId}` (поза `<form>`). `CardForm mode="edit"` використовується в `cards/[id]/card-author-panel.tsx`, і його не чіпаємо.
- **`SimilarCards`** (`add/similar-cards.tsx`, client): debounce 400 мс, запит `catalog_cards` з **точною** комбінацією (без учасниці → `member_id is null`, без альбому → `album_id is null`), `limit(50)`, потім `collection_items` моїх статусів. Сортує `rankSimilarCards` (`lib/catalog/similar.ts`), але той **обрізає до `MAX_SIMILAR = 8`** (тести `similar*.test.ts` фіксують цей контракт). Помилки ігнорує мовчки. Блок показується лише тоді, коли знайдено хоч щось.
- **`CardImage`** вже `unoptimized`. `cn()`, `PhotoBadge`, `InlineAlert`, `Skeleton`, `menuItemClasses` (`menu-disclosure.tsx`) готові.

---

## 2. Дизайн рішення

### 2.1 Кнопка «+» і меню статусів (п. 2)
- **Тригер**: `<button type="button">` з `absolute right-1 top-1 size-11` (зона натиску 44px), усередині `PhotoBadge shape="circle" tone="accent" icon={Plus}`. Видима завжди, на ховері `ring-2 ring-photo-accent` (як у зірочки). Атрибути: `aria-label="Додати «{caption}» в колекцію"`, `aria-haspopup="menu"`, `aria-expanded`, `aria-controls`. Поки йде запит: `aria-disabled` (не `disabled`, щоб не губився фокус), іконка `Loader2 animate-spin motion-reduce:animate-none`.
- **Меню**: `<div popover="auto" role="menu" aria-label="Статус для «{caption}»">` у top layer. Воно не обрізається `overflow` панелі `/add` і плитки. Класи: `rounded-panel border border-line bg-surface p-1.5 shadow-pop`, `[&:popover-open]:flex flex-col`, мінімальна ширина 11rem. Зверху підпис `text-[12px] font-medium text-subtle` «Додати як», далі 3 рядки `role="menuitem"` (`<button>`, `menuItemClasses`), у кожному іконка статусу в `-ink` тоні й `STATUS_LABELS[s]`. Порядок береться з `COLLECTION_STATUSES` (have, shipping, wishlist).
- **Позиція**: `placePopover` з новим необов'язковим `align: "end"`. Панель вирівнюється по правому краю тригера, бо «+» стоїть праворуч і інакше меню виїжджало б за плитку. Вниз або вгору, притискання до країв 8px. Нижнього аркуша на телефоні немає: меню маленьке, позиція та сама на всіх ширинах. Позиція перераховується на `scroll` (capture, тож працює й для прокрутки всередині панелі `/add`) і на `resize`.
- **Клавіатура** (патерн WAI-ARIA menu button): Enter / Space / ArrowDown на тригері відкривають меню з фокусом на першому пункті, ArrowUp відкриває з фокусом на останньому. У меню ArrowDown/ArrowUp ходять по колу, Home/End стрибають на перший/останній пункт, Enter/Space активують пункт (нативна кнопка). Escape і світле закриття дає браузер. Tab закриває меню. Фокус тримаємо на пунктах через roving `tabIndex`, а не `aria-activedescendant`.
- **Фокус після закриття**: у `onToggle(closed)` фокус повертається на тригер, якщо він лишився в меню або на `body` (як у `SelectMenu`). Після вибору пункту тригер зникне, тому фокус **одразу при виборі** переводимо на посилання плитки. Для цього QuickAdd отримує `focusFallbackRef` або знаходить `closest("[data-quick-add-scope]")` → `a[href]`. Посилання в плитці лишається в DOM після перерендеру, тож фокус не губиться.
- **Додавання**: клік по пункту закриває меню і запускає `startTransition(addToCollection(...))` зі статусом і `quantity=1`. Повторні кліки блокує `busyRef`. Успіх: локальний стан `added = status`. Тригер зникає, на фото з'являється `StatusPhotoBadge` (для have підпис «У колекції») з `pointer-events-none`, у тій самій позиції, що й бейдж усередині посилання (`absolute left-3.5 top-3.5` відносно панелі плитки: падинг 8px + 6px). Є sr-only `role="status"` «Додано в колекцію: {статус}». На `/catalog` після перерендеру серверна плитка сама покаже бейдж уже всередині посилання, а QuickAdd розмонтується без стрибка.
- **Помилка**: коротке `role="alert"` повідомлення поверх фото (`absolute inset-x-2 top-12 rounded-control bg-danger-soft px-2 py-1 text-xs text-danger-ink shadow-pop`, як у `FeatureToggle`), зникає через 4 с, сітку не зсуває. Тригер лишається, можна спробувати ще раз. Якщо повернулося `ALREADY_IN_COLLECTION_MESSAGE` (картку додали в іншій вкладці), показуємо це повідомлення і викликаємо `router.refresh()`, щоб підтягнути справжній статус.
- **Розмітка**: QuickAdd лежить поруч із `<Link>` у панелі плитки, ніколи не всередині неї. Popover-панель теж поза `<a>`. Події не потрапляють у `Link`, бо в React-дереві це сусід, а не нащадок, тож навігація не запускається. `lift-link` не реагує на ховер «+», і так має бути.

### 2.2 Панель «Уже є в каталозі» (п. 3)
- **Розкладка `/add`** (лише `mode="create"`): `CardForm` рендерить сітку `grid gap-6 xl:grid-cols-[minmax(0,42rem)_minmax(20rem,26rem)]`. Ліва колонка — `<form>` і рядок кнопки сабміту (кнопка лишається одразу під формою). Права — `<aside aria-labelledby>` з панеллю. `add-card-content.tsx`: `max-w-2xl` → `max-w-[70rem]`, бо ліва колонка сама обмежена 42rem.
  - Breakpoint `xl` (вікно ≥ 1280, контент ≈ 1136px): 672 + 24 + 416 вміщаються, а мініатюри 3 у ряд виходять ≈ 120px. На `lg` (контент ≈ 896px) для двох колонок і 3 мініатюр місця замало.
  - Десктоп: `xl:sticky xl:top-6 xl:self-start xl:max-h-[calc(100dvh-3rem)] flex flex-col`. Список усередині: `min-h-0 flex-1 overflow-y-auto overscroll-contain`, з `-m-1 p-1`, щоб кільце фокусу не обрізалося (правило 7e).
  - Мобільний і < xl: порядок у DOM «форма → кнопка сабміту → панель», тож кнопка ніколи не опиняється під довгим списком. Список обмежено `max-h-[26rem] overflow-y-auto`. Над кнопкою сабміту (лише `xl:hidden`), якщо є збіги за назвою, з'являється коротке `InlineAlert tone="warning"` «Схожа картка вже є в каталозі» з посиланням-якорем «Переглянути» → `#catalog-matches`. Без цієї підказки користувач на телефоні не побачив би збігу під кнопкою.
- **Панель** (`Panel`-подібна: `rounded-panel border border-line bg-surface p-4`). Заголовок `h2` «Уже є в каталозі» і лічильник `tabular-nums`. Підзаголовок `text-xs text-muted` показує поточну комбінацію («IVE · Gaeul · Love Dive», без учасниці просто «IVE»).
- **Стани**:
  - гурт не обрано: іконка `BookOpen` (text-subtle) і текст «Оберіть гурт, учасницю й альбом — тут з'являться картки, що вже є»;
  - завантаження (debounce 400 мс + запит): 3–6 скелетонів `Skeleton aspect-[5/7]`, `aria-busy`;
  - 0 карток: «Таких карток ще немає»;
  - помилка запиту: `text-xs text-muted` «Не вдалося завантажити картки каталогу». Це не алерт, бо підказка не критична;
  - обрізано за лімітом: під списком «Показано {N} останніх — оберіть учасницю й альбом, щоб звузити».
- **Порядок і підсвічування**: розділ «Ймовірно, це та сама картка» (точні й схожі збіги, `ring-2 ring-warning` на плитці, заголовок `text-xs font-medium text-warning-ink`), далі розділ «Інші картки» (решта, нові першими). Без назви або без збігів показуємо один список без заголовків. Підпис на рівні розділу, а не на кожній мініатюрі, бо в мініатюрі ≈ 120px він не вміститься.
- **Мініатюра** `CatalogMatchThumb`: `<li>` з `relative @container rounded-tile border border-line bg-surface p-1.5 lift-link` і `data-quick-add-scope`. Посилання `<a href="/cards/{id}" target="_blank" rel="noopener">` (звичайне `<a>` або `Link` з `target`), у ньому `CardImage fit="cover" sizes="120px"` і назва в один рядок `truncate text-[12px] font-medium` з `title`. Доступна назва: alt = caption, плюс sr-only «(відкриється в новій вкладці)». Статус або «+» — як на плитці каталогу: є запис → `StatusPhotoBadge` (have = «У колекції») усередині посилання; немає → `QuickAdd` поза посиланням.
- Сітка мініатюр — `grid grid-cols-3 gap-2`. Тут свідомо не `CardGrid`, бо колонок рівно 3 за рішенням користувача. На дуже вузькому телефоні (< 360px) теж 3, мініатюри ≈ 95px, це прийнятно.

### 2.3 Дані панелі і передача стану форми
- Стан `groupId/memberId/albumId/caption` лишається в `CardForm`. Підіймати його в окремий батьківський компонент не можна: `AddCardContent` серверний, функцію-рендер-проп він передати не може. Тому:
  - новий хук `useCatalogMatches({ userId, groupId, memberId, albumId })` (client) викликається **в `CardForm`** і повертає `{ state: "idle"|"loading"|"ready"|"error", rows, mine, truncated, key }`. Хук переносить логіку запиту з `SimilarCards`;
  - `CardForm` рахує `ordered = orderCatalogMatches(rows, caption)` (`useMemo`). Результат іде і в `<CatalogMatchesPanel>`, і в мобільну підказку біля кнопки (потрібна кількість збігів). Через це хук живе в `CardForm`, а не в панелі.
- **Семантика фільтра — прогресивна** (рекомендація, див. питання 1): гурт обов'язковий, учасниця й альбом звужують вибірку лише тоді, коли вибрані (`""` = не фільтрувати). Соло: `memberId = soloMemberId`, тож результат той самий. Ліміт `limit(LIMIT + 1)`, де `CATALOG_MATCHES_LIMIT = 60`: зайвий рядок означає `truncated`. Порядок запиту `created_at desc`.
- `mine` — мої статуси (`collection_items` з `in(card_id)`, як зараз). Після QuickAdd панель оновлює `mine` через колбек `onAdded(cardId, status)` (обидва компоненти клієнтські), тож бейдж не зникне при повторному рендері.
- **Нова чиста функція** `orderCatalogMatches(rows, caption)` у `lib/catalog/similar.ts` повертає `{ likely: T[]; rest: T[] }`. У `likely` потрапляють спершу точні збіги, потім ті, у кого `captionSimilarity ≥ SIMILAR_THRESHOLD`; `rest` — усі інші. **Без обрізання до 8.** Поріг `SIMILAR_THRESHOLD = 0.3`: проходять «містить» (0.7) і Jaccard ≥ 0.5, а «Ver A» проти «Ver B» (0.2) не проходить. Порожня назва → `likely = []`, `rest` за датою. `rankSimilarCards` і `MAX_SIMILAR` лишаються, тести не ламаємо (див. питання 3).

---

## 3. Файли

### Створити
| Файл | Що |
|---|---|
| `src/components/ui/action-menu.tsx` (client) | Загальний «menu button»: тригер (render-проп або `triggerClassName` + `triggerContent` + `aria-label`), `items: {key, label, icon, iconClassName, onSelect}[]`, `heading?`, `align`. Робить Popover, `placePopover`, клавіатуру, roving tabindex, повернення фокусу, `shouldIgnoreTriggerClick`. Без бізнес-логіки. |
| `src/components/ui/action-menu-logic.ts` | Чисті функції: `nextMenuIndex(key, i, count)` з циклом по колу, Home/End. Тести. |
| `src/components/collection/quick-add.tsx` (client) | `QuickAdd({ cardId, caption, onAdded?, className? })`: «+» через `ActionMenu`, виклик `addToCollection`, стани pending/added/error, бейдж після успіху, live region, перенесення фокусу на посилання плитки. |
| `src/app/(app)/add/use-catalog-matches.ts` (client) | Хук запиту (debounce, скасування, `truncated`, `mine`, `markAdded`). |
| `src/app/(app)/add/catalog-matches-panel.tsx` (client) | Панель: заголовок, стани, розділи, сітка 3 у ряд, `CatalogMatchThumb`. |
| `src/components/ui/action-menu.test.ts`, `src/components/collection/quick-add.test.ts`, `src/app/(app)/add/catalog-matches-panel.test.ts`, `src/lib/catalog/order-matches.test.ts` | Див. §5. |

### Змінити
| Файл | Зміна |
|---|---|
| `src/components/ui/popover-position.ts` (+ `.test.ts`) | Необов'язковий параметр `align: "start" \| "end" = "start"`. Для `end`: `left = trigger.right - width`, далі те саме притискання. Старі виклики без змін. |
| `src/components/collection/status-badge.tsx` | Експортувати `STATUS_ICONS` (Check/Truck/Heart) і `STATUS_INK` (`text-have-ink`…) для меню. |
| `src/components/collection/card-tile.tsx` | Гілка `catalogAction` без `myStatus`: замість `<AddToCollection compact>` рендерити `<QuickAdd cardId caption />` після `{link}`. Панель отримує `data-quick-add-scope`. Коментар до пропа оновити («+» на фото). |
| `src/components/collection/add-to-collection.tsx` | Прибрати проп `compact` і його гілки (лишається для `my-item-panel.tsx`). Логіку `FormData` + виклик можна винести в `submitAddToCollection(cardId, status)` (у `quick-add.tsx` або окремий `lib/collection/add-client.ts`), щоб не дублювати. |
| `src/components/collection/collection-grid.tsx` | Лише коментар пропа `myStatuses` («немає запису — кнопка «+»»). |
| `src/app/(app)/cards/card-form.tsx` | `mode="create"`: двоколонкова сітка (§2.2), `useCatalogMatches` + `orderCatalogMatches`, `<CatalogMatchesPanel>` у `<aside id="catalog-matches">`, мобільна підказка над кнопкою. Імпорт `SimilarCards` прибрати. `mode="edit"` — розмітка як зараз (одна колонка). Щоб файл не розростався, розкладку можна винести в маленький `CreateLayout`. |
| `src/app/(app)/add/add-card-content.tsx` | `max-w-2xl` → `max-w-[70rem]`. |
| `src/lib/catalog/similar.ts` | `orderCatalogMatches`, `SIMILAR_THRESHOLD`. |
| `src/components/collection/card-tile.badges.test.ts` | Оновити (§5). |
| `docs/design.md` | Розділ «Етап 19»: «+» на фото, `ActionMenu`, панель `/add`; у §11 прибрати «плитку каталогу» зі списку нативних select-ів. |
| `HANDOFF.md` | Наприкінці: стан етапу, нюанси (§6). |

### Видалити
- `src/app/(app)/add/similar-cards.tsx`: логіка переїжджає в хук і панель. Інших імпортів, крім `card-form.tsx`, немає.

---

## 4. Кроки реалізації
1. `popover-position.ts`: `align: "end"` + тести (притискання ліворуч і праворуч, старі кейси без змін).
2. `action-menu-logic.ts` + `action-menu.tsx`. Перевикористати `placePopover`, `shouldIgnoreTriggerClick`. Відкриття: `showPopover()` → синхронний `place()` → фокус на пункт (як `openMenu` у `SelectMenu`, щоб меню не блимало в центрі екрана). `onToggle` скидає стан і повертає фокус. Слухачі scroll/resize лише поки меню відкрите. Не рефакторити `SelectMenu` (ризик регресій етапу J).
3. `status-badge.tsx`: експорт іконок і `-ink` класів.
4. `quick-add.tsx` (§2.1), спільний `submitAddToCollection`. Прибрати `compact` з `AddToCollection`.
5. `card-tile.tsx`: підключити `QuickAdd`. Прогнати й оновити `card-tile*.test.ts`, `collection-markup.test.ts`.
6. `similar.ts`: `orderCatalogMatches` + тести.
7. `use-catalog-matches.ts` (прогресивний фільтр, ліміт 60 + 1, `truncated`, помилка як стан, скасування при зміні ключа).
8. `catalog-matches-panel.tsx` + `CatalogMatchThumb`: стани, розділи, `QuickAdd` з `onAdded`.
9. `card-form.tsx` + `add-card-content.tsx`: розкладка, sticky, мобільна підказка. Видалити `similar-cards.tsx`.
10. `npm run test`, `npm run lint`, `npm run build`. Оновити `docs/design.md`.

---

## 5. Тести (Vitest, `environment: node`, розмітка через `renderToStaticMarkup`)
- **`card-tile.badges.test.ts`** — зламаються й потребують оновлення:
  - «без запису → кнопка додавання» (рядки 51–56): лишається `<button`, тепер це «+» з `aria-haspopup="menu"` і `aria-label="Додати «Cap» в колекцію"`;
  - «AddToCollection поза <a>» (58–66): той самий інваріант для QuickAdd. Додатково перевірити, що `popover` і `role="menu"` лежать поза `<a>…</a>`;
  - «компактне додавання з коротким підписом» (88–93): замінити. Немає `>Додати<`, немає `<select`, є `aria-label` і `aria-expanded="false"`;
  - `CollectionGrid` (рядок 124): `match(/<button/g)` дасть 1 тригер + 3 пункти меню = 4. Краще рахувати `aria-haspopup="menu"` (= 1);
  - «have → без кнопки» (45–49) лишається як є.
- `card-tile.feature.test.ts` (каталог ігнорує feature) має пройти без змін, перевірити.
- **`action-menu-logic` / `action-menu.test.ts`**: цикл по колу, Home/End, порожній список. Розмітка: тригер `type="button"`, `aria-haspopup="menu"`, `aria-expanded="false"`, `aria-controls` = id панелі; панель `popover="auto"`, `role="menu"`; пункти `role="menuitem"` `type="button"` у порядку have → shipping → wishlist з підписами `STATUS_LABELS`; лише один пункт має `tabindex="0"`.
- **`quick-add.test.ts`**: (мок `collection-actions`) розмітка «+», немає `<select`, немає `<a`; `aria-label` з назвою. Логіку `submitAddToCollection` перевірити окремо: FormData містить `cardId`, `status`, `quantity=1`; виняток → повідомлення «Не вдалося додати…».
- **`order-matches.test.ts`**: точний збіг першим; «містить» потрапляє в `likely`; «Ver A»/«Ver B» потрапляють у `rest`; порожня назва дає `likely=[]` і `rest` за датою; немає обрізання до 8 (20 рядків → 20); порядок стабільний.
- **`catalog-matches-panel.test.ts`**: idle → текст «Оберіть гурт, учасницю й альбом…»; ready з 0 → «Таких карток ще немає»; розділ «Ймовірно, це та сама картка» лише за наявності `likely`; посилання `target="_blank"` і `rel="noopener"`; `grid-cols-3`; є запис → бейдж «У колекції», без «+»; `truncated` → підказка; немає `<button` усередині `<a>`.
- Ґарди: `no-raw-colors.test.ts` (лише токени), `contrast.test.ts` без нових токенів. Нові кольори не потрібні: `photo-accent`, `warning`, `danger-soft` уже є.

### Перевірка в браузері (`npm run dev`, Claude in Chrome)
- `/catalog`: «+» видно на кожній плитці без запису і не видно на тих, що в колекції. Клік відкриває меню біля кута і не переходить на картку. Вибір «В дорозі» додає картку: «+» зникає, з'являється бейдж «В дорозі», плитка не стрибає. Перевірити `/cards` → вкладка/фільтр.
- Клавіатура: Tab до «+», Enter відкриває меню з фокусом на «В наявності», стрілки ходять по колу, Escape закриває з фокусом на «+», Tab із меню закриває. Після вибору фокус на посиланні плитки.
- Помилка: у DevTools вимкнути мережу (Offline) → коротке повідомлення на фото, сітка ціла, «+» лишається.
- Меню біля правого краю вікна й унизу сторінки (відкривається вгору) і при прокрутці сторінки.
- `/add` на ≥ 1280px: справа порожній стан. Обрати гурт → скелетони → мініатюри 3 у ряд. Учасниця/альбом звужують список. Ввести назву наявної картки → вона вгорі в розділі «Ймовірно, це та сама картка» з рамкою. Панель липка, при великій кількості карток прокручується всередині. «+» на мініатюрі додає, клік по мініатюрі відкриває нову вкладку. Кнопка «Додати картку» одразу під формою. Стан форми (фото, назва) після «+» не скидається.
- `/add` на < 1280px і на телефоні (DevTools device toolbar або телефон користувача): панель після кнопки, список з внутрішньою прокруткою, підказка «Схожа картка вже є…» над кнопкою, якір працює.
- Обидві теми. Сторінка редагування картки (`/cards/<id>` → «Редагувати») без змін, одна колонка.

---

## 6. Ризики
- **Перерендер після `revalidatePath("/", "layout")`**: на `/catalog` це повний RSC-перерендер сторінки (так і зараз). Позиція прокрутки зберігається, а QuickAdd розмонтується в тому ж коміті. Тому фокус переносимо на посилання до запиту, а не після. На `/add` стан `CardForm` зберігається (поведінка як зараз), але варто перевірити, що вибране фото (`PickedPhoto`, blob у стані) не губиться.
- **Багато popover-панелей**: на сторінці каталогу кожна плитка без запису має свою приховану панель на 3 кнопки (≈ 48 на сторінку). Це прийнятно. Альтернатива — рендерити вміст меню лише відкритим, але сам `<div popover>` має існувати.
- **`popover="auto"` одночасно з іншим auto-popover** (наприклад, відкритий `SelectMenu`): браузер закриє попередній, і це нормально.
- **Прогресивний фільтр + ліміт 60**: при виборі лише гурту точний збіг за назвою може бути старішим за 60 останніх і не потрапить у вибірку. Пом'якшення — підказка «оберіть учасницю й альбом». Можна додати другий запит `ilike` за нормалізованою назвою, але це на потім.
- **Мобільна позиція меню** не перевірена наживо (HANDOFF п. 11: viewport у Chrome користувача не змінюється). Попросити користувача глянути з телефона.
- **Розростання `card-form.tsx`** (вже ~410 рядків): розкладку створення винести в підкомпонент, щоб edit-режим не зачепило.
- `target="_blank"` у `next/link`: працює як звичайне `<a>`. Використовувати `rel="noopener"`, як зараз.

---

## 7. Відкриті питання (з рекомендаціями)
1. **Що показувати, поки учасницю/альбом не обрано?** Зараз картки фільтруються суворо за комбінацією: «вся група» означає `member_id is null`. **Рекомендація: прогресивно.** Невибране не фільтрується, тож одразу після вибору гурту видно його картки, а учасниця й альбом звужують список. Мінус: картку на всю групу без альбому окремо не відфільтруєш, але вона буде в списку, а якщо назва збігається, то й угорі.
2. **Підпис для «схожих» (не точних) збігів.** Рекомендація: один розділ «Ймовірно, це та сама картка» для точних і схожих (поріг 0.3), точні йдуть першими. Окремий підпис «Схожа назва» не робимо.
3. **Видаляти `rankSimilarCards`/`MAX_SIMILAR`?** Після етапу вони не використовуються. Рекомендація: видалити разом із тестами `similar*.test.ts`, перенісши корисні кейси (нормалізація, `captionSimilarity`) у тести `orderCatalogMatches`. Або лишити, якщо reviewer заперечить.
4. **Ліміт панелі.** Рекомендація: 60 карток (20 рядків по 3) з підказкою звузити вибір.
5. **Breakpoint двох колонок.** Рекомендація: `xl` (≥ 1280). На 1024–1279 панель іде під формою, як на телефоні.

## Рішення користувача (2026-12-08)
Усі відкриті питання — за рекомендаціями: фільтрувати поступово (гурт → +учасниця → +альбом); один розділ, точні збіги першими; `rankSimilarCards`/`MAX_SIMILAR` видалити разом із тестами; ліміт 60; дві колонки від `xl`.

## Статус реалізації
Кроки 1–10 виконано (2026-12-08): код, тести, `docs/design.md`, `HANDOFF.md`. `npm run test`, `lint`, `build` зелені. Перевірку в браузері (§5) ще не проведено.


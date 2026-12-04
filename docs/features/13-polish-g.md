# Етап G — швидкі правки інтерфейсу (фідбек №2: п. 1, 2, 3, 5, 8, 9, 12)

## Мета
Відполірувати інтерфейс за фідбеком №2 без змін схеми бази. Сюди входять кольоровий прогрес темплейтів, «липкі» фільтри колекції, картка на своїй сторінці в стилі плитки, прибране «Налаштування» з профілю, каталог темплейтів без прогресу, кнопка «Редагувати» в каталозі гуртів, а також favicon і заголовки вкладок.

## Зміни в базі
**Немає.** Міграцій, RLS і нових RPC не буде. `template_list` не змінюємо (див. п. 8).

---

## П. 1. Кольоровий прогрес темплейтів

**Що є.** `src/components/templates/progress-bar.tsx`: смуга `bg-have` (завжди зелена), ширина задається через `style.width`. `ProgressBar` використовують `TemplateTile` (`/templates`, `/u/<x>/templates`, зараз також `/catalog/templates`) і `TemplateView` (`/templates/[id]`, `/u/<x>/templates/[id]`).

**Рішення (без сирих кольорів у `src/**/*.ts(x)`).**
1. `src/app/globals.css`, блок `:root`: три нові токени у форматі, який читає `contrast.test.ts` (`light-dark(#xxxxxx, #xxxxxx)`, 6 hex-цифр):
   - `--progress-low: light-dark(#dc2626, #f87171);` (червоний)
   - `--progress-mid: light-dark(#b8860b, #facc15);` (жовтий; у світлій темі темніший «гірчичний», бо чистий жовтий на білому дає менше 3:1)
   - `--progress-high: light-dark(#16a34a, #4ade80);` (зелений)
   - Орієнтовний контраст на `--surface`: світла тема ≈ 4.8 / 3.3 / 3.3, темна ≈ 6.7 / 12 / 10.6. Остаточно перевіряє тест (див. нижче).
2. `globals.css`: нова утиліта `@utility progress-fill`. Вона читає змінну `--progress` (0–100) з інлайн-стилю і робить двоступеневу інтерполяцію в `oklch` без JS-умов:
   - `t = clamp(0, var(--progress) / 100, 1)`;
   - внутрішній `color-mix(in oklch, var(--progress-low), var(--progress-mid) calc(clamp(0, t*2, 1) * 100%))` дає червоний→жовтий на відрізку 0–50 %;
   - зовнішній `color-mix(in oklch, <внутрішній>, var(--progress-high) calc(clamp(0, t*2 - 1, 1) * 100%))` дає жовтий→зелений на відрізку 50–100 %;
   - результат іде в `background-color`. `color-mix` поверх `light-dark()` уже використовує `--line-hover`, тож підтримку браузерами перевіряти окремо не треба. Інтерполяція в oklch проходить червоний → помаранчевий → жовтий → зелений без «брудного» сірого посередині.
3. `progress-bar.tsx`:
   - замість `bg-have` ставимо `progress-fill`;
   - у `style` додаємо `"--progress": <have/total*100 без округлення>` (при `total = 0` буде `0`), тип — `as React.CSSProperties`. Це число, а не колір, тож ґард `no-raw-colors` не спрацює;
   - оновлюємо JSDoc («смуга червона → жовта → зелена за відсотком have»);
   - текст «51 / 52 · 98 %» і «+N в дорозі» лишаються як є.
4. Секції темплейту (`template-section.tsx`) і лічильники в `PeopleSwitcher` не чіпаємо: смуг там немає.

**Тести (Vitest).**
- `src/components/templates/templates-components.test.ts` → `describe("ProgressBar")`:
  - смуга має клас `progress-fill` і не має `bg-have`;
  - `style` містить `--progress:50` для 1/2, `--progress:0` для 0/0 і `--progress:100` для 3/3;
  - наявні тести відсотків, «в дорозі» й a11y лишаються.
- `src/lib/design/contrast.test.ts`:
  - додати `progress-low/mid/high` до списку ключових токенів;
  - для обох тем перевірити кожен `--progress-*` ≥ 3 на `--surface` (нетекстовий елемент). Доріжка `surface-2` декоративна, а значення дублює текст поруч, тож порівняння з нею не робимо (так само, як із `line-strong`).
- Новий тест у `contrast.test.ts` або окремий `src/lib/design/progress-fill.test.ts` (читає `globals.css`): утиліта `progress-fill` існує й посилається на `--progress`, `--progress-low`, `--progress-mid` і `--progress-high`. Це страховка від випадкового видалення.
- `no-raw-colors.test.ts` не змінюється: він має лишитися зеленим.

---

## П. 2. Sticky-фільтри колекції

**Що є.** `src/components/collection/collection-view.tsx`: сітка `grid md:grid-cols-[16rem_1fr]`. Ліва колонка — `<aside>` з `CollectionFilters` (`src/components/collection/collection-filters.tsx`). Усередині aside є кнопка «Фільтри» (лише мобільна) і форма-панель. Той самий компонент працює на `/cards`, `/catalog` і `/u/<x>/collection`, тож поведінка оновиться всюди, і це бажано.

**Рішення.** Ліва колонка десктопної сітки є grid-елементом із `align-items: stretch`, тому `sticky` на ній не спрацює, поки вона розтягнута на всю висоту ряду. У `CollectionFilters` до класів `<aside>` додати лише `md:`-варіанти:
- `md:sticky md:top-6 md:self-start` (24px — як верхній відступ сторінки `py-6`; на десктопі немає верхньої шапки, сайдбар фіксований зліва);
- `md:max-h-[calc(100dvh-3rem)] md:overflow-y-auto md:overscroll-contain`, щоб висока панель (багато тегів) прокручувалась сама;
- щоб кільце фокусу полів не обрізалось краєм прокрутки (правило 7e у `docs/design.md`), додати `md:-m-1.5 md:p-1.5`, або перенести `overflow` на саму форму, у якої і так є `p-4`. Developer обирає те, що не зсуває вирівнювання, і перевіряє в браузері.
- На мобільному без змін: класів без `md:` не додаємо, кнопка «Фільтри» і розкривна форма працюють як раніше.
- Предки (`main`, обгортка `max-w-[88rem]`) не мають `overflow`, тож sticky там працюватиме. Перевірити, що нові класи цього не порушують.

**Тести.** `src/components/collection/collection-markup.test.ts` → `describe("CollectionFilters (розмітка)")`, новий кейс: `<aside>` містить `md:sticky`, `md:top-6`, `md:self-start`, `md:max-h-[calc(100dvh-3rem)]`, `md:overflow-y-auto`, а класу `sticky` без префікса `md:` немає (мобільний не зачеплено).

---

## П. 3. Сторінка картки: зображення в стилі плитки, трохи менше

**Маршрут:** `/cards/[id]`. Файли:
- `src/app/(app)/cards/[id]/card-detail-content.tsx` (константа `image`, `LAYOUT = md:grid-cols-[minmax(0,22rem)_1fr]`);
- `src/app/(app)/cards/[id]/card-author-panel.tsx` (свій рядок `md:grid-cols-[minmax(0,22rem)_1fr]`, рядок 62).

**Еталон плитки** (`src/components/collection/card-tile.tsx`): панель `rounded-tile border border-line bg-surface p-2`, усередині `CardImage` (`rounded-photo`, внутрішня рамка `ring-line`, `bg-surface-2`).

**Рішення.**
1. Новий серверний компонент `src/app/(app)/cards/[id]/card-detail-image.tsx` (`CardDetailImage`):
   - обгортка `rounded-tile border border-line bg-surface p-2` без `lift`/`lift-link` (тут це не посилання);
   - на мобільному `mx-auto w-full max-w-[18rem]`, на десктопі `md:mx-0`;
   - усередині `CardImage` з `fit="contain"`, `priority`, `sizes="18rem"`. Фото карток завантажуються без обрізання до 55:85, тому на сторінці деталей краще показати фото повністю. Поля на тлі `surface-2` у тій самій рамці виглядатимуть як у плитці. Див. питання 3.
2. Спільна константа колонок, щоб два файли не розходились: `CARD_DETAIL_LAYOUT = "grid grid-cols-1 gap-8 md:grid-cols-[18rem_1fr]"`. Можна експортувати її з `card-detail-image.tsx`, тоді її імпортують і `card-detail-content.tsx`, і `card-author-panel.tsx`. Ширина 22rem → 18rem: приблизно 290px проти 350px, що трохи менше й ближче до масштабу сітки.
3. Скелетон сторінки (`page.tsx`, `h-96`) не чіпаємо.

**Тести.** Новий `src/app/(app)/cards/[id]/card-detail-image.test.ts`, де `CardImage` замокано (як у `templates-components.test.ts`):
- розмітка містить `rounded-tile`, `border-line`, `bg-surface`, `p-2` і `max-w-[18rem]`;
- немає `lift`;
- `CARD_DETAIL_LAYOUT` містить `md:grid-cols-[18rem_1fr]`;
- source-тест (`readFileSync`): `card-author-panel.tsx` і `card-detail-content.tsx` не містять `22rem`.

---

## П. 5. Профіль: прибрати «Налаштування» під іменем

**Файл:** `src/components/stats/profile-view.tsx`, рядки 75–83: блок `{isOwner && <Link href="/settings" …>Налаштування</Link>}`. Його прибрати разом з імпортом `Settings` з `lucide-react`. `buttonClasses` і `Link` лишаються, бо їх використовує `EmptyState`.

Налаштування й далі доступні в трьох місцях:
- іконка в сайдбарі (`SidebarSettingsLink`, `sidebar-nav.tsx`);
- меню користувача в мобільній шапці (`UserMenu placement="header"`);
- «Моє меню».

Це покривають наявні тести `src/app/(app)/nav-components.test.ts` і `nav-server-components.test.ts`.

**Тести.** Новий source-тест (наприклад, `src/components/stats/profile-view.source.test.ts`, за зразком `settings-forms.test.ts`, що читає файл через `readFileSync`): `profile-view.tsx` не містить `href="/settings"` і `Налаштування`. Рендерити `ProfileView` не треба: це async-компонент із запитами.

---

## П. 8. `/catalog/templates` — бібліотека без прогресу

**Чи можна не рахувати прогрес у запиті без зміни SQL?** Ні. `template_list(p_owner, p_scope, p_template_id)` завжди рахує `total/have/shipping` (lateral `pr`), і вимкнути це параметром не вийде. До того ж той самий виклик зі scope `all` потрібен `TemplateView`: це рядок «того, хто дивиться» для кнопок, а `total` там потрібен. Тож просто **не показуємо** прогрес. Для 2–4 користувачів додатковий підрахунок у запиті нічого не коштує. `total` (кількість карток) і далі використовуємо в підписі «N розділів · M карток».

**Файли.**
- `src/components/templates/template-tile.tsx`:
  - новий проп `showProgress?: boolean` (типово `true`), `<ProgressBar>` рендерити лише за ним;
  - решта без змін: обкладинки, назва, розділи · картки, автор (+ «Додали: N»), дії («Ваш» + «Редагувати» для автора, `TemplateSaveButton` «Додати до моїх» для інших).
- `src/components/templates/templates-grid-view.tsx`: передавати `showProgress={scope === "mine"}`. На `/templates` і `/u/<x>/templates` прогрес лишається, на `/catalog/templates` його немає. Коментар у JSDoc («прогрес мій» для `all») оновити.
- `src/app/(app)/catalog/templates/catalog-templates-content.tsx` не змінюється.
- Скелетон `TemplatesSkeleton` (`h-80`) можна лишити як є.

**Тести.** Новий `src/components/templates/template-tile.test.ts`. Замокати `@/app/(app)/templates/save-actions` (server actions), `@/components/card-image` і, якщо треба, `@/components/avatar`. Рендер через `renderToStaticMarkup`:
- `showProgress={false}`: немає `role="progressbar"`, ` %` і «в дорозі» (у даних `shipping > 0`), але є назва, «2 розділи · 5 карток» та ім'я автора;
- автор (`created_by === viewerId`): є «Ваш» і посилання «Редагувати» на `/templates/<id>/edit`;
- не автор: є кнопка «Додати до моїх» (текст із `SAVE_LABELS`);
- типово (`showProgress` не передано): `role="progressbar"` є.

---

## П. 9. `/add/catalog`: «Перейменувати» → «Редагувати»

**Файл:** `src/app/(app)/add/catalog/item-row.tsx`, рядки 189–196. Це один компонент `ItemRow` для гуртів, учасниць, альбомів і тегів. Гурти (рядок-заголовок `heading`) і теги використовують ту саму кнопку, тож заміна діє для всіх видів. Пропоную так і лишити заради одноманітності (див. питання 5).
- Текст кнопки: «Редагувати».
- `aria-label`: `Редагувати «${item.label}»`.
- Назви змінних/дій (`renameActions`, `renameState`) — внутрішні, їх можна не чіпати. За бажанням можна перейменувати на `editActions`/`editState` без зміни поведінки.
- Інших посилань на «Перейменувати» в `src/` і в тестах немає (перевірено grep). Згадки в `docs/features/02-catalog.md` і `07-catalog-extras.md` історичні, їх не правимо.

**Тести.** Нового тесту для `ItemRow` зараз немає. Створити `src/app/(app)/add/catalog/item-row.test.ts`:
- `vi.mock("./actions", …)` із заглушками `renameGroup/renameMember/updateAlbum/renameTag/delete*`;
- `vi.mock("@/components/catalog-image", …)`;
- рендер `ItemRow` з `canEdit` для `album` і `member`: є «Редагувати», є `aria-label="Редагувати «X»"`, немає «Перейменувати»;
- з `canEdit={false}`: кнопки немає.
- `useActionState` всередині `useCatalogAction` має працювати в `renderToStaticMarkup`. Якщо ні — замокати `./use-catalog-action`, щоб він повертав `[{status:"idle"}, vi.fn(), false]`.

---

## П. 12. Favicon і заголовки вкладок

### 12.1 Favicon (файлові конвенції Next 16)
Документація: `node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/01-metadata/app-icons.md`, `.../04-functions/image-response.md`.
- `favicon` — лише `.ico`, генерувати його кодом не можна. `icon` — `.ico/.jpg/.png/.svg` або `icon.tsx`. `apple-icon` — `.jpg/.png` або `apple-icon.tsx`.
- Згенеровані іконки статично оптимізуються під час збірки. Шрифт для `ImageResponse` можна задати лише як `ttf/otf/woff` (не woff2); його читають один раз на рівні модуля (`readFile(join(process.cwd(), …))`). Ліміт бандла 500 КБ.

**Логотип у сайдбарі** (`src/app/(app)/brand-link.tsx`): плитка з градієнтом `from-accent to-accent-hover`, `rounded-panel`, текст «kyo» шрифтом `font-display` (Unbounded 700), колір `on-accent`. Користувач хоче «аква-фон з темним текстом», тобто кольори темної теми: `#2dd4bf → #5eead4`, текст `#04201c`.

**Рішення.**
1. Кольори іконки винести в `src/components/theme/theme-colors.ts`, бо файл уже у винятках `no-raw-colors`: `BRAND_ICON_FROM = "#2dd4bf"`, `BRAND_ICON_TO = "#5eead4"`, `BRAND_ICON_INK = "#04201c"` з JSDoc «= темні `--accent`, `--accent-hover`, `--on-accent`». Тоді `icon.tsx` і `apple-icon.tsx` не містять hex, і ґард лишається зеленим без нових винятків.
2. Шрифт: у репозиторій кладемо `assets/fonts/unbounded-700-kyo.ttf` — підмножину Unbounded Bold лише з гліфами «kyo», кілька КБ. Ліцензія OFL дозволяє; поруч покласти `assets/fonts/OFL.txt`. Як отримати файл: запит до `https://fonts.googleapis.com/css2?family=Unbounded:wght@700&text=kyo` без браузерного User-Agent повертає CSS з посиланням на `.ttf`, далі завантажити цей ttf. Мережевих запитів під час збірки немає.
3. `src/app/icon.tsx`:
   - `size = { width: 32, height: 32 }`, `contentType = "image/png"`;
   - `ImageResponse`: квадрат 32×32 з `borderRadius` ≈ 7px (як `rounded-panel` у пропорції 12→16), `linear-gradient(135deg, FROM, TO)`, по центру текст шрифтом Unbounded 700, колір `INK`;
   - текст за питанням 1: рекомендую «k» для 32px.
4. `src/app/apple-icon.tsx`: `size 180×180`, `image/png`, той самий градієнт на весь квадрат без заокруглення й прозорості (iOS заокруглює сам), текст «kyo» ≈ 64px.
5. Видалити `src/app/favicon.ico` (стандартна іконка Next). Інакше в `<head>` буде і `/favicon.ico`, і `/icon`, і браузер може взяти стару.
6. **Важливо — proxy.** Згенеровані іконки віддаються за адресами `/icon?<hash>` і `/apple-icon?<hash>` без розширення. Matcher у `src/proxy.ts` пропускає лише `favicon.ico` і файли з розширеннями, тож без змін незалогінений запит (сторінка `/login`, «На екран Додому» в iOS) редіректне на `/login` замість картинки. Виправлення в `src/lib/supabase/proxy.ts`: експортувати `isPublicPath` і додати точні збіги `pathname === "/icon" || pathname === "/apple-icon"`. Перевірити справжній URL у `<head>` після `npm run build`: якщо Next додасть суфікс, підлаштувати перевірку.

### 12.2 Заголовки (`metadata.title.template`)
Документація: `node_modules/next/dist/docs/01-app/03-api-reference/04-functions/generate-metadata.md` (розділи `template`, «With Cache Components»).
- `title.template` діє лише на **дочірні** сегменти, а `default` при template обов'язковий. `(app)` — дочірня група root layout, тож шаблон застосується до всіх сторінок.
- `cacheComponents: true`: `generateMetadata`, що читає `params` або робить некешований запит, переходить на час запиту. Це дозволено, якщо інша частина сторінки теж динамічна, а в нас увесь вміст сторінок уже в `<Suspense>` і робить `connection()`. Помилку «metadata runtime data» отримали б лише повністю статичні сторінки, а таких серед динамічних маршрутів немає. Після `npm run build` перевірити, що в лозі немає `blocking-prerender-*`.

**Root layout** (`src/app/layout.tsx`): `title: { default: "kyo", template: "%s · KYO" }`, `description` без змін. Значення беремо з нового модуля `src/lib/metadata/titles.ts`, щоб його можна було перевірити тестом без імпорту `next/font`.

**Статичні заголовки** (`export const metadata` у `page.tsx`, рядки — з `titles.ts`):

| Маршрут | Файл | Title (вкладка) |
|---|---|---|
| `/` | `src/app/(app)/page.tsx` | «Головна · kyo» (див. питання 2) |
| `/login` | `src/app/login/page.tsx` | «Вхід · kyo» |
| `/cards` | `src/app/(app)/cards/page.tsx` | «Моя колекція · kyo» |
| `/groups` | `src/app/(app)/groups/page.tsx` | «Мої гурти · kyo» |
| `/templates` | `src/app/(app)/templates/page.tsx` | «Мої темплейти · kyo» |
| `/templates/new` | `src/app/(app)/templates/new/page.tsx` | «Новий темплейт · kyo» |
| `/catalog` | `src/app/(app)/catalog/page.tsx` | «Каталог · kyo» |
| `/catalog/templates` | `src/app/(app)/catalog/templates/page.tsx` | «Каталог темплейтів · kyo» |
| `/add` | `src/app/(app)/add/page.tsx` | «Додати картку · kyo» |
| `/add/catalog` | `src/app/(app)/add/catalog/page.tsx` | «Гурти й альбоми · kyo» |
| `/settings` | `src/app/(app)/settings/page.tsx` | «Налаштування · kyo» |

**Динамічні заголовки** (`generateMetadata` у `page.tsx`):

| Маршрут | Дані | Title | Запасний |
|---|---|---|---|
| `/cards/[id]` | `getCard(id).caption` | «{підпис} · kyo» | «Картка» |
| `/groups/[id]` | `getGroupBasic(id).name` | «{гурт} · kyo» | «Гурт» |
| `/groups/[id]/stats` | те саме | «Статистика {гурт} · kyo» | «Статистика» |
| `/templates/[id]` | `getTemplate(id).title` | «{темплейт} · kyo» | «Темплейт» |
| `/templates/[id]/edit` | те саме | «Редагування: {темплейт} · kyo» | «Редагування темплейту» |
| `/u/[username]` | `getProfileByUsername().display_name` | «{ім'я} · kyo» | «Профіль» |
| `/u/[username]/collection` | ім'я | «Колекція {ім'я} · kyo» | «Колекція» |
| `/u/[username]/groups` | ім'я | «Гурти {ім'я} · kyo» | «Гурти» |
| `/u/[username]/groups/[id]` | ім'я + гурт | «{гурт} · {ім'я} · kyo» | «Гурт» |
| `/u/[username]/groups/[id]/stats` | ім'я + гурт | «Статистика {гурт} · {ім'я} · kyo» | «Статистика» |
| `/u/[username]/templates` | ім'я | «Темплейти {ім'я} · kyo» | «Темплейти» |
| `/u/[username]/templates/[id]` | ім'я + темплейт | «{темплейт} · {ім'я} · kyo» | «Темплейт» |

Не знайдено (`null`) → «Не знайдено».

**Правила для `generateMetadata`** (з урахуванням HANDOFF п. 5.2 і 5.3):
- Новий модуль `src/lib/metadata/load.ts` (`import "server-only"`) з обгорткою `safeTitle(load: () => Promise<string | null>, fallback: string): Promise<Metadata>`:
  1. `await connection()` до будь-якого звернення до Supabase. `getClaims()` і запити читають `Date.now()`, а `await params` перед цим теж є динамічним доступом, але явний `connection()` надійніший;
  2. `try { … } catch (e) { unstable_rethrow(e); console.error(…); return { title: fallback } }`. Збій БД (`getTemplate`/`getProfileByUsername` кидають) не повинен ламати сторінку через метадані;
  3. `null` → `{ title: "Не знайдено" }`.
- Не викликати `requireUser()`/`redirect` у `generateMetadata`: авторизацією займається proxy і сама сторінка.
- Валідувати параметри тими самими функціями, що й сторінки: `isUuid` для id, `parseUsernameSegment` для username. Невалідне значення → запасний title без запиту.
- Використовувати наявні `cache()`-функції (`getCard`, `getGroupBasic`, `getTemplate`, `getProfileByUsername`), тоді запит дедуплікується з рендером сторінки в межах одного запиту. Якщо дедуп не спрацює, буде +1 легкий запит, що прийнятно.
- Типи: `PageProps<"/cards/[id]">` тощо (глобальні типи Next 16, вже використовуються в сторінках).
- Довгі назви (підпис картки, темплейт) обрізати в `titles.ts` до ~60 символів із «…».

**Файли 12.2:** `src/app/layout.tsx`, `src/lib/metadata/titles.ts` (новий: `ROOT_TITLE`, `PAGE_TITLES`, білдери `cardTitle`, `groupTitle`, `friendTitle(kind, name, extra?)`, `truncateTitle`), `src/lib/metadata/load.ts` (новий), а також `page.tsx` з таблиць вище (11 статичних + 12 динамічних).

### Тести п. 12
- `src/lib/metadata/titles.test.ts`:
  - `ROOT_TITLE.template === "%s · kyo"`, `default === "kyo"`;
  - білдери дають рядки з таблиць;
  - `truncateTitle` обрізає довше за 60 символів і додає «…»;
  - порожнє ім'я → запасний варіант.
- `src/lib/metadata/load.test.ts` (`vi.mock("server-only")`, `vi.mock("next/server", () => ({ connection: vi.fn() }))`, `next/navigation` → `unstable_rethrow: vi.fn()`):
  - успіх → `{ title }`;
  - `null` → «Не знайдено»;
  - кидок → запасний title; `connection` викликано до `load`.
- `src/components/theme/theme-colors.test.ts`: `BRAND_ICON_FROM/TO/INK` дорівнюють **темним** значенням `--accent`, `--accent-hover`, `--on-accent` у `globals.css`. Додатково контраст `INK` на `FROM` ≥ 4.5 через `contrast()` з `src/lib/design/wcag.ts`.
- `src/lib/supabase/proxy.test.ts` (новий; `isPublicPath` експортована): `/icon`, `/apple-icon`, `/login`, `/auth/callback` публічні; `/icons`, `/`, `/cards` ні.
- Source-тест (`readFileSync`): `src/app/favicon.ico` не існує; `src/app/icon.tsx` і `apple-icon.tsx` існують і не містять `#`-кольорів (це покриває й `no-raw-colors`).

---

## Порядок реалізації
1. **П. 9** — текст і aria-label у `item-row.tsx` + `item-row.test.ts`.
2. **П. 5** — прибрати посилання в `profile-view.tsx` + source-тест.
3. **П. 8** — проп `showProgress` у `TemplateTile`, передача з `TemplatesGridView` + `template-tile.test.ts`.
4. **П. 1** — токени й утиліта в `globals.css`, `progress-bar.tsx`, тести `ProgressBar` і `contrast.test.ts`.
5. **П. 2** — класи `<aside>` у `collection-filters.tsx` + кейс у `collection-markup.test.ts`.
6. **П. 3** — `card-detail-image.tsx` + оновити `card-detail-content.tsx` і `card-author-panel.tsx` + тест.
7. **П. 12.2** — `titles.ts`, `load.ts`, root layout, статичні `metadata`, потім `generateMetadata` для динамічних сторінок + тести.
8. **П. 12.1** — шрифт-підмножина, кольори в `theme-colors.ts`, `icon.tsx`, `apple-icon.tsx`, видалити `favicon.ico`, `isPublicPath` + тести.
9. `docs/design.md`: токени `--progress-*` і утиліта `progress-fill` (§2/§5), sticky-фільтри (§11), картка на сторінці деталей (§10), favicon (новий короткий підрозділ). Оновити `docs/feedback-02.md` (G — готово) після схвалення.
10. `npm run test`, `npm run lint`, `npm run build`. У лозі збірки не має бути `blocking-prerender-*`; перевірити, що `/icon` і `/apple-icon` згенеровані статично.

## Як перевірити
**Автоматично:** `npm run test` (усі наявні + нові тести вище, зокрема `no-raw-colors` і `contrast`), `npm run lint`, `npm run build`.

**У браузері** (`npm run dev`, Chrome користувача, світла і темна теми через `localStorage.setItem("kyo-theme","dark")`):
1. `/templates` і `/templates/[id]`: смуга темплейту з ~0 % червона, з ~50 % жовта, з 98–100 % зелена; перехід плавний (порівняти кілька темплейтів або тимчасово змінити `--progress` у DevTools). Текст «N / M · P %» і «+K в дорозі» на місці. Так само на `/u/<друг>/templates`.
2. `/catalog/templates`: смуги, відсотків і «в дорозі» немає; обкладинки, назва, «розділи · картки», автор, «Додати до моїх» / «Ваш» + «Редагувати» працюють.
3. `/cards` (і `/catalog`, `/u/<друг>/collection`) на ширині ≥ 768px: прокрутити довгу сітку — панель фільтрів лишається видимою з відступом зверху. Якщо зменшити висоту вікна, панель прокручується сама, кнопка «Застосувати» досяжна, кільце фокусу (Tab) не обрізане. На вузькому вікні (< 768px, DevTools device mode) кнопка «Фільтри» відкриває форму, як раніше, і нічого не прилипає.
4. `/cards/<id>` (своя картка, автор — з формою редагування; чужа картка): фото в рамці-плитці (заокруглення, бордер, як у сітці), помітно менше, ніж було. На мобільному фото не на всю ширину, а до ~18rem по центру.
5. `/`: під іменем немає «Налаштування»; іконка налаштувань у сайдбарі й пункт у мобільному меню працюють.
6. `/add/catalog`: у гуртах, учасницях, альбомах і тегах кнопка «Редагувати» відкриває той самий режим (назва, рік/дата для альбому); Esc і «Скасувати» закривають.
7. Вкладки: favicon — аква-плитка з темною літерою; у вкладці різних сторінок заголовки з таблиць («Моя колекція · kyo», «IVE · kyo», «Bohdan · kyo», «<Темплейт> · kyo»). Неіснуючий id → «Не знайдено · kyo». У режимі інкогніто на `/login` favicon видно (proxy не редіректить `/icon`), `curl -I http://localhost:3000/icon` повертає `200 image/png`. Dev-індикатор Next без «issue».

---

## Питання до користувача
1. **Вигляд favicon (вкладка 32px).** Варіанти: (а) аква-плитка з літерою «k»; (б) аква-плитка з повним «kyo». **Рекомендація: (а)** — «kyo» з трьох літер на 16–32px перетворюється на кашу; для іконки «На екран Додому» (180px) — повне «kyo», як у сайдбарі. Кольори — як у логотипі темної теми (аква-градієнт `#2dd4bf → #5eead4`, темний текст), однакові для світлої і темної вкладки браузера.
2. **Заголовок головної (`/`).** Варіанти: «Головна · kyo», «Мій профіль · kyo» або просто «kyo». **Рекомендація: «Головна · kyo»** (збігається з пунктом меню).
3. **Фото на сторінці картки:** показувати повністю (`contain`, можливі поля, якщо фото не 55:85) чи обрізати до пропорції плитки (`cover`, як у сітці)? **Рекомендація: повністю** — на сторінці деталей важливо бачити всю картку; рамка й заокруглення будуть як у плитці. Розмір — колонка 18rem замість 22rem (≈ 290 px проти 350 px); якщо хочеться ще менше, підійде 16rem.
4. **Кольори прогресу.** Пропоную червоний `#dc2626`/`#f87171`, жовтий `#b8860b` (у світлій темі — темніший «гірчичний» заради контрасту) / `#facc15`, зелений `#16a34a`/`#4ade80` (світла/темна тема), з плавним переходом через помаранчевий. **Рекомендація: так.** Альтернатива — яскравіший жовтий у світлій темі (`#eab308`), але на білому він ледь помітний (контраст менше 3:1).
5. **«Редагувати» для гуртів і тегів теж?** Кнопка спільна для всіх рядків каталогу. **Рекомендація: так, усюди «Редагувати»** (одноманітно; для гуртів і тегів змінюється лише назва).
6. **Динамічні заголовки для сторінок друзів і окремих гуртів/карток/темплейтів** (таблиця «Динамічні»): робимо всі 12 чи лише ключові (профіль друга, темплейт, гурт)? **Рекомендація: усі** — логіка одна (`safeTitle` + білдери), а дані вже завантажуються сторінкою.

## Рішення користувача (2026-12-04)
1. Favicon: «k» у вкладці (32px), «kyo» на apple-icon (180px); аква-градієнт, темний текст.
2. Заголовок головної (власний профіль) — рівно **«KYO - Karton»** (абсолютний title, без шаблону). Для інших сторінок шаблон `%s · KYO` (бренд великими літерами, як у заголовку головної); `default` — «KYO - Karton».
3. Фото на сторінці картки — повністю (`contain`), ширина 18rem.
4. Кольори прогресу — як запропоновано (жовтий у світлій темі гірчичний).
5. «Редагувати» — усюди (гурти, учасниці, альбоми, теги).
6. Динамічні заголовки — для всіх 12 сторінок.

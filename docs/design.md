# Дизайн-система kyo-collector

Джерело істини для етапу 7. План — `docs/features/12-design.md`. Оновлюється в кожному під-етапі. Стан: етап 7 завершено (7a–7f): усі сторінки на токенах і примітивах, перемикач теми підключено.

## 1. Принципи
- Темна база з майже чорним фоном (вимога користувача), світла тема рівноправна; усе через токени, жодних `zinc-*`, `bg-white`, `text-white` (виняток — `PhotoBadge`).
- Акцент (аква) лише на діях і активних станах; другий колір (корал) лише у градієнті плиток-іконок і логотипа.
- Ієрархія радіусів: панель 16, плитка 12, фото 8, контрол 10, пілюлі/чипи/аватари — `rounded-full`.
- Без капсу в підписах. Звичайний регістр.
- Рух лише у відповідь на дію (ховер/фокус/натискання); `prefers-reduced-motion` вимикає зсуви й скорочує переходи.
- Не використовувати `dark:` — тему перемикають самі токени.

## 2. Токени (`src/app/globals.css`)
Кожен колір — одна змінна `light-dark(<світла>, <темна>)`; тему задає `color-scheme` на `<html>`. Утиліти Tailwind: `bg-surface`, `text-muted`, `border-line` тощо (через `@theme inline`).

### Нейтральні
| Токен | Світла | Темна | Призначення |
|---|---|---|---|
| `bg` | `#F4F4F7` | `#09090C` | фон сторінки |
| `surface` | `#FFFFFF` | `#131318` | панелі, плитки, сайдбар |
| `surface-2` | `#EFEFF4` | `#1B1B22` | вкладені блоки, ховер, поля вводу, скелетони |
| `line` | `#E3E3EA` | `#272731` | рамки панелей |
| `line-strong` | `#CFCFD9` | `#3A3A46` | декоративні рамки, ховер |
| `line-hover` | `#CFCFD9` | `line-strong` з 28% акценту | рамка плитки при `lift` |
| `fg` | `#16161D` | `#F3F3F6` | основний текст |
| `muted` | `#5A5A68` | `#A3A3B2` | другорядний текст (≥ 4.5:1) |
| `subtle` | `#8B8B99` | `#71717F` | іконки й неактивне (≥ 3:1 на `surface`) |
| `field-border` | `#82828F` | `#71717F` | рамки полів (≥ 3:1 на `bg`, `surface`, `surface-2`); плейсхолдер — `muted` |
| `overlay` | `rgb(10 10 14 / .72)` | те саме | бейджі на фото |

### Акцент (варіант A «Аква + корал»)
| Токен | Світла | Темна |
|---|---|---|
| `accent` | `#0F766E` | `#2DD4BF` |
| `accent-hover` | `#0D5F59` | `#5EEAD4` |
| `on-accent` | `#FFFFFF` | `#04201C` |
| `accent-ink` (текст/посилання/фокус) | `#0F766E` | `#2DD4BF` |
| `accent-soft` (тло активного) | `#E1F4F1` | `#10302D` |
| `accent-2` (градієнт плиток) | `#C2413A` | `#FF8A7A` |

### Статуси (кожен: заливка/іконка, `-soft` тло, `-ink` текст)
| Статус | Заливка світла / темна | `-soft` | `-ink` |
|---|---|---|---|
| `have` | `#15803D` / `#4ADE80` | `#E0F5E8` / `#12301F` | `#166534` / `#4ADE80` |
| `shipping` | `#B45309` / `#FBBF24` | `#FBEFD5` / `#33290F` | `#92400E` / `#FBBF24` |
| `wishlist` | `#BE185D` / `#F472B6` | `#FCE4F0` / `#35162A` | `#9D174D` / `#F9A8D4` |
| `danger` | `#B91C1C` / `#F87171` | `#FDE4E4` / `#351717` | `#991B1B` / `#FCA5A5` |
| `warning` | = `shipping` | = `shipping-soft` | = `shipping-ink` |

Контрасти перевіряє `src/lib/design/contrast.test.ts` (читає `globals.css`): текст ≥ 4.5:1 (`fg`, `muted`, `on-accent`, `accent-ink`, усі `-ink` на `-soft` і `surface`), іконки/нетекстове ≥ 3:1 (`subtle`, `accent`, статуси). `line-strong` — лише декоративна рамка (≈ 1.55:1), тому поля форм мають `border-field-border`. Іконки `PhotoBadge` мають окремі токени `photo-have/shipping/wishlist/accent` (однакові в обох темах, ≥ 3:1 на `overlay`), `danger`-кнопка на ховері — `on-danger`.

### Діаграми (`src/lib/stats/palette.ts`)
Одна палітра для обох тем, кожен колір ≥ 3:1 до `#FFFFFF` і до `#131318`: `#0D9488`, `#E5484D`, `#3B82F6`, `#D97706`, `#8B5CF6`, `#16A34A`, `#DB2777`, `#0284C7`. «Без альбому» `#6B6B78`, «Інші» `#9393A0`. Тест `palette.test.ts` перевіряє обидві поверхні. Розділювачі в `DonutChart` — `stroke="var(--surface)"` (7e).

## 3. Типографіка
- `Onest` (400–700, variable, кирилиця) — весь текст; `font-sans`. `Unbounded` (600/700) — лише H1, ім'я в профілі, логотип; `font-display`. Підключено через `next/font/google` у `src/app/layout.tsx`.
- Шкала: 12 (мета, бейджі) · 13 (підписи плиток) · 14 (основний) · 16 (заголовки панелей, 600) · 20 (H2, 600) · 28/32 (H1, display, `tracking-[-0.01em]`). Числа — `tabular-nums`. Описи ≤ 70 символів (`max-w-prose`).

## 4. Радіуси, тіні, відступи, сітка
- Радіуси: `rounded-panel` 16, `rounded-tile` 12, `rounded-photo` 8, `rounded-control` 10.
- Тіні: у темній темі без тіней. `shadow-lift` лише на ховері плиток (світла), `shadow-pop` для поповерів/меню. (`light-dark()` не приймає списки тіней, тому темозалежна лише змінна кольору тіні.)
- Відступи (база 4px): сторінка `px-4 md:px-6 xl:px-8`, `py-6`; між секціями `gap-8`; панель `p-4 md:p-5`; сітка `gap-3` / `gap-4` (6 колонок); у плитці `p-2.5`. Контент `max-w-[88rem]`.
- `CardGrid`: container queries — 2 → `@sm` 3 → `@xl` 4 → `@2xl` 5 → `@3xl` 6 колонок.

## 5. Стани
Утиліти (у `globals.css`): `interactive` (перехід кольору/фону/рамки/тіні/зсуву, 180мс, `--ease-ui`), `lift` (плитки: -2px, рамка `line-hover`, `shadow-lift`; без зсуву при reduced motion), `focus-ring` (використовувати як `focus-visible:focus-ring`). У `@layer base` глобальний `:focus-visible` для `a, button, summary, [tabindex]:not([tabindex="-1"]), input, select, textarea`.
| Елемент | Ховер / активний |
|---|---|
| Кнопка primary | `bg-accent` → `bg-accent-hover`, `active:translate-y-px` |
| secondary | `bg-surface-2` + рамка → `bg-line` |
| ghost | прозора → `bg-surface-2`, текст `muted` → `fg` |
| danger | м'який червоний → заливка `danger` |
| disabled | `opacity-50`, `cursor-not-allowed`, без ховера |
| Посилання в тексті | `text-accent-ink`, підкреслення з'являється на ховері |
| Посилання «Усі …» | `muted` → `fg`, шеврон зсувається на 2px |
| Плитка картки | `lift`; підпис `fg`, підзаголовок `muted` → `fg` |
| Пілюля-вкладка | неактивна: `muted` → `fg` + `surface-2`; активна: заливка акцентом |
| Чип | рамка `line` → `line-strong`; вибраний: `accent-soft` + `accent-ink` + рамка акценту |
| Пункт сайдбару (7b) | іконка в «пілюлі» 44×32: ховер `surface-2`, активний `accent-soft` |
Reduced motion: переходи й анімації скорочені до 0.01мс, `lift` не зсувається, скелетони не пульсують (`motion-reduce:animate-none`).

## 6. Примітиви (`src/components/ui/`)
Серверні компоненти (крім `ThemeSwitcher`), лише токени.
| Примітив | API | Примітка |
|---|---|---|
| `Button`, `buttonClasses()` | `variant` primary/secondary/ghost/danger, `size` sm/md, `icon` | для `Link`: `className={buttonClasses({variant})}` |
| `Panel` | `title`, `description`, `icon`, `action {href,label}`, `padding`, `headingLevel` | шапка з'являється, якщо є будь-що з title/action/description/icon |
| `IconTile` | `icon`, `size` sm/lg, `tone` accent/neutral | логотип, заголовки |
| `PageHeader` | `icon`, `title`, `description`, `actions`, `back` | єдиний `h1` сторінки |
| `PillTabs` | `items {href,label,count?,title?,leading?,current}`, `aria-label`, `scroll` | nav, `aria-current="page"`; довгі підписи обрізаються, `leading` — аватар |
| `Chip` | `selected`, `href` (посилання) або кнопка, `count`, `removable` | `removable` = чип-посилання з «×», без вкладених кнопок |
| `Badge` | `tone`, `icon` | текстові статуси |
| `PhotoBadge` | `tone`, `icon` | на фото; позицію задає батько |
| `EmptyState` | `icon`, `title`, `description`, `action` | порожні стани, not-found |
| `InlineAlert` | `tone` danger/warning/info, `role` | для `danger` `role="alert"` за замовчуванням |
| `form-controls.ts` | `inputClasses`, `selectClasses`, `labelClasses`, `hintClasses` | рамка `border-field-border`, плейсхолдер `text-muted` |
| `Skeleton` | `className` | |
| `CardGrid` | `aria-label`, діти — `<li>` | до 6 колонок |
| `StatTile` | `icon`, `value`, `label` | |
| `SelectMenu` (client) | `id`, `name`, `labelId`, `label`, `options {value,label,description?,thumb?,section?}`, `sections`, `multiple`, `value`, `placeholder`, `disabled`/`disabledText`, `searchable`, `onCommit`, `busy` | власний select/мультиселект (етап J); див. «Етап J» |
| `ArrowLink` | `href`, `direction` forward/back | посилання «далі»/«назад» у сторінці: muted -> fg, шеврон зсувається |
| `ThemeSwitcher` (client) | — | радіогрупа, стрілки/Home/End, `localStorage` (з запасом у пам'яті) |
Не робити: `bg-white`, `zinc-*`, `text-white` (поза `PhotoBadge`), `dark:`, `transition-all`, капс-підписи, нові hex у компонентах.

## 7. Іконки (`lucide-react`)
Імпорт іменований (`import { House } from "lucide-react"`). Розмір 20px у сайдбарі, 16px у кнопках/бейджах, `strokeWidth={1.75}`. Іконки `aria-hidden`; підпис — текст поруч або `aria-label` на кнопці.
Головна `House` · Колекція `GalleryVerticalEnd` · Мої гурти `UsersRound` · Темплейти `LayoutTemplate` · Каталог `BookOpen` · Додати `SquarePlus` · Налаштування `Settings` · Вийти `LogOut` · Тема `Sun`/`Moon`/`Monitor` · В наявності `Check` · В дорозі `Truck` · Wishlist `Heart` · Вітрина `Star` · Статистика `ChartPie` · Друзі `Users` (пункт меню з поповером) · далі `ChevronRight` · назад `ChevronLeft`.

## 8. Тема
- `:root { color-scheme: light dark }` — без вибору тема йде за ОС; `:root[data-theme="light|dark"]` — явний вибір. Нативні контроли й скролбари підлаштовуються самі.
- Вибір зберігається в `localStorage["kyo-theme"]` (`light`/`dark`/`system`). Інлайн-скрипт у `<head>` (`src/components/theme/theme-script.ts`) ставить/знімає `data-theme` до першого малювання; root layout не читає `cookies()`.
- `ThemeController` (клієнтський, `null`) повторно застосовує тему після ремаунту й синхронізує вкладки через `storage`.
- **Типова тема — «Як у системі»** (`DEFAULT_THEME = "system"`): сервер не ставить `data-theme`, інлайн-скрипт у `<head>` ставить атрибут лише за явним вибором із `localStorage` (`kyo-theme`), тож без вибору тему веде `prefers-color-scheme` без мигання.
- **Перемикач** (`ThemeSwitcher`, радіогрупа «Вибір теми»: «Як у системі / Світла / Темна»): у сайдбарі — кнопка `SidebarThemeMenu` (іконка поточної теми + поповер `MenuDisclosure`, варіант `list` з галочкою біля вибраного); на мобільному — секція «Тема» у «Моєму меню»; на `/settings` — панель «Тема» (варіант `segmented`).
- **Без стрибка після гідратації**: стан теми відомий лише в браузері, тому видимість і «вибраність» задає CSS від `html[data-theme]` (його ставить інлайн-скрипт до першого кадру), а не React-стан. Для цього є варіант Tailwind `theme-on:` (`globals.css`): спрацьовує на елементі з `data-value="system|light|dark"`, що збігається з поточною темою (без атрибута = system). `SidebarThemeMenu` рендерить усі три іконки з `sr-only` текстом «Тема оформлення: <назва>», а `hidden theme-on:inline-flex` лишає видимим (і доступним у дереві a11y) лише поточний; `aria-label` у summary немає. Вибраний пункт радіогрупи підсвічується `theme-on:` (а в `list` ще й галочка `Check`); `aria-checked` і roving tabindex оновлюються React після гідратації.
- **`<meta name="theme-color">`**: Next віддає два мета з `media` (за системою); при явному виборі `applyTheme` → `syncThemeColor` ставить обом колір обраної теми (`theme-colors.ts`), для «системи» повертає власні; `THEME_SCRIPT` при явному виборі ставить колір обом мета ще до гідратації (кольори вшито через `JSON.stringify` констант).
- Темну наперед: у консолі `localStorage.setItem("kyo-theme","dark")` або перемикачем.

## 9. Навігація
Додається в 7b (сайдбар 80px на десктопі, нижня панель з 6 пунктами на мобільному). Етап H: сайдбар має 7 пунктів — сьомий «Друзі» (`Users`) відкриває поповер зі списком друзів (без мене; `MenuDisclosure`, спільні класи `sidebarItemClasses` у `nav-items.ts`), підсвічується на `/u/<друг>/…`; у мобільній шапці — кнопка «Друзі (N)» з тим самим поповером. Нові пункти — лише з іконкою зі списку вище й коротким українським підписом.

## 10. Плитки й сітки (7c)
- Усі сітки карток і гуртів — `CardGrid`; колонки за шириною самої колонки (container queries). Дві щільності:
  - `full` (профіль, вітрина, останні, перегляд темплейту, «Мої гурти»): 2 → `@sm` 3 → `@xl` 4 → `@2xl` 5 → `@5xl` (1024px) 6.
  - `aside` (колекція/каталог з фільтрами 16rem, біндер з панеллю альбомів): 6 вже від `@3xl` (768px).
  - Розрахунок (контент = вікно − 80 сайдбар − відступи 48/64): вікно 1024 → 896px: `full` 5 колонок (фото ~150px); вікно 1280 → 1136px: `full` 6 (~176px), `aside` 848px: 6 (~128px); вікно 1440 → ~1296px, 1920 → 1344px: 6. `CollectionGrid` не приймає колонок. Плитки темплейтів (`/templates`, `/catalog/templates`) — власна сітка 1/2/3/4 (`@xl`/`@3xl`/`@6xl`). Редактор темплейту (пікер, розділ) лишається щільним `auto-fill`.
- `CardTile`: панель `rounded-tile border-line bg-surface p-2 lift`; фото `rounded-photo` з внутрішньою рамкою; бейджі на фото — `PhotoBadge` (статус зліва зверху, ×N справа знизу, зірочка вітрини справа зверху — `PhotoBadge shape="circle"`). У каталозі «У колекції» (Check) — на фото.
- `TemplateCardTile`: `data-state="have|shipping|none"`; шар `bg-photo-have opacity-30` / `bg-photo-shipping opacity-35` (токени `photo-*` однакові в обох темах).
- `IconTile` accent: градієнт `accent -> accent-hover` (як у логотипі).
- Статус на фото плитки (`StatusPhotoBadge`): плитка — `@container`; вужче `9.5rem` лише іконка (текст `sr-only`), щоб не налазити на зірочку вітрини. `lift-link` піднімає плитку лише коли курсор над посиланням. `CARD_TILE_SIZES` живе в `ui/card-grid.tsx`.

## 11. Форми й вибір (7d)
- Поля — `inputClasses`/`selectClasses`; компактні варіанти виводяться з них (`replace("w-full ", "")`). Чекбокси-теги й радіо-статуси — чип-вигляд: `<input class="peer sr-only">` + `<span>` з `peer-checked:` і `peer-focus-visible:focus-ring`. Одиночні чекбокси — `accent-accent`.
- Тригер кастомного select (`SelectMenu`) — `selectTriggerClasses` (з `form-controls.ts`: вигляд `selectClasses` + `flex justify-between`, `ChevronDown`, `focus-visible:focus-ring`); плейсхолдер у тригері — `text-muted`. Нативні `<select>` лишились лише у формах `/add`, редагування картки, статусі на сторінці картки та редакторі темплейтів (плитку каталогу замінила кнопка «+», етап 19).
- Кнопка-обгортка файлового input: `buttonClasses(...)` на `label` + `has-[:focus-visible]:focus-ring`.
- Видалення — `Button variant="danger"`; помилки форм — `InlineAlert tone="danger"` (є також `success` — токени `have`, `role="status"`) або `text-danger-ink` під полем. Тест `src/lib/design/no-raw-colors.test.ts` стежить за всіма `.ts`/`.tsx` у `src/` (винятки: `lib/stats/palette.ts`, `components/theme/theme-colors.ts`; у `photo-badge.tsx` дозволено лише `text-white`), ловить також `rgb(a)/hsl(a)/oklch(` і забороняє старий `focus:ring`.

## 12. Профіль, статистика, гурти, темплейти (7e)
- Профіль (структуру переписано в етапі 18, див. нижче): банер -> смужка -> діаграма + вітрина -> «Останні додані». Панелі «Колекція за групами», «Вітрина», «Останні додані» (`Panel` з іконкою; «Уся колекція» — `action`). Заголовок розбивки `StatsBreakdown` усередині панелі — `h3` (`headingLevel={3}`).
- Діаграма: розділювачі зрізів `stroke="var(--surface)"`, підказка `bg-surface border-line shadow-pop`, маркер легенди — круг 10px, число в центрі `text-fg`.
- Перемикачі (група діаграми, люди, розділи гурту, Усі/Бракує) — `PillTabs`; `PeopleSwitcher` показує аватар (`name`, `avatarUrl` в опції); чипи учасниць — `Chip`. `AlbumPanel` — навігаційна панель, активний альбом `border-accent bg-accent-soft`.
- Біндер: `GroupHeader` = `PageHeader` (фото соло-виконавця як `leading`) + `PillTabs` «Картки / Статистика»; розділи альбомів — `Panel`.
- Темплейти: `TemplateView` — `PageHeader` + `Panel` з автором і прогресом + `PillTabs` + легенда (`bg-photo-have` / `bg-photo-shipping`). Редактор: `Panel`, `form-controls`, `Button`; сітки пікера лишаються щільними `auto-fill`. `ConfirmDialog` — `bg-surface`, `backdrop:bg-overlay`, кнопки `Button` (danger/primary).

### Правила 7e (доступність і відступи)
- `aria-current`: навігаційні `Chip` з `href` без `removable` мають `"page"` (як `PillTabs` і `AlbumPanel`); чип-посилання з «×» (прибрати фільтр) — без `aria-current`; чип-кнопка — `aria-pressed`.
- Лічильник у `PillTabs`/`Chip`: візуальне число `aria-hidden`, для скрінрідера — sr-only «, 5 карток» (проп `countLabel`), тож ім'я виходить «Усі групи, 5 карток».
- `PageHeader`: нижній відступ типово `mb-6`, змінюється `className`; `preserveLineBreaks` — лише для довільного тексту користувача (опис темплейту).
- Scroll-контейнери (`overflow-x-auto`) із фокусованими дітьми мають `-m-1.5 p-1.5` (або `-m-1 p-1`), щоб кільце фокусу не обрізалось.
- `Panel as="div"` не отримує `aria-labelledby` (div без ролі); `!клас` пишемо як `клас!` (Tailwind 4).
- Контраст `muted` на `accent-soft` ≥ 4.5 перевіряє `contrast.test.ts`.

## Етап G (поліровка)
- Прогрес темплейтів: токени `--progress-low/mid/high` (червоний, жовтий, зелений; у світлій темі жовтий гірчичний заради контрасту) і утиліта `progress-fill`, що читає `--progress` (0-100) з інлайн-стилю й інтерполює в oklch.
- Фільтри колекції на `md+` липкі (`md:sticky md:top-6`) і прокручуються самі; на мобільному без змін.
- Сторінка картки: фото в рамці-плитці (`rounded-tile border-line bg-surface p-2`), повністю (`contain`), колонка 18rem (`CARD_DETAIL_LAYOUT`).
- Favicon: аква-градієнт з темним текстом (кольори темної теми, `BRAND_ICON_*` у `theme-colors.ts`), «k» 32px (`src/app/icon.tsx`), «kyo» 180px (`apple-icon.tsx`); шрифт `assets/fonts/unbounded-700-kyo.ttf`. `/icon` і `/apple-icon` публічні в proxy.
- Заголовки вкладок: root `default` «KYO - Karton», шаблон `%s · KYO`; головна — абсолютний «KYO - Karton». Динамічні — `generateMetadata` через `src/lib/metadata/{titles,load,resolvers}.ts`.

## Етап H (мініатюри в таблицях розбивки)
- У розгорнутих таблицях «Усі альбоми / учасниці / групи» (`StatsBreakdown`) перед назвою — мініатюра 28px (`StatThumb`): обкладинка альбому (`rounded-photo`), фото учасниці (`rounded-full`), зображення групи як на плитці «Мої гурти». Без зображення — літера на `bg-surface-2 text-subtle`; «Без альбому» / «Уся група» — іконки `Disc3` / `UsersRound`. Мініатюри декоративні (`alt=""`, `aria-hidden`). Легенда діаграми без мініатюр (вона — ключ кольорів).

## Етап I (вітрина-«сцена»)
- **Правило (оновлено в етапі 18):** на профілі два «гучні» місця: банер угорі й вітрина (компактна, праворуч); решта — спокійні панелі на токенах.
- **Токени** (`globals.css`, обидві теми через `light-dark`): `--stage-a/-b` (краї градієнта аква → корал), `--stage-glow-1/-2` («прожектори»), `--stage-line` (рамка, пунктир порожніх силуетів), `--stage-ring` (кільце навколо фото, ≥ 1.4 до тла), `--stage-fg/-muted` (текст на сцені, ≥ 4.5 до всіх чотирьох крайніх кольорів), `--stage-halo-color` (кольорова тінь-ореол). Голограма не залежить від теми (лежить на фото, як `--photo-*`): `--holo-1..3`, `--holo-shine`. У `@theme inline`: `stage-fg/-muted/-line/-ring`; ті ж імена в `COLOR_TOKENS` (`cn.ts`).
- **Виняток із «без тіней»:** ореол `--stage-halo-color` під фото працює в обох темах, але лише на сцені («світло сцени»).
- **Утиліти:** `stage-bg` (фон сцени: два радіальні прожектори + діагональний градієнт, рамка), `stage-item` (картка: нахил `--tilt` у спокої; при ховері/`:focus-visible` вирівнювання, підйом −4px, scale 1.03, ореол і голограма), `stage-halo` (шар-ореол, лише opacity), `holo` / `holo-idle` (голограма: `::before` фольга `color-dodge`, `::after` відблиск `soft-light`; opacity лежить на псевдоелементах, бо opacity на самому шарі ізолював би blend від фото). Анімуються лише `rotate/translate/scale/transform/opacity`; ховер-правила в `@media (hover: hover)`; нахил і рух — лише `prefers-reduced-motion: no-preference` (у reduced motion голограма лише з'являється).
- **Розкладка** (`src/lib/collection/showcase-layout.ts`, сцена — `@container`): 1 — solo; 2–4 — ряд (головна 16rem + решта 12rem); 5–12 — сітка з головною 2×2 (5: 4 колонки; 6–7: 5; 8–9: 6; 10–12: 5; планшет @xl — 4). Телефон: 2–4 — головна зверху, решта в рядку; 5+ — горизонтальна стрічка зі scroll-snap (головна шире за решту). Нахили — `showcaseTilt(i)` (головна −2°, решта цикл ±1.5°).
- **Рух за курсором:** `ShowcaseTilt` (`'use client'`, без бібліотек і React-стану) — делегований `pointermove` на `<ul>`, rAF, `getBoundingClientRect` лише при вході на картку, пише `--px/--py` і `data-tilt` на `<li>`. Вмикається лише для миші (`hover: hover`, `pointer: fine`) і без reduced motion; без JS діє чистий CSS.
- **Склад:** `ShowcaseSection` (точка входу, API не змінився) -> `ShowcaseStage` / `ShowcaseEmpty` / `Panel`+`InlineAlert` (помилка). Підписи (назва + гурт · учасниця · альбом) завжди видимі; зірочка власника поза `<Link>`. Друг із порожньою вітриною блоку не бачить.

## Етап J (кастомні select-и і мультиселект у фільтрах)
- **Де:** фільтри колекції/каталогу/колекції друга (`CollectionFilters`): гурт, учасниця, альбом — мультиселект; сортування — одиночний `SelectMenu`. Теги лишаються чипами, «Лише з дублікатами» — чекбокс. Інші select-и сайту поки нативні.
- **Вигляд** (лише токени): тригер — `selectTriggerClasses`; панель `rounded-panel border-line bg-surface shadow-pop p-1.5`; опція `rounded-control px-2.5 py-1.5 text-sm`, активна (`data-active`) `bg-surface-2`; у мульти — квадрат 16px (`border-field-border`, вибраний `bg-accent text-on-accent` + `Check` 12px), в одиночному вибрана — `text-accent-ink` + `Check` праворуч. Мініатюра 24px (`CatalogImage`, `alt=""`): гурти й альбоми `rounded-photo`, учасниці `rounded-full`. Заголовок секції (гурт) — `text-[12px] font-medium text-subtle`, `sticky`. Підвал (мульти): «Вибрано: N» (`aria-live`), «Скинути» (ghost) і «Готово» (primary sm). Пошук (опцій > 8) — `inputClasses` з іконкою `Search`; порожньо — `role="status"` «Нічого не знайдено».
- **Поповер:** `<div popover="auto">` у top layer (не обрізається `overflow` липкого `aside`; світло-закриття й Escape дає браузер). `display:flex` лише для `:popover-open` (`[&:popover-open]:flex`), інакше автор-стиль перебив би UA-правило. Позиція — `placePopover()` (`popover-position.ts`): `position: fixed`, вниз або вгору, притискання до країв (8px), ширина ≥ тригера і 18rem, `max-height` ≤ 24rem і ≤ доступного місця; перерахунок при `scroll` (capture, крім самого списку) і `resize`. Менше `md` — нижній аркуш (`max-md:` класи, `max-h-[75dvh]`, `backdrop:bg-overlay`, safe-area), інлайн-позицію не ставимо.
- **ARIA** (select-only combobox): тригер `role="combobox"` + `aria-haspopup="listbox"`, `aria-expanded`, `aria-controls`, `aria-labelledby="<label> <trigger>"`; список `role="listbox"` (`aria-multiselectable` у мульти), опції `role="option"` + `aria-selected`; секції — `role="group"` з `aria-labelledby`. Фокус лишається на полі пошуку або на списку, активна опція — `aria-activedescendant`.
- **Клавіатура:** на тригері Enter/Space (клік) і ArrowDown відкривають, ArrowUp відкриває з останньою; у списку стрілки, Home/End (без пошуку), PageUp/PageDown (±10), Space/Enter перемикають (в одиночному — вибирають і закривають), Ctrl/Cmd+Enter закриває, Enter у пошуку не сабмітить форму, Tab закриває (застосовує) і йде далі від тригера, Escape закриває; **у мульти Escape застосовує вибір (свідомо, як «Готово»), а не скасовує**; Backspace/Delete при порожньому пошуку (або Ctrl+Backspace) — «Скинути все»; підказка про клавіші — прихований `aria-describedby` на списку; пробіл у typeahead додається до буфера, якщо набір триває; typeahead без поля пошуку (сортування).
- **Застосування:** мультиселект — при закритті, якщо вибір змінився (`router.replace`, один запит); одиночний — одразу; теги й дублікати — одразу; кнопки «Застосувати» немає (пошук — Enter або лупа `type="submit"` `aria-label="Шукати"`). Hidden inputs з `name` — по одному на закомічене значення (працює й без JS).
- **Семантика:** між типами AND, усередині типу OR; учасниці й альбоми уточнюють лише свій гурт (IVE + ITZY + Gaeul -> Gaeul з IVE + увесь ITZY): `group_id=in.(…)` плюс `or=(member_id.in.(…),group_id.in.(<гурти без вибраних учасниць>))`, окремий `or=` для альбомів. Учасниці й альбоми доступні лише при вибраних гуртах («Спершу оберіть групу»); при ≥ 2 гуртах список — секції за гуртом; учасниць соло-виконавців немає.
- **URL:** повторювані `?group=&group=&member=&album=` (кожен тип відсортований, до 20); старі одиночні посилання відкриваються так само. Посилання на колекцію з інших сторінок — `collectionGroupHref()`.

## Етап 18 (переробка профілю)
- **Структура:** банер (`ProfileBanner`) -> смужка підсумку (`ProfileSummaryStrip`) -> сітка: діаграма «Колекція за групами» ліворуч + вітрина праворуч (`xl:grid-cols-[minmax(0,1fr)_22rem]`, нижче `xl` — один стовпець) -> «Останні додані». Друг без вітрини: діаграма на всю ширину.
- **Банер** (`src/components/profile/`): темний в обох темах (токени `--hero-a/-b/-glow/-scrim/-fg/-muted/-line/-focus`, у `@theme inline` — `hero-fg/-muted/-line`, не залежать від теми, як `--photo-*`). Фон — розмита обкладинка улюбленого альбому (`blur-2xl scale-110`, `unoptimized`, `aria-hidden`) під скримом `hero-scrim`; без альбому — градієнт `hero-bg` аква -> корал. Портрет 5:7 (`w-33 md:w-40 xl:w-50`, `loading="eager"`), Google-аватар підміняється на `=s640-c` (`avatarSrcForSize`), без фото — ініціали на градієнті `accent -> accent-2`. Ім'я — єдиний `h1`: `font-display` 32/44/60px, `line-clamp-2`. Чипи `@username` і «З нами з <рік>» — без капсу. Фокус у банері — `--hero-focus`.
- **Кнопки:** «Колекція» primary, «Гурти» і «Темплейти» — варіант `glass` (`Button`, лише для банера); власнику від `md` — іконкова «Додати картку» (`SquarePlus`, -> `/add`) і «Редагувати» (`Pencil`, -> `/settings`; на телефоні лише іконка вгорі праворуч). На телефоні три кнопки в `grid-cols-3`.
- **Улюблені:** учасниця й альбом з мініатюрами, посилання в біндер із `?member=`/`?album=`; вибір — `/settings`, панель «Улюблене» (`Sparkles`, два одиночні `SelectMenu` із пошуком і секціями за гуртом, «Прибрати»).
- **Смужка:** ліворуч мініатюри 6 останніх доданих карток (клік — сторінка картки, «+N» — колекція), праворуч `StatTile variant="inline"` (картки, копії лише коли відрізняються, гурти, альбоми). Підписи звичайним регістром.
- **Вітрина (ліміт 4):** `showcaseLayout`: `solo | pair | trio | quad`; вузька колонка (< `@xl`) — `grid-cols-2` (trio: головна `col-span-2` зверху), від `@xl` — ряд. Режимів 5–12, стрічки зі scroll-snap і другого `<ul>` більше немає. Падинг сцени `p-4 @xl:p-6`.

## Етап 19 (швидке «+» і панель «Уже є в каталозі»)
- **«+» на фото** (`QuickAdd`, `src/components/collection/quick-add.tsx`): кругла кнопка `absolute right-1 top-1 size-11` із `PhotoBadge shape="circle" tone="accent"` (ховер — `ring-2 ring-photo-accent`), лежить поруч із `<Link>` плитки (не всередині). Клік відкриває меню статусів (have / shipping / wishlist), вибір одразу додає картку (кількість 1). Під час запиту іконка `Loader2`, `aria-disabled`. Після успіху «+» заміняється бейджем статусу (`StatusPhotoBadge`, для have «У колекції»); помилка — `role="alert"` поверх фото на 4 с. Предок із `data-quick-add-scope` — плитка: при виборі фокус переходить на її посилання.
- **`ActionMenu`** (`src/components/ui/action-menu.tsx`, логіка `action-menu-logic.ts`): загальна «menu button» за WAI-ARIA: тригер `aria-haspopup="menu"`, панель `popover="auto" role="menu"` у top layer (`rounded-panel border-line bg-surface shadow-pop`, мін. ширина 11rem), пункти `role="menuitem"` (`menuItemClasses`, іконка в `-ink` тоні) з roving `tabindex`. Позиція — `placePopover(..., align)`: `end` вирівнює по правому краю тригера. Клавіатура: Enter/Space/ArrowDown — відкрити з першим пунктом, ArrowUp — з останнім; стрілки по колу, Home/End, Tab закриває, Escape — браузер; фокус повертається на тригер.
- **Панель на `/add`** (`catalog-matches-panel.tsx`, хук `use-catalog-matches.ts`): від `xl` права липка колонка (`grid-cols-[minmax(0,42rem)_minmax(20rem,26rem)]`, `xl:sticky xl:top-6`, список прокручується всередині); нижче `xl` — під формою й кнопкою сабміту (список `max-h-[26rem]`), над кнопкою за наявності збігів — `InlineAlert warning` з якорем «Переглянути». Фільтр поступовий (гурт -> +учасниця -> +альбом), ліміт 60 + підказка звузити. Розділ «Ймовірно, це та сама картка» (точні й схожі, `SIMILAR_THRESHOLD = 0.3`, `ring-2 ring-warning`) і «Інші картки»; мініатюри 3 у ряд, посилання `target="_blank"`, «+» або бейдж статусу як на плитці каталогу. Стани: порожній (гурт не обрано), скелетони, «Таких карток ще немає», помилка (не алерт).


## Етап 23 (фідбек №6: теги, кольори альбомів, фото гурту, селекти у формі, `/add/catalog`)
- **Теги (23c):** основні = системні (`tags.is_system`) — `ChoiceChip`; решта — `SelectMenu` «Інші теги…» з пошуком (`TagPicker`, `src/components/ui/tag-picker.tsx`; логіка `lib/catalog/tag-split.ts`). У фільтрах `name="tag"` у чипів і в hidden-значень поля (один параметр URL), у формі `tagIds`; вибрані не-основні теги у формі — чипи-кнопки з «×». На сторінці гурту (`TagChips`) видно основні, вибрані й топ-6 за кількістю карток, решта — `<details>` «Ще N тегів».
- **Форма картки (23b):** гурт / учасниця / альбом — одиночні `SelectMenu` (мініатюри, пошук від 9 опцій, нижній аркуш на телефоні). «Уся група» і «Інше» — перші опції зі значенням `""`; «Інше» має значок `Layers` (`SelectOption.icon = "other"`), як і в фільтрі «Альбом».
- **Колір шматка діаграми (23e):** лише діаграма «За альбомами» (гурт і профіль з вибраним гуртом). Сирий домінантний колір обкладинки лежить у `albums.cover_color`; під час рендеру `chartColorFromCover` підбирає світлоту в OKLCH так, щоб контраст і до світлої, і до темної поверхні був ≥ 3:1 (WCAG 1.4.11), `assignSliceColors` розводить сусідів (ΔE ≥ 0.08, у т.ч. від «Інше»/«Решта»). Сірі обкладинки й альбоми без обкладинки беруть колір палітри.
- **`/add/catalog` (23f):** учасниці — сітка круглих аватарів (`minmax(6rem,1fr)`), альбоми — сітка квадратних обкладинок (`minmax(8rem,1fr)`) з назвою, роком і кольоровою смужкою `h-1.5` внизу обкладинки (колір діаграми). Своя плитка — `<button>` (олівець у куті), чужа — статична з `title`. Остання плитка — пунктирна «+ Додати …». Клік відкриває модалку (`ModalDialog`, `<dialog>.showModal()`, `shadow-pop`, ширина `min(32rem, 100vw − 2rem)`): фото + «Замінити/Прибрати», назва (і дата альбому), «Зберегти», знизу «Видалити» (danger, `ConfirmForm` — вкладений діалог). Шапка гурту: фото 64px, назва, бейдж «Гурт/Соло», «Статистика» і меню «⋯» (`ActionMenu`: «Редагувати гурт» → та сама модалка з перемикачем Гурт/Соло, «Видалити гурт»). Теги — хмара чипів: системні з замком, свої — кнопки (модалка), чужі — статичні; нове поле «Новий тег» під хмарою. Ліва панель гуртів має мініатюри 32px.

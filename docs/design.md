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
| `ArrowLink` | `href`, `direction` forward/back | посилання «далі»/«назад» у сторінці: muted -> fg, шеврон зсувається |
| `ThemeSwitcher` (client) | — | радіогрупа, стрілки/Home/End, `localStorage` (з запасом у пам'яті) |
Не робити: `bg-white`, `zinc-*`, `text-white` (поза `PhotoBadge`), `dark:`, `transition-all`, капс-підписи, нові hex у компонентах.

## 7. Іконки (`lucide-react`)
Імпорт іменований (`import { House } from "lucide-react"`). Розмір 20px у сайдбарі, 16px у кнопках/бейджах, `strokeWidth={1.75}`. Іконки `aria-hidden`; підпис — текст поруч або `aria-label` на кнопці.
Головна `House` · Колекція `GalleryVerticalEnd` · Мої гурти `UsersRound` · Темплейти `LayoutTemplate` · Каталог `BookOpen` · Додати `SquarePlus` · Налаштування `Settings` · Вийти `LogOut` · Тема `Sun`/`Moon`/`Monitor` · В наявності `Check` · В дорозі `Truck` · Wishlist `Heart` · Вітрина `Star` · Статистика `ChartPie` · Друзі `Users` · далі `ChevronRight` · назад `ChevronLeft`.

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
Додається в 7b (сайдбар 80px на десктопі, нижня панель з 6 пунктами на мобільному). Нові пункти — лише з іконкою зі списку вище й коротким українським підписом.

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
- Кнопка-обгортка файлового input: `buttonClasses(...)` на `label` + `has-[:focus-visible]:focus-ring`.
- Видалення — `Button variant="danger"`; помилки форм — `InlineAlert tone="danger"` (є також `success` — токени `have`, `role="status"`) або `text-danger-ink` під полем. Тест `src/lib/design/no-raw-colors.test.ts` стежить за всіма `.ts`/`.tsx` у `src/` (винятки: `lib/stats/palette.ts`, `components/theme/theme-colors.ts`; у `photo-badge.tsx` дозволено лише `text-white`), ловить також `rgb(a)/hsl(a)/oklch(` і забороняє старий `focus:ring`.

## 12. Профіль, статистика, гурти, темплейти (7e)
- Профіль: шапка — `Panel` з аватаром, іменем (`pageTitleClasses`), `@username` і `StatTile` (картки, копії лише коли відрізняються, групи); далі панелі «Колекція за групами», «Вітрина», «Останні додані» (`Panel` з іконкою; «Уся колекція» — `action`). Заголовок розбивки `StatsBreakdown` усередині панелі — `h3` (`headingLevel={3}`).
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

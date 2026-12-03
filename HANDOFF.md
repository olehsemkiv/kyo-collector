# HANDOFF — kyo-collector

> Читай цей файл на початку нової сесії. Оновлено: 2026-12-03, після етапу 7 (дизайн, під-етапи 7a–7f) — фідбек №1 і дизайн повністю зроблено.
> Користувач пише українською — відповідай українською.

## 1. Де ми зараз (коротко)

- **Сайт працює:** https://kyo-collector.vercel.app — вхід через Google, 2 користувачі (власник + друг Bohdan, username `stromz12345`).
- **Фідбек №1** (`docs/feedback-01.md`) розбито на етапи A–F. Готово й задеплоєно: **A** (назва альбому під карткою, діаграма за гуртами), **B** (соло-виконавці, дата релізу, обкладинки, фото учасниць — `docs/features/07-catalog-extras.md`), **C1+C2** (спільний каталог карток + колекція зі статусами, меню «Колекція / Мої гурти / Каталог / Додати» — `docs/features/08-catalog-cards.md`), **D** («Мої гурти» — `docs/features/09-my-groups.md`), **E** (вітрина — `docs/features/10-showcase.md`; міграція `…12_showcase.sql` застосована в Supabase), **F** (темплейти — `docs/features/11-templates.md`; міграція `…13_templates.sql` застосована).
- **Етап 7 — дизайн** (`docs/features/12-design.md`, дизайн-система `docs/design.md`, референс kcollect.net у `docs/references/kcollect-*`): готово 7a–7f. Палітра «Аква + корал», шрифти Onest + Unbounded (next/font), іконки lucide-react, `cn` = tailwind-merge з токенами. Світла й темна теми на токенах (`light-dark()` + `color-scheme` у `src/app/globals.css`), тема за замовчуванням — **як у системі**, вибір у `localStorage` (`kyo-theme`), без мигання (інлайн-скрипт у `<head>`, стан перемикача до гідратації — CSS-варіант `theme-on:`). Перемикач: кнопка в сайдбарі, «Моє меню» на мобільному, `/settings`. Каркас: сайдбар 80px з іконками (Головна/Колекція/Мої гурти/Темплейти/Каталог/Додати, друзі-аватарки, налаштування, меню), на мобільному — нижня панель із 6 пунктів + міні-шапка. Сітки карток — `CardGrid` (container queries): 6 у ряд (`density="full"` від ~1000px контейнера, `"aside"` поруч із фільтрами/панеллю — від ~768px). Примітиви — `src/components/ui/`.
- **Наступне:** нічого запланованого — питати користувача (кандидати: мобільна перевірка, пункти з розділу 8, нові фічі).
- **Модель даних:** `cards` = спільний каталог (`owner_id` = автор, редагує/видаляє лише автор; видалити картку, яку має хтось інший, не можна — `kyo:card_in_use`). `collection_items` = записи колекції (PK user_id+card_id, status have/shipping/wishlist, quantity, note). Статистика й усі лічильники рахують **лише `have`**; shipping показуємо окремо («+M в дорозі»), wishlist — лише в /cards на вкладці. Вітрина: `collection_items.featured_at` (лише have, до 12, тригер `collection_items_featured_guard` знімає зірочку при зміні статусу; клієнт може оновлювати лише цю колонку). Темплейти: `templates` → `template_sections` → `template_cards` (картка в темплейті лише раз), `template_saves` («Додати до моїх»; автор не має рядка). Спільні, редагує/видаляє лише автор; збереження — RPC `save_template` (перезапис розділів), читання — `template_list(owner, 'mine'|'all', template_id?)` і `template_items`. Прогрес — лише have.
- **Git:** гілка `main`, усе закомічено й запушено. Коміти фідбеку: `66a09d0` (A), `b54f8ed` (B), `99554af` (C1), `c2bb42c` (C2), `1aca51d` (D), `22256c6` (E), `6e5599e` (F). Дизайн: `3c14157` (7a), `12adac4` (7b), `a4cf1f9` (7c), `9f7de4b` (7d), `9eb39d7` (7e), 7f — див. `git log`.
- **Тести:** 1417 Vitest зелені; `npm run lint`, `npm run build` зелені. Ґарди дизайну: `src/lib/design/contrast.test.ts` (контраст токенів обох тем), `no-raw-colors.test.ts` (у всьому `src/` заборонені сирі кольори `zinc-*`, `bg-white`, hex тощо — лише токени; винятки: `lib/stats/palette.ts`, `components/theme/theme-colors.ts`, `text-white` у `photo-badge.tsx`).

## 2. Акаунти й середовища — ⚠️ ВАЖЛИВО

- **Тільки особисті акаунти.** На цьому комп'ютері/браузері є ще робочі GitHub і Vercel («oleg manual») — **ніколи** не пушити й не деплоїти туди.
  - GitHub: **olehsemkiv** → репозиторій https://github.com/olehsemkiv/kyo-collector (private).
  - У репозиторії закріплено `git config --local` (особистий email і `credential.https://github.com.username=olehsemkiv`). Перед push перевір `git remote -v` (має бути `olehsemkiv`).
  - Vercel: команда **«Oleh's projects»** (Hobby), проєкт `kyo-collector`, auto-deploy з `main`. Якщо після push збірка не стартує (буває при збоях GitHub — банер «GitHub Outage»): Deployments → **Create Deployment** → `main` → Deploy to Production (етап E так і деплоївся). Перед діями у Vercel перевір, що вгорі ліворуч саме «Oleh's projects».
- **Supabase:** проєкт `jjkwcfnszbroztphaaqi` (Free), URL `https://jjkwcfnszbroztphaaqi.supabase.co`.
  - Ключі: лише **publishable** (`sb_publishable_…`) у `.env.local` і у Vercel. Secret key видалено (він потрапив у чат) — **не створювати новий без потреби**.
  - Auth → URL Configuration: Site URL `https://kyo-collector.vercel.app`; Redirect URLs `http://localhost:3000/**`, `https://kyo-collector.vercel.app/**`.
  - Auth → Hooks: **Before User Created** → `public.hook_before_user_created` (білий список).
- **Google Cloud** (проєкт «My First Project»): OAuth client «kyo-collector web», redirect URI `https://jjkwcfnszbroztphaaqi.supabase.co/auth/v1/callback`. Застосунок у режимі **Testing** → кожен новий користувач має бути в **Audience → Test users**.
  - ⚠️ Кнопка Save у панелі «Add users» **не спрацьовує з автоматизації** (Claude in Chrome) — попроси користувача натиснути Save вручну.
- **Користувачі сайту:** 2 — власник і друг. Список email — у таблиці `public.allowed_emails` (у репозиторії email не зберігаємо).

### Як додати нового користувача
1. SQL Editor: `insert into public.allowed_emails (email) values ('нижній.регістр@gmail.com') on conflict do nothing;`
2. Google Cloud → Google Auth Platform → Audience → Test users → Add users → **Save (вручну користувачем)**.
3. Людина один раз входить на сайт → профіль створюється тригером.

## 3. Дозволи від користувача (постійні)
- **Деплой — сам.** Після коміту можна `git push origin main` без окремого питання (Vercel перезбирає сайт), потім перевірити живий сайт.
- **Коміти — тільки коли користувач просить** («коміть»). Один етап = один коміт.
- **Секрети/ключі** користувач вводить сам (Claude не вводить API-ключі в поля, навіть publishable). Назви змінних, URL — можна.
- **Міграції** Claude застосовує сам через Supabase SQL Editor у Chrome користувача (вставка через `window.monaco.editor.getModels()[0].setValue(...)`, потім Run; на «Potential issue detected» → Run query).

## 4. Як ми працюємо (процес з CLAUDE.md)
Для кожної фічі: **planner** → план у `docs/features/NN-*.md` → **схвалення користувача** (рішення питати через AskUserQuestion) → **developer** → паралельно **tester** + **reviewer** → developer виправляє одним списком → Claude застосовує міграцію і перевіряє в браузері на тестових даних → коміт за командою → push (деплой).
Агенти: `.claude/agents/{planner,developer,tester,reviewer}.md`. Скіл дизайну: `.claude/skills/frontend-design`.

## 5. Технічні нюанси, на яких уже спіткнулися (не повторювати)
1. **Права на таблиці.** Цей Supabase-проєкт НЕ видає прав на нові таблиці автоматично, а дефолт може містити `TRUNCATE`. Для кожної таблиці/view: `revoke all … from anon, authenticated` (+`public` для view), потім явні мінімальні `grant`. View — `with (security_invoker = true)`. (Записано в CLAUDE.md.)
2. **Next 16 + cacheComponents: `Date.now()` під час prerender.** Supabase `getClaims()`/запити читають `Date.now()`. Будь-який серверний код, що звертається до Supabase **до** іншого динамічного доступу (особливо в `Promise.all` або в layout), має спершу викликати `await connection()` з `next/server`. Симптом — червоний індикатор «1 issue» в dev і `blocking-prerender-current-time` у лозі.
3. **Layout не можна ламати.** `(app)/error.tsx` не ловить помилки layout → сайдбар і шапка використовують `getCurrentUserSafe()` / `listFriends()`, які ніколи не кидають (з `unstable_rethrow`).
4. **OneDrive + dev-сервер.** Turbopack інколи не бачить змін (особливо CSS). Лікується: зупинити dev, `rm -rf .next`, знову `npm run dev`.
5. **`next/image` для фото карток** — `unoptimized` (вони вже стиснуті; економимо ліміт Vercel).
6. **Context7** налаштований у `.mcp.json`, але в цій сесії не завантажувався — агенти перевіряли API за `node_modules` (`node_modules/next/dist/docs/` для Next). У новій сесії підтвердити `context7`, якщо застосунок спитає.
7. **`window.confirm()` у каталозі** (видалення, гурт↔соло) вішає автоматизацію Chrome. Перед кліком виконати `window.confirm = () => true` через javascript_tool.
8. **Профіль (E):** порядок — шапка → діаграми → «Вітрина» → «Останні додані» (рішення користувача). Порожня вітрина друга не показується; картки вітрини лишаються в «Останніх доданих».
9. **Етап B, свідомі компроміси:** bucket `catalog` (обкладинки, фото учасниць) публічний, як і `cards`. Тригери соло — security definer у межах групи автора. Фото соло-учасниці, додане не автором групи, після видалення групи лишається сиротою в Storage. Тригер `cards_solo_member` на етапі C треба перенести на нову таблицю каталожних карток.
10. **Великі міграції з даними:** перед застосуванням знімок агрегатів (кількості/суми), після — звірка; перевірки поведінки — одним `do $$ … raise exception 'REPORT…' $$` (усе відкочується). Результат SQL Editor читати з DOM (`[role=gridcell]`), вихід javascript_tool обрізається ~1000 символів. Міграції, що ламають старий код, ділити на «сумісна → деплой → прибирання».
11. **Вікно Chrome користувача розгорнуте** — `resize_window` не змінює viewport, мобільний вигляд так перевірити не вдалося.
12. **Дизайн (етап 7):** лише токени (`bg-surface`, `text-fg-muted`, `border-border`…) — сирі кольори валить `no-raw-colors.test.ts`. Класи зливати через `cn()` (tailwind-merge знає наші токени). Тема: `localStorage` `kyo-theme` (`light`/`dark`/`system`, за замовчуванням system); щоб глянути темну — `localStorage.setItem("kyo-theme","dark")` і перезавантажити. Іконки стану теми — варіант `theme-on:` (без стрибка при гідратації). Hover на картках — утиліта `lift-link` (`:has(a:hover)`), `<a>`-кнопки — `not-disabled:` замість `enabled:`.
13. **Hydration mismatch після великих змін** у dev — зазвичай застарілий кеш: зупинити dev, `rm -rf .next`, запустити знову (див. п. 4).
14. **Перевірки під логіном** — у Chrome користувача (Claude in Chrome), там він залогінений на localhost. Dev-індикатор Next перенесено вправо вниз (`next.config.ts`), бо закривав меню. `python3` у Git Bash — заглушка Windows Store, використовувати `python`.

## 6. Структура (де що)
- План і рішення: `docs/plan.md` (розділ «Відомі обмеження» в кінці), фічі: `docs/features/01…12-*.md`, дизайн-система: `docs/design.md`, референси: `docs/references/`.
- Міграції (застосовані в цьому порядку): `supabase/migrations/20261202…_auth_profiles.sql`, `…03_catalog.sql`, `…04_cards.sql`, `…05_collection.sql`, `…06_stats.sql`, `…07_friends.sql`, `…08_collection_album_title.sql`, `…09_catalog_extras.sql`, `…10_catalog_cards.sql`, `…11_catalog_cards_cleanup.sql` (C1b; застосовано після деплою C1), `…12_showcase.sql` (E), `…13_templates.sql` (F). `supabase/dev/rollback_catalog_cards_c1.sql` після C1b НЕ працює. Нова міграція = новий файл, ідемпотентна, застосовується вручну.
- Dev-скрипти тестових даних: `supabase/dev/seed_collection.sql` / `cleanup_collection_seed.sql` (120 карток), `seed_stats.sql` / `cleanup_stats_seed.sql` (71 картка / 73 копії, відомі відсотки). Підписи `[seed] …`; cleanup чіпає лише `[seed]`. У базі є **справжні** картки користувачів — їх не чіпати.
- Маршрути (етап D, перевірено в браузері й на проді): `/groups` — «Мої гурти»; `/groups/[id]` (`?member=&album=`) — біндер гурту; `/groups/[id]/stats` — діаграми; те саме для друга під `/u/<username>/groups[/<id>[/stats]]` (свій username — мій вигляд без редиректу). `/groups/<id>?user=<x>` редіректить (next.config.ts) на `/u/<x>/groups/<id>`. Логіка: `src/lib/groups/{binder,my-groups,owner,switcher}.ts`, `src/lib/nav.ts`, компоненти `src/components/groups/`. Міграцій немає. Редирект `?user=` зберігає `?user=` у новому URL (нешкідливо — параметр ігнорується).
- Маршрути (F): `/templates` (мої: створені + додані), `/templates/new`, `/templates/[id]`, `/templates/[id]/edit` (лише автор), `/u/<x>/templates[/<id>]`, `/catalog/templates` (усі + «Додати до моїх»). Логіка `src/lib/templates/*`, компоненти `src/components/templates/*`. Dev-скрипти `supabase/dev/seed_templates.sql` / `cleanup_templates_seed.sql`.
- Маршрути: `/cards` — моя колекція; `/catalog` — перегляд каталогу; `/add` — нова картка; `/add/catalog` — керування гуртами/учасницями/альбомами/тегами; `/cards/new` → редірект на `/add` (`next.config.ts`).
- Дизайн: примітиви `src/components/ui/` (Button, Panel, PageHeader, PillTabs, Chip, Badge/PhotoBadge, EmptyState, InlineAlert, CardGrid, StatTile, ThemeSwitcher…), тема `src/components/theme/`, токени `src/app/globals.css`, каркас `src/app/(app)/{sidebar,sidebar-nav,mobile-nav,mobile-header,user-menu,theme-menu}.tsx`, пункти меню `nav-items.ts`.
- Код: `src/app/(app)/…` (сторінки), `src/components/{collection,stats,friends,groups,templates,ui,theme}`, `src/lib/{auth,supabase,catalog,cards,collection,stats,friends,profile}`.
- Стек: Next 16.4.6, React 19.3, Tailwind 4, @supabase/ssr 0.12, supabase-js 2.120, recharts 3.11 (+ react-is 19), vitest 4. Тести: `npm run test` (1417 зелених), `npm run lint`, `npm run build`.

## 7. Ключові рішення користувача
Спільний каталог (групи/учасниці/альбоми/теги), картки й фото — у власника; групу можна видалити лише порожню; bucket `cards` публічний (за точним URL); фільтр тегів — «будь-який»; колекція живе на `/cards`; у групах фільтра — лише ті, де є картки; статистика рахує картки + показує копії; головна = власний профіль; група: дві діаграми (альбоми, учасниці); панель друзів праворуч (xl+), «Ви» першим, далі за ім'ям; `/u/<я>/collection` без редиректу; «назад» не повертає попередні фільтри (автофільтри через `router.replace`).

## 8. Що НЕ зроблено / не перевірено
- [ ] Темплейти (F), відоме обмеження: кнопка браузера «Назад» у редакторі не попереджає про незбережені зміни (меню/посилання й закриття вкладки — попереджають). Жовтий оверлей «в дорозі» не бачили наживо (немає shipping-карток). Мобільний вигляд редактора не перевірено.
- [x] **Етап 7 — дизайн** зроблено (7a–7f).
- [ ] **Мобільна версія після редизайну не перевірена наживо** (нижня панель із 6 пунктів, міні-шапка, «Моє меню» з темою, сітки 2–3 у ряд, фільтри колекції, стрічка альбомів гурту).
- [ ] Редактор темплейтів: кнопки ← → × під картками на вузькій ширині переносяться на новий рядок (некритично).
- [ ] **Google Cloud test users:** переконатися, що в Audience → Test users є обидва email.
- [ ] `(app)/error.tsx` при реальному збої БД не відтворювалась.
- [ ] Дрібне з рев'ю D (не критично): лічильник на чипі учасниці не враховує вибраний альбом; `truncated` хибно спрацює рівно на 1000 картках; плитка гурту лише з shipping-картками бере обкладинку каталогу; посилання «Усі альбоми» в панелі без focus-visible.

## 9. Як почати наступну сесію
1. Відкрити сесію в папці `C:\Users\olegs\OneDrive\Desktop\kyo-collector`.
2. Написати: «прочитай HANDOFF.md і продовжимо».
3. Claude: `git status` (має бути чисто), `npm run dev` у фоні; запитати, що робимо далі (кандидати — розділ 8), planner → план у `docs/features/13-*.md` → питання користувачу → developer → tester+reviewer → перевірка в браузері → коміт і деплой за командою.

# HANDOFF — kyo-collector

> Читай цей файл на початку нової сесії. Оновлено: 2026-12-03, після фідбеку №1, етапів A, B, C1, C2, D (D ще не закомічено).
> Користувач пише українською — відповідай українською.

## 1. Де ми зараз (коротко)

- **Сайт працює:** https://kyo-collector.vercel.app — вхід через Google, 2 користувачі (власник + друг).
- **Фідбек №1** (`docs/feedback-01.md`) розбито на етапи A–F. **A**, **B** і **C1** готові (B — `docs/features/07-catalog-extras.md`, C — `docs/features/08-catalog-cards.md`). Далі **C2** (меню «Колекція / Каталог / Додати», `/catalog` = усі картки каталогу, `/add`, `/add/catalog`; без міграції — view `catalog_cards`/`catalog_facets` уже є), потім D, E, F і дизайн.
- **Модель після C1:** `cards` = спільний каталог (`owner_id` = автор), `collection_items` = записи колекції (status have/shipping/wishlist, quantity, note). Статистика й лічильники рахують лише `have`. Картку, яку має хтось інший, автор видалити не може (`kyo:card_in_use`).
- **Готово:** етапи 0–6 і 8 з `docs/plan.md`. **Не зроблено:** етап 7 (дизайн) і «пізніше» (шаблони альбомів, вішліст).
- **Стан проєкту:** ⏸ **на холді** — користувач і друг тестують і збирають фідбек. Наступна сесія почнеться з їхнього фідбеку та дизайну.
- **Git:** гілка `main`, усе закомічено й запушено. Останній коміт етапів — `524a997` (етап 6) + коміт із цим файлом.

## 2. Акаунти й середовища — ⚠️ ВАЖЛИВО

- **Тільки особисті акаунти.** На цьому комп'ютері/браузері є ще робочі GitHub і Vercel («oleg manual») — **ніколи** не пушити й не деплоїти туди.
  - GitHub: **olehsemkiv** → репозиторій https://github.com/olehsemkiv/kyo-collector (private).
  - У репозиторії закріплено `git config --local` (особистий email і `credential.https://github.com.username=olehsemkiv`). Перед push перевір `git remote -v` (має бути `olehsemkiv`).
  - Vercel: команда **«Oleh's projects»** (Hobby), проєкт `kyo-collector`, auto-deploy з `main`. Перед діями у Vercel перевір, що вгорі ліворуч саме «Oleh's projects».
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
8. **Етап B, свідомі компроміси:** bucket `catalog` (обкладинки, фото учасниць) публічний, як і `cards`. Тригери соло — security definer у межах групи автора. Фото соло-учасниці, додане не автором групи, після видалення групи лишається сиротою в Storage. Тригер `cards_solo_member` на етапі C треба перенести на нову таблицю каталожних карток.
9. **Великі міграції з даними:** перед застосуванням знімок агрегатів (кількості/суми), після — звірка; перевірки поведінки — одним `do $$ … raise exception 'REPORT…' $$` (усе відкочується). Результат SQL Editor читати з DOM (`[role=gridcell]`), вихід javascript_tool обрізається ~1000 символів. Міграції, що ламають старий код, ділити на «сумісна → деплой → прибирання».
10. **Вікно Chrome користувача розгорнуте** — `resize_window` не змінює viewport, мобільний вигляд так перевірити не вдалося.

## 6. Структура (де що)
- План і рішення: `docs/plan.md` (розділ «Відомі обмеження» в кінці), фічі: `docs/features/01…06-*.md`.
- Міграції (застосовані в цьому порядку): `supabase/migrations/20261202…_auth_profiles.sql`, `…03_catalog.sql`, `…04_cards.sql`, `…05_collection.sql`, `…06_stats.sql`, `…07_friends.sql`, `…08_collection_album_title.sql`, `…09_catalog_extras.sql`, `…10_catalog_cards.sql`, `…11_catalog_cards_cleanup.sql` (C1b; застосовано після деплою C1). `supabase/dev/rollback_catalog_cards_c1.sql` після C1b НЕ працює. Нова міграція = новий файл, ідемпотентна, застосовується вручну.
- Dev-скрипти тестових даних: `supabase/dev/seed_collection.sql` / `cleanup_collection_seed.sql` (120 карток), `seed_stats.sql` / `cleanup_stats_seed.sql` (71 картка / 73 копії, відомі відсотки). Підписи `[seed] …`; cleanup чіпає лише `[seed]`. У базі є **справжні** картки користувачів — їх не чіпати.
- Маршрути (етап D): `/groups` — «Мої гурти»; `/groups/[id]` (`?member=&album=`) — біндер гурту; `/groups/[id]/stats` — діаграми; те саме для друга під `/u/<username>/groups[/<id>[/stats]]` (свій username — мій вигляд без редиректу). `/groups/<id>?user=<x>` редіректить (next.config.ts) на `/u/<x>/groups/<id>`. Логіка: `src/lib/groups/{binder,my-groups,owner,switcher}.ts`, `src/lib/nav.ts`, компоненти `src/components/groups/`. Міграцій немає. Не перевірено в браузері.
- Маршрути: `/cards` — моя колекція; `/catalog` — перегляд каталогу; `/add` — нова картка; `/add/catalog` — керування гуртами/учасницями/альбомами/тегами; `/cards/new` → редірект на `/add` (`next.config.ts`).
- Код: `src/app/(app)/…` (сторінки), `src/components/{collection,stats,friends}`, `src/lib/{auth,supabase,catalog,cards,collection,stats,friends,profile}`.
- Стек: Next 16.4.6, React 19.3, Tailwind 4, @supabase/ssr 0.12, supabase-js 2.120, recharts 3.11 (+ react-is 19), vitest 4. Тести: `npm run test` (503 зелені), `npm run lint`, `npm run build`.

## 7. Ключові рішення користувача
Спільний каталог (групи/учасниці/альбоми/теги), картки й фото — у власника; групу можна видалити лише порожню; bucket `cards` публічний (за точним URL); фільтр тегів — «будь-який»; колекція живе на `/cards`; у групах фільтра — лише ті, де є картки; статистика рахує картки + показує копії; головна = власний профіль; група: дві діаграми (альбоми, учасниці); панель друзів праворуч (xl+), «Ви» першим, далі за ім'ям; `/u/<я>/collection` без редиректу; «назад» не повертає попередні фільтри (автофільтри через `router.replace`).

## 8. Що НЕ зроблено / не перевірено
- [ ] **Фідбек від тестування** — чекаємо від користувача і друга (почати наступну сесію з нього).
- [ ] **Етап 7 — дизайн.** Потрібні референси від користувача (скріншоти/посилання/настрій). biasroom.com блокує автоматичне читання (429) — можна дивитися наживо в Chrome. Включає: дизайн-систему в `docs/design.md`, вигляд «біндера», темну тему, мобільну версію, узгодження палітри діаграм (контраст ≥3:1 перевіряє тест `palette.test.ts`).
- [ ] **Мобільна версія не перевірена** (кнопка «Друзі», фільтри колекції на вузькому екрані).
- [ ] **Google Cloud test users:** переконатися, що в Audience → Test users є обидва email (Save натискав користувач).
- [ ] Сторінка помилки `(app)/error.tsx` при реальному збої БД не відтворювалась.
- [ ] Пізніше: шаблони альбомів («яких карток бракує»), вішліст (+ «перенести в колекцію»).
- [ ] Дрібне: `/groups/[id]?user=<свій username>` не редіректить на канонічний URL (свідомо, щоб не було миготіння).

## 9. Як почати наступну сесію
1. Відкрити сесію в папці `C:\Users\olegs\OneDrive\Desktop\kyo-collector`.
2. Написати: «прочитай HANDOFF.md і продовжимо» + фідбек/референси.
3. Claude: `git pull`/`git status`, `npm install` (якщо треба), `npm run dev` у фоні; спершу розібрати фідбек, потім етап 7 через planner.

# Етап E: вітрина улюблених карток

## Мета
Власник позначає зірочкою найкращі картки своєї колекції. У профілі (головна `/` і `/u/<username>`) вони показуються блоком «Вітрина», а під ним іде блок «Останні додані». Друзі бачать і вітрину, і зірочки на картках, але змінювати їх не можуть.

Пункт фідбеку: 4 (`docs/feedback-01.md`). Модель етапу C: `cards` — спільний каталог, `collection_items` (PK `user_id + card_id`, статуси `have / shipping / wishlist`), лічильники й «Останні додані» рахують лише `have` (`docs/features/08-catalog-cards.md`, рішення користувача 1).

## Огляд рішень (рекомендації; остаточні — після відповідей користувача)

### Модель: колонка `collection_items.featured_at`, а не окрема таблиця
- `featured_at timestamptz null`: `null` означає «не у вітрині», а значення — момент, коли картку позначили зірочкою.
- **Чому колонка.** Зірочка — властивість мого запису колекції, а не картки каталогу. Колонка автоматично зникає разом із записом (коли картку прибрали з колекції або видалили з каталогу каскадом), тож не потрібні нова таблиця, RLS, FK і окремий join. Читання вже дозволене всім з білого списку (політика `collection_items_select_allowed`), а змінювати власний запис дозволяє `collection_items_update_own`.
- **Окрема таблиця `showcase_items(user_id, card_id, position)`** потрібна лише для ручного порядку з drag-and-drop (див. питання 3). Якщо колись знадобиться, достатньо колонки `featured_pos smallint` у тій самій таблиці. Окрема таблиця це не спрощує.
- **Порядок у вітрині (рекомендація):** за `featured_at desc`, тобто щойно відзначена картка йде першою, потім `card_id desc`. Ручного перевпорядкування в E немає. Щоб підняти картку нагору, треба зняти зірочку й поставити знову.
- **Ліміт (рекомендація): 12 карток.** 12 ділиться на 2, 3 і 4 колонки сітки, тобто це 3 ряди на десктопі. Ліміт перевіряє БД (тригер), а в TS є константа `SHOWCASE_LIMIT = 12`. Тест звіряє її з текстом міграції.
- **Лише `have` (рекомендація).** Поставити зірочку можна лише картці «В наявності», бо вітрина показує те, що в мене вже є. Якщо статус змінили з `have` на `shipping` чи `wishlist`, тригер **сам знімає** зірочку (`featured_at := null`). Коли статус знову стане `have`, зірочка не повертається. У формі зміни статусу (`MyItemPanel`) для картки у вітрині є підказка «Картка зникне з вітрини».

### Поведінка тригера (BEFORE UPDATE OF status, featured_at)
| Ситуація | Результат |
|---|---|
| `null → не null`, статус `have`, у вітрині < 12 інших | `featured_at := now()` (клієнтське значення ігнорується) |
| `null → не null`, статус ≠ `have` (і статус не змінюється) | помилка `kyo:featured_not_have` (23514) |
| `null → не null`, уже 12 інших | помилка `kyo:featured_limit` (23514) |
| `не null → не null` (повторна зірочка) | `featured_at := old.featured_at` (порядок не змінюється) |
| `не null → null` | знято |
| статус став ≠ `have` | `featured_at := null` мовчки, навіть якщо в тому самому update хтось ставив зірочку |

- Ліміт рахується так: `count(*) where user_id = new.user_id and featured_at is not null and card_id <> new.card_id`. Перед підрахунком береться `pg_advisory_xact_lock(hashtextextended('kyo:featured:' || new.user_id::text, 0))`, щоб два паралельні кліки не дали 13 карток.
- Функція security invoker, `set search_path = ''`, `revoke execute … from public, anon, authenticated`, як `collection_items_status_added`. Вона читає `collection_items` під RLS select, а читання дозволене.
- Insert: `featured_at` не входить у column grant insert. Нова картка ніколи не потрапляє у вітрину одразу, а `create_catalog_card` не змінюється.

## Зміни в базі

### `supabase/migrations/20261212000000_showcase.sql` (ескіз; фінальний SQL пише developer)
```sql
-- Етап E (фідбек №1, п. 4): вітрина — до 12 карток «В наявності», позначених зірочкою.
-- Вручну в SQL Editor одним запуском. Ідемпотентна. Даних не переносить (усі featured_at = null).

-- ===== 1. Колонка й індекс =====
alter table public.collection_items add column if not exists featured_at timestamptz;
comment on column public.collection_items.featured_at is
  'Етап E: момент додавання у вітрину (null = не у вітрині). Лише status = have, до 12 на користувача (тригер)';
create index if not exists collection_items_user_featured_idx
  on public.collection_items (user_id, featured_at desc) where featured_at is not null;

-- ===== 2. Тригер: лише have, ліміт 12, час ставить сервер, зміна статусу знімає зірочку =====
create or replace function public.collection_items_featured_guard()
returns trigger language plpgsql set search_path = '' as $$
-- логіка — за таблицею «Поведінка тригера» в docs/features/10-showcase.md
-- (pg_advisory_xact_lock перед підрахунком; raise exception 'kyo:featured_limit' / 'kyo:featured_not_have'
--  using errcode = '23514')
$$;
revoke execute on function public.collection_items_featured_guard() from public, anon, authenticated;
drop trigger if exists collection_items_featured_bu on public.collection_items;
create trigger collection_items_featured_bu before update of status, featured_at on public.collection_items
  for each row execute function public.collection_items_featured_guard();

-- ===== 3. Права: лише додаємо update на нову колонку (revoke all для таблиці вже зроблено в C1) =====
grant update (featured_at) on public.collection_items to authenticated;
-- insert (featured_at) НЕ видаємо.

-- ===== 4. View collection_cards: та сама форма + featured_at У КІНЦІ =====
-- Повністю повторити визначення з 20261210000000_catalog_cards.sql (з collate "uk-x-icu", security_invoker = true)
-- і дописати останню колонку: ci.featured_at
create or replace view public.collection_cards with (security_invoker = true) as
select /* … усі наявні колонки в тому самому порядку … */, ci.featured_at
from public.collection_items ci join public.cards c on c.id = ci.card_id /* … */;
revoke all on public.collection_cards from public, anon, authenticated;
grant select on public.collection_cards to authenticated;

notify pgrst, 'reload schema';
```
Примітки:
- Тригери на `collection_items` спрацьовують за алфавітом: `…_featured_bu` → `…_set_updated_at` → `…_status_bu`. Вони не залежать один від одного. Зірочка оновлює `updated_at`, це нормально (`MyItemPanel` перемонтується за `key`).
- `create or replace view` лише дописує колонку. Developer звіряє `information_schema.columns` для `collection_cards` до й після.
- Нових таблиць немає, тож `revoke all` не потрібен. Для view він повторюється, бо `create or replace view` права не скидає, а повтор робить міграцію самодостатньою.
- Відкат (тримати під рукою, не комітити): `drop trigger …; drop function …; ` повернути view з C1, `alter table … drop column featured_at`.

## Файли

### Створити
| Файл | Призначення |
|---|---|
| `supabase/migrations/20261212000000_showcase.sql` | міграція (вище) |
| `src/lib/collection/showcase.ts` | чисте: `SHOWCASE_LIMIT = 12`; `canFeature(status) → status === 'have'`; `featureLabels(featured, caption?)` → `{ label, ariaLabel }` («У вітрині» / «Додати у вітрину», `Прибрати «X» з вітрини` / `Додати «X» у вітрину`) |
| `src/lib/collection/showcase.test.ts` | Vitest + звірка `SHOWCASE_LIMIT` з текстом міграції (`fs.readFileSync` файлу міграції, регекс `>= 12`/`12` у функції ліміту), щоб TS і SQL не розійшлися |
| `src/components/collection/feature-toggle.tsx` | `'use client'`. Кнопка-зірочка: `useOptimistic(featured)` + `useTransition` → `setCardFeatured`. Варіанти: `icon` (на плитці: ★/☆, `aria-pressed`, `aria-label`, ціль ≥ 32px, видимий `focus-visible`) і `full` (сторінка картки: «☆ Додати у вітрину» / «★ У вітрині · прибрати»). Помилка (ліміт) — рядок `role="alert"` під кнопкою, оптимістичне значення відкочується саме (transition завершився без змін на сервері) |
| `src/components/collection/featured-badge.tsx` | неклікабельна ★ для чужих карток (`role="img"`, `aria-label="У вітрині"`) |
| `src/components/stats/showcase-section.tsx` | серверний, без запитів: заголовок «Вітрина» + лічильник `N / 12` (лише власнику) + `CollectionGrid` або порожній стан |

### Змінити
| Файл | Зміна |
|---|---|
| `src/lib/types/card.ts` | `CollectionItem` += `featured_at: string \| null`; `CardListItem` += `featured: boolean` (у каталозі завжди `false`). Developer грепає всі місця, де будуються `CardListItem`/`GroupCard` (зокрема фікстури `binder.test.ts`, `my-groups.test.ts`) |
| `src/lib/collection/queries.ts` | `COLUMNS` += `featured_at`; `CollectionRow.featured_at?`; `toCardListItem` → `featured: r.featured_at != null`. Новий `listShowcaseCards(ownerId)`: `collection_cards`, `.eq('owner_id').eq('status','have').not('featured_at','is',null).order('featured_at', desc).order('id', desc).limit(SHOWCASE_LIMIT)` → `{ items, error }`. `listRecentCards` без змін (lише `have`, за `created_at` = `added_at`, 12) |
| `src/lib/collection/item-queries.ts` | `listCardHolders`: у select і в `myItem` додати `featured_at` |
| `src/app/(app)/cards/collection-actions.ts` | новий `setCardFeatured(cardId: string, featured: boolean): Promise<{ ok: true; featured: boolean } \| { ok: false; message: string }>`: `requireUser` → `isUuid` → `update({ featured_at: featured ? new Date().toISOString() : null }).eq('user_id').eq('card_id').select('card_id, featured_at')`; 0 рядків → `NOT_FOUND_OR_FORBIDDEN`; помилка → `cardErrorMessage('feature', err)`; `revalidatePath('/', 'layout')` |
| `src/lib/cards/errors.ts` (+ тести) | `CardOp` += `'feature'`; `kyo:featured_limit` → «У вітрині вже 12 карток. Спершу приберіть одну»; `kyo:featured_not_have` → «У вітрину можна додати лише картку „В наявності“» |
| `src/components/collection/card-tile.tsx` | проп `feature?: 'toggle' \| 'badge'`. `toggle` (власник, `status === 'have'`) — `FeatureToggle icon`; `badge` — `FeaturedBadge`, якщо `card.featured`. Кнопка **поза** `<Link>` (обгортка `relative`, кнопка `absolute`), без вкладеної інтерактивності. Кути зображення не перекриваються: статус — ліворуч угорі, зірочка — праворуч угорі, `×N` переїжджає праворуч униз |
| `src/components/collection/collection-grid.tsx` | прокинути `feature?` |
| `src/components/collection/collection-view.tsx` | `feature={catalog ? undefined : isOwner ? 'toggle' : 'badge'}` |
| `src/components/groups/album-section.tsx` (+ `group-binder-view.tsx`) | те саме за `isOwner` (питання 4) |
| `src/app/(app)/cards/[id]/my-item-panel.tsx` | у `ItemView` для `status === 'have'` — `FeatureToggle full`. У формі редагування: якщо `item.featured_at` і вибрано статус ≠ `have` — підказка «Картка зникне з вітрини» |
| `src/components/stats/profile-view.tsx` | `Promise.all([listAlbumStats, listShowcaseCards, listRecentCards])`. Порядок блоків (рішення користувача): шапка → діаграми → **Вітрина** → **Останні додані**. У чужому профілі `fromUsername={owner.username}` для обох сіток (зараз в «Останніх доданих» його немає, тож «← До колекції …» не з'являється). «Останні додані»: власнику `feature="toggle"`, другу `badge`. У вітрині власнику `toggle` (зняти прямо звідти), другу — без значків (усі й так у вітрині). Помилка запиту вітрини — `role="alert"` лише в блоці, решта профілю працює |
| `docs/plan.md` | модель: `collection_items.featured_at`, вітрина в профілі |
| `HANDOFF.md` | після завершення: E готово, міграція `…12_showcase.sql` |
| `supabase/dev/seed_collection.sql` | (необов'язково) позначити 3–4 `[seed]`-картки `have` у вітрину для перевірки; cleanup без змін (видалення записів прибирає й зірочки) |

Не чіпати: `create_catalog_card`, view статистики/лічильників, `catalog_cards`, `/catalog` (у каталозі зірочки немає: вітрина — це моя колекція), Storage.

### Порожні стани профілю
- Колекція порожня (`all.cards === 0`): як зараз, вітрини й «Останніх доданих» немає.
- Власник, вітрина порожня: блок лишається з текстом «Позначте зірочкою ☆ до 12 найкращих карток — у колекції чи на сторінці картки» і посиланням «До колекції →» (`/cards`).
- Друг, вітрина порожня: блок **не показується** (питання 5).
- «Останні додані» без змін: показуються лише `have`, 12 штук, «Уся колекція →».

### Next.js 16 / серверний код (HANDOFF §5)
- `ProfileView` викликається після `requireUser()` (в `HomeProfile` / `ProfileContent`), а той робить `await connection()`, тож новий `listShowcaseCards` у `Promise.all` безпечний. Сама функція `connection()` не викликає, як і `listRecentCards`. Якщо її колись викличуть поза `requireUser`, треба додати `await connection()` на початку.
- Layout не змінюється.
- Фото — через наявні `CardImage` / `CollectionGrid` (`next/image` `unoptimized`).
- Мутація: Server Action + `revalidatePath('/', 'layout')`, як в інших `collection-actions` (перевірено: `04-functions/revalidatePath.md`; `refresh()` з `next/cache` доступний лише в Server Actions і не потрібен). Миттєвий відгук — `useOptimistic` + `useTransition` (Context7 `/vercel/next.js` v16, guides/interactive-apps: оптимістичне значення діє, поки transition не завершиться, а потім повертається до нового серверного пропа).
- supabase-js: `update().eq().eq().select()` (0 рядків → чужий запис або його немає), помилки тригера приходять у `error` з `code = '23514'` і `message = 'kyo:…'` (Context7 `/supabase/supabase-js`). `upsert` не використовуємо (етап C).

## Кроки реалізації
1. [x] Отримати відповіді на «Відкриті питання». Перечитати `node_modules/next/dist/docs/01-app/03-api-reference/04-functions/{revalidatePath,connection,refresh}.md`.
2. [x] (файл створено; застосує користувач сам) Міграція `20261212000000_showcase.sql` + скрипт відкату під рукою. Застосовує Claude у SQL Editor (HANDOFF §3). Перевірки — блоком `do $$ … raise exception 'REPORT…' $$` (HANDOFF §5.9).
3. [x] Чисте: `showcase.ts` + тести; `errors.ts` (`feature`) + тести.
4. [x] Типи й запити: `types/card.ts`, `queries.ts` (`featured`, `listShowcaseCards`), `item-queries.ts`. Оновити фікстури тестів.
5. [x] `setCardFeatured` у `collection-actions.ts`.
6. [x] UI: `FeatureToggle`, `FeaturedBadge`, `CardTile`/`CollectionGrid` (`feature`), `CollectionView`, `AlbumSection`, `MyItemPanel`.
7. [x] Профіль: `ShowcaseSection`, порядок блоків, `fromUsername` у сітках.
8. [x] `npm run lint`, `npm run test`, `npm run build`. У dev не має бути «1 issue» і `blocking-prerender-*`.
9. [ ] (ручна перевірка після застосування міграції; docs/plan.md і HANDOFF.md не оновлено) Ручна перевірка (нижче), `docs/plan.md`, `HANDOFF.md`. Коміт — за командою користувача.

Порядок розгортання: міграція сумісна зі старим кодом (нова колонка в кінці view, старий код її не вибирає), тому спершу міграція, потім деплой.

## Як перевірити

### Unit-тести (Vitest)
- `showcase.test.ts`: `canFeature('have')` → true, `shipping`/`wishlist` → false; `featureLabels` (обидва стани, з caption і без); `SHOWCASE_LIMIT` = 12 і збігається з числом у міграції.
- `errors.test.ts`: `{ code: '23514', message: 'kyo:featured_limit' }` → текст про 12 карток; `kyo:featured_not_have` → текст про «В наявності»; старі кейси (`kyo:card_in_use` тощо) не змінились.
- Фікстури `binder.test.ts` / `my-groups.test.ts` з полем `featured` проходять без змін логіки.

### SQL-перевірки (`begin … rollback` або `do $$ … raise exception 'REPORT…' $$`)
```sql
-- права: authenticated UPDATE має featured_at, INSERT — ні
select column_name, privilege_type from information_schema.column_privileges
 where table_name = 'collection_items' and grantee = 'authenticated' and privilege_type in ('INSERT','UPDATE');
-- collection_cards: остання колонка featured_at, security_invoker = true, лише authenticated SELECT

begin;
set local role authenticated;
set local request.jwt.claims = '{"sub":"<uid_A>","email":"<email_A>","role":"authenticated"}';
update public.collection_items set featured_at = '2000-01-01' where card_id = '<have_1>' returning featured_at; -- ≈ now()
update public.collection_items set featured_at = now() where card_id = '<have_1>' returning featured_at;        -- старе значення
update public.collection_items set featured_at = now() where card_id = '<wishlist_1>';                          -- kyo:featured_not_have
-- поставити ще 11 (разом 12), 13-та -> kyo:featured_limit
update public.collection_items set status = 'shipping' where card_id = '<have_1>' returning featured_at;       -- null
update public.collection_items set status = 'have'     where card_id = '<have_1>' returning featured_at;       -- null (не повертається)
insert into public.collection_items (card_id, featured_at) values ('<X>', now());                              -- 42501 (немає column grant)
set local request.jwt.claims = '{"sub":"<uid_B>","email":"<email_B>","role":"authenticated"}';
update public.collection_items set featured_at = now() where user_id = '<uid_A>' returning 1;                   -- 0 рядків
select count(*) from public.collection_cards where owner_id = '<uid_A>' and featured_at is not null;            -- B бачить вітрину A
rollback;
```

### Браузер (`npm run dev`, тестові дані `[seed] …`; справжні картки не змінювати)
1. `/cards`: на плитках «В наявності» є ☆. Клік → миттєво ★, після оновлення лишається. Плитки «В дорозі» та Wishlist без зірочки. Клік по зірці не відкриває картку.
2. Головна `/`: блок «Вітрина» (N / 12) з відміченими картками, остання відмічена перша. Під ним «Останні додані», нижче діаграми (або порядок за рішенням користувача). Зняти ★ просто у вітрині → картка зникла з блоку.
3. Поставити 12, 13-та → «У вітрині вже 12 карток…», зірочка повернулась у ☆.
4. Сторінка картки: «☆ Додати у вітрину» / «★ У вітрині». Змінити статус на «В дорозі» → підказка «Картка зникне з вітрини», після збереження картки у вітрині немає. Повернути «В наявності» → зірочки немає.
5. «Прибрати з колекції» відміченої картки → зникла з вітрини.
6. Сторінка гурту `/groups/<id>`: зірочки працюють так само (якщо рішення 4 = так).
7. Другий акаунт: `/u/<друг>` — вітрина друга без кнопок. На `/u/<друг>/collection` і `/u/<друг>/groups/<id>` на відмічених картках неклікабельна ★. Клік по картці у вітрині → `/cards/<id>?from=<друг>` з «← До колекції …». Друг без вітрини → блоку немає. Власна вітрина друга в моєму профілі не з'являється.
8. Вітрина порожня (власник) → підказка з посиланням на `/cards`.
9. Вузький екран (375px через DevTools-емуляцію, HANDOFF §5.10): зірочка не перекриває `×N` і бейдж статусу, її зручно натиснути.
10. Немає червоного «1 issue» у dev.

## Ризики
- **Ліміт у двох місцях** (SQL і TS). Їх синхронізує тест, а джерело правди — БД.
- **Зміна статусу мовчки знімає зірочку.** Пом'якшує підказка у формі. Якщо користувач хоче інакше — питання 1.
- **Повторна зірочка не піднімає картку нагору** (тригер зберігає старе `featured_at`). Щоб підняти, треба зняти й поставити знову.
- **`added_at` при переході wishlist → have** (тригер C1) і далі піднімає картку в «Останні додані». Вітрину це не зачіпає.
- **Ручного порядку немає.** Якщо знадобиться — колонка `featured_pos` і drag-and-drop окремим етапом.

## Відкриті питання: вирішені користувачем
1. **Які картки можна відмічати?** Вирішено: лише «В наявності»; при зміні статусу на інший зірочка знімається автоматично.
2. **Порядок блоків у профілі.** Вирішено (інакше, ніж рекомендував план): шапка → діаграми → «Вітрина» → «Останні додані».
3. **Ліміт і порядок.** Вирішено: 12, нові відмічені першими, без перетягування.
4. **Де зірочка.** Вирішено: скрізь у своїй колекції (`/cards`, сторінка гурту, профіль: Вітрина й Останні додані, сторінка картки). У друзів — неклікабельна ★. У каталозі немає.
5. **Порожня вітрина.** Вирішено: у друга не показуємо; власнику — підказка з посиланням на `/cards`.
6. **«Останні додані».** Вирішено: картки з вітрини не прибираємо.

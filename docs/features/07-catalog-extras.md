# Етап B: розширення каталогу (соло-виконавці, дата релізу, обкладинки, фото учасниць)

## Мета
Каталог отримує соло-виконавців (IU тощо) без хаків на кшталт «група з однією учасницею», точну дату релізу альбому для правильного сортування, обкладинки альбомів і фото учасниць. Робимо це так, щоб картки, фільтри й статистика працювали без переробки. Зміни UI мінімальні, бо попереду етапи C/D (каталог карток, «Мої гурти») і 7 (дизайн).

Пункти фідбеку: 3, 5, 1, 2 (`docs/feedback-01.md`).

## Огляд рішень

| Пункт | Рішення |
|---|---|
| Соло (п. 3) | `groups.kind text not null default 'group'` (`'group' \| 'solo'`). Для соло тригер створює **одну** учасницю з тим самим ім'ям. Учасниця перейменовується разом із групою, додати іншу чи видалити її напряму не можна. Картка соло-виконавця завжди має `member_id` цієї учасниці (тригер на `cards`), тому фільтри й статистика не змінюються |
| Дата (п. 5) | `year` лишається основним полем («відомий лише рік»), поряд додаємо nullable `release_date date`. Якщо дата є, CHECK гарантує `year = extract(year from release_date)`. Сортування: `year desc nulls last, release_date desc nulls last, title`. Унікальний індекс `(group_id, lower(title), year)` не чіпаємо |
| Зображення (п. 1, 2) | Новий публічний bucket `catalog`, шлях `{uid завантажувача}/{uuid}.webp\|jpg` (той самий патерн, що в `cards`). Колонки `albums.cover_path`, `members.photo_path`. Стиснення в браузері: довша сторона 400px, ~120 КБ, WebP (JPEG як fallback). Показуємо в квадратній рамці з `object-cover`. Ставить, замінює й видаляє зображення **автор запису** (див. «Питання», п. 1). Файли іммутабельні: нове фото = новий uuid, старий файл видаляє сервер після успішного оновлення |

### Чому `year` + `release_date`, а не «дата + прапорець точності»
- Нічого не мігруємо: наявні альбоми лишаються як є, з одним роком.
- Усі місця, що читають `year` (view статистики, фасети, підписи «Назва · 2022», унікальний індекс), продовжують працювати, бо `release_date` лише уточнює порядок у межах року.
- Варіант «`release_date` + `precision`» вимагав би фіктивної дати `2022-01-01` для «лише року», переписаного унікального індексу і змін у кожному читачі. Користі від цього немає.

### Перевірене API
- **Supabase Storage** (Context7, `/supabase/supabase`, guides/storage/security/access-control): для upload потрібна INSERT-політика на `storage.objects`. Upsert додатково вимагає SELECT і UPDATE, але ми його **не** використовуємо (`upsert: false`), тож UPDATE-політики немає, як у `cards`. `remove()` і `exists()` потребують SELECT-політику (прецедент — міграція 04).
- **browser-image-compression 2.0.2** (`node_modules/browser-image-compression/dist/browser-image-compression.d.ts`): є опції `maxSizeMB`, `maxWidthOrHeight`, `fileType`, `initialQuality`, `useWebWorker`. Обрізання бібліотека не вміє, тому квадрат дає лише відображення (`object-cover`). Справжній crop не робимо.
- **Next 16** (`node_modules/next/dist/docs/01-app/03-api-reference/02-components/image.md`): `unoptimized` вимикає оптимізацію. Для Supabase-зображень `next/image` завжди використовуємо з `unoptimized`. При cacheComponents будь-який новий серверний код, що йде в Supabase паралельно з іншим, спершу викликає `await connection()` (HANDOFF §5.2). `requireUser()` уже це робить.

## Зміни в базі

Файл: `supabase/migrations/20261209000000_catalog_extras.sql`. Міграція ідемпотентна, Claude застосовує її вручну в SQL Editor (HANDOFF §3). Нижче ескіз, developer пише фінальний SQL за ним.

```sql
-- Етап B (фідбек №1, п. 1, 2, 3, 5): соло-виконавці, дата релізу, обкладинки, фото учасниць.
-- Виконується вручну в SQL Editor. Ідемпотентна.

-- ============ 1. Соло-виконавці ============
alter table public.groups add column if not exists kind text not null default 'group';
alter table public.groups drop constraint if exists groups_kind_check;
alter table public.groups add constraint groups_kind_check check (kind in ('group', 'solo'));

-- Побічні ефекти на members робимо SECURITY DEFINER: право на дію вже перевірила RLS групи
-- (insert/update/delete групи дозволені лише автору), а учасниця соло має бути консистентною,
-- навіть якщо RLS members її б не пропустила. search_path = '' + повні імена.
create or replace function public.groups_solo_after_insert()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.kind = 'solo' then
    insert into public.members (group_id, name, created_by) values (new.id, new.name, new.created_by);
  end if;
  return null;
end $$;

-- Перевірки зміни типу (BEFORE UPDATE): group -> solo лише якщо учасниць <= 1
-- і немає ЧУЖИХ карток «уся група» (member_id null): чужі картки не змінюємо.
create or replace function public.groups_solo_before_update()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.kind = 'solo' and old.kind = 'group' then
    if (select count(*) from public.members where group_id = new.id) > 1 then
      raise exception 'kyo:solo_many_members' using errcode = '23514';
    end if;
    if exists (select 1 from public.cards where group_id = new.id and member_id is null
               and owner_id is distinct from auth.uid()) then
      raise exception 'kyo:solo_foreign_group_cards' using errcode = '23514';
    end if;
  end if;
  return new;
end $$;

-- AFTER UPDATE: синхронізувати учасницю соло з назвою; при group -> solo створити/перейменувати
-- єдину учасницю і проставити її у СВОЇ картки з member_id null.
create or replace function public.groups_solo_after_update()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_member uuid;
begin
  if new.kind = 'solo' then
    select id into v_member from public.members where group_id = new.id;
    if v_member is null then
      insert into public.members (group_id, name, created_by)
        values (new.id, new.name, new.created_by) returning id into v_member;
    else
      update public.members set name = new.name where id = v_member and name is distinct from new.name;
    end if;
    if old.kind = 'group' then
      update public.cards set member_id = v_member
        where group_id = new.id and member_id is null and owner_id = auth.uid();
    end if;
  end if;
  return null;
end $$;

-- BEFORE DELETE групи: прибрати учасницю соло, щоб FK restrict не блокував видалення.
-- Якщо в неї є картки, delete members дасть 23503 cards_member_group_fkey і все відкотиться.
create or replace function public.groups_solo_before_delete()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if old.kind = 'solo' then
    delete from public.members where group_id = old.id;
  end if;
  return old;
end $$;

-- Охорона учасниці соло від прямих змін через API. pg_trigger_depth() > 1 означає,
-- що виклик іде з тригера групи вище (це дозволено).
create or replace function public.members_solo_guard()
returns trigger language plpgsql set search_path = '' as $$
declare v_kind text; v_name text; v_group uuid := coalesce(new.group_id, old.group_id);
begin
  select kind, name into v_kind, v_name from public.groups where id = v_group;
  if v_kind is distinct from 'solo' or pg_trigger_depth() > 1 then
    return coalesce(new, old);
  end if;
  if tg_op = 'INSERT' then
    raise exception 'kyo:solo_member_locked' using errcode = '23514';
  elsif tg_op = 'UPDATE' and new.name is distinct from v_name then
    raise exception 'kyo:solo_member_locked' using errcode = '23514';
  elsif tg_op = 'DELETE' then
    raise exception 'kyo:solo_member_locked' using errcode = '23514';
  end if;
  return coalesce(new, old);  -- UPDATE лише photo_path дозволено
end $$;

-- Картки соло: member_id завжди = єдина учасниця (страховка; форма теж підставляє її).
create or replace function public.cards_solo_member()
returns trigger language plpgsql set search_path = '' as $$
begin
  if (select kind from public.groups where id = new.group_id) = 'solo' then
    select id into new.member_id from public.members where group_id = new.group_id limit 1;
  end if;
  return new;
end $$;

-- revoke execute для всіх 6 функцій from public, anon, authenticated (як set_updated_at).
-- drop trigger if exists ... ; create trigger:
--   groups_solo_ai  after insert on groups                    for each row execute function groups_solo_after_insert();
--   groups_solo_bu  before update of kind on groups            for each row execute function groups_solo_before_update();
--   groups_solo_au  after update of name, kind on groups       for each row execute function groups_solo_after_update();
--   groups_solo_bd  before delete on groups                    for each row execute function groups_solo_before_delete();
--   members_solo_guard_biud before insert or update or delete on members for each row execute function members_solo_guard();
--   cards_solo_member_biu before insert or update of group_id, member_id on cards for each row execute function cards_solo_member();

-- ============ 2. Дата релізу ============
alter table public.albums add column if not exists release_date date;
alter table public.albums drop constraint if exists albums_release_date_check;
alter table public.albums add constraint albums_release_date_check check (
  release_date is null
  or (year is not null and extract(year from release_date)::int = year));

-- ============ 3. Обкладинки і фото ============
alter table public.albums  add column if not exists cover_path text;
alter table public.members add column if not exists photo_path text;
-- формат: {uuid}/{uuid}.webp|jpg (як у cards, нижній регістр)
alter table public.albums  drop constraint if exists albums_cover_path_check;
alter table public.albums  add constraint albums_cover_path_check check (cover_path is null or cover_path ~
  '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(webp|jpg)$');
-- те саме: members_photo_path_check
create unique index if not exists albums_cover_path_key  on public.albums  (cover_path);
create unique index if not exists members_photo_path_key on public.members (photo_path);

-- Новий шлях має лежати в папці ТОГО, ХТО його ставить (інакше можна «присвоїти» чужий файл).
-- null можна ставити завжди. Один тригер на обидві таблиці через tg_table_name.
create or replace function public.check_catalog_image_path()
returns trigger language plpgsql set search_path = '' as $$
declare v_new text; v_old text;
begin
  if tg_table_name = 'albums' then v_new := new.cover_path; v_old := case when tg_op = 'UPDATE' then old.cover_path end;
  else v_new := new.photo_path; v_old := case when tg_op = 'UPDATE' then old.photo_path end; end if;
  if v_new is not null and v_new is distinct from v_old
     and split_part(v_new, '/', 1) is distinct from (select auth.uid())::text then
    raise exception 'kyo:image_not_own' using errcode = '42501';
  end if;
  return new;
end $$;
-- revoke execute ...; тригери albums_check_cover_path / members_check_photo_path (before insert or update)

-- ============ 4. Права (column grants) ============
-- kind задається при створенні; зміна типу — теж через update(kind) під тригерами вище.
grant insert (name, kind)                      on public.groups  to authenticated;
grant update (name, kind)                      on public.groups  to authenticated;
grant insert (group_id, title, year, release_date) on public.albums to authenticated;
grant update (title, year, release_date, cover_path) on public.albums to authenticated;
grant update (name, photo_path)                on public.members to authenticated;
-- insert у members не розширюємо (фото ставиться лише через update після створення).
-- RLS-політики таблиць не змінюються: update дозволений лише автору запису.

-- ============ 5. Storage: bucket catalog ============
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('catalog', 'catalog', true, 524288, array['image/webp', 'image/jpeg'])
on conflict (id) do update set public = excluded.public,
  file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
-- catalog_obj_select_own / _insert_own / _delete_own — дослівно як cards_obj_* (своя папка + is_allowed).
-- UPDATE-політики немає: файли іммутабельні.

-- ============ 6. Views (лише ДОПИСУЄМО колонки в кінець; набір/порядок старих не міняємо) ============
-- collection_album_stats: + a.release_date as album_release_date (в кінці)
-- collection_facets: + release_date (у всіх трьох гілках union: null::date / null::date / a.release_date)
-- collection_cards: без змін (підпис соло обробляє код)
-- Після кожного create or replace view повторити revoke all ... from public, anon, authenticated; grant select ... to authenticated;
-- security_invoker = true лишається у with (...).

notify pgrst, 'reload schema';
```

Примітки до SQL:
- `alter table … add constraint` не має `if not exists`, тому щоразу робимо `drop constraint if exists` і створюємо заново. Повторний запуск від цього безпечний.
- `nulls not distinct` в унікальному індексі на `cover_path` не потрібен: null-ів може бути скільки завгодно.
- Чому definer-тригери безпечні. Вони спрацьовують лише на рядках `groups`, які RLS уже дозволила змінити викликачу, тобто лише автору групи. Вони не беруть даних з аргументів клієнта, окрім `new.name`/`new.kind`, і змінюють тільки учасницю цієї групи та **власні** картки викликача (`owner_id = auth.uid()`).
- `members_solo_guard` навмисно **не** definer: він лише читає `groups` (читання дозволене).
- `cards_solo_member` як invoker читає `groups`/`members`, обидві під RLS select. Для дозволеного користувача це працює, а без доступу картку не створити й так.
- Якщо учасницю соло вже має картки, видалення соло-групи дає `23503` з назвою `cards_member_group_fkey`. Наявний мапер покаже «Не можна видалити групу: у ній є учасниці, альбоми або картки».
- Каскад тригерів: перейменування групи → `groups_solo_au` → `update members` → `members_solo_guard` з `pg_trigger_depth() = 2` → пропускається. Пряме `update members set name = 'X'` з API має `depth = 1`, тож отримує `kyo:solo_member_locked`.

## Зміни коду по файлах

### Створити
| Файл | Призначення |
|---|---|
| `supabase/migrations/20261209000000_catalog_extras.sql` | міграція вище |
| `src/lib/catalog/images.ts` | чисті функції (без імпорту клієнтів): `CATALOG_BUCKET = 'catalog'`, `CATALOG_COMPRESSION_OPTIONS = { maxSizeMB: 0.12, maxWidthOrHeight: 400, fileType: 'image/webp', initialQuality: 0.8, useWebWorker: false }`, `CATALOG_JPEG_FALLBACK_OPTIONS`, `MAX_CATALOG_UPLOAD_BYTES = 512 * 1024`, `catalogObjectPath(uid, uuid, mime)`, `isOwnCatalogPath(path, uid)`, `isCatalogPath(path)` (формат без перевірки власника), `catalogPublicUrl(supabaseUrl, path)`. Регулярний вираз той самий, що в CHECK. Перевірку вхідного файлу перевикористати з `checkInputFile` (`@/lib/cards/storage`) |
| `src/lib/catalog/images.test.ts` | тести (див. нижче) |
| `src/lib/catalog/album-date.ts` | `formatAlbumDate({ year, release_date })` → `'12.03.2022'` \| `'2022'` \| `''`; `albumYearLabel(...)` → лише рік (для компактних підписів «Назва · 2022»); `compareAlbumsByRelease(a, b)`: year desc (null в кінці) → release_date desc (null в кінці року) → title (`localeCompare 'uk'`) → id. Один компаратор для каталогу, фасетів, форми картки і статистики |
| `src/lib/catalog/album-date.test.ts` | тести |
| `src/lib/catalog/display.ts` | `cardSubtitle({ groupName, memberName, albumTitle })` → «Гурт · Учасниця · Альбом». Учасницю пропускає, якщо її ім'я збігається з назвою групи без урахування регістру: для соло тригер гарантує рівність, тож виходить «IU · Love poem». `groupKindLabel(kind)` → «Гурт» / «Соло» |
| `src/lib/catalog/display.test.ts` | тести |
| `src/components/catalog-image.tsx` | аналог `card-image.tsx`: квадратна рамка `relative aspect-square overflow-hidden rounded-md bg-zinc-100`, `next/image` `fill unoptimized object-cover`. Пропси: `path: string \| null`, `alt`, `sizes`, `className?` (розмір рамки задає батько). Якщо path null/невалідний або env немає, показує плейсхолдер з першою літерою назви (як fallback в `avatar.tsx`) |
| `src/app/(app)/catalog/image-uploader.tsx` | `'use client'`. Пропси: `kind: 'album' \| 'member'`, `id`, `userId`, `currentPath`, `label` (alt). Логіка за зразком `avatar-uploader.tsx`, але з uuid-шляхом, як у картках: вибір → `checkInputFile` → `imageCompression(CATALOG_COMPRESSION_OPTIONS)` (fallback JPEG) → перевірка розміру → `upload(path, blob, { upsert: false, cacheControl: CARD_CACHE_CONTROL })` → server action `setCatalogImage` → якщо `status: 'error'`, `remove([path])` (виняток **не** видаляє, як у `card-form.tsx`) → `router.refresh()` не потрібен, бо action робить revalidatePath. Кнопки «Додати фото» / «Замінити» / «Прибрати» (останні дві — лише якщо є `currentPath`). Стан «Обробка…», помилка `role="alert"`. Окремої прев'ю-фази немає: фото застосовується одразу, як аватар |

### Змінити
| Файл | Зміна |
|---|---|
| `src/lib/types/catalog.ts` | `GroupKind = 'group' \| 'solo'`; `Group.kind`; `Member.photo_path: string \| null`; `Album.release_date: string \| null` (ISO `YYYY-MM-DD`), `Album.cover_path: string \| null` |
| `src/lib/catalog/validation.ts` | `validateGroupKind(v)` (`''` → `'group'`, інакше лише `'group'`/`'solo'`). `validateAlbumInput({ title, year, releaseDate })`: `releaseDate` порожній → `null`; інакше `^\d{4}-\d{2}-\d{2}$` + реальна календарна дата (перевірка через `Date.UTC` і зворотне порівняння) + рік 1990–2100. Якщо `year` порожній, а дата є, рік береться з дати. Якщо задано обидва і вони розходяться → `errors.releaseDate` «Рік не збігається з датою». `AlbumInput` += `releaseDate: string \| null`. Стара сигнатура без `releaseDate` теж має працювати (поле необов'язкове), щоб не ламати наявні тести |
| `src/lib/catalog/validation.test.ts` | нові кейси (нижче) |
| `src/lib/catalog/errors.ts` | `catalogErrorMessage` приймає ще `message?` (зараз лише `code`). Мапінг за префіксом `kyo:`: `solo_member_locked` → «Учасницю соло-виконавця змінюють через саму картку виконавця»; `solo_many_members` → «Соло може мати лише одну учасницю: спершу видаліть зайвих»; `solo_foreign_group_cards` → «Не можна: у когось із друзів є картки „вся група“ цього гурту»; `image_not_own` → «Немає прав на цю дію». Решта без змін. Окрема функція `catalogImageErrorMessage(code)` для дій із фото |
| `src/lib/catalog/errors.test.ts` | нові кейси |
| `src/lib/catalog/queries.ts` | Додати `kind` у select груп (`listGroups`, `getGroupWithChildren`, `getGroupBasic` → `{ id, name, kind }`), `photo_path` в members, `release_date, cover_path` в albums. Порядок альбомів: `.order('year', { ascending: false, nullsFirst: false }).order('release_date', { ascending: false, nullsFirst: false }).order('title')` (у `getGroupWithChildren` і `listAllAlbums`). Новий `getSoloMember(groupId)` не потрібен, бо учасниця й так приходить у `members` |
| `src/app/(app)/catalog/actions.ts` | `createGroup` читає `kind` (`validateGroupKind`) і вставляє `{ name, kind }`. Новий `setGroupKind(prev, fd)`: `id`, `kind` → `update({ kind })`. Помилки — через новий мапер з `message`. `finish` передає `res.error.message` у мапер, тож `DbResult.error` += `message?`. `createAlbum`/`updateAlbum` передають `release_date`. Нові дії для фото: `setCatalogImage(input: { kind, id, path })` (звичайна async-функція, а не `(prev, fd)`, як `updateAvatarUrl`): `requireUser` → `isUuid(id)` → `isOwnCatalogPath(path, user.id)` → `storage.from('catalog').exists(path)` → select поточного шляху (`cover_path`/`photo_path`) → `update({ col: path }).eq('id', id).select('id')`. 0 рядків → `NOT_FOUND_OR_FORBIDDEN`. Після успіху видаляємо старий файл, якщо він `startsWith(user.id + '/')` (помилку лише логуємо). Далі `revalidatePath('/catalog')`, а для учасниці соло ще `revalidatePath('/groups/' + groupId)`. `removeCatalogImage({ kind, id })`: ставить `null` і видаляє старий файл. `deleteAlbum`/`deleteMember`: `.select('id, cover_path')` / `('id, photo_path')` → після успіху `remove([path])`, якщо це свій префікс. `deleteGroup` для соло: учасницю видаляє тригер, але файл її фото треба прибрати, тому перед delete прочитати `photo_path` учасниці і після успіху видалити файл. Хелпер шляхів не експортувати (`'use server'`) |
| `src/app/(app)/catalog/create-form.tsx` | для `kind="group"` додати перемикач типу: дві радіокнопки «Гурт» / «Соло-виконавець» (`name="kind"`, дефолт `group`). Для `kind="album"` додати `<input type="date" name="releaseDate" min="1990-01-01" max="2100-12-31">` поряд із «Рік» і підказку «Можна вказати лише рік». Помилка `errors.releaseDate` під полем |
| `src/app/(app)/catalog/item-row.tsx` | `RowItem` += `releaseDate?: string \| null`, `imagePath?: string \| null`. Альбом показує `formatAlbumDate`. У режимі редагування альбому додати поле дати. Ліворуч від тексту опційно мініатюра `CatalogImage` 32–40px (лише для album/member). Новий проп `extra?: ReactNode` для слоту `ImageUploader`, щоб не тягнути логіку фото в ItemRow. `kind="member"` + `locked` (соло): ховаємо «Перейменувати»/«Видалити» |
| `src/app/(app)/catalog/catalog-content.tsx` | список груп: біля назви соло бейдж «соло» (стиль як «системний» у тегів). Заголовок «Гурти й виконавці». Для вибраної групи: під заголовком тип і для автора кнопка «Зробити соло» / «Зробити гуртом» (маленька форма з `setGroupKind`, `confirm`). **Соло:** секцію «Учасниці» замінює блок «Фото виконавця» (мініатюра 96px + `ImageUploader kind="member"` для учасниці-соло, якщо `canEdit` = автор учасниці). **Гурт:** як зараз, плюс у кожному рядку учасниці мініатюра і `ImageUploader` (для автора). Альбоми: мініатюра обкладинки + `ImageUploader kind="album"` для автора. `userId` береться з `requireUser()` |
| `src/app/(app)/cards/photo-picker.tsx` | без змін (каталог використовує окремий uploader без прев'ю-фази) |
| `src/app/(app)/cards/card-form.tsx` | `selectedGroup = groups.find(g => g.id === groupId)`. Якщо `kind === 'solo'`, замість селекта «Учасниця» показуємо текст «Соло-виконавець — учасницю підставлено автоматично» і hidden `memberId` = id єдиної учасниці цієї групи (`groupMembers[0]?.id ?? ''`). При зміні групи на соло одразу `setMemberId(soloMember.id)`. Підпис поля «Група» → «Гурт / виконавець» (див. «Питання», п. 4), плейсхолдер «Оберіть гурт або виконавця». Опції альбомів: порядок `compareAlbumsByRelease`, підпис `title (formatAlbumDate)` |
| `src/app/(app)/cards/[id]/card-detail-content.tsx` | альбом: `formatAlbumDate` замість `(year)`. Для соло рядок «Учасниця» не показуємо (або показуємо «—» → краще сховати, коли `member.name` == `group.name`). Підпис «Група» → той самий, що й у формі |
| `src/lib/cards/queries.ts` + `src/lib/types/card.ts` | `album` select `id, title, year, release_date`; тип `album` += `release_date` |
| `src/components/collection/card-tile.tsx` | рядок підпису через `cardSubtitle(...)` |
| `src/lib/collection/queries.ts` | `FacetRow`/`FacetAlbum` += `release_date`; select фасетів з `release_date`; сортування альбомів через `compareAlbumsByRelease` замість `(b.year ?? -1) - (a.year ?? -1)` |
| `src/components/collection/collection-filters.tsx` | `AlbumOpt` += `release_date`; підпис опції через `formatAlbumDate`. Підпис «Група» за рішенням п. 4. Окремої логіки для соло **не** додаємо: учасниця одна, фільтр просто показує її |
| `src/lib/stats/queries.ts`, `src/lib/stats/slices.ts` | `AlbumStatRow.album_release_date`; `StatItem.releaseDate?`; у `compareItems` при рівних `cards` і `year` порівнюємо `releaseDate` desc (null в кінці), далі назва. Підпис лишається «Назва · 2022» (рік), бо діаграма компактна |
| `src/lib/stats/slices.test.ts` | кейс сортування двох альбомів одного року з різними датами |
| `src/components/stats/group-stats-view.tsx` | `group` += `kind`. Для соло **не** показуємо діаграму «За учасницями» (вона завжди 100%), сітка з однією колонкою. Текст «карток цієї групи» → «цього виконавця» для соло |
| `src/app/(app)/groups/[id]/group-content.tsx` | передає `kind`. Для соло поряд із заголовком мініатюра фото виконавця 64px (`CatalogImage`, шлях з учасниці — `getGroupBasic` повертає ще `solo_photo_path` окремим легким запитом або embed `members(photo_path)`). Більше на сторінці групи нічого не додаємо: її перебудовує етап D |
| `next.config.ts` | у `supabaseImagePatterns` додати `pathname: '/storage/v1/object/public/catalog/**'` |
| `supabase/dev/seed_stats.sql` (за потреби) | без змін; нові колонки nullable / мають дефолт |
| `docs/features/07-catalog-extras.md` | позначати кроки `[x]` |

Не чіпати: `collection_cards` view, `create_card`/`update_card` RPC (тригер на `cards` спрацьовує і всередині них), `dal.ts`, Supabase-клієнти, proxy, avatar-логіку.

### Що свідомо НЕ робимо (через етапи C/D/7)
- Обкладинки в сітці колекції, у фільтрах і на сторінці картки, а також «альбоми в правій панелі». Це етап D («Мої гурти»), там буде новий макет.
- Обрізання (crop) зображень і редактор кадру. Відображення через `object-cover`.
- Фото/логотип самої групи (фідбек цього не просив; для соло роль фото виконує фото учасниці).
- Окремий `kind`-фільтр у колекції.

## Кроки реалізації
1. [x] Отримати від користувача рішення за «Питаннями» нижче. Перечитати `node_modules/next/dist/docs/01-app/03-api-reference/02-components/image.md` (`unoptimized`, `fill`, `sizes`) і `04-functions/revalidatePath.md`.
2. [x] (файл написано; застосування й SQL-перевірки робить користувач) Написати `supabase/migrations/20261209000000_catalog_extras.sql` за ескізом. Застосувати в SQL Editor і прогнати SQL-перевірки нижче (усе в `begin … rollback`).
3. [x] Чисті модулі з тестами: `catalog/images.ts`, `catalog/album-date.ts`, `catalog/display.ts`, розширення `catalog/validation.ts` і `catalog/errors.ts`. Запустити `npm run test`.
4. [x] Типи й запити: `types/catalog.ts`, `types/card.ts`, `catalog/queries.ts`, `cards/queries.ts`, `collection/queries.ts`, `stats/queries.ts` + `slices.ts`.
5. [x] `catalog/actions.ts`: kind, дата, `setGroupKind`, `setCatalogImage`, `removeCatalogImage`, прибирання файлів при delete.
6. [x] `components/catalog-image.tsx`, `next.config.ts` (після зміни перезапустити dev; на OneDrive за потреби `rm -rf .next`).
7. [x] UI каталогу: `create-form.tsx`, `item-row.tsx`, `image-uploader.tsx`, `catalog-content.tsx`.
8. [x] Форма й деталі картки: `card-form.tsx`, `card-detail-content.tsx`, `card-tile.tsx`.
9. [x] Колекція й статистика: `collection-filters.tsx`, `group-stats-view.tsx`, `groups/[id]/group-content.tsx`.
10. [x] `npm run lint`, `npm run test`, `npm run build`. Не має бути `blocking-prerender-current-time` і «uncached data outside Suspense».
11. [ ] Ручна перевірка в браузері (нижче) на тестовій групі `[seed] …`. Справжні дані користувачів не чіпати.

## Як перевірити

### Unit-тести (Vitest)
- `validateAlbumInput`: `{ year: '', releaseDate: '' }` → обидва `null`. `{ year: '', releaseDate: '2022-03-12' }` → year 2022. `{ year: '2022', releaseDate: '2022-03-12' }` → ok. `{ year: '2021', releaseDate: '2022-03-12' }` → `errors.releaseDate`. `'2022-02-30'`, `'2022-13-01'`, `'22-03-12'`, `'1989-12-31'`, `'2101-01-01'`, `'abc'` → помилка. `'2024-02-29'` → ok, `'2023-02-29'` → помилка. Старі кейси без `releaseDate` проходять без змін.
- `validateGroupKind`: `''` → `'group'`, `'solo'` → `'solo'`, `'SOLO'`, `'band'` → помилка.
- `formatAlbumDate`: `{2022, '2022-03-12'}` → `'12.03.2022'`; `{2022, null}` → `'2022'`; `{null, null}` → `''`.
- `compareAlbumsByRelease`: `[2022 без дати, 2022-11-01, 2022-03-12, 2023 без дати, без року]` → `2023, 2022-11-01, 2022-03-12, 2022 без дати, без року`. Однакові рік і дата → за назвою (`uk`), далі за id (стабільно).
- `cardSubtitle`: група + учасниця + альбом → «A · B · C»; соло `IU`/`IU` → «IU · Альбом»; `iu`/`IU` (регістр) → учасниця пропущена; без учасниці й альбому → лише назва групи.
- `catalogObjectPath` / `isOwnCatalogPath` / `isCatalogPath` / `catalogPublicUrl`: ті самі кейси, що для `cards/storage` (свій/чужий uid, `uid/sub/x.webp`, `.png`, `../`, верхній регістр uuid → false, слеш у base URL).
- `CATALOG_COMPRESSION_OPTIONS`: `maxWidthOrHeight === 400`, `maxSizeMB <= 0.12`, `useWebWorker === false` (захист від випадкової зміни).
- `catalogErrorMessage` з `message: 'kyo:solo_member_locked'` / `solo_many_members` / `solo_foreign_group_cards` / `image_not_own` → свої тексти; невідомий `kyo:` → загальний текст; старі кейси без `message` не змінились.
- `sortStatItems`: два альбоми 2022 з однаковою кількістю карток, `release_date` 03-12 і 11-01 → спершу 11-01.

### SQL-перевірки (SQL Editor, після міграції; кожен рядок з очікуваною помилкою — у `savepoint s; … rollback to s;`)
```sql
-- права: нові колонки лише там, де треба; нічого для anon
select table_name, column_name, privilege_type from information_schema.column_privileges
where table_schema = 'public' and table_name in ('groups','members','albums')
  and grantee = 'authenticated' and privilege_type in ('INSERT','UPDATE') order by 1,3,2;
select table_name, grantee, privilege_type from information_schema.role_table_grants
where table_schema = 'public' and table_name in ('groups','members','albums',
  'collection_album_stats','collection_facets') and grantee in ('anon','authenticated','public') order by 1,2,3;
select id, public, file_size_limit, allowed_mime_types from storage.buckets where id = 'catalog';
select proname, prosecdef, proacl from pg_proc where proname like 'groups_solo_%'
  or proname in ('members_solo_guard','cards_solo_member','check_catalog_image_path'); -- без execute для anon/authenticated

begin;
set local role authenticated;
set local request.jwt.claims = '{"sub":"<uid_A>","email":"<email_A>","role":"authenticated"}';
insert into public.groups (name, kind) values ('[seed] IU', 'solo') returning id;          -- G
select name, created_by from public.members where group_id = '<G>';                         -- 1 рядок: '[seed] IU', uid_A
insert into public.members (group_id, name) values ('<G>', 'Хтось');                         -- 23514 kyo:solo_member_locked
update public.members set name = 'X' where group_id = '<G>';                                 -- 23514 kyo:solo_member_locked
delete from public.members where group_id = '<G>';                                           -- 23514 kyo:solo_member_locked
update public.groups set name = '[seed] IU2' where id = '<G>';
select name from public.members where group_id = '<G>';                                      -- '[seed] IU2'
insert into public.cards (group_id, caption, image_path)
values ('<G>', 'Solo', '<uid_A>/00000000-0000-4000-8000-0000000000a1.webp') returning member_id; -- = учасниця соло
insert into public.groups (name, kind) values ('[seed] Bad', 'duo');                         -- 23514 groups_kind_check
-- зміна типу
insert into public.groups (name) values ('[seed] Band') returning id;                       -- B
insert into public.members (group_id, name) values ('<B>', 'One'), ('<B>', 'Two');
update public.groups set kind = 'solo' where id = '<B>';                                     -- 23514 kyo:solo_many_members
delete from public.members where group_id = '<B>' and name = 'Two';
update public.groups set kind = 'solo' where id = '<B>';                                     -- ok; учасниця 'One' -> '[seed] Band'
update public.groups set kind = 'group' where id = '<B>';                                    -- ok; учасниця лишилась, тепер редагується
-- дата
insert into public.albums (group_id, title, year, release_date) values ('<G>', 'A', 2021, '2022-03-12'); -- 23514
insert into public.albums (group_id, title, year, release_date) values ('<G>', 'A', null, '2022-03-12'); -- 23514
insert into public.albums (group_id, title, year, release_date) values ('<G>', 'A', 2022, '2022-03-12'); -- ok
-- шлях зображення
update public.albums set cover_path = '<uid_B>/00000000-0000-4000-8000-0000000000b1.webp' where title = 'A'; -- 42501 kyo:image_not_own
update public.albums set cover_path = '<uid_A>/00000000-0000-4000-8000-0000000000b1.webp' where title = 'A'; -- ok
update public.albums set cover_path = 'abc.webp' where title = 'A';                          -- 23514
-- інший користувач
set local request.jwt.claims = '{"sub":"<uid_B>","email":"<email_B>","role":"authenticated"}';
update public.albums set cover_path = null where title = 'A' returning id;                   -- 0 рядків (не автор)
update public.groups set kind = 'group' where id = '<G>' returning id;                       -- 0 рядків
-- видалення соло з карткою
set local request.jwt.claims = '{"sub":"<uid_A>","email":"<email_A>","role":"authenticated"}';
delete from public.albums where group_id = '<G>';
delete from public.groups where id = '<G>';                                                  -- 23503 cards_member_group_fkey
delete from public.cards where caption = 'Solo';
delete from public.groups where id = '<G>' returning id;                                     -- ok, учасниця теж зникла
rollback;
```
View: `select album_title, album_year, album_release_date from public.collection_album_stats limit 5;` і `select kind, name, year, release_date from public.collection_facets limit 5;` повертають нові колонки, а старі запити застосунку (до деплою коду) далі працюють.

### Браузер (`npm run dev`, http://localhost:3000)
1. `/catalog`: створити «[seed] IU» з типом «Соло-виконавець» → у списку з'явився бейдж «соло». Замість секції «Учасниці» блок «Фото виконавця».
2. Перейменувати соло → назва змінилась і в картках/колекції (підпис картки «[seed] IU2 · …» без дубля імені).
3. Форма `/cards/new`: вибрати соло → поля «Учасниця» немає, текст про автопідстановку. Зберегти → на сторінці картки учасниці не видно, у статистиці групи немає діаграми «За учасницями». Перемкнути групу на звичайну → селект учасниці повернувся і скинутий.
4. Гурт: «Зробити соло» з двома учасницями → зрозуміла помилка. З однією → стало соло, учасниця перейменувалась на назву гурту. «Зробити гуртом» → секція «Учасниці» повернулась.
5. Альбоми: додати «A» лише з роком 2022, «B» з датою 2022-03-12 (рік підставився), «C» з датою 2022-11-01 і «D» з роком 2023 → порядок D, C, B, A. Дата 2022-03-12 з роком 2021 → помилка під полем дати. Підписи в каталозі «12.03.2022» / «2022». У формі картки й фільтрах колекції той самий порядок.
6. Обкладинка: «Додати фото» до альбому → фото з телефона 3–8 МБ → мініатюра з'явилась. У Storage `catalog/<uid>/<uuid>.webp` розміром ≤ ~120 КБ, довша сторона 400px. «Замінити» → новий файл, **старий видалено**. «Прибрати» → мініатюра зникла, файл видалено. PDF → «Оберіть файл-зображення».
7. Фото учасниці гурту і фото соло-виконавця — так само. На `/groups/<соло>` біля заголовка фото виконавця.
8. Видалити альбом з обкладинкою → файл зник зі Storage. Видалити порожню соло-групу з фото → файл фото зник. Соло з картками → «Не можна видалити групу…».
9. Другий акаунт: мініатюри видно, кнопок «Додати фото»/«Замінити»/«Зробити соло» біля чужих записів немає. У консолі `supabase.storage.from('catalog').remove(['<uid_A>/…'])` → нічого не видалено.
10. Діаграма профілю «Усі групи» і сторінка звичайного гурту працюють як раніше. У dev немає червоного індикатора «1 issue». Вузьке вікно (~375px): мініатюри не розпирають рядки каталогу.
11. Прибрати тестові записи `[seed] …` (або `rollback`, якщо створювались у SQL).

## Ризики
- **Каскад тригерів і `pg_trigger_depth()`.** Охорона учасниці соло спирається на глибину. Якщо хтось колись додасть тригер, що змінює `members` з іншого тригера, охорона для нього не спрацює. Тому це задокументовано в коментарі міграції і покрито SQL-перевірками вище.
- **Definer-тригери** обходять RLS у `members`/`cards`. Обмеження: лише рядки цієї групи і лише власні картки викликача. Reviewer має окремо перевірити `search_path = ''` і відсутність динамічного SQL.
- **Наявні «соло як гурт»** (наприклад, IU, заведена гуртом з однією учасницею): конвертацію покривають SQL-перевірки. Якщо в друга є картки «вся група» цього гурту, конвертація відмовить з поясненням.
- **Сироти у Storage.** Можливі, якщо мережа впала між upload і action, або якщо видалення старого файлу не вдалося. Наслідок — лише місце в Free-тарифі (1 ГБ); як і для карток, це прийнятно.
- **Публічний bucket.** Обкладинки й фото учасниць не приватні, тому ризик менший, ніж у `cards`. Стара копія може віддаватися з CDN до року, але шлях щоразу новий, тож у UI старе фото не з'являється.
- **`extract(year …)` і часові пояси.** `date` не має пояса, тож проблем немає. На клієнті дату не парсимо через `new Date('YYYY-MM-DD')` (UTC-зсув), лише рядком/`Date.UTC`.
- **Етап C** змінить модель карток. Тригер `cards_solo_member` доведеться перенести на нову таблицю каталожних карток. Це вже відзначено тут, щоб planner етапу C це врахував.

## Рішення користувача (2026-12-02) — мають пріоритет над текстом плану вище
1. **Фото учасниць і обкладинки ставить/замінює/прибирає лише автор запису** (варіант A).
2. **Кнопка «Зробити соло» / «Зробити гуртом» для автора — потрібна** (варіант A).
3. **Дата альбому: скрізь показуємо лише рік** (варіант B). `release_date` впливає тільки на сортування. Повну дату видно лише в полі `<input type="date">` у формі створення/редагування альбому. Отже, замість `formatAlbumDate` у каталозі, формі картки, фільтрах і сторінці картки — лише рік (`albumYearLabel`); `formatAlbumDate` не потрібна.
4. **Підпис «Гурт / виконавець»** у формі картки, фільтрі й каталозі («Гурти й виконавці») (варіант A); у статистиці «Усі групи» поки лишається.

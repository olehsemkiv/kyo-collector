# Етап 3: Фотокартки (додавання, перегляд, редагування, видалення)

## Мета
Кожен allowlisted-користувач додає свої фотокартки: фото стискається в браузері, а картка посилається на спільний каталог (група, учасниця, альбом, теги). Власник редагує й видаляє свої картки. Інші бачать їх лише для читання. Сторінка «Мої картки» показує просту сітку від найновіших, без фільтрів (фільтри будуть на етапі 4).

## Рішення (підтверджено користувачем)

1. **Bucket `cards`: public** (варіант A), шляхи `{uid}/{uuid}.webp`, `cacheControl: '31536000'`. Варіант B (private + signed URLs) **відхилено**.
2. **`member_id` nullable**: в UI пункт «— вся група —».
3. `owner_id … references profiles on delete cascade` (файли в Storage лишаються сиротами; користувачів вручну не видаляємо).
4. Текст помилки видалення групи: «Не можна видалити групу: у ній є учасниці, альбоми або картки».
5. Групу можна змінювати при редагуванні картки; учасниця й альбом скидаються.
6. Ліміт тегів на картку: 20.

## Ключові технічні рішення

### Next.js 16.4 (перевірено в `node_modules/next/dist/docs/`)
- `cacheComponents: true`. Сторінки синхронні, а `params`/`searchParams` (Promise) і Supabase-запити читаються лише в async-дочірньому компоненті всередині `<Suspense>`. Патерн той самий, що в `catalog/page.tsx`, і описаний в `01-getting-started/08-caching.md` («pass the params promise down and await there»). Типи: `PageProps<'/cards'>`, `PageProps<'/cards/new'>`, `PageProps<'/cards/[id]'>`.
- `notFound()` для неіснуючої або чужої-невидимої картки викликаємо в data-функції або компоненті всередині Suspense (`03-api-reference/04-functions/not-found.md`, розділ «Calling notFound() after streaming has started»).
- `'use cache'` не використовуємо, бо дані залежать від сесії. Дедуплікація робиться через `React.cache()`, а `requireUser()` уже викликає `connection()`.
- Статичний сегмент `/cards/new` має пріоритет над `/cards/[id]`, тож конфлікту немає. Додатково `[id]` перевіряється `isUuid`, інакше `notFound()`.
- Після мутацій викликаємо `revalidatePath('/cards')` і `revalidatePath('/cards/' + id)`. Успішний create і delete завершуються `redirect()` поза try/catch. Прецедент `deleteGroup` показує, що redirect зі server action працює і через клієнтську обгортку `useActionState`.

### Supabase (перевірено в `node_modules/@supabase/storage-js/dist/index.d.mts`)
- `upload(path, blob, { contentType, upsert: false, cacheControl })`, `remove(paths: string[])`, `exists(path)` (потребує select-політики, вона в нас є для своєї папки), `getPublicUrl(path)`.
- Генерованих `Database`-типів, як і раніше, немає: ручні типи + `.returns<…>()` / `.maybeSingle<…>()`.
- RLS при update/delete не повертає помилки, а просто змінює 0 рядків. Тому кожна мутація робиться з `.select(...)`, і порожній результат означає `NOT_FOUND_OR_FORBIDDEN` (константа з `@/lib/catalog/errors`).
- Помилка FK приходить з `code = '23503'`, а **ім'я constraint** є в `message` («violates foreign key constraint "cards_member_group_fkey"»). Тому всі FK називаємо явно і мапимо за назвою.
- PostgREST не дає транзакцій на кілька запитів. Теги ставимо атомарно через RPC `set_card_tags(card_id, tag_ids[])` (`security invoker`, тобто під RLS і грантами користувача). Під час створення: insert картки → rpc. Якщо rpc впав, робимо компенсуючий `delete` картки (`card_tags` каскадом) і повертаємо помилку.

### browser-image-compression 2.0.2 (перевірено в `dist/browser-image-compression.d.ts`)
Опції: `maxSizeMB`, `maxWidthOrHeight`, `useWebWorker`, `fileType`, `initialQuality`, `maxIteration`, `alwaysKeepResolution`, `signal`. Повертає `Promise<File>`.
```ts
CARD_COMPRESSION_OPTIONS = { maxSizeMB: 0.25, maxWidthOrHeight: 1200, fileType: 'image/webp',
                             initialQuality: 0.8, useWebWorker: false }
```
- `useWebWorker: false`, як в аватарі: інакше бібліотека тягне скрипт з CDN (`libURL`).
- Пропорції не змінюються: `maxWidthOrHeight` обмежує довшу сторону, тож портрет 55×85 лишається портретом. Обрізання не робимо. Відображення відбувається в рамці `aspect-[55/85]` (сітка: `object-cover`, сторінка картки: `object-contain`).
- Перед стисканням перевіряємо: `file.type.startsWith('image/')`, `size ≤ 15 МБ`. Після стискання: `blob.size ≤ 1 МБ` (ліміт bucket). Якщо `blob.type !== 'image/webp'` (браузер не вміє кодувати WebP), стискаємо повторно з `fileType: 'image/jpeg'`, а розширення шляху береться за фактичним типом. HEIC, який браузер не декодує, дає «Не вдалося обробити фото. Спробуйте JPG або PNG».

### Потік фото (без сиріт, наскільки це можливо)
- **Вибір файлу:** перевірки → стискання → `URL.createObjectURL(blob)` для прев'ю (revoke при заміні та unmount). У Storage на цьому кроці **нічого не вантажимо**, тож якщо форму покинули, сиріт не буде.
- **Сабміт (create):** клієнтська валідація тим самим чистим `validateCardInput`. Якщо вона не пройшла, upload не робимо. Далі `path = cardObjectPath(uid, crypto.randomUUID(), blob.type)` → `upload` → `formData.set('imagePath', path)` → server action. Якщо результат не success або виклик кинув виняток, клієнт робить `remove([path])` (патерн `avatar-uploader.tsx`). Blob лишається в стані, тож повторний сабміт завантажить файл заново.
- **Заміна фото (update):** так само, новий uuid-шлях. Сервер після успішного update видаляє **старий** об'єкт. Якщо update не вдався, клієнт видаляє **новий**.
- **Видалення картки:** сервер `delete … select('id, image_path')` → `storage.remove([image_path])`. Помилку remove лише логуємо (`console.error`): картки вже немає, лишається сирота.
- Сервер ніколи не видаляє шлях, що не починається з `${user.id}/`. Storage-політика delete теж обмежена своєю папкою.

## Зміни в базі

Файл: `supabase/migrations/20261204000000_cards.sql`. Ідемпотентний, **користувач вручну виконує його в SQL Editor**. Ескіз (developer пише SQL за ним):

```sql
-- Етап 3: картки, теги карток, bucket cards. Виконується вручну в SQL Editor. Ідемпотентна.

-- 0. Спільний тригер updated_at
create or replace function public.set_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin new.updated_at := now(); return new; end $$;
revoke execute on function public.set_updated_at() from public, anon, authenticated;

-- 1. Картки
create table if not exists public.cards (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid(),
  group_id uuid not null,
  member_id uuid,                 -- null = групова картка / без учасниці
  album_id uuid,                  -- null = івент, фансайн, POB тощо (позначаються тегом)
  caption text not null check (caption = btrim(caption) and char_length(caption) between 1 and 100),
  image_path text not null,
  quantity smallint not null default 1 check (quantity between 1 and 99),
  note text check (note is null or char_length(note) between 1 and 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint cards_owner_fkey foreign key (owner_id)
    references public.profiles(id) on delete cascade,
  constraint cards_group_fkey foreign key (group_id)
    references public.groups(id) on delete restrict,
  -- MATCH SIMPLE (дефолт): при member_id/album_id = null перевірка не виконується
  constraint cards_member_group_fkey foreign key (member_id, group_id)
    references public.members(id, group_id) on delete restrict,
  constraint cards_album_group_fkey foreign key (album_id, group_id)
    references public.albums(id, group_id) on delete restrict,
  -- фото лише у власній папці: {owner_id}/{uuid}.webp|jpg
  constraint cards_image_path_check check (
    image_path ~ ('^' || owner_id::text ||
      '/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(webp|jpg)$')),
  constraint cards_image_path_key unique (image_path)
);

create index if not exists cards_owner_created_idx on public.cards (owner_id, created_at desc);
create index if not exists cards_group_id_idx  on public.cards (group_id);
create index if not exists cards_member_id_idx on public.cards (member_id);   -- для restrict при delete members
create index if not exists cards_album_id_idx  on public.cards (album_id);

drop trigger if exists cards_set_updated_at on public.cards;
create trigger cards_set_updated_at before update on public.cards
  for each row execute function public.set_updated_at();

-- 2. Теги карток
create table if not exists public.card_tags (
  card_id uuid not null,
  tag_id uuid not null,
  constraint card_tags_pkey primary key (card_id, tag_id),
  constraint card_tags_card_fkey foreign key (card_id) references public.cards(id) on delete cascade,
  constraint card_tags_tag_fkey  foreign key (tag_id)  references public.tags(id)  on delete restrict
);
create index if not exists card_tags_tag_id_idx on public.card_tags (tag_id);

-- 3. RLS: cards
alter table public.cards enable row level security;

drop policy if exists "cards_select_allowed" on public.cards;
create policy "cards_select_allowed" on public.cards
  for select to authenticated using ((select public.is_allowed()));

drop policy if exists "cards_insert_own" on public.cards;
create policy "cards_insert_own" on public.cards
  for insert to authenticated
  with check (owner_id = (select auth.uid()) and (select public.is_allowed()));

drop policy if exists "cards_update_own" on public.cards;
create policy "cards_update_own" on public.cards
  for update to authenticated
  using (owner_id = (select auth.uid()) and (select public.is_allowed()))
  with check (owner_id = (select auth.uid()) and (select public.is_allowed()));

drop policy if exists "cards_delete_own" on public.cards;
create policy "cards_delete_own" on public.cards
  for delete to authenticated
  using (owner_id = (select auth.uid()) and (select public.is_allowed()));

-- 4. RLS: card_tags (update немає: рядок або є, або ні)
alter table public.card_tags enable row level security;

drop policy if exists "card_tags_select_allowed" on public.card_tags;
create policy "card_tags_select_allowed" on public.card_tags
  for select to authenticated using ((select public.is_allowed()));

drop policy if exists "card_tags_insert_own" on public.card_tags;
create policy "card_tags_insert_own" on public.card_tags
  for insert to authenticated
  with check ((select public.is_allowed()) and exists (
    select 1 from public.cards c where c.id = card_id and c.owner_id = (select auth.uid())));

drop policy if exists "card_tags_delete_own" on public.card_tags;
create policy "card_tags_delete_own" on public.card_tags
  for delete to authenticated
  using ((select public.is_allowed()) and exists (
    select 1 from public.cards c where c.id = card_id and c.owner_id = (select auth.uid())));

-- 5. Права (нічого автоматично; revoke all прибирає TRUNCATE/REFERENCES/TRIGGER)
revoke all on public.cards, public.card_tags from anon, authenticated;

grant select, delete on public.cards to authenticated;
-- id, owner_id, created_at, updated_at клієнт не задає і не змінює
grant insert (group_id, member_id, album_id, caption, image_path, quantity, note)
  on public.cards to authenticated;
grant update (group_id, member_id, album_id, caption, image_path, quantity, note)
  on public.cards to authenticated;

grant select, insert, delete on public.card_tags to authenticated;

-- 6. Атомарна заміна тегів картки (під RLS викликача)
create or replace function public.set_card_tags(p_card_id uuid, p_tag_ids uuid[])
returns void language plpgsql security invoker set search_path = '' as $$
declare v_tags uuid[] := coalesce(p_tag_ids, '{}');
begin
  if cardinality(v_tags) > 20 then
    raise exception 'too many tags' using errcode = '23514';
  end if;
  if not exists (select 1 from public.cards
                 where id = p_card_id and owner_id = (select auth.uid())) then
    raise exception 'card not found or not owned' using errcode = '42501';
  end if;
  delete from public.card_tags where card_id = p_card_id and tag_id <> all (v_tags);
  insert into public.card_tags (card_id, tag_id)
    select distinct p_card_id, t from unnest(v_tags) as t
  on conflict do nothing;
end $$;
revoke execute on function public.set_card_tags(uuid, uuid[]) from public, anon;
grant execute on function public.set_card_tags(uuid, uuid[]) to authenticated;

-- 7. Storage: bucket cards (варіант A: public read за точним URL; ≤1 МБ; webp/jpeg)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('cards', 'cards', true, 1048576, array['image/webp', 'image/jpeg'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- select (потрібен для remove/exists), insert, delete: лише своя папка і лише allowed.
-- UPDATE-політики немає навмисно: файли іммутабельні (upsert: false, нове фото = новий uuid).
drop policy if exists "cards_obj_select_own" on storage.objects;
create policy "cards_obj_select_own" on storage.objects for select to authenticated
  using (bucket_id = 'cards' and (storage.foldername(name))[1] = (select auth.uid())::text
         and (select public.is_allowed()));

drop policy if exists "cards_obj_insert_own" on storage.objects;
create policy "cards_obj_insert_own" on storage.objects for insert to authenticated
  with check (bucket_id = 'cards' and (storage.foldername(name))[1] = (select auth.uid())::text
              and (select public.is_allowed()));

drop policy if exists "cards_obj_delete_own" on storage.objects;
create policy "cards_obj_delete_own" on storage.objects for delete to authenticated
  using (bucket_id = 'cards' and (storage.foldername(name))[1] = (select auth.uid())::text
         and (select public.is_allowed()));
```

Примітки:
- CHECK з `owner_id` спрацьовує після підстановки default `auth.uid()`, тож картка не може посилатися на фото з чужої папки.
- `on conflict do nothing` у `set_card_tags` не потребує select-права. Неіснуючий `tag_id` дає `23503 card_tags_tag_fkey`.
- `create table if not exists` не додає constraint до вже наявної таблиці. Якщо попередній запуск впав на півдорозі, перед повторним запуском треба `drop table public.card_tags, public.cards;` (даних там ще немає).
- REFERENCES-право для FK не потрібне: FK-перевірки виконуються від імені власника таблиці.

## Файли

### Створити
| Файл | Призначення |
|---|---|
| `supabase/migrations/20261204000000_cards.sql` | міграція вище |
| `src/lib/types/card.ts` | `CardRow { id, owner_id, group_id, member_id: string\|null, album_id: string\|null, caption, image_path, quantity: number, note: string\|null, created_at, updated_at }`; `CardListItem { id, caption, image_path, quantity, created_at, group: {id,name}, member: {id,name}\|null }`; `CardDetail = CardRow & { group: {id,name}, member: {id,name}\|null, album: {id,title,year}\|null, tags: {id,name}[], owner: {id, username, display_name} }` |
| `src/lib/cards/validation.ts` | чиста `validateCardInput(raw, userId)`. `raw`: `{ caption, groupId, memberId, albumId, quantity, note, imagePath, tagIds: string[] }` (усі поля рядки). Правила: caption → `normalizeName` (з `@/lib/catalog/validation`), 1–100 символів (`[...s].length`); `groupId` → `isUuid`, обов'язковий; `memberId`/`albumId`: `''` → `null`, інакше `isUuid`; quantity: `^\d{1,2}$`, 1–99; note: `trim`, `''` → `null`, ≤500, переноси рядків зберігаються; tagIds: unique, кожен `isUuid`, ≤20; `imagePath` → `isOwnCardPath(path, userId)`. Результат `{ ok: true, data: CardInput } \| { ok: false, errors: Partial<Record<'caption'\|'groupId'\|'memberId'\|'albumId'\|'quantity'\|'note'\|'tagIds'\|'image', string>> }`. Межі ті самі, що в CHECK |
| `src/lib/cards/validation.test.ts` | тести (див. «Як перевірити») |
| `src/lib/cards/storage.ts` | чисті функції без імпорту клієнтів: `CARD_BUCKET = 'cards'`; `CARD_COMPRESSION_OPTIONS` (вище) і `CARD_JPEG_FALLBACK_OPTIONS`; `MAX_INPUT_BYTES = 15 * 1024 * 1024`, `MAX_UPLOAD_BYTES = 1024 * 1024`; `checkInputFile({ type, size }) → string \| null` (текст помилки); `cardObjectPath(userId, uuid, mime) → \`${userId}/${uuid}.webp\|jpg\`` (кидає помилку для інших mime); `isOwnCardPath(path, userId)` (той самий регекс, що в CHECK); `cardPublicUrl(supabaseUrl, path) → \`${origin}/storage/v1/object/public/cards/${path}\``; `CARD_CACHE_CONTROL = '31536000'` |
| `src/lib/cards/storage.test.ts` | тести |
| `src/lib/cards/errors.ts` | чиста `cardErrorMessage(op: 'create'\|'update'\|'delete', err: { code?: string; message?: string; details?: string }) → { field?: 'groupId'\|'memberId'\|'albumId'\|'tagIds'; message: string }`. `23503` + `cards_member_group_fkey` → field `memberId`: «Учасниця не належить до вибраної групи (або її видалили)»; `cards_album_group_fkey` → `albumId`: «Альбом не належить до вибраної групи (або його видалили)»; `cards_group_fkey` → `groupId`: «Групу не знайдено (можливо, її видалили)»; `card_tags_tag_fkey` → `tagIds`: «Один із тегів видалено. Оновіть сторінку»; `23505` (image_path) і `23514` → «Некоректні дані»; `42501` → «Немає прав на цю дію»; `22P02` → «Некоректні дані»; інше → «Не вдалося зберегти/видалити. Спробуйте ще раз.» |
| `src/lib/cards/errors.test.ts` | тести мапінгу |
| `src/lib/cards/queries.ts` | `import 'server-only'`, функції в `React.cache`. `listMyCards(userId)`: `.eq('owner_id', userId).order('created_at', { ascending: false }).limit(200)`, select `id, caption, image_path, quantity, created_at, group:groups(id,name), member:members!cards_member_group_fkey(id,name)`. `getCard(id)` → `CardDetail \| null`, select з embed: `group:groups(id,name)`, `member:members!cards_member_group_fkey(id,name)`, `album:albums!cards_album_group_fkey(id,title,year)`, `card_tags(tag:tags(id,name))` (сплющити в `tags`, відсортувати за назвою), `owner:profiles!cards_owner_fkey(id,username,display_name)`. Якщо embed через складений FK не спрацює, fallback: окремі запити за id |
| `src/components/card-image.tsx` | `next/image` з `fill` + `sizes` у батьківській рамці `relative aspect-[55/85] overflow-hidden rounded-md bg-zinc-100`. Пропи: `path`, `alt`, `sizes`, `fit: 'cover'\|'contain'`, `priority?`. URL через `cardPublicUrl(process.env.NEXT_PUBLIC_SUPABASE_URL, path)`. Якщо env немає або `path` невалідний, показує нейтральний плейсхолдер (як fallback в `avatar.tsx`) |
| `src/app/(app)/cards/actions.ts` | `'use server'`. Тип `CardFormState = { status: 'idle'\|'success'\|'error'; message?: string; errors?: Partial<Record<string,string>> }`. Дії `(prev, formData)`, `tagIds` через `formData.getAll('tagIds')`. **`createCard`**: `requireUser()` → `validateCardInput` → `storage.exists(imagePath)` (false → `errors.image`: «Фото не завантажилось, спробуйте ще раз») → `insert({...}).select('id').single()` (owner_id **не передаємо**) → error → `cardErrorMessage` (field → `errors[field]`, інакше `message`) → `rpc('set_card_tags', { p_card_id, p_tag_ids })`; помилка → компенсуючий `delete().eq('id', id)` + мапінг → `revalidatePath('/cards')` → `redirect('/cards/' + id)`. **`updateCard`**: hidden `id` (`isUuid`) → `requireUser` → validate → select поточної `id, owner_id, image_path`; немає або `owner_id !== user.id` → `NOT_FOUND_OR_FORBIDDEN` → якщо `imagePath` змінився, `exists(new)` → `update(...).eq('id', id).select('id')` (0 рядків → `NOT_FOUND_OR_FORBIDDEN`) → `rpc('set_card_tags')` → якщо шлях змінився і старий `startsWith(user.id + '/')`, `remove([old])` (помилку логуємо) → `revalidatePath('/cards')`, `revalidatePath('/cards/' + id)` → `{ status: 'success', message: 'Збережено' }`. **`deleteCard`**: `id` → `delete().eq('id', id).select('id, image_path')` → 0 рядків → `NOT_FOUND_OR_FORBIDDEN` → `remove([image_path])` (лише свій префікс) → `revalidatePath('/cards')` → `redirect('/cards')`. Допоміжні функції не експортувати: у `'use server'`-файлі всі експорти мають бути async server actions |
| `src/app/(app)/cards/card-form.tsx` | `'use client'`. Спільна форма для create і edit. Пропи: `mode: 'create'\|'edit'`, `userId`, `groups`, `members` (усі), `albums` (усі), `tags`, `initial?: CardDetail`. **Усі поля контрольовані** (`useState`): caption, groupId, memberId, albumId, `tagIds: Set`, quantity, note, photo `{ blob, previewUrl } \| null`. Завдяки цьому після помилки значення не скидаються, бо React скидає лише неконтрольовані поля. `useCatalogAction` не підходить: він зберігає лише рядки й останнє значення ключа, а `tagIds` множинне. Обробник: `useActionState(async (prev, fd) => …)`, де обгортка: клієнтська `validateCardInput` (з тимчасовим placeholder-шляхом, якщо фото ще не вибрано: тоді `errors.image`) → upload (якщо є новий blob) → `fd.set('imagePath', path)` → `await createCard/updateCard` → якщо не success, `remove([path])`; `try/catch` навколо виклику дії теж видаляє файл. Усередині `catch` не перехоплювати redirect: виклик дії лишити поза `try` або перевіряти `status`. Селекти: «Група» (обов'язкова, плейсхолдер «Оберіть групу»); `onChange` групи → `setMemberId('')`, `setAlbumId('')`. «Учасниця»: `members.filter(m => m.group_id === groupId)`, перший пункт «— вся група —», disabled без групи. «Альбом»: фільтр так само, перший пункт «— без альбому —», у підписі рік. Теги: чекбокси `name="tagIds"` (системні першими). «Кількість»: `type=number min=1 max=99`. «Нотатка»: `textarea maxLength=500` з лічильником. Помилки під полями (`role="alert"`, `aria-describedby`), загальна помилка над кнопкою, pending → кнопка disabled, підпис «Збереження…». У режимі edit фото необов'язкове: показується поточне (`CardImage`) і кнопка «Замінити фото» |
| `src/app/(app)/cards/photo-picker.tsx` | `'use client'`. `<input type=file accept="image/*">` (sr-only у label-кнопці, як в аватарі) → `checkInputFile` → `imageCompression(file, CARD_COMPRESSION_OPTIONS)` → якщо `type !== 'image/webp'`, повтор з JPEG-опціями → перевірка `≤ MAX_UPLOAD_BYTES` → `onChange({ blob, previewUrl })`. Стан «Обробка фото…». Прев'ю через `<img>` (blob URL, з `eslint-disable-next-line @next/next/no-img-element`) у рамці 55:85, підпис з розміром у КБ. `URL.revokeObjectURL` при заміні та unmount |
| `src/app/(app)/cards/page.tsx` | синхронна: заголовок «Мої картки» + `<Link href="/cards/new">Додати картку</Link>` (кнопка) + `<Suspense fallback=skeleton-grid><CardsGrid/></Suspense>` |
| `src/app/(app)/cards/cards-grid.tsx` | async server: `requireUser()` → `listMyCards(user.id)`. Порожньо → «Карток ще немає» + посилання «Додати першу картку». Інакше сітка `grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4`: `<Link href={/cards/id}>` з `CardImage fit="cover" sizes="(min-width:1024px) 20vw, (min-width:640px) 33vw, 50vw"`, caption (truncate), «Група · Учасниця», бейдж `×N`, якщо quantity > 1 |
| `src/app/(app)/cards/new/page.tsx` | синхронна: `<h1>Нова картка</h1>` + Suspense → `NewCardContent` |
| `src/app/(app)/cards/new/new-card-content.tsx` | async server: `requireUser()`; паралельно `listGroups()`, `listAllMembers()`, `listAllAlbums()`, `listTags()` → `<CardForm mode="create" …/>`. Якщо груп немає: «Спершу додайте групу в каталозі» + посилання на `/catalog` |
| `src/app/(app)/cards/[id]/page.tsx` | синхронна, `PageProps<'/cards/[id]'>`: Suspense → `<CardDetailContent params={props.params}/>` |
| `src/app/(app)/cards/[id]/card-detail-content.tsx` | async server: `await params` → `isUuid` інакше `notFound()` → `requireUser()` + `getCard(id)` → null → `notFound()`. Двоколонковий макет (`md:grid-cols-[minmax(0,22rem)_1fr]`): ліворуч `CardImage fit="contain" priority`, праворуч caption, група, учасниця (або «вся група»), альбом (або «—»), теги-чипи, кількість, нотатка (`whitespace-pre-wrap`), «Додано {дата}», для чужої картки ще «Власник: {display_name}». `isOwner = card.owner_id === user.id`. Якщо власник, рендеримо `<CardOwnerPanel>`, якому передаються дані для форми: каталоги вантажимо **лише для власника** |
| `src/app/(app)/cards/[id]/card-owner-panel.tsx` | `'use client'`. Кнопки «Редагувати» (перемикає на `<CardForm mode="edit" initial=…/>`, «Скасувати» повертає перегляд, успіх закриває режим, як `openedFrom` в `item-row.tsx`) і «Видалити» (форма `useActionState(deleteCard)`, `confirm('Видалити картку «…»? Фото теж буде видалено.')`, помилка поруч) |
| `src/app/(app)/cards/[id]/not-found.tsx` | «Картку не знайдено» + посилання на `/cards` |

### Змінити
| Файл | Зміна |
|---|---|
| `src/lib/catalog/queries.ts` | додати `listAllMembers()` (`id, group_id, name, created_by`, order name) і `listAllAlbums()` (order year desc nulls last, title) у `React.cache`. Обсяг каталогу малий, тож усе вантажимо одним запитом і фільтруємо на клієнті |
| `src/lib/catalog/errors.ts` + `errors.test.ts` | (якщо користувач погодить п. 4) новий текст для `('group','delete','23503')` |
| `src/app/(app)/layout.tsx` | у `<nav>` додати `<Link href="/cards">Картки</Link>` перед «Каталог» (`flex gap-4`) |
| `next.config.ts` | у `supabaseImagePatterns` додати `{ protocol: 'https', hostname: supabaseHost, pathname: '/storage/v1/object/public/cards/**' }`  |
| `docs/features/03-cards.md` | відмічати кроки `[x]` під час реалізації |

Не чіпати: `dal.ts`, supabase-клієнти, proxy, avatar-логіку, `useCatalogAction`.

## Кроки реалізації
1. [x] Отримати від користувача рішення за пунктами 1–6 угорі. Перечитати `node_modules/next/dist/docs/01-app/01-getting-started/08-caching.md` (params у Suspense), `03-api-reference/04-functions/not-found.md`, `redirect.md`, `03-api-reference/02-components/image.md` (`fill`, `sizes`).
2. [x] (міграцію виконує користувач вручну) Написати `supabase/migrations/20261204000000_cards.sql`. **Зупинитися й попросити користувача виконати її в SQL Editor** і прогнати SQL-перевірки нижче.
3. [x] `src/lib/types/card.ts`, `src/lib/cards/{validation,storage,errors}.ts` з тестами. Прогнати `npm run test`. Сюди ж входить оновлення тексту в `catalog/errors.ts`, якщо його погоджено.
4. [x] `listAllMembers` / `listAllAlbums` у `catalog/queries.ts`; `src/lib/cards/queries.ts`. Перевірити embed через складений FK одним тестовим запитом. Якщо PostgREST повертає помилку неоднозначності або relationship не знайдено, перейти на fallback.
5. [x] `actions.ts` (create, update, delete).
6. [x] `card-image.tsx`, `next.config.ts` (remotePattern). Після зміни конфігу перезапустити dev-сервер.
7. [x] `photo-picker.tsx`, `card-form.tsx`, `/cards/new`.
8. [x] `/cards/[id]` (detail, owner panel, not-found).
9. [x] `/cards` (сітка) і посилання «Картки» в хедері.
10. [x] `npm run lint`, `npm run test`, `npm run build`. Помилок «uncached data / params outside Suspense» бути не повинно.
11. [ ] Ручна перевірка в браузері (нижче).

Стиль нейтральний: `zinc`, інпути й кнопки як у `profile-form.tsx` і `create-form.tsx`. Справжній дизайн буде на етапі 7. Усі тексти українською.

## Як перевірити

### Unit-тести (Vitest)
- `validateCardInput`: валідний ввід → `ok` з нормалізованими даними (caption `'  Winter   POB '` → `'Winter POB'`, `memberId ''` → `null`, `note '  '` → `null`, `quantity '3'` → 3). Caption: `''`, 101 символ → помилка; 100 символів і емодзі → ok. `groupId` порожній або не uuid → `errors.groupId`. `memberId 'abc'` → `errors.memberId`. Quantity: `'0'`, `'100'`, `'1.5'`, `'-1'`, `''`, `'abc'` → помилка; `'1'` і `'99'` → ok. Note: 500 → ok, 501 → помилка, переноси рядків зберігаються. tagIds: дублікати схлопуються, не-uuid → помилка, 21 тег → помилка. imagePath чужого uid, без розширення, `.png`, з `../` → `errors.image`.
- `checkInputFile`: `application/pdf` → помилка; `image/jpeg` 16 МБ → помилка; `image/heic` 3 МБ → `null` (декодування перевіряє вже компресор).
- `cardObjectPath`: `image/webp` → `${uid}/${uuid}.webp`, `image/jpeg` → `.jpg`, `image/png` → кидає помилку. `isOwnCardPath`: свій → true; чужий uid, `uid/sub/x.webp`, `uid/notuuid.webp`, порожній → false. `cardPublicUrl`: склеює origin без подвійних слешів (base з `/` наприкінці і без нього).
- `cardErrorMessage`: кожна з 4 назв FK → свій field + текст (передати реальний формат `message` Postgres); `23503` без відомої назви → загальний текст; `42501`, `23514`, `22P02`, `undefined` → відповідні тексти; `delete` + невідомий код → «Не вдалося видалити…».
- `catalogErrorMessage('group','delete','23503')` → новий текст (якщо погоджено).

### SQL-перевірки (SQL Editor, після міграції)
```sql
-- права: SELECT, DELETE на cards + column-level INSERT/UPDATE; card_tags: SELECT, INSERT, DELETE;
-- жодних TRUNCATE/REFERENCES/TRIGGER/UPDATE(card_tags), нічого для anon
select table_name, grantee, privilege_type from information_schema.role_table_grants
where table_schema = 'public' and table_name in ('cards','card_tags')
  and grantee in ('anon','authenticated') order by 1,2,3;
select column_name, privilege_type from information_schema.column_privileges
where table_schema = 'public' and table_name = 'cards' and grantee = 'authenticated'
  and privilege_type in ('INSERT','UPDATE') order by 2,1;      -- без id/owner_id/created_at/updated_at
select relname, relrowsecurity from pg_class where relname in ('cards','card_tags'); -- true
select proname, proacl from pg_proc where proname = 'set_card_tags';                -- без anon
select id, public, file_size_limit, allowed_mime_types from storage.buckets where id = 'cards';
```
RLS і FK. Підготовка: у каталозі є група G1 з учасницею M1 і альбомом A1, група G2 з учасницею M2, тег T. `<uid_A>`/`<uid_B>` — профілі з дозволеними email.
```sql
begin;
set local role authenticated;
set local request.jwt.claims = '{"sub":"<uid_A>","email":"<email_A>","role":"authenticated"}';
insert into public.cards (group_id, member_id, album_id, caption, image_path)
values ('<G1>', '<M1>', '<A1>', 'Test', '<uid_A>/00000000-0000-4000-8000-000000000001.webp')
returning id, owner_id, quantity;                                -- owner_id = uid_A, quantity = 1
insert into public.cards (group_id, member_id, caption, image_path)
values ('<G1>', '<M2>', 'Bad', '<uid_A>/00000000-0000-4000-8000-000000000002.webp');
                                                                 -- 23503 cards_member_group_fkey
insert into public.cards (group_id, album_id, caption, image_path)
values ('<G2>', '<A1>', 'Bad', '<uid_A>/00000000-0000-4000-8000-000000000003.webp');
                                                                 -- 23503 cards_album_group_fkey
insert into public.cards (group_id, caption, image_path)
values ('<G2>', 'Group card', '<uid_A>/00000000-0000-4000-8000-000000000004.webp'); -- ok (member null)
insert into public.cards (group_id, caption, image_path)
values ('<G1>', 'X', '<uid_B>/00000000-0000-4000-8000-000000000005.webp');  -- 23514 (чужа папка)
insert into public.cards (group_id, caption, image_path, quantity)
values ('<G1>', 'X', '<uid_A>/00000000-0000-4000-8000-000000000006.webp', 100); -- 23514
insert into public.cards (owner_id, group_id, caption, image_path)
values ('<uid_B>', '<G1>', 'X', '<uid_A>/00000000-0000-4000-8000-000000000007.webp'); -- 42501 (немає grant)
select public.set_card_tags('<card_id>', array['<T>']::uuid[]);  -- ok
update public.cards set caption = 'Test 2' where id = '<card_id>' returning updated_at; -- updated_at змінився
delete from public.members where id = '<M1>';                    -- 23503 (є картки)
delete from public.albums where id = '<A1>';                     -- 23503
delete from public.tags where id = '<T>';                        -- 23503 card_tags_tag_fkey
delete from public.groups where id = '<G2>';                     -- 23503 (групова картка без учасниці)

set local request.jwt.claims = '{"sub":"<uid_B>","email":"<email_B>","role":"authenticated"}';
select count(*) from public.cards where caption = 'Test 2';      -- 1 (читає)
select count(*) from public.card_tags where card_id = '<card_id>'; -- 1 (читає)
update public.cards set caption = 'Hacked' where id = '<card_id>' returning id; -- 0 рядків
delete from public.cards where id = '<card_id>' returning id;    -- 0 рядків
insert into public.card_tags values ('<card_id>', '<T>');        -- 42501 (RLS with check)
delete from public.card_tags where card_id = '<card_id>' returning card_id; -- 0 рядків
select public.set_card_tags('<card_id>', '{}');                  -- 42501 card not owned
truncate public.cards;                                           -- 42501
update public.cards set owner_id = '<uid_B>';                    -- 42501 (немає column grant)

set local request.jwt.claims = '{"sub":"<uid_A>","email":"stranger@gmail.com","role":"authenticated"}';
select count(*) from public.cards;                               -- 0 (не в allowlist)
rollback;
```
Помилка в транзакції перериває її, тому кожен рядок, що очікує помилку, обгортати `savepoint s; … ; rollback to s;` або запускати окремо. Storage-політики найпростіше перевіряти в браузері (нижче). Додатково в SQL: `insert into storage.objects (bucket_id, name) values ('cards', '<uid_B>/x.webp')` під claims A → помилка RLS.

### Браузер (`npm run dev`, http://localhost:3000)
1. У хедері є «Картки» → `/cards`: «Карток ще немає» і кнопка «Додати картку».
2. `/cards/new`: вибрати PDF → «Оберіть файл-зображення»; фото понад 15 МБ → помилка; звичайне фото з телефона на 3–8 МБ → з'явилось портретне прев'ю, підпис показує ≤250 КБ.
3. Вибрати групу G1 → в «Учасниці» лише учасниці G1, в «Альбоми» лише альбоми G1. Вибрати M1 і A1, потім змінити групу на G2 → учасниця й альбом скинулись на «— вся група —» / «— без альбому —».
4. Відправити без caption → помилка під полем, **у Storage файл не з'явився**, решта полів (група, теги, нотатка, фото) збереглись. Заповнити й зберегти → редірект на `/cards/<id>`. У Storage з'явився `cards/<uid>/<uuid>.webp` розміром ≤250 КБ, пропорції портретні.
5. Помилка БД після upload (наприклад, у DevTools підмінити `memberId` у формі на учасницю іншої групи, або в іншій вкладці видалити вибраний тег) → зрозуміле повідомлення («Учасниця не належить до вибраної групи…» / «Один із тегів видалено…»), а **завантажений файл зник зі Storage**.
6. `/cards`: нова картка перша, бейдж `×N` при кількості > 1, фото обрізане в рамку 55:85 без спотворень.
7. `/cards/<id>` власником: «Редагувати» → змінити caption, теги, кількість, групу → «Збережено», дані оновились. «Замінити фото» → у Storage новий файл, **старий видалено**. «Скасувати» повертає перегляд без змін.
8. «Видалити» → confirm → редірект на `/cards`, картки немає, **файл видалено зі Storage**.
9. `/catalog`: видалити учасницю, альбом або тег, які використовуються в картці → «Не можна видалити: є картки». Видалити групу з картками → текст про картки.
10. Другий акаунт: відкрити `/cards/<id>` картки першого → фото, дані й «Власник: …» видно, кнопок «Редагувати»/«Видалити» немає. У його `/cards` чужих карток немає.
11. `/cards/abc` і `/cards/<випадковий uuid>` → «Картку не знайдено», сторінка не падає.
12. У консолі браузера другого акаунта: `supabase.storage.from('cards').remove(['<uid_A>/<file>.webp'])` або upload у `<uid_A>/…` → відмова (або 0 видалених), файл на місці.
13. Вузьке вікно (~375px): форма в одну колонку, сітка у 2 колонки, нічого не вилазить за екран. `npm run build` проходить, у консолі немає помилок `next/image`.

## Зміни після рев'ю
- `set_card_tags` замінено атомарними RPC `create_card(...)` і `update_card(p_id, ..., p_tag_ids)` (повертає старий `image_path`). Компенсуючого delete більше немає.
- Клієнт видаляє завантажене фото лише при визначеному `status: "error"`; виняток лишає файл (можлива сирота).

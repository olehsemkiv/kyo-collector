# Етап 1: Логін через Google + профіль користувача

## Мета
Вхід через Google лише для email з білого списку `allowed_emails`. Під час першого входу автоматично створюється профіль (`profiles`), а на сторінці `/settings` користувач редагує ім'я, username і аватар. Усі сторінки, крім `/login` і `/auth/*`, закриті для неавторизованих.

## Ключові технічні рішення

### Next.js 16.4 (перевірено в `node_modules/next/dist/docs/`)
- **`middleware` перейменовано на `proxy`.** Файл `src/proxy.ts` (поруч з `src/app`), експорт `export async function proxy(request: NextRequest)` + `export const config = { matcher }`. Документація прямо каже, що Proxy годиться лише для «optimistic checks», а не для повної авторизації. Тому сесію треба перевіряти ще й у DAL (`requireUser()`) на сервері.
- **`cacheComponents: true` увімкнено** в `next.config.ts`. Наслідки:
  - читання `cookies()` (а отже і будь-який виклик серверного Supabase-клієнта) або `searchParams` поза `<Suspense>` дає **помилку збірки**. Кожен компонент, що читає сесію, має бути всередині `<Suspense fallback=…>`. Не можна робити top-level `await` сесії в layout;
  - на цьому етапі **не використовувати** `'use cache'` / `'use cache: private'` для Supabase-запитів. Для дедуплікації в межах одного запиту достатньо `React.cache()`;
  - якщо якась сторінка все одно не збирається, тимчасово можна додати `export const instant = false` (opt-out від instant-валідації), але основний шлях — Suspense.
- `partialPrefetching: true` теж увімкнено, тож нічого спеціального робити не треба.

### Supabase (`@supabase/ssr`)
- Ключ — `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (`sb_publishable_…`). Його передаємо в `createBrowserClient` / `createServerClient` замість старого anon key. **Secret/service role key не використовуємо ніде.**
- Cookie-адаптер лише через `getAll` / `setAll` (старі `get/set/remove` deprecated).
- У Proxy і DAL перевіряємо сесію через `supabase.auth.getClaims()`: він верифікує JWT, локально при асиметричних ключах. **Не** через `getSession()`, бо той не перевіряє підпис.
- **Context7 у сесії планувальника був недоступний.** Тому developer на першому кроці має звірити з Context7 (`/supabase/ssr`, `/supabase/supabase-js`) три речі: (а) актуальний шаблон `updateSession` для Next.js, (б) чи `setAll` у поточній версії приймає другий аргумент `headers` (cache-control заголовки, які треба виставити на response у proxy), (в) сигнатуру `getClaims()`.

### Білий список: три рівні захисту (усе працює на Free tier і без secret key)
1. **Auth Hook «Before User Created»** (Postgres-функція `public.hook_before_user_created`). Якщо email не в `allowed_emails`, Supabase Auth відмовляє у створенні користувача, тож рядок в `auth.users` (і профіль) взагалі не з'являється. Hook доступний на Free plan, ключ для нього не потрібен: його викликає сам GoTrue під роллю `supabase_auth_admin`. Вмикається вручну в дашборді (див. «Ручні кроки»).
2. **RLS через `public.is_allowed()`.** Це `security definer` функція, яка перевіряє `lower(auth.jwt()->>'email')` в `allowed_emails`. Її використовують **усі** політики (зараз `profiles` і storage, далі всі таблиці каталогу й карток). Навіть якщо hook вимкнуть або email приберуть зі списку пізніше, даних такий користувач не побачить.
3. **Перевірка в застосунку**, щоб користувач отримав зрозуміле повідомлення:
   - `/auth/callback`: якщо прийшов `?error=…` (hook відмовив), редірект на `/login?error=not_allowed`. Після `exchangeCodeForSession` викликаємо `supabase.rpc('is_allowed')`; якщо `false`, робимо `signOut()` і редірект на `/login?error=not_allowed`;
   - DAL `requireUser()`: якщо власний профіль не читається (RLS повернула порожньо, тобто email вилучено зі списку), редірект на `/auth/signout?error=not_allowed`.

Чому так: hook — найчистіший спосіб, бо «чужих» акаунтів не існує взагалі. RLS — це гарантія на рівні БД, яка не залежить від налаштувань дашборду. Перевірка в callback дає UX-повідомлення. Proxy білий список **не** перевіряє, щоб не робити запит до БД на кожен запит.

### Avatars bucket: **public read**
Обґрунтування: аватари не є чутливими даними, а шлях `{uid}/{timestamp}.webp` стороннім невідомий. Public bucket віддає файли за постійним URL: без signed URL з терміном дії, без додаткового запиту на кожен рендер хедера чи бокової панелі, і з простим `next/image`. Для public bucket без SELECT-політики «для всіх» лістинг через API неможливий. Запис дозволено лише в папку `{auth.uid()}/` і лише allowed-користувачам. (Для фото карток на етапі 3 рішення приймемо окремо.)

## Зміни в базі

Файл: `supabase/migrations/20261202000000_auth_profiles.sql`. CLI не підключено, тому **користувач вручну вставляє вміст у Supabase SQL Editor і запускає**. Міграцію написати ідемпотентно, наскільки це розумно (`if not exists`, `create or replace`, `on conflict do nothing`, `drop policy if exists` перед `create policy`).

Зміст (developer пише SQL за цим ескізом):

```sql
-- 1. Білий список
create table if not exists public.allowed_emails (
  email text primary key check (email = lower(email)),
  created_at timestamptz not null default now()
);
alter table public.allowed_emails enable row level security;
-- політик НЕМАЄ: клієнти не читають/не пишуть; доступ лише через security definer функції та SQL Editor

-- 2. Хелпер для всіх RLS-політик
create or replace function public.is_allowed()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.allowed_emails
    where email = lower(coalesce(auth.jwt() ->> 'email', ''))
  );
$$;
revoke execute on function public.is_allowed() from public, anon;
grant execute on function public.is_allowed() to authenticated;

-- 3. Auth hook: Before User Created
create or replace function public.hook_before_user_created(event jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_email text := lower(event -> 'user' ->> 'email');
begin
  if v_email is null or not exists (select 1 from public.allowed_emails where email = v_email) then
    return jsonb_build_object('error', jsonb_build_object(
      'http_code', 403, 'message', 'Цей email не має доступу до kyo-collector'));
  end if;
  return '{}'::jsonb;
end $$;
revoke execute on function public.hook_before_user_created(jsonb) from public, anon, authenticated;
grant execute on function public.hook_before_user_created(jsonb) to supabase_auth_admin;

-- 4. Профілі
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text not null unique check (username ~ '^[a-z0-9_]{3,20}$'),
  display_name text not null check (char_length(display_name) between 1 and 50),
  avatar_url text,
  created_at timestamptz not null default now()
);
alter table public.profiles enable row level security;

create policy "profiles_select_allowed" on public.profiles
  for select to authenticated using ((select public.is_allowed()));
create policy "profiles_update_own" on public.profiles
  for update to authenticated
  using (id = (select auth.uid()) and (select public.is_allowed()))
  with check (id = (select auth.uid()));
-- insert/delete політик немає: профіль створює лише тригер

-- обмежити, які колонки можна оновлювати
revoke update on public.profiles from authenticated, anon;
grant update (username, display_name, avatar_url) on public.profiles to authenticated;

-- 5. Тригер автостворення профілю
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
declare base text; candidate text; i int := 0;
begin
  base := left(regexp_replace(lower(split_part(new.email, '@', 1)), '[^a-z0-9_]', '', 'g'), 15);
  if char_length(base) < 3 then base := 'user'; end if;
  candidate := base;
  while exists (select 1 from public.profiles where username = candidate) loop
    i := i + 1; candidate := base || i::text;
  end loop;
  insert into public.profiles (id, username, display_name, avatar_url)
  values (
    new.id, candidate,
    left(coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', candidate), 50),
    coalesce(new.raw_user_meta_data ->> 'avatar_url', new.raw_user_meta_data ->> 'picture')
  );
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- 6. Storage: bucket avatars (public read, ≤512 KB, лише зображення)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 524288, array['image/webp', 'image/jpeg', 'image/png'])
on conflict (id) do nothing;

-- select (потрібен для remove/upsert), insert, update, delete — тільки своя папка і тільки allowed
create policy "avatars_select_own" on storage.objects for select to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "avatars_insert_own" on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text
              and (select public.is_allowed()));
create policy "avatars_update_own" on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text
         and (select public.is_allowed()));
create policy "avatars_delete_own" on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
```

Примітка: `supabase_auth_admin` за замовчуванням має `usage` на схемі `public`. Якщо hook падає з permission error, додати `grant usage on schema public to supabase_auth_admin;`.

## Файли

### Створити
| Файл | Призначення |
|---|---|
| `supabase/migrations/20261202000000_auth_profiles.sql` | міграція вище |
| `.env.example` | `NEXT_PUBLIC_SUPABASE_URL=`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=` (без значень) |
| `src/lib/supabase/env.ts` | читає й валідує дві env-змінні, кидає зрозумілу помилку |
| `src/lib/supabase/client.ts` | `createClient()` → `createBrowserClient(url, publishableKey)` |
| `src/lib/supabase/server.ts` | `import 'server-only'`; async `createClient()` → `createServerClient` з `await cookies()`, `getAll`/`setAll` (setAll у try/catch: у Server Components запис cookie неможливий, оновлення робить proxy) |
| `src/lib/supabase/proxy.ts` | `updateSession(request)`: `createServerClient` з cookie з request/response, `getClaims()`, редіректи (див. крок 4). Повертає response з оновленими cookie |
| `src/proxy.ts` | `export async function proxy(req) { return updateSession(req) }` + matcher, що виключає `_next/static`, `_next/image`, `favicon.ico`, файли зображень |
| `src/lib/auth/dal.ts` | `import 'server-only'`; `requireUser = cache(async () => …)`: `getClaims()` → немає → `redirect('/login')`; читає свій профіль з `profiles` → немає → `redirect('/auth/signout?error=not_allowed')`; повертає `{ id, email, profile }` |
| `src/lib/auth/redirect.ts` | чиста `safeNextPath(next: string \| null): string` (лише відносні шляхи, що починаються з `/`, не з `//` чи `/\`, інакше `/`) |
| `src/lib/auth/errors.ts` | чиста `authErrorMessage(code)` → український текст (`not_allowed`, `auth_failed`, невідомий → загальний) |
| `src/lib/profile/validation.ts` | чисті `normalizeUsername`, `validateProfileInput({ username, displayName })` → `{ ok, data } \| { ok:false, errors }` (ті самі правила, що й CHECK у БД: `^[a-z0-9_]{3,20}$`, display name 1–50 після trim) |
| `src/lib/profile/avatar.ts` | чисті `avatarObjectPath(userId, now)` → `${userId}/${now}.webp`; `isOwnAvatarUrl(url, userId, supabaseUrl)`; `storagePathFromPublicUrl(url)`; константа `AVATAR_COMPRESSION_OPTIONS = { maxSizeMB: 0.1, maxWidthOrHeight: 256, fileType: 'image/webp', useWebWorker: true }` |
| `src/lib/types/profile.ts` | тип `Profile` (без генерації `Database` типів: CLI не підключено) |
| `src/app/login/page.tsx` | серверна сторінка: заголовок + `<Suspense>` навколо `<LoginForm/>` |
| `src/app/login/login-form.tsx` | `'use client'`: `useSearchParams()` → показ `authErrorMessage(error)`; кнопка «Увійти через Google» → `signInWithOAuth({ provider: 'google', options: { redirectTo: \`${location.origin}/auth/callback?next=${encodeURIComponent(next)}\`, queryParams: { prompt: 'select_account' } } })` |
| `src/app/auth/callback/route.ts` | `GET`: обробка `error` → `/login?error=not_allowed`; `code` → `exchangeCodeForSession`; помилка → `/login?error=auth_failed`; `rpc('is_allowed')` false → `signOut()` + `/login?error=not_allowed`; інакше `redirect(origin + safeNextPath(next))` |
| `src/app/auth/signout/route.ts` | `POST` (форма в хедері) і `GET` (примусовий вихід з DAL): `signOut()` → 303 на `/login` (з `?error=` якщо передано, пропускати лише відомі коди) |
| `src/app/(app)/layout.tsx` | оболонка: статичний `<header>` з назвою «kyo-collector» + `<Suspense fallback={<HeaderUserSkeleton/>}><HeaderUser/></Suspense>`; `<main>{children}</main>` |
| `src/app/(app)/header-user.tsx` | серверний компонент: `requireUser()` → `<Avatar/>`, ім'я, посилання «Налаштування», форма `POST /auth/signout` з кнопкою «Вийти» |
| `src/app/(app)/page.tsx` | тимчасова головна: у `<Suspense>` — «Привіт, {display_name}» + посилання на `/settings` |
| `src/app/(app)/settings/page.tsx` | `<Suspense>` → серверний компонент читає `requireUser()` і рендерить `<ProfileForm profile/>` та `<AvatarUploader profile/>` |
| `src/app/(app)/settings/actions.ts` | `'use server'`: `updateProfile(prevState, formData)`: `requireUser()`, `validateProfileInput`, `update profiles … where id = user.id`; код `23505` → «Цей username вже зайнятий»; `revalidatePath('/', 'layout')`. `updateAvatarUrl(url)`: `isOwnAvatarUrl` інакше помилка, update, revalidate |
| `src/app/(app)/settings/profile-form.tsx` | `'use client'`, `useActionState(updateProfile)`, поля «Ім'я» і «Username», помилки під полями, кнопка «Зберегти» (disabled під час pending) |
| `src/app/(app)/settings/avatar-uploader.tsx` | `'use client'`: `<input type=file accept="image/*">` → `imageCompression(file, AVATAR_COMPRESSION_OPTIONS)` → `supabase.storage.from('avatars').upload(avatarObjectPath(uid, Date.now()), blob, { contentType: 'image/webp', upsert: false })` → `getPublicUrl` → `updateAvatarUrl(url)` → якщо старий аватар був у нашому bucket, `remove([oldPath])` → `router.refresh()`. Стани: «Завантаження…», помилка |
| `src/components/avatar.tsx` | `next/image` (кругла), fallback — ініціали на нейтральному фоні, якщо `avatar_url` null |
| `vitest.config.ts` | `environment: 'node'`, alias `@` → `src` (через `vite-tsconfig-paths` або `resolve.alias`) |
| `src/**/*.test.ts` | тести поруч з чистими функціями (див. «Перевірка») |

### Змінити
| Файл | Зміна |
|---|---|
| `package.json` | deps: `@supabase/supabase-js`, `@supabase/ssr`, `browser-image-compression`, `server-only`; devDeps: `vitest`; script `"test": "vitest run"` |
| `next.config.ts` | додати `images.remotePatterns`: `https://lh3.googleusercontent.com/**` та `https://jjkwcfnszbroztphaaqi.supabase.co/storage/v1/object/public/avatars/**`. Інші опції не чіпати |
| `src/app/layout.tsx` | `lang="uk"`, `metadata` = `{ title: 'kyo-collector', description: 'Трекер колекції K-pop фотокарток' }` |
| `src/app/page.tsx` | **видалити**: його замінює `src/app/(app)/page.tsx` (два `page.tsx` для `/` конфліктують) |

## Кроки реалізації
1. [x] Звірити з Context7 API `@supabase/ssr` (шаблон `updateSession`, сигнатура `setAll`, `getClaims`) і `browser-image-compression` (опції). У Next-доках перечитати `03-file-conventions/proxy.md` і `02-guides/authentication-with-cache-components.md`.
2. [x] Встановити пакети, додати `test`-скрипт, `vitest.config.ts`, `.env.example`.
3. [x] Написати міграцію `supabase/migrations/20261202000000_auth_profiles.sql`. **Зупинитися й попросити користувача виконати ручні кроки 1–4** (нижче), бо без них логін не запрацює.
4. [x] `src/lib/supabase/{env,client,server,proxy}.ts` + `src/proxy.ts`. Логіка `updateSession`:
   - нічого не вставляти між `createServerClient` і `getClaims()`;
   - публічні шляхи: `/login`, `/auth/*`;
   - немає claims і шлях не публічний → redirect на `/login?next=<pathname+search>`;
   - є claims і шлях `/login` → redirect на `/`;
   - при редіректі копіювати cookie з `supabaseResponse` у redirect-response, щоб не втратити оновлену сесію.
5. [x] Чисті утиліти `redirect.ts`, `errors.ts`, `validation.ts`, `avatar.ts` + їхні тести (TDD-friendly, тести запускаються без Supabase).
6. [x] `/login` (page + login-form), `/auth/callback`, `/auth/signout`.
7. [x] DAL `requireUser()`, `Avatar`, `(app)/layout.tsx` з `HeaderUser` у Suspense, тимчасова `(app)/page.tsx`. Видалити `src/app/page.tsx`. Оновити `layout.tsx`.
8. [x] `/settings`: `actions.ts`, `profile-form.tsx`, `avatar-uploader.tsx`. Оновити `next.config.ts` (remotePatterns).
9. [x] `npm run lint`, `npm run test`, `npm run build`. Збірка має пройти без помилок «cookies() outside Suspense».
10. Ручна перевірка в браузері (нижче).

Стиль: нейтральний і мінімальний (Tailwind: `zinc`-палітра, без декорацій). Справжній дизайн буде на етапі 7. Усі тексти інтерфейсу українською.

## Ручні кроки користувача (Supabase Dashboard, проєкт `jjkwcfnszbroztphaaqi`)
1. **SQL Editor** → New query → вставити весь вміст `supabase/migrations/20261202000000_auth_profiles.sql` → Run. Помилок бути не повинно.
2. **SQL Editor** → додати свої email (малими літерами):
   ```sql
   insert into public.allowed_emails (email) values ('me@gmail.com'), ('friend@gmail.com');
   ```
3. **Authentication → Hooks** → «Before User Created» → увімкнути, тип *Postgres*, schema `public`, функція `hook_before_user_created` → Save.
4. **Authentication → URL Configuration**:
   - Site URL: `http://localhost:3000`;
   - Redirect URLs: `http://localhost:3000/**`. Пізніше, на етапі 8, додати `https://<vercel-домен>/**` і змінити Site URL на продакшн-домен.
5. (Перевірити) **Authentication → Providers → Google** увімкнено. Redirect URI в Google Cloud = `https://jjkwcfnszbroztphaaqi.supabase.co/auth/v1/callback`.

## Як перевірити

### Unit-тести (Vitest, `npm run test`)
- `safeNextPath`: `null` → `/`; `/settings` → `/settings`; `/settings?x=1` зберігається; `//evil.com`, `/\evil.com`, `https://evil.com`, `javascript:…` → `/`.
- `authErrorMessage`: `not_allowed` → текст про відсутність доступу; `auth_failed`; невідомий/порожній код → загальне повідомлення або `null`.
- `normalizeUsername` / `validateProfileInput`: trim + lowercase; відхиляє `<3` і `>20` символів, кирилицю, пробіли, дефіс; display name: порожній після trim → помилка, 51 символ → помилка; валідний ввід → `ok: true` з нормалізованими даними.
- `avatarObjectPath`: формат `${uid}/${ts}.webp`. `isOwnAvatarUrl`: свій public URL → true; чужий uid, інший bucket, Google URL, інший домен → false. `storagePathFromPublicUrl`: витягує `uid/123.webp` або `null` для Google URL.

### Перевірка RLS у SQL Editor (після міграції)
```sql
begin;
set local role authenticated;
set local request.jwt.claims = '{"sub":"<чужий-або-випадковий-uuid>","email":"stranger@gmail.com","role":"authenticated"}';
select public.is_allowed();               -- false
select count(*) from public.profiles;     -- 0
rollback;
```
Те саме з дозволеним email і своїм `sub`: `is_allowed()` = true, профілі видно; `update profiles set display_name='x' where id <> '<свій uid>'` оновлює 0 рядків; `update profiles set created_at = now()` → permission denied.

### Браузер (`npm run dev`, http://localhost:3000)
1. Відкрити `/` без сесії → редірект на `/login?next=%2F`. `/settings` → `/login?next=%2Fsettings`.
2. «Увійти через Google» дозволеним акаунтом → повернення на `/`. У хедері аватар Google, ім'я, «Вийти». У Table Editor → `profiles` з'явився рядок з username з email-префікса.
3. `/settings`: змінити ім'я та username → «Збережено», хедер оновився. Username іншого користувача (або завідомо зайнятий) → «Цей username вже зайнятий». Невалідний (`Ab c`) → помилка під полем.
4. Завантажити фото на кілька МБ → у Storage → `avatars/<uid>/<ts>.webp` розміром ≤100 КБ. Аватар у хедері й на сторінці налаштувань оновився. Повторне завантаження видаляє попередній файл.
5. «Вийти» → `/login`; `/settings` знову редіректить на логін.
6. Вхід Google-акаунтом, якого **немає** в `allowed_emails` → повернення на `/login` з повідомленням «Цей email не має доступу». В Authentication → Users цього акаунта **немає** (спрацював hook).
7. Видалити свій email з `allowed_emails` під час активної сесії → оновити сторінку → примусовий вихід, `/login` з повідомленням про відсутність доступу. Повернути email.
8. `npm run build` проходить; у консолі браузера немає помилок `next/image` (remotePatterns).

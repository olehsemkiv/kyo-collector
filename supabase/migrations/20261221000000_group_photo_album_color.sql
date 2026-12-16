-- Етап 23 (фідбек №6): фото гурту (groups.photo_path) і колір шматка діаграми з обкладинки (albums.cover_color).
-- Виконується вручну в SQL Editor ДО пушу. Ідемпотентна. Сумісна зі старим кодом:
-- лише нові nullable-колонки, check-и, тригери й column grants; нічого не видаляє.

-- ============ 1. Фото гурту ============
alter table public.groups add column if not exists photo_path text;

alter table public.groups drop constraint if exists groups_photo_path_check;
alter table public.groups add constraint groups_photo_path_check check (photo_path is null or photo_path ~
  '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(webp|jpg)$');

create unique index if not exists groups_photo_path_key on public.groups (photo_path);

-- Спільна функція check_catalog_image_path (…09) для таблиці, що не albums, читає new.photo_path
-- (гілка else), тож для groups працює без змін: новий шлях має лежати в папці того, хто його ставить.
drop trigger if exists groups_check_photo_path on public.groups;
create trigger groups_check_photo_path before insert or update of photo_path on public.groups
  for each row execute function public.check_catalog_image_path();

-- Фото гурту ставить лише автор (RLS groups_update_own); insert не розширюємо: фото — окремим update.
grant update (photo_path) on public.groups to authenticated;

-- ============ 2. Колір шматка альбому ============
alter table public.albums add column if not exists cover_color text;

alter table public.albums drop constraint if exists albums_cover_color_check;
alter table public.albums add constraint albums_cover_color_check
  check (cover_color is null or cover_color ~ '^#[0-9a-f]{6}$');

-- Страховка для старого коду: прибирання обкладинки (cover_path = null) скидає колір. Замінити обкладинку з тим
-- самим hex-кольором теж можна (нова обкладинка завжди пишеться разом із cover_color), тому на зміну шляху
-- тригер не реагує: у Postgres не відрізнити «колір не передано» від «передано той самий». Новий код пише
-- cover_color явно в кожному update обкладинки. У короткому вікні між міграцією й деплоєм старий «Замінити»
-- лишить старий колір — наступна заміна/бекфіл його виправить (колір лише для діаграми).
create or replace function public.albums_cover_color_reset()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  if new.cover_path is null then
    new.cover_color := null;
  end if;
  return new;
end $$;
revoke execute on function public.albums_cover_color_reset() from public, anon, authenticated;

drop trigger if exists albums_cover_color_reset on public.albums;
create trigger albums_cover_color_reset before update of cover_path on public.albums
  for each row execute function public.albums_cover_color_reset();

-- Колір ставиться разом з обкладинкою окремим update; insert не розширюємо.
grant update (cover_color) on public.albums to authenticated;

notify pgrst, 'reload schema';

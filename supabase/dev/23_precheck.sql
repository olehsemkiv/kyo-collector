-- Етап 23: знімок «до» перед міграцією 20261221000000_group_photo_album_color.sql. Лише select.
-- Запускати по одному запиту; після міграції повторити (кількості мають збігтися).

-- 1. Колонок ще немає (очікування: 0 рядків)
select table_name, column_name from information_schema.columns
 where table_schema = 'public'
   and ((table_name = 'groups' and column_name = 'photo_path') or (table_name = 'albums' and column_name = 'cover_color'));

-- 2. Кількості
select (select count(*) from public.groups) as groups_all,
       (select count(*) from public.groups where kind = 'group') as groups_group,
       (select count(*) from public.albums) as albums_all,
       (select count(*) from public.albums where cover_path is not null) as albums_with_cover;

-- 3. Права (очікування: false до міграції; колонок нема — запит про колонку впаде, тоді це теж «до»)
select has_table_privilege('authenticated', 'public.groups', 'TRUNCATE') as groups_truncate,
       has_table_privilege('anon', 'public.groups', 'SELECT') as groups_anon_select,
       has_table_privilege('authenticated', 'public.albums', 'TRUNCATE') as albums_truncate;

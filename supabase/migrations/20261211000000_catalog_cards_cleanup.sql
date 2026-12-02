-- Етап C1b: прибирання після деплою C1. Ідемпотентна.
-- Застосовувати ЛИШЕ після того, як код C1 задеплоєно на прод і перевірено (інакше старий getCard,
-- що читає cards.quantity/note, і старі RPC create_card/update_card впадуть).
-- Після цієї міграції файл 20261210000000_catalog_cards.sql НЕ запускати повторно: він відновив би прокладки.
--
-- Перед запуском перевірте, що жоден view не залежить від цих колонок (має бути 0 рядків):
--   select * from information_schema.view_column_usage
--    where table_schema = 'public' and table_name = 'cards' and column_name in ('quantity', 'note');
-- Якщо залежність є, drop column відмовить (без cascade) — і це правильно.

drop function if exists public.update_card(uuid, uuid, uuid, uuid, text, text, smallint, text, uuid[]);
drop function if exists public.create_card(uuid, uuid, uuid, text, text, smallint, text, uuid[]);

-- Права на колонки (column grants) зникають разом із колонкою; CHECK-обмеження колонок теж.
alter table public.cards drop column if exists quantity;
alter table public.cards drop column if exists note;

notify pgrst, 'reload schema';

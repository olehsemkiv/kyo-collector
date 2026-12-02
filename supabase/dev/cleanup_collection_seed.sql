-- DEV ONLY. Видаляє seed-картки (caption починається з '[seed] ') одного користувача; card_tags і власні записи
-- колекції видаляються каскадом.
-- Замініть REPLACE_ME на свій username.
-- Захист cards_delete_guard (kyo:card_in_use) блокує видалення картки, якщо її має хтось інший (а в SQL Editor
-- auth.uid() = null, тож рахуються ВСІ записи). Тому спершу видаляємо записи колекції [seed]-карток усіх користувачів.
-- Seed-картки, які друг додав собі в колекцію, видаляються разом з ними (це тестові дані).
with owner as (
  select id from public.profiles where username = 'REPLACE_ME'
), seed_cards as (
  select c.id from public.cards c
  where c.owner_id = (select id from owner) and c.caption like '[seed] %'
), del_items as (
  delete from public.collection_items where card_id in (select id from seed_cards)
  returning card_id
)
select (select count(*) from del_items) as items_deleted;

delete from public.cards
where owner_id = (select id from public.profiles where username = 'REPLACE_ME')
  and caption like '[seed] %'
returning id;

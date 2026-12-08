-- Етап 20: знімок «до» перед міграцією 20261217000000_unit_cards.sql. Лише select.
-- Запускати в SQL Editor по одному запиту; результати зберегти й порівняти з тими самими запитами «після».

-- 1. Таблиці й констрейнт ще не існують (очікування: null / 0 рядків)
select to_regclass('public.card_members') as card_members;
select conname from pg_constraint where conrelid = 'public.cards'::regclass and conname = 'cards_id_group_key';

-- 2. Кількості
select count(*) as cards_all, count(member_id) as with_member, count(*) - count(member_id) as without_member
from public.cards;
select status, count(*) as n, sum(quantity) as copies from public.collection_items group by status order by status;
select (select count(*) from public.catalog_cards) as catalog_cards,
       (select count(*) from public.collection_cards) as collection_cards;

-- 3. Контрольні суми (мають збігтися після міграції)
select 'collection_member_stats' as v, count(*) as n, md5(coalesce(string_agg(x::text, '|' order by x::text), '')) as h
  from public.collection_member_stats x
union all
select 'collection_album_stats', count(*), md5(coalesce(string_agg(x::text, '|' order by x::text), ''))
  from public.collection_album_stats x
union all
select 'collection_facets', count(*), md5(coalesce(string_agg(x::text, '|' order by x::text), ''))
  from public.collection_facets x
union all
select 'catalog_facets', count(*), md5(coalesce(string_agg(x::text, '|' order by x::text), ''))
  from public.catalog_facets x
union all
select 'profile_card_counts', count(*), md5(coalesce(string_agg(x::text, '|' order by x::text), ''))
  from public.profile_card_counts x;

-- 4. Перевантаження RPC (очікування: по 1)
select proname, count(*) as overloads from pg_proc
 where pronamespace = 'public'::regnamespace and proname in ('create_catalog_card', 'update_catalog_card')
 group by proname order by proname;

-- Етап K: перевірки ПЕРЕД міграцією 20261214000000_album_year_from_date.sql.
-- Лише select, нічого не змінює. Запускати в SQL Editor по одному запиту.
-- Запит 2 також використовується як знімок агрегатів «до» і «після».

-- 1. Скільки альбомів втратять рік
select
  count(*)                                                    as albums_total,
  count(*) filter (where release_date is not null)            as dated,
  count(*) filter (where year is not null and release_date is null) as year_only,
  count(*) filter (where year is null and release_date is null)     as no_year
from public.albums;

-- 2. Знімок агрегатів (до і після, один рядок)
-- Після міграції: albums_with_year = albums_dated, year_only = 0, решта без змін.
select
  (select count(*) from public.albums)                                          as albums_total,
  (select count(*) from public.albums where release_date is not null)           as albums_dated,
  (select count(*) from public.albums where year is not null)                   as albums_with_year,
  (select count(*) from public.albums where year is not null and release_date is null) as year_only,
  (select count(*) from public.cards where album_id is not null)                as cards_with_album,
  (select count(*) from public.collection_items)                                as collection_items,
  (select coalesce(sum(cards), 0)  from public.collection_album_stats)          as stats_cards,
  (select coalesce(sum(copies), 0) from public.collection_album_stats)          as stats_copies,
  (select count(*) from public.collection_facets where kind = 'album')          as coll_album_facets,
  (select count(*) from public.catalog_facets where kind = 'album')             as cat_album_facets,
  (select count(*) from public.template_sections where album_id is not null)    as sections_with_album;

-- 3. Які саме альбоми втратять рік (можна дописати дати до міграції)
select a.id, g.name as group_name, a.title, a.year,
       (select count(*) from public.cards c where c.album_id = a.id) as cards
from public.albums a join public.groups g on g.id = a.group_id
where a.year is not null and a.release_date is null
order by g.name, a.year, a.title;

-- 4. Конфлікти унікальності після стирання року (має бути 0 рядків)
select group_id, lower(title) as title, count(*)
from public.albums
group by group_id, lower(title), extract(year from release_date)
having count(*) > 1;

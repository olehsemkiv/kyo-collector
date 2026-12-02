-- Етап 4: view колекції (фільтри/сортування/пагінація) і view фасетів (які групи/учасниці/альбоми є в колекції власника).
-- Виконується вручну в SQL Editor. Ідемпотентна.
-- security_invoker: RLS і гранти базових таблиць діють з правами викликача (PG15+).
-- Колація "uk-x-icu" (ICU, детермінована) дає алфавітне сортування кирилиці й латиниці без поділу на регістри.
-- Якщо змінюється набір/порядок колонок існуючого view: спершу drop view if exists ... ;

create or replace view public.collection_cards
with (security_invoker = true) as
select
  c.id,
  c.owner_id,
  c.group_id,
  c.member_id,
  c.album_id,
  c.caption collate "uk-x-icu" as caption,
  c.image_path,
  c.quantity,
  c.created_at,
  g.name collate "uk-x-icu" as group_name,
  m.name collate "uk-x-icu" as member_name,
  array(select ct.tag_id from public.card_tags ct where ct.card_id = c.id) as tag_ids
from public.cards c
join public.groups g on g.id = c.group_id
left join public.members m on m.id = c.member_id;

comment on view public.collection_cards is 'Етап 4: колекція (security_invoker, лише читання)';

-- Фасети: різні групи / учасниці / альбоми, які є в картках власника.
-- kind: 'group' | 'member' | 'album'; group_id = група елемента; year лише для альбомів.
create or replace view public.collection_facets
with (security_invoker = true) as
select c.owner_id, 'group'::text as kind, c.group_id,
       g.id as item_id, (g.name collate "uk-x-icu")::text as name, null::smallint as year
from public.cards c
join public.groups g on g.id = c.group_id
union
select c.owner_id, 'member'::text, c.group_id,
       m.id, (m.name collate "uk-x-icu")::text, null::smallint
from public.cards c
join public.members m on m.id = c.member_id
union
select c.owner_id, 'album'::text, c.group_id,
       a.id, (a.title collate "uk-x-icu")::text, a.year
from public.cards c
join public.albums a on a.id = c.album_id;

comment on view public.collection_facets is 'Етап 4: фасети фільтрів колекції (security_invoker, лише читання)';

-- Права: нічого автоматично; лише SELECT для authenticated, нічого для anon.
revoke all on public.collection_cards from public, anon, authenticated;
grant select on public.collection_cards to authenticated;
revoke all on public.collection_facets from public, anon, authenticated;
grant select on public.collection_facets to authenticated;

notify pgrst, 'reload schema';

-- Етап 5: агрегати статистики колекції. Виконується вручну в SQL Editor. Ідемпотентна.
-- security_invoker: RLS і гранти базових таблиць діють з правами викликача (PG15+).
-- GROUP BY за PK (g.id, a.id, m.id) дозволяє вибирати name/title/year (функціональна залежність).
-- Якщо змінюється набір/порядок колонок існуючого view: спершу drop view if exists ... ;

create or replace view public.collection_album_stats
with (security_invoker = true) as
select
  c.owner_id,
  c.group_id,
  (g.name collate "uk-x-icu")::text  as group_name,
  c.album_id,                                   -- null = без альбому
  (a.title collate "uk-x-icu")::text as album_title,
  a.year                             as album_year,
  count(*)::int                      as cards,
  sum(c.quantity)::int               as copies
from public.cards c
join public.groups g      on g.id = c.group_id
left join public.albums a on a.id = c.album_id
group by c.owner_id, c.group_id, g.id, c.album_id, a.id;

comment on view public.collection_album_stats is 'Етап 5: картки/копії за альбомами на власника і групу (security_invoker, лише читання)';

create or replace view public.collection_member_stats
with (security_invoker = true) as
select
  c.owner_id,
  c.group_id,
  c.member_id,                                  -- null = групова картка
  (m.name collate "uk-x-icu")::text  as member_name,
  count(*)::int                      as cards,
  sum(c.quantity)::int               as copies
from public.cards c
left join public.members m on m.id = c.member_id
group by c.owner_id, c.group_id, c.member_id, m.id;

comment on view public.collection_member_stats is 'Етап 5: картки/копії за учасницями на власника і групу (security_invoker, лише читання)';

-- Права: нічого автоматично; лише SELECT для authenticated, нічого для anon/public.
revoke all on public.collection_album_stats  from public, anon, authenticated;
grant select on public.collection_album_stats  to authenticated;
revoke all on public.collection_member_stats from public, anon, authenticated;
grant select on public.collection_member_stats to authenticated;

notify pgrst, 'reload schema';

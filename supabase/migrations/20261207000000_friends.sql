-- Етап 6: список користувачів з кількістю карток для бокової панелі. Виконується вручну в SQL Editor. Ідемпотентна.
-- security_invoker: RLS profiles/cards (is_allowed()) і гранти діють з правами викликача (PG15+).
-- left join: користувачі без карток теж у списку (cards = 0, copies = 0).
-- group by p.id (PK) дозволяє вибирати username/display_name/avatar_url (функціональна залежність).
-- Якщо змінюється набір/порядок колонок: спершу drop view if exists public.profile_card_counts;

create or replace view public.profile_card_counts
with (security_invoker = true) as
select
  p.id,
  p.username,
  p.display_name,
  p.avatar_url,
  count(c.id)::int                    as cards,
  coalesce(sum(c.quantity), 0)::int   as copies
from public.profiles p
left join public.cards c on c.owner_id = p.id
group by p.id;

comment on view public.profile_card_counts is 'Етап 6: користувачі з кількістю карток/копій для бокової панелі (security_invoker, лише читання)';

-- Права: нічого автоматично; лише SELECT для authenticated, нічого для anon/public.
revoke all on public.profile_card_counts from public, anon, authenticated;
grant select on public.profile_card_counts to authenticated;

notify pgrst, 'reload schema';

-- Фідбек №1, п. 8: назва альбому під карткою в колекції.
-- Додаємо album_title В КІНЕЦЬ view (create or replace дозволяє лише дописувати колонки).
-- Ідемпотентна.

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
  array(select ct.tag_id from public.card_tags ct where ct.card_id = c.id) as tag_ids,
  a.title collate "uk-x-icu" as album_title
from public.cards c
join public.groups g on g.id = c.group_id
left join public.members m on m.id = c.member_id
left join public.albums a on a.id = c.album_id;

revoke all on public.collection_cards from public, anon, authenticated;
grant select on public.collection_cards to authenticated;

notify pgrst, 'reload schema';

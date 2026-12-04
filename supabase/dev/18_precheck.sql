-- Етап 18: перевірки ПЕРЕД міграцією 20261216000000_profile_rework.sql.
-- Лише select, нічого не змінює. Запускати в SQL Editor по одному запиту.

-- 1. Знімок «до»: скільки зірочок у кого
select user_id, count(*) as featured
from public.collection_items
where featured_at is not null
group by 1
order by 1;

-- 2. Рядки, з яких зірочку ЗНІМУТЬ (rn > 4) — показати користувачу до застосування
select r.user_id, r.card_id, c.caption, r.featured_at, r.rn
from (
  select user_id, card_id, featured_at,
         row_number() over (partition by user_id order by featured_at desc, card_id desc) as rn
  from public.collection_items
  where featured_at is not null
) r
join public.cards c on c.id = r.card_id
where r.rn > 4
order by r.user_id, r.rn;

-- 3. Поточні права на profiles
select
  has_column_privilege('authenticated', 'public.profiles', 'avatar_url', 'UPDATE')       as avatar_update,
  has_table_privilege('authenticated', 'public.profiles', 'TRUNCATE')                    as truncate_auth,
  has_table_privilege('anon', 'public.profiles', 'SELECT')                               as anon_select;

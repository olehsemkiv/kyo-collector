-- DEV ONLY. Видаляє seed-картки (caption починається з '[seed] ') одного користувача; card_tags видаляються каскадом.
-- Замініть REPLACE_ME на свій username.
delete from public.cards
where owner_id = (select id from public.profiles where username = 'REPLACE_ME')
  and caption like '[seed] %'
returning id;

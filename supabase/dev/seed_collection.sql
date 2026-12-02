-- DEV ONLY. Не міграція. Створює 120 seed-карток каталогу + записи колекції для одного користувача
-- (фіктивні шляхи фото, без файлів у Storage). Потребує міграції C1 (collection_items).
-- Статуси: кожна 10-та картка «shipping», кожна 15-та «wishlist» (кількість 1), решта «have».
-- Перед запуском замініть REPLACE_ME на свій username. Caption починається з '[seed] ' (за цим працює cleanup).
do $$
declare
  v_owner uuid := (select id from public.profiles where username = 'REPLACE_ME');
  v_group uuid; v_member uuid; v_album uuid; v_card uuid;
  v_qty int; v_status text;
  v_names text[] := array['Winter POB','айдол','Ёлка','apple','Banana','Зима','ʼЯблуко','Fansign','бонус','Zeta'];
  i int;
begin
  if v_owner is null then raise exception 'profile not found'; end if;
  if not exists (select 1 from public.groups) then raise exception 'catalog is empty'; end if;
  for i in 1..120 loop
    select id into v_group from public.groups order by random() limit 1;
    v_member := null; v_album := null;
    if random() > 0.2 then
      select id into v_member from public.members where group_id = v_group order by random() limit 1;
    end if;
    if random() > 0.3 then
      select id into v_album from public.albums where group_id = v_group order by random() limit 1;
    end if;
    v_qty := case when random() < 0.2 then 2 + floor(random() * 3)::int else 1 end;
    v_status := case when i % 15 = 0 then 'wishlist' when i % 10 = 0 then 'shipping' else 'have' end;
    if v_status = 'wishlist' then v_qty := 1; end if;
    insert into public.cards (owner_id, group_id, member_id, album_id, caption, image_path, created_at)
    values (v_owner, v_group, v_member, v_album,
            '[seed] ' || v_names[1 + (i % array_length(v_names, 1))] || ' ' || i,
            v_owner::text || '/' || gen_random_uuid()::text || '.webp',
            now() - make_interval(mins => i))
    returning id into v_card;
    insert into public.collection_items (user_id, card_id, status, quantity, added_at)
    values (v_owner, v_card, v_status, v_qty, now() - make_interval(mins => i));
    insert into public.card_tags (card_id, tag_id)
      select v_card, t.id from public.tags t where random() < 0.3;
  end loop;
end $$;

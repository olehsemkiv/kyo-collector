-- Етап 24: динамічні темплейти. Темплейт зберігає ПРАВИЛО (гурт, учасниці, альбоми, теги з виключеннями),
-- а картки підбираються з каталогу при кожному перегляді.
-- Вручну в SQL Editor ОДНИМ запуском (одна транзакція). Ідемпотентна.
-- Сумісна зі старим кодом: нові колонки мають значення за замовчуванням (вставка title/description дає
-- 'manual'), save_template має ту саму сигнатуру, template_list має ті самі аргументи, а нові колонки
-- дописані в кінець. Динамічних темплейтів до деплою не існує. Порядок: dev/24_precheck.sql -> ця міграція ->
-- dev/24_report.sql -> деплой. Окремої міграції «прибирання» не потрібно.
--
-- Посилання правила на каталог (гурт, учасниці, альбоми, теги) СВІДОМО без FK («м'які»): каталожні FK
-- on delete restrict не дозволяють видалити сутність, на яку посилається картка, тож «висяче» id нічого
-- не розширює і не звужує. Цілісність при записі тримає тригер templates_rule_refs_biu, при читанні —
-- попередження в інтерфейсі.

-- ===== 1. Колонки =====
alter table public.templates add column if not exists kind text not null default 'manual';
alter table public.templates add column if not exists rule_group_id uuid;
alter table public.templates add column if not exists rule_member_ids uuid[] not null default '{}';
alter table public.templates add column if not exists rule_album_ids uuid[] not null default '{}';
alter table public.templates add column if not exists rule_album_none boolean not null default false;
alter table public.templates add column if not exists rule_exclude_album_ids uuid[] not null default '{}';
alter table public.templates add column if not exists rule_exclude_album_none boolean not null default false;
alter table public.templates add column if not exists rule_tag_ids uuid[] not null default '{}';
alter table public.templates add column if not exists rule_exclude_tag_ids uuid[] not null default '{}';

comment on column public.templates.kind is 'Етап 24: manual (розділи й картки вручну) або dynamic (правило rule_*)';
comment on column public.templates.rule_member_ids is 'Етап 24: порожньо = усі учасниці; інакше одиночна або юніт з будь-якою з них';
comment on column public.templates.rule_album_ids is 'Етап 24: режим «Лише вибрані» (разом із rule_album_none); виключає rule_exclude_album_*';
comment on column public.templates.rule_exclude_album_ids is 'Етап 24: режим «Усі альбоми, крім…»';
comment on column public.templates.rule_tag_ids is 'Етап 24: будь-який із цих тегів; порожньо = без обмеження';
comment on column public.templates.rule_exclude_tag_ids is 'Етап 24: картка з будь-яким із цих тегів не входить (сильніше за включення)';

-- ===== 2. Check-обмеження (ліміти 50/100/20 дзеркалять TEMPLATE_RULE_LIMITS у src/lib/templates/rule.ts) =====
alter table public.templates drop constraint if exists templates_kind_check;
alter table public.templates add constraint templates_kind_check check (kind in ('manual', 'dynamic'));

alter table public.templates drop constraint if exists templates_rule_shape_check;
alter table public.templates add constraint templates_rule_shape_check check (
  (kind <> 'manual' or (
    rule_group_id is null
    and rule_member_ids = '{}' and rule_album_ids = '{}' and rule_exclude_album_ids = '{}'
    and rule_tag_ids = '{}' and rule_exclude_tag_ids = '{}'
    and not rule_album_none and not rule_exclude_album_none))
  and (kind <> 'dynamic' or rule_group_id is not null));

alter table public.templates drop constraint if exists templates_rule_albums_check;
alter table public.templates add constraint templates_rule_albums_check check (
  not ((cardinality(rule_album_ids) > 0 or rule_album_none)
       and (cardinality(rule_exclude_album_ids) > 0 or rule_exclude_album_none)));

alter table public.templates drop constraint if exists templates_rule_tags_check;
alter table public.templates add constraint templates_rule_tags_check check (
  not (rule_tag_ids && rule_exclude_tag_ids));

alter table public.templates drop constraint if exists templates_rule_sizes_check;
alter table public.templates add constraint templates_rule_sizes_check check (
  cardinality(rule_member_ids) <= 50
  and cardinality(rule_album_ids) <= 100 and cardinality(rule_exclude_album_ids) <= 100
  and cardinality(rule_tag_ids) <= 20 and cardinality(rule_exclude_tag_ids) <= 20);

alter table public.templates drop constraint if exists templates_rule_nulls_check;
alter table public.templates add constraint templates_rule_nulls_check check (
  array_position(rule_member_ids, null::uuid) is null
  and array_position(rule_album_ids, null::uuid) is null
  and array_position(rule_exclude_album_ids, null::uuid) is null
  and array_position(rule_tag_ids, null::uuid) is null
  and array_position(rule_exclude_tag_ids, null::uuid) is null);

-- ===== 3. Тригери =====
-- 3.1 Перевірка посилань і нормалізація масивів (прибрати дублікати, відсортувати).
create or replace function public.templates_rule_refs()
returns trigger language plpgsql security invoker set search_path = '' as $$
declare v_kind text;
begin
  if new.kind <> 'dynamic' then
    return new;
  end if;
  new.rule_member_ids       := array(select distinct x from unnest(new.rule_member_ids) x order by 1);
  new.rule_album_ids        := array(select distinct x from unnest(new.rule_album_ids) x order by 1);
  new.rule_exclude_album_ids := array(select distinct x from unnest(new.rule_exclude_album_ids) x order by 1);
  new.rule_tag_ids          := array(select distinct x from unnest(new.rule_tag_ids) x order by 1);
  new.rule_exclude_tag_ids  := array(select distinct x from unnest(new.rule_exclude_tag_ids) x order by 1);

  select g.kind into v_kind from public.groups g where g.id = new.rule_group_id;
  if not found then
    raise exception 'kyo:template_rule_bad_ref' using errcode = '23503';
  end if;
  if v_kind = 'solo' and cardinality(new.rule_member_ids) > 0 then
    raise exception 'kyo:template_rule_solo_members' using errcode = '23514';
  end if;
  if (select count(*) from public.members m
       where m.id = any(new.rule_member_ids) and m.group_id = new.rule_group_id)
     <> cardinality(new.rule_member_ids) then
    raise exception 'kyo:template_rule_bad_ref' using errcode = '23503';
  end if;
  if (select count(*) from public.albums a
       where a.id = any(new.rule_album_ids) and a.group_id = new.rule_group_id)
     <> cardinality(new.rule_album_ids) then
    raise exception 'kyo:template_rule_bad_ref' using errcode = '23503';
  end if;
  if (select count(*) from public.albums a
       where a.id = any(new.rule_exclude_album_ids) and a.group_id = new.rule_group_id)
     <> cardinality(new.rule_exclude_album_ids) then
    raise exception 'kyo:template_rule_bad_ref' using errcode = '23503';
  end if;
  if (select count(*) from public.tags t where t.id = any(new.rule_tag_ids))
     <> cardinality(new.rule_tag_ids) then
    raise exception 'kyo:template_rule_bad_ref' using errcode = '23503';
  end if;
  if (select count(*) from public.tags t where t.id = any(new.rule_exclude_tag_ids))
     <> cardinality(new.rule_exclude_tag_ids) then
    raise exception 'kyo:template_rule_bad_ref' using errcode = '23503';
  end if;
  return new;
end $$;
revoke execute on function public.templates_rule_refs() from public, anon, authenticated;

drop trigger if exists templates_rule_refs_biu on public.templates;
create trigger templates_rule_refs_biu
  before insert or update of kind, rule_group_id, rule_member_ids, rule_album_ids, rule_album_none,
    rule_exclude_album_ids, rule_exclude_album_none, rule_tag_ids, rule_exclude_tag_ids
  on public.templates
  for each row execute function public.templates_rule_refs();

-- 3.2 manual -> dynamic заборонено; dynamic -> manual («Заморозити») дозволено.
create or replace function public.templates_kind_guard()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  if old.kind = 'manual' and new.kind = 'dynamic' then
    raise exception 'kyo:template_kind_change' using errcode = '23514';
  end if;
  return new;
end $$;
revoke execute on function public.templates_kind_guard() from public, anon, authenticated;

drop trigger if exists templates_kind_guard_bu on public.templates;
create trigger templates_kind_guard_bu before update of kind on public.templates
  for each row execute function public.templates_kind_guard();

-- 3.3 Динамічний темплейт не має збережених розділів (а отже й карток).
create or replace function public.template_sections_kind_guard()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  if exists (select 1 from public.templates t where t.id = new.template_id and t.kind = 'dynamic') then
    raise exception 'kyo:template_dynamic_sections' using errcode = '23514';
  end if;
  return new;
end $$;
revoke execute on function public.template_sections_kind_guard() from public, anon, authenticated;

drop trigger if exists template_sections_kind_guard_bi on public.template_sections;
create trigger template_sections_kind_guard_bi before insert on public.template_sections
  for each row execute function public.template_sections_kind_guard();

-- ===== 4. Права (до наявних column grants ДОДАЄМО; revoke all на таблицю не повторюємо) =====
grant insert (kind, rule_group_id, rule_member_ids, rule_album_ids, rule_album_none,
              rule_exclude_album_ids, rule_exclude_album_none, rule_tag_ids, rule_exclude_tag_ids)
  on public.templates to authenticated;
grant update (kind, rule_group_id, rule_member_ids, rule_album_ids, rule_album_none,
              rule_exclude_album_ids, rule_exclude_album_none, rule_tag_ids, rule_exclude_tag_ids)
  on public.templates to authenticated;

-- ===== 5. Підбір карток: ядро =====
-- {} / false = «без обмеження». NULL-безпечно: для картки без альбому c.album_id = any(...) дає null,
-- тому виключення альбомів записано через c.album_id is null or not (...).
create or replace function public.template_rule_match(
  p_group_id uuid, p_member_ids uuid[], p_album_ids uuid[], p_album_none boolean,
  p_exclude_album_ids uuid[], p_exclude_album_none boolean, p_tag_ids uuid[], p_exclude_tag_ids uuid[]
) returns setof uuid language sql stable security invoker set search_path = '' as $$
  select c.id from public.cards c
   where c.group_id = p_group_id
     -- учасниці: {} = усі (разом із «Уся група»); інакше одиночна АБО юніт із будь-якою з них
     and (cardinality(coalesce(p_member_ids, '{}'::uuid[])) = 0
          or c.member_id = any(p_member_ids)
          or exists (select 1 from public.card_members cm
                      where cm.card_id = c.id and cm.member_id = any(p_member_ids)))
     -- альбоми, «Лише вибрані»
     and ((cardinality(coalesce(p_album_ids, '{}'::uuid[])) = 0 and not coalesce(p_album_none, false))
          or c.album_id = any(p_album_ids)
          or (coalesce(p_album_none, false) and c.album_id is null))
     -- альбоми, «крім»
     and (c.album_id is null or not (c.album_id = any(coalesce(p_exclude_album_ids, '{}'::uuid[]))))
     and not (coalesce(p_exclude_album_none, false) and c.album_id is null)
     -- теги: будь-який із включених; жодного з виключених (виключення сильніше)
     and (cardinality(coalesce(p_tag_ids, '{}'::uuid[])) = 0
          or exists (select 1 from public.card_tags ct
                      where ct.card_id = c.id and ct.tag_id = any(p_tag_ids)))
     and not exists (select 1 from public.card_tags ct
                      where ct.card_id = c.id and ct.tag_id = any(coalesce(p_exclude_tag_ids, '{}'::uuid[])))
$$;
revoke execute on function public.template_rule_match(uuid, uuid[], uuid[], boolean, uuid[], boolean, uuid[], uuid[])
  from public, anon;
grant execute on function public.template_rule_match(uuid, uuid[], uuid[], boolean, uuid[], boolean, uuid[], uuid[])
  to authenticated;

-- ===== 6. RPC: картки за правилом зі статусом колекції p_owner =====
-- Та сама форма, що й template_items, без section_id/position, + дані альбому й matched_total
-- (скільки карток підходить усього — до обрізання p_limit). Порядок: новіші альбоми, «Інше» в кінці.
drop function if exists public.template_rule_items(uuid, uuid, uuid[], uuid[], boolean, uuid[], boolean, uuid[], uuid[], int);
create function public.template_rule_items(
  p_owner uuid, p_group_id uuid, p_member_ids uuid[], p_album_ids uuid[], p_album_none boolean,
  p_exclude_album_ids uuid[], p_exclude_album_none boolean, p_tag_ids uuid[], p_exclude_tag_ids uuid[],
  p_limit int default 1000
) returns table (
  card_id uuid, caption text, image_path text,
  group_id uuid, group_name text, group_kind text, member_id uuid, member_name text,
  album_id uuid, album_title text, status text,
  member_ids uuid[], member_names text,
  album_year smallint, album_release_date date, album_cover_path text,
  matched_total int
) language sql stable security invoker set search_path = '' as $$
  select c.id, c.caption, c.image_path,
         c.group_id, g.name, g.kind, c.member_id, m.name,
         c.album_id, a.title, ci.status,
         cmem.ids, cmem.names,
         a.year, a.release_date, a.cover_path,
         (count(*) over ())::int
    from public.cards c
    join public.groups g on g.id = c.group_id
    left join public.members m on m.id = c.member_id
    left join public.albums a on a.id = c.album_id
    left join public.collection_items ci on ci.card_id = c.id and ci.user_id = p_owner
    left join lateral (
      select
        coalesce(array_agg(u.id order by u.name collate "uk-x-icu", u.id), '{}'::uuid[]) as ids,
        string_agg(u.name, ', ' order by u.name collate "uk-x-icu", u.id) as names
      from (
        select m2.id, m2.name from public.members m2 where m2.id = c.member_id
        union all
        select m3.id, m3.name from public.card_members cm
          join public.members m3 on m3.id = cm.member_id where cm.card_id = c.id
      ) u
    ) cmem on true
   where c.id in (select * from public.template_rule_match(
           p_group_id, p_member_ids, p_album_ids, p_album_none,
           p_exclude_album_ids, p_exclude_album_none, p_tag_ids, p_exclude_tag_ids))
   order by (c.album_id is null), a.year desc nulls last, a.release_date desc nulls last,
            a.title collate "uk-x-icu", a.id, c.created_at desc, c.id
   limit least(greatest(coalesce(p_limit, 1000), 1), 1000)
$$;
revoke execute on function public.template_rule_items(uuid, uuid, uuid[], uuid[], boolean, uuid[], boolean, uuid[], uuid[], int)
  from public, anon;
grant execute on function public.template_rule_items(uuid, uuid, uuid[], uuid[], boolean, uuid[], boolean, uuid[], uuid[], int)
  to authenticated;

-- ===== 7. RPC: збереження динамічного темплейту =====
-- p_id = null -> новий. Перевірку посилань і нормалізацію робить тригер templates_rule_refs_biu.
create or replace function public.save_dynamic_template(
  p_id uuid, p_title text, p_description text, p_group_id uuid, p_member_ids uuid[],
  p_album_ids uuid[], p_album_none boolean, p_exclude_album_ids uuid[], p_exclude_album_none boolean,
  p_tag_ids uuid[], p_exclude_tag_ids uuid[]
) returns uuid language plpgsql security invoker set search_path = '' as $$
declare v_id uuid; v_n bigint;
begin
  if p_group_id is null then
    raise exception 'kyo:template_rule_bad_ref' using errcode = '23503';
  end if;
  if p_id is null then
    insert into public.templates (title, description, kind, rule_group_id, rule_member_ids,
        rule_album_ids, rule_album_none, rule_exclude_album_ids, rule_exclude_album_none,
        rule_tag_ids, rule_exclude_tag_ids)
    values (p_title, p_description, 'dynamic', p_group_id, coalesce(p_member_ids, '{}'::uuid[]),
        coalesce(p_album_ids, '{}'::uuid[]), coalesce(p_album_none, false),
        coalesce(p_exclude_album_ids, '{}'::uuid[]), coalesce(p_exclude_album_none, false),
        coalesce(p_tag_ids, '{}'::uuid[]), coalesce(p_exclude_tag_ids, '{}'::uuid[]))
    returning id into v_id;
  else
    update public.templates
       set title = p_title, description = p_description, rule_group_id = p_group_id,
           rule_member_ids = coalesce(p_member_ids, '{}'::uuid[]),
           rule_album_ids = coalesce(p_album_ids, '{}'::uuid[]),
           rule_album_none = coalesce(p_album_none, false),
           rule_exclude_album_ids = coalesce(p_exclude_album_ids, '{}'::uuid[]),
           rule_exclude_album_none = coalesce(p_exclude_album_none, false),
           rule_tag_ids = coalesce(p_tag_ids, '{}'::uuid[]),
           rule_exclude_tag_ids = coalesce(p_exclude_tag_ids, '{}'::uuid[])
     where id = p_id and kind = 'dynamic'
     returning id into v_id;                               -- не автор або звичайний: 0 рядків
    if v_id is null then
      -- звичайний темплейт: як у save_template, не «не знайдено»
      if exists (select 1 from public.templates t where t.id = p_id and t.kind = 'manual') then
        raise exception 'kyo:template_kind_mismatch' using errcode = '23514';
      end if;
      raise exception 'kyo:template_not_found' using errcode = '42501';
    end if;
  end if;
  select count(*) into v_n
    from public.templates t,
         lateral public.template_rule_match(t.rule_group_id, t.rule_member_ids, t.rule_album_ids,
           t.rule_album_none, t.rule_exclude_album_ids, t.rule_exclude_album_none,
           t.rule_tag_ids, t.rule_exclude_tag_ids)
   where t.id = v_id;
  if v_n > 1000 then raise exception 'kyo:template_too_big' using errcode = '23514'; end if;
  return v_id;
end $$;
revoke execute on function public.save_dynamic_template(uuid, text, text, uuid, uuid[], uuid[], boolean, uuid[], boolean, uuid[], uuid[])
  from public, anon;
grant execute on function public.save_dynamic_template(uuid, text, text, uuid, uuid[], uuid[], boolean, uuid[], boolean, uuid[], uuid[])
  to authenticated;

-- ===== 8. save_template: лише для звичайних (сигнатура та сама) =====
create or replace function public.save_template(
  p_id uuid, p_title text, p_description text, p_sections jsonb
) returns uuid language plpgsql security invoker set search_path = '' as $$
declare v_id uuid; v_sec jsonb; v_pos bigint; v_sec_id uuid; v_total int;
begin
  if jsonb_typeof(p_sections) is distinct from 'array' then
    raise exception 'kyo:template_bad_payload' using errcode = '23514';
  end if;
  -- Ранні перевірки до будь-яких змін (зрозумілі kyo:-повідомлення замість сирих помилок constraints).
  if jsonb_array_length(p_sections) > 50 then
    raise exception 'kyo:template_too_big' using errcode = '23514';
  end if;
  for v_sec in select e.value from jsonb_array_elements(p_sections) e loop
    if jsonb_typeof(v_sec) is distinct from 'object'
       or jsonb_typeof(v_sec -> 'card_ids') is distinct from 'array' then
      raise exception 'kyo:template_bad_payload' using errcode = '23514';
    end if;
    if jsonb_array_length(v_sec -> 'card_ids') > 100 then
      raise exception 'kyo:template_too_big' using errcode = '23514';
    end if;
  end loop;
  if p_id is null then
    insert into public.templates (title, description) values (p_title, p_description) returning id into v_id;
  else
    update public.templates set title = p_title, description = p_description
     where id = p_id and kind = 'manual' returning id into v_id;   -- не автор: RLS дає 0 рядків
    if v_id is null then
      -- динамічний темплейт автора: не перезаписуємо мовчки
      if exists (select 1 from public.templates t
                  where t.id = p_id and t.kind = 'dynamic' and t.created_by = (select auth.uid())) then
        raise exception 'kyo:template_kind_mismatch' using errcode = '23514';
      end if;
      raise exception 'kyo:template_not_found' using errcode = '42501';
    end if;
    delete from public.template_sections where template_id = v_id;   -- картки — каскадом; saves не чіпаються
  end if;
  for v_sec, v_pos in select e.value, e.ordinality from jsonb_array_elements(p_sections) with ordinality e loop
    insert into public.template_sections (template_id, title, position, album_id)
    values (v_id, v_sec ->> 'title', v_pos, nullif(v_sec ->> 'album_id', '')::uuid)
    returning id into v_sec_id;
    insert into public.template_cards (template_id, section_id, card_id, position)
    select v_id, v_sec_id, (c.value #>> '{}')::uuid, c.ordinality
      from jsonb_array_elements(v_sec -> 'card_ids') with ordinality c;
  end loop;
  select count(*) into v_total from public.template_cards where template_id = v_id;
  if v_total > 1000 then raise exception 'kyo:template_too_big' using errcode = '23514'; end if;
  return v_id;
end $$;
revoke execute on function public.save_template(uuid, text, text, jsonb) from public, anon;
grant execute on function public.save_template(uuid, text, text, jsonb) to authenticated;

-- ===== 9. RPC: «Заморозити» (dynamic -> manual) =====
-- p_sections — те саме, що в save_template (будує сервер із template_rule_items).
-- Усе в одній транзакції: якщо save_template відмовить, тип не змінюється.
create or replace function public.freeze_template(p_id uuid, p_sections jsonb)
returns uuid language plpgsql security invoker set search_path = '' as $$
declare v_id uuid; v_title text; v_description text;
begin
  update public.templates
     set kind = 'manual', rule_group_id = null,
         rule_member_ids = '{}', rule_album_ids = '{}', rule_exclude_album_ids = '{}',
         rule_tag_ids = '{}', rule_exclude_tag_ids = '{}',
         rule_album_none = false, rule_exclude_album_none = false
   where id = p_id and kind = 'dynamic'
   returning id, title, description into v_id, v_title, v_description;
  if v_id is null then raise exception 'kyo:template_not_found' using errcode = '42501'; end if;
  return public.save_template(v_id, v_title, v_description, p_sections);
end $$;
revoke execute on function public.freeze_template(uuid, jsonb) from public, anon;
grant execute on function public.freeze_template(uuid, jsonb) to authenticated;

-- ===== 10. template_list: + kind, rule_group_id, rule_group_name, rule_missing (у кінці) =====
-- Для dynamic: total/have/shipping, sections і cover_paths рахуються через template_rule_match.
drop function if exists public.template_list(uuid, text, uuid);
create function public.template_list(p_owner uuid, p_scope text, p_template_id uuid default null)
returns table (
  id uuid, title text, description text, created_by uuid, created_at timestamptz, updated_at timestamptz,
  author_username text, author_display_name text, author_avatar_url text,
  sections int, total int, have int, shipping int,
  cover_paths text[],
  owner_saved_at timestamptz,
  saves_count int,
  viewer_is_author boolean,
  viewer_saved boolean,
  kind text, rule_group_id uuid, rule_group_name text, rule_missing boolean
) language plpgsql stable security invoker set search_path = '' as $$
#variable_conflict use_column
begin
  if p_scope is null or p_scope not in ('mine', 'all') then
    raise exception 'kyo:template_bad_scope' using errcode = '23514';
  end if;
  return query
  select
    t.id, t.title, t.description, t.created_by, t.created_at, t.updated_at,
    p.username, p.display_name, p.avatar_url,
    case when t.kind = 'dynamic' then coalesce(dsec.n, 0)
         else (select count(*) from public.template_sections s where s.template_id = t.id)::int end,
    pr.total::int, pr.have::int, pr.shipping::int,
    coalesce(case when t.kind = 'dynamic' then dcv.paths else cv.paths end, '{}'::text[]),
    os.added_at,
    (select count(*) from public.template_saves x where x.template_id = t.id)::int,
    t.created_by = (select auth.uid()),
    exists (select 1 from public.template_saves v
             where v.template_id = t.id and v.user_id = (select auth.uid())),
    t.kind,
    t.rule_group_id,
    (select g.name from public.groups g where g.id = t.rule_group_id),
    (t.kind = 'dynamic' and not exists (select 1 from public.groups g2 where g2.id = t.rule_group_id))
  from public.templates t
  join public.profiles p on p.id = t.created_by
  left join public.template_saves os on os.template_id = t.id and os.user_id = p_owner
  left join lateral (
    select count(*) as total,
           count(*) filter (where ci.status = 'have') as have,
           count(*) filter (where ci.status = 'shipping') as shipping
      from (
        select tc.card_id as cid from public.template_cards tc
         where t.kind = 'manual' and tc.template_id = t.id
        union all
        select mm as cid from public.template_rule_match(
          t.rule_group_id, t.rule_member_ids, t.rule_album_ids, t.rule_album_none,
          t.rule_exclude_album_ids, t.rule_exclude_album_none, t.rule_tag_ids, t.rule_exclude_tag_ids) mm
         where t.kind = 'dynamic'
      ) x
      left join public.collection_items ci on ci.card_id = x.cid and ci.user_id = p_owner
  ) pr on true
  left join lateral (
    select array_agg(q.image_path order by q.sp, q.cp) as paths
      from (select c.image_path, s.position as sp, tc.position as cp
              from public.template_cards tc
              join public.template_sections s on s.id = tc.section_id
              join public.cards c on c.id = tc.card_id
             where t.kind = 'manual' and tc.template_id = t.id
             order by s.position, tc.position
             limit 4) q
  ) cv on true
  left join lateral (
    select (count(distinct dc.album_id) + case when bool_or(dc.album_id is null) then 1 else 0 end)::int as n
      from public.cards dc
     where t.kind = 'dynamic' and dc.id in (select * from public.template_rule_match(
       t.rule_group_id, t.rule_member_ids, t.rule_album_ids, t.rule_album_none,
       t.rule_exclude_album_ids, t.rule_exclude_album_none, t.rule_tag_ids, t.rule_exclude_tag_ids))
  ) dsec on true
  left join lateral (
    select array_agg(q2.image_path order by q2.rn) as paths
      from (select c2.image_path,
                   row_number() over (order by (c2.album_id is null), a2.year desc nulls last,
                                      a2.release_date desc nulls last, a2.title collate "uk-x-icu", a2.id,
                                      c2.created_at desc, c2.id) as rn
              from public.cards c2
              left join public.albums a2 on a2.id = c2.album_id
             where t.kind = 'dynamic' and c2.id in (select * from public.template_rule_match(
               t.rule_group_id, t.rule_member_ids, t.rule_album_ids, t.rule_album_none,
               t.rule_exclude_album_ids, t.rule_exclude_album_none, t.rule_tag_ids, t.rule_exclude_tag_ids))
           ) q2
     where q2.rn <= 4
  ) dcv on true
  where (p_scope = 'all' or t.created_by = p_owner or os.user_id is not null)
    and (p_template_id is null or t.id = p_template_id)
  order by
    case when p_scope = 'mine' then coalesce(os.added_at, t.created_at) else t.updated_at end desc,
    t.id desc;
end $$;
revoke execute on function public.template_list(uuid, text, uuid) from public, anon;
grant execute on function public.template_list(uuid, text, uuid) to authenticated;

notify pgrst, 'reload schema';

-- Відкат (не комітити): повернути save_template і template_list за 20261213000000_templates.sql (drop function
--   public.template_list(uuid, text, uuid) перед create); drop function public.freeze_template(uuid, jsonb),
--   public.save_dynamic_template(uuid, text, text, uuid, uuid[], uuid[], boolean, uuid[], boolean, uuid[], uuid[]),
--   public.template_rule_items(uuid, uuid, uuid[], uuid[], boolean, uuid[], boolean, uuid[], uuid[], int),
--   public.template_rule_match(uuid, uuid[], uuid[], boolean, uuid[], boolean, uuid[], uuid[]);
--   drop trigger templates_rule_refs_biu / templates_kind_guard_bu on public.templates, template_sections_kind_guard_bi
--   on public.template_sections; drop function public.templates_rule_refs(), public.templates_kind_guard(),
--   public.template_sections_kind_guard(); alter table public.templates drop column kind, drop column rule_group_id,
--   drop column rule_member_ids, ... (усі rule_*; dynamic-темплейти спершу видалити).

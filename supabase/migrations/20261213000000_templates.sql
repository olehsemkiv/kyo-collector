-- Етап F (фідбек №1, п. 10): темплейти — набори розділів із картками каталогу; «додати до моїх».
-- Вручну в SQL Editor одним запуском. Ідемпотентна. Лише нові об'єкти, тож сумісна зі старим кодом:
-- спершу міграція, потім деплой. Створює все для F1 і F2 (save_template потрібна редактору).

-- ===== 1. Таблиці =====
create table if not exists public.templates (
  id          uuid primary key default gen_random_uuid(),
  title       text not null,
  description text,
  created_by  uuid not null default auth.uid(),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint templates_created_by_fkey foreign key (created_by) references public.profiles(id) on delete cascade,
  constraint templates_title_check check (title = btrim(title) and char_length(title) between 1 and 100),
  constraint templates_description_check check (description is null or char_length(description) between 1 and 500)
);
create index if not exists templates_created_by_idx on public.templates (created_by);
create index if not exists templates_updated_idx    on public.templates (updated_at desc, id desc);

create table if not exists public.template_sections (
  id          uuid primary key default gen_random_uuid(),
  template_id uuid not null,
  title       text not null,
  position    smallint not null,
  album_id    uuid,
  created_at  timestamptz not null default now(),
  constraint template_sections_template_fkey foreign key (template_id) references public.templates(id) on delete cascade,
  constraint template_sections_album_fkey    foreign key (album_id)    references public.albums(id)    on delete set null,
  constraint template_sections_title_check    check (title = btrim(title) and char_length(title) between 1 and 100),
  constraint template_sections_position_check check (position between 1 and 50),
  constraint template_sections_position_key   unique (template_id, position),
  constraint template_sections_id_template_key unique (id, template_id)
);
create index if not exists template_sections_album_id_idx on public.template_sections (album_id);

create table if not exists public.template_cards (
  template_id uuid not null,
  section_id  uuid not null,
  card_id     uuid not null,
  position    smallint not null,
  constraint template_cards_pkey primary key (section_id, card_id),
  constraint template_cards_section_fkey foreign key (section_id, template_id)
    references public.template_sections(id, template_id) on delete cascade,
  constraint template_cards_card_fkey foreign key (card_id) references public.cards(id) on delete cascade,
  constraint template_cards_position_check check (position between 1 and 100),
  constraint template_cards_position_key unique (section_id, position),
  constraint template_cards_template_card_key unique (template_id, card_id)
);
create index if not exists template_cards_card_id_idx on public.template_cards (card_id);

-- «Додати до моїх»: чужі темплейти в моєму списку. Автор свого рядка не має (див. RLS insert).
create table if not exists public.template_saves (
  user_id     uuid not null default auth.uid(),
  template_id uuid not null,
  added_at    timestamptz not null default now(),
  constraint template_saves_pkey primary key (user_id, template_id),
  constraint template_saves_user_fkey     foreign key (user_id)     references public.profiles(id)  on delete cascade,
  constraint template_saves_template_fkey foreign key (template_id) references public.templates(id) on delete cascade
);
create index if not exists template_saves_template_id_idx on public.template_saves (template_id);

drop trigger if exists templates_set_updated_at on public.templates;
create trigger templates_set_updated_at before update on public.templates
  for each row execute function public.set_updated_at();

-- ===== 2. RLS: читають усі з білого списку =====
alter table public.templates         enable row level security;
alter table public.template_sections enable row level security;
alter table public.template_cards    enable row level security;
alter table public.template_saves    enable row level security;

drop policy if exists "templates_select_allowed" on public.templates;
create policy "templates_select_allowed" on public.templates
  for select to authenticated using ((select public.is_allowed()));

drop policy if exists "templates_insert_own" on public.templates;
create policy "templates_insert_own" on public.templates
  for insert to authenticated
  with check (created_by = (select auth.uid()) and (select public.is_allowed()));

drop policy if exists "templates_update_own" on public.templates;
create policy "templates_update_own" on public.templates
  for update to authenticated
  using (created_by = (select auth.uid()) and (select public.is_allowed()))
  with check (created_by = (select auth.uid()) and (select public.is_allowed()));

drop policy if exists "templates_delete_own" on public.templates;
create policy "templates_delete_own" on public.templates
  for delete to authenticated
  using (created_by = (select auth.uid()) and (select public.is_allowed()));

drop policy if exists "template_sections_select_allowed" on public.template_sections;
create policy "template_sections_select_allowed" on public.template_sections
  for select to authenticated using ((select public.is_allowed()));

drop policy if exists "template_sections_insert_author" on public.template_sections;
create policy "template_sections_insert_author" on public.template_sections
  for insert to authenticated
  with check ((select public.is_allowed()) and exists (
    select 1 from public.templates t
     where t.id = template_id and t.created_by = (select auth.uid())));

drop policy if exists "template_sections_delete_author" on public.template_sections;
create policy "template_sections_delete_author" on public.template_sections
  for delete to authenticated
  using ((select public.is_allowed()) and exists (
    select 1 from public.templates t
     where t.id = template_id and t.created_by = (select auth.uid())));

drop policy if exists "template_cards_select_allowed" on public.template_cards;
create policy "template_cards_select_allowed" on public.template_cards
  for select to authenticated using ((select public.is_allowed()));

drop policy if exists "template_cards_insert_author" on public.template_cards;
create policy "template_cards_insert_author" on public.template_cards
  for insert to authenticated
  with check ((select public.is_allowed()) and exists (
    select 1 from public.templates t
     where t.id = template_id and t.created_by = (select auth.uid())));

drop policy if exists "template_cards_delete_author" on public.template_cards;
create policy "template_cards_delete_author" on public.template_cards
  for delete to authenticated
  using ((select public.is_allowed()) and exists (
    select 1 from public.templates t
     where t.id = template_id and t.created_by = (select auth.uid())));

drop policy if exists "template_saves_select_allowed" on public.template_saves;
create policy "template_saves_select_allowed" on public.template_saves
  for select to authenticated using ((select public.is_allowed()));

-- свій темплейт додати до «моїх» не можна (він і так мій)
drop policy if exists "template_saves_insert_own" on public.template_saves;
create policy "template_saves_insert_own" on public.template_saves
  for insert to authenticated
  with check (
    user_id = (select auth.uid()) and (select public.is_allowed())
    and exists (select 1 from public.templates t
                 where t.id = template_id and t.created_by <> (select auth.uid())));

drop policy if exists "template_saves_delete_own" on public.template_saves;
create policy "template_saves_delete_own" on public.template_saves
  for delete to authenticated
  using (user_id = (select auth.uid()) and (select public.is_allowed()));

-- ===== 3. Права (нічого автоматично; revoke all прибирає TRUNCATE/REFERENCES/TRIGGER) =====
revoke all on public.templates, public.template_sections, public.template_cards, public.template_saves
  from anon, authenticated;
grant select, delete on public.templates to authenticated;
grant insert (title, description) on public.templates to authenticated;   -- created_by = default auth.uid()
grant update (title, description) on public.templates to authenticated;
grant select, delete on public.template_sections to authenticated;
grant insert (template_id, title, position, album_id) on public.template_sections to authenticated;
grant select, delete on public.template_cards to authenticated;
grant insert (template_id, section_id, card_id, position) on public.template_cards to authenticated;
grant select, delete on public.template_saves to authenticated;
grant insert (template_id) on public.template_saves to authenticated;     -- user_id = default auth.uid()
-- update на розділи/картки/saves не видаємо: save_template замінює розділи повністю, saves лише insert/delete.

-- ===== 4. RPC: збереження (security invoker: RLS і column grants викликача діють усередині) =====
-- p_sections: jsonb-масив [{ "title": text, "album_id": uuid|null, "card_ids": [uuid, …] }, …]
-- p_id = null -> новий темплейт. Повертає id.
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
     where id = p_id returning id into v_id;              -- не автор: RLS дає 0 рядків
    if v_id is null then raise exception 'kyo:template_not_found' using errcode = '42501'; end if;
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

-- ===== 5. RPC читання =====
-- Список темплейтів. p_scope: 'mine' — створені p_owner або додані ним; 'all' — усі.
-- Прогрес — колекції p_owner. viewer_* — для кнопок того, хто дивиться (auth.uid()).
-- p_template_id (необов'язково) — повернути лише цей темплейт.
-- Увага: зміна `returns table` у майбутньому потребує `drop function` перед `create or replace`.
create or replace function public.template_list(p_owner uuid, p_scope text, p_template_id uuid default null)
returns table (
  id uuid, title text, description text, created_by uuid, created_at timestamptz, updated_at timestamptz,
  author_username text, author_display_name text, author_avatar_url text,
  sections int, total int, have int, shipping int,
  cover_paths text[],
  owner_saved_at timestamptz,
  saves_count int,
  viewer_is_author boolean,
  viewer_saved boolean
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
    (select count(*) from public.template_sections s where s.template_id = t.id)::int,
    pr.total::int, pr.have::int, pr.shipping::int,
    coalesce(cv.paths, '{}'::text[]),
    os.added_at,
    (select count(*) from public.template_saves x where x.template_id = t.id)::int,
    t.created_by = (select auth.uid()),
    exists (select 1 from public.template_saves v
             where v.template_id = t.id and v.user_id = (select auth.uid()))
  from public.templates t
  join public.profiles p on p.id = t.created_by
  left join public.template_saves os on os.template_id = t.id and os.user_id = p_owner
  left join lateral (
    select count(*) as total,
           count(*) filter (where ci.status = 'have') as have,
           count(*) filter (where ci.status = 'shipping') as shipping
      from public.template_cards tc
      left join public.collection_items ci on ci.card_id = tc.card_id and ci.user_id = p_owner
     where tc.template_id = t.id
  ) pr on true
  left join lateral (
    select array_agg(q.image_path order by q.sp, q.cp) as paths
      from (select c.image_path, s.position as sp, tc.position as cp
              from public.template_cards tc
              join public.template_sections s on s.id = tc.section_id
              join public.cards c on c.id = tc.card_id
             where tc.template_id = t.id
             order by s.position, tc.position
             limit 4) q
  ) cv on true
  where (p_scope = 'all' or t.created_by = p_owner or os.user_id is not null)
    and (p_template_id is null or t.id = p_template_id)
  order by
    case when p_scope = 'mine' then coalesce(os.added_at, t.created_at) else t.updated_at end desc,
    t.id desc;
end $$;
revoke execute on function public.template_list(uuid, text, uuid) from public, anon;
grant execute on function public.template_list(uuid, text, uuid) to authenticated;

-- Зміна `returns table` у майбутньому потребує `drop function` перед `create`.
-- Перегляд: картки темплейту зі статусом у колекції p_owner (картки без запису: status = null).
create or replace function public.template_items(p_template_id uuid, p_owner uuid)
returns table (
  section_id uuid, "position" smallint, card_id uuid, caption text, image_path text,
  group_id uuid, group_name text, group_kind text, member_id uuid, member_name text,
  album_id uuid, album_title text, status text
) language sql stable security invoker set search_path = '' as $$
  select tc.section_id, tc.position, tc.card_id, c.caption, c.image_path,
         c.group_id, g.name, g.kind, c.member_id, m.name,
         c.album_id, a.title, ci.status
    from public.template_cards tc
    join public.template_sections s on s.id = tc.section_id
    join public.cards c on c.id = tc.card_id
    join public.groups g on g.id = c.group_id
    left join public.members m on m.id = c.member_id
    left join public.albums a on a.id = c.album_id
    left join public.collection_items ci on ci.card_id = tc.card_id and ci.user_id = p_owner
   where tc.template_id = p_template_id
   order by s.position, tc.position
$$;
revoke execute on function public.template_items(uuid, uuid) from public, anon;
grant execute on function public.template_items(uuid, uuid) to authenticated;

notify pgrst, 'reload schema';

-- Відкат (не комітити): drop function public.template_items(uuid, uuid), public.template_list(uuid, text, uuid),
--   public.save_template(uuid, text, text, jsonb); drop table public.template_saves, public.template_cards,
--   public.template_sections, public.templates;

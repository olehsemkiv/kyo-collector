-- Етап K (фідбек №2, п. 10): рік альбому береться з release_date.
-- Застосовувати цілим скриптом (одна транзакція SQL Editor), щоб між revoke і grant не було вікна без прав.
-- Виконується вручну в SQL Editor ДО пушу нового коду. Ідемпотентна.
-- Сумісна зі старим кодом (він ще надсилає year) і з новим (year не надсилає).
-- Колонку year не дропаємо: на неї спираються view і запити читання.

-- ============ 1. Захист від конфліктів унікальності ============
-- Після стирання року два альбоми з однаковою назвою без дати в одному гурті
-- порушили б albums_group_title_year_key (nulls not distinct).
do $$
declare v_conflicts text;
begin
  select string_agg(group_id::text || ' / ' || title, '; ')
    into v_conflicts
  from (
    select group_id, lower(title) as title
    from public.albums
    group by group_id, lower(title), extract(year from release_date)
    having count(*) > 1
  ) c;
  if v_conflicts is not null then
    raise exception 'kyo:album_year_conflict: %', v_conflicts;
  end if;
end $$;

-- ============ 2. Тригер: year = рік release_date ============
create or replace function public.albums_year_from_date()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.year := extract(year from new.release_date)::smallint;
  return new;
end $$;
revoke execute on function public.albums_year_from_date() from public, anon, authenticated;

drop trigger if exists albums_year_from_date_biu on public.albums;
create trigger albums_year_from_date_biu before insert or update of year, release_date on public.albums
  for each row execute function public.albums_year_from_date();

-- ============ 3. Дані: рік без дати стираємо ============
update public.albums
   set year = extract(year from release_date)::smallint
 where year is distinct from extract(year from release_date)::smallint;

-- ============ 4. Інваріант ============
alter table public.albums drop constraint if exists albums_release_date_check;
alter table public.albums drop constraint if exists albums_year_from_date_check;
alter table public.albums add constraint albums_year_from_date_check
  check (year is not distinct from extract(year from release_date)::smallint);

-- ============ 5. Права (явно, без TRUNCATE) ============
-- year лишається в grant-ах, поки старий код на проді його надсилає;
-- прибирає міграція 20261215000000_album_year_grants_cleanup.sql після деплою.
revoke all on public.albums from anon, authenticated;
grant select, delete on public.albums to authenticated;
grant insert (group_id, title, year, release_date) on public.albums to authenticated;
grant update (title, year, release_date, cover_path) on public.albums to authenticated;

comment on column public.albums.year is 'Обчислюється тригером з release_date; клієнт не задає';
notify pgrst, 'reload schema';

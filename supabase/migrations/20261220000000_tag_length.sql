-- Фідбек №4 (етап 21): ліміт довжини назви тегу 30 -> 60 символів.
-- Вручну в SQL Editor одним запуском. Ідемпотентна. Нових таблиць немає, права (grant/revoke) не чіпаються.
-- Сумісна і зі старим, і з новим кодом. Порядок: ця міграція -> деплой
-- (новий код дозволяє 31-60 символів; без міграції БД відхилить їх помилкою 23514).

begin;

-- Старий check на tags.name був inline без імені: шукаємо всі check-и з char_length(name) і знімаємо.
do $$
declare
  c record;
begin
  for c in
    select conname
    from pg_constraint
    where conrelid = 'public.tags'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%char_length(name)%'
  loop
    execute format('alter table public.tags drop constraint %I', c.conname);
  end loop;
end
$$;

alter table public.tags drop constraint if exists tags_name_check;
alter table public.tags add constraint tags_name_check
  check (name = btrim(name) and char_length(name) between 1 and 60);

commit;

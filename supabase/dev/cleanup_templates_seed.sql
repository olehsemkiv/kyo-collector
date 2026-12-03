-- DEV ONLY. Прибирає seed темплейтів (seed_templates.sql). Чіпає лише темплейти з назвою '[seed] %';
-- розділи, картки темплейтів і template_saves видаляються каскадом. Картки каталогу не чіпаються.
do $$
declare v_deleted int;
begin
  delete from public.templates where title like '[seed] %';
  get diagnostics v_deleted = row_count;
  raise notice 'видалено seed-темплейтів: %', v_deleted;
end $$;

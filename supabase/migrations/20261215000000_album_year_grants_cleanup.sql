-- Етап K, прибирання: застосувати ПІСЛЯ деплою нового коду (він не надсилає year).
-- Застосовувати цілим скриптом (одна транзакція SQL Editor), щоб між revoke і grant не було вікна без прав.
-- Лише права; ідемпотентна. Тригер усе одно перезаписує year, тож це захист у глибину.

revoke all on public.albums from anon, authenticated;
grant select, delete on public.albums to authenticated;
grant insert (group_id, title, release_date) on public.albums to authenticated;
grant update (title, release_date, cover_path) on public.albums to authenticated;

notify pgrst, 'reload schema';

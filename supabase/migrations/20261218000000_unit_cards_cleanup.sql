-- Етап 20: прибирання ПІСЛЯ деплою коду юніт-карток. Ідемпотентна.
-- Застосовувати лише після того, як новий код (завжди передає p_member_ids, навіть '{}') задеплоєно й перевірено:
-- старий код викликає сигнатури без p_member_ids.

drop function if exists public.create_catalog_card(uuid, uuid, uuid, text, text, uuid[], text, smallint, text);
drop function if exists public.update_catalog_card(uuid, uuid, uuid, uuid, text, text, uuid[]);

notify pgrst, 'reload schema';

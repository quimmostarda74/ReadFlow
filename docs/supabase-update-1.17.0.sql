-- =====================================================================
-- ReadFlow 1.17: as notificações apagam-se sozinhas passados 10 dias
-- Supabase > SQL Editor > New query > cola TUDO > Run. É seguro voltar a correr. Precisa de já teres corrido o da 1.14.
-- É OPCIONAL: a app já esconde e apaga as notificações com mais de 10 dias sempre que a abres. Isto faz o mesmo no servidor
-- sempre que chega uma notificação nova, e limpa já as que existem.
-- =====================================================================

create or replace function public.push_notification(p_to uuid, p_from uuid, p_name text, p_kind text, p_owner uuid, p_key text, p_comment uuid, p_snippet text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_to is null or p_to = p_from then return; end if;
  -- um Flow repetido (dar, tirar, dar) não gera notificações em cadeia: uma por dia
  if p_kind in ('flow', 'cflow') and exists (
       select 1 from public.notifications n
       where n.to_user = p_to and n.from_user = p_from and n.kind = p_kind and n.owner_id = p_owner and n.activity_key = p_key
         and coalesce(n.comment_id::text, '') = coalesce(p_comment::text, '') and n.created_at > now() - interval '1 day') then return; end if;
  insert into public.notifications (to_user, from_user, from_name, kind, owner_id, activity_key, comment_id, snippet)
  values (p_to, p_from, left(coalesce(p_name, ''), 40), p_kind, p_owner, p_key, p_comment, left(coalesce(p_snippet, ''), 140));
  delete from public.notifications where to_user = p_to and created_at < now() - interval '10 days';
end $$;
revoke execute on function public.push_notification(uuid, uuid, text, text, uuid, text, uuid, text) from public, anon, authenticated;

delete from public.notifications where created_at < now() - interval '10 days';
notify pgrst, 'reload schema';

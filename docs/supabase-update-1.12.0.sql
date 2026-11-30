-- =====================================================================
-- ReadFlow 1.12 (OPCIONAL): as capas das atividades também se veem quando o dono esconde todas as listas de livros
-- Supabase > SQL Editor > New query > cola TUDO > Run. É seguro voltar a correr. Não mexe em dados, contas nem no código de convite.
-- A versão 1.12 funciona sem isto. Só muda uma situação rara: alguém que mostra a atividade mas esconde todas as listas de livros;
-- sem este SQL, os amigos veem nessa atividade uma capa gerada em vez da imagem real.
-- =====================================================================
do $$
begin
  if to_regclass('public.covers') is not null and to_regprocedure('public.can_view_any(uuid, text[])') is not null then
    drop policy if exists covers_select on public.covers;
    create policy covers_select on public.covers for select to authenticated
      using (user_id = auth.uid() or public.can_view_any(user_id, array['reading','finished','favorites','recommendations','wantToRead','activity']));
  end if;
end $$;
notify pgrst, 'reload schema';

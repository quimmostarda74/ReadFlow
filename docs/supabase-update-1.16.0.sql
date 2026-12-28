-- =====================================================================
-- ReadFlow 1.16: os troféus dos desafios passam a poder aparecer nos perfis dos amigos
-- Supabase > SQL Editor > New query > cola TUDO > Run. É seguro voltar a correr.
-- Só acrescenta a secção «trophies» às que se podem partilhar. Não mexe em contas, perfis, partilhas existentes, capas nem no código de convite.
-- Sem isto, os desafios e os troféus funcionam na mesma no teu computador; só não aparecem aos amigos.
-- Depois, na app: Amigos > «Testar o servidor» deve dizer «Tudo ativo no servidor».
-- =====================================================================
do $$
declare c record;
begin
  for c in select conname from pg_constraint
           where conrelid = 'public.shared'::regclass and contype = 'c' and pg_get_constraintdef(oid) like '%section%' loop
    execute format('alter table public.shared drop constraint %I', c.conname);
  end loop;
  alter table public.shared add constraint shared_section_check
    check (section in ('bio','reading','finished','favorites','recommendations','wantToRead','trophies','achievements','activity','stats'));
end $$;
notify pgrst, 'reload schema';

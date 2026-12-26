-- =====================================================================
-- ReadFlow 1.14: respostas às Críticas Elaboradíssimas (sem limite apertado), @menções, Flows nos comentários e NOTIFICAÇÕES
-- Supabase > SQL Editor > New query > cola TUDO > Run. É seguro voltar a correr.
-- Precisa de já teres corrido o da 1.11 (cria os Flows e as Críticas). Não mexe em contas, perfis, partilhas, capas, cofre nem no código de convite.
-- Depois, na app: Amigos > «Testar o servidor» deve dizer «Tudo ativo no servidor».
-- =====================================================================

-- 1) Críticas: sem o limite de 600 (agora 20 000 caracteres só como proteção), com respostas, autor e menções ----------
do $$
declare c record;
begin
  for c in select conname from pg_constraint
           where conrelid = 'public.activity_comments'::regclass and contype = 'c' and pg_get_constraintdef(oid) like '%body%' loop
    execute format('alter table public.activity_comments drop constraint %I', c.conname);
  end loop;
  alter table public.activity_comments add constraint activity_comments_body_check check (char_length(body) between 1 and 20000);
end $$;
alter table public.activity_comments add column if not exists parent_id uuid references public.activity_comments(id) on delete cascade;
alter table public.activity_comments add column if not exists author_handle text not null default '' check (char_length(author_handle) <= 20);
alter table public.activity_comments add column if not exists mentions uuid[] not null default '{}' check (cardinality(mentions) <= 8);
create index if not exists activity_comments_parent_idx on public.activity_comments (parent_id);

-- Uma resposta tem de ser a uma crítica da MESMA atividade, e só num nível (resposta a uma crítica, não a uma resposta).
create or replace function public.comments_check() returns trigger language plpgsql as $$
declare p record;
begin
  if new.parent_id is not null then
    select owner_id, activity_key, parent_id into p from public.activity_comments where id = new.parent_id;
    if not found or p.owner_id <> new.owner_id or p.activity_key <> new.activity_key or p.parent_id is not null then raise exception 'bad_parent'; end if;
  end if;
  return new;
end $$;
drop trigger if exists comments_check_trg on public.activity_comments;
create trigger comments_check_trg before insert on public.activity_comments for each row execute function public.comments_check();

-- 2) Flows nos comentários --------------------------------------------------------------------------------------------------
create table if not exists public.comment_flows (
  comment_id  uuid not null references public.activity_comments(id) on delete cascade,
  owner_id    uuid not null references public.profiles(id) on delete cascade,        -- dono da atividade (preenchido pelo servidor)
  user_id     uuid not null references public.profiles(id) on delete cascade,        -- quem deu o Flow
  author_name text not null default '' check (char_length(author_name) <= 40),
  created_at  timestamptz not null default now(),
  primary key (comment_id, user_id)
);
create index if not exists comment_flows_owner_idx on public.comment_flows (owner_id);
alter table public.comment_flows enable row level security;
revoke all on public.comment_flows from anon;
grant select, insert, delete on public.comment_flows to authenticated;

create or replace function public.comment_flows_fill() returns trigger language plpgsql as $$
begin
  select owner_id into new.owner_id from public.activity_comments where id = new.comment_id;
  if new.owner_id is null then raise exception 'comment_not_found'; end if;
  return new;
end $$;
drop trigger if exists comment_flows_fill_trg on public.comment_flows;
create trigger comment_flows_fill_trg before insert on public.comment_flows for each row execute function public.comment_flows_fill();

drop policy if exists cflows_select on public.comment_flows;
create policy cflows_select on public.comment_flows for select to authenticated
  using (user_id = auth.uid() or owner_id = auth.uid() or public.can_view(owner_id, 'activity'));
drop policy if exists cflows_insert on public.comment_flows;
create policy cflows_insert on public.comment_flows for insert to authenticated
  with check (user_id = auth.uid() and (owner_id = auth.uid() or public.can_view(owner_id, 'activity')));
drop policy if exists cflows_delete on public.comment_flows;
create policy cflows_delete on public.comment_flows for delete to authenticated using (user_id = auth.uid());

-- 3) Notificações (criadas pelo servidor; cada pessoa só lê as suas) ------------------------------------------------------
create table if not exists public.notifications (
  id           uuid primary key default gen_random_uuid(),
  to_user      uuid not null references public.profiles(id) on delete cascade,
  from_user    uuid not null references public.profiles(id) on delete cascade,
  from_name    text not null default '',
  kind         text not null check (kind in ('flow','comment','reply','mention','cflow')),
  owner_id     uuid not null,                                  -- dono da atividade
  activity_key text not null,
  comment_id   uuid,
  snippet      text not null default '',
  created_at   timestamptz not null default now(),
  read_at      timestamptz
);
create index if not exists notifications_to_idx on public.notifications (to_user, created_at desc);
alter table public.notifications enable row level security;
revoke all on public.notifications from anon;
revoke all on public.notifications from authenticated;
grant select, delete on public.notifications to authenticated;
grant update (read_at) on public.notifications to authenticated;
drop policy if exists notif_select on public.notifications;
create policy notif_select on public.notifications for select to authenticated using (to_user = auth.uid());
drop policy if exists notif_update on public.notifications;
create policy notif_update on public.notifications for update to authenticated using (to_user = auth.uid()) with check (to_user = auth.uid());
drop policy if exists notif_delete on public.notifications;
create policy notif_delete on public.notifications for delete to authenticated using (to_user = auth.uid());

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
  delete from public.notifications where to_user = p_to and created_at < now() - interval '90 days';
end $$;
revoke execute on function public.push_notification(uuid, uuid, text, text, uuid, text, uuid, text) from public, anon, authenticated;

create or replace function public.flows_notify() returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform public.push_notification(new.owner_id, new.user_id, new.author_name, 'flow', new.owner_id, new.activity_key, null, '');
  return new;
end $$;
drop trigger if exists flows_notify_trg on public.activity_flows;
create trigger flows_notify_trg after insert on public.activity_flows for each row execute function public.flows_notify();

create or replace function public.comments_notify() returns trigger language plpgsql security definer set search_path = public as $$
declare parent_author uuid; m uuid; done uuid[] := '{}'; snip text := regexp_replace(new.body, '\s+', ' ', 'g');
begin
  if new.parent_id is not null then
    select user_id into parent_author from public.activity_comments where id = new.parent_id;
    if parent_author is not null and parent_author <> new.user_id then
      perform public.push_notification(parent_author, new.user_id, new.author_name, 'reply', new.owner_id, new.activity_key, new.id, snip);
      done := done || parent_author;
    end if;
  end if;
  foreach m in array coalesce(new.mentions, '{}') loop        -- só avisa quem consegue ver a atividade
    if m <> new.user_id and not (m = any(done)) and (m = new.owner_id or exists (
         select 1 from public.follows f join public.profiles p on p.id = f.followee_id
         where f.follower_id = m and f.followee_id = new.owner_id and f.status = 'accepted' and coalesce((p.privacy ->> 'activity')::boolean, false))) then
      perform public.push_notification(m, new.user_id, new.author_name, 'mention', new.owner_id, new.activity_key, new.id, snip);
      done := done || m;
    end if;
  end loop;
  if new.owner_id <> new.user_id and not (new.owner_id = any(done)) then
    perform public.push_notification(new.owner_id, new.user_id, new.author_name, 'comment', new.owner_id, new.activity_key, new.id, snip);
  end if;
  return new;
end $$;
drop trigger if exists comments_notify_trg on public.activity_comments;
create trigger comments_notify_trg after insert on public.activity_comments for each row execute function public.comments_notify();

create or replace function public.cflows_notify() returns trigger language plpgsql security definer set search_path = public as $$
declare c record;
begin
  select user_id, owner_id, activity_key, body into c from public.activity_comments where id = new.comment_id;
  if found then
    perform public.push_notification(c.user_id, new.user_id, new.author_name, 'cflow', c.owner_id, c.activity_key, new.comment_id, regexp_replace(c.body, '\s+', ' ', 'g'));
  end if;
  return new;
end $$;
drop trigger if exists cflows_notify_trg on public.comment_flows;
create trigger cflows_notify_trg after insert on public.comment_flows for each row execute function public.cflows_notify();

-- 4) Pede ao servidor para reconhecer já as tabelas e colunas novas
notify pgrst, 'reload schema';

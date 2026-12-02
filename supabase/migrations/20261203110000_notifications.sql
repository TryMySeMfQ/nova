-- In-app notifications (F-06, Q21: in-app first, e-mail later).
-- Spec: docs/specs/reviews-notifications.md. Decisions: D-55, D-56.
--
-- Security model: nobody writes notifications through the API. They are created by
-- triggers on the tables where the events happen, through an internal function that is
-- not callable by API roles. Users read only their own and mark them as read through
-- functions. The author of an action is never notified about their own action.

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null check (char_length(kind) between 1 and 60),
  title text not null check (char_length(title) between 1 and 120),
  body text check (body is null or char_length(body) <= 300),
  -- Internal path only, so a notification can never send someone to another site.
  link text not null check (link like '/%' and link not like '//%' and char_length(link) <= 200),
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index notifications_user_idx on public.notifications (user_id, created_at desc);
create index notifications_unread_idx on public.notifications (user_id) where read_at is null;

alter table public.notifications enable row level security;
revoke all on public.notifications from anon, authenticated;
grant select on public.notifications to authenticated;
grant select, insert, update, delete on public.notifications to service_role;

create policy notifications_select_own on public.notifications for select to authenticated
  using (user_id = (select auth.uid()));

-- Internal: creates one notification. Skips the person who is acting, and does not pile
-- up unread "message" notifications for the same conversation.
create function public.notify(p_user uuid, p_kind text, p_title text, p_body text, p_link text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_user is null or p_user is not distinct from (select auth.uid()) then
    return;
  end if;
  if p_kind = 'message' and exists (
    select 1 from public.notifications
    where user_id = p_user and kind = p_kind and link = p_link and read_at is null
  ) then
    return;
  end if;
  insert into public.notifications (user_id, kind, title, body, link)
  values (p_user, p_kind, p_title, left(p_body, 300), p_link);
end;
$$;
revoke all on function public.notify(uuid, text, text, text, text) from public;

-- Proposals: received (to the project owner) and decided (to the author).
create function public.trg_notify_proposal()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_owner uuid;
  v_title text;
begin
  select owner_id, title into v_owner, v_title from public.projects where id = new.project_id;
  if tg_op = 'INSERT' then
    perform public.notify(v_owner, 'proposal_received', 'Nova proposta recebida', v_title,
      '/meus-projetos/' || new.project_id);
  elsif new.status is distinct from old.status and new.status in ('shortlisted', 'accepted', 'rejected') then
    perform public.notify(new.developer_id, 'proposal_' || new.status,
      case new.status
        when 'shortlisted' then 'Sua proposta foi pré-selecionada'
        when 'accepted' then 'Sua proposta foi aceita'
        else 'Sua proposta não foi selecionada'
      end,
      v_title,
      case when new.status = 'accepted' then '/contratacoes' else '/minhas-propostas' end);
  end if;
  return new;
end;
$$;
create trigger proposals_notify
  after insert or update of status on public.proposals
  for each row execute function public.trg_notify_proposal();

-- Contracts: confirmations, completion and cancellation reach the other side.
create function public.trg_notify_contract()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_title text;
  v_link text := '/contratacoes/' || new.id;
  r record;
begin
  select title into v_title from public.projects where id = new.project_id;

  if new.status is distinct from old.status and new.status in ('completed', 'cancelled') then
    perform public.notify(new.client_id, 'contract_' || new.status,
      case when new.status = 'completed' then 'Contratação concluída' else 'Contratação cancelada' end,
      v_title, v_link);
    for r in select developer_id from public.contract_participants where contract_id = new.id loop
      perform public.notify(r.developer_id, 'contract_' || new.status,
        case when new.status = 'completed' then 'Contratação concluída' else 'Contratação cancelada' end,
        v_title, v_link);
    end loop;
  elsif new.status = 'active' then
    if new.client_confirmed_at is not null and old.client_confirmed_at is null then
      for r in select developer_id from public.contract_participants where contract_id = new.id loop
        perform public.notify(r.developer_id, 'contract_confirmation',
          'A outra parte confirmou a conclusão', v_title, v_link);
      end loop;
    end if;
    if new.developer_confirmed_at is not null and old.developer_confirmed_at is null then
      perform public.notify(new.client_id, 'contract_confirmation',
        'A outra parte confirmou a conclusão', v_title, v_link);
    end if;
  end if;
  return new;
end;
$$;
create trigger contracts_notify
  after update on public.contracts
  for each row execute function public.trg_notify_contract();

-- Team invitations.
create function public.trg_notify_invitation()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_team text;
begin
  select name into v_team from public.teams where id = new.team_id;
  perform public.notify(new.invitee_id, 'team_invitation', 'Convite para uma equipe', v_team, '/equipes');
  return new;
end;
$$;
create trigger team_invitations_notify
  after insert on public.team_invitations
  for each row execute function public.trg_notify_invitation();

-- Chat messages reach the other party.
create function public.trg_notify_message()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  c public.conversations%rowtype;
begin
  select * into c from public.conversations where id = new.conversation_id;
  perform public.notify(
    case when new.sender_id = c.client_id then c.developer_id else c.client_id end,
    'message', 'Nova mensagem', null, '/conversas/' || new.conversation_id);
  return new;
end;
$$;
create trigger messages_notify
  after insert on public.messages
  for each row execute function public.trg_notify_message();

-- A decided report tells the person who sent it.
create function public.trg_notify_report()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if old.status = 'open' and new.status <> 'open' then
    perform public.notify(new.reporter_id, 'report_decided', 'Sua denúncia foi analisada',
      'A moderação analisou a denúncia que você enviou.', '/notificacoes');
  end if;
  return new;
end;
$$;
create trigger reports_notify
  after update of status on public.reports
  for each row execute function public.trg_notify_report();

revoke all on function public.trg_notify_proposal(), public.trg_notify_contract(),
  public.trg_notify_invitation(), public.trg_notify_message(), public.trg_notify_report() from public;

-- Reading state ---------------------------------------------------------------------
create function public.mark_notification_read(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null then
    raise exception 'unauthenticated' using errcode = '28000';
  end if;
  update public.notifications set read_at = now()
    where id = p_id and user_id = (select auth.uid()) and read_at is null;
end;
$$;

create function public.mark_all_notifications_read()
returns void language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null then
    raise exception 'unauthenticated' using errcode = '28000';
  end if;
  update public.notifications set read_at = now()
    where user_id = (select auth.uid()) and read_at is null;
end;
$$;

revoke all on function public.mark_notification_read(uuid), public.mark_all_notifications_read() from public;
grant execute on function public.mark_notification_read(uuid), public.mark_all_notifications_read() to authenticated;

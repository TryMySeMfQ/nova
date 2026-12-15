-- Team leadership transfer (issue #10, D-109). New migration: earlier ones are never edited.
--   * Only the current leader starts a transfer, to a current member of the same team.
--   * The target must ACCEPT (like a team invitation). The request is valid for 7 days.
--   * One pending request per team: a new request replaces the previous one.
--   * Active team contracts follow the NEW leader (`is_contract_developer_side` now reads
--     `teams.leader_id`, not the author of the proposal). The contract snapshot of conditions
--     and its roster stay untouched (D-48): it quotes the team name, never the leader.
--   * Guard: the new leader must already be a participant of every ACTIVE contract of the team,
--     otherwise nobody could act on it (a person who joined the team after the contract was
--     accepted is not in its roster).
--   * Every request and every acceptance is written to the audit log.
-- Spec: docs/specs/teams-moderation-chat.md (section 2).

create table public.team_leadership_transfers (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams (id) on delete cascade,
  from_id uuid not null references public.profiles (id) on delete cascade,
  to_id uuid not null references public.profiles (id) on delete cascade,
  status public.invitation_status not null default 'pending',
  expires_at timestamptz not null default now() + interval '7 days',
  created_at timestamptz not null default now(),
  responded_at timestamptz,
  constraint team_leadership_transfers_distinct check (from_id <> to_id)
);
create unique index team_leadership_transfers_one_pending
  on public.team_leadership_transfers (team_id) where status = 'pending';
create index team_leadership_transfers_to_idx on public.team_leadership_transfers (to_id, created_at desc);

alter table public.team_leadership_transfers enable row level security;
revoke all on public.team_leadership_transfers from anon, authenticated;
grant select on public.team_leadership_transfers to authenticated;
grant select, insert, update, delete on public.team_leadership_transfers to service_role;

-- Only the two people involved read a request. Nobody writes through the API.
create policy team_leadership_transfers_select_party on public.team_leadership_transfers for select to authenticated
  using (from_id = (select auth.uid()) or to_id = (select auth.uid()));

-- Internal: true when some ACTIVE contract of the team does not have `p_dev` in its roster.
create function public.leadership_blocked_by_contracts(p_team_id uuid, p_dev uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from public.contracts c
    join public.proposals pr on pr.id = c.proposal_id
    where pr.team_id = p_team_id and c.status = 'active'
      and not exists (
        select 1 from public.contract_participants cp where cp.contract_id = c.id and cp.developer_id = p_dev
      )
  );
$$;
revoke all on function public.leadership_blocked_by_contracts(uuid, uuid) from public;

-- On the developer side of a contract only the individual developer, or the CURRENT leader of the
-- team, acts (confirms, cancels, manages tasks). Before this migration the rule was "author of the
-- proposal", which is the same person until the leadership changes. Still internal: not granted
-- to API roles.
create or replace function public.is_contract_developer_side(p_contract_id uuid, p_uid uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from public.contract_participants cp
    join public.contracts c on c.id = cp.contract_id
    join public.proposals pr on pr.id = c.proposal_id
    where cp.contract_id = p_contract_id and cp.developer_id = p_uid
      and (
        pr.team_id is null
        or exists (select 1 from public.teams t where t.id = pr.team_id and t.leader_id = p_uid)
      )
  );
$$;

-- Leader asks a member to take over. Returns the request id.
create function public.request_team_leadership_transfer(p_team_id uuid, p_to uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v_leader uuid;
  v_name text;
  v_id uuid;
begin
  perform public.require_role('developer');
  select leader_id, name into v_leader, v_name from public.teams where id = p_team_id for update;
  if v_leader is null
     or not exists (select 1 from public.team_members where team_id = p_team_id and developer_id = v_uid) then
    raise exception 'team_not_found' using errcode = 'P0002';
  end if;
  if v_leader <> v_uid then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_to is null or p_to = v_uid
     or not exists (select 1 from public.team_members where team_id = p_team_id and developer_id = p_to) then
    raise exception 'invalid_target' using errcode = '55000';
  end if;
  if public.leadership_blocked_by_contracts(p_team_id, p_to) then
    raise exception 'target_not_in_contracts' using errcode = '55000';
  end if;

  -- A new request replaces the previous one (pending or expired but never answered).
  update public.team_leadership_transfers set status = 'cancelled', responded_at = now()
    where team_id = p_team_id and status = 'pending';

  insert into public.team_leadership_transfers (team_id, from_id, to_id)
  values (p_team_id, v_uid, p_to)
  returning id into v_id;

  perform public.write_audit(
    'team.leadership_transfer_request', 'team', p_team_id::text, jsonb_build_object('to', p_to)
  );
  perform public.notify(
    p_to, 'team_leadership_transfer', 'Pedido de liderança de equipe',
    'Você foi indicado para liderar a equipe ' || v_name || '. Responda em até 7 dias.', '/equipes'
  );
  return v_id;
end;
$$;

-- The target accepts or declines. Accepting makes them the leader, atomically.
create function public.respond_team_leadership_transfer(p_id uuid, p_accept boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v_team uuid;
  v_leader uuid;
  v_name text;
  v_tr public.team_leadership_transfers%rowtype;
begin
  perform public.require_role('developer');
  select team_id into v_team from public.team_leadership_transfers where id = p_id and to_id = v_uid;
  if v_team is null then
    raise exception 'transfer_not_found' using errcode = 'P0002';
  end if;

  -- Same lock order as the other functions: the team row first, then the request.
  select leader_id, name into v_leader, v_name from public.teams where id = v_team for update;
  select * into v_tr from public.team_leadership_transfers where id = p_id for update;
  if v_tr.status <> 'pending' or v_tr.expires_at <= now() then
    raise exception 'invalid_state' using errcode = '55000';
  end if;

  if p_accept then
    -- The leadership may have changed or the person may have left since the request was made.
    if v_leader <> v_tr.from_id
       or not exists (select 1 from public.team_members where team_id = v_team and developer_id = v_uid) then
      raise exception 'invalid_state' using errcode = '55000';
    end if;
    if public.leadership_blocked_by_contracts(v_team, v_uid) then
      raise exception 'target_not_in_contracts' using errcode = '55000';
    end if;
    update public.teams set leader_id = v_uid where id = v_team;
    perform public.write_audit(
      'team.leadership_transfer', 'team', v_team::text, jsonb_build_object('from', v_tr.from_id, 'to', v_uid)
    );
  end if;

  update public.team_leadership_transfers
    set status = case when p_accept then 'accepted'::public.invitation_status else 'declined'::public.invitation_status end,
        responded_at = now()
    where id = p_id;

  perform public.notify(
    v_tr.from_id, 'team_leadership_transfer',
    case when p_accept then 'Liderança transferida' else 'Pedido de liderança recusado' end,
    case when p_accept then 'A nova liderança da equipe ' || v_name || ' aceitou o cargo.'
         else 'A pessoa indicada recusou liderar a equipe ' || v_name || '.' end,
    '/equipes/' || v_team::text
  );
end;
$$;

-- The leader withdraws a pending request.
create function public.cancel_team_leadership_transfer(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v_team uuid;
  v_leader uuid;
  v_status public.invitation_status;
begin
  perform public.require_role('developer');
  select team_id into v_team from public.team_leadership_transfers where id = p_id;
  if v_team is null then
    raise exception 'transfer_not_found' using errcode = 'P0002';
  end if;
  select leader_id into v_leader from public.teams where id = v_team for update;
  if v_leader is distinct from v_uid then
    raise exception 'transfer_not_found' using errcode = 'P0002';
  end if;
  select status into v_status from public.team_leadership_transfers where id = p_id for update;
  if v_status <> 'pending' then
    raise exception 'invalid_state' using errcode = '55000';
  end if;
  update public.team_leadership_transfers set status = 'cancelled', responded_at = now() where id = p_id;
end;
$$;

revoke all on function public.request_team_leadership_transfer(uuid, uuid),
  public.respond_team_leadership_transfer(uuid, boolean),
  public.cancel_team_leadership_transfer(uuid) from public;
grant execute on function public.request_team_leadership_transfer(uuid, uuid),
  public.respond_team_leadership_transfer(uuid, boolean),
  public.cancel_team_leadership_transfer(uuid) to authenticated;

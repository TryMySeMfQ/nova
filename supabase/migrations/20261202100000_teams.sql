-- Phase 4: teams, invitations and team proposals/contracts.
-- Spec: docs/specs/teams-moderation-chat.md. Decisions D-44 to D-48.
-- Same security model as phases 2B and 3: no API role writes these tables; every change
-- goes through a SECURITY DEFINER function that re-checks the caller and the state.

create type public.invitation_status as enum ('pending', 'accepted', 'declined', 'cancelled');

create table public.teams (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 3 and 60),
  leader_id uuid not null references public.profiles (id) on delete restrict,
  created_at timestamptz not null default now()
);
create index teams_leader_idx on public.teams (leader_id);

create table public.team_members (
  team_id uuid not null references public.teams (id) on delete cascade,
  developer_id uuid not null references public.profiles (id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (team_id, developer_id)
);
create index team_members_dev_idx on public.team_members (developer_id);

create table public.team_invitations (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams (id) on delete cascade,
  invitee_id uuid not null references public.profiles (id) on delete cascade,
  invited_by uuid not null references public.profiles (id) on delete cascade,
  status public.invitation_status not null default 'pending',
  -- D-45: an invitation is valid for 7 days. "Expired" is computed from this column.
  expires_at timestamptz not null default now() + interval '7 days',
  created_at timestamptz not null default now(),
  responded_at timestamptz
);
create unique index team_invitations_one_pending
  on public.team_invitations (team_id, invitee_id) where status = 'pending';
create index team_invitations_invitee_idx on public.team_invitations (invitee_id, created_at desc);

-- Project modality (D-46) and team proposals.
alter table public.projects
  add column modality text not null default 'individual' check (modality in ('individual', 'team'));
alter table public.proposals
  add column team_id uuid references public.teams (id) on delete restrict;

alter table public.contract_participants drop constraint contract_participants_kind_check;
alter table public.contract_participants
  add constraint contract_participants_kind_check check (kind in ('individual', 'team_member'));

-- RLS helpers (read without RLS on purpose, to avoid policy recursion) -----------------
create function public.is_team_member(p_team_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.team_members where team_id = p_team_id and developer_id = (select auth.uid()));
$$;
create function public.is_team_leader(p_team_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.teams where id = p_team_id and leader_id = (select auth.uid()));
$$;
create function public.has_open_invitation_to(p_team_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.team_invitations
    where team_id = p_team_id and invitee_id = (select auth.uid()) and status = 'pending' and expires_at > now()
  );
$$;
-- The owner of a project can see the team that proposed to it.
create function public.owner_sees_team(p_team_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.proposals pr join public.projects pj on pj.id = pr.project_id
    where pr.team_id = p_team_id and pj.owner_id = (select auth.uid())
  );
$$;
revoke all on function public.is_team_member(uuid), public.is_team_leader(uuid),
  public.has_open_invitation_to(uuid), public.owner_sees_team(uuid) from public;
grant execute on function public.is_team_member(uuid), public.is_team_leader(uuid),
  public.has_open_invitation_to(uuid), public.owner_sees_team(uuid) to authenticated;

-- Privileges and RLS ---------------------------------------------------------------------
alter table public.teams enable row level security;
alter table public.team_members enable row level security;
alter table public.team_invitations enable row level security;
revoke all on public.teams, public.team_members, public.team_invitations from anon, authenticated;
grant select on public.teams, public.team_members, public.team_invitations to authenticated;
grant select, insert, update, delete on public.teams, public.team_members, public.team_invitations to service_role;

create policy teams_select_member on public.teams for select to authenticated
  using (public.is_team_member(id));
create policy teams_select_invitee on public.teams for select to authenticated
  using (public.has_open_invitation_to(id));
create policy teams_select_project_owner on public.teams for select to authenticated
  using (public.owner_sees_team(id));

create policy team_members_select_member on public.team_members for select to authenticated
  using (public.is_team_member(team_id));

create policy team_invitations_select_invitee on public.team_invitations for select to authenticated
  using (invitee_id = (select auth.uid()));
create policy team_invitations_select_leader on public.team_invitations for select to authenticated
  using (public.is_team_leader(team_id));

-- Team mates see each other's names; the leader sees who was invited; the invitee sees who invited.
create policy profiles_select_team_peer on public.profiles for select to authenticated
  using (
    exists (
      select 1 from public.team_members mine
      join public.team_members other on other.team_id = mine.team_id
      where mine.developer_id = (select auth.uid()) and other.developer_id = profiles.id
    )
  );
create policy profiles_select_invitee_for_leader on public.profiles for select to authenticated
  using (exists (
    select 1 from public.team_invitations i
    where i.invitee_id = profiles.id and public.is_team_leader(i.team_id)
  ));
create policy profiles_select_inviter_for_invitee on public.profiles for select to authenticated
  using (exists (
    select 1 from public.team_invitations i
    where i.invited_by = profiles.id and i.invitee_id = (select auth.uid())
  ));

-- Team members read the team's proposals.
create policy proposals_select_team_member on public.proposals for select to authenticated
  using (team_id is not null and public.is_team_member(team_id));

-- Functions ------------------------------------------------------------------------------
create function public.create_team(p_name text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  perform public.require_role('developer');
  insert into public.teams (name, leader_id) values (btrim(p_name), (select auth.uid())) returning id into v_id;
  insert into public.team_members (team_id, developer_id) values (v_id, (select auth.uid()));
  return v_id;
end;
$$;

-- Invites a developer by e-mail. It never says whether the e-mail has an account (no
-- account enumeration): if there is none, or it is not a developer, nothing happens.
create function public.invite_to_team(p_team_id uuid, p_email text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_invitee uuid;
  v_members integer;
  v_pending integer;
begin
  perform public.require_role('developer');
  perform 1 from public.teams where id = p_team_id and leader_id = (select auth.uid()) for update;
  if not found then
    raise exception 'team_not_found' using errcode = 'P0002';
  end if;

  select u.id into v_invitee
    from auth.users u join public.profiles p on p.id = u.id
    where lower(u.email) = lower(btrim(p_email)) and p.role = 'developer';
  if v_invitee is null or v_invitee = (select auth.uid())
     or exists (select 1 from public.team_members where team_id = p_team_id and developer_id = v_invitee) then
    return;
  end if;

  -- Old, unanswered invitations no longer block a new one.
  update public.team_invitations set status = 'cancelled', responded_at = now()
    where team_id = p_team_id and invitee_id = v_invitee and status = 'pending' and expires_at <= now();

  select count(*) into v_members from public.team_members where team_id = p_team_id;
  select count(*) into v_pending from public.team_invitations
    where team_id = p_team_id and status = 'pending' and expires_at > now();
  if v_members + v_pending >= 10 then
    raise exception 'team_full' using errcode = '55000';
  end if;

  insert into public.team_invitations (team_id, invitee_id, invited_by)
  values (p_team_id, v_invitee, (select auth.uid()))
  on conflict (team_id, invitee_id) where status = 'pending' do nothing;
end;
$$;

create function public.respond_team_invitation(p_id uuid, p_accept boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_inv public.team_invitations%rowtype;
  v_members integer;
begin
  perform public.require_role('developer');
  select * into v_inv from public.team_invitations
    where id = p_id and invitee_id = (select auth.uid()) for update;
  if not found then
    raise exception 'invitation_not_found' using errcode = 'P0002';
  end if;
  if v_inv.status <> 'pending' or v_inv.expires_at <= now() then
    raise exception 'invalid_state' using errcode = '55000';
  end if;

  if p_accept then
    perform 1 from public.teams where id = v_inv.team_id for update; -- serialises the size check
    select count(*) into v_members from public.team_members where team_id = v_inv.team_id;
    if v_members >= 10 then
      raise exception 'team_full' using errcode = '55000';
    end if;
    insert into public.team_members (team_id, developer_id) values (v_inv.team_id, v_inv.invitee_id)
      on conflict do nothing;
  end if;
  update public.team_invitations
    set status = case when p_accept then 'accepted'::public.invitation_status else 'declined'::public.invitation_status end,
        responded_at = now()
    where id = p_id;
end;
$$;

create function public.cancel_team_invitation(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_status public.invitation_status;
begin
  perform public.require_role('developer');
  select i.status into v_status from public.team_invitations i
    join public.teams t on t.id = i.team_id
    where i.id = p_id and t.leader_id = (select auth.uid()) for update of i;
  if v_status is null then
    raise exception 'invitation_not_found' using errcode = 'P0002';
  end if;
  if v_status <> 'pending' then
    raise exception 'invalid_state' using errcode = '55000';
  end if;
  update public.team_invitations set status = 'cancelled', responded_at = now() where id = p_id;
end;
$$;

-- A member leaves (not the leader), or the leader removes a member.
create function public.remove_team_member(p_team_id uuid, p_developer_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_leader uuid;
  v_uid uuid := (select auth.uid());
begin
  perform public.require_role('developer');
  select leader_id into v_leader from public.teams where id = p_team_id for update;
  if v_leader is null then
    raise exception 'team_not_found' using errcode = 'P0002';
  end if;
  if p_developer_id = v_leader then
    raise exception 'cannot_remove_leader' using errcode = '55000';
  end if;
  if not (v_uid = v_leader or v_uid = p_developer_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  delete from public.team_members where team_id = p_team_id and developer_id = p_developer_id;
  if not found then
    raise exception 'team_not_found' using errcode = 'P0002';
  end if;
end;
$$;

create function public.set_project_modality(p_id uuid, p_modality text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_status public.project_status;
begin
  perform public.require_role('client');
  if p_modality not in ('individual', 'team') then
    raise exception 'invalid modality' using errcode = '23514';
  end if;
  select status into v_status from public.projects
    where id = p_id and owner_id = (select auth.uid()) for update;
  if v_status is null then
    raise exception 'project_not_found' using errcode = 'P0002';
  end if;
  if v_status not in ('draft', 'rejected') then
    raise exception 'invalid_state' using errcode = '55000';
  end if;
  update public.projects set modality = p_modality where id = p_id;
end;
$$;

-- Individual proposals only on individual projects (D-04, D-46).
create or replace function public.send_proposal(p_project_id uuid, p_message text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_status public.project_status;
  v_modality text;
  v_id uuid;
begin
  perform public.require_role('developer');
  select status, modality into v_status, v_modality from public.projects where id = p_project_id;
  if v_status is distinct from 'published' then
    raise exception 'project_not_open' using errcode = '55000';
  end if;
  if v_modality <> 'individual' then
    raise exception 'wrong_modality' using errcode = '55000';
  end if;
  begin
    insert into public.proposals (project_id, developer_id, message)
    values (p_project_id, (select auth.uid()), btrim(p_message))
    returning id into v_id;
  exception when unique_violation then
    raise exception 'already_proposed' using errcode = '23505';
  end;
  return v_id;
end;
$$;

-- The leader proposes in the name of the team, only to team projects (D-47).
create function public.send_team_proposal(p_project_id uuid, p_team_id uuid, p_message text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_status public.project_status;
  v_modality text;
  v_id uuid;
begin
  perform public.require_role('developer');
  if not exists (select 1 from public.teams where id = p_team_id and leader_id = (select auth.uid())) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select status, modality into v_status, v_modality from public.projects where id = p_project_id;
  if v_status is distinct from 'published' then
    raise exception 'project_not_open' using errcode = '55000';
  end if;
  if v_modality <> 'team' then
    raise exception 'wrong_modality' using errcode = '55000';
  end if;
  begin
    insert into public.proposals (project_id, developer_id, team_id, message)
    values (p_project_id, (select auth.uid()), p_team_id, btrim(p_message))
    returning id into v_id;
  exception when unique_violation then
    raise exception 'already_proposed' using errcode = '23505';
  end;
  return v_id;
end;
$$;

-- Accepting: a team proposal hires every current member (snapshot of the roster, D-48).
create or replace function public.accept_proposal(p_id uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_project_id uuid;
  v_project public.projects%rowtype;
  v_proposal public.proposals%rowtype;
  v_team_name text;
  v_taken integer;
  v_contract uuid;
begin
  perform public.require_role('client');

  select project_id into v_project_id from public.proposals where id = p_id;
  if v_project_id is null then
    raise exception 'proposal_not_found' using errcode = 'P0002';
  end if;

  select * into v_project from public.projects
    where id = v_project_id and owner_id = (select auth.uid()) for update;
  if not found then
    raise exception 'proposal_not_found' using errcode = 'P0002';
  end if;

  select * into v_proposal from public.proposals where id = p_id for update;
  if v_proposal.status not in ('pending', 'shortlisted') then
    raise exception 'invalid_state' using errcode = '55000';
  end if;
  if v_project.status <> 'published' then
    raise exception 'project_not_open' using errcode = '55000';
  end if;

  select count(*) into v_taken from public.contracts
    where project_id = v_project.id and status <> 'cancelled';
  if v_taken >= v_project.slots then
    raise exception 'no_slots_left' using errcode = '55000';
  end if;

  if v_proposal.team_id is not null then
    select name into v_team_name from public.teams where id = v_proposal.team_id;
  end if;

  insert into public.contracts (project_id, proposal_id, client_id, terms_snapshot)
  values (
    v_project.id, v_proposal.id, v_project.owner_id,
    jsonb_build_object(
      'project_title', v_project.title,
      'project_description', v_project.description,
      'remuneration_min_cents', v_project.remuneration_min_cents,
      'remuneration_max_cents', v_project.remuneration_max_cents,
      'payment_note', v_project.payment_note,
      'proposal_message', v_proposal.message,
      'team_name', v_team_name,
      'accepted_at', now()
    )
  )
  returning id into v_contract;

  if v_proposal.team_id is null then
    insert into public.contract_participants (contract_id, developer_id)
    values (v_contract, v_proposal.developer_id);
  else
    insert into public.contract_participants (contract_id, developer_id, kind)
    select v_contract, tm.developer_id, 'team_member'
    from public.team_members tm where tm.team_id = v_proposal.team_id;
  end if;

  update public.proposals set status = 'accepted' where id = v_proposal.id;

  if v_taken + 1 >= v_project.slots then
    update public.projects set status = 'in_progress' where id = v_project.id;
    update public.proposals set status = 'rejected'
      where project_id = v_project.id and status in ('pending', 'shortlisted');
  end if;

  return v_contract;
end;
$$;

-- On the developer side of a contract only the individual developer, or the team leader,
-- acts (confirms or cancels). Other team members can read it.
create function public.is_contract_developer_side(p_contract_id uuid, p_uid uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from public.contract_participants cp
    join public.contracts c on c.id = cp.contract_id
    join public.proposals pr on pr.id = c.proposal_id
    where cp.contract_id = p_contract_id and cp.developer_id = p_uid
      and (pr.team_id is null or pr.developer_id = p_uid)
  );
$$;

create or replace function public.confirm_completion(p_contract_id uuid)
returns public.contract_status language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v_contract public.contracts%rowtype;
  v_is_client boolean;
  v_is_dev boolean;
begin
  if v_uid is null then
    raise exception 'unauthenticated' using errcode = '28000';
  end if;
  select * into v_contract from public.contracts where id = p_contract_id for update;
  if not found then
    raise exception 'contract_not_found' using errcode = 'P0002';
  end if;
  v_is_client := v_contract.client_id = v_uid;
  v_is_dev := public.is_contract_developer_side(p_contract_id, v_uid);
  if not (v_is_client or v_is_dev) then
    raise exception 'contract_not_found' using errcode = 'P0002';
  end if;
  if v_contract.status <> 'active' then
    raise exception 'invalid_state' using errcode = '55000';
  end if;

  if v_is_client then
    update public.contracts set client_confirmed_at = coalesce(client_confirmed_at, now()) where id = p_contract_id;
  else
    update public.contracts set developer_confirmed_at = coalesce(developer_confirmed_at, now()) where id = p_contract_id;
  end if;

  update public.contracts set status = 'completed', completed_at = now()
    where id = p_contract_id and client_confirmed_at is not null and developer_confirmed_at is not null
    returning status into v_contract.status;
  if v_contract.status = 'completed' then
    update public.projects set status = 'completed'
      where id = v_contract.project_id and status = 'in_progress'
        and not exists (select 1 from public.contracts where project_id = v_contract.project_id and status = 'active');
    return 'completed';
  end if;
  return 'active';
end;
$$;

create or replace function public.cancel_contract(p_contract_id uuid, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v_contract public.contracts%rowtype;
  v_reason text := btrim(coalesce(p_reason, ''));
begin
  if v_uid is null then
    raise exception 'unauthenticated' using errcode = '28000';
  end if;
  select * into v_contract from public.contracts where id = p_contract_id for update;
  if not found
     or not (v_contract.client_id = v_uid or public.is_contract_developer_side(p_contract_id, v_uid)) then
    raise exception 'contract_not_found' using errcode = 'P0002';
  end if;
  if v_contract.status <> 'active' then
    raise exception 'invalid_state' using errcode = '55000';
  end if;
  if char_length(v_reason) < 10 or char_length(v_reason) > 1000 then
    raise exception 'reason_required' using errcode = '23514';
  end if;
  update public.contracts set status = 'cancelled', cancelled_at = now(), cancelled_by = v_uid, cancel_reason = v_reason
    where id = p_contract_id;
  perform public.write_audit(
    'contract.cancel', 'contract', p_contract_id::text,
    jsonb_build_object('by', case when v_contract.client_id = v_uid then 'client' else 'developer' end)
  );
end;
$$;

revoke all on function public.create_team(text), public.invite_to_team(uuid, text),
  public.respond_team_invitation(uuid, boolean), public.cancel_team_invitation(uuid),
  public.remove_team_member(uuid, uuid), public.set_project_modality(uuid, text),
  public.send_team_proposal(uuid, uuid, text), public.is_contract_developer_side(uuid, uuid) from public;
grant execute on function public.create_team(text), public.invite_to_team(uuid, text),
  public.respond_team_invitation(uuid, boolean), public.cancel_team_invitation(uuid),
  public.remove_team_member(uuid, uuid), public.set_project_modality(uuid, text),
  public.send_team_proposal(uuid, uuid, text) to authenticated;
-- is_contract_developer_side is internal: not granted to API roles.

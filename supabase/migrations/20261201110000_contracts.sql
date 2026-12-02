-- Contracting, phase 3: contracts, participants and the transactional functions.
-- Spec: docs/specs/contracting.md. Decisions: D-36 (immutable snapshot of the terms),
-- D-37 (completion needs both parties), D-38 (shortlisted), D-39 (leftover proposals are
-- rejected when slots run out), D-40 (either party cancels with a reason, audited),
-- D-41 (no reopening), D-42 (no edit/cancel while a contract is active), D-43 (an
-- accepted or shortlisted proposal still counts as active).
--
-- Security model (same as phase 2B): no API role writes these tables; every change goes
-- through a SECURITY DEFINER function that re-checks the caller and the current state.
-- Staff do NOT read contracts: access to private content comes only through reports
-- (phase 5), with auditing.

create type public.contract_status as enum ('active', 'completed', 'cancelled');

create table public.contracts (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete restrict,
  proposal_id uuid not null unique references public.proposals (id) on delete restrict,
  client_id uuid not null references public.profiles (id) on delete restrict,
  status public.contract_status not null default 'active',
  -- D-36: what the contractor saw when accepting. Written once, never updated.
  terms_snapshot jsonb not null,
  client_confirmed_at timestamptz,
  developer_confirmed_at timestamptz,
  completed_at timestamptz,
  cancelled_at timestamptz,
  cancelled_by uuid references public.profiles (id) on delete set null,
  cancel_reason text,
  created_at timestamptz not null default now(),
  constraint contracts_cancel_needs_reason
    check (status <> 'cancelled' or char_length(btrim(coalesce(cancel_reason, ''))) >= 10),
  constraint contracts_completed_needs_both
    check (status <> 'completed' or (client_confirmed_at is not null and developer_confirmed_at is not null))
);
create index contracts_project_idx on public.contracts (project_id);
create index contracts_client_idx on public.contracts (client_id, created_at desc);

-- Participants. Phase 3 only has the individual developer; phase 4 adds team members
-- without changing the model (D-04).
create table public.contract_participants (
  contract_id uuid not null references public.contracts (id) on delete restrict,
  developer_id uuid not null references public.profiles (id) on delete restrict,
  kind text not null default 'individual' check (kind in ('individual')),
  primary key (contract_id, developer_id)
);
create index contract_participants_dev_idx on public.contract_participants (developer_id);

-- The terms snapshot can never change after the contract exists.
create function public.contracts_freeze_terms()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.terms_snapshot is distinct from old.terms_snapshot
     or new.project_id is distinct from old.project_id
     or new.proposal_id is distinct from old.proposal_id
     or new.client_id is distinct from old.client_id then
    raise exception 'contract_terms_are_immutable' using errcode = '55000';
  end if;
  return new;
end;
$$;
create trigger contracts_freeze_terms
  before update on public.contracts
  for each row execute function public.contracts_freeze_terms();

-- D-43: shortlisted and accepted proposals still count as active, so a developer cannot
-- propose again to the same project (and cannot be hired twice).
drop index public.proposals_one_active;
create unique index proposals_one_active
  on public.proposals (project_id, developer_id)
  where status in ('pending', 'shortlisted', 'accepted');

-- Privileges and RLS --------------------------------------------------------------
alter table public.contracts enable row level security;
alter table public.contract_participants enable row level security;

revoke all on public.contracts from anon, authenticated;
revoke all on public.contract_participants from anon, authenticated;
grant select on public.contracts to authenticated;
grant select on public.contract_participants to authenticated;
grant select, insert, update, delete on public.contracts to service_role;
grant select, insert, update, delete on public.contract_participants to service_role;

-- RLS helpers. They read the tables without RLS on purpose: policies that query each
-- other (projects <-> proposals, contracts <-> participants) would recurse forever.
create function public.is_contract_client(p_contract_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.contracts where id = p_contract_id and client_id = (select auth.uid())
  );
$$;

create function public.has_proposal_on(p_project_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.proposals
    where project_id = p_project_id and developer_id = (select auth.uid())
  );
$$;

revoke all on function public.is_contract_client(uuid) from public;
revoke all on function public.has_proposal_on(uuid) from public;
grant execute on function public.is_contract_client(uuid) to authenticated;
grant execute on function public.has_proposal_on(uuid) to authenticated;

create policy contracts_select_client
  on public.contracts for select to authenticated
  using (client_id = (select auth.uid()));

create policy contracts_select_participant
  on public.contracts for select to authenticated
  using (id in (select cp.contract_id from public.contract_participants cp where cp.developer_id = (select auth.uid())));

create policy contract_participants_select_client
  on public.contract_participants for select to authenticated
  using (public.is_contract_client(contract_id));

create policy contract_participants_select_self
  on public.contract_participants for select to authenticated
  using (developer_id = (select auth.uid()));

-- The developer of a contract sees the contractor's name, and the contractor sees the developer's.
create policy profiles_select_contract_counterpart
  on public.profiles for select to authenticated
  using (
    exists (
      select 1
      from public.contracts c
      join public.contract_participants cp on cp.contract_id = c.id
      where (c.client_id = profiles.id and cp.developer_id = (select auth.uid()))
         or (cp.developer_id = profiles.id and c.client_id = (select auth.uid()))
    )
  );

-- A developer also reads the project of a proposal/contract that is no longer public.
create policy projects_select_contract_participant
  on public.projects for select to authenticated
  using (
    id in (
      select c.project_id from public.contracts c
      join public.contract_participants cp on cp.contract_id = c.id
      where cp.developer_id = (select auth.uid())
    )
  );
-- ...and the author of a proposal reads the project it was sent to, except while an edit
-- is waiting for moderation (those texts are not approved yet).
create policy projects_select_proposal_author
  on public.projects for select to authenticated
  using (
    status in ('published', 'in_progress', 'completed', 'closed', 'cancelled')
    and public.has_proposal_on(id)
  );

-- Functions -------------------------------------------------------------------------

-- Owner shortlists a proposal.
create function public.shortlist_proposal(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_status public.proposal_status;
begin
  perform public.require_role('client');
  select pr.status into v_status
    from public.proposals pr join public.projects pj on pj.id = pr.project_id
    where pr.id = p_id and pj.owner_id = (select auth.uid())
    for update of pr;
  if v_status is null then
    raise exception 'proposal_not_found' using errcode = 'P0002';
  end if;
  if v_status <> 'pending' then
    raise exception 'invalid_state' using errcode = '55000';
  end if;
  update public.proposals set status = 'shortlisted' where id = p_id;
end;
$$;

-- Owner rejects a proposal (no reason required, D-38).
create function public.reject_proposal(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_status public.proposal_status;
begin
  perform public.require_role('client');
  select pr.status into v_status
    from public.proposals pr join public.projects pj on pj.id = pr.project_id
    where pr.id = p_id and pj.owner_id = (select auth.uid())
    for update of pr;
  if v_status is null then
    raise exception 'proposal_not_found' using errcode = 'P0002';
  end if;
  if v_status not in ('pending', 'shortlisted') then
    raise exception 'invalid_state' using errcode = '55000';
  end if;
  update public.proposals set status = 'rejected' where id = p_id;
end;
$$;

-- Owner accepts a proposal. One transaction: locks the project row first so two accepts
-- for the last slot cannot both succeed.
create function public.accept_proposal(p_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_project_id uuid;
  v_project public.projects%rowtype;
  v_proposal public.proposals%rowtype;
  v_taken integer;
  v_contract uuid;
begin
  perform public.require_role('client');

  select project_id into v_project_id from public.proposals where id = p_id;
  if v_project_id is null then
    raise exception 'proposal_not_found' using errcode = 'P0002';
  end if;

  -- Lock order: project, then proposal.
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
      'accepted_at', now()
    )
  )
  returning id into v_contract;

  insert into public.contract_participants (contract_id, developer_id)
  values (v_contract, v_proposal.developer_id);

  update public.proposals set status = 'accepted' where id = v_proposal.id;

  -- D-39: when the last slot is taken, the project starts and leftover proposals are rejected.
  if v_taken + 1 >= v_project.slots then
    update public.projects set status = 'in_progress' where id = v_project.id;
    update public.proposals set status = 'rejected'
      where project_id = v_project.id and status in ('pending', 'shortlisted');
  end if;

  return v_contract;
end;
$$;

-- Either party confirms completion (D-37). Idempotent per party.
create function public.confirm_completion(p_contract_id uuid)
returns public.contract_status
language plpgsql
security definer
set search_path = ''
as $$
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
  v_is_dev := exists (
    select 1 from public.contract_participants where contract_id = p_contract_id and developer_id = v_uid
  );
  if not (v_is_client or v_is_dev) then
    raise exception 'contract_not_found' using errcode = 'P0002';
  end if;
  if v_contract.status <> 'active' then
    raise exception 'invalid_state' using errcode = '55000';
  end if;

  if v_is_client then
    update public.contracts set client_confirmed_at = coalesce(client_confirmed_at, now())
      where id = p_contract_id;
  else
    update public.contracts set developer_confirmed_at = coalesce(developer_confirmed_at, now())
      where id = p_contract_id;
  end if;

  update public.contracts set status = 'completed', completed_at = now()
    where id = p_contract_id and client_confirmed_at is not null and developer_confirmed_at is not null
    returning status into v_contract.status;
  if v_contract.status = 'completed' then
    -- The project is completed when every slot was filled and no contract is still active.
    update public.projects set status = 'completed'
      where id = v_contract.project_id and status = 'in_progress'
        and not exists (
          select 1 from public.contracts where project_id = v_contract.project_id and status = 'active'
        );
    return 'completed';
  end if;
  return 'active';
end;
$$;

-- Either party cancels an active contract, with a reason, audited (D-40).
create function public.cancel_contract(p_contract_id uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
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
     or not (v_contract.client_id = v_uid or exists (
       select 1 from public.contract_participants where contract_id = p_contract_id and developer_id = v_uid
     )) then
    raise exception 'contract_not_found' using errcode = 'P0002';
  end if;
  if v_contract.status <> 'active' then
    raise exception 'invalid_state' using errcode = '55000';
  end if;
  if char_length(v_reason) < 10 or char_length(v_reason) > 1000 then
    raise exception 'reason_required' using errcode = '23514';
  end if;

  update public.contracts set
    status = 'cancelled', cancelled_at = now(), cancelled_by = v_uid, cancel_reason = v_reason
  where id = p_contract_id;

  perform public.write_audit(
    'contract.cancel', 'contract', p_contract_id::text,
    jsonb_build_object('by', case when v_contract.client_id = v_uid then 'client' else 'developer' end)
  );
end;
$$;

-- Changes to functions from phase 2B ------------------------------------------------

-- D-42: a project with a live contract cannot be edited. Completed/in-progress projects
-- were already excluded by the state check.
create or replace function public.update_project(
  p_id uuid, p_title text, p_description text, p_min_cents integer, p_max_cents integer,
  p_payment_note text, p_slots integer
)
returns public.project_status
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_status public.project_status;
  v_new public.project_status;
begin
  perform public.require_role('client');
  select status into v_status from public.projects
    where id = p_id and owner_id = (select auth.uid()) for update;
  if v_status is null then
    raise exception 'project_not_found' using errcode = 'P0002';
  end if;
  if v_status not in ('draft', 'rejected', 'published') then
    raise exception 'invalid_state' using errcode = '55000';
  end if;
  if exists (select 1 from public.contracts where project_id = p_id and status <> 'cancelled') then
    raise exception 'project_has_contract' using errcode = '55000';
  end if;

  v_new := case when v_status = 'published' then 'in_review'::public.project_status else v_status end;

  update public.projects set
    title = btrim(p_title), description = btrim(p_description),
    remuneration_min_cents = p_min_cents, remuneration_max_cents = p_max_cents,
    payment_note = nullif(btrim(coalesce(p_payment_note, '')), ''), slots = p_slots,
    status = v_new,
    submitted_at = case when v_new = 'in_review' then now() else submitted_at end,
    published_at = case when v_new = 'in_review' then null else published_at end
  where id = p_id;
  return v_new;
end;
$$;

-- D-42: cannot cancel with a live contract, nor a finished project. Pending and
-- shortlisted proposals are withdrawn.
create or replace function public.cancel_project(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_status public.project_status;
begin
  perform public.require_role('client');
  select status into v_status from public.projects
    where id = p_id and owner_id = (select auth.uid()) for update;
  if v_status is null then
    raise exception 'project_not_found' using errcode = 'P0002';
  end if;
  if v_status in ('cancelled', 'completed') then
    raise exception 'invalid_state' using errcode = '55000';
  end if;
  if exists (select 1 from public.contracts where project_id = p_id and status = 'active') then
    raise exception 'project_has_contract' using errcode = '55000';
  end if;
  update public.projects set status = 'cancelled' where id = p_id;
  update public.proposals set status = 'withdrawn', withdrawn_at = now()
    where project_id = p_id and status in ('pending', 'shortlisted');
end;
$$;

-- The author can withdraw while the proposal is pending or shortlisted.
create or replace function public.withdraw_proposal(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_status public.proposal_status;
begin
  perform public.require_role('developer');
  select status into v_status from public.proposals
    where id = p_id and developer_id = (select auth.uid()) for update;
  if v_status is null then
    raise exception 'proposal_not_found' using errcode = 'P0002';
  end if;
  if v_status not in ('pending', 'shortlisted') then
    raise exception 'invalid_state' using errcode = '55000';
  end if;
  update public.proposals set status = 'withdrawn', withdrawn_at = now() where id = p_id;
end;
$$;

-- Function privileges ----------------------------------------------------------------
revoke all on function public.contracts_freeze_terms() from public;
revoke all on function public.shortlist_proposal(uuid) from public;
revoke all on function public.reject_proposal(uuid) from public;
revoke all on function public.accept_proposal(uuid) from public;
revoke all on function public.confirm_completion(uuid) from public;
revoke all on function public.cancel_contract(uuid, text) from public;

grant execute on function public.shortlist_proposal(uuid) to authenticated;
grant execute on function public.reject_proposal(uuid) to authenticated;
grant execute on function public.accept_proposal(uuid) to authenticated;
grant execute on function public.confirm_completion(uuid) to authenticated;
grant execute on function public.cancel_contract(uuid, text) to authenticated;

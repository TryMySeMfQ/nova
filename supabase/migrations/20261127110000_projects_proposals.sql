-- Projects, moderation reviews and proposals. Phase 2B.
-- Spec: docs/specs/projects-proposals.md.
-- Decisions: D-04, D-05, D-23 (all projects paid), D-24 (1 to 10 slots), D-25 (review before
-- publishing), D-26 (proposal = message only, no edits). Provisional: Q22, Q23, Q24, Q26, Q27.
--
-- Security model:
--   * No client can INSERT, UPDATE or DELETE these tables. Every change goes through a
--     SECURITY DEFINER function that re-checks who is calling and the current state.
--   * Visitors see only published projects. Owners see their own. Moderators (with a
--     2FA session) see projects waiting for review.
--   * A proposal is visible only to its author and to the owner of the project.

create type public.project_status as enum
  ('draft', 'in_review', 'published', 'rejected', 'closed', 'cancelled');

create type public.proposal_status as enum ('pending', 'withdrawn');

create table public.projects (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 5 and 120),
  description text not null check (char_length(btrim(description)) between 20 and 5000),
  -- D-23: every project is paid. Amounts in BRL cents (Q22, provisional).
  remuneration_min_cents integer not null check (remuneration_min_cents > 0),
  remuneration_max_cents integer not null
    check (remuneration_max_cents >= remuneration_min_cents and remuneration_max_cents <= 1000000000),
  payment_note text check (payment_note is null or char_length(payment_note) <= 300),
  -- D-24. Independent from how many proposals the project receives (G-02).
  slots smallint not null default 1 check (slots between 1 and 10),
  status public.project_status not null default 'draft',
  submitted_at timestamptz,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  search tsvector generated always as (
    to_tsvector('portuguese', coalesce(title, '') || ' ' || coalesce(description, ''))
  ) stored
);

create index projects_published_idx on public.projects (published_at desc) where status = 'published';
create index projects_review_idx on public.projects (submitted_at) where status = 'in_review';
create index projects_owner_idx on public.projects (owner_id);
create index projects_search_idx on public.projects using gin (search);

create trigger projects_set_updated_at
  before update on public.projects
  for each row execute function public.set_updated_at();

-- Moderation history; the rejection reason lives here, not on the public row.
create table public.project_reviews (
  id bigint generated always as identity primary key,
  project_id uuid not null references public.projects (id) on delete cascade,
  reviewer_id uuid references auth.users (id) on delete set null,
  decision text not null check (decision in ('approved', 'rejected')),
  note text check (note is null or char_length(note) <= 1000),
  created_at timestamptz not null default now(),
  constraint project_reviews_rejection_needs_note
    check (decision = 'approved' or char_length(btrim(coalesce(note, ''))) >= 10)
);
create index project_reviews_project_idx on public.project_reviews (project_id, created_at desc);

create table public.proposals (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  developer_id uuid not null references public.profiles (id) on delete cascade,
  -- D-26: a single message, never edited. Limits are provisional (Q24).
  message text not null check (char_length(btrim(message)) between 20 and 2000),
  status public.proposal_status not null default 'pending',
  created_at timestamptz not null default now(),
  withdrawn_at timestamptz
);
-- Q24 (provisional): one active proposal per developer and project.
create unique index proposals_one_active
  on public.proposals (project_id, developer_id) where status = 'pending';
create index proposals_developer_idx on public.proposals (developer_id, created_at desc);
create index proposals_project_idx on public.proposals (project_id, created_at desc);

-- Privileges and RLS -----------------------------------------------------------
alter table public.projects enable row level security;
alter table public.project_reviews enable row level security;
alter table public.proposals enable row level security;

revoke all on public.projects from anon, authenticated;
revoke all on public.project_reviews from anon, authenticated;
revoke all on public.proposals from anon, authenticated;

grant select on public.projects to anon, authenticated;
grant select on public.project_reviews to authenticated;
grant select on public.proposals to authenticated;
grant select, insert, update, delete on public.projects to service_role;
grant select, insert, update, delete on public.project_reviews to service_role;
grant select, insert, update, delete on public.proposals to service_role;

-- projects
create policy projects_select_published
  on public.projects for select
  to anon, authenticated
  using (status = 'published');

create policy projects_select_own
  on public.projects for select
  to authenticated
  using (owner_id = (select auth.uid()));

create policy projects_select_for_review
  on public.projects for select
  to authenticated
  using (status = 'in_review' and public.has_staff_access());

-- project_reviews: the owner reads the reasons for their project; staff read all.
create policy project_reviews_select_owner
  on public.project_reviews for select
  to authenticated
  using (project_id in (select p.id from public.projects p where p.owner_id = (select auth.uid())));

create policy project_reviews_select_staff
  on public.project_reviews for select
  to authenticated
  using (public.has_staff_access());

-- proposals: author, or owner of the project.
create policy proposals_select_author
  on public.proposals for select
  to authenticated
  using (developer_id = (select auth.uid()));

create policy proposals_select_project_owner
  on public.proposals for select
  to authenticated
  using (project_id in (select p.id from public.projects p where p.owner_id = (select auth.uid())));

-- profiles: extra visibility that the workflow needs (Q27, provisional).
-- 1) The owner of a project sees the profile of whoever proposed to it.
create policy profiles_select_proposer_for_owner
  on public.profiles for select
  to authenticated
  using (
    exists (
      select 1
      from public.proposals pr
      join public.projects pj on pj.id = pr.project_id
      where pr.developer_id = profiles.id and pj.owner_id = (select auth.uid())
    )
  );

-- 2) Signed-in users see who owns a published project.
create policy profiles_select_owner_of_published_project
  on public.profiles for select
  to authenticated
  using (
    exists (
      select 1 from public.projects pj
      where pj.owner_id = profiles.id and pj.status = 'published'
    )
  );

-- 3) Moderators (2FA session) see who owns a project waiting for review.
create policy profiles_select_owner_for_review
  on public.profiles for select
  to authenticated
  using (
    public.has_staff_access()
    and exists (
      select 1 from public.projects pj
      where pj.owner_id = profiles.id and pj.status = 'in_review'
    )
  );

-- Functions (all writes) --------------------------------------------------------
create function public.require_role(p_role public.account_role)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null then
    raise exception 'unauthenticated' using errcode = '28000';
  end if;
  if not exists (
    select 1 from public.profiles where id = (select auth.uid()) and role = p_role
  ) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
end;
$$;

create function public.create_project(
  p_title text, p_description text, p_min_cents integer, p_max_cents integer,
  p_payment_note text, p_slots integer
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  perform public.require_role('client');
  insert into public.projects
    (owner_id, title, description, remuneration_min_cents, remuneration_max_cents, payment_note, slots)
  values
    ((select auth.uid()), btrim(p_title), btrim(p_description), p_min_cents, p_max_cents,
     nullif(btrim(coalesce(p_payment_note, '')), ''), p_slots)
  returning id into v_id;
  return v_id;
end;
$$;

-- Editing: draft/rejected change in place. A published project goes back to review
-- (Q23, provisional) so approved content cannot be swapped silently.
create function public.update_project(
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

create function public.submit_project(p_id uuid)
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
  if v_status not in ('draft', 'rejected') then
    raise exception 'invalid_state' using errcode = '55000';
  end if;
  update public.projects set status = 'in_review', submitted_at = now() where id = p_id;
end;
$$;

create function public.close_project(p_id uuid)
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
  if v_status <> 'published' then
    raise exception 'invalid_state' using errcode = '55000';
  end if;
  update public.projects set status = 'closed' where id = p_id;
end;
$$;

create function public.cancel_project(p_id uuid)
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
  if v_status = 'cancelled' then
    raise exception 'invalid_state' using errcode = '55000';
  end if;
  update public.projects set status = 'cancelled' where id = p_id;
  update public.proposals set status = 'withdrawn', withdrawn_at = now()
    where project_id = p_id and status = 'pending';
end;
$$;

-- Moderation: approve or reject a project waiting for review.
create function public.review_project(p_id uuid, p_approve boolean, p_note text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_status public.project_status;
  v_owner uuid;
begin
  if not public.has_staff_access() then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  select status, owner_id into v_status, v_owner from public.projects where id = p_id for update;
  if v_status is null then
    raise exception 'project_not_found' using errcode = 'P0002';
  end if;
  if v_status <> 'in_review' then
    raise exception 'invalid_state' using errcode = '55000';
  end if;
  if v_owner = (select auth.uid()) then
    raise exception 'cannot_review_own_project' using errcode = '42501';
  end if;

  insert into public.project_reviews (project_id, reviewer_id, decision, note)
  values (p_id, (select auth.uid()),
          case when p_approve then 'approved' else 'rejected' end,
          nullif(btrim(coalesce(p_note, '')), ''));

  update public.projects set
    status = case when p_approve then 'published'::public.project_status else 'rejected'::public.project_status end,
    published_at = case when p_approve then now() else null end
  where id = p_id;

  perform public.write_audit(
    case when p_approve then 'project.approve' else 'project.reject' end,
    'project', p_id::text, jsonb_build_object('has_note', nullif(btrim(coalesce(p_note, '')), '') is not null)
  );
end;
$$;

create function public.send_proposal(p_project_id uuid, p_message text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_status public.project_status;
  v_id uuid;
begin
  perform public.require_role('developer');
  select status into v_status from public.projects where id = p_project_id;
  if v_status is distinct from 'published' then
    raise exception 'project_not_open' using errcode = '55000';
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

create function public.withdraw_proposal(p_id uuid)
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
  if v_status <> 'pending' then
    raise exception 'invalid_state' using errcode = '55000';
  end if;
  update public.proposals set status = 'withdrawn', withdrawn_at = now() where id = p_id;
end;
$$;

-- Function privileges: only signed-in users can call them; each one re-checks the caller.
revoke all on function public.require_role(public.account_role) from public;
revoke all on function public.create_project(text, text, integer, integer, text, integer) from public;
revoke all on function public.update_project(uuid, text, text, integer, integer, text, integer) from public;
revoke all on function public.submit_project(uuid) from public;
revoke all on function public.close_project(uuid) from public;
revoke all on function public.cancel_project(uuid) from public;
revoke all on function public.review_project(uuid, boolean, text) from public;
revoke all on function public.send_proposal(uuid, text) from public;
revoke all on function public.withdraw_proposal(uuid) from public;

grant execute on function public.create_project(text, text, integer, integer, text, integer) to authenticated;
grant execute on function public.update_project(uuid, text, text, integer, integer, text, integer) to authenticated;
grant execute on function public.submit_project(uuid) to authenticated;
grant execute on function public.close_project(uuid) to authenticated;
grant execute on function public.cancel_project(uuid) to authenticated;
grant execute on function public.review_project(uuid, boolean, text) to authenticated;
grant execute on function public.send_proposal(uuid, text) to authenticated;
grant execute on function public.withdraw_proposal(uuid) to authenticated;
-- require_role is an internal helper and is intentionally not granted to API roles.

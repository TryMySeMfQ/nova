-- Workspace: tasks (issue #12, section 2.8 "quadro de tarefas"). Spec: docs/specs/novadev-areas.md.
-- Decision D-106: a task belongs to an already active contract, never its own hiring/candidatura
-- (closes item 5 of section 3). Whoever manages the contract — the client, or on the developer
-- side the individual developer or the team leader (same rule as confirm_completion/cancel_contract,
-- D-37/D-48, via is_contract_developer_side) — creates a task and assigns it directly to a current
-- contract participant. The assignee (or the manager) moves the task across the board; only the
-- manager edits, reassigns or deletes it. Calendar and reports read from this table later; no new
-- decision needed for those.
--
-- Security model (same as contracts and staff measures): no API role writes the table directly;
-- every change goes through a SECURITY DEFINER function that re-checks the caller and the contract.

create type public.task_status as enum ('todo', 'doing', 'done');

create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  contract_id uuid not null references public.contracts (id) on delete restrict,
  title text not null check (char_length(btrim(title)) between 1 and 200),
  description text check (description is null or char_length(description) <= 2000),
  status public.task_status not null default 'todo',
  assigned_to uuid references public.profiles (id) on delete set null,
  due_date date,
  created_by uuid not null references public.profiles (id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index tasks_contract_idx on public.tasks (contract_id, created_at);
create index tasks_assignee_idx on public.tasks (assigned_to);

create trigger tasks_set_updated_at
  before update on public.tasks
  for each row execute function public.set_updated_at();

-- Privileges and RLS --------------------------------------------------------------
alter table public.tasks enable row level security;

revoke all on public.tasks from anon, authenticated;
grant select on public.tasks to authenticated;
grant select, insert, update, delete on public.tasks to service_role;

create policy tasks_select_client
  on public.tasks for select to authenticated
  using (exists (select 1 from public.contracts c where c.id = tasks.contract_id and c.client_id = (select auth.uid())));

create policy tasks_select_participant
  on public.tasks for select to authenticated
  using (
    exists (
      select 1 from public.contract_participants cp
      where cp.contract_id = tasks.contract_id and cp.developer_id = (select auth.uid())
    )
  );

-- Functions -------------------------------------------------------------------------

-- The client, or the developer-side manager (individual developer or team leader), manages tasks.
create function public.is_contract_manager(p_contract_id uuid, p_uid uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.contracts where id = p_contract_id and client_id = p_uid)
      or public.is_contract_developer_side(p_contract_id, p_uid);
$$;

create function public.create_task(
  p_contract_id uuid, p_title text, p_description text, p_assigned_to uuid, p_due_date date
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_contract public.contracts%rowtype;
  v_id uuid;
begin
  if v_uid is null then
    raise exception 'unauthenticated' using errcode = '28000';
  end if;

  select * into v_contract from public.contracts where id = p_contract_id;
  if not found or not public.is_contract_manager(p_contract_id, v_uid) then
    raise exception 'contract_not_found' using errcode = 'P0002';
  end if;
  if v_contract.status <> 'active' then
    raise exception 'invalid_state' using errcode = '55000';
  end if;
  if p_assigned_to is not null and not exists (
    select 1 from public.contract_participants where contract_id = p_contract_id and developer_id = p_assigned_to
  ) then
    raise exception 'invalid_assignee' using errcode = '23514';
  end if;

  insert into public.tasks (contract_id, title, description, assigned_to, due_date, created_by)
  values (p_contract_id, btrim(p_title), nullif(btrim(coalesce(p_description, '')), ''), p_assigned_to, p_due_date, v_uid)
  returning id into v_id;
  return v_id;
end;
$$;

create function public.update_task(
  p_task_id uuid, p_title text, p_description text, p_assigned_to uuid, p_due_date date
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_task public.tasks%rowtype;
  v_contract public.contracts%rowtype;
begin
  if v_uid is null then
    raise exception 'unauthenticated' using errcode = '28000';
  end if;

  select * into v_task from public.tasks where id = p_task_id for update;
  if not found then
    raise exception 'task_not_found' using errcode = 'P0002';
  end if;
  select * into v_contract from public.contracts where id = v_task.contract_id;
  if not public.is_contract_manager(v_task.contract_id, v_uid) then
    raise exception 'task_not_found' using errcode = 'P0002';
  end if;
  if v_contract.status <> 'active' then
    raise exception 'invalid_state' using errcode = '55000';
  end if;
  if p_assigned_to is not null and not exists (
    select 1 from public.contract_participants where contract_id = v_task.contract_id and developer_id = p_assigned_to
  ) then
    raise exception 'invalid_assignee' using errcode = '23514';
  end if;

  update public.tasks set
    title = btrim(p_title),
    description = nullif(btrim(coalesce(p_description, '')), ''),
    assigned_to = p_assigned_to,
    due_date = p_due_date
  where id = p_task_id;
end;
$$;

-- The assignee moves their own task; the manager moves any task.
create function public.set_task_status(p_task_id uuid, p_status public.task_status)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_task public.tasks%rowtype;
  v_contract public.contracts%rowtype;
begin
  if v_uid is null then
    raise exception 'unauthenticated' using errcode = '28000';
  end if;

  select * into v_task from public.tasks where id = p_task_id for update;
  if not found then
    raise exception 'task_not_found' using errcode = 'P0002';
  end if;
  if not (v_task.assigned_to = v_uid or public.is_contract_manager(v_task.contract_id, v_uid)) then
    raise exception 'task_not_found' using errcode = 'P0002';
  end if;
  select * into v_contract from public.contracts where id = v_task.contract_id;
  if v_contract.status <> 'active' then
    raise exception 'invalid_state' using errcode = '55000';
  end if;

  update public.tasks set status = p_status where id = p_task_id;
end;
$$;

create function public.delete_task(p_task_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_task public.tasks%rowtype;
  v_contract public.contracts%rowtype;
begin
  if v_uid is null then
    raise exception 'unauthenticated' using errcode = '28000';
  end if;

  select * into v_task from public.tasks where id = p_task_id for update;
  if not found then
    raise exception 'task_not_found' using errcode = 'P0002';
  end if;
  select * into v_contract from public.contracts where id = v_task.contract_id;
  if not public.is_contract_manager(v_task.contract_id, v_uid) then
    raise exception 'task_not_found' using errcode = 'P0002';
  end if;
  if v_contract.status <> 'active' then
    raise exception 'invalid_state' using errcode = '55000';
  end if;

  delete from public.tasks where id = p_task_id;
end;
$$;

-- Function privileges ----------------------------------------------------------------
revoke all on function public.is_contract_manager(uuid, uuid) from public;
revoke all on function public.create_task(uuid, text, text, uuid, date) from public;
revoke all on function public.update_task(uuid, text, text, uuid, date) from public;
revoke all on function public.set_task_status(uuid, public.task_status) from public;
revoke all on function public.delete_task(uuid) from public;

grant execute on function public.is_contract_manager(uuid, uuid) to authenticated;
grant execute on function public.create_task(uuid, text, text, uuid, date) to authenticated;
grant execute on function public.update_task(uuid, text, text, uuid, date) to authenticated;
grant execute on function public.set_task_status(uuid, public.task_status) to authenticated;
grant execute on function public.delete_task(uuid) to authenticated;

-- Staff (moderator, administrator) and audit log. Phase 2A.
-- Spec: docs/specs/projects-proposals.md. Decisions: D-14, D-25, F-09. Provisional: Q25.
--
-- Security model:
--   * Staff access REQUIRES a two-factor session (JWT claim aal = 'aal2'), checked
--     in the database (has_staff_access), not only in the UI.
--   * No API role can write staff_members or audit_log directly. Changes go through
--     SECURITY DEFINER functions that re-check the caller.
--   * The first administrator is created outside the app (SQL run by the project
--     owner); there is no public path to staff privileges.

create type public.staff_role as enum ('moderator', 'administrator');

create table public.staff_members (
  user_id uuid primary key references auth.users (id) on delete cascade,
  role public.staff_role not null,
  granted_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);

create table public.audit_log (
  id bigint generated always as identity primary key,
  actor_id uuid references auth.users (id) on delete set null,
  action text not null check (char_length(action) between 1 and 80),
  target_type text not null check (char_length(target_type) between 1 and 40),
  target_id text not null check (char_length(target_id) between 1 and 80),
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- True only for a staff member (optionally with one of the given roles) whose
-- current session passed the second factor.
create function public.has_staff_access(
  p_roles public.staff_role[] default array['moderator', 'administrator']::public.staff_role[]
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
           select 1 from public.staff_members s
           where s.user_id = (select auth.uid()) and s.role = any (p_roles)
         )
     and coalesce((select auth.jwt()) ->> 'aal', '') = 'aal2';
$$;

-- Internal helper: records an audit entry. Not callable through the API.
create function public.write_audit(
  p_action text, p_target_type text, p_target_id text, p_details jsonb default '{}'::jsonb
)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.audit_log (actor_id, action, target_type, target_id, details)
  values ((select auth.uid()), p_action, p_target_type, p_target_id, coalesce(p_details, '{}'::jsonb));
$$;

-- Administrators grant a staff role by e-mail (requires 2FA session).
create function public.grant_staff_role(p_email text, p_role public.staff_role)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid;
begin
  if not public.has_staff_access(array['administrator']::public.staff_role[]) then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  select u.id into v_user from auth.users u where lower(u.email) = lower(btrim(p_email));
  if v_user is null then
    raise exception 'user_not_found' using errcode = 'P0002';
  end if;

  insert into public.staff_members (user_id, role, granted_by)
  values (v_user, p_role, (select auth.uid()))
  on conflict (user_id) do update set role = excluded.role, granted_by = excluded.granted_by;

  perform public.write_audit('staff.grant', 'user', v_user::text, jsonb_build_object('role', p_role));
end;
$$;

-- Administrators revoke staff access. They cannot revoke their own.
create function public.revoke_staff_role(p_user uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.has_staff_access(array['administrator']::public.staff_role[]) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_user = (select auth.uid()) then
    raise exception 'cannot_revoke_self' using errcode = '42501';
  end if;

  delete from public.staff_members where user_id = p_user;
  perform public.write_audit('staff.revoke', 'user', p_user::text);
end;
$$;

-- Privileges and RLS -----------------------------------------------------------
alter table public.staff_members enable row level security;
alter table public.audit_log enable row level security;

revoke all on public.staff_members from anon, authenticated;
revoke all on public.audit_log from anon, authenticated;

grant select on public.staff_members to authenticated;
grant select on public.audit_log to authenticated;
grant select, insert, update, delete on public.staff_members to service_role;
grant select, insert, update, delete on public.audit_log to service_role;

-- A staff member can see their own row (the app needs it to prompt for 2FA);
-- administrators with a 2FA session see all rows.
create policy staff_members_select_own
  on public.staff_members for select
  to authenticated
  using (user_id = (select auth.uid()));

create policy staff_members_select_admin
  on public.staff_members for select
  to authenticated
  using (public.has_staff_access(array['administrator']::public.staff_role[]));

create policy audit_log_select_admin
  on public.audit_log for select
  to authenticated
  using (public.has_staff_access(array['administrator']::public.staff_role[]));

-- Function privileges: nothing is callable by default.
revoke all on function public.has_staff_access(public.staff_role[]) from public;
revoke all on function public.write_audit(text, text, text, jsonb) from public;
revoke all on function public.grant_staff_role(text, public.staff_role) from public;
revoke all on function public.revoke_staff_role(uuid) from public;

grant execute on function public.has_staff_access(public.staff_role[]) to authenticated;
grant execute on function public.grant_staff_role(text, public.staff_role) to authenticated;
grant execute on function public.revoke_staff_role(uuid) to authenticated;

-- Lists staff with names and e-mails. Administrators with a 2FA session only.
create function public.list_staff()
returns table (
  user_id uuid, role public.staff_role, display_name text, email text, created_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.has_staff_access(array['administrator']::public.staff_role[]) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  return query
    select s.user_id, s.role, p.display_name, u.email::text, s.created_at
    from public.staff_members s
    join auth.users u on u.id = s.user_id
    left join public.profiles p on p.id = s.user_id
    order by s.created_at;
end;
$$;

revoke all on function public.list_staff() from public;
grant execute on function public.list_staff() to authenticated;

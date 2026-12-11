-- Company invites a public developer or team to a published project (spec 3.6/3.7, D-87).
-- An invitation is NOT a contract and NOT a proposal: it only asks the target to consider sending a proposal.
-- Accepting changes nothing else; the existing proposal flow does the rest. No payment is involved (D-95).
-- No API write: everything goes through the functions below.
create table public.project_invitations (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  owner_id uuid not null references public.profiles (id) on delete cascade,
  target_kind text not null check (target_kind in ('developer', 'team')),
  target_id uuid not null,
  message text check (message is null or char_length(btrim(message)) between 2 and 500),
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined', 'cancelled')),
  created_at timestamptz not null default now(),
  responded_at timestamptz
);
create unique index project_invitations_pending_uniq
  on public.project_invitations (project_id, target_kind, target_id) where status = 'pending';
create index project_invitations_owner_idx on public.project_invitations (owner_id, created_at desc);
create index project_invitations_target_idx on public.project_invitations (target_kind, target_id, created_at desc);

alter table public.project_invitations enable row level security;
revoke all on public.project_invitations from anon, authenticated;
grant select on public.project_invitations to authenticated;
grant select, insert, update, delete on public.project_invitations to service_role;
create policy project_invitations_select_owner on public.project_invitations for select to authenticated
  using (owner_id = (select auth.uid()));

-- Company: invite. The project must be the company's and published; the target must be public right now.
create function public.invite_to_project(p_project uuid, p_kind text, p_target uuid, p_message text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v_title text;
  v_notify uuid;
  v_message text := nullif(btrim(coalesce(p_message, '')), '');
begin
  perform public.require_role('client');
  select title into v_title from public.projects
    where id = p_project and owner_id = v_uid and status = 'published' for update;
  if not found then
    raise exception 'project_not_found' using errcode = 'P0002';
  end if;
  if p_kind not in ('developer', 'team') or p_target is null then
    raise exception 'target_not_found' using errcode = 'P0002';
  end if;
  if v_message is not null and char_length(v_message) not between 2 and 500 then
    raise exception 'invalid_message' using errcode = '23514';
  end if;

  if p_kind = 'developer' then
    select id into v_notify from public.profiles where id = p_target and role = 'developer' and is_public;
  else
    select leader_id into v_notify from public.teams where id = p_target and is_public;
  end if;
  if v_notify is null then
    raise exception 'target_not_found' using errcode = 'P0002';
  end if;

  if (select count(*) from public.project_invitations where project_id = p_project and status = 'pending') >= 20 then
    raise exception 'too_many_invitations' using errcode = '54000';
  end if;
  if exists (
    select 1 from public.project_invitations
    where project_id = p_project and target_kind = p_kind and target_id = p_target and status = 'pending'
  ) then
    raise exception 'already_invited' using errcode = '23505';
  end if;

  insert into public.project_invitations (project_id, owner_id, target_kind, target_id, message)
  values (p_project, v_uid, p_kind, p_target, v_message);
  perform public.notify(v_notify, 'project_invitation', 'Convite para um projeto', v_title, '/convites');
end;
$$;

-- Company: withdraw a pending invitation.
create function public.cancel_project_invitation(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public.require_role('client');
  update public.project_invitations set status = 'cancelled', responded_at = now()
    where id = p_id and owner_id = (select auth.uid()) and status = 'pending';
  if not found then
    raise exception 'invitation_not_found' using errcode = 'P0002';
  end if;
end;
$$;

-- Developer, or the leader of the invited team: answer. Answering changes nothing else.
create function public.respond_to_project_invitation(p_id uuid, p_accept boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v_owner uuid;
  v_title text;
  v_project uuid;
begin
  perform public.require_role('developer');
  select i.owner_id, i.project_id, p.title into v_owner, v_project, v_title
  from public.project_invitations i
  join public.projects p on p.id = i.project_id
  where i.id = p_id and i.status = 'pending'
    and ((i.target_kind = 'developer' and i.target_id = v_uid)
      or (i.target_kind = 'team' and exists (select 1 from public.teams t where t.id = i.target_id and t.leader_id = v_uid)))
  for update of i;
  if not found then
    raise exception 'invitation_not_found' using errcode = 'P0002';
  end if;
  update public.project_invitations
    set status = case when coalesce(p_accept, false) then 'accepted' else 'declined' end, responded_at = now()
    where id = p_id;
  perform public.notify(v_owner,
    case when coalesce(p_accept, false) then 'project_invitation_accepted' else 'project_invitation_declined' end,
    case when coalesce(p_accept, false) then 'Convite aceito' else 'Convite recusado' end,
    v_title, '/meus-projetos/' || v_project);
end;
$$;

-- Developer: invitations to me or to teams I lead (newest 50). Only projects still published are shown as open.
create function public.list_my_project_invitations()
returns table (
  id uuid, project_id uuid, project_title text, project_status text, company_name text,
  message text, status text, created_at timestamptz, target_kind text, team_id uuid, team_name text
)
language sql stable security definer set search_path = '' as $$
  select i.id, i.project_id, p.title, p.status::text, o.display_name, i.message, i.status, i.created_at,
         i.target_kind, t.id, t.name
  from public.project_invitations i
  join public.projects p on p.id = i.project_id
  join public.profiles o on o.id = i.owner_id
  left join public.teams t on i.target_kind = 'team' and t.id = i.target_id
  where (i.target_kind = 'developer' and i.target_id = (select auth.uid()))
     or (i.target_kind = 'team' and t.leader_id = (select auth.uid()))
  order by i.created_at desc
  limit 50;
$$;

-- Company: the invitations of one of its projects, with the name of whom was invited.
create function public.list_project_invitations(p_project uuid)
returns table (id uuid, target_kind text, target_id uuid, target_name text, message text, status text, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select i.id, i.target_kind, i.target_id,
         case i.target_kind when 'developer' then (select display_name from public.profiles where id = i.target_id)
                            else (select name from public.teams where id = i.target_id) end,
         i.message, i.status, i.created_at
  from public.project_invitations i
  where i.project_id = p_project and i.owner_id = (select auth.uid())
  order by i.created_at desc;
$$;

revoke all on function public.invite_to_project(uuid, text, uuid, text), public.cancel_project_invitation(uuid),
  public.respond_to_project_invitation(uuid, boolean), public.list_my_project_invitations(),
  public.list_project_invitations(uuid) from public;
grant execute on function public.invite_to_project(uuid, text, uuid, text), public.cancel_project_invitation(uuid),
  public.respond_to_project_invitation(uuid, boolean), public.list_my_project_invitations(),
  public.list_project_invitations(uuid) to authenticated;

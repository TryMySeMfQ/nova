-- Phases 5 and 6: reports and moderation actions, project comments, 1:1 chat.
-- Spec: docs/specs/teams-moderation-chat.md. Decisions D-49 to D-56.
-- Same security model as before: no API role writes these tables; all writes go through
-- SECURITY DEFINER functions that re-check the caller. Staff read private chat only
-- through an open report about one of its messages, and that read is audited (D-53).

create type public.report_target as enum ('profile', 'project', 'proposal', 'comment', 'message');
create type public.report_reason as enum ('spam', 'abuse', 'fraud', 'inappropriate', 'other');
create type public.report_status as enum ('open', 'resolved', 'dismissed');

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid references public.profiles (id) on delete set null,
  target_type public.report_target not null,
  target_id uuid not null,
  reason public.report_reason not null,
  details text check (details is null or char_length(details) <= 1000),
  status public.report_status not null default 'open',
  resolved_by uuid references auth.users (id) on delete set null,
  resolution_note text check (resolution_note is null or char_length(resolution_note) <= 1000),
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);
create unique index reports_one_open_per_reporter
  on public.reports (reporter_id, target_type, target_id) where status = 'open';
create index reports_queue_idx on public.reports (created_at) where status = 'open';

create table public.project_comments (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  author_id uuid not null references public.profiles (id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 1000),
  created_at timestamptz not null default now(),
  deleted_at timestamptz,
  hidden_at timestamptz
);
create index project_comments_project_idx on public.project_comments (project_id, created_at);

create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  proposal_id uuid not null unique references public.proposals (id) on delete cascade,
  client_id uuid not null references public.profiles (id) on delete cascade,
  developer_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now()
);
create index conversations_client_idx on public.conversations (client_id);
create index conversations_developer_idx on public.conversations (developer_id);

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  sender_id uuid not null references public.profiles (id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index messages_conversation_idx on public.messages (conversation_id, created_at);

-- RLS helpers ---------------------------------------------------------------------------
create function public.is_conversation_party(p_conversation_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.conversations
    where id = p_conversation_id
      and (client_id = (select auth.uid()) or developer_id = (select auth.uid()))
  );
$$;
create function public.project_shows_comments(p_project_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.projects
    where id = p_project_id and status in ('published', 'in_progress', 'completed')
  );
$$;
revoke all on function public.is_conversation_party(uuid), public.project_shows_comments(uuid) from public;
grant execute on function public.is_conversation_party(uuid), public.project_shows_comments(uuid) to authenticated;

-- Privileges and RLS ----------------------------------------------------------------------
alter table public.reports enable row level security;
alter table public.project_comments enable row level security;
alter table public.conversations enable row level security;
alter table public.messages enable row level security;
revoke all on public.reports, public.project_comments, public.conversations, public.messages from anon, authenticated;
grant select on public.reports, public.project_comments, public.conversations, public.messages to authenticated;
grant select, insert, update, delete on public.reports, public.project_comments,
  public.conversations, public.messages to service_role;

create policy reports_select_own on public.reports for select to authenticated
  using (reporter_id = (select auth.uid()));
create policy reports_select_staff on public.reports for select to authenticated
  using (public.has_staff_access());

-- Comments are visible to signed-in users, on projects that are public or already hired.
create policy comments_select_visible on public.project_comments for select to authenticated
  using (hidden_at is null and deleted_at is null and public.project_shows_comments(project_id));
create policy comments_select_staff on public.project_comments for select to authenticated
  using (public.has_staff_access());

create policy conversations_select_party on public.conversations for select to authenticated
  using (client_id = (select auth.uid()) or developer_id = (select auth.uid()));
create policy messages_select_party on public.messages for select to authenticated
  using (public.is_conversation_party(conversation_id));

-- Names shown next to comments and in chats.
create policy profiles_select_comment_author on public.profiles for select to authenticated
  using (exists (
    select 1 from public.project_comments c
    where c.author_id = profiles.id and c.hidden_at is null and c.deleted_at is null
  ));
create policy profiles_select_conversation_peer on public.profiles for select to authenticated
  using (exists (
    select 1 from public.conversations c
    where (c.client_id = profiles.id and c.developer_id = (select auth.uid()))
       or (c.developer_id = profiles.id and c.client_id = (select auth.uid()))
  ));

-- Reports ---------------------------------------------------------------------------------
create function public.create_report(
  p_type public.report_target, p_target_id uuid, p_reason public.report_reason, p_details text
)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v_ok boolean;
  v_id uuid;
begin
  if v_uid is null then
    raise exception 'unauthenticated' using errcode = '28000';
  end if;
  if not exists (select 1 from public.profiles where id = v_uid) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if (select count(*) from public.reports where reporter_id = v_uid and status = 'open') >= 20 then
    raise exception 'too_many_reports' using errcode = '54000';
  end if;

  -- The reporter must be able to see the target; the target cannot be their own.
  v_ok := case p_type
    when 'profile' then exists (select 1 from public.profiles where id = p_target_id and id <> v_uid)
    when 'project' then exists (
      select 1 from public.projects
      where id = p_target_id and owner_id <> v_uid and status in ('published', 'in_progress', 'completed'))
    when 'proposal' then exists (
      select 1 from public.proposals pr join public.projects pj on pj.id = pr.project_id
      where pr.id = p_target_id and pj.owner_id = v_uid)
    when 'comment' then exists (
      select 1 from public.project_comments c
      where c.id = p_target_id and c.author_id <> v_uid and c.hidden_at is null and c.deleted_at is null
        and public.project_shows_comments(c.project_id))
    when 'message' then exists (
      select 1 from public.messages m join public.conversations cv on cv.id = m.conversation_id
      where m.id = p_target_id and m.sender_id <> v_uid
        and (cv.client_id = v_uid or cv.developer_id = v_uid))
    else false end;
  if not v_ok then
    raise exception 'target_not_found' using errcode = 'P0002';
  end if;

  begin
    insert into public.reports (reporter_id, target_type, target_id, reason, details)
    values (v_uid, p_type, p_target_id, p_reason, nullif(btrim(coalesce(p_details, '')), ''))
    returning id into v_id;
  exception when unique_violation then
    raise exception 'already_reported' using errcode = '23505';
  end;
  return v_id;
end;
$$;

-- Staff decides a report. Actions: dismiss, resolve (no content change), hide_comment,
-- takedown_project. A note of 10+ characters is always required. Audited.
create function public.resolve_report(p_id uuid, p_action text, p_note text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_report public.reports%rowtype;
  v_note text := btrim(coalesce(p_note, ''));
  v_project public.project_status;
begin
  if not public.has_staff_access() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_action not in ('dismiss', 'resolve', 'hide_comment', 'takedown_project') then
    raise exception 'invalid action' using errcode = '23514';
  end if;
  if char_length(v_note) < 10 or char_length(v_note) > 1000 then
    raise exception 'reason_required' using errcode = '23514';
  end if;

  select * into v_report from public.reports where id = p_id for update;
  if not found then
    raise exception 'report_not_found' using errcode = 'P0002';
  end if;
  if v_report.status <> 'open' then
    raise exception 'invalid_state' using errcode = '55000';
  end if;

  if p_action = 'hide_comment' then
    if v_report.target_type <> 'comment' then
      raise exception 'invalid_state' using errcode = '55000';
    end if;
    update public.project_comments set hidden_at = now() where id = v_report.target_id;
  elsif p_action = 'takedown_project' then
    if v_report.target_type <> 'project' then
      raise exception 'invalid_state' using errcode = '55000';
    end if;
    select status into v_project from public.projects where id = v_report.target_id for update;
    if v_project is null then
      raise exception 'project_not_found' using errcode = 'P0002';
    end if;
    if exists (select 1 from public.contracts where project_id = v_report.target_id and status = 'active') then
      raise exception 'project_has_contract' using errcode = '55000';
    end if;
    update public.projects set status = 'cancelled' where id = v_report.target_id and status <> 'completed';
    update public.proposals set status = 'withdrawn', withdrawn_at = now()
      where project_id = v_report.target_id and status in ('pending', 'shortlisted');
  end if;

  update public.reports set
    status = case when p_action = 'dismiss' then 'dismissed'::public.report_status else 'resolved'::public.report_status end,
    resolved_by = (select auth.uid()), resolution_note = v_note, resolved_at = now()
  where id = p_id;

  perform public.write_audit('report.' || p_action, 'report', p_id::text,
    jsonb_build_object('target_type', v_report.target_type, 'target_id', v_report.target_id));
end;
$$;

-- Staff read a chat only through an open report about one of its messages. Audited (D-53).
create function public.staff_read_reported_conversation(p_report_id uuid)
returns table (id uuid, sender_id uuid, body text, created_at timestamptz)
language plpgsql security definer set search_path = '' as $$
declare
  v_conversation uuid;
begin
  if not public.has_staff_access() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select m.conversation_id into v_conversation
    from public.reports r join public.messages m on m.id = r.target_id
    where r.id = p_report_id and r.target_type = 'message' and r.status = 'open';
  if v_conversation is null then
    raise exception 'report_not_found' using errcode = 'P0002';
  end if;
  perform public.write_audit('conversation.read', 'report', p_report_id::text,
    jsonb_build_object('conversation_id', v_conversation));
  return query
    select m.id, m.sender_id, m.body, m.created_at from public.messages m
    where m.conversation_id = v_conversation order by m.created_at desc limit 100;
end;
$$;

-- Comments --------------------------------------------------------------------------------
create function public.post_comment(p_project_id uuid, p_body text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v_id uuid;
begin
  if v_uid is null then
    raise exception 'unauthenticated' using errcode = '28000';
  end if;
  if not exists (select 1 from public.profiles where id = v_uid) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if not exists (select 1 from public.projects where id = p_project_id and status = 'published') then
    raise exception 'project_not_open' using errcode = '55000';
  end if;
  -- Basic anti-spam: at most 5 comments per minute per person.
  if (select count(*) from public.project_comments
      where author_id = v_uid and created_at > now() - interval '1 minute') >= 5 then
    raise exception 'rate_limited' using errcode = '54000';
  end if;
  insert into public.project_comments (project_id, author_id, body)
  values (p_project_id, v_uid, btrim(p_body)) returning id into v_id;
  return v_id;
end;
$$;

create function public.delete_comment(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.project_comments set deleted_at = now()
    where id = p_id and author_id = (select auth.uid()) and deleted_at is null;
  if not found then
    raise exception 'comment_not_found' using errcode = 'P0002';
  end if;
end;
$$;

-- Chat ------------------------------------------------------------------------------------
-- A conversation exists only around a proposal (D-52): between the project owner and the
-- proposal author (the leader, for team proposals).
create function public.start_conversation(p_proposal_id uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v_proposal public.proposals%rowtype;
  v_owner uuid;
  v_id uuid;
begin
  if v_uid is null then
    raise exception 'unauthenticated' using errcode = '28000';
  end if;
  select * into v_proposal from public.proposals where id = p_proposal_id;
  if not found then
    raise exception 'proposal_not_found' using errcode = 'P0002';
  end if;
  select owner_id into v_owner from public.projects where id = v_proposal.project_id;
  if v_uid not in (v_owner, v_proposal.developer_id) then
    raise exception 'proposal_not_found' using errcode = 'P0002';
  end if;
  if v_proposal.status not in ('pending', 'shortlisted', 'accepted') then
    raise exception 'conversation_closed' using errcode = '55000';
  end if;
  insert into public.conversations (proposal_id, client_id, developer_id)
  values (p_proposal_id, v_owner, v_proposal.developer_id)
  on conflict (proposal_id) do nothing;
  select id into v_id from public.conversations where proposal_id = p_proposal_id;
  return v_id;
end;
$$;

create function public.send_message(p_conversation_id uuid, p_body text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v_conv public.conversations%rowtype;
  v_status public.proposal_status;
  v_id uuid;
begin
  if v_uid is null then
    raise exception 'unauthenticated' using errcode = '28000';
  end if;
  select * into v_conv from public.conversations
    where id = p_conversation_id and (client_id = v_uid or developer_id = v_uid);
  if not found then
    raise exception 'conversation_not_found' using errcode = 'P0002';
  end if;
  select status into v_status from public.proposals where id = v_conv.proposal_id;
  if v_status not in ('pending', 'shortlisted', 'accepted') then
    raise exception 'conversation_closed' using errcode = '55000';
  end if;
  if (select count(*) from public.messages
      where sender_id = v_uid and created_at > now() - interval '1 minute') >= 20 then
    raise exception 'rate_limited' using errcode = '54000';
  end if;
  insert into public.messages (conversation_id, sender_id, body)
  values (p_conversation_id, v_uid, btrim(p_body)) returning id into v_id;
  return v_id;
end;
$$;

revoke all on function public.create_report(public.report_target, uuid, public.report_reason, text),
  public.resolve_report(uuid, text, text), public.staff_read_reported_conversation(uuid),
  public.post_comment(uuid, text), public.delete_comment(uuid),
  public.start_conversation(uuid), public.send_message(uuid, text) from public;
grant execute on function public.create_report(public.report_target, uuid, public.report_reason, text),
  public.resolve_report(uuid, text, text), public.staff_read_reported_conversation(uuid),
  public.post_comment(uuid, text), public.delete_comment(uuid),
  public.start_conversation(uuid), public.send_message(uuid, text) to authenticated;

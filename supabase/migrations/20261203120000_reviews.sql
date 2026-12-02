-- Bilateral reviews of completed contracts (D-09, F-06, Q10).
-- Spec: docs/specs/reviews-notifications.md. Decisions: D-57 to D-60.
--
-- Rules: only after a contract is `completed`; only between the contractor and the
-- developers hired (teammates do not review each other); one review per person reviewed;
-- 1 to 5 stars and an optional comment; a 14-day window after completion. To avoid
-- retaliation a review stays private to its author until the other side has also
-- reviewed or the window ends. Reviews can be reported and hidden by the moderation.
--
-- Security model: no API role writes the table; submit_review revalidates everything.

create table public.reviews (
  id uuid primary key default gen_random_uuid(),
  contract_id uuid not null references public.contracts (id) on delete restrict,
  reviewer_id uuid not null references public.profiles (id) on delete cascade,
  reviewee_id uuid not null references public.profiles (id) on delete cascade,
  rating smallint not null check (rating between 1 and 5),
  comment text check (comment is null or char_length(btrim(comment)) between 1 and 1000),
  hidden_at timestamptz,
  created_at timestamptz not null default now(),
  constraint reviews_no_self_review check (reviewer_id <> reviewee_id),
  constraint reviews_one_per_pair unique (contract_id, reviewer_id, reviewee_id)
);
create index reviews_reviewee_idx on public.reviews (reviewee_id, created_at desc);

-- True once the window is over or the person reviewed has also reviewed the reviewer.
create function public.review_is_published(p_review uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from public.reviews r
    join public.contracts c on c.id = r.contract_id
    where r.id = p_review and c.status = 'completed'
      and (
        c.completed_at + interval '14 days' <= now()
        or exists (
          select 1 from public.reviews b
          where b.contract_id = r.contract_id
            and b.reviewer_id = r.reviewee_id and b.reviewee_id = r.reviewer_id
        )
      )
  );
$$;

-- Published, not hidden and about a public developer profile: anyone can read it.
create function public.review_is_public(p_review uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from public.reviews r
    join public.profiles p on p.id = r.reviewee_id
    where r.id = p_review and r.hidden_at is null
      and p.role = 'developer' and p.is_public
      and public.review_is_published(r.id)
  );
$$;

create function public.is_review_peer(p_profile uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.reviews r
    where r.reviewer_id = p_profile and r.reviewee_id = (select auth.uid())
      and r.hidden_at is null and public.review_is_published(r.id)
  );
$$;

alter table public.reviews enable row level security;
revoke all on public.reviews from anon, authenticated;
grant select on public.reviews to anon, authenticated;
grant select, insert, update, delete on public.reviews to service_role;

create policy reviews_select_author on public.reviews for select to authenticated
  using (reviewer_id = (select auth.uid()));
create policy reviews_select_reviewee on public.reviews for select to authenticated
  using (reviewee_id = (select auth.uid()) and hidden_at is null and public.review_is_published(id));
create policy reviews_select_public on public.reviews for select to anon, authenticated
  using (public.review_is_public(id));
create policy reviews_select_staff on public.reviews for select to authenticated
  using (public.has_staff_access());

-- The person reviewed can see who reviewed them, once the review is published.
create policy profiles_select_review_peer on public.profiles for select to authenticated
  using (public.is_review_peer(id));

create function public.submit_review(p_contract uuid, p_reviewee uuid, p_rating integer, p_comment text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  c public.contracts%rowtype;
  v_is_client boolean;
  v_is_dev boolean;
  v_id uuid;
begin
  if v_uid is null then
    raise exception 'unauthenticated' using errcode = '28000';
  end if;
  select * into c from public.contracts where id = p_contract;
  if not found then
    raise exception 'contract_not_found' using errcode = 'P0002';
  end if;
  v_is_client := c.client_id = v_uid;
  v_is_dev := exists (select 1 from public.contract_participants
                      where contract_id = p_contract and developer_id = v_uid);
  if not (v_is_client or v_is_dev) then
    raise exception 'contract_not_found' using errcode = 'P0002';
  end if;
  if c.status <> 'completed' then
    raise exception 'contract_not_completed' using errcode = '55000';
  end if;
  if c.completed_at + interval '14 days' <= now() then
    raise exception 'review_window_closed' using errcode = '55000';
  end if;
  -- Contractor reviews a developer hired; a developer reviews the contractor.
  if v_is_client then
    if not exists (select 1 from public.contract_participants
                   where contract_id = p_contract and developer_id = p_reviewee) then
      raise exception 'invalid_reviewee' using errcode = '42501';
    end if;
  elsif p_reviewee is distinct from c.client_id then
    raise exception 'invalid_reviewee' using errcode = '42501';
  end if;
  if p_rating is null or p_rating not between 1 and 5 then
    raise exception 'invalid_rating' using errcode = '23514';
  end if;

  begin
    insert into public.reviews (contract_id, reviewer_id, reviewee_id, rating, comment)
    values (p_contract, v_uid, p_reviewee, p_rating, nullif(btrim(coalesce(p_comment, '')), ''))
    returning id into v_id;
  exception when unique_violation then
    raise exception 'already_reviewed' using errcode = '23505';
  end;
  return v_id;
end;
$$;

-- Average and count of published reviews about a public developer profile.
create function public.developer_rating(p_developer uuid)
returns table (average numeric, total integer)
language sql stable security definer set search_path = '' as $$
  select round(avg(r.rating)::numeric, 1), count(*)::integer
  from public.reviews r
  join public.profiles p on p.id = r.reviewee_id
  where r.reviewee_id = p_developer and p.role = 'developer' and p.is_public
    and r.hidden_at is null and public.review_is_published(r.id);
$$;

revoke all on function public.review_is_published(uuid), public.review_is_public(uuid),
  public.is_review_peer(uuid), public.submit_review(uuid, uuid, integer, text),
  public.developer_rating(uuid) from public;
grant execute on function public.review_is_published(uuid), public.review_is_public(uuid),
  public.is_review_peer(uuid) to anon, authenticated;
grant execute on function public.submit_review(uuid, uuid, integer, text) to authenticated;
grant execute on function public.developer_rating(uuid) to anon, authenticated;

-- Reports and moderation: `review` becomes a target and `hide_review` an action.
-- Redefinitions of the phase 5 functions (same signatures, so grants are kept).

create or replace function public.create_report(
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
    when 'review' then exists (
      select 1 from public.reviews rv
      where rv.id = p_target_id and rv.reviewee_id = v_uid and rv.hidden_at is null
        and public.review_is_published(rv.id))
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

create or replace function public.resolve_report(p_id uuid, p_action text, p_note text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_report public.reports%rowtype;
  v_note text := btrim(coalesce(p_note, ''));
  v_project public.project_status;
begin
  if not public.has_staff_access() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_action not in ('dismiss', 'resolve', 'hide_comment', 'takedown_project', 'hide_review') then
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
  elsif p_action = 'hide_review' then
    if v_report.target_type <> 'review' then
      raise exception 'invalid_state' using errcode = '55000';
    end if;
    update public.reviews set hidden_at = now() where id = v_report.target_id;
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

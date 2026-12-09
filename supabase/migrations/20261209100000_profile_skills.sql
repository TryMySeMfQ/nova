-- Profile skill tags (skills of each developer), developer search and team invitation by profile.
-- Spec: docs/specs/skills-tags.md. Decisions D-73 to D-82. ADR 0008.
-- Same security model as phases 2B to 6: no API role writes the table; every change goes
-- through a SECURITY DEFINER function that re-checks the caller. A tag is a row of the
-- curated `skills` catalog (D-73), with no level (D-74).

create table public.profile_skills (
  profile_id uuid not null references public.profiles (id) on delete cascade,
  skill_id uuid not null references public.skills (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (profile_id, skill_id)
);
create index profile_skills_skill_idx on public.profile_skills (skill_id, profile_id);

-- Privileges and RLS ---------------------------------------------------------------------
alter table public.profile_skills enable row level security;
revoke all on public.profile_skills from anon, authenticated;
grant select on public.profile_skills to anon, authenticated;
grant select, insert, update, delete on public.profile_skills to service_role;

-- A tag follows the visibility of its profile (D-06): public for a public developer
-- profile, always visible to the owner. Reading `profiles` here goes through its own RLS.
create policy profile_skills_select_public on public.profile_skills for select to anon, authenticated
  using (exists (
    select 1 from public.profiles p
    where p.id = profile_skills.profile_id and p.role = 'developer' and p.is_public
  ));
create policy profile_skills_select_own on public.profile_skills for select to authenticated
  using (profile_id = (select auth.uid()));

-- Functions ------------------------------------------------------------------------------

-- Replaces the caller's tags with exactly the given set, in one transaction (D-76: at most 15).
create function public.set_profile_skills(p_skill_ids uuid[])
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v_ids uuid[] := coalesce(p_skill_ids, '{}');
begin
  perform public.require_role('developer');
  if exists (select 1 from unnest(v_ids) as x where x is null) then
    raise exception 'invalid_skills' using errcode = '23514';
  end if;
  if cardinality(v_ids) > 15 then
    raise exception 'too_many_skills' using errcode = '23514';
  end if;
  if (select count(distinct x) from unnest(v_ids) as x) <> cardinality(v_ids)
     or (select count(*) from public.skills s where s.id = any (v_ids)) <> cardinality(v_ids) then
    raise exception 'invalid_skills' using errcode = '23514';
  end if;

  -- Serialises concurrent saves of the same profile.
  perform 1 from public.profiles where id = v_uid for update;

  delete from public.profile_skills where profile_id = v_uid and skill_id <> all (v_ids);
  insert into public.profile_skills (profile_id, skill_id)
    select v_uid, x from unnest(v_ids) as x
    on conflict do nothing;
end;
$$;

-- Directory of public developers filtered by skill slugs (D-77: must have ALL of them).
-- SECURITY INVOKER, and it filters `is_public` itself: team and invitation policies let some
-- users read private profiles, which must never appear in a search. Signed-in users only (D-78).
-- A slug that is not in the catalog returns no rows (the application removes unknown slugs first).
-- Newest members first, no ranking by XP (D-80). At most 5 filters and 48 rows per page.
create function public.search_developers(
  p_skill_slugs text[] default '{}',
  p_limit integer default 24,
  p_offset integer default 0
)
returns table (
  id uuid,
  display_name text,
  bio text,
  created_at timestamptz,
  skills jsonb,
  total_count bigint
)
language plpgsql stable security invoker set search_path = '' as $$
declare
  v_slugs text[];
  v_ids uuid[];
  v_limit integer := greatest(1, least(coalesce(p_limit, 24), 48));
  v_offset integer := greatest(0, coalesce(p_offset, 0));
begin
  if (select auth.uid()) is null then
    raise exception 'unauthenticated' using errcode = '28000';
  end if;
  select coalesce(array_agg(distinct x), '{}') into v_slugs
    from unnest(coalesce(p_skill_slugs, '{}')) as x where x is not null;
  if cardinality(v_slugs) > 5 then
    raise exception 'too_many_filters' using errcode = '23514';
  end if;
  select coalesce(array_agg(s.id), '{}') into v_ids from public.skills s where s.slug = any (v_slugs);
  if cardinality(v_ids) <> cardinality(v_slugs) then
    return;
  end if;

  return query
    select
      p.id, p.display_name, p.bio, p.created_at,
      coalesce((
        select jsonb_agg(jsonb_build_object('slug', s.slug, 'name', s.name, 'category', s.category)
                         order by s.category, s.name)
        from public.profile_skills ps join public.skills s on s.id = ps.skill_id
        where ps.profile_id = p.id
      ), '[]'::jsonb),
      count(*) over ()
    from public.profiles p
    where p.role = 'developer' and p.is_public
      and (
        cardinality(v_ids) = 0
        or (select count(*) from public.profile_skills ps
            where ps.profile_id = p.id and ps.skill_id = any (v_ids)) = cardinality(v_ids)
      )
    order by p.created_at desc, p.id
    limit v_limit offset v_offset;
end;
$$;

-- Same search for a team leader (D-79), also telling whether each person can be invited.
create function public.search_developers_for_team(
  p_team_id uuid,
  p_skill_slugs text[] default '{}',
  p_limit integer default 24,
  p_offset integer default 0
)
returns table (
  id uuid,
  display_name text,
  bio text,
  created_at timestamptz,
  skills jsonb,
  total_count bigint,
  invite_state text
)
language plpgsql stable security invoker set search_path = '' as $$
begin
  -- Only developers lead teams, so the leadership check also refuses clients and visitors.
  -- (require_role is not callable from a SECURITY INVOKER function.)
  if not public.is_team_leader(p_team_id) then
    raise exception 'team_not_found' using errcode = 'P0002';
  end if;

  return query
    select
      d.id, d.display_name, d.bio, d.created_at, d.skills, d.total_count,
      case
        when exists (select 1 from public.team_members tm where tm.team_id = p_team_id and tm.developer_id = d.id)
          then 'member'
        when exists (
          select 1 from public.team_invitations i
          where i.team_id = p_team_id and i.invitee_id = d.id and i.status = 'pending' and i.expires_at > now()
        ) then 'invited'
        else 'available'
      end
    from public.search_developers(p_skill_slugs, p_limit, p_offset) d;
end;
$$;

-- Invites a public developer found through the search. Mirrors invite_to_team (D-44, D-45):
-- leader only, up to 10 people counting pending invitations, 7-day validity.
-- Returns true when an invitation is pending for the target (created now or already there) and
-- false when the target is not eligible (not a public developer, the leader, already a member,
-- unknown id). It never says WHY, so it reveals nothing beyond what the search already showed.
create function public.invite_to_team_by_profile(p_team_id uuid, p_profile_id uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  v_members integer;
  v_pending integer;
begin
  perform public.require_role('developer');
  perform 1 from public.teams where id = p_team_id and leader_id = (select auth.uid()) for update;
  if not found then
    raise exception 'team_not_found' using errcode = 'P0002';
  end if;

  if p_profile_id is null or p_profile_id = (select auth.uid())
     or not exists (
       select 1 from public.profiles p where p.id = p_profile_id and p.role = 'developer' and p.is_public
     )
     or exists (select 1 from public.team_members where team_id = p_team_id and developer_id = p_profile_id) then
    return false;
  end if;

  -- Old, unanswered invitations no longer block a new one.
  update public.team_invitations set status = 'cancelled', responded_at = now()
    where team_id = p_team_id and invitee_id = p_profile_id and status = 'pending' and expires_at <= now();

  select count(*) into v_members from public.team_members where team_id = p_team_id;
  select count(*) into v_pending from public.team_invitations
    where team_id = p_team_id and status = 'pending' and expires_at > now();
  if v_members + v_pending >= 10 then
    raise exception 'team_full' using errcode = '55000';
  end if;

  insert into public.team_invitations (team_id, invitee_id, invited_by)
  values (p_team_id, p_profile_id, (select auth.uid()))
  on conflict (team_id, invitee_id) where status = 'pending' do nothing;
  return true;
end;
$$;

revoke all on function public.set_profile_skills(uuid[]),
  public.search_developers(text[], integer, integer),
  public.search_developers_for_team(uuid, text[], integer, integer),
  public.invite_to_team_by_profile(uuid, uuid) from public;
grant execute on function public.set_profile_skills(uuid[]),
  public.search_developers(text[], integer, integer),
  public.search_developers_for_team(uuid, text[], integer, integer),
  public.invite_to_team_by_profile(uuid, uuid) to authenticated;

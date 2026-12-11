-- Team public profile (spec docs/specs/novadev-areas.md, section 5.2; D-84, D-86).
-- New migration: earlier ones are never edited.
--   * A team stays private until its leadership fills the profile and publishes it: publishing needs a
--     description (the database enforces it). Existing teams start private.
--   * Public reads go through SECURITY DEFINER functions that return only public columns. The `teams`
--     table itself is NOT opened to visitors (that would expose leader_id).
--   * A member appears on the public page only if they chose to (`show_public`, default false).
--   * Technologies are rows of the skills catalog (D-73), at most 15, written only by the leadership.

alter table public.teams
  add column description text check (description is null or char_length(btrim(description)) between 20 and 500),
  add column specialties text[] check (
    specialties is null
    or (cardinality(specialties) between 1 and 8 and array_position(specialties, null) is null
        and char_length(array_to_string(specialties, '')) <= 240)
  ),
  add column availability text check (availability in ('available', 'busy', 'unavailable')),
  add column work_mode text check (work_mode in ('remote', 'hybrid', 'onsite')),
  add column location text check (location is null or char_length(btrim(location)) between 2 and 80),
  add column is_public boolean not null default false,
  add constraint teams_public_needs_description check (not is_public or description is not null);

alter table public.team_members add column show_public boolean not null default false;

create table public.team_skills (
  team_id uuid not null references public.teams (id) on delete cascade,
  skill_id uuid not null references public.skills (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (team_id, skill_id)
);
create index team_skills_skill_idx on public.team_skills (skill_id, team_id);

alter table public.team_skills enable row level security;
revoke all on public.team_skills from anon, authenticated;
grant select on public.team_skills to authenticated;
grant select, insert, update, delete on public.team_skills to service_role;

-- Members read their own team's technologies (to edit); everyone else goes through public_team_skills().
create policy team_skills_select_member on public.team_skills for select to authenticated
  using (public.is_team_member(team_id));

-- Leadership writes ----------------------------------------------------------------------------
create function public.update_team_profile(
  p_team uuid, p_description text, p_specialties text[], p_availability text,
  p_work_mode text, p_location text, p_public boolean
)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v_leader uuid;
  v_description text := nullif(btrim(coalesce(p_description, '')), '');
  v_location text := nullif(btrim(coalesce(p_location, '')), '');
begin
  if v_uid is null then
    raise exception 'unauthenticated' using errcode = '28000';
  end if;
  select leader_id into v_leader from public.teams where id = p_team for update;
  if not found then
    raise exception 'team_not_found' using errcode = 'P0002';
  end if;
  if v_leader <> v_uid then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if coalesce(p_public, false) and v_description is null then
    raise exception 'incomplete_team_profile' using errcode = '23514';
  end if;

  update public.teams set
    description = v_description,
    specialties = case when p_specialties is null or cardinality(p_specialties) = 0 then null else p_specialties end,
    availability = p_availability,
    work_mode = p_work_mode,
    location = v_location,
    is_public = coalesce(p_public, false)
  where id = p_team;
end;
$$;

-- Replaces the team's technologies with exactly the given set (at most 15, like a developer profile, D-76).
create function public.set_team_skills(p_team uuid, p_skill_ids uuid[])
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v_leader uuid;
  v_ids uuid[] := coalesce(p_skill_ids, '{}');
begin
  if v_uid is null then
    raise exception 'unauthenticated' using errcode = '28000';
  end if;
  select leader_id into v_leader from public.teams where id = p_team for update;
  if not found then
    raise exception 'team_not_found' using errcode = 'P0002';
  end if;
  if v_leader <> v_uid then
    raise exception 'forbidden' using errcode = '42501';
  end if;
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

  delete from public.team_skills where team_id = p_team and skill_id <> all (v_ids);
  insert into public.team_skills (team_id, skill_id)
    select p_team, x from unnest(v_ids) as x
    on conflict do nothing;
end;
$$;

-- A member chooses whether their name shows on the public team page (only their own row).
create function public.set_my_team_visibility(p_team uuid, p_show boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null then
    raise exception 'unauthenticated' using errcode = '28000';
  end if;
  update public.team_members set show_public = coalesce(p_show, false)
  where team_id = p_team and developer_id = v_uid;
  if not found then
    raise exception 'forbidden' using errcode = '42501';
  end if;
end;
$$;

-- Public reads: only what the team published. Empty for a private team or an unknown id. -----------
create function public.get_public_team(p_team uuid)
returns table (
  id uuid, name text, description text, specialties text[], availability text, work_mode text,
  location text, created_at timestamptz, member_count integer, completed_projects integer
)
language sql stable security definer set search_path = '' as $$
  select t.id, t.name, t.description, t.specialties, t.availability, t.work_mode, t.location, t.created_at,
    (select count(*)::integer from public.team_members m where m.team_id = t.id),
    (select count(*)::integer from public.contracts c
       join public.proposals p on p.id = c.proposal_id
      where p.team_id = t.id and c.status = 'completed')
  from public.teams t
  where t.id = p_team and t.is_public;
$$;

create function public.public_team_skills(p_team uuid)
returns table (id uuid, slug text, name text, category text)
language sql stable security definer set search_path = '' as $$
  select s.id, s.slug, s.name, s.category
  from public.team_skills ts
  join public.skills s on s.id = ts.skill_id
  join public.teams t on t.id = ts.team_id
  where ts.team_id = p_team and t.is_public
  order by s.category, s.name;
$$;

-- Only members who chose to appear. `profile_public` tells whether their own profile page can be linked.
create function public.public_team_members(p_team uuid)
returns table (profile_id uuid, display_name text, profile_public boolean)
language sql stable security definer set search_path = '' as $$
  select pr.id, pr.display_name, (pr.role = 'developer' and pr.is_public)
  from public.team_members m
  join public.teams t on t.id = m.team_id
  join public.profiles pr on pr.id = m.developer_id
  where m.team_id = p_team and t.is_public and m.show_public
  order by m.joined_at;
$$;

revoke all on function public.update_team_profile(uuid, text, text[], text, text, text, boolean),
  public.set_team_skills(uuid, uuid[]), public.set_my_team_visibility(uuid, boolean),
  public.get_public_team(uuid), public.public_team_skills(uuid), public.public_team_members(uuid) from public;
grant execute on function public.update_team_profile(uuid, text, text[], text, text, text, boolean),
  public.set_team_skills(uuid, uuid[]), public.set_my_team_visibility(uuid, boolean) to authenticated;
grant execute on function public.get_public_team(uuid), public.public_team_skills(uuid),
  public.public_team_members(uuid) to anon, authenticated;

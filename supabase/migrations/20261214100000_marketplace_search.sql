-- Marketplace (spec docs/specs/novadev-areas.md, sections 3.6 and 3.7; D-87).
-- New migration: earlier ones are never edited.
--   * search_developers_filtered: the developer directory with the profile filters (availability, experience,
--     work mode, location) on top of the tags (ALL, D-77). Signed-in users only (D-78/D-87).
--   * search_public_teams: the directory of teams that PUBLISHED their profile (D-86), same filters.
--   * favorites: a company bookmarks public developers and teams. No API write; one function.
-- No ranking by XP (D-66/D-80): newest first.

-- Developer directory with profile filters ------------------------------------------------------
create function public.search_developers_filtered(
  p_skill_slugs text[] default '{}',
  p_availability text default null,
  p_experience text default null,
  p_work_mode text default null,
  p_location text default null,
  p_limit integer default 24,
  p_offset integer default 0
)
returns table (
  id uuid, display_name text, bio text, created_at timestamptz, skills jsonb, total_count bigint,
  headline text, availability text, experience_level text, work_mode text, location text
)
language plpgsql stable security invoker set search_path = '' as $$
declare
  v_slugs text[];
  v_ids uuid[];
  v_limit integer := greatest(1, least(coalesce(p_limit, 24), 48));
  v_offset integer := greatest(0, coalesce(p_offset, 0));
  -- % and _ are literal characters in a place name, not wildcards.
  v_place text := nullif(btrim(coalesce(p_location, '')), '');
begin
  if (select auth.uid()) is null then
    raise exception 'unauthenticated' using errcode = '28000';
  end if;
  if p_availability is not null and p_availability not in ('available', 'busy', 'unavailable')
     or p_experience is not null and p_experience not in ('beginner', 'junior', 'mid', 'senior')
     or p_work_mode is not null and p_work_mode not in ('remote', 'hybrid', 'onsite')
     or v_place is not null and char_length(v_place) > 80 then
    raise exception 'invalid_filter' using errcode = '23514';
  end if;
  if v_place is not null then
    v_place := '%' || replace(replace(replace(v_place, '\', '\\'), '%', '\%'), '_', '\_') || '%';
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
      count(*) over (),
      p.headline, p.availability, p.experience_level, p.work_mode, p.location
    from public.profiles p
    where p.role = 'developer' and p.is_public
      and (
        cardinality(v_ids) = 0
        or (select count(*) from public.profile_skills ps
            where ps.profile_id = p.id and ps.skill_id = any (v_ids)) = cardinality(v_ids)
      )
      and (p_availability is null or p.availability = p_availability)
      and (p_experience is null or p.experience_level = p_experience)
      and (p_work_mode is null or p.work_mode = p_work_mode)
      and (v_place is null or p.location ilike v_place)
    order by p.created_at desc, p.id
    limit v_limit offset v_offset;
end;
$$;

-- Team directory: only teams that published their profile (D-86) ---------------------------------
-- SECURITY DEFINER because `teams` is not readable by outsiders; it returns public columns only (never leader_id).
create function public.search_public_teams(
  p_skill_slugs text[] default '{}',
  p_availability text default null,
  p_work_mode text default null,
  p_location text default null,
  p_limit integer default 24,
  p_offset integer default 0
)
returns table (
  id uuid, name text, description text, specialties text[], availability text, work_mode text,
  location text, created_at timestamptz, member_count integer, skills jsonb, total_count bigint
)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_slugs text[];
  v_ids uuid[];
  v_limit integer := greatest(1, least(coalesce(p_limit, 24), 48));
  v_offset integer := greatest(0, coalesce(p_offset, 0));
  v_place text := nullif(btrim(coalesce(p_location, '')), '');
begin
  if (select auth.uid()) is null then
    raise exception 'unauthenticated' using errcode = '28000';
  end if;
  if p_availability is not null and p_availability not in ('available', 'busy', 'unavailable')
     or p_work_mode is not null and p_work_mode not in ('remote', 'hybrid', 'onsite')
     or v_place is not null and char_length(v_place) > 80 then
    raise exception 'invalid_filter' using errcode = '23514';
  end if;
  if v_place is not null then
    v_place := '%' || replace(replace(replace(v_place, '\', '\\'), '%', '\%'), '_', '\_') || '%';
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
      t.id, t.name, t.description, t.specialties, t.availability, t.work_mode, t.location, t.created_at,
      (select count(*)::integer from public.team_members m where m.team_id = t.id),
      coalesce((
        select jsonb_agg(jsonb_build_object('slug', s.slug, 'name', s.name, 'category', s.category)
                         order by s.category, s.name)
        from public.team_skills ts join public.skills s on s.id = ts.skill_id
        where ts.team_id = t.id
      ), '[]'::jsonb),
      count(*) over ()
    from public.teams t
    where t.is_public
      and (
        cardinality(v_ids) = 0
        or (select count(*) from public.team_skills ts
            where ts.team_id = t.id and ts.skill_id = any (v_ids)) = cardinality(v_ids)
      )
      and (p_availability is null or t.availability = p_availability)
      and (p_work_mode is null or t.work_mode = p_work_mode)
      and (v_place is null or t.location ilike v_place)
    order by t.created_at desc, t.id
    limit v_limit offset v_offset;
end;
$$;

-- Favorites (companies) ---------------------------------------------------------------------------
create table public.favorites (
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null check (kind in ('developer', 'team')),
  target_id uuid not null,
  created_at timestamptz not null default now(),
  primary key (user_id, kind, target_id)
);

alter table public.favorites enable row level security;
revoke all on public.favorites from anon, authenticated;
grant select on public.favorites to authenticated;
grant select, insert, update, delete on public.favorites to service_role;
create policy favorites_select_own on public.favorites for select to authenticated
  using (user_id = (select auth.uid()));

-- The only write path. Only companies bookmark; the target must be public right now. At most 200 favorites.
create function public.set_favorite(p_kind text, p_target uuid, p_value boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
begin
  perform public.require_role('client');
  if p_kind not in ('developer', 'team') or p_target is null then
    raise exception 'target_not_found' using errcode = 'P0002';
  end if;

  if not coalesce(p_value, false) then
    delete from public.favorites where user_id = v_uid and kind = p_kind and target_id = p_target;
    return;
  end if;

  if not (
    case p_kind
      when 'developer' then exists (select 1 from public.profiles where id = p_target and role = 'developer' and is_public)
      else exists (select 1 from public.teams where id = p_target and is_public)
    end
  ) then
    raise exception 'target_not_found' using errcode = 'P0002';
  end if;
  -- Serialises concurrent bookmarks of the same person, so the limit cannot be passed.
  perform 1 from public.profiles where id = v_uid for update;
  if (select count(*) from public.favorites where user_id = v_uid) >= 200
     and not exists (select 1 from public.favorites where user_id = v_uid and kind = p_kind and target_id = p_target) then
    raise exception 'too_many_favorites' using errcode = '54000';
  end if;
  insert into public.favorites (user_id, kind, target_id) values (v_uid, p_kind, p_target)
  on conflict do nothing;
end;
$$;

-- What to show on the favorites page: only what is still public (a person or team that went private disappears).
create function public.list_my_favorites()
returns table (kind text, id uuid, name text, summary text, availability text, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select f.kind, p.id, p.display_name, p.headline, p.availability, f.created_at
  from public.favorites f
  join public.profiles p on p.id = f.target_id and p.role = 'developer' and p.is_public
  where f.user_id = (select auth.uid()) and f.kind = 'developer'
  union all
  select f.kind, t.id, t.name, left(t.description, 160), t.availability, f.created_at
  from public.favorites f
  join public.teams t on t.id = f.target_id and t.is_public
  where f.user_id = (select auth.uid()) and f.kind = 'team'
  order by created_at desc;
$$;

revoke all on function public.search_developers_filtered(text[], text, text, text, text, integer, integer),
  public.search_public_teams(text[], text, text, text, integer, integer),
  public.set_favorite(text, uuid, boolean), public.list_my_favorites() from public;
grant execute on function public.search_developers_filtered(text[], text, text, text, text, integer, integer),
  public.search_public_teams(text[], text, text, text, integer, integer),
  public.set_favorite(text, uuid, boolean), public.list_my_favorites() to authenticated;

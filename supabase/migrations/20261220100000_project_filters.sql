-- Explorar projetos: filtros avançados (issue #20). Decision: D-108.
-- Project gains three optional fields, anticipating only this slice of D-92: technology
-- tags from the `skills` catalog (same pattern as profile_skills, D-73), deadline, and a
-- desired level (reuses the 4 levels of D-74/D-89 — no new vocabulary). "Perguntas" from
-- the spec is covered by the comments that already exist on a project (D-50): no new field.
-- Favorites also gains a third kind, 'project' (a developer bookmarks a project; a company
-- still bookmarks developer/team as before, D-85).

alter table public.projects
  add column deadline date,
  add column difficulty text check (difficulty in ('beginner', 'junior', 'mid', 'senior'));
comment on column public.projects.difficulty is 'Desired level for the project, reusing D-74''s 4 levels; declared by the owner, not verified.';

-- Project technology tags -----------------------------------------------------------------
create table public.project_skills (
  project_id uuid not null references public.projects (id) on delete cascade,
  skill_id uuid not null references public.skills (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (project_id, skill_id)
);
create index project_skills_skill_idx on public.project_skills (skill_id, project_id);

alter table public.project_skills enable row level security;
revoke all on public.project_skills from anon, authenticated;
grant select on public.project_skills to anon, authenticated;
grant select, insert, update, delete on public.project_skills to service_role;

-- A tag is visible exactly where its project is (same three cases as public.projects' own policies).
create policy project_skills_select_published on public.project_skills for select to anon, authenticated
  using (exists (select 1 from public.projects p where p.id = project_skills.project_id and p.status = 'published'));
create policy project_skills_select_own on public.project_skills for select to authenticated
  using (exists (select 1 from public.projects p where p.id = project_skills.project_id and p.owner_id = (select auth.uid())));
create policy project_skills_select_for_review on public.project_skills for select to authenticated
  using (exists (
    select 1 from public.projects p
    where p.id = project_skills.project_id and p.status = 'in_review' and public.has_staff_access()
  ));

-- Replaces the owner's tags with exactly the given set (D-73 pattern, at most 10 per project).
create function public.set_project_skills(p_project_id uuid, p_skill_ids uuid[])
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_ids uuid[] := coalesce(p_skill_ids, '{}');
begin
  perform public.require_role('client');
  if not exists (select 1 from public.projects where id = p_project_id and owner_id = (select auth.uid())) then
    raise exception 'project_not_found' using errcode = 'P0002';
  end if;
  if exists (select 1 from unnest(v_ids) as x where x is null) then
    raise exception 'invalid_skills' using errcode = '23514';
  end if;
  if cardinality(v_ids) > 10 then
    raise exception 'too_many_project_skills' using errcode = '23514';
  end if;
  if (select count(distinct x) from unnest(v_ids) as x) <> cardinality(v_ids)
     or (select count(*) from public.skills s where s.id = any (v_ids)) <> cardinality(v_ids) then
    raise exception 'invalid_skills' using errcode = '23514';
  end if;

  -- Serialises concurrent saves of the same project.
  perform 1 from public.projects where id = p_project_id for update;

  delete from public.project_skills where project_id = p_project_id and skill_id <> all (v_ids);
  insert into public.project_skills (project_id, skill_id)
    select p_project_id, x from unnest(v_ids) as x
    on conflict do nothing;
end;
$$;

-- create_project / update_project: a new parameter list is a distinct overload in Postgres
-- (ambiguous alongside the original one), so the old 6/7-arg versions are dropped first,
-- and execute is re-granted below (DROP removes it; CREATE OR REPLACE would have kept it).
drop function public.create_project(text, text, integer, integer, text, integer);
drop function public.update_project(uuid, text, text, integer, integer, text, integer);

create function public.create_project(
  p_title text, p_description text, p_min_cents integer, p_max_cents integer,
  p_payment_note text, p_slots integer,
  p_deadline date default null, p_difficulty text default null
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
  if p_difficulty is not null and p_difficulty not in ('beginner', 'junior', 'mid', 'senior') then
    raise exception 'invalid_difficulty' using errcode = '23514';
  end if;
  insert into public.projects
    (owner_id, title, description, remuneration_min_cents, remuneration_max_cents, payment_note, slots,
     deadline, difficulty)
  values
    ((select auth.uid()), btrim(p_title), btrim(p_description), p_min_cents, p_max_cents,
     nullif(btrim(coalesce(p_payment_note, '')), ''), p_slots, p_deadline, p_difficulty)
  returning id into v_id;
  return v_id;
end;
$$;

create function public.update_project(
  p_id uuid, p_title text, p_description text, p_min_cents integer, p_max_cents integer,
  p_payment_note text, p_slots integer,
  p_deadline date default null, p_difficulty text default null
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
  if p_difficulty is not null and p_difficulty not in ('beginner', 'junior', 'mid', 'senior') then
    raise exception 'invalid_difficulty' using errcode = '23514';
  end if;
  select status into v_status from public.projects
    where id = p_id and owner_id = (select auth.uid()) for update;
  if v_status is null then
    raise exception 'project_not_found' using errcode = 'P0002';
  end if;
  if v_status not in ('draft', 'rejected', 'published') then
    raise exception 'invalid_state' using errcode = '55000';
  end if;
  -- D-42, carried forward from 20261201110000_contracts.sql's own replace of this function.
  if exists (select 1 from public.contracts where project_id = p_id and status <> 'cancelled') then
    raise exception 'project_has_contract' using errcode = '55000';
  end if;

  v_new := case when v_status = 'published' then 'in_review'::public.project_status else v_status end;

  update public.projects set
    title = btrim(p_title), description = btrim(p_description),
    remuneration_min_cents = p_min_cents, remuneration_max_cents = p_max_cents,
    payment_note = nullif(btrim(coalesce(p_payment_note, '')), ''), slots = p_slots,
    deadline = p_deadline, difficulty = p_difficulty,
    status = v_new,
    submitted_at = case when v_new = 'in_review' then now() else submitted_at end,
    published_at = case when v_new = 'in_review' then null else published_at end
  where id = p_id;
  return v_new;
end;
$$;

-- Published projects, with every filter in one place (text, pay, tags, level, deadline,
-- favorites-only): same shape as search_developers_filtered/search_public_teams.
-- SECURITY INVOKER: relies entirely on the caller's own RLS (anon sees published projects;
-- favorites-only still works for a signed-in developer, since favorites_select_own applies).
create function public.search_published_projects(
  p_q text default null,
  p_min_cents integer default null,
  p_skill_slugs text[] default '{}',
  p_difficulty text default null,
  p_deadline_before date default null,
  p_favorites_only boolean default false,
  p_limit integer default 12,
  p_offset integer default 0
)
returns table (
  id uuid, owner_id uuid, title text, description text,
  remuneration_min_cents integer, remuneration_max_cents integer,
  payment_note text, slots smallint, modality text, status public.project_status,
  submitted_at timestamptz, published_at timestamptz, created_at timestamptz,
  deadline date, difficulty text, skills jsonb, total_count bigint
)
language plpgsql stable security invoker set search_path = '' as $$
declare
  v_slugs text[];
  v_ids uuid[];
  v_difficulty text := case when p_difficulty in ('beginner', 'junior', 'mid', 'senior') then p_difficulty else null end;
  v_limit integer := greatest(1, least(coalesce(p_limit, 12), 48));
  v_offset integer := greatest(0, coalesce(p_offset, 0));
begin
  if p_favorites_only and (select auth.uid()) is null then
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
      p.id, p.owner_id, p.title, p.description, p.remuneration_min_cents, p.remuneration_max_cents,
      p.payment_note, p.slots, p.modality, p.status, p.submitted_at, p.published_at, p.created_at,
      p.deadline, p.difficulty,
      coalesce((
        select jsonb_agg(jsonb_build_object('slug', s.slug, 'name', s.name, 'category', s.category)
                         order by s.category, s.name)
        from public.project_skills ps join public.skills s on s.id = ps.skill_id
        where ps.project_id = p.id
      ), '[]'::jsonb),
      count(*) over ()
    from public.projects p
    where p.status = 'published'
      and (p_q is null or p.search @@ websearch_to_tsquery('portuguese', p_q))
      and (p_min_cents is null or p.remuneration_max_cents >= p_min_cents)
      and (v_difficulty is null or p.difficulty = v_difficulty)
      and (p_deadline_before is null or (p.deadline is not null and p.deadline <= p_deadline_before))
      and (
        cardinality(v_ids) = 0
        or (select count(*) from public.project_skills ps where ps.project_id = p.id and ps.skill_id = any (v_ids)) = cardinality(v_ids)
      )
      and (
        not p_favorites_only
        or exists (
          select 1 from public.favorites f
          where f.user_id = (select auth.uid()) and f.kind = 'project' and f.target_id = p.id
        )
      )
    order by p.published_at desc, p.id
    limit v_limit offset v_offset;
end;
$$;

revoke all on function public.set_project_skills(uuid, uuid[]),
  public.search_published_projects(text, integer, text[], text, date, boolean, integer, integer),
  public.create_project(text, text, integer, integer, text, integer, date, text),
  public.update_project(uuid, text, text, integer, integer, text, integer, date, text) from public;
grant execute on function public.set_project_skills(uuid, uuid[]) to authenticated;
grant execute on function public.search_published_projects(text, integer, text[], text, date, boolean, integer, integer)
  to anon, authenticated;
grant execute on function public.create_project(text, text, integer, integer, text, integer, date, text) to authenticated;
grant execute on function public.update_project(uuid, text, text, integer, integer, text, integer, date, text) to authenticated;

-- Favorites: a developer can now bookmark a project too ------------------------------------
alter table public.favorites drop constraint favorites_kind_check;
alter table public.favorites add constraint favorites_kind_check check (kind in ('developer', 'team', 'project'));
-- search_published_projects (security invoker) references this table in its favorites-only
-- branch even for a visitor that never asks for it: a visitor's own RLS (favorites_select_own,
-- user_id = auth.uid()) returns no rows anyway, since auth.uid() is null, so this grants no
-- real visibility — it only lets the query plan itself (not just its result) pass for anon.
grant select on public.favorites to anon;

create or replace function public.set_favorite(p_kind text, p_target uuid, p_value boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid;
begin
  if p_kind not in ('developer', 'team', 'project') or p_target is null then
    raise exception 'target_not_found' using errcode = 'P0002';
  end if;
  if p_kind = 'project' then
    perform public.require_role('developer');
  else
    perform public.require_role('client');
  end if;
  v_uid := (select auth.uid());

  if not coalesce(p_value, false) then
    delete from public.favorites where user_id = v_uid and kind = p_kind and target_id = p_target;
    return;
  end if;

  if not (
    case p_kind
      when 'developer' then exists (select 1 from public.profiles where id = p_target and role = 'developer' and is_public)
      when 'team' then exists (select 1 from public.teams where id = p_target and is_public)
      else exists (select 1 from public.projects where id = p_target and status = 'published')
    end
  ) then
    raise exception 'target_not_found' using errcode = 'P0002';
  end if;
  -- Serialises concurrent bookmarks of the same account, so the limit cannot be passed.
  perform 1 from public.profiles where id = v_uid for update;
  if (select count(*) from public.favorites where user_id = v_uid) >= 200
     and not exists (select 1 from public.favorites where user_id = v_uid and kind = p_kind and target_id = p_target) then
    raise exception 'too_many_favorites' using errcode = '54000';
  end if;
  insert into public.favorites (user_id, kind, target_id) values (v_uid, p_kind, p_target)
  on conflict do nothing;
end;
$$;

create or replace function public.list_my_favorites()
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
  union all
  select f.kind, pr.id, pr.title, left(pr.description, 160), null::text, f.created_at
  from public.favorites f
  join public.projects pr on pr.id = f.target_id and pr.status = 'published'
  where f.user_id = (select auth.uid()) and f.kind = 'project'
  order by created_at desc;
$$;

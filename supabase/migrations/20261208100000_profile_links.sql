-- Developer profile links: GitHub address and the projects a developer finished on Nova.
-- New migration (earlier ones are never edited).

-- GitHub profile, only the account page: https://github.com/<user>. Validated here too, so a bad
-- value cannot reach the database even if a client skips the form check.
alter table public.profiles
  add column github_url text
    check (
      github_url is null
      or github_url ~ '^https://github\.com/[A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?$'
    );

comment on column public.profiles.github_url is
  'Optional GitHub profile address (https://github.com/<user>). Shown on the public developer profile.';

-- Column-level grant, like display_name/bio/is_public: owners may write it (RLS limits the row).
grant update (github_url) on public.profiles to authenticated;

-- Projects a PUBLIC developer finished on Nova: only completed contracts, only the title and the
-- completion date, and the published rating the contractor gave (if any). Nothing about the
-- contractor, the money or the proposal. Empty for private or non-developer profiles.
create function public.developer_completed_projects(p_developer uuid)
returns table (project_id uuid, title text, completed_at timestamptz, rating smallint)
language sql stable security definer set search_path = '' as $$
  select
    pr.id,
    pr.title,
    c.completed_at,
    (
      select r.rating
      from public.reviews r
      where r.contract_id = c.id
        and r.reviewee_id = p_developer
        and r.hidden_at is null
        and public.review_is_published(r.id)
      limit 1
    )
  from public.contract_participants cp
  join public.contracts c on c.id = cp.contract_id and c.status = 'completed'
  join public.projects pr on pr.id = c.project_id
  where cp.developer_id = p_developer
    and public.profile_is_public_developer(p_developer)
  order by c.completed_at desc
  limit 20;
$$;

revoke all on function public.developer_completed_projects(uuid) from public;
grant execute on function public.developer_completed_projects(uuid) to anon, authenticated;

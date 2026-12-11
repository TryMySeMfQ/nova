-- Company profile (spec docs/specs/novadev-areas.md, section 3.2; D-85 replaces D-28/D-35 for `client`).
-- New migration: earlier ones are never edited.
--   * A client may now choose to make the profile public (default stays private).
--   * Reuses display_name (company name), bio (description), location, website_url and linkedin_url.
--     For a client the LinkedIn address is the COMPANY page (/company/...), for a developer a person (/in/...).
--   * New public company facts: sector, founded year, size.
--   * Business contact (e-mail, phone) lives in its own table so it can be private even when the profile is
--     public: it is shown only when the company turns `is_public` on for it. Responsible people and the login
--     e-mail are never exposed.

alter table public.profiles
  add column sector text check (sector is null or char_length(btrim(sector)) between 2 and 60),
  add column founded_year smallint check (founded_year is null or founded_year between 1800 and 2100),
  add column company_size text check (company_size in ('1-10', '11-50', '51-200', '201-1000', '1000+'));

alter table public.profiles
  drop constraint profiles_only_developers_public,
  drop constraint profiles_professional_only_developers,
  drop constraint profiles_linkedin_url_check;

alter table public.profiles
  add constraint profiles_linkedin_url_by_role check (
    linkedin_url is null
    or (role = 'developer' and linkedin_url ~ '^https://www\.linkedin\.com/in/[A-Za-z0-9%_-]{3,100}$')
    or (role = 'client' and linkedin_url ~ '^https://www\.linkedin\.com/company/[A-Za-z0-9%_-]{3,100}$')
  ),
  -- location, website and LinkedIn are shared; the rest belongs to one role only.
  add constraint profiles_developer_fields_only check (
    role = 'developer'
    or (headline is null and specialty is null and experience_level is null and languages is null
        and availability is null and work_mode is null)
  ),
  add constraint profiles_company_fields_only check (
    role = 'client' or (sector is null and founded_year is null and company_size is null)
  );

grant update (sector, founded_year, company_size) on public.profiles to authenticated;

-- A public company profile can be read by anyone, like a public developer profile.
create policy profiles_select_public_company
  on public.profiles for select
  to anon, authenticated
  using (role = 'client' and is_public);

create function public.profile_is_public_company(p_profile uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = p_profile and role = 'client' and is_public);
$$;

-- Business contact -------------------------------------------------------------------------
create table public.company_contacts (
  profile_id uuid primary key references public.profiles (id) on delete cascade,
  email text check (email is null or (char_length(email) <= 254 and email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$')),
  phone text check (phone is null or phone ~ '^\+?[0-9 ()-]{8,20}$'),
  is_public boolean not null default false,
  updated_at timestamptz not null default now()
);

create trigger company_contacts_set_updated_at
  before update on public.company_contacts
  for each row execute function public.set_updated_at();

alter table public.company_contacts enable row level security;
grant select on public.company_contacts to anon, authenticated;
grant select, insert, update, delete on public.company_contacts to service_role;

create policy company_contacts_select_own
  on public.company_contacts for select
  to authenticated
  using (profile_id = (select auth.uid()));

-- Others only see it when the company published the contact AND the profile is public.
create policy company_contacts_select_public
  on public.company_contacts for select
  to anon, authenticated
  using (is_public and public.profile_is_public_company(profile_id));

-- The only write path (no insert/update policies for API roles).
create function public.set_company_contact(p_email text, p_phone text, p_public boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v_email text := nullif(btrim(coalesce(p_email, '')), '');
  v_phone text := nullif(btrim(coalesce(p_phone, '')), '');
begin
  perform public.require_role('client');
  insert into public.company_contacts (profile_id, email, phone, is_public)
  values (v_uid, v_email, v_phone, coalesce(p_public, false))
  on conflict (profile_id) do update
    set email = excluded.email, phone = excluded.phone, is_public = excluded.is_public;
end;
$$;

-- Numbers shown on a public company page: published projects and projects completed on Nova.
-- Nothing else (no developers, money or proposals). Empty for private or non-company profiles.
create function public.company_public_stats(p_company uuid)
returns table (published_projects integer, completed_projects integer)
language sql stable security definer set search_path = '' as $$
  select
    (select count(*)::integer from public.projects pr where pr.owner_id = p_company and pr.status = 'published'),
    (select count(*)::integer from public.contracts c
       join public.projects pr on pr.id = c.project_id
      where pr.owner_id = p_company and c.status = 'completed')
  where public.profile_is_public_company(p_company);
$$;

revoke all on function public.profile_is_public_company(uuid), public.set_company_contact(text, text, boolean),
  public.company_public_stats(uuid) from public;
grant execute on function public.profile_is_public_company(uuid), public.company_public_stats(uuid) to anon, authenticated;
grant execute on function public.set_company_contact(text, text, boolean) to authenticated;

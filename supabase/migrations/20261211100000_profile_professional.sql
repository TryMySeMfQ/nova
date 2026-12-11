-- Developer professional profile (spec docs/specs/novadev-areas.md, section 4.2; D-83, D-86 not involved).
-- New migration: earlier ones are never edited. Only developer profiles can fill these fields;
-- they are visible exactly when the profile is (RLS on profiles already decides that).

alter table public.profiles
  add column headline text check (headline is null or char_length(btrim(headline)) between 2 and 80),
  add column specialty text check (specialty is null or char_length(btrim(specialty)) between 2 and 60),
  add column experience_level text check (experience_level in ('beginner', 'junior', 'mid', 'senior')),
  add column location text check (location is null or char_length(btrim(location)) between 2 and 80),
  add column languages text[] check (
    languages is null
    or (cardinality(languages) between 1 and 8 and array_position(languages, null) is null and char_length(array_to_string(languages, '')) <= 240)
  ),
  add column availability text check (availability in ('available', 'busy', 'unavailable')),
  add column work_mode text check (work_mode in ('remote', 'hybrid', 'onsite')),
  add column linkedin_url text check (
    linkedin_url is null or linkedin_url ~ '^https://www\.linkedin\.com/in/[A-Za-z0-9%_-]{3,100}$'
  ),
  add column website_url text check (
    website_url is null or (char_length(website_url) <= 200 and website_url ~ '^https?://[^[:space:]]+$')
  ),
  add constraint profiles_professional_only_developers check (
    role = 'developer'
    or (
      headline is null and specialty is null and experience_level is null and location is null
      and languages is null and availability is null and work_mode is null
      and linkedin_url is null and website_url is null
    )
  );

comment on column public.profiles.availability is 'Self-declared; not verified by Nova.';
comment on column public.profiles.experience_level is 'Self-declared level; not verified by Nova (D-74).';

-- Column-level grants, like display_name/bio/is_public/github_url: owners write them; RLS limits the row.
grant update (headline, specialty, experience_level, location, languages, availability, work_mode, linkedin_url, website_url)
  on public.profiles to authenticated;

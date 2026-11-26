-- Identity: profiles and private consent records.
-- Spec: docs/specs/identity.md. Decisions: D-01, D-02, D-06. Provisional assumptions Q1, Q6, Q11, Q12.
--
-- Security model:
--   * RLS is enabled on every table; there are NO insert or delete policies for clients.
--   * Profiles are created only by the handle_new_user trigger (never by the client).
--   * Clients can update only display_name, bio and is_public (column-level grant);
--     role and id can never be changed by the user.
--   * The trigger rejects sign-ups without the 18+ declaration or with an invalid role,
--     even when the Supabase Auth API is called directly.

create type public.account_role as enum ('developer', 'client');

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  role public.account_role not null,
  display_name text not null
    check (char_length(btrim(display_name)) between 2 and 80),
  bio text
    check (bio is null or char_length(bio) <= 500),
  is_public boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- Provisional (Q6): only developer profiles can be public.
  constraint profiles_only_developers_public
    check (role = 'developer' or is_public = false)
);

comment on table public.profiles is
  'Public-facing profile. One per account; role is chosen at sign-up and immutable by the user.';

create table public.profile_private (
  user_id uuid primary key references auth.users (id) on delete cascade,
  age_declared_at timestamptz not null,
  terms_version text not null
    check (char_length(terms_version) between 1 and 40),
  terms_accepted_at timestamptz not null,
  created_at timestamptz not null default now()
);

comment on table public.profile_private is
  'Owner-only records. age_declared_at is a SELF-DECLARATION, not proof of age (Q11).';

-- updated_at maintenance ------------------------------------------------------
create function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- Profile creation on sign-up -------------------------------------------------
create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  v_role public.account_role;
  v_name text := btrim(coalesce(meta ->> 'display_name', ''));
  v_terms text := btrim(coalesce(meta ->> 'terms_version', ''));
begin
  if (meta ->> 'age_declared') is distinct from 'true' then
    raise exception 'age declaration is required' using errcode = '22023';
  end if;

  begin
    v_role := (meta ->> 'role')::public.account_role;
  exception when others then
    raise exception 'invalid account role' using errcode = '22023';
  end;

  if v_role is null then
    raise exception 'invalid account role' using errcode = '22023';
  end if;

  if char_length(v_name) not between 2 and 80 then
    raise exception 'invalid display name' using errcode = '22023';
  end if;

  if v_terms = '' or char_length(v_terms) > 40 then
    raise exception 'terms version is required' using errcode = '22023';
  end if;

  insert into public.profiles (id, role, display_name, is_public)
  values (new.id, v_role, v_name, v_role = 'developer');

  insert into public.profile_private (user_id, age_declared_at, terms_version, terms_accepted_at)
  values (new.id, now(), v_terms, now());

  return new;
end;
$$;

revoke all on function public.handle_new_user() from public, anon, authenticated;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Privileges and RLS ----------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.profile_private enable row level security;

revoke all on public.profiles from anon, authenticated;
revoke all on public.profile_private from anon, authenticated;

grant select on public.profiles to anon, authenticated;
grant update (display_name, bio, is_public) on public.profiles to authenticated;
grant select on public.profile_private to authenticated;

-- profiles: anyone can read public developer profiles; owners read their own.
create policy profiles_select_public
  on public.profiles for select
  to anon, authenticated
  using (role = 'developer' and is_public);

create policy profiles_select_own
  on public.profiles for select
  to authenticated
  using (id = (select auth.uid()));

-- profiles: owners update their own row (columns limited by the grant above).
create policy profiles_update_own
  on public.profiles for update
  to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- profile_private: owner can read; nobody can write through the API.
create policy profile_private_select_own
  on public.profile_private for select
  to authenticated
  using (user_id = (select auth.uid()));

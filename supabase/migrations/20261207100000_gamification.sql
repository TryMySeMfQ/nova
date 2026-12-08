-- Gamification (F-07, Q9). Spec: docs/specs/gamification.md (section 12). Decisions: D-65 to D-70.
--
-- Model: XP and badges are DERIVED from verified facts already in the database (profile,
-- proposals, contracts, reviews, teams). A fact becomes an `xp_events` row through the
-- internal function `gamification_sync`, never through a call from the browser. The row key
-- (user, kind, ref) makes every fact count once. When a fact stops being true (a review is
-- hidden, a contract is cancelled) the event is reversed automatically; if it becomes true
-- again it is restored, unless an administrator reversed it by hand.
--
-- Security model: no API role writes any table here. Users read their own progress; badges
-- they chose to show are public on a public developer profile; administrators manage
-- challenges, reversals and freezes through functions that require a 2FA session and audit.

-- Catalog ----------------------------------------------------------------------------------
create table public.badges (
  code text primary key check (code ~ '^[a-z0-9_]{3,40}$'),
  name text not null check (char_length(btrim(name)) between 2 and 60),
  description text not null check (char_length(btrim(description)) between 5 and 200),
  criterion text not null check (char_length(btrim(criterion)) between 5 and 200),
  -- Name of an icon in the interface's icon set; the interface falls back if unknown.
  icon text not null check (char_length(icon) between 2 and 40),
  sort_order smallint not null default 0
);

insert into public.badges (code, name, description, criterion, icon, sort_order) values
  ('profile_complete', 'Perfil completo', 'Seu perfil está pronto para ser encontrado.', 'Bio com 20 ou mais caracteres e perfil público ativado.', 'user-check', 10),
  ('first_proposal', 'Primeira proposta', 'Você deu o primeiro passo rumo a um projeto.', 'Enviar a primeira proposta.', 'send', 20),
  ('first_hire', 'Primeira contratação', 'Alguém apostou no seu talento.', 'Ter uma proposta aceita em uma contratação.', 'handshake', 30),
  ('first_delivery', 'Primeira entrega', 'Seu primeiro projeto concluído.', 'Concluir uma contratação.', 'package-check', 40),
  ('three_deliveries', 'Três entregas', 'Consistência de quem entrega.', 'Concluir 3 contratações.', 'layers', 50),
  ('five_deliveries', 'Cinco entregas', 'Experiência comprovada em projetos reais.', 'Concluir 5 contratações.', 'trophy', 60),
  ('first_five_star', 'Cinco estrelas', 'Um contratante ficou muito satisfeito.', 'Receber uma avaliação publicada com nota 5.', 'star', 70),
  ('three_five_star', 'Reconhecido', 'Vários contratantes reconhecem seu trabalho.', 'Receber 3 avaliações publicadas com nota 5.', 'award', 80),
  ('team_member', 'Em equipe', 'Você trabalha bem com outras pessoas.', 'Entrar em uma equipe.', 'users', 90),
  ('team_delivery', 'Entrega em equipe', 'Uma entrega feita em conjunto.', 'Concluir uma contratação de equipe.', 'users-round', 100);

create table public.xp_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null check (kind in (
    'profile_complete', 'first_proposal', 'proposal_accepted', 'contract_completed',
    'review_received', 'team_joined', 'challenge'
  )),
  -- 'once' for one-time facts, otherwise the id of the contract, team or challenge.
  ref text not null check (char_length(ref) between 1 and 60),
  points integer not null check (points > 0),
  reversed_at timestamptz,
  reversed_reason text,
  -- Null when the system reversed it; the administrator's id when it was done by hand.
  reversed_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  constraint xp_events_one_per_fact unique (user_id, kind, ref),
  constraint xp_events_reversal_consistent check (reversed_at is not null or reversed_reason is null)
);
create index xp_events_user_idx on public.xp_events (user_id, created_at desc);

create table public.user_badges (
  user_id uuid not null references public.profiles (id) on delete cascade,
  badge_code text not null references public.badges (code) on delete cascade,
  earned_at timestamptz not null default now(),
  -- The person chooses what to show on the public profile (D-67). Default: nothing.
  is_public boolean not null default false,
  primary key (user_id, badge_code)
);

create table public.challenges (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(btrim(title)) between 3 and 80),
  description text not null check (char_length(btrim(description)) between 10 and 400),
  -- Fixed condition types only (D-68): no free-form rule typed by the staff.
  condition_kind text not null check (condition_kind in (
    'contracts_completed', 'ratings_received_high', 'proposals_accepted'
  )),
  target integer not null check (target between 1 and 100),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  reward_xp integer not null check (reward_xp between 1 and 100),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  constraint challenges_period check (ends_at > starts_at and ends_at <= starts_at + interval '180 days')
);
create index challenges_period_idx on public.challenges (starts_at, ends_at);

create table public.gamification_freezes (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  reason text not null check (char_length(btrim(reason)) >= 10),
  frozen_by uuid references public.profiles (id) on delete set null,
  frozen_at timestamptz not null default now()
);

-- Pure helpers -----------------------------------------------------------------------------
create function public.gamification_thresholds()
returns integer[] language sql immutable set search_path = '' as $$
  select array[0, 100, 250, 500, 1000, 2000];
$$;

create function public.gamification_level(p_xp integer)
returns smallint language sql immutable set search_path = '' as $$
  select count(*)::smallint from unnest(public.gamification_thresholds()) t where t <= greatest(p_xp, 0);
$$;

-- Progress of one person in one challenge, from verified facts inside its period.
create function public.challenge_progress(p_user uuid, p_challenge uuid)
returns integer language sql stable security definer set search_path = '' as $$
  select case ch.condition_kind
    when 'contracts_completed' then (
      select count(*) from public.contract_participants cp
      join public.contracts c on c.id = cp.contract_id
      where cp.developer_id = p_user and c.status = 'completed'
        and c.completed_at >= ch.starts_at and c.completed_at <= ch.ends_at)
    when 'ratings_received_high' then (
      select count(*) from public.reviews r
      where r.reviewee_id = p_user and r.rating >= 4 and r.hidden_at is null
        and public.review_is_published(r.id)
        and r.created_at >= ch.starts_at and r.created_at <= ch.ends_at)
    when 'proposals_accepted' then (
      select count(*) from public.contract_participants cp
      join public.contracts c on c.id = cp.contract_id
      where cp.developer_id = p_user and c.status <> 'cancelled'
        and c.created_at >= ch.starts_at and c.created_at <= ch.ends_at)
  end::integer
  from public.challenges ch where ch.id = p_challenge;
$$;

-- Every fact that currently earns XP for a developer.
create function public.gamification_facts(p_user uuid)
returns table (kind text, ref text, points integer)
language sql stable security definer set search_path = '' as $$
  select 'profile_complete'::text, 'once'::text, 50
  from public.profiles p
  where p.id = p_user and p.is_public and char_length(btrim(coalesce(p.bio, ''))) >= 20
  union all
  select 'first_proposal', 'once', 20
  where exists (select 1 from public.proposals where developer_id = p_user)
  union all
  select 'proposal_accepted', cp.contract_id::text, 40
  from public.contract_participants cp
  join public.contracts c on c.id = cp.contract_id
  where cp.developer_id = p_user and c.status <> 'cancelled'
  union all
  select 'contract_completed', cp.contract_id::text, 100
  from public.contract_participants cp
  join public.contracts c on c.id = cp.contract_id
  where cp.developer_id = p_user and c.status = 'completed'
  union all
  select 'review_received', r.contract_id::text, 30
  from public.reviews r
  where r.reviewee_id = p_user and r.rating >= 4 and r.hidden_at is null
    and public.review_is_published(r.id)
  union all
  select 'team_joined', t.team_id::text, 10
  from (
    select team_id from public.team_members where developer_id = p_user
    order by joined_at, team_id limit 3
  ) t
  union all
  select 'challenge', ch.id::text, ch.reward_xp
  from public.challenges ch
  where public.challenge_progress(p_user, ch.id) >= ch.target;
$$;

-- Badges the person holds right now, derived from active (not reversed) events.
create function public.gamification_earned_badges(p_user uuid)
returns setof text language sql stable security definer set search_path = '' as $$
  with active as (
    select kind, ref from public.xp_events where user_id = p_user and reversed_at is null
  ),
  counts as (
    select
      (select count(*) from active where kind = 'proposal_accepted') as hires,
      (select count(*) from active where kind = 'contract_completed') as deliveries,
      (select count(*) from active where kind = 'team_joined') as teams,
      (select count(*) from active a join public.reviews r
         on r.contract_id::text = a.ref and r.reviewee_id = p_user and r.rating = 5
       where a.kind = 'review_received') as five_stars,
      (select count(*) from active a
         join public.contract_participants cp
           on cp.contract_id::text = a.ref and cp.developer_id = p_user and cp.kind = 'team_member'
       where a.kind = 'contract_completed') as team_deliveries
  )
  select b from (
    select 'profile_complete' as b where exists (select 1 from active where kind = 'profile_complete')
    union all select 'first_proposal' where exists (select 1 from active where kind = 'first_proposal')
    union all select 'first_hire' from counts where hires >= 1
    union all select 'first_delivery' from counts where deliveries >= 1
    union all select 'three_deliveries' from counts where deliveries >= 3
    union all select 'five_deliveries' from counts where deliveries >= 5
    union all select 'first_five_star' from counts where five_stars >= 1
    union all select 'three_five_star' from counts where five_stars >= 3
    union all select 'team_member' from counts where teams >= 1
    union all select 'team_delivery' from counts where team_deliveries >= 1
  ) earned;
$$;

-- The one place that turns facts into XP and badges. Internal: not callable through the API.
create function public.gamification_sync(p_user uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.profiles where id = p_user and role = 'developer') then
    return;
  end if;
  -- A frozen account neither earns nor loses anything until the administrator unfreezes it.
  if exists (select 1 from public.gamification_freezes where user_id = p_user) then
    return;
  end if;

  insert into public.xp_events (user_id, kind, ref, points)
  select p_user, f.kind, f.ref, f.points from public.gamification_facts(p_user) f
  on conflict (user_id, kind, ref) do nothing;

  -- A fact that is true again restores an automatic reversal (never a manual one).
  update public.xp_events e set reversed_at = null, reversed_reason = null
  where e.user_id = p_user and e.reversed_at is not null and e.reversed_by is null
    and exists (select 1 from public.gamification_facts(p_user) f where f.kind = e.kind and f.ref = e.ref);

  update public.xp_events e set reversed_at = now(), reversed_reason = 'fact_no_longer_valid'
  where e.user_id = p_user and e.reversed_at is null
    and not exists (select 1 from public.gamification_facts(p_user) f where f.kind = e.kind and f.ref = e.ref);

  insert into public.user_badges (user_id, badge_code)
  select p_user, b from public.gamification_earned_badges(p_user) b
  on conflict do nothing;

  delete from public.user_badges ub
  where ub.user_id = p_user
    and ub.badge_code not in (select b from public.gamification_earned_badges(p_user) b);
end;
$$;

-- Triggers: facts change in other tables, so progress is recalculated right there. -------------
create function public.gamification_on_proposal() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform public.gamification_sync(new.developer_id);
  return null;
end;
$$;

create function public.gamification_on_participant() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform public.gamification_sync(new.developer_id);
  return null;
end;
$$;

create function public.gamification_on_contract_status() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_dev uuid;
begin
  for v_dev in select developer_id from public.contract_participants where contract_id = new.id loop
    perform public.gamification_sync(v_dev);
  end loop;
  return null;
end;
$$;

-- A review about someone can become published when that person reviews back, so both sides sync.
create function public.gamification_on_review() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform public.gamification_sync(new.reviewee_id);
  perform public.gamification_sync(new.reviewer_id);
  return null;
end;
$$;

create function public.gamification_on_team_member() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform public.gamification_sync(new.developer_id);
  return null;
end;
$$;

create function public.gamification_on_profile() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform public.gamification_sync(new.id);
  return null;
end;
$$;

create trigger gamification_proposals after insert on public.proposals
  for each row execute function public.gamification_on_proposal();
create trigger gamification_participants after insert on public.contract_participants
  for each row execute function public.gamification_on_participant();
create trigger gamification_contract_status after update of status on public.contracts
  for each row when (old.status is distinct from new.status)
  execute function public.gamification_on_contract_status();
create trigger gamification_reviews after insert or update of hidden_at on public.reviews
  for each row execute function public.gamification_on_review();
create trigger gamification_team_members after insert on public.team_members
  for each row execute function public.gamification_on_team_member();
create trigger gamification_profiles after update of bio, is_public on public.profiles
  for each row when (old.bio is distinct from new.bio or old.is_public is distinct from new.is_public)
  execute function public.gamification_on_profile();

-- Functions for the signed-in person -------------------------------------------------------
-- Recalculates (time windows such as the 14-day review window have no trigger) and returns
-- the person's own progress. Only ever about the caller.
create function public.my_progress()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v_xp integer;
  v_level integer;
  v_t integer[] := public.gamification_thresholds();
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  perform public.gamification_sync(v_uid);
  select coalesce(sum(points), 0)::integer into v_xp
  from public.xp_events where user_id = v_uid and reversed_at is null;
  v_level := public.gamification_level(v_xp);
  return jsonb_build_object(
    'xp', v_xp,
    'level', v_level,
    'level_floor', v_t[v_level],
    'next_level_at', v_t[v_level + 1],
    'frozen', exists (select 1 from public.gamification_freezes where user_id = v_uid)
  );
end;
$$;

-- Progress in each challenge that has already started, for the caller only.
create function public.my_challenge_progress()
returns table (challenge_id uuid, progress integer)
language sql stable security definer set search_path = '' as $$
  select ch.id, least(public.challenge_progress((select auth.uid()), ch.id), ch.target)
  from public.challenges ch
  where ch.starts_at <= now() and (select auth.uid()) is not null
    and exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role = 'developer');
$$;

create function public.set_badge_visibility(p_badge text, p_public boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.user_badges set is_public = coalesce(p_public, false)
  where user_id = (select auth.uid()) and badge_code = p_badge;
  if not found then
    raise exception 'badge_not_found' using errcode = 'P0002';
  end if;
end;
$$;

-- Administration (administrator + 2FA session, audited) -----------------------------------
create function public.create_challenge(
  p_title text, p_description text, p_condition text, p_target integer,
  p_starts_at timestamptz, p_ends_at timestamptz, p_reward_xp integer
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
begin
  if not public.has_staff_access(array['administrator']::public.staff_role[]) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  -- No retroactive challenges: they would reward facts that already happened.
  if p_starts_at < now() - interval '1 hour' then
    raise exception 'challenge_starts_in_the_past' using errcode = '22023';
  end if;
  insert into public.challenges (title, description, condition_kind, target, starts_at, ends_at, reward_xp, created_by)
  values (btrim(p_title), btrim(p_description), p_condition, p_target, p_starts_at, p_ends_at, p_reward_xp, (select auth.uid()))
  returning id into v_id;
  perform public.write_audit('challenge.create', 'challenge', v_id::text,
    jsonb_build_object('title', btrim(p_title), 'condition', p_condition, 'target', p_target, 'reward_xp', p_reward_xp));
  return v_id;
end;
$$;

-- Ends a running challenge now, or deletes one that has not started yet.
create function public.end_challenge(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_ch public.challenges;
begin
  if not public.has_staff_access(array['administrator']::public.staff_role[]) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select * into v_ch from public.challenges where id = p_id for update;
  if not found then
    raise exception 'challenge_not_found' using errcode = 'P0002';
  end if;
  if v_ch.starts_at > now() then
    delete from public.challenges where id = p_id;
    perform public.write_audit('challenge.delete', 'challenge', p_id::text, jsonb_build_object('title', v_ch.title));
  elsif v_ch.ends_at > now() then
    update public.challenges set ends_at = now() where id = p_id;
    perform public.write_audit('challenge.end', 'challenge', p_id::text, jsonb_build_object('title', v_ch.title));
  else
    raise exception 'challenge_already_ended' using errcode = '55000';
  end if;
end;
$$;

create function public.reverse_xp_event(p_event uuid, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_ev public.xp_events;
begin
  if not public.has_staff_access(array['administrator']::public.staff_role[]) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if char_length(btrim(coalesce(p_reason, ''))) < 10 then
    raise exception 'reason_required' using errcode = '22023';
  end if;
  select * into v_ev from public.xp_events where id = p_event for update;
  if not found then
    raise exception 'event_not_found' using errcode = 'P0002';
  end if;
  if v_ev.reversed_at is not null and v_ev.reversed_by is not null then
    raise exception 'already_reversed' using errcode = '55000';
  end if;
  update public.xp_events
    set reversed_at = coalesce(reversed_at, now()), reversed_by = (select auth.uid()), reversed_reason = btrim(p_reason)
  where id = p_event;
  perform public.write_audit('xp.reverse', 'xp_event', p_event::text,
    jsonb_build_object('user', v_ev.user_id, 'kind', v_ev.kind, 'points', v_ev.points, 'reason', btrim(p_reason)));
  perform public.gamification_sync(v_ev.user_id);
end;
$$;

create function public.freeze_gamification(p_user uuid, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.has_staff_access(array['administrator']::public.staff_role[]) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if char_length(btrim(coalesce(p_reason, ''))) < 10 then
    raise exception 'reason_required' using errcode = '22023';
  end if;
  if not exists (select 1 from public.profiles where id = p_user) then
    raise exception 'user_not_found' using errcode = 'P0002';
  end if;
  insert into public.gamification_freezes (user_id, reason, frozen_by)
  values (p_user, btrim(p_reason), (select auth.uid()))
  on conflict (user_id) do update set reason = excluded.reason, frozen_by = excluded.frozen_by, frozen_at = now();
  perform public.write_audit('xp.freeze', 'user', p_user::text, jsonb_build_object('reason', btrim(p_reason)));
end;
$$;

create function public.unfreeze_gamification(p_user uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.has_staff_access(array['administrator']::public.staff_role[]) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  delete from public.gamification_freezes where user_id = p_user;
  perform public.write_audit('xp.unfreeze', 'user', p_user::text);
  perform public.gamification_sync(p_user);
end;
$$;

-- Privileges and RLS -----------------------------------------------------------------------
alter table public.badges enable row level security;
alter table public.xp_events enable row level security;
alter table public.user_badges enable row level security;
alter table public.challenges enable row level security;
alter table public.gamification_freezes enable row level security;

revoke all on public.badges, public.xp_events, public.user_badges, public.challenges,
  public.gamification_freezes from anon, authenticated;
grant select on public.badges to anon, authenticated;
grant select on public.xp_events, public.user_badges, public.challenges, public.gamification_freezes to authenticated;
grant select on public.user_badges to anon;
grant select, insert, update, delete on public.badges, public.xp_events, public.user_badges,
  public.challenges, public.gamification_freezes to service_role;

-- Anyone can know the criteria of the badges (the catalog is public information).
create policy badges_select_all on public.badges for select to anon, authenticated using (true);

create policy xp_events_select_own on public.xp_events for select to authenticated
  using (user_id = (select auth.uid()));
create policy xp_events_select_admin on public.xp_events for select to authenticated
  using (public.has_staff_access(array['administrator']::public.staff_role[]));

create function public.profile_is_public_developer(p_profile uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = p_profile and role = 'developer' and is_public);
$$;

create policy user_badges_select_own on public.user_badges for select to authenticated
  using (user_id = (select auth.uid()));
create policy user_badges_select_public on public.user_badges for select to anon, authenticated
  using (is_public and public.profile_is_public_developer(user_id));

-- Challenges already started are visible to signed-in people; admins also see upcoming ones.
create policy challenges_select_started on public.challenges for select to authenticated
  using (starts_at <= now());
create policy challenges_select_admin on public.challenges for select to authenticated
  using (public.has_staff_access(array['administrator']::public.staff_role[]));

create policy gamification_freezes_select_admin on public.gamification_freezes for select to authenticated
  using (public.has_staff_access(array['administrator']::public.staff_role[]));

-- Internal functions are never exposed; the rest are callable by signed-in people only.
revoke all on function
  public.gamification_thresholds(), public.gamification_level(integer),
  public.challenge_progress(uuid, uuid), public.gamification_facts(uuid),
  public.gamification_earned_badges(uuid), public.gamification_sync(uuid),
  public.gamification_on_proposal(), public.gamification_on_participant(),
  public.gamification_on_contract_status(), public.gamification_on_review(),
  public.gamification_on_team_member(), public.gamification_on_profile(),
  public.profile_is_public_developer(uuid),
  public.my_progress(), public.my_challenge_progress(), public.set_badge_visibility(text, boolean),
  public.create_challenge(text, text, text, integer, timestamptz, timestamptz, integer),
  public.end_challenge(uuid), public.reverse_xp_event(uuid, text),
  public.freeze_gamification(uuid, text), public.unfreeze_gamification(uuid)
  from public, anon, authenticated;

grant execute on function public.profile_is_public_developer(uuid) to anon, authenticated;
grant execute on function public.my_progress(), public.my_challenge_progress(),
  public.set_badge_visibility(text, boolean),
  public.create_challenge(text, text, text, integer, timestamptz, timestamptz, integer),
  public.end_challenge(uuid), public.reverse_xp_event(uuid, text),
  public.freeze_gamification(uuid, text), public.unfreeze_gamification(uuid)
  to authenticated;

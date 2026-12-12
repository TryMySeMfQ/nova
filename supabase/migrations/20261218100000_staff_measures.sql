-- Staff measures (warnings/restrictions), spec section 3.5 ("Sistema de advertências"). Decided in chat
-- 2026-12-12: moderator applies orientação/advertência/encaminhamento_administrador; only administrator
-- applies restrição/suspensão temporária. V1 scope only: record, show to staff and to the affected
-- person, and let them contest in text. It does NOT enforce restrição/suspensão anywhere in the app yet
-- (no login or action block) — that is separate, larger follow-up work, not covered by this decision.

create type public.staff_measure_type as enum (
  'orientacao', 'advertencia', 'restricao_temporaria', 'suspensao_temporaria', 'encaminhamento_administrador'
);

create table public.staff_measures (
  id uuid primary key default gen_random_uuid(),
  target_user_id uuid not null references public.profiles (id) on delete cascade,
  staff_id uuid not null references public.profiles (id) on delete restrict,
  measure_type public.staff_measure_type not null,
  justification text not null check (char_length(btrim(justification)) between 10 and 1000),
  evidence text check (evidence is null or char_length(btrim(evidence)) <= 1000),
  report_id uuid references public.reports (id) on delete set null,
  expires_at timestamptz,
  appeal_text text check (appeal_text is null or char_length(btrim(appeal_text)) between 10 and 1000),
  appealed_at timestamptz,
  created_at timestamptz not null default now(),
  -- Restricting or suspending always needs an end date; the lighter measures never do.
  constraint staff_measures_expiry_required check (
    measure_type not in ('restricao_temporaria', 'suspensao_temporaria') or expires_at is not null
  )
);
create index staff_measures_target_idx on public.staff_measures (target_user_id, created_at desc);
create index staff_measures_report_idx on public.staff_measures (report_id);

alter table public.staff_measures enable row level security;
revoke all on public.staff_measures from anon, authenticated;
grant select on public.staff_measures to authenticated;
grant select, insert, update, delete on public.staff_measures to service_role;

-- The affected person sees their own history (to know what was applied and to contest it).
create policy staff_measures_select_target on public.staff_measures for select to authenticated
  using (target_user_id = (select auth.uid()));
-- Staff with a 2FA session sees everyone's, for context on a report or on the history page.
create policy staff_measures_select_staff on public.staff_measures for select to authenticated
  using (public.has_staff_access());

-- Applies a measure to a user. Role split by weight: a lighter measure (orientação, advertência,
-- encaminhamento ao administrador) only needs staff with 2FA; restricting or suspending the account
-- needs an administrator, even though nothing else in the app enforces it yet. Always audited.
create function public.apply_staff_measure(
  p_target uuid, p_measure text, p_justification text, p_evidence text, p_report uuid, p_expires_at timestamptz
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_justification text := btrim(coalesce(p_justification, ''));
  v_evidence text := nullif(btrim(coalesce(p_evidence, '')), '');
  v_id uuid;
begin
  if p_measure not in ('orientacao', 'advertencia', 'restricao_temporaria', 'suspensao_temporaria', 'encaminhamento_administrador') then
    raise exception 'invalid_measure' using errcode = '23514';
  end if;

  if p_measure in ('restricao_temporaria', 'suspensao_temporaria') then
    if not public.has_staff_access(array['administrator']::public.staff_role[]) then
      raise exception 'forbidden' using errcode = '42501';
    end if;
  else
    if not public.has_staff_access() then
      raise exception 'forbidden' using errcode = '42501';
    end if;
  end if;

  if char_length(v_justification) < 10 or char_length(v_justification) > 1000 then
    raise exception 'justification_required' using errcode = '23514';
  end if;
  if p_measure in ('restricao_temporaria', 'suspensao_temporaria') and p_expires_at is null then
    raise exception 'expiry_required' using errcode = '23514';
  end if;
  if p_target = v_uid then
    raise exception 'cannot_target_self' using errcode = '23514';
  end if;
  if not exists (select 1 from public.profiles where id = p_target) then
    raise exception 'user_not_found' using errcode = 'P0002';
  end if;
  if p_report is not null and not exists (select 1 from public.reports where id = p_report) then
    raise exception 'report_not_found' using errcode = 'P0002';
  end if;

  insert into public.staff_measures (target_user_id, staff_id, measure_type, justification, evidence, report_id, expires_at)
  values (p_target, v_uid, p_measure::public.staff_measure_type, v_justification, v_evidence, p_report, p_expires_at)
  returning id into v_id;

  perform public.write_audit('staff_measure.' || p_measure, 'profile', p_target::text,
    jsonb_build_object('measure_id', v_id, 'report_id', p_report));

  return v_id;
end;
$$;

-- The affected person contests a measure applied to them. One appeal per measure (first write wins);
-- staff read it from the history, there is no automated outcome in this version.
create function public.appeal_staff_measure(p_id uuid, p_text text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_text text := btrim(coalesce(p_text, ''));
  v_target uuid;
  v_appealed timestamptz;
begin
  if char_length(v_text) < 10 or char_length(v_text) > 1000 then
    raise exception 'appeal_text_required' using errcode = '23514';
  end if;

  select target_user_id, appealed_at into v_target, v_appealed from public.staff_measures where id = p_id for update;
  if not found then
    raise exception 'measure_not_found' using errcode = 'P0002';
  end if;
  if v_target <> v_uid then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if v_appealed is not null then
    raise exception 'already_appealed' using errcode = '55000';
  end if;

  update public.staff_measures set appeal_text = v_text, appealed_at = now() where id = p_id;
  perform public.write_audit('staff_measure.appeal', 'profile', v_target::text, jsonb_build_object('measure_id', p_id));
end;
$$;

revoke all on function public.apply_staff_measure(uuid, text, text, text, uuid, timestamptz),
  public.appeal_staff_measure(uuid, text) from public;
grant execute on function public.apply_staff_measure(uuid, text, text, text, uuid, timestamptz),
  public.appeal_staff_measure(uuid, text) to authenticated;

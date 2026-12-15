-- Intermediate report statuses (issue #16, D-111). New migration: earlier ones are never edited.
--
-- D-51 stays as it is: a report is `open` until the staff decides (dismiss/resolve + note). The new
-- "triage" is a SEPARATE, informational field, so everything that depends on `open` keeps working
-- exactly as before: one open report per reporter and target, the limit of 20 open reports, the
-- reading of a reported chat by the moderation (D-53) and the notification to the reporter.
--
--   * null            = not triaged yet (shown as "Pendente")
--   * in_review       = "Em análise"
--   * awaiting_info   = "Aguardando informações"
--   * forwarded       = "Encaminhada"
--   * Staff with a 2FA session change it freely while the report is open; each change is audited.
--     Nothing is sent to the reporter. It does not close the report and has no deadline (no SLA).
--   * "Urgent" is NOT stored: the app derives it from the reason (fraud), so it cannot drift.
-- Spec: docs/specs/staff-measures.md (the item this closes) and docs/specs/teams-moderation-chat.md (section 3).

alter table public.reports
  add column triage text check (triage in ('in_review', 'awaiting_info', 'forwarded'));

-- Same privileges and RLS as before: staff read through `reports_select_staff`; nobody writes through
-- the API (the table grants are untouched), only this function does.
create function public.set_report_triage(p_id uuid, p_triage text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_report public.reports%rowtype;
begin
  if not public.has_staff_access() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_triage is not null and p_triage not in ('in_review', 'awaiting_info', 'forwarded') then
    raise exception 'invalid triage' using errcode = '23514';
  end if;

  select * into v_report from public.reports where id = p_id for update;
  if not found then
    raise exception 'report_not_found' using errcode = 'P0002';
  end if;
  if v_report.status <> 'open' then
    raise exception 'invalid_state' using errcode = '55000';
  end if;
  if v_report.triage is not distinct from p_triage then
    return; -- nothing changed: no write and no audit entry
  end if;

  update public.reports set triage = p_triage where id = p_id;
  perform public.write_audit(
    'report.triage', 'report', p_id::text,
    jsonb_build_object('from', v_report.triage, 'to', p_triage)
  );
end;
$$;

revoke all on function public.set_report_triage(uuid, text) from public;
grant execute on function public.set_report_triage(uuid, text) to authenticated;

-- Persistent rate limiting shared by every server instance (docs/specs/ai-assistant.md, section 14).
-- Fixed window per key. Only the server (service_role) can call it: browsers never see this table.

create table public.rate_limits (
  key text primary key,
  window_start timestamptz not null default now(),
  hits integer not null default 0
);

alter table public.rate_limits enable row level security;
-- No policy on purpose: anon and authenticated cannot read or write the counters.
revoke all on public.rate_limits from anon, authenticated;
grant select, insert, update, delete on public.rate_limits to service_role;

-- Counts one hit for p_key. Returns 0 when allowed, or the seconds to wait when the limit is reached.
create function public.consume_rate_limit(p_key text, p_max integer, p_window_seconds integer)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_start timestamptz;
  v_hits integer;
begin
  if p_key is null or length(p_key) = 0 or length(p_key) > 200 or p_max < 1 or p_window_seconds < 1 then
    raise exception 'invalid rate limit arguments';
  end if;

  insert into public.rate_limits as r (key, window_start, hits)
  values (p_key, now(), 1)
  on conflict (key) do update
    set window_start = case
          when r.window_start + make_interval(secs => p_window_seconds) <= now() then now()
          else r.window_start
        end,
        hits = case
          when r.window_start + make_interval(secs => p_window_seconds) <= now() then 1
          else r.hits + 1
        end
  returning window_start, hits into v_start, v_hits;

  -- Housekeeping: now and then, drop counters idle for a day.
  if random() < 0.01 then
    delete from public.rate_limits where window_start < now() - interval '1 day';
  end if;

  if v_hits > p_max then
    return greatest(1, ceil(extract(epoch from (v_start + make_interval(secs => p_window_seconds) - now())))::integer);
  end if;
  return 0;
end;
$$;

revoke all on function public.consume_rate_limit(text, integer, integer) from public, anon, authenticated;
grant execute on function public.consume_rate_limit(text, integer, integer) to service_role;

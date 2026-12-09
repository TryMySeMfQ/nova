-- Developer avatar: a color and a frame the person picks, unlocked by level and badges.
-- The unlock rules live here, so nobody can pick a frame they have not earned by editing a request.

alter table public.profiles
  add column avatar_color text check (avatar_color is null or avatar_color in ('aurora', 'mar', 'mata', 'brasa', 'ouro')),
  add column avatar_frame text check (avatar_frame is null or avatar_frame in ('anel', 'duplo', 'brilho', 'coroa'));
-- Not granted to authenticated: the only way to change them is public.set_my_avatar().

-- What the caller has unlocked. Colors: two are free, three come with badges. Frames come with levels.
create function public.my_avatar_unlocks()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v_level integer;
  v_colors text[] := array['aurora', 'mar'];
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  perform public.gamification_sync(v_uid);
  select public.gamification_level(coalesce(sum(points), 0)::integer) into v_level
  from public.xp_events where user_id = v_uid and reversed_at is null;

  if exists (select 1 from public.user_badges where user_id = v_uid and badge_code = 'first_hire') then
    v_colors := array_append(v_colors, 'brasa');
  end if;
  if exists (select 1 from public.user_badges where user_id = v_uid and badge_code = 'first_delivery') then
    v_colors := array_append(v_colors, 'mata');
  end if;
  if exists (select 1 from public.user_badges where user_id = v_uid and badge_code = 'first_five_star') then
    v_colors := array_append(v_colors, 'ouro');
  end if;

  return jsonb_build_object(
    'colors', to_jsonb(v_colors),
    'frames', to_jsonb(array_remove(array[
      case when v_level >= 2 then 'anel' end,
      case when v_level >= 3 then 'duplo' end,
      case when v_level >= 4 then 'brilho' end,
      case when v_level >= 5 then 'coroa' end
    ], null))
  );
end;
$$;

-- Null means "no choice": the default color from the name, and no frame.
create function public.set_my_avatar(p_color text, p_frame text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v_unlocks jsonb;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if not exists (select 1 from public.profiles where id = v_uid and role = 'developer') then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  v_unlocks := public.my_avatar_unlocks();
  if p_color is not null and not (v_unlocks -> 'colors') ? p_color then
    raise exception 'avatar_locked' using errcode = 'P0001';
  end if;
  if p_frame is not null and not (v_unlocks -> 'frames') ? p_frame then
    raise exception 'avatar_locked' using errcode = 'P0001';
  end if;
  update public.profiles set avatar_color = p_color, avatar_frame = p_frame where id = v_uid;
end;
$$;

revoke all on function public.my_avatar_unlocks(), public.set_my_avatar(text, text) from public, anon, authenticated;
grant execute on function public.my_avatar_unlocks(), public.set_my_avatar(text, text) to authenticated;

-- Profile images: developer photo, company logo and cover, team logo (ADR 0009, D-96 to D-98).
--   * One private bucket `images`; files are only read through short-lived signed URLs made on the server.
--   * The owner writes files under their own prefix (`p/<profile id>/...`, or `t/<team id>/...` for the team
--     leader). The row that says what is current, and its status, changes only through the functions below.
--   * Every new or replaced image starts `pending`. It is public only after a moderator approves it AND while
--     the owner (profile or team) is public, so it goes offline when the profile turns private.
--   * One image per owner and purpose: replacing resets the status to `pending`.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('images', 'images', false, 4194304, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = false,
      file_size_limit = 4194304,
      allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'];

create table public.profile_images (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid references public.profiles (id) on delete cascade,
  team_id uuid references public.teams (id) on delete cascade,
  purpose text not null check (purpose in ('photo', 'logo', 'cover')),
  path text not null unique check (char_length(path) between 10 and 200),
  mime text not null check (mime in ('image/jpeg', 'image/png', 'image/webp')),
  size_bytes integer not null check (size_bytes between 1 and 4194304),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  rejection_reason text check (rejection_reason is null or char_length(rejection_reason) <= 300),
  reviewed_by uuid references public.profiles (id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profile_images_one_owner check ((profile_id is null) <> (team_id is null)),
  constraint profile_images_team_logo_only check (team_id is null or purpose = 'logo'),
  constraint profile_images_rejection_reason check (status = 'rejected' or rejection_reason is null)
);

create unique index profile_images_profile_purpose on public.profile_images (profile_id, purpose) where profile_id is not null;
create unique index profile_images_team_purpose on public.profile_images (team_id, purpose) where team_id is not null;
create index profile_images_pending on public.profile_images (created_at) where status = 'pending';

create trigger profile_images_set_updated_at
  before update on public.profile_images
  for each row execute function public.set_updated_at();

alter table public.profile_images enable row level security;
revoke all on public.profile_images from anon, authenticated;
grant select on public.profile_images to authenticated;
grant select, insert, update, delete on public.profile_images to service_role;

-- The owner (or the team leader) sees their own rows, including status and rejection reason.
create policy profile_images_select_own on public.profile_images for select to authenticated
  using (
    profile_id = (select auth.uid())
    or team_id in (select t.id from public.teams t where t.leader_id = (select auth.uid()))
  );

-- Storage: the owner writes and removes files only under their own prefix.
create function public.can_write_image_path(p_name text)
returns boolean language sql stable security definer set search_path = '' as $$
  select case split_part(p_name, '/', 1)
    when 'p' then split_part(p_name, '/', 2) = (select auth.uid())::text
    when 't' then exists (
      select 1 from public.teams t
      where t.id::text = split_part(p_name, '/', 2) and t.leader_id = (select auth.uid())
    )
    else false
  end;
$$;
revoke all on function public.can_write_image_path(text) from public;
grant execute on function public.can_write_image_path(text) to authenticated;

create policy images_insert_own on storage.objects for insert to authenticated
  with check (bucket_id = 'images' and public.can_write_image_path(name));
-- Deleting and replacing a file also needs to see it, so the owner may read their own files.
create policy images_select_own on storage.objects for select to authenticated
  using (bucket_id = 'images' and public.can_write_image_path(name));
create policy images_update_own on storage.objects for update to authenticated
  using (bucket_id = 'images' and public.can_write_image_path(name))
  with check (bucket_id = 'images' and public.can_write_image_path(name));
create policy images_delete_own on storage.objects for delete to authenticated
  using (bucket_id = 'images' and public.can_write_image_path(name));

-- Registers an uploaded file as the current image for an owner and purpose, status `pending`.
-- Returns the path of the file it replaced (or null) so the server can delete it.
create function public.register_profile_image(
  p_team uuid, p_purpose text, p_path text, p_mime text, p_size integer
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_role public.account_role;
  v_old text;
  v_limit integer := case p_purpose when 'cover' then 4194304 else 2097152 end;
begin
  if v_uid is null then
    raise exception 'unauthenticated' using errcode = '42501';
  end if;
  if p_purpose not in ('photo', 'logo', 'cover') or p_size > v_limit or p_size < 1 then
    raise exception 'invalid_image' using errcode = '22023';
  end if;

  if p_team is null then
    select role into v_role from public.profiles where id = v_uid;
    if v_role is null
       or (v_role = 'developer' and p_purpose <> 'photo')
       or (v_role = 'client' and p_purpose not in ('logo', 'cover')) then
      raise exception 'forbidden' using errcode = '42501';
    end if;
    if p_path not like 'p/' || v_uid::text || '/%' then
      raise exception 'invalid_path' using errcode = '22023';
    end if;
    select path into v_old from public.profile_images where profile_id = v_uid and purpose = p_purpose for update;
    insert into public.profile_images (profile_id, purpose, path, mime, size_bytes)
    values (v_uid, p_purpose, p_path, p_mime, p_size)
    on conflict (profile_id, purpose) where profile_id is not null do update
      set path = excluded.path, mime = excluded.mime, size_bytes = excluded.size_bytes,
          status = 'pending', rejection_reason = null, reviewed_by = null, reviewed_at = null;
  else
    if p_purpose <> 'logo'
       or not exists (select 1 from public.teams where id = p_team and leader_id = v_uid) then
      raise exception 'forbidden' using errcode = '42501';
    end if;
    if p_path not like 't/' || p_team::text || '/%' then
      raise exception 'invalid_path' using errcode = '22023';
    end if;
    select path into v_old from public.profile_images where team_id = p_team and purpose = 'logo' for update;
    insert into public.profile_images (team_id, purpose, path, mime, size_bytes)
    values (p_team, 'logo', p_path, p_mime, p_size)
    on conflict (team_id, purpose) where team_id is not null do update
      set path = excluded.path, mime = excluded.mime, size_bytes = excluded.size_bytes,
          status = 'pending', rejection_reason = null, reviewed_by = null, reviewed_at = null;
  end if;

  return v_old;
end;
$$;

-- Removes the current image of an owner and purpose. Returns its path so the server can delete the file.
create function public.remove_profile_image(p_team uuid, p_purpose text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_path text;
begin
  if v_uid is null then
    raise exception 'unauthenticated' using errcode = '42501';
  end if;
  if p_team is null then
    delete from public.profile_images where profile_id = v_uid and purpose = p_purpose returning path into v_path;
  else
    if not exists (select 1 from public.teams where id = p_team and leader_id = v_uid) then
      raise exception 'forbidden' using errcode = '42501';
    end if;
    delete from public.profile_images where team_id = p_team and purpose = p_purpose returning path into v_path;
  end if;
  return v_path;
end;
$$;

-- Public read: approved images of owners that are public right now. Returns paths only; the server signs them.
create function public.get_public_image_paths(p_profiles uuid[] default null, p_teams uuid[] default null)
returns table (profile_id uuid, team_id uuid, purpose text, path text)
language sql
stable
security definer
set search_path = ''
as $$
  select i.profile_id, i.team_id, i.purpose, i.path
  from public.profile_images i
  where i.status = 'approved'
    and (
      (i.profile_id = any (coalesce(p_profiles, '{}')) and exists (
         select 1 from public.profiles p where p.id = i.profile_id and p.is_public))
      or (i.team_id = any (coalesce(p_teams, '{}')) and exists (
         select 1 from public.teams t where t.id = i.team_id and t.is_public))
    );
$$;

-- Moderation queue (staff with 2FA only).
create function public.list_pending_images()
returns table (id uuid, owner_name text, owner_kind text, purpose text, path text, created_at timestamptz)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.has_staff_access() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  return query
    select i.id,
           coalesce(p.display_name, t.name),
           case when i.team_id is null then 'profile' else 'team' end,
           i.purpose, i.path, i.created_at
    from public.profile_images i
    left join public.profiles p on p.id = i.profile_id
    left join public.teams t on t.id = i.team_id
    where i.status = 'pending'
    order by i.created_at;
end;
$$;

create function public.review_profile_image(p_id uuid, p_approve boolean, p_reason text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_img public.profile_images;
  v_owner uuid;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
begin
  if not public.has_staff_access() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if not p_approve and v_reason is null then
    raise exception 'reason_required' using errcode = '22023';
  end if;

  select * into v_img from public.profile_images where id = p_id for update;
  if v_img.id is null then
    raise exception 'image_not_found' using errcode = 'P0002';
  end if;
  if v_img.status <> 'pending' then
    raise exception 'invalid_state' using errcode = '55000';
  end if;
  if v_img.profile_id = (select auth.uid()) then
    raise exception 'cannot_review_own_image' using errcode = '42501';
  end if;

  update public.profile_images
     set status = case when p_approve then 'approved' else 'rejected' end,
         rejection_reason = case when p_approve then null else left(v_reason, 300) end,
         reviewed_by = (select auth.uid()), reviewed_at = now()
   where id = p_id;

  perform public.write_audit(
    case when p_approve then 'image.approve' else 'image.reject' end, 'profile_image', p_id::text,
    jsonb_build_object('purpose', v_img.purpose));

  v_owner := coalesce(v_img.profile_id, (select leader_id from public.teams where id = v_img.team_id));
  perform public.notify(
    v_owner, 'image_review',
    case when p_approve then 'Imagem aprovada' else 'Imagem não aprovada' end,
    case when p_approve then 'Sua imagem passou pela moderação e já pode aparecer no perfil público.'
         else 'Sua imagem não foi aprovada: ' || left(v_reason, 200) end,
    case when v_img.profile_id is null then '/equipes/' || v_img.team_id::text else '/perfil' end);
end;
$$;

revoke all on function public.register_profile_image(uuid, text, text, text, integer) from public;
revoke all on function public.remove_profile_image(uuid, text) from public;
revoke all on function public.get_public_image_paths(uuid[], uuid[]) from public;
revoke all on function public.list_pending_images() from public;
revoke all on function public.review_profile_image(uuid, boolean, text) from public;
grant execute on function public.register_profile_image(uuid, text, text, text, integer) to authenticated;
grant execute on function public.remove_profile_image(uuid, text) to authenticated;
grant execute on function public.get_public_image_paths(uuid[], uuid[]) to anon, authenticated;
grant execute on function public.list_pending_images() to authenticated;
grant execute on function public.review_profile_image(uuid, boolean, text) to authenticated;

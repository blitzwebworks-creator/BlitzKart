alter table public.promotional_banners
  add column if not exists image_url text,
  add column if not exists cta_text text not null default 'Explore',
  add column if not exists display_order integer not null default 0;

with ordered as (
  select id, row_number() over (order by created_at asc, id asc) - 1 as position
  from public.promotional_banners
)
update public.promotional_banners as banners
set display_order = ordered.position
from ordered
where banners.id = ordered.id;

create index if not exists promotional_banners_active_order_idx
  on public.promotional_banners (display_order, created_at desc)
  where is_active;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('promotional-banners', 'promotional-banners', true, 5242880, array['image/jpeg','image/png','image/webp','image/avif'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists promotional_banners_image_public_read on storage.objects;
create policy promotional_banners_image_public_read
  on storage.objects for select to anon, authenticated
  using (bucket_id = 'promotional-banners');

drop policy if exists promotional_banners_image_admin_insert on storage.objects;
create policy promotional_banners_image_admin_insert
  on storage.objects for insert to authenticated
  with check (bucket_id = 'promotional-banners' and public.is_admin());

drop policy if exists promotional_banners_image_admin_update on storage.objects;
create policy promotional_banners_image_admin_update
  on storage.objects for update to authenticated
  using (bucket_id = 'promotional-banners' and public.is_admin())
  with check (bucket_id = 'promotional-banners' and public.is_admin());

drop policy if exists promotional_banners_image_admin_delete on storage.objects;
create policy promotional_banners_image_admin_delete
  on storage.objects for delete to authenticated
  using (bucket_id = 'promotional-banners' and public.is_admin());

create or replace function public.admin_move_promotional_banner(p_banner_id uuid, p_direction integer)
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  current_position integer;
  neighbor_id uuid;
  neighbor_position integer;
begin
  if not public.is_admin() then
    raise exception 'Administrator access required.' using errcode = '42501';
  end if;
  if p_direction not in (-1, 1) then
    raise exception 'Invalid banner movement.' using errcode = '22023';
  end if;

  select display_order into current_position
  from public.promotional_banners
  where id = p_banner_id
  for update;

  if current_position is null then return; end if;

  if p_direction = -1 then
    select id, display_order into neighbor_id, neighbor_position
    from public.promotional_banners
    where display_order < current_position
    order by display_order desc, created_at desc
    limit 1
    for update;
  else
    select id, display_order into neighbor_id, neighbor_position
    from public.promotional_banners
    where display_order > current_position
    order by display_order asc, created_at asc
    limit 1
    for update;
  end if;

  if neighbor_id is null then return; end if;
  update public.promotional_banners set display_order = -1 where id = p_banner_id;
  update public.promotional_banners set display_order = current_position, updated_at = now() where id = neighbor_id;
  update public.promotional_banners set display_order = neighbor_position, updated_at = now() where id = p_banner_id;
end;
$$;

revoke all on function public.admin_move_promotional_banner(uuid, integer) from public, anon;
grant execute on function public.admin_move_promotional_banner(uuid, integer) to authenticated;

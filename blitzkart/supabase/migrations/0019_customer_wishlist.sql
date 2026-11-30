create table if not exists public.wishlist_items (
  customer_id uuid not null references auth.users(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (customer_id, product_id)
);

create index if not exists wishlist_items_customer_created_idx
  on public.wishlist_items(customer_id, created_at desc);

alter table public.wishlist_items enable row level security;
revoke all on public.wishlist_items from anon, public;
grant select, insert, delete on public.wishlist_items to authenticated;

drop policy if exists wishlist_items_read_own on public.wishlist_items;
create policy wishlist_items_read_own on public.wishlist_items
  for select to authenticated using (customer_id = auth.uid());

drop policy if exists wishlist_items_add_own on public.wishlist_items;
create policy wishlist_items_add_own on public.wishlist_items
  for insert to authenticated with check (customer_id = auth.uid());

drop policy if exists wishlist_items_remove_own on public.wishlist_items;
create policy wishlist_items_remove_own on public.wishlist_items
  for delete to authenticated using (customer_id = auth.uid());

notify pgrst, 'reload schema';

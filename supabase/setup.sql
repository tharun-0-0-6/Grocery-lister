create table if not exists public.products (
  id text primary key,
  name text not null,
  image_path text not null,
  unit_type text not null check (unit_type in ('kg', 'litre', 'number', 'rupee')),
  category text,
  is_active boolean not null default true,
  image_version text not null default '1',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.products drop constraint if exists products_unit_type_check;
alter table public.products
  add constraint products_unit_type_check
  check (unit_type in ('kg', 'litre', 'number', 'rupee'));

create index if not exists products_active_name_idx
  on public.products (is_active, name);

create unique index if not exists products_name_unique_idx
  on public.products (lower(btrim(name)));

insert into public.products (id, name, image_path, unit_type, category, is_active, image_version)
values
  ('rice', 'Rice', 'products/rice.jpg', 'kg', 'Staples', true, '1'),
  ('milk', 'Milk', 'products/milk.jpg', 'litre', 'Dairy', true, '1'),
  ('eggs', 'Eggs', 'products/eggs.jpg', 'number', 'Dairy', true, '1'),
  ('coriander', 'Coriander', 'products/coriander.svg', 'rupee', 'Herbs', true, '1'),
  ('sugar', 'Sugar', 'products/sugar.jpg', 'kg', 'Staples', true, '1'),
  ('oil', 'Cooking Oil', 'products/oil.jpg', 'litre', 'Cooking', true, '1')
on conflict (id) do update set
  name = excluded.name,
  image_path = excluded.image_path,
  unit_type = excluded.unit_type,
  category = excluded.category,
  is_active = excluded.is_active,
  image_version = excluded.image_version,
  updated_at = now();

alter table public.products enable row level security;

grant select on table public.products to anon;
grant select, insert, update on table public.products to service_role;

create policy "Anyone can read active products"
  on public.products for select
  using (is_active = true);

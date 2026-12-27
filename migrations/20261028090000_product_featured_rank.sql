-- «اختياراتنا» gets an explicit, owner-controlled order.
-- featured_rank is independent from category/product sort_order: reordering
-- the featured rail must never move an item inside its category.
-- Nullable on purpose: legacy/sample rows without a rank keep their current
-- menu order in the app until the owner reorders or adds an item.
alter table menu_v3.products
  add column if not exists featured_rank integer;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'products_featured_rank_positive_ck'
      and conrelid = 'menu_v3.products'::regclass
  ) then
    alter table menu_v3.products
      add constraint products_featured_rank_positive_ck
      check (featured_rank is null or featured_rank > 0);
  end if;
end $$;

create index if not exists products_featured_rank_idx
  on menu_v3.products (tenant_id, featured_rank)
  where is_featured = true;

-- Backfill current featured items in the order guests see them today
-- (category order, then product order, then creation). Tenants above the
-- 6-item limit keep every featured item ranked — nothing is silently
-- un-featured; Studio shows an over-limit banner until the owner fixes it.
with offsets as (
  select tenant_id, coalesce(max(featured_rank), 0) as base
  from menu_v3.products
  where is_featured = true
  group by tenant_id
), ranked as (
  select
    p.id,
    offsets.base + row_number() over (
      partition by p.tenant_id
      order by c.sort_order nulls last, p.sort_order, p.created_at, p.id
    ) as rn
  from menu_v3.products p
  left join menu_v3.categories c
    on c.id = p.category_id and c.tenant_id = p.tenant_id
  join offsets on offsets.tenant_id = p.tenant_id
  where p.is_featured = true and p.featured_rank is null
)
update menu_v3.products p
set featured_rank = ranked.rn
from ranked
where ranked.id = p.id;

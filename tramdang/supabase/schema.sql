-- =====================================================================
-- SHOP HOA TRÂM ĐẶNG – cơ sở dữ liệu Supabase (chạy MỘT LẦN trên project mới)
-- Supabase → SQL Editor → New query → dán toàn bộ file này → Run.
-- Gồm: 1) bảng cửa hàng hoa  2) hàm kho/đơn  3) cho thuê xe  4) tài khoản đăng nhập
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. BẢNG DỮ LIỆU CỬA HÀNG HOA (tiền tố kf_)
-- ---------------------------------------------------------------------
create table public.kf_members (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create or replace function public.kf_is_member() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.kf_members where user_id = (select auth.uid()));
$$;
revoke execute on function public.kf_is_member() from public, anon;
grant execute on function public.kf_is_member() to authenticated;

create table public.kf_settings (
  id smallint primary key default 1 check (id = 1),
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create sequence public.kf_material_code_seq;
create table public.kf_materials (
  id bigint generated always as identity primary key,
  code text not null unique default ('NL-' || lpad(nextval('public.kf_material_code_seq')::text, 3, '0')),
  name text not null check (length(trim(name)) > 0),
  category text not null,
  variant text not null default '',
  supplier text not null default '',
  purchase_unit text not null,
  use_unit text not null,
  conversion numeric(12,3) not null default 1 check (conversion > 0),
  purchase_price numeric(14,2) not null default 0 check (purchase_price >= 0),
  min_stock numeric(14,3) not null default 0 check (min_stock >= 0),
  note text not null default '',
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter sequence public.kf_material_code_seq owned by public.kf_materials.code;

create table public.kf_lots (
  id bigint generated always as identity primary key,
  material_id bigint not null references public.kf_materials(id) on delete restrict,
  received_on date not null default current_date,
  supplier text not null default '',
  purchase_qty numeric(14,3) not null default 0,
  purchase_price numeric(14,2) not null default 0,
  qty_in numeric(14,3) not null check (qty_in > 0),
  qty_left numeric(14,3) not null check (qty_left >= 0 and qty_left <= qty_in),
  unit_cost numeric(16,4) not null check (unit_cost >= 0),
  source text not null default 'purchase' check (source in ('purchase','opening','adjust')),
  note text not null default '',
  created_at timestamptz not null default now()
);
create index kf_lots_fifo_idx on public.kf_lots (material_id, received_on, id) where qty_left > 0;

create sequence public.kf_product_code_seq;
create table public.kf_products (
  id bigint generated always as identity primary key,
  code text not null unique default ('SP-' || lpad(nextval('public.kf_product_code_seq')::text, 3, '0')),
  name text not null check (length(trim(name)) > 0),
  category text not null default '',
  size text not null default '',
  price numeric(14,2) not null default 0 check (price >= 0),
  labor_cost numeric(14,2) not null default 0 check (labor_cost >= 0),
  items jsonb not null default '[]'::jsonb,
  note text not null default '',
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter sequence public.kf_product_code_seq owned by public.kf_products.code;

create table public.kf_orders (
  id bigint generated always as identity primary key,
  code text not null unique,
  order_date date not null default current_date,
  delivery_date date,
  delivery_time text not null default '',
  customer_name text not null,
  customer_phone text not null default '',
  receiver_name text not null default '',
  receiver_phone text not null default '',
  address text not null default '',
  channel text not null default 'Trực tiếp',
  fee_pct numeric(5,2) not null default 0 check (fee_pct >= 0 and fee_pct < 100),
  subtotal numeric(14,2) not null default 0,
  discount numeric(14,2) not null default 0 check (discount >= 0),
  ship_fee numeric(14,2) not null default 0 check (ship_fee >= 0),
  ship_cost numeric(14,2) not null default 0 check (ship_cost >= 0),
  total numeric(14,2) not null default 0,
  paid numeric(14,2) not null default 0 check (paid >= 0),
  cost_total numeric(14,2) not null default 0,
  labor_cost numeric(14,2) not null default 0,
  status text not null default 'Mới',
  card_message text not null default '',
  note text not null default '',
  legacy boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index kf_orders_date_idx on public.kf_orders (order_date desc);

create table public.kf_order_items (
  id bigint generated always as identity primary key,
  order_id bigint not null references public.kf_orders(id) on delete cascade,
  kind text not null check (kind in ('product','material','service')),
  product_id bigint references public.kf_products(id) on delete set null,
  material_id bigint references public.kf_materials(id) on delete set null,
  name text not null,
  unit text not null default '',
  qty numeric(14,3) not null check (qty > 0),
  unit_price numeric(14,2) not null default 0 check (unit_price >= 0),
  amount numeric(14,2) not null default 0,
  cost numeric(14,2) not null default 0
);
create index kf_order_items_order_idx on public.kf_order_items (order_id);

create table public.kf_movements (
  id bigint generated always as identity primary key,
  material_id bigint not null references public.kf_materials(id) on delete restrict,
  lot_id bigint references public.kf_lots(id) on delete cascade,
  kind text not null check (kind in ('in','sale','use','waste','adjust_in','adjust_out')),
  qty numeric(14,3) not null check (qty > 0),
  unit_cost numeric(16,4) not null default 0,
  occurred_on date not null default current_date,
  order_id bigint references public.kf_orders(id) on delete cascade,
  note text not null default '',
  created_at timestamptz not null default now()
);
create index kf_movements_material_idx on public.kf_movements (material_id, occurred_on);
create index kf_movements_date_idx on public.kf_movements (occurred_on desc);
create index kf_movements_order_idx on public.kf_movements (order_id);
create index kf_movements_lot_idx on public.kf_movements (lot_id);

create table public.kf_cash (
  id bigint generated always as identity primary key,
  entry_date date not null default current_date,
  kind text not null check (kind in ('thu','chi')),
  category text not null default 'Khác',
  amount numeric(14,2) not null check (amount > 0),
  note text not null default '',
  order_id bigint references public.kf_orders(id) on delete cascade,
  lot_id bigint references public.kf_lots(id) on delete cascade,
  created_at timestamptz not null default now()
);
create index kf_cash_date_idx on public.kf_cash (entry_date desc);
create index kf_cash_order_idx on public.kf_cash (order_id);
create index kf_cash_lot_idx on public.kf_cash (lot_id);

create table public.kf_plans (
  id text primary key default gen_random_uuid()::text,
  type text not null default 'week' check (type in ('week','month','year')),
  date date not null,
  title text not null,
  category text not null default 'Khác',
  priority text not null default 'Vừa',
  status text not null default 'Chưa làm',
  details text not null default '',
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- 2. HÀM NGHIỆP VỤ KHO / ĐƠN HÀNG
-- ---------------------------------------------------------------------
-- Xuất kho theo FIFO (nhập trước - xuất trước). Trả về tổng giá vốn.
create or replace function public.kf_consume(
  p_material bigint, p_qty numeric, p_kind text, p_date date default current_date,
  p_order bigint default null, p_note text default ''
) returns numeric language plpgsql set search_path = '' as $$
declare
  v_left numeric := round(p_qty, 3);
  v_cost numeric := 0;
  v_take numeric;
  r record;
  v_name text;
  v_unit text;
begin
  if not public.kf_is_member() then raise exception 'Không có quyền'; end if;
  if p_qty is null or p_qty <= 0 then raise exception 'Số lượng xuất phải lớn hơn 0'; end if;
  if p_kind not in ('sale','use','waste','adjust_out') then raise exception 'Loại xuất không hợp lệ: %', p_kind; end if;
  for r in
    select id, qty_left, unit_cost from public.kf_lots
    where material_id = p_material and qty_left > 0
    order by received_on, id
    for update
  loop
    exit when v_left <= 0;
    v_take := least(r.qty_left, v_left);
    update public.kf_lots set qty_left = qty_left - v_take where id = r.id;
    insert into public.kf_movements (material_id, lot_id, kind, qty, unit_cost, occurred_on, order_id, note)
    values (p_material, r.id, p_kind, v_take, r.unit_cost, coalesce(p_date, current_date), p_order, coalesce(p_note, ''));
    v_cost := v_cost + v_take * r.unit_cost;
    v_left := v_left - v_take;
  end loop;
  if v_left > 0.0005 then
    select name || case when variant <> '' then ' (' || variant || ')' else '' end, use_unit into v_name, v_unit
    from public.kf_materials where id = p_material;
    raise exception 'Không đủ tồn kho: % – còn thiếu % %', coalesce(v_name, 'nguyên liệu #' || p_material), trim(to_char(v_left, 'FM999999990.###')), coalesce(v_unit, '');
  end if;
  return round(v_cost, 2);
end $$;

-- Nhập kho: tạo lô mới, ghi phiếu nhập, (tuỳ chọn) ghi chi tiền.
create or replace function public.kf_receive(
  p_material bigint, p_purchase_qty numeric, p_purchase_price numeric,
  p_date date default current_date, p_supplier text default '', p_note text default '',
  p_pay boolean default true, p_source text default 'purchase'
) returns bigint language plpgsql set search_path = '' as $$
declare
  m record;
  v_lot bigint;
  v_qty numeric;
  v_cost numeric;
begin
  if not public.kf_is_member() then raise exception 'Không có quyền'; end if;
  select * into m from public.kf_materials where id = p_material;
  if not found then raise exception 'Không tìm thấy nguyên liệu'; end if;
  if p_purchase_qty is null or p_purchase_qty <= 0 then raise exception 'Số lượng nhập phải lớn hơn 0'; end if;
  if p_purchase_price is null or p_purchase_price < 0 then raise exception 'Đơn giá không hợp lệ'; end if;
  if p_source not in ('purchase','opening','adjust') then raise exception 'Nguồn nhập không hợp lệ'; end if;
  v_qty := round(p_purchase_qty * m.conversion, 3);
  v_cost := p_purchase_price / m.conversion;
  insert into public.kf_lots (material_id, received_on, supplier, purchase_qty, purchase_price, qty_in, qty_left, unit_cost, source, note)
  values (p_material, coalesce(p_date, current_date), coalesce(nullif(trim(p_supplier), ''), m.supplier), p_purchase_qty, p_purchase_price,
          v_qty, v_qty, v_cost, p_source, coalesce(p_note, ''))
  returning id into v_lot;
  insert into public.kf_movements (material_id, lot_id, kind, qty, unit_cost, occurred_on, note)
  values (p_material, v_lot, case when p_source = 'adjust' then 'adjust_in' else 'in' end, v_qty, v_cost, coalesce(p_date, current_date), coalesce(p_note, ''));
  if p_pay and p_source = 'purchase' and p_purchase_qty * p_purchase_price > 0 then
    insert into public.kf_cash (entry_date, kind, category, amount, note, lot_id)
    values (coalesce(p_date, current_date), 'chi', 'Nhập hàng', round(p_purchase_qty * p_purchase_price, 2),
            'Nhập ' || trim(to_char(p_purchase_qty, 'FM999999990.###')) || ' ' || m.purchase_unit || ' ' || m.name
            || case when m.variant <> '' then ' (' || m.variant || ')' else '' end, v_lot);
  end if;
  if p_source = 'purchase' then
    update public.kf_materials
    set purchase_price = p_purchase_price,
        supplier = coalesce(nullif(trim(p_supplier), ''), supplier),
        updated_at = now()
    where id = p_material;
  end if;
  return v_lot;
end $$;

-- Xoá lô nhập nhầm (chỉ khi chưa xuất gì từ lô).
create or replace function public.kf_delete_lot(p_lot bigint) returns void
language plpgsql set search_path = '' as $$
declare l record;
begin
  if not public.kf_is_member() then raise exception 'Không có quyền'; end if;
  select * into l from public.kf_lots where id = p_lot for update;
  if not found then raise exception 'Không tìm thấy lô'; end if;
  if l.qty_left < l.qty_in then raise exception 'Lô này đã xuất một phần, không thể xoá. Hãy dùng Kiểm kê để điều chỉnh.'; end if;
  delete from public.kf_lots where id = p_lot; -- phiếu nhập & khoản chi gắn với lô tự xoá theo
end $$;

-- Kiểm kê: đặt tồn thực tế, hệ thống tự ghi chênh lệch.
create or replace function public.kf_adjust(p_material bigint, p_actual numeric, p_date date default current_date, p_note text default '')
returns numeric language plpgsql set search_path = '' as $$
declare
  v_now numeric;
  v_diff numeric;
  v_cost numeric;
  m record;
begin
  if not public.kf_is_member() then raise exception 'Không có quyền'; end if;
  if p_actual is null or p_actual < 0 then raise exception 'Số lượng thực tế không hợp lệ'; end if;
  select * into m from public.kf_materials where id = p_material;
  if not found then raise exception 'Không tìm thấy nguyên liệu'; end if;
  select coalesce(sum(qty_left), 0) into v_now from public.kf_lots where material_id = p_material;
  v_diff := round(p_actual - v_now, 3);
  if v_diff < 0 then
    perform public.kf_consume(p_material, -v_diff, 'adjust_out', p_date, null, coalesce(nullif(p_note, ''), 'Kiểm kê'));
  elsif v_diff > 0 then
    select unit_cost into v_cost from public.kf_lots where material_id = p_material order by received_on desc, id desc limit 1;
    v_cost := coalesce(v_cost, m.purchase_price / m.conversion);
    perform public.kf_receive(p_material, v_diff / m.conversion, v_cost * m.conversion, p_date, '', coalesce(nullif(p_note, ''), 'Kiểm kê'), false, 'adjust');
  end if;
  return v_diff;
end $$;

-- Tạo đơn hàng + trừ kho FIFO + ghi thu tiền, tất cả trong một giao dịch. Mã đơn: TDyyMMdd-nn
create or replace function public.kf_create_order(p jsonb) returns jsonb
language plpgsql set search_path = '' as $$
declare
  v_date date := coalesce(nullif(p->>'order_date', '')::date, current_date);
  v_code text;
  v_seq int;
  v_id bigint;
  it jsonb;
  comp jsonb;
  pr record;
  v_qty numeric;
  v_price numeric;
  v_item_cost numeric;
  v_cost numeric := 0;
  v_labor numeric := 0;
  v_subtotal numeric := 0;
  v_discount numeric := greatest(coalesce((p->>'discount')::numeric, 0), 0);
  v_ship_fee numeric := greatest(coalesce((p->>'ship_fee')::numeric, 0), 0);
  v_ship_cost numeric := greatest(coalesce((p->>'ship_cost')::numeric, 0), 0);
  v_fee numeric := coalesce((p->>'fee_pct')::numeric, 0);
  v_paid numeric := greatest(coalesce((p->>'paid')::numeric, 0), 0);
  v_total numeric;
  v_name text;
  v_unit text;
  v_kind text;
begin
  if not public.kf_is_member() then raise exception 'Không có quyền'; end if;
  if coalesce(trim(p->>'customer_name'), '') = '' then raise exception 'Vui lòng nhập tên khách hàng'; end if;
  if jsonb_typeof(p->'items') <> 'array' or jsonb_array_length(p->'items') = 0 then raise exception 'Đơn hàng chưa có sản phẩm nào'; end if;
  if v_fee < 0 or v_fee >= 100 then raise exception 'Phí kênh phải từ 0 đến dưới 100%%'; end if;

  select coalesce(max(nullif(regexp_replace(code, '^.*-', ''), '')::int), 0) + 1 into v_seq
  from public.kf_orders where code like 'TD' || to_char(v_date, 'YYMMDD') || '-%' and code ~ '-[0-9]+$';
  v_code := 'TD' || to_char(v_date, 'YYMMDD') || '-' || lpad(v_seq::text, 2, '0');

  insert into public.kf_orders (code, order_date, delivery_date, delivery_time, customer_name, customer_phone, receiver_name,
    receiver_phone, address, channel, fee_pct, discount, ship_fee, ship_cost, status, card_message, note)
  values (v_code, v_date, nullif(p->>'delivery_date', '')::date, coalesce(p->>'delivery_time', ''), trim(p->>'customer_name'),
    coalesce(trim(p->>'customer_phone'), ''), coalesce(trim(p->>'receiver_name'), ''), coalesce(trim(p->>'receiver_phone'), ''),
    coalesce(trim(p->>'address'), ''), coalesce(nullif(p->>'channel', ''), 'Trực tiếp'), v_fee, v_discount, v_ship_fee, v_ship_cost,
    coalesce(nullif(p->>'status', ''), 'Mới'), coalesce(p->>'card_message', ''), coalesce(p->>'note', ''))
  returning id into v_id;

  for it in select * from jsonb_array_elements(p->'items') loop
    v_kind := it->>'kind';
    v_qty := coalesce((it->>'qty')::numeric, 0);
    v_price := greatest(coalesce((it->>'unit_price')::numeric, 0), 0);
    v_item_cost := 0;
    if v_qty <= 0 then raise exception 'Số lượng mỗi dòng phải lớn hơn 0'; end if;
    if v_kind = 'product' then
      select * into pr from public.kf_products where id = (it->>'product_id')::bigint;
      if not found then raise exception 'Không tìm thấy mẫu sản phẩm'; end if;
      v_name := pr.code || ' · ' || pr.name || case when pr.size <> '' then ' (' || pr.size || ')' else '' end;
      v_unit := 'mẫu';
      for comp in select * from jsonb_array_elements(pr.items) loop
        if coalesce((comp->>'qty')::numeric, 0) > 0 then
          v_item_cost := v_item_cost + public.kf_consume((comp->>'material_id')::bigint, (comp->>'qty')::numeric * v_qty, 'sale', v_date, v_id, v_code);
        end if;
      end loop;
      v_labor := v_labor + pr.labor_cost * v_qty;
      insert into public.kf_order_items (order_id, kind, product_id, name, unit, qty, unit_price, amount, cost)
      values (v_id, 'product', pr.id, coalesce(nullif(trim(it->>'name'), ''), v_name), v_unit, v_qty, v_price, round(v_qty * v_price, 2), round(v_item_cost, 2));
    elsif v_kind = 'material' then
      select name || case when variant <> '' then ' (' || variant || ')' else '' end, use_unit into v_name, v_unit
      from public.kf_materials where id = (it->>'material_id')::bigint;
      if not found then raise exception 'Không tìm thấy nguyên liệu'; end if;
      v_item_cost := public.kf_consume((it->>'material_id')::bigint, v_qty, 'sale', v_date, v_id, v_code);
      insert into public.kf_order_items (order_id, kind, material_id, name, unit, qty, unit_price, amount, cost)
      values (v_id, 'material', (it->>'material_id')::bigint, coalesce(nullif(trim(it->>'name'), ''), v_name), v_unit, v_qty, v_price, round(v_qty * v_price, 2), round(v_item_cost, 2));
    elsif v_kind = 'service' then
      if coalesce(trim(it->>'name'), '') = '' then raise exception 'Dòng dịch vụ cần có tên'; end if;
      insert into public.kf_order_items (order_id, kind, name, unit, qty, unit_price, amount, cost)
      values (v_id, 'service', trim(it->>'name'), coalesce(it->>'unit', ''), v_qty, v_price, round(v_qty * v_price, 2), 0);
    else
      raise exception 'Loại dòng không hợp lệ: %', v_kind;
    end if;
    v_cost := v_cost + v_item_cost;
    v_subtotal := v_subtotal + round(v_qty * v_price, 2);
  end loop;

  if v_discount > v_subtotal then raise exception 'Giảm giá lớn hơn tiền hàng'; end if;
  v_total := v_subtotal - v_discount + v_ship_fee;
  if v_paid > v_total then raise exception 'Số tiền khách trả lớn hơn tổng đơn'; end if;

  update public.kf_orders
  set subtotal = v_subtotal, total = v_total, paid = v_paid, cost_total = round(v_cost, 2), labor_cost = round(v_labor, 2)
  where id = v_id;

  if v_paid > 0 then
    insert into public.kf_cash (entry_date, kind, category, amount, note, order_id)
    values (v_date, 'thu', 'Bán hàng', v_paid, 'Thu đơn ' || v_code || ' – ' || trim(p->>'customer_name'), v_id);
  end if;
  if v_ship_cost > 0 then
    insert into public.kf_cash (entry_date, kind, category, amount, note, order_id)
    values (v_date, 'chi', 'Giao hàng', v_ship_cost, 'Phí giao đơn ' || v_code, v_id);
  end if;
  return jsonb_build_object('id', v_id, 'code', v_code, 'total', v_total, 'cost', round(v_cost, 2));
end $$;

-- Thu thêm tiền cho đơn.
create or replace function public.kf_order_payment(p_order bigint, p_amount numeric, p_date date default current_date)
returns numeric language plpgsql set search_path = '' as $$
declare o record;
begin
  if not public.kf_is_member() then raise exception 'Không có quyền'; end if;
  select * into o from public.kf_orders where id = p_order for update;
  if not found then raise exception 'Không tìm thấy đơn'; end if;
  if o.status = 'Hủy' then raise exception 'Đơn đã hủy'; end if;
  if p_amount is null or p_amount <= 0 then raise exception 'Số tiền phải lớn hơn 0'; end if;
  if o.paid + p_amount > o.total + 0.005 then raise exception 'Số tiền vượt quá số còn phải thu (%)', o.total - o.paid; end if;
  update public.kf_orders set paid = paid + p_amount, updated_at = now() where id = p_order;
  insert into public.kf_cash (entry_date, kind, category, amount, note, order_id)
  values (coalesce(p_date, current_date), 'thu', 'Bán hàng', p_amount, 'Thu thêm đơn ' || o.code || ' – ' || o.customer_name, p_order);
  return o.paid + p_amount;
end $$;

-- Hủy đơn: hoàn nguyên liệu về đúng lô cũ, xoá thu/chi gắn với đơn.
create or replace function public.kf_cancel_order(p_order bigint) returns void
language plpgsql set search_path = '' as $$
declare o record; m record;
begin
  if not public.kf_is_member() then raise exception 'Không có quyền'; end if;
  select * into o from public.kf_orders where id = p_order for update;
  if not found then raise exception 'Không tìm thấy đơn'; end if;
  if o.status = 'Hủy' then raise exception 'Đơn đã hủy trước đó'; end if;
  for m in select * from public.kf_movements where order_id = p_order and kind = 'sale' loop
    if m.lot_id is not null then
      update public.kf_lots set qty_left = least(qty_in, qty_left + m.qty) where id = m.lot_id;
    end if;
  end loop;
  delete from public.kf_movements where order_id = p_order;
  delete from public.kf_cash where order_id = p_order;
  update public.kf_orders set status = 'Hủy', paid = 0, cost_total = 0, labor_cost = 0, updated_at = now() where id = p_order;
end $$;

-- Báo cáo nhập – xuất – tồn theo kỳ (số lượng & giá trị theo giá vốn FIFO).
create or replace function public.kf_stock_report(p_from date, p_to date)
returns table (
  material_id bigint, code text, name text, variant text, category text, use_unit text,
  open_qty numeric, open_value numeric, in_qty numeric, in_value numeric,
  sale_qty numeric, sale_value numeric, use_qty numeric, use_value numeric,
  waste_qty numeric, waste_value numeric, adjust_qty numeric, adjust_value numeric,
  close_qty numeric, close_value numeric
) language sql stable set search_path = '' as $$
  with mv as (
    select mv.material_id, mv.kind, mv.occurred_on, mv.qty,
      mv.qty * mv.unit_cost as val,
      case when mv.kind in ('in','adjust_in') then 1 else -1 end as sgn
    from public.kf_movements mv
    where mv.occurred_on <= p_to
  ), agg as (
    select material_id,
      sum(case when occurred_on < p_from then sgn * qty else 0 end) as open_qty,
      sum(case when occurred_on < p_from then sgn * val else 0 end) as open_value,
      sum(case when occurred_on >= p_from and kind = 'in' then qty else 0 end) as in_qty,
      sum(case when occurred_on >= p_from and kind = 'in' then val else 0 end) as in_value,
      sum(case when occurred_on >= p_from and kind = 'sale' then qty else 0 end) as sale_qty,
      sum(case when occurred_on >= p_from and kind = 'sale' then val else 0 end) as sale_value,
      sum(case when occurred_on >= p_from and kind = 'use' then qty else 0 end) as use_qty,
      sum(case when occurred_on >= p_from and kind = 'use' then val else 0 end) as use_value,
      sum(case when occurred_on >= p_from and kind = 'waste' then qty else 0 end) as waste_qty,
      sum(case when occurred_on >= p_from and kind = 'waste' then val else 0 end) as waste_value,
      sum(case when occurred_on >= p_from and kind in ('adjust_in','adjust_out') then sgn * qty else 0 end) as adjust_qty,
      sum(case when occurred_on >= p_from and kind in ('adjust_in','adjust_out') then sgn * val else 0 end) as adjust_value,
      sum(sgn * qty) as close_qty,
      sum(sgn * val) as close_value
    from mv group by material_id
  )
  select m.id, m.code, m.name, m.variant, m.category, m.use_unit,
    round(coalesce(a.open_qty, 0), 3), round(coalesce(a.open_value, 0), 0),
    round(coalesce(a.in_qty, 0), 3), round(coalesce(a.in_value, 0), 0),
    round(coalesce(a.sale_qty, 0), 3), round(coalesce(a.sale_value, 0), 0),
    round(coalesce(a.use_qty, 0), 3), round(coalesce(a.use_value, 0), 0),
    round(coalesce(a.waste_qty, 0), 3), round(coalesce(a.waste_value, 0), 0),
    round(coalesce(a.adjust_qty, 0), 3), round(coalesce(a.adjust_value, 0), 0),
    round(coalesce(a.close_qty, 0), 3), round(coalesce(a.close_value, 0), 0)
  from public.kf_materials m
  left join agg a on a.material_id = m.id
  where public.kf_is_member() and (m.active or a.material_id is not null)
  order by m.category, m.name, m.variant;
$$;

-- ---------------------------------------------------------------------
-- 3. CHO THUÊ XE (quản lý riêng, không trộn với sổ thu chi cửa hàng hoa)
-- ---------------------------------------------------------------------
create table public.kf_vehicles (
  id bigint generated always as identity primary key,
  plate text not null unique check (length(trim(plate)) > 0),          -- biển số
  name text not null default '',                                       -- hãng / dòng xe
  kind text not null default 'Ô tô',                                   -- Ô tô / Xe máy / Xe tải…
  seats int check (seats is null or seats > 0),
  color text not null default '',
  year int check (year is null or year between 1950 and 2100),
  daily_price numeric(14,2) not null default 0 check (daily_price >= 0),
  monthly_price numeric(14,2) not null default 0 check (monthly_price >= 0),
  status text not null default 'Sẵn sàng' check (status in ('Sẵn sàng','Bảo dưỡng','Ngừng cho thuê')),
  note text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.kf_rentals (
  id bigint generated always as identity primary key,
  code text not null unique,                                            -- HĐ: HDyyMM-nnn
  contract_date date not null default current_date,
  vehicle_id bigint not null references public.kf_vehicles(id) on delete restrict,
  customer_name text not null check (length(trim(customer_name)) > 0),
  customer_phone text not null default '',
  customer_id_no text not null default '',                              -- CCCD
  customer_license text not null default '',                            -- GPLX
  customer_address text not null default '',
  start_date date not null,
  end_date date not null,
  start_time text not null default '',
  end_time text not null default '',
  price_unit text not null default 'ngày' check (price_unit in ('ngày','tháng')),
  unit_price numeric(14,2) not null default 0 check (unit_price >= 0),
  qty numeric(10,2) not null default 1 check (qty > 0),
  extra_fee numeric(14,2) not null default 0 check (extra_fee >= 0),
  discount numeric(14,2) not null default 0 check (discount >= 0),
  total numeric(14,2) not null default 0 check (total >= 0),
  deposit numeric(14,2) not null default 0 check (deposit >= 0),
  collateral text not null default '',                                  -- tài sản / giấy tờ thế chấp
  deposit_returned boolean not null default false,
  km_start int check (km_start is null or km_start >= 0),
  km_end int check (km_end is null or km_end >= 0),
  status text not null default 'Đang thuê' check (status in ('Đặt trước','Đang thuê','Đã trả xe','Hủy')),
  returned_on date,
  note text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (end_date >= start_date)
);
create index kf_rentals_vehicle_idx on public.kf_rentals (vehicle_id, start_date);
create index kf_rentals_dates_idx on public.kf_rentals (start_date, end_date);

create table public.kf_rental_payments (
  id bigint generated always as identity primary key,
  rental_id bigint not null references public.kf_rentals(id) on delete cascade,
  pay_date date not null default current_date,
  amount numeric(14,2) not null check (amount > 0),
  method text not null default 'Tiền mặt',
  note text not null default '',
  created_at timestamptz not null default now()
);
create index kf_rental_payments_rental_idx on public.kf_rental_payments (rental_id);
create index kf_rental_payments_date_idx on public.kf_rental_payments (pay_date);

create table public.kf_vehicle_costs (
  id bigint generated always as identity primary key,
  vehicle_id bigint not null references public.kf_vehicles(id) on delete restrict,
  cost_date date not null default current_date,
  category text not null default 'Khác',
  amount numeric(14,2) not null check (amount > 0),
  note text not null default '',
  created_at timestamptz not null default now()
);
create index kf_vehicle_costs_date_idx on public.kf_vehicle_costs (cost_date);

-- Tự đánh mã hợp đồng, tự tính tổng tiền, chặn trùng lịch cùng một xe.
create or replace function public.kf_rental_before_write() returns trigger
language plpgsql set search_path = '' as $$
declare
  v_seq int;
  v_prefix text;
  v_end date;
  v_conflict record;
begin
  if tg_op = 'INSERT' and coalesce(new.code, '') = '' then
    v_prefix := 'HD' || to_char(coalesce(new.contract_date, current_date), 'YYMM') || '-';
    perform pg_advisory_xact_lock(hashtext('kf_rentals_code'));
    select coalesce(max(nullif(regexp_replace(code, '^.*-', ''), '')::int), 0) + 1 into v_seq
    from public.kf_rentals where code like v_prefix || '%' and code ~ '-[0-9]+$';
    new.code := v_prefix || lpad(v_seq::text, 3, '0');
  end if;
  new.total := round(new.qty * new.unit_price + new.extra_fee - new.discount, 0);
  if new.total < 0 then raise exception 'Giảm giá lớn hơn tiền thuê'; end if;
  new.updated_at := now();
  if new.status <> 'Hủy' then
    v_end := least(new.end_date, coalesce(new.returned_on, new.end_date));
    select r.code, r.customer_name, r.start_date, r.end_date into v_conflict
    from public.kf_rentals r
    where r.vehicle_id = new.vehicle_id and r.status <> 'Hủy' and r.id is distinct from new.id
      and r.start_date < greatest(v_end, new.start_date + 1)
      and greatest(least(r.end_date, coalesce(r.returned_on, r.end_date)), r.start_date + 1) > new.start_date
    limit 1;
    if found then
      raise exception 'Xe đã có hợp đồng % (%: % → %) trùng thời gian', v_conflict.code, v_conflict.customer_name,
        to_char(v_conflict.start_date, 'DD/MM/YYYY'), to_char(v_conflict.end_date, 'DD/MM/YYYY');
    end if;
  end if;
  return new;
end $$;
create trigger kf_rentals_before_write before insert or update on public.kf_rentals
for each row execute function public.kf_rental_before_write();

-- ---------------------------------------------------------------------
-- QUYỀN: chỉ thành viên cửa hàng (kf_members) được đọc/ghi; anon không có quyền.
-- ---------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['kf_settings','kf_materials','kf_lots','kf_products','kf_orders','kf_order_items','kf_movements','kf_cash','kf_plans',
                           'kf_vehicles','kf_rentals','kf_rental_payments','kf_vehicle_costs'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from anon, public', t);
    execute format('grant select, insert, update, delete on table public.%I to authenticated', t);
    execute format('create policy %I on public.%I for all to authenticated using ((select public.kf_is_member())) with check ((select public.kf_is_member()))', t || '_member_all', t);
  end loop;
end $$;
alter table public.kf_members enable row level security;
revoke all on table public.kf_members from anon, public;
grant select on table public.kf_members to authenticated;
create policy kf_members_self on public.kf_members for select to authenticated using (user_id = (select auth.uid()));
revoke all on sequence public.kf_material_code_seq, public.kf_product_code_seq from anon, public;
grant usage on sequence public.kf_material_code_seq, public.kf_product_code_seq to authenticated;

do $$
declare f text;
begin
  foreach f in array array[
    'public.kf_consume(bigint,numeric,text,date,bigint,text)',
    'public.kf_receive(bigint,numeric,numeric,date,text,text,boolean,text)',
    'public.kf_delete_lot(bigint)',
    'public.kf_adjust(bigint,numeric,date,text)',
    'public.kf_create_order(jsonb)',
    'public.kf_order_payment(bigint,numeric,date)',
    'public.kf_cancel_order(bigint)',
    'public.kf_stock_report(date,date)'
  ] loop
    execute 'revoke execute on function ' || f || ' from public, anon';
    execute 'grant execute on function ' || f || ' to authenticated';
  end loop;
end $$;
revoke execute on function public.kf_rental_before_write() from public, anon, authenticated;

-- Thông tin cửa hàng mặc định (sửa lại được trong trang Cài đặt)
insert into public.kf_settings (id, data) values (1, jsonb_build_object(
  'shopName','SHOP HOA TRÂM ĐẶNG','slogan','Hoa tươi – quà tặng – cho thuê xe','phone','0848 361 089',
  'address','203 Nguyễn Thái Bình, phường Tân Lập, Đắk Lắk','taxCode','066189008377',
  'bankCode','','bankAccount','','bankName','','ownerName','Trâm Đặng',
  'wageHour',40000,'targetMargin',35,'freshDays',3
)) on conflict (id) do nothing;

-- ---------------------------------------------------------------------
-- 4. TÀI KHOẢN ĐĂNG NHẬP CỦA CỬA HÀNG
--    Mật khẩu ban đầu: 1089  (đăng nhập xong vào Cài đặt → Đổi mật khẩu ngay)
--    Chuỗi 'kf1.QqO0…' bên dưới là mật khẩu "1089" đã mã hóa theo cách trang web gửi lên.
-- ---------------------------------------------------------------------
do $$
declare v_uid uuid := gen_random_uuid();
begin
  insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, recovery_token, email_change_token_new, email_change)
  values ('00000000-0000-0000-0000-000000000000', v_uid, 'authenticated', 'authenticated', 'tramdang.shop@example.com',
    extensions.crypt('kf1.QqO0a5Gx3jPEd-wWcNbr6GpHRDnHCqeL7sN4KKkpFGY', extensions.gen_salt('bf')), now(),
    '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, now(), now(), '', '', '', '');
  insert into auth.identities (id, user_id, provider_id, provider, identity_data, last_sign_in_at, created_at, updated_at)
  values (gen_random_uuid(), v_uid, v_uid::text, 'email',
    jsonb_build_object('sub', v_uid::text, 'email', 'tramdang.shop@example.com', 'email_verified', true), now(), now(), now());
  insert into public.kf_members (user_id) values (v_uid);
end $$;

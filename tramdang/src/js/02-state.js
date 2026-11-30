/* =====================================================================
 * Trạng thái, danh mục mặc định, tải dữ liệu, điều hướng
 * ===================================================================== */

const MATERIAL_PRESETS = [
  { name: "Hoa tươi", buy: "bó", use: "cành", conv: 10, icon: "fa-spa" },
  { name: "Hoa lụa", buy: "cành", use: "cành", conv: 1, icon: "fa-fan" },
  { name: "Hoa sáp", buy: "hộp", use: "bông", conv: 1, icon: "fa-gift" },
  { name: "Lá & cỏ phụ", buy: "bó", use: "cành", conv: 10, icon: "fa-leaf" },
  { name: "Giấy gói", buy: "xấp", use: "tờ", conv: 20, icon: "fa-scroll" },
  { name: "Ruy băng", buy: "cuộn", use: "mét", conv: 45, icon: "fa-ribbon" },
  { name: "Vải", buy: "mét", use: "mét", conv: 1, icon: "fa-shirt" },
  { name: "Kẽm làm hoa", buy: "bó", use: "sợi", conv: 100, icon: "fa-grip-lines" },
  { name: "Xốp hoa tươi", buy: "thùng", use: "cục", conv: 20, icon: "fa-cube" },
  { name: "Mút hoa giả", buy: "tấm", use: "cục", conv: 1, icon: "fa-square" },
  { name: "Giỏ", buy: "cái", use: "cái", conv: 1, icon: "fa-basket-shopping" },
  { name: "Kệ hoa", buy: "cái", use: "cái", conv: 1, icon: "fa-chess-rook" },
  { name: "Hộp & túi", buy: "cái", use: "cái", conv: 1, icon: "fa-box" },
  { name: "Phụ kiện khác", buy: "cái", use: "cái", conv: 1, icon: "fa-paperclip" },
];
const UNITS = ["bó", "cành", "bông", "hộp", "xấp", "tờ", "cuộn", "mét", "sợi", "thùng", "cục", "tấm", "cái", "gói", "kg", "chai", "cây", "chậu"];
const PRODUCT_CATEGORIES = ["Bó hoa", "Giỏ hoa", "Hộp hoa", "Bình hoa", "Kệ hoa", "Hoa cưới", "Hoa sáp", "Hoa lụa", "Quà tặng", "Khác"];
const CHANNELS = [
  { name: "Trực tiếp", fee: 0 }, { name: "Zalo / điện thoại", fee: 0 }, { name: "Facebook", fee: 0 },
  { name: "Website", fee: 0 }, { name: "Shopee", fee: 30 }, { name: "TikTok Shop", fee: 5 }, { name: "Grab / ShopeeFood", fee: 25 },
];
const ORDER_STATUSES = ["Mới", "Đã cọc", "Đang làm", "Đang giao", "Hoàn tất", "Hủy"];
const CASH_CATEGORIES = {
  thu: ["Bán hàng", "Thu khác", "Vốn góp", "Vay"],
  chi: ["Tiền nhà", "Điện nước", "Lương", "Giao hàng", "Quảng cáo", "Dụng cụ", "Trả nợ", "Nhập hàng", "Khác"],
};
const NON_EXPENSE_CHI = new Set(["Nhập hàng", "Trả nợ"]); // không tính vào chi phí lãi/lỗ (đã vào giá vốn / là trả gốc)
const MOVE_LABEL = {
  in: ["Nhập hàng", "bg-emerald-50 text-emerald-700 border-emerald-200", 1],
  sale: ["Xuất bán", "bg-pink-50 text-pink-700 border-pink-200", -1],
  use: ["Xuất dùng", "bg-amber-50 text-amber-700 border-amber-200", -1],
  waste: ["Hư hỏng", "bg-rose-50 text-rose-700 border-rose-200", -1],
  adjust_in: ["Kiểm kê – dư", "bg-sky-50 text-sky-700 border-sky-200", 1],
  adjust_out: ["Kiểm kê – thiếu", "bg-slate-100 text-slate-700 border-slate-200", -1],
};
const DEFAULT_SETTINGS = {
  shopName: "SHOP HOA TRÂM ĐẶNG", slogan: "Hoa tươi – quà tặng – cho thuê xe", phone: "0848 361 089",
  address: "203 Nguyễn Thái Bình, phường Tân Lập, Đắk Lắk", taxCode: "066189008377", ownerName: "Trâm Đặng", rentalTerms: "",
  bankCode: "", bankAccount: "", bankName: "", wageHour: 40000, targetMargin: 35, freshDays: 3,
};

const S = {
  settings: { ...DEFAULT_SETTINGS },
  materials: [], lots: [], products: [], orders: [], cash: [], plans: [],
  vehicles: [], rentals: [], vehicleCosts: [],
  loaded: false,
};

/* ---------- tải dữ liệu ---------- */
const LOADERS = {
  settings: async () => { const r = await db.select("kf_settings", "select=data&id=eq.1"); S.settings = { ...DEFAULT_SETTINGS, ...(r[0]?.data || {}) }; },
  materials: async () => { S.materials = (await db.select("kf_materials", "select=*&order=category.asc,name.asc,variant.asc")).map(normMaterial); },
  lots: async () => { S.lots = (await db.select("kf_lots", "select=*&qty_left=gt.0&order=received_on.asc,id.asc")).map(normLot); },
  products: async () => { S.products = (await db.select("kf_products", "select=*&order=code.asc")).map(normProduct); },
  orders: async () => { S.orders = (await db.select("kf_orders", "select=*,kf_order_items(*)&order=order_date.desc,id.desc&limit=5000")).map(normOrder); },
  cash: async () => { S.cash = (await db.select("kf_cash", "select=*&order=entry_date.desc,id.desc&limit=20000")).map(normCash); },
  plans: async () => { S.plans = await db.select("kf_plans", "select=*&order=date.asc"); },
  vehicles: async () => { S.vehicles = (await db.select("kf_vehicles", "select=*&order=plate.asc")).map(normVehicle); },
  rentals: async () => { S.rentals = (await db.select("kf_rentals", "select=*,kf_rental_payments(*)&order=start_date.desc,id.desc&limit=10000")).map(normRental); },
  vehicleCosts: async () => { S.vehicleCosts = (await db.select("kf_vehicle_costs", "select=*&order=cost_date.desc,id.desc&limit=20000")).map((c) => ({ ...c, amount: num(c.amount) })); },
};
async function reload(...keys) {
  const list = keys.length ? keys : Object.keys(LOADERS);
  await Promise.all(list.map((k) => LOADERS[k]()));
  S.loaded = true;
  render();
}

const normMaterial = (m) => ({ ...m, conversion: num(m.conversion, 1), purchase_price: num(m.purchase_price), min_stock: num(m.min_stock) });
const normLot = (l) => ({ ...l, qty_in: num(l.qty_in), qty_left: num(l.qty_left), unit_cost: num(l.unit_cost), purchase_qty: num(l.purchase_qty), purchase_price: num(l.purchase_price) });
const normProduct = (p) => ({ ...p, price: num(p.price), labor_cost: num(p.labor_cost), items: (Array.isArray(p.items) ? p.items : []).map((i) => ({ material_id: Number(i.material_id), qty: num(i.qty) })) });
const normOrder = (o) => ({
  ...o,
  ...Object.fromEntries(["fee_pct", "subtotal", "discount", "ship_fee", "ship_cost", "total", "paid", "cost_total", "labor_cost"].map((k) => [k, num(o[k])])),
  items: (o.kf_order_items || []).map((i) => ({ ...i, qty: num(i.qty), unit_price: num(i.unit_price), amount: num(i.amount), cost: num(i.cost) })).sort((a, b) => a.id - b.id),
});
const normCash = (c) => ({ ...c, amount: num(c.amount) });
const normVehicle = (v) => ({ ...v, daily_price: num(v.daily_price), monthly_price: num(v.monthly_price) });
const normRental = (r) => {
  const payments = (r.kf_rental_payments || []).map((p) => ({ ...p, amount: num(p.amount) })).sort((a, b) => a.pay_date.localeCompare(b.pay_date) || a.id - b.id);
  return {
    ...r,
    ...Object.fromEntries(["unit_price", "qty", "extra_fee", "discount", "total", "deposit"].map((k) => [k, num(r[k])])),
    payments, paid: payments.reduce((s, p) => s + p.amount, 0),
  };
};

/* ---------- tính toán dẫn xuất ---------- */
const materialById = (id) => S.materials.find((m) => m.id === Number(id));
const productById = (id) => S.products.find((p) => p.id === Number(id));
const orderById = (id) => S.orders.find((o) => o.id === Number(id));
const matLabel = (m) => (m ? m.name + (m.variant ? ` (${m.variant})` : "") : "—");
const lotsOf = (id) => S.lots.filter((l) => l.material_id === Number(id));
function stockOf(id) {
  let qty = 0, value = 0;
  for (const l of lotsOf(id)) { qty += l.qty_left; value += l.qty_left * l.unit_cost; }
  return { qty: round(qty, 3), value };
}
/** Giá vốn / đơn vị dùng: bình quân các lô còn, nếu hết hàng lấy giá mua gần nhất. */
function unitCostOf(id) {
  const m = materialById(id);
  const s = stockOf(id);
  if (s.qty > 0) return s.value / s.qty;
  return m ? m.purchase_price / (m.conversion || 1) : 0;
}
/** Ước tính giá vốn khi xuất qty theo FIFO (không ghi gì). */
function fifoCost(id, qty) {
  let left = qty, cost = 0;
  for (const l of lotsOf(id)) {
    if (left <= 0) break;
    const take = Math.min(left, l.qty_left);
    cost += take * l.unit_cost; left -= take;
  }
  if (left > 0) cost += left * unitCostOf(id);
  return { cost, short: round(Math.max(0, left), 3) };
}
const isLow = (m) => stockOf(m.id).qty <= m.min_stock;
function productCost(p, qty = 1) {
  let cost = 0;
  for (const it of p.items) cost += fifoCost(it.material_id, it.qty * qty).cost;
  return cost;
}
const orderDebt = (o) => (o.status === "Hủy" ? 0 : Math.max(0, round(o.total - o.paid, 2)));
const orderRevenue = (o) => o.subtotal - o.discount; // doanh thu hàng (chưa gồm ship)
const orderFee = (o) => round(orderRevenue(o) * o.fee_pct / 100);
const orderProfit = (o) => orderRevenue(o) + o.ship_fee - o.cost_total - orderFee(o) - o.ship_cost;
const categoriesOfMaterials = () => uniq([...MATERIAL_PRESETS.map((p) => p.name), ...S.materials.map((m) => m.category)]);
const presetFor = (cat) => MATERIAL_PRESETS.find((p) => p.name.toLowerCase() === String(cat || "").trim().toLowerCase());
const catIcon = (cat) => presetFor(cat)?.icon || "fa-tag";

/* ---------- điều hướng ---------- */
const PAGES = {
  dashboard: { title: "Tổng quan", icon: "fa-gauge", group: "" },
  orders: { title: "Đơn hàng", icon: "fa-receipt", group: "Bán hàng", sub: "Tạo đơn, in bill, theo dõi thu tiền" },
  products: { title: "Mẫu sản phẩm", icon: "fa-spa", group: "Bán hàng", sub: "Công thức nguyên liệu, giá vốn và giá bán" },
  materials: { title: "Nguyên liệu", icon: "fa-seedling", group: "Kho", sub: "Danh mục, đơn vị mua – dùng, giá nhập" },
  inventory: { title: "Kho hàng", icon: "fa-warehouse", group: "Kho", sub: "Tồn kho, nhập – xuất theo FIFO, kiểm kê" },
  cash: { title: "Thu chi", icon: "fa-wallet", group: "Tài chính", sub: "Sổ quỹ tiền mặt & tài khoản (cửa hàng hoa)" },
  reports: { title: "Báo cáo tháng", icon: "fa-chart-pie", group: "Tài chính", sub: "Lãi lỗ, nhập – xuất – tồn, công nợ" },
  rentals: { title: "Hợp đồng thuê xe", icon: "fa-file-signature", group: "Cho thuê xe", sub: "Theo dõi hợp đồng, giao – trả xe, thu tiền" },
  vehicles: { title: "Danh sách xe", icon: "fa-car", group: "Cho thuê xe", sub: "Xe, giá thuê, chi phí bảo dưỡng – sửa chữa" },
  "rental-report": { title: "Báo cáo thuê xe", icon: "fa-chart-column", group: "Cho thuê xe", sub: "Doanh thu, chi phí, công suất xe theo tháng" },
  planning: { title: "Kế hoạch", icon: "fa-calendar-check", group: "Tiện ích", sub: "Việc cần làm theo tuần / tháng / năm" },
  "finance-calculator": { title: "Máy tính tài chính", icon: "fa-calculator", group: "Tiện ích" },
  "finance-guide": { title: "Cẩm nang tài chính", icon: "fa-book-open", group: "Tiện ích" },
  settings: { title: "Cài đặt", icon: "fa-gear", group: "Hệ thống", sub: "Thông tin shop, mật khẩu" },
};
const ui = { page: "dashboard", invTab: "stock", matCat: "", prodCat: "" };

function buildNav() {
  let html = "", lastGroup = null;
  for (const [key, p] of Object.entries(PAGES)) {
    if (p.group !== lastGroup) {
      if (lastGroup !== null) html += "</div>";
      html += `<div class="space-y-0.5">${p.group ? `<p class="side-group">${esc(p.group)}</p>` : ""}`;
      lastGroup = p.group;
    }
    html += `<a href="#${key}" class="side-link" data-nav="${key}"><i class="fa-solid ${p.icon}" aria-hidden="true"></i><span class="flex-1">${esc(p.title)}</span>${key === "inventory" ? '<span class="badge bg-rose-50 text-rose-600 border-rose-200" data-low-badge hidden></span>' : key === "rentals" ? '<span class="badge bg-amber-50 text-amber-700 border-amber-200" data-rent-badge hidden></span>' : ""}</a>`;
  }
  $("sideNav").innerHTML = html + "</div>";
  $("menuBody").innerHTML = Object.entries(PAGES).map(([key, p]) =>
    `<a href="#${key}" data-nav="${key}" class="side-link border border-slate-100" data-close><i class="fa-solid ${p.icon}" aria-hidden="true"></i>${esc(p.title)}</a>`).join("")
    + `<button type="button" data-action="logout" class="side-link w-full text-rose-700 border border-rose-100"><i class="fa-solid fa-right-from-bracket" aria-hidden="true"></i>Đăng xuất</button>`;
}

function route() {
  const key = decodeURIComponent(location.hash.slice(1)).split("/")[0];
  if (!PAGES[key]) { if (!$$("[data-page]").some((el) => !el.hidden)) showPage("dashboard"); return; }
  showPage(key);
}
function go(page) {
  if (location.hash !== `#${page}`) history.pushState(null, "", `#${page}`);
  route();
}
function showPage(key) {
  ui.page = key;
  $$("[data-page]").forEach((el) => { el.hidden = el.id !== `page-${key}`; });
  $$("[data-nav]").forEach((a) => (a.dataset.nav === key ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current")));
  $("pageTitle").textContent = PAGES[key].title;
  $("pageSub").textContent = PAGES[key].sub || S.settings.shopName || "";
  document.title = `${PAGES[key].title} · ${S.settings.shopName || "Trâm Đặng"}`;
  closeModal("menuDialog");
  $("mainContainer").scrollTop = 0;
  render();
}

const RENDER = {};
function render() {
  if (!S.loaded) return;
  renderBadges();
  RENDER[ui.page]?.();
}
function renderBadges() {
  const low = S.materials.filter((m) => m.active && isLow(m)).length;
  $$("[data-low-badge]").forEach((b) => { b.textContent = low; b.hidden = low === 0; });
  const due = S.rentals.filter((r) => rentalAlert(r)).length;
  $$("[data-rent-badge]").forEach((b) => { b.textContent = due; b.hidden = due === 0; });
  $$("[data-shop]").forEach((el) => { el.textContent = S.settings[el.dataset.shop] || ""; });
}

/* ---------- ô chọn có tìm kiếm (dùng <select> gốc, gom nhóm) ---------- */
function materialOptions(selected = "", { includeInactive = false, placeholder = "— Chọn nguyên liệu —" } = {}) {
  const groups = {};
  S.materials.filter((m) => m.active || includeInactive || m.id === Number(selected)).forEach((m) => { (groups[m.category] ||= []).push(m); });
  return `<option value="">${esc(placeholder)}</option>` + Object.keys(groups).sort((a, b) => a.localeCompare(b, "vi")).map((g) =>
    `<optgroup label="${esc(g)}">${groups[g].map((m) => {
      const s = stockOf(m.id);
      return `<option value="${m.id}" ${m.id === Number(selected) ? "selected" : ""}>${esc(m.code)} · ${esc(matLabel(m))} — tồn ${fmtQty(s.qty)} ${esc(m.use_unit)}</option>`;
    }).join("")}</optgroup>`).join("");
}
function categoryFilterOptions(list, selected, allLabel = "Tất cả nhóm") {
  return `<option value="">${esc(allLabel)}</option>` + list.map((c) => `<option ${c === selected ? "selected" : ""}>${esc(c)}</option>`).join("");
}

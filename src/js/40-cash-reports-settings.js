/* =====================================================================
 * Thu chi · Báo cáo tháng · Cài đặt · Chuyển dữ liệu cũ
 * ===================================================================== */

/* ---------------- THU CHI ---------------- */
RENDER.cash = function () {
  if (!$("cashMonth").value) $("cashMonth").value = thisMonth();
  const month = $("cashMonth").value;
  const filter = $("cashFilter").value;
  const inMonth = S.cash.filter((c) => c.entry_date.slice(0, 7) === month);
  const thu = inMonth.filter((c) => c.kind === "thu").reduce((s, c) => s + c.amount, 0);
  const chi = inMonth.filter((c) => c.kind === "chi").reduce((s, c) => s + c.amount, 0);
  const upTo = S.cash.filter((c) => c.entry_date <= monthRange(month).to);
  const sumOf = (list) => list.reduce((s, c) => s + (c.kind === "thu" ? c.amount : -c.amount), 0);
  const balance = sumOf(upTo);
  const cashBal = sumOf(upTo.filter((c) => (c.account || "Tiền mặt") === "Tiền mặt"));
  const bankBal = sumOf(upTo.filter((c) => c.account === "Ngân hàng"));
  $("cashStats").innerHTML = [
    statCard("Tổng thu", fmtVND(thu), "text-emerald-700"),
    statCard("Tổng chi", fmtVND(chi), "text-rose-600"),
    statCard("Chênh lệch tháng", fmtVND(thu - chi), thu - chi >= 0 ? "text-emerald-700" : "text-rose-600"),
    statCard("Tồn quỹ cuối tháng", fmtVND(balance), balance >= 0 ? "text-indigo-700" : "text-rose-600", `Tiền mặt ${fmtVND(cashBal)} · Ngân hàng ${fmtVND(bankBal)}`),
  ].join("");
  const rows = inMonth.filter((c) => !filter || c.kind === filter);
  $("cashTable").innerHTML = rows.length ? rows.map((c) => `<tr>
    <td class="whitespace-nowrap">${esc(fmtDate(c.entry_date))}</td>
    <td><span class="badge ${c.kind === "thu" ? "bg-emerald-50 text-emerald-700 border-emerald-200" : "bg-rose-50 text-rose-700 border-rose-200"}">${esc(c.category)}</span><p class="text-[10px] text-slate-400 mt-0.5">${esc(c.account || "Tiền mặt")}</p></td>
    <td class="text-slate-700">${esc(c.note)}${c.order_id || c.lot_id ? ' <span class="text-[10px] text-slate-400">(tự động)</span>' : ""}</td>
    <td class="num font-bold ${c.kind === "thu" ? "text-emerald-700" : "text-rose-600"}">${c.kind === "thu" ? "+" : "−"}${fmtVND(c.amount)}</td>
    <td class="text-center">${c.order_id || c.lot_id ? "" : `<button type="button" data-action="cash-delete" data-id="${c.id}" class="btn-icon" aria-label="Xóa khoản này"><i class="fa-solid fa-trash" aria-hidden="true"></i></button>`}</td>
  </tr>`).join("") : '<tr><td colspan="5" class="text-center text-slate-400 py-8">Chưa có khoản thu/chi trong tháng.</td></tr>';

  const byCat = {};
  inMonth.forEach((c) => { const k = `${c.kind}|${c.category}`; byCat[k] = (byCat[k] || 0) + c.amount; });
  const sorted = Object.entries(byCat).sort((a, b) => b[1] - a[1]);
  const max = Math.max(1, ...sorted.map((x) => x[1]));
  $("cashByCategory").innerHTML = `<h3 class="card-title border-b border-slate-100 pb-2">Theo danh mục</h3>` + (sorted.length ? sorted.map(([k, v]) => {
    const [kind, cat] = k.split("|");
    return `<div><div class="flex justify-between text-xs"><span>${esc(cat)} <span class="text-slate-400">(${kind})</span></span><strong class="tabular-nums">${fmtVND(v)}</strong></div>
      <div class="h-1.5 rounded-full bg-slate-100 mt-1"><div class="h-full rounded-full ${kind === "thu" ? "bg-emerald-500" : "bg-rose-400"}" style="width:${(v / max) * 100}%"></div></div></div>`;
  }).join("") : '<p class="text-xs text-slate-400">Chưa có dữ liệu.</p>');
};

function openCash(kind = "chi") {
  $("cash_kind").value = kind;
  $("cash_date").value = today();
  $("cash_amount").value = "";
  $("cash_note").value = "";
  $("cash_account").value = "Tiền mặt";
  updateCashCategories();
  $("cash_category").value = kind === "thu" ? "Thu khác" : "Tiền nhà";
  openModal("cashDialog");
  $("cash_amount").focus();
}
function updateCashCategories() {
  const kind = $("cash_kind").value;
  $("cashCatList").innerHTML = uniq([...CASH_CATEGORIES[kind], ...S.cash.filter((c) => c.kind === kind).map((c) => c.category)]).map((c) => `<option value="${esc(c)}">`).join("");
  $("cashTitle").textContent = kind === "thu" ? "Ghi khoản thu" : "Ghi khoản chi";
}
async function saveCash(e) {
  e.preventDefault();
  const row = { kind: $("cash_kind").value, entry_date: $("cash_date").value || today(), category: $("cash_category").value.trim() || "Khác", amount: num($("cash_amount").value), note: $("cash_note").value.trim(), account: $("cash_account").value };
  if (row.amount <= 0) { $("cash_amount").focus(); return toast("Số tiền phải lớn hơn 0.", "error"); }
  if (row.kind === "chi" && row.category === "Nhập hàng" && !(await ask({ title: "Chi nhập hàng?", message: "Nên nhập hàng qua phiếu Nhập hàng ở trang Kho để tồn kho và giá vốn được cập nhật. Vẫn ghi khoản chi riêng?", okText: "Vẫn ghi" }))) return;
  await withBusy(e.submitter, async () => {
    try { await db.insert("kf_cash", row); closeModal("cashDialog"); toast("Đã ghi sổ."); await reload("cash"); } catch (err) { showError(err); }
  });
}
async function deleteCash(id) {
  const c = S.cash.find((x) => x.id === Number(id)); if (!c) return;
  if (!(await ask({ title: "Xóa khoản này?", message: `${c.kind === "thu" ? "Thu" : "Chi"} ${fmtVND(c.amount)} – ${c.category}\n${c.note}`, okText: "Xóa", danger: true }))) return;
  try { await db.remove("kf_cash", c.id); toast("Đã xóa."); await reload("cash"); } catch (err) { showError(err); }
}

/* ---------------- BÁO CÁO ---------------- */
const REPORT = { month: null, stock: [], loading: false };

RENDER.reports = function () {
  if (!$("reportMonth").value) $("reportMonth").value = thisMonth();
  const month = $("reportMonth").value;
  if (REPORT.month !== month && !REPORT.loading) { loadStockReport(month); return; }
  renderReport();
};
async function loadStockReport(month) {
  REPORT.loading = true;
  const { from, to } = monthRange(month);
  $("reportStock").innerHTML = '<tr><td colspan="12" class="text-center text-slate-400 py-6">Đang tính báo cáo…</td></tr>';
  try {
    REPORT.stock = (await db.rpc("kf_stock_report", { p_from: from, p_to: to })).map((r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, /_(qty|value)$/.test(k) ? num(v) : v])));
    REPORT.month = month;
  } catch (err) { showError(err); REPORT.stock = []; REPORT.month = month; }
  REPORT.loading = false;
  if (ui.page === "reports") renderReport();
}
function computePnl(month) {
  const orders = S.orders.filter((o) => o.order_date.slice(0, 7) === month && o.status !== "Hủy");
  const goods = orders.reduce((s, o) => s + orderRevenue(o), 0);
  const ship = orders.reduce((s, o) => s + o.ship_fee, 0);
  const cogs = orders.reduce((s, o) => s + o.cost_total, 0);
  const fees = orders.reduce((s, o) => s + orderFee(o), 0);
  const shipCost = orders.reduce((s, o) => s + o.ship_cost, 0);
  const sum = (k) => REPORT.stock.reduce((s, r) => s + num(r[k]), 0);
  const waste = sum("waste_value"), use = sum("use_value"), adjust = -sum("adjust_value") || 0;
  const cashMonth = S.cash.filter((c) => c.entry_date.slice(0, 7) === month);
  const opex = {};
  cashMonth.filter((c) => c.kind === "chi" && !c.order_id && !c.lot_id && !NON_EXPENSE_CHI.has(c.category)).forEach((c) => { opex[c.category] = (opex[c.category] || 0) + c.amount; });
  const otherIncome = cashMonth.filter((c) => c.kind === "thu" && !c.order_id && c.category === "Thu khác").reduce((s, c) => s + c.amount, 0);
  const gross = goods + ship - cogs - fees - shipCost;
  const opexTotal = Object.values(opex).reduce((s, v) => s + v, 0);
  const net = gross - waste - use - adjust - opexTotal + otherIncome;
  return { orders, goods, ship, cogs, fees, shipCost, gross, waste, use, adjust, opex, opexTotal, otherIncome, net };
}
function renderReport() {
  const month = $("reportMonth").value;
  const p = computePnl(month);
  const closeValue = REPORT.stock.reduce((s, r) => s + r.close_value, 0);
  $("reportStats").innerHTML = [
    statCard("Doanh thu", fmtVND(p.goods + p.ship), "text-slate-900", `${p.orders.length} đơn`),
    statCard("Lãi gộp", fmtVND(p.gross), p.gross >= 0 ? "text-emerald-700" : "text-rose-600", p.goods ? `biên ${fmtPct((p.gross / (p.goods + p.ship)) * 100)}` : ""),
    statCard(p.net >= 0 ? "Lãi ròng" : "Lỗ ròng", fmtVND(Math.abs(p.net)), p.net >= 0 ? "text-emerald-700" : "text-rose-600", "sau hư hỏng & chi phí vận hành"),
    statCard("Tồn kho cuối tháng", fmtVND(closeValue), "text-indigo-700", "theo giá vốn FIFO"),
  ].join("");
  const line = (label, value, cls = "", strong = false, indent = true) => `<div class="flex justify-between gap-2 py-1.5 border-b border-slate-100 ${indent ? "pl-3 text-slate-600" : ""} ${strong ? "font-black text-slate-900" : ""}"><span>${label}</span><span class="tabular-nums font-bold ${cls}">${value}</span></div>`;
  const neg = (v) => `(${fmtVND(v)})`;
  $("reportPnl").innerHTML = `
    ${line("1. Doanh thu bán hàng (sau giảm giá)", fmtVND(p.goods), "", true, false)}
    ${line("(+) Phí giao hàng thu của khách", fmtVND(p.ship))}
    ${line("(−) Giá vốn nguyên liệu đã bán (FIFO)", neg(p.cogs), "text-rose-600")}
    ${line("(−) Phí kênh bán (sàn, app…)", neg(p.fees), "text-amber-700")}
    ${line("(−) Phí giao hàng shop trả", neg(p.shipCost), "text-orange-700")}
    <div class="flex justify-between py-2 px-3 my-1 rounded-lg bg-slate-50 font-black"><span>2. Lãi gộp</span><span class="tabular-nums ${p.gross >= 0 ? "text-emerald-700" : "text-rose-600"}">${fmtVND(p.gross)}</span></div>
    ${line("(−) Nguyên liệu hư hỏng / hủy", neg(p.waste), "text-rose-600")}
    ${line("(−) Nguyên liệu xuất dùng nội bộ", neg(p.use), "text-rose-600")}
    ${line(p.adjust >= 0 ? "(−) Hao hụt kiểm kê" : "(+) Dư kiểm kê", p.adjust >= 0 ? neg(p.adjust) : fmtVND(-p.adjust), p.adjust >= 0 ? "text-rose-600" : "text-emerald-700")}
    ${Object.entries(p.opex).sort((a, b) => b[1] - a[1]).map(([k, v]) => line(`(−) ${esc(k)}`, neg(v), "text-rose-600")).join("") || line("(−) Chi phí vận hành", neg(0))}
    ${p.otherIncome ? line("(+) Thu nhập khác", fmtVND(p.otherIncome), "text-emerald-700") : ""}
    <div class="flex justify-between py-2.5 px-3 mt-1 rounded-lg border-t-2 border-slate-900 font-black text-sm ${p.net >= 0 ? "bg-emerald-50" : "bg-rose-50"}"><span>3. ${p.net >= 0 ? "LÃI" : "LỖ"} RÒNG THÁNG ${month.slice(5)}/${month.slice(0, 4)}</span><span class="tabular-nums ${p.net >= 0 ? "text-emerald-800" : "text-rose-700"}">${fmtVND(p.net)}</span></div>
    <p class="text-[10px] text-slate-400 pt-1">Tiền nhập hàng không tính là chi phí ngay: nguyên liệu chỉ thành chi phí khi bán, dùng hoặc hư hỏng. Khoản “Trả nợ” (trả gốc) không tính vào lãi lỗ. Tiền công trong mẫu sản phẩm chỉ để tính giá – lương thực trả ghi ở Thu chi.</p>`;

  const cashMonth = S.cash.filter((c) => c.entry_date.slice(0, 7) === month);
  const thu = cashMonth.filter((c) => c.kind === "thu").reduce((s, c) => s + c.amount, 0);
  const chi = cashMonth.filter((c) => c.kind === "chi").reduce((s, c) => s + c.amount, 0);
  const opening = S.cash.filter((c) => c.entry_date < monthRange(month).from).reduce((s, c) => s + (c.kind === "thu" ? c.amount : -c.amount), 0);
  $("reportCash").innerHTML = line("Tồn quỹ đầu tháng", fmtVND(opening), "", true, false) + line("(+) Tổng thu", fmtVND(thu), "text-emerald-700") + line("(−) Tổng chi (gồm nhập hàng)", neg(chi), "text-rose-600")
    + line("Tồn quỹ cuối tháng", fmtVND(opening + thu - chi), opening + thu - chi >= 0 ? "text-indigo-700" : "text-rose-600", true, false);

  const top = {};
  p.orders.forEach((o) => o.items.filter((i) => i.kind === "product").forEach((i) => { const t = (top[i.name] ||= { qty: 0, amount: 0 }); t.qty += i.qty; t.amount += i.amount; }));
  const topList = Object.entries(top).sort((a, b) => b[1].amount - a[1].amount).slice(0, 8);
  $("reportTop").innerHTML = topList.length ? topList.map(([n, t], i) => line(`${i + 1}. ${esc(n)} <span class="text-slate-400">× ${fmtQty(t.qty)}</span>`, fmtVND(t.amount), "", false, false)).join("") : '<p class="text-slate-400">Chưa có đơn bán mẫu trong tháng.</p>';

  const cats = uniq(REPORT.stock.map((r) => r.category));
  const catSel = $("reportCategory"), prevCat = catSel.value;
  catSel.innerHTML = categoryFilterOptions(cats, prevCat);
  const hideZero = $("reportHideZero").checked;
  const rows = REPORT.stock.filter((r) => (!catSel.value || r.category === catSel.value) && (!hideZero || [r.open_qty, r.in_qty, r.sale_qty, r.use_qty, r.waste_qty, r.adjust_qty, r.close_qty].some((v) => Math.abs(v) > 0.0005)));
  const outQty = (r) => r.use_qty + r.waste_qty - r.adjust_qty;
  const outVal = (r) => r.use_value + r.waste_value - r.adjust_value;
  const td = (q, v, first = false) => `<td class="num ${first ? "border-l border-slate-100" : ""}">${q ? fmtQty(q) : '<span class="text-slate-300">–</span>'}</td><td class="num">${v ? fmtVND(v) : '<span class="text-slate-300">–</span>'}</td>`;
  $("reportStock").innerHTML = rows.length ? rows.map((r) => `<tr>
    <td><p class="font-bold">${esc(r.name)}${r.variant ? ` (${esc(r.variant)})` : ""}</p><p class="text-[10px] text-slate-400">${esc(r.code)} · ${esc(r.category)}</p></td><td>${esc(r.use_unit)}</td>
    ${td(r.open_qty, r.open_value, true)}${td(r.in_qty, r.in_value, true)}${td(r.sale_qty, r.sale_value, true)}${td(outQty(r), outVal(r), true)}
    <td class="num border-l border-slate-100 font-black">${fmtQty(r.close_qty)}</td><td class="num font-black">${fmtVND(r.close_value)}</td></tr>`).join("")
    : '<tr><td colspan="12" class="text-center text-slate-400 py-6">Không có phát sinh trong tháng.</td></tr>';
  const sumV = (f) => rows.reduce((s, r) => s + f(r), 0);
  $("reportStockFoot").innerHTML = rows.length ? `<tr><td colspan="2" class="p-2.5">TỔNG GIÁ TRỊ</td><td></td><td class="num p-2.5">${fmtVND(sumV((r) => r.open_value))}</td><td></td><td class="num p-2.5">${fmtVND(sumV((r) => r.in_value))}</td><td></td><td class="num p-2.5">${fmtVND(sumV((r) => r.sale_value))}</td><td></td><td class="num p-2.5">${fmtVND(sumV(outVal))}</td><td></td><td class="num p-2.5">${fmtVND(sumV((r) => r.close_value))}</td></tr>` : "";

  const debts = S.orders.filter((o) => orderDebt(o) > 0).sort((a, b) => a.order_date.localeCompare(b.order_date));
  $("reportDebts").innerHTML = debts.length ? debts.map((o) => `<div class="list-row">
    <div class="min-w-0"><p class="font-bold truncate">${esc(o.code)} · ${esc(o.customer_name)} ${o.customer_phone ? `<span class="text-slate-400 font-normal">${esc(o.customer_phone)}</span>` : ""}</p><p class="text-slate-500">Đặt ${esc(fmtDate(o.order_date))} · tổng ${fmtVND(o.total)} · đã trả ${fmtVND(o.paid)}</p></div>
    <div class="flex items-center gap-2"><strong class="text-sky-700 tabular-nums">${fmtVND(orderDebt(o))}</strong><button type="button" data-action="order-pay" data-id="${o.id}" class="btn-soft-emerald btn-sm">Thu</button></div></div>`).join("")
    : '<p class="list-row text-slate-400">Không có khách nợ.</p>';
}

async function exportReportExcel() {
  const month = $("reportMonth").value;
  let XLSX;
  try { XLSX = await loadXLSX(); } catch { return toast("Không tải được thư viện Excel. Kiểm tra mạng.", "error"); }
  const p = computePnl(month);
  const wb = XLSX.utils.book_new();
  const add = (rows, name) => XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows.length ? rows : [{ "Ghi chú": "Không có dữ liệu" }]), name);
  add([
    { "Khoản mục": "Doanh thu bán hàng", "Số tiền": p.goods }, { "Khoản mục": "Phí giao thu khách", "Số tiền": p.ship },
    { "Khoản mục": "Giá vốn nguyên liệu", "Số tiền": -p.cogs }, { "Khoản mục": "Phí kênh bán", "Số tiền": -p.fees },
    { "Khoản mục": "Phí giao shop trả", "Số tiền": -p.shipCost }, { "Khoản mục": "LÃI GỘP", "Số tiền": p.gross },
    { "Khoản mục": "Hư hỏng", "Số tiền": -p.waste }, { "Khoản mục": "Xuất dùng nội bộ", "Số tiền": -p.use }, { "Khoản mục": "Chênh lệch kiểm kê", "Số tiền": -p.adjust },
    ...Object.entries(p.opex).map(([k, v]) => ({ "Khoản mục": k, "Số tiền": -v })),
    { "Khoản mục": "Thu nhập khác", "Số tiền": p.otherIncome }, { "Khoản mục": p.net >= 0 ? "LÃI RÒNG" : "LỖ RÒNG", "Số tiền": p.net },
  ], "Lai_lo");
  add(REPORT.stock.map((r) => ({
    "Mã": r.code, "Nguyên liệu": r.name + (r.variant ? ` (${r.variant})` : ""), "Nhóm": r.category, "ĐVT": r.use_unit,
    "Tồn đầu SL": r.open_qty, "Tồn đầu GT": r.open_value, "Nhập SL": r.in_qty, "Nhập GT": r.in_value,
    "Xuất bán SL": r.sale_qty, "Xuất bán GT": r.sale_value, "Xuất dùng SL": r.use_qty, "Xuất dùng GT": r.use_value,
    "Hư hỏng SL": r.waste_qty, "Hư hỏng GT": r.waste_value, "Kiểm kê SL": r.adjust_qty, "Kiểm kê GT": r.adjust_value,
    "Tồn cuối SL": r.close_qty, "Tồn cuối GT": r.close_value,
  })), "Nhap_xuat_ton");
  add(p.orders.map((o) => ({
    "Mã đơn": o.code, "Ngày đặt": o.order_date, "Ngày giao": o.delivery_date || "", "Khách": o.customer_name, "SĐT": o.customer_phone,
    "Sản phẩm": o.items.map((i) => `${i.qty}× ${i.name}`).join("; "), "Kênh": o.channel, "Tiền hàng": o.subtotal, "Giảm giá": o.discount,
    "Ship thu": o.ship_fee, "Tổng": o.total, "Đã trả": o.paid, "Còn nợ": orderDebt(o), "Giá vốn NVL": o.cost_total,
    "Phí kênh": orderFee(o), "Ship shop trả": o.ship_cost, "Lãi gộp": orderProfit(o), "Trạng thái": o.status,
  })), "Don_hang");
  add(S.cash.filter((c) => c.entry_date.slice(0, 7) === month).map((c) => ({ "Ngày": c.entry_date, "Loại": c.kind, "Danh mục": c.category, "Số tiền": c.kind === "thu" ? c.amount : -c.amount, "Nội dung": c.note })), "Thu_chi");
  XLSX.writeFile(wb, `KimFlora_BaoCao_${month}.xlsx`);
}
function printReport() {
  const month = $("reportMonth").value;
  const node = $("printReport");
  node.innerHTML = `<h1 style="font-size:16px;font-weight:900">${esc(S.settings.shopName)} – Báo cáo tháng ${month.slice(5)}/${month.slice(0, 4)}</h1>
    <p style="margin-bottom:8px">${esc(S.settings.address)} · ${esc(S.settings.phone)}</p>
    ${$("reportStats").outerHTML}<h2 style="font-weight:900;margin:12px 0 4px">Kết quả kinh doanh</h2>${$("reportPnl").outerHTML}
    <h2 style="font-weight:900;margin:12px 0 4px">Nhập – xuất – tồn</h2>${$("reportStock").closest("table").outerHTML}`;
  printNode("printing-report");
}

let xlsxPromise = null;
function loadXLSX() {
  if (window.XLSX) return Promise.resolve(window.XLSX);
  xlsxPromise ||= new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = CONFIG.xlsxUrl; s.integrity = CONFIG.xlsxIntegrity; s.crossOrigin = "anonymous"; s.referrerPolicy = "no-referrer";
    s.onload = () => resolve(window.XLSX);
    s.onerror = () => { xlsxPromise = null; reject(new Error("xlsx")); };
    document.head.append(s);
  });
  return xlsxPromise;
}

/* ---------------- CÀI ĐẶT ---------------- */
RENDER.settings = function () {
  $$("[data-set]").forEach((el) => { if (document.activeElement !== el) el.value = S.settings[el.dataset.set] ?? ""; });
  $("set_autoLock").value = String(readLS(LS.autoLock, 30));
  $("importStatus").textContent = S.settings.importedAt ? `Đã chuyển dữ liệu lúc ${new Date(S.settings.importedAt).toLocaleString("vi-VN")}.` : "";
};
async function saveShop(e) {
  e.preventDefault();
  const data = { ...S.settings };
  $$("[data-set]").forEach((el) => { data[el.dataset.set] = el.type === "number" ? num(el.value, DEFAULT_SETTINGS[el.dataset.set]) : el.value.trim(); });
  data.bankCode = String(data.bankCode || "").toUpperCase();
  data.bankName = String(data.bankName || "").toUpperCase();
  if (!data.shopName) return toast("Tên cửa hàng không được để trống.", "error");
  await withBusy(e.submitter, async () => {
    try { await db.upsert("kf_settings", { id: 1, data, updated_at: new Date().toISOString() }); S.settings = data; toast("Đã lưu thông tin cửa hàng."); render(); } catch (err) { showError(err); }
  });
}
async function submitPassword(e) {
  e.preventDefault();
  const cur = $("pw_current").value, next = $("pw_new").value, conf = $("pw_confirm").value;
  if (!cur) { $("pw_current").focus(); return toast("Nhập mật khẩu hiện tại.", "error"); }
  if (next.length < CONFIG.pwMinLength) { $("pw_new").focus(); return toast(`Mật khẩu mới cần ít nhất ${CONFIG.pwMinLength} ký tự.`, "error"); }
  if (/^(.)\1+$/.test(next) || "0123456789".includes(next) || "9876543210".includes(next)) return toast("Mật khẩu quá dễ đoán (ký tự lặp hoặc dãy số liên tiếp).", "error");
  if (next === cur) return toast("Mật khẩu mới phải khác mật khẩu hiện tại.", "error");
  if (next !== conf) { $("pw_confirm").focus(); return toast("Hai lần nhập mật khẩu mới không khớp.", "error"); }
  await withBusy(e.submitter, async () => {
    try {
      await changePassword(cur, next);
      ["pw_current", "pw_new", "pw_confirm"].forEach((id) => { $(id).value = ""; });
      toast("Đã đổi mật khẩu. Mọi máy sẽ dùng mật khẩu mới từ lần đăng nhập sau.");
    } catch (err) { showError(err); }
  });
}

/* ---------------- CHUYỂN DỮ LIỆU CŨ (Google Sheets) ---------------- */
async function importLegacy(btn) {
  if (S.settings.importedAt && !(await ask({ title: "Đã chuyển trước đó", message: "Dữ liệu cũ đã được chuyển một lần. Chuyển lại sẽ tạo bản trùng. Tiếp tục?", okText: "Vẫn chuyển", danger: true }))) return;
  await withBusy(btn, async () => {
    let data;
    try {
      $("importStatus").textContent = "Đang đọc Google Sheets…";
      const res = await fetch(CONFIG.legacyEndpoint, { cache: "no-store", credentials: "omit" });
      data = await res.json();
      if (data?.error) throw new Error("Google Sheets từ chối (đã bật mã truy cập?)");
      if (!Array.isArray(data?.inventory)) throw new Error("Dữ liệu cũ không đúng định dạng");
    } catch (err) { $("importStatus").textContent = ""; return showError(err, "Không đọc được dữ liệu cũ"); }
    const inv = data.inventory || [], prods = data.products || [], ords = data.orders || [], cash = data.cashFlow || [], plans = data.plans || [];
    const ok = await ask({ title: "Chuyển dữ liệu cũ?", message: `Tìm thấy: ${inv.length} nguyên liệu, ${prods.length} mẫu, ${ords.length} đơn, ${cash.length} khoản thu chi, ${plans.length} việc kế hoạch.\nTồn kho cũ sẽ được ghi thành tồn đầu kỳ hôm nay.`, okText: "Chuyển dữ liệu" });
    if (!ok) { $("importStatus").textContent = ""; return; }
    try {
      const idMap = {};
      for (const i of inv) {
        const conv = num(i.ratio, 1) || 1;
        const [m] = await db.insert("kf_materials", {
          name: String(i.name || "Không tên"), variant: String(i.color || ""), supplier: String(i.supplier || ""),
          category: /lá/i.test(i.cat) ? "Lá & cỏ phụ" : /bao|giấy/i.test(i.cat) ? "Giấy gói" : /vật/i.test(i.cat) ? "Phụ kiện khác" : "Hoa tươi",
          purchase_unit: String(i.bulkUnit || "cái"), use_unit: String(i.retailUnit || "cái"), conversion: conv,
          purchase_price: Math.round(num(i.retailCost) * conv), min_stock: num(i.minStock, 0), note: `Chuyển từ bản cũ (${i.id})`,
        });
        idMap[i.id] = m.id;
        const stock = num(i.totalRetailIn) - num(i.totalRetailOut) - num(i.wasteQty);
        if (stock > 0) await db.rpc("kf_receive", { p_material: m.id, p_purchase_qty: stock / conv, p_purchase_price: num(i.retailCost) * conv, p_date: today(), p_supplier: "", p_note: "Tồn đầu kỳ (chuyển từ bản cũ)", p_pay: false, p_source: "opening" });
      }
      for (const p of prods) {
        await db.insert("kf_products", {
          name: String(p.name || "Mẫu cũ"), size: String(p.size || "").replace(/^Size\s*/i, ""), category: "Bó hoa",
          price: num(p.suggestedPrice), labor_cost: num(p.laborCost), note: `Chuyển từ bản cũ (${p.id})`,
          items: (p.items || []).filter((it) => idMap[it.matId]).map((it) => ({ material_id: idMap[it.matId], qty: num(it.qty) })),
        });
      }
      const mapStatus = (s) => ({ "Chờ cọc": "Mới", "Đã cọc": "Đã cọc", "Đang thực hiện": "Đang làm", "Đang giao": "Đang giao", "Hoàn tất": "Hoàn tất", "Còn công nợ": "Hoàn tất" }[s] || "Mới");
      for (const o of ords) {
        const total = num(o.price) + num(o.shipFee);
        const [row] = await db.insert("kf_orders", {
          code: String(o.code), order_date: o.date || today(), delivery_date: o.date || null, customer_name: String(o.customer || "Khách"),
          receiver_name: String(o.receiver || ""), channel: String(o.channel || "Trực tiếp"), fee_pct: Math.min(99, num(o.platformPct)),
          subtotal: num(o.price), ship_fee: num(o.shipFee), ship_cost: num(o.shipCost), total, paid: Math.min(total, num(o.deposit)),
          cost_total: num(o.cost), status: mapStatus(o.status), note: String(o.note || ""), legacy: true,
        });
        await db.insert("kf_order_items", { order_id: row.id, kind: "service", name: String(o.item || "Hoa"), qty: 1, unit_price: num(o.price), amount: num(o.price), cost: num(o.cost) });
      }
      const cashRows = cash.filter((c) => num(c.amount) > 0).map((c) => ({
        entry_date: c.date || today(), kind: c.type === "THU" ? "thu" : "chi", amount: num(c.amount), note: String(c.desc || ""),
        category: c.type === "THU" ? (/đơn/i.test(c.desc) ? "Bán hàng" : "Thu khác") : /nhập/i.test(c.desc) ? "Nhập hàng" : /nhà|mặt bằng/i.test(c.desc) ? "Tiền nhà" : /điện/i.test(c.desc) ? "Điện nước" : /giao/i.test(c.desc) ? "Giao hàng" : "Khác",
      }));
      if (cashRows.length) await db.insert("kf_cash", cashRows);
      const planRows = plans.filter((p) => p.title && p.date).map((p) => ({ id: String(p.id), type: ["week", "month", "year"].includes(p.type) ? p.type : "week", date: p.date, title: String(p.title), category: String(p.category || "Khác"), priority: String(p.priority || "Vừa"), status: String(p.status || "Chưa làm"), details: String(p.details || "") }));
      if (planRows.length) await db.upsert("kf_plans", planRows);
      const settings = { ...S.settings, importedAt: new Date().toISOString() };
      await db.upsert("kf_settings", { id: 1, data: settings });
      toast("Đã chuyển xong dữ liệu cũ.");
    } catch (err) { showError(err, "Chuyển dữ liệu bị gián đoạn"); }
    await reload();
  });
}

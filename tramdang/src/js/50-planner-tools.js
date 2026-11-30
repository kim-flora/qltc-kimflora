/* =====================================================================
 * Kế hoạch · Máy tính tài chính · Cẩm nang
 * ===================================================================== */

/* ---------------- KẾ HOẠCH ---------------- */
const planView = { mode: "week", anchor: new Date() };
const PRIORITY_ORDER = { Cao: 0, "Vừa": 1, "Thấp": 2 };
function startOfWeek(d) { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12); const day = x.getDay(); x.setDate(x.getDate() + (day === 0 ? -6 : 1 - day)); return x; }
function endOfWeek(d) { const x = startOfWeek(d); x.setDate(x.getDate() + 6); return x; }
function isoWeekKey(d) {
  const x = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const dayNum = x.getUTCDay() || 7;
  x.setUTCDate(x.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(x.getUTCFullYear(), 0, 1));
  return `${x.getUTCFullYear()}-W${String(Math.ceil(((x - yearStart) / 86400000 + 1) / 7)).padStart(2, "0")}`;
}
function planKey(type, date) {
  const d = date instanceof Date ? date : parseDate(date);
  if (type === "week") return isoWeekKey(d);
  if (type === "month") return iso(d).slice(0, 7);
  return String(d.getFullYear());
}
function planTitle() {
  const d = planView.anchor;
  if (planView.mode === "week") return `Tuần ${isoWeekKey(d).split("-W")[1]} · ${fmtDate(iso(startOfWeek(d)))} – ${fmtDate(iso(endOfWeek(d)))}`;
  if (planView.mode === "month") return `Tháng ${d.getMonth() + 1}/${d.getFullYear()}`;
  return `Năm ${d.getFullYear()}`;
}
function planDefaultDate() {
  const now = new Date(), a = planView.anchor;
  if (planKey(planView.mode, now) === planKey(planView.mode, a)) return today();
  if (planView.mode === "week") return iso(startOfWeek(a));
  if (planView.mode === "month") return iso(a).slice(0, 7) + "-01";
  return `${a.getFullYear()}-01-01`;
}
function resetPlanForm() {
  $("plan_edit_id").value = "";
  $("plan_form_heading").textContent = "Thêm công việc";
  $("plan_save_btn").textContent = "Lưu công việc";
  $("plan_cancel_btn").hidden = true;
  $("plan_due_date").value = planDefaultDate();
  ["plan_title", "plan_details"].forEach((id) => { $(id).value = ""; });
  $("plan_category").value = "Sản xuất mẫu";
  $("plan_priority").value = "Vừa";
  $("plan_status").value = "Chưa làm";
}
const PLAN_STATUS_CLASS = { "Chưa làm": "bg-slate-100 text-slate-700 border-slate-200", "Đang làm": "bg-sky-50 text-sky-700 border-sky-200", "Hoàn tất": "bg-emerald-50 text-emerald-700 border-emerald-200", "Tạm hoãn": "bg-amber-50 text-amber-700 border-amber-200" };
const PLAN_PRIORITY_CLASS = { Cao: "bg-rose-50 text-rose-700 border-rose-200", "Vừa": "bg-amber-50 text-amber-700 border-amber-200", "Thấp": "bg-slate-50 text-slate-600 border-slate-200" };
RENDER.planning = function () {
  $$("[data-action='plan-mode']").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.mode === planView.mode)));
  $("plan_period_title").textContent = planTitle();
  if (!$("plan_due_date").value) resetPlanForm();
  const key = planKey(planView.mode, planView.anchor);
  let items = S.plans.filter((p) => p.type === planView.mode && planKey(p.type, p.date) === key)
    .sort((a, b) => a.date.localeCompare(b.date) || (PRIORITY_ORDER[a.priority] ?? 1) - (PRIORITY_ORDER[b.priority] ?? 1));
  const total = items.length, done = items.filter((i) => i.status === "Hoàn tất").length, pct = total ? Math.round((done * 100) / total) : 0;
  $("plan_stat_total").textContent = total; $("plan_stat_done").textContent = done;
  $("plan_stat_doing").textContent = items.filter((i) => i.status === "Đang làm").length;
  $("plan_stat_progress").textContent = pct + "%"; $("plan_progress_bar").style.width = pct + "%";
  const q = $("plan_search").value.trim().toLowerCase(), st = $("plan_status_filter").value;
  items = items.filter((i) => (!q || `${i.title} ${i.category} ${i.details}`.toLowerCase().includes(q)) && (!st || i.status === st));
  const t = today();
  $("plan_items_box").innerHTML = items.length ? items.map((i) => {
    const isDone = i.status === "Hoàn tất", overdue = !isDone && i.status !== "Tạm hoãn" && i.date < t;
    return `<article class="card p-4 ${isDone ? "opacity-75" : ""}">
      <div class="flex flex-col md:flex-row md:items-start justify-between gap-3">
        <div class="flex-1 min-w-0">
          <div class="flex flex-wrap gap-1.5 mb-2"><span class="badge ${PLAN_STATUS_CLASS[i.status] || ""}">${esc(i.status)}</span><span class="badge ${PLAN_PRIORITY_CLASS[i.priority] || ""}">Ưu tiên ${esc(i.priority)}</span><span class="badge bg-indigo-50 text-indigo-700 border-indigo-100">${esc(i.category)}</span>${overdue ? '<span class="badge bg-rose-600 text-white border-rose-600">Quá hạn</span>' : ""}</div>
          <div class="flex items-start gap-2">
            <button type="button" data-action="plan-toggle" data-id="${esc(i.id)}" aria-pressed="${isDone}" title="Đánh dấu hoàn tất" class="mt-0.5 w-5 h-5 rounded-full border-2 ${isDone ? "bg-emerald-600 border-emerald-600 text-white" : "border-slate-300 text-transparent hover:border-emerald-500"} flex items-center justify-center text-[10px] flex-shrink-0"><i class="fa-solid fa-check" aria-hidden="true"></i><span class="sr-only">Hoàn tất</span></button>
            <div class="min-w-0"><h4 class="font-black text-sm break-words ${isDone ? "line-through text-slate-500" : ""}">${esc(i.title)}</h4><p class="text-[11px] font-bold ${overdue ? "text-rose-600" : "text-slate-500"}">${esc(fmtDateShort(i.date))}</p></div>
          </div>
          ${i.details ? `<div class="mt-2 ml-7 text-xs text-slate-600 whitespace-pre-line bg-slate-50 rounded-xl p-3 break-words">${esc(i.details)}</div>` : ""}
        </div>
        <div class="flex md:flex-col gap-2 ml-7 md:ml-0"><button type="button" data-action="plan-edit" data-id="${esc(i.id)}" class="btn-soft-indigo btn-sm">Sửa</button><button type="button" data-action="plan-delete" data-id="${esc(i.id)}" class="btn-soft-rose btn-sm">Xóa</button></div>
      </div></article>`;
  }).join("") : `<div class="empty">${total ? "Không có việc khớp bộ lọc." : "Chưa có công việc trong kỳ này."}</div>`;
};
async function savePlan(e) {
  e.preventDefault();
  const id = $("plan_edit_id").value;
  const row = { type: planView.mode, date: $("plan_due_date").value, title: $("plan_title").value.trim(), category: $("plan_category").value, priority: $("plan_priority").value, status: $("plan_status").value, details: $("plan_details").value.trim(), updated_at: new Date().toISOString() };
  if (!row.date || !row.title) return toast("Nhập ngày và tên công việc.", "error");
  await withBusy(e.submitter, async () => {
    try {
      if (id) await db.update("kf_plans", id, row); else await db.insert("kf_plans", row);
      planView.anchor = parseDate(row.date);
      resetPlanForm();
      toast(id ? "Đã cập nhật công việc." : "Đã thêm công việc.");
      await reload("plans");
    } catch (err) { showError(err); }
  });
}
function editPlan(id) {
  const i = S.plans.find((p) => p.id === id); if (!i) return;
  planView.mode = i.type; planView.anchor = parseDate(i.date);
  render();
  $("plan_edit_id").value = i.id; $("plan_form_heading").textContent = "Sửa công việc"; $("plan_save_btn").textContent = "Cập nhật"; $("plan_cancel_btn").hidden = false;
  $("plan_due_date").value = i.date; $("plan_title").value = i.title; $("plan_category").value = i.category; $("plan_priority").value = i.priority; $("plan_status").value = i.status; $("plan_details").value = i.details;
  $("planForm").scrollIntoView({ behavior: "smooth", block: "start" });
}
async function togglePlan(id) {
  const i = S.plans.find((p) => p.id === id); if (!i) return;
  try { await db.update("kf_plans", id, { status: i.status === "Hoàn tất" ? "Chưa làm" : "Hoàn tất", updated_at: new Date().toISOString() }); await reload("plans"); } catch (err) { showError(err); }
}
async function deletePlan(id) {
  const i = S.plans.find((p) => p.id === id); if (!i) return;
  if (!(await ask({ title: "Xóa công việc?", message: i.title, okText: "Xóa", danger: true }))) return;
  try { await db.remove("kf_plans", id); await reload("plans"); } catch (err) { showError(err); }
}
function movePlan(step) {
  const d = new Date(planView.anchor);
  if (planView.mode === "week") d.setDate(d.getDate() + step * 7);
  if (planView.mode === "month") { d.setDate(1); d.setMonth(d.getMonth() + step); }
  if (planView.mode === "year") d.setFullYear(d.getFullYear() + step);
  planView.anchor = d; resetPlanForm(); render();
}

/* ---------------- công thức dùng chung cho máy tính ---------------- */
function unitCost(cost, usable) { return usable > 0 ? cost / usable : NaN; }
function salePrice(cost, feeRate, targetMargin = 0) { const t = feeRate + targetMargin; return feeRate >= 0 && targetMargin >= 0 && t < 1 ? cost / (1 - t) : NaN; }
function orderContribution(price, cost, platformPct, shipFee = 0, shipCost = 0) {
  const revenue = price + shipFee, fee = Math.round((price * platformPct) / 100);
  return { revenue, cost, fee, shipCost, contribution: revenue - cost - fee - shipCost };
}

/* ============================== MÁY TÍNH TÀI CHÍNH ============================== */
function fcEl(key) { return document.querySelector(`[data-fc="${key}"]`); }
function fcValue(key) { const el = fcEl(key); return el ? num(el.value) : 0; }
function fcHas(...keys) { return keys.some((k) => { const el = fcEl(k); return el && el.value.trim() !== ""; }); }
function fcMoney(v) { return Number.isFinite(v) ? new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 0 }).format(Math.round(v)) + " đ" : "Không xác định"; }
function fcNumber(v, digits = 2) { return Number.isFinite(v) ? new Intl.NumberFormat("vi-VN", { maximumFractionDigits: digits }).format(v) : "Không xác định"; }
function fcPut(id, value) { const el = $(id); if (el) el.textContent = value; }
const fcDash = (...ids) => ids.forEach((id) => fcPut(id, "—"));

function renderFinanceCalculator() {
  if (fcHas("pctBase", "pctRate")) {
    const base = fcValue("pctBase"), amt = base * fcValue("pctRate") / 100;
    fcPut("fc_pctAmount", fcMoney(amt)); fcPut("fc_pctDiscount", fcMoney(base - amt)); fcPut("fc_pctIncrease", fcMoney(base + amt));
  } else fcDash("fc_pctAmount", "fc_pctDiscount", "fc_pctIncrease");

  if (fcHas("buyCost", "buyFees", "buyDiscount", "usableQty")) {
    const total = fcValue("buyCost") + fcValue("buyFees") - fcValue("buyDiscount"), qty = fcValue("usableQty");
    const buyQty = fcValue("buyQty");
    fcPut("fc_unitCost", qty > 0 ? fcMoney(unitCost(total, qty)) : "Nhập lượng dùng được > 0");
    let note = qty > 0 ? `Tổng chi phí tính vào lô: ${fcMoney(total)}` : "Lượng dùng được phải lớn hơn 0.";
    if (qty > 0 && buyQty > 0) note += buyQty >= qty ? ` · Hao hụt: ${fcNumber((1 - qty / buyQty) * 100, 1)}%` : " · Lượng dùng được đang lớn hơn lượng mua";
    fcPut("fc_unitCostNote", note);
  } else { fcPut("fc_unitCost", "—"); fcPut("fc_unitCostNote", "Nhập tổng chi phí và lượng dùng được."); }

  fcPut("fc_hourWage", fcHas("workHours", "hourRate") ? fcMoney(fcValue("workHours") * fcValue("hourRate")) : "—");
  fcPut("fc_pieceWage", fcHas("workQty", "pieceRate") ? fcMoney(fcValue("workQty") * fcValue("pieceRate")) : "—");
  fcPut("fc_productLabor", fcHas("workMinutes", "productHourRate") ? fcMoney(fcValue("workMinutes") / 60 * fcValue("productHourRate")) : "—");

  if (fcHas("priceCost", "priceOverhead", "priceTarget", "priceFeeRate")) {
    const fee = fcValue("priceFeeRate") / 100, numerator = fcValue("priceCost") + fcValue("priceOverhead") + fcValue("priceTarget");
    if (fee < 0 || fee >= 1) { fcPut("fc_suggestedPrice", "Tỷ lệ phí phải nhỏ hơn 100%"); fcPut("fc_priceNote", "Kiểm tra lại tỷ lệ phí theo doanh thu."); }
    else { const price = salePrice(numerator, fee); fcPut("fc_suggestedPrice", fcMoney(price)); fcPut("fc_priceNote", `Phí ước tính: ${fcMoney(price * fee)} · Làm tròn lên nghìn: ${fcMoney(Math.ceil(price / 1000) * 1000)}`); }
  } else { fcPut("fc_suggestedPrice", "—"); fcPut("fc_priceNote", "Công thức: (vốn + chi phí chung + lãi mục tiêu) ÷ (1 − tỷ lệ phí)."); }

  if (fcHas("actualPrice", "actualCost", "actualFeeRate")) {
    const { revenue, fee, contribution } = orderContribution(fcValue("actualPrice"), fcValue("actualCost"), fcValue("actualFeeRate"), fcValue("actualShipFee"), fcValue("actualShipCost"));
    const ratio = revenue > 0 ? (contribution / revenue) * 100 : NaN;
    fcPut("fc_contribution", fcMoney(contribution)); fcPut("fc_contributionRate", Number.isFinite(ratio) ? fcNumber(ratio) + "%" : "—"); fcPut("fc_feeAmount", fcMoney(fee));
  } else fcDash("fc_contribution", "fc_contributionRate", "fc_feeAmount");

  if (fcHas("beFixed", "bePrice", "beVariable", "beTarget")) {
    const fixed = fcValue("beFixed") + fcValue("beTarget"), price = fcValue("bePrice"), margin = price - fcValue("beVariable");
    fcPut("fc_beContribution", fcMoney(margin));
    if (margin <= 0) { fcPut("fc_beOrders", "Không hòa vốn được"); fcPut("fc_beRevenue", "—"); }
    else { const orders = Math.ceil(fixed / margin); fcPut("fc_beOrders", fcNumber(orders, 0) + " đơn"); fcPut("fc_beRevenue", fcMoney(orders * price)); }
  } else fcDash("fc_beContribution", "fc_beOrders", "fc_beRevenue");

  if (fcHas("paybackCapital", "paybackCash")) {
    const capital = fcValue("paybackCapital"), cash = fcValue("paybackCash");
    fcPut("fc_paybackMonths", cash > 0 ? fcNumber(capital / cash, 1) + " tháng" : capital === 0 ? "0 tháng" : "Chưa thể tính: dòng tiền phải > 0");
  } else fcPut("fc_paybackMonths", "—");

  fcPut("fc_cashClosing", fcHas("cashOpening", "cashIn", "cashOut") ? fcMoney(fcValue("cashOpening") + fcValue("cashIn") - fcValue("cashOut")) : "—");
  fcPut("fc_stockNeed", fcHas("stockDemand", "stockBuffer", "stockAvailable", "stockIncoming")
    ? fcNumber(Math.max(0, fcValue("stockDemand") + fcValue("stockBuffer") - fcValue("stockAvailable") - fcValue("stockIncoming")), 2) : "—");
}

function initFinanceCalculator() {
  const page = $("page-finance-calculator");
  page.addEventListener("input", (e) => { if (e.target.matches("[data-fc]")) renderFinanceCalculator(); });
  renderFinanceCalculator();
}

/* ============================== CẨM NANG (chỉnh sửa tại chỗ) ============================== */
function sanitizeGuideHtml(html) {
  const template = document.createElement("template");
  template.innerHTML = html;
  const allowed = new Set("DIV P BR SPAN STRONG B EM I U H4 H5 H6 UL OL LI TABLE THEAD TBODY TFOOT TR TH TD BLOCKQUOTE".split(" "));
  for (const el of Array.from(template.content.querySelectorAll("*"))) {
    if (!template.content.contains(el)) continue; // đã bị thay khi xử lý phần tử cha
    if (!allowed.has(el.tagName)) { el.replaceWith(document.createTextNode(el.textContent || "")); continue; }
    for (const attr of Array.from(el.attributes)) {
      if (!["class", "colspan", "rowspan"].includes(attr.name)) el.removeAttribute(attr.name);
    }
  }
  return template.innerHTML;
}

function initFinanceGuide() {
  const content = $("financeGuideContent");
  const nav = $("financeGuideNav");
  const status = $("guideStatus");
  let saved = readLS(LS.guide, {});
  if (!saved || typeof saved !== "object") saved = {};
  const supportsPlaintext = (() => { const d = document.createElement("div"); d.contentEditable = "plaintext-only"; return d.contentEditable === "plaintext-only"; })();

  function attachEditor(section, draft = false) {
    const heading = section.querySelector("h3");
    const header = heading.parentElement;
    const body = header.nextElementSibling;
    let link = Array.from(nav.querySelectorAll("a")).find((a) => a.hash === "#" + section.id);
    if (!link) {
      link = document.createElement("a");
      link.className = "block rounded-lg px-3 py-2 text-[11px] font-semibold text-slate-600 hover:bg-emerald-50 hover:text-emerald-800 transition";
      link.href = "#" + section.id;
      link.textContent = "Nội dung mới";
      link.addEventListener("click", (e) => { e.preventDefault(); section.scrollIntoView({ behavior: "smooth", block: "start" }); });
      nav.append(link);
    }
    function display(entry) {
      heading.textContent = entry.title;
      body.innerHTML = sanitizeGuideHtml(entry.html);
      body.classList.add("whitespace-pre-wrap");
      link.textContent = entry.title;
    }
    if (saved[section.id]) {
      const addition = body.querySelector("[data-guide-addition]");
      const entry = saved[section.id];
      display(entry);
      if (addition && !entry.includesFinanceUpdate) {
        const headings = new Set(Array.from(body.querySelectorAll("h4"), (h) => h.textContent.trim()));
        const h = addition.querySelector("h4");
        if (h && !headings.has(h.textContent.trim())) body.append(addition);
      }
    }
    const actions = document.createElement("div");
    actions.className = "mt-2 flex flex-wrap gap-2";
    header.append(actions);
    function button(label, handler, primary = false) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = primary ? "btn-primary btn-sm" : "btn-ghost btn-sm";
      b.textContent = label;
      b.addEventListener("click", handler);
      actions.append(b);
    }
    function showReadMode() { actions.replaceChildren(); button("Chỉnh sửa", edit); }
    function edit() {
      const original = body.innerHTML;
      const title = document.createElement("input");
      title.className = "input mt-2 text-sm font-bold";
      title.placeholder = "Tiêu đề";
      title.setAttribute("aria-label", "Tiêu đề mục cẩm nang");
      title.value = heading.textContent;
      heading.hidden = true;
      heading.after(title);
      body.setAttribute("contenteditable", supportsPlaintext ? "plaintext-only" : "true");
      body.setAttribute("aria-label", "Nội dung mục cẩm nang");
      body.classList.add("outline", "outline-2", "outline-emerald-500", "rounded-b-2xl");
      actions.replaceChildren();
      function close() {
        title.remove();
        heading.hidden = false;
        body.removeAttribute("contenteditable");
        body.removeAttribute("aria-label");
        body.classList.remove("outline", "outline-2", "outline-emerald-500", "rounded-b-2xl");
        showReadMode();
      }
      button("Lưu nội dung", () => {
        if (!title.value.trim() || !body.textContent.trim()) {
          status.textContent = "Nhập tiêu đề và nội dung trước khi lưu.";
          (!title.value.trim() ? title : body).focus();
          return;
        }
        const entry = { title: title.value.trim(), html: sanitizeGuideHtml(body.innerHTML), includesFinanceUpdate: true };
        const next = { ...saved, [section.id]: entry };
        if (!writeLS(LS.guide, next)) { status.textContent = "Chưa lưu được. Nội dung vẫn còn trong ô chỉnh sửa."; return; }
        saved = next;
        display(entry);
        draft = false;
        close();
        status.textContent = "Đã lưu nội dung trên thiết bị này.";
        toast("Đã lưu mục cẩm nang.");
      }, true);
      button("Hủy", () => {
        if (draft) { section.remove(); link.remove(); return; }
        body.innerHTML = original;
        close();
      });
      title.focus();
    }
    if (draft) edit(); else showReadMode();
  }

  function addSection(id, draft) {
    const section = document.createElement("section");
    section.id = id;
    section.className = "finance-chapter scroll-mt-4 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm";
    section.innerHTML = '<div class="border-b border-slate-200 bg-slate-50 px-4 py-4 md:px-6"><h3 class="text-lg font-black text-slate-900"></h3></div><div class="min-h-24 whitespace-pre-wrap p-4 text-sm leading-7 md:p-6"></div>';
    content.append(section);
    attachEditor(section, draft);
    return section;
  }

  content.querySelectorAll("section.finance-chapter").forEach((s) => attachEditor(s));
  Object.keys(saved).filter((id) => id.startsWith("finance-custom-")).forEach((id) => addSection(id, false));
  $("guideAdd").addEventListener("click", () => addSection("finance-custom-" + (crypto.randomUUID ? crypto.randomUUID() : String(Date.now())), true).scrollIntoView({ block: "start" }));
}


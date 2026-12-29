/* =====================================================================
 * Kho hàng: tồn kho, phiếu nhập, phiếu xuất, lô FIFO, lịch sử, kiểm kê
 * ===================================================================== */

RENDER.inventory = function () {
  const active = S.materials.filter((m) => m.active);
  const totalValue = S.lots.reduce((s, l) => s + l.qty_left * l.unit_cost, 0);
  const low = active.filter((m) => isLow(m));
  const out = active.filter((m) => stockOf(m.id).qty <= 0);
  const t = today();
  $("invStats").innerHTML = [
    statCard("Giá trị tồn kho", fmtVND(totalValue), "text-indigo-700", `${S.lots.length} lô đang còn hàng`),
    statCard("Mặt hàng", String(active.length), "text-slate-900", `${active.length - out.length} còn tồn`),
    statCard("Sắp hết", String(low.length), low.length ? "text-rose-600" : "text-slate-400", "dưới mức tồn tối thiểu"),
    statCard("Hết hàng", String(out.length), out.length ? "text-amber-600" : "text-slate-400", `cập nhật ${fmtDate(t)}`),
  ].join("");

  ["stock", "history", "count"].forEach((k) => {
    $(`invPanel-${k}`).hidden = k !== ui.invTab;
    $(`invTab-${k}`).setAttribute("aria-selected", String(k === ui.invTab));
  });
  const cats = categoriesOfMaterials().filter((c) => S.materials.some((m) => m.category === c));
  $("invCategory").innerHTML = categoryFilterOptions(cats, $("invCategory").value);
  if (ui.invTab === "stock") renderStockTable();
  if (ui.invTab === "count") renderCountTable();
  if (ui.invTab === "history") {
    if (!$("histFrom").value) { $("histFrom").value = iso(new Date(Date.now() - 30 * 86400000)); $("histTo").value = t; }
    const sel = $("histMaterial"), prev = sel.value;
    sel.innerHTML = materialOptions(prev, { includeInactive: true, placeholder: "Tất cả nguyên liệu" });
    if (!histLoaded) loadHistory();
  }
};

function renderStockTable() {
  const q = $("invSearch").value.trim().toLowerCase();
  const cat = $("invCategory").value;
  const lowOnly = $("invLowOnly").checked;
  const t = today();
  const rows = S.materials.filter((m) => m.active && (!cat || m.category === cat) && (!lowOnly || isLow(m))
    && (!q || `${m.code} ${m.name} ${m.variant} ${m.supplier}`.toLowerCase().includes(q)));
  $("invTable").innerHTML = rows.length ? rows.map((m) => {
    const s = stockOf(m.id);
    const lots = lotsOf(m.id);
    const oldest = lots[0];
    const low = s.qty <= m.min_stock;
    const age = oldest ? daysBetween(oldest.received_on, t) : 0;
    return `<tr>
      <td><p class="font-bold text-slate-900">${esc(matLabel(m))}</p><p class="text-[11px] text-slate-400">${esc(m.code)}</p></td>
      <td><span class="badge bg-slate-50 text-slate-600 border-slate-200">${esc(m.category)}</span></td>
      <td class="num font-black ${low ? "text-rose-600" : "text-emerald-700"} whitespace-nowrap">${fmtQty(s.qty)} ${esc(m.use_unit)}</td>
      <td class="num text-indigo-700 whitespace-nowrap">${fmtQty(s.qty / m.conversion)} ${esc(m.purchase_unit)}</td>
      <td class="num">${fmtVND(s.value)}</td>
      <td class="text-center">${lots.length ? `<button type="button" data-action="lots-open" data-id="${m.id}" class="btn-ghost btn-sm">${lots.length} lô${age > 0 ? ` · cũ nhất ${age} ngày` : ""}</button>` : '<span class="text-slate-300">—</span>'}</td>
      <td class="text-center"><span class="badge ${s.qty <= 0 ? "bg-amber-100 text-amber-700 border-amber-200" : low ? "bg-rose-100 text-rose-700 border-rose-200" : "bg-emerald-100 text-emerald-700 border-emerald-200"}">${s.qty <= 0 ? "Hết hàng" : low ? "Cần nhập thêm" : "Đủ dùng"}</span><p class="text-[10px] text-slate-400 mt-0.5">Min ${fmtQty(m.min_stock)}</p></td>
      <td class="text-center whitespace-nowrap">
        <button type="button" data-action="receive-open" data-id="${m.id}" class="btn-soft-emerald btn-sm">Nhập</button>
        <button type="button" data-action="issue-open" data-id="${m.id}" class="btn-ghost btn-sm" ${s.qty > 0 ? "" : "disabled"}>Dùng</button>
        <button type="button" data-action="issue-open" data-id="${m.id}" data-kind="waste" class="btn-soft-rose btn-sm" ${s.qty > 0 ? "" : "disabled"}>Hư</button>
      </td></tr>`;
  }).join("") : `<tr><td colspan="8"><div class="empty m-2">${S.materials.length ? "Không có mục khớp bộ lọc." : 'Chưa có nguyên liệu. Vào trang <a href="#materials" class="font-bold text-emerald-700">Nguyên liệu</a> để tạo danh mục trước.'}</div></td></tr>`;
}

/* ---------- lô FIFO ---------- */
function openLots(id) {
  const m = materialById(id);
  const lots = lotsOf(id);
  const t = today();
  $("lotsTitle").textContent = `Lô đang còn · ${matLabel(m)}`;
  $("lotsBody").innerHTML = `
    <p class="text-xs text-slate-600">Thứ tự xuất: lô trên cùng (nhập sớm nhất) sẽ được dùng trước.</p>
    <div class="overflow-x-auto"><table class="tbl min-w-[560px]">
      <thead><tr><th>#</th><th>Ngày nhập</th><th>Nguồn</th><th class="num">Nhập</th><th class="num">Còn lại</th><th class="num">Giá vốn / ${esc(m.use_unit)}</th><th></th></tr></thead>
      <tbody>${lots.map((l, i) => `<tr>
        <td class="font-bold">${i + 1}</td>
        <td>${esc(fmtDate(l.received_on))}<p class="text-[10px] text-slate-400">${daysBetween(l.received_on, t)} ngày</p></td>
        <td>${esc(l.source === "opening" ? "Tồn đầu" : l.source === "adjust" ? "Kiểm kê" : l.supplier || "Nhập hàng")}</td>
        <td class="num">${fmtQty(l.qty_in)}</td>
        <td class="num font-black text-emerald-700">${fmtQty(l.qty_left)}</td>
        <td class="num">${fmtVND(l.unit_cost)}</td>
        <td class="text-center">${l.qty_left === l.qty_in ? `<button type="button" data-action="lot-delete" data-id="${l.id}" class="btn-icon" aria-label="Xóa lô nhập nhầm" title="Xóa lô nhập nhầm"><i class="fa-solid fa-trash" aria-hidden="true"></i></button>` : ""}</td>
      </tr>`).join("")}</tbody></table></div>`;
  openModal("lotsDialog");
}

async function deleteLot(id) {
  if (!(await ask({ title: "Xóa lô nhập này?", message: "Dùng khi nhập nhầm. Phiếu nhập và khoản chi đi kèm cũng bị xóa.", okText: "Xóa lô", danger: true }))) return;
  try {
    await db.rpc("kf_delete_lot", { p_lot: Number(id) });
    toast("Đã xóa lô nhập.");
    closeModal("lotsDialog");
    histLoaded = false;
    await reload("lots", "cash");
  } catch (err) { showError(err); }
}

/* ---------- phiếu nhập ---------- */
function rcvLineHtml(mid = "") {
  const m = materialById(mid);
  return `<div class="line-row grid-cols-2 sm:grid-cols-[minmax(0,3fr)_minmax(0,1fr)_minmax(0,1.3fr)_minmax(0,1.3fr)_auto]" data-rcv-line>
    <div class="col-span-2 sm:col-span-1"><label class="field-label">Nguyên liệu</label><select class="input" data-f="material">${materialOptions(mid)}</select></div>
    <div><label class="field-label" data-unit-label>SL (${esc(m?.purchase_unit || "đv mua")})</label><input type="number" min="0" step="0.001" class="input text-center font-bold" data-f="qty"></div>
    <div><label class="field-label">Đơn giá / ${esc(m?.purchase_unit || "đv mua")}</label><input type="number" min="0" class="input text-right" data-f="price" value="${m ? m.purchase_price : ""}"></div>
    <div><label class="field-label">Thành tiền</label><p class="input bg-white font-bold text-emerald-700 text-right" data-f="amount">0 ₫</p></div>
    <button type="button" class="btn-icon self-center mt-4" data-action="line-remove" aria-label="Xóa dòng"><i class="fa-solid fa-xmark" aria-hidden="true"></i></button>
    <p class="col-span-2 sm:col-span-5 text-[11px] text-slate-500" data-f="hint"></p>
  </div>`;
}
function openReceive(mid) {
  fillDatalists();
  $("rcv_date").value = today();
  $("rcv_purchase").value = ""; $("rcv_purchase").removeAttribute("max");
  $("rcv_supplier").value = "";
  $("rcv_note").value = "";
  $("rcv_lines").innerHTML = rcvLineHtml(mid || "");
  updateReceive();
  openModal("receiveDialog");
  $$("[data-rcv-line] [data-f=" + (mid ? "qty" : "material") + "]")[0]?.focus();
}
function updateReceive(changedSelect) {
  let total = 0;
  $$("[data-rcv-line]").forEach((row) => {
    const m = materialById(row.querySelector("[data-f=material]").value);
    const priceEl = row.querySelector("[data-f=price]");
    if (changedSelect && changedSelect === row.querySelector("[data-f=material]") && m) priceEl.value = m.purchase_price || "";
    const qty = num(row.querySelector("[data-f=qty]").value);
    const price = num(priceEl.value);
    total += qty * price;
    row.querySelector("[data-unit-label]").textContent = `SL (${m?.purchase_unit || "đv mua"})`;
    priceEl.previousElementSibling.textContent = `Đơn giá / ${m?.purchase_unit || "đv mua"}`;
    row.querySelector("[data-f=amount]").textContent = fmtVND(qty * price);
    row.querySelector("[data-f=hint]").textContent = m && qty > 0
      ? `= ${fmtQty(qty * m.conversion)} ${m.use_unit} vào kho · giá vốn ${fmtVND(price / m.conversion)}/${m.use_unit} · tồn sau nhập ${fmtQty(stockOf(m.id).qty + qty * m.conversion)} ${m.use_unit}`
      : m ? `Quy cách: 1 ${m.purchase_unit} = ${fmtQty(m.conversion)} ${m.use_unit}` : "";
  });
  $("rcv_total").textContent = fmtVND(total);
}
async function submitReceive(e) {
  e.preventDefault();
  if (!$("rcv_date").reportValidity() || !validPurchaseDate($("rcv_purchase"),$("rcv_date").value)) return;
  const lines = $$("[data-rcv-line]").map((row) => ({
    material: Number(row.querySelector("[data-f=material]").value),
    qty: num(row.querySelector("[data-f=qty]").value),
    price: num(row.querySelector("[data-f=price]").value),
  })).filter((l) => l.material || l.qty);
  if (!lines.length) return toast("Phiếu nhập chưa có dòng nào.", "error");
  const bad = lines.find((l) => !l.material || l.qty <= 0 || l.price < 0);
  if (bad) return toast("Mỗi dòng cần chọn nguyên liệu và số lượng > 0.", "error");
  await withBusy(e.submitter, async () => {
    let done = 0;
    try {
      for (const l of lines) {
        await db.rpc("kf_receive", {
          p_material: l.material, p_purchase_qty: l.qty, p_purchase_price: l.price, p_date: $("rcv_date").value || today(),
          p_supplier: $("rcv_supplier").value.trim(), p_note: purchaseNote($("rcv_purchase").value,$("rcv_note").value.trim()), p_pay: $("rcv_pay").checked, p_source: "purchase",
        });
        done++;
      }
      toast(`Đã nhập kho ${done} dòng · ${$("rcv_total").textContent}.`);
      closeModal("receiveDialog");
    } catch (err) {
      showError(err);
      if (done) toast(`Đã nhập ${done}/${lines.length} dòng trước khi lỗi. Kiểm tra lại phiếu.`, "info");
    } finally {
      histLoaded = false;
      await reload("materials", "lots", "cash");
    }
  });
}

/* ---------- phiếu xuất (dùng / hư hỏng) ---------- */
function issLineHtml(mid = "") {
  const m = materialById(mid);
  return `<div class="line-row grid-cols-2 sm:grid-cols-[minmax(0,3fr)_minmax(0,1fr)_minmax(0,1.5fr)_auto]" data-iss-line>
    <div class="col-span-2 sm:col-span-1"><label class="field-label">Nguyên liệu</label><select class="input" data-f="material">${materialOptions(mid)}</select></div>
    <div><label class="field-label" data-unit-label>SL (${esc(m?.use_unit || "đv dùng")})</label><input type="number" min="0" step="0.001" class="input text-center font-bold" data-f="qty"></div>
    <div><label class="field-label">Giá vốn (FIFO)</label><p class="input bg-white font-bold text-rose-600 text-right" data-f="amount">0 ₫</p></div>
    <button type="button" class="btn-icon self-center mt-4" data-action="line-remove" aria-label="Xóa dòng"><i class="fa-solid fa-xmark" aria-hidden="true"></i></button>
    <p class="col-span-2 sm:col-span-4 text-[11px]" data-f="hint"></p>
  </div>`;
}
function openIssue(mid, kind = "use") {
  $("iss_kind").value = kind;
  $("iss_date").value = today();
  $("iss_note").value = "";
  $("iss_lines").innerHTML = issLineHtml(mid || "");
  updateIssue();
  openModal("issueDialog");
  $$("[data-iss-line] [data-f=" + (mid ? "qty" : "material") + "]")[0]?.focus();
}
function updateIssue() {
  let total = 0;
  const need = {};
  $$("[data-iss-line]").forEach((row) => {
    const m = materialById(row.querySelector("[data-f=material]").value);
    const qty = num(row.querySelector("[data-f=qty]").value);
    row.querySelector("[data-unit-label]").textContent = `SL (${m?.use_unit || "đv dùng"})`;
    const hint = row.querySelector("[data-f=hint]");
    if (!m) { row.querySelector("[data-f=amount]").textContent = "0 ₫"; hint.textContent = ""; return; }
    need[m.id] = (need[m.id] || 0) + qty;
    const { cost, short } = fifoCost(m.id, need[m.id]);
    const prev = need[m.id] - qty > 0 ? fifoCost(m.id, need[m.id] - qty).cost : 0;
    total += cost - prev;
    row.querySelector("[data-f=amount]").textContent = fmtVND(cost - prev);
    const s = stockOf(m.id);
    hint.className = `col-span-2 sm:col-span-4 text-[11px] ${short > 0 ? "text-rose-600 font-bold" : "text-slate-500"}`;
    hint.textContent = short > 0 ? `Không đủ: tồn ${fmtQty(s.qty)} ${m.use_unit}, thiếu ${fmtQty(short)}` : `Tồn hiện tại ${fmtQty(s.qty)} ${m.use_unit} → còn ${fmtQty(s.qty - need[m.id])}`;
  });
  $("iss_total").textContent = fmtVND(total);
  $("issueTitle").innerHTML = $("iss_kind").value === "waste"
    ? '<i class="fa-solid fa-heart-crack text-rose-600" aria-hidden="true"></i> Báo hư hỏng / hủy'
    : '<i class="fa-solid fa-box-open text-amber-600" aria-hidden="true"></i> Xuất dùng';
}
async function submitIssue(e) {
  e.preventDefault();
  const lines = $$("[data-iss-line]").map((row) => ({ material: Number(row.querySelector("[data-f=material]").value), qty: num(row.querySelector("[data-f=qty]").value) }))
    .filter((l) => l.material || l.qty);
  if (!lines.length || lines.some((l) => !l.material || l.qty <= 0)) return toast("Mỗi dòng cần chọn nguyên liệu và số lượng > 0.", "error");
  const kind = $("iss_kind").value;
  await withBusy(e.submitter, async () => {
    let done = 0;
    try {
      for (const l of lines) {
        await db.rpc("kf_consume", { p_material: l.material, p_qty: l.qty, p_kind: kind, p_date: $("iss_date").value || today(), p_order: null, p_note: $("iss_note").value.trim() });
        done++;
      }
      toast(`Đã ghi ${kind === "waste" ? "hư hỏng" : "xuất dùng"} ${done} dòng · giá vốn ${$("iss_total").textContent}.`);
      closeModal("issueDialog");
    } catch (err) {
      showError(err);
      if (done) toast(`Đã ghi ${done}/${lines.length} dòng trước khi lỗi.`, "info");
    } finally {
      histLoaded = false;
      await reload("lots");
    }
  });
}

/* ---------- lịch sử ---------- */
let histLoaded = false;
async function loadHistory(e) {
  e?.preventDefault();
  const from = $("histFrom").value, to = $("histTo").value, kind = $("histKind").value, mat = $("histMaterial").value;
  let q = "select=*,kf_orders(code,customer_name)&order=occurred_on.desc,id.desc&limit=1000";
  if (from) q += `&occurred_on=gte.${from}`;
  if (to) q += `&occurred_on=lte.${to}`;
  if (kind) q += `&kind=in.(${kind})`;
  if (mat) q += `&material_id=eq.${mat}`;
  $("histTable").innerHTML = '<tr><td colspan="8" class="text-center text-slate-400 py-6">Đang tải…</td></tr>';
  try {
    const rows = await db.select("kf_movements", q);
    histLoaded = true;
    $("histTable").innerHTML = rows.length ? rows.map((r) => {
      const m = materialById(r.material_id);
      const [label, cls, sign] = MOVE_LABEL[r.kind] || [r.kind, "", 1];
      const value = num(r.qty) * num(r.unit_cost);
      return `<tr>
        <td class="whitespace-nowrap">${esc(fmtDate(r.occurred_on))}</td>
        <td><span class="badge ${cls}">${esc(label)}</span></td>
        <td>${esc(matLabel(m))}</td>
        <td class="num font-bold ${sign > 0 ? "text-emerald-700" : "text-rose-600"} whitespace-nowrap">${sign > 0 ? "+" : "−"}${fmtQty(r.qty)} ${esc(m?.use_unit || "")}</td>
        <td class="num">${fmtVND(r.unit_cost)}</td>
        <td class="num">${fmtVND(value)}</td>
        <td class="text-slate-600">${r.kf_orders ? `Đơn <strong>${esc(r.kf_orders.code)}</strong> – ${esc(r.kf_orders.customer_name)}` : ""} ${esc(r.note)}</td>
        <td>${r.kind === "in" && r.lot_id ? `<button type="button" data-action="lot-delete" data-id="${r.lot_id}" class="btn-icon" title="Xóa lô nhập nhầm (chỉ khi chưa xuất)" aria-label="Xóa lô nhập"><i class="fa-solid fa-trash" aria-hidden="true"></i></button>` : ""}</td>
      </tr>`;
    }).join("") : '<tr><td colspan="8" class="text-center text-slate-400 py-6">Không có phát sinh trong khoảng này.</td></tr>';
  } catch (err) { showError(err); }
}

/* ---------- kiểm kê ---------- */
function renderCountTable() {
  const cat = $("invCategory").value;
  const rows = S.materials.filter((m) => m.active && (!cat || m.category === cat));
  $("countTable").innerHTML = rows.length ? rows.map((m) => {
    const s = stockOf(m.id);
    return `<tr data-count-row="${m.id}">
      <td class="font-bold">${esc(matLabel(m))}<p class="text-[11px] text-slate-400 font-normal">${esc(m.code)}</p></td>
      <td>${esc(m.category)}</td>
      <td class="num font-bold">${fmtQty(s.qty)} ${esc(m.use_unit)}</td>
      <td class="num"><input type="number" min="0" step="0.001" class="input w-28 text-right py-1.5 inline-block" data-count-input data-book="${s.qty}" aria-label="Số đếm thực tế ${esc(matLabel(m))}" placeholder="${fmtQty(s.qty)}"></td>
      <td class="num font-bold" data-count-diff>—</td>
      <td><button type="button" class="btn-dark btn-sm" data-action="count-apply" data-id="${m.id}">Cập nhật</button></td>
    </tr>`;
  }).join("") : '<tr><td colspan="6" class="text-center text-slate-400 py-6">Chưa có nguyên liệu.</td></tr>';
}
async function applyCount(id, btn) {
  const row = btn.closest("[data-count-row]");
  const input = row.querySelector("[data-count-input]");
  if (input.value.trim() === "") { input.focus(); return toast("Nhập số lượng đếm thực tế.", "error"); }
  const m = materialById(id);
  const actual = num(input.value, -1);
  const diff = round(actual - stockOf(id).qty, 3);
  if (actual < 0) return toast("Số lượng không hợp lệ.", "error");
  if (diff === 0) return toast("Khớp với sổ, không cần điều chỉnh.", "info");
  if (!(await ask({ title: `Kiểm kê ${matLabel(m)}`, message: `Theo sổ: ${fmtQty(stockOf(id).qty)} ${m.use_unit}\nThực tế: ${fmtQty(actual)} ${m.use_unit}\nChênh lệch: ${diff > 0 ? "+" : ""}${fmtQty(diff)} ${m.use_unit}`, okText: "Ghi điều chỉnh" }))) return;
  await withBusy(btn, async () => {
    try {
      await db.rpc("kf_adjust", { p_material: Number(id), p_actual: actual, p_date: today(), p_note: "Kiểm kê" });
      toast(`Đã điều chỉnh ${matLabel(m)}.`);
      histLoaded = false;
      await reload("lots");
    } catch (err) { showError(err); }
  });
}

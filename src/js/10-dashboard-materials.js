/* =====================================================================
 * Tổng quan & Nguyên liệu
 * ===================================================================== */

function statCard(label, value, cls = "text-slate-900", sub = "") {
  return `<div class="stat"><span class="stat-label">${esc(label)}</span><div class="stat-value ${cls} text-lg md:text-2xl">${value}</div>${sub ? `<p class="text-[11px] text-slate-500 mt-0.5">${sub}</p>` : ""}</div>`;
}

RENDER.dashboard = function () {
  const t = today(), m = thisMonth();
  const active = S.orders.filter((o) => o.status !== "Hủy");
  const todays = active.filter((o) => o.order_date === t);
  const monthly = active.filter((o) => o.order_date.slice(0, 7) === m);
  const revenueMonth = monthly.reduce((s, o) => s + orderRevenue(o) + o.ship_fee, 0);
  const profitMonth = monthly.reduce((s, o) => s + orderProfit(o), 0);
  const stockValue = S.lots.reduce((s, l) => s + l.qty_left * l.unit_cost, 0);
  const debt = active.reduce((s, o) => s + orderDebt(o), 0);
  $("dashStats").innerHTML = [
    statCard("Doanh thu hôm nay", fmtVND(todays.reduce((s, o) => s + orderRevenue(o) + o.ship_fee, 0)), "text-slate-900", `${todays.length} đơn`),
    statCard(`Doanh thu tháng ${m.slice(5)}`, fmtVND(revenueMonth), "text-emerald-700", `${monthly.length} đơn · lãi gộp ${fmtVND(profitMonth)}`),
    statCard("Giá trị tồn kho", fmtVND(stockValue), "text-indigo-700", `${S.materials.filter((x) => x.active && stockOf(x.id).qty > 0).length} mặt hàng còn tồn`),
    statCard("Khách còn nợ", fmtVND(debt), debt > 0 ? "text-sky-700" : "text-slate-400", `${active.filter((o) => orderDebt(o) > 0).length} đơn chưa thu đủ`),
  ].join("");

  const byDue = (a, b) => (a.delivery_date || a.order_date).localeCompare(b.delivery_date || b.order_date);
  const upcoming = active
    .filter((o) => !["Hoàn tất"].includes(o.status) && (o.delivery_date || o.order_date) <= iso(new Date(Date.now() + 2 * 86400000)))
    .sort(byDue);
  const tabs = {
    prepare: { label: "Cần chuẩn bị", list: upcoming, empty: "Không có đơn cần giao trong 2 ngày tới." },
    todo: { label: "Chưa làm", list: active.filter((o) => ["Mới", "Đã cọc"].includes(o.status)).sort(byDue), empty: "Không có đơn nào chưa làm." },
    unpaid: { label: "Chưa thu đủ", list: active.filter((o) => orderDebt(o) > 0).sort(byDue), empty: "Không có đơn nào còn nợ." },
  };
  if (!tabs[ui.dashTab]) ui.dashTab = "prepare";
  $("dashTabs").innerHTML = Object.entries(tabs).map(([k, t]) =>
    `<button type="button" class="chip" data-action="dash-tab" data-tab="${k}" aria-pressed="${ui.dashTab === k}">${esc(t.label)} (${t.list.length})</button>`).join("");
  const shown = tabs[ui.dashTab].list;
  $("dashDeliveries").innerHTML = shown.length ? shown.slice(0, 12).map((o) => {
    const d = o.delivery_date || o.order_date;
    const late = d < t;
    return `<div class="list-row">
      <div class="min-w-0">
        <p class="font-bold text-slate-900 truncate">${esc(o.code)} · ${esc(o.customer_name)}</p>
        <p class="text-slate-500 truncate">${esc(o.items.map((i) => `${fmtQty(i.qty)}× ${i.name}`).join(", "))}</p>
        <p class="text-[11px] text-slate-400 truncate"><i class="fa-solid fa-location-dot" aria-hidden="true"></i> ${esc(o.address || "Nhận tại shop")}</p>
      </div>
      <div class="text-right flex-shrink-0">
        <span class="badge ${late ? "bg-rose-600 text-white border-rose-600" : d === t ? "bg-amber-50 text-amber-700 border-amber-200" : "bg-slate-50 text-slate-600 border-slate-200"}">${late ? "Trễ · " : ""}${esc(fmtDateShort(d))} ${esc(o.delivery_time)}</span>
        <p class="mt-1"><span class="badge ${statusClass(o.status)}">${esc(o.status)}</span>${payState(o) && payState(o).label !== o.status ? ` <span class="badge ${payState(o).cls}">${esc(payState(o).label)}</span>` : ""}</p>
        ${ui.dashTab === "unpaid" ? `<p class="text-[11px] font-bold text-sky-700 mt-1">Còn ${fmtVND(orderDebt(o))}</p>` : ""}
        <button type="button" data-action="invoice-open" data-id="${o.id}" class="text-[11px] font-bold text-emerald-700 mt-1">In bill</button>
      </div>
    </div>`;
  }).join("") : `<p class="list-row text-slate-400">${esc(tabs[ui.dashTab].empty)}</p>`;

  const low = S.materials.filter((x) => x.active && isLow(x));
  $("dashLowStock").innerHTML = low.length ? low.slice(0, 10).map((x) => `
    <div class="list-row"><div class="min-w-0"><p class="font-bold truncate">${esc(matLabel(x))}</p><p class="text-slate-500">Còn ${fmtQty(stockOf(x.id).qty)} ${esc(x.use_unit)} · tối thiểu ${fmtQty(x.min_stock)}</p></div>
    <button type="button" data-action="receive-open" data-id="${x.id}" class="btn-soft-emerald btn-sm flex-shrink-0">Nhập</button></div>`).join("")
    : '<p class="list-row text-slate-400">Không có nguyên liệu dưới mức tối thiểu.</p>';

  const days = num(S.settings.freshDays, 3);
  const aging = S.lots.filter((l) => { const x = materialById(l.material_id); return x && /hoa tươi|lá/i.test(x.category) && daysBetween(l.received_on, t) >= days; })
    .sort((a, b) => a.received_on.localeCompare(b.received_on));
  $("dashAging").innerHTML = aging.length ? aging.slice(0, 10).map((l) => {
    const x = materialById(l.material_id);
    return `<div class="list-row"><div class="min-w-0"><p class="font-bold truncate">${esc(matLabel(x))}</p><p class="text-slate-500">Nhập ${esc(fmtDate(l.received_on))} · còn ${fmtQty(l.qty_left)} ${esc(x.use_unit)}</p></div>
      <span class="badge bg-amber-50 text-amber-700 border-amber-200">${daysBetween(l.received_on, t)} ngày</span></div>`;
  }).join("") : `<p class="list-row text-slate-400">Không có lô hoa tươi nào tồn quá ${days} ngày.</p>`;
};

/* ---------------- NGUYÊN LIỆU ---------------- */
RENDER.materials = function () {
  const cats = categoriesOfMaterials();
  $("matCategory").innerHTML = categoryFilterOptions(cats, ui.matCat);
  const counts = {};
  S.materials.filter((m) => m.active).forEach((m) => { counts[m.category] = (counts[m.category] || 0) + 1; });
  $("matCategoryChips").innerHTML = [`<button type="button" class="chip" data-action="mat-cat" data-cat="" aria-pressed="${!ui.matCat}">Tất cả (${S.materials.filter((m) => m.active).length})</button>`]
    .concat(cats.filter((c) => counts[c]).map((c) => `<button type="button" class="chip" data-action="mat-cat" data-cat="${esc(c)}" aria-pressed="${ui.matCat === c}"><i class="fa-solid ${catIcon(c)}" aria-hidden="true"></i>${esc(c)} (${counts[c]})</button>`)).join("");

  const q = $("matSearch").value.trim().toLowerCase();
  const showInactive = $("matShowInactive").checked;
  const rows = S.materials.filter((m) => (showInactive || m.active) && (!ui.matCat || m.category === ui.matCat)
    && (!q || `${m.code} ${m.name} ${m.variant} ${m.supplier} ${m.category}`.toLowerCase().includes(q)));
  $("matTable").innerHTML = rows.length ? rows.map((m) => {
    const s = stockOf(m.id);
    const low = m.active && s.qty <= m.min_stock;
    return `<tr class="${m.active ? "" : "opacity-50"}">
      <td class="font-bold text-slate-500 whitespace-nowrap">${esc(m.code)}</td>
      <td><p class="font-bold text-slate-900">${esc(m.name)}</p>${m.variant ? `<p class="text-[11px] text-pink-700 font-semibold">${esc(m.variant)}</p>` : ""}${m.supplier ? `<p class="text-[11px] text-slate-400">${esc(m.supplier)}</p>` : ""}</td>
      <td><span class="badge bg-slate-50 text-slate-600 border-slate-200"><i class="fa-solid ${catIcon(m.category)}" aria-hidden="true"></i>${esc(m.category)}</span></td>
      <td class="whitespace-nowrap">1 ${esc(m.purchase_unit)} = ${fmtQty(m.conversion)} ${esc(m.use_unit)}</td>
      <td class="num whitespace-nowrap">${fmtVND(m.purchase_price)}<span class="text-slate-400">/${esc(m.purchase_unit)}</span></td>
      <td class="num whitespace-nowrap font-bold text-emerald-700">${fmtVND(unitCostOf(m.id))}<span class="text-slate-400 font-normal">/${esc(m.use_unit)}</span></td>
      <td class="num whitespace-nowrap font-black ${low ? "text-rose-600" : "text-slate-900"}">${fmtQty(s.qty)} ${esc(m.use_unit)}${low ? '<p class="text-[10px] font-bold">Sắp hết</p>' : ""}</td>
      <td class="num">${fmtVND(s.value)}</td>
      <td class="text-center whitespace-nowrap">
        <button type="button" data-action="receive-open" data-id="${m.id}" class="btn-soft-emerald btn-sm" ${m.active ? "" : "disabled"}>Nhập</button>
        <button type="button" data-action="issue-open" data-id="${m.id}" class="btn-ghost btn-sm" ${s.qty > 0 ? "" : "disabled"}>Xuất</button>
        <button type="button" data-action="material-edit" data-id="${m.id}" class="btn-ghost btn-sm" aria-label="Sửa ${esc(m.name)}"><i class="fa-solid fa-pen" aria-hidden="true"></i></button>
      </td></tr>`;
  }).join("") : `<tr><td colspan="9"><div class="empty m-2">${S.materials.length ? "Không có nguyên liệu khớp bộ lọc." : "Chưa có nguyên liệu. Bấm <strong>“Thêm nguyên liệu”</strong> để tạo danh mục: hoa tươi, giấy gói, ruy băng, giỏ, kệ…"}</div></td></tr>`;
};

function fillDatalists() {
  $("catList").innerHTML = categoriesOfMaterials().map((c) => `<option value="${esc(c)}">`).join("");
  $("unitList").innerHTML = uniq([...UNITS, ...S.materials.flatMap((m) => [m.purchase_unit, m.use_unit])]).map((u) => `<option value="${esc(u)}">`).join("");
  $("supplierList").innerHTML = uniq([...S.materials.map((m) => m.supplier), ...S.lots.map((l) => l.supplier)]).map((u) => `<option value="${esc(u)}">`).join("");
}

function openMaterial(id) {
  fillDatalists();
  const m = id ? materialById(id) : null;
  $("mat_id").value = m?.id || "";
  $("materialTitle").textContent = m ? `Sửa ${m.code}` : "Thêm nguyên liệu";
  const preset = presetFor(ui.matCat) || MATERIAL_PRESETS[0];
  $("mat_category").value = m?.category || ui.matCat || preset.name;
  $("mat_name").value = m?.name || "";
  $("mat_variant").value = m?.variant || "";
  $("mat_supplier").value = m?.supplier || "";
  $("mat_purchase_unit").value = m?.purchase_unit || preset.buy;
  $("mat_use_unit").value = m?.use_unit || preset.use;
  $("mat_conversion").value = m?.conversion ?? preset.conv;
  $("mat_purchase_price").value = m ? m.purchase_price : "";
  $("mat_min_stock").value = m ? m.min_stock : "";
  $("mat_note").value = m?.note || "";
  $("mat_inactive").checked = m ? !m.active : false;
  $("mat_active_box").hidden = !m;
  $("mat_delete_btn").hidden = !m;
  $("mat_opening_box").hidden = !!m;
  $("mat_opening").value = "";
  updateMaterialPreview();
  openModal("materialDialog");
  $(m ? "mat_name" : "mat_category").focus();
}

function updateMaterialPreview() {
  const bu = $("mat_purchase_unit").value.trim() || "đơn vị mua";
  const uu = $("mat_use_unit").value.trim() || "đơn vị dùng";
  const conv = num($("mat_conversion").value, 0);
  const price = num($("mat_purchase_price").value);
  $("mat_conversion_label").textContent = `1 ${bu} = ? ${uu}`;
  $("mat_min_label").textContent = `Tồn tối thiểu (${uu})`;
  $("mat_opening_label").textContent = `Tồn hiện có khi tạo (${bu}) – không bắt buộc`;
  $("mat_preview").textContent = conv > 0
    ? `1 ${bu} = ${fmtQty(conv)} ${uu}${price > 0 ? ` → giá vốn 1 ${uu} = ${fmtVND(price / conv)}` : ""}`
    : "Nhập số quy đổi lớn hơn 0.";
}

function onMaterialCategoryChange() {
  if ($("mat_id").value) return;
  const p = presetFor($("mat_category").value);
  if (!p) return;
  $("mat_purchase_unit").value = p.buy;
  $("mat_use_unit").value = p.use;
  $("mat_conversion").value = p.conv;
  updateMaterialPreview();
}

async function saveMaterial(e) {
  e.preventDefault();
  const id = $("mat_id").value;
  const row = {
    category: $("mat_category").value.trim(),
    name: $("mat_name").value.trim(),
    variant: $("mat_variant").value.trim(),
    supplier: $("mat_supplier").value.trim(),
    purchase_unit: $("mat_purchase_unit").value.trim(),
    use_unit: $("mat_use_unit").value.trim(),
    conversion: num($("mat_conversion").value, 0),
    purchase_price: Math.max(0, num($("mat_purchase_price").value)),
    min_stock: Math.max(0, num($("mat_min_stock").value)),
    note: $("mat_note").value.trim(),
    updated_at: new Date().toISOString(),
  };
  if (!row.category || !row.name || !row.purchase_unit || !row.use_unit) return toast("Vui lòng nhập nhóm, tên và đơn vị.", "error");
  if (row.conversion <= 0) return toast("Số quy đổi phải lớn hơn 0.", "error");
  const dup = S.materials.find((m) => m.id !== Number(id) && m.name.toLowerCase() === row.name.toLowerCase() && m.variant.toLowerCase() === row.variant.toLowerCase());
  if (dup && !(await ask({ title: "Có thể bị trùng", message: `Đã có ${dup.code} – ${matLabel(dup)}. Vẫn lưu thêm?`, okText: "Vẫn lưu" }))) return;
  const opening = num($("mat_opening").value);
  await withBusy(e.submitter, async () => {
    try {
      if (id) {
        const current = materialById(id);
        if (current && current.conversion !== row.conversion && S.lots.some((l) => l.material_id === current.id)) {
          if (!(await ask({ title: "Đổi số quy đổi?", message: "Nguyên liệu đang có tồn kho. Số quy đổi mới chỉ áp dụng cho các lần nhập sau; tồn hiện tại giữ nguyên theo đơn vị dùng.", okText: "Đồng ý" }))) return;
        }
        await db.update("kf_materials", id, { ...row, active: !$("mat_inactive").checked });
        toast("Đã cập nhật nguyên liệu.");
      } else {
        const [created] = await db.insert("kf_materials", row);
        if (opening > 0) {
          await db.rpc("kf_receive", { p_material: created.id, p_purchase_qty: opening, p_purchase_price: row.purchase_price, p_date: today(), p_supplier: row.supplier, p_note: "Tồn đầu kỳ", p_pay: false, p_source: "opening" });
        }
        toast(`Đã thêm ${created.code} – ${row.name}${opening > 0 ? ` (tồn đầu ${fmtQty(opening)} ${row.purchase_unit})` : ""}.`);
      }
      closeModal("materialDialog");
      await reload("materials", "lots");
    } catch (err) { showError(err); }
  });
}

async function deleteMaterial() {
  const m = materialById($("mat_id").value);
  if (!m) return;
  if (!(await ask({ title: `Xóa ${m.code}?`, message: `${matLabel(m)}\nChỉ xóa được nguyên liệu chưa từng nhập/xuất. Nếu đã có lịch sử, hãy tick “Ngừng sử dụng”.`, okText: "Xóa", danger: true }))) return;
  try {
    await db.remove("kf_materials", m.id);
    closeModal("materialDialog");
    toast(`Đã xóa ${m.code}.`);
    await reload("materials");
  } catch (err) { showError(err); }
}

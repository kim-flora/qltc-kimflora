/* =====================================================================
 * CHO THUÊ XE – danh sách xe, hợp đồng thuê, thu tiền, chi phí xe, báo cáo tháng
 * (tách riêng khỏi sổ thu chi của cửa hàng hoa)
 * ===================================================================== */

const RENTAL_STATUSES = ["Đặt trước", "Đang thuê", "Đã trả xe", "Hủy"];
const RENTAL_STATUS_STYLE = {
  "Đặt trước": "bg-indigo-50 text-indigo-700 border-indigo-200",
  "Đang thuê": "bg-blue-50 text-blue-700 border-blue-200",
  "Đã trả xe": "bg-emerald-50 text-emerald-700 border-emerald-200",
  "Hủy": "bg-slate-100 text-slate-500 border-slate-200",
};
const VEHICLE_KINDS = ["Ô tô", "Xe máy", "Xe tải", "Xe khách", "Khác"];
const VEHICLE_COST_CATEGORIES = ["Bảo dưỡng", "Sửa chữa", "Thay lốp / phụ tùng", "Bảo hiểm", "Đăng kiểm", "Phí đường bộ", "Rửa xe / vệ sinh", "Xăng dầu", "Gửi xe", "Trả góp / lãi vay", "Phạt nguội", "Khác"];
const PAY_METHODS = ["Tiền mặt", "Chuyển khoản"];
const DEFAULT_RENTAL_TERMS = [
  "Bên B nhận xe đúng hiện trạng đã kiểm tra, có trách nhiệm giữ gìn, sử dụng xe đúng mục đích và tuân thủ Luật Giao thông đường bộ.",
  "Bên B chịu trách nhiệm toàn bộ các khoản phạt vi phạm giao thông (kể cả phạt nguội) phát sinh trong thời gian thuê.",
  "Bên B không được cho thuê lại, cầm cố, thế chấp xe hoặc dùng xe vào việc trái pháp luật.",
  "Trả xe trễ hạn sẽ tính thêm tiền theo giá thuê ngày; xe hư hỏng, mất mát do lỗi Bên B thì Bên B bồi thường theo chi phí sửa chữa thực tế.",
  "Tiền cọc và giấy tờ thế chấp được hoàn trả khi Bên B trả xe đúng hạn, đủ giấy tờ và không phát sinh hư hỏng, phạt.",
  "Hai bên cam kết thực hiện đúng hợp đồng; tranh chấp được giải quyết bằng thương lượng, nếu không thành sẽ đưa ra cơ quan có thẩm quyền.",
].join("\n");

const vehicleById = (id) => S.vehicles.find((v) => v.id === Number(id));
const rentalById = (id) => S.rentals.find((r) => r.id === Number(id));
const vehicleLabel = (v) => (v ? `${v.plate}${v.name ? " · " + v.name : ""}` : "—");
const rentalDebt = (r) => (r.status === "Hủy" ? 0 : Math.max(0, round(r.total - r.paid, 2)));
/** Số ngày thuê (đêm): tối thiểu 1. */
const rentalDays = (r) => Math.max(1, daysBetween(r.start_date, r.end_date));
const isOverdue = (r) => r.status === "Đang thuê" && r.end_date < today();
const isDueSoon = (r) => r.status === "Đang thuê" && r.end_date >= today() && daysBetween(today(), r.end_date) <= 1;
const isStartingSoon = (r) => r.status === "Đặt trước" && daysBetween(today(), r.start_date) <= 1;
/** Hợp đồng cần chú ý: quá hạn trả, sắp đến hạn trả, sắp giao xe. */
const rentalAlert = (r) => isOverdue(r) || isDueSoon(r) || isStartingSoon(r);
function rentalStatusBadge(r) {
  if (isOverdue(r)) return `<span class="badge bg-rose-50 text-rose-700 border-rose-200">Quá hạn ${daysBetween(r.end_date, today())} ngày</span>`;
  return `<span class="badge ${RENTAL_STATUS_STYLE[r.status] || ""}">${esc(r.status)}</span>`;
}
/** Hợp đồng đang giữ xe hôm nay (đang thuê). */
const currentRentalOf = (vid) => S.rentals.find((r) => r.vehicle_id === Number(vid) && r.status === "Đang thuê");
const nextBookingOf = (vid) => S.rentals.filter((r) => r.vehicle_id === Number(vid) && r.status === "Đặt trước").sort((a, b) => a.start_date.localeCompare(b.start_date))[0];

/** Phần doanh thu & số ngày của hợp đồng rơi vào tháng (phân bổ đều theo ngày thuê). */
function rentalInMonth(r, month) {
  if (r.status === "Hủy") return { days: 0, revenue: 0 };
  const { from, to } = monthRange(month);
  const total = rentalDays(r);
  const end = r.end_date > r.start_date ? r.end_date : iso(new Date(parseDate(r.start_date).getTime() + 86400000));
  const nextMonth = iso(new Date(parseDate(to).getTime() + 86400000));
  const a = r.start_date > from ? r.start_date : from;
  const b = end < nextMonth ? end : nextMonth;
  const days = Math.max(0, daysBetween(a, b));
  return { days, revenue: total ? (r.total * days) / total : 0 };
}

/* ---------------- HỢP ĐỒNG ---------------- */
RENDER.rentals = function () {
  if ($("rentStatusFilter").options.length === 0) {
    $("rentStatusFilter").innerHTML = `<option value="">Tất cả trạng thái</option><option value="open">Chưa kết thúc (đặt trước + đang thuê)</option><option value="alert">Cần chú ý (quá hạn / sắp trả)</option><option value="debt">Còn nợ tiền</option>` + RENTAL_STATUSES.map((s) => `<option>${s}</option>`).join("");
    $("rentStatusFilter").value = "open";
  }
  const activeVehicles = S.vehicles.filter((v) => v.status !== "Ngừng cho thuê");
  const renting = S.rentals.filter((r) => r.status === "Đang thuê");
  const overdue = renting.filter(isOverdue);
  const debt = S.rentals.reduce((s, r) => s + rentalDebt(r), 0);
  const depositHeld = S.rentals.filter((r) => r.status !== "Hủy" && r.deposit > 0 && !r.deposit_returned).reduce((s, r) => s + r.deposit, 0);
  $("rentStats").innerHTML = [
    statCard("Xe đang cho thuê", `${renting.length}<span class="text-sm text-slate-400 font-bold"> / ${activeVehicles.length} xe</span>`, "text-blue-700", `${S.rentals.filter((r) => r.status === "Đặt trước").length} hợp đồng đặt trước`),
    statCard("Quá hạn trả xe", String(overdue.length), overdue.length ? "text-rose-600" : "text-slate-900", `${renting.filter(isDueSoon).length} xe trả hôm nay / mai`),
    statCard("Khách còn nợ", fmtVND(debt), debt ? "text-sky-700" : "text-slate-900", `${S.rentals.filter((r) => rentalDebt(r) > 0).length} hợp đồng`),
    statCard("Tiền cọc đang giữ", fmtVND(depositHeld), "text-amber-700", "chưa hoàn cho khách"),
  ].join("");

  const q = $("rentSearch").value.trim().toLowerCase();
  const st = $("rentStatusFilter").value;
  const month = $("rentMonth").value;
  const rows = S.rentals.filter((r) => {
    if (st === "open" && !["Đặt trước", "Đang thuê"].includes(r.status)) return false;
    if (st === "alert" && !rentalAlert(r)) return false;
    if (st === "debt" && !(rentalDebt(r) > 0)) return false;
    if (RENTAL_STATUSES.includes(st) && r.status !== st) return false;
    if (month && !(r.start_date.slice(0, 7) <= month && r.end_date.slice(0, 7) >= month)) return false;
    if (q) {
      const v = vehicleById(r.vehicle_id);
      const hay = [r.code, r.customer_name, r.customer_phone, r.customer_id_no, v?.plate, v?.name].join(" ").toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  }).sort((a, b) => (rentalAlert(b) - rentalAlert(a)) || b.start_date.localeCompare(a.start_date) || b.id - a.id);

  $("rentTable").innerHTML = rows.length ? rows.map((r) => {
    const v = vehicleById(r.vehicle_id);
    const d = rentalDebt(r);
    const actions = [];
    if (r.status === "Đặt trước") actions.push(`<button type="button" data-action="rental-start" data-id="${r.id}" class="btn-soft-sky btn-sm" title="Giao xe cho khách"><i class="fa-solid fa-key" aria-hidden="true"></i> Giao xe</button>`);
    if (r.status === "Đang thuê") actions.push(`<button type="button" data-action="rental-return" data-id="${r.id}" class="btn-soft-emerald btn-sm" title="Nhận lại xe"><i class="fa-solid fa-flag-checkered" aria-hidden="true"></i> Trả xe</button>`);
    if (d > 0) actions.push(`<button type="button" data-action="rental-pay" data-id="${r.id}" class="btn-soft-indigo btn-sm"><i class="fa-solid fa-hand-holding-dollar" aria-hidden="true"></i> Thu</button>`);
    actions.push(`<button type="button" data-action="rental-print" data-id="${r.id}" class="btn-ghost btn-sm" title="In hợp đồng" aria-label="In hợp đồng"><i class="fa-solid fa-print" aria-hidden="true"></i></button>`);
    actions.push(`<button type="button" data-action="rental-edit" data-id="${r.id}" class="btn-ghost btn-sm" title="Xem / sửa" aria-label="Xem / sửa hợp đồng"><i class="fa-solid fa-pen" aria-hidden="true"></i></button>`);
    return `<tr class="${r.status === "Hủy" ? "opacity-60" : ""}">
      <td class="whitespace-nowrap"><p class="font-bold text-blue-700">${esc(r.code)}</p><p class="text-[10px] text-slate-400">ký ${esc(fmtDate(r.contract_date))}</p></td>
      <td><p class="font-bold whitespace-nowrap">${esc(v?.plate || "—")}</p><p class="text-[10px] text-slate-500">${esc(v?.name || "")}</p></td>
      <td><p class="font-bold">${esc(r.customer_name)}</p><p class="text-[10px] text-slate-500">${esc(r.customer_phone)}</p></td>
      <td class="whitespace-nowrap"><p>${esc(fmtDate(r.start_date))} → ${esc(fmtDate(r.end_date))}</p><p class="text-[10px] text-slate-500">${fmtQty(r.qty)} ${esc(r.price_unit)} × ${fmtVND(r.unit_price)}</p></td>
      <td class="num font-bold">${fmtVND(r.total)}</td>
      <td class="num text-emerald-700">${fmtVND(r.paid)}</td>
      <td class="num font-bold ${d > 0 ? "text-sky-700" : "text-slate-300"}">${d > 0 ? fmtVND(d) : "–"}</td>
      <td class="num">${r.deposit ? `${fmtVND(r.deposit)}<p class="text-[10px] ${r.deposit_returned ? "text-emerald-600" : "text-amber-600"}">${r.deposit_returned ? "đã hoàn" : "đang giữ"}</p>` : '<span class="text-slate-300">–</span>'}</td>
      <td class="text-center">${rentalStatusBadge(r)}</td>
      <td><div class="flex flex-wrap gap-1 justify-end">${actions.join("")}</div></td>
    </tr>`;
  }).join("") : `<tr><td colspan="10" class="text-center text-slate-400 py-8">${S.vehicles.length ? "Không có hợp đồng phù hợp." : "Chưa có xe nào. Vào “Danh sách xe” để thêm xe trước."}</td></tr>`;
};

function vehicleOptions(selected) {
  return `<option value="">— Chọn xe —</option>` + S.vehicles
    .filter((v) => v.status !== "Ngừng cho thuê" || v.id === Number(selected))
    .map((v) => {
      const cur = currentRentalOf(v.id);
      const tag = cur ? ` — đang thuê đến ${fmtDate(cur.end_date)}` : v.status !== "Sẵn sàng" ? ` — ${v.status}` : "";
      return `<option value="${v.id}" ${v.id === Number(selected) ? "selected" : ""}>${esc(vehicleLabel(v))}${esc(tag)}</option>`;
    }).join("");
}

function openRental(id = null, preset = {}) {
  if (!id && !S.vehicles.length) { toast("Hãy thêm xe ở trang “Danh sách xe” trước.", "info"); go("vehicles"); return; }
  const r = id ? rentalById(id) : null;
  const t = today();
  const v = {
    id: "", contract_date: t, vehicle_id: preset.vehicle_id || "", customer_name: "", customer_phone: "", customer_id_no: "", customer_license: "",
    customer_address: "", start_date: t, end_date: iso(new Date(parseDate(t).getTime() + 86400000)), start_time: "", end_time: "",
    price_unit: "ngày", unit_price: "", qty: 1, extra_fee: 0, discount: 0, deposit: 0, collateral: "", deposit_returned: false,
    km_start: "", km_end: "", status: "Đang thuê", note: "", ...(r || {}),
  };
  $("rentalTitle").textContent = r ? `Hợp đồng ${r.code}` : "Lập hợp đồng thuê xe";
  $("rent_id").value = r ? r.id : "";
  $("rent_vehicle_id").innerHTML = vehicleOptions(v.vehicle_id);
  $("rent_status").innerHTML = RENTAL_STATUSES.map((s) => `<option ${s === v.status ? "selected" : ""}>${s}</option>`).join("");
  for (const k of ["contract_date", "customer_name", "customer_phone", "customer_id_no", "customer_license", "customer_address", "start_date", "end_date",
    "start_time", "end_time", "price_unit", "unit_price", "qty", "extra_fee", "discount", "deposit", "collateral", "km_start", "km_end", "note"]) {
    $(`rent_${k}`).value = v[k] ?? "";
  }
  $("rent_deposit_returned").checked = !!v.deposit_returned;
  $("rent_initial_box").hidden = !!r;
  $("rent_initial_paid").value = "";
  $("rent_delete_btn").hidden = !r;
  $("rentCustomerList").innerHTML = uniq(S.rentals.map((x) => x.customer_name)).map((n) => `<option value="${esc(n)}">`).join("");
  if (!r && v.vehicle_id) applyVehiclePrice();
  renderRentalPayments(r);
  updateRentalForm();
  openModal("rentalDialog");
  (r ? $("rent_customer_name") : v.vehicle_id ? $("rent_customer_name") : $("rent_vehicle_id")).focus();
}

function applyVehiclePrice() {
  const v = vehicleById($("rent_vehicle_id").value);
  if (!v) return;
  const price = $("rent_price_unit").value === "tháng" ? v.monthly_price : v.daily_price;
  if (price > 0) $("rent_unit_price").value = price;
}
/** Gợi ý số lượng theo ngày bắt đầu – kết thúc. */
function suggestRentalQty() {
  const s = $("rent_start_date").value, e = $("rent_end_date").value;
  if (!s || !e || e < s) return;
  const days = Math.max(1, daysBetween(s, e));
  $("rent_qty").value = $("rent_price_unit").value === "tháng" ? round(days / 30, 2) : days;
}
function updateRentalForm() {
  const qty = num($("rent_qty").value), price = num($("rent_unit_price").value);
  const extra = num($("rent_extra_fee").value), disc = num($("rent_discount").value);
  const total = Math.round(qty * price + extra - disc);
  const id = $("rent_id").value;
  const paid = id ? rentalById(id)?.paid || 0 : num($("rent_initial_paid").value);
  const s = $("rent_start_date").value, e = $("rent_end_date").value;
  const days = s && e && e >= s ? Math.max(1, daysBetween(s, e)) : 0;
  const line = (l, v, cls = "") => `<div class="flex justify-between gap-2"><span class="text-slate-500">${l}</span><span class="tabular-nums font-bold ${cls}">${v}</span></div>`;
  $("rent_totals").innerHTML = line("Thời gian thuê", days ? `${days} ngày` : "—")
    + line(`Tiền thuê (${fmtQty(qty)} ${esc($("rent_price_unit").value)} × ${fmtVND(price)})`, fmtVND(qty * price))
    + (extra ? line("(+) Phụ phí", fmtVND(extra)) : "") + (disc ? line("(−) Giảm giá", `(${fmtVND(disc)})`, "text-rose-600") : "")
    + `<div class="flex justify-between gap-2 border-t border-slate-200 pt-1.5 text-sm"><span class="font-black">TỔNG TIỀN THUÊ</span><span class="tabular-nums font-black text-blue-700">${fmtVND(total)}</span></div>`
    + line(id ? "Đã thu" : "Thu ngay khi ký", fmtVND(paid), "text-emerald-700")
    + line("Còn phải thu", fmtVND(Math.max(0, total - paid)), total - paid > 0 ? "text-sky-700" : "text-slate-400")
    + (num($("rent_deposit").value) ? line("Tiền cọc (hoàn lại khi trả xe, không tính doanh thu)", fmtVND(num($("rent_deposit").value)), "text-amber-700") : "");
  $("rent_totals").dataset.total = total;
  // cảnh báo trùng lịch
  const vid = Number($("rent_vehicle_id").value);
  const clash = vid && s && e && e >= s ? S.rentals.find((r) => r.vehicle_id === vid && r.status !== "Hủy" && r.id !== Number(id)
    && r.start_date < (e > s ? e : iso(new Date(parseDate(s).getTime() + 86400000)))
    && (r.end_date > r.start_date ? r.end_date : iso(new Date(parseDate(r.start_date).getTime() + 86400000))) > s) : null;
  $("rent_warning").hidden = !clash;
  $("rent_warning").textContent = clash ? `⚠️ Xe này đã có hợp đồng ${clash.code} (${clash.customer_name}) từ ${fmtDate(clash.start_date)} đến ${fmtDate(clash.end_date)} – trùng thời gian.` : "";
}

function renderRentalPayments(r) {
  const box = $("rent_payments");
  if (!r) { box.hidden = true; box.innerHTML = ""; return; }
  box.hidden = false;
  box.innerHTML = `<div class="flex items-center justify-between mb-1.5"><p class="text-xs font-black text-slate-700 uppercase">Lịch sử thu tiền</p>
      ${r.status !== "Hủy" ? `<button type="button" data-action="rental-pay" data-id="${r.id}" class="btn-soft-indigo btn-sm"><i class="fa-solid fa-plus" aria-hidden="true"></i> Thu tiền</button>` : ""}</div>`
    + (r.payments.length ? `<div class="rounded-xl border border-slate-200 divide-y divide-slate-100">${r.payments.map((p) => `<div class="flex items-center justify-between gap-2 px-3 py-2 text-xs">
        <span>${esc(fmtDate(p.pay_date))} · ${esc(p.method)}${p.note ? ` · <span class="text-slate-500">${esc(p.note)}</span>` : ""}</span>
        <span class="flex items-center gap-1"><strong class="text-emerald-700 tabular-nums">${fmtVND(p.amount)}</strong><button type="button" data-action="rental-pay-delete" data-id="${p.id}" class="btn-icon" aria-label="Xóa khoản thu"><i class="fa-solid fa-trash" aria-hidden="true"></i></button></span></div>`).join("")}</div>`
      : '<p class="text-xs text-slate-400">Chưa thu tiền.</p>');
}

function readRentalForm() {
  const g = (k) => $(`rent_${k}`).value.trim();
  const intOrNull = (k) => (g(k) === "" ? null : Math.round(num(g(k))));
  return {
    contract_date: g("contract_date") || today(), vehicle_id: Number(g("vehicle_id")) || null,
    customer_name: g("customer_name"), customer_phone: g("customer_phone"), customer_id_no: g("customer_id_no"), customer_license: g("customer_license"),
    customer_address: g("customer_address"), start_date: g("start_date"), end_date: g("end_date"), start_time: g("start_time"), end_time: g("end_time"),
    price_unit: g("price_unit"), unit_price: num(g("unit_price")), qty: num(g("qty")), extra_fee: num(g("extra_fee")), discount: num(g("discount")),
    deposit: num(g("deposit")), collateral: g("collateral"), deposit_returned: $("rent_deposit_returned").checked,
    km_start: intOrNull("km_start"), km_end: intOrNull("km_end"), status: g("status"), note: g("note"),
  };
}

async function saveRental(e) {
  e.preventDefault();
  const id = $("rent_id").value;
  const row = readRentalForm();
  if (!row.vehicle_id) { $("rent_vehicle_id").focus(); return toast("Chọn xe cho thuê.", "error"); }
  if (!row.customer_name) { $("rent_customer_name").focus(); return toast("Nhập tên khách thuê.", "error"); }
  if (!row.start_date || !row.end_date) return toast("Nhập ngày nhận và ngày trả xe.", "error");
  if (row.end_date < row.start_date) { $("rent_end_date").focus(); return toast("Ngày trả xe phải sau ngày nhận xe.", "error"); }
  if (row.qty <= 0) { $("rent_qty").focus(); return toast("Số ngày / tháng thuê phải lớn hơn 0.", "error"); }
  if (row.discount > row.qty * row.unit_price + row.extra_fee) return toast("Giảm giá lớn hơn tiền thuê.", "error");
  if (row.status === "Đã trả xe") row.returned_on = rentalById(id)?.returned_on || row.end_date;
  else row.returned_on = null;
  const initial = id ? 0 : num($("rent_initial_paid").value);
  const total = num($("rent_totals").dataset.total);
  if (initial > total) return toast("Số tiền thu ngay lớn hơn tổng tiền thuê.", "error");
  await withBusy(e.submitter, async () => {
    try {
      if (id) {
        await db.update("kf_rentals", id, row);
        toast("Đã lưu hợp đồng.");
      } else {
        const [created] = await db.insert("kf_rentals", row);
        if (initial > 0) await db.insert("kf_rental_payments", { rental_id: created.id, pay_date: row.contract_date, amount: initial, method: $("rent_initial_method").value, note: "Thu khi ký hợp đồng" });
        toast(`Đã lập hợp đồng ${created.code}.`);
      }
      closeModal("rentalDialog");
      await reload("rentals");
    } catch (err) { showError(err); }
  });
}

async function deleteRental() {
  const r = rentalById($("rent_id").value); if (!r) return;
  const ok = await ask({ title: `Xóa hợp đồng ${r.code}?`, message: `Khách ${r.customer_name} · ${fmtVND(r.total)}.\nCác khoản đã thu của hợp đồng cũng bị xóa. Nếu chỉ là khách không thuê nữa, nên đổi trạng thái thành “Hủy” để giữ lịch sử.`, okText: "Xóa hẳn", danger: true });
  if (!ok) return;
  try { await db.remove("kf_rentals", r.id); closeModal("rentalDialog"); toast("Đã xóa hợp đồng."); await reload("rentals"); } catch (err) { showError(err); }
}

async function startRental(id) {
  const r = rentalById(id); if (!r) return;
  const v = vehicleById(r.vehicle_id);
  const km = await ask({ title: `Giao xe ${v?.plate || ""} cho ${r.customer_name}`, message: "Nhập số km trên đồng hồ lúc giao xe (bỏ trống nếu không cần).", input: true, value: r.km_start ?? "", okText: "Đã giao xe" });
  if (km === null) return;
  const patch = { status: "Đang thuê" };
  if (String(km).trim() !== "") patch.km_start = Math.round(num(km));
  if (r.start_date > today()) {
    const days = r.end_date > r.start_date ? daysBetween(r.start_date, r.end_date) : 1;
    if (await ask({ title: "Giao xe sớm hơn lịch?", message: `Hợp đồng ghi nhận xe ngày ${fmtDate(r.start_date)}. Đổi ngày nhận thành hôm nay (giữ nguyên ${days} ngày thuê)?`, okText: "Đổi thành hôm nay" })) {
      patch.start_date = today();
      patch.end_date = iso(new Date(parseDate(today()).getTime() + days * 86400000));
    }
  }
  try { await db.update("kf_rentals", r.id, patch); toast("Đã chuyển sang “Đang thuê”."); await reload("rentals"); } catch (err) { showError(err); }
}

function openReturn(id) {
  const r = rentalById(id); if (!r) return;
  const v = vehicleById(r.vehicle_id);
  $("ret_id").value = r.id;
  $("returnTitle").textContent = `Nhận lại xe ${v?.plate || ""} – ${r.code}`;
  $("ret_date").value = today();
  $("ret_km").value = r.km_end ?? "";
  $("ret_extra").value = "";
  $("ret_extra_note").value = "";
  $("ret_recalc").checked = r.price_unit === "ngày" && today() !== r.end_date;
  $("ret_deposit_returned").checked = r.deposit > 0 && !r.deposit_returned;
  $("ret_deposit_box").hidden = !(r.deposit > 0) || r.deposit_returned;
  $("ret_deposit_text").textContent = r.deposit > 0 ? `Đã hoàn tiền cọc ${fmtVND(r.deposit)}${r.collateral ? " và trả giấy tờ: " + r.collateral : ""}` : "";
  updateReturnForm();
  openModal("returnDialog");
}
function returnPatch() {
  const r = rentalById($("ret_id").value);
  const date = $("ret_date").value || today();
  const patch = { status: "Đã trả xe", returned_on: date };
  const days = Math.max(1, daysBetween(r.start_date, date < r.start_date ? r.start_date : date));
  const recalc = $("ret_recalc").checked && r.price_unit === "ngày";
  if (recalc) { patch.end_date = date < r.start_date ? r.start_date : date; patch.qty = days; }
  const extra = num($("ret_extra").value);
  if (extra > 0) patch.extra_fee = r.extra_fee + extra;
  const extraNote = $("ret_extra_note").value.trim();
  if (extra > 0 || extraNote) patch.note = [r.note, `Trả xe ${fmtDate(date)}: ${extraNote || "phụ phí"}${extra ? " " + fmtVND(extra) : ""}`].filter(Boolean).join(" · ");
  if (String($("ret_km").value).trim() !== "") patch.km_end = Math.round(num($("ret_km").value));
  if ($("ret_deposit_returned").checked) patch.deposit_returned = true;
  const qty = patch.qty ?? r.qty;
  const total = Math.round(qty * r.unit_price + (patch.extra_fee ?? r.extra_fee) - r.discount);
  return { r, patch, total, days, recalc };
}
function updateReturnForm() {
  const { r, total, days, recalc } = returnPatch();
  const late = $("ret_date").value > r.end_date ? daysBetween(r.end_date, $("ret_date").value) : 0;
  $("ret_summary").innerHTML = `<p>Hợp đồng: ${fmtDate(r.start_date)} → ${fmtDate(r.end_date)} · ${fmtQty(r.qty)} ${esc(r.price_unit)} · tổng ${fmtVND(r.total)}</p>
    ${late ? `<p class="text-rose-600 font-bold">Trả trễ ${late} ngày so với hợp đồng.</p>` : ""}
    ${recalc ? `<p>Tính lại theo ngày trả thực tế: <strong>${days} ngày</strong></p>` : ""}
    <p class="text-sm pt-1">Tổng tiền sau khi trả xe: <strong class="text-blue-700">${fmtVND(total)}</strong> · đã thu ${fmtVND(r.paid)} · <strong class="${total - r.paid > 0 ? "text-sky-700" : "text-emerald-700"}">${total - r.paid > 0 ? "còn phải thu " + fmtVND(total - r.paid) : total - r.paid < 0 ? "thu dư " + fmtVND(r.paid - total) : "đã đủ"}</strong></p>`;
}
async function submitReturn(e) {
  e.preventDefault();
  const { r, patch, total } = returnPatch();
  if (total < 0) return toast("Tổng tiền âm – kiểm tra lại giảm giá.", "error");
  await withBusy(e.submitter, async () => {
    try {
      await db.update("kf_rentals", r.id, patch);
      closeModal("returnDialog");
      toast("Đã nhận lại xe.");
      await reload("rentals");
      const after = rentalById(r.id);
      if (after && rentalDebt(after) > 0) openRentalPay(after.id);
    } catch (err) { showError(err); }
  });
}

function openRentalPay(id) {
  const r = rentalById(id); if (!r) return;
  $("rpay_id").value = r.id;
  $("rentPayTitle").textContent = `Thu tiền ${r.code} – ${r.customer_name}`;
  $("rpay_date").value = today();
  $("rpay_amount").value = rentalDebt(r) || "";
  $("rpay_method").value = "Tiền mặt";
  $("rpay_note").value = "";
  $("rpay_info").textContent = `Tổng ${fmtVND(r.total)} · đã thu ${fmtVND(r.paid)} · còn ${fmtVND(rentalDebt(r))}`;
  openModal("rentPayDialog");
  $("rpay_amount").select();
}
async function submitRentalPay(e) {
  e.preventDefault();
  const r = rentalById($("rpay_id").value); if (!r) return;
  const amount = num($("rpay_amount").value);
  if (amount <= 0) { $("rpay_amount").focus(); return toast("Số tiền phải lớn hơn 0.", "error"); }
  if (amount > rentalDebt(r) + 0.5 && !(await ask({ title: "Thu nhiều hơn số còn nợ?", message: `Còn phải thu ${fmtVND(rentalDebt(r))}, bạn đang ghi ${fmtVND(amount)}. Tiền cọc nên ghi ở ô “Tiền cọc” của hợp đồng. Vẫn ghi?`, okText: "Vẫn ghi" }))) return;
  await withBusy(e.submitter, async () => {
    try {
      await db.insert("kf_rental_payments", { rental_id: r.id, pay_date: $("rpay_date").value || today(), amount, method: $("rpay_method").value, note: $("rpay_note").value.trim() });
      closeModal("rentPayDialog");
      toast(`Đã thu ${fmtVND(amount)}.`);
      await reload("rentals");
      if ($("rentalDialog").open && Number($("rent_id").value) === r.id) { renderRentalPayments(rentalById(r.id)); updateRentalForm(); }
    } catch (err) { showError(err); }
  });
}
async function deleteRentalPayment(pid) {
  const r = S.rentals.find((x) => x.payments.some((p) => p.id === Number(pid)));
  const p = r?.payments.find((x) => x.id === Number(pid)); if (!p) return;
  if (!(await ask({ title: "Xóa khoản thu?", message: `${fmtDate(p.pay_date)} · ${fmtVND(p.amount)} (${r.code})`, okText: "Xóa", danger: true }))) return;
  try {
    await db.remove("kf_rental_payments", p.id); toast("Đã xóa khoản thu."); await reload("rentals");
    if ($("rentalDialog").open) { renderRentalPayments(rentalById(r.id)); updateRentalForm(); }
  } catch (err) { showError(err); }
}

/* ---------- in hợp đồng (A4) ---------- */
function printRental(id) {
  const r = rentalById(id); if (!r) return;
  const v = vehicleById(r.vehicle_id) || {};
  const st = S.settings;
  const d = parseDate(r.contract_date);
  const terms = String(st.rentalTerms || DEFAULT_RENTAL_TERMS).split("\n").map((t) => t.trim()).filter(Boolean);
  const row = (l, val) => `<tr><td style="padding:2px 6px 2px 0;white-space:nowrap;vertical-align:top">${l}</td><td style="padding:2px 0;font-weight:600">${val || "………………………………"}</td></tr>`;
  const money = (n) => fmtVND(n);
  $("printReport").innerHTML = `<div style="font-family:'Times New Roman',serif;font-size:13px;line-height:1.5;color:#000;max-width:190mm;margin:0 auto">
    <p style="text-align:center;font-weight:700">CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM<br><span style="text-decoration:underline">Độc lập – Tự do – Hạnh phúc</span></p>
    <h1 style="text-align:center;font-size:18px;font-weight:700;margin:14px 0 2px">HỢP ĐỒNG THUÊ XE</h1>
    <p style="text-align:center;margin-bottom:10px">Số: ${esc(r.code)}</p>
    <p>Hôm nay, ngày ${d.getDate()} tháng ${d.getMonth() + 1} năm ${d.getFullYear()}, chúng tôi gồm:</p>
    <p style="font-weight:700;margin-top:6px">BÊN CHO THUÊ (BÊN A): ${esc(st.shopName)}</p>
    <table>${row("Đại diện:", esc(st.ownerName))}${row("Địa chỉ:", esc(st.address))}${row("Điện thoại:", esc(st.phone))}${st.taxCode ? row("Mã số thuế:", esc(st.taxCode)) : ""}</table>
    <p style="font-weight:700;margin-top:6px">BÊN THUÊ (BÊN B): ${esc(r.customer_name)}</p>
    <table>${row("CCCD/CMND:", esc(r.customer_id_no))}${row("Giấy phép lái xe:", esc(r.customer_license))}${row("Điện thoại:", esc(r.customer_phone))}${row("Địa chỉ:", esc(r.customer_address))}</table>
    <p style="margin-top:6px">Hai bên thống nhất ký hợp đồng thuê xe với các điều khoản sau:</p>
    <p style="font-weight:700;margin-top:6px">Điều 1. Xe cho thuê</p>
    <table>${row("Biển số:", esc(v.plate))}${row("Loại xe:", esc([v.kind, v.name, v.seats ? v.seats + " chỗ" : "", v.color, v.year].filter(Boolean).join(" · ")))}${row("Số km lúc giao:", r.km_start != null ? fmtQty(r.km_start) + " km" : "")}</table>
    <p style="font-weight:700;margin-top:6px">Điều 2. Thời gian thuê</p>
    <p>Từ ${esc(r.start_time ? r.start_time + " " : "")}ngày ${esc(fmtDate(r.start_date))} đến ${esc(r.end_time ? r.end_time + " " : "")}ngày ${esc(fmtDate(r.end_date))} (${rentalDays(r)} ngày).</p>
    <p style="font-weight:700;margin-top:6px">Điều 3. Giá thuê và thanh toán</p>
    <table>
      ${row("Đơn giá:", `${money(r.unit_price)} / ${esc(r.price_unit)} × ${fmtQty(r.qty)} ${esc(r.price_unit)} = ${money(r.qty * r.unit_price)}`)}
      ${r.extra_fee ? row("Phụ phí:", money(r.extra_fee)) : ""}${r.discount ? row("Giảm giá:", money(r.discount)) : ""}
      ${row("Tổng tiền thuê:", `<span style="font-size:14px">${money(r.total)}</span>`)}
      ${row("Đã thanh toán:", money(r.paid))}${row("Còn lại:", money(rentalDebt(r)))}
      ${row("Tiền đặt cọc:", r.deposit ? money(r.deposit) : "Không")}${r.collateral ? row("Giấy tờ / tài sản thế chấp:", esc(r.collateral)) : ""}
    </table>
    <p style="font-weight:700;margin-top:6px">Điều 4. Trách nhiệm của các bên</p>
    <ol style="padding-left:18px;list-style:decimal">${terms.map((t) => `<li>${esc(t)}</li>`).join("")}</ol>
    ${r.note ? `<p style="margin-top:6px"><strong>Ghi chú:</strong> ${esc(r.note)}</p>` : ""}
    <p style="margin-top:6px">Hợp đồng lập thành 02 bản, mỗi bên giữ 01 bản có giá trị như nhau.</p>
    <table style="width:100%;margin-top:18px;text-align:center"><tr>
      <td style="width:50%;font-weight:700">BÊN THUÊ (BÊN B)<br><span style="font-weight:400;font-style:italic">(ký, ghi rõ họ tên)</span><div style="height:80px"></div>${esc(r.customer_name)}</td>
      <td style="width:50%;font-weight:700">BÊN CHO THUÊ (BÊN A)<br><span style="font-weight:400;font-style:italic">(ký, ghi rõ họ tên)</span><div style="height:80px"></div>${esc(st.ownerName || "")}</td>
    </tr></table>
  </div>`;
  printNode("printing-report");
}

/* ---------------- DANH SÁCH XE ---------------- */
RENDER.vehicles = function () {
  if (!$("vcostMonth").value) $("vcostMonth").value = thisMonth();
  const month = $("vcostMonth").value;
  const showStopped = $("vehShowStopped").checked;
  const list = S.vehicles.filter((v) => showStopped || v.status !== "Ngừng cho thuê");
  $("vehGrid").innerHTML = list.length ? list.map((v) => {
    const cur = currentRentalOf(v.id), next = nextBookingOf(v.id);
    const rev = S.rentals.filter((r) => r.vehicle_id === v.id).reduce((s, r) => s + rentalInMonth(r, month).revenue, 0);
    const days = S.rentals.filter((r) => r.vehicle_id === v.id).reduce((s, r) => s + rentalInMonth(r, month).days, 0);
    const cost = S.vehicleCosts.filter((c) => c.vehicle_id === v.id && c.cost_date.slice(0, 7) === month).reduce((s, c) => s + c.amount, 0);
    const state = cur ? `<span class="badge ${isOverdue(cur) ? "bg-rose-50 text-rose-700 border-rose-200" : "bg-blue-50 text-blue-700 border-blue-200"}">${isOverdue(cur) ? "Quá hạn trả" : "Đang cho thuê"}</span>`
      : v.status === "Sẵn sàng" ? '<span class="badge bg-emerald-50 text-emerald-700 border-emerald-200">Xe trống</span>'
      : `<span class="badge bg-amber-50 text-amber-700 border-amber-200">${esc(v.status)}</span>`;
    return `<div class="card card-pad space-y-3 ${v.status === "Ngừng cho thuê" ? "opacity-60" : ""}">
      <div class="flex items-start justify-between gap-2">
        <div class="flex items-center gap-3 min-w-0">
          <div class="w-11 h-11 rounded-xl bg-gradient-to-br from-blue-600 to-emerald-500 text-white flex items-center justify-center text-lg flex-shrink-0"><i class="fa-solid ${v.kind === "Xe máy" ? "fa-motorcycle" : v.kind === "Xe tải" ? "fa-truck" : v.kind === "Xe khách" ? "fa-bus" : "fa-car-side"}" aria-hidden="true"></i></div>
          <div class="min-w-0"><p class="font-black text-slate-900 text-base">${esc(v.plate)}</p><p class="text-xs text-slate-500 truncate">${esc([v.name, v.seats ? v.seats + " chỗ" : "", v.color, v.year].filter(Boolean).join(" · ") || v.kind)}</p></div>
        </div>${state}
      </div>
      <div class="text-xs text-slate-600 min-h-[2.5rem]">${cur ? `<p><i class="fa-solid fa-user text-slate-400" aria-hidden="true"></i> <strong>${esc(cur.customer_name)}</strong> ${esc(cur.customer_phone)}</p><p>Đến ${esc(fmtDate(cur.end_date))} · ${esc(cur.code)}</p>`
        : next ? `<p><i class="fa-solid fa-calendar text-slate-400" aria-hidden="true"></i> Đặt trước: ${esc(next.customer_name)} từ ${esc(fmtDate(next.start_date))}</p>` : '<p class="text-slate-400">Chưa có lịch thuê sắp tới.</p>'}</div>
      <div class="grid grid-cols-3 gap-2 text-center text-[11px]">
        <div class="rounded-xl bg-slate-50 p-2"><p class="text-slate-400 font-bold">Giá ngày</p><p class="font-black tabular-nums">${v.daily_price ? fmtVND(v.daily_price) : "–"}</p></div>
        <div class="rounded-xl bg-slate-50 p-2"><p class="text-slate-400 font-bold">Giá tháng</p><p class="font-black tabular-nums">${v.monthly_price ? fmtVND(v.monthly_price) : "–"}</p></div>
        <div class="rounded-xl bg-slate-50 p-2"><p class="text-slate-400 font-bold">Thuê T${month.slice(5)}</p><p class="font-black">${days} ngày</p></div>
      </div>
      <div class="flex justify-between text-xs border-t border-slate-100 pt-2"><span>Doanh thu T${month.slice(5)}: <strong class="text-blue-700">${fmtVND(rev)}</strong></span><span>Chi phí: <strong class="text-rose-600">${fmtVND(cost)}</strong></span></div>
      <div class="flex flex-wrap gap-1.5">
        ${v.status !== "Ngừng cho thuê" ? `<button type="button" data-action="rental-new" data-vehicle="${v.id}" class="btn-primary btn-sm"><i class="fa-solid fa-file-signature" aria-hidden="true"></i> Lập hợp đồng</button>` : ""}
        <button type="button" data-action="vcost-new" data-vehicle="${v.id}" class="btn-soft-rose btn-sm"><i class="fa-solid fa-screwdriver-wrench" aria-hidden="true"></i> Ghi chi phí</button>
        <button type="button" data-action="vehicle-edit" data-id="${v.id}" class="btn-ghost btn-sm ml-auto"><i class="fa-solid fa-pen" aria-hidden="true"></i> Sửa</button>
      </div>
    </div>`;
  }).join("") : '<div class="empty md:col-span-2 2xl:col-span-3"><i class="fa-solid fa-car text-3xl text-slate-300 mb-2" aria-hidden="true"></i><p>Chưa có xe. Bấm <strong>Thêm xe</strong> để bắt đầu.</p></div>';

  const costs = S.vehicleCosts.filter((c) => c.cost_date.slice(0, 7) === month);
  $("vcostTable").innerHTML = costs.length ? costs.map((c) => `<tr>
    <td class="whitespace-nowrap">${esc(fmtDate(c.cost_date))}</td><td class="font-bold whitespace-nowrap">${esc(vehicleById(c.vehicle_id)?.plate || "—")}</td>
    <td><span class="badge bg-rose-50 text-rose-700 border-rose-200">${esc(c.category)}</span></td><td class="text-slate-600">${esc(c.note)}</td>
    <td class="num font-bold text-rose-600">${fmtVND(c.amount)}</td>
    <td class="text-center"><button type="button" data-action="vcost-delete" data-id="${c.id}" class="btn-icon" aria-label="Xóa chi phí"><i class="fa-solid fa-trash" aria-hidden="true"></i></button></td></tr>`).join("")
    : '<tr><td colspan="6" class="text-center text-slate-400 py-6">Chưa có chi phí xe trong tháng.</td></tr>';
  $("vcostTotal").textContent = fmtVND(costs.reduce((s, c) => s + c.amount, 0));
};

function openVehicle(id = null) {
  const v = id ? vehicleById(id) : null;
  const d = { plate: "", name: "", kind: "Ô tô", seats: "", color: "", year: "", daily_price: "", monthly_price: "", status: "Sẵn sàng", note: "", ...(v || {}) };
  $("vehicleTitle").textContent = v ? `Xe ${v.plate}` : "Thêm xe";
  $("veh_id").value = v ? v.id : "";
  $("veh_kind").innerHTML = uniq([...VEHICLE_KINDS, d.kind]).map((k) => `<option ${k === d.kind ? "selected" : ""}>${esc(k)}</option>`).join("");
  for (const k of ["plate", "name", "seats", "color", "year", "daily_price", "monthly_price", "status", "note"]) $(`veh_${k}`).value = d[k] ?? "";
  $("veh_delete_btn").hidden = !v;
  openModal("vehicleDialog");
  $("veh_plate").focus();
}
async function saveVehicle(e) {
  e.preventDefault();
  const id = $("veh_id").value;
  const g = (k) => $(`veh_${k}`).value.trim();
  const row = {
    plate: g("plate").toUpperCase(), name: g("name"), kind: g("kind"), seats: g("seats") ? Math.round(num(g("seats"))) : null,
    color: g("color"), year: g("year") ? Math.round(num(g("year"))) : null, daily_price: num(g("daily_price")), monthly_price: num(g("monthly_price")),
    status: g("status"), note: g("note"), updated_at: new Date().toISOString(),
  };
  if (!row.plate) { $("veh_plate").focus(); return toast("Nhập biển số xe.", "error"); }
  await withBusy(e.submitter, async () => {
    try {
      if (id) await db.update("kf_vehicles", id, row); else await db.insert("kf_vehicles", row);
      closeModal("vehicleDialog"); toast("Đã lưu xe."); await reload("vehicles");
    } catch (err) { showError(err); }
  });
}
async function deleteVehicle() {
  const v = vehicleById($("veh_id").value); if (!v) return;
  if (S.rentals.some((r) => r.vehicle_id === v.id) || S.vehicleCosts.some((c) => c.vehicle_id === v.id)) {
    return toast("Xe đã có hợp đồng hoặc chi phí nên không xóa được. Hãy đổi trạng thái thành “Ngừng cho thuê”.", "error");
  }
  if (!(await ask({ title: `Xóa xe ${v.plate}?`, message: "Xe chưa có hợp đồng nào, có thể xóa hẳn.", okText: "Xóa", danger: true }))) return;
  try { await db.remove("kf_vehicles", v.id); closeModal("vehicleDialog"); toast("Đã xóa xe."); await reload("vehicles"); } catch (err) { showError(err); }
}

function openVehicleCost(vid = "") {
  if (!S.vehicles.length) return toast("Chưa có xe nào.", "info");
  $("vc_vehicle_id").innerHTML = S.vehicles.map((v) => `<option value="${v.id}" ${v.id === Number(vid) ? "selected" : ""}>${esc(vehicleLabel(v))}</option>`).join("");
  $("vc_date").value = today();
  $("vc_amount").value = "";
  $("vc_note").value = "";
  $("vcCatList").innerHTML = uniq([...VEHICLE_COST_CATEGORIES, ...S.vehicleCosts.map((c) => c.category)]).map((c) => `<option value="${esc(c)}">`).join("");
  $("vc_category").value = "Bảo dưỡng";
  openModal("vehicleCostDialog");
  $("vc_amount").focus();
}
async function saveVehicleCost(e) {
  e.preventDefault();
  const row = { vehicle_id: Number($("vc_vehicle_id").value), cost_date: $("vc_date").value || today(), category: $("vc_category").value.trim() || "Khác", amount: num($("vc_amount").value), note: $("vc_note").value.trim() };
  if (row.amount <= 0) { $("vc_amount").focus(); return toast("Số tiền phải lớn hơn 0.", "error"); }
  await withBusy(e.submitter, async () => {
    try { await db.insert("kf_vehicle_costs", row); closeModal("vehicleCostDialog"); toast("Đã ghi chi phí xe."); await reload("vehicleCosts"); } catch (err) { showError(err); }
  });
}
async function deleteVehicleCost(id) {
  const c = S.vehicleCosts.find((x) => x.id === Number(id)); if (!c) return;
  if (!(await ask({ title: "Xóa chi phí này?", message: `${vehicleById(c.vehicle_id)?.plate || ""} · ${c.category} · ${fmtVND(c.amount)}`, okText: "Xóa", danger: true }))) return;
  try { await db.remove("kf_vehicle_costs", c.id); toast("Đã xóa."); await reload("vehicleCosts"); } catch (err) { showError(err); }
}

/* ---------------- BÁO CÁO THUÊ XE ---------------- */
function computeRentalReport(month) {
  const { days: monthDays } = monthRange(month);
  const contracts = S.rentals.map((r) => ({ r, ...rentalInMonth(r, month) })).filter((x) => x.days > 0);
  const revenue = contracts.reduce((s, x) => s + x.revenue, 0);
  const signed = S.rentals.filter((r) => r.status !== "Hủy" && r.contract_date.slice(0, 7) === month);
  const payments = S.rentals.flatMap((r) => r.payments.map((p) => ({ ...p, r }))).filter((p) => p.pay_date.slice(0, 7) === month);
  const collected = payments.reduce((s, p) => s + p.amount, 0);
  const costs = S.vehicleCosts.filter((c) => c.cost_date.slice(0, 7) === month);
  const costTotal = costs.reduce((s, c) => s + c.amount, 0);
  const byVehicle = S.vehicles.map((v) => {
    const mine = contracts.filter((x) => x.r.vehicle_id === v.id);
    const cost = costs.filter((c) => c.vehicle_id === v.id).reduce((s, c) => s + c.amount, 0);
    const days = Math.min(monthDays, mine.reduce((s, x) => s + x.days, 0));
    const rev = mine.reduce((s, x) => s + x.revenue, 0);
    return { v, count: mine.length, days, usage: (days / monthDays) * 100, revenue: rev, cost, profit: rev - cost };
  }).filter((x) => x.count || x.cost || x.v.status !== "Ngừng cho thuê");
  const costByCat = {};
  costs.forEach((c) => { costByCat[c.category] = (costByCat[c.category] || 0) + c.amount; });
  return { month, monthDays, contracts, revenue, signed, payments, collected, costs, costTotal, costByCat, byVehicle, profit: revenue - costTotal,
    vehiclesRented: new Set(contracts.map((x) => x.r.vehicle_id)).size };
}

RENDER["rental-report"] = function () {
  if (!$("rrMonth").value) $("rrMonth").value = thisMonth();
  const p = computeRentalReport($("rrMonth").value);
  const fleet = S.vehicles.filter((v) => v.status !== "Ngừng cho thuê").length;
  $("rrStats").innerHTML = [
    statCard("Số xe cho thuê trong tháng", `${p.vehiclesRented}<span class="text-sm text-slate-400 font-bold"> / ${fleet} xe</span>`, "text-blue-700", `${p.contracts.length} hợp đồng · ${p.signed.length} hợp đồng ký mới`),
    statCard("Doanh thu thuê xe", fmtVND(p.revenue), "text-blue-700", "phân bổ theo số ngày thuê trong tháng"),
    statCard("Chi phí xe", fmtVND(p.costTotal), "text-rose-600", `${p.costs.length} khoản`),
    statCard(p.profit >= 0 ? "Lãi thuê xe" : "Lỗ thuê xe", fmtVND(Math.abs(p.profit)), p.profit >= 0 ? "text-emerald-700" : "text-rose-600", `tiền thực thu trong tháng: ${fmtVND(p.collected)}`),
  ].join("");

  $("rrVehicles").innerHTML = p.byVehicle.length ? p.byVehicle.map((x) => `<tr>
    <td><p class="font-bold">${esc(x.v.plate)}</p><p class="text-[10px] text-slate-500">${esc(x.v.name)}</p></td>
    <td class="num">${x.count}</td><td class="num">${x.days}</td>
    <td><div class="flex items-center gap-2"><div class="h-1.5 flex-1 rounded-full bg-slate-100 min-w-[60px]"><div class="h-full rounded-full bg-gradient-to-r from-blue-500 to-emerald-500" style="width:${Math.min(100, x.usage)}%"></div></div><span class="tabular-nums w-10 text-right">${fmtPct(x.usage)}</span></div></td>
    <td class="num font-bold text-blue-700">${fmtVND(x.revenue)}</td><td class="num text-rose-600">${x.cost ? fmtVND(x.cost) : "–"}</td>
    <td class="num font-black ${x.profit >= 0 ? "text-emerald-700" : "text-rose-600"}">${fmtVND(x.profit)}</td></tr>`).join("")
    : '<tr><td colspan="7" class="text-center text-slate-400 py-6">Chưa có xe.</td></tr>';
  $("rrVehiclesFoot").innerHTML = p.byVehicle.length ? `<tr><td class="p-2.5">TỔNG</td><td class="num p-2.5">${p.contracts.length}</td><td class="num p-2.5">${p.byVehicle.reduce((s, x) => s + x.days, 0)}</td><td></td>
    <td class="num p-2.5">${fmtVND(p.revenue)}</td><td class="num p-2.5">${fmtVND(p.costTotal)}</td><td class="num p-2.5">${fmtVND(p.profit)}</td></tr>` : "";

  $("rrContracts").innerHTML = p.contracts.length ? p.contracts.sort((a, b) => a.r.start_date.localeCompare(b.r.start_date)).map(({ r, days, revenue }) => `<tr>
    <td class="font-bold text-blue-700 whitespace-nowrap">${esc(r.code)}</td><td class="whitespace-nowrap">${esc(vehicleById(r.vehicle_id)?.plate || "—")}</td>
    <td><p class="font-bold">${esc(r.customer_name)}</p><p class="text-[10px] text-slate-500">${esc(r.customer_phone)}</p></td>
    <td class="whitespace-nowrap">${esc(fmtDate(r.start_date))} → ${esc(fmtDate(r.end_date))}</td>
    <td class="num">${days}/${rentalDays(r)}</td><td class="num">${fmtVND(r.total)}</td><td class="num font-bold text-blue-700">${fmtVND(revenue)}</td>
    <td class="num text-emerald-700">${fmtVND(r.paid)}</td><td class="num ${rentalDebt(r) ? "text-sky-700 font-bold" : "text-slate-300"}">${rentalDebt(r) ? fmtVND(rentalDebt(r)) : "–"}</td>
    <td class="text-center">${rentalStatusBadge(r)}</td></tr>`).join("")
    : '<tr><td colspan="10" class="text-center text-slate-400 py-6">Không có hợp đồng trong tháng.</td></tr>';

  const cats = Object.entries(p.costByCat).sort((a, b) => b[1] - a[1]);
  const max = Math.max(1, ...cats.map((c) => c[1]));
  $("rrCosts").innerHTML = cats.length ? cats.map(([k, val]) => `<div><div class="flex justify-between text-xs"><span>${esc(k)}</span><strong class="tabular-nums">${fmtVND(val)}</strong></div>
    <div class="h-1.5 rounded-full bg-slate-100 mt-1"><div class="h-full rounded-full bg-rose-400" style="width:${(val / max) * 100}%"></div></div></div>`).join("") : '<p class="text-xs text-slate-400">Chưa có chi phí trong tháng.</p>';

  const debts = S.rentals.filter((r) => rentalDebt(r) > 0).sort((a, b) => a.start_date.localeCompare(b.start_date));
  $("rrDebts").innerHTML = debts.length ? debts.map((r) => `<div class="list-row">
    <div class="min-w-0"><p class="font-bold truncate">${esc(r.code)} · ${esc(r.customer_name)} <span class="text-slate-400 font-normal">${esc(r.customer_phone)}</span></p><p class="text-slate-500">${esc(vehicleById(r.vehicle_id)?.plate || "")} · ${esc(fmtDate(r.start_date))} → ${esc(fmtDate(r.end_date))} · tổng ${fmtVND(r.total)} · đã thu ${fmtVND(r.paid)}</p></div>
    <div class="flex items-center gap-2"><strong class="text-sky-700 tabular-nums">${fmtVND(rentalDebt(r))}</strong><button type="button" data-action="rental-pay" data-id="${r.id}" class="btn-soft-emerald btn-sm">Thu</button></div></div>`).join("")
    : '<p class="list-row text-slate-400">Không có khách thuê xe còn nợ.</p>';
};

async function exportRentalExcel() {
  const month = $("rrMonth").value || thisMonth();
  let XLSX;
  try { XLSX = await loadXLSX(); } catch { return toast("Không tải được thư viện Excel. Kiểm tra mạng.", "error"); }
  const p = computeRentalReport(month);
  const wb = XLSX.utils.book_new();
  const add = (rows, name) => XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows.length ? rows : [{ "Ghi chú": "Không có dữ liệu" }]), name);
  add([
    { "Chỉ tiêu": "Số xe cho thuê trong tháng", "Giá trị": p.vehiclesRented }, { "Chỉ tiêu": "Số hợp đồng trong tháng", "Giá trị": p.contracts.length },
    { "Chỉ tiêu": "Hợp đồng ký mới", "Giá trị": p.signed.length }, { "Chỉ tiêu": "Doanh thu thuê xe (phân bổ theo ngày)", "Giá trị": Math.round(p.revenue) },
    { "Chỉ tiêu": "Tiền thực thu trong tháng", "Giá trị": p.collected }, { "Chỉ tiêu": "Chi phí xe", "Giá trị": p.costTotal },
    { "Chỉ tiêu": p.profit >= 0 ? "LÃI" : "LỖ", "Giá trị": Math.round(p.profit) },
  ], "Tong_hop");
  add(p.byVehicle.map((x) => ({ "Biển số": x.v.plate, "Xe": x.v.name, "Số HĐ": x.count, "Ngày cho thuê": x.days, "Công suất %": round(x.usage, 1), "Doanh thu": Math.round(x.revenue), "Chi phí": x.cost, "Lãi": Math.round(x.profit) })), "Theo_xe");
  add(p.contracts.map(({ r, days, revenue }) => ({
    "Mã HĐ": r.code, "Biển số": vehicleById(r.vehicle_id)?.plate || "", "Khách": r.customer_name, "SĐT": r.customer_phone, "CCCD": r.customer_id_no,
    "Từ ngày": r.start_date, "Đến ngày": r.end_date, "Đơn giá": r.unit_price, "Đơn vị": r.price_unit, "Số lượng": r.qty, "Tổng HĐ": r.total,
    "Ngày trong tháng": days, "Doanh thu tháng": Math.round(revenue), "Đã thu": r.paid, "Còn nợ": rentalDebt(r), "Tiền cọc": r.deposit,
    "Đã hoàn cọc": r.deposit_returned ? "Có" : "Chưa", "Trạng thái": r.status,
  })), "Hop_dong");
  add(p.payments.map((x) => ({ "Ngày": x.pay_date, "Mã HĐ": x.r.code, "Khách": x.r.customer_name, "Số tiền": x.amount, "Hình thức": x.method, "Ghi chú": x.note })), "Thu_tien");
  add(p.costs.map((c) => ({ "Ngày": c.cost_date, "Biển số": vehicleById(c.vehicle_id)?.plate || "", "Loại": c.category, "Số tiền": c.amount, "Ghi chú": c.note })), "Chi_phi_xe");
  XLSX.writeFile(wb, `TramDang_ThueXe_${month}.xlsx`);
}
function printRentalReport() {
  const month = $("rrMonth").value;
  $("printReport").innerHTML = `<h1 style="font-size:16px;font-weight:900">${esc(S.settings.shopName)} – Báo cáo cho thuê xe tháng ${month.slice(5)}/${month.slice(0, 4)}</h1>
    <p style="margin-bottom:8px">${esc(S.settings.address)} · ${esc(S.settings.phone)}</p>
    ${$("rrStats").outerHTML}<h2 style="font-weight:900;margin:12px 0 4px">Theo từng xe</h2>${$("rrVehicles").closest("table").outerHTML}
    <h2 style="font-weight:900;margin:12px 0 4px">Hợp đồng trong tháng</h2>${$("rrContracts").closest("table").outerHTML}`;
  printNode("printing-report");
}

/* ---------- thẻ trên trang Tổng quan ---------- */
function renderDashRentals() {
  const box = $("dashRentals"); if (!box) return;
  const list = S.rentals.filter((r) => r.status === "Đang thuê" || isStartingSoon(r))
    .sort((a, b) => (isOverdue(b) - isOverdue(a)) || (a.status === "Đang thuê" ? a.end_date : a.start_date).localeCompare(b.status === "Đang thuê" ? b.end_date : b.start_date)).slice(0, 8);
  box.innerHTML = list.length ? list.map((r) => {
    const v = vehicleById(r.vehicle_id);
    const when = r.status === "Đang thuê" ? `trả ${fmtDateShort(r.end_date)}` : `giao ${fmtDateShort(r.start_date)}`;
    return `<div class="list-row"><div class="min-w-0"><p class="font-bold truncate">${esc(v?.plate || "")} · ${esc(r.customer_name)}</p><p class="text-slate-500">${esc(r.code)} · ${esc(when)}${rentalDebt(r) ? ` · <span class="text-sky-700 font-bold">nợ ${fmtVND(rentalDebt(r))}</span>` : ""}</p></div>${rentalStatusBadge(r)}</div>`;
  }).join("") : '<p class="list-row text-slate-400">Không có xe đang cho thuê.</p>';
}

const renderDashboardBase = RENDER.dashboard;
RENDER.dashboard = function () { renderDashboardBase(); renderDashRentals(); };

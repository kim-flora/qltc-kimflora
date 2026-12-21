/* =====================================================================
 * Khởi động · đăng nhập / khóa · sự kiện
 * ===================================================================== */

let lastActivity = Date.now();

function showLogin(message = "") {
  $("appShell").hidden = true;
  $("loginScreen").hidden = false;
  showLoginCard("loginForm");
  $$("dialog[open]").forEach((d) => d.close());
  closeInvoice();
  const err = $("loginError");
  err.textContent = message; err.hidden = !message;
  $("loginPassword").value = "";
  setTimeout(() => $("loginPassword").focus(), 50);
}
async function enterApp() {
  $("loginScreen").hidden = true;
  $("appShell").hidden = false;
  lastActivity = Date.now();
  buildNav();
  route();
  try { await reload(); } catch (err) { if (err.status !== 401) showError(err, "Không tải được dữ liệu"); }
}
function onSessionExpired() {
  clearSession();
  showLogin("Phiên đăng nhập đã hết. Vui lòng đăng nhập lại.");
}
async function lockApp() {
  await signOutRemote();
  clearSession();
  S.loaded = false;
  showLogin();
}

async function onLogin(e) {
  e.preventDefault();
  const pw = $("loginPassword").value;
  const err = $("loginError");
  const fails = readLS(LS.fails, { count: 0, until: 0 });
  const wait = Math.ceil((num(fails.until) - Date.now()) / 1000);
  if (wait > 0) { err.textContent = `Nhập sai nhiều lần. Thử lại sau ${wait} giây.`; err.hidden = false; return; }
  if (!pw) return;
  await withBusy($("loginSubmit"), async () => {
    try {
      await signIn(pw, $("loginRemember").checked);
      removeLS(LS.fails);
      await enterApp();
    } catch (ex) {
      if (ex.code === "insecure") { err.textContent = ex.message; err.hidden = false; return; }
      if (ex.status === 400 || ex.status === 401) {
        const count = num(fails.count) + 1;
        const until = count >= 5 ? Date.now() + Math.min(15 * 60000, 30000 * 2 ** (count - 5)) : 0;
        writeLS(LS.fails, { count, until });
        err.textContent = until ? `Sai mật khẩu ${count} lần. Tạm khóa ${Math.round((until - Date.now()) / 1000)} giây.` : `Mật khẩu không đúng (còn ${5 - count} lần trước khi tạm khóa).`;
      } else if (ex.status === 429) {
        err.textContent = "Đăng nhập quá nhiều lần, vui lòng đợi vài phút.";
      } else {
        err.textContent = ex instanceof TypeError ? "Không kết nối được máy chủ. Kiểm tra mạng." : ex.message;
      }
      err.hidden = false;
      $("loginPassword").select();
    }
  });
}

/* ---------- quên mật khẩu ---------- */
const RESET = { token: null };
function showLoginCard(id) {
  for (const f of ["loginForm", "forgotForm", "resetForm"]) $(f).hidden = f !== id;
}
async function onForgot(e) {
  e.preventDefault();
  const email = $("forgotEmail").value.trim();
  const msg = $("forgotMsg");
  if (!email) return;
  await withBusy($("forgotSubmit"), async () => {
    try {
      await sendResetLink(email);
      msg.className = "text-xs font-bold text-emerald-700";
      msg.textContent = "Đã gửi. Mở email, bấm link trong thư (xem cả mục Spam/Quảng cáo).";
    } catch (ex) {
      msg.className = "text-xs font-bold text-rose-600";
      msg.textContent = ex.status === 429 ? "Gửi quá nhiều lần, vui lòng đợi rồi thử lại."
        : ex instanceof TypeError ? "Không kết nối được máy chủ. Kiểm tra mạng."
        : "Không gửi được. Kiểm tra lại email chủ shop.";
    }
    msg.hidden = false;
  });
}
async function onReset(e) {
  e.preventDefault();
  const pw = $("resetPassword").value, pw2 = $("resetPassword2").value;
  const err = $("resetError");
  err.hidden = true;
  if (pw.length < RESET_MIN_LENGTH) { err.textContent = `Mật khẩu mới cần ít nhất ${RESET_MIN_LENGTH} ký tự.`; err.hidden = false; return; }
  if (pw !== pw2) { err.textContent = "Hai lần nhập không giống nhau."; err.hidden = false; return; }
  await withBusy($("resetSubmit"), async () => {
    try {
      await resetShopPassword(RESET.token, pw);
      RESET.token = null;
      $("resetPassword").value = ""; $("resetPassword2").value = "";
      removeLS(LS.fails);
      await signIn(pw, false);
      showLoginCard("loginForm");
      await enterApp();
      toast("Đã đặt mật khẩu mới. Các máy khác cần đăng nhập lại.", "success");
    } catch (ex) {
      err.textContent = ex.status === 401 ? "Link đã hết hạn. Hãy bấm Quên mật khẩu để gửi link mới."
        : ex.code === "42501" || ex.status === 403 ? "Email này không có quyền đặt lại mật khẩu."
        : ex instanceof TypeError ? "Không kết nối được máy chủ. Kiểm tra mạng." : ex.message;
      err.hidden = false;
    }
  });
}

/* ---------- hành động (data-action) ---------- */
const ACTIONS = {
  reload: async () => { try { await reload(); histLoaded = false; REPORT.month = null; render(); toast("Đã tải lại dữ liệu.", "info"); } catch (err) { showError(err); } },
  lock: () => lockApp(),
  logout: async () => { if (await ask({ title: "Đăng xuất?", message: "Lần sau cần nhập mật khẩu để vào lại.", okText: "Đăng xuất" })) lockApp(); },
  "menu-open": () => openModal("menuDialog"),
  go: (el) => go(el.dataset.target),

  "mat-cat": (el) => { ui.matCat = el.dataset.cat; render(); },
  "material-new": () => openMaterial(null),
  "material-edit": (el) => openMaterial(el.dataset.id),
  "material-delete": () => deleteMaterial(),

  "inv-tab": (el) => { ui.invTab = el.dataset.tab; render(); },
  "receive-open": (el) => openReceive(el.dataset.id),
  "rcv-add-line": () => { $("rcv_lines").insertAdjacentHTML("beforeend", rcvLineHtml()); updateReceive(); },
  "issue-open": (el) => openIssue(el.dataset.id, el.dataset.kind || "use"),
  "iss-add-line": () => { $("iss_lines").insertAdjacentHTML("beforeend", issLineHtml()); updateIssue(); },
  "lots-open": (el) => openLots(el.dataset.id),
  "lot-delete": (el) => deleteLot(el.dataset.id),
  "count-apply": (el) => applyCount(el.dataset.id, el),
  "line-remove": (el) => {
    const row = el.closest("[data-rcv-line],[data-iss-line],[data-prod-line],[data-ord-line]");
    const box = row.parentElement;
    row.remove();
    if (box.id === "rcv_lines") { if (!box.children.length) box.innerHTML = rcvLineHtml(); updateReceive(); }
    if (box.id === "iss_lines") { if (!box.children.length) box.innerHTML = issLineHtml(); updateIssue(); }
    if (box.id === "prod_lines") updateProductForm();
    if (box.id === "ord_lines") updateOrderForm();
  },

  "product-new": () => openProduct(null),
  "product-edit": (el) => openProduct(el.dataset.id),
  "product-copy": (el) => openProduct(el.dataset.id, true),
  "product-delete": () => deleteProduct(),
  "prod-add-line": () => { $("prod_lines").insertAdjacentHTML("beforeend", prodLineHtml()); updateProductForm(); },
  "prod-suggest": () => { const v = num($("prod_summary").dataset.suggested); if (v > 0) { $("prod_price").value = v; updateProductForm(); } },

  "order-new": (el) => openOrder(el.dataset.product ? Number(el.dataset.product) : null),
  "ord-add": (el) => { $("ord_lines").insertAdjacentHTML("beforeend", ordLineHtml(el.dataset.kind)); updateOrderForm(); $("ord_lines").lastElementChild.querySelector("select,input")?.focus(); },
  "order-pay": (el) => payOrder(el.dataset.id),
  "dash-tab": (el) => { ui.dashTab = el.dataset.tab; render(); },
  "order-edit": (el) => openOrderEdit(el.dataset.id),
  "order-cancel": (el) => cancelOrder(el.dataset.id),
  "invoice-open": (el) => openInvoice(el.dataset.id),
  "invoice-close": () => closeInvoice(),
  "invoice-print": () => printNode("printing-invoice"),
  "invoice-copy": () => copyInvoice(),

  "cash-new": (el) => openCash(el.dataset.kind),
  "cash-delete": (el) => deleteCash(el.dataset.id),
  "cash-month": (el) => { $("cashMonth").value = shiftMonth($("cashMonth").value || thisMonth(), Number(el.dataset.step)); render(); },
  "report-month": (el) => { $("reportMonth").value = shiftMonth($("reportMonth").value || thisMonth(), Number(el.dataset.step)); render(); },
  "report-excel": () => exportReportExcel(),
  "report-print": () => printReport(),

  "plan-mode": (el) => { planView.mode = el.dataset.mode; resetPlanForm(); render(); },
  "plan-move": (el) => movePlan(Number(el.dataset.step)),
  "plan-today": () => { planView.anchor = new Date(); resetPlanForm(); render(); },
  "plan-reset": () => resetPlanForm(),
  "plan-toggle": (el) => togglePlan(el.dataset.id),
  "plan-edit": (el) => editPlan(el.dataset.id),
  "plan-delete": (el) => deletePlan(el.dataset.id),

  "calc-reset": () => { $$("[data-fc]").forEach((el) => { el.value = ""; }); renderFinanceCalculator(); },
  "import-legacy": (el) => importLegacy(el),
};

function bindEvents() {
  document.addEventListener("click", (e) => {
    const closer = e.target.closest("[data-close]");
    if (closer) { closer.closest("dialog")?.close(); if (closer.tagName === "BUTTON") return; }
    const el = e.target.closest("[data-action]");
    if (!el || el.disabled) return;
    const fn = ACTIONS[el.dataset.action];
    if (fn) { e.preventDefault(); fn(el, e); }
  });
  document.addEventListener("change", (e) => {
    const el = e.target.closest("[data-change]");
    if (el?.dataset.change === "order-status") setOrderStatus(Number(el.dataset.id), el.value, el);
  });
  // đóng hộp thoại khi bấm ra ngoài (máy tính)
  $$("dialog.modal").forEach((d) => d.addEventListener("click", (e) => { if (e.target === d && window.innerWidth >= 640) d.close(); }));
  $("invoiceModal").addEventListener("click", (e) => { if (e.target === e.currentTarget) closeInvoice(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !$("invoiceModal").hidden) closeInvoice(); });

  $("loginForm").addEventListener("submit", onLogin);
  $("forgotForm").addEventListener("submit", onForgot);
  $("resetForm").addEventListener("submit", onReset);
  $("forgotOpen").addEventListener("click", () => { $("forgotMsg").hidden = true; showLoginCard("forgotForm"); setTimeout(() => $("forgotEmail").focus(), 50); });
  $("forgotBack").addEventListener("click", () => showLogin());
  $("materialForm").addEventListener("submit", saveMaterial);
  $("receiveForm").addEventListener("submit", submitReceive);
  $("issueForm").addEventListener("submit", submitIssue);
  $("productForm").addEventListener("submit", saveProduct);
  $("orderForm").addEventListener("submit", submitOrder);
  $("orderEditForm").addEventListener("submit", saveOrderEdit);
  $("cashForm").addEventListener("submit", saveCash);
  $("payForm").addEventListener("submit", savePay);
  $("shopForm").addEventListener("submit", saveShop);
  $("passwordForm").addEventListener("submit", submitPassword);
  $("planForm").addEventListener("submit", savePlan);
  $("histFilter").addEventListener("submit", loadHistory);
  $("financeGuideNav").addEventListener("click", (e) => {
    const a = e.target.closest("a[href^='#']");
    const target = a && document.getElementById(a.hash.slice(1));
    if (target) { e.preventDefault(); target.scrollIntoView({ behavior: "smooth", block: "start" }); }
  });

  // form nguyên liệu
  ["mat_purchase_unit", "mat_use_unit", "mat_conversion", "mat_purchase_price"].forEach((id) => $(id).addEventListener("input", updateMaterialPreview));
  $("mat_category").addEventListener("change", onMaterialCategoryChange);
  // phiếu nhập / xuất / mẫu / đơn: cập nhật trực tiếp
  $("receiveForm").addEventListener("input", () => updateReceive());
  $("receiveForm").addEventListener("change", (e) => { if (e.target.matches("[data-f=material]")) updateReceive(e.target); });
  $("issueForm").addEventListener("input", updateIssue);
  $("issueForm").addEventListener("change", updateIssue);
  $("productForm").addEventListener("input", updateProductForm);
  $("productForm").addEventListener("change", updateProductForm);
  $("prod_minutes").addEventListener("input", () => { const m = num($("prod_minutes").value); if (m > 0) $("prod_labor").value = Math.round((m / 60) * num(S.settings.wageHour, 40000) / 1000) * 1000; updateProductForm(); });
  $("orderForm").addEventListener("input", () => updateOrderForm());
  $("orderForm").addEventListener("change", (e) => {
    if (e.target.id === "ord_channel") $("ord_fee_pct").value = e.target.selectedOptions[0]?.dataset.fee || 0;
    updateOrderForm(e.target.matches("[data-f=ref]") ? e.target : null);
  });
  $("ord_customer_name").addEventListener("change", () => {
    const prev = S.orders.find((o) => o.customer_name.toLowerCase() === $("ord_customer_name").value.trim().toLowerCase());
    if (prev && !$("ord_customer_phone").value) $("ord_customer_phone").value = prev.customer_phone;
  });
  $("cash_kind").addEventListener("change", updateCashCategories);

  // bộ lọc
  const r = debounce(render, 120);
  ["matSearch", "invSearch", "prodSearch", "orderSearch", "plan_search"].forEach((id) => $(id).addEventListener("input", r));
  $("matCategory").addEventListener("change", (e) => { ui.matCat = e.target.value; render(); });
  $("prodCategory").addEventListener("change", (e) => { ui.prodCat = e.target.value; render(); });
  ["matShowInactive", "invCategory", "invLowOnly", "orderMonth", "orderStatusFilter", "orderDebtOnly", "cashMonth", "cashFilter", "reportMonth", "reportCategory", "reportHideZero", "plan_status_filter"]
    .forEach((id) => $(id).addEventListener("change", render));
  $("countTable").addEventListener("input", (e) => {
    const inp = e.target.closest("[data-count-input]"); if (!inp) return;
    const diff = inp.value.trim() === "" ? null : round(num(inp.value) - num(inp.dataset.book), 3);
    const cell = inp.closest("tr").querySelector("[data-count-diff]");
    cell.textContent = diff === null ? "—" : (diff > 0 ? "+" : "") + fmtQty(diff);
    cell.className = `num font-bold ${diff > 0 ? "text-sky-700" : diff < 0 ? "text-rose-600" : "text-slate-400"}`;
  });
  $("set_autoLock").addEventListener("change", (e) => { writeLS(LS.autoLock, num(e.target.value, 30)); toast("Đã lưu thời gian tự khóa trên máy này.", "info"); });

  window.addEventListener("hashchange", route);
  window.addEventListener("popstate", route);
  window.addEventListener("online", () => { setNet(0); if (S.loaded) reload().catch(() => {}); });
  window.addEventListener("offline", () => setNet(0));

  // tự khóa khi không thao tác + làm mới dữ liệu khi quay lại tab
  ["pointerdown", "keydown", "wheel", "touchstart"].forEach((ev) => document.addEventListener(ev, () => { lastActivity = Date.now(); }, { passive: true, capture: true }));
  const checkIdle = () => {
    const min = num(readLS(LS.autoLock, 30), 30);
    if (min > 0 && Auth.session && Date.now() - lastActivity > min * 60000) lockApp();
  };
  setInterval(checkIdle, 20000);
  let hiddenAt = 0;
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") { hiddenAt = Date.now(); return; }
    checkIdle();
    if (Auth.session && S.loaded && Date.now() - hiddenAt > 30000 && !$$("dialog[open]").length) reload().catch(() => {});
  });
}

document.addEventListener("DOMContentLoaded", async () => {
  bindEvents();
  initFinanceCalculator();
  initFinanceGuide();
  renderBadges();
  const reset = takeResetToken();
  if (reset) {
    showLogin();
    if (reset.token) { RESET.token = reset.token; showLoginCard("resetForm"); setTimeout(() => $("resetPassword").focus(), 50); return; }
    showLoginCard("forgotForm");
    const msg = $("forgotMsg");
    msg.className = "text-xs font-bold text-rose-600";
    msg.textContent = "Link không dùng được hoặc đã hết hạn. Hãy gửi link mới.";
    msg.hidden = false;
    return;
  }
  if (loadSession()) {
    try { await refreshSession(); await enterApp(); return; } catch { clearSession(); }
  }
  showLogin();
});

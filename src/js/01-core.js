"use strict";
/* =====================================================================
 * KIM FLORA ERP – lõi: cấu hình, tiện ích, kết nối Supabase, đăng nhập
 * ===================================================================== */

const CONFIG = {
  supabaseUrl: "https://pabilmbxevennxwxpmpy.supabase.co",
  supabaseKey: "sb_publishable_BBKMayuAM8HNOKQUrEBecw_mY6Tmx3n",
  shopEmail: "kimflora.shop@example.com",
  pwPrefix: "kimflora-erp:v1:",
  pwMinLength: 8,
  legacyEndpoint: "https://script.google.com/macros/s/AKfycbwT0bz2AmVyZiNsjeX3nt_Jqy3TQfwSNside84rtW-hQ67__6XjceF-fYAKZOmloJiTdw/exec",
  xlsxUrl: "https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js",
  xlsxIntegrity: "sha384-vtjasyidUo0kW94K5MXDXntzOJpQgBKXmE7e2Ga4LG0skTTLeBi97eFAXsqewJjw",
};

const LS = {
  session: "KF_ERP_SESSION",
  fails: "KF_ERP_FAILS",
  autoLock: "KF_ERP_AUTOLOCK",
  guide: "KF_FINANCE_GUIDE_V1",
};

/* ---------- tiện ích ---------- */
const $ = (id) => document.getElementById(id);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
function num(v, fallback = 0) {
  if (typeof v === "number") return Number.isFinite(v) ? v : fallback;
  if (v === null || v === undefined || String(v).trim() === "") return fallback;
  const n = Number(String(v).trim().replace(",", "."));
  return Number.isFinite(n) ? n : fallback;
}
const round = (n, d = 0) => { const f = 10 ** d; return Math.round(num(n) * f) / f; };
const VND = new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND", maximumFractionDigits: 0 });
const QTY = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 3 });
const PCT = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 1 });
const fmtVND = (n) => VND.format(Math.round(num(n)));
const fmtQty = (n) => QTY.format(round(n, 3));
const fmtPct = (n) => (Number.isFinite(n) ? PCT.format(n) + "%" : "—");
function esc(v) {
  return String(v ?? "").replace(/[&<>'"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#039;", '"': "&quot;" }[c]));
}
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const today = () => iso(new Date());
const thisMonth = () => today().slice(0, 7);
function parseDate(s) { const [y, m, d] = String(s || "").split("-").map(Number); return new Date(y || 2000, (m || 1) - 1, d || 1, 12); }
function fmtDate(s) { return s ? new Intl.DateTimeFormat("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric" }).format(parseDate(s)) : "—"; }
function fmtDateShort(s) { return s ? new Intl.DateTimeFormat("vi-VN", { weekday: "short", day: "2-digit", month: "2-digit" }).format(parseDate(s)).replace(".", "") : "—"; }
function monthRange(m) {
  const [y, mo] = m.split("-").map(Number);
  return { from: `${m}-01`, to: iso(new Date(y, mo, 0)), days: new Date(y, mo, 0).getDate() };
}
function shiftMonth(m, step) { const [y, mo] = m.split("-").map(Number); const d = new Date(y, mo - 1 + step, 1); return iso(d).slice(0, 7); }
const daysBetween = (a, b) => Math.round((parseDate(b) - parseDate(a)) / 86400000);
const debounce = (fn, ms = 150) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
const uniq = (arr) => [...new Set(arr.filter(Boolean))].sort((a, b) => a.localeCompare(b, "vi"));
function readLS(key, fallback, store = localStorage) { try { const v = store.getItem(key); return v ? JSON.parse(v) : fallback; } catch { return fallback; } }
function writeLS(key, value, store = localStorage) { try { store.setItem(key, JSON.stringify(value)); return true; } catch { return false; } }
function removeLS(key) { try { localStorage.removeItem(key); sessionStorage.removeItem(key); } catch { /* bỏ qua */ } }

/* ---------- thông báo & hộp thoại ---------- */
function toast(message, tone = "success") {
  const tones = {
    success: ["bg-emerald-50 border-emerald-200 text-emerald-900", "fa-circle-check text-emerald-600"],
    error: ["bg-rose-50 border-rose-200 text-rose-900", "fa-circle-exclamation text-rose-600"],
    info: ["bg-white border-slate-200 text-slate-800", "fa-circle-info text-sky-600"],
  };
  const [cls, icon] = tones[tone] || tones.info;
  const el = document.createElement("div");
  el.className = `toast ${cls}`;
  el.setAttribute("role", tone === "error" ? "alert" : "status");
  el.innerHTML = `<i class="fa-solid ${icon} mt-0.5" aria-hidden="true"></i><span class="whitespace-pre-line"></span>`;
  el.querySelector("span").textContent = message;
  $("toastRoot").append(el);
  setTimeout(() => { el.style.transition = "opacity .3s"; el.style.opacity = "0"; setTimeout(() => el.remove(), 300); }, tone === "error" ? 6500 : 3200);
}

function ask({ title = "Xác nhận", message = "", input = false, value = "", okText = "Đồng ý", danger = false } = {}) {
  const dialog = $("appDialog");
  $("appDialogTitle").textContent = title;
  $("appDialogMessage").textContent = message;
  const field = $("appDialogInput");
  field.hidden = !input;
  field.value = input ? value : "";
  const ok = $("appDialogOk");
  ok.textContent = okText;
  ok.className = danger ? "btn bg-rose-600 hover:bg-rose-500 text-white" : "btn-primary";
  return new Promise((resolve) => {
    const onKey = (e) => { if (e.key === "Enter") { e.preventDefault(); dialog.close("ok"); } };
    field.addEventListener("keydown", onKey);
    dialog.addEventListener("close", () => {
      field.removeEventListener("keydown", onKey);
      const accepted = dialog.returnValue === "ok";
      resolve(input ? (accepted ? field.value : null) : accepted);
    }, { once: true });
    dialog.returnValue = "";
    dialog.showModal();
    (input ? field : ok).focus();
    if (input) field.select();
  });
}

function openModal(id) { const d = $(id); if (!d.open) d.showModal(); return d; }
function closeModal(id) { const d = $(id); if (d.open) d.close(); }

async function withBusy(button, fn) {
  if (button) button.disabled = true;
  try { return await fn(); } finally { if (button) button.disabled = false; }
}

async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch {
    const ta = document.createElement("textarea");
    ta.value = text; ta.style.cssText = "position:fixed;opacity:0"; document.body.append(ta); ta.select();
    let ok = false; try { ok = document.execCommand("copy"); } catch { ok = false; }
    ta.remove(); return ok;
  }
}

/* ---------- Supabase: đăng nhập ---------- */
const Auth = {
  session: null,
  timer: null,
  store() { return readLS(LS.session, null, localStorage) ? localStorage : sessionStorage; },
};

async function derivePassword(pw) {
  if (!(window.crypto && crypto.subtle)) throw Object.assign(new Error("Trình duyệt chặn mã hóa an toàn. Hãy mở trang qua địa chỉ https://."), { code: "insecure" });
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(CONFIG.pwPrefix + pw));
  const b64 = btoa(String.fromCharCode(...new Uint8Array(hash))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  return "kf1." + b64;
}

function saveSession(data, remember) {
  const session = {
    access_token: data.access_token,
    refresh_token: data.refresh_token,
    expires_at: Date.now() + num(data.expires_in, 3600) * 1000,
    remember: remember ?? Auth.session?.remember ?? false,
  };
  Auth.session = session;
  removeLS(LS.session);
  writeLS(LS.session, session, session.remember ? localStorage : sessionStorage);
  clearTimeout(Auth.timer);
  Auth.timer = setTimeout(() => refreshSession().catch(() => {}), Math.max(30000, session.expires_at - Date.now() - 120000));
}

function loadSession() {
  const s = readLS(LS.session, null, localStorage) || readLS(LS.session, null, sessionStorage);
  if (s && s.refresh_token) Auth.session = s;
  return Auth.session;
}

function clearSession() {
  Auth.session = null;
  clearTimeout(Auth.timer);
  removeLS(LS.session);
}

async function authRequest(path, body, token) {
  const res = await fetch(`${CONFIG.supabaseUrl}/auth/v1/${path}`, {
    method: path === "user" ? "PUT" : "POST",
    headers: { apikey: CONFIG.supabaseKey, "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body),
    credentials: "omit",
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = data.error_description || data.msg || data.message || data.error || `Lỗi ${res.status}`;
    throw Object.assign(new Error(msg), { status: res.status, data });
  }
  return data;
}

async function signIn(password, remember) {
  const data = await authRequest("token?grant_type=password", { email: CONFIG.shopEmail, password: await derivePassword(password) });
  saveSession(data, remember);
}

let refreshing = null;
function refreshSession() {
  if (!Auth.session?.refresh_token) return Promise.reject(new Error("Chưa đăng nhập"));
  refreshing ||= authRequest("token?grant_type=refresh_token", { refresh_token: Auth.session.refresh_token })
    .then((data) => saveSession(data))
    .finally(() => { refreshing = null; });
  return refreshing;
}

async function changePassword(current, next) {
  await authRequest("token?grant_type=password", { email: CONFIG.shopEmail, password: await derivePassword(current) })
    .catch(() => { throw new Error("Mật khẩu hiện tại không đúng."); });
  await ensureFreshToken();
  await authRequest("user", { password: await derivePassword(next) }, Auth.session.access_token);
}

/* ---------- quên mật khẩu: link gửi về email chủ shop ---------- */
const RESET_MIN_LENGTH = 8;
async function sendResetLink(email) {
  const redirect = `${location.origin}/`;
  await authRequest(`otp?redirect_to=${encodeURIComponent(redirect)}`, { email, create_user: false });
}
// Link trong email mở lại web với #access_token=... (phiên của email chủ shop, chỉ giữ trong bộ nhớ).
function takeResetToken() {
  const h = new URLSearchParams(location.hash.slice(1));
  if (!h.has("access_token") && !h.has("error_description")) return null;
  history.replaceState(null, "", location.pathname + location.search);
  if (h.get("error_description")) return { error: h.get("error_description") };
  return { token: h.get("access_token") };
}
async function resetShopPassword(token, next) {
  const res = await fetch(`${CONFIG.supabaseUrl}/rest/v1/rpc/kf_reset_shop_password`, {
    method: "POST",
    headers: { apikey: CONFIG.supabaseKey, Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ p_password: await derivePassword(next) }),
    credentials: "omit",
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw Object.assign(new Error(data.message || `Lỗi ${res.status}`), { status: res.status, code: data.code });
  }
  // thoát phiên của email chủ shop, phiên này chỉ dùng để đặt lại mật khẩu
  try {
    await fetch(`${CONFIG.supabaseUrl}/auth/v1/logout?scope=local`, {
      method: "POST", headers: { apikey: CONFIG.supabaseKey, Authorization: `Bearer ${token}` }, credentials: "omit",
    });
  } catch { /* bỏ qua */ }
}

async function signOutRemote() {
  if (!Auth.session) return;
  try {
    await fetch(`${CONFIG.supabaseUrl}/auth/v1/logout?scope=local`, {
      method: "POST", headers: { apikey: CONFIG.supabaseKey, Authorization: `Bearer ${Auth.session.access_token}` }, credentials: "omit",
    });
  } catch { /* bỏ qua */ }
}

async function ensureFreshToken() {
  if (!Auth.session) throw Object.assign(new Error("Phiên đăng nhập đã hết"), { status: 401 });
  if (Auth.session.expires_at - Date.now() < 60000) await refreshSession();
}

/* ---------- Supabase: dữ liệu (PostgREST) ---------- */
const NET = { pending: 0 };
function setNet(delta) {
  NET.pending = Math.max(0, NET.pending + delta);
  const el = $("netStatus");
  if (!el) return;
  $("reloadIcon")?.classList.toggle("fa-spin", NET.pending > 0);
  el.textContent = NET.pending > 0 ? "Đang lưu…" : navigator.onLine ? "Đã đồng bộ" : "Mất kết nối";
  el.className = `badge hidden sm:inline-flex ${NET.pending > 0 ? "bg-sky-50 text-sky-700 border-sky-200" : navigator.onLine ? "bg-emerald-50 text-emerald-700 border-emerald-200" : "bg-rose-50 text-rose-700 border-rose-200"}`;
}

const PG_ERRORS = {
  "23505": "Dữ liệu bị trùng (mã đã tồn tại).",
  "23503": "Mục này đang được dùng ở nơi khác (đơn hàng, lô nhập…) nên không xóa được. Hãy chọn “Ngừng sử dụng”.",
  "23514": "Giá trị không hợp lệ (số âm hoặc bằng 0).",
  "42501": "Không có quyền – vui lòng đăng nhập lại.",
};

async function api(path, { method = "GET", body, prefer, retry = true } = {}) {
  await ensureFreshToken();
  setNet(1);
  try {
    const res = await fetch(`${CONFIG.supabaseUrl}/rest/v1/${path}`, {
      method,
      headers: {
        apikey: CONFIG.supabaseKey,
        Authorization: `Bearer ${Auth.session.access_token}`,
        "Content-Type": "application/json",
        ...(prefer ? { Prefer: prefer } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      credentials: "omit",
      cache: "no-store",
    });
    if (res.status === 401 && retry) {
      await refreshSession().catch(() => { throw Object.assign(new Error("Phiên đăng nhập đã hết, vui lòng đăng nhập lại."), { status: 401 }); });
      return api(path, { method, body, prefer, retry: false });
    }
    const text = await res.text();
    const data = text ? JSON.parse(text) : null;
    if (!res.ok) {
      const msg = (data && PG_ERRORS[data.code]) || data?.message || `Lỗi máy chủ (${res.status})`;
      throw Object.assign(new Error(msg), { status: res.status, code: data?.code });
    }
    return data;
  } catch (err) {
    if (err instanceof TypeError) throw new Error("Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.");
    if (err.status === 401) onSessionExpired();
    throw err;
  } finally {
    setNet(-1);
  }
}

const db = {
  select: (table, query = "select=*") => api(`${table}?${query}`),
  insert: (table, rows) => api(table, { method: "POST", body: rows, prefer: "return=representation" }),
  update: (table, id, patch) => api(`${table}?id=eq.${encodeURIComponent(id)}`, { method: "PATCH", body: patch, prefer: "return=representation" }),
  upsert: (table, rows) => api(table, { method: "POST", body: rows, prefer: "return=representation,resolution=merge-duplicates" }),
  remove: (table, id) => api(`${table}?id=eq.${encodeURIComponent(id)}`, { method: "DELETE" }),
  rpc: (fn, args = {}) => api(`rpc/${fn}`, { method: "POST", body: args }),
};

function showError(err, fallback = "Có lỗi xảy ra") {
  console.error(err);
  toast(err?.message || fallback, "error");
}

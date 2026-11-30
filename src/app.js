"use strict";

/* =====================================================================
 * KIM FLORA ERP – mã nguồn ứng dụng
 * Toàn bộ dữ liệu lưu trên trình duyệt (localStorage) và đồng bộ với
 * Google Sheets qua Google Apps Script (giữ nguyên định dạng cũ).
 * ===================================================================== */

const CONFIG = {
  endpoint: "https://script.google.com/macros/s/AKfycbwT0bz2AmVyZiNsjeX3nt_Jqy3TQfwSNside84rtW-hQ67__6XjceF-fYAKZOmloJiTdw/exec",
  // Mật khẩu mặc định (1306) có hiệu lực tới khi thiết bị đổi mật khẩu (mục Mật khẩu & bảo mật).
  defaultPinHash: "e6279206",
  pinIterations: 210000,
  pinMinLength: 4,
  cloudKeyMinLength: 16,
  shop: {
    hotline: "0356.83.1306",
    address: "2, Đường S2, Tây Thạnh, Tân Phú, TP.HCM",
    taxCode: "079186001115",
  },
  bank: { code: "MB", account: "0356831306", name: "KIM FLORA" },
  xlsxUrl: "https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js",
  xlsxIntegrity: "sha384-vtjasyidUo0kW94K5MXDXntzOJpQgBKXmE7e2Ga4LG0skTTLeBi97eFAXsqewJjw",
  channels: [
    { value: "Trực tiếp / Khách quen", label: "Trực tiếp / Khách quen (phí 0%)", fee: 0 },
    { value: "Zalo / Hotline", label: "Zalo / Hotline (phí 0%)", fee: 0 },
    { value: "Facebook", label: "Facebook (phí 0%)", fee: 0 },
    { value: "Shopee", label: "Shopee (phí sàn 30%)", fee: 30 },
    { value: "TikTok Shop", label: "TikTok Shop (phí sàn 5%)", fee: 5 },
  ],
  orderStatuses: [
    ["Chờ cọc", "Chờ cọc"], ["Đã cọc", "Đã cọc"], ["Đang thực hiện", "Đang làm"],
    ["Đang giao", "Đang giao"], ["Hoàn tất", "Hoàn tất"], ["Còn công nợ", "Còn công nợ"],
  ],
  shopeeFee: 30,
};

const STORAGE = {
  inventory: "KF_INV_CLOUD_LIVE",
  recipeLines: "KF_RECIPE_CLOUD_LIVE",
  products: "KF_PRODUCTS_CLOUD_LIVE",
  orders: "KF_ORDERS_CLOUD_LIVE",
  cashFlow: "KF_CASHFLOW_CLOUD_LIVE",
  plans: "KF_PLANS_CLOUD_LIVE",
  syncMeta: "KF_SYNC_META_V1",
  settings: "KF_SETTINGS_V1",
  guide: "KF_FINANCE_GUIDE_V1",
  auth: "KF_AUTH_ACTIVE",
  pin: "KF_PIN_V1",
  pinFails: "KF_PIN_FAILS_V1",
  cloudKey: "KF_CLOUD_KEY_V1",
};
const CLOUD_COLLECTIONS = ["inventory", "recipeLines", "products", "orders", "cashFlow", "plans"];

const DEFAULT_SETTINGS = {
  laborMinutes: 35, wageHour: 40000, rent: 2000000, electric: 1050000, estOrders: 100,
  debtMonthly: 5000000, targetMargin: 35, pricingFeePct: 0, recipeName: "", recipeSize: "Size M",
  autoLockMin: 15,
};

/* ============================== TIỆN ÍCH ============================== */
const $ = (id) => document.getElementById(id);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

function num(value, fallback = 0) {
  if (typeof value === "number") return Number.isFinite(value) ? value : fallback;
  if (value === null || value === undefined || String(value).trim() === "") return fallback;
  const n = Number(String(value).trim().replace(",", "."));
  return Number.isFinite(n) ? n : fallback;
}
const round2 = (n) => Math.round(num(n) * 100) / 100;
const inputNum = (id, fallback = 0) => num($(id)?.value, fallback);

const VND_FORMAT = new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND", maximumFractionDigits: 0 });
const QTY_FORMAT = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 2 });
const fmtVND = (n) => VND_FORMAT.format(Math.round(num(n)));
const fmtQty = (n) => QTY_FORMAT.format(num(n));

function escapeHTML(value) {
  return String(value ?? "").replace(/[&<>'"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#039;", '"': "&quot;" }[c]));
}
const esc = escapeHTML;

function localISODate(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
const todayISO = () => localISODate(new Date());
const currentMonthISO = () => todayISO().slice(0, 7);

function parseLocalDate(iso) {
  const [y, m, d] = String(iso || "").split("-").map(Number);
  return new Date(y || 2000, (m || 1) - 1, d || 1, 12, 0, 0);
}
function formatDMY(d) {
  return new Intl.DateTimeFormat("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric" }).format(d);
}
function formatISODate(iso) {
  return iso && /^\d{4}-\d{2}-\d{2}/.test(iso) ? formatDMY(parseLocalDate(iso)) : (iso || "—");
}

function readJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}
function writeJSON(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}
const clone = (v) => JSON.parse(JSON.stringify(v));
const debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));

function pinHash(pin) {
  let h = 0x811c9dc5;
  for (const c of new TextEncoder().encode("kimflora:" + pin)) { h ^= c; h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16);
}

function nextId(prefix, rows, field = "id", pad = 3) {
  let maxNo = 0;
  const re = new RegExp(`^${prefix}-(\\d+)$`);
  rows.forEach((row) => {
    const m = String(row?.[field] || "").match(re);
    if (m) maxNo = Math.max(maxNo, parseInt(m[1], 10) || 0);
  });
  return `${prefix}-${String(maxNo + 1).padStart(pad, "0")}`;
}

/* ============================== GIAO DIỆN CHUNG ============================== */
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
  setTimeout(() => { el.style.transition = "opacity .3s"; el.style.opacity = "0"; setTimeout(() => el.remove(), 300); }, tone === "error" ? 6000 : 3200);
}

/** Hộp thoại xác nhận / nhập số (thay confirm/prompt của trình duyệt). */
function ask({ title = "Xác nhận", message = "", input = false, value = "", okText = "Đồng ý", danger = false } = {}) {
  const dialog = $("appDialog");
  if (!dialog || typeof dialog.showModal !== "function") {
    if (input) {
      const raw = window.prompt(`${title}\n${message}`, value);
      return Promise.resolve(raw === null ? null : raw);
    }
    return Promise.resolve(window.confirm(`${title}\n\n${message}`));
  }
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

function fillShopInfo() {
  $$("[data-shop]").forEach((el) => { el.textContent = CONFIG.shop[el.dataset.shop] || ""; });
}

/* ============================== DỮ LIỆU ============================== */
/*@DEFAULTS@*/

const store = {};
CLOUD_COLLECTIONS.forEach((key) => {
  const saved = readJSON(STORAGE[key], null);
  store[key] = Array.isArray(saved) ? saved : clone(DEFAULTS[key]);
});

let settings = { ...DEFAULT_SETTINGS, ...readJSON(STORAGE.settings, {}) };
const setting = (key) => (typeof DEFAULT_SETTINGS[key] === "number" ? num(settings[key], DEFAULT_SETTINGS[key]) : settings[key]);

function str(v, fallback = "") { return v === null || v === undefined ? fallback : String(v); }

/** Chuẩn hoá kiểu dữ liệu (Google Sheets đôi khi trả số dạng chuỗi). */
function normalizeStore() {
  store.inventory = (store.inventory || []).filter(Boolean).map((i) => ({
    ...i,
    id: str(i.id), name: str(i.name), color: str(i.color, "Tiêu chuẩn"), supplier: str(i.supplier, "Chưa rõ"),
    cat: str(i.cat, "Vật tư"), bulkUnit: str(i.bulkUnit), retailUnit: str(i.retailUnit),
    ratio: num(i.ratio, 1), retailCost: num(i.retailCost), totalRetailIn: num(i.totalRetailIn),
    totalRetailOut: num(i.totalRetailOut), wasteQty: num(i.wasteQty), minStock: num(i.minStock, 5),
  }));
  store.recipeLines = (store.recipeLines || []).filter(Boolean).map((l) => ({
    ...l, qty: num(l.qty), cost: num(l.cost), lossPct: num(l.lossPct),
  }));
  store.products = (store.products || []).filter(Boolean).map((p) => ({
    ...p,
    id: str(p.id), name: str(p.name), size: str(p.size),
    cogs: num(p.cogs), suggestedPrice: num(p.suggestedPrice),
    items: (Array.isArray(p.items) ? p.items : []).map((it) => ({ ...it, qty: num(it.qty) })),
  }));
  store.orders = (store.orders || []).filter(Boolean).map((o) => ({
    ...o,
    code: str(o.code), date: str(o.date), customer: str(o.customer), receiver: str(o.receiver),
    price: num(o.price), shipFee: num(o.shipFee), shipCost: num(o.shipCost), deposit: num(o.deposit),
    cost: num(o.cost), platformPct: num(o.platformPct),
  }));
  store.cashFlow = (store.cashFlow || []).filter(Boolean).map((c) => ({
    ...c, type: c.type === "CHI" ? "CHI" : "THU", desc: str(c.desc), amount: num(c.amount),
  }));
  store.plans = (store.plans || []).filter(Boolean).map((p) => ({
    ...p,
    id: str(p.id || `PLAN-${uuid()}`), title: str(p.title), details: str(p.details), date: str(p.date),
    type: ["week", "month", "year"].includes(p.type) ? p.type : "week",
    status: p.status || "Chưa làm", priority: p.priority || "Vừa", category: p.category || "Khác",
  }));
}

function persistLocalOnly() {
  let ok = true;
  CLOUD_COLLECTIONS.forEach((key) => { ok = writeJSON(STORAGE[key], store[key]) && ok; });
  if (!ok) toast("Bộ nhớ trình duyệt đã đầy hoặc bị chặn – dữ liệu chưa lưu được trên máy.", "error");
  render();
}

/** Ghi dữ liệu + hẹn đồng bộ Cloud (gộp nhiều thay đổi liên tiếp). */
function persist() {
  Sync.localRevision++;
  saveSyncMeta({ pending: true });
  persistLocalOnly();
  setSyncStatus("Có thay đổi chờ đồng bộ…", "pending");
  scheduleSync();
}

const getAvailableStock = (item) => round2(num(item.totalRetailIn) - num(item.totalRetailOut) - num(item.wasteQty));
const findInventory = (id) => store.inventory.find((i) => i.id === id);
const findProduct = (id) => store.products.find((p) => p.id === id);
const findOrder = (code) => store.orders.find((o) => o.code === code);

/* ============================== ĐỒNG BỘ GOOGLE SHEETS ============================== */
const Sync = {
  meta: { revision: null, pending: false, ...readJSON(STORAGE.syncMeta, {}) },
  queue: Promise.resolve(),
  localRevision: 0,
  timer: null,
  conflict: null,
  running: false,
};

function saveSyncMeta(changes) {
  Sync.meta = { ...Sync.meta, ...changes };
  writeJSON(STORAGE.syncMeta, Sync.meta);
}

function setSyncStatus(message, tone = "ok") {
  const btn = $("syncButton");
  $("cloudSyncStatus").textContent = message;
  if (!btn) return;
  const tones = {
    ok: "btn-soft-emerald", pending: "btn-soft-sky", busy: "btn-soft-sky",
    warn: "btn bg-amber-50 border border-amber-300 text-amber-800 hover:bg-amber-100",
    error: "btn-soft-rose",
  };
  btn.className = `${tones[tone] || tones.ok} btn-sm md:btn max-w-[46vw] md:max-w-none`;
  btn.title = message;
  btn.setAttribute("aria-label", `Đồng bộ lại – ${message}`);
}

async function cloudRevision(data) {
  const canonicalize = (value) => {
    if (Array.isArray(value)) return value.map(canonicalize);
    if (value && typeof value === "object") {
      return Object.fromEntries(Object.keys(value).sort().map((key) => [key, canonicalize(value[key])]));
    }
    return value;
  };
  const text = JSON.stringify(canonicalize(data));
  if (crypto.subtle) {
    const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
    return Array.from(new Uint8Array(hash), (b) => b.toString(16).padStart(2, "0")).join("");
  }
  // Ngữ cảnh không an toàn (http://): dùng băm đơn giản để so sánh phiên bản.
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const ch = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761); h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  return (h2 >>> 0).toString(16) + (h1 >>> 0).toString(16);
}

function timeoutSignal(ms) {
  if (AbortSignal.timeout) return AbortSignal.timeout(ms);
  const c = new AbortController();
  setTimeout(() => c.abort(), ms);
  return c.signal;
}

function getCloudKey() {
  try { return localStorage.getItem(STORAGE.cloudKey) || ""; } catch { return ""; }
}
function cloudUrl() {
  const key = getCloudKey();
  return key ? `${CONFIG.endpoint}?key=${encodeURIComponent(key)}` : CONFIG.endpoint;
}

async function readCloud() {
  const response = await fetch(cloudUrl(), { cache: "no-store", credentials: "omit", signal: timeoutSignal(15000) });
  if (!response.ok) throw new Error("Cloud không phản hồi");
  const data = await response.json();
  if (data && (data.error === "unauthorized" || data.error === "forbidden")) {
    throw Object.assign(new Error("unauthorized"), { code: "auth" });
  }
  const required = CLOUD_COLLECTIONS.filter((key) => key !== "plans");
  if (!data || !required.every((key) => Array.isArray(data[key])) || ("plans" in data && !Array.isArray(data.plans))) {
    throw new Error("Dữ liệu Cloud chưa đầy đủ");
  }
  const snapshot = Object.fromEntries(CLOUD_COLLECTIONS.filter((key) => key in data).map((key) => [key, data[key]]));
  return { snapshot, revision: await cloudRevision(snapshot) };
}

function applyRemote(remote) {
  Object.assign(store, clone(remote.snapshot));
  normalizeStore();
  persistLocalOnly();
  saveSyncMeta({ revision: remote.revision, pending: false });
}

function showConflict(remote) {
  Sync.conflict = remote;
  $("conflictBanner").hidden = !remote;
}

async function syncCloud() {
  if (!navigator.onLine) {
    setSyncStatus(Sync.meta.pending ? "Ngoại tuyến · đã lưu trên máy" : "Ngoại tuyến", "warn");
    return;
  }
  const spin = $("syncSpinIcon");
  spin.classList.add("fa-spin");
  Sync.running = true;
  setSyncStatus("Đang kiểm tra Google Sheets…", "busy");
  try {
    const remote = await readCloud();
    if (!Sync.meta.pending) {
      if (remote.revision !== Sync.meta.revision) applyRemote(remote);
      showConflict(null);
      setSyncStatus("Đã đồng bộ Google Sheets", "ok");
      return;
    }

    const savingRevision = Sync.localRevision;
    const payload = Object.fromEntries(CLOUD_COLLECTIONS.map((key) => [key, store[key]]));
    const body = JSON.stringify({ ...payload, updatedAt: new Date().toISOString() });
    const expected = await cloudRevision(clone(payload));

    if (remote.revision !== expected) {
      if (remote.revision !== Sync.meta.revision) {
        showConflict(remote);
        setSyncStatus("Có bản khác trên Cloud · cần chọn", "warn");
        return;
      }
      await fetch(cloudUrl(), {
        method: "POST", mode: "no-cors", credentials: "omit", headers: { "Content-Type": "application/json" }, body, signal: timeoutSignal(20000),
      });
      let confirmed = await readCloud();
      for (let attempt = 0; attempt < 3 && confirmed.revision !== expected; attempt++) {
        await new Promise((r) => setTimeout(r, 800 * (attempt + 1)));
        confirmed = await readCloud();
      }
      if (confirmed.revision !== expected) {
        setSyncStatus("Chưa xác nhận được bản lưu Cloud · đã giữ trên máy", "warn");
        return;
      }
    }
    showConflict(null);
    saveSyncMeta({ revision: expected, pending: Sync.localRevision !== savingRevision });
    if (Sync.meta.pending) {
      setSyncStatus("Còn thay đổi chờ đồng bộ…", "pending");
      scheduleSync(300);
    } else {
      setSyncStatus("Đã đồng bộ Google Sheets", "ok");
    }
  } catch (err) {
    if (err?.code === "auth") {
      setSyncStatus(getCloudKey() ? "Cloud từ chối: sai mã truy cập" : "Cloud yêu cầu mã truy cập", "error");
      if (systemReady && isUnlocked() && !Sync.authWarned) {
        Sync.authWarned = true;
        toast("Google Sheets yêu cầu mã truy cập. Mở mục Bảo mật (biểu tượng khiên) để nhập mã.", "error");
      }
      return;
    }
    setSyncStatus(Sync.meta.pending ? "Chưa đồng bộ · đã giữ trên máy" : "Chưa kết nối được Google Sheets", "error");
  } finally {
    Sync.running = false;
    spin.classList.remove("fa-spin");
  }
}

function requestSync() {
  clearTimeout(Sync.timer);
  Sync.queue = Sync.queue.then(syncCloud).catch(() => {});
  return Sync.queue;
}
function scheduleSync(delay = 1500) {
  clearTimeout(Sync.timer);
  Sync.timer = setTimeout(requestSync, delay);
}

async function resolveConflict(choice) {
  const remote = Sync.conflict;
  if (!remote) return;
  if (choice === "cloud") {
    const ok = await ask({ title: "Dùng bản trên Cloud?", message: "Các thay đổi chưa đồng bộ trên máy này sẽ bị thay bằng dữ liệu từ Google Sheets.", okText: "Dùng bản Cloud", danger: true });
    if (!ok) return;
    showConflict(null);
    applyRemote(remote);
    setSyncStatus("Đã tải bản Cloud", "ok");
    toast("Đã thay dữ liệu bằng bản trên Google Sheets.");
  } else {
    const ok = await ask({ title: "Ghi đè Cloud?", message: "Dữ liệu trên máy này sẽ ghi đè bản hiện có trên Google Sheets.", okText: "Ghi đè Cloud", danger: true });
    if (!ok) return;
    showConflict(null);
    saveSyncMeta({ revision: remote.revision, pending: true });
    requestSync();
  }
}

/* ============================== BẢO MẬT ============================== */
let systemReady = false;
let lastActivity = Date.now();

const hasSubtle = () => !!(window.isSecureContext && window.crypto && crypto.subtle);
const toB64 = (bytes) => btoa(String.fromCharCode(...bytes));
const fromB64 = (str) => Uint8Array.from(atob(str), (c) => c.charCodeAt(0));
function safeEqual(a, b) {
  a = String(a); b = String(b);
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function pinRecord() {
  const r = readJSON(STORAGE.pin, null);
  return r && r.hash && r.salt && r.iter ? r : null;
}
async function derivePin(pin, salt, iterations) {
  const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(pin), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: fromB64(salt), iterations }, base, 256);
  return toB64(new Uint8Array(bits));
}
/** Kiểm tra mật khẩu: mật khẩu đã đổi trên thiết bị (PBKDF2) hoặc mật khẩu mặc định. */
async function verifyPin(pin) {
  const rec = pinRecord();
  if (!rec) return safeEqual(pinHash(pin), CONFIG.defaultPinHash);
  if (!hasSubtle()) throw Object.assign(new Error("insecure"), { code: "insecure" });
  return safeEqual(await derivePin(pin, rec.salt, rec.iter), rec.hash);
}
async function savePin(pin) {
  const salt = toB64(crypto.getRandomValues(new Uint8Array(16)));
  const hash = await derivePin(pin, salt, CONFIG.pinIterations);
  return writeJSON(STORAGE.pin, { v: 1, salt, iter: CONFIG.pinIterations, hash, updatedAt: new Date().toISOString() });
}

function isUnlocked() {
  try { return sessionStorage.getItem(STORAGE.auth) === "true"; } catch { return false; }
}
function setLocked(locked) {
  $("privateAuthLock").hidden = !locked;
  ["appHeader", "mainContainer", "mobileNav", "invoiceModal", "toastRoot"].forEach((id) => { const el = $(id); if (el) el.inert = locked; });
}

async function unlockPrivateApp(event) {
  event?.preventDefault();
  const field = $("app_security_key");
  const err = $("authErrorMsg");
  const btn = $("authSubmit");
  const showErr = (msg) => { err.textContent = msg; err.hidden = false; };
  const fails = readJSON(STORAGE.pinFails, { count: 0, until: 0 });
  const wait = Math.ceil((num(fails.until) - Date.now()) / 1000);
  if (wait > 0) return showErr(`Nhập sai nhiều lần. Thử lại sau ${wait} giây.`);
  const pin = field.value.trim();
  if (!pin) return field.focus();

  btn.disabled = true;
  let ok = false;
  try {
    ok = await verifyPin(pin);
  } catch {
    btn.disabled = false;
    return showErr("Trình duyệt chặn kiểm tra mật khẩu an toàn. Hãy mở trang qua địa chỉ https://.");
  }
  btn.disabled = false;

  if (!ok) {
    const count = num(fails.count) + 1;
    const until = count >= 5 ? Date.now() + Math.min(15 * 60000, 30000 * 2 ** (count - 5)) : 0;
    writeJSON(STORAGE.pinFails, { count, until });
    showErr(until
      ? `Sai mật khẩu ${count} lần. Tạm khóa ${Math.round((until - Date.now()) / 1000)} giây.`
      : `Mật khẩu không chính xác (còn ${5 - count} lần trước khi tạm khóa).`);
    field.select();
    return;
  }

  try { localStorage.removeItem(STORAGE.pinFails); sessionStorage.setItem(STORAGE.auth, "true"); } catch { /* bỏ qua */ }
  err.hidden = true;
  field.value = "";
  lastActivity = Date.now();
  setLocked(false);
  initSystem();
  renderSecurityBadge();
  if (!pinRecord()) toast("Bạn đang dùng mật khẩu mặc định. Nên đổi mật khẩu ở biểu tượng khiên trên thanh trên cùng.", "info");
}

function lockAppNow() {
  try { sessionStorage.removeItem(STORAGE.auth); } catch { /* bỏ qua */ }
  closeInvoiceModal();
  $$("dialog[open]").forEach((d) => d.close());
  setLocked(true);
  $("app_security_key").focus();
}

function initAutoLock() {
  const mark = () => { lastActivity = Date.now(); };
  ["pointerdown", "keydown", "wheel", "touchstart"].forEach((ev) => document.addEventListener(ev, mark, { passive: true, capture: true }));
  const check = () => {
    const min = setting("autoLockMin");
    if (min > 0 && isUnlocked() && Date.now() - lastActivity > min * 60000) lockAppNow();
  };
  setInterval(check, 15000);
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") check(); });
}

function generateCloudKey() {
  return toB64(crypto.getRandomValues(new Uint8Array(24))).replace(/\+/g, "-").replace(/\//g, "_");
}

function renderSecurityBadge() {
  $("securityBadge").hidden = !!pinRecord() && !!getCloudKey();
}

function renderSecurityPanel() {
  const rec = pinRecord();
  const pinStatus = $("sec_pin_status");
  pinStatus.textContent = rec ? `Đã đổi · ngày ${formatISODate(String(rec.updatedAt || "").slice(0, 10))}` : "Đang dùng mật khẩu mặc định";
  pinStatus.className = `badge ${rec ? "bg-emerald-50 text-emerald-700 border-emerald-200" : "bg-rose-50 text-rose-700 border-rose-200"}`;
  const key = getCloudKey();
  const cloudStatus = $("sec_cloud_status");
  cloudStatus.textContent = key ? "Đã lưu trên máy này" : "Chưa có mã";
  cloudStatus.className = `badge ${key ? "bg-emerald-50 text-emerald-700 border-emerald-200" : "bg-amber-50 text-amber-700 border-amber-200"}`;
  $("sec_cloud_key").value = key;
  $("sec_cloud_key").type = "password";
  $("sec_auto_lock").value = String(setting("autoLockMin"));
  renderSecurityBadge();
}

function openSecurity() {
  ["sec_pin_current", "sec_pin_new", "sec_pin_confirm"].forEach((id) => { $(id).value = ""; });
  renderSecurityPanel();
  $("securityDialog").showModal();
}

async function changePin(event) {
  event?.preventDefault();
  if (!hasSubtle()) return toast("Cần mở trang qua https:// để đổi mật khẩu.", "error");
  const current = $("sec_pin_current").value.trim();
  const next = $("sec_pin_new").value.trim();
  const confirmPin = $("sec_pin_confirm").value.trim();
  let ok = false;
  try { ok = await verifyPin(current); } catch { ok = false; }
  if (!ok) { $("sec_pin_current").focus(); return toast("Mật khẩu hiện tại không đúng.", "error"); }
  if (next.length < CONFIG.pinMinLength) { $("sec_pin_new").focus(); return toast(`Mật khẩu mới cần ít nhất ${CONFIG.pinMinLength} ký tự.`, "error"); }
  if (/^(.)\1+$/.test(next) || safeEqual(pinHash(next), CONFIG.defaultPinHash) || "0123456789".includes(next) || "9876543210".includes(next)) {
    return toast("Mật khẩu quá dễ đoán (ký tự lặp, dãy số liên tiếp hoặc trùng mật khẩu mặc định). Hãy chọn mật khẩu khác.", "error");
  }
  if (next !== confirmPin) { $("sec_pin_confirm").focus(); return toast("Hai lần nhập mật khẩu mới không khớp.", "error"); }
  if (!(await savePin(next))) return toast("Không lưu được mật khẩu trên trình duyệt này.", "error");
  ["sec_pin_current", "sec_pin_new", "sec_pin_confirm"].forEach((id) => { $(id).value = ""; });
  renderSecurityPanel();
  toast("Đã đổi mật khẩu. Lần mở khóa sau dùng mật khẩu mới.");
}

function saveCloudKey(event) {
  event?.preventDefault();
  const value = $("sec_cloud_key").value.trim();
  if (value && value.length < CONFIG.cloudKeyMinLength) return toast(`Mã truy cập cần ít nhất ${CONFIG.cloudKeyMinLength} ký tự.`, "error");
  if (/[^\x21-\x7e]/.test(value)) return toast("Mã truy cập chỉ gồm chữ, số và ký hiệu, không dấu, không khoảng trắng.", "error");
  try {
    if (value) localStorage.setItem(STORAGE.cloudKey, value);
    else localStorage.removeItem(STORAGE.cloudKey);
  } catch {
    return toast("Không lưu được mã truy cập trên trình duyệt này.", "error");
  }
  Sync.authWarned = false;
  renderSecurityPanel();
  toast(value ? "Đã lưu mã truy cập. Đang kiểm tra lại Google Sheets…" : "Đã xóa mã truy cập khỏi máy này.");
  requestSync();
}

async function generateAndCopyCloudKey() {
  const key = generateCloudKey();
  const field = $("sec_cloud_key");
  field.value = key;
  field.type = "text";
  const copied = await copyText(key);
  toast(copied
    ? "Đã tạo và sao chép mã mới. Dán vào Script property KF_ACCESS_KEY của Apps Script, rồi bấm “Lưu”."
    : "Đã tạo mã mới – hãy tự sao chép, dán vào Apps Script rồi bấm “Lưu”.", "info");
}

async function wipeDevice() {
  const warn = Sync.meta.pending ? "\n\n⚠️ Máy này còn thay đổi CHƯA đồng bộ lên Google Sheets – sẽ mất vĩnh viễn." : "";
  const ok = await ask({
    title: "Xóa toàn bộ dữ liệu trên máy này?",
    message: `Xóa đơn hàng, kho, sổ quỹ, kế hoạch, mật khẩu và mã truy cập lưu trên trình duyệt này. Dữ liệu trên Google Sheets không bị ảnh hưởng.${warn}`,
    okText: "Xóa dữ liệu", danger: true,
  });
  if (!ok) return;
  try {
    Object.keys(localStorage).filter((k) => k.startsWith("KF_")).forEach((k) => localStorage.removeItem(k));
    sessionStorage.clear();
  } catch { /* bỏ qua */ }
  location.reload();
}

/* ============================== ĐIỀU HƯỚNG ============================== */
const PAGES = ["planning", "sales", "inventory", "finance-calculator", "finance-guide"];
const STEPS = ["pricing", "products", "orders", "cashflow"];
const ui = { page: "planning", step: "pricing", pnlMonth: currentMonthISO() };

function route() {
  const [page, sub] = decodeURIComponent(location.hash.slice(1)).split("/");
  if (!PAGES.includes(page)) {
    if (!$$("[data-page]").some((el) => !el.hidden)) showPage(ui.page);
    return;
  }
  if (page === "sales" && STEPS.includes(sub)) ui.step = sub;
  showPage(page);
}

function go(page, step) {
  const hash = `#${page}${page === "sales" && step ? "/" + step : ""}`;
  if (step) ui.step = step;
  if (location.hash !== hash) history.pushState(null, "", hash);
  route();
}

function showPage(page) {
  ui.page = page;
  $$("[data-page]").forEach((el) => { el.hidden = el.id !== `page-${page}`; });
  $$("[data-nav]").forEach((a) => {
    if (a.dataset.nav === page) a.setAttribute("aria-current", "page");
    else a.removeAttribute("aria-current");
  });
  if (page === "sales") applyStep();
  $("mainContainer").scrollTop = 0;
  render();
}

function applyStep() {
  STEPS.forEach((s) => {
    $(`step-${s}`).hidden = s !== ui.step;
    $(`tab-step-${s}`).setAttribute("aria-selected", String(s === ui.step));
  });
}

function render() {
  if (!systemReady) return;
  renderLowStockBadge();
  switch (ui.page) {
    case "planning": renderPlannerPage(); break;
    case "inventory": renderInventoryTable(); break;
    case "sales":
      $("badge_prod_count").textContent = store.products.length;
      if (ui.step === "pricing") { renderInventorySelect(); renderRecipeTable(); }
      if (ui.step === "products") renderProductsGrid();
      if (ui.step === "orders") { renderOrderProductSelect(); renderOrdersTable(); updateOrderPreview(); }
      if (ui.step === "cashflow") renderCashFlowAndPnL();
      break;
    default: break;
  }
}

/* ============================== CÀI ĐẶT ============================== */
function initSettings() {
  $$("[data-setting]").forEach((el) => {
    const key = el.dataset.setting;
    el.value = setting(key);
    const save = () => {
      settings[key] = el.type === "number" ? num(el.value, DEFAULT_SETTINGS[key]) : el.value;
      writeJSON(STORAGE.settings, settings);
    };
    el.addEventListener("input", () => {
      save();
      if (ui.page === "sales" && ui.step === "pricing") calcPricingLive();
      if (ui.page === "sales" && ui.step === "cashflow") renderCashFlowAndPnL();
    });
    el.addEventListener("change", save);
  });
}

/* ============================== KẾ HOẠCH ============================== */
const planView = { mode: "week", anchor: new Date() };
const PRIORITY_ORDER = { Cao: 0, "Vừa": 1, "Thấp": 2 };

function startOfWeek(d) {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12);
  const day = x.getDay();
  x.setDate(x.getDate() + (day === 0 ? -6 : 1 - day));
  return x;
}
function endOfWeek(d) { const x = startOfWeek(d); x.setDate(x.getDate() + 6); return x; }
function isoWeekKey(d) {
  const x = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const dayNum = x.getUTCDay() || 7;
  x.setUTCDate(x.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(x.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((x - yearStart) / 86400000 + 1) / 7);
  return `${x.getUTCFullYear()}-W${String(weekNo).padStart(2, "0")}`;
}
function getPlanPeriodKey(type, date) {
  const d = date instanceof Date ? date : parseLocalDate(date);
  if (type === "week") return isoWeekKey(d);
  if (type === "month") return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
  return String(d.getFullYear());
}
function formatShortDate(iso) {
  const d = parseLocalDate(iso);
  const wd = new Intl.DateTimeFormat("vi-VN", { weekday: "short" }).format(d).replace(".", "");
  const dm = new Intl.DateTimeFormat("vi-VN", { day: "2-digit", month: "2-digit" }).format(d);
  return `${wd}, ${dm}`;
}
function getPlanPeriodTitle() {
  const d = planView.anchor;
  if (planView.mode === "week") return `Tuần ${isoWeekKey(d).split("-W")[1]} · ${formatDMY(startOfWeek(d))} – ${formatDMY(endOfWeek(d))}`;
  if (planView.mode === "month") {
    const t = new Intl.DateTimeFormat("vi-VN", { month: "long", year: "numeric" }).format(d);
    return t.charAt(0).toUpperCase() + t.slice(1);
  }
  return `Năm ${d.getFullYear()}`;
}

function setPlanMode(mode) {
  planView.mode = mode;
  resetPlanForm(false);
  renderPlannerPage();
}
function movePlanPeriod(step) {
  const d = new Date(planView.anchor);
  if (planView.mode === "week") d.setDate(d.getDate() + step * 7);
  if (planView.mode === "month") { d.setDate(1); d.setMonth(d.getMonth() + step); }
  if (planView.mode === "year") d.setFullYear(d.getFullYear() + step);
  planView.anchor = d;
  resetPlanForm(false);
  renderPlannerPage();
}
function goPlanToday() {
  planView.anchor = new Date();
  resetPlanForm(false);
  renderPlannerPage();
}
function getDefaultDateForCurrentPeriod() {
  const now = new Date();
  const anchor = new Date(planView.anchor);
  if (getPlanPeriodKey(planView.mode, now) === getPlanPeriodKey(planView.mode, anchor)) return localISODate(now);
  if (planView.mode === "week") return localISODate(startOfWeek(anchor));
  if (planView.mode === "month") return `${anchor.getFullYear()}-${String(anchor.getMonth() + 1).padStart(2, "0")}-01`;
  return `${anchor.getFullYear()}-01-01`;
}

function resetPlanForm(clearSearch = true) {
  $("plan_edit_id").value = "";
  $("plan_form_heading").textContent = "Thêm công việc";
  $("plan_save_btn").innerHTML = '<i class="fa-solid fa-floppy-disk" aria-hidden="true"></i> Lưu công việc';
  $("plan_cancel_btn").hidden = true;
  $("plan_due_date").value = getDefaultDateForCurrentPeriod();
  $("plan_title").value = "";
  $("plan_category").value = "Sản xuất mẫu web";
  $("plan_priority").value = "Vừa";
  $("plan_status").value = "Chưa làm";
  $("plan_details").value = "";
  if (clearSearch) $("plan_search").value = "";
}

function savePlanItem(event) {
  event?.preventDefault();
  const id = $("plan_edit_id").value.trim();
  const date = $("plan_due_date").value;
  const title = $("plan_title").value.trim();
  if (!date || !title) {
    toast("Vui lòng nhập ngày và tên công việc.", "error");
    (!date ? $("plan_due_date") : $("plan_title")).focus();
    return;
  }
  const item = {
    id: id || `PLAN-${Date.now()}`,
    type: planView.mode, date, title,
    category: $("plan_category").value,
    priority: $("plan_priority").value,
    status: $("plan_status").value,
    details: $("plan_details").value.trim(),
    updatedAt: new Date().toISOString(),
  };
  const idx = id ? store.plans.findIndex((p) => p.id === id) : -1;
  if (idx >= 0) store.plans[idx] = { ...store.plans[idx], ...item };
  else store.plans.push(item);
  planView.anchor = parseLocalDate(date);
  resetPlanForm(false);
  persist();
  toast(idx >= 0 ? "Đã cập nhật công việc." : "Đã thêm công việc.");
}

function editPlanItem(id) {
  const item = store.plans.find((p) => p.id === id);
  if (!item) return;
  planView.mode = item.type || "week";
  planView.anchor = parseLocalDate(item.date);
  renderPlannerPage();
  $("plan_edit_id").value = item.id;
  $("plan_form_heading").textContent = "Chỉnh sửa công việc";
  $("plan_save_btn").innerHTML = '<i class="fa-solid fa-check" aria-hidden="true"></i> Cập nhật';
  $("plan_cancel_btn").hidden = false;
  $("plan_due_date").value = item.date;
  $("plan_title").value = item.title || "";
  $("plan_category").value = item.category || "Khác";
  $("plan_priority").value = item.priority || "Vừa";
  $("plan_status").value = item.status || "Chưa làm";
  $("plan_details").value = item.details || "";
  $("planForm").scrollIntoView({ behavior: "smooth", block: "start" });
  $("plan_title").focus({ preventScroll: true });
}

async function deletePlanItem(id) {
  const item = store.plans.find((p) => p.id === id);
  if (!item) return;
  if (!(await ask({ title: "Xóa công việc?", message: item.title, okText: "Xóa", danger: true }))) return;
  store.plans = store.plans.filter((p) => p.id !== id);
  if ($("plan_edit_id").value === id) resetPlanForm(false);
  persist();
}

function togglePlanStatus(id) {
  const item = store.plans.find((p) => p.id === id);
  if (!item) return;
  item.status = item.status === "Hoàn tất" ? "Chưa làm" : "Hoàn tất";
  item.updatedAt = new Date().toISOString();
  persist();
}

const PLAN_STATUS_CLASS = {
  "Chưa làm": "bg-slate-100 text-slate-700 border-slate-200",
  "Đang làm": "bg-sky-50 text-sky-700 border-sky-200",
  "Hoàn tất": "bg-emerald-50 text-emerald-700 border-emerald-200",
  "Tạm hoãn": "bg-amber-50 text-amber-700 border-amber-200",
};
const PLAN_PRIORITY_CLASS = {
  Cao: "bg-rose-50 text-rose-700 border-rose-200",
  "Vừa": "bg-amber-50 text-amber-700 border-amber-200",
  "Thấp": "bg-slate-50 text-slate-600 border-slate-200",
};

function renderPlannerPage() {
  $$("[data-action='plan-mode']").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.mode === planView.mode)));
  $("plan_period_title").textContent = getPlanPeriodTitle();

  const periodKey = getPlanPeriodKey(planView.mode, planView.anchor);
  const search = $("plan_search").value.trim().toLowerCase();
  const statusFilter = $("plan_status_filter").value;

  let items = store.plans.filter((p) => p.type === planView.mode && getPlanPeriodKey(p.type, p.date) === periodKey);
  items.sort((a, b) => a.date.localeCompare(b.date) || (PRIORITY_ORDER[a.priority] ?? 1) - (PRIORITY_ORDER[b.priority] ?? 1));

  const total = items.length;
  const done = items.filter((i) => i.status === "Hoàn tất").length;
  const doing = items.filter((i) => i.status === "Đang làm").length;
  const pct = total ? Math.round((done * 100) / total) : 0;
  $("plan_stat_total").textContent = total;
  $("plan_stat_done").textContent = done;
  $("plan_stat_doing").textContent = doing;
  $("plan_stat_progress").textContent = `${pct}%`;
  $("plan_progress_bar").style.width = `${pct}%`;

  items = items.filter((item) => {
    const hay = `${item.title} ${item.category} ${item.details}`.toLowerCase();
    return (!search || hay.includes(search)) && (!statusFilter || item.status === statusFilter);
  });

  const box = $("plan_items_box");
  if (!items.length) {
    box.innerHTML = `<div class="empty"><i class="fa-regular fa-calendar-plus text-3xl text-slate-300" aria-hidden="true"></i>
      <p class="font-bold text-slate-700 mt-3 text-sm">${total ? "Không có việc khớp bộ lọc" : "Chưa có công việc trong kỳ này"}</p>
      <p class="mt-1">Thêm việc mới ở khung bên cạnh. Các kỳ trước vẫn được giữ nguyên để xem lại.</p></div>`;
    return;
  }

  const today = todayISO();
  box.innerHTML = items.map((item) => {
    const isDone = item.status === "Hoàn tất";
    const overdue = !isDone && item.status !== "Tạm hoãn" && item.date < today;
    const id = esc(item.id);
    return `
      <article class="card p-4 md:p-5 ${isDone ? "border-emerald-200 opacity-80" : ""}">
        <div class="flex flex-col md:flex-row md:items-start justify-between gap-3">
          <div class="flex-1 min-w-0">
            <div class="flex flex-wrap gap-1.5 mb-2">
              <span class="badge ${PLAN_STATUS_CLASS[item.status] || PLAN_STATUS_CLASS["Chưa làm"]}">${esc(item.status)}</span>
              <span class="badge ${PLAN_PRIORITY_CLASS[item.priority] || PLAN_PRIORITY_CLASS["Vừa"]}">Ưu tiên ${esc(item.priority)}</span>
              <span class="badge bg-indigo-50 text-indigo-700 border-indigo-100">${esc(item.category)}</span>
              ${overdue ? '<span class="badge bg-rose-600 text-white border-rose-600">Quá hạn</span>' : ""}
            </div>
            <div class="flex items-start gap-2">
              <button type="button" data-action="plan-toggle" data-id="${id}" aria-pressed="${isDone}" title="Đánh dấu hoàn tất / chưa làm"
                class="mt-0.5 w-5 h-5 rounded-full border-2 ${isDone ? "bg-emerald-600 border-emerald-600 text-white" : "border-slate-300 text-transparent hover:border-emerald-500"} flex items-center justify-center text-[10px] flex-shrink-0">
                <i class="fa-solid fa-check" aria-hidden="true"></i><span class="sr-only">Hoàn tất</span></button>
              <div class="min-w-0">
                <h4 class="font-black text-sm break-words ${isDone ? "line-through text-slate-500" : "text-slate-900"}">${esc(item.title)}</h4>
                <p class="text-[11px] font-bold mt-0.5 ${overdue ? "text-rose-600" : "text-slate-500"}"><i class="fa-regular fa-calendar mr-1" aria-hidden="true"></i>${esc(formatShortDate(item.date))}</p>
              </div>
            </div>
            ${item.details ? `<div class="mt-3 ml-7 text-xs leading-relaxed text-slate-600 whitespace-pre-line bg-slate-50 border border-slate-100 rounded-xl p-3 break-words">${esc(item.details)}</div>` : ""}
          </div>
          <div class="flex md:flex-col gap-2 ml-7 md:ml-0 flex-shrink-0">
            <button type="button" data-action="plan-edit" data-id="${id}" class="btn-soft-indigo btn-sm"><i class="fa-solid fa-pen" aria-hidden="true"></i> Sửa</button>
            <button type="button" data-action="plan-delete" data-id="${id}" class="btn-soft-rose btn-sm"><i class="fa-solid fa-trash" aria-hidden="true"></i> Xóa</button>
          </div>
        </div>
      </article>`;
  }).join("");
}

/* ============================== TÍNH GIÁ MẪU ============================== */
function unitCost(cost, usableQuantity) {
  return usableQuantity > 0 ? cost / usableQuantity : NaN;
}
function salePrice(cost, feeRate, targetMargin = 0) {
  const totalRate = feeRate + targetMargin;
  return feeRate >= 0 && targetMargin >= 0 && totalRate < 1 ? cost / (1 - totalRate) : NaN;
}
const roundUpThousand = (n) => (Number.isFinite(n) ? Math.ceil(Math.round(n * 1e6) / 1e6 / 1000) * 1000 : NaN);
const lineCost = (line) => { const inv = findInventory(line.matId); return inv ? num(inv.retailCost) : num(line.cost); };
const materialGroup = (cat) => {
  const c = String(cat || "");
  return c.includes("Lá") ? "Lá" : c.includes("Bao") ? "Giấy" : c.includes("Vật") ? "Phụ liệu" : "Hoa";
};

function renderInventorySelect() {
  const sel = $("select_inventory_mat");
  const prev = sel.value;
  sel.innerHTML = store.inventory.length
    ? store.inventory.map((item) => `<option value="${esc(item.id)}">${esc(item.name)} (${esc(item.color)}) · tồn ${fmtQty(getAvailableStock(item))} ${esc(item.retailUnit)} · ${fmtVND(item.retailCost)}/${esc(item.retailUnit)}</option>`).join("")
    : '<option value="">Kho trống – hãy nhập kho trước</option>';
  if (prev && findInventory(prev)) sel.value = prev;
}

function addRecipeLineFromInventory() {
  const invItem = findInventory($("select_inventory_mat").value);
  const qty = inputNum("add_recipe_qty");
  if (!invItem || qty <= 0) return toast("Vui lòng chọn nguyên liệu và nhập số lượng > 0.", "error");
  const group = materialGroup(invItem.cat);
  const existing = store.recipeLines.find((l) => l.matId === invItem.id);
  if (existing) {
    existing.qty = round2(existing.qty + qty);
  } else {
    store.recipeLines.push({
      matId: invItem.id, group, name: invItem.name, color: invItem.color, unit: invItem.retailUnit,
      qty, cost: invItem.retailCost, lossPct: group === "Hoa" ? 15 : group === "Lá" ? 5 : 0,
    });
  }
  persist();
}

function renderRecipeTable() {
  const tbody = $("recipeTableBody");
  if (!store.recipeLines.length) {
    tbody.innerHTML = '<tr><td colspan="10" class="text-center text-slate-400 py-8">Chưa có nguyên liệu. Chọn hoa/vật tư ở trên rồi bấm “Thêm”.</td></tr>';
  } else {
    tbody.innerHTML = store.recipeLines.map((it, idx) => {
      const cost = lineCost(it);
      const lineTotal = it.qty * cost;
      const afterLoss = unitCost(lineTotal, 1 - it.lossPct / 100);
      const missing = !findInventory(it.matId);
      return `
        <tr>
          <td class="font-bold text-slate-500 whitespace-nowrap">${esc(it.matId || "—")}</td>
          <td class="font-semibold text-slate-800">${esc(it.name)}${missing ? ' <span class="badge bg-amber-50 text-amber-700 border-amber-200">không còn trong kho</span>' : ""}</td>
          <td class="text-pink-700 font-bold">${esc(it.color || "Tiêu chuẩn")}</td>
          <td class="text-center text-emerald-700 font-bold">${esc(it.unit)}</td>
          <td class="num"><input type="number" step="0.01" min="0" value="${it.qty}" data-change="recipe-qty" data-idx="${idx}" aria-label="Số lượng ${esc(it.name)}" class="w-20 text-right bg-transparent border-b border-slate-300 focus:bg-white focus:outline-none font-black text-indigo-700"></td>
          <td class="num">${fmtVND(cost)}</td>
          <td class="num text-slate-600">${fmtVND(lineTotal)}</td>
          <td class="num"><input type="number" step="1" min="0" max="95" value="${it.lossPct}" data-change="recipe-loss" data-idx="${idx}" aria-label="% hao hụt ${esc(it.name)}" class="w-14 text-right bg-transparent border-b border-slate-300 focus:bg-white focus:outline-none font-bold text-rose-500">%</td>
          <td class="num font-black text-emerald-700">${Number.isFinite(afterLoss) ? fmtVND(afterLoss) : "—"}</td>
          <td class="text-center"><button type="button" data-action="recipe-remove" data-idx="${idx}" class="btn-icon" aria-label="Xóa ${esc(it.name)}"><i class="fa-solid fa-trash" aria-hidden="true"></i></button></td>
        </tr>`;
    }).join("");
  }
  calcPricingLive();
}

function calcPricingLive() {
  let matAfterLoss = 0;
  store.recipeLines.forEach((it) => { matAfterLoss += unitCost(it.qty * lineCost(it), 1 - it.lossPct / 100); });
  const laborVal = Math.round((setting("laborMinutes") / 60) * setting("wageHour"));
  const estOrders = setting("estOrders");
  const fixedPerOrder = estOrders > 0 ? Math.round((setting("rent") + setting("electric")) / estOrders) : 0;
  const variableCOGS = matAfterLoss + laborVal;
  const pricingCost = variableCOGS + fixedPerOrder;
  const targetMargin = setting("targetMargin") / 100;
  const feeRate = setting("pricingFeePct") / 100;
  const suggestedPrice = roundUpThousand(salePrice(pricingCost, feeRate, targetMargin));

  $("res_mat_cost").textContent = Number.isFinite(matAfterLoss) ? fmtVND(matAfterLoss) : "Kiểm tra % hao";
  $("res_labor_val").textContent = fmtVND(laborVal);
  $("res_fixed_val").textContent = fmtVND(fixedPerOrder);
  $("res_total_cogs").textContent = Number.isFinite(pricingCost) ? fmtVND(pricingCost) : "—";
  $("res_suggested_price").textContent = Number.isFinite(suggestedPrice) ? fmtVND(suggestedPrice) : "Kiểm tra phí & biên lãi";
  return { variableCOGS, laborVal, matAfterLoss, fixedPerOrder, pricingCost, suggestedPrice, feeRate, targetMargin };
}

async function saveProductFromRecipe() {
  const calc = calcPricingLive();
  const name = $("recipe_name").value.trim();
  if (!name) { $("recipe_name").focus(); return toast("Nhập tên mẫu trước khi lưu.", "error"); }
  if (!store.recipeLines.length) return toast("Mẫu chưa có nguyên liệu nào.", "error");
  if (!Number.isFinite(calc.suggestedPrice)) return toast("Tổng phí kênh + biên lãi phải nhỏ hơn 100%.", "error");

  const id = nextId("SP", store.products, "id", 3);
  store.products.push({
    id, name, size: $("recipe_size").value,
    cogs: Math.round(calc.variableCOGS),
    laborCost: Math.round(calc.laborVal),
    pricingCost: Math.round(calc.pricingCost),
    fixedAllocated: Math.round(calc.fixedPerOrder),
    suggestedPrice: calc.suggestedPrice,
    items: store.recipeLines.map((l) => ({
      matId: l.matId, name: l.name, color: l.color, qty: l.qty, unit: l.unit, lossPct: num(l.lossPct),
    })),
    note: `Tạo ngày ${formatDMY(new Date())}`,
  });
  persist();
  toast(`Đã lưu mã sản phẩm ${id} – ${name}.`);
  go("sales", "products");
}

/* ============================== MÃ SẢN PHẨM ============================== */
function renderProductsGrid() {
  const grid = $("productsGrid");
  const q = $("product_search").value.trim().toLowerCase();
  const list = store.products.filter((p) => !q || `${p.id} ${p.name} ${p.size}`.toLowerCase().includes(q));
  if (!list.length) {
    grid.innerHTML = `<div class="empty md:col-span-2 xl:col-span-3">${store.products.length ? "Không có mã khớp tìm kiếm." : "Chưa có mã sản phẩm. Hãy tính giá ở Bước 1 rồi bấm “Lưu thành mã sản phẩm”."}</div>`;
    return;
  }
  grid.innerHTML = list.map((p) => {
    const itemsHtml = p.items.map((it) => `
      <li class="flex justify-between gap-2 py-1 border-b border-slate-100 last:border-0 text-slate-600 text-xs">
        <span>• ${esc(it.name)} <strong class="text-pink-600">(${esc(it.color || "Tiêu chuẩn")})</strong></span>
        <span class="font-bold text-slate-800 whitespace-nowrap">${fmtQty(it.qty)} ${esc(it.unit)}</span>
      </li>`).join("");
    const shopeePrice = roundUpThousand(p.suggestedPrice / (1 - CONFIG.shopeeFee / 100));
    const id = esc(p.id);
    return `
      <article class="card p-4 md:p-5 flex flex-col justify-between gap-3">
        <div>
          <div class="flex justify-between items-start gap-2 border-b border-slate-100 pb-2">
            <div class="min-w-0">
              <span class="badge bg-indigo-50 text-indigo-700 border-indigo-100">${id}</span>
              <span class="badge bg-slate-100 text-slate-500 border-slate-200">${esc(p.size)}</span>
              <h3 class="font-bold text-sm text-slate-900 mt-1.5 break-words">${esc(p.name)}</h3>
            </div>
            <button type="button" data-action="product-delete" data-id="${id}" class="btn-icon" aria-label="Xóa ${id}"><i class="fa-solid fa-trash" aria-hidden="true"></i></button>
          </div>
          <p class="text-[10px] font-bold text-slate-400 uppercase tracking-wider mt-2.5 mb-1">Thành phần</p>
          <ul class="bg-slate-50 p-2.5 rounded-xl max-h-36 overflow-y-auto">${itemsHtml || '<li class="text-xs text-slate-400">Không có thành phần</li>'}</ul>
        </div>
        <div class="space-y-1.5 border-t border-slate-100 pt-2.5">
          <div class="flex justify-between text-xs"><span class="text-slate-500">Giá vốn biến đổi (NVL + công)</span><span class="font-bold text-rose-500">${fmtVND(p.cogs)}</span></div>
          <div class="flex justify-between text-[11px]"><span class="text-slate-500">Chi phí đủ để định giá</span><span class="font-semibold text-slate-600">${fmtVND(p.pricingCost || p.cogs)}</span></div>
          <div class="flex justify-between items-center"><span class="text-xs font-bold text-slate-700">Giá bán trực tiếp</span><span class="text-base font-black text-emerald-700">${fmtVND(p.suggestedPrice)}</span></div>
          <div class="flex justify-between items-center text-[11px] bg-amber-50 p-1.5 rounded-lg border border-amber-200" title="Giữ nguyên số tiền thực nhận như bán trực tiếp sau khi sàn trừ ${CONFIG.shopeeFee}%">
            <span class="text-amber-900 font-semibold">Giá Shopee (phí ${CONFIG.shopeeFee}%)</span><span class="font-black text-amber-700">${fmtVND(shopeePrice)}</span>
          </div>
          <div class="grid grid-cols-2 gap-2 pt-1.5">
            <button type="button" data-action="product-quote" data-id="${id}" class="btn-ghost btn-sm"><i class="fa-solid fa-copy" aria-hidden="true"></i> Copy báo giá</button>
            <button type="button" data-action="product-order" data-id="${id}" class="btn-primary btn-sm"><i class="fa-solid fa-cart-plus" aria-hidden="true"></i> Lên đơn</button>
          </div>
        </div>
      </article>`;
  }).join("");
}

async function deleteProduct(id) {
  const p = findProduct(id);
  if (!p) return;
  const used = store.orders.filter((o) => o.productId === id).length;
  const msg = `${p.id} – ${p.name}${used ? `\nMã này đã dùng cho ${used} đơn hàng; các đơn cũ vẫn được giữ nguyên.` : ""}`;
  if (!(await ask({ title: "Xóa mã sản phẩm?", message: msg, okText: "Xóa", danger: true }))) return;
  store.products = store.products.filter((x) => x.id !== id);
  persist();
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.cssText = "position:fixed;opacity:0";
    document.body.append(ta);
    ta.select();
    let ok = false;
    try { ok = document.execCommand("copy"); } catch { ok = false; }
    ta.remove();
    return ok;
  }
}

async function copyProductQuote(id) {
  const p = findProduct(id);
  if (!p) return;
  const itemsText = p.items.map((it) => `- ${it.name} [Màu: ${it.color || "Tiêu chuẩn"}]: ${fmtQty(it.qty)} ${it.unit}`).join("\n");
  const text = [
    "🌸 KIM FLORA 🌸",
    `📍 ${CONFIG.shop.address}`,
    `📞 Hotline/Zalo: ${CONFIG.shop.hotline}`,
    "-----------------------------------",
    `• Mã mẫu: ${p.id} (${p.size})`,
    `• Tên mẫu: ${p.name}`,
    `• Chi tiết hoa & màu sắc:\n${itemsText}`,
    `• Giá niêm yết: ${fmtVND(p.suggestedPrice)}`,
    "👉 Khách yêu nhắn Kim Flora để giữ lịch giao hoa nhé!",
  ].join("\n");
  if (await copyText(text)) toast("Đã sao chép báo giá.");
  else toast("Trình duyệt chặn sao chép tự động.", "error");
}

function orderFromProduct(id) {
  go("sales", "orders");
  $("ord_product_select").value = id;
  autoFillOrderFromProduct();
  $("ord_customer").focus();
}

/* ============================== ĐƠN HÀNG ============================== */
function initOrderForm() {
  $("ord_channel").innerHTML = CONFIG.channels.map((c) => `<option value="${esc(c.value)}">${esc(c.label)}</option>`).join("");
  $$("[data-order-status-options]").forEach((sel) => {
    sel.innerHTML = (sel.hasAttribute("data-with-all") ? '<option value="">Tất cả trạng thái</option>' : "") +
      CONFIG.orderStatuses.map(([v, l]) => `<option value="${esc(v)}">${esc(l)}</option>`).join("");
  });
  $("ord_date").value = todayISO();
  generateOrderCode();
}

function onChannelChange() {
  const ch = CONFIG.channels.find((c) => c.value === $("ord_channel").value);
  $("ord_platform_pct").value = ch ? ch.fee : 0;
  updateOrderPreview();
}

function generateOrderCode() {
  const dateVal = $("ord_date").value || todayISO();
  const [y, m, d] = dateVal.split("-");
  const prefix = `KF-${d}${m}${y.slice(-2)}-`;
  let maxSeq = 0;
  store.orders.forEach((o) => {
    if (o.code.startsWith(prefix)) maxSeq = Math.max(maxSeq, parseInt(o.code.slice(prefix.length), 10) || 0);
  });
  $("ord_code").value = `${prefix}${String(maxSeq + 1).padStart(2, "0")}`;
}

function renderOrderProductSelect() {
  const sel = $("ord_product_select");
  const prev = sel.value;
  sel.innerHTML = '<option value="">— Đơn tự do (không trừ kho) —</option>' +
    store.products.map((p) => `<option value="${esc(p.id)}">${esc(p.id)} · ${esc(p.name)} (${esc(p.size)})</option>`).join("");
  sel.value = prev && findProduct(prev) ? prev : "";
}

function calculateCurrentProductVariableCost(p) {
  if (!p || !p.items.length) return num(p?.cogs);
  if (p.laborCost === undefined || p.items.some((it) => it.lossPct === undefined)) return num(p.cogs);
  let materialCost = 0;
  for (const it of p.items) {
    const inv = findInventory(it.matId);
    if (!inv) return num(p.cogs);
    materialCost += unitCost(num(it.qty) * num(inv.retailCost), 1 - num(it.lossPct) / 100);
  }
  return Number.isFinite(materialCost) ? Math.round(materialCost + num(p.laborCost)) : num(p.cogs);
}

function autoFillOrderFromProduct() {
  const p = findProduct($("ord_product_select").value);
  if (p) {
    $("ord_price").value = p.suggestedPrice;
    $("ord_cogs").value = calculateCurrentProductVariableCost(p);
  }
  updateOrderPreview();
}

function orderContribution(price, cost, platformPct, shipFee = 0, shipCost = 0) {
  const revenue = price + shipFee;
  const fee = Math.round((price * platformPct) / 100);
  return { revenue, cost, fee, shipCost, contribution: revenue - cost - fee - shipCost };
}

function getOrderFinancials(order) {
  let cost = num(order.cost);
  if (order.costIncludesFixed !== false) {
    // Đơn cũ: giá vốn từng gồm phần phân bổ chi phí cố định – trừ ra để không tính trùng.
    const estOrders = setting("estOrders");
    const legacy = estOrders > 0 ? Math.round((setting("rent") + setting("electric")) / estOrders) : 0;
    cost = Math.max(0, cost - num(order.fixedAllocated ?? legacy, legacy));
  }
  return orderContribution(num(order.price), cost, num(order.platformPct), num(order.shipFee), num(order.shipCost));
}

function updateOrderPreview() {
  const price = inputNum("ord_price");
  const ship = inputNum("ord_ship");
  const { revenue, contribution, fee } = orderContribution(price, inputNum("ord_cogs"), inputNum("ord_platform_pct"), ship, inputNum("ord_ship_cost"));
  const debt = Math.max(0, revenue - inputNum("ord_deposit"));
  $("orderPreview").innerHTML = price > 0
    ? `Tổng đơn: <strong class="text-slate-900">${fmtVND(revenue)}</strong> · Phí kênh: <strong class="text-amber-700">${fmtVND(fee)}</strong> · Còn phải thu: <strong class="text-sky-700">${fmtVND(debt)}</strong> · Lãi đóng góp: <strong class="${contribution >= 0 ? "text-emerald-700" : "text-rose-600"}">${fmtVND(contribution)}</strong>`
    : "Chọn mẫu hoặc nhập giá để xem tổng đơn và lãi đóng góp.";
}

function saveOrder(event) {
  event?.preventDefault();
  const code = $("ord_code").value.trim();
  const prodId = $("ord_product_select").value;
  const p = findProduct(prodId);
  const channel = $("ord_channel").value;
  const platformPct = inputNum("ord_platform_pct");
  const customer = $("ord_customer").value.trim();
  const receiver = $("ord_receiver").value.trim();
  const date = $("ord_date").value;
  const price = inputNum("ord_price");
  const shipFee = inputNum("ord_ship");
  const shipCost = inputNum("ord_ship_cost");
  const deposit = inputNum("ord_deposit");
  const cost = inputNum("ord_cogs");
  const status = $("ord_status").value;
  const note = $("ord_note").value.trim();

  const fail = (msg, field) => { toast(msg, "error"); field && $(field).focus(); };
  if (!customer) return fail("Vui lòng nhập tên khách đặt.", "ord_customer");
  if (price <= 0) return fail("Giá thu khách phải lớn hơn 0.", "ord_price");
  if (!date) return fail("Vui lòng chọn ngày hẹn giao.", "ord_date");
  if (!code) return fail("Mã đơn đang trống.", "ord_code");
  if (findOrder(code)) return fail(`Mã đơn ${code} đã tồn tại.`, "ord_code");
  if ([shipFee, shipCost, deposit, cost].some((v) => v < 0)) return fail("Các số tiền không được âm.");
  if (platformPct < 0 || platformPct >= 100) return fail("Phí kênh phải từ 0 đến dưới 100%.", "ord_platform_pct");
  if (deposit > price + shipFee) return fail("Số tiền đã thu/cọc lớn hơn tổng đơn.", "ord_deposit");

  const usedItems = [];
  if (p) {
    for (const req of p.items) {
      const inv = findInventory(req.matId);
      if (!inv) return fail(`Không tìm thấy nguyên liệu “${req.name}” trong kho. Chưa lưu đơn.`);
      const available = getAvailableStock(inv);
      if (available < num(req.qty)) {
        return fail(`Không đủ tồn kho: ${inv.name} (${inv.color}). Cần ${fmtQty(req.qty)} ${inv.retailUnit}, còn ${fmtQty(available)} ${inv.retailUnit}.`);
      }
      usedItems.push({ matId: inv.id, name: inv.name, color: inv.color, qty: num(req.qty), unit: inv.retailUnit });
    }
  }
  usedItems.forEach((req) => {
    const inv = findInventory(req.matId);
    inv.totalRetailOut = round2(inv.totalRetailOut + req.qty);
  });

  store.orders.push({
    code, date, productId: prodId, item: p ? `${p.name} (${p.size})` : "Hoa thiết kế theo yêu cầu",
    channel, platformPct, customer, receiver, price, shipFee, shipCost, deposit, cost, status, note,
    usedItems, fixedAllocated: num(p?.fixedAllocated), costIncludesFixed: false, createdAt: new Date().toISOString(),
  });

  const today = todayISO();
  if (deposit > 0) {
    store.cashFlow.push({
      type: "THU",
      desc: platformPct > 0 ? `Thu đơn ${code} qua [${channel}] – thực nhận sau phí kênh` : `Thu/cọc đơn ${code} qua [${channel}]`,
      amount: Math.max(0, Math.round(deposit * (1 - platformPct / 100))),
      orderCode: code, date: today,
    });
  }
  if (shipCost > 0) {
    store.cashFlow.push({ type: "CHI", desc: `Chi phí giao hàng đơn ${code}`, amount: shipCost, orderCode: code, date: today });
  }

  ["ord_customer", "ord_receiver", "ord_note"].forEach((id) => { $(id).value = ""; });
  ["ord_deposit", "ord_ship", "ord_ship_cost"].forEach((id) => { $(id).value = "0"; });
  generateOrderCode();
  persist();
  toast(`Đã lưu đơn ${code}${usedItems.length ? " và trừ kho" : ""}.`);
}

function orderStatusClass(status) {
  if (status === "Hoàn tất") return "text-emerald-700 border-emerald-300 bg-emerald-50";
  if (status === "Đã cọc") return "text-sky-700 border-sky-300 bg-sky-50";
  if (status === "Còn công nợ") return "text-rose-700 border-rose-300 bg-rose-50";
  return "text-amber-700 border-amber-300 bg-amber-50";
}

function renderOrdersTable() {
  const q = $("order_search").value.trim().toLowerCase();
  const st = $("order_status_filter").value;
  const rows = store.orders
    .filter((o) => (!st || o.status === st) && (!q || `${o.code} ${o.customer} ${o.receiver} ${o.item} ${o.channel}`.toLowerCase().includes(q)))
    .sort((a, b) => b.date.localeCompare(a.date) || b.code.localeCompare(a.code));

  const tbody = $("ordersTableBody");
  if (!rows.length) {
    tbody.innerHTML = `<tr><td colspan="11" class="text-center text-slate-400 py-8">${store.orders.length ? "Không có đơn khớp bộ lọc." : "Chưa có đơn hàng."}</td></tr>`;
    return;
  }
  tbody.innerHTML = rows.map((o) => {
    const { revenue, cost, fee, contribution } = getOrderFinancials(o);
    const debt = Math.max(0, revenue - o.deposit);
    const code = esc(o.code);
    const statusKnown = CONFIG.orderStatuses.some(([v]) => v === o.status);
    return `
      <tr>
        <td class="font-bold text-indigo-700 whitespace-nowrap">${code}</td>
        <td class="text-slate-500 whitespace-nowrap">${esc(formatISODate(o.date))}</td>
        <td class="max-w-[220px]"><strong class="text-slate-800 block truncate" title="${esc(o.customer)}">${esc(o.customer)}</strong><span class="text-[11px] text-slate-400 block truncate" title="${esc(o.receiver)}">Giao: ${esc(o.receiver || "Tại shop")}</span></td>
        <td><span class="font-semibold text-slate-800 block">${esc(o.channel || "Trực tiếp")}</span><span class="text-[10px] font-bold ${o.platformPct > 0 ? "text-amber-700" : "text-slate-400"}">Phí ${fmtQty(o.platformPct)}%</span></td>
        <td class="num font-black text-slate-900">${fmtVND(revenue)}</td>
        <td class="num text-rose-500">${fmtVND(cost)}</td>
        <td class="num font-bold text-amber-700">${fmtVND(fee)}</td>
        <td class="num font-black ${contribution >= 0 ? "text-emerald-700" : "text-rose-600"}">${fmtVND(contribution)}</td>
        <td class="num font-black ${debt > 0 ? "text-sky-700" : "text-slate-400"}">${fmtVND(debt)}</td>
        <td class="text-center">
          <select data-change="order-status" data-code="${code}" aria-label="Trạng thái đơn ${code}" class="text-[11px] font-bold px-2 py-1 rounded-lg border ${orderStatusClass(o.status)}">
            ${statusKnown ? "" : `<option selected>${esc(o.status)}</option>`}
            ${CONFIG.orderStatuses.map(([v, l]) => `<option value="${esc(v)}" ${o.status === v ? "selected" : ""}>${esc(l)}</option>`).join("")}
          </select>
        </td>
        <td class="text-center whitespace-nowrap">
          <button type="button" data-action="invoice-open" data-code="${code}" class="btn-soft-indigo btn-sm" title="In hóa đơn"><i class="fa-solid fa-print" aria-hidden="true"></i><span class="sr-only">In bill</span></button>
          <button type="button" data-action="order-collect" data-code="${code}" class="btn-soft-emerald btn-sm" ${debt > 0 ? "" : "disabled"} title="Thu thêm tiền"><i class="fa-solid fa-hand-holding-dollar" aria-hidden="true"></i><span class="sr-only">Thu thêm</span></button>
          <button type="button" data-action="order-delete" data-code="${code}" class="btn-icon" aria-label="Xóa đơn ${code}"><i class="fa-solid fa-trash" aria-hidden="true"></i></button>
        </td>
      </tr>`;
  }).join("");
}

function updateOrderStatus(code, value) {
  const o = findOrder(code);
  if (!o) return;
  o.status = value;
  persist();
}

async function collectOrderPayment(code) {
  const o = findOrder(code);
  if (!o) return;
  const debt = Math.max(0, o.price + o.shipFee - o.deposit);
  if (debt <= 0) return toast("Đơn này đã thu đủ tiền.", "info");
  const raw = await ask({ title: `Thu thêm đơn ${o.code}`, message: `Còn phải thu ${fmtVND(debt)}. Nhập số tiền vừa nhận (đ):`, input: true, value: String(debt), okText: "Ghi nhận" });
  if (raw === null) return;
  const amount = num(String(raw).replace(/[.\s₫đ]/g, ""));
  if (amount <= 0 || amount > debt) return toast("Số tiền thu thêm không hợp lệ.", "error");
  o.deposit = Math.round(o.deposit + amount);
  if (o.deposit >= o.price + o.shipFee && o.status === "Còn công nợ") o.status = "Hoàn tất";
  store.cashFlow.push({
    type: "THU",
    desc: o.platformPct > 0 ? `Thu thêm đơn ${o.code} – thực nhận sau phí kênh` : `Thu thêm đơn ${o.code}`,
    amount: Math.max(0, Math.round(amount * (1 - o.platformPct / 100))),
    orderCode: o.code, date: todayISO(),
  });
  persist();
  toast(`Đã ghi nhận ${fmtVND(amount)} cho đơn ${o.code}.`);
}

function restoreOrderInventory(order) {
  const items = Array.isArray(order.usedItems) && order.usedItems.length
    ? order.usedItems
    : (findProduct(order.productId)?.items || []);
  items.forEach((req) => {
    const inv = findInventory(req.matId);
    if (inv) inv.totalRetailOut = Math.max(0, round2(inv.totalRetailOut - num(req.qty)));
  });
}

async function deleteOrder(code) {
  const o = findOrder(code);
  if (!o) return;
  const ok = await ask({
    title: `Xóa đơn ${o.code}?`,
    message: "Nguyên liệu đã trừ sẽ được hoàn lại kho và các khoản thu/chi gắn với đơn này sẽ bị xóa khỏi sổ quỹ.",
    okText: "Xóa đơn", danger: true,
  });
  if (!ok) return;
  restoreOrderInventory(o);
  const codeRe = new RegExp(`(^|[^\\w-])${o.code.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\w-])`);
  store.cashFlow = store.cashFlow.filter((c) => (c.orderCode ? c.orderCode !== o.code : !codeRe.test(c.desc)));
  store.orders = store.orders.filter((x) => x.code !== o.code);
  generateOrderCode();
  persist();
  toast(`Đã xóa đơn ${o.code}.`);
}

/* ============================== HÓA ĐƠN ============================== */
function openInvoiceModal(code) {
  const o = findOrder(code);
  if (!o) return;
  const total = o.price + o.shipFee;
  const debt = Math.max(0, total - o.deposit);
  const set = (id, v) => { $(id).textContent = v; };
  set("inv_code_display", `Mã đơn: ${o.code}`);
  set("inv_cust_name", o.customer || "Khách lẻ");
  set("inv_recv_name", o.receiver || "Nhận tại shop");
  set("inv_delivery_date", formatISODate(o.date));
  set("inv_channel_name", o.channel || "Trực tiếp");
  set("inv_card_note", o.note || "(Không có ghi chú)");
  set("inv_prod_id", o.productId || "—");
  set("inv_prod_name", o.item || "Hoa thiết kế");
  set("inv_prod_price", fmtVND(o.price));
  set("inv_subtotal", fmtVND(o.price));
  set("inv_ship_fee", fmtVND(o.shipFee));
  set("inv_total_order", fmtVND(total));
  set("inv_paid", fmtVND(o.deposit));
  set("inv_remain_debt", debt > 0 ? fmtVND(debt) : "Đã thanh toán đủ");

  const qrBox = $("qrPaymentBox");
  qrBox.hidden = debt <= 0;
  if (debt > 0) {
    const { code: bank, account, name } = CONFIG.bank;
    const params = new URLSearchParams({ amount: String(Math.round(debt)), addInfo: o.code, accountName: name });
    $("vietQrImg").src = `https://img.vietqr.io/image/${bank}-${account}-compact.png?${params}`;
  }
  $("invoiceModal").hidden = false;
  $("invoiceModal").querySelector("[data-action='invoice-print']").focus();
}
function closeInvoiceModal() {
  $("invoiceModal").hidden = true;
}
function printInvoice() {
  document.body.classList.add("printing-invoice");
  const done = () => document.body.classList.remove("printing-invoice");
  window.addEventListener("afterprint", done, { once: true });
  window.print();
  setTimeout(done, 1000);
}

/* ============================== SỔ QUỸ & LÃI LỖ ============================== */
function addCashEntry(event) {
  event?.preventDefault();
  const type = $("cash_type").value;
  const desc = $("cash_desc").value.trim();
  const amount = inputNum("cash_amount");
  if (!desc || amount <= 0) return toast("Vui lòng nhập nội dung và số tiền > 0.", "error");
  store.cashFlow.push({ type, desc, amount, date: $("cash_date").value || todayISO() });
  $("cash_desc").value = "";
  $("cash_amount").value = "";
  persist();
  toast(`Đã ghi ${type === "THU" ? "thu" : "chi"} ${fmtVND(amount)}.`);
}

async function deleteCashEntry(idx) {
  const c = store.cashFlow[idx];
  if (!c) return;
  const msg = `${c.type} ${fmtVND(c.amount)} – ${c.desc}${c.orderCode ? `\nKhoản này gắn với đơn ${c.orderCode}.` : ""}`;
  if (!(await ask({ title: "Xóa khoản sổ quỹ?", message: msg, okText: "Xóa", danger: true }))) return;
  store.cashFlow.splice(idx, 1);
  persist();
}

function shiftMonth(iso, step) {
  const [y, m] = iso.split("-").map(Number);
  const d = new Date(y, m - 1 + step, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

function renderCashFlowAndPnL() {
  const balance = store.cashFlow.reduce((s, c) => s + (c.type === "THU" ? c.amount : -c.amount), 0);
  $("cf_cash_balance").textContent = `Tồn quỹ: ${fmtVND(balance)}`;
  $("cf_cash_balance").className = `badge text-xs ${balance >= 0 ? "bg-emerald-50 text-emerald-700 border-emerald-200" : "bg-rose-50 text-rose-700 border-rose-200"}`;
  if (!$("cash_date").value) $("cash_date").value = todayISO();

  const entries = store.cashFlow.map((c, idx) => ({ c, idx })).reverse();
  $("cashEntriesBox").innerHTML = entries.length ? entries.map(({ c, idx }) => `
    <div class="py-2 flex justify-between items-center gap-2">
      <div class="min-w-0">
        <span class="font-bold mr-1 ${c.type === "THU" ? "text-emerald-600" : "text-rose-600"}">[${c.type}]</span>
        <span class="text-slate-700 font-medium break-words">${esc(c.desc)}</span>
        ${c.date ? `<span class="text-[10px] text-slate-400 ml-1 whitespace-nowrap">${esc(formatISODate(c.date))}</span>` : ""}
      </div>
      <div class="flex items-center gap-1 flex-shrink-0">
        <span class="font-bold tabular-nums ${c.type === "THU" ? "text-emerald-700" : "text-rose-600"}">${c.type === "THU" ? "+" : "−"}${fmtVND(c.amount)}</span>
        <button type="button" data-action="cash-delete" data-idx="${idx}" class="btn-icon w-7 h-7" aria-label="Xóa khoản này"><i class="fa-solid fa-xmark" aria-hidden="true"></i></button>
      </div>
    </div>`).join("") : '<p class="py-6 text-center text-slate-400">Chưa có khoản thu/chi.</p>';

  const month = ui.pnlMonth;
  $("pnl_month").value = month;
  const [yy, mm] = month.split("-");
  $("pnl_month_label").textContent = `Tháng ${mm}/${yy}`;

  const monthly = store.orders.filter((o) => o.date.slice(0, 7) === month);
  let totalRev = 0, totalCOGS = 0, totalFee = 0, totalShip = 0, totalCollected = 0;
  monthly.forEach((o) => {
    const f = getOrderFinancials(o);
    totalRev += f.revenue; totalCOGS += f.cost; totalFee += f.fee; totalShip += f.shipCost; totalCollected += o.deposit;
  });
  const rent = setting("rent"), elec = setting("electric"), debtMonthly = setting("debtMonthly");
  const contribution = totalRev - totalCOGS - totalFee - totalShip;
  const fixedOps = rent + elec;
  const netProfit = contribution - fixedOps;

  $("cf_total_rev").textContent = fmtVND(totalRev);
  $("cf_total_platform_fee").textContent = fmtVND(totalFee);
  $("cf_total_gross_profit").textContent = fmtVND(contribution);
  $("cf_total_collected").textContent = fmtVND(totalCollected);

  const row = (label, value, cls = "", indent = true) =>
    `<div class="flex justify-between gap-2 py-1.5 border-b border-slate-100 ${indent ? "pl-3 text-slate-600" : "font-semibold"}"><span>${label}</span><span class="font-bold tabular-nums ${cls}">${value}</span></div>`;
  $("pnlSummaryBox").innerHTML = `
    ${row(`1. Doanh thu đơn hàng <span class="text-slate-400 font-normal">(${monthly.length} đơn)</span>`, fmtVND(totalRev), "text-slate-900 font-black", false)}
    ${row("(−) Giá vốn biến đổi (hoa/vật tư + công)", `(${fmtVND(totalCOGS)})`, "text-rose-600")}
    ${row("(−) Phí kênh bán hàng", `(${fmtVND(totalFee)})`, "text-amber-700")}
    ${row("(−) Chi phí giao hàng shop trả", `(${fmtVND(totalShip)})`, "text-orange-700")}
    <div class="flex justify-between py-2 font-black text-slate-800 bg-slate-50 px-3 rounded-lg my-1"><span>2. Lãi đóng góp</span><span class="tabular-nums ${contribution >= 0 ? "text-emerald-700" : "text-rose-600"}">${fmtVND(contribution)}</span></div>
    ${row("(−) Tiền thuê mặt bằng", `(${fmtVND(rent)})`, "text-rose-600")}
    ${row("(−) Tiền điện tủ hoa", `(${fmtVND(elec)})`, "text-rose-600")}
    <div class="flex justify-between py-2.5 mt-1 border-t-2 border-slate-900 font-black text-sm ${netProfit >= 0 ? "bg-emerald-50" : "bg-rose-50"} px-3 rounded-lg"><span>3. Lãi ròng tháng</span><span class="tabular-nums ${netProfit >= 0 ? "text-emerald-800" : "text-rose-700"}">${fmtVND(netProfit)}</span></div>
    <p class="text-[10px] text-slate-400 pt-1">Mặt bằng, điện lấy từ ô “Chi phí &amp; mục tiêu” ở Bước 1.</p>`;

  const obligation = fixedOps + debtMonthly;
  const sample = monthly.length ? monthly : store.orders;
  const avg = sample.length ? sample.reduce((s, o) => s + getOrderFinancials(o).contribution, 0) / sample.length : NaN;
  const breakEven = avg > 0 ? Math.ceil(obligation / avg) : NaN;
  const [py, pm] = month.split("-").map(Number);
  const daysInMonth = new Date(py, pm, 0).getDate();
  const progress = Number.isFinite(breakEven) ? Math.min(100, Math.round((monthly.length / breakEven) * 100)) : 0;

  $("debtAnalysisBox").innerHTML = `
    <div class="bg-rose-50 border border-rose-200 p-3 rounded-xl space-y-1.5">
      <div class="flex justify-between"><span>Tiền mặt bằng</span><strong class="text-slate-800 tabular-nums">${fmtVND(rent)}</strong></div>
      <div class="flex justify-between"><span>Tiền điện tủ hoa</span><strong class="text-slate-800 tabular-nums">${fmtVND(elec)}</strong></div>
      <div class="flex justify-between font-bold text-rose-700 border-t border-rose-200 pt-1"><span>Trả nợ mỗi tháng</span><strong class="tabular-nums">${fmtVND(debtMonthly)}</strong></div>
      <div class="flex justify-between font-black text-slate-900 border-t border-rose-300 pt-1 text-sm"><span>Cần tối thiểu</span><span class="text-rose-700 tabular-nums">${fmtVND(obligation)}</span></div>
    </div>
    <div class="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-1.5">
      <p>• Lãi đóng góp bình quân: <strong>${Number.isFinite(avg) ? fmtVND(avg) + " / đơn" : "chưa có dữ liệu"}</strong>${!monthly.length && store.orders.length ? ' <span class="text-slate-400">(theo toàn bộ đơn)</span>' : ""}</p>
      ${Number.isFinite(breakEven) ? `
        <p>• Để trả đủ nhà + điện + nợ cần:</p>
        <p class="text-base font-black text-indigo-700 text-center py-1">🎯 ${breakEven} đơn / tháng <span class="text-xs font-bold text-slate-500">(≈ ${fmtQty(breakEven / daysInMonth)} đơn/ngày)</span></p>
        <div class="h-2 bg-white rounded-full overflow-hidden border border-slate-200"><div class="h-full ${progress >= 100 ? "bg-emerald-600" : "bg-indigo-600"}" style="width:${progress}%"></div></div>
        <p class="text-[11px] text-slate-500 text-center">Đã đạt ${monthly.length}/${breakEven} đơn (${progress}%)</p>`
        : `<p class="text-rose-700 font-semibold">Lãi đóng góp bình quân ≤ 0 – cần xem lại giá bán hoặc giá vốn trước khi tính số đơn mục tiêu.</p>`}
    </div>`;
}

/* ============================== KHO ============================== */
function autoCalcBulkAndRetail() {
  const unitPrice = inputNum("inv_in_bulk_unit_price");
  const qty = inputNum("inv_in_bulk_qty");
  const ratio = inputNum("inv_conversion_ratio");
  const bulkUnit = $("inv_in_bulk_unit").value;
  const retailUnit = $("inv_in_retail_unit").value;
  $("lbl_conv_text").textContent = `${retailUnit} (1 ${bulkUnit} = ${fmtQty(ratio)} ${retailUnit})`;
  const totalBulkCost = Math.round(unitPrice * qty);
  const retailCost = ratio > 0 ? Math.round(unitPrice / ratio) : NaN;
  $("preview_total_bulk_cost").textContent = fmtVND(totalBulkCost);
  $("preview_retail_cost").textContent = Number.isFinite(retailCost) ? `${fmtVND(retailCost)} / ${retailUnit}` : "—";
  return { totalBulkCost, retailCost };
}

function addStock(event) {
  event?.preventDefault();
  const inDate = $("inv_in_date").value || todayISO();
  const name = $("inv_in_name").value.trim();
  const color = $("inv_in_color").value.trim() || "Tiêu chuẩn";
  const supplier = $("inv_in_supplier").value.trim() || "Chưa rõ";
  const cat = $("inv_in_cat").value;
  const bulkUnit = $("inv_in_bulk_unit").value;
  const retailUnit = $("inv_in_retail_unit").value;
  const unitPrice = inputNum("inv_in_bulk_unit_price");
  const bulkQty = inputNum("inv_in_bulk_qty");
  const ratio = inputNum("inv_conversion_ratio");
  const minStock = num($("inv_min_stock").value, NaN);

  if (!name) { $("inv_in_name").focus(); return toast("Vui lòng nhập tên hoa / vật tư.", "error"); }
  if (unitPrice <= 0 || bulkQty <= 0) return toast("Giá sỉ và số lượng sỉ phải lớn hơn 0.", "error");
  if (ratio <= 0) { $("inv_conversion_ratio").focus(); return toast("Quy cách quy đổi phải lớn hơn 0.", "error"); }
  if (!Number.isFinite(minStock) || minStock < 0) return toast("Tồn tối thiểu phải từ 0 trở lên.", "error");

  const { totalBulkCost, retailCost } = autoCalcBulkAndRetail();
  const addedRetailQty = round2(bulkQty * ratio);
  const lc = (s) => String(s || "").trim().toLowerCase();
  const exist = store.inventory.find((i) => lc(i.name) === lc(name) && lc(i.color) === lc(color) && lc(i.supplier) === lc(supplier) && i.retailUnit === retailUnit);

  if (exist) {
    const oldStock = Math.max(0, getAvailableStock(exist));
    const combined = oldStock + addedRetailQty;
    exist.retailCost = combined > 0 ? Math.round((oldStock * exist.retailCost + addedRetailQty * retailCost) / combined) : retailCost;
    exist.totalRetailIn = round2(exist.totalRetailIn + addedRetailQty);
    Object.assign(exist, { ratio, bulkUnit, retailUnit, inDate, minStock, cat });
  } else {
    store.inventory.push({
      id: nextId("NL", store.inventory, "id", 2), name, color, supplier, cat, bulkUnit, retailUnit, ratio,
      retailCost, totalRetailIn: addedRetailQty, totalRetailOut: 0, wasteQty: 0, minStock, inDate,
    });
  }
  store.cashFlow.push({ type: "CHI", desc: `Nhập sỉ ${fmtQty(bulkQty)} ${bulkUnit} ${name} (${color}) từ ${supplier}`, amount: totalBulkCost, date: inDate });
  $("inv_in_name").value = "";
  persist();
  toast(`Đã nhập ${fmtQty(bulkQty)} ${bulkUnit} ${name} (+${fmtQty(addedRetailQty)} ${retailUnit})${exist ? " – đã cộng dồn & tính giá bình quân" : ""}.`);
  $("inv_in_name").focus();
}

async function markInventoryWaste(id) {
  const item = findInventory(id);
  if (!item) return;
  const available = getAvailableStock(item);
  if (available <= 0) return toast("Nguyên liệu này không còn tồn khả dụng.", "info");
  const raw = await ask({ title: `Hư / hủy: ${item.name}`, message: `Nhập số lượng hư/hủy (tối đa ${fmtQty(available)} ${item.retailUnit}):`, input: true, value: "1", okText: "Ghi nhận" });
  if (raw === null) return;
  const qty = num(raw);
  if (qty <= 0 || qty > available) return toast("Số lượng hư/hủy không hợp lệ.", "error");
  item.wasteQty = round2(item.wasteQty + qty);
  persist();
}

async function editMinStock(id) {
  const item = findInventory(id);
  if (!item) return;
  const raw = await ask({ title: `Tồn tối thiểu: ${item.name}`, message: `Cảnh báo khi tồn ≤ mức này (${item.retailUnit}):`, input: true, value: String(item.minStock), okText: "Lưu" });
  if (raw === null) return;
  const val = num(raw, NaN);
  if (!Number.isFinite(val) || val < 0) return toast("Mức tồn tối thiểu không hợp lệ.", "error");
  item.minStock = val;
  persist();
}

async function deleteInventoryItem(id) {
  const item = findInventory(id);
  if (!item) return;
  const inProducts = store.products.filter((p) => p.items.some((it) => it.matId === id)).map((p) => p.id);
  const inRecipe = store.recipeLines.some((l) => l.matId === id);
  if (inProducts.length || inRecipe) {
    return toast(`Không xóa được ${item.name}: đang dùng trong ${inProducts.length ? "mã " + inProducts.join(", ") : ""}${inProducts.length && inRecipe ? " và " : ""}${inRecipe ? "bảng tính giá" : ""}.`, "error");
  }
  if (!(await ask({ title: `Xóa ${item.id} – ${item.name}?`, message: "Chỉ xóa dòng tồn kho. Các khoản chi nhập hàng đã ghi trong sổ quỹ vẫn giữ nguyên.", okText: "Xóa", danger: true }))) return;
  store.inventory = store.inventory.filter((i) => i.id !== id);
  persist();
}

function renderLowStockBadge() {
  const count = store.inventory.filter((i) => getAvailableStock(i) <= i.minStock).length;
  $$("[data-low-stock-badge]").forEach((b) => { b.textContent = count; b.hidden = count === 0; });
}

function renderInventoryTable() {
  const q = $("inv_search").value.trim().toLowerCase();
  const lowOnly = $("inv_low_only").checked;
  const rows = store.inventory.filter((item) => {
    const isLow = getAvailableStock(item) <= item.minStock;
    return (!lowOnly || isLow) && (!q || `${item.id} ${item.name} ${item.color} ${item.supplier} ${item.cat}`.toLowerCase().includes(q));
  });

  const tbody = $("inventoryTableBody");
  tbody.innerHTML = rows.length ? rows.map((item) => {
    const stock = getAvailableStock(item);
    const isLow = stock <= item.minStock;
    const id = esc(item.id);
    return `
      <tr>
        <td class="font-bold text-slate-500 whitespace-nowrap">${id}</td>
        <td class="font-bold text-slate-800">${esc(item.name)}</td>
        <td><span class="badge bg-pink-50 text-pink-700 border-pink-200">${esc(item.color)}</span></td>
        <td class="font-semibold text-indigo-800">${esc(item.supplier)}</td>
        <td><span class="badge bg-slate-100 text-slate-600 border-slate-200">${esc(item.cat)}</span></td>
        <td class="text-center whitespace-nowrap"><span class="text-indigo-700 font-bold">${esc(item.bulkUnit)}</span> / <span class="text-emerald-700 font-bold">${esc(item.retailUnit)}</span><div class="text-[10px] text-slate-400">1 = ${fmtQty(item.ratio)}</div></td>
        <td class="num font-black text-emerald-700">${fmtVND(item.retailCost)}</td>
        <td class="num font-bold text-slate-700">${fmtQty(item.totalRetailIn)}</td>
        <td class="num font-bold text-rose-600">${fmtQty(item.totalRetailOut)}</td>
        <td class="num font-bold text-orange-600">${fmtQty(item.wasteQty)}</td>
        <td class="num font-black text-sm whitespace-nowrap ${isLow ? "text-rose-600 bg-rose-50" : "text-emerald-700"}">${fmtQty(stock)} ${esc(item.retailUnit)}</td>
        <td class="num font-bold text-indigo-700 whitespace-nowrap">${item.ratio > 0 ? fmtQty(stock / item.ratio) : "—"} ${esc(item.bulkUnit)}</td>
        <td class="text-center"><span class="badge ${isLow ? "bg-rose-100 text-rose-700 border-rose-200" : "bg-emerald-100 text-emerald-700 border-emerald-200"}">${isLow ? "Cần nhập thêm" : "Đủ dùng"}</span><div class="text-[10px] text-slate-400 mt-0.5">Min: ${fmtQty(item.minStock)}</div></td>
        <td class="text-center whitespace-nowrap">
          <button type="button" data-action="inv-waste" data-id="${id}" class="btn btn-sm text-orange-700 hover:bg-orange-50">Hư/Hủy</button>
          <button type="button" data-action="inv-min" data-id="${id}" class="btn btn-sm text-indigo-600 hover:bg-indigo-50">Đặt min</button>
          <button type="button" data-action="inv-delete" data-id="${id}" class="btn-icon w-7 h-7" aria-label="Xóa ${esc(item.name)}"><i class="fa-solid fa-trash" aria-hidden="true"></i></button>
        </td>
      </tr>`;
  }).join("") : `<tr><td colspan="14" class="text-center text-slate-400 py-8">${store.inventory.length ? "Không có nguyên liệu khớp bộ lọc." : "Kho trống."}</td></tr>`;

  const uniq = (arr) => [...new Set(arr.filter(Boolean))].sort((a, b) => a.localeCompare(b, "vi"));
  $("inv_name_list").innerHTML = uniq(store.inventory.map((i) => i.name)).map((n) => `<option value="${esc(n)}">`).join("");
  $("inv_supplier_list").innerHTML = uniq(store.inventory.map((i) => i.supplier)).map((n) => `<option value="${esc(n)}">`).join("");
}

/* ============================== XUẤT EXCEL ============================== */
let xlsxPromise = null;
function loadXLSX() {
  if (window.XLSX) return Promise.resolve(window.XLSX);
  xlsxPromise ||= new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = CONFIG.xlsxUrl;
    s.integrity = CONFIG.xlsxIntegrity;
    s.crossOrigin = "anonymous";
    s.referrerPolicy = "no-referrer";
    s.onload = () => resolve(window.XLSX);
    s.onerror = () => { xlsxPromise = null; reject(new Error("Không tải được thư viện Excel")); };
    document.head.append(s);
  });
  return xlsxPromise;
}

async function exportMasterExcel() {
  let XLSX;
  try {
    toast("Đang chuẩn bị file Excel…", "info");
    XLSX = await loadXLSX();
  } catch {
    return toast("Không tải được thư viện Excel. Kiểm tra kết nối mạng.", "error");
  }
  const wb = XLSX.utils.book_new();
  const sheet = (rows, name) => XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows.length ? rows : [{ "Ghi chú": "Chưa có dữ liệu" }]), name);

  sheet(store.inventory.map((i) => ({
    "Mã NL": i.id, "Tên nguyên liệu": i.name, "Màu sắc": i.color, "Nơi nhập": i.supplier, "Phân loại": i.cat,
    "ĐVT sỉ": i.bulkUnit, "ĐVT lẻ": i.retailUnit, "Quy cách": i.ratio, "Giá vốn BQ/lẻ": i.retailCost,
    "Tổng nhập lẻ": i.totalRetailIn, "Đã dùng cho đơn": i.totalRetailOut, "Hư/hủy": i.wasteQty,
    "Tồn tối thiểu": i.minStock, "Tồn khả dụng": getAvailableStock(i), "Ngày nhập gần nhất": i.inDate || "",
  })), "Kho_Si_Le");

  sheet(store.products.map((p) => ({
    "Mã SP": p.id, "Tên mẫu": p.name, "Size": p.size, "Giá vốn biến đổi": p.cogs,
    "Chi phí định giá": p.pricingCost || p.cogs, "Giá bán": p.suggestedPrice,
    "Thành phần": p.items.map((it) => `${it.name} (${it.color || "Tiêu chuẩn"}): ${it.qty} ${it.unit}`).join("; "),
  })), "San_Pham");

  sheet(store.orders.map((o) => {
    const { revenue, cost, fee, contribution } = getOrderFinancials(o);
    return {
      "Mã đơn": o.code, "Ngày giao": o.date, "Mã mẫu": o.productId, "Sản phẩm": o.item, "Kênh bán": o.channel,
      "Phí kênh %": o.platformPct, "Người đặt": o.customer, "Người nhận": o.receiver, "Tổng đơn": revenue,
      "Ship thu khách": o.shipFee, "Shop trả ship": o.shipCost, "Giá vốn biến đổi": cost, "Phí kênh": fee,
      "Lãi đóng góp": contribution, "Đã thu": o.deposit, "Còn phải thu": Math.max(0, revenue - o.deposit),
      "Trạng thái": o.status, "Ghi chú": o.note || "",
    };
  }), "Don_Hang");

  sheet(store.cashFlow.map((c) => ({
    "Ngày": c.date || "", "Loại": c.type, "Nội dung": c.desc, "Số tiền": c.type === "THU" ? c.amount : -c.amount, "Mã đơn": c.orderCode || "",
  })), "So_Quy");

  sheet(store.plans.map((p) => ({
    "Loại kế hoạch": p.type === "week" ? "Tuần" : p.type === "month" ? "Tháng" : "Năm", "Ngày / hạn": p.date,
    "Công việc": p.title, "Nhóm": p.category, "Ưu tiên": p.priority, "Trạng thái": p.status, "Chi tiết": p.details,
  })), "Ke_Hoach");

  XLSX.writeFile(wb, `KimFlora_${todayISO()}.xlsx`);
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
  let saved = readJSON(STORAGE.guide, {});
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
        if (!writeJSON(STORAGE.guide, next)) { status.textContent = "Chưa lưu được. Nội dung vẫn còn trong ô chỉnh sửa."; return; }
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
  $("guideAdd").addEventListener("click", () => addSection("finance-custom-" + uuid(), true).scrollIntoView({ block: "start" }));
}

/* ============================== SỰ KIỆN ============================== */
const ACTIONS = {
  go: (el) => go(el.dataset.target),
  sync: () => requestSync(),
  lock: () => lockAppNow(),
  security: () => openSecurity(),
  "security-close": () => $("securityDialog").close(),
  "cloud-key-toggle": () => { const f = $("sec_cloud_key"); f.type = f.type === "password" ? "text" : "password"; },
  "cloud-key-generate": () => generateAndCopyCloudKey(),
  "wipe-device": () => wipeDevice(),
  "export-excel": () => exportMasterExcel(),
  "conflict-cloud": () => resolveConflict("cloud"),
  "conflict-local": () => resolveConflict("local"),

  "plan-mode": (el) => setPlanMode(el.dataset.mode),
  "plan-move": (el) => movePlanPeriod(Number(el.dataset.step)),
  "plan-today": () => goPlanToday(),
  "plan-reset": () => resetPlanForm(false),
  "plan-toggle": (el) => togglePlanStatus(el.dataset.id),
  "plan-edit": (el) => editPlanItem(el.dataset.id),
  "plan-delete": (el) => deletePlanItem(el.dataset.id),

  step: (el) => go("sales", el.dataset.step),
  "quick-qty": (el) => { $("add_recipe_qty").value = el.dataset.qty; },
  "recipe-add": () => addRecipeLineFromInventory(),
  "recipe-remove": (el) => { store.recipeLines.splice(Number(el.dataset.idx), 1); persist(); },
  "product-save": () => saveProductFromRecipe(),
  "product-delete": (el) => deleteProduct(el.dataset.id),
  "product-quote": (el) => copyProductQuote(el.dataset.id),
  "product-order": (el) => orderFromProduct(el.dataset.id),

  "invoice-open": (el) => openInvoiceModal(el.dataset.code),
  "invoice-close": () => closeInvoiceModal(),
  "invoice-print": () => printInvoice(),
  "order-collect": (el) => collectOrderPayment(el.dataset.code),
  "order-delete": (el) => deleteOrder(el.dataset.code),

  "cash-delete": (el) => deleteCashEntry(Number(el.dataset.idx)),
  "pnl-month": (el) => { ui.pnlMonth = shiftMonth(ui.pnlMonth, Number(el.dataset.step)); renderCashFlowAndPnL(); },

  "inv-waste": (el) => markInventoryWaste(el.dataset.id),
  "inv-min": (el) => editMinStock(el.dataset.id),
  "inv-delete": (el) => deleteInventoryItem(el.dataset.id),

  "calc-reset": () => { $$("[data-fc]").forEach((el) => { el.value = ""; }); renderFinanceCalculator(); },
};

const CHANGES = {
  "recipe-qty": (el) => { const l = store.recipeLines[Number(el.dataset.idx)]; if (l) { l.qty = Math.max(0, num(el.value)); persist(); } },
  "recipe-loss": (el) => { const l = store.recipeLines[Number(el.dataset.idx)]; if (l) { l.lossPct = Math.min(95, Math.max(0, num(el.value))); persist(); } },
  "order-status": (el) => updateOrderStatus(el.dataset.code, el.value),
};

function bindEvents() {
  document.addEventListener("click", (e) => {
    const el = e.target.closest("[data-action]");
    if (!el || el.disabled) return;
    const fn = ACTIONS[el.dataset.action];
    if (fn) { e.preventDefault(); fn(el, e); }
  });
  document.addEventListener("change", (e) => {
    const el = e.target.closest("[data-change]");
    if (el && CHANGES[el.dataset.change]) CHANGES[el.dataset.change](el, e);
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !$("invoiceModal").hidden) closeInvoiceModal();
  });
  $("invoiceModal").addEventListener("click", (e) => { if (e.target === e.currentTarget) closeInvoiceModal(); });

  $("authForm").addEventListener("submit", unlockPrivateApp);
  $("pinForm").addEventListener("submit", changePin);
  $("cloudKeyForm").addEventListener("submit", saveCloudKey);
  $("financeGuideNav").addEventListener("click", (e) => {
    const a = e.target.closest("a[href^='#']");
    const target = a && document.getElementById(a.hash.slice(1));
    if (target) { e.preventDefault(); target.scrollIntoView({ behavior: "smooth", block: "start" }); }
  });
  $("planForm").addEventListener("submit", savePlanItem);
  $("orderForm").addEventListener("submit", saveOrder);
  $("cashForm").addEventListener("submit", addCashEntry);
  $("stockForm").addEventListener("submit", addStock);

  const rerenderPlanner = debounce(renderPlannerPage, 120);
  $("plan_search").addEventListener("input", rerenderPlanner);
  $("plan_status_filter").addEventListener("change", renderPlannerPage);
  $("product_search").addEventListener("input", debounce(renderProductsGrid, 120));
  $("order_search").addEventListener("input", debounce(renderOrdersTable, 120));
  $("order_status_filter").addEventListener("change", renderOrdersTable);
  $("inv_search").addEventListener("input", debounce(renderInventoryTable, 120));
  $("inv_low_only").addEventListener("change", renderInventoryTable);

  $("ord_channel").addEventListener("change", onChannelChange);
  $("ord_product_select").addEventListener("change", autoFillOrderFromProduct);
  $("ord_date").addEventListener("change", generateOrderCode);
  ["ord_price", "ord_ship", "ord_ship_cost", "ord_deposit", "ord_cogs", "ord_platform_pct"].forEach((id) => $(id).addEventListener("input", updateOrderPreview));

  ["inv_in_bulk_unit_price", "inv_in_bulk_qty", "inv_conversion_ratio"].forEach((id) => $(id).addEventListener("input", autoCalcBulkAndRetail));
  ["inv_in_bulk_unit", "inv_in_retail_unit"].forEach((id) => $(id).addEventListener("change", autoCalcBulkAndRetail));
  $("inv_in_name").addEventListener("change", () => {
    const match = store.inventory.find((i) => i.name.toLowerCase() === $("inv_in_name").value.trim().toLowerCase());
    if (!match) return;
    // Gợi ý lại thông số lần nhập trước của nguyên liệu này.
    $("inv_in_color").value ||= match.color;
    $("inv_in_supplier").value ||= match.supplier;
    $("inv_in_cat").value = match.cat;
    $("inv_in_bulk_unit").value = match.bulkUnit;
    $("inv_in_retail_unit").value = match.retailUnit;
    $("inv_conversion_ratio").value = match.ratio;
    $("inv_min_stock").value = match.minStock;
    autoCalcBulkAndRetail();
  });

  $("pnl_month").addEventListener("change", (e) => { if (e.target.value) { ui.pnlMonth = e.target.value; renderCashFlowAndPnL(); } });

  window.addEventListener("hashchange", route);
  window.addEventListener("popstate", route);
  window.addEventListener("online", () => requestSync());
  window.addEventListener("offline", () => setSyncStatus(Sync.meta.pending ? "Ngoại tuyến · đã lưu trên máy" : "Ngoại tuyến", "warn"));
  document.addEventListener("visibilitychange", () => {
    if (!systemReady) return;
    if (document.visibilityState === "hidden" && Sync.meta.pending) requestSync();
    if (document.visibilityState === "visible" && !Sync.running) scheduleSync(300);
  });
  window.addEventListener("storage", (e) => {
    // Đồng bộ giữa các tab cùng trình duyệt.
    const key = CLOUD_COLLECTIONS.find((k) => STORAGE[k] === e.key);
    if (!key || !systemReady) return;
    const value = readJSON(e.key, null);
    if (Array.isArray(value)) { store[key] = value; normalizeStore(); render(); }
  });
}

/* ============================== KHỞI ĐỘNG ============================== */
function initSystem() {
  if (systemReady) { requestSync(); return; }
  systemReady = true;
  normalizeStore();
  $("inv_in_date").value = todayISO();
  $("cash_date").value = todayISO();
  initOrderForm();
  autoCalcBulkAndRetail();
  resetPlanForm(false);
  route();
  setSyncStatus(Sync.meta.pending ? "Có thay đổi chờ đồng bộ…" : "Đang kiểm tra…", Sync.meta.pending ? "pending" : "busy");
  requestSync();
}

document.addEventListener("DOMContentLoaded", () => {
  fillShopInfo();
  initSettings();
  bindEvents();
  initFinanceCalculator();
  initFinanceGuide();
  initAutoLock();
  if (isUnlocked()) {
    setLocked(false);
    initSystem();
    renderSecurityBadge();
  } else {
    setLocked(true);
    $("app_security_key").focus();
  }
});

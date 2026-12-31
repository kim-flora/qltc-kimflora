/* =====================================================================
 * Mẫu sản phẩm & Đơn hàng & Hóa đơn
 * ===================================================================== */

/* ---------------- MẪU SẢN PHẨM ---------------- */

/* Ảnh tham chiếu riêng tư; chỉ lưu ảnh đã nén. */
const KF_REFERENCE_BUCKET = "kf-product-references";
const KF_REFERENCE_LIMIT = 6;
const KF_REFERENCE_BYTES = 240000;
let kfRefObserver = null;
let kfRefLockWatcher = null;
const KF_REF_BUSY = new Set();
function kfRefPath(id, name) {
  return [String(id), name].map(encodeURIComponent).join("/");
}
async function kfRefRequest(path, method = "GET", body, contentType, retry = true) {
  if ($("appShell").hidden) throw new Error("Cần đăng nhập để xem ảnh.");
  await ensureFreshToken();
  const res = await fetch(CONFIG.supabaseUrl + "/storage/v1/" + path, {
    method, credentials: "omit", cache: "no-store",
    headers: { apikey: CONFIG.supabaseKey, Authorization: "Bearer " + Auth.session.access_token,
      ...(contentType ? { "Content-Type": contentType } : {}),
      ...(method === "POST" && body instanceof Blob ? { "cache-control": "0", "x-upsert": "false" } : {}) },
    ...(body !== undefined ? { body } : {})
  });
  if (res.status === 401 && retry) {
    await refreshSession();
    return kfRefRequest(path, method, body, contentType, false);
  }
  if (!res.ok) throw new Error("Kho ảnh chưa sẵn sàng (" + res.status + ").");
  return res;
}
async function kfRefList(id) {
  const r = await kfRefRequest("object/list/" + KF_REFERENCE_BUCKET, "POST",
    JSON.stringify({ prefix: String(id), limit: 100, offset: 0, sortBy: { column: "created_at", order: "asc" } }), "application/json");
  const files = await r.json();
  return files.filter(f => f.id && /^[0-9a-f-]+\.(webp|jpg)$/i.test(f.name));
}
function kfReadData(file) {
  return new Promise((resolve,reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error("Không đọc được ảnh."));
    reader.readAsDataURL(file);
  });
}
async function kfCompressReference(file) {
  if (!file || !(file.type||"").startsWith("image/") || file.size > 30 * 1024 * 1024) throw new Error("Chọn ảnh hợp lệ dưới 30 MB.");
  const image = new Image();
  image.src = await kfReadData(file);
  try { await image.decode(); } catch { throw new Error("Không đọc được định dạng ảnh này. Thử ảnh JPEG hoặc PNG."); }
  if (!image.naturalWidth || !image.naturalHeight) throw new Error("Ảnh không hợp lệ.");
  const canvas = document.createElement("canvas");
  for (const max of [1080, 900, 760, 640, 480]) {
    const scale = Math.min(1, max / Math.max(image.naturalWidth,image.naturalHeight));
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    for (const quality of [.85,.75,.65,.55]) {
      let blob = await new Promise(resolve => canvas.toBlob(resolve,"image/webp",quality));
      if (!blob || blob.type !== "image/webp") blob = await new Promise(resolve => canvas.toBlob(resolve,"image/jpeg",quality));
      if (blob && blob.size <= KF_REFERENCE_BYTES) return blob;
    }
  }
  throw new Error("Không thể nén ảnh xuống dung lượng cho phép.");
}
async function kfRefData(id,name) {
  const r = await kfRefRequest("object/authenticated/" + KF_REFERENCE_BUCKET + "/" + kfRefPath(id,name));
  const b = await r.blob();
  if (!["image/webp","image/jpeg"].includes(b.type) || b.size > 1048576) throw new Error("Tệp ảnh không hợp lệ.");
  return kfReadData(b);
}
function kfRefImage(data, alt, style) {
  const img = document.createElement("img");
  img.alt = alt; img.src = data; img.style.cssText = style;
  return img;
}
function kfRefCardObserver() {
  if (!kfRefLockWatcher && "MutationObserver" in window) {
    kfRefLockWatcher = new MutationObserver(() => {
      if (!$("appShell").hidden) return;
      if (kfRefObserver) kfRefObserver.disconnect();
      for (const el of Array.from(document.querySelectorAll("[data-kf-ref-id]"))) el.replaceChildren();
      $("kf_ref_panel")?.remove();
    });
    kfRefLockWatcher.observe($("appShell"),{attributes:true,attributeFilter:["hidden"]});
  }
  if (kfRefObserver) kfRefObserver.disconnect();
  if (!("IntersectionObserver" in window)) return;
  kfRefObserver = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      const el = entry.target; kfRefObserver.unobserve(el);
      const id = el.dataset.kfRefId;
      (async () => {
        const files = await kfRefList(id);
        if (!files.length) return;
        const data = await kfRefData(id,files[0].name);
        if (!el.isConnected || $("appShell").hidden || !Auth.session) return;
        el.replaceChildren(kfRefImage(data,"Ảnh mẫu tham chiếu","width:100%;height:120px;object-fit:contain;border-radius:8px;background:#f8fafc"));
        el.hidden = false;
      })().catch(()=>{});
    }
  },{rootMargin:"0px",threshold:.1});
  for (const el of Array.from(document.querySelectorAll("[data-kf-ref-id]"))) kfRefObserver.observe(el);
}
function kfRefRefreshCard(id) {
  const el = Array.from(document.querySelectorAll("[data-kf-ref-id]")).find(e=>e.dataset.kfRefId===String(id));
  if (el) {
    el.replaceChildren(); el.hidden = false;
    if (kfRefObserver) { kfRefObserver.unobserve(el); kfRefObserver.observe(el); }
  }
}
function kfReferencePanel(p,copy) {
  const old = $("kf_ref_panel"); if (old) old.remove();
  const section = document.createElement("section"); section.id = "kf_ref_panel";
  section.style.cssText = "padding:12px;border:1px solid #e2e8f0;border-radius:12px;margin:8px 0";
  const label = document.createElement("p"); label.className="field-label"; label.textContent="Ảnh mẫu"; section.append(label);
  const msg = document.createElement("p"); msg.style.cssText="font-size:13px;color:#64748b;margin:6px 0"; msg.setAttribute("role","status"); section.append(msg);
  $("prod_note").parentElement.before(section);
  if (!p || copy) { msg.textContent="Lưu mẫu trước, sau đó thêm ảnh."; return; }
  const id = p.id; const valid = ()=>section.isConnected && String($("prod_id").value)===String(id) && !$("appShell").hidden && !!Auth.session;
  const input = document.createElement("input");
  input.type="file"; input.accept="image/*"; input.multiple=true; input.setAttribute("aria-label","Chọn ảnh mẫu");
  input.style.cssText="max-width:100%;font-size:14px;margin:4px 0";
  const grid = document.createElement("div");
  grid.style.cssText="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin-top:8px";
  section.append(input,grid);
  let files = [];
  const load = async () => {
    input.disabled = true; msg.textContent="Đang tải ảnh…"; grid.replaceChildren();
    try {
      files = await kfRefList(id);
      if (!valid()) return;
      msg.textContent=files.length+" / "+KF_REFERENCE_LIMIT+" ảnh · tự nén tối đa 240 KB/ảnh.";
      for (const f of files.slice(0,KF_REFERENCE_LIMIT)) {
        const data = await kfRefData(id,f.name);
        if (!valid()) return;
        const wrap = document.createElement("div"); wrap.style.cssText="min-width:0";
        const img = kfRefImage(data,"Ảnh mẫu "+(grid.children.length+1),"display:block;width:100%;height:130px;object-fit:contain;border-radius:8px;background:#f8fafc;cursor:zoom-in");
        const view = document.createElement("button"); view.type="button"; view.style.cssText="width:100%;padding:0;background:none;border:0"; view.setAttribute("aria-label","Xem ảnh mẫu lớn");
        view.append(img); view.onclick=()=>{const big=wrap.style.gridColumn==="1 / -1";wrap.style.gridColumn=big?"":"1 / -1";img.style.height=big?"130px":"auto";img.style.maxHeight=big?"":"70vh";img.style.cursor=big?"zoom-in":"zoom-out";};
        const remove = document.createElement("button"); remove.type="button"; remove.className="btn-ghost btn-sm"; remove.textContent="Xóa ảnh";
        remove.onclick=async()=>{if(!valid()||KF_REF_BUSY.has(id))return;if(!(await ask({title:"Xóa ảnh mẫu?",message:"Chỉ xóa ảnh này, không xóa mẫu.",okText:"Xóa",danger:true})))return;try{KF_REF_BUSY.add(id);await kfRefRequest("object/"+KF_REFERENCE_BUCKET,"DELETE",JSON.stringify({prefixes:[String(id)+"/"+f.name]}),"application/json");await load();kfRefRefreshCard(id);}catch(e){showError(e);}finally{KF_REF_BUSY.delete(id);}};
        wrap.append(view,remove);grid.append(wrap);
      }
    } catch(e) { if(valid()) msg.textContent=e.message; }
    finally { if(valid()) input.disabled=files.length>=KF_REFERENCE_LIMIT; }
  };
  input.onchange=async()=>{
    if(!valid() || KF_REF_BUSY.has(id)) return;
    const picked=Array.from(input.files||[]); input.value="";
    if(!picked.length) return;
    KF_REF_BUSY.add(id);input.disabled=true;
    let failed="";
    try {
      files=await kfRefList(id);
      const batch=picked.slice(0,Math.max(0,KF_REFERENCE_LIMIT-files.length));
      for(const file of batch){
        if(!valid())break;
        msg.textContent="Đang nén và tải ảnh…";
        try{
          const blob=await kfCompressReference(file);
          if(!valid())break;
          const name=crypto.randomUUID()+"."+(blob.type==="image/webp"?"webp":"jpg");
          await kfRefRequest("object/"+KF_REFERENCE_BUCKET+"/"+kfRefPath(id,name),"POST",blob,blob.type);
        }catch(e){failed=e.message;break;}
      }
      if(picked.length>batch.length&&!failed)failed="Mỗi mẫu tối đa 6 ảnh.";
      if(valid()){await load();kfRefRefreshCard(id);if(failed)toast(failed,"error");}
    }catch(e){if(valid())showError(e);}
    finally{KF_REF_BUSY.delete(id);if(valid())input.disabled=files.length>=KF_REFERENCE_LIMIT;}
  };
  load();
}

RENDER.products = function () {
  const cats = uniq([...PRODUCT_CATEGORIES, ...S.products.map((p) => p.category)]).filter((c) => S.products.some((p) => p.category === c));
  $("prodCategory").innerHTML = categoryFilterOptions(cats, ui.prodCat);
  const q = $("prodSearch").value.trim().toLowerCase();
  const list = S.products.filter((p) => (!ui.prodCat || p.category === ui.prodCat) && (!q || `${p.code} ${p.name} ${p.size} ${p.category}`.toLowerCase().includes(q)));
  $("prodGrid").innerHTML = list.length ? list.map((p) => {
    const cost = productCost(p);
    const profit = p.price - cost - p.labor_cost;
    const margin = p.price > 0 ? (profit / p.price) * 100 : NaN;
    const canMake = p.items.length ? Math.min(...p.items.map((it) => (it.qty > 0 ? Math.floor(stockOf(it.material_id).qty / it.qty) : Infinity))) : Infinity;
    return `<article class="card p-4 flex flex-col gap-3 ${p.active ? "" : "opacity-60"}">
      <div class="flex justify-between gap-2">
        <div class="min-w-0">
          <div class="flex flex-wrap gap-1"><span class="badge bg-indigo-50 text-indigo-700 border-indigo-100">${esc(p.code)}</span>${p.category ? `<span class="badge bg-slate-50 text-slate-600 border-slate-200">${esc(p.category)}</span>` : ""}${p.size ? `<span class="badge bg-slate-50 text-slate-600 border-slate-200">Size ${esc(p.size)}</span>` : ""}</div>
          <h3 class="font-black text-sm text-slate-900 mt-1.5 break-words">${esc(p.name)}</h3>
        </div>
        <p class="text-lg font-black text-emerald-700 whitespace-nowrap">${fmtVND(p.price)}</p>
      </div>
      <div data-kf-ref-id="${p.id}" style="min-height:1px" aria-label="Ảnh mẫu"></div>
      <ul class="bg-slate-50 rounded-xl p-2.5 text-xs space-y-1 max-h-40 overflow-y-auto">${p.items.map((it) => {
        const m = materialById(it.material_id);
        const enough = stockOf(it.material_id).qty >= it.qty;
        return `<li class="flex justify-between gap-2"><span class="${enough ? "text-slate-600" : "text-rose-600 font-bold"}">• ${esc(matLabel(m))}</span><span class="font-bold whitespace-nowrap">${fmtQty(it.qty)} ${esc(m?.use_unit || "")}</span></li>`;
      }).join("") || '<li class="text-slate-400">Chưa có thành phần</li>'}</ul>
      <div class="grid grid-cols-3 gap-2 text-center text-[11px]">
        <div class="rounded-lg bg-rose-50 p-1.5"><p class="text-rose-700">Giá vốn NVL</p><p class="font-black text-rose-700">${fmtVND(cost)}</p></div>
        <div class="rounded-lg bg-amber-50 p-1.5"><p class="text-amber-700">Công</p><p class="font-black text-amber-700">${fmtVND(p.labor_cost)}</p></div>
        <div class="rounded-lg ${profit >= 0 ? "bg-emerald-50" : "bg-rose-100"} p-1.5"><p class="${profit >= 0 ? "text-emerald-700" : "text-rose-700"}">Lãi · ${fmtPct(margin)}</p><p class="font-black ${profit >= 0 ? "text-emerald-700" : "text-rose-700"}">${fmtVND(profit)}</p></div>
      </div>
      <p class="text-[11px] ${canMake > 0 ? "text-slate-500" : "text-rose-600 font-bold"}">${canMake === Infinity ? "Không dùng nguyên liệu kho" : canMake > 0 ? `Kho đủ làm khoảng ${canMake} mẫu` : "Kho không đủ nguyên liệu để làm mẫu này"}</p>
      <div class="grid grid-cols-3 gap-2 mt-auto">
        <button type="button" data-action="product-edit" data-id="${p.id}" class="btn-ghost btn-sm"><i class="fa-solid fa-pen" aria-hidden="true"></i> Sửa</button>
        <button type="button" data-action="product-copy" data-id="${p.id}" class="btn-ghost btn-sm"><i class="fa-solid fa-clone" aria-hidden="true"></i> Nhân bản</button>
        <button type="button" data-action="order-new" data-product="${p.id}" class="btn-primary btn-sm"><i class="fa-solid fa-cart-plus" aria-hidden="true"></i> Lên đơn</button>
      </div>
    </article>`;
  }).join("") : `<div class="empty md:col-span-2 2xl:col-span-3">${S.products.length ? "Không có mẫu khớp tìm kiếm." : "Chưa có mẫu. Bấm <strong>“Tạo mẫu mới”</strong>: chọn nguyên liệu, hệ thống tự tính giá vốn và gợi ý giá bán."}</div>`;
  kfRefCardObserver();
};

function prodLineHtml(it = {}) {
  const m = materialById(it.material_id);
  return `<div class="line-row grid-cols-2 sm:grid-cols-[minmax(0,3fr)_minmax(0,1fr)_minmax(0,1.4fr)_auto]" data-prod-line>
    <div class="col-span-2 sm:col-span-1"><select class="input" data-f="material" aria-label="Nguyên liệu">${materialOptions(it.material_id || "")}</select></div>
    <div><input type="number" min="0" step="0.001" class="input text-center font-bold" data-f="qty" value="${it.qty || ""}" placeholder="SL ${esc(m?.use_unit || "")}" aria-label="Số lượng"></div>
    <p class="input bg-white text-right text-rose-600 font-bold" data-f="amount">0 ₫</p>
    <button type="button" class="btn-icon self-center" data-action="line-remove" aria-label="Xóa dòng"><i class="fa-solid fa-xmark" aria-hidden="true"></i></button>
  </div>`;
}
function readProductForm() {
  return {
    name: $("prod_name").value.trim(),
    category: $("prod_category").value.trim(),
    size: $("prod_size").value.trim(),
    price: Math.max(0, num($("prod_price").value)),
    labor_cost: Math.max(0, num($("prod_labor").value)),
    note: readProductNote(),
    items: $$("[data-prod-line]").map((r) => ({ material_id: Number(r.querySelector("[data-f=material]").value), qty: num(r.querySelector("[data-f=qty]").value) }))
      .filter((i) => i.material_id && i.qty > 0),
  };
}

const KF_PALETTE_HEADER = "BẢNG MÀU (tỷ lệ diện tích dự kiến):";
function initProductPalette(value) {
  const note=$("prod_note");
  let panel=$("prod_palette_panel");
  if(!panel){
    panel=document.createElement("section");panel.id="prod_palette_panel";
    panel.style.cssText="padding:12px;border:1px solid #e2e8f0;border-radius:12px;margin:8px 0";
    const label=document.createElement("p");label.className="field-label";label.textContent="Bảng phối màu";
    const preview=document.createElement("div");preview.id="prod_note_colors";preview.setAttribute("aria-label","Màu, chức năng và tỷ lệ");
    preview.style.cssText="display:flex;flex-direction:column;gap:7px;margin:8px 0";
    const details=document.createElement("details");const summary=document.createElement("summary");summary.textContent="Sửa bảng màu";summary.style.cssText="font-size:13px;color:#475569;cursor:pointer";
    const input=document.createElement("textarea");input.id="prod_palette";input.className="input";input.rows=6;input.maxLength=1000;input.style.cssText="width:100%;font-size:16px;line-height:1.5;margin-top:8px";input.placeholder="Tên màu #HEX — chức năng 00%";
    input.setAttribute("aria-label","Nội dung bảng màu");details.append(summary,input);panel.append(label,preview,details);note.parentElement.before(panel);
    input.addEventListener("input",renderProductNoteColors);note.addEventListener("input",renderProductNoteColors);
  }
  const mark=value.indexOf(KF_PALETTE_HEADER);
  note.value=mark>=0?value.slice(0,mark).trim():value;
  $("prod_palette").value=mark>=0?value.slice(mark+KF_PALETTE_HEADER.length).trim():"";
  panel.querySelector("details").open=false;
  renderProductNoteColors();
}
function readProductNote() {
  const n=$("prod_note").value.trim(), p=$("prod_palette")?.value.trim()||"";
  return n+(p?"\n"+KF_PALETTE_HEADER+"\n"+p:"");
}
function renderProductNoteColors() {
  const preview=$("prod_note_colors"); if(!preview)return;
  preview.replaceChildren();
  const v=$("prod_palette")?.value.trim()||"";
  const legacy=$("prod_note").value;
  const lines=v?v.split(/\r?\n/):[...new Set((legacy.match(/#[0-9a-fA-F]{6}\b/g)||[]).map(c=>c.toUpperCase()))];
  let count=0;
  for(const line of lines){
    const m=line.match(/#[0-9a-fA-F]{6}\b/);if(!m)continue;
    const color=m[0].toUpperCase();
    const row=document.createElement("div");row.style.cssText="display:flex;align-items:center;gap:8px;font-size:14px;line-height:1.4";
    const swatch=document.createElement("span");swatch.style.cssText="width:24px;height:24px;flex:none;border:1px solid #94a3b8;border-radius:4px";swatch.style.backgroundColor=color;swatch.setAttribute("aria-hidden","true");
    const text=document.createElement("span");text.textContent=line.trim();row.append(swatch,text);preview.append(row);count++;
  }
  if(!count){const p=document.createElement("p");p.textContent="Chưa có bảng màu.";p.style.cssText="font-size:13px;color:#64748b";preview.append(p);}
}

function openProduct(id, copy = false) {
  const p = id ? productById(id) : null;
  $("prod_id").value = p && !copy ? p.id : "";
  $("productTitle").textContent = p && !copy ? `Sửa mẫu ${p.code}` : copy ? `Nhân bản từ ${p.code}` : "Tạo mẫu sản phẩm";
  $("prodCatList").innerHTML = uniq([...PRODUCT_CATEGORIES, ...S.products.map((x) => x.category)]).map((c) => `<option value="${esc(c)}">`).join("");
  $("prod_name").value = p ? p.name + (copy ? " (bản sao)" : "") : "";
  $("prod_category").value = p?.category || ui.prodCat || "Bó hoa";
  $("prod_size").value = p?.size || "M";
  $("prod_price").value = p ? p.price : "";
  $("prod_labor").value = p ? p.labor_cost : "";
  $("prod_minutes").value = "";
  initProductPalette(p?.note || "");
  kfReferencePanel(p, copy);
  $("prod_lines").innerHTML = (p?.items.length ? p.items : [{}]).map(prodLineHtml).join("");
  $("prod_delete_btn").hidden = !(p && !copy);
  updateProductForm();
  openModal("productDialog");
  $("prod_name").focus();
}
function updateProductForm() {
  let cost = 0;
  $$("[data-prod-line]").forEach((r) => {
    const m = materialById(r.querySelector("[data-f=material]").value);
    const qty = num(r.querySelector("[data-f=qty]").value);
    const c = m ? fifoCost(m.id, qty).cost : 0;
    cost += c;
    r.querySelector("[data-f=qty]").placeholder = `SL ${m?.use_unit || ""}`;
    r.querySelector("[data-f=amount]").textContent = fmtVND(c);
  });
  const labor = num($("prod_labor").value);
  const price = num($("prod_price").value);
  const margin = num(S.settings.targetMargin, 35) / 100;
  const suggested = margin < 1 ? Math.ceil((cost + labor) / (1 - margin) / 1000) * 1000 : 0;
  const profit = price - cost - labor;
  $("prod_summary").dataset.suggested = suggested;
  $("prod_summary").innerHTML = `
    <div class="flex justify-between text-slate-300"><span>Giá vốn nguyên liệu (theo tồn kho hiện tại)</span><span class="font-bold text-white tabular-nums">${fmtVND(cost)}</span></div>
    <div class="flex justify-between text-slate-300"><span>Tiền công</span><span class="font-bold text-white tabular-nums">${fmtVND(labor)}</span></div>
    <div class="flex justify-between text-slate-300"><span>Giá gợi ý (biên lãi ${fmtPct(margin * 100)}, làm tròn nghìn)</span><span class="font-black text-emerald-300 tabular-nums">${fmtVND(suggested)}</span></div>
    <div class="flex justify-between border-t border-slate-700 pt-1.5 text-sm"><span>Lãi / mẫu với giá đang nhập</span><span class="font-black tabular-nums ${profit >= 0 ? "text-emerald-400" : "text-rose-400"}">${price > 0 ? `${fmtVND(profit)} · ${fmtPct((profit / price) * 100)}` : "—"}</span></div>`;
}
async function saveProduct(e) {
  e.preventDefault();
  const row = readProductForm();
  if (!row.name) { $("prod_name").focus(); return toast("Nhập tên mẫu.", "error"); }
  if (!row.items.length && !(await ask({ title: "Mẫu chưa có nguyên liệu", message: "Khi bán mẫu này sẽ không trừ kho. Vẫn lưu?", okText: "Vẫn lưu" }))) return;
  if (row.price <= 0 && !(await ask({ title: "Chưa có giá bán", message: "Giá bán đang bằng 0. Vẫn lưu?", okText: "Vẫn lưu" }))) return;
  const id = $("prod_id").value;
  await withBusy(e.submitter, async () => {
    try {
      if (id) await db.update("kf_products", id, { ...row, updated_at: new Date().toISOString() });
      else { const [p] = await db.insert("kf_products", row); toast(`Đã tạo mẫu ${p.code}.`); }
      if (id) toast("Đã cập nhật mẫu.");
      closeModal("productDialog");
      await reload("products");
    } catch (err) { showError(err); }
  });
}
async function deleteProduct() {
  const p = productById($("prod_id").value);
  if (!p) return;
  if (!(await ask({ title: `Xóa mẫu ${p.code}?`, message: `${p.name}\nCác đơn đã bán vẫn giữ nguyên.`, okText: "Xóa", danger: true }))) return;
  try { await db.remove("kf_products", p.id); closeModal("productDialog"); toast("Đã xóa mẫu."); await reload("products"); } catch (err) { showError(err); }
}

/* ---------------- ĐƠN HÀNG ---------------- */
function statusClass(s) {
  return {
    "Mới": "bg-slate-50 text-slate-700 border-slate-200", "Đã cọc": "bg-sky-50 text-sky-700 border-sky-200",
    "Đang làm": "bg-amber-50 text-amber-700 border-amber-200", "Đang giao": "bg-indigo-50 text-indigo-700 border-indigo-200",
    "Hoàn tất": "bg-emerald-50 text-emerald-700 border-emerald-200", "Hủy": "bg-rose-50 text-rose-700 border-rose-200",
  }[s] || "bg-slate-50 text-slate-600 border-slate-200";
}

RENDER.orders = function () {
  if (!$("orderMonth").value) $("orderMonth").value = thisMonth();
  const sf = $("orderStatusFilter");
  if (!sf.options.length) sf.innerHTML = '<option value="">Tất cả trạng thái</option><option value="open">Chưa hoàn tất</option>' + ORDER_STATUSES.map((s) => `<option>${s}</option>`).join("");
  const month = $("orderMonth").value;
  const q = $("orderSearch").value.trim().toLowerCase();
  const st = sf.value;
  const debtOnly = $("orderDebtOnly").checked;
  const inMonth = S.orders.filter((o) => !month || o.order_date.slice(0, 7) === month);
  const active = inMonth.filter((o) => o.status !== "Hủy");
  $("orderStats").innerHTML = [
    statCard("Số đơn", String(active.length), "text-slate-900", `${inMonth.length - active.length} đơn hủy`),
    statCard("Doanh thu", fmtVND(active.reduce((s, o) => s + orderRevenue(o) + o.ship_fee, 0)), "text-emerald-700"),
    statCard("Lãi gộp tạm tính", fmtVND(active.reduce((s, o) => s + orderProfit(o), 0)), "text-indigo-700", "sau giá vốn NVL, phí kênh, ship"),
    statCard("Còn phải thu", fmtVND(active.reduce((s, o) => s + orderDebt(o), 0)), "text-sky-700"),
  ].join("");
  const rows = (debtOnly || q ? S.orders : inMonth).filter((o) =>
    (!st || (st === "open" ? !["Hoàn tất", "Hủy"].includes(o.status) : o.status === st))
    && (!debtOnly || orderDebt(o) > 0)
    && (!q || `${o.code} ${o.customer_name} ${o.customer_phone} ${o.receiver_name} ${o.receiver_phone} ${o.address} ${o.staff || ""}`.toLowerCase().includes(q)));
  $("orderTable").innerHTML = rows.length ? rows.map((o) => {
    const debt = orderDebt(o);
    const profit = orderProfit(o);
    const cancelled = o.status === "Hủy";
    return `<tr class="${cancelled ? "opacity-50" : ""}">
      <td class="font-bold text-indigo-700 whitespace-nowrap">${esc(o.code)}${o.legacy ? '<p class="text-[10px] text-slate-400 font-normal">dữ liệu cũ</p>' : ""}${o.staff ? `<p class="text-[10px] text-slate-500 font-normal">NV: ${esc(o.staff)}</p>` : ""}</td>
      <td class="whitespace-nowrap">${esc(fmtDate(o.order_date))}</td>
      <td class="whitespace-nowrap">${o.delivery_date ? esc(fmtDateShort(o.delivery_date)) : "—"}<p class="text-[10px] text-slate-400">${esc(o.delivery_time)}</p></td>
      <td class="max-w-[200px]"><p class="font-bold truncate">${esc(o.customer_name)}</p><p class="text-[11px] text-slate-400 truncate">${esc(o.customer_phone)}${o.receiver_name ? ` → ${esc(o.receiver_name)}` : ""}</p></td>
      <td class="max-w-[240px] text-slate-600"><p class="truncate" title="${esc(o.items.map((i) => `${fmtQty(i.qty)}× ${i.name}`).join(", "))}">${esc(o.items.map((i) => `${fmtQty(i.qty)}× ${i.name}`).join(", ") || "—")}</p></td>
      <td class="num font-black">${fmtVND(o.total)}</td>
      <td class="num font-bold ${debt > 0 ? "text-sky-700" : "text-slate-300"}">${fmtVND(debt)}${payState(o) && payState(o).label !== o.status ? `<p class="mt-0.5"><span class="badge ${payState(o).cls}">${esc(payState(o).label)}</span></p>` : ""}${o.pay_method ? `<p class="text-[10px] text-slate-400 font-normal">${esc(o.pay_method)}</p>` : ""}</td>
      <td class="num font-bold ${profit >= 0 ? "text-emerald-700" : "text-rose-600"}">${cancelled ? "—" : fmtVND(profit)}</td>
      <td class="text-center">${cancelled ? `<span class="badge ${statusClass("Hủy")}">Hủy</span>` : `<select data-change="order-status" data-id="${o.id}" aria-label="Trạng thái ${esc(o.code)}" class="text-[11px] font-bold px-2 py-1 rounded-lg border ${statusClass(o.status)}">${ORDER_STATUSES.filter((s) => s !== "Hủy").map((s) => `<option ${s === o.status ? "selected" : ""}>${s}</option>`).join("")}</select>`}</td>
      <td class="text-center whitespace-nowrap">
        <button type="button" data-action="invoice-open" data-id="${o.id}" class="btn-soft-indigo btn-sm" title="Xem / in bill"><i class="fa-solid fa-print" aria-hidden="true"></i></button>
        <button type="button" data-action="order-pay" data-id="${o.id}" class="btn-soft-emerald btn-sm" title="Thu tiền" ${debt > 0 ? "" : "disabled"}><i class="fa-solid fa-hand-holding-dollar" aria-hidden="true"></i></button>
        <button type="button" data-action="order-edit" data-id="${o.id}" class="btn-ghost btn-sm" title="Sửa thông tin" ${cancelled ? "disabled" : ""}><i class="fa-solid fa-pen" aria-hidden="true"></i></button>
        <button type="button" data-action="order-cancel" data-id="${o.id}" class="btn-icon" title="Hủy đơn" aria-label="Hủy đơn" ${cancelled ? "disabled" : ""}><i class="fa-solid fa-ban" aria-hidden="true"></i></button>
      </td></tr>`;
  }).join("") : `<tr><td colspan="10"><div class="empty m-2">${S.orders.length ? "Không có đơn khớp bộ lọc." : "Chưa có đơn hàng. Bấm <strong>“Tạo đơn”</strong> để bắt đầu."}</div></td></tr>`;
};

/* ----- tạo đơn ----- */
function ordLineHtml(kind, it = {}) {
  let select = "", unit = "", hint = "";
  if (kind === "product") {
    select = `<select class="input" data-f="ref" aria-label="Mẫu sản phẩm"><option value="">— Chọn mẫu —</option>${S.products.filter((p) => p.active).map((p) => `<option value="${p.id}" ${p.id === Number(it.product_id) ? "selected" : ""}>${esc(p.code)} · ${esc(p.name)}${p.size ? ` (${esc(p.size)})` : ""} – ${fmtVND(p.price)}</option>`).join("")}</select>`;
    unit = "mẫu";
  } else if (kind === "material") {
    select = `<select class="input" data-f="ref" aria-label="Nguyên liệu">${materialOptions(it.material_id || "")}</select>`;
    hint = "Đơn giá 0 = phối kèm vào sản phẩm, không tính tiền riêng";
  } else {
    select = `<input class="input" data-f="name" maxlength="120" placeholder="VD: Thiệp, phí cắm theo yêu cầu, hoa thiết kế…" aria-label="Tên dịch vụ" value="${esc(it.name || "")}">`;
  }
  const label = { product: "Mẫu", material: "NVL", service: "Khác" }[kind];
  return `<div class="p-3 grid gap-2 grid-cols-2 sm:grid-cols-[auto_minmax(0,3fr)_minmax(0,0.9fr)_minmax(0,1.2fr)_minmax(0,1.2fr)_auto] items-center" data-ord-line data-kind="${kind}">
    <span class="badge ${kind === "product" ? "bg-emerald-50 text-emerald-700 border-emerald-200" : kind === "material" ? "bg-indigo-50 text-indigo-700 border-indigo-200" : "bg-slate-50 text-slate-600 border-slate-200"} col-span-2 sm:col-span-1 w-fit">${label}</span>
    <div class="col-span-2 sm:col-span-1">${select}</div>
    <input type="number" min="0" step="0.001" class="input text-center font-bold" data-f="qty" value="${it.qty || 1}" aria-label="Số lượng" title="Số lượng${unit ? " (" + unit + ")" : ""}">
    <input type="number" min="0" class="input text-right" data-f="price" value="${it.unit_price ?? ""}" placeholder="Đơn giá" aria-label="Đơn giá">
    <p class="text-right font-black tabular-nums text-sm" data-f="amount">0 ₫</p>
    <button type="button" class="btn-icon justify-self-end" data-action="line-remove" aria-label="Xóa dòng"><i class="fa-solid fa-xmark" aria-hidden="true"></i></button>
    <p class="col-span-2 sm:col-span-6 text-[11px] text-slate-500" data-f="hint">${esc(hint)}</p>
  </div>`;
}
function openOrder(productId) {
  $("ord_channel").innerHTML = CHANNELS.map((c) => `<option value="${esc(c.name)}" data-fee="${c.fee}">${esc(c.name)}${c.fee ? ` (phí ${c.fee}%)` : ""}</option>`).join("");
  $("ord_status").innerHTML = ORDER_STATUSES.filter((s) => s !== "Hủy").map((s) => `<option>${s}</option>`).join("");
  $("customerList").innerHTML = uniq(S.orders.map((o) => o.customer_name)).slice(0, 300).map((n) => `<option value="${esc(n)}">`).join("");
  ["customer_name", "customer_phone", "receiver_name", "receiver_phone", "address", "delivery_time", "card_message", "note"].forEach((k) => { $(`ord_${k}`).value = ""; });
  ["discount", "ship_fee", "ship_cost", "paid"].forEach((k) => { $(`ord_${k}`).value = ""; });
  $("staffList").innerHTML = uniq(S.orders.map((o) => o.staff).filter(Boolean)).slice(0, 100).map((n) => `<option value="${esc(n)}">`).join("");
  $("ord_staff").value = "";
  $("ord_pay_method").value = "";
  $("ord_order_date").value = today();
  $("ord_delivery_date").value = today();
  $("ord_fee_pct").value = 0;
  $("ord_lines").innerHTML = productId ? ordLineHtml("product", { product_id: productId, unit_price: productById(productId)?.price }) : (S.products.length ? ordLineHtml("product") : ordLineHtml("service"));
  updateOrderForm();
  openModal("orderDialog");
  $("ord_customer_name").focus();
}
function readOrderLines() {
  return $$("[data-ord-line]").map((r) => {
    const kind = r.dataset.kind;
    const ref = r.querySelector("[data-f=ref]")?.value || "";
    return {
      row: r, kind,
      product_id: kind === "product" ? Number(ref) || null : null,
      material_id: kind === "material" ? Number(ref) || null : null,
      name: kind === "service" ? r.querySelector("[data-f=name]").value.trim() : "",
      qty: num(r.querySelector("[data-f=qty]").value),
      unit_price: num(r.querySelector("[data-f=price]").value),
    };
  });
}
function updateOrderForm(changed) {
  const lines = readOrderLines();
  const need = {};
  let subtotal = 0, cost = 0, labor = 0;
  for (const l of lines) {
    const priceEl = l.row.querySelector("[data-f=price]");
    if (changed && changed === l.row.querySelector("[data-f=ref]")) {
      if (l.kind === "product") priceEl.value = productById(l.product_id)?.price ?? "";
      if (l.kind === "material") priceEl.value = 0;
      l.unit_price = num(priceEl.value);
    }
    const hint = l.row.querySelector("[data-f=hint]");
    let lineCost = 0, msgs = [];
    const comps = l.kind === "product" ? (productById(l.product_id)?.items || []).map((c) => ({ id: c.material_id, qty: c.qty * l.qty }))
      : l.kind === "material" && l.material_id ? [{ id: l.material_id, qty: l.qty }] : [];
    for (const c of comps) {
      const before = need[c.id] || 0;
      need[c.id] = before + c.qty;
      const a = fifoCost(c.id, need[c.id]), b = before ? fifoCost(c.id, before) : { cost: 0 };
      lineCost += a.cost - b.cost;
      if (a.short > 0) msgs.push(`thiếu ${fmtQty(a.short)} ${materialById(c.id)?.use_unit || ""} ${matLabel(materialById(c.id))}`);
    }
    if (l.kind === "product") labor += num(productById(l.product_id)?.labor_cost) * l.qty;
    cost += lineCost;
    subtotal += l.qty * l.unit_price;
    l.row.querySelector("[data-f=amount]").textContent = fmtVND(l.qty * l.unit_price);
    if (msgs.length) { hint.className = "col-span-2 sm:col-span-6 text-[11px] text-rose-600 font-bold"; hint.textContent = "Không đủ kho: " + msgs.join("; "); }
    else if (comps.length) { hint.className = "col-span-2 sm:col-span-6 text-[11px] text-slate-500"; hint.textContent = `Giá vốn NVL ≈ ${fmtVND(lineCost)} (trừ kho theo FIFO khi lưu)${l.kind === "material" && l.unit_price === 0 ? " · phối kèm, không tính tiền" : ""}`; }
  }
  const discount = num($("ord_discount").value), shipFee = num($("ord_ship_fee").value), shipCost = num($("ord_ship_cost").value), paid = num($("ord_paid").value);
  const fee = num($("ord_fee_pct").value);
  const revenue = subtotal - discount;
  const total = revenue + shipFee;
  const profit = revenue + shipFee - cost - revenue * fee / 100 - shipCost;
  const row = (l, v, cls = "") => `<div class="flex justify-between"><span class="text-slate-500">${l}</span><span class="font-bold tabular-nums ${cls}">${v}</span></div>`;
  $("ord_totals").innerHTML = row("Tiền hàng", fmtVND(subtotal)) + (discount ? row("Giảm giá", "−" + fmtVND(discount), "text-rose-600") : "") + (shipFee ? row("Phí ship", fmtVND(shipFee)) : "")
    + `<div class="flex justify-between text-sm pt-1 border-t border-slate-200"><span class="font-black">TỔNG ĐƠN</span><span class="font-black text-emerald-700 tabular-nums">${fmtVND(total)}</span></div>`
    + row("Còn phải thu", fmtVND(Math.max(0, total - paid)), "text-sky-700")
    + `<div class="flex justify-between pt-1 border-t border-dashed border-slate-300 text-[11px]"><span class="text-slate-500">Lãi gộp ước tính (sau NVL ${fmtVND(cost)}, phí kênh, ship${labor ? `; chưa trừ công ${fmtVND(labor)}` : ""})</span><span class="font-black tabular-nums ${profit >= 0 ? "text-emerald-700" : "text-rose-600"}">${fmtVND(profit)}</span></div>`;
  $("ord_totals").dataset.total = total;
}
async function submitOrder(e) {
  e.preventDefault();
  const lines = readOrderLines();
  const items = [];
  for (const l of lines) {
    if (l.kind === "product" && !l.product_id) continue;
    if (l.kind === "material" && !l.material_id) continue;
    if (l.kind === "service" && !l.name) continue;
    if (l.qty <= 0) return toast("Số lượng mỗi dòng phải lớn hơn 0.", "error");
    items.push({ kind: l.kind, product_id: l.product_id, material_id: l.material_id, name: l.name, qty: l.qty, unit_price: l.unit_price });
  }
  if (!$("ord_customer_name").value.trim()) { $("ord_customer_name").focus(); return toast("Nhập tên khách hàng.", "error"); }
  if (!items.length) return toast("Đơn hàng chưa có sản phẩm nào.", "error");
  const payload = {
    order_date: $("ord_order_date").value, delivery_date: $("ord_delivery_date").value, delivery_time: $("ord_delivery_time").value.trim(),
    customer_name: $("ord_customer_name").value.trim(), customer_phone: $("ord_customer_phone").value.trim(),
    receiver_name: $("ord_receiver_name").value.trim(), receiver_phone: $("ord_receiver_phone").value.trim(), address: $("ord_address").value.trim(),
    channel: $("ord_channel").value, fee_pct: num($("ord_fee_pct").value), status: $("ord_status").value,
    discount: num($("ord_discount").value), ship_fee: num($("ord_ship_fee").value), ship_cost: num($("ord_ship_cost").value), paid: num($("ord_paid").value),
    card_message: $("ord_card_message").value.trim(), note: $("ord_note").value.trim(), items,
    staff: $("ord_staff").value.trim(), pay_method: $("ord_pay_method").value,
  };
  if (payload.paid > 0 && !payload.pay_method) { $("ord_pay_method").focus(); return toast("Chọn hình thức trả: tiền mặt hay chuyển khoản.", "error"); }
  await withBusy(e.submitter, async () => {
    try {
      const res = await db.rpc("kf_create_order", { p: payload });
      closeModal("orderDialog");
      toast(`Đã tạo đơn ${res.code} · ${fmtVND(res.total)} · đã trừ kho.`);
      await reload("orders", "lots", "cash");
      openInvoice(res.id);
    } catch (err) { showError(err); }
  });
}

async function setOrderStatus(id, status, el) {
  const cur = orderById(id);
  if (cur && status === "Đang giao" && orderDebt(cur) > 0) {
    const go = await ask({ title: `Đơn ${cur.code} chưa thu đủ`, message: `Khách còn phải trả ${fmtVND(orderDebt(cur))}.\nShop thu chuyển khoản trước khi giao hàng. Vẫn chuyển sang "Đang giao"?`, okText: "Vẫn giao" });
    if (!go) { el.value = cur.status; return; }
  }
  try {
    await db.update("kf_orders", id, { status, updated_at: new Date().toISOString() });
    const o = orderById(id); if (o) o.status = status;
    el.className = `text-[11px] font-bold px-2 py-1 rounded-lg border ${statusClass(status)}`;
    toast(`Đơn ${o?.code}: ${status}.`);
    if (status === "Hoàn tất" && o && orderDebt(o) > 0) toast(`Lưu ý: đơn còn nợ ${fmtVND(orderDebt(o))}.`, "info");
  } catch (err) { showError(err); await reload("orders"); }
}
async function payOrder(id) {
  const o = orderById(id); if (!o) return;
  const debt = orderDebt(o);
  $("pay_id").value = o.id;
  $("payTitle").textContent = `Thu tiền đơn ${o.code}`;
  $("payMessage").textContent = `${o.customer_name}\nCòn phải thu ${fmtVND(debt)}.`;
  $("pay_amount").value = String(debt);
  $("pay_method").value = o.pay_method || "Chuyển khoản";
  openModal("payDialog");
  $("pay_amount").select();
}
async function savePay(e) {
  e.preventDefault();
  const o = orderById($("pay_id").value); if (!o) return;
  const debt = orderDebt(o);
  const amount = num($("pay_amount").value);
  if (amount <= 0 || amount > debt) { $("pay_amount").focus(); return toast("Số tiền không hợp lệ.", "error"); }
  await withBusy($("paySubmit"), async () => {
    try {
      await db.rpc("kf_order_payment", { p_order: o.id, p_amount: amount, p_date: today(), p_method: $("pay_method").value });
      closeModal("payDialog");
      toast(`Đã thu ${fmtVND(amount)} (${$("pay_method").value}) cho đơn ${o.code}.`);
      await reload("orders", "cash");
    } catch (err) { showError(err); }
  });
}
async function cancelOrder(id) {
  const o = orderById(id); if (!o) return;
  const ok = await ask({ title: `Hủy đơn ${o.code}?`, message: `${o.customer_name} · ${fmtVND(o.total)}\nNguyên liệu đã trừ sẽ hoàn về đúng lô cũ, các khoản thu/chi của đơn bị xóa khỏi sổ.${o.paid > 0 ? `\nKhách đã trả ${fmtVND(o.paid)} – nhớ hoàn tiền cho khách.` : ""}`, okText: "Hủy đơn", danger: true });
  if (!ok) return;
  try { await db.rpc("kf_cancel_order", { p_order: o.id }); toast(`Đã hủy đơn ${o.code} và hoàn kho.`); histLoaded = false; await reload("orders", "lots", "cash"); } catch (err) { showError(err); }
}
function openOrderEdit(id) {
  const o = orderById(id); if (!o) return;
  $("oe_id").value = o.id;
  $("orderEditTitle").textContent = `Sửa thông tin đơn ${o.code}`;
  ["customer_name", "customer_phone", "receiver_name", "receiver_phone", "address", "delivery_date", "delivery_time", "card_message", "note", "staff", "pay_method"].forEach((k) => { $(`oe_${k}`).value = o[k] || ""; });
  $("staffList").innerHTML = uniq(S.orders.map((x) => x.staff).filter(Boolean)).slice(0, 100).map((n) => `<option value="${esc(n)}">`).join("");
  openModal("orderEditDialog");
}
async function saveOrderEdit(e) {
  e.preventDefault();
  const patch = Object.fromEntries(["customer_name", "customer_phone", "receiver_name", "receiver_phone", "address", "delivery_time", "card_message", "note", "staff", "pay_method"].map((k) => [k, $(`oe_${k}`).value.trim()]));
  patch.delivery_date = $("oe_delivery_date").value || null;
  patch.updated_at = new Date().toISOString();
  if (!patch.customer_name) return toast("Nhập tên khách hàng.", "error");
  await withBusy(e.submitter, async () => {
    try { await db.update("kf_orders", $("oe_id").value, patch); closeModal("orderEditDialog"); toast("Đã cập nhật đơn."); await reload("orders"); } catch (err) { showError(err); }
  });
}

/* ----- hóa đơn ----- */
let invoiceOrderId = null;
function vietQrUrl(amount, info) {
  const st = S.settings;
  if (!st.bankCode || !st.bankAccount || amount <= 0) return "";
  const p = new URLSearchParams({ amount: String(Math.round(amount)), addInfo: info.slice(0, 50), accountName: st.bankName || st.shopName || "" });
  return `https://img.vietqr.io/image/${encodeURIComponent(st.bankCode)}-${encodeURIComponent(st.bankAccount)}-compact.png?${p}`;
}
function openInvoice(id) {
  const o = orderById(id); if (!o) return;
  invoiceOrderId = o.id;
  const st = S.settings;
  const debt = orderDebt(o);
  const transferInfo = `${o.code} ${st.shopName || ""}`.trim();
  const qr = vietQrUrl(debt, transferInfo);
  const row = (l, v, cls = "") => `<div class="flex justify-between gap-2 ${cls}"><span>${l}</span><span class="tabular-nums">${v}</span></div>`;
  $("printableInvoice").innerHTML = `
    <div class="text-center space-y-0.5 border-b border-dashed border-slate-300 pb-3">
      <h2 class="text-lg font-black text-emerald-800 tracking-wider">${esc(st.shopName)}</h2>
      ${st.slogan ? `<p class="font-bold text-slate-700 uppercase text-[11px]">${esc(st.slogan)}</p>` : ""}
      ${st.address ? `<p class="text-[11px] text-slate-600">📍 ${esc(st.address)}</p>` : ""}
      ${st.phone ? `<p class="text-[11px] text-slate-600">📞 Hotline / Zalo: <strong>${esc(st.phone)}</strong></p>` : ""}
      ${st.taxCode ? `<p class="text-[10px] text-slate-500">MST: ${esc(st.taxCode)}</p>` : ""}
    </div>
    <div class="text-center py-2"><p class="text-sm font-black uppercase">Hóa đơn bán hàng</p><p class="text-[11px] text-slate-500 font-mono">${esc(o.code)} · ${esc(fmtDate(o.order_date))}</p>${o.status === "Hủy" ? '<p class="text-rose-600 font-black">ĐƠN ĐÃ HỦY</p>' : ""}</div>
    <div class="bg-slate-50 rounded-lg p-2.5 space-y-0.5 text-[11px] border border-slate-100">
      <div>Khách hàng: <strong>${esc(o.customer_name)}</strong>${o.customer_phone ? ` – ${esc(o.customer_phone)}` : ""}</div>
      ${o.receiver_name || o.receiver_phone ? `<div>Người nhận: <strong>${esc(o.receiver_name)}</strong>${o.receiver_phone ? ` – ${esc(o.receiver_phone)}` : ""}</div>` : ""}
      <div>Giao: <strong>${o.delivery_date ? esc(fmtDate(o.delivery_date)) : "—"} ${esc(o.delivery_time)}</strong></div>
      <div>Địa chỉ: ${esc(o.address || "Nhận tại cửa hàng")}</div>
      ${o.card_message ? `<div>Lời nhắn thiệp: <em>${esc(o.card_message)}</em></div>` : ""}
    </div>
    <table class="w-full text-[11px] my-3 border-y border-slate-200">
      <thead><tr class="text-slate-500 border-b border-slate-200"><th class="py-1.5 text-left">Sản phẩm</th><th class="py-1.5 text-right">SL</th><th class="py-1.5 text-right">Đơn giá</th><th class="py-1.5 text-right">T.tiền</th></tr></thead>
      <tbody>${o.items.filter((i) => i.amount > 0 || i.kind !== "material").map((i) => `<tr class="align-top"><td class="py-1.5 pr-1">${esc(i.name)}</td><td class="py-1.5 text-right">${fmtQty(i.qty)}</td><td class="py-1.5 text-right tabular-nums">${fmtVND(i.unit_price)}</td><td class="py-1.5 text-right font-bold tabular-nums">${fmtVND(i.amount)}</td></tr>`).join("")}</tbody>
    </table>
    <div class="space-y-0.5 text-[11px]">
      ${row("Tiền hàng:", fmtVND(o.subtotal))}
      ${o.discount ? row("Giảm giá:", "−" + fmtVND(o.discount)) : ""}
      ${o.ship_fee ? row("Phí giao hàng:", fmtVND(o.ship_fee)) : ""}
      ${row("<strong>TỔNG CỘNG:</strong>", `<strong class="text-base text-emerald-700">${fmtVND(o.total)}</strong>`, "border-t border-slate-200 pt-1 text-sm")}
      ${row("Đã thanh toán:", fmtVND(o.paid))}
      ${row("<strong>CÒN PHẢI THU:</strong>", `<strong>${debt > 0 ? fmtVND(debt) : "Đã thanh toán đủ"}</strong>`, "border-t border-dashed border-slate-300 pt-1 text-sm text-rose-600")}
    </div>
    ${debt > 0 && st.bankAccount ? `<div class="text-center pt-3 mt-3 border-t border-dashed border-slate-300 space-y-1">
      <p class="text-[10px] font-bold uppercase">Chuyển khoản thanh toán</p>
      ${qr ? `<img src="${esc(qr)}" alt="Mã QR chuyển khoản" width="144" height="144" class="w-36 h-36 mx-auto border border-slate-200 p-1 rounded-xl" referrerpolicy="no-referrer">` : ""}
      <p class="text-[11px]">${esc(st.bankCode)} · <strong>${esc(st.bankAccount)}</strong> · ${esc(st.bankName || st.shopName)}</p>
      <p class="text-[11px]">Nội dung CK: <strong>${esc(transferInfo)}</strong></p>
      <p class="text-[11px] font-bold text-rose-600">Vui lòng chuyển khoản trước khi giao hàng</p>
    </div>` : ""}
    <div class="text-center pt-3 mt-3 border-t border-dashed border-slate-300 text-[10px] text-slate-500 space-y-0.5">
      <p class="font-semibold text-slate-700">🌸 Cảm ơn quý khách đã tin tưởng ${esc(st.shopName)}! 🌸</p>
      ${st.phone ? `<p>Hotline / góp ý: <strong>${esc(st.phone)}</strong>${st.address ? ` · ${esc(st.address)}` : ""}</p>` : ""}
    </div>`;
  $("invoiceModal").hidden = false;
}
function closeInvoice() { $("invoiceModal").hidden = true; invoiceOrderId = null; }
function printNode(cls) {
  document.body.classList.add(cls);
  const done = () => document.body.classList.remove(cls);
  window.addEventListener("afterprint", done, { once: true });
  window.print();
  setTimeout(done, 1500);
}
async function copyInvoice() {
  const o = orderById(invoiceOrderId); if (!o) return;
  const st = S.settings;
  const text = [
    `🌸 ${st.shopName} 🌸`, st.address && `📍 ${st.address}`, st.phone && `📞 ${st.phone}`, "———",
    `Đơn ${o.code} · ${fmtDate(o.order_date)}`, `Khách: ${o.customer_name}`,
    ...o.items.filter((i) => i.amount > 0 || i.kind !== "material").map((i) => `• ${fmtQty(i.qty)} × ${i.name}: ${fmtVND(i.amount)}`),
    o.discount ? `Giảm giá: −${fmtVND(o.discount)}` : "", o.ship_fee ? `Phí giao: ${fmtVND(o.ship_fee)}` : "",
    `TỔNG: ${fmtVND(o.total)} · Đã trả: ${fmtVND(o.paid)} · Còn: ${fmtVND(orderDebt(o))}`,
    st.bankAccount && orderDebt(o) > 0 ? `CK: ${st.bankCode} ${st.bankAccount} – ${st.bankName || st.shopName} · ND: ${o.code}` : "",
  ].filter(Boolean).join("\n");
  toast((await copyText(text)) ? "Đã sao chép nội dung bill." : "Không sao chép được.", "info");
}

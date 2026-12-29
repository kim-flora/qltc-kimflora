// Mục con trong Mẫu sản phẩm
(() => {
  const page = $("page-products"), list = [...page.children];
  const tabs = document.createElement("div"), panel = document.createElement("div");
  tabs.className = "flex gap-2 flex-wrap";
  tabs.innerHTML = '<button class="btn-primary">Danh sách mẫu</button><button class="btn-soft">Kế hoạch chuẩn bị</button>';
  page.prepend(tabs);
  page.append(panel);
  panel.hidden = true;
  const key = "kf.flowerSheets.v1";
  const fresh = () => ({date:today(),category:"Bó hoa",rows:[{}]});
  let sheets = readLS(key, null) || [fresh()], index = 0;
  const current = () => sheets[index];
  function switchTab(edit) {
    panel.hidden = !edit;
    list.forEach(el => el.hidden = edit);
    [...tabs.children].forEach((b,i) => b.className = Boolean(i) === edit ? "btn-primary" : "btn-soft");
    if(edit) draw();
  }
  tabs.firstChild.onclick = () => switchTab(false);
  tabs.lastChild.onclick = () => switchTab(true);
  function save() {
    $("flowerStatus").textContent = writeLS(key,sheets) ? "Đã lưu trên trình duyệt này" : "Không lưu được bản nháp!";
  }
  const title = (s,i) => s.name?.trim() || "Sheet " + (i+1);
  function draw() {
    const s = current();
    const field = (label,k=label,type="text") => `<label>${label}<input class="input" data-key="${k}" type="${type}" ${type==="number"?'min="0" step="any"':""} value="${esc(s[k])}"></label>`;
    const checks = (label,options) => `<div><b>${label}</b><div class="flex flex-wrap gap-2 mt-1">${options.split("|").map(o=>`<label><input type="checkbox" data-key="${label} · ${o}" ${s[label+" · "+o]?"checked":""}> ${o}</label>`).join("")}</div></div>`;
    const box = (label,body) => `<fieldset style="min-width:0;border:1px solid #adb99c;background:#fbfaf6;border-radius:14px;padding:12px"><legend style="background:#52663e;color:white;border-radius:20px;padding:4px 12px;font-size:15px;font-weight:700">${label}</legend><div class="grid gap-2">${body}</div></fieldset>`;
    panel.innerHTML = `<div class="card card-pad space-y-4 text-sm" style="color:#37492b">
      <div class="flex gap-2 flex-wrap items-center">
        <select id="flowerTabs" class="input flex-1" aria-label="Chọn sheet">${sheets.map((x,i)=>`<option ${index===i?"selected":""}>${esc(title(x,i))}</option>`).join("")}</select>
        <button class="btn-soft" id="flowerNew">+ Sheet mới</button>
        <button class="btn-soft" id="flowerCopy">Nhân bản</button>
        <button class="btn-soft" id="flowerDelete">Xóa sheet</button>
      </div>
      <div class="flex flex-wrap gap-2 items-center justify-between"><h2 class="text-xl font-black">Kế hoạch chuẩn bị tạo sản phẩm</h2>${field("Ngày","date","date")}</div>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,295px),1fr));gap:14px">
        <div class="space-y-3">
        ${box("1. Thông tin sản phẩm",field("Tên sản phẩm","name")+field("Loại hoa / nhóm mẫu","category")+'<datalist id="flowerCats">'+uniq([...PRODUCT_CATEGORIES,"Bó hoa","Giỏ hoa","Bình hoa","Kệ hoa"]).map(c=>`<option value="${esc(c)}">`).join("")+'</datalist>'+checks("Mục đích","Mẫu bán sẵn|Đơn khách|Trưng bày|Lên mẫu thử")+field("Dịp")+field("Yêu cầu đặc biệt"))}
        ${box("2. Ý tưởng & phong cách",field("Chủ đề / Ý đồ")+checks("Phong cách","Tự do|Hiện đại|Tự nhiên|Cổ điển|Điêu khắc")+field("Phong cách khác")+field("Cảm xúc mong muốn"))}
        ${box("3. Bố cục & kích thước",field("Dáng / Hình khối")+field("Điểm nhấn chính")+field("Size","size")+'<div class="grid grid-cols-3 gap-2">'+["Cao","Rộng","Sâu"].map(k=>field(k+" (cm)",k,"number")).join("")+'</div>'+checks("Phân tầng","1 tầng|2 tầng|3 tầng|Tự do")+checks("Mật độ","Dày|Vừa|Thưa"))}
        </div><div class="space-y-3">
        ${box("4. Bảng màu",checks("Phối màu","Tương đồng|Tương phản|Tam giác|Đơn sắc")+field("Phối màu khác")+'<div class="flex justify-between">'+["#f4e0de","#e5b9b3","#a94e53","#829065","#faf4dc"].map((c,i)=>`<input type="color" aria-label="Màu ${i+1}" style="width:16%;height:38px;cursor:pointer" data-key="Màu ${i+1}" value="${esc(s["Màu "+(i+1)]||c)}">`).join("")+'</div>'+field("Màu chủ đạo")+field("Màu phụ")+field("Màu nhấn"))}
        ${box("5. Nguyên liệu & vật tư",`<p class="text-xs">Chọn từ kho để đưa vào công thức mẫu. Vật tư nhập tay sẽ lưu trong ghi chú.</p>
        <div id="flowerRows"></div><button class="btn-soft" id="flowerAdd">+ Thêm nguyên liệu</button>
        ${field("Tiền công (đ)","labor_cost","number")}<strong id="flowerTotal"></strong>${field("Giá bán dự kiến (đ)","price","number")}`)}
        </div><div class="space-y-3">
        ${box("6. Quy trình thực hiện",checks("Các bước","Xử lý & chuẩn bị hoa (cắt, dưỡng, phân loại)|Chuẩn bị vật liệu (bình, giấy, xốp, kẽm, keo)|Dựng khung / định hình bố cục|Cắm / gắn hoa theo thứ tự đã định|Hoàn thiện (chỉnh dáng, độ chắc, vệ sinh)|Chụp ảnh & lưu hồ sơ sản phẩm"))}
        ${box("7. Kiểm tra trước khi giao / đăng",checks("Kiểm tra","Đúng ý đồ thiết kế và bố cục|Hài hòa màu sắc, tỷ lệ và mật độ|Đường nét và hướng hoa tự nhiên|Kết cấu chắc chắn, dễ vận chuyển|Sạch sẽ, không dập nát / lộ vết keo"))}
        ${box("8. Ghi chú / Rút kinh nghiệm",`<textarea class="input" rows="7" aria-label="Ghi chú" data-key="Ghi chú">${esc(s["Ghi chú"])}</textarea>`)}
        </div>
      </div>
      <div class="flex flex-wrap items-center justify-between gap-2"><span id="flowerStatus" class="text-xs">Bản nháp trên trình duyệt này</span>
      <button class="btn-primary" id="flowerPublish" ${s.code?"disabled":""}>${s.code?"Đã thêm "+esc(s.code):"Thêm vào mẫu"}</button></div></div>`;
    panel.querySelector('[data-key="category"]').setAttribute("list","flowerCats");
    $("flowerTabs").onchange = e => {index=e.target.selectedIndex; draw()};
    function add(x) {index=sheets.push(x)-1; draw(); save()}
    $("flowerNew").onclick = () => add(fresh());
    $("flowerCopy").onclick = () => add({...structuredClone(s),name:title(s,index)+" (bản sao)",code:null,date:today()});
    $("flowerDelete").onclick = async () => {
      if(!await ask({title:"Xóa sheet?",message:"Mẫu đã thêm vẫn được giữ trong danh sách.",okText:"Xóa sheet"})) return;
      sheets.splice(index,1);
      if(!sheets.length) sheets.push(fresh());
      index=0; draw(); save();
    };
    $("flowerAdd").onclick = () => {s.rows.push({}); rows(); save()};
    $("flowerPublish").onclick = publish;
    rows();
    if(s.code) {
      panel.querySelectorAll("input,textarea,fieldset").forEach(el=>el.disabled=true);
      $("flowerStatus").textContent="Đã thêm vào danh sách. Nhân bản để tạo phiên bản mới.";
    }
  }
  function rows() {
    $("flowerRows").innerHTML = current().rows.map((r,i)=>`<div data-row="${i}" class="border-b py-2 space-y-2">
      <select class="input" data-col="id" aria-label="Chọn từ kho">${materialOptions(r.id,{placeholder:"Nhập tay hoặc chọn từ kho"})}</select>
      ${r.id ? (materialById(r.id)?"":"Không còn trong kho, vui lòng chọn lại") : `<input class="input" placeholder="Tên vật tư" data-col="label" value="${esc(r.label)}">`}
      <div class="grid grid-cols-2 gap-2"><label>SL ${esc(materialById(r.id)?.use_unit)}<input class="input" data-col="qty" type="number" min="0" step="0.001" value="${esc(r.qty)}"></label>
      <label>Đơn giá<input class="input" data-col="cost" type="number" min="0" step="any" value="${esc(r.cost)}" ${r.id?"readonly":""}></label></div>
      <div class="flex justify-between items-center"><span></span><button class="btn-ghost" data-remove="${i}">Xóa dòng</button></div></div>`).join("");
    panel.querySelectorAll("[data-remove]").forEach(b=>b.onclick=()=>{current().rows.splice(+b.dataset.remove,1); rows(); save()});
    total();
  }
  function total() {
    let amount = +current().labor_cost||0;
    panel.querySelectorAll("[data-row]").forEach((el,i)=>{
      const r=current().rows[i], qty=+r.qty||0;
      const cost=r.id?fifoCost(+r.id,qty).cost:qty*(+r.cost||0);
      if(r.id) el.querySelector("[data-col=cost]").value=qty?round(cost/qty,2):unitCostOf(+r.id);
      el.querySelector("span").textContent="Thành tiền "+fmtVND(cost);
      amount+=cost;
    });
    $("flowerTotal").textContent="Tổng chi phí ước tính "+fmtVND(amount);
  }
  panel.oninput = ({target:t}) => {
    const {key:k,col}=t.dataset, s=current();
    if(k) {
      s[k]=t.type==="checkbox"?t.checked:t.value;
      if(k==="name") $("flowerTabs").options[index].textContent=title(s,index);
    } else if(col) {
      const r=s.rows[t.closest("[data-row]").dataset.row];
      r[col]=t.value;
      if(col==="id") {r.cost=""; rows()}
    } else return;
    total(); save();
  };
  async function publish() {
    const s=current();
    if(s.code) return;
    const error=m=>toast(m,"error");
    if(!s.name?.trim()) return error("Nhập tên sản phẩm trước khi thêm.");
    if(panel.querySelector(":invalid")) return panel.querySelector(":invalid").reportValidity();
    const items=[], notes=[], used=new Set();
    for(const r of s.rows) {
      if(!r.id&&!r.label?.trim()&&!r.qty&&!r.cost) continue;
      if(!(r.qty>0)) return error("Nhập số lượng lớn hơn 0 cho từng dòng.");
      if(r.id) {
        if(!materialById(r.id)) return error("Chọn lại nguyên liệu đã xóa.");
        if(used.has(r.id)) return error("Gộp số lượng nguyên liệu trùng vào một dòng.");
        used.add(r.id);
        items.push({material_id:+r.id,qty:+r.qty});
      } else {
        if(!r.label?.trim()) return error("Điền tên vật tư hoặc chọn từ kho.");
        notes.push(r.label+" × "+r.qty+" @ "+fmtVND(+r.cost||0));
      }
    }
    for(const [k,v] of Object.entries(s)) {
      if(!v||["rows","code","price","name","size","category","labor_cost"].includes(k)) continue;
      notes.push(v===true?k:(k==="date"?"Ngày":k)+": "+v);
    }
    const row={name:s.name.trim(),category:s.category.trim(),size:s.size||"",price:+s.price||0,labor_cost:+s.labor_cost||0,items,note:notes.join("\n")};
    panel.inert=true;
    tabs.inert=true;
    try {
      if((!items.length||!row.price)&&!await ask({title:"Thêm vào mẫu?",message:(!items.length?"Mẫu này sẽ không trừ kho. ":"")+(!row.price?"Giá bán đang bằng 0.":""),okText:"Vẫn thêm"})) return;
      const [p]=await db.insert("kf_products",row);
      s.code=p.code||String(p.id);
      save();
      $("flowerPublish").disabled=true;
      ui.prodCat=""; $("prodSearch").value="";
      switchTab(false);
      toast("Đã tạo mẫu "+s.code);
      await reload("products");
    } catch(e) {showError(e)}
    finally {panel.inert=false; tabs.inert=false}
  }
})();


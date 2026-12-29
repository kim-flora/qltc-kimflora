// Nhập hóa đơn vào kho
(() => {
  const dialog = document.createElement("dialog");
  dialog.className = "modal sm:max-w-4xl text-sm";
  dialog.id = "invoiceDialog";
  dialog.setAttribute("aria-label","Nhập file hóa đơn");
  document.body.append(dialog);
  const norm = x => String(x??"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/đ/g,"d").replace(/[^a-z0-9]+/g," ").trim();
  const amount = x => {
    if(typeof x==="number") return x;
    const v=String(x??"").replace(/(vnd|vnđ|[đ₫\s])/gi,"").replace(/[.,](?=\d{3}(?:[.,]|$))/g,"").replace(",",".");
    return /^\d+(\.\d+)?$/.test(v)?Number(v):"";
  };
  let rows=[], book, busy=false, fingerprint;
  const active=()=>S.materials.filter(m=>m.active);
  function line(name,unit,qty,price,sum,code="") {
    name=String(name??"").trim();
    unit=String(unit??"").trim();
    const compact=x=>norm(x).replaceAll(" ","");
    const found=active().filter(m=>code?norm(m.code)===norm(code):compact(name)&&[compact(m.code),compact(matLabel(m))].includes(compact(name)));
    const m=found.length===1?found[0]:null;
    qty=amount(qty); price=amount(price); sum=amount(sum);
    if(price===""&&qty>0&&sum>0) price=round(sum/qty,2);
    return {name:name||String(code),unit:unit||m?.purchase_unit||"",qty,price,sum,id:m?String(m.id):"",category:"Khác"};
  }
  function excel(data) {
    const labels={name:/^(ten )?(nguyen lieu|vat tu|hang hoa( dich vu)?|san pham|hang|mat hang|hang hoa dv|hang hoa va dich vu|nvl|item|product|description|ten|hoa|nguyen vat lieu|dien giai)$/,code:/^(ma( hang| nvl| nguyen lieu| san pham| hang hoa)?|sku|code)$/,unit:/^(dvt|dv|don vi( tinh| mua| nhap)?|unit)$/,qty:/^(sl|so luong|qty|quantity)( mua| nhap)?$/,price:/^(don gia|gia( mua| nhap)?|price|unit price)( vnd| d)?$/,sum:/^(thanh tien|tong tien|amount|total)( vnd| d)?$/};
    let cols;
    const result=[];
    for(const row of data) {
      const keys=row.map(norm);
      const c=Object.fromEntries(Object.entries(labels).map(([k,re])=>[k,keys.findIndex(x=>re.test(x))]));
      if((c.name>=0||c.code>=0)&&c.qty>=0&&(c.price>=0||c.sum>=0)){cols=c;continue}
      if(!cols || !keys.some(Boolean)) continue;
      const {name,unit,qty,price,sum,code}=cols;
      if(!row[name]&&!row[code]||/^(tong cong|cong tien|tong tien|tong|thue gtgt|giam gia|chiet khau)\b/.test(norm(row[name]))) continue;
      result.push(line(row[name],row[unit],row[qty],row[price],row[sum],row[code]));
    }
    if(!cols) throw Error("Cần hàng tiêu đề gồm Tên nguyên liệu hoặc Mã, Số lượng và Đơn giá hoặc Thành tiền.");
    return result;
  }
  function photo(text) {
    const result=[];
    for(let raw of text.split("\n")){
      if(/^(tong|cong|thue|giam gia|thanh toan|dia chi|sdt|ngay|hoa don|tien khach|chiet khau)\b/.test(norm(raw))) continue;
      const s=raw.replace(/[|₫]/g," ").replace(/\s+(đ|vnd|vnđ)\s*$/i,"").trim().replace(/^\d+[.)]?\s+/,"");
      const match=s.match(/^(.+?)\s+(\d+(?:[.,]\d+)*)\s+(?:[x×]\s*)?(\d+(?:[.,]\d+)*)(?:\s+(\d+(?:[.,]\d+)*))?$/);
      if(!match) continue;
      let [,name,q,p,t]=match;
      name=name.replace(/[:;]+$/,"");
      const u=name.match(/\s+(bó|cành|cây|bông|cái|chiếc|tấm|hộp|cuộn|gói|tờ|kg|m|bịch|chậu|lốc|túi|sợi|xấp|bình)$/i);
      if(u) name=name.slice(0,u.index);
      result.push(line(name,u?.[1],q,p,t));
    }
    return result;
  }
  async function recognize(file) {
    const cdn="https://cdn.jsdelivr.net/npm/";
    const base=cdn+"tesseract.js@5.1.1/dist/";
    if(!window.Tesseract) await new Promise((ok,fail)=>{
      const script=document.createElement("script");
      script.src=base+"tesseract.min.js";
      script.crossOrigin="anonymous";
      script.integrity="sha384-GJqSu7vueQ9qN0E9yLPb3Wtpd7OrgK8KmYzC8T1IysG1bcvxvIO4qtYR/D3A991F";
      script.onload=ok; script.onerror=()=>fail(Error("Không tải được bộ đọc ảnh. Kiểm tra mạng."));
      document.head.append(script);
    });
    const img=await createImageBitmap(file);
    const canvas=document.createElement("canvas"), scale=Math.min(2,2600/Math.max(img.width,img.height));
    canvas.width=img.width*scale;canvas.height=img.height*scale;
    const ctx=canvas.getContext("2d");
    ctx.fillStyle="white";ctx.fillRect(0,0,canvas.width,canvas.height);
    ctx.filter="grayscale(1) contrast(1.3)";
    ctx.drawImage(img,0,0,canvas.width,canvas.height);img.close();
    let worker,timer;
    const timeout=new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error("Đọc ảnh quá lâu. Hãy kiểm tra mạng hoặc thử ảnh nhỏ hơn.")),90000)});
    try {
      worker=await Promise.race([Tesseract.createWorker("vie",1,{
        workerPath:base+"worker.min.js",corePath:cdn+"tesseract.js-core@5.1.1",
        langPath:cdn+"@tesseract.js-data/vie@1.0.0/4.0.0_best_int",
        logger:e=>{if(e.status==="recognizing text") $("billMsg").textContent="Đang đọc ảnh "+Math.round(e.progress*100)+"%"}
      }),timeout]);
      await worker.setParameters({tessedit_pageseg_mode:"6",preserve_interword_spaces:"1"});
      return (await Promise.race([worker.recognize(canvas),timeout])).data.text;
    } finally {clearTimeout(timer);worker?.terminate()}
  }
  for(const selector of ['#page-materials [data-action="material-new"]','#page-inventory [data-action="receive-open"]']){
    const button=document.createElement("button");
    button.className="btn-soft whitespace-nowrap";
    button.innerHTML='<i class="fa-solid fa-file-import" aria-hidden="true"></i> Nhập file';
    document.querySelector(selector).before(button);
    button.onclick=open;
  }
  function open(){
    rows=[];book=null;fingerprint="";
    dialog.innerHTML=`<div class="modal-head"><h3 class="card-title">Nhập hóa đơn vào kho</h3><button class="btn-ghost" id="billClose">Đóng</button></div>
    <div class="modal-body">
    <div class="rounded-xl bg-slate-50 p-3 space-y-2">
    <label class="field-label" for="billFile">Ảnh hóa đơn hoặc Excel · tối đa 12 MB</label>
    <input type="file" class="input" id="billFile" accept=".xlsx,.xls,.csv,image/jpeg,image/png,image/webp">
    <p class="text-xs text-slate-600">Excel gồm tên hoặc mã, đơn vị, số lượng, đơn giá hoặc thành tiền. Với ảnh, chụp thẳng và rõ từng dòng tên, số lượng, đơn giá. Ảnh được đọc trên thiết bị.</p>
    <select class="input" id="billSheet" aria-label="Trang tính" hidden></select>
    <details id="billSource" hidden><summary>Văn bản nhận dạng</summary><pre class="whitespace-pre-wrap text-xs"></pre></details>
    <div role="status" id="billMsg" class="font-semibold text-amber-800"></div></div>
    <div class="grid sm:grid-cols-2 gap-2"><label>Ngày mua (trống = ngày nhập)<input type="date" class="input" id="billPurchase"></label><label>Ngày nhập<input id="billDate" class="input" type="date" value="${today()}" required></label><label>Nhà cung cấp<input class="input" id="billSupplier" list="supplierList"></label></div>
    <div id="billRows" class="space-y-3"></div>
    <button class="btn-soft" id="billAdd">+ Thêm dòng</button>
    <p class="text-xs">Kiểm tra đủ dòng, đơn vị mua và giá trước khi nhập. Giá mua trong danh mục sẽ cập nhật theo dòng cuối cùng. Nguyên liệu mới dùng quy đổi 1:1.</p>
    <label><input type="checkbox" id="billPay"> Ghi khoản chi vào sổ thu chi</label></div>
    <div class="modal-foot"><strong class="mr-auto" id="billTotal"></strong><button class="btn-primary" id="billGo">Xác nhận nhập kho</button></div>`;
    $("billClose").onclick=()=>dialog.close();
    $("billFile").onchange=read;
    $("billSheet").onchange=sheet;
    $("billAdd").onclick=()=>{rows.push(line("","","",""));draw()};
    $("billGo").onclick=submit;
    draw();dialog.showModal();
  }
  dialog.oncancel=e=>{if(busy)e.preventDefault()};
  function lock(on){busy=on;dialog.inert=on}
  function sheet(){
    rows=[];
    try {
      const ws=book.Sheets[book.SheetNames[$("billSheet").selectedIndex]];
      const range=XLSX.utils.decode_range(ws["!ref"]||"A1");
      if(range.e.r>5000||range.e.c>200) throw Error("Hãy cắt bảng về vùng hóa đơn.");
      rows=excel(XLSX.utils.sheet_to_json(ws,{header:1,defval:"",raw:true}));
      status();
    }catch(e){$("billMsg").textContent=e.message;draw()}
  }
  function status(){
    if(rows.length>200){rows=[];throw Error("Tối đa 200 dòng mỗi lần. Hãy chia nhỏ hóa đơn.")}
    $("billMsg").textContent=(readLS(fingerprint,false)?"File này đã được nhập trên trình duyệt này. Kiểm tra để tránh nhập trùng. ":"")+(rows.length?"Đã nhận "+rows.length+" dòng. Đối chiếu lại với hóa đơn gốc.":"Chưa nhận được dòng nào. Thử file khác hoặc thêm dòng thủ công.");
    draw();
  }
  async function read(){
    const file=$("billFile").files[0];if(!file)return;
    lock(true);rows=[];draw();
    $("billSheet").hidden=$("billSource").hidden=true;
    $("billMsg").textContent="Đang đọc file…";
    try{
      if(file.size>12*1024*1024)throw Error("File vượt quá 12 MB.");
      const buffer=await file.arrayBuffer();
      fingerprint="kf.invoice."+Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",buffer))).join("-");
      if(/\.(xlsx?|csv)$/i.test(file.name)){
        const X=await loadXLSX();
        book=X.read(buffer,{type:"array",cellHTML:false});
        $("billSheet").innerHTML=book.SheetNames.map(n=>`<option>${esc(n)}</option>`).join("");
        $("billSheet").hidden=book.SheetNames.length<2;
        sheet();
      } else {
        $("billMsg").textContent="Đang tải bộ đọc tiếng Việt…";
        const text=await recognize(file);
        $("billSource").hidden=false;
        $("billSource").querySelector("pre").textContent=text;
        rows=photo(text);status();
      }
    }catch(e){$("billMsg").textContent="Không đọc được file. "+e.message}
    finally{lock(false)}
  }
  function draw(){
    const options=active().map(m=>`<option value="${m.id}">${esc(m.code+" · "+matLabel(m)+" / "+m.purchase_unit)}</option>`).join("");
    $("billRows").innerHTML=rows.map((r,i)=>{
      const input=(k,label,type="text")=>`<label class="text-xs">${label}<input class="input" data-field="${k}" type="${type}" step="any" value="${esc(r[k])}"></label>`;
      return `<div class="border rounded-xl p-3 space-y-2 bg-white" data-index="${i}">
      <div class="flex justify-between items-center"><b>${i+1}. ${esc(r.name||"Nguyên liệu")}</b><button class="btn-ghost text-rose-600" data-del="${i}">Bỏ dòng</button></div>
      <select class="input" data-field="id" aria-label="Ghép nguyên liệu"><option value="">Chọn nguyên liệu trong kho…</option><option value="new">+ Tạo nguyên liệu mới</option>${options}</select>
      ${r.id==="new"?'<div class="grid grid-cols-2 gap-2">'+input("name","Tên mới")+input("category","Nhóm")+'</div>':""}
      <div class="grid grid-cols-3 gap-2">${input("unit","Đơn vị mua")}${input("qty","Số lượng","number")}${input("price","Đơn giá (đ)","number")}</div>
      <div class="flex justify-between gap-2"><span class="text-xs text-amber-800"></span><strong></strong></div></div>`;
    }).join("");
    [...$("billRows").children].forEach((el,i)=>{
      el.querySelector("select").value=rows[i].id;
      el.querySelector("button").onclick=()=>{rows.splice(i,1);draw()};
      el.oninput=e=>{
        const r=rows[i],k=e.target.dataset.field;
        if(!k)return;
        r[k]=e.target.value;
        if(k==="id"){
          if(!r.unit)r.unit=materialById(r.id)?.purchase_unit||"";
          draw();
        }else total();
      };
    });
    total();
  }
  function total(){
    let valid=rows.length>0,sum=0;
    [...$("billRows").children].forEach((el,i)=>{
      const r=rows[i],m=materialById(r.id),cost=r.qty*r.price;
      const issue=!r.id||(!m&&r.id!=="new")?"Chọn trong kho hoặc tạo mới":r.id==="new"&&(!norm(r.name)||!r.category.trim())?"Điền tên và nhóm":!r.unit.trim()?"Thiếu đơn vị":m&&norm(r.unit)!==norm(m.purchase_unit)?"Kho mua theo "+m.purchase_unit+". Kiểm tra quy đổi.":!(r.qty>0&&r.price>0&&Number.isFinite(cost))?"Kiểm tra số lượng và giá":"";
      if(issue)valid=false;
      el.querySelector("span").textContent=issue||(r.sum!==""&&Math.abs(cost-r.sum)>1?"Lệch thành tiền gốc "+fmtVND(r.sum):m?"Đã ghép · Giá cũ "+fmtVND(m.purchase_price):"Sẽ tạo mới");
      el.querySelector("strong").textContent=fmtVND(cost);
      sum+=cost;
    });
    $("billTotal").textContent=rows.length+" dòng · "+fmtVND(sum);
    $("billGo").disabled=!valid;
    return valid;
  }

  async function submit(){
    if(busy||!total()||!$("billDate").reportValidity()||!validPurchaseDate($("billPurchase"),$("billDate").value))return;
    if(!confirm("Nhập "+$("billTotal").textContent+" và cập nhật giá mua?"+($("billPay").checked?" Sẽ ghi khoản chi.":"")+"\n"+$("billMsg").textContent))return;
    lock(true);
    const supplier=$("billSupplier").value.trim(),created=new Map();
    let done=0;
    try{
      while(rows.length){
        const r=rows[0],price=+r.price;
        if(r.id==="new"){
          const key=norm(r.name);
          let m=created.get(key);
          if(!m){
            if(S.materials.some(x=>norm(matLabel(x))===key))throw Error("Đã có "+r.name+". Hãy chọn trong kho hoặc sửa tên.");
            [m]=await db.insert("kf_materials",{category:r.category.trim(),name:r.name.trim(),variant:"",supplier,purchase_unit:r.unit.trim(),use_unit:r.unit.trim(),conversion:1,purchase_price:price,min_stock:0,note:""});
            created.set(key,m);S.materials.push(m);
          }
          if(norm(m.purchase_unit)!==norm(r.unit))throw Error("Khác đơn vị mua. Kiểm tra lại.");
          r.id=String(m.id);
        }
        await db.rpc("kf_receive",{p_material:+r.id,p_purchase_qty:+r.qty,p_purchase_price:price,p_date:$("billDate").value,p_supplier:supplier,p_note:purchaseNote($("billPurchase").value,"Nhập file hóa đơn"),p_pay:$("billPay").checked,p_source:"purchase"});
        rows.shift();done++;
        if(fingerprint)writeLS(fingerprint,true);
        await db.update("kf_materials",+r.id,{purchase_price:price,updated_at:new Date().toISOString()});
      }
      dialog.close();toast("Đã nhập kho "+done+" dòng và cập nhật giá mua.");
    }catch(e){
      $("billMsg").textContent="Đã nhập "+done+" dòng. Kiểm tra lịch sử và giá trước khi thử lại. "+e.message;
      dialog.querySelector(".modal-body").scrollTop=0;
    }finally{
      histLoaded=false;
      try{await reload("materials","lots","cash")}catch(e){showError(e)}
      lock(false);draw();
    }
  }
})();

// Lưu ngày mua cùng ghi chú phiếu, giữ nguyên ngày nhập cho FIFO và sổ quỹ.
function purchaseNote(date,note) {
  return [date && "Ngày mua: "+date,note].filter(Boolean).join(" · ");
}
function validPurchaseDate(input,received) {
  input.max=received || "9999-12-31";
  return input.reportValidity();
}
async function purchasePages(table,query) {
  const rows=[];
  for(;;) {
    const page=await db.select(table,query+"&order=id.desc&limit=500&offset="+rows.length);
    rows.push(...page);
    if(page.length<500)return rows;
  }
}
async function loadPurchases() {
  const [lots,notes]=await Promise.all([
    purchasePages("kf_lots","select=*&source=eq.purchase"),
    purchasePages("kf_movements","select=id,lot_id,note&kind=eq.in&note=like.Ng%C3%A0y%20mua%3A*")
  ]);
  const dates=new Map(notes.map(n=>[n.lot_id,n.note?.match(/^Ngày mua: (\d{4}-\d{2}-\d{2})/)?.[1]]));
  const history=new Map();
  for(const l of lots) {
    const explicit=dates.get(l.id);
    const row={...l,date:explicit||l.received_on,estimated:!explicit};
    if(!history.has(l.material_id))history.set(l.material_id,[]);
    history.get(l.material_id).push(row);
  }
  for(const list of history.values())list.sort((a,b)=>b.date.localeCompare(a.date)||b.id-a.id);
  return history;
}
function purchasePrice(l,m) {
  return l ? num(l.purchase_price,num(l.unit_cost)*m.conversion) : m.purchase_price;
}
function purchaseCells(m) {
  const list=S.purchases?.get(m.id)||[];
  const [last,prev]=list;
  const price=purchasePrice(last,m);
  const diff=prev?Math.round(price-purchasePrice(prev,m)):0;
  return `<td class="whitespace-nowrap">${last?`<details>
    <summary class="text-emerald-700 font-bold cursor-pointer">${esc(fmtDate(last.date))}${last.estimated?" *":""}</summary>
    <div class="mt-2 space-y-2 text-xs" style="max-height:240px;overflow:auto">
    ${list.map(l=>`<div class="border-b pb-2"><b>${esc(fmtDate(l.date))}${l.estimated?" *":""} · ${fmtVND(purchasePrice(l,m))}/${esc(m.purchase_unit)}</b>
      <p class="text-slate-500">Nhập ${esc(fmtDate(l.received_on))} · ${fmtQty(num(l.purchase_qty)||l.qty_in/m.conversion)} ${esc(m.purchase_unit)}</p>
      ${esc(l.supplier||"")}</div>`).join("")}
    <p>* Dùng ngày nhập khi thiếu ngày mua.</p></div></details>
    <p class="text-xs text-slate-500">${list.length} lần mua</p>`:S.purchases?"Chưa mua":"Chưa tải được"}</td>
    <td class="num whitespace-nowrap font-bold">${last ? fmtQty(num(last.purchase_qty)||last.qty_in/m.conversion)+" "+esc(m.purchase_unit) : "—"}</td>
    <td class="num whitespace-nowrap">${fmtVND(price)}/${esc(m.purchase_unit)}
    ${prev?`<p class="text-xs ${diff>0?"text-rose-600":"text-emerald-700"}">${diff?((diff>0?"+":"−")+fmtVND(Math.abs(diff))):"Không đổi"} so với lần trước</p>`:""}</td>`;
}

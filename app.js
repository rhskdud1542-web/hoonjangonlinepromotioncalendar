const PRODUCTS=['돼지왕구이','갈비탕','설렁탕','꼬리곰탕','사골곰탕','소곱창전골','떡갈비','한우소불고기','소왕갈비','소양념구이','양념LA갈비','한돈양념구이'];
const PLATFORMS=['네이버','쿠팡','톡스토어','토스','자사몰'];
const COLORS={'네이버':'#03c75a','쿠팡':'#e94b35','톡스토어':'#f7d900','토스':'#3b82f6','자사몰':'#7c5ce7'};
const STATUSES=['확정','제안중','취소'];
const STORAGE_KEY='price-calendar-events-v1';
const SUPABASE_URL='https://ixxlntljzgweilvgnshj.supabase.co';
const SUPABASE_KEY='sb_publishable_62Akvuc-VqujSY27lvYxvw_3gCN-DE0';
let events=[];
let db=null;
let realtimeChannel=null;
let viewDate=new Date(); viewDate.setDate(1);
let selectedProducts=new Set();
let isCompactView=true;
const $=s=>document.querySelector(s), $$=s=>document.querySelectorAll(s);
const pad=n=>String(n).padStart(2,'0');
const localDate=d=>`${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
const money=n=>Number(n).toLocaleString('ko-KR')+'원';
const esc=s=>String(s).replace(/[&<>'"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'}[c]));

async function init(){
  $('#product').innerHTML=PRODUCTS.map(x=>`<option>${x}</option>`).join('');
  $('#platform').innerHTML=PLATFORMS.map(x=>`<option>${x}</option>`).join('');
  $('#platformFilter').innerHTML+='<option>'+PLATFORMS.join('</option><option>')+'</option>';
  populateMonthSelect();
  const t=new Date(); $('#startDate').value=localDate(t); $('#endDate').value=localDate(t);
  bind(); render();
  if(!window.supabase){$('#savedAt').textContent='공유 저장 연결 실패';showModal('공유 저장 모듈을 불러오지 못했습니다. 인터넷 연결을 확인해주세요.');return}
  db=window.supabase.createClient(SUPABASE_URL,SUPABASE_KEY);
  await loadSharedEvents();
  subscribeSharedEvents();
}
function bind(){
  $('#eventForm').addEventListener('submit',saveEvent);
  $('#prevMonth').onclick=()=>{viewDate.setMonth(viewDate.getMonth()-1);render()};
  $('#nextMonth').onclick=()=>{viewDate.setMonth(viewDate.getMonth()+1);render()};
  $('#todayBtn').onclick=()=>{viewDate=new Date();viewDate.setDate(1);render()};
  $('#listMonthSelect').onchange=e=>{const [y,m]=e.target.value.split('-').map(Number);viewDate=new Date(y,m-1,1);render()};
  $('#productSearch').oninput=renderCalendar; $('#platformFilter').onchange=()=>{renderCalendar();renderList()};
  $('#compactView').onclick=()=>setCalendarView(true); $('#detailView').onclick=()=>setCalendarView(false);
  $('#cancelEdit').onclick=resetForm; $('#clearSelection').onclick=()=>{selectedProducts.clear();renderCalendar()};
  $('#price').oninput=e=>e.target.value=e.target.value.replace(/\D/g,'').replace(/\B(?=(\d{3})+(?!\d))/g,',');
  $('#modalClose').onclick=()=>$('#modal').classList.add('hidden');
  $('#modal').onclick=e=>{if(e.target.id==='modal')$('#modal').classList.add('hidden')};
  $('#excelDownload').onclick=downloadExcel; $('#excelUpload').onchange=uploadExcel;
}
function populateMonthSelect(){const base=viewDate.getFullYear();let html='';for(let y=base-3;y<=base+5;y++)for(let m=1;m<=12;m++)html+=`<option value="${y}-${pad(m)}">${y}년 ${m}월</option>`;$('#listMonthSelect').innerHTML=html}
function formData(){return {id:$('#editId').value||crypto.randomUUID(),start:$('#startDate').value,end:$('#endDate').value,product:$('#product').value,platform:$('#platform').value,price:Number($('#price').value.replace(/,/g,'')),discount:Number($('#discount').value),name:$('#eventName').value.trim(),status:$('#eventStatus').value}}
// 동일 상품 + 동일 플랫폼의 날짜가 겹칠 때만 중복이다.
// 상품이 같아도 플랫폼이 다르면 같은 날짜에 동시에 운영할 수 있다.
function overlaps(a,b){return a.status!=='취소'&&b.status!=='취소'&&a.product===b.product&&a.platform===b.platform&&a.start<=b.end&&a.end>=b.start&&a.id!==b.id}
function toDbEvent(e,includeId=true,includeStatus=true){const row={start_date:e.start,end_date:e.end,product:e.product,platform:e.platform,price:e.price,discount:e.discount,name:e.name};if(includeStatus)row.status=STATUSES.includes(e.status)?e.status:'확정';if(includeId)row.id=e.id;return row}
function fromDbEvent(row){return {id:row.id,start:row.start_date,end:row.end_date,product:row.product,platform:row.platform,price:Number(row.price),discount:Number(row.discount),name:row.name,status:STATUSES.includes(row.status)?row.status:'확정'}}
function statusClass(status){return status==='제안중'?'proposed':status==='취소'?'cancelled':'confirmed'}
function statusBadge(status){const s=STATUSES.includes(status)?status:'확정';return `<em class="status-badge ${statusClass(s)}">${s}</em>`}
async function loadSharedEvents(){
  if(!db)return;
  const {data,error}=await db.from('promotion_events').select('*').order('start_date',{ascending:true});
  if(error){$('#savedAt').textContent='공유 저장 연결 실패';showModal(`공유 데이터를 불러오지 못했습니다. (${error.message})`);return}
  events=(data||[]).map(fromDbEvent);
  localStorage.setItem(STORAGE_KEY,JSON.stringify(events));
  $('#savedAt').textContent='공유 데이터 연결됨';
  render();
}
function subscribeSharedEvents(){
  if(!db||realtimeChannel)return;
  realtimeChannel=db.channel('promotion-events-shared').on('postgres_changes',{event:'*',schema:'public',table:'promotion_events'},()=>loadSharedEvents()).subscribe();
}
async function saveEvent(e){
  e.preventDefault(); const item=formData();
  if(item.end<item.start)return showModal('종료일은 시작일보다 빠를 수 없습니다.','일정 확인');
  if(events.some(x=>overlaps(x,item)))return showModal('해당 상품과 플랫폼은 선택한 기간에 이미 행사가 등록되어 있습니다.','일정 중복 확인');
  if(!db)return showModal('공유 저장소에 연결되지 않았습니다. 잠시 후 다시 시도해주세요.','저장소 연결 확인');
  const i=events.findIndex(x=>x.id===item.id),button=$('#eventForm button[type=submit]'),original=events[i];button.disabled=true;
  const error=await writeEvent(item,original);
  button.disabled=false;
  if(error){
    const msg=String(error.message||'');
    if(error.code==='23P01')return showModal('해당 상품과 플랫폼은 선택한 기간에 이미 행사가 등록되어 있습니다.','일정 중복 확인');
    if(msg.toLowerCase().includes('status'))return showModal('진행상황까지 포함해 모든 항목을 수정하려면 Supabase SQL을 먼저 실행해야 합니다. 일부만 저장되지 않도록 이번 수정은 취소되었습니다.','Supabase 설정 필요');
    return showModal(`행사를 저장하지 못했습니다. (${error.message})`,'저장 실패');
  }
  await loadSharedEvents(); resetForm(); toast(i>=0?'행사가 수정되었습니다.':'행사가 등록되었습니다.');
}
async function writeEvent(item,original){
  if(original){
    const updated=await db.from('promotion_events').update(toDbEvent(item,false,true)).eq('id',item.id);
    return updated.error;
  }
  const inserted=await db.from('promotion_events').insert(toDbEvent(item,true,true));
  return inserted.error;
}
function persist(msg){localStorage.setItem(STORAGE_KEY,JSON.stringify(events));$('#savedAt').textContent='방금 자동 저장됨';if(msg)toast(msg)}
function render(){renderCalendar();renderList();updateCount()}
function setCalendarView(compact){
  isCompactView=compact;
  $('#compactView').classList.toggle('active',compact);
  $('#detailView').classList.toggle('active',!compact);
  renderCalendar();
}
function renderCalendar(){
  const y=viewDate.getFullYear(),m=viewDate.getMonth(),days=new Date(y,m+1,0).getDate(),today=localDate(new Date());
  $('#monthTitle').textContent=`${y}년 ${m+1}월`;
  const head=['<tr><th class="product-head">상품명 / 선택</th>'];
  for(let d=1;d<=days;d++){const date=new Date(y,m,d),key=localDate(date),w=date.getDay();head.push(`<th class="date-head ${w===0||w===6?'weekend':''} ${key===today?'today':''}"><span class="day">${m+1}/${d}</span><br>${['일','월','화','수','목','금','토'][w]}</th>`)}
  $('#calendarTable thead').innerHTML=head.join('')+'</tr>';
  const q=$('#productSearch').value.trim().toLowerCase(),pf=$('#platformFilter').value;
  const visible=PRODUCTS.filter(p=>p.toLowerCase().includes(q)&&(selectedProducts.size===0||selectedProducts.has(p)));
  $('#calendarTable').classList.toggle('compact-mode',isCompactView);
  $('#calendarTable tbody').innerHTML=visible.map((p,pi)=>{
    let row=`<tr><td class="product-cell"><div class="product-info"><input type="checkbox" data-product="${p}" ${selectedProducts.has(p)?'checked':''}><div><strong>${p}</strong><small>SKU-${String(PRODUCTS.indexOf(p)+1).padStart(3,'0')}</small></div></div></td>`;
    for(let d=1;d<=days;d++){
      const key=`${y}-${pad(m+1)}-${pad(d)}`;
      if(isCompactView){
        const dayEvents=events.filter(e=>e.product===p&&e.start<=key&&e.end>=key&&(!pf||e.platform===pf));
        let compactContent='';
        if(dayEvents.length===1){
          const ev=dayEvents[0];
          compactContent=`<div class="compact-event event-chip status-${statusClass(ev.status)}" data-id="${ev.id}" style="--platform-color:${COLORS[ev.platform]}" title="${ev.platform} · ${esc(ev.name)} · ${money(ev.price)} · ${ev.discount}% · ${ev.status||'확정'}"><span class="compact-platform">${ev.platform}</span>${statusBadge(ev.status)}<b>${esc(ev.name)}</b><small>${Number(ev.price).toLocaleString()}원 · ${ev.discount}%</small></div>`;
        }else if(dayEvents.length>1){
          compactContent=`<div class="multi-event-list">${dayEvents.map(ev=>`<div class="multi-event-line status-${statusClass(ev.status)}" data-id="${ev.id}" style="--platform-color:${COLORS[ev.platform]}" title="${ev.platform} · ${esc(ev.name)} · ${money(ev.price)} · ${ev.discount}% · ${ev.status||'확정'}"><div><span>${ev.platform}</span>${statusBadge(ev.status)}<b>${esc(ev.name)}</b></div><small>${Number(ev.price).toLocaleString()}원 · ${ev.discount}%</small></div>`).join('')}</div>`;
        }
        row+=`<td class="date-cell compact-date-cell ${key===today?'today':''}">${compactContent}</td>`;
      }else{
        row+=`<td class="date-cell ${key===today?'today':''}">`+PLATFORMS.map(pl=>{
          const ev=events.find(e=>e.product===p&&e.platform===pl&&e.start<=key&&e.end>=key&&(!pf||e.platform===pf));
          return `<div class="platform-slot" title="${pl}"><span class="platform-tag" style="color:${COLORS[pl]}">${pl}</span>${ev?`<div class="event-chip status-${statusClass(ev.status)}" data-id="${ev.id}" title="${esc(ev.name)} · ${money(ev.price)} · ${ev.discount}% · ${ev.status||'확정'}"><span class="chip-platform" style="background:${COLORS[pl]}">${pl}</span>${statusBadge(ev.status)}<b>${esc(ev.name)}</b><span>${Number(ev.price).toLocaleString()}원 · ${ev.discount}%</span></div>`:''}</div>`}).join('')+'</td>';
      }
    }
    return row+'</tr>'}).join('');
  $$('[data-product]').forEach(x=>x.onchange=()=>{x.checked?selectedProducts.add(x.dataset.product):selectedProducts.delete(x.dataset.product);renderCalendar()});
  $$('.event-chip').forEach(x=>x.onclick=()=>editEvent(x.dataset.id));
  $$('.multi-event-line').forEach(x=>x.onclick=()=>editEvent(x.dataset.id));
  $('#selectedBar').classList.toggle('hidden',!selectedProducts.size);$('#selectedCount').textContent=selectedProducts.size;
}
function filteredEvents(){const q=$('#productSearch').value.trim().toLowerCase(),p=$('#platformFilter').value,y=viewDate.getFullYear(),m=viewDate.getMonth(),monthStart=`${y}-${pad(m+1)}-01`,monthEnd=localDate(new Date(y,m+1,0));return [...events].filter(e=>e.start<=monthEnd&&e.end>=monthStart&&e.product.toLowerCase().includes(q)&&(!p||e.platform===p)).sort((a,b)=>a.start.localeCompare(b.start))}
function renderList(){const rows=filteredEvents(),label=`${viewDate.getFullYear()}년 ${viewDate.getMonth()+1}월`,value=`${viewDate.getFullYear()}-${pad(viewDate.getMonth()+1)}`,select=$('#listMonthSelect');if(![...select.options].some(o=>o.value===value))select.add(new Option(label,value));select.value=value;$('#eventListBody').innerHTML=rows.length?rows.map(e=>`<tr><td><b>${esc(e.name)}</b></td><td>${statusBadge(e.status)}</td><td>${e.product}</td><td><span class="badge">${e.platform}</span></td><td>${e.start.replaceAll('-','.')} ~ ${e.end.replaceAll('-','.')}</td><td class="price">${money(e.price)}</td><td class="discount">${e.discount}%</td><td><div class="row-actions"><button class="mini-btn" onclick="editEvent('${e.id}')">수정</button><button class="mini-btn delete" onclick="deleteEvent('${e.id}')">삭제</button></div></td></tr>`).join(''):`<tr><td colspan="8" class="empty">${label}에 등록된 행사가 없습니다.</td></tr>`}
function editEvent(id){const e=events.find(x=>x.id===id);if(!e)return;$('#editId').value=e.id;$('#startDate').value=e.start;$('#endDate').value=e.end;$('#product').value=e.product;$('#platform').value=e.platform;$('#price').value=Number(e.price).toLocaleString();$('#discount').value=e.discount;$('#eventName').value=e.name;$('#eventStatus').value=STATUSES.includes(e.status)?e.status:'확정';$('#formTitle').textContent='행사 수정';$('#submitText').textContent='수정 저장';$('#cancelEdit').classList.remove('hidden');scrollTo({top:0,behavior:'smooth'})}
function resetForm(){const s=$('#startDate').value,e=$('#endDate').value;$('#eventForm').reset();$('#editId').value='';$('#startDate').value=s;$('#endDate').value=e;$('#eventStatus').value='확정';$('#formTitle').textContent='행사 등록';$('#submitText').textContent='행사 등록';$('#cancelEdit').classList.add('hidden')}
async function deleteEvent(id){const e=events.find(x=>x.id===id);if(!e||!confirm(`'${e.name}' 행사를 삭제하시겠습니까?`))return;if(!db)return showModal('공유 저장소에 연결되지 않았습니다.');const {error}=await db.from('promotion_events').delete().eq('id',id);if(error)return showModal(`행사를 삭제하지 못했습니다. (${error.message})`);await loadSharedEvents();toast('행사가 삭제되었습니다.')}
function updateCount(){const t=localDate(new Date()),active=events.filter(e=>e.start<=t&&e.end>=t).length;$('#eventCount').textContent=`${active}건 운영 중`}
function showModal(msg,title='일정 확인'){$('#modalTitle').textContent=title;$('#modalMessage').textContent=msg;$('#modal').classList.remove('hidden')}
function toast(msg){const t=$('#toast');t.textContent=msg;t.classList.add('show');clearTimeout(t._timer);t._timer=setTimeout(()=>t.classList.remove('show'),2200)}
function downloadBlob(blob,name){const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)}
function downloadJSON(){downloadBlob(new Blob([JSON.stringify(events,null,2)],{type:'application/json'}),`프로모션운영캘린더_${localDate(new Date())}.json`);toast('JSON 파일을 저장했습니다.')}
function rowsForExcel(){return events.map(e=>({'행사명':e.name,'진행상황':e.status||'확정','상품':e.product,'플랫폼':e.platform,'시작일':e.start,'종료일':e.end,'행사판매가':e.price,'할인율(%)':e.discount}))}
function downloadExcel(){if(typeof XLSX==='undefined')return showModal('엑셀 모듈을 불러오지 못했습니다. 인터넷 연결을 확인해주세요.');const wb=XLSX.utils.book_new(),ws=XLSX.utils.json_to_sheet(rowsForExcel());ws['!cols']=[{wch:20},{wch:10},{wch:16},{wch:12},{wch:12},{wch:12},{wch:14},{wch:11}];XLSX.utils.book_append_sheet(wb,ws,'행사계획');XLSX.writeFile(wb,`프로모션운영캘린더_${localDate(new Date())}.xlsx`);toast('엑셀 파일을 저장했습니다.')}
function uploadExcel(e){const f=e.target.files[0];if(!f)return;if(typeof XLSX==='undefined')return showModal('엑셀 모듈을 불러오지 못했습니다.');if(!db)return showModal('공유 저장소에 연결되지 않았습니다.');const r=new FileReader();r.onload=async ev=>{try{const wb=XLSX.read(ev.target.result,{type:'array'}),data=XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]],{raw:false});let skipped=0;const accepted=[];for(const x of data){const status=String(x['진행상황']||'확정').trim();const item={id:crypto.randomUUID(),name:String(x['행사명']||'').trim(),product:String(x['상품']||'').trim(),platform:String(x['플랫폼']||'').trim(),start:normalizeDate(x['시작일']),end:normalizeDate(x['종료일']),price:Number(String(x['행사판매가']||0).replace(/[^0-9]/g,'')),discount:Number(String(x['할인율(%)']||0).replace(/[^0-9.]/g,'')),status:STATUSES.includes(status)?status:'확정'};if(!item.name||!PRODUCTS.includes(item.product)||!PLATFORMS.includes(item.platform)||!item.start||!item.end||item.end<item.start||[...events,...accepted].some(v=>overlaps(v,item))){skipped++;continue}accepted.push(item)}if(accepted.length){const {error}=await db.from('promotion_events').insert(accepted.map(x=>toDbEvent(x)));if(error)return showModal(`엑셀 데이터를 저장하지 못했습니다. (${error.message})`)}await loadSharedEvents();toast(`${accepted.length}건 등록 · ${skipped}건 제외`)}catch{showModal('엑셀 파일 형식을 확인해주세요.')}};r.readAsArrayBuffer(f);e.target.value=''}
function normalizeDate(v){if(!v)return'';const s=String(v).trim().replace(/[./]/g,'-');const m=s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);return m?`${m[1]}-${pad(m[2])}-${pad(m[3])}`:''}
init();

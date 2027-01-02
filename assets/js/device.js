(() => {
  'use strict';
  const $=id=>document.getElementById(id);
  const keys=['fw-marks','fw-stars','fw-recent',...['stars','done','lastEx','pos','exerciseBpm','bpm','metronome','logs','preferences'].map(k=>'fw-room:'+k)];
  const dialog=$('deviceData');
  const el=(tag,str)=>{const n=document.createElement(tag);n.textContent=str;return n};
  const msg=s=>$('dataMessage').textContent=s;
  const fmt=t=>new Date(t).toLocaleString('zh-CN',{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'});
  function read(){
    const result={};
    for(const key of keys){
      const raw=localStorage.getItem(key);
      if(raw!==null)result[key]=JSON.parse(raw);
    }
    return result;
  }
  const record=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
  function check(ok){if(!ok)throw new Error('备份内容不完整或格式不兼容。')}
  const integer=(x,min,max)=>Number.isSafeInteger(x)&&x>=min&&x<=max;
  const range=(x,min,max)=>(typeof x==='number'||(typeof x==='string'&&/^\d{1,3}$/.test(x)))&&integer(+x,min,max);
  function validate(data){
    check(record(data)&&Object.keys(data).length>0);
    for(const [k,v] of Object.entries(data)){
      check(keys.includes(k));
      if(['fw-stars','fw-recent'].includes(k))check(Array.isArray(v)&&v.length<=50000&&v.every(x=>integer(x,1,Number.MAX_SAFE_INTEGER)));
      else if(k==='fw-marks')check(Array.isArray(v)&&v.length<=600&&v.every(m=>record(m)&&Object.keys(m).length===6&&
        integer(m.id,1,Number.MAX_SAFE_INTEGER)&&['gp','images','pdf'].includes(m.key)&&integer(m.hash,0,4294967295)&&
        integer(m.pos,0,Number.MAX_SAFE_INTEGER)&&[.5,.65,.75,.85,1,1.25,1.5].includes(m.rate)&&['','入门','基础','进阶','挑战'].includes(m.level)));
      else if(['fw-room:done','fw-room:stars'].includes(k))check(Array.isArray(v)&&v.length<=84&&v.every(x=>integer(x,0,83)));
      else if(k==='fw-room:logs')check(record(v)&&Object.entries(v).every(([day,n])=>/^\d{4}-\d{1,2}-\d{1,2}$/.test(day)&&integer(n,0,100000)));
      else if(k==='fw-room:metronome'){
        check(record(v)&&Object.keys(v).every(field=>['meter','division','tone','vol','gap','metroLead','every','delta','goal','ramp','accent'].includes(field)));
        for(const field of ['meter','division','tone','gap','metroLead','every','delta'])check([...$(field).options].some(o=>o.value===v[field]));
        check(range(v.goal,30,260)&&range(v.vol,0,100)&&typeof v.ramp==='boolean'&&Array.isArray(v.accent)&&v.accent.length===parseInt(v.meter,10)&&v.accent.every(a=>integer(a,0,2)));
      }else if(k==='fw-room:preferences'){
        check(record(v));
        for(const [field,value] of Object.entries(v)){
          check(remember.includes(field));
          const node=$(field);
          if(node.type==='checkbox')check(typeof value==='boolean');
          else if(node.tagName==='SELECT')check([...node.options].some(o=>o.value===value));
          else check(range(value,430,450));
        }
      }else if(k==='fw-room:pos')check(range(v,1,12));
      else if(k==='fw-room:lastEx')check(integer(v,0,83));
      else check(range(v,30,k==='fw-room:bpm'?260:220));
    }
    return data;
  }
  // Only known, non-sensitive, device-local preferences. Never save form inputs or file contents.
  const remember=['stringVoice','tuning','refHz','minutes','rootNote','modeName','repeatDrill','lead','noteOn','clickOn','faster'];
  let timer,leaving=false,db,warning='';
  const connect=()=>db??=new Promise((resolve,reject)=>{
    const open=indexedDB.open('fw-guitar-local',1);
    open.onupgradeneeded=()=>open.result.createObjectStore('days',{keyPath:'day'});
    open.onerror=()=>reject(open.error);
    open.onsuccess=()=>resolve(open.result);
  });
  async function transaction(mode,operation){
    const database=await connect();
    return new Promise((resolve,reject)=>{
      const tx=database.transaction('days',mode);
      const req=operation(tx.objectStore('days'));
      tx.oncomplete=()=>resolve(req?.result);
      tx.onabort=()=>reject(tx.error);
    });
  }
  async function snapshot(){
    clearTimeout(timer);
    if(leaving)return;
    try{
      const data=validate(read());
      const now=new Date(),day=new Date(+now-now.getTimezoneOffset()*60000).toISOString().slice(0,10);
      await transaction('readwrite',s=>{
        const get=s.get(day);
        get.onsuccess=()=>{
          if(JSON.stringify(get.result?.data)===JSON.stringify(data))return;
          s.put({day,at:+now,data});
          const index=s.getAllKeys();
          index.onsuccess=()=>index.result.slice(0,-7).forEach(k=>s.delete(k));
        };
      });
    }catch{warning='自动备份暂不可用，建议手动导出。'}
  }
  const changed=()=>{clearTimeout(timer);timer=setTimeout(snapshot,850)};
  window.addEventListener('fw-data-change',changed);
  window.addEventListener('fw-storage-error',()=>{warning='浏览器未能写入记录，请检查本机剩余空间和网站存储设置。'});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)snapshot()});
  const prefs=keys.at(-1);
  try{
    const values=JSON.parse(localStorage.getItem(prefs)||'{}');
    validate({[prefs]:values});
    for(const [k,v] of Object.entries(values)){
      const n=$(k);
      if(n.type==='checkbox')n.checked=v;
      else n.value=v;
      n.dispatchEvent(new Event('change'));
    }
  }catch{}
  for(const k of remember)$(k).addEventListener('change',()=>{
    const values=Object.fromEntries(remember.map(id=>[id,$(id).type==='checkbox'?$(id).checked:$(id).value]));
    try{localStorage.setItem(prefs,JSON.stringify(values));changed()}catch{warning='工具偏好未能保存。'}
  });
  async function state(){
    let granted=false;
    try{granted=await navigator.storage.persisted()}catch{}
    $('persistData').hidden=granted||!navigator.storage?.persist;
    $('durableState').textContent=granted?'浏览器已允许持久存储':'使用浏览器默认存储';
  }
  $('persistData').onclick=async()=>{
    try{
      const granted=await navigator.storage.persist();
      msg(granted?'已启用持久存储，仍建议定期导出。':'浏览器未授予持久存储，仍可导出备份。');
      await state();
    }catch{msg('浏览器不支持此操作，请使用导出备份。')}
  };
  function write(data){
    for(const k of keys){
      if(Object.hasOwn(data,k))localStorage.setItem(k,JSON.stringify(data[k]));
      else localStorage.removeItem(k);
    }
  }
  function restore(data){
    validate(data);
    if(!confirm('将替换本机收藏、历史、练习记录与设置并刷新页面。请先保存手头的工作，确定恢复？'))return;
    const before=read();leaving=true;
    try{write(data);location.reload()}
    catch{leaving=false;write(before);msg('恢复失败，已尝试还原之前的记录。')}
  }
  $('exportData').onclick=()=>{
    try{
      const backup={app:'fw-guitar',version:1,exported:new Date().toISOString(),data:validate(read())};
      const a=document.createElement('a');
      a.href=URL.createObjectURL(new Blob([JSON.stringify(backup,null,2)],{type:'application/json'}));
      a.download='fw-guitar-'+backup.exported.slice(0,10)+'.json';
      a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);msg('已生成备份文件，请保存在自己的设备上。');
    }catch{msg('无法读取记录，请检查网站存储权限。')}
  };
  $('importData').onclick=()=>$('dataFile').click();
  $('dataFile').onchange=async e=>{
    const file=e.target.files[0];e.target.value='';
    if(!file)return;
    try{
      check(file.size<=4000000);
      const parsed=JSON.parse(await file.text());
      check(parsed.app==='fw-guitar'&&parsed.version===1&&record(parsed.data)&&Object.hasOwn(parsed.data,'fw-room:metronome')&&Object.hasOwn(parsed.data,'fw-room:lastEx'));
      restore(parsed.data);
    }catch{msg('请选择完整的 fw 吉他谱 JSON 备份。')}
  };
  $('removeData').onclick=async()=>{
    if(!confirm('清除本机曲谱收藏、最近打开、跟练记录、设置及自动备份？清除后无法撤销。'))return;
    leaving=true;clearTimeout(timer);
    try{
      if(window.indexedDB)await transaction('readwrite',s=>s.clear());
      write({});location.reload();
    }catch{leaving=false;msg('清除未完成，请检查浏览器的存储权限。')}
  };
  async function openData(){
    document.dispatchEvent(new Event('leavepractice'));
    dialog.showModal();state();msg(warning);
    const box=$('snapshots');box.textContent='正在读取…';
    try{
      const data=read(),summary=$('deviceCounts');
      summary.replaceChildren(...[['曲谱收藏','fw-stars'],['最近打开','fw-recent'],['跟完练习','fw-room:done']].map(([label,k])=>{
        const d=el('div',label);d.prepend(el('strong',data[k]?.length||0));return d;
      }));
      await snapshot();
      const rows=await transaction('readonly',s=>s.getAll());
      box.replaceChildren();
      for(const row of rows.reverse()){
        const d=el('div',fmt(row.at)+' · '+(row.data['fw-stars']?.length||0)+' 首收藏');
        d.className='dataLine';const action=el('button','恢复');
        action.onclick=()=>{try{restore(row.data)}catch{msg('这份备份无法恢复。')}};
        d.append(action);box.append(d);
      }
      if(!rows.length)box.textContent='暂无自动备份';
      msg(warning);
    }catch{box.textContent='浏览器未启用自动备份，可尝试导出文件。'}
  };
  document.querySelectorAll('[data-open-storage]').forEach(button=>button.onclick=openData);
  changed();
})();

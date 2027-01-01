(() => {
  'use strict';
  const $=id=>document.getElementById(id);
  const modal=$('submitModal'), form=$('submitForm'), category=$('submitCategory'), result=$('submitResult');
  const stages=[...form.querySelectorAll('.postStage')], password=$('submitPassword');
  const main='https://fwjita.de5.net', alternate='https://fwjita-share.ss20211111705.workers.dev';
  const endpoints=location.origin===alternate?[alternate,main]:[main,alternate];
  const fields=['submitSongGroup','submitSection','submitCategory','newCategory','artist','difficulty','skills','submitContributor','submitBilibili'];
  const draftKey='fw-upload-draft-v1';
  const selected=[], MB=1024**2;
  let step=0,controller,busy=false,api=null,restored=false;
  const size=n=>n<MB?Math.ceil(n/1024)+' KB':(n/MB).toFixed(1)+' MB';
  const filesSize=()=>selected.reduce((sum,f)=>sum+f.size,0);
  const type=f=>/\.gp[34578x]?$/i.test(f.name)?'GP':/\.pdf$/i.test(f.name)?'PDF':'图片';
  const text=(tag,content)=>{const e=document.createElement(tag);e.textContent=content;return e};
  function notice(msg,err=false){
    result.textContent=msg;result.classList.toggle('result-error',err);
    if(msg&&err)result.scrollIntoView({block:'nearest'});
  }
  function categories(items){
    const current=category.value;
    const values=[...new Set(items)].filter(x=>x&&x!=='__new__').sort((a,b)=>a.localeCompare(b,'zh'));
    category.replaceChildren(new Option('选择分类',''),...values.map(v=>new Option(v,v)),new Option('＋ 新建分类','__new__'));
    if(current&&!Array.from(category.options).some(o=>o.value===current))category.add(new Option(current,current),1);
    category.value=current;
  }
  function store(){
    try{sessionStorage.setItem(draftKey,JSON.stringify(Object.fromEntries(fields.map(k=>[k,$(k).value]))))}
    catch{$('draftHint').textContent='浏览器未允许暂存，刷新后需重新填写。'}
  }
  function restore(){
    if(restored)return;
    restored=true;
    const items=window.liveTabs || (typeof tabsData==='undefined'?[]:tabsData);
    categories(items.map(t=>t.category));
    try{
      const d=JSON.parse(sessionStorage.getItem(draftKey));
      if(!d)return;
      for(const k of fields)if(typeof d[k]==='string'){
        if(k==='submitCategory'&&d[k]&&![...category.options].some(o=>o.value===d[k]))category.add(new Option(d[k],d[k]),1);
        $(k).value=d[k];
      }
      $('newCategory').hidden=category.value!=='__new__';
      if(d.submitSongGroup)notice('已恢复文字草稿，请重新添加文件。');
    }catch{}
  }
  function status(label,state){
    $('submitStatus').textContent=label;
    $('submitStatus').dataset.state=state;
    $('emailSubmission').hidden=state!=='offline';
    $('retryApi').hidden=state==='checking'||state==='ok';
    $('submitWish').disabled=busy||(step===2&&!api);
  }
  async function connect(){
    if(busy)return;
    controller?.abort();api=null;
    const active=controller=new AbortController();
    status('正在连接，可先填写…','checking');
    // Race two read-only checks. Never retry a write automatically.
    try{
      const {origin,data}=await Promise.any(endpoints.map(async(origin,i)=>{
        if(i)await new Promise(r=>setTimeout(r,1200));
        if(active.signal.aborted)throw Error();
        const timer=setTimeout(()=>active.abort(),14000);
        try{
          const r=await fetch(origin+'/api/categories',{signal:active.signal,cache:'no-store',credentials:'omit',redirect:'error'});
          if(!r.ok)throw Error();
          const data=await r.json();
          if(!data.success||!Array.isArray(data.categories))throw Error();
          return {origin,data};
        }finally{clearTimeout(timer)}
      }));
      if(controller!==active)return;
      active.abort();
      categories(data.categories);
      if(data.submissionsEnabled!==true){status('在线投稿暂未开放','offline');return}
      api=origin;
      status('投稿服务已连接','ok');
    }catch{
      if(controller===active)status('服务连接失败，草稿已保留','offline');
    }
  }
  function drawFiles(){
    const box=$('fileTags');box.replaceChildren();
    selected.forEach((f,i)=>{
      const row=document.createElement('div');
      row.append(text('b',type(f)),text('span',f.name+' · '+size(f.size)));
      for(const [icon,label,offset] of [['↑','上移',-1],['↓','下移',1],['×','移除',0]]){
        const btn=text('button',icon);btn.type='button';btn.setAttribute('aria-label',label+' '+f.name);
        btn.disabled=!selected[i+offset];
        btn.onclick=()=>{
          selected.splice(i,1);if(offset)selected.splice(i+offset,0,f);
          drawFiles();notice('');
        };
        row.append(btn);
      }
      box.append(row);
    });
    $('fileTotal').textContent=selected.length?'已添加 '+selected.length+' / 16 份 · '+size(filesSize()):'';
  }
  function add(files){
    if(busy)return;
    const rejected=[];
    for(const f of files){
      const ext=f.name.split('.').pop().toLowerCase();
      let why='';
      if(!$('submitFiles').accept.split(',').includes('.'+ext)||!f.name.includes('.'))why='不支持这种格式';
      else if(!f.size)why='文件为空';
      else if(f.size>10*MB)why='超过 10 MB';
      else if(selected.length===16||filesSize()+f.size>50*MB)why='超出数量或总大小限制';
      else if(selected.some(t=>t.name===f.name&&t.size===f.size))why='已经添加';
      else if(type(f)!=='图片'&&selected.some(t=>type(t)===type(f)))why='同格式只能选一份';
      if(why)rejected.push(f.name+'：'+why);
      else selected.push(f);
    }
    if(selected.length&&!$('submitSongGroup').value){
      $('submitSongGroup').value=selected[0].name.replace(/\.[^.]+$/,'').slice(0,100);
      store();
    }
    drawFiles();notice(rejected.join('；'),!!rejected.length);
  }
  const name=()=> $('submitSongGroup').value.trim();
  const cat=()=>category.value==='__new__'?$('newCategory').value.trim():category.value;
  function stage(n){
    step=n;notice('');
    stages.forEach((s,i)=>s.hidden=n!==i);
    [...$('stages').children].forEach((s,i)=>s.classList.toggle('current',i===n));
    $('postBack').hidden=n===0;
    $('submitWish').textContent=n===2?'确认投稿':'下一步 →';
    $('submitWish').disabled=busy||(n===2&&!api);
    if(n===2){
      $('postPreview').replaceChildren(text('strong',name()),text('p',[$('submitSection').value,cat(),$('artist').value.trim(),$('difficulty').value,$('skills').value.trim()].filter(Boolean).join(' / ')),
        text('p','贡献者 · '+($('submitContributor').value.trim()||'匿名')),text('b',selected.length+' 份文件 · '+size(filesSize())),text('p',selected.map(f=>f.name).join('、')));
    }
    if(n===2&&(window.liveTabs||[]).some(t=>t.title.trim().toLowerCase()===name().toLowerCase())){
      $('postPreview').append(text('p','已有同名曲谱，请核对版本。不同编配可以继续提交。'));
    }
    modal.scrollTop=0;
  }
  function clear(){
    form.reset();selected.length=0;drawFiles();$('newCategory').hidden=true;
    try{sessionStorage.removeItem(draftKey)}catch{}
    stage(0);
  }
  function lock(b){
    busy=b;
    for(const item of [modal.querySelector('.close-btn'),$('uploadFields'),$('discard'),$('postBack'),$('submitWish')])item.disabled=b;
    $('uploadProgress').hidden=!b;
    form.setAttribute('aria-busy',String(b));
  }
  function upload(){
    if(!api||busy)return;
    const data=new FormData();
    for(const [key,value] of Object.entries({title:name(),section:$('submitSection').value,category:cat(),difficulty:$('difficulty').value,skills:$('skills').value.trim(),artist:$('artist').value.trim(),contributor:$('submitContributor').value.trim(),bilibili:$('submitBilibili').value.trim(),password:password.value}))data.set(key,value);
    selected.forEach(f=>data.append('files',f));
    const xhr=new XMLHttpRequest();
    xhr.open('POST',api+'/api/submit');xhr.timeout=150000;xhr.responseType='json';
    lock(true);$('uploadProgress').value=0;notice('正在上传…');
    xhr.upload.onprogress=e=>{
      if(!e.lengthComputable)return;
      const pct=Math.round(100*e.loaded/e.total);$('uploadProgress').value=pct;
      notice(pct===100?'已上传，正在等待服务器确认…':'正在上传 '+pct+'%');
    };
    xhr.onloadend=()=>{
      const d=xhr.response;
      lock(false);password.value='';
      if(xhr.status===201&&d?.success){
        const title=name();clear();form.hidden=true;
        $('receipt').hidden=false;$('receipt').querySelector('p').textContent='《'+title+'》已收到，审核通过后会出现在曲库。投稿编号 '+d.id;
        modal.scrollTop=0;return;
      }
      if(!xhr.status||!d||xhr.status>=500){
        notice('未收到投稿确认，文件和信息仍在。请先核对是否已送达，避免重复投稿。',true);
        if(endpoints[0]===api)endpoints.reverse();
        connect();
      }else{
        notice(d.error||'请检查文件和信息后重试。',true);
        if(xhr.status===403)password.focus();
      }
    };
    xhr.send(data);
  }
  form.onsubmit=e=>{
    e.preventDefault();
    if(busy)return;
    const invalid=(id,msg)=>{notice(msg,true);$(id).focus()};
    if(step===0&&!selected.length)return invalid('submitFiles','请先添加一份曲谱。');
    if(step===1){
      if(!name())return invalid('submitSongGroup','请填写曲名。');
      if(!cat())return invalid(category.value==='__new__'?'newCategory':'submitCategory','请选择或填写分类。');
      const link=$('submitBilibili').value.trim();
      if(link&&!/^https:\/\/space\.bilibili\.com\/\d+\/?$/.test(link))return invalid('submitBilibili','请填写 B 站个人空间网址，或将此项留空。');
      store();
    }
    if(step<2)return stage(step+1);
    if(!password.value)return invalid('submitPassword','请填写投稿密码。');
    upload();
  };
  category.onchange=()=>{$('newCategory').hidden=category.value!=='__new__';store()};
  form.oninput=e=>{if(fields.includes(e.target.id))store()};
  $('submitFiles').onchange=e=>{add([...e.target.files]);e.target.value=''};
  const pad=$('dropPad');
  pad.ondragover=e=>{e.preventDefault();pad.classList.add('drag')};
  pad.ondragleave=()=>pad.classList.remove('drag');
  pad.ondrop=e=>{e.preventDefault();pad.classList.remove('drag');add([...e.dataTransfer.files])};
  $('postBack').onclick=()=>stage(step-1);
  $('discard').onclick=()=>{if(confirm('清空本次选择的文件和文字草稿？'))clear()};
  $('retryApi').onclick=connect;
  $('another').onclick=()=>{$('receipt').hidden=true;form.hidden=false;stage(0);connect()};
  modal.oncancel=e=>{if(busy)e.preventDefault()};
  modal.addEventListener('close',()=>{
    password.value='';controller?.abort();controller=null;api=null;
    $('receipt').hidden=true;form.hidden=false;notice('');
  });
  $('openSubmitBtn').onclick=()=>{
    document.dispatchEvent(new Event('leavepractice'));
    modal.showModal();stage(step);restore();connect();
  };
  window.addEventListener('online',()=>{if(modal.open&&!api)connect()});
})();

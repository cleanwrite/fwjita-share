(() => {
  'use strict';
  let adminAuthed=false;
  function escapeHtml(value){
    const d=document.createElement('div');
    d.textContent=value;
    return d.innerHTML;
  }
  function openModal(id){document.getElementById(id).showModal()}
  function closeModal(id){document.getElementById(id).close()}
  for(const modal of document.querySelectorAll('dialog.community')){
    modal.querySelector('.close-btn').onclick=()=>modal.close();
    modal.onclose=()=>{

      if(modal.id==='adminModal'){
        document.getElementById('adminPassword').value='';
        window._adminTabsData=[];
        closeAdminPanel();
      }
    };
  }
  const API_BASE = window.libraryAPI = location.hostname === 'fwjita.de5.net' ? '' : 'https://fwjita.de5.net';
  const el=id=>document.getElementById(id);
  const node=(tag,text)=>{const n=document.createElement(tag);n.textContent=text||'';return n};
  let auth=null,records=[],current='pending';
  const pane=el('adminTabContent');
  function openAdminPanel(){
    el('adminContent').style.display='none';
    document.querySelector('.admin-auth').style.display='flex';
    openModal('adminModal');
  }
  function closeAdminPanel(){
    auth=null;records=[];pane.replaceChildren();
    el('adminSearch').value='';
    el('adminContent').style.display='none';
  }
  async function api(path,options={}){
    const response=await fetch(API_BASE+'/api/'+path,{...options,headers:{...auth,'Content-Type':'application/json'}});
    const d=await response.json();
    if(!d.success)throw Error(d.error||'操作失败');
    return d;
  }
  async function loginAdmin(){
    const input=el('adminPassword');
    if(!input.value){input.focus();return}
    auth={Authorization:'Bearer '+input.value};
    el('adminPassword').value='';
    try{
      const result=await api('tabs-data');
      if(!auth)return;
      records=result.data;
      document.querySelector('.admin-auth').style.display='none';
      el('adminContent').style.display='block';
      current='pending';
      draw();
    }catch(e){auth=null;alert(e.message)}
  }
  function action(title,fn){
    const b=node('button',title);
    b.onclick=async()=>{
      b.disabled=true;
      try{await fn()}catch(e){alert(e.message)}finally{b.disabled=false}
    };
    return b;
  }
  async function bulkEdit(items,changes){
    const label=changes.state==='live'?'发布':changes.state==='archived'?'下架':'修改为 '+Object.values(changes).join('、');
    if(!confirm('确认将选中的 '+items.length+' 份曲谱'+label+'？将使用已保存的资料。'))return;
    let failed=0;
    const session=auth;
    for(const item of items){
      if(!auth||session!==auth)break;
      const {title,artist,category,section,revision,state}=item;
      try{
        await api('tabs/'+item.id,{method:'PATCH',body:JSON.stringify(changes.difficulty?{gradeOnly:true,revision,difficulty:changes.difficulty}:{title,artist,category,section,revision,state,...changes})});
      }catch{failed++}
    }
    document.dispatchEvent(new Event('library-refresh'));
    if(session===auth&&auth)await refresh();
    if(failed)alert(failed+' 份操作未成功，请检查最新状态。');
  }
  async function recycle(items,restore){
    const names=items.slice(0,3).map(t=>'「'+t.title+'」').join('、')+(items.length>3?'等':'');
    if(!confirm(names+' 共 '+items.length+' 份，'+(restore?'恢复到待审核或已下架？不会自动公开。':'确认删除并移入回收站？可恢复，源文件保留。')))return;
    let failed=0;
    const session=auth;
    for(const item of items){
      if(!auth||auth!==session)break;
      try{await api('tabs/'+item.id+(restore?'/restore':''),{method:restore?'POST':'DELETE',body:JSON.stringify({revision:item.revision})})}
      catch{failed++}
    }
    document.dispatchEvent(new Event('library-refresh'));
    if(auth===session&&auth)await refresh();
    if(failed)alert(failed+' 份操作未完成，请核对最新状态后重试。');
  }
  function row(item){
    const wrap=node('details');wrap.className='admin-row';
    const summary=node('summary',item.title+' · '+item.category);
    wrap.append(summary,node('p',item.section+' / '+(item.contributor?.name||'匿名')));
    if(item.trashedFrom){
      wrap.append(node('p','删除于 '+item.updated+' UTC · 恢复后不会自动公开'),action('恢复曲谱',()=>recycle([item],true)));
      return wrap;
    }
    const inputs={};
    for(const [field,label] of Object.entries({title:'曲名',artist:'演奏者',category:'分类',section:'分区',difficulty:'难度',skills:'技巧'})){
      const line=node('label',label);
      const input=inputs[field]=field==='difficulty'?el('difficulty').cloneNode(true):field==='section'?el('submitSection').cloneNode(true):node('input');
      input.removeAttribute('id');input.value=item[field]||'';
      line.append(input);wrap.append(line);
    }
    for(const path of Object.values(item.files).flat()){
      if(typeof path!=='string')continue;
      const original=path.startsWith('assets/tabs/');
      const uploaded=/^api\/files\/\d+\/\d+\.[a-z0-9]+$/.test(path);
      if(!original&&!uploaded)continue;
      wrap.append(action('查看文件 · '+path.split('/').at(-1),async()=>{
        if(original){window.open(path.split('/').map(encodeURIComponent).join('/'),'_blank','noopener');return}
        const r=await fetch(API_BASE+'/'+path,{headers:auth});
        if(!r.ok)throw Error('文件尚未同步，请稍后重试');
        const link=node('a');
        link.download=path.split('/').at(-1);
        link.href=URL.createObjectURL(await r.blob());
        link.click();
        setTimeout(()=>URL.revokeObjectURL(link.href),60000);
      }));
    }
    const tools=node('div');tools.className='edit-tools';wrap.append(tools);
    const save=async state=>{
      if(state!==item.state&&!confirm((state==='live'?'确认公开':'确认下架')+'「'+inputs.title.value+'」？'))return;
      const body={state,revision:item.revision};
      for(const [k,input] of Object.entries(inputs))body[k]=input.value;
      if(body.difficulty!==item.difficulty)body.estimated=false;
      await api('tabs/'+item.id,{method:'PATCH',body:JSON.stringify(body)});
      document.dispatchEvent(new Event('library-refresh'));
      await refresh();
    };
    tools.append(action('保存修改',()=>save(item.state)));
    if(item.state!=='live'){
      const publish=action(item.state==='pending'?'审核通过并发布':'恢复上架',()=>save('live'));
      publish.className='solid';tools.append(publish);
    }
    if(item.state!=='archived')tools.append(action(item.state==='pending'?'退回并归档':'下架',()=>save('archived')));
    const del=action('删除',()=>recycle([item],false));
    del.className='danger';tools.append(del);
    return wrap;
  }
  async function refresh(){
    const result=await api('tabs-data');if(!auth)return;
    records=result.data;draw();
  }
  function draw(){
    const stateOf=t=>t.trashedFrom?'trash':t.state;
    document.querySelectorAll('.admin-tab').forEach(btn=>{
      btn.classList.toggle('active',btn.dataset.tab===current);
      const key=btn.dataset.tab;
      if(key!=='logs')btn.textContent=({pending:'待审核',live:'已发布',archived:'已下架',trash:'回收站'})[key]+' '+records.filter(t=>stateOf(t)===key).length;
    });
    el('adminSearch').hidden=current==='logs';
    pane.replaceChildren();
    if(current==='logs'){
      pane.append(action('清空日志',async()=>{
        if(confirm('确认永久清空日志？')){await api('admin/logs/clear',{method:'POST'});draw()}
      }));
      api('admin/logs').then(({logs})=>{
        if(!auth||current!=='logs')return;
        if(!logs.length)pane.append(node('p','暂无操作'));
        for(const log of logs){
          const item=node('div',log.at+' UTC · '+log.label);
          item.className='log-row';pane.append(item);
        }
      }).catch(()=>pane.append(node('p','加载日志失败')));
      return;
    }
    const q=el('adminSearch').value.trim().toLowerCase();
    const list=records.filter(t=>stateOf(t)===current&&[t.title,t.category,t.section,t.artist,t.skills,t.difficulty].join(' ').toLowerCase().includes(q));
    pane.append(node('span','共 '+list.length+' 条'),action('刷新',refresh));
    const selected=new Set();
    const bulk=action('',()=>recycle([...selected],current==='trash'));
    const group=node('div');group.className='bulkTools';
    const batch=action(current==='live'?'批量下架':'批量发布',()=>bulkEdit([...selected],{state:current==='live'?'archived':'live'}));
    const classify=action('批量分类',()=>{
      const name=prompt('输入分类名称（最多 48 字）')?.trim();
      if(!name)return;
      if(name.length>48){alert('分类名过长');return}
      return bulkEdit([...selected],{category:name});
    });
    const grade=el('difficulty').cloneNode(true);
    grade.removeAttribute('id');grade.setAttribute('aria-label','批量难度');
    grade.options[0].textContent='设置难度';
    grade.value='';
    const apply=action('应用',()=>{if(grade.value)return bulkEdit([...selected],{difficulty:grade.value})});
    group.append(batch,classify,grade,apply,bulk);
    const sync=()=>{
      bulk.textContent=(current==='trash'?'恢复选中':'删除选中')+' ('+selected.size+')';
      group.hidden=!selected.size;
    };
    if(current==='trash')group.replaceChildren(bulk);
    sync();pane.append(group);
    if(current==='trash')pane.append(node('p','回收站保留原文件。恢复后请在待审核或已下架中核对并发布。'));
    function selectable(item){
      const line=node('div');line.className='selectable';
      const pick=node('input');pick.type='checkbox';pick.setAttribute('aria-label','选择 '+item.title);
      pick.onchange=()=>{if(pick.checked)selected.add(item);else selected.delete(item);sync()};
      line.append(pick,row(item));return line;
    }
    let offset=0;
    const more=action('显示更多',append);
    function append(){
      more.remove();pane.append(...list.slice(offset,offset+15).map(selectable));offset+=15;
      if(offset<list.length)pane.append(more);
    }
    append();
  }
  el('adminSearch').oninput=draw;
  document.querySelectorAll('.admin-tab').forEach(btn=>btn.onclick=()=>{
    current=btn.dataset.tab;
    el('adminSearch').value='';draw();
  });

  // === 致谢墙 ===

  function showCredits() {
    var modal = document.getElementById('credits-modal');
    var list = document.getElementById('credits-list');

    var contributors = Object.create(null);
    (window.liveTabs || (typeof tabsData==='undefined'?[]:tabsData)).forEach(function (tab) {
      if (tab.contributor) {
        var key = tab.contributor.bilibili || tab.contributor.name || tab.contributor.uid;
        if (!contributors[key]) {
          contributors[key] = { name: tab.contributor.name || tab.contributor.uid || '匿名', bilibili: tab.contributor.bilibili || tab.contributor.url, count: 1 };
        } else {
          contributors[key].count++;
        }
      }
    });

    var keys = Object.keys(contributors);
    if (keys.length === 0) {
      list.innerHTML = '<li class="credits-empty">还没有贡献者，等你来当第一个！</li>';
    } else {
      list.innerHTML = keys.map(function (key) {
        var c = contributors[key];
        var link = /^https:\/\/space\.bilibili\.com\/\d+\/?$/.test(c.bilibili) ? '<a href="' + c.bilibili + '" target="_blank" rel="noopener">' + escapeHtml(c.name) + '</a>' : escapeHtml(c.name);
        return '<li><span class="credits-name">' + link + '</span><span class="credits-count">贡献 ' + c.count + ' 首</span></li>';
      }).join('');
    }

    openModal('credits-modal', document.activeElement);
  }

  function closeCredits() {
    closeModal('credits-modal');
  }


    // 头部按钮

    document.getElementById('openAdminBtn').addEventListener('click', openAdminPanel);
    document.getElementById('credits-btn').addEventListener('click', showCredits);

  document.getElementById('adminLoginBtn').onclick=loginAdmin;
  document.getElementById('adminPassword').onkeydown=e=>{if(e.key==='Enter')loginAdmin()};
})();

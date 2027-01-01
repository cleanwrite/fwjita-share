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
    el('adminSearch').value=el('adminDevice').value='';
    el('adminContent').style.display='none';
  }
  async function api(path,options={}){
    const response=await fetch(API_BASE+'/api/'+path,{...options,headers:{...auth,'Content-Type':'application/json'}});
    const d=await response.json();
    if(!d.success)throw Error(d.error||'操作失败');
    return d;
  }
  async function loginAdmin(){
    const device=el('adminDevice').files[0];
    if(!device||device.size>256)return alert('请选择本机的 admin-device.key 文件。');
    auth={Authorization:'Bearer '+el('adminPassword').value,'X-Device':(await device.text()).trim()};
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
  function row(item){
    const wrap=node('details');wrap.className='admin-row';
    const summary=node('summary',item.title+' · '+item.category);
    wrap.append(summary,node('p',item.section+' / '+(item.contributor?.name||'匿名')));
    const inputs={};
    for(const [field,label] of Object.entries({title:'曲名',artist:'演奏者',category:'分类',section:'分区'})){
      const line=node('label',label);
      const input=inputs[field]=field==='section'?el('submitSection').cloneNode(true):node('input');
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
    return wrap;
  }
  async function refresh(){
    const result=await api('tabs-data');if(!auth)return;
    records=result.data;draw();
  }
  function draw(){
    document.querySelectorAll('.admin-tab').forEach(btn=>{
      btn.classList.toggle('active',btn.dataset.tab===current);
      if(btn.dataset.tab==='pending')btn.textContent='待审核 '+records.filter(t=>t.state==='pending').length;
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
    const list=records.filter(t=>t.state===current&&[t.title,t.category,t.section,t.artist].join(' ').toLowerCase().includes(q));
    pane.append(node('span','共 '+list.length+' 条'),action('刷新',refresh));
    let offset=0;
    const more=action('显示更多',append);
    function append(){
      more.remove();pane.append(...list.slice(offset,offset+15).map(row));offset+=15;
      if(offset<list.length)pane.append(more);
    }
    append();
  }
  el('adminSearch').oninput=draw;
  document.querySelectorAll('.admin-tab').forEach(btn=>btn.onclick=()=>{
    current=btn.dataset.tab==='tabs'?'live':btn.dataset.tab;
    el('adminSearch').value='';draw();
  });

  // === 致谢墙 ===

  function showCredits() {
    var modal = document.getElementById('credits-modal');
    var list = document.getElementById('credits-list');

    var contributors = Object.create(null);
    (window.liveTabs || tabsData).forEach(function (tab) {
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

(() => {
  'use strict';
  const $=s=>document.querySelector(s);
  const all=s=>[...document.querySelectorAll(s)];
  const make=(tag,text,cls)=>{
    const el=document.createElement(tag);
    if(text!=null) el.textContent=text;
    if(cls) el.className=cls;
    return el;
  };
  function button(label,fn,cls){
    const b=make('button',label,cls);
    b.onclick=fn;
    return b;
  }
  function read(key){
    try{
      const values=JSON.parse(localStorage.getItem('fw-'+key));
      if(Array.isArray(values))return values;
    }catch{}
    return [];
  }
  const lists={stars:read('stars'),recent:read('recent'),marks:read('marks').filter(m=>m&&m.id)};
  function save(key,values){
    lists[key]=values;
    try{
      localStorage.setItem('fw-'+key,JSON.stringify(values));
      window.dispatchEvent(new Event('fw-data-change'));
    }catch{window.dispatchEvent(new Event('fw-storage-error'))}
  }
  const levelOf=t=>lists.marks.find(m=>m.id===t.id&&m.level)?.level||t.difficulty||'';
  function markFor(tab,key){
    const signature=JSON.stringify(tab.files[key]);
    let hash=0;
    for(let i=0;i<signature.length;i++)hash=(31*hash+signature.charCodeAt(i))>>>0;
    const prev=lists.marks.find(m=>m.id===tab.id&&m.key===key&&m.hash===hash);
    return prev?{...prev}:{id:tab.id,key,hash,pos:key==='gp'?0:1,rate:1,level:''};
  }
  function remember(m){
    if(!m.id)return;
    m.level=lists.marks.find(x=>x.id===m.id&&x.level)?.level||'';
    const other=lists.marks.filter(x=>x.id!==m.id||x.key!==m.key);
    save('marks',[{...m},...other].slice(0,600));
    resumeCard();
  }
  function resumeCard(){
    const panel=$('#resume');
    const tab=tabs.find(t=>t.id===lists.recent[0]);
    panel.hidden=!tab||view!=='all';
    if(panel.hidden)return;
    const key=lists.marks.find(m=>m.id===tab.id&&tab.files[m.key])?.key||Object.keys(tab.files)[0];
    const m=markFor(tab,key);
    const where=key==='gp'?Math.floor(m.pos/60000)+':'+String(Math.floor(m.pos/1000)%60).padStart(2,'0')+' · '+m.rate+'×':'第 '+m.pos+' 页';
    const desc=make('div');
    desc.append(make('small','继续上次练习  /  '+formats[key]+' · '+where),make('strong',tab.title));
    panel.replaceChildren(desc,button('继续练习 →',()=>show(tab,key),'solid'));
  }
  function details(tab){
    const related=$('#related');
    related.replaceChildren();related.hidden=true;
    if(tab.id){
      const versions=tabs.filter(t=>t.id!==tab.id&&t.title.trim().toLowerCase()===tab.title.trim().toLowerCase());
      if(versions.length){
        related.hidden=false;related.append(make('span','其他版本'));
        for(const t of versions)related.append(button([t.artist||t.category,...Object.keys(t.files).map(k=>formats[k])].join(' · '),()=>show(t)));
      }
    }
    const d=$('#scoreInfo');
    d.replaceChildren();d.hidden=!tab.id;
    if(!tab.id)return;
    if(tab.source?.startsWith('https://commons.wikimedia.org/wiki/File%3A')){
      const ref=make('a','公版原谱 · 查看馆藏与版本 ↗','download');
      ref.href=tab.source;ref.target='_blank';ref.rel='noopener noreferrer';d.append(ref);
    }
    const level=$('#difficulty').cloneNode(true);
    level.id='personalLevel';level.setAttribute('aria-label','我的难度');
    level.options[0].text='跟随曲库';
    level.value=lists.marks.find(m=>m.id===tab.id&&m.level)?.level||'';
    level.onchange=()=>{
      const key=lists.marks.find(m=>m.id===tab.id)?.key||Object.keys(tab.files)[0];
      const m=markFor(tab,key);
      for(const entry of lists.marks)if(entry.id===tab.id)entry.level=level.value;
      m.level=level.value;
      remember(m);render();
    };
    const label=make('label','我的难度 ');
    label.append(level);
    const share=button('复制曲谱链接',async()=>{
      const url=new URL(location.href);url.hash='score-'+tab.id;
      try{await navigator.clipboard.writeText(url.href);share.textContent='已复制'}
      catch{prompt('复制曲谱链接',url.href)}
    });
    d.append(label,share,button('练习 5 分钟',()=>{
      document.dispatchEvent(new Event('score-timer'));
    }));
  }
  function pageTools(mark,max,go){
    const row=make('div',null,'pageTools'),input=make('input');
    input.type='number';input.min=1;input.max=max;input.value=mark.pos;
    input.setAttribute('aria-label','书签页码');
    const status=make('span','手动页签 · 本机保存');
    row.append(input,button('跳转并记住',()=>{
      if(!input.value||!input.checkValidity()){status.textContent='请输入 1 至 '+max+' 的整数';return}
      mark.pos=Number(input.value);remember(mark);go(mark.pos);status.textContent='已记住第 '+mark.pos+' 页';
    }),status);
    preview.append(row);
  }
  function openShared(){
    const id=location.hash.match(/^#score-(\d+)$/)?.[1];
    if(!id||!catalogReady)return;
    const item=tabs.find(t=>String(t.id)===id);
    if(item){
      if(!viewer.open)show(item);
    }else $('#catalogNote').textContent='这份曲谱已下架或链接无效。';
  }
  window.addEventListener('hashchange',openShared);
  const formats={gp:'Guitar Pro',pdf:'PDF',images:'图片'};
  function prepare(tab){
    const files={};
    for(const [k,v] of Object.entries(tab.files)){
      if(!v||!v.length)continue;
      files[k.startsWith('gp')?'gp':k]=v;
    }
    const by=tab.contributor?.name || '';
    const term=[tab.title,tab.song_group,tab.category,tab.artist,tab.section,tab.skills,tab.difficulty,by,Object.keys(tab.files).join(' ')].join(' ').toLowerCase();
    return {...tab,files,term,by};
  }
  let catalogReady=location.protocol==='file:';
  let tabs=catalogReady&&typeof tabsData!=='undefined'?tabsData.map(prepare):[];
  const skills=t=>(t.skills||'').split(/[、，,\s/]+/).filter(Boolean);
  let section='';
  function rebuild(){
    const skill=$('#skillFilter'),previous=skill.value;
    const namesOfSkills=[...new Set(tabs.flatMap(skills))].sort();
    skill.replaceChildren(new Option('全部技巧',''),...namesOfSkills.map(s=>new Option(s,s)));
    if(namesOfSkills.includes(previous))skill.value=previous;
    skill.hidden=!namesOfSkills.length;
    const picker=$('#category');
    const current=picker.value;
    const scoped=tabs.filter(t=>!section||t.section===section);
    const categories=[...new Set(scoped.map(t=>t.category))].sort((a,b)=>a.localeCompare(b,'zh'));
    picker.replaceChildren(new Option('全部分类',''));
    for(const name of categories)picker.add(new Option(name,name));
    if(categories.includes(current))picker.value=current;
    const names=[...new Set(tabs.map(t=>t.section).filter(Boolean))];
    $('#sections').replaceChildren(...(names.length?['',...names]:[]).map(name=>{
      const count=name?tabs.filter(t=>t.section===name).length:tabs.length;
      const btn=button((name||'全部分区')+'  '+count,()=>{
        section=name;picker.value='';limit=20;rebuild();render();
      });
      btn.setAttribute('aria-pressed',name===section);
      return btn;
    }));
    $('#stats').textContent=tabs.length+' 份曲谱 · '+new Set(tabs.map(t=>t.category)).size+' 个分类';
  }
  let view='all',format='',limit=20,visible=[];
  const heart='<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M12 21 3.5 12C-2 5 7 0 12 6c5-6 14-1 8.5 6Z"/></svg>';
  function card(tab){
    const row=make('article',null,'song');
    const open=button('',()=>show(tab),'open');
    const art=make('i',null,'art a'+tab.id%7);
    const info=make('span',null,'info');
    const name=make('strong',tab.title);
    name.title=tab.title;
    info.append(name,make('span',[tab.category,tab.artist,tab.by].filter(Boolean).join(' · ')));
    const badges=make('span',null,'badges');
    for(const k of Object.keys(tab.files)){
      const ext=k==='gp'?tab.files.gp.split('.').pop().toUpperCase():formats[k];
      badges.append(make('span',ext,k));
    }
    if(levelOf(tab)){
      const badge=make('span',levelOf(tab),'grade');
      badge.title=lists.marks.some(m=>m.id===tab.id&&m.level)?'我的难度':tab.estimated?'根据曲目和编配信息暂估':'曲库难度';
      badges.prepend(badge);
    }
    open.append(art,info,badges);
    const fav=button('',()=>{
      const saved=lists.stars.includes(tab.id);
      save('stars',saved?lists.stars.filter(id=>id!==tab.id):[tab.id,...lists.stars]);
      if(view==='stars')render();
      else sync();
    },'heart');
    function sync(){
      const on=lists.stars.includes(tab.id);
      fav.setAttribute('aria-pressed',on);
      fav.setAttribute('aria-label',(on?'取消收藏 ':'收藏 ')+tab.title);
      fav.title=on?'取消收藏':'收藏';
    }
    fav.innerHTML=heart;
    sync();
    row.append(open,fav);
    return row;
  }
  window.addEventListener('storage',event=>{
    if(event.key===null)lists.marks=[];
    if(event.key==='fw-marks'){lists.marks=read('marks').filter(m=>m&&m.id);render();return}
    if(event.key!=='fw-stars'&&event.key!=='fw-recent'&&event.key!==null)return;
    lists.stars=read('stars');lists.recent=read('recent');
    if(view!=='practice')render();
  });
  function render(){
    const words=$('#q').value.trim().toLowerCase().split(/\s+/);
    const category=$('#category').value;
    resumeCard();
    const level=$('#levelFilter'),skill=$('#skillFilter');
    const filters=[
      ['难度',level.value,t=>(levelOf(t)||'未标注')===level.value,()=>{level.value=''}],
      ['技巧',skill.value,t=>skills(t).includes(skill.value),()=>{skill.value=''}],
      ['搜索',$('#q').value.trim(),t=>words.every(w=>t.term.includes(w)),()=>{$('#q').value=''}],
      ['分区',section,t=>t.section===section,()=>{section='';rebuild()}],
      ['分类',category,t=>t.category===category,()=>{$('#category').value=''}],
      ['格式',formats[format],t=>t.files[format],()=>{format=''}]
    ].filter(([,value])=>value);
    const pool=view==='all'?tabs:tabs.filter(t=>lists[view]?.includes(t.id));
    visible=pool.filter(t=>filters.every(f=>f[2](t)));
    const chips=$('#filterChips');
    $('#activeFilters').hidden=!filters.length;
    chips.replaceChildren(...filters.map(([label,value,,remove],i)=>{
      const chip=button('',()=>{
        remove();limit=20;render();
        const next=chips.children[i]||chips.lastElementChild||$('#count');
        next.focus({preventScroll:true});
      });
      const text=label+' · '+value;
      chip.append(make('span',text),make('b','×'));
      chip.title=text;
      chip.setAttribute('aria-label','取消'+label+'筛选 '+value);
      return chip;
    }));
    const order=$('#order').value;
    visible.sort((a,b)=>view==='recent'?lists.recent.indexOf(a.id)-lists.recent.indexOf(b.id):
      order==='name'?a.title.localeCompare(b.title,'zh'):order==='old'?a.id-b.id:b.id-a.id);
    $('#order').hidden=view==='recent';
    $('#clear').hidden=view!=='recent'||!lists.recent.length;
    $('#shuffle').disabled=!visible.length;
    $('#count').textContent='共 '+visible.length+' 份曲谱';
    $('#more').hidden=visible.length<=limit;
    const list=$('#list');
    list.replaceChildren(...visible.slice(0,limit).map(card));
    if(!visible.length){
      const empty=make('div',null,'empty');
      if(!catalogReady){
        empty.textContent='正在同步曲库…';
      }else if(!pool.length){
        empty.textContent=!tabs.length?'暂无已发布的曲谱。':view==='stars'?'点曲谱旁的爱心，就能在这里找到它。':'打开曲谱后，最近的 200 条记录会保存在这台设备。';
      }else{
        empty.textContent='没有匹配的曲谱';
        const options=filters.map(([label],i)=>{
          const count=pool.filter(t=>filters.every((f,j)=>j===i||f[2](t))).length;
          return {label,i,count};
        }).filter(o=>o.count).sort((a,b)=>a.count-b.count);
        const actions=make('div',null,'relax');
        for(const {label,i,count} of options){
          actions.append(button('取消'+label+'筛选 · 查看 '+count+' 份',()=>chips.children[i].click()));
        }
        if(!options.length)actions.append(button('清空筛选 · 查看 '+pool.length+' 份',()=>$('#reset').click()));
        empty.append(actions);
      }
      list.append(empty);
    }
    all('[data-format]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.format===format));
  }
  function reset(){
    $('#levelFilter').value=$('#skillFilter').value=$('#q').value=$('#category').value=format=section='';
    rebuild();
    limit=20;
    render();
  }
  all('[data-view]').forEach(b=>b.onclick=()=>{
    view=b.dataset.view;
    all('[data-view]').forEach(el=>el.setAttribute('aria-pressed',el===b));
    $('#practice').hidden=view!=='practice';
    $('#library').hidden=view==='practice';
    $('#heading').textContent=b.textContent;
    if(view!=='practice'){
      document.dispatchEvent(new Event('leavepractice'));
      reset();
    }
  });
  all('[data-format]').forEach(b=>b.onclick=()=>{format=b.dataset.format;limit=20;render()});
  for(const el of all('#q,#category,#order,#levelFilter,#skillFilter'))el.oninput=()=>{limit=20;render()};
  $('#reset').onclick=()=>{reset();$('#count').focus({preventScroll:true})};
  $('#clear').onclick=()=>{if(confirm('清空这台设备的最近记录？之前的自动备份仍会保留。')){save('recent',[]);render()}};
  $('#more').onclick=()=>{limit+=20;render()};
  $('#shuffle').onclick=()=>show(visible[Math.floor(Math.random()*visible.length)]);
  document.addEventListener('keydown',e=>{
    if(e.key==='/'&&!$('dialog[open]')&&view!=='practice'&&e.target.tagName!=='INPUT'){
      e.preventDefault();
      $('#q').focus();
    }
  });

  const viewer=$('#viewer'),preview=$('#preview');
  let player,controller,localURL,library;
  function dispose(){
    controller?.abort();
    player?.destroy();
    player=null;
    preview.replaceChildren();
  }
  viewer.onclose=()=>{
    dispose();
    if(localURL)URL.revokeObjectURL(localURL);
    localURL=null;
    if(location.hash.startsWith('#score-'))history.replaceState(null,'',location.pathname+location.search);
  };
  $('.exit').onclick=()=>viewer.close();
  function show(tab,preferred){
    if(!tab)return;
    if(viewer.open)dispose();
    document.dispatchEvent(new Event('leavepractice'));
    if(tab.id){
      save('recent',[tab.id,...lists.recent.filter(id=>id!==tab.id)].slice(0,200));
      if(view==='recent')render();
    }
    $('#title').textContent=tab.title;
    $('#byline').textContent=tab.id?[tab.section,tab.category,tab.artist,tab.estimated?'暂估难度 · '+tab.difficulty:tab.difficulty,tab.skills,tab.by?'贡献者 · '+tab.by:''].filter(Boolean).join('  /  '):'本地文件 · 仅在此浏览器中读取';
    details(tab);
    const keys=Object.keys(tab.files);
    $('#modes').replaceChildren(...keys.map(k=>button(formats[k],()=>mode(tab,k),k)));
    if(!viewer.open)viewer.showModal();
    const last=lists.marks.find(m=>m.id===tab.id&&keys.includes(m.key));
    mode(tab,preferred||(keys.includes(format)?format:last?.key||keys[0]));
  }
  const url=p=>p===localURL?p:p.startsWith('api/files/')?window.libraryAPI+'/'+p:p.split('/').map(encodeURIComponent).join('/');
  function link(path,label){
    const a=make('a',label,'download');
    a.href=url(path);
    a.target='_blank';
    a.rel='noopener';
    return a;
  }
  function mode(tab,key){
    dispose();
    controller=new AbortController();
    all('#modes button').forEach(b=>b.setAttribute('aria-pressed',b.className===key));
    const path=tab.files[key];
    const mark=markFor(tab,key);
    remember(mark);viewer.scrollTop=0;
    if(key==='images'){
      const go=page=>preview.querySelectorAll('img')[page-1]?.scrollIntoView({block:'start'});
      if(tab.id&&path.length>1)pageTools(mark,path.length,go);
      path.forEach((p,i)=>{
        const img=make('img');
        img.loading=i<mark.pos?'eager':'lazy';
        if(mark.pos>1&&i<mark.pos)img.onload=()=>{if(img.isConnected)go(mark.pos)};
        img.alt='第 '+(i+1)+' 页';
        img.src=url(p);
        img.onerror=()=>img.alt='图片加载失败，请尝试打开原图';
        preview.append(img,link(p,'查看原图 ↗'));
      });
    }else if(key==='pdf'){
      const frame=make('iframe');
      const go=n=>frame.src=url(path)+'#page='+n;
      if(tab.id)pageTools(mark,9999,go);
      go(mark.pos);
      frame.title='PDF 预览';
      preview.append(link(path,'单独打开 PDF ↗'),frame);
    }else{
      const a=link(path,'下载原文件 ↓');
      a.download=tab.id?path.split('/').pop():tab.title;
      preview.append(a);
      loadScore(url(path),controller.signal,mark);
    }
  }
  const base=new URL('assets/alphatab/',document.baseURI).href;
  function getLibrary(){
    if(!library)library=new Promise((resolve,reject)=>{
      const script=make('script');
      script.src=base+'alphaTab.min.js';
      script.onload=resolve;
      script.onerror=()=>{library=null;reject(Error('读谱器载入失败'))};
      document.head.append(script);
    });
    return library;
  }
  async function loadScore(path,signal,mark){
    const message=make('p','正在读取曲谱…');
    const controls=make('div',null,'player'),score=make('div');
    preview.append(message,controls,score);
    try{
      const [bytes]=await Promise.all([fetch(path,{signal}).then(r=>{
        if(!r.ok)throw Error('文件暂时无法访问');
        return r.arrayBuffer();
      }),getLibrary()]);
      if(signal.aborted)return;
      const api=player=new alphaTab.AlphaTabApi(score,{
        core:{fontDirectory:base+'font/',scriptFile:base+'alphaTab.min.js',useWorkers:false},
        display:{scale:innerWidth<700?.75:1},
        player:{enablePlayer:true,soundFont:base+'sonivox.sf2',enableCursor:true,scrollElement:viewer}
      });
      const play=button('播放 / 暂停',()=>api.playPause(),'solid');
      play.disabled=true;
      const speed=make('select'),tracks=make('select');
      speed.setAttribute('aria-label','播放速度');
      tracks.setAttribute('aria-label','显示音轨');
      for(const rate of [.5,.65,.75,.85,1,1.25,1.5])speed.add(new Option(rate+'×',rate,false,rate===mark.rate));
      speed.onchange=()=>{api.playbackSpeed=mark.rate=Number(speed.value);remember(mark)};
      tracks.onchange=()=>api.renderTracks([api.score.tracks[tracks.selectedIndex]]);
      controls.append(play,button('停止',()=>api.stop()),speed,tracks);
      let ready=false,lastSave=0;
      api.playerReady.on(()=>{
        if(ready||signal.aborted)return;
        ready=true;play.disabled=false;api.playbackSpeed=mark.rate;
        if(mark.pos)api.timePosition=mark.pos;
      });
      api.playerPositionChanged.on(e=>{
        if(!ready||signal.aborted||!Number.isFinite(e.currentTime))return;
        mark.pos=Math.max(0,Math.round(e.currentTime));
        if(Date.now()-lastSave>3500){lastSave=Date.now();remember(mark)}
      });
      signal.addEventListener('abort',()=>{if(ready)remember(mark)},{once:true});
      window.addEventListener('pagehide',()=>{if(ready)remember(mark)},{signal});
      api.error.on(()=>message.textContent='读谱或播放遇到问题，请检查格式，或下载原文件。');
      api.scoreLoaded.on(s=>{
        if(s.stylesheet)for(const k of ['perTrackMultiBarRest','perTrackDisplayTuning','perTrackChordDiagramsOnTop'])s.stylesheet[k]??=new Map();
        s.tracks.forEach((t,i)=>tracks.add(new Option(t.name||'音轨 '+(i+1))));
        message.textContent='';
      });
      if(!api.load(new Uint8Array(bytes)))throw Error('不支持的格式');
    }catch(e){
      if(!signal.aborted)message.textContent='无法打开曲谱，请检查文件和网络，或下载原文件。';
    }
  }
  $('#openLocal').onclick=()=>$('#file').click();
  $('#file').onchange=e=>{
    const file=e.target.files[0];
    if(!file)return;
    e.target.value='';
    const ext=file.name.split('.').pop().toLowerCase();
    if(!/^(gp[34578x]?|pdf|jpe?g|png|webp|gif|bmp)$/.test(ext))return alert('请选择 Guitar Pro、PDF 或图片文件');
    localURL=URL.createObjectURL(file);
    show({title:file.name,files:ext==='pdf'?{pdf:localURL}:ext.startsWith('gp')?{gp:localURL}:{images:[localURL]}});
  };
  rebuild(); render();
  if(!catalogReady)refresh();else openShared();
  document.addEventListener('library-refresh',refresh);
  async function refresh(){
    try{
      const response=await fetch(window.libraryAPI+'/api/library');
      const result=await response.json();
      if(!response.ok||!Array.isArray(result.data))throw Error();
      catalogReady=true;$('#catalogNote').textContent='';
      tabs=result.data.map(prepare);window.liveTabs=result.data;
      rebuild();render();openShared();
    }catch{
      $('#catalogNote').replaceChildren(button('曲库同步失败 · 点击重试',refresh));
      if(!catalogReady)$('#list').replaceChildren(make('p','请检查网络后重试，本地读谱和练习工具仍可使用。','empty'));
    }
  }
})();

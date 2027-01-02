'use strict';
function mountGuitarLab({context,hz,name,read,save,guitar,loadStrings}) {
  const $=id=>document.getElementById(id);
  const all=s=>[...document.querySelectorAll(s)];
  const el=(tag,txt)=>{const n=document.createElement(tag);n.textContent=txt;return n};
  const check=(e,on)=>e.setAttribute('aria-pressed',String(on));
  function num(n,min,max,initial){return n===''||!Number.isFinite(+n)?initial:Math.min(max,Math.max(min,Math.round(+n)))}
  function options(id,start,end,value){
    const e=$(id);e.replaceChildren();
    for(let n=start;n<=end;n++)e.add(new Option(n,n));
    e.value=value;
  }
  const reduce=matchMedia('(prefers-reduced-motion: reduce)');
  // One look-ahead clock for both stations. Audio follows AudioContext time, not rendering frames.
  let audio,job,mode='',epoch=0;
  const pending=new Set(),voices=new Set();
  function at(t,fn){
    const token=epoch;
    const id=setTimeout(()=>{pending.delete(id);if(epoch===token)fn()},Math.max(0,(t-audio.currentTime)*1000));
    pending.add(id);
  }
  function sound(t,f,level,length,wave='sine',fall=1){
    if(!level)return;
    const o=audio.createOscillator(),gain=audio.createGain();
    o.type=wave;
    o.frequency.setValueAtTime(f,t);
    if(fall!==1)o.frequency.exponentialRampToValueAtTime(f*fall,t+length);
    gain.gain.setValueAtTime(.0001,t);
    gain.gain.linearRampToValueAtTime(level,t+.002);
    gain.gain.exponentialRampToValueAtTime(.0001,t+length);
    o.connect(gain).connect(audio.destination);voices.add(o);
    o.onended=()=>voices.delete(o);o.start(t);o.stop(t+length+.004);
  }
  function stop(){
    epoch++;clearInterval(job);pending.forEach(clearTimeout);pending.clear();
    voices.forEach(o=>o.stop());voices.clear();
    $('tick').textContent='▶ 开始';
    $('run').textContent=pointer===begin?'▶ 开始跟练':'▶ 继续';
    $('pendulum').style.transform='rotate(0deg)';
    $('pulseFace').classList.remove('silent');
    all('#beats .lit').forEach(b=>b.classList.remove('lit'));
    if(mode==='tempo')$('bars').textContent='已停止';
    if(mode==='fingers'){mode='';paint(pointer)}
    mode='';
  }
  async function start(kind,advance){
    stop();mode=kind;
    const id=epoch;
    try{
      audio=await context();
        if(kind==='fingers'&&$('noteOn').checked)await loadStrings();
      if(id!==epoch)return;
      let next=audio.currentTime+.06;
      function tick(){
        if(id!==epoch)return;
        const now=audio.currentTime;
        if(next<now-.02)next=now+.01;
        while(next<now+.105){
          const duration=advance(next);
          if(!duration){clearInterval(job);return}
          next+=duration;
        }
      }
      if(kind==='fingers')$('run').textContent='Ⅱ 暂停';
      else $('tick').textContent='■ 停止';
      job=setInterval(tick,22);tick();
    }catch{
      if(epoch!==id)return;
      stop();$(kind==='tempo'?'bars':'exMsg').textContent='音频启动失败，请检查声音权限后重试。';
    }
  }
  // Finger practice
  const library=guitarExercises(),groups=[...new Set(library.map(x=>x.group))];
  function savedIds(key){
    const ids=read(key,[]);
    return new Set(Array.isArray(ids)?ids.filter(i=>Number.isInteger(i)&&library[i]):[]);
  }
  const stars=savedIds('stars'),done=savedIds('done');
  const open=[0,64,59,55,50,45,40],hand={P:'拇指',I:'食指',M:'中指',A:'无名指'};
  const finger=['空弦','食指','中指','无名指','小指'];
  let entry=library[read('lastEx',0)]||library[0],group=entry.group,filtered=[],only=false;
  let begin=0,end=0,pointer=0,lap=0,page=-1;
  const first=()=>+$('firstFret').value;
  const fret=s=>s.f?first()+s.f-1:0;
  const pitch=s=>open[s.s]+fret(s);
  options('firstFret',1,12,num(read('pos',5),1,12,5));
  function list(){
    const level=$('level').value;
    const match=x=>(level==='全部难度'||x.level===level)&&(!only||stars.has(x.id));
    filtered=library.filter(x=>(group==='全部'||x.group===group)&&match(x));
    $('finished').textContent=done.size+' / '+library.length+' 已跟完';
    $('families').replaceChildren(...['全部',...groups].map(g=>{
      const count=library.filter(e=>match(e)&&(g==='全部'||e.group===g)).length;
      const b=el('button',g+' '+count);check(b,g===group);
      b.onclick=()=>{group=g;list()};
      return b;
    }));
    $('exList').replaceChildren(...filtered.map(x=>{
      const b=el('button','');check(b,entry===x);
      b.append(el('span',(stars.has(x.id)?'★ ':'')+x.title),el('em',done.has(x.id)?'✓ 跟完':x.level));
      b.onclick=()=>{choose(x);if(innerWidth<=840)$('fingerLab').classList.remove('browsing')};
      return b;
    }));
    if(!filtered.length)$('exList').append(el('p','暂无匹配练习，试试其他分类或取消筛选。'));
    $('next').disabled=$('drawDrill').disabled=!filtered.length;
    $('saveDrill').textContent=stars.has(entry.id)?'★':'☆';
    check($('saveDrill'),stars.has(entry.id));check($('favOnly'),only);
  }
  function drawNeck(){
    const n=$('frets');n.replaceChildren();
    for(let j=0;j<=4;j++)n.append(el('span',j===0?'空弦':(first()+j-1)+' 品'));
    for(let i=1;i<=6;i++){
      const s=el('b',i);s.style.setProperty('--weight',(i*.38+.6)+'px');n.append(s);
    }
    for(let j=0;j<4;j++){
        const wire=el('i','');
        const pos=first()+j;
        if([3,5,7,9,12,15].includes(pos))wire.className=pos===12?'inlay pair':'inlay';
        n.append(wire);
      }
  }
  function dot(id,s){
    const d=$(id);
    d.style.left=((s.f||0)*20+10)+'%';d.style.top=(25+(s.s-1)*13.5)+'%';
    d.textContent=s.f||s.action;
  }
  function strip(i){
    const start=begin+Math.floor((i-begin)/8)*8;
    if(start!==page){
      page=start;
      $('roll').replaceChildren(...entry.steps.slice(page,Math.min(end+1,page+8)).map((s,j)=>{
        const b=el('button','');
        b.append(el('span',s.s+'弦'),el('b',s.f?fret(s):s.action));
        b.title='第 '+(page+j+1)+' 步';
        b.onclick=()=>{stop();pointer=page+j;paint(pointer);preview()};
        return b;
      }));
    }
    [...$('roll').children].forEach((b,j)=>check(b,page+j===i));
  }
  function paint(i){
    pointer=i;
    const s=entry.steps[i],next=entry.steps[i===end?begin:i+1];
    dot('dot',s);dot('shadow',next);
    $('liveNeck').style.setProperty('--active-string',(25+(s.s-1)*13.5)+'%');
    $('progressFill').style.width=((i-begin+1)/(end-begin+1)*100)+'%';
    $('shadow').hidden=s.s===next.s&&s.f===next.f;
    const desc=s.f?fret(s)+' 品 · '+finger[s.f]+(s.action?' · '+s.action:''):'空弦 · '+hand[s.action];
    $('cue').textContent=s.s+' 弦 · '+desc+' · '+name(pitch(s));
    $('step').textContent=(i+1)+' / '+entry.steps.length;
    $('lap').textContent='第 '+(lap+1)+' 轮';
    strip(i);
    if(!reduce.matches&&mode==='fingers')$('frets').children[s.s+4].animate?.([{color:'#ffcb62'},{color:'#cdc4ad'}],{duration:180});
  }
  function tempo(v){
    const bpm=num(v,30,220,64);
    $('drillRange').value=$('drillBpm').value=bpm;save('exerciseBpm',bpm);
  }
  tempo(read('exerciseBpm',64));
  $('drillRange').oninput=e=>tempo(e.target.value);
  $('drillBpm').onchange=e=>tempo(e.target.value);
  function bounds(a,b){
    stop();begin=a;end=b;lap=0;page=-1;
    $('fromStep').value=a+1;$('toStep').value=b+1;
    $('exMsg').textContent='';paint(a);$('run').textContent='▶ 开始跟练';
  }
  function choose(x){
    stop();entry=x;save('lastEx',x.id);
    $('skill').textContent=x.group+'  /  '+x.level;
    $('exName').textContent=x.title;$('focusTip').textContent=x.tip;
    $('firstFretLabel').hidden=!x.steps[0].f;
    $('legend').textContent=x.steps[0].f?'实心为当前指法 · 虚线为下一步':'空弦 · P 拇 / I 食 / M 中 / A 无名';
    options('fromStep',1,x.steps.length,1);options('toStep',1,x.steps.length,x.steps.length);
    drawNeck();bounds(0,x.steps.length-1);list();
    const active=$('exList').querySelector('[aria-pressed=true]');
    if(active)$('exList').scrollTop=active.offsetTop-44;
  }
  $('firstFret').onchange=()=>{save('pos',first());drawNeck();bounds(begin,end)};
  $('fromStep').onchange=e=>bounds(+e.target.value-1,Math.max(end,+e.target.value-1));
  $('toStep').onchange=e=>bounds(Math.min(begin,+e.target.value-1),+e.target.value-1);
  $('whole').onclick=()=>bounds(0,entry.steps.length-1);
  $('level').onchange=list;
  $('favOnly').onclick=()=>{only=!only;group='全部';list()};
  $('saveDrill').onclick=()=>{if(stars.has(entry.id))stars.delete(entry.id);else stars.add(entry.id);save('stars',[...stars]);list()};
  $('pickDrill').onclick=()=>{stop();$('fingerLab').classList.toggle('browsing')};
  $('backDrill').onclick=()=>$('fingerLab').classList.remove('browsing');
  function nextItem(){return filtered[(filtered.indexOf(entry)+1)%filtered.length]}
  $('next').onclick=()=>choose(nextItem());
  $('drawDrill').onclick=()=>{
    const other=filtered.filter(x=>x!==entry);
    choose(other[Math.floor(Math.random()*other.length)]||entry);$('fingerLab').classList.remove('browsing');
  };
  function pluck(s,t,length=1.65){
    if(!window.fwStrings)return;
    const midi=pitch(s);
    const voice=guitar(audio,midi,hz(midi),t,length,$('stringVoice').value,.34);
    voices.add(voice);
    voice.onended=()=>voices.delete(voice);
  }
  $('audition').onclick=()=>{stop();preview(true)};
  $('stringVoice').onchange=()=>{if(mode!=='fingers'){stop();preview(true)}};
  $('noteOn').addEventListener('change',()=>{
    if($('noteOn').checked)loadStrings().catch(()=>{$('exMsg').textContent='音色未载入，请稍后重试。'});
  });
  async function preview(force=false){
    if(!force&&!$('noteOn').checked)return;
    const id=epoch;
    try{audio=await context();await loadStrings();if(id===epoch)pluck(entry.steps[pointer],audio.currentTime+.02)}
    catch{$('exMsg').textContent='请检查浏览器音频权限。'}
  }
  $('oneStep').onclick=()=>{stop();paint(pointer===end?begin:pointer+1);preview()};
  $('rewind').onclick=()=>bounds(begin,end);

  function run(resume=false){
    if(mode==='fingers')return stop();
    $('exMsg').textContent='';
    let lead=!resume&&pointer===begin&&$('lead').checked?4:0,i=pointer,count=lap;
    let full=pointer===0;
    start('fingers',t=>{
      const seconds=60/Number($('drillRange').value);
      if(lead){
        const n=lead--;
        if($('clickOn').checked)sound(t,n===4?1160:750,.12,.05);
        at(t,()=>{$('cue').textContent='准备 · '+n;$('lap').textContent='预备拍'});
        return seconds;
      }
      const index=i,round=count;
      if($('noteOn').checked)pluck(entry.steps[index],t,Math.min(1.8,seconds*1.35));
      if($('clickOn').checked)sound(t,(index-begin)%4?740:1180,.085,.043);
      at(t,()=>{lap=round;paint(index)});
      if(i===end){
        const repeat=$('repeatDrill').value,wholePass=full;
        at(t+seconds-.012,()=>{
          if(wholePass&&begin===0&&end===entry.steps.length-1&&!done.has(entry.id)){
            done.add(entry.id);save('done',[...done]);
            const offset=$('exList').scrollTop;list();$('exList').scrollTop=offset;
          }
          if($('faster').checked)tempo(+$('drillRange').value+2);
          if(repeat==='once'||(repeat==='next'&&!filtered.length)){
            bounds(begin,end);$('exMsg').textContent='本轮跟练结束。';return;
          }
          if(repeat==='next'){choose(nextItem());run(true)}
        });
        if(repeat!=='loop')return 0;
        i=begin;count++;full=true;
      }else i++;
      return seconds;
    });
  }
  $('run').onclick=()=>run();
  choose(entry);

// Independent metronome. The denominator defines the beat unit.
  const settings=['meter','division','tone','vol','gap','metroLead','every','delta','goal'];
  const defaults=Object.fromEntries(settings.map(k=>[k,$(k).value]));
  let accent=[],taps=[];
  function bpm(v){
    const speed=num(v,30,260,80);
    $('speed').value=$('bpm').value=speed;
    save('bpm',speed);
    $('pendulum').style.transitionDuration=reduce.matches?'0s':Math.min(.85,55/speed)+'s';
  }
  function remember(){
    save('metronome',{...Object.fromEntries(settings.map(k=>[k,$(k).value])),ramp:$('ramp').checked,accent});
  }
  function renderAccents(){
    const block=$('beats');
    block.style.setProperty('--beats',accent.length>7?Math.ceil(accent.length/2):accent.length);
    block.replaceChildren(...accent.map((v,i)=>{
      const b=el('button','');
      function update(){
        const label=['静','弱','强'][accent[i]];
        b.dataset.weight=accent[i];b.setAttribute('aria-label','第 '+(i+1)+' 拍 · '+label);
        b.replaceChildren(el('b',i+1),el('span',label));
      }
      update();b.onclick=()=>{accent[i]=(accent[i]+2)%3;update();remember()};
      return b;
    }));
    $('meterHelp').textContent=($('meter').value.endsWith('/8')?'每拍为八分音符。':'每拍为四分音符。')+' 细分不改变每小节的拍数。';
  }
  function resetMeter(){
    const n=parseInt($('meter').value,10);
    accent=Array.from({length:n},(_,i)=>i===0||([6,9,12].includes(n)&&i%3===0)?2:1);
    renderAccents();
  }
  function showSettings(){
    $('gain').textContent=$('vol').value+'%';
    $('ladder').classList.toggle('dim',!$('ramp').checked);
    all('#ladder input,#ladder select').forEach(e=>e.disabled=!$('ramp').checked);
  }
  function apply(conf){
    stop();
    for(const k of settings){
      const e=$(k);e.value=conf[k]??defaults[k];
      if(e.value==='')e.value=defaults[k];
    }
    $('ramp').checked=!!conf.ramp;
    resetMeter();
    if(Array.isArray(conf.accent)&&conf.accent.length===accent.length&&conf.accent.every(n=>[0,1,2].includes(n))){
      accent=conf.accent;renderAccents();
    }
    showSettings();remember();
  }
  apply(read('metronome',{}));bpm(read('bpm',80));
  $('metroReset').onclick=()=>{apply(defaults);bpm(80);taps=[];$('bars').textContent='准备就绪'};
  for(const k of [...settings,'ramp']){
    $(k).onchange=()=>{
      if(['meter','division','metroLead'].includes(k))stop();
      if(k==='meter')resetMeter();
      if(k==='goal')$('goal').value=num($('goal').value,30,260,140);
      if(k==='ramp'&&$('ramp').checked&&+$('goal').value<=+$('speed').value)$('goal').value=Math.min(260,+$('speed').value+20);
      showSettings();remember();
    };
  }
  $('vol').oninput=showSettings;
  $('speed').oninput=e=>bpm(e.target.value);
  $('bpm').onchange=e=>bpm(e.target.value);
  $('minus').onclick=()=>bpm(+$('speed').value-1);
  $('plus').onclick=()=>bpm(+$('speed').value+1);
  for(const v of [40,60,80,100,120,160,200]){
    const b=el('button',v);b.onclick=()=>bpm(v);$('presets').append(b);
  }
  $('tap').onclick=()=>{
    const t=performance.now();
    if(t-taps.at(-1)>2100)taps=[];
    taps=[...taps.slice(-6),t];if(taps.length>1)bpm(60000*(taps.length-1)/(t-taps[0]));
    else $('tap').textContent='再点一下';
    if(taps.length>1)$('tap').textContent='连续点按测速';
  };
  function click(t,strength,volume){
    const v=[0,.065,.115,.18][strength]*volume;
    const pitch=[0,530,780,1230][strength];
    if(!v)return;
    switch($('tone').selectedIndex){
      case 0:sound(t,pitch*1.48,v,.08,'sine',.61);sound(t,pitch*2,v*.22,.026,'triangle');break;
      case 1:sound(t,pitch,v*.64,.04,'triangle');break;
      case 2:sound(t,pitch*.64,v,.105);break;
    }
  }
  function metronome(){
    if(mode==='tempo')return stop();
    const steps=$('division').value==='swing'?[2/3,1/3]:Array(+$('division').value).fill(1/+$('division').value);
    let bar=1-Number($('metroLead').value),beat=0,sub=0,pulse=0;
    start('tempo',t=>{
      const gap=+$('gap').value;
      const silent=bar>0&&gap>0&&bar%gap===0;
      if(!sub&&!beat&&bar>1&&$('ramp').checked&&(bar-1)%Number($('every').value)===0){
        const v=+$('speed').value,target=+$('goal').value;
        if(v<target)bpm(Math.min(target,v+Number($('delta').value)));
      }
      const n=accent[beat];
      if(!silent&&(!bar||n))click(t,!bar?(sub?0:3):sub?1:n+1,$('vol').value/55);
      if(!sub){
        const pos=beat,count=bar,side=++pulse%2?1:-1;
        at(t,()=>{
          [...$('beats').children].forEach((b,j)=>b.classList.toggle('lit',j===pos));
          $('pulseFace').classList.toggle('silent',silent);
          $('pendulum').style.transform='rotate('+side*48+'deg)';
          $('bars').textContent=(!count?'预备拍':(silent?'静音 · ':'')+'第 '+count+' 小节')+'  /  第 '+(pos+1)+' 拍';
        });
      }
      const d=steps[sub]*60/Number($('speed').value);
      if(++sub===steps.length){sub=0;if(++beat===accent.length){beat=0;bar++}}
      return d;
    });
  }
  $('tick').onclick=metronome;
  document.addEventListener('keydown',e=>{
    if(e.code!=='Space'||e.repeat||e.ctrlKey||e.altKey||e.metaKey||$('practice').hidden||document.querySelector('dialog[open]')||e.target.closest('input,button,select,summary,a,textarea,[contenteditable]'))return;
    if(!$('metronome').hidden){e.preventDefault();metronome()}
    else if(!$('fingerLab').hidden&&!$('fingerLab').classList.contains('browsing')){e.preventDefault();run()}
  });
  return stop;
}

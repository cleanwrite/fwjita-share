(() => {
  'use strict';
  const $=s=>document.querySelector(s);
  // String order is E A D G B e. An x means the string is muted.
  const shapes={
    C:'x32010',D:'xx0232',E:'022100',F:'133211',G:'320003',A:'x02220',B:'x24442',
    Am:'x02210',Bm:'x24432',Dm:'xx0231',Em:'022000','F♯m':'244222',
    A7:'x02020',B7:'x21202',C7:'x32310',D7:'xx0212',E7:'020100',G7:'320001',
    Am7:'x02010',Dm7:'xx0211',Em7:'020000',Cmaj7:'x32000',Dmaj7:'xx0222',Fmaj7:'xx3210'
  };
  for(const [name,shape] of Object.entries(shapes)){
    const b=document.createElement('button');
    b.textContent=name;
    b.onclick=()=>{
      for(const el of $('#chords').children)el.setAttribute('aria-pressed',el===b);
      let svg='<path d="M20 30H180" stroke-width="5" stroke="currentColor"/>';
      for(let f=1;f<=4;f++)svg+='<path d="M20 '+(30+f*36)+'h160" stroke="currentColor"/>';
      [...shape].forEach((f,i)=>{
        const x=20+i*32;
        svg+='<path d="M'+x+' 30v144" stroke="currentColor"/>';
        svg+=Number(f)?'<circle cx="'+x+'" cy="'+(12+36*f)+'" r="10" fill="#ca4f27"/>':
          '<text x="'+x+'" y="18" text-anchor="middle">'+(f==='x'?'×':'○')+'</text>';
      });
      $('#diagram').innerHTML='<svg viewBox="0 0 200 186" role="img" aria-label="'+name+' 和弦 '+shape+'">'+svg+'</svg>';
    };
    $('#chords').append(b);
  }
  $('#chords button').click();
const all=s=>[...document.querySelectorAll(s)];
  const read=(k,f)=>{try{return JSON.parse(localStorage.getItem('fw-room:'+k))??f}catch{return f}};
  function save(k,v){
    try{
      localStorage.setItem('fw-room:'+k,JSON.stringify(v));
      window.dispatchEvent(new Event('fw-data-change'));
      return true;
    }catch{window.dispatchEvent(new Event('fw-storage-error'));return false}
  }
  const notes='C C# D D# E F F# G G# A A# B'.split(' '), note=n=>notes[(n%12+12)%12], name=n=>note(n)+String(Math.floor(n/12)-1);
  const sets=[[40,45,50,55,59,64],[38,45,50,55,59,64],[39,44,49,54,58,63],[38,45,50,55,57,62],[38,43,50,55,59,62]];
  const tuning=()=>sets[$('#tuning').selectedIndex], hz=n=>(+$('#refHz').value||440)*2**((n-69)/12);
  let audio,stream,frame,locked=-1,generation=0,sounding;
// Voice samples are loaded only when the player asks for a pitched note.
  let bankRequest;
  const bufferCache=new Map();
  function loadStrings(){
    if(window.fwStrings)return Promise.resolve();
    if(!bankRequest)bankRequest=new Promise((resolve,reject)=>{
      const script=document.createElement('script');
      script.src='assets/js/strings-bank.js?v=1';
      script.onload=resolve;
      script.onerror=()=>{bankRequest=null;script.remove();reject(Error('音色载入失败'))};
      document.head.append(script);
    });
    return bankRequest;
  }
  function guitar(ctx,midi,frequency,when,length,style,volume){
    const {programs,samples}=window.fwStrings;
    const zones=programs[style]||programs.steel;
    const id=(zones.find(([max])=>midi<=max)||zones.at(-1))[1];
    const [rate,loop,end,pcm]=samples[id];
    if(!bufferCache.has(id)){
      const bytes=Uint8Array.from(atob(pcm),c=>c.charCodeAt(0));
      const view=new DataView(bytes.buffer);
      const buf=ctx.createBuffer(1,bytes.length/2,rate),ch=buf.getChannelData(0);
      let peak=0;
      for(let i=0;i<ch.length;i++){
        ch[i]=view.getInt16(2*i,true)/32768;
        peak=Math.max(peak,Math.abs(ch[i]));
      }
      for(let i=0;i<ch.length;i++)ch[i]/=peak||1;
      bufferCache.set(id,buf);
    }
    const source=ctx.createBufferSource(),env=ctx.createGain(),body=ctx.createBiquadFilter();
    source.buffer=bufferCache.get(id);source.loop=true;
    source.loopStart=loop/rate;source.loopEnd=end/rate;
    // The loop covers one string period. Tune it to the user's reference pitch.
    source.playbackRate.value=frequency*(end-loop)/rate;
    const duration=style==='muted'?Math.min(.28,length):length;
    body.type='lowpass';body.Q.value=.45;
    body.frequency.setValueAtTime(style==='nylon'?4300:7600,when);
    body.frequency.exponentialRampToValueAtTime(Math.max(1100,frequency*3),when+duration);
    env.gain.setValueAtTime(0,when);
    env.gain.linearRampToValueAtTime(volume,when+.003);
    env.gain.exponentialRampToValueAtTime(.27*volume,when+duration*.58);
    env.gain.exponentialRampToValueAtTime(.0001,when+duration);
    source.connect(body).connect(env).connect(ctx.destination);
    source.start(when);source.stop(when+duration+.01);
    return source;
  }

  async function context(){
    audio??=new (window.AudioContext||window.webkitAudioContext)();
    if(audio.state!=='running')await audio.resume();
    return audio;
  }
  function silence(){if(sounding){sounding.stop();sounding=null}}
  async function play(n){
    closeMic();silence();const id=generation;
    try{
      const a=await context();await loadStrings();if(id!==generation)return;
      const o=guitar(a,n,hz(n),a.currentTime,2,$('#stringVoice').value,.34);
      sounding=o;
      o.onended=()=>{if(sounding===o)sounding=null};
    }catch{alert('浏览器未能启动音频，请检查声音权限。')}
  }
  function mark(n){
    all('#strings [data-string]').forEach((b,i)=>b.setAttribute('aria-pressed',n===i));
    $('#autoString').setAttribute('aria-pressed',locked===-1);
  }
  function strings(){
    $('#strings').replaceChildren();
    tuning().forEach((n,i)=>{
      const b=document.createElement('button'),p=document.createElement('button');
      b.dataset.string=i;b.innerHTML='<span>'+(6-i)+' 弦</span><b>'+name(n)+'</b><span>'+hz(n).toFixed(1)+' Hz</span>';
      b.onclick=()=>{locked=i;mark(i);resetDial()};p.textContent='♪';p.setAttribute('aria-label','试听 '+name(n));p.onclick=()=>play(n);
      $('#strings').append(b,p);
    });mark(locked);resetDial();
  }
  $('#tuning').onchange=()=>{locked=-1;strings()};
  $('#refHz').onchange=e=>{e.target.value=Math.max(430,Math.min(450,Math.round(+e.target.value||440)));strings()};
  $('#autoString').onclick=()=>{locked=-1;mark(-1);resetDial()};
  // YIN cumulative mean normalized difference with parabolic lag refinement.
  function detect(x,rate,d){
    const end=Math.ceil(rate/58),len=x.length-end;
    let power=0,sum=0;
    for(let j=0;j<len;j++)power+=x[j]*x[j];
    if(power/len<.000012)return 0;
    d[0]=1;
    for(let k=1;k<=end;k++){
      let v=0;
      for(let j=0;j<len;j++){const diff=x[j]-x[j+k];v+=diff*diff}
      sum+=v;d[k]=sum?v*k/sum:1;
      if(k>rate/420&&d[k-1]<.14&&d[k]>d[k-1]){
        const delta=(d[k-2]-d[k])/(2*(d[k-2]+d[k]-2*d[k-1])||1);
        return rate/(k-1+delta);
      }
    }
    return 0;
  }
  function resetDial(){
    $('#pitch').textContent=locked<0?'—':name(tuning()[locked]);$('#freq').textContent='等待拨弦';
    $('.scale i').style.left='50%';$('.dial').classList.remove('good');
  }
  strings();
  function closeMic(){
    generation++;cancelAnimationFrame(frame);stream?.getTracks().forEach(t=>t.stop());stream=null;
    $('#listen').textContent='开启麦克风';$('#hint').textContent='声音仅在本机分析，离开调音器自动关闭。';mark(locked);resetDial();
  }
  $('#listen').onclick=async()=>{
    if(stream||$('#listen').textContent==='取消授权请求')return closeMic();
    silence();const id=++generation;
    $('#listen').textContent='取消授权请求';
    try{
      const a=await context();if(id!==generation)return;
      const s=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:false,noiseSuppression:false,autoGainControl:false}});
      if(id!==generation){s.getTracks().forEach(t=>t.stop());return}
      stream=s;const an=a.createAnalyser();an.fftSize=a.sampleRate>96000?8192:4096;
      a.createMediaStreamSource(s).connect(an);
      const x=new Float32Array(an.fftSize),d=new Float32Array(an.fftSize);
      $('#listen').textContent='停止监听';$('#hint').textContent='请拨一根空弦，其他弦保持静音。';
      let last=0,valid=0;
      function sample(t){
        if(id!==generation)return;
        frame=requestAnimationFrame(sample);if(t-last<65)return;last=t;
        an.getFloatTimeDomainData(x);const f=detect(x,a.sampleRate,d);
        if(!f){if(t-valid>850){resetDial();mark(locked)}return}
        valid=t;
        const dif=tuning().map(n=>1200*Math.log2(f/hz(n)));
        const i=locked>=0?locked:dif.reduce((best,v,j)=>Math.abs(v)<Math.abs(dif[best])?j:best,0);
        mark(i);const c=Math.round(dif[i]),ok=Math.abs(c)<=5;
        $('#pitch').textContent=name(tuning()[i]);$('#freq').textContent=f.toFixed(1)+' Hz · '+(c>0?'+':'')+c+' 音分 · '+(ok?'已调准':c<0?'偏低':'偏高');
        $('.scale i').style.left=Math.min(100,Math.max(0,50+c))+'%';$('.dial').classList.toggle('good',ok);
      }
      s.getAudioTracks()[0].onended=()=>{if(id===generation)closeMic()};sample(0);
    }catch(e){if(id===generation){closeMic();$('#hint').textContent='无法使用麦克风，请检查系统与浏览器权限。仍可点 ♪ 听音调弦。'}}
  };
  const stop=mountGuitarLab({context,hz,name,read,save,guitar,loadStrings});
  const options=(sel,values)=>values.forEach(v=>$(sel).add(new Option(v,v)));
  options('#shift',Array.from({length:25},(_,i)=>i-12));$('#shift').value='0';
  options('#capo',Array.from({length:13},(_,i)=>i));
  function transpose(){
    const input=$('#progression').value.replaceAll('♭','b').replaceAll('♯','#');
    const convert=offset=>input.split(/\s+/).map(sym=>{
      const match=sym.match(/^([A-G])([#b]?)([^/]*)(?:\/([A-G])([#b]?))?$/);
      if(!match)return sym;
      const move=(n,a)=>note(notes.indexOf(n)+offset+(a==='#'?1:a==='b'?-1:0));
      return move(match[1],match[2])+match[3]+(match[4]?'/'+move(match[4],match[5]):'');
    }).join(' ');
    $('#actual').textContent=convert(+$('#shift').value);$('#fingers').textContent=convert(+$('#shift').value-$('#capo').value);
  }
  for(const el of all('#shift,#capo,#progression'))el.oninput=transpose;transpose();
  options('#rootNote',notes);
  function board(){
    const root=$('#rootNote').selectedIndex,steps=[[0,2,4,5,7,9,11],[0,2,3,5,7,8,10],[0,2,4,7,9],[0,3,5,7,10],[0],notes.map((_,i)=>i)][$('#modeName').selectedIndex];
    const grid=$('#board');grid.replaceChildren();
    for(let i=0;i<13;i++){const l=document.createElement('b');l.textContent=i||'空弦';grid.append(l)}
    for(const [i,n] of [...sets[0]].reverse().entries())for(let j=0;j<13;j++){
      const btn=document.createElement('button'),d=(n+j-root)%12;btn.textContent=note(n+j);
      btn.setAttribute('aria-label',(i+1)+'弦 '+j+'品 '+name(n+j));btn.className=d===0?'root':steps.includes(d)?'':'off';
      btn.onclick=()=>play(n+j);grid.append(btn);
    }
  }
  $('#rootNote').onchange=$('#modeName').onchange=board;board();
  const dateKey=d=>[d.getFullYear(),d.getMonth()+1,d.getDate()].join('-');
  let logs=read('logs',{}),start=0,elapsed=0,loop;
  function week(){
    const day=new Date();day.setDate(day.getDate()-(day.getDay()+6)%7);
    const values=Array.from({length:7},()=>{const v=logs[dateKey(day)]||0;day.setDate(day.getDate()+1);return v});
    $('#week').innerHTML=values.map((v,i)=>'<div>'+Number(v)+'<i style="height:'+Math.max(4,100*v/Math.max(1,...values))+'px"></i>'+'一二三四五六日'[i]+'</div>').join('');
    $('#total').textContent='本周共 '+values.reduce((a,b)=>a+b,0)+' 分钟 · 已练 '+values.filter(Boolean).length+' 天';
  }
  const duration=()=>+$('#minutes').value*60000,used=()=>elapsed+(start?Date.now()-start:0);
  function display(){
    const left=Math.ceil((duration()-used())/1000);
    if(left<=0)return finish(true);
    const time=[Math.floor(left/60),left%60].map(v=>String(v).padStart(2,'0')).join(':');
    const ticking=Boolean(start||elapsed);
    const info=ticking?(start?'剩余 ':'已暂停 ')+time:'';
    $('#routeTime').textContent=info;
    $('#scoreTime').textContent=info;
    $('#routeStop').hidden=!ticking;
    $('#clockFace').textContent=time;$('#areas').lastElementChild.textContent=start?'练习中 '+time:'练习记录';
    $('#minutes').disabled=!!(start||elapsed);$('#clockEnd').disabled=!start&&!elapsed;
    $('#clockStart').textContent=start?'暂停':elapsed?'继续':'开始练习';
  }
  function finish(complete=false){
    if(activeStep>=0){
      if(complete)$('#routeSteps').children[activeStep].classList.add('done');
      activeStep=-1;
    }
    const min=Math.floor(Math.min(duration(),used())/60000);start=elapsed=0;clearInterval(loop);
    const k=dateKey(new Date());logs[k]=(logs[k]||0)+min;
    const saved=save('logs',logs);week();display();
    $('#total').textContent+=!saved?' · 本机存储不可用':min?' · 本次 '+min+' 分钟':' · 不足一分钟，未记录';
  }
  $('#clockStart').onclick=()=>{if(start){elapsed=used();start=0;clearInterval(loop)}else{start=Date.now();loop=setInterval(display,500)}display()};
  let activeStep=-1;
  function startStep(i,fromScore=false){
    if(start||elapsed){
      if(!confirm('还有计时中的练习。结束并记录后开始新一段？'))return;
      finish();
    }
    activeStep=i;
    const minutes=[2,3,5][i];
    $('#minutes').value=String(minutes);
    if(!fromScore){
      if(i===2){
        $('[data-view="all"]').click();
        if(!$('#resume').hidden)$('#resume button').click();
        else $('#heading').scrollIntoView();
      }else $('#areas [data-tool="'+['fingers','tempo'][i]+'"]').click();
    }
    $('#clockStart').click();
  }
  all('#routeSteps button').forEach((b,i)=>b.onclick=()=>startStep(i));
  $('#routeStop').onclick=()=>finish();
  document.addEventListener('score-timer',()=>startStep(2,true));
  $('#clockEnd').onclick=()=>finish();$('#minutes').onchange=display;week();display();
  function cleanup(){stop();closeMic();silence()}
  const tabs=all('#areas button');
  tabs.forEach((b,i)=>b.onclick=()=>{
    cleanup();tabs.forEach((t,j)=>t.setAttribute('aria-pressed',i===j));all('#practice .tools').forEach((t,j)=>t.hidden=i!==j);
    if(!$('#practice').hidden){
      const key=b.dataset.tool;
      $('#practice').dataset.current=key;
      const solo=['tempo','tuner'].includes(key);
      $('#practice').classList.toggle('solo',solo);
      $('[data-view="practice"]').setAttribute('aria-pressed',!solo);
      all('[data-quick]').forEach(el=>el.setAttribute('aria-pressed',el.dataset.quick===key));
      history.replaceState(null,'',key==='chords'&&!$('#reverse').hidden?'#identify':'#'+key);
    }
  });
  all('[data-quick]').forEach(btn=>btn.onclick=()=>{
    $('[data-view="practice"]').click();
    tabs.find(t=>t.dataset.tool===btn.dataset.quick).click();
    window.scrollTo(0,0);
  });
  function openHash(){
    const reverse=location.hash==='#identify';
    const selected=tabs.find(b=>reverse?b.dataset.tool==='chords':'#'+b.dataset.tool===location.hash);
    if(selected)$('[data-view="practice"]').click();
    (selected||tabs[0]).click();
    if(selected){
      if(selected.dataset.tool==='chords')$(reverse?'#byShape':'#byName').click();
      window.scrollTo(0,0);
    }
  }
  all('[data-view]').forEach(b=>b.addEventListener('click',()=>{
    const section=tabs.find(t=>t.getAttribute('aria-pressed')==='true');
    if(b.dataset.view==='practice'){
      const selected=section&&!['tempo','tuner'].includes(section.dataset.tool)?section:tabs[0];
      selected.click();
    }
    if(b.dataset.view!=='practice'&&(location.hash==='#identify'||tabs.some(t=>'#'+t.dataset.tool===location.hash)))history.replaceState(null,'',location.pathname+location.search);
  }));
  window.addEventListener('hashchange',openHash);
  openHash();

  document.addEventListener('leavepractice',cleanup);window.addEventListener('pagehide',cleanup);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)cleanup()});
})();

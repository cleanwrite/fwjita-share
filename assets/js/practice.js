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
  function permutations(digits){
    return digits.length===1?[digits]:[...digits].flatMap(d=>permutations(digits.replace(d,'')).map(t=>d+t));
  }
  const patterns=permutations('1234');
  let index=0;
  $('#next').onclick=()=>{
    $('#drill').textContent=[...patterns[index]].join('  ·  ');
    $('#step').textContent=(index+1)+' / '+patterns.length;
    index=(index+1)%patterns.length;
  };
  $('#next').click();

  let audio,timer,nextTime,beat=0,taps=[];
  const speed=$('#speed'),meter=$('#meter'),tick=$('#tick');
  function tempo(n){
    speed.value=Math.round(n);
    $('#bpm').value=speed.value;
  }
  speed.oninput=()=>tempo(speed.value);
  $('#minus').onclick=()=>tempo(Number(speed.value)-1);
  $('#plus').onclick=()=>tempo(Number(speed.value)+1);
  $('#tap').onclick=()=>{
    const t=performance.now();
    if(t-taps.at(-1)>2000)taps=[];
    taps=[...taps.slice(-5),t];
    if(taps.length>1)tempo(60000*(taps.length-1)/(t-taps[0]));
  };
  meter.onchange=()=>{
    beat=0;
    $('#beats').replaceChildren(...Array.from({length:Number(meter.value)},()=>document.createElement('i')));
  };
  meter.onchange();
  function stop(){
    clearInterval(timer);
    timer=null;
    beat=0;
    tick.textContent='开始';
    meter.onchange();
  }
  function schedule(){
    const now=audio.currentTime;
    if(now-nextTime>.1)nextTime=now;
    if(nextTime>now+.045)return;
    const oscillator=audio.createOscillator(),volume=audio.createGain();
    oscillator.frequency.value=beat?650:1100;
    volume.gain.setValueAtTime(.17,nextTime);
    volume.gain.exponentialRampToValueAtTime(.001,nextTime+.045);
    oscillator.connect(volume).connect(audio.destination);
    oscillator.start(nextTime);
    oscillator.stop(nextTime+.05);
    const mark=beat;
    const current=timer;
    setTimeout(()=>{
      if(current===timer)[...$('#beats').children].forEach((el,i)=>el.classList.toggle('lit',i===mark));
    },Math.max(0,(nextTime-now)*1000));
    beat=(beat+1)%Number(meter.value);
    nextTime+=60/Number(speed.value);
  }
  tick.onclick=async()=>{
    if(timer)return stop();
    try{
      audio??=new AudioContext();
      await audio.resume();
      if(timer||$('#practice').hidden)return;
      nextTime=audio.currentTime+.03;
      tick.textContent='停止';
      timer=setInterval(schedule,20);
      schedule();
    }catch{tick.textContent='无法启动音频'}
  };
  document.addEventListener('leavepractice',stop);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()});
})();

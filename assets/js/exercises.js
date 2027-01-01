// Original technique drills. Strings are numbered 1 (high E) to 6 (low E).
function guitarExercises() {
  const out = [];
  const down = [6,5,4,3,2,1];
  const permutations = str => !str ? [''] :
    [...str].flatMap(c => permutations(str.replace(c,'')).map(t => c + t));
  const orders = permutations('1234');
  const pairs = ['12','13','14','23','24','34','21','31','41','32','42','43'];
  const fingers = ['','食指','中指','无名指','小指'];
  function add(group, level, title, tip, steps) {
    const id = out.length;
    out.push({id,group,level,title,tip,steps});
  }
  const left = (s,f,action='') => ({s,f:Number(f),action});
  const across = digits => down.flatMap(s=>[...digits].map(f=>left(s,f)));
  orders.forEach((o,i)=>{
    add('爬格子',i%6===0||i===23?'入门':'进阶','四指顺序 · '+o,
      '每指负责一品，按顺序从 6 弦换到 1 弦。指尖轻抬，换弦时保持拍子。',across(o));
  });
  pairs.forEach(p=>{
    const [a,b]=p;
    add('独立性',Math.abs(a-b)===3?'进阶':'入门',fingers[a]+'与'+fingers[b]+' · '+p,
      '同一根弦上轮换两指。其余手指放松，尽量靠近琴弦。',across(p+p));
  });
  for (const skip of [1,2]) {
    const routes=skip===1?[6,5,4,3,2]:[6,5,4,3];
    orders.filter((_,i)=>i%2===0).forEach((o,i)=>{
      const offset=i%2;
      const steps=routes.flatMap(s=>[...o].map((f,j)=>left(s-((offset+j)%2)*skip,f)));
      add(skip===1?'邻弦交替':'跨弦',skip===1?'进阶':'挑战',
        (skip===1?'双弦交替':'跳过一弦')+' · '+o,
        (skip===1?'在两根邻弦之间交替。':'隔一根弦往返，注意制止空弦共振。')+'右手下、上交替拨弦，四音一组。',steps);
    });
  }
  pairs.forEach(p=>{
    const [a,b]=p,hammer=a<b,action=hammer?'击弦':'勾弦';
    const steps=down.flatMap(s=>[left(s,a,'拨弦'),left(s,b,action),left(s,a,'拨弦'),left(s,b,action)]);
    add('击勾弦',hammer?'进阶':'挑战',action+' · '+fingers[a]+'到'+fingers[b],
      hammer?'只拨每组的第一个音，低品手指按稳，再用高品指尖击响第二个音。':
      '先按住两品。拨响高品后，用高品手指轻轻勾离，低品手指保持按弦。',steps);
  });
  const picking=['PIMA','PAMI','PMAI','PIAM','PAIM','PMIA','PIMAMIMA','PAMIMAMI','PIPMPIPA','PMPIPAPM','PAPIPMPA','PIMIPAMA'];
  picking.forEach((pattern,i)=>{
    const steps=[6,5,4].flatMap(bass=>[...pattern].map(f=>({s:({P:bass,I:3,M:2,A:1})[f],f:0,action:f})));
    add('右手分解',i<6?'入门':'进阶','空弦轮指 · '+pattern,
      '左手放松。P 拇指负责低音，I 食指拨 3 弦，M 中指拨 2 弦，A 无名指拨 1 弦。',steps);
  });
  return out;
}
if(typeof module!=='undefined') module.exports=guitarExercises;

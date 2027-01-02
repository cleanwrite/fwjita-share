/* Isolated chord lookup. Six strings from low E to high E. */
(()=>{
  const types=[
    ['',0,4,7],['m',0,3,7],['7',0,4,7,10],['maj7',0,4,7,11],['m7',0,3,7,10],
    ['dim',0,3,6],['aug',0,4,8],['sus4',0,5,7],['sus2',0,2,7],['5',0,7],
    ['6',0,4,7,9],['m6',0,3,7,9],['m7♭5',0,3,6,10],['dim7',0,3,6,9],['m(maj7)',0,3,7,11],
    ['add9',0,2,4,7],['m(add9)',0,2,3,7],['add11',0,4,5,7],['m(add11)',0,3,5,7],
    ['7sus4',0,5,7,10],['7sus2',0,2,7,10],['maj9',0,2,4,7,11],['9',0,2,4,7,10],['m9',0,2,3,7,10],
    ['7♯9',0,3,4,7,10],['7♭9',0,1,4,7,10],['7♯5',0,4,8,10],['7♭5',0,4,6,10],
    ['6/9',0,2,4,7,9],['m6/9',0,2,3,7,9],['11',0,2,4,5,7,10],['m11',0,2,3,5,7,10],
    ['13',0,2,4,7,9,10],['maj7♯11',0,4,6,7,11],['maj7♭5',0,4,6,11]
  ]
  function parse(raw){
    const input=raw.trim().toLowerCase().replace(/[×✕-]/g,'x').replace(/[o○]/g,'0')
    const parts=/[\s,，/]/.test(input)?input.split(/[\s,，/]+/):[...input]
    if(parts.length!==6||parts.some(v=>!/^(?:x|\d|1\d|2[0-4])$/.test(v)))return null
    return parts.map(v=>v==='x'?-1:+v)
  }
  function identify(shape,tune,capo=0,flat=false){
    const names=(flat?'C D♭ D E♭ E F G♭ G A♭ A B♭ B':'C C♯ D D♯ E F F♯ G G♯ A A♯ B').split(' ')
    const pitch=shape.flatMap((v,i)=>v<0?[]:[tune[i]+v+capo]).sort((a,b)=>a-b)
    const set=[...new Set(pitch.map(p=>p%12))]
    const bass=set[0],matches=[]
    for(const root of set){
      const intervals=set.map(n=>(n-root+12)%12)
      for(const [suffix,...pattern] of types){
        const omitted=pattern.length>=4&&pattern.includes(7)&&!intervals.includes(7)
        const needed=omitted?pattern.filter(n=>n!==7):pattern
        if(needed.length!==set.length||!needed.every(n=>intervals.includes(n)))continue
        const title=names[root]+suffix+(root===bass?'':'/'+names[bass])
        matches.push({title,omitted,root,score:(omitted?5:0)+(root===bass?0:1)})
      }
    }
    matches.sort((a,b)=>a.score-b.score)
    return {matches,bass:names[bass],tones:set.map(n=>names[n])}
  }
  if(typeof module!=='undefined'&&module.exports){module.exports={parse,identify};return}
  const $=s=>document.getElementById(s)
  const setup=[[40,45,50,55,59,64],[38,45,50,55,59,64],[39,44,49,54,58,63],[38,45,50,55,57,62],[38,43,50,55,59,62]]
  const labels=['标准 E','Drop D','降半音','DADGAD','开放 G']
  labels.forEach((t,i)=>$('shapeTune').add(new Option(t,i)))
  for(let n=0;n<=12;n++)$('shapeCapo').add(new Option(n?'夹 '+n+' 品':'不夹变调夹',n))
  let shape=parse('x32010'),start=1
  const write=()=>{$('shapeInput').value=shape.map(n=>n<0?'x':n).join(shape.some(n=>n>=10)?' ':'');update(false)}
  function board(){
    const grid=$('shapeGrid')
    grid.replaceChildren()
    const add=(el)=>grid.append(el)
    const label=text=>{const el=document.createElement('small');el.textContent=text;add(el)}
    label('品')
    for(let i=6;i>=1;i--)label(i+'弦')
    for(const v of [-1,0,start,start+1,start+2,start+3,start+4]){
      const name=v===-1?'静':v===0?'空':String(v)
      label(name)
      shape.forEach((n,i)=>{
        const el=document.createElement('button')
        el.setAttribute('aria-pressed',n===v)
        el.setAttribute('aria-label',(6-i)+'弦'+(v<0?'不弹':v===0?'空弦':v+'品'))
        el.textContent=v<0?'×':v===0?'○':v===n?'●':''
        el.className=v>0?'wire':'nut'
        el.onclick=()=>{shape[i]=v===n&&v>0?-1:v;const idx=[...grid.children].indexOf(el);write();grid.children[idx]?.focus({preventScroll:true})}
        add(el)
      })
    }
    $('fretDown').disabled=start===1;$('fretUp').disabled=start===20
    $('rangeLabel').textContent=start+' – '+(start+4)+' 品'
  }
  function update(auto=true){
    const parsed=parse($('shapeInput').value)
    $('shapeInput').setAttribute('aria-invalid',!parsed)
    $('shapeGrid').hidden=!parsed
    $('resultName').textContent='';$('resultDetails').textContent='';$('altNames').textContent=''
    if(!parsed){$('resultDetails').textContent='请从 6 弦到 1 弦填写六个位置。两位数品位用空格分隔，如 x 10 12 12 12 10。';return}
    shape=parsed
    if(auto)start=Math.min(20,Math.max(1,...shape.map(n=>n-4)))
    board()
    const {matches,bass,tones}=identify(shape,setup[+$('shapeTune').value],+$('shapeCapo').value,$('shapeFlat').checked)
    const show=m=>m.title+(m.omitted?'（省五音）':'')
    $('resultName').textContent=matches.length?show(matches[0]):tones.length<2?'请再加入不同音高':'未匹配到常用和弦'
    $('resultDetails').textContent=bass?'低音 '+bass+'　·　组成音 '+tones.join('  '):'点选空弦或品位开始'
    $('altNames').textContent=matches.length>1?'也可记作 '+matches.slice(1,5).map(show).join('、'):''
  }
  $('shapeInput').oninput=()=>update()
  for(const id of ['shapeTune','shapeCapo','shapeFlat'])$(id).onchange=()=>update(false)
  $('fretDown').onclick=()=>{start--;board()};$('fretUp').onclick=()=>{start++;board()}
  $('resetShape').onclick=()=>{shape=Array(6).fill(-1);start=1;write()}
  function reverse(value){
    history.replaceState(null,'',value?'#identify':'#chords')
    $('reverse').hidden=!value;$('known').hidden=value
    $('byName').setAttribute('aria-pressed',!value);$('byShape').setAttribute('aria-pressed',value)
  }
  $('byName').onclick=()=>reverse(false);$('byShape').onclick=()=>reverse(true)
  $('loadDiagram').onclick=()=>{
    const code=$('diagram').querySelector('svg').getAttribute('aria-label').split(' ').pop()
    $('shapeInput').value=code;$('shapeTune').value=$('shapeCapo').value='0';update();reverse(true)
  }
  update()
})()

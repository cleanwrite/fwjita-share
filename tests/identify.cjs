const {strict:assert}=require('node:assert')
const {parse,identify}=require('../assets/js/identify.js')
const standard=[40,45,50,55,59,64]
const lookup=(input,capo=0,tune=standard)=>identify(parse(input),tune,capo).matches.map(m=>m.title)
for(const [shape,name] of Object.entries({
  x32010:'C',xx0232:'D','022100':'E','133211':'F','320003':'G',x02220:'A',x24442:'B',
  x02210:'Am',x24432:'Bm',xx0231:'Dm','022000':'Em','244222':'F♯m',x02020:'A7',x21202:'B7',
  x32310:'C7',xx0212:'D7','020100':'E7','320001':'G7',x02010:'Am7',xx0211:'Dm7','020000':'Em7',
  x32000:'Cmaj7',xx0222:'Dmaj7',xx3210:'Fmaj7','032010':'C/E','x 10 12 12 12 10':'G',
  '× 3 2 ○ 1 ○':'C','xx0233':'Dsus4','xx0230':'Dsus2','x355xx':'C5'
}))assert.equal(lookup(shape)[0],name,shape)
assert.equal(lookup('x32010',2)[0],'D')
assert.equal(lookup('000xxx',0,[38,45,50,55,59,64])[0],'D5')
assert.deepEqual(lookup('xxxxxx'),[])
assert.equal(identify(parse('22 0 x x x x'),standard).bass,'A')
for(const t of ['x3201','xxxxxx1','x 0 0 0 0 25','abcxyz',''])assert.equal(parse(t),null)
console.log('Chord names, inversions, alternate tuning, high frets, capo and input validation passed')

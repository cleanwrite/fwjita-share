const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const create=require('../assets/js/exercises.js');
const drills=create();
assert.equal(new Set(drills.map(d=>d.group)).size,6);
assert.equal(new Set(drills.map(d=>JSON.stringify(d.steps))).size,84);
const names=new Set();
for(const [index,d] of drills.entries()){
  assert.equal(index,d.id);
  assert(!names.has(d.title));
  names.add(d.title);
  assert(['入门','进阶','挑战'].includes(d.level));
  assert(d.steps.length>=12 && d.steps.length%4===0);
  for(const [i,s] of d.steps.entries()){
    assert(Number.isInteger(s.s)&&s.s>=1&&s.s<=6);
    assert(Number.isInteger(s.f)&&s.f>=0&&s.f<=4);
    if(d.group==='右手分解'){
      assert.equal(s.f,0);
      assert(s.action==='P'?s.s>=4:s.s===({I:3,M:2,A:1})[s.action]);
    }else assert(s.f>0);
    if(i%4&&['跨弦','邻弦交替'].includes(d.group))assert.equal(Math.abs(s.s-d.steps[i-1].s),d.group==='跨弦'?2:1);
    if(s.action==='击弦'||s.action==='勾弦'){
      assert.equal(s.s,d.steps[i-1].s);
      assert.equal(s.f>d.steps[i-1].f,s.action==='击弦');
    }
  }
}
const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
const ids=Array.from(html.matchAll(/\sid="([^"]+)"/g),m=>m[1]);
assert.equal(ids.length,new Set(ids).size);
for(const file of ['lab.js','upload.js']){
  const src=fs.readFileSync(path.join(__dirname,'../assets/js',file),'utf8');
  for(const [,id] of src.matchAll(/\$\('([a-zA-Z0-9]+)'\)/g))assert(ids.includes(id),'Missing '+id);
}
console.log('84 distinct drills, fingering, direction, strings and UI targets verified.');

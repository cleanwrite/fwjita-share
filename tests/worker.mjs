import worker from '../fwjita-worker/worker.js';
import assert from 'node:assert/strict';
const env={GITHUB_TOKEN:'test-only',ADMIN_PASSWORD:'admin-test',SUBMIT_PASSWORD:'submit-test'};
let index=[],files=new Map(),conflict=false;
globalThis.fetch=async(url,{method='GET',body,headers})=>{
  const path=decodeURIComponent(url.split('/contents/')[1]);
  const data=body&&JSON.parse(body);
  if(path==='assets/js/tabs-data.js'){
    if(method==='GET')return Response.json({sha:'1',content:Buffer.from('const tabsData = '+JSON.stringify(index)+';').toString('base64')});
    assert.equal(data.sha,'1');
    if(conflict)return new Response(null,{status:409});
    index=JSON.parse(Buffer.from(data.content,'base64').toString().match(/\[.*\]/s)[0]);
    return Response.json({});
  }
  if(method==='PUT'){files.set(path,data.content);return Response.json({})}
  if(method==='DELETE'){files.delete(path);return Response.json({})}
  if(files.has(path))return Response.json({sha:'2'});
  return new Response(null,{status:404})
}
const api=(path,method='GET',payload,token='admin-test')=>worker.fetch(new Request('https://unit.test/api/'+path,{method,headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:JSON.stringify(payload)}),env);
const sample={password:'submit-test',category:'测试',songGroup:'文件 #1',files:[{name:'empty.gp5',base64:'YWJj'},{name:'demo.jpg',base64:'YWJj'}]};
const categoriesRequest = new Request('https://unit.test/api/categories');
assert.equal((await (await worker.fetch(categoriesRequest, {})).json()).submissionsEnabled,false);
assert.equal((await (await api('categories')).json()).submissionsEnabled,true);
assert.equal((await worker.fetch(new Request('https://unit.test/api/submit',{method:'POST'}),{})).status,503);
assert.equal((await api('tabs-data','GET',undefined,'submit-test')).status,403);
assert.equal((await api('submit','POST',{...sample,files:[...sample.files,sample.files[0]]})).status,400);
assert.equal(files.size,0);
const res=await api('submit','POST',sample);
assert.equal(res.status,200);
assert.equal(index.length,1);
assert(index[0].files.gp5);
assert.equal(files.size,2);
assert.deepEqual((await (await api('categories')).json()).categories,['测试']);
const url='tabs/'+index[0].id;
conflict=true;
assert.equal((await api(url,'DELETE')).status,409);
assert.equal(files.size,2);
conflict=false;
assert.equal((await api(url,'DELETE')).status,200);
assert.equal(files.size,0);
assert.equal(index.length,0);
console.log('Worker tests PASS')

import worker from '../fwjita-worker/worker.js';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
const db=new DatabaseSync(':memory:');
db.exec(readFileSync(new URL('../schema.sql',import.meta.url),'utf8'));
const files=new Map();
const env={
  DB:{prepare(sql){
    const s=db.prepare(sql);
    let args=[];
    return {bind(...a){args=a;return this},
      all:()=>({results:s.all(...args)}),first:()=>s.get(...args),
      run:()=>({meta:s.run(...args)})};
  }},
  KV_LOCK:{put:async(k,v)=>files.set(k,v),get:async k=>files.get(k),delete:async k=>files.delete(k)},
  SUBMIT_PASSWORD:randomUUID()
};
env.ADMIN_PASSWORD=randomUUID();
const auth={Authorization:'Bearer '+env.ADMIN_PASSWORD};
const api=(p,method='GET',body=undefined,headers={})=>worker.fetch(new Request('https://test.invalid/api/'+p,{method,body,headers}),env);
const form=new FormData();
form.append('title','无声测试');form.append('category','练习');form.append('section','单曲');
form.append('password',env.SUBMIT_PASSWORD);
form.append('files',new File(['%PDF-1.7\n%%EOF'],'sample.pdf'));
assert.equal((await api('tabs-data','GET',undefined,{})).status,403);
assert.equal((await api('tabs-data','GET',undefined,auth)).status,200);
assert.equal((await api('submit','POST',form)).status,201);
assert.equal(files.size,1);
const bad=new FormData();
for(const [k,v] of form)bad.set(k,v);
bad.set('files',new File(['wrong'],'wrong.png'));
assert.equal((await api('submit','POST',bad)).status,400);
const list=async()=> (await (await api('library')).json()).data;
assert.equal((await list()).length,0);
const [row]=(await (await api('tabs-data','GET',undefined,auth)).json()).data;
assert.equal(row.state,'pending');
const file=row.files.pdf.slice(4);
assert.equal((await api(file)).status,404);
assert.equal((await api(file,'GET',undefined,auth)).status,200);
const change=(state,revision)=>api('tabs/'+row.id,'PATCH',JSON.stringify({...row,title:'校对',state,revision}),auth);
assert.equal((await change('live',1)).status,200);
assert.equal((await change('archived',1)).status,409);
assert.equal((await list())[0].title,'校对');
assert.equal((await api(file)).status,200);
assert.equal((await change('archived',2)).status,200);
assert.equal((await api(file)).status,404);
assert.equal((await change('live',3)).status,200);
assert.deepEqual((await (await api('categories')).json()).categories,['练习']);
const logs=await (await api('admin/logs','GET',undefined,auth)).json();
assert.equal(logs.logs.length,4);
const trash=(rev,headers=auth)=>api('tabs/'+row.id,'DELETE',JSON.stringify({revision:rev}),headers);
const restore=rev=>api('tabs/'+row.id+'/restore','POST',JSON.stringify({revision:rev}),auth);
assert.equal((await trash(4,{})).status,403);
assert.equal((await trash(3)).status,409);
assert.equal((await trash(4)).status,200);
assert.equal((await list()).length,0);
assert.equal((await api(file)).status,404);
assert.equal((await change('live',5)).status,409);
assert.equal((await restore(5)).status,200);
assert.equal((await list()).length,0);
assert.equal((await restore(6)).status,409);
const journal=(await (await api('admin/logs','GET',undefined,auth)).json()).logs;
assert.ok(journal.some(log=>log.label.startsWith('移入回收站')));
assert.ok(journal.some(log=>log.label.startsWith('移出回收站')));
assert.equal((await api('tabs/'+row.id,'PATCH',JSON.stringify({...row,state:'live',revision:6,difficulty:'基础',skills:'横按'}),auth)).status,200);
assert.equal((await list())[0].skills,'横按');
assert.equal((await api(file)).status,200);
const second=await (await api('submit','POST',form)).json();
assert.ok(second.id);
assert.equal((await api('tabs/'+second.id,'DELETE',JSON.stringify({revision:1}),auth)).status,200);
assert.equal((await api('tabs/'+second.id+'/restore','POST',JSON.stringify({revision:2}),auth)).status,200);
const pending=(await (await api('tabs-data','GET',undefined,auth)).json()).data.find(t=>t.id===second.id);
assert.equal(pending.state,'pending');
assert.equal(pending.trashedFrom,undefined);
db.close();
console.log('Workflow PASS: submission, validation, review, permissions, editing, conflict, archive, restore and log');

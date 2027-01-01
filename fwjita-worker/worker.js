const PAGES = 'https://cleanwrite.github.io/fwjita-share';
const SECTIONS = ['指弹演奏','游戏与影视','单曲','教学与改编','其他'];
const MIME = {
  jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',webp:'image/webp',
  gif:'image/gif',bmp:'image/bmp',pdf:'application/pdf'
};
const cors = {
  'Access-Control-Allow-Origin':'*',
  'Access-Control-Allow-Headers':'Content-Type, Authorization',
  'Access-Control-Allow-Methods':'GET, HEAD, POST, PATCH, DELETE, OPTIONS'
};
function json(data,status=200){
  return Response.json(data,{status,headers:{...cors,'Cache-Control':'private, no-store'}});
}
function fail(error,status=400){return json({success:false,error},status)}
function admin(req,env){
  return Boolean(env.ADMIN_PASSWORD &&
    req.headers.get('Authorization')==='Bearer '+env.ADMIN_PASSWORD);
}
function fields(input){
  const clean=(s,n)=>typeof s==='string'?s.replace(/[\x00-\x1F]/g,' ').trim().slice(0,n):'';
  const title=clean(input.title,100), category=clean(input.category,48);
  const section=clean(input.section,20);
  if(!title||!category||!SECTIONS.includes(section))return null;
  const meta={title,song_group:title,category,section,artist:clean(input.artist,60)};
  if('difficulty' in input){
    if(!['','入门','基础','进阶','挑战'].includes(input.difficulty))return null;
    meta.difficulty=input.difficulty;
  }
  if('skills' in input)meta.skills=clean(input.skills,60);
  return meta;
}
async function list(env,all=false){
  const sql='SELECT id,data,state,revision,updated FROM library'+(all?'':" WHERE state='live'")+' ORDER BY id DESC';
  const {results}=await env.DB.prepare(sql).all();
  return results.map(row=>({...JSON.parse(row.data),id:row.id,...(all?{state:row.state,revision:row.revision,updated:row.updated}:{})}));
}
function validMagic(ext,bytes){
  const h=Array.from(bytes.slice(0,12),b=>b.toString(16).padStart(2,'0')).join('');
  if(ext==='webp')return h.startsWith('52494646')&&h.endsWith('57454250');
  if(ext.startsWith('gp'))return h.startsWith('504b0304')||h.startsWith('424346')||h.slice(2).startsWith('46494348494552');
  return h.startsWith(({pdf:'255044462d',jpg:'ffd8ff',jpeg:'ffd8ff',gif:'47494638',bmp:'424d',png:'89504e470d0a1a0a'})[ext]);
}
async function submit(req,env){
  if(!env.SUBMIT_PASSWORD||!env.KV_LOCK)return fail('在线投稿暂未开放',503);
  if(Number(req.headers.get('Content-Length'))>52*1024*1024)return fail('文件总量超过上限',413);
  const form=await req.formData().catch(()=>null);
  if(!form)return fail('请使用新版投稿表单，刷新后再试。');
  if(form.get('password')!==env.SUBMIT_PASSWORD)return fail('投稿密码不正确',403);
  const meta=fields(Object.fromEntries(form));
  if(!meta)return fail('请填写曲名、分区和分类');
  const files=form.getAll('files');
  if(!files.length||files.length>16)return fail('每次请选择 1 到 16 个文件');
  const id=Date.now()*1000+crypto.getRandomValues(new Uint16Array(1))[0]%1000;
  const index={},pending=[];
  let bytes=0;
  for(const f of files){
    if(typeof f==='string'||!f.size)return fail('请移除空文件');
    bytes+=f.size;
    if(f.size>10485760||bytes>52428800)return fail('单文件最多 10 MB，合计最多 50 MB',413);
    const ext=f.name.split('.').pop().toLowerCase();
    const gp=/^gp[34578x]?$/.test(ext);
    if(!gp&&!Object.hasOwn(MIME,ext))return fail('不支持此文件类型');
    if(!validMagic(ext,new Uint8Array(await f.slice(0,12).arrayBuffer())))return fail('文件格式和扩展名不一致，请核对文件');
    const key=gp?'gp':ext==='pdf'?'pdf':'images';
    const path='api/files/'+id+'/'+pending.length+'.'+ext;
    if(key==='images')(index.images??=[]).push(path);
    else if(index[key])return fail('一次最多提交一份 Guitar Pro 和一份 PDF');
    else index[key]=path;
    pending.push({path,file:f});
  }
  const name=String(form.get('contributor')||'').trim().slice(0,50)||'匿名';
  const link=String(form.get('bilibili')||'').trim();
  const bilibili=/^https:\/\/space\.bilibili\.com\/\d+\/?$/.test(link)?link:'';
  const data={...meta,files:index,formats:Object.keys(index),contributor:{name,bilibili}};
  const written=[];
  try{
    for(const item of pending){
      await env.KV_LOCK.put(item.path,await item.file.arrayBuffer());
      written.push(item.path);
    }
    await env.DB.prepare("INSERT INTO library(id,data,state) VALUES(?,?,'pending')").bind(id,JSON.stringify(data)).run();
  }catch(e){
    await Promise.allSettled(written.map(key=>env.KV_LOCK.delete(key)));
    throw e;
  }
  return json({success:true,message:'已收到投稿，审核通过后会出现在曲库。',id},201);
}
async function fileResponse(req,env,path,id,ext){
  const row=await env.DB.prepare('SELECT data,state FROM library WHERE id=?').bind(id).first();
  if(!row||(row.state!=='live'&&!admin(req,env))||
     !Object.values(JSON.parse(row.data).files).flat().includes(path))return fail('文件不存在',404);
  const bytes=await env.KV_LOCK.get(path,'arrayBuffer');
  if(!bytes)return fail('文件同步中，请稍后再试',503);
  const headers={...cors,'Content-Type':MIME[ext]||'application/octet-stream',
    'X-Content-Type-Options':'nosniff','Cache-Control':'private, no-store',
    'Content-Disposition':'inline; filename="score.'+ext+'"'};
  return new Response(req.method==='HEAD'?null:bytes,{headers});
}
async function recycle(req,env,id,restore){
  const revision=(await req.json().catch(()=>null))?.revision;
  if(!Number.isSafeInteger(revision))return fail('请刷新曲库');
  const sql=restore
    ? "UPDATE library SET state=CASE WHEN json_extract(data,'$.trashedFrom')='pending' THEN 'pending' ELSE 'archived' END,data=json_remove(data,'$.trashedFrom'),revision=revision+1,updated=CURRENT_TIMESTAMP WHERE id=? AND revision=? AND json_extract(data,'$.trashedFrom') IS NOT NULL"
    : "UPDATE library SET data=json_set(data,'$.trashedFrom',state),state='archived',revision=revision+1,updated=CURRENT_TIMESTAMP WHERE id=? AND revision=? AND json_extract(data,'$.trashedFrom') IS NULL";
  const result=await env.DB.prepare(sql).bind(id,revision).run();
  if(result.meta.changes!==1)return fail('状态已变化，请刷新后重试',409);
  // Keep the existing state-change trigger and add an explicit recycle event.
  await env.DB.prepare("INSERT INTO activity(label) SELECT ? || json_extract(data,'$.title') FROM library WHERE id=?")
    .bind(restore?'移出回收站 · ':'移入回收站 · ',id).run();
  return json({success:true});
}
async function update(req,env,id){
  const input=await req.json().catch(()=>null);
  if(input?.gradeOnly===true){
    if(!['入门','基础','进阶','挑战'].includes(input.difficulty))return fail('请选择难度');
    const patch={difficulty:input.difficulty,estimated:input.estimated===true};
    const result=await env.DB.prepare("UPDATE library SET data=json_patch(data,?),revision=revision+1,updated=CURRENT_TIMESTAMP WHERE id=? AND revision=? AND json_extract(data,'$.trashedFrom') IS NULL")
      .bind(JSON.stringify(patch),id,Number(input.revision)).run();
    if(result.meta.changes!==1)return fail('记录已更新，请刷新后重试',409);
    return json({success:true});
  }
  const meta=input&&fields(input);
  if(!meta||!['pending','live','archived'].includes(input.state))return fail('请检查标题、分区和状态');
  if(input.source){
    if(typeof input.source!=='string'||!/^https:\/\/commons\.wikimedia\.org\/wiki\/File%3A[^?#\s]{1,450}\.pdf$/.test(input.source))return fail('来源链接不受支持');
    meta.source=input.source;
  }
  if(input.estimated===false)meta.estimated=false;
  const result=await env.DB.prepare('UPDATE library SET data=json_patch(data,?),state=?,revision=revision+1,updated=CURRENT_TIMESTAMP WHERE id=? AND revision=? AND json_extract(data,\'$.trashedFrom\') IS NULL')
    .bind(JSON.stringify(meta),input.state,id,Number(input.revision)).run();
  if(result.meta.changes!==1)return fail('记录已更新，请刷新后重试',409);
  return json({success:true});
}
async function api(req,env,path){
  if(path==='/api/categories'&&req.method==='GET'){
    const {results}=await env.DB.prepare("SELECT DISTINCT json_extract(data,'$.category') AS name FROM library WHERE state='live' ORDER BY name").all();
    return json({success:true,categories:results.map(r=>r.name),sections:SECTIONS,submissionsEnabled:Boolean(env.SUBMIT_PASSWORD&&env.KV_LOCK&&env.ADMIN_PASSWORD)});
  }
  if(path==='/api/library'&&req.method==='GET')return json({success:true,data:await list(env)});
  if(path==='/api/submit'&&req.method==='POST')return submit(req,env);
  const file=path.match(/^\/api\/files\/(\d+)\/\d+\.([a-z0-9]+)$/);
  if(file&&['GET','HEAD'].includes(req.method))return fileResponse(req,env,path.slice(1),Number(file[1]),file[2]);
  if(!admin(req,env))return fail('管理密码不正确',403);
  if(path==='/api/tabs-data'&&req.method==='GET')return json({success:true,data:await list(env,true)});
  const tab=path.match(/^\/api\/tabs\/(\d+)$/);
  if(tab&&req.method==='DELETE')return recycle(req,env,Number(tab[1]),false);
  const restore=path.match(/^\/api\/tabs\/(\d+)\/restore$/);
  if(restore&&req.method==='POST')return recycle(req,env,Number(restore[1]),true);
  if(tab&&req.method==='PATCH')return update(req,env,Number(tab[1]));
  if(path==='/api/admin/logs'&&req.method==='GET'){
    const logs=await env.DB.prepare('SELECT label,at FROM activity ORDER BY id DESC LIMIT 100').all();
    return json({success:true,logs:logs.results});
  }
  if(path==='/api/admin/logs/clear'&&req.method==='POST'){
    await env.DB.prepare('DELETE FROM activity').run();
    return json({success:true});
  }
  return fail('找不到接口',404);
}
export default {
  async fetch(req,env){
    const url=new URL(req.url),path=url.pathname;
    if(req.method==='OPTIONS')return new Response(null,{headers:cors});
    if(path.startsWith('/api/')){
      try{return await api(req,env,path)}catch{return fail('服务繁忙，请稍后再试',503)}
    }
    if(!['GET','HEAD'].includes(req.method))return new Response(null,{status:405});
    const headers=new Headers();
    for(const key of ['Accept','Range','If-None-Match','If-Modified-Since','If-Range']){
      if(req.headers.has(key))headers.set(key,req.headers.get(key));
    }
    const response=await fetch(PAGES+path+url.search,{method:req.method,headers,redirect:'follow'});
    const result=new Response(response.body,response);
    result.headers.set('Cache-Control',!response.ok||path.endsWith('/')||/\.(html|js|css)$/.test(path)?'no-cache':'public, max-age=300');
    result.headers.set('Access-Control-Allow-Origin','*');
    return result;
  }
};

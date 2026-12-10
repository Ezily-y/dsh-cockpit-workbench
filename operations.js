const defaultProjectTree=new Set(['vehicle','scene','cloud']);
function features(type){
 const category=state.settings.categories.find(c=>c.id===type);
 return {projectTree:category?.features?.projectTree??defaultProjectTree.has(type),
         milestones:category?.features?.milestones??(workflow(type)==='vehicle')};
}
function carList(type){
 const prefixes=type+':';
 const savedProjects=[...Object.keys(state.projectFiles),...Object.keys(state.projectNotes)].filter(k=>k.startsWith(prefixes)).map(k=>k.slice(prefixes.length));
 const values=[...(state.fleets[type]||[]),...savedProjects,...state.owners.filter(r=>r.type===type).map(r=>r.car),...state.roles.filter(x=>x.type===type).map(x=>x.car),...state.items.filter(x=>x.type===type).map(x=>x.car),...state.nodes.filter(n=>(n.group||'vehicle')===type).map(n=>n.car)];
 return [...new Set(values.filter(Boolean))].sort((a,b)=>a.localeCompare(b,'zh-CN'));
}
function fleetEditor(kind){
 const unit=state.settings.unit,type=view.page,old=view.car,editing=kind!=='add';
 if(editing&&(!old||old==='*'))return;
 if(kind==='remove'){
 const affected=state.items.filter(x=>x.type===type&&x.car===old);
 form('删除此分类下的'+unit,[],()=>{
 state.fleets[type]=carList(type).filter(c=>c!==old);
 state.items=state.items.filter(x=>!(x.type===type&&x.car===old));
 state.roles=state.roles.filter(x=>!(x.type===type&&x.car===old));
 state.owners=state.owners.filter(x=>!(x.type===type&&x.car===old));
 state.nodes=state.nodes.filter(x=>!((x.group||'vehicle')===type&&x.car===old));
 delete state.projectFiles[`${type}:${old}`];delete state.projectNotes[`${type}:${old}`];
 view.car=carList(type)[0]||'';view.selected='';
 });$('fields').insertAdjacentHTML('afterbegin',`<p>删除「${esc(workLabel(type))} / ${esc(old)}」及其 ${affected.length} 条事项，以及该分类下的节点、职责、窗口联系人和文件关联。磁盘原件和其他分类的同名${esc(unit)}保留。</p>`);return;
 }
 form((editing?'编辑':'新增')+unit,[['car',unit+'名称',editing?old:'']],({car})=>{
 car=car.trim();if(!car||car==='*'||(car!==old||!editing)&&carList(type).includes(car))throw Error('请输入该分类内唯一的'+unit+'名称。');
 const list=carList(type);if(editing&&car!==old){
 for(const r of [...state.items,...state.roles,...state.owners,...state.nodes])if((r.type==='node'?(r.group||'vehicle'):r.type)===type&&r.car===old)r.car=car;
 for(const map of [state.projectFiles,state.projectNotes]){const k=`${type}:${old}`;if(map[k]){map[`${type}:${car}`]=map[k];delete map[k]}}
 }
 state.fleets[type]=[...new Set([...list.filter(v=>!editing||v!==old),car])];view.car=car;view.manualCar=true;
 });
}
function webLink(value){
 const v=String(value||'').trim();if(!v)return '';
 try{const u=new URL(v);if(['http:','https:'].includes(u.protocol)&&!u.username&&!u.password)return u.href}catch{}
 throw Error('请输入完整的 http 或 https 网页地址。');
}
function sourceLink(s){
 if(!s.url)return '';try{return `<a class="original-link" href="${esc(webLink(s.url))}" target="_blank" rel="noopener noreferrer">打开原文 ↗</a>`}catch{return ''}
}
function sourceEditor(list,index=-1){
 const old=list[index]||{};
 form(index<0?'新增来源记录':'编辑来源记录',[['channel','来源',old.channel||'手动','select',[...new Set(['手动','邮件','钉钉','TB','会议纪要',old.channel].filter(Boolean))].map(v=>[v,v])],['title','摘要',old.title],['author','发言人或发件人（可选）',old.author,'optional'],['url','原文网址（可选）',old.url,'optional'],['body','记录内容',old.body,'textarea']],f=>{
 const record={...old,...f,url:webLink(f.url),date:old.date||isoDate()};if(index<0)list.push(record);else list[index]=record;
 });
}
async function idbValue(id,value){
 const db=await dbPromise;return new Promise((resolve,reject)=>{
 const tx=db.transaction('files',value===undefined?'readonly':'readwrite');
 const store=tx.objectStore('files'),req=value===undefined?store.get(id):store.put(value,id);
 tx.oncomplete=()=>resolve(req.result);tx.onabort=()=>reject(tx.error||Error('文件索引保存失败'));
 });
}
async function linkOriginals(handles,target){
 const origin=workspaceId;
 if(!target||!handles.length)return;
 for(const h of handles){
 if(workspaceId!==origin)throw Error('工作台已切换，请重新关联。');
 if(h.kind!=='file')continue;
 let duplicate=false;
 for(const ref of target.filter(f=>f.kind==='local'&&f.name===h.name)){
 const previous=await idbValue(ref.id);if(previous&&await h.isSameEntry(previous)){duplicate=true;break}
 }
 if(duplicate)continue;
 const id=crypto.randomUUID();await idbValue(id,h);
 if(workspaceId!==origin)throw Error('工作台已切换，请重新关联。');
 target.push({id,kind:'local',name:h.name});save();
 }
 render();notify('已关联本地原件');
}
function localFile(id){return [...all().flatMap(x=>x.files||[]),...Object.values(state.projectFiles).flat()].find(f=>f.id===id)}
function editFileMeta(file,message=''){
 if(!file)throw Error('找不到这条关联。');
 form('整理本地文件',[['purpose','用途或分组',file.purpose||'','optional'],['memo','文件说明',file.memo||'','textarea']],f=>Object.assign(file,f));
 if(message)$('fields').insertAdjacentHTML('afterbegin',`<p class="summary">${esc(message)}</p>`);
 $('fields').insertAdjacentHTML('beforeend',`<div class="drag" data-drop data-replace-file="${esc(file.id)}">拖入移位后的原件，或 ${btn('重新定位本地原件','relink',file.id)}</div>`);
}
async function replaceOriginal(file,handle){
 if(!file||!handle||handle.kind!=='file')throw Error('请选择一份本地文件。');
 const meta=new FormData($('editor').querySelector('form'));
 await handle.getFile();await idbValue(file.id,handle);
 Object.assign(file,{name:handle.name,purpose:meta.get('purpose')||'',memo:meta.get('memo')||''});
 save();$('editor').close();render();notify('已更新原件位置。');
}
async function openOriginal(id){
 const ref=localFile(id),handle=await idbValue(id);
 if(!handle||!ref){editFileMeta(ref,'请选择原件的新位置。');return}
 if(await handle.requestPermission({mode:'read'})!=='granted')throw Error('未获读取权限，请重试并允许读取。');
 let file;try{file=await handle.getFile()}catch{editFileMeta(ref,'原件不可访问。若文件已移动，请选择或拖入新位置的原件。');return}
 form(file.name,[],()=>{});$('editor').querySelector('footer').hidden=true;
 const target=$('fields');target.innerHTML=`<p class="muted">本地原件 ${ref.memo?' · '+esc(ref.memo):''} · ${Math.ceil(file.size/1024)} KB · ${esc(new Date(file.lastModified).toLocaleString())}</p>`;
 if(file.type.startsWith('text/')||/\.(txt|md|csv|json|log)$/i.test(file.name)){
 const pre=document.createElement('pre');pre.className='file-preview';pre.textContent=await file.slice(0,200000).text();target.append(pre);
 }else if(/^image\/(jpeg|png|webp|gif)$/.test(file.type)||file.type==='application/pdf'){
 const url=URL.createObjectURL(file),el=document.createElement(file.type==='application/pdf'?'iframe':'img');el.src=url;el.className='file-preview';target.append(el);$('editor').addEventListener('close',()=>URL.revokeObjectURL(url),{once:true});
 }else target.insertAdjacentHTML('beforeend','<p>此格式请用本机应用打开。可定位到原文件所在目录。</p>');
 target.insertAdjacentHTML('beforeend',btn('定位原件','locate-file',id)+btn('关闭','close-dialog'));
}
function resolveTaskFields(requirements,item){
 const values={标题:item.title,描述:item.description||'',车型:item.car,状态:item.status,领域:item.domain||''};
 if(!Object.hasOwn(values,state.settings.unit))values[state.settings.unit]=item.car;
 values.项目=item.car;
 const lines=requirements.split(/\r?\n/).filter(l=>l.trim()),fields=[];
 for(const line of lines){
 const match=line.match(/^\s*(?:将)?([^：:=]{1,40}?)\s*(?:填写为|设置为|改为|[:：=])\s*(.+?)\s*$/);
 if(!match)throw Error('每行写一个字段，例如「标题：{标题}」或「将状态改为已完成」。');
 const key=match[1].trim(),value=match[2].replace(/\{([^{}]+)\}/g,(_,k)=>{if(!Object.hasOwn(values,k))throw Error('未知变量：'+k);return values[k]});
 if(!value.trim()||fields.some(f=>f.key===key))throw Error('字段值为空或字段重复：'+key);
 fields.push({key,value});
 }
 if(!fields.length)throw Error('请填写至少一条规则。');return fields;
}
function tbEditor(item){
 form('创建 TB 填写任务',[['target','目标 TB 任务编号',item.tbId||item.description?.match(/\bTB-\d+\b/i)?.[0]||''],['url','目标 TB 网页（可选）','','optional'],['rules','填写要求，每行一项',item.description?'标题：{标题}\n描述：{描述}':'标题：{标题}','textarea']],f=>{
 if(!f.target.trim())throw Error('请输入目标 TB 任务编号。');
 const fields=resolveTaskFields(f.rules,item);
 state.tbJobs.unshift({id:crypto.randomUUID(),itemId:item.id,title:item.title,endpoint:state.settings.tbEndpoint||'',target:f.target.trim(),url:webLink(f.url),fields,rules:f.rules,status:'待执行',created:new Date().toISOString()});
 navigate('automation');
 });
}
async function runTb(job){
 if(!job||!['待执行','失败','待核实','执行中'].includes(job.status))return;
 if(job.endpoint){
 const key=workspaceKey(),jobId=job.id,endpoint=webLink(job.endpoint);
 const submit=async()=>{
 const latest=JSON.parse(localStorage.getItem(key)),entry=latest.tbJobs.find(j=>j.id===jobId);
 if(!entry||['已完成','已取消'].includes(entry.status))return;
 const commit=(status,patch={})=>{
 const snapshot=JSON.parse(localStorage.getItem(key)),stored=snapshot.tbJobs.find(j=>j.id===jobId);
 if(!stored)return;
 Object.assign(stored,patch,{status});if(status==='已完成')attachReceipt(snapshot,stored);localStorage.setItem(key,JSON.stringify(snapshot));
 if(key===workspaceKey()){state=normalize(snapshot,workspaceId==='original');render()}
 };
 commit('执行中',{error:''});
 try{
 const response=await fetch(endpoint,{method:'POST',credentials:'omit',redirect:'error',headers:{'Content-Type':'application/json'},body:JSON.stringify({version:1,jobId,target:entry.target,url:entry.url,instructions:entry.rules,fields:entry.fields}),signal:AbortSignal.timeout(30000)});
 if(!response.ok)throw Error('连接器 HTTP '+response.status);
 const receipt=await response.json();
 if(receipt.jobId!==jobId||receipt.ok!==true||!Array.isArray(receipt.fields)||!entry.fields.every(f=>receipt.fields.some(v=>v.key===f.key&&v.value===f.value)))throw Error('连接器尚未返回匹配的字段回执。');
 commit('已完成',{receipt:receipt.fields,finished:new Date().toISOString()});
 }catch(e){commit('待核实',{error:e.message})}
 };
 await navigator.locks.request('tb-write:'+jobId,{ifAvailable:true},lock=>lock?submit():notify('此任务正在执行'));
 return;
 }
 // Adapter boundary: local simulation writes a separate TB record, then saves its receipt atomically with the job.
 const record=state.tbRecords.find(r=>r.target===job.target)||{target:job.target,fields:[]};
 for(const f of job.fields){const old=record.fields.find(v=>v.key===f.key);if(old)old.value=f.value;else record.fields.push({...f})}
 if(!state.tbRecords.includes(record))state.tbRecords.push(record);
 job.status='模拟已完成';job.finished=new Date().toISOString();job.receipt=structuredClone(record.fields);attachReceipt(state,job);
}
function automationPage(){
 return `<div class="heading"><h1>自动化任务</h1><div class="toolbar">${tag(state.settings.tbEndpoint?'工作电脑连接器':'本机模拟')}${btn('连接器设置','tb-settings')}</div></div><p class="muted">从事项详情创建填写任务。执行后回执保留本次写入的字段。</p>`+state.tbJobs.map(j=>`<section class="card settings"><div class="heading"><h2>${esc(j.title)}</h2><span>${tag(j.endpoint?'连接器':'模拟')} ${tag(j.status)}</span></div><b>TB ${esc(j.target)}</b> ${sourceLink(j)}<p>${esc(new Date(j.created).toLocaleString())}</p><dl>${j.fields.map(f=>`<dt>${esc(f.key)}</dt><dd>${esc(f.value)}</dd>`).join('')}</dl>${j.error?`<p>${esc(j.error)}</p>`:''}${['待执行','待核实','执行中','失败'].includes(j.status)?btn(j.endpoint?(j.status==='待执行'?'执行填写':'核实并重试'):'执行模拟填写','tb-run',j.id,'primary'):''}${j.status==='待执行'?btn('取消任务','tb-cancel',j.id):''}${j.receipt?`<details><summary>查看写入回执</summary><pre>${esc(JSON.stringify(j.receipt,null,2))}</pre></details>`:''}</section>`).join('')+(state.tbJobs.length?'':empty('尚无填写任务'));
}

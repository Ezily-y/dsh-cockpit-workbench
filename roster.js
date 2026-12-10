const rosterNames={
 car:['项目','车型','项目名称','车型名称'], type:['工作分类','工作模块','所属分类'],
 module:['业务模块','模块','细分领域','领域'],department:['部门','所属部门'],
 office:['科室','所属科室'],person:['负责人','窗口人','窗口负责人','姓名','联系人'],
 contact:['联系方式','联系电话','电话','手机']
};
const rosterFields=Object.keys(rosterNames);
const rosterLabel=k=>rosterNames[k]?.[0]||k;
function rosterPlan(data){
 const clean=v=>String(v??'').trim().replace(/^'(?=[=+@'\t-])/,'');
 const headersAt=data.rows.findIndex(row=>row.some(v=>rosterNames.person.includes(clean(v))));
 if(headersAt<0)throw Error('找不到负责人表头，请使用「负责人」「窗口人」「姓名」或「联系人」。');
 const headers=data.rows[headersAt].map(clean), cols=headers.map(h=>rosterFields.find(k=>rosterNames[k].includes(h))||h.replace(/^自定义[：:]/,''));
 const seenCols=cols.filter(Boolean);if(new Set(seenCols).size!==seenCols.length)throw Error('表头重复，请检查同义列。');
 const changes=[],questions=[],seen=new Map();let same=0,skipped=0;
 data.rows.slice(headersAt+1).forEach((cells,i)=>{
  const line=headersAt+2+i;if(!cells.some(v=>clean(v)))return;
  const override=data.overrides?.[line]||{};if(override.skip===true){skipped++;return}
  const r={...data.defaults},extra={};
  cols.forEach((key,j)=>{const v=clean(cells[j]);if(!v||!key)return;if(rosterFields.includes(key))r[key]=v;else extra[key]=v});
  for(const k of rosterFields)if(override[k])r[k]=clean(override[k]);
  const cat=state.settings.categories.find(c=>c.id===r.type||c.title===r.type);
  if(cat)r.type=cat.id;
  const missing=['car','type','module','department','office','person'].filter(k=>!r[k]||(k==='type'&&!cat)||(k==='car'&&r.car==='*'));
  if(missing.length){questions.push({line,person:r.person,reason:'请补充或核对',fields:missing});return}
  const key=scopeKey(r);
  if(seen.has(key)){questions.push({line,reason:'与第 '+seen.get(key)+' 行分工相同，请核对后选择保留哪一行',fields:[]});return}
  seen.set(key,line);
  const matches=state.owners.filter(o=>scopeKey(o)===key);
  const old=matches.length<=1?matches[0]:(matches.find(o=>o.id===override.ownerId)||(!override.ownerId&&matches.filter(o=>o.person===r.person).length===1?matches.find(o=>o.person===r.person):null));
  if(matches.length>1&&!old){questions.push({line,reason:'同一分工有多位联系人，请指定被更新者',fields:['ownerId'],options:matches.map(o=>[o.id,o.person])});return}
  const fields=new Map((old?.fields||[]).map(f=>[f.name,f.value]));
  Object.entries(extra).forEach(([k,v])=>fields.set(k,v));
  const after={...(old||{}),car:r.car,type:r.type,module:r.module,department:r.department,office:r.office,person:r.person,contact:r.contact||old?.contact||'',fields:[...fields].map(([name,value])=>({name,value}))};
  const diff={};
  for(const k of ['person','contact'])if((old?.[k]||'')!==after[k])diff[k]=[old?.[k]||'',after[k]];
  for(const [k,v] of Object.entries(extra)){const was=old?.fields?.find(f=>f.name===k)?.value||'';if(was!==v)diff['自定义：'+k]=[was,v]}
  if(old && !Object.keys(diff).length){same++;return}
  changes.push({key,line,oldId:old?.id||'',after,diff});
 });
 return {changes,questions,same,skipped};
}
function rosterSummary(plan){return {added:plan.changes.filter(c=>!c.oldId).length,updated:plan.changes.filter(c=>c.oldId).length,unchanged:plan.same,skipped:plan.skipped,questions:plan.questions,changes:plan.changes.map(c=>({row:c.line,scope:JSON.parse(c.key),owner:c.after.person,diff:c.diff}))}}
async function rosterFingerprint(plan){
 const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify({summary:rosterSummary(plan),ids:plan.changes.map(c=>c.oldId)})));
 return Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');
}
async function commitRoster(data,fingerprint,job,space){
 return navigator.locks.request('cockpit-owner-import-'+space,async()=>{
  const key=workspaceKey(),raw=localStorage.getItem(key);
  if(rosterSpace()!==space||!raw)throw Error('工作台已切换，请重新预览。');
  state=normalize(JSON.parse(raw),workspaceId==='original');
  if(job&&state.rosterReceipts?.[job])return state.rosterReceipts[job];
  const plan=rosterPlan(data);
  if(plan.questions.length||await rosterFingerprint(plan)!==fingerprint||localStorage.getItem(key)!==raw||rosterSpace()!==space)throw Error('名单已变化，请重新预览并确认。');
  for(const c of plan.changes){
   const record={...c.after,id:c.oldId||crypto.randomUUID()};
   record.importHistory=[...(record.importHistory||[]),{file:data.file,sheet:data.sheet,row:c.line,time:new Date().toISOString(),diff:c.diff}];
   if(c.oldId)Object.assign(state.owners.find(o=>o.id===c.oldId),record);else state.owners.push(record);
  }
  const result=rosterSummary(plan);delete result.changes;
  if(job)(state.rosterReceipts||={})[job]=result;
  save();return result;
 });
}
async function rosterRpc(args){
 const r=await fetch('/cockpit-workbench/roster',{method:'POST',headers:{'Content-Type':'application/json','X-Cockpit-Roster':'1'},body:JSON.stringify(args)});
 if(!(r.headers.get('content-type')||'').includes('application/json'))throw Error('DSH 名单服务未加载，请重新启动桌面客户端。');
 const v=await r.json();if(!r.ok||v.error)throw Error(v.error||'名单服务不可用');return v;
}
function rosterSpace(){
 const key='dsh.cockpit.roster.install';if(!localStorage.getItem(key))localStorage.setItem(key,crypto.randomUUID());
 return localStorage.getItem(key)+'/'+workspaceId;
}
async function rosterPreviewDialog(data,space){
 if(space!==rosterSpace())return;
 const plan=rosterPlan(data),out=rosterSummary(plan),fingerprint=await rosterFingerprint(plan);
 if(space!==rosterSpace())return;
 const dlg=$('editor');if(dlg.open)dlg.close();
 form('核对负责人名单',[],()=>{});
 $('fields').innerHTML='<p>'+esc(data.file)+' · '+esc(data.sheet)+'</p><p>新增 '+out.added+' · 更新 '+out.updated+' · 相同 '+out.unchanged+' · 跳过 '+out.skipped+'</p>'+
 out.changes.map(c=>'<p>第 '+c.row+' 行 · '+esc(c.scope.filter(Boolean).join(' / '))+'<br>'+Object.entries(c.diff).map(([k,[a,b]])=>esc(rosterLabel(k))+'：'+esc(a||'—')+' → '+esc(b)).join('<br>')+'</p>').join('')+
 plan.questions.map(q=>'<fieldset data-line="'+q.line+'"><legend>第 '+q.line+' 行 · '+esc(q.person||'')+'</legend>'+esc(q.reason)+q.fields.map(k=>'<label>'+esc(rosterLabel(k))+(k==='type'||k==='ownerId'?'<select data-k="'+k+'"><option value=""></option>'+(k==='type'?choices():q.options).map(([v,t])=>'<option value="'+esc(v)+'">'+esc(t)+'</option>').join('')+'</select>':'<input data-k="'+k+'">')+'</label>').join('')+'<label><input type="checkbox" data-skip>跳过此行</label></fieldset>').join('')+'<small id="validation"></small>';
 dlg.querySelector('[value=ok]').textContent=plan.questions.length?'重新核对':'确认更新';
 dlg.querySelector('form').onsubmit=async e=>{
  e.preventDefault();if(e.submitter?.value==='cancel'){dlg.close();return}
  try{
   if(plan.questions.length){
    data.overrides||={};for(const el of $('fields').querySelectorAll('[data-line]')){
     const v=data.overrides[el.dataset.line]||={};for(const field of el.querySelectorAll('[data-k]'))if(field.value.trim())v[field.dataset.k]=field.value.trim();v.skip=el.querySelector('[data-skip]').checked;
    }
    await rosterPreviewDialog(data,space);return;
   }
   await commitRoster(data,fingerprint,null,space);dlg.close();render();notify('名单已核对并保存');
  }catch(err){$('validation').textContent=err.message}
 };
}
async function ownersImport(file){
 const space=rosterSpace();
 if(!file){const picker=document.createElement('input');picker.type='file';picker.accept='.csv,.xlsx';picker.onchange=()=>{if(picker.files[0])ownersImport(picker.files[0]).catch(e=>notify(e.message))};picker.click();return}
 if(file.size>8*1024*1024)throw Error('文件超过 8 MB，请拆分导入。');
 const raw=await new Promise((ok,fail)=>{const reader=new FileReader();reader.onload=()=>ok(reader.result.split(',')[1]);reader.onerror=fail;reader.readAsDataURL(file)});
 const read=sheet=>rosterRpc({op:'parse',file:file.name,data:raw,sheet});
 const parsed=await read();if(rosterSpace()!==space)return;
 if(parsed.sheets){form('选择负责人工作表',[['sheet','工作表',parsed.sheets[0],'select',parsed.sheets.map(n=>[n,n])]],({sheet})=>{read(sheet).then(d=>rosterPreviewDialog(d,space)).catch(e=>notify(e.message))});return}
 await rosterPreviewDialog(parsed,space);
}
async function rosterPoll(){
 if(rosterPoll.busy)return;rosterPoll.busy=true;
 try{
  const space=rosterSpace(),{job}=await rosterRpc({op:'poll',space,title:state.settings.title});
  if(!job||space!==rosterSpace()||$('editor').open)return;
  let result,phase;
  try{
   if(job.phase==='apply'){result=await commitRoster(job.payload,job.result.fingerprint,job.id,space);phase='done';render();notify('Agent 已更新负责人名单')}
   else{const plan=rosterPlan(job.payload);result={...rosterSummary(plan),fingerprint:await rosterFingerprint(plan)};phase=plan.questions.length?'questions':'ready'}
  }catch(err){phase=job.phase==='apply'?'conflict':'failed';result={error:err.message}}
  await rosterRpc({op:'answer',space,id:job.id,from:job.phase,phase,result});
 }catch{}finally{rosterPoll.busy=false}
}
document.addEventListener('dragover',e=>{if(e.target.closest('[data-roster-drop]'))e.preventDefault()});
document.addEventListener('drop',async e=>{
 if(!e.target.closest('[data-roster-drop]'))return;
 e.preventDefault();const files=e.dataTransfer.files;if(files.length!==1){notify('每次请导入一份名单');return;}
 try{await ownersImport(files[0])}catch(err){notify(err.message)}
});

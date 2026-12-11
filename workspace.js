const legacyKey='dsh.cockpit.workbench.v1';
const directoryKey='dsh.workbench.directory.v1';
let workspaceId=localStorage.getItem('dsh.workbench.active')||'original';
const workspaceKey=()=>workspaceId==='original'?legacyKey:`dsh.workbench.personal.${workspaceId}`;
function directory(){return JSON.parse(localStorage.getItem(directoryKey)||'[]')}
function defaultCategories(){return ['vehicle','scene','cloud','test','dev'].map(id=>({id,title:names[id],group:['vehicle','scene','cloud'].includes(id)?'窗口':''}))}
function normalize(data,original){
 if(!data.settings)data.settings={title:original?'座舱工作台':'我的工作台',unit:original?'车型':'项目',categories:original?defaultCategories():[{id:'work',title:'我的工作',group:''}]};
 data.fleets??={};data.tbJobs??=[];data.tbRecords??=[];
 const sample=original && data.items.find(x=>x.id==='cloud-a' && x.type==='cloud');
 if(sample && !sample.citations){
  sample.citations=[];
  for(const source of sample.sources||[]){
   const label=source.channel==='邮件' && ({'需求原文':'原始要求','收到处理结果':'交付说明'})[source.title];
   if(label)attachQuote(sample,source,label);
  }
 }
 if(!data.owners)data.owners=[];
 return data;
}
function fresh(title,unit){const data=normalize({roles:[],items:[],nodes:[],projectFiles:{},projectNotes:{}},false);Object.assign(data.settings,{title,unit});return data}
const workLabel=type=>state.settings.categories.find(c=>c.id===type)?.title||names[type]||'工作';
const choices=()=>state.settings.categories.map(c=>[c.id,c.title]);
const statusOptions={
 cloud:['待回邮','待确认关闭','已关闭'],scene:['待回邮','待确认关闭','已关闭'],
 test:['待我派工','已派工','已回填 TB','需复测'],vehicle:['待我确认','已完成']
};
function workflow(type){return state.settings.categories.find(c=>c.id===type)?.flow||type}
const flowChoices=[['work','通用任务 · 待处理至完成'],['vehicle','节点验收 · 确认与甘特图'],['cloud','需求闭环 · 回邮与确认关闭'],['test','测试派工 · 派工与结果回填']];
const flowTitles={work:'通用任务',vehicle:'节点验收',cloud:'需求闭环',test:'测试派工'};
function flowId(type){const key=workflow(type);return key==='scene'?'cloud':Object.hasOwn(flowTitles,key)?key:'work'}
function flowStates(flow){return statusOptions[flow]||['待处理','等待反馈','已完成']}
function statuses(type){return flowStates(flowId(type))}
function configuration(){
 const opts=directory().map(entry=>`<option value="${esc(entry.id)}" ${workspaceId===entry.id?'selected':''}>${esc(entry.title)}</option>`).join('');
 return `<div class="heading"><h1>工作台设置</h1>${btn('新建个人工作台','workspace-new','','primary')}</div>
 <section class="card"><h2>当前工作台</h2><div class="toolbar"><select id="workspace-select" aria-label="切换工作台"><option value="original">${workspaceId==='original'?esc(state.settings.title):'原工作台'}</option>${opts}</select>${btn('修改名称与项目称呼','workspace-edit')}</div><p class="muted">不同工作台分别保存工作分类、事项、职责与关联文件。新建后从空白清单开始。</p></section>
 <section class="card settings"><div class="heading"><h2>工作分类</h2>${btn('新增分类','category')}</div>${state.settings.categories.map(c=>`<div class="file">${esc(c.group?c.group+' / ':'')}${esc(c.title)}${btn('修改','category',c.id)}</div>`).join('')}</section>
 <section class="card settings"><div class="heading"><h2>来源同步</h2>${btn('同步来源','sync-sources','','primary')}${btn('清空同步数据','sync-clear','','quiet')}</div><p class="muted">从工作电脑连接器读取 TB、邮件、钉钉记录，按「来源系统 + 上游 ID」去重；重复同步只更新原记录，保留已有引用。清空只删同步来的事项，手工新建的保留。</p>${state.lastSync?`<p class="muted">上次同步 ${esc(new Date(state.lastSync.at).toLocaleString())} · 记录 ${state.lastSync.counts?.records||0} 条</p>`:''}${(state.syncCandidates||[]).length?`<p class="muted">待核对候选 ${state.syncCandidates.length} 条</p>`:''}</section>
 <section class="card settings"><h2>事项数据</h2><p>CSV 可用 Excel 编辑。导入前会列出新增和更新数量；已有事项按事项编号匹配。</p><div class="toolbar">${btn('下载 CSV 模板','template')}${btn('导入 CSV','import','','primary')}${btn('导出全部事项','export')}</div></section>`;
}
function switchWorkspace(id){
 let data=localStorage.getItem(id==='original'?legacyKey:`dsh.workbench.personal.${id}`);
 if(!data)throw Error('找不到工作台数据。');
 view.ownerCar='';view.ownerQuery='';workspaceId=id;state=normalize(JSON.parse(data),id==='original');localStorage.setItem('dsh.workbench.active',id);
 navigate('today');render();
}
function workspaceEditor(create){
 form(create?'创建个人工作台':'工作台设置',[['title','工作台名称',create?'':state.settings.title],['unit','项目称呼',create?'项目':state.settings.unit],...(create?[['layout','起始布局','blank','select',[['blank','通用工作清单'],['current','复用当前分类与流程（空数据）'],['cockpit','座舱分类（空数据）']]]]:[])],f=>{
 const title=f.title.trim(),unit=f.unit.trim();if(!title||!unit)throw Error('名称不能为空。');
 const entries=directory();
 if(create){
 const id=crypto.randomUUID(),data=fresh(title,unit);if(f.layout==='cockpit')data.settings.categories=defaultCategories();
 if(f.layout==='current')data.settings.categories=structuredClone(state.settings.categories);
 localStorage.setItem(`dsh.workbench.personal.${id}`,JSON.stringify(data));
 entries.push({id,title});localStorage.setItem(directoryKey,JSON.stringify(entries));switchWorkspace(id);navigate('settings');
 }else{
 Object.assign(state.settings,{title,unit});const entry=entries.find(x=>x.id===workspaceId);
 if(entry){entry.title=title;localStorage.setItem(directoryKey,JSON.stringify(entries))}
 }
 });
}
function chooseWorkspace(){
 const dialog=$('editor');form('切换工作台',[],()=>{});
 const entries=[{id:'original',title:workspaceId==='original'?state.settings.title:(JSON.parse(localStorage.getItem(legacyKey)||'{}').settings?.title||'原工作台')},...directory()];
 $('fields').innerHTML=entries.map(w=>btn(w.title+(workspaceId===w.id?'　✓':''),'switch-workspace',w.id,'row')).join('')+btn('＋ 新建个人工作台','switch-create','','primary');
 dialog.querySelector('footer').hidden=true;
}
function categoryEditor(id){
 const cat=state.settings.categories.find(c=>c.id===id);
 form(cat?'修改工作分类':'新增工作分类',[['title','分类名称',cat?.title||''],['group','侧栏分组（留空作为一级入口）',cat?.group||'','optional'],...(!cat?[['flow','工作流程','work','select',flowChoices]]:[])],f=>{
 const title=f.title.trim(),group=f.group.trim();if(!title||state.settings.categories.some(c=>c.id!==id&&c.title===title))throw Error('请使用唯一且非空的分类名称。');
 const options={projectTree:$('feature-tree').checked,milestones:$('feature-gantt').checked};
 if(cat)Object.assign(cat,{title,group,features:options});else state.settings.categories.push({id:crypto.randomUUID(),title,group,flow:f.flow,features:options});
 });
 const current=cat?features(cat.id):{projectTree:false,milestones:false};
 $('fields').insertAdjacentHTML('beforeend',`<fieldset class="features"><legend>分类功能</legend><label><input id="feature-tree" type="checkbox" ${current.projectTree?'checked':''}>侧栏项目清单与管理</label><label><input id="feature-gantt" type="checkbox" ${current.milestones?'checked':''}>节点甘特图</label></fieldset>`);
 const flow=$('editor').querySelector('[name=flow]');if(flow)flow.onchange=()=>{$('feature-gantt').checked=flow.value==='vehicle'};
}
function itemEditor(item){
 const category=item?.type||state.settings.categories.find(c=>c.id===view.page)?.id||choices()[0][0];
 const fields=[['title','事项名称',item?.title||''],['type','工作分类',category,'select',choices()],['car',state.settings.unit,item?.car||((view.car==='*'||!item&&view.page==='today')?'':view.car)],['domain','负责领域',item?.domain??roles()[0]?.domain??'','optional'],['description','工作描述',item?.description,'textarea'],['status','状态',item?.status||statuses(category)[0],'select',statuses(category).map(s=>[s,s])],['follow','跟进日期',item?.follow,'optional-date'],['owner','今日可见性',item?.mine?'yes':'role','select',[['role','按我的职责判断'],['yes','我直接负责']]]];
 if(!item){fields.at(-1)[2]='yes';if(view.page==='today'||!pageItems().length&&!roles().length)fields[2][2]='';}
 form(item?'编辑事项':'新建事项',fields,f=>{
 const title=f.title.trim(),car=f.car.trim();
 if(!title||!car||car==='*')throw Error('请填写事项名称和有效的项目名称。');
 const obj=item||{id:crypto.randomUUID(),files:[],sources:[],related:[]};
 if(item)obj.sources.push({date:isoDate(),channel:'手动',title:'编辑事项',body:`${item.title}（${item.status}） → ${title}（${f.status}）`});
 Object.assign(obj,{title,car,type:f.type,domain:f.domain.trim(),description:f.description,status:f.status,follow:f.follow,mine:f.owner==='yes'});
 if(!item)state.items.push(obj);
 if(view.page!=='today'){navigate(obj.type);view.car=car}
 view.selected=obj.id;view.detail='详情';
 });
 const editor=$('editor');
 const extra=document.createElement('details');extra.className='more-fields';
 extra.innerHTML='<summary>更多设置 · 分类、状态与跟进</summary>';
 const labels=[...editor.querySelectorAll('#fields > label')];
 editor.querySelector('#fields').insertBefore(extra,editor.querySelector('#validation'));
 for(const label of labels){if(!['title','car'].includes(label.querySelector('[name]').name))extra.append(label)}
 if(item)extra.open=true;
 editor.querySelector('[name=type]').onchange=e=>{
 editor.querySelector('[name=status]').innerHTML=statuses(e.target.value).map(s=>`<option>${esc(s)}</option>`).join('');
 };
}
const csvHeaders=['事项编号','事项名称','分类','项目','领域','状态','跟进日期','工作描述','我直接负责','工作流程'];
function csvRows(text){
 const rows=[];let row=[],field='',quoted=false,closed=false;
 text=text.replace(/^\uFEFF/,'');
 for(let i=0;i<text.length;i++){
 const ch=text[i];if(quoted){if(ch==='"'){if(text[i+1]==='"'){field+='"';i++}else {quoted=false;closed=true}}else field+=ch;continue}
 if(ch==='"'&&!field&&!closed){quoted=true;continue}
 if(ch===','){row.push(field);field='';closed=false;continue}
 if(ch==='\r'||ch==='\n'){if(ch==='\r'&&text[i+1]==='\n')i++;row.push(field);if(row.some(v=>v.trim()))rows.push(row);row=[];field='';closed=false;continue}
 if(ch==='"'||closed)throw Error('CSV 引号格式错误。');field+=ch;
 }
 if(quoted)throw Error('CSV 引号没有闭合。');row.push(field);if(row.some(v=>v.trim()))rows.push(row);return rows;
}
function writeCsv(template){
 const data=template?[['','示例事项',choices()[0][1],'示例项目','','','','请替换为自己的内容','是',flowTitles[flowId(choices()[0][0])]]]:state.items.map(x=>[x.id,x.title,workLabel(x.type),x.car,x.domain,x.status,x.follow,x.description,x.mine?'是':'否',flowTitles[flowId(x.type)]]);
 downloadCsv([csvHeaders,...data],template?'工作事项模板.csv':'工作事项.csv');
}
function downloadCsv(rows,filename){
 const protect=v=>{const s=String(v??'');return `"${(/^[=+\-@\t\r']/.test(s)?"'":'')+s.replaceAll('"','""')}"`};
 const text=rows.map(r=>r.map(protect).join(',')).join('\r\n');
 const a=document.createElement('a'),url=URL.createObjectURL(new Blob(['\uFEFF'+text],{type:'text/csv;charset=utf-8'}));a.href=url;a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function importPlan(content){
 const [headers,...rows]=csvRows(content);
 if(!headers||!rows.length)throw Error('文件没有事项记录。');
 if(new Set(headers).size!==headers.length||!['事项名称','项目','分类'].every(h=>headers.includes(h)))throw Error('必需列：事项名称、项目、分类。请参照模板。');
 const categories=[...state.settings.categories],ids=new Set(),updates=[],adds=[];
 const fieldAt=(row,h)=>{const i=headers.indexOf(h);return i<0?undefined:row[i]?.replace(/^'(?=[=+\-@\t\r'])/,'')};
 const incoming=new Map();
 rows.forEach((row,index)=>{
 const fail=msg=>{throw Error(`第 ${index+2} 行：${msg}`)};
 if(row.length!==headers.length)fail('列数不一致。');
 const label=fieldAt(row,'分类')?.trim();if(!label)fail('分类不能为空。');
 if(!incoming.has(label))incoming.set(label,{flows:new Set(),states:new Set()});
 const info=incoming.get(label),flow=fieldAt(row,'工作流程')?.trim(),status=fieldAt(row,'状态')?.trim();
 if(status)info.states.add(status);
 if(flow){
 const key=Object.keys(flowTitles).find(k=>k===flow||flowTitles[k]===flow);
 if(!key)fail('未知工作流程：'+flow);
 info.flows.add(key);
 }
 });
 for(const [label,info] of incoming){
 if(info.flows.size>1)throw Error(label+' 出现多个不同的工作流程。');
 const explicit=[...info.flows][0],existing=categories.find(c=>c.title===label);
 if(existing){
 if(explicit&&explicit!==flowId(existing.id))throw Error(label+' 的流程与当前工作台不同，请更改分类名称或核对工作流程列。');
 continue;
 }
 const inferred=Object.keys(flowTitles).find(k=>[...info.states].every(value=>flowStates(k).includes(value)));
 const flow=explicit||inferred;
 if(!flow)throw Error(label+' 的状态无法归入同一流程，请核对状态列。');
 categories.push({id:crypto.randomUUID(),title:label,group:'',flow});
 }
 rows.forEach((row,index)=>{
 const fail=msg=>{throw Error(`第 ${index+2} 行：${msg}`)};
 const field=h=>fieldAt(row,h);
 const title=field('事项名称')?.trim(),car=field('项目')?.trim(),label=field('分类')?.trim();
 if(!title||!car||!label||car==='*')fail('名称、项目或分类无效。');
 const category=categories.find(c=>c.title===label);
 const permitted=flowStates(category.flow||flowId(category.id));
 const id=field('事项编号')?.trim()||crypto.randomUUID();
 if(ids.has(id)||state.nodes.some(n=>n.id===id))fail('事项编号重复或与节点冲突。');ids.add(id);
 const old=state.items.find(x=>x.id===id);
 const status=field('状态')?.trim()||(old?.type===category.id?old.status:permitted[0]);
 if(!permitted.includes(status))fail('该分类不支持此状态：'+status);
 const follow=field('跟进日期')??old?.follow??'';
 if(follow&&(!/^\d{4}-\d{2}-\d{2}$/.test(follow)||isNaN(Date.parse(follow))||new Date(follow).toISOString().slice(0,10)!==follow))fail('日期须为有效的 YYYY-MM-DD。');
 const owner=field('我直接负责');if(owner&&!['是','否'].includes(owner))fail('我直接负责填写是或否。');
 const obj={...(old||{sources:[],files:[],related:[]}),id,title,car,type:category.id,status,follow,description:field('工作描述')??old?.description??'',domain:field('领域')??old?.domain??'',mine:owner?owner==='是':old?.mine??true};
 (old?updates:adds).push(obj);
 });
 return {categories,updates,adds};
}
async function selectCsv(){
 const input=document.createElement('input');input.type='file';input.accept='.csv,text/csv';
 input.onchange=async()=>{const file=input.files[0];if(!file)return;const initialWorkspace=workspaceId,baseline=localStorage.getItem(workspaceKey());
 try{const plan=importPlan(new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer()));
 if(initialWorkspace!==workspaceId)throw Error('工作台已切换，请重新导入。');
 const newCats=plan.categories.slice(state.settings.categories.length);
 form('确认导入事项',[],()=>{
 if(initialWorkspace!==workspaceId||localStorage.getItem(workspaceKey())!==baseline)throw Error('工作台已变化，请重新预览。');
 const update=new Map(plan.updates.map(x=>[x.id,x]));
 const next={...state,settings:{...state.settings,categories:plan.categories},items:[...state.items.map(x=>update.get(x.id)||x),...plan.adds]};
 localStorage.setItem(workspaceKey(),JSON.stringify(next));state=next;
 });
 $('fields').insertAdjacentHTML('afterbegin',`<p>${esc(file.name)} · 新增 ${plan.adds.length} 项，更新 ${plan.updates.length} 项。</p>${newCats.length?`<p>新增分类：${newCats.map(c=>esc(c.title)+'（'+esc(flowTitles[c.flow])+ '）').join('、')}</p>`:''}<ul>${[...plan.adds,...plan.updates].slice(0,5).map(x=>`<li>${esc(x.car)} · ${esc(x.title)}</li>`).join('')}</ul>`);
 }catch(err){notify(err.message)}};
 input.click();
}

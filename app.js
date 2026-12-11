let state=normalize(JSON.parse(localStorage.getItem(workspaceKey())||'null')||makeDemo(),workspaceId==='original');
function save(){
 try{localStorage.setItem(workspaceKey(),JSON.stringify(state))}
 catch(err){const stored=localStorage.getItem(workspaceKey());if(stored)state=normalize(JSON.parse(stored),workspaceId==='original');throw Error('保存失败，请检查浏览器存储空间。')}
}
if(!localStorage.getItem(workspaceKey()))save();
const collapsedGroups=new Set();
const view={page:'today',car:'A',tab:'概览',detail:'详情',selected:'',windowOpen:true};
const narrowPane=matchMedia('(max-width:760px)');
let peek=null;
function openPeek(id) {
 if(narrowPane.matches) {
  const rows=[...document.querySelectorAll('.grid [data-act="select"]')];
  peek={id,scroll:document.querySelector('main').scrollTop,order:rows.map(b=>b.dataset.id)};
  document.querySelector('main').scrollTop=0;
 }
 view.selected=id;view.detail='详情';
}
function backToList() {
 const old=peek;if(!old)return;
 peek=null;render();
 const rows=[...document.querySelectorAll('.grid [data-act="select"]')];
 const index=old.order.indexOf(old.id);
 const target=rows.find(r=>r.dataset.id===old.id)||rows[Math.min(Math.max(index,0),rows.length-1)];
 document.querySelector('main').scrollTop=old.scroll;
 if(target){view.selected=target.dataset.id;render();const current=[...document.querySelectorAll('.grid [data-act="select"]')].find(b=>b.dataset.id===view.selected);current.focus({preventScroll:true});current.scrollIntoView({block:'nearest'});}
}
const $=id=>document.getElementById(id);
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const btn=(text,action,id='',cls='')=>`<button type="button" class="${cls}" data-act="${action}" data-id="${esc(id)}">${esc(text)}</button>`;
const tag=text=>`<span class="tag ${['已关闭','已完成','已回填 TB'].includes(text)?'done':['待回邮','等待反馈','已派工'].includes(text)?'wait':'action'}">${esc(text)}</span>`;
const empty=text=>`<p class="empty">${esc(text)}</p>`;
const tabs=(list,current,action)=>`<div class="tabs">${list.map(t=>btn(t,action,t,t===current?'active':'')).join('')}</div>`;
const all=()=>[...state.items,...state.nodes];
const selected=()=>all().find(x=>x.id===view.selected);
const projectKey=()=>`${view.page}:${view.car}`;
const roles=()=>state.roles.filter(r=>r.type===view.page && (view.car==='*'||r.car===view.car));
function responsible(item){return item.mine||state.roles.some(r=>r.car===item.car&&r.type===item.type&&(workflow(item.type)!=='test'||!r.domain||r.domain==='全领域'||r.domain===item.domain))}
function needsAction(x){return ['待确认关闭','待我确认','待我派工','待处理','需复测'].includes(x.status)}
const nextAction=x=>({'待确认关闭':'核对回复，确认是否关闭','待我派工':'前往测试平台派工','待我确认':'核对信息并确认','待处理':'处理这项工作','需复测':'确认复测安排','等待反馈':'跟进反馈','待回邮':'跟进回邮'}[x.status]||'');
const due=x=>x.follow&&x.follow<=isoDate()&&!['已关闭','已完成','已回填 TB'].includes(x.status);
function pageItems(){return state.items.filter(x=>{
 // 「今日」里可以按车型屏蔽：被屏蔽的车型不出现在任何事项列表
 if((state.settings.hiddenCars||[]).includes(x.car))return false;
 if(view.page==='today') return responsible(x)&&(needsAction(x)||due(x));
 if(view.car!=='*'&&x.car!==view.car)return false;

 return x.type===view.page;
})}
// 屏蔽车型：按车型逐个切换显示/屏蔽，保存在工作台设置里
function hideCarsDialog(){
 const cars=[...new Set([...state.items.map(x=>x.car),...state.settings.hiddenCars||[]].filter(Boolean))].sort((a,b)=>a.localeCompare(b,'zh-CN'));
 if(!cars.length)throw Error('还没有可屏蔽的车型');
 const hidden=new Set(state.settings.hiddenCars||[]);
 form('屏蔽车型',cars.map(c=>['car:'+c,c,hidden.has(c)?'1':'0','select',[['0','显示'],['1','屏蔽']]]),f=>{
  state.settings.hiddenCars=cars.filter(c=>f['car:'+c]==='1');
 });
}
function row(x){return `<button class="row ${view.selected===x.id?'selected':''}" data-act="select" data-id="${esc(x.id)}"><span><strong>${esc(x.title)}</strong><small>${esc(state.settings.unit)} ${esc(x.car)} · ${esc(workLabel(x.type))}${view.page==='today'&&nextAction(x)?' · '+esc(nextAction(x)):x.domain?' · '+esc(x.domain):''}</small></span>${tag(x.status)}</button>`}
function sources(obj,project=false){return (obj.sources||[]).map((s,i)=>`<details class="source" ${project?'data-note="'+i+'"':''}><summary><small>${esc(s.date)}</small>　${tag(s.channel)}　${esc(s.title)}</summary><p>${esc(s.body)}</p>${sourceLink(s)} ${btn('编辑记录',project?'edit-note':'edit-source',String(i))}${project?evidence(s,true):''}</details>`).join('')||empty('尚无来源记录')}
function files(list,upload=true){return [...(list||[])].sort((a,b)=>(a.purpose||'').localeCompare(b.purpose||'','zh-CN')).map(f=>`<div class="file">${icon('file')}${esc(f.name)} ${f.purpose?tag(f.purpose):''} <small>${f.kind==='local'?'本地原件':'已有副本'}</small> ${btn(f.kind==='local'?'查看原件':'下载',f.kind==='local'?'original':'file',f.id||f.name)}${f.kind==='local'?btn('整理','file-meta',f.id)+btn('解除关联','unlink',f.id):''}</div>`).join('')+(upload?`<div class="drag" data-drop>拖入本地原件，或 ${btn('关联本地文件','upload')}</div>`:'')}
function projectFileList(){const own=state.projectFiles[projectKey()]||[];const children=[...pageItems(),...(features(view.page).milestones?state.nodes.filter(x=>x.car===view.car&&(x.group||'vehicle')===view.page):[])];return [...own,...children.flatMap(x=>x.files||[])];}
function detail(x){
 if(!x)return `<section class="card">${empty('选择一个事项查看详情')}</section>`;
 const node=x.type==='node';
 let body='';
 if(view.detail==='文件')body=files(x.files);
 else {
 body=evidence(x)+`<h3>${node?'节点说明':'工作描述'}</h3><p>${esc(x.description)}</p>`;
 body+=ownerButton(x.car,node?(x.group||'vehicle'):x.type,x.domain||'');
 if(!node)body+=`<div class="item-tools">${btn('编辑事项','edit-item',x.id)}${btn('TB 自动填写','tb-create',x.id)}${(x.sources||[]).filter(s=>s.url).slice(0,3).map(s=>`<a class="original-link" href="${esc(webLink(s.url))}" target="_blank" rel="noopener noreferrer">${esc(s.channel)} 原文 ↗</a>${(()=>{const alt=s.urlAlt||(/\/tasks\/view\/[^/]+\/task\//.test(s.url)?s.url.replace(/\/tasks\/view\/[^/]+\/task\//,'/task/'):'');return alt?`<a class="original-link" href="${esc(webLink(alt))}" target="_blank" rel="noopener noreferrer">直连 ↗</a>`:''})()}`).join('')}</div>`;

 if(node)body+=`<div class="summary">计划 ${esc(x.start)} 至 ${esc(x.end)}<br>实际 ${esc(x.actual||'待开始')}　${esc(x.finished||'')}<br>里程碑　${x.milestone?'是':'否'}</div>${btn('编辑节点','edit-node')}`;
 if(x.related?.length)body+=`<h3>关联需求</h3>${x.related.map(id=>state.items.find(y=>y.id===id)).filter(Boolean).map(y=>btn(y.title,'related',y.id)).join('')}`;
 body+=`<h3>来源记录</h3>${sources(x)}${btn('补充记录','source')}<h3>关联文件</h3>${files(x.files,false)||empty('尚无文件')}`;
 if(!node) {
 const actions={'待我派工':'标记已派工','已派工':'模拟 TB 回填','待确认关闭':'确认关闭','待回邮':'添加模拟回邮','待我确认':'标记已完成','待处理':'标记已完成','需复测':'安排复测'};
 body=`<div class="next-action"><span><small>下一步</small><strong>${esc(nextAction(x)||x.status)}</strong></span><div class="toolbar">${actions[x.status]?btn(actions[x.status],'advance','','primary'):''}${!['已关闭','已完成','已回填 TB'].includes(x.status)?btn(x.follow?'跟进 '+x.follow:'设置跟进日','follow'):''}</div></div>`+body;
 }}
 return `<section class="card"><div class="heading"><h2>${esc(x.title)}</h2><div class="toolbar">${tag(x.status||'项目节点')}${features(x.type).projectTree||node?`<details class="record-menu"><summary aria-label="更多操作" title="更多操作">···</summary>${btn(node?'删除节点':'删除事项','remove-record',x.id,'quiet')}</details>`:''}</div></div>${tabs(['详情','文件'],view.detail,'detail')}${body}</section>`;
}
function gantt(nodes){
 if(!nodes.length)return empty('尚无节点，可添加计划节点。');
 const points=nodes.flatMap(n=>[n.start,n.end,n.actual,n.finished]).filter(Boolean).sort();
 const first=Date.parse(points[0]),last=Date.parse(points.at(-1)),day=86400000,days=(last-first)/day+1;
 const pos=v=>100*(Date.parse(v)-first)/day/days;
 const width=(a,b)=>Math.max(0,Math.min(100-pos(a),pos(b)-pos(a)+100/days));
 const today=isoDate();const now=pos(today);
 const bar=(a,b,cls)=>`<i class="bar ${cls}" style="left:${pos(a)}%;width:${width(a,b)}%"></i>`;
 return `<div class="chart"><div class="gline"><small>项目节点</small><div class="dates"><span>${points[0]}</span><span>${points.at(-1)}</span></div></div>${nodes.map(n=>`<div class="gline">${btn(n.title,'select',n.id,view.selected===n.id?'selected':'')}<div class="track" style="--cell:${100/days}%">${n.milestone?`<b class="diamond" style="left:${pos(n.end)}%">◆</b>`:bar(n.start,n.end,'')}${n.actual?bar(n.actual,n.finished||today,n.finished?'done':'actual'):''}${now>=0&&now<100?`<i class="todayline" style="left:${now}%"></i>`:''}</div></div>`).join('')}</div><p class="legend">灰 · 计划　紫 · 实际　绿 · 完成　◆ 里程碑　橙线 · 今日</p>`;
}
function render(){
 const p=view.page;
 const categories=state.settings.categories;
 const groupsByTitle=new Map();
 for(const c of categories){const key=c.group||c.id;if(!groupsByTitle.has(key))groupsByTitle.set(key,[]);groupsByTitle.get(key).push(c)}
 const categoryButton=c=>navEntry(c.title,'nav',c.id,(c.group?'sub ':'')+(p===c.id?'on':''),c.id)+(features(c.id).projectTree?carList(c.id).map(car=>btn(car,'fleet-nav',JSON.stringify([c.id,car]),'nav fleet '+(p===c.id&&view.car===car?'on':''))).join(''):'');
 const navRows=[...groupsByTitle.values()].map(list=>{
 const group=list[0].group;
 return group?navEntry(group,'toggle-group',group,'','group',icon('down'))+(collapsedGroups.has(group)?'':list.map(categoryButton).join('')):list.map(categoryButton).join('');
 }).join('');
 $('nav').innerHTML=`<button class="brand" title="切换或新建工作台" data-act="workspaces" data-id=""><span class="logo">W</span><span>${esc(state.settings.title)}</span></button>`+
 navEntry('今日','nav','today',p==='today'?'on':'','today')+navRows+
 `<div class="bottom">${navEntry('自动化任务','nav','automation',p==='automation'?'on':'','work')}${navEntry('负责人','nav','owners',p==='owners'?'on':'','roles')}${navEntry('我的职责','nav','roles',p==='roles'?'on':'','roles')}${navEntry('工作台设置','nav','settings',p==='settings'?'on':'','settings')}</div>`;
 const category=categories.find(c=>c.id===p);
 $('crumb').textContent=p==='settings'?'工作台设置':(category?.group?category.group+' / ':'')+workLabel(p);
 document.querySelector('.demo').textContent=state.settings.title;
 if(p==='automation'){$('crumb').textContent='自动化任务';$('content').innerHTML=automationPage();return;}
 if(p==='owners'){$('crumb').textContent='负责人';$('content').innerHTML=ownersPage();return;}
 if(p==='settings'){$('content').innerHTML=configuration();return;}
 if(p==='roles'){
 $('content').innerHTML=`<div class="heading"><h1>我的职责</h1>${btn('添加职责','role','','primary')}</div>${state.roles.map(r=>`<section class="role"><strong>${esc(state.settings.unit)} ${esc(r.car)} · ${esc(workLabel(r.type))}</strong>${tag(r.domain||'全领域')}<p>${esc(r.description)}</p>${btn('编辑','role',r.id)}</section>`).join('')}`;return;
 }
 const isToday=p==='today';
 const cars=carList(p);
 if(!isToday&&view.car!=='*'&&!cars.includes(view.car))view.car=cars[0]||'';
 const items=pageItems(),nodes=state.nodes.filter(x=>x.car===view.car&&(x.group||'vehicle')===p);
 const groups=isToday?[['待我处理',items.filter(needsAction)],['到点跟进',items.filter(x=>!needsAction(x)&&due(x))]]:[['工作事项',items]];
 const selectable=view.tab==='节点计划'?nodes:items;
 if(peek && !selectable.some(x=>x.id===peek.id)){backToList();return;}
 if(!selectable.some(x=>x.id===view.selected)){view.selected=selectable[0]?.id||'';view.detail='详情';}
 if(peek && narrowPane.matches){
  $('content').innerHTML='<div class="peek">'+btn('‹ '+(isToday?'今日':view.tab==='节点计划'?'节点计划':workLabel(p)),'back-list','','back-list')+detail(selected())+'</div>';
  return;
 }
 const carSelect=isToday?'':`<select aria-label="${esc(state.settings.unit)}" id="car">${(p==='scene'?['*',...cars]:cars).map(c=>`<option value="${esc(c)}" ${c===view.car?'selected':''}>${c==='*'?'全部项目':esc(state.settings.unit)+' '+esc(c)}</option>`).join('')}</select>`;
 const menu=features(p).projectTree?`<details class="fleet-menu"><summary>${esc(state.settings.unit)}管理</summary><div>${btn('新增'+state.settings.unit,'fleet-add')}${view.car&&view.car!=='*'?btn('编辑'+state.settings.unit,'fleet-edit')+btn('删除'+state.settings.unit,'fleet-remove'):''}</div></details>`:'';
 let html=`<div class="heading"><h1>${esc(workLabel(p))}</h1><div class="toolbar">${isToday?tag(isoDate())+btn('屏蔽车型','hide-cars')+btn('同步来源','sync-sources')+btn('新建事项','new-item','','primary'):carSelect}${!isToday&&view.tab!=='文件'?btn(view.tab==='节点计划'?'添加节点':'新建事项',view.tab==='节点计划'?'new-node':'new-item'):''}${menu}</div></div>`;
 if(isToday&&(state.settings.hiddenCars||[]).length)html+=`<div class="note"><span>已屏蔽：${esc(state.settings.hiddenCars.join('、'))}</span>${btn('恢复显示','hide-cars')}</div>`;
 if(isToday&&!state.items.length)html+=`<div class="note"><span>从第一项工作开始，也可导入现有事项。</span>${btn('导入 CSV','import')}</div>`;
 if(!isToday){
 html+=view.car&&view.car!=='*'&&(!selected()||state.owners.some(r=>r.car===view.car&&r.type===p))?`<div class="project-owner">${ownerButton(view.car,p)}</div>`:'';
 html+=tabs(features(p).milestones?['概览','节点计划','文件']:['概览','文件'],view.tab,'tab');
 html+=`<div class="note"><span><b>工作说明　</b>${esc(roles().map(r=>r.description).filter((s,i,a)=>a.indexOf(s)===i).join('；')||'尚未配置该项职责')}</span>${btn('编辑职责','role',roles()[0]?.id||'')}</div>`;
 }
 if(view.tab==='文件'){html+=`<section class="card"><h2>项目文件</h2>${files(projectFileList())}</section>`;}
 else{
 let listing='';
 if(view.tab==='节点计划')listing=gantt(nodes);
 else{
 if(features(p).milestones){
 const live=nodes.find(n=>n.actual&&!n.finished)||nodes.find(n=>!n.finished);
 listing+=`<div class="summary">当前节点　<b>${esc(live?.title||'暂无进行中节点')}</b><br>${esc(live?.description||'')}<br>${btn('查看节点计划','tab','节点计划')}</div>`;
 }
 listing+=groups.map(([title,rows])=>`<h2>${title} <small>${rows.length}</small></h2>${rows.map(row).join('')||empty('暂无事项')}`).join('');
 if(!isToday){listing+=`<h3>工作进展</h3>${sources({sources:state.projectNotes[projectKey()]},true)}${btn('补充进展','project-note')}`;}
 }
 html+=`<div class="grid ${view.tab==='节点计划'?'schedule-grid':''}"><section class="card">${listing}</section>${detail(selected())}</div>`;
 }
 $('content').innerHTML=html;
}
function notify(message){$('toast').textContent=message;$('toast').style.display='block';clearTimeout(notify.timer);notify.timer=setTimeout(()=>$('toast').style.display='none',3000)}
function form(title,fields,submit){
 const dlg=$('editor');dlg.querySelector('[value=ok]').textContent='保存';dlg.querySelector('footer').hidden=false;$('dlg-title').textContent=title;
 $('fields').innerHTML=fields.map(([key,label,value='',type='text',choices])=>`<label>${esc(label)}${type==='select'?`<select name="${key}">${choices.map(([v,s])=>`<option value="${esc(v)}" ${v===value?'selected':''}>${esc(s)}</option>`).join('')}</select>`:type==='textarea'?`<textarea name="${key}">${esc(value)}</textarea>`:`<input name="${key}" type="${type==='optional-date'?'date':type==='optional'?'text':type}" value="${esc(value)}" ${type==='text'||type==='date'?'required':''}>`}</label>`).join('')+'<small id="validation"></small>';
 dlg.querySelector('form').onsubmit=e=>{e.preventDefault();if(e.submitter?.value==='cancel'){dlg.close();return;}
 try{submit(Object.fromEntries(new FormData(e.target)));save();dlg.close();render()}catch(err){$('validation').textContent=err.message}};
 dlg.showModal();
}
function editNode(n){form(n?'编辑节点':'添加节点',[
 ['title','节点名称',n?.title],['car',state.settings.unit,n?.car||view.car],['start','计划开始',n?.start||isoDate(),'date'],['end','计划完成',n?.end||isoDate(1),'date'],
 ['actual','实际开始',n?.actual,'optional-date'],['finished','实际完成',n?.finished,'optional-date'],
 ['kind','类型',n?.milestone?'mile':'stage','select',[['stage','阶段'],['mile','里程碑']]],
 ['description','完成条件与当前卡点',n?.description,'textarea']],f=>{
 if(f.end<f.start||(f.finished&&(!f.actual||f.finished<f.actual)))throw Error('请检查计划日期和实际起止日期。');
 const obj=n||{id:crypto.randomUUID(),car:view.car,group:view.page,type:'node',files:[],sources:[],related:[]};
 if(!f.car.trim()||f.car.trim()==='*')throw Error('请填写有效的项目名称。');
 Object.assign(obj,f,{car:f.car.trim(),milestone:f.kind==='mile'});view.car=obj.car;if(!n)state.nodes.push(obj);
 obj.sources.push({date:isoDate(),channel:'手动',title:'更新节点安排',body:`${f.start} 至 ${f.end}。${f.description}`});view.selected=obj.id;
 })}
function editRole(id){const r=state.roles.find(x=>x.id===id);form('工作职责',[
 ['car',state.settings.unit,r?.car||(view.car==='*'?'':view.car)],['type','工作类别',r?.type||(choices().some(([id])=>id===view.page)?view.page:choices()[0][0]),'select',choices()],['domain','负责领域',r?.domain||'全领域'],['description','职责说明与完成条件',r?.description,'textarea']],f=>{
 if(!f.car.trim()||!f.domain.trim())throw Error('请填写'+state.settings.unit+'和领域。');
 if(r)Object.assign(r,f);else state.roles.push({...f,id:crypto.randomUUID()});
 })}
function transition(x){
 const add=(status,channel,title,body)=>{
  const source={date:isoDate(),channel,title,body};
  x.status=status;x.sources.push(source);x.follow='';
  if(channel==='TB')attachQuote(x,source,'回填结果');
 };
 if(x.status==='已派工'){form('模拟测试平台回填',[['result','本轮结论','通过','select',[['通过','通过'],['需复测','需复测']]],['body','结果说明','','textarea']],f=>add(f.result==='通过'?'已回填 TB':'需复测','TB','模拟回填：'+f.result,[f.result,f.body.trim()].filter(Boolean).join(' · ')));return}
 if(x.status==='待回邮'){form('模拟委托公司回邮',[['kind','回复类型','result','select',[['result','提交处理结果'],['ack','仅确认受理']]],['body','回邮内容','','textarea']],f=>{
 if(!f.body.trim())throw Error('请填写回复内容。');const reply={channel:'邮件',title:f.kind==='result'?'收到处理结果':'委托公司确认受理',body:f.body,date:isoDate()};x.sources.push(reply);
 if(f.kind==='result'){attachQuote(x,reply,'交付说明');x.status='待确认关闭';}
 });return}
 const to={'待确认关闭':'已关闭','待我确认':'已完成','待处理':'已完成','待我派工':'已派工','需复测':'待我派工'}[x.status];
 if(to){add(to,'手动',to,to==='已关闭'?'已核对回复和需求，确认关闭。':'已记录操作。');save();render();notify(to)}
}
const dbPromise=new Promise((resolve,reject)=>{const req=indexedDB.open('cockpit-workbench-files',1);req.onupgradeneeded=()=>req.result.createObjectStore('files');req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error)});
function fileTarget(){return view.tab==='文件'?(state.projectFiles[projectKey()]||=[]):selected()?.files}
async function openFile(id){
 const f=[...all().flatMap(o=>o.files||[]),...Object.values(state.projectFiles).flat()].find(f=>(f.id||f.name)===id);
 if(!f)return;
 const db=await dbPromise;
 const blob=f.id?await new Promise((ok,fail)=>{const r=db.transaction('files').objectStore('files').get(f.id);r.onsuccess=()=>ok(r.result);r.onerror=()=>fail(r.error)}):new Blob([f.text],{type:'text/plain;charset=utf-8'});
 if(!blob)throw Error('本地文件副本不可用');
 const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=f.name;a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
}
function navigate(p){peek=null;Object.assign(view,{page:p,manualCar:false,car:p==='scene'?'*':view.car==='*'?'A':view.car,tab:'概览',detail:'详情',selected:''});}
document.addEventListener('click',async e=>{
 const b=e.target.closest('[data-act]');if(!b)return;
 const action=b.dataset.act,id=b.dataset.id,x=selected();
 try{
 switch(action){
 case 'exit':parent.postMessage('cockpit:return',location.origin==='null'?'*':location.origin);return;
 case 'window':view.windowOpen=!view.windowOpen;break;
 case 'nav':navigate(id);break;
 case 'select':openPeek(id);break;
 case 'back-list':backToList();return;
 case 'cite':{
 const note=b.closest('[data-note]');citeSource(note?state.projectNotes[projectKey()][Number(note.dataset.note)]:x);return;}
 case 'unquote':{
 const note=b.closest('[data-note]'),record=note?state.projectNotes[projectKey()][Number(note.dataset.note)]:x;
 record.citations=(record.citations||[]).filter((_,i)=>i!==Number(id));save();break;}
 case 'tab':peek=null;view.tab=id;view.detail='详情';view.selected='';break;
 case 'detail':view.detail=id;break;
 case 'role':editRole(id);return;
 case 'related':{const y=state.items.find(i=>i.id===id);if(y){navigate(y.type);view.car=y.car;openPeek(id)}break}
 case 'source':sourceEditor(x.sources);return;
 case 'edit-source':sourceEditor(x.sources,Number(id));return;
 case 'edit-note':sourceEditor(state.projectNotes[projectKey()],Number(id));return;
 case 'fleet-nav':{const [type,car]=JSON.parse(id);navigate(type);view.car=car;view.manualCar=true;break}
 case 'fleet-add':fleetEditor('add');return;
 case 'fleet-edit':fleetEditor('edit');return;
 case 'fleet-remove':fleetEditor('remove');return;
 case 'remove-record':{
 const record=selected();form(record.type==='node'?'删除节点':'删除事项',[],()=>{
 if(record.type==='node')state.nodes=state.nodes.filter(v=>v.id!==record.id);else state.items=state.items.filter(v=>v.id!==record.id);
 for(const v of all())v.related=(v.related||[]).filter(k=>k!==record.id);view.selected='';
 });$('fields').insertAdjacentHTML('afterbegin',`<p>删除「${esc(record.title)}」及其来源和文件关联。本地原件保留。</p>`);return;
 }
 case 'tb-create':tbEditor(x);return;
 case 'tb-run':{const j=state.tbJobs.find(j=>j.id===id);await runTb(j);if(j&&!j.endpoint)save();break}
 case 'tb-settings':form('TB 写入连接器',[['endpoint','工作电脑连接器 HTTP(S) 地址（留空使用模拟）',state.settings.tbEndpoint||'','optional']],f=>{state.settings.tbEndpoint=webLink(f.endpoint)});return;
 case 'tb-cancel':{const j=state.tbJobs.find(j=>j.id===id);if(j?.status==='待执行')j.status='已取消';save();break}
 case 'relink':{const file=localFile(id);const [handle]=await window.showOpenFilePicker({multiple:false});await replaceOriginal(file,handle);return;}
 case 'file-meta':editFileMeta(localFile(id));return;
 case 'original':await openOriginal(id);return;
 case 'locate-file':await window.showOpenFilePicker({startIn:await idbValue(id)});return;
 case 'close-dialog':$('editor').close();return;
 case 'unlink':{
 const lists=[...all().map(x=>x.files),...Object.values(state.projectFiles)];
 form('解除关联（保留本地原件）',[],()=>{for(const list of lists){const i=list?.findIndex(f=>f.id===id);if(i>=0)list.splice(i,1)}});
 return;
 }
 case 'project-note':sourceEditor(state.projectNotes[projectKey()]||=[]);return;
 case 'new-node':editNode();return;
 case 'edit-node':editNode(x);return;
 case 'follow':form('设置跟进日',[['follow','跟进日期',x.follow||isoDate(1),'date']],f=>x.follow=f.follow);return;
 case 'advance':transition(x);return;
 case 'new-item':itemEditor();return;
 case 'edit-item':itemEditor(x);return;
 case 'toggle-group':if(collapsedGroups.has(id))collapsedGroups.delete(id);else collapsedGroups.add(id);break;
 case 'workspaces':chooseWorkspace();return;
 case 'switch-workspace':e.preventDefault();$('editor').close();switchWorkspace(id);return;
 case 'switch-create':e.preventDefault();$('editor').close();workspaceEditor(true);return;
 case 'workspace-new':workspaceEditor(true);return;
 case 'field-add':$('owner-fields').insertAdjacentHTML('beforeend',fieldRow());$('owner-fields').lastElementChild.querySelector('input').focus();return;
 case 'field-remove':b.closest('.owner-field-row').remove();return;
 case 'owner-new':ownerEditor();return;
 case 'owner-edit':ownerEditor(state.owners.find(r=>r.id===id));return;
 case 'owner-context':ownerContext(id);return;
 case 'owner-remove':{
 const r=state.owners.find(r=>r.id===id);$('editor').close();
 form('确认移除分工',[],()=>{state.owners=state.owners.filter(v=>v.id!==id)});
 $('fields').insertAdjacentHTML('afterbegin',`<p>${esc(r.car)} · ${esc(scopeLabel(r))} · ${esc(r.person)}</p>`);return;
 }
 case 'owners-export':ownersExport();return;
 case 'owners-import':await ownersImport();return;
 case 'workspace-edit':workspaceEditor(false);return;
 case 'category':categoryEditor(id);return;
 case 'sync-sources':await syncSources();return;
 case 'hide-cars':hideCarsDialog();return;
 case 'sync-clear':{
  const synced=state.items.filter(i=>(i.sources||[]).some(s=>s.extId)).length;
  form('清空同步数据',[],()=>{const removed=clearSynced();notify(`已清空 ${removed} 条同步事项`)});
  $('fields').insertAdjacentHTML('afterbegin',`<p>将删除 ${synced} 条由同步生成的事项；手工新建的事项和负责人名单不受影响。</p>`);
  return;
 }
 case 'template':writeCsv(true);return;
 case 'export':writeCsv(false);return;
 case 'import':await selectCsv();return;
 case 'upload':{
 const target=fileTarget();if(!window.showOpenFilePicker)throw Error('请使用本机 Chrome 或 Edge 关联原件。');
 const handles=await window.showOpenFilePicker({multiple:true});await linkOriginals(handles,target);return;
 }
 case 'file':await openFile(id);return;
 default:return;
 }render();
 }catch(err){if(err.name!=='AbortError')notify(err.message)}
});
document.addEventListener('dragover',e=>{if(e.target.closest('[data-drop]'))e.preventDefault()});
document.addEventListener('drop',async e=>{
 if(!e.target.closest('[data-drop]'))return;e.preventDefault();
 try{const zone=e.target.closest('[data-drop]'), replacement=zone.dataset.replaceFile;const target=fileTarget(),pending=[...e.dataTransfer.items].filter(i=>i.kind==='file').map(i=>i.getAsFileSystemHandle?.());
 const handles=(await Promise.all(pending)).filter(h=>h?.kind==='file');if(!handles.length)throw Error('请用「关联本地文件」选择原件。');
 if(replacement){if(handles.length!==1)throw Error('请选择一份替代原件。');await replaceOriginal(localFile(replacement),handles[0]);return}
 await linkOriginals(handles,target)}catch(err){if(err.name!=='AbortError')notify(err.message)}
});
document.addEventListener('change',e=>{if(e.target.id==='owner-car'){view.ownerCar=e.target.value;render();return}if(e.target.id==='workspace-select'){switchWorkspace(e.target.value);return}if(e.target.id==='car'){peek=null;view.car=e.target.value;view.manualCar=true;view.selected='';view.detail='详情';render()}});
document.addEventListener('input',e=>{
 if(e.target.id==='owner-search'){view.ownerQuery=e.target.value;render();const field=$('owner-search');field.focus();field.setSelectionRange(field.value.length,field.value.length);}
});
window.addEventListener('storage',e=>{if(e.key===workspaceKey()&&e.newValue){state=normalize(JSON.parse(e.newValue),workspaceId==='original');if($('editor').open)$('editor').close();render()}});
narrowPane.addEventListener('change',()=>{peek=null;render()});
render();


const navToggle = document.querySelector('#nav-toggle');
function setNavigation(open) {
 document.body.classList.toggle('navigation-open', open);
 navToggle.setAttribute('aria-expanded', String(open));
}
navToggle.onclick = () => setNavigation(!document.body.classList.contains('navigation-open'));
document.querySelector('#nav').addEventListener('click', event => {
 if (event.target.closest('[data-act="nav"],[data-act="fleet-nav"]')) setNavigation(false);
});
document.addEventListener('keydown', event => { if (event.key === 'Escape') setNavigation(false); });

rosterPoll();setInterval(rosterPoll,6500);

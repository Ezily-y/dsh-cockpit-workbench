function cleanCar(v){return String(v||'').trim()}
function scopeKey(r){return JSON.stringify([r.car,r.type||'',r.module||r.domain||'',r.department||'',r.office||''])}
function scopeLabel(r){return [r.module||r.domain||'待补模块',r.department||'待补部门',r.office||'待补科室'].join(' / ')}
function ownerFields(r){return r?.fields||[]}
function ownerDetails(r){
 const fields=ownerFields(r);if(!fields.length)return '';
 return `<details class="owner-extra"><summary>分工说明 · ${fields.length}</summary><dl>${fields.map(f=>`<dt>${esc(f.name)}</dt><dd>${esc(f.value)}</dd>`).join('')}</dl></details>`;
}
function fieldRow(name='',value=''){
 return `<div class="owner-field-row"><input aria-label="字段名称" list="owner-field-names" placeholder="字段名称，如负责范围" value="${esc(name)}"><textarea aria-label="字段内容" placeholder="填写具体内容">${esc(value)}</textarea>${btn('移除','field-remove','','quiet')}</div>`;
}
function readOwnerFields(){
 const fields=[],seen=new Set();
 for(const row of document.querySelectorAll('#owner-fields .owner-field-row')){
 const name=row.querySelector('input').value.trim(),value=row.querySelector('textarea').value.trim();
 if(!name&&!value)continue;
 if(!name||!value)throw Error('请同时填写自定义字段名称与内容，或移除空行。');
 if(seen.has(name))throw Error('同一分工不能有重名字段：'+name);
 fields.push({name,value});seen.add(name);
 }
 return fields;
}
function ownersPage(){
 const allCars=[...new Set([...state.owners,...state.roles,...state.items].map(r=>r.car).filter(Boolean))].sort();
 const car=view.ownerCar||'';
 const query=(view.ownerQuery||'').trim().toLocaleLowerCase();
 const rows=state.owners.filter(r=>(!car||r.car===car)&&[r.car,r.person,r.contact,scopeLabel(r),...ownerFields(r).flatMap(f=>[f.name,f.value])].join(' ').toLocaleLowerCase().includes(query)).sort((a,b)=>a.car.localeCompare(b.car,'zh-CN')||Number(Boolean(a.type))-Number(Boolean(b.type))||scopeLabel(a).localeCompare(scopeLabel(b),'zh-CN'));
 return `<div class="heading"><h1>负责人</h1><div class="toolbar">${btn('导入名单','owners-import')}${btn('导出名单','owners-export')}${btn('新增分工','owner-new','','primary')}</div></div>
 <div class="owner-drop" data-roster-drop>可将 Excel 或 CSV 名单拖到这里</div><div class="owner-filter"><select id="owner-car" aria-label="筛选项目"><option value="">全部${esc(state.settings.unit)}</option>${allCars.map(c=>`<option value="${esc(c)}" ${c===car?'selected':''}>${esc(c)}</option>`).join('')}</select><input type="search" id="owner-search" aria-label="搜索负责人" placeholder="搜索姓名、模块或联系方式" value="${esc(view.ownerQuery||'')}"></div>
 <div class="owner-table"><table><thead><tr><th>${esc(state.settings.unit)}</th><th>业务模块 / 部门 / 科室</th><th>负责人</th><th>联系方式</th><th></th></tr></thead><tbody>${rows.map(r=>`<tr><td>${esc(r.car)}</td><td>${esc(scopeLabel(r))}${ownerDetails(r)}${ownerAudit(r)}</td><td><strong>${esc(r.person)}</strong></td><td>${esc(r.contact||'—')}</td><td>${btn('编辑','owner-edit',r.id)}</td></tr>`).join('')}</tbody></table>${rows.length?'':empty(state.owners.length?'没有匹配的分工':'还没有负责人。请按'+state.settings.unit+'、业务模块、部门和科室登记窗口联系人。')}</div>`;
}
function ownerAudit(r){
 if(!r.importHistory?.length)return '';
 return '<details class="owner-extra"><summary>导入记录</summary>'+r.importHistory.slice().reverse().map(v=>'<p>'+esc(v.file)+' · '+esc(v.sheet)+' · 第 '+v.row+' 行<br>'+esc(new Date(v.time).toLocaleString())+'<br>'+Object.entries(v.diff).map(([k,[a,b]])=>esc(rosterLabel(k))+'：'+esc(a||'—')+' → '+esc(b)).join('<br>')+'</p>').join('')+'</details>';
}
function ownerButton(car,type,domain=''){
 if(!car||car==='*')return '';
 const rows=state.owners.filter(r=>r.car===car&&r.type===type&&(!domain||(r.module||r.domain)===domain));
 return `<details class="window-contacts"><summary>模块 / 科室窗口 · ${rows.length}</summary>${rows.map(r=>`<div>${esc(scopeLabel(r))}　<strong>${esc(r.person)}</strong>　${esc(r.contact||'')}${ownerDetails(r)} ${btn('编辑','owner-edit',r.id)}</div>`).join('')}${btn('添加窗口联系人','owner-context',JSON.stringify([car,type,domain]))}</details>`;
}
function ownerEditor(existing,car='',type='',domain=''){
 const fallback=existing||{};
 const project=fallback.car||car||view.ownerCar||'';
 const module=fallback.type??type,area=fallback.domain??domain;
 form(existing?'编辑负责分工':'新增负责分工',[
 ['car',state.settings.unit,project],['type','所属工作分类',module||choices()[0][0],'select',choices()],
 ['module','业务模块',fallback.module||area],['department','部门',fallback.department||''],['office','科室',fallback.office||''],['person','负责人姓名',fallback.person||''],['contact','联系方式（可选）',fallback.contact||'','optional']
 ],f=>{
 const record={id:existing?.id||crypto.randomUUID(),car:cleanCar(f.car),type:f.type,domain:'',module:f.module.trim(),department:f.department.trim(),office:f.office.trim(),person:f.person.trim(),contact:f.contact.trim(),fields:readOwnerFields()};
 if(!record.car||record.car==='*'||!record.person||!record.module||!record.department||!record.office)throw Error('请填写项目和负责人姓名。');
 if(state.owners.some(r=>r.id!==record.id&&scopeKey(r)===scopeKey(record)))throw Error('该范围已有负责人，请编辑原分工。');
 if(existing)Object.assign(existing,record);else state.owners.push(record);
 });
 const dlg=$('editor');
 const cars=[...new Set([...state.roles,...state.items,...state.owners].map(r=>r.car))];
 dlg.querySelector('[name=car]').setAttribute('list','owner-projects');
 $('fields').insertAdjacentHTML('beforeend',`<datalist id="owner-projects">${cars.map(c=>`<option value="${esc(c)}"></option>`).join('')}</datalist>`);
 const suggestions=[...new Set(['负责范围','交付内容','协作边界',...state.owners.flatMap(r=>ownerFields(r).map(f=>f.name))])];
 $('fields').insertAdjacentHTML('beforeend',`<section id="owner-fields"><div class="heading"><b>自定义字段</b>${btn('＋ 添加字段','field-add')}</div><datalist id="owner-field-names">${suggestions.map(name=>`<option value="${esc(name)}"></option>`).join('')}</datalist>${ownerFields(existing).map(f=>fieldRow(f.name,f.value)).join('')}</section>`);
 if(existing)$('fields').insertAdjacentHTML('beforeend',btn('移除此分工','owner-remove',existing.id,'quiet'));
}
function ownerContext(id){
 const [car,type,domain]=JSON.parse(id);
 ownerEditor(null,car,type,domain);
}
const ownerHeaders=['项目','工作分类','业务模块','部门','科室','负责人','联系方式'];
function ownersExport(){
 const keys=[...new Set(state.owners.flatMap(r=>ownerFields(r).map(f=>f.name)))];
 const rows=[[...ownerHeaders,...keys.map(k=>'自定义：'+k)],...state.owners.map(r=>{
 const values=new Map(ownerFields(r).map(f=>[f.name,f.value]));
 return [r.car,r.type?workLabel(r.type):'',r.module||r.domain||'',r.department||'',r.office||'',r.person,r.contact,...keys.map(k=>values.get(k)||'')];
 })];
 downloadCsv(rows,'负责人名单.csv');
}

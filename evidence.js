function sourceCatalog() {
 const entries = [];
 for (const record of all()) for (const source of record.sources || []) {
  entries.push({source, owner:record, label:record.title});
 }
 for (const [key, notes] of Object.entries(state.projectNotes)) for (const source of notes) {
  entries.push({source, owner:notes, label:key});
 }
 return entries;
}
function attachQuote(record, source, label) {
 if (!source.body) return;
 source.id ||= crypto.randomUUID();
 (record.citations ||= []).push({sourceId:source.id, label, quote:source.body});
}
function attachReceipt(data, job) {
 const record=data.items.find(x=>x.id===job.itemId);
 if(!record || record.sources.some(s=>s.jobId===job.id))return;
 const source={id:crypto.randomUUID(),jobId:job.id,channel:'TB',date:isoDate(),url:job.url,
  title:(job.endpoint?'填写回执':'模拟填写回执')+' · '+job.target,
  body:job.fields.map(f=>f.key+'：'+f.value).join('\n')};
 record.sources.push(source);attachQuote(record,source,'回填结果');
}
function evidence(record, compact=false) {
 const refs = record.citations || [];
 const catalog = refs.length ? sourceCatalog() : [];
 const rows = refs.map((ref,i) => {
  const source = catalog.find(e => e.source.id === ref.sourceId)?.source;
  const text=String(source?.body||''), offset=text.indexOf(ref.quote);
  const excerpt=offset<0?esc(text):esc(text.slice(0,offset))+'<mark>'+esc(ref.quote)+'</mark>'+esc(text.slice(offset+ref.quote.length));
  const context = source ? '<small>'+esc([source.channel,source.date,source.author,source.title].filter(Boolean).join(' · '))+'</small><p>'+excerpt+'</p>'+sourceLink(source) : '<small>原记录已移除，保留引用时的摘录。</small>';
  const changed = source && !String(source.body).includes(ref.quote);
  return '<details class="quote"><summary><small>'+esc(ref.label)+'</small><span>'+esc(ref.quote)+'</span></summary>'+context+(changed?'<p>原记录已修改，请核对摘录。</p>':'')+btn('移除引用','unquote',i)+'</details>';
 }).join('');
 return '<section class="evidence"><div class="heading">'+(compact?'':'<h3>关键依据</h3>')+btn('引用已有来源','cite',record.id||'')+'</div>'+rows+'</section>';
}
function citeSource(record) {
 const catalog = sourceCatalog().filter(e => e.source !== record && e.source.body?.trim());
 catalog.sort((a,b)=>Number(b.owner===record)-Number(a.owner===record));
 if (!catalog.length) {notify('请先补充一条含正文的来源记录');return;}
 form('引用已有来源',[
  ['source','来源记录','0','select',catalog.map((e,i)=>[String(i),e.label+' · '+e.source.channel+' · '+e.source.title])],
  ['label','用于说明','关键依据','select',['关键依据','原始要求','交付说明','验收范围','回填结果'].map(v=>[v,v])],
  ['quote','选取原文中的关键句',catalog[0].source.body,'textarea']
 ], f=>{
  const source=catalog[Number(f.source)].source, quote=f.quote.trim();
  if (!quote || !source.body.includes(quote)) throw Error('摘录须是所选来源正文中的连续原文。');
  const refs=record.citations || [];
  source.id ||= crypto.randomUUID();
  if(refs.some(r=>r.sourceId===source.id && r.quote===quote && r.label===f.label)) throw Error('已引用这段原文。');
  record.citations=[...refs,{sourceId:source.id,label:f.label,quote}];
 });
 const select=$('fields').querySelector('[name=source]'), quote=$('fields').querySelector('[name=quote]');
 select.onchange=()=>{quote.value=catalog[Number(select.value)].source.body};
 const use=document.createElement('button');use.type='button';use.textContent='只引用选中文字';
 use.onclick=()=>{const part=quote.value.slice(quote.selectionStart,quote.selectionEnd);if(part)quote.value=part;else notify('请先在正文中选中要引用的文字')};
 quote.after(use);
}

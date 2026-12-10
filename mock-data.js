const names={vehicle:'车型窗口',scene:'场景引擎',cloud:'车云项目',test:'测试',dev:'开发',today:'今日',roles:'我的职责'};
function isoDate(offset=0) {
  const date=new Date();date.setDate(date.getDate()+offset);
  return [date.getFullYear(),String(date.getMonth()+1).padStart(2,'0'),String(date.getDate()).padStart(2,'0')].join('-');
}
function makeDemo() {
  const roles=[
    ['A','vehicle','项目窗口','跟进座舱联调、验收节点和跨团队卡点。'],
    ['A','cloud','车云窗口','接收需求邮件，跟进委托公司回邮，核对结果并关闭。'],
    ['A','scene','场景数据','跟进场景引擎数据新增、修改及闭环。'],
    ['B','scene','场景数据','跟进本车型场景变更。'],['B','cloud','车云窗口','跟进车型 B 车云需求。'],
    ['B','test','语音交互','接收 TB 指派、在科室平台派工并查看回填结果。'],
    ['A','dev','开发事项','记录本人负责的开发工作。']
  ].map(([car,type,domain,description])=>({id:crypto.randomUUID(),car,type,domain,description}));
  function source(channel,title,body,offset=0) {return {channel,title,body,date:isoDate(offset)};}
  const items=[
    ['cloud-a','cloud','A','项目需求 A','待确认关闭','委托公司已回邮，请核对交付内容是否覆盖原需求。',[
      source('邮件','需求原文','请按附件需求说明补充本车型交付清单，并邮件回复结果。',-4),
      source('钉钉','确认需求范围','本次按会议确认的范围交付。',-2),
      source('会议纪要','明确交付内容','交付清单须覆盖需求说明中的全部条目。',-1),
      source('邮件','收到处理结果','已完成本次需求，请核对结果清单。')]],
    ['window-a','vehicle','A','确认验收范围','待我确认','验收边界尚待确认，请核对最新范围并同步项目组。',[source('TB','联调节点更新','联调阶段的验收范围等待窗口确认。')]],
    ['test-b','test','B','语音唤醒复测','待我派工','TB-218 已指派给我，需在科室测试平台派工。',[source('TB','TB-218 · 指派测试','请对本轮语音唤醒用例安排复测。')]],
    ['test-done','test','B','语音回归测试','已回填 TB','本轮测试平台已回填：通过。',[source('TB','本轮结果已回填','结论：通过。',-1)]],
    ['scene-b','scene','B','新增场景数据','待回邮','确认场景引擎数据新增结果。',[source('邮件','新增需求','请新增本车型场景数据并回邮确认。',-3)]],
    ['cloud-b','cloud','B','项目需求 B','待回邮','已转委托公司处理，按约定日期跟进。',[source('邮件','确认受理','已受理，约定今天反馈。',-2)]]
  ].map(([id,type,car,title,status,description,sources])=>({id,type,car,title,status,description,sources,domain:type==='test'?'语音交互':'',files:[],follow:id==='cloud-b'?isoDate():'',related:[]}));
  items[0].files=[{name:'需求说明.txt',text:'模拟需求说明：补全本车型交付清单。'},{name:'结果清单.txt',text:'模拟结果清单：条目一、条目二已交付。'}];
  const nodes=[['需求确认',-4,-3,-4,-3],['座舱联调',-2,1,-2,null],['测试回归',1,3,null,null],['版本验收',4,4,null,null]].map(([title,a,b,c,d],i)=>({id:'node'+i,type:'node',car:'A',title,start:isoDate(a),end:isoDate(b),actual:c===null?'':isoDate(c),finished:d===null?'':isoDate(d),milestone:i===3,description:i===1?'验收范围待确认。':'按计划完成节点工作。',related:i===1?['window-a']:[],sources:[source('TB','节点计划','项目计划中的节点时间及验收安排。',-4)],files:[]}));
  return {roles,items,nodes,projectFiles:{},projectNotes:{}};
}

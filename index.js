import {spawn} from 'node:child_process';
import {readFile,stat} from 'node:fs/promises';
import {homedir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
const script=fileURLToPath(new URL('./roster.py',import.meta.url));
const bundleFile=fileURLToPath(new URL('./bundle.html',import.meta.url));
const devMarker=fileURLToPath(new URL('./dev-hotreload',import.meta.url));
const sourcesFile=()=>process.env.DSH_COCKPIT_SOURCES||join(homedir(),'.dsh','cockpit-adapters','sources.json');
const localOnly=(req,ctx,peer)=>{
 if(peer)return peer.principal?.kind!=='owner';
 if(typeof ctx.connection.requestRejection!=='function')return true;
 const rejection=ctx.connection.requestRejection(req);
 return rejection===undefined?false:Boolean(rejection);
};
// 只要求请求地址是本机回环地址。
// 跨站页面读不到这里的数据：浏览器不允许跨站带上自定义请求头 X-Cockpit-Sources，
// 会先发 OPTIONS 预检，而本服务不应答预检，请求在浏览器侧就被拦下。
const localHost=req=>{
 const host=req.headers.host;
 if(!host)return false;
 try{return ['localhost','127.0.0.1','[::1]'].includes(new URL('http://'+host).hostname)}catch{return false}
};
function rpc(payload){
 return new Promise((resolve,reject)=>{
  const child=spawn(process.env.DSH_ROSTER_PYTHON||'python',['-X','utf8',script],{windowsHide:true});
  const chunks=[];child.stdout.on('data',c=>chunks.push(c));child.stderr.resume();
  child.on('error',reject);child.stdin.on('error',reject);
  child.on('close',()=>{try{const data=JSON.parse(Buffer.concat(chunks));if(data.error)throw Error(data.error);resolve(data)}catch(err){reject(err)}});
  child.stdin.end(JSON.stringify(payload));
 });
}
export function apply(root){
 root.inject(['tools','fs','workingDirectory'],registerRosterTool);
 root.inject(['webServer','connection'],ctx=>ctx.effect(()=>ctx.webServer.register({
  kind:'exact',auth:'required',path:'/cockpit-workbench/roster',handler:async(req,res,peer)=>{
   const send=(code,value)=>{res.writeHead(code,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(value))};
   try{
    const denied=peer ? peer.principal?.kind!=='owner' : (typeof ctx.connection.requestRejection==='function' ? ctx.connection.requestRejection(req) : true);
    if(denied||req.method!=='POST'||req.headers['x-cockpit-roster']!=='1')return send(403,{error:'需要本机 DSH 会话'});
    const host=req.headers.host, origin=req.headers.origin;
    if(!host||!['localhost','127.0.0.1','[::1]'].includes(new URL('http://'+host).hostname)||!origin||new URL(origin).host!==host)return send(403,{error:'仅允许本机同源工作台'});
    const chunks=[];let bytes=0;
    for await(const c of req){bytes+=c.length;if(bytes>14*1024*1024)return send(413,{error:'文件过大'});chunks.push(c)}
    const input=JSON.parse(Buffer.concat(chunks));
    if(!['parse','poll','answer'].includes(input.op)||(input.op==='parse'&&typeof input.data!=='string'))return send(400,{error:'不支持此操作'});
    send(200,await rpc(input));
   }catch(err){send(400,{error:err.message})}
  }
 })));
  root.inject(['webServer','connection'],ctx=>ctx.effect(()=>ctx.webServer.register({
   kind:'exact',auth:'required',path:'/cockpit-workbench/sources',handler:async(req,res,peer)=>{
    const send=(code,value)=>{res.writeHead(code,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(value))};
    // 三道校验分开报原因：同一条 403 说不清是哪道没过
    if(localOnly(req,ctx,peer))return send(403,{error:'需要本机 DSH 会话身份'});
    if(req.method!=='POST')return send(405,{error:'只支持 POST'});
    if(req.headers['x-cockpit-sources']!=='1')return send(403,{error:'缺少同步请求头 X-Cockpit-Sources'});
    if(!localHost(req))return send(403,{error:`仅允许本机地址访问（Host=${req.headers.host||'无'}）`});
    try{
     const chunks=[];let bytes=0;
     for await(const c of req){bytes+=c.length;if(bytes>1024*1024)return send(413,{error:'请求过大'});chunks.push(c)}
     const input=JSON.parse(Buffer.concat(chunks).toString('utf8')||'{}');
     if(input.op!=='load')return send(400,{error:'不支持此操作'});
     // 连接器把数据写到仓库外的用户目录；这里只读，不执行写入。
     const raw=await readFile(sourcesFile(),'utf8');
     if(Buffer.byteLength(raw)>32*1024*1024)return send(413,{error:'连接器数据超过 32 MB'});
     send(200,JSON.parse(raw));
    }catch(err){
     send(err.code==='ENOENT'?404:400,{error:err.code==='ENOENT'?'尚未生成来源数据，请先在连接器目录运行采集':err.message});
    }
   }
  })));
  // 开发模式热加载：只有插件目录里存在 dev-hotreload 标记时才返回整份文档
  root.inject(['webServer','connection'],ctx=>ctx.effect(()=>ctx.webServer.register({
   kind:'exact',auth:'required',path:'/cockpit-workbench/bundle',handler:async(req,res,peer)=>{
    const send=(code,value)=>{res.writeHead(code,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(value))};
    if(localOnly(req,ctx,peer))return send(403,{error:'需要本机 DSH 会话身份'});
    if(req.headers['x-cockpit-bundle']!=='1')return send(403,{error:'缺少请求头 X-Cockpit-Bundle'});
    if(!localHost(req))return send(403,{error:`仅允许本机地址访问（Host=${req.headers.host||'无'}）`});
    try{
     await stat(devMarker); // 没有标记文件就当作关闭
    }catch{
     return send(200,{dev:false});
    }
    try{
     const [html,info]=await Promise.all([readFile(bundleFile,'utf8'),stat(bundleFile)]);
     send(200,{dev:true,version:String(info.mtimeMs)+':'+info.size,html});
    }catch(err){
     send(200,{dev:false,error:err.code==='ENOENT'?'还没有构建产物，先运行 npm run build':err.message});
    }
   }
  })));
 }
const str=(description)=>({type:'string',description});
function registerRosterTool(ctx){
 ctx.tools.register({
  name:'workbench_owner_import',
  description:'负责人名单导入。spaces 列出打开过的工作台。preview 读取用户提供的会话文件，返回工作表选择、逐行问题或变更。向用户核对，补充 defaults/overrides 后重新 preview；仅在用户确认本次差异后调用 confirm。status 检查完成状态。工作台页签需要已打开。',
  parameters:{type:'object',additionalProperties:false,required:['op'],properties:{
   op:{type:'string',enum:['spaces','preview','status','confirm']},space:str('spaces 返回的目标工作台 ID'),file:str('会话工作目录中的 CSV / XLSX 文件路径'),sheet:str('工作表名称'),
   defaults:str('JSON 对象。用户指定的默认 car、type、module、department、office'),overrides:str('JSON 对象，按工作表行号补充字段，或 {"3":{"skip":true}}'),id:str('上次 preview 返回的导入 ID')
  }},
  output:{schema:{type:'string'},render:(_args,value)=>[{type:'text',text:value}]},
  async execute(args,exec){
   if(!['spaces','preview','status','confirm'].includes(args.op))throw Error('未知操作');
   let result;
   if(args.op==='preview'){
    if(!exec.agent||!args.file||!args.space)throw Error('请选择工作台并提供本次会话的名单文件');
    const cwd=await ctx.workingDirectory.ensure(exec.agent,exec.signal);
    const target=await ctx.fs.resolve(args.file,{cwd,signal:exec.signal});
    const root=await ctx.fs.resolve(cwd,{signal:exec.signal});
    if(!ctx.fs.contains(root,target))throw Error('请将名单放入当前 DSH 会话工作目录后重试，或从负责人页直接导入。');
    const bytes=await ctx.fs.readBytes(target,exec.signal,8*1024*1024);
    result=await rpc({op:'preview',space:args.space,file:args.file,data:Buffer.from(bytes).toString('base64'),sheet:args.sheet,defaults:JSON.parse(args.defaults||'{}'),overrides:JSON.parse(args.overrides||'{}')});
   }else result=await rpc({op:args.op,id:args.id});
   for(let i=0; i<8 && ['preview','apply'].includes(result.phase); i++){
    exec.signal?.throwIfAborted();await new Promise(resolve=>setTimeout(resolve,900));result=await rpc({op:'status',id:result.id});
   }
   return JSON.stringify(result);
  }
 });
}

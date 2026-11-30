import http from 'node:http'
import {randomBytes,timingSafeEqual} from 'node:crypto'
import {mkdirSync,readFileSync,writeFileSync,chmodSync,existsSync} from 'node:fs'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {JsonStore} from '../application/store.js'
import {WorkflowRegistry} from '../workflows/registry.js'
import {PlatformService} from '../application/service.js'
import {submitReview} from '../domain/review.js'
import {HarnessAdapter} from '../runtime/harness-adapter.js'
import {WorkflowRunner} from '../application/runner.js'
const here=path.dirname(fileURLToPath(import.meta.url))
const html=readFileSync(path.join(here,'../ui/index.html'),'utf8')
const equal=(a,b)=>{const x=Buffer.from(a),y=Buffer.from(b);return x.length===y.length&&timingSafeEqual(x,y)}
function tokenFor(home){let token=process.env.LAEP_API_TOKEN;if(token)return token;const file=path.join(home,'api-token');if(existsSync(file))return readFileSync(file,'utf8').trim();token=randomBytes(32).toString('hex');mkdirSync(home,{recursive:true});writeFileSync(file,token,{mode:0o600});chmodSync(file,0o600);return token}
export function createLaepServer(options={}){
 const home=path.resolve(options.home??process.env.LAEP_HOME??path.join(process.cwd(),'.laep'))
 const host=options.host??process.env.LAEP_HOST??'127.0.0.1';const port=Number(options.port??process.env.LAEP_PORT??8787)
 const store=new JsonStore(home),registry=new WorkflowRegistry(options.workflowDir),service=new PlatformService(store,registry)
 const runner=new WorkflowRunner(service,new HarnessAdapter(options.executor??null));const token=tokenFor(home)
 const server=http.createServer(async(req,res)=>{
  const send=(code,data,type='application/json; charset=utf-8')=>{res.writeHead(code,{'content-type':type,'cache-control':'no-store','x-content-type-options':'nosniff'});res.end(type.startsWith('text/html')?data:JSON.stringify(data))}
  if(req.method==='GET'&&req.url==='/'){send(200,html,'text/html; charset=utf-8');return}
  if(req.method==='GET'&&req.url==='/healthz'){send(200,{ok:true,service:'LAEP',version:'0.2.0',time:new Date().toISOString()});return}
  const remote=!['127.0.0.1','::1','localhost'].includes(host)
  if(remote||process.env.LAEP_REQUIRE_AUTH==='1'){const got=(req.headers.authorization??'').replace(/^Bearer\s+/i,'');if(!equal(got,token)){send(401,{error:'unauthorized'});return}}
  if(!req.url.startsWith('/api/')){send(404,{error:'not found'});return}
  let body={};if(!['GET','HEAD'].includes(req.method)){try{const chunks=[];let size=0;for await(const c of req){size+=c.length;if(size>2_000_000)throw new Error('request body too large');chunks.push(c)}body=chunks.length?JSON.parse(Buffer.concat(chunks).toString('utf8')):{}}catch(e){send(400,{error:`invalid request body: ${e.message}`});return}}
  try{
   const u=new URL(req.url,'http://localhost');const p=u.pathname.split('/').filter(Boolean);let out
   if(req.method==='GET'&&u.pathname==='/api/health')out={ok:true,storage:store.file,workflows:registry.list().length}
   else if(req.method==='GET'&&u.pathname==='/api/command-center')out=await service.commandCenter()
   else if(req.method==='GET'&&u.pathname==='/api/workflows')out=registry.list()
   else if(req.method==='GET'&&u.pathname==='/api/roles')out=JSON.parse(readFileSync(path.join(here,'../team/roles.json'),'utf8'))
   else if(req.method==='POST'&&u.pathname==='/api/work-items'){out=await service.createWorkItem(body);res.writeHead(201,{'content-type':'application/json'});res.end(JSON.stringify(out));return}
   else if(req.method==='POST'&&u.pathname==='/api/runs'){out=await service.startRun(body.work_item_id,body.workflow_id,body.workflow_version??1,body.options??{});res.writeHead(202,{'content-type':'application/json'});res.end(JSON.stringify(out));return}
   else if(req.method==='POST'&&u.pathname==='/api/runner/advance'){out=await runner.advance(body.run_id)}
   else if(req.method==='POST'&&u.pathname==='/api/runner/drain'){out=await runner.drain(body.run_id,{maxSteps:body.max_steps??20})}
   else if(req.method==='POST'&&p[1]==='runs'&&p.length===4&&['pause','resume','cancel'].includes(p[3]))out=await service[`${p[3]}Run`](p[2])
   else if(req.method==='GET'&&p[1]==='work-items'&&p.length===3)out=await service.getWorkItem(p[2])
   else if(req.method==='GET'&&p[1]==='runs'&&p.length===3)out=await service.getRun(p[2])
   else if(req.method==='POST'&&p[1]==='tasks'&&p.length===4&&p[3]==='complete')out=await service.completeHumanTask(p[2],body.decision??'succeeded',body.note??'')
   else if(req.method==='POST'&&p[1]==='patchsets'&&p.length===2){out=await service.createPatchSet(body);res.writeHead(201,{'content-type':'application/json'});res.end(JSON.stringify(out));return}
   else if(req.method==='GET'&&p[1]==='patchsets'&&p.length===3)out=await service.patchsetDetail(p[2])
   else if(req.method==='POST'&&p[1]==='patchsets'&&p.length===4&&p[3]==='reviews')out=await service.review(p[2],body)
   else if(req.method==='POST'&&p[1]==='patchsets'&&p.length===4&&p[3]==='checks')out=await service.recordQualityCheck(p[2],body)
   else if(req.method==='POST'&&u.pathname==='/api/approvals')out=await service.approval(body)
   else if(req.method==='POST'&&p[1]==='reviews'&&p.length===4&&p[3]==='findings')out=await service.resolveFinding(p[2],body.finding_id,body.resolution??'resolved')
   else {send(404,{error:'route not found'});return}
   send(200,out)
  }catch(e){const status=e.code==='NOT_FOUND'?404:e.code==='STALE_VERSION'?409:e.code==='INVALID_TRANSITION'?409:400;send(status,{error:e.message,code:e.code??'ERROR'})}
 })
 return{server,service,registry,store,token,host,port,listen:()=>new Promise((resolve,reject)=>{server.once('error',reject);server.listen(port,host,()=>resolve(server.address()))})}
}

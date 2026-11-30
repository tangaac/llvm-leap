import {mkdirSync,readFileSync,writeFileSync,renameSync,existsSync,openSync,closeSync,unlinkSync,statSync} from 'node:fs'
import path from 'node:path'
import {homedir} from 'node:os'
import {randomUUID} from 'node:crypto'
const empty=()=>({schema_version:1,work_items:{},workflow_runs:{},tasks:{},patchsets:{},quality_checks:{},reviews:{},approvals:{},events:[],outbox:[],idempotency:{}})
export class JsonStore{
 constructor(home=process.env.LAEP_HOME??path.join(homedir(),'tangyan','laep')){this.home=path.resolve(home);this.file=path.join(this.home,'platform-state.json');this.lock=path.join(this.home,'platform-state.lock');mkdirSync(this.home,{recursive:true})}
 read(){if(!existsSync(this.file))return empty();const x=JSON.parse(readFileSync(this.file,'utf8'));if(x.schema_version!==1)throw new Error(`Unsupported LAEP schema ${x.schema_version}`);return{...empty(),...x}}
 async transaction(fn){let fd;for(let i=0;i<100;i++){try{fd=openSync(this.lock,'wx',0o600);break}catch(e){if(e.code!=='EEXIST')throw e;try{if(Date.now()-statSync(this.lock).mtimeMs>300000)unlinkSync(this.lock)}catch{}await new Promise(r=>setTimeout(r,25))}}if(fd===undefined)throw new Error('LAEP state lock timeout');try{const s=this.read();const result=await fn(s);const tmp=this.file+'.'+randomUUID()+'.tmp';writeFileSync(tmp,JSON.stringify(s,null,2)+'\n',{mode:0o600});renameSync(tmp,this.file);return result}finally{closeSync(fd);try{unlinkSync(this.lock)}catch{}}}
}
export function emit(s,type,aggregateId,payload={}){const e={id:`evt_${randomUUID().replaceAll('-','')}`,type,aggregate_id:aggregateId,occurred_at:new Date().toISOString(),payload};s.events.push(e);if(s.events.length>10000)s.events=s.events.slice(-10000);return e}
export function enqueue(s,kind,aggregateId,payload,key){if(s.outbox.some(x=>x.idempotency_key===key))return s.outbox.find(x=>x.idempotency_key===key);const x={id:`ob_${randomUUID().replaceAll('-','')}`,kind,aggregate_id:aggregateId,payload,idempotency_key:key,status:'pending',attempts:0,next_attempt_at:new Date().toISOString(),last_error:null,created_at:new Date().toISOString()};s.outbox.push(x);return x}

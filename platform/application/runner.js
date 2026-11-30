// Application-layer runner (candidate #2, architecture review 2026-11-30):
// this module no longer imports pipeline/config.js (module-load side effect:
// reads ui-config) or runtime/git-snapshot.js. Snapshot wiring is injected —
// {snapshotter, mainCheckout} — by the composition root (platform/runtime.js).
// Unconfigured snapshotting degrades safely: an implementation task that
// "succeeded" becomes waiting_human with patch_capture_error instead of
// writing a PatchSet or touching any worktree.
export class WorkflowRunner{
 constructor(service,harness,{snapshotter=null,mainCheckout=null}={}){this.service=service;this.harness=harness;this.snapshotter=snapshotter;this.mainCheckout=mainCheckout}
 async advance(runId){
  const before=await this.service.getRun(runId)
  if(['paused','cancelled','succeeded','failed'].includes(before.status))return{run:before,status:'not-runnable'}
  const task=await this.service.claimNextTask(runId)
  if(!task){const current=await this.service.getRun(runId);return{run:current,status:current.status}}
  const run=before
  const item=await this.service.getWorkItem(run.work_item_id);let output,state,patchset=null
  try{output=await this.harness.runTask({role:task.owner_role,task,workItem:item,context:{run}});state=output?.status==='waiting_human'?'waiting_human':output?.status==='failed'?'failed':'succeeded'}
  catch(e){output={error:String(e.message??e)};state='failed'}
  // Snapshot the implementation's complete working tree (including untracked
  // files) into a content-addressed PatchSet before any later check/review task.
  // A temporary Git index and dangling commit object are used; branch, real index,
  // worktree and remotes are not mutated, and no push is possible here.
  if(task.task_type==='implementation'&&state==='succeeded'){
   if(!item.workspace_path){state='waiting_human';output={...output,patch_capture_error:'No isolated workspace_path configured'}}
   else if(!this.snapshotter||!this.mainCheckout){state='waiting_human';output={...output,patch_capture_error:'snapshotter/mainCheckout not wired at the composition root; implementation output cannot become a PatchSet'}}
   else try{const snap=this.snapshotter(item.workspace_path,this.mainCheckout(),runId);if(!snap){state='waiting_human';output={...output,patch_capture_error:'Implementation produced no diff'}}else patchset=await this.service.createPatchSet({work_item_id:item.id,run_id:runId,...snap})}catch(e){state='waiting_human';output={...output,patch_capture_error:String(e.message??e)}}
  }
  const retryMax=Number(task.retry_policy?.max_attempts??2)
  if(state==='failed'&&task.attempt_count<retryMax){const retry=await this.service.transitionTask(task.id,'pending',{output:output??null,session_id:output?.session_id,error:output?.error??output?.summary??'task failed',retry_scheduled:true});return{status:'retry_scheduled',task:retry.task,output,attempt:task.attempt_count,max_attempts:retryMax}}
  const result=await this.service.transitionTask(task.id,state,{output:output??null,session_id:output?.session_id,error:output?.error})
  if(result.ignored)return{status:'cancelled',task:result.task,output}
  let quality_check=null,review=null
  const itemPatchsets=(await this.service.getWorkItem(run.work_item_id)).patchsets.sort((a,b)=>b.sequence-a.sequence)
  const latestPatch=itemPatchsets[0]
  if(latestPatch&&task.task_type==='verification')quality_check=await this.service.recordQualityCheck(latestPatch.id,{check_type:'llvm-test',status:state==='succeeded'?'passed':'failed',command:(output?.tests??[]).join(' && '),summary:output?.summary??'',evidence:output?.tests??[]})
  if(latestPatch&&task.task_type==='independent_review'){const findings=output?.findings??[];const blocking=findings.some(f=>['critical','high'].includes(f.severity));review=await this.service.review(latestPatch.id,{kind:'ai',reviewer_id:task.owner_role,status:state==='succeeded'&&!blocking?'accepted':'changes_requested',summary:output?.summary??'',findings})}
  return{status:result.run.status,task:result.task,output,patchset,quality_check,review}
 }
 async drain(runId,{maxSteps=20}={}){const results=[];for(let i=0;i<maxSteps;i++){const r=await this.advance(runId);results.push(r);if(['waiting_human','succeeded','failed','paused','cancelled','not-runnable'].includes(r.status))break}return results}
}

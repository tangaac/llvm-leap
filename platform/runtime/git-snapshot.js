import {execFileSync} from 'node:child_process'
import {lstatSync,realpathSync,unlinkSync} from 'node:fs'
import {tmpdir} from 'node:os'
import path from 'node:path'
import {randomUUID} from 'node:crypto'

function git(args,cwd,env=process.env){return execFileSync('git',args,{cwd,env,encoding:'utf8',maxBuffer:12*1024*1024,stdio:['ignore','pipe','pipe']}).trimEnd()}
export function validateWorktree(workspacePath,mainCheckout){
 const workspace=realpathSync(workspacePath),main=realpathSync(mainCheckout)
 if(workspace===main||workspace.startsWith(main+path.sep)||main.startsWith(workspace+path.sep))throw new Error('workspace must be separate from the main LLVM checkout')
 if(!lstatSync(path.join(workspace,'.git')).isFile())throw new Error('workspace must be a linked Git worktree (.git file), not a primary clone')
 const root=realpathSync(git(['rev-parse','--show-toplevel'],workspace))
 if(root!==workspace)throw new Error('workspace_path must point to the Git worktree root')
 const branch=git(['branch','--show-current'],workspace)
 if(!branch.startsWith('ai/'))throw new Error('worktree branch must use the ai/ namespace')
 return{workspace,branch}
}
export function captureWorktreePatch(workspacePath,mainCheckout,runId){
 const {workspace,branch}=validateWorktree(workspacePath,mainCheckout)
 const base=git(['rev-parse','HEAD'],workspace)
 const index=path.join(tmpdir(),`laep-index-${randomUUID()}`)
 const env={...process.env,GIT_INDEX_FILE:index}
 try{
  git(['read-tree','HEAD'],workspace,env)
  git(['add','-A','--','.'],workspace,env)
  const tree=git(['write-tree'],workspace,env)
  const head=git(['-c','user.name=LAEP Snapshot','-c','user.email=laep-snapshot@localhost','commit-tree',tree,'-p',base,'-m',`LAEP PatchSet snapshot ${runId}`],workspace,env)
  const safeRunId=String(runId).replace(/[^A-Za-z0-9._-]/g,'_')
  const snapshot_ref=`refs/laep/patchsets/${safeRunId}`
  const diff=git(['diff','--binary',base,head],workspace)
  if(!diff)return null
  git(['update-ref',snapshot_ref,head],workspace)
  if(Buffer.byteLength(diff,'utf8')>2*1024*1024)throw new Error('patch exceeds 2 MiB inline limit; configure external artifact storage before proceeding')
  const changed=git(['diff','--name-only',base,head],workspace).split('\n').filter(Boolean)
  const numstat=git(['diff','--numstat',base,head],workspace).split('\n').filter(Boolean)
  let insertions=0,deletions=0
  for(const line of numstat){const [a,b]=line.split('\t');if(a!=='-')insertions+=Number(a)||0;if(b!=='-')deletions+=Number(b)||0}
  return{base_commit_sha:base,head_commit_sha:head,snapshot_ref,diff,branch,changed_files:changed,insertions,deletions}
 }finally{try{unlinkSync(index)}catch{}try{unlinkSync(index+'.lock')}catch{}}
}

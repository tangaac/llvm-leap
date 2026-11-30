// Runtime boundary: the domain never imports DSH. A host supplies an executor
// implementing runTask({role, task, workItem, context}) and receives structured output.
export class HarnessAdapter {
 constructor(executor){this.executor=executor}
 async runTask(input){if(typeof this.executor!=='function')return{status:'waiting_human',summary:'No Harness executor is connected. Configure the DSH adapter before enabling autonomous execution.'};return this.executor(input)}
}
export function createDshHarnessAdapter(ctx){
 return new HarnessAdapter(async ({role,task,workItem,context})=>{
  const subagents=ctx?.get?.('subagents');
  if(!subagents)return{status:'waiting_human',summary:'DSH subagents service is unavailable'};
  // Deliberately no guessed DSH API invocation: DSH adapter is injected by the
  // deployment-specific bridge. It must expose laepRunTask with typed contracts.
  if(typeof subagents.laepRunTask!=='function')return{status:'waiting_human',summary:'Install the LAEP DSH bridge exposing subagents.laepRunTask'};
  return subagents.laepRunTask({role,task,workItem,context});
 })
}

#!/usr/bin/env node
import {createLaepServer} from './api/server.js'
import {JsonStore} from './application/store.js'
import {WorkflowRegistry} from './workflows/registry.js'
import {PlatformService} from './application/service.js'
import {loadState} from '../pipeline/state.js'
import {readFileSync,existsSync} from 'node:fs'
import path from 'node:path'
import {homedir} from 'node:os'
const [command='start',...args]=process.argv.slice(2)
if(command==='start'){
 const app=createLaepServer();const addr=await app.listen();console.log(`LAEP listening at http://${addr.address.includes(':')?'['+addr.address+']':addr.address}:${addr.port}`);console.log(`Data directory: ${app.store.home}`);if(!['127.0.0.1','::1','localhost'].includes(app.host))console.log('API bearer token is required; token stored in api-token with mode 0600.');console.log('Press Ctrl+C to stop.')
}else if(command==='doctor'){
 const home=path.resolve(process.env.LAEP_HOME??path.join(homedir(),'tangyan','laep'));const store=new JsonStore(home);const state=store.read();const reg=new WorkflowRegistry();console.log(JSON.stringify({ok:true,node:process.version,home,workflows:reg.list().map(x=>`${x.id}@${x.version}`),counts:{work_items:Object.keys(state.work_items).length,runs:Object.keys(state.workflow_runs).length,patchsets:Object.keys(state.patchsets).length},legacy_state:existsSync(path.resolve(process.env.LLVM_PIPELINE_HOME??path.join(process.env.HOME??'.','tangyan','llvm-pipeline'),'pipeline-state.json'))},null,2))
}else if(command==='import-legacy'){
 const store=new JsonStore();const service=new PlatformService(store,new WorkflowRegistry(),loadState);console.log(JSON.stringify(await service.importLegacyPipeline(),null,2))
}else if(command==='help'||command==='--help'||command==='-h')console.log('LAEP commands:\n  node platform/cli.js start         Start the local Engineering Console\n  node platform/cli.js doctor        Check storage and workflow definitions\n  node platform/cli.js import-legacy Import old pipeline tickets into WorkItems (idempotent)')
else{console.error(`Unknown command: ${command}`);process.exitCode=2}

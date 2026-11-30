import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync,writeFileSync,readFileSync} from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {execFileSync} from 'node:child_process'
import {captureWorktreePatch} from '../platform/runtime/git-snapshot.js'
const git=(args,cwd)=>execFileSync('git',args,{cwd,encoding:'utf8'}).trim()
let root,main,worktree,base
 test('setup disposable main clone and linked ai/ worktree',()=>{root=mkdtempSync(path.join(os.tmpdir(),'laep-git-'));main=path.join(root,'llvm');worktree=path.join(root,'worktree');execFileSync('git',['init',main]);git(['config','user.name','Test'],main);git(['config','user.email','test@example.com'],main);writeFileSync(path.join(main,'README.md'),'base\n');git(['add','.'],main);git(['commit','-m','base'],main);base=git(['rev-parse','HEAD'],main);git(['worktree','add','-b','ai/test',worktree],main)})
test('capture PatchSet includes tracked and untracked files without changing branch/index',()=>{writeFileSync(path.join(worktree,'README.md'),'base\nchanged\n');writeFileSync(path.join(worktree,'new.cpp'),'int main() {}\n');const before=git(['rev-parse','HEAD'],worktree);const snap=captureWorktreePatch(worktree,main,'run_test');assert.equal(snap.base_commit_sha,base);assert.equal(snap.branch,'ai/test');assert.ok(snap.head_commit_sha);assert.ok(snap.diff.includes('changed'));assert.ok(snap.diff.includes('new.cpp'));assert.deepEqual(snap.changed_files.sort(),['README.md','new.cpp']);assert.equal(git(['rev-parse','HEAD'],worktree),before);assert.match(git(['status','--short'],worktree),/README.md/);assert.equal(git(['cat-file','-t',snap.head_commit_sha],worktree),'commit');assert.equal(git(['rev-parse',snap.snapshot_ref],worktree),snap.head_commit_sha)})
test('reject main checkout and non-ai branch',()=>{assert.throws(()=>captureWorktreePatch(main,main,'run'),/separate/);git(['branch','feature/not-ai'],main);const alt=path.join(root,'alt');git(['worktree','add',alt,'feature/not-ai'],main);assert.throws(()=>captureWorktreePatch(alt,main,'run'),/ai\//)})
test('cleanup',()=>rmSync(root,{recursive:true,force:true}))

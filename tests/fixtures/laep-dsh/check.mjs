import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (name) => readFileSync(new URL(name, import.meta.url), 'utf8');
const { run, steps } = JSON.parse(read('./report.json'));
assert.deepEqual(
    steps.map((step) => step.isError),
    [false, false, false, false],
);
// v4：publish_mr 在未配置 GitLab 的验收环境按设计停待人工（投递意图已登记）。
assert.deepEqual(
    run.tasks.map((task) => task.status),
    ['succeeded', 'succeeded', 'succeeded', 'waiting_human', 'pending'],
);

const calls = read('./model.log').trim().split('\n').map(JSON.parse);
const roles = run.tasks.filter((task) => task.session_id);
assert.equal(new Set(roles.map((task) => task.session_id)).size, 3);
for (const task of roles) {
    const evidence = task.output.execution_evidence;
    assert.equal(evidence.profile_id, task.agent_profile);
    assert.match(evidence.profile_sha256, /^[a-f0-9]{64}$/);
    assert.equal(evidence.observed_model.model, 'deepseek-flash');
    assert.equal(evidence.observed_model.source, 'dsh_provider_response');
    assert.ok(evidence.usage.input_tokens > 0);
    const modelCalls = calls.filter((call) => call.type === task.task_type);
    const implementation = task.task_type === 'implementation';
    const expectedTools = ['laep_list_source', 'laep_read_source', 'structured_output'];
    if (implementation) expectedTools.push('laep_write_source', 'laep_build_test');
    assert.ok(modelCalls.length >= 3);
    for (const call of modelCalls)
        assert.deepEqual(call.names.toSorted(), expectedTools.toSorted());
    const results = modelCalls.slice(1).flatMap((call) => call.results);
    assert.equal(results[0].is_error, !implementation);
    assert.match(results[0].content[0].text, implementation ? /Wrote/ : /denied/);
    if (implementation) {
        assert.equal(results[1].is_error, true);
        assert.match(results[1].content[0].text, /relative path/);
    }
    assert.equal(
        results.at(-1).content[0].text,
        task.task_type === 'triage' ? 'baseline\n' : 'corrected\n',
    );
}
assert.equal(read('./worktree/llvm/test/fperm.txt'), 'baseline\n');
assert.equal(read('./llvm/llvm/test/fperm.txt'), 'baseline\n');
assert.equal(run.tasks[1].patchset_id, run.tasks[2].patchset_id);
assert.equal(run.tasks[1].patchset_id, run.patchset_id);
// v4：实现 gate 证据（build_and_lit）由平台捕获并附在实现输出上，与 PatchSet
// 同事务绑定质检（ADR-004）。
assert.equal(run.tasks[1].output.build_gate.status, 'passed');
assert.ok(run.tasks[1].output.build_gate.evidence.length >= 1);
console.log(
    'DSH Web: three independent role sessions, read-only denials, attempt-only write, platform-captured build gate and PatchSet review passed.',
);
console.log('Fixture Run:', run.id);

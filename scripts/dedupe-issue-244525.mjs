// 一次性操作员脚本（2026-12-01 #244525 重复工单复盘，Q1=A 决策落地）：
//   1. 取消两个重复 LAEP 工单，指向 canonical（经 cancelWorkItem 应用服务，
//      含级联取消活跃 run + 事件 + 审计）。
//   2. 调度 sch_8ba2e944… 翻到 workflow v3 并补 upstream_ref（经 scheduler.update）。
// 通过 platform/runtime.js 组合根调用应用服务 —— 与 DSH 工具/HTTP 管理入口
// 同一代码路径，不直接写状态文件。可重复执行（幂等）。
import { getRuntime } from '../platform/runtime.js';

const CANONICAL = 'wi_1d287368d4b742a9951163637cb6403b';
const DUPES = ['wi_9b0aa3737e824e0ab8a2f515f6223f7b', 'wi_f4595a18773e437aac977f16f9f00a19'];
const SCHEDULE_ID = 'sch_8ba2e944a690401a9aec11dabdcbb911';

const rt = getRuntime();
const before = rt.store.read();

console.log('== before ==');
for (const id of [CANONICAL, ...DUPES]) {
    const w = before.work_items[id];
    console.log(id, '->', w ? w.status : 'MISSING', w?.runs?.length ?? '');
}

for (const dupe of DUPES) {
    const w = await rt.service.cancelWorkItem(dupe, {
        reason: `duplicate work order for upstream issue 244525 (manual schedule re-trigger created a new manual:<uuid> dedupe key); canonical: ${CANONICAL}`,
        superseded_by: CANONICAL,
        operator: 'operator-console',
    });
    console.log('cancelled', dupe, '->', w.status, 'superseded_by', w.superseded_by);
}

const schedule = await rt.scheduler.update(SCHEDULE_ID, {
    workflow_version: 3,
    work_item_template: {
        upstream_ref: {
            system: 'github-issue',
            id: '244525',
            url: 'https://github.com/llvm/llvm-project/issues/244525',
        },
    },
});
console.log(
    'schedule',
    SCHEDULE_ID,
    '-> workflow_version',
    schedule.workflow_version,
    'upstream_ref',
    JSON.stringify(schedule.work_item_template.upstream_ref),
);

const after = rt.store.read();
console.log('== after ==');
for (const id of [CANONICAL, ...DUPES]) {
    const w = after.work_items[id];
    const runs = Object.values(after.workflow_runs ?? {}).filter((r) => r.work_item_id === id);
    console.log(
        id,
        '->',
        w.status,
        'runs:',
        runs.map((r) => `${r.id}:${r.status}`).join(',') || '(none)',
    );
}
const counts = Object.values(after.work_items).reduce(
    (acc, w) => ((acc[w.status] = (acc[w.status] ?? 0) + 1), acc),
    {},
);
console.log('work items by status:', JSON.stringify(counts));

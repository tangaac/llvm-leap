import React from 'react';
import { T, FS, R, mono } from './styles.js';
import { useHost } from './host.jsx';
import { useLanguage } from './language.jsx';

// Issue worktree block（工单详情概览页）。学自 dsh-better-sidebar
// §changes / SidebarDiffRef：行 = porcelain 状态字母（着色）+ numstat；
// Diff/文件按钮经可选的 ctx.betterSidebar 服务深链进它内置的 diff tab
// 与编辑器 —— 服务缺失时按钮不渲染、只列清单，绝不 throw（插件是可选
// 依赖，符合“只用缝不打补丁”硬规则）。
const WT_STATUS_COLOR = {
    M: T.warn, // modified
    T: T.warn, // typechange
    A: T.ok, // added
    D: T.err, // deleted
    R: T.violet, // renamed
    C: T.violet, // copied
    U: T.err, // unmerged/conflict
    '?': T.accent, // untracked
};

function WorktreeChanges({ worktree: wt }) {
    const { betterSidebarService } = useHost();
    const { text, t } = useLanguage();
    if (!wt?.dir) return null;
    const changes = wt.changes ?? [];
    const svc = betterSidebarService();
    const baseName = (p) => p.slice(p.lastIndexOf('/') + 1);
    const dirName = (p) => (p.lastIndexOf('/') >= 0 ? p.slice(0, p.lastIndexOf('/') + 1) : '');
    const openDiff = (ch) =>
        svc?.openTab({
            type: 'diff',
            title: baseName(ch.path),
            diff: {
                kind: 'worktree',
                path: ch.path,
                staged: !!ch.staged,
                untracked: !!ch.untracked,
                worktree: wt.dir,
                repoRoot: wt.repo_root ?? wt.dir,
            },
        });
    const openFile = (ch) => svc?.openFile(undefined, wt.dir + '/' + ch.path, baseName(ch.path));
    const miniBtn = {
        fontSize: FS.hint,
        color: T.link,
        background: 'none',
        border: `1px solid ${T.borderSoft}`,
        borderRadius: R.chip,
        padding: '1px 7px',
        cursor: 'pointer',
    };
    return (
        <div
            style={{
                borderTop: `1px solid ${T.borderSoft}`,
                marginTop: 9,
                paddingTop: 8,
            }}
        >
            <div style={{ ...mono, fontSize: FS.hint, color: T.fg3 }}>{text(wt.dir)}</div>
            {changes.length === 0 ? (
                <div style={{ fontSize: FS.meta, color: T.fg3, marginTop: 6 }}>
                    {t('wtNoChanges')}
                </div>
            ) : (
                <div style={{ marginTop: 4 }}>
                    {changes.map((ch, i) => {
                        const cnt = [];
                        if (ch.additions != null)
                            cnt.push(
                                <span key={'a'} style={{ color: T.ok }}>
                                    {`+${ch.additions}`}
                                </span>,
                            );
                        if (ch.deletions != null)
                            cnt.push(
                                <span key={'d'} style={{ color: T.err, marginLeft: 4 }}>
                                    {`-${ch.deletions}`}
                                </span>,
                            );
                        return (
                            <div
                                key={`${ch.staged ? 's' : 'u'}:${i}:${ch.path}`}
                                style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: 8,
                                    padding: '2px 0',
                                    fontSize: FS.title,
                                }}
                            >
                                <span
                                    style={{
                                        color: WT_STATUS_COLOR[ch.status] ?? T.fg3,
                                        fontSize: FS.meta,
                                        width: 10,
                                        textAlign: 'center',
                                        flexShrink: 0,
                                    }}
                                    title={ch.staged ? 'staged' : 'unstaged'}
                                >
                                    {text(ch.status)}
                                </span>
                                <span
                                    style={{
                                        flex: 1,
                                        overflowWrap: 'anywhere',
                                        minWidth: 0,
                                    }}
                                >
                                    <span style={{ color: T.fg3 }}>{text(dirName(ch.path))}</span>
                                    <span>{text(baseName(ch.path))}</span>
                                </span>
                                {cnt.length > 0 && (
                                    <span style={{ ...mono, fontSize: FS.hint, flexShrink: 0 }}>
                                        {text(cnt)}
                                    </span>
                                )}
                                {svc && (
                                    <span style={{ display: 'flex', gap: 4, flexShrink: 0 }}>
                                        <button style={miniBtn} onClick={() => openDiff(ch)}>
                                            {t('wtDiffBtn')}
                                        </button>
                                        <button style={miniBtn} onClick={() => openFile(ch)}>
                                            {t('wtFileBtn')}
                                        </button>
                                    </span>
                                )}
                            </div>
                        );
                    })}
                </div>
            )}
            {svc && (
                <div style={{ fontSize: FS.hint, color: T.fg3, marginTop: 6 }}>
                    {t('wtOpenHint')}
                </div>
            )}
        </div>
    );
}

// LAEP 工作区块（work item 详情页）：workspace_path 是 work item 的
// 执行工作树标记（无它不启动执行，platform/runtime.js:92）；产物以
// PatchSet 快照为准、工作树每次 attempt 后复位基线（git-snapshot.js），
// 所以这里只展示路径与分支，不变现变更清单（那是 PatchSet 的事）。
function WorkspacePath({ path: wsPath, branch }) {
    const { text, t } = useLanguage();
    if (!wsPath) return null;
    return (
        <div
            style={{
                borderTop: `1px solid ${T.borderSoft}`,
                marginTop: 9,
                paddingTop: 8,
            }}
        >
            <div style={{ ...mono, fontSize: FS.hint, color: T.fg3 }}>{text(wsPath)}</div>
            {branch && (
                <div style={{ ...mono, fontSize: FS.hint, color: T.fg2, marginTop: 3 }}>
                    {text(branch)}
                </div>
            )}
            <div style={{ fontSize: FS.hint, color: T.fg3, marginTop: 6 }}>
                {t('workspaceNote')}
            </div>
        </div>
    );
}
export { WorktreeChanges, WorkspacePath };

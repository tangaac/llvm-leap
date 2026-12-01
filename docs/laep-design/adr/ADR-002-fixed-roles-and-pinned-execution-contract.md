# ADR-002  固定 Agent 角色与执行契约

**状态**　已实施于 `llvm.issue-fix@2` 试点

## 决策

LAEP 定义并推进五个步骤。技术负责人分诊并输出实施计划，LoongArch 后端工程师在本次尝试的 detached worktree 实施，LLVM 验证器独立记录构建与测试，独立审查员读取同一 PatchSet 和验证报告，授权维护者批准该 PatchSet 的摘要。只有三个 Agent 步骤调用模型。每次调用使用独立的 DSH `spawn` 会话。

Git 发布工作流定义以及同版本的角色、Markdown、结构化输出 schema、模板组装、校验和工具实现。发布清单保存定义与文件的 SHA-256。Run 在创建时保存清单和其摘要，恢复及重试校验摘要。新版本使用新发布目录和新工作流版本。默认选择继续指向 v1。回退时将新建 Run 的选择切回 v1，同时保留 v2 资产以读取和重试已创建的 v2 Run。既有记录无需回填。

分诊、实施、审查分别使用独立预设。DSH 在 Agent 接收任务前限制工具，执行守卫再次校验。分诊和审查仅有尝试目录内的源文件读取工具。实施需显式启用写入，文件工具仅处理尝试 checkout 中 `llvm/` 的普通文件，每个文件最多 256 KiB。实现阶段缺少独立工作区或有效预设时停在待人工。工具范围、文件上限、预设处理以及写入边界应一起修订，扩大范围前须在目标 DSH 版本重跑角色检查。

审查输入由平台选取已通过的验证任务记录，并校验对应 PatchSet 的 ID、diff 摘要和 head。日志记录尝试、会话、发布摘要及脱敏后的实际输入。当 DSH 返回的响应事件包含模型名称时记录实际模型，否则显示未采集。

## 兼容与验证

DSH `0.2.2-rc.5` 提供本试点采用的预设与作用域工具接口。没有所需扩展时，v2 角色在启动前停在待人工。DSH 的提示可能显示宿主通用文件权限，模型工具白名单和执行守卫共同控制该角色在会话中可用的操作。独立控制台可查看和管理工作流。Agent 执行需要真实 DSH 会话。

`node platform/cli.js mock-run` 在临时存储验证五步闭环、结构化交接和批准前后的质量门。 `bash tests/fixtures/laep-dsh/verify.sh` 启动隔离的 DSH Web 宿主和本地脚本模型，通过正常的 `laep_run_next_task` 工具调用验证三个角色。脚本检查只读角色的写调用被拒、实施写入成功、跨目录写入被拒、两个原始 checkout 保持干净，以及验证与审查引用同一 PatchSet。该验收使用合成 Git/CMake 样本。

## 参考

- 分层的提示词组装参考 [DeepSeek SuperAgent 原型](https://github.com/deepseek-ai/dsh-superagent-prototype/blob/8c32a9dc5d72c033816c6a8110b37f40cf94fba4/src/app/prompts.ts#L98-L119)。
- 独立会话和预设参考 [DSH spawn provider](https://github.com/deepseek-ai/deepseek-harness/blob/841f76d3c51966375ebed9b25512ebce4ac02079/packages/subagent/subagent-spawn-in-process/README.md#L52-L86)。

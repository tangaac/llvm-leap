# Automation 阶段报告与 GitLab 交付

## CodeRabbit 的 GitHub 展示怎么生成

- **PR 描述摘要**。CodeRabbit 按改动类型生成摘要，默认写入 PR 描述，在新提交后更新。可以指定占位位置或自定义摘要重点。[PR Summaries](https://docs.coderabbit.ai/pr-reviews/summaries)
- **一条独立的变更导读**。导读用 Markdown 折叠块和文件组表格展示变更。涉及组件交互时可以生成 Mermaid，适用时还会显示风险、评审工作量和关联 Issue。[PR Walkthroughs](https://docs.coderabbit.ai/pr-reviews/walkthroughs)
- **原生行级评审**。GitHub 用 Review API 接收带提交、文件、行号和 diff 侧的评论，界面再把评论锚定在对应代码上。新提交可触发增量审查。[GitHub Review API](https://docs.github.com/en/rest/pulls/reviews#create-a-review-for-a-pull-request) · [CodeRabbit 审查概览](https://docs.coderabbit.ai/guides/code-review-overview)

## LAEP 的实现

| 阶段 | 人看到什么 | 证据来源 |
|---|---|---|
| 分诊 | 问题、复现状态、原因判断、实施顺序和拟验证项 | 分诊报告 |
| 实现 | 变更导读、用例说明、未覆盖范围 | 实现报告与实际 PatchSet 文件 |
| 验证 | 命令、结果和退出码 | 平台工具实际采集的数据 |
| 独立审查 | 审查范围、结论、按严重程度排序的发现、证据、修复建议和覆盖缺口 | 当前 PatchSet 上保存的独立评审 |
| GitLab 投递 | MR 正文和一条独立审查评论 | Outbox 在登记时保存的 Markdown 与补丁提交 |
| 维护者 | 审批状态、检查点结果和理由 | LAEP 记录的决定 |

提示词在 [agent-profiles](packs/llvm/agent-profiles)，字段在 [schemas.json](packs/llvm/agent-profiles/schemas.json)。新增报告字段兼容旧 Agent 输出。打开工单的 **运行 → 步骤 → 阶段报告** 看结构化输出，打开 **补丁与审查** 查看并复制两份 Markdown。

MR 正文记录生成时的状态。创建或认领内部 MR 后，Outbox 单独投递审查评论。评论按 PatchSet 去重，发布前检查 MR 的 head SHA。MR 已切换到不同提交时，该评论会跳过。GitLab 使用 MR 普通评论，包含文件与行号，LAEP 审查页保留文件与行号、发现和验证记录。完整差异可通过「下载补丁」获取。

## 阶段之间的交接文档

每次领取步骤时，LAEP 保存当次的 Markdown 交接文档，并把同一份文档交给 Agent。文档包含工单来源、前序结论、已收到或缺失的材料、当前补丁和可用证据、验收条件，以及通过后可以领取的步骤。重试会保存新的快照。技术记录仍可在同一页面展开。

| 从哪里看 | 看到什么 |
|---|---|
| 工单 → 运行 → 步骤 → 交接文档 | 当前步骤最近一次领取时收到的材料和验收要求 |
| 工单 → 运行 → 任务证据 → 具体尝试 | 该次尝试的原始交接文档 |
| Automation → 执行记录 | 流程当前阶段的结论、下一步和最近的交接 |

例如，**验证 → 独立审查** 的交接会显示当前 PatchSet 的提交和摘要值、验证命令及退出码，并说明审查员应检查哪些路径。若通过证据缺失，文档会指出缺的材料，流程会停在需要补齐输入的步骤。投递或人工检查点同样有领取快照，MR 地址和审批决定取自平台记录。

DSH 调度可以直接使用 [Automation Worker 提示词](prompts/automation-worker.md)。通过 API 获取模板用 `GET /laep/api/prompts/automation-worker`。创建一次性 Worker 用 `POST /laep/api/dsh-tasks`，请求体设置 `"preset": "laep_automation_worker"`。更新已配置的 DSH 定时任务时，将调度提示词替换为该模板。

## 示例：同一个补丁的两份消息

以下数据为示例，用实际渲染器生成。

**GitLab MR 正文**

```markdown
## 摘要

修正 LSX 交换操作数时的指令选择，并新增对应回归用例。
- **原问题**：LSX 选择逻辑在输入操作数交换后产生错误结果。
- 来源工单：<https://github.com/llvm/llvm-project/issues/100>

## 验证与审查（生成时）
- **平台验证**：通过
- **独立审查**：需处理（1 项未解决的阻塞发现）。 主要路径已覆盖，但缺少相同操作数的回归断言。
- **维护者审批**：待确认

### 变更导读

| 文件组 | 变更与原因 |
| --- | --- |
| llvm/lib/Target/LoongArch/LoongArchISelLowering.cpp | 根据交换后的操作数选择指令。保持与非交换路径相同的语义 |
| llvm/test/CodeGen/LoongArch/lsx-fperm.ll | 新增交换操作数的 FileCheck 断言。覆盖本次回归 |

### 范围与限制

- 未运行 LLVM 全量测试。

### 验证记录

- **build\_and\_lit**：通过 · ninja -C build check-llvm-codegen-loongarch · exit 0

<details>
<summary>补丁、运行与验证标识</summary>

- 基线：aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa
- 补丁提交：bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb
- PatchSet：patch\_demo · Diff SHA-256：cccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc
- LAEP Run：run\_demo · llvm.issue-fix@4

</details>
```

**独立审查消息**

```markdown
## 独立审查报告

**结论：需修改** · 1 项未解决的阻塞发现
主要路径已覆盖，但缺少相同操作数的回归断言。

- 审查提交：bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb
- 审查记录：review\_demo
- 平台验证：通过

### 审查范围

- 核对选指分支和交换操作数的 FileCheck 用例。

### 审查发现

- **HIGH · llvm/lib/Target/LoongArch/LoongArchISelLowering.cpp:120–122 · 相同操作数落入错误分支**：两个输入指向同一值时，当前条件仍进入交换路径。
  - 证据：交换分支只比较操作数类型，没有检查两个值是否相同。
  - 建议：限制该分支的匹配条件，并添加相同操作数的 lit 用例。

### 覆盖缺口

- 现有用例无法区分相同操作数时的两条路径。

维护者审批以 LAEP 对该补丁的记录为准。
```

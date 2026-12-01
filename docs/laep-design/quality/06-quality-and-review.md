# 06. 质量体系与 Patch Review

## 1. 质量金字塔

1. 静态规则：格式、clang-tidy/静态分析（按项目适用性）。
2. 单元测试：目标模块测试。
3. lit 回归测试：目标 Target/子系统测试。
4. 构建矩阵：配置、断言、Target、编译器版本。
5. 集成测试：工具链、链接、运行行为。
6. 性能测试：对性能相关 Patch 强制。
7. 独立 AI Review。
8. 人类 Maintainer Review。

质量门按工作流与风险配置，不是所有 Patch 都执行所有昂贵检查。

## 2. PatchSet 不可变原则

PatchSet 表示某个基线到某个 Head 的固定变更。记录 base SHA、head SHA、diff hash、文件列表、统计信息和 Artifact URI。任何修改产生新 PatchSet。Review、Check、Approval 都绑定 PatchSet。

## 3. Review 工作台信息架构

- Header：WorkItem、MR/PR、PatchSet vN、Commit SHA、作者、时间、风险。
- 左栏：变更文件树、筛选（新增/删除/重命名/测试/生成文件）。
- 中栏：Split/Unified Diff、语法高亮、行号、上下文、折叠。
- 右栏：Findings、Review Summary、Checks、Threads、历史版本。
- 底栏：PatchSet 版本切换、Compare、导出、审查结论。

交互要求：文件内定位、行级评论、复制永久链接、显示上下文、展开完整文件、按严重度筛选、Finding 与代码行双向定位。

## 4. Finding Schema

```json
{
  "id": "finding_...",
  "fingerprint": "sha256(normalized-rule+path+symbol+message)",
  "severity": "P1",
  "category": "correctness",
  "title": "Potential incorrect sign extension",
  "description": "...",
  "file_path": "llvm/lib/Target/LoongArch/...cpp",
  "line_start": 120,
  "line_end": 124,
  "evidence": [{"kind":"source","ref":"..."}],
  "suggestion": "...",
  "confidence": 0.91,
  "resolution_status": "open"
}
```

严重度：
- P0：可能造成严重错误、数据破坏、安全问题或广泛构建/运行故障；阻塞。
- P1：正确性、ABI/ISA、严重性能或兼容性问题；阻塞。
- P2：中等风险、遗漏测试、边界处理、维护性问题；按策略决定阻塞。
- P3：建议、风格、可选优化；默认不阻塞。

Finding 必须区分事实、推测和建议。低置信度问题应标注为疑问，不伪装成确定 Bug。

## 5. Reviewer 检查清单

### 正确性
- 是否满足 Issue/Design 验收条件？
- 是否存在边界条件、溢出、符号扩展、位宽、对齐、端序问题？
- 是否改变未声明行为？
- 是否正确处理错误路径和非法输入？

### LLVM/编译器语义
- IR 语义、Poison/Undef、Fast-Math、属性和 Metadata 是否正确？
- Target lowering 是否保持语义？
- 指令约束、寄存器类别、寄存器分配、调度和编码是否正确？
- ABI、Calling Convention、Stack Frame、Relocation 是否受影响？
- TableGen 定义是否与编码/汇编/反汇编一致？

### 测试
- 是否新增针对性回归测试？
- 测试是否能区分修复前后的行为？
- 是否覆盖正向、负向、边界和相关特性组合？
- 测试是否稳定、最小、符合 LLVM 测试风格？

### 性能与兼容性
- 是否引入不必要编译时间、代码尺寸或运行时开销？
- 是否影响其他 Target/子系统？
- 是否改变公开 API、ABI 或诊断行为？

### 工程质量
- 错误处理、命名、注释、可维护性是否合理？
- 是否引入不必要依赖或生成文件？
- 是否泄漏内部路径、密钥、日志或环境信息？

## 6. Review 流程

1. 创建 PatchSet vN。
2. 计算 PatchSet SHA 与文件变更摘要。
3. 执行适用 Quality Checks。
4. 创建独立 Reviewer Session，只读访问源代码、设计、Issue、测试结果和 Diff。
5. Reviewer 输出 Summary、Findings、Confidence、Verdict。
6. 领域服务校验 Finding Schema 和证据。
7. 若有阻塞 Finding，创建修订 Task。
8. Worker 修改后创建 PatchSet vN+1。
9. 对新 PatchSet 重新执行受影响 Check 和完整独立 Review。
10. Human Review 与 Approval 绑定最新 PatchSet。

## 7. Finding 生命周期

`Open → Acknowledged → Fixed | Won't Fix | False Positive | Deferred`。

- Fixed：必须指向修复它的 PatchSet/Commit。
- Won't Fix：必须有理由和有权决定的人。
- False Positive：记录反例或规则问题，可反馈评测集。
- Deferred：有责任人和截止时间。

新 PatchSet 不应简单复制旧 Finding 状态；通过 fingerprint 和代码位置做候选关联，再由 Reviewer 或规则确认是否仍存在。

## 8. Quality Gate 示例

### Issue Fix Gate
- Source Gate：Issue 开放、未被上游修复、范围匹配。
- Plan Gate：有根因假设、文件范围、测试策略、风险。
- Implementation Gate：Patch 非空、无禁止文件、Worktree clean、可追踪。
- Build Gate：目标构建通过。
- Test Gate：相关 lit/单测通过，新回归测试存在（若行为 Bug）。
- AI Review Gate：无未解决 P0/P1；P2 按策略。
- Human Gate：维护者审查通过。
- Publish Gate：最新 SHA 与审批 SHA 一致，MR 操作幂等。

### Performance Gate
除基础 Gate 外，必须有可重复基准、样本数、噪声分析、性能变化阈值和无正确性回归证据。

## 9. Patch 版本与 GitLab MR

- GitLab MR 作为协作投影，不是唯一 PatchSet 事实源。
- MR 每次更新都记录 head SHA 与 PatchSet ID。
- External review comments do not change Task state until an explicit, authorized connector maps them to LAEP review evidence.
- CI Pipeline 绑定 commit SHA；旧 SHA 的 CI 通过不能证明新 SHA 通过。
- MR merge 前再次检查 Approval SHA == MR head SHA。
- 人类请求修改后，旧 Approval 自动失效。

## 10. 防止 AI Review 形式主义

- Reviewer 不能只输出“LGTM”。
- 必须输出检查覆盖项、未能验证项和不确定性。
- 对 P0/P1 Finding 要求具体证据。
- 建立人工标注 Review Dataset，统计漏检、误报、严重度校准。
- 定期用历史缺陷 Patch 做回归评测。
- Review Prompt/模型变化需要评测后发布。

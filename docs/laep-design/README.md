# LLVM AI Engineering Platform

> 全面产品设计、系统架构、工作流目录、Agent 组织、质量治理、交互设计与实施蓝图
>
> 文档版本：1.0-draft | 日期：2026-11-30 | 基线项目：dsh-llvm-issue-workflow

## 文档导航

| 文档                                                            | 内容                                                  |
| --------------------------------------------------------------- | ----------------------------------------------------- |
| [产品愿景与边界](00-product-vision.md)                          | 平台定位、目标用户、原则、非目标、能力地图            |
| [总体架构](architecture/01-overall-architecture.md)             | 分层架构、模块边界、数据流、部署拓扑、技术决策        |
| [状态机与事件模型](architecture/02-state-machines.md)           | Work Item、Run、Task、Gate、Review、Approval 状态机   |
| [工作流目录](workflows/03-workflow-catalog.md)                  | 未来业务工作流全景、触发器、步骤、交付物、门禁        |
| [AI 研发组织](team/04-agent-organization.md)                    | 团队结构、角色职责、协作协议、角色契约、权限矩阵      |
| [数据模型与 API](schemas/05-data-model-and-api.md)              | 核心实体、关系、事件、命令/查询 API、迁移模型         |
| [质量与 Patch Review](quality/06-quality-and-review.md)         | Diff 工作台、Finding、验证矩阵、质量门、Review 规则   |
| [产品与 UI/UX](product/07-product-ui-ux.md)                     | 信息架构、页面规格、关键交互、可观测性                |
| [DeepSeek Harness 集成](architecture/08-harness-integration.md) | Runtime Adapter、Session 生命周期、工具权限、模型路由 |
| [安全与运维](operations/09-security-and-operations.md)          | 威胁模型、沙箱、凭据、备份、恢复、监控、SLO           |
| [路线图与验收](10-roadmap-and-acceptance.md)                    | 阶段计划、迁移顺序、验收标准、风险与未决决策          |
| [ADR 模板](adr/ADR-TEMPLATE.md)                                 | 架构决策记录模板                                      |
| [领域事件 Schema](schemas/event-envelope.example.json)          | 标准事件信封示例                                      |
| [工作流定义 Schema](schemas/workflow-definition.example.yaml)   | 可配置工作流示例                                      |

## 设计结论摘要

1. 平台以 `WorkItem` 为业务统一入口，不以 GitHub Issue 为核心实体。
2. 工作流是可版本化的定义，执行时创建独立 `WorkflowRun`。
3. `WorkItem`、`WorkflowRun`、`Task`、`QualityGate`、`Review`、`Approval` 分别管理状态，禁止一个 `stage` 字段承担全部语义。
4. DeepSeek Harness 是 Agent Runtime，不是业务编排器，也不是业务数据库。
5. 所有状态写入经过 Domain Command；所有远程副作用经过 Outbox/Effects；所有执行都可审计、恢复和幂等重放。
6. AI Review 与人类 Review 分离；Review 绑定不可变 PatchSet/Commit SHA。
7. 任何自动化发布都必须经过显式质量门；合并、上游提交和发布权限默认由人类掌握。
8. 第一阶段先把当前 Issue 自动修复流程作为 `llvm.issue-fix` 工作流迁移，不先做全量多 Agent 并发。

## 当前项目基线（已检查）

现有项目已经具备：GitHub Issue 轮询、内部 Inbox、Ticket 复合 ID、Engine 单写者、事件派生 Stage、Planner/Tick、GitLab 分支与 MR、Worktree、独立 Gate/Worker/Checker、Review note/Webhook、Effects 写前队列、恢复机制、Memory、通知和 Dashboard API/UI。

在上传的源码包中执行 `npm test`，结果为 **160 tests / 160 pass / 0 fail**。这只是当前单元与模拟集成测试基线，不代表生产环境端到端、真实 Harness、GitLab、LLVM 构建链已完成验收。

## 设计状态标记

- **Existing**：源码中已存在并通过现有测试覆盖的能力。
- **Refactor**：现有能力需要改变领域边界或数据结构。
- **New**：目标平台新增能力。
- **Later**：不纳入第一个可用版本。

本文是目标设计基线。实施前仍需对 DSH 实际版本的 API/事件契约、GitLab 版本与权限、LLVM CI 环境进行集成验证。

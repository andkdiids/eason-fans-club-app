# Expo HAS CHANGED

Read the exact versioned docs at https://docs.expo.dev/versions/v57.0.0/ before writing any code.

# 私家E院 APP 项目规则

开发前读取 [项目状态](docs/PROJECT_STATE.md)，核实 Git 分支、HEAD 和工作区状态，保留所有既有修改。冲突时以可验证的代码和 Git 为准并报告。按任务需要查阅 [架构](docs/ARCHITECTURE.md)、[接口契约](docs/API_CONTRACTS.md)、[发布历史](docs/RELEASE_HISTORY.md) 和 [决策](docs/DECISIONS.md)。

APP 仓库为 `andkdiids/eason-fans-club-app`，Web 仓库为 `andkdiids/EasonFansClub`。帖子定时发布属于帖子系统；活动中心负责活动列表、详情、报名、取消报名、我的报名、话题活动、抽奖结果及通知跳转。不得将帖子定时发布归类为活动定时发布。

APP 开发不自动转为 Web 生产部署。未经授权不得修改 Web 仓库、数据库或生产环境，不得升级版本号、发布 APK 或合并 PR。保留用户未提交内容；不得使用 git reset --hard、git clean 或覆盖已有成果。

任务结束时，在实际进度发生变化时更新项目状态并记录证据及未完成事项；重要需求变更记录到决策，版本变化记录到发布历史，API 契约变化记录到接口文档。保留历史，不伪造验证结果，不把计划或 mock 测试当成真实环境或真机验收。仅在相关内容发生变化时更新，避免无意义修改。

遵循现有 Expo / React Native 架构，修改前检查相关代码和测试，优先复用组件与 API；按改动运行适当的 `npm run typecheck`、`npm run lint`、`npm test`。项目级技能位于 `.agents/skills/`。

## 长期默认发布规范（2026-11-13，管理员确认）

开始任何开发或发布任务时，先遵循 [默认开发与正式发布流程](docs/RELEASE_PROCESS.md)。普通发布沿用现有已验证的 PR/CI → 正式 Web 部署与必要迁移/Worker 维护恢复 → 正式签名 APK/COS 完整回读 → Version API CAS → 验收流程。

不得擅自新增人工备份/PITR/恢复演练证明、附加 TLS 身份要求、重复严格只读预检、一次性风险接受、重复人工审批或功能相同的工作流；历史诊断与旧 RC 审计不自动成为后续版本发布门禁。保留现有正常 CI、部署锁、目标 SHA 校验及 CAS、迁移失败保护、Worker 协议、应用回滚、正式签名与版本 CAS。尊重实际数据库安全策略、强制审批和真实不可逆数据风险；具体任务中的既有明确发布授权持续有效，无需逐步重复询问。保留所有用户未提交内容，仅做与当前业务或真实故障直接必要的修改。

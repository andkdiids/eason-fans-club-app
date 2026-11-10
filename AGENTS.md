# Expo HAS CHANGED

Read the exact versioned docs at https://docs.expo.dev/versions/v57.0.0/ before writing any code.

# 私家E院 APP 项目规则

开发前读取 [项目状态](docs/PROJECT_STATE.md)，核实 Git 分支、HEAD 和工作区状态，保留所有既有修改。冲突时以可验证的代码和 Git 为准并报告。按任务需要查阅 [架构](docs/ARCHITECTURE.md)、[接口契约](docs/API_CONTRACTS.md)、[发布历史](docs/RELEASE_HISTORY.md) 和 [决策](docs/DECISIONS.md)。

APP 仓库为 `andkdiids/eason-fans-club-app`，Web 仓库为 `andkdiids/EasonFansClub`。帖子定时发布属于帖子系统；活动中心负责活动列表、详情、报名、取消报名、我的报名、话题活动、抽奖结果及通知跳转。不得将帖子定时发布归类为活动定时发布。

APP 开发不自动转为 Web 生产部署。未经授权不得修改 Web 仓库、数据库或生产环境，不得升级版本号、发布 APK 或合并 PR。保留用户未提交内容；不得使用 git reset --hard、git clean 或覆盖已有成果。

任务结束时，在实际进度发生变化时更新项目状态并记录证据及未完成事项；重要需求变更记录到决策，版本变化记录到发布历史，API 契约变化记录到接口文档。保留历史，不伪造验证结果，不把计划或 mock 测试当成真实环境或真机验收。仅在相关内容发生变化时更新，避免无意义修改。

遵循现有 Expo / React Native 架构，修改前检查相关代码和测试，优先复用组件与 API；按改动运行适当的 `npm run typecheck`、`npm run lint`、`npm test`。项目级技能位于 `.agents/skills/`。

# APP 架构

初始化快照 2026-11-10；以代码为准。

- `package.json`：Expo SDK 57、React Native 0.86.3、React 19、TypeScript 6；入口 `expo-router/entry`。
- `app/`：Expo Router 页面；`event-center/` 为活动中心，`activities/` 为话题活动，`scheduled-posts.tsx` 为帖子定时发布，`post/`、`topic/` 等为其他路由。
- `src/api/`：HTTP 客户端及领域 API；`event-center.ts` 调用普通活动接口并复用 `activities.ts` 的话题参与记录。
- `src/auth/` 管理认证；`src/components/` 共用组件，`src/features/` 领域功能，`src/lib/` 工具和业务规则，`src/theme/` 主题，`src/types/` 类型。
- `tests/` 使用 `tsx --test`；`modules/` 包含原生模块；`plugins/` 是 Expo 配置插件。`app.json` 定义原生应用配置。
- 原生页面通过 HTTPS API 对接后端；认证、错误与刷新逻辑以 `src/api/client.ts` 和 `src/auth/` 实现为准。APP 不直接连接数据库。

参见 [接口契约](API_CONTRACTS.md)、[状态](PROJECT_STATE.md)。现有 `README.md` 含旧阶段信息，遇冲突须核查代码。

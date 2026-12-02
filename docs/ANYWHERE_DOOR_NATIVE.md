# 随意门原生接入 V1

2026-12-02；开发候选，禁止据此推断已部署或正式 APK 已发布。

## 审计及功能对照

| 能力 | Web 既有规则 | Android 实现 |
| --- | --- | --- |
| 入口 | `/anywhere-door`，登录和开放状态检查 | 首页及 E院中心 Registry，原生路由；不增加 Tab 或每日挂号项 |
| 信息流 | READY；publishedAt/id 降序；opaque cursor | 原生 FlatList，同一 API；分页、下拉刷新、空态、错误重试 |
| 媒体 | 后台同步及本地化 | 手机只读取 ECFC API/媒体域；图片 contain、多图切换、原生 expo-video；后台暂停 |
| 详情 | 同一 SocialPost | 原生详情；动态和评论分别滚动，评论数量不撑高媒体区域 |
| 点赞 | 唯一用户/帖子；旧 Web POST 切换 | 显式目标状态，串行写入，可安全重试；列表/详情同步 |
| 评论 | 300 graphemes，内容审核 | 服务端统一校验；Hermes 无 Segmenter 时仅展示近似计数，不误拦合法表情 |
| 回复 | 一级楼中楼，游标分页 | 根评论/回复分别加载；保留既有层级限制 |
| 删除 | 作者或现有后台权限 | 使用服务端 canDelete 投影和 DELETE；删除后失效并刷新关联缓存 |
| 通知 | 现有 REPLY，`#comment-<id>` | 同一通知类型，原生帖子及评论定位，可返回通知页；不发明点赞通知 |
| 分享 | `/anywhere-door/<id>` | Android 原生 Share，分享现有站内地址 |
| 账户切换 | 服务端权限 | 按账户/会话隔离缓存，旧请求不得写入新账户页面 |

Web 首页、详情实际需要登录。Android 按该规则实现；不把单独评论 GET 的宽松浏览权限扩展成匿名信息流。

## API 契约及部署依赖

Web 配套 [PR #235](https://github.com/andkdiids/EasonFansClub/pull/235) 必须先集成；本仓库 [PR #46](https://github.com/andkdiids/eason-fans-club-app/pull/46)。App 不会回退为 WebView。

| 请求 | 既有响应/新增可选能力 |
| --- | --- |
| GET `/api/anywhere-door?limit=20&cursor=...` | `{items,nextCursor}`；Cookie / Bearer；READY 过滤和排序不变 |
| GET `/api/anywhere-door/:id?focus=:commentId` | `{post}`；可选 `focusComment` 返回通知目标根评论及指定回复，避免依赖第一页 |
| GET `/api/anywhere-door/:id/comments?limit=20&cursor=...&parentId=...` | `{comments,nextCursor,replyCount}`；显式传 limit，保持既有分页契约 |
| POST `/api/anywhere-door/:id/like` | `{liked:boolean}` 为目标状态，返回 `{liked,likeCount}`；无 body 的旧 Web 切换不变 |
| POST `/api/anywhere-door/:id/comments` | `{content,parentId?}`，可选 `Idempotency-Key`；201 返回原评论；同 key 不同内容/已删内容 409 |
| DELETE `/api/anywhere-door/comments/:id` | 既有作者/后台权限及软删除，不修改规则 |

App 将用户/帖子/父评论/正文摘要映射到 SecureStore 中的随机提交标识；不存正文或凭据。提交响应丢失、重启后重试复用原 key，成功后移除。服务端使用现有评论主键实现幂等，不新增数据库模型。Cookie CSRF、Bearer JWT、禁词、限流和禁用状态检查保留。

仅接受 API origin 和 `https://media.ecfc.fans` 的资源；外部 Instagram 地址不在手机打开。Instagram Worker、同步配置、代理和数据库模型均未修改。

## 验证证据

- 独立 MySQL 8.4.11 + 实际 Next HTTP：18 项通过，包括 Cookie/Bearer、401/403、READY/分页、8 路并发点赞、6 路幂等评论、真正丢响应代理重试、回复通知去重、删除及 Token 刷新。仅使用本地专用数据库和合成账号。
- Web 最新基线 TypeScript 通过，相关测试 38 项通过。
- Mobile 最终代码全量：953 项，926 通过，27 项既有跳过，0 失败；Hermes 无 Segmenter 和通知上下文定位均有针对性回归。
- Android 14 x86_64 诊断壳 `fans.ecfc.app.anywhereqa` 已独立构建安装，保留正式包；真实登录和随意门信息流已跑通。诊断包不交付为正式签名 Release。
- 测试媒体为本地合成图片/视频；不能据此宣称实际生产 Instagram 媒体或 ARM64 真机验收通过。

截图、逐项覆盖层级及未完成项见 [验收记录](ANYWHERE_DOOR_NATIVE_QA.md)。系统推送不属于本次新增协议；站内通知复用既有 REPLY。

## 交付边界

不升级版本号、不新增原生依赖、不修改数据库或同步服务、不合并、不部署、不上传正式 APK、不切换 Version API。两仓库独立草稿 PR 关联交付。

# 随意门 V1 候选验收记录

2026-12-02。仅交付 Draft PR，不等于整体验收完成或生产可用。

## 自动验证

| 项目 | 结果 | 范围 |
| --- | --- | --- |
| Mobile TypeScript | PASS | 最终原生代码 |
| Mobile ESLint | PASS | 变更文件无错误 |
| Mobile 全量测试 | PASS | 953 项；926 通过、27 项历史跳过、0 失败；没有新增 skip/only |
| 原生新增定向测试 | PASS | 21 项；真实组件代码使用原生模块夹具，不能代替设备结果 |
| Web TypeScript / 定向测试 | PASS | 38 项定向测试；最新集成基线另由 CI 核验 |
| Web 实际 HTTP + MySQL | PASS | 18 项，见 [结果](evidence/anywhere-door/api-contract-results.json)；专用本地 MySQL 8.4.11 |

Web CI：[46885833728](https://github.com/andkdiids/EasonFansClub/actions/runs/46885833728) 及隔离 MySQL [46885833735](https://github.com/andkdiids/EasonFansClub/actions/runs/46885833735) 已通过。Mobile 最终代码 CI：[46886817936](https://github.com/andkdiids/eason-fans-club-app/actions/runs/46886817936) 已通过。文档提交或同步新 main 后的 CI 以 PR 当前检查为准。

## 已实际执行的 Android 检查

Android 14 x86_64，诊断包 `fans.ecfc.app.anywhereqa`，通过 Metro 加载本分支代码；API 仅连接专用隔离库和合成账号。诊断壳原生构建基线是 master `5c64173`，原生依赖没有变化；不是可发布的正式签名 APK。

| 操作 | 实际证据 |
| --- | --- |
| 正常内测授权、账号登录 | 既有准入 API 和登录 API 成功；没有用验证页代替登录 |
| 信息流、详情、360dp 白天布局 | [信息流](evidence/anywhere-door/feed-360.png)、[详情](evidence/anywhere-door/detail-360.png) |
| 横图、竖图完整显示 | [竖图](evidence/anywhere-door/portrait-360.png)，contain，不裁切 |
| 原生视频播放 | [播放至 00:03](evidence/anywhere-door/video-playing-360.png)，不是只有海报按钮 |
| 独立评论区 | [评论](evidence/anywhere-door/comments-360.png)，媒体不随评论数量撑高 |
| 原生评论及重复点击 | 实际 POST 201；隔离数据库读取确认只生成一条匹配评论；输入成功后清空 |
| 作者删除 | 实际 DELETE 200，隔离库确认 deletedAt 非空；没有删除其他用户或生产数据 |
| 站内通知、目标定位、返回通知 | [目标回复](evidence/anywhere-door/notification-target-360.png)、[返回通知](evidence/anywhere-door/notification-return-360.png)；已有 REPLY 契约 |
| API 断连错误提示 | [断连](evidence/anywhere-door/offline-360.png)；保留已加载内容，提供重试 |
| 连接恢复及重试 | 恢复本地连接后信息流 GET 200；先前即时截图仍有旧错误，因此不把该截图当作错误提示消失的证明 |
| 进程重启、登录恢复及刷新 | 真实 refresh 与 me 均 200，随后恢复到已登录界面；不是正式版本覆盖升级测试 |

图片/视频均为本地测试图样，不能宣称生产 Instagram 资源、CDN 或 ARM64 真机已验收。

## 尚未完成的设备验收

- 390dp 与夜间主题的最终截图和布局确认：NOT_RUN。
- 原生系统分享面板真实弹出：NOT_VERIFIED；组件测试验证 Share 调用，但现有即时截图没有拍到系统面板。
- 原生回复、评论分页、快速点赞、后台恢复组合操作：接口/状态机或组件测试已覆盖相关规则，设备端逐项完整留证据仍待补齐。
- 断连恢复后错误文案实际消失及重新互动：接口已恢复，最终界面确认仍待补齐。
- ARM64、正式生产数据及正式 Release 包：本轮未执行。

共享模拟器后续被并行正式账号测试使用，停止向其发送交互。新建独立 AVD 后发生 Android System UI 无响应；宿主剩余内存最低约 220MB。保留系统事件及崩溃缓冲记录，停止该独立实例后可用内存回升约 2.5GB。不能把系统 UI ANR 算作 App 原生崩溃，也不能把不可可靠执行的用例标为 PASS。

继续验收需要：释放闲置模拟器/构建进程资源，或提供一个可独占的 Android 14 模拟器或授权设备。只使用隔离诊断包与合成账号，不占用并行正式账号环境。

## 已处理的问题及边界

- 实测 Hermes 不提供 Intl.Segmenter：已修复详情页构造异常；无支持时显示近似计数，精确 300 graphemes 仍由服务端判断。
- 评论准备重试标识期间切换账号：增加共享客户端会话版本检查，针对性测试确认不会发送旧草稿。
- 长评论列表自动定位不稳定：改为评论区顶部明确展示通知对应评论，普通评论顺序及分页不变。
- 最初测试媒体被登录中间件重定向：只修正夹具到既有公开 uploads 路径，没有开放新权限或改变同步规则。
- 四项构建脚本测试曾被本机权限策略拒绝；正常授权环境重跑通过，没有删除或放宽断言。

截图摘要及尺寸见 [manifest](evidence/anywhere-door/manifest.json)。未提交账号凭据、Token、Cookie、APK、Keystore、数据库或原始敏感日志。本轮无新增数据库模型/迁移、无 Instagram 后台变更、无版本号或生产发布变更。

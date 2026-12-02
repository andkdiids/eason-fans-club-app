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

## V1 交付时尚未完成的设备验收（V3 续接见下文）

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

## V3 独占设备验收（2026-12-03）

使用授权的 emulator-5560，未新开第二个模拟器。为降低宿主资源消耗，实际渲染尺寸为 390×844、160dpi，即 390dp；保留原有正式包数据，全部交互使用独立诊断包和合成账号。

| 项目 | 实际结果 |
| --- | --- |
| 390dp 白天布局、多图 contain | PASS；详情、竖图、固定评论输入区无遮挡 |
| 夜间模式 | PASS；详情、评论、输入框、系统分享及导航区域可读 |
| 原生系统分享 | PASS；真实 Intent Resolver 显示正文与帖子链接，取消后回原页面；没有向外发送内容 |
| 原生回复、本人删除 | PASS；真实请求、数据库回读及重复重试只产生一条回复；子回复不提供超出现有 Web 规则的更深回复入口 |
| 评论分页 | PASS；真实游标请求后设备滚动至“分页评论 24” |
| 连续点赞 | PASS；忙碌期间连续点击，用户/帖子仅一条点赞记录；取消可恢复 |
| 网络恢复 | PASS；断连显示错误，联网验证完成后重试成功，错误消失且状态正确 |
| 后台恢复、进程重启 | PASS；原页恢复，进程重启后合成账号恢复，实际 refresh/me 成功 |
| 账号切换草稿 | PASS；甲的未送出草稿在乙的输入框中为空，数据库没有该草稿；删除入口随身份变化 |
| 未登录限制及重新登录 | PASS；正常退出合成账号后直达随意门仍要求登录，未暴露互动；随后恢复甲账号 |
| 图片与原生视频组合 | PASS；实际播放、切换评论、系统分享、返回及后台恢复 |

中途发现新的 Fabric 原生 SIGSEGV，已按供应商原始上下文回补 screens #4413，并重新编译安装；详见 [独立稳定性记录](ANYWHERE_DOOR_V3_STABILITY.md)。修补后首次联网与断网启动正常，另有联网、断网、启动中断网三份完整进程/页面/恢复记录；视频、分享、账号及后台场景已复核，无新增原生崩溃记录。不将原始故障唯一根因视为已数学证明，也不把旧 GWP-ASan 风险决定扩大到本次故障。

12 张截图、逐图 SHA-256、诊断 APK 摘要及三份启动摘要见 [V3 manifest](evidence/anywhere-door/v3/manifest.json)。诊断包基于 native master 5c64173、功能提交 1dba13d 及官方 C++ 回补；不是最终正式签名 APK。后续 79594ec 仅预留 beta.39/code52 元数据；最终合并 HEAD 的 Release 构建、正式签名、安装升级与生产发布仍需独立执行。

1dba13d 的 Ubuntu Mobile CI [46966838130](https://github.com/andkdiids/eason-fans-club-app/actions/runs/46966838130) 通过：954 项，923 通过、31 跳过、0 失败。此前同平台 CI 为 953 项、922 通过、31 跳过；跳过未增加，新增回补测试实际通过。Ubuntu 比原 Windows 的 27 个历史跳过多四个既有 PowerShell 专用测试，不得将此平台差异视为本次新增 skip。

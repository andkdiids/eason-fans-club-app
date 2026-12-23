# 项目状态

初始化记录：2026-11-10。状态是快照，后续任务必须重新核实。

## 已验证的代码和 Git 事实

- APP：`andkdiids/eason-fans-club-app`，工作区 `E:\ECFC-activity-center`；分支 `feature/activity-center-rc14`，HEAD `d1cadd9ff702518a42c1a78401bc95fc56794c7a`；历史包含 `fccebf3`。远端跟踪分支为 `origin/feature/mobile-web-function-sync-20261109`。
- `app.json` 和 `package.json` 版本为 `1.0.0-beta.21`；`app.json` Android versionCode 33。RC13 对应关系为用户提供的信息；仅提交历史和当前配置已核实。
- 活动中心和帖子定时发布存在代码及测试；不据此推断功能或验收已完成。`README.md` 旧的“活动尚未实现”描述与现有代码冲突，需按代码核对。
- 初始化前已有 7 个未提交文件：`app/event-center/index.tsx`、`app/scheduled-posts.tsx`、`src/api/event-center.ts`、`src/lib/event-center-rules.ts`、`tests/event-center-rules.test.ts`、`tests/post-scheduling.test.ts`、`tests/sticker-event-center.test.ts`。须保留。
- 可用检查命令：`npm run typecheck`、`npm run lint`、`npm test`。本次文档初始化未执行应用测试、构建或真机 QA；没有声明通过。

## 已确认需求

见 [决策记录](DECISIONS.md)。帖子定时发布和活动中心边界不可混淆。

## 未验证与阻塞

真实后端接口部署及联调、现有改动的测试状态、RC13 构建签名及发布状态、RC14 真机 QA 均未在本次核实。历史集成文档是当时的候选状态，不代表当前线上状态。

## 后续计划

在授权的开发任务中检查现有改动，运行适当检查，核实接口及相关环境；按结果更新本页和相应记录。发布或生产操作需单独授权。

## RC14 本轮核验（2026-11-10）

- 工作区仍为 E:\ECFC-activity-center，分支 feature/activity-center-rc14，HEAD d1cadd9ff702518a42c1a78401bc95fc56794c7a；既有业务、测试、AGENTS、项目文档和四项 Skills 未提交，须继续保留。
- Android 主程序配置为 fans.ecfc.app、1.0.0-beta.21、versionCode 33；本轮未升级版本。
- 按 Mobile CI 的 tests/src 全量范围执行：792 项，765 通过、27 跳过、0 失败；TypeScript 通过；全仓 ESLint 0 errors、2 条既有 warning。
- 正式 Health 只读返回 release 80b62a5938aba4d2b50075ed0ed55da169c94f4d；Android Version API 返回 code33。未登录请求相关接口返回 401，不证明接口实现和认证业务联调通过。
- Expo Android prebuild 成功；首次 Debug 构建因 Gradle 9.3.1 下载超时失败。Release 签名证书与 APK 尚未验证。
- Windows 主机 ADB devices -l 返回空设备列表；未执行真机安装、覆盖升级或真实业务验收。
- Web 部署 Run 42665944018 因候选包含数据库 schema/migration 差异而被 skip-db 门禁拒绝；本轮没有部署 Web、修改数据库或发布 APK。
- 最终发布保持 BLOCKED：需要已授权的兼容服务端、可用测试账号和真机、可验证的原正式签名以及通过原生构建与受保护发布门禁。
- 正式签名文件使用现有 Windows 凭据只读核验：证书 SHA256 12954323F60A594D2AB69DCB93112E8EB0A63344B11C03DAB5FCCA51A3FCD52B，与 RC13 固定指纹一致；尚未完成 RC14 APK 验签。
- 用户表示真机验收由其上线后自行完成；本轮设备 QA 未执行，不得标记通过。
- Web main 的 Android staging 和版本配置工作流候选白名单只到 rc13；RC14 须先经正常流程扩展并保留安全门禁。
- 首次 Debug 构建还发现跳过依赖安装脚本导致 Skia Android 库缺失；从锁定包复制 36 个文件并校验 SHA256 后正在重试。

2026-11-10 只读提交对照：正式 Web SHA 80b62a5938aba4d2b50075ed0ed55da169c94f4d 到已合并候选 c2975f5f2af44064db82a8f3e4684d1af91de640 的差异显示 app/api/posts/scheduled/route.ts 和 app/api/activities/[activityId]/lottery-winners/route.ts 为新增文件；生产版本尚未更新到该候选。匿名 401 不能代替认证联调。
2026-11-10 最终本地核验：Android Debug 构建重试成功，包名 fans.ecfc.app、1.0.0-beta.21、code33，338489942 bytes，SHA256 F4E05BC5D875E2DD7153A17ABC6BB3CEBA7DD793E77135109A6D47F92709C089。仅为 Debug 构建，不是正式签名或安装验收。最终相关全量测试 793 项：766 通过、27 既有跳过、0 失败；TypeScript、最终修改文件 ESLint 和 Android JS 导出通过。修复了名单接口未开奖或结果不可用时不展示获奖者及个人结果的客户端保护。

## 2026-12-01 阿士匹灵门诊部原生接入

- 独立开发基线为 Mobile master ce6dc2569b4b46324a670eccebe6c5be2d19c1d3，Web main 与生产 Health 均为 6eaffde72669fab3bfd3de53244367417d876775。
- 新增原生门诊入口、病例列表和详情、挂号、问诊与回复、互动、举报、编辑、删除、日报、个人门诊、通知定位及管理搜索。接口见 API_CONTRACTS.md。
- 服务端复用现有门诊表和勋章体系；本轮范围为开发和隔离验收。

- 最终回归通过 Web 门诊与勋章用例 86 项，另有 9 项在独立 MySQL 开关开启后全部通过。Mobile 全量回归 905 项通过、27 项跳过、0 项失败。
- Chromium 360px、390px 页面通过。Android 模拟器在两个宽度验证列表、日报、个人门诊和返回，并实测激活、登录、病例发布、Web 回读编辑、删除状态、断网重试、站内通知定位及公开作者主页。
- 隔离 HTTP 与 MySQL 验证 Cookie、Bearer、过期、刷新、401、403、跨端会诊及回复、互动、举报、响应丢失重试、北京时间与勋章完整生命周期。
- Android 系统推送实际投递待验收。两条功能分支均为本地候选，远端推送和草稿 PR 待授权。

## 2026-12-02 随意门 Android 原生候选

基于远端 master 5c64173，独立 feature/anywhere-door-native。新增原生信息流、多媒体详情、评论/回复/删除、幂等互动、通知定位及系统分享。Web 配套 API 支持 Bearer，不增加数据库模型或同步规则。功能矩阵及验证边界见 [ANYWHERE_DOOR_NATIVE.md](ANYWHERE_DOOR_NATIVE.md)。本轮只交付草稿 PR，不合并、不部署、不发布 APK、不修改版本号。

## 2026-12-03 随意门 V3 设备验收
390dp、夜间、原生分享、回复/分页及网络恢复已取得设备证据。断网冷启动发现新的 Fabric 原生 SIGSEGV，已按官方 screens #4413 精确回补，重建及回归进行中；未发布。详见 [稳定性记录](ANYWHERE_DOOR_V3_STABILITY.md)。

V3 续接：官方 screens #4413 回补已重新编译安装；390dp、夜间、分享、回复/分页、网络恢复、后台、账号切换草稿和未登录限制均取得设备证据。三份额外启动对照均通过；原始崩溃保留，不宣称有限回归证明绝无故障。预留 beta.39/code52，公开 Version API 未切换。最终 Release 构建/正式升级及生产发布待执行。

## 2026-12-03 随意门 V4 Mobile 候选
独立 feature/anywhere-door-feed-v4 基于已上线 beta.39/code52。实现共享原生媒体首帧/单击原地播放、有界预加载及缓存、单播放实例协调、离屏/后台暂停、contain 居中、多图切换、矢量互动图标和原地评论预览/展开/分页/回复。未改依赖、原生库、版本号或数据库。
最新定向 29 项通过，TypeScript 和变更 ESLint 通过。隔离原生夹具取得 360dp/390dp、夜间、首帧、原地播放、评论分页和后台返回截图；样本缓存重启后无新增视频传输。夹具不替代真实生产媒体、账号权限或 API 联调。
负责人指定个人主页优先独占 E:/ECFC-WEB，本任务先完成 Mobile；Web 预览 API 改动已保存在既有 stash，未恢复或覆盖个人主页工作。负责人接受本轮默认头像，真实头像后续配置。完整边界见 ANYWHERE_DOOR_V4.md；当前仍为候选，未发布 V4、未切换 Version API。


## 2026-12-08 随意门 V4 恢复联调
现有 Mobile PR #47 继续复用，代码基线 83405aa，旧 CI 47063037314 为 933 PASS/31 SKIP/0 FAIL，另有 8 项原生测试通过；未重复旧 80 轮或 43 项认证回归。恢复检出与旧目录 838 文件一致，旧目录保留。
Web PR #243 已同步最新 main 并恢复 CI 旧产物覆盖修复，正在对最终集成 HEAD 执行必要 CI 和自包含临时 MySQL/HTTP 测试。原始真实媒体截图、录屏、原地回复/分页/本人删除证据保留；AAC 初始化错误及真实媒体缓存完整性仍未关闭，本轮没有可用设备，不伪造通过。
本轮不合并、不部署、不发布 APK、不切换 Version API。完整边界见 ANYWHERE_DOOR_V4.md 最新续接节。


## 2026-12-10 顺大师留言 P0 调查
独立 hotfix/shun-master-message-crash-v1，基线正式 beta.40/code53 的 6bf5b6d。源码、Web 对照和历史变更审计完成；新增测试证明返回后重新打开留言会清空草稿，已最小修复顺取及抓捕两个入口。原生闪退根因仍 UNKNOWN，不将草稿修复称为闪退修复。新增30轮隔离组件循环不替代设备/Release验收；设备系统ANR和宿主资源/ADB超时单独保留。详见 SHUN_MESSAGE_CRASH_HOTFIX_V1.md。未发布、未修改后端或账务规则。

续查捕获原生 Worklets UI 错误：发送后动画调用普通JS辅助函数 beat()，堆栈位于 ShunLetterSendAnimation.tsx:79。补 worklet 指令，实际 Babel/跨 realm 回归由6失败变6通过，相关33测试通过；30轮原生隔离与最终Release验证进行中，尚未发布。仅点击打开输入框的原报告触发仍未复现，不能将两者完全等同。

## 2026-12-20 实况照片降级 P0（App 候选）

- 缺少、无法核验或损坏的动态配对资源不再丢弃可读取的静态封面；独立选项互不影响。动态处理失败或到达截止时间时，继续走现有普通图片上传，并清理本次可确认的无效实况任务和临时文件。
- 已成功降级的图片只以普通图片地址写入草稿；随有效实况选择时保留原有实况播放路径。未修改布局、图片质量标准、应用版本或正式数据。
- 验证：原生选择、封面及 API 定向测试 7 项、发布器上传函数 2 项通过；改动文件 ESLint、TypeScript 通过。属于合成测试，未完成 iOS/Android 真机和正式环境验收；正式 App 当前未提供普通独立视频的发布入口，此处未改范围。

## 2026-12-20 草稿生命周期 V2 App 候选

- Android/iOS 共用原生草稿箱：单/批删、全选/取消、长按管理、指定文案确认，只在精确删除回执或已删除终态后更新。处理中不删；失败保留，跨账号不共享缓存。
- App 重新进入、回到前台、Web 联网事件及原生前台有界重读同步。编辑保存绑定草稿及版本，丢回执先重试原快照；发布需明确草稿终态，不执行裸删除或自动迁移旧记录。旧端点始终只走兼容路径，不开启 V2 删除。
- 需要 Web #516 服务端及后续 Web 客户端先通过联调；App #50 的实况回退单独保留。原生发布器不擅自省略其无法编辑的视频、混排、贴纸及私密等网页草稿属性。历史残留及媒体清理由 Web 另行验证；本地不访问真实账号、数据库或媒体，不推正式 APK。

## 2026-12-23 草稿生命周期 V2 App 续接

- PR #51 原 HEAD 703e1a205 的 Mobile CI 50567559712 已通过。官方 master 4a5294c735de2c335d3d2f79cb0d569376453d1b（beta.43/code56，含原生口令红包 #53）已无冲突合入候选；草稿修改范围仍为原有 13 个文件，无版本号或签名变更。
- 最新集成基线 bf3b1009bc5c887c2e81a85baa44dd79e5e87650：草稿真实组件/逻辑、Phase4、Profile 及原生红包定向回归 38/38 通过，TypeScript 与变更 ESLint 通过。隔离夹具不代替真实跨端 HTTP、真机或生产验收。Web #516/#517/#518 仍待合并、联调与分阶段开关发布；本轮不启用正式删除、改真实草稿或发布 APK。

- 续接审计补齐了旧单例与 V2 草稿并存时的长按、全选/取消全选和单删。只有确认后按原 ID/version 迁移旧草稿，并随其他已选项按精确批次删除；迁移版本不符则不发送 DELETE，已确认终态不能被陈旧列表复活。新增真实组件四场景及 127.0.0.1 HTTP 隔离夹具（Web #516 序列化形状，真实 Native ApiClient/Bearer；不是 Web 服务端或真机），验证另一 owner 不可见/不可删、过期版本拒绝、丢响应查询终态及幂等重试只删除一次。最终 42/42 定向回归、TypeScript 和修改文件 ESLint 通过。

### 2026-12-23 — Native original GIF and authorized badge motion candidate
- Based on beta.43 official master; no version or signing change.
- Profile avatar/background and rich-text inline media offer explicit original GIF selection (quality 1, no crop), validate GIF87a/GIF89a and pass selected file bytes to existing multipart APIs. Ordinary crop/quality remains unchanged.
- Standard post picker explicitly disables crop. Detail-only motion uses existing server hasMotion/visibility/ownership gates and authenticated motion endpoint; gallery keeps server poster. Focus/session change discards late motion responses; errors use static poster.
- This is not proof of animated WebP playback, combined native detail GIF+foil, exact OS picker/device decoding, or true-device performance; native ordinary badge detail previously had no foil. Existing Skia foil rendering elsewhere is unchanged. No production API change or APK publish.
### Native dynamic visual follow-up for #54
- Authorized public owned badge viewer now uses Skia native animated codec and a dedicated per-frame clock rather than the stock fixed-first-duration hook. The first frame is shown before decoding next; currentFrameDuration and native -1 termination are respected, encoded loop/disposal managed by Skia. Same shared decoded frame is painted and used for the existing specular alpha mask; existing viewer aura, stars, tilt, static gallery and draw logic preserved. Background pauses; focus loss, closing, or account generation change invalidates the source.
- Profile avatar frame reads only the server public equipped-frame map for the exact UID; uses existing Web placement formula and native transparent contain image. Android Expo prebuild enables the Fresco gif/webp/animated-webp codecs. No new service, no production or version changes.
- Deterministic simulated native-codec frame clock tests cover uneven delays/first frame/repetition/end; UID and placement tests cover invalid or missing frames; actual device decoding/animated alpha visual review, animated WebP on iOS, all avatar surfaces and Web-specific custom frame effect templates are not validated.
- Exact remote 1fd31a4 Mobile checks run 51156099704 passed Android generate/native compilation, TypeScript and lint but failed full tests. Local exact-tree run reproduced one failure: beta8-artwork-motion's whole-material no-state-update assertion matched the newly named setter used only for an authorization response. The authorization lifecycle is now a dedicated focus/session hook (no frame/timer scheduling); original regression assertion remains unchanged. Added runtime hook test for stale account detail, unfocused motion fetch, valid response and account-key invalidation.
- #54 后续候选基于已保护合并的 #51 配置（1.0.0-beta.44/code57）；发帖富文本保留原图 GIF 入口与草稿提交未决时禁止编辑的条件。既有 beta44 正式制品仍只包含草稿生命周期；这条候选没有用于发布。 本地 TypeScript 及原生动态素材、草稿管理和发表回执定向测试 20/20 通过；不代表 iOS/Android 真机视觉体验通过。

## 2026-12-19 创作者收益 App V2 候选
- 原生「贝多芬与我」增加本人收益入口；站内收益通知将 Web 的固定目标映射到同一原生页面，不传入创作者 UID。
- 复用当前 App 认证会话和 Web 本人收益只读接口；旧版或不可用后端显示明确提示，不展示虚假零余额。需要对应 Web 版本支持 Bearer。
- 未推送、未构建正式 APK、未修改线上版本。Android/iOS 真机及正式联调待验；本地检查以提交记录为准。
- 本地定向 31/31、全仓 TypeScript 与变更 ESLint 通过。含收益页组件夹具，检查账号切换丢弃旧回包及 401/404 重试；不是物理设备验收。

## 2026-12-23 创作者收益 App V2 续接

- #49 ec602703 原 CI 50497132104 通过；当前官方 master 4a5294c（App beta.43/code56）已合入，保持 #50 实况降级和 #53 原生口令红包，不含草稿 #51 或其他业务。正式 Web #502 接口 owner-only，复用真实字段完善月度额度、每周预计、待发/结余、作品/日期/结算分页和底薪账本状态显示。
- 新增实际原生组件验证（旧回包隔离、401/404 重试、正确额度、筛选及分页）和真实 localhost HTTP 读接口夹具（合成 Bearer、#502 wire 格式，无正式用户）。定向含原生口令红包与实况降级 32/32，TypeScript 与变更 ESLint 通过。待最终托管 CI、正式认证联调和真机验收；未发布 APK、改版本、发放奖励或更改账务。

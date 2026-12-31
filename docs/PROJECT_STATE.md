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

### 天使的礼物 Android CD 收藏室
独立分支 feature/angel-gift-native-v1。见 ANGEL_CD.md。66 项定向测试通过。Android 14 x86_64 隔离样本验证开盒、批量结果、试听生命周期，未验证生产授权媒体和真机帧率。无生产抽奖。


## 2026-12-25 天使的礼物 V5 最终交付候选

- 保留 a240c43 的全部已验收成果；新增柜体纵深、盒脊印刷、清透盒盖、托盘中心及原始 GIF 上的 Alpha 蒙版烫金；真实采样声纹移到音量左侧，不改变音频权限、播放生命周期或抽奖业务。
- 正式 Version API 当前 beta.44/code57，候选递增 beta.45/code58；Ubuntu Release CI 使用仅本次构建的候选证书，不把官方签名凭据上传 GitHub，正式 APK 由现有本地证书签名并复核。暂未正式发布。
- 真机流畅度、60FPS、最终视觉、运营曲库播放/声纹为 PENDING_OWNER_ACCEPTANCE；资金安全、正式签名、安装启动、最终 HEAD CI 必须通过。

## 2026-12-26 · Android beta.46 / code59 联合候选

PR #59 包含 #58 的 10c4d6c 和声纹、唱片池修复 e18e0e9。版本递增前的 CI 51927063063 通过。等待新提交检查、合并后构建、正式签名及升级验证。尚未切换公开版本。运营曲目声纹、真机帧率及最终视觉待负责人验收。


## 2026-12-28 · 執藥風雲榜 Android 独立候选

- 基线正式 master 8c8ee403266358b5d1695bc8b192a386e22ae580（beta.47），独立 feature/angel-gift-ranking-v1，不修改 V9 #61 的工作树、版本或已有 CD 开奖/播放效果。新增榜单、往期/历史积分和本人执药档案原生页面及两枚紧凑入口。复用现有认证客户端、主题、公开头像及佩戴原始框资源，入口在服务未启用时隐藏。
- 本地 TypeScript 通过，变更文件 ESLint 0 error/0 warning，三条定向接口断言通过（账号认证、真实排序/并列、隐藏字段和未知分母、错误码、头像框来源和位置）。均为工程及合成接口验收，不是正式真实用户数据、模拟器或物理设备验收。
- 尚未公开：Web 新 schema/历史回溯及启用需完成，App 整体 CI、实际模拟器/安装启动和正式签名 APK/Version API 必须按照原发布流程核验。物理设备最终视觉/流畅度与运营真实音乐体验为 PENDING_OWNER_ACCEPTANCE。未调整签名、版本号、概率、资产或媒体播放规则。

## 2026-12-28 執藥風雲榜 V2 候選同期核驗

- 獨立 `feature/angel-gift-ranking-v1` / Mobile PR #62，基於原候選 c038e1c。按管理員07:15–07:27更新：歷史實際次數回退、有真參與即顯示清楚標註的參考排名、積分旁有效執藥次數、未知證據顯示與個人名次。沿用原Bearer服務端權威計算，僅適配新增可選字段；舊契約仍可讀。
- 本輪本機TypeScript、定向ESLint、排名契約4/4通過。尚未合併、重新正式簽名構建、發布或真機驗收；V9 #61及正式版本號不變，不搶占其工作樹。

## 2026-12-28 執藥風雲榜 V3 候選

- 我的排名复用列表行置于榜首，两个榜单统一，隐藏历史资料不足文案；可选 my.user 只限当前登录身份，与旧服务端兼容。用户切换仍按 sessionGeneration 隔离。真实本地契约5/5、TypeScript、定向ESLint通过。未合并、未构建签名APK、未发布；#62远端CI仍受GitHub账单限制，保持现有正式版本及V9工作树不变。

## 2026-12-28 執藥風雲榜 V3.1 候選

- 同步无积分历史总榜、实际历史持有进度、集齐/参与及清晰排行规则；保持服务端排序和多账号隔离。新增可选字段兼容旧版本，真实本地契约6/6、TypeScript及定向ESLint通过。#62尚未合并或构建签名APK，既有GitHub账单门槛和V9分支保持不变。

## 2026-12-29 執藥風雲榜 V9 基线接续

- 本分支合并正式 Android Beta.48 / code61 的 master 9552efe45c1be250d95a6a1a501507136183636e。唯一冲突 AngelGiftScreen.tsx 以 V9 正式实现为准，仅重新接入两个原有榜单入口；执药、结算、开盒及确认期间不可跳转，未改变动画或资产规则。
- 本地实际 23 项榜单、执药确认、原生 API 及 V8 回归测试通过；变更文件 ESLint 通过。本地 node_modules 是旧 V7 Junction，缺新锁定的 react-native-webview，TypeScript 未通过（缺模块及派生类型），由干净 CI 安装最新锁文件后重新验证。未发布新版 APK，未进行真机或生产登录验收。

## 2026-12-28 原生帖子静态封面接续 V8

- 正式 Android Beta.47 / code60 已通过双域版本接口核验。既有独立封面候选 #57 合并公开 Mobile master `8c8ee403266358b5d1695bc8b192a386e22ae580`，没有冲突、未修改 V8 业务或版本号；相对最新 master 只保留原封面/测试变更。
- 本机针对封面、安全来源、LiveMedia 运行及旧界面防回归 12/12 通过，TypeScript 通过。真实授权测试账户及物理设备体验仍待确认；不得标为已验收。最终 PR CI、正式 APK 构建、签名与发布仍未完成。
## 2026-12-29 原生帖子封面接续 V9

- 已无冲突合入正式 Beta.48 / code61 master 9552efe45c1be250d95a6a1a501507136183636e；不改现有 CD 及版本号。实际封面分辨、LiveMedia 运行、身份资源边界定向5项通过；干净完整Mobile/Ubuntu构建、正式签名及真实设备仍待验证。

## 2026-12-29 Android 執藥風雲榜緊湊布局候選

- 基線：已正式發布的 Beta.51 / code64，Mobile master 56af2c9946c0b4f5e58b4375f5eb8223d7637f78。獨立分支 `fix/angel-gift-ranking-compact-native`。
- 榜單及個人檔案採用固定列、相同自己的排名行、緊湊分段及統一統計單元；保留原 API、身份隔離、服務端排行、隱藏收藏口徑及頭像框比例。未改執藥、聲音、動畫、版號、獎勵及資料庫。
- 定向列寬（320/360/390及更寬）、排行榜API、入口回歸共10項通過，TypeScript及定向ESLint通過。專用唯讀Android模擬器合成資料真實檢查已通過320/360/390寬度×深淺色6組：表頭及我的排名位置、幸災樂禍/黑面、歷史總榜和檔案均正常。真機體驗及正式發布仍待驗證。

### Native rack scroll synchronization candidate (2026-12-29)
- Owner reported Beta.51 rack still oscillates and page drops frames. Use the native FlatList UI-runtime scroll value to translate the persistent rack inside a fixed list clip; no React geometry updates or WebView payload rebuilds per scroll frame. Preserve orbit, dimensions, content, and assets.
- TypeScript, lint and 16 targeted tests passed; synthetic offline Android bundle and QA-only APK built. Continuous device-frame evidence pending; no real-device FPS claim or official release.

- First actual 390x836 scroll video decoded 163 frames: 160 reliable template matches, peak relative slip 74px, P95 13px; NOT ACCEPTED. GFX on recorded QA run was 187 frames/100% jank/P95 200ms; no claim about physical device. Replace the idle overlay with the actual rack-sized WebView in native scroll content. Full reveal replaces the idle renderer, guarded mutually exclusive; preserve cursor and existing visual assets. Skip idle render loop during vertical scrolling, never while an active draw is rendering. Final TypeScript/lint/16 scoped tests pass; fresh actual continuous scroll and draw tests pending.

- Actual synthetic inline candidate 5e17db5: 390x836 151/151 independent decoded frame templates, 320x720 251/251, relative rack/native anchor drift 0px peak and P95 across 101/105px actual scroll; one complete single draw returned with synthetic balance 19993 and actual count1. Unrecorded GFX remains below target and Android secondary bind NPE requires independent review; no owner FPS claim. Follow-up removes unneeded UI-to-JS worklet dispatch and limits CD list notification cadence to 32ms (native scrolling itself remains unrestricted); visibility/start/end state updates only on transitions. TypeScript/lint/16 targeted tests passed; fresh frame and multi-draw acceptance pending.

- Further scroll performance: memoize low-frequency content JSON; scroll/paused update only the tiny scoped control payload via monotonic data revision/control seq, no repeated viewport ack or media/receipt JSON; preserve equal asset references and draw timeline, no motion asset reset on control. Synthetic 5 inlined images total 1,161,250 characters, unlike ordinary production URLs. Only write changed CSS and resize canvas when dimensions change. TypeScript, lint, 18 scoped tests passed; exact new merged/running QA still pending, not released.

### Android daily task share and scroll candidate (2026-12-29)
- Fix the missing native CONTENT_SHARE_ACTIVE callback through the existing authenticated Web endpoint; match successful native share dispatch/copy/confirmed in-app DM and protect the original account generation. No reward implementation change.
- Bound Today content within nested vertical ScrollView; retain horizontal tab pager.
- TypeScript, scoped ESLint, 28 targeted navigation/share tests passed locally. Real isolated HTTP and small-screen gesture checks remain pending; not released.

- Actual isolated Android with product TodayPanel and same horizontal pager: 320x720 and 390x836 bottom/top and cross-tab gestures verified; mock task data only. Real share reward HTTP remains pending; no official release.

- Real isolated MySQL HTTP workflow 52535904328 verified native Bearer middleware and route, two accounts, lost committed response, concurrent duplicate and exactly one ledger award per account; official mobile PR 72 merged db97ba0.

- Exact 28a1218 renderer synthetic QA: 233+364=597 reliable frame templates, relative drift peak/P95 0px across 110/113px native scroll; 5-draw receipt verified with 35 fee, balance 19965. Ten-draw and final performance remain pending; no formal release.

### Android Beta.52 / code65 candidate (2026-12-29)
- Public baseline verified on both official domains: Beta.51/code64, min19, forceUpdate=false. Source merges #71 11f1b843 (ranking), #72 db97ba0 (daily share and scroll), #73 89ab6e04 (rack). Version/package metadata only; formal publication pending.
- Real isolated rack scroll: 597/597 reliable video frames, relative drift 0px, actual scroll 110/113px; separate five/ten draw receipts and return confirmed exact synthetic costs/counts. Real isolated daily share HTTP and both-screen navigation passed; compact ranking six layout combinations and direct archive catalog confirmed.
- Same-AVD performance A/B/A P95 69/81/85ms, jank 36.67/50.12/56.36%; variability prevents claiming consistent improvement or 60FPS. Actual physical phone smoothness/visual acceptance pending owner. Clean isolated main process completed; formal signed APK install/start and final HEAD CI/build pending. Metadata 33 tests and TypeScript passed; do not prematurely publish.

### Native upload session fencing (2026-12-30)
- Reject a successful response from an old account after session generation changes, including a transport/body parser that ignores abort. Preserve native Bearer refresh and retry semantics.
- Protect the profile picker and save, feedback preparation/picker, post and Live Photo attachment picker, topic proof loops, concert photos and voice file read from an intervening account switch. No upload format, reward, or server permission change.
- 118 targeted native regressions including actual local HTTP draft lifecycle; TypeScript and scoped ESLint pass. Seven upload response race cases were simulated, not a real-device upload acceptance. Server profile/voice ingress correction is independent. Beethoven account-bound drafts and studio JSON save remain separate work. This candidate is not in Beta.52.
## Android avatar frames — independent draft (2026-12-30)

- Native collection, official offer and creator-market browsing; confirmed equipment, paid/series confirmation, account-scoped stored purchase intent and same-key receipt recovery. Uses existing Web transactional rules; no local balance or ownership mutation.
- Batched public equipped-frame display and original PNG layers, non-square source geometry, enlarged animated PNG preview and reduced-motion handling. Native built-in particle/mask effects parity, creator authoring and revenue surfaces remain pending; no claim of complete release.
- New authenticated Web routes are independently staged; actual cross-account MySQL/HTTP, purchase/series concurrency, emulator UI and official signed release are required before publication.
## Native notification voice direct reply (independent draft, 2026-12-30)
- Accepts only the server-projected enabled personal post-comment target; no inferred links or mutations for other notification categories. Reuses actual voice recorder, permission and upload idempotency, text rules, account fence and existing reply API.
- The compact composer does not mark a row read when opened; after confirmed reply it marks only that row and reorders it. Voice retry retains the original request key; ambiguous text result is not automatically retried. Critical-operation popup suppression and draft cleanup are retained. Targeted tests and full typecheck/lint required; actual device/voice and integrated release pending.

## Integrated Beta.53 / code66 release candidate (2026-12-30)
- Core Native PR #80 merged at 1749910d3060d4a1863305d5879ffe1b44c2ed9c; tree exactly matches reviewed 8ac300f1c3b9e13ed22826daf4a936f4278f992a. Mobile checks 1055 pass, 31 expected skips, 0 failures. Includes scoped upload session fencing, avatar frame collection/official offers/market/revenue, hidden badge progress, direct notification voice reply and account-bound creator project drafts.
- Required Web dependencies #695 and #696 deployed and observed; #696 901s dual-domain health/version/download and 1428 observed Nginx requests without 5xx. Production purchase/draft mutation was not performed on a personal account; isolated real HTTP/MySQL tests passed.
- Prepare metadata for 1.0.0-beta.53 / Android code66. Official final-HEAD build, formal existing signature, APK hash/full download, install/start and public Version API CAS are pending. Avatar frame authoring, real-device UX and additional visual fixes remain independent.

## Compact native workbench and private review images (independent Beta.54 candidate, 2026-12-30)
- Compact clinic, event center, redemption and Shun Master; entire clinic card accessible, nested action remains independent, compact item dialog includes explicit zero-item choice; no reward or draw changes.
- Home hero advances after programmatic scroll; independent Web #697 now returns eight ordered, valid images, 900s observation and 603 logged requests without 5xx. Own profile avatar opens an edit/change-avatar menu, with session-fenced picker and no visitor edit action.
- Private frame review images use exact approved first-party URLs, authenticated bounded byte requests, non-shared temp files, account-generation cleanup and no redirects. Web PR #698 required for authenticated native private frame reads; no new public media access.
- Synthetic Android 320 dark/360 light verification: clinic whole-card and list/detail, event/material content, small Shun dialog, no-item behavior, hero cycling and own/visitor avatar menu. Protected-image React lifecycle test exercises cross-account late replies and cleanup. Production private-image reads and physical-device experience are not yet accepted; do not publish this as part of Beta.53.

## Expo SDK57 native multipart compatibility (independent candidate, 2026-12-30)
- Actual Android Expo fetch serializer reproduced Unsupported FormDataPart implementation for legacy URI-only topic-proof and concert-photo uploads before a network request. Those two routes now pass a lazy bytes-capable file object retaining URI/name/MIME for the native fallback; original content is not recompressed and authentication is unchanged.
- Isolated synthetic Android: profile/background transport, content, feedback, Live Photo and raw voice successful serialization; topic and concert both old format reproduced and fixed format serialized exact original bytes, multipart filenames, MIME and multi-photo order. These are not real production user uploads. Dedicated server-side HTTP/MySQL test is staged independently.
- Maintain the existing generation fence, one-request semantics, and original auth/permission checks. Unit tests cover metadata and multi-file order; independent candidate is not in Beta.53.

## Native avatar frame creator (independent candidate, 2026-12-30)
- Reachable from the authenticated avatar-frame collection and Beethoven creator page. Reuses official PNG/JPEG/WebP source validation, original PNG alpha decoration and FrameDocument with free PNG or auto-crop, layer geometry and reordering; output is transparent 1024 PNG. Existing administrator GIF and dynamic frame rules remain unchanged.
- Account-scoped draft and private resource reads, idempotent save/submit with version and asset linkage, second confirmation requires an active yes/no AI declaration plus existing copyright statement. No automatic rejection or reward changes. Web PR #698 isolated real HTTP/MySQL confirmed private original bytes, owner/reviewer permissions and revocation, concurrent single save and submission, and AI declaration retained while pending.
- Isolated synthetic Android 320/360 editor and draft UI: empty/invalid AI prevented submission, return retained draft; actual UI input yes confirmed, one synthetic submit of 1024 RGBA PNG. Geometry and ownership tests and route checks are targeted. Native real-server authoring and physical device UX are pending, not part of Beta.53.
- After React lifecycle corrections, the exact revised editor passes scoped ESLint, TypeScript and 19 relevant tests. Rebuilt the separate synthetic QA package; actual Chinese AI declaration and single 1024 RGBA PNG submission pass, and actual layer coordinates moved (512,512) -> (705,650). The drag runner initially counted both rows; aligned XML coordinate recheck proves both values. Revised invalid/return UI run is pending; previous original editor case already passed.

## Native built-in avatar frame effects (independent candidate, 2026-12-30)
- Ported the 16 configured Web effect types, bounded normalizer, stable particle geometry and keyframe timing to native Skia vectors and gradients. The original frame art and PNG overlays are preserved with BACK/FRONT layering; alpha-masked orbit, metal sweep and aurora fail closed when the mask is unavailable. Configured custom public particle assets are not replaced with substitute artwork.
- One global native budget gives the priority avatar full animation, at most two other large avatars reduced animation, and other/dense avatars no independent animation. Background and reduced-motion stop animations; no business rule or asset changes. Single monotonic clock per active built-in compositor.
- Synthetic Android actual 16 effect selections and ring pixel motion verified (15 effects in the initial run, energy pulse across 15 additional real frames; all center unchanged). Final changed budget and mask were reverified: three active ring deltas 1731/2150/1964, fourth 0, all centers 0; masked orbit ring 2194 center 0. Four pure model/budget tests, local TypeScript and scoped lint passed. Physical device performance, exact visual parity of every administrator-configured custom image, and production experience remain pending; not included in Beta.53.

## Integrated Beta.54 / code67 release candidate (2026-12-30)
- Both production Version APIs still serve Beta.53 / code66, minimum19, forceUpdate=false. Prepare 1.0.0-beta.54 / code67 in PR #86.
- Native Today, ratings and Salon, compact daily/fee/packet/contacts/direct messages, avatar effects and market, draw handoff improvements. Web dependency PR #701 includes isolated real HTTP/MySQL validation. Final full CI, final-HEAD formal signature and upgrade/install, exact download checks, publication and observation are pending.


## Integrated Beta.55 / code68 candidate (2026-12-30)
- Public Version APIs on both domains still report Beta.54 / code67, minimum19 and forceUpdate=false. Candidate Beta.55 / code68 is not yet published.
- Integrates immediate neutral draw animation before authenticated receipt, verified GIF detail playback, compact market/event swipe, daily check-in messages and prescription distribution, media-first composer, profile collection return, Salon grid, Studio community/craft/export, game hub and museum, pinned plaza ordering and post action/comment controls.
- Local integrated TypeScript and 71 scoped tests passed on feature candidate. Required final CI, signed APK, real middleware HTTP security and production deployment/observation remain required. Physical-device visual/FPS and owner experience are pending.

## 2026-12-31 Beta.56 候选（尚未发布）

- 正式双域 Version API 仍为 1.0.0-beta.55 / code68 / forceUpdate=false；候选递增至 Beta.56 / code69，包名保持 fans.ecfc.app。不得在 Web 视频接口与社交通知分区上线、最终 HEAD CI 和正式签名/安装/下载校验之前切换正式版本。
- 整合用户反馈：新增普通视频发帖、好友私有备注和点赞/关注/评论三入口，通知直接回复键盘与表情图片，跳蚤市场同页横滑和紧凑卡片，勋章馆 GIF/主题修复，顺大师百宝箱、创作入口及主页关系修复。EasMusic 关闭崩溃已在离线模拟器复现并验证三次关闭/重新播放、换号与 WAV 导入；不等于最终包真机通过。
- CD 执药结果不再擦除最后一帧回到待机，保持已提交结果并在同层缓入回执；实际隔离浏览器单抽/五连/十连和减弱动态偏好四例通过，Android 320×640 合成账户实际等待 6.662 秒期间先运转，最终新药入柜金额 20,000→19,993，进程持续存活。资金/奖励/幂等不变，真机 FPS 及最终视觉仍 PENDING_OWNER_ACCEPTANCE。
- 尚缺最终合并 HEAD 完整检查、正式发布签名和安装/升级验证、正式 APK COS 读回与版本 CAS、15 分钟生产观察；Web 依赖 #718 及社交通知 scope 未上线前不能发布 Beta.56。

## 2026-12-31 Beta.57 / code70 candidate (not published)
- The two production Version APIs were read at 14:27 Beijing: Beta.56 / code69, min19, forceUpdate=false, APK SHA 910a9f0a2c77fa5e31343eaf7cd9b8517e0c6e01fc89f3d1aced3b48415727d9. Native master was verified remotely at 494ab3798679a3455d1d09bcf70f2d5d022df2ac.
- Candidate changes include compact avatar/menu and follow interactions, pinned-post masonry spacing, packet and homepage improvements, a centered transient load notice, bounded scoped display caches and permitted public image cache, selective cache clearing, social notification centering and account-avatar clipping, paper-plane prescription menu (same artwork), duplicate registration-calendar removal and aligned comment controls. Optional lunar birthday UI requires complete fields from the owner endpoint; it remains disabled with old servers.
- Targeted local tests and TypeScript are passing for the latest changes. Final full CI, real Web lunar-date migration and HTTP authorization, applicable AVD checks, signed APK/installation, immutable COS readback, Version API CAS, and 15-minute production observation are pending. Protected game audio remains subject to existing current-session authorization and anti-cheat rules. Physical-device visuals and performance remain PENDING_OWNER_ACCEPTANCE.

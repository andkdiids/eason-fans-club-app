# API 契约与联调

初始化快照 2026-11-10。下表描述客户端代码，不证明服务端已上线或真实环境联调通过。权威字段以 `src/api/event-center.ts`、`src/api/activities.ts` 及具体服务端版本为准。

| 客户端操作 | 方法和路径 | 客户端鉴权及主要契约 | 验证状态 |
| --- | --- | --- | --- |
| 活动列表 | GET `/api/activities` | type=ALL、status、page、pageSize；返回 activities、total、page、pageSize、pageCount；客户端未要求鉴权 | 代码已定义；本次未运行 mock 或真实联调 |
| 活动详情 | GET `/api/activities/{id}` | 客户端要求鉴权；activity、questions、registration、lotteries 及报名状态 | 同上 |
| 报名 | POST `/api/activities/{id}/register` | 鉴权；`{confirm: true, answers}`；报名状态和 registration | 同上 |
| 取消报名 | POST `/api/activities/{id}/register/cancel` | 鉴权；返回对象；具体错误码待核实 | 同上 |
| 我的普通报名 | GET `/api/activities/me/registrations` | 鉴权，page/pageSize；registrations、total、hasMore | 同上 |
| 话题参与 | GET `/api/activities/me/topic-participations` | `activitiesApi.mine`；普通与话题来源分别分页，合并总数不作为权威值 | 同上 |
| 抽奖公开获奖者 | GET `/api/activities/{id}/lottery-winners` | 客户端要求鉴权；lotteryId、page、pageSize，响应状态及 winners、total、totalPages | 同上 |

客户端解析失败会产生契约错误；网络、鉴权刷新和其他错误以 `src/api/client.ts` 为准。话题 V2 的历史服务端候选契约详见 [topic-activity-v2-integration.md](topic-activity-v2-integration.md)，其候选和历史状态不能作为当前部署证据。联调须逐项记录目标环境、服务端提交、参数、响应、鉴权、分页、错误与测试证据；后端缺失时提出具体需求，不擅自修改 Web 或生产环境。

## RC14 本轮核验（2026-11-10）

正式 Health 返回 Web SHA 80b62a5938aba4d2b50075ed0ed55da169c94f4d。对 GET /api/posts/scheduled、/api/activities/me/registrations、/api/activities/me/topic-participations 和 /api/activities 未带账号的只读请求均返回 401；这只证明该请求被要求认证，不能证明对应业务实现已部署或响应契约正确。未执行认证联调或生产数据写入。Web 部署 Run 42665944018 的 skip-db 门禁拒绝包含 schema/migration 差异的候选；不得以历史源码或 mock 结果代替线上联调。

2026-11-10 只读提交对照：正式 Web SHA 80b62a5938aba4d2b50075ed0ed55da169c94f4d 到已合并候选 c2975f5f2af44064db82a8f3e4684d1af91de640 的差异显示 app/api/posts/scheduled/route.ts 和 app/api/activities/[activityId]/lottery-winners/route.ts 为新增文件；生产版本尚未更新到该候选。匿名 401 不能代替认证联调。

## 活动扫码核销统一入口（2026-11-14，beta22/code35 开发）

个人主页扫一扫与活动中心扫一扫共用 `src/lib/qr-scan-routing.ts` 的活动核销解析。二维码只携带查询 token，不授予核销权限，也不直接核销。页面先读取 GET `/api/admin/mobile-capabilities`，查询和确认接口仍各自执行服务端 `activity_manage` 权限校验。

- POST `/api/admin/activities/checkin`：`{token}`，返回 `ok:true, scanOnly:true, token, activity, registration, user, entitlements`。activity 包含 id/title/coverUrl/startsAt/endsAt/locationName/locationAddress；user 包含公开 uid/nickname/avatarUrl。
- entitlements 是当前用户、当前活动的真实记录，type 为 ACTIVITY_REGISTRATION、MATERIAL 或 LOTTERY_PRIZE；每项包含 id/title/subtitle/quantity/status/redeemable/selectable/defaultSelected/requires/blockedReason。奖品可附 prizeType/rewardType/lotteryTitle/wonAt/fulfillmentStatus。物料数量取订单，中奖数量取中奖槽，不能把奖池总库存当成个人获奖数。虚拟奖品显示真实自动发放状态，不可现场选择。
- POST `/api/admin/activities/{activityId}/redemption-confirm`：`{token, entitlements:[{type,id}]}`。自定义确认弹窗冻结展示项与同一提交快照；服务器在同一事务内重新验证活动、用户、报名和每个项目，利用原有锁/条件状态更新保证重复或并发请求不重复发放，并保留操作审计。
- 签到不会隐式核销未选物料。需要先签到的实体奖品可与签到一并选择；取消签到选择时同步移除依赖它的奖品。失败保留详情和选择，允许安全重试。
- 无物料显示空状态，无中奖记录显示“未中奖”；不以二维码或前端预设构造物料/奖品。未授权用户显示权限不足，不展示他人核销信息。

本节为代码契约说明，不代表已完成生产或真机验收；最终发布和测试证据追加至发布历史。

## EasMUSIC 统一听歌统计（2026-11-17 开发）

`GET /api/music/listening`：当前认证用户 `{ok:true, stats:{todaySeconds,totalSeconds,onlineSeconds,localSeconds}}`。

`POST /api/music/listening`：`{events:[{eventId,source:"ONLINE"|"LOCAL",seconds,startedAt,endedAt}]}`，单条1至60整数秒、每批最多30条；时间ISO格式，秒数不得超过区间。响应包含 `acknowledgedEventIds`、`rejectedEventIds` 与同一统计结构。身份不从请求体获取。相同事件ID与内容重复提交只计一次；不同设备重叠区间不重复计入。

客户端只清除已确认事件；重叠拒绝项保存在本机独立归档并反馈，不伪装为同步成功。登录变化后不得用新账号上传旧账号待传事件。LOCAL 不发送文件名、URI、路径、音频、封面、曲库、文件指纹或在线歌曲ID。

实现和验证状态见 EASMUSIC_NATIVE.md；本节契约定义不代表生产已部署或真机已验收。

## 顺大师 V5 原生接入（2026-11-25，beta.25/code38 开发）

App 与服务端共用同一套规则：金额、概率、候选、正确答案、额外奖励与勋章门槛全部由服务端决定，客户端只提交选择并展示结果。

- `GET /api/shun-master/status`：`enabled, optedOut, balance, remaining, received, attempts, victimCap, goldenMinutes, serverNow`。
- `GET /api/shun-master/records?side=in|out&range=all|today|yesterday|week|date&record=&cursor=&windowAt=`：`records, focused, nextCursor, windowAt`。顺取记录含 `bonusAwarded`；被顺记录含 `hasLetter`；抓捕者侧记录含 `hasCaptureLetter`。
- `POST /api/shun-master/attempt`：`{requestId}`，幂等；响应丢失后用同一 `requestId` 重试不会重复结算。
- `POST /api/shun-master/capture/{id}/start`：返回 `{mode, candidates, serverNow, goldenUntil}`，或已结算记录 `{record}`。
- `POST /api/shun-master/capture/{id}/guess`：`{uid, mode}`；`MODE_CHANGED` 表示模式已切换，需重新取候选。
- `POST /api/shun-master/round/{id}/notify`：发送普通被顺通知（幂等）。
- `POST /api/shun-master/round/{id}/letter`：`{message}`，同一事务内落信与发通知；`SENT_LETTER` 为成功。
- `POST /api/shun-master/round/{id}/captured`：发送普通被抓通知（幂等）。
- `POST /api/shun-master/round/{id}/capture-letter`：`{message}`，抓捕成功后的反击留言；`SENT_LETTER` 为成功。
- `GET /api/shun-master/letter/{id}`、`GET /api/shun-master/capture-letter/{id}`：仅本人、仅已送达内容；不返回发送者身份（匿名信）或只返回公开投影（反击信）。
- `POST /api/shun-master/opt-out`：永久退出，不可逆；服务端同时阻止后续顺取与被顺。

留言两条链路共用 60 个码点上限，纯空白拒绝，违禁词由服务端校验。`ALREADY_NOTIFIED` 表示普通通知已发出，不能再补留言；客户端必须展示真实原因为「本次通知已发送」，不得显示「已送达」。

通知链接由服务端写入：匿名信为 `/shun-master?record=<roundId>&side=in&letter=1`；普通顺取/被抓通知不带 `letter`。App 只在 `record` 合法且 `letter` 存在时直接开信，否则仍走记录页或调查入口。

本节为代码契约说明；真实部署、隔离数据库与真机验收证据以发布历史为准。

## 顺大师每日开放时间（Web V6 契约，beta.26 接入）

`GET /api/shun-master/status` 额外返回服务端计算的开放窗口，App 只读取、不推导、不缓存业务判断：

```ts
openHours?: {
  openHoursEnabled: boolean   // 后台是否启用时间限制
  openTime: string            // 'HH:MM'，北京时间
  closeTime: string           // 'HH:MM'，左闭右开
  label: string               // '09:00–23:00'
  open: boolean               // 服务端当前是否开放
  nextOpenAt: string | null   // 下一次开放时刻（ISO），开放中为 null
}
serverNow: string             // 服务端时间基准
```

- 字段缺失（V6 之前）按「全天开放」处理，不得默认关闭页面。
- 新顺取在关闭时由服务端返回 `409 { code: 'SHUN_CLOSED', message, details: { openHours } }`；App 必须停止成功流程、刷新状态、展示早睡联盟提示，不使用本地余额或本地随机结果。
- 关闭只限制新的 `POST /attempt`。记录、调查、抓捕、追回、反击留言、匿名信、勋章与永久退出继续可用。
- 边界刷新使用 `serverNow` 对齐的定时器：休息中按 `nextOpenAt`，开放中按 `closeTime`；另外首次进入、下拉刷新、App 回到前台都会重新同步。
- 时间文案（`label`、开放时刻）全部来自后台配置，App 不写死 09:00/23:00。

## 帖子 Live 图（beta.37 开发）

- 复用 Web 的 `POST /api/media/live-photo`：带登录凭据上传原始封面、可选配对视频及稳定 `requestId`；服务端校验格式、大小并异步转码，同一请求标识和文件用于重试。
- 以 `GET /api/media/live-photo/{id}` 查询实际处理状态；只有 `READY` 才在帖子 `imageUrls` 中提交 `[[live-photo:{id}]]`。移除尚未关联的素材可使用 `POST /api/media/live-photo/{id}/cancel`。
- 显示使用同源受控的 `/api/media/live-photo/{id}/cover` 和 `/video`。受保护媒体附带会话凭据，服务端继续核验归属、发布和审核权限。公开图片与实况图共用原有排序和数量限制。
- 实况资源识别和 App 播放的自动化测试不能代替不同手机相册和播放器的设备验收；实际发布与验收状态以项目状态为准。

## 阿士匹灵门诊部

App 与 Web 共用门诊业务 API。App 使用现有认证客户端发送 Mobile Bearer Token，并沿用既有会话刷新机制。公开 Web 读取仍可匿名使用，Web 登录用户继续使用 Cookie。

| 接口 | 方法 | App 用途 |
| --- | --- | --- |
| /api/clinic（亦可用 /api/clinic/records） | GET, POST | 分类、排序、分页和挂号 |
| /api/clinic/{recordId} | GET, PATCH, DELETE | 病历详情、作者编辑正文和删除 |
| /api/clinic/{recordId}/consultations | GET, POST | 会诊、通过 parentId 回复 |
| /api/clinic/consultations/{consultationId} | PATCH, DELETE | 作者编辑正文和删除会诊 |
| /api/clinic/{recordId}/aspirin | POST, DELETE | 病历给药、撤回 |
| /api/clinic/consultations/{consultationId}/{aspirin\|mouthpiece} | POST, DELETE | 会诊给药、标记嘴替及撤回 |
| /api/clinic/reports | POST | 举报病历或会诊 |
| /api/clinic/me、/api/clinic/daily-report | GET | 我的门诊、北京时间日报 |
| /api/admin/clinic | GET, PATCH | 原有管理和举报处理；搜索使用 q 参数 |

- 编辑请求正文为 `{ content }`。服务器重新校验作者、公开状态、长度和内容，编辑会诊后触发勋章重新评估；客户端按服务端的 `canEdit` 展示编辑入口。
- 原生挂号、会诊、回复、举报发送 `Idempotency-Key`，当前表单对相同请求体重试沿用该键。服务端对相同用户和操作重放已提交结果。
- 病历详情通知使用 `/clinic/{recordId}?focus={consultationId}`，应用内通知与系统推送共用路由解析器。

## 随意门原生候选（2026-12-02）

完整接口表及旧 Web 兼容规则见 [ANYWHERE_DOOR_NATIVE.md](ANYWHERE_DOOR_NATIVE.md#api-契约及部署依赖)。复用 /api/anywhere-door；新增可选显式 liked、评论 Idempotency-Key 和详情 focus，不新增业务表。需要配套 Web API 先行集成；当前文档不代表生产已支持。

### V4 评论预览候选（2026-12-03，未部署）

Mobile 请求 GET `/api/anywhere-door?commentsPreview=1`，预期每项新增可选 `commentsPreview`（最多三条现有 DoorComment）及 `commentsPreviewNextCursor`。不携带参数的既有 Web/Cookie 行为不变；评论排序、分页、删除权限及写入幂等沿用原契约。详见 [V4 候选说明](ANYWHERE_DOOR_V4.md)。Web 配套为 PR #243，原基线已通过真实隔离 MySQL/HTTP 7 项验证；2026-12-08 同步最新 main 后由当前 CI 重新核验。未部署，不得据此宣称生产已具备预览字段。

### 草稿生命周期 V2（Web #516 候选配套）

- V2 需显式识别成功列表结构和写入开关；只对未知非精确读取识别明确关闭或旧版单例结构。写入、批删、发布均绑定版本；精确确认不退回旧版。
- 旧单例更新带原 ID 和版本，发布带原 ID、版本与时间，不发无条件删除。V2 发布保留相同的创建请求标识，直到明确收到处理结果；只在精确确认已发布后退出当前编辑。
- V2 批删单个请求至多 50 条并核对回执；较大选择分批，每批只按本次选中的原版本发送，未确认的条目保留。
- 需先同步受支持的 Web 和 App 版本再开放正式写入；暂无真实跨端和真机验收。

### 天使的礼物 CD 展示与抽奖收据
仅在返回 cdShelf 时启用收藏室。POST /api/angel-gift/draw-result 使用原 campaignId、drawCount、idempotencyKey，核对完整收据。仅明确 DRAW_RESULT_PENDING 时允许原键重试。POST /api/angel-gift/cd-preview 按 campaignId、prizeId 请求授权试听，限制同源、版本及有效期。见 ANGEL_CD.md。


## 2026-12-28 · 天使的礼物執藥風雲榜 Android 适配

Authenticated read-only routes, shared with Web/PWA: GET /api/angel-gift/ranking?scope=summary|period|history|archive. The summary contains real period/lifetime counts, period/history boards already contain server ranks (including ties), locked/unlocked scores and viewer rank, and archive is bound to the current authenticated account, never a supplied user ID. Hidden progress total may be null; do not infer hidden target names, count or song. The app retains only explicit contract fields, rejects malformed or negative counts and uses sessionGeneration to discard obsolete account responses. RANKING_DISABLED or unavailable summary hides new home entries until the service is actually available. GET /api/avatar-frames/equipped?uids=... returns only existing public display geometry and original image, queried once per board page (bounded 100). No balance, draw, reward or CD playback mutation is introduced.

### 天使的禮物歷史榜單 V2（2026-12-28）
現有已認證 `/api/angel-gift/ranking` 查詢新增兼容可選字段：`validDraws`（已結算有效黑面次數總和）、`historicalActualPeriods`、`historicalActual`、`reference`、`referenceUnsettled`、`my.referenceRank`、`my.rankReason`；未知 `complete` 與 `bestRank` 可以為 null。正式積分與參考排名分開，不將參考者當作正式已集齊或積分上榜，不在客戶端重算排名或歷史積分。

2026-12-28 V3：`my.user` 是已認證觀看者的可選公開身份，只供榜單同款置頂行；舊服務端缺該字段時使用當前登入身份。伺服器提供收藏優先參考排名，不在客戶端補人、重算積分或推斷隱藏款。

2026-12-28 V3.1：歷史進度可含 `basis: OWNERSHIP`、`ownedComplete`，及 `stats.periodOwnedComplete`；實際目前持有與首次集齊統計分開。歷史總榜不使用積分，幸災樂禍先集齊期數後有效執藥升序，黑面有效次數降序，客戶端不自行重排。舊契約仍可讀。

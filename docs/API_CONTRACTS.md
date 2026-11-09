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

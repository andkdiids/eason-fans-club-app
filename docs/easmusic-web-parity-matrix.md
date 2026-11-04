# EasMusic Web → App 对齐矩阵

审计基准：`C:\Users\Eason\Documents\私家E院\eason-fans-club` 中 Web 的 20 个 `/music` 与 `/ratings` 页面路由，以及 `app/api/music`、`app/api/ratings` 下 36 个公开/用户功能 route 文件（不含管理后台 API）。数据和权限以现有 Web/Server 为准；“App 状态”描述本功能分支实现覆盖，不代表已完成真实账号端到端或设备验收。

## WEB_FEATURE / WEB_ROUTE / WEB_API / AUTH_REQUIRED / SERVER_DATA_SOURCE / APP_EXISTING / APP_STATUS / APP_IMPLEMENTATION

| WEB_FEATURE | WEB_ROUTE | WEB_API | AUTH_REQUIRED | SERVER_DATA_SOURCE | APP_EXISTING | APP_STATUS | APP_IMPLEMENTATION |
|---|---|---|---|---|---|---|---|
| EasMusic 首页、精选专辑、鉴赏、巡演与现场 | `/music` | 首页数据由 Server 页面读取；移动使用 `/api/music/albums`, `/api/music/reviews`, `/api/music/live`, `/api/music/cassette` | 浏览公开内容不需要 | `MusicAlbum`, `MusicAlbumReview`, `MusicTour`, `MusicConcert`, `MusicSong` | Tab、专辑/鉴赏/现场卡片 | A | 原生首页；同一底部 Tab；磁带试听列表由本分支补齐 |
| 专辑档案与分页 | `/music/albums` | `/api/music/albums` | 否 | 已发布 `MusicAlbum` | 专辑列表 | A | 原生分页列表与共享图片组件 |
| 专辑详情、歌曲、收藏 | `/music/album/[id]` | `/api/music/albums/[albumId]`, `/api/music/albums/[albumId]/like` | 查看否；收藏是 | `MusicAlbum`, `MusicSong`, 用户 Like 状态 | 专辑详情、收藏 | A | 原生详情；收藏写回既有账号状态 |
| 歌曲详情、歌词、试听、喜欢 | `/music/song/[id]` | `/api/music/songs/[songId]`, `/playback`, `/like` | 查看/试听按 Web 播放策略；喜欢是 | `MusicSong`, `MusicAlbum`, 账号 Like | 歌曲详情、歌词、试听、喜欢 | A | 原生详情与共享播放器；播放 URL 只经 Server 预览授权返回 |
| 搜索歌曲、专辑、巡演、演出 | `/music` 搜索弹层 | `/api/music/search` | 否 | `MusicSong`, `MusicAlbum`, `MusicTour`, `MusicConcert` | 搜索页 | A | 按 Web 实际搜索范围显示结果，不增加歌单/艺人搜索 |
| 专辑鉴赏列表与详情 | `/music/reviews`, `/music/reviews/[reviewId]` | `/api/music/reviews`, `/api/music/reviews/[reviewId]`, `/interactions` | 浏览否；喜欢/收藏是 | `MusicAlbumReview`, 用户互动 | 鉴赏列表/详情 | A | 原生列表和详情，互动由 Server 保存 |
| 歌曲/专辑评分 | `/ratings`, `/ratings/songs/[songId]`, `/ratings/albums/[albumId]` | `/api/ratings/songs`, `/albums`, `/songs/[songId]`, `/albums/[albumId]` | 查看排名否；提交/编辑评分是 | `MusicSongRating`, `MusicAlbumRating`, 评论 | 评分榜与详情入口 | A | 原生评分详情与提交，复用 Server 校验 |
| 我的评分与评价 | `/ratings/me` | `/api/ratings/me`, `/api/ratings/reviews`, `/api/ratings/reviews/[reviewId]` | 是 | 当前用户评分与 `MusicRatingReview` | 我的评分 | A | 原生个人列表、发布/编辑/删除 |
| 公开评论与评论点赞 | 评分详情内评论 | `/api/ratings/public-comments`, `/api/ratings/reviews/[reviewId]/like` | 读取否；点赞是 | `MusicRatingReview`, 用户 Like | 公开评论页 | A | 分页/排序和 Server 权限写入 |
| 专辑鉴赏喜欢与收藏 | `/music/reviews/[reviewId]` | `/api/music/reviews/[reviewId]/interactions` | 是 | 用户与鉴赏互动记录 | 详情互动 | A | 同一 Server 互动端点 |
| 个人歌曲/专辑榜单 | `/ratings` 内个人榜单 | `/api/ratings/personal-ranking`, `/items`, `/items/[itemId]`, `/options`, `/order` | 是 | 用户个人排名与顺序 | 个人榜单 | A | 原生添加、移除、备注、排序 |
| 音乐目录搜索/榜单导航 | `/ratings` | `/api/ratings/songs`, `/albums` | 否 | 已发布歌曲/专辑与评分汇总 | 评分榜 | A | 原生筛选、分页、排名导航 |
| 巡演与演出档案 | `/music/live`, `/music/concerts` | `/api/music/live`, `/categories` | 否 | 已发布 `MusicTour`, `MusicConcert` | 现场页、巡演页 | A | 原生巡演和场次档案 |
| 巡演城市/场次详情、歌单、返场 | `/music/live/tours/[tourId]`, `/[city]`, `/[date]`, `/concerts/[concertId]`, `/music/concerts/[concertId]` | `/api/music/live/tours/[tourId]`, `/api/music/live/concerts/[concertId]` | 公开部分不需要 | `MusicTour`, `MusicConcert`, `MusicConcertSetlistItem`, highlights | 巡演/城市/场次/演出详情 | A | 原生 Expo Router 页面与 Server 数据 |
| 我的现场、观演记录 | `/music/live/me` | `/api/music/live/me`, `/me/concerts`, `/me/songs`, `/live/concerts/[concertId]/attendance` | 是 | 当前用户 `UserMusicConcert`, 曲目统计 | 我的现场 | A | 原生查看、保存/编辑/删除观演记录；Server 决定统计 |
| 我的现场曲目图谱 | `/music/live/me` | `/api/music/live/me/songs`, `/me/songs/[songId]` | 是 | 观演记录与 setlist 派生数据 | 我的现场曲目图谱 | A | 原生展示；不是通用听歌历史 |
| 磁带试听抽样 | `/music` 首页磁带机 | 新增 `/api/music/cassette`; 播放仍用 `/api/music/songs/[songId]/playback?preview=1` | 公开试听按现有策略 | 已发布专辑与经 Server 解析可预览歌曲 | 此前缺失 | C → 已实现 | 原生随机选不超过 8 首；接口仅给可播放能力/安全元数据，不返回 sourceAudioPath 或原始音频地址 |
| 演出/歌单/Encore 投稿、编辑、撤回、重复确认 | `/music/concerts/contribute` | `/api/music/concerts/options`, `/contributions`, `/contributions/[id]` | 是（可选项读取除外） | `ConcertContribution`, 巡演、场次、已发布曲库；Server 负责重复与审核规则 | 此前无投稿入口 | C → 已实现 | 新增原生投稿页，使用既有 Server 验证、PENDING 编辑/撤回及重复场次二次确认 |
| 我的现场照片管理（票根/现场、水印、顺序、删除） | `/music/live/me` 个人记录区 | `/api/music/live/attendance/[attendanceId]/photos`, `/[photoId]` | 是 | 用户观演记录与照片元数据/媒体存储 | 此前缺失 | C → 已实现 | 原生懒加载照片管理；复用 ImagePicker 与 Server 的 2 票根、6 现场、总 8 张、格式/大小/水印限制 |
| 现场资料分类、标签、路线导航 | `/music/live`, `/music/concerts` | categories/live/tours/concerts | 否 | `MusicConcertCategory`, 巡演和场次 | 现场分类/列表 | A | 原生分类及导航 |
| 通用播放历史、累计听歌时长、连续听歌 | 无 | 无对应 Web 用户功能/API | — | Web 不存在独立通用听歌历史模型/API；My Live 曲目图谱仅由观演数据派生 | 无 | D | NOT_ADDED_REASON=Web 没有通用播放历史或时长业务接口；本轮不新增第二套记录或自建统计 |
| 艺人独立档案页 | 无独立 artist route | 搜索结果含歌曲艺人文字；无独立艺人详情 API | — | 无对应独立艺人页面/API | 无 | D | NOT_ADDED_REASON=Web 当前没有独立艺人路由或资料接口，不能仅凭搜索字段创建新产品页 |
| 歌单浏览/收藏 | 无用户歌单页面/API | 无用户歌单列表/收藏 API | — | Web 数据模型和 API 未提供可迁移的用户歌单功能 | 无 | D | NOT_ADDED_REASON=Web 无此用户功能/API；投稿演出 setlist 是审核资料，不是用户歌单产品 |
| 本地音乐导入、用户上传音频 | 无（未来计划） | 无 | — | Web 不支持 | 未实现 | D | NOT_ADDED_REASON=明确属于后续阶段；音频仅设备本地，不上传 ECFC/COS，本轮禁止实现 |
| 一起听、P2P、云端音频 | 无（未来计划） | 无 | — | Web 不支持 | 未实现 | D | NOT_ADDED_REASON=尚非现有 Web 功能；本轮禁止实现房间同步、音频传输或 ECFC 音频 CDN |

## 边界与对齐说明

- Web 页面路由：20 个页面文件；搜索为首页内的交互弹层，不单独计 route。
- API 盘点：`app/api/music` 22 个 route 文件及 `app/api/ratings` 14 个 route 文件；上表列出与普通用户 EasMusic 有关的路径族，不包括管理后台 API。
- 权限统一由现有会话/API 适配层与 Server 业务校验控制；Mobile 不本地模拟收藏、评分、投稿审核、观演数据或统计。
- 播放只使用既有 Server preview 授权流程；不抓取、下载、转存或代理第三方音频，不增加 COS 音频上传。
- 全局分享复用已有 Global Share 系统；只对已有可公开 canonical 详情使用，不创建虚构分享 URL。
- 数据库 schema 与 migrations 本分支均不变；所有写接口只在用户明确操作后才调用，此次没有发起真实购买、报名、投稿、照片上传、数据库写入或生产请求。

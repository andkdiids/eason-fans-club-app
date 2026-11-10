# 私家E院 Mobile

私家E院（EasonFansClub）真正的 React Native + Expo + TypeScript 移动端 App。

- 项目路径：`E:\ECFC-activity-center`（RC14 发布前）
- 当前阶段：RC14 开发中；生产、接口联调和设备验收状态见项目状态文档
- Expo SDK：57
- Android package：`fans.ecfc.app`
- Scheme：`ecfc`
- iOS Bundle Identifier：`fans.ecfc.app`（预留）

项目使用 Expo Router，原生页面通过 HTTPS API 访问现有网站后端；不会把 Next.js 网站作为 WebView 打包。

## 开发

```powershell
$env:npm_config_cache = 'E:\npm-cache'
npm install
npx expo start
```

然后在 Android 手机上安装 Expo Go，确保手机与电脑处于同一网络后扫码启动。LAN 不可用时可使用：

```powershell
npx expo start --tunnel
```

## 环境变量

复制 `.env.example` 为 `.env.local`，只填写公开 API 地址：

```text
EXPO_PUBLIC_API_BASE_URL=https://example.com
```

`EXPO_PUBLIC_*` 会进入客户端 bundle，只能放公开配置。不要把数据库密码、JWT secret、COS SecretKey、SMTP 密码或任何服务器 secret 放进 App。

## Phase 1～3 已实现

- 登录、当前用户、自动登录恢复、登出
- 广场、Board tabs、分页与下拉刷新
- Topic 与 Topic detail
- 帖子详情、TipTap/HTML 核心内容、图片展示
- 评论、回复、帖子点赞、评论点赞
- 通知、未读数、标记已读、全部标记已读
- Profile、Light/Dark mode、Android back 与键盘适配

## 认证与安全

移动端使用独立的 Bearer Access Token + 可轮换 Refresh Token 接口。Access Token 只保存在运行时内存；Refresh Token 只保存于 Expo SecureStore；Web 端 HttpOnly Cookie 会话保持独立。

移动端只通过 HTTPS API 访问服务端，不包含 Prisma、MySQL 连接或数据库凭证。正式签名与发布须使用受保护的现有流程；客户端不直接连接生产数据库，也不保存数据库凭据。

## Phase 4 已实现

- 创建帖子：服务器 Board 选择、图片选择/预览/删除/重试、服务器上传、发布
- 云端草稿：自动保存、手动保存、恢复、继续编辑与删除
- 搜索：帖子/用户搜索、热词展示、防陈旧响应覆盖、结果导航
- 个人主页：本人/他人公开资料、勋章、公开帖子分页、好友关系操作
- 好友与通讯录：申请、接受、拒绝、删除、真实分组筛选与分组归属调整

移动端复用现有 Web API；实际接口可用性和认证兼容性以目标环境的联调结果为准。

## 尚未实现

- 各模块的生产接口及设备验收状态见 `docs/PROJECT_STATE.md`；页面或代码存在不代表生产验收通过
- 好友分组创建/重命名/删除 UI
- RC14 正式签名 APK、真机覆盖升级及发布尚待完成

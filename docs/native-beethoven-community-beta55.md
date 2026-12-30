# Android 贝多芬与我 Beta.55 候选

基线：已发布 Beta.54 139c17f8eb24d899c89477fd36b607a4eb498505。保留头像框创作、AI 使用声明、创作者收益、既有拼豆图纸转换/编辑、账号级草稿保存及私人参考图隔离。

## 新增原生入口

- 创作广场：真实服务端 16 件/页、最新/热门，显示服务端总数和实际分页，作品详情及作者名片。
- 公开拼豆作品：服务端公开详情、作品图纸、材料清单、原生分享、下载 PNG、点赞/收藏。绝不请求他人 owner 编辑接口，不把参考图渲染为作品，不缓存他人私有信息。
- 我的创作：基于真实云端作品页查询，继续编辑未发布草稿、公开审核、状态、已审核作品查看、确认删除；已审核/审核中作品不通过本新增入口继续编辑。预览可提交公开审核。头像框工作台、收益原样接入。
- 个人主页作品分区：复用严守可见性 API，空列表、隐藏、网络失败分别处理；公开作品详情与历史入口真实导航。
- 表情包投稿：保留原始素材不降帧，6–60 张，单张 20MB，静态封面、名称/说明/版权/分类、确认提交；响应不确定时不自动再发送，提示先核对本人历史投稿。已退回作品支持改资料/封面、增删单张表情、重新审核，其他状态不允许修改。审核由原有服务端执行。

## 接口约定与未验收边界

依赖 Web 的精确 Bearer method/path 授权，必须通过服务端真实鉴权、资源所有者和公开状态测试后再发布 App：
- GET /api/studio/gallery?page=&pageSize=16&sort=&tool=（公开列表）
- GET /api/studio/projects/:id/public（**新增**独立公开 JSON；只允许 PUBLIC+APPROVED+ACTIVE，返回 {ok:true,project:{...publicGalleryProject,data}}，无原始参考图或 owner-only 数据；旧 GET /:id 仍仅本人）
- POST/DELETE /api/studio/projects/:id/like、/favorite；POST /publish、/download；DELETE /:id。复用服务端原有事务与权限。
- GET /api/users/:uid/studio-works（尊重原有 profile/privacy；公开三方作品）
- GET /api/stickers/my?page=（**新增**本人投稿列表 {success:true,uploads,page,hasMore}）；POST /api/stickers/upload-pack；GET/PATCH /api/stickers/my/:packId；POST /:packId/stickers、/:packId/submit；DELETE /api/stickers/:stickerId。复用服务端现有审核状态、owner、禁止官方作品编辑机制。

客户端合成专项不代替真实服务端、实际 Android UI 与个人生产账号验收。拼豆 PDF/实体封面制作、完整 Web 制作模式、分享海报及管理员所有专业工具不在本候选中实现；这些差异需明确保留为未完成，不能将全量 Web 功能逐项等同声明。无 Web/DB/生产改动、无版本号修改、无正式 APK。
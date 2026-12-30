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

客户端合成专项不代替真实服务端、实际 Android UI 与个人生产账号验收。拼豆 PDF、实物成品封面、制作模式和分享海报已追加原生实现，详见下节；各平台实际全量视觉与文件兼容性仍待真机验证。无 Web/DB/生产改动、无版本号修改、无正式 APK。
## 第二批：完整制作及分享能力
- 制作进度与画笔编辑分离；按颜色、标记完成、撤销标记、平移/缩放及明确保存进度，不改原始图纸。完成的格子或非当前色号只在显示图层灰化，账号草稿保存真实 completed。
- 完成预览可编辑名称、简介、选实物成品封面/清除，既有项目描述/封面不会在普通保存中被静默丢弃。封面需主动确认系公开素材，使用现有正式图片处理服务，不拿参考图充当封面。
- 原创者预览可实际导出 PNG、带色号 JPG、中文材料清单和分板 PDF、实物与图纸组合 PNG。公开详情可切换实物/图纸并生成带正式作品 QR 的 PDF/JPG，使用现有正式公开分享海报接口，下载计数只在用户请求真正导出后提交。
- 新增依赖既有 POST /api/uploads/studio-physical-cover（Bearer / exact method、8MB、所有者、正式 URL校验）和 GET /api/studio/projects/:id/share-card（仅公开通过作品、真实图片 PNG URL）。旧有项目写入 physicalCoverImage optional；缺省保留，null明确删除。客户端不携带任何凭证访问返回的公开图片 URL，且域名白名单。
- 19 项合成专项通过。真实生成 58×31、1798 颗、35 色图纸，PDF 7 页 A4，360115 字节；Poppler 成功解析并渲染封面、材料页和首板，中文可读、所有材料分页、真实 QR。Windows 阅读器通过 SimSun 替代 STSong-Light，Android PDF 阅读器及 Skia 图像导出实际运行仍需完整构建/模拟器及真机验证。没有生产账号操作。
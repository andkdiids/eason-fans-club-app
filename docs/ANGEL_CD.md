# 天使的礼物 · Android 对照记录

生产只读基线 265aaefa5fb3c6b3b94cfc9f69f5cbb895e2f30e，Mobile 起点 057cbe76ed0d68d921cdaa5683e7c1a16e84c6a6。Web 目录交还后另核对本地 QA 参考图和测试，未修改 Web。匿名 GET /api/angel-gift 返回 401。以下为源码对照，登录态像素和设备性能待核验。

|生产界面及来源|基线 App|接入边界|
|---|---|---|
|AngelGiftClient 主题、下期、本期唱片池|同一路由，主题与 GalaxyPool|不加入口，按 cdShelf、cdCabinet 渲染，旧响应保留原组件|
|AngelGiftCdStage 棚架、选中、上一张/下一张、详情、还原|静态勋章列表|sleeve.order 稳定排序，隐藏奖只取服务端可见数据|
|angelGiftCd.module.css 手机舞台高 clamp(251,72vw,278)，圆角 9，外框 8/8/10，透明盘径 76%，孔半径比 12.2%|星系和收藏卡|胡桃木 #241819，灯光 #ffc288，铜色 #e8b276，抽取栏 7 间隔，最小高 49，字色 #f5d9b9，边框 #c595696d，3px #1b121c 接触阴影|
|检查盒宽 min(216,48vw)，宽高比 1.13，开盖 1140ms，勋章往返 940ms|卡片弹层|保留原始图，最终勋章 contain、透明、原 GIF。Web 还依赖 BadgeMuseumPreview、foil registry、动态资产和内联 SVG，三份样式无独立字体文件或 url 资产|
|lib/angel-gift-cd 默认翻转 800、抽出 700、蓄能 700、金色停顿 870、亮缝 280、开盖 700、飞升 800、落定 300 + 分级修正，单位 ms|单抽及连抽揭晓|只处理真实结果，尊重减少动态效果、跳过、关闭|
|AngelGiftCdDeck 拖放、选曲、暂停、收起|无|POST cd-preview 仅 campaignId/prizeId，播放同源 revision 对应授权片段，过期停止|
|普通、重复、限定、已拥有、历史分页和余药回收|已有|不改扣费、库存和概率。POST draw-result 同源原键查收据，404 待定不代表未扣费，禁止换键|
|加载、空态、异常、返回|已有|保留原页，试听错误在机身内展示|

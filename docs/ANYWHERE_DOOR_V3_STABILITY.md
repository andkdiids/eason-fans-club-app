# 随意门 V3 新启动崩溃及最小回补

2026-12-03，独占 emulator-5560 / Android 14 x86_64，390×844、160dpi（390dp）。使用隔离诊断包 `fans.ecfc.app.anywhereqa` 和本地合成账号，未清除正式 App 数据。

## 已实际观察

390dp 白天多媒体详情、竖图 contain、原生视频播放至 00:03。Android 系统分享面板实际展示正文与正式帖子链接，取消后返回评论页。一级回复成功；超时后安全重试，隔离库仅一条回复。本人删除弹窗和软删除已回读。真实游标分页滚动至“分页评论 24”。夜间模式详情、评论和输入框清晰；后台返回保持详情与点赞状态。连续点赞仅一条数据库记录；断连错误在系统联网验证完成后重试消失，状态正确。

这些是修补前证据，不代表新原生构建已通过。账号切换草稿、完整冷启动组合与最终 Release 包仍需实测。

## 新故障

2026-12-02 19:02:12 UTC（北京时间 12-03 03:02:12），断网冷启动进程 PID 2552、线程 `mqt_v_js` / TID 2659 发生 SIGSEGV / SEGV_ACCERR。退出记录为 `APP CRASH(NATIVE)`。这与历史 GWP-ASan 主线程故障不同。

- 故障地址、RIP、RCX 为 `0x712e88f51180`，位于不可执行 Scudo 堆页。
- 返回帧为 `MountingCoordinator::pullTransaction(bool) const+713`。
- `libreactnative.so` Build ID 为 `0ee9df273e73129b6847c18499325cfe1dd7dfd3`。本地同 ID ELF 的反汇编确认 `0x10f0158: callq *%rcx`，位于 mounting override delegate 的 `shouldOverridePullTransaction()` 调用。
- Hermes Build ID 为 `9b007fe59fb3f3864762372b9b6bc9819c9647b4`；出现 Hermes 帧不能证明 Hermes 根因。
- Expo 57.0.31、RN 0.86.3、screens 4.26.2。诊断壳不是正式签名 Release，不据此认定随意门业务代码是根因。

## 官方修补回补

锁定 screens 4.26.2 的源码存在未同步初始化 `screenRemovalListener_` 和捕获裸 `this` 的回调。供应商已合并 [PR #4413](https://github.com/software-mansion/react-native-screens/pull/4413)，描述同一调用点的竞态和无效虚拟函数调用；[Issue #4654](https://github.com/software-mansion/react-native-screens/issues/4654) 记录相同签名。

仅回补上游提交 `204d36b45f2a718c6f86e00cfc70765cbde06565` 的四个 C++ 文件变更，将上游 `cpp/legacy/` 映射到当前版本 `cpp/`。所有原始上下文精确匹配，不升级依赖、不修改 Hermes、不关闭检测。采用线程安全初始化的长生命周期 listener，以及受锁保护、带所有权 token 的回调和失效处理。

`scripts/apply-screens-fix.cjs` 在 npm postinstall 校验版本及所有文件的原始/修补后 SHA-256，然后统一写入；未知内容立即失败。完整来源、内容和摘要见 `scripts/vendor/react-native-screens-4.26.2.json`。定向测试覆盖重复应用、源码漂移和版本漂移拒绝。

该回补具有直接的堆栈和源码依据，但尚未证明本次故障唯一根因，须重建安装并完成实际回归。

## 发布边界与证据

记录时修补后原生诊断构建仍在执行；新故障门禁未解除。未合并、部署、上传正式 APK 或切换版本。历史风险接受不覆盖新故障。

本机证据目录 `C:/Users/Eason/Documents/ChatGPT/APP/anywhere-native-qa/` 保留 `v3-native-crash-raw.log`、`v3-native-exit-info.log`、`v3-db-state.json`、`v3-screens-patched-build.log` 及 `v3-*.png`。完整 DropBox 记录在受保护的隔离 QA 私有目录，不提交可能含内存内容的转储。

## 修补后续接结果

Debug 原生重建成功（11 分 2 秒，452 个任务，34 个重新执行）。覆盖安装保留合成账号。APK SHA-256 为 `BA25EA9530331AD8F2F08764159ABF9D597EC82C3D0AF3D6189A9E3AE9D432A3`；修补后 screens Build ID 为 `d7d399ff928d33c94e570f99cd1a8d3efcca34ba`。

首次联网、断网启动正常；三次额外定向对照（联网、断网、启动中断网）均实际显示预期界面、PID 保持稳定，离线两项在恢复后回到已登录页面。`am start -W` 的等待超时独立记录，没有据此判定崩溃或成功。视频实际播放、系统分享及返回、评论页面、后台恢复、账号切换、退出和重新登录均完成复核。没有再次发生原生崩溃；原始崩溃与完整记录仍保留。

此结果验证了已知初始化竞态回补后的定向回归，不把有限次数未复现表述为绝对不存在故障。[设备验收明细](ANYWHERE_DOOR_NATIVE_QA.md#v3-独占设备验收2026-12-03) 与 [摘要/截图 manifest](evidence/anywhere-door/v3/manifest.json) 区分修补前后。最终合并源码的正式 Release 安装升级和线上观察尚待执行。

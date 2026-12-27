# 发布历史

## 初始化记录（2026-11-10）

- 用户提供：RC13 主程序 `1.0.0-beta.21 / versionCode 33`，相关主线提交 `fccebf3`，当前开发基线 `d1cadd9`。
- 已核实：当前 HEAD 为 `d1cadd9ff702518a42c1a78401bc95fc56794c7a`，历史包含 `fccebf3`；当前 `app.json` 为上述版本和 code。未独立核实 RC13 APK 的构建、签名、真机 QA 或发布结果。
- 当前 RC14 分支为开发状态；未构建 APK、未运行应用测试、未进行真机 QA 或发布。本记录不构成发布准入。

后续仅在版本或发布事实发生变化时追加带日期、提交、版本、构建、签名验证、测试和发布证据的记录；分别标明构建成功、真机 QA 和发布状态，不覆盖历史。

## RC14 本轮核验（2026-11-10）

正式 Android Version API 只读返回 1.0.0-beta.21 / code33 / minimumVersionCode 19 / forceUpdate false，SHA256 5d39f4cd071d2d4b78ea82dfefee7d2069a8e9d6425d223d0d3f11a1f50f7bf7。RC14 尚未生成已验证的正式 APK、未执行真机覆盖升级、未发布或切换 Version API。完整测试 765 通过、27 跳过；初次 Android Debug 构建因 Gradle 下载超时失败。
- 本轮以现有 Windows 凭据核验正式 keystore 证书：SHA256 12954323F60A594D2AB69DCB93112E8EB0A63344B11C03DAB5FCCA51A3FCD52B，匹配 RC13；尚无 RC14 Release APK。用户表示真机验收将于上线后自行完成。
- 最终本地 Debug 构建成功，包名 fans.ecfc.app、版本 1.0.0-beta.21 / code33，SHA256 F4E05BC5D875E2DD7153A17ABC6BB3CEBA7DD793E77135109A6D47F92709C089；其仅用于构建验证，未安装或发布。最终全量测试 766 通过、27 既有跳过。

## 顺大师 V5 原生接入（2026-11-26，beta.25/code38 候选）

- App 仓库分支 `feat/shun-master-v5-native`，HEAD `aaf965d7dc486f47e2bca50ff72fb53b58508fd6`，基线 `master` `972f771`；PR #24。
- 服务端基线：Web `main` `e6e896efe2f3f2d71a50a59c89be9ebd243bf147`（PR #165），含迁移 `20261125210000_add_shun_master_v5` 与 `20261125100000_add_shun_master_permanent_opt_out`。App 只调用现有 V5 接口，未修改 Web、数据库或生产环境。
- 版本：`1.0.0-beta.25` / versionCode `38`，`app.json`、`package.json`、`package-lock.json` 与相关断言同步。
- 本地正式签名 Release 构建（2026-11-26 00:46 Asia/Shanghai）：`E:/ECFC-Release-Artifacts/ECFC-1.0.0-beta.25-release-beta25-final3-20261126-004629.apk`，184001964 bytes，SHA256 `F79FB8CFF042AF4DD29D234ACBACDB7D60A50CE288B4CFE028E5DD61D3FA14F9`；包名 `fans.ecfc.app`；ABI arm64-v8a/armeabi-v7a/x86/x86_64；JS bundle 已嵌入，Hermes 字符串表可检出「留言已送达」「额外获得」「永久退出顺大师」「跳过动画」「查看神秘来信」「查看调查结果」。
- 签名：`apksigner verify --print-certs` 独立通过，证书 SHA-256 `12954323F60A594D2AB69DCB93112E8EB0A63344B11C03DAB5FCCA51A3FCD52B`，与 RC13 起的正式内测证书一致。
- 自动检查：TypeScript 通过；改动文件 ESLint 0 error；顺大师交互测试 9/9、V5 契约测试 5/5；全量 830 项中 802 通过、27 既有跳过、1 项本机环境失败（`tests/android-build-script.test.ts` 的凭据报错断言受 GBK 控制台换行影响，未改动该脚本；CI 为 ubuntu，跳过 win32 用例）。
- 未执行：COS 内测上传、Android Version API CAS、生产下载链路回读、真机安装与真机 UI/动画验收。本记录仅证明本地构建、签名与自动化测试结果，不构成发布或真机验收。

## 2026-12-03 beta.39 / code52 随意门发布候选

- 当前正式版本只读核验为 beta.38/code51，本次在 PR #46 预留 1.0.0-beta.39 / versionCode 52；包名 fans.ecfc.app 不变。
- 随意门原生信息流、多媒体、评论回复、幂等互动、通知定位与系统分享；配套 Web PR #235，无新增业务模型、迁移或同步 Worker 变更。
- 设备验收及官方 screens 初始化竞态回补证据见 ANYWHERE_DOOR_NATIVE_QA.md 和 ANYWHERE_DOOR_V3_STABILITY.md。原始新崩溃保留，定向回归无新增原生崩溃。
- 正式证书预检匹配 12954323F60A594D2AB69DCB93112E8EB0A63344B11C03DAB5FCCA51A3FCD52B。当前仍是发布准备记录；正式合并、最终源码构建、签名、上传、版本 CAS 和生产观察尚未完成，不构成已上线声明。

## 2026-12-08 beta.40 / code53 随意门 V4 正式发布准备

- 当前生产 Version API 实读 beta.39/code52；本次预留 beta.40/code53，包名和正式证书不变。
- 仅版本元数据及对应精确断言升级；依赖锁版本不变。V4 信息流、原地视频、评论预览及互动沿用候选验收成果。
- AAC 初始化异常风险已由负责人接受；真实缓存完整性、ARM64 及实际体验留待负责人验收，不声称修复或通过。
- 最终合并 HEAD 的 Ubuntu 构建、签名、上传和 CAS 结果待实际执行后补充。


## 1.0.0-beta.41 / code54 — Shun letter hotfix candidate (not yet published)

Reserved after checking production beta.40/code53. Fixes a reproduced non-worklet helper call in the shared letter animation and preserves drafts when reopening a settled result. Publication/signature/final merged HEAD remain pending; no distribution or Version API change has occurred.

## 2026-12-26 · Android beta.46 / code59 联合候选

PR #59 包含 #58 的 10c4d6c 和声纹、唱片池修复 e18e0e9。版本递增前的 CI 51927063063 通过。等待新提交检查、合并后构建、正式签名及升级验证。尚未切换公开版本。运营曲目声纹、真机帧率及最终视觉待负责人验收。

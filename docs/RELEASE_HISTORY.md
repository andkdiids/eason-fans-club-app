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

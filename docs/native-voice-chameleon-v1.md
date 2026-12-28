# Native Chameleon voice comment V1

This branch extends the existing native voice comment implementation, not the separate active production APK. It reuses Web's versioned catalog, entitlement and upload contract. The existing voice feature must be released together with this adaptation; do not publish from this branch independently of the mobile release workflow.

- On-device Android MediaExtractor/MediaCodec decodes only an app-cache audio file; a bounded Kotlin processor renders the selected effect to a single mono 24 kHz WAV. The original never leaves the device. The final waveform and duration use the rendered PCM. Existing original AAC path is unchanged.
- Both local decoded source and final audio must fit the active 15/30/45/60-second permission. The server independently verifies final audio and constrains the declared source length (the unsubmitted original is not independently verifiable by the server). A slower effect adjusts its rendered length rather than clipping speech.
- No effect can bypass existing send authorization, account boundaries, moderation or sanctions. The server uses the exact effect version and immutable snapshot.
- The audio preview reuses the existing shared native audio coordinator. Changing effects cancels stale processing; only the latest result can be selected. Cancel/logout/submit removes local drafts.
- UI defaults to a collapsed compact panel. Existing normal voice remains available if the module or effect policy is unavailable.
- Required release gates: native TypeScript/lint; real Gradle module compilation; native DSP unit tests; APK build/signature/package/version/SHA-256 and installation/startup smoke; physical-device recordings, acoustic comparison of Mandarin and Cantonese, low-performance timing, and unified audio lifecycle. Do not mark missing device or subjective acceptance as PASS.

2026-12-29：合入已接续正式 V9 的原生语音 HEAD 33d1ab3034ca4edd00152238e906a22de24ee5f7，无冲突、无音效速度及规则变更。定向17项语音、变声、实际EasMusic provider与CD音频租约回归和相关ESLint通过。待#64先通过完整CI并合入，#63再按真实master兼容与正式CI；未发布或伪称设备验收。
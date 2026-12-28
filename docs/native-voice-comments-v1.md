# Native voice comments V1 — development checkpoint

Date: 2026-12-28. This branch is independent of the current native Angel Gift release and is NOT a release candidate.

- Base: official master 4a5294c735de2c335d3d2f79cb0d569376453d1b; no APK or production changes.
- Comment/reply composer: authenticated permission lookup; locked entry and compact recorder; explicit microphone grant; local AAC mono cache, recording/preview/discard/re-record; actual voice resource attached to the existing reply API.
- Playback: one player in the post screen, lazy protected same-origin bearer audio, returned waveform, seek, pause, playback rates and report menu. Account/session/route changes clear playback and drafts. Shared voice lease temporarily suspends EasMusic and prevents stale music restoration after explicit music actions.
- Upload: stable per-recording request key, original bytes through the authenticated upload endpoint; server remains authoritative for permission, duration, resource ownership, idempotency and moderation.
- This is partial native adaptation. CD-player integration requires the newer native Angel Gift base; notification direct-reply integration, complete device and visual acceptance, native build/signing and official delivery remain pending. Transcription is not advertised until genuine service is available.
- GitHub Actions for the separate native ranking PR recently rejected job creation on account billing/spending limits. Do not claim candidate/build success from local type checks or run a release until final integration and necessary engineering/safety tests pass.
- Local validation: native API/security contract and audio lease tests (4 tests); targeted ESLint and TypeScript. No physical microphone, audio playback, signed APK or live account workflow is represented as passing.

API contract (candidate Web implementation #662): GET /api/voice-comment/permission; POST /api/voice-comment/upload?postId=...&requestKey=... (raw audio/mp4); POST /api/posts/:id/replies with optional voiceResourceId; GET /api/voice-comment/audio/:id authenticated; POST /api/voice-comment/audio/:id/event with requestKey; POST /api/voice-comment/report/:id. Existing text-only request shape unchanged. The server may disable the feature; unverified/disabled permission does not grant sending.

Additional checkpoint: server-sourced four-stage permission details, historical maximum, recovery progress and timed/permanent restriction information; existing Today task route opens its Today tab through an explicit voice-recovery parameter. Native waveform supports tap and drag seek plus accessibility adjustment. Blocked nested or text-combined voice is rejected locally before upload in addition to server enforcement. These UI changes have only local type/lint/contract verification; physical interaction is pending.

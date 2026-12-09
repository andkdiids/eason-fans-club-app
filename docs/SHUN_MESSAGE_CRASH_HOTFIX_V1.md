# Shun message crash Hotfix V1 — investigation and verified partial fix

Date: 2026-12-10. Branch: hotfix/shun-master-message-crash-v1. Baseline: 6bf5b6da745352d5903a6e35a24137466df63b18, formal beta.40/code53. This is **not** a verified crash fix or release approval.

## Source audit

1. The screen is keyed by authenticated account ID. Account switches remount its state; SecureStore pending attempt/item keys are account-scoped. Existing request IDs are retained for a settled attempt whose response is lost.
2. attempt() runs under the synchronous perform() ref lock, snapshots the auth session generation, stores the request intent, calls the attempt API, clears the pending intent, then closes the treasure box and stores the returned round. Status, records and inventory are refreshed. There is no second settlement in the message path.
3. The result and writer share **one** transparent React Native Modal. Clicking compose only changes takeStep from result to write and clears the displayed error. It makes no API call and does not mount a second Modal. The same Animated.View card stays mounted while its conditional children change.
4. The newly inserted multiline TextInput is controlled by takeMessage. The production writer has no autoFocus, Keyboard call or focus effect. Therefore an existing explicit keyboard/focus call cannot explain the reported immediate click crash. Actual native TextInput/Fabric behavior still requires device evidence.
5. The message is addressed using the immutable captured round.id, not target user ID. Optional person fields are only display data and have fallback text. Missing optional target profile is covered by component tests. The API contract requires the round ID; malformed required response fields remain an investigation boundary, not a proven source of the reported crash.
6. React hooks in the screen and ShunLetterSendAnimation run unconditionally before render branches. No conditional-hook ordering defect was found. useFocusEffect removes its AppState listener and invalidates status/records sequences. perform callbacks can complete after unmount; the deferred-send component test proves no repeated API operation, not native thread safety.
7. Sending snapshots the current round and trimmed draft, changes step to sending, then calls only the letter endpoint under the ref lock. A network error restores write and keeps the draft. ALREADY_NOTIFIED becomes expired. Only server-confirmed SENT_LETTER mounts the envelope animation; it cannot itself be the first cause of a crash before any send.
8. The animation has a 1500ms JS completion timer, clears it on unmount and guards completion with a finished ref. Result card uses Reanimated ZoomIn/FadeOut. Native animation/mount interaction remains unconfirmed; no speculative animation/engine changes are included.
9. The latest direct screen change is 2e04554 (2026-11-29 treasure-box integration). Earlier aaf965d (2026-11-26) explicitly intended writer-back to preserve the draft, but reopening the writer still cleared it. The later Anywhere Door release did not change this screen. Existing screens startup-race and older GWP-ASan crashes have different triggers and cannot be reused as this message crash's cause.

## Web comparison (read-only)

Web ShunMasterClient keeps the result and draft separately, switches result/write inside the existing dialog, auto-focuses a DOM textarea, and preserves the draft on cancel/reopen. It locks letter submission before dispatch, keeps failed drafts and only starts the envelope animation after server confirmation. Browser closeDialogSafely handles its top-layer dialog before animation; this is browser-specific and must not be copied blindly into native Modal code. No Web/API/database changes are needed for the proven draft issue.

## Proven defect and narrow fix

The new regression failed on the unchanged source: compose -> type Chinese/English/Emoji -> return -> compose produced an empty string instead of the original draft. Reopening both take and capture writers called set*Message(''). Remove those two clears. Fresh settlement and completed/closed flows still clear drafts normally. Settlement, inventory, captures, balances, server permissions and endpoints are unchanged. This fixes draft loss **only**, not the reported native crash.

## Validation boundaries

- Existing baseline: 15 component tests passed; no crash claim.
- Expanded suite includes 30 synthetic component cycles (one mocked settlement per cycle), duplicate taps, normal/cancel/send, dark/light theme values, optional target-profile absence, failed send/retry, deferred completion, unmount and take/capture draft retention. This is actual React component execution with mocked native/API modules, not 30 native device rounds or MySQL accounting proof.
- Original emulator formal crash buffer was empty; formal exit records only showed package update/user force-stop. No original user crash has been captured here.
- Existing emulator displayed Android system-server ANR. Its system reboot/transport also stalled. A bounded 12s ADB shell probe timed out independently of the message screen. Host free memory varied from ~5.6GiB to ~430MiB/~1GiB amid other workloads. These are environment failures, not an App crash root cause.
- Production App data were not cleared. Only this task's Metro and matched stalled ADB clients may be stopped. No second emulator, dependency upgrade, Hermes change, production transaction or speculative crash workaround is authorized by this document.

## Remaining release gates

Capture a real message-transition native/Java/JS crash in the unchanged formal version or isolated same-component native runner; verify a cause-specific fix if identified. Run the 30 native isolated rounds, keyboard/Modal lifecycle, 360dp/390dp, both themes and final Release verification. Do not merge/release this partial draft-loss fix as a crash solution. The owner specifically allows submitting reviewed partial work while device verification remains blocked.

Raw local evidence: C:/Users/Eason/Documents/ChatGPT/APP/shun-message-hotfix-v1 (before-crash-buffer.log, before-exit-info.log, system-events-before.log, extended-before-fix.log, extended-after-draft-fix.log, native-diagnostic-scope.json, emulator/Metro logs). No credentials are included in repository evidence.

Local final verification: 22/22 targeted component cases passed (including one 30-cycle synthetic component loop); complete Mobile run 971 total / 944 pass / 27 conditional or historical skip / 0 fail. Final TypeScript and changed-file ESLint passed. No native or Release pass is inferred. CI may enable additional environment-specific cases and is recorded separately.


## New native evidence and cause-specific fix

The serial isolated Android/Fabric run reproduced a blocking UI Runtime error after the letter API confirmed success: [Worklets] Tried to synchronously call a Remote Function. Called "beat" on the UI Runtime. Stack: ShunLetterSendAnimation.tsx:79, scrim useAnimatedStyle. The helper beat(ms) was a normal JS function captured by worklets. All eight styles call it. This is a verified defect in the shared take/capture letter animation; merely opening the compose view still did not reproduce a crash. Do not conflate the two trigger descriptions.

The cause-specific fix adds the worklet directive to that helper and preserves the 1500ms animation and all business rules. A regression compiles the actual component with the locked Expo/Worklets Babel plugins and runs emitted UI functions in a separate realm, retaining ordinary functions as non-callable remote references. Before the fix all six frame/motion cases failed on animation.beat; after the fix they pass. Together with the screen/API contract tests: 33/33 pass. Native repeat testing is running separately. No dependency/engine upgrade, error swallowing or feature removal.

Raw worklet-error-before-fix.png, worklet-before-fix-logcat.log, worklet-error-before-fix.mp4 and worklet-compiled-before-fix.log are retained in the local evidence directory. The earlier zero-completed native run failed on this exact real error, not an arbitrary driver timeout.

Next reserved release: 1.0.0-beta.41/code54, based on current production beta.40/code53 with no competing modern Mobile release PR. Final publication still requires the actual final merged-source build, Release verification and normal pipeline gates.

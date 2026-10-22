# Topic Activity V2 Mobile integration audit

## Baselines and boundaries

- Official Mobile: `E:\ECFC`, `integration/mobile-unified-v2`, initial `3f611d4d6842201e29d442d06d63977f7ae73cae`; initial worktree clean, HEAD equals upstream.
- Server: remote main fetched and verified at `1a0c8b9d85c7aa61f5a70e37bcdee563b5bff063`.
- Independent Server candidate: `feature/mobile-topic-activity-v2`, `C:\Users\Eason\Documents\私家E院\worktrees\ecfc-mobile-topic-activity-v2`.
- Existing Profile/account-security candidates are not dependencies or merged into this candidate.
- No schema or migration execution, production data, rewards, deployment, or native build is authorized by this integration.
- Expo SDK 57 versioned documentation read before implementation: https://docs.expo.dev/versions/v57.0.0/.

## Server V2 feature inventory

Paths below are relative to the Server candidate. `A` means `/api/activities/{activityId}`.

| Feature | Source / model | Endpoint / method | Auth | Request -> response | Status |
| --- | --- | --- | --- | --- | --- |
| Public list | app/api/activities/route.ts; Activity | GET /api/activities | Public | type, status, page, pageSize -> activities, total, pagination | Existing; PUBLISHED only |
| Detail, time, rules, legacy participation | app/api/activities/[activityId]/route.ts; lib/activity-data.ts | GET A | Optional Cookie/Bearer | activity ID -> activity displayStatus, configuration, own topicParticipation | Existing; PUBLISHED/CANCELLED history |
| V2 config and own progress | lib/topic-activity-v2.ts; Activity.topicProgram | GET A/v2 | Optional Cookie/Bearer | ID -> redacted program, entries, own submissions/grants/votes/attempts | Existing; additive availability in candidate |
| Platforms, requirements and limits | lib/topic-activity-v2-config.ts; TopicActivityRewardEntry | GET A/v2 | Optional Cookie/Bearer | configuration -> min/max images, instructions, platform identity, maxEntries/maxPlatforms/stacking, allowResubmit | Existing |
| Task submission and resubmission | lib/topic-activity-v2.ts; TopicActivitySubmission, Reply | POST A/v2/tasks | Cookie/Bearer required | rewardEntryId, assetIds, remark -> real submission + root comment | Existing; transactional active-window, account, form/comment, owner-image gates |
| Task history | app/api/activities/[activityId]/v2/tasks/route.ts | GET A/v2/tasks | Cookie/Bearer owner; admin explicit scope=all | own tasks -> status, dates, rejectReason, historical reward snapshot, assets | Existing; additive signed image fields in candidate |
| Upload source images / screenshot proof | app/api/uploads/topic-activity-image/route.ts; TopicActivityImageAsset | POST /api/uploads/topic-activity-image | Cookie/Bearer required | multipart activityId, purpose, rewardEntryId?, file -> private asset with expiring signed preview/thumbnail | Existing; actual bytes decoded by Sharp, 20MB input cap, rate/ownership/purpose checks |
| Dynamic legacy participation form | lib/topic-activity-form.ts; TopicActivityFormSubmission | GET A/form; POST A/form-submissions; GET A/my-form-submissions | Public schema; authenticated writes/history | schema TEXT/TEXTAREA/SELECT/IMAGE and answers -> private snapshot/history | Existing, reused; not replaced with an invented form model |
| Private form detail and administrator-produced images | app/api/topic-activity-form-submissions/[submissionId]/route.ts; TopicActivitySubmissionReply | GET /api/topic-activity-form-submissions/{submissionId} | Owner/admin | submission -> answers/replies/private signed images | Existing |
| My activities | app/api/activities/me/topic-participations/route.ts | GET /api/activities/me/topic-participations | Cookie/Bearer required | page/pageSize -> own participation summaries | V1 omitted poll/test/fixed-only records; candidate expands real-source aggregation |
| Manual review and rejection | app/api/admin/activities/[activityId]/v2/submissions/[submissionId]/route.ts; TopicActivityReviewLog | GET/PATCH /api/admin/activities/{id}/v2/submissions/{submissionId} | Existing activity_manage guard | APPROVED/REJECTED + reason -> transactional result | Web/Admin only; no new Mobile administrator UI |
| Points and fixed rewards | lib/topic-activity-v2.ts; lib/topic-activity-points.ts; TopicActivityRewardGrant, PointLog | POST A/v2/fixed-reward | Cookie/Bearer required | claim intent, no caller amount -> authoritative grant/pendingReview | Existing; real approved-comment/poll/test/manual evidence |
| Badge rewards | lib/topic-activity-v2.ts; existing badge grant service; UserBadge | Existing event/review/dispatch services | Server only | configured badgeId + effective participation -> existing badge ownership | Existing global user/badge uniqueness; no Topic-specific badge table |
| Reward timing | lib/topic-activity-reward-timing.ts; TopicActivityRewardGrant | Existing controlled dispatcher | Server only | configured immediate/scheduled time -> pending/granted ledger | Existing; Mobile never dispatches |
| Poll | lib/topic-activity-v2-interactive.ts; TopicActivityPollVote | GET/POST A/v2/poll | Public GET; Cookie/Bearer POST | choices -> effective vote; public results follow publish config | Existing unique activity/poll/user vote, choice/change/time checks |
| Test | lib/topic-activity-v2-interactive.ts; TopicActivityTestAttempt | GET/POST A/v2/test | Public GET; Cookie/Bearer POST | answers + stable requestKey -> server-computed resultSnapshot | Existing redacted answers/weights; request-key deduplication and retake gate |
| Test history | same service/model | GET A/v2/attempts; GET A/v2/attempts/{attemptId} | Owner | IDs -> historical result snapshots | Existing |
| PNG result poster | lib/topic-activity-v2-poster.ts | GET A/v2/attempts/{attemptId}/poster | Owner | stored result only -> image/png | Existing Server/Web feature; Mobile shows stored result/artwork, no new binary transport added |
| Physical lottery | lib/topic-activity-v2-lottery*.ts; TopicActivityLottery/Eligibility/Draw/Slot | GET A/v2/lottery | Optional Cookie/Bearer | ID -> redacted config/state/prizes/own eligibility/winner/public winners | Existing; server draws, no Mobile draw operation |
| Prize fulfillment | lib/topic-activity-v2-lottery-fulfillment.ts; TopicActivityLotteryShipping/Notice/Audit | GET/PUT A/v2/lottery/winners/{winnerId}/address | Owner Cookie/Bearer | address + explicit consent -> private fulfillment state | Existing encryption, deadline, shipped-state, owner guards |
| Private original assets | existing form/task original routes | GET A/v2/submissions/{submissionId}/assets/{assetId}/original | Owner/admin | matching activity/submission/asset -> stream | Existing; no credential in URLs |

### Authoritative constraints

The write service retains serializable transactions and Activity-row locking. Pending task repeats are rejected even when resubmission is enabled. Configurable single-comment/form gates are enforced server-side. Reward amount and platform identity come from immutable submission snapshots. Entry grants use the existing unique activity/entry/user and deterministic grant keys; PointLog business-key checks and User-row locks prevent repeated balance updates. Badges delegate to global existing ownership and grant services. Review reversal/deletion does not create a new paid capacity slot.

The candidate adds read-only availability hints. Every actual write still executes the existing authoritative rules. Mobile does not use its clock to authorize a task. Missing availability fails closed until the Server candidate is integrated.

## Mobile V1 inventory and gap matrix

| Feature | V1 file / API / state | V2 Server capability | Gap | Action |
| --- | --- | --- | --- | --- |
| LIST | app/activities/index.tsx; activitiesApi.listTopics; first 50 only, login-only | public paginated filtered list | browsing/pagination/error distinction | ADAPT |
| DETAIL | app/activities/[activityId].tsx; activitiesApi.detail | optional V2 program + own progress | no V2 consumption | ADAPT |
| STATUS / DEADLINE | detail/list; server displayStatus, duplicated Chinese labels | server activity + per-entry windows | inconsistent display/action hints | ADAPT; shared labels + Server availability |
| RULES | detail; participationRule | materials and per-entry instructions | V1 fallback comment text misleading for V2 | ADAPT |
| PLATFORMS | missing | configured reward entries | no actual entry flow | REPLACE missing section with V2 |
| REWARD / POINT / BADGE | old rewardPoints/rewardBadgeCount summary | fixed/platform/badge grants and timing | no V2 grants/state | ADAPT; Server-only authority |
| SUBMISSION | V1 discussion + TopicActivityFormSection | task root comment, requirements, proof association | no task API | ADAPT |
| IMAGE_UPLOAD | src/lib/topic-activity-image-upload.ts, activitiesApi upload | same endpoint with rewardEntryId | no entry association | KEEP utility; ADAPT multipart helper |
| SCREENSHOT_PROOF | V1 private dynamic form images | configured task proof counts | no task proof picker | ADAPT existing shared picker/uploader |
| MY_SUBMISSIONS | activitiesApi.mine + V1 form history | task history and interactive-only records | hidden errors and missing new records | ADAPT; SERVER_REQUIRED for summary aggregation |
| REVIEW_STATUS / REJECTION_REASON | V1 comment/form states | task states and own rejectReason | no per-entry mapping | ADAPT |
| RESUBMISSION | no V2 entry | allowResubmit + prior-state gate | no user path | ADAPT; fresh Server state before write |
| REWARD_STATUS | old aggregate | per-entry/fixed paid/pending/cancelled grants | loses platform distinction | ADAPT |
| LIMITS | no V2 limit display | stacking, maxPlatforms, maxEntries, legacy comment gates | no true limits | ADAPT; Server availability |
| ADMIN_REVIEW | V1 legacy API/component remains for old callers | Web/Admin reviewer | not part of ordinary V2 App | KEEP old API compatibility; new V2 routes expose no admin UI |
| POLL / TEST | missing | existing services | missing user interactions/results | ADAPT new native section |
| LOTTERY / FULFILLMENT | missing | existing public/owner APIs | missing eligibility/winner/address view | ADAPT new native section |

### Preserved modules

Shared ApiClient, AuthProvider session/401 refresh, Theme tokens, date formatting (Asia/Shanghai), Expo image picker, file-system/image manipulation upload preparation, original V1 form schemas/history, post discussion routes. No new package, independent COS client, session provider, bottom tab, or activity-specific hardcoded platform/reward rule.

### Integration and verification limits

- All Mobile changes live in E:\ECFC; Server changes live only on the isolated candidate.
- Existing /activities and /activities/[activityId] routes retained. No dead route removed without proof. No new App route required.
- Missing Server candidate is an explicit unavailable participation state, not local permission inference.
- Mobile renders server test result snapshots and images. The existing Web PNG poster download/share remains a Web capability; native poster export is not implemented by this contract integration.
- Task history follows existing server retention/take limits; refresh renews expiring signed previews.
- No physical device, production API mutation, reward issuance or isolated MySQL acceptance claimed.
- Migration/fixture review is static and unit-double based. Historical reports about bootstrap encoding are evidence from that earlier local run, not a new production DB finding.

## Final automated validation

Mobile: Expo dependency check PASS; Expo Doctor 21/21; TypeScript 0 errors;
ESLint 0 errors / 0 warnings. Full suite: 464 total, 437 pass, 0 fail,
27 skip (baseline 427/400/0/27 plus 37 new behavioral/contract cases).
Topic Activity files contain 44 passing tests including the 7 preserved tests.

Server: 92 V2/auth/service/route unit tests plus 19 migration/schema static checks
passed. Prisma generate/validate, full TypeScript and production build passed.
Full ESLint has 0 errors and 136 existing warnings; changed-file lint is clean.
No full Server DB-sensitive suite or real MySQL/COS/reward acceptance ran.

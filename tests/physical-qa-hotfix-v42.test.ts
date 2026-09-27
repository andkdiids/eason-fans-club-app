import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { formatPostLikeCount } from '../src/lib/post-like-format'
import { fitTextCardFont, estimateTextCardLines } from '../src/lib/text-card-font-fit'
import { GENERATED_TEXT_CARD_HEIGHT, GENERATED_TEXT_CARD_WIDTH, PLAZA_NORMAL_MEDIA_ASPECT_RATIO, isGeneratedTextCardMedia, plazaPostImageAspectRatio, plazaTextContentAreaHeight } from '../src/lib/plaza-card-layout'
import { TEXT_CARD_EXPORT_HEIGHT, TEXT_CARD_EXPORT_WIDTH, TEXT_CARD_FILE_NAME, TEXT_CARD_TEMPLATES } from '../src/lib/text-card-templates'
import { expectedTabCenterX, localCenterError, rowCenterError } from '../src/lib/tab-bar-geometry'

const read = (path: string) => readFileSync(path, 'utf8')

test('tab row uses the full available width and all five cell centers are equal-spaced', () => {
  const bar = read('src/components/AppTabBar.tsx')
  assert.match(bar, /contentArea: \{ width: '100%', left: 0, right: 0, marginHorizontal: 0, paddingHorizontal: 0/)
  assert.match(bar, /tabButton: \{ flex: 1, minWidth: 0, alignItems: 'center', justifyContent: 'center'/)
  assert.match(bar, /iconSlot: \{ width: 28, height: 28/)
  assert.match(bar, /tabLabel: \{ width: '100%', fontSize: 10, lineHeight: 14, textAlign: 'center'/)
  assert.match(bar, /logQaDiagnostic\('BOTTOM TAB GEOMETRY'/)
  assert.match(bar, /withinHalfDp: maxCenterErrorDp <= 0\.5/)
  const rowWidth = 402
  for (let index = 0; index < 5; index += 1) {
    const cell = { x: index * rowWidth / 5, width: rowWidth / 5 }
    assert.ok(rowCenterError(rowWidth, index, cell) < 1e-9)
    assert.ok(Math.abs(cell.x + cell.width / 2 - expectedTabCenterX(rowWidth, index)) < 1e-9)
    assert.equal(localCenterError(cell, { x: cell.width / 2 - 14, width: 28 }), 0)
  }
})

test('shared like primitive has one fixed vector viewBox and matching icon/count vertical slots', () => {
  const button = read('src/components/PostLikeButton.tsx')
  assert.match(button, /viewBox="0 0 24 24"/)
  assert.match(button, /fill=\{liked \? iconColor : 'none'\}/)
  assert.match(button, /strokeWidth=\{liked \? 0\.5 : 1\.8\}/)
  assert.match(button, /const defaultLineHeight = size \+ 2/)
  assert.match(button, /width: resolvedIconSlotSize, height: contentHeight/)
  assert.match(button, /includeFontPadding: false/)
  assert.match(button, /textAlignVertical: 'center'/)
  assert.match(button, /gap: 4/)
  assert.doesNotMatch(button, /❤️|💗|SymbolView|translateY|marginTop:\s*-\d/)
  assert.deepEqual([0, 1, 9, 10, 19, 49, 99, 999].map(formatPostLikeCount), ['0', '1', '9', '10', '19', '49', '99', '999'])
  assert.equal(formatPostLikeCount(1000), '1k+')
})

test('Plaza, legacy text, generated text media and detail all reuse the one post-like component', () => {
  const card = read('src/components/PlazaMasonryCard.tsx')
  const detail = read('app/post/[postId].tsx')
  assert.match(card, /<PostLikeButton liked=/)
  assert.match(detail, /<PostLikeButton[\s\S]*liked=/)
  assert.match(card, /generatedTextCard/)
  assert.match(card, /hasMedia && !generatedTextCard/)
  assert.match(card, /legacyTextTitle/)
  assert.match(card, /height: textAreaHeight/)
  assert.equal(plazaTextContentAreaHeight(180), 180 / PLAZA_NORMAL_MEDIA_ASPECT_RATIO)
  assert.equal(isGeneratedTextCardMedia({ width: 1080, height: 1317 }), true)
  assert.equal(isGeneratedTextCardMedia({ url: '/media/ecfc-text-card-v1-1080x1317.png' }), true)
  assert.equal(isGeneratedTextCardMedia({ width: 1080, height: 1316 }), false)
  assert.equal(plazaPostImageAspectRatio({ cover: { url: '/card.png', width: 1080, height: 1317 } }), 1080 / 1317)
})

test('unlike is sent by the same API client with normalized final Authorization headers and safe QA diagnostics', () => {
  const api = read('src/api/replies.ts')
  const client = read('src/api/client.ts')
  assert.match(api, /likePost: \(postId: string\) => apiClient\.post<LikeResponse>/)
  assert.match(api, /unlikePost: \(postId: string\) => apiClient\.request<LikeResponse>\([\s\S]*method: 'DELETE', authenticated: true/)
  assert.match(client, /const requestHeaders = new Headers\(headers\)/)
  assert.match(client, /requestHeaders\.set\('Authorization', `Bearer \$\{accessToken\}`\)/)
  assert.match(client, /headers: requestHeaders/)
  assert.match(client, /this\.requestOnce<T>\(path, \{ \.\.\.options, skipRefresh: true \}, refreshedAccessToken\)/)
  assert.match(client, /method: options\.method \|\| 'GET'/)
  assert.match(client, /authorizationHeaderPresent: Boolean\(authorization\)/)
  assert.match(client, /authorizationScheme: authorization\?\.split/)
  assert.match(client, /tokenLength: accessToken\?\.length/)
  assert.match(client, /responseCode:/)
  assert.match(client, /responseMessage: safeResponseText/)
  assert.match(client, /requestId/)
  assert.doesNotMatch(client, /logQaDiagnostic\([^\n]*\baccessToken\s*:/)
  assert.match(client, /accessTokenPresent: Boolean\(accessToken\)/)
})

test('detail bottom bar has reply, shared like, server-backed favorite, and real comment navigation', () => {
  const detail = read('app/post/[postId].tsx')
  assert.match(detail, /testID="post-detail-bottom-action-bar"/)
  assert.match(detail, /说点什么\.\.\./)
  assert.match(detail, /<PostLikeButton[\s\S]*liked=/)
  assert.match(detail, /testID="post-detail-favorite-item"/)
  assert.match(detail, /postsApi\.setFavorite\(post\.id, !Boolean\(post\.favoritedByMe\)\)/)
  assert.match(detail, /disabled=\{favoriting \|\| !authReady \|\| status !== 'authenticated' \|\| !user\}/)
  assert.match(detail, /onPress=\{scrollToComments\}/)
  assert.match(detail, /回复 \{post\.replyCount\}/)
  assert.match(detail, /DETAIL_STAR_PATH/)
  assert.match(detail, /<DetailActionItem/)
  assert.match(detail, /Keyboard\.dismiss\(\)/)
  assert.match(detail, /edges=\{\['top'\]\}/)
  assert.match(detail, /useSafeAreaInsets/)
  assert.match(detail, /paddingBottom: Math\.max\(insets\.bottom, 6\)/)
  assert.doesNotMatch(detail, /detailLike|styles\.sendButton/)
  assert.match(read('src/api/posts.ts'), /\/api\/posts\/\$\{encodeURIComponent\(postId\)\}\/favorite/)
})

test('text-card editor uses eight fixed templates and deterministic font fitting for mixed scripts', () => {
  assert.equal(TEXT_CARD_TEMPLATES.length, 8)
  assert.equal(TEXT_CARD_EXPORT_WIDTH, GENERATED_TEXT_CARD_WIDTH)
  assert.equal(TEXT_CARD_EXPORT_HEIGHT, GENERATED_TEXT_CARD_HEIGHT)
  assert.equal(TEXT_CARD_FILE_NAME, 'ecfc-text-card-v1-1080x1317.png')
  const short = fitTextCardFont('新人报')
  const medium = fitTextCardFont('今天也要好好生活🙂\nKeep going')
  const long = fitTextCardFont('中文English混合文字🙂'.repeat(18))
  assert.ok(short && short.fontSizePx === 104)
  assert.ok(medium && medium.lineCount > 1)
  assert.ok(long && long.fontSizePx < 104)
  assert.ok(estimateTextCardLines('第一行\nSecond line ✨', 64) >= 2)
  assert.equal(fitTextCardFont('内容\n'.repeat(120)), null)
})

test('preview and 1080x1317 PNG export share one canvas and existing upload pipeline', () => {
  const editor = read('src/components/TextCardEditor.tsx')
  const canvas = read('src/components/TextCardCanvas.tsx')
  const create = read('app/create-post.tsx')
  assert.ok((editor.match(/<TextCardCanvas/g) || []).length >= 3)
  assert.match(editor, /captureRef\(exportRef\.current, \{[\s\S]*format: 'png'[\s\S]*result: 'tmpfile'/)
  assert.match(editor, /width: TEXT_CARD_EXPORT_WIDTH/)
  assert.match(editor, /height: TEXT_CARD_EXPORT_HEIGHT/)
  assert.match(editor, /exportLogicalWidth = TEXT_CARD_EXPORT_WIDTH \/ PixelRatio\.get\(\)/)
  assert.match(canvas, /justifyContent: 'center'/)
  assert.match(canvas, /textAlign: 'center'/)
  assert.match(create, /onGenerated=\{addAndUploadTextCard\}/)
  assert.match(create, /phase4Api\.uploadContentImage\(form\)/)
  assert.match(create, /new File\(item\.uri\)/)
  assert.match(create, /type: 'image\/png'/)
  assert.match(create, /imageUrls: urls/)
  assert.doesNotMatch(create, /generatedTextCard:\s*true|textCardText\s*:/)
})

test('generated Plaza cards show media and footer without repeated board/title/body; legacy text shows title only', () => {
  const card = read('src/components/PlazaMasonryCard.tsx')
  const feed = read('src/components/PlazaMasonryFeed.tsx')
  assert.match(card, /hasMedia && !generatedTextCard \? <View style=\{styles\.imageCopy\}/)
  assert.match(card, /legacyTextTitle/)
  assert.doesNotMatch(card, /styles\.summary|post\.contentPreview \|\| post\.content/)
  assert.match(feed, /if \(generatedTextCard\) return mediaHeight \+ 47/)
  assert.match(feed, /\(post\) => post\.id/)
  assert.match(feed, /measuredHeights\[postLayoutKey\(post\)\]/)
})

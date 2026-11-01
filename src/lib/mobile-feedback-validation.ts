export const MOBILE_FEEDBACK_MIN_TEXT_LENGTH = 10

/** Matches the API's JavaScript String.trim().length rule exactly. */
export function mobileFeedbackTextLength(content: string) {
  return content.trim().length
}

export function canSubmitMobileFeedback(content: string, uploadedAttachmentCount: number) {
  return mobileFeedbackTextLength(content) >= MOBILE_FEEDBACK_MIN_TEXT_LENGTH || uploadedAttachmentCount > 0
}

export function mobileFeedbackLengthHint(content: string, uploadedAttachmentCount: number) {
  if (uploadedAttachmentCount > 0) return null
  const length = mobileFeedbackTextLength(content)
  if (length === 0) return `至少输入 ${MOBILE_FEEDBACK_MIN_TEXT_LENGTH} 个字，或添加图片`
  const remaining = MOBILE_FEEDBACK_MIN_TEXT_LENGTH - length
  return remaining > 0 ? `还需输入 ${remaining} 个字` : null
}

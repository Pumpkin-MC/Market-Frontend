// Keep persisted report reasons independent of the current UI language.
export const REPORT_REASONS = [
  { value: 'Malware or malicious code', key: 'storeUi.reason_malware' },
  { value: 'Stolen or plagiarised content', key: 'storeUi.reason_stolen' },
  { value: 'Misleading description', key: 'storeUi.reason_misleading' },
  { value: 'Broken / non-functional', key: 'storeUi.reason_broken' },
  { value: 'Inappropriate content', key: 'storeUi.reason_content' },
  { value: 'Spam or fake listing', key: 'storeUi.reason_spam' },
  { value: 'Other', key: 'storeUi.category_other' },
] as const;

export const REVIEW_REPORT_REASONS = [
  { value: 'Inappropriate language', key: 'storeUi.reason_language' },
  { value: 'Spam or advertising', key: 'storeUi.reason_ads' },
  { value: 'Hate speech or harassment', key: 'storeUi.reason_hate' },
  { value: 'Off-topic or irrelevant', key: 'storeUi.reason_off_topic' },
  { value: 'Other', key: 'storeUi.category_other' },
] as const;

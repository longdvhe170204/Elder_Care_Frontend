import { getApprovalRequestsById, postApprovalRequestsByIdCancel, postResidencyChangeRequestsByIdContinueAfterAssessment } from '@/api'

// Q-565: quyết định của gia đình khi mức Bác sĩ đánh giá khác mức đề nghị; dùng ở phiếu đánh giá và ở việc còn lại của Bác sĩ
export const DECISIONS = [
  ['KEEP_REQUESTED', 'Người đại diện vẫn giữ mức đã đề nghị'],
  ['FOLLOW_ASSESSMENT', 'Người đại diện đồng ý theo mức Bác sĩ'],
  ['WITHDRAW', 'Người đại diện rút đề nghị (hủy yêu cầu)'],
]

export async function recordCareDecision(id, decision) {
  if (decision === 'WITHDRAW') {
    const { etag } = await getApprovalRequestsById({ path: { id } })
    await postApprovalRequestsByIdCancel({
      path: { id },
      headers: { 'If-Match': etag },
      body: { reason: 'Người đại diện rút đề nghị sau khi Bác sĩ đánh giá lại' },
    })
    return
  }
  await postResidencyChangeRequestsByIdContinueAfterAssessment({
    path: { id },
    headers: { 'Idempotency-Key': crypto.randomUUID() },
    body: { decision },
  })
}

import { getApprovalRequestsById, postApprovalRequestsByIdCancel, postResidencyChangeRequestsByIdContinueAfterAssessment } from '@/api'

// Q-571: Bác sĩ trao đổi với người đại diện lúc đánh giá rồi chọn luôn mức đã thống nhất; yêu cầu đổi mức theo mức đó
export async function recordCareDecision(id, decision) {
  if (decision === 'WITHDRAW') {
    const { etag } = await getApprovalRequestsById({ path: { id } })
    await postApprovalRequestsByIdCancel({
      path: { id },
      headers: { 'If-Match': etag },
      body: { reason: 'Đã thống nhất với người đại diện giữ mức chăm sóc hiện tại' },
    })
    return
  }
  await postResidencyChangeRequestsByIdContinueAfterAssessment({
    path: { id },
    headers: { 'Idempotency-Key': crypto.randomUUID() },
    body: { decision },
  })
}

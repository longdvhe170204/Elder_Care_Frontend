import { useEffect, useRef, useState } from 'react'
import {
  getResidencyChangeRequestsById,
  getResidentsById,
  getResidentsByIdAssessments,
  postResidentsByIdAssessments,
} from '@/api'
import { ProblemAlert } from '@/common/ProblemAlert'
import { problemOf } from '@/common/problem'
import { AssessmentSheet } from './AssessmentForm'

// Mở thẳng phiếu Đánh giá lại từ việc của Bác sĩ ở Tổng quan (D yêu cầu 2026-12-20), không đi qua màn Người cao tuổi:
// có nháp thì mở nháp, chưa có thì lập đánh giá lại rồi mở. Có requestId (đánh giá xong mà chưa ghi quyết định của
// người đại diện) thì mở lại đúng phiếu đã xác nhận của yêu cầu đó.
export function ReassessSheet({ residentId, requestId, onClose, onConfirmed }) {
  const [opened, setOpened] = useState(null)
  const [failure, setFailure] = useState(null)
  const started = useRef(false)

  useEffect(() => {
    if (started.current) return
    started.current = true
    const path = { id: residentId }
    const draftOf = async () => (await getResidentsByIdAssessments({ path })).data.find((a) => a.status === 'DRAFT')
    const load = async () => {
      const { data: profile } = await getResidentsById({ path })
      if (requestId) {
        const { data: request } = await getResidencyChangeRequestsById({ path: { id: requestId } })
        setOpened({ profile, assessmentId: request.assessedCareLevel.assessmentId })
        return
      }
      let draft = await draftOf()
      if (!draft) {
        await postResidentsByIdAssessments({
          path,
          headers: { 'Idempotency-Key': crypto.randomUUID() },
          body: { type: 'REASSESSMENT' },
        })
        draft = await draftOf()
      }
      setOpened({ profile, assessmentId: draft.id })
    }
    load().catch((e) => setFailure(problemOf(e)))
  }, [residentId, requestId])

  if (failure) return <ProblemAlert problem={failure} />
  if (!opened) return null
  return (
    <AssessmentSheet
      assessmentId={opened.assessmentId}
      residentId={residentId}
      residentName={opened.profile.personalInfo?.fullName}
      resident={opened.profile}
      canConfirm={(opened.profile.allowedCommands ?? []).includes('CONFIRM_ASSESSMENT')}
      onClose={onClose}
      onChanged={() => {}}
      onConfirmed={onConfirmed}
    />
  )
}

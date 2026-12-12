import { useEffect, useState } from 'react'
import { getResidentsByResidentIdVitalSigns, getVitalSignCatalog } from '@/api/api007'
import { ProblemAlert } from '@/common/ProblemAlert'
import { usePermissions } from '@/common/permissions/permissions'
import { problemOf } from '@/common/problem'
import { RecordForm } from './VitalSignTab'

// Đo lại ngay ở checklist cho công việc đo đang chờ xác nhận (005 FR-034, BR-M06-04): tìm bản ghi "chờ đo lại" của công
// việc trong lịch sử chỉ số rồi dùng cùng form đo lại của phần Chỉ số.
export function TaskRemeasure({ residentId, taskId, onSaved }) {
  const { can } = usePermissions()
  const allowed = can('VITAL_SIGN', 'CREATE')
  const [data, setData] = useState(null)
  const [failure, setFailure] = useState(null)

  useEffect(() => {
    if (!allowed) return
    let active = true
    Promise.all([getVitalSignCatalog({}), getResidentsByResidentIdVitalSigns({ path: { residentId } })]).then(
      ([catalog, records]) => {
        if (!active) return
        const pending = records.data.find(
          (r) => r.taskId === taskId && r.confirmationStatus === 'AWAITING_REMEASUREMENT',
        )
        setData({ catalog: catalog.data, pending })
      },
      (error) => active && setFailure(problemOf(error)),
    )
    return () => {
      active = false
    }
  }, [allowed, residentId, taskId])

  if (failure) return <ProblemAlert problem={failure} />
  if (!allowed || !data?.pending) return null
  return (
    <RecordForm
      residentId={residentId}
      catalog={data.catalog}
      pending={data.pending}
      onSaved={() => onSaved('Đã lưu lần đo lại.')}
    />
  )
}

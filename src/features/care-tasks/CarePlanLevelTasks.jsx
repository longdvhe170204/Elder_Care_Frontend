import { useEffect, useState } from 'react'
import { getResidentsByResidentIdCarePlanLinkedSchedule } from '@/api'
import { StatusBadge } from '@/common/StatusBadge'
import { formatDate } from '@/common/dateTime'
import { todayIso } from '@/common/dateText'
import { CARE_ROLES } from './carePlanLabels'

// Q-571: việc riêng của mức chăm sóc (mốc sinh hoạt có loại công việc) có sẵn trong kế hoạch từ lúc tiếp nhận, theo mức
// hiện tại; Bác sĩ không phải nhập và không sửa ở đây. Không đọc được hoặc không có việc nào thì không hiện gì.
export function CarePlanLevelTasks({ residentId, typeName, reload = 0 }) {
  const [state, setState] = useState({ residentId: null, tasks: [] })
  useEffect(() => {
    let cancelled = false
    const show = (tasks) => {
      if (!cancelled) setState({ residentId, tasks })
    }
    getResidentsByResidentIdCarePlanLinkedSchedule({ path: { residentId } })
      .then(({ data }) => show(data?.careLevelTasks ?? []))
      .catch(() => show([]))
    return () => {
      cancelled = true
    }
  }, [residentId, reload])
  if (state.residentId !== residentId || state.tasks.length === 0) return null
  const today = todayIso()
  return (
    <section aria-label="Việc theo mức chăm sóc" className="flex flex-col gap-3 rounded-xl border bg-card p-4">
      <div className="flex flex-col gap-1">
        <h3 className="type-title">Việc theo mức chăm sóc</h3>
        <p className="type-body-sm text-muted-foreground">
          Có sẵn mỗi ngày theo mức chăm sóc của người cao tuổi, không cần nhập vào kế hoạch.
        </p>
      </div>
      <ul className="flex flex-col divide-y">
        {state.tasks.map((task) => (
          <li key={`${task.time}-${task.name}`} className="flex flex-wrap items-baseline gap-x-3 gap-y-1 py-2">
            <span className="font-semibold tabular-nums">{task.time}</span>
            <span className="font-semibold">{task.name}</span>
            <span className="type-body-sm text-muted-foreground">
              {[typeName?.(task.taskTypeId), CARE_ROLES[task.performerRole]].filter(Boolean).join(' · ')}
            </span>
            {task.effectiveFrom > today && <StatusBadge status={`Áp dụng từ ${formatDate(task.effectiveFrom)}`} />}
          </li>
        ))}
      </ul>
    </section>
  )
}

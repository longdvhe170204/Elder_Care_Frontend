import { useEffect, useState } from 'react'
import { getCareTasksWeekDrafts, postCareTasksWeekDrafts, postCareTasksWeekDraftsPublish } from '@/api'
import { Button } from '@/components/ui/button'
import { ProblemAlert } from '@/common/ProblemAlert'
import { problemOf } from '@/common/problem'
import { CareField } from './CareField'
import { mondayOf } from './shiftPlanning'

const iso = (d) => d.toLocaleDateString('sv-SE')

function nextMonday(today = new Date()) {
  const date = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 7)
  return mondayOf(iso(date))
}

const dayText = (value) => value.split('-').reverse().join('/')

// Q-475 (FR-054): Trưởng tầng lập công việc mỗi tuần một lần cho tầng của mình. "Chép từ kế hoạch" tạo việc Nháp theo
// mục kế hoạch và bữa ăn (việc Hỗ trợ ăn), người thực hiện tự giao theo vai trò; nhân viên chỉ thấy sau khi công bố.
export function WeekPlanningPanel({ floorAreaId, floorName }) {
  const [week, setWeek] = useState(() => nextMonday())
  const [drafts, setDrafts] = useState(null)
  const [message, setMessage] = useState('')
  const [problem, setProblem] = useState(null)
  const [busy, setBusy] = useState(false)
  const [reload, setReload] = useState(0)
  useEffect(() => {
    let current = true
    getCareTasksWeekDrafts({ query: { floorAreaId, weekStart: week } })
      .then(({ data }) => current && setDrafts(data.length))
      .catch((error) => current && setProblem(problemOf(error)))
    return () => {
      current = false
    }
  }, [floorAreaId, week, reload])
  async function run(operation, done) {
    setBusy(true)
    setProblem(null)
    setMessage('')
    try {
      const { data } = await operation({
        body: { floorAreaId, weekStart: week },
        headers: { 'Idempotency-Key': crypto.randomUUID() },
      })
      setMessage(done(data))
      setReload((n) => n + 1)
    } catch (error) {
      setProblem(problemOf(error))
    } finally {
      setBusy(false)
    }
  }
  const end = (() => {
    const [y, m, d] = week.split('-').map(Number)
    return iso(new Date(y, m - 1, d + 6))
  })()
  return (
    <section aria-labelledby="week-planning" className="flex flex-col gap-3 rounded-xl border bg-card p-4">
      <div>
        <h2 id="week-planning" className="type-title">
          Công việc tuần{floorName ? ` · ${floorName}` : ''}
        </h2>
        <p className="type-body-sm text-muted-foreground">
          Lập mỗi tuần một lần từ kế hoạch chăm sóc và lịch bữa. Việc tự giao cho Điều dưỡng, Nhân viên chăm sóc được phân
          công người cao tuổi trong ca; nhân viên chỉ thấy sau khi công bố.
        </p>
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <div className="w-48">
          <CareField
            label="Tuần bắt đầu thứ Hai"
            type="date"
            value={week}
            onChange={(value) => value && setWeek(mondayOf(value))}
          />
        </div>
        <p className="type-body-sm text-muted-foreground sm:pb-3">
          {dayText(week)} – {dayText(end)}
          {drafts != null && ` · ${drafts} việc Nháp chưa công bố`}
        </p>
        <div className="ml-auto flex flex-wrap gap-3">
          <Button
            variant="outline"
            disabled={busy}
            onClick={() =>
              run(postCareTasksWeekDrafts, (r) => `Đã chép ${r.created} việc Nháp, bỏ qua ${r.skipped} mốc đã có hoặc không hợp lệ.`)
            }
          >
            Chép từ kế hoạch
          </Button>
          <Button
            disabled={busy || !drafts}
            onClick={() => run(postCareTasksWeekDraftsPublish, (r) => `Đã công bố ${r.published} công việc.`)}
          >
            Công bố công việc tuần
          </Button>
        </div>
      </div>
      <p role="status" className="type-body-sm empty:hidden">
        {message}
      </p>
      <ProblemAlert problem={problem} />
    </section>
  )
}

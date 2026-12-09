import { useEffect, useState } from 'react'
import { getCareTasksById, getNonPerformanceReasonTypes } from '@/api/api005'
import { Button } from '@/components/ui/button'
import { FieldError } from '@/components/ui/field'
import { TASK_CHOICE, canRecordHere, canSkipHere, needsRecordElsewhere } from './overdueTaskClose'

// Hộp đóng cảnh báo việc quá hạn: chọn luôn số phận của việc (làm xong, không làm được, để sau).
export function OverdueTaskChoice({ taskId, value, onChange, onOpenTask, showError }) {
  const [task, setTask] = useState(null)
  const [reasons, setReasons] = useState([])

  useEffect(() => {
    let cancelled = false
    getCareTasksById({ path: { id: taskId } }).then(
      ({ data }) => !cancelled && setTask(data),
      () => {},
    )
    getNonPerformanceReasonTypes().then(
      ({ data }) => {
        const rows = Array.isArray(data) ? data : (data?.items ?? [])
        if (!cancelled) setReasons(rows.filter((r) => r.status === 'ACTIVE'))
      },
      () => {},
    )
    return () => {
      cancelled = true
    }
  }, [taskId])

  const done = canRecordHere(task)
  const skip = canSkipHere(task, reasons)
  if (!task || (!done && !skip && !needsRecordElsewhere(task))) return null

  const choose = (choice) => onChange({ choice, reasonId: choice === TASK_CHOICE.skip ? value.reasonId : '' })

  return (
    <fieldset className="flex flex-col gap-2 rounded-lg border p-3">
      <legend className="type-label px-1">Việc đang quá hạn: {task.content || task.taskType}</legend>
      <label className="flex min-h-11 items-center gap-3">
        <input
          type="radio"
          name="overdue-task-choice"
          className="size-5 accent-primary"
          checked={value.choice === TASK_CHOICE.keep}
          onChange={() => choose(TASK_CHOICE.keep)}
        />
        Để việc đó sau
      </label>
      {done && (
        <label className="flex min-h-11 items-center gap-3">
          <input
            type="radio"
            name="overdue-task-choice"
            className="size-5 accent-primary"
            checked={value.choice === TASK_CHOICE.done}
            onChange={() => choose(TASK_CHOICE.done)}
          />
          Việc đã làm xong: ghi hoàn thành muộn
        </label>
      )}
      {needsRecordElsewhere(task) && (
        <p className="type-body-sm text-muted-foreground">
          Việc này cần nhập kết quả riêng.{' '}
          <Button type="button" variant="link" className="h-auto p-0" onClick={onOpenTask}>
            Mở việc
          </Button>
        </p>
      )}
      {skip && (
        <label className="flex min-h-11 items-center gap-3">
          <input
            type="radio"
            name="overdue-task-choice"
            className="size-5 accent-primary"
            checked={value.choice === TASK_CHOICE.skip}
            onChange={() => choose(TASK_CHOICE.skip)}
          />
          Việc không làm được: ghi không thực hiện
        </label>
      )}
      {value.choice === TASK_CHOICE.skip && (
        <div role="group" aria-label="Loại lý do không thực hiện" className="ml-8 flex flex-col gap-1">
          {reasons.map((r) => (
            <label key={r.id} className="flex min-h-11 items-center gap-3">
              <input
                type="radio"
                name="overdue-task-reason"
                className="size-5 accent-primary"
                checked={value.reasonId === String(r.id)}
                onChange={() => onChange({ choice: TASK_CHOICE.skip, reasonId: String(r.id) })}
              />
              {r.name}
            </label>
          ))}
          {showError && !value.reasonId && <FieldError>Chọn loại lý do không thực hiện</FieldError>}
        </div>
      )}
    </fieldset>
  )
}

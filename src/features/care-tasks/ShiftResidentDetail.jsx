import { useState } from 'react'
import { postCareTasksByIdReassign } from '@/api'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { ProblemAlert } from '@/common/ProblemAlert'
import { problemOf } from '@/common/problem'
import { CARE_ROLE_LABELS, NURSE, isOpenTask } from './shiftAssignment'
import { formatDate, dateOf } from './shiftPlanning'

const control = 'h-11 w-full rounded-lg border border-input bg-popover px-3 focus-visible:outline-ring'

// Nhân viên làm được việc của vai trò: việc Chăm sóc thì cả Điều dưỡng (Q-475 ghi thay), việc y tế chỉ Điều dưỡng
const eligible = (members, role) => members.filter((m) => role !== NURSE || m.role === NURSE)

// Khung chi tiết một người cao tuổi trong ca (Q-478): việc theo giờ dự kiến; việc đã gửi đổi được người làm, người
// phụ trách chung của cụ giữ nguyên.
export function ShiftResidentDetail({ row, shift, shiftName, members, staffName, residentName, canReassign, onClose, onChanged }) {
  const [editing, setEditing] = useState(null)
  const [choice, setChoice] = useState('')
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState(null)
  const open = row !== null
  const work = row?.work
  const name = row ? residentName(row.resident.residentId) : ''

  async function reassign(task) {
    setBusy(true)
    setFailure(null)
    try {
      await postCareTasksByIdReassign({
        path: { id: task.id },
        headers: { 'Idempotency-Key': crypto.randomUUID() },
        body: { recipientId: Number(choice), reason: 'Đổi người làm ở màn Phân công chăm sóc trong ca' },
      })
      setEditing(null)
      onChanged()
    } catch (error) {
      setFailure(problemOf(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        if (next) return
        setEditing(null)
        setFailure(null)
        onClose()
      }}
    >
      <SheetContent side="center" className="flex flex-col gap-4 overflow-y-auto p-6 sm:max-w-lg">
        {row && (
          <>
            <SheetHeader className="p-0 pr-8">
              <SheetTitle className="type-title">{name}</SheetTitle>
              <SheetDescription>{row.present ? 'Đang ở trong viện' : 'Vắng mặt trong ca'}</SheetDescription>
            </SheetHeader>
            <div className="flex flex-col gap-1 rounded-xl bg-muted p-4">
              <p className="type-label">
                {shiftName} · {formatDate(dateOf(shift.startsAt))}
              </p>
              <p className="type-body-sm text-muted-foreground">
                {work.care.count} việc chăm sóc · {work.care.minutes} phút / {work.medical.count} việc y tế ·{' '}
                {work.medical.minutes} phút
              </p>
              <p className="type-body-sm">Chăm sóc: {row.caregiver ? staffName(row.caregiver.staffId) : 'Chưa phân'}</p>
              <p className="type-body-sm">Điều dưỡng: {row.nurse ? staffName(row.nurse.staffId) : 'Chưa phân'}</p>
            </div>
            <h3 className="type-label">Công việc theo giờ dự kiến</h3>
            <ProblemAlert problem={failure} />
            {work.items.length ? (
              <ul className="flex flex-col gap-2" aria-label={`Công việc của ${name}`}>
                {work.items.map((item) => {
                  const owner = item.role === NURSE ? row.nurse : row.caregiver
                  const who = item.sent
                    ? item.task.performer || 'Việc chung của tầng'
                    : owner
                      ? `Sẽ giao: ${staffName(owner.staffId)}`
                      : 'Chưa có người phụ trách, sẽ thành việc chung'
                  const changeable = canReassign && item.sent && isOpenTask(item.task)
                  return (
                    <li key={item.key} className="flex flex-col gap-1 rounded-xl border bg-card p-4">
                      <p className="type-label tabular-nums">
                        {item.time} · {item.label}
                      </p>
                      <p className="type-caption text-muted-foreground">
                        {[item.source, item.role === NURSE ? 'Y tế' : null, `${item.minutes} phút`]
                          .filter(Boolean)
                          .join(' · ')}
                      </p>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className={item.past ? 'type-body-sm text-muted-foreground' : 'type-body-sm'}>
                          {item.past ? 'Đã qua giờ, chưa lập' : who}
                          {!item.sent && !item.past && <span className="text-muted-foreground"> · Chưa gửi</span>}
                        </span>
                        {changeable && editing !== item.key && (
                          <Button
                            variant="link"
                            className="h-auto p-0"
                            aria-label={`Đổi người làm việc ${item.label} lúc ${item.time}`}
                            onClick={() => {
                              setEditing(item.key)
                              setChoice('')
                              setFailure(null)
                            }}
                          >
                            Đổi người
                          </Button>
                        )}
                      </div>
                      {editing === item.key && (
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <select
                            aria-label={`Người làm mới cho việc ${item.label}`}
                            value={choice}
                            onChange={(e) => setChoice(e.target.value)}
                            className={`${control} min-w-0 flex-1`}
                          >
                            <option value="">Chọn người trong ca</option>
                            {eligible(members, item.role).map((m) => (
                              <option key={m.staffId} value={m.staffId}>
                                {staffName(m.staffId)} · {CARE_ROLE_LABELS[m.role]}
                              </option>
                            ))}
                          </select>
                          <Button disabled={!choice || busy} onClick={() => reassign(item.task)}>
                            Lưu
                          </Button>
                          <Button variant="outline" disabled={busy} onClick={() => setEditing(null)}>
                            Hủy
                          </Button>
                        </div>
                      )}
                    </li>
                  )
                })}
              </ul>
            ) : (
              <p className="type-body-sm text-muted-foreground">
                {work.hasPlan ? 'Không có việc trong ca này.' : 'Chưa có kế hoạch chăm sóc, chưa xác định được việc trong ca.'}
              </p>
            )}
            <p className="type-caption text-muted-foreground">
              Đổi người ở từng việc khi cần. Người phụ trách chung của cụ vẫn được giữ lại.
            </p>
            <Button className="h-11" onClick={onClose}>
              Đóng chi tiết
            </Button>
          </>
        )}
      </SheetContent>
    </Sheet>
  )
}

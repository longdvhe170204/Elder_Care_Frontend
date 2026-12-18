import { useState } from 'react'
import { postShiftsByShiftIdCareTasksPlanFromCarePlans } from '@/api'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { ProblemAlert } from '@/common/ProblemAlert'
import { problemOf } from '@/common/problem'

// Rà soát trước khi gửi (Q-478): số người cao tuổi đã có người phụ trách, giờ trực; Gửi thì lập việc của ca từ
// kế hoạch, giao theo người phụ trách đã phân.
// Chủ dự án 2026-12-09: gửi được cả tuần một lần (weekLabel, onWeek): sau khi gửi ca này, chép người phụ trách sang ca
// cùng giờ, cùng tầng của các ngày sau trong tuần rồi gửi việc của từng ca đó.
export function ShiftSendDialog({ open, onOpenChange, shiftId, context, board, onSent, weekLabel, onWeek }) {
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState(null)
  // Bước đang chạy khi gửi (ca này, rồi từng ngày sau nếu gửi cả tuần)
  const [progress, setProgress] = useState('')
  const [key] = useState(() => crypto.randomUUID())
  const [week, setWeek] = useState(!!onWeek)
  const staff = board.staffInvolved

  async function send() {
    setBusy(true)
    setFailure(null)
    try {
      if (board.pending) setProgress('Ca này: lập việc')
      const { data } = board.pending
        ? await postShiftsByShiftIdCareTasksPlanFromCarePlans({
            path: { shiftId },
            headers: { 'Idempotency-Key': `${key}-${board.pending}` },
          })
        : { data: { created: 0, skipped: 0 } }
      const weekResult = week && onWeek ? await onWeek(setProgress) : null
      onSent(data, weekResult)
    } catch (error) {
      setFailure(problemOf(error))
    } finally {
      setBusy(false)
      setProgress('')
    }
  }

  const lines = [
    ['Người cao tuổi đã có người phụ trách', `${board.withCaregiver}/${board.present}`],
    ['Người cao tuổi cần điều dưỡng', `${board.withNurse}/${board.needNurse}`],
    ['Giờ trực chung đã phân', `${board.duties.length}`],
    ['Việc sẽ gửi', `${board.pending}`],
  ]
  return (
    <Dialog open={open} onOpenChange={(next) => !busy && onOpenChange(next)}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="type-title">
            {board.sent ? 'Gửi cập nhật cho nhân viên?' : 'Gửi phân công cho nhân viên?'}
          </DialogTitle>
          <DialogDescription>{context}</DialogDescription>
        </DialogHeader>
        <dl className="flex flex-col gap-2 rounded-xl bg-muted p-4">
          {lines.map(([label, value]) => (
            <div key={label} className="flex items-center justify-between gap-3">
              <dt className="type-body-sm">{label}</dt>
              <dd className="type-label tabular-nums text-success-foreground">{value}</dd>
            </div>
          ))}
        </dl>
        {board.missing.length > 0 && (
          <p role="alert" className="rounded-xl border border-warning-foreground/40 bg-warning/15 p-3 type-body-sm">
            {`Còn ${board.missing.length} vị trí chưa có người phụ trách. Vẫn gửi được: việc của vị trí đó thành việc chung của ca.`}
          </p>
        )}
        {onWeek && (
          <label className="flex min-h-11 cursor-pointer items-start gap-3 rounded-xl border p-3">
            <input
              type="checkbox"
              className="mt-1 size-5 accent-primary"
              checked={week}
              disabled={busy}
              onChange={(e) => setWeek(e.target.checked)}
            />
            {/* Chủ dự án 2026-12-14: bỏ đoạn giải thích dài, chỉ giữ dòng áp dụng */}
            <span className="type-label">Áp dụng cho {weekLabel}</span>
          </label>
        )}
        <ProblemAlert problem={failure} />
        {busy && progress && (
          <p role="status" className="type-body-sm text-muted-foreground tabular-nums">
            {progress}
          </p>
        )}
        <p className="type-body-sm text-muted-foreground">
          Sau khi gửi, {staff} nhân viên trong ca sẽ nhìn thấy công việc trên ứng dụng.
        </p>
        <DialogFooter>
          <Button variant="outline" className="h-11" disabled={busy} onClick={() => onOpenChange(false)}>
            Quay lại
          </Button>
          <Button className="h-11" disabled={busy || (!board.pending && !(week && onWeek))} onClick={send}>
            {busy ? 'Đang gửi…' : week && onWeek ? 'Gửi cả tuần' : `Gửi cho ${staff} nhân viên`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

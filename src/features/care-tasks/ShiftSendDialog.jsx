import { useState } from 'react'
import { postShiftsByShiftIdCareTasksPlanFromCarePlans } from '@/api'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { ProblemAlert } from '@/common/ProblemAlert'
import { problemOf } from '@/common/problem'

// Rà soát trước khi gửi (Q-478): số người cao tuổi đã có người phụ trách, giờ trực, lưu ý; Gửi thì lập việc của ca từ
// kế hoạch, giao theo người phụ trách đã phân.
export function ShiftSendDialog({ open, onOpenChange, shiftId, context, board, residentName, staffName, onSent }) {
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState(null)
  const [key] = useState(() => crypto.randomUUID())
  const staff = board.staffInvolved

  async function send() {
    setBusy(true)
    setFailure(null)
    try {
      const { data } = await postShiftsByShiftIdCareTasksPlanFromCarePlans({
        path: { shiftId },
        headers: { 'Idempotency-Key': `${key}-${board.pending}` },
      })
      onSent(data)
    } catch (error) {
      setFailure(problemOf(error))
    } finally {
      setBusy(false)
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
        {board.withoutPlan.map((r) => (
          <div key={r.resident.residentId} className="flex flex-col gap-1 rounded-xl bg-muted p-4">
            <p className="type-label text-warning-foreground">
              Đã ghi nhận: {residentName(r.resident.residentId)} chưa có kế hoạch
            </p>
            <p className="type-body-sm text-muted-foreground">
              {r.caregiver ? `${staffName(r.caregiver.staffId)} phụ trách. ` : ''}Cần bổ sung kế hoạch chăm sóc và giao
              riêng việc cần thực hiện ngay.
            </p>
          </div>
        ))}
        <ProblemAlert problem={failure} />
        <p className="type-body-sm text-muted-foreground">
          Sau khi gửi, {staff} nhân viên trong ca sẽ nhìn thấy công việc trên ứng dụng.
        </p>
        <DialogFooter>
          <Button variant="outline" className="h-11" disabled={busy} onClick={() => onOpenChange(false)}>
            Quay lại
          </Button>
          <Button className="h-11" disabled={busy || !board.pending} onClick={send}>
            {busy ? 'Đang gửi…' : `Gửi cho ${staff} nhân viên`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

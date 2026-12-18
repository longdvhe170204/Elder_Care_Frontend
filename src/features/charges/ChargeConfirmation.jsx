import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Field, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Textarea } from '@/components/ui/textarea'
import { ProblemAlert } from '@/common/ProblemAlert'
import { money } from './chargeLabels'

const ACTIONS = {
  SUBMIT: ['Gửi Quản lý viện chốt bảng', 'Xác nhận gửi'],
  FINALIZE: ['Duyệt và chốt bảng', 'Xác nhận duyệt và chốt'],
  RETURN_STATEMENT: ['Trả lại bảng cho Hành chính', 'Xác nhận trả lại bảng'],
  CANCEL: ['Xác nhận hủy khoản', 'Xác nhận hủy khoản'],
}
// Q-467: Hành chính không chốt bảng nào, kể cả bảng kỳ cuối; bảng kỳ cuối cũng gửi Quản lý viện chốt
const NOTES = {
  SUBMIT: 'Bảng chuyển sang Chờ chốt, Quản lý viện được báo; các khoản nháp coi như đã kiểm tra.',
  FINALIZE:
    'Mọi khoản của bảng được duyệt cùng lệnh. Bảng khóa lại, tổng bảng trừ ngay vào số dư, người thân có quyền xem chi phí được báo, Kế toán xuất file và phát hành phiếu báo phí.',
  RETURN_STATEMENT: 'Bảng về Đang mở để Hành chính sửa, mọi khoản về Nháp.',
}

export function ChargeConfirmation({
  intent,
  statement,
  pending,
  stale,
  invalidReason,
  problem,
  onReason,
  onConfirm,
  onReload,
  onClose,
}) {
  const required = ['RETURN_STATEMENT', 'CANCEL'].includes(intent.operation) || intent.excess
  const labels = ACTIONS[intent.operation]
  const reasonLabel = intent.excess ? 'Lý do chấp nhận phần vượt (bắt buộc)' : 'Lý do (bắt buộc)'
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !pending) onClose()
      }}
    >
      <DialogContent showCloseButton={false}>
        <DialogHeader>
          <DialogTitle>{labels[0]}</DialogTitle>
          <DialogDescription>
            Bảng #{statement.id}, người cao tuổi mã {statement.residentId}. Hãy xem lại trước khi thực hiện.
            {NOTES[intent.operation] && ` ${NOTES[intent.operation]}`}
          </DialogDescription>
        </DialogHeader>
        <form
          onSubmit={(event) => {
            event.preventDefault()
            onConfirm(required)
          }}
          className="flex flex-col gap-4"
        >
          <p className="type-body-sm">
            Tổng bảng: <span className="tabular-nums">{money(statement.total)}</span>.
          </p>
          {intent.operation === 'FINALIZE' && (
            <p className="type-body-sm">
              Sau khi chốt, bảng và khoản đã chốt không sửa trực tiếp. Sai sót xử lý bằng khoản điều chỉnh ở mục Biến
              động sau chốt.
            </p>
          )}
          {intent.excess && (
            <p className="type-body-sm text-(--warning-foreground)">
              Bảng có khoản mua hộ vượt số người đại diện đã đồng ý. Người đại diện được báo kèm lý do.
            </p>
          )}
          {required && (
            <FieldGroup>
              <Field data-invalid={invalidReason || undefined}>
                <FieldLabel htmlFor="charge-command-reason">{reasonLabel}</FieldLabel>
                <Textarea
                  id="charge-command-reason"
                  maxLength={2000}
                  value={intent.reason}
                  disabled={pending}
                  aria-required="true"
                  aria-invalid={invalidReason || undefined}
                  onChange={(event) => onReason(event.target.value)}
                />
                {invalidReason && <FieldError>Cần nhập lý do trước khi thực hiện.</FieldError>}
              </Field>
            </FieldGroup>
          )}
          <ProblemAlert problem={problem}>
            {stale && (
              <>
                <p>Dữ liệu bảng đã thay đổi. Tải lại và xem thông tin mới trước khi xác nhận.</p>
                <Button type="button" variant="outline" disabled={pending} onClick={onReload}>
                  Tải lại bảng
                </Button>
              </>
            )}
          </ProblemAlert>
          <DialogFooter>
            <Button type="button" variant="outline" disabled={pending} onClick={onClose}>
              Quay lại
            </Button>
            <Button type="submit" disabled={pending || stale}>
              {pending ? 'Đang thực hiện…' : labels[1]}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from '@/components/ui/dialog'

// Báo kết quả lệnh bằng hộp thoại giữa màn (góp ý demo BF-10 2026-12-06, E chốt cho màn của E: Chi phí, Nhân sự ca làm,
// Kết thúc lưu trú; DESIGN.md 7.4). Màn giữ trạng thái kết quả; `onClose` xóa trạng thái đó.
export function ResultDialog({ open, title = 'Đã thực hiện', onClose, children }) {
  if (!open) return null
  return (
    <Dialog open onOpenChange={(next) => !next && onClose()}>
      <DialogContent showCloseButton={false} className="sm:max-w-md">
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription render={<div />} className="flex flex-col gap-2 text-foreground">
          {children}
        </DialogDescription>
        <DialogFooter>
          <Button className="h-11" onClick={onClose}>
            Đóng
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

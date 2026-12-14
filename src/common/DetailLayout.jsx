import { Sheet, SheetDescription, SheetTitle } from '@/components/ui/sheet'
import { cn } from '@/lib/utils'
import { PopupContent } from './PopupContent'

// Danh sách và chi tiết (DESIGN.md mục 0, 7.2, 6.61.0, chủ dự án 2026-12-13): chi tiết mở trong popup giữa màn ở mọi
// bề ngang, danh sách rộng hết màn. Popup đóng bằng Esc hoặc nút Đóng và trả focus về mục đã mở (WCAG 2.1.2).
// renderDetail nhận { Title, Description } để popup có đúng tiêu đề cho trình đọc màn hình; label đặt tên popup khi
// chi tiết không tự vẽ tiêu đề.
// popup ('sm' | 'md' | 'lg'): cỡ popup, mặc định 'md'. lg cao cố định, không đệm: chi tiết tự chia hai cột bằng TwoPane.
export function DetailLayout({ open, onClose, label, renderDetail, popup = 'md', children }) {
  return (
    <div className="mx-auto flex w-full max-w-[1600px] flex-col gap-5">
      <div className="flex min-w-0 flex-col gap-5">{children}</div>

      <Sheet open={open} onOpenChange={(next) => !next && onClose()}>
        <PopupContent
          size={popup}
          aria-label={label}
          className={cn(popup === 'lg' && 'h-[min(40rem,90dvh)] gap-0 overflow-hidden p-0 [&_[data-slot=sheet-title]]:pr-0')}
        >
          {open && renderDetail({ Title: SheetTitle, Description: SheetDescription })}
        </PopupContent>
      </Sheet>
    </div>
  )
}

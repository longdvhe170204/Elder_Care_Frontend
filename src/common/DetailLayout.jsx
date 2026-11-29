import { useEffect, useRef } from 'react'
import { X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet'
import { cn } from '@/lib/utils'
import { useWide } from './useWide'

// Danh sách và khung chi tiết (DESIGN.md mục 5, 7.2 detail-panel). Từ 1280px: khung cố định bên phải 420px, chỉ hiện
// khi đã chọn một mục; mở thì focus vào khung, có nút Đóng và Esc, đóng thì focus trở về mục đã mở (WCAG 2.1.2).
// Hẹp hơn: Sheet mở đè (Sheet tự trả focus). renderDetail nhận { Title, Description } để khung và Sheet có đúng
// tiêu đề cho trình đọc màn hình; detailKey đổi khi chọn mục khác. sheetOnly: danh sách nằm trong hộp thoại (không có
// chỗ cho khung cố định) thì chi tiết luôn mở bằng Sheet. popup (người dùng chốt riêng hai màn phê duyệt, thông báo
// ngày 2026-11-30, DESIGN.md mục 0): chi tiết mở bằng hộp thoại giữa màn ở mọi khổ (Dialog tự trả focus, đóng bằng Esc).
export function DetailLayout({
  open,
  detailKey,
  onClose,
  label,
  renderDetail,
  sheetOnly = false,
  popup = false,
  children,
}) {
  const wideScreen = useWide()
  if (popup)
    return (
      <div className="mx-auto flex w-full max-w-[1600px] flex-col gap-5">
        {children}
        <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
          <DialogContent
            aria-label={label}
            showCloseButton={false}
            className="max-h-[90vh] overflow-y-auto sm:max-w-3xl [&_[data-slot=dialog-title]]:pr-10"
          >
            {open && renderDetail({ Title: DialogTitle, Description: DialogDescription })}
            <DialogClose
              render={
                <Button variant="ghost" size="icon" className="absolute top-2 right-2" aria-label="Đóng chi tiết" />
              }
            >
              <X aria-hidden="true" />
            </DialogClose>
          </DialogContent>
        </Dialog>
      </div>
    )
  return (
    <PanelLayout
      wide={wideScreen && !sheetOnly}
      open={open}
      detailKey={detailKey}
      onClose={onClose}
      label={label}
      renderDetail={renderDetail}
    >
      {children}
    </PanelLayout>
  )
}

function PanelLayout({ wide, open, detailKey, onClose, label, renderDetail, children }) {
  const panelOpen = wide && open
  const panelRef = useRef(null)
  const triggerRef = useRef(null)
  const wasOpen = useRef(false)

  useEffect(() => {
    if (panelOpen) {
      triggerRef.current = document.activeElement
      panelRef.current?.focus()
    } else if (wasOpen.current) {
      const trigger = triggerRef.current
      requestAnimationFrame(() => trigger?.focus?.())
    }
    wasOpen.current = panelOpen
  }, [panelOpen, detailKey])

  return (
    <div
      className={cn(
        'mx-auto flex w-full max-w-[1600px] flex-col gap-5',
        panelOpen && 'grid grid-cols-[minmax(0,1fr)_420px] items-start gap-0',
      )}
    >
      <div className={cn('flex min-w-0 flex-col gap-5', panelOpen && 'pr-8')}>{children}</div>

      {panelOpen && (
        <aside
          ref={panelRef}
          tabIndex={-1}
          aria-label={label}
          onKeyDown={(event) => {
            // Sheet mở chồng từ khung (phần của hồ sơ, form) tự đóng bằng Esc; khi đó khung giữ nguyên
            if (event.key === 'Escape' && !document.querySelector('[data-slot="sheet-content"][data-open]')) onClose()
          }}
          className="sticky top-0 -my-6 -mr-8 flex h-screen flex-col gap-2 overflow-y-auto border-l bg-card p-6 outline-none"
        >
          <Button variant="ghost" size="icon" className="self-end" aria-label="Đóng chi tiết" onClick={onClose}>
            <X aria-hidden="true" />
          </Button>
          {renderDetail({ Title: 'h2', Description: 'p' })}
        </aside>
      )}

      <Sheet open={!wide && open} onOpenChange={(next) => !next && onClose()}>
        {/* Nút đóng của Sheet nằm đè góc phải: tiêu đề chừa lề để không chạy xuống dưới nút */}
        <SheetContent className="overflow-y-auto p-6 sm:max-w-lg [&_[data-slot=sheet-title]]:pr-8">
          {!wide && open && renderDetail({ Title: SheetTitle, Description: SheetDescription })}
        </SheetContent>
      </Sheet>
    </div>
  )
}

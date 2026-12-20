import { X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { SheetClose, SheetContent } from '@/components/ui/sheet'
import { cn } from '@/lib/utils'

// Popup giữa màn thay khung phải ở BF-12, BF-14, BF-16 (DESIGN.md 7.2 popup-two-pane, 6.58.0). Nút Đóng 44px.
// Thân vẫn cuộn được làm dự phòng (dữ liệu dài bất thường, phóng to, màn nhỏ); bình thường nội dung phải vừa.
const SIZES = { sm: 'sm:max-w-lg', md: 'sm:max-w-3xl', lg: 'sm:max-w-5xl', xl: 'sm:max-w-5xl' }

export function PopupContent({ size = 'md', className, children, ...props }) {
  return (
    <SheetContent
      side="center"
      showCloseButton={false}
      className={cn('overflow-y-auto p-6 [&_[data-slot=sheet-title]]:pr-12', SIZES[size], className)}
      {...props}
    >
      {children}
      <SheetClose render={<Button variant="ghost" size="icon" className="absolute top-3 right-3 size-11" />}>
        <X aria-hidden="true" />
        <span className="sr-only">Đóng</span>
      </SheetClose>
    </SheetContent>
  )
}

import { useEffect } from 'react'
import { BellRing, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

const SHOW_MS = 12_000

// Thông báo mới (kiểm thử 2026-12-08: số trên mục "Thông báo" đã 99+ thì người dùng không biết có thông báo mới): hộp
// nổi góc dưới bên phải với tiêu đề thông báo mới nhất, bấm Xem mở màn Thông báo; tự ẩn sau 12 giây.
export function NewNotificationToast({ fresh, onOpen, onClose }) {
  useEffect(() => {
    if (!fresh.length) return undefined
    const timer = setTimeout(onClose, SHOW_MS)
    return () => clearTimeout(timer)
  }, [fresh, onClose])

  if (!fresh.length) return null
  const [first] = fresh
  const urgent = fresh.some((n) => n.level === 'URGENT')
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Thông báo mới"
      className={cn(
        'fixed right-4 bottom-4 z-50 flex w-[min(380px,calc(100vw-2rem))] items-start gap-3 rounded-xl border bg-card p-4 shadow-lg',
        urgent && 'border-destructive',
      )}
    >
      <BellRing className={cn('mt-0.5 size-5 shrink-0', urgent ? 'text-destructive' : 'text-primary')} aria-hidden="true" />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <p className="type-label">{fresh.length > 1 ? `${fresh.length} thông báo mới` : 'Thông báo mới'}</p>
        <p className="type-body-sm text-muted-foreground">{first.title}</p>
        <Button variant="link" className="h-auto self-start p-0" onClick={onOpen}>
          Xem thông báo
        </Button>
      </div>
      <button
        type="button"
        aria-label="Đóng thông báo mới"
        onClick={onClose}
        className="rounded-full p-1 text-muted-foreground hover:bg-muted"
      >
        <X className="size-4" aria-hidden="true" />
      </button>
    </div>
  )
}

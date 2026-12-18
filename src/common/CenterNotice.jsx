import { useEffect } from 'react'
import { CircleCheck } from 'lucide-react'

const SHOW_MS = 5_000

// Hộp báo thao tác thành công giữa màn, tự ẩn sau 5 giây (kiểm thử BF-08 2026-12-18: gửi người đại diện xác nhận xong
// người dùng không thấy đã gửi). Không chặn thao tác, không lấy focus; đọc qua vùng aria-live.
export function CenterNotice({ title = 'Đã gửi', message, onClose }) {
  useEffect(() => {
    if (!message) return undefined
    const timer = setTimeout(onClose, SHOW_MS)
    return () => clearTimeout(timer)
  }, [message, onClose])

  if (!message) return null
  return (
    <div className="pointer-events-none fixed inset-0 z-[60] flex items-center justify-center p-4">
      <div
        role="status"
        aria-live="polite"
        aria-label={title}
        className="flex w-[min(420px,100%)] flex-col items-center gap-2 rounded-xl border bg-card p-6 text-center shadow-lg"
      >
        <CircleCheck className="size-10 text-success-foreground" aria-hidden="true" />
        <p className="type-label">{title}</p>
        <p className="type-body-sm text-muted-foreground">{message}</p>
      </div>
    </div>
  )
}

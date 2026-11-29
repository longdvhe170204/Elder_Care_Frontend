import { useRef, useState } from 'react'
import { Clock } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { maskTime } from './timeText'

const VALID = /^([01]\d|2[0-3]):[0-5]\d$/

// Ô giờ HH:MM dạng 24 giờ có nút đồng hồ (chủ dự án yêu cầu 2026-11-29), cùng kiểu ô ngày (DateField): gõ tay tự chèn ":"
// và thêm số 0 (timeText.js); nút đồng hồ mở bảng chọn giờ của trình duyệt qua một ô time ẩn. Thay được ô type="time"
// (hiện SA/CH theo ngôn ngữ máy): ô hiện chữ đang gõ, nhưng onChange chỉ nhận giờ HH:MM hợp lệ hoặc "" như ô của trình
// duyệt; rời ô khi còn gõ dở thì viền đỏ. Ô không tự điền sẵn (Q-307).
// value: "" hoặc HH:MM; onChange(value).
export function TimeField({ id, value, onChange, invalid = false, className, ...inputProps }) {
  const picker = useRef(null)
  const [draft, setDraft] = useState(value ?? '')
  const [shown, setShown] = useState(value ?? '')
  const [left, setLeft] = useState(false)

  // Giá trị bên ngoài đổi (điền sẵn, xóa form) thì ô hiện theo; giữ chữ đang gõ dở khi bên ngoài vẫn là ""
  if ((value ?? '') !== shown) {
    setShown(value ?? '')
    setDraft(value ?? '')
  }

  function emit(next) {
    const valid = VALID.test(next) ? next : ''
    if (valid !== (value ?? '')) {
      setShown(valid)
      onChange(valid)
    }
  }

  function openPicker() {
    const input = picker.current
    if (!input) return
    input.value = VALID.test(draft) ? draft : ''
    if (typeof input.showPicker === 'function') input.showPicker()
    else input.click()
  }

  const unfinished = left && draft !== '' && !VALID.test(draft)
  return (
    <div className={`relative ${className ?? ''}`}>
      <Input
        id={id}
        inputMode="numeric"
        placeholder="HH:MM"
        maxLength={5}
        autoComplete="off"
        className="h-11 pr-11 tabular-nums"
        value={draft}
        onChange={(event) => {
          const next = maskTime(event.target.value, draft)
          setDraft(next)
          setLeft(false)
          emit(next)
        }}
        onBlur={() => setLeft(true)}
        aria-invalid={invalid || unfinished || undefined}
        {...inputProps}
      />
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="absolute top-1 right-1 size-9 text-muted-foreground"
        aria-label="Chọn giờ"
        aria-haspopup="dialog"
        disabled={inputProps.disabled}
        onClick={openPicker}
      >
        <Clock aria-hidden="true" />
      </Button>
      <input
        ref={picker}
        type="time"
        tabIndex={-1}
        aria-hidden="true"
        className="pointer-events-none absolute right-0 bottom-0 size-px opacity-0"
        onChange={(event) => {
          const next = event.target.value.slice(0, 5)
          if (!next) return
          setDraft(next)
          emit(next)
        }}
      />
    </div>
  )
}

import { useRef } from 'react'
import { Clock } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { maskTime } from './timeText'

// Ô giờ HH:MM dạng 24 giờ có nút đồng hồ (chủ dự án yêu cầu 2026-11-29, màn Phân bổ giường), cùng kiểu ô ngày
// (DateField): gõ tay tự chèn ":" và thêm số 0 (timeText.js); nút đồng hồ mở bảng chọn giờ của trình duyệt qua một ô time
// ẩn, chọn xong ghi lại dạng HH:MM. Ô không tự điền sẵn (Q-307).
// value: chữ HH:MM; onChange(text).
export function TimeField({ id, value, onChange, invalid = false, className, ...inputProps }) {
  const picker = useRef(null)

  function openPicker() {
    const input = picker.current
    if (!input) return
    input.value = /^\d{2}:\d{2}$/.test(value) ? value : ''
    if (typeof input.showPicker === 'function') input.showPicker()
    else input.click()
  }

  return (
    <div className={`relative ${className ?? ''}`}>
      <Input
        id={id}
        inputMode="numeric"
        placeholder="HH:MM"
        maxLength={5}
        autoComplete="off"
        className="h-11 pr-11 tabular-nums"
        value={value}
        onChange={(event) => onChange(maskTime(event.target.value, value))}
        aria-invalid={invalid || undefined}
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
        onChange={(event) => event.target.value && onChange(event.target.value.slice(0, 5))}
      />
    </div>
  )
}

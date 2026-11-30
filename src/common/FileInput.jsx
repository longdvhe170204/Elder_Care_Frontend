import { useRef, useState } from 'react'
import { cn } from '@/lib/utils'

// Ô chọn tệp dùng chung (chủ dự án yêu cầu 2026-11-17; DESIGN.md 7.2 `file-input`): khung viền nét đứt nền nhạt, nút
// "chọn tệp" bo tròn viền rõ bên trong, để ô không lẫn với chữ mô tả (`FieldDescription`) ngay dưới. Vẫn là
// input type="file" thật: nhãn qua `htmlFor` hoặc thẻ `label` bọc ngoài, dùng được bằng bàn phím, focus theo `--ring`.
// Góp ý demo BF-10 (2026-12-01): chữ "Chọn tệp", "Chưa chọn tệp" luôn tiếng Việt (trình duyệt tiếng Anh hiện "Choose
// File"): ô thật ẩn khỏi mắt nhìn, khung vẽ nút và tên tệp bằng CSS (data-text) để không lẫn vào tên nhãn bọc ngoài.
export function FileInput({ className, onChange, disabled, ...props }) {
  const input = useRef(null)
  const [names, setNames] = useState('')
  return (
    <div
      className={cn(
        'type-body-sm flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-[10px] border border-dashed border-input bg-muted/40 px-3 py-2 text-foreground',
        'has-[input:focus-visible]:outline-2 has-[input:focus-visible]:outline-offset-2 has-[input:focus-visible]:outline-ring',
        'has-[input[aria-invalid=true]]:border-destructive',
        disabled && 'cursor-not-allowed opacity-50',
        className,
      )}
      // Nằm trong thẻ label thì trình duyệt tự mở hộp chọn tệp, không mở thêm lần nữa
      onClick={(e) => !disabled && !e.currentTarget.closest('label') && input.current?.click()}
    >
      <input
        ref={input}
        type="file"
        data-slot="file-input"
        className="sr-only"
        disabled={disabled}
        onClick={(e) => e.stopPropagation()}
        onChange={(e) => {
          setNames(Array.from(e.target.files ?? [], (f) => f.name).join(', '))
          onChange?.(e)
        }}
        {...props}
      />
      <span
        aria-hidden="true"
        data-slot="file-input-button"
        data-text="Chọn tệp"
        className="inline-flex h-9 shrink-0 items-center rounded-full border border-border bg-background px-4 text-sm font-medium before:content-[attr(data-text)] hover:bg-muted"
      />
      <span
        aria-hidden="true"
        data-slot="file-input-names"
        data-text={names || 'Chưa chọn tệp'}
        className="min-w-0 truncate text-muted-foreground before:content-[attr(data-text)]"
      />
    </div>
  )
}

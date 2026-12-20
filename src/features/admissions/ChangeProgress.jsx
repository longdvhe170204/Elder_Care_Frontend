import { cn } from '@/lib/utils'

// Tiến trình của một yêu cầu điều chỉnh hợp đồng (DESIGN.md 7.2 change-progress; 6.19.0). Thanh các đoạn, mỗi đoạn một bước
// của BF-08, kèm câu "Bước k trên n: tên bước" để màu không là tín hiệu duy nhất (WCAG 1.4.1). Xanh thương hiệu (chart-2)
// chỉ là đồ họa của đoạn đang làm; chữ luôn là màu chữ chính. progress lấy từ changeSteps(); null thì không hiện.
const SEGMENT = {
  done: 'border-primary bg-primary',
  current: 'border-chart-2 bg-chart-2',
  failed: 'border-warning-foreground bg-warning-foreground',
  todo: 'border-border bg-muted',
}

export function ChangeProgress({ progress }) {
  if (!progress) return null
  const { steps, total, position, current } = progress
  const failed = current?.state === 'failed'
  const headline = current
    ? // Đang chờ duyệt thì nói rõ yêu cầu đã gửi đi (D 2026-12-21)
      `Bước ${position} trên ${total}: ${current.label === 'Duyệt' && !failed ? 'Đã gửi Quản lý viện duyệt' : current.label}${failed ? ' không thành' : ''}`
    : `Đã xong ${total} bước`
  // Chỉ tô đen nhãn Đã xong, Tiếp theo, Còn lại; tên bước để chữ thường (D yêu cầu 2026-12-20, thay 2026-12-18)
  const done = steps.filter((s) => s.state === 'done').map((s) => s.label)
  const todo = steps.filter((s) => s.state === 'todo').map((s) => s.label)
  const next = current && !failed ? current.label : todo[0]
  const left = todo.filter((label) => label !== next)
  const lead = (text) => <strong className="font-semibold text-foreground">{text}</strong>
  const caption = done.length > 0 || next || left.length > 0

  return (
    <div className="flex flex-col gap-2.5 rounded-xl border border-border/80 bg-muted/40 p-3.5 shadow-2xs">
      <div
        role="progressbar"
        aria-label="Tiến trình yêu cầu"
        aria-valuemin={1}
        aria-valuemax={total}
        aria-valuenow={position}
        aria-valuetext={headline}
        className="grid gap-1.5"
        style={{ gridTemplateColumns: `repeat(${total}, minmax(0, 1fr))` }}
      >
        {steps.map((s) => (
          <span key={s.key} className={cn('h-2 rounded-full border transition-all duration-300', SEGMENT[s.state])} />
        ))}
      </div>
      <p className="type-label font-bold text-foreground">{headline}</p>
      {caption && (
        <p className="type-caption text-muted-foreground leading-relaxed">
          {done.length > 0 && <>{lead('Đã xong:')} {done.join(', ')}. </>}
          {next && <>{lead('Tiếp theo:')} {next}. </>}
          {left.length > 0 && <>{lead('Còn lại:')} {left.join(', ')}.</>}
        </p>
      )}
    </div>
  )
}

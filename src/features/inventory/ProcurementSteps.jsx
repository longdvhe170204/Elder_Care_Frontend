import { Check } from 'lucide-react'
import { cn } from 'cn'
import { progressSteps, waitingFor } from './procurementLabels'

// Thanh tiến trình của yêu cầu mua sắm (BF-18, 2026-12-04): các bước Lập → Duyệt → Mua, ghi đã mua → Đối chiếu (→ Thanh
// toán cho người mua) và dòng "Đang chờ" để người mới biết bước tiếp theo, ai làm. Chỉ hiện, không có nút.

const STATE_TEXT = { done: 'đã xong', current: 'đang ở bước này', todo: 'chưa tới', stopped: 'dừng ở bước này', skipped: 'không làm' }

export function ProcurementSteps({ request }) {
  const steps = progressSteps(request)
  const waiting = waitingFor(request)
  return (
    <div className="flex flex-col gap-2">
      <ol aria-label="Các bước của yêu cầu" className="flex flex-wrap gap-x-1 gap-y-2">
        {steps.map((step, index) => (
          <li
            key={step.label}
            aria-current={step.state === 'current' ? 'step' : undefined}
            aria-label={`Bước ${index + 1}: ${step.label}, ${STATE_TEXT[step.state]}`}
            className="flex items-center gap-1"
          >
            <span
              aria-hidden="true"
              className={cn(
                'flex size-6 shrink-0 items-center justify-center rounded-full border type-caption tabular-nums',
                step.state === 'done' && 'border-primary bg-primary text-primary-foreground',
                step.state === 'current' && 'border-primary text-primary',
                step.state === 'stopped' && 'border-destructive text-destructive',
                (step.state === 'todo' || step.state === 'skipped') && 'text-muted-foreground',
              )}
            >
              {step.state === 'done' ? <Check className="size-3.5" /> : index + 1}
            </span>
            <span
              aria-hidden="true"
              className={cn(
                'type-body-sm',
                step.state === 'current' ? 'font-semibold text-foreground' : 'text-muted-foreground',
                step.state === 'skipped' && 'line-through',
              )}
            >
              {step.label}
            </span>
            {index < steps.length - 1 && (
              <span aria-hidden="true" className="px-1 text-muted-foreground">
                ›
              </span>
            )}
          </li>
        ))}
      </ol>
      {waiting && <p className="type-body-sm">{`Đang chờ: ${waiting}`}</p>}
    </div>
  )
}

import { CheckIcon } from 'lucide-react'
import { ACTOR_LABEL } from './statementProgress'

// Thanh bốn bước của bảng chi phí (BF-09): ai làm, đã tới đâu. Bước đang làm được tô đậm, bước xong có dấu tích.
export function StatementSteps({ steps }) {
  return (
    <ol aria-label="Tiến độ bảng chi phí" className="grid grid-cols-2 gap-2 sm:grid-cols-4">
      {steps.map((step, index) => (
        <li
          key={step.key}
          aria-current={step.state === 'current' ? 'step' : undefined}
          className={`flex gap-2 rounded-md border p-2 ${
            step.state === 'current' ? 'border-primary bg-accent' : step.state === 'done' ? 'bg-muted' : ''
          }`}
        >
          <span
            aria-hidden="true"
            className={`flex size-6 shrink-0 items-center justify-center rounded-full type-caption ${
              step.state === 'done'
                ? 'bg-(--success-foreground) text-white'
                : step.state === 'current'
                  ? 'bg-primary text-primary-foreground'
                  : 'border text-muted-foreground'
            }`}
          >
            {step.state === 'done' ? <CheckIcon className="size-4" /> : index + 1}
          </span>
          <span className="min-w-0">
            <span className="block type-label">{step.label}</span>
            <span className="block type-caption text-muted-foreground">{ACTOR_LABEL[step.actor]}</span>
            <span className="block type-caption">
              <span className="sr-only">{step.state === 'done' ? 'Đã xong: ' : step.state === 'current' ? 'Đang chờ: ' : 'Chưa tới: '}</span>
              {step.detail}
            </span>
          </span>
        </li>
      ))}
    </ol>
  )
}

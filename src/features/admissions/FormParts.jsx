import { useEffect, useState } from 'react'
import { getResidents } from '@/api'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldError, FieldLabel } from '@/components/ui/field'
import { Textarea } from '@/components/ui/textarea'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { ChoiceTray } from '@/common/ChoiceTray'
import { ResidentCombobox } from '@/common/ResidentCombobox'
import { cn } from '@/lib/utils'

// Thành phần form dùng chung trong features/admissions (004): chọn một trong vài giá trị, dòng thông tin, ô lý do,
// chọn người cao tuổi. Không dùng chung với feature khác (frontend/README mục 4 điều 1).

// required: thêm dấu * sau nhãn (form Lập đăng ký, 2026-11-26); aria-label của nhóm vẫn là nhãn chữ
export function Choices({ label, options, value, onChange, error, required = false }) {
  return (
    <Field data-invalid={!!error || undefined}>
      <FieldLabel className="font-semibold text-foreground">
        {label}
        {required && (
          <span aria-hidden="true" className="text-destructive">
            *
          </span>
        )}
      </FieldLabel>
      <ToggleGroup
        variant="outline"
        value={value ? [value] : []}
        onValueChange={(next) => next[0] && onChange(next[0])}
        aria-label={label}
        className="flex-wrap"
      >
        {options.map(([code, text]) => (
          <ToggleGroupItem key={code} value={code} className="h-11 px-4">
            {text}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      {error && <FieldError>{error}</FieldError>}
    </Field>
  )
}

export function Info({ label, children }) {
  return (
    <div className="flex flex-col">
      <span className="type-caption text-muted-foreground">{label}</span>
      <span className="type-body-sm tabular-nums">{children}</span>
    </div>
  )
}

// options: danh sách lựa chọn nhanh (ChoiceTray, một lựa chọn kèm "Khác"); không truyền thì là ô gõ tự do như cũ
export function ReasonField({
  id,
  value,
  onChange,
  error,
  label = 'Lý do',
  showCount = false,
  options,
  rows = showCount ? 4 : 2,
  required = false,
}) {
  if (options)
    return (
      <Field data-invalid={!!error || undefined}>
        <ChoiceTray id={id} label={label} options={options} value={value} onChange={onChange} invalid={!!error} />
        {error && <FieldError>{error}</FieldError>}
      </Field>
    )
  return (
    <Field data-invalid={!!error || undefined}>
      <FieldLabel
        htmlFor={id}
        className={`font-semibold text-foreground${required ? " after:ml-1 after:text-destructive after:content-['*']" : ''}`}
      >
        {label}
      </FieldLabel>
      <Textarea
        id={id}
        rows={rows}
        maxLength={2000}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-invalid={!!error || undefined}
      />
      {showCount && (
        <span className="self-end type-caption tabular-nums text-muted-foreground">{`${value.length} / 2000`}</span>
      )}
      {error && <FieldError>{error}</FieldError>}
    </Field>
  )
}

async function residentPages(query, allPages) {
  const items = []
  let cursor
  do {
    const { data } = await getResidents({ query: cursor ? { ...query, cursor } : query })
    items.push(...data.items)
    cursor = data.nextCursor
  } while (allPages && cursor)
  return items
}

// Chọn người cao tuổi theo trạng thái (api-001 GET /residents); không đọc được thì chỉ có ô trống
// allPages: đọc hết các trang (API trả 20 người một trang) để người ở trang sau cũng tìm được (tự demo BF-10 2026-12-07)
export function ResidentSelect({
  id,
  label = 'Người cao tuổi',
  statuses,
  allPages = false,
  value,
  onChange,
  error,
  onFailure,
}) {
  const [residents, setResidents] = useState(null)

  useEffect(() => {
    let cancelled = false
    residentPages(statuses ? { status: statuses } : {}, allPages)
      .then((items) => !cancelled && setResidents(items))
      .catch((e) => {
        if (!cancelled) {
          setResidents([])
          onFailure?.(e)
        }
      })
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Demo 2026-11-26: ô tìm theo tên hoặc mã hồ sơ (ResidentCombobox) thay dropdown dài
  return (
    <ResidentCombobox
      id={id}
      label={label}
      options={(residents ?? []).map((r) => ({
        value: String(r.id),
        label: `${r.personalInfo?.fullName ?? r.fullName ?? `Mã ${r.id}`}${r.profileCode ? ` (${r.profileCode})` : ''}`,
      }))}
      value={value}
      onChange={onChange}
      error={error}
      loading={residents === null}
    />
  )
}

// Khung mục thông tin đồng nhất cho các màn và form điều chỉnh hợp đồng: mọi mục đều có thẻ bọc, tiêu đề rõ ràng.
export function SectionCard({ title, badge, action, children, className, ...props }) {
  return (
    <section
      className={cn('flex flex-col gap-3 rounded-xl border border-border/80 bg-card p-4 shadow-2xs', className)}
      {...props}
    >
      {(title || badge || action) && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            {title && <h3 className="type-card-title font-bold text-foreground">{title}</h3>}
            {badge}
          </div>
          {action}
        </div>
      )}
      {children}
    </section>
  )
}

// Danh sách thông tin dạng cặp Nhãn – Giá trị, mỗi thông tin một dòng riêng, bôi đậm tên trường.
export function InfoRows({ rows, className }) {
  const list = rows.filter(Boolean)
  if (list.length === 0) return null
  return (
    <dl className={cn('grid grid-cols-[minmax(140px,auto)_1fr] gap-x-4 gap-y-2 type-body-sm', className)}>
      {list.map(([label, value]) => (
        <div key={label} className="contents">
          <dt className="font-semibold text-foreground">{label}</dt>
          <dd className="text-foreground tabular-nums break-words">{value}</dd>
        </div>
      ))}
    </dl>
  )
}

// Hộp thoại 3 phần đồng nhất (Header cố định / Body cuộn / Footer cố định) cho các form trong luồng điều chỉnh.
export function DialogShell({ title, description, icon: Icon, maxWidth = 'sm:max-w-lg', onClose, children, footer }) {
  return (
    <Dialog open onOpenChange={(next) => !next && onClose()}>
      <DialogContent className={cn('flex max-h-[90vh] flex-col gap-0 overflow-hidden p-0 [&_svg]:stroke-[2.5]', maxWidth)}>
        <div className="shrink-0 flex flex-col gap-1 border-b border-border/60 px-6 pt-4 pb-3">
          <div className="flex items-center gap-3 pr-10">
            {Icon && (
              <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-sm">
                <Icon aria-hidden className="size-5" />
              </span>
            )}
            <DialogTitle className="type-title text-primary">{title}</DialogTitle>
          </div>
          {description && (
            <DialogDescription className="text-xs text-muted-foreground leading-relaxed">
              {description}
            </DialogDescription>
          )}
        </div>
        <div className="flex-1 min-h-0 overflow-y-auto px-6 py-2">{children}</div>
        {footer && (
          <div className="shrink-0 sticky bottom-0 flex items-center justify-end gap-2.5 border-t border-border/60 bg-card px-6 py-2.5 mt-auto">
            {footer}
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}

import { useEffect, useState } from 'react'
import { getProcurementRequests } from '@/api'
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { SELECT } from './FormParts'
import { money, typeLabel } from './procurementLabels'

// Ô chọn yêu cầu mua sắm (BF-18 bước 5, 2026-12-04): thay ô gõ số yêu cầu. Liệt kê yêu cầu Đã duyệt của bộ phận (lọc theo
// loại nếu có) kèm tên hàng, số được duyệt. Không tải được danh sách (ví dụ không có quyền xem) thì quay về ô gõ số như cũ.
// value, onChange theo chuỗi mã yêu cầu ('' là chưa chọn).

export function ProcurementPicker({
  id,
  label,
  value,
  onChange,
  error,
  departmentId,
  types = null,
  statuses = ['APPROVED'],
  disabled = false,
  emptyText = 'Chưa có yêu cầu mua sắm Đã duyệt của bộ phận này',
  placeholder = 'Chọn yêu cầu mua sắm',
  hint = 'Lập yêu cầu mua sắm và chờ Quản lý viện duyệt trước khi ghi ở đây.',
  options: given = null,
}) {
  const [loaded, setLoaded] = useState(null)
  const [failed, setFailed] = useState(false)
  const key = statuses.join(',')

  useEffect(() => {
    if (given) return undefined
    let cancelled = false
    const wanted = key.split(',')
    Promise.all(wanted.map((status) => getProcurementRequests({ query: { status } })))
      .then((pages) => !cancelled && setLoaded(pages.flatMap(({ data }) => data ?? [])))
      .catch(() => !cancelled && setFailed(true))
    return () => {
      cancelled = true
    }
  }, [given, key])

  const all = given ?? loaded
  const options = (all ?? [])
    .filter((r) => !departmentId || String(r.departmentId) === String(departmentId))
    .filter((r) => !types || types.includes(r.type))
    .filter((r) => statuses.includes(r.status))
  // Giá trị đang có (sửa bản cũ) mà không nằm trong danh sách vẫn hiện để không mất
  const missing = value && !options.some((r) => String(r.id) === String(value))

  if (failed && !given) {
    return (
      <Field data-invalid={!!error || undefined}>
        <FieldLabel htmlFor={id}>{`${label} (số)`}</FieldLabel>
        <Input
          id={id}
          inputMode="numeric"
          className="h-11"
          value={value}
          disabled={disabled}
          onChange={(e) => onChange(e.target.value.replace(/\D/g, ''))}
          aria-invalid={!!error || undefined}
        />
        {error && <FieldError>{error}</FieldError>}
      </Field>
    )
  }

  return (
    <Field data-invalid={!!error || undefined}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <select
        id={id}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
        aria-invalid={!!error || undefined}
        className={SELECT}
      >
        <option value="">{all === null ? 'Đang tải…' : options.length === 0 ? emptyText : placeholder}</option>
        {missing && <option value={value}>{`Yêu cầu #${value}`}</option>}
        {options.map((r) => (
          <option key={r.id} value={r.id}>
            {`Yêu cầu #${r.id}: ${typeLabel(r.type)}, ${r.lines.map((l) => l.name).join(', ')}, ${money(r.approvedAmount ?? r.estimatedTotal)}`}
          </option>
        ))}
      </select>
      {hint && all !== null && options.length === 0 && !disabled && <FieldDescription>{hint}</FieldDescription>}
      {error && <FieldError>{error}</FieldError>}
    </Field>
  )
}

import { useEffect, useState } from 'react'
import { getIncidents } from '@/api'
import { Button } from '@/components/ui/button'
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field'
import { FileInput } from '@/common/FileInput'
import { ProblemAlert } from '@/common/ProblemAlert'
import { formatDateTime } from '@/common/dateTime'
import { problemOf } from '@/common/problem'
import { saveBlob } from '@/features/balance/download'

// Ô dùng chung trong các form đồ gửi (013): ô chọn native và ô tệp (ảnh, bản ký). Giữ cùng kiểu với ô của 001.

const SELECT = 'h-11 w-full rounded-md border border-input bg-transparent px-3'

export function SelectField({ id, label, value, onChange, options, error, placeholder = 'Chọn…', hint }) {
  return (
    <Field data-invalid={!!error || undefined}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <select
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-invalid={!!error || undefined}
        className={SELECT}
      >
        <option value="">{placeholder}</option>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      {error ? <FieldError>{error}</FieldError> : hint && <FieldDescription>{hint}</FieldDescription>}
    </Field>
  )
}

// Chọn người thân theo tên (test luồng BF-14 2026-11-23); danh sách chưa tải xong, không đọc được hoặc không có ai phù
// hợp thì ô nhập mã như trước (fallbackLabel). value là chuỗi mã người thân. Chỉ có một người phù hợp thì chọn sẵn người đó
// (Q-503, test luồng BF-14 2026-12-04); người dùng vẫn đổi được.
export function MemberField({ id, label, fallbackLabel, contacts, filter = () => true, value, onChange, error }) {
  const members = contacts.status === 'ready' ? contacts.members.filter(filter) : []
  const only = members.length === 1 ? String(members[0].id) : null
  useEffect(() => {
    if (only && !value) onChange(only)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- chỉ chọn sẵn khi danh sách vừa tải xong
  }, [only])
  if (members.length === 0) {
    return (
      <Field data-invalid={!!error || undefined}>
        <FieldLabel htmlFor={id}>{fallbackLabel}</FieldLabel>
        <input
          id={id}
          inputMode="numeric"
          className={`${SELECT} tabular-nums`}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          aria-invalid={!!error || undefined}
        />
        {error && <FieldError>{error}</FieldError>}
      </Field>
    )
  }
  const roles = (m) =>
    [m.representative && 'người đại diện', m.primaryContact && 'liên hệ chính'].filter(Boolean).join(', ')
  return (
    <SelectField
      id={id}
      label={label}
      value={value}
      onChange={onChange}
      error={error}
      options={members.map((m) => ({
        value: String(m.id),
        label: roles(m) ? `${m.fullName} (${roles(m)})` : m.fullName,
      }))}
    />
  )
}

// Ảnh xem trước của tệp ảnh đã chọn (Q-503, test luồng BF-14 2026-12-04); môi trường không tạo được URL tệp thì bỏ qua
function Thumbnails({ files }) {
  const [urls, setUrls] = useState([])
  useEffect(() => {
    if (typeof URL.createObjectURL !== 'function') return
    const next = files
      .filter((f) => f.type?.startsWith('image/'))
      .map((f) => ({ name: f.name, url: URL.createObjectURL(f) }))
    // eslint-disable-next-line react-hooks/set-state-in-effect -- URL tệp tạo và thu hồi theo danh sách tệp
    setUrls(next)
    return () => next.forEach((u) => URL.revokeObjectURL(u.url))
  }, [files])
  if (urls.length === 0) return null
  return (
    <div className="flex flex-wrap gap-2">
      {urls.map((u) => (
        <img key={u.url} src={u.url} alt={u.name} className="size-20 rounded-md border object-cover" />
      ))}
    </div>
  )
}

// multiple: ảnh đồ gửi (nhiều tệp); một tệp: bản ký. Đã chọn tệp thì không còn hiện lỗi "chọn tệp" của lần lưu trước.
export function FilesField({ id, label, files, onChange, error: rawError, hint, multiple = false, accept }) {
  const error = files.length > 0 ? null : rawError
  return (
    <Field data-invalid={!!error || undefined}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <FileInput
        id={id}
        multiple={multiple}
        accept={accept ?? (multiple ? 'image/jpeg,image/png' : 'application/pdf,image/jpeg,image/png')}
        aria-invalid={!!error || undefined}
        onChange={(e) => {
          onChange(Array.from(e.target.files ?? []))
        }}
      />
      {files.length > 0 && (
        <span className="type-body-sm text-muted-foreground">Đã chọn: {files.map((f) => f.name).join(', ')}</span>
      )}
      <Thumbnails files={files} />
      {error ? <FieldError>{error}</FieldError> : hint && <FieldDescription>{hint}</FieldDescription>}
    </Field>
  )
}

// Sự cố đang mở của người cao tuổi để liên kết (api-007 GET /incidents; Q-503, thay ô nhập mã sự cố). Không đọc được danh
// sách thì ô nhập mã như trước. value là chuỗi mã sự cố.
const OPEN_INCIDENTS = ['NEW', 'IN_PROGRESS', 'MONITORING']

export function IncidentField({ id, label = 'Sự cố liên kết', residentId, value, onChange, error }) {
  const [state, setState] = useState({ status: 'loading', items: [] })
  useEffect(() => {
    let alive = true
    getIncidents({ query: { residentId, status: OPEN_INCIDENTS } }).then(
      ({ data }) => alive && setState({ status: 'ready', items: data ?? [] }),
      () => alive && setState({ status: 'error', items: [] }),
    )
    return () => {
      alive = false
    }
  }, [residentId])
  if (state.status === 'error') {
    return (
      <Field data-invalid={!!error || undefined}>
        <FieldLabel htmlFor={id}>Mã sự cố</FieldLabel>
        <input
          id={id}
          inputMode="numeric"
          className={`${SELECT} tabular-nums`}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          aria-invalid={!!error || undefined}
        />
        {error && <FieldError>{error}</FieldError>}
      </Field>
    )
  }
  const text = (i) => {
    const what = i.content?.description ?? ''
    const short = what.length > 60 ? `${what.slice(0, 60)}…` : what
    return [i.content?.discoveredAt && formatDateTime(i.content.discoveredAt), short].filter(Boolean).join(' – ')
  }
  return (
    <SelectField
      id={id}
      label={label}
      value={value}
      onChange={onChange}
      error={error}
      placeholder={
        state.status === 'loading' ? 'Đang tải…' : state.items.length === 0 ? 'Không có sự cố đang mở' : 'Chọn…'
      }
      options={state.items.map((i) => ({ value: String(i.id), label: text(i) }))}
    />
  )
}

// Nút tải PDF để in, ký (phiếu trả đồ, giấy đồng ý cho tự giữ; 013 FR-034, Q-503). load() gọi API với responseType 'blob'.
export function PdfButton({ label, fileName, load, disabled = false }) {
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState(null)
  async function download() {
    setBusy(true)
    setFailure(null)
    try {
      const { data } = await load()
      saveBlob(data, fileName)
    } catch (error) {
      setFailure(problemOf(error))
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="flex flex-col gap-2">
      <Button
        type="button"
        variant="outline"
        className="h-11 self-start"
        disabled={busy || disabled}
        onClick={download}
      >
        {label}
      </Button>
      <ProblemAlert problem={failure} />
    </div>
  )
}

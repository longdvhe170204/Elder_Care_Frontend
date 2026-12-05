import { useRef, useState } from 'react'
import { X } from 'lucide-react'
import { getBalanceExportsByIdFile, postBalanceExportsIncomeExpenseReport, postBalanceExportsStatement } from '@/api'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Field, FieldError, FieldLabel } from '@/components/ui/field'
import { Skeleton } from '@/components/ui/skeleton'
import { DateField } from '@/common/DateField'
import { ProblemAlert } from '@/common/ProblemAlert'
import { isoDate } from '@/common/dateText'
import { usePermissions } from '@/common/permissions/permissions'
import { problemOf } from '@/common/problem'
import { Choices } from '@/features/admissions/FormParts'
import { ResidentPicker } from './ResidentPicker'
import { saveBlob } from './download'

// Xuất sao kê và tổng hợp số dư (Q-500, trước gọi là báo cáo thu chi) (017 T039; FR-025, FR-026, FR-027, Q-381, Q-386): Kế toán xuất Excel hoặc PDF; file
// dựng một lần, tải lại đúng file đã dựng. Quản lý viện xem được các nội dung này nhưng không xuất (Phụ lục 27).
// Audit 2026-12-04 (chủ dự án duyệt): hai khối riêng "Sao kê số dư" (chọn người, khoảng ngày) và "Tổng hợp số dư" (chỉ
// khoảng ngày, Q-386); ô ngày DD/MM/YYYY (DateField); định dạng là nút chọn.
// Demo BF-16 2026-12-04 (chủ dự án góp ý): bấm Xuất thì tải file ngay, bỏ bảng "Lần xuất trong phiên này".

const FORMAT_OPTIONS = [
  ['XLSX', 'Excel (.xlsx)'],
  ['PDF', 'PDF'],
]
const EMPTY = { from: '', to: '', format: 'XLSX' }

function RangeFields({ kind, value, onChange, errors }) {
  const set = (name) => (next) => onChange({ ...value, [name]: next })
  const date = (name, label) => (
    <Field data-invalid={!!errors[name] || undefined}>
      <FieldLabel htmlFor={`${kind}-${name}`}>{label}</FieldLabel>
      <DateField id={`${kind}-${name}`} value={value[name]} onChange={set(name)} invalid={!!errors[name]} />
      {errors[name] && <FieldError>{errors[name]}</FieldError>}
    </Field>
  )
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {date('from', 'Từ ngày')}
      {date('to', 'Đến ngày')}
      <div className="sm:col-span-2">
        <Choices label="Định dạng" options={FORMAT_OPTIONS} value={value.format} onChange={set('format')} />
      </div>
    </div>
  )
}

function checkRange(v) {
  const found = {}
  const from = isoDate(v.from)
  const to = isoDate(v.to)
  if (!v.from.trim()) found.from = 'Nhập ngày bắt đầu.'
  else if (!from) found.from = 'Ngày không hợp lệ (DD/MM/YYYY).'
  if (!v.to.trim()) found.to = 'Nhập ngày kết thúc.'
  else if (!to) found.to = 'Ngày không hợp lệ (DD/MM/YYYY).'
  if (from && to && from > to) found.to = 'Ngày kết thúc phải sau hoặc bằng ngày bắt đầu.'
  return found
}

export function BalanceExports() {
  const { can, status } = usePermissions()
  const [residents, setResidents] = useState([])
  const [forms, setForms] = useState({ statement: EMPTY, report: EMPTY })
  const [errors, setErrors] = useState({ statement: {}, report: {} })
  const [failure, setFailure] = useState({ statement: null, report: null })
  const [busy, setBusy] = useState(false)
  const key = useRef({ statement: crypto.randomUUID(), report: crypto.randomUUID() })

  if (status === 'loading') return <Skeleton className="h-32 w-full" />
  if (!can('STATEMENT_REPORT', 'CREATE'))
    return (
      <Card>
        <CardContent>
          <p className="text-muted-foreground">Chỉ Kế toán xuất được sao kê và tổng hợp số dư.</p>
        </CardContent>
      </Card>
    )

  async function run(kind) {
    const v = forms[kind]
    const found = checkRange(v)
    if (kind === 'statement' && residents.length === 0) found.residents = 'Chọn ít nhất một người cao tuổi.'
    setErrors((e) => ({ ...e, [kind]: found }))
    setFailure((f) => ({ ...f, [kind]: null }))
    if (Object.keys(found).length > 0) return
    setBusy(true)
    try {
      const range = { from: isoDate(v.from), to: isoDate(v.to), format: v.format }
      const { data } =
        kind === 'statement'
          ? await postBalanceExportsStatement({
              headers: { 'Idempotency-Key': key.current.statement },
              body: { residentIds: residents.map((r) => r.residentId), ...range },
            })
          : await postBalanceExportsIncomeExpenseReport({
              headers: { 'Idempotency-Key': key.current.report },
              body: range,
            })
      key.current[kind] = crypto.randomUUID()
      const file = await getBalanceExportsByIdFile({ path: { id: data.id }, responseType: 'blob' })
      saveBlob(
        file.data,
        `${kind === 'statement' ? 'sao-ke' : 'tong-hop-so-du'}-${data.from}-${data.to}.${data.format === 'PDF' ? 'pdf' : 'xlsx'}`,
      )
    } catch (error) {
      setFailure((f) => ({ ...f, [kind]: problemOf(error) }))
    } finally {
      setBusy(false)
    }
  }

  const setForm = (kind) => (next) => setForms((all) => ({ ...all, [kind]: next }))

  return (
    <div className="grid items-start gap-5 lg:grid-cols-2">
      <Card>
        <CardContent>
          <section aria-labelledby="export-statement-title" className="flex flex-col gap-5">
            <div className="flex flex-col gap-1">
              <h2 id="export-statement-title" className="type-title">
                Sao kê số dư
              </h2>
              <p className="type-body-sm text-muted-foreground">
                Số dư đầu kỳ, từng giao dịch (gồm tiền cọc), số dư cuối kỳ của một hoặc nhiều người cao tuổi.
              </p>
            </div>
            <div className="flex flex-col gap-3">
              <ResidentPicker
                onPick={(picked) =>
                  setResidents((list) =>
                    list.some((r) => r.residentId === picked.residentId) ? list : [...list, picked],
                  )
                }
              />
              {residents.length > 0 && (
                <ul className="flex flex-wrap gap-2" aria-label="Người cao tuổi đã chọn">
                  {residents.map((r) => (
                    <li key={r.residentId} className="flex items-center gap-1 rounded-full border px-3 py-1">
                      <span className="type-label">{r.fullName}</span>
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Bỏ ${r.fullName}`}
                        onClick={() => setResidents((list) => list.filter((x) => x.residentId !== r.residentId))}
                      >
                        <X aria-hidden="true" />
                      </Button>
                    </li>
                  ))}
                </ul>
              )}
              {errors.statement.residents && <p className="text-destructive">{errors.statement.residents}</p>}
            </div>
            <RangeFields
              kind="statement"
              value={forms.statement}
              onChange={setForm('statement')}
              errors={errors.statement}
            />
            <ProblemAlert problem={failure.statement} />
            <Button className="h-11 self-start" disabled={busy} onClick={() => run('statement')}>
              Xuất sao kê
            </Button>
          </section>
        </CardContent>
      </Card>
      <Card>
        <CardContent>
          <section aria-labelledby="export-report-title" className="flex flex-col gap-5">
            <div className="flex flex-col gap-1">
              <h2 id="export-report-title" className="type-title">
                Tổng hợp số dư
              </h2>
              <p className="type-body-sm text-muted-foreground">
                Tổng gia đình nộp, tổng đã trừ theo bảng chi phí, tổng hoàn và danh sách người còn nợ của cả viện.
              </p>
            </div>
            <RangeFields kind="report" value={forms.report} onChange={setForm('report')} errors={errors.report} />
            <ProblemAlert problem={failure.report} />
            <Button className="h-11 self-start" disabled={busy} onClick={() => run('report')}>
              Xuất tổng hợp số dư
            </Button>
          </section>
        </CardContent>
      </Card>
    </div>
  )
}

import { useCallback, useEffect, useState } from 'react'
import {
  getResidentsByResidentIdVitalSigns,
  getVitalSignCatalog,
  postResidentsByResidentIdVitalSigns,
  postVitalSignRecordsByIdRemeasure,
} from '@/api/api007'
import { Button } from '@/components/ui/button'
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from '@/components/ui/empty'
import { Field, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Textarea } from '@/components/ui/textarea'
import { DateTimeField } from '@/common/DateTimeField'
import { Pager } from '@/common/Pager'
import { usePermissions } from '@/common/permissions/permissions'
import { ProblemAlert } from '@/common/ProblemAlert'
import { StatusBadge } from '@/common/StatusBadge'
import { formatDateTime } from '@/common/dateTime'
import { problemOf } from '@/common/problem'
import { LEVEL_LABELS, parseValues, recordLabels, valueText } from './vitalSignView'

// Chỉ số của một người cao tuổi (007 T018; US1, FR-010 → FR-018; hợp đồng GET, POST /residents/{id}/vital-signs, POST
// /vital-sign-records/{id}/remeasure). Ghi ngoài lịch, đo lại giá trị nguy hiểm ngay tại chỗ, xem lịch sử mới nhất
// trước. Người đo bỏ trống giờ thì backend lấy giờ ghi. Bản ghi không sửa, xóa (FR-019).

const PAGE = 8

function ValueInputs({ indicator, values, errors, onChange }) {
  return (indicator?.components ?? []).map((c) => (
    <Field key={c.code} data-invalid={!!errors[c.code] || undefined}>
      <FieldLabel htmlFor={`vital-${c.code}`}>{`${c.name} (${indicator.unit})`}</FieldLabel>
      <Input
        id={`vital-${c.code}`}
        inputMode="decimal"
        value={values[c.code] ?? ''}
        onChange={(e) => onChange({ ...values, [c.code]: e.target.value })}
        aria-invalid={!!errors[c.code] || undefined}
        className="h-11"
      />
      {errors[c.code] && <FieldError>{errors[c.code]}</FieldError>}
    </Field>
  ))
}

// Form ghi mới (pending = null) hoặc đo lại bản ghi "chờ đo lại" (FR-016)
export function RecordForm({ residentId, catalog, pending, onSaved, onCancel }) {
  const [indicatorId, setIndicatorId] = useState(pending ? String(pending.indicatorId) : '')
  const [values, setValues] = useState({})
  const [measuredAt, setMeasuredAt] = useState('')
  const [immediate, setImmediate] = useState(false)
  const [notes, setNotes] = useState('')
  const [errors, setErrors] = useState({})
  const [failure, setFailure] = useState(null)
  const [busy, setBusy] = useState(false)
  const [key] = useState(() => crypto.randomUUID())
  const indicator = catalog.find((i) => String(i.id) === indicatorId)

  async function submit(event) {
    event.preventDefault()
    const parsed = parseValues(indicator, values)
    setErrors(parsed.errors)
    if (Object.keys(parsed.errors).length > 0) return
    setFailure(null)
    setBusy(true)
    const common = {
      values: parsed.values,
      ...(measuredAt && { measuredAt: new Date(measuredAt).toISOString() }),
      ...(notes.trim() && { notes: notes.trim() }),
    }
    try {
      const headers = { 'Idempotency-Key': key }
      const { data } = pending
        ? await postVitalSignRecordsByIdRemeasure({ path: { id: pending.id }, headers, body: common })
        : await postResidentsByResidentIdVitalSigns({
            path: { residentId },
            headers,
            body: { indicatorId: indicator.id, ...common, immediateAction: immediate },
          })
      onSaved(data)
    } catch (e) {
      setFailure(problemOf(e))
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-3 rounded-lg bg-muted p-3">
      {pending && (
        <p className="type-label" role="alert">
          {`Cần đo lại ${indicator?.name ?? 'chỉ số'}: lần đo ${valueText(pending, indicator)} vượt ngưỡng nguy hiểm.`}
          {pending.remeasurementDeadline && ` Đo lại trước ${formatDateTime(pending.remeasurementDeadline)}.`}
        </p>
      )}
      <FieldGroup className="gap-3">
        {!pending && (
          <Field data-invalid={!!errors.indicator || undefined}>
            <FieldLabel htmlFor="vital-indicator">Chỉ số</FieldLabel>
            <select
              id="vital-indicator"
              value={indicatorId}
              onChange={(e) => {
                setIndicatorId(e.target.value)
                setValues({})
                setErrors({})
              }}
              aria-invalid={!!errors.indicator || undefined}
              className="h-11 w-full rounded-lg border border-input bg-background px-3 text-base"
            >
              <option value="">Chọn</option>
              {catalog
                .filter((i) => i.active)
                .map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.name}
                  </option>
                ))}
            </select>
            {errors.indicator && <FieldError>{errors.indicator}</FieldError>}
          </Field>
        )}
        <ValueInputs indicator={indicator} values={values} errors={errors} onChange={setValues} />
        <Field>
          <FieldLabel htmlFor="vital-measured-at">Thời điểm đo, bỏ trống là bây giờ</FieldLabel>
          <DateTimeField id="vital-measured-at" value={measuredAt} onChange={(e) => setMeasuredAt(e.target.value)} />
        </Field>
        {!pending && (
          <label className="flex min-h-11 items-center gap-2 type-body">
            <input
              type="checkbox"
              checked={immediate}
              onChange={(e) => setImmediate(e.target.checked)}
              className="size-4"
            />
            Xử lý ngay, không đo lại nếu giá trị nguy hiểm
          </label>
        )}
        <Field>
          <FieldLabel htmlFor="vital-notes">Ghi chú</FieldLabel>
          <Textarea
            id="vital-notes"
            rows={2}
            maxLength={2000}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </Field>
      </FieldGroup>
      <ProblemAlert problem={failure} />
      <div className="flex flex-wrap gap-3">
        <Button type="submit" className="h-11" disabled={busy}>
          {pending ? 'Lưu kết quả đo lại' : 'Lưu chỉ số'}
        </Button>
        {onCancel && (
          <Button type="button" variant="outline" className="h-11" onClick={onCancel}>
            {pending ? 'Để sau' : 'Hủy'}
          </Button>
        )}
      </div>
    </form>
  )
}

function History({ records, catalog, onRemeasure }) {
  const [page, setPage] = useState(0)
  if (records.length === 0)
    return (
      <Empty>
        <EmptyHeader>
          <EmptyTitle>Chưa có chỉ số</EmptyTitle>
          <EmptyDescription>Chưa ghi lần đo nào cho người này.</EmptyDescription>
        </EmptyHeader>
      </Empty>
    )
  const sorted = [...records].sort((a, b) => b.measuredAt.localeCompare(a.measuredAt))
  const pages = Math.ceil(sorted.length / PAGE)
  const current = Math.min(page, pages - 1)
  return (
    <div className="flex min-w-0 flex-col gap-3">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Thời điểm đo</TableHead>
            <TableHead>Chỉ số</TableHead>
            <TableHead>Giá trị</TableHead>
            <TableHead>Mức</TableHead>
            <TableHead>Người đo</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {sorted.slice(current * PAGE, (current + 1) * PAGE).map((r) => {
            const indicator = catalog.find((i) => i.id === r.indicatorId)
            return (
              <TableRow key={r.id}>
                <TableCell className="tabular-nums">{formatDateTime(r.measuredAt)}</TableCell>
                <TableCell>{indicator?.name ?? `Chỉ số ${r.indicatorId}`}</TableCell>
                <TableCell className="tabular-nums">
                  {valueText(r, indicator)}
                  {r.originalValues && (
                    <span className="block type-caption text-muted-foreground">
                      {`Đã đính chính, trước là ${valueText({ values: r.originalValues }, indicator)}`}
                    </span>
                  )}
                </TableCell>
                <TableCell>
                  <StatusBadge status={LEVEL_LABELS[r.level] ?? r.level} />
                  {r.confirmationStatus === 'AWAITING_REMEASUREMENT' && (
                    <span className="flex flex-wrap items-center gap-2">
                      <StatusBadge status="Chờ đo lại" />
                      {onRemeasure && (
                        <Button
                          type="button"
                          variant="outline"
                          className="h-11"
                          aria-label={`Đo lại ${indicator?.name ?? 'chỉ số'} ${valueText(r, indicator)}`}
                          onClick={() => onRemeasure(r)}
                        >
                          Đo lại
                        </Button>
                      )}
                    </span>
                  )}
                  {recordLabels(r).length > 0 && (
                    <span className="block type-caption text-muted-foreground">{recordLabels(r).join(', ')}</span>
                  )}
                </TableCell>
                <TableCell>{r.measuredBy}</TableCell>
              </TableRow>
            )
          })}
        </TableBody>
      </Table>
      <Pager page={current} pages={pages} setPage={setPage} label="Trang lịch sử chỉ số" />
    </div>
  )
}

// open: người cao tuổi chưa ở trạng thái cuối, còn ghi được
export function VitalSignTab({ residentId, open = true }) {
  const { can } = usePermissions()
  const [data, setData] = useState(null)
  const [failure, setFailure] = useState(null)
  const [adding, setAdding] = useState(false)
  const [pending, setPending] = useState(null)
  const [message, setMessage] = useState('')

  const load = useCallback(async () => {
    try {
      const [catalog, records] = await Promise.all([
        getVitalSignCatalog({}),
        getResidentsByResidentIdVitalSigns({ path: { residentId } }),
      ])
      setFailure(null)
      setData({ catalog: catalog.data, records: records.data })
    } catch (error) {
      setFailure(problemOf(error))
    }
  }, [residentId])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- nạp danh mục, lịch sử khi mở popup
    load()
  }, [load])

  function saved(record) {
    setAdding(false)
    if (record.confirmationStatus === 'AWAITING_REMEASUREMENT') {
      setPending(record)
      setMessage('')
    } else {
      setPending(null)
      setMessage(`Đã lưu chỉ số, mức ${(LEVEL_LABELS[record.level] ?? record.level).toLowerCase()}.`)
    }
    load()
  }

  if (failure) return <ProblemAlert problem={failure} />
  if (!data) return <Skeleton className="h-40 w-full" aria-label="Đang tải chỉ số" />

  const canRecord = open && can('VITAL_SIGN', 'CREATE')
  return (
    <div className="flex flex-col gap-4">
      {canRecord && !adding && !pending && (
        <Button
          type="button"
          className="h-11 self-start"
          onClick={() => {
            setMessage('')
            setAdding(true)
          }}
        >
          Ghi chỉ số
        </Button>
      )}
      <p role="status" className="type-body-sm empty:hidden">
        {message}
      </p>
      <div className={adding || pending ? 'grid items-start gap-4 lg:grid-cols-[320px_minmax(0,1fr)]' : 'flex flex-col'}>
      {(adding || pending) && (
        <RecordForm
          key={pending?.id ?? 'new'}
          residentId={residentId}
          catalog={data.catalog}
          pending={pending}
          onSaved={saved}
          onCancel={() => {
            setAdding(false)
            setPending(null)
          }}
        />
      )}
      <History
        records={data.records}
        catalog={data.catalog}
        onRemeasure={
          canRecord
            ? (record) => {
                setAdding(false)
                setMessage('')
                setPending(record)
              }
            : null
        }
      />
      </div>
    </div>
  )
}

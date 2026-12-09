import { useEffect, useState } from 'react'
import { getResidentsByResidentIdPickupRecords } from '@/api'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet'
import { ProblemAlert } from '@/common/ProblemAlert'
import { formatDateTime } from '@/common/dateTime'
import { problemOf } from '@/common/problem'
import { PICKUP_TYPE_LABELS } from '@/features/relatives/pickups/pickupLabels'
import { CareField } from './CareField'
import { CHECKOUT_PICKUP_TYPES, inFuture, isoAt, localInput } from './dayCareAttendanceTimes'

function usable(record, now) {
  return (
    record.status === 'UNUSED' &&
    CHECKOUT_PICKUP_TYPES.includes(record.type) &&
    (!record.expiresAt || new Date(record.expiresAt).getTime() > now.getTime())
  )
}

/** Điểm danh về: chọn bản ghi đón Chưa dùng của người cao tuổi thay cho nhập mã (FR-013, 012 FR-026). */
export function CheckoutSheet({ row, residentName, busy, problem, onClose, onSubmit, onRecordPickup }) {
  const [records, setRecords] = useState(null)
  const [loadProblem, setLoadProblem] = useState(null)
  const [pickup, setPickup] = useState('')
  const [departure, setDeparture] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    let current = true
    getResidentsByResidentIdPickupRecords({ path: { residentId: row.residentId } })
      .then(({ data }) => {
        if (!current) return
        const now = new Date()
        const list = data.filter((r) => usable(r, now)).sort((a, b) => b.id - a.id)
        setRecords(list)
        if (list.length === 1) setPickup(String(list[0].id))
      })
      .catch((e) => {
        if (current) {
          setRecords([])
          setLoadProblem(problemOf(e))
        }
      })
    return () => {
      current = false
    }
  }, [row.residentId])

  function submit(event) {
    event.preventDefault()
    if (!pickup) return setError('Chọn bản ghi đón')
    if (inFuture(departure, new Date())) return setError('Giờ về thực tế không được sau thời điểm hiện tại')
    setError('')
    onSubmit({ pickupRecordId: Number(pickup), at: isoAt(departure) })
  }

  return (
    <Sheet open onOpenChange={(next) => !next && !busy && onClose()}>
      <SheetContent side="center" className="overflow-y-auto p-6 sm:max-w-xl">
        <SheetTitle className="type-title">Điểm danh về cho {residentName}</SheetTitle>
        <SheetDescription className="type-body-sm text-muted-foreground">
          Chọn bản ghi đón đã ghi ở quy trình đón. Chưa có thì ghi đón mới; "Viện đưa về" ghi điểm danh về cùng lệnh.
        </SheetDescription>
        <form onSubmit={submit} noValidate className="mt-4 flex flex-col gap-4">
          <ProblemAlert problem={loadProblem ?? problem} />
          {records === null && <p role="status">Đang tải bản ghi đón…</p>}
          {records?.length === 0 && !loadProblem && (
            <p className="type-body-sm text-muted-foreground">Chưa có bản ghi đón nào còn dùng được.</p>
          )}
          {records?.length > 0 && (
            <fieldset className="flex flex-col gap-1">
              <legend className="type-label">Bản ghi đón</legend>
              {records.map((r) => (
                <label key={r.id} className="flex min-h-11 items-center gap-2">
                  <input
                    type="radio"
                    name="checkout-pickup"
                    value={String(r.id)}
                    checked={pickup === String(r.id)}
                    onChange={() => setPickup(String(r.id))}
                    disabled={busy}
                    className="size-4"
                  />
                  {PICKUP_TYPE_LABELS[r.type] ?? r.type}
                  <span className="type-body-sm text-muted-foreground">ghi lúc {formatDateTime(r.at)}</span>
                </label>
              ))}
            </fieldset>
          )}
          <CareField
            label="Giờ về thực tế (để trống dùng lúc lệnh)"
            type="datetime-local"
            value={departure}
            onChange={setDeparture}
            disabled={busy}
          />
          {error && (
            <p role="alert" className="type-body-sm text-destructive">
              {error}
            </p>
          )}
          <div className="flex flex-wrap gap-3">
            <Button type="submit" disabled={busy || !records?.length}>
              Xác nhận điểm danh về
            </Button>
            <Button type="button" variant="outline" disabled={busy} onClick={onRecordPickup}>
              Ghi đón mới
            </Button>
          </div>
        </form>
      </SheetContent>
    </Sheet>
  )
}

/** Đính chính giờ đến hoặc về của đúng bản ghi điểm danh (FR-015, đính chính feature 000). */
export function CorrectionSheet({ residentName, direction, current, busy, problem, onClose, onSubmit }) {
  const [at, setAt] = useState(() => (current ? localInput(current) : ''))
  const [reason, setReason] = useState('')
  const [error, setError] = useState('')
  const label = direction === 'ARRIVE' ? 'giờ đến' : 'giờ về'

  function submit(event) {
    event.preventDefault()
    if (!at || !reason.trim()) return setError('Nhập thời điểm đúng và lý do đính chính')
    if (inFuture(at, new Date())) return setError('Thời điểm đúng không được sau thời điểm hiện tại')
    setError('')
    onSubmit({ type: 'AMEND_CONTENT', correctedContent: { at: isoAt(at) }, reason: reason.trim() })
  }

  return (
    <Sheet open onOpenChange={(next) => !next && !busy && onClose()}>
      <SheetContent side="center" className="overflow-y-auto p-6 sm:max-w-xl">
        <SheetTitle className="type-title">
          Đính chính {label} của {residentName}
        </SheetTitle>
        <SheetDescription className="type-body-sm text-muted-foreground">
          Đã ghi: {current ? formatDateTime(current) : 'Chưa có'}. Kết quả áp dụng theo quyền và phê duyệt.
        </SheetDescription>
        <form onSubmit={submit} noValidate className="mt-4 flex flex-col gap-4">
          <ProblemAlert problem={problem} />
          <CareField
            label="Thời điểm đúng"
            type="datetime-local"
            value={at}
            onChange={setAt}
            required
            disabled={busy}
          />
          <CareField
            label="Lý do đính chính"
            type="textarea"
            value={reason}
            onChange={setReason}
            maxLength={2000}
            required
            disabled={busy}
          />
          {error && (
            <p role="alert" className="type-body-sm text-destructive">
              {error}
            </p>
          )}
          <div>
            <Button type="submit" disabled={busy}>
              Gửi đính chính {label}
            </Button>
          </div>
        </form>
      </SheetContent>
    </Sheet>
  )
}

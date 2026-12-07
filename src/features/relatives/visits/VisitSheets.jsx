import { useEffect, useState } from 'react'
import { getParametersByCode, getVisitSlots, postVisits, postVisitsByIdByCommand } from '@/api'
import { Button } from '@/components/ui/button'
import { Field, FieldError, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Sheet, SheetDescription, SheetTitle } from '@/components/ui/sheet'
import { PopupContent } from '@/common/PopupContent'
import { Textarea } from '@/components/ui/textarea'
import { DateField } from '@/common/DateField'
import { ProblemAlert } from '@/common/ProblemAlert'
import { ResidentCombobox } from '@/common/ResidentCombobox'
import { displayDate, isoDate } from '@/common/dateText'
import { problemOf } from '@/common/problem'
import { slotLabel } from './visitLabels'
import { TimeField } from '@/common/TimeField'

// Khung lệnh của màn Đăng ký thăm (012 T025): đăng ký tại quầy (FR-029, FR-030; không đạt thì hiện mọi lý do, không
// tạo lượt), ghi vào với người thực tế (FR-033), hủy kèm lý do (FR-035). Không chọn sẵn giá trị nào.

const SELECT = 'h-11 w-full rounded-md border border-input bg-transparent px-3'

// Danh sách người nhập tay (họ tên, quan hệ); `prefix` đặt nhãn ô
function PeopleFields({ people, onChange, prefix, addLabel, submitted }) {
  const set = (i, key, value) => onChange(people.map((p, j) => (j === i ? { ...p, [key]: value } : p)))
  return (
    <div className="flex flex-col gap-3">
      {people.map((p, i) => (
        <fieldset key={i} className="grid items-start gap-2 sm:grid-cols-[1fr_1fr_auto]">
          <legend className="sr-only">
            {prefix} {i + 1}
          </legend>
          <Field data-invalid={(submitted && !p.fullName.trim()) || undefined}>
            <FieldLabel htmlFor={`${prefix}-name-${i}`}>
              Họ tên {prefix.toLowerCase()} {i + 1}
            </FieldLabel>
            <Input
              id={`${prefix}-name-${i}`}
              className="h-11"
              value={p.fullName}
              onChange={(e) => set(i, 'fullName', e.target.value)}
            />
            {submitted && !p.fullName.trim() && <FieldError>Nhập họ tên</FieldError>}
          </Field>
          <Field data-invalid={(submitted && !p.relationship.trim()) || undefined}>
            <FieldLabel htmlFor={`${prefix}-relationship-${i}`}>
              Quan hệ {prefix.toLowerCase()} {i + 1}
            </FieldLabel>
            <Input
              id={`${prefix}-relationship-${i}`}
              className="h-11"
              value={p.relationship}
              onChange={(e) => set(i, 'relationship', e.target.value)}
            />
            {submitted && !p.relationship.trim() && <FieldError>Nhập quan hệ</FieldError>}
          </Field>
          <Button
            type="button"
            variant="ghost"
            className="h-11 self-end"
            onClick={() => onChange(people.filter((_, j) => j !== i))}
          >
            Bỏ
            <span className="sr-only">
              {' '}
              {prefix.toLowerCase()} {i + 1}
            </span>
          </Button>
        </fieldset>
      ))}
      <Button
        type="button"
        variant="outline"
        className="h-11 self-start"
        onClick={() => onChange([...people, { fullName: '', relationship: '' }])}
      >
        {addLabel}
      </Button>
    </div>
  )
}

const trimmed = (people) => people.map((p) => ({ fullName: p.fullName.trim(), relationship: p.relationship.trim() }))
const incomplete = (people) => people.some((p) => !p.fullName.trim() || !p.relationship.trim())

// Test luồng BF-12 (2026-12-05): chọn người cao tuổi, đổi ngày ngay trong khung (khung giờ, số chỗ tải theo ngày); ô người
// thân ghi ai chưa có quyền đăng ký thăm, chỉ một người thì chọn sẵn; ghi số người tối đa mỗi lượt (CFG-M10-06).
export function RegisterVisitSheet({
  residentOptions,
  initialResidentId = '',
  initialDate,
  loadRelationships,
  onClose,
  onDone,
}) {
  const [key] = useState(() => crypto.randomUUID())
  const [residentId, setResidentId] = useState(initialResidentId)
  const [relationships, setRelationships] = useState(null)
  const [dateText, setDateText] = useState(() => displayDate(initialDate))
  const [slots, setSlots] = useState(null)
  const [maxVisitors, setMaxVisitors] = useState(null)
  const [member, setMember] = useState('')
  const [slot, setSlot] = useState('')
  const [companions, setCompanions] = useState([])
  const [submitted, setSubmitted] = useState(false)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState(null)
  const date = isoDate(dateText)
  const active = (relationships ?? []).filter((r) => r.status === 'ACTIVE')
  const resident = residentOptions.find((o) => o.value === String(residentId))

  useEffect(() => {
    getParametersByCode({ path: { code: 'CFG-M10-06' } })
      .then(({ data }) => {
        const max = Number(data?.currentValue ?? data?.defaultValue)
        if (max > 0) setMaxVisitors(max)
      })
      .catch(() => {})
  }, [])

  useEffect(() => {
    if (!residentId) return
    let live = true
    loadRelationships(Number(residentId)).then((data) => {
      if (!live) return
      setRelationships(data)
      const open = data.filter((r) => r.status === 'ACTIVE')
      setMember(open.length === 1 ? String(open[0].familyMember.id) : '')
    })
    return () => {
      live = false
    }
  }, [residentId, loadRelationships])

  useEffect(() => {
    if (!date) return
    let live = true
    getVisitSlots({ query: { date } })
      .then(({ data }) => live && setSlots(data))
      .catch(() => live && setSlots([]))
    return () => {
      live = false
    }
  }, [date])

  async function submit(event) {
    event.preventDefault()
    setSubmitted(true)
    if (!residentId || !date || !member || !slot || incomplete(companions)) return
    const chosen = (slots ?? []).find((s) => slotLabel(s) === slot)
    if (!chosen) return
    setBusy(true)
    setFailure(null)
    try {
      await postVisits({
        headers: { 'Idempotency-Key': key },
        body: {
          residentId: Number(residentId),
          familyMemberId: Number(member),
          date,
          startTime: chosen.startTime,
          endTime: chosen.endTime,
          companions: trimmed(companions),
        },
      })
      onDone('Đã đăng ký thăm')
    } catch (error) {
      setFailure(problemOf(error))
    } finally {
      setBusy(false)
    }
  }

  const canVisit = (r) => r.rights?.REGISTER_VISITS?.enabled && r.rights.REGISTER_VISITS.effective !== false

  return (
    <Sheet open onOpenChange={(next) => !next && onClose()}>
      <PopupContent size="lg">
        <SheetTitle className="type-title">Đăng ký thăm tại quầy</SheetTitle>
        <SheetDescription className="type-body-sm text-muted-foreground">
          Đạt mọi điều kiện thì lượt được duyệt ngay và giữ chỗ; không đạt thì không tạo lượt.
        </SheetDescription>
        <form onSubmit={submit} noValidate className="mt-4 grid items-start gap-x-6 gap-y-4 md:grid-cols-2">
          <div className="flex min-w-0 flex-col gap-4">
            <ResidentCombobox
              id="visit-register-resident"
              options={residentOptions}
              value={residentId}
              onChange={(value) => {
                setResidentId(value)
                setRelationships(null)
                setMember('')
              }}
              error={submitted && !residentId ? 'Chọn người cao tuổi' : undefined}
            />
            <Field data-invalid={(submitted && !member) || undefined}>
              <FieldLabel htmlFor="visit-member">Người thân</FieldLabel>
              <select
                id="visit-member"
                value={member}
                onChange={(e) => setMember(e.target.value)}
                className={SELECT}
                disabled={!resident}
              >
                <option value="">{resident ? 'Chọn người thân' : 'Chọn người cao tuổi trước'}</option>
                {active.map((r) => (
                  <option key={r.id} value={r.familyMember.id}>
                    {canVisit(r) ? r.familyMember.fullName : `${r.familyMember.fullName} (chưa có quyền đăng ký thăm)`}
                  </option>
                ))}
              </select>
              {submitted && !member && <FieldError>Chọn người thân</FieldError>}
            </Field>
            <Field data-invalid={!date || undefined}>
              <FieldLabel htmlFor="visit-register-date">Ngày thăm</FieldLabel>
              <DateField
                id="visit-register-date"
                value={dateText}
                onChange={(text) => {
                  setDateText(text)
                  setSlot('')
                }}
                invalid={!date}
              />
              {!date && <FieldError>Nhập ngày dạng DD/MM/YYYY</FieldError>}
            </Field>
            <fieldset className="grid gap-x-4 gap-y-1 sm:grid-cols-2">
              <legend className="type-label">Khung giờ{date ? ` ngày ${dateText}` : ''}</legend>
              {(slots ?? []).map((s) => (
                <label
                  key={slotLabel(s)}
                  htmlFor={`visit-slot-${slotLabel(s)}`}
                  className="flex min-h-11 items-center gap-2"
                >
                  <input
                    id={`visit-slot-${slotLabel(s)}`}
                    type="radio"
                    name="visit-slot"
                    checked={slot === slotLabel(s)}
                    onChange={() => setSlot(slotLabel(s))}
                    className="size-4"
                  />
                  {slotLabel(s)}
                  <span className="type-body-sm text-muted-foreground tabular-nums">còn {s.seatsLeft} chỗ</span>
                </label>
              ))}
              {submitted && !slot && <p className="type-body-sm text-destructive sm:col-span-2">Chọn khung giờ</p>}
            </fieldset>
          </div>
          <div className="flex min-w-0 flex-col gap-4">
            <p className="type-body-sm text-muted-foreground">
              {maxVisitors
                ? `Tối đa ${maxVisitors} người mỗi lượt, tính cả người đăng ký. Lượt này: ${1 + companions.length} người.`
                : `Lượt này: ${1 + companions.length} người, tính cả người đăng ký.`}
            </p>
            <PeopleFields
              people={companions}
              onChange={setCompanions}
              prefix="Người đi cùng"
              addLabel="Thêm người đi cùng"
              submitted={submitted}
            />
            <ProblemAlert problem={failure} />
            <Button type="submit" className="h-11 self-start" disabled={busy}>
              Đăng ký thăm
            </Button>
          </div>
        </form>
      </PopupContent>
    </Sheet>
  )
}

export function CheckInSheet({ visit, onClose, onDone }) {
  const [key] = useState(() => crypto.randomUUID())
  const [entered, setEntered] = useState([])
  const [added, setAdded] = useState([])
  const [submitted, setSubmitted] = useState(false)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState(null)

  async function submit(event) {
    event.preventDefault()
    setSubmitted(true)
    if (incomplete(added)) return
    setBusy(true)
    setFailure(null)
    const registered = visit.companions.filter((c) => entered.includes(c.fullName))
    try {
      await postVisitsByIdByCommand({
        path: { id: visit.id, command: 'check-in' },
        headers: { 'Idempotency-Key': key },
        body: {
          actualVisitors: [
            ...registered.map((c) => ({ fullName: c.fullName, relationship: c.relationship })),
            ...trimmed(added),
          ],
        },
      })
      onDone('Đã ghi vào')
    } catch (error) {
      setFailure(problemOf(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Sheet open onOpenChange={(next) => !next && onClose()}>
      <PopupContent size="md">
        <SheetTitle className="type-title">Ghi vào</SheetTitle>
        <SheetDescription className="type-body-sm text-muted-foreground">
          Lượt {slotLabel(visit)}, đăng ký {visit.visitorCount} người. Đánh dấu người đi cùng thực tế vào; người chưa có
          trong danh sách phải thêm tên trước khi vào.
        </SheetDescription>
        <form onSubmit={submit} noValidate className="mt-4 flex flex-col gap-4">
          {visit.companions.length > 0 && (
            <fieldset className="grid gap-x-6 gap-y-1 sm:grid-cols-2">
              <legend className="type-label">Người đi cùng đã đăng ký</legend>
              {visit.companions.map((c) => (
                <label key={c.fullName} htmlFor={`entered-${c.fullName}`} className="flex min-h-11 items-center gap-2">
                  <input
                    id={`entered-${c.fullName}`}
                    type="checkbox"
                    checked={entered.includes(c.fullName)}
                    onChange={(e) =>
                      setEntered(e.target.checked ? [...entered, c.fullName] : entered.filter((n) => n !== c.fullName))
                    }
                    className="size-4"
                  />
                  {c.fullName}
                </label>
              ))}
            </fieldset>
          )}
          <PeopleFields
            people={added}
            onChange={setAdded}
            prefix="Người thêm"
            addLabel="Thêm người vào"
            submitted={submitted}
          />
          <ProblemAlert problem={failure} />
          <Button type="submit" className="h-11 self-start" disabled={busy}>
            Xác nhận ghi vào
          </Button>
        </form>
      </PopupContent>
    </Sheet>
  )
}

export function CancelVisitSheet({ visit, onClose, onDone }) {
  const [key] = useState(() => crypto.randomUUID())
  const [reason, setReason] = useState('')
  const [submitted, setSubmitted] = useState(false)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState(null)

  async function submit(event) {
    event.preventDefault()
    setSubmitted(true)
    if (!reason.trim()) return
    setBusy(true)
    setFailure(null)
    try {
      await postVisitsByIdByCommand({
        path: { id: visit.id, command: 'cancel' },
        headers: { 'Idempotency-Key': key },
        body: { reason: reason.trim() },
      })
      onDone('Đã hủy lượt thăm')
    } catch (error) {
      setFailure(problemOf(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Sheet open onOpenChange={(next) => !next && onClose()}>
      <PopupContent size="sm">
        <SheetTitle className="type-title">Hủy lượt thăm</SheetTitle>
        <SheetDescription className="type-body-sm text-muted-foreground">
          Lượt {slotLabel(visit)}. Hủy trả chỗ cho khung; chỉ hủy được trước giờ bắt đầu.
        </SheetDescription>
        <form onSubmit={submit} noValidate className="mt-4 flex flex-col gap-4">
          <Field data-invalid={(submitted && !reason.trim()) || undefined}>
            <FieldLabel htmlFor="visit-cancel-reason">Lý do</FieldLabel>
            <Textarea
              id="visit-cancel-reason"
              rows={3}
              maxLength={2000}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
            {submitted && !reason.trim() && <FieldError>Nhập lý do</FieldError>}
          </Field>
          <ProblemAlert problem={failure} />
          <Button type="submit" variant="destructive" className="h-11 self-start" disabled={busy}>
            Xác nhận hủy
          </Button>
        </form>
      </PopupContent>
    </Sheet>
  )
}

// Ghi ra (FR-034; test BF-12 2026-11-24): giờ ra thực tế để trống là thời điểm ghi; nhập giờ sớm hơn khi khách đã ra
// trước lúc ghi. Backend chặn giờ muộn hơn thời điểm ghi.
export function CheckOutSheet({ visit, onClose, onDone }) {
  const [time, setTime] = useState('')
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState(null)
  const [key] = useState(() => crypto.randomUUID())

  async function submit(event) {
    event.preventDefault()
    setBusy(true)
    setFailure(null)
    try {
      await postVisitsByIdByCommand({
        path: { id: visit.id, command: 'check-out' },
        headers: { 'Idempotency-Key': key },
        body: time ? { checkOutAt: `${visit.date}T${time}:00+07:00` } : {},
      })
      onDone('Đã ghi ra')
    } catch (error) {
      setFailure(problemOf(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Sheet open onOpenChange={(next) => !next && onClose()}>
      <PopupContent size="sm">
        <SheetTitle className="type-title">Ghi ra</SheetTitle>
        <SheetDescription className="type-body-sm text-muted-foreground">
          Lượt {slotLabel(visit)}. Để trống giờ ra thì ghi theo thời điểm bấm; giờ ra không muộn hơn thời điểm ghi.
        </SheetDescription>
        <form onSubmit={submit} noValidate className="mt-4 flex flex-col gap-4">
          <Field>
            <FieldLabel htmlFor="visit-check-out-time">Giờ ra thực tế</FieldLabel>
            <TimeField id="visit-check-out-time" className="w-40" value={time} onChange={setTime} />
          </Field>
          <ProblemAlert problem={failure} />
          <Button type="submit" className="h-11 self-start" disabled={busy}>
            Xác nhận ghi ra
          </Button>
        </form>
      </PopupContent>
    </Sheet>
  )
}

import { useEffect, useRef, useState } from 'react'
import {
  getResidentsByResidentIdMedicationHandovers,
  getResidentsByResidentIdMedicationsToBring,
  postMedicationHandoversByIdReturn,
  postResidentsByResidentIdMedicationHandovers,
} from '@/api/api006'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { ProblemAlert } from '@/common/ProblemAlert'
import { StatusBadge } from '@/common/StatusBadge'
import { formatDateTime } from '@/common/dateTime'
import { problemOf } from '@/common/problem'
import { loadRecipientContacts } from './familyMedicationApi'
import { ResidentPicker } from './ResidentPicker'

// Giao và nhận lại thuốc mang theo khi vắng (006 FR-048a; BR-M07-11, BR-M07-22). Điều dưỡng ghi; một lượt vắng có thể
// có nhiều lần giao. Số lượng nhận lại không vượt số đã giao; nhận lại 0 bắt buộc lý do.

const STATUS = { HANDED_OVER: 'Đang mang theo', WAITING_RETURN: 'Chờ nhận lại', RETURNED: 'Đã nhận lại' }
const OTHER = 'other'
const select = 'h-11 w-full rounded-lg border border-input bg-background px-3 focus-visible:outline-ring'

function useKey() {
  const key = useRef(crypto.randomUUID())
  return {
    headers: () => ({ 'Idempotency-Key': key.current }),
    renew: () => (key.current = crypto.randomUUID()),
  }
}

function HandoverForm({ resident, medicines, contacts, onDone }) {
  const [quantities, setQuantities] = useState({})
  const [batches, setBatches] = useState({})
  const [recipientId, setRecipientId] = useState('')
  const [other, setOther] = useState({ fullName: '', relationship: '' })
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState(null)
  const key = useKey()
  const quantityOf = (m) => quantities[m.prescriptionId] ?? (m.totalQuantityNeeded || '')
  const chosen = medicines.filter((m) => Number(quantityOf(m)) > 0)
  const contact = contacts.find((c) => String(c.familyMemberId) === recipientId)
  const recipient = contact
    ? { type: 'FAMILY_MEMBER', id: contact.familyMemberId, fullName: contact.fullName }
    : recipientId === OTHER && other.fullName.trim()
      ? { type: 'FREE', fullName: other.fullName.trim(), relationship: other.relationship.trim() || undefined }
      : null

  async function submit(event) {
    event.preventDefault()
    setBusy(true)
    setProblem(null)
    try {
      await postResidentsByResidentIdMedicationHandovers({
        path: { residentId: resident.id },
        headers: key.headers(),
        body: {
          recipient,
          items: chosen.map((m) => ({
            prescriptionId: m.prescriptionId,
            quantity: Number(quantityOf(m)),
            familyMedicationBatchId: batches[m.prescriptionId] ? Number(batches[m.prescriptionId]) : undefined,
          })),
        },
      })
      key.renew()
      setQuantities({})
      setRecipientId('')
      onDone('Đã ghi giao thuốc mang theo')
    } catch (error) {
      setProblem(problemOf(error))
    } finally {
      setBusy(false)
    }
  }

  if (medicines.length === 0) return <p className="type-body-sm">Không có đơn thuốc đang hiệu lực để giao.</p>

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <ul className="divide-y" aria-label="Thuốc cần mang">
        {medicines.map((m) => (
          <li key={m.prescriptionId} className="flex flex-wrap items-end justify-between gap-3 py-3">
            <div className="flex min-w-0 flex-col">
              <span className="type-label">{m.medicationName}</span>
              <span className="type-body-sm text-muted-foreground">
                {m.dosage} {m.dosageUnit} mỗi lần · {m.prescriptionType === 'PRN' ? 'dùng khi cần' : 'định kỳ'} ·{' '}
                {m.medicationSource === 'FAMILY_SENT' ? 'gia đình gửi' : 'viện cung cấp'}
              </span>
            </div>
            <div className="flex flex-wrap items-end gap-3">
              {m.usableBatches?.length > 0 && (
                <label className="flex flex-col gap-1">
                  <span className="type-body-sm">Lô gia đình gửi</span>
                  <select
                    className={select}
                    value={batches[m.prescriptionId] ?? ''}
                    onChange={(e) => setBatches((b) => ({ ...b, [m.prescriptionId]: e.target.value }))}
                  >
                    <option value="">Chọn…</option>
                    {m.usableBatches.map((b) => (
                      <option key={b.batchId} value={b.batchId}>
                        Lô {b.batchId}, hạn {b.expiryDate}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <label className="flex w-32 flex-col gap-1">
                <span className="type-body-sm">Số lượng giao</span>
                <Input
                  type="number"
                  min="0"
                  step="any"
                  className="h-11"
                  aria-label={`Số lượng giao ${m.medicationName}`}
                  value={quantityOf(m)}
                  onChange={(e) => setQuantities((q) => ({ ...q, [m.prescriptionId]: e.target.value }))}
                />
              </label>
            </div>
          </li>
        ))}
      </ul>
      <label className="flex flex-col gap-2">
        <span className="type-label">
          Người nhận <span className="text-muted-foreground">(bắt buộc)</span>
        </span>
        <select className={select} value={recipientId} onChange={(e) => setRecipientId(e.target.value)}>
          <option value="">Chọn…</option>
          {contacts.map((c) => (
            <option key={c.familyMemberId} value={c.familyMemberId}>
              {c.fullName}
            </option>
          ))}
          <option value={OTHER}>Người khác (nhập tên)</option>
        </select>
      </label>
      {recipientId === OTHER && (
        <div className="flex flex-wrap gap-3">
          <label className="flex flex-1 flex-col gap-2">
            <span className="type-label">Họ tên người nhận</span>
            <Input
              className="h-11"
              value={other.fullName}
              onChange={(e) => setOther((o) => ({ ...o, fullName: e.target.value }))}
            />
          </label>
          <label className="flex flex-1 flex-col gap-2">
            <span className="type-label">Quan hệ</span>
            <Input
              className="h-11"
              value={other.relationship}
              onChange={(e) => setOther((o) => ({ ...o, relationship: e.target.value }))}
            />
          </label>
        </div>
      )}
      <ProblemAlert problem={problem} />
      <Button type="submit" size="lg" className="self-start" disabled={busy || !recipient || chosen.length === 0}>
        Giao thuốc mang theo
      </Button>
    </form>
  )
}

function ReturnForm({ handover, names, onDone }) {
  const [quantities, setQuantities] = useState({})
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState(null)
  const key = useKey()
  const filled = handover.items.every((i) => quantities[i.prescriptionId] >= 0 && quantities[i.prescriptionId] !== '')
  const nothing = filled && handover.items.every((i) => Number(quantities[i.prescriptionId]) === 0)

  async function submit(event) {
    event.preventDefault()
    setBusy(true)
    setProblem(null)
    try {
      await postMedicationHandoversByIdReturn({
        path: { id: handover.id },
        headers: key.headers(),
        body: {
          items: handover.items.map((i) => ({
            prescriptionId: i.prescriptionId,
            quantity: Number(quantities[i.prescriptionId]),
          })),
          reason: reason.trim() || undefined,
        },
      })
      key.renew()
      onDone('Đã ghi nhận lại thuốc mang theo')
    } catch (error) {
      setProblem(problemOf(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-3">
      <div className="flex flex-wrap items-end gap-3">
        {handover.items.map((i) => (
          <label key={i.prescriptionId} className="flex w-44 flex-col gap-1">
            <span className="type-body-sm">Nhận lại {names(i.prescriptionId)}</span>
            <Input
              type="number"
              min="0"
              max={i.quantity}
              step="any"
              className="h-11"
              value={quantities[i.prescriptionId] ?? ''}
              onChange={(e) => setQuantities((q) => ({ ...q, [i.prescriptionId]: e.target.value }))}
            />
          </label>
        ))}
      </div>
      {nothing && (
        <label className="flex flex-col gap-2">
          <span className="type-label">Lý do không còn thuốc nhận lại (bắt buộc)</span>
          <Input className="h-11" value={reason} onChange={(e) => setReason(e.target.value)} />
        </label>
      )}
      <ProblemAlert problem={problem} />
      <Button type="submit" variant="outline" className="h-11 self-start" disabled={busy || !filled || (nothing && !reason.trim())}>
        Nhận lại thuốc
      </Button>
    </form>
  )
}

function ResidentTakeAway({ resident, canRecord, onSaved }) {
  const [data, setData] = useState(null)
  const [reload, setReload] = useState(0)

  useEffect(() => {
    let active = true
    const path = { residentId: resident.id }
    Promise.all([
      getResidentsByResidentIdMedicationsToBring({ path }),
      getResidentsByResidentIdMedicationHandovers({ path }),
      loadRecipientContacts(resident.id).catch(() => []),
    ])
      .then(
        ([medicines, handovers, contacts]) =>
          active && setData({ medicines: medicines.data, handovers: handovers.data, contacts }),
      )
      .catch((error) => active && setData({ problem: problemOf(error) }))
    return () => {
      active = false
    }
  }, [resident.id, reload])

  if (!data) return <p className="type-body-sm">Đang tải thuốc…</p>
  if (data.problem) return <ProblemAlert problem={data.problem} />

  const byId = new Map(data.medicines.map((m) => [m.prescriptionId, m.medicationName]))
  const names = (id) => byId.get(id) ?? `đơn ${id}`
  const done = (message) => {
    onSaved(message)
    setReload((n) => n + 1)
  }

  return (
    <div className="flex flex-col gap-6">
      <h2 className="type-title">{resident.personalInfo?.fullName}</h2>
      {canRecord && (
        <section className="flex flex-col gap-3 rounded-xl border bg-card p-5">
          <h3 className="type-label">Giao thuốc cho lượt vắng</h3>
          <HandoverForm key={reload} resident={resident} medicines={data.medicines} contacts={data.contacts} onDone={done} />
        </section>
      )}
      <section className="flex flex-col gap-3 rounded-xl border bg-card p-5">
        <h3 className="type-label">Các lần giao</h3>
        {data.handovers.length === 0 && <p className="type-body-sm">Chưa giao thuốc mang theo lần nào.</p>}
        <ul className="divide-y">
          {data.handovers.map((h) => (
            <li key={h.id} className="flex flex-col gap-3 py-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="type-body-sm">
                  {formatDateTime(h.handoverTime)} · người nhận {h.recipient?.fullName ?? 'nhân viên'} ·{' '}
                  {h.items.map((i) => `${names(i.prescriptionId)} × ${i.quantity}`).join(', ')}
                </span>
                <StatusBadge status={STATUS[h.status] ?? h.status} />
              </div>
              {canRecord && h.status !== 'RETURNED' && <ReturnForm handover={h} names={names} onDone={done} />}
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}

export function TakeAwayPanel({ canRecord, onSaved, initialResident = null, onResidentChange }) {
  const [resident, setResident] = useState(initialResident)
  return (
    <div className="grid gap-4 lg:grid-cols-[20rem_1fr]">
      <ResidentPicker onPick={(r) => (setResident(r), onResidentChange?.(r))} selectedId={resident?.id} />
      {resident ? (
        <ResidentTakeAway key={resident.id} resident={resident} canRecord={canRecord} onSaved={onSaved} />
      ) : (
        <p className="type-body-sm text-muted-foreground">Chọn người cao tuổi để giao hoặc nhận lại thuốc mang theo.</p>
      )}
    </div>
  )
}

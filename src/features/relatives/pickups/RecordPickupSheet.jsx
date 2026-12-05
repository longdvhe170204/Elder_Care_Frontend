import { useEffect, useState } from 'react'
import { ApiError, getResidentsByResidentIdRelationships, postResidentsByResidentIdPickups } from '@/api'
import { useHandoverStaff } from '@/common/useHandoverStaff'
import { Button } from '@/components/ui/button'
import { Field, FieldError, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Sheet, SheetDescription, SheetTitle } from '@/components/ui/sheet'
import { Pager } from '@/common/Pager'
import { PopupContent } from '@/common/PopupContent'
import { usePaged } from '@/common/usePaged'
import { ProblemAlert } from '@/common/ProblemAlert'
import { formatDateTime } from '@/common/dateTime'
import { problemOf } from '@/common/problem'
import { RELATIONSHIP_LABELS } from '../relationshipLabels'
import { BLOCK_REASON_LABELS, ID_DOCUMENT_TYPES, PICKUP_TYPE_LABELS, handoverLabel } from './pickupLabels'

// Ghi đón (012 T021; FR-021 bước 1 → 5, FR-026; chỉ trực tuyến, FR-028): chọn loại đón, người đón (trong danh sách được
// phép đón tại thời điểm hoặc theo ngoại lệ), đối chiếu giấy tờ xuất trình, nhân viên bàn giao. Thời điểm do backend
// ghi theo giờ hệ thống (NFR-09). Backend kiểm danh sách, giấy tờ; không đạt thì đã ghi lần chặn và trả 409 kèm
// blockReason. Không chọn sẵn giá trị nào. Người đón theo ngoại lệ chọn trong các ngoại lệ Hiệu lực (test BF-12 C-2
// 2026-11-24; trước đây nhập mã ngoại lệ). Test luồng BF-12 2026-12-05: loại giấy tờ chọn trong danh sách; chỉ một
// nhân viên bàn giao thì chọn sẵn người đó; chọn người đón trong danh sách thì hiện giấy tờ đã đăng ký để đối chiếu (lấy
// từ quan hệ; vai trò không xem được quan hệ thì không hiện), bấm một lần để điền khi khớp.

const EXCEPTION = 'exception:'
const SELECT = 'h-11 w-full rounded-md border border-input bg-transparent px-3'

function Radio({ name, value, current, onChange, children }) {
  const id = `${name}-${value}`
  return (
    <label htmlFor={id} className="flex min-h-11 items-center gap-2">
      <input
        id={id}
        type="radio"
        name={name}
        value={value}
        checked={current === value}
        onChange={() => onChange(value)}
        className="size-4"
      />
      {children}
    </label>
  )
}

function blockOf(error) {
  return error instanceof ApiError ? (error.problem?.blockReason ?? null) : null
}

// types: chỉ hiện các loại đón này (màn Điểm danh bán trú chỉ dùng loại bán trú); onDone nhận thêm bản ghi vừa ghi
export function RecordPickupSheet({ residentId, residentName, pickupList, exceptions = [], types, onClose, onDone }) {
  const [key] = useState(() => crypto.randomUUID())
  const [type, setType] = useState('')
  const [picker, setPicker] = useState('')
  const [docType, setDocType] = useState('')
  const [docNumber, setDocNumber] = useState('')
  const [chosenStaffId, setStaffId] = useState('')
  // "Tôi" và nhân viên cùng ca (test BF-12 2026-11-24: Hành chính không có ca nên trước đây danh sách rỗng)
  const staff = useHandoverStaff()
  const staffId = chosenStaffId || (staff?.length === 1 ? String(staff[0].id) : '')
  const [submitted, setSubmitted] = useState(false)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState(null)
  const [blockReason, setBlockReason] = useState(null)
  const [documents, setDocuments] = useState({})

  useEffect(() => {
    let active = true
    getResidentsByResidentIdRelationships({ path: { residentId } })
      .then(({ data }) => {
        if (!active) return
        const next = {}
        data.forEach(({ familyMember: m }) => {
          if (m.idDocumentNumber) next[m.id] = { type: m.idDocumentType, number: m.idDocumentNumber }
        })
        setDocuments(next)
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [residentId])

  // Sáu người một trang để popup không phải cuộn; người đã chọn giữ qua các trang
  const paged = usePaged(
    [...pickupList.map((p) => ({ kind: 'list', ...p })), ...exceptions.map((e) => ({ kind: 'exception', ...e }))],
    6,
  )

  const selfReturn = type === 'SELF_RETURN'
  const registered = picker && !picker.startsWith(EXCEPTION) ? documents[picker] : null
  const byException = picker.startsWith(EXCEPTION)
  const errors = {
    type: !type,
    picker: !selfReturn && !picker,
    document: !selfReturn && !docNumber.trim(),
    staff: !staffId,
  }
  const show = (name) => submitted && errors[name]

  async function submit(event) {
    event.preventDefault()
    setSubmitted(true)
    if (Object.values(errors).some(Boolean)) return
    setBusy(true)
    setFailure(null)
    setBlockReason(null)
    const body = { type }
    if (!selfReturn) {
      if (byException) body.exceptionId = Number(picker.slice(EXCEPTION.length))
      else body.familyMemberId = Number(picker)
      body.presentedIdDocument = docType.trim()
        ? { type: docType.trim(), number: docNumber.trim() }
        : { number: docNumber.trim() }
    }
    body.handoverStaffId = Number(staffId)
    try {
      const { data } = await postResidentsByResidentIdPickups({
        path: { residentId },
        headers: { 'Idempotency-Key': key },
        body,
      })
      onDone('Đã ghi đón', data)
    } catch (error) {
      setFailure(problemOf(error))
      setBlockReason(blockOf(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Sheet open onOpenChange={(next) => !next && onClose()}>
      <PopupContent size="lg">
        <SheetTitle className="type-title">Ghi đón cho {residentName}</SheetTitle>
        <SheetDescription className="type-body-sm text-muted-foreground">
          Đối chiếu người đón với danh sách được phép đón và giấy tờ xuất trình. Cần kết nối mạng; thời điểm ghi theo
          giờ hệ thống.
        </SheetDescription>
        <form onSubmit={submit} noValidate className="mt-4 grid items-start gap-x-6 gap-y-4 md:grid-cols-2">
          <div className="flex min-w-0 flex-col gap-4">
            <fieldset className="flex flex-col gap-1">
              <legend className="type-label">Loại đón</legend>
              <div className="grid gap-x-6 sm:grid-cols-2">
                {Object.entries(PICKUP_TYPE_LABELS)
                  .filter(([value]) => !types || types.includes(value))
                  .map(([value, label]) => (
                    <Radio key={value} name="pickup-type" value={value} current={type} onChange={setType}>
                      {label}
                    </Radio>
                  ))}
              </div>
              {show('type') && <p className="type-body-sm text-destructive">Chọn loại đón</p>}
            </fieldset>

            {!selfReturn && (
              <fieldset className="flex flex-col gap-1">
                <legend className="type-label">Người đón</legend>
                {pickupList.length === 0 && (
                  <p className="type-body-sm text-muted-foreground">Danh sách được phép đón đang trống.</p>
                )}
                {paged.items.map((p) =>
                  p.kind === 'list' ? (
                    <Radio
                      key={p.familyMemberId}
                      name="pickup-picker"
                      value={String(p.familyMemberId)}
                      current={picker}
                      onChange={setPicker}
                    >
                      {p.fullName}
                      <span className="type-body-sm text-muted-foreground">
                        {RELATIONSHIP_LABELS[p.relationship] ?? p.relationship}
                      </span>
                    </Radio>
                  ) : (
                    <Radio
                      key={`exception-${p.id}`}
                      name="pickup-picker"
                      value={EXCEPTION + p.id}
                      current={picker}
                      onChange={setPicker}
                    >
                      {p.fullName}
                      <span className="type-body-sm text-muted-foreground">
                        Ngoại lệ, {p.relationship}, giấy tờ {p.idDocumentNumber}, hết hạn {formatDateTime(p.expiresAt)}
                      </span>
                    </Radio>
                  ),
                )}
                <Pager {...paged} label="Trang người đón" />
                {show('picker') && <p className="type-body-sm text-destructive">Chọn người đón</p>}
              </fieldset>
            )}
          </div>

          <div className="flex min-w-0 flex-col gap-4">
            {!selfReturn && (
              <>
                {registered && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border p-3">
                    <p className="type-body-sm">{`Giấy tờ đã đăng ký: ${[registered.type, registered.number].filter(Boolean).join(' ')}`}</p>
                    <Button
                      type="button"
                      variant="outline"
                      className="h-11"
                      onClick={() => {
                        if (registered.type) setDocType(registered.type)
                        setDocNumber(registered.number)
                      }}
                    >
                      Khớp, điền giấy tờ này
                    </Button>
                  </div>
                )}
                <Field>
                  <FieldLabel htmlFor="pickup-doc-type">Loại giấy tờ xuất trình</FieldLabel>
                  <select
                    id="pickup-doc-type"
                    className={SELECT}
                    value={docType}
                    onChange={(e) => setDocType(e.target.value)}
                  >
                    <option value="">Chọn loại giấy tờ</option>
                    {ID_DOCUMENT_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field data-invalid={show('document') || undefined}>
                  <FieldLabel htmlFor="pickup-doc-number">Số giấy tờ xuất trình</FieldLabel>
                  <Input
                    id="pickup-doc-number"
                    className="h-11"
                    value={docNumber}
                    onChange={(e) => setDocNumber(e.target.value)}
                    aria-invalid={show('document') || undefined}
                  />
                  {show('document') && <FieldError>Nhập số giấy tờ xuất trình</FieldError>}
                </Field>
              </>
            )}

            <Field data-invalid={show('staff') || undefined}>
              <FieldLabel htmlFor="pickup-staff">{handoverLabel(type)}</FieldLabel>
              <select
                id="pickup-staff"
                value={staffId}
                onChange={(e) => setStaffId(e.target.value)}
                aria-invalid={show('staff') || undefined}
                className={SELECT}
              >
                <option value="">{staff === null ? 'Đang tải danh sách nhân viên' : 'Chọn nhân viên'}</option>
                {(staff ?? []).map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))}
              </select>
              {show('staff') && <FieldError>Chọn {handoverLabel(type).toLowerCase()}</FieldError>}
            </Field>

            <ProblemAlert problem={failure}>
              {blockReason && (
                <>
                  <p>{BLOCK_REASON_LABELS[blockReason] ?? blockReason}</p>
                  <p>Đã ghi lần chặn đón, Trưởng tầng được báo. Người ngoài danh sách cần yêu cầu ngoại lệ.</p>
                </>
              )}
            </ProblemAlert>
            <Button type="submit" className="h-11 self-start" disabled={busy}>
              Ghi bản ghi đón
            </Button>
          </div>
        </form>
      </PopupContent>
    </Sheet>
  )
}

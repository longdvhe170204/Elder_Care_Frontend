import { useEffect, useRef, useState } from 'react'
import { getMe, postBelongingsHandovers } from '@/api'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { ProblemAlert } from '@/common/ProblemAlert'
import { uploadFile } from '@/common/files'
import { problemOf } from '@/common/problem'
import { FilesField, IncidentField, SelectField } from './BelongingFields'
import { focusFirstError } from './belongingLabels'
import { activeOptions, amountText, nowLocal, toOffsetIso } from './belongingLabels'
import { useCustodians } from './useFamilyContacts'
import { MoneyInput } from '@/common/MoneyInput'
import { DateTimeField } from '@/common/DateTimeField'

// Lệnh bàn giao trên một đồ (013 T015, US2; FR-011 → FR-015, FR-021, FR-024; api-013 HandoverCommand). Lệnh hiện theo
// trạng thái đồ như bảng chuyển của data-model mục 3; số lượng nhỏ hơn hiện có thì backend tách đồ (FR-012); số đếm
// được ít hơn thì phần thiếu được Báo thất lạc cùng lệnh (FR-013); chọn mức tình trạng xấu hơn thì chọn cách xử lý
// (FR-015); Báo thất lạc, Ghi hư hỏng chọn ghi sự cố mới, liên kết sự cố có sẵn hoặc không (FR-021, Q-307). Gửi kèm
// phiên bản của đồ (FR-011b).
// Q-503 (test luồng BF-14 2026-12-04): mỗi việc một nút ở khung chi tiết (TASK_LABELS), form nhận `type` đã chọn và chỉ
// hiện ô lệnh đó dùng; người nhận chọn theo tên trong danh sách người giữ được; sự cố chọn trong sự cố đang mở.

const DONE = {
  GIVE_FOR_USE: 'Đã giao đồ cho người cao tuổi dùng.',
  TAKE_BACK: 'Đã thu lại đồ.',
  TRANSFER_CUSTODY: 'Đã chuyển người giữ.',
  REPORT_LOST: 'Đã báo thất lạc.',
  RECORD_DAMAGE: 'Đã ghi hư hỏng.',
  FOUND: 'Đã ghi tìm thấy đồ.',
}

const AMOUNT_LABELS = {
  GIVE_FOR_USE: 'giao',
  TAKE_BACK: 'thu lại',
  TRANSFER_CUSTODY: 'chuyển',
  REPORT_LOST: 'thất lạc',
  RECORD_DAMAGE: 'hư hỏng',
  FOUND: 'tìm thấy',
}

const REASON_REQUIRED = ['TRANSFER_CUSTODY', 'REPORT_LOST', 'RECORD_DAMAGE']
const INCIDENT_COMMANDS = ['REPORT_LOST', 'RECORD_DAMAGE']
const HOLDER_ABSENT_COMMANDS = ['TAKE_BACK', 'TRANSFER_CUSTODY', 'REPORT_LOST', 'RECORD_DAMAGE']
// Lệnh có người nhận giữ (nhân viên): người nhận chọn được, trống là người đang ghi
const RECIPIENT_COMMANDS = ['TAKE_BACK', 'TRANSFER_CUSTODY', 'FOUND']
// Lệnh nhận đồ về tay nhân viên: đếm lại khi nhận, đếm thiếu thì phần thiếu được Báo thất lạc cùng lệnh (FR-013)
const COUNT_COMMANDS = ['TAKE_BACK', 'TRANSFER_CUSTODY']
const INCIDENT_OPTIONS = [
  { value: 'NONE', label: 'Không ghi sự cố' },
  { value: 'NEW', label: 'Ghi sự cố mới' },
  { value: 'LINK', label: 'Liên kết sự cố đã có' },
]
const LEVEL_OPTIONS = [
  { value: 'LOW', label: 'Nhẹ' },
  { value: 'MEDIUM', label: 'Trung bình' },
  { value: 'CRITICAL', label: 'Khẩn cấp' },
]
const HANDLING_OPTIONS = [
  { value: 'ACKNOWLEDGE', label: 'Ghi nhận chênh lệch' },
  { value: 'RECORD_DAMAGE', label: 'Ghi hư hỏng' },
]

// Lệnh đưa đồ về Đang giữ hoặc Hư hỏng bắt buộc có vị trí lưu giữ (HandoverCommandCheck); Ghi hư hỏng bắt buộc ảnh với mọi
// đồ, Tìm thấy bắt buộc ảnh với đồ có giá trị (FR-008). Chọn xử lý chênh lệch "Ghi hư hỏng" thì lệnh là Ghi hư hỏng (FR-015).
function effectiveType(type, handling) {
  return handling === 'RECORD_DAMAGE' ? 'RECORD_DAMAGE' : type
}

function needsLocation(type, handling, status) {
  const t = effectiveType(type, handling)
  return (
    ['TAKE_BACK', 'FOUND', 'RECORD_DAMAGE'].includes(t) ||
    (t === 'TRANSFER_CUSTODY' && ['HELD', 'DAMAGED'].includes(status))
  )
}

function needsPhoto(type, handling, valuable) {
  const t = effectiveType(type, handling)
  return t === 'RECORD_DAMAGE' || (valuable && t === 'FOUND')
}

// Mức tình trạng xấu hơn bản ghi gần nhất (thứ tự lớn hơn) thì phải chọn xử lý (FR-015); trừ khi lệnh đã là Ghi hư hỏng
function conditionGap(levels, lastLevelId, levelId, type) {
  const last = levels.find((l) => l.id === lastLevelId)
  const chosen = levels.find((l) => String(l.id) === levelId)
  if (!last || !chosen || type === 'RECORD_DAMAGE') return null
  return chosen.order > last.order ? { from: last.name, to: chosen.name } : null
}

// `type`: lệnh đã chọn bằng nút ở khung chi tiết. `lastLevelId`: mức tình trạng của bản ghi bàn giao gần nhất có ghi mức
// (để hiện chênh lệch, FR-015). `needsConsent`: đồ cần đồng ý cho tự giữ mà chưa có (FR-015a) thì Giao sử dụng báo trước
// và mời ghi đồng ý (`onRecordConsent`) thay cho chờ backend chặn.
export function HandoverForm({
  belonging,
  type,
  levels,
  locations,
  valuable = false,
  needsConsent = false,
  onRecordConsent,
  lastLevelId,
  onDone,
}) {
  const [v, setV] = useState({
    quantity: '',
    counted: '',
    levelId: '',
    conditionDescription: '',
    handling: '',
    recipientStaffId: '',
    storageLocationId: '',
    reason: '',
    at: nowLocal(),
    incident: 'NONE',
    incidentId: '',
    incidentLevel: 'MEDIUM',
    incidentDescription: '',
    incidentLowerLevelReason: '',
  })
  const [holderAbsent, setHolderAbsent] = useState(false)
  const [photos, setPhotos] = useState([])
  const [errors, setErrors] = useState({})
  const [failure, setFailure] = useState(null)
  const [busy, setBusy] = useState(false)
  const key = useRef(crypto.randomUUID())
  const form = useRef(null)
  const custodians = useCustodians()
  // Người đang ghi đã là dòng "Tôi" (trống), không lặp lại trong danh sách (test demo BF-14 2026-12-05)
  const [meStaffId, setMeStaffId] = useState(null)
  useEffect(() => {
    let alive = true
    getMe().then(
      ({ data }) => alive && setMeStaffId(data?.staffId ?? null),
      () => {},
    )
    return () => {
      alive = false
    }
  }, [])
  const set = (name) => (value) => setV((s) => ({ ...s, [name]: value }))
  const gap = conditionGap(levels, lastLevelId, v.levelId, type)
  const showHandling = lastLevelId != null ? !!gap : !!v.levelId
  // Loại sự cố đồ gửi mặc định Trung bình (007 FR-042, V007_13): chọn Nhẹ phải ghi lý do
  const lowerLevel = v.incident === 'NEW' && v.incidentLevel === 'LOW'
  const blockedByConsent = type === 'GIVE_FOR_USE' && needsConsent
  const cash = belonging.cashAmount != null
  // Đồ một cái thì không hỏi số lượng; tiền mặt luôn hỏi số tiền
  const showAmount = cash || !(Number(belonging.quantity) <= 1)
  const showLocation = needsLocation(type, v.handling, belonging.status)
  const currentLocation = locations.find((l) => l.id === belonging.storageLocationId)

  // Vị trí gửi đi: ô đã chọn, không thì vị trí hiện tại của đồ khi lệnh đưa đồ về Đang giữ hoặc Hư hỏng
  const locationId = () => v.storageLocationId || (showLocation && currentLocation ? String(currentLocation.id) : '')

  function validate() {
    const e = {}
    if (REASON_REQUIRED.includes(type) && !v.reason.trim()) e.reason = 'Nhập lý do.'
    if (v.quantity && !(Number(v.quantity) > 0))
      e.quantity = cash ? 'Số tiền phải lớn hơn 0.' : 'Số lượng phải lớn hơn 0.'
    if (v.counted && !(Number(v.counted) >= 0)) e.counted = 'Số đếm được không âm.'
    if (v.incident === 'NEW' && !v.incidentLevel) e.incidentLevel = 'Chọn mức sự cố.'
    if (INCIDENT_COMMANDS.includes(type) && lowerLevel && !v.incidentLowerLevelReason.trim())
      e.incidentLowerLevelReason = 'Nhập lý do chọn mức thấp hơn mặc định.'
    if (gap && !v.handling) e.handling = 'Chọn cách xử lý chênh lệch tình trạng.'
    if (v.incident === 'LINK' && !/^[1-9]\d*$/.test(v.incidentId)) e.incidentId = 'Chọn sự cố cần liên kết.'
    if (showLocation && !locationId()) e.storageLocationId = 'Chọn vị trí lưu giữ.'
    if (needsPhoto(type, v.handling, valuable) && photos.length === 0) e.photos = 'Chọn ít nhất một ảnh.'
    return e
  }

  async function submit(event) {
    event.preventDefault()
    if (blockedByConsent) return
    const found = validate()
    setErrors(found)
    setFailure(null)
    if (Object.keys(found).length > 0) {
      focusFirstError(form.current)
      return
    }
    setBusy(true)
    try {
      const photoFileIds = []
      for (const file of photos) photoFileIds.push(await uploadFile(file))
      const item = { belongingId: belonging.id, version: belonging.version }
      if (v.quantity) item.quantity = Number(v.quantity)
      if (v.counted !== '' && COUNT_COMMANDS.includes(type)) item.countedQuantity = Number(v.counted)
      if (v.levelId)
        item.condition = {
          levelId: Number(v.levelId),
          ...(v.conditionDescription.trim() && { description: v.conditionDescription.trim() }),
        }
      if (photoFileIds.length > 0) item.photoFileIds = photoFileIds
      if (INCIDENT_COMMANDS.includes(type) && v.incident !== 'NONE')
        item.incident =
          v.incident === 'LINK'
            ? { method: 'LINK', incidentId: Number(v.incidentId) }
            : {
                method: 'NEW',
                level: v.incidentLevel,
                ...(v.incidentDescription.trim() && { description: v.incidentDescription.trim() }),
                ...(lowerLevel && { lowerLevelReason: v.incidentLowerLevelReason.trim() }),
              }
      await postBelongingsHandovers({
        headers: { 'Idempotency-Key': key.current },
        body: {
          type,
          items: [item],
          at: toOffsetIso(v.at),
          ...(v.reason.trim() && { reason: v.reason.trim() }),
          ...(RECIPIENT_COMMANDS.includes(type) &&
            v.recipientStaffId && { recipientStaffId: Number(v.recipientStaffId) }),
          // "Tôi" khi chuyển người giữ: máy chủ hiểu bỏ trống là giữ người đang giữ, nên gửi mã của người ghi
          ...(type === 'TRANSFER_CUSTODY' && !v.recipientStaffId && meStaffId && { recipientStaffId: meStaffId }),
          ...(showLocation && locationId() && { storageLocationId: Number(locationId()) }),
          ...(showHandling && v.handling && { conditionHandling: v.handling }),
          ...(holderAbsent && HOLDER_ABSENT_COMMANDS.includes(type) && { holderAbsent: true }),
        },
      })
      onDone(DONE[effectiveType(type, v.handling)])
    } catch (error) {
      const p = problemOf(error)
      if (p.errorCode === 'CONDITION_HANDLING_REQUIRED')
        setErrors({ handling: p.detail || 'Chọn cách xử lý chênh lệch.' })
      setFailure(p)
    } finally {
      setBusy(false)
    }
  }

  if (blockedByConsent) {
    return (
      <Alert>
        <AlertTitle>Cần giấy đồng ý cho tự giữ trước khi giao</AlertTitle>
        <AlertDescription className="flex flex-col items-start gap-3">
          <span>
            Loại đồ này chỉ giao cho người cao tuổi dùng khi người đại diện đã ký đồng ý cho tự giữ. Ghi bản ký đồng ý
            trước, rồi giao đồ.
          </span>
          {onRecordConsent && (
            <Button type="button" className="h-11" onClick={onRecordConsent}>
              Ghi đồng ý
            </Button>
          )}
        </AlertDescription>
      </Alert>
    )
  }

  const whole = amountText(belonging, belonging.unit)
  return (
    <form ref={form} className="flex flex-col gap-4" onSubmit={submit} noValidate>
      <FieldGroup className="grid items-start gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {showAmount && (
          <div className="contents">
            <Field data-invalid={!!errors.quantity || undefined}>
              <FieldLabel htmlFor="handover-quantity">
                {cash ? 'Số tiền' : 'Số lượng'} {AMOUNT_LABELS[type]}
              </FieldLabel>
              {/* Demo 2026-11-25: tiền mặt nhập dạng xxx.xxx.xxx đ */}
              {cash ? (
                <MoneyInput
                  id="handover-quantity"
                  value={v.quantity}
                  placeholder={`Toàn bộ (${whole})`}
                  onChange={set('quantity')}
                  aria-invalid={!!errors.quantity || undefined}
                />
              ) : (
                <Input
                  id="handover-quantity"
                  type="number"
                  min="0"
                  className="h-11 tabular-nums"
                  value={v.quantity}
                  placeholder={`Toàn bộ (${whole})`}
                  onChange={(e) => set('quantity')(e.target.value)}
                  aria-invalid={!!errors.quantity || undefined}
                />
              )}
              {errors.quantity ? (
                <FieldError>{errors.quantity}</FieldError>
              ) : (
                <FieldDescription>Để trống là toàn bộ; ít hơn thì phần này tách thành đồ riêng.</FieldDescription>
              )}
            </Field>
            {COUNT_COMMANDS.includes(type) && (
              <Field data-invalid={!!errors.counted || undefined}>
                <FieldLabel htmlFor="handover-counted">Đếm lại được (nếu thiếu)</FieldLabel>
                <Input
                  id="handover-counted"
                  type="number"
                  min="0"
                  className="h-11 tabular-nums"
                  value={v.counted}
                  onChange={(e) => set('counted')(e.target.value)}
                  aria-invalid={!!errors.counted || undefined}
                />
                {errors.counted ? (
                  <FieldError>{errors.counted}</FieldError>
                ) : (
                  <FieldDescription>
                    Chỉ nhập khi đếm thiếu; phần thiếu được ghi Báo thất lạc cùng lệnh.
                  </FieldDescription>
                )}
              </Field>
            )}
          </div>
        )}
        {type !== 'REPORT_LOST' && (
          <SelectField
            id="handover-level"
            label="Tình trạng lúc bàn giao"
            value={v.levelId}
            onChange={(levelId) => setV((s) => ({ ...s, levelId, handling: '' }))}
            options={activeOptions([...levels].sort((a, b) => a.order - b.order))}
            placeholder="Không đổi"
          />
        )}
        {v.levelId && (
          <>
            <Field>
              <FieldLabel htmlFor="handover-condition">Mô tả tình trạng (không bắt buộc)</FieldLabel>
              <Input
                id="handover-condition"
                className="h-11"
                value={v.conditionDescription}
                onChange={(e) => set('conditionDescription')(e.target.value)}
              />
            </Field>
            {gap && (
              <p role="status" className="type-body-sm text-warning-foreground">
                Xấu hơn lần bàn giao trước: {gap.from} → {gap.to}.
              </p>
            )}
            {showHandling && (
              <SelectField
                id="handover-handling"
                label="Xử lý chênh lệch tình trạng"
                value={v.handling}
                onChange={set('handling')}
                options={HANDLING_OPTIONS}
                error={errors.handling}
                placeholder={gap ? 'Chọn…' : 'Không có chênh lệch'}
                hint={
                  gap
                    ? 'Ghi nhận chênh lệch (không thông báo) hoặc chuyển thành Ghi hư hỏng.'
                    : 'Chọn khi tình trạng xấu hơn lần bàn giao trước.'
                }
              />
            )}
          </>
        )}
        {(RECIPIENT_COMMANDS.includes(type) || showLocation) && (
          <div className="contents">
            {RECIPIENT_COMMANDS.includes(type) && (
              <SelectField
                id="handover-recipient"
                label="Người nhận giữ"
                value={v.recipientStaffId}
                onChange={set('recipientStaffId')}
                options={(custodians ?? [])
                  .filter((s) => s.id !== meStaffId)
                  .map((s) => ({
                    value: String(s.id),
                    label: s.position ? `${s.fullName} (${s.position})` : s.fullName,
                  }))}
                placeholder="Tôi (người đang ghi)"
              />
            )}
            {showLocation && (
              <SelectField
                id="handover-location"
                label="Vị trí lưu giữ"
                value={locationId()}
                onChange={set('storageLocationId')}
                options={activeOptions(locations)}
                placeholder="Chọn…"
                error={errors.storageLocationId}
                hint={currentLocation ? `Đang để sẵn vị trí hiện tại: ${currentLocation.name}.` : undefined}
              />
            )}
          </div>
        )}
        <Field data-invalid={!!errors.reason || undefined}>
          <FieldLabel htmlFor="handover-reason">
            {REASON_REQUIRED.includes(type) ? 'Lý do' : 'Ghi chú (không bắt buộc)'}
          </FieldLabel>
          <Textarea
            id="handover-reason"
            rows={2}
            maxLength={2000}
            value={v.reason}
            onChange={(e) => set('reason')(e.target.value)}
            aria-invalid={!!errors.reason || undefined}
          />
          {errors.reason && <FieldError>{errors.reason}</FieldError>}
        </Field>
        <Field>
          <FieldLabel htmlFor="handover-at">Thời điểm bàn giao</FieldLabel>
          <DateTimeField
            id="handover-at"
            className="h-11 tabular-nums"
            value={v.at}
            onChange={(e) => set('at')(e.target.value)}
          />
        </Field>
        <FilesField
          id="handover-photos"
          label={needsPhoto(type, v.handling, valuable) ? 'Ảnh lúc bàn giao' : 'Ảnh lúc bàn giao (không bắt buộc)'}
          files={photos}
          onChange={setPhotos}
          multiple
          error={errors.photos}
          hint="JPEG hoặc PNG, tối đa 10 MB mỗi ảnh."
        />
        {HOLDER_ABSENT_COMMANDS.includes(type) && belonging.holder !== 'RESIDENT' && (
          <label className="flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border px-3">
            <Checkbox checked={holderAbsent} onCheckedChange={setHolderAbsent} aria-label="Người đang giữ vắng mặt" />
            <span className="type-body-sm">Người đang giữ vắng mặt (Hành chính bàn giao thay)</span>
          </label>
        )}
        {INCIDENT_COMMANDS.includes(type) && (
          <>
            <SelectField
              id="handover-incident"
              label="Sự cố"
              value={v.incident}
              onChange={set('incident')}
              options={INCIDENT_OPTIONS}
              placeholder="Chọn…"
              hint="Người ghi quyết định; hệ thống không tự tạo sự cố."
            />
            {v.incident === 'NEW' && (
              <>
                <SelectField
                  id="handover-incident-level"
                  label="Mức sự cố"
                  value={v.incidentLevel}
                  onChange={set('incidentLevel')}
                  options={LEVEL_OPTIONS}
                  error={errors.incidentLevel}
                />
                {lowerLevel && (
                  <Field data-invalid={!!errors.incidentLowerLevelReason || undefined}>
                    <FieldLabel htmlFor="handover-incident-lower-reason">Lý do chọn mức thấp hơn mặc định</FieldLabel>
                    <Textarea
                      id="handover-incident-lower-reason"
                      rows={2}
                      maxLength={2000}
                      value={v.incidentLowerLevelReason}
                      onChange={(e) => set('incidentLowerLevelReason')(e.target.value)}
                      aria-invalid={!!errors.incidentLowerLevelReason || undefined}
                    />
                    <FieldDescription>Sự cố đồ gửi mặc định mức Trung bình; chọn Nhẹ cần ghi lý do.</FieldDescription>
                    {errors.incidentLowerLevelReason && <FieldError>{errors.incidentLowerLevelReason}</FieldError>}
                  </Field>
                )}
                <Field>
                  <FieldLabel htmlFor="handover-incident-description">Mô tả sự cố (trống thì dùng lý do)</FieldLabel>
                  <Textarea
                    id="handover-incident-description"
                    rows={2}
                    value={v.incidentDescription}
                    onChange={(e) => set('incidentDescription')(e.target.value)}
                  />
                </Field>
              </>
            )}
            {v.incident === 'LINK' && (
              <IncidentField
                id="handover-incident-id"
                residentId={belonging.residentId}
                value={v.incidentId}
                onChange={set('incidentId')}
                error={errors.incidentId}
              />
            )}
          </>
        )}
      </FieldGroup>
      <ProblemAlert problem={failure} />
      <Button type="submit" className="h-11 self-start" disabled={busy}>
        Lưu bàn giao
      </Button>
    </form>
  )
}

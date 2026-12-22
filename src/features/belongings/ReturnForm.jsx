import { useRef, useState } from 'react'
import { getBelongingsById, getResidentsByResidentIdBelongingsReturnDocument, postBelongingsReturns } from '@/api'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Field, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Textarea } from '@/components/ui/textarea'
import { Pager } from '@/common/Pager'
import { ProblemAlert } from '@/common/ProblemAlert'
import { usePaged } from '@/common/usePaged'
import { uploadFile } from '@/common/files'
import { problemOf } from '@/common/problem'
import { FilesField, MemberField, PdfButton, SelectField } from './BelongingFields'
import { activeOptions, confirmationFit, focusFirstError, pickLabel, statusLabel } from './belongingLabels'
import { useFamilyContacts } from './useFamilyContacts'
import { ReturnConfirmation } from './ReturnConfirmation'
import { useOpenConfirmations } from './useOpenConfirmations'
import { cn } from '@/lib/utils'

// Lệnh Trả một hoặc nhiều đồ cho cùng người nhận (013 T019, US3; FR-016 → FR-020, BR-M12-04; api-013 ReturnCommand).
// Mỗi đồ chọn mức tình trạng lúc trả, trả toàn bộ số đang giữ (demo 2026-11-25 bỏ ô số trả). Người nhận khác
// người có quyền nhận, và chính người cao tuổi nhận đồ loại cần đồng ý (FR-018, Q-253), phải có xác nhận người nhận khác
// Hiệu lực: Hành chính chọn trong danh sách hoặc lập ngay tại đây (ReturnConfirmation); Điều dưỡng không trả theo xác
// nhận (FR-016a). Bản ký của người nhận bắt buộc, trừ người cao tuổi không ký thì ghi lý do (FR-019). Lệnh bị chặn vì
// người nhận thì backend vẫn ghi lần chặn (FR-016): màn báo lý do, tải lại danh sách và giữ form để sửa. Demo 2026-11-25 (chủ dự án chốt): bỏ ô họ tên, loại và
// số giấy tờ; người thân chọn trong danh sách (họ tên lấy theo hồ sơ), người nhận khác lấy họ tên, giấy tờ từ xác nhận đã chọn.
// Q-503 (test luồng BF-14 2026-12-04): mỗi đồ ghi trạng thái, có "Chọn tất cả", mức tình trạng điền sẵn tình trạng hiện
// tại của đồ (người trả sửa nếu khác); in phiếu trả PDF cho các đồ đã chọn để người nhận ký rồi tải bản ký lên.
// Chủ dự án yêu cầu 2026-12-23: người nhận mặc định là Người thân, bỏ ô chọn người thân; tự lấy người có quyền nhận theo thứ
// tự người đại diện, liên hệ chính, người được phép đón. Không có ai hoặc không đọc được danh sách mới hiện ô nhập mã.

const RECIPIENTS = [
  { value: 'FAMILY_MEMBER', label: 'Người thân' },
  { value: 'RESIDENT', label: 'Người cao tuổi' },
  { value: 'OTHER_PERSON', label: 'Người khác (có xác nhận người nhận khác)' },
]
const BLOCK_CODES = ['RETURN_BLOCKED', 'INVALID_RECIPIENT_CONFIRMATION', 'NURSING_STAFF_VALUABLE_ITEM']
// Popup chia hai bước (đồ trả; người nhận, chữ ký) để không phải cuộn; đồ trả xếp hai cột, bốn đồ một trang
const PER_PAGE = 4

// Tên đồ đã ở đầu thẻ nên nhãn chỉ hiện phần chung; trình đọc màn hình vẫn nghe đủ tên đồ
function ItemLabel({ text, of }) {
  return (
    <span>
      {text}
      <span className="sr-only"> của {of}</span>
    </span>
  )
}

export function ReturnForm({
  residentId,
  residentName = '',
  role,
  belongings,
  levels,
  isValuable = () => false,
  requiresConsent = () => false,
  locationName,
  onConfirmationCreated,
  onDone,
  allowOtherRecipient = false,
}) {
  const [chosen, setChosen] = useState({})
  const [v, setV] = useState({
    type: 'FAMILY_MEMBER',
    familyMemberId: '',
    noSignatureReason: '',
    opinion: '',
  })
  const [confirmationId, setConfirmationId] = useState(null)
  const [creating, setCreating] = useState(false)
  const [now] = useState(() => new Date())
  const [signature, setSignature] = useState([])
  const [errors, setErrors] = useState({})
  const [failure, setFailure] = useState(null)
  const [blocked, setBlocked] = useState(false)
  const [busy, setBusy] = useState(false)
  const [step, setStep] = useState(1)
  const key = useRef(crypto.randomUUID())
  const form = useRef(null)
  const set = (name) => (value) => setV((s) => ({ ...s, [name]: value }))
  const setItem = (id, patch) => setChosen((c) => ({ ...c, [id]: { ...c[id], ...patch } }))
  const contacts = useFamilyContacts(residentId)
  const eligible = contacts.members.filter((m) => m.representative || m.pickupAllowed)
  const familyMember =
    eligible.find((m) => m.representative && m.primaryContact) ??
    eligible.find((m) => m.representative) ??
    eligible.find((m) => m.primaryContact) ??
    eligible[0]
  const familyMemberId = familyMember ? String(familyMember.id) : v.familyMemberId
  const familyLoading = v.type === 'FAMILY_MEMBER' && contacts.status === 'loading'
  // FR-020: tình trạng lúc tiếp nhận để so với lúc trả; không đọc được thì bỏ qua, lệnh trả vẫn làm được
  function toggle(id, on) {
    const b = belongings.find((x) => x.id === id)
    setItem(id, {
      on,
      ...(on && !chosen[id]?.levelId && b?.conditionLevelId != null && { levelId: String(b.conditionLevelId) }),
    })
    if (!on || chosen[id]?.intake !== undefined) return
    getBelongingsById({ path: { id } }).then(
      ({ data }) => setItem(id, { intake: data.handovers.find((h) => h.kind === 'INTAKE') ?? null }),
      () => setItem(id, { intake: null }),
    )
  }
  const intakeText = (h) =>
    h && [levels.find((l) => l.id === h.conditionLevelId)?.name, h.conditionDescription].filter(Boolean).join(', ')
  const selected = belongings.filter((b) => chosen[b.id]?.on)
  const levelOptions = activeOptions([...levels].sort((a, b) => a.order - b.order))

  // FR-016a: trả theo xác nhận người nhận khác và lập xác nhận chỉ do Hành chính
  const office = role === 'OFFICE_STAFF'
  const consentItems = v.type === 'RESIDENT' && selected.some(requiresConsent)
  const needsConfirmation = office && (v.type === 'OTHER_PERSON' || consentItems)
  const openConfirmations = useOpenConfirmations(residentId, needsConfirmation)
  // Không còn ô họ tên, giấy tờ: mỗi xác nhận khớp người theo chính họ tên, giấy tờ ghi trong nó
  const fitQuery = (c) => ({
    type: v.type,
    fullName: c.recipientName,
    documentType: '',
    documentNumber: c.recipientIdDocument,
    belongingIds: selected.map((b) => b.id),
    now,
  })
  const fits = openConfirmations.items.map((c) => ({ confirmation: c, ...confirmationFit(c, fitQuery(c)) }))
  const matches = fits.filter((f) => f.fits)
  // Xác nhận đã chọn chỉ còn giá trị khi vẫn khớp loại người nhận và đồ đang chọn (đổi thì tự bỏ chọn)
  const confirmation = needsConfirmation ? matches.find((m) => m.confirmation.id === confirmationId) : undefined
  const itemLabel = (id) => {
    const b = belongings.find((x) => x.id === id)
    return b ? pickLabel(b, locationName) : `mã ${id}`
  }
  const createInitial =
    v.type === 'RESIDENT'
      ? { name: residentName, document: '', isResident: true, belongingIds: selected.map((b) => b.id) }
      : { name: '', document: '', isResident: false, belongingIds: selected.map((b) => b.id) }
  const createHint = selected.length === 0 ? 'Chọn đồ trả trước khi lập xác nhận.' : null

  async function confirmationCreated(id) {
    setCreating(false)
    await openConfirmations.reload()
    if (id != null) setConfirmationId(id)
    onConfirmationCreated?.()
  }

  function validate() {
    const e = {}
    if (needsConfirmation && creating) e.confirmation = 'Lập xác nhận xong hoặc đóng phần lập trước khi lưu trả.'
    if (selected.length === 0) e.items = 'Chọn ít nhất một đồ để trả.'
    for (const b of selected) {
      if (!chosen[b.id].levelId) e[`level-${b.id}`] = 'Chọn mức tình trạng.'
      // FR-008: trả đồ có giá trị bắt buộc có ảnh tình trạng
      if (isValuable(b) && !chosen[b.id].photos?.length) e[`photo-${b.id}`] = 'Chọn ảnh tình trạng của đồ có giá trị.'
    }
    if (!v.type) e.type = 'Chọn người nhận.'
    if (v.type === 'FAMILY_MEMBER' && !/^[1-9]\d*$/.test(familyMemberId)) e.familyMemberId = 'Nhập mã người thân nhận.'
    if (v.type === 'OTHER_PERSON' && office && !creating && !confirmation)
      e.confirmation = 'Chọn xác nhận người nhận khác.'
    if (v.type === 'RESIDENT') {
      if (signature.length === 0 && !v.noSignatureReason.trim())
        e.signature = 'Chọn bản ký hoặc ghi lý do người cao tuổi không ký.'
    } else if (v.type && signature.length === 0) e.signature = 'Chọn bản ký của người nhận.'
    return e
  }

  // Danh sách đồ dài chia trang; đồ đã đánh dấu giữ qua các trang
  const paged = usePaged(belongings, PER_PAGE)

  async function submit(event) {
    event.preventDefault()
    const found = validate()
    setErrors(found)
    setFailure(null)
    setBlocked(false)
    if (Object.keys(found).length > 0) {
      // Lỗi nằm ở đồ của trang khác thì mở trang đó
      const wrong = belongings.findIndex((b) => found[`level-${b.id}`] || found[`photo-${b.id}`])
      if (wrong >= 0) paged.setPage(Math.floor(wrong / PER_PAGE))
      setStep(wrong >= 0 || found.items ? 1 : 2)
      focusFirstError(form.current)
      return
    }
    setBusy(true)
    try {
      const signatureFileId = signature.length > 0 ? await uploadFile(signature[0]) : undefined
      const photoIds = {}
      for (const b of selected) {
        photoIds[b.id] = []
        for (const file of chosen[b.id].photos ?? []) photoIds[b.id].push(await uploadFile(file))
      }
      const recipient = { type: v.type }
      if (v.type === 'FAMILY_MEMBER') {
        recipient.familyMemberId = Number(familyMemberId)
        if (familyMember) recipient.fullName = familyMember.fullName
      }
      if (v.type === 'OTHER_PERSON' && confirmation) {
        recipient.fullName = confirmation.confirmation.recipientName
        recipient.presentedIdDocument = { number: confirmation.confirmation.recipientIdDocument }
      }
      await postBelongingsReturns({
        headers: { 'Idempotency-Key': key.current },
        body: {
          items: selected.map((b) => ({
            belongingId: b.id,
            version: b.version,
            condition: { levelId: Number(chosen[b.id].levelId) },
            ...(photoIds[b.id].length > 0 && { photoFileIds: photoIds[b.id] }),
          })),
          recipient,
          ...(confirmation && { recipientConfirmationId: confirmation.confirmation.id }),
          ...(signatureFileId && { signatureFileId }),
          ...(!signatureFileId && v.noSignatureReason.trim() && { noSignatureReason: v.noSignatureReason.trim() }),
          ...(v.opinion.trim() && { conditionOpinion: v.opinion.trim() }),
        },
      })
      onDone('Đã trả đồ.')
    } catch (error) {
      const p = problemOf(error)
      setFailure(p)
      if (BLOCK_CODES.includes(p.errorCode)) {
        // Lần chặn đã được ghi: Idempotency-Key mới để lần gửi sau (đã sửa người nhận) là lệnh khác
        key.current = crypto.randomUUID()
        setBlocked(true)
        onDone(null)
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <form ref={form} className="flex flex-col gap-4" onSubmit={submit} noValidate>
      {/* Hai bước, cả hai luôn nằm trong form để giữ dữ liệu đã nhập (DESIGN.md 7.2 popup-two-pane) */}
      <FieldGroup className={cn('gap-3', step !== 1 && 'hidden')}>
        <fieldset className="flex min-w-0 flex-col gap-3">
          <legend className="type-label">Đồ trả</legend>
          {errors.items && <FieldError>{errors.items}</FieldError>}
          <div className="grid items-start gap-3 md:grid-cols-2">
            {paged.items.map((b) => (
              <div key={b.id} className="flex flex-col gap-2 rounded-lg border p-3">
                <label className="flex min-h-10 cursor-pointer items-center gap-2">
                  <Checkbox
                    checked={!!chosen[b.id]?.on}
                    onCheckedChange={(on) => toggle(b.id, on)}
                    aria-label={`Trả ${b.description}, mã ${b.id}`}
                  />
                  <span className="type-body-sm">
                    {pickLabel(b, locationName)}
                    <span className="block text-muted-foreground">{statusLabel(b.status)}</span>
                  </span>
                </label>
                {chosen[b.id]?.on && intakeText(chosen[b.id].intake) && (
                  <p className="type-body-sm text-muted-foreground">Lúc tiếp nhận: {intakeText(chosen[b.id].intake)}</p>
                )}
                {chosen[b.id]?.on && (
                  <div className="grid gap-3 sm:grid-cols-[2fr_3fr]">
                    <SelectField
                      id={`return-level-${b.id}`}
                      label={<ItemLabel text="Tình trạng lúc trả" of={b.description} />}
                      value={chosen[b.id].levelId ?? ''}
                      onChange={(levelId) => setItem(b.id, { levelId })}
                      options={levelOptions}
                      error={errors[`level-${b.id}`]}
                    />
                    <FilesField
                      id={`return-photos-${b.id}`}
                      label={<ItemLabel text="Ảnh tình trạng" of={b.description} />}
                      files={chosen[b.id].photos ?? []}
                      onChange={(photos) => setItem(b.id, { photos })}
                      multiple
                      error={errors[`photo-${b.id}`]}
                      hint={
                        isValuable(b)
                          ? 'Bắt buộc với đồ có giá trị. JPEG hoặc PNG, tối đa 10 MB mỗi ảnh.'
                          : 'Không bắt buộc. JPEG hoặc PNG, tối đa 10 MB mỗi ảnh.'
                      }
                    />
                  </div>
                )}
              </div>
            ))}
          </div>
        </fieldset>
        <div className="flex flex-wrap items-center justify-between gap-3">
          {belongings.length > 1 && (
            <Button
              type="button"
              variant="outline"
              className="h-11 self-start"
              onClick={() => belongings.forEach((b) => !chosen[b.id]?.on && toggle(b.id, true))}
            >
              Chọn tất cả
            </Button>
          )}
          <Button
            type="button"
            className="h-11"
            onClick={() => {
              if (selected.length === 0) setErrors((e) => ({ ...e, items: 'Chọn ít nhất một đồ để trả.' }))
              else setStep(2)
            }}
          >
            Tiếp: người nhận
          </Button>
          <Pager {...paged} label="Trang đồ trả" />
        </div>
      </FieldGroup>
      <FieldGroup className={cn('grid items-start gap-x-6 gap-y-4 md:grid-cols-2', step !== 2 && 'hidden')}>
        {/* Đang lập xác nhận ngay thì phần lập chiếm cả bề ngang */}
        <div className={cn('flex min-w-0 flex-col gap-4', creating && 'md:col-span-2')}>
          <SelectField
            id="return-recipient"
            label="Người nhận"
            value={v.type}
            onChange={set('type')}
            options={office && allowOtherRecipient ? RECIPIENTS : RECIPIENTS.filter((r) => r.value !== 'OTHER_PERSON')}
            error={errors.type}
          />
          {!office && consentItems && (
            <p className="type-body-sm text-warning-foreground">
              Đồ loại cần đồng ý (tiền mặt, trang sức) trả cho chính người cao tuổi phải có xác nhận người nhận khác,
              chỉ Hành chính trả.
            </p>
          )}
          {v.type === 'FAMILY_MEMBER' && !familyLoading && !familyMember && (
            <MemberField
              id="return-family"
              label="Người thân nhận"
              fallbackLabel="Mã người thân"
              contacts={contacts}
              filter={(m) => m.representative || m.pickupAllowed}
              value={v.familyMemberId}
              onChange={set('familyMemberId')}
              error={errors.familyMemberId}
            />
          )}
          {needsConfirmation && (
            <ReturnConfirmation
              list={openConfirmations}
              matches={matches}
              pending={fits.filter((f) => f.reason === 'pending')}
              chosenId={confirmation ? confirmationId : null}
              onChoose={setConfirmationId}
              itemLabel={itemLabel}
              createInitial={createInitial}
              createHint={createHint}
              creating={creating}
              onCreating={setCreating}
              onCreated={confirmationCreated}
              residentId={residentId}
              belongings={belongings}
              locationName={locationName}
              error={errors.confirmation}
            />
          )}
        </div>
        <div className={cn('flex min-w-0 flex-col gap-4', creating && 'hidden')}>
          <PdfButton
            label="In phiếu trả cho người nhận ký"
            fileName="phieu-tra-do-gui.pdf"
            disabled={selected.length === 0}
            load={() =>
              getResidentsByResidentIdBelongingsReturnDocument({
                path: { residentId },
                query: { belongingIds: selected.map((b) => b.id) },
                responseType: 'blob',
              })
            }
          />
          <FilesField
            id="return-signature"
            label="Phiếu trả có chữ ký người nhận"
            files={signature}
            onChange={setSignature}
            error={errors.signature}
            hint="PDF, JPEG hoặc PNG, tối đa 10 MB."
          />
          {v.type === 'RESIDENT' && (
            <Field>
              <FieldLabel htmlFor="return-no-signature">Lý do không ký</FieldLabel>
              <Textarea
                id="return-no-signature"
                rows={2}
                maxLength={2000}
                value={v.noSignatureReason}
                onChange={(e) => set('noSignatureReason')(e.target.value)}
              />
            </Field>
          )}
          <Field>
            <FieldLabel htmlFor="return-opinion">Ý kiến của người nhận về tình trạng (không bắt buộc)</FieldLabel>
            <Textarea
              id="return-opinion"
              rows={2}
              maxLength={2000}
              value={v.opinion}
              onChange={(e) => set('opinion')(e.target.value)}
            />
          </Field>
          <ProblemAlert problem={failure}>
            {blocked && <p>Lần chặn trả đã được ghi vào lịch sử của đồ.</p>}
          </ProblemAlert>
          <div className="flex flex-wrap gap-3">
            <Button type="button" variant="outline" className="h-11" onClick={() => setStep(1)}>
              Quay lại đồ trả
            </Button>
            <Button type="submit" className="h-11" disabled={busy || familyLoading}>
              Lưu trả đồ
            </Button>
          </div>
        </div>
      </FieldGroup>
    </form>
  )
}

import { useState } from 'react'
import {
  getResidentsByResidentIdFamilyRegistrationFormsDocument,
  postResidentsByResidentIdFamilyRegistrationForms,
} from '@/api'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Field, FieldError, FieldLabel } from '@/components/ui/field'
import { Sheet, SheetDescription, SheetTitle } from '@/components/ui/sheet'
import { PopupContent } from '@/common/PopupContent'
import { Pager } from '@/common/Pager'
import { usePaged } from '@/common/usePaged'
import { ProblemAlert } from '@/common/ProblemAlert'
import { uploadFile } from '@/common/files'
import { problemOf } from '@/common/problem'
import { CONFLICT_HINTS, RIGHT_LABELS, RIGHT_ORDER } from './relationshipLabels'
import { FileInput } from '@/common/FileInput'
import { PdfButton } from '@/features/belongings/BelongingFields'

// Ghi phiếu đăng ký người thân (012 T010, T013; FR-008, Q-126): người đại diện ký, bản scan bắt buộc; mỗi quyền đánh
// dấu thành một yêu cầu Hiệu lực ngay cách "bản ký". Chỉ chép đúng các quyền ghi trên phiếu giấy; không chọn sẵn ô nào.
// Được yêu cầu thay đổi dịch vụ tự theo vai trò người đại diện (FR-010) nên không có trên phiếu; nhận thông báo khẩn chỉ tự
// bật với người liên hệ chính (FR-009), người thân khác ghi được trên phiếu (FR-007, FR-008; test BF-12 2026-11-24).

// Test luồng BF-12 (2026-12-05, Q-504, FR-087): nút tải mẫu phiếu PDF để người đại diện đánh dấu, ký; quyền đã bật
// ghi "(đang bật)" và khóa ô (ghi lại không đổi gì); quyền xem sức khỏe ghi điều kiện có tác dụng (FR-011).

// Q-498 (2026-12-03, FR-010a): người đại diện tự có quyền xem chi phí nên phiếu không ghi quyền này cho họ.
const FORM_RIGHTS = RIGHT_ORDER.filter((r) => r !== 'REQUEST_SERVICES')
const rightsOnForm = (relationship) =>
  FORM_RIGHTS.filter(
    (r) =>
      !(relationship.primaryContact && r === 'RECEIVE_URGENT') && !(relationship.representative && r === 'VIEW_COSTS'),
  )

export function RegistrationFormSheet({ open, residentId, residentName, relationships, onClose, onDone }) {
  const [key] = useState(() => crypto.randomUUID())
  const representatives = relationships.filter((r) => r.representative)
  const [signer, setSigner] = useState(representatives.length === 1 ? String(representatives[0].familyMember.id) : '')
  const [scan, setScan] = useState(null)
  const [lines, setLines] = useState(new Set())
  const [submitted, setSubmitted] = useState(false)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState(null)

  // Mỗi trang ba người thân để phiếu vừa popup; quyền đã đánh dấu giữ qua các trang
  const paged = usePaged(relationships, 3)

  const toggle = (id) => (checked) =>
    setLines((current) => {
      const next = new Set(current)
      if (checked) next.add(id)
      else next.delete(id)
      return next
    })

  async function submit(event) {
    event.preventDefault()
    setSubmitted(true)
    if (!signer || !scan || lines.size === 0) return
    setBusy(true)
    try {
      const scanFileId = await uploadFile(scan)
      await postResidentsByResidentIdFamilyRegistrationForms({
        path: { residentId },
        headers: { 'Idempotency-Key': key },
        body: {
          representativeId: Number(signer),
          scanFileId,
          lines: [...lines].map((id) => {
            const [relationshipId, right] = id.split(':')
            return { relationshipId: Number(relationshipId), right }
          }),
        },
      })
      onDone('Đã ghi phiếu đăng ký người thân')
    } catch (error) {
      setFailure(problemOf(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Sheet open={open} onOpenChange={(next) => !next && onClose()}>
      <PopupContent size="lg">
        <SheetTitle className="type-title">Ghi phiếu đăng ký người thân</SheetTitle>
        <SheetDescription className="type-body-sm text-muted-foreground">
          Phiếu của {residentName} do người đại diện ký. Mỗi quyền đánh dấu có hiệu lực ngay theo bản ký.
        </SheetDescription>
        <form
          onSubmit={submit}
          noValidate
          className="mt-4 grid items-start gap-4 sm:grid-cols-3 [&>[role=alert]]:col-span-full"
        >
          <div className="sm:pt-6">
            <PdfButton
              label="Tải mẫu phiếu đăng ký để in"
              fileName="phieu-dang-ky-nguoi-than.pdf"
              load={() =>
                getResidentsByResidentIdFamilyRegistrationFormsDocument({ path: { residentId }, responseType: 'blob' })
              }
            />
          </div>
          <Field data-invalid={(submitted && !signer) || undefined}>
            <FieldLabel htmlFor="form-signer">Người đại diện ký phiếu</FieldLabel>
            <select
              id="form-signer"
              value={signer}
              onChange={(e) => setSigner(e.target.value)}
              aria-invalid={(submitted && !signer) || undefined}
              className="h-11 w-full rounded-md border border-input bg-transparent px-3"
            >
              <option value="">Chọn người đại diện</option>
              {representatives.map((r) => (
                <option key={r.id} value={r.familyMember.id}>
                  {r.familyMember.fullName}
                </option>
              ))}
            </select>
            {submitted && !signer && <FieldError>Chọn người đại diện đã ký phiếu</FieldError>}
          </Field>
          <Field data-invalid={(submitted && !scan) || undefined}>
            <FieldLabel htmlFor="form-scan">Bản scan phiếu</FieldLabel>
            <FileInput
              id="form-scan"
              accept="application/pdf,image/jpeg,image/png"
              aria-invalid={(submitted && !scan) || undefined}
              onChange={(e) => setScan(e.target.files?.[0] ?? null)}
            />
            {submitted && !scan && <FieldError>Chọn bản scan phiếu</FieldError>}
          </Field>

          {paged.items.map((r) => (
            <fieldset key={r.id} className="flex flex-col gap-2 rounded-lg border p-3">
              <legend className="type-label px-1">{r.familyMember.fullName}</legend>
              {rightsOnForm(r).map((right) => {
                const id = `${r.id}:${right}`
                const on = !!r.rights?.[right]?.enabled
                return (
                  <Field key={right} orientation="horizontal">
                    <Checkbox
                      id={`line-${id}`}
                      checked={on || lines.has(id)}
                      disabled={on}
                      onCheckedChange={toggle(id)}
                    />
                    <FieldLabel htmlFor={`line-${id}`} className="flex flex-col items-start gap-0.5">
                      <span>{on ? `${RIGHT_LABELS[right]} (đang bật)` : RIGHT_LABELS[right]}</span>
                      {right === 'VIEW_HEALTH' && !on && (
                        <span className="type-caption text-muted-foreground">
                          Chỉ có tác dụng khi bản đồng ý chia sẻ dữ liệu của người cao tuổi gồm người này
                        </span>
                      )}
                    </FieldLabel>
                  </Field>
                )
              })}
            </fieldset>
          ))}
          {paged.pages > 1 && (
            <div className="sm:col-span-full">
              <Pager {...paged} label="Trang người thân trên phiếu" />
            </div>
          )}
          {submitted && lines.size === 0 && (
            <p className="type-body-sm text-destructive sm:col-span-full">Đánh dấu ít nhất một quyền ghi trên phiếu</p>
          )}

          <ProblemAlert problem={failure}>
            {failure && CONFLICT_HINTS[failure.errorCode] && <p>{CONFLICT_HINTS[failure.errorCode]}</p>}
          </ProblemAlert>
          <Button type="submit" className="h-11 justify-self-start sm:col-span-full" disabled={busy}>
            Ghi phiếu
          </Button>
        </form>
      </PopupContent>
    </Sheet>
  )
}

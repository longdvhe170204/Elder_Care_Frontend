import { useEffect, useRef, useState } from 'react'
import {
  getResidentsByResidentIdRelationships,
  postApprovalRequestsByIdCancel,
  postApprovalRequestsByIdReject,
  postApprovalRequestsByIdReturnToDraft,
  postApprovalRequestsByIdSubmit,
  postResidencyChangeRequestsByIdAddendumSignature,
  postResidencyChangeRequestsByIdSigningAppointment,
} from '@/api'
import { Button } from '@/components/ui/button'
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { FileInput } from '@/common/FileInput'
import { ProblemAlert } from '@/common/ProblemAlert'
import { formatDate } from '@/common/dateTime'
import { uploadFile } from '@/common/files'
import { problemOf } from '@/common/problem'
import { SELECT, newKey } from './admissionLabels'
import {
  EVIDENCE_ACCEPT,
  EVIDENCE_TYPES,
  WARNING_LABELS,
  addendumNoText,
  isoDate,
} from './changeRequestRules'
import { ReasonField, SectionCard } from './FormParts'

// Form lệnh thay nội dung khung chi tiết yêu cầu, không mở hộp chồng lên khung (DESIGN.md mục 5, 6.58.0; D yêu cầu
// 2026-12-20). "Đóng" về lại chi tiết.
function ActionPanel({ title, titleAs: TitleTag = 'h2', description, children, footer, compact }) {
  return (
    <div data-compact={compact || undefined} className="flex h-full min-h-0 flex-1 flex-col overflow-clip [&_svg]:stroke-[2.5]">
      <div className="shrink-0 flex flex-col gap-1 border-b border-border/60 pb-3 pr-8">
        <TitleTag className="type-title font-bold text-foreground">{title}</TitleTag>
        {description && <p className="text-xs text-muted-foreground leading-relaxed">{description}</p>}
      </div>
      <div className="flex-1 min-h-0 overflow-y-auto py-3 pr-1">{children}</div>
      {footer && (
        <div className="shrink-0 flex items-center justify-end gap-2.5 border-t border-border/60 pt-3">{footer}</div>
      )}
    </div>
  )
}

// Lệnh trên yêu cầu thay đổi lưu trú theo BF-08 sửa đổi (004 FR-043d → FR-043h; Q-417 → Q-421): ghi nhận phụ lục đã
// ký, ý kiến người cao tuổi, trả về nháp, hủy, gửi duyệt kèm cảnh báo và lý do. Kiểm thật ở backend; lỗi 409 hiện mô tả
// của backend (ProblemAlert).

// Người đại diện hiện tại của người cao tuổi (api-012 quan hệ, representative và ACTIVE)
function useRepresentatives(residentId) {
  const [list, setList] = useState(null)
  useEffect(() => {
    let live = true
    if (!residentId) return
    getResidentsByResidentIdRelationships({ path: { residentId } })
      .then(({ data }) => {
        if (live)
          setList(
            (data ?? [])
              .filter((r) => r.representative && r.status !== 'ENDED')
              .map((r) => ({
                id: r.familyMember?.id,
                name: r.familyMember?.fullName ?? `Người thân mã ${r.familyMember?.id}`,
              })),
          )
      })
      .catch(() => live && setList([]))
    return () => {
      live = false
    }
  }, [residentId])
  return list
}

export function RepresentativeSelect({ id, residentId, value, onChange, error, label = 'Người đại diện' }) {
  const list = useRepresentatives(residentId)
  // Chỉ có một người đại diện thì chọn sẵn người đó; người dùng vẫn đổi được về trống
  const only = list?.length === 1 ? list[0].id : null
  const prefilled = useRef(false)
  useEffect(() => {
    if (only == null || prefilled.current) return
    prefilled.current = true
    if (value == null) onChange(only)
  }, [only, value, onChange])
  return (
    <Field data-invalid={!!error || undefined}>
      <FieldLabel htmlFor={id} className={"font-semibold text-foreground after:ml-1 after:text-destructive after:content-['*']"}>
        {label}
      </FieldLabel>
      <select
        id={id}
        className={SELECT}
        value={value ?? ''}
        onChange={(e) => onChange(e.target.value ? Number(e.target.value) : null)}
      >
        <option value="">
          {list === null ? 'Đang tải…' : list.length ? 'Chọn người đại diện' : 'Chưa có người đại diện'}
        </option>
        {(list ?? []).map((r) => (
          <option key={r.id} value={r.id}>
            {r.name}
          </option>
        ))}
      </select>
      {error && <FieldError>{error}</FieldError>}
    </Field>
  )
}

// Ghi nhận phụ lục đã ký (FR-043d, W2, W2a): ngày ký (không sau hôm nay), người đại diện ký, bản scan, ghi chú. Bỏ ô
// người ký phía viện (D chốt 2026-12-14). Ký muộn hơn ngày hiệu lực thì backend dời ngày; báo ngày mới sau khi lưu.
// [BF-08 B5] Khung "Ghi nhận phụ lục đã ký": tải scan → POST .../addendum-signature → BE recordSignature
export function SignatureSheet({ request, etag, onClose, onDone, titleAs }) {
  const [signedDate, setSignedDate] = useState(isoDate())
  const [signer, setSigner] = useState(null)
  const [file, setFile] = useState(null)
  const [note, setNote] = useState('')
  const [submitted, setSubmitted] = useState(false)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState(null)

  const errors = {
    signedDate: !signedDate ? 'Nhập ngày ký' : signedDate > isoDate() ? 'Ngày ký không được sau hôm nay' : null,
    signer: !signer && 'Chọn người đại diện đã ký',
    file: !file
      ? 'Đính kèm bản scan phụ lục đã ký'
      : !EVIDENCE_TYPES.includes(file.type) && 'Tệp phải là PDF, JPG hoặc PNG',
  }
  const shown = (k) => (submitted ? errors[k] || null : null)

  async function save() {
    setSubmitted(true)
    if (Object.values(errors).some(Boolean)) return
    setBusy(true)
    setFailure(null)
    try {
      const fileId = await uploadFile(file)
      const { data } = await postResidencyChangeRequestsByIdAddendumSignature({
        path: { id: request.approvalRequestId },
        headers: { ...newKey(), 'If-Match': etag },
        body: {
          signedDate,
          signedByFamilyMemberId: signer,
          fileId,
          ...(note.trim() ? { note: note.trim() } : {}),
        },
      })
      const before = request.addendum?.effectiveDate
      const after = data?.addendum?.effectiveDate
      onDone(
        after && before && after !== before
          ? `Đã ghi nhận phụ lục đã ký; ngày hiệu lực dời sang ${formatDate(after)}`
          : 'Đã ghi nhận phụ lục đã ký',
        request.approvalRequestId,
      )
    } catch (e) {
      setFailure(problemOf(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <ActionPanel
      titleAs={titleAs}
      title={`Ghi nhận ${addendumNoText(request.addendum?.addendumNo).toLowerCase()} đã ký`}
      onClose={onClose}
      footer={
        <>
          <Button variant="outline" className="h-10 px-4 font-semibold" onClick={onClose}>
            Đóng
          </Button>
          <Button className="h-10 px-5 font-bold" disabled={busy || !etag} onClick={save}>
            Lưu ghi nhận
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        {/* Lỗi hiện đầu form để thấy ngay khi lưu (kiểm thử BF-08 2026-12-14) */}
        <ProblemAlert problem={failure} />
        <SectionCard title="Thông tin ký kết">
          <FieldGroup>
            <Field data-invalid={!!shown('signedDate') || undefined}>
              <FieldLabel htmlFor="sign-date" className={"font-semibold text-foreground after:ml-1 after:text-destructive after:content-['*']"}>
                Ngày ký
              </FieldLabel>
              <Input
                id="sign-date"
                type="date"
                className="h-11"
                max={isoDate()}
                value={signedDate}
                onChange={(e) => setSignedDate(e.target.value)}
              />
              {shown('signedDate') && <FieldError>{shown('signedDate')}</FieldError>}
            </Field>
            <RepresentativeSelect
              id="sign-representative"
              residentId={request.residentId}
              value={signer}
              onChange={setSigner}
              error={shown('signer')}
              label="Người đại diện ký"
            />
          </FieldGroup>
        </SectionCard>
        <SectionCard title="Bản scan & Ghi chú">
          <FieldGroup>
            <Field data-invalid={!!shown('file') || undefined}>
              <FieldLabel htmlFor="sign-file" className={"font-semibold text-foreground after:ml-1 after:text-destructive after:content-['*']"}>
                Bản scan phụ lục đã ký
              </FieldLabel>
              <FileInput
                id="sign-file"
                accept={EVIDENCE_ACCEPT}
                onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              />
              <FieldDescription>PDF, JPG hoặc PNG, tối đa 10 MB.</FieldDescription>
              {shown('file') && <FieldError>{shown('file')}</FieldError>}
            </Field>
            <Field>
              <FieldLabel htmlFor="sign-note" className="font-semibold text-foreground">
                Ghi chú
              </FieldLabel>
              <Textarea id="sign-note" rows={2} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} />
            </Field>
          </FieldGroup>
        </SectionCard>
      </div>
    </ActionPanel>
  )
}

// Hẹn ngày ký phụ lục (FR-043m, Q-559): ngày không trước hôm nay, lý do; người đại diện được báo trên app. Đặt lại thì
// ghi đè ngày cũ và báo lại.
// [BF-08 B5] Khung "Hẹn ngày ký": POST .../signing-appointment → BE appointSigning
export function AppointmentSheet({ request, onClose, onDone, titleAs }) {
  const current = request.addendum?.signingAppointmentDate
  const [date, setDate] = useState(current ?? '')
  const [reason, setReason] = useState('')
  const [submitted, setSubmitted] = useState(false)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState(null)

  const errors = {
    date: !date ? 'Chọn ngày hẹn ký' : date < isoDate() ? 'Ngày hẹn không được trước hôm nay' : null,
    reason: !reason.trim() && 'Nhập lý do',
  }
  const shown = (k) => (submitted ? errors[k] || null : null)

  async function save() {
    setSubmitted(true)
    if (Object.values(errors).some(Boolean)) return
    setBusy(true)
    setFailure(null)
    try {
      await postResidencyChangeRequestsByIdSigningAppointment({
        path: { id: request.approvalRequestId },
        headers: newKey(),
        body: { date, reason: reason.trim() },
      })
      onDone(`Đã hẹn ngày ký ${formatDate(date)}, người đại diện được báo`, request.approvalRequestId)
    } catch (e) {
      setFailure(problemOf(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <ActionPanel
      titleAs={titleAs}
      title={`Hẹn ngày ký ${addendumNoText(request.addendum?.addendumNo).toLowerCase()}`}
      onClose={onClose}
      footer={
        <>
          <Button variant="outline" className="h-10 px-4 font-semibold" onClick={onClose}>
            Đóng
          </Button>
          <Button className="h-10 px-5 font-bold" disabled={busy} onClick={save}>
            Gửi hẹn cho người đại diện
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <ProblemAlert problem={failure} />
        <FieldGroup>
          <Field data-invalid={!!shown('date') || undefined}>
            <FieldLabel htmlFor="appointment-date" className={"font-semibold text-foreground after:ml-1 after:text-destructive after:content-['*']"}>
              Ngày hẹn ký
            </FieldLabel>
            <Input
              id="appointment-date"
              type="date"
              className="h-11"
              min={isoDate()}
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
            <FieldDescription>
              {current
                ? `Đang hẹn ngày ${formatDate(current)}; gửi ngày mới thì người đại diện được báo lại.`
                : 'Người đại diện nhận thông báo mời đến viện ký vào ngày này.'}
            </FieldDescription>
            {shown('date') && <FieldError>{shown('date')}</FieldError>}
          </Field>
          <ReasonField id="appointment-reason" value={reason} onChange={setReason} error={shown('reason')} required />
        </FieldGroup>
      </div>
    </ActionPanel>
  )
}

// Lệnh trên yêu cầu phê duyệt có ô lý do, ý kiến (Duyệt, Từ chối, Trả về nháp, Hủy): một khung chung. Duyệt, Từ chối
// ngay ở màn Điều chỉnh hợp đồng (D chốt 2026-12-20); ý kiến gửi ở trường comment; Duyệt bấm là xong, không qua khung này
const REASON_COMMANDS = {
  reject: {
    title: 'Từ chối yêu cầu',
    action: 'Từ chối',
    call: postApprovalRequestsByIdReject,
    done: 'Đã từ chối yêu cầu',
    field: 'comment',
    label: 'Ý kiến',
  },
  'return-to-draft': {
    title: 'Trả về nháp',
    action: 'Trả về nháp',
    call: postApprovalRequestsByIdReturnToDraft,
    done: 'Đã trả yêu cầu về Nháp',
  },
  cancel: {
    title: 'Hủy yêu cầu',
    action: 'Hủy yêu cầu',
    call: postApprovalRequestsByIdCancel,
    done: 'Đã hủy yêu cầu',
  },
}

export function ReasonCommandSheet({ command, request, etag, onClose, onDone, titleAs }) {
  const spec = REASON_COMMANDS[command]
  const [reason, setReason] = useState('')
  const [submitted, setSubmitted] = useState(false)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState(null)
  const label = spec.label ?? 'Lý do'
  const error = submitted && !spec.optional && !reason.trim() ? `Nhập ${label.toLowerCase()}` : null

  async function save() {
    setSubmitted(true)
    if (!spec.optional && !reason.trim()) return
    setBusy(true)
    setFailure(null)
    try {
      await spec.call({
        path: { id: request.approvalRequestId },
        headers: { 'If-Match': etag },
        body:
          spec.field === 'comment'
            ? reason.trim()
              ? { comment: reason.trim() }
              : {}
            : { reason: reason.trim() },
      })
      onDone(spec.done, request.approvalRequestId)
    } catch (e) {
      setFailure(problemOf(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <ActionPanel
      compact
      titleAs={titleAs}
      title={spec.title}
      description={spec.description}
      onClose={onClose}
      footer={
        <>
          <Button variant="outline" className="h-10 px-4 font-semibold" onClick={onClose}>
            Đóng
          </Button>
          <Button className="h-10 px-5 font-bold" disabled={busy || !etag} onClick={save}>
            {spec.action}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <FieldGroup>
          <ReasonField
            id={`reason-${command}`}
            label={label}
            value={reason}
            onChange={setReason}
            error={error}
            required={!spec.optional}
          />
        </FieldGroup>
        <ProblemAlert problem={failure} />
      </div>
    </ActionPanel>
  )
}

// Gửi duyệt (W11): cảnh báo không chặn hỏi xác nhận. D chốt 2026-12-18: bỏ ý kiến người cao tuổi khỏi BF-08 (thay
// Q-417), không còn bắt lý do khi người cao tuổi không đồng ý.
// [BF-08 B3] Khung xác nhận Gửi duyệt (khi có cảnh báo)
export function SubmitSheet({ request, etag, onClose, onDone, titleAs }) {
  const warnings = (request.warnings ?? []).map((w) => WARNING_LABELS[w] ?? w)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState(null)

  async function save() {
    setBusy(true)
    setFailure(null)
    try {
      await postApprovalRequestsByIdSubmit({
        path: { id: request.approvalRequestId },
        headers: { 'If-Match': etag },
        body: {},
      })
      onDone('Đã gửi Quản lý viện duyệt', request.approvalRequestId)
    } catch (e) {
      setFailure(problemOf(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <ActionPanel
      titleAs={titleAs}
      title="Gửi duyệt"
      onClose={onClose}
      footer={
        <>
          <Button variant="outline" className="h-10 px-4 font-semibold" onClick={onClose}>
            Đóng
          </Button>
          <Button className="h-10 px-5 font-bold" disabled={busy || !etag} onClick={save}>
            {warnings.length > 0 ? 'Vẫn gửi duyệt' : 'Gửi duyệt'}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        {warnings.length > 0 && (
          <SectionCard title="Cảnh báo trước khi gửi">
            <ul className="flex flex-col gap-1.5" aria-label="Cảnh báo">
              {warnings.map((w) => (
                <li key={w} className="type-body-sm text-destructive">{`${w}. Vẫn gửi duyệt được.`}</li>
              ))}
            </ul>
          </SectionCard>
        )}
        <ProblemAlert problem={failure} />
      </div>
    </ActionPanel>
  )
}

import { useEffect, useRef, useState } from 'react'
import { ChevronDown, ChevronRight, Plus } from 'lucide-react'
import {
  getResidencyChangeRequestsByIdResidentOpinions,
  getResidentsByResidentIdRelationships,
  postApprovalRequestsByIdCancel,
  postApprovalRequestsByIdReturnToDraft,
  postApprovalRequestsByIdSubmit,
  postResidencyChangeRequestsByIdAddendumSignature,
  postResidencyChangeRequestsByIdResidentOpinions,
} from '@/api'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { FileInput } from '@/common/FileInput'
import { ProblemAlert } from '@/common/ProblemAlert'
import { formatDate } from '@/common/dateTime'
import { openFile, uploadFile } from '@/common/files'
import { FilePick } from '../consents/ConsentRecordSheet'
import { problemOf } from '@/common/problem'
import { useHandoverStaff } from '@/common/useHandoverStaff'
import { SELECT, labelOf, newKey } from './admissionLabels'
import {
  EVIDENCE_ACCEPT,
  EVIDENCE_TYPES,
  OPINIONS,
  OPINION_SOURCES,
  WARNING_LABELS,
  addendumNoText,
  isoDate,
} from './changeRequestRules'
import { DialogShell, ReasonField, SectionCard } from './FormParts'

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
      <FieldLabel htmlFor={id} className="font-semibold text-foreground">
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

// Ghi nhận phụ lục đã ký (FR-043d, W2, W2a): ngày ký (không sau hôm nay), người đại diện ký, người ký phía viện (tùy chọn),
// bản scan, ghi chú. Ký muộn hơn ngày hiệu lực thì backend dời ngày; báo ngày mới sau khi lưu.
export function SignatureSheet({ request, etag, onClose, onDone }) {
  const [signedDate, setSignedDate] = useState(isoDate())
  const [signer, setSigner] = useState(null)
  const [staffId, setStaffId] = useState('')
  // "Tôi" và nhân viên đang làm việc người ghi xem được (góp ý test BF-12 2026-11-25: Hành chính không xem được hồ sơ
  // nhân viên nào nên trước đây danh sách rỗng)
  const staff = useHandoverStaff()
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
          ...(staffId ? { facilitySignatoryStaffId: Number(staffId) } : {}),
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
    <DialogShell
      title={`Ghi nhận ${addendumNoText(request.addendum?.addendumNo).toLowerCase()} đã ký`}
      description="Ngày hiệu lực thực tế là ngày muộn nhất trong ngày mong muốn, ngày duyệt và ngày ký; không tính lùi."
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
        <SectionCard title="Thông tin ký kết">
          <FieldGroup>
            <Field data-invalid={!!shown('signedDate') || undefined}>
              <FieldLabel htmlFor="sign-date" className="font-semibold text-foreground">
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
            <Field>
              <FieldLabel htmlFor="sign-staff" className="font-semibold text-foreground">
                Người ký phía viện
              </FieldLabel>
              <select id="sign-staff" className={SELECT} value={staffId} onChange={(e) => setStaffId(e.target.value)}>
                <option value="">{staff?.length === 0 ? 'Không có nhân viên để chọn' : 'Không ghi'}</option>
                {(staff ?? []).map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label ?? `Nhân viên mã ${s.id}`}
                  </option>
                ))}
              </select>
              <FieldDescription>
                Không bắt buộc. Chỉ hiện nhân viên bạn được xem hồ sơ; cần ghi người khác thì nhờ Quản lý viện ghi nhận.
              </FieldDescription>
            </Field>
          </FieldGroup>
        </SectionCard>
        <SectionCard title="Bản scan & Ghi chú">
          <FieldGroup>
            <Field data-invalid={!!shown('file') || undefined}>
              <FieldLabel htmlFor="sign-file" className="font-semibold text-foreground">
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
        <ProblemAlert problem={failure} />
      </div>
    </DialogShell>
  )
}

// Ý kiến người cao tuổi (FR-043h, W4, W4a): lịch sử, ghi thêm; ý kiến ghi trước khi nội dung đổi thì gắn nhãn
// Nhãn nguồn ý kiến ở danh sách đã ghi (ý kiến không sửa, xóa: DESIGN.md 2.2); nhãn ở form chọn nguồn là OPINION_SOURCES
const OPINION_SOURCE_BADGES = { RESIDENT: 'Theo lời người cao tuổi', STAFF_OBSERVATION: 'Nhân viên quan sát' }
const OPINION_TONES = {
  AGREE: 'bg-success/15 text-success-foreground border-success/30',
  DISAGREE: 'bg-destructive/15 text-destructive border-destructive/30',
  UNABLE_TO_EXPRESS: 'bg-warning/20 text-warning-foreground border-warning/40',
}

function OpinionCard({ item, current }) {
  const tone = current
    ? (OPINION_TONES[item.opinion] ?? 'bg-muted text-muted-foreground border-border')
    : 'bg-muted text-muted-foreground border-border'
  return (
    <div
      className={
        current
          ? 'flex flex-col gap-2 rounded-xl border border-border/80 border-l-4 border-l-primary bg-card p-3.5 shadow-2xs'
          : 'flex flex-col gap-1.5 rounded-lg border border-border/60 bg-muted/30 p-3'
      }
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${tone}`}>
            {current && <span className="size-1.5 rounded-full bg-current" aria-hidden />}
            {labelOf(OPINIONS, item.opinion)}
          </span>
          {current && (
            <Badge variant="secondary" className="text-xs font-semibold">
              Hiện hành
            </Badge>
          )}
        </div>
        <Badge variant="outline" className="text-xs font-medium text-muted-foreground">
          {OPINION_SOURCE_BADGES[item.source] ?? item.source}
        </Badge>
      </div>
      {item.note && (
        <p className="rounded-lg border-l-2 border-border bg-muted/40 px-2.5 py-1.5 type-body-sm text-foreground break-words">
          {item.note}
        </p>
      )}
      <span className="type-caption text-muted-foreground">
        {`Ghi ${item.recordedBy ? `bởi ${item.recordedBy}, ` : ''}${formatDate(item.recordedAt)}`}
      </span>
      {item.evidenceFileId && (
        <Button
          variant="link"
          className="h-auto self-start p-0 type-caption"
          onClick={() => openFile(item.evidenceFileId)}
        >
          Xem tệp bằng chứng
        </Button>
      )}
      {item.outdated && current && (
        <span className="type-caption font-semibold text-warning-foreground">
          Ghi trước khi nội dung thay đổi; nên ghi lại.
        </span>
      )}
    </div>
  )
}

// Mục 4 việc để sau BF-01 (Q-475 áp cho ý kiến ở yêu cầu điều chỉnh, như form Ý kiến vào ở): chọn Ý kiến mới hiện ô tệp;
// người cao tuổi tự nói Đồng ý, Không đồng ý thì bắt buộc tệp bản ký hoặc điểm chỉ; nhân viên ghi nhận hoặc Chưa nói được thì
// bắt buộc hoàn cảnh ghi nhận, người chứng kiến, tệp không bắt buộc. Lỗi 422 của backend hiện tại ô.
const OPINION_FIELD_ERRORS = { OPINION_EVIDENCE_REQUIRED: 'evidence', OPINION_NOTE_REQUIRED: 'note' }

export function ResidentOpinions({ request, canRecord, onChanged }) {
  const [items, setItems] = useState(null)
  const [opinion, setOpinion] = useState('')
  const [source, setSource] = useState('RESIDENT')
  const [note, setNote] = useState('')
  const [evidence, setEvidence] = useState(null)
  const [submitted, setSubmitted] = useState(false)
  const [serverErrors, setServerErrors] = useState({})
  const [adding, setAdding] = useState(false)
  const [historyOpen, setHistoryOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState(null)
  const selfStated = source === 'RESIDENT' && opinion !== 'UNABLE_TO_EXPRESS'
  const errors = {
    evidence: !!opinion && selfStated && !evidence && 'Chọn tệp bản ký hoặc điểm chỉ',
    note: !!opinion && !selfStated && !note.trim() && 'Ghi hoàn cảnh ghi nhận và người chứng kiến',
  }
  const shown = (key) => (submitted && errors[key]) || serverErrors[key] || null
  const open = request.status === 'DRAFT' || request.status === 'PENDING_APPROVAL'

  useEffect(() => {
    let live = true
    getResidencyChangeRequestsByIdResidentOpinions({ path: { id: request.approvalRequestId } })
      .then(({ data }) => live && setItems(data ?? []))
      .catch(() => live && setItems([]))
    return () => {
      live = false
    }
  }, [request.approvalRequestId])

  async function save() {
    if (!opinion) return
    setSubmitted(true)
    setServerErrors({})
    if (Object.values(errors).some(Boolean)) return
    setBusy(true)
    setFailure(null)
    try {
      const evidenceFileId = evidence ? await uploadFile(evidence) : null
      const { data } = await postResidencyChangeRequestsByIdResidentOpinions({
        path: { id: request.approvalRequestId },
        headers: newKey(),
        body: {
          opinion,
          source,
          ...(note.trim() ? { note: note.trim() } : {}),
          ...(evidenceFileId && { evidenceFileId }),
        },
      })
      setItems(data ?? [])
      setAdding(false)
      setOpinion('')
      setNote('')
      setEvidence(null)
      setSubmitted(false)
      onChanged?.()
    } catch (e) {
      const problem = problemOf(e)
      const field = OPINION_FIELD_ERRORS[problem.errorCode]
      if (field) setServerErrors({ [field]: problem.detail ?? errors[field] })
      else setFailure(problem)
    } finally {
      setBusy(false)
    }
  }

  const current = items?.[0]
  const history = items?.slice(1) ?? []

  return (
    <section className="flex flex-col gap-3 rounded-xl border border-border/80 bg-card p-4 shadow-2xs" aria-label="Ý kiến người cao tuổi">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h3 className="type-card-title font-bold text-foreground">Ý kiến người cao tuổi</h3>
          <span className="rounded-md bg-muted/60 px-2 py-0.5 text-xs font-semibold text-muted-foreground">
            {items?.length ? `${items.length} ghi nhận` : 'Chưa ghi'}
          </span>
        </div>
        {open && canRecord && !adding && (
          <Button
            variant="outline"
            size="sm"
            className="h-9 rounded-lg px-3 text-xs font-semibold border-border/80 shadow-2xs hover:bg-accent"
            onClick={() => setAdding(true)}
          >
            <Plus aria-hidden className="size-3.5" />
            Ghi ý kiến người cao tuổi
          </Button>
        )}
      </div>
      {items === null ? null : items.length === 0 ? (
        <p className="type-body-sm text-muted-foreground">Chưa ghi ý kiến của người cao tuổi.</p>
      ) : (
        <div className="flex flex-col gap-2.5">
          <OpinionCard item={current} current />
          {history.length > 0 && (
            <>
              <button
                type="button"
                aria-expanded={historyOpen}
                className="inline-flex items-center gap-1.5 self-start py-0.5 text-xs font-semibold text-primary hover:underline"
                onClick={() => setHistoryOpen((v) => !v)}
              >
                {historyOpen ? <ChevronDown aria-hidden className="size-3.5" /> : <ChevronRight aria-hidden className="size-3.5" />}
                {historyOpen ? `Ẩn lịch sử trước đó (${history.length})` : `Xem lịch sử trước đó (${history.length})`}
              </button>
              {historyOpen && (
                <ul className="flex flex-col gap-2">
                  {history.map((o) => (
                    <li key={o.id}>
                      <OpinionCard item={o} current={false} />
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </div>
      )}
      {adding && (
        <div className="flex flex-col gap-3 rounded-xl border border-border/80 bg-muted/40 p-4 shadow-2xs">
          <p className="type-label font-semibold text-foreground">Ghi nhận ý kiến mới</p>
          <Field>
            <FieldLabel htmlFor="opinion-select" className="font-semibold text-foreground">
              Ý kiến
            </FieldLabel>
            <div className="relative">
              <select
                id="opinion-select"
                aria-label="Ý kiến"
                className={SELECT}
                value={opinion}
                onChange={(e) => setOpinion(e.target.value)}
              >
                <option value="">-- Chọn ý kiến của người cao tuổi --</option>
                {OPINIONS.map(([code, text]) => (
                  <option key={code} value={code}>
                    {text}
                  </option>
                ))}
              </select>
            </div>
            <div className="sr-only">
              {OPINIONS.map(([code, text]) => (
                <button
                  key={code}
                  type="button"
                  aria-pressed={opinion === code}
                  onClick={() => setOpinion(code)}
                >
                  {text}
                </button>
              ))}
            </div>
          </Field>

          <Field>
            <FieldLabel htmlFor="source-select" className="font-semibold text-foreground">
              Nguồn
            </FieldLabel>
            <div className="relative">
              <select
                id="source-select"
                aria-label="Nguồn"
                className={SELECT}
                value={source}
                onChange={(e) => setSource(e.target.value)}
              >
                {OPINION_SOURCES.map(([code, text]) => (
                  <option key={code} value={code}>
                    {text}
                  </option>
                ))}
              </select>
            </div>
            <div className="sr-only">
              {OPINION_SOURCES.map(([code, text]) => (
                <button
                  key={code}
                  type="button"
                  aria-pressed={source === code}
                  onClick={() => setSource(code)}
                >
                  {text}
                </button>
              ))}
            </div>
          </Field>

          {opinion && (
            <FilePick
              id="change-opinion-evidence"
              label={selfStated ? 'Bản ký hoặc điểm chỉ của người cao tuổi' : 'Tệp bằng chứng'}
              file={evidence}
              onPick={(file) => {
                setEvidence(file)
                setServerErrors((e) => ({ ...e, evidence: undefined }))
              }}
              error={shown('evidence')}
              required={selfStated}
            />
          )}

          <Field data-invalid={!!shown('note') || undefined}>
            <FieldLabel htmlFor="opinion-note" className="font-semibold text-foreground">
              {opinion && !selfStated ? (
                <>
                  Hoàn cảnh ghi nhận, người chứng kiến <span aria-hidden="true" className="text-destructive">*</span>
                </>
              ) : (
                'Ghi chú (nếu có)'
              )}
            </FieldLabel>
            <Input
              id="opinion-note"
              type="text"
              placeholder="Nhập ghi chú ngắn..."
              maxLength={1000}
              value={note}
              onChange={(e) => {
                setNote(e.target.value)
                setServerErrors((current) => ({ ...current, note: undefined }))
              }}
              aria-invalid={!!shown('note') || undefined}
              className="h-10 bg-card border-border/80"
            />
            {shown('note') && <FieldError>{shown('note')}</FieldError>}
          </Field>
          <ProblemAlert problem={failure} />
          <div className="flex items-center justify-end gap-2 pt-1 border-t border-border/60">
            <Button variant="ghost" size="sm" className="h-9 px-3 text-xs" onClick={() => setAdding(false)}>
              Thôi
            </Button>
            <Button size="sm" className="h-9 px-4 text-xs font-bold shadow-xs" disabled={busy || !opinion} onClick={save}>
              Lưu ý kiến
            </Button>
          </div>
        </div>
      )}
    </section>
  )
}

// Lệnh cần lý do trên yêu cầu phê duyệt (Trả về nháp, Hủy, Gửi duyệt khi người cao tuổi không đồng ý): một khung chung
const REASON_COMMANDS = {
  'return-to-draft': {
    title: 'Trả về nháp',
    description: 'Yêu cầu về Nháp để người lập sửa; xác nhận người đại diện trước đó bị bỏ, phải xác nhận lại.',
    action: 'Trả về nháp',
    call: postApprovalRequestsByIdReturnToDraft,
    done: 'Đã trả yêu cầu về Nháp',
  },
  cancel: {
    title: 'Hủy yêu cầu',
    description: 'Hủy khi gia đình hoặc viện không còn muốn thay đổi. Phụ lục chưa áp dụng (nếu có) chuyển Đã hủy.',
    action: 'Hủy yêu cầu',
    call: postApprovalRequestsByIdCancel,
    done: 'Đã hủy yêu cầu',
  },
}

export function ReasonCommandSheet({ command, request, etag, onClose, onDone }) {
  const spec = REASON_COMMANDS[command]
  const [reason, setReason] = useState('')
  const [submitted, setSubmitted] = useState(false)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState(null)
  const error = submitted && !reason.trim() ? 'Nhập lý do' : null

  async function save() {
    setSubmitted(true)
    if (!reason.trim()) return
    setBusy(true)
    setFailure(null)
    try {
      await spec.call({
        path: { id: request.approvalRequestId },
        headers: { 'If-Match': etag },
        body: { reason: reason.trim() },
      })
      onDone(spec.done, request.approvalRequestId)
    } catch (e) {
      setFailure(problemOf(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <DialogShell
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
          <ReasonField id={`reason-${command}`} value={reason} onChange={setReason} error={error} />
        </FieldGroup>
        <ProblemAlert problem={failure} />
      </div>
    </DialogShell>
  )
}

// Gửi duyệt (FR-043h, W4, W11): cảnh báo không chặn (thiếu ý kiến, ý kiến cũ) hỏi xác nhận; người cao tuổi không đồng ý
// thì bắt nhập lý do.
export function SubmitSheet({ request, etag, onClose, onDone }) {
  const disagree = request.currentResidentOpinion?.opinion === 'DISAGREE'
  const warnings = (request.warnings ?? []).map((w) => WARNING_LABELS[w] ?? w)
  const [reason, setReason] = useState('')
  const [submitted, setSubmitted] = useState(false)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState(null)
  const error = submitted && disagree && !reason.trim() ? 'Người cao tuổi không đồng ý: nhập lý do vẫn gửi duyệt' : null

  async function save() {
    setSubmitted(true)
    if (disagree && !reason.trim()) return
    setBusy(true)
    setFailure(null)
    try {
      await postApprovalRequestsByIdSubmit({
        path: { id: request.approvalRequestId },
        headers: { 'If-Match': etag },
        body: reason.trim() ? { reason: reason.trim() } : {},
      })
      onDone('Đã gửi Quản lý viện duyệt', request.approvalRequestId)
    } catch (e) {
      setFailure(problemOf(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <DialogShell
      title="Gửi duyệt"
      description="Yêu cầu chuyển Chờ duyệt; nội dung bị khóa."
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
        {disagree && (
          <FieldGroup>
            <ReasonField
              id="submit-reason"
              label="Lý do vẫn gửi duyệt"
              value={reason}
              onChange={setReason}
              error={error}
            />
          </FieldGroup>
        )}
        <ProblemAlert problem={failure} />
      </div>
    </DialogShell>
  )
}

import { useCallback, useEffect, useState } from 'react'
import {
  ApiError,
  getApprovalRequestsById,
  getAuditLogsEntitiesByEntityTypeByEntityId,
  getResidencyChangeRequestsById,
  postApprovalRequestsByIdApprove,
  postApprovalRequestsByIdCancel,
  postApprovalRequestsByIdReject,
  postApprovalRequestsByIdReturnToDraft,
  postApprovalRequestsByIdSubmit,
} from '@/api'
import { ChevronDown } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field'
import { Skeleton } from '@/components/ui/skeleton'
import { Textarea } from '@/components/ui/textarea'
import { ProblemAlert } from '@/common/ProblemAlert'
import { StatusBadge } from '@/common/StatusBadge'
import { problemOf } from '@/common/problem'
import { formatDate, formatDateTime } from '@/common/dateTime'
import { ChangeContent } from '@/features/admissions/ChangeParts'
import { CARE_LEVELS, labelOf } from '@/features/admissions/admissionLabels'
import { careLevelOutcome } from '@/features/admissions/changeRequestRules'
import { DisposalContent } from '@/features/belongings/DisposalContent'
import {
  ACTION_LABELS,
  BALANCE_TRANSACTION_LABELS,
  actorLabel,
  amountText,
  statusLabel,
  typeLabel,
} from './approvalStatus'
import { useRequestSubject } from './requestSubject'

// Chi tiết một yêu cầu phê duyệt (000 T097; US5; FR-031 → FR-040). Nút theo `allowedCommands` backend trả;
// backend vẫn kiểm mọi lệnh. Ý kiến bắt buộc khi từ chối; tự duyệt thiếu ý kiến thì backend trả 422, báo tại ô.
// Sửa nội dung nháp (edit-content) chưa có trên màn: nội dung theo schema của module sở hữu loại yêu cầu.

const TEXT_MAX = 2000

// Từ chối, Trả về nháp mở hộp nhập ý kiến giữa màn (demo 2026-11-26, E); Hủy thì không đổi gì. Duyệt gửi ngay
// (kiểm thử BF-08 2026-12-18, D), chỉ mở hộp khi backend đòi ý kiến (tự duyệt, FR-035)
const CONFIRM_TITLES = {
  approve: 'Duyệt yêu cầu này?',
  reject: 'Từ chối yêu cầu này?',
  'return-to-draft': 'Trả yêu cầu này về nháp?',
}

function valueText(value) {
  if (value === null || value === undefined) return 'trống'
  if (typeof value === 'object') return JSON.stringify(value)
  return String(value)
}

// Yêu cầu điều chỉnh hợp đồng đọc thêm bản của api-004 (tên người ghi xác nhận, trạng thái phụ lục); không đọc được thì
// dùng nội dung thô của api-000 như trước
function useResidencyChange(request) {
  const [change, setChange] = useState(null)
  const residency = request?.type === 'M02.RESIDENCY_CHANGE'
  useEffect(() => {
    let live = true
    if (!residency) return
    getResidencyChangeRequestsById({ path: { id: request.id } })
      .then(({ data }) => live && setChange(data ?? null))
      .catch(() => live && setChange(null))
    return () => {
      live = false
    }
  }, [residency, request?.id, request?.status])
  return residency ? change : null
}

function EffectiveLine({ request, change }) {
  // Duyệt xong phụ lục còn chờ người đại diện ký thì chưa thể có hiệu lực (BF-08 bước 3a)
  if (request.status === 'APPROVED' && change?.addendum?.status === 'PENDING_SIGNATURE') {
    return (
      <p className="font-medium">
        {`Chờ ký phụ lục; dự kiến hiệu lực ngày ${formatDate(request.requestedEffectiveDate)}`}
      </p>
    )
  }
  if (request.status === 'APPLIED' && request.actualEffectiveDate) {
    return (
      <p className="font-medium">
        {`Áp dụng ngày ${formatDate(request.actualEffectiveDate)}${request.catchUpApplied ? ' (áp dụng bù)' : ''}`}
      </p>
    )
  }
  if (request.status === 'APPROVED') {
    return <p className="font-medium">{`Chờ hiệu lực ngày ${formatDate(request.requestedEffectiveDate)}`}</p>
  }
  return null
}

// Diễn biến thu gọn, bấm nút mới mở (D yêu cầu 2026-12-18)
function Timeline({ request }) {
  const [items, setItems] = useState(null)
  const [open, setOpen] = useState(false)

  useEffect(() => {
    let active = true
    getAuditLogsEntitiesByEntityTypeByEntityId({
      path: { entityType: 'M15.APPROVAL_REQUEST', entityId: String(request.id) },
    })
      .then(({ data }) => active && setItems(data.items))
      // Không có quyền xem nhật ký của yêu cầu (403) hoặc không tìm thấy: ẩn mục
      .catch(() => active && setItems(null))
    return () => {
      active = false
    }
  }, [request.id, request.version])

  if (!items || items.length === 0) return null
  return (
    <section className="flex flex-col gap-3 rounded-xl border border-border/80 bg-card p-4 shadow-2xs">
      <h3 className="type-card-title font-bold text-foreground">
        <button
          type="button"
          aria-expanded={open}
          className="flex min-h-11 w-full items-center justify-between gap-2 text-left"
          onClick={() => setOpen((v) => !v)}
        >
          {`Diễn biến (${items.length})`}
          <ChevronDown aria-hidden="true" className={`size-4 transition-transform ${open ? 'rotate-180' : ''}`} />
        </button>
      </h3>
      {open && (
        <ul aria-label="Diễn biến" className="flex flex-col gap-2 border-l-2 pl-3">
          {items.map((entry) => (
            <li key={entry.id} className="flex flex-col">
              <span className="font-semibold text-foreground">{ACTION_LABELS[entry.action] ?? entry.action}</span>
              <span className="type-caption text-muted-foreground tabular-nums">
                {formatDateTime(entry.occurredAt)}, {actorLabel(entry.actor)}
              </span>
              {entry.reason && <span className="type-caption text-foreground">{entry.reason}</span>}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

function BalanceTransactionContent({ content }) {
  const rows = [
    ['Loại giao dịch', BALANCE_TRANSACTION_LABELS[content.type] ?? content.type],
    ['Số tiền', amountText(content)],
    ['Mã giao dịch', content.transactionId],
  ].filter(([, value]) => value !== null && value !== undefined && value !== '')
  return (
    <section className="flex flex-col gap-2">
      <h3 className="type-caption text-muted-foreground">Nội dung</h3>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
        {rows.map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}

export function ApprovalRequestDetail({ id, onChanged, onNavigate, Title = 'h2', Description = 'p' }) {
  const [state, setState] = useState({ status: 'loading' })
  const [comment, setComment] = useState('')
  const [cancelling, setCancelling] = useState(false)
  const [cancelReason, setCancelReason] = useState('')
  const [errors, setErrors] = useState({})
  const [failure, setFailure] = useState(null)
  const [busy, setBusy] = useState(false)
  const [confirming, setConfirming] = useState(null)
  const subject = useRequestSubject(state.request?.content)
  const change = useResidencyChange(state.request)

  // Tải lại sau 409/412 giữ nguyên khung, không hiện trạng thái đang tải
  const load = useCallback(
    async (initial) => {
      if (initial) setState({ status: 'loading' })
      try {
        const { data, etag } = await getApprovalRequestsById({ path: { id } })
        setState({ status: 'ready', request: data, etag })
        if (!initial) onChanged(data)
      } catch (error) {
        setState({ status: 'error', problem: problemOf(error) })
      }
    },
    [id, onChanged],
  )

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- tải chi tiết (kèm ETag) khi mở khung
    load(true)
  }, [load])

  if (state.status === 'loading') {
    return (
      <div aria-busy="true" className="flex flex-col gap-2">
        <Title className="sr-only">Đang tải yêu cầu</Title>
        <Skeleton className="h-8" />
        <Skeleton className="h-24" />
      </div>
    )
  }
  if (state.status === 'error') {
    return (
      <div className="flex flex-col gap-2">
        <Title className="sr-only">Yêu cầu phê duyệt</Title>
        <ProblemAlert problem={state.problem} />
      </div>
    )
  }

  const { request, etag } = state
  const allowed = request.allowedCommands ?? []
  const canDecide = allowed.includes('approve') || allowed.includes('reject') || allowed.includes('return-to-draft')

  async function run(command, body, field) {
    setFailure(null)
    setErrors({})
    setBusy(true)
    try {
      const { data, etag: nextEtag } = await command({ path: { id }, headers: { 'If-Match': etag }, body })
      setState({ status: 'ready', request: data, etag: nextEtag })
      setComment('')
      setCancelReason('')
      setCancelling(false)
      setConfirming(null)
      onChanged(data)
    } catch (error) {
      const p = problemOf(error)
      if (error instanceof ApiError && error.status === 422 && field) {
        setErrors({ [field]: p.detail || p.title })
        if (command === postApprovalRequestsByIdApprove) setConfirming('approve')
      } else {
        setConfirming(null)
        setFailure(p)
        // Người khác đã xử lý (409 ALREADY_PROCESSED) hoặc đã đổi (412): tải lại để thấy trạng thái mới
        if (error instanceof ApiError && (error.status === 409 || error.status === 412)) load(false)
      }
    } finally {
      setBusy(false)
    }
  }

  // Bấm Từ chối, Trả về nháp: mở hộp nhập ý kiến (bắt buộc); Duyệt gửi ngay, tự duyệt thiếu ý kiến thì mở hộp kèm lỗi
  function ask(command) {
    setErrors({})
    setConfirming(command)
  }

  function confirmed() {
    const command = confirming
    if (command === 'reject' && !comment.trim()) {
      setErrors({ comment: 'Nhập ý kiến khi từ chối' })
      return
    }
    if (command === 'return-to-draft' && !comment.trim()) {
      setErrors({ comment: 'Nhập lý do trả về nháp' })
      return
    }
    if (command === 'approve') run(postApprovalRequestsByIdApprove, comment.trim() ? { comment } : {}, 'comment')
    else if (command === 'reject') run(postApprovalRequestsByIdReject, { comment }, 'comment')
    else if (command === 'return-to-draft') run(postApprovalRequestsByIdReturnToDraft, { reason: comment }, 'comment')
  }

  function cancel() {
    if (!cancelReason.trim()) {
      setErrors({ cancelReason: 'Nhập lý do hủy' })
      return
    }
    run(postApprovalRequestsByIdCancel, { reason: cancelReason }, 'cancelReason')
  }

  const content = Object.entries(request.content ?? {})
  const outcome = change ? careLevelOutcome(change, (code) => labelOf(CARE_LEVELS, code)) : null

  return (
    <div className="flex flex-col gap-4 type-body-sm">
      <div className="flex flex-col gap-1.5 border-b border-border/60 pb-3 pr-8">
        <div className="flex flex-wrap items-center gap-2.5">
          {/* Demo 2026-11-26 (E): tiêu đề là tên chức năng, mã yêu cầu ở dòng mô tả */}
          <Title className="type-title font-bold text-foreground">{typeLabel(request.type, request.content)}</Title>
          <StatusBadge status={statusLabel(request.status)} />
        </div>
        <Description className="type-body-sm tabular-nums text-muted-foreground">{request.displayCode}</Description>
        <EffectiveLine request={request} change={change} />
        {request.closingReason && <p className="text-foreground">{`Lý do đóng: ${request.closingReason}`}</p>}
      </div>

      <section className="flex flex-col gap-3 rounded-xl border border-border/80 bg-card p-4 shadow-2xs">
        <h3 className="type-card-title font-bold text-foreground">Thông tin chung</h3>
        <dl className="grid grid-cols-[minmax(140px,auto)_1fr] gap-x-4 gap-y-2">
          {subject?.residentName && (
            <>
              <dt className="font-semibold text-foreground">Người cao tuổi</dt>
              <dd className="text-foreground">{subject.residentName}</dd>
            </>
          )}
          {subject?.contractNumber && (
            <>
              <dt className="font-semibold text-foreground">Hợp đồng</dt>
              <dd className="tabular-nums text-foreground">{subject.contractNumber}</dd>
            </>
          )}
          <dt className="font-semibold text-foreground">Người yêu cầu</dt>
          <dd className="text-foreground">{actorLabel(request.requester)}</dd>
          <dt className="font-semibold text-foreground">Lập lúc</dt>
          <dd className="tabular-nums text-foreground">{formatDateTime(request.createdAt)}</dd>
          <dt className="font-semibold text-foreground">Hiệu lực đề nghị</dt>
          <dd className="tabular-nums text-foreground">{formatDate(request.requestedEffectiveDate)}</dd>
          <dt className="font-semibold text-foreground">Lý do</dt>
          <dd className="text-foreground break-words">{request.reason}</dd>
          {/* Q-565 (D yêu cầu 2026-12-20): Quản lý viện duyệt ở đây thấy ngay kết quả Bác sĩ đánh giá lại, không phải mở trang điều chỉnh */}
          {change?.assessedCareLevel && change.careLevelReview !== 'AWAITING_ASSESSMENT' && change.changeTypes?.includes('CARE_LEVEL') && (
            <>
              <dt className="font-semibold text-foreground">Đánh giá mức chăm sóc</dt>
              <dd className="flex flex-col gap-1 text-foreground">
                <span>{`Mức ${labelOf(CARE_LEVELS, change.assessedCareLevel.careLevel)} (ngày ${formatDate(change.assessedCareLevel.confirmedAt)})`}</span>
                {outcome && <strong className="font-semibold">{outcome.text}</strong>}
                {outcome?.note && <span>{outcome.note}</span>}
              </dd>
            </>
          )}
          {request.decidedAt && (
            <>
              <dt className="font-semibold text-foreground">Quyết định</dt>
              <dd className="text-foreground">
                {actorLabel(request.decidedBy)}, {formatDateTime(request.decidedAt)}
                {request.selfApproved && ' (tự duyệt)'}
              </dd>
            </>
          )}
          {request.decisionComment && (
            <>
              <dt className="font-semibold text-foreground">Ý kiến</dt>
              <dd className="text-foreground break-words">{request.decisionComment}</dd>
            </>
          )}
        </dl>
      </section>

      {request.type === 'M02.RESIDENCY_CHANGE' ? (
        <div className="flex flex-col gap-4">
          <ChangeContent
            content={{
              ...(change ?? request.content),
              residentId: subject?.residentId ?? change?.residentId ?? request.content?.residentId,
            }}
            compact
            boxed
          />
          {onNavigate && (
            <Button
              variant="outline"
              className="h-10 self-start rounded-lg font-semibold"
              onClick={() => onNavigate('residency-changes', { id: request.id })}
            >
              Xem chi tiết điều chỉnh hợp đồng
            </Button>
          )}
        </div>
      ) : request.type === 'M12.UNCLAIMED_BELONGING_DISPOSAL' ? (
        <DisposalContent content={request.content ?? {}} />
      ) : request.type === 'M11.BALANCE_TRANSACTION' ? (
        <BalanceTransactionContent content={request.content ?? {}} />
      ) : (
        content.length > 0 && (
          <section className="flex flex-col gap-3 rounded-xl border border-border/80 bg-card p-4 shadow-2xs">
            <h3 className="type-card-title font-bold text-foreground">Nội dung</h3>
            <ul className="flex flex-col gap-1.5">
              {content.map(([field, value]) => (
                <li key={field} className="break-words">
                  <span className="font-semibold text-foreground">{field}:</span>{' '}
                  <span className="text-foreground">{valueText(value)}</span>
                </li>
              ))}
            </ul>
          </section>
        )
      )}

      <ProblemAlert problem={failure} />

      {canDecide && (
        <section className="flex flex-col gap-3 rounded-xl border border-border/80 bg-card p-4 shadow-2xs">
          <div className="flex flex-wrap gap-2">
            {allowed.includes('approve') && (
              <Button
                className="h-10 px-5 font-semibold"
                disabled={busy}
                onClick={() => run(postApprovalRequestsByIdApprove, {}, 'comment')}
              >
                Duyệt
              </Button>
            )}
            {allowed.includes('reject') && (
              <Button
                variant="outline"
                className="h-10 px-4 font-semibold"
                disabled={busy}
                onClick={() => ask('reject')}
              >
                Từ chối
              </Button>
            )}
            {allowed.includes('return-to-draft') && (
              <Button
                variant="outline"
                className="h-10 px-4 font-semibold"
                disabled={busy}
                onClick={() => ask('return-to-draft')}
              >
                Trả về nháp
              </Button>
            )}
          </div>
        </section>
      )}

      {/* Ý kiến khi Từ chối, Trả về nháp (hoặc tự duyệt) nhập ngay trong khung, không mở hộp chồng lên (DESIGN.md mục 5,
          6.58.0; D kiểm thử 2026-12-20) */}
      {confirming !== null && (
        <section
          aria-label={CONFIRM_TITLES[confirming] ?? ''}
          className="flex flex-col gap-3 rounded-xl border border-border/80 bg-card p-4 shadow-2xs"
        >
          <h3 className="type-card-title font-bold text-foreground">{CONFIRM_TITLES[confirming] ?? ''}</h3>
          <Field data-invalid={!!errors.comment || undefined}>
            <FieldLabel htmlFor="approval-comment" className="font-semibold text-foreground">
              Ý kiến
            </FieldLabel>
            <Textarea
              id="approval-comment"
              autoFocus
              rows={3}
              maxLength={TEXT_MAX}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              aria-invalid={!!errors.comment || undefined}
            />
            {errors.comment ? (
              <FieldError>{errors.comment}</FieldError>
            ) : (
              <FieldDescription>
                {confirming === 'reject'
                  ? 'Bắt buộc khi từ chối.'
                  : confirming === 'return-to-draft'
                    ? 'Bắt buộc khi trả về nháp.'
                    : 'Không bắt buộc (bắt buộc khi duyệt yêu cầu do chính mình lập).'}
              </FieldDescription>
            )}
          </Field>
          <div className="flex justify-end gap-2">
            <Button variant="outline" className="h-10" onClick={() => setConfirming(null)}>
              Hủy
            </Button>
            <Button className="h-10" disabled={busy} onClick={confirmed}>
              Xác nhận
            </Button>
          </div>
        </section>
      )}

      {(allowed.includes('submit') || allowed.includes('cancel')) && (
        <div className="flex flex-wrap gap-2">
          {allowed.includes('submit') && (
            <Button className="h-11" disabled={busy} onClick={() => run(postApprovalRequestsByIdSubmit)}>
              Gửi duyệt
            </Button>
          )}
          {allowed.includes('cancel') && !cancelling && (
            <Button variant="outline" className="h-11" disabled={busy} onClick={() => setCancelling(true)}>
              Hủy yêu cầu
            </Button>
          )}
        </div>
      )}

      {cancelling && (
        <section className="flex flex-col gap-3 rounded-xl border p-3">
          <Field data-invalid={!!errors.cancelReason || undefined}>
            <FieldLabel htmlFor="approval-cancel-reason" className="font-semibold text-foreground">
              Lý do hủy
            </FieldLabel>
            <Textarea
              id="approval-cancel-reason"
              rows={3}
              maxLength={TEXT_MAX}
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              aria-invalid={!!errors.cancelReason || undefined}
            />
            {errors.cancelReason && <FieldError>{errors.cancelReason}</FieldError>}
          </Field>
          <div className="flex flex-wrap gap-2">
            <Button variant="destructive" className="h-11" disabled={busy} onClick={cancel}>
              Xác nhận hủy
            </Button>
            <Button variant="ghost" className="h-11" onClick={() => setCancelling(false)}>
              Không hủy
            </Button>
          </div>
        </section>
      )}

      <Timeline request={request} />
    </div>
  )
}

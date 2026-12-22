import { useEffect, useState } from 'react'
import { ArrowRight, ChevronDown, ChevronRight, FilePlus2, Search, X } from 'lucide-react'
import {
  getApprovalRequestsById,
  getBedAllocations,
  getBeds,
  getBedsById,
  getContracts,
  getContractsByIdContent,
  getRoomTypes,
  getRooms,
  getRoomsById,
  getResidents,
  getResidentsById,
  getResidentsByIdAssessments,
  getServices,
  postApprovalRequestsByIdApprove,
  postApprovalRequestsByIdSubmit,
  postResidencyChangeRequests,
  putResidencyChangeRequestsById,
} from '@/api'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { ProblemAlert } from '@/common/ProblemAlert'
import { StatusBadge } from '@/common/StatusBadge'
import { formatDate } from '@/common/dateTime'
import { openFile } from '@/common/files'
import { usePermissions } from '@/common/permissions/permissions'
import { problemOf } from '@/common/problem'
import {
  BILLING_PERIODS,
  CARE_LEVELS,
  CHANGE_TYPES,
  PERIODS_OF_RESIDENCE,
  RESIDENCE_TYPES,
  SELECT,
  changeValueText,
  costItemLabel,
  labelOf,
  money,
  newKey,
  REQUEST_STATUS,
  plain,
} from './admissionLabels'
import {
  WEEKDAYS,
  requiredCompanions,
  validateChange,
  ADDENDUM_STATUS,
  WARNING_LABELS,
  addendumNoText,
  assessedLevelFor,
  careLevelChoices,
  careLevelOutcome,
  keptCareLevel,
  careLevelReviewNote,
  changeSteps,
  withCompanions,
  serviceChoices,
  supplementLevelError,
  draftTodoOf,
} from './changeRequestRules'
import { CHANGE_TYPE_ICONS, CHANGE_TYPE_TONES } from './changeTypeIcons'

const vietnamToday = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date())
import { ChangeProgress } from './ChangeProgress'
import { DraftTodo } from './ChangeTodo'
import { Choices, DialogShell, InfoRows, ReasonField, SectionCard } from './FormParts'
import { AppointmentSheet, ReasonCommandSheet, SignatureSheet, SubmitSheet } from './ChangeActions'
import { useBedChangeNames } from './useBedChangeNames'
import { arrivalScheduleDiff } from './arrivalSchedule'
import { TimeField } from '@/common/TimeField'

// Yêu cầu thay đổi lưu trú (004 T047; US5, FR-037 → FR-047). Lập, sửa ở Nháp; gửi duyệt ở màn này hoặc màn Yêu cầu phê
// duyệt (api-000). Giá trị trước và ảnh hưởng chi phí do hệ thống điền (FR-038). Không còn bước xác nhận với người đại diện
// trước khi gửi duyệt (Q-557, D chốt 2026-12-18): gia đình đồng ý bằng việc ký phụ lục.

// Nội dung thay đổi (trước, sau theo loại) và ảnh hưởng chi phí; dùng ở màn này và màn Yêu cầu phê duyệt (nội dung yêu cầu
// phê duyệt loại M02.RESIDENCY_CHANGE cùng các trường changeTypes, previousValue, newValue, costImpact).
// Một loại thay đổi dạng thẻ: biểu tượng, tên loại, giá trị trước và giá trị sau (variant "cards" của ChangeContent)
// Lịch đến: từng thứ của lịch sau khi đổi, ghi chú thêm, bỏ, đổi giờ (chữ đi kèm, không chỉ dùng gạch ngang)
const SCHEDULE_NOTES = { added: 'thêm', removed: 'bỏ', changed: 'đổi giờ' }

function ScheduleDiff({ content }) {
  const rows = arrivalScheduleDiff(content.previousValue?.arrivalSchedule, content.newValue?.arrivalSchedule)
  if (rows.length === 0) return <p className="type-body-sm text-muted-foreground">Chưa có lịch</p>
  return (
    <ul className="flex flex-col gap-1 type-body-sm tabular-nums">
      {rows.map((r) => {
        const removed = r.status === 'removed'
        return (
          <li key={r.key} className="flex flex-wrap items-baseline justify-between gap-x-3">
            <span className={removed ? 'text-muted-foreground line-through' : 'font-medium text-foreground'}>
              {r.label}
            </span>
            <span>
              {r.status === 'changed' && (
                <>
                  <span className="text-muted-foreground line-through">{r.oldTime}</span>
                  {' → '}
                </>
              )}
              <span className={removed ? 'text-muted-foreground line-through' : 'text-foreground'}>{r.time}</span>
              {SCHEDULE_NOTES[r.status] && (
                <span className="text-muted-foreground">{` (${SCHEDULE_NOTES[r.status]})`}</span>
              )}
            </span>
          </li>
        )
      })}
    </ul>
  )
}

function ChangeRow({ type, content, names }) {
  const Icon = CHANGE_TYPE_ICONS[type]
  // Dịch vụ có thể dài (tên nhiều dịch vụ) nên xuống dòng thay vì cắt
  const fit = type === 'SERVICE' ? 'whitespace-normal' : 'truncate'
  if (type === 'ARRIVAL_SCHEDULE')
    return (
      <li className="flex flex-col gap-2.5 rounded-xl border border-border/80 bg-muted/40 p-3.5 transition-colors hover:border-primary/40 hover:bg-accent/30 shadow-2xs">
        <span className="flex items-center gap-2 type-label font-semibold text-foreground">
          {Icon && <Icon aria-hidden className={`size-4 shrink-0 ${CHANGE_TYPE_TONES[type]}`} />}
          {labelOf(CHANGE_TYPES, type)}
        </span>
        <span className="type-caption text-muted-foreground">Lịch đến cố định hằng tuần sau khi đổi</span>
        <ScheduleDiff content={content} />
      </li>
    )
  return (
    <li className="flex flex-col gap-2.5 rounded-xl border border-border/80 bg-muted/40 p-3.5 transition-colors hover:border-primary/40 hover:bg-accent/30 shadow-2xs">
      <div className="flex items-center justify-between">
        <span className="flex items-center gap-2 type-label font-semibold text-foreground">
          {Icon && <Icon aria-hidden className={`size-4 shrink-0 ${CHANGE_TYPE_TONES[type]}`} />}
          {labelOf(CHANGE_TYPES, type)}
        </span>
      </div>
      <div className="flex items-center justify-between gap-2 type-body-sm tabular-nums">
        <span className="sr-only">Trước:</span>
        <span
          className={`flex-1 rounded-md bg-card px-2.5 py-1.5 text-center text-muted-foreground ring-1 ring-border shadow-2xs font-medium ${fit}`}
        >
          {changeValueText(type, content.previousValue, names, content.newValue)}
        </span>
        <ArrowRight aria-hidden className="size-4 shrink-0 text-primary" />
        <span className="sr-only">Sau:</span>
        <span
          className={`flex-1 rounded-md bg-primary px-2.5 py-1.5 text-center font-semibold text-primary-foreground shadow-sm ${fit}`}
        >
          {changeValueText(type, content.newValue, names)}
        </span>
      </div>
    </li>
  )
}

// variant "cards": khung chi tiết của màn Yêu cầu điều chỉnh hợp đồng; mặc định giữ dạng chữ cho màn duyệt và bản in.
// compact: thu gọn danh sách dịch vụ/chi phí quá dài ở khung hẹp của Yêu cầu phê duyệt (người dùng bấm sang Điều chỉnh hợp đồng để xem đủ).
export function ChangeContent({
  content,
  headingClassName = 'type-card-title',
  variant = 'plain',
  compact = false,
  boxed = false,
}) {
  const cards = variant === 'cards'
  const wrapCards = cards || boxed
  // Đổi loại lưu trú giữ nguyên ngày kết thúc thì không hiện dòng ngày kết thúc (kiểm thử BF-08 2026-12-20)
  const types = (content.changeTypes ?? []).filter(
    (t) =>
      !(
        t === 'DURATION' &&
        content.changeTypes.includes('RESIDENCE_TYPE') &&
        content.previousValue?.endDate &&
        content.previousValue.endDate === content.newValue?.endDate
      ),
  )
  const needsNames =
    types.includes('BED') ||
    types.includes('SERVICE') ||
    (content.costImpact ?? []).some((c) => c?.item?.startsWith('SERVICE:'))
  const names = useBedChangeNames(needsNames ? [content.previousValue, content.newValue] : [], content.costImpact)
  const costs = content.costImpact ?? []
  const shownCosts = compact && costs.length > 3 ? costs.slice(0, 3) : costs
  const hiddenCostCount = costs.length - shownCosts.length
  const changesBody = (
    <ul className="flex flex-col gap-2">
      {types.map((type) => {
        if (cards) return <ChangeRow key={type} type={type} content={content} names={names} />
        const prevText = changeValueText(type, content.previousValue, names, content.newValue)
        const nextText =
          compact && type === 'SERVICE' && (content.newValue?.services?.length ?? 0) > 2
            ? `${content.newValue.services.length} dịch vụ (xem chi tiết ở Điều chỉnh hợp đồng)`
            : changeValueText(type, content.newValue, names)
        return (
          <li key={type} className="flex flex-col gap-0.5">
            <span className="type-body-sm font-semibold text-foreground">{labelOf(CHANGE_TYPES, type)}</span>
            <span className="type-caption text-muted-foreground">
              <strong className="font-semibold text-foreground">Trước:</strong> {prevText};{' '}
              <strong className="font-semibold text-foreground">sau:</strong> {nextText}
            </span>
          </li>
        )
      })}
    </ul>
  )
  const costBody = costs.length > 0 && (
    <ul className="flex flex-col gap-1.5">
      {shownCosts.map((c) =>
        cards ? (
          <li
            key={c.item}
            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border/80 bg-muted/30 p-3 shadow-2xs type-body-sm tabular-nums"
          >
            <span className="font-semibold text-foreground">{costItemLabel(c.item, names.services)}</span>
            <span className="flex items-center gap-2 whitespace-nowrap shrink-0">
              <span className="text-muted-foreground line-through">{money(c.previousUnitPrice)}</span>
              <ArrowRight aria-hidden className="size-4 text-primary shrink-0" />
              <span className="rounded-md bg-success/15 px-2 py-0.5 font-normal text-success-foreground border border-success/30">
                {money(c.newUnitPrice)}
              </span>
            </span>
          </li>
        ) : (
          <li key={c.item} className="type-body-sm tabular-nums text-foreground">
            <span className="font-semibold">{`${costItemLabel(c.item, names.services)}:`}</span>{' '}
            <span>{`${money(c.previousUnitPrice)} → ${money(c.newUnitPrice)}`}</span>
          </li>
        ),
      )}
      {hiddenCostCount > 0 && (
        <li className="type-caption text-muted-foreground">{`… và ${hiddenCostCount} khoản khác`}</li>
      )}
    </ul>
  )
  return (
    <>
      {wrapCards ? (
        <SectionCard title="Nội dung thay đổi">{changesBody}</SectionCard>
      ) : (
        <section className="flex flex-col gap-2">
          <h3 className={headingClassName}>Nội dung thay đổi</h3>
          {changesBody}
        </section>
      )}
      {costBody &&
        (wrapCards ? (
          <SectionCard title="Ảnh hưởng chi phí">{costBody}</SectionCard>
        ) : (
          <section className="flex flex-col gap-2">
            <h3 className={headingClassName}>Ảnh hưởng chi phí</h3>
            {costBody}
          </section>
        ))}
    </>
  )
}

// Q-565 (D yêu cầu 2026-12-20): người đại diện đồng ý theo mức Bác sĩ thì mức trong yêu cầu đổi, giường đã chọn theo mức
// đề nghị có thể không còn hợp; backend chặn lúc gửi duyệt (FR-018 a), báo trước để Hành chính chọn lại giường. Trả nhãn
// giường khi phòng không cho phép mức mới, ngược lại null
function useBedLevelMismatch(request) {
  const types = request?.changeTypes ?? []
  const level = types.includes('CARE_LEVEL') ? request?.newValue?.careLevel : keptCareLevel(request)
  const toDayCare = types.includes('RESIDENCE_TYPE') && request?.newValue?.residenceType === 'DAY_CARE'
  // Có giường mới thì kiểm giường đó; chỉ đổi mức thì kiểm phòng đang ở (Q-546: backend chặn khi gửi duyệt, báo trước ở đây)
  const bedId = types.includes('BED') ? request?.newValue?.newBedId : null
  const residentId = !bedId && !types.includes('BED') && !toDayCare ? request?.residentId : null
  const key = level && (bedId || residentId) ? `${bedId ?? 'r' + residentId}:${level}` : null
  const [found, setFound] = useState({ key: null, value: null })
  useEffect(() => {
    if (!key) return
    let live = true
    const location = bedId
      ? getBedsById({ path: { id: bedId } }).then(({ data }) => data?.location)
      : getBedAllocations({ query: { residentId, status: 'ACTIVE' } }).then(({ data }) => data?.[0]?.location)
    location
      .then((loc) => {
        if (!loc?.roomId) return
        return getRoomsById({ path: { id: loc.roomId } }).then(({ data: room }) => {
          // Phòng ghi mức theo mã của 003 (Thường xuyên là FREQUENT), hợp đồng ghi REGULAR
          const roomLevel = level === 'REGULAR' ? 'FREQUENT' : level
          const levels = room?.allowedCareLevels ?? []
          const fits = levels.length === 0 || levels.includes(roomLevel)
          const label = loc.label ?? (bedId ? `Giường mã ${bedId}` : 'hiện tại')
          if (live) setFound({ key, value: fits ? null : { label, level, current: !bedId } })
        })
      })
      .catch(() => {})
    return () => {
      live = false
    }
  }, [key, bedId, residentId, level])
  return found.key === key ? found.value : null
}

export function ChangeRequestView({
  request,
  etag,
  canUpdate,
  canConfirm,
  canApprove = false,
  residentName,
  contractNumber,
  Title = 'h2',
  Description = 'p',
  onEdit,
  onReload,
  onSubmitted,
  onPrint,
}) {
  // Khung lệnh đang mở: sign, submit, return-to-draft, cancel (BF-08 sửa đổi)
  const [action, setAction] = useState(null)

  // Lệnh duyệt viên được làm theo backend (api-000 allowedCommands): trả về nháp chỉ người duyệt được loại yêu cầu này,
  // hủy yêu cầu Đã duyệt chỉ người duyệt; quyền APPROVE của chức năng chưa đủ (Q-492: chỉ Quản lý viện duyệt).
  const decidable = canApprove && ['PENDING_APPROVAL', 'APPROVED'].includes(request.status)
  const commandsKey = `${request.approvalRequestId}:${request.status}:${etag}`
  const [fetched, setFetched] = useState({ key: null, commands: [] })
  const allowed = decidable && fetched.key === commandsKey ? fetched.commands : []
  useEffect(() => {
    let live = true
    if (!decidable) return
    getApprovalRequestsById({ path: { id: request.approvalRequestId } })
      .then(({ data }) => live && setFetched({ key: commandsKey, commands: data?.allowedCommands ?? [] }))
      .catch(() => {})
    return () => {
      live = false
    }
  }, [decidable, request.approvalRequestId, commandsKey])

  const draft = request.status === 'DRAFT'

  const addendum = request.addendum
  const pendingSignature = request.status === 'APPROVED' && addendum?.status === 'PENDING_SIGNATURE'
  // D chốt 2026-12-19: người đại diện gửi trên app thì phải hẹn ngày ký trước khi ghi nhận bản đã ký (backend 409 SIGNING_APPOINTMENT_REQUIRED)
  const needsAppointment = pendingSignature && !request.requestedAtFacility && !addendum?.signingAppointmentDate
  const open = draft || request.status === 'PENDING_APPROVAL'
  const warnings = (request.warnings ?? []).map((w) => WARNING_LABELS[w] ?? w)
  const closeAction = () => setAction(null)
  // Q-565: chỉ Bác sĩ ghi quyết định của người đại diện, lúc xác nhận đánh giá
  const reviewNote = careLevelReviewNote(request, (code) => labelOf(CARE_LEVELS, code))
  const outcome = careLevelOutcome(request, (code) => labelOf(CARE_LEVELS, code))
  const kept = draft ? keptCareLevel(request) : null
  const reviewBlocks = ['AWAITING_ASSESSMENT', 'AWAITING_FAMILY_DECISION'].includes(request.careLevelReview)
  const misfitBed = useBedLevelMismatch(draft && canUpdate && !reviewBlocks ? request : null)
  const [continuing, setContinuing] = useState(false)
  const [continueProblem, setContinueProblem] = useState(null)
  // Gửi duyệt: không có cảnh báo thì gửi ngay (không hỏi lại); có cảnh báo mới mở khung xác nhận để người dùng đọc
  // [BF-08 B3] Nút "Gửi duyệt": POST /approval-requests/{id}/submit → BE ApprovalRequestService.submit
  async function submitNow() {
    if (warnings.length > 0) {
      setAction('submit')
      return
    }
    setContinuing(true)
    setContinueProblem(null)
    try {
      await postApprovalRequestsByIdSubmit({
        path: { id: request.approvalRequestId },
        headers: { 'If-Match': etag },
        body: {},
      })
      onSubmitted?.('Đã gửi Quản lý viện duyệt', request.approvalRequestId)
    } catch (error) {
      setContinueProblem(problemOf(error))
    } finally {
      setContinuing(false)
    }
  }
  // Duyệt bấm là xong, không mở khung hỏi lại (D 2026-12-21)
  // [BF-08 B4] Nút "Duyệt": POST /approval-requests/{id}/approve → BE ApprovalRequestService.approve
  async function approveNow() {
    setContinuing(true)
    setContinueProblem(null)
    try {
      await postApprovalRequestsByIdApprove({
        path: { id: request.approvalRequestId },
        headers: { 'If-Match': etag },
        body: {},
      })
      onSubmitted?.('Đã duyệt yêu cầu', request.approvalRequestId)
    } catch (error) {
      setContinueProblem(problemOf(error))
    } finally {
      setContinuing(false)
    }
  }
  const actionDone = (message, id) => {
    setAction(null)
    // Người duyệt trả về nháp thì không xem được bản nháp nữa (404): đóng chi tiết, không mở lại
    onSubmitted?.(message, action === 'return-to-draft' && !canUpdate ? undefined : id)
  }

  // Form lệnh thay nội dung khung, không mở hộp chồng lên (DESIGN.md mục 5, 6.58.0)
  if (action === 'sign') return <SignatureSheet request={request} etag={etag} onClose={closeAction} onDone={actionDone} titleAs={Title} />
  if (action === 'appointment') return <AppointmentSheet request={request} onClose={closeAction} onDone={actionDone} titleAs={Title} />
  if (action === 'submit') return <SubmitSheet request={request} etag={etag} onClose={closeAction} onDone={actionDone} titleAs={Title} />
  if (['reject', 'return-to-draft', 'cancel'].includes(action))
    return <ReasonCommandSheet command={action} request={request} etag={etag} onClose={closeAction} onDone={actionDone} titleAs={Title} />

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col overflow-clip [&_svg]:stroke-[2.5]">
      {/* 1. HEADER (Cố định trên cùng) */}
      <div className="shrink-0 flex flex-col gap-1.5 border-b border-border/60 pb-3 pr-8">
        <div className="flex flex-wrap items-center gap-2.5">
          <Title className="type-title font-bold text-foreground">
            {residentName ?? `Yêu cầu mã ${request.approvalRequestId}`}
          </Title>
          <StatusBadge status={REQUEST_STATUS[request.status] ?? request.status} />
        </div>
        <Description className="sr-only">
          {`Chi tiết yêu cầu điều chỉnh hợp đồng mã ${request.approvalRequestId}`}
        </Description>
      </div>

      {/* 2. BODY (Khu vực cuộn độc lập) */}
      <div className="flex-1 min-h-0 overflow-y-auto py-4 pr-1 flex flex-col gap-4">
        <ChangeProgress progress={changeSteps(request)} />
        {/* Lý do trả về Nháp (FR-043e) hoặc ý kiến từ chối, kiểm thử 2026-12-20; đặt đầu để thấy ngay */}
        {(draft || request.status === 'REJECTED') && request.returnReason && (
          <Alert variant="attention" aria-label={draft ? 'Quản lý viện trả về' : 'Lý do từ chối'}>
            <AlertTitle>{draft ? 'Quản lý viện trả về' : 'Lý do từ chối'}</AlertTitle>
            <AlertDescription>{request.returnReason}</AlertDescription>
          </Alert>
        )}
        {kept && (
          <Alert variant="attention" aria-label="Giữ mức chăm sóc">
            <AlertTitle>{`Người đại diện giữ mức ${labelOf(CARE_LEVELS, kept)}, không đổi mức chăm sóc`}</AlertTitle>
            {request.changeTypes?.includes('BED') && (
              <AlertDescription>
                Giữ phòng hiện tại: bấm Điều chỉnh, <strong className="font-semibold text-warning-foreground">bỏ Loại phòng</strong>.
              </AlertDescription>
            )}
          </Alert>
        )}
        {misfitBed && (
          <Alert variant="attention" aria-label="Giường không hợp mức chăm sóc mới">
            <AlertTitle>{`${misfitBed.current ? 'Giường đang ở' : 'Giường'} ${misfitBed.label} không cho phép mức ${labelOf(CARE_LEVELS, misfitBed.level)}`}</AlertTitle>
            <AlertDescription>
              {misfitBed.current
                ? 'Bấm Điều chỉnh, chọn giường ở tầng có mức này trước khi gửi duyệt.'
                : 'Bấm Điều chỉnh để chọn giường khác trước khi gửi duyệt.'}
            </AlertDescription>
          </Alert>
        )}
        <SectionCard title="Thông tin chung">
          <InfoRows
            rows={[
              ['Mã yêu cầu', `#${request.approvalRequestId}`],
              ['Hợp đồng', contractNumber ?? `Mã ${request.contractId}`],
              ['Ngày hiệu lực mong muốn', formatDate(request.requestedEffectiveDate)],
              request.requestedBy && ['Người lập', request.requestedBy],
              request.assessedCareLevel &&
                request.careLevelReview !== 'AWAITING_ASSESSMENT' &&
                request.changeTypes?.includes('CARE_LEVEL') && [
                  'Đánh giá mức chăm sóc',
                  <span key="assessed" className="flex flex-col gap-1">
                    <span>{`Mức ${labelOf(CARE_LEVELS, request.assessedCareLevel.careLevel)} (ngày ${formatDate(request.assessedCareLevel.confirmedAt)})`}</span>
                    {outcome && <span>{outcome.text}</span>}
                    {outcome?.note && <span>{outcome.note}</span>}
                  </span>,
                ],
              ['Lý do', request.reason],
            ]}
          />
        </SectionCard>

        <ChangeContent content={request} variant="cards" />

        {draft && canUpdate && <DraftTodo request={request} etag={etag} onSaved={onSubmitted} />}

        {draft && canUpdate && !canConfirm && (
          <p className="type-caption text-muted-foreground leading-relaxed">
            Yêu cầu đã chuyển Hành chính: Hành chính hoàn thiện rồi gửi Quản lý viện duyệt.
          </p>
        )}

        {reviewNote && (
          <Alert variant={reviewNote.tone} aria-label={reviewNote.title}>
            <AlertTitle>{reviewNote.title}</AlertTitle>
            <AlertDescription>{reviewNote.text}</AlertDescription>
          </Alert>
        )}
        <ProblemAlert problem={continueProblem} />

        {warnings.length > 0 && (
          <Alert variant="attention" aria-label="Cảnh báo của yêu cầu">
            {warnings.map((w) => (
              <AlertDescription key={w}>{w}</AlertDescription>
            ))}
          </Alert>
        )}

        {addendum ? (
          <SectionCard
            title={addendumNoText(addendum.addendumNo)}
            action={<StatusBadge status={ADDENDUM_STATUS[addendum.status] ?? addendum.status} />}
            aria-label="Phụ lục hợp đồng"
          >
            {/* Kiểm thử 2026-12-20: bỏ khung giải thích lặp tiêu đề; chỉ nhắc khi phải hẹn ngày ký trước (nút ghi nhận bị khóa) */}
            {canUpdate && needsAppointment && (
              <Alert variant="attention">
                <AlertTitle>Hẹn ngày ký với người đại diện trước</AlertTitle>
              </Alert>
            )}
            <InfoRows
              rows={[
                ['Ngày hiệu lực', formatDate(addendum.effectiveDate)],
                pendingSignature &&
                  addendum.signingAppointmentDate && ['Ngày hẹn ký', formatDate(addendum.signingAppointmentDate)],
                addendum.signedDate && ['Ngày ký', formatDate(addendum.signedDate)],
              ]}
            />
            {addendum.signedFileId && (
              <Button
                variant="outline"
                className="h-10 self-start rounded-lg"
                onClick={() => openFile(addendum.signedFileId).catch(() => {})}
              >
                Xem bản đã ký
              </Button>
            )}
          </SectionCard>
        ) : (
          request.addendumId && (
            <SectionCard title="Phụ lục hợp đồng">
              <InfoRows rows={[['Mã phụ lục', `#${request.addendumId}`]]} />
            </SectionCard>
          )
        )}
      </div>

      {/* 3. FOOTER (Cố định ở đáy, không đè lên Body) */}
      <div
        role="group"
        aria-label="Lệnh của yêu cầu"
        className="shrink-0 border-t border-border bg-card pt-3 mt-auto flex flex-col gap-2"
      >
        {/* Hàng 1: Các nút tác vụ chính và phụ gọn gàng trên 1-2 hàng */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Q-554: chỉ Hành chính ghi nhận phụ lục đã ký, Quản lý viện chỉ xem */}
          {pendingSignature && canUpdate && canConfirm && (
            <Button
              className="h-10 flex-1 min-w-[150px] font-bold shadow-xs hover:shadow-sm transition-all"
              disabled={!etag || needsAppointment}
              title={needsAppointment ? 'Hẹn ngày ký với người đại diện trước' : undefined}
              onClick={() => setAction('sign')}
            >
              Ghi nhận phụ lục đã ký
            </Button>
          )}
          {/* Q-559: Hành chính hẹn ngày ký, người đại diện được báo trên app; Q-562: người nhà đến viện làm trực tiếp thì ký tại chỗ, không hẹn */}
          {pendingSignature && canUpdate && canConfirm && !request.requestedAtFacility && (
            <Button
              variant="outline"
              className="h-10 flex-1 min-w-[130px] font-semibold border-border/80 shadow-2xs hover:bg-accent"
              onClick={() => setAction('appointment')}
            >
              {addendum.signingAppointmentDate ? 'Đổi ngày hẹn ký' : 'Hẹn ngày ký'}
            </Button>
          )}
          {/* Bác sĩ không tự gửi duyệt: Hành chính hoàn thiện rồi gửi (BF-08 bước 1); chờ Bác sĩ thì ẩn nút */}
          {draft && canUpdate && canConfirm && !reviewBlocks && (
            <Button
              className="h-10 flex-1 min-w-[140px] font-bold shadow-xs hover:shadow-sm transition-all"
              disabled={!etag || continuing || !!misfitBed || (canUpdate && draftTodoOf(request).any)}
              onClick={submitNow}
            >
              Gửi duyệt
            </Button>
          )}
          {draft && canUpdate && (
            <Button
              variant="outline"
              className="h-10 flex-1 min-w-[130px] font-semibold border-border/80 shadow-2xs hover:bg-accent"
              onClick={() => onEdit(request)}
            >
              Điều chỉnh
            </Button>
          )}
          {/* Hành chính in phụ lục cho người đại diện ký; Quản lý viện không in (kiểm thử BF-08 2026-12-18) */}
          {addendum?.status === 'PENDING_SIGNATURE' && onPrint && canUpdate && (
            <Button
              variant="outline"
              className="h-10 flex-1 min-w-[110px] font-semibold border-border/80 shadow-2xs hover:bg-accent"
              onClick={() => onPrint(request)}
            >
              In phụ lục
            </Button>
          )}
          {request.status === 'PENDING_APPROVAL' && allowed.includes('approve') && (
            <Button className="h-10 flex-1 min-w-[110px] font-bold" disabled={!etag || continuing} onClick={approveNow}>
              Duyệt
            </Button>
          )}
          {request.status === 'PENDING_APPROVAL' && allowed.includes('reject') && (
            <Button
              variant="outline"
              className="h-10 flex-1 min-w-[110px] font-semibold border-border/80 shadow-2xs hover:bg-accent"
              disabled={!etag}
              onClick={() => setAction('reject')}
            >
              Từ chối
            </Button>
          )}
          {request.status === 'PENDING_APPROVAL' && allowed.includes('return-to-draft') && (
            <Button
              variant="outline"
              className="h-10 flex-1 min-w-[110px] font-semibold border-border/80 shadow-2xs hover:bg-accent"
              disabled={!etag}
              onClick={() => setAction('return-to-draft')}
            >
              Trả về nháp
            </Button>
          )}
        </div>

        {/* Hàng 2: Tiện ích & Hủy (Tải lại và Hủy) */}
        <div className="flex items-center justify-between border-t border-border/50 pt-2">
          <Button
            variant="ghost"
            size="sm"
            className="h-8 px-2.5 text-xs text-muted-foreground hover:text-foreground"
            onClick={onReload}
          >
            Tải lại
          </Button>
          {((open && canUpdate) || (request.status === 'APPROVED' && allowed.includes('cancel'))) && (
            <Button
              variant="ghost"
              size="sm"
              className="h-8 px-2.5 text-xs text-muted-foreground hover:bg-muted/60 hover:text-foreground font-medium"
              disabled={!etag}
              onClick={() => setAction('cancel')}
            >
              Hủy yêu cầu
            </Button>
          )}
        </div>
      </div>
    </div>
  )
}

const ARRIVAL_ROW = { dayOfWeek: 1, arrivalTime: '07:30', departureTime: '17:00' }

// Lý do loại kèm bắt buộc khi đổi loại lưu trú (FR-041), hiện cạnh ô đã khóa
const COMPANION_REASONS = {
  ARRIVAL_SCHEDULE: 'Bắt buộc khi đổi sang Bán trú',
  DURATION: 'Bắt buộc khi đổi sang Nội trú ngắn ngày',
  BED: 'Bắt buộc khi đổi từ Bán trú sang nội trú',
}

const REQUIRED = "font-semibold text-foreground after:ml-1 after:text-destructive after:content-['*']"
const LABEL = 'font-semibold text-foreground'

export function ChangeRequestSheet({ request, etag, onClose, onDone }) {
  const editing = !!request
  const [contracts, setContracts] = useState([])
  const [names, setNames] = useState({})
  // Giới tính người cao tuổi để lọc giường theo chính sách giới tính của phòng (D yêu cầu 2026-12-19)
  const [genders, setGenders] = useState({})
  const [catalog, setCatalog] = useState([])
  const [emptyBeds, setEmptyBeds] = useState(null)
  // Loại phòng của từng phòng (GET /rooms, /room-types): loại thay đổi "Loại phòng" (mã BED) chỉ dùng khi đổi sang loại
  // phòng khác (FR-043l, R22); null là chưa tải, {} là không đọc được (khi đó không lọc, backend vẫn kiểm)
  const [roomTypeOf, setRoomTypeOf] = useState(null)
  const [roomTypes, setRoomTypes] = useState([])
  // Q-548: người đại diện đề nghị đổi loại phòng chỉ chọn loại phòng mong muốn; Hành chính chọn sẵn loại đó rồi chọn giường
  const wishedRoomTypeId = request?.newValue?.preferredRoomTypeId ?? null
  const [newRoomTypeId, setNewRoomTypeId] = useState(wishedRoomTypeId)
  // Phụ lục 27: trong những người lập được yêu cầu, chỉ Bác sĩ không xem được hợp đồng; Bác sĩ chọn người cao tuổi và chỉ
  // lập yêu cầu đổi mức chăm sóc (FR-039). Hành chính xác nhận với người đại diện, kèm bằng chứng (2026-11-20)
  const { status: permissionStatus, can } = usePermissions()
  const seesContracts = can('ADMISSION_CONTRACT_DEPOSIT', 'VIEW')
  const [residents, setResidents] = useState([])
  const [residentId, setResidentId] = useState(request?.residentId ? String(request.residentId) : '')
  const [contractId, setContractId] = useState(request ? String(request.contractId) : '')
  const [contractSearch, setContractSearch] = useState('')
  const [residentSearch, setResidentSearch] = useState('')
  const [types, setTypes] = useState(request?.changeTypes ?? [])
  const [arrivalTimes, setArrivalTimes] = useState(null)
  const [value, setValue] = useState(request?.newValue ?? {})
  const [date, setDate] = useState(request?.requestedEffectiveDate ?? '')
  const [reason, setReason] = useState(request?.reason ?? '')
  const [submitted, setSubmitted] = useState(false)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState(null)
  const [serviceHintOpen, setServiceHintOpen] = useState(false)
  // Lần đánh giá gần nhất đã xác nhận: mức chăm sóc mới lấy từ đây, không chọn tay (FR-043j)
  const [assessment, setAssessment] = useState(null)
  // Người lập không được xem Đánh giá (Phụ lục 27, ví dụ Hành chính: 403) thì chọn mức tay, backend kiểm FR-043j khi lưu
  const [assessmentHidden, setAssessmentHidden] = useState(false)

  useEffect(() => {
    if (permissionStatus === 'loading') return
    if (!seesContracts) {
      getResidents({ query: { status: 'IN_RESIDENCE' } })
        .then(({ data }) => setResidents(data.items ?? data))
        .catch((e) => setFailure(problemOf(e)))
      return
    }
    getContracts({ query: { status: ['ACTIVE'] } })
      .then(({ data }) => {
        const active = data.filter((c) => c.status === 'ACTIVE')
        setContracts(active)
        for (const c of active)
          getResidentsById({ path: { id: c.residentId } })
            .then(({ data: r }) => {
              setNames((n) => ({ ...n, [c.residentId]: r.personalInfo?.fullName }))
              setGenders((g) => ({ ...g, [c.residentId]: r.personalInfo?.gender }))
            })
            .catch(() => {})
      })
      .catch((e) => setFailure(problemOf(e)))
    getServices({ query: {} })
      .then(({ data }) => setCatalog(data ?? []))
      .catch(() => {})
  }, [permissionStatus, seesContracts])

  const activeTypes = seesContracts ? types : ['CARE_LEVEL']
  const wantsBed = activeTypes.includes('BED')
  // D chốt 2026-12-18, Q-546: đổi mức cần biết mức được phép của phòng hiện tại (theo tầng, Q-480) nên cũng tải phòng, giường
  const wantsLevelRoom = seesContracts && activeTypes.includes('CARE_LEVEL')
  const needsRooms = wantsBed || wantsLevelRoom

  // Giường mới chọn trong các giường đang Trống (bảng giường api-003), lọc theo loại phòng mới; chỉ tải khi chọn loại
  // thay đổi Loại phòng
  useEffect(() => {
    if (!needsRooms || emptyBeds !== null) return
    // Giường Trống hôm nay nhưng đã có phân bổ tương lai (phụ lục đã duyệt chờ hiệu lực giữ giường) thì không cho chọn,
    // tránh tới lúc gửi duyệt mới bị chặn (kiểm thử 2026-12-20)
    getBeds({ query: { status: ['EMPTY'] } })
      .then(({ data }) => {
        setEmptyBeds(data.beds ?? [])
        getBedAllocations({ query: { status: 'FUTURE' } })
          .then(({ data: future }) => {
            const taken = new Set((future ?? []).map((a) => a.location?.bedId))
            if (taken.size) setEmptyBeds((beds) => beds.filter((b) => !taken.has(b.id)))
          })
          .catch(() => {})
      })
      .catch((e) => {
        setEmptyBeds([])
        setFailure(problemOf(e))
      })
    Promise.all([getRooms({ query: {} }), getRoomTypes({ query: {} })])
      .then(([rooms, types]) => {
        const names = Object.fromEntries((types.data ?? []).map((t) => [t.id, t.name]))
        setRoomTypes(types.data ?? [])
        setRoomTypeOf(
          Object.fromEntries(
            (rooms.data ?? []).map((r) => [
              r.id,
              {
                id: r.roomTypeId,
                name: names[r.roomTypeId],
                levels: r.allowedCareLevels,
                genderPolicy: r.genderPolicy,
              },
            ]),
          ),
        )
      })
      .catch(() => setRoomTypeOf({}))
  }, [needsRooms, emptyBeds])

  // Kiểm thử BF-08 (2026-12-14): danh sách trả bản gốc của hợp đồng; form phải theo nội dung đang hiệu lực hôm nay (đã
  // áp phụ lục: loại lưu trú, mức, dịch vụ, loại phòng, lịch đến), nếu không sẽ so và chặn sai
  const [currentContent, setCurrentContent] = useState(null)
  useEffect(() => {
    let live = true
    if (!seesContracts || !contractId) return
    getContractsByIdContent({ path: { id: Number(contractId) }, query: { date: vietnamToday() } })
      .then(({ data }) => live && setCurrentContent({ id: contractId, content: data?.content ?? null }))
      .catch(() => live && setCurrentContent({ id: contractId, content: null }))
    return () => {
      live = false
    }
  }, [seesContracts, contractId])
  const baseContract = contracts.find((c) => String(c.id) === contractId)
  const contract =
    baseContract && currentContent?.id === contractId && currentContent.content
      ? { ...baseContract, ...currentContent.content }
      : baseContract
  const filteredContracts = contracts.filter((c) => {
    if (String(c.id) === contractId) return true
    if (!contractSearch.trim()) return true
    const kw = plain(contractSearch.trim())
    const resName = names[c.residentId] ?? `Mã ${c.residentId}`
    return plain(resName).includes(kw) || plain(c.contractNumber).includes(kw)
  })
  const filteredResidents = residents.filter((r) => {
    if (String(r.id) === residentId) return true
    if (!residentSearch.trim()) return true
    const kw = plain(residentSearch.trim())
    const resName = r.personalInfo?.fullName ?? `Mã ${r.id}`
    return plain(resName).includes(kw)
  })
  // Phòng của phân bổ đang hiệu lực (api-003); không đọc được thì không kiểm ở web, backend vẫn kiểm lúc gửi duyệt
  const [currentRoom, setCurrentRoom] = useState(null)
  const levelResidentId = wantsLevelRoom ? contract?.residentId : null
  useEffect(() => {
    let live = true
    if (!levelResidentId) return
    getBedAllocations({ query: { residentId: levelResidentId, status: 'ACTIVE' } })
      .then(
        ({ data }) =>
          live && setCurrentRoom({ residentId: levelResidentId, roomId: data?.[0]?.location?.roomId ?? null }),
      )
      .catch(() => live && setCurrentRoom(null))
    return () => {
      live = false
    }
  }, [levelResidentId])
  const contractServiceIds = new Set((contract?.services ?? []).map((s) => s.serviceId))
  // Dấu thuộc gói theo hợp đồng hiện hành (R19): chỉ dòng có trong hợp đồng mang dấu thuộc gói
  const inPackageIds = new Set((contract?.services ?? []).filter((s) => s.inPackage).map((s) => s.serviceId))
  const subjectId = contract?.residentId ?? (residentId ? Number(residentId) : null)

  // Loại phòng (FR-043l, R22): chỉ các loại phòng khác loại phòng của hợp đồng và còn giường trống; chuyển sang giường cùng
  // loại phòng dùng Chuyển giường trực tiếp (7.4), không lập yêu cầu
  const knowsRoomTypes = !!roomTypeOf && Object.keys(roomTypeOf).length > 0
  const roomTypeOfBed = (bed) => roomTypeOf?.[bed?.location?.roomId]?.id ?? null
  const currentRoomTypeId = contract?.roomTypeId ?? null
  // Giá trị hiện hành sau các phụ lục (api-004 Contract.current*), hiện dưới từng ô giá trị mới (D yêu cầu 2026-12-18)
  const currentResidenceType = contract?.currentResidenceType ?? contract?.residenceType ?? null
  const currentCareLevel = contract?.currentCareLevel ?? contract?.careLevel ?? null
  const currentEndDate = contract?.currentEndDate ?? contract?.endDate ?? null
  const chosenRoomTypeId =
    newRoomTypeId ?? (value.newBedId ? roomTypeOfBed((emptyBeds ?? []).find((b) => b.id === value.newBedId)) : null)

  useEffect(() => {
    let live = true
    if (!subjectId) return
    getResidentsByIdAssessments({ path: { id: subjectId } })
      .then(({ data }) => {
        const confirmed = (data ?? [])
          .filter((a) => a.status === 'CONFIRMED' && a.confirmedAt)
          .sort((a, b) => (a.confirmedAt < b.confirmedAt ? 1 : -1))
        if (live) {
          setAssessment(confirmed[0] ?? null)
          setAssessmentHidden(false)
        }
      })
      .catch(() => {
        if (live) {
          setAssessment(null)
          setAssessmentHidden(true)
        }
      })
    return () => {
      live = false
    }
  }, [subjectId])

  const assessedLevel = assessedLevelFor(assessment, contract)
  const resultType = (activeTypes.includes('RESIDENCE_TYPE') && value.residenceType) || contract?.residenceType
  const dayCare = resultType === 'DAY_CARE'
  // Q-564: chọn mức nào cũng được (khác mức hợp đồng); tăng hay hạ đều chờ Bác sĩ đánh giá lại trước khi gửi duyệt.
  // Bán trú chỉ áp dụng mức Cơ bản (DayCareRule)
  const levelChoices = careLevelChoices(contract?.careLevel).filter((code) => !dayCare || code === 'BASIC')
  const careLevelBlocked =
    dayCare && contract?.careLevel === 'BASIC' ? 'Bán trú chỉ áp dụng mức chăm sóc cơ bản.' : null

  const set = (patch) => setValue((v) => ({ ...v, ...patch }))
  // Bỏ Loại lưu trú thì bỏ luôn loại kèm bắt buộc của nó (D yêu cầu 2026-12-18)
  const toggleType = (type) =>
    setTypes((t) =>
      t.includes(type)
        ? t.filter((x) => x !== type && !(type === 'RESIDENCE_TYPE' && companions.includes(x)))
        : [...t, type],
    )
  const pickedServices = value.services ?? []
  const lineOf = (id) => pickedServices.find((s) => s.serviceId === id)
  const toggleService = (id) =>
    set({
      services: lineOf(id)
        ? pickedServices.filter((s) => s.serviceId !== id)
        : [...pickedServices, { serviceId: id, action: contractServiceIds.has(id) ? 'REMOVE' : 'ADD' }],
    })
  // Lịch đến: tích thứ, một giờ đến, giờ về chung cho mọi ngày (D yêu cầu 2026-12-18); giờ mặc định theo lịch hiện tại
  // Đang bán trú thì bắt đầu từ lịch hiện tại, chỉ tích thêm hoặc bỏ ngày (D kiểm thử 2026-12-20: để trống thì thêm một
  // ngày thành bỏ hết ngày cũ)
  const schedule =
    value.arrivalSchedule ??
    (contract?.residenceType === 'DAY_CARE'
      ? (contract.arrivalSchedule ?? [])
          .filter((r) => r.dayOfWeek)
          .map(({ dayOfWeek, arrivalTime, departureTime }) => ({ dayOfWeek, arrivalTime, departureTime }))
      : [])
  const currentSlot = contract?.arrivalSchedule?.find((r) => r.dayOfWeek)
  const slot = arrivalTimes ?? {
    arrivalTime: schedule[0]?.arrivalTime ?? currentSlot?.arrivalTime ?? ARRIVAL_ROW.arrivalTime,
    departureTime: schedule[0]?.departureTime ?? currentSlot?.departureTime ?? ARRIVAL_ROW.departureTime,
  }
  const setSlot = (patch) => {
    const next = { ...slot, ...patch }
    setArrivalTimes(next)
    set({ arrivalSchedule: schedule.map((r) => ({ ...r, ...next })) })
  }
  const toggleDay = (d) =>
    set({
      arrivalSchedule: schedule.some((r) => r.dayOfWeek === d)
        ? schedule.filter((r) => r.dayOfWeek !== d)
        : [...schedule, { dayOfWeek: d, ...slot }].sort((a, b) => a.dayOfWeek - b.dayOfWeek),
    })

  // Mức chăm sóc mới luôn là mức theo đánh giá (FR-043j), không chọn tay
  const leveled =
    !assessmentHidden && levelChoices.length > 0 && !levelChoices.includes(value.careLevel)
      ? { ...value, careLevel: assessedLevel ?? levelChoices[0] }
      : value
  const effectiveValue = { ...leveled, arrivalSchedule: schedule }
  const today = vietnamToday()
  const changeErrors = validateChange({ types: activeTypes, value: effectiveValue, date, contract, today })
  // Lịch chỉ cho chọn từ hôm nay và không trước ngày bắt đầu hợp đồng
  const minDate = contract?.startDate && contract.startDate > today ? contract.startDate : today
  // Q-509: mức sau thay đổi; còn phụ phí chăm sóc mà mức không phải Đặc biệt thì báo ở Dịch vụ (hoặc Mức chăm sóc)
  const levelAfter = activeTypes.includes('CARE_LEVEL') ? effectiveValue.careLevel : contract?.careLevel
  // Theo cấu hình của viện (màn Loại phòng, Phòng): loại phòng phải phục vụ loại lưu trú sau thay đổi; phòng của giường phải
  // cho phép mức chăm sóc sau thay đổi. Backend vẫn kiểm lúc duyệt (003 FR-018)
  const typeAfter = (activeTypes.includes('RESIDENCE_TYPE') && value.residenceType) || contract?.residenceType
  const servesTypeAfter = (t) =>
    typeAfter === 'SHORT_TERM_RESIDENTIAL' ? t.servesShortTerm !== false : t.servesLongTerm !== false
  // Phòng ghi mức theo mã của 003 (Thường xuyên là FREQUENT), hợp đồng ghi REGULAR
  const roomLevelAfter = levelAfter === 'REGULAR' ? 'FREQUENT' : levelAfter
  const residentGender = genders[contract?.residentId]
  // D yêu cầu 2026-12-19: chỉ hiện giường hợp mức chăm sóc sau khi đổi và chính sách giới tính của phòng (FR-018 a, c)
  const bedFitsLevel = (bed) => {
    const room = roomTypeOf?.[bed?.location?.roomId]
    const levels = room?.levels
    const levelOk = !roomLevelAfter || !levels?.length || levels.includes(roomLevelAfter)
    const genderOk =
      !residentGender ||
      !room?.genderPolicy ||
      room.genderPolicy === 'UNRESTRICTED' ||
      room.genderPolicy === residentGender
    return levelOk && genderOk
  }
  // D chốt 2026-12-18, Q-546 (thay Q-19): đổi mức mà phòng hiện tại không cho phép mức mới thì phải kèm Loại phòng; được chọn giường
  // cùng loại phòng ở tầng có mức mới
  const currentRoomLevels =
    currentRoom && currentRoom.residentId === contract?.residentId ? roomTypeOf?.[currentRoom.roomId]?.levels : null
  const levelNeedsRoom =
    activeTypes.includes('CARE_LEVEL') &&
    typeAfter !== 'DAY_CARE' &&
    !!levelAfter &&
    !!currentRoomLevels?.length &&
    !currentRoomLevels.includes(roomLevelAfter)
  // Phòng hiện tại không hợp mức mới thì tự chọn Loại phòng (Q-546; D yêu cầu 2026-12-18), ô bị khóa
  if (levelNeedsRoom && !types.includes('BED')) setTypes([...types, 'BED'])
  const otherRoomTypes = roomTypes.filter(
    (t) =>
      (t.id !== currentRoomTypeId || levelNeedsRoom) &&
      servesTypeAfter(t) &&
      (emptyBeds ?? []).some((b) => roomTypeOfBed(b) === t.id && bedFitsLevel(b)),
  )
  const supplementError =
    (activeTypes.includes('SERVICE') || activeTypes.includes('CARE_LEVEL')) &&
    supplementLevelError(catalog, contract?.services, activeTypes.includes('SERVICE') ? pickedServices : [], levelAfter)
  const errors = {
    contract: seesContracts ? !contractId && 'Chọn hợp đồng' : !residentId && 'Chọn người cao tuổi',
    ...changeErrors,
    ...(supplementError &&
      (activeTypes.includes('SERVICE')
        ? { services: changeErrors.services || supplementError }
        : { careLevel: changeErrors.careLevel || supplementError })),
    types:
      changeErrors.types ||
      (levelNeedsRoom &&
        !activeTypes.includes('BED') &&
        'Phòng hiện tại không cho phép mức chăm sóc mới: chọn kèm Loại phòng và giường ở tầng có mức này'),
    newRoomTypeId: activeTypes.includes('BED') && knowsRoomTypes && !chosenRoomTypeId && 'Chọn loại phòng mới',
    reason: !reason.trim() && 'Nhập lý do',
  }
  const shown = (key) => (submitted ? errors[key] || null : null)
  const companions = activeTypes.includes('RESIDENCE_TYPE')
    ? requiredCompanions(contract?.residenceType, value.residenceType)
    : []
  // Sửa nháp: giường đã chọn có thể không còn Trống, vẫn hiện để không mất giá trị
  const candidateBeds = knowsRoomTypes
    ? (emptyBeds ?? []).filter((b) => chosenRoomTypeId && roomTypeOfBed(b) === chosenRoomTypeId && bedFitsLevel(b))
    : (emptyBeds ?? [])
  // Q-565 (D yêu cầu 2026-12-20): giường đã chọn còn Trống nhưng không hợp mức mới (mức đổi theo Bác sĩ) thì bỏ chọn, để
  // Hành chính chọn lại loại phòng, giường hợp mức
  const misfitBed =
    knowsRoomTypes &&
    activeTypes.includes('BED') &&
    (emptyBeds ?? []).some((b) => b.id === value.newBedId && !bedFitsLevel(b))
  if (misfitBed) set({ newBedId: undefined })
  const bedOptions =
    value.newBedId && emptyBeds && !emptyBeds.some((b) => b.id === value.newBedId)
      ? [{ id: value.newBedId, location: { label: `Giường mã ${value.newBedId} (không còn trống)` } }, ...candidateBeds]
      : candidateBeds

  // [BF-08 B2] Nút "Lưu yêu cầu": kiểm form → POST (lập) / PUT (sửa nháp) → BE ResidencyChangeService.create
  async function save() {
    setSubmitted(true)
    if (Object.values(errors).some(Boolean)) return
    setBusy(true)
    setFailure(null)
    // Chỉ gửi phần giá trị mới của các loại đã chọn
    const keep = {
      RESIDENCE_TYPE: ['residenceType', 'residencyFeeBillingPeriod'],
      CARE_LEVEL: ['careLevel'],
      DURATION: ['endDate'],
      BED: ['newBedId', 'preferredRoomTypeId'],
      SERVICE: ['services'],
      ARRIVAL_SCHEDULE: ['arrivalSchedule'],
    }
    const newValue = {}
    for (const type of activeTypes)
      for (const key of keep[type]) if (effectiveValue[key] !== undefined) newValue[key] = effectiveValue[key]
    const body = {
      ...(seesContracts ? { contractId: Number(contractId) } : { residentId: Number(residentId) }),
      changeTypes: activeTypes,
      newValue,
      requestedEffectiveDate: date,
      reason: reason.trim(),
    }
    try {
      if (editing) {
        await putResidencyChangeRequestsById({
          path: { id: request.approvalRequestId },
          headers: { ...newKey(), 'If-Match': etag },
          body,
        })
        onDone('Đã sửa yêu cầu nháp', request.approvalRequestId)
      } else {
        const { data } = await postResidencyChangeRequests({ headers: newKey(), body })
        onDone('Đã lập yêu cầu điều chỉnh hợp đồng ở Nháp', data.approvalRequestId)
      }
    } catch (e) {
      setFailure(problemOf(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <DialogShell
      icon={FilePlus2}
      maxWidth="sm:max-w-3xl"
      onClose={onClose}
      title={editing ? 'Sửa yêu cầu điều chỉnh hợp đồng' : 'Lập yêu cầu điều chỉnh hợp đồng'}
      footer={
        <>
          <Button variant="outline" className="h-10 px-5 font-semibold" onClick={onClose}>
            Hủy
          </Button>
          <Button
            className="h-10 px-6 font-bold shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md"
            disabled={busy || (editing && !etag)}
            onClick={save}
          >
            Lưu yêu cầu
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <SectionCard title="Đối tượng áp dụng" className="p-3">
          <FieldGroup className="gap-3">
            {!seesContracts && (
              <Field data-invalid={!!shown('contract') || undefined}>
                <FieldLabel htmlFor="change-resident" className={REQUIRED}>
                  Người cao tuổi
                </FieldLabel>
                {!editing && (
                  <div className="mb-2 flex items-center gap-2">
                    <div className="relative flex-1">
                      <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-slate-400" />
                      <Input
                        id="resident-search-query"
                        aria-label="Tìm kiếm người cao tuổi"
                        placeholder="Tìm theo họ tên người cao tuổi..."
                        className="h-10 rounded-xl pl-9 pr-8 text-xs bg-card"
                        value={residentSearch}
                        onChange={(e) => setResidentSearch(e.target.value)}
                      />
                      {residentSearch && (
                        <button
                          type="button"
                          aria-label="Xóa tìm kiếm"
                          onClick={() => setResidentSearch('')}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-muted-foreground hover:text-foreground"
                        >
                          <X className="size-3.5" />
                        </button>
                      )}
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      className="h-10 shrink-0 rounded-xl px-3.5 text-xs font-medium"
                      onClick={() => {
                        if (filteredResidents.length === 1) {
                          setResidentId(String(filteredResidents[0].id))
                        }
                      }}
                    >
                      Tìm
                    </Button>
                  </div>
                )}
                <select
                  id="change-resident"
                  className={SELECT}
                  value={residentId}
                  disabled={editing}
                  onChange={(e) => setResidentId(e.target.value)}
                >
                  <option value="">
                    {filteredResidents.length === 0
                      ? 'Không tìm thấy người cao tuổi'
                      : residentSearch
                        ? `Người cao tuổi phù hợp (${filteredResidents.length})`
                        : 'Người cao tuổi đang lưu trú'}
                  </option>
                  {filteredResidents.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.personalInfo?.fullName ?? `Mã ${r.id}`}
                    </option>
                  ))}
                </select>
                {shown('contract') && <FieldError>{shown('contract')}</FieldError>}
              </Field>
            )}
            {seesContracts && (
              <Field data-invalid={!!shown('contract') || undefined}>
                <FieldLabel htmlFor="change-contract" className={REQUIRED}>
                  Hợp đồng
                </FieldLabel>
                {!editing && (
                  <div className="mb-2 flex items-center gap-2">
                    <div className="relative flex-1">
                      <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-slate-400" />
                      <Input
                        id="contract-search-query"
                        aria-label="Tìm kiếm hợp đồng"
                        placeholder="Tìm theo họ tên hoặc số hợp đồng..."
                        className="h-10 rounded-xl pl-9 pr-8 text-xs bg-card"
                        value={contractSearch}
                        onChange={(e) => setContractSearch(e.target.value)}
                      />
                      {contractSearch && (
                        <button
                          type="button"
                          aria-label="Xóa tìm kiếm"
                          onClick={() => setContractSearch('')}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-muted-foreground hover:text-foreground"
                        >
                          <X className="size-3.5" />
                        </button>
                      )}
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      className="h-10 shrink-0 rounded-xl px-3.5 text-xs font-medium"
                      onClick={() => {
                        if (filteredContracts.length === 1) {
                          setContractId(String(filteredContracts[0].id))
                        }
                      }}
                    >
                      Tìm
                    </Button>
                  </div>
                )}
                <select
                  id="change-contract"
                  className={SELECT}
                  value={contractId}
                  disabled={editing}
                  onChange={(e) => setContractId(e.target.value)}
                >
                  <option value="">
                    {filteredContracts.length === 0
                      ? 'Không tìm thấy hợp đồng phù hợp'
                      : contractSearch
                        ? `Hợp đồng phù hợp (${filteredContracts.length})`
                        : 'Hợp đồng đang hiệu lực'}
                  </option>
                  {filteredContracts.map((c) => (
                    <option key={c.id} value={c.id}>
                      {`${names[c.residentId] ?? `Mã ${c.residentId}`}, ${c.contractNumber}`}
                    </option>
                  ))}
                </select>
                {shown('contract') && <FieldError>{shown('contract')}</FieldError>}
              </Field>
            )}
          </FieldGroup>
        </SectionCard>

        <SectionCard title="Nội dung điều chỉnh">
          <FieldGroup>
            {seesContracts && (
              <Field data-invalid={!!shown('types') || undefined}>
                <FieldLabel className={REQUIRED}>Loại thay đổi</FieldLabel>
                <div className="grid items-start gap-1 sm:grid-cols-2">
                  {CHANGE_TYPES.map(([code, text]) => {
                    // Loại không áp dụng thì ẩn, trừ loại đã lưu trong nháp để người dùng có thể bỏ chọn.
                    const unavailable =
                      (code === 'BED' && dayCare) || (code === 'ARRIVAL_SCHEDULE' && resultType && !dayCare)
                    if (unavailable && !types.includes(code)) return null
                    const careLevelReason = code === 'CARE_LEVEL' && !types.includes(code) ? careLevelBlocked : null
                    const requiredReason = companions.includes(code)
                      ? COMPANION_REASONS[code]
                      : code === 'BED' && levelNeedsRoom
                        ? 'Bắt buộc vì phòng hiện tại không cho phép mức mới'
                        : null
                    const locked = !!requiredReason && types.includes(code)
                    const Icon = CHANGE_TYPE_ICONS[code]
                    return (
                      <div key={code} className="flex flex-col">
                        <label className="flex items-center gap-3 rounded-lg px-3 py-2 type-body-sm has-[:checked]:bg-accent has-[:checked]:font-medium has-[:checked]:ring-1 has-[:checked]:ring-primary/50 transition-colors hover:bg-accent/50">
                          <input
                            type="checkbox"
                            className="size-4 accent-primary"
                            disabled={locked || !!careLevelReason}
                            checked={types.includes(code)}
                            onChange={() => toggleType(code)}
                          />
                          <Icon aria-hidden className={`size-4 ${CHANGE_TYPE_TONES[code]}`} />
                          {text}
                        </label>
                        {locked && <span className="type-caption text-muted-foreground">{requiredReason}</span>}
                        {careLevelReason && (
                          <span className="type-caption text-muted-foreground">{careLevelReason}</span>
                        )}
                      </div>
                    )
                  })}
                </div>
                {shown('types') && <FieldError>{shown('types')}</FieldError>}
              </Field>
            )}

            {activeTypes.includes('RESIDENCE_TYPE') && (
              <>
                <Choices
                  label="Loại lưu trú mới"
                  options={RESIDENCE_TYPES}
                  current={currentResidenceType}
                  value={value.residenceType ?? ''}
                  onChange={(v) => {
                    // Tự chọn loại kèm bắt buộc của loại lưu trú mới, bỏ loại kèm của lựa chọn trước (FR-041)
                    setTypes((t) => {
                      const next = withCompanions(t, contract?.residenceType, value.residenceType, v)
                      return v === 'DAY_CARE' &&
                        (contract?.careLevel === 'BASIC' || effectiveValue.careLevel !== 'BASIC')
                        ? next.filter((code) => code !== 'CARE_LEVEL')
                        : next
                    })
                    // Q-462: kỳ đã chọn không hợp loại mới thì bỏ, người dùng chọn lại (không tự chọn thay)
                    const keepPeriod = (PERIODS_OF_RESIDENCE[v] ?? []).includes(value.residencyFeeBillingPeriod)
                    set({
                      residenceType: v,
                      residencyFeeBillingPeriod: keepPeriod ? value.residencyFeeBillingPeriod : undefined,
                    })
                  }}
                  error={dayCare ? errors.residenceType : shown('residenceType')}
                />
                {value.residenceType && (
                  <>
                    <Choices
                      label="Kỳ tính phí lưu trú"
                      options={BILLING_PERIODS.filter(([p]) =>
                        (PERIODS_OF_RESIDENCE[value.residenceType] ?? []).includes(p),
                      )}
                      value={value.residencyFeeBillingPeriod ?? ''}
                      onChange={(v) => set({ residencyFeeBillingPeriod: v })}
                      error={shown('residencyFeeBillingPeriod')}
                    />
                    {contract?.residencyFeeBillingPeriod && (
                      <FieldDescription>
                        {`Hiện tại: ${labelOf(BILLING_PERIODS, contract.residencyFeeBillingPeriod)}. Không chọn thì giữ kỳ hiện tại nếu hợp loại mới.`}
                      </FieldDescription>
                    )}
                  </>
                )}
              </>
            )}
            {activeTypes.includes('CARE_LEVEL') && assessmentHidden && (
              <>
                <Choices
                  label="Mức chăm sóc mới"
                  options={dayCare ? CARE_LEVELS.filter(([code]) => code === 'BASIC') : CARE_LEVELS}
                  current={currentCareLevel}
                  value={value.careLevel ?? ''}
                  onChange={(v) => set({ careLevel: v })}
                  error={shown('careLevel')}
                />
              </>
            )}
            {activeTypes.includes('CARE_LEVEL') && !assessmentHidden && (
              <>
                <Choices
                  label="Mức chăm sóc mới"
                  options={CARE_LEVELS.filter(([code]) => code === currentCareLevel || levelChoices.includes(code))}
                  current={currentCareLevel}
                  value={effectiveValue.careLevel ?? ''}
                  onChange={(v) => set({ careLevel: v })}
                  error={shown('careLevel')}
                />
                {assessment && (
                  <FieldDescription>
                    {`Bác sĩ đánh giá gần nhất: ${labelOf(CARE_LEVELS, assessment.careLevel)}${assessment.confirmedBy ? ` (${assessment.confirmedBy}, ` : ' ('}ngày ${formatDate(assessment.confirmedAt)})`}
                  </FieldDescription>
                )}
              </>
            )}
            {activeTypes.includes('DURATION') && (
              <Field data-invalid={!!shown('endDate') || undefined}>
                <FieldLabel htmlFor="change-end" className={LABEL}>
                  Ngày kết thúc mới
                </FieldLabel>
                <Input
                  id="change-end"
                  type="date"
                  className="h-11"
                  min={date || undefined}
                  value={value.endDate ?? ''}
                  onChange={(e) => set({ endDate: e.target.value })}
                />
                {contract && (
                  <FieldDescription>
                    {currentEndDate ? `Hiện tại: ${formatDate(currentEndDate)}` : 'Hiện tại: không có ngày kết thúc'}
                  </FieldDescription>
                )}
                {shown('endDate') && <FieldError>{shown('endDate')}</FieldError>}
              </Field>
            )}
            {activeTypes.includes('BED') && knowsRoomTypes && (
              <Field data-invalid={!!shown('newRoomTypeId') || undefined}>
                <FieldLabel htmlFor="change-room-type" className={LABEL}>
                  Loại phòng mới
                </FieldLabel>
                <select
                  id="change-room-type"
                  className={SELECT}
                  value={chosenRoomTypeId ?? ''}
                  onChange={(e) => {
                    setNewRoomTypeId(e.target.value === '' ? null : Number(e.target.value))
                    set({ newBedId: undefined })
                  }}
                >
                  <option value="">
                    {otherRoomTypes.length
                      ? levelNeedsRoom
                        ? 'Chọn loại phòng có giường ở tầng đúng mức mới'
                        : 'Chọn loại phòng khác loại phòng hiện tại'
                      : 'Không có loại phòng khác còn giường trống'}
                  </option>
                  {otherRoomTypes.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.id === currentRoomTypeId ? `${t.name} (hiện tại)` : t.name}
                    </option>
                  ))}
                </select>
                {/* Loại phòng hiện tại có thể không nằm trong danh sách chọn nên vẫn ghi dưới ô (dữ liệu, không phải giải thích) */}
                {currentRoomTypeId && !otherRoomTypes.some((t) => t.id === currentRoomTypeId) && (
                  <FieldDescription>{`Hiện tại: ${roomTypes.find((t) => t.id === currentRoomTypeId)?.name ?? 'chưa có phòng'}`}</FieldDescription>
                )}
                {wishedRoomTypeId && roomTypes.some((t) => t.id === wishedRoomTypeId) && (
                  <FieldDescription>{`Người đại diện mong muốn: ${roomTypes.find((t) => t.id === wishedRoomTypeId).name}`}</FieldDescription>
                )}
                {shown('newRoomTypeId') && <FieldError>{shown('newRoomTypeId')}</FieldError>}
              </Field>
            )}
            {activeTypes.includes('BED') && (
              <Field data-invalid={!!shown('newBedId') || undefined}>
                <FieldLabel htmlFor="change-bed" className={LABEL}>
                  {knowsRoomTypes ? 'Giường trong loại phòng mới' : 'Giường mới'}
                </FieldLabel>
                <select
                  id="change-bed"
                  className={SELECT}
                  value={value.newBedId ?? ''}
                  onChange={(e) => set({ newBedId: e.target.value === '' ? undefined : Number(e.target.value) })}
                >
                  <option value="">
                    {emptyBeds === null
                      ? 'Đang tải…'
                      : knowsRoomTypes && !chosenRoomTypeId
                        ? 'Chọn loại phòng mới trước'
                        : bedOptions.length
                          ? 'Chọn giường đang trống'
                          : 'Không có giường trống'}
                  </option>
                  {bedOptions.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.location?.label ?? b.code}
                    </option>
                  ))}
                </select>
                {shown('newBedId') && <FieldError>{shown('newBedId')}</FieldError>}
              </Field>
            )}
            {activeTypes.includes('SERVICE') && (
              <Field data-invalid={!!shown('services') || undefined}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <FieldLabel className={LABEL}>Dịch vụ thêm hoặc bớt</FieldLabel>
                  <button
                    type="button"
                    aria-expanded={serviceHintOpen}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
                    onClick={() => setServiceHintOpen((v) => !v)}
                  >
                    {serviceHintOpen ? (
                      <ChevronDown aria-hidden className="size-3.5" />
                    ) : (
                      <ChevronRight aria-hidden className="size-3.5" />
                    )}
                    {serviceHintOpen ? 'Thu gọn' : 'Xem thêm'}
                  </button>
                </div>
                {serviceHintOpen && (
                  <ul className="flex flex-col gap-1.5 rounded-lg border border-border/60 bg-muted/40 p-3 type-caption text-muted-foreground">
                    <li>
                      <span className="font-semibold text-foreground">Dịch vụ được chọn:</span> Phụ phí chăm sóc, Phục
                      hồi chức năng, Hoạt động dài hạn, Đưa đi khám.
                    </li>
                    <li>
                      <span className="font-semibold text-foreground">Đổi ở mục khác:</span> Mức chăm sóc (đổi ở mục Mức
                      chăm sóc); Phí lưu trú (đổi ở mục Loại phòng).
                    </li>
                    <li>
                      <span className="font-semibold text-foreground">Không đăng ký tại đây:</span> Tã, bỉm, thuốc, suất
                      ăn.
                    </li>
                    <li>
                      <span className="font-semibold text-foreground">Phân loại gói:</span> Thuộc gói hay ngoài gói theo
                      hợp đồng hiện hành.
                    </li>
                  </ul>
                )}
                {(() => {
                  // FR-043k (Q-426): dòng đang có để bớt (trừ phí chăm sóc, phí lưu trú); chỉ 4 loại để thêm, nhóm theo loại
                  const { removable, addGroups } = serviceChoices(catalog, contract?.services, levelAfter)
                  const row = (s) => {
                    const line = lineOf(s.id)
                    const inContract = contractServiceIds.has(s.id)
                    return (
                      <div key={s.id} className="flex flex-wrap items-center gap-3">
                        <label className="flex items-center gap-2 type-body-sm">
                          <input type="checkbox" checked={!!line} onChange={() => toggleService(s.id)} />
                          {`${inContract ? 'Bớt' : 'Thêm'} ${s.name}`}
                        </label>
                        {line && inPackageIds.has(s.id) && (
                          <span className="type-caption text-muted-foreground">Thuộc gói</span>
                        )}
                      </div>
                    )
                  }
                  return (
                    <>
                      {removable.length > 0 && (
                        <div className="flex flex-col gap-1">
                          <span className="type-caption text-muted-foreground">Đang có trong hợp đồng</span>
                          {removable.map(row)}
                        </div>
                      )}
                      {addGroups.map((g) => (
                        <div key={g.type} className="flex flex-col gap-1">
                          <span className="type-caption text-muted-foreground">{g.label}</span>
                          {g.items.map(row)}
                        </div>
                      ))}
                    </>
                  )
                })()}
                {shown('services') && <FieldError>{shown('services')}</FieldError>}
              </Field>
            )}
            {activeTypes.includes('ARRIVAL_SCHEDULE') && (
              <Field data-invalid={!!shown('arrivalSchedule') || undefined}>
                <FieldLabel className={LABEL}>Lịch đến theo tuần</FieldLabel>
                {contract?.arrivalSchedule?.length > 0 && (
                  <FieldDescription>
                    {`Hiện tại: ${contract.arrivalSchedule
                      .map(
                        (r) =>
                          `${r.dayOfWeek ? labelOf(WEEKDAYS, r.dayOfWeek) : formatDate(r.date)} ${r.arrivalTime ?? ''}–${r.departureTime ?? ''}`,
                      )
                      .join('; ')}`}
                  </FieldDescription>
                )}
                <div role="group" aria-label="Ngày đến trong tuần" className="flex flex-wrap gap-2">
                  {WEEKDAYS.map(([d, text]) => {
                    const on = schedule.some((r) => r.dayOfWeek === d)
                    return (
                      <Button
                        key={d}
                        type="button"
                        variant={on ? 'default' : 'outline'}
                        aria-label={text}
                        aria-pressed={on}
                        className="h-11 min-w-12 px-3"
                        onClick={() => toggleDay(d)}
                      >
                        {d === 7 ? 'CN' : `T${d + 1}`}
                      </Button>
                    )
                  })}
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <label className="flex items-center gap-2 type-body-sm">
                    Giờ đến
                    <TimeField
                      aria-label="Giờ đến"
                      className="w-32"
                      value={slot.arrivalTime}
                      onChange={(v) => setSlot({ arrivalTime: v })}
                    />
                  </label>
                  <label className="flex items-center gap-2 type-body-sm">
                    Giờ về
                    <TimeField
                      aria-label="Giờ về"
                      className="w-32"
                      value={slot.departureTime}
                      onChange={(v) => setSlot({ departureTime: v })}
                    />
                  </label>
                </div>
                {shown('arrivalSchedule') && <FieldError>{shown('arrivalSchedule')}</FieldError>}
              </Field>
            )}
          </FieldGroup>
        </SectionCard>

        <SectionCard title="Thời gian & Lý do" className="gap-2 p-3">
          <FieldGroup className="gap-3">
            <Field data-invalid={!!shown('date') || undefined}>
              <FieldLabel htmlFor="change-date" className={REQUIRED}>
                Ngày hiệu lực mong muốn
              </FieldLabel>
              <Input
                id="change-date"
                type="date"
                className="h-11"
                min={minDate}
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
              {shown('date') && <FieldError>{shown('date')}</FieldError>}
            </Field>
            <ReasonField
              id="change-reason"
              rows={2}
              value={reason}
              onChange={setReason}
              error={shown('reason')}
              showCount
              required
            />
          </FieldGroup>
        </SectionCard>
        <div className="col-span-full">
          <ProblemAlert problem={failure} />
        </div>
      </div>
    </DialogShell>
  )
}

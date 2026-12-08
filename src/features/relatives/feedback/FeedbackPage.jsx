import { useCallback, useEffect, useRef, useState } from 'react'
import {
  getFeedback,
  getFeedbackById,
  getFeedbackByIdAssignableStaff,
  getResidentsById,
  postFeedbackByIdByCommand,
} from '@/api'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Field, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Textarea } from '@/components/ui/textarea'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { DetailLayout } from '@/common/DetailLayout'
import { PageHeader } from '@/common/PageHeader'
import { PermissionDeniedState } from '@/common/PageState'
import { Pager } from '@/common/Pager'
import { ProblemAlert } from '@/common/ProblemAlert'
import { TwoPane } from '@/common/TwoPane'
import { usePaged } from '@/common/usePaged'
import { StatusBadge } from '@/common/StatusBadge'
import { formatDateTime } from '@/common/dateTime'
import { usePermissions } from '@/common/permissions/permissions'
import { problemOf } from '@/common/problem'
import {
  ASSIGNEE_ROLES,
  CLOSE_METHODS,
  FEEDBACK_STATUS,
  ITEM_LABELS,
  PRIORITY,
  WISH_TOPICS,
  groupLabel,
  typeLabel,
} from './feedbackLabels'
import { OnBehalfSheet, WishOpinions } from './ResidentFeedbackParts'

// Phản hồi của người thân (012 T030; US6, FR-058 → FR-066, BR-M10-05; Phụ lục 27 dòng "Phản hồi": Trưởng tầng, Điều
// dưỡng, Hành chính trong phạm vi, Quản lý viện xem mọi phản hồi và danh sách quá hạn). Bảng, bấm dòng mở khung chi tiết
// (DESIGN.md 5, 7.2). Nút lệnh theo allowedCommands của chi tiết (đổi api 2026-11-05); backend vẫn kiểm lại ở lệnh (403
// hiện trong khung). Từ US9 (T072, bố cục duyệt 2026-11-05) có cả phản hồi của người cao tuổi: ghi lời người cao tuổi,
// gắn mục ý kiến của Mong muốn, đổi loại, ghi thay Đồng ý đóng, Mở lại.

// Test luồng BF-12 (2026-12-05): mặc định "Cần xử lý" (Mới, Đang xử lý, Mở lại), mỗi nút lọc có số đếm
const OPEN_STATUSES = ['NEW', 'IN_PROGRESS', 'REOPENED']
const FILTERS = [
  ['open', 'Cần xử lý'],
  ['all', 'Tất cả'],
  ['NEW', 'Mới'],
  ['IN_PROGRESS', 'Đang xử lý'],
  ['REOPENED', 'Mở lại'],
  ['REPLIED', 'Đã phản hồi'],
  ['CLOSED', 'Đóng'],
  ['overdue', 'Quá hạn'],
]
// "Cần tôi xử lý" cho người phụ trách (FR-060): việc giao cho tài khoản mình, hoặc cho nhóm vai trò mình khi chưa ai nhận
const HANDLER_ROLES = ['FLOOR_MANAGER', 'NURSING_STAFF', 'OFFICE_STAFF']
const MINE = ['mine', 'Cần tôi xử lý']
const filtersFor = (role, accountId) =>
  HANDLER_ROLES.includes(role) && accountId != null ? [MINE, ...FILTERS] : FILTERS

// Quá hạn vẫn giữ trạng thái để biết đã có người nhận xử lý chưa (bố cục duyệt 2026-11-05)
function FeedbackStatus({ f }) {
  const status = FEEDBACK_STATUS[f.status] ?? f.status
  return f.overdue ? <Badge variant="urgent">{status}, quá hạn</Badge> : <StatusBadge status={status} />
}

// Quá hạn lên đầu, rồi theo hạn xử lý gần nhất (DESIGN.md 11: việc gấp nổi lên bằng thứ tự)
function byUrgency(a, b) {
  if (a.overdue !== b.overdue) return a.overdue ? -1 : 1
  return new Date(a.dueAt) - new Date(b.dueAt)
}

const TOPIC_MAP = Object.fromEntries(WISH_TOPICS)

// Mong muốn ghi theo chủ đề, loại khác theo nhóm nội dung
function subjectOf(f) {
  return f.type === 'WISH'
    ? `${typeLabel(f.type)}, về ${(TOPIC_MAP[f.wishTopic] ?? '').toLowerCase()}`
    : `${typeLabel(f.type)}, ${groupLabel(f.group).toLowerCase()}`
}

// Câu người gửi trong khung chi tiết (FR-058a): người thân qua cổng hoặc tại quầy; người cao tuổi qua ứng dụng hoặc ghi thay
function senderSentence(f, residentName) {
  const resident = residentName ?? `Người cao tuổi mã ${f.residentId}`
  const at = formatDateTime(f.submittedAt)
  if (f.senderType === 'RESIDENT') {
    return f.source === 'RECORDED_DIRECTLY'
      ? `${resident}. Nhân viên ghi thay theo lời người cao tuổi ${at}.`
      : `${resident} tự gửi qua ứng dụng ${at}.`
  }
  const where = f.source === 'COUNTER' ? ', Hành chính ghi tại quầy' : ', qua cổng'
  return `${resident}. ${f.familyMemberName ?? 'Người thân'} gửi ${at}${where}.`
}

async function command(id, name, body) {
  const { data } = await postFeedbackByIdByCommand({
    path: { id, command: name },
    headers: { 'Idempotency-Key': crypto.randomUUID() },
    body,
  })
  return data
}

function ReasonForm({ label, submitLabel, children, onSubmit, onCancel }) {
  const [reason, setReason] = useState('')
  const [error, setError] = useState('')
  return (
    <form
      noValidate
      className="flex flex-col gap-3 rounded-lg border p-3"
      onSubmit={(e) => {
        e.preventDefault()
        if (!reason.trim()) {
          setError('Nhập lý do')
          return
        }
        onSubmit(reason.trim())
      }}
    >
      <FieldGroup>
        {children}
        <Field data-invalid={!!error || undefined}>
          <FieldLabel htmlFor="feedback-reason">Lý do</FieldLabel>
          <Textarea
            id="feedback-reason"
            rows={2}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            aria-invalid={!!error || undefined}
          />
          {error && <FieldError>{error}</FieldError>}
        </Field>
      </FieldGroup>
      <span className="flex flex-wrap gap-2">
        <Button type="submit" className="h-11">
          {submitLabel}
        </Button>
        <Button type="button" variant="ghost" className="h-11" onClick={onCancel}>
          Quay lại
        </Button>
      </span>
      <span className="sr-only">{label}</span>
    </form>
  )
}

function ReplyForm({ onSubmit }) {
  const [direction, setDirection] = useState('')
  const [content, setContent] = useState('')
  const [submitted, setSubmitted] = useState(false)
  const missingDirection = submitted && !direction.trim()
  const missingContent = submitted && !content.trim()
  return (
    <form
      noValidate
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault()
        setSubmitted(true)
        if (direction.trim() && content.trim())
          onSubmit({ handlingDirection: direction.trim(), content: content.trim() })
      }}
    >
      <FieldGroup>
        <Field data-invalid={missingDirection || undefined}>
          <FieldLabel htmlFor="feedback-direction">Hướng xử lý</FieldLabel>
          <Textarea
            id="feedback-direction"
            rows={2}
            value={direction}
            onChange={(e) => setDirection(e.target.value)}
            aria-invalid={missingDirection || undefined}
          />
          {missingDirection && <FieldError>Nhập hướng xử lý</FieldError>}
        </Field>
        <Field data-invalid={missingContent || undefined}>
          <FieldLabel htmlFor="feedback-reply">Nội dung trả lời</FieldLabel>
          <Textarea
            id="feedback-reply"
            rows={3}
            value={content}
            onChange={(e) => setContent(e.target.value)}
            aria-invalid={missingContent || undefined}
          />
          {missingContent && <FieldError>Nhập nội dung trả lời gửi người thân</FieldError>}
        </Field>
      </FieldGroup>
      <Button type="submit" className="h-11">
        Gửi trả lời
      </Button>
    </form>
  )
}

function FeedbackDetail({ id, residentName, onChanged, Title, Description }) {
  const [f, setF] = useState(null)
  const [failure, setFailure] = useState(null)
  const [mode, setMode] = useState(null)
  const [done, setDone] = useState('')
  // Lịch sử dài chia trang để popup không phải cuộn
  const history = usePaged(f?.items ?? [], 3)

  useEffect(() => {
    let cancelled = false
    getFeedbackById({ path: { id } })
      .then(({ data }) => !cancelled && setF(data))
      .catch((e) => !cancelled && setFailure(problemOf(e)))
    return () => {
      cancelled = true
    }
  }, [id])

  // Như run nhưng để lỗi cho khung gọi tự hiện (khối gắn sở thích cần mã lỗi để hỏi thay mục cũ)
  async function apply(name, body, message) {
    const data = await command(id, name, body)
    setF(data)
    setMode(null)
    setDone(message)
    onChanged(message)
  }

  async function run(name, body, message) {
    setFailure(null)
    try {
      await apply(name, body, message)
    } catch (e) {
      setFailure(problemOf(e))
    }
  }

  if (!f) {
    return (
      <div className="flex flex-col gap-3 p-6 pt-16">
        <Title className="type-title">Chi tiết phản hồi</Title>
        {failure ? <ProblemAlert problem={failure} /> : <Skeleton className="h-40 w-full" />}
      </div>
    )
  }

  const can = (name) => f.allowedCommands?.includes(name)
  const healthWarning = f.group === 'HEALTH_MEDICATION' && f.senderHealthRightEffective === false
  const fromResident = f.senderType === 'RESIDENT'
  return (
    <TwoPane
      side={
        <>
          <div className="flex flex-col gap-1">
            <span>
              <FeedbackStatus f={f} />
            </span>
            <Title className="type-title">{subjectOf(f)}</Title>
            <Description className="type-body-sm text-muted-foreground">{senderSentence(f, residentName)}</Description>
          </div>
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 type-body-sm">
            <dt className="text-muted-foreground">Mức</dt>
            <dd>{PRIORITY[f.priority] ?? f.priority}</dd>
            <dt className="text-muted-foreground">Hạn xử lý</dt>
            <dd className={f.overdue ? 'text-destructive tabular-nums' : 'tabular-nums'}>{formatDateTime(f.dueAt)}</dd>
            <dt className="text-muted-foreground">Người phụ trách</dt>
            <dd>{f.assignee}</dd>
            {f.status === 'CLOSED' && f.closedAt && (
              <>
                <dt className="text-muted-foreground">Đóng lúc</dt>
                <dd className="tabular-nums">{formatDateTime(f.closedAt)}</dd>
              </>
            )}
            {f.status === 'CLOSED' && f.closeMethod && (
              <>
                <dt className="text-muted-foreground">Cách đóng</dt>
                <dd>{CLOSE_METHODS[f.closeMethod] ?? f.closeMethod}</dd>
              </>
            )}
          </dl>
          {can('start-handling') && (
            <Button className="h-11" onClick={() => run('start-handling', {}, 'Đã nhận xử lý phản hồi')}>
              Nhận xử lý
            </Button>
          )}
          {mode === null && (can('agree-to-close') || can('reopen')) && (
            <div className="flex flex-col gap-2">
              <span className="type-caption text-muted-foreground">Theo lời người cao tuổi</span>
              <span className="flex flex-wrap gap-2">
                {can('agree-to-close') && (
                  <Button
                    variant="outline"
                    className="h-11"
                    onClick={() => run('agree-to-close', {}, 'Đã ghi đồng ý đóng theo lời người cao tuổi')}
                  >
                    Ghi đồng ý đóng
                  </Button>
                )}
                {can('reopen') && (
                  <Button variant="ghost" className="h-11" onClick={() => setMode('reopen')}>
                    Ghi mở lại
                  </Button>
                )}
              </span>
            </div>
          )}
          {mode === null && (can('change-priority') || can('reassign') || can('add-note') || can('change-type')) && (
            <span className="flex flex-wrap gap-2">
              {can('change-priority') && (
                <Button variant="outline" className="h-11" onClick={() => setMode('priority')}>
                  Đổi mức
                </Button>
              )}
              {can('reassign') && (
                <Button variant="outline" className="h-11" onClick={() => setMode('reassign')}>
                  Giao lại
                </Button>
              )}
              {can('change-type') && (
                <Button variant="outline" className="h-11" onClick={() => setMode('type')}>
                  Đổi loại
                </Button>
              )}
              {can('add-note') && (
                <Button variant="ghost" className="h-11" onClick={() => setMode('note')}>
                  Ghi chú
                </Button>
              )}
            </span>
          )}
        </>
      }
    >
      <p role="status" className="empty:hidden type-body-sm">
        {done}
      </p>
      <ProblemAlert problem={failure} />
      {/* Trái: lịch sử; phải: trả lời, gắn mong muốn hoặc form của lệnh đang chọn */}
      <div className="grid items-start gap-5 lg:grid-cols-2">
        <div className="flex min-w-0 flex-col gap-3">
          <ol aria-label="Nội dung và trả lời" className="flex flex-col gap-3">
            {history.items.map((item) => (
              <li key={item.id} className="flex flex-col gap-0.5 border-t pt-2 first:border-t-0 first:pt-0">
                <span className="type-caption text-muted-foreground">
                  {ITEM_LABELS[item.type] ?? item.type}, {formatDateTime(item.at)}
                </span>
                <span className="type-body-sm whitespace-pre-line">{item.content}</span>
              </li>
            ))}
          </ol>
          <Pager {...history} label="Trang nội dung và trả lời" />
        </div>
        <div className="flex min-w-0 flex-col gap-4">
          {/* Ẩn chứ không bỏ khi đang mở lệnh khác, để phần trả lời đang soạn không mất */}
          <div className={mode === null ? 'flex flex-col gap-4 empty:hidden' : 'hidden'}>
            {can('reply') && (
              <>
                {healthWarning && (
                  <Alert variant="attention">
                    <AlertDescription>
                      {fromResident
                        ? 'Người cao tuổi chỉ thấy phần chung của câu trả lời. Trả lời trực tiếp với người cao tuổi; ở đây ghi thông tin chung.'
                        : 'Người gửi không có quyền xem sức khỏe: trả lời chỉ ghi thông tin chung, ví dụ mời liên hệ trực tiếp hoặc đề nghị người đại diện cấp quyền.'}
                    </AlertDescription>
                  </Alert>
                )}
                <ReplyForm
                  onSubmit={(body) =>
                    run(
                      'reply',
                      body,
                      fromResident ? 'Đã gửi trả lời cho người cao tuổi' : 'Đã gửi trả lời cho người thân',
                    )
                  }
                />
              </>
            )}
            {f.type === 'WISH' && can('link-opinion') && (
              <WishOpinions
                feedback={f}
                residentName={residentName}
                onLink={(itemId) =>
                  run(
                    'link-opinion',
                    { opinion: { itemType: 'VISIT_PICKUP_WISH', itemId } },
                    'Đã gắn mong muốn vào phản hồi',
                  )
                }
                onLinkInterest={(opinion) => apply('link-opinion', { opinion }, 'Đã ghi sở thích và gắn vào phản hồi')}
              />
            )}
          </div>
          {mode === 'priority' && (
            <PriorityForm
              current={f.priority}
              onCancel={() => setMode(null)}
              onSubmit={(body) => run('change-priority', body, 'Đã đổi mức, hạn tính lại')}
            />
          )}
          {mode === 'reassign' && (
            <ReassignForm
              id={id}
              onCancel={() => setMode(null)}
              onSubmit={(body) => run('reassign', body, 'Đã giao lại phản hồi')}
            />
          )}
          {mode === 'type' && (
            <ChangeTypeForm
              onCancel={() => setMode(null)}
              onSubmit={(body) => run('change-type', body, 'Đã đổi loại phản hồi')}
            />
          )}
          {mode === 'reopen' && (
            <ReasonForm
              label="Ghi mở lại theo lời người cao tuổi"
              submitLabel="Lưu mở lại"
              onCancel={() => setMode(null)}
              onSubmit={(reason) => run('reopen', { reason }, 'Đã ghi mở lại theo lời người cao tuổi')}
            />
          )}
          {mode === 'note' && (
            <NoteForm
              onCancel={() => setMode(null)}
              onSubmit={(content) => run('add-note', { content }, 'Đã ghi chú')}
            />
          )}
        </div>
      </div>
    </TwoPane>
  )
}

function ChangeTypeForm({ onSubmit, onCancel }) {
  const [newType, setNewType] = useState('QUESTION')
  return (
    <ReasonForm
      label="Đổi loại phản hồi"
      submitLabel="Lưu loại mới"
      onCancel={onCancel}
      onSubmit={(reason) => onSubmit({ newType, reason })}
    >
      <Field>
        <FieldLabel>Loại mới</FieldLabel>
        <ToggleGroup
          variant="outline"
          value={[newType]}
          onValueChange={(n) => n[0] && setNewType(n[0])}
          aria-label="Loại mới"
        >
          {[
            ['QUESTION', 'Hỏi đáp'],
            ['SUGGESTION', 'Góp ý'],
          ].map(([v, label]) => (
            <ToggleGroupItem key={v} value={v} className="h-11 px-4">
              {label}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </Field>
    </ReasonForm>
  )
}

function PriorityForm({ current, onSubmit, onCancel }) {
  const [priority, setPriority] = useState(current === 'HIGH' ? 'NORMAL' : 'HIGH')
  return (
    <ReasonForm
      label="Đổi mức ưu tiên"
      submitLabel="Lưu mức mới"
      onCancel={onCancel}
      onSubmit={(reason) => onSubmit({ priority, reason })}
    >
      <Field>
        <FieldLabel>Mức mới</FieldLabel>
        <ToggleGroup
          variant="outline"
          value={[priority]}
          onValueChange={(n) => n[0] && setPriority(n[0])}
          aria-label="Mức mới"
        >
          {Object.entries(PRIORITY).map(([v, label]) => (
            <ToggleGroupItem key={v} value={v} className="h-11 px-4">
              {label}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </Field>
    </ReasonForm>
  )
}

// Người nhận giao lại: Trưởng tầng, Điều dưỡng, Hành chính có phạm vi của người cao tuổi (FR-060; đổi api 2026-11-05)
function ReassignForm({ id, onSubmit, onCancel }) {
  const [staff, setStaff] = useState(null)
  const [failure, setFailure] = useState(null)
  const [assignee, setAssignee] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false
    getFeedbackByIdAssignableStaff({ path: { id } })
      .then(({ data }) => !cancelled && setStaff(data))
      .catch((e) => !cancelled && setFailure(problemOf(e)))
    return () => {
      cancelled = true
    }
  }, [id])

  return (
    <ReasonForm
      label="Giao lại phản hồi"
      submitLabel="Giao lại"
      onCancel={onCancel}
      onSubmit={(reason) => {
        if (!assignee) setError('Chọn người được giao')
        else onSubmit({ assigneeId: Number(assignee), reason })
      }}
    >
      <ProblemAlert problem={failure} />
      <Field data-invalid={!!error || undefined}>
        <FieldLabel htmlFor="feedback-assignee">Người được giao</FieldLabel>
        <select
          id="feedback-assignee"
          value={assignee}
          onChange={(e) => {
            setAssignee(e.target.value)
            setError('')
          }}
          aria-invalid={!!error || undefined}
          className="h-11 w-full rounded-md border border-input bg-transparent px-3"
        >
          <option value="">{staff === null && !failure ? 'Đang tải…' : 'Chọn người'}</option>
          {staff?.map((s) => (
            <option key={s.accountId} value={s.accountId}>
              {s.fullName ?? `Tài khoản ${s.accountId}`}, {ASSIGNEE_ROLES[s.role] ?? s.role}
            </option>
          ))}
        </select>
        {error && <FieldError>{error}</FieldError>}
      </Field>
    </ReasonForm>
  )
}

function NoteForm({ onSubmit, onCancel }) {
  const [content, setContent] = useState('')
  const [error, setError] = useState('')
  return (
    <form
      noValidate
      className="flex flex-col gap-3 rounded-lg border p-3"
      onSubmit={(e) => {
        e.preventDefault()
        if (!content.trim()) setError('Nhập nội dung ghi chú')
        else onSubmit(content.trim())
      }}
    >
      <Field data-invalid={!!error || undefined}>
        <FieldLabel htmlFor="feedback-note">Ghi chú bổ sung</FieldLabel>
        <Textarea
          id="feedback-note"
          rows={2}
          value={content}
          onChange={(e) => setContent(e.target.value)}
          aria-invalid={!!error || undefined}
        />
        {error && <FieldError>{error}</FieldError>}
      </Field>
      <span className="flex flex-wrap gap-2">
        <Button type="submit" className="h-11">
          Lưu ghi chú
        </Button>
        <Button type="button" variant="ghost" className="h-11" onClick={onCancel}>
          Quay lại
        </Button>
      </span>
    </form>
  )
}

const isMine = (f, me) =>
  OPEN_STATUSES.includes(f.status) &&
  (f.assigneeId === me.accountId || (f.assigneeId == null && f.assigneeRole === me.role))

const inFilter = (filter, f, me) =>
  filter === 'all' ||
  (filter === 'mine'
    ? isMine(f, me)
    : filter === 'open'
      ? OPEN_STATUSES.includes(f.status)
      : filter === 'overdue'
        ? f.overdue
        : f.status === filter)

// role: vai trò đang dùng (App); chỉ Hành chính ghi thay người thân (FR-058, FeedbackService). accountId: tài khoản đang
// đăng nhập, để lọc "Cần tôi xử lý"
export function FeedbackPage({ role, accountId } = {}) {
  const filters = filtersFor(role, accountId)
  const [filter, setFilter] = useState(filters[0][0])
  const [rows, setRows] = useState(null)
  const [counts, setCounts] = useState(null)
  const [recordingFamily, setRecordingFamily] = useState(false)
  const [failure, setFailure] = useState(null)
  const [opened, setOpened] = useState(null)
  const [names, setNames] = useState({})
  const [announcement, setAnnouncement] = useState('')
  const [recording, setRecording] = useState(false)
  const { can } = usePermissions()

  const requested = useRef(new Set())

  // Tên người cao tuổi đọc từ hồ sơ (api-001); không đọc được thì hiện mã
  const loadNames = useCallback((data) => {
    for (const id of new Set(data.map((f) => f.residentId))) {
      if (requested.current.has(id)) continue
      requested.current.add(id)
      getResidentsById({ path: { id } })
        .then(({ data: r }) => setNames((n) => ({ ...n, [id]: r.personalInfo?.fullName ?? null })))
        .catch(() => setNames((n) => ({ ...n, [id]: null })))
    }
  }, [])

  const load = useCallback(
    (next) => {
      // Số đếm từ danh sách đầy đủ trong phạm vi; "Cần xử lý", "Cần tôi xử lý" lọc trên danh sách đó
      const me = { role, accountId }
      const all = getFeedback({ query: {} }).then(({ data }) => {
        setCounts(
          Object.fromEntries(
            filtersFor(role, accountId).map(([v]) => [v, data.filter((f) => inFilter(v, f, me)).length]),
          ),
        )
        return data
      })
      all.catch(() => setCounts(null))
      const shown =
        next === 'open' || next === 'mine'
          ? all.then((data) => data.filter((f) => inFilter(next, f, me)))
          : getFeedback({
              query: next === 'overdue' ? { overdue: true } : next === 'all' ? {} : { status: next },
            }).then(({ data }) => data)
      return shown
        .then((data) => {
          setRows([...data].sort(byUrgency))
          setFailure(null)
          loadNames(data)
        })
        .catch((e) => {
          setRows([])
          setFailure(problemOf(e))
        })
    },
    [loadNames, role, accountId],
  )

  useEffect(() => {
    load(filter)
  }, [filter, load])

  if (failure?.status === 403) return <PermissionDeniedState label="Phản hồi" />

  const current = rows?.find((f) => f.id === opened)
  return (
    <DetailLayout
      popup="lg"
      open={!!current}
      detailKey={opened}
      onClose={() => setOpened(null)}
      label="Chi tiết phản hồi"
      renderDetail={(titles) => (
        <FeedbackDetail
          key={opened}
          id={opened}
          residentName={names[current.residentId]}
          onChanged={(message) => {
            setAnnouncement(message)
            load(filter)
          }}
          {...titles}
        />
      )}
    >
      <PageHeader
        title="Phản hồi"
        subtitle="Của người thân và người cao tuổi trong phạm vi của bạn; trả lời trước hạn xử lý."
        aside={
          can('FEEDBACK', 'CREATE') && (
            <span className="flex flex-wrap gap-2">
              {role === 'OFFICE_STAFF' && (
                <Button variant="outline" className="h-11" onClick={() => setRecordingFamily(true)}>
                  Ghi phản hồi của người thân
                </Button>
              )}
              <Button className="h-11" onClick={() => setRecording(true)}>
                Ghi lời người cao tuổi
              </Button>
            </span>
          )
        }
      />
      {recordingFamily && (
        <OnBehalfSheet
          sender="FAMILY_MEMBER"
          onClose={() => setRecordingFamily(false)}
          onDone={(message) => {
            setRecordingFamily(false)
            setAnnouncement(message)
            load(filter)
          }}
        />
      )}
      {recording && (
        <OnBehalfSheet
          onClose={() => setRecording(false)}
          onDone={(message) => {
            setRecording(false)
            setAnnouncement(message)
            load(filter)
          }}
        />
      )}
      <ToggleGroup
        variant="filter"
        size="lg"
        value={[filter]}
        onValueChange={(n) => n[0] && setFilter(n[0])}
        aria-label="Lọc phản hồi"
      >
        {filters.map(([v, label]) => (
          <ToggleGroupItem key={v} value={v} className="h-11 px-4">
            {counts ? `${label} (${counts[v]})` : label}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      <p role="status" className="empty:hidden type-body-sm">
        {announcement}
      </p>
      <ProblemAlert problem={failure} />
      {rows === null ? (
        <Skeleton className="h-24 w-full" />
      ) : rows.length === 0 ? (
        !failure && <p className="type-body-sm text-muted-foreground">Không có phản hồi nào trong nhóm này.</p>
      ) : (
        <Card className="py-0">
          <Table aria-label="Phản hồi">
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="pl-4">Nội dung</TableHead>
                <TableHead>Người cao tuổi</TableHead>
                <TableHead>Người gửi</TableHead>
                <TableHead>Loại</TableHead>
                <TableHead>Hạn xử lý</TableHead>
                <TableHead>Người phụ trách</TableHead>
                <TableHead className="pr-4">Trạng thái</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((f) => (
                <TableRow key={f.id} className={f.id === opened ? 'bg-accent/40' : undefined}>
                  <TableCell className="max-w-80 whitespace-normal pl-4">
                    <button
                      type="button"
                      className="line-clamp-2 text-left underline-offset-4 hover:underline"
                      aria-pressed={f.id === opened}
                      onClick={() => setOpened(f.id)}
                    >
                      {f.content}
                    </button>
                  </TableCell>
                  <TableCell>{names[f.residentId] ?? `Mã ${f.residentId}`}</TableCell>
                  <TableCell className="whitespace-normal">
                    {f.senderType === 'RESIDENT' ? 'Chính người cao tuổi' : f.familyMemberName}
                    <span className="block type-caption text-muted-foreground tabular-nums">
                      {formatDateTime(f.submittedAt)}
                    </span>
                  </TableCell>
                  <TableCell className="whitespace-normal">{subjectOf(f)}</TableCell>
                  <TableCell className={f.overdue ? 'text-destructive tabular-nums' : 'tabular-nums'}>
                    {formatDateTime(f.dueAt)}
                  </TableCell>
                  <TableCell>{f.assignee}</TableCell>
                  <TableCell className="pr-4">
                    <FeedbackStatus f={f} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      )}
    </DetailLayout>
  )
}

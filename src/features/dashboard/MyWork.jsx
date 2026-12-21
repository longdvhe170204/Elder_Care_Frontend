import { useEffect, useState } from 'react'
import { getApprovalRequestsById, getMeWorkItems } from '@/api'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from '@/components/ui/sheet'
import { formatDate, formatDateTime } from '@/common/dateTime'
import { typeLabel as alertTypeLabel } from '@/features/alerts/alertView'
import { actorLabel, amountText, typeLabel } from '@/features/approval-requests/approvalStatus'
import { subjectText, useRequestSubject } from '@/features/approval-requests/requestSubject'
import { ReassessSheet } from '@/features/assessments/ReassessSheet'
import { PaymentSheet } from '@/features/balance/PaymentSheet'
import { BedAllocationSheet } from '@/features/beds/BedAllocationSheet'
import { AdmissionTasksSheet } from '@/features/residents/AdmissionTasksSheet'

// Việc của tôi (000 FR-073 → FR-076, T118; chủ dự án duyệt 2026-11-29): thẻ đầu Tổng quan, thay thẻ "Cần chú ý" (chỉ tiêu
// cần chú ý chuyển lên đầu thẻ Tình hình). Trên là việc đang chờ bạn do backend tính lúc xem (GET /me/work-items), giữ
// thứ tự ưu tiên; chỉ việc cần xử lý, không liệt kê thông báo chưa xem (chủ dự án 2026-11-29, thông báo ở mục menu Thông báo).
// Bấm Mở để xử lý ngay: lượt tiếp nhận mở màn Hồ sơ tiếp nhận, trừ việc chỉ còn Thu tiền ban đầu (Kế toán) mở thẳng popup
// ghi nhận tiền tại chỗ (chủ dự án 2026-12-01);
// người cao tuổi (người không xem được lượt đăng ký) mở theo bước đầu của việc: đánh giá đầu vào mở khung Việc tiếp nhận,
// phân bổ giường (Trưởng tầng) mở khung phân bổ giường tại chỗ, người thân mở màn Người thân và quyền.

const PREVIEW_LIMIT = 5
const PRIORITIES = { CRITICAL: 'Khẩn cấp', HIGH: 'Cao', MEDIUM: 'Trung bình', NORMAL: 'Thông thường' }

const FLOW_LABELS = {
  ADMISSION: 'Tiếp nhận',
  APPROVAL: 'Yêu cầu chờ duyệt',
  SHIFT_SWAP: 'Đổi ca',
  HANDOVER: 'Bàn giao ca',
  PROCUREMENT: 'Mua sắm',
  RESIDENCY_ENDING: 'Kết thúc lưu trú',
  FAMILY_RIGHT_REQUEST: 'Quyền người thân',
  FAMILY_STAY: 'Người thân ở lại',
  FEEDBACK: 'Phản hồi',
  INVENTORY_CHECK: 'Kiểm kê đồ gửi',
  SHIFT_ASSIGNMENT: 'Phân công ca',
  MEDICATION_RECONCILIATION: 'Đối chiếu thuốc',
  WEEKLY_MENU: 'Thực đơn tuần',
  CARE_PLAN_REVIEW: 'Kế hoạch chăm sóc',
  RESIDENCY_CHANGE: 'Điều chỉnh hợp đồng',
  COST_STATEMENT: 'Chốt chi phí',
  PURCHASE_ASSISTANCE: 'Đề nghị mua hộ',
  PICKUP_EXCEPTION: 'Ngoại lệ đón',
  BED_READINESS: 'Giường chờ sẵn sàng',
  ALERT: 'Cảnh báo',
  INCIDENT: 'Sự cố',
  CALL_REMINDER: 'Nhắc gọi điện',
  POST_DEATH: 'Qua đời',
  COST_CLOSING: 'Chốt bảng chi phí',
}
const STEP_LABELS = {
  CONTACTS: 'Ghi người thân',
  ASSESSMENT: 'Đánh giá đầu vào',
  BED: 'Chọn giường',
  CONTRACT: 'Lập hoặc sửa hợp đồng',
  DEPOSIT: 'Thu tiền ban đầu',
  COMPLETE_ADMISSION: 'Hoàn tất tiếp nhận',
  APPROVE: 'Duyệt',
  ACCEPT_SWAP: 'Đồng ý nhận ca',
  CONFIRM_HANDOVER: 'Xác nhận bàn giao',
  APPROVE_PURCHASE: 'Duyệt yêu cầu mua sắm',
  RECORD_PURCHASE: 'Ghi đã mua',
  RECONCILE_PURCHASE: 'Đối chiếu chứng từ',
  RESOLVE_DISCREPANCY: 'Xử lý lệch',
  ENDING_COSTS: 'Gửi chốt chi phí kỳ cuối',
  ENDING_BELONGINGS: 'Trả đồ gửi',
  ENDING_MEDICATION: 'Hoàn trả thuốc gia đình gửi',
  ENDING_HANDOVER: 'Ghi nhận bàn giao người cao tuổi',
  ENDING_SETTLEMENT: 'Quyết toán số dư, tiền cọc',
  COMPLETE_ENDING: 'Kết thúc lưu trú',
  CONFIRM_FAMILY_REQUEST: 'Duyệt yêu cầu đổi quyền',
  CONFIRM_STAY: 'Xác nhận lượt ở lại',
  HANDLE_FEEDBACK: 'Xử lý phản hồi',
  COUNT_INVENTORY: 'Kiểm kê',
  ASSIGN_CARE: 'Phân người chăm sóc',
  CONFIRM_RECONCILIATION: 'Xác nhận phiếu đối chiếu',
  REVISE_RECONCILIATION: 'Sửa và gửi lại phiếu',
  PUBLISH_MENU: 'Công bố hoặc trả lại',
  REVIEW_CARE_PLAN: 'Lập hoặc sửa kế hoạch chăm sóc',
  COMPLETE_CHANGE_REQUEST: 'Hoàn thiện và gửi duyệt',
  REVISE_CHANGE_REQUEST: 'Người đại diện không đồng ý: sửa, gửi lại hoặc hủy',
  SIGN_ADDENDUM: 'Ghi nhận phụ lục đã ký',
  CARE_LEVEL_ASSESSED: 'Bác sĩ đã đánh giá lại mức chăm sóc: mở phiếu để tiếp tục',
  REASSESS_CARE_LEVEL: 'Đánh giá lại mức chăm sóc theo đề nghị đổi mức của người đại diện',
  DECIDE_CARE_LEVEL: 'Ghi quyết định của người đại diện về mức chăm sóc',
  CREATE_CARE_LEVEL_CHANGE_REQUEST: 'Lập yêu cầu đổi mức chăm sóc',
  FINALIZE_STATEMENTS: 'Chốt hoặc trả lại',
  DECIDE_PURCHASE_ASSISTANCE: 'Đồng ý hoặc từ chối',
  DECIDE_PICKUP_EXCEPTION: 'Duyệt hoặc từ chối',
  CONFIRM_BED_READY: 'Xác nhận sẵn sàng',
  RECEIVE_ALERT: 'Tiếp nhận',
  ASSIGN_ALERT: 'Giao người xử lý',
  RECEIVE_INCIDENT: 'Tiếp nhận',
  ASSIGN_INCIDENT: 'Giao người xử lý',
  RECORD_CALL: 'Gọi và ghi kết quả',
  FINALIZE_STATEMENT: 'Duyệt và chốt bảng',
}
// Màn mở của các luồng có nguồn việc riêng (000 FR-075b): [màn, tham số theo mã đối tượng và việc]
const OPEN_PAGES = {
  SHIFT_SWAP: ['shift-swaps'],
  HANDOVER: ['handovers'],
  PROCUREMENT_REQUEST: ['procurement', (id) => ({ requestId: id })],
  RESIDENCY_ENDING: ['residency-endings', (id) => ({ endingId: id })],
  FAMILY_RIGHT_REQUEST: ['family-members'],
  FAMILY_STAY: ['family-stays'],
  FEEDBACK: ['feedback'],
  INVENTORY_CHECK: ['belongings', (id) => ({ tab: 'inventory', checkId: id })],
  WEEKLY_MENU: ['nutrition'],
  // BF-08 (2026-12-14): mở thẳng chi tiết yêu cầu điều chỉnh hợp đồng
  RESIDENCY_CHANGE_REQUEST: ['residency-changes', (id) => ({ id })],
  // Kiểm thử 2026-12-15: việc của Trưởng tầng, Quản lý viện trước đây chỉ có thông báo
  COST_PERIOD: ['charges', (id) => ({ periodId: id })],
  PURCHASE_ASSISTANCE_REQUEST: ['charges', (id) => ({ workspace: 'purchases', purchaseId: id })],
  PICKUP_EXCEPTION: ['pickups', (id, item) => ({ residentId: item.residentId, exceptionId: id })],
  ALERT: ['alerts', (id) => ({ alertId: id })],
  INCIDENT: ['incidents', (id) => ({ incidentId: id })],
  // Khối "Cần gọi điện" ở đầu màn Thông báo
  CALL_REMINDER: ['notifications'],
  // Q-542: việc sau qua đời chưa xong mở màn Qua đời đã chọn sẵn người cao tuổi
  DEATH_RECORD: ['deaths', (id, item) => ({ residentId: item.residentId })],
  // Q-542: bảng kỳ cuối, bảng bổ sung mở thẳng bảng; bảng tháng gộp mở đúng kỳ chi phí
  COST_STATEMENT: ['charges', (id) => ({ statementId: id })],
}
// Web không có màn xác nhận giường sẵn sàng (003 T060 ở app nhân viên): chỉ nêu việc, không có nút Mở
const APP_ONLY = new Set(['BED'])

function WorkRow({ item, title = item.title, detail, onOpen }) {
  const appOnly = APP_ONLY.has(item.subject.type)
  const action = detail ?? item.steps.map((s) => STEP_LABELS[s] ?? s).join(', ')
  const caption =
    item.flow === 'ALERT'
      ? `${item.alertTypeName ?? alertTypeLabel(item.alertType)} · ${formatDateTime(item.since)} · ${action}`
      : `${action} · chờ từ ${formatDate(item.since)}${appOnly ? ' · Làm trên app' : ''}`
  return (
    <div className="flex items-center gap-3 border-t px-2 py-2.5 first-of-type:border-t-0">
      <span className="flex min-w-0 flex-1 flex-col wrap-anywhere">
        {item.priority && !['ALERT', 'INCIDENT'].includes(item.flow) && (
          <span
            className={`type-caption font-semibold ${item.priority === 'CRITICAL' ? 'text-destructive' : 'text-primary'}`}
          >
            {PRIORITIES[item.priority]}
          </span>
        )}
        <span className="type-body">{title}</span>
        <span className="type-caption text-muted-foreground">{caption}</span>
      </span>
      {!appOnly && (
        <Button
          variant="outline"
          size="sm"
          className="shrink-0"
          aria-label={`Mở ${title}`}
          onClick={() => onOpen(item)}
        >
          Mở →
        </Button>
      )}
    </div>
  )
}

// Yêu cầu chờ duyệt: GET /me/work-items chỉ có mã YC-…, đọc thêm yêu cầu để ghi rõ duyệt việc gì, của cụ nào, bao nhiêu
// tiền, ai gửi (góp ý demo BF-10, 2026-12-08). Không đọc được thì giữ mã.
function ApprovalRow({ item, onOpen }) {
  const [request, setRequest] = useState(null)
  const id = item.subject.id
  useEffect(() => {
    let active = true
    getApprovalRequestsById({ path: { id } })
      .then(({ data }) => active && setRequest(data))
      .catch(() => {})
    return () => {
      active = false
    }
  }, [id])
  const subject = useRequestSubject(request?.content)
  if (!request) return <WorkRow item={item} onOpen={onOpen} />
  const amount = request.type === 'M11.BALANCE_TRANSACTION' ? amountText(request.content ?? {}) : null
  const requester = actorLabel(request.requester)
  return (
    <WorkRow
      item={item}
      title={[typeLabel(request.type, request.content), subjectText(subject), amount].filter(Boolean).join(' · ')}
      detail={[item.title, requester && `${requester} gửi`].filter(Boolean).join(' · ')}
      onOpen={onOpen}
    />
  )
}

// Backend trả theo thời điểm chờ, cũ nhất trước (WorkItemController); D 2026-12-21: việc mới nhất lên đầu để yêu cầu vừa gửi
// không bị đẩy xuống sau các việc cũ.
function newestFirst(items) {
  return [...items].sort((x, y) => String(y.since ?? '').localeCompare(String(x.since ?? '')))
}

// Chỉ nhóm các dòng liền nhau để không đảo thứ tự ưu tiên từ API.
function WorkList({ items, onOpen }) {
  const groups = []
  for (const item of items) {
    if (groups.at(-1)?.flow !== item.flow) groups.push({ flow: item.flow, rows: [] })
    groups.at(-1).rows.push(item)
  }
  return groups.map(({ flow, rows }) => (
    <div
      key={`${flow}:${rows[0].subject.type}:${rows[0].subject.id}`}
      role="group"
      aria-label={`${FLOW_LABELS[flow] ?? flow} (${rows.length})`}
    >
      {rows.map((item) => {
        const Row = item.subject.type === 'APPROVAL_REQUEST' ? ApprovalRow : WorkRow
        return <Row key={`${item.subject.type}:${item.subject.id}`} item={item} onOpen={onOpen} />
      })}
    </div>
  ))
}

function AllWork({ items, onOpen, onClose }) {
  const [priority, setPriority] = useState('')
  const visible = priority ? items.filter((item) => item.priority === priority) : items
  return (
    <Sheet open onOpenChange={(open) => !open && onClose()}>
      <SheetContent className="overflow-hidden sm:max-w-xl">
        <SheetHeader>
          <SheetTitle className="type-title">Việc của tôi ({items.length})</SheetTitle>
          <SheetDescription>Mức ưu tiên cao hơn hiện trước. Cùng mức, việc chờ lâu hơn hiện trước.</SheetDescription>
          <select
            aria-label="Mức ưu tiên"
            className="min-h-11 rounded-lg border bg-background px-3"
            value={priority}
            onChange={(event) => setPriority(event.target.value)}
          >
            <option value="">Tất cả mức ưu tiên</option>
            {Object.entries(PRIORITIES).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </SheetHeader>
        <div className="min-h-0 divide-y overflow-y-auto px-4 pb-4">
          {!visible.length && <p>Không có việc ở mức này.</p>}
          <WorkList items={visible} onOpen={onOpen} />
        </div>
      </SheetContent>
    </Sheet>
  )
}

export function MyWork({ onNavigate, reloadKey }) {
  const [showAll, setShowAll] = useState(false)
  const [work, setWork] = useState(null)
  const [tasksFor, setTasksFor] = useState(null)
  const [bedFor, setBedFor] = useState(null)
  const [reassessFor, setReassessFor] = useState(null)
  const [decideFor, setDecideFor] = useState(null)
  const [paymentFor, setPaymentFor] = useState(null)
  const [reload, setReload] = useState(0)

  useEffect(() => {
    let active = true
    getMeWorkItems()
      .then(({ data }) => active && setWork(data))
      .catch(() => active && setWork(null))
    return () => {
      active = false
    }
  }, [reloadKey, reload])

  function open(item) {
    setShowAll(false)
    if (item.flow === 'ADMISSION' && item.steps.length === 1 && item.steps[0] === 'DEPOSIT') {
      const [fullName, profileCode] = item.title.split(' · ')
      setPaymentFor({ id: item.residentId, fullName, profileCode })
      // Kiểm thử bán trú 2026-12-09: Bác sĩ xem được lượt đăng ký nên backend trả ADMISSION_APPLICATION, nhưng màn Hồ sơ
      // tiếp nhận không có trong menu Bác sĩ (bị đẩy về Tổng quan); việc chỉ có Đánh giá đầu vào mở khung Việc tiếp nhận
    } else if (item.flow === 'ADMISSION' && item.steps.every((s) => s === 'ASSESSMENT')) setTasksFor(item.residentId)
    else if (item.subject.type === 'ADMISSION_APPLICATION') onNavigate?.('admission-workspace', { id: item.subject.id })
    // Q-515: phiếu đối chiếu thuốc mở thẳng tab Đối chiếu của người cao tuổi đó
    else if (item.subject.type === 'MEDICATION_RECONCILIATION')
      onNavigate?.('medication', { mode: 'reconciliation', residentId: item.residentId })
    // 2026-12-11: người cao tuổi trong hàng chờ "Cần lập hoặc sửa kế hoạch" mở thẳng kế hoạch của người đó
    else if (item.subject.type === 'CARE_PLAN') onNavigate?.('care-plans', { residentId: item.subject.id })
    else if (item.subject.type === 'APPROVAL_REQUEST') onNavigate?.('approval-requests', { requestId: item.subject.id })
    // BF-02 bước 1 (kiểm thử 2026-12-07): ca còn người chưa có người chăm sóc mở màn Phân công ca đúng ca, chọn sẵn người
    // cao tuổi khi chỉ thiếu một người
    else if (item.subject.type === 'SHIFT')
      onNavigate?.('care-task-planning', {
        shiftId: item.subject.id,
        ...(item.residentId ? { residentId: item.residentId } : {}),
      })
    // D yêu cầu 2026-12-19: Bác sĩ đánh giá lại mức chăm sóc mở thẳng form Đánh giá lại của người cao tuổi đó
    else if (item.steps.includes('REASSESS_CARE_LEVEL') && item.residentId) setReassessFor(item.residentId)
    else if (item.steps.includes('DECIDE_CARE_LEVEL') && item.residentId) setDecideFor(item)
    else if (OPEN_PAGES[item.subject.type]) {
      const [page, params] = OPEN_PAGES[item.subject.type]
      onNavigate?.(page, params?.(item.subject.id, item))
    } else if (item.subject.type === 'RESIDENT') {
      const id = item.subject.id
      if (item.steps[0] === 'BED') {
        const [fullName, profileCode] = item.title.split(' · ')
        setBedFor({ id, fullName, profileCode, status: 'ADMISSION_IN_PROGRESS' })
      } else if (item.steps[0] === 'CONTACTS') onNavigate?.('family-members', { residentId: id, openAdd: true })
      else setTasksFor(id)
    }
  }

  const items = newestFirst(work?.items ?? [])
  return (
    <Card role="region" aria-labelledby="dashboard-my-work">
      <CardHeader className="flex flex-wrap items-center justify-between">
        <CardTitle id="dashboard-my-work" className="type-card-title">
          {items.length > 0 ? `Việc của tôi (${items.length})` : 'Việc của tôi'}
        </CardTitle>
        {items.length > PREVIEW_LIMIT && (
          <Button variant="ghost" size="sm" onClick={() => setShowAll(true)}>
            Xem tất cả
          </Button>
        )}
      </CardHeader>
      <CardContent className="divide-y">
        {items.length === 0 && <p className="type-body text-success-foreground">Không có việc chờ bạn.</p>}
        <WorkList items={items.slice(0, PREVIEW_LIMIT)} onOpen={open} />
      </CardContent>
      {showAll && <AllWork items={items} onOpen={open} onClose={() => setShowAll(false)} />}
      {bedFor && (
        <BedAllocationSheet
          resident={bedFor}
          onClose={() => {
            setBedFor(null)
            setReload((n) => n + 1)
          }}
          onSaved={() => {
            setBedFor(null)
            setReload((n) => n + 1)
          }}
          onOpenWaitingList={() => onNavigate?.('waiting-list')}
        />
      )}
      {reassessFor !== null && (
        <ReassessSheet
          residentId={reassessFor}
          onClose={() => {
            setReassessFor(null)
            setReload((n) => n + 1)
          }}
          onConfirmed={() => {
            setReassessFor(null)
            setReload((n) => n + 1)
          }}
        />
      )}
      {decideFor && (
        <ReassessSheet
          residentId={decideFor.residentId}
          requestId={decideFor.subject.id}
          onClose={() => {
            setDecideFor(null)
            setReload((n) => n + 1)
          }}
          onConfirmed={() => {
            setDecideFor(null)
            setReload((n) => n + 1)
          }}
        />
      )}
      {paymentFor && (
        <PaymentSheet
          mode="initial"
          residentId={paymentFor.id}
          residentName={paymentFor.fullName}
          residentCode={paymentFor.profileCode}
          onClose={() => {
            setPaymentFor(null)
            setReload((n) => n + 1)
          }}
          onDone={() => {
            setPaymentFor(null)
            setReload((n) => n + 1)
          }}
        />
      )}
      {tasksFor !== null && (
        <AdmissionTasksSheet
          residentId={tasksFor}
          onClose={() => {
            setTasksFor(null)
            setReload((n) => n + 1)
          }}
          onOpenProfile={(id) => onNavigate?.('residents', { residentId: id })}
          onNavigate={onNavigate}
        />
      )}
    </Card>
  )
}

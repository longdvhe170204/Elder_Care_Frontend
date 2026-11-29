import { useEffect, useState } from 'react'
import { getMeWorkItems } from '@/api'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { formatDate } from '@/common/dateTime'
import { sourceNavigation } from '@/common/notifications/sourceTargets'
import { BedAllocationSheet } from '@/features/beds/BedAllocationSheet'
import { AdmissionTasksSheet } from '@/features/residents/AdmissionTasksSheet'

// Việc của tôi (000 FR-073 → FR-076, T118; chủ dự án duyệt 2026-11-29): thẻ đầu Tổng quan, thay thẻ "Cần chú ý" (chỉ tiêu
// cần chú ý chuyển lên đầu thẻ Tình hình). Trên là việc đang chờ bạn do backend tính lúc xem (GET /me/work-items), nhóm
// theo luồng; dưới là thông báo chưa xem (demo 2026-11-25). Bấm Mở để xử lý ngay: lượt tiếp nhận mở màn Hồ sơ tiếp nhận;
// người cao tuổi (người không xem được lượt đăng ký) mở theo bước đầu của việc: đánh giá đầu vào mở khung Việc tiếp nhận,
// phân bổ giường (Trưởng tầng) mở khung phân bổ giường tại chỗ, người thân mở màn Người thân và quyền. Không đọc được danh sách
// việc thì chỉ hiện thông báo.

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
}
const STEP_LABELS = {
  CONTACTS: 'Ghi người thân',
  ASSESSMENT: 'Đánh giá đầu vào',
  BED: 'Chọn giường',
  CONTRACT: 'Lập hoặc sửa hợp đồng',
  DEPOSIT: 'Ghi thu tiền cọc',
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
}
const ASSIGNED_LIMIT = 5
// Màn mở của các luồng có nguồn việc riêng (000 FR-075b): [màn, tham số theo mã đối tượng]
const OPEN_PAGES = {
  SHIFT_SWAP: ['shift-swaps'],
  HANDOVER: ['handovers'],
  PROCUREMENT_REQUEST: ['procurement', (id) => ({ requestId: id })],
  RESIDENCY_ENDING: ['residency-endings', (id) => ({ endingId: id })],
  FAMILY_RIGHT_REQUEST: ['family-members'],
  FAMILY_STAY: ['family-stays'],
  FEEDBACK: ['feedback'],
  INVENTORY_CHECK: ['belongings', (id) => ({ tab: 'inventory', checkId: id })],
}

// Thông báo chưa xem của chính người dùng, mỗi dòng có nút Xử lý mở thẳng màn của nguồn (SOURCE_PAGES) hoặc mở chi tiết
// thông báo (có nút tới bản ghi nguồn)
function UnreadNotifications({ inbox, onNavigate }) {
  if (!inbox || inbox.items.length === 0) return null
  const open = (n) => {
    const target = sourceNavigation(n.sourceRecord)
    if (target) onNavigate?.(...target)
    else onNavigate?.('notifications', { notificationId: n.id })
  }
  return (
    <div className="mt-3 flex flex-col border-t pt-3 first:mt-0 first:border-t-0 first:pt-0">
      <h3 className="type-label">{`Thông báo chưa xem (${inbox.unreadCount ?? inbox.items.length})`}</h3>
      {inbox.items.slice(0, ASSIGNED_LIMIT).map((n) => (
        <div key={n.id} className="flex items-center gap-3 border-t px-2 py-2.5 first-of-type:border-t-0">
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="type-body">{n.content?.find((c) => c.content)?.content ?? n.title}</span>
            <span className="type-caption text-muted-foreground">{n.title}</span>
          </span>
          <Button variant="outline" size="sm" className="shrink-0" onClick={() => open(n)}>
            Xử lý →
          </Button>
        </div>
      ))}
      {(inbox.unreadCount ?? 0) > ASSIGNED_LIMIT && (
        <Button variant="link" className="self-start" onClick={() => onNavigate?.('notifications')}>
          Xem tất cả thông báo
        </Button>
      )}
    </div>
  )
}

function WorkGroup({ flow, items, onOpen }) {
  const label = `${FLOW_LABELS[flow] ?? flow} (${items.length})`
  return (
    <div role="group" aria-label={label} className="flex flex-col">
      <h3 className="type-label">{label}</h3>
      {items.map((item) => (
        <div
          key={`${item.subject.type}:${item.subject.id}`}
          className="flex items-center gap-3 border-t px-2 py-2.5 first-of-type:border-t-0"
        >
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="type-body">{item.title}</span>
            <span className="type-caption text-muted-foreground">
              {`${item.steps.map((s) => STEP_LABELS[s] ?? s).join(', ')} · chờ từ ${formatDate(item.since)}`}
            </span>
          </span>
          <Button
            variant="outline"
            size="sm"
            className="shrink-0"
            aria-label={`Mở ${item.title}`}
            onClick={() => onOpen(item)}
          >
            Mở →
          </Button>
        </div>
      ))}
    </div>
  )
}

export function MyWork({ inbox, onNavigate, reloadKey }) {
  const [work, setWork] = useState(null)
  const [tasksFor, setTasksFor] = useState(null)
  const [bedFor, setBedFor] = useState(null)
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
    if (item.subject.type === 'ADMISSION_APPLICATION') onNavigate?.('admission-workspace', { id: item.subject.id })
    else if (item.subject.type === 'APPROVAL_REQUEST') onNavigate?.('approval-requests', { requestId: item.subject.id })
    else if (OPEN_PAGES[item.subject.type]) {
      const [page, params] = OPEN_PAGES[item.subject.type]
      onNavigate?.(page, params?.(item.subject.id))
    } else if (item.subject.type === 'RESIDENT') {
      const id = item.subject.id
      if (item.steps[0] === 'BED') {
        const [fullName, profileCode] = item.title.split(' · ')
        setBedFor({ id, fullName, profileCode, status: 'ADMISSION_IN_PROGRESS' })
      } else if (item.steps[0] === 'CONTACTS') onNavigate?.('family-members', { residentId: id, openAdd: true })
      else setTasksFor(id)
    }
  }

  const items = work?.items ?? []
  const flows = [...new Set(items.map((i) => i.flow))]
  const empty = items.length === 0 && !(inbox?.items.length > 0)
  return (
    <Card role="region" aria-labelledby="dashboard-my-work">
      <CardHeader>
        <CardTitle id="dashboard-my-work" className="type-card-title">
          {items.length > 0 ? `Việc của tôi (${items.length})` : 'Việc của tôi'}
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {empty && <p className="type-body text-success-foreground">Không có việc chờ bạn.</p>}
        {flows.map((flow) => (
          <WorkGroup key={flow} flow={flow} items={items.filter((i) => i.flow === flow)} onOpen={open} />
        ))}
        <UnreadNotifications inbox={inbox} onNavigate={onNavigate} />
      </CardContent>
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
      {tasksFor !== null && (
        <AdmissionTasksSheet
          residentId={tasksFor}
          onClose={() => {
            setTasksFor(null)
            setReload((n) => n + 1)
          }}
          onOpenProfile={(id) => onNavigate?.('residents', { residentId: id })}
        />
      )}
    </Card>
  )
}

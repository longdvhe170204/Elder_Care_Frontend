import { useCallback, useEffect, useRef, useState } from 'react'
import {
  getAssetTypes,
  getDepartments,
  getMe,
  getProcurementRequests,
  getProcurementUrgentItems,
  getResidentsById,
  postProcurementRequestsByIdByCommand,
} from '@/api'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { DetailLayout } from '@/common/DetailLayout'
import { PageHeader } from '@/common/PageHeader'
import { PermissionDeniedState } from '@/common/PageState'
import { ProblemAlert } from '@/common/ProblemAlert'
import { StatusBadge } from '@/common/StatusBadge'
import { formatDate, formatDateTime } from '@/common/dateTime'
import { usePermissions } from '@/common/permissions/permissions'
import { problemOf } from '@/common/problem'
import { CreateAssetSheet } from './AssetParts'
import { CreateProcurementSheet, ProcurementDetail } from './ProcurementParts'
import { UrgentItemsSheet } from './UrgentItemsSheet'
import {
  MINE,
  PROCUREMENT_FILTERS,
  PROCUREMENT_STATUS_LABELS,
  inFilter,
  money,
  typeLabel,
  waitingFor,
} from './procurementLabels'

// Yêu cầu mua sắm (019 T008 màn web; US7, FR-008 → FR-008c; luồng BF-18; bố cục duyệt 2026-11-09 mục (8): danh sách,
// DetailLayout, lệnh trong khung). Backend trả yêu cầu người xem được thấy (Quản lý viện, Kế toán mọi yêu cầu; Phụ trách bộ
// phận của bộ phận mình; người khác yêu cầu mình lập). Nút lệnh trong khung theo allowedCommands backend trả (api-019 bổ
// sung 2026-11-10, DESIGN.md 7.4); sửa Nháp gửi If-Match theo version. Nút "Lập yêu cầu" theo quyền Lập. Tên bộ phận đọc
// từ GET /departments (008), họ tên người cao tuổi (dòng thuốc cũ) từ hồ sơ (001); không đọc được thì hiện mã.
// BF-18 dễ dùng (2026-12-04): lọc "Cần tôi xử lý" mặc định khi có việc; cột trạng thái ghi bước đang chờ ai; lập yêu cầu
// chọn sẵn bộ phận; mua gấp lưu nháp xong mở ngay khung ghi mua gấp; ghi tăng tài sản mở từ yêu cầu loại tài sản.

const LAST_DEPARTMENT = 'procurement.lastDepartmentId'

function rememberedDepartment() {
  try {
    return window.localStorage.getItem(LAST_DEPARTMENT) ?? ''
  } catch {
    return ''
  }
}

// requestId: mở thẳng một yêu cầu (016 Q12, từ dòng chi tiết báo cáo)
export function ProcurementRequestsPage({ role, requestId = null }) {
  const { can } = usePermissions()
  const [filter, setFilter] = useState(null)
  const [requests, setRequests] = useState(null)
  const [failure, setFailure] = useState(null)
  const [opened, setOpened] = useState(requestId)
  const [openMode, setOpenMode] = useState(null)
  const [creating, setCreating] = useState(false)
  const [editing, setEditing] = useState(null)
  const [assetFor, setAssetFor] = useState(null)
  const [assetTypes, setAssetTypes] = useState(null)
  const [announcement, setAnnouncement] = useState('')
  const [departments, setDepartments] = useState(null)
  const [me, setMe] = useState(undefined)
  const [residents, setResidents] = useState({})
  const [urgentItems, setUrgentItems] = useState([])
  const [urgentOpen, setUrgentOpen] = useState(false)
  const requested = useRef(new Set())

  const loadResidents = useCallback((rows) => {
    const ids = rows.flatMap((r) => r.lines.map((l) => l.residentId)).filter((id) => id != null)
    for (const id of new Set(ids)) {
      if (requested.current.has(id)) continue
      requested.current.add(id)
      getResidentsById({ path: { id } })
        .then(({ data }) => setResidents((n) => ({ ...n, [id]: data.personalInfo?.fullName })))
        .catch(() => {})
    }
  }, [])

  const load = useCallback(
    () =>
      getProcurementRequests({ query: {} })
        .then(({ data }) => {
          setRequests(data)
          setFailure(null)
          loadResidents(data)
          // Lần tải đầu: có việc cần mình làm thì mở sẵn nhóm "Cần tôi xử lý"
          setFilter((current) => current ?? (data.some(inFilter(MINE)) ? MINE : 'ALL'))
          return data
        })
        .catch((e) => {
          setRequests([])
          setFailure(problemOf(e))
          setFilter((current) => current ?? 'ALL')
          return []
        }),
    [loadResidents],
  )

  // Q-469: tên mục trong bảng Hàng được phép mua gấp để hiện ở dòng yêu cầu; người không xem được thì bỏ qua
  const loadUrgent = useCallback(
    () =>
      getProcurementUrgentItems({ query: {} })
        .then(({ data }) => setUrgentItems(data))
        .catch(() => setUrgentItems([])),
    [],
  )

  useEffect(() => {
    load()
    loadUrgent()
    getDepartments()
      .then(({ data }) => setDepartments(data))
      .catch(() => setDepartments([]))
    getMe()
      .then(({ data }) => setMe(data))
      .catch(() => setMe(null))
  }, [load, loadUrgent])

  if (failure?.status === 403) return <PermissionDeniedState label="Yêu cầu mua sắm" />

  const departmentName = (id) => departments?.find((d) => d.id === id)?.name ?? `Bộ phận mã ${id}`
  const residentName = (id) => residents[id] ?? `Người cao tuổi mã ${id}`
  const current = filter ?? 'ALL'
  const rows = (requests ?? []).filter(inFilter(current))
  const shown = (requests ?? []).find((r) => r.id === opened)
  // Kế toán không lập yêu cầu (Q-293); quyền lập theo vai trò và nhiệm vụ Phụ trách bộ phận, backend kiểm lại
  // Test BF-18 2026-12-16: chỉ lập cho bộ phận mình đang phụ trách (leadStaffId của bộ phận = staffId của /me); backend
  // vẫn kiểm. Chưa biết /me thì để mọi bộ phận như cũ
  const leadDepartments =
    me?.staffId && departments ? departments.filter((d) => d.leadStaffId === me.staffId && d.active !== false) : null
  const notLead = leadDepartments?.length === 0
  const mayCreate = can('PURCHASE_REQUEST', 'CREATE') && role !== 'ACCOUNTANT'
  const canCreate = mayCreate && !notLead
  // Bộ phận chọn sẵn: bộ phận lần trước; không có thì bộ phận duy nhất trong các yêu cầu người xem thấy (Phụ trách bộ phận
  // chỉ thấy yêu cầu của bộ phận mình)
  const ownDepartments = [...new Set((requests ?? []).map((r) => r.departmentId))]
  const remembered = rememberedDepartment()
  const defaultDepartmentId =
    (leadDepartments?.length === 1 && String(leadDepartments[0].id)) ||
    (remembered && (!leadDepartments || leadDepartments.some((d) => String(d.id) === remembered)) && remembered) ||
    (role !== 'NURSING_HOME_MANAGER' && ownDepartments.length === 1 ? String(ownDepartments[0]) : '')

  function changed(message) {
    setAnnouncement(message)
    load()
  }

  async function created(message, after) {
    setCreating(false)
    setEditing(null)
    setAnnouncement(message)
    const data = await load()
    if (after?.departmentId) {
      try {
        window.localStorage.setItem(LAST_DEPARTMENT, String(after.departmentId))
      } catch {
        // trình duyệt chặn lưu trữ: bỏ qua
      }
    }
    if (after?.submit) {
      // Lưu và gửi duyệt: backend không trả mã yêu cầu vừa lập; yêu cầu Nháp mới nhất của bộ phận là yêu cầu vừa lưu
      const target = after.id
        ? data.find((r) => r.id === after.id)
        : data
            .filter((r) => r.status === 'DRAFT' && r.departmentId === after.departmentId)
            .sort((a, b) => b.id - a.id)[0]
      if (!target) return
      try {
        await postProcurementRequestsByIdByCommand({
          path: { id: target.id, command: 'submit' },
          headers: { 'Idempotency-Key': crypto.randomUUID() },
          body: {},
        })
        setAnnouncement(`Đã gửi Quản lý viện duyệt yêu cầu #${target.id}`)
      } catch (e) {
        setAnnouncement(`Đã lưu yêu cầu #${target.id} ở Nháp nhưng chưa gửi duyệt được: ${problemOf(e).detail}`)
      }
      load()
      return
    }
    if (after?.urgent) {
      // Backend không trả mã yêu cầu vừa lập; yêu cầu Nháp mới nhất của bộ phận là yêu cầu vừa lưu
      const newest = data
        .filter((r) => r.status === 'DRAFT' && r.departmentId === after.departmentId)
        .sort((a, b) => b.id - a.id)[0]
      if (newest) {
        setOpenMode('urgent')
        setOpened(newest.id)
      }
    }
  }

  function addAsset(request) {
    setAssetFor(request)
    if (assetTypes === null) {
      getAssetTypes()
        .then(({ data }) => setAssetTypes(data))
        .catch(() => setAssetTypes([]))
    }
  }

  return (
    <DetailLayout
      open={!!shown}
      detailKey={opened}
      onClose={() => {
        setOpened(null)
        setOpenMode(null)
      }}
      label="Chi tiết yêu cầu mua sắm"
      renderDetail={(titles) => (
        <ProcurementDetail
          key={opened}
          request={shown}
          departmentName={departmentName(shown.departmentId)}
          residentName={residentName}
          urgentItems={urgentItems}
          initialMode={openMode}
          onChanged={changed}
          onEdit={() => setEditing(shown)}
          onAddAsset={addAsset}
          {...titles}
        />
      )}
    >
      <PageHeader
        title="Yêu cầu mua sắm"
        subtitle="Bộ phận lập và tự mua; Quản lý viện duyệt chi phí, Kế toán đối chiếu chứng từ. Mua thuốc hoặc đồ dùng cho người cao tuổi: dùng Đề nghị mua hộ."
        aside={
          <div className="flex flex-wrap gap-3">
            <Button variant="tonal" className="h-11" onClick={() => setUrgentOpen(true)}>
              Hàng được phép mua gấp
            </Button>
            {canCreate && (
              <Button className="h-11" onClick={() => setCreating(true)}>
                Lập yêu cầu
              </Button>
            )}
          </div>
        }
      />
      {mayCreate && notLead && (
        <p className="type-body-sm text-muted-foreground">
          Bạn chưa phụ trách bộ phận nào nên chưa lập được yêu cầu. Nhờ Quản lý viện chỉ định nếu cần.
        </p>
      )}
      {urgentOpen && (
        <UrgentItemsSheet
          departments={departments}
          role={role}
          onClose={() => setUrgentOpen(false)}
          onChanged={loadUrgent}
        />
      )}
      {(creating || editing) && (
        <CreateProcurementSheet
          key={editing?.id ?? 'new'}
          departments={leadDepartments ?? departments}
          editing={editing}
          defaultDepartmentId={defaultDepartmentId}
          requests={requests ?? []}
          onClose={() => {
            setCreating(false)
            setEditing(null)
          }}
          onDone={created}
        />
      )}
      {assetFor && (
        <CreateAssetSheet
          types={assetTypes}
          departments={departments}
          fromRequest={assetFor}
          onClose={() => setAssetFor(null)}
          onDone={(message) => {
            setAssetFor(null)
            changed(`${message}. Đã gắn vào yêu cầu #${assetFor.id}`)
          }}
        />
      )}
      <ToggleGroup
        variant="filter"
        size="lg"
        value={[current]}
        onValueChange={(n) => n[0] && setFilter(n[0])}
        aria-label="Lọc yêu cầu mua sắm"
      >
        {PROCUREMENT_FILTERS.map(([key, label]) => (
          <ToggleGroupItem key={key} value={key} className="h-11 px-4">
            {`${label} ${(requests ?? []).filter(inFilter(key)).length}`}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      <p role="status" className="empty:hidden type-body-sm">
        {announcement}
      </p>
      <ProblemAlert problem={failure} />
      {requests === null ? (
        <Skeleton className="h-24 w-full" />
      ) : rows.length === 0 ? (
        !failure && (
          <Card className="p-6">
            <p className="type-body-sm text-muted-foreground">
              {current === MINE ? 'Không có yêu cầu nào đang chờ bạn.' : 'Chưa có yêu cầu nào trong nhóm này.'}
            </p>
          </Card>
        )
      ) : (
        <Card className="py-0">
          <Table aria-label="Yêu cầu mua sắm">
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="pl-4">Yêu cầu</TableHead>
                <TableHead>Bộ phận</TableHead>
                <TableHead className="text-right">Số tiền</TableHead>
                <TableHead>Cần lúc</TableHead>
                <TableHead className="pr-4">Trạng thái</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((r) => (
                <TableRow key={r.id} className={r.id === opened ? 'bg-accent/40' : undefined}>
                  <TableCell className="whitespace-normal pl-4">
                    <button
                      type="button"
                      className="text-left type-label underline-offset-4 hover:underline"
                      aria-pressed={r.id === opened}
                      onClick={() => {
                        setOpenMode(null)
                        setOpened(r.id)
                      }}
                    >
                      {`Yêu cầu #${r.id}`}
                    </button>
                    <span className="block type-body-sm text-muted-foreground">
                      {`${typeLabel(r.type)}, ${r.lines.map((l) => l.name).join(', ')}`}
                    </span>
                  </TableCell>
                  <TableCell className="whitespace-normal">{departmentName(r.departmentId)}</TableCell>
                  <TableCell className="text-right tabular-nums">
                    {money(r.actualAmount ?? r.approvedAmount ?? r.estimatedTotal)}
                    <span className="block type-caption text-muted-foreground">
                      {r.actualAmount != null ? 'thực tế' : r.approvedAmount != null ? 'được duyệt' : 'dự kiến'}
                    </span>
                  </TableCell>
                  <TableCell className="whitespace-normal tabular-nums">
                    {r.neededBy ? formatDateTime(r.neededBy) : r.neededOn ? formatDate(r.neededOn) : '—'}
                  </TableCell>
                  <TableCell className="whitespace-normal pr-4">
                    <StatusBadge status={PROCUREMENT_STATUS_LABELS[r.status] ?? r.status} />
                    {waitingFor(r) && (
                      <span className="block type-caption text-muted-foreground">{`Chờ: ${waitingFor(r)}`}</span>
                    )}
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

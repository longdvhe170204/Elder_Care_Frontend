import { useCallback, useEffect, useMemo, useState } from 'react'
import { getCostsPeriods, getCostsStatements } from '@/api'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Field, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { DetailLayout } from '@/common/DetailLayout'
import { PageHeader } from '@/common/PageHeader'
import { SectionTabs } from '@/common/SectionTabs'
import { EmptyState } from '@/common/PageState'
import { FilterBar } from '@/common/FilterBar'
import { PermissionDeniedState } from '@/common/PageState'
import { ProblemAlert } from '@/common/ProblemAlert'
import { StatusBadge } from '@/common/StatusBadge'
import { usePermissions } from '@/common/permissions/permissions'
import { problemOf } from '@/common/problem'
import { StatementDetail } from './StatementDetail'
import { BillingSources } from './BillingSources'
import { PostFinalizationChanges } from './PostFinalizationChanges'
import { PurchaseRequests } from './PurchaseRequests'
import { ManualCostForm } from './ManualCostForm'
import { AccountingExport } from './AccountingExport'
import { controlClass, money, periodLabel, STATEMENT_STATUS } from './chargeLabels'
import { residentLabel, residentMatches, useResidentDirectory } from './useResidentDirectory'

// Bộ lọc trạng thái mở sẵn theo việc của vai trò (DESIGN.md mục 0: đổi nhóm lọc trong mẫu); vẫn chọn lại được.
const DEFAULT_FILTER = { OFFICE_STAFF: 'OPEN', NURSING_HOME_MANAGER: 'AWAITING_FINALIZATION', ACCOUNTANT: 'FINALIZED' }

// Việc tiếp theo của vai trò trên một bảng, chỉ suy ra từ trạng thái bảng (Q-306: không tự tính thêm).
function nextStep(role, row) {
  if (row.status === 'OPEN') return role === 'OFFICE_STAFF' ? 'Kiểm tra khoản, gửi chốt' : 'Hành chính đang chuẩn bị'
  if (row.status === 'AWAITING_FINALIZATION')
    return role === 'NURSING_HOME_MANAGER' ? 'Duyệt và chốt' : 'Chờ Quản lý viện chốt'
  return 'Đã chốt'
}

// 010 T019: chỉ đọc dữ liệu thật qua client sinh; không lập sẵn bảng, không tự chọn khoản.
// residentId, workspace, until (demo 2026-11-26): mở từ điều kiện (a) của Kết thúc lưu trú, vào thẳng Gom chi phí của người
// đó với khoảng ngày tự tính (BillingSources preset)
// statementId (demo 2026-11-26): mở từ nút Xử lý của thông báo bảng chi phí, hiện ngay bảng đó
export function ChargesPage({
  role,
  residentId = null,
  workspace: initialWorkspace = 'statements',
  until = null,
  statementId = null,
}) {
  const { status, can } = usePermissions()
  const canView = can('COST_ADJUSTMENT', 'VIEW')
  const [periods, setPeriods] = useState(null)
  const [periodId, setPeriodId] = useState('')
  const [rows, setRows] = useState(null)
  const [filter, setFilter] = useState(statementId ? 'ALL' : (DEFAULT_FILTER[role] ?? 'ALL'))
  const [search, setSearch] = useState('')
  const residents = useResidentDirectory()
  const [opened, setOpened] = useState(statementId)
  const [failure, setFailure] = useState(null)
  const [denied, setDenied] = useState(false)
  const [revision, setRevision] = useState(0)
  const [periodRevision, setPeriodRevision] = useState(0)
  const [announcement, setAnnouncement] = useState('')
  const [workspace, setWorkspace] = useState(initialWorkspace)
  const preset = useMemo(() => (residentId && until ? { residentId, until } : null), [residentId, until])
  const deny = useCallback(() => {
    setDenied(true)
    setPeriods(null)
    setRows(null)
    setOpened(null)
  }, [])

  useEffect(() => {
    if (status !== 'ready' || !canView) return
    let active = true
    getCostsPeriods()
      .then(({ data }) => {
        if (active) {
          setPeriods(data)
          setFailure(null)
        }
      })
      .catch((error) => {
        if (active) {
          if (error.status === 403) deny()
          else setFailure(problemOf(error))
        }
      })
    return () => {
      active = false
    }
  }, [status, canView, periodRevision, deny])

  useEffect(() => {
    if (!periodId || !canView || denied) return
    let active = true
    getCostsStatements({ query: { periodId: Number(periodId) } })
      .then(({ data }) => {
        if (active) {
          setRows(data)
          setFailure(null)
        }
      })
      .catch((error) => {
        if (active) {
          if (error.status === 403) deny()
          else {
            setRows([])
            setFailure(problemOf(error))
          }
        }
      })
    return () => {
      active = false
    }
  }, [periodId, revision, canView, denied, deny])

  if (denied || (status === 'ready' && !canView) || status === 'error') return <PermissionDeniedState label="Chi phí" />
  const visible = (rows ?? []).filter(
    (row) => (filter === 'ALL' || row.status === filter) && residentMatches(residents, row.residentId, search),
  )
  function changed(message) {
    setAnnouncement(message)
    setRevision((value) => value + 1)
  }

  // Các phần của màn là thanh tab (DESIGN.md 7.2 "Điều hướng phụ trong màn"), không còn nút thay cả trang.
  const canCreate = can('COST_ADJUSTMENT', 'CREATE')
  const tabs = [
    ['statements', 'Bảng chi phí'],
    ...(canCreate
      ? [
          ['sources', 'Gom chi phí'],
          ['manual', 'Khoản nhập tay'],
          ['changes', 'Biến động sau chốt'],
        ]
      : []),
    ...(can('PURCHASE_ON_BEHALF', 'VIEW') ? [['purchases', 'Đề nghị mua hộ']] : []),
  ]
  const active = tabs.some(([key]) => key === workspace) ? workspace : 'statements'
  const sections =
    tabs.length > 1 ? (
      <SectionTabs label="Các phần của màn Chi phí" tabs={tabs} value={active} onChange={setWorkspace} />
    ) : null

  if (active === 'purchases')
    return (
      <div className="flex flex-col gap-5">
        <PageHeader title="Chi phí">{sections}</PageHeader>
        <PurchaseRequests />
      </div>
    )

  if (active !== 'statements')
    return (
      <div className="space-y-4">
        <PageHeader title="Chi phí">{sections}</PageHeader>
        {active === 'sources' ? (
          <BillingSources onChanged={changed} preset={preset} />
        ) : active === 'manual' ? (
          <ManualCostForm onCreated={() => changed('Đã lập khoản nhập tay nháp.')} />
        ) : (
          <PostFinalizationChanges />
        )}
      </div>
    )

  return (
    <DetailLayout
      open={opened !== null}
      detailKey={opened}
      onClose={() => setOpened(null)}
      label="Chi tiết bảng chi phí"
      renderDetail={(titles) => (
        <StatementDetail key={opened} id={opened} onChanged={changed} onDenied={deny} {...titles} />
      )}
    >
      <PageHeader title="Chi phí" subtitle="Kiểm tra từng khoản, duyệt và chốt bảng chi phí theo kỳ.">
        {sections}
      </PageHeader>
      <Card className="p-4">
        <FilterBar>
          <Field>
            <FieldLabel htmlFor="charge-period">Kỳ chi phí</FieldLabel>
            <select
              id="charge-period"
              className={controlClass}
              value={periodId}
              disabled={!periods}
              onChange={(event) => {
                setPeriodId(event.target.value)
                setRows(null)
                setOpened(null)
              }}
            >
              <option value="">Chọn kỳ chi phí</option>
              {(periods ?? []).map((period) => (
                <option key={period.id} value={period.id}>
                  {periodLabel(period.month)}, {STATEMENT_STATUS[period.status]}
                </option>
              ))}
            </select>
          </Field>
          <Field>
            <FieldLabel htmlFor="charge-resident">Tên hoặc mã hồ sơ</FieldLabel>
            <Input
              id="charge-resident"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </Field>
        </FilterBar>
      </Card>
      {role === 'ACCOUNTANT' && can('PERIOD_CLOSING', 'CREATE') && <AccountingExport periodId={periodId} />}
      <p role="status" className="empty:hidden type-body-sm">
        {announcement}
      </p>
      <ProblemAlert problem={failure} />
      {failure && (
        <Button
          variant="outline"
          onClick={() => {
            setPeriodRevision((n) => n + 1)
            setRevision((n) => n + 1)
          }}
        >
          Thử lại
        </Button>
      )}
      {periods === null && !failure ? (
        <Skeleton className="h-24 w-full" />
      ) : !periods?.length ? (
        <EmptyState title="Chưa có kỳ chi phí để xem" />
      ) : !periodId ? (
        <EmptyState title="Chưa chọn kỳ chi phí" description="Chọn kỳ chi phí để xem các bảng của kỳ đó." />
      ) : (
        <>
          <ToggleGroup
            variant="filter"
            value={[filter]}
            onValueChange={(value) => {
              if (value[0]) setFilter(value[0])
            }}
            aria-label="Trạng thái bảng"
          >
            {Object.entries({ ALL: 'Tất cả', ...STATEMENT_STATUS }).map(([key, label]) => (
              <ToggleGroupItem key={key} value={key}>
                {label} {(rows ?? []).filter((r) => key === 'ALL' || r.status === key).length}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
          {rows === null ? (
            <Skeleton className="h-32 w-full" />
          ) : (
            <Card className="py-0">
              {visible.length === 0 ? (
                <p className="p-4 type-body-sm">
                  Không có bảng chi phí khớp bộ lọc. Bảng được lập cùng lệnh tạo khoản chi phí.
                </p>
              ) : (
                <Table aria-label="Bảng chi phí">
                  <TableHeader>
                    <TableRow>
                      <TableHead>Bảng, người cao tuổi</TableHead>
                      <TableHead>Loại bảng</TableHead>
                      <TableHead>Tổng</TableHead>
                      <TableHead>Trạng thái</TableHead>
                      <TableHead>Việc tiếp theo</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {visible.map((row) => (
                      <TableRow key={row.id} data-state={opened === row.id ? 'selected' : undefined}>
                        <TableCell>
                          <Button
                            variant="ghost"
                            aria-label={`Xem bảng #${row.id}`}
                            aria-pressed={opened === row.id}
                            onClick={() => setOpened(row.id)}
                          >
                            Bảng #{row.id}
                          </Button>
                          <p className="type-body-sm text-muted-foreground">
                            {residentLabel(residents, row.residentId)}
                          </p>
                        </TableCell>
                        <TableCell>
                          {row.statementType === 'REGULAR' ? 'Bảng thường' : 'Bảng bổ sung'}
                          {row.finalPeriod && <p className="type-body-sm">Kỳ cuối</p>}
                        </TableCell>
                        <TableCell className="tabular-nums">{money(row.total)}</TableCell>
                        <TableCell>
                          <StatusBadge status={STATEMENT_STATUS[row.status]} />
                        </TableCell>
                        <TableCell>{nextStep(role, row)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </Card>
          )}
        </>
      )}
    </DetailLayout>
  )
}

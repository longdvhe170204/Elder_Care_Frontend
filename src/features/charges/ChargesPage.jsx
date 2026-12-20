import { useCallback, useEffect, useMemo, useState } from 'react'
import { SearchIcon } from 'lucide-react'
import { getCostsPeriods, getCostsStatements, getPaymentNoticesPendingIssue } from '@/api'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { Field, FieldLabel } from '@/components/ui/field'
import { InputGroup, InputGroupAddon, InputGroupInput } from '@/components/ui/input-group'
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { PageHeader } from '@/common/PageHeader'
import { EmptyState } from '@/common/PageState'
import { PermissionDeniedState } from '@/common/PageState'
import { ProblemDialog } from '@/common/ProblemDialog'
import { ResultDialog } from '@/common/ResultDialog'
import { ResidentAvatar } from '@/common/ResidentAvatar'
import { StatusBadge } from '@/common/StatusBadge'
import { usePermissions } from '@/common/permissions/permissions'
import { problemOf } from '@/common/problem'
import { StatementBatchActions } from './StatementBatchActions'
import { StatementDetail } from './StatementDetail'
import { EndingCostsDialog } from './EndingCostsDialog'
import { BillingSources } from './BillingSources'
import { PostFinalizationChanges } from './PostFinalizationChanges'
import { PurchaseRequests } from './PurchaseRequests'
import { ManualCostForm } from './ManualCostForm'
import { AccountingExport } from './AccountingExport'
import { PaymentNotices } from '@/features/balance/PaymentNotices'
import { controlClass, money, periodLabel, STATEMENT_STATUS } from './chargeLabels'
import { ACTOR_LABEL, ROLE, nextStep } from './statementProgress'
import {
  residentCode,
  residentFullName,
  residentLabel,
  residentMatches,
  useResidentDirectory,
} from './useResidentDirectory'

// Thanh chia chi phí kỳ theo trạng thái bảng (DESIGN.md mục 5.2, 6.42.0): chỉ cộng tổng các bảng đang hiện của kỳ
const SEGMENTS = [
  { status: 'OPEN', tone: 'bg-(--chart-2)' },
  { status: 'AWAITING_FINALIZATION', tone: 'bg-(--warning-foreground)' },
  { status: 'FINALIZED', tone: 'bg-(--success-foreground)' },
]
const sumOf = (list) => list.reduce((sum, row) => sum + (row.total ?? 0), 0)

// Kỳ mở sẵn khi vào màn (BF-09, 2026-12-03): kỳ đã kết thúc gần nhất còn bảng chưa chốt; Kế toán làm việc sau chốt nên lấy
// kỳ đã kết thúc gần nhất. Danh sách kỳ máy chủ trả theo tháng giảm dần. Người dùng vẫn đổi kỳ được.
function defaultPeriod(periods, role) {
  if (!periods?.length) return ''
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' })
  const ended = periods.filter((period) => period.throughDate < today)
  const pick =
    role === ROLE.ACCOUNTANT
      ? ended[0]
      : (ended.find((period) => period.status !== 'FINALIZED') ??
        periods.find((period) => period.status !== 'FINALIZED'))
  return String((pick ?? periods[0]).id)
}

// Dòng phụ dưới tên: mã hồ sơ, rồi ghi chú chỉ khi khác bảng thường ("bảng bổ sung", "kỳ cuối"). Không hiện số bảng.
function subline(code, row) {
  const parts = [code]
  if (row.statementType !== 'REGULAR') parts.push('bảng bổ sung')
  if (row.finalPeriod) parts.push('kỳ cuối')
  const text = parts.filter(Boolean).join(', ')
  return text.charAt(0).toUpperCase() + text.slice(1)
}

// 010 T019: chỉ đọc dữ liệu thật qua client sinh; không lập sẵn bảng, không tự chọn khoản.
// residentId, workspace, until (demo 2026-11-26): mở từ điều kiện (a) của Kết thúc lưu trú, vào thẳng Gom chi phí của người
// đó với khoảng ngày tự tính (BillingSources preset)
// statementId (demo 2026-11-26): mở từ nút Xử lý của thông báo bảng chi phí, hiện ngay bảng đó
// periodId, purchaseId (kiểm thử 2026-12-15): mở từ Việc của tôi, đúng kỳ còn bảng chờ chốt hoặc đúng đề nghị mua hộ
const PAGE_SIZE = 8

export function ChargesPage({
  role,
  residentId = null,
  workspace: initialWorkspace = 'statements',
  until = null,
  statementId = null,
  periodId: initialPeriodId = null,
  purchaseId = null,
  onNavigate = null,
}) {
  const { status, can } = usePermissions()
  const canView = can('COST_ADJUSTMENT', 'VIEW')
  const [periods, setPeriods] = useState(null)
  const [periodId, setPeriodId] = useState(initialPeriodId ? String(initialPeriodId) : '')
  const [rows, setRows] = useState(null)
  // "Việc của tôi" mở sẵn cho Hành chính, Quản lý viện, Kế toán: chỉ bảng có việc tiếp theo thuộc vai trò đang đăng nhập
  const mine = Object.values(ROLE).includes(role)
  const [filter, setFilter] = useState(mine ? 'MINE' : 'ALL')
  // Bảng đã chốt còn chờ phát hành phiếu báo phí (Kế toán, Quản lý viện xem được); null: không biết
  const [noticePending, setNoticePending] = useState(null)
  const [search, setSearch] = useState('')
  const residents = useResidentDirectory()
  const [opened, setOpened] = useState(statementId)
  // Người cao tuổi đang mở popup chi phí kết thúc lưu trú mọi kỳ để Quản lý viện duyệt và chốt
  const [endingOf, setEndingOf] = useState(null)
  const openEndingCosts = useCallback((id) => {
    setOpened(null)
    setEndingOf(id)
  }, [])
  const [failure, setFailure] = useState(null)
  const [denied, setDenied] = useState(false)
  const [revision, setRevision] = useState(0)
  const [periodRevision, setPeriodRevision] = useState(0)
  const [announcement, setAnnouncement] = useState('')
  const [workspace, setWorkspace] = useState(initialWorkspace)
  const [picked, setPicked] = useState([])
  const [page, setPage] = useState(1)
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
          setPeriodId((current) => current || defaultPeriod(data, role))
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
  }, [status, canView, periodRevision, deny, role])

  const canSeeNotices = status === 'ready' && can('PAYMENT_NOTICE', 'VIEW')
  useEffect(() => {
    if (!canSeeNotices || !periodId || denied) return
    let active = true
    getPaymentNoticesPendingIssue()
      .then(({ data }) => {
        if (active) setNoticePending(new Set((data ?? []).map((item) => item.costStatementId)))
      })
      .catch(() => {
        // Không đọc được phiếu chờ phát hành: cột Việc tiếp theo chỉ nêu việc xuất file
        if (active) setNoticePending(null)
      })
    return () => {
      active = false
    }
  }, [canSeeNotices, periodId, revision, denied])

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
  const afterOf = (row) => ({
    exported: row?.progress?.exported,
    noticePending: noticePending ? noticePending.has(row?.id) : undefined,
  })
  const stepOf = (row) => nextStep(row, afterOf(row))
  const visible = (rows ?? []).filter(
    (row) =>
      (filter === 'ALL' || (filter === 'MINE' ? stepOf(row).actor === role : row.status === filter)) &&
      residentMatches(residents, row.residentId, search),
  )
  const mineCount = (rows ?? []).filter((row) => stepOf(row).actor === role).length
  function changed(message) {
    setAnnouncement(message)
    setRevision((value) => value + 1)
    // Lập khoản của tháng chưa có kỳ thì máy chủ tạo kỳ mới: đọc lại để ô Kỳ chi phí có ngay kỳ đó
    setPeriodRevision((value) => value + 1)
  }
  // Q-486: Quản lý viện duyệt và chốt nhiều bảng Chờ chốt; Hành chính gửi chốt nhiều bảng Đang mở (Q-555: không còn kiểm tra).
  // Người dùng tự chọn bảng.
  const batchActions = can('PERIOD_CLOSING', 'FINALIZE')
    ? ['FINALIZE']
    : role !== 'ACCOUNTANT' && can('PERIOD_CLOSING', 'UPDATE')
      ? ['SUBMIT']
      : []
  const batchStatus = batchActions.includes('FINALIZE') ? 'AWAITING_FINALIZATION' : 'OPEN'
  const pickable = batchActions.length ? (rows ?? []).filter((row) => row.status === batchStatus) : []
  const pickedRows = pickable.filter((row) => picked.includes(row.id))
  const totalPages = Math.max(1, Math.ceil(visible.length / PAGE_SIZE))
  const currentPage = Math.min(page, totalPages)
  const paged = visible.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE)
  const visiblePickable = batchActions.length ? paged.filter((row) => row.status === batchStatus) : []
  const allPagePicked = visiblePickable.length > 0 && visiblePickable.every((row) => picked.includes(row.id))
  const openedRow = (rows ?? []).find((row) => row.id === opened)
  const showAfterClosing = role === ROLE.ACCOUNTANT && (can('PERIOD_CLOSING', 'CREATE') || can('PAYMENT_NOTICE', 'VIEW'))
  const searchBox = (
    <InputGroup className="h-10 w-full border-2 border-foreground/60 bg-popover sm:w-85">
      <InputGroupAddon>
        <SearchIcon aria-hidden="true" />
      </InputGroupAddon>
      <InputGroupInput
        id="charge-resident"
        type="search"
        aria-label="Tìm theo tên, mã hồ sơ"
        placeholder="Gõ tên hoặc mã hồ sơ, ví dụ: Lan"
        value={search}
        onChange={(event) => {
          setSearch(event.target.value)
          setPage(1)
        }}
      />
    </InputGroup>
  )

  if (workspace === 'purchases' && can('PURCHASE_ON_BEHALF', 'VIEW'))
    return (
      <div className="flex flex-col gap-5">
        <PageHeader title="Đề nghị mua hộ" />
        <Button variant="outline" onClick={() => setWorkspace('statements')}>
          Về bảng chi phí
        </Button>
        <PurchaseRequests initialId={purchaseId} />
      </div>
    )

  if (workspace !== 'statements' && can('COST_ADJUSTMENT', 'CREATE'))
    return (
      <div className="space-y-4">
        <PageHeader
          title={
            workspace === 'sources'
              ? 'Gom chi phí phát sinh'
              : workspace === 'manual'
                ? 'Lập khoản nhập tay'
                : 'Biến động sau chốt'
          }
        />
        <Button variant="outline" onClick={() => setWorkspace('statements')}>
          Về bảng chi phí
        </Button>
        {workspace === 'sources' ? (
          <BillingSources onChanged={changed} preset={preset} />
        ) : workspace === 'manual' ? (
          <ManualCostForm onCreated={() => changed('Đã lập khoản nhập tay nháp.')} />
        ) : (
          <PostFinalizationChanges />
        )}
      </div>
    )

  return (
    <div className="mx-auto flex w-full max-w-[1600px] flex-col gap-5">
      <PageHeader
        title="Chi phí"
        subtitle="Hành chính gửi chốt bảng, Quản lý viện duyệt và chốt, Kế toán xuất file và phát hành phiếu báo phí."
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            {can('COST_ADJUSTMENT', 'CREATE') && (
              <>
                <Button onClick={() => setWorkspace('sources')}>Gom chi phí phát sinh</Button>
                <Button variant="tonal" onClick={() => setWorkspace('manual')}>
                  Lập khoản nhập tay
                </Button>
                <Button variant="tonal" onClick={() => setWorkspace('changes')}>
                  Biến động sau chốt
                </Button>
              </>
            )}
            {can('COST_ADJUSTMENT', 'CREATE') && can('PURCHASE_ON_BEHALF', 'VIEW') && (
              <span aria-hidden="true" className="h-6 w-px bg-border" />
            )}
            {can('PURCHASE_ON_BEHALF', 'VIEW') && (
              <Button variant="tonal" onClick={() => setWorkspace('purchases')}>
                Đề nghị mua hộ
              </Button>
            )}
          </div>
          {!showAfterClosing && searchBox}
        </div>
      </PageHeader>
      <Card role="region" aria-label="Tổng quan kỳ chi phí" className="gap-3 p-4">
        <div className="flex flex-wrap items-center gap-x-8 gap-y-3">
          <Field className="w-full sm:w-60">
            <FieldLabel htmlFor="charge-period">Kỳ chi phí</FieldLabel>
            <select
              id="charge-period"
              className={controlClass}
              value={periodId}
              disabled={!periods}
              onChange={(event) => {
                // Chọn lại đúng kỳ đang mở: giữ danh sách (xóa rows thì effect không chạy lại vì periodId không đổi)
                if (event.target.value === periodId) return
                setPeriodId(event.target.value)
                setRows(null)
                setOpened(null)
                setPicked([])
                setPage(1)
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
          {periodId && rows && (
            <div>
              <p className="type-caption text-muted-foreground">Tổng chi phí kỳ này</p>
              <p className="type-metric tabular-nums">{money(sumOf(rows))}</p>
            </div>
          )}
        </div>
        {periodId && rows && (
          <>
            {sumOf(rows) > 0 && (
              <div
                role="img"
                aria-label="Chi phí kỳ chia theo trạng thái"
                className="flex h-2.5 overflow-hidden rounded-full bg-muted"
              >
                {SEGMENTS.map(({ status: key, tone }) => {
                  const part = sumOf(rows.filter((r) => r.status === key))
                  return part > 0 ? (
                    <span key={key} className={tone} style={{ width: `${(part / sumOf(rows)) * 100}%` }} />
                  ) : null
                })}
              </div>
            )}
            <ul aria-label="Chi phí kỳ theo trạng thái" className="flex flex-wrap gap-x-6 gap-y-2 type-body-sm">
              {SEGMENTS.map(({ status: key, tone }) => {
                const list = rows.filter((r) => r.status === key)
                return (
                  <li key={key} className="flex items-center gap-2">
                    <span aria-hidden="true" className={`size-2.5 rounded-sm ${tone}`} />
                    <span className="type-label">
                      {STATEMENT_STATUS[key]} {list.length} bảng, {money(sumOf(list))}
                    </span>
                  </li>
                )
              })}
            </ul>
          </>
        )}
      </Card>
      {showAfterClosing && (
        <section aria-label="Việc sau chốt" className="flex flex-col gap-3">
          <h2 className="type-title">Việc sau chốt</h2>
          <p className="type-body-sm text-muted-foreground">
            Bảng Quản lý viện đã chốt đã trừ vào số dư. Xuất file cho kế toán và phát hành phiếu báo phí để người thân
            xem, tải trên cổng.
          </p>
          <div className="grid gap-4 lg:grid-cols-[minmax(0,22rem)_1fr]">
            {can('PERIOD_CLOSING', 'CREATE') && (
              <AccountingExport periodId={periodId} onExported={() => changed('Đã xuất file kế toán.')} />
            )}
            {can('PAYMENT_NOTICE', 'VIEW') && (
              <PaymentNotices onIssued={(_, message) => changed(message || 'Đã phát hành phiếu báo phí.')} />
            )}
          </div>
        </section>
      )}
      <ResultDialog open={!!announcement} title="Thông báo" onClose={() => setAnnouncement('')}>
        <span className="whitespace-pre-line">{announcement}</span>
        {filter === 'MINE' && /^Đã gửi/.test(announcement) && (
          <Button
            variant="link"
            size="sm"
            className="h-auto p-0"
            onClick={() => {
              setAnnouncement('')
              setFilter('AWAITING_FINALIZATION')
              setPage(1)
            }}
          >
            Xem Chờ chốt
          </Button>
        )}
      </ResultDialog>
      <ProblemDialog problem={failure} />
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
          <div className="flex flex-wrap items-center justify-between gap-3">
            <ToggleGroup
              variant="filter"
              value={[filter]}
              onValueChange={(value) => {
                if (value[0]) {
                  setFilter(value[0])
                  setPage(1)
                }
              }}
              aria-label="Trạng thái bảng"
            >
              {Object.entries({
                ...(mine && { MINE: `Việc của tôi (${mineCount})` }),
                ALL: 'Tất cả',
                ...STATEMENT_STATUS,
              }).map(([key, label]) => (
                <ToggleGroupItem key={key} value={key}>
                  {label}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
            {showAfterClosing && searchBox}
          </div>
          {batchActions.length > 0 && pickable.length > 0 && (
            <StatementBatchActions
              actions={batchActions}
              rows={pickable}
              selected={pickedRows.map((row) => row.id)}
              labelOf={(id) => {
                const row = (rows ?? []).find((item) => item.id === id)
                return row ? residentFullName(residents, row.residentId) || residentLabel(residents, row.residentId) : ''
              }}
              onChanged={(message) => {
                setPicked([])
                changed(message)
              }}
            />
          )}
          {rows === null ? (
            <Skeleton className="h-32 w-full" />
          ) : visible.length === 0 ? (
            <Card className="py-0">
              <p className="p-4 type-body-sm">
                {filter === 'MINE'
                  ? `Kỳ này không còn bảng nào chờ ${ACTOR_LABEL[role]}. Chọn Tất cả để xem mọi bảng.`
                  : 'Không có bảng chi phí khớp bộ lọc. Bảng được lập cùng lệnh tạo khoản chi phí.'}
              </p>
            </Card>
          ) : (
            <Table variant="grid" aria-label="Bảng chi phí">
              <TableHeader>
                <TableRow>
                  {batchActions.length > 0 && pickable.length > 0 && (
                    <TableHead className="w-10">
                      <Checkbox
                        aria-label="Chọn tất cả bảng trên trang"
                        checked={allPagePicked}
                        disabled={visiblePickable.length === 0}
                        onCheckedChange={(checked) => {
                          const pageIds = visiblePickable.map((row) => row.id)
                          setPicked((current) =>
                            checked
                              ? [...new Set([...current, ...pageIds])]
                              : current.filter((value) => !pageIds.includes(value)),
                          )
                        }}
                      />
                    </TableHead>
                  )}
                  <TableHead className="min-w-52">Người cao tuổi</TableHead>
                  <TableHead className="w-36 text-right">Tổng</TableHead>
                  <TableHead className="w-32">Trạng thái</TableHead>
                  <TableHead className="min-w-52">Việc tiếp theo</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {paged.map((row) => {
                  const name = residentFullName(residents, row.residentId) || residentLabel(residents, row.residentId)
                  const step = stepOf(row)
                  return (
                    <TableRow key={row.id} data-state={opened === row.id ? 'selected' : undefined}>
                      {batchActions.length > 0 && pickable.length > 0 && (
                        <TableCell>
                          {row.status === batchStatus && (
                            <Checkbox
                              aria-label={`Chọn bảng của ${name}`}
                              checked={picked.includes(row.id)}
                              onCheckedChange={(checked) =>
                                setPicked((current) =>
                                  checked ? [...current, row.id] : current.filter((value) => value !== row.id),
                                )
                              }
                            />
                          )}
                        </TableCell>
                      )}
                      <TableCell>
                        <div className="flex items-center gap-3">
                          <ResidentAvatar
                            name={residentFullName(residents, row.residentId)}
                            code={String(row.residentId)}
                            className="size-9 type-label"
                          />
                          <div className="min-w-0">
                            <Button
                              variant="ghost"
                              className="type-card-title h-auto px-2 py-0.5 text-left whitespace-normal"
                              aria-label={`Xem bảng của ${name}`}
                              aria-pressed={opened === row.id}
                              onClick={() => setOpened(row.id)}
                            >
                              {name}
                            </Button>
                            <p className="type-caption px-2 text-muted-foreground">
                              {subline(residentCode(residents, row.residentId), row)}
                            </p>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell className="type-card-title text-right tabular-nums">{money(row.total)}</TableCell>
                      <TableCell>
                        <StatusBadge status={STATEMENT_STATUS[row.status]} />
                      </TableCell>
                      <TableCell>
                        {step.done ? (
                          <span className="type-body-sm text-muted-foreground">{step.text}</span>
                        ) : (
                          <div className={step.actor === role ? 'type-label' : 'type-body-sm'}>
                            <span className="block type-caption text-muted-foreground">
                              {step.actor === role ? 'Việc của bạn' : ACTOR_LABEL[step.actor]}
                            </span>
                            {step.text}
                          </div>
                        )}
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          )}
          {totalPages > 1 && (
            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 type-body-sm">
              <p className="text-muted-foreground">
                Trang {currentPage} / {totalPages} ({visible.length} bảng)
              </p>
              <div className="flex items-center gap-2">
                <Button variant="outline" size="sm" disabled={currentPage <= 1} onClick={() => setPage(currentPage - 1)}>
                  Trước
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={currentPage >= totalPages}
                  onClick={() => setPage(currentPage + 1)}
                >
                  Sau
                </Button>
              </div>
            </div>
          )}
        </>
      )}
      <Sheet open={opened !== null} onOpenChange={(next) => !next && setOpened(null)}>
        <SheetContent side="center" className="overflow-y-auto p-6 sm:max-w-2xl [&_[data-slot=sheet-title]]:pr-8">
          {opened !== null && (
            <StatementDetail
              key={opened}
              id={opened}
              residents={residents}
              onChanged={changed}
              onDenied={deny}
              onOpenBalance={onNavigate ? (id) => onNavigate('balance', { residentId: id, focus: 'resident' }) : null}
              onEndingCosts={can('PERIOD_CLOSING', 'FINALIZE') ? openEndingCosts : null}
              after={afterOf(openedRow)}
              Title={SheetTitle}
              Description={SheetDescription}
            />
          )}
        </SheetContent>
      </Sheet>
      {endingOf !== null && (
        <EndingCostsDialog
          approve
          residentId={endingOf}
          residentName={residentLabel(residents, endingOf)}
          onClose={() => setEndingOf(null)}
          onChanged={changed}
        />
      )}
    </div>
  )
}

import { useCallback, useEffect, useRef, useState } from 'react'
import { cn } from 'cn'
import { getContracts } from '@/api'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Field, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { DetailLayout } from '@/common/DetailLayout'
import { FilterBar } from '@/common/FilterBar'
import { PageHeader } from '@/common/PageHeader'
import { PermissionDeniedState } from '@/common/PageState'
import { Pager } from '@/common/Pager'
import { ProblemAlert } from '@/common/ProblemAlert'
import { StatusBadge } from '@/common/StatusBadge'
import { formatDate } from '@/common/dateTime'
import { usePermissions } from '@/common/permissions/permissions'
import { problemOf } from '@/common/problem'
import { loadResidentProfiles } from '@/common/residentProfiles'
import { CONTRACT_STATUS, RESIDENCE_TYPES, labelOf, plain } from './admissionLabels'
import { ContractDetail, ContractSheet } from './ContractParts'

// Hợp đồng (004 T038; US3, US4, FR-019 → FR-031): bảng hợp đồng lọc theo trạng thái kèm số đếm, khung chi tiết có lệnh theo
// allowedCommands của hợp đồng (DESIGN.md mục 5, 7.2 detail-panel). Hành chính lập, Quản lý viện xem và duyệt, Kế toán xem
// theo Phụ lục 27 dòng "Tiếp nhận, hợp đồng, đặt cọc"; trường tài chính bị bỏ theo hiddenFields.

const FILTERS = [
  ['DRAFT', 'Nháp', ['DRAFT']],
  ['ACTIVE', 'Hiệu lực', ['ACTIVE']],
  ['DONE', 'Đã xong', ['ENDED', 'TERMINATED', 'CANCELLED']],
]

// Mỗi trang 10 hợp đồng như màn Điều chỉnh hợp đồng
const PAGE_SIZE = 10

// contractId: mở từ thông báo nhắc hợp đồng sắp hết hạn, quá hạn (demo 2026-11-25), chọn sẵn bộ lọc và mở chi tiết
export function ContractsPage({ contractId = null } = {}) {
  const { can } = usePermissions()
  // Mặc định mở nhóm Hiệu lực, nhóm hay dùng nhất (kiểm thử 2026-12-20)
  const [filter, setFilter] = useState('ACTIVE')
  const [contracts, setContracts] = useState(null)
  const [failure, setFailure] = useState(null)
  const [opened, setOpened] = useState(contractId)
  const [sheet, setSheet] = useState(null)
  const [announcement, setAnnouncement] = useState('')
  const [names, setNames] = useState({})
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(0)
  const requested = useRef(new Set())

  // Tên của cả danh sách tra một lần (GET /residents), người không có trong đó mới gọi riêng
  const loadNames = useCallback((rows) => {
    const ids = [...new Set(rows.map((c) => c.residentId))].filter((id) => !requested.current.has(id))
    if (!ids.length) return
    for (const id of ids) requested.current.add(id)
    loadResidentProfiles(ids).then((found) =>
      setNames((n) => ({
        ...n,
        ...Object.fromEntries(Object.entries(found).map(([id, profile]) => [id, profile.personalInfo?.fullName])),
      })),
    )
  }, [])

  const load = useCallback(
    () =>
      getContracts({ query: {} })
        .then(({ data }) => {
          setContracts(data)
          setFailure(null)
          const target = contractId && data.find((c) => c.id === contractId)
          if (target) setFilter(FILTERS.find(([, , statuses]) => statuses.includes(target.status))[0])
          loadNames(data)
        })
        .catch((e) => {
          setContracts([])
          setFailure(problemOf(e))
        }),
    [loadNames, contractId],
  )

  useEffect(() => {
    load()
  }, [load])

  if (failure?.status === 403) return <PermissionDeniedState label="Hợp đồng" />

  const nameOf = (c) => names[c.residentId] ?? `Người cao tuổi mã ${c.residentId}`
  const statusesOf = (key) => FILTERS.find(([k]) => k === key)[2]
  // Ô tìm khớp họ tên người cao tuổi (không phân biệt dấu, hoa thường) hoặc mã hợp đồng, trong nhóm đang chọn
  const term = plain(query.trim())
  const inGroup = (contracts ?? []).filter((c) => statusesOf(filter).includes(c.status))
  const rows = inGroup.filter((c) => !term || plain(nameOf(c)).includes(term) || plain(c.contractNumber).includes(term))
  const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE))
  const shownPage = Math.min(page, pages - 1)
  const pageRows = rows.slice(shownPage * PAGE_SIZE, (shownPage + 1) * PAGE_SIZE)
  const current = (contracts ?? []).find((c) => c.id === opened)

  function changed(message) {
    setAnnouncement(message)
    load()
  }

  return (
    <DetailLayout
      open={!!current}
      detailKey={opened}
      onClose={() => setOpened(null)}
      label="Chi tiết hợp đồng"
      popup="xl"
      renderDetail={(titles) => (
        <ContractDetail
          key={opened}
          contract={current}
          residentName={nameOf(current)}
          canUpdate={can('ADMISSION_CONTRACT_DEPOSIT', 'UPDATE')}
          onChanged={changed}
          onEdit={(contract) => setSheet({ contract })}
          {...titles}
        />
      )}
    >
      <PageHeader
        title="Hợp đồng"
        subtitle="Hợp đồng lưu trú, điều khoản, đặt cọc và phụ lục của từng người cao tuổi."
        aside={
          can('ADMISSION_CONTRACT_DEPOSIT', 'CREATE') && (
            <Button className="h-11" onClick={() => setSheet({})}>
              Lập hợp đồng
            </Button>
          )
        }
      />
      {sheet && (
        <ContractSheet
          contract={sheet.contract}
          residentName={sheet.contract ? nameOf(sheet.contract) : null}
          onClose={() => setSheet(null)}
          onDone={(message) => {
            setSheet(null)
            changed(message)
          }}
        />
      )}
      <ToggleGroup
        variant="filter"
        size="lg"
        value={[filter]}
        onValueChange={(n) => n[0] && (setPage(0), setFilter(n[0]))}
        aria-label="Lọc hợp đồng theo trạng thái"
      >
        {FILTERS.map(([key, label, statuses]) => (
          <ToggleGroupItem key={key} value={key} className="h-11 px-4">
            {`${label} ${(contracts ?? []).filter((c) => statuses.includes(c.status)).length}`}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      <FilterBar>
        <Field>
          <FieldLabel htmlFor="contract-search">Tìm hợp đồng</FieldLabel>
          <Input
            id="contract-search"
            type="search"
            value={query}
            onChange={(e) => (setPage(0), setQuery(e.target.value))}
            placeholder="Họ tên người cao tuổi hoặc mã hợp đồng"
          />
        </Field>
      </FilterBar>
      <p role="status" className="empty:hidden type-body-sm">
        {announcement}
      </p>
      <ProblemAlert problem={failure} />
      {contracts === null ? (
        <Skeleton className="h-24 w-full" />
      ) : rows.length === 0 ? (
        !failure && (
          <p className="type-body-sm text-muted-foreground">
            {inGroup.length > 0 ? 'Không có hợp đồng nào khớp ô tìm.' : 'Không có hợp đồng nào trong nhóm này.'}
          </p>
        )
      ) : (
        <Card className="py-0">
          <Table aria-label="Hợp đồng">
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="pl-4">Người cao tuổi</TableHead>
                <TableHead>Loại lưu trú</TableHead>
                <TableHead>Thời gian</TableHead>
                <TableHead className="pr-4">Trạng thái</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {pageRows.map((c) => (
                <TableRow
                  key={c.id}
                  className={cn('cursor-pointer', c.id === opened && 'bg-accent/40')}
                  onClick={() => setOpened(c.id)}
                >
                  <TableCell className="whitespace-normal pl-4">
                    <button
                      type="button"
                      className="text-left underline-offset-4 hover:underline"
                      aria-pressed={c.id === opened}
                      onClick={() => setOpened(c.id)}
                    >
                      {nameOf(c)}
                    </button>
                    <span className="block type-caption text-muted-foreground">{c.contractNumber}</span>
                  </TableCell>
                  <TableCell className="whitespace-normal">{labelOf(RESIDENCE_TYPES, c.currentResidenceType ?? c.residenceType)}</TableCell>
                  <TableCell className="whitespace-normal tabular-nums">
                    {`Từ ${formatDate(c.startDate)}${(c.currentEndDate ?? c.endDate) ? ` đến ${formatDate(c.currentEndDate ?? c.endDate)}` : ''}`}
                    {c.overdueSince && (
                      <span className="block type-caption text-destructive">{`Quá hạn từ ${formatDate(c.overdueSince)}`}</span>
                    )}
                  </TableCell>
                  <TableCell className="pr-4">
                    <StatusBadge status={CONTRACT_STATUS[c.status] ?? c.status} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      )}
      <Pager page={shownPage} pages={pages} setPage={setPage} label="Trang hợp đồng" />
    </DetailLayout>
  )
}

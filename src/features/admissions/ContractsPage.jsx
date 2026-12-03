import { useCallback, useEffect, useRef, useState } from 'react'
import { Search } from 'lucide-react'
import { getContracts, getResidentsById } from '@/api'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { PageHeader } from '@/common/PageHeader'
import { PermissionDeniedState } from '@/common/PageState'
import { ProblemAlert } from '@/common/ProblemAlert'
import { StatusBadge } from '@/common/StatusBadge'
import { formatDate } from '@/common/dateTime'
import { usePermissions } from '@/common/permissions/permissions'
import { problemOf } from '@/common/problem'
import { CONTRACT_STATUS, RESIDENCE_TYPES, labelOf } from './admissionLabels'
import { ContractDetail, ContractSheet } from './ContractParts'

// Hợp đồng (004 T038; US3, US4, FR-019 → FR-031): bảng hợp đồng lọc theo trạng thái kèm số đếm, tìm theo tên người cao
// tuổi hoặc số hợp đồng, phân trang; chi tiết mở bằng popup giữa màn (chủ dự án yêu cầu 2026-12-03, như màn Hồ sơ tiếp
// nhận) có lệnh theo allowedCommands của hợp đồng. Hành chính lập, Quản lý viện xem và duyệt, Kế toán xem theo Phụ lục 27
// dòng "Tiếp nhận, hợp đồng, đặt cọc"; trường tài chính bị bỏ theo hiddenFields.

const FILTERS = [
  ['DRAFT', 'Nháp', ['DRAFT']],
  ['ACTIVE', 'Hiệu lực', ['ACTIVE']],
  ['DONE', 'Đã xong', ['ENDED', 'TERMINATED', 'CANCELLED']],
]
const PAGE_SIZE = 10

// Bỏ dấu, chữ thường để tìm "le thi cuc" ra "Lê Thị Cúc"
const plain = (text) =>
  (text ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()

// contractId: mở từ thông báo nhắc hợp đồng sắp hết hạn, quá hạn (demo 2026-11-25), chọn sẵn bộ lọc và mở chi tiết
export function ContractsPage({ contractId = null } = {}) {
  const { can } = usePermissions()
  const [filter, setFilter] = useState('DRAFT')
  const [contracts, setContracts] = useState(null)
  const [failure, setFailure] = useState(null)
  const [opened, setOpened] = useState(contractId)
  const [sheet, setSheet] = useState(null)
  const [announcement, setAnnouncement] = useState('')
  const [names, setNames] = useState({})
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(0)
  const requested = useRef(new Set())

  const loadNames = useCallback((rows) => {
    for (const id of new Set(rows.map((c) => c.residentId))) {
      if (requested.current.has(id)) continue
      requested.current.add(id)
      getResidentsById({ path: { id } })
        .then(({ data }) => setNames((n) => ({ ...n, [id]: data.personalInfo?.fullName })))
        .catch(() => {})
    }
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
  const needle = plain(query.trim())
  const rows = (contracts ?? [])
    .filter((c) => statusesOf(filter).includes(c.status))
    .filter((c) => !needle || plain(`${nameOf(c)} ${c.contractNumber ?? ''}`).includes(needle))
  const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE))
  const shownPage = Math.min(page, pages - 1)
  const from = shownPage * PAGE_SIZE
  const pageRows = rows.slice(from, from + PAGE_SIZE)
  const current = (contracts ?? []).find((c) => c.id === opened)

  function changed(message) {
    setAnnouncement(message)
    load()
  }

  return (
    <div className="mx-auto flex w-full max-w-[1600px] flex-col gap-5">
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
      <Sheet open={!!current} onOpenChange={(open) => !open && setOpened(null)}>
        <SheetContent side="center" className="gap-0 p-0 sm:max-w-3xl">
          {current && (
            <ContractDetail
              key={opened}
              framed
              contract={current}
              residentName={nameOf(current)}
              canUpdate={can('ADMISSION_CONTRACT_DEPOSIT', 'UPDATE')}
              onChanged={changed}
              // form sửa là popup riêng: đóng chi tiết để không chồng hai popup
              onEdit={(contract) => {
                setOpened(null)
                setSheet({ contract })
              }}
              Title={SheetTitle}
              Description={SheetDescription}
            />
          )}
        </SheetContent>
      </Sheet>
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
      <p role="status" className="empty:hidden type-body-sm">
        {announcement}
      </p>
      <ProblemAlert problem={failure} />
      <Card className="gap-0 py-0">
        <div className="p-4">
          <div className="relative md:max-w-sm">
            <Search
              aria-hidden
              className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
            />
            <Input
              type="search"
              className="h-11 pl-9"
              placeholder="Tìm theo tên người cao tuổi, số hợp đồng..."
              aria-label="Tìm theo tên người cao tuổi, số hợp đồng"
              value={query}
              onChange={(e) => (setPage(0), setQuery(e.target.value))}
            />
          </div>
        </div>
        {contracts === null ? (
          <Skeleton className="m-4 h-24" />
        ) : rows.length === 0 ? (
          !failure && (
            <p className="border-t p-4 type-body-sm text-muted-foreground">
              {needle ? 'Không có hợp đồng nào khớp từ khóa.' : 'Không có hợp đồng nào trong nhóm này.'}
            </p>
          )
        ) : (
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
                <TableRow key={c.id} className={c.id === opened ? 'bg-accent/40' : undefined}>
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
                  <TableCell className="whitespace-normal">{labelOf(RESIDENCE_TYPES, c.residenceType)}</TableCell>
                  <TableCell className="whitespace-normal tabular-nums">
                    {`Từ ${formatDate(c.startDate)}${c.endDate ? ` đến ${formatDate(c.endDate)}` : ''}`}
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
        )}
        {pages > 1 && (
          <nav
            aria-label="Phân trang hợp đồng"
            className="flex flex-wrap items-center justify-between gap-3 border-t p-4"
          >
            <span className="type-caption tabular-nums text-muted-foreground">
              {from + 1}–{Math.min(from + PAGE_SIZE, rows.length)} trên {rows.length} hợp đồng
            </span>
            <div className="flex items-center gap-2">
              <Button variant="outline" className="h-11" disabled={shownPage === 0} onClick={() => setPage(shownPage - 1)}>
                Trước
              </Button>
              <span className="type-caption tabular-nums">
                Trang {shownPage + 1} / {pages}
              </span>
              <Button
                variant="outline"
                className="h-11"
                disabled={shownPage >= pages - 1}
                onClick={() => setPage(shownPage + 1)}
              >
                Sau
              </Button>
            </div>
          </nav>
        )}
      </Card>
    </div>
  )
}

import { Fragment, useCallback, useEffect, useState } from 'react'
import { SearchIcon } from 'lucide-react'
import { getServices } from '@/api'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Field, FieldLabel } from '@/components/ui/field'
import { InputGroup, InputGroupAddon, InputGroupInput } from '@/components/ui/input-group'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { DetailLayout } from '@/common/DetailLayout'
import { PageHeader } from '@/common/PageHeader'
import { PermissionDeniedState } from '@/common/PageState'
import { ProblemAlert } from '@/common/ProblemAlert'
import { StatusBadge } from '@/common/StatusBadge'
import { formatDate } from '@/common/dateTime'
import { usePermissions } from '@/common/permissions/permissions'
import { problemOf } from '@/common/problem'
import { SELECT, SERVICE_BILLING_PERIODS, SERVICE_TYPES, labelOf, money } from './admissionLabels'
import { ServiceDetail, ServiceSheet } from './ServiceParts'

// Dịch vụ, đơn giá (004 T068; US9, FR-034 → FR-036): Quản lý viện cấu hình, Hành chính xem (Phụ lục 27 dòng "Dịch vụ,
// đơn giá"). Bảng danh mục, khung chi tiết có phiên bản đơn giá và hợp đồng lệch giá.
// Phương án A (chủ dự án chọn 2026-11-29): ô tìm, lọc loại, tab trạng thái, bảng nhóm theo loại có cột đơn giá hiện hành
// (currentUnitPrice, currentPriceFrom của GET /services); mỗi dòng ghi trạng thái.

const TABS = [
  ['ACTIVE', 'Hiệu lực'],
  ['INACTIVE', 'Ngừng hiệu lực'],
  ['ALL', 'Tất cả'],
]

// So khớp không phân biệt hoa thường, bỏ dấu tiếng Việt
const fold = (text) =>
  String(text ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()

// Đơn vị ghi một lần; chỉ thêm kỳ tính khi khác đơn vị ("đêm, kỳ ngày")
function perLabel(service) {
  const period = labelOf(SERVICE_BILLING_PERIODS, service.billingPeriod)
  const same = ['OCCURRENCE', 'UNIT'].includes(service.billingPeriod) || period.toLowerCase() === service.unit
  return same ? service.unit : `${service.unit}, kỳ ${period.toLowerCase()}`
}

export function ServicesPage() {
  const { can } = usePermissions()
  const [services, setServices] = useState(null)
  const [failure, setFailure] = useState(null)
  const [opened, setOpened] = useState(null)
  const [sheet, setSheet] = useState(null)
  const [announcement, setAnnouncement] = useState('')
  const [query, setQuery] = useState('')
  const [type, setType] = useState('')
  const [tab, setTab] = useState('ACTIVE')

  const load = useCallback(
    () =>
      getServices({ query: {} })
        .then(({ data }) => {
          setServices(data)
          setFailure(null)
        })
        .catch((e) => {
          setServices([])
          setFailure(problemOf(e))
        }),
    [],
  )

  useEffect(() => {
    load()
  }, [load])

  if (failure?.status === 403) return <PermissionDeniedState label="Dịch vụ, đơn giá" />

  const current = (services ?? []).find((s) => s.id === opened)
  const q = fold(query.trim())
  const shown = (services ?? []).filter(
    (s) =>
      (tab === 'ALL' || (tab === 'ACTIVE') === (s.status === 'ACTIVE')) &&
      (!type || s.type === type) &&
      (!q || fold(s.name).includes(q)),
  )
  const groups = SERVICE_TYPES.map(([value, label]) => ({
    value,
    label,
    items: shown.filter((s) => s.type === value),
  })).filter((group) => group.items.length > 0)

  function changed(message) {
    setAnnouncement(message)
    load()
  }

  return (
    <DetailLayout
      open={!!current}
      detailKey={opened}
      onClose={() => setOpened(null)}
      label="Chi tiết dịch vụ"
      renderDetail={(titles) => (
        <ServiceDetail
          key={opened}
          service={current}
          canUpdate={can('SERVICE_PRICE', 'UPDATE')}
          onChanged={changed}
          onEdit={(service) => setSheet({ service })}
          {...titles}
        />
      )}
    >
      <PageHeader
        title="Dịch vụ, đơn giá"
        subtitle="Danh mục dịch vụ và các phiên bản đơn giá; hợp đồng ghi đơn giá tại lúc ký."
        aside={
          can('SERVICE_PRICE', 'CREATE') && (
            <Button className="h-11" onClick={() => setSheet({})}>
              Tạo dịch vụ
            </Button>
          )
        }
      />
      {sheet && (
        <ServiceSheet
          service={sheet.service}
          onClose={() => setSheet(null)}
          onDone={(message) => {
            setSheet(null)
            changed(message)
          }}
        />
      )}
      <p role="status" className="empty:hidden type-body-sm">
        {announcement}
      </p>
      <ProblemAlert problem={failure} />
      {services === null ? (
        <Skeleton className="h-24 w-full" />
      ) : services.length === 0 ? (
        !failure && <p className="type-body-sm text-muted-foreground">Chưa có dịch vụ nào trong danh mục.</p>
      ) : (
        <>
          <div className="flex flex-wrap items-end gap-3">
            <InputGroup className="h-10 w-full bg-popover sm:w-80">
              <InputGroupAddon>
                <SearchIcon aria-hidden="true" />
              </InputGroupAddon>
              <InputGroupInput
                type="search"
                aria-label="Tìm dịch vụ"
                placeholder="Gõ tên dịch vụ"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
              />
            </InputGroup>
            <Field className="w-full sm:w-56">
              <FieldLabel htmlFor="service-type-filter">Loại</FieldLabel>
              <select
                id="service-type-filter"
                className={SELECT}
                value={type}
                onChange={(event) => setType(event.target.value)}
              >
                <option value="">Tất cả</option>
                {SERVICE_TYPES.map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          <ToggleGroup
            variant="filter"
            aria-label="Trạng thái dịch vụ"
            value={[tab]}
            onValueChange={(next) => next[0] && setTab(next[0])}
          >
            {TABS.map(([value, label]) => (
              <ToggleGroupItem key={value} value={value}>
                {label}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
          {shown.length === 0 ? (
            <Card className="py-0">
              <p className="p-4 type-body-sm text-muted-foreground">Không có dịch vụ khớp bộ lọc.</p>
            </Card>
          ) : (
            <Table variant="grid" aria-label="Danh mục dịch vụ">
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead>Dịch vụ</TableHead>
                  <TableHead>Tính theo</TableHead>
                  <TableHead className="text-right">Đơn giá hiện hành</TableHead>
                  <TableHead>Trạng thái</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {groups.map((group) => (
                  <Fragment key={group.value}>
                    <TableRow className="bg-muted hover:bg-muted">
                      <TableCell colSpan={4}>
                        <span className="type-card-title">{group.label}</span>
                        <span className="ml-2 type-caption text-muted-foreground">{`${group.items.length} dịch vụ`}</span>
                      </TableCell>
                    </TableRow>
                    {group.items.map((s) => (
                      <TableRow key={s.id} className={s.id === opened ? 'bg-accent/40' : undefined}>
                        <TableCell className="whitespace-normal">
                          <button
                            type="button"
                            className="type-card-title text-left underline-offset-4 hover:underline"
                            aria-pressed={s.id === opened}
                            onClick={() => setOpened(s.id)}
                          >
                            {s.name}
                          </button>
                        </TableCell>
                        <TableCell className="whitespace-normal">{perLabel(s)}</TableCell>
                        <TableCell className="text-right">
                          {s.currentUnitPrice != null ? (
                            <>
                              <span className="type-card-title tabular-nums">{money(s.currentUnitPrice)}</span>
                              {s.currentPriceFrom && (
                                <span className="block type-caption text-muted-foreground">
                                  {`Từ ${formatDate(s.currentPriceFrom)}`}
                                </span>
                              )}
                            </>
                          ) : (
                            s.status === 'ACTIVE' && (
                              <span className="type-body-sm text-muted-foreground">Chưa có đơn giá</span>
                            )
                          )}
                        </TableCell>
                        <TableCell>
                          <StatusBadge status={s.status === 'ACTIVE' ? 'Hiệu lực' : 'Ngừng hiệu lực'} />
                        </TableCell>
                      </TableRow>
                    ))}
                  </Fragment>
                ))}
              </TableBody>
            </Table>
          )}
        </>
      )}
    </DetailLayout>
  )
}

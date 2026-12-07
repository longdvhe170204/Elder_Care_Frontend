import { useCallback, useEffect, useState } from 'react'
import { getResidents, getResidentsByResidentIdRelationships, getVisitSlots, getVisits } from '@/api'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Field, FieldError, FieldLabel } from '@/components/ui/field'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { DateField } from '@/common/DateField'
import { PageHeader } from '@/common/PageHeader'
import { PermissionDeniedState } from '@/common/PageState'
import { ProblemAlert } from '@/common/ProblemAlert'
import { ResidentCombobox } from '@/common/ResidentCombobox'
import { SectionTabs } from '@/common/SectionTabs'
import { StatusBadge } from '@/common/StatusBadge'
import { displayDate, isoDate } from '@/common/dateText'
import { usePermissions } from '@/common/permissions/permissions'
import { problemOf } from '@/common/problem'
import { CancelVisitSheet, CheckInSheet, CheckOutSheet, RegisterVisitSheet } from './VisitSheets'
import { VISIT_STATUS_LABELS, slotLabel, todayIso } from './visitLabels'

// Đăng ký thăm (012 T025; US4, FR-029 → FR-039; Phụ lục 27 dòng "Đăng ký thăm": Hành chính đăng ký tại quầy, ghi vào,
// ra; Quản lý viện, Trưởng tầng xem). Khung trong ngày kèm số chỗ còn để tự chọn khung khác (Q-307); bảng lượt thăm.
// Nút theo /me/permissions; backend kiểm lại ở lệnh.
// Test luồng BF-12 (2026-12-05): mở màn là lượt thăm trong ngày của cả viện (quầy cần biết hôm nay ai đến), tab theo
// trạng thái, lọc được theo một người cao tuổi; ô ngày DD/MM/YYYY; đăng ký tại quầy chọn người cao tuổi ngay trong khung.

const FUNCTION = 'VISIT_REGISTRATION'
const TABS = [
  ['ALL', 'Tất cả'],
  ['APPROVED', 'Chờ đến'],
  ['CHECKED_IN', 'Đang trong viện'],
  ['DONE', 'Đã xong, hủy'],
]
const inTab = (tab, visit) =>
  tab === 'ALL' || (tab === 'DONE' ? !['APPROVED', 'CHECKED_IN'].includes(visit.status) : visit.status === tab)

export function VisitsPage() {
  const { can } = usePermissions()
  const [residents, setResidents] = useState(null)
  const [residentId, setResidentId] = useState('')
  const [dateText, setDateText] = useState(() => displayDate(todayIso()))
  const [tab, setTab] = useState('ALL')
  const [slots, setSlots] = useState(null)
  const [visits, setVisits] = useState(null)
  const [relationships, setRelationships] = useState({})
  const [failure, setFailure] = useState(null)
  const [actionFailure, setActionFailure] = useState(null)
  const [sheet, setSheet] = useState(null)
  const [announcement, setAnnouncement] = useState('')
  const date = isoDate(dateText)

  useEffect(() => {
    getResidents({ query: {} })
      .then(({ data }) => setResidents(data.items))
      .catch(() => setResidents([]))
  }, [])

  const load = useCallback(async (day, resident) => {
    getVisitSlots({ query: { date: day } })
      .then(({ data }) => setSlots(data))
      .catch(() => setSlots([]))
    try {
      const { data } = await getVisits({ query: { date: day, residentId: resident ? Number(resident) : undefined } })
      setVisits(data)
      setFailure(null)
    } catch (error) {
      setVisits([])
      setFailure(problemOf(error))
    }
  }, [])

  useEffect(() => {
    if (!date) return
    // eslint-disable-next-line react-hooks/set-state-in-effect -- nạp lượt thăm khi đổi ngày hoặc người cao tuổi
    load(date, residentId)
  }, [date, residentId, load])

  // Tên người thân lấy từ quan hệ của từng người cao tuổi có lượt (khi người xem đọc được: Hành chính, Quản lý viện)
  const relationshipsOf = useCallback(
    (id) =>
      getResidentsByResidentIdRelationships({ path: { residentId: id } })
        .then(({ data }) => data)
        .catch(() => []),
    [],
  )
  useEffect(() => {
    const missing = [...new Set((visits ?? []).map((v) => v.residentId))].filter((id) => !(id in relationships))
    if (missing.length === 0) return
    Promise.all(missing.map(async (id) => [id, await relationshipsOf(id)])).then((entries) =>
      setRelationships((current) => ({ ...current, ...Object.fromEntries(entries) })),
    )
  }, [visits, relationships, relationshipsOf])

  function changed(message) {
    setSheet(null)
    setActionFailure(null)
    setAnnouncement(message)
    if (date) load(date, residentId)
  }

  if (failure?.status === 403) {
    return <PermissionDeniedState label="Đăng ký thăm" />
  }

  const residentName = (id) =>
    (residents ?? []).find((r) => r.id === id)?.personalInfo.fullName ?? `Người cao tuổi mã ${id}`
  const nameOf = (visit) =>
    (relationships[visit.residentId] ?? []).find((r) => r.familyMember.id === visit.familyMemberId)?.familyMember
      .fullName ?? `Người thân mã ${visit.familyMemberId}`
  const canUpdate = can(FUNCTION, 'UPDATE')
  const options = (residents ?? []).map((r) => ({
    value: String(r.id),
    label: `${r.personalInfo.fullName} (${r.profileCode})`,
  }))
  const shown = (visits ?? []).filter((v) => inTab(tab, v))
  const count = (key) => (visits ?? []).filter((v) => inTab(key, v)).length

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Đăng ký thăm"
        subtitle="Lượt thăm trong ngày của cả viện. Lượt đạt điều kiện được duyệt ngay và giữ chỗ trong khung."
      />
      <div className="flex flex-wrap items-start gap-3">
        <Field className="w-auto" data-invalid={!date || undefined}>
          <FieldLabel htmlFor="visit-date">Ngày thăm</FieldLabel>
          <DateField id="visit-date" value={dateText} onChange={setDateText} invalid={!date} />
          {!date && <FieldError>Nhập ngày dạng DD/MM/YYYY</FieldError>}
        </Field>
        <div className="min-w-64 flex-1 sm:max-w-sm">
          <ResidentCombobox
            id="visit-resident"
            label="Lọc theo người cao tuổi"
            placeholder="Cả viện. Gõ tên hoặc mã hồ sơ để lọc"
            options={options}
            value={residentId}
            onChange={setResidentId}
            loading={residents === null}
          />
        </div>
        <div className="flex flex-wrap gap-3 self-end">
          {residentId && (
            <Button variant="ghost" className="h-11" onClick={() => setResidentId('')}>
              Xem cả viện
            </Button>
          )}
          {can(FUNCTION, 'CREATE') && (
            <Button className="h-11" onClick={() => setSheet({ kind: 'register' })}>
              Đăng ký tại quầy
            </Button>
          )}
        </div>
      </div>
      <p role="status" className="type-body-sm empty:hidden">
        {announcement}
      </p>

      <Card>
        <CardContent className="flex flex-col gap-2">
          <h2 className="type-card-title">Khung thăm trong ngày</h2>
          {slots === null ? (
            <Skeleton className="h-11 w-full" />
          ) : (
            <ul aria-label="Khung thăm trong ngày" className="flex flex-wrap gap-x-6 gap-y-1 type-body-sm tabular-nums">
              {slots.map((s) => (
                <li key={slotLabel(s)}>
                  {slotLabel(s)}, còn {s.seatsLeft} chỗ
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <section aria-labelledby="visits-title" className="flex flex-col gap-3">
        <h2 id="visits-title" className="type-card-title">
          Lượt thăm
        </h2>
        <SectionTabs
          label="Trạng thái lượt thăm"
          tabs={TABS.map(([key, text]) => [key, visits ? `${text} (${count(key)})` : text])}
          value={tab}
          onChange={setTab}
          semantics="pressed"
        />
        <ProblemAlert problem={failure ?? actionFailure} />
        {visits === null ? (
          <Skeleton className="h-24 w-full" />
        ) : shown.length === 0 ? (
          !failure && <p className="type-body-sm text-muted-foreground">Không có lượt thăm nào.</p>
        ) : (
          <Card className="py-0">
            <Table aria-label="Lượt thăm">
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead className="pl-4">Khung giờ</TableHead>
                  <TableHead>Người cao tuổi</TableHead>
                  <TableHead>Người đăng ký</TableHead>
                  <TableHead>Số người</TableHead>
                  <TableHead>Trạng thái</TableHead>
                  <TableHead className="pr-4">Lệnh</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {shown.map((v) => {
                  const who = `lượt ${slotLabel(v)} của ${nameOf(v)}`
                  return (
                    <TableRow key={v.id}>
                      <TableCell className="pl-4 tabular-nums">{slotLabel(v)}</TableCell>
                      <TableCell>{residentName(v.residentId)}</TableCell>
                      <TableCell>{nameOf(v)}</TableCell>
                      <TableCell className="tabular-nums">{v.visitorCount}</TableCell>
                      <TableCell className="whitespace-normal">
                        <span className="flex flex-col">
                          <StatusBadge status={VISIT_STATUS_LABELS[v.status] ?? v.status} />
                          {v.cancellationReason && (
                            <span className="type-caption text-muted-foreground">{v.cancellationReason}</span>
                          )}
                        </span>
                      </TableCell>
                      <TableCell className="pr-4">
                        {canUpdate && v.status === 'APPROVED' && (
                          <span className="flex flex-wrap gap-2">
                            <Button
                              variant="outline"
                              size="sm"
                              aria-label={`Ghi vào ${who}`}
                              onClick={() => setSheet({ kind: 'check-in', visit: v })}
                            >
                              Ghi vào
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              aria-label={`Hủy ${who}`}
                              onClick={() => setSheet({ kind: 'cancel', visit: v })}
                            >
                              Hủy
                            </Button>
                          </span>
                        )}
                        {canUpdate && v.status === 'CHECKED_IN' && (
                          <Button
                            variant="outline"
                            size="sm"
                            aria-label={`Ghi ra ${who}`}
                            onClick={() => setSheet({ kind: 'check-out', visit: v })}
                          >
                            Ghi ra
                          </Button>
                        )}
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          </Card>
        )}
      </section>

      {sheet?.kind === 'register' && (
        <RegisterVisitSheet
          residentOptions={options}
          initialResidentId={residentId}
          initialDate={date ?? todayIso()}
          loadRelationships={relationshipsOf}
          onClose={() => setSheet(null)}
          onDone={changed}
        />
      )}
      {sheet?.kind === 'check-in' && (
        <CheckInSheet visit={sheet.visit} onClose={() => setSheet(null)} onDone={changed} />
      )}
      {sheet?.kind === 'check-out' && (
        <CheckOutSheet visit={sheet.visit} onClose={() => setSheet(null)} onDone={changed} />
      )}
      {sheet?.kind === 'cancel' && (
        <CancelVisitSheet visit={sheet.visit} onClose={() => setSheet(null)} onDone={changed} />
      )}
    </div>
  )
}

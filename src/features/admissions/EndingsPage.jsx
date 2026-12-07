import { useCallback, useEffect, useRef, useState } from 'react'
import { getResidencyEndings, getResidencyEndingsById, getResidentsById } from '@/api'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { PageHeader } from '@/common/PageHeader'
import { PermissionDeniedState } from '@/common/PageState'
import { ProblemDialog } from '@/common/ProblemDialog'
import { ResultDialog } from '@/common/ResultDialog'
import { StatusBadge } from '@/common/StatusBadge'
import { formatDate } from '@/common/dateTime'
import { usePermissions } from '@/common/permissions/permissions'
import { problemOf } from '@/common/problem'
import { END_CASES, ENDING_STATUS, labelOf } from './admissionLabels'
import { CreateEndingSheet, EndingView } from './EndingParts'
import { EndingRequests } from './EndingRequests'

// Kết thúc lưu trú (004 T061, T107; US7, FR-062 → FR-067): bảng hồ sơ kết thúc lọc theo trạng thái (GET /residency-endings,
// "Đổi api" 004 A duyệt 2026-11-07), chọn dòng để xem điều kiện (a) → (h), bàn giao, ngoại lệ; lập mới thì mở ngay hồ sơ
// vừa lập.

const FILTERS = [
  ['PREPARING', 'Đang chuẩn bị'],
  ['COMPLETED', 'Đã kết thúc'],
  ['CANCELLED', 'Đã hủy'],
]

// endingId (demo 2026-11-26): mở từ nút Xử lý của thông báo, hiện ngay hồ sơ đó (chuyển sang nhóm trạng thái của hồ sơ)
export function EndingsPage({ role, onNavigate, endingId = null, requestId = null }) {
  const { can } = usePermissions()
  const [filter, setFilter] = useState('PREPARING')
  const [endings, setEndings] = useState(null)
  const [ending, setEnding] = useState(null)
  const [failure, setFailure] = useState(null)
  const [creating, setCreating] = useState(false)
  // Yêu cầu của người thân đang được lập hồ sơ; version đổi thì bảng yêu cầu đọc lại (lập trực tiếp cũng đóng yêu cầu)
  const [fromRequest, setFromRequest] = useState(null)
  const [version, setVersion] = useState(0)
  const [announcement, setAnnouncement] = useState('')
  const [names, setNames] = useState({})
  // Góp ý demo BF-10 (2026-12-01): dòng phụ dưới tên là mã hồ sơ người cao tuổi ("Hồ sơ mã 1" là số hồ sơ kết thúc, dễ nhầm)
  const [codes, setCodes] = useState({})
  const requested = useRef(new Set())
  const wanted = useRef(endingId)

  const loadNames = useCallback((rows) => {
    for (const id of new Set(rows.map((e) => e.residentId))) {
      if (requested.current.has(id)) continue
      requested.current.add(id)
      getResidentsById({ path: { id } })
        .then(({ data }) => {
          setNames((n) => ({ ...n, [id]: data.personalInfo?.fullName }))
          setCodes((c) => ({ ...c, [id]: data.profileCode }))
        })
        .catch(() => {})
    }
  }, [])

  const load = useCallback(
    () =>
      getResidencyEndings({ query: {} })
        .then(({ data }) => {
          setEndings(data)
          setFailure(null)
          loadNames(data)
          const found = wanted.current && data.find((e) => e.id === wanted.current)
          if (found) {
            wanted.current = null
            setFilter(found.status)
            setEnding(found)
          }
        })
        .catch((e) => {
          setEndings([])
          setFailure(problemOf(e))
        }),
    [loadNames],
  )

  useEffect(() => {
    load()
  }, [load])

  function open(id) {
    setFailure(null)
    return getResidencyEndingsById({ path: { id } })
      .then(({ data }) => setEnding(data))
      .catch((e) => {
        setEnding(null)
        setFailure(problemOf(e))
      })
  }

  if (failure?.status === 403) return <PermissionDeniedState label="Kết thúc lưu trú" />

  const nameOf = (e) => names[e.residentId] ?? `Người cao tuổi mã ${e.residentId}`
  const rows = (endings ?? []).filter((e) => e.status === filter)

  // BF-10 (E chốt 2026-11-28): chỉ Hành chính lập, thao tác hồ sơ kết thúc; Bác sĩ có quyền RESIDENCY_END_DEATH để ghi
  // nhận qua đời ở màn riêng nên ẩn lệnh ở màn này (backend cũng chặn)
  const manages = role !== 'DOCTOR'
  return (
    <div className="mx-auto flex max-w-[1600px] flex-col gap-5">
      <PageHeader
        title="Kết thúc lưu trú"
        subtitle="Hồ sơ kết thúc lưu trú của người cao tuổi: điều kiện, bàn giao."
        aside={
          manages &&
          can('RESIDENCY_END_DEATH', 'CREATE') && (
            <Button className="h-11" onClick={() => setCreating(true)}>
              Lập hồ sơ kết thúc
            </Button>
          )
        }
      />
      {(creating || fromRequest) && (
        <CreateEndingSheet
          request={fromRequest}
          onClose={() => {
            setCreating(false)
            setFromRequest(null)
          }}
          onDone={(created) => {
            setCreating(false)
            setFromRequest(null)
            setVersion((v) => v + 1)
            setAnnouncement('Đã lập hồ sơ kết thúc lưu trú')
            setEnding(created)
            load()
          }}
        />
      )}
      {manages && can('RESIDENCY_END_DEATH', 'CREATE') && (
        // Key có tiền tố: không trùng key của hồ sơ đang mở (cùng cấp) khi version bằng mã hồ sơ
        <EndingRequests
          key={`requests-${version}`}
          requestId={requestId}
          onCreate={setFromRequest}
          onRejected={setAnnouncement}
        />
      )}
      <ToggleGroup
        variant="filter"
        size="lg"
        value={[filter]}
        onValueChange={(n) => n[0] && setFilter(n[0])}
        aria-label="Lọc hồ sơ theo trạng thái"
      >
        {FILTERS.map(([key, label]) => (
          <ToggleGroupItem key={key} value={key} className="h-11 px-4">
            {`${label} ${(endings ?? []).filter((e) => e.status === key).length}`}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      <ResultDialog open={!!announcement} title="Thông báo" onClose={() => setAnnouncement('')}>
        {announcement}
      </ResultDialog>
      <ProblemDialog problem={failure} />
      {endings === null ? (
        <Skeleton className="h-24 w-full" />
      ) : rows.length === 0 ? (
        !failure && <p className="type-body-sm text-muted-foreground">Không có hồ sơ nào trong nhóm này.</p>
      ) : (
        <Card className="py-0">
          <Table aria-label="Hồ sơ kết thúc lưu trú">
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="pl-4">Người cao tuổi</TableHead>
                <TableHead>Trường hợp</TableHead>
                <TableHead>Ngày kết thúc dự kiến</TableHead>
                <TableHead className="pr-4">Trạng thái</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((e) => (
                <TableRow key={e.id} className={e.id === ending?.id ? 'bg-accent/40' : undefined}>
                  <TableCell className="whitespace-normal pl-4">
                    <button
                      type="button"
                      className="text-left underline-offset-4 hover:underline"
                      aria-pressed={e.id === ending?.id}
                      onClick={() => open(e.id)}
                    >
                      {nameOf(e)}
                    </button>
                    {codes[e.residentId] && (
                      <span className="block type-caption text-muted-foreground">{codes[e.residentId]}</span>
                    )}
                  </TableCell>
                  <TableCell className="whitespace-normal">{labelOf(END_CASES, e.endCase)}</TableCell>
                  <TableCell className="tabular-nums">{formatDate(e.expectedEndDate)}</TableCell>
                  <TableCell className="pr-4">
                    <StatusBadge status={ENDING_STATUS[e.status] ?? e.status} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      )}
      {ending && (
        <EndingView
          key={`ending-${ending.id}`}
          ending={ending}
          canUpdate={manages && can('RESIDENCY_END_DEATH', 'UPDATE')}
          onNavigate={onNavigate}
          onChanged={(message) => {
            setAnnouncement(message)
            open(ending.id)
            load()
          }}
        />
      )}
    </div>
  )
}

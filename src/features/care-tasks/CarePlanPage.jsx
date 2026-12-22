import { useEffect, useState } from 'react'
import { X } from 'lucide-react'
import { getCarePlansCompare, getResidentsByResidentIdCarePlans, getTaskTypes } from '@/api'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { PageHeader } from '@/common/PageHeader'
import { StatusBadge } from '@/common/StatusBadge'
import { ProblemAlert } from '@/common/ProblemAlert'
import { PermissionDeniedState } from '@/common/PageState'
import { usePermissions } from '@/common/permissions/permissions'
import { formatDate } from '@/common/dateTime'
import { problemOf } from '@/common/problem'
import { CarePlanDetail } from './CarePlanDetail'
import { CarePlanLevelTasks } from './CarePlanLevelTasks'
import { CarePlanQueue } from './CarePlanQueue'
import { CarePlanReviewNotice } from './CarePlanReviewNotice'
import { ResidentSearch } from './ResidentSearch'
import { CARE_ROLES, IMPORTANCE, frequencyText, planState, residentLabel } from './carePlanLabels'

const dayMonth = (value) => {
  const [, month, day] = /^\d{4}-(\d{2})-(\d{2})$/.exec(value ?? '') ?? []
  return day ? `${day}/${month}` : ''
}

// Kế hoạch dạng bảng (Figma "Kế hoạch chăm sóc · Kế hoạch hiện hành"). Q-477: mục đã sửa chưa tới ngày áp dụng mang
// nhãn "Áp dụng từ dd/MM" (pendingIds, pendingFrom).
function CurrentItems({ plan, typeName, pendingIds = new Set(), pendingFrom }) {
  return (
    <Table aria-label="Mục của kế hoạch chăm sóc">
      <TableHeader>
        <TableRow className="bg-muted hover:bg-muted">
          <TableHead>Loại công việc</TableHead>
          <TableHead>Nội dung</TableHead>
          <TableHead>Tần suất và giờ</TableHead>
          <TableHead>Vai trò thực hiện</TableHead>
          <TableHead>Mức quan trọng</TableHead>
          <TableHead>Mục tiêu nước</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {(plan.items ?? []).map((item) => {
          const { main, sub } = frequencyText(item)
          return (
            <TableRow key={item.id} className="align-top">
              <TableCell className="font-semibold whitespace-normal">
                <span className="block">{typeName(item.taskTypeId)}</span>
                {pendingIds.has(item.id) && <StatusBadge status={`Áp dụng từ ${dayMonth(pendingFrom)}`} />}
              </TableCell>
              <TableCell className="max-w-72 whitespace-normal text-muted-foreground">{item.content}</TableCell>
              <TableCell className="whitespace-normal">
                <span className="block font-semibold">{main}</span>
                {sub && <span className="block type-body-sm text-muted-foreground">{sub}</span>}
              </TableCell>
              <TableCell className="whitespace-normal">{CARE_ROLES[item.performerRole] ?? '—'}</TableCell>
              <TableCell>{item.importance ? <StatusBadge status={IMPORTANCE[item.importance]} /> : '—'}</TableCell>
              <TableCell className="font-semibold text-primary">
                {item.waterTargetMl != null ? `${Number(item.waterTargetMl).toLocaleString('vi-VN')} ml/ngày` : '—'}
              </TableCell>
            </TableRow>
          )
        })}
      </TableBody>
    </Table>
  )
}

// Q-477: một kế hoạch trên màn, không còn bản Nháp, không hiện phiên bản. Bấm Lập hoặc Sửa kế hoạch mở biểu mẫu trong hộp
// thoại giữa màn (chủ dự án yêu cầu 2026-11-26; bố cục riêng của màn, DESIGN.md mục 0), Lưu là có tác dụng.
export function CarePlanPage({ residentId: initialResidentId = 0 }) {
  const { can } = usePermissions()
  const [resident, setResident] = useState(initialResidentId ? { id: initialResidentId } : null)
  const residentId = resident?.id ?? 0
  const [plans, setPlans] = useState(null)
  const [taskTypes, setTaskTypes] = useState([])
  const [failure, setFailure] = useState(null)
  const [editing, setEditing] = useState(false)
  const [reload, setReload] = useState(0)
  // Đổi key để ô tìm xóa chữ khi quay về hàng chờ
  const [searchKey, setSearchKey] = useState(0)
  const [dirty, setDirty] = useState(false)
  const [askClose, setAskClose] = useState(false)
  const [changes, setChanges] = useState({ key: null, value: null })
  const [notice, setNotice] = useState('')
  useEffect(() => {
    getTaskTypes()
      .then(({ data }) => setTaskTypes(data))
      .catch(() => setTaskTypes([]))
  }, [])
  useEffect(() => {
    if (!residentId) return undefined
    let cancelled = false
    getResidentsByResidentIdCarePlans({ path: { residentId } })
      .then(({ data }) => {
        if (!cancelled) {
          setPlans(data)
          setFailure(null)
        }
      })
      .catch((error) => {
        if (!cancelled) setFailure(problemOf(error))
      })
    return () => {
      cancelled = true
    }
  }, [residentId, reload])
  function choose(next) {
    setNotice('')
    setResident(next)
    setPlans(null)
    setEditing(false)
    setFailure(null)
  }
  const names = Object.fromEntries(taskTypes.map((type) => [String(type.id), type.name]))
  const typeName = (id) => names[String(id)] ?? `Loại công việc mã ${id}`
  const { current, scheduled } = planState(plans)
  // Kế hoạch đang mở để sửa: bản chờ áp dụng nếu có, không thì bản đang áp dụng
  const latest = scheduled ?? current
  const canEdit = can('CARE_PLAN', 'CREATE') && plans !== null
  // Mục thêm, đổi và bớt của bản chờ áp dụng so với bản đang áp dụng, để gắn nhãn "Áp dụng từ"
  const compareKey = current?.id && scheduled?.id ? `${current.id}:${scheduled.id}` : null
  useEffect(() => {
    if (!compareKey) return undefined
    const [from, to] = compareKey.split(':').map(Number)
    let cancelled = false
    getCarePlansCompare({ query: { from, to } })
      .then(({ data }) => {
        if (!cancelled) setChanges({ key: compareKey, value: data })
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [compareKey])
  const comparison = changes.key === compareKey ? changes.value : null
  const pendingIds = new Set([
    ...(comparison?.added ?? []).map((item) => item.id),
    ...(comparison?.changed ?? []).map((change) => change.after?.id),
  ])
  const removed = comparison?.removed ?? []
  function close() {
    setAskClose(false)
    setDirty(false)
    setEditing(false)
  }
  // Đóng khi còn thay đổi chưa lưu thì hỏi trước (chủ dự án 2026-11-26)
  function requestClose() {
    if (dirty) setAskClose(true)
    else close()
  }
  return (
    <div className="mx-auto flex w-full max-w-[1600px] flex-col gap-5">
      <PageHeader title="Kế hoạch chăm sóc" subtitle="Bác sĩ lập và sửa kế hoạch chăm sóc" />
      <p role="status" className="type-body-sm empty:hidden">
        {notice}
      </p>
      <ResidentSearch key={searchKey} onChange={choose} />
      {failure?.status === 403 ? (
        <PermissionDeniedState label="kế hoạch chăm sóc" />
      ) : (
        <>
          <ProblemAlert problem={failure} />
          {residentId ? (
            <section className="flex flex-col gap-4 rounded-xl border bg-card p-5" aria-busy={plans === null}>
              <Button
                variant="outline"
                className="self-start border-2"
                onClick={() => {
                  choose(null)
                  setSearchKey((value) => value + 1)
                }}
              >
                Về danh sách cần lập
              </Button>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex flex-col gap-1">
                  <h2 className="type-title">Kế hoạch chăm sóc</h2>
                  {current && (
                    <p className="type-body-sm text-muted-foreground">
                      Đang áp dụng từ {formatDate(current.effectiveFrom)}
                      {scheduled && ` · phần sửa áp dụng từ ${formatDate(scheduled.effectiveFrom)}`}
                    </p>
                  )}
                </div>
                {canEdit && (
                  <Button onClick={() => setEditing(true)}>{latest ? 'Sửa kế hoạch' : 'Lập kế hoạch'}</Button>
                )}
              </div>
              <CarePlanReviewNotice
                residentId={residentId}
                reload={reload}
                canDismiss={can('CARE_PLAN', 'CREATE')}
                onDismissed={() => setReload((value) => value + 1)}
              />
              {plans === null ? (
                <p role="status">Đang tải kế hoạch…</p>
              ) : latest ? (
                <>
                  <CurrentItems
                    plan={latest}
                    typeName={typeName}
                    pendingIds={scheduled && current ? pendingIds : new Set()}
                    pendingFrom={scheduled?.effectiveFrom}
                  />
                  {scheduled && current && removed.length > 0 && (
                    <p className="type-body-sm text-muted-foreground">
                      Bỏ từ {dayMonth(scheduled.effectiveFrom)}:{' '}
                      {removed.map((item) => typeName(item.taskTypeId)).join(', ')}
                    </p>
                  )}
                </>
              ) : (
                <p>Bác sĩ chưa lập kế hoạch riêng.</p>
              )}
              <CarePlanLevelTasks residentId={residentId} typeName={typeName} reload={reload} />
            </section>
          ) : (
            <CarePlanQueue onChoose={choose} />
          )}
        </>
      )}
      <Dialog open={editing} onOpenChange={(next) => !next && requestClose()}>
        <DialogContent
          showCloseButton={false}
          className="block max-h-[90vh] gap-0 overflow-y-auto p-0 sm:max-w-[960px]"
        >
          <Button
            variant="ghost"
            size="icon-sm"
            className="absolute top-3 right-3 z-10"
            aria-label="Đóng"
            onClick={requestClose}
          >
            <X aria-hidden="true" />
          </Button>
          {editing && (
            <CarePlanDetail
              key={latest?.id ?? 'new'}
              residentId={residentId}
              base={latest}
              resident={resident?.personalInfo ? residentLabel(resident) : null}
              Title={DialogTitle}
              Description={DialogDescription}
              onDirtyChange={setDirty}
              onReload={() => setReload((value) => value + 1)}
              onSaved={(plan) => {
                close()
                setNotice(
                  plan.status === 'EFFECTIVE'
                    ? 'Đã lưu kế hoạch, có hiệu lực ngay.'
                    : `Đã lưu kế hoạch, phần sửa áp dụng từ ${formatDate(plan.effectiveFrom)}.`,
                )
                setReload((value) => value + 1)
              }}
            />
          )}
        </DialogContent>
      </Dialog>
      <Dialog open={askClose} onOpenChange={setAskClose}>
        <DialogContent role="alertdialog" className="sm:max-w-md">
          <DialogTitle className="type-title">Bạn có thay đổi chưa lưu</DialogTitle>
          <DialogDescription>
            Đóng bây giờ thì phần vừa sửa sẽ mất. Muốn giữ lại, ở lại rồi bấm Lưu.
          </DialogDescription>
          <div className="flex justify-end gap-3">
            <Button variant="outline" onClick={close}>
              Đóng không lưu
            </Button>
            <Button onClick={() => setAskClose(false)}>Ở lại</Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}

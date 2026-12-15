import { useEffect, useState } from 'react'
import { getActivities, getActivityTypes, postActivities, postActivitiesByIdByCommand } from '@/api'
import { getFloors } from '@/api/api003'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { PageHeader } from '@/common/PageHeader'
import { PermissionDeniedState } from '@/common/PageState'
import { ProblemAlert } from '@/common/ProblemAlert'
import { StatusBadge } from '@/common/StatusBadge'
import { usePermissions } from '@/common/permissions/permissions'
import { problemOf } from '@/common/problem'
import { ActivityField } from './ActivityField'
import { CommandSheet } from './ActivitySessionForms'
import { todayInVietnam } from './sessionView'

// 014 US1 (FR-002, FR-004, FR-005; UC-44), DESIGN.md 0 mẫu "Danh sách và khung chi tiết": Trưởng tầng khai báo hoạt
// động, đặt mẫu lặp và ngừng; buổi tạo ở màn Buổi hoạt động, hệ thống không tự tạo (Q-306).

const WEEKDAYS = [
  [1, 'Thứ 2'],
  [2, 'Thứ 3'],
  [3, 'Thứ 4'],
  [4, 'Thứ 5'],
  [5, 'Thứ 6'],
  [6, 'Thứ 7'],
  [7, 'Chủ nhật'],
]
const EMPTY = { name: '', typeId: '', scope: 'FLOOR', floorAreaId: '', maxParticipants: '', durationMinutes: '' }

function CreateSheet({ open, onOpenChange, types, floors, onDone }) {
  const [form, setForm] = useState(EMPTY)
  const set = (field) => (value) => setForm((f) => ({ ...f, [field]: value }))
  const floor = form.scope === 'FLOOR'
  return (
    <CommandSheet
      open={open}
      onOpenChange={onOpenChange}
      title="Lập hoạt động"
      description="Khai báo hoạt động và số người tối đa. Buổi tạo ở màn Buổi hoạt động."
      submitLabel="Lưu hoạt động"
      ready={form.name.trim() && form.typeId && Number(form.maxParticipants) >= 1 && (!floor || form.floorAreaId)}
      onSubmit={async (headers) => {
        await postActivities({
          body: {
            name: form.name.trim(),
            typeId: Number(form.typeId),
            scope: form.scope,
            floorAreaId: floor ? Number(form.floorAreaId) : undefined,
            maxParticipants: Number(form.maxParticipants),
            durationMinutes: form.durationMinutes ? Number(form.durationMinutes) : undefined,
            charged: false,
          },
          headers,
        })
        setForm(EMPTY)
        onDone('Đã lập hoạt động')
      }}
    >
      <ActivityField label="Tên hoạt động" value={form.name} onChange={set('name')} maxLength={200} required />
      <ActivityField label="Loại hoạt động" options={types} value={form.typeId} onChange={set('typeId')} required />
      <ActivityField
        label="Phạm vi"
        options={[
          ['FLOOR', 'Theo tầng'],
          ['FACILITY', 'Toàn viện'],
        ]}
        value={form.scope}
        onChange={set('scope')}
        required
      />
      {floor && (
        <ActivityField
          label="Tầng"
          options={floors}
          value={form.floorAreaId}
          onChange={set('floorAreaId')}
          required
        />
      )}
      <ActivityField
        label="Số người tối đa"
        type="number"
        value={form.maxParticipants}
        onChange={set('maxParticipants')}
        required
      />
      <ActivityField
        label="Thời lượng (phút)"
        type="number"
        value={form.durationMinutes}
        onChange={set('durationMinutes')}
      />
    </CommandSheet>
  )
}

function TemplateSheet({ activity, onClose, onDone }) {
  const [days, setDays] = useState([])
  const [form, setForm] = useState({ startTime: '', endTime: '', startDate: todayInVietnam(), reason: '' })
  const set = (field) => (value) => setForm((f) => ({ ...f, [field]: value }))
  return (
    <CommandSheet
      open
      onOpenChange={(open) => !open && onClose()}
      title="Đặt mẫu lặp"
      description={`${activity.name}: mẫu dùng khi bấm "Tạo buổi từ mẫu"; mẫu mới áp từ ngày bắt đầu.`}
      submitLabel="Lưu mẫu lặp"
      ready={days.length > 0 && form.startTime && form.endTime && form.startDate && form.reason.trim()}
      onSubmit={async (headers) => {
        await postActivitiesByIdByCommand({
          path: { id: activity.id, command: 'change-template' },
          body: {
            effectiveDate: form.startDate,
            reason: form.reason.trim(),
            template: {
              daysOfWeek: [...days].sort(),
              startTime: form.startTime,
              endTime: form.endTime,
              startDate: form.startDate,
            },
          },
          headers,
        })
        onDone('Đã lưu mẫu lặp')
      }}
    >
      <fieldset className="flex flex-wrap gap-x-4 gap-y-1">
        <legend className="type-label mb-1">
          Ngày trong tuần <span className="text-muted-foreground">(bắt buộc)</span>
        </legend>
        {WEEKDAYS.map(([day, label]) => (
          <label key={day} className="flex min-h-11 items-center gap-2">
            <input
              type="checkbox"
              className="size-5"
              checked={days.includes(day)}
              onChange={(e) => setDays((d) => (e.target.checked ? [...d, day] : d.filter((x) => x !== day)))}
            />
            {label}
          </label>
        ))}
      </fieldset>
      <ActivityField label="Giờ bắt đầu" type="time" value={form.startTime} onChange={set('startTime')} required />
      <ActivityField label="Giờ kết thúc" type="time" value={form.endTime} onChange={set('endTime')} required />
      <ActivityField label="Ngày bắt đầu" type="date" value={form.startDate} onChange={set('startDate')} required />
      <ActivityField label="Lý do" type="textarea" value={form.reason} onChange={set('reason')} required />
    </CommandSheet>
  )
}

function DeactivateSheet({ activity, onClose, onDone }) {
  const [reason, setReason] = useState('')
  return (
    <CommandSheet
      open
      onOpenChange={(open) => !open && onClose()}
      title="Ngừng hoạt động"
      description={`${activity.name}: các buổi chưa điểm danh từ hôm nay sẽ bị hủy.`}
      submitLabel="Xác nhận ngừng hoạt động"
      ready={reason.trim()}
      onSubmit={async (headers) => {
        await postActivitiesByIdByCommand({
          path: { id: activity.id, command: 'deactivate' },
          body: { reason: reason.trim() },
          headers,
        })
        onDone('Đã ngừng hoạt động')
      }}
    >
      <ActivityField label="Lý do" type="textarea" value={reason} onChange={setReason} required />
    </CommandSheet>
  )
}

export function ActivitiesPage() {
  const { status, can } = usePermissions()
  const permitted = can('ACTIVITY_OUTING', 'VIEW')
  const [state, setState] = useState({ items: null, types: [], floors: [] })
  const [reload, setReload] = useState(0)
  const [command, setCommand] = useState(null)
  const [done, setDone] = useState('')

  useEffect(() => {
    if (status !== 'ready' || !permitted) return
    let active = true
    Promise.all([
      getActivities({ query: {} }),
      getActivityTypes(),
      getFloors({ query: {} }).catch(() => ({ data: [] })),
    ])
      .then(
        ([activities, types, floors]) =>
          active && setState({ items: activities.data, types: types.data, floors: floors.data ?? [] }),
      )
      .catch((error) => active && setState({ items: [], types: [], floors: [], problem: problemOf(error) }))
    return () => {
      active = false
    }
  }, [status, permitted, reload])

  if (status === 'loading') return <Skeleton className="h-24" />
  if (!permitted || state.problem?.status === 403) return <PermissionDeniedState label="Hoạt động" />

  const typeNames = new Map(state.types.map((t) => [t.id, t.name]))
  const floorNames = new Map(state.floors.map((f) => [f.id, f.name]))
  const finish = (message) => {
    setCommand(null)
    setDone(message)
    setReload((n) => n + 1)
  }
  const close = () => setCommand(null)

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Hoạt động"
        subtitle="Khai báo hoạt động định kỳ; buổi của từng tuần ở màn Buổi hoạt động."
        aside={
          can('ACTIVITY_OUTING', 'CREATE') && (
            <Button size="lg" onClick={() => setCommand({ kind: 'create' })}>
              Lập hoạt động
            </Button>
          )
        }
      />
      <p role="status" aria-live="polite" className="empty:hidden rounded-xl border bg-card px-4 py-3 type-body-sm">
        {done}
      </p>
      <ProblemAlert problem={state.problem} />
      {state.items === null ? (
        <Skeleton className="h-40" />
      ) : state.items.length === 0 ? (
        <Card>
          <CardContent className="type-body-sm">Chưa có hoạt động. Trưởng tầng bấm "Lập hoạt động".</CardContent>
        </Card>
      ) : (
        <Card className="overflow-x-auto py-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Hoạt động</TableHead>
                <TableHead>Loại</TableHead>
                <TableHead>Phạm vi</TableHead>
                <TableHead className="text-right">Tối đa</TableHead>
                <TableHead>Trạng thái</TableHead>
                <TableHead>Thao tác</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {state.items.map((a) => (
                <TableRow key={a.id}>
                  <TableCell className="font-semibold">{a.name}</TableCell>
                  <TableCell>{typeNames.get(a.typeId) ?? `Loại ${a.typeId}`}</TableCell>
                  <TableCell>
                    {a.scope === 'FACILITY' ? 'Toàn viện' : (floorNames.get(a.floorAreaId) ?? 'Theo tầng')}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{a.maxParticipants}</TableCell>
                  <TableCell>
                    <StatusBadge status={a.status === 'ACTIVE' ? 'Hiệu lực' : 'Ngừng hiệu lực'} />
                  </TableCell>
                  <TableCell>
                    {a.status === 'ACTIVE' && can('ACTIVITY_OUTING', 'UPDATE') && (
                      <div className="flex flex-wrap gap-2">
                        <Button
                          variant="outline"
                          className="h-11"
                          aria-label={`Đặt mẫu lặp ${a.name}`}
                          onClick={() => setCommand({ kind: 'template', activity: a })}
                        >
                          Đặt mẫu lặp
                        </Button>
                        <Button
                          variant="outline"
                          className="h-11"
                          aria-label={`Ngừng ${a.name}`}
                          onClick={() => setCommand({ kind: 'deactivate', activity: a })}
                        >
                          Ngừng
                        </Button>
                      </div>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      )}
      <CreateSheet
        open={command?.kind === 'create'}
        onOpenChange={(open) => !open && close()}
        types={state.types.filter((t) => t.status === 'ACTIVE').map((t) => [String(t.id), t.name])}
        floors={state.floors.filter((f) => f.status === 'ACTIVE').map((f) => [String(f.id), f.name])}
        onDone={finish}
      />
      {command?.kind === 'template' && (
        <TemplateSheet activity={command.activity} onClose={close} onDone={finish} />
      )}
      {command?.kind === 'deactivate' && (
        <DeactivateSheet activity={command.activity} onClose={close} onDone={finish} />
      )}
    </div>
  )
}

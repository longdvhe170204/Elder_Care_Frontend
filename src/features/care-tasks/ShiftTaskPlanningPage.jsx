import { useEffect, useMemo, useRef, useState } from 'react'
import { CalendarIcon, ChevronLeftIcon, ChevronRightIcon, ClockIcon, SearchIcon, UsersIcon } from 'lucide-react'
import {
  deleteAssignmentsById,
  getFloorsById,
  getResidents,
  getResidentsById,
  getRooms,
  getShiftsByIdAssignments,
  getShiftsByShiftIdCareTasks,
  getShiftsByShiftIdSourceData,
  getStaff,
  getStaffById,
  getTaskTypes,
  postAssignmentsByIdCancel,
  postAssignmentsByIdEnd,
  postShiftsByIdAssignments,
  postShiftsByShiftIdCareTasksPlanFromCarePlans,
} from '@/api'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { InputGroup, InputGroupAddon, InputGroupInput } from '@/components/ui/input-group'
import { PageHeader } from '@/common/PageHeader'
import { PermissionDeniedState } from '@/common/PageState'
import { ProblemAlert } from '@/common/ProblemAlert'
import { ResidentAvatar } from '@/common/ResidentAvatar'
import { problemOf } from '@/common/problem'
import { usePermissions } from '@/common/permissions/permissions'
import { cn } from '@/lib/utils'
import { ShiftDutySection } from './ShiftDutySection'
import { ShiftResidentDetail } from './ShiftResidentDetail'
import { ShiftSendDialog } from './ShiftSendDialog'
import { ShiftSourceDialog } from './ShiftSourceDialog'
import { ShiftTaskBatchDialog } from './ShiftTaskBatchDialog'
import { CARE_ROLE_LABELS, CAREGIVER, NURSE, present, residentAssignment, shiftBoard } from './shiftAssignment'
import { dateOf, formatDate, nextDate, shiftLabel, timeOf } from './shiftPlanning'
import { publishedShifts } from './shiftWeek'
import { ShiftWeekView } from './ShiftWeekView'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'

const control =
  'h-11 w-full rounded-lg border border-input bg-popover px-3 focus-visible:outline-ring disabled:opacity-100 disabled:bg-muted disabled:text-muted-foreground aria-invalid:border-destructive aria-invalid:bg-destructive/10 aria-invalid:text-destructive'
const REASON = { reason: 'Đổi người phụ trách ở màn Phân công chăm sóc trong ca' }
const WEEKDAYS = ['Chủ nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy']

const previousDate = (date) => {
  const d = new Date(`${date}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() - 1)
  return d.toISOString().slice(0, 10)
}
// Phút kế tiếp (ISO), mốc bắt đầu của phân công mới khi ca đã bắt đầu
const nextMinute = () => new Date(Math.ceil(Date.now() / 60_000) * 60_000).toISOString()
const hasStarted = (shift) => new Date(shift.startsAt) <= new Date()
const weekday = (date) => WEEKDAYS[new Date(`${date}T00:00:00Z`).getUTCDay()]
const fold = (text) => text.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase()

// Ca chứa thời điểm, hoặc ca đầu tiên bắt đầu sau đó, hoặc ca đầu ngày
function pickShift(list, target) {
  const sorted = [...list].sort((a, b) => new Date(a.startsAt) - new Date(b.startsAt))
  return (
    sorted.find((s) => new Date(s.startsAt) <= target && new Date(s.endsAt) > target) ??
    sorted.find((s) => new Date(s.startsAt) > target) ??
    sorted[0]
  )
}

// Ca đã công bố bắt đầu trong ngày: Trưởng tầng, Quản lý viện theo lịch của tháng (kèm tầng), người khác theo ca của mình
const shiftsOn = (date, manager) => publishedShifts(date, nextDate(date), manager)

function SummaryItem({ tone, children }) {
  const tones = {
    ok: 'text-success-foreground',
    missing: 'text-destructive',
    note: 'text-warning-foreground',
    muted: 'text-muted-foreground',
  }
  return <li className={cn('type-label tabular-nums', tones[tone])}>{children}</li>
}

// Phân công chăm sóc trong ca (005 BF-02 bước 1, Q-478; thiết kế Figma của chủ dự án 2026-12-01): Trưởng tầng phân một
// nhân viên chăm sóc và một điều dưỡng (khi có việc y tế) cho từng người cao tuổi của ca (phân công 008), phân giờ
// trực chung, rồi gửi: việc của ca lập từ kế hoạch, giao theo người đã phân. residentId, at: mở từ thông báo cần lập
// công việc (BF-01 bước 15), mở sẵn chi tiết người đó.
export function ShiftTaskPlanningPage({ shiftId: initialShiftId, residentId: focusResidentId, at: focusAt }) {
  const { status, can } = usePermissions()
  const [target] = useState(() => {
    const now = new Date()
    const from = focusAt ? new Date(focusAt) : now
    return from > now ? from : now
  })
  const [date, setDate] = useState(() => (initialShiftId ? '' : dateOf(target)))
  const [shifts, setShifts] = useState([])
  const [shiftId, setShiftId] = useState(initialShiftId ? Number(initialShiftId) : null)
  const [data, setData] = useState(null)
  const [floorName, setFloorName] = useState('')
  const [floorNames, setFloorNames] = useState({})
  const [rooms, setRooms] = useState([])
  const [types, setTypes] = useState([])
  const [residents, setResidents] = useState({})
  const [staffNames, setStaffNames] = useState({})
  const [revision, setRevision] = useState(0)
  const [query, setQuery] = useState('')
  const [detailId, setDetailId] = useState(null)
  const [dialog, setDialog] = useState(null)
  const [rows, setRows] = useState([])
  const [activeKey, setActiveKey] = useState(null)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState(null)
  const [notice, setNotice] = useState('')
  const [loading, setLoading] = useState(false)
  const [gaps, setGaps] = useState({})
  // Chủ dự án 2026-12-09: xem theo ca (phân công) hoặc lịch tuần theo người cao tuổi
  const [mode, setMode] = useState('shift')
  const [weekScope, setWeekScope] = useState(null)
  const [weekPeople, setWeekPeople] = useState({ residents: [], staff: [] })
  const [, setTick] = useState(0)
  const opened = useRef(false)
  const picker = useRef(null)
  const residentPage = useRef(null)
  const sameStart = useRef(null)
  const requestedShift = useRef(null)
  const view = can('SHIFT_TASK_PLANNING', 'VIEW')
  const create = can('SHIFT_TASK_PLANNING', 'CREATE')
  const manager = can('SHIFT_SCHEDULE', 'CREATE')

  // Danh mục loại công việc (thời lượng dự kiến, vai trò mặc định)
  useEffect(() => {
    if (status !== 'ready' || !view) return
    let current = true
    getTaskTypes()
      .then(({ data: list }) => current && setTypes(list.filter((t) => t.status === 'ACTIVE')))
      .catch((error) => current && setFailure(problemOf(error)))
    getStaff({ query: { status: 'WORKING' } })
      .then(({ data: list }) => current && setStaffNames(Object.fromEntries(list.map((s) => [s.id, s.fullName]))))
      .catch(() => {})
    // Danh sách người cao tuổi (tên) không phụ thuộc ca: tải ngay, song song với lịch ca và nguồn của ca
    residentPage.current = getResidents().catch(() => ({ data: { items: [] } }))
    return () => {
      current = false
    }
  }, [status, view])

  //B1: Ca đã công bố của ngày; lần đầu chọn ca chứa thời điểm thông báo (hoặc bây giờ), đổi ngày thì giữ ca cùng giờ
  //
  useEffect(() => {
    if (status !== 'ready' || !view || !date) return
    let current = true
    shiftsOn(date, manager) //lấy api các ca đã công bố ở ngày.
      .then((list) => {
        if (!current) return
        setShifts(list) // lưu danh sách vào shifts để hiển thị lên ô chọn ca."
        const floors = [...new Set(list.map((x) => x.floorId).filter(Boolean))]
        if (floors.length > 1)
          Promise.allSettled(floors.map((id) => getFloorsById({ path: { id } }))).then((results) => {
            if (!current) return
            const names = {}
            results.forEach((r, i) => {
              if (r.status === 'fulfilled') names[floors[i]] = r.value.data.name
            })
            setFloorNames((old) => ({ ...old, ...names }))
          })
        // Mở thẳng một ca: giữ ca đó ở lần tải đầu, đổi ngày sau đó thì chọn lại
        if (initialShiftId && !opened.current) {
          opened.current = true
          return
        }
        const same = sameStart.current && list.find((s) => timeOf(s.startsAt) === sameStart.current)
        const requested = list.find((s) => s.id === requestedShift.current)
        requestedShift.current = null
        //Khi có mã ca, useEffect bên dưới sẽ tải người cao tuổi, công việc và phân công của ca đó ạ.
        const chosen =
          requested ?? same ?? pickShift(list, opened.current ? new Date(`${date}T00:00:00+07:00`) : target)
        opened.current = true
        setShiftId(chosen ? chosen.id : null)
        if (!chosen) setData(null)
      })
      .catch((error) => current && setFailure(problemOf(error)))
    return () => {
      current = false
    }
  }, [status, view, date, manager, target, initialShiftId])

  // Nguồn, việc, phân công của ca đang chọn
  useEffect(() => {
    if (status !== 'ready' || !view || !shiftId) return
    let current = true
    Promise.resolve().then(() => current && setLoading(true))
    Promise.all([
      getShiftsByShiftIdSourceData({ path: { shiftId } }),
      getShiftsByShiftIdCareTasks({ path: { shiftId } }),
      getShiftsByIdAssignments({ path: { id: shiftId } }).catch(() => ({ data: [] })),
    ])
      .then(([source, tasks, assignments]) => {
        if (!current) return
        setData({ source: source.data, tasks: tasks.data, assignments: assignments.data })
        setDate((old) => old || dateOf(source.data.shift.startsAt))
      })
      .catch((error) => {
        if (!current) return
        setData(null)
        setFailure(problemOf(error))
      })
      .finally(() => current && setLoading(false))
    return () => {
      current = false
    }
  }, [status, view, shiftId, revision])

  // Số vị trí còn thiếu của các ca khác trong ngày (kiểm thử 2026-12-07: phân xong ca sáng thì sang ngày sau mà không biết
  // ca tối còn thiếu người). Chỉ ca chưa kết thúc; cùng cách tính của bảng phân công
  useEffect(() => {
    if (status !== 'ready' || !view || !types.length) return
    let current = true
    const others = shifts.filter((s) => s.id !== shiftId && new Date(s.endsAt) > new Date())
    Promise.allSettled(
      others.map((s) =>
        Promise.all([
          getShiftsByShiftIdSourceData({ path: { shiftId: s.id } }),
          getShiftsByShiftIdCareTasks({ path: { shiftId: s.id } }),
          getShiftsByIdAssignments({ path: { id: s.id } }).catch(() => ({ data: [] })),
        ]).then(
          ([source, tasks, assignments]) =>
            shiftBoard({ source: source.data, tasks: tasks.data, assignments: assignments.data, types }).missing.length,
        ),
      ),
    ).then((results) => {
      if (!current) return
      const next = {}
      results.forEach((r, i) => {
        if (r.status === 'fulfilled') next[others[i].id] = r.value
      })
      setGaps(next)
    })
    return () => {
      current = false
    }
  }, [status, view, shifts, shiftId, types, revision])

  // Tên tầng, phòng của tầng (nơi trực chung)
  const floorId = data?.source.shift.floorAreaId
  useEffect(() => {
    if (!floorId) return
    let current = true
    getFloorsById({ path: { id: floorId } })
      .then(({ data: floor }) => current && setFloorName(floor.name))
      .catch(() => current && setFloorName(''))
    getRooms({ query: { floorId } })
      .then(({ data: list }) => current && setRooms(Array.isArray(list) ? list : (list?.items ?? [])))
      .catch(() => current && setRooms([]))
    return () => {
      current = false
    }
  }, [floorId])

  // Tên người cao tuổi và nhân viên của ca còn thiếu: tải riêng từng hồ sơ
  const residentIds = [
    ...new Set([...(data?.source.residents ?? []).map((r) => r.residentId), ...weekPeople.residents]),
  ].join(',')
  const memberIds = [...new Set([...(data?.source.members ?? []).map((m) => m.staffId), ...weekPeople.staff])].join(',')
  useEffect(() => {
    if (!residentIds) return
    let current = true
    const ids = residentIds.split(',').map(Number)
    const list = residentPage.current ?? getResidents().catch(() => ({ data: { items: [] } }))
    list.then(({ data: page }) => {
      const names = Object.fromEntries(page.items.map((r) => [r.id, r.personalInfo?.fullName]))
      const missing = ids.filter((id) => !names[id])
      return Promise.allSettled(missing.map((id) => getResidentsById({ path: { id } }))).then((results) => {
        results.forEach((r) => {
          if (r.status === 'fulfilled') names[r.value.data.id] = r.value.data.personalInfo?.fullName
        })
        if (current) setResidents((old) => ({ ...old, ...names }))
      })
    })
    return () => {
      current = false
    }
  }, [residentIds])
  useEffect(() => {
    if (!memberIds) return
    let current = true
    const missing = memberIds
      .split(',')
      .map(Number)
      .filter((id) => !staffNames[id])
    if (!missing.length) return
    Promise.allSettled(missing.map((id) => getStaffById({ path: { id } }))).then((results) => {
      const names = {}
      results.forEach((r, i) => {
        if (r.status === 'fulfilled') names[missing[i]] = r.value.data.fullName
      })
      if (current && Object.keys(names).length) setStaffNames((old) => ({ ...old, ...names }))
    })
    return () => {
      current = false
    }
  }, [memberIds, staffNames])

  // Ca hết giờ khi màn đang mở: render lại đúng lúc kết thúc để khóa phân công
  const endsAt = data?.source.shift.endsAt
  useEffect(() => {
    if (!endsAt) return
    const wait = new Date(endsAt) - Date.now()
    if (wait <= 0 || wait > 2 ** 31 - 1) return
    const timer = setTimeout(() => setTick((n) => n + 1), wait + 500)
    return () => clearTimeout(timer)
  }, [endsAt])

  const board = useMemo(
    () => (data ? shiftBoard({ source: data.source, tasks: data.tasks, assignments: data.assignments, types }) : null),
    [data, types],
  )

  // Mở từ thông báo: mở sẵn chi tiết người cao tuổi đó khi người đó có trong ca
  const focused = useRef(false)
  useEffect(() => {
    if (focused.current || !focusResidentId || !data) return
    focused.current = true
    if (data.source.residents.some((r) => String(r.residentId) === String(focusResidentId)))
      Promise.resolve().then(() => setDetailId(Number(focusResidentId)))
  }, [data, focusResidentId])

  if (status === 'ready' && !view) return <PermissionDeniedState label="Phân công chăm sóc trong ca" />

  const shift = data?.source.shift
  const members = (data?.source.members ?? []).filter((m) => m.role === CAREGIVER || m.role === NURSE)
  const staffName = (id) => staffNames[id] || `Nhân viên · mã ${id}`
  const residentName = (id) => residents[id] || `Người cao tuổi · mã ${id}`
  const shiftName = (s) => `${shiftLabel(s)}${s.floorId && floorNames[s.floorId] ? ` · ${floorNames[s.floorId]}` : ''}`
  const context = shift
    ? [shiftLabel(shift), floorName, formatDate(dateOf(shift.startsAt))].filter(Boolean).join(' · ')
    : ''
  const ready = board && String(shift.id) === String(shiftId) && !loading
  // Chủ dự án 2026-12-08: ca đã hết giờ (kể cả ca của ngày đã qua) thì chỉ xem, không đổi phân công, không gửi việc
  const ended = !!shift && new Date(shift.endsAt) <= new Date()
  const editable = manager && !ended
  const places = [
    ...(floorId
      ? [{ key: `FLOOR:${floorId}`, targetType: 'FLOOR', targetId: floorId, name: floorName || 'Cả tầng' }]
      : []),
    ...rooms.map((r) => ({
      key: `ROOM:${r.id}`,
      targetType: 'ROOM',
      targetId: r.id,
      name: r.name || `Phòng ${r.code}`,
    })),
  ]

  // Thôi phân công cũ: Nháp thì xóa, đang hiệu lực thì kết thúc, chưa tới giờ thì hủy (008 FR-027)
  async function retire(a) {
    const key = { 'Idempotency-Key': crypto.randomUUID() }
    if (a.status === 'DRAFT') await deleteAssignmentsById({ path: { id: a.id } })
    else if (a.status === 'ACTIVE') await postAssignmentsByIdEnd({ path: { id: a.id }, headers: key, body: REASON })
    else await postAssignmentsByIdCancel({ path: { id: a.id }, headers: key, body: REASON })
  }

  // Ca đã bắt đầu thì phân công mới tính từ phút kế tiếp tới hết ca
  function bodyOf(next) {
    if (next.startsAt || !hasStarted(shift)) return next
    return { ...next, startsAt: nextMinute(), endsAt: new Date(shift.endsAt).toISOString() }
  }

  async function replace(current, next, message) {
    setBusy(true)
    setFailure(null)
    setNotice('')
    try {
      if (current) await retire(current)
      if (next)
        await postShiftsByIdAssignments({
          path: { id: shift.id },
          headers: { 'Idempotency-Key': crypto.randomUUID() },
          body: bodyOf(next),
        })
      setNotice(message)
    } catch (error) {
      setFailure(problemOf(error))
    } finally {
      setBusy(false)
      setRevision((n) => n + 1)
    }
  }

  function choose(row, role, staffId) {
    const current = role === NURSE ? row.nurse : row.caregiver
    const name = residentName(row.resident.residentId)
    replace(
      current,
      staffId
        ? {
            staffId,
            targetType: 'RESIDENT',
            targetId: row.resident.residentId,
            role,
            assignmentKind: 'PRIMARY',
            assignedNurse: role === NURSE,
          }
        : null,
      staffId
        ? `Đã phân ${staffName(staffId)} ${role === NURSE ? 'làm điều dưỡng' : 'chăm sóc'} cho ${name}.`
        : `Đã bỏ người ${role === NURSE ? 'điều dưỡng' : 'chăm sóc'} của ${name}.`,
    )
  }

  // Chép người phụ trách từ ca cùng giờ, cùng tầng của ngày hôm trước (008 phân công). Kiểm thử 2026-12-07: chỗ đã có người
  // khác ca trước thì hỏi trước rồi mới thay (applyCopy); ca đã giống ca trước thì báo rõ
  async function copyPrevious() {
    setBusy(true)
    setFailure(null)
    setNotice('')
    try {
      const before = (await shiftsOn(previousDate(dateOf(shift.startsAt)), manager)).find(
        (s) => timeOf(s.startsAt) === timeOf(shift.startsAt) && (s.floorId ?? floorId) === floorId,
      )
      if (!before) {
        setNotice('Không có ca cùng giờ của ngày hôm trước để chép.')
        return
      }
      const { data: old } = await getShiftsByIdAssignments({ path: { id: before.id } })
      const plan = { add: [], replace: [], same: 0, invalid: 0 }
      for (const a of old) {
        if (a.targetType !== 'RESIDENT' || a.assignmentKind !== 'PRIMARY' || a.status === 'CANCELLED') continue
        if (![CAREGIVER, NURSE].includes(a.role)) continue
        const row = board.rows.find((r) => r.resident.residentId === a.targetId && r.present)
        if (!row) continue
        const current = residentAssignment(data.assignments, a.targetId, a.role)
        if (current?.staffId === a.staffId) plan.same++
        else if (!members.some((m) => m.staffId === a.staffId && (m.role === a.role || a.role === CAREGIVER)))
          plan.invalid++
        else (current ? plan.replace : plan.add).push({ from: a, current })
      }
      if (!plan.add.length && !plan.replace.length) {
        setNotice(
          plan.same
            ? 'Phân công ca này đã giống ca hôm trước, không có gì để chép.'
            : `Không chép được: ${plan.invalid ? 'người phụ trách ca hôm trước không có trong ca này.' : 'ca hôm trước chưa có phân công.'}`,
        )
        return
      }
      if (plan.replace.length) {
        setDialog({ copy: plan })
        return
      }
      await applyCopy(plan, false)
    } catch (error) {
      setFailure(problemOf(error))
    } finally {
      setBusy(false)
      setRevision((n) => n + 1)
    }
  }

  async function applyCopy(plan, replaceChosen) {
    setDialog(null)
    setBusy(true)
    setFailure(null)
    let copied = 0
    let replaced = 0
    let skipped = plan.invalid
    for (const { from: a, current } of [...plan.add, ...(replaceChosen ? plan.replace : [])]) {
      try {
        if (current) await retire(current)
        await postShiftsByIdAssignments({
          path: { id: shift.id },
          headers: { 'Idempotency-Key': crypto.randomUUID() },
          body: bodyOf({
            staffId: a.staffId,
            targetType: 'RESIDENT',
            targetId: a.targetId,
            role: a.role,
            assignmentKind: 'PRIMARY',
            assignedNurse: false,
          }),
        })
        copied++
        if (current) replaced++
      } catch {
        skipped++
      }
    }
    setNotice(
      copied
        ? `Đã chép ${copied} người phụ trách từ ca hôm trước${replaced ? `, thay ${replaced} người đã chọn` : ''}.${skipped ? ` ${skipped} phân công không chép vì người đó không có ca này hoặc không còn hợp lệ.` : ''}`
        : 'Không chép thêm: các vị trí còn trống đã khớp ca hôm trước.',
    )
    setBusy(false)
    setRevision((n) => n + 1)
  }

  // Chủ dự án 2026-12-09: tuần tính từ thứ Hai tới Chủ nhật. Phân ở thứ Hai thì áp dụng cả tuần; phân giữa tuần (ví dụ có
  // người cao tuổi mới vào) thì áp dụng từ ngày hôm sau tới Chủ nhật của tuần đó. Ca Chủ nhật không còn ngày sau.
  const weekDates = shift
    ? Array.from({ length: (7 - new Date(`${dateOf(shift.startsAt)}T00:00:00Z`).getUTCDay()) % 7 }).reduce(
        (list) => [...list, nextDate(list.at(-1) ?? dateOf(shift.startsAt))],
        [],
      )
    : []
  const weekly = manager && weekDates.length > 0
  // Kiểm thử 2026-12-11: gửi tuần chỉ áp cho ca cùng giờ bắt đầu; ghi giờ ca trên nút để không tưởng là gửi cả ngày
  const weekShift = shift ? `ca ${timeOf(shift.startsAt)}` : ''

  // Chủ dự án 2026-12-09: gửi cả tuần. Mỗi ca cùng giờ, cùng tầng của các ngày còn lại tới Chủ nhật (chưa bắt đầu): chép người phụ trách
  // của ca này vào chỗ còn trống (người đó phải có trong ca, đúng vai trò), giữ người đã chọn, rồi gửi việc của ca đó.
  // report(câu) báo đang ở ngày nào, bước nào: gửi cả tuần chạy hàng chục lệnh nối nhau, không báo thì trông như treo.
  async function sendWeek(report = () => {}) {
    const result = { shifts: 0, assigned: 0, created: 0, failed: 0, missed: 0, missedDays: [] }
    const miss = (day) => {
      result.missed++
      if (!result.missedDays.includes(day)) result.missedDays.push(day)
    }
    const mine = data.assignments.filter(
      (a) =>
        a.targetType === 'RESIDENT' &&
        a.assignmentKind === 'PRIMARY' &&
        [CAREGIVER, NURSE].includes(a.role) &&
        residentAssignment(data.assignments, a.targetId, a.role)?.id === a.id,
    )
    for (const [index, day] of weekDates.entries()) {
      const step = `Ngày ${formatDate(day)} (${index + 1}/${weekDates.length})`
      report(`${step}: đang tải ca`)
      let target
      try {
        target = (await shiftsOn(day, manager)).find(
          (s) => timeOf(s.startsAt) === timeOf(shift.startsAt) && (s.floorId ?? floorId) === floorId,
        )
      } catch {
        result.failed++
        continue
      }
      if (!target || hasStarted(target)) continue
      result.shifts++
      try {
        const [{ data: source }, { data: existing }] = await Promise.all([
          getShiftsByShiftIdSourceData({ path: { shiftId: target.id } }),
          getShiftsByIdAssignments({ path: { id: target.id } }).catch(() => ({ data: [] })),
        ])
        const staffRoles = new Map((source.members ?? []).map((m) => [m.staffId, m.role]))
        const here = new Set(source.residents.filter(present).map((r) => r.residentId))
        for (const [done, a] of mine.entries()) {
          report(`${step}: chép người phụ trách ${done + 1}/${mine.length}`)
          if (!here.has(a.targetId) || residentAssignment(existing, a.targetId, a.role)) continue
          const role = staffRoles.get(a.staffId)
          if (!role || (a.role === NURSE && role !== NURSE)) {
            miss(day)
            continue
          }
          try {
            await postShiftsByIdAssignments({
              path: { id: target.id },
              headers: { 'Idempotency-Key': crypto.randomUUID() },
              body: {
                staffId: a.staffId,
                targetType: 'RESIDENT',
                targetId: a.targetId,
                role: a.role,
                assignmentKind: 'PRIMARY',
                assignedNurse: false,
              },
            })
            result.assigned++
          } catch {
            // người đó trùng giờ hoặc không còn hợp lệ ở ca này: để trống, báo Trưởng tầng phân tay
            miss(day)
          }
        }
        report(`${step}: lập việc`)
        const { data: sent } = await postShiftsByShiftIdCareTasksPlanFromCarePlans({
          path: { shiftId: target.id },
          headers: { 'Idempotency-Key': crypto.randomUUID() },
        })
        result.created += sent?.created ?? 0
      } catch {
        result.failed++
      }
    }
    return result
  }

  const gapOf = (s) => (s.id === shift?.id ? (board?.missing.length ?? 0) : (gaps[s.id] ?? 0))
  const lacking = shifts.filter((s) => new Date(s.endsAt) > new Date() && gapOf(s) > 0)
  const lackingOthers = lacking.filter((s) => s.id !== shiftId)

  function openShift(id) {
    setDialog(null)
    setDetailId(null)
    setNotice('')
    setShiftId(id)
  }

  // Ngày còn ca chưa phân đủ thì hỏi trước khi sang ngày sau
  function goNextDay() {
    if (lacking.length) setDialog({ nextDay: lacking })
    else changeDate(nextDate(date))
  }

  function openPicker() {
    const input = picker.current
    if (!input) return
    input.value = date
    if (typeof input.showPicker === 'function') input.showPicker()
    else input.click()
  }

  function changeDate(next) {
    requestedShift.current = null
    sameStart.current = shift ? timeOf(shift.startsAt) : null
    setDetailId(null)
    setNotice('')
    setDate(next)
  }

  const visible = board
    ? board.rows.filter((r) => !query.trim() || fold(residentName(r.resident.residentId)).includes(fold(query.trim())))
    : []
  const detailRow = board?.rows.find((r) => r.resident.residentId === detailId) ?? null
  const missing = board?.missing.length ?? 0
  const state = !board
    ? null
    : ended
      ? ['Ca đã kết thúc', 'text-muted-foreground']
      : missing
        ? ['Chưa phân đủ', 'text-destructive']
        : board.pending && board.sent
          ? ['Có thay đổi chưa gửi', 'text-warning-foreground']
          : board.pending
            ? ['Bản nháp · Chưa gửi', 'text-foreground']
            : board.sent
              ? ['Đã gửi', 'text-success-foreground']
              : ['Chưa có việc trong ca', 'text-muted-foreground']
  // Ca đã kết thúc vẫn dùng làm mẫu để gửi các ngày sau trong tuần
  const sendLabel = ended
    ? weekly
      ? `Gửi ${weekShift} các ngày sau trong tuần`
      : 'Ca đã kết thúc'
    : !board?.pending
      ? weekly
        ? `Gửi ${weekShift} các ngày sau trong tuần`
        : board?.sent
          ? 'Đã gửi'
          : 'Chưa có việc để gửi'
      : board.sent
        ? 'Gửi cập nhật'
        : 'Rà soát và gửi'

  return (
    <div className={cn('flex flex-col gap-4', mode === 'shift' ? 'pb-28' : 'pb-4')}>
      <PageHeader
        title="Phân công chăm sóc trong ca"
        subtitle="Rà soát người phụ trách và công việc trước khi gửi cho nhân viên."
        aside={
          mode === 'shift' &&
          state && (
            <span role="status" className={cn('rounded-full bg-card px-4 py-2 type-label', state[1])}>
              {state[0]}
            </span>
          )
        }
      >
        <ToggleGroup
          variant="outline"
          aria-label="Cách xem"
          value={[mode]}
          onValueChange={(next) => {
            if (!next[0]) return
            if (next[0] === 'week') setWeekScope({ id: floorId, name: floorName })
            setMode(next[0])
          }}
          className="self-start"
        >
          <ToggleGroupItem value="shift" className="h-11 px-4">
            Phân công theo ca
          </ToggleGroupItem>
          <ToggleGroupItem value="week" className="h-11 px-4">
            Lịch tuần
          </ToggleGroupItem>
        </ToggleGroup>
      </PageHeader>

      <section
        aria-label="Ca đang phân công"
        className="flex flex-wrap items-center gap-x-4 gap-y-3 rounded-xl border bg-card px-4 py-3"
      >
        <div className="relative flex items-center gap-1">
          <Button
            variant="ghost"
            size="icon"
            aria-label="Ngày trước"
            disabled={!date}
            onClick={() => changeDate(previousDate(date))}
          >
            <ChevronLeftIcon aria-hidden="true" />
          </Button>
          {/* Chủ dự án 2026-12-08: bấm ngày để chọn ngày trên lịch, nhảy thẳng tới ngày đó */}
          <Button
            variant="ghost"
            className="h-11 gap-2 px-2 type-label tabular-nums"
            aria-label={date ? `Chọn ngày, đang xem ${weekday(date)}, ${formatDate(date)}` : 'Chọn ngày'}
            aria-haspopup="dialog"
            disabled={!date}
            onClick={openPicker}
          >
            <CalendarIcon aria-hidden="true" className="size-5 text-muted-foreground" />
            {date ? `${weekday(date)}, ${formatDate(date)}` : '…'}
          </Button>
          <input
            ref={picker}
            type="date"
            tabIndex={-1}
            aria-hidden="true"
            className="pointer-events-none absolute bottom-0 left-12 size-px opacity-0"
            onChange={(e) => e.target.value && e.target.value !== date && changeDate(e.target.value)}
          />
          <Button variant="ghost" size="icon" aria-label="Ngày sau" disabled={!date} onClick={goNextDay}>
            <ChevronRightIcon aria-hidden="true" />
          </Button>
          {date && date !== dateOf(new Date()) && (
            <Button variant="outline" className="h-11" onClick={() => changeDate(dateOf(new Date()))}>
              Hôm nay
            </Button>
          )}
        </div>
        {mode === 'shift' && (
          // Chủ dự án 2026-12-09: ô chọn ca rộng cố định để thanh ca nằm trên một dòng
          <label className="flex w-80 max-w-full shrink-0 items-center gap-2">
            <ClockIcon aria-hidden="true" className="size-5 shrink-0 text-muted-foreground" />
            <span className="sr-only">Ca</span>
            <select
              value={shiftId ?? ''}
              onChange={(e) => {
                setDetailId(null)
                setNotice('')
                setShiftId(Number(e.target.value))
              }}
              className={control}
            >
              {!shifts.some((s) => s.id === shiftId) && shift && <option value={shift.id}>{shiftLabel(shift)}</option>}
              {!shifts.length && !shift && <option value="">Không có ca đã công bố</option>}
              {shifts.map((s) => (
                <option key={s.id} value={s.id}>
                  {shiftName(s)}
                  {gapOf(s) > 0 ? ` · thiếu ${gapOf(s)} vị trí` : ''}
                </option>
              ))}
            </select>
          </label>
        )}
        {mode === 'week' && (
          <span className="flex items-center gap-2 type-label">
            <UsersIcon aria-hidden="true" className="size-5 text-muted-foreground" />
            {weekScope?.name ||
              (weekScope?.id === floorId && floorName) ||
              (weekScope?.id ? 'Tầng đã chọn' : 'Các tầng được phép xem')}
          </span>
        )}
        {mode === 'shift' && board && (
          <span className="flex items-center gap-2 type-label">
            <UsersIcon aria-hidden="true" className="size-5 text-muted-foreground" />
            {[floorName, `${board.rows.length} người`].filter(Boolean).join(' · ')}
          </span>
        )}
        {/* Màn hẹp hơn 1536px thì ẩn dòng phụ này để thanh ca không xuống dòng (ô chọn ca chỉ liệt kê ca đã công bố) */}
        {mode === 'shift' && board && (
          <span className="hidden type-caption text-success-foreground 2xl:inline">Ca trực đã công bố</span>
        )}
        {mode === 'shift' && create && (
          <Button
            variant="outline"
            className="ml-auto h-11"
            disabled={!ready || ended}
            onClick={() => {
              setRows([])
              setActiveKey(null)
              setDialog('batch')
            }}
          >
            Việc phát sinh
          </Button>
        )}
      </section>

      {mode === 'week' && date && (
        <ShiftWeekView
          date={date}
          floorId={weekScope?.id}
          manager={manager}
          types={types}
          revision={revision}
          onPeople={setWeekPeople}
          residentName={residentName}
          staffName={staffName}
          onChangeDate={changeDate}
          onOpenShift={(day, target) => {
            // Đổi ngày thì thanh ca chọn lại ca cùng giờ bắt đầu: giữ đúng ca vừa bấm
            sameStart.current = timeOf(target.startsAt)
            requestedShift.current = target.id
            setDate(day)
            openShift(target.id)
            setMode('shift')
          }}
        />
      )}

      {mode === 'shift' && board && (
        <ul
          aria-label="Mức độ hoàn tất"
          className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 rounded-xl border bg-card px-4 py-3"
        >
          <SummaryItem tone={board.withCaregiver === board.present ? 'ok' : 'missing'}>
            {board.withCaregiver}/{board.present} có người chăm sóc
          </SummaryItem>
          <SummaryItem tone={board.withNurse === board.needNurse ? 'ok' : 'missing'}>
            {board.withNurse}/{board.needNurse} có điều dưỡng
          </SummaryItem>
          <SummaryItem tone="ok">{board.duties.length} giờ trực chung</SummaryItem>
          <SummaryItem tone={missing ? 'missing' : 'muted'}>
            {missing ? `${missing} vị trí chưa có người` : 'Không có lưu ý'}
          </SummaryItem>
        </ul>
      )}

      {mode === 'shift' && lackingOthers.length > 0 && (
        <section
          aria-label="Ca khác trong ngày còn thiếu người"
          className="flex flex-col gap-2 rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-3"
        >
          {lackingOthers.map((s) => (
            <div key={s.id} className="flex flex-wrap items-center justify-between gap-3">
              <p className="type-label text-destructive">{`${shiftName(s)} còn ${gapOf(s)} vị trí chưa có người.`}</p>
              <Button
                variant="outline"
                className="h-11"
                aria-label={`Mở ${shiftName(s)}`}
                onClick={() => openShift(s.id)}
              >
                Mở ca đó
              </Button>
            </div>
          ))}
        </section>
      )}

      {mode === 'shift' && ended && (
        <p role="note" className="rounded-xl border bg-muted px-4 py-3 type-label text-muted-foreground">
          Ca đã kết thúc lúc {timeOf(shift.endsAt)} {formatDate(dateOf(shift.endsAt))}. Phân công chỉ để xem, không đổi
          được.
        </p>
      )}

      {mode === 'shift' && <ProblemAlert problem={failure} />}
      {notice && (
        <p role="status" className="rounded-xl bg-success p-4 text-success-foreground">
          {notice}
        </p>
      )}

      {mode === 'week' ? null : !board ? (
        <p className="rounded-xl border bg-card p-4 text-muted-foreground">
          {shiftId && !failure ? 'Đang tải phân công của ca…' : 'Ngày này chưa có ca đã công bố để phân công.'}
        </p>
      ) : (
        <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_20rem]">
          <div className="flex min-w-0 flex-col gap-4">
            <section aria-labelledby="shift-residents" className="overflow-hidden rounded-xl border bg-card">
              <div className="flex flex-wrap items-center justify-between gap-3 p-4">
                <div>
                  <h2 id="shift-residents" className="type-title">
                    Người cao tuổi trong tầng
                  </h2>
                  <p className="type-body-sm text-muted-foreground">Chọn người phụ trách · Bấm tên để xem từng việc</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <InputGroup className="h-11 w-64 bg-popover">
                    <InputGroupAddon>
                      <SearchIcon aria-hidden="true" />
                    </InputGroupAddon>
                    <InputGroupInput
                      type="search"
                      aria-label="Tìm người cao tuổi theo tên"
                      placeholder="Tìm tên…"
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                    />
                  </InputGroup>
                  {manager && (
                    <Button
                      variant="outline"
                      className="h-11"
                      disabled={busy || !ready || ended}
                      onClick={copyPrevious}
                    >
                      Chép phân công ca trước
                    </Button>
                  )}
                </div>
              </div>
              <table className="w-full table-fixed text-left" aria-label="Phân công theo người cao tuổi">
                <thead className="bg-muted">
                  <tr className="type-caption text-muted-foreground uppercase">
                    <th scope="col" className="w-[40%] px-4 py-2 font-medium">
                      Người cao tuổi
                    </th>
                    <th scope="col" className="px-2 py-2 font-medium">
                      Người chăm sóc
                    </th>
                    <th scope="col" className="px-4 py-2 pl-2 font-medium">
                      Điều dưỡng
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {visible.map((row) => {
                    const id = row.resident.residentId
                    const name = residentName(id)
                    const sub = !row.present
                      ? 'Vắng mặt trong ca'
                      : [
                          !row.work.hasPlan && 'Chưa có kế hoạch',
                          // Chủ dự án 2026-12-01: ẩn số phút, chỉ hiện số việc
                          (row.work.count || row.work.hasPlan) && `${row.work.count} việc`,
                        ]
                          .filter(Boolean)
                          .join(' · ')
                    const nurseNeeded = row.work.needsNurse || row.nurse
                    return (
                      <tr key={id} id={`resident-${id}`} className="border-t">
                        <td className="px-4 py-2">
                          <button
                            type="button"
                            className="flex min-h-11 w-full items-center gap-3 rounded-lg text-left hover:bg-muted focus-visible:outline-ring"
                            onClick={() => setDetailId(id)}
                          >
                            <ResidentAvatar name={name} code={String(id)} className="size-9" />
                            <span className="flex min-w-0 flex-col">
                              <span className="type-label truncate">{name}</span>
                              <span className="type-caption text-muted-foreground">{sub}</span>
                            </span>
                          </button>
                        </td>
                        <td className="px-2 py-2">
                          {row.present ? (
                            <select
                              aria-label={`Người chăm sóc cho ${name}`}
                              aria-invalid={!row.caregiver || undefined}
                              value={row.caregiver ? String(row.caregiver.staffId) : ''}
                              disabled={!editable || busy}
                              onChange={(e) => choose(row, CAREGIVER, Number(e.target.value) || null)}
                              className={control}
                            >
                              <option value="">Chọn người chăm sóc</option>
                              {members.map((m) => (
                                <option key={m.staffId} value={m.staffId}>
                                  {staffName(m.staffId)}
                                  {m.role === NURSE ? ' · Điều dưỡng' : ''}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <span className="type-body-sm text-muted-foreground">Không cần trong ca</span>
                          )}
                        </td>
                        <td className="px-4 py-2 pl-2">
                          {row.present && nurseNeeded ? (
                            <select
                              aria-label={`Điều dưỡng cho ${name}`}
                              aria-invalid={!row.nurse || undefined}
                              value={row.nurse ? String(row.nurse.staffId) : ''}
                              disabled={!editable || busy}
                              onChange={(e) => choose(row, NURSE, Number(e.target.value) || null)}
                              className={control}
                            >
                              <option value="">Chọn điều dưỡng</option>
                              {members
                                .filter((m) => m.role === NURSE)
                                .map((m) => (
                                  <option key={m.staffId} value={m.staffId}>
                                    {staffName(m.staffId)}
                                  </option>
                                ))}
                            </select>
                          ) : (
                            <span className="flex h-11 items-center rounded-lg bg-muted px-3 type-body-sm text-muted-foreground">
                              {row.present ? 'Không có việc y tế' : 'Không cần trong ca'}
                            </span>
                          )}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
              {!visible.length && (
                <p className="border-t px-4 py-3 text-muted-foreground">
                  {board.rows.length ? 'Không có người cao tuổi khớp tên.' : 'Ca này chưa có người cao tuổi.'}
                </p>
              )}
            </section>

            <ShiftDutySection
              key={shift.id}
              shift={shift}
              duties={board.duties}
              places={places}
              members={members}
              staffName={staffName}
              canEdit={editable}
              busy={busy}
              onChange={(d, staffId) => {
                const member = members.find((m) => m.staffId === staffId)
                replace(
                  d,
                  {
                    staffId,
                    targetType: d.targetType,
                    targetId: d.targetId,
                    role: member?.role ?? d.role,
                    assignmentKind: d.assignmentKind,
                    assignedNurse: false,
                    startsAt: new Date(d.startsAt) < new Date() ? nextMinute() : d.startsAt,
                    endsAt: d.endsAt,
                  },
                  `Đã đổi người trực ${timeOf(d.startsAt)}–${timeOf(d.endsAt)} thành ${staffName(staffId)}.`,
                )
              }}
              onRemove={(d) => replace(d, null, `Đã bỏ giờ trực ${timeOf(d.startsAt)}–${timeOf(d.endsAt)}.`)}
              onAdd={(duty) =>
                replace(
                  null,
                  { ...duty, assignmentKind: 'SUPPORT', assignedNurse: false },
                  `Đã thêm giờ trực ${timeOf(duty.startsAt)}–${timeOf(duty.endsAt)} cho ${staffName(duty.staffId)}.`,
                )
              }
            />
          </div>

          <aside className="flex flex-col gap-4">
            <section aria-labelledby="shift-staff" className="flex flex-col gap-3 rounded-xl border bg-card p-4">
              <div>
                <h2 id="shift-staff" className="type-title">
                  Nhân viên trong ca
                </h2>
                <p className="type-body-sm text-muted-foreground">
                  {board.load.filter((l) => l.role === NURSE).length} điều dưỡng ·{' '}
                  {board.load.filter((l) => l.role === CAREGIVER).length} người chăm sóc
                </p>
              </div>
              <ul className="flex flex-col gap-3">
                {[...board.load]
                  .sort((a, b) => (a.role === b.role ? 0 : a.role === NURSE ? -1 : 1))
                  .map((l) => (
                    // Chủ dự án 2026-12-01: ẩn số phút và thanh thời lượng, chỉ hiện vai trò và số cụ
                    <li key={l.staffId} className="flex flex-col">
                      <span className="type-label">{staffName(l.staffId)}</span>
                      <span className="type-caption text-muted-foreground">
                        {CARE_ROLE_LABELS[l.role]} · {l.residents} cụ
                      </span>
                    </li>
                  ))}
              </ul>
              {!board.load.length && (
                <p className="type-body-sm text-muted-foreground">Ca chưa có điều dưỡng, nhân viên chăm sóc.</p>
              )}
            </section>

            {missing > 0 && (
              <section aria-labelledby="shift-notes" className="flex flex-col gap-2 rounded-xl border bg-card p-4">
                <h2 id="shift-notes" className="type-title text-destructive">
                  {missing} vị trí chưa có người
                </h2>
                <p className="type-label">Cần bổ sung người phụ trách</p>
                <p className="type-body-sm text-muted-foreground">
                  {board.missing
                    .slice(0, 3)
                    .map(
                      (m) =>
                        `${residentName(m.row.resident.residentId)} thiếu ${m.role === NURSE ? 'điều dưỡng' : 'người chăm sóc'}`,
                    )
                    .join('. ')}
                  {missing > 3 ? `. Còn ${missing - 3} vị trí khác.` : '.'}
                </p>
                <Button
                  variant="link"
                  className="h-auto self-start p-0"
                  onClick={() => {
                    const first = board.missing[0]
                    setQuery('')
                    const role = first.role === NURSE ? 'Điều dưỡng' : 'Người chăm sóc'
                    const name = residentName(first.row.resident.residentId)
                    requestAnimationFrame(() =>
                      document.querySelector(`select[aria-label="${role} cho ${name}"]`)?.focus(),
                    )
                  }}
                >
                  Đi tới vị trí còn thiếu
                </Button>
              </section>
            )}
          </aside>
        </div>
      )}

      {mode === 'shift' && board && (
        <div className="sticky bottom-0 z-10 flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card px-4 py-3 shadow-md">
          <div className="flex flex-col">
            <p className="type-label text-success-foreground">
              {board.pending
                ? `Còn ${board.pending} việc chưa gửi`
                : board.sent
                  ? `Đã gửi ${board.sent} việc cho nhân viên`
                  : 'Chưa có việc theo kế hoạch trong ca'}
            </p>
            <p className="type-caption text-muted-foreground">
              {ended
                ? 'Ca đã kết thúc, không đổi người phụ trách được.'
                : missing
                  ? `Còn ${missing} vị trí chưa có người: vẫn gửi được, việc của vị trí đó thành việc chung của ca.`
                  : 'Đổi người phụ trách được lưu ngay. Nhân viên chỉ thấy công việc sau khi anh/chị gửi.'}
            </p>
          </div>
          {create && (
            <Button
              className="h-11 min-w-52"
              disabled={!ready || busy || (!weekly && (ended || !board.pending))}
              onClick={() => setDialog('send')}
            >
              {sendLabel}
            </Button>
          )}
        </div>
      )}

      {board && (
        <ShiftResidentDetail
          row={detailRow}
          shift={shift}
          shiftName={shiftLabel(shift)}
          members={members}
          staffName={staffName}
          residentName={residentName}
          canReassign={create && !ended}
          onClose={() => setDetailId(null)}
          onChanged={() => setRevision((n) => n + 1)}
        />
      )}
      {dialog?.nextDay && (
        <Dialog open onOpenChange={(next) => !next && setDialog(null)}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Ngày này còn ca chưa phân đủ</DialogTitle>
              <DialogDescription>Phân đủ người cho các ca này trước khi sang ngày sau.</DialogDescription>
            </DialogHeader>
            <ul className="flex flex-col gap-1 type-body-sm">
              {dialog.nextDay.map((s) => (
                <li key={s.id}>{`${shiftName(s)}: còn ${gapOf(s)} vị trí chưa có người`}</li>
              ))}
            </ul>
            <DialogFooter>
              <Button
                variant="outline"
                className="h-11"
                onClick={() => {
                  setDialog(null)
                  changeDate(nextDate(date))
                }}
              >
                Vẫn sang ngày sau
              </Button>
              <Button className="h-11" onClick={() => openShift(dialog.nextDay[0].id)}>
                Mở ca còn thiếu
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
      {dialog?.copy && (
        <Dialog open onOpenChange={(next) => !next && setDialog(null)}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Thay người đã chọn theo ca trước?</DialogTitle>
              <DialogDescription>
                {`${dialog.copy.replace.length} vị trí đã có người khác với ca hôm trước.`}
                {dialog.copy.add.length ? ` ${dialog.copy.add.length} vị trí còn trống vẫn được chép.` : ''}
              </DialogDescription>
            </DialogHeader>
            <ul className="flex flex-col gap-1 type-body-sm">
              {dialog.copy.replace.map(({ from, current }) => (
                <li key={`${from.targetId}:${from.role}`}>
                  {`${residentName(from.targetId)}: ${from.role === NURSE ? 'điều dưỡng' : 'người chăm sóc'} ${staffName(current.staffId)} → ${staffName(from.staffId)}`}
                </li>
              ))}
            </ul>
            <DialogFooter>
              <Button variant="outline" className="h-11" onClick={() => applyCopy(dialog.copy, false)}>
                Giữ người đã chọn
              </Button>
              <Button className="h-11" onClick={() => applyCopy(dialog.copy, true)}>
                Thay theo ca trước
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
      {create && board && dialog === 'send' && (
        <ShiftSendDialog
          open
          onOpenChange={(next) => !next && setDialog(null)}
          shiftId={shift.id}
          context={context}
          board={board}
          weekLabel={
            weekDates.length
              ? `${weekShift} (${formatDate(weekDates[0])} – Chủ nhật ${formatDate(weekDates.at(-1))})`
              : ''
          }
          onWeek={weekly ? sendWeek : undefined}
          onSent={(result, week) => {
            setDialog(null)
            const weekText = !week
              ? ''
              : week.shifts
                ? ` Các ngày sau: ${week.shifts} ca, phân thêm ${week.assigned} vị trí, gửi ${week.created} việc.${week.missed ? ` ${week.missed} vị trí không chép được (người phụ trách không có trong ca hoặc không còn hợp lệ) ngày ${week.missedDays.map(formatDate).join(', ')}: mở ca đó để phân tay.` : ''}${week.failed ? ` ${week.failed} ca chưa gửi được, mở ca đó để gửi lại.` : ''}`
                : ' Các ngày sau trong tuần không có ca cùng giờ, cùng tầng chưa bắt đầu.'
            setNotice(
              `Đã gửi ${result.created} việc cho nhân viên trong ca.${result.skipped ? ` ${result.skipped} mốc không lập được (đã có việc, đã qua giờ hoặc không còn hợp lệ).` : ''}${weekText}`,
            )
            setRevision((n) => n + 1)
          }}
        />
      )}
      {data && (
        <ShiftSourceDialog
          open={dialog === 'batch-source'}
          onOpenChange={(open) => !open && setDialog('batch')}
          subtitle={context}
          source={data.source}
          tasks={data.tasks}
          people={residents}
        />
      )}
      {create && data && (dialog === 'batch' || dialog === 'batch-source') && (
        <ShiftTaskBatchDialog
          open={dialog === 'batch'}
          onClose={() => setDialog(null)}
          subtitle={context}
          shiftId={shift.id}
          source={data.source}
          tasks={data.tasks}
          shiftMembers={members}
          people={residents}
          types={types}
          rows={rows}
          setRows={setRows}
          activeKey={activeKey}
          setActiveKey={setActiveKey}
          onSaved={(created, count, week = { created: 0, failed: false }) => {
            setDialog(null)
            setRows([])
            const weekText = week.failed
              ? ' Chưa lập được hết các ca khác trong tuần, mở ca đó để lập tiếp.'
              : week.created
                ? ` Lập thêm ${week.created} công việc ở các ca khác trong tuần.`
                : ''
            setNotice(`Đã lập ${count} công việc của ca.${weekText}`)
            setRevision((n) => n + 1)
          }}
          onCompare={() => setDialog('batch-source')}
        />
      )}
    </div>
  )
}

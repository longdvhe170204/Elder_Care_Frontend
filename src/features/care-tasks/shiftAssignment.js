// Số liệu hiển thị của màn Phân công chăm sóc trong ca (Q-478): việc của từng người cao tuổi, người phụ trách theo vai
// trò, tải nhân viên theo thời lượng dự kiến. Chỉ tính để hiển thị, không tự phân người (Q-306, Q-307).
import { BASIS, needsOf, plannedAtOf, timeOf } from './shiftPlanning'

export const CAREGIVER = 'CAREGIVER'
export const NURSE = 'NURSING_STAFF'
export const CARE_ROLE_LABELS = { [CAREGIVER]: 'Chăm sóc', [NURSE]: 'Điều dưỡng' }
const LIVE = ['DRAFT', 'SCHEDULED', 'ACTIVE']
// Còn tính là người phụ trách: chưa kết thúc, hoặc hết giờ tự nhiên (không ghi giờ kết thúc sớm) để ca đã qua vẫn xem được
const counts = (a) =>
  LIVE.includes(a.status) ||
  (a.status === 'ENDED' && (!a.actualEndAt || new Date(a.actualEndAt) >= new Date(a.endsAt)))
const OPEN_TASKS = ['NOT_YET_DUE', 'DUE', 'OVERDUE']

// Vai trò làm việc: Điều dưỡng hoặc Chăm sóc (việc của vai trò khác tính vào Chăm sóc như lúc giao việc)
export const careRole = (role) => (role === NURSE ? NURSE : CAREGIVER)

// Người cao tuổi đang ở trong viện trong ca (vắng, nằm viện thì không cần người phụ trách)
export const present = (resident) => !resident.attendance || resident.attendance === 'IN_RESIDENCE'

export const isOpenTask = (task) => OPEN_TASKS.includes(task.status)

// Loại "Hỗ trợ ăn" dùng cho việc theo bữa: loại hiệu lực đầu tiên của nhóm hỗ trợ ăn (như backend CareWeekPlanning)
export function eatingTypeOf(types) {
  return [...types].filter((t) => t.group === 'EATING_ASSISTANCE').sort((a, b) => a.id - b.id)[0] ?? null
}

// Phân công chính còn hiệu lực của người cao tuổi theo vai trò (008, đối tượng RESIDENT)
export function residentAssignment(assignments, residentId, role) {
  return (
    assignments.find(
      (a) =>
        a.targetType === 'RESIDENT' &&
        a.targetId === residentId &&
        a.role === role &&
        a.assignmentKind === 'PRIMARY' &&
        counts(a),
    ) ?? null
  )
}

// Giờ trực chung: phân công còn hiệu lực của ca không gắn với một người cao tuổi
export const dutyAssignments = (assignments) =>
  assignments
    .filter((a) => a.targetType !== 'RESIDENT' && counts(a))
    .sort((a, b) => new Date(a.startsAt) - new Date(b.startsAt))

export const minutesBetween = (from, to) => Math.max(0, Math.round((new Date(to) - new Date(from)) / 60_000))

// Việc của một người cao tuổi trong ca, theo giờ dự kiến: việc đã lập (đã gửi) và mốc kế hoạch, bữa chưa lập. Mốc
// chưa lập đã qua giờ thì gửi cũng không lập (backend bỏ qua), đánh dấu past.
export function residentWork(resident, shift, tasks, typeById, eating, now = new Date()) {
  const id = resident.residentId
  const minutesOf = (typeId) => typeById[typeId]?.estimatedMinutes ?? 0
  const entries = needsOf(resident, shift, tasks, []).entries
  const planEntries = entries.filter((e) => e.planItemId)
  const eatingPlanned = planEntries.some((e) => typeById[e.taskTypeId]?.group === 'EATING_ASSISTANCE')
  const roleOfEntry = (e) => careRole(e.role ?? typeById[e.taskTypeId]?.defaultRole)
  // Q-475, Q-571: mốc sinh hoạt có loại công việc thành việc (backend lập khi gửi và đã lọc: người có kế hoạch chỉ còn
  // mốc riêng của mức chăm sóc)
  const routine = (e) => e.basis.startsWith('DAILY_ROUTINE:') && e.taskTypeId
  // Q-508: việc của phụ phí chăm sóc trong hợp đồng (sonde, thay băng…), cả khi đã có kế hoạch (backend lập khi gửi)
  const supplement = (e) => e.basis.startsWith('CARE_SUPPLEMENT:') && e.taskTypeId
  const pending = entries
    .filter(
      (e) =>
        e.state === 'TODO' &&
        (e.planItemId || routine(e) || supplement(e) || (e.basis.startsWith('MEAL:') && eating && !eatingPlanned)),
    )
    .map((e) => {
      const own = e.planItemId || routine(e) || supplement(e)
      const typeId = own ? e.taskTypeId : eating.id
      const at = e.plannedAt ?? plannedAtOf(shift, e.time)
      return {
        key: `${e.basis}@${e.time}`,
        at,
        time: e.time,
        label: own ? e.text || typeById[typeId]?.name || 'Việc theo kế hoạch' : `${eating.name}${e.text ? ` · ${e.text}` : ''}`,
        source: e.planItemId
          ? 'Kế hoạch chăm sóc'
          : supplement(e)
            ? BASIS.CARE_SUPPLEMENT
            : own
              ? BASIS.DAILY_ROUTINE
              : BASIS.MEAL,
        typeId,
        role: own ? roleOfEntry(e) : careRole(eating.defaultRole),
        minutes: minutesOf(typeId),
        sent: false,
        past: new Date(at) < now,
      }
    })
  const sent = tasks
    .filter((t) => t.residentId === id && t.status !== 'CANCELLED')
    .map((t) => {
      const entry = t.basis && planEntries.find((e) => e.basis === `${t.basis.type}:${t.basis.id}`)
      return {
        key: `task-${t.id}`,
        at: t.plannedAt,
        time: timeOf(t.plannedAt),
        label: t.content || t.taskType || 'Công việc',
        source: t.basis?.type === 'CARE_PLAN_ITEM' ? 'Kế hoạch chăm sóc' : BASIS[t.basis?.type] || 'Công việc',
        typeId: t.taskTypeId,
        role: entry ? roleOfEntry(entry) : careRole(typeById[t.taskTypeId]?.defaultRole),
        minutes: minutesOf(t.taskTypeId),
        sent: true,
        past: false,
        task: t,
      }
    })
  const items = [...sent, ...pending].sort((a, b) => new Date(a.at) - new Date(b.at))
  const counted = items.filter((i) => !i.past)
  const sum = (role) => counted.filter((i) => i.role === role).reduce((n, i) => n + i.minutes, 0)
  return {
    items,
    count: counted.length,
    minutes: counted.reduce((n, i) => n + i.minutes, 0),
    care: { count: counted.filter((i) => i.role === CAREGIVER).length, minutes: sum(CAREGIVER) },
    medical: { count: counted.filter((i) => i.role === NURSE).length, minutes: sum(NURSE) },
    pending: pending.filter((i) => !i.past).length,
    hasPlan: (resident.planItems ?? []).length > 0,
    needsNurse: counted.some((i) => i.role === NURSE),
  }
}

// Bảng phân công của ca: mỗi người cao tuổi kèm việc, người phụ trách; số vị trí còn thiếu; tải từng nhân viên
export function shiftBoard({ source, tasks, assignments, types, now = new Date() }) {
  const typeById = Object.fromEntries(types.map((t) => [t.id, t]))
  const eating = eatingTypeOf(types)
  const rows = source.residents.map((r) => {
    const work = residentWork(r, source.shift, tasks, typeById, eating, now)
    return {
      resident: r,
      present: present(r),
      work,
      caregiver: residentAssignment(assignments, r.residentId, CAREGIVER),
      nurse: residentAssignment(assignments, r.residentId, NURSE),
    }
  })
  const here = rows.filter((r) => r.present)
  const needNurse = here.filter((r) => r.work.needsNurse)
  const duties = dutyAssignments(assignments)
  const missingCare = here.filter((r) => !r.caregiver)
  const missingNurse = needNurse.filter((r) => !r.nurse)
  const members = (source.members ?? []).filter((m) => m.role === CAREGIVER || m.role === NURSE)
  // Điều dưỡng có thể được phân làm người chăm sóc (Q-475 ghi thay): cộng phút theo từng vai trò người đó đảm nhận
  const load = members.map((m) => {
    const role = m.role
    const asCare = here.filter((r) => r.caregiver?.staffId === m.staffId)
    const asNurse = here.filter((r) => r.nurse?.staffId === m.staffId)
    const mine = new Set([...asCare, ...asNurse])
    const careMinutes =
      asCare.reduce((n, r) => n + r.work.care.minutes, 0) + asNurse.reduce((n, r) => n + r.work.medical.minutes, 0)
    const dutyMinutes = duties
      .filter((d) => d.staffId === m.staffId)
      .reduce((n, d) => n + minutesBetween(d.startsAt, d.endsAt), 0)
    return { staffId: m.staffId, role, residents: mine.size, minutes: careMinutes + dutyMinutes }
  })
  return {
    rows,
    duties,
    load,
    present: here.length,
    withCaregiver: here.length - missingCare.length,
    needNurse: needNurse.length,
    withNurse: needNurse.length - missingNurse.length,
    missing: [...missingCare.map((r) => ({ row: r, role: CAREGIVER })), ...missingNurse.map((r) => ({ row: r, role: NURSE }))],
    pending: here.reduce((n, r) => n + r.work.pending, 0),
    sent: tasks.filter((t) => t.status !== 'CANCELLED').length,
    staffInvolved: new Set([
      ...here.flatMap((r) => [r.caregiver?.staffId, r.nurse?.staffId]).filter(Boolean),
      ...duties.map((d) => d.staffId),
    ]).size,
  }
}

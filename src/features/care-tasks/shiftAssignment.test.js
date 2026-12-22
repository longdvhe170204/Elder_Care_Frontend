import { describe, expect, it } from 'vitest'
import { shiftBoard } from './shiftAssignment'

const shift = { id: 5, startsAt: '2026-12-01T06:00:00+07:00', endsAt: '2026-12-01T14:00:00+07:00', floorAreaId: 2 }
const types = [
  { id: 1, name: 'Vệ sinh cá nhân', group: 'PERSONAL_HYGIENE', defaultRole: 'CAREGIVER', estimatedMinutes: 20 },
  { id: 2, name: 'Đo huyết áp', group: 'VITAL_SIGN_MEASUREMENT', defaultRole: 'NURSING_STAFF', estimatedMinutes: 10 },
  { id: 3, name: 'Hỗ trợ ăn', group: 'EATING_ASSISTANCE', defaultRole: 'CAREGIVER', estimatedMinutes: 20 },
]
const item = (id, taskTypeId, performerRole, content) => ({ id, taskTypeId, performerRole, content })
const lan = {
  residentId: 11,
  attendance: 'IN_RESIDENCE',
  planItems: [item(101, 1, 'CAREGIVER', 'Vệ sinh buổi sáng'), item(102, 2, 'NURSING_STAFF', 'Đo huyết áp')],
  planOccurrences: [
    { itemId: 101, plannedAt: '2026-12-01T01:30:00Z' },
    { itemId: 102, plannedAt: '2026-12-01T02:00:00Z' },
  ],
  otherSources: [{ type: 'MEAL', id: 900, at: '2026-12-01T04:30:00Z', description: 'Bữa trưa' }],
}
const tam = { residentId: 12, attendance: 'IN_RESIDENCE', planItems: [], planOccurrences: [], otherSources: [] }
const absent = { ...tam, residentId: 13, attendance: 'TEMPORARILY_ABSENT' }
const source = {
  shift,
  members: [
    { staffId: 7, role: 'CAREGIVER' },
    { staffId: 8, role: 'NURSING_STAFF' },
  ],
  residents: [lan, tam, absent],
}
const assign = (id, staffId, targetId, role, extra = {}) => ({
  id,
  staffId,
  targetType: 'RESIDENT',
  targetId,
  role,
  assignmentKind: 'PRIMARY',
  status: 'SCHEDULED',
  ...extra,
})
const now = new Date('2026-12-01T00:00:00Z')

describe('shiftBoard (Q-478)', () => {
  it('đếm việc, phút theo vai trò; bữa thành việc Hỗ trợ ăn; vắng mặt không tính', () => {
    const board = shiftBoard({ source, tasks: [], assignments: [], types, now })
    const row = board.rows[0]
    expect(row.work.count).toBe(3)
    expect(row.work.minutes).toBe(50)
    expect(row.work.care).toEqual({ count: 2, minutes: 40 })
    expect(row.work.medical).toEqual({ count: 1, minutes: 10 })
    expect(row.work.items.map((i) => i.label)).toEqual(['Vệ sinh buổi sáng', 'Đo huyết áp', 'Hỗ trợ ăn · Bữa trưa'])
    expect(board.present).toBe(2)
    expect(board.needNurse).toBe(1)
    expect(board.pending).toBe(3)
    // Hai người cần người chăm sóc, một người cần điều dưỡng
    expect(board.missing).toHaveLength(3)
  })

  it('ca đã kết thúc: phân công hết giờ tự nhiên vẫn là người phụ trách, phân công kết thúc sớm thì không', () => {
    const endsAt = '2026-12-01T07:00:00Z'
    const assignments = [
      assign(1, 7, 11, 'CAREGIVER', { status: 'ENDED', endsAt, actualEndAt: null }),
      assign(2, 8, 11, 'NURSING_STAFF', { status: 'ENDED', endsAt, actualEndAt: '2026-12-01T03:00:00Z' }),
    ]
    const board = shiftBoard({ source, tasks: [], assignments, types, now: new Date('2026-12-01T08:00:00Z') })
    expect(board.withCaregiver).toBe(1)
    expect(board.withNurse).toBe(0)
  })

  it('người phụ trách lấy phân công chính còn hiệu lực; tải nhân viên cộng phút việc và giờ trực', () => {
    const assignments = [
      assign(1, 7, 11, 'CAREGIVER'),
      assign(2, 8, 11, 'NURSING_STAFF'),
      assign(3, 7, 12, 'CAREGIVER', { status: 'CANCELLED' }),
      {
        id: 4,
        staffId: 7,
        targetType: 'FLOOR',
        targetId: 2,
        role: 'CAREGIVER',
        assignmentKind: 'SUPPORT',
        status: 'SCHEDULED',
        startsAt: '2026-12-01T01:00:00Z',
        endsAt: '2026-12-01T03:00:00Z',
      },
    ]
    const board = shiftBoard({ source, tasks: [], assignments, types, now })
    expect(board.withCaregiver).toBe(1)
    expect(board.withNurse).toBe(1)
    expect(board.missing.map((m) => [m.row.resident.residentId, m.role])).toEqual([[12, 'CAREGIVER']])
    expect(board.duties).toHaveLength(1)
    expect(board.load).toEqual([
      { staffId: 7, role: 'CAREGIVER', residents: 1, minutes: 40 + 120 },
      { staffId: 8, role: 'NURSING_STAFF', residents: 1, minutes: 10 },
    ])
    expect(board.staffInvolved).toBe(2)
  })

  it('việc đã lập thay mốc cùng căn cứ; mốc đã qua giờ không tính vào việc chờ gửi', () => {
    const tasks = [
      {
        id: 50,
        residentId: 11,
        taskTypeId: 1,
        content: 'Vệ sinh buổi sáng',
        basis: { type: 'CARE_PLAN_ITEM', id: 101 },
        plannedAt: '2026-12-01T01:30:00Z',
        performer: 'Nguyễn Thị Thu',
        status: 'NOT_YET_DUE',
      },
    ]
    const later = new Date('2026-12-01T02:30:00Z')
    const board = shiftBoard({ source, tasks, assignments: [], types, now: later })
    const work = board.rows[0].work
    expect(work.items.map((i) => [i.label, i.sent, i.past])).toEqual([
      ['Vệ sinh buổi sáng', true, false],
      ['Đo huyết áp', false, true],
      ['Hỗ trợ ăn · Bữa trưa', false, false],
    ])
    expect(work.pending).toBe(1)
    expect(board.sent).toBe(1)
  })

  it('Q-475, Q-571: mốc sinh hoạt có loại công việc là việc chờ gửi, kể cả khi đã có kế hoạch, vai trò theo loại', () => {
    const hung = {
      ...tam,
      otherSources: [
        { type: 'DAILY_ROUTINE', id: 50, at: '2026-12-01T01:30:00Z', description: 'Đo huyết áp buổi sáng', taskTypeId: 2 },
      ],
    }
    const withPlan = { ...lan, otherSources: [{ type: 'DAILY_ROUTINE', id: 51, at: '2026-12-01T02:30:00Z', description: 'Hỗ trợ vận động', taskTypeId: 1 }] }
    const board = shiftBoard({ source: { ...source, residents: [hung, withPlan] }, tasks: [], assignments: [], types, now })
    expect(board.rows[0].work.pending).toBe(1)
    expect(board.rows[0].work.items[0]).toMatchObject({ label: 'Đo huyết áp buổi sáng', role: 'NURSING_STAFF', minutes: 10 })
    expect(board.rows[0].work.needsNurse).toBe(true)
    // Đã có kế hoạch: backend chỉ gửi mốc riêng của mức chăm sóc, vẫn là việc chờ gửi
    expect(board.rows[1].work.items.map((i) => i.label)).toContain('Hỗ trợ vận động')
  })

  it('Q-508: việc của phụ phí chăm sóc (sonde) là việc chờ gửi cả khi đã có kế hoạch, ghi nguồn Phụ phí chăm sóc', () => {
    const withPlan = {
      ...lan,
      otherSources: [{ type: 'CARE_SUPPLEMENT', id: 2, at: '2026-12-01T04:00:00Z', description: 'Cho ăn qua sonde', taskTypeId: 2 }],
    }
    const board = shiftBoard({ source: { ...source, residents: [withPlan] }, tasks: [], assignments: [], types, now })
    expect(board.rows[0].work.items.find((i) => i.label === 'Cho ăn qua sonde')).toMatchObject({
      source: 'Phụ phí chăm sóc',
      role: 'NURSING_STAFF',
      sent: false,
    })
  })
})

// Ca đã công bố theo khoảng ngày, dùng chung cho thanh ca và phần Lịch tuần của màn Phân công chăm sóc trong ca
import { getMeShifts, getShiftSchedules } from '@/api'
import { dateOf, nextDate } from './shiftPlanning'

// Ca đã công bố bắt đầu trong [from, to): Trưởng tầng, Quản lý viện theo lịch của tháng (kèm tầng), người khác theo ca
// của mình. Khoảng qua hai tháng thì tải lịch của cả hai tháng.
export async function publishedShifts(from, to, manager) {
  let all
  if (manager) {
    const last = new Date(`${to}T00:00:00Z`)
    last.setUTCDate(last.getUTCDate() - 1)
    const months = [...new Set([from.slice(0, 7), last.toISOString().slice(0, 7)])]
    const pages = await Promise.all(months.map((month) => getShiftSchedules({ query: { month } })))
    all = pages
      .flatMap((p) => p.data)
      .filter((s) => s.status === 'PUBLISHED')
      .flatMap((s) => s.shifts.map((x) => ({ ...x, floorId: s.scopeType === 'FLOOR' ? s.scopeId : null })))
      .filter((s) => s.status !== 'CANCELLED')
  } else {
    all = (await getMeShifts({ query: { from, to } })).data.filter((s) => !['DRAFT', 'CANCELLED'].includes(s.status))
  }
  const seen = new Set()
  return all
    .filter((s) => {
      const day = dateOf(s.startsAt)
      if (day < from || day >= to || seen.has(s.id)) return false
      seen.add(s.id)
      return true
    })
    .sort((a, b) => new Date(a.startsAt) - new Date(b.startsAt) || (a.floorId ?? 0) - (b.floorId ?? 0))
}

// Chạy work cho từng phần tử, tối đa limit phần tử cùng lúc; dừng lấy phần tử mới khi active() trả false (đã rời màn,
// đổi tuần). work tự xử lý lỗi của mình.
export function eachLimited(items, limit, work, active = () => true) {
  let next = 0
  const run = async () => {
    while (next < items.length && active()) await work(items[next++])
  }
  return Promise.all(Array.from({ length: Math.min(limit, items.length) }, run))
}

// Bảy ngày (YYYY-MM-DD) của tuần chứa ngày đã cho, từ thứ Hai tới Chủ nhật (chủ dự án 2026-12-09)
export function weekOf(date) {
  const d = new Date(`${date}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7))
  const days = [d.toISOString().slice(0, 10)]
  while (days.length < 7) days.push(nextDate(days.at(-1)))
  return days
}

// Buổi của ca theo giờ bắt đầu (giờ Việt Nam): sáng trước 12:00, chiều trước 18:00, còn lại là đêm
export function partOf(time) {
  const hour = Number(time.slice(0, 2))
  return hour >= 5 && hour < 12 ? 'MORNING' : hour >= 12 && hour < 18 ? 'AFTERNOON' : 'NIGHT'
}

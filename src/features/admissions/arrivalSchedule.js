// Lịch đến bán trú (BR-M02-16) và dịch vụ của yêu cầu điều chỉnh hợp đồng ghi bằng chữ: thứ, giờ đến, giờ về thay cho
// "N dòng lịch"; tên dịch vụ thay cho "N dịch vụ" (góp ý test BF-08 2026-11-30). dayOfWeek của backend: 1 là thứ Hai,
// 7 là Chủ nhật; một dòng có đúng một trong dayOfWeek hoặc date (api-004 arrivalSchedule).

export const DAY_NAMES = {
  1: 'Thứ Hai',
  2: 'Thứ Ba',
  3: 'Thứ Tư',
  4: 'Thứ Năm',
  5: 'Thứ Sáu',
  6: 'Thứ Bảy',
  7: 'Chủ nhật',
}

const hhmm = (t) => (t ?? '').slice(0, 5)

const dateText = (iso) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso ?? '')
  return m ? `${m[3]}/${m[2]}/${m[1]}` : (iso ?? '')
}

export const scheduleTime = (row) => `${hhmm(row.arrivalTime)} – ${hhmm(row.departureTime)}`

const keyOf = (row) => (Number.isInteger(row.dayOfWeek) ? `d${row.dayOfWeek}` : `date:${row.date}`)

const dayLabel = (row) =>
  Number.isInteger(row.dayOfWeek) ? (DAY_NAMES[row.dayOfWeek] ?? `Thứ mã ${row.dayOfWeek}`) : `Ngày ${dateText(row.date)}`

// Thứ trong tuần trước (theo thứ tự), ngày cụ thể sau (theo ngày)
const order = (a, b) => {
  const wa = Number.isInteger(a.dayOfWeek)
  const wb = Number.isInteger(b.dayOfWeek)
  if (wa && wb) return a.dayOfWeek - b.dayOfWeek
  if (wa !== wb) return wa ? -1 : 1
  return String(a.date).localeCompare(String(b.date))
}

// "Thứ Hai – Thứ Sáu 07:30 – 17:00; Thứ Bảy 08:00 – 11:30": gộp các thứ liền nhau có cùng giờ
export function arrivalScheduleLabel(rows) {
  const list = [...(rows ?? [])].sort(order)
  if (list.length === 0) return 'Chưa có lịch'
  const groups = []
  for (const row of list) {
    const time = scheduleTime(row)
    const last = groups[groups.length - 1]
    if (
      last &&
      Number.isInteger(row.dayOfWeek) &&
      Number.isInteger(last.to) &&
      last.time === time &&
      row.dayOfWeek === last.to + 1
    ) {
      last.to = row.dayOfWeek
    } else {
      groups.push({ row, from: row.dayOfWeek, to: row.dayOfWeek, time })
    }
  }
  return groups
    .map((g) => {
      if (!Number.isInteger(g.from)) return `${dayLabel(g.row)} ${g.time}`
      const days = g.from === g.to ? DAY_NAMES[g.from] : `${DAY_NAMES[g.from]} – ${DAY_NAMES[g.to]}`
      return `${days} ${g.time}`
    })
    .join('; ')
}

// So lịch hiện tại với lịch mới theo thứ (hoặc ngày): mỗi dòng có trạng thái same, added, removed, changed
export function arrivalScheduleDiff(before, after) {
  const prev = new Map((before ?? []).map((r) => [keyOf(r), r]))
  const next = new Map((after ?? []).map((r) => [keyOf(r), r]))
  const rows = []
  for (const [key, row] of next) {
    const old = prev.get(key)
    const time = scheduleTime(row)
    if (!old) rows.push({ key, row, label: dayLabel(row), time, status: 'added' })
    else if (scheduleTime(old) !== time)
      rows.push({ key, row, label: dayLabel(row), time, oldTime: scheduleTime(old), status: 'changed' })
    else rows.push({ key, row, label: dayLabel(row), time, status: 'same' })
  }
  for (const [key, row] of prev)
    if (!next.has(key)) rows.push({ key, row, label: dayLabel(row), time: scheduleTime(row), status: 'removed' })
  return rows.sort((a, b) => order(a.row, b.row))
}

// Dịch vụ: dòng của yêu cầu có action ADD, REMOVE ("Thêm: A, B; bớt: C"); dòng của hợp đồng không có action (liệt kê tên)
// Dòng của hợp đồng: bỏ phí lưu trú, dịch vụ chăm sóc, buổi bán trú (đổi qua loại thay đổi khác, không phải "dịch vụ"
// với người đọc; D kiểm thử 2026-12-20)
const NOT_EXTRA = ['CARE', 'RESIDENCY_FEE', 'DAY_CARE_SESSION']

// Bên trước của yêu cầu dịch vụ: dịch vụ thêm thì "Chưa có A", bớt thì "Đang có B" (D duyệt 2026-12-20)
export function serviceBeforeLabel(lines, names = {}) {
  const nameOf = (s) => names[s.serviceId] ?? s.serviceName ?? s.name ?? `Dịch vụ mã ${s.serviceId}`
  const added = lines.filter((s) => s.action === 'ADD').map(nameOf)
  const removed = lines.filter((s) => s.action === 'REMOVE').map(nameOf)
  const parts = []
  if (added.length) parts.push(`Chưa có ${added.join(', ')}`)
  if (removed.length) parts.push(`${added.length ? 'đang' : 'Đang'} có ${removed.join(', ')}`)
  return parts.join('; ')
}

export function serviceListLabel(lines, names = {}, types = {}) {
  const all = lines ?? []
  const list = all.some((s) => s.action) ? all : all.filter((s) => !NOT_EXTRA.includes(types[s.serviceId] ?? s.type))
  if (list.length === 0) return 'Chưa có dịch vụ thêm'
  const nameOf = (s) => names[s.serviceId] ?? s.serviceName ?? s.name ?? `Dịch vụ mã ${s.serviceId}`
  if (!list.some((s) => s.action)) return list.map(nameOf).join(', ')
  const added = list.filter((s) => s.action === 'ADD').map(nameOf)
  const removed = list.filter((s) => s.action === 'REMOVE').map(nameOf)
  const parts = []
  if (added.length) parts.push(`Thêm ${added.join(', ')}`)
  if (removed.length) parts.push(`${added.length ? 'bớt' : 'Bớt'} ${removed.join(', ')}`)
  return parts.join('; ')
}

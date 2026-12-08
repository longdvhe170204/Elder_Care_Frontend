import { getResidents } from '@/api'

// GET /residents phân trang theo con trỏ (20 dòng, nextCursor); màn Số dư cần cả viện nên đọc hết các trang (audit
// 2026-12-04: trước đó người thứ 21 trở đi không có trong danh sách, bảng Tình trạng chỉ hiện mã hồ sơ)
export async function allResidents() {
  const items = []
  let cursor
  do {
    const { data } = await getResidents({ query: cursor ? { cursor } : {} })
    items.push(...(data.items ?? []))
    cursor = data.nextCursor
  } while (cursor)
  return items
}

import { getResidents } from '@/api'

// GET /residents phân trang theo con trỏ (20 dòng, nextCursor); ô chọn và bảng cần đủ người nên đọc hết các trang (audit
// 2026-12-04, chạy UAT 2026-12-14: trước đó người thứ 21 trở đi không chọn được)
export async function allResidents(query = {}) {
  const items = []
  let cursor
  do {
    const { data } = await getResidents({ query: cursor ? { ...query, cursor } : query })
    items.push(...(data.items ?? []))
    cursor = data.nextCursor
  } while (cursor)
  return items
}

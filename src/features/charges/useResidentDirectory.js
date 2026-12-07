import { useEffect, useState } from 'react'
import { getResidents } from '@/api'

// Danh sách người cao tuổi trong phạm vi quyền (GET /residents của api-001) để chọn, tìm theo tên thay cho ô nhập mã
// (demo 2026-11-25). null: đang tải; rỗng: không đọc được thì màn quay về ô nhập mã như trước.
// Góp ý demo BF-10 (2026-12-01): các ô mở cùng lúc dùng chung lần gọi đang chạy; xong thì lần mở sau gọi lại.
// Góp ý demo BF-10 (2026-12-06): API trả 20 người một trang (nextCursor), đọc hết các trang để người ở trang sau có tên.
let pending = null
async function allPages() {
  const items = []
  let cursor
  do {
    const { data } = await getResidents({ query: cursor ? { cursor } : {} })
    items.push(...(data?.items ?? []))
    cursor = data?.nextCursor
  } while (cursor)
  return items
}
function loadResidents() {
  pending ??= allPages().finally(() => {
    pending = null
  })
  return pending
}

export function useResidentDirectory() {
  const [residents, setResidents] = useState(null)
  useEffect(() => {
    let live = true
    loadResidents()
      .then((items) => live && setResidents(items))
      .catch(() => live && setResidents([]))
    return () => {
      live = false
    }
  }, [])
  return residents
}

// "Họ tên (mã hồ sơ)"; không có trong danh sách thì "Người cao tuổi mã …"
export function residentLabel(residents, id) {
  const r = (residents ?? []).find((x) => x.id === Number(id))
  if (!r) return `Người cao tuổi mã ${id}`
  const name = r.personalInfo?.fullName ?? `Mã ${r.id}`
  return r.profileCode ? `${name} (${r.profileCode})` : name
}

// Họ tên để lấy chữ cái ảnh đại diện; không có trong danh sách thì ""
export function residentFullName(residents, id) {
  return (residents ?? []).find((x) => x.id === Number(id))?.personalInfo?.fullName ?? ''
}

// Mã hồ sơ (dòng phụ dưới tên); không có trong danh sách thì ""
export function residentCode(residents, id) {
  return (residents ?? []).find((x) => x.id === Number(id))?.profileCode ?? ''
}

// So khớp không phân biệt hoa thường, bỏ dấu tiếng Việt, theo họ tên hoặc mã hồ sơ
const fold = (text) =>
  String(text ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
export function residentMatches(residents, id, query) {
  const q = fold(query.trim())
  if (!q) return true
  return fold(residentLabel(residents, id)).includes(q) || String(id).includes(q)
}

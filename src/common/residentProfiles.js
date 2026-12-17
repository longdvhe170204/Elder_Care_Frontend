import { getResidents, getResidentsById } from '@/api'
import { eachLimited } from './eachLimited'
import { problemOf } from './problem'

// Số lần gọi riêng từng hồ sơ cùng lúc khi người đó không có trong danh sách
const PROFILES_AT_ONCE = 3

// Tra hồ sơ (họ tên personalInfo.fullName, mã hồ sơ profileCode) của nhiều người cao tuổi theo id, trả { [id]: hồ sơ }.
// Đọc GET /residents một lần (một trang, 20 hồ sơ) rồi lấy từ items; id không có trong trang đó (đã rời viện, nằm ở trang
// sau) mới gọi GET /residents/{id}, tối đa PROFILES_AT_ONCE lần cùng lúc. Không tra được thì bỏ qua id đó, không báo lỗi.
// active() trả false (đã rời màn) thì dừng gọi tiếp.
export async function loadResidentProfiles(ids, active = () => true) {
  const wanted = [...new Set(ids)]
  const found = {}
  if (!wanted.length) return found
  try {
    const { data } = await getResidents({ query: {} })
    for (const profile of data?.items ?? []) if (wanted.includes(profile.id)) found[profile.id] = profile
  } catch (cause) {
    // Không có quyền xem danh sách thì xem từng hồ sơ cũng bị từ chối: khỏi gọi thêm
    if (problemOf(cause).status === 403) return found
  }
  await eachLimited(
    wanted.filter((id) => !found[id]),
    PROFILES_AT_ONCE,
    async (id) => {
      try {
        const { data } = await getResidentsById({ path: { id } })
        found[id] = data
      } catch {
        // Không tra được thì giữ nguyên cách hiển thị theo mã
      }
    },
    active,
  )
  return found
}

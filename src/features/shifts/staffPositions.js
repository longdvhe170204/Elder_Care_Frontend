import { useEffect, useState } from 'react'
import { getAuthPasswordResetAvailability } from '@/api'

// Chức danh ứng với vai trò ở 2.3 (Q-473, 008 FR-001d): cùng danh sách `StaffPositions` của backend. Chỉ để hiện ô
// Tên đăng nhập; backend kiểm lại và từ chối POSITION_NOT_SYSTEM_USER khi không khớp.
export const SYSTEM_POSITIONS = [
  'Quản lý viện',
  'Trưởng tầng',
  'Bác sĩ',
  'Điều dưỡng',
  'Nhân viên chăm sóc',
  'Nhân viên bếp',
  'Hành chính',
  'Kế toán',
]
// Chức danh không dùng hệ thống nêu ở 13.1, Q-282 (chỉ có hồ sơ); chức danh khác gõ tay qua mục "Khác"
export const OTHER_POSITIONS = ['Bảo vệ', 'Lái xe', 'Nhân viên vệ sinh']
export const OTHER = 'OTHER'
const normalize = (position) => (position ?? '').trim().toLowerCase()
export const usesSystem = (position) => SYSTEM_POSITIONS.some((p) => normalize(p) === normalize(position))
export const isManagerPosition = (position) => normalize(position) === 'quản lý viện'
/** Mục của ô chọn ứng với chức danh đã có; chức danh ngoài danh sách là "Khác". */
export const positionOption = (position) =>
  [...SYSTEM_POSITIONS, ...OTHER_POSITIONS].find((p) => normalize(p) === normalize(position)) ??
  (normalize(position) ? OTHER : '')

/** Kênh tin nhắn đã cấu hình (Q-06): ô "Gửi tài khoản qua tin nhắn" (Q-474) chỉ hiện khi true; lỗi thì coi là chưa. */
export function useSmsChannel() {
  const [available, setAvailable] = useState(false)
  useEffect(() => {
    let alive = true
    getAuthPasswordResetAvailability()
      .then(({ data }) => alive && setAvailable(!!data?.available))
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [])
  return available
}

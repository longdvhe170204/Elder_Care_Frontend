// Chức danh ứng với vai trò ở 2.3 (Q-465, 008 FR-001d): cùng danh sách `StaffPositions` của backend. Chỉ để hiện ô
// Tên đăng nhập; backend kiểm lại và từ chối POSITION_NOT_SYSTEM_USER khi không khớp.
const SYSTEM_POSITIONS = [
  'quản lý viện',
  'trưởng tầng',
  'bác sĩ',
  'điều dưỡng',
  'nhân viên chăm sóc',
  'nhân viên bếp',
  'hành chính',
  'kế toán',
]
const normalize = (position) => (position ?? '').trim().toLowerCase()
export const usesSystem = (position) => SYSTEM_POSITIONS.includes(normalize(position))
export const isManagerPosition = (position) => normalize(position) === 'quản lý viện'

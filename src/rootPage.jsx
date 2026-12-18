import App from './App.jsx'
import { ChangePasswordPage } from '@/features/auth/ChangePasswordPage'
import { LoginPage } from '@/features/auth/LoginPage'

// Đăng nhập ở /login, đổi mật khẩu ở /change-password (002 T045). Web chỉ dành cho nhân viên (chủ dự án 2026-12-19, sửa
// Q-305): người thân dùng ứng dụng di động, /family không còn mở cổng người thân.
// React Router đã cài (000 T005), chuyển sang khi làm màn hình chức năng.
export function rootPage(path) {
  if (path.startsWith('/login')) return <LoginPage />
  if (path.startsWith('/change-password')) return <ChangePasswordPage />
  return <App />
}

import { getMe } from '@/api'
import { Button } from '@/components/ui/button'
import { LeafMark } from '@/common/layout/AppShell'
import { homeOf } from '@/common/session'
import { PortalCard } from '@/features/family-portal/PortalParts'
import { ChangePasswordForm } from './ChangePasswordForm'

// Đổi mật khẩu (002 T045; US3 #9, #10; FR-006, FR-006a; hợp đồng POST /auth/change-password): bắt buộc ở lần đăng nhập
// đầu và sau khi được cấp lại; mật khẩu mới theo CFG-M15-09 do máy chủ kiểm. Đổi xong thì vào khung theo loại tài khoản.
// Đổi mật khẩu chủ động từ Tài khoản của tôi là popup (ChangePasswordDialog), không qua màn này.

const goTo = (url) => window.location.assign(url)

export function ChangePasswordPage({ onNavigate = goTo }) {
  async function changed() {
    const { data } = await getMe()
    onNavigate(homeOf(data))
  }

  return (
    <div className="flex min-h-screen flex-col items-center gap-6 px-4 py-10">
      <div className="flex items-center gap-2.5">
        <LeafMark />
        <span className="type-title">Elder_Care</span>
      </div>
      <div className="flex w-full max-w-sm flex-col gap-4">
        <PortalCard title="Đổi mật khẩu">
          <p>Cần đổi mật khẩu trước khi dùng hệ thống.</p>
          <ChangePasswordForm
            id="password"
            onChanged={changed}
            actions={(saving) => (
              <Button type="submit" className="h-11" disabled={saving}>
                Đổi mật khẩu
              </Button>
            )}
          />
        </PortalCard>
      </div>
    </div>
  )
}

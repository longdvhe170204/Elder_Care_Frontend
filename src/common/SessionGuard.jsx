import { useEffect, useRef, useState } from 'react'
import { Dialog as DialogPrimitive } from '@base-ui/react/dialog'
import { getMe, onResponse } from '@/api'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogOverlay,
  DialogPortal,
  DialogTitle,
} from '@/components/ui/dialog'
import { homeOf } from '@/common/session'
import { LoginForm, LoginShell } from '@/features/auth/LoginPage'

// Hết phiên trên web (002 T047b; FR-013a; DESIGN.md 9.1 tiêu chí 2.2.5, 9.3 tiêu chí 2.2.1). Đếm giờ không thao tác như
// máy chủ: mỗi phản hồi của yêu cầu do người dùng gây ra đếm lại, yêu cầu tự làm mới (X-Background-Refresh) thì không.
// Còn 2 phút thì báo, "Tiếp tục làm việc" gửi GET /me để đếm lại. Hết giờ hoặc gặp 401 SESSION_EXPIRED thì đăng nhập lại
// ngay trên màn: màn bên dưới không bị tháo nên phần đang nhập còn nguyên, chỉ nằm trong bộ nhớ của trang, không gửi
// lên máy chủ. Đăng nhập lại tài khoản khác thì tải lại trang (bỏ phần đang nhập); Đăng xuất cũng rời trang.

export const WARN_BEFORE_MS = 120_000
const ENDED = ['SESSION_EXPIRED', 'UNAUTHORIZED']

const countdown = (ms) => {
  const seconds = Math.max(0, Math.ceil(ms / 1000))
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}

export function SessionGuard({ accountId, timeoutSeconds, onLogout, children }) {
  const [lastActive, setLastActive] = useState(() => Date.now())
  const [now, setNow] = useState(() => Date.now())
  const [ended, setEnded] = useState(false)
  const continueRef = useRef(null)

  useEffect(
    () =>
      onResponse(({ status, errorCode, background }) => {
        if (status === 401 && ENDED.includes(errorCode)) setEnded(true)
        else if (!background && status !== 401) setLastActive(Date.now())
      }),
    [],
  )

  useEffect(() => {
    if (timeoutSeconds == null) return
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [timeoutSeconds])

  const remaining = timeoutSeconds == null ? Infinity : lastActive + timeoutSeconds * 1000 - now
  const expired = ended || remaining <= 0
  const warning = !expired && remaining <= WARN_BEFORE_MS

  // Kiểm tra phiên trên máy đang mở mà không kéo dài thời gian không thao tác.
  useEffect(() => {
    if (expired) return
    let pending = false
    async function checkSession() {
      if (pending || document.hidden) return
      pending = true
      try {
        await getMe({ headers: { 'X-Background-Refresh': 'true' } })
      } catch {
        // onResponse xử lý 401. Mất mạng tạm thời thì thử lại ở lần sau.
      } finally {
        pending = false
      }
    }
    const timer = setInterval(checkSession, 30_000)
    document.addEventListener('visibilitychange', checkSession)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', checkSession)
    }
  }, [expired])

  function keepWorking() {
    getMe().catch(() => {})
  }

  function loggedIn(data) {
    if (data.user?.accountId !== accountId || data.mustChangePassword) {
      window.location.assign(homeOf({ ...data.user, mustChangePassword: data.mustChangePassword }))
      return
    }
    const at = Date.now()
    setLastActive(at)
    setNow(at)
    setEnded(false)
  }

  return (
    <>
      {children}

      <Dialog open={warning} onOpenChange={(open) => !open && keepWorking()}>
        {/* Focus đầu tiên vào nút giữ phiên, không vào Đăng xuất */}
        <DialogContent showCloseButton={false} initialFocus={continueRef} className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="type-title">Phiên đăng nhập sắp hết</DialogTitle>
            <DialogDescription className="type-body text-foreground">
              Bạn chưa thao tác một lúc. Phiên sẽ kết thúc sau{' '}
              <span className="tabular-nums">{countdown(remaining)}</span>; phần đang nhập vẫn còn nếu bạn đăng nhập
              lại.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="ghost" className="h-11" onClick={onLogout}>
              Đăng xuất
            </Button>
            <Button ref={continueRef} className="h-11" onClick={keepWorking}>
              Tiếp tục làm việc
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Nền che kín màn để người khác dùng máy không đọc được dữ liệu; Esc, bấm ra ngoài không đóng được */}
      <Dialog open={expired} disablePointerDismissal onOpenChange={() => {}}>
        <DialogPortal>
          <DialogOverlay className="bg-background" />
          {/* Cùng khung với màn đăng nhập chung (LoginShell) để người dùng nhận ra ngay là màn đăng nhập */}
          <DialogPrimitive.Popup
            data-slot="dialog-content"
            aria-labelledby="session-ended-title"
            aria-describedby="session-ended-desc"
            className="fixed inset-0 z-50 overflow-y-auto bg-card text-foreground outline-none"
          >
            <LoginShell
              title="Phiên đăng nhập đã hết"
              titleId="session-ended-title"
              description={
                <p id="session-ended-desc" className="text-sm text-muted-foreground">
                  Phiên có thể đã hết hạn hoặc tài khoản đã đăng nhập trên thiết bị khác. Đăng nhập lại đúng tài khoản
                  để tiếp tục phần đang nhập.
                </p>
              }
            >
              <LoginForm large submitLabel="Đăng nhập lại" onLoggedIn={loggedIn} />
              <Button variant="ghost" className="h-11" onClick={onLogout}>
                Đăng xuất
              </Button>
            </LoginShell>
          </DialogPrimitive.Popup>
        </DialogPortal>
      </Dialog>
    </>
  )
}

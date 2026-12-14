import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogFooter, DialogTitle } from '@/components/ui/dialog'
import { ResultDialog } from '@/common/ResultDialog'
import { ChangePasswordForm } from './ChangePasswordForm'

// Đổi mật khẩu chủ động từ Tài khoản của tôi (chủ dự án yêu cầu 2026-12-14): popup giữa màn thay cho chuyển sang màn
// /change-password. Đổi xong đóng popup, báo kết quả bằng ResultDialog; phiên giữ nguyên.
export function ChangePasswordDialog() {
  const [open, setOpen] = useState(false)
  const [done, setDone] = useState(false)

  return (
    <>
      <div>
        <Button type="button" variant="outline" onClick={() => setOpen(true)}>
          Đổi mật khẩu
        </Button>
      </div>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogTitle>Đổi mật khẩu</DialogTitle>
          {open && (
            <ChangePasswordForm
              id="change-password-dialog"
              onChanged={() => {
                setOpen(false)
                setDone(true)
              }}
              actions={(saving) => (
                <DialogFooter>
                  <Button type="button" variant="outline" className="h-11" onClick={() => setOpen(false)}>
                    Hủy
                  </Button>
                  <Button type="submit" className="h-11" disabled={saving}>
                    Đổi mật khẩu
                  </Button>
                </DialogFooter>
              )}
            />
          )}
        </DialogContent>
      </Dialog>
      <ResultDialog open={done} onClose={() => setDone(false)}>
        <p>Đã đổi mật khẩu. Lần đăng nhập sau dùng mật khẩu mới.</p>
      </ResultDialog>
    </>
  )
}

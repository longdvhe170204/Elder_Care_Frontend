import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from '@/components/ui/dialog'

// Báo lỗi lệnh bằng hộp thoại giữa màn (góp ý demo BF-10 2026-12-06, E chốt cho màn của E: Chi phí, Nhân sự ca làm, Kết
// thúc lưu trú; DESIGN.md 7.4). Dùng thay ProblemAlert, cùng props: `problem` lấy từ problemOf; mỗi lỗi mới mở lại hộp,
// bấm Đóng thì ẩn tới lỗi sau. Điều kiện trùng câu detail không liệt kê lại (như ProblemAlert).
export function ProblemDialog({ problem, title, children }) {
  const [dismissed, setDismissed] = useState(null)
  if (!problem || problem === dismissed) return null
  const conditions = (problem.unmetConditions ?? []).filter((c) => c.description !== problem.detail)
  const close = () => setDismissed(problem)
  return (
    <Dialog open onOpenChange={(next) => !next && close()}>
      <DialogContent showCloseButton={false} className="sm:max-w-md">
        <DialogTitle>{title || problem.title}</DialogTitle>
        <DialogDescription render={<div />} className="flex flex-col gap-2 text-foreground">
          {problem.detail && <p>{problem.detail}</p>}
          {conditions.length > 0 && (
            <ul className="ml-4 list-disc">
              {conditions.map((c) => (
                <li key={c.code}>{c.description}</li>
              ))}
            </ul>
          )}
          {children}
        </DialogDescription>
        <DialogFooter>
          <Button className="h-11" onClick={close}>
            Đóng
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

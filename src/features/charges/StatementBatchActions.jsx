import { useState } from 'react'
import { postCostsStatementsBatchFinalize, postCostsStatementsBatchSubmitForFinalization } from '@/api'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { ProblemAlert } from '@/common/ProblemAlert'
import { problemOf } from '@/common/problem'
import { money } from './chargeLabels'

// Q-486 (chủ dự án chốt 2026-11-30), BF-09 bước 6, 7: Hành chính Gửi chốt, Quản lý viện Chốt nhiều bảng một lệnh. Người dùng
// tự chọn bảng (hệ thống không chọn thay); mỗi bảng đi qua đúng lệnh của từng bảng nên bảng không đủ điều kiện bị bỏ qua kèm
// lý do. Quản lý viện gửi kèm tổng đã xem: tổng khác lúc xem thì bảng bị bỏ qua STATEMENT_CHANGED và danh sách được tải lại.
const ACTIONS = {
  SUBMIT: {
    open: 'Gửi chốt các bảng đã chọn',
    title: 'Xác nhận gửi chốt các bảng',
    confirm: 'Xác nhận gửi chốt',
    done: 'gửi chốt',
  },
  FINALIZE: {
    open: 'Chốt các bảng đã chọn',
    title: 'Xác nhận chốt các bảng',
    confirm: 'Xác nhận chốt các bảng',
    done: 'chốt',
  },
}

export function StatementBatchActions({ action, rows, selected, labelOf, onChanged }) {
  const [nonce, setNonce] = useState(null)
  const [pending, setPending] = useState(false)
  const [problem, setProblem] = useState(null)
  const [result, setResult] = useState(null)
  const labels = ACTIONS[action]
  const chosen = rows.filter((row) => selected.includes(row.id))

  async function confirm() {
    setPending(true)
    setProblem(null)
    const headers = { 'Idempotency-Key': nonce }
    try {
      const { data } =
        action === 'SUBMIT'
          ? await postCostsStatementsBatchSubmitForFinalization({
              headers,
              body: { statementIds: chosen.map((row) => row.id) },
            })
          : await postCostsStatementsBatchFinalize({
              headers,
              body: { statements: chosen.map((row) => ({ statementId: row.id, expectedTotal: row.total })) },
            })
      setResult(data)
      setNonce(null)
      onChanged(`Đã ${labels.done} ${data.succeededIds?.length ?? 0} bảng.`)
    } catch (error) {
      setProblem(problemOf(error))
    } finally {
      setPending(false)
    }
  }

  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <p className="type-body-sm text-muted-foreground">
          {selected.length > 0 ? `Đã chọn ${selected.length} bảng` : 'Chưa chọn bảng nào'}
        </p>
        <Button
          disabled={selected.length === 0}
          onClick={() => {
            setProblem(null)
            setResult(null)
            setNonce(crypto.randomUUID())
          }}
        >
          {labels.open}
        </Button>
      </div>
      {result && (
        <div role="status" className="rounded-md border p-3 type-body-sm">
          <p>
            Đã {labels.done} {result.succeededIds?.length ?? 0} bảng.
          </p>
          {result.skipped?.map((skip) => (
            <p key={skip.statementId}>
              Bảng #{skip.statementId} ({labelOf(skip.statementId)}) bị bỏ qua: {skip.reason}
              {skip.errorCode === 'STATEMENT_CHANGED' && ' Danh sách đã được tải lại, hãy xem lại tổng mới.'}
            </p>
          ))}
        </div>
      )}
      {nonce && (
        <Dialog
          open
          onOpenChange={(open) => {
            if (!open && !pending) setNonce(null)
          }}
        >
          <DialogContent showCloseButton={false}>
            <DialogHeader>
              <DialogTitle>{labels.title}</DialogTitle>
              <DialogDescription>
                {chosen.length} bảng, tổng{' '}
                <span className="tabular-nums">{money(chosen.reduce((sum, row) => sum + (row.total ?? 0), 0))}</span>.
                Hãy xem lại trước khi thực hiện. Bảng không đủ điều kiện sẽ bị bỏ qua kèm lý do, không chặn bảng khác.
              </DialogDescription>
            </DialogHeader>
            <ul className="flex flex-col gap-1 type-body-sm">
              {chosen.map((row) => (
                <li key={row.id} className="flex justify-between gap-3">
                  <span>{labelOf(row.id)}</span>
                  <span className="tabular-nums">{money(row.total)}</span>
                </li>
              ))}
            </ul>
            <ProblemAlert problem={problem} />
            <DialogFooter>
              <Button type="button" variant="outline" disabled={pending} onClick={() => setNonce(null)}>
                Quay lại
              </Button>
              <Button type="button" disabled={pending} onClick={confirm}>
                {pending ? 'Đang thực hiện…' : labels.confirm}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </>
  )
}

import { useState } from 'react'
import {
  getCostsStatementsById,
  postCostsItemsCheck,
  postCostsStatementsBatchFinalize,
  postCostsStatementsBatchSubmitForFinalization,
} from '@/api'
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

// Q-486 (chủ dự án chốt 2026-11-30), BF-09 bước 2, 3, 4: Hành chính kiểm tra khoản nháp và gửi chốt nhiều bảng, Quản lý
// viện duyệt và chốt nhiều bảng một lệnh. Người dùng tự chọn bảng (hệ thống không chọn thay); mỗi bảng, mỗi khoản đi qua
// đúng lệnh của nó nên bảng, khoản không đủ điều kiện bị bỏ qua kèm lý do. Quản lý viện gửi kèm tổng đã xem: tổng khác lúc
// xem thì bảng bị bỏ qua STATEMENT_CHANGED và danh sách được tải lại.
const ACTIONS = {
  CHECK: {
    open: 'Kiểm tra khoản nháp của bảng đã chọn',
    title: 'Kiểm tra khoản nháp của các bảng',
    note: 'Mọi khoản Nháp của các bảng dưới đây chuyển sang Đã kiểm tra. Khoản thiếu đơn giá bị bỏ qua kèm lý do.',
    confirm: 'Xác nhận kiểm tra',
    variant: 'tonal',
  },
  SUBMIT: {
    open: 'Gửi Quản lý viện chốt bảng đã chọn',
    title: 'Gửi Quản lý viện chốt các bảng',
    note: 'Bảng chuyển sang Chờ chốt, Quản lý viện được báo. Bảng còn khoản nháp bị bỏ qua kèm lý do.',
    confirm: 'Xác nhận gửi',
  },
  FINALIZE: {
    open: 'Duyệt và chốt bảng đã chọn',
    title: 'Duyệt và chốt các bảng',
    note: 'Khoản theo sự kiện đã kiểm tra được duyệt cùng lệnh; bảng khóa lại và trừ ngay vào số dư. Bảng còn khoản nhập tay, mua hộ, điều chỉnh chưa duyệt riêng bị bỏ qua kèm lý do.',
    confirm: 'Xác nhận duyệt và chốt',
  },
}

export function StatementBatchActions({ actions, rows, selected, labelOf, onChanged }) {
  const [intent, setIntent] = useState(null)
  const [pending, setPending] = useState(false)
  const [problem, setProblem] = useState(null)
  const chosen = rows.filter((row) => selected.includes(row.id))
  const labels = intent && ACTIONS[intent.action]

  async function check(headers) {
    const details = await Promise.all(chosen.map((row) => getCostsStatementsById({ path: { id: row.id } })))
    const itemIds = details.flatMap(({ data }) =>
      (data.items ?? []).filter((item) => item.status === 'DRAFT').map((item) => item.id),
    )
    if (itemIds.length === 0) return { message: 'Các bảng đã chọn không còn khoản nháp.', skipped: [] }
    const { data } = await postCostsItemsCheck({ headers, body: { itemIds } })
    return {
      message: `Đã kiểm tra ${data.succeededIds?.length ?? 0} khoản của ${chosen.length} bảng.`,
      skipped: (data.skipped ?? []).map((skip) => `Khoản #${skip.itemId}: ${skip.reason}`),
    }
  }

  async function confirm() {
    setPending(true)
    setProblem(null)
    const headers = { 'Idempotency-Key': intent.nonce }
    try {
      let outcome
      if (intent.action === 'CHECK') outcome = await check(headers)
      else {
        const { data } =
          intent.action === 'SUBMIT'
            ? await postCostsStatementsBatchSubmitForFinalization({
                headers,
                body: { statementIds: chosen.map((row) => row.id) },
              })
            : await postCostsStatementsBatchFinalize({
                headers,
                body: { statements: chosen.map((row) => ({ statementId: row.id, expectedTotal: row.total })) },
              })
        const done = data.succeededIds?.length ?? 0
        const submit = intent.action === 'SUBMIT'
        outcome = {
          message: done
            ? `Đã ${submit ? 'gửi Quản lý viện duyệt' : 'duyệt và chốt'} ${done} bảng.`
            : submit
              ? 'Chưa gửi bảng nào cho Quản lý viện duyệt.'
              : 'Chưa chốt được bảng nào.',
          skipped: (data.skipped ?? []).map(
            (skip) =>
              `${labelOf(skip.statementId) || `Bảng số ${skip.statementId}`}: ${skip.reason}${
                skip.errorCode === 'STATEMENT_CHANGED' ? '. Danh sách đã được tải lại, hãy xem lại tổng mới.' : ''
              }`,
          ),
        }
      }
      setIntent(null)
      // Báo một lần ở hộp Thông báo của màn: câu kết quả, rồi từng bảng, khoản chưa làm được kèm lý do. Kèm lệnh vừa làm để
      // màn giữ lựa chọn sau Kiểm tra (bảng vẫn Đang mở, gửi chốt ngay không phải chọn lại)
      onChanged([outcome.message, ...outcome.skipped].join('\n'), intent.action)
    } catch (error) {
      setProblem(problemOf(error))
    } finally {
      setPending(false)
    }
  }

  return (
    <>
      {/* Nút đứng trước dòng chữ: chữ đổi độ dài khi tích chọn bảng nhưng nút không dời chỗ */}
      <div className="flex flex-wrap items-center gap-3">
        {actions.map((action) => (
          <Button
            key={action}
            variant={ACTIONS[action].variant}
            disabled={selected.length === 0}
            onClick={() => {
              setProblem(null)
              setIntent({ action, nonce: crypto.randomUUID() })
            }}
          >
            {ACTIONS[action].open}
          </Button>
        ))}
        <p className="type-body-sm text-muted-foreground">
          {selected.length > 0 ? `Đã chọn ${selected.length} bảng` : 'Tích ô Chọn ở các bảng để làm nhiều bảng một lần'}
        </p>
      </div>
      {intent && (
        <Dialog
          open
          onOpenChange={(open) => {
            if (!open && !pending) setIntent(null)
          }}
        >
          <DialogContent showCloseButton={false}>
            <DialogHeader>
              <DialogTitle>{labels.title}</DialogTitle>
              <DialogDescription>
                {chosen.length} bảng, tổng{' '}
                <span className="tabular-nums">{money(chosen.reduce((sum, row) => sum + (row.total ?? 0), 0))}</span>.{' '}
                {labels.note}
              </DialogDescription>
            </DialogHeader>
            <ul className="flex flex-col gap-1 type-body-sm">
              {chosen.map((row) => (
                <li key={row.id} className="flex justify-between gap-3">
                  <span>
                    {labelOf(row.id)}
                    {intent.action === 'CHECK' && row.progress && `, ${row.progress.draftItems} khoản nháp`}
                  </span>
                  <span className="tabular-nums">{money(row.total)}</span>
                </li>
              ))}
            </ul>
            <ProblemAlert problem={problem} />
            <DialogFooter>
              <Button type="button" variant="outline" disabled={pending} onClick={() => setIntent(null)}>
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

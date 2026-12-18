import { useEffect, useRef, useState } from 'react'
import {
  getCostsResidentsByResidentIdEndingCosts,
  getCostsResidentsByResidentIdEndingCostsFile,
  postCostsStatementsBatchSubmitForFinalization,
} from '@/api'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from '@/components/ui/dialog'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { ProblemDialog } from '@/common/ProblemDialog'
import { formatDate } from '@/common/dateTime'
import { problemOf } from '@/common/problem'
import { COST_TYPE, STATEMENT_STATUS, money, periodLabel } from './chargeLabels'

const STATUS_TONE = { OPEN: 'attention', AWAITING_FINALIZATION: 'occupied', FINALIZED: 'settled' }
const TYPE = { REGULAR: 'Bảng thường', SUPPLEMENTARY: 'Bảng bổ sung' }

function saveBlob(blob, filename) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

// Q-556 (nhóm chốt 2026-12-18): sau lệnh gom kết thúc lưu trú, hiện mọi khoản của lần gom theo kỳ (bảng chưa chốt và
// bảng chốt từ lúc lập hồ sơ kết thúc); một nút gửi Quản lý viện chốt mọi bảng đang mở (lệnh gửi chốt nhiều bảng có
// sẵn), một nút xuất bảng kê PDF cho người thân đối chiếu (không phải bảng quyết toán). `summary`: câu kết quả gom.
export function EndingCostsDialog({ residentId, summary, onClose, onChanged = () => {} }) {
  const [data, setData] = useState(null)
  const [failure, setFailure] = useState(null)
  const [confirming, setConfirming] = useState(false)
  const [pending, setPending] = useState(false)
  const [message, setMessage] = useState('')
  const nonce = useRef(null)

  async function load() {
    try {
      const { data: list } = await getCostsResidentsByResidentIdEndingCosts({ path: { residentId } })
      setData(list)
    } catch (error) {
      setFailure(problemOf(error))
    }
  }
  useEffect(() => {
    let live = true
    getCostsResidentsByResidentIdEndingCosts({ path: { residentId } })
      .then(({ data: list }) => live && setData(list))
      .catch((error) => live && setFailure(problemOf(error)))
    return () => {
      live = false
    }
  }, [residentId])

  const open = (data?.statements ?? []).filter((s) => s.status === 'OPEN')

  async function submitAll() {
    setPending(true)
    setFailure(null)
    nonce.current ??= crypto.randomUUID()
    try {
      const { data: result } = await postCostsStatementsBatchSubmitForFinalization({
        headers: { 'Idempotency-Key': nonce.current },
        body: { statementIds: open.map((s) => s.id) },
      })
      nonce.current = null
      setConfirming(false)
      const done = result.succeededIds?.length ?? 0
      const lines = [
        done ? `Đã gửi Quản lý viện chốt ${done} bảng.` : 'Chưa gửi bảng nào cho Quản lý viện chốt.',
        ...(result.skipped ?? []).map((skip) => {
          const s = data.statements.find((x) => x.id === skip.statementId)
          return `${s ? `Tháng ${periodLabel(s.period)}` : `Bảng số ${skip.statementId}`}: ${skip.reason}`
        }),
      ]
      setMessage(lines.join('\n'))
      onChanged(lines[0])
      await load()
    } catch (error) {
      setFailure(problemOf(error))
    } finally {
      setPending(false)
    }
  }

  async function exportFile() {
    setPending(true)
    setFailure(null)
    try {
      const { data: blob } = await getCostsResidentsByResidentIdEndingCostsFile({
        path: { residentId },
        responseType: 'blob',
      })
      saveBlob(blob, `bang-ke-chi-phi-${residentId}.pdf`)
    } catch (error) {
      setFailure(problemOf(error))
    } finally {
      setPending(false)
    }
  }

  return (
    <Dialog open onOpenChange={(next) => !next && onClose()}>
      <DialogContent showCloseButton={false} className="sm:max-w-4xl">
        <DialogTitle>Chi phí kết thúc lưu trú</DialogTitle>
        <DialogDescription render={<div />} className="flex flex-col gap-3 text-foreground">
          {summary && <p className="type-body-sm">{summary}</p>}
          {!data && !failure && <p className="type-body-sm">Đang tải chi phí…</p>}
          {data?.statements.length === 0 && <p className="type-body-sm">Không còn khoản nào chờ thanh toán.</p>}
          {data?.statements.length > 0 && (
            <div className="flex max-h-[60vh] flex-col gap-4 overflow-y-auto pr-1">
              {data.statements.map((s) => (
                <section key={s.id} className="flex flex-col gap-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="type-body font-medium">Tháng {periodLabel(s.period)}</h3>
                    <span className="type-body-sm text-muted-foreground">
                      {s.finalPeriod ? 'Bảng kỳ cuối' : (TYPE[s.statementType] ?? '')}
                    </span>
                    <Badge variant={STATUS_TONE[s.status] ?? 'neutral'}>{STATEMENT_STATUS[s.status] ?? s.status}</Badge>
                  </div>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Ngày</TableHead>
                        <TableHead>Nội dung</TableHead>
                        <TableHead>Loại</TableHead>
                        <TableHead className="text-right">Số lượng</TableHead>
                        <TableHead className="text-right">Đơn giá</TableHead>
                        <TableHead className="text-right">Thành tiền</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {s.items.map((item) => (
                        <TableRow key={item.id}>
                          <TableCell>{item.incurredOn ? formatDate(item.incurredOn) : ''}</TableCell>
                          <TableCell className="whitespace-normal">{item.description}</TableCell>
                          <TableCell>{COST_TYPE[item.costType] ?? item.costType}</TableCell>
                          <TableCell className="text-right">
                            {item.quantity}
                            {item.unit ? ` ${item.unit}` : ''}
                          </TableCell>
                          <TableCell className="text-right">
                            {item.unitPrice == null ? '' : money(item.unitPrice)}
                          </TableCell>
                          <TableCell className="text-right">{money(item.amount)}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                  <p className="type-body-sm text-right">Cộng tháng: {money(s.total ?? 0)}</p>
                </section>
              ))}
            </div>
          )}
          {data?.statements.length > 0 && <p className="type-body font-medium">Tổng cộng: {money(data.total)}</p>}
          {message && <p className="type-body-sm whitespace-pre-line">{message}</p>}
          {confirming && (
            <p className="type-body-sm">
              Gửi {open.length} bảng đang mở cho Quản lý viện chốt? Mọi khoản Nháp chuyển Đã kiểm tra; khoản chưa có đơn
              giá làm bảng đó không gửi được.
            </p>
          )}
        </DialogDescription>
        <DialogFooter className="flex-wrap gap-2">
          {confirming ? (
            <>
              <Button variant="outline" className="h-11" disabled={pending} onClick={() => setConfirming(false)}>
                Không gửi
              </Button>
              <Button className="h-11" disabled={pending} onClick={submitAll}>
                Xác nhận gửi chốt
              </Button>
            </>
          ) : (
            <>
              <Button variant="outline" className="h-11" disabled={pending || !data} onClick={exportFile}>
                Xuất bảng kê PDF
              </Button>
              <Button
                variant="outline"
                className="h-11"
                disabled={pending || open.length === 0}
                onClick={() => setConfirming(true)}
              >
                Gửi Quản lý viện chốt tất cả
              </Button>
              <Button className="h-11" onClick={onClose}>
                Đóng
              </Button>
            </>
          )}
        </DialogFooter>
        <ProblemDialog problem={failure} />
      </DialogContent>
    </Dialog>
  )
}

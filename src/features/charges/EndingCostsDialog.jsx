import { useEffect, useRef, useState } from 'react'
import {
  getCostsResidentsByResidentIdEndingCosts,
  getCostsResidentsByResidentIdEndingCostsFile,
  postCostsStatementsBatchFinalize,
  postCostsStatementsBatchSubmitForFinalization,
  postCostsStatementsByIdReturn,
} from '@/api'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldError, FieldLabel } from '@/components/ui/field'
import { Textarea } from '@/components/ui/textarea'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { ProblemDialog } from '@/common/ProblemDialog'
import { formatDate } from '@/common/dateTime'
import { problemOf } from '@/common/problem'
import { COST_TYPE, FLAGS, STATEMENT_STATUS, excess, money, periodLabel } from './chargeLabels'

const STATUS_TONE = { OPEN: 'attention', AWAITING_FINALIZATION: 'occupied', FINALIZED: 'settled' }
const CONFIRM = {
  FINALIZE: 'Xác nhận duyệt và chốt',
  RETURN: 'Xác nhận trả lại',
}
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
// `approve` (nhóm chốt 2026-12-19): Quản lý viện mở cùng popup, duyệt và chốt hoặc trả lại mọi bảng đang Chờ chốt một lần
export function EndingCostsDialog({
  residentId,
  residentName = '',
  summary,
  approve = false,
  onClose,
  onChanged = () => {},
}) {
  const [data, setData] = useState(null)
  const [failure, setFailure] = useState(null)
  // Lệnh đang chờ xác nhận: SUBMIT, FINALIZE, RETURN
  const [confirming, setConfirming] = useState(null)
  const [reason, setReason] = useState('')
  const [invalidReason, setInvalidReason] = useState(false)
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
  const awaiting = (data?.statements ?? []).filter((s) => s.status === 'AWAITING_FINALIZATION')
  const overConsent = awaiting.some((s) => s.items.some(excess))
  const needsReason = confirming === 'RETURN' || (confirming === 'FINALIZE' && overConsent)

  function ask(operation) {
    setConfirming(operation)
    setReason('')
    setInvalidReason(false)
    setFailure(null)
    nonce.current = null
  }

  const skippedLines = (skipped) =>
    (skipped ?? []).map((skip) => {
      const s = data.statements.find((x) => x.id === skip.statementId)
      return `${s ? `Tháng ${periodLabel(s.period)}` : `Bảng số ${skip.statementId}`}: ${skip.reason}`
    })

  async function decide() {
    if (needsReason && !reason.trim()) {
      setInvalidReason(true)
      return
    }
    setPending(true)
    setFailure(null)
    nonce.current ??= crypto.randomUUID()
    try {
      let lines
      if (confirming === 'FINALIZE') {
        const { data: result } = await postCostsStatementsBatchFinalize({
          headers: { 'Idempotency-Key': nonce.current },
          body: {
            statements: awaiting.map((s) => ({ statementId: s.id, expectedTotal: s.total })),
            ...(overConsent && { excessApprovalReason: reason.trim() }),
          },
        })
        const done = result.succeededIds?.length ?? 0
        lines = [
          done ? `Đã duyệt và chốt ${done} bảng.` : 'Chưa chốt được bảng nào.',
          ...skippedLines(result.skipped),
        ]
      } else {
        for (const s of awaiting)
          await postCostsStatementsByIdReturn({
            path: { id: s.id },
            headers: { 'Idempotency-Key': crypto.randomUUID() },
            body: { reason: reason.trim(), itemIds: [] },
          })
        lines = [`Đã trả lại Hành chính ${awaiting.length} bảng.`]
      }
      onChanged(lines.join('\n'))
      onClose()
    } catch (error) {
      nonce.current = null
      setFailure(problemOf(error))
      // Trả lại dở giữa chừng: đọc lại để chỉ còn các bảng chưa trả
      await load()
    } finally {
      setPending(false)
    }
  }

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
      setConfirming(null)
      const done = result.succeededIds?.length ?? 0
      const lines = [
        done ? `Đã gửi Quản lý viện chốt ${done} bảng.` : 'Chưa gửi bảng nào cho Quản lý viện chốt.',
        ...skippedLines(result.skipped),
      ]
      setMessage(lines.join('\n'))
      onChanged(lines[0])
      await load()
    } catch (error) {
      setConfirming(null)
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
          {residentName && <p className="type-body-sm">Người cao tuổi: {residentName}</p>}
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
                          <TableCell className="whitespace-normal">
                            {item.description}
                            {excess(item) && (
                              <span className="block type-caption text-(--warning-foreground)">{FLAGS.EXCEEDS_CONSENT}</span>
                            )}
                          </TableCell>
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
          {confirming === 'FINALIZE' && (
            <p className="type-body-sm">
              Duyệt và chốt {awaiting.length} bảng, tổng {money(awaiting.reduce((sum, s) => sum + (s.total ?? 0), 0))}?
              Bảng khóa lại và trừ ngay vào số dư; sai sót sau đó xử lý bằng khoản điều chỉnh.
            </p>
          )}
          {confirming === 'RETURN' && (
            <p className="type-body-sm">
              Trả lại {awaiting.length} bảng cho Hành chính sửa? Bảng về Đang mở, mọi khoản về Nháp.
            </p>
          )}
          {needsReason && (
            <Field data-invalid={invalidReason || undefined}>
              <FieldLabel htmlFor="ending-costs-reason">
                {confirming === 'RETURN' ? 'Lý do (bắt buộc)' : 'Lý do chấp nhận phần vượt (bắt buộc)'}
              </FieldLabel>
              <Textarea
                id="ending-costs-reason"
                maxLength={2000}
                value={reason}
                disabled={pending}
                aria-invalid={invalidReason || undefined}
                onChange={(event) => {
                  setReason(event.target.value)
                  setInvalidReason(false)
                  nonce.current = null
                }}
              />
              {invalidReason && <FieldError>Cần nhập lý do trước khi thực hiện.</FieldError>}
            </Field>
          )}
        </DialogDescription>
        <DialogFooter className="flex-wrap gap-2">
          {confirming && confirming !== 'SUBMIT' ? (
            <>
              <Button variant="outline" className="h-11" disabled={pending} onClick={() => setConfirming(null)}>
                Quay lại
              </Button>
              <Button className="h-11" disabled={pending} onClick={decide}>
                {CONFIRM[confirming]}
              </Button>
            </>
          ) : (
            <>
              <Button variant="outline" className="h-11" disabled={pending || !data} onClick={exportFile}>
                Xuất bảng kê PDF
              </Button>
              {approve ? (
                <>
                  <Button
                    variant="outline"
                    className="h-11"
                    disabled={pending || awaiting.length === 0}
                    onClick={() => ask('RETURN')}
                  >
                    Trả lại Hành chính
                  </Button>
                  <Button variant="outline" className="h-11" onClick={onClose}>
                    Đóng
                  </Button>
                  <Button
                    className="h-11"
                    disabled={pending || awaiting.length === 0}
                    onClick={() => ask('FINALIZE')}
                  >
                    Duyệt và chốt
                  </Button>
                </>
              ) : (
                <>
                  <Button
                    variant="outline"
                    className="h-11"
                    disabled={pending || open.length === 0}
                    onClick={() => ask('SUBMIT')}
                  >
                    Gửi chốt
                  </Button>
                  <Button className="h-11" onClick={onClose}>
                    Đóng
                  </Button>
                </>
              )}
            </>
          )}
        </DialogFooter>
        <ProblemDialog problem={failure} />
        {/* Nhóm yêu cầu 2026-12-20: Gửi chốt hỏi lại ở hộp riêng, không đồng ý thì không gửi */}
        <Dialog open={confirming === 'SUBMIT'} onOpenChange={(next) => !next && !pending && setConfirming(null)}>
          <DialogContent showCloseButton={false}>
            <DialogTitle>Xác nhận gửi chốt</DialogTitle>
            <DialogDescription className="text-foreground">
              Gửi {open.length} bảng, tổng {money(open.reduce((sum, s) => sum + (s.total ?? 0), 0))} cho Quản lý viện
              duyệt và chốt? Quản lý viện có thể trả lại nếu cần sửa.
            </DialogDescription>
            <DialogFooter>
              <Button variant="outline" className="h-11" disabled={pending} onClick={() => setConfirming(null)}>
                Không gửi
              </Button>
              <Button className="h-11" disabled={pending} onClick={submitAll}>
                Đồng ý gửi
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </DialogContent>
    </Dialog>
  )
}

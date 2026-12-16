import { useCallback, useEffect, useRef, useState } from 'react'
import { SearchIcon } from 'lucide-react'
import { getPaymentNoticesPendingIssue, postCostsStatementsByStatementIdPaymentNotice } from '@/api'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from '@/components/ui/empty'
import { InputGroup, InputGroupAddon, InputGroupInput } from '@/components/ui/input-group'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { ProblemAlert } from '@/common/ProblemAlert'
import { formatDate } from '@/common/dateTime'
import { usePermissions } from '@/common/permissions/permissions'
import { problemOf } from '@/common/problem'
import { STATEMENT_TYPE_LABELS, formatMoney, labelOf } from './balanceLabels'

// Phiếu báo phí chờ phát hành (017 T036; FR-031, BR-M11-21, DBR-37): bảng chi phí Đã chốt đã có giao dịch thanh toán mà
// chưa có phiếu. Kế toán phát hành (PDF và Excel dựng một lần ở máy chủ, mỗi bảng tối đa một phiếu); Quản lý viện xem.
// Phiếu đã phát hành xem theo người cao tuổi (ResidentNotices).

// onIssued: màn Chi phí tải lại danh sách để cột Việc tiếp theo bỏ "phát hành phiếu báo phí" (BF-09 bước 6)
const fold = (text) =>
  String(text ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()

const NOTICE_PAGE_SIZE = 5

export function PaymentNotices({ onIssued } = {}) {
  const { can } = usePermissions()
  const [state, setState] = useState({ status: 'loading', items: [] })
  const [busyId, setBusyId] = useState(null)
  const [failure, setFailure] = useState(null)
  const [notice, setNotice] = useState('')
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(1)
  // Phát hành nhiều phiếu: danh sách bảng Kế toán đã xác nhận (các dòng đang hiện theo ô tìm), null khi hộp đóng
  const [batch, setBatch] = useState(null)
  const [batchBusy, setBatchBusy] = useState(false)
  // Một Idempotency-Key cho mỗi bảng: bấm lại sau lỗi mạng không phát hành hai lần
  const keys = useRef(new Map())

  const load = useCallback(async () => {
    try {
      const { data } = await getPaymentNoticesPendingIssue()
      setState({ status: 'ready', items: data })
    } catch (error) {
      setState({ status: 'error', items: [], problem: problemOf(error) })
    }
  }, [])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- tải danh sách khi mở màn
    load()
  }, [load])

  async function issue(item) {
    setBusyId(item.costStatementId)
    setFailure(null)
    setNotice('')
    if (!keys.current.has(item.costStatementId)) keys.current.set(item.costStatementId, crypto.randomUUID())
    try {
      const { data } = await postCostsStatementsByStatementIdPaymentNotice({
        path: { statementId: item.costStatementId },
        headers: { 'Idempotency-Key': keys.current.get(item.costStatementId) },
      })
      keys.current.delete(item.costStatementId)
      setNotice(`Đã phát hành phiếu ${data.noticeCode} cho ${item.fullName}, kỳ ${item.period}.`)
      await load()
      onIssued?.(item.costStatementId)
    } catch (error) {
      setFailure(problemOf(error))
      if (error?.status === 409) keys.current.delete(item.costStatementId)
    } finally {
      setBusyId(null)
    }
  }

  // Phát hành lần lượt từng bảng bằng lệnh phát hành của bảng đó (mỗi bảng một Idempotency-Key, như nút của dòng); bảng
  // lỗi không chặn bảng sau, được nêu kèm lý do. Màn Chi phí được báo một lần sau cùng.
  async function issueAll() {
    setBatchBusy(true)
    setFailure(null)
    setNotice('')
    let done = 0
    const failed = []
    for (const item of batch) {
      if (!keys.current.has(item.costStatementId)) keys.current.set(item.costStatementId, crypto.randomUUID())
      try {
        await postCostsStatementsByStatementIdPaymentNotice({
          path: { statementId: item.costStatementId },
          headers: { 'Idempotency-Key': keys.current.get(item.costStatementId) },
        })
        keys.current.delete(item.costStatementId)
        done += 1
      } catch (error) {
        if (error?.status === 409) keys.current.delete(item.costStatementId)
        failed.push(`${item.fullName}: ${problemOf(error)?.detail || problemOf(error)?.title || 'chưa phát hành được'}`)
      }
    }
    const message = [`Đã phát hành ${done} phiếu báo phí.`, ...failed].join('\n')
    setNotice(message)
    setBatch(null)
    setBatchBusy(false)
    await load()
    if (done) onIssued?.(null, message)
  }

  const canIssue = can('PAYMENT_NOTICE', 'CREATE')
  const q = fold(query.trim())
  const shown = state.items.filter((item) => !q || fold(item.fullName).includes(q))
  const totalPages = Math.max(1, Math.ceil(shown.length / NOTICE_PAGE_SIZE))
  const currentPage = Math.min(page, totalPages)
  const paged = shown.slice((currentPage - 1) * NOTICE_PAGE_SIZE, currentPage * NOTICE_PAGE_SIZE)
  return (
    <Card>
      <CardContent className="flex flex-col gap-4">
        {notice && (
          <Alert role="status">
            <AlertDescription className="whitespace-pre-line">{notice}</AlertDescription>
          </Alert>
        )}
        <ProblemAlert problem={failure} />
        {state.status === 'loading' && <Skeleton className="h-32 w-full" />}
        {state.status === 'error' && (
          <div className="flex flex-col gap-2">
            <ProblemAlert problem={state.problem} />
            <Button variant="outline" className="h-11 self-start" onClick={load}>
              Thử lại
            </Button>
          </div>
        )}
        {state.status === 'ready' && state.items.length === 0 && (
          <Empty>
            <EmptyHeader>
              <EmptyTitle>Không có bảng chờ phát hành phiếu</EmptyTitle>
              <EmptyDescription>
                Bảng chi phí đã chốt và đã trừ vào số dư sẽ hiện ở đây cho tới khi phát hành phiếu báo phí.
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        )}
        {state.status === 'ready' && state.items.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <h3 className="type-card-title">Phiếu báo phí chờ phát hành ({state.items.length})</h3>
              {canIssue && shown.length > 1 && (
                <Button size="sm" disabled={busyId !== null} onClick={() => setBatch(shown)}>
                  Phát hành cả {shown.length} phiếu
                </Button>
              )}
            </div>
            <InputGroup className="h-9 w-full border-2 border-foreground/60 bg-popover sm:w-72">
              <InputGroupAddon>
                <SearchIcon aria-hidden="true" />
              </InputGroupAddon>
              <InputGroupInput
                type="search"
                aria-label="Tìm phiếu chờ phát hành theo tên"
                placeholder="Tìm theo tên người cao tuổi"
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value)
                  setPage(1)
                }}
              />
            </InputGroup>
          </div>
        )}
        {state.status === 'ready' && state.items.length > 0 && shown.length === 0 && (
          <p className="py-2 type-body-sm text-muted-foreground">Không có phiếu chờ phát hành khớp tìm kiếm.</p>
        )}
        {state.status === 'ready' && paged.length > 0 && (
          <>
            <Table variant="grid">
              <TableHeader>
                <TableRow>
                  <TableHead className="min-w-44">Người cao tuổi</TableHead>
                  <TableHead className="w-24">Kỳ</TableHead>
                  <TableHead className="w-32">Loại bảng</TableHead>
                  <TableHead className="w-32 text-right">Tổng</TableHead>
                  <TableHead className="w-28">Chốt lúc</TableHead>
                  <TableHead className="w-28 text-right">
                    <span className="sr-only">Thao tác</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {paged.map((item) => (
                  <TableRow key={item.costStatementId}>
                    <TableCell className="font-medium">{item.fullName}</TableCell>
                    <TableCell className="tabular-nums">{item.period}</TableCell>
                    <TableCell>{labelOf(STATEMENT_TYPE_LABELS, item.statementType)}</TableCell>
                    <TableCell className="text-right font-semibold tabular-nums">{formatMoney(item.total)}</TableCell>
                    <TableCell className="tabular-nums">{formatDate(item.finalizedAt)}</TableCell>
                    <TableCell className="text-right">
                      {canIssue && (
                        <Button
                          variant="outline"
                          size="sm"
                          aria-label={`Phát hành phiếu của ${item.fullName}`}
                          disabled={busyId === item.costStatementId || batchBusy}
                          onClick={() => issue(item)}
                        >
                          Phát hành
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            {totalPages > 1 && (
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1 type-body-sm">
                <p className="text-muted-foreground">
                  Trang {currentPage} / {totalPages} ({shown.length} phiếu)
                </p>
                <div className="flex items-center gap-2">
                  <Button variant="outline" size="sm" disabled={currentPage <= 1} onClick={() => setPage(currentPage - 1)}>
                    Trước
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={currentPage >= totalPages}
                    onClick={() => setPage(currentPage + 1)}
                  >
                    Sau
                  </Button>
                </div>
              </div>
            )}
          </>
        )}
        {batch && (
          <Dialog
            open
            onOpenChange={(open) => {
              if (!open && !batchBusy) setBatch(null)
            }}
          >
            <DialogContent showCloseButton={false}>
              <DialogHeader>
                <DialogTitle>Phát hành phiếu báo phí</DialogTitle>
                <DialogDescription>
                  {batch.length} phiếu. Mỗi bảng đã chốt được phát hành một phiếu (PDF và Excel); người thân xem, tải
                  trên cổng.
                </DialogDescription>
              </DialogHeader>
              <ul className="flex max-h-64 flex-col gap-1 overflow-y-auto type-body-sm">
                {batch.map((item) => (
                  <li key={item.costStatementId} className="flex justify-between gap-3">
                    <span>
                      {item.fullName}, kỳ {item.period}
                    </span>
                    <span className="tabular-nums">{formatMoney(item.total)}</span>
                  </li>
                ))}
              </ul>
              <DialogFooter>
                <Button type="button" variant="outline" disabled={batchBusy} onClick={() => setBatch(null)}>
                  Quay lại
                </Button>
                <Button type="button" disabled={batchBusy} onClick={issueAll}>
                  {batchBusy ? 'Đang phát hành…' : 'Xác nhận phát hành'}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        )}
      </CardContent>
    </Card>
  )
}

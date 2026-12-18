import { useCallback, useEffect, useState } from 'react'
import { CheckIcon, ClipboardCheckIcon, CopyIcon, Download, FileTextIcon, HistoryIcon } from 'lucide-react'
import {
  getBalanceTransactionsByIdReceipt,
  getResidentsByResidentIdBalance,
  getResidentsByResidentIdBalanceTransactions,
  getResidentsByResidentIdBalanceTransactionsSummary,
} from '@/api'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from '@/components/ui/empty'
import { Sheet, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { PopupContent } from '@/common/PopupContent'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { ProblemAlert } from '@/common/ProblemAlert'
import { usePermissions } from '@/common/permissions/permissions'
import { problemOf } from '@/common/problem'
import { saveBlob } from './download'
import { OffsetForm } from './OffsetForm'
import { PaymentSheet } from './PaymentSheet'
import { ResidentNotices } from './ResidentNotices'
import { SettlementPanel } from './SettlementPanel'
import { TransactionForm } from './TransactionForm'
import {
  BALANCE_STATUS_LABELS,
  DEPOSIT_STATUS_LABELS,
  LEDGER_LABELS,
  TRANSACTION_STATUS_LABELS,
  TYPE_LABELS,
  amountToPay,
  formatMoney,
  hasReceipt,
  labelOf,
  receiptName,
  transactionTime,
} from './balanceLabels'

// Số dư, giao dịch, quyết toán và phiếu báo phí của một người cao tuổi (017 T027, T033, T036; FR-002 → FR-004, FR-010 →
// FR-015, BR-M11-10, 14). Hành chính chỉ nhận số dư, số dư cọc, trạng thái đặt cọc (hiddenFields liệt kê phần ẩn).
// BF-16 demo 2026-12-04 (chủ dự án): Kế toán ghi khoản nộp ngay ở đây bằng popup dùng chung với Thu tiền ban đầu của Hồ sơ
// tiếp nhận (PaymentSheet, Q-484); không còn phần Ghi nhận tiền nộp riêng tìm theo mã.

const STATUS_TONES = { NORMAL: 'settled', RUNNING_LOW: 'attention', IN_DEBT: 'urgent' }
const TX_PAGE_SIZE = 10
const FINAL_STATUSES = ['RESIDENCY_ENDED', 'DECEASED', 'ADMISSION_CANCELLED']

function Figure({ label, children }) {
  return (
    <div className="flex flex-col gap-1 sm:px-5 sm:first:pl-0">
      <span className="type-caption text-muted-foreground">{label}</span>
      <span className="type-metric tabular-nums">{children}</span>
    </div>
  )
}

export function ResidentBalance({ residentId, fullName, profileCode, residentStatus = null, focused = false }) {
  const { can } = usePermissions()
  const [state, setState] = useState({ status: 'loading' })
  const [sheet, setSheet] = useState(null)
  const [settlementRevision, setSettlementRevision] = useState(0)
  const [notice, setNotice] = useState('')
  const [receiptFailure, setReceiptFailure] = useState(null)
  const [tab, setTab] = useState(() => (focused || FINAL_STATUSES.includes(residentStatus) ? 'settlement' : 'transactions'))
  const [txPage, setTxPage] = useState(1)
  const [copiedCode, setCopiedCode] = useState(false)

  // Q-460: biên nhận nộp tiền dựng ở backend, số theo mã giao dịch
  async function downloadReceipt(t) {
    setReceiptFailure(null)
    try {
      const { data } = await getBalanceTransactionsByIdReceipt({ path: { id: t.id }, responseType: 'blob' })
      saveBlob(data, receiptName(t))
    } catch (error) {
      setReceiptFailure(problemOf(error))
    }
  }

  // Bảng kê các khoản đã tick (Q-460): một bản PDF chia nhóm nộp, hoàn, trừ chi phí
  const [picked, setPicked] = useState([])
  const toggle = (id) => setPicked((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]))

  async function printSummary() {
    setReceiptFailure(null)
    try {
      const { data } = await getResidentsByResidentIdBalanceTransactionsSummary({
        path: { residentId },
        query: { id: [...picked].sort((a, b) => a - b) },
        responseType: 'blob',
      })
      saveBlob(data, `bang-ke-giao-dich-${residentId}.pdf`)
    } catch (error) {
      setReceiptFailure(problemOf(error))
    }
  }

  const load = useCallback(async () => {
    try {
      const [balance, transactions] = await Promise.all([
        getResidentsByResidentIdBalance({ path: { residentId } }),
        getResidentsByResidentIdBalanceTransactions({ path: { residentId } }),
      ])
      setState({ status: 'ready', balance: balance.data, transactions: transactions.data })
    } catch (error) {
      setState({ status: 'error', problem: problemOf(error) })
    }
  }, [residentId])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- tải số dư khi mở người cao tuổi
    load()
  }, [load])

  function done(message) {
    setSheet(null)
    setNotice(message)
    load()
    // Góp ý demo BF-10 (2026-12-01): giao dịch mới đổi điều kiện quyết toán, khung Quyết toán tải lại
    setSettlementRevision((n) => n + 1)
  }

  const canCreate = can('BALANCE_LEDGER', 'CREATE')
  const balance = state.balance
  // Hành chính chỉ thấy một phần sổ (hiddenFields) nên không tải biên nhận
  const fullView = !balance?.hiddenFields?.length
  const statusLabel =
    balance?.status === 'IN_DEBT' && (balance?.balance ?? 0) >= 0
      ? 'Cần nạp thêm tiền cho kỳ mới'
      : labelOf(BALANCE_STATUS_LABELS, balance?.status)
  const transactions = state.transactions ?? []
  const totalTxPages = Math.max(1, Math.ceil(transactions.length / TX_PAGE_SIZE))
  const currentTxPage = Math.min(txPage, totalTxPages)
  const pagedTransactions = transactions.slice((currentTxPage - 1) * TX_PAGE_SIZE, currentTxPage * TX_PAGE_SIZE)
  return (
    <div className="flex flex-col gap-5">
      <div className="flex min-w-0 flex-col gap-1">
        <h2 className="type-title">Số dư của {fullName}</h2>
        {profileCode && <p className="type-caption text-muted-foreground">{profileCode}</p>}
      </div>
      {notice && (
        <Alert role="status">
          <AlertDescription>{notice}</AlertDescription>
        </Alert>
      )}
      <Card>
        <CardContent className="flex flex-col gap-4">
          {state.status === 'loading' && <Skeleton className="h-24 w-full" />}
          {state.status === 'error' && (
            <div className="flex flex-col gap-2">
              <ProblemAlert problem={state.problem} />
              <Button variant="outline" className="h-11 self-start" onClick={load}>
                Thử lại
              </Button>
            </div>
          )}
          {state.status === 'ready' && (
            <>
              <div className="grid gap-4 sm:grid-cols-3 sm:gap-0 sm:divide-x">
                <Figure label="Số dư hiện tại">{formatMoney(balance.balance)}</Figure>
                <Figure label="Tiền cọc đang giữ">{formatMoney(balance.depositBalance)}</Figure>
                {balance.depositStatus && (
                  <Figure label="Đặt cọc">{labelOf(DEPOSIT_STATUS_LABELS, balance.depositStatus)}</Figure>
                )}
              </div>
              <div className="grid gap-3 rounded-lg border bg-muted/40 px-4 py-3 sm:grid-cols-3 sm:gap-0 sm:divide-x">
                <div className="flex flex-col gap-1 sm:pr-5">
                  <span className="type-caption text-muted-foreground">Tình trạng</span>
                  {/* Góp ý team 2026-12-18: nhãn tình trạng một dòng, số cần nộp ở dòng dưới; người xem đủ chỉ thấy Cần nộp
                      thêm (đã gồm phần nợ, số dư âm ghi ở trên), người bị ẩn trường thấy Còn nợ */}
                  <div className="flex flex-col items-start gap-1">
                    {balance.status && (
                      <Badge variant={STATUS_TONES[balance.status] ?? 'neutral'}>{statusLabel}</Badge>
                    )}
                    {fullView && amountToPay(balance) > 0 ? (
                      <span className="type-body-sm font-medium tabular-nums text-foreground">
                        Cần nộp thêm {formatMoney(amountToPay(balance))}
                      </span>
                    ) : (
                      balance.debt != null && (
                        <span className="type-body-sm font-medium tabular-nums text-foreground">
                          {`Còn nợ ${formatMoney(balance.debt)}`}
                        </span>
                      )
                    )}
                    {balance.daysCovered != null && (
                      <span className="type-body-sm font-medium text-foreground">
                        Đủ tiền cho {balance.daysCovered} ngày
                      </span>
                    )}
                  </div>
                </div>
                {balance.unfinalizedTotal != null && (
                  <div className="flex flex-col gap-1 sm:px-5">
                    <span className="type-caption text-muted-foreground">Chi phí chưa chốt </span>
                    <span className="type-body font-semibold tabular-nums text-foreground">
                      {formatMoney(balance.unfinalizedTotal)}
                    </span>
                  </div>
                )}
                {balance.paymentCode && (
                  <div className="flex flex-col gap-1 sm:pl-5">
                    <span className="type-caption text-muted-foreground">Mã nộp tiền</span>
                    <div className="flex items-center gap-1.5">
                      <code className="w-fit rounded border bg-background px-2 py-0.5 font-mono text-xs font-semibold tabular-nums text-foreground">
                        {balance.paymentCode}
                      </code>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        aria-label="Sao chép mã nộp tiền"
                        onClick={() => {
                          navigator.clipboard?.writeText(balance.paymentCode)
                          setCopiedCode(true)
                          setTimeout(() => setCopiedCode(false), 1800)
                        }}
                      >
                        {copiedCode ? <CheckIcon className="size-3.5 text-primary" /> : <CopyIcon className="size-3.5" />}
                      </Button>
                    </div>
                  </div>
                )}
              </div>
              {canCreate && (
                <div className="flex flex-wrap gap-2 border-t pt-4">
                  <Button className="h-11" onClick={() => setSheet('payment')}>
                    Ghi nhận tiền nộp
                  </Button>
                  <Button variant="tonal" className="h-11" onClick={() => setSheet('transaction')}>
                    Lập hoàn tiền, điều chỉnh
                  </Button>
                  <Button variant="tonal" className="h-11" onClick={() => setSheet('offset')}>
                    Cấn trừ tiền cọc
                  </Button>
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>

      {state.status === 'ready' && (
        <ToggleGroup
          variant="filter"
          value={[tab]}
          onValueChange={(value) => {
            if (value[0]) setTab(value[0])
          }}
          aria-label="Mục chi tiết số dư"
        >
          <ToggleGroupItem value="transactions" className="gap-1.5">
            <HistoryIcon aria-hidden="true" className="size-4" />
            Lịch sử giao dịch ({transactions.length})
          </ToggleGroupItem>
          {can('PAYMENT_NOTICE', 'VIEW') && (
            <ToggleGroupItem value="notices" className="gap-1.5">
              <FileTextIcon aria-hidden="true" className="size-4" />
              Phiếu báo phí
            </ToggleGroupItem>
          )}
          {can('SETTLEMENT_RECORD', 'VIEW') && (
            <ToggleGroupItem value="settlement" className="gap-1.5">
              <ClipboardCheckIcon aria-hidden="true" className="size-4" />
              Quyết toán ra viện
            </ToggleGroupItem>
          )}
        </ToggleGroup>
      )}

      {state.status === 'ready' && tab === 'transactions' && (
        <Card>
          <CardContent className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="flex items-center gap-2 type-title">
                <HistoryIcon aria-hidden="true" className="size-5 text-muted-foreground" />
                Lịch sử giao dịch
              </h3>
              {fullView && picked.length > 0 && (
                <Button variant="tonal" className="h-11" onClick={printSummary}>
                  {`In bảng kê (${picked.length})`}
                </Button>
              )}
            </div>
            <ProblemAlert problem={receiptFailure} />
            {transactions.length === 0 ? (
              <Empty>
                <EmptyHeader>
                  <EmptyTitle>Chưa có giao dịch</EmptyTitle>
                  <EmptyDescription>Nộp tiền, thanh toán bảng chi phí, hoàn tiền sẽ hiện ở đây.</EmptyDescription>
                </EmptyHeader>
              </Empty>
            ) : (
              <Table variant="grid">
                <TableHeader>
                  <TableRow>
                    {fullView && (
                      <TableHead className="w-12 pr-0">
                        <span className="sr-only">Chọn để in bảng kê</span>
                      </TableHead>
                    )}
                    <TableHead>Thời điểm</TableHead>
                    <TableHead>Loại</TableHead>
                    <TableHead className="text-right">Số tiền</TableHead>
                    <TableHead>Trạng thái</TableHead>
                    {fullView && (
                      <TableHead className="w-12">
                        <span className="sr-only">Biên nhận</span>
                      </TableHead>
                    )}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {pagedTransactions.map((t) => (
                    <TableRow key={t.id}>
                      {fullView && (
                        <TableCell className="pr-0">
                          {t.status === 'CONFIRMED' && (
                            <label className="flex size-11 items-center justify-center">
                              <input
                                type="checkbox"
                                className="size-5"
                                aria-label={`Chọn giao dịch ${labelOf(TYPE_LABELS, t.type)} ${formatMoney(t.amount)}`}
                                checked={picked.includes(t.id)}
                                onChange={() => toggle(t.id)}
                              />
                            </label>
                          )}
                        </TableCell>
                      )}
                      <TableCell className="tabular-nums">{transactionTime(t)}</TableCell>
                      <TableCell>
                        {labelOf(TYPE_LABELS, t.type)}
                        <span className="type-caption block text-muted-foreground">
                          Sổ {labelOf(LEDGER_LABELS, t.ledger).toLowerCase()}
                        </span>
                      </TableCell>
                      <TableCell className="text-right tabular-nums">{formatMoney(t.amount)}</TableCell>
                      <TableCell>
                        <Badge
                          variant={
                            t.status === 'PENDING_APPROVAL'
                              ? 'attention'
                              : t.status === 'CONFIRMED'
                                ? 'settled'
                                : 'neutral'
                          }
                        >
                          {labelOf(TRANSACTION_STATUS_LABELS, t.status)}
                        </Badge>
                        <span className="type-caption block text-muted-foreground">{t.createdBy}</span>
                      </TableCell>
                      {fullView && (
                        <TableCell className="text-right">
                          {hasReceipt(t) && (
                            <Button
                              variant="ghost"
                              size="icon"
                              className="size-11"
                              aria-label="Tải biên nhận"
                              title="Tải biên nhận"
                              onClick={() => downloadReceipt(t)}
                            >
                              <Download aria-hidden="true" />
                            </Button>
                          )}
                        </TableCell>
                      )}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
            {totalTxPages > 1 && (
              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 type-body-sm">
                <p className="text-muted-foreground">
                  Trang {currentTxPage} / {totalTxPages} ({transactions.length} giao dịch)
                </p>
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={currentTxPage <= 1}
                    onClick={() => setTxPage(currentTxPage - 1)}
                  >
                    Trước
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={currentTxPage >= totalTxPages}
                    onClick={() => setTxPage(currentTxPage + 1)}
                  >
                    Sau
                  </Button>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {state.status === 'ready' && tab === 'settlement' && can('SETTLEMENT_RECORD', 'VIEW') && (
        <Card>
          <CardContent className="flex flex-col gap-3">
            <h3 className="flex items-center gap-2 type-title">
              <ClipboardCheckIcon aria-hidden="true" className="size-5 text-muted-foreground" />
              Quyết toán ra viện
            </h3>
            <SettlementPanel residentId={residentId} revision={settlementRevision} />
          </CardContent>
        </Card>
      )}
      {state.status === 'ready' && tab === 'notices' && can('PAYMENT_NOTICE', 'VIEW') && (
        <Card>
          <CardContent className="flex flex-col gap-3">
            <h3 className="flex items-center gap-2 type-title">
              <FileTextIcon aria-hidden="true" className="size-5 text-muted-foreground" />
              Phiếu báo phí
            </h3>
            <ResidentNotices residentId={residentId} />
          </CardContent>
        </Card>
      )}

      {sheet === 'payment' && (
        <PaymentSheet
          mode="regular"
          residentId={residentId}
          residentName={fullName}
          residentCode={profileCode}
          onClose={() => setSheet(null)}
          onDone={(message) => done(message)}
        />
      )}
      <Sheet open={sheet === 'transaction' || sheet === 'offset'} onOpenChange={(next) => !next && setSheet(null)}>
        <PopupContent size={sheet === 'offset' ? 'sm' : 'lg'}>
          <SheetHeader className="p-0">
            <SheetTitle className="type-title">
              {sheet === 'offset' ? 'Cấn trừ tiền cọc' : 'Lập hoàn tiền, điều chỉnh'}
            </SheetTitle>
            <SheetDescription>{fullName}</SheetDescription>
          </SheetHeader>
          {sheet === 'transaction' && (
            <TransactionForm
              residentId={residentId}
              transactions={state.transactions ?? []}
              representative={state.balance?.representative ?? null}
              balance={state.balance ?? null}
              ending={focused || FINAL_STATUSES.includes(residentStatus)}
              onDone={done}
            />
          )}
          {sheet === 'offset' && <OffsetForm residentId={residentId} onDone={done} />}
        </PopupContent>
      </Sheet>
    </div>
  )
}

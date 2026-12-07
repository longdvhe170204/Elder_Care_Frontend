import { useCallback, useEffect, useState } from 'react'
import { Download } from 'lucide-react'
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
  BALANCE_STATUS_TONES,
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

// FR-034: quyết toán chỉ làm khi hồ sơ kết thúc lưu trú hoặc qua đời; hồ sơ trạng thái cuối (hoặc mở thẳng từ Kết thúc
// lưu trú, focused) hiện đủ khối, người đang lưu trú thì thu gọn (audit 2026-12-04)
const FINAL_STATUSES = ['RESIDENCY_ENDED', 'DECEASED', 'ADMISSION_CANCELLED']

// Gọn màn 2026-12-04 (chủ dự án yêu cầu: màn rối mắt): bỏ ảnh chữ cái, tóm tắt nằm ngay dưới tên, nút phụ viền, In
// bảng kê chỉ hiện khi đã chọn dòng, bảng Giao dịch 5 cột (sổ, người lập thành dòng phụ; biên nhận là nút biểu tượng),
// Phiếu báo phí và Quyết toán chung một thẻ.
// Phương án A (chủ dự án chọn 2026-12-04): thay hàng ba ô số bằng một dòng tóm tắt "tình trạng · Cần nộp thêm" và
// một dòng phụ số dư, chi phí chưa chốt, cọc; số tiền nằm trong span riêng để đọc bằng tabular-nums
function Amount({ label, value }) {
  return (
    <span>
      {label} <span className="tabular-nums">{formatMoney(value)}</span>
    </span>
  )
}

function depositText(balance) {
  if (balance.depositStatus === 'NOT_REQUIRED') return <span>{labelOf(DEPOSIT_STATUS_LABELS, 'NOT_REQUIRED')}</span>
  if (balance.depositRequired != null)
    return (
      <span>
        Cọc <span className="tabular-nums">{formatMoney(balance.depositBalance)}</span> /{' '}
        <span className="tabular-nums">{formatMoney(balance.depositRequired)}</span>
      </span>
    )
  return (
    <span>
      Số dư cọc <span className="tabular-nums">{formatMoney(balance.depositBalance)}</span>
      {balance.depositStatus && ` (${labelOf(DEPOSIT_STATUS_LABELS, balance.depositStatus).toLowerCase()})`}
    </span>
  )
}

// Phần gập (Phiếu báo phí, Quyết toán) trong một thẻ chung: tiêu đề, chú thích và nút mở ở một hàng
function Fold({ title, hint, action, open, onOpen, children }) {
  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h3 className="type-card-title">{title}</h3>
          {!open && hint && <p className="type-body-sm text-muted-foreground">{hint}</p>}
        </div>
        {!open && (
          <Button variant="outline" className="h-11" onClick={onOpen}>
            {action}
          </Button>
        )}
      </div>
      {open && children}
    </section>
  )
}

export function ResidentBalance({ residentId, fullName, profileCode, residentStatus = null, focused = false }) {
  const { can } = usePermissions()
  const [state, setState] = useState({ status: 'loading' })
  const [sheet, setSheet] = useState(null)
  const [settlementRevision, setSettlementRevision] = useState(0)
  const [notice, setNotice] = useState('')
  const [receiptFailure, setReceiptFailure] = useState(null)
  const [settlementOpen, setSettlementOpen] = useState(
    () => focused || residentStatus == null || FINAL_STATUSES.includes(residentStatus),
  )
  const [noticesOpen, setNoticesOpen] = useState(false)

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
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <h2 className="type-title">Số dư của {fullName}</h2>
          {(profileCode || balance?.paymentCode) && (
            <p className="type-caption text-muted-foreground">
              {profileCode}
              {profileCode && balance?.paymentCode && ' · '}
              {balance?.paymentCode && (
                <>
                  Mã nộp tiền <span className="tabular-nums">{balance.paymentCode}</span>
                </>
              )}
            </p>
          )}
          {state.status === 'loading' && <Skeleton className="mt-2 h-10 w-80 max-w-full" />}
          {state.status === 'ready' && (
            <>
              <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
                {balance.status && (
                  <Badge variant={BALANCE_STATUS_TONES[balance.status] ?? 'neutral'}>
                    {labelOf(BALANCE_STATUS_LABELS, balance.status)}
                  </Badge>
                )}
                {fullView && amountToPay(balance) > 0 && (
                  <span className="type-label">Cần nộp thêm {formatMoney(amountToPay(balance))}</span>
                )}
                {balance.daysCovered != null && (
                  <span className="type-body-sm">Đủ tiền cho {balance.daysCovered} ngày</span>
                )}
              </div>
              {/* Dấu chấm giữa nằm cuối mục trước, xuống hàng thì không rơi ra đầu dòng */}
              <p className="flex flex-wrap gap-x-2 type-body-sm text-muted-foreground [&>span:not(:last-child)]:after:ml-2 [&>span:not(:last-child)]:after:content-['·']">
                {balance.balance < 0 ? (
                  <Amount label="Còn nợ" value={-balance.balance} />
                ) : (
                  <Amount label="Số dư" value={balance.balance} />
                )}
                {balance.unfinalizedTotal != null && (
                  <Amount label="Chi phí chưa chốt" value={balance.unfinalizedTotal} />
                )}
                {depositText(balance)}
              </p>
            </>
          )}
        </div>
        {canCreate && state.status === 'ready' && (
          <Button className="h-11" onClick={() => setSheet('payment')}>
            Ghi nhận tiền nộp
          </Button>
        )}
      </div>
      {state.status === 'error' && (
        <div className="flex flex-col gap-2">
          <ProblemAlert problem={state.problem} />
          <Button variant="outline" className="h-11 self-start" onClick={load}>
            Thử lại
          </Button>
        </div>
      )}
      {notice && (
        <Alert role="status">
          <AlertDescription>{notice}</AlertDescription>
        </Alert>
      )}

      {state.status === 'ready' && (
        <Card>
          <CardContent className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="type-title">Giao dịch</h3>
              <div className="flex flex-wrap gap-2">
                {fullView && picked.length > 0 && (
                  <Button variant="outline" className="h-11" onClick={printSummary}>
                    {`In bảng kê (${picked.length})`}
                  </Button>
                )}
                {canCreate && (
                  <>
                    <Button variant="outline" className="h-11" onClick={() => setSheet('transaction')}>
                      Lập hoàn tiền, điều chỉnh
                    </Button>
                    <Button variant="outline" className="h-11" onClick={() => setSheet('offset')}>
                      Cấn trừ tiền cọc
                    </Button>
                  </>
                )}
              </div>
            </div>
            <ProblemAlert problem={receiptFailure} />
            {state.transactions.length === 0 ? (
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
                  {state.transactions.map((t) => (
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
          </CardContent>
        </Card>
      )}

      {/* Phiếu báo phí và Quyết toán chung một thẻ, mỗi phần một hàng có nút mở */}
      {(can('PAYMENT_NOTICE', 'VIEW') || can('SETTLEMENT_RECORD', 'VIEW')) && (
        <Card>
          <CardContent className="flex flex-col divide-y [&>section]:py-4 [&>section:first-child]:pt-0 [&>section:last-child]:pb-0">
            {can('PAYMENT_NOTICE', 'VIEW') && (
              <Fold
                title="Phiếu báo phí đã phát hành"
                hint="Tải lại phiếu đã gửi người đại diện."
                action="Xem phiếu báo phí"
                open={noticesOpen}
                onOpen={() => setNoticesOpen(true)}
              >
                <ResidentNotices residentId={residentId} />
              </Fold>
            )}
            {can('SETTLEMENT_RECORD', 'VIEW') && (
              <Fold
                title="Quyết toán"
                hint="Làm khi kết thúc lưu trú hoặc qua đời."
                action="Xem điều kiện quyết toán"
                open={settlementOpen}
                onOpen={() => setSettlementOpen(true)}
              >
                <SettlementPanel
                  residentId={residentId}
                  revision={settlementRevision}
                  deceased={residentStatus === 'DECEASED'}
                />
              </Fold>
            )}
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

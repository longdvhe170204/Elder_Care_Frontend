import { useCallback, useEffect, useMemo, useState } from 'react'
import { ArrowDown } from 'lucide-react'
import { getBalanceStatuses, postResidentsByResidentIdBalanceStopReminders } from '@/api'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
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
import { Field, FieldError, FieldLabel } from '@/components/ui/field'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Textarea } from '@/components/ui/textarea'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { DetailLayout } from '@/common/DetailLayout'
import { ProblemAlert } from '@/common/ProblemAlert'
import { usePermissions } from '@/common/permissions/permissions'
import { problemOf } from '@/common/problem'
import { allResidents } from '@/common/allResidents'
import { PaymentSheet } from './PaymentSheet'
import { BALANCE_STATUS_LABELS, BALANCE_STATUS_TONES, amountToPay, balanceText, formatMoney } from './balanceLabels'

// Tình trạng số dư (017 T022; US5; FR-016 → FR-020; BR-M11-13): danh sách Sắp hết tiền, Còn nợ do job hằng ngày và
// lần ghi tiền nộp tính (không tự tính ở web, Q-306). Quản lý viện ghi "dừng nhắc" kèm lý do cho hồ sơ trạng thái cuối
// còn nợ (chú thích ³²); backend chặn hồ sơ chưa ở trạng thái cuối. Màn gắn vào trang Số dư (B) như một phần.
// Audit 2026-12-04 (chủ dự án duyệt): bảng data-table; mỗi dòng có mã hồ sơ, mã nộp tiền, chi phí chưa chốt, số cần nộp
// thêm (Q-499), người đại diện để liên hệ (BF-16 bước 9); bấm tên mở trang số dư của người đó (onOpen); hồ sơ đọc một
// lần cả danh sách (GET /residents, mọi trang), không đọc từng người.
// Phương án A (chủ dự án chọn 2026-12-04): bảng còn Người cao tuổi, Tình trạng, Cần nộp thêm, xếp số cần nộp nhiều nhất
// trước; bấm tên mở khung chi tiết (DetailLayout) có số dư, chi phí chưa chốt, cọc, người đại diện, nút Ghi nhận tiền nộp
// (PaymentSheet), Mở sổ giao dịch (onOpen sang Theo người cao tuổi), Dừng nhắc. header: đầu trang của BalancePage, nằm
// trong DetailLayout để khung chi tiết cao hết màn.
// Audit 2026-12-04 (chủ dự án duyệt bản phác): nút lọc "Cần theo dõi", Sắp hết tiền, Còn nợ có số đếm (đọc một lần, lọc ở
// web); dòng chú thích lúc tính; người Sắp hết tiền ghi "Còn đủ n ngày" thay 0 đ; tiêu đề cột xếp có mũi tên; khung chi
// tiết ghi "Thiếu so với chi phí chưa chốt" khi Còn nợ, Dừng nhắc chỉ cho hồ sơ trạng thái cuối, ghi tiền nộp xong khung
// giữ nguyên và tải lại.

const FILTERS = [
  { value: 'ALL', label: 'Cần theo dõi' },
  { value: 'RUNNING_LOW', label: BALANCE_STATUS_LABELS.RUNNING_LOW },
  { value: 'IN_DEBT', label: BALANCE_STATUS_LABELS.IN_DEBT },
]

function StopReminders({ row, name, onClose, onStopped }) {
  const [reason, setReason] = useState('')
  const [error, setError] = useState('')
  const [failure, setFailure] = useState(null)
  const [saving, setSaving] = useState(false)
  const [key] = useState(() => crypto.randomUUID())

  async function submit() {
    if (!reason.trim()) {
      setError('Nhập lý do dừng nhắc')
      return
    }
    setError('')
    setSaving(true)
    try {
      await postResidentsByResidentIdBalanceStopReminders({
        path: { residentId: row.residentId },
        headers: { 'Idempotency-Key': key },
        body: { reason: reason.trim() },
      })
      onStopped()
    } catch (e) {
      setFailure(problemOf(e))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Dừng nhắc còn nợ của {name}</DialogTitle>
          <DialogDescription>
            Chỉ cho hồ sơ đã kết thúc lưu trú, qua đời hoặc hủy tiếp nhận mà còn nợ. Người đại diện, Kế toán không còn
            được nhắc; thông báo khi có khoản nộp vẫn gửi.
          </DialogDescription>
        </DialogHeader>
        <Field data-invalid={!!error || undefined}>
          <FieldLabel htmlFor="stop-reason">Lý do</FieldLabel>
          <Textarea
            id="stop-reason"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            aria-invalid={!!error || undefined}
            rows={3}
          />
          {error && <FieldError>{error}</FieldError>}
        </Field>
        <ProblemAlert problem={failure} />
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Quay lại
          </Button>
          <Button onClick={submit} disabled={saving}>
            Dừng nhắc
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// FR-020: chỉ hồ sơ trạng thái cuối mới được dừng nhắc (audit 2026-12-04 mục 2; backend vẫn chặn)
const FINAL_STATUSES = ['RESIDENCY_ENDED', 'DECEASED', 'ADMISSION_CANCELLED']

function StatusDetail({ row, resident, name, Title, Description, onOpen, onStop, onPaid }) {
  const { can } = usePermissions()
  const [paying, setPaying] = useState(false)
  const caption = [resident?.profileCode, row.paymentCode && `Mã nộp tiền ${row.paymentCode}`]
    .filter(Boolean)
    .join(' · ')
  // FR-017: Còn nợ khi số dư − tổng chi phí chưa chốt < 0; ghi rõ phần thiếu để không lẫn với số dư dương (audit mục 1)
  const shortfall = row.balance - (row.unfinalizedTotal ?? 0)
  const facts = [
    ['Số dư', balanceText(row.balance)],
    ['Chi phí chưa chốt', formatMoney(row.unfinalizedTotal ?? 0)],
    row.depositRequired != null && [
      'Tiền cọc',
      `${formatMoney(row.depositBalance ?? 0)} / ${formatMoney(row.depositRequired)}`,
    ],
    ['Cần nộp thêm', formatMoney(amountToPay(row))],
    ['Người đại diện', row.representative?.fullName ?? 'Chưa có'],
  ].filter(Boolean)
  return (
    <div className="flex flex-col gap-4">
      <div>
        <Title className="type-title">{name}</Title>
        {caption && <Description className="type-caption text-muted-foreground tabular-nums">{caption}</Description>}
      </div>
      <div className="flex flex-col gap-1">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <Badge variant={BALANCE_STATUS_TONES[row.status] ?? 'neutral'}>
            {BALANCE_STATUS_LABELS[row.status] ?? row.status}
          </Badge>
          {row.daysCovered != null && <span className="type-body-sm">Còn đủ {row.daysCovered} ngày</span>}
          {row.remindersStopped && <span className="type-body-sm text-muted-foreground">Đã dừng nhắc</span>}
        </div>
        {row.status === 'IN_DEBT' && shortfall < 0 && (
          <p className="type-body-sm">
            Thiếu so với chi phí chưa chốt <span className="type-label tabular-nums">{formatMoney(shortfall)}</span>
          </p>
        )}
      </div>
      <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2 type-body-sm">
        {facts.map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="text-right tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      <div className="flex flex-wrap gap-2 border-t pt-4">
        {can('BALANCE_LEDGER', 'CREATE') && (
          <Button className="h-11" onClick={() => setPaying(true)}>
            Ghi nhận tiền nộp
          </Button>
        )}
        {onOpen && (
          <Button variant="outline" className="h-11" onClick={onOpen}>
            Mở sổ giao dịch
          </Button>
        )}
        {can('BALANCE_LEDGER', 'APPROVE') &&
          row.status === 'IN_DEBT' &&
          !row.remindersStopped &&
          FINAL_STATUSES.includes(resident?.status) && (
            <Button variant="outline" className="h-11" aria-label={`Dừng nhắc ${name}`} onClick={onStop}>
              Dừng nhắc
            </Button>
          )}
      </div>
      {paying && (
        <PaymentSheet
          mode="regular"
          residentId={row.residentId}
          residentName={name}
          residentCode={resident?.profileCode}
          onClose={() => setPaying(false)}
          onDone={(message) => {
            setPaying(false)
            onPaid(message)
          }}
        />
      )}
    </div>
  )
}

export function BalanceStatuses({ header = null, onOpen } = {}) {
  const [filter, setFilter] = useState('ALL')
  const [state, setState] = useState({ status: 'loading' })
  const [residents, setResidents] = useState({})
  const [selectedId, setSelectedId] = useState(null)
  const [stopping, setStopping] = useState(null)
  const [notice, setNotice] = useState('')

  // Đọc cả danh sách một lần, lọc ở web để nút lọc có số đếm (audit mục 3); tải lại sau khi ghi thì giữ bảng cũ đến khi
  // có dữ liệu mới để khung chi tiết không đóng mở lại (audit mục 8)
  const load = useCallback(async () => {
    try {
      const { data } = await getBalanceStatuses({ query: {} })
      setState({ status: 'ready', rows: data })
    } catch (error) {
      setState({ status: 'error', problem: problemOf(error) })
    }
  }, [])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- tải danh sách khi mở phần
    load()
  }, [load])

  useEffect(() => {
    let live = true
    allResidents()
      .then((list) => live && setResidents(Object.fromEntries(list.map((r) => [r.id, r]))))
      .catch(() => {
        // Không đọc được hồ sơ thì chỉ hiện mã hồ sơ
      })
    return () => {
      live = false
    }
  }, [])

  const nameOf = (r) => residents[r.residentId]?.personalInfo?.fullName ?? `Mã hồ sơ ${r.residentId}`
  const all = useMemo(() => state.rows ?? [], [state.rows])
  const counts = {
    ALL: all.length,
    RUNNING_LOW: all.filter((r) => r.status === 'RUNNING_LOW').length,
    IN_DEBT: all.filter((r) => r.status === 'IN_DEBT').length,
  }
  // Số cần nộp thêm nhiều nhất lên đầu; bằng nhau thì người còn ít ngày đủ tiền trước, rồi thứ tự backend trả
  const rows = useMemo(
    () =>
      all
        .filter((r) => filter === 'ALL' || r.status === filter)
        .map((r, i) => [r, i])
        .sort(
          (a, b) =>
            amountToPay(b[0]) - amountToPay(a[0]) ||
            (a[0].daysCovered ?? Infinity) - (b[0].daysCovered ?? Infinity) ||
            a[1] - b[1],
        )
        .map(([r]) => r),
    [all, filter],
  )
  // Người đang mở không còn trong danh sách (đã về Bình thường) thì khung tự đóng
  const selected = all.find((r) => r.residentId === selectedId) ?? null

  function changed(message) {
    setNotice(message)
    load()
  }

  return (
    <DetailLayout
      popup="sm"
      open={Boolean(selected)}
      detailKey={selectedId}
      onClose={() => setSelectedId(null)}
      label="Chi tiết số dư"
      renderDetail={({ Title, Description }) =>
        selected && (
          <StatusDetail
            key={selected.residentId}
            row={selected}
            resident={residents[selected.residentId]}
            name={nameOf(selected)}
            Title={Title}
            Description={Description}
            onOpen={
              onOpen &&
              (() =>
                onOpen({
                  residentId: selected.residentId,
                  fullName: nameOf(selected),
                  profileCode: residents[selected.residentId]?.profileCode,
                  status: residents[selected.residentId]?.status,
                }))
            }
            onStop={() => setStopping(selected)}
            onPaid={changed}
          />
        )
      }
    >
      {header}
      <div className="flex flex-col gap-2">
        <ToggleGroup variant="filter" value={[filter]} onValueChange={(next) => next[0] && setFilter(next[0])}>
          {FILTERS.map((f) => (
            <ToggleGroupItem key={f.value} value={f.value}>
              {state.status === 'ready' ? `${f.label} ${counts[f.value]}` : f.label}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        <p className="type-body-sm text-muted-foreground">Tính hằng ngày lúc 02:00 và ngay khi ghi nhận tiền nộp.</p>
      </div>
      {notice && (
        <Alert role="status">
          <AlertDescription>{notice}</AlertDescription>
        </Alert>
      )}
      <Card>
        <CardContent>
          {state.status === 'loading' && <Skeleton className="h-32 w-full" />}
          {state.status === 'error' && <ProblemAlert problem={state.problem} />}
          {state.status === 'ready' && rows.length === 0 && (
            <Empty>
              <EmptyHeader>
                <EmptyTitle>Không có hồ sơ Sắp hết tiền, Còn nợ</EmptyTitle>
                <EmptyDescription>Người có số dư đủ cho chi phí đã lập không hiện ở đây.</EmptyDescription>
              </EmptyHeader>
            </Empty>
          )}
          {state.status === 'ready' && rows.length > 0 && (
            <Table variant="grid">
              <TableHeader>
                <TableRow>
                  <TableHead>Người cao tuổi</TableHead>
                  <TableHead>Tình trạng</TableHead>
                  <TableHead className="text-right" aria-sort="descending">
                    <span className="inline-flex items-center gap-1">
                      Cần nộp thêm
                      <ArrowDown aria-hidden="true" className="size-4" />
                    </span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((r) => {
                  const resident = residents[r.residentId]
                  const name = nameOf(r)
                  const due = amountToPay(r)
                  return (
                    <TableRow key={r.residentId} data-state={r.residentId === selectedId ? 'selected' : undefined}>
                      <TableCell>
                        <Button
                          variant="link"
                          className="h-auto p-0 type-label"
                          aria-expanded={r.residentId === selectedId}
                          onClick={() => setSelectedId(r.residentId)}
                        >
                          {name}
                        </Button>
                        {resident?.profileCode && (
                          <span className="type-caption block text-muted-foreground">{resident.profileCode}</span>
                        )}
                      </TableCell>
                      <TableCell>
                        <Badge variant={BALANCE_STATUS_TONES[r.status] ?? 'neutral'}>
                          {BALANCE_STATUS_LABELS[r.status] ?? r.status}
                        </Badge>
                        {r.remindersStopped && (
                          <span className="type-caption block text-muted-foreground">Đã dừng nhắc</span>
                        )}
                      </TableCell>
                      {/* Người Sắp hết tiền chưa thiếu khoản nào: ghi số ngày còn đủ tiền thay cho 0 đ (audit mục 6) */}
                      <TableCell className="text-right tabular-nums">
                        {due > 0 ? (
                          <span className="type-label">{formatMoney(due)}</span>
                        ) : (
                          <span className="type-body-sm text-muted-foreground">
                            {r.daysCovered != null ? `Còn đủ ${r.daysCovered} ngày` : '—'}
                          </span>
                        )}
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
      {stopping && (
        <StopReminders
          row={stopping}
          name={nameOf(stopping)}
          onClose={() => setStopping(null)}
          onStopped={() => {
            setStopping(null)
            changed('Đã dừng nhắc còn nợ.')
          }}
        />
      )}
    </DetailLayout>
  )
}

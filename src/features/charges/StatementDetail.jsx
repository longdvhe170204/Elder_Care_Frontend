import { useEffect, useRef, useState } from 'react'
import * as api from '@/api'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { ProblemDialog } from '@/common/ProblemDialog'
import { ResultDialog } from '@/common/ResultDialog'
import { ResidentAvatar } from '@/common/ResidentAvatar'
import { StatusBadge } from '@/common/StatusBadge'
import { usePermissions } from '@/common/permissions/permissions'
import { problemOf } from '@/common/problem'
import { ChargeConfirmation } from './ChargeConfirmation'
import { CostItemSheet } from './CostItemSheet'
import { COST_TYPE, FLAGS, ITEM_STATUS, STATEMENT_STATUS, excess, money, periodLabel } from './chargeLabels'
import { residentFullName, residentLabel } from './useResidentDirectory'
import { ACTOR_LABEL, blockers, nextStep, progressOf, stepsOf } from './statementProgress'
import { StatementSteps } from './StatementSteps'

// after: { exported, noticePending } của bảng lấy từ danh sách (BF-09 bước 6) để thanh tiến độ nêu việc sau chốt
const ITEM_PAGE_SIZE = 10

export function StatementDetail({
  id,
  residents,
  Title,
  Description,
  onChanged,
  onDenied,
  onOpenBalance = null,
  onEndingCosts = null,
  after = {},
}) {
  const { can } = usePermissions()
  const update = can('COST_ADJUSTMENT', 'UPDATE')
  const approve = can('COST_ADJUSTMENT', 'APPROVE')
  const [statement, setStatement] = useState(null)
  const [etag, setEtag] = useState(null)
  const [revision, setRevision] = useState(0)
  const [itemPage, setItemPage] = useState(1)
  const [itemId, setItemId] = useState(null)
  const [intent, setIntent] = useState(null)
  const [pending, setPending] = useState(false)
  const [stale, setStale] = useState(false)
  const [problem, setProblem] = useState(null)
  const [invalidReason, setInvalidReason] = useState(false)
  const [result, setResult] = useState(null)
  const [warning, setWarning] = useState(null)
  const busy = useRef(false)

  useEffect(() => {
    let active = true
    api
      .getCostsStatementsById({ path: { id } })
      .then(async (response) => {
        // Bảng của lần gom kết thúc lưu trú có nhiều kỳ: Quản lý viện xem, chốt mọi kỳ ở một popup (nhóm chốt 2026-12-19).
        // Không đọc được lần gom thì vẫn mở chi tiết bảng này
        const { residentId, status } = response.data
        if (active && onEndingCosts && status === 'AWAITING_FINALIZATION') {
          const gather = await api
            .getCostsResidentsByResidentIdEndingCosts({ path: { residentId } })
            .then(({ data }) => data.statements ?? [])
            .catch(() => [])
          if (active && gather.length > 1 && gather.some((s) => s.finalPeriod) && gather.some((s) => s.id === id)) {
            onEndingCosts(residentId)
            return
          }
        }
        if (!active) return
        setStatement(response.data)
        setEtag(response.etag)
        setStale(false)
        setProblem(null)
        setIntent((current) => current && { ...current, nonce: crypto.randomUUID() })
      })
      .catch((error) => {
        if (active) {
          if (error.status === 403) onDenied()
          else setProblem(problemOf(error))
        }
      })
    return () => {
      active = false
    }
  }, [id, revision, onDenied, onEndingCosts])

  // Q-555 (2026-12-18): lệnh của cả bảng; Duyệt và chốt bảng có khoản mua hộ vượt số đã đồng ý thì bắt một lý do
  function open(operation, ids = []) {
    setItemId(null)
    setProblem(null)
    setInvalidReason(false)
    setIntent({
      operation,
      ids,
      reason: '',
      nonce: crypto.randomUUID(),
      excess:
        operation === 'FINALIZE' &&
        (statement.items ?? []).some((item) => ['CHECKED', 'APPROVED'].includes(item.status) && excess(item)),
    })
  }

  async function confirm(required) {
    if (busy.current || stale) return
    if (required && !intent.reason.trim()) {
      setInvalidReason(true)
      return
    }
    busy.current = true
    setPending(true)
    setProblem(null)
    const headers = { 'Idempotency-Key': intent.nonce }
    const path = { id }
    let command
    let params = { path, headers }
    switch (intent.operation) {
      case 'SUBMIT':
        command = api.postCostsStatementsByIdSubmitForFinalization
        break
      case 'FINALIZE':
        command = api.postCostsStatementsByIdFinalize
        headers['If-Match'] = etag
        if (intent.excess) params.body = { excessApprovalReason: intent.reason.trim() }
        break
      case 'RETURN_STATEMENT':
        command = api.postCostsStatementsByIdReturn
        params.body = { reason: intent.reason.trim(), itemIds: [] }
        break
      default:
        command = api.postCostsItemsByIdCancel
        params = { path: { id: intent.ids[0] }, headers, body: { reason: intent.reason.trim() } }
    }
    try {
      const { data } = await command(params)
      setResult(data?.succeededIds ? data : null)
      setWarning(data?.changeWarning ?? null)
      setIntent(null)
      setRevision((value) => value + 1)
      onChanged('Đã thực hiện lệnh và tải lại bảng chi phí.')
    } catch (error) {
      if (error.status === 403) onDenied()
      else {
        // Góp ý demo BF-10 (2026-12-01): backend chỉ trả mã khoản bị chặn; nêu tên khoản lấy từ bảng
        const found = problemOf(error)
        found.unmetConditions = found.unmetConditions.map((c) =>
          c.description || c.itemId == null
            ? c
            : {
                ...c,
                code: `${c.code}-${c.itemId}`,
                description: statement.items?.find((item) => item.id === c.itemId)?.description ?? `Khoản #${c.itemId}`,
              },
        )
        setProblem(found)
        if (error.status === 412) setStale(true)
      }
    } finally {
      busy.current = false
      setPending(false)
    }
  }

  if (!statement)
    return (
      <>
        <Title>Bảng chi phí</Title>
        <Description>Đang tải bảng chi phí.</Description>
        <ProblemDialog problem={problem} />
        {problem ? (
          <Button onClick={() => setRevision((n) => n + 1)}>Thử lại</Button>
        ) : (
          <Skeleton className="h-32 w-full" />
        )}
      </>
    )
  const editable = statement.status !== 'FINALIZED'
  const progress = progressOf(statement.items)
  const summary =
    statement.status === 'FINALIZED'
      ? `${progress.totalItems} khoản, đã chốt`
      : progress.unpricedItems
        ? `${progress.totalItems} khoản, ${progress.unpricedItems} thiếu đơn giá`
        : `${progress.totalItems} khoản`
  const next = nextStep(
    { status: statement.status, progress: { ...progress, exported: after.exported } },
    { noticePending: after.noticePending },
  )
  const blocked = blockers(statement, progress)
  const showCommands =
    editable &&
    (update ||
      approve ||
      (statement.status === 'OPEN' && can('PERIOD_CLOSING', 'UPDATE')) ||
      (statement.status === 'AWAITING_FINALIZATION' &&
        (can('PERIOD_CLOSING', 'FINALIZE') || can('PERIOD_CLOSING', 'APPROVE'))))
  const items = statement.items ?? []
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      <div className="flex items-center gap-3">
        <ResidentAvatar
          name={residentFullName(residents, statement.residentId)}
          code={String(statement.residentId)}
          className="size-12 type-title"
        />
        <div className="min-w-0">
          <Title className="type-title">{residentLabel(residents, statement.residentId)}</Title>
          <Description className="type-caption text-muted-foreground">
            Bảng chi phí tháng {periodLabel(statement.period)}.
          </Description>
        </div>
      </div>
      <div className="flex items-end justify-between gap-3 rounded-lg border bg-muted p-3">
        <div>
          <p className="type-caption text-muted-foreground">Tổng</p>
          <p className="type-metric tabular-nums">{money(statement.total)}</p>
          {(statement.totalsByType ?? []).length > 1 &&
            statement.totalsByType.map((group) => (
              <p key={group.type} className="type-body-sm text-muted-foreground">
                {COST_TYPE[group.type]}: {money(group.total)}
              </p>
            ))}
        </div>
        <div className="flex flex-col items-end gap-1 text-right">
          <StatusBadge status={STATEMENT_STATUS[statement.status]} />
          <p className="type-body-sm text-muted-foreground">{summary}</p>
        </div>
      </div>
      <StatementSteps steps={stepsOf(statement, progress, after)} />
      <p
        role="note"
        className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-primary/40 bg-accent p-3 type-body-sm"
      >
        <span>
          {next.done ? (
            'Bảng đã xong: đã chốt, đã xuất file kế toán và đã phát hành phiếu báo phí.'
          ) : (
            <>
              <span className="type-label">Việc tiếp theo, {ACTOR_LABEL[next.actor]}:</span> {next.text}.
            </>
          )}
        </span>
        <span className="flex flex-wrap items-center gap-2">
          {onOpenBalance && can('BALANCE_LEDGER', 'VIEW') && (
            <Button variant="outline" size="sm" onClick={() => onOpenBalance(statement.residentId)}>
              Xem số dư
            </Button>
          )}
        </span>
      </p>
      <ProblemDialog problem={!intent ? problem : null} />
      {result && (
        <ResultDialog open onClose={() => setResult(null)}>
          <p>Đã xử lý {result.succeededIds.length} khoản.</p>
          {result.skipped?.map((skip) => (
            <p key={skip.itemId}>
              Khoản #{skip.itemId}: {skip.reason}
            </p>
          ))}
        </ResultDialog>
      )}
      {warning && (
        <ResultDialog open title="Chi phí tăng so với kỳ trước" onClose={() => setWarning(null)}>
          <p>
            Chi phí tăng so với kỳ trước
            {warning.increaseRatio == null ? ' từ tổng bằng 0 đồng' : `: ${Number(warning.increaseRatio)}%`}.
          </p>
          {warning.topThreeIncreases?.map((type) => (
            <p key={type}>{COST_TYPE[type]}</p>
          ))}
        </ResultDialog>
      )}
      <h3 className="type-card-title">Các khoản ({items.length})</h3>
      <ul className="flex flex-col divide-y">
        {items
          .slice(
            (Math.min(itemPage, Math.max(1, Math.ceil(items.length / ITEM_PAGE_SIZE))) - 1) * ITEM_PAGE_SIZE,
            Math.min(itemPage, Math.max(1, Math.ceil(items.length / ITEM_PAGE_SIZE))) * ITEM_PAGE_SIZE,
          )
          .map((item) => (
            <li key={item.id} className="flex gap-3 py-3">
              <div className="min-w-0 flex-1">
                <Button
                  variant="link"
                  className="type-card-title h-auto p-0 text-left whitespace-normal"
                  aria-label={`Xem khoản #${item.id}`}
                  onClick={() => setItemId(item.id)}
                >
                  {item.description || 'Khoản chưa có mô tả'}
                </Button>
                <p className="type-body-sm tabular-nums text-muted-foreground">
                  {item.quantity} {item.unit}
                  {/* Khoản mua hộ có số tiền thực mua, không có đơn giá: chỉ báo thiếu khi chưa tính được tiền */}
                  {item.unitPrice != null ? ` × ${money(item.unitPrice)}` : item.amount == null && ' × Chưa có đơn giá'}
                  {/* Góp ý demo BF-10 (2026-12-01): phí lưu trú tháng cuối chia theo số ngày (15.7) */}
                  {item.costType === 'RESIDENCY_FEE' &&
                    item.unitPrice != null &&
                    item.amount != null &&
                    item.amount !== Math.round(item.quantity * item.unitPrice * ((item.factor ?? 100) / 100)) &&
                    ', tính theo số ngày ở'}
                </p>
                <StatusBadge status={ITEM_STATUS[item.status]} />
                {item.flags?.map((flag) => (
                  <p key={flag} className="type-body-sm text-muted-foreground">
                    {FLAGS[flag]}
                  </p>
                ))}
              </div>
              <p className="type-card-title shrink-0 tabular-nums">{money(item.amount)}</p>
            </li>
          ))}
      </ul>
      {items.length > ITEM_PAGE_SIZE && (
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 type-body-sm">
          <p className="text-muted-foreground">
            Trang {Math.min(itemPage, Math.ceil(items.length / ITEM_PAGE_SIZE))} /{' '}
            {Math.ceil(items.length / ITEM_PAGE_SIZE)} ({items.length} khoản)
          </p>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={Math.min(itemPage, Math.ceil(items.length / ITEM_PAGE_SIZE)) <= 1}
              onClick={() => setItemPage(Math.min(itemPage, Math.ceil(items.length / ITEM_PAGE_SIZE)) - 1)}
            >
              Trước
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={
                Math.min(itemPage, Math.ceil(items.length / ITEM_PAGE_SIZE)) >= Math.ceil(items.length / ITEM_PAGE_SIZE)
              }
              onClick={() => setItemPage(Math.min(itemPage, Math.ceil(items.length / ITEM_PAGE_SIZE)) + 1)}
            >
              Sau
            </Button>
          </div>
        </div>
      )}
      {items.length === 0 && <p className="type-body-sm">Bảng chưa có khoản.</p>}
      {showCommands && (
        <div
          role="group"
          aria-label="Lệnh của bảng"
          className="sticky bottom-0 z-10 -mx-6 mt-auto -mb-6 flex flex-wrap gap-2 border-t bg-card px-6 py-3"
        >
          {(blocked.submit || blocked.finalize) && (
            <p className="w-full type-body-sm text-(--warning-foreground)">
              {statement.status === 'OPEN' && can('PERIOD_CLOSING', 'UPDATE') && blocked.submit}
              {statement.status === 'AWAITING_FINALIZATION' && can('PERIOD_CLOSING', 'FINALIZE') && blocked.finalize}
            </p>
          )}
          {statement.status === 'OPEN' && can('PERIOD_CLOSING', 'UPDATE') && (
            <Button
              variant={blocked.submit ? 'outline' : 'default'}
              disabled={pending || stale || Boolean(blocked.submit)}
              onClick={() => open('SUBMIT')}
            >
              Gửi chốt
            </Button>
          )}
          {statement.status === 'AWAITING_FINALIZATION' && can('PERIOD_CLOSING', 'FINALIZE') && (
            <Button disabled={pending || stale || !etag || Boolean(blocked.finalize)} onClick={() => open('FINALIZE')}>
              Duyệt và chốt bảng
            </Button>
          )}
          {statement.status === 'AWAITING_FINALIZATION' && can('PERIOD_CLOSING', 'APPROVE') && (
            <Button variant="outline" disabled={pending || stale} onClick={() => open('RETURN_STATEMENT')}>
              Trả lại Hành chính
            </Button>
          )}
        </div>
      )}
      {itemId !== null && (
        <CostItemSheet
          key={itemId}
          id={itemId}
          onClose={() => setItemId(null)}
          onAction={(operation, item) => open(operation, [item.id])}
          canUpdate={update}
          statementStatus={statement.status}
          onDenied={onDenied}
          onAdjusted={() => {
            setRevision((value) => value + 1)
            onChanged('Đã lập điều chỉnh và tải lại bảng chi phí.')
          }}
        />
      )}
      {intent && (
        <ChargeConfirmation
          intent={intent}
          statement={statement}
          pending={pending}
          stale={stale}
          invalidReason={invalidReason}
          problem={problem}
          onReason={(reason) => {
            setIntent((current) => ({ ...current, reason, nonce: crypto.randomUUID() }))
            setInvalidReason(false)
          }}
          onConfirm={confirm}
          onReload={() => setRevision((n) => n + 1)}
          onClose={() => setIntent(null)}
        />
      )}
    </div>
  )
}

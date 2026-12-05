import { useCallback, useEffect, useState } from 'react'
import { getBelongingsById, postBelongingsHandoversByIdLinkIncident } from '@/api'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Pager } from '@/common/Pager'
import { ProblemAlert } from '@/common/ProblemAlert'
import { TwoPane } from '@/common/TwoPane'
import { usePaged } from '@/common/usePaged'
import { StatusBadge } from '@/common/StatusBadge'
import { formatDateTime } from '@/common/dateTime'
import { openFile } from '@/common/files'
import { usePermissions } from '@/common/permissions/permissions'
import { problemOf } from '@/common/problem'
import { ConsentForm } from './ConsentForm'
import { IncidentField } from './BelongingFields'
import { HandoverForm } from './HandoverForm'
import { WithdrawConsentForm } from './WithdrawConsentForm'
import { memberName, useFamilyContacts } from './useFamilyContacts'
import {
  amountText,
  commandsFor,
  GIVER_LABELS,
  holderLabel,
  kindLabel,
  statusLabel,
  TASK_LABELS,
} from './belongingLabels'

// Khung chi tiết một đồ gửi (013 T011; FR-011, FR-012; api-013 GET /belongings/{id}): thông tin đồ, lịch sử bàn giao
// (cả lần chặn trả) và các lệnh. Hợp đồng không trả danh sách lệnh được phép nên nút hiện theo khóa quyền "Đồ gửi" của
// /me/permissions và trạng thái đồ; backend kiểm lại mọi lệnh. Q-503 (test luồng BF-14 2026-12-04): mỗi lệnh bàn giao
// một nút theo việc; người giữ hiện họ tên; đồ tách hiện nút mở đồ gốc; liên kết sự cố chọn trong sự cố đang mở.

// Bản ghi liên kết được sự cố ghi sau, một lần (FR-021, FR-024)
const LINKABLE = ['REPORT_LOST', 'RECORD_DAMAGE']

function IncidentLink({ entry, residentId, onLinked }) {
  const [incidentId, setIncidentId] = useState('')
  const [failure, setFailure] = useState(null)
  const [busy, setBusy] = useState(false)
  async function link() {
    setFailure(null)
    if (!/^[1-9]\d*$/.test(incidentId)) {
      setFailure({ title: 'Chọn sự cố', detail: 'Chọn sự cố đang mở cần liên kết.', unmetConditions: [] })
      return
    }
    setBusy(true)
    try {
      await postBelongingsHandoversByIdLinkIncident({
        path: { id: entry.id },
        headers: { 'Idempotency-Key': crypto.randomUUID() },
        body: { incidentId: Number(incidentId) },
      })
      onLinked('Đã liên kết sự cố.')
    } catch (error) {
      setFailure(problemOf(error))
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-end gap-2">
        <div className="min-w-0 flex-1">
          <IncidentField
            id={`incident-link-${entry.id}`}
            label={'Sự cố cho ' + kindLabel(entry.kind).toLowerCase()}
            residentId={residentId}
            value={incidentId}
            onChange={setIncidentId}
          />
        </div>
        <Button type="button" variant="outline" className="h-11" disabled={busy} onClick={link}>
          Liên kết sự cố
        </Button>
      </div>
      <ProblemAlert problem={failure} />
    </div>
  )
}

function HistoryEntry({ entry, residentId, levelName, onFailure, canLink, onLinked }) {
  // Backend điền tên khi tra được (2026-11-23); không tra được thì hiện vai trò thay cho vế bị trống
  const giver = entry.giverName ?? GIVER_LABELS[entry.giverType]
  const recipient = entry.recipientName ?? GIVER_LABELS[entry.recipientType]
  const parties = [giver, recipient].filter(Boolean).join(' → ')
  const level = entry.conditionLevelId != null && levelName(entry.conditionLevelId)
  return (
    <li className="flex flex-col gap-1 border-t py-3 first:border-t-0 first:pt-0">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <span className="type-label">{kindLabel(entry.kind)}</span>
        <span className="type-body-sm tabular-nums text-muted-foreground">{formatDateTime(entry.occurredAt)}</span>
      </div>
      {parties && <span className="type-body-sm">{parties}</span>}
      <span className="type-body-sm text-muted-foreground">
        {[
          amountText(entry),
          level && `Tình trạng: ${level}`,
          entry.conditionDescription,
          entry.targetStatus && statusLabel(entry.targetStatus),
        ]
          .filter(Boolean)
          .join(', ')}
      </span>
      {entry.reason && <span className="type-body-sm">Lý do: {entry.reason}</span>}
      {entry.incidentId != null && <span className="type-body-sm">Sự cố #{entry.incidentId}</span>}
      {entry.incidentId == null && canLink && LINKABLE.includes(entry.kind) && (
        <IncidentLink entry={entry} residentId={residentId} onLinked={onLinked} />
      )}
      {entry.photoFileIds?.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {entry.photoFileIds.map((id, index) => (
            <Button
              key={id}
              type="button"
              variant="outline"
              size="sm"
              onClick={() =>
                openFile(id).then(
                  () => onFailure(null),
                  (e) => onFailure(problemOf(e)),
                )
              }
            >
              Xem ảnh {index + 1}
            </Button>
          ))}
        </div>
      )}
    </li>
  )
}

// Mức tình trạng của bản ghi bàn giao gần nhất có ghi mức, để form bàn giao hiện chênh lệch (FR-015)
function lastLevelId(handovers) {
  const withLevel = handovers.filter((h) => h.conditionLevelId != null)
  const latest = withLevel.reduce(
    (a, h) => (!a || h.occurredAt > a.occurredAt || (h.occurredAt === a.occurredAt && h.id > a.id) ? h : a),
    null,
  )
  return latest?.conditionLevelId
}

// Tên người đại diện thay cho mã (hoàn thiện BF-14, 2026-11-23)
function RepresentativeName({ residentId, id }) {
  const contacts = useFamilyContacts(residentId)
  return memberName(contacts.members, id)
}

export function BelongingDetail({ belongingId, catalogs, onChanged, onOpenBelonging, Title, Description }) {
  const { can } = usePermissions()
  const [state, setState] = useState({ status: 'loading' })
  const [action, setAction] = useState(null)
  const [notice, setNotice] = useState('')
  const [failure, setFailure] = useState(null)
  // Lịch sử dài chia trang để popup không phải cuộn
  const history = usePaged(state.handovers ?? [], 3)

  const load = useCallback(async () => {
    try {
      const { data } = await getBelongingsById({ path: { id: belongingId } })
      setState({ status: 'ready', ...data })
    } catch (error) {
      setState({ status: 'error', problem: problemOf(error) })
    }
  }, [belongingId])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- tải chi tiết khi mở khung
    load()
  }, [load])

  function done(message) {
    setAction(null)
    setNotice(message)
    load()
    onChanged?.()
  }

  if (state.status !== 'ready')
    return (
      <div className="flex flex-col gap-3 p-6 pt-16">
        <Title className="type-title">Chi tiết đồ gửi</Title>
        {state.status === 'loading' ? <Skeleton className="h-40 w-full" /> : <ProblemAlert problem={state.problem} />}
      </div>
    )

  const b = state.belonging
  const type = catalogs.typeOf(b.typeId)
  const canUpdate = can('BELONGINGS', 'UPDATE')
  const needsConsent = !!type?.requiresConsentForUse && !state.selfCustodyConsent
  const actions = [
    ...(canUpdate ? commandsFor(b.status).map((c) => [c, TASK_LABELS[c]]) : []),
    canUpdate &&
      ['HELD', 'IN_USE'].includes(b.status) &&
      type?.requiresConsentForUse &&
      !state.selfCustodyConsent && ['consent', 'Ghi đồng ý cho tự giữ'],
    canUpdate && state.selfCustodyConsent && ['withdraw', 'Rút đồng ý'],
  ].filter(Boolean)

  return (
    <TwoPane
      side={
        <div className="flex flex-col gap-4 type-body-sm">
          <div className="flex flex-col gap-1">
            <Title className="type-title">{b.description}</Title>
            <Description className="type-body-sm text-muted-foreground">
              {catalogs.typeName(b.typeId)}
              {type?.valuable ? ', đồ có giá trị' : ''}
            </Description>
          </div>
          <StatusBadge status={statusLabel(b.status)} className="self-start" />
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
            <dt className="text-muted-foreground">{b.cashAmount != null ? 'Số tiền' : 'Số lượng'}</dt>
            <dd className="tabular-nums">{amountText(b, b.unit)}</dd>
            <dt className="text-muted-foreground">Người giữ</dt>
            <dd>{b.holderName ? `${b.holderName} (${holderLabel(b.holder).toLowerCase()})` : holderLabel(b.holder)}</dd>
            {b.conditionLevelId != null && (
              <>
                <dt className="text-muted-foreground">Tình trạng hiện tại</dt>
                <dd>{catalogs.levelName(b.conditionLevelId)}</dd>
              </>
            )}
            {state.selfCustodyConsent && (
              <>
                <dt className="text-muted-foreground">Đồng ý cho tự giữ</dt>
                <dd>
                  Có hiệu lực, người đại diện{' '}
                  <RepresentativeName residentId={b.residentId} id={state.selfCustodyConsent.representativeId} />
                </dd>
              </>
            )}
            <dt className="text-muted-foreground">Vị trí</dt>
            <dd>{catalogs.locationName(b.storageLocationId)}</dd>
            {b.originalBelongingId != null && (
              <>
                <dt className="text-muted-foreground">Tách từ</dt>
                <dd>
                  {onOpenBelonging ? (
                    <Button
                      variant="link"
                      className="h-auto p-0"
                      onClick={() => onOpenBelonging(b.originalBelongingId)}
                    >
                      Mở đồ gốc
                    </Button>
                  ) : (
                    'một đồ gửi khác (đã chia phần)'
                  )}
                </dd>
              </>
            )}
          </dl>
          {actions.length > 0 && (
            <div className="flex flex-col gap-2 border-t pt-4">
              {actions.map(([name, label]) => (
                <Button
                  key={name}
                  variant="outline"
                  className="h-11"
                  aria-pressed={action === name}
                  onClick={() => setAction(action === name ? null : name)}
                >
                  {label}
                </Button>
              ))}
            </div>
          )}
        </div>
      }
    >
      <div className="flex flex-col gap-4 type-body-sm empty:hidden">
        <div role="status" className="type-body-sm text-success-foreground">
          {notice}
        </div>
        <ProblemAlert problem={failure} />
      </div>
      {commandsFor(b.status).includes(action) && (
        <section className="flex flex-col gap-3" aria-label={TASK_LABELS[action]}>
          <HandoverForm
            key={action}
            belonging={b}
            type={action}
            needsConsent={needsConsent}
            onRecordConsent={() => setAction('consent')}
            levels={catalogs.levels}
            locations={catalogs.locations}
            valuable={!!type?.valuable}
            lastLevelId={lastLevelId(state.handovers)}
            onDone={done}
          />
        </section>
      )}
      {action === 'withdraw' && state.selfCustodyConsent && (
        <section className="flex flex-col gap-3" aria-label="Rút đồng ý cho tự giữ">
          <WithdrawConsentForm consent={state.selfCustodyConsent} residentId={b.residentId} onDone={done} />
        </section>
      )}
      {action === 'consent' && (
        <section className="flex flex-col gap-3" aria-label="Ghi đồng ý cho tự giữ">
          <ConsentForm belonging={b} onDone={done} />
        </section>
      )}

      {action === null && (
        <section className="flex flex-col gap-2 type-body-sm">
          <h3 className="type-card-title">Lịch sử bàn giao</h3>
          <ul className="flex flex-col">
            {history.items.map((h) => (
              <HistoryEntry
                key={h.id}
                entry={h}
                residentId={b.residentId}
                levelName={catalogs.levelName}
                onFailure={setFailure}
                canLink={canUpdate}
                onLinked={done}
              />
            ))}
          </ul>
          <Pager {...history} label="Trang lịch sử bàn giao" />
        </section>
      )}
    </TwoPane>
  )
}

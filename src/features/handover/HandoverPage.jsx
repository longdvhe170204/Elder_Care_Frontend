import { useCallback, useEffect, useRef, useState } from 'react'
import { getMeShifts, getPersonalHandovers, postShiftsByIdPersonalHandover, deleteShiftsByIdPersonalHandover,
  postPersonalHandoversByKeyApprove, postPersonalHandoversByKeyReceive } from '@/api'
import { Button } from '@/components/ui/button'
import { Field, FieldLabel } from '@/components/ui/field'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { PageHeader } from '@/common/PageHeader'
import { DetailLayout } from '@/common/DetailLayout'
import { StatusBadge } from '@/common/StatusBadge'
import { ProblemAlert } from '@/common/ProblemAlert'
import { problemOf } from '@/common/problem'
import { formatDateTime } from '@/common/dateTime'
import { addDays, todayInVietnam } from '@/features/activities/sessionView'
import { DOSE_STATUS } from '@/features/medication/doseRoundView'
import { STATUS as TASK_STATUS } from '@/features/care-tasks/careChecklistView'
import { STATUS_LABEL as INCIDENT_STATUS } from '@/features/incidents/incidentView'
import { STATUS_LABEL as ALERT_STATUS } from '@/features/alerts/alertView'

const STATUS = { PENDING_APPROVAL: 'Chờ Trưởng tầng duyệt', APPROVED: 'Đã duyệt, chờ nhận' }
const ROLE = { NURSING_STAFF: 'Điều dưỡng', CAREGIVER: 'Nhân viên chăm sóc' }
const ITEM = { MEDICATION_DOSE: 'Liều thuốc', CARE_TASK: 'Công việc', INCIDENT: 'Sự cố', ALERT: 'Cảnh báo' }
const ITEM_STATUS = { MEDICATION_DOSE: DOSE_STATUS, CARE_TASK: TASK_STATUS, INCIDENT: INCIDENT_STATUS, ALERT: ALERT_STATUS }
const nextAction = (b) => b.allowedCommands?.includes('approve') ? 'Cần duyệt và chỉ định'
  : b.allowedCommands?.includes('receive') ? 'Cần nhận bàn giao'
    : b.status === 'PENDING_APPROVAL' ? 'Chờ Trưởng tầng duyệt' : 'Chờ người được chỉ định nhận'

// Q-476. Mẫu màn: Danh sách và khung chi tiết (DESIGN.md mục 0).
export function HandoverPage() {
  const [tableView, setTableView] = useState(() => Boolean(window.matchMedia?.('(min-width: 768px)').matches))
  const [bundles, setBundles] = useState([])
  const [shifts, setShifts] = useState([])
  const [shiftId, setShiftId] = useState('')
  const [selectedKey, setSelectedKey] = useState(null)
  const [recipient, setRecipient] = useState('')
  const [loading, setLoading] = useState(true)
  const [hasLoaded, setHasLoaded] = useState(false)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState(null)
  const [notice, setNotice] = useState('')
  const keys = useRef(new Map())
  const mounted = useRef(false)
  const loadVersion = useRef(0)
  const selected = bundles.find((b) => b.key === selectedKey)
  const allowed = (command) => selected?.allowedCommands?.includes(command)
  useEffect(() => {
    const query = window.matchMedia?.('(min-width: 768px)')
    if (!query) return undefined
    const update = () => setTableView(query.matches)
    query.addEventListener('change', update)
    return () => query.removeEventListener('change', update)
  }, [])
  const load = useCallback(async () => {
    const version = ++loadVersion.current
    // Chỉ ca đang làm mới bàn giao được: tải ca từ hôm qua (ca đêm) đến hết hôm nay, không tải cả tháng (đo 2026-12-02)
    const today = todayInVietnam()
    const [mine, pending] = await Promise.all([
      getMeShifts({ query: { from: addDays(today, -1), to: addDays(today, 1) } }), getPersonalHandovers()])
    if (!mounted.current || version !== loadVersion.current) return
    const active = mine.data.filter((s) => s.allowedCommands?.includes('createPersonalHandover'))
    setShifts(active)
    setShiftId((old) => active.some((s) => String(s.id) === old) ? old : String(active[0]?.id ?? ''))
    setBundles(pending.data)
    setHasLoaded(true)
  }, [])
  useEffect(() => {
    mounted.current = true
    load().catch((e) => { if (mounted.current) setFailure(problemOf(e)) })
      .finally(() => { if (mounted.current) setLoading(false) })
    return () => { mounted.current = false }
  }, [load])
  async function act(command, run, message) {
    if (busy) return
    if (!navigator.onLine) {
      setFailure({ title: 'Cần kết nối mạng', detail: 'Kết nối mạng rồi thực hiện lại lệnh bàn giao.', unmetConditions: [] }); return
    }
    setBusy(true); setFailure(null); setNotice('')
    if (!keys.current.has(command)) keys.current.set(command, crypto.randomUUID())
    try {
      await run({ 'Idempotency-Key': keys.current.get(command) })
      keys.current.delete(command)
      await load()
      if (mounted.current) setNotice(message)
    } catch (e) {
      if (!mounted.current) return
      const problem = problemOf(e)
      setFailure(problem)
      // Đơn có thể đã bị người giao hủy hoặc đã được duyệt ở nơi khác: tải lại để bỏ đơn cũ và nút không còn dùng được
      if (problem.status === 409) await load().catch(() => {})
    }
    finally { if (mounted.current) setBusy(false) }
  }
  function open(bundle) { setSelectedKey(bundle.key); setRecipient(''); setFailure(null) }
  return <DetailLayout open={Boolean(selected)} detailKey={selectedKey} onClose={() => setSelectedKey(null)}
    label="Chi tiết đơn bàn giao" renderDetail={({ Title, Description }) => selected && <div className="flex flex-col gap-5">
      <div className="space-y-2"><Title className="type-title break-words">Đơn của {selected.fromName}</Title>
        <Description className="type-body-sm text-muted-foreground">Thời điểm bàn giao: {formatDateTime(selected.givenAt)}</Description>
        <StatusBadge status={STATUS[selected.status]} />
        <p className="type-body-sm">Người nhận được chỉ định: {selected.assignedName || 'Chưa chỉ định'}</p>
      </div>
      <div className="rounded-lg border bg-muted p-4"><p className="type-label">Bước tiếp theo</p>
        <p className="type-body-sm mt-1">{nextAction(selected)}</p>
        <p className="type-body-sm mt-2 text-muted-foreground">Chỉ chuyển trách nhiệm khi người được chỉ định bấm Nhận bàn giao.</p>
      </div>
      <section className="min-w-0"><h3 className="type-label">Nội dung bàn giao ({selected.items.length})</h3>
        {selected.items.length === 0 ? <p className="type-body-sm mt-2 text-muted-foreground">Không có mục trong đơn bàn giao.</p> :
          <ul className="mt-2 flex flex-col divide-y rounded-lg border">{selected.items.map((item) => <li key={`${item.type}:${item.id}`} className="min-w-0 space-y-1 p-3">
            <p className="type-caption text-muted-foreground">{ITEM[item.type] || item.type}</p>
            <p className="type-body-sm break-words">{item.title}</p>
            <StatusBadge status={ITEM_STATUS[item.type]?.[item.status] || item.status} />
          </li>)}</ul>}
      </section>
      <ProblemAlert problem={failure} />
      {notice && <p role="status" aria-live="polite" className="type-body-sm">{notice}</p>}
      {busy && <p role="status" className="type-body-sm text-muted-foreground">Đang xử lý bàn giao…</p>}
      {allowed('approve') && <form className="flex flex-col gap-4" onSubmit={(e) => {
        e.preventDefault(); if (recipient) act(`approve:${selected.key}:${recipient}`,
          (headers) => postPersonalHandoversByKeyApprove({ path: { key: selected.key }, headers, body: { staffId: Number(recipient) } }),
          'Đã duyệt, chờ người được chỉ định nhận.')
      }}>
        <Field><FieldLabel htmlFor="handover-recipient">Người nhận bàn giao</FieldLabel>
          <select id="handover-recipient" className="h-11 w-full min-w-0 rounded-md border border-input bg-background px-3 type-body-sm focus-visible:outline-2 focus-visible:outline-ring" value={recipient} onChange={(e) => setRecipient(e.target.value)} required>
            <option value="">Chọn nhân viên</option>
            {selected.recipients.map((r) => <option key={r.staffId} value={r.staffId}>{r.fullName} · {ROLE[r.role]}</option>)}
          </select>
        </Field>
        {selected.recipients.length === 0 && <p className="type-body-sm">Chưa có người đủ điều kiện nhận. Kiểm tra lịch ca và chứng chỉ rồi tải lại.</p>}
        <Button className="h-11" disabled={busy || !recipient} type="submit">Duyệt và chỉ định</Button>
      </form>}
      {allowed('receive') && <Button className="h-11" disabled={busy} onClick={() => act(`receive:${selected.key}`,
        (headers) => postPersonalHandoversByKeyReceive({ path: { key: selected.key }, headers }), 'Đã nhận bàn giao và chuyển trách nhiệm.')}>Nhận bàn giao</Button>}
      {allowed('cancel') && <Button variant="outline" className="h-11" disabled={busy} onClick={() => act(`cancel:${selected.key}`,
        () => deleteShiftsByIdPersonalHandover({ path: { id: selected.shiftId } }), 'Đã hủy đơn bàn giao.')}>Hủy bàn giao</Button>}
    </div>}>
    <PageHeader title="Bàn giao việc còn lại" subtitle="Lập đơn, Trưởng tầng duyệt và chỉ định người nhận, rồi người được chỉ định tiếp nhận." />
    {!selected && <ProblemAlert problem={failure} />}
    {!selected && notice && <p role="status" aria-live="polite" className="type-body-sm">{notice}</p>}
    <section className="min-w-0 space-y-3 rounded-lg border bg-card p-4"><div><h2 className="type-label">Lập bàn giao</h2><p className="type-body-sm text-muted-foreground">Chọn ca đang làm để gửi các việc còn lại đến Trưởng tầng.</p></div>
    <div className="flex min-w-0 flex-wrap items-end gap-3">
      {shifts.length > 0 && <Field className="max-w-sm"><FieldLabel htmlFor="handover-shift">Ca đang làm</FieldLabel>
        <select id="handover-shift" className="h-11 w-full min-w-0 rounded-md border border-input bg-background px-3 type-body-sm focus-visible:outline-2 focus-visible:outline-ring" value={shiftId} onChange={(e) => setShiftId(e.target.value)}>
          {shifts.map((s) => <option key={s.id} value={s.id}>{formatDateTime(s.startsAt)} đến {formatDateTime(s.endsAt)}</option>)}
        </select></Field>}
      <Button className="h-11" disabled={busy || loading || !shiftId || bundles.some((b) => b.mine && String(b.shiftId) === shiftId)}
        onClick={() => act(`give:${shiftId}`, (headers) => postShiftsByIdPersonalHandover({ path: { id: shiftId }, headers }),
          'Đã gửi đơn, chờ Trưởng tầng duyệt và chỉ định người nhận.')}>Bàn giao việc còn lại</Button>
      <Button variant="outline" className="h-11" disabled={busy || loading} onClick={() => {
        setLoading(true); setFailure(null); load().catch((e) => setFailure(problemOf(e))).finally(() => setLoading(false))
      }}>Tải lại</Button>
    </div>{!loading && shifts.length === 0 && <p className="type-body-sm text-muted-foreground">Không có ca đang làm đủ điều kiện bàn giao.</p>}
    </section>
    <section className="min-w-0 space-y-3"><div><h2 className="type-label">Đơn bàn giao đang chờ</h2><p className="type-body-sm text-muted-foreground">Mở từng đơn để xem nội dung và thao tác được phép.</p></div>
    {loading ? <p role="status" className="rounded-lg border bg-card p-4">Đang tải đơn bàn giao…</p> : failure && !hasLoaded ? <p className="type-body-sm text-muted-foreground">Chưa tải được danh sách. Hãy thử Tải lại.</p> : bundles.length === 0 ? <p className="rounded-lg border bg-card p-4">Không có đơn bàn giao đang chờ.</p> : tableView ?
      <Table variant="grid"><TableHeader><TableRow><TableHead>Người giao</TableHead><TableHead>Thời điểm</TableHead><TableHead>Trạng thái</TableHead><TableHead>Người nhận</TableHead><TableHead>Thao tác</TableHead></TableRow></TableHeader>
        <TableBody>{bundles.map((b) => <TableRow key={b.key} data-state={selectedKey === b.key ? 'selected' : undefined}>
          <TableCell>{b.fromName}{b.mine && ' · Đơn của bạn'}</TableCell><TableCell>{formatDateTime(b.givenAt)}</TableCell>
          <TableCell><StatusBadge status={STATUS[b.status]} /><p className="mt-1 type-caption">{nextAction(b)}</p></TableCell><TableCell>{b.assignedName || 'Chưa chỉ định'}</TableCell>
          <TableCell><Button variant="outline" className="h-11" aria-label={`Mở đơn của ${b.fromName}`} onClick={() => open(b)}>Chi tiết</Button></TableCell>
        </TableRow>)}</TableBody></Table> :
      <ul className="space-y-3">{bundles.map((b) => <li key={b.key} className="min-w-0 space-y-2 rounded-lg border bg-card p-4">
        <p className="type-label break-words">{b.fromName}{b.mine && ' · Đơn của bạn'}</p>
        <p className="type-body-sm text-muted-foreground">{formatDateTime(b.givenAt)}</p>
        <StatusBadge status={STATUS[b.status]} /><p className="type-body-sm">{nextAction(b)}</p>
        <p className="type-body-sm">Người nhận: {b.assignedName || 'Chưa chỉ định'}</p>
        <Button variant="outline" className="h-11" aria-label={`Mở đơn của ${b.fromName}`} onClick={() => open(b)}>Chi tiết</Button>
      </li>)}</ul>}
    </section>
  </DetailLayout>
}

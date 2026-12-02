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

const STATUS = { PENDING_APPROVAL: 'Chờ Trưởng tầng duyệt', APPROVED: 'Đã duyệt, chờ nhận' }
const ROLE = { NURSING_STAFF: 'Điều dưỡng', CAREGIVER: 'Nhân viên chăm sóc' }
const ITEM = { CARE_TASK: 'Công việc', INCIDENT: 'Sự cố', ALERT: 'Cảnh báo' }

// Q-476. Mẫu màn: Danh sách và khung chi tiết (DESIGN.md mục 0).
export function HandoverPage() {
  const [bundles, setBundles] = useState([])
  const [shifts, setShifts] = useState([])
  const [shiftId, setShiftId] = useState('')
  const [selectedKey, setSelectedKey] = useState(null)
  const [recipient, setRecipient] = useState('')
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState(null)
  const [notice, setNotice] = useState('')
  const keys = useRef(new Map())
  const mounted = useRef(false)
  const loadVersion = useRef(0)
  const selected = bundles.find((b) => b.key === selectedKey)
  const allowed = (command) => selected?.allowedCommands?.includes(command)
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
    } catch (e) { if (mounted.current) setFailure(problemOf(e)) }
    finally { if (mounted.current) setBusy(false) }
  }
  function open(bundle) { setSelectedKey(bundle.key); setRecipient(''); setFailure(null) }
  return <DetailLayout open={Boolean(selected)} detailKey={selectedKey} onClose={() => setSelectedKey(null)}
    label="Chi tiết đơn bàn giao" renderDetail={({ Title, Description }) => selected && <div className="flex flex-col gap-5">
      <Title className="type-title">Đơn của {selected.fromName}</Title>
      <Description className="type-body-sm text-muted-foreground">{formatDateTime(selected.givenAt)}</Description>
      <StatusBadge status={STATUS[selected.status]} />
      {selected.assignedName && <p className="type-body-sm">Người nhận được chỉ định: {selected.assignedName}</p>}
      <ul className="flex flex-col gap-3">{selected.items.map((item) => <li key={`${item.type}:${item.id}`} className="border-t pt-3">
        <p className="type-caption text-muted-foreground">{ITEM[item.type]}</p><p className="type-body-sm break-words">{item.title}</p>
      </li>)}</ul>
      <p className="type-body-sm text-muted-foreground">Chỉ chuyển trách nhiệm khi người được chỉ định bấm Nhận bàn giao.</p>
      {allowed('approve') && <form className="flex flex-col gap-4" onSubmit={(e) => {
        e.preventDefault(); if (recipient) act(`approve:${selected.key}:${recipient}`,
          (headers) => postPersonalHandoversByKeyApprove({ path: { key: selected.key }, headers, body: { staffId: Number(recipient) } }),
          'Đã duyệt, chờ người được chỉ định nhận.')
      }}>
        <Field><FieldLabel htmlFor="handover-recipient">Người nhận bàn giao</FieldLabel>
          <select id="handover-recipient" className="h-11 w-full rounded-md border border-input bg-background px-3 type-body-sm" value={recipient} onChange={(e) => setRecipient(e.target.value)} required>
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
    <ProblemAlert problem={failure} />
    {notice && <p role="status" aria-live="polite" className="type-body-sm">{notice}</p>}
    <div className="flex flex-wrap items-end gap-3">
      {shifts.length > 0 && <Field className="max-w-sm"><FieldLabel htmlFor="handover-shift">Ca đang làm</FieldLabel>
        <select id="handover-shift" className="h-11 rounded-md border border-input bg-background px-3 type-body-sm" value={shiftId} onChange={(e) => setShiftId(e.target.value)}>
          {shifts.map((s) => <option key={s.id} value={s.id}>{formatDateTime(s.startsAt)} đến {formatDateTime(s.endsAt)}</option>)}
        </select></Field>}
      <Button className="h-11" disabled={busy || loading || !shiftId || bundles.some((b) => b.mine && String(b.shiftId) === shiftId)}
        onClick={() => act(`give:${shiftId}`, (headers) => postShiftsByIdPersonalHandover({ path: { id: shiftId }, headers }),
          'Đã gửi đơn, chờ Trưởng tầng duyệt và chỉ định người nhận.')}>Bàn giao việc còn lại</Button>
      <Button variant="outline" className="h-11" disabled={busy || loading} onClick={() => {
        setLoading(true); setFailure(null); load().catch((e) => setFailure(problemOf(e))).finally(() => setLoading(false))
      }}>Tải lại</Button>
    </div>
    {loading ? <p role="status">Đang tải đơn bàn giao…</p> : bundles.length === 0 ? <p>Không có đơn bàn giao đang chờ.</p> :
      <Table><TableHeader><TableRow><TableHead>Người giao</TableHead><TableHead>Thời điểm</TableHead><TableHead>Trạng thái</TableHead><TableHead>Người nhận</TableHead><TableHead>Thao tác</TableHead></TableRow></TableHeader>
        <TableBody>{bundles.map((b) => <TableRow key={b.key} data-state={selectedKey === b.key ? 'selected' : undefined}>
          <TableCell>{b.fromName}{b.mine && ' · Đơn của bạn'}</TableCell><TableCell>{formatDateTime(b.givenAt)}</TableCell>
          <TableCell><StatusBadge status={STATUS[b.status]} /></TableCell><TableCell>{b.assignedName || 'Chưa chỉ định'}</TableCell>
          <TableCell><Button variant="outline" className="h-11" aria-label={`Mở đơn của ${b.fromName}`} onClick={() => open(b)}>Chi tiết</Button></TableCell>
        </TableRow>)}</TableBody></Table>}
  </DetailLayout>
}

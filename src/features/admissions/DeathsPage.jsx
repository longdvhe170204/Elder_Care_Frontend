import { useCallback, useEffect, useState } from 'react'
import {
  getResidentsByResidentIdDeathRecord,
  getResidentsByResidentIdPostDeathTasks,
  postDeathRecordsByIdCorrect,
} from '@/api'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Field, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { PageHeader } from '@/common/PageHeader'
import { PermissionDeniedState } from '@/common/PageState'
import { ProblemAlert } from '@/common/ProblemAlert'
import { StatusBadge } from '@/common/StatusBadge'
import { formatDateTime } from '@/common/dateTime'
import { usePermissions } from '@/common/permissions/permissions'
import { problemOf } from '@/common/problem'
import { POST_DEATH_ITEMS, POST_DEATH_STATUS, WAIT_ACCOUNTANT, newKey } from './admissionLabels'
import { Info, ReasonField, ResidentSelect } from './FormParts'

// Qua đời (004 T065, T109; US8, FR-068 → FR-072, FR-071a, BR-M02-21, Q-522): bản ghi qua đời (nguyên nhân bị ẩn với Hành chính,
// Kế toán), đính chính, danh sách việc bắt buộc sau qua đời (mục quyết toán không có ngoại lệ). Lệnh Ghi nhận
// qua đời là lệnh của 001 ở tab Trạng thái của hồ sơ.

// Nút Xử lý cho việc chưa xong (demo 2026-12-15, E): mở thẳng màn của feature sở hữu như điều kiện của Kết thúc lưu trú
// (EndingParts HANDLERS); chi phí kỳ cuối gom tới ngày mất (Q-505).
const HANDLERS = {
  FINAL_PERIOD_COSTS: {
    page: 'charges',
    label: 'Chi phí',
    params: (residentId, record) => ({
      residentId,
      workspace: 'sources',
      until: new Date(record.deathAt).toLocaleDateString('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' }),
    }),
  },
  BELONGINGS: { page: 'belongings', label: 'Đồ gửi', params: (residentId) => ({ residentId }) },
  STORED_MEDICATION: { page: 'medication', label: 'Thuốc', params: (residentId) => ({ residentId }) },
  SETTLEMENT: { page: 'balance', label: 'Số dư', params: (residentId) => ({ residentId, focus: 'resident' }) },
}

function CorrectForm({ record, onDone, onCancel }) {
  const causeHidden = record.hiddenFields?.includes('cause')
  const [cause, setCause] = useState('')
  const [place, setPlace] = useState('')
  const [reason, setReason] = useState('')
  const [submitted, setSubmitted] = useState(false)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState(null)

  async function save() {
    setSubmitted(true)
    const corrected = { ...(cause.trim() && { cause: cause.trim() }), ...(place.trim() && { place: place.trim() }) }
    if (!reason.trim() || Object.keys(corrected).length === 0) return
    setBusy(true)
    setFailure(null)
    try {
      await postDeathRecordsByIdCorrect({
        path: { id: record.id },
        headers: newKey(),
        body: { type: 'EDIT_CONTENT', correctedContent: corrected, reason: reason.trim() },
      })
      onDone('Đã đính chính bản ghi qua đời')
    } catch (e) {
      setFailure(problemOf(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col gap-3 border-t pt-4">
      <h3 className="type-card-title">Đính chính bản ghi qua đời</h3>
      <FieldGroup>
        {!causeHidden && (
          <Field>
            <FieldLabel htmlFor="death-cause">Nguyên nhân đúng</FieldLabel>
            <Input id="death-cause" className="h-11" value={cause} onChange={(e) => setCause(e.target.value)} />
          </Field>
        )}
        <Field>
          <FieldLabel htmlFor="death-place">Nơi xảy ra đúng</FieldLabel>
          <Input id="death-place" className="h-11" value={place} onChange={(e) => setPlace(e.target.value)} />
        </Field>
        <ReasonField
          id="death-reason"
          value={reason}
          onChange={setReason}
          error={submitted && !reason.trim() ? 'Nhập lý do' : null}
        />
      </FieldGroup>
      {submitted && !cause.trim() && !place.trim() && (
        <p className="type-body-sm text-destructive">Nhập nội dung cần sửa</p>
      )}
      <ProblemAlert problem={failure} />
      <div className="flex justify-end gap-2">
        <Button variant="ghost" className="h-11" onClick={onCancel}>
          Đóng
        </Button>
        <Button className="h-11" disabled={busy} onClick={save}>
          Lưu đính chính
        </Button>
      </div>
    </div>
  )
}

// residentId: chọn sẵn khi quay lại từ màn Xử lý (nút Quay lại giữ người đã chọn)
export function DeathsPage({ onNavigate, residentId: initialResidentId = '' }) {
  const { can } = usePermissions()
  const [residentId, setResidentId] = useState(String(initialResidentId))
  const [record, setRecord] = useState(null)
  const [tasks, setTasks] = useState(null)
  const [missing, setMissing] = useState(false)
  const [failure, setFailure] = useState(null)
  const [mode, setMode] = useState(null)
  const [announcement, setAnnouncement] = useState('')

  const load = useCallback(() => {
    if (!residentId) return
    const path = { residentId: Number(residentId) }
    getResidentsByResidentIdDeathRecord({ path })
      .then(({ data }) => setRecord(data))
      .catch((e) => (e.status === 404 ? setMissing(true) : setFailure(problemOf(e))))
    getResidentsByResidentIdPostDeathTasks({ path })
      .then(({ data }) => setTasks(data))
      .catch(() => {})
  }, [residentId])

  useEffect(() => {
    load()
  }, [load])

  if (failure?.status === 403) return <PermissionDeniedState label="Qua đời" />

  const causeHidden = record?.hiddenFields?.includes('cause')

  function changed(message) {
    setMode(null)
    setAnnouncement(message)
    load()
  }

  return (
    <div className="mx-auto flex max-w-[1600px] flex-col gap-5">
      <PageHeader title="Qua đời" subtitle="Bản ghi qua đời và các việc bắt buộc sau qua đời của người cao tuổi." />
      <Card className="gap-3 p-4">
        <ResidentSelect
          id="death-resident"
          statuses={['DECEASED']}
          value={residentId}
          onChange={(value) => {
            setResidentId(value)
            setRecord(null)
            setTasks(null)
            setMissing(false)
            setFailure(null)
          }}
          onFailure={(e) => setFailure(problemOf(e))}
        />
      </Card>
      <p role="status" className="empty:hidden type-body-sm">
        {announcement}
      </p>
      <ProblemAlert problem={failure} />
      {!residentId && <p className="type-body-sm text-muted-foreground">Chọn người cao tuổi để xem bản ghi qua đời.</p>}
      {missing && <p className="type-body-sm text-muted-foreground">Người cao tuổi này chưa có bản ghi qua đời.</p>}

      {record && (
        <Card className="gap-4 p-5">
          <h2 className="type-card-title">Bản ghi qua đời</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <Info label="Thời điểm">{formatDateTime(record.deathAt)}</Info>
            <Info label="Nơi xảy ra">{record.place}</Info>
            <Info label="Người phát hiện">{record.discoveredBy}</Info>
            <Info label="Người xác nhận">{record.confirmedBy}</Info>
            {causeHidden ? (
              <Info label="Nguyên nhân">Nguyên nhân được ẩn theo quyền của bạn</Info>
            ) : (
              <Info label="Nguyên nhân">{record.cause ?? 'Chưa ghi nhận'}</Info>
            )}
            {record.corrected && <Info label="Đính chính">Đã đính chính</Info>}
          </div>
          {mode === null && can('RESIDENCY_END_DEATH', 'UPDATE') && (
            <div className="flex justify-end">
              <Button variant="outline" className="h-11" onClick={() => setMode('correct')}>
                Đính chính bản ghi…
              </Button>
            </div>
          )}
          {mode === 'correct' && <CorrectForm record={record} onCancel={() => setMode(null)} onDone={changed} />}
        </Card>
      )}

      {tasks && (
        <Card className="gap-4 p-5">
          <h2 id="post-death-tasks-title" className="type-card-title">
            Việc bắt buộc sau qua đời
          </h2>
          <Table aria-labelledby="post-death-tasks-title">
            <TableHeader>
              <TableRow>
                <TableHead>Việc</TableHead>
                <TableHead>Trạng thái</TableHead>
                <TableHead className="text-right">Việc cần làm</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {tasks.items.map((i) => {
                const waiting =
                  i.status === 'NOT_COMPLETED' && i.code === 'SETTLEMENT' && !can('BALANCE_LEDGER', 'CREATE')
                const handler = i.status === 'NOT_COMPLETED' && !waiting && record ? HANDLERS[i.code] : null
                return (
                  <TableRow key={i.code}>
                    <TableCell className="whitespace-normal">
                      <span className="type-body-sm">{POST_DEATH_ITEMS[i.code] ?? i.code}</span>
                      {i.basis && <span className="block type-caption text-muted-foreground">{i.basis}</span>}
                    </TableCell>
                    <TableCell>
                      <StatusBadge status={POST_DEATH_STATUS[i.status] ?? i.status} />
                    </TableCell>
                    <TableCell className="text-right">
                      {waiting && <span className="type-body-sm text-muted-foreground">{WAIT_ACCOUNTANT}</span>}
                      {handler && onNavigate && (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() =>
                            onNavigate(handler.page, handler.params(Number(residentId), record), { residentId })
                          }
                        >
                          Xử lý ở {handler.label} →
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
          {tasks.closedAt && (
            <p className="type-body-sm">{`Hồ sơ lưu trú đã đóng lúc ${formatDateTime(tasks.closedAt)}.`}</p>
          )}
        </Card>
      )}
    </div>
  )
}

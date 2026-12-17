import { useState } from 'react'
import {
  postShiftSchedules, postShiftSchedulesByIdPublish, postShiftTemplates, putShiftTemplatesById } from '@/api'
import { Button } from '@/components/ui/button'
import { Field, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { ProblemDialog } from '@/common/ProblemDialog'
import { problemOf } from '@/common/problem'
import { Choice, WarningConfirmation } from './ShiftForm'
import { PlaceField } from './PlaceField'
import { SCOPES, versionHeader } from './shiftLabels'
import { TimeField } from '@/common/TimeField'

// Phạm vi lập được (Q-545, 2026-12-17, thay quyết định 2026-12-08): Quản lý viện lập lịch cho toàn bộ nhân viên viện
// (Điều dưỡng, Nhân viên chăm sóc; không xếp Quản lý viện, Trưởng tầng, Hành chính, Bếp, Bác sĩ), toàn viện hoặc theo
// tầng; Trưởng tầng chỉ xem. Backend vẫn kiểm.
const SCOPES_OF_MANAGER = ['FACILITY', 'FLOOR']

// places: tên tầng, khu từ ShiftsPage để chọn phạm vi theo tên (demo 2026-11-25)
export function ScheduleForm({ month, places = {}, onDone }) {
  const scopes = SCOPES_OF_MANAGER
  const [scope, setScope] = useState(scopes[0])
  const [id, setId] = useState('')
  const choices = places[scope] ?? {}
  const [failure, setFailure] = useState(null)
  const [busy, setBusy] = useState(false)
  async function submit(e) {
    e.preventDefault()
    setBusy(true)
    setFailure(null)
    try {
      await postShiftSchedules({
        headers: { 'Idempotency-Key': crypto.randomUUID() },
        body: { month, scopeType: scope, ...(scope !== 'FACILITY' && { scopeId: Number(id) }) },
      })
      onDone()
    } catch (error) {
      setFailure(problemOf(error))
    } finally {
      setBusy(false)
    }
  }
  return (
    <form className="flex flex-col gap-4" onSubmit={submit}>
      <ProblemDialog problem={failure} />
      <Choice
        id="schedule-scope"
        label="Phạm vi lịch"
        value={scope}
        onChange={(e) => {
          setScope(e.target.value)
          setId('')
        }}
      >
        {scopes.map((value) => (
          <option key={value} value={value}>
            {SCOPES[value]}
          </option>
        ))}
      </Choice>
      <p className="type-body-sm text-muted-foreground">
        Lịch chỉ xếp Điều dưỡng và Nhân viên chăm sóc
        {scope === 'FACILITY' ? ' của mọi tầng.' : ' thuộc tầng được chọn.'}
      </p>
      {scope !== 'FACILITY' && (
        <PlaceField
          key={scope}
          id="schedule-scope-id"
          label={SCOPES[scope]}
          fallbackLabel="Mã tầng / khu vực"
          groups={[{ label: SCOPES[scope], items: choices }]}
          value={id}
          onChange={setId}
        />
      )}
      <Button type="submit" disabled={busy || (scope !== 'FACILITY' && !id)}>
        {busy ? 'Đang lập…' : 'Lập lịch nháp'}
      </Button>
    </form>
  )
}

export function TemplateForm({ template, onDone, onStale }) {
  const [name, setName] = useState(template?.name ?? '')
  const [start, setStart] = useState(template?.startTime ?? '')
  const [end, setEnd] = useState(template?.endTime ?? '')
  const [scope, setScope] = useState(template?.scopeType ?? 'FLOOR')
  const [active, setActive] = useState(template?.active ?? true)
  const [failure, setFailure] = useState(null)
  const [busy, setBusy] = useState(false)
  async function submit(e) {
    e.preventDefault()
    setBusy(true)
    setFailure(null)
    try {
      const body = { name, startTime: start, endTime: end, scopeType: scope, handoverRequired: false, active }
      const headers = {
        'Idempotency-Key': crypto.randomUUID(),
        ...(template && { 'If-Match': versionHeader(template.version) }),
      }
      if (template) await putShiftTemplatesById({ path: { id: template.id }, headers, body })
      else await postShiftTemplates({ headers, body })
      onDone()
    } catch (error) {
      setFailure(problemOf(error))
    } finally {
      setBusy(false)
    }
  }
  return (
    <form className="flex flex-col gap-4" onSubmit={submit}>
      <ProblemDialog problem={failure}>
        {failure?.status === 412 && (
          <Button type="button" onClick={onStale} variant="outline">
            Tải lại danh sách mẫu
          </Button>
        )}
      </ProblemDialog>
      <Field>
        <FieldLabel htmlFor="template-name">Tên mẫu ca</FieldLabel>
        <Input id="template-name" value={name} required onChange={(e) => setName(e.target.value)} />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field>
          <FieldLabel htmlFor="template-start">Giờ bắt đầu</FieldLabel>
          <TimeField id="template-start" required value={start} onChange={setStart} />
        </Field>
        <Field>
          <FieldLabel htmlFor="template-end">Giờ kết thúc</FieldLabel>
          <TimeField id="template-end" required value={end} onChange={setEnd} />
        </Field>
      </div>
      <Choice id="template-scope" label="Loại phạm vi" value={scope} onChange={(e) => setScope(e.target.value)}>
        {Object.entries(SCOPES).map(([value, label]) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </Choice>
      <label className="flex items-center gap-2">
        <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} />
        Đang sử dụng
      </label>
      <Button type="submit" disabled={busy || failure?.status === 412}>
        Lưu mẫu ca
      </Button>
    </form>
  )
}

export function PublicationForm({ schedule, preview, onDone }) {
  const [reason, setReason] = useState('')
  const [reasonRequired, setReasonRequired] = useState(false)
  const [confirmed, setConfirmed] = useState(false)
  const [removed, setRemoved] = useState([])
  const [failure, setFailure] = useState(null)
  const [warnings, setWarnings] = useState(preview.warnings ?? [])
  const [busy, setBusy] = useState(false)
  // FR-036 tỷ lệ phục vụ, FR-016 nghỉ theo ngày chờ duyệt: chỉ thông tin, không cần xác nhận
  const informational = ['BELOW_STAFFING_THRESHOLD', 'STAFFING_RATIO_UNAVAILABLE', 'PENDING_LEAVE_DAY']
  const information = warnings.filter((w) => informational.includes(w.code))
  const confirmationWarnings = warnings.filter((w) => !informational.includes(w.code))
  const blocked =
    !!preview.unmetConditions?.length ||
    (preview.invalidAssignments ?? []).some((a) => !removed.includes(a.assignmentId)) ||
    ((reasonRequired || !!confirmationWarnings.length) && !reason.trim()) ||
    (!!confirmationWarnings.length && !confirmed)
  const needsPreview = failure && !['REASON_REQUIRED', 'WARNING_CONFIRMATION_REQUIRED'].includes(failure.errorCode)
  async function submit(e) {
    e.preventDefault()
    if (busy || blocked || needsPreview) return
    setBusy(true)
    try {
      await postShiftSchedulesByIdPublish({
        path: { id: schedule.id },
        headers: { 'Idempotency-Key': crypto.randomUUID() },
        body: { ...(reason.trim() && { reason }), confirmWarnings: confirmed, assignmentIdsToRemove: removed },
      })
      onDone()
    } catch (error) {
      setFailure(problemOf(error))
      if (error.problem?.errorCode === 'REASON_REQUIRED') setReasonRequired(true)
      setWarnings(error.problem?.warnings ?? warnings)
      setConfirmed(false)
    } finally {
      setBusy(false)
    }
  }
  return (
    <form className="flex flex-col gap-4" onSubmit={submit}>
      <p>Công bố lịch sẽ thông báo cho nhân viên trong ca và lưu bản công bố.</p>
      <ProblemDialog problem={failure} />
      {!!preview.unmetConditions?.length && (
        <div className="rounded-xl border p-4">
          <p className="font-medium">Cần hoàn tất trước khi công bố</p>
          <ul className="ml-4 list-disc">
            {preview.unmetConditions.map((c) => (
              <li key={c.code}>{c.description}</li>
            ))}
          </ul>
        </div>
      )}
      {preview.invalidAssignments?.map((a) => (
        <label key={a.assignmentId} className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={removed.includes(a.assignmentId)}
            onChange={(e) =>
              setRemoved(
                e.target.checked ? [...removed, a.assignmentId] : removed.filter((id) => id !== a.assignmentId),
              )
            }
          />
          Gỡ phân công #{a.assignmentId}: {a.reason}
        </label>
      ))}
      <WarningConfirmation
        warnings={confirmationWarnings}
        confirmed={confirmed}
        onConfirm={setConfirmed}
        reason={reason}
        onReason={setReason}
      />
      {information.length > 0 && (
        <div className="flex flex-col gap-2 rounded-xl border bg-muted p-3">
          <p className="font-medium text-warning-foreground">Cảnh báo tỷ lệ phục vụ</p>
          {information.map((w, index) => (
            <div key={`${w.code}:${index}`}>
              <p>{w.description}</p>
              {w.details?.shiftId && <p className="type-caption text-muted-foreground">Ca #{w.details.shiftId}</p>}
            </div>
          ))}
        </div>
      )}
      {!confirmationWarnings.length && (
        <Field>
          <FieldLabel htmlFor="publish-reason">Lý do công bố / tự duyệt</FieldLabel>
          <Textarea
            id="publish-reason"
            required={reasonRequired}
            maxLength={2000}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
        </Field>
      )}
      <Button type="submit" disabled={busy || blocked || !!needsPreview}>
        Công bố lịch
      </Button>
      {needsPreview && <p>Đóng khung và xem trước lại để cập nhật điều kiện công bố.</p>}
    </form>
  )
}

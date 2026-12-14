import { useState } from 'react'
import {
  ApiError,
  getShiftSchedulesByIdImportTemplate,
  postShiftSchedulesByIdImportConfirm,
  postShiftSchedulesByIdImportPreview,
} from '@/api'
import { Button } from '@/components/ui/button'
import { Field, FieldLabel } from '@/components/ui/field'
import { Textarea } from '@/components/ui/textarea'
import { ProblemAlert } from '@/common/ProblemAlert'
import { problemOf } from '@/common/problem'
import { formatDate } from '@/common/dateTime'
import { FileInput } from '@/common/FileInput'
import { WarningConfirmation } from './ShiftForm'
import { saveScheduleFile } from './scheduleFile'

// Import lịch ca: tải mẫu của lịch, xem trước, xác nhận; còn lỗi thì hệ thống không lưu ca nào. Q-513: thay theo file,
// nhận lịch Nháp và lịch đã công bố của tháng chưa bắt đầu (bắt lý do, nhân viên bị đổi ca nhận thông báo).
export function ShiftImportPanel({ schedule, staff = [], onDone }) {
  const live = schedule.status !== 'DRAFT'
  const [file, setFile] = useState(null),
    [preview, setPreview] = useState(null),
    [failure, setFailure] = useState(null),
    [notice, setNotice] = useState(''),
    [busy, setBusy] = useState(false),
    [confirmed, setConfirmed] = useState(false),
    [reason, setReason] = useState('')
  const nameOf = (id) => staff.find((p) => p.id === id)?.fullName ?? `mã ${id}`
  const warnings = (preview?.warnings ?? []).map((w) => ({
    ...w,
    description: `${formatDate(w.date)}${w.staffId ? `, ${nameOf(w.staffId)}` : ''}: ${w.description}`,
  }))
  const needsReason = (warnings.length > 0 && !confirmed) || ((warnings.length > 0 || live) && !reason.trim())
  async function download() {
    setBusy(true)
    setFailure(null)
    try {
      await saveScheduleFile(getShiftSchedulesByIdImportTemplate, schedule)
    } catch (error) {
      setFailure(problemOf(error))
    } finally {
      setBusy(false)
    }
  }
  async function send(confirm) {
    if (!file || (confirm && needsReason)) return
    setBusy(true)
    setFailure(null)
    setNotice('')
    const form = new FormData()
    form.append('file', file)
    if (confirm && warnings.length) form.append('confirmWarnings', 'true')
    if (confirm && (warnings.length || live)) form.append('reason', reason.trim())
    try {
      const { data } = await (confirm ? postShiftSchedulesByIdImportConfirm : postShiftSchedulesByIdImportPreview)({
        path: { id: schedule.id },
        body: form,
        ...(confirm && { headers: { 'Idempotency-Key': crypto.randomUUID() } }),
      })
      if (confirm) {
        setPreview(null)
        setFile(null)
        setNotice(
          `Đã lưu theo file: ${data.newShiftCount} ca mới, ${data.updatedShiftCount} ca sửa, ${data.removedStaffCount} lượt gỡ người, ${data.removedShiftCount} ca ${live ? 'hủy' : 'xóa'}.`,
        )
        onDone?.()
      } else {
        setPreview(data)
        setConfirmed(false)
      }
    } catch (error) {
      if (error instanceof ApiError && error.status === 409 && Array.isArray(error.problem?.errors)) {
        setPreview(error.problem)
      } else setFailure(problemOf(error))
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="flex min-w-0 flex-col gap-4 [&_button]:min-h-11">
      <p className="text-muted-foreground">
        File mẫu chỉ liệt kê nhân viên đủ điều kiện và điền sẵn ca của họ. Khi xác nhận import, người đang có ca nhưng
        không có trong file sẽ bị gỡ khỏi lịch. Mỗi ô ghi tên mẫu ca. Thêm * để chỉ người phụ trách ca và # để chỉ
        Bác sĩ trực ở lịch toàn viện. Nếu có hai ca cùng ngày, ghi chung một ô, ví dụ “Ca ngày; Ca đêm”.
        Để trống ô sẽ gỡ nhân viên khỏi ca ngày đó. Ca không còn ai thì
        {live ? ' bị hủy.' : ' bị xóa.'}
      </p>
      {live && (
        <p className="type-body-sm text-attention">
          Lịch đã công bố: phải ghi lý do; nhân viên bị đổi ca nhận thông báo. Người phụ trách (*) không bắt buộc.
        </p>
      )}
      <div>
        <Button variant="outline" disabled={busy} onClick={download}>
          Tải file mẫu
        </Button>
      </div>
      <Field>
        <FieldLabel htmlFor="shift-import-file">File Excel</FieldLabel>
        <FileInput
          id="shift-import-file"
          accept=".xlsx"
          disabled={busy}
          onChange={(e) => {
            setFile(e.target.files?.[0] ?? null)
            setPreview(null)
            setNotice('')
            setFailure(null)
          }}
        />
      </Field>
      <ProblemAlert problem={failure} />
      {notice && <p role="status">{notice}</p>}
      {preview && (
        <>
          <p role="status">
            {preview.rowCount} nhân viên · {preview.assignmentCount} lượt xếp ca · {preview.newShiftCount} ca mới,{' '}
            {preview.updatedShiftCount} ca sửa · {preview.removedStaffCount} lượt gỡ người ·{' '}
            {preview.removedShiftCount} ca {live ? 'hủy' : 'xóa'} ·{' '}
            {preview.errors.length ? `${preview.errors.length} lỗi cần sửa` : 'Không có lỗi'}
          </p>
          {preview.errors.length > 0 && (
            <ul aria-label="Các lỗi cần sửa" className="ml-5 list-disc text-attention">
              {preview.errors.map((error, index) => (
                <li key={index}>
                  Dòng {error.rowNumber} · cột {error.column}: {error.reason}
                </li>
              ))}
            </ul>
          )}
          {preview.canConfirm && (
            <WarningConfirmation
              warnings={warnings}
              confirmed={confirmed}
              onConfirm={setConfirmed}
              reason={reason}
              onReason={setReason}
              withReason={!live}
            />
          )}
          {preview.canConfirm && live && (
            <Field>
              <FieldLabel htmlFor="shift-import-reason">Lý do sửa lịch đã công bố *</FieldLabel>
              <Textarea
                id="shift-import-reason"
                maxLength={2000}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
            </Field>
          )}
        </>
      )}
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" disabled={!file || busy} onClick={() => send(false)}>
          {busy ? 'Đang xử lý…' : 'Xem trước'}
        </Button>
        <Button disabled={!preview?.canConfirm || needsReason || busy} onClick={() => send(true)}>
          Xác nhận nhập
        </Button>
      </div>
    </div>
  )
}

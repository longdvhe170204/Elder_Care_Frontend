import { useState } from 'react'
import {
  ApiError,
  getShiftSchedulesByIdImportTemplate,
  postShiftSchedulesByIdImportConfirm,
  postShiftSchedulesByIdImportPreview,
} from '@/api'
import { Button } from '@/components/ui/button'
import { Field, FieldLabel } from '@/components/ui/field'
import { ProblemAlert } from '@/common/ProblemAlert'
import { problemOf } from '@/common/problem'
import { formatDate } from '@/common/dateTime'
import { FileInput } from '@/common/FileInput'
import { WarningConfirmation } from './ShiftForm'

// Import lịch ca Nháp: tải mẫu của lịch, xem trước, xác nhận; còn lỗi thì hệ thống không lưu ca nào
export function ShiftImportPanel({ schedule, staff = [], onDone }) {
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
  const needsReason = warnings.length > 0 && (!confirmed || !reason.trim())
  async function download() {
    setBusy(true)
    setFailure(null)
    try {
      const { data } = await getShiftSchedulesByIdImportTemplate({ path: { id: schedule.id }, responseType: 'blob' })
      const url = URL.createObjectURL(data)
      const link = document.createElement('a')
      link.href = url
      link.download = `lich-ca-${schedule.month}.xlsx`
      link.click()
      URL.revokeObjectURL(url)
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
    if (confirm && warnings.length) {
      form.append('confirmWarnings', 'true')
      form.append('reason', reason.trim())
    }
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
          `Đã lưu ${data.assignmentCount} lượt xếp ca: ${data.newShiftCount} ca mới, ${data.updatedShiftCount} ca được thêm người.`,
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
        File mẫu có sẵn nhân viên đủ điều kiện xếp ca và các ca đang có. Mỗi ô ghi tên mẫu ca; thêm * là người phụ trách
        ca, # là Bác sĩ trực. Import chỉ thêm: ca đã có được thêm người, không xóa ai.
      </p>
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
            {preview.updatedShiftCount} ca thêm người ·{' '}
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
            />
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

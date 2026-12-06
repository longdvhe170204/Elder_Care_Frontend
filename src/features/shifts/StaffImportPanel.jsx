import { useState } from 'react'
import { ApiError, getStaffImportTemplate, postStaffImportPreview, postStaffImportConfirm } from '@/api'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Field, FieldLabel } from '@/components/ui/field'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { ProblemDialog } from '@/common/ProblemDialog'
import { ResultDialog } from '@/common/ResultDialog'
import { problemOf } from '@/common/problem'
import { formatDate } from '@/common/dateTime'
import { FileInput } from '@/common/FileInput'
import { KeyRound } from 'lucide-react'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { useSmsChannel } from './staffPositions'
const COLUMNS = [
  ['fullName', 'Họ tên'],
  ['position', 'Chức danh'],
  ['phoneNumber', 'Số điện thoại'],
  ['startDate', 'Ngày bắt đầu làm việc'],
  ['specialty', 'Chuyên môn'],
  ['email', 'Email'],
  ['department', 'Bộ phận'],
]
// Q-473: danh sách mật khẩu tạm tạo ở trình duyệt từ phản hồi xác nhận; hệ thống không lưu (BOM để Excel đọc đúng tiếng Việt)
function passwordFile(accounts, withSms) {
  const cell = (v) => (/[",\n]/.test(String(v)) ? `"${String(v).replaceAll('"', '""')}"` : String(v))
  const lines = [
    ['Dòng', 'Họ tên', 'Tên đăng nhập', 'Mật khẩu tạm', ...(withSms ? ['Tin nhắn'] : [])],
    ...accounts.map((a) => [
      a.rowNumber,
      a.fullName,
      a.username,
      a.temporaryPassword,
      ...(withSms ? [a.smsSent ? 'Đã gửi' : 'Chưa gửi được'] : []),
    ]),
  ]
  return new Blob(['﻿' + lines.map((l) => l.map(cell).join(',')).join('\r\n')], {
    type: 'text/csv;charset=utf-8',
  })
}
export function StaffImportPanel({ onDone }) {
  const [file, setFile] = useState(null),
    [preview, setPreview] = useState(null),
    [failure, setFailure] = useState(null),
    [notice, setNotice] = useState(''),
    [accounts, setAccounts] = useState([]),
    [busy, setBusy] = useState(false),
    // Q-474: gửi tài khoản qua tin nhắn cho cả lô (bật sẵn) khi kênh tin nhắn đã cấu hình
    [sendSms, setSendSms] = useState(true),
    [smsRequested, setSmsRequested] = useState(false)
  const smsAvailable = useSmsChannel()
  function savePasswords() {
    const url = URL.createObjectURL(passwordFile(accounts, smsRequested))
    const link = document.createElement('a')
    link.href = url
    link.download = 'mat-khau-tam.csv'
    link.click()
    URL.revokeObjectURL(url)
  }
  async function download() {
    setBusy(true)
    try {
      const { data } = await getStaffImportTemplate({ responseType: 'blob' })
      const url = URL.createObjectURL(data)
      const link = document.createElement('a')
      link.href = url
      link.download = 'staff-template.xlsx'
      link.click()
      URL.revokeObjectURL(url)
    } catch (error) {
      setFailure(problemOf(error))
    } finally {
      setBusy(false)
    }
  }
  async function send(confirm) {
    if (!file) return
    setBusy(true)
    setFailure(null)
    setNotice('')
    setAccounts([])
    const form = new FormData()
    form.append('file', file)
    const requested = confirm && smsAvailable && sendSms
    if (confirm) form.append('sendSms', String(requested))
    try {
      const { data } = await (confirm ? postStaffImportConfirm : postStaffImportPreview)({
        body: form,
        ...(confirm && { headers: { 'Idempotency-Key': crypto.randomUUID() } }),
      })
      if (confirm) {
        setPreview(null)
        const created = data.accounts ?? []
        setAccounts(created)
        setSmsRequested(requested)
        setNotice(
          `Đã tạo ${data.createdProfileCount} hồ sơ nhân viên${created.length ? `, ${created.length} tài khoản` : ''}.`,
        )
        onDone?.()
      } else setPreview(data)
    } catch (error) {
      if (error instanceof ApiError && error.status === 409 && Array.isArray(error.problem?.errors)) {
        setPreview(error.problem)
      } else setFailure(problemOf(error))
    } finally {
      setBusy(false)
    }
  }
  return (
    <section className="flex min-w-0 flex-col gap-4 rounded-2xl border bg-card p-4 md:p-5 [&_button]:min-h-11 [&_input]:min-h-11">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="type-title">Import hồ sơ nhân viên</h2>
        <Button variant="outline" disabled={busy} onClick={download}>
          Tải file mẫu
        </Button>
      </div>
      <p className="text-muted-foreground">
        Dùng file .xlsx đúng mẫu, tối đa 5 MB. Bốn cột đầu bắt buộc. Chức danh dùng hệ thống được tạo luôn tài khoản,
        tên đăng nhập là số điện thoại, cần ghi bộ phận (trừ Quản lý viện). Xem trước để kiểm tra; hệ thống kiểm lại
        toàn bộ file khi xác nhận.
      </p>
      <Field>
        <FieldLabel htmlFor="staff-import-file">File Excel</FieldLabel>
        <FileInput
          id="staff-import-file"
          accept=".xlsx"
          disabled={busy}
          onChange={(e) => {
            setFile(e.target.files?.[0] ?? null)
            setPreview(null)
            setNotice('')
            setAccounts([])
            setFailure(null)
          }}
        />
      </Field>
      <ProblemDialog problem={failure} />
      <ResultDialog open={!!notice} onClose={() => setNotice('')}>
        {notice}
      </ResultDialog>
      {accounts.length > 0 && (
        <div className="flex flex-col gap-3">
          <Alert variant="attention">
            <KeyRound aria-hidden="true" />
            <AlertTitle>Mật khẩu tạm của {accounts.length} tài khoản vừa tạo</AlertTitle>
            <AlertDescription>
              Chỉ hiện một lần: tải danh sách hoặc ghi lại trước khi rời màn hay chọn file khác.{' '}
              {smsRequested
                ? 'Tài khoản đã gửi tin nhắn ghi ở cột Tin nhắn; tài khoản chưa gửi được thì giao trực tiếp.'
                : 'Giao trực tiếp cho từng người.'}{' '}
              Người dùng phải đổi mật khẩu khi đăng nhập.
            </AlertDescription>
          </Alert>
          <div>
            <Button variant="outline" onClick={savePasswords}>
              Tải danh sách mật khẩu tạm
            </Button>
          </div>
          <Table aria-label="Mật khẩu tạm của tài khoản vừa tạo">
            <TableHeader>
              <TableRow>
                <TableHead>Dòng</TableHead>
                <TableHead>Họ tên</TableHead>
                <TableHead>Tên đăng nhập</TableHead>
                <TableHead>Mật khẩu tạm</TableHead>
                {smsRequested && <TableHead>Tin nhắn</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {accounts.map((a) => (
                <TableRow key={a.staffId}>
                  <TableCell>{a.rowNumber}</TableCell>
                  <TableCell>{a.fullName}</TableCell>
                  <TableCell>{a.username}</TableCell>
                  <TableCell className="tabular-nums select-all">{a.temporaryPassword}</TableCell>
                  {smsRequested && (
                    <TableCell className={a.smsSent ? '' : 'text-attention'}>
                      {a.smsSent ? 'Đã gửi' : 'Chưa gửi được'}
                    </TableCell>
                  )}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
      {smsAvailable && preview?.canConfirm && (
        <Field orientation="horizontal">
          <Checkbox
            id="staff-import-sms"
            checked={sendSms}
            onCheckedChange={(checked) => setSendSms(checked === true)}
          />
          <FieldLabel htmlFor="staff-import-sms">Gửi tài khoản qua tin nhắn</FieldLabel>
        </Field>
      )}
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" disabled={!file || busy} onClick={() => send(false)}>
          {busy ? 'Đang xử lý…' : 'Xem trước'}
        </Button>
        <Button disabled={!preview?.canConfirm || busy} onClick={() => send(true)}>
          Xác nhận nhập
        </Button>
      </div>
      {preview && (
        <>
          <p role="status">
            {preview.rowCount} dòng · {preview.errors.length ? `${preview.errors.length} lỗi cần sửa` : 'Không có lỗi'}
          </p>
          {preview.errors.length > 0 && (
            <ul aria-label="Các lỗi cần sửa" className="ml-5 list-disc text-attention">
              {preview.errors.map((error, index) => (
                <li key={index}>
                  Dòng {error.rowNumber} · {COLUMNS.find(([key]) => key === error.column)?.[1] ?? error.column}:{' '}
                  {error.reason}
                </li>
              ))}
            </ul>
          )}
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Dòng</TableHead>
                {COLUMNS.map(([key, label]) => (
                  <TableHead key={key}>{label}</TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {preview.rows.map((row) => (
                <TableRow key={row.rowNumber}>
                  <TableCell>{row.rowNumber}</TableCell>
                  {COLUMNS.map(([key, label]) => {
                    const errors = preview.errors.filter((e) => e.rowNumber === row.rowNumber && e.column === key)
                    return (
                      <TableCell
                        key={key}
                        aria-invalid={errors.length ? true : undefined}
                        className={errors.length ? 'bg-attention/10' : ''}
                      >
                        <span>{key === 'startDate' ? formatDate(row[key]) : row[key] || '—'}</span>
                        {errors.map((e, n) => (
                          <p
                            key={n}
                            className="mt-1 max-w-56 whitespace-normal text-attention"
                            aria-label={`Lỗi dòng ${row.rowNumber}, ${label}`}
                          >
                            {e.reason}
                            {e.duplicateRowNumber ? ` (dòng ${e.duplicateRowNumber})` : ''}
                          </p>
                        ))}
                      </TableCell>
                    )
                  })}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </>
      )}
    </section>
  )
}

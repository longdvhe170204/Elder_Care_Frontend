import { useEffect, useState } from 'react'
import {
  getResidentsByResidentIdBalance,
  postResidentsByResidentIdBankTransferPayments,
  postResidentsByResidentIdCashPayments,
} from '@/api'
import { Button } from '@/components/ui/button'
import { Field, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Sheet, SheetDescription, SheetTitle } from '@/components/ui/sheet'
import { Textarea } from '@/components/ui/textarea'
import { ChevronDown } from 'lucide-react'
import { cn } from 'cn'
import { DateField } from '@/common/DateField'
import { DiscardChangesDialog } from '@/common/DiscardChangesDialog'
import { FileInput } from '@/common/FileInput'
import { MoneyInput } from '@/common/MoneyInput'
import { PopupContent } from '@/common/PopupContent'
import { ProblemAlert } from '@/common/ProblemAlert'
import { displayDate, isoDate, todayIso } from '@/common/dateText'
import { uploadFile } from '@/common/files'
import { problemOf } from '@/common/problem'
import { Choices } from '@/features/admissions/FormParts'
import { TimeField } from '@/common/TimeField'

// Ghi nhận tiền nộp dùng chung (Q-484, chủ dự án chốt 2026-12-01): một form cho tiền ban đầu (mở từ bước "Thu tiền ban đầu"
// của Hồ sơ tiếp nhận, mode "initial") và tiền hằng tháng (mở từ màn Số dư, mode "regular"). Đầu khung là số cần thu: cọc
// còn thiếu (khoản cọc của hợp đồng Hiệu lực trừ sổ cọc), rồi ứng trước tháng đầu còn thiếu (initial, ứng trước trừ số
// dư; cả hai lấy ở sổ số dư depositRequired, advanceRequired vì Kế toán không xem hợp đồng, Q-485) hoặc số còn nợ
// (regular, số dư âm; từ Q-499 là phần thiếu so với chi phí chưa chốt: chi phí chưa chốt − số dư, nhỏ nhất 0). Một ô "Số tiền nhận" điền sẵn tổng cần thu, sửa được; hệ thống lấp đủ cọc còn thiếu trước, phần còn lại vào số dư; dòng phụ ghi cách chia. Tiền mặt và chuyển khoản đều một lệnh (lines); chuyển
// khoản nộp bill, không còn mã giao dịch ngân hàng (Q-483). Cách nộp không chọn sẵn (Q-307); người nộp điền sẵn người đại
// diện; ngày không sau hôm nay.
const FORM_ID = 'payment-sheet-form'
const METHODS = [
  ['transfer', 'Chuyển khoản'],
  ['cash', 'Tiền mặt'],
]
const TIME_PATTERN = /^([01]?\d|2[0-3]):([0-5]\d)$/
const money = (value) => `${Number(value ?? 0).toLocaleString('vi-VN')} đ`
const nowTime = () =>
  new Date().toLocaleTimeString('en-GB', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit' })

function Required() {
  return (
    <span aria-hidden="true" className="text-destructive">
      *
    </span>
  )
}

function Folded({ id, label, open, onToggle, children }) {
  return (
    <div className="flex flex-col gap-2">
      <Button
        type="button"
        variant="ghost"
        className="h-auto justify-start gap-1 self-start px-0 type-label hover:bg-transparent"
        aria-expanded={open}
        aria-controls={id}
        onClick={onToggle}
      >
        {label}
        <ChevronDown aria-hidden="true" className={cn('size-4 transition-transform', open && 'rotate-180')} />
      </Button>
      {open && <div id={id}>{children}</div>}
    </div>
  )
}

export function PaymentSheet({ mode = 'regular', residentId, residentName, residentCode, onClose, onDone }) {
  const [balance, setBalance] = useState(undefined)
  const [loadFailure, setLoadFailure] = useState(null)
  const [method, setMethod] = useState('')
  const [amountInput, setAmountInput] = useState(null)
  const [bill, setBill] = useState(null)
  const [dateText, setDateText] = useState(displayDate(todayIso()))
  const [timeText, setTimeText] = useState(nowTime)
  const [payerInput, setPayerInput] = useState(null)
  const [note, setNote] = useState('')
  const [noteOpen, setNoteOpen] = useState(false)
  const [submitted, setSubmitted] = useState(false)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState(null)
  const [confirmClose, setConfirmClose] = useState(false)

  useEffect(() => {
    let active = true
    getResidentsByResidentIdBalance({ path: { residentId } })
      .then(({ data }) => active && setBalance(data))
      .catch((e) => {
        if (!active) return
        setBalance(null)
        setLoadFailure(problemOf(e))
      })
    return () => {
      active = false
    }
  }, [residentId])

  const ready = !!balance
  const current = balance?.balance ?? 0
  const requiredDeposit = balance?.depositRequired ?? 0
  const depositMissing = Math.max(requiredDeposit - (balance?.depositBalance ?? 0), 0)
  const advanceMissing = mode === 'initial' ? Math.max((balance?.advanceRequired ?? 0) - current, 0) : 0
  const debt = mode === 'regular' ? Math.max(-current, 0) : 0
  // Q-499: từ màn Số dư điền sẵn phần thiếu so với chi phí chưa chốt (cùng cách tính Còn nợ của BR-M11-13), gồm cả số còn nợ
  const unfinalized = mode === 'regular' ? (balance?.unfinalizedTotal ?? 0) : 0
  const shortfall = mode === 'regular' ? Math.max(unfinalized - current, 0) : 0
  const due = depositMissing + advanceMissing + shortfall
  const amount = amountInput ?? (due ? String(due) : '')
  const received = Number(amount || 0)
  const toDeposit = Math.min(received, depositMissing)
  const toBalance = received - toDeposit
  const payer = payerInput ?? balance?.representative?.fullName ?? ''
  const today = todayIso()
  const date = isoDate(dateText)
  const time = TIME_PATTERN.exec(timeText.trim())
  const hhmm = time ? `${time[1].padStart(2, '0')}:${time[2]}` : null
  const errors = {
    method: !method && 'Chọn cách nộp',
    amount: !(received > 0) && 'Nhập số tiền lớn hơn 0',
    bill: method === 'transfer' && !bill && 'Chọn ảnh chụp hoặc bản scan bill chuyển khoản',
    date: !dateText.trim()
      ? 'Nhập ngày'
      : !date
        ? 'Nhập ngày có thật, dạng DD/MM/YYYY'
        : date > today && 'Ngày không sau hôm nay',
    time:
      method === 'cash' &&
      (!timeText.trim()
        ? 'Nhập giờ thu'
        : !time
          ? 'Nhập giờ dạng 24 giờ, HH:MM'
          : date === today && hhmm > nowTime() && 'Giờ không sau lúc này'),
    payer: method === 'cash' && !payer.trim() && 'Nhập người nộp',
  }
  const shown = (key) => (submitted ? errors[key] || null : null)
  const dirty = !!method || amountInput !== null || payerInput !== null || !!bill || !!note.trim()

  function requestClose() {
    if (busy) return
    if (dirty) setConfirmClose(true)
    else onClose()
  }

  async function send() {
    setBusy(true)
    setFailure(null)
    const lines = [
      ...(toDeposit > 0 ? [{ ledger: 'DEPOSIT', amount: toDeposit }] : []),
      ...(toBalance > 0 ? [{ ledger: 'BALANCE', amount: toBalance }] : []),
    ]
    const headers = { 'Idempotency-Key': crypto.randomUUID() }
    try {
      const { data } =
        method === 'transfer'
          ? await postResidentsByResidentIdBankTransferPayments({
              path: { residentId },
              headers,
              body: {
                lines,
                receivedOn: date,
                billFileId: await uploadFile(bill),
                payerName: payer.trim() || undefined,
                note: note.trim() || undefined,
              },
            })
          : await postResidentsByResidentIdCashPayments({
              path: { residentId },
              headers,
              body: {
                lines,
                payerName: payer.trim(),
                receivedAt: `${date}T${hhmm}:00+07:00`,
                note: note.trim() || undefined,
              },
            })
      onDone(`Đã ghi nhận ${money(received)}`, data)
    } catch (e) {
      setFailure(problemOf(e))
    } finally {
      setBusy(false)
    }
  }

  function submit(event) {
    event.preventDefault()
    setSubmitted(true)
    if (Object.values(errors).some(Boolean) || !ready) return
    send()
  }

  const dateField = (label) => (
    <Field data-invalid={!!shown('date') || undefined}>
      <FieldLabel htmlFor="payment-date">
        {label}
        <Required />
      </FieldLabel>
      <DateField
        id="payment-date"
        value={dateText}
        onChange={setDateText}
        max={today}
        invalid={!!shown('date')}
        aria-required="true"
      />
      {shown('date') && <FieldError>{shown('date')}</FieldError>}
    </Field>
  )

  const title = mode === 'initial' ? 'Thu tiền ban đầu' : 'Ghi nhận tiền nộp'
  const dueRows = [
    depositMissing > 0 && ['Tiền cọc còn thiếu', depositMissing],
    mode === 'initial' && ['Ứng trước tháng đầu còn thiếu', advanceMissing],
    mode === 'regular' && ['Số dư hiện tại', current],
    mode === 'regular' && debt > 0 && ['Còn nợ', debt],
    mode === 'regular' && unfinalized > 0 && ['Chi phí chưa chốt', unfinalized],
  ].filter(Boolean)

  return (
    <Sheet open onOpenChange={(next) => !next && requestClose()}>
      <PopupContent size="lg" className="gap-0 overflow-hidden p-0">
        <div className="flex h-full min-h-0 flex-col">
          <div className="flex shrink-0 flex-col gap-1 border-b px-6 pt-6 pb-4 pr-12">
            <SheetTitle className="type-title">{title}</SheetTitle>
            <SheetDescription>{[residentName, residentCode].filter(Boolean).join(' · ')}</SheetDescription>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-6 py-6">
            {!ready && !loadFailure && (
              <p className="type-body-sm text-muted-foreground" aria-busy="true">
                Đang tải…
              </p>
            )}
            {loadFailure && <ProblemAlert problem={loadFailure} />}
            {ready && (
              <form id={FORM_ID} onSubmit={submit} noValidate aria-busy={busy || undefined} aria-label={title}>
                {/* Trái: số cần thu; phải: thông tin khoản nộp (DESIGN.md 7.2 popup-two-pane) */}
                <div className="grid items-start gap-6 md:grid-cols-[280px_minmax(0,1fr)]">
                  <dl className="flex flex-col gap-1 rounded-xl bg-muted/50 p-4" aria-label="Số cần thu">
                    {dueRows.map(([label, value]) => (
                      <div key={label} className="type-body-sm flex justify-between gap-4 tabular-nums">
                        <dt>{label}</dt>
                        <dd>{money(value)}</dd>
                      </div>
                    ))}
                    <div className="type-body flex justify-between gap-4 border-t pt-2 font-medium tabular-nums">
                      <dt>Tổng cần thu</dt>
                      <dd>{money(due)}</dd>
                    </div>
                  </dl>
                  <FieldGroup className="grid items-start gap-4 sm:grid-cols-2">
                    <Choices
                      label="Cách nộp"
                      required
                      options={METHODS}
                      value={method}
                      onChange={(next) => {
                        setMethod(next)
                        setFailure(null)
                      }}
                      error={shown('method')}
                    />
                    {method === 'transfer' && balance.paymentCode && (
                      <p className="type-body-sm rounded-lg bg-muted/50 px-3 py-2">
                        Nội dung chuyển khoản phải có mã{' '}
                        <span className="font-medium tabular-nums">{balance.paymentCode}</span>
                      </p>
                    )}
                    <Field data-invalid={!!shown('amount') || undefined}>
                      <FieldLabel htmlFor="payment-amount">
                        Số tiền nhận
                        <Required />
                      </FieldLabel>
                      <MoneyInput
                        id="payment-amount"
                        value={amount}
                        onChange={setAmountInput}
                        aria-required="true"
                        aria-invalid={!!shown('amount') || undefined}
                      />
                      {received > 0 && (
                        <span className="type-caption text-muted-foreground tabular-nums">
                          {[
                            toDeposit > 0 && `Vào sổ cọc ${money(toDeposit)}`,
                            toBalance > 0 && `Vào số dư ${money(toBalance)}`,
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </span>
                      )}
                      {shown('amount') && <FieldError>{shown('amount')}</FieldError>}
                    </Field>
                    {received > 0 && received < due && (
                      <p className="type-body-sm rounded-lg border border-warning-foreground/40 bg-warning px-3 py-2 text-warning-foreground">
                        {`Còn thiếu ${money(due - received)} so với tổng cần thu`}
                      </p>
                    )}
                    {method === 'transfer' && (
                      <div className="contents">
                        <Field data-invalid={!!shown('bill') || undefined}>
                          <FieldLabel htmlFor="payment-bill">
                            Bill chuyển khoản
                            <Required />
                          </FieldLabel>
                          <FileInput
                            id="payment-bill"
                            accept="application/pdf,image/*"
                            aria-invalid={!!shown('bill') || undefined}
                            onChange={(e) => setBill(e.target.files?.[0] ?? null)}
                          />
                          {shown('bill') && <FieldError>{shown('bill')}</FieldError>}
                        </Field>
                        {dateField('Ngày nhận')}
                      </div>
                    )}
                    {method === 'cash' && (
                      <div className="contents">
                        {dateField('Ngày thu')}
                        <Field data-invalid={!!shown('time') || undefined}>
                          <FieldLabel htmlFor="payment-time">
                            Giờ
                            <Required />
                          </FieldLabel>
                          <TimeField
                            id="payment-time"
                            value={timeText}
                            onChange={setTimeText}
                            aria-required="true"
                            invalid={!!shown('time')}
                          />
                          {shown('time') && <FieldError>{shown('time')}</FieldError>}
                        </Field>
                      </div>
                    )}
                    <Field data-invalid={!!shown('payer') || undefined}>
                      <FieldLabel htmlFor="payment-payer">
                        Người nộp
                        {method === 'cash' && <Required />}
                      </FieldLabel>
                      <Input
                        id="payment-payer"
                        className="h-11"
                        value={payer}
                        onChange={(e) => setPayerInput(e.target.value)}
                        aria-required={method === 'cash' || undefined}
                        aria-invalid={!!shown('payer') || undefined}
                      />
                      {shown('payer') && <FieldError>{shown('payer')}</FieldError>}
                    </Field>
                    <Folded id="payment-note" label="Ghi chú" open={noteOpen} onToggle={() => setNoteOpen((v) => !v)}>
                      <Textarea aria-label="Ghi chú" rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
                    </Folded>
                  </FieldGroup>
                </div>
              </form>
            )}
            {failure && (
              <div className="mt-4">
                <ProblemAlert problem={failure} />
              </div>
            )}
          </div>
          <div className="flex shrink-0 flex-wrap justify-end gap-3 border-t px-6 py-4">
            <Button type="button" variant="outline" className="h-11" disabled={busy} onClick={requestClose}>
              Hủy
            </Button>
            <Button type="submit" form={FORM_ID} className="h-11" disabled={busy || !ready}>
              {busy ? 'Đang lưu…' : 'Ghi nhận tiền'}
            </Button>
          </div>
        </div>
      </PopupContent>
      <DiscardChangesDialog
        open={confirmClose}
        onKeep={() => setConfirmClose(false)}
        onDiscard={() => {
          setConfirmClose(false)
          onClose()
        }}
      />
    </Sheet>
  )
}

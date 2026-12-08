import { useEffect, useState } from 'react'
import { AlertCircle, Clock } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Textarea } from '@/components/ui/textarea'
import { AllergyNote } from '@/common/CareNotes'
import { ProblemAlert } from '@/common/ProblemAlert'
import { ResidentAvatar } from '@/common/ResidentAvatar'
import { problemOf } from '@/common/problem'
import { cn } from '@/lib/utils'
import { hhmm } from './doseRoundView'
import { isNumber, measurementLabel, measurementUnit } from './measurements'
import { getPrnDoctors } from '@/api/api006'
import { doctorAgreementNeed } from './prnView'

const AGREEMENT_TEXT = {
  ORDER_REQUIRES: 'Đơn yêu cầu Bác sĩ đồng ý trước mỗi lần dùng.',
  CONDITION_NOT_MET: 'Chỉ số không đạt điều kiện dùng gia đình đã ghi. Vẫn dùng được nếu Bác sĩ đồng ý.',
  BOTH: 'Đơn yêu cầu Bác sĩ đồng ý, và chỉ số không đạt điều kiện dùng gia đình đã ghi.',
}

// Khung và khối thao tác dùng chung cho thuốc khi cần (PRN) giữa PrnPanel và thẻ đơn PRN trong PrescriptionPanel
// (BR-M07-04, FR-024, FR-025).

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/


export function PrnForm({ order, now, onSave }) {
  const [time, setTime] = useState(now)
  const [reason, setReason] = useState('')
  const [reaction, setReaction] = useState('')
  // Q-504: chỉ số đơn yêu cầu đo trước khi dùng (BR-M07-26)
  const [measure, setMeasure] = useState({})
  const missingMeasure = (order.measurements ?? []).filter((code) => !isNumber(measure[code]))
  // Q-504: Bác sĩ đồng ý (có mặt hoặc qua điện thoại); hệ thống báo Bác sĩ xác nhận lại sau
  const need = doctorAgreementNeed(order, measure)
  const [doctorId, setDoctorId] = useState('')
  const [doctors, setDoctors] = useState([])
  useEffect(() => {
    let live = true
    getPrnDoctors({})
      .then(({ data }) => live && setDoctors(data ?? []))
      .catch(() => live && setDoctors([]))
    return () => {
      live = false
    }
  }, [])
  const [submitted, setSubmitted] = useState(false)
  const [problem, setProblem] = useState(null)
  const [earliest, setEarliest] = useState(null)
  const [saving, setSaving] = useState(false)
  // Một khóa cho mỗi lần mở khung: gửi lại sau lỗi mạng không ghi hai lần
  const [key] = useState(() => crypto.randomUUID())
  const timeInvalid = !HHMM.test(time) || time > now
  const r = order.resident

  async function submit(event) {
    event.preventDefault()
    setSubmitted(true)
    if (timeInvalid || !reason.trim() || missingMeasure.length > 0 || (need && !doctorId)) return
    setSaving(true)
    setProblem(null)
    setEarliest(null)
    try {
      await onSave(order, { time, reason, reaction, measure, agreedDoctorId: need ? doctorId : '', key })
    } catch (error) {
      setProblem(problemOf(error))
      setEarliest(error?.problem?.earliestAllowedAt ? hhmm(error.problem.earliestAllowedAt) : null)
      setSaving(false)
    }
  }

  return (
    <form onSubmit={submit} noValidate className="flex min-h-0 flex-1 flex-col">
      <SheetHeader className="gap-3 pt-6">
        <div className="flex items-center gap-3">
          <ResidentAvatar name={r.name} code={r.code} initials={r.initials} className="size-14 text-sm font-bold shadow-xs" />
          <div className="flex flex-col gap-0.5">
            <SheetTitle className="text-base font-bold text-slate-900 dark:text-slate-100">{r.name}</SheetTitle>
            <SheetDescription className="text-xs text-slate-500">
              {order.drug}, {order.dose}, {order.route}
            </SheetDescription>
          </div>
        </div>
        <AllergyNote allergies={r.allergies} />
      </SheetHeader>
      <div className="flex flex-col gap-4 px-4 pt-2">
        <ProblemAlert problem={problem}>
          {earliest && (
            <p className="text-xs font-medium">
              Sớm nhất được dùng lúc <span className="tabular-nums font-bold">{earliest}</span>. Cần thì báo bác sĩ.
            </p>
          )}
        </ProblemAlert>
        <Field data-invalid={(submitted && timeInvalid) || undefined}>
          <FieldLabel htmlFor="prn-time" className="text-xs font-semibold">Thời điểm dùng</FieldLabel>
          <Input
            id="prn-time"
            inputMode="numeric"
            value={time}
            onChange={(e) => setTime(e.target.value)}
            className="h-10 w-32 rounded-xl text-xs tabular-nums"
          />
          {submitted && timeInvalid && <FieldError>Nhập giờ dạng HH:mm, không sau {now}</FieldError>}
        </Field>
        <Field data-invalid={(submitted && !reason.trim()) || undefined}>
          <FieldLabel htmlFor="prn-reason" className="text-xs font-semibold">Lý do dùng</FieldLabel>
          {(order.reasonOptions ?? []).length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 pb-1">
            <span className="text-[11px] text-muted-foreground font-medium">Theo hướng dẫn của gia đình:</span>
            {order.reasonOptions.map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setReason(p)}
                className="rounded-full border border-slate-200 bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-700 hover:bg-slate-200 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                {p}
              </button>
            ))}
          </div>
          )}
          <Textarea
            id="prn-reason"
            rows={2}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            aria-invalid={(submitted && !reason.trim()) || undefined}
            className="rounded-xl text-xs"
            placeholder="Nhập lý do sử dụng thuốc khi cần..."
          />
          {submitted && !reason.trim() && <FieldError>Nhập lý do dùng thuốc khi cần</FieldError>}
        </Field>
        {(order.measurements ?? []).length > 0 && (
          <Field data-invalid={(submitted && missingMeasure.length > 0) || undefined}>
            <FieldLabel className="text-xs font-semibold">Chỉ số đo trước khi dùng</FieldLabel>
            <div className="flex flex-col gap-2">
              {order.measurements.map((code) => (
                <div key={code} className="flex flex-wrap items-center gap-2">
                  <label htmlFor={`prn-measure-${code}`} className="min-w-28 text-xs">
                    {measurementLabel(code)}
                  </label>
                  <Input
                    id={`prn-measure-${code}`}
                    inputMode="decimal"
                    value={measure[code] ?? ''}
                    onChange={(e) => setMeasure((m) => ({ ...m, [code]: e.target.value }))}
                    className="h-10 w-28 rounded-xl text-xs tabular-nums"
                  />
                  <span className="text-[11px] text-muted-foreground">{measurementUnit(code)}</span>
                </div>
              ))}
            </div>
            {submitted && missingMeasure.length > 0 && (
              <FieldError>Nhập {missingMeasure.map(measurementLabel).join(', ')} trước khi dùng</FieldError>
            )}
          </Field>
        )}
        {need && (
          <Field data-invalid={(submitted && !doctorId) || undefined}>
            <div className="rounded-xl border border-amber-200 bg-amber-50/90 px-3 py-2 text-xs text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-200">
              {AGREEMENT_TEXT[need]}
            </div>
            <FieldLabel htmlFor="prn-doctor" className="text-xs font-semibold">Bác sĩ đồng ý cho dùng</FieldLabel>
            <select
              id="prn-doctor"
              value={doctorId}
              onChange={(e) => setDoctorId(e.target.value)}
              className="h-10 rounded-xl border bg-background px-3 text-xs"
            >
              <option value="">Chọn Bác sĩ</option>
              {doctors.map((d) => (
                <option key={d.accountId} value={d.accountId}>
                  {d.fullName}
                </option>
              ))}
            </select>
            <FieldDescription className="text-[11px]">
              Bác sĩ có mặt hoặc đồng ý qua điện thoại. Hệ thống báo Bác sĩ xác nhận lại; Bác sĩ không kê đơn.
            </FieldDescription>
            {submitted && !doctorId && <FieldError>Chọn Bác sĩ đã đồng ý cho dùng</FieldError>}
          </Field>
        )}
        <Field>
          <FieldLabel htmlFor="prn-reaction" className="text-xs font-semibold">Phản ứng sau dùng</FieldLabel>
          <Textarea
            id="prn-reaction"
            rows={2}
            value={reaction}
            onChange={(e) => setReaction(e.target.value)}
            className="rounded-xl text-xs"
            placeholder="Ghi nhận phản ứng hoặc tác dụng phụ nếu có..."
          />
          <FieldDescription className="text-[11px]">Không bắt buộc. Có ghi phản ứng thì hệ thống tạo cảnh báo cho người phụ trách.</FieldDescription>
        </Field>
      </div>
      <SheetFooter className="mt-auto border-t border-slate-100 p-4 dark:border-slate-800">
        <Button
          type="submit"
          className="h-10 w-full rounded-xl bg-[#24496f] hover:bg-[#193552] text-white font-semibold text-xs shadow-xs"
          disabled={saving}
        >
          Lưu lần dùng
        </Button>
      </SheetFooter>
    </form>
  )
}

// Ghi hiệu quả của một lần dùng (BR-M07-04): bắt buộc nội dung, mỗi lần dùng một lần ghi.
export function EffectForm({ order, use, onSave }) {
  const [text, setText] = useState('')
  const [submitted, setSubmitted] = useState(false)
  const [problem, setProblem] = useState(null)
  const [saving, setSaving] = useState(false)
  const [key] = useState(() => crypto.randomUUID())

  async function submit(event) {
    event.preventDefault()
    setSubmitted(true)
    if (!text.trim()) return
    setSaving(true)
    setProblem(null)
    try {
      await onSave(order, use, text, key)
    } catch (error) {
      setProblem(problemOf(error))
      setSaving(false)
    }
  }

  return (
    <form onSubmit={submit} noValidate className="flex min-h-0 flex-1 flex-col">
      <SheetHeader className="gap-3 pt-6">
        <SheetTitle className="text-base font-bold text-slate-900 dark:text-slate-100">Hiệu quả sau khi dùng</SheetTitle>
        <SheetDescription className="text-xs text-slate-500">
          {order.drug}, lần dùng lúc <span className="tabular-nums font-semibold">{use.time}</span>
        </SheetDescription>
      </SheetHeader>
      <div className="flex flex-col gap-4 px-4 pt-2">
        <ProblemAlert problem={problem} />
        <Field data-invalid={(submitted && !text.trim()) || undefined}>
          <FieldLabel htmlFor="prn-effect" className="text-xs font-semibold">Hiệu quả</FieldLabel>
          <Textarea
            id="prn-effect"
            rows={3}
            value={text}
            onChange={(e) => setText(e.target.value)}
            aria-invalid={(submitted && !text.trim()) || undefined}
            className="rounded-xl text-xs"
            placeholder="Mô tả hiệu quả (ví dụ: Hết đau sau 30 phút, hạ sốt...)"
          />
          {submitted && !text.trim() && <FieldError>Nhập hiệu quả sau khi dùng thuốc</FieldError>}
        </Field>
      </div>
      <SheetFooter className="mt-auto border-t border-slate-100 p-4 dark:border-slate-800">
        <Button
          type="submit"
          className="h-10 w-full rounded-xl bg-[#24496f] hover:bg-[#193552] text-white font-semibold text-xs shadow-xs"
          disabled={saving}
        >
          Lưu hiệu quả
        </Button>
      </SheetFooter>
    </form>
  )
}

export function PrnStatusSection({ order, canRecord, onRecord, onRecordEffect, compact = false }) {
  return (
    <div className="flex flex-col gap-2.5">
      {compact ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-slate-50/70 px-3 py-2 text-xs dark:border-slate-800 dark:bg-slate-800/40">
          <div className="flex flex-wrap items-center gap-2">
            {order.maxPer24h != null && (
              <span
                className={cn(
                  'inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-bold border tabular-nums',
                  order.usesIn24h >= order.maxPer24h
                    ? 'bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-950/40 dark:text-rose-200 dark:border-rose-800'
                    : order.usesIn24h === order.maxPer24h - 1
                      ? 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/40 dark:text-amber-200 dark:border-amber-800'
                      : 'bg-white text-slate-700 border-slate-200 dark:bg-slate-900 dark:text-slate-300 dark:border-slate-700',
                )}
              >
                Đã dùng {order.usesIn24h}/{order.maxPer24h} lần trong 24 giờ
              </span>
            )}
          </div>
          <span className="text-[11px] text-slate-600 dark:text-slate-400">
            Lần gần nhất: <strong className="tabular-nums text-slate-800 dark:text-slate-200">{order.lastUse ?? 'chưa có'}</strong>
          </span>
        </div>
      ) : (
        <div className="rounded-2xl border border-slate-100 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-800/40">
          <div className="grid grid-cols-3 divide-x divide-slate-200 text-center dark:divide-slate-700">
            <div className="px-1.5">
              <div className="text-[11px] font-medium text-slate-500">Cách ít nhất</div>
              <div className="mt-1 text-base font-bold text-slate-900 tabular-nums dark:text-slate-100">
                {order.minHours} <span className="text-xs font-normal text-slate-500">giờ</span>
              </div>
            </div>
            <div className="px-1.5">
              <div className="text-[11px] font-medium text-slate-500">Tối đa / 24 giờ</div>
              <div className="mt-1 text-base font-bold text-slate-900 tabular-nums dark:text-slate-100">
                {order.maxPer24h} <span className="text-xs font-normal text-slate-500">lần</span>
              </div>
            </div>
            <div className="px-1.5">
              <div className="text-[11px] font-medium text-slate-500">Đã dùng / 24 giờ</div>
              <div className="mt-1 text-base font-bold text-slate-900 tabular-nums dark:text-slate-100">
                {order.usesIn24h} <span className="text-xs font-normal text-slate-500">lần</span>
              </div>
            </div>
          </div>
          <div className="mt-2.5 border-t border-slate-200/80 pt-2 flex items-center justify-between text-xs dark:border-slate-700">
            <span className="text-slate-500 font-medium">Lần gần nhất:</span>
            <span className="font-semibold text-slate-800 tabular-nums dark:text-slate-200">
              {order.lastUse ?? 'chưa có'}
            </span>
          </div>
        </div>
      )}

      {!order.available && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50/90 p-3 text-xs text-rose-900 shadow-xs dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-200">
          <span className="font-bold">Hết thuốc dùng được</span>: không còn lô thuốc gia đình gửi Được sử dụng, còn hạn. Tiếp
          nhận thêm thuốc ở tab Thuốc gia đình gửi.
        </div>
      )}

      {order.available && !order.canAdministerNow && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50/90 p-3 text-xs text-amber-900 shadow-xs dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-200">
          <div className="flex items-center gap-1.5 font-bold text-amber-950 dark:text-amber-100">
            <Clock className="size-4 text-amber-700 shrink-0" />
            <span>Chưa được dùng tiếp</span>
            {order.earliest && (
              <span>
                : sớm nhất được dùng lúc <span className="tabular-nums font-bold underline">{order.earliest}</span>
              </span>
            )}
          </div>
          <p className="mt-1 text-[11px] text-amber-800/90 dark:text-amber-300">
            Không có thao tác vượt chặn; cần thì báo bác sĩ.
          </p>
        </div>
      )}

      {canRecord &&
        order.awaitingEffect.map((use) => (
          <div
            key={use.id}
            className="flex items-center justify-between gap-3 rounded-2xl border border-sky-200 bg-sky-50/90 p-3 text-xs text-sky-900 shadow-xs dark:border-sky-900/50 dark:bg-sky-950/40 dark:text-sky-200"
          >
            <div className="flex items-center gap-2">
              <AlertCircle className="size-4 text-sky-600 shrink-0" />
              <span>
                Lần dùng lúc <strong className="tabular-nums">{use.time}</strong> chưa ghi hiệu quả
              </span>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => onRecordEffect(order, use)}
              className="h-8 shrink-0 rounded-xl border-sky-300 bg-white px-3 text-xs font-bold text-sky-900 shadow-xs hover:bg-sky-50 dark:bg-slate-900 dark:border-sky-800 dark:text-sky-200"
            >
              Ghi hiệu quả
            </Button>
          </div>
        ))}

      {(order.recordedEffects ?? []).map((use) => (
        <div
          key={use.id}
          className="rounded-2xl border border-emerald-200 bg-emerald-50/80 p-3 text-xs text-emerald-900 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-200"
        >
          Hiệu quả lúc <strong className="tabular-nums">{use.time}</strong>: {use.effectiveness}
        </div>
      ))}

      {canRecord && order.canAdministerNow && order.available && (
        <Button
          size={compact ? 'sm' : undefined}
          className={cn(
            'rounded-xl bg-[#24496f] hover:bg-[#193552] text-white font-bold text-xs shadow-sm transition-all',
            compact ? 'h-9 w-fit px-4' : 'mt-auto h-10 w-full hover:shadow-md hover:-translate-y-0.5',
          )}
          onClick={() => onRecord(order)}
        >
          Ghi lần dùng
        </Button>
      )}
    </div>
  )
}

export function PrnActionSheets({ recording, effecting, now, onCloseRecord, onCloseEffect, onSaveRecord, onSaveEffect }) {
  return (
    <>
      <Sheet open={!!effecting} onOpenChange={(open) => !open && onCloseEffect()}>
        <SheetContent side="center" className="sm:max-w-lg">
          {effecting && <EffectForm key={effecting.use.id} order={effecting.order} use={effecting.use} onSave={onSaveEffect} />}
        </SheetContent>
      </Sheet>

      <Sheet open={!!recording} onOpenChange={(open) => !open && onCloseRecord()}>
        <SheetContent side="center" className="sm:max-w-lg">
          {recording && <PrnForm key={recording.id} order={recording} now={now} onSave={onSaveRecord} />}
        </SheetContent>
      </Sheet>
    </>
  )
}

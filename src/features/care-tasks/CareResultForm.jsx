import { useEffect, useId, useState } from 'react'
import { getResultValues } from '@/api'
import { getVitalSignCatalog } from '@/api/api007'
import { Button } from '@/components/ui/button'
import { FieldError } from '@/components/ui/field'
import { ProblemAlert } from '@/common/ProblemAlert'
import { problemOf } from '@/common/problem'
import { CareCheck, CareField } from './CareField'

const CODES = {
  EATING: { ATE_ALL: 'Ăn hết', MOST: 'Phần lớn', SOME: 'Một phần', NOT_EATEN: 'Không ăn', SKIPPED: 'Bỏ bữa' },
  MOVEMENT: { INDEPENDENT: 'Tự thực hiện', ASSISTED: 'Cần hỗ trợ', UNABLE: 'Không thực hiện được' },
}
const CATALOG = { SLEEP: 'SLEEP_QUALITY', MOOD: 'MOOD', BEHAVIOR: 'BEHAVIOR' }
const NUMERIC = {
  ML: 'Lượng nước (ml)',
  ITEM_QUANTITY: 'Số lượng',
  MEASURED_VALUE: 'Giá trị đo',
  SLEEP: 'Thời gian ngủ (phút)',
}

// FR-038: chọn form bằng snapshot của công việc; danh mục hiện hành chỉ cung cấp lựa chọn mã.
export function CareResultForm({ type, vitalSignType, busy, failure, importance, windowFrom, serverClock, onSubmit }) {
  // Chỉ số nhiều thành phần (huyết áp) thì nhập từng thành phần, gửi jsonValue (api-005)
  const [indicator, setIndicator] = useState(null)
  const [components, setComponents] = useState({})
  const parts = indicator?.components?.length > 1 ? indicator.components : null
  const completionId = useId()
  const [completionTime, setCompletionTime] = useState('now')
  const [timeError, setTimeError] = useState(null)
  const [numeric, setNumeric] = useState('')
  const [code, setCode] = useState('')
  const [occurred, setOccurred] = useState('')
  const [description, setDescription] = useState('')
  const [note, setNote] = useState('')
  const [performedAt, setPerformedAt] = useState('')
  const [reason, setReason] = useState('')
  const [confirmed, setConfirmed] = useState(false)
  const [options, setOptions] = useState({})
  const [catalogError, setCatalogError] = useState(null)
  const [missing, setMissing] = useState(false)
  useEffect(() => {
    if (!CATALOG[type]) return
    let active = true
    getResultValues()
      .then(({ data }) => {
        if (active)
          setOptions(
            Object.fromEntries(
              data.filter((r) => r.status === 'ACTIVE' && r.type === CATALOG[type]).map((r) => [r.code, r.name]),
            ),
          )
      })
      .catch((error) => {
        if (active) setCatalogError(problemOf(error))
      })
    return () => {
      active = false
    }
  }, [type])
  useEffect(() => {
    if (type !== 'MEASURED_VALUE' || !vitalSignType) return
    let active = true
    getVitalSignCatalog()
      .then(({ data }) => {
        if (active) setIndicator(data.find((i) => i.code === vitalSignType) ?? null)
      })
      .catch((error) => {
        if (active) setCatalogError(problemOf(error))
      })
    return () => {
      active = false
    }
  }, [type, vitalSignType])
  if (
    !['EATING', 'ML', 'MEASURED_VALUE', 'MOVEMENT', 'SLEEP', 'MOOD', 'BEHAVIOR', 'ITEM_QUANTITY', 'PERFORMED'].includes(
      type,
    )
  )
    return <p>Loại công việc này không ghi kết quả tại checklist.</p>
  const needsCode =
    Boolean(CODES[type]) || ['SLEEP', 'MOOD'].includes(type) || (type === 'BEHAVIOR' && occurred === 'yes')
  const simple = type === 'PERFORMED'
  function submit(event) {
    event.preventDefault()
    if (busy) return
    if (simple && completionTime === 'earlier' && !performedAt) {
      setTimeError('Nhập thời điểm thực tế đã thực hiện.')
      return
    }
    const actualTime = performedAt && (!simple || completionTime === 'earlier') ? `${performedAt}:00+07:00` : null
    if (actualTime) {
      const actual = Date.parse(actualTime)
      if (!Number.isFinite(actual)) {
        setTimeError('Nhập thời điểm thực hiện hợp lệ.')
        return
      }
      if (actual < Date.parse(windowFrom)) {
        setTimeError('Nhập giờ từ đầu khung thực hiện.')
        return
      }
      // Mốc checklist do server trả, cộng thời gian trôi qua trên trình duyệt.
      const serverAt = Date.parse(serverClock?.loadedAt)
      const now = Number.isFinite(serverAt) ? serverAt + (performance.now() - serverClock.receivedAt) : Date.now()
      if (actual > now) {
        setTimeError('Thời điểm thực hiện không được ở tương lai.')
        return
      }
    }
    const filled = (v) => v !== undefined && v !== '' && Number.isFinite(Number(v))
    if (
      (parts && !parts.every((c) => filled(components[c.code]))) ||
      (!parts && NUMERIC[type] && !filled(numeric)) ||
      (needsCode && !code) ||
      (type === 'BEHAVIOR' && (!occurred || (occurred === 'yes' && !description.trim())))
    ) {
      setMissing(true)
      return
    }
    onSubmit({
      ...(!parts && NUMERIC[type] && { numericValue: Number(numeric) }),
      ...(parts && { jsonValue: Object.fromEntries(parts.map((c) => [c.code, Number(components[c.code])])) }),
      ...(needsCode && type !== 'BEHAVIOR' && { codeValue: code }),
      ...(type === 'BEHAVIOR' && {
        jsonValue: { occurred: occurred === 'yes', ...(occurred === 'yes' && { behaviorCode: code, description }) },
      }),
      ...(actualTime && { performedAt: actualTime }),
      ...(note && { note }),
      ...(reason && { reason }),
      ...(confirmed && { upperLimitConfirmed: true }),
    })
  }
  return (
    <form
      onSubmit={submit}
      className="grid items-start gap-3 md:grid-cols-2 [&>button]:col-span-full [&>fieldset]:col-span-full [&>p]:col-span-full [&>[role=alert]]:col-span-full"
      noValidate
    >
      <ProblemAlert problem={catalogError} />
      {parts?.map((c) => (
        <CareField
          key={c.code}
          label={`${c.name} (${indicator.unit})`}
          type="number"
          value={components[c.code] ?? ''}
          onChange={(v) => setComponents((all) => ({ ...all, [c.code]: v }))}
          disabled={busy}
        />
      ))}
      {!parts && NUMERIC[type] && (
        <CareField
          label={NUMERIC[type]}
          type="number"
          value={numeric}
          onChange={(v) => {
            setNumeric(v)
            setConfirmed(false)
          }}
          disabled={busy}
        />
      )}
      {type === 'BEHAVIOR' && (
        <CareField
          label="Có hành vi bất thường"
          options={{ no: 'Không', yes: 'Có' }}
          value={occurred}
          onChange={setOccurred}
          disabled={busy}
        />
      )}
      {needsCode && (
        <CareField
          label={
            {
              EATING: 'Mức ăn',
              MOVEMENT: 'Khả năng vận động',
              SLEEP: 'Chất lượng ngủ',
              MOOD: 'Tâm trạng',
              BEHAVIOR: 'Loại hành vi',
            }[type]
          }
          options={CODES[type] ?? options}
          value={code}
          onChange={setCode}
          disabled={busy}
        />
      )}
      {type === 'BEHAVIOR' && occurred === 'yes' && (
        <CareField
          label="Mô tả hành vi"
          type="textarea"
          maxLength={2000}
          value={description}
          onChange={setDescription}
          disabled={busy}
        />
      )}
      {simple && (
        <fieldset disabled={busy} className="flex flex-col gap-2">
          <legend className="type-label">Thời điểm hoàn thành</legend>
          {[
            ['now', 'Vừa hoàn thành'],
            ['earlier', 'Đã hoàn thành trước đó'],
          ].map(([value, label]) => (
            <label key={value} className="flex min-h-11 items-center gap-3">
              <input
                type="radio"
                name={completionId}
                value={value}
                checked={completionTime === value}
                onChange={() => {
                  setCompletionTime(value)
                  setTimeError(null)
                }}
                className="size-5 accent-primary"
              />
              {label}
            </label>
          ))}
        </fieldset>
      )}
      {(!simple || completionTime === 'earlier') && (
        <div className="col-span-full">
          <CareField
            label="Thời điểm thực hiện"
            type="datetime-local"
            value={performedAt}
            required={simple}
            error={timeError}
            onChange={(value) => {
              setPerformedAt(value)
              setTimeError(null)
            }}
            disabled={busy}
          />
        </div>
      )}
      <p className="type-body-sm text-muted-foreground">
        {simple
          ? completionTime === 'now'
            ? 'Dùng giờ hệ thống khi bạn xác nhận hoàn thành.'
            : 'Nhập giờ Việt Nam đã thực hiện, không nhập thời điểm tương lai. Hệ thống lưu riêng thời điểm ghi nhận.'
          : 'Giờ Việt Nam. Để trống để dùng thời điểm gửi ghi nhận.'}
      </p>
      <CareField
        label="Ghi chú kết quả"
        type="textarea"
        compactTextarea
        maxLength={2000}
        value={note}
        onChange={setNote}
        disabled={busy}
      />
      {['IMPORTANT', 'MANDATORY'].includes(importance) && (
        <CareField
          label="Lý do hoàn thành trễ (nếu có)"
          type="textarea"
          compactTextarea
          maxLength={2000}
          value={reason}
          onChange={setReason}
          disabled={busy}
        />
      )}
      {failure?.errorCode === 'CONFIRMATION_REQUIRED' && (
        <CareCheck
          label="Xác nhận giá trị đã nhập vượt giới hạn hợp lý"
          checked={confirmed}
          onChange={setConfirmed}
          disabled={busy}
        />
      )}
      {missing && <FieldError>Nhập đầy đủ kết quả trước khi lưu.</FieldError>}
      <Button type="submit" size="lg" disabled={busy || Boolean(catalogError)}>
        {simple ? 'Xác nhận hoàn thành' : 'Lưu kết quả'}
      </Button>
    </form>
  )
}

import { useEffect, useRef, useState } from 'react'
import { getResidentsByResidentIdBalance, postCostsItemsManual } from '@/api'
import { formatMoney } from '@/features/balance/amounts'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { ProblemDialog } from '@/common/ProblemDialog'
import { problemOf } from '@/common/problem'
import { uploadFile } from '@/common/files'
import { FileInput } from '@/common/FileInput'
import { ResidentField } from './ResidentField'
import { useResidentDirectory } from './useResidentDirectory'
import { MoneyInput } from '@/common/MoneyInput'

// Ngày theo giờ Việt Nam (NFR-11), dạng yyyy-MM-dd cho ô ngày.
const todayIso = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' })

const empty = {
  residentId: '',
  description: '',
  incurredOn: '',
  quantity: '',
  unit: '',
  unitPrice: '',
  depositPercent: '',
  reason: '',
}

const fields = [
  ['description', 'Mô tả', { type: 'text', maxLength: 2000 }],
  ['incurredOn', 'Ngày phát sinh', { type: 'date' }],
  ['quantity', 'Số lượng', { type: 'number', min: 0.001, step: 0.001 }],
  ['unit', 'Đơn vị', { type: 'text', maxLength: 40 }],
]

/** FR-021, BR-M11-04: khoản nhập tay chỉ cho mục ngoài danh mục; lý do bắt buộc; Quản lý viện duyệt từng khoản. */
export function ManualCostForm({ today = todayIso(), onCreated = () => {} }) {
  const [values, setValues] = useState(empty)
  const residents = useResidentDirectory()
  const [evidence, setEvidence] = useState(null)
  const uploaded = useRef(new Map())
  const [failure, setFailure] = useState(null)
  const [pending, setPending] = useState(false)
  const [done, setDone] = useState(false)
  const busy = useRef(false)
  const nonce = useRef(null)
  // Q-472, FR-021b: phạt vi phạm hợp đồng theo % tiền cọc đang giữ (chỉ khi đang kết thúc lưu trú, backend kiểm)
  const [penalty, setPenalty] = useState(false)
  const [depositOf, setDepositOf] = useState(null)
  useEffect(() => {
    if (!penalty || !values.residentId) return
    let alive = true
    const residentId = values.residentId
    getResidentsByResidentIdBalance({ path: { residentId: Number(residentId) } })
      .then(({ data }) => alive && setDepositOf({ residentId, amount: data?.depositBalance ?? null }))
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [penalty, values.residentId])
  const deposit = penalty && depositOf?.residentId === values.residentId ? depositOf.amount : null
  const percent = Number(values.depositPercent)
  const penaltyAmount = deposit != null && percent > 0 ? Math.round((deposit * percent) / 100) : null
  function update(key, value) {
    setValues((v) => ({ ...v, [key]: value }))
    nonce.current = null
  }
  function choosePenalty(on) {
    setPenalty(on)
    if (on) update('quantity', '1')
  }
  async function submit(event) {
    event.preventDefault()
    if (busy.current || !values.reason.trim() || !values.description.trim()) return
    busy.current = true
    setPending(true)
    setFailure(null)
    nonce.current ??= crypto.randomUUID()
    try {
      if (evidence && !uploaded.current.has(evidence)) uploaded.current.set(evidence, await uploadFile(evidence))
      await postCostsItemsManual({
        headers: { 'Idempotency-Key': nonce.current },
        body: {
          residentId: Number(values.residentId),
          description: values.description.trim(),
          incurredOn: values.incurredOn,
          quantity: Number(values.quantity),
          unit: values.unit.trim(),
          ...(penalty ? { depositPercent: percent } : { unitPrice: Number(values.unitPrice) }),
          reason: values.reason.trim(),
          ...(evidence ? { fileIds: [uploaded.current.get(evidence)] } : {}),
        },
      })
      setDone(true)
      onCreated()
    } catch (error) {
      setFailure(problemOf(error))
    } finally {
      busy.current = false
      setPending(false)
    }
  }
  if (done)
    return (
      <p role="status" className="type-body-sm">
        Đã lập khoản nhập tay nháp. Khoản cần được kiểm tra và Quản lý viện duyệt từng khoản.
      </p>
    )
  return (
    <form onSubmit={submit} className="flex max-w-xl flex-col gap-3 type-body-sm">
      <p>
        Chỉ lập cho mục không có trong danh mục dịch vụ, vật phẩm của viện, kể cả mục đã ngừng hiệu lực. Mục có trong
        danh mục thì lập theo bản ghi nguồn hoặc đề nghị mua hộ.
      </p>
      <ResidentField
        label="Người cao tuổi"
        fallbackLabel="Mã người cao tuổi"
        residents={residents}
        required
        disabled={pending}
        value={values.residentId}
        onChange={(value) => update('residentId', value)}
      />
      {fields.map(([key, label, attributes]) => (
        <label key={key}>
          {label}
          <Input
            {...attributes}
            {...(key === 'incurredOn' ? { max: today } : {})}
            required
            disabled={pending || (penalty && key === 'quantity')}
            value={values[key]}
            onChange={(e) => update(key, e.target.value)}
          />
        </label>
      ))}
      <fieldset className="flex flex-wrap gap-4">
        <legend className="mb-1">Cách tính số tiền</legend>
        {[
          [false, 'Nhập đơn giá'],
          [true, 'Phạt theo % tiền cọc'],
        ].map(([on, label]) => (
          <label key={label} className="flex min-h-11 items-center gap-2">
            <input
              type="radio"
              name="manual-cost-pricing"
              checked={penalty === on}
              disabled={pending}
              onChange={() => choosePenalty(on)}
              className="size-4 accent-primary"
            />
            {label}
          </label>
        ))}
      </fieldset>
      {penalty ? (
        <>
          <label>
            Phần trăm tiền cọc (%)
            <Input
              type="number"
              min={0.01}
              max={100}
              step={0.01}
              required
              disabled={pending}
              value={values.depositPercent}
              onChange={(e) => update('depositPercent', e.target.value)}
            />
          </label>
          <p>
            {deposit != null
              ? `Tiền cọc đang giữ: ${formatMoney(deposit)}` +
                (penaltyAmount != null ? `. Số tiền phạt: ${formatMoney(penaltyAmount)}` : '')
              : 'Chưa đọc được tiền cọc đang giữ; hệ thống tính số tiền khi lập.'}{' '}
            Chỉ lập được khi người cao tuổi có hồ sơ kết thúc lưu trú hoặc danh sách việc sau qua đời đang mở.
          </p>
        </>
      ) : (
        <label>
          Đơn giá
          {/* Demo 2026-11-25: ô tiền dạng xxx.xxx.xxx đ */}
          <MoneyInput
            required
            disabled={pending}
            value={values.unitPrice}
            onChange={(value) => update('unitPrice', value)}
          />
        </label>
      )}
      <label>
        Lý do
        <Textarea
          required
          maxLength={2000}
          disabled={pending}
          value={values.reason}
          onChange={(e) => update('reason', e.target.value)}
        />
      </label>
      <label>
        Bằng chứng (nếu có)
        <FileInput
          disabled={pending}
          onChange={(e) => {
            setEvidence(e.target.files?.[0] ?? null)
            nonce.current = null
          }}
        />
      </label>
      {evidence && <p>Đã chọn: {evidence.name}</p>}
      <ProblemDialog problem={failure} />
      <Button type="submit" disabled={pending || !values.reason.trim() || !values.description.trim()}>
        Lập khoản nhập tay
      </Button>
    </form>
  )
}

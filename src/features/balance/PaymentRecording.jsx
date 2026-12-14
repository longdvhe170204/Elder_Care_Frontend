import { useEffect, useState } from 'react'
import { ApiError, getBalancesByPaymentCode, getResidentsById, getResidentsByResidentIdBalance } from '@/api'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { problemOf } from '@/common/problem'
import { DEPOSIT_STATUS, balanceText, formatMoney } from './amounts'
import { PaymentSheet } from './PaymentSheet'
import { allResidents } from '@/common/allResidents'

// Kế toán ghi nhận tiền nộp (017 T015; US2, US3; FR-005 → FR-007; BR-M11-12, 16; DBR-29): tìm hồ sơ theo mã nộp tiền đọc
// từ nội dung chuyển khoản, rồi mở popup "Ghi nhận tiền nộp" dùng chung với bước Thu tiền ban đầu của Hồ sơ tiếp nhận
// (Q-484): một ô số tiền điền sẵn số cần thu (cọc còn thiếu, số còn nợ), lấp cọc trước, còn lại vào số dư; chuyển khoản nộp
// bill (Q-483). Giao dịch Đã xác nhận ngay, không cấp số phiếu. Màn gắn vào trang Số dư, thu chi như một phần.

function Found({ found }) {
  const b = found.balance
  return (
    <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-2 lg:grid-cols-4">
      <div className="flex flex-col gap-0.5">
        <dt className="type-caption text-muted-foreground">Người cao tuổi</dt>
        <dd className="type-label">{found.fullName ?? `Mã hồ sơ ${b.residentId}`}</dd>
      </div>
      <div className="flex flex-col gap-0.5">
        <dt className="type-caption text-muted-foreground">Mã nộp tiền</dt>
        <dd className="tabular-nums">{b.paymentCode}</dd>
      </div>
      <div className="flex flex-col gap-0.5">
        <dt className="type-caption text-muted-foreground">Số dư, tiền cọc</dt>
        <dd className="tabular-nums">
          {balanceText(b.balance)}, cọc {formatMoney(b.depositBalance)}
        </dd>
      </div>
      <div className="flex flex-col gap-0.5">
        <dt className="type-caption text-muted-foreground">Đặt cọc</dt>
        <dd>{DEPOSIT_STATUS[b.depositStatus] ?? 'Chưa có hợp đồng Hiệu lực'}</dd>
      </div>
    </dl>
  )
}

// residentId: mở từ nơi đã biết hồ sơ thì nạp sẵn hồ sơ đó, không phải tìm theo mã nộp tiền (audit 2026-11-18)
const fold = (text) =>
  String(text ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()

export function PaymentRecording({ residentId: presetResidentId = null } = {}) {
  const [code, setCode] = useState('')
  const [found, setFound] = useState(null)
  const [searchError, setSearchError] = useState('')
  const [open, setOpen] = useState(false)
  const [notice, setNotice] = useState('')
  const [residents, setResidents] = useState([])
  const [nameQuery, setNameQuery] = useState('')

  useEffect(() => {
    let active = true
    allResidents()
      .then((items) => {
        if (active) setResidents(items)
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    if (presetResidentId == null) return
    let cancelled = false
    async function preload() {
      try {
        const { data } = await getResidentsByResidentIdBalance({ path: { residentId: presetResidentId } })
        let fullName = null
        try {
          fullName = (await getResidentsById({ path: { id: presetResidentId } })).data?.personalInfo?.fullName ?? null
        } catch {
          // Không đọc được hồ sơ thì chỉ hiện mã hồ sơ
        }
        if (!cancelled) setFound({ balance: data, fullName })
      } catch (error) {
        if (!cancelled) setSearchError(problemOf(error).title)
      }
    }
    preload()
    return () => {
      cancelled = true
    }
  }, [presetResidentId])

  async function search(event) {
    event.preventDefault()
    setSearchError('')
    setFound(null)
    setNotice('')
    if (!code.trim()) {
      setSearchError('Nhập mã nộp tiền trong nội dung chuyển khoản')
      return
    }
    try {
      const { data } = await getBalancesByPaymentCode({ query: { code: code.trim() } })
      let fullName = null
      try {
        fullName = (await getResidentsById({ path: { id: data.residentId } })).data?.personalInfo?.fullName ?? null
      } catch {
        // Không đọc được hồ sơ thì chỉ hiện mã hồ sơ
      }
      setFound({ balance: data, fullName })
    } catch (error) {
      setSearchError(
        error instanceof ApiError && error.status === 404
          ? 'Không tìm thấy hồ sơ với mã này. Kiểm tra lại mã trong nội dung chuyển khoản.'
          : problemOf(error).title,
      )
    }
  }

  async function selectResident(r) {
    setSearchError('')
    setFound(null)
    setNotice('')
    try {
      const { data } = await getResidentsByResidentIdBalance({ path: { residentId: r.id } })
      if (data.paymentCode) setCode(data.paymentCode)
      setFound({ balance: data, fullName: r.personalInfo?.fullName ?? null })
      setNameQuery('')
    } catch (error) {
      setSearchError(problemOf(error).title)
    }
  }

  const qName = fold(nameQuery.trim())
  const matchingResidents = qName
    ? residents
        .filter((r) => fold(r.personalInfo?.fullName).includes(qName) || fold(r.profileCode).includes(qName))
        .slice(0, 6)
    : []

  return (
    <div className="flex flex-col gap-5">
      <Card>
        <CardHeader>
          <CardTitle>Bước 1: Tìm hồ sơ người cao tuổi</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-5">
          <div className="grid gap-5 md:grid-cols-2 md:gap-6">
            <form onSubmit={search} noValidate className="flex flex-col gap-3 rounded-lg border p-4">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
                <Field data-invalid={!!searchError || undefined} className="flex-1">
                  <FieldLabel htmlFor="payment-code">Mã nộp tiền</FieldLabel>
                  <Input
                    id="payment-code"
                    placeholder="Ví dụ: NCTDEMB03H"
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    aria-invalid={!!searchError || undefined}
                    autoComplete="off"
                  />
                </Field>
                <Button type="submit" variant="outline" className="shrink-0">
                  Tìm hồ sơ
                </Button>
              </div>
              <FieldDescription>Dùng khi đối chiếu bill chuyển khoản (không phân biệt hoa thường).</FieldDescription>
              {searchError && <FieldError>{searchError}</FieldError>}
            </form>
            {residents.length > 0 && (
              <div className="flex flex-col gap-3 rounded-lg border p-4">
                <Field>
                  <FieldLabel htmlFor="payment-resident-search">Hoặc tìm theo tên / mã hồ sơ</FieldLabel>
                  <Input
                    id="payment-resident-search"
                    type="search"
                    placeholder="Gõ tên hoặc mã hồ sơ, ví dụ: Em"
                    value={nameQuery}
                    onChange={(e) => setNameQuery(e.target.value)}
                    autoComplete="off"
                  />
                </Field>
                {matchingResidents.length > 0 ? (
                  <div className="flex flex-wrap gap-2">
                    {matchingResidents.map((r) => (
                      <Button key={r.id} type="button" variant="outline" size="sm" onClick={() => selectResident(r)}>
                        {r.personalInfo?.fullName ?? `Mã ${r.id}`}
                        {r.profileCode ? ` (${r.profileCode})` : ''}
                      </Button>
                    ))}
                  </div>
                ) : qName ? (
                  <p className="type-caption text-muted-foreground">Không tìm thấy người cao tuổi khớp tên/mã.</p>
                ) : (
                  <p className="type-caption text-muted-foreground">
                    Dùng khi thu tiền mặt trực tiếp hoặc không nhớ mã nộp tiền.
                  </p>
                )}
              </div>
            )}
          </div>
          {found && (
            <div className="flex flex-col gap-4 rounded-lg border bg-muted/40 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0 flex-1">
                <Found found={found} />
              </div>
              <Button className="shrink-0 self-start sm:self-center" size="lg" onClick={() => setOpen(true)}>
                Ghi nhận tiền nộp
              </Button>
            </div>
          )}
          {notice && (
            <Alert>
              <AlertDescription>{notice}</AlertDescription>
            </Alert>
          )}
        </CardContent>
      </Card>

      {open && found && (
        <PaymentSheet
          mode="regular"
          residentId={found.balance.residentId}
          residentName={found.fullName}
          onClose={() => setOpen(false)}
          onDone={(message, data) => {
            setOpen(false)
            if (data?.balance) setFound((f) => ({ ...f, balance: data.balance }))
            setNotice(
              data?.balance
                ? `${message}. Số dư mới: ${balanceText(data.balance.balance)}, cọc ${formatMoney(data.balance.depositBalance)}.`
                : message,
            )
          }}
        />
      )}
    </div>
  )
}

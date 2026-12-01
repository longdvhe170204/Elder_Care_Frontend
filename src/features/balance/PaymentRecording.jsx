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
export function PaymentRecording({ residentId: presetResidentId = null } = {}) {
  const [code, setCode] = useState('')
  const [found, setFound] = useState(null)
  const [searchError, setSearchError] = useState('')
  const [open, setOpen] = useState(false)
  const [notice, setNotice] = useState('')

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

  return (
    <div className="flex flex-col gap-5">
      <Card>
        <CardHeader>
          <CardTitle>Tìm theo mã nộp tiền</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <form onSubmit={search} noValidate className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <Field data-invalid={!!searchError || undefined} className="sm:max-w-sm">
              <FieldLabel htmlFor="payment-code">Mã nộp tiền</FieldLabel>
              <Input
                id="payment-code"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                aria-invalid={!!searchError || undefined}
                autoComplete="off"
              />
              <FieldDescription>Không phân biệt chữ hoa, chữ thường; bỏ khoảng trắng, gạch nối.</FieldDescription>
              {searchError && <FieldError>{searchError}</FieldError>}
            </Field>
            <Button type="submit" variant="outline">
              Tìm hồ sơ
            </Button>
          </form>
          {found && <Found found={found} />}
          {found && (
            <Button className="self-start" size="lg" onClick={() => setOpen(true)}>
              Ghi nhận tiền nộp
            </Button>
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

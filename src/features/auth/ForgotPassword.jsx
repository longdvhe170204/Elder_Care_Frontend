import { useState } from 'react'
import { postAuthPasswordResetConfirm, postAuthPasswordResetRequest, postAuthPasswordResetVerify } from '@/api'
import { Button } from '@/components/ui/button'
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { ProblemAlert } from '@/common/ProblemAlert'
import { problemOf } from '@/common/problem'
import { isPhoneNumber } from './phoneNumber'

// Tự đặt lại mật khẩu (002 T105; US3 #12 → #14; FR-052a, BR-M15-25; hợp đồng /auth/password-reset/*), ba bước (sửa
// 2026-11-29, chủ dự án yêu cầu): nhập số điện thoại đã đăng ký → nhập mã 6 chữ số, máy chủ kiểm ngay (/verify) → nhập
// mật khẩu mới (/confirm kiểm lại mã). Máy chủ trả như nhau dù số có khớp tài khoản hay không, nên màn không nói mã đã
// được gửi hay chưa. Chỉ hiện khi kênh tin nhắn đã cấu hình (availability).

export function ForgotPassword({ onDone, onCancel }) {
  const [step, setStep] = useState('request')
  const [phone, setPhone] = useState('')
  const [code, setCode] = useState('')
  const [next, setNext] = useState('')
  const [again, setAgain] = useState('')
  const [errors, setErrors] = useState({})
  const [failure, setFailure] = useState(null)
  const [saving, setSaving] = useState(false)

  async function run(work) {
    setSaving(true)
    try {
      await work()
    } catch (error) {
      setFailure(problemOf(error))
    } finally {
      setSaving(false)
    }
  }

  async function request(event) {
    event.preventDefault()
    setFailure(null)
    if (!phone.trim()) {
      setErrors({ phone: 'Nhập số điện thoại' })
      return
    }
    if (!isPhoneNumber(phone.trim())) {
      setErrors({ phone: 'Số điện thoại chưa đúng, ví dụ 0912 345 678' })
      return
    }
    setErrors({})
    await run(async () => {
      await postAuthPasswordResetRequest({ body: { phoneNumber: phone.trim() } })
      setStep('code')
    })
  }

  async function verify(event) {
    event.preventDefault()
    setFailure(null)
    if (!code.trim()) {
      setErrors({ code: 'Nhập mã trong tin nhắn' })
      return
    }
    setErrors({})
    await run(async () => {
      await postAuthPasswordResetVerify({ body: { phoneNumber: phone.trim(), code: code.trim() } })
      setStep('password')
    })
  }

  async function confirm(event) {
    event.preventDefault()
    setFailure(null)
    const found = {}
    if (!next) found.next = 'Nhập mật khẩu mới'
    else if (next !== again) found.again = 'Hai lần nhập mật khẩu mới chưa giống nhau'
    setErrors(found)
    if (Object.keys(found).length > 0) return

    await run(async () => {
      await postAuthPasswordResetConfirm({ body: { phoneNumber: phone.trim(), code: code.trim(), newPassword: next } })
      onDone()
    })
  }

  const back = (
    <Button type="button" variant="ghost" className="h-11" onClick={onCancel}>
      Quay lại đăng nhập
    </Button>
  )

  if (step === 'request') {
    return (
      <form onSubmit={request} noValidate className="flex flex-col gap-4">
        <p>Nhập số điện thoại đã đăng ký với viện. Viện gửi mã đặt lại mật khẩu gồm 6 chữ số tới số đó.</p>
        <Field data-invalid={!!errors.phone || undefined}>
          <FieldLabel htmlFor="reset-phone">Số điện thoại</FieldLabel>
          <Input
            id="reset-phone"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            aria-invalid={!!errors.phone || undefined}
            className="h-11 tabular-nums"
          />
          {errors.phone && <FieldError>{errors.phone}</FieldError>}
        </Field>
        <ProblemAlert problem={failure} />
        <Button type="submit" className="h-11" disabled={saving}>
          Gửi mã
        </Button>
        {back}
      </form>
    )
  }

  if (step === 'code') {
    return (
      <form onSubmit={verify} noValidate className="flex flex-col gap-4">
        <p>
          Nếu số điện thoại đã đăng ký với viện, mã gồm 6 chữ số đã được gửi tới số đó. Không nhận được mã thì liên hệ
          viện để được cấp lại mật khẩu.
        </p>
        <Field data-invalid={!!errors.code || undefined}>
          <FieldLabel htmlFor="reset-code">Mã trong tin nhắn</FieldLabel>
          <Input
            id="reset-code"
            inputMode="numeric"
            autoComplete="one-time-code"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            aria-invalid={!!errors.code || undefined}
            className="h-11 tabular-nums"
          />
          {errors.code && <FieldError>{errors.code}</FieldError>}
        </Field>
        <ProblemAlert problem={failure} />
        <Button type="submit" className="h-11" disabled={saving}>
          Xác nhận mã
        </Button>
        {back}
      </form>
    )
  }

  return (
    <form onSubmit={confirm} noValidate className="flex flex-col gap-4">
      <p>Mã đúng. Đặt mật khẩu mới cho tài khoản của bạn.</p>
      <FieldGroup>
        <Field data-invalid={!!errors.next || undefined}>
          <FieldLabel htmlFor="reset-new">Mật khẩu mới</FieldLabel>
          <Input
            id="reset-new"
            type="password"
            autoComplete="new-password"
            value={next}
            onChange={(e) => setNext(e.target.value)}
            aria-invalid={!!errors.next || undefined}
            className="h-11"
          />
          {errors.next ? (
            <FieldError>{errors.next}</FieldError>
          ) : (
            <FieldDescription>Đạt độ mạnh viện quy định.</FieldDescription>
          )}
        </Field>
        <Field data-invalid={!!errors.again || undefined}>
          <FieldLabel htmlFor="reset-again">Nhập lại mật khẩu mới</FieldLabel>
          <Input
            id="reset-again"
            type="password"
            autoComplete="new-password"
            value={again}
            onChange={(e) => setAgain(e.target.value)}
            aria-invalid={!!errors.again || undefined}
            className="h-11"
          />
          {errors.again && <FieldError>{errors.again}</FieldError>}
        </Field>
      </FieldGroup>
      <ProblemAlert problem={failure} />
      <Button type="submit" className="h-11" disabled={saving}>
        Đặt mật khẩu mới
      </Button>
      {back}
    </form>
  )
}

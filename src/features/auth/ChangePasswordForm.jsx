import { useState } from 'react'
import { ApiError, postAuthChangePassword } from '@/api'
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { ProblemAlert } from '@/common/ProblemAlert'
import { problemOf } from '@/common/problem'

// Ba ô đổi mật khẩu dùng chung cho màn bắt buộc /change-password và popup ở Tài khoản của tôi (POST /auth/change-password;
// mật khẩu mới theo CFG-M15-09 do máy chủ kiểm). Nút gửi do nơi dùng đặt qua `actions(saving)`, gắn form bằng `id`.
export function ChangePasswordForm({ id = 'change-password-form', onChanged, actions }) {
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [again, setAgain] = useState('')
  const [errors, setErrors] = useState({})
  const [failure, setFailure] = useState(null)
  const [saving, setSaving] = useState(false)

  async function submit(event) {
    event.preventDefault()
    setFailure(null)
    const found = {}
    if (!current) found.current = 'Nhập mật khẩu hiện tại'
    if (!next) found.next = 'Nhập mật khẩu mới'
    else if (next !== again) found.again = 'Hai lần nhập mật khẩu mới chưa giống nhau'
    setErrors(found)
    if (Object.keys(found).length > 0) return

    setSaving(true)
    try {
      await postAuthChangePassword({ body: { currentPassword: current, newPassword: next } })
      await onChanged()
    } catch (error) {
      const p = problemOf(error)
      if (error instanceof ApiError && error.status === 422 && p.errorCode !== 'PASSWORD_POLICY_NOT_MET') {
        setErrors({ current: p.detail || p.title })
      } else {
        setFailure(p)
      }
    } finally {
      setSaving(false)
    }
  }

  return (
    <form id={id} onSubmit={submit} noValidate className="flex flex-col gap-4">
      <FieldGroup>
        <Field data-invalid={!!errors.current || undefined}>
          <FieldLabel htmlFor={`${id}-current`}>Mật khẩu hiện tại</FieldLabel>
          <Input
            id={`${id}-current`}
            type="password"
            autoComplete="current-password"
            value={current}
            onChange={(e) => setCurrent(e.target.value)}
            aria-invalid={!!errors.current || undefined}
            className="h-11"
          />
          {errors.current && <FieldError>{errors.current}</FieldError>}
        </Field>
        <Field data-invalid={!!errors.next || undefined}>
          <FieldLabel htmlFor={`${id}-new`}>Mật khẩu mới</FieldLabel>
          <Input
            id={`${id}-new`}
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
            <FieldDescription>Khác mật khẩu hiện tại, đạt độ mạnh viện quy định.</FieldDescription>
          )}
        </Field>
        <Field data-invalid={!!errors.again || undefined}>
          <FieldLabel htmlFor={`${id}-again`}>Nhập lại mật khẩu mới</FieldLabel>
          <Input
            id={`${id}-again`}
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
      {actions(saving)}
    </form>
  )
}

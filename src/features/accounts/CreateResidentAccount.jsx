import { useEffect, useState } from 'react'
import { getResidents, postResidentAccounts } from '@/api'
import { Button } from '@/components/ui/button'
import { FieldGroup } from '@/components/ui/field'
import { SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { ProblemAlert } from '@/common/ProblemAlert'
import { ResidentCombobox } from '@/common/ResidentCombobox'
import { problemOf } from '@/common/problem'
import { RESIDENT_PASSWORD_HINT } from './accountLabels'
import { ResidentConsentFields } from './ResidentConsentFields'
import { EMPTY_CONSENT, consentBody, consentErrors } from './residentConsent'
import { TemporaryPasswordNotice } from './TemporaryPasswordNotice'

// Tạo tài khoản người cao tuổi (002 T095; US8 #1; FR-067; bố cục duyệt 2026-10-24; hợp đồng POST /resident-accounts).
// Danh sách là hồ sơ Đang lưu trú trong phạm vi (GET /residents của 001); đã có tài khoản thì backend trả 409.
// Idempotency-Key giữ suốt form. Tên đăng nhập (mã hồ sơ viết thường) và mật khẩu tạm do hệ thống sinh, mật khẩu hiện
// một lần; người cao tuổi vẫn đăng nhập chính bằng mã QR (Q-493, FR-001a, FR-006).
// resident ({ id, name, code }): người chọn sẵn khi mở từ Hoàn tất tiếp nhận (Q-493); không có thì chọn trong danh sách.

export function CreateResidentAccount({ resident, onCreated, onClose }) {
  const [residents, setResidents] = useState(null)
  const [residentId, setResidentId] = useState(resident ? String(resident.id) : '')
  const [consent, setConsent] = useState(EMPTY_CONSENT)
  const [errors, setErrors] = useState({})
  const [failure, setFailure] = useState(null)
  const [saving, setSaving] = useState(false)
  const [created, setCreated] = useState(null)
  const [key] = useState(() => crypto.randomUUID())

  useEffect(() => {
    if (resident) return
    let cancelled = false
    getResidents({ query: { status: ['IN_RESIDENCE'] } })
      .then(({ data }) => !cancelled && setResidents(data.items))
      .catch((error) => {
        if (!cancelled) {
          setResidents([])
          setFailure(problemOf(error))
        }
      })
    return () => {
      cancelled = true
    }
  }, [resident])

  async function submit(event) {
    event.preventDefault()
    setFailure(null)
    const next = consentErrors(consent)
    if (!residentId) next.resident = 'Chọn một người cao tuổi'
    setErrors(next)
    if (Object.keys(next).length > 0) return

    setSaving(true)
    try {
      const { data } = await postResidentAccounts({
        headers: { 'Idempotency-Key': key },
        body: { residentId: Number(residentId), consent: consentBody(consent) },
      })
      setCreated(data)
      onCreated(data)
    } catch (error) {
      setFailure(problemOf(error))
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <SheetHeader className="gap-1 pt-6">
        <SheetTitle className="type-title">Tạo tài khoản người cao tuổi</SheetTitle>
        <SheetDescription>Chỉ khi chính người cao tuổi yêu cầu hoặc đồng ý.</SheetDescription>
      </SheetHeader>
      <div className="flex flex-col gap-5 overflow-y-auto px-4 pb-6">
        {created ? (
          <div className="flex flex-col gap-3">
            <p className="type-body-sm">
              Đã tạo tài khoản. Tên đăng nhập: {created.username}. Người cao tuổi đăng nhập chính bằng mã QR, tạo mã
              trong khung chi tiết tài khoản.
            </p>
            {created.temporaryPassword && (
              <TemporaryPasswordNotice password={created.temporaryPassword} hint={RESIDENT_PASSWORD_HINT} />
            )}
            <Button variant="outline" className="self-start" onClick={onClose}>
              Xong
            </Button>
          </div>
        ) : (
          <form onSubmit={submit} noValidate className="flex flex-col gap-4">
            <FieldGroup>
              {resident ? (
                <p className="type-body-sm">
                  <span className="text-muted-foreground">Người cao tuổi: </span>
                  {[resident.name, resident.code].filter(Boolean).join(' · ')}
                </p>
              ) : (
                // Demo 2026-11-26 (E): ô tìm theo tên hoặc mã hồ sơ thay dropdown
                <ResidentCombobox
                  id="create-resident-account-resident"
                  options={(residents ?? []).map((r) => ({
                    value: String(r.id),
                    label: `${r.personalInfo.fullName} (${r.profileCode})`,
                  }))}
                  value={residentId}
                  onChange={setResidentId}
                  loading={residents === null}
                  error={errors.resident}
                  hint="Hồ sơ Đang lưu trú; mỗi người tối đa một tài khoản."
                />
              )}
              <p className="type-caption text-muted-foreground">
                Tên đăng nhập là mã hồ sơ; hệ thống tự tạo mật khẩu tạm.
              </p>
              <ResidentConsentFields
                idPrefix="create-resident-account"
                consent={consent}
                onChange={setConsent}
                errors={errors}
              />
            </FieldGroup>

            <ProblemAlert problem={failure} />

            <div className="flex flex-wrap gap-3">
              <Button type="submit" className="h-11" disabled={saving}>
                Tạo tài khoản
              </Button>
              <Button type="button" variant="outline" className="h-11" onClick={onClose}>
                Hủy
              </Button>
            </div>
          </form>
        )}
      </div>
    </>
  )
}

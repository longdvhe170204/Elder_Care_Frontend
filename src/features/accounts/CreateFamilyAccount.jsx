import { useEffect, useState } from 'react'
import { getResidents, getResidentsByResidentIdRelationships, postFamilyAccounts } from '@/api'
import { Button } from '@/components/ui/button'
import { FieldError, FieldGroup, FieldLegend, FieldSet } from '@/components/ui/field'
import { SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { ProblemAlert } from '@/common/ProblemAlert'
import { ResidentCombobox } from '@/common/ResidentCombobox'
import { problemOf } from '@/common/problem'
import { RELATIONSHIP_LABELS } from '@/features/relatives/relationshipLabels'
import { TemporaryPasswordNotice } from './TemporaryPasswordNotice'

// Tạo tài khoản người thân (002 US6; FR-050, FR-051; hợp đồng POST /family-accounts; chủ dự án yêu cầu 2026-11-17).
// Hành chính, Quản lý viện chọn người cao tuổi chưa ở trạng thái cuối (GET /residents của 001), rồi chọn một người thân
// đang có quan hệ với người đó (GET /residents/{id}/relationships của 012) và tạo; tài khoản chỉ có vai trò Người thân.
// Chủ dự án 2026-12-01: form không còn phần xác minh danh tính (FR-052 chỉ còn bắt buộc khi cấp lại mật khẩu, kích hoạt
// lại). Backend vẫn kiểm quan hệ còn hiệu lực (RELATIONSHIP_ENDED), số điện thoại trùng (PHONE_IN_USE, Q-462). Tên đăng
// nhập (số điện thoại đã đăng ký) và mật khẩu tạm do hệ thống sinh, mật khẩu hiện một lần (Q-493, FR-001a).
// Idempotency-Key giữ suốt form.
// member ({ id, fullName, phoneNumber }): người thân chọn sẵn khi mở từ Hoàn tất tiếp nhận (Q-493); không có thì chọn.

const OPEN_STATUSES = ['ADMISSION_IN_PROGRESS', 'IN_RESIDENCE', 'TEMPORARILY_ABSENT', 'OFF_SITE_ACTIVITY', 'HOSPITALIZED']

export function CreateFamilyAccount({ member: preset, onCreated, onClose }) {
  const [residents, setResidents] = useState(preset ? [] : null)
  const [residentId, setResidentId] = useState('')
  const [relatives, setRelatives] = useState(null)
  const [memberId, setMemberId] = useState(preset ? String(preset.id) : '')
  const [errors, setErrors] = useState({})
  const [failure, setFailure] = useState(null)
  const [saving, setSaving] = useState(false)
  const [created, setCreated] = useState(null)
  const [key] = useState(() => crypto.randomUUID())

  useEffect(() => {
    if (preset) return
    let cancelled = false
    getResidents({ query: { status: OPEN_STATUSES } })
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
  }, [preset])

  function pickResident(id) {
    setResidentId(id)
    setMemberId('')
    setRelatives(null)
  }

  useEffect(() => {
    if (preset || !residentId) return
    let cancelled = false
    getResidentsByResidentIdRelationships({ path: { residentId: Number(residentId) } })
      .then(({ data }) => !cancelled && setRelatives((data ?? []).filter((r) => r.status === 'ACTIVE')))
      .catch((error) => {
        if (!cancelled) {
          setRelatives([])
          setFailure(problemOf(error))
        }
      })
    return () => {
      cancelled = true
    }
  }, [preset, residentId])

  async function submit(event) {
    event.preventDefault()
    setFailure(null)
    const next = {}
    if (!preset && !residentId) next.resident = 'Chọn một người cao tuổi'
    else if (!memberId) next.member = 'Chọn một người thân'
    setErrors(next)
    if (Object.keys(next).length > 0) return

    setSaving(true)
    try {
      const { data } = await postFamilyAccounts({
        headers: { 'Idempotency-Key': key },
        body: { familyMemberId: Number(memberId) },
      })
      setCreated(data)
      onCreated(data)
    } catch (error) {
      setFailure(problemOf(error))
    } finally {
      setSaving(false)
    }
  }

  const member = preset ?? (relatives ?? []).find((r) => String(r.familyMember.id) === memberId)?.familyMember

  return (
    <>
      <SheetHeader className="gap-1 pt-6">
        <SheetTitle className="type-title">Tạo tài khoản người thân</SheetTitle>
        <SheetDescription>Chọn người cao tuổi, rồi chọn người thân đang có quan hệ với người đó.</SheetDescription>
      </SheetHeader>
      <div className="flex flex-col gap-5 overflow-y-auto px-4 pb-6">
        {created ? (
          <div className="flex flex-col gap-3">
            <p className="type-body-sm">
              {created.linkedToExistingAccount
                ? `Đã gắn hồ sơ${member ? ` của ${member.fullName}` : ''} vào tài khoản ${created.username} có sẵn của người này; người dùng đăng nhập bằng mật khẩu đang dùng.`
                : `Đã tạo tài khoản${member ? ` cho ${member.fullName}` : ''}. Tên đăng nhập: ${created.username}. Người thân đăng nhập cổng người thân và đổi mật khẩu ở lần đầu.`}
            </p>
            {created.temporaryPassword && <TemporaryPasswordNotice password={created.temporaryPassword} />}
            <Button variant="outline" className="self-start" onClick={onClose}>
              Xong
            </Button>
          </div>
        ) : (
          <form onSubmit={submit} noValidate className="flex flex-col gap-4">
            <FieldGroup>
              {preset ? (
                <p className="type-body-sm">
                  <span className="text-muted-foreground">Người thân: </span>
                  {[preset.fullName, preset.phoneNumber].filter(Boolean).join(' · ')}
                </p>
              ) : (
                <>
                  <ResidentCombobox
                    id="create-family-account-resident"
                    options={(residents ?? []).map((r) => ({
                      value: String(r.id),
                      label: `${r.personalInfo.fullName} (${r.profileCode})`,
                    }))}
                    value={residentId}
                    onChange={pickResident}
                    loading={residents === null}
                    error={errors.resident}
                  />
                  {residentId && (
                    <FieldSet data-invalid={!!errors.member || undefined}>
                      <FieldLegend variant="label">Người thân</FieldLegend>
                      {relatives === null ? (
                        <p className="type-body-sm text-muted-foreground">Đang tải…</p>
                      ) : relatives.length === 0 ? (
                        <p className="type-body-sm text-muted-foreground">
                          Người cao tuổi này chưa có người thân đang có quan hệ.
                        </p>
                      ) : (
                        <div className="flex flex-col gap-2">
                          {relatives.map((r) => (
                            <label key={r.id} className="flex items-center gap-2 type-body-sm">
                              <input
                                type="radio"
                                name="create-family-account-member"
                                value={r.familyMember.id}
                                checked={memberId === String(r.familyMember.id)}
                                onChange={() => setMemberId(String(r.familyMember.id))}
                                className="size-4"
                              />
                              <span>
                                {[
                                  r.familyMember.fullName,
                                  RELATIONSHIP_LABELS[r.relationship] ?? r.relationship,
                                  r.familyMember.phoneNumber,
                                ]
                                  .filter(Boolean)
                                  .join(' · ')}
                              </span>
                            </label>
                          ))}
                        </div>
                      )}
                      {errors.member && <FieldError>{errors.member}</FieldError>}
                    </FieldSet>
                  )}
                </>
              )}
              <p className="type-caption text-muted-foreground">
                Tên đăng nhập là số điện thoại đã đăng ký; hệ thống tự tạo mật khẩu tạm.
              </p>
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

import { useEffect, useState } from 'react'
import { getResidentsByResidentIdRelationships } from '@/api'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent } from '@/components/ui/sheet'
import { Skeleton } from '@/components/ui/skeleton'
import { ProblemAlert } from '@/common/ProblemAlert'
import { Pager } from '@/common/Pager'
import { usePaged } from '@/common/usePaged'
import { problemOf } from '@/common/problem'
import { CreateFamilyAccount } from '@/features/accounts/CreateFamilyAccount'
import { CreateResidentAccount } from '@/features/accounts/CreateResidentAccount'
import { RELATIONSHIP_LABELS } from '@/features/relatives/relationshipLabels'

// Bước sau Hoàn tất tiếp nhận (Q-493, chủ dự án chốt 2026-12-01): lối tạo tài khoản cho người cao tuổi và từng người thân
// đang có quan hệ. Không bắt buộc, không tạo sẵn (Q-307): mỗi dòng mở form tạo của màn Tài khoản với người đã chọn sẵn,
// không còn bước xác nhận hay xác minh (chủ dự án 2026-12-01). Tên đăng nhập, mật khẩu tạm do hệ thống sinh, hiện trong
// form ngay khi tạo.
// canResident, canFamily: quyền tạo (RESIDENT_ACCOUNT, ACCOUNT_PERMISSION_PARAMETER CREATE); không có thì ẩn dòng.

function Row({ title, detail, created, onCreate }) {
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 py-3">
      <span className="flex min-w-0 flex-col">
        <span className="type-body-sm font-medium">{title}</span>
        {detail && <span className="type-caption text-muted-foreground">{detail}</span>}
      </span>
      {created ? (
        <span className="type-body-sm text-success-foreground">{`Đã tạo: ${created}`}</span>
      ) : (
        <Button type="button" variant="outline" className="h-10" onClick={onCreate}>
          Tạo tài khoản
        </Button>
      )}
    </li>
  )
}

export function AdmissionAccountsStep({ resident, canResident, canFamily }) {
  const [relatives, setRelatives] = useState(canFamily ? null : [])
  const [failure, setFailure] = useState(null)
  const [open, setOpen] = useState(null)
  const [created, setCreated] = useState({})

  useEffect(() => {
    if (!canFamily) return
    let active = true
    getResidentsByResidentIdRelationships({ path: { residentId: resident.id } })
      .then(({ data }) => active && setRelatives((data ?? []).filter((r) => r.status === 'ACTIVE')))
      .catch((error) => {
        if (!active) return
        setRelatives([])
        setFailure(problemOf(error))
      })
    return () => {
      active = false
    }
  }, [canFamily, resident.id])

  // Trong popup Hoàn tất tiếp nhận mỗi trang ba người thân
  const relativesPaged = usePaged(relatives ?? [], 3)

  function done(key) {
    return (data) => setCreated((current) => ({ ...current, [key]: data.username }))
  }

  return (
    <section aria-label="Tạo tài khoản" className="flex flex-col gap-2">
      <h3 className="type-label">Tạo tài khoản (không bắt buộc)</h3>
      <p className="type-body-sm text-muted-foreground">
        Tên đăng nhập và mật khẩu tạm do hệ thống tạo. Có thể tạo sau ở màn Tài khoản.
      </p>
      <ul className="flex flex-col divide-y">
        {canResident && (
          <Row
            title={resident.name}
            detail="Người cao tuổi · chỉ khi chính người cao tuổi yêu cầu hoặc đồng ý"
            created={created.resident}
            onCreate={() => setOpen({ kind: 'resident' })}
          />
        )}
        {canFamily &&
          (relatives === null ? (
            <li className="py-3">
              <Skeleton className="h-10" />
            </li>
          ) : relatives.length === 0 ? (
            <li className="type-body-sm py-3 text-muted-foreground">Chưa có người thân đang có quan hệ.</li>
          ) : (
            relativesPaged.items.map((r) => (
              <Row
                key={r.id}
                title={r.familyMember.fullName}
                detail={[
                  'Người thân',
                  RELATIONSHIP_LABELS[r.relationship] ?? r.relationship,
                  r.familyMember.phoneNumber,
                ]
                  .filter(Boolean)
                  .join(' · ')}
                created={created[`family-${r.familyMember.id}`]}
                onCreate={() => setOpen({ kind: 'family', member: r.familyMember })}
              />
            ))
          ))}
      </ul>
      <Pager {...relativesPaged} label="Trang người thân" />
      <ProblemAlert problem={failure} />

      <Sheet open={open !== null} onOpenChange={(next) => !next && setOpen(null)}>
        <SheetContent side="center" className="gap-0 p-0 sm:max-w-lg">
          {open?.kind === 'resident' && (
            <CreateResidentAccount resident={resident} onCreated={done('resident')} onClose={() => setOpen(null)} />
          )}
          {open?.kind === 'family' && (
            <CreateFamilyAccount
              member={open.member}
              onCreated={done(`family-${open.member.id}`)}
              onClose={() => setOpen(null)}
            />
          )}
        </SheetContent>
      </Sheet>
    </section>
  )
}

import { useEffect, useState } from 'react'
import { BriefcaseMedical, HeartHandshake } from 'lucide-react'
import { ApiError, getMe, putMePortal } from '@/api'
import { Button } from '@/components/ui/button'
import { LeafMark } from '@/common/layout/AppShell'
import { ProblemAlert } from '@/common/ProblemAlert'
import { problemOf } from '@/common/problem'
import { hasBothPortals, homeOf } from '@/common/session'
import { PortalCard } from '@/features/family-portal/PortalParts'

// Chọn cổng (Q-462, chủ dự án chốt 2026-11-29; api-002 PUT /me/portal): tài khoản vừa là nhân viên vừa là người thân
// chọn dùng hệ thống với tư cách nhân viên của viện hay người thân sau mỗi lần đăng nhập, và mở lại màn này để đổi cổng
// trong phiên. Quyền theo cổng đang chọn; các vai trò nhân viên vẫn hợp quyền, không chọn ở đây. Bố cục như Đổi mật khẩu.

const goTo = (url) => window.location.assign(url)

const PORTALS = [
  {
    code: 'STAFF',
    label: 'Nhân viên của viện',
    hint: 'Ca trực, chăm sóc, công việc theo vai trò của bạn',
    Icon: BriefcaseMedical,
  },
  {
    code: 'FAMILY_MEMBER',
    label: 'Người thân',
    hint: 'Thông tin, lịch thăm, chi phí của người nhà bạn',
    Icon: HeartHandshake,
  },
]

export function ChoosePortalPage({ onNavigate = goTo }) {
  const [user, setUser] = useState(null)
  const [failure, setFailure] = useState(null)
  const [saving, setSaving] = useState(null)

  useEffect(() => {
    let cancelled = false
    getMe()
      .then(({ data }) => {
        if (cancelled) return
        // Tài khoản một cổng hoặc còn phải đổi mật khẩu thì không chọn ở đây
        if (!hasBothPortals(data) || data.mustChangePassword) onNavigate(homeOf(data))
        else setUser(data)
      })
      .catch((error) => {
        if (cancelled) return
        if (error instanceof ApiError && error.status === 401) onNavigate('/login')
        else setFailure(problemOf(error))
      })
    return () => {
      cancelled = true
    }
  }, [onNavigate])

  async function choose(portal) {
    setFailure(null)
    setSaving(portal)
    try {
      const { data } = await putMePortal({ body: { portal } })
      onNavigate(homeOf(data))
    } catch (error) {
      setFailure(problemOf(error))
    } finally {
      setSaving(null)
    }
  }

  return (
    <div className="flex min-h-screen flex-col items-center gap-6 px-4 py-10">
      <div className="flex items-center gap-2.5">
        <LeafMark />
        <span className="type-title">Elder_Care</span>
      </div>
      <div className="flex w-full max-w-sm flex-col gap-4">
        <PortalCard title="Bạn dùng hệ thống với tư cách">
          <p>Tài khoản của bạn vừa là nhân viên của viện vừa là người thân. Đổi lại được bất cứ lúc nào ở menu.</p>
          {user && (
            <div className="flex flex-col gap-3">
              {PORTALS.map(({ code, label, hint, Icon }) => (
                <Button
                  key={code}
                  type="button"
                  variant={user.portal === code ? 'default' : 'outline'}
                  className="h-auto min-h-14 justify-start gap-3 px-4 py-3 text-left"
                  disabled={saving !== null}
                  onClick={() => choose(code)}
                >
                  <Icon className="size-5 shrink-0" aria-hidden="true" />
                  <span className="flex min-w-0 flex-col">
                    <span className="type-label">{label}</span>
                    <span className="type-caption whitespace-normal">
                      {user.portal === code ? 'Đang dùng' : hint}
                    </span>
                  </span>
                </Button>
              ))}
            </div>
          )}
          <ProblemAlert problem={failure} />
        </PortalCard>
      </div>
    </div>
  )
}

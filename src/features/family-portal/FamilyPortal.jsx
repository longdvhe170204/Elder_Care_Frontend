import { useEffect, useState } from 'react'
import { ApiError, getFamilyPortalResidents, getMe, postAuthLogout } from '@/api'
import { ArrowLeftRight, Bell, CalendarCheck, House, LogOut, Menu, UserRound } from 'lucide-react'
import { SessionGuard } from '@/common/SessionGuard'
import { hasBothPortals, homeOf } from '@/common/session'
import { LeafMark } from '@/common/layout/AppShell'
import { DEMO_PORTAL_CONFIRMATIONS, DEMO_PORTAL_NOTIFICATIONS, DEMO_PORTAL_VIEWER, DEMO_RESIDENTS } from '@/common/demoData'
import { cn } from '@/lib/utils'
import { AccountPage, LiveAccountPage } from './AccountPage'
import { CareSchedulePage, LiveCareSchedulePage } from './CareSchedulePage'
import { ContractPage } from './ContractPage'
import { CostsPage } from './CostsPage'
import { DepositsPage } from './DepositsPage'
import { FeedbackPage } from './FeedbackPage'
import { HealthPage } from './HealthPage'
import { HomePage } from './HomePage'
import { MorePage } from './MorePage'
import { NotificationsPage } from './NotificationsPage'
import { TodayPage } from './TodayPage'
import { VisitsPage } from './VisitsPage'
import { LiveContractPage, LiveDepositsPage, LiveHealthPage, LiveTodayPage } from './live/LivePages'
import { LiveCostsPage } from './live/LiveCostsPage'
import { LiveFeedbackPage } from './live/LiveFeedbackPage'
import { LiveNotificationsPage } from './live/LiveNotificationsPage'
import { FamilyRightsPage } from './live/FamilyRightsPage'
import { LiveVisitsPage } from './live/LiveVisitsPage'

// Cổng người thân, bản web (DESIGN.md 2.3): đăng nhập xong vào Trang chủ, là trang giới thiệu viện; các màn khác
// đi từ đầu trang (máy tính) hoặc thanh dưới (điện thoại). Đầu trang cùng kiểu với trang giới thiệu: dải nền trời,
// logo, các mục, người đăng nhập. App mobile làm sau theo DESIGN.md 15. Có phiên người thân thật (GET /me) thì bọc
// SessionGuard như khung nhân viên (002 T047b; DESIGN.md 9.1, 9.3) và Đăng xuất gọi API; chưa đăng nhập thì sang /login;
// không gọi được backend thì giữ bản mẫu. Các màn bên trong vẫn là bản mẫu tới task web của từng phần (012).

const NAV = [
  { key: 'home', label: 'Trang chủ', icon: House },
  { key: 'today', label: 'Hôm nay', icon: UserRound },
  { key: 'visits', label: 'Thăm', icon: CalendarCheck },
  { key: 'notifications', label: 'Thông báo', icon: Bell },
  { key: 'more', label: 'Thêm', icon: Menu },
]
// Thanh dưới trên điện thoại tối đa 5 mục (DESIGN.md 15.4); Thông báo nằm ở đầu trang
const BOTTOM_NAV = NAV.filter((n) => n.key !== 'notifications')

const PAGES = {
  home: HomePage,
  today: TodayPage,
  visits: VisitsPage,
  notifications: NotificationsPage,
  more: MorePage,
  health: HealthPage,
  costs: CostsPage,
  feedback: FeedbackPage,
  deposits: DepositsPage,
  contract: ContractPage,
  account: AccountPage,
  'care-schedule': CareSchedulePage,
  'family-rights': FamilyRightsDemo,
}

// Bản mẫu không có backend: màn "Gia đình và quyền" chỉ chạy với phiên thật (đọc người thân, gửi yêu cầu qua API)
function FamilyRightsDemo() {
  return (
    <p className="rounded-xl border bg-card p-4 type-body-sm text-muted-foreground">
      Gia đình và quyền: bản mẫu chưa có dữ liệu minh họa. Đăng nhập bằng tài khoản người thân để xem và đề nghị
      đổi quyền.
    </p>
  )
}

// Có phiên thật: ba màn đọc API của 012 (T028), Chi phí, số dư đọc số dư của 017 (T011), Đồ gửi đọc phần của 013 (T028)
// do App.jsx truyền vào; Thông báo đọc hộp thông báo của 009; Tài khoản đọc người xem, đổi mật khẩu thật, Thăm đăng ký,
// hủy lượt qua API của 012 (test BF-12);
// các màn khác còn bản mẫu tới task web của phần đó
const LIVE_PAGES = {
  today: LiveTodayPage,
  notifications: LiveNotificationsPage,
  health: LiveHealthPage,
  contract: LiveContractPage,
  costs: LiveCostsPage,
  feedback: LiveFeedbackPage,
  deposits: LiveDepositsPage,
  'care-schedule': LiveCareSchedulePage,
  account: LiveAccountPage,
  'family-rights': FamilyRightsPage,
  visits: LiveVisitsPage,
}

// Người xem từ phiên và người cao tuổi đầu tiên có quan hệ Hiệu lực (chọn người khi có nhiều người: chưa thiết kế,
// DESIGN.md 14); quyền là quyền có tác dụng backend trả
function liveViewer(session, resident) {
  const r = resident?.rights ?? {}
  return {
    name: session.fullName,
    representative: !!resident?.representative,
    primaryContact: !!resident?.primaryContact,
    residentId: resident?.residentId,
    residentName: resident?.fullName,
    relationship: resident?.relationship,
    perms: {
      health: !!r.VIEW_HEALTH,
      costs: !!r.VIEW_COSTS,
      urgent: !!r.RECEIVE_URGENT,
      visits: !!r.REGISTER_VISITS,
      // pickup mở mục Đồ gửi (FR-046b); pickupAllowed là đúng quyền "được phép đón" cho trang Tài khoản
      pickup: !!r.PICKUP_ALLOWED || !!resident?.canViewBelongings,
      pickupAllowed: !!r.PICKUP_ALLOWED,
      serviceChange: !!r.REQUEST_SERVICES,
    },
  }
}

// Số việc chờ người xem: thông báo cần xác nhận đã nhận, việc chờ người đại diện quyết định
function pendingCount(viewer) {
  const acks = DEMO_PORTAL_NOTIFICATIONS.filter((n) => n.needsAck).length
  return acks + (viewer.representative ? DEMO_PORTAL_CONFIRMATIONS.length : 0)
}

function NoResident() {
  return <p className="type-body-sm text-muted-foreground">Chưa có người cao tuổi nào có quan hệ Hiệu lực với tài khoản này.</p>
}

function Badge({ count }) {
  if (!count) return null
  return (
    <span
      aria-hidden="true"
      className="absolute -top-1 -right-1 flex min-w-4 items-center justify-center rounded-full bg-primary px-1 type-caption leading-4 text-primary-foreground tabular-nums"
    >
      {count}
    </span>
  )
}

function Header({ viewer, page, badge, onNavigate, onLogout, canSwitchPortal }) {
  return (
    <header className="sticky top-0 z-10 border-b border-foreground/10 bg-landing-sky px-4 sm:px-8">
      <div className="mx-auto flex h-16 max-w-[1120px] items-center gap-4">
        <button type="button" onClick={() => onNavigate('home')} className="flex items-center gap-2.5 rounded-lg">
          <LeafMark />
          <span className="type-title">Elder_Care</span>
        </button>
        <nav aria-label="Cổng người thân" className="ml-auto hidden lg:block">
          <ul className="flex gap-1">
            {NAV.map((item) => (
              <li key={item.key}>
                <button
                  type="button"
                  onClick={() => onNavigate(item.key)}
                  aria-current={page === item.key ? 'page' : undefined}
                  className={cn(
                    'relative inline-flex h-10 items-center rounded-full px-3.5 type-label hover:bg-card/40',
                    page === item.key && 'bg-primary text-primary-foreground hover:bg-primary',
                  )}
                >
                  {item.label}
                  {item.key === 'notifications' && <Badge count={badge} />}
                  {item.key === 'notifications' && badge > 0 && <span className="sr-only">, {badge} việc chờ bạn</span>}
                </button>
              </li>
            ))}
          </ul>
        </nav>
        <div className="ml-auto flex items-center gap-1 lg:ml-2">
          <button
            type="button"
            onClick={() => onNavigate('notifications')}
            aria-label={`Thông báo${badge ? `, ${badge} việc chờ bạn` : ''}`}
            aria-current={page === 'notifications' ? 'page' : undefined}
            className="relative flex size-11 items-center justify-center rounded-full hover:bg-card/40 lg:hidden"
          >
            <Bell className="size-5" aria-hidden="true" />
            <Badge count={badge} />
          </button>
          <span className="hidden type-caption sm:inline">{viewer.name}</span>
          {/* Tài khoản vừa là người thân vừa là nhân viên đổi sang cổng nhân viên (Q-462) */}
          {canSwitchPortal && (
            <button
              type="button"
              onClick={() => window.location.assign('/choose-portal')}
              aria-label="Đổi cổng"
              title="Đổi cổng: nhân viên của viện hoặc người thân"
              className="flex size-11 items-center justify-center rounded-full hover:bg-card/40"
            >
              <ArrowLeftRight className="size-5" aria-hidden="true" />
            </button>
          )}
          <button
            type="button"
            onClick={onLogout}
            aria-label="Đăng xuất"
            className="flex size-11 items-center justify-center rounded-full hover:bg-card/40"
          >
            <LogOut className="size-5" aria-hidden="true" />
          </button>
        </div>
      </div>
    </header>
  )
}

// belongings: phần đồ gửi của 013 (PortalBelongings), App.jsx truyền vào vì feature không import chéo (frontend/README 4.1)
export function FamilyPortal({ onExit, belongings }) {
  const [page, setPage] = useState('home')
  const [session, setSession] = useState(null)
  const [checking, setChecking] = useState(true)
  const [residents, setResidents] = useState(null)
  const viewer = session ? liveViewer(session, residents?.[0]) : DEMO_PORTAL_VIEWER
  const live = session && LIVE_PAGES[page]
  const Page = live && viewer.residentId ? live : live ? NoResident : PAGES[page]
  // Thông báo, việc chờ của phiên thật thuộc 009, 012 US3; bản mẫu mới đếm
  const badge = session ? 0 : pendingCount(viewer)
  const activeBottom = BOTTOM_NAV.some((n) => n.key === page) ? page : page === 'notifications' ? null : 'more'

  useEffect(() => {
    let cancelled = false
    getMe()
      .then(({ data }) => {
        if (cancelled) return
        // Phiên ở cổng nhân viên hoặc chưa chọn cổng thì không vào cổng người thân (Q-462)
        const home = homeOf(data)
        if (home !== '/family') {
          window.location.assign(home)
          return
        }
        setSession(data)
        setChecking(false)
        getFamilyPortalResidents()
          .then(({ data: list }) => !cancelled && setResidents(list))
          .catch(() => !cancelled && setResidents([]))
      })
      .catch((error) => {
        if (cancelled) return
        if (error instanceof ApiError && error.status === 401) window.location.assign('/login')
        else setChecking(false)
      })
    return () => {
      cancelled = true
    }
  }, [])

  function navigate(next) {
    setPage(next)
    window.scrollTo(0, 0)
  }

  async function logout() {
    try {
      if (session) await postAuthLogout()
    } finally {
      window.location.assign('/login')
    }
  }

  if (checking) return null

  const frame = (
    <div className="min-h-screen pb-20 lg:pb-0">
      {/* Bỏ qua menu (DESIGN.md 9.3, WCAG 2.4.1): ẩn, hiện khi focus bằng bàn phím */}
      <a
        href="#main-content"
        className="sr-only z-50 rounded-full bg-primary px-4 py-2 type-label text-primary-foreground focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        Bỏ qua menu
      </a>
      <Header
        viewer={viewer}
        page={page}
        badge={badge}
        onNavigate={navigate}
        onLogout={logout}
        canSwitchPortal={hasBothPortals(session)}
      />

      <div id="main-content" tabIndex={-1} className="outline-none">
        {page === 'home' ? (
          <HomePage onNavigate={navigate} residentName={session ? viewer.residentName : DEMO_RESIDENTS[0].name} />
        ) : (
          <main className="mx-auto flex max-w-[960px] flex-col gap-4 px-4 py-6 sm:px-8 md:py-8">
            <Page viewer={viewer} onNavigate={navigate} onExit={onExit} belongings={belongings} />
          </main>
        )}
      </div>

      <nav aria-label="Cổng người thân" className="fixed inset-x-0 bottom-0 flex border-t bg-card pb-[env(safe-area-inset-bottom)] lg:hidden">
        {BOTTOM_NAV.map((item) => {
          const Icon = item.icon
          const active = activeBottom === item.key
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => navigate(item.key)}
              aria-current={active ? 'page' : undefined}
              className={cn('flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 type-caption text-muted-foreground', active && 'text-primary')}
            >
              <span className={cn('flex h-7 w-12 items-center justify-center rounded-full', active && 'bg-accent')}>
                <Icon className="size-5" aria-hidden="true" />
              </span>
              {item.label}
            </button>
          )
        })}
      </nav>
    </div>
  )

  if (!session) return frame
  return (
    <SessionGuard accountId={session.accountId} timeoutSeconds={session.sessionIdleTimeoutSeconds} onLogout={logout}>
      {frame}
    </SessionGuard>
  )
}

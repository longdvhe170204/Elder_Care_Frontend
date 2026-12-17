import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { json, mockRoutes } from '@/test/fetchRoutes'
import { request } from '@/api'
import { PermissionsProvider } from '@/common/permissions/permissions'
import { AppShell } from './AppShell'

// Q-463: nút "Cần hỗ trợ" ở mọi màn nhân viên (menu trái và thanh trên), trừ Cảnh báo, Sự cố đã có nút ở đầu màn
describe('AppShell, nút Cần hỗ trợ', () => {
  function withPermissions(page, permissions) {
    const api = mockRoutes()
    api.on('GET', '/me/permissions', json(200, permissions))
    api.on('GET', '/me', json(200, { roles: ['AC-06'] }))
    api.on('GET', '/me/notifications', json(200, { unreadCount: 0, unacknowledgedUrgentCount: 0, items: [] }))
    api.on('GET', '/incident-floors', json(200, [{ id: 7, name: 'Tầng 1', current: true }]))
    const onPageChange = vi.fn()
    render(
      <PermissionsProvider>
        <AppShell
          role="NURSING_STAFF"
          hasFunction={() => true}
          onRoleChange={() => {}}
          session={{ accountId: 1, fullName: 'Lê Thu Hà' }}
          page={page}
          onPageChange={onPageChange}
        >
          <p>Nội dung</p>
        </AppShell>
      </PermissionsProvider>,
    )
    return { api, onPageChange }
  }
  const ASSIST = [{ function: 'EMERGENCY_ASSIST_BUTTON', operation: 'CREATE' }]

  it('coQuyen_nutOMenuVaThanhTren_bamMoHopGui', async () => {
    withPermissions('care-tasks', ASSIST)
    const buttons = await screen.findAllByRole('button', { name: 'Cần hỗ trợ' })
    expect(buttons).toHaveLength(2)
    expect(within(screen.getByRole('banner')).getByRole('button', { name: 'Cần hỗ trợ' })).toBeTruthy()
    fireEvent.click(buttons[0])
    expect(await screen.findByRole('dialog', { name: 'Cần hỗ trợ' })).toBeTruthy()
  })

  it('khongCoQuyen_hoacManCanhBao_khongCoNut', async () => {
    const { api } = withPermissions('care-tasks', [])
    await waitFor(() => expect(api.calls('GET', '/me/permissions')).toHaveLength(1))
    expect(screen.queryByRole('button', { name: 'Cần hỗ trợ' })).toBeNull()
    cleanup()

    const alerts = withPermissions('alerts', ASSIST)
    await waitFor(() => expect(alerts.api.calls('GET', '/me/permissions')).toHaveLength(1))
    // Quyền đã tải (mục menu theo quyền đã lọc lại) mà vẫn không có nút
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(screen.queryByRole('button', { name: 'Cần hỗ trợ' })).toBeNull()
  })
})

// Khung chung (DESIGN.md 5, 10): dưới 768px thanh trên gọn (nút mở menu, tên màn, ảnh đại diện vai trò), menu mở
// thành ngăn kéo; khối người dùng không cắt tên. jsdom không áp CSS nên thanh trên và menu trái cùng có trong DOM.

afterEach(() => {
  vi.unstubAllGlobals()
  localStorage.clear()
})

function shell(props = {}) {
  const onPageChange = vi.fn()
  render(
    <AppShell
      role="NURSING_STAFF"
      hasFunction={() => true}
      onRoleChange={() => {}}
      page="residents"
      onPageChange={onPageChange}
      {...props}
    >
      <p>Nội dung</p>
    </AppShell>,
  )
  return { onPageChange }
}

describe('AppShell', () => {
  // 000 T120 (FR-073): mục Tổng quan có số việc đang chờ bạn (total của GET /me/work-items); bản mẫu không gọi API
  it('dangNhapThat_mucTongQuanCoSoViecChoBan', async () => {
    const api = mockRoutes()
    api.on('GET', '/me/notifications', json(200, { unreadCount: 0, unacknowledgedUrgentCount: 0, items: [] }))
    api.on('GET', '/me/work-items', json(200, { total: 2, items: [] }))
    shell({ role: 'NURSING_HOME_MANAGER', session: { accountId: 1, fullName: 'Nguyễn Minh Quân' } })
    expect((await screen.findAllByRole('button', { name: 'Tổng quan, 2 việc chờ bạn' })).length).toBeGreaterThan(0)
    cleanup()

    const demo = mockRoutes()
    shell({ role: 'NURSING_HOME_MANAGER' })
    expect(demo.calls('GET', '/me/work-items')).toHaveLength(0)
  })

  // Q-515: làm xong hoặc trả lại một việc ngay trên màn đang mở thì số việc chờ cập nhật luôn, không chờ một phút
  it('lenhGhiThanhCong_taiLaiSoViecChoBanNgay', async () => {
    const api = mockRoutes()
    api.on('GET', '/me/notifications', json(200, { unreadCount: 0, unacknowledgedUrgentCount: 0, items: [] }))
    api.on('GET', '/me/work-items', json(200, { total: 1, items: [] }))
    api.on('POST', '/medication-reconciliations/4/return', json(200, {}))
    shell({ role: 'NURSING_HOME_MANAGER', session: { accountId: 1, fullName: 'Nguyễn Minh Quân' } })
    expect((await screen.findAllByRole('button', { name: 'Tổng quan, 1 việc chờ bạn' })).length).toBeGreaterThan(0)

    api.on('GET', '/me/work-items', json(200, { total: 0, items: [] }))
    await request('POST', '/medication-reconciliations/{id}/return', { path: { id: 4 }, body: { reason: 'x' } })
    await waitFor(() => expect(screen.queryAllByRole('button', { name: /việc chờ bạn/ })).toHaveLength(0))
  })

  // Kiểm thử 2026-12-08: số đã 99+ thì không thấy thông báo mới; lần tải đầu không hiện, lần sau có thông báo mới thì hiện
  it('thongBaoMoi_hienHopNoi_bamXemMoManThongBao', async () => {
    const api = mockRoutes()
    const note = (id, title) => ({ id, title, level: 'MEDIUM', status: 'SENT' })
    api.on('GET', '/me/notifications', json(200, { unreadCount: 120, unacknowledgedUrgentCount: 0, items: [note(10, 'Cũ')] }))
    const { onPageChange } = shell({ role: 'FLOOR_MANAGER', session: { accountId: 19, fullName: 'Phan Văn Hùng' } })
    await waitFor(() => expect(api.calls('GET', '/me/notifications')).toHaveLength(1))
    expect(screen.queryByRole('status', { name: 'Thông báo mới' })).not.toBeInTheDocument()

    const title = 'Ngô Thị Hà bàn giao 2 việc còn lại, chờ Trưởng tầng duyệt'
    api.on(
      'GET',
      '/me/notifications',
      json(200, { unreadCount: 121, unacknowledgedUrgentCount: 0, items: [note(11, title), note(10, 'Cũ')] }),
    )
    fireEvent.focus(window)
    const toast = await screen.findByRole('status', { name: 'Thông báo mới' })
    expect(toast).toHaveTextContent(title)
    fireEvent.click(within(toast).getByRole('button', { name: 'Xem thông báo' }))
    expect(onPageChange).toHaveBeenCalledWith('notifications')
    expect(screen.queryByRole('status', { name: 'Thông báo mới' })).not.toBeInTheDocument()
  })

  // PER-12: thông báo mới tới qua luồng trực tiếp thì mọi màn tải lại ngay; màn Thông báo tự nghe nên khung không mở thêm
  it('thongBaoMoiQuaSSE_taiLaiNgayOManKhac_khongMoThemOManThongBao', async () => {
    const opened = []
    const listeners = {}
    class FakeEventSource {
      constructor(url) {
        opened.push(url)
      }
      addEventListener(name, fn) {
        listeners[name] = fn
      }
      close() {}
    }
    vi.stubGlobal('EventSource', FakeEventSource)
    const api = mockRoutes()
    api.on('GET', '/me/notifications', json(200, { unreadCount: 1, unacknowledgedUrgentCount: 0, items: [] }))
    const session = { accountId: 19, fullName: 'Phan Văn Hùng' }
    shell({ role: 'FLOOR_MANAGER', page: 'residents', session })
    await waitFor(() => expect(api.calls('GET', '/me/notifications')).toHaveLength(1))

    listeners.notification()

    await waitFor(() => expect(api.calls('GET', '/me/notifications')).toHaveLength(2))
    expect(opened).toEqual(['/api/v1/notifications/stream?backgroundRefresh=true'])
    cleanup()
    opened.length = 0

    shell({ role: 'FLOOR_MANAGER', page: 'notifications', session })
    await waitFor(() => expect(api.calls('GET', '/me/notifications')).toHaveLength(3))
    expect(opened).toEqual([])
    vi.unstubAllGlobals()
  })

  // Đổi màn chỉ tải lại số chưa xem, không đóng rồi mở lại luồng; chỉ vào hoặc rời màn Thông báo mới đổi luồng
  it('doiMan_khongMoLaiLuong_chiVaoRoiManThongBaoMoDong', async () => {
    const opened = []
    let closed = 0
    class FakeEventSource {
      constructor(url) {
        opened.push(url)
      }
      addEventListener() {}
      close() {
        closed += 1
      }
    }
    vi.stubGlobal('EventSource', FakeEventSource)
    const api = mockRoutes()
    api.on('GET', '/me/notifications', json(200, { unreadCount: 0, unacknowledgedUrgentCount: 0, items: [] }))
    const props = {
      role: 'FLOOR_MANAGER',
      hasFunction: () => true,
      onRoleChange: () => {},
      onPageChange: () => {},
      session: { accountId: 19, fullName: 'Phan Văn Hùng' },
    }
    const tree = (page) => (
      <AppShell {...props} page={page}>
        <p>Nội dung</p>
      </AppShell>
    )
    const { rerender } = render(tree('residents'))
    await waitFor(() => expect(api.calls('GET', '/me/notifications')).toHaveLength(1))
    expect(opened).toHaveLength(1)

    rerender(tree('care-tasks'))
    rerender(tree('medication'))
    await waitFor(() => expect(api.calls('GET', '/me/notifications')).toHaveLength(3))
    expect(opened).toHaveLength(1)
    expect(closed).toBe(0)

    rerender(tree('notifications'))
    await waitFor(() => expect(api.calls('GET', '/me/notifications')).toHaveLength(4))
    expect(closed).toBe(1)
    expect(opened).toHaveLength(1)

    rerender(tree('residents'))
    await waitFor(() => expect(opened).toHaveLength(2))
    vi.unstubAllGlobals()
  })

  it('đăng nhập thật thì mục Thông báo có số chưa xem; bản mẫu không gọi API', async () => {
    const api = mockRoutes()
    api.on('GET', '/me/notifications', json(200, { unreadCount: 3, unacknowledgedUrgentCount: 0, items: [] }))
    shell({ role: 'NURSING_HOME_MANAGER', session: { accountId: 1, fullName: 'Nguyễn Minh Quân' } })
    expect((await screen.findAllByRole('button', { name: 'Thông báo, 3 chưa xem' })).length).toBeGreaterThan(0)
    expect(api.calls('GET', '/me/notifications')[0][0]).toContain('unread=true')
    cleanup()

    const demo = mockRoutes()
    shell({ role: 'NURSING_HOME_MANAGER' })
    expect(screen.getAllByRole('button', { name: 'Thông báo' }).length).toBeGreaterThan(0)
    expect(demo.calls('GET', '/me/notifications')).toHaveLength(0)
  })

  it('thanh trên có nút mở menu và tên màn đang mở', () => {
    shell()
    const bar = screen.getByRole('banner')
    expect(within(bar).getByRole('button', { name: 'Mở menu' })).toBeTruthy()
    expect(within(bar).getByText('Người cao tuổi')).toBeTruthy()
  })

  it('nút mở menu mở ngăn kéo có các mục menu; chọn mục thì chuyển màn và đóng ngăn kéo', async () => {
    const { onPageChange } = shell()
    fireEvent.click(screen.getByRole('button', { name: 'Mở menu' }))

    const drawer = await screen.findByRole('dialog', { name: 'Menu' })
    fireEvent.click(within(drawer).getByRole('button', { name: 'Chăm sóc hằng ngày' }))
    fireEvent.click(await within(drawer).findByRole('button', { name: 'Checklist ca' }))

    expect(onPageChange).toHaveBeenCalledWith('care-tasks')
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Menu' })).toBeNull())
  })

  it('bấm tên nhóm thì hiện, bấm lần nữa thì ẩn các mục con; nút nhóm có aria-expanded', async () => {
    shell()
    const sidebar = screen.getByRole('navigation', { name: 'Menu chính' })
    const group = within(sidebar).getByRole('button', { name: 'Thuốc và sức khỏe' })

    expect(group).toHaveAttribute('aria-expanded', 'false')
    expect(within(sidebar).queryByRole('button', { name: 'Lịch đo và ngưỡng' })).toBeNull()

    fireEvent.click(group)
    expect(group).toHaveAttribute('aria-expanded', 'true')
    expect(await within(sidebar).findByRole('button', { name: 'Lịch đo và ngưỡng' })).toBeTruthy()
    expect(within(sidebar).queryByRole('button', { name: 'Danh mục sức khỏe' })).toBeNull()
    expect(within(sidebar).queryByRole('button', { name: 'Danh mục thuốc' })).toBeNull()

    fireEvent.click(group)
    expect(group).toHaveAttribute('aria-expanded', 'false')
    await waitFor(() => expect(within(sidebar).queryByRole('button', { name: 'Lịch đo và ngưỡng' })).toBeNull())
  })

  // Chủ dự án 2026-11-29: khối đầu cố định Tổng quan, Báo cáo, Thông báo; bỏ nhóm ghim "Việc chính", mục ở đúng nhóm
  it('khoiDauCoDinh_tongQuanBaoCaoThongBao_mucVeDungNhom', () => {
    shell({ page: 'medication' })
    const sidebar = screen.getByRole('navigation', { name: 'Menu chính' })

    expect(
      within(sidebar)
        .getAllByRole('button')
        .slice(0, 3)
        .map((b) => b.textContent),
    ).toEqual(['Tổng quan', 'Báo cáo', 'Thông báo'])
    expect(within(sidebar).queryByRole('region', { name: 'Việc chính' })).toBeNull()
    expect(within(sidebar).getByRole('button', { name: 'Thuốc và sức khỏe' })).toHaveAttribute('aria-expanded', 'true')
    expect(within(sidebar).getByRole('button', { name: 'Phát thuốc' })).toHaveAttribute('aria-current', 'page')
    expect(within(sidebar).queryByRole('button', { name: 'Chờ xem lại' })).toBeNull()
  })

  it('nhóm chứa trang đang mở thì mở sẵn', () => {
    shell({ page: 'measurement-schedules' })
    const sidebar = screen.getByRole('navigation', { name: 'Menu chính' })

    expect(within(sidebar).getByRole('button', { name: 'Thuốc và sức khỏe' })).toHaveAttribute('aria-expanded', 'true')
    expect(within(sidebar).getByRole('button', { name: 'Lịch đo và ngưỡng' })).toHaveAttribute('aria-current', 'page')
    expect(within(sidebar).getByRole('button', { name: 'Chăm sóc hằng ngày' })).toHaveAttribute(
      'aria-expanded',
      'false',
    )
  })

  it('bản mẫu: menu chỉ có nhóm, mục của vai trò đang chọn', () => {
    shell({ role: 'KITCHEN_STAFF', hasFunction: null, page: 'nutrition' })
    const sidebar = screen.getByRole('navigation', { name: 'Menu chính' })

    expect(within(sidebar).getByRole('button', { name: 'Dinh dưỡng, bữa ăn' })).toBeTruthy()
    expect(within(sidebar).queryByRole('button', { name: 'Chăm sóc hằng ngày' })).toBeNull()
    expect(within(sidebar).queryByRole('button', { name: 'Chế độ ăn từng người' })).toBeNull()
  })

  // Chủ dự án 2026-12-14: nhóm chỉ còn một mục sau khi lọc theo quyền thì hiện thẳng mục, không có tên nhóm
  it('nhomChiMotMuc_hienThangMuc_khongCoNutNhom', () => {
    localStorage.clear()
    shell({ role: 'KITCHEN_STAFF', hasFunction: null, page: 'nutrition' })
    const sidebar = screen.getByRole('navigation', { name: 'Menu chính' })

    expect(within(sidebar).queryByRole('button', { name: 'Thuốc và sức khỏe' })).toBeNull()
    expect(within(sidebar).getByRole('button', { name: 'Sự cố' })).toBeTruthy()
    expect(within(sidebar).getByRole('button', { name: 'Tài sản, mua sắm' })).toBeTruthy()
  })

  it('nhớ nhóm đã mở theo trình duyệt; không đọc ghi được localStorage thì vẫn chạy', () => {
    localStorage.clear()
    shell()
    fireEvent.click(
      within(screen.getByRole('navigation', { name: 'Menu chính' })).getByRole('button', { name: 'Nhân sự, ca trực' }),
    )
    cleanup()

    shell()
    expect(
      within(screen.getByRole('navigation', { name: 'Menu chính' })).getByRole('button', { name: 'Nhân sự, ca trực' }),
    ).toHaveAttribute('aria-expanded', 'true')
    cleanup()

    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    shell()
    const group = within(screen.getByRole('navigation', { name: 'Menu chính' })).getByRole('button', {
      name: 'Nhân sự, ca trực',
    })
    expect(group).toHaveAttribute('aria-expanded', 'false')
    fireEvent.click(group)
    expect(group).toHaveAttribute('aria-expanded', 'true')
    vi.restoreAllMocks()
    localStorage.clear()
  })

  it('khối người dùng có nút Tài khoản của tôi, cả bản mẫu và phiên thật; đang mở thì aria-current', () => {
    const { onPageChange } = shell({ hasFunction: null })
    fireEvent.click(screen.getByRole('button', { name: 'Tài khoản của tôi' }))
    expect(onPageChange).toHaveBeenCalledWith('my-account')
    cleanup()

    shell({ page: 'my-account', session: { accountId: 9, fullName: 'Trần Thu Hà' }, onLogout: () => {} })
    expect(screen.getByRole('button', { name: 'Tài khoản của tôi' })).toHaveAttribute('aria-current', 'page')
    expect(within(screen.getByRole('banner')).getByText('Tài khoản của tôi')).toBeTruthy()
  })

  it('khối người dùng không cắt tên tài khoản', () => {
    shell({ session: { accountId: 9, fullName: 'Nguyễn Thị Phương Thảo' }, onLogout: () => {} })
    const name = screen.getAllByText('Nguyễn Thị Phương Thảo')[0]
    expect(name.className).not.toContain('truncate')
  })
})

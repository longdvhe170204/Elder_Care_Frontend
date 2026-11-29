import { expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { json, mockRoutes } from '@/test/fetchRoutes'
import { NotificationsPage } from './NotificationsPage'

// Demo 2026-11-25: mở từ "Việc gửi tới bạn" của Tổng quan thì vào thẳng chi tiết thông báo đó
it('moTheoNotificationId_hienChiTietThongBao', async () => {
  const api = mockRoutes()
  api.on('GET', '/me/notifications', json(200, { unreadCount: 0, items: [] }))
  api.on(
    'GET',
    '/me/notifications/42',
    json(200, {
      id: 42,
      level: 'MEDIUM',
      title: 'Bảng chi phí kỳ cuối đã chốt',
      content: [{ informationType: 'COSTS', content: 'Tổng 1.550.000 đ, đã trừ vào số dư.' }],
      hiddenParts: [],
      status: 'VIEWED',
      sentAt: '2026-11-25T01:00:00Z',
    }),
  )
  render(<NotificationsPage role="OFFICE_STAFF" notificationId={42} />)
  expect(await screen.findByText('Tổng 1.550.000 đ, đã trừ vào số dư.')).toBeInTheDocument()
})

// Góp ý demo BF-10 (người dùng chốt 2026-11-30: chỉ hai màn phê duyệt, thông báo): màn rộng cũng mở chi tiết bằng popup giữa màn
it('chiTiet_manRong_laPopupGiuaMan', async () => {
  vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener() {}, removeEventListener() {} }))
  const api = mockRoutes()
  api.on('GET', '/me/notifications', json(200, { unreadCount: 0, items: [] }))
  api.on('GET', '/me/notifications/42', json(200, { id: 42, level: 'LOW', title: 'Hoàn số dư', content: [{ informationType: 'GENERAL', content: 'Hoàn số dư 94.077 đ' }], hiddenParts: [], status: 'VIEWED', sentAt: '2026-12-04T02:08:00Z' }))
  render(<NotificationsPage role="NURSING_HOME_MANAGER" notificationId={42} />)
  expect(await screen.findByRole('dialog')).toHaveTextContent('Hoàn số dư 94.077 đ')
  expect(screen.queryByRole('complementary')).toBeNull()
  vi.unstubAllGlobals()
})

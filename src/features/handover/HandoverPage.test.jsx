import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { json, mockRoutes, problem } from '@/test/fetchRoutes'
import { HandoverPage } from './HandoverPage'

let api, bundles
const bundle = (commands = []) => ({ key: '1-30-100', fromStaffId: 1, fromName: '[Người giao]', shiftId: 30,
  floorAreaId: 2, givenAt: '2035-04-01T01:00:00Z', mine: false, status: 'PENDING_APPROVAL',
  allowedCommands: commands, recipients: [{ staffId: 7, fullName: '[Điều dưỡng nhận]', role: 'NURSING_STAFF' }],
  items: [{ type: 'CARE_TASK', id: 8, title: 'Hỗ trợ ăn', status: 'DUE' }] })
beforeEach(() => {
  api = mockRoutes(); bundles = []
  api.on('GET', '/me/permissions', json(200, [{ function: 'SHIFT_HANDOVER', operation: 'VIEW' }]))
  api.on('GET', '/me/shifts', json(200, [{ id: 30, startsAt: '2035-04-01T00:00:00Z', endsAt: '2035-04-01T08:00:00Z', status: 'IN_PROGRESS', allowedCommands: ['createPersonalHandover'] }]))
  api.on('GET', '/personal-handovers', () => json(200, bundles))
})
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks() })

it('Q476_danhSach_hienBuocTiepTheoVaTrangThaiTungMuc', async () => {
  bundles = [bundle(['approve'])]
  render(<HandoverPage />)
  expect(await screen.findByText('Cần duyệt và chỉ định')).toBeVisible()
  fireEvent.click(screen.getByRole('button', { name: 'Mở đơn của [Người giao]' }))
  expect(await screen.findByText('Hỗ trợ ăn')).toBeVisible()
  expect(screen.getByText('Đến hạn')).toBeVisible()
})

it('Q476_giao_guiDonChoTruongTang_khongGoiBanGiaoCuoiCa', async () => {
  api.on('POST', '/shifts/30/personal-handover', () => { bundles = [{ ...bundle(['cancel']), mine: true }]; return json(201, bundles[0]) })
  render(<HandoverPage />)
  fireEvent.click(await screen.findByRole('button', { name: 'Bàn giao việc còn lại' }))
  expect(await screen.findByText('Đã gửi đơn, chờ Trưởng tầng duyệt và chỉ định người nhận.')).toBeVisible()
  expect(api.calls('POST', '/shifts/30/handovers')).toHaveLength(0)
})

it('Q476_truongTangChonNguoiRoiDuyet_chuaNhan', async () => {
  bundles = [bundle(['approve'])]
  api.on('POST', '/personal-handovers/1-30-100/approve', (_url, init) => {
    expect(JSON.parse(init.body)).toEqual({ staffId: 7 })
    bundles = [{ ...bundles[0], status: 'APPROVED', assignedStaffId: 7, assignedName: '[Điều dưỡng nhận]', allowedCommands: [] }]
    return new Response(null, { status: 200 })
  })
  render(<HandoverPage />)
  fireEvent.click(await screen.findByRole('button', { name: 'Mở đơn của [Người giao]' }))
  fireEvent.change(await screen.findByLabelText('Người nhận bàn giao'), { target: { value: '7' } })
  fireEvent.click(screen.getByRole('button', { name: 'Duyệt và chỉ định' }))
  expect(await screen.findByText('Đã duyệt, chờ người được chỉ định nhận.')).toBeVisible()
  expect(api.calls('POST', '/personal-handovers/1-30-100/receive')).toHaveLength(0)
})

it('Q476_chiHienNhanTheoLenhBackend_vaLoiGiuDon', async () => {
  bundles = [{ ...bundle(['receive']), status: 'APPROVED', assignedStaffId: 7, assignedName: '[Điều dưỡng nhận]' }]
  api.on('POST', '/personal-handovers/1-30-100/receive', problem(409, 'CONDITION_NOT_MET', { detail: 'Chứng chỉ đã hết hạn' }))
  render(<HandoverPage />)
  fireEvent.click(await screen.findByRole('button', { name: 'Mở đơn của [Người giao]' }))
  fireEvent.click(await screen.findByRole('button', { name: 'Nhận bàn giao' }))
  await waitFor(() => expect(api.calls('POST', '/personal-handovers/1-30-100/receive')).toHaveLength(1))
  expect(await screen.findByRole('button', { name: 'Nhận bàn giao' })).toBeVisible()
})

it('Q476_chuaDuyetKhongHienNhan_vaMatMangKhongGuiLenh', async () => {
  bundles = [bundle(['approve'])]
  vi.spyOn(window.navigator, 'onLine', 'get').mockReturnValue(false)
  render(<HandoverPage />)
  fireEvent.click(await screen.findByRole('button', { name: 'Mở đơn của [Người giao]' }))
  expect(screen.queryByRole('button', { name: 'Nhận bàn giao' })).not.toBeInTheDocument()
  fireEvent.change(screen.getByLabelText('Người nhận bàn giao'), { target: { value: '7' } })
  fireEvent.click(screen.getByRole('button', { name: 'Duyệt và chỉ định' }))
  expect(await screen.findByText('Kết nối mạng rồi thực hiện lại lệnh bàn giao.')).toBeVisible()
  expect(api.calls('POST', '/personal-handovers/1-30-100/approve')).toHaveLength(0)
})

it('chiTaiCaQuanhHomNay_khongTaiCaThang', async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2035-04-01T20:00:00Z')) // 02/04/2035 03:00 giờ Việt Nam
  render(<HandoverPage />)
  expect(await screen.findByRole('button', { name: 'Bàn giao việc còn lại' })).toBeVisible()
  const [url] = api.calls('GET', '/me/shifts')[0]
  const query = new URL(url, 'http://localhost').searchParams
  // Từ hôm qua: ca đêm bắt đầu hôm trước vẫn có; đến hết hôm nay
  expect([query.get('from'), query.get('to')]).toEqual(['2035-04-01', '2035-04-03'])
  vi.useRealTimers()
})

// Kiểm thử BF 2026-12-10: nhận xong thì đơn rời danh sách chờ; khung chi tiết đóng lại, không còn mở trống
it('Q476_nhanXong_dongKhungChiTiet_hienThongBao', async () => {
  bundles = [{ ...bundle(['receive']), status: 'APPROVED', assignedStaffId: 7, assignedName: '[Điều dưỡng nhận]' }]
  api.on('POST', '/personal-handovers/1-30-100/receive', () => { bundles = []; return new Response(null, { status: 200 }) })
  render(<HandoverPage />)
  fireEvent.click(await screen.findByRole('button', { name: 'Mở đơn của [Người giao]' }))
  fireEvent.click(await screen.findByRole('button', { name: 'Nhận bàn giao' }))
  expect(await screen.findByText('Đã nhận bàn giao và chuyển trách nhiệm.')).toBeVisible()
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  expect(screen.getByText('Không có đơn bàn giao đang chờ.')).toBeVisible()
})

it('Q476_nguoiGiaoDaHuy_duyetBiChan_taiLaiBoDonCu', async () => {
  bundles = [bundle(['approve'])]
  api.on('POST', '/personal-handovers/1-30-100/approve', () => {
    bundles = []
    return problem(409, 'CONDITION_NOT_MET', { detail: 'Đơn đã nhận hoặc đã hủy' })
  })
  render(<HandoverPage />)
  fireEvent.click(await screen.findByRole('button', { name: 'Mở đơn của [Người giao]' }))
  fireEvent.change(await screen.findByLabelText('Người nhận bàn giao'), { target: { value: '7' } })
  fireEvent.click(screen.getByRole('button', { name: 'Duyệt và chỉ định' }))
  expect(await screen.findByText('Đơn đã nhận hoặc đã hủy')).toBeVisible()
  expect(await screen.findByText('Không có đơn bàn giao đang chờ.')).toBeVisible()
  expect(screen.queryByRole('button', { name: 'Duyệt và chỉ định' })).toBeNull()
})

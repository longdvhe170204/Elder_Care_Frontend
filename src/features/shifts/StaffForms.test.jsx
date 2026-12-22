import { beforeEach, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { json, mockRoutes } from '@/test/fetchRoutes'
import { StaffProfileForm } from './StaffForms'
// Q-473 (008 FR-001d): thêm nhân viên có thể tạo luôn tài khoản; mật khẩu tạm chỉ hiện một lần.
let api
const DEPARTMENTS = [{ id: 2, name: 'Y tế', active: true }]
beforeEach(() => {
  api = mockRoutes()
})
function fill(position) {
  fireEvent.change(screen.getByLabelText('Họ tên'), { target: { value: 'Trần Thu Hà' } })
  fireEvent.change(screen.getByLabelText('Chức danh'), { target: { value: position } })
}
it('Q_473_chuaChonChucDanh_khongCoOTaoTaiKhoan', () => {
  render(<StaffProfileForm departments={DEPARTMENTS} onDone={vi.fn()} />)
  expect(screen.queryByRole('checkbox', { name: 'Tạo tài khoản' })).not.toBeInTheDocument()
  fill('Điều dưỡng')
  // Q-493: không còn ô tên đăng nhập; mặc định tạo tài khoản, tên do hệ thống sinh
  expect(screen.getByRole('checkbox', { name: 'Tạo tài khoản' })).toBeChecked()
  expect(screen.queryByLabelText('Tên đăng nhập')).not.toBeInTheDocument()
})
it('Q_473_taoKemTaiKhoan_hienTenDangNhapVaMatKhauTam', async () => {
  api.on(
    'POST',
    '/staff',
    json(201, { id: 9, account: { accountId: 4, username: 'dd.ha', temporaryPassword: 'Tam12345abcd' } }),
  )
  const done = vi.fn()
  render(<StaffProfileForm departments={DEPARTMENTS} onDone={done} />)
  fill('Điều dưỡng')
  fireEvent.change(screen.getByLabelText('Bộ phận'), { target: { value: '2' } })
  fireEvent.click(screen.getByRole('button', { name: 'Lưu hồ sơ và tạo tài khoản' }))
  expect(await screen.findByTestId('temporary-password')).toHaveTextContent('Tam12345abcd')
  expect(screen.getByText(/Tên đăng nhập: dd\.ha\./)).toBeVisible()
  const body = JSON.parse(api.calls('POST', '/staff')[0][1].body)
  expect(body).toMatchObject({ fullName: 'Trần Thu Hà', position: 'Điều dưỡng', departmentId: 2, createAccount: true })
  expect(body.username).toBeUndefined()
  expect(done).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole('button', { name: 'Xong' }))
  expect(done).toHaveBeenCalled()
})
it('Q_473_boChonTaoTaiKhoan_chiTaoHoSo', async () => {
  api.on('POST', '/staff', json(201, { id: 9, account: null }))
  const done = vi.fn()
  render(<StaffProfileForm departments={DEPARTMENTS} onDone={done} />)
  fill('Điều dưỡng')
  fireEvent.click(screen.getByRole('checkbox', { name: 'Tạo tài khoản' }))
  fireEvent.click(screen.getByRole('button', { name: 'Lưu hồ sơ' }))
  await waitFor(() => expect(done).toHaveBeenCalled())
  expect(JSON.parse(api.calls('POST', '/staff')[0][1].body).createAccount).toBeUndefined()
})
it('Q_474_themNhanVien_chiChonChucDanhDungHeThong', () => {
  render(<StaffProfileForm departments={DEPARTMENTS} onDone={vi.fn()} />)
  const select = screen.getByLabelText('Chức danh')
  expect(select.tagName).toBe('SELECT')
  expect(screen.getByRole('option', { name: 'Điều dưỡng' })).toBeInTheDocument()
  expect(screen.queryByRole('group', { name: 'Chỉ có hồ sơ' })).not.toBeInTheDocument()
  for (const name of ['Bảo vệ', 'Lái xe', 'Nhân viên vệ sinh', 'Khác (nhập tay)']) {
    expect(screen.queryByRole('option', { name })).not.toBeInTheDocument()
  }
})
it('Q_474_suaHoSo_giuChucDanhCuVaChoNhapTay', () => {
  render(<StaffProfileForm person={{ id: 9, position: 'Bảo vệ' }} departments={DEPARTMENTS} onDone={vi.fn()} />)
  const select = screen.getByLabelText('Chức danh')
  expect(select).toHaveValue('Bảo vệ')
  expect(screen.getByRole('option', { name: 'Lái xe' })).toBeInTheDocument()
  fireEvent.change(select, { target: { value: 'OTHER' } })
  fireEvent.change(screen.getByLabelText('Chức danh khác'), { target: { value: 'Thủ kho' } })
  expect(screen.queryByRole('checkbox', { name: 'Tạo tài khoản' })).not.toBeInTheDocument()
})
it('Q_474_kenhDaCauHinh_oGuiTinBatSan_vaBaoDaGui', async () => {
  api.on('GET', '/auth/password-reset/availability', json(200, { available: true }))
  api.on(
    'POST',
    '/staff',
    json(201, {
      id: 9,
      account: { accountId: 4, username: 'dd.ha', temporaryPassword: 'Tam12345abcd', smsSent: true },
    }),
  )
  render(<StaffProfileForm departments={DEPARTMENTS} onDone={vi.fn()} />)
  fill('Điều dưỡng')
  fireEvent.change(screen.getByLabelText('Bộ phận'), { target: { value: '2' } })
  fireEvent.change(screen.getByLabelText('Số điện thoại'), { target: { value: '0900000502' } })
  const sms = await screen.findByRole('checkbox', { name: 'Gửi tài khoản qua tin nhắn' })
  expect(sms).toBeChecked()
  fireEvent.click(screen.getByRole('button', { name: 'Lưu hồ sơ và tạo tài khoản' }))
  expect(await screen.findByText(/Đã gửi tên đăng nhập và mật khẩu tạm qua tin nhắn tới 0900000502/)).toBeVisible()
  expect(JSON.parse(api.calls('POST', '/staff')[0][1].body).sendSms).toBe(true)
})
it('Q_474_guiKhongDuoc_baoGiaoTrucTiep', async () => {
  api.on('GET', '/auth/password-reset/availability', json(200, { available: true }))
  api.on(
    'POST',
    '/staff',
    json(201, {
      id: 9,
      account: { accountId: 4, username: 'dd.ha', temporaryPassword: 'Tam12345abcd', smsSent: false },
    }),
  )
  render(<StaffProfileForm departments={DEPARTMENTS} onDone={vi.fn()} />)
  fill('Điều dưỡng')
  fireEvent.change(screen.getByLabelText('Bộ phận'), { target: { value: '2' } })
  await screen.findByRole('checkbox', { name: 'Gửi tài khoản qua tin nhắn' })
  fireEvent.click(screen.getByRole('button', { name: 'Lưu hồ sơ và tạo tài khoản' }))
  expect(await screen.findByText(/Chưa gửi được tin nhắn/)).toBeVisible()
})
it('Q_462_ganTaiKhoanCoSan_baoDungMatKhauDangCo_khongHienMatKhauTam', async () => {
  api.on('GET', '/auth/password-reset/availability', json(200, { available: true }))
  api.on(
    'POST',
    '/staff',
    json(201, { id: 9, account: { accountId: 4, username: '0900000502', temporaryPassword: null, smsSent: false } }),
  )
  render(<StaffProfileForm departments={DEPARTMENTS} onDone={vi.fn()} />)
  fill('Điều dưỡng')
  fireEvent.change(screen.getByLabelText('Bộ phận'), { target: { value: '2' } })
  await screen.findByRole('checkbox', { name: 'Gửi tài khoản qua tin nhắn' })
  fireEvent.click(screen.getByRole('button', { name: 'Lưu hồ sơ và tạo tài khoản' }))
  expect(await screen.findByText(/gắn vào tài khoản 0900000502 có sẵn.*mật khẩu đang dùng/)).toBeVisible()
  expect(screen.queryByTestId('temporary-password')).not.toBeInTheDocument()
  expect(screen.queryByText(/Chưa gửi được tin nhắn/)).not.toBeInTheDocument()
})
it('Q_474_kenhChuaCauHinh_khongCoOGuiTin', async () => {
  api.on('GET', '/auth/password-reset/availability', json(200, { available: false }))
  api.on(
    'POST',
    '/staff',
    json(201, { id: 9, account: { accountId: 4, username: 'dd.ha', temporaryPassword: 'x', smsSent: false } }),
  )
  render(<StaffProfileForm departments={DEPARTMENTS} onDone={vi.fn()} />)
  fill('Điều dưỡng')
  fireEvent.change(screen.getByLabelText('Bộ phận'), { target: { value: '2' } })
  await waitFor(() => expect(api.calls('GET', '/auth/password-reset/availability')).toHaveLength(1))
  expect(screen.queryByRole('checkbox', { name: 'Gửi tài khoản qua tin nhắn' })).not.toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Lưu hồ sơ và tạo tài khoản' }))
  await screen.findByTestId('temporary-password')
  expect(JSON.parse(api.calls('POST', '/staff')[0][1].body).sendSms).toBe(false)
  expect(screen.queryByText(/Chưa gửi được tin nhắn/)).not.toBeInTheDocument()
})
it('Q_528_dieuDuongChonTangLamViec_guiWorkFloorId', async () => {
  api.on('POST', '/staff', json(201, { id: 9, account: null }))
  const done = vi.fn()
  const floors = [{ id: 31, name: 'Tầng 3 (Nhà A)' }]
  render(<StaffProfileForm departments={DEPARTMENTS} floors={floors} onDone={done} />)
  fill('Kế toán')
  expect(screen.queryByLabelText('Tầng làm việc')).not.toBeInTheDocument()
  fill('Nhân viên chăm sóc')
  fireEvent.change(screen.getByLabelText('Tầng làm việc'), { target: { value: '31' } })
  fireEvent.click(screen.getByRole('checkbox', { name: 'Tạo tài khoản' }))
  fireEvent.click(screen.getByRole('button', { name: 'Lưu hồ sơ' }))
  await waitFor(() => expect(done).toHaveBeenCalled())
  expect(JSON.parse(api.calls('POST', '/staff')[0][1].body).workFloorId).toBe(31)
})
it('tangDaNgung_khongHienKhiThem_conHienKhiHoSoDangGan', () => {
  const floors = [
    { id: 31, name: 'Tầng 3 (Nhà A)', status: 'ACTIVE' },
    { id: 41, name: 'Tầng 1 (Nhà B)', status: 'INACTIVE' },
    { id: 42, name: 'Tầng 2 (Nhà B)', status: 'INACTIVE' },
  ]
  const names = () => [...screen.getByLabelText('Tầng làm việc').options].map((o) => o.textContent)
  const { unmount } = render(<StaffProfileForm departments={DEPARTMENTS} floors={floors} onDone={vi.fn()} />)
  fill('Điều dưỡng')
  expect(names()).toEqual(['Chưa có tầng', 'Tầng 3 (Nhà A)'])
  unmount()
  const person = { id: 9, fullName: 'Lê Thị Hà', position: 'Điều dưỡng', workFloorId: 41 }
  render(<StaffProfileForm person={person} departments={DEPARTMENTS} floors={floors} onDone={vi.fn()} />)
  expect(names()).toEqual(['Chưa có tầng', 'Tầng 3 (Nhà A)', 'Tầng 1 (Nhà B), đã ngừng'])
})

import { beforeEach, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { json, mockRoutes } from '@/test/fetchRoutes'
import { StaffProfileForm } from './StaffForms'
// Q-465 (008 FR-001d): thêm nhân viên có thể tạo luôn tài khoản; mật khẩu tạm chỉ hiện một lần.
let api
const DEPARTMENTS = [{ id: 2, name: 'Y tế', active: true }]
beforeEach(() => {
  api = mockRoutes()
})
function fill(position) {
  fireEvent.change(screen.getByLabelText('Họ tên'), { target: { value: 'Trần Thu Hà' } })
  fireEvent.change(screen.getByLabelText('Chức danh'), { target: { value: position } })
}
it('Q_465_chucDanhKhongDungHeThong_khongCoOTenDangNhap', () => {
  render(<StaffProfileForm departments={DEPARTMENTS} onDone={vi.fn()} />)
  fill('Bảo vệ')
  expect(screen.queryByLabelText('Tên đăng nhập')).not.toBeInTheDocument()
  fill('Điều dưỡng')
  expect(screen.getByLabelText('Tên đăng nhập')).toBeVisible()
})
it('Q_465_coTenDangNhap_taoKemTaiKhoan_hienMatKhauTam', async () => {
  api.on(
    'POST',
    '/staff',
    json(201, { id: 9, account: { accountId: 4, username: 'dd.ha', temporaryPassword: 'Tam12345abcd' } }),
  )
  const done = vi.fn()
  render(<StaffProfileForm departments={DEPARTMENTS} onDone={done} />)
  fill('Điều dưỡng')
  fireEvent.change(screen.getByLabelText('Bộ phận'), { target: { value: '2' } })
  fireEvent.change(screen.getByLabelText('Tên đăng nhập'), { target: { value: 'dd.ha' } })
  fireEvent.click(screen.getByRole('button', { name: 'Lưu hồ sơ và tạo tài khoản' }))
  expect(await screen.findByTestId('temporary-password')).toHaveTextContent('Tam12345abcd')
  const body = JSON.parse(api.calls('POST', '/staff')[0][1].body)
  expect(body).toMatchObject({ fullName: 'Trần Thu Hà', position: 'Điều dưỡng', departmentId: 2, username: 'dd.ha' })
  expect(done).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole('button', { name: 'Xong' }))
  expect(done).toHaveBeenCalled()
})
it('Q_465_khongNhapTenDangNhap_chiTaoHoSo', async () => {
  api.on('POST', '/staff', json(201, { id: 9, account: null }))
  const done = vi.fn()
  render(<StaffProfileForm departments={DEPARTMENTS} onDone={done} />)
  fill('Điều dưỡng')
  fireEvent.click(screen.getByRole('button', { name: 'Lưu hồ sơ' }))
  await waitFor(() => expect(done).toHaveBeenCalled())
  expect(JSON.parse(api.calls('POST', '/staff')[0][1].body).username).toBeUndefined()
})

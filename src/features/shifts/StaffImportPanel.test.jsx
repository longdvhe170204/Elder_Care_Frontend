import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { json, mockRoutes } from '@/test/fetchRoutes'
import { StaffImportPanel } from './StaffImportPanel'
let api
const FILE = new File(['xlsx'], 'staff.xlsx', {
  type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
})
const PREVIEW = {
  fileName: 'staff.xlsx',
  rowCount: 1,
  rows: [
    {
      rowNumber: 2,
      fullName: '[Nhân viên import]',
      position: 'Điều dưỡng',
      phoneNumber: '0901234567',
      startDate: '2026-10-25',
    },
  ],
  errors: [],
  canConfirm: true,
}
beforeEach(() => {
  api = mockRoutes()
})
afterEach(() => vi.unstubAllGlobals())
async function preview() {
  fireEvent.change(screen.getByLabelText('File Excel'), { target: { files: [FILE] } })
  fireEvent.click(screen.getByRole('button', { name: 'Xem trước' }))
  await screen.findByText('[Nhân viên import]')
}
it('FR_001b_loiTungCot_vaKhongChoXacNhan', async () => {
  api.on(
    'POST',
    '/staff/import/preview',
    json(200, {
      ...PREVIEW,
      canConfirm: false,
      errors: [
        {
          rowNumber: 2,
          column: 'phoneNumber',
          errorCode: 'DUPLICATE_STAFF_PROFILE',
          reason: 'Trùng số điện thoại với hồ sơ đã có',
          duplicateStaffId: 9,
        },
      ],
    }),
  )
  render(<StaffImportPanel />)
  await preview()
  expect(screen.getAllByText(/Trùng số điện thoại/)[0]).toBeVisible()
  expect(screen.getByRole('button', { name: 'Xác nhận nhập' })).toBeDisabled()
  expect(api.calls('POST', '/staff/import/preview')[0][1].body).toBeInstanceOf(FormData)
})
it('FR_001c_xacNhanGuiLaiFile_vaBaoSoHoSoDaTao', async () => {
  api.on('POST', '/staff/import/preview', json(200, PREVIEW))
  api.on('POST', '/staff/import/confirm', json(201, { createdProfileCount: 1, importBatchId: 3, staffIds: [9] }))
  const done = vi.fn()
  render(<StaffImportPanel onDone={done} />)
  await preview()
  fireEvent.click(screen.getByRole('button', { name: 'Xác nhận nhập' }))
  await waitFor(() => expect(done).toHaveBeenCalled())
  const call = api.calls('POST', '/staff/import/confirm')[0][1]
  expect(call.body.get('file')).toBe(FILE)
  expect(call.headers['Idempotency-Key']).toBeTruthy()
  expect(await screen.findByText(/Đã tạo 1 hồ sơ/)).toBeVisible()
})
it('FR_001b_xacNhan409HienLaiBangLoi_vaKhongBaoThanhCong', async () => {
  api.on('POST', '/staff/import/preview', json(200, PREVIEW))
  api.on(
    'POST',
    '/staff/import/confirm',
    json(409, {
      ...PREVIEW,
      canConfirm: false,
      errors: [{ rowNumber: 2, column: 'phoneNumber', reason: 'Số điện thoại vừa được sử dụng' }],
    }),
  )
  render(<StaffImportPanel />)
  await preview()
  fireEvent.click(screen.getByRole('button', { name: 'Xác nhận nhập' }))
  expect((await screen.findAllByText(/vừa được sử dụng/))[0]).toBeVisible()
  expect(screen.getByRole('button', { name: 'Xác nhận nhập' })).toBeDisabled()
})
it('Q_473_xemTruocHienBoPhan_khongCoCotTenDangNhap', async () => {
  api.on(
    'POST',
    '/staff/import/preview',
    json(200, {
      ...PREVIEW,
      rows: [{ ...PREVIEW.rows[0], department: 'Y tế', departmentId: 2, createsAccount: true }],
    }),
  )
  render(<StaffImportPanel />)
  await preview()
  // Q-493: tên đăng nhập do hệ thống sinh khi xác nhận, xem trước không có cột này
  expect(screen.queryByRole('columnheader', { name: 'Tên đăng nhập' })).toBeNull()
  expect(screen.getByRole('columnheader', { name: 'Bộ phận' })).toBeVisible()
  expect(screen.getByText('Y tế')).toBeVisible()
})
it('Q_473_xacNhanHienMatKhauTamMotLan_vaTaiDanhSach', async () => {
  api.on('POST', '/staff/import/preview', json(200, PREVIEW))
  api.on(
    'POST',
    '/staff/import/confirm',
    json(201, {
      createdProfileCount: 1,
      importBatchId: 3,
      staffIds: [9],
      accounts: [
        {
          rowNumber: 2,
          staffId: 9,
          fullName: 'Trần Thu Hà',
          username: '0901234567',
          temporaryPassword: 'Tam12345abcd',
        },
      ],
      accountsFile: btoa('xlsx-bytes'),
    }),
  )
  const created = vi.fn(() => 'blob:staff-accounts')
  URL.createObjectURL = created
  URL.revokeObjectURL = vi.fn()
  const names = []
  const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function () {
    names.push(this.download)
  })
  render(<StaffImportPanel onDone={vi.fn()} />)
  await preview()
  fireEvent.click(screen.getByRole('button', { name: 'Xác nhận nhập' }))
  expect(await screen.findByText(/Đã tạo 1 hồ sơ nhân viên, 1 tài khoản/)).toBeVisible()
  // Góp ý demo 2026-12-06: kết quả nhập hiện bằng hộp thoại; đóng hộp rồi xem bảng mật khẩu tạm
  fireEvent.click(within(await screen.findByRole('dialog', { name: 'Đã thực hiện' })).getByRole('button', { name: 'Đóng' }))
  const table = screen.getByRole('table', { name: 'Mật khẩu tạm của tài khoản vừa tạo' })
  expect(within(table).getByText('Tam12345abcd')).toBeVisible()
  expect(within(table).getByText('Trần Thu Hà')).toBeVisible()
  // Góp ý 2026-12-06: file .xlsx của backend tự tải về ngay khi nhập xong, nút để tải lại khi chưa rời màn
  expect(names).toEqual(['tai-khoan-nhan-vien.xlsx'])
  expect(await created.mock.calls[0][0].text()).toBe('xlsx-bytes')
  fireEvent.click(screen.getByRole('button', { name: 'Tải lại file tài khoản' }))
  expect(names).toHaveLength(2)
  click.mockRestore()
  // Đổi file thì danh sách mất, không xem lại được
  fireEvent.change(screen.getByLabelText('File Excel'), { target: { files: [new File(['new'], 'new.xlsx')] } })
  expect(screen.queryByText('Tam12345abcd')).not.toBeInTheDocument()
})
it('Q_474_guiTinChoCaLo_vaBangGhiKetQuaGui', async () => {
  api.on('GET', '/auth/password-reset/availability', json(200, { available: true }))
  api.on('POST', '/staff/import/preview', json(200, PREVIEW))
  api.on(
    'POST',
    '/staff/import/confirm',
    json(201, {
      createdProfileCount: 2,
      importBatchId: 3,
      staffIds: [9, 10],
      accounts: [
        {
          rowNumber: 2,
          staffId: 9,
          fullName: 'Trần Thu Hà',
          username: 'dd.ha',
          temporaryPassword: 'Tam1',
          smsSent: true,
        },
        {
          rowNumber: 3,
          staffId: 10,
          fullName: 'Lê Văn An',
          username: 'bs.an',
          temporaryPassword: 'Tam2',
          smsSent: false,
        },
      ],
    }),
  )
  render(<StaffImportPanel onDone={vi.fn()} />)
  await preview()
  const sms = await screen.findByRole('checkbox', { name: 'Gửi tài khoản qua tin nhắn' })
  expect(sms).toBeChecked()
  fireEvent.click(screen.getByRole('button', { name: 'Xác nhận nhập' }))
  // Góp ý demo 2026-12-06: kết quả nhập hiện bằng hộp thoại; đóng hộp rồi xem bảng mật khẩu tạm
  fireEvent.click(within(await screen.findByRole('dialog', { name: 'Đã thực hiện' })).getByRole('button', { name: 'Đóng' }))
  const table = await screen.findByRole('table', { name: 'Mật khẩu tạm của tài khoản vừa tạo' })
  expect(api.calls('POST', '/staff/import/confirm')[0][1].body.get('sendSms')).toBe('true')
  expect(within(table).getByRole('columnheader', { name: 'Tin nhắn' })).toBeVisible()
  expect(within(table).getByText('Đã gửi')).toBeVisible()
  expect(within(table).getByText('Chưa gửi được')).toBeVisible()
})
it('Q_474_boChonGuiTin_khongGuiVaKhongCoCotTinNhan', async () => {
  api.on('GET', '/auth/password-reset/availability', json(200, { available: true }))
  api.on('POST', '/staff/import/preview', json(200, PREVIEW))
  api.on(
    'POST',
    '/staff/import/confirm',
    json(201, {
      createdProfileCount: 1,
      importBatchId: 3,
      staffIds: [9],
      accounts: [
        {
          rowNumber: 2,
          staffId: 9,
          fullName: 'Trần Thu Hà',
          username: 'dd.ha',
          temporaryPassword: 'Tam1',
          smsSent: false,
        },
      ],
    }),
  )
  render(<StaffImportPanel onDone={vi.fn()} />)
  await preview()
  fireEvent.click(await screen.findByRole('checkbox', { name: 'Gửi tài khoản qua tin nhắn' }))
  fireEvent.click(screen.getByRole('button', { name: 'Xác nhận nhập' }))
  // Góp ý demo 2026-12-06: kết quả nhập hiện bằng hộp thoại; đóng hộp rồi xem bảng mật khẩu tạm
  fireEvent.click(within(await screen.findByRole('dialog', { name: 'Đã thực hiện' })).getByRole('button', { name: 'Đóng' }))
  const table = await screen.findByRole('table', { name: 'Mật khẩu tạm của tài khoản vừa tạo' })
  expect(api.calls('POST', '/staff/import/confirm')[0][1].body.get('sendSms')).toBe('false')
  expect(within(table).queryByRole('columnheader', { name: 'Tin nhắn' })).not.toBeInTheDocument()
})
it('Q_462_taiKhoanCoSan_bangGhiDungMatKhauDangCo', async () => {
  api.on('GET', '/auth/password-reset/availability', json(200, { available: true }))
  api.on('POST', '/staff/import/preview', json(200, PREVIEW))
  api.on(
    'POST',
    '/staff/import/confirm',
    json(201, {
      createdProfileCount: 1,
      accounts: [
        { rowNumber: 2, staffId: 9, fullName: 'Trần Thu Hà', username: '0901234567', temporaryPassword: null },
      ],
    }),
  )
  render(<StaffImportPanel onDone={vi.fn()} />)
  await preview()
  await screen.findByRole('checkbox', { name: 'Gửi tài khoản qua tin nhắn' })
  fireEvent.click(screen.getByRole('button', { name: 'Xác nhận nhập' }))
  const result = await screen.findByRole('dialog', { name: 'Đã thực hiện' })
  fireEvent.click(within(result).getByRole('button', { name: 'Đóng' }))
  const table = await screen.findByRole('table', { name: 'Mật khẩu tạm của tài khoản vừa tạo' })
  expect(within(table).getByText('Tài khoản có sẵn, dùng mật khẩu đang có')).toBeVisible()
  expect(within(table).getByText('Không gửi')).toBeVisible()
})
it('FR_001b_doiFilePhaiXemTruocLai', async () => {
  api.on('POST', '/staff/import/preview', json(200, PREVIEW))
  render(<StaffImportPanel />)
  await preview()
  expect(screen.getByRole('button', { name: 'Xác nhận nhập' })).toBeEnabled()
  fireEvent.change(screen.getByLabelText('File Excel'), { target: { files: [new File(['new'], 'new.xlsx')] } })
  expect(screen.getByRole('button', { name: 'Xác nhận nhập' })).toBeDisabled()
})

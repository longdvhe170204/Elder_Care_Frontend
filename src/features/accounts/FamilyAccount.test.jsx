import { beforeEach, describe, expect, it } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { json, mockRoutes, problem } from '@/test/fetchRoutes'
import { DetailHost } from '@/test/DetailHost'
import { AccountCommandForm } from './AccountCommandForm'
import { AccountList } from './AccountList'

// Tạo tài khoản người thân (002 US6; FR-050 → FR-052; hợp đồng POST /family-accounts; chủ dự án yêu cầu 2026-11-17):
// Hành chính, Quản lý viện chọn người cao tuổi rồi chọn một người thân đang có quan hệ (GET /residents/{id}/relationships
// của 012) và tạo; mật khẩu tạm hiện một lần. Chủ dự án 2026-12-01: form không còn phần xác minh danh tính.

let api

const RANG = { id: 9001, fullName: 'Nguyễn Văn Rạng', phoneNumber: '0911000001' }

beforeEach(() => {
  api = mockRoutes()
  api.on('GET', '/accounts', json(200, { items: [], nextCursor: null }))
  api.on(
    'GET',
    '/residents',
    json(200, {
      items: [{ id: 5, profileCode: 'NCT-2026-009109', personalInfo: { fullName: 'Đặng Văn Trâu' } }],
      nextCursor: null,
    }),
  )
  api.on(
    'GET',
    '/residents/5/relationships',
    json(200, [
      { id: 31, status: 'ACTIVE', relationship: 'CHILD', familyMember: RANG },
      {
        id: 32,
        status: 'ENDED',
        relationship: 'SIBLING',
        familyMember: { id: 9002, fullName: 'Người Hết Quan Hệ', phoneNumber: '0911000002' },
      },
    ]),
  )
})

function bodyOf(method, path) {
  return JSON.parse(api.calls(method, path)[0][1].body)
}

async function openForm() {
  render(<DetailHost>{(host) => <AccountList canCreate={false} canCreateFamily {...host} />}</DetailHost>)
  fireEvent.click(await screen.findByRole('button', { name: 'Tạo tài khoản người thân' }))
  return screen.findByRole('dialog')
}

async function pickResident(dialog) {
  const box = within(dialog).getByRole('combobox', { name: 'Người cao tuổi' })
  await waitFor(() => expect(box).not.toHaveAttribute('placeholder', 'Đang tải…'))
  fireEvent.change(box, { target: { value: 'Trâu' } })
  fireEvent.mouseDown(await within(dialog).findByRole('option', { name: /Đặng Văn Trâu/ }))
}

async function pickRang(dialog) {
  await pickResident(dialog)
  fireEvent.click(await within(dialog).findByRole('radio', { name: /Nguyễn Văn Rạng/ }))
}

describe('Tài khoản người thân', () => {
  it('FR_050_chonNguoiCaoTuoi_chonNguoiThan_tao_khongXacMinh_hienMatKhauTamMotLan', async () => {
    api.on(
      'POST',
      '/family-accounts',
      json(201, {
        id: 77,
        username: 'nt-rang',
        type: 'FAMILY_MEMBER',
        status: 'ACTIVE',
        temporaryPassword: 'Tam-1234',
      }),
    )
    const dialog = await openForm()

    expect(within(dialog).queryByText('Xác minh danh tính')).toBeNull()
    await pickRang(dialog)
    fireEvent.click(within(dialog).getByRole('button', { name: 'Tạo tài khoản' }))

    expect(await within(dialog).findByTestId('temporary-password')).toHaveTextContent('Tam-1234')
    expect(within(dialog).getByText(/Tên đăng nhập: nt-rang./)).toBeInTheDocument()
    expect(bodyOf('POST', '/family-accounts')).toEqual({ familyMemberId: 9001 })
    expect(api.calls('POST', '/family-accounts')[0][1].headers['Idempotency-Key']).toBeTruthy()
  })

  it('FR_050_chiHienNguoiThanConQuanHe_cuaNguoiCaoTuoiDaChon', async () => {
    const dialog = await openForm()

    await pickResident(dialog)

    expect(await within(dialog).findByRole('radio', { name: /Nguyễn Văn Rạng · Con · 0911000001/ })).toBeTruthy()
    expect(within(dialog).queryByText(/Người Hết Quan Hệ/)).toBeNull()
    const statuses = new URL(api.calls('GET', '/residents')[0][0], 'http://localhost').searchParams.getAll('status')
    expect(statuses).not.toContain('RESIDENCY_ENDED')
    expect(statuses).toContain('IN_RESIDENCE')
  })

  it('thieuChon_baoTaiO_khongGui', async () => {
    const dialog = await openForm()

    fireEvent.click(within(dialog).getByRole('button', { name: 'Tạo tài khoản' }))
    expect(await within(dialog).findByText('Chọn một người cao tuổi')).toBeTruthy()

    await pickResident(dialog)
    await within(dialog).findByRole('radio', { name: /Nguyễn Văn Rạng/ })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Tạo tài khoản' }))
    expect(await within(dialog).findByText('Chọn một người thân')).toBeTruthy()
    expect(within(dialog).queryByLabelText('Tên đăng nhập')).toBeNull()
    expect(api.calls('POST', '/family-accounts')).toHaveLength(0)
  })

  it('FR_050_409_hienLoi', async () => {
    api.on('POST', '/family-accounts', problem(409, 'PHONE_IN_USE', { detail: 'Số điện thoại đã thuộc tài khoản khác' }))
    const dialog = await openForm()

    await pickRang(dialog)
    fireEvent.click(within(dialog).getByRole('button', { name: 'Tạo tài khoản' }))

    expect(await within(dialog).findByText('Số điện thoại đã thuộc tài khoản khác')).toBeTruthy()
    expect(within(dialog).queryByTestId('temporary-password')).toBeNull()
  })

  it('không có quyền tạo thì không có nút', async () => {
    render(<DetailHost>{(host) => <AccountList canCreate={false} {...host} />}</DetailHost>)
    await screen.findByRole('button', { name: 'Lọc' })
    expect(screen.queryByRole('button', { name: 'Tạo tài khoản người thân' })).toBeNull()
  })
})

// BF-14 test web 2026-11-23: cấp lại mật khẩu người thân luôn 422 "Cần ghi cách xác minh (FR-052)" vì form chỉ gửi lý do
describe('Cấp lại mật khẩu tài khoản người thân (FR-051, FR-052)', () => {
  function renderReset(account) {
    render(
      <AccountCommandForm command="reset-password" account={account} etag={null} onDone={() => {}} onCancel={() => {}} />,
    )
  }

  it('FR_052_capLaiMatKhauNguoiThan_batBuocXacMinh_khongGui', async () => {
    renderReset({ id: 20, type: 'FAMILY_MEMBER' })
    fireEvent.change(screen.getByLabelText('Lý do'), { target: { value: 'Quên mật khẩu' } })
    fireEvent.click(screen.getByRole('button', { name: 'Cấp mật khẩu tạm' }))

    expect(await screen.findByText('Chọn cách xác minh danh tính')).toBeTruthy()
    expect(api.calls('POST', '/accounts/20/reset-password')).toHaveLength(0)
  })

  it('FR_052_capLaiMatKhauNguoiThan_goiLaiSoDaDangKy_guiXacMinh', async () => {
    api.on('POST', '/accounts/20/reset-password', json(200, { temporaryPassword: 'Tam-9999' }))
    renderReset({ id: 20, type: 'FAMILY_MEMBER' })
    fireEvent.change(screen.getByLabelText('Lý do'), { target: { value: 'Quên mật khẩu' } })
    fireEvent.click(screen.getByRole('radio', { name: 'Gọi lại số đã đăng ký' }))
    fireEvent.change(screen.getByLabelText('Số đã gọi lại'), { target: { value: ' 0900000000 ' } })
    fireEvent.click(screen.getByRole('button', { name: 'Cấp mật khẩu tạm' }))

    expect(await screen.findByTestId('temporary-password')).toHaveTextContent('Tam-9999')
    expect(bodyOf('POST', '/accounts/20/reset-password')).toEqual({
      reason: 'Quên mật khẩu',
      verification: { method: 'CALLBACK_REGISTERED_NUMBER', calledPhoneNumber: '0900000000' },
    })
  })

  it('capLaiMatKhauNhanVien_khongHoiXacMinh', async () => {
    api.on('POST', '/accounts/5/reset-password', json(200, { temporaryPassword: 'Tam-1111' }))
    renderReset({ id: 5, type: 'STAFF' })
    expect(screen.queryByText('Xác minh danh tính')).toBeNull()
    fireEvent.change(screen.getByLabelText('Lý do'), { target: { value: 'Quên mật khẩu' } })
    fireEvent.click(screen.getByRole('button', { name: 'Cấp mật khẩu tạm' }))

    await screen.findByTestId('temporary-password')
    expect(bodyOf('POST', '/accounts/5/reset-password')).toEqual({ reason: 'Quên mật khẩu' })
  })
})

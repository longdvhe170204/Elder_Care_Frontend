import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { json, mockRoutes } from '@/test/fetchRoutes'
import { CompleteAdmissionPopup } from './CompleteAdmissionPopup'

// Q-493 (chủ dự án chốt 2026-12-01): hoàn tất tiếp nhận xong, người có quyền thấy tiếp lối tạo tài khoản người cao tuổi
// và từng người thân đang có quan hệ trong cùng popup; mỗi dòng mở form tạo với người chọn sẵn, không có ô tên đăng nhập.

let api

const RESIDENT = { id: 5, name: 'Lê Thị Cúc', code: 'NCT-2026-009003', residence: 'Nội trú dài hạn' }

const RELATIONSHIPS = [
  {
    id: 31,
    status: 'ACTIVE',
    relationship: 'CHILD',
    familyMember: { id: 901, fullName: 'Trần Văn Rạng', phoneNumber: '0911000001' },
  },
  {
    id: 32,
    status: 'ENDED',
    relationship: 'SIBLING',
    familyMember: { id: 902, fullName: 'Người Hết Quan Hệ', phoneNumber: '0911000002' },
  },
]

beforeEach(() => {
  api = mockRoutes()
  api.on('GET', '/residents/5/conditions/COMPLETE_ADMISSION', json(200, []))
  api.on('POST', '/residents/5/complete-admission', json(200, { warnings: [] }))
  api.on('GET', '/residents/5/relationships', json(200, RELATIONSHIPS))
})

function renderPopup(accounts, onDone = vi.fn()) {
  render(
    <CompleteAdmissionPopup
      resident={RESIDENT}
      opinion={{ opinion: 'AGREE', source: { type: 'RESIDENT' } }}
      checks={[]}
      warnings={[]}
      accounts={accounts}
      onClose={vi.fn()}
      onDone={onDone}
    />,
  )
  return onDone
}

async function complete() {
  const dialog = await screen.findByRole('dialog', { name: 'Hoàn tất tiếp nhận' })
  await waitFor(() => expect(api.calls('GET', '/residents/5/conditions/COMPLETE_ADMISSION')).toHaveLength(1))
  fireEvent.click(within(dialog).getByRole('button', { name: 'Ghi chú' }))
  fireEvent.click(within(dialog).getByRole('button', { name: 'Đủ điều kiện, người cao tuổi vào ở' }))
  fireEvent.click(within(dialog).getByRole('button', { name: 'Hoàn tất tiếp nhận' }))
  return dialog
}

describe('CompleteAdmissionPopup: tạo tài khoản sau khi hoàn tất (Q-493)', () => {
  it('coQuyen_hienNguoiCaoTuoiVaNguoiThanHieuLuc_taoNguoiThanVoiNguoiChonSan', async () => {
    api.on(
      'POST',
      '/family-accounts',
      json(201, { id: 77, username: '0911000001', type: 'FAMILY_MEMBER', temporaryPassword: 'Tam-1234' }),
    )
    const onDone = renderPopup({ resident: true, family: true })
    const dialog = await complete()

    expect(await within(dialog).findByText('Đã hoàn tất tiếp nhận')).toBeInTheDocument()
    const step = within(dialog).getByRole('region', { name: 'Tạo tài khoản' })
    expect(await within(step).findByText('Trần Văn Rạng')).toBeInTheDocument()
    expect(within(step).getByText('Lê Thị Cúc')).toBeInTheDocument()
    expect(within(step).queryByText('Người Hết Quan Hệ')).toBeNull()
    expect(onDone).not.toHaveBeenCalled()

    const rows = within(step).getAllByRole('button', { name: 'Tạo tài khoản' })
    fireEvent.click(rows[1])
    const form = await screen.findByRole('dialog', { name: 'Tạo tài khoản người thân' })
    expect(within(form).queryByLabelText('Tên đăng nhập')).toBeNull()
    expect(within(form).queryByLabelText('Tìm người thân')).toBeNull()
    fireEvent.click(within(form).getByRole('radio', { name: 'Gọi lại số đã đăng ký' }))
    fireEvent.change(within(form).getByLabelText('Số đã gọi lại'), { target: { value: '0911000001' } })
    fireEvent.click(within(form).getByRole('button', { name: 'Tạo tài khoản' }))

    expect(await within(form).findByTestId('temporary-password')).toHaveTextContent('Tam-1234')
    expect(JSON.parse(api.calls('POST', '/family-accounts')[0][1].body)).toEqual({
      familyMemberId: 901,
      verification: { method: 'CALLBACK_REGISTERED_NUMBER', calledPhoneNumber: '0911000001' },
    })
    fireEvent.click(within(form).getByRole('button', { name: 'Xong' }))
    expect(await within(step).findByText('Đã tạo: 0911000001')).toBeInTheDocument()

    fireEvent.click(within(dialog).getByRole('button', { name: 'Xong' }))
    expect(onDone).toHaveBeenCalledWith({ warnings: [] })
  })

  it('khongCoQuyenTaoTaiKhoan_dongNgayNhuTruoc', async () => {
    const onDone = renderPopup({ resident: false, family: false })
    await complete()

    await waitFor(() => expect(onDone).toHaveBeenCalledWith({ warnings: [] }))
    expect(api.calls('GET', '/residents/5/relationships')).toHaveLength(0)
  })
})

import { expect, it, vi, beforeEach } from 'vitest'
import { pickResident } from '@/test/pickResident'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { getResidents, getResidentsByResidentIdBalance, postCostsItemsManual } from '@/api'
import { uploadFile } from '@/common/files'
import { ManualCostForm } from './ManualCostForm'

vi.mock('@/api', async (importOriginal) => ({
  ApiError: (await importOriginal()).ApiError,
  postCostsItemsManual: vi.fn(),
  getResidents: vi.fn(),
  getResidentsByResidentIdBalance: vi.fn(),
}))
vi.mock('@/common/files', () => ({ uploadFile: vi.fn() }))

beforeEach(() => {
  vi.clearAllMocks()
  getResidents.mockRejectedValue(new Error('403'))
  getResidentsByResidentIdBalance.mockRejectedValue(new Error('403'))
})

async function fill() {
  fireEvent.change(await screen.findByLabelText('Mã người cao tuổi'), { target: { value: '7' } })
  fireEvent.change(screen.getByLabelText('Mô tả'), { target: { value: 'Phí chấm dứt sớm' } })
  fireEvent.change(screen.getByLabelText('Ngày phát sinh'), { target: { value: '2026-11-05' } })
  fireEvent.change(screen.getByLabelText('Số lượng'), { target: { value: '1' } })
  fireEvent.change(screen.getByLabelText('Đơn vị'), { target: { value: 'lần' } })
  fireEvent.change(screen.getByLabelText('Đơn giá'), { target: { value: '500000' } })
  fireEvent.change(screen.getByLabelText('Lý do'), { target: { value: 'Theo điều khoản hợp đồng' } })
}

it('FR_021_sendsManualItemWithEvidenceUploadedOnce', async () => {
  uploadFile.mockResolvedValue(31)
  postCostsItemsManual.mockResolvedValue({ status: 201 })
  render(<ManualCostForm today="2026-11-10" />)
  await fill()
  const file = new File(['x'], 'hop-dong.pdf', { type: 'application/pdf' })
  fireEvent.change(screen.getByLabelText('Bằng chứng (nếu có)'), { target: { files: [file] } })
  fireEvent.click(screen.getByRole('button', { name: 'Lập khoản nhập tay' }))
  await waitFor(() =>
    expect(postCostsItemsManual).toHaveBeenCalledWith(
      expect.objectContaining({
        headers: { 'Idempotency-Key': expect.any(String) },
        body: {
          residentId: 7,
          description: 'Phí chấm dứt sớm',
          incurredOn: '2026-11-05',
          quantity: 1,
          unit: 'lần',
          unitPrice: 500000,
          reason: 'Theo điều khoản hợp đồng',
          fileIds: [31],
        },
      }),
    ),
  )
  expect(await screen.findByRole('status')).toHaveTextContent('Đã lập khoản nhập tay nháp')
  // Q-555: không còn duyệt từng khoản
  expect(screen.getByRole('status')).toHaveTextContent('duyệt cùng lệnh chốt bảng')
  expect(uploadFile).toHaveBeenCalledExactlyOnceWith(file)
})

it('BR_M11_04_catalogConflictKeepsInputAndDoesNotAnnounceSuccess', async () => {
  postCostsItemsManual.mockRejectedValue({
    status: 409,
    body: { title: 'Mục có trong danh mục: Gạc vô trùng; lập khoản theo bản ghi nguồn hoặc đề nghị mua hộ' },
  })
  render(<ManualCostForm today="2026-11-10" />)
  await fill()
  fireEvent.click(screen.getByRole('button', { name: 'Lập khoản nhập tay' }))
  await waitFor(() => expect(postCostsItemsManual).toHaveBeenCalledTimes(1))
  expect(screen.getByLabelText('Mô tả')).toHaveValue('Phí chấm dứt sớm')
  expect(screen.queryByRole('status')).toBeNull()
})

it('FR_021_incurredDateCannotBeAfterToday', () => {
  render(<ManualCostForm today="2026-11-10" />)
  expect(screen.getByLabelText('Ngày phát sinh')).toHaveAttribute('max', '2026-11-10')
})

// Demo 2026-11-25: đọc được danh sách thì chọn người cao tuổi theo tên
it('chonNguoiCaoTuoiTheoTen_guiDungMa', async () => {
  getResidents.mockResolvedValue({
    data: { items: [{ id: 42, profileCode: 'NCT-0042', personalInfo: { fullName: 'Nguyễn Văn Tư' } }] },
  })
  postCostsItemsManual.mockResolvedValue({ status: 201 })
  render(<ManualCostForm today="2026-11-10" />)
  expect(screen.queryByLabelText('Mã người cao tuổi')).toBeNull()
  await pickResident('Nguyễn Văn Tư', { label: 'Người cao tuổi' })
  fireEvent.change(screen.getByLabelText('Mô tả'), { target: { value: 'Phí chấm dứt sớm' } })
  fireEvent.change(screen.getByLabelText('Ngày phát sinh'), { target: { value: '2026-11-05' } })
  fireEvent.change(screen.getByLabelText('Số lượng'), { target: { value: '1' } })
  fireEvent.change(screen.getByLabelText('Đơn vị'), { target: { value: 'lần' } })
  fireEvent.change(screen.getByLabelText('Đơn giá'), { target: { value: '500000' } })
  fireEvent.change(screen.getByLabelText('Lý do'), { target: { value: 'Theo điều khoản hợp đồng' } })
  fireEvent.submit(screen.getByLabelText('Mô tả').closest('form'))
  await waitFor(() => expect(postCostsItemsManual).toHaveBeenCalled())
  expect(postCostsItemsManual.mock.calls[0][0].body.residentId).toBe(42)
})


// Q-472, FR-021b: phạt vi phạm hợp đồng theo % tiền cọc đang giữ
it('FR_021b_depositPercent_sentInsteadOfUnitPrice_showsComputedAmount', async () => {
  getResidentsByResidentIdBalance.mockResolvedValue({ data: { depositBalance: 10000000 } })
  postCostsItemsManual.mockResolvedValue({ status: 201 })
  render(<ManualCostForm today="2026-11-10" />)
  fireEvent.change(await screen.findByLabelText('Mã người cao tuổi'), { target: { value: '7' } })
  fireEvent.click(screen.getByLabelText('Phạt theo % tiền cọc'))
  expect(screen.queryByLabelText('Đơn giá')).toBeNull()
  expect(screen.getByLabelText('Số lượng')).toHaveValue(1)
  expect(screen.getByLabelText('Số lượng')).toBeDisabled()
  fireEvent.change(screen.getByLabelText('Mô tả'), { target: { value: 'Phạt vi phạm hợp đồng' } })
  fireEvent.change(screen.getByLabelText('Ngày phát sinh'), { target: { value: '2026-11-05' } })
  fireEvent.change(screen.getByLabelText('Đơn vị'), { target: { value: 'lần' } })
  fireEvent.change(screen.getByLabelText('Phần trăm tiền cọc (%)'), { target: { value: '30' } })
  fireEvent.change(screen.getByLabelText('Lý do'), { target: { value: 'Vi phạm điều 7' } })
  expect(await screen.findByText(/Tiền cọc đang giữ: 10.000.000 đồng/)).toBeInTheDocument()
  expect(screen.getByText(/Số tiền phạt: 3.000.000 đồng/)).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Lập khoản nhập tay' }))
  await waitFor(() => expect(postCostsItemsManual).toHaveBeenCalled())
  expect(postCostsItemsManual.mock.calls[0][0].body).toEqual({
    residentId: 7,
    description: 'Phạt vi phạm hợp đồng',
    incurredOn: '2026-11-05',
    quantity: 1,
    unit: 'lần',
    depositPercent: 30,
    reason: 'Vi phạm điều 7',
  })
})

it('FR_021b_balanceUnreadable_stillSends_backendComputes', async () => {
  postCostsItemsManual.mockResolvedValue({ status: 201 })
  render(<ManualCostForm today="2026-11-10" />)
  fireEvent.change(await screen.findByLabelText('Mã người cao tuổi'), { target: { value: '7' } })
  fireEvent.click(screen.getByLabelText('Phạt theo % tiền cọc'))
  expect(await screen.findByText(/hệ thống tính số tiền khi lập/)).toBeInTheDocument()
})

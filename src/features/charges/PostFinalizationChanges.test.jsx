import { expect, it, vi } from 'vitest'
import { pickResident } from '@/test/pickResident'
import { fireEvent, render, screen } from '@testing-library/react'
import { getCostsPostFinalizationChanges } from '@/api'
import { PostFinalizationChanges } from './PostFinalizationChanges'

vi.mock('@/api', () => ({
  getCostsPostFinalizationChanges: vi.fn(),
  postCostsItemsByIdAdjust: vi.fn(),
  getResidents: vi.fn().mockResolvedValue({
    data: { items: [{ id: 42, profileCode: 'NCT-0042', personalInfo: { fullName: 'Nguyễn Văn Tư' } }] },
  }),
}))

it('FR_027_showsBedReleaseBeforeAndAfterWithoutSuggestingAnAdjustmentAmount', async () => {
  getCostsPostFinalizationChanges.mockResolvedValue({
    data: [
      {
        id: 9,
        itemId: 7,
        residentId: 42,
        event: 'RESIDENCY_CHANGED',
        reference: 'absence:10',
        occurredAt: '2026-11-07T03:00:00Z',
        before: { day: { presence: 'ABSENT', bedReleased: false } },
        after: { day: { presence: 'ABSENT', bedReleased: true } },
      },
    ],
  })
  render(<PostFinalizationChanges />)
  fireEvent.click(screen.getByRole('button', { name: 'Tra cứu biến động' }))
  expect(await screen.findByText('Chưa giải phóng')).toBeInTheDocument()
  expect(screen.getByText('Đã giải phóng')).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Điều chỉnh khoản #7' }))
  expect(screen.getByLabelText('Số tiền điều chỉnh')).toHaveValue('')
})

// Demo 2026-11-25: lọc theo người cao tuổi chọn theo tên; dòng biến động hiện tên
it('locTheoNguoiCaoTuoiChonTheoTen_dongHienTen', async () => {
  getCostsPostFinalizationChanges.mockResolvedValue({
    data: [
      {
        id: 9,
        itemId: 7,
        residentId: 42,
        event: 'RESIDENCY_CHANGED',
        reference: 'absence:10',
        occurredAt: '2026-11-07T03:00:00Z',
        before: { day: { presence: 'ABSENT', bedReleased: false } },
        after: { day: { presence: 'ABSENT', bedReleased: true } },
      },
    ],
  })
  render(<PostFinalizationChanges />)
  await pickResident('Nguyễn Văn Tư', { label: 'Người cao tuổi (không bắt buộc)' })
  fireEvent.click(screen.getByRole('button', { name: 'Tra cứu biến động' }))
  expect(await screen.findByText(/Nguyễn Văn Tư/, { selector: 'p, span, td, div' })).toBeInTheDocument()
  expect(getCostsPostFinalizationChanges.mock.calls.at(-1)[0].query).toEqual({ residentId: 42 })
})

// Góp ý demo BF-10 (2026-12-06): đổi ngày kết thúc sau chốt, khoản cả tháng chỉ khác số ngày tính phí; trước đó hai bên
// hiện giống hệt nhau và căn cứ là mã END_DATE_CHANGED
it('khoanCaThang_hienSoNgayTinhPhiTruocSau_canCuTiengViet', async () => {
  const day = { date: '2026-12-01', presence: 'PRESENT', bedReleased: false, outsideBillingPeriod: false }
  getCostsPostFinalizationChanges.mockResolvedValue({
    data: [
      {
        id: 9,
        itemId: 5,
        residentId: 42,
        event: 'END_DATE_CHANGED',
        reference: 'END_DATE_CHANGED',
        occurredAt: '2026-12-06T14:10:52Z',
        before: { day, month: '2026-12', chargedDays: 5, daysInMonth: 31 },
        after: { day, month: '2026-12', chargedDays: 6, daysInMonth: 31 },
      },
      {
        id: 10,
        itemId: 6,
        residentId: 42,
        event: 'M06.RETURNED',
        reference: 'M06.RETURNED',
        occurredAt: '2026-12-06T14:10:52Z',
        before: { month: '2026-11' },
        after: { month: '2026-11', chargedDays: 10, daysInMonth: 30 },
      },
    ],
  })
  render(<PostFinalizationChanges />)
  fireEvent.click(screen.getByRole('button', { name: 'Tra cứu biến động' }))
  expect(await screen.findByText('5/31 ngày')).toBeInTheDocument()
  expect(screen.getByText('6/31 ngày')).toBeInTheDocument()
  expect(screen.getAllByText('12/2026')).toHaveLength(2)
  expect(screen.getByText('Trọn tháng')).toBeInTheDocument()
  expect(screen.getByText('Căn cứ: Đổi ngày kết thúc hoặc hủy hồ sơ kết thúc lưu trú')).toBeInTheDocument()
  expect(screen.getByText('Căn cứ: Nhận lại thuốc')).toBeInTheDocument()
  expect(screen.queryByText(/END_DATE_CHANGED/)).toBeNull()
})

it('maCanCuLa_hienCauChung_khongHienMa', async () => {
  getCostsPostFinalizationChanges.mockResolvedValue({
    data: [
      {
        id: 9,
        itemId: 5,
        residentId: 42,
        event: 'SOMETHING_NEW:3',
        reference: 'SOMETHING_NEW:3',
        occurredAt: '2026-12-06T14:10:52Z',
        before: { quantity: 1 },
        after: { quantity: 2 },
      },
    ],
  })
  render(<PostFinalizationChanges />)
  fireEvent.click(screen.getByRole('button', { name: 'Tra cứu biến động' }))
  expect(await screen.findByText('Căn cứ: Nguồn tính phí thay đổi')).toBeInTheDocument()
})

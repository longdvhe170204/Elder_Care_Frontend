import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { json, mockRoutes, problem } from '@/test/fetchRoutes'
import { CarePlanDetail } from './CarePlanDetail'

let api
const item = {
  id: 31,
  taskTypeId: 5,
  content: 'Dìu đi bộ',
  frequencyType: 'TIMES_PER_DAY',
  timesPerDay: 2,
  times: ['08:00:00', '15:00:00'],
  weekdays: [],
  performerRole: 'CAREGIVER',
  resultType: 'PERFORMED',
  importance: 'NORMAL',
  billable: false,
}
const plan = { id: 17, residentId: 77, status: 'EFFECTIVE', effectiveFrom: '2026-11-30', items: [item] }
beforeEach(() => {
  api = mockRoutes()
  api.on('GET', '/task-types', json(200, [{ id: 5, name: 'Loại kiểm thử', status: 'ACTIVE', group: 'OTHER' }]))
})
afterEach(() => vi.unstubAllGlobals())

const saved = () => JSON.parse(api.calls('PUT', '/residents/77/care-plan')[0][1].body)

it('Q477_lapKeHoach_dienSanMau_luuGuiBasePlanNull', async () => {
  api.on('GET', '/residents/77/care-plan-template', json(200, [{ ...item, id: 0, content: 'Vệ sinh buổi sáng' }]))
  api.on('PUT', '/residents/77/care-plan', json(200, { id: 18, status: 'EFFECTIVE' }))
  const onSaved = vi.fn()
  render(<CarePlanDetail residentId={77} base={null} onSaved={onSaved} />)
  expect(await screen.findByDisplayValue('Vệ sinh buổi sáng')).toBeInTheDocument()
  expect(screen.getByText('Lưu xong, kế hoạch có hiệu lực ngay.')).toBeInTheDocument()
  // Không còn bản Nháp: không có Lưu nháp, Ban hành, Bỏ bản nháp
  expect(screen.queryByRole('button', { name: /Lưu nháp|Ban hành|Bỏ bản nháp/ })).not.toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Lưu' }))
  await waitFor(() => expect(onSaved).toHaveBeenCalledWith({ id: 18, status: 'EFFECTIVE' }))
  expect(saved().basePlanId).toBeNull()
  expect(saved().items[0].content).toBe('Vệ sinh buổi sáng')
})

it('Q477_suaKeHoach_chuaSuaThiChuaLuuDuoc_suaRoiLuuGuiBasePlanId', async () => {
  api.on('PUT', '/residents/77/care-plan', json(200, { id: 18, status: 'PENDING_EFFECT' }))
  render(<CarePlanDetail residentId={77} base={plan} onSaved={vi.fn()} />)
  expect(await screen.findByText(/phần sửa áp dụng từ ngày mai/)).toBeInTheDocument()
  expect(api.calls('GET', '/residents/77/care-plan-template')).toHaveLength(0)
  expect(screen.getByRole('button', { name: 'Lưu' })).toBeDisabled()
  expect(screen.getByText('Chưa có thay đổi để lưu.')).toBeInTheDocument()
  fireEvent.change(screen.getByLabelText('Nội dung mục 1'), { target: { value: 'Dìu đi bộ quanh sân' } })
  fireEvent.click(screen.getByRole('button', { name: 'Lưu' }))
  await waitFor(() => expect(api.calls('PUT', '/residents/77/care-plan')).toHaveLength(1))
  expect(saved().basePlanId).toBe(17)
  expect(saved().items[0]).toMatchObject({ id: 31, content: 'Dìu đi bộ quanh sân', times: ['08:00', '15:00'] })
})

it('Q477_keHoachVuaDoiBoiNguoiKhac_baoTaiLai', async () => {
  api.on('PUT', '/residents/77/care-plan', problem(409, 'PLAN_CHANGED'))
  const onReload = vi.fn()
  render(<CarePlanDetail residentId={77} base={plan} onSaved={vi.fn()} onReload={onReload} />)
  fireEvent.change(await screen.findByLabelText('Nội dung mục 1'), { target: { value: 'Đổi nội dung' } })
  fireEvent.click(screen.getByRole('button', { name: 'Lưu' }))
  expect(await screen.findByText(/Kế hoạch vừa được người khác lưu/)).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Tải lại kế hoạch' }))
  expect(onReload).toHaveBeenCalled()
})

it('Q448_soanKeHoach_hienCanCuDanhGiaGanNhatCuaBacSi', async () => {
  api.on(
    'GET',
    '/residents/77/assessments',
    json(200, [
      { id: 3, status: 'CONFIRMED', confirmedAt: '2026-10-01T02:00:00Z', careLevel: 'BASIC', careNeeds: [] },
      {
        id: 4,
        status: 'CONFIRMED',
        confirmedAt: '2026-11-25T02:00:00Z',
        confirmedBy: 'Lê Văn Minh',
        careLevel: 'REGULAR',
        careNeeds: [
          { id: 1, name: 'Hỗ trợ đi lại' },
          { id: 2, name: 'Hỗ trợ ăn uống' },
        ],
        careNote: 'Đi lại phải có người đỡ',
        comment: 'Yếu chân trái sau ngã',
      },
    ]),
  )
  render(<CarePlanDetail residentId={77} base={plan} onSaved={vi.fn()} />)
  const basis = await screen.findByRole('region', { name: 'Căn cứ: đánh giá của Bác sĩ' })
  expect(await within(basis).findByText('Hỗ trợ đi lại')).toBeInTheDocument()
  expect(within(basis).getByText('Thường xuyên')).toBeInTheDocument()
  expect(within(basis).getByText('Yếu chân trái sau ngã')).toBeInTheDocument()
})

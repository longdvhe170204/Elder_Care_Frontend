import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { json, mockRoutes } from '@/test/fetchRoutes'
import { ScheduleForm } from './ScheduleForms'

// Demo 2026-11-25: lập lịch chọn tầng, khu vực theo tên; không xem được danh mục (D13) thì vẫn nhập mã
let api
beforeEach(() => {
  api = mockRoutes()
})
afterEach(() => vi.unstubAllGlobals())

const PLACES = { FLOOR: { 5: 'Tầng 5' }, AREA: { 9: 'Khu phục hồi' } }

it('FR_010_lapLich_chonTangKhuTheoTen', async () => {
  let body
  api.on('POST', '/shift-schedules', (_url, options) => {
    body = JSON.parse(options.body)
    return json(201, {})
  })
  const onDone = vi.fn()
  render(<ScheduleForm month="2026-12" places={PLACES} onDone={onDone} />)
  expect(screen.queryByLabelText('Mã tầng / khu vực')).toBeNull()
  fireEvent.change(screen.getByLabelText('Phạm vi lịch'), { target: { value: 'AREA' } })
  fireEvent.change(screen.getByLabelText('Khu vực'), { target: { value: '9' } })
  fireEvent.click(screen.getByRole('button', { name: 'Lập lịch nháp' }))
  await waitFor(() => expect(body).toEqual({ month: '2026-12', scopeType: 'AREA', scopeId: 9 }))
})

it('FR_010_lapLich_khongCoDanhMuc_vanNhapMa', async () => {
  let body
  api.on('POST', '/shift-schedules', (_url, options) => {
    body = JSON.parse(options.body)
    return json(201, {})
  })
  render(<ScheduleForm month="2026-12" onDone={vi.fn()} />)
  fireEvent.change(screen.getByLabelText('Mã tầng / khu vực'), { target: { value: '5' } })
  fireEvent.click(screen.getByRole('button', { name: 'Lập lịch nháp' }))
  await waitFor(() => expect(body).toEqual({ month: '2026-12', scopeType: 'FLOOR', scopeId: 5 }))
})

// Q-511: Trưởng tầng chỉ lập lịch tầng mình đang được giao trong tháng; Quản lý viện chỉ lập lịch toàn viện
const FLOORS = { FLOOR: { 5: 'Tầng 5', 6: 'Tầng 6', 7: 'Tầng 7' }, AREA: { 9: 'Khu phục hồi' } }

it('Q_511_truongTang_chiTangDuocGiaoTrongThang', async () => {
  let body
  api.on('GET', '/me', () => json(200, { staffId: 41, roles: ['FLOOR_MANAGER'] }))
  api.on('GET', '/floor-manager-assignments', () =>
    json(200, [
      { id: 1, staffId: 41, floorAreaId: 5, from: '2026-11-01' },
      { id: 2, staffId: 41, floorAreaId: 6, from: '2026-10-01', to: '2026-11-30' },
      { id: 3, staffId: 77, floorAreaId: 7, from: '2026-11-01' },
    ]),
  )
  api.on('POST', '/shift-schedules', (_url, options) => {
    body = JSON.parse(options.body)
    return json(201, {})
  })
  render(<ScheduleForm month="2026-12" places={FLOORS} role="FLOOR_MANAGER" onDone={vi.fn()} />)
  const floor = await screen.findByLabelText('Tầng')
  expect(screen.queryByLabelText('Phạm vi lịch')).toBeNull()
  expect([...floor.querySelectorAll('option')].map((o) => o.textContent)).toEqual(['Chọn', 'Tầng 5'])
  expect(floor).toHaveValue('5')
  fireEvent.click(screen.getByRole('button', { name: 'Lập lịch nháp' }))
  await waitFor(() => expect(body).toEqual({ month: '2026-12', scopeType: 'FLOOR', scopeId: 5 }))
})

it('Q_511_truongTang_chuaDuocGiaoTang_khongLapDuoc', async () => {
  api.on('GET', '/me', () => json(200, { staffId: 41, roles: ['FLOOR_MANAGER'] }))
  api.on('GET', '/floor-manager-assignments', () => json(200, [{ id: 3, staffId: 77, floorAreaId: 7, from: '2026-11-01' }]))
  render(<ScheduleForm month="2026-12" places={FLOORS} role="FLOOR_MANAGER" onDone={vi.fn()} />)
  expect(await screen.findByText(/chưa được giao làm Trưởng tầng/)).toBeInTheDocument()
  expect(screen.queryByLabelText('Tầng')).toBeNull()
  expect(screen.getByRole('button', { name: 'Lập lịch nháp' })).toBeDisabled()
})

it('Q_511_quanLyVien_chiLichToanVien', async () => {
  let body
  api.on('POST', '/shift-schedules', (_url, options) => {
    body = JSON.parse(options.body)
    return json(201, {})
  })
  render(<ScheduleForm month="2026-12" places={FLOORS} role="NURSING_HOME_MANAGER" onDone={vi.fn()} />)
  expect(screen.queryByLabelText('Phạm vi lịch')).toBeNull()
  expect(screen.queryByLabelText('Tầng')).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'Lập lịch nháp' }))
  await waitFor(() => expect(body).toEqual({ month: '2026-12', scopeType: 'FACILITY' }))
})

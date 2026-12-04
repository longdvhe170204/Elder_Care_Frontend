import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import { json, mockRoutes } from '@/test/fetchRoutes'
import { PermissionsProvider } from '@/common/permissions/permissions'
import { DoseSheet } from './DoseSheet'
import { MedicationPage } from './MedicationPage'

// BF-07 dễ dùng hơn (audit 2026-12-04): liều thuốc gia đình gửi chưa có lô thì báo trước và khóa Nhận thuốc (FR-044);
// liều Bỏ lỡ không xếp vào Đã xong; không bịa giờ ca khi chưa có ca; đếm theo lượt phát.

let api
beforeEach(() => {
  api = mockRoutes()
})
afterEach(() => vi.unstubAllGlobals())

const RESIDENT = { name: 'Trần Thị Mai', code: '9', initials: 'TM', room: '201', allergies: [], photo: null }
const FAMILY_DOSE = {
  id: '10-202611050800',
  time: '08:00',
  from: '07:30',
  to: '08:30',
  drug: 'Paracetamol',
  dose: '1 viên',
  route: 'Uống',
  source: 'Gia đình gửi',
  status: 'Đến giờ',
  lots: [],
  received: false,
  receivedByMe: false,
  receiverLabel: null,
  measurements: [],
}
const group = (dose) => ({ key: 'g', time: '08:00', resident: RESIDENT, doses: [dose] })

describe('DoseSheet: thuốc gia đình gửi chưa có lô', () => {
  it('FR_044_chuaCoLo_baoTruoc_khoaNhanThuoc', () => {
    const onReceive = vi.fn()
    render(<DoseSheet group={group(FAMILY_DOSE)} now="08:10" onOpenChange={() => {}} onSave={() => {}} onReceive={onReceive} />)

    expect(screen.getByText(/Chưa có thuốc gia đình gửi dùng được cho liều này/)).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Nhận thuốc' }).disabled).toBe(true)
  })

  it('FR_044_coLo_nhanThuocBinhThuong', () => {
    const dose = { ...FAMILY_DOSE, lots: [{ code: 'Lô 2', batchId: 2, expiry: '31/12/2027', expired: false }] }
    render(<DoseSheet group={group(dose)} now="08:10" onOpenChange={() => {}} onSave={() => {}} onReceive={() => {}} />)

    expect(screen.queryByText(/Chưa có thuốc gia đình gửi dùng được/)).toBeNull()
    expect(screen.getByRole('button', { name: 'Nhận thuốc' }).disabled).toBe(false)
  })
})

const ROUND_DOSE = {
  doseKey: '7-202611080900',
  residentId: 9,
  prescriptionId: 7,
  medicationName: 'Metformin 500mg',
  dosage: 1,
  dosageUnit: 'viên',
  route: 'Uống',
  scheduledTime: '2026-11-08T02:00:00Z',
  windowFrom: '2026-11-08T01:30:00Z',
  windowTo: '2026-11-08T02:30:00Z',
  status: 'MISSED',
  currentStatus: 'MISSED',
  requiresOnline: false,
  medicationSource: 'FACILITY',
  usableBatches: [],
  result: { id: 5 },
}

describe('MedicationPage: nhóm và số liệu', () => {
  beforeEach(() => {
    api.on('GET', '/medication-doses/rounds', json(200, [ROUND_DOSE]))
    api.on('GET', '/residents/9', json(200, { id: 9, personalInfo: { fullName: 'Trần Thị Mai' }, activeHealthItems: [] }))
    api.on('GET', '/residents/9/location', json(200, { location: { room: 'P201' } }))
    api.on('GET', '/me/shifts', json(200, []))
    api.on('GET', '/me', json(200, { accountId: 42, staffId: 9005 }))
    api.on('GET', '/me/permissions', json(200, []))
  })

  const renderPage = () => render(<PermissionsProvider><MedicationPage role="NURSING_STAFF" /></PermissionsProvider>)

  it('boLo_khongODaXong_coLocBoLo_vaNutGhiDungMuon', async () => {
    renderPage()
    expect(await screen.findByRole('button', { name: 'Ghi đã dùng muộn' })).toBeTruthy()
    const filters = screen.getByRole('group', { name: 'Lọc theo trạng thái' })
    expect(within(filters).getByText('Bỏ lỡ')).toBeTruthy()
    // Không có thẻ nào ở Đã xong: liều Bỏ lỡ vẫn nằm ở mốc giờ của nó
    expect(screen.queryByText(/^⏰ Đã xong$/)).toBeNull()
  })

  it('chuaCoCa_khongBiaGioCa_demTheoLuot', async () => {
    renderPage()
    expect(await screen.findByText('Chưa có ca trực lúc này')).toBeTruthy()
    expect(screen.queryByText(/07:00 - 18:00/)).toBeNull()
    expect(screen.queryByText(/liều chung của tầng/)).toBeNull()
    expect(screen.getAllByText('lượt').length).toBeGreaterThan(0)
  })
})

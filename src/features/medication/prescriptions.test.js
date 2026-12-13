import { describe, expect, it } from 'vitest'
import { waitingPrnBatches } from './prescriptions'

// Nút "Lập đơn dùng khi cần" ở tab Đơn thuốc chỉ hiện khi có lô dùng khi cần chờ lập đơn (gia đình hướng dẫn sau, Q-512)
const OK = { labelOk: true, expiryOk: true, packagingOk: true, nameOk: true }
const lot = (patch) => ({ id: 1, hasPrescription: false, status: 'PENDING_RECONCILIATION', expiryDate: '2030-01-01', intakeChecks: OK, boundPrescriptionIds: [], ...patch })

describe('waitingPrnBatches', () => {
  it('loChoDoiChieuHoacGiuHo_datKiemTra_conHan_laLoCho', () => {
    expect(waitingPrnBatches([lot(), lot({ id: 2, status: 'HOLD_ONLY' })], [], '2026-12-10').map((b) => b.id)).toEqual([1, 2])
  })
  it('boLoTheoToa_khongDat_hetHan', () => {
    const lots = [lot({ hasPrescription: true }), lot({ id: 2, intakeChecks: { ...OK, labelOk: false } }), lot({ id: 3, expiryDate: '2026-12-01' })]
    expect(waitingPrnBatches(lots, [], '2026-12-10')).toEqual([])
  })
  it('loDangDung_chiTinhKhiDonDaGanKhongConHieuLuc', () => {
    const lots = [lot({ id: 5, status: 'IN_USE', boundPrescriptionIds: [16] }), lot({ id: 6, status: 'IN_USE', boundPrescriptionIds: [4] })]
    const orders = [{ id: 16, status: 'ACTIVE' }, { id: 4, status: 'DISCONTINUED' }]
    expect(waitingPrnBatches(lots, orders, '2026-12-10').map((b) => b.id)).toEqual([6])
    expect(waitingPrnBatches(lots, null, '2026-12-10')).toEqual([])
  })

  it('Q520_loGiuHoVìThuocDaNgung_khongPhaiLoChoLapDon', () => {
    const lots = [
      { id: 1, hasPrescription: false, status: 'HOLD_ONLY', expiryDate: '2030-01-01', boundPrescriptionIds: [37] },
      { id: 2, hasPrescription: false, status: 'HOLD_ONLY', expiryDate: '2030-01-01', boundPrescriptionIds: [] },
    ]
    expect(waitingPrnBatches(lots, [], '2026-12-10').map((b) => b.id)).toEqual([2])
  })
})

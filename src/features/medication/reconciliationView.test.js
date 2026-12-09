import { describe, expect, it } from 'vitest'
import { INTAKE_ALL_PASS, activeTicket, admissionTicket, itemErrors, itemsBody, withMissingCurrentRows } from './reconciliationView'

// 006 phiếu đối chiếu thuốc (FR-034 → FR-039, api-006 Reconciliation): phiếu đang làm, phiếu "tiếp nhận" cho Hồ sơ
// tiếp nhận, kiểm dòng trước khi lưu (FR-035), thân PUT …/items chỉ gồm trường ghi được.

describe('reconciliationView', () => {
  it('FR_035_phieuDangLam_laPhieuMoHoacChoXacNhanMoiNhat', () => {
    const list = [
      { id: 1, status: 'CONFIRMED', reason: 'HOSPITAL_RETURN' },
      { id: 4, status: 'PENDING_CONFIRMATION', reason: 'ADMISSION' },
      { id: 2, status: 'CANCELLED', reason: 'ADMISSION' },
    ]
    expect(activeTicket(list).id).toBe(4)
    expect(activeTicket([{ id: 1, status: 'CONFIRMED' }])).toBeNull()
  })

  it('FR_034a_phieuTiepNhan_boQuaPhieuDaHuyVaLyDoKhac', () => {
    const list = [
      { id: 3, status: 'CANCELLED', reason: 'ADMISSION' },
      { id: 5, status: 'OPEN', reason: 'PROFESSIONAL_REQUEST' },
      { id: 4, status: 'CONFIRMED', reason: 'ADMISSION' },
    ]
    expect(admissionTicket(list).id).toBe(4)
    expect(admissionTicket([{ id: 3, status: 'CANCELLED', reason: 'ADMISSION' }])).toBeNull()
  })

  it('FR_035_kiemDong_thieuDonNguonThieuMoTaThieuLyDoNgungThieuDonMoi', () => {
    const errors = itemErrors([
      { source: 'CURRENT_PRESCRIPTION', decision: 'CONTINUE' },
      { source: 'ADMISSION_CURRENT_MEDICATION', medicationDescription: ' ', decision: 'DISCONTINUE', reason: 'Bỏ' },
      {
        source: 'DISCHARGE_PRESCRIPTION',
        medicationDescription: 'Clopidogrel 75mg',
        decision: 'DISCONTINUE',
        reason: '',
      },
      { source: 'DISCHARGE_PRESCRIPTION', medicationDescription: 'Clopidogrel 75mg', decision: 'ADD_NEW' },
      { source: 'DISCHARGE_PRESCRIPTION', medicationDescription: 'Clopidogrel 75mg' },
      { source: 'CURRENT_PRESCRIPTION', prescriptionId: 7, decision: 'CONTINUE' },
    ])
    expect(errors[0]).toEqual({ prescriptionId: 'Chọn đơn thuốc của dòng' })
    expect(errors[1]).toEqual({ medicationDescription: 'Nhập tên thuốc, hàm lượng, liều' })
    expect(errors[2]).toEqual({ reason: 'Nhập lý do ngừng' })
    expect(errors[3]).toEqual({ newPrescription: 'Lập đơn mới cho dòng này' })
    expect(errors[4]).toEqual({ decision: 'Chọn quyết định' })
    expect(errors[5]).toEqual({})
  })

  it('FR_035_dongMoiBacSiNhapTenODoiChieu_khongBiBaoThieuTen', () => {
    // Bác sĩ gõ tên thuốc vào ô đối chiếu (compareName), medicationDescription còn trống
    const line = { source: 'DISCHARGE_PRESCRIPTION', medicationDescription: '', compareName: 'Metformin', decision: 'ADD_NEW', newPrescription: { medicationId: 3 } }
    expect(itemErrors([line])[0]).toEqual({})
    expect(itemErrors([{ ...line, compareName: ' ' }])[0]).toEqual({ medicationDescription: 'Nhập tên thuốc, hàm lượng, liều' })
  })

  it('FR_034a_tiepTucThuocDangDungKhiTiepNhan_phaiGhiKemDonVaGuiDonDi', () => {
    const line = { source: 'ADMISSION_CURRENT_MEDICATION', medicationDescription: 'Amlodipin 5mg', decision: 'CONTINUE' }
    expect(itemErrors([line])[0]).toEqual({ newPrescription: 'Lập đơn mới cho dòng này' })
    expect(itemErrors([{ ...line, source: 'DISCHARGE_PRESCRIPTION' }])[0]).toEqual({
      newPrescription: 'Lập đơn mới cho dòng này',
    })
    expect(itemsBody([{ ...line, newPrescription: { medicationId: 3 } }])).toEqual([
      {
        source: 'ADMISSION_CURRENT_MEDICATION',
        medicationDescription: 'Amlodipin 5mg',
        decision: 'CONTINUE',
        newPrescription: { medicationId: 3 },
      },
    ])
  })

  it('FR_036_thanLuuDong_boTruongChiDocVaDonMoiCuaDongTiepTuc', () => {
    const body = itemsBody([
      {
        id: 11,
        source: 'CURRENT_PRESCRIPTION',
        prescriptionId: 7,
        decision: 'CONTINUE',
        reason: ' ',
        newPrescription: { medicationId: 1 },
        discontinuedOutsideTicket: false,
        medicationRemovedFromProfile: false,
        createdPrescriptionId: null,
      },
      {
        source: 'DISCHARGE_PRESCRIPTION',
        medicationDescription: ' Clopidogrel 75mg ',
        decision: 'ADD_NEW',
        newPrescription: { medicationId: 2 },
      },
    ])
    expect(body).toEqual([
      { id: 11, source: 'CURRENT_PRESCRIPTION', prescriptionId: 7, decision: 'CONTINUE' },
      {
        source: 'DISCHARGE_PRESCRIPTION',
        medicationDescription: 'Clopidogrel 75mg',
        decision: 'ADD_NEW',
        newPrescription: { medicationId: 2 },
      },
    ])
  })

  it('Q511_bacSiGuiKetQuaKiemTiepNhan_8TieuChiGopThanh4Nhom', () => {
    const line = {
      source: 'DISCHARGE_PRESCRIPTION',
      medicationDescription: 'Bacalona',
      decision: 'ADD_NEW',
      newPrescription: { medicationId: 2 },
    }
    expect(itemsBody([line])[0].intakeChecks).toBeUndefined()
    expect(itemsBody([line], { withIntake: true })[0].intakeChecks).toEqual({
      labelOk: true,
      expiryOk: true,
      packagingOk: true,
      nameOk: true,
    })
    const failed = { ...line, intake: { ...INTAKE_ALL_PASS, storageOk: false } }
    expect(itemsBody([failed])[0].intakeChecks).toEqual({
      labelOk: true,
      expiryOk: true,
      packagingOk: false,
      nameOk: true,
    })
    expect(itemsBody([{ ...line, batchId: 5 }], { withIntake: true })[0].intakeChecks).toBeUndefined()
  })

  it('Q511_dieuDuongGhiLoThuocTrenDongThuocMoi_guiKemSoLuongVaKiemTra_khongCoLieuCuoiBV', () => {
    const nurseLine = {
      source: 'DISCHARGE_PRESCRIPTION',
      compareName: 'Bacalona',
      nurseFinding: 'NEW_MEDICATION',
      receivedQuantity: '30',
      receivedUnit: 'viên',
      expiryDate: '2027-06-30',
      intake: { ...INTAKE_ALL_PASS, expiryOk: false },
      lastHospitalDoseAt: '2026-12-09T07:00',
    }
    const [body] = itemsBody([nurseLine])
    expect(body).toMatchObject({
      receivedQuantity: 30,
      receivedUnit: 'viên',
      expiryDate: '2027-06-30',
      intakeChecks: { labelOk: true, expiryOk: false, packagingOk: true, nameOk: true },
    })
    expect(body).not.toHaveProperty('lastHospitalDoseAt')
    expect(itemsBody([{ ...nurseLine, intake: undefined }])[0].intakeChecks).toEqual({
      labelOk: true,
      expiryOk: true,
      packagingOk: true,
      nameOk: true,
    })
    expect(itemErrors([{ ...nurseLine, receivedQuantity: '0' }], { requireDecision: false })[0].receivedQuantity).toBe(
      'Số lượng nhận phải lớn hơn 0',
    )
    expect(itemsBody([{ ...nurseLine, source: 'CURRENT_PRESCRIPTION', prescriptionId: 7 }])[0]).not.toHaveProperty(
      'receivedQuantity',
    )
  })
})

// Q-514 cho lập đơn khi phiếu đang Mở: đơn mới sau khi lập phiếu phải có dòng để gửi được (BR-M07-25)
describe('withMissingCurrentRows', () => {
  const rx = (id, status = 'ACTIVE') => ({ id, status, medicationId: id, dosage: 1, route: 'Uống' })
  it('themDongChoDonDangDungChuaCoTrongPhieu_giuNguyenDongCu', () => {
    const existing = [{ id: 1, source: 'CURRENT_PRESCRIPTION', prescriptionId: 20 }, { id: 2, source: 'DISCHARGE_PRESCRIPTION', prescriptionId: '' }]
    const rows = withMissingCurrentRows(existing, [rx(20), rx(21), rx(22, 'STOPPED')], [])
    expect(rows.slice(0, 2)).toEqual(existing)
    expect(rows.slice(2).map((r) => [r.source, r.prescriptionId])).toEqual([['CURRENT_PRESCRIPTION', 21]])
  })
})

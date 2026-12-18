import { describe, expect, it } from 'vitest'
import { serviceChoices, supplementLevelError, validateChange } from './changeRequestRules'

it('FR_043_banTruChiDungMucCoBan', () => {
  const contract = { residenceType: 'DAY_CARE', careLevel: 'BASIC' }
  const value = { careLevel: 'SPECIAL' }
  expect(validateChange({ contract, types: ['CARE_LEVEL'], value }).careLevel).toContain('cơ bản')
  expect(validateChange({
    contract: { residenceType: 'LONG_TERM_RESIDENTIAL', careLevel: 'REGULAR' },
    types: ['RESIDENCE_TYPE'],
    value: { residenceType: 'DAY_CARE' },
  }).residenceType).toContain('cơ bản')
  const combined = {
    contract: { residenceType: 'LONG_TERM_RESIDENTIAL', careLevel: 'REGULAR' },
    types: ['RESIDENCE_TYPE', 'CARE_LEVEL'],
  }
  const switching = { residenceType: 'DAY_CARE', careLevel: 'SPECIAL' }
  expect(validateChange({ ...combined, value: switching }).careLevel).toContain('cơ bản')
  expect(validateChange({ ...combined, value: { ...switching, careLevel: 'BASIC' } }).careLevel).toBeUndefined()
})

// Q-462: đổi loại lưu trú thì kỳ tính phí sau thay đổi phải hợp loại mới
describe('validateChange kỳ tính phí khi đổi loại lưu trú', () => {
  const dayCare = { residenceType: 'DAY_CARE', residencyFeeBillingPeriod: 'SESSION', startDate: '2026-01-01' }
  const base = { types: ['RESIDENCE_TYPE', 'BED'], date: '2026-12-01', contract: dayCare }

  it('kyHienTaiKhongHopLoaiMoi_batChonKyMoi', () => {
    const errors = validateChange({ ...base, value: { residenceType: 'LONG_TERM_RESIDENTIAL', newBedId: 5 } })
    expect(errors.residencyFeeBillingPeriod).toBe('Chọn kỳ tính phí mới cho loại lưu trú mới')
  })

  it('kyMoiKhongHopLoaiMoi_baoLoi', () => {
    const errors = validateChange({
      ...base,
      value: { residenceType: 'LONG_TERM_RESIDENTIAL', newBedId: 5, residencyFeeBillingPeriod: 'DAY' },
    })
    expect(errors.residencyFeeBillingPeriod).toBe('Kỳ tính phí này không dùng được cho loại lưu trú mới')
  })

  it('kyMoiHopLoaiMoi_khongLoi', () => {
    const errors = validateChange({
      ...base,
      value: { residenceType: 'LONG_TERM_RESIDENTIAL', newBedId: 5, residencyFeeBillingPeriod: 'MONTH' },
    })
    expect(errors.residencyFeeBillingPeriod).toBeUndefined()
  })

  it('kyHienTaiHopLoaiMoi_khongCanChon', () => {
    const errors = validateChange({
      types: ['RESIDENCE_TYPE', 'DURATION'],
      date: '2026-12-01',
      contract: { residenceType: 'LONG_TERM_RESIDENTIAL', residencyFeeBillingPeriod: 'MONTH', startDate: '2026-01-01' },
      value: { residenceType: 'SHORT_TERM_RESIDENTIAL', endDate: '2027-01-31' },
    })
    expect(errors.residencyFeeBillingPeriod).toBeUndefined()
  })

  it('NOT_INPATIENT_banTruKhongDoiGiuong', () => {
    const errors = validateChange({
      types: ['BED'],
      date: '2026-12-01',
      contract: dayCare,
      value: { newBedId: 5 },
    })
    expect(errors.newBedId).toBe('Người cao tuổi đang ở diện bán trú, không có giường nội trú để thay đổi giường')
  })

  // Kiểm thử BF-08 2026-12-14: nội trú đổi sang bán trú mà còn chọn loại phòng thì báo đúng tình huống (sắp sang bán trú)
  it('NOT_INPATIENT_doiSangBanTru_baoBanTruKhongCoGiuong', () => {
    const errors = validateChange({
      types: ['RESIDENCE_TYPE', 'BED', 'ARRIVAL_SCHEDULE'],
      date: '2026-12-01',
      contract: { residenceType: 'LONG_TERM_RESIDENTIAL', startDate: '2026-01-01' },
      value: { residenceType: 'DAY_CARE', newBedId: 5 },
    })
    expect(errors.newBedId).toBe('Bán trú không có giường, không chọn loại phòng')
  })

  it('NOT_DAY_CARE_noiTruKhongCoLichDen', () => {
    const errors = validateChange({
      types: ['ARRIVAL_SCHEDULE'],
      date: '2026-12-01',
      contract: { residenceType: 'LONG_TERM_RESIDENTIAL', startDate: '2026-01-01' },
      value: { arrivalSchedule: [{ dayOfWeek: 1, arrivalTime: '07:30', departureTime: '17:00' }] },
    })
    expect(errors.arrivalSchedule).toBe('Chỉ hợp đồng bán trú có lịch đến (BR-M02-16)')
  })
})

// Góp ý test BF-08 (2026-12-14): phí chăm sóc (Q-492) và phí lưu trú (luôn thu, Q-464 (8)) không có ô Bớt
describe('dòng bớt được', () => {
  it('anPhiChamSocVaPhiLuuTru_conDichVuDiKem', () => {
    const catalog = [
      { id: 1, type: 'CARE', name: 'Chăm sóc thường xuyên', status: 'ACTIVE' },
      { id: 2, type: 'RESIDENCY_FEE', name: 'Phí lưu trú phòng bốn giường', status: 'ACTIVE' },
      { id: 3, type: 'ACTIVITY', name: 'Hoạt động ngoài trời', status: 'ACTIVE' },
    ]
    const lines = [{ serviceId: 1 }, { serviceId: 2 }, { serviceId: 3 }, { serviceId: 4 }]
    expect(serviceChoices(catalog, lines, 'REGULAR').removable.map((s) => s.id)).toEqual([3, 4])
  })
})

// Q-509: phụ phí chăm sóc (sonde…) chỉ đăng ký được khi mức sau thay đổi là Chăm sóc đặc biệt
describe('phụ phí chăm sóc theo mức', () => {
  const catalog = [
    { id: 91, type: 'CARE_SUPPLEMENT', name: 'Nuôi ăn qua sonde', status: 'ACTIVE' },
    { id: 81, type: 'REHABILITATION', name: 'Phục hồi chức năng', status: 'ACTIVE' },
  ]

  it('mucKhongPhaiDacBiet_khongCoNhomPhuPhi', () => {
    expect(serviceChoices(catalog, [], 'REGULAR').addGroups.map((g) => g.type)).toEqual(['REHABILITATION'])
    expect(serviceChoices(catalog, [], 'SPECIAL').addGroups.map((g) => g.type)).toEqual(['CARE_SUPPLEMENT', 'REHABILITATION'])
  })

  it('haMucConPhuPhi_baoLoi_botPhuPhiThiHet', () => {
    const lines = [{ serviceId: 91 }]
    expect(supplementLevelError(catalog, lines, [], 'REGULAR')).toMatch(/Chăm sóc đặc biệt/)
    expect(supplementLevelError(catalog, lines, [{ serviceId: 91, action: 'REMOVE' }], 'REGULAR')).toBeNull()
    expect(supplementLevelError(catalog, lines, [], 'SPECIAL')).toBeNull()
    expect(supplementLevelError(catalog, [], [{ serviceId: 91, action: 'ADD' }], 'BASIC')).toMatch(/Chăm sóc đặc biệt/)
  })
})

// Kiểm thử BF-08 2026-12-14: ngày hiệu lực mong muốn không trước hôm nay (duyệt muộn đã tính từ ngày duyệt, không tính lùi)
describe('validateChange ngày hiệu lực mong muốn', () => {
  const contract = { residenceType: 'LONG_TERM_RESIDENTIAL', startDate: '2026-01-01' }
  const base = { types: ['DURATION'], value: { endDate: '2027-12-31' }, contract, today: '2026-12-14' }

  it('truocHomNay_baoLoi', () => {
    expect(validateChange({ ...base, date: '2026-12-13' }).date).toBe('Ngày hiệu lực mong muốn không được trước hôm nay')
  })

  it('homNay_hopLe', () => {
    expect(validateChange({ ...base, date: '2026-12-14' }).date).toBeUndefined()
  })
})

import { describe, expect, it } from 'vitest'
import { careLevelOutcome, keptCareLevel, serviceChoices, supplementLevelError, validateChange } from './changeRequestRules'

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

  // Q-566: phí bán trú luôn thu khi còn bán trú
  it('anPhiBanTru', () => {
    const catalog = [
      { id: 5, type: 'DAY_CARE_SESSION', name: 'Bán trú theo tháng', status: 'ACTIVE' },
      { id: 3, type: 'ACTIVITY', name: 'Hoạt động ngoài trời', status: 'ACTIVE' },
    ]
    const lines = [{ serviceId: 5 }, { serviceId: 3 }]
    expect(serviceChoices(catalog, lines, 'BASIC').removable.map((s) => s.id)).toEqual([3])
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

// Q-565: dòng chữ đậm sau khi Bác sĩ đánh giá lại, cho Hành chính, Quản lý viện ở mọi trạng thái
describe('careLevelOutcome', () => {
  const L = { BASIC: 'Cơ bản', REGULAR: 'Thường xuyên', SPECIAL: 'Đặc biệt' }
  const label = (c) => L[c]
  const base = {
    status: 'PENDING_APPROVAL',
    changeTypes: ['CARE_LEVEL'],
    newValue: { careLevel: 'REGULAR' },
    assessedCareLevel: { careLevel: 'SPECIAL', confirmedAt: '2026-12-20T00:00:00Z' },
  }

  it('giữ mức đề nghị', () => {
    expect(careLevelOutcome({ ...base, careLevelDecision: { decision: 'KEEP_REQUESTED', note: 'Đã gọi' } }, label)).toEqual({
      text: 'Sau khi Bác sĩ đánh giá mức Đặc biệt, khác mức đề nghị (Thường xuyên), người đại diện vẫn giữ mức Thường xuyên.',
      note: 'Ghi chú: Đã gọi',
    })
  })

  it('theo mức Bác sĩ: nêu đề nghị ban đầu', () => {
    const r = { ...base, newValue: { careLevel: 'SPECIAL' }, careLevelDecision: { decision: 'FOLLOW_ASSESSMENT', requestedCareLevel: 'REGULAR' } }
    expect(careLevelOutcome(r, label).text).toBe(
      'Đã thống nhất với người đại diện (đề nghị ban đầu: Thường xuyên).',
    )
  })

  it('rút đề nghị: yêu cầu đã hủy sau khi Bác sĩ đánh giá khác mức', () => {
    expect(careLevelOutcome({ ...base, status: 'CANCELLED' }, label).text).toBe(
      'Sau khi Bác sĩ đánh giá mức Đặc biệt, khác mức đề nghị (Thường xuyên), người đại diện rút đề nghị.',
    )
  })

  it('đánh giá đúng mức đề nghị', () => {
    expect(careLevelOutcome({ ...base, assessedCareLevel: { careLevel: 'REGULAR' } }, label).text).toBe(
      'Đúng với đề nghị của người đại diện (Thường xuyên).',
    )
  })

  it('chưa có đánh giá hoặc chưa có quyết định thì không có dòng', () => {
    expect(careLevelOutcome({ ...base, assessedCareLevel: null }, label)).toBeNull()
    expect(careLevelOutcome({ ...base, status: 'DRAFT' }, label)).toBeNull()
  })
})

// Q-567: khung giờ đến, giờ về của bán trú
describe('khung giờ lịch đến', () => {
  const run = (arrivalTime, departureTime) =>
    validateChange({
      types: ['ARRIVAL_SCHEDULE'],
      value: { arrivalSchedule: [{ dayOfWeek: 1, arrivalTime, departureTime }] },
      date: '2026-12-20',
      contract: { residenceType: 'DAY_CARE' },
      today: '2026-12-20',
    }).arrivalSchedule
  it('trongKhung_khongLoi_ngoaiKhung_baoLoi', () => {
    expect(run('07:00', '18:00')).toBeUndefined()
    expect(run('07:30', '17:00')).toBeUndefined()
    expect(run('08:00', '17:00')).toBe('Giờ đến trong khoảng 07:00 – 07:30')
    expect(run('07:30', '16:30')).toBe('Giờ về trong khoảng 17:00 – 18:00')
  })
})

describe('keptCareLevel (Q-571)', () => {
  const request = {
    changeTypes: ['BED'],
    careLevelDecision: { decision: 'FOLLOW_ASSESSMENT' },
    assessedCareLevel: { careLevel: 'REGULAR' },
  }

  it('phần đổi mức đã gỡ thì trả mức được giữ', () => {
    expect(keptCareLevel(request)).toBe('REGULAR')
  })

  it('còn đổi mức hoặc không có quyết định thì null', () => {
    expect(keptCareLevel({ ...request, changeTypes: ['CARE_LEVEL'] })).toBeNull()
    expect(keptCareLevel({ ...request, careLevelDecision: null })).toBeNull()
  })
})

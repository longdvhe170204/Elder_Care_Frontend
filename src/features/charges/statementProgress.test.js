import { describe, expect, it } from 'vitest'
import { blockers, nextStep, progressOf, stepsOf } from './statementProgress'

const row = (status, progress = {}) => ({
  status,
  progress: {
    draftItems: 0,
    checkedItems: 0,
    checkedItemsNeedingOwnApproval: 0,
    approvedItems: 0,
    unpricedItems: 0,
    exported: false,
    ...progress,
  },
})

describe('BF-09 việc tiếp theo của bảng chi phí', () => {
  // Q-555 (2026-12-18): không còn bước kiểm tra; bảng mở chỉ còn việc gửi chốt, trừ khi có khoản thiếu đơn giá
  it('Q555_bangMo_conNhap_hanhChinhGuiChotLuon', () => {
    expect(nextStep(row('OPEN', { draftItems: 3 }))).toEqual({ actor: 'OFFICE_STAFF', text: 'Gửi Quản lý viện chốt' })
  })

  it('Q555_bangMo_thieuDonGia_boSungTruocKhiGui', () => {
    expect(nextStep(row('OPEN', { draftItems: 3, unpricedItems: 1 })).text).toBe(
      'Bổ sung đơn giá cho 1 khoản rồi gửi Quản lý viện chốt',
    )
  })

  it('Q555_choChot_khoanNhapTay_vanDuyetVaChotMotLenh', () => {
    const step = nextStep(row('AWAITING_FINALIZATION', { checkedItems: 2, checkedItemsNeedingOwnApproval: 1 }))
    expect(step).toEqual({ actor: 'NURSING_HOME_MANAGER', text: 'Duyệt và chốt bảng' })
  })

  it('choChot_chiKhoanTheoSuKien_quanLyDuyetVaChotMotLenh', () => {
    expect(nextStep(row('AWAITING_FINALIZATION', { checkedItems: 2 })).text).toBe('Duyệt và chốt bảng')
  })

  it('daChot_keToanXuatFileVaPhatHanhPhieu_xongThiKhongConViec', () => {
    expect(nextStep(row('FINALIZED'), { noticePending: true })).toEqual({
      actor: 'ACCOUNTANT',
      text: 'Xuất file kế toán, phát hành phiếu báo phí',
    })
    expect(nextStep(row('FINALIZED', { exported: true }), { noticePending: true }).text).toBe('Phát hành phiếu báo phí')
    expect(nextStep(row('FINALIZED', { exported: true }), { noticePending: false }).done).toBe(true)
  })

  it('Q555_chiTiet_demKhoanBoKhoanHuy_chiThieuDonGiaChanGuiChot', () => {
    const progress = progressOf([
      { status: 'DRAFT', origin: 'EVENT_BASED' },
      { status: 'CHECKED', origin: 'MANUAL' },
      { status: 'CANCELLED', origin: 'EVENT_BASED' },
    ])
    expect(progress).toMatchObject({ draftItems: 1, checkedItems: 1, unpricedItems: 0, totalItems: 2 })
    expect(blockers({ status: 'OPEN' }, progress).submit).toBeUndefined()
    expect(blockers({ status: 'OPEN' }, { ...progress, unpricedItems: 1 }).submit).toMatch(
      /Còn 1 khoản chưa có đơn giá/,
    )
    expect(blockers({ status: 'AWAITING_FINALIZATION' }, { ...progress, draftItems: 0 }).finalize).toBeUndefined()
    expect(blockers({ status: 'AWAITING_FINALIZATION' }, progress).finalize).toMatch(/Còn 1 khoản nháp.*Trả lại bảng/)
  })

  it('Q555_thanhTienDo_baBuoc_buocDangLamTheoTrangThai', () => {
    const progress = progressOf([{ status: 'CHECKED', origin: 'EVENT_BASED' }])
    const steps = stepsOf({ status: 'AWAITING_FINALIZATION' }, progress)
    expect(steps.map((step) => step.key)).toEqual(['submit', 'finalize', 'after'])
    expect(steps.map((step) => step.state)).toEqual(['done', 'current', 'todo'])
    const after = stepsOf({ status: 'FINALIZED' }, progress, { exported: true, noticePending: false })
    expect(after.every((step) => step.state === 'done')).toBe(true)
  })
})
